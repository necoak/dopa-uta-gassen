// 歌手の札の共通部品（T-718。企画書16.8「歌手選びは1枠3人まで」、docs/api.md 12.9、見本 docs/mock/singer-pick.html）。
// 春の出演交渉（screen-booking.js）と秋の打診（screen-offer.js。T-719）が使う。出す字は呼ぶ側が渡す（ここにはルールも数もない）。
// 見た目は src/styles/cards.css。
//
// - ui.singerCard(singer, opts)：札（button.sc[data-singer]）。上から 名前 → 顔と数（大きい字と、その下の小さい字） → 印・ひと言（tags）
//     opts.tone：数の色（favorite・rival・longshot。クラス t-<tone>）／ opts.big・opts.sub：大きい字と小さい字 ／ opts.cap：大きい字の上の見出し
//     opts.tags：[{ mark: true | false, key, label, wide }]（mark は「指名」「約束」などの印。並べる順。wide は色を塗る長い字の印。どれも
//       下の段に置き、顔には重ねない。高さの小さい画面の春だけ、「指名」「約束」を顔と数の間に置き、ひと言は先頭の1つだけ＝cards.css）／ opts.pressed：選んでいるか（aria-pressed と ✓）／ opts.disabled ／ opts.onclick
//     opts.off：当たりなしの札（数を灰色に。T-726）／ opts.up：{ big, sub } 今年の企画の決まりで強くなった数（金色の地。企画の大きい字と同じ色）
//     opts.attrs：足す属性（data-tier など）
// - ui.cardRow(opts, kids)：1つの行（section.cr[data-row="<行のキー>"]）。opts.label・opts.note（見出しの補足）・opts.keepNote（低い画面でも補足を
//     残す）・opts.badge（見出しの右どなりに置く要素）・opts.right（見出しの右の字）。kids は札（3列に並ぶ）か、行の中身を1つ（opts.wide）
// - ui.cardHead(v, title, left, sub)：見出し（画面の名前・今年の企画・残り left（億円）と、2行目 sub）。T-611 で日付を企画に替えた。
//     plan を true にすると、企画の札の代わりに企画の帯（ui.planStrip。出演交渉。T-726）
//     2行目は ui.cardSub(v, line)：約束の行 line のうしろ（なければその場所）に、今年の方針の残り（司会・目標）を入る分だけ
// - ui.planStrip(v)：今年の企画の帯（.bk-plan。地の色は今年の空気）：名前・大きい字・決まりの文（.bk-rule。低い画面では、約束の行があれば出さない）
// - ui.cardInfo(singer, cost, text)：最後に押した歌手の1行（[data-last]。高さ640以上）／ ui.cardMore(singerId)：「くわしく」のボタン（[data-info]）
// - ui.fitName(singer)：歌手の名前。入れ物の幅より長いときは「…」で切らずに字の幅を詰める（ui.fitNames(root) が描いたあとに測る）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  ui.fitName = function (s) {
    return el('span', { class: 'fitn' }, [el('span', { class: 'fitn-in', 'data-name': 'fit', 'data-sname': s.id, text: s.name })]);
  };
  // 配置の上の幅（小数つき）。札が回ったり縮んだりしている途中（秋の入れかわり・選んだ直後）でも、終わったあとと同じ幅で測るために、
  // 動きの効く getBoundingClientRect は使わない（回455-1：真横を向いた札で幅が0になり、長い名前が詰まらずに切れていた）
  function layoutWidth(node) {
    return parseFloat(getComputedStyle(node).width) || 0;
  }
  // 入れ物（.fitn）より長い名前を、入る幅まで横に詰める。文書に入れたあとに呼ぶ。幅が変わったとき（回転など）も測り直す
  ui.fitNames = function (root) {
    var list = root ? root.querySelectorAll('.fitn') : [];
    var i;
    // 約束のうしろの方針（ui.cardSub）：入らない部品は出さない（字を切らない。司会・目標は年の進行でいつも見える）
    Array.prototype.forEach.call(root ? root.querySelectorAll('.bk-rest') : [], function (n) {
      var parts = Array.prototype.slice.call(n.children);
      parts.forEach(function (p) { p.hidden = true; });
      parts.forEach(function (p) {
        p.hidden = false;
        if (n.scrollWidth > n.clientWidth) p.hidden = true;
      });
    });
    for (i = 0; i < list.length; i++) if (list[i].firstChild.style.cssText) list[i].firstChild.style.cssText = ''; // 描いたばかりなら触らない（配置のやり直しを減らす）
    var fit = Array.prototype.map.call(list, function (n) {
      var w = layoutWidth(n.firstChild);
      return { w: w, k: w > 0 ? Math.floor(Math.min(1, layoutWidth(n) / w) * 1000) / 1000 : 1 };
    });
    for (i = 0; i < list.length; i++) {
      if (fit[i].k >= 1) continue;
      // 詰めた分だけ、場所も詰める（詰める前の幅が入れ物をはみ出したままにならないように）
      list[i].firstChild.style.cssText = 'transform:scaleX(' + fit[i].k + ');margin-right:' + -fit[i].w * (1 - fit[i].k) + 'px';
    }
  };
  if (globalThis.addEventListener) globalThis.addEventListener('resize', function () { ui.fitNames(document.getElementById('app')); });

  // 「指名」「約束」は、2文字が入らない幅では1文字だけ見せる（うしろの字は .mk-rest。cards.css）
  function markText(t) {
    return t.mark && !t.wide ? [t.label.charAt(0), el('span', { class: 'mk-rest', text: t.label.slice(1) })] : [t.label];
  }
  ui.singerCard = function (s, opts) {
    var o = opts || {};
    var attrs = {
      type: 'button',
      class: 'sc' + (o.tone ? ' t-' + o.tone : '') + (o.off ? ' none' : ''),
      'data-singer': s.id,
      'aria-pressed': o.pressed ? 'true' : 'false',
      disabled: !!o.disabled,
      onclick: o.onclick,
    };
    Object.keys(o.attrs || {}).forEach(function (k) { attrs[k] = o.attrs[k]; });
    var tags = (o.tags || []).map(function (t) {
      return el('span', { class: t.mark ? 'sc-mark m-' + t.key + (t.wide ? ' wide' : '') : 'sc-lb l-' + t.key, 'data-mark': t.mark ? t.key : null, 'data-label': t.mark ? null : t.key, 'data-nowrap': true }, markText(t));
    });
    return el('button', attrs, [
      ui.fitName(s),
      el('span', { class: 'sc-face' }, [ui.singerFace(s, { size: 'm' })]),
      el('span', { class: 'sc-num' }, [
        o.cap ? el('span', { class: 'sc-cap', 'data-nowrap': true, text: o.cap }) : null,
        el('strong', { class: 'sc-big' + (o.up && o.up.big ? ' up' : ''), 'data-nowrap': true, text: o.big }),
        o.sub ? el('span', { class: 'sc-sub' + (o.up && o.up.sub ? ' up' : ''), 'data-nowrap': true, text: o.sub }) : null,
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
        o.badge || null,
        o.note ? el('span', { class: 'cr-note' + (o.keepNote ? ' keep' : ''), 'data-nowrap': true, text: o.note }) : null,
        o.right ? el('span', { class: 'cr-right', 'data-nowrap': true, text: o.right }) : null,
      ]),
      el('div', { class: o.wide ? 'cr-wide' : 'cr-cards' }, kids),
    ]);
  };

  ui.planStrip = function (v) {
    var t = v.policy.theme;
    if (!t) return null;
    return el('div', { class: 'bk-plan', 'data-air': v.air.key }, [
      el('p', { class: 'bk-plan-name', 'data-policy': 'theme' }, [el('strong', { class: 'fitn' }, [el('span', { class: 'fitn-in', 'data-nowrap': true, text: t.name })]), ui.planBig(t)]),
      el('p', { class: 'bk-rule' }, ui.phrases(t.text)),
    ]);
  };
  ui.cardHead = function (v, title, left, sub, plan) {
    return el('header', { class: 'bk-head' + (plan ? ' with-plan' : '') }, [
      el('div', { class: 'bk-title' }, [
        el('h2', { 'data-nowrap': true, text: title }),
        plan ? null : ui.policyTheme(v),
        el('span', { class: 'bk-left', 'data-nowrap': true }, ['残り ', el('strong', { class: left < 0 ? 'neg' : null, 'data-left': '1', text: ui.fmt.money(left) })]),
      ]),
      plan ? ui.planStrip(v) : null,
      sub,
    ]);
  };
  ui.cardSub = function (v, line) {
    var rest = ui.policyLine(v, ['host', 'target']);
    if (!line) return el('div', { class: 'bk-sub bk-policy' }, [rest]);
    line.appendChild(el('span', { class: 'bk-rest' }, Array.prototype.slice.call(rest.firstChild.childNodes)));
    return line;
  };
  // 説明の1行：入れ物より長ければ字の幅を詰める（ui.fitNames）。1行と2行が入れかわって、下の行が動かないように
  ui.cardInfo = function (s, cost, text) {
    return el('div', { class: 'bk-info', 'data-last': s.id }, [
      el('p', { class: 'bk-info-who' }, [ui.singerTag(s, { narrow: true }), ui.fitName(s), el('span', { class: 'bk-info-cost', 'data-nowrap': true, text: ui.fmt.money(cost) })]),
      el('p', { class: 'bk-info-text fitn' }, [el('span', { class: 'fitn-in', 'data-nowrap': true, text: text })]),
    ]);
  };
  ui.cardMore = function (singerId) {
    return el('button', { type: 'button', class: 'ghost bk-more', 'data-info': singerId, onclick: function () { ui.singerInfo.open(singerId); } }, [el('span', { 'data-nowrap': true, text: 'くわしく' })]);
  };
})();
