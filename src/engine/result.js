'use strict';
// 結果・評価・続投・終わり（企画書6節「プロデューサーの評価と終わり方」、D-008・D-010・D-016・D-019、
// docs/api.md 6節の yearJudged・gameOver、7節の result・ending。T-109）。Dopa.result。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数を引かない（結果の判定は本番の記録から決まる）。
// 数値と文はすべて config（producer・finalRanks・verdicts・verdictNotes・endings・sponsor・show.rivals・feedTexts.winners）から読む。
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
//   スポンサーの条件（sponsorChecks）：結果のときの今年のスポンサー（state.choices.sponsors の並び）ごとに、condition の key で判定
//                     （config.sponsor の頭の注。genRating は世代ごとの genTotals[g] ÷ curve.length を generations で平均し、丸めてから比べる）
//   翌年の予算の減り（nextBudgetPenalty）：条件を落としたスポンサーの協賛 × sponsor.missPenaltyRate の合計 ＋ 今年の前借り（state.borrow。D-019）
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   judged = { avgRating, target, met, rivalAvg: { r1, r2, r3 }, rivalTop, rivalDiff, rank, winner, scores, decidedAtLast,
//              verdict, missStreak, canRetire, nextTarget, sponsorChecks: [{ sponsorId, met }], nextBudgetPenalty, legends, cutTimes } | null
//     本番を閉じたとき（show の proceed）に作り、result のあいだ残す。年が変わると null（nextYear が読んでから）
//   history = [{ year, avgRating, target, met, rivalDiff, rank, winner, legends, cutTimes }]
//     年ごとの結果（年をまたいで残す。終わりの結果カードと勇退の条件（在任中の最高）が読む）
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

  // 世代の平均視聴率（state.show.genTotals[g] ÷ curve.length。宿題 H-013 (2)）
  result.genRating = function (state, g) {
    const sh = state.show;
    if (!sh || !sh.curve.length) return 0;
    return (sh.genTotals[g] || 0) / sh.curve.length;
  };

  // 今年の出場者（結果のとき。降板・代役・ケチ進行の入れ替えのあと）の歌手
  function castSingers(state) {
    return state.cast.map((c) => state.singers.find((s) => s.id === c.id)).filter(Boolean);
  }

  // スポンサーの条件を1つ判定する（config.sponsor の頭の注）
  result.conditionMet = function (state, condition) {
    const c = condition || { key: 'none' };
    if (c.key === 'none') return true;
    if (c.key === 'avgRating') return state.show.ended.avgRating >= c.value;
    if (c.key === 'genRating') {
      const gens = c.generations || [];
      if (!gens.length) return true;
      const avg = gens.reduce((a, g) => a + result.genRating(state, g), 0) / gens.length;
      return r1(avg) >= c.value;
    }
    if (c.key === 'rookieCount') return Dopa.casting.rookieCount(state) >= c.value;
    if (c.key === 'genreCount') {
      const genres = c.genres || [];
      return castSingers(state).filter((s) => genres.includes(s.genre)).length >= c.value;
    }
    return true;
  };

  result.sponsorChecks = function (state) {
    return state.choices.sponsors.map((id) => {
      const sp = Dopa.money.sponsor(id);
      return { sponsorId: id, met: sp ? result.conditionMet(state, sp.condition) : true };
    });
  };

  // 翌年の予算の減り（条件を落とした分 ＋ 前借りの分。D-019）
  result.budgetPenalty = function (state, checks) {
    const rate = Dopa.config.sponsor.missPenaltyRate;
    const m = Dopa.money;
    let sum = 0;
    for (const x of checks) {
      if (x.met) continue;
      const sp = m.sponsor(x.sponsorId);
      if (sp) sum += m.round(sp.add * rate);
    }
    return m.round(sum + (state.borrow || 0));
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
    const sponsorChecks = result.sponsorChecks(state);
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
      sponsorChecks,
      nextBudgetPenalty: result.budgetPenalty(state, sponsorChecks),
      legends,
      cutTimes: state.cutTimes || 0,
    };
  };

  // 年ごとの結果の記録（history の1行）
  result.historyRow = function (year, j) {
    return { year, avgRating: j.avgRating, target: j.target, met: j.met, rivalDiff: j.rivalDiff, rank: j.rank, winner: j.winner, legends: j.legends, cutTimes: j.cutTimes };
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
      sponsorChecks: j.sponsorChecks.map((x) => ({ sponsorId: x.sponsorId, met: x.met })),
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
      spending: state.money.decided ? state.money.spend.map((x) => ({ key: x.key, label: x.label, value: -m.round(x.value) })) : [],
      leftAtEnd: budget.left,
      cuts: (state.cuts || []).slice(),
      // T-705（企画書16.5。docs/api.md 12.4）：この番組をラストステージにした歌手の id（本番で歌った順。いなければ空）
      lastStage: state.show ? state.show.results.filter((x) => Dopa.growth.isLastStage(state, x.singerId)).map((x) => x.singerId) : [],
      sponsorChecks: j.sponsorChecks.map((x) => {
        const sp = m.sponsor(x.sponsorId);
        return { sponsorId: x.sponsorId, name: sp ? sp.name : '', met: x.met };
      }),
      nextBudgetPenalty: j.nextBudgetPenalty,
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
