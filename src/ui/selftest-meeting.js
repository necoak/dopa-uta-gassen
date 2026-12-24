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
  // T-402：額はリール（.bm-amount の中の [data-reel]）。回す前は数字を出さない、見本 spinning は決まった字の静止画、止まったら額と同じ
  function isSpinningPreset(ctx) {
    return !!(ctx.params && ctx.params.preset === 'spinning');
  }
  ui.registerSelfTest('budget：額の文字が view.budgetMeeting.amount と同じ（回す前と回っている途中は額を出さない）', function (ctx) {
    var m = view().budgetMeeting;
    var node = ctx.root.querySelector('.bm-amount');
    if (!node) return '額の欄がない';
    var text = node.textContent;
    if (!m.spun) return !/[0-9]/.test(text) || '回す前に数字が出ている: ' + text;
    if (isSpinningPreset(ctx)) return text !== ui.fmt.money(m.amount) || '回っている途中の見本で額が出ている: ' + text;
    var want = ui.fmt.money(m.amount);
    return text === want ? { ok: true, detail: text } : '「' + text + '」が ' + want + ' と違う';
  }, { screen: 'budget' });

  ui.registerSelfTest('budget：主ボタンが actions()[0] に合う（回す前は「回す」、回っている途中は「止める」、止まったら「決めて先へ」）', function (ctx) {
    var a = Dopa.engine.actions(ui.app.state)[0];
    var b = ctx.root.querySelector('[data-primary]');
    if (!b || b.disabled) return '主ボタンが押せない';
    var want = a.type === 'spinBudget' ? '回す' : isSpinningPreset(ctx) ? '止める' : '決めて先へ';
    return b.textContent === want || '主ボタンが「' + b.textContent + '」（actions()[0] は ' + a.type + '）';
  }, { screen: 'budget' });

  // T-402 の完了条件7 (i)：data-reel が view と合う
  ui.registerSelfTest('budget：リールの data-reel が view と合う（回す前 idle・見本 spinning は spinning・止まったら stopped で額と同じ字）', function (ctx) {
    var m = view().budgetMeeting;
    var boxes = ctx.root.querySelectorAll('.bm-amount [data-reel]');
    if (!boxes.length) return 'リールの箱がない';
    var want = !m.spun ? 'idle' : isSpinningPreset(ctx) ? 'spinning' : 'stopped';
    var bad = [];
    var glyphs = '';
    for (var i = 0; i < boxes.length; i++) {
      if (boxes[i].getAttribute('data-reel') !== want) bad.push(i + '本目が ' + boxes[i].getAttribute('data-reel'));
      glyphs += boxes[i].textContent + (i === 0 && boxes.length > 1 ? '.' : '');
    }
    if (want === 'stopped' && glyphs + '億円' !== ui.fmt.money(m.amount)) bad.push('止まった字 ' + glyphs + ' が ' + ui.fmt.money(m.amount) + ' と違う');
    if (ctx.root.querySelector('[data-fx]')) bad.push('見本なのに data-fx が付いている');
    return bad.length ? bad.join('、') : { ok: true, detail: boxes.length + '本 ' + want + ' ' + glyphs };
  }, { screen: 'budget' });

  // T-505 の完了条件2（宿題 H-034 (3)）：見出しの「予算 残り」は、止まったあとは view.budgetMeeting.leftAfter（ui.fmt.money の字。
  // 負なら neg）、回す前と回っている途中は「未定」。画面で足し引きしない（leftAfter をそのまま出す）
  ui.registerSelfTest('budget：見出しの予算 残りが、止まったあとは view.budgetMeeting.leftAfter、回す前と回っている途中は「未定」', function (ctx) {
    var m = view().budgetMeeting;
    var node = ctx.root.querySelector('.ev-head .ev-left');
    if (!node) return '見出しに予算 残りがない';
    var text = node.textContent;
    var stopped = m.spun && !isSpinningPreset(ctx);
    if (!stopped) {
      if (text !== '未定') return (m.spun ? '回っている途中' : '回す前') + 'なのに「' + text + '」';
      return { ok: true, detail: '未定（' + (m.spun ? '回っている途中' : '回す前') + '）' };
    }
    if (m.leftAfter === null || m.leftAfter === undefined) return '止まったのに view.budgetMeeting.leftAfter が ' + m.leftAfter;
    var want = ui.fmt.money(m.leftAfter);
    if (text !== want) return '「' + text + '」が leftAfter ' + want + ' と違う';
    if (node.classList.contains('neg') !== m.leftAfter < 0) return '負の印（neg）が leftAfter ' + m.leftAfter + ' と合わない';
    return { ok: true, detail: text + '（額 ' + ui.fmt.money(m.amount) + '）' };
  }, { screen: 'budget' });

  // T-402 の完了条件7 (ii)：見本・自己テストでは音を鳴らさず振動させず、AudioContext を作らない（FX7）
  ui.registerSelfTest('budget：見本と自己テストでは音も振動もなく、AudioContext を作っていない', function () {
    var played = ui.sound.log.filter(function (e) { return e.played; });
    var done = ui.vibe.log.filter(function (e) { return e.done; });
    var bad = [];
    if (played.length) bad.push('鳴らした音 ' + played.map(function (e) { return e.name; }).join('・'));
    if (done.length) bad.push('振動 ' + done.map(function (e) { return e.name; }).join('・'));
    if (ui.sound.created()) bad.push('AudioContext を作った');
    if (ui.reel.spinning()) bad.push('リールが回っている（タイマーがある）');
    return bad.length ? bad.join('、') : { ok: true, detail: '音の記録 ' + ui.sound.log.length + '件・振動の記録 ' + ui.vibe.log.length + '件' };
  }, { screen: 'budget' });

  // T-402 の完了条件7 (iii)：ui.motion.ms('budgetSpin') が config.timing.budgetSpin × いまの倍率
  ui.registerSelfTest('budget：ui.motion.ms(budgetSpin) が config.timing.budgetSpin × いまの倍率', function () {
    var t = Dopa.config.timing;
    var want = t.budgetSpin * 1000 * (ui.motion.reduced() ? t.reducedMotion : 1) / (ui.pace.fast() ? t.fastForward : 1);
    var got = ui.motion.ms('budgetSpin');
    if (ui.pace.fastForward !== t.fastForward) return 'ui.pace.fastForward ' + ui.pace.fastForward + ' が config.timing.fastForward ' + t.fastForward + ' と違う';
    return Math.abs(got - want) < 1e-9 ? { ok: true, detail: got + 'ms（reduced ' + ui.motion.reduced() + '）' } : got + 'ms（期待 ' + want + 'ms）';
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

  // T-713（企画書15.6）：契約の前に、協賛の額・縛り・指名の歌手（印と「i」）・枠が見える。どれも view.sponsor.options と同じ
  ui.registerSelfTest('sponsor：協賛の額・縛り・指名の歌手と枠が view と同じで、「i」のシートに指名の行が出る', function (ctx) {
    var v = view();
    var kinds = { nominate: '指名', castCount: '出演', stageBan: '禁止' };
    var seen = [];
    for (var i = 0; i < v.sponsor.options.length; i++) {
      var o = v.sponsor.options[i];
      var item = ctx.root.querySelector('[data-sponsor="' + o.id + '"]').parentNode;
      if (item.querySelector('.pick-cost').textContent !== ui.fmt.delta(o.add)) return o.id + ' の額が違う';
      var lines = item.querySelectorAll('[data-bind]');
      if (lines.length !== o.binds.length) return o.id + ' の縛りが ' + lines.length + '行（view は ' + o.binds.length + '）';
      for (var k = 0; k < lines.length; k++) {
        var b = o.binds[k];
        if (lines[k].getAttribute('data-bind') !== b.key || lines[k].querySelector('.bd-kind').textContent !== kinds[b.key]) return o.id + ' の ' + (k + 1) + '行目の印が ' + lines[k].textContent;
        if (b.key !== 'nominate') {
          if (lines[k].querySelector('.bd-text').textContent !== b.text) return o.id + ' の縛りが「' + lines[k].textContent + '」（' + b.text + '）';
          continue;
        }
        if (lines[k].querySelector('[data-sname]').getAttribute('data-sname') !== o.nominee.singerId) return o.id + ' の指名の歌手が違う';
        var slot = Dopa.config.booking.slots.filter(function (x) { return x.key === o.nominee.slot; })[0];
        if (lines[k].querySelector('.bd-slot').textContent !== (slot ? '→' + slot.short : '枠は自由')) return o.id + ' の枠が「' + lines[k].querySelector('.bd-slot').textContent + '」';
        var info = item.querySelector('[data-info="' + o.nominee.singerId + '"]');
        if (!info || info.closest('[data-sponsor]')) return o.id + ' の「i」がないか、選ぶボタンの中にある';
        var before = JSON.stringify(ui.app.state);
        info.click();
        var row = ctx.root.querySelector('.sg-sheet [data-k="nominee"]');
        var text = row ? row.textContent : '';
        ui.singerInfo.close();
        if (JSON.stringify(ui.app.state) !== before) return '「i」で state が変わった';
        if (text.indexOf(o.name) !== 0 || (slot && text.indexOf(slot.label) < 0)) return 'シートの指名の行が「' + text + '」';
        seen.push(o.name);
      }
      if (!o.nominee && item.querySelector('[data-info]')) return o.id + ' に指名がないのに「i」がある';
    }
    if (/翌年|条件を落と/.test(ctx.root.textContent)) return '翌年の予算の古い文が残っている';
    return { ok: true, detail: v.sponsor.options.length + '社・指名 ' + seen.join('・') };
  }, { screen: 'sponsor' });
})();
