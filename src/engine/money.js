'use strict';
// 予算（企画書2節「1年の流れ」の予算会議・「ケチ進行」、5節「スロットの役」、docs/api.md 4.4節・7節の budget・budgetMeeting。T-103）。Dopa.money。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側の Dopa.rng を使う。
// 数値と文はすべて config（budgetMeeting・money）から読む。
//
// state.money の形（JSON にできる素の値だけ）：
//   { decided, meeting, adjust: [{ key, label, value }], spend: [{ key, label, value }] }
//   decided：予算会議を閉じたか。meeting：予算会議の額（億円）。
//   adjust：予算会議の額のほかの増減（＋も−も。スポンサーの協賛・好調・不祥事・前の年の差し引きなど。T-104 以降が足す）。
//   spend：使ったお金（正の数。司会・出場者・演出・急な話。T-104 以降が足す）。
//   合計 ＝ meeting ＋ adjust の合計、使ったお金 ＝ spend の合計、残り ＝ 合計 − 使ったお金（docs/api.md 4.4節）
//
// 予算会議のスロットで乱数を引く順：weighted を1回（budgetMeeting.amounts を、当たりやすさの weights で）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const money = {};

  function round(v) {
    return Dopa.util.round(v, Dopa.config.money.decimals);
  }
  money.round = round;

  money.empty = function () {
    return { decided: false, meeting: 0, adjust: [], spend: [] };
  };

  money.total = function (m) {
    if (!m.decided) return 0;
    return round(m.adjust.reduce((a, x) => a + x.value, m.meeting));
  };

  money.spent = function (m) {
    if (!m.decided) return 0;
    return round(m.spend.reduce((a, x) => a + x.value, 0));
  };

  money.left = function (m) {
    return round(money.total(m) - money.spent(m));
  };

  // 予算会議の当たりやすさ（企画書2節「去年の結果がよいほど当たりやすい」）。lastYear は { avgRating, rivalDiff, rank } か null（1年目）。
  // 戻り：config.budgetMeeting.odds の1つ（{ key, label, weights }）
  money.oddsFor = function (lastYear) {
    const b = Dopa.config.budgetMeeting;
    let key = b.firstYear;
    if (lastYear && b.byRank[lastYear.rank]) key = b.byRank[lastYear.rank];
    return Dopa.util.find(b.odds, key) || Dopa.util.find(b.odds, b.firstYear);
  };

  // 予算会議のスロット（1回）。戻り：{ amount, jackpot }
  money.spinBudget = function (rng, lastYear) {
    const b = Dopa.config.budgetMeeting;
    const odds = money.oddsFor(lastYear);
    const rows = b.amounts.map((amount, i) => ({ amount, weight: odds.weights[i] }));
    const picked = rng.weighted(rows, (r) => r.weight);
    return { amount: picked.amount, jackpot: picked.amount >= b.jackpotFrom };
  };

  // 予算会議を閉じたときの money（新しいオブジェクト）。penalty は前の年の差し引き（D-019。正の数。0 なら行を作らない）
  money.decide = function (m, amount, penalty) {
    const out = { decided: true, meeting: amount, adjust: m.adjust.slice(), spend: m.spend.slice() };
    if (penalty > 0) out.adjust.push({ key: 'penalty', label: Dopa.config.money.lineLabels.penalty, value: -round(penalty) });
    return out;
  };

  // view の budget（docs/api.md 7節）。lastDelta は履歴でいちばん新しい、予算が動いた行の増減（なければ null）。
  // lines：合計の内訳（予算会議の額と増減。＋も−も）と、使ったお金の内訳（使った額を負の数で）
  money.view = function (m, feed) {
    let lastDelta = null;
    for (let i = feed.length - 1; i >= 0; i -= 1) {
      if (feed[i].delta !== null && feed[i].delta !== undefined) {
        lastDelta = feed[i].delta;
        break;
      }
    }
    const lines = [];
    if (m.decided) {
      lines.push({ key: 'meeting', label: Dopa.config.money.lineLabels.meeting, value: round(m.meeting) });
      for (const x of m.adjust) lines.push({ key: x.key, label: x.label, value: round(x.value) });
      for (const x of m.spend) lines.push({ key: x.key, label: x.label, value: -round(x.value) });
    }
    return {
      decided: !!m.decided,
      total: money.total(m),
      spent: money.spent(m),
      left: money.left(m),
      lastDelta,
      lines,
    };
  };

  Dopa.money = money;
})(typeof globalThis !== 'undefined' ? globalThis : this);
