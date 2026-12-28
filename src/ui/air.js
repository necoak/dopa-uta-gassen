// 今年の空気と、今年の企画の「効いた」の見せ方（T-726。企画書16.9、docs/api.md 12.10）。画面に共通の部品。
// 数と文はどれも view のまま（決まりも足し算も持たない）。見た目は src/styles/air.css。
//
// - ui.airArt(key, cls)：空気の絵（線だけの SVG）。知らないキーなら null
// - ui.airStrip(v, right)：今年の空気の1行 div.as[data-air]。地の色と絵は空気ごと。right は右端に置く要素
// - ui.planBig(theme)：企画の大きい字の金の札 span.pl-big。企画の決まりで強くなった数の金色（.sc-big.up など）と同じ色で、つながりを見せる
// - ui.showEffects(items)：本番の効き目（view の show.extraItems・result.extraItems）のうち、番組全体への上乗せだけを [{ kind, text, label, value, down }] にする
//     （kind は view のまま。下がった roll だけ rollMiss。label は文の「（全体 +1）」の前、value は上乗せの字。並びは KINDS の順、
//     同じ kind の中は大きいものから。0 の項目は出さない）
// - ui.effectChip(x, cls)：その札 .fx-chip[data-effect-kind]（上がれば金、下がれば赤）
// - ui.signed(x)：上乗せの字「+1」「−1」「+2.5」（小数1桁まで）
// 今年の方針（T-610・T-611。企画書15.5）。字は view.policy.line を区切りで分けて並べるだけ（T-803 で縛りの部品からここへ移した）：
// - ui.policyParts(v)：line を分けた [{ key: 'theme'|'host'|'target', label, value, big }]。big は企画の大きい字（line では（）の中。決まる前は null）
// - ui.policyBox(v)：年の進行の箱（.pl-box）。1段目に今年の空気、2段目に企画（大きい字は金の札）と司会。企画が決まる前は view の字（「企画はまだ決めていない」）のまま。
//     目標は日付の下（ui.policyTarget。行を増やさないため）
// - ui.policyLine(v, keys)：1行の形（.pl-line。長ければ ui.fitNames が字の幅を詰める）。keys を渡すと、その部品だけ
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

  ui.signed = function (x) {
    var n = Math.round(Math.abs(x) * 10) / 10;
    return (n === 0 ? '±' : x < 0 ? '−' : '+') + n;
  };
  var KINDS = ['roll', 'theme', 'hostAll', 'ability', 'stage', 'air', 'promise', 'repeat'];
  ui.showEffects = function (items) {
    return KINDS.reduce(function (out, kind) {
      return out.concat(items.filter(function (x) { return x.kind === kind && !!x.value; }).sort(function (a, b) { return b.value - a.value; }).map(function (x) {
        var down = x.value < 0;
        return { kind: kind === 'roll' && down ? 'rollMiss' : kind, text: x.text, label: x.text.replace(/（[^（）]*）$/, ''), value: ui.signed(x.value), down: down };
      }));
    }, []);
  };
  ui.effectChip = function (x, cls) {
    return el(cls === 'li' ? 'li' : 'span', { class: 'chip fx-chip' + (x.down ? ' down' : ''), 'data-effect-kind': x.kind, 'data-nowrap': true, 'aria-label': x.text }, [el('span', { class: 'fx-label', 'data-name': 'clip', text: x.label }), el('strong', { text: x.value })]);
  };

  var POLICY_KEYS = ['theme', 'host', 'target'];
  ui.policyParts = function (v) {
    var texts = v.policy.line.split(Dopa.config.plan.policyTexts.sep);
    return texts.map(function (t, i) {
      var m = /^([^：\s]+)[：\s](.+)$/.exec(t) || [t, null, t];
      var key = i === 0 ? POLICY_KEYS[0] : i === texts.length - 1 ? POLICY_KEYS[2] : POLICY_KEYS[1];
      var tail = key === 'theme' && v.policy.theme ? '（' + v.policy.theme.big + '）' : '';
      var cut = tail && m[2].slice(-tail.length) === tail;
      return { key: key, label: m[1], value: cut ? m[2].slice(0, -tail.length) : m[2], big: cut ? v.policy.theme.big : null };
    });
  };
  // fit：値の字を、入る幅まで詰めてよい
  function policyPart(v, p, fit) {
    return el('span', { class: 'pl pl-' + p.key, 'data-policy': p.key }, [
      p.label ? el('span', { class: 'pl-k', 'data-nowrap': true, text: p.label }) : null,
      fit ? el('strong', { class: 'pl-v fitn' }, [el('span', { class: 'fitn-in', 'data-nowrap': true, text: p.value })]) : el('strong', { class: 'pl-v', 'data-nowrap': true, text: p.value }),
      p.big ? ui.planBig(v.policy.theme) : null,
    ]);
  }
  ui.policyBox = function (v) {
    var parts = ui.policyParts(v);
    return el('section', { class: 'pl-box', 'aria-label': '今年の方針' }, [
      ui.airStrip(v),
      el('div', { class: 'pl-row' }, parts.filter(function (p) { return p.key !== 'target'; }).map(function (p) { return policyPart(v, p, true); })),
    ]);
  };
  ui.policyTarget = function (v) {
    return policyPart(v, ui.policyParts(v).filter(function (p) { return p.key === 'target'; })[0]);
  };
  ui.policyLine = function (v, keys) {
    var parts = ui.policyParts(v).filter(function (p) { return !keys || keys.indexOf(p.key) >= 0; });
    return el('p', { class: 'pl-line fitn', 'aria-label': '今年の方針' }, [
      el('span', { class: 'fitn-in' }, parts.map(function (p) { return policyPart(v, p); })),
    ]);
  };
})();
