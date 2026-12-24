// 画面 announce の自己テスト（T-207。UC1）。検査用の1枚 dist/index.test.html にだけ入る。打診は selftest-offer.js
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  // 要素が表示領域に入っていて、.scroll の箱の中なら箱の見えている範囲にも入っているか（箱で隠れた行は見えていない）
  function shown(node) {
    var r = node.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    if (r.top < -1 || r.bottom > window.innerHeight + 1) return false;
    var box = node.parentElement && node.parentElement.closest('.scroll');
    if (box) {
      var b = box.getBoundingClientRect();
      if (r.bottom <= b.top + 1 || r.top >= b.bottom - 1) return false;
    }
    return true;
  }

  // いちばん下の行のボタン（押せないもの＝disabled も入れる。.scroll の箱で隠れた行は入れない）。
  // くわしく見るシート（T-604）を開いているあいだは、裏の画面（inert）のボタンは入れない（シートの「閉じる」が主ボタン）
  function lowestRow(root) {
    var list = [];
    var low = null;
    var nodes = root.querySelectorAll('button');
    for (var i = 0; i < nodes.length; i++) {
      if (!shown(nodes[i]) || nodes[i].closest('[inert]')) continue;
      var bottom = nodes[i].getBoundingClientRect().bottom;
      list.push({ node: nodes[i], bottom: bottom });
      if (low === null || bottom > low) low = bottom;
    }
    return list.filter(function (x) { return x.bottom >= low - 1; }).map(function (x) { return x.node; });
  }

  function inViewport(root, sel) {
    var n = root.querySelector(sel);
    if (!n) return sel + ' がない';
    var r = n.getBoundingClientRect();
    if (r.top < -1 || r.bottom > window.innerHeight + 1) return sel + ' が表示領域の外（' + Math.round(r.top) + '〜' + Math.round(r.bottom) + '）';
    return null;
  }

  ui.registerSelfTest('announce：主ボタンがいちばん下にある', function (ctx) {
    var low = lowestRow(ctx.root);
    if (!low.length) return 'ボタンがない';
    var p = low.filter(function (b) { return b.hasAttribute('data-primary'); });
    return (p.length === 1 && low.length === 1) || 'いちばん下の行が主ボタンだけではない（' + low.length + '個、主ボタン ' + p.length + '個）';
  }, { screen: 'announce' });

  ui.registerSelfTest('announce：各組の行の数と並びが view.announce.teams と同じ', function (ctx) {
    var t = view().announce.teams;
    var out = [];
    var keys = ['shu', 'gin'];
    for (var k = 0; k < keys.length; k++) {
      var rows = ctx.root.querySelectorAll('.an-team[data-team="' + keys[k] + '"] [data-singer]');
      if (rows.length !== t[keys[k]].length) return keys[k] + ' の行が ' + rows.length + '（view は ' + t[keys[k]].length + '）';
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].getAttribute('data-singer') !== t[keys[k]][i]) return keys[k] + ' の ' + i + '行目が ' + rows[i].getAttribute('data-singer');
      }
      out.push(keys[k] + ' ' + rows.length);
    }
    return { ok: true, detail: out.join('・') };
  }, { screen: 'announce' });

  ui.registerSelfTest('announce：注目度・初出場・見込み・他局の反応が view と合い、決めて先へが押せる', function (ctx) {
    var an = view().announce;
    var text = function (sel) { var n = ctx.root.querySelector(sel); return n ? n.textContent : null; };
    if (text('.an-buzz') !== String(an.buzz)) return '注目度が ' + text('.an-buzz') + '（view は ' + an.buzz + '）';
    if ((text('.an-rookie') || '').indexOf(String(an.rookieCount)) !== 0) return '初出場が ' + text('.an-rookie');
    if (text('.an-outlook') !== an.outlook.label) return '見込みが ' + text('.an-outlook');
    if (text('.an-rival-text') !== an.rivalReaction) return '他局の反応が違う';
    // T-605：くわしく見るシートを開いているあいだ（見本 announce:info）は、裏の主ボタンはシートが押せなくしている（data-sheet-held。
    // 閉じると戻ることは selftest-singer.js の (c)・(d) が見る）。それ以外で押せないなら不合格
    var b = Array.prototype.filter.call(ctx.root.querySelectorAll('[data-primary]'), function (x) { return !x.closest('.sg-sheet-wrap'); })[0];
    if (!b || (b.disabled && !b.hasAttribute('data-sheet-held')) || b.textContent !== '決めて先へ') return '決めて先へが押せない';
    var bad = inViewport(ctx.root, '.an-card') || inViewport(ctx.root, '.announce [data-primary]');
    return bad || { ok: true, detail: '注目度 ' + an.buzz + '・初出場 ' + an.rookieCount + '・' + an.outlook.label };
  }, { screen: 'announce' });
  // T-307（宿題 H-036 の (2)）：組の箱の下に送らないと見えない中身があるときだけ「下に続く」の印が見え、ないときは見えない
  ui.registerSelfTest('announce：「下に続く」の札は、組の箱の下に隠れた行があるときだけ見える', function (ctx) {
    var box = ctx.root.querySelector('.an-teams');
    var mark = ctx.root.querySelector('.an-more');
    if (!box || !mark) return '組の箱か札がない';
    // 下限は screen-cast.js の MORE_SLACK_PX（箱の data-more-slack。T-505：字の下の余白だけが隠れているときは出さない＝宿題 H-044 (2)）。
    // 下限が行の字の下の余白（行の下の端から、行の中のいちばん下の字までの高さ）より大きいと、字が隠れても札が出ないので見張る
    var slack = Number(box.getAttribute('data-more-slack'));
    if (!(slack >= 0)) return '箱に data-more-slack がない';
    var rows = box.querySelectorAll('.an-row');
    var pad = Infinity;
    for (var i = 0; i < rows.length; i++) {
      var rb = rows[i].getBoundingClientRect();
      var kids = rows[i].querySelectorAll('*');
      var low = -Infinity;
      for (var k = 0; k < kids.length; k++) {
        var kr = kids[k].getBoundingClientRect();
        if (kr.height > 0 && kids[k].textContent) low = Math.max(low, kr.bottom);
      }
      if (low > -Infinity) pad = Math.min(pad, rb.bottom - low);
    }
    if (pad !== Infinity && slack > pad + 1) return '下限 ' + slack + 'px が行の字の下の余白 ' + Math.round(pad) + 'px より大きい（字が隠れても札が出ない）';
    var hidden = box.scrollHeight - box.clientHeight - box.scrollTop;
    var shown = getComputedStyle(mark).display !== 'none';
    if (shown !== hidden > slack) return '隠れた高さ ' + Math.round(hidden) + 'px なのに札が' + (shown ? '見える' : '見えない');
    if (shown) {
      var m = mark.getBoundingClientRect();
      var b = box.getBoundingClientRect();
      if (m.top < b.bottom - 1 || m.bottom > window.innerHeight) return '札が箱のすぐ下の表示領域にない';
    }
    return { ok: true, detail: '隠れた高さ ' + Math.max(0, Math.round(hidden)) + 'px・下限 ' + slack + 'px（字の下の余白 ' + Math.round(pad) + 'px）・札' + (shown ? 'あり' : 'なし') };
  }, { screen: 'announce' });
  // T-713（企画書15.6・16.7）：出演の要求はいま何組か（count／value）、問われなくなった指名は offText が、送らなくても見える所に出る
  function bindProblem(root, phase) {
    var v = view();
    var rows = v.policy.binds.filter(function (b) { return b.screens.indexOf(phase) >= 0; });
    var casts = rows.filter(function (b) { return b.key === 'castCount'; });
    var offs = rows.filter(function (b) { return b.key === 'nominate' && b.off; });
    var bar = root.querySelector('.bd-bar');
    if (!!bar !== casts.length + offs.length > 0) return '約束の行の有無が違う（出演 ' + casts.length + '・問われない指名 ' + offs.length + '）';
    if (!bar) return null;
    var shown = bar.querySelectorAll('.bd-cast');
    if (shown.length !== casts.length) return '出演の要求が ' + shown.length + '（view は ' + casts.length + '）';
    for (var i = 0; i < casts.length; i++) {
      var t = shown[i].textContent;
      if (t.indexOf(casts[i].count + '/' + casts[i].value + '組') < 0) return '「' + t + '」（view は ' + casts[i].count + '/' + casts[i].value + '）';
      if (casts[i].text.indexOf(t.split(' ')[0]) !== 0) return '「' + t + '」の呼び名が縛りの文「' + casts[i].text + '」と違う';
      if (shown[i].querySelector('.bd-num').classList.contains('ok') !== casts[i].count >= casts[i].value) return '「' + t + '」の足りた印が違う';
    }
    for (var k = 0; k < offs.length; k++) {
      var o = bar.querySelector('[data-off="' + offs[k].singerId + '"]');
      if (!o || o.textContent !== offs[k].offText) return '問われない指名の字が「' + (o && o.textContent) + '」（' + offs[k].offText + '）';
    }
    var r = bar.getBoundingClientRect();
    if (bar.closest('.scroll') || r.top < 0 || r.bottom > window.innerHeight) return '約束の行が、送ると隠れる所にある';
    return null;
  }
  ui.registerSelfTest('announce：出演の要求の数（count／value）が view.policy.binds と同じ', function (ctx) {
    return bindProblem(ctx.root, 'announce') || { ok: true, detail: '約束 ' + ctx.root.querySelectorAll('.bd-cast').length + '件' };
  }, { screen: 'announce' });
})();
