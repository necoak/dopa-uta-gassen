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
    { screen: 'booking', at: '.screen.booking', clear: '.bk-slot, .bk-row, .bk-tab, .bk-total', restore: true },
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
      var state = ui.app.state;
      var events = ui.app.events;
      var asked = z.screen === 'order' && ui.orderAsk.on();
      var before = stateText();
      var ask = z.screen === 'order' ? ui.orderAsk : ui.breakAsk;
      try {
        ui.show(z.screen);
        if (!x.breaks.length) {
          if (z.screen === 'order') return { ok: true, detail: '破る縛りなし（調整の確かめは別の項目）' };
          prim().click();
          return ui.app.state.phase === z.screen ? '破る縛りがないのに1タップで進まない' : { ok: true, detail: '破る縛りなしは1タップ' };
        }
        var top = ctx.root.querySelector('.br').getBoundingClientRect().top;
        prim().click();
        if (stateText() !== before || ui.app.screen !== z.screen) return '1回目で進んだ';
        if (!ask.on() || prim().getAttribute('aria-pressed') !== 'true' || prim().innerText.indexOf('もう一度押す') !== 0) return '1回目で確かめにならない';
        if (ctx.root.querySelector('.br').getBoundingClientRect().top !== top) return '1回目で箱が動いた';
        tapAt(prim(), ask.at(), ui.notice.tapGuardMs - 1);
        if (stateText() !== before) return 'すぐの二度押しで決まった';
        ctx.root.querySelector('.br').click();
        if (ask.on() || prim().innerText.indexOf('決めて先へ') !== 0) return 'ほかを押してもやめない';
        prim().click();
        tapAt(prim(), ask.at(), ui.notice.tapGuardMs);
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
