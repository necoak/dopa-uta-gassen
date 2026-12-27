// 画面 booking（出演交渉。T-737）と、歌手選びの共通部品（src/ui/pick.js）の自己テスト。検査用の1枚 dist/index.test.html にだけ入る。
// シートの確かめ（6U2・6U4）は selftest-singer.js、降りる会社の箱と2回押しは selftest-binds.js が見る。
// 数を決め打ちしない：札の理由・★・光る行・数・見込みは、どれも view と Dopa.engine.board の値と比べる。
// 操作を出す項目は、終わったら state と見せ方（スロットの途中・差）を元に戻す
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var ON = { screen: 'booking' };
  var FIT_W = 360; // この大きさ以上なら、行も送らずに全部見える（T-737 の完了条件6）
  var FIT_H = 640;
  var MIN_SCALE = 0.8; // 字の幅を詰めてよい下限
  var view = ui.T.view;
  var findBy = ui.T.findBy;
  var all = ui.T.all;
  var shown = ui.T.shown;
  var preset = ui.T.preset;
  var tapAt = ui.T.tapAt;
  var run = ui.bookingRun;

  function cardsOf(b) {
    return b.rows.reduce(function (a, r) { return a.concat(r.cards); }, []);
  }
  function node(root, id) {
    return root.querySelector('.pk-card[data-singer="' + id + '"]');
  }
  function plus(x) {
    return '+' + Math.round(x * 10) / 10;
  }
  function picking(ctx) {
    return ctx.root.getAttribute('data-stage') === 'pick' && !ui.singerInfo.openId();
  }
  var SKIP = { ok: true, detail: 'この見本では見ない' };
  // fn を走らせ、state・イベント・スロットの途中・差・シートを元に戻す
  function restoring(fn) {
    var putBack = ui.T.keepPlay();
    var frozen = run.frozen();
    var half = (run.state() || {}).running;
    var delta = run.delta();
    var sheet = ui.singerInfo.openId();
    try {
      return fn();
    } finally {
      putBack();
      run.freeze(half ? frozen : null);
      run.replay();
      run.delta(delta);
      ui.show('booking');
      if (sheet) ui.singerInfo.open(sheet);
    }
  }

  // 画面の並び・帯・視点（5月〜10月の4回に共通。10月は selftest-offer.js）。悪ければその文
  function topProblem(root, v, eye) {
    var kids = Array.prototype.map.call(root.querySelector('.screen.pk').children, function (n) { return n.className.split(' ')[0]; });
    if (kids.filter(function (k) { return k !== 'br'; }).join() !== 'pk-steps,pk-eye,pk-rows,actions') return '画面の中が ' + kids.join();
    var li = all(root, '.pk-steps li');
    if (li.length !== 4 || li.map(function (n) { return n.getAttribute('data-state') + n.textContent; }).join() !== v.steps.map(function (x) { return x.state + x.month + x.label; }).join()) return '帯が「' + li.map(function (n) { return n.textContent; }).join('｜') + '」';
    var got = ['.pk-lead', '.pk-title', '.pk-title em', '.pk-text'].map(function (q) { return ui.T.text(root.querySelector('.pk-eye'), q) || ''; });
    if (got.join('｜') !== [eye.lead, eye.title, eye.strong, eye.text].join('｜')) return '視点が「' + got.join('｜') + '」';
    var gens = all(root, '.pk-gens [data-gen]').map(function (n) { return n.getAttribute('data-gen') + n.classList.contains('no') + n.textContent; }).join();
    return gens === (eye.gens || []).map(function (g) { return g.key + (g.state !== 'ok') + g.label + (g.state === 'ok' ? '✓' : ''); }).join() ? null : '世代の升が「' + gens + '」';
  }
  ui.registerSelfTest('booking：上から 4つの帯・今回の視点・行・下の1行・主ボタンだけで、帯と視点が view と同じ。回と場面の目印がある', function (ctx) {
    var v = view();
    var b = v.booking;
    if (ctx.root.getAttribute('data-stage') !== b.stage || ctx.root.getAttribute('data-round') !== b.round) return '目印が違う';
    var top = topProblem(ctx.root, v, b.eye);
    if (top) return top;
    var eye = ctx.root.querySelector('.pk-eye');
    var fest = all(eye, '[data-fest]').map(function (n) { return n.querySelector('.sface').getAttribute('data-sid') + n.textContent; }).sort().join();
    if (fest !== (b.eye.fest || []).map(function (x) { return x.singerId + x.rank + '位' + x.crowd + '万人'; }).sort().join()) return '夏フェスの台が「' + fest + '」';
    var go = ctx.root.querySelector('.screen.booking [data-primary]');
    if (go.disabled !== !!ui.singerInfo.openId()) return '主ボタンの押せる／押せないが違う';
    if (b.stage === 'pick' && !b.breaks.length) {
      var on = cardsOf(b).filter(function (c) { return c.picked; });
      var want = !on.length ? '声をかけずに進む' : on.some(function (c) { return c.prob > 0; }) ? '声をかけて回す' : '声をかける';
      if (go.firstChild.textContent !== want) return '主ボタンが「' + go.textContent + '」';
    }
    return { ok: true, detail: b.eye.title };
  }, ON);

  // 札の行の字。画面の部品と別に組み立てて比べる
  var WANT = {
    fest: function (c) { return 'フェス' + c.fest.rank + '位 ' + c.fest.crowd + '万人'; },
    pact: function (c) { return '協賛' + (c.pact ? '外すと −' + c.pact.add + '億' : '—'); },
    genre: function (c, s) { return '曲' + findBy(Dopa.config.genres, 'key', s.genre).card; },
    gens: function (c) { return '世代' + (!c.gens ? '—' : c.gens.from === c.gens.to ? c.gens.to + '代' : c.gens.from + '〜' + c.gens.to + '代'); },
    cost: function (c) { return '値段' + c.cost.toFixed(1) + '億'; },
    rating: function (c) { return '予想' + (c.boost ? '話題で' : '') + c.rating.toFixed(1) + '%'; },
    hit: function (c) { return '当たり' + (c.prob ? Math.round(c.prob * 100) + '%で' + plus(c.value) : 'なし'); },
    reply: function (c) { return '返事' + (c.reply === 100 ? '必ず受ける' : (c.held ? '保留中 ' : '') + c.reply + '%' + (c.held ? '' : 'で受ける')); },
  };
  // 札 n が、歌手 s・view の札 c・項目 items と同じか。悪ければその文
  function cardProblem(n, s, c, items) {
    var x = s.name + ' の';
    var r = c.reason;
    if (n.getAttribute('data-singer') !== s.id || n.querySelector('.pk-nm').textContent !== s.name) return x + '名前が違う';
    var why = n.querySelector('.pk-why');
    if (why.textContent !== (r.star ? '★' : '') + r.text) return x + '理由が「' + why.textContent + '」';
    if (n.classList.contains('star') !== r.star) return x + '★の色が違う';
    if (!!n.querySelector('.pk-ok') !== c.picked || (n.tagName === 'BUTTON' && n.getAttribute('aria-pressed') !== String(c.picked))) return x + '選択が違う';
    var lines = all(n, '.pk-in');
    if (lines.map(function (y) { return y.getAttribute('data-item'); }).join() !== items.join()) return x + '項目が ' + lines.length;
    for (var m = 0; m < lines.length; m++) {
      var key = items[m];
      if (lines[m].textContent !== WANT[key](c, s)) return x + key + ' が「' + lines[m].textContent + '」（「' + WANT[key](c, s) + '」のはず）';
      var lit = r.lit.indexOf(key) >= 0;
      if (lit !== lines[m].classList.contains('hl') || lit === (getComputedStyle(lines[m]).backgroundColor === 'rgba(0, 0, 0, 0)')) return x + key + ' の光り方が reason.lit と違う';
    }
    if (n.querySelectorAll('.pk-in.hl').length > 2) return x + '光る項目が3つ以上'; // D-098 (1)
    var badge = n.querySelector('.pk-new');
    var mark = s.retiring ? 'retiring' : c.rookie ? 'rookie' : null; // D-101 (1)
    return (badge ? badge.getAttribute('data-item') : null) !== mark || (badge && badge.classList.contains('hl') !== r.lit.indexOf(mark) >= 0) ? x + '「初出場」「引退」の印が違う' : null;
  }
  ui.registerSelfTest('booking：行と札が view の並びで、名前・理由・items の全項目・選択が view と同じ。色が付くのは理由と reason.lit の行だけ（★は金色と「★」）', function (ctx) {
    var v = view();
    var b = v.booking;
    var items = b.items;
    var rows = all(ctx.root, '[data-row]');
    if (rows.map(function (n) { return n.getAttribute('data-row') + n.querySelectorAll('.pk-card').length; }).join() !== b.rows.map(function (r) { return r.key + r.cards.length; }).join()) return '行が view と違う';
    var stars = 0;
    for (var i = 0; i < b.rows.length; i++) {
      var r = b.rows[i];
      var miss = r.take - r.cards.filter(function (c) { return c.picked; }).length;
      var head = rows[i].querySelector('h3').textContent;
      if (head.indexOf(r.label) !== 0 || (head.indexOf('10月に探す') >= 0) !== miss > 0) return r.label + ' の見出しが「' + head + '」';
      for (var k = 0; k < r.cards.length; k++) {
        var c = r.cards[k];
        var s = findBy(v.singers, 'id', c.singerId);
        var n = rows[i].querySelectorAll('.pk-card')[k];
        var bad = cardProblem(n, s, c, items);
        if (bad) return bad;
        if (b.stage === 'pick' && n.tagName !== 'BUTTON') return s.name + ' の札が押せない';
        if (c.reason.star) stars++;
      }
    }
    return { ok: true, detail: '★ ' + stars + '枚・' + items.length + '項目' };
  }, ON);

  // 字の詰め方・切れ・重なり・収まり。悪ければその文
  function fitProblem(root, may) {
    var W = window.innerWidth;
    var H = window.innerHeight;
    var scr = root.querySelector('.screen.pk');
    var worst = 1;
    var bad = null;
    all(scr, '.fitn').forEach(function (n) {
      var a = n.getBoundingClientRect();
      var b = n.firstChild.getBoundingClientRect();
      if (!a.width) return;
      var k = b.width / n.firstChild.offsetWidth;
      worst = Math.min(worst, k);
      if (k < MIN_SCALE) bad = bad || '「' + n.textContent + '」を詰めすぎ（' + k.toFixed(2) + '倍）';
      if (b.right > a.right + 1 || b.left < a.left - 1) bad = bad || '「' + n.textContent + '」が切れる（' + Math.round(b.width) + ' / ' + Math.round(a.width) + '）';
    });
    if (bad) return { bad: bad };
    // 札の中：上から順に、重ならず、札の中に入っている
    var cards = all(scr, '.pk-card');
    for (var i = 0; i < cards.length; i++) {
      var q = cards[i].getBoundingClientRect();
      var y = q.top;
      var parts = all(cards[i], '.pk-hd, .pk-why, .pk-in');
      for (var m = 0; m < parts.length; m++) {
        var r = parts[m].getBoundingClientRect();
        if (r.top < y - 0.5 || r.bottom > q.bottom + 0.5 || r.left < q.left || r.right > q.right + 0.5) return { bad: '「' + parts[m].textContent + '」が札からはみ出すか、上と重なる' };
        y = r.bottom;
      }
      var slot = cards[i].querySelector('.pk-slot');
      if (slot && (slot.scrollHeight > slot.clientHeight + 1 || slot.getBoundingClientRect().top < cards[i].querySelector('.pk-nm').getBoundingClientRect().bottom - 1)) return { bad: '「' + slot.textContent + '」が札に入らないか、名前にかかる' };
    }
    var box = scr.querySelector('.pk-rows');
    var out = all(scr, '.pk-steps, .pk-eye, .pk-st, [data-primary]').filter(function (n) { var p = n.getBoundingClientRect(); return !p.height || p.top < 0 || p.bottom > H + 1 || p.left < 0 || p.right > W; })[0];
    if (out) return { bad: out.className + ' が画面の外' };
    // 選んだ印が、すぐ上の見出しの字に重ならない（字の下の余白 2px までは重なってよい）
    var over = all(scr, '.pk-row').filter(function (n) {
      var t = n.querySelector('h3 .fitn-in');
      return t && all(n, '.pk-ok').some(function (k) { var a = t.getBoundingClientRect(); var p = k.getBoundingClientRect(); return p.left < a.right && p.top < a.bottom - 2; });
    })[0];
    if (over) return { bad: '「' + over.querySelector('h3').textContent + '」に選んだ印が重なる' };
    if (box.scrollWidth > box.clientWidth + 1) return { bad: '行が横にはみ出す' };
    if (box.clientHeight < 100) return { bad: '行の箱が ' + box.clientHeight + 'px しかない' };
    if (!may && W >= FIT_W && H >= FIT_H && box.scrollHeight > box.clientHeight + 1) return { bad: '行の中身 ' + box.scrollHeight + 'px が箱 ' + box.clientHeight + 'px に入らない' };
    return { detail: 'いちばん詰めて ' + worst.toFixed(2) + '倍・行 ' + box.scrollHeight + '/' + box.clientHeight + 'px' };
  }
  ui.registerSelfTest('booking：札の字が切れず・重ならず、詰めるのは' + MIN_SCALE + '倍まで。帯・視点・下の1行・主ボタンはいつも見え、' + FIT_W + '×' + FIT_H + ' 以上では行も送らずに全部見える', function (ctx) {
    var r = fitProblem(ctx.root, view().booking.breaks.length > 0);
    return r.bad || { ok: true, detail: r.detail };
  }, ON);

  ui.T.pick = { top: topProblem, card: cardProblem, fit: fitProblem, reasons: reasonTexts, twice: twiceProblem };

  // 札に出うる理由の文（{…} は、いちばん長い形で埋める）：[{ star, text }]
  function reasonTexts() {
    var C = Dopa.config;
    var out = [];
    var add = function (star, t) { if (t) out.push({ star: star, text: t.replace(/\{(gens|gen)\}/g, function (m, k) { return k === 'gens' ? '10・70' : '10'; }).replace('{short}', '2010年代').replace('{mark}', '約束向き').replace('{base}', '流行り') }); };
    C.booking.reasons.forEach(function (r) { add(!!r.star, r.text); add(!!r.star, r.more); });
    C.plan.themes.forEach(function (t) { add(true, t.star.text); });
    C.booking.twins.forEach(function (t) { add(true, t.text); });
    return out;
  }

  // いちばん長い名前・どの企画と流行りの文・いちばん長い理由・いちばん長い数でも同じ
  ui.registerSelfTest('booking：いちばん長い名前・理由・数と、どの企画・流行りの視点の文でも、字が切れず・詰めすぎず、行が入る', function (ctx) {
    if (!picking(ctx) || view().booking.breaks.length) return SKIP;
    var C = Dopa.config;
    var names = ui.longestNames();
    var reasons = reasonTexts();
    var eyes = C.plan.themes.map(function (t) { return Object.assign({ lead: '今年の企画は「' + t.name + '」', title: t.name, strong: t.name, text: Dopa.plan.textOf(t, 'text') }, { title: (t.star.eye || { title: t.name }).title, strong: (t.star.eye || { strong: t.name }).strong }); })
      .concat(C.season.trend.kinds.map(function (t) { return { title: t.title, strong: t.title, text: t.text }; }));
    return restoring(function () {
      var worst = '';
      for (var i = 0; i < Math.max(eyes.length, Math.ceil(reasons.length / 3)); i++) {
        var r = ui.withView(function (v) {
          var eye = eyes[i % eyes.length];
          Object.assign(v.booking.eye, eye, v.booking.eye.fest ? { title: v.booking.eye.title, strong: v.booking.eye.strong, text: 'あさなぎ化粧品の推しを外すと、協賛が6億円減る' } : {});
          v.singers.forEach(function (s, k) { s.name = k % 2 ? names.made : names.roster[k % names.roster.length]; });
          cardsOf(v.booking).forEach(function (c, k) {
            var y = reasons[(i * 3 + k) % reasons.length];
            c.reason = { key: 'x', text: y.text, star: y.star, lit: v.booking.items.slice() };
            c.rookie = true;
            c.gens = { from: '10', to: '70' };
            c.prob = 0.95;
            c.value = 32;
            c.cost = 1.2;
          });
        }, function () {
          ui.show('booking');
          return fitProblem(ctx.root);
        });
        if (r.bad) return i + '：' + r.bad;
        worst = r.detail;
      }
      return { ok: true, detail: reasons.length + '個の理由・' + eyes.length + '個の視点。' + worst };
    });
  }, ON);

  ui.registerSelfTest('booking：札を押すと入れ替わり、見込みの差（board の整数どうしの差）が出て、どこも動かない。もう一度押すと「くわしく」で、そこから枠を空けられる', function (ctx) {
    if (!picking(ctx)) return SKIP;
    return restoring(function () {
      // 札の中も含めた全部の場所と大きさ（会社が降りる箱が出たときは、箱が入る分だけ行の箱が縮む）
      var at = function () { return all(ctx.root, '.pk-steps, .pk-eye, .pk-eye *, [data-row], .pk-card, .pk-why, .pk-in, .pk-st, [data-primary]').map(function (n) { var r = n.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(function (x) { return x.toFixed(1); }).join('/'); }).join(); };
      var box = function () { return ctx.root.querySelector('.pk-rows'); };
      var foot = function () { return ctx.root.querySelector('.pk-st').textContent; };
      var first = at();
      var turns = 0;
      var list = cardsOf(view().booking);
      for (var i = 0; i < list.length; i++) {
        var id = list[i].singerId;
        if (findBy(cardsOf(view().booking), 'singerId', id).picked) continue;
        var before = run.chance();
        var want = Dopa.engine.apply(ui.app.state, ui.findAction('toggleCandidate', 'singerId', id)).state;
        box().scrollTop = 30;
        var top = box().scrollTop;
        node(ctx.root, id).focus({ preventScroll: true });
        node(ctx.root, id).click();
        if (JSON.stringify(ui.app.state) !== JSON.stringify(want)) return '押した結果が toggleCandidate と違う';
        if (node(ctx.root, id).getAttribute('aria-pressed') !== 'true') return '押しても選ばれない';
        if (box().scrollTop !== Math.min(top, box().scrollHeight - box().clientHeight)) return '送り位置が ' + top + ' → ' + box().scrollTop;
        if (document.activeElement !== node(ctx.root, id)) return 'フォーカスが移った';
        box().scrollTop = 0;
        if (at() !== first) return id + ' を押すと、どこかが動いた';
        var now = run.chance();
        var d = now - before;
        var text = '目標に届く見込み ' + now + '%' + (d ? (d > 0 ? '+' : '−') + Math.abs(d) : '') + '残り ' + ui.fmt.money(view().booking.leftAfterBreaks);
        if (foot() !== text) return '下の1行が「' + foot() + '」（「' + text + '」のはず）';
        turns++;
      }
      if (run.chance() !== Dopa.engine.board(ui.app.state).chance) return '見込みが board と違う';
      var on = cardsOf(view().booking).filter(function (c) { return c.picked; })[0].singerId;
      var state = ui.app.state;
      node(ctx.root, on).click();
      if (ui.singerInfo.openId() !== on || ui.app.state !== state) return 'もう一度押しても「くわしく」が開かない';
      ctx.root.querySelector('.sg-sheet [data-empty]').click();
      if (ui.singerInfo.openId() || findBy(cardsOf(view().booking), 'singerId', on).picked) return '枠が空かない';
      box().scrollTop = 0;
      if (at() !== first) return '枠を空けると、どこかが動いた';
      return { ok: true, detail: turns + '枚を入れ替え・1枠を空けた' };
    });
  }, ON);

  // D-101 (1)：どちらでもある人・片方だけの人の印（5月〜10月の札は、どれも ui.pick.card）
  ui.registerSelfTest('booking：札の隅の印は1つで、今年で引退する人は初出場でも「引」', function () {
    var v = view();
    var c = cardsOf(v.booking)[0];
    var s = findBy(v.singers, 'id', c.singerId);
    var got = [[true, true], [true, false], [false, true], [false, false]].map(function (x) {
      s.retiring = x[0];
      c.rookie = x[1];
      return all(ui.pick.card(v, c, v.booking.items, {}), '.pk-new').map(function (n) { return n.textContent; }).join('＋');
    }).join('・');
    return got === '引退・引退・初出場・' ? { ok: true, detail: got } : '印が「' + got + '」';
  }, ON);

  // D-101 (3)：id の札を選んだ直後の二度押しでは「くわしく」を開かない（指とマウス。キーボードは妨げない）。悪ければその文。5月〜10月で同じ
  function twiceProblem(root, id) {
    var guard = ui.notice.tapGuardMs;
    var card = function () { return root.querySelector('.pk-card[data-singer="' + id + '"]'); };
    tapAt(card(), performance.now(), 0);
    if (card().getAttribute('aria-pressed') !== 'true') return '押しても選ばれない';
    var state = JSON.stringify(ui.app.state);
    var at = ui.pick.choseAt();
    [1, guard - 1].forEach(function (ms) { tapAt(card(), at, ms); });
    if (ui.singerInfo.openId()) return '選んだ直後の二度押しで「くわしく」が開いた';
    if (card().getAttribute('aria-pressed') !== 'true' || JSON.stringify(ui.app.state) !== state) return '二度押しで選びが変わった';
    card().click(); // キーボード（detail が 0）
    if (ui.singerInfo.openId() !== id) return 'キーボードでも開かない';
    ui.singerInfo.close();
    tapAt(card(), at, guard);
    return ui.singerInfo.openId() === id ? null : '守りが明けても開かない';
  }
  ui.registerSelfTest('booking：札を選んだ直後（' + ui.notice.tapGuardMs + 'ms まで）の二度押しでは「くわしく」が開かず、守りが明ければ・キーボードなら開く', function (ctx) {
    var other = picking(ctx) && cardsOf(view().booking).filter(function (c) { return !c.picked; })[0];
    if (!other) return SKIP;
    return restoring(function () { return twiceProblem(ctx.root, other.singerId) || { ok: true, detail: other.singerId }; });
  }, ON);

  ui.registerSelfTest('booking：約束を守れなくなる選び方・残りが0を割る選び方では、主ボタンの中に知らせが出て、切れずに見える', function (ctx) {
    if (ctx.root.getAttribute('data-stage') !== 'pick') return SKIP;
    var look = function () {
      var b = view().booking;
      var warn = ctx.root.querySelector('.pk-foot [data-warn]');
      var bad = b.demands.filter(function (d) { return !d.ok; });
      if (!!warn !== (bad.length > 0 || b.leftAfterBreaks < 0)) return '知らせの出方が違う';
      if (!warn) return null;
      if (warn.textContent.indexOf('約束') >= 0 !== bad.length > 0 || warn.textContent.indexOf('ケチ進行') >= 0 !== b.leftAfterBreaks < 0) return '知らせが「' + warn.textContent + '」';
      var r = warn.getBoundingClientRect();
      var q = warn.parentNode.getBoundingClientRect();
      return !shown(warn) || r.left < q.left || r.right > q.right || r.bottom > q.bottom ? '知らせがボタンからはみ出す' : null;
    };
    var now = look();
    if (now || !picking(ctx)) return now || SKIP;
    var worst = restoring(function () {
      // 字がいちばん多い形：2社に足りなくなる・どの会社の要求でも・残りも0を割る
      return Dopa.config.sponsor.options.filter(function (o) { return o.binds.some(function (b) { return b.key === 'castCount'; }); }).map(function (o) {
        return ui.withView(function (v) {
          v.booking.demands = [{ sponsorId: o.id, ok: false }];
          v.booking.leftAfterBreaks = -1.5;
        }, function () {
          ui.show('booking');
          var w = ctx.root.querySelector('.pk-foot [data-warn]').getBoundingClientRect();
          var q = ctx.root.querySelector('[data-primary]').getBoundingClientRect();
          return w.left < q.left + 2 || w.right > q.right - 2 || w.bottom > q.bottom ? o.name + ' の知らせがボタンからはみ出す' : null;
        });
      }).filter(Boolean)[0];
    });
    return worst || { ok: true, detail: view().booking.demands.length + '社の約束' };
  }, ON);

  // ---- スロット ----
  // 見せている組までの結果が spins と同じで、まだの組の結果・当たりの数・見込みを出していないこと。悪ければその文
  function spinProblem(root) {
    var v = view();
    var st = run.state();
    var spins = v.booking.spins;
    var bn = v.booking.bonus;
    var count = bn ? bn.now - spins.filter(function (x) { return x.hit; }).length : 0;
    for (var i = 0; i < spins.length; i++) {
      var x = spins[i];
      var slot = node(root, x.singerId).querySelector('.pk-slot');
      var no = (i + 1) + '組目';
      if (i > st.i && slot) return no + 'が、回る前から出ている';
      if (i > st.i) continue;
      if (!slot) return no + 'が出ていない';
      var state = slot.getAttribute('data-state');
      if (i === st.i) {
        if (slot.getAttribute('data-result') || (state === 'reach' ? slot.lastChild.textContent !== 'リーチ！' : slot.lastChild.textContent !== '当たれば ' + plus(x.value))) return no + 'の結果が、止まる前に見える（' + slot.textContent + '）';
        continue;
      }
      if (all(slot, '.reel').map(function (r) { return r.textContent; }).join() !== x.reels.map(run.glyph).join()) return no + 'の止まった目が spins と違う';
      var got = false;
      if (x.hit) got = ++count === (bn && bn.need);
      var text = x.hit ? '当たり！本番で ' + plus(x.value) + (got ? '番組全体も ' + plus(bn.value) : '') : 'はずれ出演は決定';
      if (slot.getAttribute('data-result') !== (x.hit ? 'hit' : 'miss') || slot.textContent.replace(x.reels.map(run.glyph).join(''), '').replace('大当', '当') !== text) return no + 'の結果が「' + slot.textContent + '」（「' + text + '」のはず）';
    }
    var rest = cardsOf(v.booking).filter(function (c) { return c.picked && !c.prob; });
    if (all(root, '.pk-slot[data-state="rest"]').length !== rest.length) return '回さない組の「出演決定」が違う';
    var foot = root.querySelector('.pk-st [data-chance]').getAttribute('data-chance');
    var want = st.running ? st.before : run.chance();
    if (foot !== (want === null ? '' : String(want))) return '見込みが ' + foot + '（' + (st.running ? '回す前' : 'すんだあと') + 'は ' + want + '）';
    var d = root.querySelector('.pk-st [data-delta]');
    var diff = st.running || want === null || st.before === null ? 0 : want - st.before;
    if ((d ? Number(d.getAttribute('data-delta')) : 0) !== diff) return '見込みの差が違う';
    if (st.running === root.querySelector('.screen').hasAttribute('data-notice')) return '待ちの始まりが、回し終わりと合わない';
    return null;
  }
  ui.registerSelfTest('booking：スロットが選んだ札の上で回り、止まった目・当たり・見込みが view と同じで、まだの組の結果・当たりの数・見込みを先に見せない', function (ctx) {
    if (ctx.root.getAttribute('data-stage') !== 'spun') return SKIP;
    return spinProblem(ctx.root) || { ok: true, detail: '見せた組 ' + run.state().i + '/' + run.state().count };
  }, ON);

  // 時刻を使わずに、1組ずつ止めた形（freeze）で確かめる
  ui.registerSelfTest('booking：回っているあいだに押すと残りが全部出る（エンジンに何も出さない）。すぐの二度押しでは飛ばさず、結果が出た直後のタップでは先へ進まない', function (ctx) {
    if (ui.singerInfo.openId()) return SKIP;
    return restoring(function () {
      if (picking(ctx)) {
        if (!cardsOf(view().booking).some(function (c) { return c.picked && c.prob > 0; })) return { ok: true, detail: '回す組がない' };
        ui.app.state = Dopa.engine.apply(ui.app.state, ui.findAction('proceed')).state;
      }
      var state = ui.app.state;
      var n = view().booking.spins.length;
      for (var k = 0; k < n; k++) {
        run.freeze(k);
        run.replay();
        ui.show('booking');
        var r = fitProblem(ctx.root);
        var bad = spinProblem(ctx.root) || r.bad;
        if (bad) return (k + 1) + '組目で止めた形：' + bad;
      }
      var prim = function () { return ctx.root.querySelector('[data-primary]'); };
      tapAt(prim(), run.startedAt(), ui.notice.tapGuardMs - 1);
      if (!run.state().running) return '回し始めてすぐの二度押しで飛ばした';
      tapAt(node(ctx.root, view().booking.spins[0].singerId), run.startedAt(), ui.notice.tapGuardMs);
      if (run.state().running) return '札を押しても結果が全部出ない';
      if (ui.app.state !== state || ui.app.screen !== 'booking') return '結果を出すだけなのに、エンジンに操作を出した';
      bad = spinProblem(ctx.root) || fitProblem(ctx.root).bad;
      if (bad) return '全部出した形：' + bad;
      if (!shown(ctx.root.querySelector('.pk-foot [data-notice-hint]'))) return '自分で進むことの1行がない';
      tapAt(prim(), ui.notice.shownAt(), ui.notice.tapGuardMs - 1);
      if (ui.app.state !== state) return '結果が出てすぐのタップで先へ進んだ';
      tapAt(prim(), ui.notice.shownAt(), ui.notice.tapGuardMs);
      if (ui.app.state.phase === 'booking') return '守りのあとのタップで先へ進まない';
      return { ok: true, detail: n + '組' };
    });
  }, ON);

  // 見本が、見せる約束のもの（docs/backlog.md の T-737 の表）を見せているか
  var SHOWS = {
    swap: function (b, root, on) { return b.round === 'booking' && on.some(function (c) { return !c.reason.star; }) && !!root.querySelector('[data-delta]'); },
    free: function (b, root, on, theme) { return b.round === 'booking' && !theme.who && allStar(b); },
    finale: function (b, root, on, theme) { return theme.id === 'finale' && b.rows.every(function (r) { return r.cards.some(function (c) { return c.prob > 0 && c.reason.star; }) === (r.key === 'ootori'); }); },
    'finale-spin': function (b, root) { return b.spins.length === 1 && !!root.querySelector('[data-row="ootori"] [data-state="reach"]'); },
    'finale-hit': function (b, root) { return b.spins.length === 1 && !!root.querySelector('[data-row="ootori"] [data-result="hit"]'); },
    spinning: function (b, root) { return b.round === 'booking' && run.state().running && !!root.querySelector('[data-state="reach"]') && !!root.querySelector('[data-result="hit"]'); },
    spun: function (b, root) { return b.round === 'booking' && !run.state().running && !!root.querySelector('[data-result="hit"]') && !!root.querySelector('[data-result="miss"]'); },
    summer: function (b) { return b.round === 'summer' && b.items.indexOf('pact') >= 0 && cardsOf(b).some(function (c) { return c.fest.rank === 1 && c.reason.star; }) && cardsOf(b).some(function (c) { return !!c.pact && c.reason.star; }); },
    open: function (b) { return b.round === 'summer' && b.items.indexOf('pact') < 0; },
    trend: function (b) { return b.round === 'trend' && cardsOf(b).some(function (c) { return c.reason.star; }); },
    'all-hit': function (b, root) { return b.round === 'trend' && b.bonus.got && root.querySelector('.pk-slot').textContent.indexOf('番組全体も') >= 0; },
    promise: function (b, root) { return cardsOf(b).some(function (c) { return c.needed && !c.picked; }) && !!root.querySelector('[data-warn]'); },
    breaks: function (b, root) { return b.round === 'summer' && b.breaks.length > 0 && !!root.querySelector('.br'); },
    tight: function (b) { return b.leftAfterBreaks < 0; },
    info: function () { return !!ui.singerInfo.openId(); },
  };
  function allStar(b) {
    return b.rows.every(function (r) { return r.cards.some(function (c) { return c.picked && c.reason.star; }); });
  }
  ui.registerSelfTest('booking：見本が、見せる約束のものを見せている', function (ctx) {
    var name = preset(ctx);
    if (!name) return { ok: true, detail: '見本でない' };
    var v = view();
    var on = cardsOf(v.booking).filter(function (c) { return c.picked; });
    return SHOWS[name](v.booking, ctx.root, on, findBy(Dopa.config.plan.themes, 'id', v.policy.theme.id)) ? { ok: true, detail: name } : '見本 ' + name + ' が見せるはずのものがない';
  }, ON);
})();
