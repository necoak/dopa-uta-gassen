'use strict';
// 歌手の打診とお断り・出場歌手の発表の組み分け（企画書2節「1年の流れ」・3節「打診とお断り」、D-012・D-020、
// docs/api.md 4節・5節・7節の offer・announce。T-105）。Dopa.casting。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は引かない（返事の抽選の乱数は uta.js が引いて answerOf に渡す）。
// 数値と文はすべて config（offer・announce・outlooks・cast・singer.statRange・plan.themes）から読む。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   cast   = [{ id, fee, feeKey, team }]   承諾した歌手（承諾した順）。fee は提示した額（億円）、team は組み分けの前は null（D-020）
//   offers = { declined: [id], holds: { id: 回数 }, last: { singerId, answer } | null }   今年の打診の記録（年が変わると空にする）
//
// どんな打診の並びでも出場者がそろう決まり（docs/api.md 5節「足りなくなりうるときの手当ては dev-engine が決める」）：
//   頼める歌手（出場が決まっていない・断っていない歌手）の数が、残りの枠の数と同じになったら、その歌手たちは断らず保留にもしない
//   （お断りの確率 0。理由の行に config.offer.texts.lastResort）。お断りは「頼める歌手 > 残りの枠」のときしか起きないので、
//   頼める歌手が残りの枠を下回ることはない。保留は1人に config.offer.holdLimit 回までなので、おまかせは必ず終わる

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const casting = {};

  function cfg() {
    return Dopa.config.offer;
  }

  function round(v, digits) {
    return Dopa.util.round(v, digits);
  }

  // 出場者の数（各組 × 2。docs/api.md 4節）
  casting.need = function () {
    return Dopa.config.cast.perTeam * 2;
  };

  casting.feeOf = function (key) {
    return Dopa.util.find(cfg().fees, key);
  };

  casting.isCast = function (state, id) {
    return state.cast.some((c) => c.id === id);
  };

  // 打診の画面の行の state（docs/api.md 7節：'free'・'cast'・'declined'・'held'）
  casting.statusOf = function (state, id) {
    if (casting.isCast(state, id)) return 'cast';
    if (state.offers.declined.includes(id)) return 'declined';
    if (state.offers.holds[id]) return 'held';
    return 'free';
  };

  // 頼める歌手（出場が決まっていない・断っていない歌手。顔ぶれの並び）。
  // T-107：今年降板した歌手（state.dropouts）も入れない（その年はもう出ない。代役の候補・ケチ進行の替わりの歌手にもならない）
  casting.available = function (state) {
    const dropped = (state.dropouts || []).map((d) => d.singerId);
    return state.singers.filter((s) => !casting.isCast(state, s.id) && !state.offers.declined.includes(s.id) && !dropped.includes(s.id));
  };

  // 頼める歌手の数 − 残りの枠の数（0 なら、頼める歌手はみんな要る）
  casting.slack = function (state) {
    return casting.available(state).length - (casting.need() - state.cast.length);
  };

  // 提示した額（相場 × 提示の倍率。お金の桁で丸める）
  casting.amountOf = function (singer, feeKey) {
    return Dopa.money.round(singer.fee * casting.feeOf(feeKey).rate);
  };

  function pct(p) {
    return Dopa.calendar.fill(cfg().texts.pLabel, { pct: Math.round(p * 100) });
  }

  // 断られる確率の目安と理由（docs/api.md 7節 refusal.<fee> = { amount, p, pLabel, reasons: [{ text, delta }] }）。
  // 勢いの分 ＋ 提示の分 ＋ 相性の分（すでに出場が決まった歌手との仲よし・不仲）を足して config の幅に収める（D-012。見本の refuseChance）。
  // 実際の返事の抽選も、この p を使う
  casting.refusal = function (state, singer, feeKey) {
    const r = cfg().refusal;
    const texts = cfg().texts;
    const fill = Dopa.calendar.fill;
    const reasons = [];
    const buzzPart = Dopa.util.clamp((singer.buzz - r.buzz.from) * r.buzz.per, r.buzz.min, r.buzz.max);
    reasons.push({ text: fill(texts.buzz, { buzz: singer.buzz }), delta: round(buzzPart, r.decimals) });
    const feePart = r.fee[feeKey] || 0;
    if (feePart !== 0) reasons.push({ text: texts.fee[feeKey], delta: round(feePart, r.decimals) });
    for (const c of state.cast) {
      const rel = Dopa.singers.relationBetween(state.relations, singer.id, c.id);
      if (!rel) continue;
      const other = state.singers.find((s) => s.id === c.id);
      reasons.push({ text: fill(texts.relation, { name: other ? other.name : c.id, reason: rel.reason }), delta: round(r.relation[rel.kind] || 0, r.decimals) });
    }
    let p = round(Dopa.util.clamp(reasons.reduce((a, x) => a + x.delta, 0), r.range[0], r.range[1]), r.decimals);
    if (casting.slack(state) <= 0) {
      reasons.push({ text: texts.lastResort, delta: -p });
      p = 0;
    }
    return { amount: casting.amountOf(singer, feeKey), p, pLabel: pct(p), reasons };
  };

  // 保留の確率（頼める歌手がみんな要るとき、保留を使い切った歌手は 0）
  casting.holdChance = function (state, singer) {
    if (casting.slack(state) <= 0) return 0;
    if ((state.offers.holds[singer.id] || 0) >= cfg().holdLimit) return 0;
    return cfg().hold;
  };

  // 返事（roll は 0 以上 1 未満の乱数。p 未満ならお断り、p 以上 p ＋ hold 未満なら保留、それ以外は承諾）
  casting.answerOf = function (roll, p, hold) {
    if (roll < p) return 'decline';
    if (roll < p + hold) return 'hold';
    return 'accept';
  };

  // おまかせ（autoOffer）が次に打診する歌手（docs/api.md 5節の暫定。9.5節の balanced（届く世代の足りないところを埋める）とは違う選び方）：
  // 頼める歌手のうち、相場どおりの額が残りの予算に収まる歌手の中で、人気 ÷ ギャラの高い順（同じなら人気の高い順、顔ぶれの並び）。
  // 収まる歌手がいなければ、いちばん安い歌手（同じなら人気の高い順、顔ぶれの並び。予算を超えてよい）。頼める歌手がいなければ null
  casting.autoPick = function (state) {
    const list = casting.available(state);
    if (!list.length) return null;
    const left = Dopa.money.left(state.money);
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    const fits = list.filter((s) => casting.amountOf(s, 'standard') <= left);
    if (fits.length) {
      return fits.slice().sort((a, b) => b.popularity / b.fee - a.popularity / a.fee || b.popularity - a.popularity || index[a.id] - index[b.id])[0];
    }
    return list.slice().sort((a, b) => casting.amountOf(a, 'standard') - casting.amountOf(b, 'standard') || b.popularity - a.popularity || index[a.id] - index[b.id])[0];
  };

  // ---------------------------------------------------------------------------
  // 出場歌手の発表（組み分け・話題性・注目度・他局の反応・見込み）
  // ---------------------------------------------------------------------------

  function castSingers(state) {
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    return state.cast
      .map((c) => ({ c, s: state.singers.find((x) => x.id === c.id) }))
      .filter((x) => x.s)
      .sort((a, b) => b.s.popularity - a.s.popularity || index[a.s.id] - index[b.s.id]);
  }

  // 最初の組み分け（docs/api.md 5節の暫定：人気の高い順に、朱組・銀組と交互に入れる）。state.cast の team を書く（呼んだ側は複製した state を渡す）
  casting.splitTeams = function (state) {
    const keys = Dopa.config.teams.map((t) => t.key);
    castSingers(state).forEach((x, i) => {
      x.c.team = keys[i % keys.length];
    });
  };

  // 組ごとの歌手の id（人気の高い順）。{ shu: [id], gin: [id] }
  casting.teams = function (state) {
    const out = {};
    for (const t of Dopa.config.teams) out[t.key] = [];
    for (const x of castSingers(state)) if (x.c.team && out[x.c.team]) out[x.c.team].push(x.s.id);
    return out;
  };

  function matches(target, singer) {
    if (!target) return false;
    if (target.genres && target.genres.includes(singer.genre)) return true;
    if (target.tiers && target.tiers.includes(Dopa.singers.tierOf(singer.appearances))) return true;
    return false;
  }

  // 発表で話題性が動く（企画書2節）。出場者それぞれに config.announce.buzz の all（初出場は rookie も）と、
  // 企画会議のテーマの effect.buzz（そのジャンルか格の歌手）を足し、statRange に収める。state.singers を書き換える（呼んだ側は複製した state を渡す）
  casting.announceBuzz = function (state) {
    const b = Dopa.config.announce.buzz;
    const range = Dopa.config.singer.statRange.buzz;
    const theme = state.choices && state.choices.theme ? Dopa.money.theme(state.choices.theme) : null;
    const themeBuzz = theme && theme.effect ? theme.effect.buzz : null;
    for (const c of state.cast) {
      const s = state.singers.find((x) => x.id === c.id);
      if (!s) continue;
      let delta = b.all;
      if (Dopa.singers.tierOf(s.appearances) === 'rookie') delta += b.rookie;
      if (matches(themeBuzz, s)) delta += themeBuzz.value;
      s.buzz = Dopa.util.clamp(s.buzz + delta, range[0], range[1]);
    }
  };

  // 注目度（出場者の話題性の平均。整数。見本の発表の画面）
  casting.attention = function (state) {
    const list = castSingers(state);
    if (!list.length) return 0;
    return Math.round(list.reduce((a, x) => a + x.s.buzz, 0) / list.length);
  };

  casting.rookieCount = function (state) {
    return castSingers(state).filter((x) => Dopa.singers.tierOf(x.s.appearances) === 'rookie').length;
  };

  casting.rivalReaction = function (buzz) {
    const list = Dopa.config.announce.rivalReactions;
    for (const r of list) if (buzz >= r.minBuzz) return r.text;
    return list[list.length - 1].text;
  };

  // 見込み（{ key, label }。乱数を引かない）。点 ＝ 人気の平均 × weights.popularity ＋ 注目度 × weights.buzz
  casting.outlook = function (state) {
    const o = Dopa.config.announce.outlook;
    const list = castSingers(state);
    const pop = list.length ? list.reduce((a, x) => a + x.s.popularity, 0) / list.length : 0;
    const score = pop * o.weights.popularity + casting.attention(state) * o.weights.buzz;
    let key = o.levels[o.levels.length - 1].key;
    for (const l of o.levels) {
      if (score >= l.min) {
        key = l.key;
        break;
      }
    }
    const item = Dopa.util.find(Dopa.config.outlooks, key);
    return { key, label: item ? item.label : '' };
  };

  Dopa.casting = casting;
})(typeof globalThis !== 'undefined' ? globalThis : this);
