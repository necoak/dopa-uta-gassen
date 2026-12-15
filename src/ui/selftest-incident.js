// 画面 news・cut・trouble の自己テスト（T-208。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  // 見えているボタンの下の端（見えていなければ null）。.scroll の箱の中のボタンは、箱の見えている範囲で切った下の端
  // （箱の下で一部が隠れた行は、指から見て箱の下の端まで）
  function shownBottom(node) {
    var r = node.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    var box = node.parentElement && node.parentElement.closest('.scroll');
    var bottom = r.bottom;
    if (box) {
      var b = box.getBoundingClientRect();
      if (r.bottom <= b.top + 1 || r.top >= b.bottom - 1) return null;
      bottom = Math.min(r.bottom, b.bottom);
    }
    if (r.top < -1 || bottom > window.innerHeight + 1) return null;
    return bottom;
  }

  // いちばん下の行のボタン（押せないもの＝disabled も入れる。cut の「決めて先へ」は押せないことがあるため）
  function lowestRow(root) {
    var list = [];
    var low = null;
    var nodes = root.querySelectorAll('button');
    for (var i = 0; i < nodes.length; i++) {
      var bottom = shownBottom(nodes[i]);
      if (bottom === null) continue;
      list.push({ node: nodes[i], bottom: bottom });
      if (low === null || bottom > low) low = bottom;
    }
    return list.filter(function (x) { return x.bottom >= low - 1; }).map(function (x) { return x.node; });
  }

  function text(root, sel) {
    var n = root.querySelector(sel);
    return n ? n.textContent : null;
  }

  ['news', 'cut', 'trouble'].forEach(function (name) {
    ui.registerSelfTest(name + '：主ボタンがいちばん下にある', function (ctx) {
      var low = lowestRow(ctx.root);
      if (!low.length) return 'ボタンがない';
      var p = low.filter(function (b) { return b.hasAttribute('data-primary'); });
      return (p.length === 1 && low.length === 1) || 'いちばん下の行が主ボタンだけではない（' + low.length + '個、主ボタン ' + p.length + '個）';
    }, { screen: name });
  });

  // ---- news ----
  ui.registerSelfTest('news：残りの文字が view.news.leftAfter を含み、toCut のときだけ注意が出る', function (ctx) {
    var n = view().news;
    var t = text(ctx.root, '.nw-left .ic-row-num');
    if (t === null) return '先へ進んだあとの残りが出ていない';
    if (t.indexOf(ui.fmt.money(n.leftAfter)) < 0) return '「' + t + '」（leftAfter ' + n.leftAfter + '）';
    var warn = !!ctx.root.querySelector('[data-tocut]');
    if (warn !== n.toCut) return 'ケチ進行の注意が toCut（' + n.toCut + '）と合わない';
    return { ok: true, detail: t + (n.toCut ? '、注意あり' : '') };
  }, { screen: 'news' });

  ui.registerSelfTest('news：種類・見出し・増減が view と同じで、代わり探しのボタンと結果が actions()・searched・found に合う', function (ctx) {
    var n = view().news;
    if (text(ctx.root, '.nw-kind') !== n.kindLabel) return '種類が kindLabel と違う';
    if (text(ctx.root, '.nw-headline') !== n.headline) return '見出しが headline と違う';
    if (text(ctx.root, '.nw-delta .delta') !== ui.fmt.delta(n.delta)) return '増減が delta と違う';
    var btn = ctx.root.querySelector('[data-search]');
    var can = !!ui.findAction('searchSponsor');
    if (!!btn !== can) return '代わり探しのボタン（' + !!btn + '）が actions() の searchSponsor（' + can + '）と違う';
    var res = ctx.root.querySelector('.nw-result');
    if (!!res !== !!n.searched) return '探した結果の有無が searched と違う';
    if (res) {
      if ((res.getAttribute('data-found') === '1') !== !!n.found) return '結果が found と違う';
      if (n.found && text(ctx.root, '.nw-rep-name') !== n.replacement.name) return '代わりの名前が replacement.name と違う';
    }
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || p.disabled || p.textContent !== '決めて先へ') return '主ボタン「決めて先へ」が押せない';
    return { ok: true, detail: n.kindLabel + (btn ? '、探せる' : '') + (res ? '、' + (n.found ? '見つかった' : '見つからない') : '') };
  }, { screen: 'news' });

  // ---- cut ----
  ui.registerSelfTest('cut：削り方の行の数・並びが view.cut.options と同じで、押せる行が actions() と合う', function (ctx) {
    var c = view().cut;
    var rows = ctx.root.querySelectorAll('.ct-list [data-cut]');
    if (rows.length !== c.options.length) return '行が ' + rows.length + '（view.cut.options は ' + c.options.length + '）';
    for (var i = 0; i < rows.length; i++) {
      var o = c.options[i];
      if (rows[i].getAttribute('data-cut') !== o.id) return i + '行目が ' + rows[i].getAttribute('data-cut') + '（view は ' + o.id + '）';
      if (rows[i].querySelector('.ct-label').textContent !== o.label) return o.id + ' の文が label と違う';
      if (rows[i].querySelector('.ct-after').textContent.indexOf(ui.fmt.money(o.leftAfter)) < 0) return o.id + ' の残りが leftAfter と違う';
      if (rows[i].disabled === !!ui.findAction('cut', 'id', o.id)) return o.id + ' の押せる／押せないが actions() と違う';
    }
    var done = ctx.root.querySelectorAll('.ct-done-item');
    if (done.length !== c.done.length) return 'やったことが ' + done.length + '行（view は ' + c.done.length + '）';
    return { ok: true, detail: rows.length + '行、やったこと ' + done.length + '行' };
  }, { screen: 'cut' });

  ui.registerSelfTest('cut：残りと足りない額が view と同じで、canProceed が false なら決めて先へが押せない', function (ctx) {
    var c = view().cut;
    var left = text(ctx.root, '.ct-left .ic-row-num');
    var need = text(ctx.root, '.ct-short .ic-row-num');
    if (left !== ui.fmt.money(c.left)) return '残りが「' + left + '」（left ' + c.left + '）';
    if (need !== ui.fmt.money(c.need)) return '足りない額が「' + need + '」（need ' + c.need + '）';
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || p.textContent !== '決めて先へ') return '主ボタンが「決めて先へ」でない';
    if (p.disabled === c.canProceed) return '決めて先への押せる／押せないが canProceed（' + c.canProceed + '）と違う';
    return { ok: true, detail: '残り ' + left + '、足りない ' + need + '、' + (c.canProceed ? '押せる' : '押せない') };
  }, { screen: 'cut' });

  // ---- trouble ----
  ui.registerSelfTest('trouble：代役の候補の行の数・並び・残りが view.trouble.candidates と同じ', function (ctx) {
    var t = view().trouble;
    var rows = ctx.root.querySelectorAll('.tb-cand[data-singer]');
    if (rows.length !== t.candidates.length) return '行が ' + rows.length + '（view.trouble.candidates は ' + t.candidates.length + '）';
    for (var i = 0; i < rows.length; i++) {
      var c = t.candidates[i];
      if (rows[i].getAttribute('data-singer') !== c.singerId) return i + '行目が ' + rows[i].getAttribute('data-singer') + '（view は ' + c.singerId + '）';
      if (rows[i].querySelector('.tb-fee').textContent.indexOf(ui.fmt.money(c.fee)) < 0) return c.singerId + ' のギャラが fee と違う';
      if (rows[i].querySelector('.tb-after').textContent.indexOf(ui.fmt.money(c.leftAfter)) < 0) return c.singerId + ' の残りが leftAfter と違う';
      if (rows[i].disabled !== !ui.findAction('substitute', 'singerId', c.singerId)) return c.singerId + ' の押せる／押せないが actions() と違う';
    }
    var nosub = !!ctx.root.querySelector('[data-nosub]');
    if (nosub !== (t.candidates.length === 0)) return '候補がいない知らせが候補の数と合わない';
    return { ok: true, detail: rows.length + '人' + (nosub ? '（候補なし）' : '') };
  }, { screen: 'trouble' });

  ui.registerSelfTest('trouble：降板した歌手・中身・組と、詰めたあとの数が view と同じ', function (ctx) {
    var v = view();
    var t = v.trouble;
    var card = ctx.root.querySelector('.tb-card');
    if (!card || card.getAttribute('data-singer') !== t.singerId) return '降板した歌手が singerId と違う';
    if (text(ctx.root, '.tb-kind') !== t.kindLabel) return '中身が kindLabel と違う';
    var team = ctx.root.querySelector('.tb-team');
    if (!team || team.getAttribute('data-team') !== (t.team || '')) return '組が team（' + t.team + '）と違う';
    var count = text(ctx.root, '.tb-count');
    if (!count || count.indexOf(String(t.countAfterShrink)) < 0) return '詰めたあとの数が「' + count + '」（countAfterShrink ' + t.countAfterShrink + '）';
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || p.disabled !== !ui.findAction('shrink')) return '主ボタン（枠を詰める）が actions() の shrink と合わない';
    return { ok: true, detail: t.kindLabel + '、' + count };
  }, { screen: 'trouble' });
})();
