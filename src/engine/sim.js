'use strict';
// 多数回の自動プレイ。Dopa.sim。
// `?sim`（ブラウザ）と `tools/sim.mjs`（Node）が同じこのコードを使う（docs/dev-plan.md 8節）。
//
// ドパ歌（Dopa.engine）の decide・playRun・many・stats（docs/api.md 9.5節・13.8。T-112。M8 の T-802b で、なくなった場面の決め方を外した）。
//
// decide(state, policy)：その state で選ぶ次の操作（actions(state) の1つ。actions が返したオブジェクトそのもの）。乱数を引かない純粋な関数。
//   policy（balanced・popular）と遊び方（style）は、どちらも actions の先頭を選ぶ「引き直さない人」（none と同じ）。
//   引き直し券の使い方で分ける policy は、別の名前の3つ（sim.plays。docs/api.md 13.9。T-806）：
//     none 引き直さない／spend 歌手ガチャで、あるだけすぐ使う／save 去年目標に届かなかった年だけ、歌手ガチャで、見込みが目標に届くまで使う。
//   引き直すのは、どちらも上乗せ（lineup の power）のいちばん小さい1組から
// playRun({ seed, mode, policy })：1プレイを更迭（か打ち切り）まで遊び、RunSummary を返す。年ごとの行（yearRow）は result の phase で
//   （nextYear・toEnding の前に）作る。測るための読み取りなので state を読んでよい

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const sim = {};

  function U() {
    return Dopa.engine;
  }

  function simCfg() {
    return Dopa.config.sim;
  }

  sim.policies = ['balanced', 'popular'];

  // 引き直し券の使い方の3つ（頭の注。tools/sim.mjs の --plays）
  sim.plays = ['none', 'spend', 'save'];

  // 参考の行で測る遊び方（tools/sim.mjs の「遊び方ごと」）。mainButton は、どの画面でも actions の先頭を選ぶ「主ボタンだけの人」
  sim.styles = ['mainButton'];

  // actions の先頭（いちばん先へ進む操作）。結果では nextYear か toEnding が先頭なので、勇退はしない（I4 は続投できる割合を測るため。docs/api.md 9.5節）
  // spend・save は、歌手ガチャで引き直すあいだだけ、先頭のかわりに redraw。決めるのに見るのは、画面に出る view だけ
  sim.decide = function (state, policy) {
    const acts = U().actions(state);
    const redraws = state.phase === 'cast' && (policy === 'spend' || policy === 'save') ? acts.filter((a) => a.type === 'redraw') : [];
    if (!redraws.length) return acts[0] || null;
    const { missStreak, lineup } = U().view(state);
    if (policy === 'save' && !(missStreak > 0 && lineup.forecast.average < lineup.forecast.target)) return acts[0];
    const power = redraws.map((a) => lineup.rows[a.at].power);
    return redraws[power.indexOf(Math.min(...power))];
  };

  // 年ごとの行（docs/api.md 9.5節の yearRow）。result の phase で、nextYear・toEnding の前に作る。読むだけで、乱数を引かない。
  // M8（T-802b）：なくなった仕組みの値は、0 で埋めずにキーごと外した（D-109 (1)）
  function yearRow(state) {
    const j = state.judged;
    const parts = Dopa.plan.flatParts(state);
    const flat = (kind) => parts.filter((x) => x.kind === kind).reduce((a, x) => a + x.value, 0);
    return {
      year: state.year,
      decidedAtLast: !!j.decidedAtLast,
      avgRating: j.avgRating,
      target: j.target,
      met: !!j.met,
      rivalTop: j.rivalTop,
      rivalDiff: j.rivalDiff,
      rank: j.rank,
      seconds: U().yearSeconds(state),
      tickets: state.tickets, // T-806：この年の結果のあとに残った引き直し券
      // T-151（D-042）：その年の result の canRetire（2つの AI は勇退しないので、選べた年も nextYear で続ける）
      canRetire: !!j.canRetire,
      // T-602・T-617：その年の顔ぶれの人数（引退とデビューは nextYear なので、年の始めと同じ）、ジャンルごとの人数（config.genres の並び）、名物歌手の人数
      rosterSize: state.singers.length,
      rosterGenres: Dopa.config.genres.map((g) => state.singers.filter((s) => s.genre === g.key).length),
      rosterStars: state.singers.filter((s) => s.star).length,
      // T-722（docs/api.md 12.10）：今年の空気・企画・司会と、番組全体への上乗せ（%ポイント。なければ 0）。rival は目玉の裏番組の局（静かな年は null）
      air: state.air.key,
      theme: state.choices.theme,
      host: state.choices.host,
      themeAir: flat('air'),
      themeRepeat: flat('repeat'),
      hostRoll: flat('roll'),
      rival: Dopa.plan.rivalOf(state).key,
    };
  }

  // options: { seed, mode, policy, style }（style は遊び方。省けば policy の決め方。sim.decide）
  sim.playRun = function (options) {
    const E = U();
    const c = simCfg();
    const policy = options.policy;
    const mode = options.mode || 'normal';
    let state = E.create({ seed: options.seed, mode });
    const yearRows = [];
    let ended = null;
    let steps = 0;
    while (!ended) {
      if (state.phase === 'ending') {
        ended = state.ending && state.ending.reason === 'retired' ? 'retired' : 'fired';
        break;
      }
      if (state.phase === 'result') {
        yearRows.push(yearRow(state));
        steps = 0;
        const fired = state.judged && state.judged.verdict === 'fired';
        if (!fired && state.year >= c.yearCap) {
          ended = 'cap';
          break;
        }
      }
      if (steps >= c.yearStepCap) {
        ended = 'cap';
        break;
      }
      const action = sim.decide(state, policy, options.style);
      if (!action) {
        ended = 'cap';
        break;
      }
      const res = E.apply(state, action);
      steps += 1;
      if (res.events.some((ev) => ev.type === 'rejected')) ended = 'cap';
      state = res.state;
    }
    return { seed: options.seed, mode, policy, years: yearRows.length, ended, tickets: state.tickets, yearRows };
  };

  const utaMany = function (options) {
    const rows = [];
    const from = options.seedFrom || 1;
    for (let i = 0; i < options.n; i += 1) rows.push(sim.playRun({ seed: from + i, mode: options.mode, policy: options.policy, style: options.style }));
    return rows;
  };

  // RunSummary の配列から（docs/api.md 9.5節）。率の分母は、年の率は年の数、プレイの率はプレイの数。年・プレイがなければ 0。
  // M8（T-802b）：なくなった仕組みの値は入れない（0 で埋めない。D-109 (1)）
  const utaStats = function (rows) {
    const c = simCfg();
    const n = rows.length;
    const all = rows.flatMap((r) => r.yearRows);
    const years = all.length;
    const per = (x, d) => (d ? x / d : 0);
    const total = (list, of) => list.reduce((a, y) => a + (of(y) || 0), 0);
    const count = (of) => all.filter(of).length;
    const rate = (of) => per(count(of), years); // その年の割合
    const avg = (of) => per(total(all, of), years); // 1年あたり
    const least = (list) => list.reduce((a, x) => Math.min(a, x), Infinity);
    const most = (list) => list.reduce((a, x) => Math.max(a, x), -Infinity);
    const first = all.filter((y) => y.year === 1);
    const rival = all.map((y) => y.rivalTop);
    const rivalTopMean = avg((y) => y.rivalTop);
    const sizes = all.map((y) => y.rosterSize).filter(Number.isFinite);
    const rankDist = {};
    for (const { key } of Dopa.config.finalRanks) rankDist[key] = rate((y) => y.rank === key);
    return {
      n,
      years,
      decidedAtLastRate: rate((y) => y.decidedAtLast),
      avgRatingMean: avg((y) => y.avgRating),
      survive5Rate: per(rows.filter((r) => r.years >= c.surviveYears).length, n),
      yearSecondsMax: Math.max(0, most(all.map((y) => y.seconds))),
      unfinished: rows.filter((r) => r.ended === 'cap').length,
      // ここから参考（不変条件ではない）
      metRate: rate((y) => y.met),
      rivalWinRate: rate((y) => y.rivalDiff > 0),
      rankDist,
      // T-112
      yearsMean: per(total(rows, (r) => r.years), n),
      firstYearRatingMean: per(total(first, (y) => y.avgRating), first.length),
      yearSecondsMean: avg((y) => y.seconds),
      // T-117（D-026）：他局トップの平均（yearRow.rivalTop）の、すべての年の平均・標準偏差（母標準偏差）・最小・最大。
      // 年 Y の他局はシードと年だけで決まるので、標準偏差は「年ごと（とシードごと）の他局の強さのばらつき」
      rivalTopMean,
      rivalTopSd: Math.sqrt(Math.max(0, avg((y) => y.rivalTop * y.rivalTop) - rivalTopMean * rivalTopMean)),
      rivalTopMin: years ? least(rival) : 0,
      rivalTopMax: years ? most(rival) : 0,
      // T-151（D-042）：勇退を選べる年 ÷ すべての年、勇退を選べる年が1回でもあったプレイ ÷ プレイの数。
      // 2つの AI は勇退しないので、retireRunRate は「最初に選べた年に勇退する人なら、勇退で終わる割合」と読む
      retireYearRate: rate((y) => y.canRetire),
      retireRunRate: per(rows.filter((r) => r.yearRows.some((y) => y.canRetire)).length, n),
      // T-602（D-066。15.1）：年の始めの顔ぶれの人数（すべての年の平均・最小・最大）と、ジャンルごとの人数の平均（config.genres の並び）
      rosterSizeMean: per(total(sizes, (x) => x), years),
      rosterSizeMin: years ? least(sizes) : 0,
      rosterSizeMax: years ? most(sizes) : 0,
      rosterGenreMean: Dopa.config.genres.map((g, i) => avg((y) => y.rosterGenres && y.rosterGenres[i])),
    };
  };

  // n 人分。options: { n, mode, policy, seedFrom, style }（シードは seedFrom から順に。seedFrom を省くと 1）
  sim.many = utaMany;

  // RunSummary の配列 → 数（docs/api.md 9.5節）。行がなければ率はどれも 0
  sim.stats = utaStats;

  Dopa.sim = sim;
})(typeof globalThis !== 'undefined' ? globalThis : this);
