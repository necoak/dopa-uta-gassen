// 画面 offer・announce の自己テスト（T-207。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }

  // 要素が表示領域に入っていて、.scroll の箱の中なら箱の見えている範囲にも入っているか（箱で隠れた行は見えていない）
  function shown(node) {
    var r = node.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    if (r.top < -1 || r.bottom > window.innerHeight + 1) return false;
    var box = node.parentElement && node.parentElement.closest('.scroll');
    if (box) {
      var b = box.getBoundingClientRect();
      if (r.bottom <= b.top + 1 || r.top >= b.bottom - 1) return false;
    }
    return true;
  }

  // いちばん下の行のボタン（押せないもの＝disabled も入れる。.scroll の箱で隠れた行は入れない）
  function lowestRow(root) {
    var list = [];
    var low = null;
    var nodes = root.querySelectorAll('button');
    for (var i = 0; i < nodes.length; i++) {
      if (!shown(nodes[i])) continue;
      var bottom = nodes[i].getBoundingClientRect().bottom;
      list.push({ node: nodes[i], bottom: bottom });
      if (low === null || bottom > low) low = bottom;
    }
    return list.filter(function (x) { return x.bottom >= low - 1; }).map(function (x) { return x.node; });
  }

  function inViewport(root, sel) {
    var n = root.querySelector(sel);
    if (!n) return sel + ' がない';
    var r = n.getBoundingClientRect();
    if (r.top < -1 || r.bottom > window.innerHeight + 1) return sel + ' が表示領域の外（' + Math.round(r.top) + '〜' + Math.round(r.bottom) + '）';
    return null;
  }

  ['offer', 'announce'].forEach(function (name) {
    ui.registerSelfTest(name + '：主ボタンがいちばん下にある', function (ctx) {
      var low = lowestRow(ctx.root);
      if (!low.length) return 'ボタンがない';
      var p = low.filter(function (b) { return b.hasAttribute('data-primary'); });
      return (p.length === 1 && low.length === 1) || 'いちばん下の行が主ボタンだけではない（' + low.length + '個、主ボタン ' + p.length + '個）';
    }, { screen: name });
  });

  // ---- offer ----
  function sheetOpen(root) {
    var s = root.querySelector('.screen.offer');
    return s && s.getAttribute('data-mode') === 'sheet' ? s.getAttribute('data-singer') : null;
  }

  ui.registerSelfTest('offer：そろった数の文字が view.offer.count を含み、返事が offer.last と合う', function (ctx) {
    var o = view().offer;
    if (sheetOpen(ctx.root)) return { ok: true, detail: '詳細を開いている（一覧の項目は見ない）' };
    var n = ctx.root.querySelector('.of-count-num');
    if (!n) return 'そろった数が出ていない';
    if (n.textContent.indexOf(String(o.count)) !== 0 || n.textContent.indexOf(String(o.need)) < 0) return '「' + n.textContent + '」（count ' + o.count + '、need ' + o.need + '）';
    var last = ctx.root.querySelector('.of-last');
    if (o.last) {
      if (!last || last.getAttribute('data-answer') !== o.last.answer) return '返事の印が offer.last と違う';
      if (last.querySelector('.of-last-ans').textContent !== o.last.answerLabel) return '返事の文字が answerLabel と違う';
    } else if (!last || last.hasAttribute('data-answer')) return '返事がないのに返事が出ている';
    return { ok: true, detail: n.textContent + (o.last ? '、返事 ' + o.last.answerLabel : '') };
  }, { screen: 'offer' });

  ui.registerSelfTest('offer：一覧の行の数・並び・状態が view.offer.rows と同じで、頼める歌手だけ押せる', function (ctx) {
    var o = view().offer;
    if (sheetOpen(ctx.root)) return { ok: true, detail: '詳細を開いている（一覧の項目は見ない）' };
    var rows = ctx.root.querySelectorAll('.of-list [data-singer]');
    if (rows.length !== o.rows.length) return '行が ' + rows.length + '（view.offer.rows は ' + o.rows.length + '）';
    for (var i = 0; i < rows.length; i++) {
      var want = o.rows[i];
      if (rows[i].getAttribute('data-singer') !== want.singerId) return i + '行目が ' + rows[i].getAttribute('data-singer') + '（view は ' + want.singerId + '）';
      if (rows[i].getAttribute('data-state') !== want.state) return want.singerId + ' の状態が ' + rows[i].getAttribute('data-state') + '（view は ' + want.state + '）';
      var chip = rows[i].querySelector('[data-state]');
      if ((want.state === 'free') !== !chip) return want.singerId + ' の状態の印';
      var canOffer = !!ui.findActionWith('offer', { singerId: want.singerId, fee: 'standard' });
      if ((rows[i].tagName === 'BUTTON') !== canOffer) return want.singerId + ' の押せる／押せないが actions() と違う';
      if (canOffer && rows[i].querySelector('.of-p-num').textContent !== want.refusal.standard.pLabel) return want.singerId + ' の断られる確率が pLabel と違う';
    }
    return { ok: true, detail: rows.length + '行' };
  }, { screen: 'offer' });

  ui.registerSelfTest('offer：おまかせと決めて先へが actions() と view（canProceed・blockers）に合う', function (ctx) {
    var o = view().offer;
    if (sheetOpen(ctx.root)) return { ok: true, detail: '詳細を開いている（一覧の項目は見ない）' };
    var auto = ctx.root.querySelector('[data-auto]');
    if (!!auto !== !!ui.findAction('autoOffer')) return 'おまかせのボタンが actions() と違う';
    var b = ctx.root.querySelector('[data-primary]');
    if (!b || b.textContent !== '決めて先へ') return '主ボタンが「決めて先へ」でない';
    if (b.disabled === o.canProceed) return '決めて先への押せる／押せないが canProceed と違う';
    var bl = ctx.root.querySelector('.blockers');
    if (!o.canProceed && (!bl || bl.textContent !== o.blockers.join('・'))) return '押せない理由が blockers と違う';
    if (o.canProceed && bl) return 'そろったのに押せない理由が出ている';
    return { ok: true, detail: (o.canProceed ? '押せる' : '押せない：' + bl.textContent) + (auto ? '、おまかせあり' : '') };
  }, { screen: 'offer' });

  ui.registerSelfTest('offer：詳細の提示・断られる確率・理由・承諾したときの残りが refusal と同じ', function (ctx) {
    var id = sheetOpen(ctx.root);
    if (!id) return { ok: true, detail: '詳細は開いていない' };
    var o = view().offer;
    var row = findBy(o.rows, 'singerId', id);
    if (!row) return id + ' の行が view にない';
    var btns = ctx.root.querySelectorAll('[data-fee].of-feebtn');
    if (btns.length !== o.fees.length) return '提示のボタンが ' + btns.length + '（view は ' + o.fees.length + '）';
    var fee = null;
    for (var i = 0; i < btns.length; i++) {
      var f = o.fees[i];
      var r = row.refusal[f.key];
      if (btns[i].getAttribute('data-fee') !== f.key) return i + '番目の提示が ' + btns[i].getAttribute('data-fee');
      if (btns[i].querySelector('.of-feebtn-amount').textContent !== ui.fmt.money(r.amount)) return f.key + ' の額が違う';
      if (btns[i].querySelector('.of-feebtn-p').textContent.indexOf(r.pLabel) < 0) return f.key + ' の確率が pLabel と違う';
      if (btns[i].getAttribute('aria-pressed') === 'true') fee = f.key;
    }
    if (!fee) return '選んでいる提示がない';
    var rf = row.refusal[fee];
    var p = ctx.root.querySelector('.of-why-p');
    if (!p || p.textContent !== rf.pLabel) return '断られる確率の文字が ' + (p && p.textContent) + '（pLabel は ' + rf.pLabel + '）';
    var reasons = ctx.root.querySelectorAll('.of-reason');
    if (reasons.length !== rf.reasons.length) return '理由が ' + reasons.length + '行（view は ' + rf.reasons.length + '）';
    for (var j = 0; j < reasons.length; j++) {
      if (reasons[j].querySelector('.of-reason-text').textContent !== rf.reasons[j].text) return j + '番目の理由の文が違う';
    }
    var after = ctx.root.querySelector('.of-after-num');
    if (!after || after.textContent !== ui.fmt.money(rf.leftAfter)) return '承諾したときの残りが leftAfter と違う';
    if (!!ctx.root.querySelector('[data-over]') !== !!rf.over) return '予算を超える注意が over と違う';
    var b = ctx.root.querySelector('[data-primary]');
    var go = ui.findActionWith('offer', { singerId: id, fee: fee });
    if (!b || b.disabled || !go || b.getAttribute('data-fee') !== fee) return '主ボタンが、選んでいる提示の打診になっていない';
    return { ok: true, detail: id + '・' + fee + '・' + rf.pLabel + '・理由 ' + reasons.length + '行' + (rf.over ? '・超える' : '') };
  }, { screen: 'offer' });

  // 高さ560でも、主ボタンとそろった数（詳細では断られる確率と承諾したときの残り）が見え、一覧の箱に行が2つ以上見える
  ui.registerSelfTest('offer：主ボタンと大事な数が表示領域に見え、一覧の箱に行が見える', function (ctx) {
    var sheet = sheetOpen(ctx.root);
    var need = sheet ? ['[data-primary]', '.of-why-p', '.of-after', '.of-fees'] : ['[data-primary]', '.of-count'];
    for (var i = 0; i < need.length; i++) {
      var bad = inViewport(ctx.root, need[i]);
      if (bad) return bad;
    }
    if (sheet) {
      var rs = ctx.root.querySelectorAll('.of-reason');
      for (var k = 0; k < rs.length; k++) if (!shown(rs[k])) return k + '番目の理由が見えていない';
      return { ok: true, detail: '詳細（理由 ' + rs.length + '行が見える）' };
    }
    var list = ctx.root.querySelector('.of-list');
    var row = ctx.root.querySelector('.of-list .of-row');
    if (!list || !row) return '一覧がない';
    var h = list.getBoundingClientRect().height;
    var rh = row.getBoundingClientRect().height;
    return h >= rh * 2 ? { ok: true, detail: '箱 ' + Math.round(h) + 'px（1行 ' + Math.round(rh) + 'px）' } : '一覧の箱が低い（' + Math.round(h) + 'px、1行 ' + Math.round(rh) + 'px）';
  }, { screen: 'offer' });

  // ---- announce ----
  ui.registerSelfTest('announce：各組の行の数と並びが view.announce.teams と同じ', function (ctx) {
    var t = view().announce.teams;
    var out = [];
    var keys = ['shu', 'gin'];
    for (var k = 0; k < keys.length; k++) {
      var rows = ctx.root.querySelectorAll('.an-team[data-team="' + keys[k] + '"] [data-singer]');
      if (rows.length !== t[keys[k]].length) return keys[k] + ' の行が ' + rows.length + '（view は ' + t[keys[k]].length + '）';
      for (var i = 0; i < rows.length; i++) {
        if (rows[i].getAttribute('data-singer') !== t[keys[k]][i]) return keys[k] + ' の ' + i + '行目が ' + rows[i].getAttribute('data-singer');
      }
      out.push(keys[k] + ' ' + rows.length);
    }
    return { ok: true, detail: out.join('・') };
  }, { screen: 'announce' });

  ui.registerSelfTest('announce：注目度・初出場・見込み・他局の反応が view と合い、決めて先へが押せる', function (ctx) {
    var an = view().announce;
    var text = function (sel) { var n = ctx.root.querySelector(sel); return n ? n.textContent : null; };
    if (text('.an-buzz') !== String(an.buzz)) return '注目度が ' + text('.an-buzz') + '（view は ' + an.buzz + '）';
    if ((text('.an-rookie') || '').indexOf(String(an.rookieCount)) !== 0) return '初出場が ' + text('.an-rookie');
    if (text('.an-outlook') !== an.outlook.label) return '見込みが ' + text('.an-outlook');
    if (text('.an-rival-text') !== an.rivalReaction) return '他局の反応が違う';
    var b = ctx.root.querySelector('[data-primary]');
    if (!b || b.disabled || b.textContent !== '決めて先へ') return '決めて先へが押せない';
    var bad = inViewport(ctx.root, '.an-card') || inViewport(ctx.root, '[data-primary]');
    return bad || { ok: true, detail: '注目度 ' + an.buzz + '・初出場 ' + an.rookieCount + '・' + an.outlook.label };
  }, { screen: 'announce' });
  // T-307（宿題 H-036 の (2)）：組の箱の下に送らないと見えない中身があるときだけ「下に続く」の印が見え、ないときは見えない
  ui.registerSelfTest('announce：「下に続く」の札は、組の箱の下に隠れた行があるときだけ見える', function (ctx) {
    var box = ctx.root.querySelector('.an-teams');
    var mark = ctx.root.querySelector('.an-more');
    var slack = 2; // screen-cast.js の MORE_SLACK_PX と同じ（丸めの誤差を数えない）
    if (!box || !mark) return '組の箱か札がない';
    var hidden = box.scrollHeight - box.clientHeight - box.scrollTop;
    var shown = getComputedStyle(mark).display !== 'none';
    if (shown !== hidden > slack) return '隠れた高さ ' + Math.round(hidden) + 'px なのに札が' + (shown ? '見える' : '見えない');
    if (shown) {
      var m = mark.getBoundingClientRect();
      var b = box.getBoundingClientRect();
      if (m.top < b.bottom - 1 || m.bottom > window.innerHeight) return '札が箱のすぐ下の表示領域にない';
    }
    return { ok: true, detail: '隠れた高さ ' + Math.max(0, Math.round(hidden)) + 'px・札' + (shown ? 'あり' : 'なし') };
  }, { screen: 'announce' });
})();
