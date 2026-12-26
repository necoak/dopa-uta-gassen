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

  ui.registerSelfTest('plan：選んでいるもの（いつも1つずつ）と主ボタンが view と合う', function (ctx) {
    var p = view().plan;
    var bad = [];
    p.themes.forEach(function (t) {
      var c = ctx.root.querySelector('[data-theme="' + t.id + '"]');
      if (!c || (c.getAttribute('aria-pressed') === 'true') !== t.picked) bad.push('企画 ' + t.id);
    });
    p.hosts.forEach(function (h) {
      var c = ctx.root.querySelector('[data-host="' + h.id + '"]');
      if (!c || (c.getAttribute('aria-pressed') === 'true') !== h.picked) bad.push('司会 ' + h.id);
    });
    var b = ctx.root.querySelector('[data-primary]');
    if (!b || b.disabled === p.canProceed) bad.push('主ボタン（canProceed ' + p.canProceed + '）');
    if (!b || b.querySelector('.go-main').textContent !== 'この企画で行く') bad.push('主ボタンの字');
    if (ctx.root.querySelectorAll('[data-theme][aria-pressed="true"]').length !== 1 || ctx.root.querySelectorAll('[data-host][aria-pressed="true"]').length !== 1) bad.push('選ばれているものが1つずつでない');
    var bl = ctx.root.querySelector('.blockers');
    if (!p.canProceed && (!bl || p.blockers.some(function (x) { return bl.textContent.indexOf(x) < 0; }))) bad.push('押せない理由が出ていない');
    if (p.canProceed && bl) bad.push('押せるのに理由が出ている');
    return bad.length ? bad.join('、') : { ok: true, detail: 'canProceed ' + p.canProceed };
  }, { screen: 'plan' });

  // ---- plan：毎年ちがう企画会議（T-725。企画書16.9、docs/api.md 12.10） ----
  function textAt(root, sel) {
    var n = root.querySelector(sel);
    return n ? n.textContent : null;
  }
  function signed(x) {
    return (x < 0 ? '−' : '+') + Math.round(Math.abs(x) * 10) / 10;
  }
  // 出演交渉の3つの箱が view.plan.odds と同じか。悪ければその文、よければ null
  function oddsProblem(root) {
    var o = view().plan.odds;
    var boxes = root.querySelectorAll('.pt-t');
    if (textAt(root, '.pt-note') !== o.note) return 'だれの数かの文が「' + textAt(root, '.pt-note') + '」（' + o.note + '）';
    if (boxes.length !== o.tiers.length) return '箱が ' + boxes.length + ' 個';
    for (var i = 0; i < boxes.length; i++) {
      var t = o.tiers[i];
      var want = t.prob ? [signed(t.value), '当たり' + Math.round(t.prob * 100) + '%'] : ['なし', '当たりなし'];
      var got = [textAt(boxes[i], '.pt-big'), textAt(boxes[i], '.pt-sub')];
      if (textAt(boxes[i], '.pt-k') !== t.label || got.join() !== want.join()) return t.label + ' が「' + got.join('・') + '」（' + want.join('・') + '）';
      if (boxes[i].classList.contains('none') !== !t.prob || boxes[i].classList.contains('changed') !== t.changed) return t.label + ' の印が view と違う';
    }
    return null;
  }
  // 札の一覧 box の中の字が、切れたり折れたり重なったりしていないか（全部の企画・司会の札を並べて測る）
  function cardProblems(box) {
    var bad = ui.nowrapProblems(box);
    Array.prototype.forEach.call(box.children, function (c) {
      var id = c.getAttribute('data-theme') || c.getAttribute('data-host');
      var q = c.getBoundingClientRect();
      if (c.scrollWidth > c.clientWidth + 1 || c.scrollHeight > c.clientHeight + 1) bad.push(id + ' の中身が札より大きい');
      var last = null;
      Array.prototype.forEach.call(c.querySelectorAll('.fitn-in, .pc-name, .pc-big, .pc-rule, .pc-tag, .ho-role, .ho-cost, .pick-short, .ho-eff'), function (n) {
        var g = document.createRange();
        g.selectNodeContents(n);
        var r = g.getBoundingClientRect();
        if (r.width === 0) return; // 低い画面で省いた字
        if (r.left < q.left + 1 || r.right > q.right - 1 || r.bottom > q.bottom + 1) bad.push(id + ' の「' + n.textContent + '」が札の外');
        // 折れた文の後ろに続く札もあるので、行ごとの箱で比べる
        if (last && last.some(function (z) { return r.left < z.right - 1 && r.right > z.left + 1 && r.top < z.bottom - 6 && r.bottom > z.top + 6; })) bad.push(id + ' の「' + n.textContent + '」が前の字と重なる');
        last = Array.prototype.slice.call(g.getClientRects());
      });
    });
    return bad;
  }

  ui.registerSelfTest('plan：今年の空気と裏番組が view.air と同じで、企画の札の字と「空気に合う」「去年と同じ」が view.plan.themes と同じ', function (ctx) {
    var v = view();
    var bad = [];
    var box = ctx.root.querySelector('.pa');
    if (!box || box.getAttribute('data-air') !== v.air.key) return '空気の札がない・キーが違う';
    if (textAt(box, '.pa-name') !== v.air.label || textAt(box, '.pa-text') !== v.air.text) bad.push('空気の文');
    if (textAt(box, '.pa-ura strong') !== v.air.rival.label || textAt(box, '.pa-ura-text') !== v.air.rival.text) bad.push('裏番組の文');
    v.plan.themes.forEach(function (t) {
      var c = ctx.root.querySelector('[data-theme="' + t.id + '"]');
      if (!c) return bad.push(t.id + ' の札がない');
      if (textAt(c, '.pc-name') !== t.name || textAt(c, '.pc-big') !== t.big || textAt(c, '.pc-rule') !== t.text) bad.push(t.id + ' の字');
      var air = textAt(c, '[data-tag="air"]');
      var rep = textAt(c, '[data-tag="repeat"]');
      if (air !== (t.air ? '今年の空気に合う ' + signed(t.air) : null)) bad.push(t.id + ' の空気の札「' + air + '」');
      if (rep !== (t.repeat ? '去年と同じ ' + signed(t.repeat) + '（飽きられる）' : null)) bad.push(t.id + ' の去年の札「' + rep + '」');
    });
    v.plan.hosts.forEach(function (h) {
      var c = ctx.root.querySelector('[data-host="' + h.id + '"]');
      if (!c || textAt(c, '.ho-who') !== h.name || textAt(c, '.ho-cost') !== ui.fmt.money(h.cost) || textAt(c, '.ho-eff') !== h.text) bad.push(h.id + ' の字');
    });
    if (/テーマ/.test(ctx.root.textContent)) bad.push('「テーマ」の字が残っている');
    return bad.length ? bad.join('、') : { ok: true, detail: v.air.label + '・' + v.plan.themes.map(function (t) { return t.name; }).join('・') };
  }, { screen: 'plan' });

  ui.registerSelfTest('plan：企画と司会を押すと、その場で出演交渉の数・残りが替わる（札が動かない・フォーカスが残る）。戻すと元どおり', function (ctx) {
    var was = ui.app.state;
    var events = ui.app.events;
    var bad = [];
    var first = oddsProblem(ctx.root);
    if (first) return first;
    var seen = [];
    var press = function (sel) {
      var b = ctx.root.querySelector(sel);
      var top = Math.round(b.getBoundingClientRect().top);
      b.click();
      b = ctx.root.querySelector(sel);
      if (!b) return bad.push(sel + ' を押したら画面が替わった');
      if (b.getAttribute('aria-pressed') !== 'true') bad.push(sel + ' が選ばれない');
      if (Math.abs(Math.round(b.getBoundingClientRect().top) - top) > 1) bad.push(sel + ' が動いた');
      if (document.activeElement !== b) bad.push(sel + ' のフォーカスが外れた');
      var p = oddsProblem(ctx.root);
      if (p) bad.push(sel + '：' + p);
      if (textAt(ctx.root, '.pl-rest-num') !== ui.fmt.money(view().plan.leftAfter)) bad.push(sel + '：残りが違う');
      if (textAt(ctx.root, '.go-sub') !== view().plan.themes.filter(function (t) { return t.picked; })[0].note) bad.push(sel + '：主ボタンの文が違う');
      seen.push(textAt(ctx.root, '.pt-tiers'));
    };
    try {
      view().plan.themes.forEach(function (t) { press('[data-theme="' + t.id + '"]'); });
      view().plan.hosts.forEach(function (h) { if (h.canPick) press('[data-host="' + h.id + '"]'); });
    } finally {
      ui.app.state = was;
      ui.app.events = events;
      ui.show('plan');
    }
    return bad.length ? bad.slice(0, 4).join('、') : { ok: true, detail: seen.length + '回押した' };
  }, { screen: 'plan' });

  // 出ていない企画・司会の札も、いまの幅で字が切れない・重ならない（どの年に何が出ても崩れないように）
  ui.registerSelfTest('plan：全部の企画と司会の札が、いまの幅で切れない・重ならない', function (ctx) {
    var P = Dopa.config.plan;
    var bad = [];
    var put = function (sel, cards) {
      var at = ctx.root.querySelector(sel);
      var box = at.cloneNode(false);
      cards.forEach(function (c) { box.appendChild(c); });
      box.style.cssText = 'position:absolute;top:0;left:0;width:' + getComputedStyle(at).width;
      at.parentNode.appendChild(box);
      ui.fitNames(box);
      bad = bad.concat(cardProblems(box));
      box.remove();
    };
    put('.pl-themes', P.themes.map(function (t) {
      return ui.planThemeCard({ id: t.id, name: t.name, big: Dopa.plan.textOf(t, 'big'), text: Dopa.plan.textOf(t, 'text'), picked: true, air: P.bonus.air, repeat: P.bonus.repeat }, function () {});
    }));
    [true, false].forEach(function (can) {
      put('.pl-hosts', P.hosts.map(function (h) {
        return ui.planHostCard({ id: h.id, name: h.name, cost: h.cost, text: Dopa.plan.textOf(h, 'text'), picked: can, canPick: can }, can ? function () {} : null);
      }));
    });
    return bad.length ? bad.slice(0, 4).join('、') : { ok: true, detail: '企画 ' + P.themes.length + '・司会 ' + P.hosts.length };
  }, { screen: 'plan' });

  // 出うる年のうち、札の字がいちばん多い組み合わせ（空気 × 3つの企画 × 去年と同じ印 × 効き目の長い司会）でも、送らずに1画面に入る
  ui.registerSelfTest('plan：字がいちばん多い年でも、送らずに1画面に入る', function (ctx) {
    var P = Dopa.config.plan;
    var was = ui.app.state;
    var size = function (t) { return Dopa.plan.textOf(t, 'text').length; };
    var all = [];
    P.airs.forEach(function (a) {
      P.themes.forEach(function (x, i) {
        P.themes.slice(i + 1).forEach(function (y, j) {
          P.themes.slice(i + j + 2).forEach(function (z) {
            var ids = [x.id, y.id, z.id];
            var n = ids.filter(function (id) { return a.themes.indexOf(id) >= 0; }).length;
            if (P.offer.fits.indexOf(n) >= 0) all.push({ key: a.key, ids: ids, n: n * 8 + size(x) + size(y) + size(z) });
          });
        });
      });
    });
    all.sort(function (a, b) { return b.n - a.n; });
    var hosts = P.hosts.filter(function (h) { return !h.anchor; }).sort(function (a, b) { return Dopa.plan.textOf(b, 'text').length - Dopa.plan.textOf(a, 'text').length; });
    hosts = [P.hosts[0], hosts[0], P.hosts.filter(function (h) { return h.anchor; })[0]].map(function (h) { return h.id; });
    var bad = [];
    var most = '';
    try {
      all.slice(0, 6).forEach(function (c) {
        c.ids.forEach(function (last) {
          var s = Dopa.util.clone(was);
          s.air = { key: c.key, themes: c.ids, hosts: hosts };
          s.lastPlan = { theme: last, themes: c.ids, hosts: hosts };
          s.draft.theme = c.ids[0];
          s.draft.host = hosts[2];
          ui.app.state = s;
          ui.show('plan');
          var d = ctx.root.querySelector('.screen').className.replace(/^.* fit ?/, '');
          if (d > most) most = d;
          var p = ui.fitProblems(ctx.root).concat(cardProblems(ctx.root.querySelector('.pl-themes')), cardProblems(ctx.root.querySelector('.pl-hosts')));
          if (p.length) bad.push(c.key + ' ' + c.ids.join('・') + '：' + p[0]);
        });
      });
    } finally {
      ui.app.state = was;
      ui.show('plan');
    }
    return bad.length ? bad.length + '通りで入らない。' + bad.slice(0, 2).join('、') : { ok: true, detail: '詰め方 ' + (most || 'なし') };
  }, { screen: 'plan' });

  // 見本が、名前のとおりの状態を見せているか（値合わせで、見本が空振りにならないように）
  // 去年の企画の1行：1年目は出さない。2年目からは view.planHistory のいちばん新しい年の名前と視聴率。詰めた形では、入るときだけ出す（途中で切らない）
  ui.registerSelfTest('plan：去年の企画と視聴率が view.planHistory と同じ（1年目は出さない）', function (ctx) {
    var h = view().planHistory;
    var n = ctx.root.querySelector('[data-last-plan]');
    if (!h.length) return !n || '1年目なのに、去年の企画が出ている';
    var last = h[h.length - 1];
    if (last.year !== view().year - 1) return 'view.planHistory の終わりが去年でない';
    if (!n || n.textContent !== '去年　' + last.name + ' ' + ui.fmt.rating(last.avg)) return '去年の企画が「' + (n && n.textContent) + '」';
    var shown = n.getClientRects().length > 0;
    return { ok: true, detail: shown ? n.textContent : '低い画面なので省いた' };
  }, { screen: 'plan' });

  ui.registerSelfTest('plan：見本 picked・repeat・finale が、名前のとおりの状態', function (ctx) {
    var p = view().plan;
    var t = p.themes.filter(function (x) { return x.picked; })[0];
    var name = (ctx.params && ctx.params.preset) || '';
    var ok = {
      '': t.id === p.recommended.theme && p.themes.some(function (x) { return x.air > 0; }),
      picked: t.id !== p.recommended.theme && p.odds.tiers.some(function (x) { return x.changed; }),
      repeat: t.repeat < 0,
      finale: t.id === 'finale',
    }[name];
    return ok === false ? '選んでいる企画が ' + t.name : { ok: true, detail: (name || 'なし') + '：' + t.name };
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
