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

  ui.registerSelfTest('年の進行：見本と ?screen= では自動の進みが止まっている', function () {
    if (!ui.still) return { ok: true, detail: '遊んでいるとき（見ない）' };
    var s = ui.yearRun.state();
    return (s.paused && !s.ticking) || 'タイマーが動いている';
  }, { screen: 'year' });
})();
