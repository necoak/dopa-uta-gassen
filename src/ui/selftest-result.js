// 画面 result・ending の自己テスト（T-210。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
// ui.bottomButtons は src/ui/selftest-title.js にある（order.json でこのファイルより前）。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var view = ui.T.view;
  var text = ui.T.text;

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

  // T-819：目標に届いた年だけ「引き直し券 +1 → 12枚」。届かなかった年・更迭の年（D-127）は出ない
  ui.registerSelfTest('result：目標に届いた年だけ、ふえた引き直し券と、ふえたあとの枚数が view と同じで見える', function (ctx) {
    var r = view().result;
    var t = r.tickets;
    var box = ctx.root.querySelector('.rs-tickets');
    if (!r.met || r.verdict === 'fired') return box ? '券がふえない年に券が出ている' : { ok: true, detail: r.verdict === 'fired' ? '更迭の年は出さない' : '届かなかった年は出さない' };
    if (!box || !ui.T.inView(box)) return '券が見えない';
    if (box.getBoundingClientRect().bottom > box.closest('.rs-verdict').getBoundingClientRect().bottom + 0.5) return '券が続投の帯からはみ出している';
    var want = '引き直し券 +' + t.gained + ' → ' + t.now + '枚';
    if (box.textContent !== want) return '「' + box.textContent + '」（' + want + '）';
    if (ctx.params && ctx.params.preset === 'ticket' && !t.gained) return '見本 ticket で券がふえていない';
    return { ok: true, detail: want };
  }, { screen: 'result' });

  ui.registerSelfTest('result：他局の行の数が view と同じで、記録の欄は企画・組・他局だけ', function (ctx) {
    var r = view().result;
    var n = ctx.root.querySelectorAll('[data-block="rivals"] .rs-line').length;
    if (n !== r.rivals.length + 1) return '他局の行が ' + n + '（' + (r.rivals.length + 1) + '）';
    var blocks = Array.prototype.map.call(ctx.root.querySelectorAll('.rs-detail > *'), function (b) { return b.getAttribute('data-block'); });
    var want = (historyRows(view()).length ? ['history'] : []).concat('teams', 'rivals');
    return blocks.join() === want.join() ? { ok: true, detail: blocks.join('・') } : '記録の欄が ' + blocks.join('・') + '（' + want.join('・') + '）';
  }, { screen: 'result' });

  // T-726（企画書16.9）：今年の企画と、効いた分（本番の番組全体への上乗せ）。企画がなければ帯を出さない。
  // いちばん長い名前の企画と、いちばん長い上乗せの札がそろった形も見る
  function planProblem(root) {
    var v = view();
    var box = root.querySelector('.rs-plan');
    var t = v.policy.theme;
    if (!t) return box ? '企画が決まっていないのに帯がある' : null;
    if (!box || text(box, '.rs-plan-name strong') !== t.name || text(box, '.pl-big') !== t.big || box.getAttribute('data-air') !== v.air.key) return '企画の帯が違う';
    var want = v.result.extraItems.filter(function (x) { return !!x.value; }).map(function (x) { return x.text; }).sort();
    var got = Array.prototype.map.call(box.querySelectorAll('[data-effect-kind]'), function (n) { return n.getAttribute('aria-label'); }).sort();
    if (want.join('|') !== got.join('|')) return '効いた分が「' + got.join('|') + '」（' + want.join('|') + '）';
    var q = box.getBoundingClientRect();
    var out = Array.prototype.filter.call(box.querySelectorAll('.fx-chip, .rs-plan-name > *'), function (n) { return n.getBoundingClientRect().right > q.right - 4; })[0];
    return out ? '「' + out.textContent + '」が帯からはみ出す' : null;
  }
  ui.registerSelfTest('result：今年の企画の帯が view.policy.theme のとおり（決まっていなければ出さない）で、効いた分の札が view.result.extraItems のとおり。はみ出さない', function (ctx) {
    var own = planProblem(ctx.root);
    if (own) return own;
    var bad = ui.withView(function (v) {
      v.policy.theme = longTheme();
      v.result.extraItems = ui.fullExtraItems();
    }, function () {
      ui.show('result');
      return planProblem(ctx.root) || (document.documentElement.scrollHeight > window.innerHeight ? '縦に収まらない' : null) || ui.fitProblems(ctx.root)[0] || ui.nowrapProblems(ctx.root)[0];
    });
    ui.show('result');
    return bad ? '企画のある形：' + bad : { ok: true, detail: view().policy.theme ? view().policy.theme.name : '企画なし' };
  }, { screen: 'result' });

  // いちばん長い名前の企画（view.policy.theme の形）
  function longTheme() {
    var t = Dopa.config.plan.themes.slice().sort(function (a, b) { return b.name.length - a.name.length; })[0];
    return { id: t.id, name: t.name, big: t.big, text: t.text, favors: '', fitCount: null };
  }
  // これまでの企画の行（最近の5年）。企画のなかった年は出ない。1年だけなら欄を出さない
  function historyRows(v) {
    if (!v.planHistory.length) return [];
    return v.planHistory.concat(v.policy.theme ? [{ year: v.year, name: v.policy.theme.name, avg: v.result.avgRating }] : []).slice(-5);
  }

  // これまでの企画：1年目は出さない。去年まで（view.planHistory）と今年が古い順に最近の5年、名前・視聴率が view と同じ、最高の年だけに印。
  // 長く続いて、いちばん長い名前だけが並んでも、いちばん狭い幅で切れない
  function historyProblem(root) {
    var v = view();
    var rows = Array.prototype.slice.call(root.querySelectorAll('[data-plan-year]'));
    var want = historyRows(v);
    if (!want.length) return rows.length ? '前の年の企画がないのに、これまでの企画がある' : null;
    var top = Math.max.apply(null, want.map(function (x) { return x.avg; }));
    var text1 = want.map(function (x) { return (x.year === v.year ? '今年' : x.year + '年目') + x.name + (x.avg === top ? '最高' : '') + ui.fmt.rating(x.avg); }).join('|');
    var got = rows.map(function (n) { return n.textContent; }).join('|');
    if (got !== text1) return 'これまでの企画が「' + got + '」（' + text1 + '）';
    var bad = rows.filter(function (n) { return Array.prototype.some.call(n.children, function (c, i) { return c.scrollWidth > c.clientWidth + 1 || (i && c.getBoundingClientRect().left < n.children[i - 1].getBoundingClientRect().right); }); })[0];
    return bad ? '「' + bad.textContent + '」が切れるか重なる' : null;
  }
  ui.registerSelfTest('result：これまでの企画が view.planHistory と今年のとおりで、最高の年に印。長く続いて、いちばん長い名前でも切れない', function (ctx) {
    var own = historyProblem(ctx.root);
    if (own) return own;
    var long = Dopa.config.plan.themes.map(function (t) { return t.name; }).sort(function (a, b) { return b.length - a.length; })[0];
    var bad = ui.withView(function (v) {
      v.policy.theme = longTheme();
      v.planHistory = [1, 2, 3, 4, 5].map(function (y) { return { year: 10 + y, themeId: 'x', name: long, big: '', avg: 20 + y * 7.3 }; });
    }, function () {
      ui.show('result');
      return historyProblem(ctx.root);
    });
    ui.show('result');
    return bad ? '長く続いた形：' + bad : { ok: true, detail: '去年まで ' + view().planHistory.length + '年' };
  }, { screen: 'result' });

  ui.registerSelfTest('result：記録の箱と主ボタンが表示領域に見える', function (ctx) {
    var box = ctx.root.querySelector('.rs-detail');
    var p = ctx.root.querySelector('[data-primary]');
    if (!box || !p) return '記録の箱か主ボタンがない';
    var b = box.getBoundingClientRect();
    var r = p.getBoundingClientRect();
    if (b.height < 40) return '記録の箱が低すぎる（' + Math.round(b.height) + 'px）';
    return (r.bottom <= ui.viewBox().bottom + 1 && r.top >= ui.viewBox().top) || '主ボタンが表示領域の外';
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
    return bad.length ? bad.join('、') : { ok: true, detail: want.best + '・' + want.rivalWins + '・' + want.legend };
  }, { screen: 'ending' });

  // ---- T-408：評価の印・最高記録の更新・見本では音を求めない ----
  ui.registerSelfTest('result：評価の印の字が view.result.rank で、見本では押される動きを付けない', function (ctx) {
    var r = view().result;
    var mark = ctx.root.querySelector('.rs-rank-letter');
    if (!mark) return '評価の印がない';
    if (mark.textContent !== r.rank || mark.getAttribute('data-rank') !== r.rank) return '評価の印が「' + mark.textContent + '」（' + r.rank + '）';
    if (!mark.classList.contains('rank-' + r.rank)) return '評価の印の色の class がない（rank-' + r.rank + '）';
    if (mark.classList.contains('rs-stamp-in')) return '見本なのに押される動き（rs-stamp-in）が付いている';
    return { ok: true, detail: '評価 ' + r.rank };
  }, { screen: 'result' });

  ui.registerSelfTest('ending：「最高記録を更新」の印が Dopa.save.newBest のとおり（見本 record で両方、ほかの見本では出ない）', function (ctx) {
    var rec = ui.app.record;
    if (!rec || rec.state !== ui.app.state) return '見本が前の最高記録を決めていない（ui.app.record がない）';
    var n = Dopa.save.newBest(rec.prev, Dopa.save.toBest(ui.app.state));
    if (n.years !== rec.years || n.rating !== rec.rating) return 'ui.app.record が newBest と違う';
    var mark = ctx.root.querySelector('.ed-record');
    var chips = Array.prototype.map.call(ctx.root.querySelectorAll('.ed-record-chip'), function (c) { return c.getAttribute('data-record'); });
    var want = [];
    if (n.years) want.push('years');
    if (n.rating) want.push('rating');
    var preset = ctx.params && ctx.params.preset;
    if (preset === 'record' && want.length !== 2) return '見本 record なのに更新が ' + (want.join('・') || 'なし');
    if (preset !== 'record' && want.length) return '見本 ' + (preset || '（なし）') + ' なのに更新が ' + want.join('・');
    if (!want.length) return !mark || '更新がないのに印がある';
    if (!mark) return '更新（' + want.join('・') + '）なのに印がない';
    if (chips.join(',') !== want.join(',')) return '印の項目が ' + chips.join('・') + '（' + want.join('・') + '）';
    var label = ctx.root.querySelector('.ed-record-label');
    if (!label || label.textContent !== '最高記録を更新') return '印の文字が「' + (label ? label.textContent : null) + '」';
    var yearsNew = !!ctx.root.querySelector('.ed-years.is-new .ed-new');
    var bestNew = !!ctx.root.querySelector('[data-stat="best"].is-new .ed-new');
    if (yearsNew !== n.years || bestNew !== n.rating) return '「更新」の札が在任 ' + yearsNew + '・最高視聴率 ' + bestNew;
    return { ok: true, detail: '更新 ' + want.join('・') };
  }, { screen: 'ending' });

  ui.registerSelfTest('ending：見本では動き（ed-enter）を付けない', function (ctx) {
    var card = ctx.root.querySelector('.ed-card');
    if (!card) return 'カードがない';
    return !card.classList.contains('ed-enter') || '見本なのにカードが出る動き（ed-enter）が付いている';
  }, { screen: 'ending' });

  ['result', 'ending'].forEach(function (name) {
    ui.registerSelfTest(name + '：見本・自己テストでは音と振動を求めず、AudioContext を作らない（FX7）', function () {
      var bad = [];
      if (ui.sound.log.length) bad.push('音の記録 ' + ui.sound.log.map(function (e) { return e.name + (e.played ? '（鳴らした）' : ''); }).join('・'));
      if (ui.vibe.log.length) bad.push('振動の記録 ' + ui.vibe.log.map(function (e) { return e.name + (e.done ? '（振動した）' : ''); }).join('・'));
      if (ui.sound.created()) bad.push('AudioContext を作った');
      return bad.length ? bad.join('、') : true;
    }, { screen: name });
  });
})();
