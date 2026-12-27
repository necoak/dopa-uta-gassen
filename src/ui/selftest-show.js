// 画面 order・show の自己テスト（T-209。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var view = ui.T.view;
  var findBy = ui.T.findBy;
  var stateText = ui.T.stateText;
  var tapAt = ui.T.tapAt;
  var shownBottom = ui.T.shownBottom;
  var lowestRow = ui.T.lowestRow;

  function inViewport(node) {
    if (!node) return false;
    var r = node.getBoundingClientRect();
    return r.height > 0 && r.top >= -1 && r.bottom <= window.innerHeight + 1;
  }

  ['order', 'show'].forEach(function (name) {
    ui.registerSelfTest(name + '：主ボタンがいちばん下の行にある', function (ctx) {
      var low = lowestRow(ctx.root);
      if (!low.length) return 'ボタンがない';
      var p = low.filter(function (b) { return b.hasAttribute('data-primary'); });
      if (p.length !== 1) return 'いちばん下の行に主ボタンがない（' + low.length + '個、主ボタン ' + p.length + '個）';
      var others = low.filter(function (b) { return b !== p[0] && !b.classList.contains('sh-fast') && !b.hasAttribute('data-restore'); });
      return others.length === 0 || 'いちばん下の行に主ボタンと早送り・約束に戻すのほかのボタンがある（' + others.length + '個）';
    }, { screen: name });
  });

  // ---- order ----
  ui.registerSelfTest('order：行の数と並びが view.order.slots と同じ', function (ctx) {
    var slots = view().order.slots;
    var rows = ctx.root.querySelectorAll('.od-list .od-row');
    if (rows.length !== slots.length) return '行が ' + rows.length + '（slots は ' + slots.length + '）';
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute('data-singer') !== slots[i].singerId) return (i + 1) + '行目が ' + rows[i].getAttribute('data-singer') + '（slots は ' + slots[i].singerId + '）';
      var t = rows[i].querySelector('.od-time');
      if (!t || t.textContent !== slots[i].timeLabel) return (i + 1) + '行目の時刻が ' + (t && t.textContent) + '（' + slots[i].timeLabel + '）';
    }
    return { ok: true, detail: rows.length + '行' };
  }, { screen: 'order' });

  ui.registerSelfTest('order：トリ・大トリの印が1つずつで、toriIndex・ootoriIndex の行にある', function (ctx) {
    var o = view().order;
    var tori = ctx.root.querySelectorAll('[data-tori="tori"]');
    var ootori = ctx.root.querySelectorAll('[data-tori="ootori"]');
    if (tori.length !== 1 || ootori.length !== 1) return 'トリ ' + tori.length + '個・大トリ ' + ootori.length + '個';
    var ti = Number(tori[0].closest('.od-row').getAttribute('data-index'));
    var oi = Number(ootori[0].closest('.od-row').getAttribute('data-index'));
    return (ti === o.toriIndex && oi === o.ootoriIndex) || 'トリ ' + ti + '・大トリ ' + oi + '（view は ' + o.toriIndex + '・' + o.ootoriIndex + '）';
  }, { screen: 'order' });

  ui.registerSelfTest('order：見込みと急な話の時刻が view と合う', function (ctx) {
    var o = view().order;
    var out = ctx.root.querySelector('.od-outlook');
    if (!out || out.textContent !== o.outlook.label) return '見込みが「' + (out && out.textContent) + '」（' + o.outlook.label + '）';
    var g = ctx.root.querySelector('.od-guest');
    if (o.guestAt === null) return !g || 'guestAt が null なのに急な話が出ている';
    if (!g) return '急な話の時刻が出ていない（' + o.guestAt.timeLabel + '）';
    return g.textContent.indexOf(o.guestAt.timeLabel) >= 0 || '急な話が「' + g.textContent + '」（' + o.guestAt.timeLabel + '）';
  }, { screen: 'order' });

  ui.registerSelfTest('order：入れ替えのボタンが押せるのは actions() に swap があるときだけ', function (ctx) {
    var acts = Dopa.engine.actions(ui.app.state).filter(function (a) { return a.type === 'swap'; });
    var btns = ctx.root.querySelectorAll('.od-move');
    var bad = [];
    var on = 0;
    for (var i = 0; i < btns.length; i++) {
      var ab = btns[i].getAttribute('data-swap').split(':').map(Number);
      var has = acts.some(function (a) { return a.a === ab[0] && a.b === ab[1]; });
      if (has === btns[i].disabled) bad.push(ab.join(':'));
      if (!btns[i].disabled) on++;
    }
    if (!ui.findAction('proceed')) bad.push('proceed がない');
    return bad.length ? '食い違い: ' + bad.join(', ') : { ok: true, detail: '押せる ' + on + '個' };
  }, { screen: 'order' });

  // ---- 声がけの枠・調整の見込み・今年の話題（T-711） ----
  function shortOf(key) {
    return key ? findBy(Dopa.config.booking.slots, 'key', key).short : null;
  }
  // fn を走らせ、state・イベント・確かめの途中・シートを元に戻す
  function restoring(fn) {
    var state = ui.app.state;
    var events = ui.app.events;
    var asked = ui.orderAsk.on();
    var sheet = ui.singerInfo.openId();
    try {
      return fn();
    } finally {
      ui.app.state = state;
      ui.app.events = events;
      if (asked) ui.orderAsk.open();
      else ui.show('order');
      if (sheet) ui.singerInfo.open(sheet);
    }
  }
  // 位置の名前と、約束の枠の札（曲順・本番の一覧の行に共通）。悪ければその文
  function slotMarks(rows, slots) {
    var n = 0;
    for (var i = 0; i < slots.length; i++) {
      var pos = rows[i].querySelectorAll('[data-pos]');
      if (pos.length !== (slots[i].slotKey ? 1 : 0)) return (i + 1) + '番目の位置の名前が ' + pos.length + '個（slotKey ' + slots[i].slotKey + '）';
      if (pos.length && (pos[0].getAttribute('data-pos') !== slots[i].slotKey || pos[0].textContent !== shortOf(slots[i].slotKey))) return (i + 1) + '番目の位置の名前が「' + pos[0].textContent + '」';
      var away = !!slots[i].booked && slots[i].booked !== slots[i].slotKey;
      if (pos.length && pos[0].classList.contains('kept') !== (!!slots[i].booked && !away)) return (i + 1) + '番目の緑の札（約束の枠どおり）が違う';
      if (rows[i].getAttribute('data-away') !== (away ? slots[i].booked : null)) return (i + 1) + '番目の「枠から動いた」印が違う';
      n += pos.length;
    }
    return n === Dopa.config.booking.slots.length ? null : '位置の名前が ' + n + '個（枠は ' + Dopa.config.booking.slots.length + '）';
  }

  ui.registerSelfTest('order：位置の名前が6つの枠の位置にだけあり、動いた歌手の行に約束の枠の印（切れずに見える）', function (ctx) {
    var o = view().order;
    var rows = ctx.root.querySelectorAll('.od-row');
    var bad = slotMarks(rows, o.slots);
    if (bad) return bad;
    var gone = ctx.root.querySelectorAll('.od-row[data-away]');
    if (gone.length !== o.adjust.length) return '動いた印が ' + gone.length + '行（view.order.adjust は ' + o.adjust.length + '）';
    for (var i = 0; i < o.adjust.length; i++) {
      var row = ctx.root.querySelector('.od-row[data-singer="' + o.adjust[i].singerId + '"]');
      if (row.getAttribute('data-away') !== o.adjust[i].slot) return o.adjust[i].singerId + ' の行の印が view と違う';
    }
    // 印の行（低い画面は1行の高さで切る）から、大事な札が落ちていない
    var keys = ctx.root.querySelectorAll('.od-row .sg-booked, .od-row .sg-surged, .od-row .sg-fate, .od-row .fit-chip');
    for (var k = 0; k < keys.length; k++) {
      var r = keys[k].getBoundingClientRect();
      var box = keys[k].parentNode.getBoundingClientRect();
      if (r.width < 1 || r.bottom > box.bottom + 1 || r.right > box.right + 1) return keys[k].closest('.od-row').getAttribute('data-singer') + ' の「' + keys[k].textContent + '」が見えない';
    }
    return { ok: true, detail: '位置の名前 ' + Dopa.config.booking.slots.length + '・動いた歌手 ' + gone.length + '・札 ' + keys.length };
  }, { screen: 'order' });

  ui.registerSelfTest('order：今年の流行りの名前が view.trend と同じ字で、切れずに見える（高さ620以上）', function (ctx) {
    var t = view().trend;
    var n = ctx.root.querySelector('.od-trend');
    if (!!n !== !!t) return '流行りの1行の有無が違う';
    if (!t || window.innerHeight < 620) return { ok: true, detail: '出さない' };
    var r = n.getBoundingClientRect();
    var b = n.firstChild.getBoundingClientRect();
    return ui.T.shown(n) && n.textContent.indexOf('「' + t.title + '」') >= 0 && b.right <= r.right + 1 && b.width / n.firstChild.offsetWidth >= 0.8 ? { ok: true, detail: t.title } : '流行りの1行が「' + n.textContent + '」';
  }, { screen: 'order' });

  ui.registerSelfTest('order：今年の話題・ラストステージ・上乗せ・イベント枠の効き目の印が view と同じ', function (ctx) {
    var o = view().order;
    var rows = ctx.root.querySelectorAll('.od-row');
    for (var i = 0; i < o.slots.length; i++) {
      var hot = rows[i].querySelectorAll('[data-surged]').length;
      var boost = rows[i].querySelector('[data-surged] [data-boost]');
      // T-712：ラストステージの札と上乗せ（うわさの札は曲順には出さない）
      var last = rows[i].querySelectorAll('[data-fate]');
      if (last.length !== (o.slots[i].lastStage ? 1 : 0) || (last.length && last[0].getAttribute('data-fate') !== 'last')) return (i + 1) + '番目のラストステージの印が ' + last.length + '個（lastStage ' + o.slots[i].lastStage + '）';
      var lb = last.length ? last[0].querySelector('[data-boost]') : null;
      if (last.length && (!lb || lb.textContent !== ui.fmt.points(o.slots[i].lastStageBoost))) return (i + 1) + '番目のラストステージの上乗せが「' + (lb && lb.textContent) + '」';
      if (hot !== (o.slots[i].surgedBoost > 0 ? 1 : 0)) return (i + 1) + '番目の話題の印が ' + hot + '個（surgedBoost ' + o.slots[i].surgedBoost + '）';
      if ((boost ? boost.textContent : null) !== (hot ? ui.fmt.points(o.slots[i].surgedBoost) : null)) return (i + 1) + '番目の上乗せが「' + (boost && boost.textContent) + '」';
      if (!!rows[i].querySelector('[data-feature]') !== (o.featureFit && i === o.featureIndex)) return (i + 1) + '番目のイベント枠の印が違う';
    }
    // 「得」：はじめの順なら話題の歌手を全部、動かしたあとは差し引きのいちばん大きい1組だけ
    var gains = ctx.root.querySelectorAll('[data-gain]');
    var hots = o.slots.filter(function (x) { return boostOf(x) > 0; }).length;
    var rest = ctx.root.querySelector('[data-gain-rest]');
    if (rest) hots -= Number(rest.getAttribute('data-gain-rest')) - 1; // 「ほかn組」の1行
    if (rest) gains = ctx.root.querySelectorAll('[data-gain], [data-gain-rest]');
    var want = ctx.root.querySelector('.od-gain[data-diff]') ? 1 : hots;
    if (gains.length !== want) return '「得」の話題が ' + gains.length + '組（' + want + '組のはず）';
    return { ok: true, detail: '話題 ' + hots + '組・「得」に ' + gains.length + '組' };
  }, { screen: 'order' });

  // 上乗せ：今年の話題とラストステージ（T-712）
  function boostOf(x) {
    return x.surgedBoost + x.lastStageBoost;
  }
  // 箱が入れ替えを勧める形か：ボタンだけ（go）か、払うものの右に1つ（.with-go。はじめから調整のある年）
  function asksMove(root) {
    var box = root.querySelector('.od-deal');
    return box.getAttribute('data-deal') === 'go' || !!box.querySelector('.od-pay.with-go');
  }

  // 上の箱の「払う」の側と、主ボタンの形（2回押しの印は調整があるときだけ）
  function dealProblem(root) {
    var o = view().order;
    var box = root.querySelector('.od-deal');
    var b = root.querySelector('[data-primary]');
    var pay = o.adjust.length > 0;
    if ((box.getAttribute('data-deal') === 'pay') !== pay) return '箱が ' + box.getAttribute('data-deal') + '（adjust は ' + o.adjust.length + '件）';
    if (b.hasAttribute('data-confirm') !== pay) return '2回押しの印が ' + b.hasAttribute('data-confirm') + '（adjust は ' + o.adjust.length + '件）';
    if (!!root.querySelector('[data-restore]') !== pay) return '「約束に戻す」の有無が違う';
    if (!pay) return null;
    var text = function (sel) { var n = box.querySelector(sel); return n ? n.innerText : null; };
    if (text('.od-cost') !== ui.fmt.money(o.adjustCost) || text('.od-left-after') !== ui.fmt.money(o.leftAfterBreaks)) return '見込みが ' + text('.od-cost') + '・' + text('.od-left-after') + '（view は ' + o.adjustCost + '・' + o.leftAfterBreaks + '）';
    if (!!box.querySelector('.od-cut') !== (o.leftAfterBreaks < 0)) return '残りが0を割るときの「ケチ進行」が違う';
    var who = o.adjust.length > 1 ? o.adjust.length + '組' : findBy(view().singers, 'id', o.adjust[0].singerId).name;
    if (text('.od-mood').indexOf('機嫌↓') !== 0 || text('.od-mood').indexOf(who) < 0) return '機嫌の下がりが「' + text('.od-mood') + '」（' + who + '）';
    if (b.innerText.indexOf(ui.fmt.money(o.adjustCost)) < 0) return '主ボタンに調整費がない';
    return null;
  }
  function boxes(root) {
    var h = function (sel) { var r = root.querySelector(sel).getBoundingClientRect(); return Math.round(r.top) + '+' + Math.round(r.height); };
    return [h('.od-deal'), h('.od-list'), h('.od-row'), h('.actions')].join(' ');
  }

  ui.registerSelfTest('order：調整の見込み（調整費・残り・機嫌）が view.order と同じで、2回押しの印は調整があるときだけ', function (ctx) {
    return dealProblem(ctx.root) || { ok: true, detail: ctx.root.querySelector('.od-deal').getAttribute('data-deal') + '（adjust ' + view().order.adjust.length + '件）' };
  }, { screen: 'order' });

  // 話題の歌手を1タップでトリ・大トリへ → 見込みが出る → 「約束に戻す」の1タップで払うものなし。箱・行・ボタンの位置は変わらない
  ui.registerSelfTest('order：「トリへ」「大トリへ」の1タップで上乗せの位置に入り、「約束に戻す」の1タップで調整がなくなる。行の位置は動かない', function (ctx) {
    return restoring(function () {
      ui.show('order');
      var done = [];
      if (ctx.root.querySelector('[data-restore]')) {
        ctx.root.querySelector('[data-restore]').click();
        if (view().order.adjust.length) return '「約束に戻す」で adjust が ' + view().order.adjust.length + '件残る';
        done.push('戻す');
      }
      var state = ui.app.state;
      var gos = ctx.root.querySelectorAll('[data-goto]');
      if (asksMove(ctx.root) !== (gos.length > 0)) return '入れ替えのボタンがない';
      for (var i = 0; i < gos.length; i++) {
        ui.app.state = state;
        ui.show('order');
        var b = ctx.root.querySelectorAll('[data-goto]')[i];
        var key = b.getAttribute('data-goto');
        var id = view().order.slots[Number(b.getAttribute('data-pair').split(':')[0])].singerId;
        if (b.getBoundingClientRect().height < 43.5) return '入れ替えのボタンが低い';
        var before = boxes(ctx.root);
        b.click();
        var x = findBy(view().order.slots, 'singerId', id);
        if (x.slotKey !== key || !(x.surgedClosing || x.lastStageClosing)) return id + ' が ' + key + ' に入らない（' + x.slotKey + '）';
        var bad = dealProblem(ctx.root);
        if (bad) return bad;
        // 高い画面で印の行数が変わると行の高さは変わるので、位置を比べるのは低い画面だけ（高い画面は箱と一覧の上の端）
        var after = boxes(ctx.root);
        if (ui.listTagNarrow() ? before !== after : before.split(' ').slice(0, 2).join() !== after.split(' ').slice(0, 2).join()) return '入れ替えで位置が動いた（' + before + ' → ' + after + '）';
        var r = ctx.root.querySelector('[data-restore]');
        if (r) {
          r.click();
          if (view().order.adjust.length || dealProblem(ctx.root)) return '戻しても調整が残る';
        }
        done.push(key);
      }
      return { ok: true, detail: done.join('・') || '話題の歌手を動かすボタンのない年' };
    });
  }, { screen: 'order' });

  ui.registerSelfTest('order：調整のある確定は2回押し（1回目・すぐの二度押し・ほかを押したときは進まない。2回目で見込みどおり払う）、調整のない確定は1タップ', function (ctx) {
    return restoring(function () {
      ui.show('order');
      var prim = function () { return ctx.root.querySelector('[data-primary]'); };
      var go = ctx.root.querySelector('[data-goto="ootori"]');
      var detail = [];
      if (!view().order.adjust.length) {
        var left = view().budget.left;
        var kept = ui.app.state;
        prim().click();
        if (ui.app.state.phase === 'order') return '調整がないのに1タップで進まない';
        if (view().budget.left !== left) return '調整がないのに残りが変わった';
        detail.push('調整なしは1タップ');
        ui.app.state = kept;
        ui.show('order');
        go = ctx.root.querySelector('[data-goto="ootori"]');
        if (go) go.click();
        else ui.run(ui.findActionWith('swap', { a: view().order.toriIndex, b: view().order.ootoriIndex }));
        if (!view().order.adjust.length) return { ok: true, detail: detail.concat('動かしても調整の要らない年').join('・') };
      }
      var o = view().order;
      var before = stateText();
      prim().click();
      if (stateText() !== before || ui.app.screen !== 'order') return '1回目で進んだ';
      if (!ui.orderAsk.on() || prim().getAttribute('aria-pressed') !== 'true' || prim().innerText.indexOf('もう一度') < 0) return '1回目で確かめにならない';
      var seen = ctx.root.querySelector('.od-deal').innerText;
      var miss = [ui.fmt.money(o.adjustCost), ui.fmt.money(o.leftAfterBreaks), '機嫌', '出来が下振れしやすい'].filter(function (w) { return seen.indexOf(w) < 0; });
      if (miss.length) return '確かめのあいだに見えない字：' + miss.join('・');
      if (!inViewport(ctx.root.querySelector('.od-deal')) || ctx.root.querySelector('.od-deal').closest('.scroll')) return '確かめの箱が、一覧を送ると隠れる所にある';
      tapAt(prim(), ui.orderAsk.at(), ui.notice.tapGuardMs - 1);
      if (stateText() !== before) return 'すぐの二度押しで決まった';
      ctx.root.querySelector('.od-deal').click();
      if (ui.orderAsk.on() || prim().innerText.indexOf('決めて先へ') < 0) return 'ほかを押してもやめない';
      prim().click();
      tapAt(prim(), ui.orderAsk.at(), ui.notice.tapGuardMs);
      if (ui.app.state.phase === 'order') return '2回目で決まらない';
      if (view().budget.left !== o.leftAfterBreaks) return '払ったあとの残りが ' + view().budget.left + '（見込みは ' + o.leftAfterBreaks + '）';
      if (!ui.app.events.some(function (e) { return e.type === 'bookingMoved' && e.cost === o.adjustCost && e.moves.length === o.adjust.length; })) return 'イベント bookingMoved が見込みと違う';
      return { ok: true, detail: detail.concat('調整費 ' + ui.fmt.money(o.adjustCost) + ' は2回押し').join('・') };
    });
  }, { screen: 'order' });

  // 差し戻し（回433）：曲順を変えると描き直した主ボタンが指の下に来る（「約束に戻す」は全幅の「決めて先へ」になる）。二度押しの2回目は
  // どの変え方のあとでも曲順を決めず（調整ありは確かめが出るだけ）、守りが明ければ、調整なしは1タップで決まる。▲▼の続けての押しは止めない
  ui.registerSelfTest('order：曲順を変えてすぐ（' + ui.notice.tapGuardMs + 'ms まで）の主ボタンでは決まらず、守りが明ければ調整なしは1タップで決まる', function (ctx) {
    return restoring(function () {
      ui.show('order');
      var guard = ui.notice.tapGuardMs;
      var prim = function () { return ctx.root.querySelector('[data-primary]'); };
      var start = ui.app.state;
      var done = [];
      // 押した直後と、守りが明けたあとの主ボタン。悪ければその文
      function check(name, sel) {
        var b = ctx.root.querySelector(sel);
        if (!b) return null;
        b.click();
        var moved = stateText();
        var pay = view().order.adjust.length > 0;
        var at = ui.orderAsk.movedAt();
        [1, guard - 1].forEach(function (ms) { tapAt(prim(), at, ms); });
        if (stateText() !== moved || ui.app.screen !== 'order') return '「' + name + '」のすぐあとの主ボタンで決まった';
        if (!pay && ui.orderAsk.on()) return '「' + name + '」のあと、調整がないのに確かめになった';
        tapAt(prim(), pay ? ui.orderAsk.at() : at, guard);
        if (ui.app.state.phase === 'order') return '「' + name + '」の守りのあとの主ボタンが効かない（調整 ' + pay + '）';
        done.push(name + (pay ? '（2回押し）' : '（1タップ）'));
        return null;
      }
      var list = [['トリへ', '[data-goto="tori"]'], ['大トリへ', '[data-goto="ootori"]'], ['▼', '.od-move[data-swap="0:1"]'], ['▲', '.od-row[data-index="1"] .od-move']];
      for (var i = 0; i < list.length; i++) {
        ui.app.state = start;
        ui.show('order');
        var bad = check(list[i][0], list[i][1]);
        if (bad) return bad;
      }
      ui.app.state = start;
      ui.show('order');
      if (!ctx.root.querySelector('[data-restore]')) ui.run(ui.findActionWith('swap', { a: view().order.toriIndex, b: view().order.ootoriIndex }));
      var back = check('約束に戻す', '[data-restore]');
      if (back) return back;
      ui.app.state = start;
      ui.show('order');
      ctx.root.querySelector('.od-move[data-swap="0:1"]').click();
      var once = stateText();
      tapAt(ctx.root.querySelector('.od-move[data-swap="1:2"]'), ui.orderAsk.movedAt(), 1);
      if (stateText() === once) return '▲▼の続けての押しが止まった';
      return { ok: true, detail: done.join('・') };
    });
  }, { screen: 'order' });

  ui.registerSelfTest('order：今年の話題の札と上乗せの数が離れず、印の行の高さがそろう', function (ctx) {
    var chips = ctx.root.querySelectorAll('.od-row [data-surged]');
    var shown = 0;
    for (var i = 0; i < chips.length; i++) {
      var boost = chips[i].querySelector('[data-boost]');
      if (!boost) return chips[i].getAttribute('data-surged') + ' の札の中に上乗せの数がない';
      var c = chips[i].getBoundingClientRect();
      var b = boost.getBoundingClientRect();
      if (b.width === 0) continue; // 印が1行だけの狭い所では数を省く
      shown++;
      if (c.height > 19 || b.top < c.top || b.bottom > c.bottom || b.right > c.right) return chips[i].getAttribute('data-surged') + ' の数が札から離れている';
    }
    if (chips.length && !shown && window.innerWidth >= 340 && !ctx.root.querySelector('.od-row.hot.busy')) return '上乗せの数がどの行にも出ていない';
    // 幅380以上は全部の行（大事な札が2つ以上の行を除く）、それより狭い幅は印の付いた行どうし（持ち味と★企画のある行は2行に折れる）
    var rows = ctx.root.querySelectorAll('.od-row:not(.busy)' + (window.innerWidth >= 380 ? '' : '.marked'));
    var hs = Array.prototype.map.call(rows, function (r) { return r.getBoundingClientRect().height; });
    var gap = hs.length ? Math.max.apply(null, hs) - Math.min.apply(null, hs) : 0;
    if (window.innerWidth >= 340 && gap > 1) return '行の高さが ' + Math.round(gap) + 'px 違う';
    return { ok: true, detail: '札 ' + chips.length + '・数 ' + shown + '・高さの差 ' + gap.toFixed(1) + 'px' };
  }, { screen: 'order' });

  ui.registerSelfTest('order：「トリへ」「大トリへ」は、押すと調整費がかかるときだけ「調整費」と出し、字がボタンからはみ出さない', function (ctx) {
    return restoring(function () {
      ui.show('order');
      var gos = ctx.root.querySelectorAll('[data-goto]');
      var state = ui.app.state;
      var seen = [];
      for (var i = 0; i < gos.length; i++) {
        ui.app.state = state;
        ui.show('order');
        var b = ctx.root.querySelectorAll('[data-goto]')[i];
        var text = b.innerText;
        var r = b.getBoundingClientRect();
        var parts = b.querySelectorAll('.od-go-to, .od-go-plus');
        for (var k = 0; k < parts.length; k++) {
          var p = parts[k].getBoundingClientRect();
          if (p.left < r.left || p.right > r.right || p.top < r.top || p.bottom > r.bottom) return '「' + parts[k].innerText + '」がボタンからはみ出す';
        }
        var sum = boostSum(view().order);
        b.click();
        var plus = points1(boostSum(view().order) - sum);
        if (!(plus > 0) || text.indexOf(ui.fmt.points(plus)) < 0) return '「' + text + '」なのに、押すと上乗せの合計は ' + ui.fmt.points(plus);
        var pay = view().order.adjust.length > 0;
        if ((text.indexOf('調整費') >= 0) !== pay) return '「' + text + '」なのに、押すと調整は ' + view().order.adjust.length + '件';
        seen.push(pay ? '調整費' : '調整なし');
      }
      return { ok: true, detail: seen.join('・') || '入れ替えのボタンのない年' };
    });
  }, { screen: 'order' });

  // ---- 回434-1：得にならない入れ替えを勧めない・動かしたあとの「得」・動かしたあとの札・二度押し ----
  function boostSum(o) {
    return o.slots.reduce(function (n, x) { return n + boostOf(x); }, 0);
  }
  // 見せる桁に丸めた数（浮動小数の端を数えない）
  function points1(v) {
    return Number(v.toFixed(Dopa.config.rating.decimals)) || 0;
  }
  // シード1から順の 1〜3年目の、今年の話題の歌手がいる曲順の発表（見本と同じ進め方 ui.drive。1回作ったら使い回す）。見本では1年目の1つに限られる
  // 「行き先に別の話題の歌手がいる」「印が2つ以上の行」などを、ここで見る。見本なしで開いた order だけが使う（見本ごとに同じことを繰り返さない）
  // 使う年は、見たい形 SHAPES が1つ増える年と、はじめの YEAR_MIN 年。全部の形がそろうまで MORE_SEEDS を上限に探す（シードを決め打ちすると、
  // エンジンの値が変わったときに、気づかないまま見ない形が出る。回562-1）。そろわなければ不合格（eachYear）
  // 約束のない歌手どうしを入れ替えても「トリへ」「大トリへ」が残る年は、使う項目が自分で探す。多くのシードでは、作った人と qa が shot の --eval で見る
  var YEAR_MIN = 6;
  var YEAR_LAST = 3;
  var MORE_SEEDS = 80;
  var SHAPES = ['トリへだけ勧める', '大トリへだけ勧める', 'はじめからトリか大トリ', 'イベント枠で★流行り', '1行に約束・話題・★流行り'];
  // その年にある形（SHAPES の番号）
  function shapesOf(state) {
    var o = Dopa.engine.view(state).order;
    var gains = closingGains(state);
    var only = function (to, other) {
      return gains.some(function (g) { return g.to === to && g.gain > 0 && gains.some(function (h) { return h.i === g.i && h.to === other && h.gain <= 0; }); });
    };
    var at = o.featureIndex;
    return [
      only(o.toriIndex, o.ootoriIndex),
      only(o.ootoriIndex, o.toriIndex),
      !gains.length,
      at !== null && o.featureFit && o.slots[at].surgedBoost > 0,
      at !== null && o.slots.some(function (x, i) { return i !== at && x.booked && x.surgedBoost > 0 && swapped(state, i, at).featureFit; }),
    ].reduce(function (a, ok, k) { return ok ? a.concat(k) : a; }, []);
  }
  var yearStates = null;
  var lacking = null; // 見つからなかった形
  function orderYears() {
    if (yearStates) return yearStates;
    var left = SHAPES.map(function (x, k) { return k; });
    yearStates = [];
    for (var s = 1; s <= MORE_SEEDS && left.length; s++) {
      yearsOf([s]).forEach(function (y) {
        var got = shapesOf(y.state);
        if (yearStates.length >= YEAR_MIN && !got.some(function (k) { return left.indexOf(k) >= 0; })) return;
        left = left.filter(function (k) { return got.indexOf(k) < 0; });
        yearStates.push(y);
      });
    }
    lacking = left.map(function (k) { return SHAPES[k]; });
    return yearStates;
  }
  function yearsOf(seeds) {
    var out = [];
    var app = ui.app;
    var putBack = ui.T.keepPlay();
    seeds.forEach(function (s) {
      ui.newGame(s);
      var at = function (y) {
        return function (v, st) { return (st.phase === 'order' && v.year === y) || v.year > YEAR_LAST; };
      };
      for (var y = 1; y <= YEAR_LAST; y++) {
        if (!ui.drive(at(y)) || app.state.phase !== 'order') break;
        if (view().order.slots.some(function (x) { return boostOf(x) > 0; })) out.push({ name: 'seed ' + s + '・' + y + '年目', state: app.state });
      }
    });
    putBack();
    return out;
  }
  // どの年も、動かす前の形で描いてから fn(state, name) を呼ぶ。fn が文を返したら、年を付けて返す
  function eachYear(fn, years) {
    var list = years || orderYears();
    if (!years && lacking.length) return '見たい形の年がない（' + lacking.join('・') + '）';
    for (var i = 0; i < list.length; i++) {
      draw(list[i].state);
      var bad = fn(list[i].state, list[i].name);
      if (bad) return list[i].name + '：' + bad;
    }
    return null;
  }
  // 約束のない歌手どうしの入れ替え（動かしても調整の要らない組み合わせ）を1つずつ、動かす前の形から fn(a, b) に渡す
  function draft(state, fn) {
    var free = Dopa.engine.view(state).order.slots.map(function (x, i) { return x.booked || x.slotKey ? -1 : i; }).filter(function (i) { return i >= 0; });
    for (var i = 0; i < free.length; i++) for (var j = i + 1; j < free.length; j++) {
      draw(state);
      fn(free[i], free[j]);
    }
  }
  function draw(state) {
    ui.app.state = state;
    ui.app.events = [];
    ui.show('order');
  }
  // i 番目と j 番目を入れ替えたあとの view.order（state は変えない）
  function swapped(state, i, j) {
    return Dopa.engine.view(Dopa.engine.apply(state, { type: 'swap', a: Math.min(i, j), b: Math.max(i, j) }).state).order;
  }
  // 話題の歌手をトリ・大トリへ入れ替えたときの、上乗せの合計の差し引き（全部の組み合わせ。エンジンに作らせる）
  function closingGains(state) {
    var o = Dopa.engine.view(state).order;
    var out = [];
    o.slots.forEach(function (x, i) {
      if (!(boostOf(x) > 0) || x.surgedClosing || x.lastStageClosing) return;
      [o.toriIndex, o.ootoriIndex].forEach(function (to) {
        out.push({ i: i, to: to, gain: points1(boostSum(swapped(state, i, to)) - boostSum(o)) });
      });
    });
    return out;
  }

  ui.registerSelfTest('order：「トリへ」「大トリへ」の数字は押したあとの上乗せの合計の差し引きと同じで、増えない入れ替えは勧めない（いろいろな年）', function (ctx) {
    if (ctx.params.preset) return { ok: true, detail: '見本では見ない（見本なしの order で見る）' };
    var buttons = 0;
    var none = 0;
    var refused = 0;
    return restoring(function () {
      var bad = eachYear(function (state) {
        var before = boostSum(view().order);
        var all = closingGains(state);
        var up = all.filter(function (g) { return g.gain > 0; });
        var gos = ctx.root.querySelectorAll('[data-goto]');
        if ((gos.length > 0) !== (up.length > 0)) return '増える入れ替えが ' + up.length + '通りなのに、ボタンが ' + gos.length + '個';
        if (asksMove(ctx.root) !== (gos.length > 0)) return 'ボタンがないのに、勧める箱が出ている';
        if (all.length && !gos.length) none++;
        if (all.length > up.length) refused++;
        for (var i = 0; i < gos.length; i++) {
          draw(state);
          var b = ctx.root.querySelectorAll('[data-goto]')[i];
          var plus = b.querySelector('.od-go-plus').innerText;
          b.click();
          var diff = points1(boostSum(view().order) - before);
          if (!(diff > 0) || plus.indexOf(ui.fmt.points(diff)) < 0) return '「' + plus + '」を押すと、上乗せの合計は ' + ui.fmt.points(diff);
          buttons++;
        }
        return null;
      });
      if (bad) return bad;
      if (!buttons || !refused) return '見たい年がない（ボタン ' + buttons + '・増えない入れ替えのある年 ' + refused + '）';
      return { ok: true, detail: orderYears().length + '年・ボタン ' + buttons + '個。増えない入れ替えのある年 ' + refused + '（どちらも増えず勧めない年 ' + none + '）' };
    });
  }, { screen: 'order' });

  // 「得」の箱が、はじめの順（ui.orderAsk.baseIds）からの差し引きと同じか。base ははじめの順の合計
  function gainProblem(root, base) {
    var o = view().order;
    var box = root.querySelector('.od-gain');
    var hots = o.slots.filter(function (x) { return boostOf(x) > 0; });
    // H-073：並びが違っても、合計も調整もはじめと同じなら、動かす前と同じ形（差し引きを出さない）
    var paid = o.adjust.map(function (a) { return a.singerId; }).sort().join(' ');
    var same = ui.orderAsk.baseIds().every(function (id, i) { return id === o.slots[i].singerId; }) || (points1(boostSum(o) - base) === 0 && paid === ui.orderAsk.baseAdjust());
    if (box.hasAttribute('data-diff') !== (!same && hots.length > 0)) return '差し引きの印が ' + box.getAttribute('data-diff') + '（はじめの順 ' + same + '・話題 ' + hots.length + '組）';
    if (!hots.length) return null;
    var head = box.querySelector('[data-gain]');
    var who = findBy(o.slots, 'singerId', head.getAttribute('data-gain'));
    var name = findBy(view().singers, 'id', who.singerId).name;
    if (!(boostOf(who) > 0) || box.querySelector('.od-gain-who').innerText.indexOf(name) !== 0) return '「得」にだれの話題かがない（' + box.innerText + '）';
    var kind = who.lastStage ? 'ラスト' : '話題';
    if (head.innerText.indexOf(kind) !== 0) return '「得」に「' + kind + '」の字がない（' + head.innerText + '）';
    if (same) return head.innerText.indexOf(ui.fmt.points(boostOf(who))) >= 0 ? null : 'はじめの順の「得」が「' + head.innerText + '」';
    var diff = points1(boostSum(o) - base);
    if (Number(box.getAttribute('data-diff')) !== diff) return '差し引きが ' + box.getAttribute('data-diff') + '（合計の差は ' + diff + '）';
    var go = root.querySelector('.od-deal').getAttribute('data-deal') === 'go';
    var want = diff === 0 && !go ? '増えない' : ui.fmt.points(diff);
    if (head.innerText.indexOf(want) < 0) return '「得」が「' + head.innerText + '」（「' + want + '」のはず）';
    // T-712：はじめから調整のある年に「約束に戻す」で減らしたあとは、もとに戻すボタンを出す（1回で戻れる）
    if (diff !== 0 && go && !(ui.orderAsk.baseAdjust() && diff < 0 && !paid)) return '合計が動いたのに、まだ勧めている';
    return null;
  }

  ui.registerSelfTest('order：動かしたあとの「得」は、ボタンでも▲▼でも、はじめの順からの上乗せの差し引き（増えなければ「増えない」）', function (ctx) {
    return restoring(function () {
      // いまの見本の状態：はじめの順まで隣どうしの入れ替えで戻して、合計をくらべる
      var now = ui.app.state;
      var ids = ui.orderAsk.baseIds();
      for (var i = 0; i < ids.length; i++) {
        for (var j = i; view().order.slots[j].singerId !== ids[i];) j++;
        for (; j > i; j--) ui.act(ui.findActionWith('swap', { a: j - 1, b: j }));
      }
      // T-712：はじめの順で調整があるのは、打診で呼んだラストステージの歌手が大トリに立っているときの1件だけ
      var o0 = view().order;
      var guest = o0.slots[o0.ootoriIndex].lastStage && !o0.slots[o0.ootoriIndex].booked;
      if (o0.adjust.length !== (guest && ui.orderAsk.baseAdjust() ? 1 : 0)) return 'はじめの順に戻しても調整が ' + o0.adjust.length + '件（大トリはラストステージ ' + guest + '）';
      var bad = null;
      var base = boostSum(view().order);
      draw(now);
      bad = gainProblem(ctx.root, base);
      if (bad) return bad;
      if (ctx.params.preset) return { ok: true, detail: '見本の形（差し引き ' + ctx.root.querySelector('.od-gain').getAttribute('data-diff') + '）' };
      var seen = { up: 0, zero: 0, down: 0, asis: 0 };
      bad = eachYear(function (state) {
        var sum = boostSum(view().order);
        var e = gainProblem(ctx.root, sum);
        if (e) return e;
        var n = ctx.root.querySelectorAll('[data-goto], .od-move:not([disabled])').length;
        for (var k = 0; k < n; k++) {
          draw(state);
          var b = ctx.root.querySelectorAll('[data-goto], .od-move:not([disabled])')[k];
          var what = b.innerText.replace(/\s+/g, ' ') + '（' + (b.getAttribute('data-swap') || b.getAttribute('data-pair')) + '）';
          b.click();
          e = gainProblem(ctx.root, sum);
          if (e) return what + 'のあと、' + e;
          var d = ctx.root.querySelector('.od-gain').getAttribute('data-diff');
          if (d !== null) seen[Number(d) > 0 ? 'up' : Number(d) < 0 ? 'down' : 'zero']++;
        }
        // H-073：約束のない歌手どうしを入れ替えて、合計も調整も変わらなければ、動かす前と同じ形（「±0.0pt」「増えない」と言わない）。
        // 番組の見込み（厳しい・五分五分・届きそう）だけは、曲順の値として変わることがあるので、いまの view のとおりかを見る
        var deal = function () {
          return ctx.root.querySelector('.od-deal').innerText.replace(ctx.root.querySelector('.od-outlook').innerText, '').replace(/\s+/g, ' ');
        };
        draft(state, function (a, b) {
          var was = deal();
          ui.run(ui.findActionWith('swap', { a: a, b: b }));
          if (points1(boostSum(view().order) - sum) !== 0) return;
          e = e || gainProblem(ctx.root, sum) || (ctx.root.querySelector('.od-gain').hasAttribute('data-diff') ? '差し引きが出ている' : null);
          if (!e && deal() !== was) e = '箱が変わった（' + was + ' → ' + deal() + '）';
          if (!e && ctx.root.querySelector('.od-outlook').textContent !== view().order.outlook.label) e = '見込みの字が view と違う';
          seen.asis++;
        });
        if (e) return '合計の変わらない入れ替えのあと、' + e;
        // 大トリの歌手を先頭へ（大トリが話題の歌手なら、合計が減る）
        draw(state);
        ui.run(ui.findActionWith('swap', { a: 0, b: view().order.ootoriIndex }));
        e = gainProblem(ctx.root, sum);
        if (e) return '大トリを先頭と入れ替えたあと、' + e;
        if (Number(ctx.root.querySelector('.od-gain').getAttribute('data-diff')) < 0) seen.down++;
        return null;
      });
      if (bad) return bad;
      if (!seen.up || !seen.zero || !seen.down || !seen.asis) return '見たい形がない（' + JSON.stringify(seen) + '）';
      return { ok: true, detail: '増える ' + seen.up + '・増えない ' + seen.zero + '・減る ' + seen.down + '・動かす前と同じ形 ' + seen.asis };
    });
  }, { screen: 'order' });

  // 動かしたあとの行：話題の歌手に「話題」、イベント枠の効き目に「★」、枠から動いた歌手に約束の枠の札が見え、箱の字が箱からはみ出さない
  function chipProblem(root) {
    var o = view().order;
    var rows = root.querySelectorAll('.od-row');
    var inside = function (n, box) {
      var r = n.getBoundingClientRect();
      var b = box.getBoundingClientRect();
      return r.width >= 1 && r.height >= 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1 && r.left >= b.left - 1 && r.right <= b.right + 1;
    };
    for (var i = 0; i < o.slots.length; i++) {
      var x = o.slots[i];
      var need = [];
      if (x.surgedBoost > 0) need.push(['[data-surged]', '話題']);
      if (x.lastStage) need.push(['[data-fate]', 'ラスト']);
      if (o.featureFit && i === o.featureIndex) need.push(['[data-feature]', '★']);
      if (x.booked && x.booked !== x.slotKey) need.push(['[data-booked]', shortOf(x.booked)]);
      for (var k = 0; k < need.length; k++) {
        var chip = rows[i].querySelector('.od-tag-line ' + need[k][0]);
        if (!chip || chip.innerText.indexOf(need[k][1]) < 0) return (i + 1) + '番目に「' + need[k][1] + '」の札がない';
        if (!inside(chip, rows[i].querySelector('.stag')) || !inside(chip, rows[i].querySelector('.od-main'))) return (i + 1) + '番目の「' + need[k][1] + '」が見えない';
      }
    }
    var parts = root.querySelectorAll('.od-deal .chip, .od-deal .sg-surged, .od-deal strong, .od-deal .od-gain > span, .od-deal .od-pay > span');
    for (var p = 0; p < parts.length; p++) {
      if (parts[p].getBoundingClientRect().width && !inside(parts[p], root.querySelector('.od-deal'))) return '箱の「' + parts[p].innerText + '」がはみ出す';
    }
    return null;
  }

  ui.registerSelfTest('order：動かしたあとの行でも「話題」「★」「約束の枠」の札が落ちない（いろいろな年。どの幅でも）', function (ctx) {
    var bad = chipProblem(ctx.root);
    if (bad || ctx.params.preset) return bad || { ok: true, detail: '見本の形' };
    var forms = 0;
    return restoring(function () {
      var e0 = eachYear(function (state) {
        var o = view().order;
        // ボタン・▲▼のほかに、印の重なりやすい入れ替え（イベント枠・トリ・大トリと、全部の行）
        var pairs = {};
        [o.featureIndex, o.toriIndex, o.ootoriIndex].forEach(function (to) {
          for (var i = 0; to !== null && i < o.slots.length; i++) if (i !== to) pairs[Math.min(i, to) + ':' + Math.max(i, to)] = 1;
        });
        for (var i = 0; i + 1 < o.slots.length; i++) pairs[i + ':' + (i + 1)] = 1;
        return Object.keys(pairs).reduce(function (err, key) {
          if (err) return err;
          draw(state);
          ui.run(ui.findActionWith('swap', { a: Number(key.split(':')[0]), b: Number(key.split(':')[1]) }));
          forms++;
          var e = chipProblem(ctx.root);
          return e ? key + ' を入れ替えると、' + e : null;
        }, chipProblem(ctx.root));
      });
      return e0 || { ok: true, detail: '動かした形 ' + forms + '通り' };
    });
  }, { screen: 'order' });

  ui.registerSelfTest('order：曲順を変えてすぐ（' + ui.notice.tapGuardMs + 'ms まで）の「トリへ」「大トリへ」では2組目が動かず、守りが明ければ動く', function (ctx) {
    if (ctx.params.preset) return { ok: true, detail: '見本では見ない（見本なしの order で見る）' };
    var guard = ui.notice.tapGuardMs;
    var again = 0;
    var pushed = 0;
    return restoring(function () {
      var look = function (state) {
        // 勧めるボタンと、約束のない歌手どうしの▼（ほかは調整費がかかって、次のボタンは出ない）
        var slots = view().order.slots;
        var list = Array.prototype.map.call(ctx.root.querySelectorAll('[data-goto]'), function (b) { return '[data-pair="' + b.getAttribute('data-pair') + '"]'; });
        if (!list.length) return null;
        for (var i = 0; i + 1 < slots.length; i++) if (!slots[i].booked && !slots[i + 1].booked) list.push('.od-move[data-swap="' + i + ':' + (i + 1) + '"]');
        for (var k = 0; k < list.length; k++) {
          draw(state);
          ctx.root.querySelector(list[k]).click();
          pushed++;
          var moved = ui.app.state;
          var at = ui.orderAsk.movedAt();
          var next = ctx.root.querySelector('[data-goto]');
          if (!next) continue;
          again++;
          tapAt(next, at, 1);
          tapAt(next, at, guard - 1);
          if (ui.app.state !== moved) return '入れ替えのすぐあとのボタンで、もう1組動いた';
          tapAt(next, at, guard);
          if (ui.app.state === moved) return '守りが明けてもボタンが効かない';
        }
        return null;
      };
      var bad = eachYear(look);
      for (var s = 1; s <= MORE_SEEDS && !bad && !again; s++) bad = eachYear(look, yearsOf([s]));
      if (bad) return bad;
      return again ? { ok: true, detail: '入れ替え ' + pushed + '回のうち、次のボタンが残る ' + again + '回' } : '入れ替えのあとにボタンが残る年がない';
    });
  }, { screen: 'order' });

  // T-712（企画書16.5・16.7。D-082 (2)）：打診で呼んだラストステージの歌手が大トリに立つ年は、はじめから調整がある。箱で、だれのためかと、
  // 払うものが1目で分かり、「約束に戻す」のボタンに大トリをだれに返すかがある。押すと約束の歌手が大トリに戻って払うものがなくなり、
  // 上乗せが減ったら、1回でもとに戻せる
  ui.registerSelfTest('order：はじめから調整のある年（見本 last）は、だれのラストステージのためかと「大トリをだれに返すか」が分かり、戻すと払うものがなくなる', function (ctx) {
    var o = view().order;
    var g = o.slots[o.ootoriIndex];
    var push = g.lastStage && !g.booked && o.adjust.some(function (a) { return a.slot === g.slotKey; });
    if (ctx.params.preset === 'last' && !push) return '見本 last なのに、打診で呼んだラストステージの歌手が大トリにいない';
    if (ctx.root.querySelectorAll('[data-back-to]').length !== (push ? 1 : 0)) return '「大トリをだれに返すか」の有無が違う';
    if (!push) return { ok: true, detail: 'はじめから調整のある形でない' };
    var name = function (id) { return findBy(view().singers, 'id', id).name; };
    var back = o.adjust.filter(function (a) { return a.slot === g.slotKey; })[0].singerId;
    var box = ctx.root.querySelector('.od-deal');
    if (box.getAttribute('data-push') !== g.singerId) return '箱の印が ' + box.getAttribute('data-push');
    var gain = box.querySelector('.od-gain').innerText.replace(/\s+/g, '');
    if (gain.indexOf(name(g.singerId).replace(/\s+/g, '') + 'が' + shortOf(g.slotKey)) < 0 || gain.indexOf('ラスト') !== 0) return '箱の左が「' + gain + '」';
    if (!ui.listTagNarrow() && !/のラスト(ステージ)?のため/.test(box.innerText.replace(/\s+/g, ''))) return '調整の理由がない';
    var to = ctx.root.querySelector('[data-restore]').innerText.replace(/\s+/g, '');
    if (to.indexOf('約束に戻す') !== 0 || to.indexOf(shortOf(g.slotKey) + 'を' + name(back).replace(/\s+/g, '') + 'へ') < 0) return '「約束に戻す」のボタンが「' + to + '」';
    return restoring(function () {
      ui.show('order');
      var sum = boostSum(view().order);
      ctx.root.querySelector('[data-restore]').click();
      var o2 = view().order;
      if (o2.adjust.length || o2.slots[o2.ootoriIndex].singerId !== back) return '戻しても ' + back + ' が大トリにいない（調整 ' + o2.adjust.length + '件）';
      var lost = points1(boostSum(o2) - sum);
      if (lost < 0) {
        var again = ctx.root.querySelector('[data-goto="ootori"]');
        if (!again) return '上乗せが減ったのに、もとに戻すボタンがない';
        again.click();
        if (view().order.slots[o2.ootoriIndex].singerId !== g.singerId) return 'もとに戻らない';
      }
      return { ok: true, detail: name(g.singerId) + ' のために ' + name(back) + ' が動いた。戻すと上乗せ ' + ui.fmt.points(lost) };
    });
  }, { screen: 'order' });

  // 回440-1：箱の「○○が大トリ」は、入らない長さの名前でも「大トリは○…」の並びになり、助詞が消えない
  ui.registerSelfTest('order：箱の「○○が大トリ」が、長い名前でも意味の通る字のまま（見本 last）', function (ctx) {
    if (!ctx.root.querySelector('.od-push-name')) return { ok: true, detail: '打診で呼んだラストステージの歌手が大トリにいない' };
    var look = function () {
      var n = ctx.root.querySelector('.od-push-name');
      var pos = n.nextElementSibling;
      var ga = n.querySelector('.od-push-ga');
      if (n.classList.contains('cut')) return pos.getBoundingClientRect().left < n.getBoundingClientRect().left && getComputedStyle(pos, '::after').content === '"は"' ? null : '切れているのに「大トリは…」の並びでない';
      if (ui.textCut(n)) return '「' + n.textContent + '」が切れて、うしろの字が消えている';
      return !ga || pos.getBoundingClientRect().left >= ga.getBoundingClientRect().right - 1 ? null : '並びが違う';
    };
    var bad = look();
    if (bad) return bad;
    var o = view().order;
    var id = o.slots[o.ootoriIndex].singerId;
    var long = ui.longestNames();
    [long.roster[0], long.made, '水琴 しぐれ'].forEach(function (name) {
      bad = bad || ui.withView(function (v) { findBy(v.singers, 'id', id).name = name; }, function () {
        return restoring(function () {
          ui.show('order');
          var b = look();
          return b ? name + '：' + b : null;
        });
      });
    });
    ui.show('order');
    return bad || { ok: true, detail: '長い名前でも通る' };
  }, { screen: 'order' });

  // H-066：急な話のある年でも8組が入る（行が全部見えるかは selftest-singer.js の「高さ560以上では、一覧の行が…」が全部の見本で見る）
  ui.registerSelfTest('order：見本 hot は、急な話と声がけしていない今年の話題の歌手がいる8組の年', function (ctx) {
    if (ctx.params.preset !== 'hot') return { ok: true, detail: '見本 hot でない（見ない）' };
    var o = view().order;
    return (!!o.guestAt && o.slots.length === Dopa.config.cast.perTeam * 2 && !!ctx.root.querySelector('[data-goto]')) || '急な話 ' + JSON.stringify(o.guestAt) + '・' + o.slots.length + '組';
  }, { screen: 'order' });

  // ---- show ----
  // 画面に描いている本番の値：出来のリールが回っているあいだは perform の前の view.show（ui.showRun.shown。T-407）、ほかは view.show
  function shown() {
    var sh = ui.showRun.shown();
    var st = ui.showRun.state().stage;
    var spin = !!st && (st.mode === 'spin' || st.mode === 'frozen');
    if (spin && sh.index !== view().show.index - 1) throw new Error('回っている途中の値が perform の1つ前でない（' + sh.index + '／' + view().show.index + '）');
    if (!spin && sh !== null && JSON.stringify(sh) !== JSON.stringify(view().show)) throw new Error('止まっているのに描いている値が view.show と違う');
    return sh;
  }

  ui.registerSelfTest('show：出来の出た行の数が view.show.index と同じで、行の数が slots と同じ', function (ctx) {
    var sh = shown();
    var rows = ctx.root.querySelectorAll('.sh-list .sh-row');
    var sung = ctx.root.querySelectorAll('.sh-list .sh-row-grade[data-grade]');
    if (rows.length !== sh.slots.length) return '行が ' + rows.length + '（slots は ' + sh.slots.length + '）';
    if (sung.length !== sh.index) return '出来の出た行が ' + sung.length + '（index は ' + sh.index + '）';
    for (var i = 0; i < sh.index; i++) {
      var g = rows[i].querySelector('.sh-row-grade');
      if (g.textContent.indexOf(sh.slots[i].gradeLabel) !== 0 || g.textContent.indexOf('+' + sh.slots[i].score) < 0) return (i + 1) + '行目が「' + g.textContent + '」';
    }
    return { ok: true, detail: sung.length + '／' + rows.length + '行' };
  }, { screen: 'show' });

  // グラフの点の数え方：自局と他局3つの折れ線（polyline）の points の数が、どれも view.show.curve の数と同じ（curve が空なら線はない）
  ui.registerSelfTest('show：グラフの点の数が view.show.curve の数と同じ（4本の線のどれも）', function (ctx) {
    var sh = shown();
    var lines = ctx.root.querySelectorAll('.sh-svg polyline');
    if (!sh.curve.length) return lines.length === 0 || '点がないのに線がある';
    if (lines.length !== 1 + sh.rivals.length) return '線が ' + lines.length + '本';
    for (var i = 0; i < lines.length; i++) {
      var n = lines[i].getAttribute('points').trim().split(/\s+/).length;
      if (n !== sh.curve.length) return lines[i].getAttribute('data-line') + ' の点が ' + n + '（curve は ' + sh.curve.length + '）';
    }
    var legend = ctx.root.querySelectorAll('.sh-legend [data-legend]');
    if (legend.length !== 1 + sh.rivals.length) return '凡例が ' + legend.length + '個';
    return { ok: true, detail: lines.length + '本 × ' + sh.curve.length + '点' };
  }, { screen: 'show' });

  ui.registerSelfTest('show：いまの視聴率・ここまでの平均と目標（届いていなければ ＜）・組の得点が view と同じ。最後の組のあとの平均は結果と同じ', function (ctx) {
    var sh = shown();
    var r = ctx.root.querySelector('.sh-rating-num');
    if (!r || r.textContent !== ui.fmt.rating(sh.rating)) return '視聴率が「' + (r && r.textContent) + '」（' + sh.rating + '）';
    var line = ctx.root.querySelector('.sh-avg');
    var target = view().target;
    var want = '平均 ' + (sh.avg === null ? '—　' : ui.fmt.rating(sh.avg) + (sh.avg < target ? ' ＜ ' : ' ≧ ')) + '目標 ' + ui.fmt.rating(target);
    if (line.textContent.slice(-want.length) !== want) return '平均が「' + line.textContent + '」（' + want + '）';
    var q = line.getBoundingClientRect();
    var goal = line.querySelector('.sh-target').getBoundingClientRect();
    if (goal.right > q.right || goal.bottom > q.bottom || q.right > window.innerWidth || q.left < ctx.root.querySelector('.sh-title').getBoundingClientRect().right || q.height > 21) return '平均の行が入らない';
    if (sh.done) {
      var end = Dopa.engine.view(Dopa.engine.apply(ui.app.state, ui.findAction('proceed')).state).result;
      if (sh.avg !== end.avgRating) return '最後の組のあとの平均が ' + sh.avg + '（結果は ' + end.avgRating + '）';
    }
    var shu = ctx.root.querySelector('.sh-pts-shu');
    var gin = ctx.root.querySelector('.sh-pts-gin');
    if (!shu || !gin || shu.textContent !== String(sh.scores.shu) || gin.textContent !== String(sh.scores.gin)) return '得点が食い違う';
    return { ok: true, detail: ui.fmt.rating(sh.rating) + '、' + sh.scores.shu + '−' + sh.scores.gin };
  }, { screen: 'show' });

  // 結果を先に見せない（H-079 (3)）：次の組のリールを回したことにして描き、数が前のまま変わらないことを見る
  ui.registerSelfTest('show：次の組のリールが回っているあいだ、いまの視聴率と平均は前の数のまま（止まると view のとおり）', function (ctx) {
    if (view().show.done) return { ok: true, detail: '全員のあと' };
    var saved = ui.showRun.saved();
    var state = ui.app.state;
    var before = view().show;
    var nums = function () { return ui.T.text(ctx.root, '.sh-rating-num') + '／' + ui.T.text(ctx.root, '.sh-avg'); };
    try {
      ui.showRun.draw(null); // 見本 grade は回っている途中なので、止まった形から始める
      var was = nums();
      ui.app.state = Dopa.engine.apply(state, ui.findAction('perform')).state;
      var next = view().show;
      ui.showRun.draw({ index: before.index, singerId: next.slots[before.index].singerId, grade: next.slots[before.index].grade, before: { show: before }, mode: 'frozen', started: true, fresh: false, announced: false });
      if (nums() !== was) return '回っている途中に「' + was + '」が「' + nums() + '」に変わった';
      ui.showRun.draw(null);
      if (ui.T.text(ctx.root, '.sh-avg-num') !== ui.fmt.rating(next.avg)) return '止まったあとの平均が「' + nums() + '」（' + next.avg + '）';
      return { ok: true, detail: was + ' → ' + nums() };
    } finally {
      ui.app.state = state;
      ui.showRun.draw(saved);
    }
  }, { screen: 'show' });

  ui.registerSelfTest('show：全員のあとだけ「結果へ」（proceed）が出て、その前は止める・早送り', function (ctx) {
    var sh = view().show;
    var p = ctx.root.querySelector('[data-primary]');
    if (!p) return '主ボタンがない';
    if (sh.done) return (p.textContent === '結果へ' && !p.disabled && !!ui.findAction('proceed')) || '全員のあとなのに主ボタンが「' + p.textContent + '」';
    if (p.textContent === '結果へ') return 'まだ歌っていない組があるのに「結果へ」が出ている';
    return (!!ctx.root.querySelector('.sh-fast') && !ui.findAction('proceed')) || '早送りがない、か proceed が出せる';
  }, { screen: 'show' });

  // T-620（企画書15.3。docs/api.md 11.3 (r3) (b)。D-072 (k2)）：全員のあとで最後の組のリールが止まっていれば（勝ち組の発表）、知らせだけの
  // 画面（目印・「まもなく結果へ進む」の1行）。主ボタン「結果へ」は押せる（押せばすぐ）。歌っている途中と、最後の組のリールが回っている
  // 途中は目印がない（止める・早送り、または「結果へ」だけ）
  ui.registerSelfTest('show：全員のあと（発表の画面）だけ知らせだけの画面で「まもなく結果へ進む」、歌っている途中は止める', function (ctx) {
    var v = view();
    var st = ui.showRun.state().stage;
    var spin = !!(st && (st.mode === 'spin' || st.mode === 'frozen'));
    var want = v.show.done && !spin;
    var mark = !!ctx.root.querySelector('.screen[data-notice="hold"]');
    if (want !== !!(v.notice && v.notice.only) && !spin) return '全員のあと ' + v.show.done + ' と view の notice（' + JSON.stringify(v.notice) + '）が合わない';
    if (mark !== want) return '目印 ' + mark + '（全員のあと ' + v.show.done + '・リール ' + spin + '）';
    if (!want) return { ok: true, detail: v.show.done ? '最後の組のリールが回っている途中（待たない）' : '歌っている途中（' + v.show.index + '／' + v.show.total + '組。止める）' };
    var hint = ctx.root.querySelector('[data-notice-hint] .nt-text');
    if (!hint || hint.textContent !== ui.notice.text('show')) return '「' + ui.notice.text('show') + '」の1行がない';
    if (!ctx.root.querySelector('.sh-now.is-done') || !ctx.root.querySelector('.sh-score')) return '勝ち組の発表か組の得点が見えない';
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || p.disabled || p.textContent !== '結果へ') return '主ボタン「結果へ」が押せない';
    return { ok: true, detail: '全員のあと（' + v.show.winnerLabel + '）。知らせだけの画面' };
  }, { screen: 'show' });

  // T-620（宿題 H-064 (1)）：見本 legend は、伝説の名演が出た組の直後で、まだ歌う組がある（view.show.done が false）。金の光と札が出ている
  ui.registerSelfTest('show：見本 legend は伝説の名演の組の直後で、まだ歌う組があり、金の光と札が出ている', function (ctx) {
    if (!(ctx.params && ctx.params.screen === 'show' && ctx.params.preset === 'legend')) return { ok: true, detail: '見本 legend でない（見ない）' };
    var sh = view().show;
    if (sh.done) return '全員が歌い終わっている（伝説の名演が最後の組）';
    var slot = sh.slots[sh.index - 1];
    if (!slot || slot.grade !== Dopa.config.producer.legendGrade) return '直前の組が伝説の名演でない（' + (slot && slot.grade) + '）';
    var card = ctx.root.querySelector('.sh-now.grade-legend');
    var tag = ctx.root.querySelector('.sh-legend-tag');
    if (!card || !ctx.root.querySelector('.sh-legend-glow') || !tag || tag.textContent.indexOf(slot.gradeLabel) < 0) return '金の光か札がない';
    return { ok: true, detail: 'seed ' + ui.app.seed + '・' + sh.index + '／' + sh.total + '組目が' + slot.gradeLabel };
  }, { screen: 'show' });

  ui.registerSelfTest('show：いま歌った組（なければ次の組）の行が一覧の箱の中に見える', function (ctx) {
    var row = ctx.root.querySelector('.sh-row.current') || ctx.root.querySelector('.sh-row.next');
    if (!row) return shown().done || 'いまの組の行がない';
    var box = row.closest('.scroll').getBoundingClientRect();
    var r = row.getBoundingClientRect();
    return (r.top >= box.top - 1 && r.bottom <= box.bottom + 1) || '行が箱の外（' + Math.round(r.top) + '〜' + Math.round(r.bottom) + '、箱 ' + Math.round(box.top) + '〜' + Math.round(box.bottom) + '）';
  }, { screen: 'show' });

  // 差し戻し（回433）：高い画面では、次の組の名前を切らない（いちばん長い名前に替えても。入らなければトリ・大トリの札が次の行へ）
  ui.registerSelfTest('show：高い画面（700以上）では、次の組の名前がいちばん長い名前でも切れない', function (ctx) {
    var n = ctx.root.querySelector('.sh-next-name');
    if (!n || window.innerHeight < 700) return { ok: true, detail: n ? '低い画面（見ない）' : '次の組の行がない' };
    var cut = function () { return n.scrollWidth > n.clientWidth + 1; };
    if (cut()) return '「' + n.textContent + '」が切れている';
    var name = n.textContent;
    var long = view().singers.map(function (x) { return x.name; }).sort(function (a, b) { return b.length - a.length; })[0];
    n.textContent = long;
    var bad = cut();
    n.textContent = name;
    return !bad ? { ok: true, detail: name + '・' + long } : '「' + long + '」だと切れる';
  }, { screen: 'show' });

  ui.registerSelfTest('show：グラフと主ボタンが表示領域に見える', function (ctx) {
    return (inViewport(ctx.root.querySelector('.sh-plot')) && inViewport(ctx.root.querySelector('[data-primary]'))) || 'グラフか主ボタンが見えない';
  }, { screen: 'show' });

  // T-302（宿題 H-039 の (1)）：トリ・大トリの印が view.show.toriIndex・ootoriIndex の行にだけある（UI で位置を数えない）
  ui.registerSelfTest('show：トリ・大トリの印のある行が view.show.toriIndex・ootoriIndex の行', function (ctx) {
    var sh = view().show;
    if (typeof sh.ootoriIndex !== 'number') return 'view.show.ootoriIndex がない';
    var marks = ctx.root.querySelectorAll('.sh-list .sh-row-tori');
    var bad = [];
    var seen = {};
    for (var i = 0; i < marks.length; i++) {
      var idx = Number(marks[i].closest('.sh-row').getAttribute('data-index'));
      var want = idx === sh.ootoriIndex ? '大トリ' : idx === sh.toriIndex ? 'トリ' : null;
      if (marks[i].textContent !== want) bad.push((idx + 1) + '行目が「' + marks[i].textContent + '」');
      seen[marks[i].textContent] = idx;
    }
    if (seen['大トリ'] !== sh.ootoriIndex) bad.push('大トリの印が ' + seen['大トリ'] + ' の行（view は ' + sh.ootoriIndex + '）');
    if (sh.toriIndex !== null && seen['トリ'] !== sh.toriIndex) bad.push('トリの印が ' + seen['トリ'] + ' の行（view は ' + sh.toriIndex + '）');
    if (marks.length !== (sh.toriIndex === null ? 1 : 2)) bad.push('印が ' + marks.length + '個');
    // いま・次の組の札も、その組が toriIndex・ootoriIndex のときだけ印を出す
    var nextTag = ctx.root.querySelector('.sh-next-tori');
    var nextEl = ctx.root.querySelector('.sh-next');
    var ni = nextEl ? Number(nextEl.getAttribute('data-next')) : -1;
    var nextWant = ni >= 0 ? (ni === sh.ootoriIndex ? '大トリ' : ni === sh.toriIndex ? 'トリ' : null) : null;
    if (nextEl && ni !== (Number(ctx.root.querySelector('.sh-now').getAttribute('data-singing')) + 1)) bad.push('次の組の札が ' + ni + ' の組');
    if ((nextTag ? nextTag.textContent : null) !== nextWant) bad.push('次の組の印が「' + (nextTag && nextTag.textContent) + '」（' + nextWant + '）');
    // いま歌っている・歌った組の札：トリ・大トリなら大きく（is-tori・is-ootori）、ほかは付かない（T-407）
    var card = ctx.root.querySelector('.sh-now[data-singing]');
    if (card) {
      var ci = Number(card.getAttribute('data-singing'));
      var cw = ci === sh.ootoriIndex ? 'is-ootori' : ci === sh.toriIndex ? 'is-tori' : null;
      var has = card.classList.contains('is-ootori') ? 'is-ootori' : card.classList.contains('is-tori') ? 'is-tori' : null;
      if (has !== cw) bad.push('札の大きさが ' + has + '（' + cw + '）');
    }
    return bad.length ? bad.join('、') : { ok: true, detail: 'トリ ' + sh.toriIndex + '・大トリ ' + sh.ootoriIndex + '（' + sh.slots.length + '組）' };
  }, { screen: 'show' });

  // ---- T-711（位置の名前・今年の話題・イベント枠の効き目・最後の組の伝説の名演） ----
  ui.registerSelfTest('show：一覧の位置の名前と約束の枠の印、いまの組の札の位置の名前が view と同じ', function (ctx) {
    var sh = shown();
    var bad = slotMarks(ctx.root.querySelectorAll('.sh-list .sh-row'), sh.slots);
    if (bad) return bad;
    var card = ctx.root.querySelector('.sh-now[data-singing]');
    var i = card ? Number(card.getAttribute('data-singing')) : -1;
    var name = i >= 0 ? shortOf(sh.slots[i].slotKey) : null;
    if (name && card.querySelector('.sh-now-kicker').textContent.indexOf(name) < 0) return '札に「' + name + '」がない';
    return { ok: true, detail: i >= 0 ? (i + 1) + '組目 ' + (name || '（名前のない位置）') : '始まる前か全員のあと' };
  }, { screen: 'show' });

  ui.registerSelfTest('show：今年の話題の上乗せとイベント枠の効き目の印が view と同じ', function (ctx) {
    var sh = shown();
    var rows = ctx.root.querySelectorAll('.sh-list .sh-row');
    for (var i = 0; i < rows.length; i++) {
      if (!!rows[i].querySelector('[data-surged]') !== (sh.slots[i].surgedBoost > 0)) return (i + 1) + '番目の話題の印が違う';
      if (!!rows[i].querySelector('[data-fate="last"]') !== sh.slots[i].lastStage) return (i + 1) + '番目のラストステージの印が違う';
      if (!!rows[i].querySelector('[data-feature]') !== (sh.featureFit && i === sh.featureIndex)) return (i + 1) + '番目のイベント枠の印が違う';
    }
    var card = ctx.root.querySelector('.sh-now[data-singing]');
    var at = card ? Number(card.getAttribute('data-singing')) : -1;
    if (at < 0) return { ok: true, detail: '始まる前か全員のあと' };
    var hot = card.querySelector('[data-effect="surged"]');
    if ((hot ? hot.textContent.replace('話題 ', '') : null) !== (sh.slots[at].surgedBoost > 0 ? ui.fmt.points(sh.slots[at].surgedBoost) : null)) return '札の上乗せが「' + (hot && hot.textContent) + '」（' + sh.slots[at].surgedBoost + '）';
    // T-712：ラストステージの上乗せは show の値（曲順の画面の数と変わることがある）。札の見た目（明かり・「★ラスト」）も
    var last = card.querySelector('[data-effect="lastStage"]');
    if ((last ? last.textContent.replace('ラスト ', '') : null) !== (sh.slots[at].lastStage ? ui.fmt.points(sh.slots[at].lastStageBoost) : null)) return '札のラストステージの上乗せが「' + (last && last.textContent) + '」（' + sh.slots[at].lastStageBoost + '）';
    if (card.classList.contains('is-last') !== sh.slots[at].lastStage || !!card.querySelector('.sh-now-last') !== sh.slots[at].lastStage) return '札のラストステージの見た目が違う';
    if (!!card.querySelector('[data-effect="feature"]') !== (sh.featureFit && at === sh.featureIndex)) return '札のイベント枠の印が違う';
    return { ok: true, detail: (at + 1) + '組目の上乗せ ' + sh.slots[at].surgedBoost };
  }, { screen: 'show' });

  ui.registerSelfTest('show：番組の札「今年の話題」が先頭で、歌手の名前が切れない（入らない札は出さない）', function (ctx) {
    var sh = shown();
    var list = ctx.root.querySelectorAll('.sh-extras li');
    if (list.length !== sh.extras.length) return '札が ' + list.length + '（extras は ' + sh.extras.length + '）';
    var hot = sh.slots.filter(function (x) { return x.surgedBoost > 0; });
    // T-712：ラストステージの歌手がいれば、その札がさらに前（名前が切れない）
    var last = sh.slots.filter(function (x) { return x.lastStage; });
    var nameOf = function (x) { return findBy(view().singers, 'id', x.singerId).name; };
    if (last.length) {
      if (list[0].hidden || !list[0].classList.contains('last') || !last.every(function (x) { return list[0].textContent.indexOf(nameOf(x)) >= 0; })) return '先頭の札にラストステージの歌手がいない（' + list[0].textContent + '）';
      if (list[0].scrollWidth > list[0].clientWidth + 1) return '「' + list[0].textContent + '」が切れている';
      list = Array.prototype.slice.call(list, 1);
      if (!list.length || list[0].hidden) return { ok: true, detail: 'ラストステージの札だけ' }; // 低い画面は1段だけ
    }
    var seen = 0;
    for (var i = 0; i < list.length; i++) {
      if (list[i].hidden) continue;
      seen++;
      if (hot.length && i === 0 && list[i].scrollWidth > list[i].clientWidth + 1) return '「' + list[i].textContent + '」が切れている';
    }
    if (hot.length && (list[0].hidden || !hot.every(function (x) { return list[0].textContent.indexOf(findBy(view().singers, 'id', x.singerId).name) >= 0; }))) return '先頭の札に今年の話題の歌手がいない（' + list[0].textContent + '）';
    return { ok: true, detail: '出ている札 ' + seen + '／' + list.length + '・話題 ' + hot.length + '組' };
  }, { screen: 'show' });

  // 回440-1（e2e の差し戻し）：見本の歌手は名前が短く、札のはみ出しと名前の切れが見つからなかった。名簿のいちばん長い名前と、印の重なり
  // （ラスト＋★＋話題＋約束の枠から動いた＋伝説の名演）を全部の組に当てて描き、枠に入るかを見る（state は変えない）
  // 出演交渉の当たりの上乗せのうち、いちばん字が多い数（config.booking.tiers から。回455-1）
  var HIT_WIDEST = Dopa.config.booking.tiers.map(function (t) { return t.value; }).sort(function (a, b) { return String(b).length - String(a).length; })[0];
  function crowd(mix, at, spin) {
    var long = ui.longestNames();
    return function (v) {
      var sh = v.show;
      var ids = {};
      var legend = Dopa.config.grades.filter(function (g) { return g.key === Dopa.config.producer.legendGrade; })[0];
      sh.slots.forEach(function (x, i) {
        // 名前は、はじめの名簿の長い順と、デビューする歌手のいちばん長い名前
        ids[x.singerId] = i % 4 === 3 ? long.made : long.roster[i % 4];
        x.lastStage = mix.last;
        x.lastStageBoost = mix.last ? 8 : 0;
        x.surgedBoost = mix.hot ? 5 : 0;
        x.hitBoost = mix.hit ? HIT_WIDEST : 0; // T-718：出演交渉の当たり
        x.booked = mix.away && !x.slotKey ? Dopa.config.booking.slots[i % 6].key : x.booked;
        x.grade = i <= at ? legend.key : null;
        x.gradeLabel = i <= at ? legend.label : null;
        x.score = i <= at ? 12 : null;
      });
      v.singers.forEach(function (s) { if (ids[s.id]) s.name = ids[s.id]; });
      sh.featureFit = mix.fit;
      if (mix.fit) sh.featureIndex = at; // 効き目の印は、札に出ている組に付ける
      sh.index = spin ? at : at + 1;
      sh.done = false;
      var names = sh.slots.map(function (x) { return ids[x.singerId]; });
      var texts = Dopa.config.show.texts.extras;
      sh.extraItems = [];
      if (mix.last) sh.extraItems.push({ kind: 'lastStage', text: texts.lastStage.replace('{names}', names.slice(0, 4).join('・')), value: null });
      if (mix.hot) sh.extraItems.push({ kind: 'surged', text: texts.surged.replace('{names}', names.slice(4, 7).join('・')), value: null });
      if (mix.hit) sh.extraItems.push({ kind: 'hit', text: texts.hit.replace('{names}', names.slice(0, 6).join('・')), value: null });
      if (mix.last) sh.slots.forEach(function (x, i) { if (i > 3) x.lastStage = i === at; }); // 札に名前の出る4組と、いまの組
    };
  }
  var MIXES = [
    { last: true, hot: true, fit: true, away: true, hit: true, label: 'ラスト＋話題＋当たり＋★' },
    { last: false, hot: true, fit: true, away: true, hit: true, label: '話題＋当たり＋★' },
    { last: true, hot: true, fit: true, away: true, label: 'ラスト＋話題＋★' },
    { last: true, hot: false, fit: true, away: true, label: 'ラスト＋★' },
    { last: true, hot: false, fit: false, away: true, label: 'ラスト' },
    { last: false, hot: true, fit: true, away: true, label: '話題＋★' },
  ];
  // T-718（企画書16.8）：出演交渉で当たった歌手の曲順の行・本番の札に「当たり +○」、番組の顔ぶれに「出演交渉の当たり」
  function hitText(x) {
    return x.hitBoost > 0 ? '当たり +' + Math.round(x.hitBoost * 10) / 10 : null;
  }
  // 当たりの札のせいで名前が切れているか（札がなくても入らない、幅320のいちばん長い名前は数えない）
  function cutByChip(row) {
    var line = row.querySelector('.od-name-line');
    var name = line.querySelector('.od-name');
    if (!ui.textCut(name)) return false;
    var cls = line.className;
    var chip = line.querySelector('.sg-hit');
    line.className = 'od-name-line';
    chip.style.display = 'none';
    var alone = ui.textCut(name);
    chip.style.display = '';
    line.className = cls;
    return !alone;
  }
  ui.registerSelfTest('order：出演交渉で当たった歌手の行にだけ「当たり +○」があり、数が view.order の hitBoost と同じ。札のせいで名前が切れない', function (ctx) {
    var slots = view().order.slots;
    var n = 0;
    for (var i = 0; i < slots.length; i++) {
      var row = ctx.root.querySelector('.od-row[data-singer="' + slots[i].singerId + '"]');
      var chip = row.querySelectorAll('.sg-hit');
      if ((chip.length ? chip[0].textContent : null) !== hitText(slots[i]) || chip.length > 1) return (i + 1) + '番目の札が「' + (chip[0] && chip[0].textContent) + '」（' + hitText(slots[i]) + '）';
      if (!chip.length) continue;
      n++;
      if (!chip[0].getBoundingClientRect().width) return (i + 1) + '番目の当たりの札が見えない';
      if (cutByChip(row)) return (i + 1) + '番目の「' + row.querySelector('.od-name').textContent + '」が、当たりの札で切れている';
    }
    return { ok: true, detail: '当たり ' + n + '組' };
  }, { screen: 'order' });
  ui.registerSelfTest('show：札に出ている歌手が出演交渉で当たっていれば「当たり +○」があり、番組の顔ぶれに当たった歌手の名前がある（見本 hit では必ず）', function (ctx) {
    var sh = ui.showRun.shown();
    var card = ctx.root.querySelector('.sh-now');
    var chip = card.querySelector('.sg-hit');
    var name = card.querySelector('.sh-now-name[data-sname]');
    var cur = name ? sh.slots.filter(function (x) { return x.singerId === name.getAttribute('data-sname'); })[0] : null;
    if ((chip ? chip.textContent : null) !== (cur ? hitText(cur) : null)) return '札の当たりが「' + (chip && chip.textContent) + '」（' + (cur && hitText(cur)) + '）';
    if (ctx.params && ctx.params.preset === 'hit' && !chip) return '見本 hit なのに、当たりの札がない';
    // 一覧の行：当たった歌手の行にだけ、同じ数の札が見えている
    var row = sh.slots.map(function (x) {
      var c = ctx.root.querySelector('.sh-row[data-singer="' + x.singerId + '"] .sg-hit');
      return (c ? c.textContent : null) === hitText(x) && (!c || c.getBoundingClientRect().width > 0) ? null : x.singerId;
    }).filter(Boolean)[0];
    if (row) return '一覧の行（' + row + '）の当たりの札が、view の hitBoost と違うか見えない';
    var names = sh.slots.filter(function (x) { return x.hitBoost > 0; }).map(function (x) { return view().singers.filter(function (s) { return s.id === x.singerId; })[0].name; });
    var li = ctx.root.querySelector('.sh-extras .hit');
    if (!!li !== names.length > 0) return '番組の顔ぶれの当たりの札が ' + !!li + '（当たり ' + names.length + '組）';
    if (li && (li.hidden || li.innerText.indexOf('当たり') < 0 || li.hasAttribute('aria-label') && li.innerText !== '当たり ' + names.length + '組' || li.getBoundingClientRect().bottom > ctx.root.querySelector('.actions').getBoundingClientRect().top)) return '番組の顔ぶれの当たりの札が見えない';
    if (li && !names.every(function (x) { return (li.getAttribute('aria-label') || li.textContent).indexOf(x) >= 0; })) return '番組の顔ぶれに、当たった歌手がそろっていない（' + li.textContent + '）';
    return { ok: true, detail: '当たり ' + names.length + '組' };
  }, { screen: 'show' });

  // 札と一覧と番組の札の形を見る。悪ければその文
  function crowdProblem(root, mix) {
    var card = root.querySelector('.sh-now');
    var body = card.querySelector('.sh-now-body').getBoundingClientRect();
    var lines = card.querySelectorAll('.sh-now-kicker, .sh-now-intro, .sh-legend-tag');
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].scrollWidth > lines[i].clientWidth + 1) return '札の「' + lines[i].innerText.replace(/\s+/g, ' ') + '」が枠からはみ出す（' + lines[i].scrollWidth + ' > ' + lines[i].clientWidth + '）';
      if (lines[i].getBoundingClientRect().right > body.right + 1) return '札の行が枠の外';
    }
    var word = function (sel) { var n = card.querySelector(sel); return n && n.getClientRects().length ? n.innerText : ''; };
    if (mix.last && (word('.sh-now-last').indexOf('★ラスト') !== 0 || word('[data-effect="lastStage"]').indexOf('+8.0') < 0)) return '札に「★ラスト」か上乗せが見えない';
    if (mix.hit && word('.sg-hit').replace(/\s/g, '').indexOf('当') !== 0 || mix.hit && word('.sg-hit').indexOf('+' + HIT_WIDEST) < 0) return '札に「当たり +' + HIT_WIDEST + '」が見えない（' + word('.sg-hit') + '）';
    if (mix.fit && word('[data-effect="feature"]').indexOf('★') !== 0) return '札に「★」が見えない';
    var rows = root.querySelectorAll('.sh-row');
    var wide = window.innerWidth >= ui.LIST_FULL_MIN_W;
    for (var k = 0; k < rows.length; k++) {
      var name = rows[k].querySelector('.sh-row-name');
      if (wide && ui.textCut(name)) return (k + 1) + '行目の「' + name.textContent + '」が切れている（' + rows[k].innerText.replace(/\s+/g, ' ') + '）';
      var box = rows[k].getBoundingClientRect();
      var last = rows[k].querySelector('[data-fate="last"]');
      if (last && !last.getClientRects().length) return (k + 1) + '行目の「ラスト」が見えない';
      var chip = rows[k].querySelector('.sg-hit');
      if (!!mix.hit !== !!chip || chip && chip.innerText.replace(/\s/g, '').replace('当たり', '当') !== '当+' + HIT_WIDEST) return (k + 1) + '行目の当たりの札が「' + (chip && chip.innerText) + '」';
      var marks = rows[k].querySelectorAll('.sg-hit, .sg-surged, .fit-chip, .sg-fate, .sg-booked, .sh-row-grade');
      for (var m = 0; m < marks.length; m++) {
        var r = marks[m].getBoundingClientRect();
        // 省いてよいのは、ラストステージの行と幅320の当たりの行の★・話題（上の札に出る）と、幅320の約束の枠の札だけ
        if (!r.width && !((last || !wide && mix.hit) && (marks[m].classList.contains('sg-surged') || marks[m].classList.contains('fit-chip'))) && !(marks[m].classList.contains('sg-booked') && !wide)) return (k + 1) + '行目の「' + marks[m].textContent + '」が見えない';
        if (r.width && (r.right > box.right + 1 || r.left < name.getBoundingClientRect().left && r.top < name.getBoundingClientRect().bottom - 2)) return (k + 1) + '行目の「' + marks[m].textContent + '」が枠の外か名前の上';
      }
    }
    return extrasProblem(root);
  }
  // 番組の札の中の歌手の名前が、途中で折れていない・切れていない。名前は1つずつ折れない箱に入り、札そのものは折れる
  // （折れない札に wbr を置く形は WebKit で折れなかった。Chrome だけで見ても分かるように、形も見る。回440-2）
  function extrasProblem(root) {
    var chips = root.querySelectorAll('.sh-extras .hot');
    var names = view().singers.map(function (x) { return x.name; });
    for (var i = 0; i < chips.length; i++) {
      if (chips[i].hidden) continue;
      if (chips[i].scrollWidth > chips[i].clientWidth + 1) return '番組の札が横に切れている（' + chips[i].textContent + '）';
      if (getComputedStyle(chips[i]).whiteSpace !== 'normal') return '番組の札が折れない字になっている（' + chips[i].textContent + '）';
      var nodes = document.createTreeWalker(chips[i], 4);
      for (var t = nodes.nextNode(); t; t = nodes.nextNode()) {
        for (var n = 0; n < names.length; n++) {
          var at = t.nodeValue.indexOf(names[n]);
          if (at < 0) continue;
          var box = getComputedStyle(t.parentElement);
          if (names.indexOf(t.nodeValue.replace(/・$/, '')) < 0 || box.display !== 'inline-block' || box.whiteSpace !== 'nowrap') return '番組の札の「' + names[n] + '」が1人ずつの折れない箱に入っていない';
          var g = document.createRange();
          g.setStart(t, at);
          g.setEnd(t, at + names[n].length);
          var tops = Array.prototype.map.call(g.getClientRects(), function (q) { return Math.round(q.top); });
          if (tops.some(function (y) { return y !== tops[0]; })) return '番組の札の「' + names[n] + '」が名前の途中で折れている';
        }
      }
    }
    return null;
  }
  ui.registerSelfTest('show：いちばん長い名前と印の重なり（ラスト＋★＋話題＋伝説の名演）でも、札が枠に入り、一覧の名前（幅340以上）が切れず、番組の札は名前の途中で折れない', function (ctx) {
    var own = extrasProblem(ctx.root);
    if (own) return own;
    var saved = ui.showRun.saved();
    var total = view().show.slots.length;
    var drawn = 0;
    try {
      for (var m = 0; m < MIXES.length; m++) {
        for (var at = 0; at < total; at++) {
          for (var spin = 0; spin < 2; spin++) {
            var bad = ui.withView(crowd(MIXES[m], at, !!spin), function () {
              var v = view();
              var x = v.show.slots[at];
              ui.showRun.draw(spin ? { index: at, singerId: x.singerId, grade: Dopa.config.producer.legendGrade, before: v, mode: 'frozen', started: true, fresh: false, announced: false } : null);
              return crowdProblem(ctx.root, MIXES[m]);
            });
            if (bad) return (at + 1) + '組目' + (spin ? '（リール中）' : '') + '・' + MIXES[m].label + '：' + bad;
            drawn++;
          }
        }
      }
    } finally {
      ui.showRun.draw(saved);
    }
    return { ok: true, detail: drawn + '通り' };
  }, { screen: 'show' });

  // T-407 の完了条件2：最後の組の伝説の名演でも金の飾りが出る（全員のあとの勝ち組の札に、光と「★伝説の名演★ 歌手」）
  ui.registerSelfTest('show：全員のあとの札の金の飾りは、最後の組が伝説の名演のときだけ', function (ctx) {
    var card = ctx.root.querySelector('.sh-now.is-done');
    if (!card) return { ok: true, detail: '全員のあとでない' };
    var last = view().show.slots[view().show.slots.length - 1];
    var want = last.grade === Dopa.config.producer.legendGrade;
    var tag = card.querySelector('.sh-legend-tag');
    if (card.classList.contains('grade-legend') !== want || !!card.querySelector('.sh-legend-glow') !== want || !!tag !== want) return '金の飾りが ' + !!tag + '（最後の組は ' + last.gradeLabel + '）';
    if (want && (tag.textContent.indexOf(last.gradeLabel) < 0 || tag.textContent.indexOf(findBy(view().singers, 'id', last.singerId).name) < 0)) return '札の字が「' + tag.textContent + '」';
    return { ok: true, detail: '最後の組は ' + last.gradeLabel };
  }, { screen: 'show' });

  // ---- T-407（本番の演出） ----
  function plotBox(ctx) {
    var p = ctx.root.querySelector('.sh-plot');
    return p ? p.getBoundingClientRect() : null;
  }

  ui.registerSelfTest('show：目標の線が1本で、高さが view.target の位置', function (ctx) {
    var v = view();
    var goals = ctx.root.querySelectorAll('.sh-plot .sh-goal');
    if (goals.length !== 1) return '目標の線が ' + goals.length + '本';
    if (Number(goals[0].getAttribute('data-target')) !== v.target) return '目標の線の値が ' + goals[0].getAttribute('data-target') + '（view は ' + v.target + '）';
    var b = plotBox(ctx);
    var rg = ui.showRun.chartRange();
    var want = b.top + ((rg.hi - v.target) / (rg.hi - rg.lo)) * b.height;
    var got = goals[0].getBoundingClientRect().top;
    return Math.abs(got - want) <= 1.5 || '目標の線が ' + got.toFixed(1) + 'px（' + want.toFixed(1) + 'px のはず）';
  }, { screen: 'show' });

  // T-726：いちばん高い数字（config.show.clamp の上限）の年でも線が枠からはみ出さず、ふつうの年は縦の幅の広い目盛りにする（平らに見えない）
  ui.registerSelfTest('show：グラフの縦の幅に、線と目標が全部入る（視聴率の上限でも）。目盛りの字が重ならない', function (ctx) {
    var saved = ui.showRun.saved();
    var look = function () {
      var b = plotBox(ctx);
      var rg = ui.showRun.chartRange();
      var sh = ui.showRun.shown();
      var all = [view().target];
      sh.curve.forEach(function (c) { all.push(c.us, c.r1, c.r2, c.r3); });
      if (Math.min.apply(null, all) < rg.lo || Math.max.apply(null, all) > rg.hi) return '線が ' + rg.lo + '〜' + rg.hi + '% に入らない';
      var pts = Array.prototype.map.call(ctx.root.querySelectorAll('.sh-plot polyline'), function (p) { return p.getAttribute('points').split(' '); }).reduce(function (a, x) { return a.concat(x); }, []);
      if (pts.some(function (p) { var y = Number(p.split(',')[1]); return y < 0 || y > 600; })) return '線が枠の外';
      var labs = Array.prototype.map.call(ctx.root.querySelectorAll('.sh-ylab'), function (n) { return n.getBoundingClientRect(); });
      if (labs.length < 2) return '目盛りが ' + labs.length + '本';
      for (var i = 0; i < labs.length; i++) {
        if (labs[i].top < b.top - 7 || labs[i].bottom > b.bottom + 7) return '目盛りの字が枠の外';
        if (i && labs[i].bottom > labs[i - 1].top + 0.5) return '目盛りの字が重なる';
      }
      return null;
    };
    var bad = look();
    if (bad) return bad;
    var usual = ui.showRun.chartRange();
    try {
      bad = ui.withView(function (v) {
        var max = Dopa.config.show.clamp[1];
        if (!v.show.curve.length) v.show.curve = [{ minute: Dopa.config.show.start, us: 30, r1: 20, r2: 15, r3: 15 }];
        v.show.curve.forEach(function (c, i) { if (i % 2) c.us = max; });
        v.show.curve[v.show.curve.length - 1].us = max;
      }, function () {
        ui.showRun.draw(null);
        return look();
      });
    } finally {
      ui.showRun.draw(saved);
    }
    return bad ? '上限の年：' + bad : { ok: true, detail: usual.lo + '〜' + usual.hi + '%' };
  }, { screen: 'show' });

  // T-726：番組全体への上乗せ（空気に合う・去年と同じ・○組以上・司会の当たり外れ）が、放送の前の札と番組の顔ぶれに、view の文のとおり出る。
  // 当たり外れのある司会の年は、放送の前の札の名前の場所に大きく出る。いちばん多い組み合わせも、札からはみ出さずに入る
  ui.registerSelfTest('show：番組全体への上乗せの札が view.show.extraItems と同じで、放送の前の札に大きく出る（司会の当たり・外れも）', function (ctx) {
    var saved = ui.showRun.saved();
    var tx = Dopa.config.show.texts.extras;
    var P = Dopa.config.plan;
    var fill = Dopa.calendar.fill;
    var look = function () {
      var sh = ui.showRun.shown();
      var list = ui.showEffects(sh.extraItems);
      var lis = Array.prototype.map.call(ctx.root.querySelectorAll('.sh-extras [data-effect-kind]'), function (n) { return n.getAttribute('aria-label'); });
      if (lis.join('|') !== list.map(function (x) { return x.text; }).join('|')) return '番組の顔ぶれの上乗せが「' + lis.join('|') + '」';
      var card = ctx.root.querySelector('.sh-now');
      if (!card.classList.contains('is-open')) return null;
      var got = Array.prototype.map.call(card.querySelectorAll('[data-effect-kind]'), function (n) { return n.getAttribute('data-effect-kind') + n.querySelector('strong').textContent; }).sort().join('|');
      if (got !== list.map(function (x) { return x.kind + x.value; }).sort().join('|')) return '放送の前の札が「' + got + '」';
      var q = card.getBoundingClientRect();
      var bad = Array.prototype.filter.call(card.querySelectorAll('.sh-now-body > *, .fx-chip'), function (n) { var r = n.getBoundingClientRect(); return r.right > q.right + 1 || r.bottom > q.bottom + 1 || n.scrollWidth > n.clientWidth + 1; })[0];
      return bad ? '「' + bad.textContent + '」が札からはみ出す' : null;
    };
    var bad = look();
    if (bad) return bad;
    var roll = P.hosts.reduce(function (a, h) { return a || h.rules.filter(function (r) { return r.kind === 'roll'; })[0]; }, null);
    var who = P.hosts.filter(function (h) { return h.rules.indexOf(roll) >= 0; })[0].short;
    var hits = P.themes.reduce(function (a, t) { return a || t.rules.filter(function (r) { return r.kind === 'hits'; })[0]; }, null);
    var rest = [
      { kind: 'air', text: fill(tx.air, { value: P.bonus.air }), value: P.bonus.air },
      { kind: 'repeat', text: fill(tx.repeat, { value: -P.bonus.repeat }), value: P.bonus.repeat },
      { kind: 'hits', text: fill(tx.hits, { need: hits.atLeast, value: hits.value }), value: hits.value },
    ];
    try {
      [
        { kind: 'roll', text: fill(tx.roll, { host: who, value: roll.hit }), value: roll.hit },
        { kind: 'roll', text: fill(tx.rollMiss, { host: who, value: -roll.miss }), value: roll.miss },
      ].forEach(function (first) {
        bad = bad || ui.withView(function (v) {
          v.show.index = 0;
          v.show.done = false;
          v.show.curve = [];
          v.show.extraItems = rest.concat(first);
        }, function () {
          ui.showRun.draw(null);
          var main = ctx.root.querySelector('.sh-open-roll');
          if (!main || main.querySelector('strong').textContent !== ui.signed(first.value)) return first.text + ' が大きく出ない';
          var list = ctx.root.querySelector('.sh-list').getBoundingClientRect();
          return look() || (list.height < 40 ? '出来の一覧が ' + Math.round(list.height) + 'px' : null);
        });
      });
    } finally {
      ui.showRun.draw(saved);
    }
    return bad || { ok: true, detail: ui.showEffects(ui.showRun.shown().extraItems).map(function (x) { return x.label + ' ' + x.value; }).join('・') || '上乗せなし' };
  }, { screen: 'show' });

  ui.registerSelfTest('show：急な話の印は view.show.guestAt があるときだけ、その時刻の位置', function (ctx) {
    var g = view().show.guestAt;
    var marks = ctx.root.querySelectorAll('.sh-plot .sh-guest');
    if (!g) return marks.length === 0 || 'guestAt が null なのに印がある';
    if (marks.length !== 1) return '印が ' + marks.length + '個（guestAt ' + g.timeLabel + '）';
    if (Number(marks[0].getAttribute('data-guest')) !== g.time) return '印の時刻が ' + marks[0].getAttribute('data-guest') + '（' + g.time + '）';
    var cfg = Dopa.config.show;
    var b = plotBox(ctx);
    var want = b.left + ((g.time - cfg.start) / (cfg.end - cfg.start)) * b.width;
    var got = marks[0].getBoundingClientRect().left;
    return Math.abs(got - want) <= 1.5 || '印が ' + got.toFixed(1) + 'px（' + want.toFixed(1) + 'px のはず）';
  }, { screen: 'show' });

  ui.registerSelfTest('show：札の出来の字が view.show.slots[].gradeLabel（回っている途中はリール）', function (ctx) {
    var sh = view().show;
    var st = ui.showRun.state().stage;
    var card = ctx.root.querySelector('.sh-now');
    var reel = card.querySelector('.reel');
    if (st && (st.mode === 'spin' || st.mode === 'frozen')) {
      if (!reel || reel.getAttribute('data-reel') !== 'spinning') return '回っている途中なのにリールがない';
      if (Number(card.getAttribute('data-singing')) !== st.index) return 'リールの札が ' + card.getAttribute('data-singing') + ' の組（' + st.index + '）';
      if (sh.slots[st.index].grade !== st.grade) return '止まる出来が view と違う';
      return { ok: true, detail: (st.index + 1) + '組目が回っている途中（止まる字 ' + sh.slots[st.index].gradeLabel + '）' };
    }
    if (reel) return '止まっているのにリールがある';
    if (card.classList.contains('is-done') || card.classList.contains('is-open')) return { ok: true, detail: card.classList.contains('is-done') ? '全員のあと' : '始まる前' };
    var i = Number(card.getAttribute('data-singing'));
    var g = card.querySelector('.sh-grade');
    var slot = sh.slots[i];
    if (!g || !slot || g.textContent !== slot.gradeLabel || g.getAttribute('data-grade') !== slot.grade) return '出来の字が「' + (g && g.textContent) + '」（' + (slot && slot.gradeLabel) + '）';
    var legend = card.classList.contains('grade-legend');
    if (legend !== (slot.grade === Dopa.config.producer.legendGrade)) return '伝説の名演の飾りが ' + legend;
    return { ok: true, detail: (i + 1) + '組目 ' + slot.gradeLabel };
  }, { screen: 'show' });

  // T-503（H-052 (4)）：勝ち組の発表は view.show.winner・winnerLabel で描く（イベントを覚えない）。showEnded のイベントが手元にあれば、
  // それとも同じ。見本 show:done（イベントなしの描き直しでも出る）で効く
  ui.registerSelfTest('show：全員のあとの勝ち組の発表が view.show.winner・winnerLabel（showEnded があればそれとも同じ）', function (ctx) {
    var sh = view().show;
    var st = ui.showRun.state().stage;
    var card = ctx.root.querySelector('.sh-now.is-done');
    if (!sh.done || (st && (st.mode === 'spin' || st.mode === 'frozen'))) return !card || 'まだ発表の前なのに発表が出ている';
    if (!card) return '全員のあとなのに発表がない';
    if (!sh.winner || !sh.winnerLabel) return '全員のあとなのに view.show.winner・winnerLabel がない（' + sh.winner + '）';
    var w = card.getAttribute('data-winner');
    var name = card.querySelector('.sh-winner');
    if (w !== sh.winner) return '勝ち組が ' + w + '（view.show.winner ' + sh.winner + '）';
    if (!name || name.textContent !== sh.winnerLabel) return '発表の字が「' + (name && name.textContent) + '」（winnerLabel「' + sh.winnerLabel + '」）';
    var ev = null;
    (ui.app.events || []).forEach(function (e) { if (e.type === 'showEnded') ev = e; });
    if (ev && ev.winner !== sh.winner) return 'showEnded.winner（' + ev.winner + '）と view.show.winner（' + sh.winner + '）が違う';
    return { ok: true, detail: sh.winnerLabel + (ev ? '（showEnded と同じ）' : '（イベントなし）') };
  }, { screen: 'show' });

  // T-503 の完了条件1：見本 show:guest は、急な話の時刻（view.show.guestAt）があり、自局の線がその時刻を越えたところ。
  // 印は1つで、横の位置が自局の線の guestAt.time の点（SVG の点の x を枠の幅で読む）と同じ
  ui.registerSelfTest('show：見本 guest の急な話の印が1つで、線の guestAt.time の点と同じ横の位置', function (ctx) {
    if (!(ctx.params && ctx.params.preset === 'guest')) return { ok: true, detail: '見本 guest でない（見ない）' };
    var sh = view().show;
    var g = sh.guestAt;
    if (!g) return '見本 guest なのに view.show.guestAt が null';
    if (sh.done) return '見本 guest が全員のあと';
    var at = -1;
    sh.curve.forEach(function (c, i) { if (c.minute === g.time) at = i; });
    if (at < 0 || at === sh.curve.length - 1) return '自局の線が急な話の時刻（' + g.timeLabel + '）を越えていない';
    var marks = ctx.root.querySelectorAll('.sh-plot .sh-guest');
    if (marks.length !== 1) return '印が ' + marks.length + '個';
    var line = ctx.root.querySelector('.sh-svg polyline[data-line="us"]');
    var svg = ctx.root.querySelector('.sh-svg');
    if (!line || !svg) return '自局の線がない';
    var pts = (line.getAttribute('points') || '').split(' ');
    if (pts.length !== sh.curve.length) return '線の点が ' + pts.length + '個（curve ' + sh.curve.length + '）';
    var vb = svg.viewBox && svg.viewBox.baseVal;
    var r = svg.getBoundingClientRect();
    if (!vb || !vb.width) return 'SVG の viewBox が読めない';
    var want = r.left + (Number(pts[at].split(',')[0]) / vb.width) * r.width;
    var got = marks[0].getBoundingClientRect().left;
    return Math.abs(got - want) <= 1.5 ? { ok: true, detail: g.timeLabel + '（' + (at + 1) + '点目）の位置 ' + got.toFixed(1) + 'px' } : '印が ' + got.toFixed(1) + 'px（線の点は ' + want.toFixed(1) + 'px）';
  }, { screen: 'show' });

  // T-615（企画書15.7・16.5）：本番の1組の曲の中身（音は鳴らさない）
  ui.registerSelfTest('show：1組の曲は、早送りでも前半とサビの両方が入って待ちの秒数に収まり、派手な出番ほど音が多い。サビの前は出来で変わらない', function () {
    var t = Dopa.config.timing;
    var stages = [{ grade: 'good' }, { grade: 'great' }, { grade: 'great', hit: true }, { grade: Dopa.config.producer.legendGrade, ootori: true, last: true, hit: true }];
    var bad = [];
    var latest = 0;
    view().singers.forEach(function (x) {
      [1, t.fastForward].forEach(function (speed) {
        var seconds = t.perform / speed;
        var before = null;
        var lead = null;
        stages.forEach(function (stage, lift) {
          var a = ui.music.arrange(x.genre, x.tune, { id: x.id, seconds: seconds, drop: t.gradeSpin / speed, stage: stage });
          var name = x.id + '（×' + speed + '・段' + lift + '）';
          var all = a.notes.concat(a.backing, a.drums, a.extras);
          var head = JSON.stringify([a.notes, a.backing, a.drums].map(function (list) { return list.filter(function (n) { return n.t < a.chorusAt; }); }));
          var tune = a.notes.filter(function (n) { return n.t >= a.chorusAt; }).length;
          if (a.lift !== lift) bad.push(name + ' の段が ' + a.lift);
          if (!tune || tune === a.notes.length || a.chorusAt > seconds / 2) bad.push(name + ' の前半かサビがない（サビ ' + a.chorusAt + '秒から）');
          if (all.some(function (n) { return n.t < 0 || n.t + (n.d || 0) > seconds + 0.001; })) bad.push(name + ' の音が ' + seconds + '秒に収まらない');
          if (lead !== null && head !== lead) bad.push(name + ' のサビの前が出来で変わる');
          if (before !== null && a.extras.length <= before) bad.push(name + ' で足す音が増えない');
          lead = head;
          before = a.extras.length;
          latest = Math.max(latest, a.chorusAt / seconds);
        });
      });
    });
    return bad.length ? bad.slice(0, 5).join('、') : { ok: true, detail: view().singers.length + '組、サビは遅くとも ' + Math.round(latest * 100) + '% のところから' };
  }, { screen: 'show' });

  ui.registerSelfTest('show：見本と ?screen= では音を求めず振動させない（AudioContext を作らず、曲も鳴らない）', function () {
    if (!ui.still) return { ok: true, detail: '遊んでいるとき（見ない）' };
    var played = ui.sound.log.filter(function (x) { return x.played; }).length;
    var buzzed = ui.vibe.log.filter(function (x) { return x.done; }).length;
    if (played || buzzed) return '音 ' + played + '・振動 ' + buzzed;
    if (ui.sound.created()) return 'AudioContext を作った';
    if (ui.music.playing()) return '曲が鳴っている';
    return ui.motion.log.filter(function (x) { return x.name === 'reel:grade'; }).length === 0 || '見本で出来のリールを回した';
  }, { screen: 'show' });

  ui.registerSelfTest('show：見本と ?screen= では自動の進みが止まっている', function () {
    if (!ui.still) return { ok: true, detail: '遊んでいるとき（見ない）' };
    var s = ui.showRun.state();
    return (s.paused && !s.ticking) || 'タイマーが動いている';
  }, { screen: 'show' });
})();
