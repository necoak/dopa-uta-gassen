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
})();
