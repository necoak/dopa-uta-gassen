'use strict';
// 本番・視聴率・他局・審査（企画書2節「1年の流れ」の大晦日 本番、4節「視聴率のしくみ」、5節の本番の出来、docs/api.md 6節・7節・13.7）。Dopa.show。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側（uta.js の perform）の Dopa.rng を使う。
// 数値と文はすべて config（show・grades・teams・generations・feedTexts）から読む。
//
// つなぎ口（M8。T-802b。docs/api.md 13.7）：本番の式に、外から足すものは次の2つだけ。本番（perform）・見込み（expectedAvg）・文（extraItems）が同じ2つを読む。
//   show.actBoost(state, forecast) → (singer, i, n) => %ポイント
//     1組ごとの上乗せ。その歌手が曲順の i 番目（0 から。n 組のうち）で歌う時間の自局の数字に、世代の取りこぼしの係数を掛けたあとで足す
//     （世代ごとの数字には足さない）。いまはいつも 0（T-805 で、珍しさの力・能力・ポジションを入れる）
//   show.programItems(state, forecast) → [{ kind, value, inside?, gens?, … }]
//     番組全体の上乗せ（%ポイント）の項目の並び。全部の時間に足す。inside が true のものは係数の前（世代ごとの数字に）、ほかは係数のあとに足す。
//     gens（inside のときだけ）があれば、その世代の数字にだけ足す。inside でない項目は、本番の効き目の文（extraItems）に1つずつ出る
//   forecast は、本番の前の見込みか（true なら、運で決まるものは期待値にし、どちらだったかを使わない）。どちらも乱数を引かず、state を書き換えない
//   ほかに、接戦ボーナスの倍率 plan.times(state, 'close') と、裏番組 uraOf（config の drain。区切りAでは 0。D-110）
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   order = [singerId] | null     曲順（出る順の歌手の id）。本番に入るときに state.cast の並びから作り、年が変わると null。時刻は組の数から毎回決める（times）
//   show  = { index, total, scores: { shu, gin }, curve: [{ minute, us, r1, r2, r3 }],
//             results: [{ singerId, team, grade, score }], runs: { <世代>: 数 }, lastGrade, rating,
//             genTotals: { <世代>: 数 }, ended: { winner, decidedAtLast, avgRating, rivalAvg } | null } | null
//     index：次に歌う組の番号（＝歌った組の数）。total：本番に入ったときの出場者の数。curve：分ごとの視聴率（config.show.curveStep 分ごと）。
//     runs：世代ごとに、続けて届いていない組の数（企画書4節「同じ世代に強い歌手を続けると、ほかの世代が離れる」）。
//     lastGrade：前の組の出来（目玉の押し上げ）。rating：いまの自局の数字。
//     genTotals：世代ごとの数字を curve の点ごとに足したもの（世代の平均視聴率 ＝ genTotals[g] ÷ curve.length。エンジンの中では読むところがない）
//
// 乱数を引く順：
//   perform：weighted を1回（出来。gradeProbs の確率で）。審査の得点・視聴率・他局の数字は出来から決まる（乱数を引かない）
//   年ごとの他局の強さ（rivalYear。T-117）は、state.rng ではなく、シードと年から作った別の乱数の流れで決める（state.rng の進み方は変わらない）
//
// 【次の「消す」回（570-2）で消すもの】古い流れだけが使う関数：initialOrder・slotIndex・placeKeys・placeIndex・swapActions・isFeatureFit・surgedAt・slotBoost・surgedBoost・
// lastStageBoost・isSurged・isLastStage・genLine・forecastParts・rater。もう本番からは呼ばれない。
// expectedAvg・outlook・lackOf・factorOf は、T-806 の見込みで使うので残す

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const show = {};

  function cfg() {
    return Dopa.config.show;
  }

  function r1(v) {
    return Dopa.util.round(v, Dopa.config.rating.decimals);
  }

  function singerOf(state, id) {
    return state.singers.find((s) => s.id === id) || null;
  }

  function teamOf(state, id) {
    const c = state.cast.find((x) => x.id === id);
    return c ? c.team : null;
  }

  function isSurged(state, id) {
    return (state.surged || []).includes(id);
  }

  // この番組をラストステージにした歌手か（T-705。growth.js）
  function isLastStage(state, id) {
    return Dopa.growth.isLastStage(state, id);
  }

  function genKeys() {
    return Dopa.config.generations.map((g) => g.key);
  }

  // ---------------------------------------------------------------------------
  // 曲順（docs/api.md 5節・7節 order）
  // ---------------------------------------------------------------------------

  // 出る時刻（0時からの分）。19:15〜23:45 を出場者の数で等分する（見本 slotTimes）
  show.times = function (n) {
    const c = cfg();
    const step = (c.end - c.start) / Math.max(1, n);
    const out = [];
    for (let i = 0; i < n; i += 1) out.push(c.start + Math.round(i * step));
    return out;
  };

  // 最初の曲順（docs/api.md 5節の暫定：人気の低い順に並べ、組が交互になるようにする）。
  // 組ごとに人気の低い順（同じなら顔ぶれの並び）に並べ、残りの多い組から先に出す。残りが同じ数なら、直前に出た組でないほう
  // （最初の1組だけは、次の歌手の人気が低い組。それも同じなら config の組の並び）。
  // 組の数がそろっていれば必ず交互になり、1組の差でも交互（多い組が最初と最後）。2組以上の差では、多い組が先に続けて出る。
  // T-703（企画書16.2「枠は曲順の位置を決める」。docs/api.md 12.2）：声がけした出場者（cast の booked）を先にその枠の位置（slotIndex）に置き、
  // ほかの出場者を空いた位置に前から、上と同じ決まりで置く（「直前に出た組」は、声がけした歌手も入れた1つ前の位置の組）。声がけがなければ前と同じ
  // T-705（企画書16.7「その歌手は大トリを求める」）：打診で呼んだラストステージの歌手がいれば、いちばん人気の高い1人（casting.farewellGuests の
  // 先頭）を大トリの位置に先に置く。そこの声がけした歌手は、ほかの出場者と一緒に空いた位置に置く（2人目からのラストステージの歌手もふつうに置く）
  // T-717（企画書16.8「秋に決まった歌手は、最初の曲順でその枠の位置に置く」）：打診で入った歌手（cast の place）も、その行の位置に置く。出場者がそろって
  // いるときだけ（降板で減ったあとは上の決まりだけ）。約束ではないので、動かしても調整費はない（booking.moves は声がけだけを見る）
  show.initialOrder = function (state) {
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    const keys = Dopa.config.teams.map((t) => t.key);
    const lists = {};
    for (const k of keys) lists[k] = [];
    const members = state.cast.map((c) => ({ c, s: singerOf(state, c.id) })).filter((x) => x.s && lists[x.c.team]);
    const full = members.length === Dopa.casting.need();
    const fixed = {}; // 位置 → 声がけした・打診の行が決まっている出場者（と、大トリを求めたラストステージの歌手）
    const guest = Dopa.casting.farewellGuests(state).find((s) => members.some((x) => x.s === s));
    if (guest) fixed[show.ootoriIndex(members.length)] = members.find((x) => x.s === guest);
    for (const x of members) {
      if (guest && x.s === guest) continue;
      const at = x.c.booked ? show.slotIndex(x.c.booked, members.length) : full && x.c.place ? show.placeIndex(x.c.place, members.length) : null;
      if (at !== null && !fixed[at]) fixed[at] = x;
      else lists[x.c.team].push(x.s);
    }
    for (const k of keys) lists[k].sort((a, b) => a.popularity - b.popularity || index[a.id] - index[b.id]);
    const out = [];
    const pos = {};
    for (const k of keys) pos[k] = 0;
    let last = null;
    while (out.length < members.length) {
      const booked = fixed[out.length];
      if (booked) {
        out.push(booked.s.id);
        last = booked.c.team;
        continue;
      }
      let pick = null;
      for (const k of keys) {
        const left = lists[k].length - pos[k];
        if (left <= 0) continue;
        if (pick === null) {
          pick = k;
          continue;
        }
        const pickLeft = lists[pick].length - pos[pick];
        if (left > pickLeft) pick = k;
        else if (left === pickLeft) {
          if (last !== null) {
            if (pick === last) pick = k;
          } else if (lists[k][pos[k]].popularity < lists[pick][pos[pick]].popularity) pick = k;
        }
      }
      if (pick === null) break;
      out.push(lists[pick][pos[pick]].id);
      pos[pick] += 1;
      last = pick;
    }
    return out;
  };

  // 曲順が出場者と食い違っていれば（本番に入る前など）、出場者の並び（cast の並びが歌う順。docs/api.md 13.4）で作り直す。state を書き換える（呼んだ側は複製した state を渡す）
  show.ensureOrder = function (state) {
    const ids = state.cast.map((c) => c.id);
    const ok = Array.isArray(state.order) && state.order.length === ids.length && state.order.every((id) => ids.includes(id));
    if (!ok) state.order = ids;
  };

  // 曲順の枠（[{ singerId, team, time }]）
  show.slots = function (state) {
    const order = state.order || [];
    const times = show.times(order.length);
    return order.map((id, i) => ({ singerId: id, team: teamOf(state, id), time: times[i] }));
  };

  // トリ・大トリの位置（最後の2組。1組しかいなければトリは null）
  show.toriIndex = function (n) {
    return n >= 2 ? n - 2 : null;
  };
  show.ootoriIndex = function (n) {
    return n >= 1 ? n - 1 : null;
  };

  // 声がけの枠の、曲順の位置（0 から数える位置。toriIndex・ootoriIndex と同じ数え方。企画書16.2・16.7。docs/api.md 12.2 (v1)。D-074 (b2)。T-703）。
  // n は出場者の数。8組なら はじめの2組 0・1、中締め 3、イベント枠 5、トリ 6、大トリ 7（1 から数えて 1・2・4・6・7・8番目）。
  // 6組以上（最少は perTeam × 2 − trouble.heavy.maxPerYear）なら重ならない。知らない枠・位置がないときは null
  show.slotIndex = function (slotKey, n) {
    let i = null;
    if (slotKey === 'opener1') i = 0;
    else if (slotKey === 'opener2') i = 1;
    else if (slotKey === 'midpoint') i = Math.ceil(n / 2) - 1; // 前半の最後
    else if (slotKey === 'feature') i = n - 3; // 後ろから3番目（トリの前）
    else if (slotKey === 'tori') i = show.toriIndex(n);
    else if (slotKey === 'ootori') i = show.ootoriIndex(n);
    return i !== null && i >= 0 && i < n ? i : null;
  };

  // n 組のときの、曲順の前からの位置のキー（T-717。docs/api.md 12.9 の打診の行）：声がけの枠の位置なら枠のキー、ほかは config.offer.openSlots の key（pos3 など）
  show.placeKeys = function (n) {
    const keys = Array.from({ length: n }, (x, i) => Dopa.calendar.fill(Dopa.config.offer.openSlots.key, { n: i + 1 }));
    for (const slot of Dopa.config.booking.slots) {
      const i = show.slotIndex(slot.key, n);
      if (i !== null) keys[i] = slot.key;
    }
    return keys;
  };

  // placeKeys のキー → 位置（0 から。なければ null）
  show.placeIndex = function (key, n) {
    const i = show.placeKeys(n).indexOf(key);
    return i < 0 ? null : i;
  };

  // 曲順の発表の操作の swap（a < b の組すべて。a・b は 0 から数える位置）
  show.swapActions = function (state) {
    const n = (state.order || []).length;
    const out = [];
    for (let a = 0; a < n; a += 1) for (let b = a + 1; b < n; b += 1) out.push({ type: 'swap', a, b });
    return out;
  };

  // ---------------------------------------------------------------------------
  // 本番の出来（企画書5節。config.show.grade の頭の注の式）
  // ---------------------------------------------------------------------------

  // 出来の確率（[{ key, label, prob }]。grades の並び、合計1）。乱数を引かない
  show.gradeProbs = function (state, singer) {
    const g = cfg().grade;
    const x = (singer.skill - g.skillMid) / g.skillPer;
    let probs = Dopa.config.grades.map((k) => ({ key: k.key, label: k.label, prob: k.prob * Math.exp((g.tilt[k.key] || 0) * x) }));
    const sum = probs.reduce((a, p) => a + p.prob, 0);
    probs = probs.map((p) => Object.assign(p, { prob: p.prob / sum }));
    // T-617（企画書15.2a。docs/api.md 11.7 (u3)）：持ち味の効き目。本番で化ける・大トリの貫禄（トリか大トリのときだけ）は1つ上へ寄せ、
    // ムラがあるは最後に失敗と伝説の名演を × rate
    const S = Dopa.singers;
    const clutch = S.effectOf(singer, 'clutch');
    if (clutch && clutch.value > 0) probs = shiftUp(probs, clutch.value);
    const closer = S.effectOf(singer, 'closer');
    if (closer && closer.value > 0 && isClosingSlot(state, singer)) probs = shiftUp(probs, closer.value);
    const erratic = S.effectOf(singer, 'erratic');
    if (erratic && typeof erratic.rate === 'number' && erratic.rate !== 1) probs = widen(probs, erratic.rate);
    return probs;
  };

  // 失敗〜名演の確率を value の割合だけ1つ上の出来へ寄せる（持ち味の clutch・closer。合計は1のまま）
  function shiftUp(probs, value) {
    const moved = probs.map((p) => p.prob);
    for (let i = 0; i < probs.length - 1; i += 1) {
      const m = probs[i].prob * value;
      moved[i] -= m;
      moved[i + 1] += m;
    }
    return probs.map((p, i) => Object.assign(p, { prob: moved[i] }));
  }

  // いちばん下（失敗）といちばん上（伝説の名演）の確率を × rate にし、あいだの出来を同じ比で縮めて合計1に直す（持ち味の erratic）。
  // 両端の和が1を超えるなら、両端だけで1に直す（あいだは0）
  function widen(probs, rate) {
    const n = probs.length;
    const lo = probs[0].prob * rate;
    const hi = probs[n - 1].prob * rate;
    const ends = lo + hi;
    const midOld = probs.slice(1, n - 1).reduce((a, p) => a + p.prob, 0);
    if (ends >= 1 || midOld <= 0) {
      const sum = ends > 0 ? ends : 1;
      return probs.map((p, i) => Object.assign(p, { prob: i === 0 ? lo / sum : i === n - 1 ? hi / sum : 0 }));
    }
    const k = (1 - ends) / midOld;
    return probs.map((p, i) => Object.assign(p, { prob: i === 0 ? lo : i === n - 1 ? hi : p.prob * k }));
  }

  // その歌手が曲順のトリか大トリか（state.order の位置。show.toriIndex・ootoriIndex。曲順がなければ false）
  function isClosingSlot(state, singer) {
    const order = state.order || [];
    const i = order.indexOf(singer.id);
    if (i < 0) return false;
    return isClosingAt(i, order.length);
  }

  // 曲順の i 番目（0 から。n 組のうち）がトリか大トリか
  function isClosingAt(i, n) {
    return i === show.toriIndex(n) || i === show.ootoriIndex(n);
  }

  // 位置で大きさの変わる視聴率の上乗せ（%ポイント）：c.value、トリか大トリなら ＋ c.closing（c は config.show.surged・lastStage の形 { value, closing }）
  function slotBoost(c, i, n) {
    return c.value + (isClosingAt(i, n) ? c.closing : 0);
  }

  // 今年の話題の上乗せ（企画書16.4。D-079）：その年に急上昇した歌手が、曲順の i 番目（n 組のうち）で歌うときの分。急上昇していなければ 0
  function surgedBoost(state, singerId, i, n) {
    return isSurged(state, singerId) ? slotBoost(cfg().surged, i, n) : 0;
  }

  // 打診の札に出す、その歌手がその行（placeKeys のキー）の位置で歌うときの今年の話題の上乗せ（T-717。出場者がそろったときの位置。急上昇していなければ null）。
  // 世代の取りこぼしの係数は、出場者がそろうまで決まらないので掛けない（実際に効く分は曲順の surgedBoost）
  show.surgedAt = function (state, singerId, placeKey) {
    const n = Dopa.casting.need();
    return isSurged(state, singerId) ? surgedBoost(state, singerId, show.placeIndex(placeKey, n), n) : null;
  };

  // ラストステージの上乗せ（企画書16.5。T-705）：この番組を引退の場にした歌手が、曲順の i 番目（n 組のうち）で歌うときの分。ほかの歌手は 0
  function lastStageBoost(state, singerId, i, n) {
    return isLastStage(state, singerId) ? slotBoost(cfg().lastStage, i, n) : 0;
  }

  // その歌手が曲順の i 番目（0 から。n 組のうち）で歌うとき、イベント枠の効き目が出るか（T-703。企画書16.2・16.7。D-074 (b2)）：
  // イベント枠の位置（slotIndex）で、今年の流行り trend（season.trendOf。まだ決まっていなければ null）に合う（T-734。D-094 (f4)）。声がけしたかどうかは見ない。曲順がなければ（i が負）false
  function isFeatureFit(trend, singer, i, n) {
    return i >= 0 && i === show.slotIndex(Dopa.config.booking.featureSlot, n) && !!trend && Dopa.season.fits(trend, singer);
  }

  // 出来の value の期待値（見込みに使う）
  function expectedValue(state, singer) {
    const v = cfg().grade.value;
    return show.gradeProbs(state, singer).reduce((a, p) => a + p.prob * (v[p.key] || 0), 0);
  }

  // 審査の得点の最高（docs/api.md 6節の decidedAtLast の「出来の最高の得点」）
  show.maxPoints = function () {
    const pts = cfg().grade.points;
    return Math.max.apply(null, Dopa.config.grades.map((k) => pts[k.key] || 0));
  };

  // ---------------------------------------------------------------------------
  // 視聴率（企画書4節。config.show の頭の注の式）
  // ---------------------------------------------------------------------------

  // 年ごとの他局の強さ（企画書4節「裏番組の強さは年ごとに変わる」、D-026。T-117。config.show.rivalYear の頭の注の式）。
  // { r1, r2, r3 }：その年、その局の数字に全部の時刻で足す分（%ポイント）。
  // そのプレイのシード（state.seed）と年だけで決まる：本筋の乱数（state.rng）は引かず、シードと年から作った別の乱数の流れを使う
  // （乱数の引く順を変えない。プレイヤーの操作・出場者・曲順・出来では変わらない）
  show.rivalYear = function (seed, year) {
    const levels = show.rivalLevels(seed, year);
    const out = {};
    for (const r of cfg().rivals) out[r.key] = r1(cfg().rivalYear.lift + levels[r.key].shift);
    return out;
  };

  // その年の、局ごとの強さの段（{ r1, r2, r3 }。config.show.rivalYear.levels の1つ）。目玉の裏番組（plan.rivalOf。T-721）も同じこの段から決める
  show.rivalLevels = function (seed, year) {
    const ry = cfg().rivalYear;
    const rng = Dopa.rng.create(Dopa.rng.toSeed(ry.stream + ':' + (Number(seed) >>> 0) + ':' + year));
    const out = {};
    for (const r of cfg().rivals) out[r.key] = rng.weighted(ry.levels, (l) => l.rate);
    return out;
  };

  // 他局の数字（{ r1, r2, r3 }）。時刻と、その年の強さ（show.rivalYear の戻り。省くと config の数字のまま）だけで決まる
  // （組み方や出来では変わらない）。0 を下回らない
  show.rivalAt = function (minute, strength) {
    const out = {};
    for (const r of cfg().rivals) {
      const pts = r.points;
      let v = pts[pts.length - 1].value;
      if (minute <= pts[0].at) v = pts[0].value;
      else {
        for (let i = 1; i < pts.length; i += 1) {
          if (minute <= pts[i].at) {
            const a = pts[i - 1];
            const b = pts[i];
            v = a.value + ((b.value - a.value) * (minute - a.at)) / (b.at - a.at);
            break;
          }
        }
      }
      if (strength) v = Math.max(0, v + (strength[r.key] || 0));
      out[r.key] = r1(v);
    }
    return out;
  };

  // 世代ごとの届き方（[数]。generations の並び）：本番に出る出場者（曲順。曲順がまだなければ出場者）の reach[g] の合計。
  // 降板した歌手は出場者と曲順から外れているので数えず、代役は入っているので数える
  show.coverage = function (state) {
    const ids = Array.isArray(state.order) && state.order.length ? state.order : (state.cast || []).map((c) => c.id);
    const out = genKeys().map(() => 0);
    for (const id of ids) {
      const s = singerOf(state, id);
      if (!s) continue;
      out.forEach((v, k) => {
        out[k] = v + (s.reach[k] || 0);
      });
    }
    return out;
  };

  // 世代の取りこぼしの係数（企画書4節「世代の取りこぼし」、D-024。T-117。config.show.shortfall の頭の注の式）。
  // 0〜1。全世代に届いていれば 1（下げない）。自局の数字に掛ける（他局にはかけない）。乱数を引かない
  show.shortfallFactor = function (state) {
    return show.factorOf(show.coverage(state));
  };

  // 届き方（7世代の合計の並び）の、足りなさの合計（世代ごとに 0〜1）と、その係数。おまかせの世代の分（casting.generationPick）と見込み（forecast.js）も
  // この2つを使う（T-729）
  show.lackOf = function (cov) {
    const need = cfg().shortfall.need;
    let lack = 0;
    for (let g = 0; g < cov.length; g += 1) if (cov[g] < need) lack += (need - cov[g]) / need;
    return lack;
  };
  show.factorOf = function (cov) {
    const sf = cfg().shortfall;
    if (!sf || !(sf.strength > 0)) return 1;
    return Math.max(sf.floor, 1 - sf.strength * show.lackOf(cov));
  };

  // 世代の升の線（docs/api.md 12.11）：決まった組が count 組（声がけの枠の数より少なければ、枠の数）のときに、足りている届き方の合計。
  // 出場者がそろったときの need を、組の数の比で縮めたもの
  show.genLine = function (count) {
    return (cfg().shortfall.need * Math.max(Dopa.config.booking.slots.length, count)) / Dopa.casting.need();
  };

  // その届き方が「強く届く」か（裏番組に取られない・離れない・札の K6 と同じ境目）
  show.isStrong = (reach) => reach >= cfg().fatigue.strongAt;

  // つなぎ口（頭の注）。どちらも呼ぶときに show から読む
  show.actBoost = () => () => 0;

  show.programItems = function (state, forecast) {
    const P = Dopa.plan;
    // 企画と司会の決まり rating（全部の世代）・gens（その世代だけ）は係数の前。空気・去年と同じ・司会の当たり外れは係数のあと（plan.flatParts）
    const rules = ['rating', 'gens'].flatMap((kind) => P.rules(state, kind));
    return rules.map((r) => Object.assign({ kind: 'rule', value: r.value, inside: true }, r.gens ? { gens: r.gens } : null)).concat(P.flatParts(state, forecast));
  };

  // 本番の効き目（つなぎ口の2つを、式が読む形にまとめたもの）。forecast は頭の注
  function effects(state, forecast) {
    const sum = (list) => list.reduce((a, x) => a + x.value, 0);
    const items = show.programItems(state, forecast);
    const inside = items.filter((x) => x.inside);
    const byGen = {};
    for (const x of inside) for (const g of x.gens || []) byGen[g] = (byGen[g] || 0) + x.value;
    return {
      before: sum(inside.filter((x) => !x.gens)), // 番組全体に、係数の前で足す分
      byGen, // 世代ごとに、係数の前で足す分
      after: sum(items.filter((x) => !x.inside)), // 番組全体に、係数のあとで足す分
      act: show.actBoost(state, forecast), // 1組ごとに、係数のあとで足す分
      ura: uraOf(state),
      shortfall: show.shortfallFactor(state),
    };
  }

  // 今年の目玉の裏番組の中身（config.show.rivals[].ura）。静かな年と、効き目を止めているあいだ（drain が 0。D-110）は null。どの局かは plan.rivalOf（見出しと同じ）
  function uraOf(state) {
    const r = Dopa.util.find(cfg().rivals, Dopa.plan.rivalOf(state).key);
    return r && r.ura.drain ? r.ura : null;
  }

  // 裏番組が、minute 分の世代 g（generations の k 番目）の数字から取っていく分（%ポイント。T-722。docs/api.md 12.10 の表）。取られない時間：
  // guard 'reach' はその世代に強く届く（fatigue.strongAt 以上）歌手の時間、'hit' は上乗せ（actBoost）のある歌手の時間。歌の前（act なし）は取られる
  function uraDrain(eff, g, k, minute, act) {
    const u = eff.ura;
    if (!u || (u.gens && !u.gens.includes(g)) || (u.until !== undefined && minute >= u.until)) return 0;
    const kept = act && (u.guard === 'hit' ? eff.act(act.singer, act.i, act.n) > 0 : (act.singer.reach[k] || 0) >= cfg().fatigue.strongAt);
    return kept ? 0 : u.drain;
  }

  // 1つの点の世代ごとの数字と自局の数字。act は { singer, value, t0, t1, i, n, closeBonus, highlight, runs } か null（歌の前）
  function pointAt(eff, minute, act) {
    const c = cfg();
    const p = rawAt(eff, minute, act);
    // 世代の取りこぼし：自局の数字（世代ごとの数字を重みで足したもの）に掛ける。世代ごとの数字（gens）にはかけない
    // 1組ごとの上乗せは、掛けたあとに足す（見せた数字のとおりに効く。D-087 (c1)）
    const us = show.meanOf(p.us, act ? eff.act(act.singer, act.i, act.n) : 0, eff.shortfall, eff.after);
    return { us: Dopa.util.clamp(us, c.clamp[0], c.clamp[1]), gens: p.gens };
  }

  // 係数の前の数字 raw（1点でも、点の平均でも）→ 自局の数字：係数を掛け、1組ごとの上乗せ boost と番組全体への上乗せ after を足す（この式はここだけ。T-729）
  show.meanOf = (raw, boost, shortfall, after) => raw * shortfall + boost + after;

  // 1つの点の、世代ごとの数字 gens と、それを重みで足した数字 us（取りこぼしの係数と、そのあとに足すものの前）
  // （見込みは1回で数千点を数えるので、くり返しの中で配列や関数を作らない）
  function rawAt(eff, minute, act) {
    const c = cfg();
    const list = Dopa.config.generations;
    const prog = Dopa.util.clamp((minute - c.start) / (c.end - c.start), 0, 1);
    const scale = 1 + c.singer.lateGain * prog;
    const gens = {};
    let us = 0;
    let common = c.base.start + c.base.rise * prog + eff.before;
    let appeal = 0;
    let perf = 0;
    if (act) {
      const s = act.singer;
      common += act.closeBonus;
      if (act.highlight && minute < act.t0 + c.highlight.minutes) common += act.highlight;
      appeal = c.singer.reachBase + (s.popularity - c.singer.popularityMid) * c.singer.popularityPer + (s.buzz - c.singer.buzzMid) * c.singer.buzzPer;
      const frac = act.t1 > act.t0 ? (minute - act.t0) / (act.t1 - act.t0) : 0;
      perf = act.value * (1 - c.grade.decay * frac);
    }
    for (let k = 0; k < list.length; k += 1) {
      const g = list[k].key;
      let v = common + (eff.byGen[g] || 0) - uraDrain(eff, g, k, minute, act);
      if (act) {
        const reach = act.singer.reach[k] || 0;
        v += scale * reach * appeal;
        v += scale * perf * (c.grade.flat + reach * c.grade.reach);
        const run = act.runs[g] || 0;
        v -= Math.min(c.fatigue.cap, c.fatigue.per * Math.max(0, run - c.fatigue.grace));
      }
      v = Dopa.util.clamp(v, 0, 100);
      gens[g] = v;
      us += (c.generationWeights[g] || 0) * v;
    }
    return { us, gens };
  }

  // 世代ごとの「続けて届いていない組の数」を、この組のあとに進める
  function nextRuns(runs, singer) {
    const c = cfg();
    const out = {};
    genKeys().forEach((g, k) => {
      out[g] = (singer.reach[k] || 0) < c.fatigue.strongAt ? (runs[g] || 0) + 1 : 0;
    });
    return out;
  }

  // 1つの組の時間の点（放送の始まりから curveStep 分ごとの格子のうち、[t0, t1) に入るもの）
  function minutesOf(t0, t1) {
    const c = cfg();
    const out = [];
    let k = Math.ceil((t0 - c.start) / c.curveStep);
    for (let m = c.start + k * c.curveStep; m < t1; m = c.start + ++k * c.curveStep) out.push(m);
    return out;
  }

  // times は企画と司会の決まり close の倍率（plan.times。T-721）
  function closeBonusOf(scores, i, n, times) {
    const keys = Dopa.config.teams.map((t) => t.key);
    return closeBonusAt(Math.abs((scores[keys[0]] || 0) - (scores[keys[1]] || 0)), i, n, times);
  }

  // 組の得点差が diff のときの接戦ボーナス（見込みは決まった得点差で数える。T-729）
  function closeBonusAt(diff, i, n, times) {
    const c = cfg().close;
    return r1(Math.max(0, c.range - diff) * c.per * times * ((i + 1) / n));
  }

  // 前の組の出来が grade（なければ null）のときの、目玉の押し上げ
  function highlightOf(grade) {
    const c = cfg();
    return grade && c.highlight.grades.includes(grade) ? (c.grade.value[grade] || 0) * c.highlight.rate : 0;
  }

  // 歌の前の自局の数字（放送開始の点）
  function openingRating(state) {
    return r1(pointAt(effects(state), cfg().start, null).us);
  }

  // ---------------------------------------------------------------------------
  // 本番（docs/api.md 4節・5節・6節）
  // ---------------------------------------------------------------------------

  // 本番に入るとき：曲順をそろえ、state.show を作る。showStarted の中身 { slots, extras } を返す
  show.start = function (state) {
    show.ensureOrder(state);
    const runs = {};
    const genTotals = {};
    for (const g of genKeys()) {
      runs[g] = 0;
      genTotals[g] = 0;
    }
    const scores = {};
    for (const t of Dopa.config.teams) scores[t.key] = 0;
    state.show = {
      index: 0,
      total: state.order.length,
      scores,
      curve: [],
      results: [],
      runs,
      lastGrade: null,
      rating: openingRating(state),
      genTotals,
      ended: null,
    };
    return { slots: show.slots(state), extras: show.extraKeys(state) };
  };

  // 本番の効き目の文（view の show.extraItems・result.extraItems。show.extras・result.extras は、この文だけの並び）：[{ kind, text, value }]。
  // kind は host（今年の司会）・番組全体の上乗せの項目の kind（programItems の inside でないもの。value は %ポイントで、下がるものは負の数）・ura（裏番組。効き目がある年だけ）。
  // host と ura の value は null
  show.extraItems = function (state) {
    const t = cfg().texts.extras;
    const fill = Dopa.calendar.fill;
    const host = Dopa.plan.host(state.choices.host);
    const out = host ? [{ kind: 'host', text: fill(t.host, { name: host.name }), value: null }] : [];
    for (const x of show.programItems(state)) {
      if (x.inside) continue; // 司会・企画の決まりの分は、司会の行と方針の箱に文がある
      const text = x.kind === 'roll' && x.value < 0 ? t.rollMiss : t[x.kind];
      out.push({ kind: x.kind, text: fill(text, Object.assign({}, x, { value: Math.abs(x.value) })), value: x.value });
    }
    if (uraOf(state)) out.push({ kind: 'ura', text: fill(t.ura, { label: Dopa.plan.rivalOf(state).label }), value: null });
    return out;
  };

  // 本番の効き目のキー（showStarted.extras。[{ kind, id }]。並びは extraItems と同じ。id は host のとき司会の id、ほかは null）
  show.extraKeys = (state) => show.extraItems(state).map((x) => ({ kind: x.kind, id: x.kind === 'host' ? state.choices.host : null }));

  // 次の1組が歌う（state を書き換える。呼んだ側は複製した state を渡す）。rng は Dopa.rng。
  // 戻り：{ performed, ended }（ended は最後の組のときだけ。docs/api.md 6節の performed・showEnded の中身）
  show.perform = function (state, rng) {
    const c = cfg();
    const sh = state.show;
    const n = sh.total;
    const i = sh.index;
    const id = state.order[i];
    const singer = singerOf(state, id);
    const team = teamOf(state, id);
    const grade = rng.weighted(show.gradeProbs(state, singer), (p) => p.prob).key;
    const score = c.grade.points[grade] || 0;
    const keys = Dopa.config.teams.map((t) => t.key);
    const before = Object.assign({}, sh.scores);
    sh.scores[team] = (sh.scores[team] || 0) + score;
    const times = show.times(n);
    const t0 = times[i];
    const t1 = i + 1 < n ? times[i + 1] : c.end;
    const closeBonus = closeBonusOf(sh.scores, i, n, Dopa.plan.times(state, 'close'));
    const eff = effects(state);
    const runs = nextRuns(sh.runs, singer);
    const highlight = highlightOf(sh.lastGrade);
    const act = { singer, value: c.grade.value[grade] || 0, t0, t1, i, n, closeBonus, highlight, runs };
    const ratingBefore = sh.rating;
    const curve = [];
    const strength = show.rivalYear(state.seed, state.year);
    for (const m of minutesOf(t0, t1)) {
      const p = pointAt(eff, m, act);
      const rv = show.rivalAt(m, strength);
      const point = { minute: m, us: r1(p.us) };
      for (const r of c.rivals) point[r.key] = rv[r.key];
      curve.push(point);
      for (const g of Object.keys(p.gens)) sh.genTotals[g] = (sh.genTotals[g] || 0) + p.gens[g];
    }
    for (const p of curve) sh.curve.push(Object.assign({}, p));
    sh.runs = runs;
    sh.lastGrade = grade;
    if (curve.length) sh.rating = curve[curve.length - 1].us;
    sh.results.push({ singerId: id, team, grade, score });
    sh.index = i + 1;
    const performed = {
      index: i,
      singerId: id,
      team,
      grade,
      score,
      scores: Object.assign({}, sh.scores),
      ratingBefore,
      ratingAfter: sh.rating,
      avgAfter: show.avgSoFar(state), // T-729（docs/api.md 12.11。H-079 (3)）：ここまでの平均（最後の組のあとは avgRating と同じ）
      curve,
      closeBonus,
      boost: eff.act(singer, i, n), // その組の時間に足した1組ごとの上乗せ（%ポイント。なければ 0。actBoost）
    };
    let ended = null;
    if (sh.index >= n) {
      // decidedAtLast（docs/api.md 6節の注）：最後の組が歌う前、その組の組が負けているか同点で、差が出来の最高の得点以下
      const other = keys.find((k) => k !== team);
      const gap = (before[other] || 0) - (before[team] || 0);
      const decidedAtLast = gap >= 0 && gap <= show.maxPoints();
      const a = sh.scores[keys[0]];
      const b = sh.scores[keys[1]];
      const winner = a === b ? 'draw' : a > b ? keys[0] : keys[1];
      ended = { scores: Object.assign({}, sh.scores), winner, decidedAtLast, avgRating: show.avgRating(state), rivalAvg: show.rivalAvg(state) };
      sh.ended = { winner, decidedAtLast, avgRating: ended.avgRating, rivalAvg: Object.assign({}, ended.rivalAvg) };
    }
    return { performed, ended };
  };

  // 自局の平均視聴率（curve の点の平均）
  show.avgRating = function (state) {
    const curve = state.show ? state.show.curve : [];
    if (!curve.length) return 0;
    return r1(curve.reduce((a, p) => a + p.us, 0) / curve.length);
  };

  // 自局のここまでの平均（はじめの組が歌う前は null。view の show.avg と performed の avgAfter。T-729）
  show.avgSoFar = (state) => (state.show.curve.length ? show.avgRating(state) : null);

  // 他局の平均（{ r1, r2, r3 }）
  show.rivalAvg = function (state) {
    const curve = state.show ? state.show.curve : [];
    const out = {};
    for (const r of cfg().rivals) out[r.key] = curve.length ? r1(curve.reduce((a, p) => a + p[r.key], 0) / curve.length) : 0;
    return out;
  };

  // 見込みの組ごとの act（pointAt の形。出来は期待値。乱数を引かない）。gap が null なら接戦ボーナスと目玉は 0、数なら組の得点差をそれとして数え、
  // 目玉は前の組の出来の確率での期待値
  function expectedActs(state, gap) {
    const order = (state.order || []).map((id) => singerOf(state, id));
    const n = order.length;
    const times = show.times(n);
    const v = cfg().grade.value;
    const close = gap === null ? 0 : Dopa.plan.times(state, 'close');
    let runs = {};
    let before = null;
    const acts = [];
    order.forEach((singer, i) => {
      if (!singer) return;
      runs = nextRuns(runs, singer);
      const probs = show.gradeProbs(state, singer);
      const mean = (of) => probs.reduce((a, p) => a + p.prob * of(p.key), 0);
      acts.push({
        singer,
        value: mean((k) => v[k] || 0),
        t0: times[i],
        t1: i + 1 < n ? times[i + 1] : cfg().end,
        i,
        n,
        closeBonus: gap === null ? 0 : closeBonusAt(gap, i, n, close),
        highlight: gap === null ? 0 : before || 0,
        runs,
      });
      before = mean(highlightOf);
    });
    return acts;
  }

  // 見込みのための平均視聴率（出来と司会の当たり外れを期待値にし、接戦ボーナスと目玉は入れない。乱数を引かない）
  show.expectedAvg = function (state) {
    const eff = effects(state, true);
    let sum = 0;
    let count = 0;
    for (const act of expectedActs(state, null)) {
      for (const m of minutesOf(act.t0, act.t1)) {
        sum += pointAt(eff, m, act).us;
        count += 1;
      }
    }
    return count ? sum / count : 0;
  };

  // 見込みの部品（T-729。docs/api.md 12.11。乱数を引かない）：曲順の並びの [{ singerId, singer, count（点の数）, raw, rawHit, boost }]。raw はその組の点の、係数の前の
  // 数字の合計（いまの当たりのまま）、rawHit は当たったとしたときの同じ数（裏番組に取られない時間が変わる）、boost はいま当たっている上乗せ。gap は expectedActs と同じ。
  // 平均 ＝ meanOf（raw の合計 ÷ 点の数の合計、（boost × count）の合計 ÷ 点の数の合計、factorOf、番組全体への上乗せ）。上下（config.show.clamp）で切る分だけが expectedAvg と違う
  // cache（省いてよい）は、同じ組・同じ位置・同じ効き目の raw を、くり返し数えないための入れ物（秋を何回も試すあいだだけ使う。同じ年・同じ企画の state どうしで）
  show.forecastParts = function (state, gap, cache) {
    const eff = effects(state, true);
    const won = Object.assign({}, eff, { act: () => 1 });
    const moves = !!eff.ura && eff.ura.guard === 'hit'; // 当たったかで、係数の前の数字が変わる年か
    const same = [state.choices.host, state.choices.stage.join(), state.reuseSet, state.season.trend].join(':');
    return expectedActs(state, gap).map((act) => {
      const minutes = minutesOf(act.t0, act.t1);
      const total = (e) => {
        let sum = 0;
        for (const m of minutes) sum += rawAt(e, m, act).us;
        return sum;
      };
      const boost = eff.act(act.singer, act.i, act.n);
      const key = cache ? [same, act.singer.id, act.i, act.n, act.value, act.highlight, Object.values(act.runs).join('')].join(':') : null;
      let x = key && cache[key];
      if (!x) {
        const raw = total(eff);
        x = { raw, rawHit: moves && !boost ? total(won) : raw };
        if (key) cache[key] = x;
      }
      return { singerId: act.singer.id, singer: act.singer, count: minutes.length, raw: x.raw, rawHit: x.rawHit, boost };
    });
  };

  // 札の「予想」（docs/api.md 12.11。T-729・T-730）：rate(singer, i)＝その歌手が、出場者がそろったときの曲順の i 番目（0 から）で歌うあいだの、自局の数字の平均（当たりは入れない）。
  // ほかの出場者によらない分だけで数える：取りこぼしの係数は 1（どの世代にも届いているとき）、前の組の影響（離れた世代）は入れず、空気・司会・裏番組・イベント枠・
  // 今年の話題・ラストステージは入れる。usual { gap, stage }（D-092 (2)）：その枠で本番にふつう付く分も入れる＝組の得点差が gap のときの接戦ボーナス・前の組が顔ぶれの
  // 平均の歌手のときの目玉・演出 stage（id の並び）
  show.rater = function (state, usual) {
    const n = Dopa.casting.need();
    const plain = Object.assign({}, state, { choices: Object.assign({}, state.choices, { stage: usual.stage }), guest: null });
    const eff = Object.assign(effects(plain, true), { shortfall: 1, act: () => 0 });
    const times = show.times(n).concat([cfg().end]);
    const close = Dopa.plan.times(state, 'close');
    const highlight = state.singers.reduce((a, s) => a + show.gradeProbs(plain, s).reduce((b, p) => b + p.prob * highlightOf(p.key), 0), 0) / state.singers.length;
    return function (singer, i) {
      const order = Array.from({ length: n }, (x, k) => (k === i ? singer.id : null));
      const act = { singer, value: expectedValue(Object.assign({}, plain, { order }), singer), t0: times[i], t1: times[i + 1], i, n, closeBonus: closeBonusAt(usual.gap, i, n, close), highlight: i > 0 ? highlight : 0, runs: nextRuns({}, singer) };
      const minutes = minutesOf(act.t0, act.t1);
      const raw = minutes.reduce((a, m) => a + rawAt(eff, m, act).us, 0) / minutes.length;
      return Dopa.util.clamp(show.meanOf(raw, 0, eff.shortfall, eff.after), cfg().clamp[0], cfg().clamp[1]);
    };
  };

  // 曲順の発表の見込み（{ key, label }。乱数を引かない）
  show.outlook = function (state) {
    const o = cfg().outlook;
    const diff = show.expectedAvg(state) - state.target;
    const key = diff >= o.high ? 'high' : diff >= o.even ? 'even' : 'low';
    const item = Dopa.util.find(Dopa.config.outlooks, key);
    return { key, label: item ? item.label : '' };
  };

  // 勝ち組の文（shu・gin・draw → config.feedTexts.winners の文。なければ ''）。view の show.winnerLabel（M5。T-502 の (o1)）と
  // result.winnerLabel が同じ関数で出す（式を2か所に持たない）
  show.winnerLabel = function (winner) {
    return Dopa.config.feedTexts.winners[winner] || '';
  };

  // view の show（docs/api.md 7節）。toriIndex・ootoriIndex は slots の中のトリ・大トリの位置。slots[].time はその組の時刻（0時からの分。curve[].minute と同じ物差し）、
  // slots[].boost はその組の時間に足す1組ごとの上乗せ（actBoost）。歌う前の組は見込みの数（運で決まるものは期待値）、歌った組は本番の数
  show.showView = function (state) {
    const sh = state.show;
    const n = state.order.length;
    const real = show.actBoost(state);
    const mean = show.actBoost(state, true);
    const extraItems = show.extraItems(state);
    return {
      index: sh.index,
      total: sh.total,
      slots: show.slots(state).map((x, i) => {
        const res = sh.results[i] || null;
        const g = res ? Dopa.util.find(Dopa.config.grades, res.grade) : null;
        return {
          singerId: x.singerId,
          team: x.team,
          time: x.time,
          timeLabel: Dopa.calendar.timeLabel(x.time),
          grade: res ? res.grade : null,
          gradeLabel: g ? g.label : null,
          score: res ? res.score : null,
          boost: (res ? real : mean)(singerOf(state, x.singerId), i, n),
        };
      }),
      scores: Object.assign({}, sh.scores),
      curve: sh.curve.map((p) => Object.assign({}, p)),
      rating: sh.rating,
      rivals: cfg().rivals.map((r) => ({ key: r.key, name: r.name })),
      extras: extraItems.map((x) => x.text),
      extraItems,
      done: sh.index >= sh.total,
      toriIndex: show.toriIndex(n),
      ootoriIndex: show.ootoriIndex(n),
      // 最後の組が歌い終えたあとは、本番の記録（state.show.ended。showEnded と同じ値）の勝ち組とその文。途中は両方 null
      winner: sh.ended ? sh.ended.winner : null,
      winnerLabel: sh.ended ? show.winnerLabel(sh.ended.winner) : null,
      avg: show.avgSoFar(state), // 自局のここまでの平均（はじめの組の前は null）
    };
  };

  Dopa.show = show;
})(typeof globalThis !== 'undefined' ? globalThis : this);
