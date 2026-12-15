// 画面 budget・plan・sponsor の自己テスト（T-205。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  // いちばん下の行のボタン（押せないもの＝disabled も入れる。企画会議の「決めて先へ」は選ぶまで押せないが、いちばん下にある）
  function lowestRow(root) {
    var list = [];
    var low = null;
    var nodes = root.querySelectorAll('button');
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.bottom > window.innerHeight + 1) continue;
      list.push({ node: nodes[i], bottom: r.bottom });
      if (low === null || r.bottom > low) low = r.bottom;
    }
    return list.filter(function (x) { return x.bottom >= low - 1; }).map(function (x) { return x.node; });
  }

  function primaryAtBottom(root) {
    var low = lowestRow(root);
    if (!low.length) return 'ボタンがない';
    var p = low.filter(function (b) { return b.hasAttribute('data-primary'); });
    return (p.length === 1 && low.length === 1) || 'いちばん下の行が主ボタンだけではない（' + low.length + '個、主ボタン ' + p.length + '個）';
  }

  ['budget', 'plan', 'sponsor'].forEach(function (name) {
    ui.registerSelfTest(name + '：主ボタンがいちばん下にある', function (ctx) {
      return primaryAtBottom(ctx.root);
    }, { screen: name });
  });

  // ---- budget ----
  ui.registerSelfTest('budget：額の文字が view.budgetMeeting.amount を含む（回す前は額を出さない）', function (ctx) {
    var m = view().budgetMeeting;
    var node = ctx.root.querySelector('.bm-amount');
    if (!node) return '額の欄がない';
    if (!m.spun) return node.textContent.indexOf('億円') < 0 || '回す前に額が出ている: ' + node.textContent;
    var want = ui.fmt.money(m.amount);
    return node.textContent.indexOf(want) >= 0 ? { ok: true, detail: node.textContent } : '「' + node.textContent + '」に ' + want + ' がない';
  }, { screen: 'budget' });

  ui.registerSelfTest('budget：主ボタンが actions()[0] に合う（回す前は「回す」、回したあとは「決めて先へ」）', function (ctx) {
    var a = Dopa.engine.actions(ui.app.state)[0];
    var b = ctx.root.querySelector('[data-primary]');
    if (!b || b.disabled) return '主ボタンが押せない';
    var want = a.type === 'spinBudget' ? '回す' : '決めて先へ';
    return b.textContent === want || '主ボタンが「' + b.textContent + '」（actions()[0] は ' + a.type + '）';
  }, { screen: 'budget' });

  ui.registerSelfTest('budget：去年の結果が view.budgetMeeting.lastYear と合う', function (ctx) {
    var ly = view().budgetMeeting.lastYear;
    var avg = ctx.root.querySelector('.bm-avg');
    var rank = ctx.root.querySelector('.bm-rank');
    if (ly === null) return (!avg && !!ctx.root.querySelector('.bm-first')) || '1年目なのに去年の結果が出ている';
    if (!avg || !rank) return '去年の結果が出ていない';
    var ok = avg.textContent === ui.fmt.rating(ly.avgRating) && rank.textContent === ly.rank;
    return ok ? { ok: true, detail: avg.textContent + ' ' + rank.textContent } : '「' + avg.textContent + '」「' + rank.textContent + '」';
  }, { screen: 'budget' });

  // ---- plan ----
  ui.registerSelfTest('plan：選べない司会のボタンが押せない（canPick false の数と同じ）', function (ctx) {
    var hosts = view().plan.hosts;
    var want = hosts.filter(function (h) { return !h.canPick; }).length;
    var cards = ctx.root.querySelectorAll('[data-host]');
    if (cards.length !== hosts.length) return '司会のボタンが ' + cards.length + ' 個（view は ' + hosts.length + '）';
    var off = 0;
    for (var i = 0; i < cards.length; i++) if (cards[i].disabled) off++;
    return off === want ? { ok: true, detail: '押せない ' + off + ' 個' } : '押せないボタンが ' + off + ' 個（canPick false は ' + want + '）';
  }, { screen: 'plan' });

  // T-306（宿題 H-034 の (1)）：見本 tight では、押せない司会が1人以上ある（上の自己テストが 0 と 0 の空振りにならない）
  ui.registerSelfTest('plan：「予算が足りない」は canPick false の司会にだけ付く（見本 tight では1人以上）', function (ctx) {
    var hosts = view().plan.hosts;
    var bad = [];
    var short = 0;
    hosts.forEach(function (h) {
      var c = ctx.root.querySelector('[data-host="' + h.id + '"]');
      var has = !!(c && c.querySelector('.pick-short'));
      if (has) short++;
      if (has === h.canPick) bad.push(h.id + '（canPick ' + h.canPick + '）');
    });
    if (ctx.params && ctx.params.preset === 'tight' && short === 0) bad.push('見本 tight なのに押せない司会がない');
    return bad.length ? bad.join('、') : { ok: true, detail: '予算が足りない ' + short + ' 人' };
  }, { screen: 'plan' });

  ui.registerSelfTest('plan：「選んだあとの残り」が view.plan.leftAfter と同じ（選ぶ前は「—」）', function (ctx) {
    var p = view().plan;
    var node = ctx.root.querySelector('.pl-rest-num');
    if (!node) return '選んだあとの残りが出ていない';
    var want = p.leftAfter === null ? '—' : ui.fmt.money(p.leftAfter);
    if (node.textContent !== want) return '「' + node.textContent + '」（leftAfter ' + p.leftAfter + '）';
    if (node.classList.contains('neg') !== (p.leftAfter !== null && p.leftAfter < 0)) return '赤字の色が leftAfter と合わない';
    return { ok: true, detail: node.textContent };
  }, { screen: 'plan' });

  ui.registerSelfTest('plan：選んでいるものと「決めて先へ」が view と合う', function (ctx) {
    var p = view().plan;
    var bad = [];
    p.themes.forEach(function (t) {
      var c = ctx.root.querySelector('[data-theme="' + t.id + '"]');
      if (!c || (c.getAttribute('aria-pressed') === 'true') !== t.picked) bad.push('テーマ ' + t.id);
    });
    p.hosts.forEach(function (h) {
      var c = ctx.root.querySelector('[data-host="' + h.id + '"]');
      if (!c || (c.getAttribute('aria-pressed') === 'true') !== h.picked) bad.push('司会 ' + h.id);
    });
    var b = ctx.root.querySelector('[data-primary]');
    if (!b || b.disabled === p.canProceed) bad.push('決めて先へ（canProceed ' + p.canProceed + '）');
    var bl = ctx.root.querySelector('.blockers');
    if (!p.canProceed && (!bl || p.blockers.some(function (x) { return bl.textContent.indexOf(x) < 0; }))) bad.push('押せない理由が出ていない');
    if (p.canProceed && bl) bad.push('押せるのに理由が出ている');
    return bad.length ? bad.join('、') : { ok: true, detail: 'canProceed ' + p.canProceed };
  }, { screen: 'plan' });

  // ---- sponsor ----
  ui.registerSelfTest('sponsor：選んだ数が view.sponsor.options の picked の数と同じ', function (ctx) {
    var sp = view().sponsor;
    var want = sp.options.filter(function (o) { return o.picked; }).length;
    var shown = ctx.root.querySelector('.sp-picked');
    var pressed = ctx.root.querySelectorAll('[data-sponsor][aria-pressed="true"]').length;
    if (!shown) return '選んだ数が出ていない';
    return Number(shown.textContent) === want && pressed === want ? { ok: true, detail: want + '社' } : '出ている数 ' + shown.textContent + '、選んだカード ' + pressed + '（view は ' + want + '）';
  }, { screen: 'sponsor' });

  ui.registerSelfTest('sponsor：選べないスポンサーのボタンが押せない', function (ctx) {
    var sp = view().sponsor;
    var bad = [];
    sp.options.forEach(function (o) {
      var c = ctx.root.querySelector('[data-sponsor="' + o.id + '"]');
      if (!c) return bad.push(o.id + ' がない');
      if (c.disabled !== (!o.picked && !o.canPick)) bad.push(o.id);
    });
    var b = ctx.root.querySelector('[data-primary]');
    if (!b || b.disabled) bad.push('決めて先へが押せない');
    return bad.length ? bad.join('、') : { ok: true, detail: sp.options.length + '社' };
  }, { screen: 'sponsor' });
})();
