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

  ui.registerSelfTest('result：記録の行の数が view と同じ（他局・お金の使いみち・ケチ進行・スポンサー）', function (ctx) {
    var r = view().result;
    function count(key, sel) {
      return ctx.root.querySelectorAll('[data-block="' + key + '"] ' + sel).length;
    }
    var bad = [];
    if (count('rivals', '.rs-line') !== r.rivals.length + 1) bad.push('他局 ' + count('rivals', '.rs-line') + '（' + (r.rivals.length + 1) + '）');
    // T-611：お金はまとめの行（1行だけの種類はその行のまま）。まとめを開くと、エンジンの行が全部ある。まとめの額は中の行の合計
    var tops = ctx.root.querySelectorAll('[data-block="spending"] > .rs-lines > li');
    if (tops.length > 5) bad.push('お金のまとめが ' + tops.length + '行');
    var all = Array.prototype.map.call(ctx.root.querySelectorAll('[data-block="spending"] li.rs-line:not(.is-total)'), function (n) { return n.textContent; }).sort().join('|');
    if (all !== r.spending.map(function (x) { return x.label + ui.fmt.delta(x.value); }).sort().join('|')) bad.push('お金の内訳');
    Array.prototype.forEach.call(ctx.root.querySelectorAll('.rs-group'), function (g) {
      var sum = Array.prototype.reduce.call(g.querySelector('ul').querySelectorAll('.rs-line-label'), function (a, n) { return a + r.spending.filter(function (x) { return x.label === n.textContent; })[0].value; }, 0);
      if (g.querySelector('summary .rs-line-value').textContent !== ui.fmt.delta(sum)) bad.push('まとめ「' + g.querySelector('summary').textContent + '」の額');
      var d = g.querySelector('details');
      var first = d.open;
      if (first !== (ctx.params && ctx.params.preset === 'spending' && g.getAttribute('data-group') === 'singer')) bad.push('はじめの内訳の開き方');
      g.querySelector('summary').click();
      if (d.open === first || document.documentElement.scrollWidth > window.innerWidth) bad.push('押しても内訳が開かないか、はみ出す');
      g.querySelector('summary').click();
    });
    if (count('cuts', 'li') !== r.cuts.length) bad.push('ケチ進行 ' + count('cuts', 'li') + '（' + r.cuts.length + '）');
    if (count('sponsors', '.rs-line') !== r.sponsorBroken.length) bad.push('スポンサー ' + count('sponsors', '.rs-line') + '（' + r.sponsorBroken.length + '）');
    var total = ctx.root.querySelector('[data-block="spending"] .is-total .rs-line-value');
    if (!total || total.textContent !== ui.fmt.money(r.leftAtEnd)) bad.push('年末の残り');
    return bad.length ? '食い違い: ' + bad.join('、') : { ok: true, detail: 'お金 ' + r.spending.length + '行・ケチ進行 ' + r.cuts.length + '行・降りたスポンサー ' + r.sponsorBroken.length + '行' };
  }, { screen: 'result' });

  // T-726（企画書16.9）：今年の企画と、効いた分（本番の番組全体への上乗せ・出演交渉の当たり）
  ui.registerSelfTest('result：今年の企画の名前と大きい字が view.policy.theme、効いた分の札が view.result.extraItems と歌手の当たりのとおりで、はみ出さない', function (ctx) {
    var v = view();
    var box = ctx.root.querySelector('.rs-plan');
    if (!box || text(box, '.rs-plan-name strong') !== v.policy.theme.name || text(box, '.pl-big') !== v.policy.theme.big || box.getAttribute('data-air') !== v.air.key) return '企画の帯が違う';
    var want = v.result.extraItems.filter(function (x) { return x.value !== null; }).map(function (x) { return x.text; }).sort();
    var got = Array.prototype.map.call(box.querySelectorAll('[data-effect-kind]'), function (n) { return n.getAttribute('aria-label'); }).sort();
    if (want.join('|') !== got.join('|')) return '効いた分が「' + got.join('|') + '」（' + want.join('|') + '）';
    var hits = v.singers.filter(function (s) { return !!s.hit; });
    var chip = box.querySelector('[data-hits]');
    var sum = Math.round(hits.reduce(function (a, s) { return a + s.hit.boost; }, 0) * 10) / 10;
    if ((chip ? chip.textContent : null) !== (hits.length ? '出演交渉の当たり ' + hits.length + '組 +' + sum : null)) return '当たりの札が「' + (chip && chip.textContent) + '」';
    var q = box.getBoundingClientRect();
    var out = Array.prototype.filter.call(box.querySelectorAll('.fx-chip, .rs-plan-name > *'), function (n) { return n.getBoundingClientRect().right > q.right - 4; })[0];
    if (out) return '「' + out.textContent + '」が帯からはみ出す';
    return { ok: true, detail: v.policy.theme.name + '・効いた分 ' + got.length + '・当たり ' + hits.length + '組' };
  }, { screen: 'result' });

  // これまでの企画：1年目は出さない。去年まで（view.planHistory）と今年が古い順に最近の5年、名前・視聴率が view と同じ、最高の年だけに印。
  // 長く続いて、いちばん長い名前だけが並んでも、いちばん狭い幅で切れない
  function historyProblem(root) {
    var v = view();
    var rows = Array.prototype.slice.call(root.querySelectorAll('[data-plan-year]'));
    if (!v.planHistory.length) return rows.length ? '1年目なのに、これまでの企画がある' : null;
    var want = v.planHistory.concat({ year: v.year, name: v.policy.theme.name, avg: v.result.avgRating }).slice(-5);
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
      v.policy.theme.name = long; // 年（v.year）は変えない：内訳の開き方が年ごとなので、見本 spending が閉じてしまう
      v.planHistory = [1, 2, 3, 4, 5].map(function (y) { return { year: 10 + y, themeId: 'x', name: long, big: '', avg: 20 + y * 7.3 }; });
    }, function () {
      ui.show('result');
      return historyProblem(ctx.root);
    });
    ui.show('result');
    return bad ? '長く続いた形：' + bad : { ok: true, detail: '去年まで ' + view().planHistory.length + '年' };
  }, { screen: 'result' });

  // T-307（D-054 (1)。回174 の qa）・T-713（企画書15.6）：約束を破って降りたスポンサーの名前・減った協賛・破った約束と、翌年の差し引きの額を
  // view と比べる。見本 penalty では、差し引きが0でないこと（比べが「なし」と「なし」の空振りにならない）も見る。降りた社のいる年は見本に
  // ないので（見本は T-714）、view の戻りを差し替えて行の形も見る
  function sponsorProblem(root, r) {
    var rows = root.querySelectorAll('[data-block="sponsors"] .rs-line');
    if (rows.length !== r.sponsorBroken.length) return 'スポンサーの行 ' + rows.length + '（' + r.sponsorBroken.length + '）';
    for (var i = 0; i < rows.length; i++) {
      var x = r.sponsorBroken[i];
      if (text(rows[i], '.rs-line-label') !== x.name || text(rows[i], '.rs-line-value') !== ui.fmt.delta(-x.amount) || text(rows[i], '.rs-line-note') !== x.text) return (i + 1) + '社目が「' + rows[i].textContent + '」';
    }
    return null;
  }
  ui.registerSelfTest('result：約束を破って降りたスポンサーと翌年の差し引きの額が view と同じ（見本 penalty では差し引きがある）', function (ctx) {
    var r = view().result;
    var bad = [sponsorProblem(ctx.root, r)].filter(Boolean);
    var pen = ctx.root.querySelector('[data-block="penalty"] .rs-line-value');
    var wantPen = r.nextBudgetPenalty > 0 ? ui.fmt.money(r.nextBudgetPenalty) : 'なし';
    if (!pen || pen.textContent !== wantPen) bad.push('翌年の差し引きが「' + (pen ? pen.textContent : null) + '」（' + wantPen + '）');
    else if (pen.classList.contains('neg') !== r.nextBudgetPenalty > 0) bad.push('翌年の差し引きの色');
    if (ctx.params && ctx.params.preset === 'penalty' && !(r.nextBudgetPenalty > 0)) bad.push('見本 penalty なのに差し引き ' + wantPen);
    if (bad.length) return '食い違い: ' + bad.join('、');
    var real = Dopa.engine.view;
    // 出演の要求のうち、文がいちばん長い会社（名前・条件・協賛は config のまま）
    var fake = Dopa.config.sponsor.options.reduce(function (a, o) {
      return a.concat(o.binds.filter(function (b) { return b.key === 'castCount'; }).map(function (b) {
        return { sponsorId: o.id, name: o.name, bindKey: b.key, text: '（確かめ）' + Dopa.calendar.fill(Dopa.config.sponsor.bindTexts.castCount, b), amount: o.add };
      }));
    }, []).sort(function (a, b) { return b.text.length - a.text.length; }).slice(0, 1);
    Dopa.engine.view = function (st) {
      var v = real(st);
      if (v.result) v.result.sponsorBroken = fake;
      return v;
    };
    try {
      ui.show('result');
      var e = sponsorProblem(ctx.root, view().result);
      if (e) return '降りた社のいる形：' + e;
      if (document.documentElement.scrollWidth > window.innerWidth) return '降りた社のいる形で横にはみ出す';
    } finally {
      Dopa.engine.view = real;
      ui.show('result');
    }
    return { ok: true, detail: '降りたスポンサー ' + r.sponsorBroken.length + '社・差し引き ' + wantPen };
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

  ui.registerSelfTest('result：ラストステージの歌手が view.result.lastStage と同じ（いなければ欄を出さない）', function (ctx) {
    var ids = Dopa.engine.view(ui.app.state).result.lastStage;
    if (ctx.params.preset === 'last' && !ids.length) return '見本 last なのにラストステージの歌手がいない';
    var got = Array.prototype.map.call(ctx.root.querySelectorAll('[data-last-stage]'), function (n) { return n.getAttribute('data-last-stage'); });
    if (!!ctx.root.querySelector('[data-block="lastStage"]') !== ids.length > 0) return '欄の有無が違う';
    return got.join() === ids.join() ? { ok: true, detail: ids.length + '組' } : got.join() + '（view は ' + ids.join() + '）';
  }, { screen: 'result' });

  // 回440-1：ラストステージの欄は、4組いて名前がいちばん長くても名前を切らず、「この番組を最後に引退」は1回だけ
  ui.registerSelfTest('result：ラストステージの欄の名前が、いちばん長い名前の4組でも切れず、引退の文は1回だけ', function (ctx) {
    var long = ui.longestNames();
    var names = long.roster.slice(0, 3).concat(long.made);
    var bad = ui.withView(function (v) {
      v.singers.slice(0, names.length).forEach(function (s, i) { s.name = names[i]; });
      v.result.lastStage = v.singers.slice(0, names.length).map(function (s) { return s.id; });
    }, function () {
      ui.show('result');
      var box = ctx.root.querySelector('[data-block="lastStage"]');
      var cut = Array.prototype.filter.call(box.querySelectorAll('.rs-last-name'), ui.textCut)[0];
      if (cut) return '「' + cut.textContent + '」が切れている';
      if (box.querySelectorAll('.rs-last-name').length !== names.length) return '名前の数が違う';
      return box.innerText.split('この番組を最後に引退').length === 2 ? null : '「この番組を最後に引退」が1回でない';
    });
    ui.show('result');
    return bad || { ok: true, detail: names.join('・') };
  }, { screen: 'result' });
})();
