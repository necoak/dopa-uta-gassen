// 画面 booking（声がけ会議。T-709）の自己テスト。検査用の1枚 dist/index.test.html にだけ入る。
// 歌手の印・「i」・シートの確かめ（6U2・6U4）は selftest-singer.js（SCREENS に booking）が見る。
// 操作を出す項目は、終わったら state と面を元に戻す
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var ON = { screen: 'booking' };
  var SHORT_H = 560; // 6つの枠が箱を送らずに全部見える高さの下限（6U3）

  function view() {
    return Dopa.engine.view(ui.app.state);
  }
  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }
  function mode(root) {
    var s = root.querySelector('.screen.booking');
    return s ? s.getAttribute('data-mode') : null;
  }
  function sheetOpen(root) {
    return !!root.querySelector('.sg-sheet-wrap');
  }
  function num(v) {
    return ui.fmt.money(v).replace(/億円$/, '');
  }
  function cost(x) {
    return num(x.deposit) + '＋' + num(x.rest);
  }
  // fn を走らせ、state・イベント・面を元に戻す（見本 info はシートも開き直す）
  function restoring(ctx, fn) {
    var state = ui.app.state;
    var events = ui.app.events;
    var slot = ui.bookingFace.slot();
    var sheet = ui.singerInfo.openId();
    try {
      return fn();
    } finally {
      ui.app.state = state;
      ui.app.events = events;
      ui.bookingFace.open(slot);
      if (sheet) ui.singerInfo.open(sheet);
    }
  }
  function slotBtn(root, key) {
    return root.querySelector('[data-slot="' + key + '"]');
  }
  function draft() {
    return JSON.stringify(ui.app.state.booking.draft);
  }
  // 面を出した時刻から ms あとに指で押したことにする（時刻を待たない）
  function tapAt(node, ms) {
    var e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
    Object.defineProperty(e, 'timeStamp', { value: ui.bookingFace.shownAt() + ms });
    node.dispatchEvent(e);
  }

  ui.registerSelfTest('booking：主ボタン「決めて先へ」がいちばん下にあり、押せる（シートを開いているあいだは押せない）', function (ctx) {
    var b = ctx.root.querySelector('.screen.booking [data-primary]');
    if (!b || b.textContent !== '決めて先へ') return '主ボタンが「決めて先へ」でない';
    if (b.hasAttribute('data-confirm') !== view().booking.breaks.length > 0) return '主ボタンの2回押しの印が ' + b.hasAttribute('data-confirm') + '（降りる社 ' + view().booking.breaks.length + '）'; // T-714
    if (b.disabled !== sheetOpen(ctx.root)) return '主ボタンの押せる／押せないが違う（シート ' + sheetOpen(ctx.root) + '）';
    var bottom = b.getBoundingClientRect().bottom;
    var all = ctx.root.querySelectorAll('.screen.booking button');
    for (var i = 0; i < all.length; i++) {
      if (all[i] === b || all[i].closest('.scroll')) continue;
      if (all[i].getBoundingClientRect().bottom >= bottom - 1) return '主ボタンより下に「' + all[i].textContent + '」がある';
    }
    return { ok: true, detail: sheetOpen(ctx.root) ? 'シートの裏で押せない' : '押せる' };
  }, ON);

  ui.registerSelfTest('booking：枠のボタンが6つで、並び・名前・歌手・額（声がけ料＋残り）が view.booking.slots と同じ', function (ctx) {
    var v = view();
    var slots = v.booking.slots;
    var btns = ctx.root.querySelectorAll('[data-slot]');
    if (btns.length !== slots.length || slots.length !== 6) return '枠のボタンが ' + btns.length + '（view は ' + slots.length + '）';
    for (var i = 0; i < slots.length; i++) {
      if (btns[i].getAttribute('data-slot') !== slots[i].key) return (i + 1) + '番目の枠が ' + btns[i].getAttribute('data-slot');
      if (btns[i].textContent.indexOf(slots[i].short) < 0) return slots[i].key + ' の名前がない';
      if (mode(ctx.root) !== 'slots') continue;
      var name = btns[i].querySelector('[data-sname]');
      if ((name ? name.getAttribute('data-sname') : null) !== slots[i].singerId) return slots[i].key + ' の歌手が ' + (name && name.getAttribute('data-sname')) + '（view は ' + slots[i].singerId + '）';
      if (btns[i].textContent.indexOf(slots[i].index + '番目') < 0) return slots[i].key + ' の位置がない';
      var c = btns[i].querySelector('[data-cost]');
      if (slots[i].singerId ? !c || c.textContent !== cost(slots[i]) : !!c) return slots[i].key + ' の額が「' + (c && c.textContent) + '」';
    }
    return { ok: true, detail: mode(ctx.root) + '：' + slots.filter(function (x) { return x.singerId; }).length + '組' };
  }, ON);

  ui.registerSelfTest('booking：合計（声がけ料・残り）と両方引いた残りが view と同じで、予算を超えるときだけケチ進行の注意が出る', function (ctx) {
    var b = view().booking;
    var text = function (sel) { var n = ctx.root.querySelector(sel + ' .bk-total-num'); return n ? n.textContent : null; };
    if (text('.bk-deposit') !== ui.fmt.money(b.totals.deposit)) return 'いま払う額が ' + text('.bk-deposit');
    if (text('.bk-rest') !== ui.fmt.money(b.totals.rest)) return '発表で払う額が ' + text('.bk-rest');
    if (text('.bk-after') !== ui.fmt.money(b.leftAfterBreaks)) return '残りが ' + text('.bk-after');
    var over = ctx.root.querySelector('[data-over]');
    // T-714：降りる社があるときは、降りる社の箱（.br）の中で言う（箱は1つだけ）
    if (b.breaks.length) over = ctx.root.querySelector('.br .br-cut');
    if (b.breaks.length && ctx.root.querySelector('[data-over]')) return '注意が2つ出ている';
    if (!!over !== b.leftAfterBreaks < 0) return '注意の出方が leftAfterBreaks（' + b.leftAfterBreaks + '）と違う';
    if (over && over.textContent.indexOf('ケチ進行') < 0) return '注意に「ケチ進行」がない';
    return { ok: true, detail: text('.bk-deposit') + '・' + text('.bk-rest') + '・' + text('.bk-after') + (over ? '（注意あり）' : '') };
  }, ON);

  // T-710（H-068 (3)・D-078 (4)）：どちらの面にも額の読み方の見出しが1つあり、枠の意味の一言は view の slots[].note
  ui.registerSelfTest('booking：2つの面のどちらにも額の見出し（いま＋発表（億円））があり、枠を押した面の一言が view の note と同じ', function (ctx) {
    return restoring(ctx, function () {
      var slots = view().booking.slots;
      for (var i = -1; i < slots.length; i++) {
        ui.bookingFace.open(i < 0 ? null : slots[i].key);
        var h = ctx.root.querySelectorAll('.bk-cols-cost');
        if (h.length !== 1 || h[0].textContent !== 'いま＋発表（億円）') return '額の見出しが ' + h.length + '個';
        var n = ctx.root.querySelector('.bk-now-note');
        if (i >= 0 && (!slots[i].note || n.textContent !== slots[i].note)) return slots[i].key + ' の一言が「' + n.textContent + '」（view は「' + slots[i].note + '」）';
      }
      return { ok: true, detail: '6つの枠の一言' };
    });
  }, ON);

  ui.registerSelfTest('booking：おすすめの印と理由（recommended.reason）が出て、変えた枠の数が view と合う', function (ctx) {
    if (mode(ctx.root) !== 'slots') return { ok: true, detail: '枠を押した面' };
    var b = view().booking;
    var line = ctx.root.querySelector('.bk-rec');
    if (!line || line.textContent.indexOf('おすすめ') !== 0) return 'おすすめの印がない';
    var changed = b.slots.filter(function (x) { return (x.singerId || null) !== (b.recommended.picks[x.key] || null); }).map(function (x) { return x.key; });
    if (!changed.length && line.textContent.indexOf(b.recommended.reason) < 0) return '理由がない';
    if (changed.length && line.textContent.indexOf('から' + changed.length + '枠') < 0) return '変えた枠の数が「' + line.textContent + '」（' + changed.length + '枠のはず）';
    var marked = Array.prototype.map.call(ctx.root.querySelectorAll('.bk-slot.changed'), function (n) { return n.getAttribute('data-slot'); });
    if (marked.join() !== changed.join()) return '変えた枠の印が ' + marked.join() + '（' + changed.join() + ' のはず）';
    return { ok: true, detail: changed.length ? changed.length + '枠を変えた' : 'おすすめのまま' };
  }, ON);

  ui.registerSelfTest('booking：高さ' + SHORT_H + '以上では、6つの枠が箱を送らずに全部見える（6U3）', function (ctx) {
    var box = ctx.root.querySelector('.bk-slots');
    if (!box) return { ok: true, detail: '枠を押した面' };
    if (window.innerHeight < SHORT_H) return { ok: true, detail: '高さ ' + window.innerHeight + ' は約束の外' };
    return box.scrollHeight <= box.clientHeight + 1 ? { ok: true, detail: '中身 ' + box.scrollHeight + 'px・箱 ' + box.clientHeight + 'px' } : '中身 ' + box.scrollHeight + 'px・箱 ' + box.clientHeight + 'px';
  }, ON);

  // 6つの枠を全部開いて、一覧を見る
  ui.registerSelfTest('booking：枠を押すと、その枠にいない歌手が全員1回ずつ並び、組の中は人気の高い順で、イベント枠ではテーマに合う歌手が先', function (ctx) {
    return restoring(ctx, function () {
      var v = view();
      var seen = [];
      for (var i = 0; i < v.booking.slots.length; i++) {
        var slot = v.booking.slots[i];
        ui.bookingFace.open(null);
        slotBtn(ctx.root, slot.key).click();
        if (mode(ctx.root) !== 'pick' || slotBtn(ctx.root, slot.key).getAttribute('aria-pressed') !== 'true') return slot.key + ' を押しても選ばれない';
        slotBtn(ctx.root, slot.key).click();
        if (mode(ctx.root) !== 'pick' || ui.bookingFace.slot() !== slot.key) return slot.key + ' をもう一度押すと選択が外れる';
        var rows = Array.prototype.slice.call(ctx.root.querySelectorAll('.bk-row[data-singer]'));
        var ids = rows.map(function (r) { return r.getAttribute('data-singer'); });
        var want = v.booking.rows.map(function (r) { return r.singerId; }).filter(function (id) { return id !== slot.singerId; });
        if (ids.slice().sort().join() !== want.slice().sort().join()) return slot.key + ' の一覧が ' + ids.length + '行（' + want.length + '行のはず）';
        var groups = ctx.root.querySelectorAll('[data-group]');
        var order = [];
        for (var g = 0; g < groups.length; g++) {
          order.push(groups[g].getAttribute('data-group'));
          var at = Array.prototype.map.call(groups[g].querySelectorAll('[data-singer]'), function (r) { return want.indexOf(r.getAttribute('data-singer')); });
          for (var k = 1; k < at.length; k++) if (at[k] < at[k - 1]) return slot.key + ' の ' + order[g] + ' の並びが view.booking.rows と違う';
        }
        var firstFit = Array.prototype.every.call(ctx.root.querySelectorAll('[data-group="fit"] [data-singer]'), function (r) { return findBy(v.singers, 'id', r.getAttribute('data-singer')).themeFit; });
        if (!firstFit || (order.indexOf('fit') >= 0 && slot.key !== Dopa.config.booking.featureSlot)) return slot.key + ' のテーマに合う組がおかしい';
        if (order.indexOf('fit') >= 0 && order.indexOf('free') >= 0 && order.indexOf('fit') > order.indexOf('free')) return 'テーマに合う歌手が先でない';
        for (var r2 = 0; r2 < rows.length; r2++) {
          var row = findBy(v.booking.rows, 'singerId', ids[r2]);
          var c = rows[r2].querySelector('[data-cost]');
          if (rows[r2].disabled === row.canPick) return ids[r2] + ' の押せる／押せないが canPick と違う';
          if (row.canPick && c.textContent !== cost(row)) return ids[r2] + ' の額が「' + c.textContent + '」';
        }
        seen.push(slot.key + ' ' + ids.length);
      }
      return { ok: true, detail: seen.join('・') };
    });
  }, ON);

  ui.registerSelfTest('booking：歌手を1回押すと draft に入って6つの枠に戻り、額が変わる。「空ける」も1回で空く。どちらのあとも主ボタンが押せる', function (ctx) {
    return restoring(ctx, function () {
      var v = view();
      var slot = v.booking.slots[v.booking.slots.length - 1];
      ui.bookingFace.open(null);
      slotBtn(ctx.root, slot.key).click();
      var row = Array.prototype.filter.call(ctx.root.querySelectorAll('.bk-row[data-singer]'), function (r) { return !r.disabled; }).pop();
      var id = row.getAttribute('data-singer');
      row.click();
      if (mode(ctx.root) !== 'slots') return '押したあと6つの枠に戻らない';
      if (ui.app.state.booking.draft[slot.key] !== id) return 'draft に入っていない';
      var name = slotBtn(ctx.root, slot.key).querySelector('[data-sname]');
      if (!name || name.getAttribute('data-sname') !== id) return '枠の歌手が替わっていない';
      if (ctx.root.querySelector('.bk-after .bk-total-num').textContent !== ui.fmt.money(view().booking.leftAfterBreaks)) return '残りが view と違う';
      if (ctx.root.querySelector('[data-primary]').disabled) return '選んだあと主ボタンが押せない';
      slotBtn(ctx.root, slot.key).click();
      ctx.root.querySelector('[data-clear-slot]').click();
      if (mode(ctx.root) !== 'slots' || ui.app.state.booking.draft[slot.key]) return '「空ける」で空かない';
      if (!slotBtn(ctx.root, slot.key).classList.contains('vacant')) return '空いた枠が空きに見えない';
      if (ctx.root.querySelector('[data-primary]').disabled) return '空けたあと主ボタンが押せない';
      slotBtn(ctx.root, slot.key).click();
      if (ctx.root.querySelector('[data-clear-slot]')) return '空いている枠に「空ける」がある';
      if (ctx.root.querySelector('[data-primary]').disabled) return '枠を選んでいる途中に主ボタンが押せない';
      ctx.root.querySelector('[data-back]').click();
      return mode(ctx.root) === 'slots' ? { ok: true, detail: slot.key + ' に ' + id + ' → 空ける' } : '「戻る」で戻らない';
    });
  }, ON);

  // 枠を二度押ししても、2回目が一覧の歌手に当たらない（H-065 (1)(5) と同じ守り）
  ui.registerSelfTest('booking：枠を押してすぐ（' + ui.notice.tapGuardMs + 'ms まで）のタップでは歌手を選ばず、そのあとは選べる', function (ctx) {
    return restoring(ctx, function () {
      var key = view().booking.slots[0].key;
      ui.bookingFace.open(key);
      var before = draft();
      var row = ctx.root.querySelector('.bk-row[data-singer]:not([disabled])');
      tapAt(row, ui.notice.tapGuardMs - 1);
      if (draft() !== before || mode(ctx.root) !== 'pick') return 'すぐのタップで選んだ';
      tapAt(row, ui.notice.tapGuardMs);
      return draft() !== before ? { ok: true, detail: '守り ' + ui.notice.tapGuardMs + 'ms' } : '守りのあとのタップで選べない';
    });
  }, ON);

  // 選べない歌手（canPick false。T-704 から）・引退のうわさ（farewellHint）：いまのエンジンの1年目にはないので、view の戻りを差し替えて描く
  ui.registerSelfTest('booking：選べない歌手（canPick false）は理由つきで押せず、引退のうわさの歌手に印が出る', function (ctx) {
    return restoring(ctx, function () {
      var real = Dopa.engine.view;
      var why = '（確かめ）去年の約束を破られた';
      var v0 = view();
      var free = v0.booking.rows.filter(function (r) { return !r.slot; });
      var no = free[0].singerId;
      var hint = free[1].singerId;
      Dopa.engine.view = function (s) {
        var v = real(s);
        if (!v.booking) return v;
        var r = findBy(v.booking.rows, 'singerId', no);
        r.canPick = false;
        r.reason = why;
        v.singers.forEach(function (x) { x.farewellHint = x.id === hint; });
        return v;
      };
      try {
        ui.bookingFace.open(v0.booking.slots[0].key);
        var row = ctx.root.querySelector('.bk-row[data-singer="' + no + '"]');
        if (!row || !row.disabled) return '選べない歌手が押せる';
        if (row.querySelector('[data-reason]').textContent !== why) return '理由が違う';
        if (row.closest('[data-group]').getAttribute('data-group') !== 'off') return '選べない歌手が別の組にない';
        var before = draft();
        row.click();
        if (draft() !== before) return '押したら draft が変わった';
        if (!ctx.root.querySelector('.bk-row[data-singer="' + hint + '"] [data-rumor]')) return '引退のうわさの印がない';
        if (ctx.root.querySelectorAll('[data-rumor]').length !== 1) return 'うわさの印の数が違う';
        // 6つの枠の面でも、うわさの歌手の枠に見える札が1つある（低い画面は左の列の短い札）
        ui.app.state = Dopa.engine.apply(ui.app.state, ui.findActionWith('pickBooking', { slot: v0.booking.slots[0].key, singerId: hint })).state;
        ui.bookingFace.open(null);
        var tags = Array.prototype.filter.call(ctx.root.querySelectorAll('.bk-slot .bk-rumor, .bk-slot .bk-pos-rumor'), function (n) { return n.getBoundingClientRect().width > 0; });
        return tags.length === 1 ? { ok: true, detail: no + ' は押せない・' + hint + ' に印' } : '6つの枠の面で見えるうわさの札が ' + tags.length + '個';
      } finally {
        Dopa.engine.view = real;
      }
    });
  }, ON);

  ui.registerSelfTest('booking：イベント枠の歌手がテーマに合うときだけ、効き目が大きいと分かる印が出る', function (ctx) {
    if (mode(ctx.root) !== 'slots') return { ok: true, detail: '枠を押した面' };
    var v = view();
    var x = findBy(v.booking.slots, 'key', Dopa.config.booking.featureSlot);
    var s = x.singerId ? findBy(v.singers, 'id', x.singerId) : null;
    var hit = ctx.root.querySelectorAll('.bk-slot.hit');
    var want = !!(s && s.themeFit);
    if (hit.length !== (want ? 1 : 0) || (want && hit[0].getAttribute('data-slot') !== x.key)) return '印が ' + hit.length + '個（テーマに合う ' + want + '）';
    var e = ctx.root.querySelector('[data-effect]');
    if ((e ? e.getAttribute('data-effect') : null) !== (s ? (want ? '1' : '0') : null)) return '一言が違う';
    return { ok: true, detail: want ? 'テーマに合う' : s ? '合わない' : '空き' };
  }, ON);

  // T-713（企画書15.6・16.6）：契約した社の指名の歌手の枠に、見える指名の札が1つ（高い画面は「○○の指名」、低い画面は左の列の「指名」）
  ui.registerSelfTest('booking：指名の歌手の枠にだけ、見える指名の札が1つあり、社が view.booking.slots[].nominatedBy と同じ（見本 nominee では2つ）', function (ctx) {
    var slots = view().booking.slots;
    var n = 0;
    if (mode(ctx.root) === 'slots') {
      for (var i = 0; i < slots.length; i++) {
        var by = slots[i].nominatedBy;
        var chips = Array.prototype.filter.call(slotBtn(ctx.root, slots[i].key).querySelectorAll('[data-nominee]'), function (c) { return c.getBoundingClientRect().width > 0; });
        if (chips.length !== (by ? 1 : 0)) return slots[i].key + ' の指名の札が ' + chips.length + '個（nominatedBy ' + by + '）';
        if (!by) continue;
        n++;
        var name = findBy(Dopa.config.sponsor.options, 'id', by).name;
        var full = window.innerHeight >= ui.LIST_FULL_MIN_H;
        if (chips[0].getAttribute('data-nominee') !== by || chips[0].textContent !== (full ? name + 'の指名' : '指名')) return slots[i].key + ' の札が「' + chips[0].textContent + '」（' + name + '）';
        var r = chips[0].getBoundingClientRect();
        var box = slotBtn(ctx.root, slots[i].key).getBoundingClientRect();
        if (r.bottom > box.bottom || r.top < box.top || r.right > box.right) return slots[i].key + ' の札が行からはみ出す';
      }
    }
    if (ctx.params && ctx.params.preset === 'nominee' && n < 2) return '見本 nominee なのに指名が ' + n + '組';
    return { ok: true, detail: '指名 ' + n + '組' };
  }, ON);
})();
