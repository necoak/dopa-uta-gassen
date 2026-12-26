'use strict';
// 結果・評価・続投・終わり（企画書6節「プロデューサーの評価と終わり方」、D-008・D-010・D-016・D-019、
// docs/api.md 6節の yearJudged・gameOver、7節の result・ending。T-109）。Dopa.result。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数を引かない（結果の判定は本番の記録から決まる）。
// 数値と文はすべて config（producer・finalRanks・verdicts・verdictNotes・endings・show.rivals・feedTexts.winners）から読む。
//
// 決まり（数値は config。どれも仮）：
//   目標に届いたか（met）：平均視聴率（state.show.ended.avgRating）が今年の目標（state.target）以上
//   他局トップ（rivalTop）：他局の平均（ended.rivalAvg）のいちばん高いもの。差（rivalDiff）＝ 平均視聴率 − 他局トップ（rating.decimals で丸める）
//   最終評価（rank）：producer.rankBorders を S から見て、差がその値以上の最初のもの。どれにも届かなければ D。
//                     目標に届かなければ producer.missRankCap（C）より上にしない（D-010）
//   続投の判定（verdict）：届けば continue で、続けて下回った年数（missStreak）は 0 に戻る。届かなければ missStreak ＋ 1、
//                     それが producer.missLimit（2）以上なら fired、そうでなければ warned（企画書6節）
//   勇退（canRetire。D-008）：更迭でなく、在任 producer.retireMinYears 年以上（今年が何年目か）で、
//                     retireNeedsBest なら今年の平均視聴率が前の年までの在任中の最高以上（最高視聴率を出した年）、
//                     retireNeedsMet なら今年の目標に届いた（met）。D-042（T-151）の値では「在任4年以上で、目標に届いた年」
//   次の年の目標（nextTarget）：config.producer の頭の注の式
//   翌年の予算の減り（nextBudgetPenalty）：今年の前借り（state.borrow。D-019）だけ。T-707（企画書15.6「結果を見てから判定する条件はやめる」
//                     「1月1日の判定で翌年の予算を減らす仕組みは、なくす」）で、スポンサーの条件の判定（conditionMet・sponsorChecks）をなくした
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   judged = { avgRating, target, met, rivalAvg: { r1, r2, r3 }, rivalTop, rivalDiff, rank, winner, scores, decidedAtLast,
//              verdict, missStreak, canRetire, nextTarget, nextBudgetPenalty, legends, cutTimes } | null
//     本番を閉じたとき（show の proceed）に作り、result のあいだ残す。年が変わると null（nextYear が読んでから）
//   history = [{ year, avgRating, target, met, rivalDiff, rank, winner, legends, cutTimes, theme }]
//     年ごとの結果（年をまたいで残す。終わりの結果カードと勇退の条件（在任中の最高）が読む）。theme は企画の id（企画の記録のない版の保存の年は、ない。save.js の fillNew）
//   ending = { reason } | null（retire・toEnding のあと）。finished：finish のあと true（そのあと actions は空）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const result = {};

  function r1(v) {
    return Dopa.util.round(v, Dopa.config.rating.decimals);
  }

  function rankIndex(key) {
    return Dopa.config.finalRanks.findIndex((x) => x.key === key);
  }

  // 他局トップとの差と、目標に届いたか → 最終評価のキー
  result.rankOf = function (diff, met) {
    const p = Dopa.config.producer;
    const ranks = Dopa.config.finalRanks;
    let key = ranks[ranks.length - 1].key;
    for (const r of ranks) {
      const min = p.rankBorders[r.key];
      if (min !== undefined && diff >= min) {
        key = r.key;
        break;
      }
    }
    if (!met && rankIndex(key) < rankIndex(p.missRankCap)) key = p.missRankCap;
    return key;
  };

  // 次の年の目標（config.producer の頭の注の式）
  result.nextTarget = function (target, avgRating, met) {
    const p = Dopa.config.producer;
    const rise = met ? Dopa.util.clamp(p.targetStep + (avgRating - target) * p.targetFollow, p.targetStep, p.targetRiseMax) : p.targetMissRise;
    return r1(target + rise);
  };

  // 翌年の予算の減り：今年の前借りの分だけ（D-019）。T-707（企画書15.6・D-065 (9)）で、スポンサーの条件を落とした分をなくした
  result.budgetPenalty = function (state) {
    return Dopa.money.round(state.borrow || 0);
  };

  // 本番を閉じたときの判定（state は書き換えない）。戻り：judged の形（頭の注）
  result.judge = function (state) {
    const p = Dopa.config.producer;
    const ended = state.show.ended;
    const avgRating = ended.avgRating;
    const target = state.target;
    const met = avgRating >= target;
    const rivalAvg = Object.assign({}, ended.rivalAvg);
    const rivalTop = Math.max.apply(null, Object.keys(rivalAvg).map((k) => rivalAvg[k]));
    const rivalDiff = r1(avgRating - rivalTop);
    const rank = result.rankOf(rivalDiff, met);
    const missStreak = met ? 0 : (state.missStreak || 0) + 1;
    const verdict = met ? 'continue' : missStreak >= p.missLimit ? 'fired' : 'warned';
    const history = state.history || [];
    const prevBest = history.reduce((a, h) => Math.max(a, h.avgRating), -Infinity);
    const isBest = avgRating >= prevBest;
    // 勇退（D-008・D-042。docs/api.md 5節「勇退の条件」）：更迭でない・在任の年数・（retireNeedsBest なら）在任中の最高・（retireNeedsMet なら）目標に届いた
    const canRetire = verdict !== 'fired' && state.year >= p.retireMinYears && (!p.retireNeedsBest || isBest) && (!p.retireNeedsMet || met);
    const legends = state.show.results.filter((x) => x.grade === p.legendGrade).length;
    return {
      avgRating,
      target,
      met,
      rivalAvg,
      rivalTop,
      rivalDiff,
      rank,
      winner: ended.winner,
      scores: Object.assign({}, state.show.scores),
      decidedAtLast: !!ended.decidedAtLast,
      verdict,
      missStreak,
      canRetire,
      nextTarget: result.nextTarget(target, avgRating, met),
      nextBudgetPenalty: result.budgetPenalty(state),
      legends,
      cutTimes: state.cutTimes || 0,
    };
  };

  // 年ごとの結果の記録（history の1行）。theme は今年の企画の id（view の planHistory が読む。T-723）
  result.historyRow = function (state, j) {
    return { year: state.year, avgRating: j.avgRating, target: j.target, met: j.met, rivalDiff: j.rivalDiff, rank: j.rank, winner: j.winner, legends: j.legends, cutTimes: j.cutTimes, theme: state.choices.theme, trend: state.season.trend };
  };

  // yearJudged の中身（docs/api.md 6節）
  result.event = function (j) {
    return {
      avgRating: j.avgRating,
      target: j.target,
      met: j.met,
      rivalTop: j.rivalTop,
      rivalDiff: j.rivalDiff,
      rank: j.rank,
      verdict: j.verdict,
      canRetire: j.canRetire,
    };
  };

  function labelOf(list, key) {
    const item = Dopa.util.find(list, key);
    return item ? item.label : '';
  }

  // view の result（docs/api.md 7節）。乱数を引かない
  result.view = function (state) {
    const config = Dopa.config;
    const j = state.judged;
    const m = Dopa.money;
    const budget = m.view(state.money, state.feed);
    return {
      avgRating: j.avgRating,
      target: j.target,
      met: j.met,
      rivals: config.show.rivals.map((r) => ({ key: r.key, name: r.name, avg: j.rivalAvg[r.key] })),
      rivalTop: j.rivalTop,
      rivalDiff: j.rivalDiff,
      rank: j.rank,
      winner: j.winner,
      winnerLabel: Dopa.show.winnerLabel(j.winner), // show の view と同じ関数（T-502）
      scores: Object.assign({}, j.scores),
      decidedAtLast: j.decidedAtLast,
      verdict: j.verdict,
      verdictLabel: labelOf(config.verdicts, j.verdict),
      verdictNote: config.verdictNotes[j.verdict] || null,
      missStreak: j.missStreak,
      canRetire: j.canRetire,
      nextTarget: j.nextTarget,
      // お金の使いみち：view の budget.lines のうち、使ったお金の行（同じく負の数）
      spending: state.money.decided ? state.money.spend.map(m.spendLine) : [],
      leftAtEnd: budget.left,
      cuts: (state.cuts || []).slice(),
      // T-705（企画書16.5。docs/api.md 12.4）：この番組をラストステージにした歌手の id（本番で歌った順。いなければ空）
      lastStage: state.show ? state.show.results.filter((x) => Dopa.growth.isLastStage(state, x.singerId)).map((x) => x.singerId) : [],
      // T-707：条件の判定はなくなったので、いつも空。結果の画面がまだこのキーを読むので、T-713 で画面を直すまで残す
      sponsorChecks: [],
      // T-707（docs/api.md 12.5）：今年、縛りを破って降りられたスポンサー（破った順。形は binds.js の頭の注の broken）
      sponsorBroken: (state.broken || []).map((x) => Object.assign({}, x)),
      nextBudgetPenalty: j.nextBudgetPenalty,
      // T-723：本番の効き目の文と、その種類（view の show.extras・extraItems と同じ関数。本番のあとも変わらない）
      extras: Dopa.show.extraItems(state).map((x) => x.text),
      extraItems: Dopa.show.extraItems(state),
    };
  };

  // 終わりの結果カードの数（history から。企画書6節「結果カード」）
  result.summary = function (state) {
    const history = state.history || [];
    const record = {};
    for (const t of Dopa.config.teams) record[t.key] = 0;
    record.draw = 0;
    let best = 0;
    let rivalWins = 0;
    let legendCount = 0;
    let cutCount = 0;
    for (const h of history) {
      if (h.avgRating > best) best = h.avgRating;
      if (h.rivalDiff > 0) rivalWins += 1;
      legendCount += h.legends || 0;
      cutCount += h.cutTimes || 0;
      if (record[h.winner] !== undefined) record[h.winner] += 1;
    }
    return { years: state.year, bestRating: r1(best), rivalWins, legendCount, cutCount, teamRecord: record };
  };

  // view の ending（docs/api.md 7節）
  result.endingView = function (state) {
    const reason = state.ending.reason;
    const s = result.summary(state);
    return {
      reason,
      reasonLabel: labelOf(Dopa.config.endings, reason),
      years: s.years,
      bestRating: s.bestRating,
      rivalWins: s.rivalWins,
      legendCount: s.legendCount,
      cutCount: s.cutCount,
      teamRecord: Object.assign({}, s.teamRecord),
    };
  };

  Dopa.result = result;
})(typeof globalThis !== 'undefined' ? globalThis : this);
