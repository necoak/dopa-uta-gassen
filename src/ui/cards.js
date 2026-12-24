// 歌手の札の共通部品（T-718。企画書16.8「歌手選びは1枠3人まで」、docs/api.md 12.9、見本 docs/mock/singer-pick.html）。
// 春の出演交渉（screen-booking.js）が使う。秋の打診（T-719）も同じ札を使えるように、出す字は呼ぶ側が渡す（ここにはルールも数もない）。
// 見た目は src/styles/cards.css。
//
// - ui.singerCard(singer, opts)：札（button.sc[data-singer]）。上から 名前 → 顔と数（大きい字と、その下の小さい字） → 印・ひと言（tags）
//     opts.tone：数の色（favorite・rival・longshot。クラス t-<tone>）／ opts.big・opts.sub：大きい字と小さい字
//     opts.tags：[{ mark: true | false, key, label }]（mark は「指名」「約束」の印。並べる順。先頭の印は顔の胸に付ける。
//       高さの小さい画面では、ひと言は先頭の1つだけ＝cards.css）／ opts.pressed：選んでいるか（aria-pressed と ✓）／ opts.disabled ／ opts.onclick
//     opts.attrs：足す属性（data-tier など）
// - ui.cardRow(opts, kids)：1つの行（section.cr[data-row="<行のキー>"]）。opts.label・opts.note（見出しの補足）・opts.keepNote（低い画面でも補足を
//     残す）・opts.right（見出しの右の字）。kids は札（3列に並ぶ）か、行の中身を1つ（opts.wide）
// - ui.fitName(singer)：歌手の名前。入れ物の幅より長いときは「…」で切らずに字の幅を詰める（ui.fitNames(root) が描いたあとに測る）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  ui.fitName = function (s) {
    return el('span', { class: 'fitn' }, [el('span', { class: 'fitn-in', 'data-name': 'fit', 'data-sname': s.id, text: s.name })]);
  };
  // 入れ物（.fitn）より長い名前を、入る幅まで横に詰める。文書に入れたあとに呼ぶ。幅が変わったとき（回転など）も測り直す
  ui.fitNames = function (root) {
    var list = root ? root.querySelectorAll('.fitn') : [];
    var i;
    for (i = 0; i < list.length; i++) list[i].firstChild.style.cssText = '';
    var fit = Array.prototype.map.call(list, function (n) {
      var w = n.firstChild.getBoundingClientRect().width;
      return { w: w, k: w > 0 ? Math.floor(Math.min(1, n.getBoundingClientRect().width / w) * 1000) / 1000 : 1 };
    });
    for (i = 0; i < list.length; i++) {
      if (fit[i].k >= 1) continue;
      // 詰めた分だけ、場所も詰める（詰める前の幅が入れ物をはみ出したままにならないように）
      list[i].firstChild.style.cssText = 'transform:scaleX(' + fit[i].k + ');margin-right:' + -fit[i].w * (1 - fit[i].k) + 'px';
    }
  };
  if (globalThis.addEventListener) globalThis.addEventListener('resize', function () { ui.fitNames(document.getElementById('app')); });

  ui.singerCard = function (s, opts) {
    var o = opts || {};
    var attrs = {
      type: 'button',
      class: 'sc' + (o.tone ? ' t-' + o.tone : ''),
      'data-singer': s.id,
      'aria-pressed': o.pressed ? 'true' : 'false',
      disabled: !!o.disabled,
      onclick: o.onclick,
    };
    Object.keys(o.attrs || {}).forEach(function (k) { attrs[k] = o.attrs[k]; });
    var tags = (o.tags || []).map(function (t) {
      return el('span', { class: t.mark ? 'sc-mark m-' + t.key : 'sc-lb l-' + t.key, 'data-mark': t.mark ? t.key : null, 'data-label': t.mark ? null : t.key, 'data-nowrap': true, text: t.label });
    });
    var chest = tags.length && o.tags[0].mark ? tags.shift() : null;
    return el('button', attrs, [
      ui.fitName(s),
      el('span', { class: 'sc-face' }, [
        ui.singerFace(s, { size: 'm' }),
        chest,
      ]),
      el('span', { class: 'sc-num' }, [
        el('strong', { class: 'sc-big', 'data-nowrap': true, text: o.big }),
        el('span', { class: 'sc-sub', 'data-nowrap': true, text: o.sub }),
      ]),
      el('span', { class: 'sc-tags' }, tags),
      o.pressed ? el('span', { class: 'sc-ok', 'aria-hidden': 'true', text: '✓' }) : null,
    ]);
  };

  ui.cardRow = function (opts, kids) {
    var o = opts;
    return el('section', { class: 'cr' + (o.cls ? ' ' + o.cls : ''), 'data-row': o.key }, [
      el('h3', { class: 'cr-head' }, [
        el('strong', { 'data-nowrap': true, text: o.label }),
        o.note ? el('span', { class: 'cr-note' + (o.keepNote ? ' keep' : ''), 'data-nowrap': true, text: o.note }) : null,
        o.right ? el('span', { class: 'cr-right', 'data-nowrap': true, text: o.right }) : null,
      ]),
      el('div', { class: o.wide ? 'cr-wide' : 'cr-cards' }, kids),
    ]);
  };
})();
