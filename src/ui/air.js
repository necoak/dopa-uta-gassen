// 今年の空気と、今年の企画の「効いた」の見せ方（T-726。企画書16.9、docs/api.md 12.10）。画面に共通の部品。
// 数と文はどれも view のまま（決まりも足し算も持たない）。見た目は src/styles/air.css。
//
// - ui.airArt(key, cls)：空気の絵（線だけの SVG）。知らないキーなら null
// - ui.airStrip(v, right)：今年の空気の1行 div.as[data-air]。地の色と絵は企画会議の空気の札と同じ。right は右端に置く要素
// - ui.planBig(theme)：企画の大きい字（「大トリ×3」）の金の札 span.pl-big。企画の決まりで強くなった数の金色（.sc-big.up など）と同じ色で、つながりを見せる
// - ui.showEffects(extras)：view.show.extras のうち、番組全体への上乗せの文を [{ kind, text, label, value, down }] にする
//     （kind は air・repeat・hits・roll・rollMiss。label・value は文「○○（全体 +1）」を分けたもの。並びは、当たり外れの大きいものから）
// - ui.effectChip(x, cls)：その札 .fx-chip[data-effect-kind]（上がれば金、下がれば赤）
// - ui.yearEffects：今年の本番の文を覚えておく（結果の画面の view には本番の文がないので。ui.act がイベント showStarted で note を呼び、結果の画面が
//     take(v) で読む。ほかのプレイ・ほかの年のものは使わない）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  var AIR_ART = {
    showa: '<circle cx="24" cy="24" r="20"/><circle cx="24" cy="24" r="14"/><circle cx="24" cy="24" r="6"/><circle cx="24" cy="24" r="1"/>', // レコード
    heisei: '<path d="M14 8V2"/><rect x="11" y="6" width="22" height="19" rx="3"/><rect x="15" y="10" width="14" height="10"/><rect x="11" y="27" width="22" height="19" rx="3"/><path d="M16 33h2M21 33h2M26 33h2M16 39h2M21 39h2M26 39h2"/>', // 折りたたみの電話
    oshi: '<path d="M24 41C10 31 5 24 5 16a9.5 9.5 0 0 1 19-3 9.5 9.5 0 0 1 19 3c0 8-5 15-19 25z"/><path d="M17 20l7 6 7-6"/>', // ハート
    viral: '<rect x="12" y="3" width="24" height="42" rx="4"/><path d="M20 17v14l11-7z"/><path d="M5 14v20M43 14v20"/>', // 縦の動画
    family: '<path d="M16 3l8 9 8-9"/><rect x="4" y="12" width="40" height="28" rx="4"/><rect x="9" y="17" width="23" height="18" rx="2"/><path d="M38 20v1M38 27v1M12 40v5M36 40v5"/>', // テレビ
    poor: '<path d="M9 19c-6 9-5 25 6 25h18c11 0 12-16 6-25z"/><path d="M7 19h34M12 19c0-9 24-9 24 0"/><circle cx="21" cy="9" r="3"/><circle cx="27" cy="9" r="3"/>', // がま口
    rich: '<path d="M13 8h22l9 12-20 24L4 20z"/><path d="M4 20h40M13 8l5 12 6 24 6-24 5-12M18 20l6-12 6 12"/>', // 宝石
    music: '<rect x="16" y="2" width="16" height="26" rx="8"/><path d="M9 20v3a15 15 0 0 0 30 0v-3M24 38v8M15 46h18M16 11h16M16 18h16"/>', // マイク
  };

  ui.airArt = function (key, cls) {
    if (!AIR_ART[key]) return null;
    var art = el('span', { class: cls, 'aria-hidden': 'true' });
    art.innerHTML = '<svg viewBox="0 0 48 48" focusable="false" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">' + AIR_ART[key] + '</svg>';
    return art;
  };
  ui.airStrip = function (v, right) {
    return el('div', { class: 'as', 'data-air': v.air.key }, [
      ui.airArt(v.air.key, 'as-art'),
      el('span', { class: 'as-k', 'data-nowrap': true, text: '今年の空気' }),
      el('strong', { class: 'as-name fitn' }, [el('span', { class: 'fitn-in', 'data-nowrap': true, text: v.air.label })]),
      right || null,
    ]);
  };
  ui.planBig = function (theme) {
    return el('span', { class: 'pl-big', 'data-nowrap': true, text: theme.big });
  };

  // 本番の文（config.show.texts.extras の型）から、種類を見分ける。{…} の所はどんな字でもよい
  var KINDS = ['roll', 'rollMiss', 'hits', 'air', 'repeat'];
  function shape(kind) {
    var parts = Dopa.config.show.texts.extras[kind].split(/\{\w+\}/).map(function (t) { return t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); });
    return new RegExp('^' + parts.join('.+?') + '$');
  }
  ui.showEffects = function (extras) {
    var out = [];
    KINDS.forEach(function (kind) {
      var re = shape(kind);
      (extras || []).forEach(function (text) {
        if (!re.test(text)) return;
        var m = /^(.*)（全体 (.+)）$/.exec(text) || [text, text, ''];
        out.push({ kind: kind, text: text, label: m[1], value: m[2], down: m[2].charAt(0) === '−' });
      });
    });
    return out;
  };
  ui.effectChip = function (x, cls) {
    return el(cls === 'li' ? 'li' : 'span', { class: 'chip fx-chip' + (x.down ? ' down' : ''), 'data-effect-kind': x.kind, 'data-nowrap': true, 'aria-label': x.text }, [x.label + ' ', el('strong', { text: x.value })]);
  };

  var kept = null; // { seed, year, extras }
  ui.onNewGame(function () { kept = null; });
  ui.yearEffects = {
    note: function () {
      kept = null;
      try {
        var v = Dopa.engine.view(ui.app.state);
        if (v.show) kept = { seed: ui.app.seed, year: v.year, extras: v.show.extras };
      } catch (e) { /* 描くところの守り（D-052 (1)）に任せる */ }
    },
    take: function (v) {
      return kept && kept.seed === ui.app.seed && kept.year === v.year ? kept.extras : [];
    },
  };
})();
