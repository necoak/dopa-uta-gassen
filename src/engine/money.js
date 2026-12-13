'use strict';
// 予算（企画書2節「1年の流れ」の予算会議・企画会議・スポンサー営業・演出の発注・「ケチ進行」、5節「スロットの役」、
// docs/api.md 4.4節・7節の budget・budgetMeeting・plan・sponsor・stage。T-103・T-104）。Dopa.money。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側の Dopa.rng を使う。
// 数値と文はすべて config（budgetMeeting・money）から読む。
//
// state.money の形（JSON にできる素の値だけ）：
//   { decided, meeting, adjust: [{ key, label, value }], spend: [{ key, label, value }] }
//   decided：予算会議を閉じたか。meeting：予算会議の額（億円）。
//   adjust：予算会議の額のほかの増減（＋も−も。スポンサーの協賛（T-104）・好調・不祥事・前の年の差し引きなど）。
//   spend：使ったお金（正の数。司会・演出（T-104）・出場者・急な話）。
//   adjust・spend の行は { key, label, value } で、司会・スポンサー・演出の行は id も持つ（view の lines には出さない）。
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

  // 合計の増減と使ったお金の行を足した money（新しいオブジェクト）。adjust・spend は [{ key, id, label, value }]（value は正の数で、
  // adjust は増減の符号つき、spend は使った額）。id は司会・スポンサー・演出の id（ケチ進行で外すとき（T-106）に探す。view には出さない）
  money.withLines = function (m, adjust, spend) {
    return {
      decided: m.decided,
      meeting: m.meeting,
      adjust: m.adjust.concat((adjust || []).map((x) => Object.assign({}, x, { value: round(x.value) }))),
      spend: m.spend.concat((spend || []).map((x) => Object.assign({}, x, { value: round(x.value) }))),
    };
  };

  // ---------------------------------------------------------------------------
  // 企画会議・スポンサー営業・演出の発注（企画書2節「1年の流れ」、docs/api.md 4.4節・5節・7節。T-104）。
  // どれも乱数を引かない。canPick の決まり：
  //   司会：残り（left）で払えるもの。払える司会が1つもないときは、いちばん安い司会だけ選べる（先へ進めなくならないように）
  //   スポンサー：選んでいるもの（外せる）と、選んだ数が config.sponsor.max より少ないときの、選んでいないもの
  //   演出：選んでいるもの（外せる）と、選んだあとの残り（restAfter）以下の代金のもの
  // ---------------------------------------------------------------------------

  function byId(list, id) {
    return list.find((x) => x.id === id) || null;
  }
  money.theme = (id) => byId(Dopa.config.plan.themes, id);
  money.host = (id) => byId(Dopa.config.plan.hosts, id);
  money.sponsor = (id) => byId(Dopa.config.sponsor.options, id);
  money.stageOption = (id) => byId(Dopa.config.stage.options, id);

  // 司会ごとに選べるか：[{ host, canPick }]（config の並び）
  money.hostChoices = function (m) {
    const left = money.left(m);
    const hosts = Dopa.config.plan.hosts;
    const payable = hosts.map((h) => h.cost <= left);
    if (payable.some(Boolean)) return hosts.map((host, i) => ({ host, canPick: payable[i] }));
    const cheapest = Math.min(...hosts.map((h) => h.cost));
    return hosts.map((host) => ({ host, canPick: host.cost === cheapest }));
  };

  // スポンサー営業の画面に出すスポンサー（代わりのスポンサー spare は出さない）ごとに：[{ sponsor, picked, canPick }]
  money.sponsorChoices = function (picked) {
    const max = Dopa.config.sponsor.max;
    return Dopa.config.sponsor.options
      .filter((x) => !x.spare)
      .map((sponsor) => {
        const on = picked.includes(sponsor.id);
        return { sponsor, picked: on, canPick: on || picked.length < max };
      });
  };

  // 選んだスポンサーの協賛の合計
  money.sponsorAdd = function (picked) {
    return round(picked.reduce((a, id) => a + money.sponsor(id).add, 0));
  };

  // 選んだ演出の代金の合計と、選んだあとの残り
  money.stageCost = function (picked) {
    return round(picked.reduce((a, id) => a + money.stageOption(id).cost, 0));
  };
  money.restAfter = function (m, picked) {
    return round(money.left(m) - money.stageCost(picked));
  };

  // 演出ごとに選べるか：[{ option, picked, canPick }]（config の並び）
  money.stageChoices = function (m, picked) {
    const rest = money.restAfter(m, picked);
    return Dopa.config.stage.options.map((option) => {
      const on = picked.includes(option.id);
      return { option, picked: on, canPick: on || option.cost <= rest };
    });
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
