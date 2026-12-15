// 画面 title の自己テスト（T-203。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  // いちばん下の行のボタン（表示領域に入っていて押せるもの）
  ui.bottomButtons = function (root) {
    var list = [];
    var low = null;
    var nodes = root.querySelectorAll('button');
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || nodes[i].disabled) continue;
      if (r.bottom > window.innerHeight + 1) continue;
      list.push({ node: nodes[i], bottom: r.bottom });
      if (low === null || r.bottom > low) low = r.bottom;
    }
    return list.filter(function (x) { return x.bottom >= low - 1; }).map(function (x) { return x.node; });
  };

  ui.registerSelfTest('タイトル：主ボタンがいちばん下にある', function (ctx) {
    var low = ui.bottomButtons(ctx.root);
    if (!low.length) return 'ボタンがない';
    var primary = low.filter(function (b) { return b.hasAttribute('data-primary'); });
    return primary.length === 1 || 'いちばん下の行に主ボタンがない（' + low.length + '個）';
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：最高記録の欄が保存の best と合う', function (ctx) {
    var best = ui.titleBest;
    var years = ctx.root.querySelector('.best-years');
    var rating = ctx.root.querySelector('.best-rating');
    var none = ctx.root.querySelector('.best-none');
    if (!best) return (!!none && !years && !rating) || '最高記録がないのに数が出ている';
    if (!years || !rating || none) return '最高記録があるのに欄が出ていない';
    var ok = years.textContent.indexOf(String(best.years)) >= 0 && rating.textContent.indexOf(ui.fmt.rating(best.bestRating)) >= 0;
    return ok ? { ok: true, detail: years.textContent + ' / ' + rating.textContent } : '在任年数か最高視聴率が best と違う';
  }, { screen: 'title' });

  // 続き（T-304。UC1。docs/backlog.md「T-304 の完了条件」6）
  ui.registerSelfTest('タイトル：続きがあるときだけ「続きから」と2回押しの「はじめから」', function (ctx) {
    var run = ui.titleRun;
    var resume = ctx.root.querySelector('[data-resume]');
    var restart = ctx.root.querySelector('button[data-confirm]');
    var buttons = ctx.root.querySelectorAll('button');
    var startOnly = buttons.length === 1 && buttons[0].hasAttribute('data-primary') && buttons[0].textContent === 'はじめる';
    if (!run) {
      if (resume || restart || ctx.root.querySelector('.resume')) return '続きがないのに「続きから」か「はじめから」か続きの欄がある';
      return startOnly || '続きがないのに主ボタンが「はじめる」1つでない';
    }
    if (!resume || !restart) return '続きがあるのに「続きから」か「はじめから」がない';
    if (!resume.hasAttribute('data-primary') || resume.textContent !== '続きから') return '「続きから」が主ボタンでない';
    var low = ui.bottomButtons(ctx.root);
    if (low.length !== 1 || low[0] !== resume) return 'いちばん下の行が「続きから」だけでない（' + low.length + '個）';
    if (low.indexOf(restart) >= 0) return '「はじめから」がいちばん下にある';
    if (restart.textContent !== 'はじめから' && restart.textContent !== 'もう一度押すと続きが消えます') return '「はじめから」の文字が違う: ' + restart.textContent;
    if (restart.getBoundingClientRect().bottom > resume.getBoundingClientRect().top + 1) return '「はじめから」が「続きから」の上にない';
    return { ok: true, detail: restart.textContent + ' / ' + resume.textContent };
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：続きの欄の年が続きの state の year と同じ', function (ctx) {
    var run = ui.titleRun;
    var year = ctx.root.querySelector('.resume-year');
    if (!run) return !year || '続きがないのに年が出ている';
    if (!year) return '続きがあるのに年が出ていない';
    var want = Dopa.engine.view(run).year + '年目の4月から';
    return year.textContent === want ? { ok: true, detail: year.textContent } : '年が違う: ' + year.textContent + '（' + want + '）';
  }, { screen: 'title' });

  ui.registerSelfTest('タイトル：版が config.version と同じ', function (ctx) {
    var ver = ctx.root.querySelector('.ver');
    return (!!ver && ver.textContent === 'ver ' + Dopa.config.version) || '版の文字が違う';
  }, { screen: 'title' });
})();
