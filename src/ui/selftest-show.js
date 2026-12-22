// 画面 order・show の自己テスト（T-209。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  // 見えているボタンの下の端（見えていなければ null）。.scroll の箱の中のボタンは、箱の見えている範囲で切った下の端
  function shownBottom(node) {
    var r = node.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    var box = node.parentElement && node.parentElement.closest('.scroll');
    var bottom = r.bottom;
    if (box) {
      var b = box.getBoundingClientRect();
      if (r.bottom <= b.top + 1 || r.top >= b.bottom - 1) return null;
      bottom = Math.min(r.bottom, b.bottom);
    }
    if (r.top < -1 || bottom > window.innerHeight + 1) return null;
    return bottom;
  }

  // いちばん下の行のボタン（押せないもの＝disabled も入れる）
  function lowestRow(root) {
    var list = [];
    var low = null;
    var nodes = root.querySelectorAll('button');
    for (var i = 0; i < nodes.length; i++) {
      var bottom = shownBottom(nodes[i]);
      if (bottom === null) continue;
      list.push({ node: nodes[i], bottom: bottom });
      if (low === null || bottom > low) low = bottom;
    }
    return list.filter(function (x) { return x.bottom >= low - 1; }).map(function (x) { return x.node; });
  }

  function inViewport(node) {
    if (!node) return false;
    var r = node.getBoundingClientRect();
    return r.height > 0 && r.top >= -1 && r.bottom <= window.innerHeight + 1;
  }

  ['order', 'show'].forEach(function (name) {
    ui.registerSelfTest(name + '：主ボタンがいちばん下の行にある', function (ctx) {
      var low = lowestRow(ctx.root);
      if (!low.length) return 'ボタンがない';
      var p = low.filter(function (b) { return b.hasAttribute('data-primary'); });
      if (p.length !== 1) return 'いちばん下の行に主ボタンがない（' + low.length + '個、主ボタン ' + p.length + '個）';
      var others = low.filter(function (b) { return b !== p[0] && !b.classList.contains('sh-fast'); });
      return others.length === 0 || 'いちばん下の行に主ボタンと早送りのほかのボタンがある（' + others.length + '個）';
    }, { screen: name });
  });

  // ---- order ----
  ui.registerSelfTest('order：行の数と並びが view.order.slots と同じ', function (ctx) {
    var slots = view().order.slots;
    var rows = ctx.root.querySelectorAll('.od-list .od-row');
    if (rows.length !== slots.length) return '行が ' + rows.length + '（slots は ' + slots.length + '）';
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute('data-singer') !== slots[i].singerId) return (i + 1) + '行目が ' + rows[i].getAttribute('data-singer') + '（slots は ' + slots[i].singerId + '）';
      var t = rows[i].querySelector('.od-time');
      if (!t || t.textContent !== slots[i].timeLabel) return (i + 1) + '行目の時刻が ' + (t && t.textContent) + '（' + slots[i].timeLabel + '）';
    }
    return { ok: true, detail: rows.length + '行' };
  }, { screen: 'order' });

  ui.registerSelfTest('order：トリ・大トリの印が1つずつで、toriIndex・ootoriIndex の行にある', function (ctx) {
    var o = view().order;
    var tori = ctx.root.querySelectorAll('[data-tori="tori"]');
    var ootori = ctx.root.querySelectorAll('[data-tori="ootori"]');
    if (tori.length !== 1 || ootori.length !== 1) return 'トリ ' + tori.length + '個・大トリ ' + ootori.length + '個';
    var ti = Number(tori[0].closest('.od-row').getAttribute('data-index'));
    var oi = Number(ootori[0].closest('.od-row').getAttribute('data-index'));
    return (ti === o.toriIndex && oi === o.ootoriIndex) || 'トリ ' + ti + '・大トリ ' + oi + '（view は ' + o.toriIndex + '・' + o.ootoriIndex + '）';
  }, { screen: 'order' });

  ui.registerSelfTest('order：見込みと急な話の時刻が view と合う', function (ctx) {
    var o = view().order;
    var out = ctx.root.querySelector('.od-outlook');
    if (!out || out.textContent !== o.outlook.label) return '見込みが「' + (out && out.textContent) + '」（' + o.outlook.label + '）';
    var g = ctx.root.querySelector('.od-guest');
    if (o.guestAt === null) return !g || 'guestAt が null なのに急な話が出ている';
    if (!g) return '急な話の時刻が出ていない（' + o.guestAt.timeLabel + '）';
    return g.textContent.indexOf(o.guestAt.timeLabel) >= 0 || '急な話が「' + g.textContent + '」（' + o.guestAt.timeLabel + '）';
  }, { screen: 'order' });

  ui.registerSelfTest('order：入れ替えのボタンが押せるのは actions() に swap があるときだけ', function (ctx) {
    var acts = Dopa.engine.actions(ui.app.state).filter(function (a) { return a.type === 'swap'; });
    var btns = ctx.root.querySelectorAll('.od-move');
    var bad = [];
    var on = 0;
    for (var i = 0; i < btns.length; i++) {
      var ab = btns[i].getAttribute('data-swap').split(':').map(Number);
      var has = acts.some(function (a) { return a.a === ab[0] && a.b === ab[1]; });
      if (has === btns[i].disabled) bad.push(ab.join(':'));
      if (!btns[i].disabled) on++;
    }
    if (!ui.findAction('proceed')) bad.push('proceed がない');
    return bad.length ? '食い違い: ' + bad.join(', ') : { ok: true, detail: '押せる ' + on + '個' };
  }, { screen: 'order' });

  // ---- show ----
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

  ui.registerSelfTest('show：視聴率と組の得点が view と同じ', function (ctx) {
    var sh = shown();
    var r = ctx.root.querySelector('.sh-rating-num');
    if (!r || r.textContent !== ui.fmt.rating(sh.rating)) return '視聴率が「' + (r && r.textContent) + '」（' + sh.rating + '）';
    var shu = ctx.root.querySelector('.sh-pts-shu');
    var gin = ctx.root.querySelector('.sh-pts-gin');
    if (!shu || !gin || shu.textContent !== String(sh.scores.shu) || gin.textContent !== String(sh.scores.gin)) return '得点が食い違う';
    return { ok: true, detail: ui.fmt.rating(sh.rating) + '、' + sh.scores.shu + '−' + sh.scores.gin };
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
    var want = b.top + (1 - Math.min(v.target, ui.showRun.chartTop()) / ui.showRun.chartTop()) * b.height;
    var got = goals[0].getBoundingClientRect().top;
    return Math.abs(got - want) <= 1.5 || '目標の線が ' + got.toFixed(1) + 'px（' + want.toFixed(1) + 'px のはず）';
  }, { screen: 'show' });

  ui.registerSelfTest('show：急な話の印は view.show.guestAt があるときだけ、その時刻の位置', function (ctx) {
    var g = view().show.guestAt;
    var marks = ctx.root.querySelectorAll('.sh-plot .sh-guest');
    if (!g) return marks.length === 0 || 'guestAt が null なのに印がある';
    if (marks.length !== 1) return '印が ' + marks.length + '個（guestAt ' + g.timeLabel + '）';
    if (Number(marks[0].getAttribute('data-guest')) !== g.time) return '印の時刻が ' + marks[0].getAttribute('data-guest') + '（' + g.time + '）';
    var cfg = Dopa.config.show;
    var b = plotBox(ctx);
    var want = b.left + ((g.time - cfg.start) / (cfg.end - cfg.start)) * b.width;
    var got = marks[0].getBoundingClientRect().left;
    return Math.abs(got - want) <= 1.5 || '印が ' + got.toFixed(1) + 'px（' + want.toFixed(1) + 'px のはず）';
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

  // T-503 の完了条件1：見本 show:guest は、急な話の時刻（view.show.guestAt）があり、自局の線がその時刻を越えたところ。
  // 印は1つで、横の位置が自局の線の guestAt.time の点（SVG の点の x を枠の幅で読む）と同じ
  ui.registerSelfTest('show：見本 guest の急な話の印が1つで、線の guestAt.time の点と同じ横の位置', function (ctx) {
    if (!(ctx.params && ctx.params.preset === 'guest')) return { ok: true, detail: '見本 guest でない（見ない）' };
    var sh = view().show;
    var g = sh.guestAt;
    if (!g) return '見本 guest なのに view.show.guestAt が null';
    if (sh.done) return '見本 guest が全員のあと';
    var at = -1;
    sh.curve.forEach(function (c, i) { if (c.minute === g.time) at = i; });
    if (at < 0 || at === sh.curve.length - 1) return '自局の線が急な話の時刻（' + g.timeLabel + '）を越えていない';
    var marks = ctx.root.querySelectorAll('.sh-plot .sh-guest');
    if (marks.length !== 1) return '印が ' + marks.length + '個';
    var line = ctx.root.querySelector('.sh-svg polyline[data-line="us"]');
    var svg = ctx.root.querySelector('.sh-svg');
    if (!line || !svg) return '自局の線がない';
    var pts = (line.getAttribute('points') || '').split(' ');
    if (pts.length !== sh.curve.length) return '線の点が ' + pts.length + '個（curve ' + sh.curve.length + '）';
    var vb = svg.viewBox && svg.viewBox.baseVal;
    var r = svg.getBoundingClientRect();
    if (!vb || !vb.width) return 'SVG の viewBox が読めない';
    var want = r.left + (Number(pts[at].split(',')[0]) / vb.width) * r.width;
    var got = marks[0].getBoundingClientRect().left;
    return Math.abs(got - want) <= 1.5 ? { ok: true, detail: g.timeLabel + '（' + (at + 1) + '点目）の位置 ' + got.toFixed(1) + 'px' } : '印が ' + got.toFixed(1) + 'px（線の点は ' + want.toFixed(1) + 'px）';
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
