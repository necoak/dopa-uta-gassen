// 画面 year の自己テスト（T-203。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
// ui.bottomButtons は src/ui/selftest-title.js にある（order.json でこのファイルより前）。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  ui.registerSelfTest('年の進行：主ボタンがいちばん下にある', function (ctx) {
    var low = ui.bottomButtons(ctx.root);
    if (!low.length) return 'ボタンがない';
    var primary = low.filter(function (b) { return b.hasAttribute('data-primary'); });
    return primary.length === 1 || 'いちばん下の行に主ボタンがない（' + low.length + '個）';
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：履歴の行の数が view.feed の数と同じ', function (ctx) {
    var n = ctx.root.querySelectorAll('.feed [data-kind]').length;
    var want = view().feed.length;
    return n === want ? { ok: true, detail: n + '行' } : '履歴が ' + n + ' 行（view.feed は ' + want + ' 行）';
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：次の予定の「あと○日」が view.next.daysUntil と同じ', function (ctx) {
    var next = view().next;
    var chip = ctx.root.querySelector('.y-next-days');
    if (next === null) return !chip || 'next が null なのに次の予定が出ている';
    if (!chip) return '次の予定が出ていない';
    return chip.textContent === 'あと' + next.daysUntil + '日' ? { ok: true, detail: chip.textContent } : '「' + chip.textContent + '」（daysUntil は ' + next.daysUntil + '）';
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：日付の文字が view.date.label を含む', function (ctx) {
    var d = ctx.root.querySelector('.y-date');
    var label = view().date.label;
    return (!!d && d.textContent.indexOf(label) >= 0) || '日付の文字に ' + label + ' がない';
  }, { screen: 'year' });

  // 年をまたいだ知らせ（T-210）：直前の操作が nextYear（イベント yearStarted がある）なら、知らせの歌手の数がイベントの引退＋デビューの数と同じ。
  // それ以外のとき（ふつうの年の進行）は知らせが出ていない（V3。ほかの year の見本の見た目を変えない）
  ui.registerSelfTest('年の進行：年をまたいだ知らせの歌手の数が nextYear のイベントの数と同じ', function (ctx) {
    var farewell = null;
    var debuted = [];
    (ui.app.events || []).forEach(function (e) {
      if (e.type === 'yearStarted') farewell = e.farewell || [];
      if (e.type === 'debuted') debuted = e.singerIds || [];
    });
    var f = ctx.root.querySelectorAll('[data-notice="farewell"] [data-notice-singer]');
    var d = ctx.root.querySelectorAll('[data-notice="debut"] [data-notice-singer]');
    var box = ctx.root.querySelector('.y-news');
    if (farewell === null) return (!box && f.length + d.length === 0) || 'nextYear のあとでないのに知らせが出ている';
    if (f.length !== farewell.length || d.length !== debuted.length) return '引退 ' + f.length + '人（イベント ' + farewell.length + '）・デビュー ' + d.length + '人（イベント ' + debuted.length + '）';
    if (farewell.length + debuted.length > 0 && !box) return '知らせの箱がない';
    var v = view();
    var ids = v.singers.map(function (x) { return x.id; });
    for (var i = 0; i < f.length; i++) {
      var fid = f[i].getAttribute('data-notice-singer');
      if (farewell.indexOf(fid) < 0 || ids.indexOf(fid) >= 0) return '引退の ' + fid + ' がイベントにないか、まだ顔ぶれにいる';
    }
    for (var k = 0; k < d.length; k++) {
      var did = d[k].getAttribute('data-notice-singer');
      var s = v.singers.filter(function (x) { return x.id === did; })[0];
      if (debuted.indexOf(did) < 0 || !s || d[k].textContent !== s.name) return 'デビューの ' + did + ' がイベントか顔ぶれと合わない';
    }
    return { ok: true, detail: '引退 ' + f.length + '人・デビュー ' + d.length + '人' };
  }, { screen: 'year' });

  // T-302（宿題 H-040 の (1)）：年をまたいだ知らせが出ているあいだは止まっていて、タイマーが動いていない（遊んでいるときも見る）。
  // 見本 year:newyear では知らせが出ていることも見る（知らせがなければ不合格）
  ui.registerSelfTest('年の進行：年をまたいだ知らせが出ているあいだは止まっている', function (ctx) {
    var box = ctx.root.querySelector('.y-news');
    var n = ui.newYearNotice.get();
    var isNewYear = ctx.params && ctx.params.preset === 'newyear';
    if (isNewYear && (!box || !n)) return '見本 newyear なのに知らせが出ていない';
    if (!box) return { ok: true, detail: '知らせなし' };
    if (!n || n.year !== view().year) return '知らせの箱があるのに ui.newYearNotice.get() がこの年の知らせでない';
    var s = ui.yearRun.state();
    if (!s.paused || s.ticking) return '知らせが出ているのに止まっていない（paused ' + s.paused + '・ticking ' + s.ticking + '）';
    var p = ctx.root.querySelector('.y-pause');
    return (!!p && p.textContent === '▶ 進める') || '主ボタンが「' + (p && p.textContent) + '」';
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：見本と ?screen= では自動の進みが止まっている', function () {
    if (!ui.still) return { ok: true, detail: '遊んでいるとき（見ない）' };
    var s = ui.yearRun.state();
    return (s.paused && !s.ticking) || 'タイマーが動いている';
  }, { screen: 'year' });

  // ---- T-406：イベントの知らせ・音の切りかえ（docs/backlog.md「T-406 の完了条件」6） ----

  var FLASH_PRESETS = ['flash', 'alarm', 'scandal', 'guest']; // 知らせが出ている見本（T-503 で scandal・guest を足した）
  function flatText(node) {
    return node ? node.textContent.replace(/[\u200b\u00ad]/g, '') : null;
  }

  // T-503 の完了条件3（H-051 (7)）：知らせの見本で、出ている知らせの名前と中身が、出どころ（ui.yearRun.state().flash）と、その view の
  // 値（不祥事は news.kindLabel・headline、急な話は guest.name・what、降板は trouble.kindLabel、予定のイベントは config のラベル）と同じ字
  ui.registerSelfTest('年の進行：知らせの見本の名前と中身が、出どころ（yearRun.state().flash）と view の字と同じ', function (ctx) {
    var preset = ctx.params && ctx.params.preset;
    if (FLASH_PRESETS.indexOf(preset) < 0) return { ok: true, detail: '知らせの見本でない（見ない）' };
    var f = ui.yearRun.state().flash;
    var box = ctx.root.querySelector('.y-flash');
    if (!f || !box) return '知らせの見本なのに知らせがない';
    var name = flatText(box.querySelector('.y-flash-name'));
    var sub = flatText(box.querySelector('.y-flash-sub'));
    if (name !== f.name) return '名前「' + name + '」が出どころ「' + f.name + '」と違う';
    if (box.getAttribute('data-flash') !== f.kind || box.getAttribute('data-flash-key') !== f.key) return '色・キーが出どころ（' + f.kind + '・' + f.key + '）と違う';
    var v = view();
    var want = null;
    if (preset === 'scandal') want = { kind: 'alarm', key: 'news', name: v.news && v.news.kindLabel, sub: v.news && v.news.headline };
    else if (preset === 'guest') want = { kind: 'event', key: 'guest', name: v.guest && v.guest.name, sub: v.guest && v.guest.what };
    else if (preset === 'alarm') want = { kind: 'alarm', key: 'trouble', name: v.trouble && v.trouble.kindLabel, sub: null };
    else want = { kind: 'event', key: 'budget', name: (Dopa.config.events.filter(function (e) { return e.key === 'budget'; })[0] || {}).label, sub: v.date.label };
    if (f.kind !== want.kind || f.key !== want.key) return '見本 ' + preset + ' の知らせが ' + f.kind + '・' + f.key + '（期待 ' + want.kind + '・' + want.key + '）';
    if (!want.name || name !== want.name) return '名前「' + name + '」が view の「' + want.name + '」と違う';
    if (want.sub !== null && sub !== want.sub) return '中身「' + sub + '」が view の「' + want.sub + '」と違う';
    return { ok: true, detail: f.kind + '「' + name + '」' + (sub ? '／「' + sub + '」' : '') };
  }, { screen: 'year' });

  // 知らせが出ているのは、年の進行の advance でイベントが開いたあと（phase が year でない）だけ。
  // 予定のイベントの知らせ（flash:event）の名前は、その phase の画面の名前と同じ（config.events のラベル。育成スピンは view.train.label）。
  // 勝手に起きたものは view から（降板・不祥事は赤い知らせ）。見本 flash は予算会議、見本 alarm はその日に勝手に起きた降板
  ui.registerSelfTest('年の進行：イベントの知らせの名前と色が、開いたイベントの view と合う', function (ctx) {
    var st = ui.app.state;
    var boxes = ctx.root.querySelectorAll('.y-flash');
    var preset = ctx.params && ctx.params.preset;
    if (st.phase === 'year') return (boxes.length === 0 && FLASH_PRESETS.indexOf(preset) < 0) || 'phase year なのに知らせが出ている（' + boxes.length + '個）';
    if (boxes.length !== 1) return 'phase ' + st.phase + ' なのに知らせが ' + boxes.length + '個';
    var box = boxes[0];
    var v = view();
    var kind = box.getAttribute('data-flash');
    var name = (box.querySelector('.y-flash-name') || {}).textContent;
    var sub = (box.querySelector('.y-flash-sub') || {}).textContent || '';
    if (box.getAttribute('data-flash-key') !== st.phase) return '知らせのキー ' + box.getAttribute('data-flash-key') + '（phase ' + st.phase + '）';
    var opened = null;
    (ui.app.events || []).forEach(function (e) { if (e.type === 'eventOpened') opened = e; });
    var want;
    var wantKind = 'event';
    if (opened && opened.random) {
      if (st.phase === 'trouble') {
        wantKind = 'alarm';
        want = v.trouble.kindLabel;
        var who = v.singers.filter(function (x) { return x.id === v.trouble.singerId; })[0];
        if (!who || sub.indexOf(who.name) < 0) return '降板の知らせに歌手の名前がない（' + sub + '）';
        if (opened.detail.singerId !== v.trouble.singerId) return 'eventOpened の歌手と view.trouble の歌手が違う';
      } else if (st.phase === 'news') {
        wantKind = v.news.kind === 'scandal' ? 'alarm' : 'event';
        want = v.news.kindLabel;
        if (sub !== v.news.headline) return 'ニュースの知らせの文が view.news.headline と違う';
      } else if (st.phase === 'guest') {
        want = v.guest.name;
      } else return '知らせの出ない勝手なイベント ' + st.phase;
      if (opened.key !== st.phase || opened.day !== st.day) return 'その日に開いた eventOpened でない（' + opened.key + '・' + opened.day + '日）';
    } else {
      if (opened && (opened.key !== st.phase || opened.random)) return 'eventOpened が予定のイベントでない';
      var ev = Dopa.config.events.filter(function (e) { return e.key === st.phase; })[0];
      want = st.phase === 'train' ? v.train.label : ev && ev.label;
    }
    if (kind !== wantKind) return '知らせの色 ' + kind + '（期待 ' + wantKind + '）';
    if (name !== want) return '知らせの名前「' + name + '」（期待「' + want + '」）';
    if (preset === 'flash' && (st.phase !== 'budget' || kind !== 'event')) return '見本 flash が予算会議の知らせでない';
    if (preset === 'alarm' && (st.phase !== 'trouble' || kind !== 'alarm' || !opened || !opened.random)) return '見本 alarm が勝手に起きた降板の赤い知らせでない';
    if (preset === 'scandal' && (st.phase !== 'news' || v.news.kind !== 'scandal' || kind !== 'alarm' || !opened || !opened.random)) return '見本 scandal が勝手に起きた不祥事の赤い知らせでない';
    if (preset === 'guest' && (st.phase !== 'guest' || kind !== 'event' || !opened || !opened.random)) return '見本 guest が急な話の知らせでない';
    if (box.hasAttribute('data-primary') || box.hasAttribute('data-confirm')) return '知らせが主ボタンか2回押し';
    return { ok: true, detail: kind + '「' + name + '」' };
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：音の切りかえ（data-sound）が ui.sound.on() と合い、主ボタンでも2回押しでもない', function (ctx) {
    var list = ctx.root.querySelectorAll('[data-sound]');
    if (list.length !== 1) return '音の切りかえが ' + list.length + '個';
    var b = list[0];
    var want = ui.sound.on() ? 'on' : 'off';
    if (b.getAttribute('data-sound') !== want) return 'data-sound=' + b.getAttribute('data-sound') + '（ui.sound.on() は ' + want + '）';
    if (b.hasAttribute('data-primary') || b.hasAttribute('data-confirm')) return '音の切りかえが主ボタンか2回押し';
    if (b.closest('.actions')) return '音の切りかえが主ボタンの行にある';
    return { ok: true, detail: b.textContent };
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：ui.motion.ms(eventFlash) が config.timing.eventFlash × いまの倍率', function () {
    var t = Dopa.config.timing;
    var want = t.eventFlash * 1000 * (ui.motion.reduced() ? t.reducedMotion : 1) / (ui.pace.fast() ? t.fastForward : 1);
    var got = ui.motion.ms('eventFlash');
    return Math.abs(got - want) < 1e-9 ? { ok: true, detail: got + 'ms' } : got + 'ms（期待 ' + want + 'ms）';
  }, { screen: 'year' });

  // FX7：見本・自己テストでは音も振動も求めず、AudioContext を作らない。知らせの見本は止めた静止画（タイマー・data-fx なし）
  ui.registerSelfTest('年の進行：見本と自己テストでは音も振動も求めず、知らせは止めた静止画', function (ctx) {
    var bad = [];
    if (ui.sound.log.length) bad.push('音の記録 ' + ui.sound.log.map(function (e) { return e.name + (e.played ? '（鳴らした）' : ''); }).join('・'));
    if (ui.vibe.log.length) bad.push('振動の記録 ' + ui.vibe.log.map(function (e) { return e.name + (e.done ? '（振動した）' : ''); }).join('・'));
    if (ui.sound.created()) bad.push('AudioContext を作った');
    if (!ui.still) return bad.length ? bad.join('、') : { ok: true, detail: '遊んでいるとき（静止画は見ない）' };
    if (ctx.root.querySelector('[data-fx]')) bad.push('見本なのに data-fx が付いている');
    var box = ctx.root.querySelector('.y-flash');
    if (box && box.getAttribute('data-mode') !== 'frozen') bad.push('見本の知らせが止めた静止画でない');
    if (box && box.classList.contains('enter')) bad.push('見本の知らせに動きが付いている');
    if (ctx.root.querySelector('.fresh')) bad.push('見本に履歴の流れ方の飾りが付いている');
    if (ui.yearRun.state().ticking) bad.push('タイマーが動いている');
    return bad.length ? bad.join('、') : { ok: true, detail: box ? '知らせ ' + box.getAttribute('data-flash') + '（静止画）' : '知らせなし' };
  }, { screen: 'year' });
})();
