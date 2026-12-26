'use strict';
// 曲順・本番・視聴率・他局・審査（企画書2節「1年の流れ」の曲順の発表・大晦日 本番、4節「視聴率のしくみ」、5節「スロットの役」の本番の出来、
// docs/api.md 4節・5節・6節・7節の order・show・performed・showEnded。T-108）。Dopa.show。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側（uta.js の perform）の Dopa.rng を使う。
// 数値と文はすべて config（show・grades・plan・stage・guest・cut.reuseSet・teams・generations・feedTexts）から読む。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   order = [singerId] | null     曲順（出る順の歌手の id。曲順の発表に入るときに作り、年が変わると null）。
//                                 組は state.cast の team、時刻は曲順の数から毎回決める（times）。降板（trouble.dropFromOrder）や
//                                 ケチ進行の歌手の入れ替えで枠が消えたり替わったりしても、時刻は残りの数で割り直し、
//                                 トリ・大トリはいつも最後の2組（docs/api.md 5節。出場者は最少で perTeam × 2 − trouble.heavy.maxPerYear 組）
//   show  = { index, total, scores: { shu, gin }, curve: [{ minute, us, r1, r2, r3 }],
//             results: [{ singerId, team, grade, score }], runs: { <世代>: 数 }, lastGrade, rating,
//             genTotals: { <世代>: 数 }, ended: { winner, decidedAtLast, avgRating, rivalAvg } | null } | null
//     index：次に歌う組の番号（＝歌った組の数）。total：本番に入ったときの出場者の数。curve：分ごとの視聴率（config.show.curveStep 分ごと）。
//     runs：世代ごとに、続けて届いていない組の数（企画書4節「同じ世代に強い歌手を続けると、ほかの世代が離れる」）。
//     lastGrade：前の組の出来（目玉の押し上げ）。rating：いまの自局の数字。
//     genTotals：世代ごとの数字を curve の点ごとに足したもの（世代の平均視聴率 ＝ genTotals[g] ÷ curve.length。T-707 でスポンサーの条件の判定がなくなり、エンジンの中では読むところがない）
//
// 乱数を引く順：
//   曲順の発表に入るとき・swap・proceed・本番に入るとき：乱数を引かない
//   perform：weighted を1回（出来。gradeProbs の確率で）。審査の得点・視聴率・他局の数字は出来から決まる（乱数を引かない）
//   年ごとの他局の強さ（rivalYear。T-117）は、state.rng ではなく、シードと年から作った別の乱数の流れで決める（state.rng の進み方は変わらない）
//   世代の取りこぼしの係数（shortfallFactor。T-117）は、本番に出る出場者の reach から決まる（乱数を引かない）
//   今年の話題（state.surged。D-079。T-704）の上乗せは、だれが急上昇したかと曲順の位置だけで決まる（乱数を引かない）
//   ラストステージ（state.retiring。T-705）の上乗せも、だれが引退の場にしたかと曲順の位置だけで決まる（乱数を引かない）
//   出演交渉の当たり（state.bookings の boost。T-716）の上乗せは、だれが当たったかだけで決まる（位置によらない。乱数を引かない。引くのは春の spin）
//
// 企画書16節の文 → 式（7E7。ほかは booking.js の頭の注）：
//   16.4「本番に出ると、その歌手の時間の視聴率に上乗せがあり、トリ・大トリに置くと上乗せが大きい」 → surgedBoost・slotBoost（config.show.surged）。
//        stageFor が足すので、本番の値（perform）と見込み（expectedAvg・outlook）に同じ額が入る。降板した歌手は曲順にいないので効かない
//   16.4「声がけ済みの歌手が急上昇したときも同じ」 → surgedBoost は声がけしたかを見ない
//   16.4「効くのはその年だけ」 → state.surged は年の始めに空になる（uta.js の startYear）
//   16.5「本番で『ラストステージ』になり、視聴率が大きく上がる（トリ・大トリならなおさら）」 → lastStageBoost（config.show.lastStage。今年の話題と
//        同じ slotBoost・stageFor。重なってよい）。だれがラストステージかは growth.isLastStage（T-705。growth.js の頭の注）
//   16.7「（打診で受けてもらった）その歌手は大トリを求める（ほかの歌手の曲順の調整＝しわ寄せ）」 → initialOrder（大トリの位置に置く。そこにいた
//        声がけした歌手はほかの出場者と同じ決まりで置き直され、確定すれば booking.moves の「動かした」になる）
//
//   16.8「当たれば、本番でその歌手の時間の視聴率に上乗せ」「世代の取りこぼしで減らさない」 → pointAt（その歌手が歌う時間の自局の数字に、取りこぼしの
//        係数を掛けたあとで booking.boostOf を足す。世代ごとの数字（gens）には足さない）。expectedAvg・outlook にも同じ額が入る
//
// 毎年ちがう企画会議（企画書16.9。docs/api.md 12.10。T-721・T-722）：企画と司会の決まり rating・gens は係数の前（effects の flat・ruleGens）、
// 空気・去年と同じ・「○組以上」・司会の当たり外れは係数の後（plan.flat）。裏番組（uraDrain）は、その年の目玉の局が世代の数字から取っていく分で、係数の前。
// どれも乱数を引かない（目玉の局と当たり外れは、シードと年だけで決まる）。見込み（expectedAvg・outlook）では、当たり外れは期待値
//
// view と performed に出す上乗せの数（surgedBoost・lastStageBoost。宿題 H-072）：自局の数字には、足したあとで世代の取りこぼしの係数
// （shortfallFactor）が掛かる。だから、掛けたあとの「実際に効く数」（viewBoost）を出す。係数は出場者の届き方だけで決まり、曲順・出来・乱数に
// よらないので、曲順を決める前の見込みと本番が同じ数になる（あとで降板・代役があれば、そのときの出場者で変わる）。
// 視聴率の計算（stageFor）は、いままでどおり掛ける前の数を足してから掛ける（本番の値は変わらない）。
// 出演交渉の当たり（hitBoost。T-716）は係数の外で足すので、札に出した数がそのまま「実際に効く数」
//
// 目標に届く見込み（企画書16.10。docs/api.md 12.11。T-729。数えるのは forecast.js）：視聴率の式はこのファイルの1か所のまま、見込みが要る形に分けて出す：
//   forecastParts … 決まった出場者・曲順の、組ごとの「取りこぼしの係数を掛ける前」の数（当たらなかった・当たったの2つ）。expectedAvg と同じ組の並び
//     （expectedActs）・同じ点（rawAt）から作り、目玉と接戦を期待値で足せる
//   meanOf・factorOf・lackOf・genLine … 部品から平均を組み立てる式・係数・足りなさ・世代の升の線　rater … 札の「予想」（ほかの出場者によらない分だけ）
//   avgSoFar … 本番のここまでの平均（view の show.avg と performed の avgAfter。最後の組のあとは結果の平均と同じ）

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

  // 曲順が出場者と食い違っていれば（曲順の発表の前など）作り直す。state を書き換える（呼んだ側は複製した state を渡す）
  show.ensureOrder = function (state) {
    const ids = state.cast.map((c) => c.id);
    const ok = Array.isArray(state.order) && state.order.length === ids.length && state.order.every((id) => ids.includes(id));
    if (!ok) state.order = show.initialOrder(state);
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
    const theme = Dopa.plan.themeOf(state);
    // T-617（企画書15.2a。docs/api.md 11.7 (u3)）：持ち味の効き目。本番で化ける・大トリの貫禄（トリか大トリのときだけ）は1つ上へ寄せ、
    // ムラがあるは最後に失敗と伝説の名演を × rate
    const S = Dopa.singers;
    const clutch = S.effectOf(singer, 'clutch');
    if (clutch && clutch.value > 0) probs = shiftUp(probs, clutch.value);
    const closer = S.effectOf(singer, 'closer');
    if (closer && closer.value > 0 && isClosingSlot(state, singer)) probs = shiftUp(probs, closer.value);
    // T-703（企画書16.2。config.booking.feature）：イベント枠の位置で歌う、今年の企画に合う歌手（声がけしていなくても効く）
    const feature = Dopa.config.booking.feature;
    if (feature && feature.grade > 0 && isFeatureFit(theme, singer, (state.order || []).indexOf(singer.id), (state.order || []).length)) probs = shiftUp(probs, feature.grade);
    // T-704（企画書16.3「本番の出来が下振れしやすい」。config.booking.move.moodGrade）：約束の枠を動かされて機嫌の下がった歌手
    const mood = Dopa.booking.moodOf(state, singer.id);
    if (mood < 0) probs = shiftDown(probs, Math.min(1, Dopa.config.booking.move.moodGrade * -mood));
    const erratic = S.effectOf(singer, 'erratic');
    if (erratic && typeof erratic.rate === 'number' && erratic.rate !== 1) probs = widen(probs, erratic.rate);
    return probs;
  };

  // 失敗〜名演の確率を value の割合だけ1つ上の出来へ寄せる（持ち味の clutch・closer とイベント枠。合計は1のまま）
  function shiftUp(probs, value) {
    const moved = probs.map((p) => p.prob);
    for (let i = 0; i < probs.length - 1; i += 1) {
      const m = probs[i].prob * value;
      moved[i] -= m;
      moved[i + 1] += m;
    }
    return probs.map((p, i) => Object.assign(p, { prob: moved[i] }));
  }

  // ふつう〜伝説の名演（いちばん下のほかの全部）の確率を value の割合だけ1つ下の出来へ寄せる（shiftUp の逆の形。機嫌の下がり。T-704）
  function shiftDown(probs, value) {
    const moved = probs.map((p) => p.prob);
    for (let i = 1; i < probs.length; i += 1) {
      const m = probs[i].prob * value;
      moved[i] -= m;
      moved[i - 1] += m;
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

  // view と performed に出す上乗せ：世代の取りこぼしの係数を掛けたあとの、自局の数字に実際に効く分（%ポイント。頭の注。宿題 H-072）。
  // 係数は届き方の足し算で決まるので、曲順が違うと浮動小数の端がわずかに違う（0.825 と 0.8250000000000001）。同じ出場者ならどの位置でも同じ数に
  // なるように、端を落としてから掛ける（FACTOR_DIGITS は計算の誤差を落とすための桁で、ゲームの数値ではない）
  const FACTOR_DIGITS = 6;
  function viewBoost(boost, shortfall) {
    return boost * Dopa.util.round(shortfall, FACTOR_DIGITS);
  }

  // その歌手が曲順の i 番目（0 から。n 組のうち）で歌うとき、イベント枠の効き目が出るか（T-703。企画書16.2・16.7。D-074 (b2)）：
  // イベント枠の位置（slotIndex）で、今年の企画に合う（themeFit）。声がけしたかどうかは見ない。曲順がなければ（i が負）false
  function isFeatureFit(theme, singer, i, n) {
    return i >= 0 && i === show.slotIndex(Dopa.config.booking.featureSlot, n) && Dopa.singers.themeFit(singer, theme);
  }

  // イベント枠の位置と、いまそこにいる歌手で効き目が出るか（T-704。D-077 (2)。view の order・show の featureIndex・featureFit）
  function featureView(state) {
    const order = state.order || [];
    const i = show.slotIndex(Dopa.config.booking.featureSlot, order.length);
    const singer = i === null ? null : singerOf(state, order[i]);
    return { featureIndex: i, featureFit: !!singer && isFeatureFit(Dopa.plan.themeOf(state), singer, i, order.length) };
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

  // 本番の効き目のうち、組によらないもの（司会・企画の決まり・演出・急な話・使い回し・裏番組・世代の取りこぼし）
  // forecast：本番の前の見込みか（司会の当たり外れを期待値にする）
  function effects(state, forecast) {
    const config = Dopa.config;
    const ch = state.choices || { stage: [] };
    const theme = Dopa.plan.themeOf(state);
    const stages = (ch.stage || []).map((id) => Dopa.money.stageOption(id)).filter(Boolean);
    const guest = state.guest ? Dopa.money.guestOption(state.guest.id) : null;
    let flat = Dopa.plan.rules(state, 'rating').reduce((a, r) => a + r.value, 0);
    for (const o of stages) if (o.effect.target === 'all') flat += o.effect.value;
    if (state.reuseSet) flat -= config.cut.reuseSet.ratingLoss;
    const ruleGens = {};
    for (const r of Dopa.plan.rules(state, 'gens')) for (const g of r.gens) ruleGens[g] = (ruleGens[g] || 0) + r.value;
    return {
      flat,
      theme,
      ruleGens,
      after: Dopa.plan.flat(state, forecast), // 番組全体に、取りこぼしの係数の外で足す分（空気・去年と同じ・「○組以上当たると」・司会の当たり外れ。T-721・T-722）
      ura: uraOf(state),
      stages,
      star: (singer, i, n) => surgedBoost(state, singer.id, i, n) + lastStageBoost(state, singer.id, i, n), // 今年の話題とラストステージ
      hit: (singer) => Dopa.booking.boostOf(state, singer.id), // 出演交渉の当たり（T-716。取りこぼしの係数の外で足す）
      guest: guest && state.guest ? { at: state.guest.at, length: state.guest.length, boost: guest.boost } : null,
      shortfall: show.shortfallFactor(state),
    };
  }

  // その演出が、曲順の i 番目（n 組のうち）の歌手の時間だけに足す分（ジャンルの演出と、大トリの演出。全体の演出は 0）
  function stageValue(o, singer, i, n) {
    if (o.effect.target === 'genres' && singer && o.effect.genres && o.effect.genres.includes(singer.genre)) return o.effect.value;
    return o.effect.target === 'ootori' && i === n - 1 ? o.effect.value : 0;
  }

  // 1つの組の時間の、その組だけに効く演出（stageValue）と、イベント枠の効き目（T-703。config.booking.feature.rating）と、
  // 今年の話題の上乗せ（D-079。config.show.surged）と、ラストステージの上乗せ（T-705。config.show.lastStage）
  function stageFor(eff, singer, i, n) {
    let v = 0;
    for (const o of eff.stages) v += stageValue(o, singer, i, n);
    const feature = Dopa.config.booking.feature;
    if (feature && feature.rating && singer && isFeatureFit(eff.theme, singer, i, n)) v += feature.rating;
    if (singer) v += eff.star(singer, i, n);
    return v;
  }

  // 今年の目玉の裏番組の中身（config.show.rivals[].ura。静かな年は null）。どの局かは plan.rivalOf（見出しと同じ）
  function uraOf(state) {
    const r = Dopa.util.find(cfg().rivals, Dopa.plan.rivalOf(state).key);
    return r ? r.ura : null;
  }

  // 裏番組が、minute 分の世代 g（generations の k 番目）の数字から取っていく分（%ポイント。T-722。docs/api.md 12.10 の表）。取られない時間：
  // guard 'reach' はその世代に強く届く（fatigue.strongAt 以上）歌手の時間、'hit' は出演交渉で当たった歌手の時間。歌の前（act なし）は取られる
  function uraDrain(eff, g, k, minute, act) {
    const u = eff.ura;
    if (!u || (u.gens && !u.gens.includes(g)) || (u.until !== undefined && minute >= u.until)) return 0;
    const kept = act && (u.guard === 'hit' ? eff.hit(act.singer) > 0 : (act.singer.reach[k] || 0) >= cfg().fatigue.strongAt);
    return kept ? 0 : u.drain;
  }

  function guestAt(eff, minute) {
    return eff.guest && minute >= eff.guest.at && minute < eff.guest.at + eff.guest.length ? eff.guest.boost : 0;
  }

  // 演出 ids が、曲順の i 番目（n 組のうち）の歌手の時間に足す分（%ポイント。全体の分も入れる。係数の前。作戦の軽い点が使う。T-729）
  show.stageGain = function (ids, singer, i, n) {
    let v = 0;
    for (const id of ids) {
      const o = Dopa.money.stageOption(id);
      v += o.effect.target === 'all' ? o.effect.value : stageValue(o, singer, i, n);
    }
    return v;
  };

  // 1つの点の世代ごとの数字と自局の数字。act は { singer, value, t0, t1, i, n, closeBonus, highlight, runs } か null（歌の前）
  function pointAt(eff, minute, act) {
    const c = cfg();
    const p = rawAt(eff, minute, act);
    // 世代の取りこぼし：自局の数字（世代ごとの数字を重みで足したもの）に掛ける。世代ごとの数字（gens）にはかけない
    // 出演交渉の当たりは、掛けたあとに足す（札の数字のとおりに効く。D-087 (c1)）
    const us = show.meanOf(p.us, act ? eff.hit(act.singer) : 0, eff.shortfall, eff.after);
    return { us: Dopa.util.clamp(us, c.clamp[0], c.clamp[1]), gens: p.gens };
  }

  // 係数の前の数字 raw（1点でも、点の平均でも）→ 自局の数字：係数を掛け、当たりの上乗せ boost と番組全体への上乗せ after を足す（この式はここだけ。T-729）
  show.meanOf = (raw, boost, shortfall, after) => raw * shortfall + boost + after;

  // 1つの点の、世代ごとの数字 gens と、それを重みで足した数字 us（取りこぼしの係数・当たり・番組全体への上乗せの前）
  // （見込みは1回で数千点を数えるので、くり返しの中で配列や関数を作らない）
  function rawAt(eff, minute, act) {
    const c = cfg();
    const list = Dopa.config.generations;
    const prog = Dopa.util.clamp((minute - c.start) / (c.end - c.start), 0, 1);
    const scale = 1 + c.singer.lateGain * prog;
    const gens = {};
    let us = 0;
    let common = c.base.start + c.base.rise * prog + eff.flat + guestAt(eff, minute);
    let appeal = 0;
    let perf = 0;
    if (act) {
      const s = act.singer;
      common += act.closeBonus + stageFor(eff, s, act.i, act.n);
      if (act.highlight && minute < act.t0 + c.highlight.minutes) common += act.highlight;
      appeal = c.singer.reachBase + (s.popularity - c.singer.popularityMid) * c.singer.popularityPer + (s.buzz - c.singer.buzzMid) * c.singer.buzzPer;
      const frac = act.t1 > act.t0 ? (minute - act.t0) / (act.t1 - act.t0) : 0;
      perf = act.value * (1 - c.grade.decay * frac);
    }
    for (let k = 0; k < list.length; k += 1) {
      const g = list[k].key;
      let v = common + (eff.ruleGens[g] || 0) - uraDrain(eff, g, k, minute, act);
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

  // 得点差がずっと diff のときの、出場者がそろった年の接戦ボーナスの平均（作戦の軽い点。T-729）
  show.closeMean = function (state, diff) {
    const n = Dopa.casting.need();
    const times = Dopa.plan.times(state, 'close');
    let sum = 0;
    for (let i = 0; i < n; i += 1) sum += closeBonusAt(diff, i, n, times);
    return sum / n;
  };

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

  // 本番の効き目のキー（showStarted.extras。[{ kind, id }]。kind は host・stage・guest・reuseSet・air・repeat・hits・roll・ura・lastStage・surged・hit、id は reuseSet〜ura では null、
  // surged（今年の話題。D-079）と lastStage（ラストステージ。T-705）と hit（出演交渉の当たり。T-716）では曲順にいる歌手の id で、出る順に1人1つ）
  show.extraKeys = function (state) {
    const ch = state.choices || { stage: [] };
    const out = [];
    if (ch.host) out.push({ kind: 'host', id: ch.host });
    for (const id of ch.stage || []) out.push({ kind: 'stage', id });
    if (state.guest) out.push({ kind: 'guest', id: state.guest.id });
    if (state.reuseSet) out.push({ kind: 'reuseSet', id: null });
    for (const x of Dopa.plan.flatParts(state)) out.push({ kind: x.kind, id: null }); // T-722：番組全体への上乗せ（空気・去年と同じ・○組以上・司会の当たり外れ）
    if (uraOf(state)) out.push({ kind: 'ura', id: null }); // T-722：裏番組（静かな年はなし）
    for (const id of state.order || []) if (isLastStage(state, id)) out.push({ kind: 'lastStage', id });
    for (const id of state.order || []) if (isSurged(state, id)) out.push({ kind: 'surged', id });
    for (const id of state.order || []) if (Dopa.booking.hitOf(state, id)) out.push({ kind: 'hit', id });
    return out;
  };

  // 本番の効き目の文（view の show.extraItems・result.extraItems。show.extras・result.extras は、この文だけの並び）：[{ kind, text, value }]。
  // kind は extraKeys と同じ。value は番組全体への上乗せ（%ポイント。下がるものは負の数）で、air・repeat・hits・roll だけ。ほかは null（T-723）。
  // ラストステージ・今年の話題・出演交渉の当たりは、何人いてもそれぞれ1つの文にまとめて後ろに置く
  show.extraItems = function (state) {
    const t = cfg().texts.extras;
    const fill = Dopa.calendar.fill;
    const keys = show.extraKeys(state);
    const flat = Dopa.plan.flatParts(state);
    const grouped = ['lastStage', 'surged', 'hit'];
    const textOf = (x) => {
      if (x.kind === 'host') return fill(t.host, { name: Dopa.plan.host(x.id).name });
      if (x.kind === 'stage') return fill(t.stage, { name: Dopa.money.stageOption(x.id).name });
      if (x.kind === 'guest') {
        const g = Dopa.money.guestOption(x.id);
        return fill(t.guest, { name: g.name, what: g.what });
      }
      if (x.kind === 'reuseSet') return t.reuseSet;
      return fill(t.ura, { label: Dopa.plan.rivalOf(state).label });
    };
    const items = keys.filter((x) => !grouped.includes(x.kind)).map((x) => {
      const p = flat.find((y) => y.kind === x.kind);
      if (!p) return { kind: x.kind, text: textOf(x), value: null };
      return { kind: x.kind, text: fill(x.kind === 'roll' && p.value < 0 ? t.rollMiss : t[x.kind], { value: Math.abs(p.value), need: p.need, host: p.host }), value: p.value };
    });
    const lines = grouped
      .map((kind) => ({ kind, names: keys.filter((x) => x.kind === kind).map((x) => singerOf(state, x.id).name) }))
      .filter((x) => x.names.length)
      .map((x) => ({ kind: x.kind, text: fill(t[x.kind], { names: x.names.join(Dopa.config.feedTexts.listSeparator) }), value: null }));
    return items.concat(lines);
  };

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
    let guestBoost = 0;
    const strength = show.rivalYear(state.seed, state.year);
    for (const m of minutesOf(t0, t1)) {
      const p = pointAt(eff, m, act);
      const rv = show.rivalAt(m, strength);
      const point = { minute: m, us: r1(p.us) };
      for (const r of c.rivals) point[r.key] = rv[r.key];
      curve.push(point);
      for (const g of Object.keys(p.gens)) sh.genTotals[g] = (sh.genTotals[g] || 0) + p.gens[g];
      if (guestAt(eff, m) > 0) guestBoost = guestAt(eff, m);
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
      guestBoost,
      feature: isFeatureFit(eff.theme, singer, i, n), // T-704（D-077 (2)）：イベント枠の効き目が出たか
      surged: isSurged(state, id), // T-704（D-079）：今年の話題の上乗せが付いたか
      surgedBoost: viewBoost(surgedBoost(state, id, i, n), eff.shortfall), // その上乗せ（実際に効く分。%ポイント。なければ 0。H-072）
      lastStage: isLastStage(state, id), // T-705（企画書16.5）：ラストステージだったか
      lastStageBoost: viewBoost(lastStageBoost(state, id, i, n), eff.shortfall), // その上乗せ（同じ）
      hit: !!Dopa.booking.hitOf(state, id), // T-716（企画書16.8）：出演交渉のスロットが当たった歌手か
      hitBoost: Dopa.booking.boostOf(state, id), // その上乗せ（係数を掛けないので、札の数字のまま。なければ 0）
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
    const won = Object.assign({}, eff, { hit: () => 1 });
    const moves = !!eff.ura && eff.ura.guard === 'hit'; // 当たったかで、係数の前の数字が変わる年か
    const same = [state.choices.host, state.choices.stage.join(), state.reuseSet].join(':');
    return expectedActs(state, gap).map((act) => {
      const minutes = minutesOf(act.t0, act.t1);
      const total = (e) => {
        let sum = 0;
        for (const m of minutes) sum += rawAt(e, m, act).us;
        return sum;
      };
      const boost = eff.hit(act.singer);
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

  // 札の「予想」（docs/api.md 12.11。T-729・T-730）：rate(singer, i, boost, raw)＝その歌手が、出場者がそろったときの曲順の i 番目（0 から）で歌うあいだの、自局の数字の平均。
  // boost は当たりの上乗せ（当たっていなければ 0）。ほかの出場者によらない分だけで数える：取りこぼしの係数は 1（どの世代にも届いているとき）、前の組の影響
  // （離れた世代）は入れず、空気・司会・裏番組・イベント枠・今年の話題・ラストステージは入れる。raw が true なら係数の前の数字（番組全体への上乗せの前）。
  // usual { gap, stage }（D-092 (2)）：その枠で本番にふつう付く分も入れる＝組の得点差が gap のときの接戦ボーナス・前の組が顔ぶれの平均の歌手のときの目玉・演出 stage（id の並び）。
  // 省けばどれも 0（作戦の軽い点は、組の全体で別に足す）
  show.rater = function (state, usual) {
    const n = Dopa.casting.need();
    const plain = Object.assign({}, state, { choices: Object.assign({}, state.choices, { stage: usual ? usual.stage : [] }), guest: null });
    const eff = Object.assign(effects(plain, true), { shortfall: 1 });
    const guarded = !!eff.ura && eff.ura.guard === 'hit';
    const times = show.times(n).concat([cfg().end]);
    const close = usual ? Dopa.plan.times(state, 'close') : 0;
    const gradeMean = (singer, of) => show.gradeProbs(plain, singer).reduce((a, p) => a + p.prob * of(p.key), 0);
    const highlight = usual ? state.singers.reduce((a, s) => a + gradeMean(s, highlightOf), 0) / state.singers.length : 0;
    const cache = {}; // 歌手・位置・（当たりで裏番組に取られなくなる年だけ）当たったかごとの、係数の前の数字の平均
    const rawOf = (singer, i, hit) => {
      const order = Array.from({ length: n }, (x, k) => (k === i ? singer.id : null));
      const closeBonus = usual ? closeBonusAt(usual.gap, i, n, close) : 0;
      const act = { singer, value: expectedValue(Object.assign({}, plain, { order }), singer), t0: times[i], t1: times[i + 1], i, n, closeBonus, highlight: i > 0 ? highlight : 0, runs: nextRuns({}, singer) };
      const e = Object.assign({}, eff, { hit: () => hit });
      const minutes = minutesOf(act.t0, act.t1);
      return minutes.reduce((a, m) => a + rawAt(e, m, act).us, 0) / minutes.length;
    };
    return function (singer, i, boost, raw) {
      const hit = guarded && boost > 0 ? 1 : 0;
      const key = singer.id + ':' + i + ':' + hit;
      if (cache[key] === undefined) cache[key] = rawOf(singer, i, hit);
      return raw ? cache[key] : Dopa.util.clamp(show.meanOf(cache[key], boost, eff.shortfall, eff.after), cfg().clamp[0], cfg().clamp[1]);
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

  // view の曲順の枠（[{ singerId, team, time, timeLabel, slotKey, booked, mood, surgedBoost, surgedClosing,
  // lastStage, lastStageBoost, lastStageClosing, hitBoost }]）と、呼んだ急な話の時刻（{ time, timeLabel } | null）。
  // view の order と show が同じ関数から出す（式を2か所に持たない。docs/api.md 7節「view の書き足し（M4。T-401）」の (n2)）
  // T-704（docs/api.md 12.3 (w5)）：slotKey はその位置の枠のキー（声がけの枠でない位置は null）、booked はその歌手の約束の枠のキー（声がけしていなければ
  // null）、mood はその歌手のいまの機嫌（0 か負の数。曲順を確定する前は 0）。
  // surgedBoost はいまの位置で歌うときの今年の話題の上乗せ（実際に効く分。%ポイント。急上昇していなければ 0。H-072）、surgedClosing はそこに
  // トリ・大トリの分が入るか（D-079）。T-705：lastStage はラストステージの歌手か、lastStageBoost・lastStageClosing はその上乗せで、同じ形
  function slotViews(state) {
    const tl = Dopa.money.timeLabel;
    const list = show.slots(state);
    const shortfall = show.shortfallFactor(state);
    const keyAt = {};
    for (const s of Dopa.config.booking.slots) {
      const i = show.slotIndex(s.key, list.length);
      if (i !== null) keyAt[i] = s.key;
    }
    return list.map((x, i) => ({
      singerId: x.singerId,
      team: x.team,
      time: x.time,
      timeLabel: tl(x.time),
      slotKey: keyAt[i] || null,
      booked: Dopa.booking.slotOfSinger(state, x.singerId),
      mood: Dopa.booking.moodOf(state, x.singerId),
      surgedBoost: viewBoost(surgedBoost(state, x.singerId, i, list.length), shortfall),
      surgedClosing: isSurged(state, x.singerId) && isClosingAt(i, list.length),
      lastStage: isLastStage(state, x.singerId),
      lastStageBoost: viewBoost(lastStageBoost(state, x.singerId, i, list.length), shortfall),
      lastStageClosing: isLastStage(state, x.singerId) && isClosingAt(i, list.length),
      hitBoost: Dopa.booking.boostOf(state, x.singerId), // T-716：出演交渉の当たりの上乗せ（位置によらない。なければ 0）
    }));
  }
  function guestAtView(state) {
    const g = state.guest;
    return g ? { time: g.at, timeLabel: Dopa.money.timeLabel(g.at) } : null;
  }

  // view の order（docs/api.md 7節）。T-704（docs/api.md 12.3 (w5)。企画書16.4「決める前に見せる」）：adjust は「いまのまま確定したら」動かしたことになる
  // 歌手 [{ singerId, slot, cost, mood }]、adjustCost はその調整費の合計、leftAfterAdjust は確定したあとの budget.left（なければいまの残り）。
  // outlook も、確定したあとの機嫌で数える。どれも確定（uta.js の closeOrder）と同じ booking.moves・withMoves から出す。
  // T-707（docs/api.md 12.5）：breaks・leftAfterBreaks はスポンサーの縛りの見込み（調整費を払ったあとの state から binds.preview）
  show.orderView = function (state) {
    const n = (state.order || []).length;
    const moves = Dopa.booking.moves(state);
    const after = Dopa.booking.withMoves(state, moves);
    const broken = Dopa.binds.preview(after, 'order');
    return {
      slots: slotViews(state),
      toriIndex: show.toriIndex(n),
      ootoriIndex: show.ootoriIndex(n),
      guestAt: guestAtView(state),
      outlook: show.outlook(after),
      featureIndex: featureView(state).featureIndex, // T-704（D-077 (2)）：イベント枠の位置（0 から）
      featureFit: featureView(state).featureFit, //   いまそこにいる歌手がテーマに合う（効き目が出る）か
      adjust: moves,
      adjustCost: Dopa.booking.moveCost(moves),
      leftAfterAdjust: Dopa.money.left(after.money),
      breaks: broken.breaks,
      leftAfterBreaks: broken.leftAfterBreaks,
    };
  };

  // 勝ち組の文（shu・gin・draw → config.feedTexts.winners の文。なければ ''）。view の show.winnerLabel（M5。T-502 の (o1)）と
  // result.winnerLabel が同じ関数で出す（式を2か所に持たない）
  show.winnerLabel = function (winner) {
    return Dopa.config.feedTexts.winners[winner] || '';
  };

  // view の show（docs/api.md 7節）。toriIndex・ootoriIndex は M3（T-301。7節「view の書き足し（M3）」の (m1)。宿題 H-039 の (1)）：
  // slots の中のトリ・大トリの位置。view の order と同じ関数（show.toriIndex・ootoriIndex）で出す（式を2か所に持たない）。
  // slots[].time・guestAt は M4（T-401。7節「view の書き足し（M4）」の (n2)。宿題 H-039 の (2)）：view の order と同じ関数
  // （slotViews・guestAtView）から出す。time はその組の時刻（0時からの分。curve[].minute と同じ物差し）
  show.showView = function (state) {
    const sh = state.show;
    const n = (state.order || []).length;
    return {
      index: sh.index,
      total: sh.total,
      slots: slotViews(state).map((x, i) => {
        const res = sh.results[i] || null;
        const g = res ? Dopa.util.find(Dopa.config.grades, res.grade) : null;
        return { singerId: x.singerId, team: x.team, timeLabel: x.timeLabel, grade: res ? res.grade : null, gradeLabel: g ? g.label : null, score: res ? res.score : null, time: x.time, slotKey: x.slotKey, booked: x.booked, mood: x.mood, surgedBoost: x.surgedBoost, surgedClosing: x.surgedClosing, lastStage: x.lastStage, lastStageBoost: x.lastStageBoost, lastStageClosing: x.lastStageClosing, hitBoost: x.hitBoost };
      }),
      scores: Object.assign({}, sh.scores),
      curve: sh.curve.map((p) => Object.assign({}, p)),
      rating: sh.rating,
      rivals: cfg().rivals.map((r) => ({ key: r.key, name: r.name })),
      extras: show.extraItems(state).map((x) => x.text),
      done: sh.index >= sh.total,
      toriIndex: show.toriIndex(n),
      ootoriIndex: show.ootoriIndex(n),
      guestAt: guestAtView(state), // M4（T-401。(n2)）
      featureIndex: featureView(state).featureIndex, // T-704（D-077 (2)）：order と同じ
      featureFit: featureView(state).featureFit,
      // M5（T-502。7節「view の書き足し（M5）」の (o1)。宿題 H-052 (4)）：最後の組が歌い終えたあとは本番の記録（state.show.ended。
      // perform が showEnded と同じ値を書く）の勝ち組とその文。途中は両方 null
      winner: sh.ended ? sh.ended.winner : null,
      winnerLabel: sh.ended ? show.winnerLabel(sh.ended.winner) : null,
      avg: show.avgSoFar(state), // T-729（docs/api.md 12.11。H-079 (3)）：自局のここまでの平均（はじめの組の前は null）
      extraItems: show.extraItems(state), // T-723：extras の文に、種類と上乗せの数を付けたもの（並びは extras と同じ）
    };
  };

  Dopa.show = show;
})(typeof globalThis !== 'undefined' ? globalThis : this);
