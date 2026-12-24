// 縛りを破る操作の前と後（T-714。企画書15.6・16.7）の自己テスト。検査用の1枚 dist/index.test.html にだけ入る。
// 声がけ会議・発表・曲順の確定と、打診での声がけの取り消し：押す前の箱（ui.breakBox）・2回押し・撤退の知らせが view とイベントのとおりか。
// 年の進行の見本 year:broken は selftest-year.js（年の途中の知らせと同じ項目）が見る
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }
  function stateText() {
    return JSON.stringify(ui.app.state);
  }
  function preset(ctx) {
    return ctx.params && ctx.params.preset;
  }
  // 時刻 at から ms あとに指で押したことにする（時刻を待たない。FX6）
  function tapAt(node, at, ms) {
    var e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
    Object.defineProperty(e, 'timeStamp', { value: at + ms });
    node.dispatchEvent(e);
  }
  function shown(node) {
    var r = node ? node.getBoundingClientRect() : null;
    return !!r && r.width > 0 && r.height > 0;
  }
  function hits(a, b) {
    return a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
  }
  // 箱 box の字と額が breaks・left（view の値）のとおりか。悪ければその文
  function boxProblem(box, breaks, left) {
    if (!breaks.length) return box ? '破らないのに箱が出ている' : null;
    if (!shown(box)) return '箱が見えない（' + breaks.length + '社が降りる）';
    var amount = breaks.reduce(function (a, x) { return a + x.amount; }, 0);
    var want = 'このままだと' + breaks.map(function (x) { return x.name; }).join('と') + 'が撤退し、予算が' + ui.fmt.money(amount) + '減ります（残り ' + ui.fmt.money(left) + (left < 0 ? '→ケチ進行' : '') + '）';
    var head = box.querySelector('.br-head').textContent;
    if (head !== want) return '箱の文が「' + head + '」（「' + want + '」のはず）';
    var lines = box.querySelectorAll('.br-line');
    if (lines.length !== breaks.length) return '約束の行が ' + lines.length + '（' + breaks.length + '社）';
    for (var i = 0; i < breaks.length; i++) {
      if (lines[i].getAttribute('data-bind') !== breaks[i].bindKey || lines[i].querySelector('.bd-text').textContent.indexOf(breaks[i].text) !== 0) return breaks[i].name + ' の約束の行が「' + lines[i].textContent + '」（view は「' + breaks[i].text + '」）';
    }
    var r = box.getBoundingClientRect();
    if (r.top < 0 || r.left < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight) return '箱が画面からはみ出す';
    var in2 = box.querySelectorAll('*');
    for (var k = 0; k < in2.length; k++) if (in2[k].getBoundingClientRect().right > r.right + 1) return '「' + in2[k].textContent + '」が箱からはみ出す';
    return null;
  }

  // 確定の3つの画面。box：箱の場所、clear：箱が重なってはいけないもの
  [
    { screen: 'booking', at: '.screen.booking', clear: '.sc, .bk-foot, .bk-head', label: '声をかけ' },
    { screen: 'announce', at: '.screen.announce', clear: '.an-stat, .an-hint' },
    { screen: 'order', at: '.screen.order', clear: '.od-row, .od-deal, [data-restore]' },
  ].forEach(function (z) {
    var now = function () { return view()[z.screen]; };
    ui.registerSelfTest(z.screen + '：降りる社の箱が、view の breaks があるときだけ出て、文・額・残り・約束が view と同じ。ほかの字とボタンに重ならない', function (ctx) {
      var root = ctx.root.querySelector(z.at);
      var x = now();
      if (preset(ctx) === 'breaks' && !x.breaks.length) return '見本 breaks なのに降りる社がない';
      var box = root.querySelector('.br');
      var bad = boxProblem(box, x.breaks, x.leftAfterBreaks);
      if (bad || !box) return bad || { ok: true, detail: '破る縛りなし' };
      if (root.querySelectorAll('.br').length !== 1 || box.closest('.scroll')) return '箱が1つでないか、一覧を送ると隠れる所にある';
      var r = box.getBoundingClientRect();
      var all = Array.prototype.filter.call(root.querySelectorAll(z.clear + ', [data-primary]'), function (n) {
        var s = n.closest('.scroll');
        return shown(n) && (!s || n.getBoundingClientRect().top < s.getBoundingClientRect().bottom - 1);
      });
      for (var i = 0; i < all.length; i++) {
        var q = all[i].getBoundingClientRect();
        var s = all[i].closest('.scroll');
        if (hits(r, { left: q.left, right: q.right, top: q.top, bottom: s ? Math.min(q.bottom, s.getBoundingClientRect().bottom) : q.bottom })) return '箱が「' + all[i].innerText.replace(/\s+/g, ' ').slice(0, 16) + '」に重なる';
      }
      return { ok: true, detail: x.breaks.length + '社・残り ' + ui.fmt.money(x.leftAfterBreaks) };
    }, { screen: z.screen });

    ui.registerSelfTest(z.screen + '：破る縛りがあるときだけ確定が2回押し（1回目・すぐの二度押し・ほかを押したときは進まない）。2回目で見込みどおりの残りになり、降りた社を次の年の進行で知らせる', function (ctx) {
      var x = now();
      var prim = function () { return ctx.root.querySelector(z.at + ' [data-primary]'); };
      if (ui.singerInfo.openId()) return { ok: true, detail: 'シートを開いている（見ない）' };
      if (prim().hasAttribute('data-confirm') !== (x.breaks.length > 0 || !!(x.adjust && x.adjust.length))) return '2回押しの印が ' + prim().hasAttribute('data-confirm') + '（降りる社 ' + x.breaks.length + '）';
      if (z.screen === 'booking' && view().booking.stage === 'spun') return { ok: true, detail: 'スロットの面（2回押しは回す前）' };
      var state = ui.app.state;
      var events = ui.app.events;
      var asked = z.screen === 'order' && ui.orderAsk.on();
      var before = stateText();
      // T-718：出演交渉は、確定（1回目の proceed）のあとスロットの結果を見せてから先へ進む。お金と縛りが動くのは先へ進んだとき
      var spun = function () { return z.screen === 'booking' && ui.app.state.phase === 'booking' && view().booking.stage === 'spun'; };
      var ask = z.screen === 'order' ? ui.orderAsk : ui.breakAsk;
      try {
        ui.show(z.screen);
        if (!x.breaks.length) {
          if (z.screen === 'order') return { ok: true, detail: '破る縛りなし（調整の確かめは別の項目）' };
          prim().click();
          return ui.app.state.phase === z.screen && !spun() ? '破る縛りがないのに1タップで進まない' : { ok: true, detail: '破る縛りなしは1タップ' };
        }
        var top = ctx.root.querySelector('.br').getBoundingClientRect().top;
        prim().click();
        if (stateText() !== before || ui.app.screen !== z.screen) return '1回目で進んだ';
        if (!ask.on() || prim().getAttribute('aria-pressed') !== 'true' || prim().innerText.indexOf('もう一度押す') !== 0) return '1回目で確かめにならない';
        if (ctx.root.querySelector('.br').getBoundingClientRect().top !== top) return '1回目で箱が動いた';
        tapAt(prim(), ask.at(), ui.notice.tapGuardMs - 1);
        if (stateText() !== before) return 'すぐの二度押しで決まった';
        ctx.root.querySelector('.br').click();
        if (ask.on() || prim().innerText.indexOf(z.label || '決めて先へ') !== 0) return 'ほかを押してもやめない';
        prim().click();
        tapAt(prim(), ask.at(), ui.notice.tapGuardMs);
        if (spun()) prim().click();
        if (ui.app.state.phase === z.screen) return '2回目で決まらない（3回押しになっている）';
        var got = ui.app.events.filter(function (e) { return e.type === 'sponsorBroken'; });
        if (got.map(function (e) { return e.sponsorId + e.amount; }).join() !== x.breaks.map(function (e) { return e.sponsorId + e.amount; }).join()) return 'イベント sponsorBroken が見込みと違う';
        if (view().budget.left !== x.leftAfterBreaks) return '決めたあとの残りが ' + view().budget.left + '（見込みは ' + x.leftAfterBreaks + '）';
        if ((ui.app.state.phase === 'cut') !== x.leftAfterBreaks < 0) return '残り ' + x.leftAfterBreaks + ' のあとの phase が ' + ui.app.state.phase;
        // ケチ進行が間に入っても、次に年の進行へ入ったときに1回だけ知らせる
        if (ui.app.state.phase === 'cut' && ctx.root.querySelector('.y-mid')) return 'ケチ進行の画面に年の進行の知らせがある';
        if (!ui.drive(function (v, s) { return s.phase === 'year'; })) return '年の進行に戻らない';
        ui.show('year');
        var names = Array.prototype.map.call(ctx.root.querySelectorAll('.y-mid [data-mid-kind="broken"]'), function (n) { return n.getAttribute('data-mid-sponsor'); });
        if (names.join() !== x.breaks.map(function (e) { return e.sponsorId; }).join()) return '年の進行の撤退の知らせが「' + names.join() + '」';
        if (ui.brokenNews.take(view().year).length) return '知らせたのに、まだ覚えている';
        var alerts = Array.prototype.filter.call(ctx.root.querySelectorAll('.feed [data-alert]'), function (n) { return x.breaks.some(function (b) { return n.textContent.indexOf(b.name) >= 0 && n.textContent.indexOf(ui.fmt.delta(-b.amount)) >= 0; }); });
        if (alerts.length !== x.breaks.length) return '履歴の目立つ行が ' + alerts.length + '（' + x.breaks.length + '社）';
        return { ok: true, detail: '2回押し・' + names.length + '社の知らせ・残り ' + ui.fmt.money(x.leftAfterBreaks) };
      } finally {
        ui.app.state = state;
        ui.app.events = events;
        if (asked) ui.orderAsk.open();
        else ui.show(z.screen);
      }
    }, { screen: z.screen });
  });

  // 曲順の行の「指名」（T-714 の差し戻し）：policy.binds のうち、その枠にいることまで約束した指名の歌手の行にだけ札があり、切れずに見える。
  // 約束の枠が字で分かる（枠どおりなら位置の札が緑の枠の名前、動いていれば「約束」の札）。悪ければその文
  function nomineeProblem(root, v) {
    var want = v.policy.binds.filter(function (b) { return b.key === 'nominate' && b.screens.indexOf('order') >= 0 && b.slot && !b.off; });
    var chips = root.querySelectorAll('.od-row .sg-nominee');
    if (chips.length !== want.length) return '「指名」の札が ' + chips.length + '個（枠を求められた指名は ' + want.length + '）';
    for (var i = 0; i < want.length; i++) {
      var b = want[i];
      var row = root.querySelector('.od-row[data-singer="' + b.singerId + '"]');
      if (!row) return b.singerId + ' が曲順にいないのに、約束が残っている';
      var chip = row.querySelector('.sg-nominee');
      if (!chip || chip.getAttribute('data-nominee') !== b.sponsorId || chip.innerText.indexOf('指名') !== 0) return b.singerId + ' の行に「指名」がない';
      var short = Dopa.config.booking.slots.filter(function (s) { return s.key === b.slot; })[0].short;
      var to = chip.querySelector('.od-nom-to');
      if (shown(to) && to.innerText !== '→' + short) return b.singerId + ' の枠の字が「' + to.innerText + '」（' + short + '）';
      var at = row.querySelector('[data-booked="' + b.slot + '"]');
      if (!shown(at) || at.innerText.indexOf(short) < 0) return b.singerId + ' の約束の枠「' + short + '」が見えない';
      var keys = row.querySelectorAll('.stag > .sg-nominee, .stag > .sg-booked, .stag > .sg-fate, .stag > .sg-surged, .stag > .fit-chip');
      var line = row.querySelector('.stag').getBoundingClientRect();
      for (var k = 0; k < keys.length; k++) {
        var r = keys[k].getBoundingClientRect();
        if (r.width < 1 || r.top < line.top - 1 || r.bottom > line.bottom + 1 || r.right > line.right + 1) return b.singerId + ' の「' + keys[k].innerText + '」が見えない（札 ' + keys.length + '個）';
      }
      // 省いた札（次の行に折れたもの）の端が、行の下からのぞかない
      var all = row.querySelector('.stag').children;
      for (var m = 0; m < all.length; m++) {
        var q = all[m].getBoundingClientRect();
        if (q.width >= 1 && q.top < line.bottom - 0.5 && q.bottom > line.bottom + 1) return b.singerId + ' の「' + all[m].innerText + '」の端だけがのぞく（札 ' + keys.length + '個）';
      }
    }
    var list = root.querySelector('.od-list');
    if (list.scrollHeight > list.clientHeight + 1) return '一覧を送らないと全部見えない（' + list.scrollHeight + ' / ' + list.clientHeight + '）';
    return null;
  }
  ui.registerSelfTest('order：枠を求められた指名の歌手の行に、動かす前も後も「指名」と約束の枠が切れずに見える（枠が自由・問われない指名には出さない）', function (ctx) {
    var bad = nomineeProblem(ctx.root, view());
    if (bad || preset(ctx)) return bad || { ok: true, detail: '札 ' + ctx.root.querySelectorAll('.od-row .sg-nominee').length };
    var app = ui.app;
    var keep = { state: app.state, events: app.events, seed: app.seed, live: app.live, record: app.record };
    var asked = ui.orderAsk.on();
    var forms = 0;
    var free = 0;
    var draw = function (state) {
      app.state = state;
      app.events = [];
      ui.show('order');
    };
    try {
      for (var seed = 1; seed <= 4 && !bad; seed++) {
        ui.newGame(seed);
        if (!ui.drive(ui.at('order', 1), ui.signWith(function (o) { return !!o.nominee; }))) return 'seed ' + seed + ' が曲順に着かない';
        var state = app.state;
        draw(state);
        bad = nomineeProblem(ctx.root, view());
        free += view().policy.binds.filter(function (b) { return b.key === 'nominate' && !b.slot; }).length;
        var held = view().policy.binds.filter(function (b) { return b.key === 'nominate' && b.slot && !b.off; });
        var ids = view().order.slots.map(function (x) { return x.singerId; });
        held.forEach(function (b) {
          var at = ids.indexOf(b.singerId);
          for (var i = 0; i < ids.length && !bad; i++) {
            if (i === at) continue;
            draw(state);
            ui.run(ui.findActionWith('swap', { a: Math.min(i, at), b: Math.max(i, at) }));
            forms++;
            bad = nomineeProblem(ctx.root, view());
          }
        });
        if (bad) bad = 'seed ' + seed + '：' + bad;
      }
    } finally {
      Object.keys(keep).forEach(function (k) { app[k] = keep[k]; });
      if (asked) ui.orderAsk.open();
      else ui.show('order');
    }
    if (!bad && (!forms || !free)) return '見たい年がない（動かした形 ' + forms + '・枠が自由な指名 ' + free + '）';
    return bad || { ok: true, detail: '動かした形 ' + forms + '通り・枠が自由な指名 ' + free };
  }, { screen: 'order' });

  // 打診での声がけの取り消し：1回目を押すと、違約金の確かめといっしょに箱が出る（高い画面は一覧の下の端、低い画面はシートの中）
  ui.registerSelfTest('offer：指名の歌手の取り消しの確かめにだけ、降りる社の箱が view のとおり出て、取り消すとその場で撤退の知らせが出る', function (ctx) {
    if (!ctx.root.querySelector('.offer[data-mode="list"]')) return { ok: true, detail: '一覧でない' };
    var state = ui.app.state;
    var events = ui.app.events;
    var asked = ui.releaseAsk.id();
    var sheet = ui.singerInfo.openId();
    var low = ui.listTagNarrow();
    var rows = view().offer.rows.filter(function (r) { return !!r.release; });
    var out = 0;
    if (preset(ctx) === 'breaks' && !(asked && rows.some(function (r) { return r.singerId === asked && r.release.breaks.length; }))) return '見本 breaks なのに、降りる社のある確かめでない';
    try {
      for (var i = 0; i < rows.length; i++) {
        ui.app.state = state;
        ui.app.events = events;
        var y = rows[i].release;
        ui.releaseAsk.open(rows[i].singerId);
        var find = function () { return Array.prototype.filter.call(ctx.root.querySelectorAll('.br'), shown); };
        var box = find();
        var bad = box.length > 1 ? '箱が ' + box.length + '個' : boxProblem(box[0], y.breaks, y.leftAfterBreaks);
        if (bad) return rows[i].singerId + '：' + bad;
        if (!y.breaks.length) continue;
        out++;
        var b = ctx.root.querySelector((low ? '.sg-sheet-wrap' : '.of-list') + ' [data-release="' + rows[i].singerId + '"]');
        if (hits(box[0].getBoundingClientRect(), b.getBoundingClientRect()) || hits(box[0].getBoundingClientRect(), ctx.root.querySelector('.offer [data-primary]').getBoundingClientRect()) && !low) return '箱がボタンに重なる';
        tapAt(b, ui.releaseAsk.at(), ui.notice.tapGuardMs);
        if (view().budget.left !== y.leftAfterBreaks) return '取り消したあとの残りが ' + view().budget.left + '（見込みは ' + y.leftAfterBreaks + '）';
        if (find().length) return '取り消したあとに箱が残った';
        var note = ctx.root.querySelector('.br-done');
        if (!shown(note) || note.textContent !== y.breaks[0].name + 'が撤退（' + ui.fmt.delta(-y.breaks[0].amount) + '）' || note.scrollWidth > note.clientWidth + 1) return '撤退の知らせが「' + (note && note.textContent) + '」';
        if (note.getBoundingClientRect().right > window.innerWidth) return '撤退の知らせがはみ出す';
      }
      return { ok: true, detail: '取り消せる ' + rows.length + '組・そのうち降りる社がある ' + out + '組' };
    } finally {
      ui.app.state = state;
      ui.app.events = events;
      if (asked) ui.releaseAsk.open(asked);
      else {
        ui.show('offer');
        if (sheet) ui.singerInfo.open(sheet);
      }
    }
  }, { screen: 'offer' });
})();
