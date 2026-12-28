'use strict';
// 多数回の自動プレイ。Dopa.sim。`?sim`（ブラウザ）と `tools/sim.mjs`（Node）が同じこのコードを使う（docs/dev-plan.md 8節。docs/api.md 9.5節・13.9）。
//
// decide(state, play)：その state で選ぶ次の操作（actions(state) の1つ。actions が返したオブジェクトそのもの）。乱数を引かない純粋な関数。
//   play は引き直し券の使い方（sim.plays の3つ。企画書12節）：
//     none 引き直さない／spend 歌手ガチャで、あるだけすぐ使う（すぐ使い切る人）／save 去年目標に届かなかった年だけ、歌手ガチャで、見込み（演出の平均を足す前の lineup.forecast.base）が目標に届くまで使う（使い分ける人）。
//   引き直すのは、どちらも上乗せ（lineup の power）のいちばん小さい1組から。知らない名前は none と同じ
// playRun({ seed, mode, policy })：1プレイを更迭（か打ち切り）まで遊び、RunSummary を返す（policy が上の play）。年ごとの行（yearRow）は result の phase で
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

  sim.plays = ['none', 'spend', 'save'];

  // actions の先頭（いちばん先へ進む操作）。結果では nextYear か toEnding が先頭なので、勇退はしない（続投できる割合を測るため。docs/api.md 9.5節）
  // spend・save は、歌手ガチャで引き直すあいだだけ、先頭のかわりに redraw。決めるのに見るのは、画面に出る view と同じ値だけ（engine.simView。view を丸ごと作らないのは速さのため）
  sim.decide = function (state, play) {
    const acts = U().actions(state);
    const redraws = state.phase === 'cast' && (play === 'spend' || play === 'save') ? acts.filter((a) => a.type === 'redraw') : [];
    if (!redraws.length) return acts[0] || null;
    const seen = U().simView(state);
    if (play === 'save' && !(seen.missStreak > 0 && seen.base() < seen.target)) return acts[0];
    const powers = seen.powers();
    const power = redraws.map((a) => powers[a.at]);
    return redraws[power.indexOf(Math.min(...power))];
  };

  // ---------------------------------------------------------------------------
  // 1年の抽選の数え（state には残らないので、drawn のイベントと操作から数える）
  // ---------------------------------------------------------------------------

  // taps：プレイヤーが押す回数（抽選の「引く」「引き直す」「次へ」と、結果の1回。年の進行と本番は自分で進む）　redraws：引き直した回数
  // seconds：抽選の演出の秒（config.sim.drawSeconds）　pulled：出たものの数（引き直しも1つと数える）。くじ（config.gacha.texts.groups のキー）ごとに、珍しさの並び
  const newTally = () => ({ taps: 1, redraws: 0, seconds: 0, pulled: {} });

  // 出たもの item のくじのキー（歌手と、特別ゲストのほかは phase の名前と同じ）
  const poolOf = (what, item) => (what === 'cast' ? 'singer' : Dopa.config.gacha.guests.some((g) => g.id === item.id) ? 'guest' : what);

  // 1回の抽選の演出の秒（式は config.sim.drawSeconds の頭の注）
  function drawSeconds({ what, again, items }) {
    const t = simCfg().drawSeconds;
    if (what === 'plan' || what === 'sponsor') return t.wheel;
    const each = (list) => Dopa.util.sumOf(items, (x) => list[Dopa.config.gacha.rarities.indexOf(x.rarity)]);
    if (what === 'host') return each(t.host);
    return again ? each(t.one) : t.set[what] + each(t.many);
  }

  // 抽選の画面で出した操作1つを数える
  function count(tally, action, events) {
    tally.taps += 1;
    if (action.type === 'redraw') tally.redraws += 1;
    for (const e of events) {
      if (e.type !== 'drawn') continue;
      tally.seconds += drawSeconds(e);
      for (const item of e.items) {
        const key = poolOf(e.what, item);
        const row = (tally.pulled[key] = tally.pulled[key] || Dopa.config.gacha.rarities.map(() => 0));
        row[Dopa.config.gacha.rarities.indexOf(item.rarity)] += 1;
      }
    }
  }

  // 年ごとの行（docs/api.md 9.5節の yearRow）。result の phase で、nextYear・toEnding の前に作る。読むだけで、乱数を引かない。
  // なくなった仕組みの値は、0 で埋めずにキーごと外す（D-109 (1)）
  function yearRow(state, tally) {
    const j = state.judged;
    const parts = Dopa.plan.flatParts(state);
    const flat = (kind) => parts.filter((x) => x.kind === kind).reduce((a, x) => a + x.value, 0);
    const promise = Dopa.lineup.promiseOf(state);
    return {
      year: state.year,
      decidedAtLast: !!j.decidedAtLast,
      avgRating: j.avgRating,
      target: j.target,
      met: !!j.met,
      rivalTop: j.rivalTop,
      rivalDiff: j.rivalDiff,
      rank: j.rank,
      seconds: U().yearSeconds(state) + tally.seconds, // 年の進行と本番 ＋ 抽選の演出（企画書 I5）
      taps: tally.taps,
      redraws: tally.redraws,
      pulled: tally.pulled,
      promise: promise ? promise.now >= promise.need : null, // スポンサーの約束を守れたか（約束がなければ null）
      tickets: state.tickets, // この年の結果のあとに残った引き直し券（届いた年の分も入る）
      canRetire: !!j.canRetire, // 勇退を選べる年か（sim は勇退しないので、選べた年も nextYear で続ける）
      // 今年の空気・企画・司会と、番組全体への上乗せ（%ポイント。なければ 0）。rival は目玉の裏番組の局（静かな年は null）
      air: state.air.key,
      theme: state.choices.theme,
      host: state.choices.host,
      themeAir: flat('air'),
      themeRepeat: flat('repeat'),
      hostRoll: flat('roll'),
      rival: Dopa.plan.rivalOf(state).key,
    };
  }

  // options: { seed, mode, policy }
  sim.playRun = function (options) {
    const E = U();
    const c = simCfg();
    const policy = options.policy;
    const mode = options.mode || 'normal';
    const state = E.create({ seed: options.seed, mode });
    const yearRows = [];
    let ended = null;
    let steps = 0;
    let tally = newTally();
    while (!ended) {
      if (state.phase === 'ending') {
        ended = state.ending && state.ending.reason === 'retired' ? 'retired' : 'fired';
        break;
      }
      if (state.phase === 'result') {
        yearRows.push(yearRow(state, tally));
        steps = 0;
        tally = newTally();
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
      const action = sim.decide(state, policy);
      if (!action) {
        ended = 'cap';
        break;
      }
      const from = state.phase;
      const { events } = E.applyInPlace(state, action); // 操作は actions の1つなので、断られることはない
      steps += 1;
      if (Dopa.draws.isDraw(from)) count(tally, action, events);
    }
    return { seed: options.seed, mode, policy, years: yearRows.length, ended, tickets: state.tickets, yearRows };
  };

  // n 人分。options: { n, mode, policy, seedFrom }（シードは seedFrom から順に。seedFrom を省くと 1）
  sim.many = function (options) {
    const rows = [];
    const from = options.seedFrom || 1;
    for (let i = 0; i < options.n; i += 1) rows.push(sim.playRun({ seed: from + i, mode: options.mode, policy: options.policy }));
    return rows;
  };

  // ---------------------------------------------------------------------------
  // まとめ
  // ---------------------------------------------------------------------------

  const per = (x, d) => (d ? x / d : 0);
  const Z95 = 1.96; // 95% の幅（標準誤差の何倍か。統計の数で、ゲームの数値ではない）

  // プレイごとの分子 num・分母 den の比と、揺れの幅（±。95%）。同じプレイの年はそろって動くので、年の数ではなくプレイを1つの単位にして数える
  function ratio(rows, num, den) {
    const value = per(Dopa.util.sumOf(rows, num), Dopa.util.sumOf(rows, den));
    const off = Dopa.util.sumOf(rows, (r) => (num(r) - value * den(r)) ** 2);
    return { value, margin: per(Z95 * Math.sqrt(off), Dopa.util.sumOf(rows, den)) };
  }

  // RunSummary の配列 → 数（docs/api.md 9.5節）。率の分母は、年の率は年の数、プレイの率はプレイの数。年・プレイがなければ 0。
  // なくなった仕組みの値は入れない（0 で埋めない。D-109 (1)）。margin は、同じキーの値の揺れの幅（±。95%）
  sim.stats = function (rows) {
    const c = simCfg();
    const { gacha, finalRanks, producer } = Dopa.config;
    const n = rows.length;
    const all = rows.flatMap((r) => r.yearRows);
    const years = all.length;
    const sum = Dopa.util.sumOf;
    const avg = (of) => per(sum(all, of), years); // 1年あたり
    const rate = (of) => per(all.filter(of).length, years); // その年の割合
    const least = (of) => (years ? all.reduce((a, y) => Math.min(a, of(y)), Infinity) : 0);
    const most = (of) => (years ? all.reduce((a, y) => Math.max(a, of(y)), -Infinity) : 0);

    // 揺れの幅も出す数。run はプレイの割合（of(r) が true のプレイ）、year はその年の割合か平均（of(y) は真偽か数）
    const margin = {};
    const withMargin = (key, num, den) => {
      const r = ratio(rows, num, den);
      margin[key] = r.margin;
      return r.value;
    };
    const run = (key, of) => withMargin(key, (r) => Number(of(r)), () => 1);
    const year = (key, of) => withMargin(key, (r) => sum(r.yearRows, (y) => Number(of(y))), (r) => r.yearRows.length);

    const rivalTopMean = avg((y) => y.rivalTop);
    const first = all.filter((y) => y.year === 1);
    const promised = all.filter((y) => y.promise !== null && y.promise !== undefined);
    const out = (y) => y.tickets === 0;
    const over = (y) => y.tickets >= c.ticketsOver;

    const rankDist = {};
    for (const { key } of finalRanks) rankDist[key] = rate((y) => y.rank === key);

    // 続いた年数の分布：{ 年数: プレイの割合 }
    const yearsDist = {};
    for (const r of rows) yearsDist[r.years] = (yearsDist[r.years] || 0) + 1 / n;

    // 年目ごと：[{ year, years（その年まで来たプレイの数）, metRate, avgRatingMean, targetMean }]
    const byYear = [];
    for (let k = 1; k <= most((y) => y.year); k += 1) {
      const list = all.filter((y) => y.year === k);
      byYear.push({ year: k, years: list.length, metRate: per(list.filter((y) => y.met).length, list.length), avgRatingMean: per(sum(list, (y) => y.avgRating), list.length), targetMean: per(sum(list, (y) => y.target), list.length) });
    }

    // 珍しさごとの出た割合：{ くじ: [N から SSR の割合] }
    const pulledRates = {};
    for (const key of Object.keys(gacha.texts.groups)) {
      const counts = gacha.rarities.map((x, i) => sum(all, (y) => ((y.pulled || {})[key] || [])[i] || 0));
      pulledRates[key] = counts.map((x) => per(x, sum(counts, (v) => v)));
    }

    return {
      n,
      years,
      // 不変条件（企画書12節）が読むもの
      survive5Rate: run('survive5Rate', (r) => r.years >= c.surviveYears),
      decidedAtLastRate: year('decidedAtLastRate', (y) => y.decidedAtLast),
      yearSecondsMax: most((y) => y.seconds),
      firedFastRate: run('firedFastRate', (r) => r.ended === 'fired' && r.years <= producer.missLimit), // いちばん短い年数（続けて下回れる年数）で交代
      ticketsBadRate: year('ticketsBadRate', (y) => out(y) || over(y)), // 年の終わりに券が0枚か、余りすぎ
      // ここから参考（不変条件ではない）
      ticketsOutRate: rate(out),
      ticketsOverRate: rate(over),
      ticketsMean: avg((y) => y.tickets),
      redrawYearRate: year('redrawYearRate', (y) => y.redraws > 0),
      redrawsMean: avg((y) => y.redraws),
      tapsMean: avg((y) => y.taps),
      tapsMax: most((y) => y.taps),
      promiseKeptRate: per(promised.filter((y) => y.promise).length, promised.length), // 約束のあるスポンサーの年のうち
      pulledRates,
      yearsMean: withMargin('yearsMean', (r) => r.years, () => 1),
      yearsDist,
      byYear,
      metRate: year('metRate', (y) => y.met),
      avgRatingMean: year('avgRatingMean', (y) => y.avgRating),
      firstYearRatingMean: per(sum(first, (y) => y.avgRating), first.length),
      yearSecondsMean: avg((y) => y.seconds),
      rivalWinRate: rate((y) => y.rivalDiff > 0),
      rankDist,
      // 他局トップの平均（yearRow.rivalTop）の、すべての年の平均・標準偏差（母標準偏差）・最小・最大（D-026）。
      // 年 Y の他局はシードと年だけで決まるので、標準偏差は「年ごと（とシードごと）の他局の強さのばらつき」
      rivalTopMean,
      rivalTopSd: Math.sqrt(Math.max(0, avg((y) => y.rivalTop * y.rivalTop) - rivalTopMean * rivalTopMean)),
      rivalTopMin: least((y) => y.rivalTop),
      rivalTopMax: most((y) => y.rivalTop),
      // 勇退を選べる年 ÷ すべての年、勇退を選べる年が1回でもあったプレイ ÷ プレイの数（D-042）。
      // sim は勇退しないので、retireRunRate は「最初に選べた年に勇退する人なら、勇退で終わる割合」と読む
      retireYearRate: rate((y) => y.canRetire),
      retireRunRate: per(rows.filter((r) => r.yearRows.some((y) => y.canRetire)).length, n),
      unfinished: rows.filter((r) => r.ended === 'cap').length,
      margin,
    };
  };

  Dopa.sim = sim;
})(typeof globalThis !== 'undefined' ? globalThis : this);
