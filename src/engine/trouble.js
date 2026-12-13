'use strict';
// 勝手に起きるトラブルと降板の手当て（企画書2節「勝手に起きるもの」・3節「安定度」・5節「スロットの役」・10節「権利」、D-013、
// docs/api.md 4.3節・5節・6節・7節の trouble。T-107）。Dopa.trouble。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側（uta.js の rollRandom）の Dopa.rng を使う。
// 数値と文はすべて config.trouble（と offer.fees・money.lineLabels・cast）から読む。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   trouble     = { singerId, team, kind } | null           いま開いている降板（phase trouble のあいだ）。team は出場歌手の発表の前は null
//   dropouts    = [{ singerId, kind, day, choice, subId }]   今年の降板（手当てを決めた順）。降板した歌手は、その年はもう出ない
//                                                           （出場者・組・曲順から外れ、代役の候補・ケチ進行の替わりの歌手にもならない）
//   dropoutYears = [year]                                   降板が起きた年（年をまたいで残す。企画書 I1。sim は今年の dropouts でも数えられる）
//   happened.heavy                                          今年の重いトラブルの回数（config.trouble.heavy.maxPerYear まで）
//
// 乱数を引く順（uta.js の rollRandom の (d)(e)。どちらかが起きたら、その日はそこで終わる）：
//   (d) 軽いトラブル：chance(light.prob) → 起きたら pick（出場者の誰か）→ weighted（kinds.light の prob）→ tabloid なら between（lightBuzzDelta）
//   (e) 重いトラブル：今年 maxPerYear 回より少なければ chance(dayChance) → 起きたら weighted（誰に。risk の重み）→ weighted（kinds.heavy の prob）
//   shrink・substitute：乱数を引かない
//
// 曲順（T-108）が state.order にあれば、降板した歌手の枠を消す（shrink）か、代役に替える（substitute）。
// state.order の形は T-108 で「出る順の歌手の id の文字列の配列」に決まった（show.js の頭の注）。dropFromOrder は singerId を持つオブジェクトも扱える。
// 枠が消えたときの時刻は、残りの数で割り直す（show.times）。トリ・大トリはいつも最後の2組。
// ケチ進行の「歌手を安い歌手に替える」（money.applyCut）も、曲順があれば dropFromOrder で同じ位置に入れる

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const trouble = {};

  function cfg() {
    return Dopa.config.trouble;
  }

  // 1人の歌手の1日の重いトラブルの起きやすさ（config.trouble.heavy の頭の注の式）
  trouble.risk = function (singer) {
    const h = cfg().heavy;
    const v = h.base + (h.stability.mid - singer.stability) * h.stability.per + (singer.buzz - h.buzz.mid) * h.buzz.per;
    return Dopa.util.clamp(v, h.min, h.max);
  };

  // 出場者（state.cast の並び）の歌手のオブジェクト
  trouble.castSingers = function (state) {
    return state.cast.map((c) => state.singers.find((s) => s.id === c.id)).filter(Boolean);
  };

  // その日に重いトラブルが起きる確率（出場者の risk の合計を dayCap で頭打ち）
  trouble.dayChance = function (state) {
    const sum = trouble.castSingers(state).reduce((a, s) => a + trouble.risk(s), 0);
    return Math.min(cfg().heavy.dayCap, sum);
  };

  // 今年降板した歌手の id
  trouble.droppedIds = function (state) {
    return (state.dropouts || []).map((d) => d.singerId);
  };

  // 起きうる期間か（打診を閉じたあと、本番の前の日まで）
  trouble.inPeriod = function (state, day) {
    const showDay = Dopa.calendar.dayIndex(Dopa.config.calendar.eventDates.show);
    return state.done.includes('offer') && day < showDay && state.cast.length > 0;
  };

  // 軽いトラブルの抽選（(d)）。起きたら state.singers の話題性を書き換え、{ item } を返す。起きなければ null
  trouble.rollLight = function (state, rng, day) {
    const c = cfg();
    if (!rng.chance(c.light.prob)) return null;
    const id = rng.pick(state.cast.map((x) => x.id));
    const s = state.singers.find((x) => x.id === id);
    const kind = rng.weighted(c.kinds.light);
    const fill = Dopa.calendar.fill;
    let text;
    if (kind.key === 'tabloid') {
      const range = Dopa.config.singer.statRange.buzz;
      const before = s.buzz;
      const after = Dopa.util.clamp(before + rng.between(c.lightBuzzDelta[0], c.lightBuzzDelta[1]), range[0], range[1]);
      s.buzz = after;
      text = after !== before ? fill(c.texts.tabloidBuzz, { name: s.name, before, after }) : fill(c.texts.tabloid, { name: s.name });
    } else {
      text = fill(c.texts[kind.key], { name: s.name });
    }
    return { item: Dopa.calendar.feedItem(day, 'trouble', text) };
  };

  // 重いトラブルの抽選（(e)）。起きたら state.trouble と happened.heavy を書き、{ key: 'trouble', detail } を返す。起きなければ null
  trouble.rollHeavy = function (state, rng) {
    const c = cfg();
    if ((state.happened.heavy || 0) >= c.heavy.maxPerYear) return null;
    if (!rng.chance(trouble.dayChance(state))) return null;
    const s = rng.weighted(trouble.castSingers(state), (x) => trouble.risk(x));
    const kind = rng.weighted(c.kinds.heavy);
    const entry = state.cast.find((x) => x.id === s.id);
    const team = entry.team || null;
    state.happened.heavy = (state.happened.heavy || 0) + 1;
    state.trouble = { singerId: s.id, team, kind: kind.key };
    if (!state.dropoutYears.includes(state.year)) state.dropoutYears.push(state.year);
    return { key: 'trouble', detail: { singerId: s.id, team, kind: kind.key } };
  };

  // 代役の候補（docs/api.md 5節の暫定）：出場していない・断っていない・今年降板していない歌手のうち、ギャラの安い順に candidates 人。
  // 同じ額なら人気の高い順、顔ぶれの並び。[{ singer, fee }]（fee は config.trouble.substitute.fee の提示の額）
  trouble.candidates = function (state) {
    const K = Dopa.casting;
    const sub = cfg().substitute;
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    return K.available(state)
      .map((s) => ({ singer: s, fee: K.amountOf(s, sub.fee) }))
      .sort((a, b) => a.fee - b.fee || b.singer.popularity - a.singer.popularity || index[a.singer.id] - index[b.singer.id])
      .slice(0, sub.candidates);
  };

  // 曲順から降板した歌手を消す（toId が null）か、代役に替える（T-108 の曲順の形に合わせる。頭の注）
  trouble.dropFromOrder = function (state, fromId, toId) {
    if (!Array.isArray(state.order)) return;
    const idOf = (x) => (typeof x === 'string' ? x : x && x.singerId);
    if (toId === null) {
      state.order = state.order.filter((x) => idOf(x) !== fromId);
      return;
    }
    state.order = state.order.map((x) => {
      if (idOf(x) !== fromId) return x;
      return typeof x === 'string' ? toId : Object.assign({}, x, { singerId: toId });
    });
  };

  // 降板の手当て（shrink：subId が null。substitute：subId は候補の1人）。state を書き換える（呼んだ側は複製した state を渡す）。
  // 戻り：{ summary, delta }（delta は予算の増減。eventClosed・履歴に使う）
  trouble.resolve = function (state, subId) {
    const c = cfg();
    const m = Dopa.money;
    const fill = Dopa.calendar.fill;
    const labels = Dopa.config.money.lineLabels;
    const t = state.trouble;
    const out = state.singers.find((s) => s.id === t.singerId);
    const kindLabel = (Dopa.util.find(c.kinds.heavy, t.kind) || { label: '' }).label;
    const i = state.cast.findIndex((x) => x.id === t.singerId);
    const entry = state.cast[i];
    let delta = 0;
    let money = state.money;
    if (c.refundDropped) {
      money = m.withoutLine(money, 'singer', entry.id);
      delta = m.round(delta + entry.fee);
    }
    let summary;
    if (subId === null) {
      state.cast.splice(i, 1);
      trouble.dropFromOrder(state, entry.id, null);
      summary = fill(c.texts.shrink, { name: out.name, kind: kindLabel });
    } else {
      const sub = state.singers.find((s) => s.id === subId);
      const amount = Dopa.casting.amountOf(sub, c.substitute.fee);
      // 代役は降板した歌手の組と並びの位置に入る（組がまだなければ null。docs/api.md 4.3節・5節）
      state.cast[i] = { id: sub.id, fee: amount, feeKey: c.substitute.fee, team: entry.team };
      trouble.dropFromOrder(state, entry.id, sub.id);
      money = m.withLines(money, [], [{ key: 'singer', id: sub.id, label: fill(labels.singer, { name: sub.name }), value: amount }]);
      delta = m.round(delta - amount);
      summary = fill(c.texts.substitute, { name: out.name, kind: kindLabel, sub: sub.name, amount });
    }
    state.money = money;
    state.dropouts.push({ singerId: t.singerId, kind: t.kind, day: state.day, choice: subId === null ? 'shrink' : 'substitute', subId });
    state.trouble = null;
    return { summary, delta };
  };

  Dopa.trouble = trouble;
})(typeof globalThis !== 'undefined' ? globalThis : this);
