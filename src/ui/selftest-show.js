// 画面 show の自己テスト（T-209。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var view = ui.T.view;
  var findBy = ui.T.findBy;
  var lowestRow = ui.T.lowestRow;

  function inViewport(node) {
    if (!node) return false;
    var r = node.getBoundingClientRect();
    return r.height > 0 && r.top >= ui.viewBox().top - 1 && r.bottom <= ui.viewBox().bottom + 1;
  }

  ui.registerSelfTest('show：主ボタンがいちばん下の行にある', function (ctx) {
    var low = lowestRow(ctx.root);
    if (!low.length) return 'ボタンがない';
    var p = low.filter(function (b) { return b.hasAttribute('data-primary'); });
    if (p.length !== 1) return 'いちばん下の行に主ボタンがない（' + low.length + '個、主ボタン ' + p.length + '個）';
    var others = low.filter(function (b) { return b !== p[0] && !b.classList.contains('sh-fast'); });
    return others.length === 0 || 'いちばん下の行に主ボタンと早送りのほかのボタンがある（' + others.length + '個）';
  }, { screen: 'show' });

  // 画面に描いている本番の値：出来のリールが回っているあいだは perform の前の view.show（ui.showRun.shown。T-407）、ほかは view.show
  function shown() {
    var sh = ui.showRun.shown();
    var st = ui.showRun.state().stage;
    var spin = !!st && (st.mode === 'spin' || st.mode === 'frozen');
    if (spin && sh.index !== view().show.index - 1) throw new Error('回っている途中の値が perform の1つ前でない（' + sh.index + '／' + view().show.index + '）');
    if (!spin && sh !== null && JSON.stringify(sh) !== JSON.stringify(view().show)) throw new Error('止まっているのに描いている値が view.show と違う');
    return sh;
  }

  ui.registerSelfTest('show：出来の出た行の数が view.show.index と同じで、行の数が slots と同じ', function (ctx) {
    var sh = shown();
    var rows = ctx.root.querySelectorAll('.sh-list .sh-row');
    var sung = ctx.root.querySelectorAll('.sh-list .sh-row-grade[data-grade]');
    if (rows.length !== sh.slots.length) return '行が ' + rows.length + '（slots は ' + sh.slots.length + '）';
    if (sung.length !== sh.index) return '出来の出た行が ' + sung.length + '（index は ' + sh.index + '）';
    for (var i = 0; i < sh.index; i++) {
      var g = rows[i].querySelector('.sh-row-grade');
      if (g.textContent.indexOf(sh.slots[i].gradeLabel) !== 0 || g.textContent.indexOf('+' + sh.slots[i].score) < 0) return (i + 1) + '行目が「' + g.textContent + '」';
    }
    return { ok: true, detail: sung.length + '／' + rows.length + '行' };
  }, { screen: 'show' });

  // グラフの点の数え方：自局と他局3つの折れ線（polyline）の points の数が、どれも view.show.curve の数と同じ（curve が空なら線はない）
  ui.registerSelfTest('show：グラフの点の数が view.show.curve の数と同じ（4本の線のどれも）', function (ctx) {
    var sh = shown();
    var lines = ctx.root.querySelectorAll('.sh-svg polyline');
    if (!sh.curve.length) return lines.length === 0 || '点がないのに線がある';
    if (lines.length !== 1 + sh.rivals.length) return '線が ' + lines.length + '本';
    for (var i = 0; i < lines.length; i++) {
      var n = lines[i].getAttribute('points').trim().split(/\s+/).length;
      if (n !== sh.curve.length) return lines[i].getAttribute('data-line') + ' の点が ' + n + '（curve は ' + sh.curve.length + '）';
    }
    var legend = ctx.root.querySelectorAll('.sh-legend [data-legend]');
    if (legend.length !== 1 + sh.rivals.length) return '凡例が ' + legend.length + '個';
    return { ok: true, detail: lines.length + '本 × ' + sh.curve.length + '点' };
  }, { screen: 'show' });

  ui.registerSelfTest('show：いまの視聴率・ここまでの平均と目標（届いていなければ ＜）・組の得点が view と同じ。最後の組のあとの平均は結果と同じ', function (ctx) {
    var sh = shown();
    var r = ctx.root.querySelector('.sh-rating-num');
    if (!r || r.textContent !== ui.fmt.rating(sh.rating)) return '視聴率が「' + (r && r.textContent) + '」（' + sh.rating + '）';
    var line = ctx.root.querySelector('.sh-avg');
    var target = view().target;
    var want = '平均 ' + (sh.avg === null ? '—　' : ui.fmt.rating(sh.avg) + (sh.avg < target ? ' ＜ ' : ' ≧ ')) + '目標 ' + ui.fmt.rating(target);
    if (line.textContent.slice(-want.length) !== want) return '平均が「' + line.textContent + '」（' + want + '）';
    var q = line.getBoundingClientRect();
    var goal = line.querySelector('.sh-target').getBoundingClientRect();
    if (goal.right > q.right || goal.bottom > q.bottom || q.right > window.innerWidth || q.left < ctx.root.querySelector('.sh-title').getBoundingClientRect().right || q.height > 21) return '平均の行が入らない';
    if (sh.done) {
      var end = Dopa.engine.view(Dopa.engine.apply(ui.app.state, ui.findAction('proceed')).state).result;
      if (sh.avg !== end.avgRating) return '最後の組のあとの平均が ' + sh.avg + '（結果は ' + end.avgRating + '）';
    }
    var shu = ctx.root.querySelector('.sh-pts-shu');
    var gin = ctx.root.querySelector('.sh-pts-gin');
    if (!shu || !gin || shu.textContent !== String(sh.scores.shu) || gin.textContent !== String(sh.scores.gin)) return '得点が食い違う';
    return { ok: true, detail: ui.fmt.rating(sh.rating) + '、' + sh.scores.shu + '−' + sh.scores.gin };
  }, { screen: 'show' });

  // T-810：運のある能力の当たり外れ。1組ずつ歌わせ、イベント performed の luck と同じものが、出来の出たあとだけ、その組の札に出る（大トリも）
  ui.registerSelfTest('show：能力の当たり・外れが、その組の出来が出たあとだけ、イベントと同じ値で札に出る（回っている途中は出ない）', function (ctx) {
    var keep = ui.T.keepPlay();
    var saved = ui.showRun.saved();
    var said = 0;
    try {
      if (ctx.params && ctx.params.preset === 'luck' && !ctx.root.querySelector('.sh-luck.hit')) return '見本 luck に当たりが出ていない';
      while (!view().show.done) {
        var before = view();
        var r = Dopa.engine.apply(ui.app.state, ui.findAction('perform'));
        ui.app.state = r.state;
        var p = r.events.filter(function (e) { return e.type === 'performed'; })[0];
        // この組に運のある能力がなければ、当たりと外れの両方を当てはめて、枠に入ることも見る
        var singer = findBy(view().singers, 'id', p.singerId);
        var lucks = p.luck ? [p.luck] : singer.ability ? [{ won: true, value: 12 }, { won: false, value: -8 }, { won: false, value: 0 }] : [null];
        for (var i = 0; i < lucks.length; i++) {
          var st = { index: p.index, singerId: p.singerId, grade: p.grade, luck: lucks[i], before: before, mode: 'frozen', started: true, fresh: false, announced: false };
          ui.showRun.draw(st);
          if (ctx.root.querySelector('.sh-luck')) return '回っている途中に、当たり外れが出ている';
          var high = ctx.root.querySelector('.sh-now').offsetHeight;
          st.mode = 'sung';
          ui.showRun.draw(st);
          var line = ctx.root.querySelector('.sh-luck');
          if (!!line !== !!lucks[i]) return (p.index + 1) + '組目の当たり外れが' + (line ? 'ある' : 'ない');
          if (!line) continue;
          var want = singer.ability.label + ' ' + (lucks[i].won ? '当たり！' : '外れ……') + (lucks[i].value ? ui.signed(lucks[i].value) : '');
          if (line.textContent !== want) return '「' + line.textContent + '」（' + want + '）';
          var card = ctx.root.querySelector('.sh-now');
          if (!view().show.done && card.offsetHeight > high) return '札が高くなる（' + high + ' → ' + card.offsetHeight + '）';
          if (line.firstChild.getBoundingClientRect().right > line.getBoundingClientRect().right + 1) return '「' + want + '」が枠の外';
          said++;
        }
      }
      return { ok: true, detail: said + '通り' };
    } finally {
      keep();
      ui.showRun.draw(saved);
    }
  }, { screen: 'show' });

  // 結果を先に見せない（H-079 (3)）：次の組のリールを回したことにして描き、数が前のまま変わらないことを見る
  ui.registerSelfTest('show：次の組のリールが回っているあいだ、いまの視聴率と平均は前の数のまま（止まると view のとおり）', function (ctx) {
    if (view().show.done) return { ok: true, detail: '全員のあと' };
    var saved = ui.showRun.saved();
    var state = ui.app.state;
    var before = view().show;
    var nums = function () { return ui.T.text(ctx.root, '.sh-rating-num') + '／' + ui.T.text(ctx.root, '.sh-avg'); };
    try {
      ui.showRun.draw(null); // 見本 grade は回っている途中なので、止まった形から始める
      var was = nums();
      ui.app.state = Dopa.engine.apply(state, ui.findAction('perform')).state;
      var next = view().show;
      ui.showRun.draw({ index: before.index, singerId: next.slots[before.index].singerId, grade: next.slots[before.index].grade, before: { show: before }, mode: 'frozen', started: true, fresh: false, announced: false });
      if (nums() !== was) return '回っている途中に「' + was + '」が「' + nums() + '」に変わった';
      ui.showRun.draw(null);
      if (ui.T.text(ctx.root, '.sh-avg-num') !== ui.fmt.rating(next.avg)) return '止まったあとの平均が「' + nums() + '」（' + next.avg + '）';
      return { ok: true, detail: was + ' → ' + nums() };
    } finally {
      ui.app.state = state;
      ui.showRun.draw(saved);
    }
  }, { screen: 'show' });

  ui.registerSelfTest('show：全員のあとだけ「結果へ」（proceed）が出て、その前は止める・早送り', function (ctx) {
    var sh = view().show;
    var p = ctx.root.querySelector('[data-primary]');
    if (!p) return '主ボタンがない';
    if (sh.done) return (p.textContent === '結果へ' && !p.disabled && !!ui.findAction('proceed')) || '全員のあとなのに主ボタンが「' + p.textContent + '」';
    if (p.textContent === '結果へ') return 'まだ歌っていない組があるのに「結果へ」が出ている';
    return (!!ctx.root.querySelector('.sh-fast') && !ui.findAction('proceed')) || '早送りがない、か proceed が出せる';
  }, { screen: 'show' });

  // T-620（企画書15.3。docs/api.md 11.3 (r3) (b)。D-072 (k2)）：全員のあとで最後の組のリールが止まっていれば（勝ち組の発表）、知らせだけの
  // 画面（目印・「まもなく結果へ進む」の1行）。主ボタン「結果へ」は押せる（押せばすぐ）。歌っている途中と、最後の組のリールが回っている
  // 途中は目印がない（止める・早送り、または「結果へ」だけ）
  ui.registerSelfTest('show：全員のあと（発表の画面）だけ知らせだけの画面で「まもなく結果へ進む」、歌っている途中は止める', function (ctx) {
    var v = view();
    var st = ui.showRun.state().stage;
    var spin = !!(st && (st.mode === 'spin' || st.mode === 'frozen'));
    var want = v.show.done && !spin;
    var mark = !!ctx.root.querySelector('.screen[data-notice="hold"]');
    if (want !== !!(v.notice && v.notice.only) && !spin) return '全員のあと ' + v.show.done + ' と view の notice（' + JSON.stringify(v.notice) + '）が合わない';
    if (mark !== want) return '目印 ' + mark + '（全員のあと ' + v.show.done + '・リール ' + spin + '）';
    if (!want) return { ok: true, detail: v.show.done ? '最後の組のリールが回っている途中（待たない）' : '歌っている途中（' + v.show.index + '／' + v.show.total + '組。止める）' };
    var hint = ctx.root.querySelector('[data-notice-hint] .nt-text');
    if (!hint || hint.textContent !== ui.notice.text('show')) return '「' + ui.notice.text('show') + '」の1行がない';
    if (!ctx.root.querySelector('.sh-now.is-done') || !ctx.root.querySelector('.sh-score')) return '勝ち組の発表か組の得点が見えない';
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || p.disabled || p.textContent !== '結果へ') return '主ボタン「結果へ」が押せない';
    return { ok: true, detail: '全員のあと（' + v.show.winnerLabel + '）。知らせだけの画面' };
  }, { screen: 'show' });

  // T-620（宿題 H-064 (1)）：見本 legend は、伝説の名演が出た組の直後で、まだ歌う組がある（view.show.done が false）。金の光と札が出ている
  ui.registerSelfTest('show：見本 legend は伝説の名演の組の直後で、まだ歌う組があり、金の光と札が出ている', function (ctx) {
    if (!(ctx.params && ctx.params.screen === 'show' && ctx.params.preset === 'legend')) return { ok: true, detail: '見本 legend でない（見ない）' };
    var sh = view().show;
    if (sh.done) return '全員が歌い終わっている（伝説の名演が最後の組）';
    var slot = sh.slots[sh.index - 1];
    if (!slot || slot.grade !== Dopa.config.producer.legendGrade) return '直前の組が伝説の名演でない（' + (slot && slot.grade) + '）';
    var card = ctx.root.querySelector('.sh-now.grade-legend');
    var tag = ctx.root.querySelector('.sh-legend-tag');
    if (!card || !ctx.root.querySelector('.sh-legend-glow') || !tag || tag.textContent.indexOf(slot.gradeLabel) < 0) return '金の光か札がない';
    return { ok: true, detail: 'seed ' + ui.app.seed + '・' + sh.index + '／' + sh.total + '組目が' + slot.gradeLabel };
  }, { screen: 'show' });

  ui.registerSelfTest('show：いま歌った組（なければ次の組）の行が一覧の箱の中に見える', function (ctx) {
    var row = ctx.root.querySelector('.sh-row.current') || ctx.root.querySelector('.sh-row.next');
    if (!row) return shown().done || 'いまの組の行がない';
    var box = row.closest('.scroll').getBoundingClientRect();
    var r = row.getBoundingClientRect();
    return (r.top >= box.top - 1 && r.bottom <= box.bottom + 1) || '行が箱の外（' + Math.round(r.top) + '〜' + Math.round(r.bottom) + '、箱 ' + Math.round(box.top) + '〜' + Math.round(box.bottom) + '）';
  }, { screen: 'show' });

  // 差し戻し（回433）：高い画面では、次の組の名前を切らない（いちばん長い名前に替えても。入らなければトリ・大トリの札が次の行へ）
  ui.registerSelfTest('show：高い画面（700以上）では、次の組の名前がいちばん長い名前でも切れない', function (ctx) {
    var n = ctx.root.querySelector('.sh-next-name');
    if (!n || ui.viewBox().height < 700) return { ok: true, detail: n ? '低い画面（見ない）' : '次の組の行がない' };
    var cut = function () { return n.scrollWidth > n.clientWidth + 1; };
    if (cut()) return '「' + n.textContent + '」が切れている';
    var name = n.textContent;
    var long = view().singers.map(function (x) { return x.name; }).sort(function (a, b) { return b.length - a.length; })[0];
    n.textContent = long;
    var bad = cut();
    n.textContent = name;
    return !bad ? { ok: true, detail: name + '・' + long } : '「' + long + '」だと切れる';
  }, { screen: 'show' });

  ui.registerSelfTest('show：グラフと主ボタンが表示領域に見える', function (ctx) {
    return (inViewport(ctx.root.querySelector('.sh-plot')) && inViewport(ctx.root.querySelector('[data-primary]'))) || 'グラフか主ボタンが見えない';
  }, { screen: 'show' });

  // T-302（宿題 H-039 の (1)）：トリ・大トリの印が view.show.toriIndex・ootoriIndex の行にだけある（UI で位置を数えない）
  ui.registerSelfTest('show：トリ・大トリの印のある行が view.show.toriIndex・ootoriIndex の行', function (ctx) {
    var sh = view().show;
    if (typeof sh.ootoriIndex !== 'number') return 'view.show.ootoriIndex がない';
    var marks = ctx.root.querySelectorAll('.sh-list .sh-row-tori');
    var bad = [];
    var seen = {};
    for (var i = 0; i < marks.length; i++) {
      var idx = Number(marks[i].closest('.sh-row').getAttribute('data-index'));
      var want = idx === sh.ootoriIndex ? '大トリ' : idx === sh.toriIndex ? 'トリ' : null;
      if (marks[i].textContent !== want) bad.push((idx + 1) + '行目が「' + marks[i].textContent + '」');
      seen[marks[i].textContent] = idx;
    }
    if (seen['大トリ'] !== sh.ootoriIndex) bad.push('大トリの印が ' + seen['大トリ'] + ' の行（view は ' + sh.ootoriIndex + '）');
    if (sh.toriIndex !== null && seen['トリ'] !== sh.toriIndex) bad.push('トリの印が ' + seen['トリ'] + ' の行（view は ' + sh.toriIndex + '）');
    if (marks.length !== (sh.toriIndex === null ? 1 : 2)) bad.push('印が ' + marks.length + '個');
    // いま・次の組の札も、その組が toriIndex・ootoriIndex のときだけ印を出す
    var nextTag = ctx.root.querySelector('.sh-next-tori');
    var nextEl = ctx.root.querySelector('.sh-next');
    var ni = nextEl ? Number(nextEl.getAttribute('data-next')) : -1;
    var nextWant = ni >= 0 ? (ni === sh.ootoriIndex ? '大トリ' : ni === sh.toriIndex ? 'トリ' : null) : null;
    if (nextEl && ni !== (Number(ctx.root.querySelector('.sh-now').getAttribute('data-singing')) + 1)) bad.push('次の組の札が ' + ni + ' の組');
    if ((nextTag ? nextTag.textContent : null) !== nextWant) bad.push('次の組の印が「' + (nextTag && nextTag.textContent) + '」（' + nextWant + '）');
    // いま歌っている・歌った組の札：トリ・大トリなら大きく（is-tori・is-ootori）、ほかは付かない（T-407）
    var card = ctx.root.querySelector('.sh-now[data-singing]');
    if (card) {
      var ci = Number(card.getAttribute('data-singing'));
      var cw = ci === sh.ootoriIndex ? 'is-ootori' : ci === sh.toriIndex ? 'is-tori' : null;
      var has = card.classList.contains('is-ootori') ? 'is-ootori' : card.classList.contains('is-tori') ? 'is-tori' : null;
      if (has !== cw) bad.push('札の大きさが ' + has + '（' + cw + '）');
    }
    return bad.length ? bad.join('、') : { ok: true, detail: 'トリ ' + sh.toriIndex + '・大トリ ' + sh.ootoriIndex + '（' + sh.slots.length + '組）' };
  }, { screen: 'show' });

  // （ジャンルの字は、一覧の名前と同じく、幅320（ui.LIST_FULL_MIN_W 未満）でだけ「…」になってよい。前からの作り）
  // いまの組の札：始めの1行に時刻と何組目か（トリ・大トリならその名前も）、紹介の行に歌手のジャンル。一覧の左の列は、トリ・大トリの札か時刻
  ui.registerSelfTest('show：いまの組の札の時刻・何組目・ジャンルと、一覧の左の列が view と同じ', function (ctx) {
    var sh = shown();
    var rows = ctx.root.querySelectorAll('.sh-list .sh-row');
    for (var k = 0; k < rows.length; k++) {
      var left = rows[k].querySelector('.sh-row-left').textContent;
      var want = k === sh.ootoriIndex ? '大トリ' : k === sh.toriIndex ? 'トリ' : sh.slots[k].timeLabel;
      if (left !== want) return (k + 1) + '行目の左が「' + left + '」（' + want + '）';
    }
    var card = ctx.root.querySelector('.sh-now[data-singing]');
    var i = card ? Number(card.getAttribute('data-singing')) : -1;
    if (i < 0) return { ok: true, detail: '始まる前か全員のあと' };
    var kick = card.querySelector('.sh-now-kicker').textContent;
    var tori = i === sh.ootoriIndex ? '　大トリ' : i === sh.toriIndex ? '　トリ' : '';
    if (kick !== sh.slots[i].timeLabel + '　' + (i + 1) + '／' + sh.total + '組目' + tori) return '札の1行目が「' + kick + '」';
    var s = findBy(view().singers, 'id', sh.slots[i].singerId);
    var g = card.querySelector('.sh-now-genre');
    return g && g.textContent === s.genreLabel && !(window.innerWidth >= ui.LIST_FULL_MIN_W && ui.textCut(g)) ? { ok: true, detail: kick + '・' + g.textContent } : '札のジャンルが「' + (g && g.textContent) + '」（' + s.genreLabel + '）か、切れている';
  }, { screen: 'show' });

  ui.registerSelfTest('show：番組の札が view.show.extras と同じ数で、札がなければ空の行も出さない', function (ctx) {
    var sh = shown();
    var box = ctx.root.querySelector('.sh-extras');
    var list = ctx.root.querySelectorAll('.sh-extras li:not([data-more])');
    if (list.length !== sh.extras.length) return '札が ' + list.length + '（extras は ' + sh.extras.length + '）';
    return !!box === sh.extras.length > 0 ? { ok: true, detail: '札 ' + list.length } : '札がないのに行がある';
  }, { screen: 'show' });

  // 回440-1（e2e の差し戻し）：見本の歌手は名前が短く、札のはみ出しと名前の切れが見つからなかった。名簿のいちばん長い名前と、伝説の名演を
  // 全部の組に当てて描き、枠に入るかを見る（state は変えない）
  function crowd(at, spin) {
    var long = ui.longestNames();
    return function (v) {
      var sh = v.show;
      var ids = {};
      var legend = Dopa.config.grades.filter(function (g) { return g.key === Dopa.config.producer.legendGrade; })[0];
      sh.slots.forEach(function (x, i) {
        // 名前は、はじめの名簿の長い順と、デビューする歌手のいちばん長い名前
        ids[x.singerId] = i % 4 === 3 ? long.made : long.roster[i % 4];
        x.grade = i <= at ? legend.key : null;
        x.gradeLabel = i <= at ? legend.label : null;
        x.score = i <= at ? 12 : null;
      });
      v.singers.forEach(function (s) { if (ids[s.id]) s.name = ids[s.id]; });
      sh.index = spin ? at : at + 1;
      sh.done = false;
    };
  }
  // 札と一覧の形を見る。悪ければその文
  function crowdProblem(root) {
    var card = root.querySelector('.sh-now');
    var body = card.querySelector('.sh-now-body').getBoundingClientRect();
    var lines = card.querySelectorAll('.sh-now-kicker, .sh-now-intro, .sh-legend-tag');
    for (var i = 0; i < lines.length; i++) {
      if (lines[i].scrollWidth > lines[i].clientWidth + 1) return '札の「' + lines[i].innerText.replace(/\s+/g, ' ') + '」が枠からはみ出す（' + lines[i].scrollWidth + ' > ' + lines[i].clientWidth + '）';
      if (lines[i].getBoundingClientRect().right > body.right + 1) return '札の行が枠の外';
    }
    var rows = root.querySelectorAll('.sh-row');
    var wide = window.innerWidth >= ui.LIST_FULL_MIN_W;
    for (var k = 0; k < rows.length; k++) {
      var name = rows[k].querySelector('.sh-row-name');
      if (wide && ui.textCut(name)) return (k + 1) + '行目の「' + name.textContent + '」が切れている（' + rows[k].innerText.replace(/\s+/g, ' ') + '）';
      var box = rows[k].getBoundingClientRect();
      var r = rows[k].querySelector('.sh-row-grade').getBoundingClientRect();
      if (!r.width) return (k + 1) + '行目の出来が見えない';
      if (r.right > box.right + 1 || r.left < name.getBoundingClientRect().left && r.top < name.getBoundingClientRect().bottom - 2) return (k + 1) + '行目の出来が枠の外か名前の上';
    }
    return null;
  }
  ui.registerSelfTest('show：いちばん長い名前と伝説の名演でも、札が枠に入り、一覧の名前（幅340以上）が切れない', function (ctx) {
    var saved = ui.showRun.saved();
    var total = view().show.slots.length;
    var drawn = 0;
    try {
      for (var at = 0; at < total; at++) {
        for (var spin = 0; spin < 2; spin++) {
          var bad = ui.withView(crowd(at, !!spin), function () {
            var v = view();
            var x = v.show.slots[at];
            ui.showRun.draw(spin ? { index: at, singerId: x.singerId, grade: Dopa.config.producer.legendGrade, before: v, mode: 'frozen', started: true, fresh: false, announced: false } : null);
            return crowdProblem(ctx.root);
          });
          if (bad) return (at + 1) + '組目' + (spin ? '（リール中）' : '') + '：' + bad;
          drawn++;
        }
      }
    } finally {
      ui.showRun.draw(saved);
    }
    return { ok: true, detail: drawn + '通り' };
  }, { screen: 'show' });

  // T-407 の完了条件2：最後の組の伝説の名演でも金の飾りが出る（全員のあとの勝ち組の札に、光と「★伝説の名演★ 歌手」）
  ui.registerSelfTest('show：全員のあとの札の金の飾りは、最後の組が伝説の名演のときだけ', function (ctx) {
    var card = ctx.root.querySelector('.sh-now.is-done');
    if (!card) return { ok: true, detail: '全員のあとでない' };
    var last = view().show.slots[view().show.slots.length - 1];
    var want = last.grade === Dopa.config.producer.legendGrade;
    var tag = card.querySelector('.sh-legend-tag');
    if (card.classList.contains('grade-legend') !== want || !!card.querySelector('.sh-legend-glow') !== want || !!tag !== want) return '金の飾りが ' + !!tag + '（最後の組は ' + last.gradeLabel + '）';
    if (want && (tag.textContent.indexOf(last.gradeLabel) < 0 || tag.textContent.indexOf(findBy(view().singers, 'id', last.singerId).name) < 0)) return '札の字が「' + tag.textContent + '」';
    return { ok: true, detail: '最後の組は ' + last.gradeLabel };
  }, { screen: 'show' });

  // ---- T-407（本番の演出） ----
  function plotBox(ctx) {
    var p = ctx.root.querySelector('.sh-plot');
    return p ? p.getBoundingClientRect() : null;
  }

  ui.registerSelfTest('show：目標の線が1本で、高さが view.target の位置', function (ctx) {
    var v = view();
    var goals = ctx.root.querySelectorAll('.sh-plot .sh-goal');
    if (goals.length !== 1) return '目標の線が ' + goals.length + '本';
    if (Number(goals[0].getAttribute('data-target')) !== v.target) return '目標の線の値が ' + goals[0].getAttribute('data-target') + '（view は ' + v.target + '）';
    var b = plotBox(ctx);
    var rg = ui.showRun.chartRange();
    var want = b.top + ((rg.hi - v.target) / (rg.hi - rg.lo)) * b.height;
    var got = goals[0].getBoundingClientRect().top;
    return Math.abs(got - want) <= 1.5 || '目標の線が ' + got.toFixed(1) + 'px（' + want.toFixed(1) + 'px のはず）';
  }, { screen: 'show' });

  // T-726：いちばん高い数字（config.show.clamp の上限）の年でも線が枠からはみ出さず、ふつうの年は縦の幅の広い目盛りにする（平らに見えない）
  ui.registerSelfTest('show：グラフの縦の幅に、線と目標が全部入る（視聴率の上限でも）。目盛りの字が重ならない', function (ctx) {
    var saved = ui.showRun.saved();
    var look = function () {
      var b = plotBox(ctx);
      var rg = ui.showRun.chartRange();
      var sh = ui.showRun.shown();
      var all = [view().target];
      sh.curve.forEach(function (c) { all.push(c.us, c.r1, c.r2, c.r3); });
      if (Math.min.apply(null, all) < rg.lo || Math.max.apply(null, all) > rg.hi) return '線が ' + rg.lo + '〜' + rg.hi + '% に入らない';
      var pts = Array.prototype.map.call(ctx.root.querySelectorAll('.sh-plot polyline'), function (p) { return p.getAttribute('points').split(' '); }).reduce(function (a, x) { return a.concat(x); }, []);
      if (pts.some(function (p) { var y = Number(p.split(',')[1]); return y < 0 || y > 600; })) return '線が枠の外';
      var labs = Array.prototype.map.call(ctx.root.querySelectorAll('.sh-ylab'), function (n) { return n.getBoundingClientRect(); });
      if (labs.length < 2) return '目盛りが ' + labs.length + '本';
      for (var i = 0; i < labs.length; i++) {
        if (labs[i].top < b.top - 7 || labs[i].bottom > b.bottom + 7) return '目盛りの字が枠の外';
        if (i && labs[i].bottom > labs[i - 1].top + 0.5) return '目盛りの字が重なる';
      }
      return null;
    };
    var bad = look();
    if (bad) return bad;
    var usual = ui.showRun.chartRange();
    try {
      bad = ui.withView(function (v) {
        var max = Dopa.config.show.clamp[1];
        if (!v.show.curve.length) v.show.curve = [{ minute: Dopa.config.show.start, us: 30, r1: 20, r2: 15, r3: 15 }];
        v.show.curve.forEach(function (c, i) { if (i % 2) c.us = max; });
        v.show.curve[v.show.curve.length - 1].us = max;
      }, function () {
        ui.showRun.draw(null);
        return look();
      });
    } finally {
      ui.showRun.draw(saved);
    }
    return bad ? '上限の年：' + bad : { ok: true, detail: usual.lo + '〜' + usual.hi + '%' };
  }, { screen: 'show' });

  // T-726：番組全体への上乗せ（空気に合う・去年と同じ・司会の当たり外れ）が、放送の前の札と番組の顔ぶれに、view の文のとおり出る。
  // 当たり外れのある司会の年は、放送の前の札の名前の場所に大きく出る。いちばん多い組み合わせも、札からはみ出さずに入る
  ui.registerSelfTest('show：番組全体への上乗せの札が view.show.extraItems と同じで、放送の前の札に大きく出る（司会の当たり・外れも）', function (ctx) {
    var saved = ui.showRun.saved();
    var tx = Dopa.config.show.texts.extras;
    var P = Dopa.config.plan;
    var fill = Dopa.calendar.fill;
    var look = function () {
      var sh = ui.showRun.shown();
      var list = ui.showEffects(sh.extraItems);
      var lis = Array.prototype.map.call(ctx.root.querySelectorAll('.sh-extras [data-effect-kind]'), function (n) { return n.getAttribute('aria-label'); });
      if (lis.join('|') !== list.map(function (x) { return x.text; }).join('|')) return '番組の顔ぶれの上乗せが「' + lis.join('|') + '」';
      var card = ctx.root.querySelector('.sh-now');
      if (!card.classList.contains('is-open')) return null;
      var got = Array.prototype.map.call(card.querySelectorAll('[data-effect-kind]'), function (n) { return n.getAttribute('data-effect-kind') + n.querySelector('strong').textContent; }).sort().join('|');
      if (got !== list.map(function (x) { return x.kind + x.value; }).sort().join('|')) return '放送の前の札が「' + got + '」';
      var q = card.getBoundingClientRect();
      var bad = Array.prototype.filter.call(card.querySelectorAll('.sh-now-body > *, .fx-chip'), function (n) { var r = n.getBoundingClientRect(); return r.right > q.right + 1 || r.bottom > q.bottom + 1 || n.scrollWidth > n.clientWidth + 1; })[0];
      return bad ? '「' + bad.textContent + '」が札からはみ出す' : null;
    };
    var bad = look();
    if (bad) return bad;
    var roll = P.hosts.reduce(function (a, h) { return a || h.rules.filter(function (r) { return r.kind === 'roll'; })[0]; }, null);
    var who = P.hosts.filter(function (h) { return h.rules.indexOf(roll) >= 0; })[0].short;
    var rest = ui.fullExtraItems();
    try {
      [
        { kind: 'roll', text: fill(tx.roll, { host: who, value: roll.hit }), value: roll.hit },
        { kind: 'roll', text: fill(tx.rollMiss, { host: who, value: -roll.miss }), value: roll.miss },
      ].forEach(function (first) {
        bad = bad || ui.withView(function (v) {
          v.show.index = 0;
          v.show.done = false;
          v.show.curve = [];
          v.show.extraItems = rest.concat(first);
        }, function () {
          ui.showRun.draw(null);
          var main = ctx.root.querySelector('.sh-open-roll');
          if (!main || main.querySelector('strong').textContent !== ui.signed(first.value)) return first.text + ' が大きく出ない';
          var list = ctx.root.querySelector('.sh-list').getBoundingClientRect();
          return look() || (list.height < 40 ? '出来の一覧が ' + Math.round(list.height) + 'px' : null);
        });
      });
    } finally {
      ui.showRun.draw(saved);
    }
    return bad || { ok: true, detail: ui.showEffects(ui.showRun.shown().extraItems).map(function (x) { return x.label + ' ' + x.value; }).join('・') || '上乗せなし' };
  }, { screen: 'show' });

  // D-125 (2)：入りきらない札は「ほか○件」と数を出す。数は隠れた札の数と同じで、隠れた札がなければ出さない。段の上限も超えない
  function moreProblem(box, rows) {
    if (!box) return null;
    var seen = Array.prototype.filter.call(box.children, function (n) { return n.getClientRects().length > 0; });
    var hidden = box.querySelectorAll(':scope > :not([data-more])').length - seen.filter(function (n) { return !n.hasAttribute('data-more'); }).length;
    var more = box.querySelector('[data-more]');
    var said = more ? Number((/^ほか([0-9]+)件$/.exec(more.textContent) || [])[1]) : 0;
    if (said !== hidden || (more && !hidden)) return '隠れた札は ' + hidden + '、「' + (more ? more.textContent : '（なし）') + '」';
    if (more && (seen[seen.length - 1] !== more || seen.length < 2)) return '「ほか○件」が最後にないか、それだけになっている';
    var tops = seen.map(function (n) { return n.offsetTop; }).filter(function (t, i, a) { return a.indexOf(t) === i; });
    if (tops.length > rows) return tops.length + '段（上限 ' + rows + '）';
    if (more && tops.length < rows) return '「ほか○件」があるのに ' + tops.length + '段しか使っていない（' + rows + '段まで使える）';
    var q = box.getBoundingClientRect();
    return seen.some(function (n) { return n.getBoundingClientRect().right > q.right + 1; }) ? '札が右へはみ出す' : null;
  }
  ui.showMoreProblem = function (root) {
    var low = ui.viewBox().height < 700;
    var a = moreProblem(root.querySelector('.sh-extras'), low ? 1 : 2);
    var b = moreProblem(root.querySelector('.sh-open-fx'), low ? 2 : 4);
    return a ? '番組の札：' + a : b ? '放送の前の札：' + b : null;
  };
  ui.registerSelfTest('show：入りきらない上乗せの札は、隠れた数と同じ「ほか○件」が出る（いまの年と、0〜9個の札）', function (ctx) {
    var bad = ui.showMoreProblem(ctx.root);
    if (bad) return 'いまの年：' + bad;
    var saved = ui.showRun.saved();
    var full = ui.fullExtraItems().filter(function (x) { return x.value; });
    var said = [];
    try {
      for (var n = 0; n <= full.length && !bad; n++) {
        ui.withView(function (v) {
          v.show.index = 0;
          v.show.done = false;
          v.show.curve = [];
          v.show.extraItems = full.slice(0, n);
        }, function () {
          ui.showRun.draw(null);
          bad = ui.showMoreProblem(ctx.root);
          said.push(['.sh-open-fx', '.sh-extras'].map(function (q) { var m = ctx.root.querySelector(q + ' [data-more]'); return m ? m.getAttribute('data-more') : '0'; }).join('/'));
        });
        if (bad) bad = '札 ' + n + '：' + bad;
      }
    } finally {
      ui.showRun.draw(saved);
    }
    return bad || (said[said.length - 1] === '0/0' ? 'いちばん多い年でも何も隠れない（確かめになっていない）' : { ok: true, detail: '隠れた数（放送の前/番組）：' + said.join(' ') });
  }, { screen: 'show' });

  ui.registerSelfTest('show：札の出来の字が view.show.slots[].gradeLabel（回っている途中はリール）', function (ctx) {
    var sh = view().show;
    var st = ui.showRun.state().stage;
    var card = ctx.root.querySelector('.sh-now');
    var reel = card.querySelector('.reel');
    if (st && (st.mode === 'spin' || st.mode === 'frozen')) {
      if (!reel || reel.getAttribute('data-reel') !== 'spinning') return '回っている途中なのにリールがない';
      if (Number(card.getAttribute('data-singing')) !== st.index) return 'リールの札が ' + card.getAttribute('data-singing') + ' の組（' + st.index + '）';
      if (sh.slots[st.index].grade !== st.grade) return '止まる出来が view と違う';
      return { ok: true, detail: (st.index + 1) + '組目が回っている途中（止まる字 ' + sh.slots[st.index].gradeLabel + '）' };
    }
    if (reel) return '止まっているのにリールがある';
    if (card.classList.contains('is-done') || card.classList.contains('is-open')) return { ok: true, detail: card.classList.contains('is-done') ? '全員のあと' : '始まる前' };
    var i = Number(card.getAttribute('data-singing'));
    var g = card.querySelector('.sh-grade');
    var slot = sh.slots[i];
    if (!g || !slot || g.textContent !== slot.gradeLabel || g.getAttribute('data-grade') !== slot.grade) return '出来の字が「' + (g && g.textContent) + '」（' + (slot && slot.gradeLabel) + '）';
    var legend = card.classList.contains('grade-legend');
    if (legend !== (slot.grade === Dopa.config.producer.legendGrade)) return '伝説の名演の飾りが ' + legend;
    return { ok: true, detail: (i + 1) + '組目 ' + slot.gradeLabel };
  }, { screen: 'show' });

  // T-503（H-052 (4)）：勝ち組の発表は view.show.winner・winnerLabel で描く（イベントを覚えない）。showEnded のイベントが手元にあれば、
  // それとも同じ。見本 show:done（イベントなしの描き直しでも出る）で効く
  ui.registerSelfTest('show：全員のあとの勝ち組の発表が view.show.winner・winnerLabel（showEnded があればそれとも同じ）', function (ctx) {
    var sh = view().show;
    var st = ui.showRun.state().stage;
    var card = ctx.root.querySelector('.sh-now.is-done');
    if (!sh.done || (st && (st.mode === 'spin' || st.mode === 'frozen'))) return !card || 'まだ発表の前なのに発表が出ている';
    if (!card) return '全員のあとなのに発表がない';
    if (!sh.winner || !sh.winnerLabel) return '全員のあとなのに view.show.winner・winnerLabel がない（' + sh.winner + '）';
    var w = card.getAttribute('data-winner');
    var name = card.querySelector('.sh-winner');
    if (w !== sh.winner) return '勝ち組が ' + w + '（view.show.winner ' + sh.winner + '）';
    if (!name || name.textContent !== sh.winnerLabel) return '発表の字が「' + (name && name.textContent) + '」（winnerLabel「' + sh.winnerLabel + '」）';
    var ev = null;
    (ui.app.events || []).forEach(function (e) { if (e.type === 'showEnded') ev = e; });
    if (ev && ev.winner !== sh.winner) return 'showEnded.winner（' + ev.winner + '）と view.show.winner（' + sh.winner + '）が違う';
    return { ok: true, detail: sh.winnerLabel + (ev ? '（showEnded と同じ）' : '（イベントなし）') };
  }, { screen: 'show' });

  // T-615（企画書15.7・16.5）：本番の1組の曲の中身（音は鳴らさない）
  ui.registerSelfTest('show：1組の曲は、早送りでも前半とサビの両方が入って待ちの秒数に収まり、派手な出番ほど音が多い。サビの前は出来で変わらない', function () {
    var t = Dopa.config.timing;
    var stages = [{ grade: 'good' }, { grade: 'great' }, { grade: 'great', tori: true }, { grade: Dopa.config.producer.legendGrade, ootori: true }];
    var bad = [];
    var latest = 0;
    view().singers.forEach(function (x) {
      [1, t.fastForward].forEach(function (speed) {
        var seconds = t.perform / speed;
        var before = null;
        var lead = null;
        stages.forEach(function (stage, lift) {
          var a = ui.music.arrange(x.genre, x.tune, { id: x.id, seconds: seconds, drop: t.gradeSpin / speed, stage: stage });
          var name = x.id + '（×' + speed + '・段' + lift + '）';
          var all = a.notes.concat(a.backing, a.drums, a.extras);
          var head = JSON.stringify([a.notes, a.backing, a.drums].map(function (list) { return list.filter(function (n) { return n.t < a.chorusAt; }); }));
          var tune = a.notes.filter(function (n) { return n.t >= a.chorusAt; }).length;
          if (a.lift !== lift) bad.push(name + ' の段が ' + a.lift);
          if (!tune || tune === a.notes.length || a.chorusAt > seconds / 2) bad.push(name + ' の前半かサビがない（サビ ' + a.chorusAt + '秒から）');
          if (all.some(function (n) { return n.t < 0 || n.t + (n.d || 0) > seconds + 0.001; })) bad.push(name + ' の音が ' + seconds + '秒に収まらない');
          if (lead !== null && head !== lead) bad.push(name + ' のサビの前が出来で変わる');
          if (before !== null && a.extras.length <= before) bad.push(name + ' で足す音が増えない');
          lead = head;
          before = a.extras.length;
          latest = Math.max(latest, a.chorusAt / seconds);
        });
      });
    });
    return bad.length ? bad.slice(0, 5).join('、') : { ok: true, detail: view().singers.length + '組、サビは遅くとも ' + Math.round(latest * 100) + '% のところから' };
  }, { screen: 'show' });

  ui.registerSelfTest('show：見本と ?screen= では音を求めず振動させない（AudioContext を作らず、曲も鳴らない）', function () {
    if (!ui.still) return { ok: true, detail: '遊んでいるとき（見ない）' };
    var played = ui.sound.log.filter(function (x) { return x.played; }).length;
    var buzzed = ui.vibe.log.filter(function (x) { return x.done; }).length;
    if (played || buzzed) return '音 ' + played + '・振動 ' + buzzed;
    if (ui.sound.created()) return 'AudioContext を作った';
    if (ui.music.playing()) return '曲が鳴っている';
    return ui.motion.log.filter(function (x) { return x.name === 'reel:grade'; }).length === 0 || '見本で出来のリールを回した';
  }, { screen: 'show' });

  ui.registerSelfTest('show：見本と ?screen= では自動の進みが止まっている', function () {
    if (!ui.still) return { ok: true, detail: '遊んでいるとき（見ない）' };
    var s = ui.showRun.state();
    return (s.paused && !s.ticking) || 'タイマーが動いている';
  }, { screen: 'show' });
})();
