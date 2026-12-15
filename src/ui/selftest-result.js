// 画面 result・ending の自己テスト（T-210。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
// ui.bottomButtons は src/ui/selftest-title.js にある（order.json でこのファイルより前）。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  function text(root, sel) {
    var n = root.querySelector(sel);
    return n ? n.textContent : null;
  }

  ['result', 'ending'].forEach(function (name) {
    ui.registerSelfTest(name + '：主ボタンがいちばん下にあり、その行にほかのボタンがない', function (ctx) {
      var low = ui.bottomButtons(ctx.root);
      if (!low.length) return 'ボタンがない';
      var p = low.filter(function (b) { return b.hasAttribute('data-primary'); });
      return (p.length === 1 && low.length === 1) || 'いちばん下の行が ' + low.length + '個（主ボタン ' + p.length + '個）';
    }, { screen: name });
  });

  // ---- result ----
  ui.registerSelfTest('result：「勇退する」は canRetire のときだけで、data-confirm が付き、いちばん下でない', function (ctx) {
    var r = view().result;
    var btn = ctx.root.querySelector('.rs-retire');
    if (!r.canRetire) return (!btn && !ui.findAction('retire')) || 'canRetire が false なのに「勇退する」がある';
    if (!btn) return 'canRetire が true なのに「勇退する」がない';
    if (!btn.hasAttribute('data-confirm')) return '「勇退する」に data-confirm がない';
    if (btn.hasAttribute('data-primary')) return '「勇退する」が主ボタンになっている';
    var low = ui.bottomButtons(ctx.root);
    if (low.indexOf(btn) >= 0) return '「勇退する」がいちばん下の行にある';
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || btn.getBoundingClientRect().bottom > p.getBoundingClientRect().top + 1) return '「勇退する」が主ボタンより下にある';
    return { ok: true, detail: '「' + btn.textContent + '」' };
  }, { screen: 'result' });

  ui.registerSelfTest('result：判定の文字が view.result.verdictLabel と同じで、主ボタンが actions() に合う', function (ctx) {
    var r = view().result;
    var label = text(ctx.root, '.rs-verdict-label');
    if (label !== r.verdictLabel) return '判定が「' + label + '」（' + r.verdictLabel + '）';
    var note = text(ctx.root, '.rs-verdict-note');
    if ((r.verdictNote || null) !== note) return '判定の注が「' + note + '」（' + r.verdictNote + '）';
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || p.disabled) return '押せる主ボタンがない';
    if (r.verdict === 'fired') return (p.textContent === '結果カードへ' && !!ui.findAction('toEnding') && !ui.findAction('nextYear')) || '更迭なのに主ボタンが「' + p.textContent + '」';
    return (p.textContent === '次の年へ' && !!ui.findAction('nextYear')) || '続ける年なのに主ボタンが「' + p.textContent + '」';
  }, { screen: 'result' });

  ui.registerSelfTest('result：視聴率・目標・最終評価・他局との差が view と同じ', function (ctx) {
    var r = view().result;
    var bad = [];
    if (text(ctx.root, '.rs-avg') !== ui.fmt.rating(r.avgRating)) bad.push('平均視聴率');
    if (text(ctx.root, '.rs-target') !== '目標 ' + ui.fmt.rating(r.target)) bad.push('目標');
    if (text(ctx.root, '.rs-met') !== (r.met ? '届いた' : '届かず')) bad.push('届いたか');
    if (text(ctx.root, '.rs-rank-letter') !== r.rank) bad.push('最終評価');
    if (text(ctx.root, '.rs-diff') !== ui.fmt.points(r.rivalDiff)) bad.push('他局トップとの差');
    if (text(ctx.root, '.rs-winner-label') !== r.winnerLabel) bad.push('組の勝ち負け');
    var next = text(ctx.root, '.rs-next');
    if (r.verdict === 'fired' ? next !== null : next !== '次の目標 視聴率 ' + ui.fmt.rating(r.nextTarget)) bad.push('次の目標');
    return bad.length ? '食い違い: ' + bad.join('・') : { ok: true, detail: ui.fmt.rating(r.avgRating) + '・' + r.rank + '・' + r.verdictLabel };
  }, { screen: 'result' });

  ui.registerSelfTest('result：記録の行の数が view と同じ（他局・お金の使いみち・ケチ進行・スポンサー）', function (ctx) {
    var r = view().result;
    function count(key, sel) {
      return ctx.root.querySelectorAll('[data-block="' + key + '"] ' + sel).length;
    }
    var bad = [];
    if (count('rivals', '.rs-line') !== r.rivals.length + 1) bad.push('他局 ' + count('rivals', '.rs-line') + '（' + (r.rivals.length + 1) + '）');
    if (count('spending', '.rs-line') !== r.spending.length + 1) bad.push('お金 ' + count('spending', '.rs-line') + '（' + (r.spending.length + 1) + '）');
    if (count('cuts', 'li') !== r.cuts.length) bad.push('ケチ進行 ' + count('cuts', 'li') + '（' + r.cuts.length + '）');
    if (count('sponsors', '.rs-line') !== r.sponsorChecks.length) bad.push('スポンサー ' + count('sponsors', '.rs-line') + '（' + r.sponsorChecks.length + '）');
    var total = ctx.root.querySelector('[data-block="spending"] .is-total .rs-line-value');
    if (!total || total.textContent !== ui.fmt.money(r.leftAtEnd)) bad.push('年末の残り');
    return bad.length ? '食い違い: ' + bad.join('、') : { ok: true, detail: 'お金 ' + r.spending.length + '行・ケチ進行 ' + r.cuts.length + '行・スポンサー ' + r.sponsorChecks.length + '行' };
  }, { screen: 'result' });

  ui.registerSelfTest('result：記録の箱と主ボタンが表示領域に見える', function (ctx) {
    var box = ctx.root.querySelector('.rs-detail');
    var p = ctx.root.querySelector('[data-primary]');
    if (!box || !p) return '記録の箱か主ボタンがない';
    var b = box.getBoundingClientRect();
    var r = p.getBoundingClientRect();
    if (b.height < 40) return '記録の箱が低すぎる（' + Math.round(b.height) + 'px）';
    return (r.bottom <= window.innerHeight + 1 && r.top >= 0) || '主ボタンが表示領域の外';
  }, { screen: 'result' });

  // ---- ending ----
  ui.registerSelfTest('ending：在任年数の文字が view.ending.years を含み、終わり方が reasonLabel と同じ', function (ctx) {
    var e = view().ending;
    var years = text(ctx.root, '.ed-years');
    if (years === null || years.indexOf(String(e.years)) < 0) return '在任年数が「' + years + '」（' + e.years + '）';
    var reason = text(ctx.root, '.ed-reason');
    return reason === e.reasonLabel ? { ok: true, detail: reason + '・' + years } : '終わり方が「' + reason + '」（' + e.reasonLabel + '）';
  }, { screen: 'ending' });

  ui.registerSelfTest('ending：記録の数が view.ending と同じで、主ボタンが finish', function (ctx) {
    var e = view().ending;
    var want = {
      best: ui.fmt.rating(e.bestRating),
      rivalWins: e.rivalWins + '年',
      legend: e.legendCount + '回',
      cut: e.cutCount + '回',
    };
    var bad = [];
    Object.keys(want).forEach(function (k) {
      var got = text(ctx.root, '[data-stat="' + k + '"] .ed-stat-value');
      if (got !== want[k]) bad.push(k + ' が「' + got + '」（' + want[k] + '）');
    });
    var t = e.teamRecord;
    var row = text(ctx.root, '.ed-team-row') || '';
    if (row.indexOf(t.shu + '勝') < 0 || row.indexOf(t.gin + '勝') < 0 || row.indexOf('引き分け ' + t.draw) < 0) bad.push('組の勝ち負けが「' + row + '」');
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || p.disabled || p.textContent !== 'タイトルへ' || !ui.findAction('finish')) bad.push('主ボタンが「タイトルへ」（finish）でない');
    return bad.length ? bad.join('、') : { ok: true, detail: want.best + '・' + want.rivalWins + '・' + want.legend + '・' + want.cut };
  }, { screen: 'ending' });
})();
