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

  ui.registerSelfTest('タイトル：版が config.version と同じ', function (ctx) {
    var ver = ctx.root.querySelector('.ver');
    return (!!ver && ver.textContent === 'ver ' + Dopa.config.version) || '版の文字が違う';
  }, { screen: 'title' });
})();
