'use strict';
// 育成スピン（企画書2節「春・夏・秋に1回ずつ、注目する歌手を1組選んでスロットを回す。選んだ歌手の勢い・人気が上がる
// （はずれでも下がらない）」・5節「育成スピンの役」、D-041。docs/api.md 3節の注「予定のイベントのキーと phase の名前」・
// 5節「育成スピンの決まり」・6節 trainSpun・7節 view の train。T-153）。Dopa.train。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側の Dopa.rng を使う。
// 数値と文はすべて config（train・singer.statRange・singer.ranks・singer.showRanks・ambient.fieldLabels）から読む。
//
// state の train（phase train のあいだ。proceed で null。uta.js の頭の注）：
//   { season, spun, singerId, outcome, changes: [{ field, before, after }] }
//   回す前は singerId・outcome が null で changes が空。回したあとの changes は人気 → 話題性の順にいつも2行（動かなかった数値も before ＝ after）
//
// 乱数を引く順（spin。1回で3つ。変えると、育成スピンのあとの結果が全部変わる。docs/api.md 1節）：
//   weighted（役。outcomes の prob）→ 人気の幅（next を1つ。下の drawIn）→ 話題性の幅（next を1つ）
//   幅が [0, 0]（はずれ）でも、上限で止まっても、同じ3つを引く。Dopa.rng.between は幅が1つ（min ＝ max）だと乱数を引かないので、
//   幅の数は between を使わず drawIn（next を必ず1回）で引く（引いた数の決まりは between と同じ：min 以上 max 以下の整数）。
//   ギャラの相場（fee）・歌唱力・安定度・届く世代・出場回数・相性は動かさない（D-043：相場は年をまたぐときだけ）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const train = {};

  function cfg() {
    return Dopa.config.train;
  }

  // 上げる数値（並びは trainSpun.changes の並び：人気 → 話題性）
  train.FIELDS = ['popularity', 'buzz'];

  // 予定のイベントのキー（trainSpring など）→ 季節（{ key, label, event }）。育成スピンの予定のイベントでなければ null
  train.seasonOfEvent = function (eventKey) {
    for (const s of cfg().seasons) if (s.event === eventKey) return s;
    return null;
  };

  // 季節のキー → 季節
  train.season = function (key) {
    return Dopa.util.find(cfg().seasons, key);
  };

  // 予定のイベントのキー → それが開く phase の名前（育成スピンの3つは train、ほかはキーと同じ）
  train.phaseOf = function (eventKey) {
    return train.seasonOfEvent(eventKey) ? 'train' : eventKey;
  };

  // phase train を開いたときの state.train
  train.open = function (seasonKey) {
    return { season: seasonKey, spun: false, singerId: null, outcome: null, changes: [] };
  };

  function rankOf(value) {
    return Dopa.config.singer.showRanks ? Dopa.singers.rankOf(value) : null;
  }

  // ランクの文字の並び（上が先）での位置。小さいほど上
  function rankIndex(rank) {
    return Dopa.config.singer.ranks.findIndex((r) => r.rank === rank);
  }

  // 1つの変化のランクが上がったか（showRanks が false なら false）
  train.rankedUp = function (change) {
    if (change.rankBefore === null || change.rankAfter === null || change.rankBefore === undefined) return false;
    return rankIndex(change.rankAfter) < rankIndex(change.rankBefore);
  };

  // 6節 trainSpun.changes の形（state の changes にランクを足したもの）
  train.eventChanges = function (changes) {
    return changes.map((c) => ({ field: c.field, before: c.before, after: c.after, rankBefore: rankOf(c.before), rankAfter: rankOf(c.after) }));
  };

  // min 以上 max 以下の整数。幅が1つでも next を1回引く（引く数を役によらず決まった数にするため。頭の注）
  function drawIn(rng, min, max) {
    const r = rng.next();
    return max <= min ? min : min + Math.floor(r * (max - min + 1));
  }

  // スロットを回す（state を書き換える。呼んだ側は複製した state を渡す）。乱数は頭の注の順に3つ。
  // 戻り：trainSpun の中身 { season, singerId, outcome, changes }
  train.spin = function (state, rng, singerId) {
    const c = cfg();
    const range = Dopa.config.singer.statRange;
    const singer = state.singers.find((s) => s.id === singerId);
    const outcome = rng.weighted(c.outcomes, (o) => o.prob);
    const changes = [];
    for (const field of train.FIELDS) {
      const w = outcome[field];
      const add = drawIn(rng, w[0], w[1]);
      const before = singer[field];
      // 下げない：上限より上の値（ないはず）でも before より小さくしない
      const after = Math.max(before, Dopa.util.clamp(before + add, range[field][0], range[field][1]));
      singer[field] = after;
      changes.push({ field, before, after });
    }
    const t = state.train;
    t.spun = true;
    t.singerId = singerId;
    t.outcome = outcome.key;
    t.changes = changes;
    return { season: t.season, singerId, outcome: outcome.key, changes: train.eventChanges(changes) };
  };

  // 1つの数値の、その役でランクが上がる割合（幅の整数はどれも同じ確からしさ＝drawIn。spin と同じ after の式）
  function rankUpShare(singer, field, w) {
    const range = Dopa.config.singer.statRange[field];
    const before = singer[field];
    const rankBefore = rankIndex(Dopa.singers.rankOf(before));
    const hi = Math.max(w[0], w[1]);
    let up = 0;
    for (let add = w[0]; add <= hi; add += 1) {
      const after = Math.max(before, Dopa.util.clamp(before + add, range[0], range[1]));
      if (rankIndex(Dopa.singers.rankOf(after)) < rankBefore) up += 1;
    }
    return up / (hi - w[0] + 1);
  }

  // その歌手で1回回したときに、人気か話題性のランクが1つ以上上がる確率（docs/api.md 2節「T-204 の部品」・7節 (v2)。T-204）。
  // spin が引きうるすべての場合（役 × 人気の幅の整数 × 話題性の幅の整数）を数え上げる（ためしに回して数えない）。
  // 役の確率は spin の weighted と同じく prob の合計で割ったもの。人気と話題性の幅は別々に引くので 1 −（1 − u人気）（1 − u話題性）で合わせる。
  // 乱数を引かず、singer を書き換えない
  train.rankUpChance = function (singer) {
    const outcomes = cfg().outcomes;
    const total = outcomes.reduce((a, o) => a + o.prob, 0);
    if (!(total > 0)) return 0;
    let p = 0;
    for (const o of outcomes) {
      if (!(o.prob > 0)) continue;
      let stay = 1;
      for (const field of train.FIELDS) stay *= 1 - rankUpShare(singer, field, o[field]);
      p += (o.prob / total) * (1 - stay);
    }
    return p;
  };

  // 数値が上限（statRange の上）に届いている数値の名前（FIELDS の並び。docs/api.md 7節 (v2)。T-204）
  train.capped = function (singer) {
    const range = Dopa.config.singer.statRange;
    return train.FIELDS.filter((field) => singer[field] >= range[field][1]);
  };

  // view の train.rows（docs/api.md 7節 (v2)。T-204）。list は view の singers と同じ並びの歌手（state の歌手）。乱数を引かない
  train.rows = function (list) {
    const c = cfg();
    const show = Dopa.config.singer.showRanks;
    return list.map((s) => {
      let rankUp = null;
      if (show) {
        const p = train.rankUpChance(s);
        rankUp = { p, pLabel: Dopa.calendar.fill(c.texts.pLabel, { pct: Math.round(p * 100) }) };
      }
      return { singerId: s.id, rankUp, capped: train.capped(s) };
    });
  };

  // 役の幅の文（view の train.odds[].gain）。例「人気 +3〜6・勢い +2〜4」、どれも 0 なら「変わらない」
  train.gainText = function (outcome) {
    const c = cfg();
    const labels = Dopa.config.ambient.fieldLabels;
    const parts = [];
    for (const field of train.FIELDS) {
      const w = outcome[field];
      if (w[1] <= 0) continue;
      const tpl = w[0] === w[1] ? c.texts.gainOne : c.texts.gainRange;
      parts.push(Dopa.calendar.fill(tpl, { field: labels[field], min: w[0], max: w[1] }));
    }
    return parts.length ? parts.join(c.texts.gainSeparator) : c.texts.gainNone;
  };

  // 履歴の一文（eventClosed.summary・fed の行）
  train.summary = function (state) {
    const c = cfg();
    const t = state.train;
    const labels = Dopa.config.ambient.fieldLabels;
    const singer = state.singers.find((s) => s.id === t.singerId);
    const season = train.season(t.season);
    const outcome = Dopa.util.find(c.outcomes, t.outcome);
    const moved = t.changes.filter((x) => x.after !== x.before);
    const vars = { season: season ? season.label : '', name: singer ? singer.name : '', outcome: outcome ? outcome.label : '' };
    if (!moved.length) return Dopa.calendar.fill(c.texts.closedNone, vars);
    vars.changes = moved.map((x) => Dopa.calendar.fill(c.texts.change, { field: labels[x.field], before: x.before, after: x.after })).join(c.texts.gainSeparator);
    return Dopa.calendar.fill(c.texts.closed, vars);
  };

  // view の train（docs/api.md 7節）。乱数を引かない。
  // list は view の singers と同じ並びの歌手（rows の並び。T-204。省けば state の顔ぶれの並び）
  // 育成スピンのおすすめ（企画書15.3。docs/api.md 11.3 (r1)。T-606。決まりは config.recommend の頭の注）：{ singerId, reason }。
  // list は view の singers と同じ並び（人気の高い順）の歌手。候補は、出場が決まった歌手がいれば（秋）その中から、いなければ全員。
  // ランクが上がる確率（rankUpChance）がいちばん高い歌手（同じなら list の並びで前）。state を選ばない（画面がこの歌手を選んだ状態で開く。11.3 (r1')）。
  // config.sim と sim.js は読まない。乱数を引かない
  train.recommended = function (state, list) {
    const all = list || state.singers;
    const castIds = (state.cast || []).map((c) => c.id);
    const inCast = all.filter((s) => castIds.includes(s.id));
    const cands = inCast.length ? inCast : all;
    if (!cands.length) return null;
    let best = cands[0];
    let bestP = train.rankUpChance(best);
    for (const s of cands.slice(1)) {
      const p = train.rankUpChance(s);
      if (p > bestP + 1e-12) {
        best = s;
        bestP = p;
      }
    }
    return { singerId: best.id, reason: Dopa.config.recommend.texts[inCast.length ? 'trainCast' : 'train'] };
  };

  train.view = function (state, list) {
    if (state.phase !== 'train' || !state.train) return null;
    const c = cfg();
    const t = state.train;
    const season = train.season(t.season);
    const eventLabel = season ? (Dopa.util.find(Dopa.config.events, season.event) || {}).label || '' : '';
    const labels = Dopa.config.ambient.fieldLabels;
    let result = null;
    if (t.spun) {
      const outcome = Dopa.util.find(c.outcomes, t.outcome);
      const changes = train.eventChanges(t.changes).map((x) => Object.assign({ field: x.field, label: labels[x.field] }, x));
      result = {
        singerId: t.singerId,
        outcome: t.outcome,
        outcomeLabel: outcome ? outcome.label : '',
        changes: changes.map((x) => ({ field: x.field, label: x.label, before: x.before, after: x.after, rankBefore: x.rankBefore, rankAfter: x.rankAfter })),
        rankUp: changes.some((x) => train.rankedUp(x)),
      };
    }
    return {
      season: t.season,
      seasonLabel: season ? season.label : '',
      label: eventLabel,
      spun: !!t.spun,
      odds: c.outcomes.map((o) => ({
        key: o.key,
        label: o.label,
        p: o.prob,
        pLabel: Dopa.calendar.fill(c.texts.pLabel, { pct: Math.round(o.prob * 100) }),
        gain: train.gainText(o),
      })),
      result,
      canProceed: !!t.spun,
      blockers: t.spun ? [] : [c.texts.blocker],
      rows: train.rows(list || state.singers), // T-204（(v2)）
      recommended: train.recommended(state, list || state.singers), // T-606（11.3 (r1)）
    };
  };

  Dopa.train = train;
})(typeof globalThis !== 'undefined' ? globalThis : this);
