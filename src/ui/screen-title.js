// 画面 title（タイトル。T-203、続きからは T-304）：ゲームの名前、副題、版、最高記録、主ボタン。
// 続き（保存の run を Dopa.save.resume した state。ui.store.loadRun）があるときだけ、続きの欄（「N年目の4月から」）と
// 主ボタン「続きから」、その上に「はじめから」（data-confirm の2回押し。押すと続きが消える。D-050 (7)）を出す。
// 続きがない・読めないときは主ボタン「はじめる」だけ（知らせは出さない。D-050 (8)）。
// モードの選択は出さない（D-011、docs/api.md 4.1節）。サウンドの試聴（M4）はまだ出さない。
// 見本：（なし）＝最高記録なし、returning＝最高記録あり（決まったシードで ending まで進めた state の Dopa.save.toBest）、
//       resume＝続きあり（3年目の4月1日）と最高記録あり。見本は本物の保存を読まない。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  var PRESET_TRIES = 200; // 見本 resume で3年目に着くシードを探す数（画面だけの数。ゲームの数ではない）
  var RESUME_YEAR = 3; // 見本 resume の続きの年（docs/backlog.md「T-304 の完了条件」5）

  // 見本が決めた最高記録と続き（undefined なら本物の保存を読む）
  var shown = { best: undefined, run: undefined };
  var armed = false; // 「はじめから」を1回押した（2回目で新しいゲーム）

  function render(root) {
    var best = shown.best !== undefined ? shown.best : ui.store.loadBest();
    var run = shown.run !== undefined ? shown.run : ui.store.loadRun();
    if (!run) armed = false;
    ui.titleBest = best; // 自己テストが読む
    ui.titleRun = run || null; // 自己テストが読む（続きの state）
    var record = best
      ? el('div', { class: 'best-rows' }, [
          el('p', { class: 'best-row' }, [el('span', { class: 'best-label', 'data-nowrap': true, text: '在任年数' }), el('strong', { class: 'best-years', 'data-nowrap': true, text: best.years + '年' })]),
          el('p', { class: 'best-row' }, [el('span', { class: 'best-label', 'data-nowrap': true, text: '最高視聴率' }), el('strong', { class: 'best-rating', 'data-nowrap': true, text: ui.fmt.rating(best.bestRating) })]),
        ])
      : el('p', { class: 'best-none', text: 'まだ記録がありません' });
    var resume = run ? resumeSection(run) : null;
    var buttons = run
      ? [
          el('button', {
            type: 'button',
            class: 'tt-restart' + (armed ? ' armed' : ''),
            'data-confirm': true,
            'aria-pressed': armed ? 'true' : 'false',
            text: armed ? 'もう一度押すと続きが消えます' : 'はじめから',
            onclick: restart,
          }),
          el('button', { type: 'button', 'data-primary': true, class: 'primary', 'data-resume': '1', text: '続きから', onclick: function () { resumeFrom(run); } }),
        ]
      : [el('button', { type: 'button', 'data-primary': true, class: 'primary', text: 'はじめる', onclick: start })];
    root.appendChild(
      el('div', { class: 'screen title' }, [
        el('div', { class: 'title-head' }, [
          el('h1', { 'data-nowrap': true, text: 'ドパ歌' }),
          el('p', { class: 'sub', 'data-nowrap': true, text: 'ドーパミン歌合戦' }),
          el('p', { class: 'ver', 'data-nowrap': true, text: 'ver ' + Dopa.config.version }),
        ]),
        el('section', { class: 'best' }, [el('h2', { 'data-nowrap': true, text: '最高記録' }), record]),
        resume,
        el('div', { class: 'actions' }, buttons),
      ]),
    );
  }

  // 続きの欄：何年目の4月からか（resume した state の view の year）
  function resumeSection(run) {
    var v = Dopa.engine.view(run);
    return el('section', { class: 'resume' }, [
      el('h2', { 'data-nowrap': true, text: '続き' }),
      el('p', { class: 'resume-row' }, [el('strong', { class: 'resume-year', 'data-nowrap': true, text: v.year + '年目の4月から' })]),
    ]);
  }

  function start() {
    shown.best = undefined;
    shown.run = undefined;
    armed = false;
    ui.startGame(ui.startSeed); // ?seed= があればそのシード、なければ毎回ちがうシード。続きを書く（ui.store.saveRun）
    ui.yearRun.reset(false); // 遊ぶときは自動で進める
    ui.route();
  }

  // 「はじめから」：1回目は文字を変えるだけ、2回目で新しいゲーム（続きは新しい1年目に書き替わる。最高記録は残る）
  function restart() {
    if (armed) {
      start();
      return;
    }
    armed = true;
    ui.show('title');
  }

  // 「続きから」：resume した state で year を出し、自動で進める。入口で例外が出たら、続きを消してタイトルに戻す（D-052 (1)）
  function resumeFrom(run) {
    shown.best = undefined;
    shown.run = undefined;
    armed = false;
    try {
      ui.resumeGame(run);
      ui.yearRun.reset(false);
      ui.route();
    } catch (e) {
      ui.abandon(e);
    }
  }

  ui.defineScreen('title', {
    render: render,
    open: function () {
      shown.best = undefined;
      shown.run = undefined;
      armed = false;
    },
    presets: {
      returning: function (seed) {
        shown.run = null;
        armed = false;
        ui.newGame(seed);
        if (!ui.drive(function (v, s) { return s.phase === 'ending'; })) return false;
        shown.best = Dopa.save.toBest(ui.app.state);
        ui.app.state = null;
        return !!shown.best;
      },
      // 続きあり（3年目の4月1日）と最高記録あり：決まったシードで3年目の年の始めに着いた state を toRun → resume した続きと、
      // そのまま ending まで進めた state の toBest（最高記録の欄も出る＝いちばん文字が多い）
      resume: function (seed) {
        armed = false;
        var atStart = function (v, s) { return v.year === RESUME_YEAR && Dopa.save.toRun(s) !== null; };
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(atStart)) continue;
          var run = Dopa.save.resume(Dopa.save.toRun(ui.app.state));
          if (!run || !ui.drive(function (v, st) { return st.phase === 'ending'; })) continue;
          var best = Dopa.save.toBest(ui.app.state);
          if (!best) continue;
          shown.run = run;
          shown.best = best;
          ui.app.state = null;
          return true;
        }
        return false;
      },
    },
  });
})();
