// 画面 title（タイトル。T-203）：ゲームの名前、副題、版、最高記録、主ボタン「はじめる」。
// モードの選択は出さない（D-011、docs/api.md 4.1節）。続きから（M3）とサウンドの試聴（M4）はまだ出さない。
// 見本：（なし）＝最高記録なし、returning＝最高記録あり（決まったシードで ending まで進めた state の Dopa.save.toBest）。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  var shown = { best: undefined }; // 見本が決めた最高記録（undefined なら本物の保存を読む）

  function render(root) {
    var best = shown.best !== undefined ? shown.best : ui.store.loadBest();
    ui.titleBest = best; // 自己テストが読む
    var record = best
      ? el('div', { class: 'best-rows' }, [
          el('p', { class: 'best-row' }, [el('span', { class: 'best-label', 'data-nowrap': true, text: '在任年数' }), el('strong', { class: 'best-years', 'data-nowrap': true, text: best.years + '年' })]),
          el('p', { class: 'best-row' }, [el('span', { class: 'best-label', 'data-nowrap': true, text: '最高視聴率' }), el('strong', { class: 'best-rating', 'data-nowrap': true, text: ui.fmt.rating(best.bestRating) })]),
        ])
      : el('p', { class: 'best-none', text: 'まだ記録がありません' });
    root.appendChild(
      el('div', { class: 'screen title' }, [
        el('div', { class: 'title-head' }, [
          el('h1', { 'data-nowrap': true, text: 'ドパ歌' }),
          el('p', { class: 'sub', 'data-nowrap': true, text: 'ドーパミン歌合戦' }),
          el('p', { class: 'ver', 'data-nowrap': true, text: 'ver ' + Dopa.config.version }),
        ]),
        el('section', { class: 'best' }, [el('h2', { 'data-nowrap': true, text: '最高記録' }), record]),
        el('div', { class: 'actions' }, [
          el('button', { type: 'button', 'data-primary': true, class: 'primary', text: 'はじめる', onclick: start }),
        ]),
      ]),
    );
  }

  function start() {
    shown.best = undefined;
    ui.newGame(ui.startSeed); // ?seed= があればそのシード、なければ毎回ちがうシード
    ui.yearRun.reset(false); // 遊ぶときは自動で進める
    ui.route();
  }

  ui.defineScreen('title', {
    render: render,
    open: function () {
      shown.best = undefined;
    },
    presets: {
      returning: function (seed) {
        ui.newGame(seed);
        if (!ui.drive(function (v, s) { return s.phase === 'ending'; })) return false;
        shown.best = Dopa.save.toBest(ui.app.state);
        ui.app.state = null;
        return !!shown.best;
      },
    },
  });
})();
