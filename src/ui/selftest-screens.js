// 画面ごとの自己テスト（テンプレートの見本の画面のもの）。検査用の1枚 dist/index.test.html にだけ入る。
// 画面を足したら、その画面の確かめごとをここ（か selftest-<画面>.js）に足す（docs/api.md 9節）。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  ui.registerSelfTest('タイトル：主ボタンがいちばん下にある', function (ctx) {
    var buttons = ctx.root.querySelectorAll('.actions button');
    if (!buttons.length) return 'ボタンがない';
    return buttons[buttons.length - 1].hasAttribute('data-primary') || 'いちばん下のボタンが主ボタンでない';
  }, { screen: 'title' });

  ui.registerSelfTest('プレイ：能力の行が能力の数だけある', function (ctx) {
    var n = ctx.root.querySelectorAll('.ability').length;
    return n === Dopa.config.abilityKeys.length || '能力の行が ' + n + ' 行（' + Dopa.config.abilityKeys.length + ' 行のはず）';
  }, { screen: 'play' });

  ui.registerSelfTest('プレイ：残りの回数がエンジンの view と同じ', function (ctx) {
    var v = Dopa.engine.view(ui.app.state);
    var btn = ctx.root.querySelector('[data-primary]');
    return (btn && btn.textContent.indexOf('残り' + v.turnsLeft + '回') >= 0) || '主ボタンの残りの回数が view.turnsLeft と違う';
  }, { screen: 'play' });

  ui.registerSelfTest('結果：見出しがクリアかどうかと合う', function (ctx) {
    var h = ctx.root.querySelector('h2');
    var cleared = !!ui.app.state.cleared;
    if (!h) return '見出しがない';
    return h.classList.contains(cleared ? 'win' : 'lose') || '見出しがエンジンの cleared と合わない';
  }, { screen: 'result' });
})();
