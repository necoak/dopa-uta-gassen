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
  ui.registerSelfTest('show：出来の出た行の数が view.show.index と同じで、行の数が slots と同じ', function (ctx) {
    var sh = view().show;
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
    var sh = view().show;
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
    var sh = view().show;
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

  ui.registerSelfTest('show：いま歌った組（なければ次の組）の行が一覧の箱の中に見える', function (ctx) {
    var row = ctx.root.querySelector('.sh-row.current') || ctx.root.querySelector('.sh-row.next');
    if (!row) return view().show.done || 'いまの組の行がない';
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
    var nextWant = !sh.done && sh.index < sh.slots.length ? (sh.index === sh.ootoriIndex ? '大トリ' : sh.index === sh.toriIndex ? 'トリ' : null) : null;
    if ((nextTag ? nextTag.textContent : null) !== nextWant) bad.push('次の組の印が「' + (nextTag && nextTag.textContent) + '」（' + nextWant + '）');
    return bad.length ? bad.join('、') : { ok: true, detail: 'トリ ' + sh.toriIndex + '・大トリ ' + sh.ootoriIndex + '（' + sh.slots.length + '組）' };
  }, { screen: 'show' });

  ui.registerSelfTest('show：見本と ?screen= では自動の進みが止まっている', function () {
    if (!ui.still) return { ok: true, detail: '遊んでいるとき（見ない）' };
    var s = ui.showRun.state();
    return (s.paused && !s.ticking) || 'タイマーが動いている';
  }, { screen: 'show' });
})();
