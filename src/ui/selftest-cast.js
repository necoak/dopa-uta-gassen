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

  // いちばん下の行のボタン（押せないもの＝disabled も入れる。.scroll の箱で隠れた行は入れない）。
  // くわしく見るシート（T-604）を開いているあいだは、裏の画面（inert）のボタンは入れない（シートの「閉じる」が主ボタン）
  function lowestRow(root) {
    var list = [];
    var low = null;
    var nodes = root.querySelectorAll('button');
    for (var i = 0; i < nodes.length; i++) {
      if (!shown(nodes[i]) || nodes[i].closest('[inert]')) continue;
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
  // 返事のリールが回っている途中の画面（T-404。見本 offer:spinning）
  function spinOpen(root) {
    var s = root.querySelector('.screen.offer');
    return !!s && s.getAttribute('data-mode') === 'spin';
  }

  ui.registerSelfTest('offer：そろった数の文字が view.offer.count を含み、返事が offer.last と合う', function (ctx) {
    var o = view().offer;
    if (sheetOpen(ctx.root) || spinOpen(ctx.root)) return { ok: true, detail: '詳細か返事のリール（一覧の項目は見ない）' };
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
    var v = view();
    var o = v.offer;
    if (sheetOpen(ctx.root) || spinOpen(ctx.root)) return { ok: true, detail: '詳細か返事のリール（一覧の項目は見ない）' };
    var rows = ctx.root.querySelectorAll('.of-list [data-singer]');
    if (rows.length !== o.rows.length) return '行が ' + rows.length + '（view.offer.rows は ' + o.rows.length + '）';
    for (var i = 0; i < rows.length; i++) {
      var want = o.rows[i];
      if (rows[i].getAttribute('data-singer') !== want.singerId) return i + '行目が ' + rows[i].getAttribute('data-singer') + '（view は ' + want.singerId + '）';
      if (rows[i].getAttribute('data-state') !== want.state) return want.singerId + ' の状態が ' + rows[i].getAttribute('data-state') + '（view は ' + want.state + '）';
      var chip = rows[i].querySelector('[data-state]');
      if (want.state === 'booked') {
        // T-709：声がけ済みの歌手の状態の印は、枠の札（字は config.booking.slots の short）
        var badge = rows[i].querySelector('[data-booked]');
        var bs = v.singers.filter(function (s) { return s.id === want.singerId; })[0];
        var slot = Dopa.config.booking.slots.filter(function (x) { return x.key === bs.booked; })[0];
        if (!slot || !badge || badge.textContent !== slot.short) return want.singerId + ' の枠の札が「' + (badge && badge.textContent) + '」（view は ' + bs.booked + '）';
      } else if ((want.state === 'free') !== !chip) return want.singerId + ' の状態の印';
      var canOffer = !!ui.findActionWith('offer', { singerId: want.singerId, fee: 'standard' });
      if ((rows[i].tagName === 'BUTTON') !== canOffer) return want.singerId + ' の押せる／押せないが actions() と違う';
      if (canOffer && rows[i].querySelector('.of-p-num').textContent !== want.refusal.standard.pLabel) return want.singerId + ' の断られる確率が pLabel と違う';
    }
    return { ok: true, detail: rows.length + '行' };
  }, { screen: 'offer' });

  ui.registerSelfTest('offer：おまかせと決めて先へが actions() と view（canProceed・blockers）に合う', function (ctx) {
    var o = view().offer;
    if (sheetOpen(ctx.root) || spinOpen(ctx.root)) return { ok: true, detail: '詳細か返事のリール（一覧の項目は見ない）' };
    var auto = ctx.root.querySelector('[data-auto]');
    if (!!auto !== !!ui.findAction('autoOffer')) return 'おまかせのボタンが actions() と違う';
    var b = ctx.root.querySelector('[data-primary]');
    if (!b || b.textContent !== '決めて先へ') return '主ボタンが「決めて先へ」でない';
    // くわしく見るシート（T-604）を開いているあいだは、裏の主ボタンを押せなくしている（data-sheet-held）。その前の押せる／押せないで見る
    var disabled = b.disabled && !b.hasAttribute('data-sheet-held');
    if (disabled === o.canProceed) return '決めて先への押せる／押せないが canProceed と違う';
    var bl = ctx.root.querySelector('.blockers');
    if (!o.canProceed && (!bl || bl.textContent !== o.blockers.join('・'))) return '押せない理由が blockers と違う';
    if (o.canProceed && bl) return 'そろったのに押せない理由が出ている';
    return { ok: true, detail: (o.canProceed ? '押せる' : '押せない：' + bl.textContent) + (auto ? '、おまかせあり' : '') };
  }, { screen: 'offer' });

  // T-620（企画書15.3。docs/api.md 11.3 (r3) (a)。D-072 (k2)）：出場者がそろったあと（view の notice.only）は、一覧の画面が知らせだけの画面
  // （目印・「まもなく年の進行へ戻る」の1行）になり、おまかせはなく、主ボタン「決めて先へ」は押せる（押せばすぐ）。そろう前は目印がない
  ui.registerSelfTest('offer：そろったあと（view の notice.only）だけ知らせだけの画面で、そろう前は止める', function (ctx) {
    if (sheetOpen(ctx.root) || spinOpen(ctx.root)) return { ok: true, detail: '詳細か返事のリール（見ない）' };
    var v = view();
    var only = !!(v.notice && v.notice.only);
    var mark = !!ctx.root.querySelector('.screen[data-notice="hold"]');
    if (mark !== only) return '目印 ' + mark + '（notice.only ' + only + '・そろった ' + v.offer.count + '／' + v.offer.need + '）';
    if (!only) return v.offer.canProceed ? 'そろったのに notice.only でない（T-612 の breaks の前はない）' : { ok: true, detail: 'そろう前（' + v.offer.count + '／' + v.offer.need + '）は止める' };
    var hint = ctx.root.querySelector('[data-notice-hint] .nt-text');
    if (!hint || hint.textContent !== ui.notice.text('offer')) return '「' + ui.notice.text('offer') + '」の1行がない';
    if (ctx.root.querySelector('[data-auto]')) return 'そろったあとにおまかせのボタンがある';
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || p.disabled || p.textContent !== '決めて先へ') return '主ボタン「決めて先へ」が押せない';
    return { ok: true, detail: 'そろった（' + v.offer.count + '／' + v.offer.need + '）。知らせだけの画面' };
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
    if (spinOpen(ctx.root)) {
      var need0 = ['[data-primary]', '.of-spin [data-reel]', '.of-spin-reel'];
      for (var n0 = 0; n0 < need0.length; n0++) {
        var bad0 = inViewport(ctx.root, need0[n0]);
        if (bad0) return bad0;
      }
      return { ok: true, detail: '返事のリールが見える' };
    }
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

  // T-404 の完了条件6：返事のリールの data-reel が見本と view に合う。回っている途中の見本（spinning）だけにリールがあり、
  // 打診した歌手・提示がその offered（offer.last）と同じ。主ボタンは「止める」。ほかの見本にはリールも data-fx もない
  ui.registerSelfTest('offer：返事のリールの data-reel が見本と view に合う（回っている途中は打診した歌手と提示が offer.last と同じ）', function (ctx) {
    var o = view().offer;
    var boxes = ctx.root.querySelectorAll('[data-reel]');
    if (ctx.root.querySelector('[data-fx]')) return '見本なのに data-fx が付いている';
    if (!spinOpen(ctx.root)) return boxes.length === 0 || 'リールの途中でないのにリールがある';
    if (boxes.length !== 1) return '返事のリールが ' + boxes.length + '本';
    if (boxes[0].getAttribute('data-reel') !== 'spinning') return 'data-reel が ' + boxes[0].getAttribute('data-reel');
    var labels = Dopa.config.offer.answers.map(function (a) { return a.label; });
    if (labels.indexOf(boxes[0].textContent) < 0) return '回っている途中の字「' + boxes[0].textContent + '」が返事のラベルでない';
    var last = o.last;
    var e = (ui.app.events || []).filter(function (x) { return x.type === 'offered'; }).pop();
    if (!last || !e || e.singerId !== last.singerId || e.answer !== last.answer) return 'offered と offer.last が合わない';
    var screen = ctx.root.querySelector('.screen.offer');
    if (screen.getAttribute('data-singer') !== e.singerId) return '打診した歌手が ' + screen.getAttribute('data-singer') + '（offered は ' + e.singerId + '）';
    var s = findBy(view().singers, 'id', e.singerId);
    var name = ctx.root.querySelector('.of-spin-name');
    if (!name || !s || name.textContent !== s.name) return '打診した歌手の名前が違う';
    var deal = ctx.root.querySelector('.of-spin-deal');
    if (!deal || deal.getAttribute('data-fee') !== e.fee || deal.textContent.indexOf(ui.fmt.money(e.amount)) < 0) return '提示が offered（' + e.fee + '・' + e.amount + '）と違う';
    var b = ctx.root.querySelector('[data-primary]');
    if (!b || b.disabled || b.textContent !== '止める') return '主ボタンが押せる「止める」でない';
    if (ctx.root.querySelector('.of-list')) return '回っている途中に一覧が出ている';
    return { ok: true, detail: boxes[0].textContent + '（' + s.name + '・' + e.fee + '）' };
  }, { screen: 'offer' });

  // T-404 の完了条件3・6：詳細の「試聴」の曲が view の singer.genre・tune。主ボタンでも2回押しでもなく、見本では鳴っていない
  ui.registerSelfTest('offer：詳細の試聴のボタンの曲が view の singer.genre・tune と同じ', function (ctx) {
    var id = sheetOpen(ctx.root);
    var btns = ctx.root.querySelectorAll('[data-listen]');
    if (!id) return btns.length === 0 || '詳細でないのに試聴のボタンがある';
    if (btns.length !== 1) return '試聴のボタンが ' + btns.length + '個';
    var b = btns[0];
    var s = findBy(view().singers, 'id', id);
    if (b.getAttribute('data-genre') !== s.genre || b.getAttribute('data-tune') !== String(s.tune)) return '曲が ' + b.getAttribute('data-genre') + ':' + b.getAttribute('data-tune') + '（view は ' + s.genre + ':' + s.tune + '）';
    if (!ui.music.genres[s.genre]) return 'ui.music にないジャンル ' + s.genre;
    if (s.tune < 1 || s.tune > Dopa.config.sound.tunes) return '曲の番号が 1〜' + Dopa.config.sound.tunes + ' の外: ' + s.tune;
    if (b.hasAttribute('data-primary') || b.hasAttribute('data-confirm')) return '試聴が主ボタンか2回押し';
    if (b.disabled) return '試聴が押せない';
    if (b.getAttribute('aria-pressed') !== 'false' || b.classList.contains('on')) return '見本で再生中になっている';
    var r = b.getBoundingClientRect();
    if (r.height < 44 - 0.5 || r.width < 44 - 0.5) return '試聴のボタンが 44px より小さい（' + Math.round(r.width) + '×' + Math.round(r.height) + '）';
    return { ok: true, detail: s.genre + ':' + s.tune };
  }, { screen: 'offer' });

  // 宿題 H-044 の (1) の offer の分：?name=long のとき、詳細と返事のリールの歌手の名前が「…」で切れていない（announce の組の列は除く）
  ui.registerSelfTest('offer：長い名前（?name=long）でも詳細と返事のリールの歌手の名前が切れていない', function (ctx) {
    var names = ctx.root.querySelectorAll('.of-who-name, .of-spin-name');
    if (!names.length) return { ok: true, detail: '詳細でも返事のリールでもない' };
    var long = !!(ui.params && ui.params.name === 'long');
    var bad = [];
    for (var i = 0; i < names.length; i++) {
      if (names[i].scrollWidth > names[i].clientWidth + 1) bad.push('「' + names[i].textContent + '」（' + names[i].scrollWidth + 'px／' + names[i].clientWidth + 'px）');
    }
    return bad.length ? '名前が切れている: ' + bad.join('、') : { ok: true, detail: (long ? '長い名前 ' : '') + names[0].textContent };
  }, { screen: 'offer' });

  // FX7：見本・自己テストでは音も振動もなく、AudioContext を作らず、リールも曲も止まっている
  ui.registerSelfTest('offer：見本と自己テストでは音も振動もなく、AudioContext を作っていない', function () {
    var played = ui.sound.log.filter(function (e) { return e.played; });
    var done = ui.vibe.log.filter(function (e) { return e.done; });
    var bad = [];
    if (played.length) bad.push('鳴らした音 ' + played.map(function (e) { return e.name; }).join('・'));
    if (done.length) bad.push('振動 ' + done.map(function (e) { return e.name; }).join('・'));
    if (ui.sound.created()) bad.push('AudioContext を作った');
    if (ui.reel.spinning()) bad.push('リールが回っている（タイマーがある）');
    if (ui.music.playing()) bad.push('曲が鳴っている');
    return bad.length ? bad.join('、') : { ok: true, detail: '音の記録 ' + ui.sound.log.length + '件・振動の記録 ' + ui.vibe.log.length + '件' };
  }, { screen: 'offer' });

  ui.registerSelfTest('offer：ui.motion.ms(offerSpin) が config.timing.offerSpin × いまの倍率', function () {
    var t = Dopa.config.timing;
    var want = t.offerSpin * 1000 * (ui.motion.reduced() ? t.reducedMotion : 1) / (ui.pace.fast() ? t.fastForward : 1);
    var got = ui.motion.ms('offerSpin');
    return Math.abs(got - want) < 1e-9 ? { ok: true, detail: got + 'ms' } : got + 'ms（期待 ' + want + 'ms）';
  }, { screen: 'offer' });

  // T-504 の完了条件1（宿題 H-049 (1)）：返事のリールの画面は、返事の箱が主ボタンのすぐ上まで届き、箱の下が空かない
  var SPIN_GAP_MAX = 16; // 返事の箱の下端と主ボタンの行の上端のあいだの許す空き（画面の gap 8px ＋ 余り）
  ui.registerSelfTest('offer：返事のリールの画面は、返事の箱の下が空かない（箱が主ボタンの行のすぐ上まで届く）', function (ctx) {
    var box = ctx.root.querySelector('.of-spin');
    if (!box) return { ok: true, detail: '返事のリールの画面でない' };
    var foot = ctx.root.querySelector('.actions');
    if (!foot) return '主ボタンの行がない';
    var gap = foot.getBoundingClientRect().top - box.getBoundingClientRect().bottom;
    if (gap > SPIN_GAP_MAX) return '返事の箱の下が ' + Math.round(gap) + 'px 空いている（' + SPIN_GAP_MAX + 'px まで）';
    var reel = box.querySelector('.reel');
    var b = box.getBoundingClientRect();
    var r = reel ? reel.getBoundingClientRect() : null;
    if (!r) return 'リールがない';
    // 中身は箱の縦の中ほど（リールの上と下の空きの差が箱の高さの半分より小さい）
    var up = r.top - b.top;
    var down = b.bottom - r.bottom;
    if (Math.abs(up - down) > b.height / 2) return 'リールが箱の端に寄っている（上 ' + Math.round(up) + 'px・下 ' + Math.round(down) + 'px）';
    return { ok: true, detail: '箱の下の空き ' + Math.round(gap) + 'px、箱の高さ ' + Math.round(b.height) + 'px' };
  }, { screen: 'offer' });

  // T-504 の完了条件3（宿題 H-049 (5)）：詳細の理由の括弧の部分（「（昔から不仲のうわさ）」など）が行の途中で割れない。
  // 括弧の始めの字と終わりの字が同じ行にある（括弧の部分が1行より長いときは見ない）
  function charTop(node, index) {
    var range = document.createRange();
    var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    var pos = 0;
    var t;
    while ((t = walker.nextNode())) {
      var len = t.nodeValue.length;
      if (index < pos + len) {
        range.setStart(t, index - pos);
        range.setEnd(t, index - pos + 1);
        var rects = range.getClientRects();
        return rects.length ? rects[0].top : null;
      }
      pos += len;
    }
    return null;
  }
  ui.registerSelfTest('offer：詳細の理由の括弧の部分が行の途中で割れない（「さ）」だけが次の行に残らない）', function (ctx) {
    var items = ctx.root.querySelectorAll('.of-reason-text');
    if (!items.length) return { ok: true, detail: '詳細でない' };
    var seen = 0;
    var bad = [];
    for (var i = 0; i < items.length; i++) {
      var s = items[i].textContent;
      var open = s.indexOf('（');
      if (open <= 0 || s.charAt(s.length - 1) !== '）') continue;
      var a = charTop(items[i], open);
      var z = charTop(items[i], s.length - 1);
      if (a === null || z === null) return '「' + s + '」の字の位置が取れない';
      var lineW = items[i].getBoundingClientRect().width;
      var size = parseFloat(getComputedStyle(items[i]).fontSize) || 13;
      if ((s.length - open) * size > lineW) continue; // 括弧の部分が1行より長い（中で折れてよい）
      seen++;
      if (Math.abs(a - z) > 1) bad.push('「' + s + '」');
    }
    return bad.length ? '括弧の部分が割れている: ' + bad.join('、') : { ok: true, detail: '括弧のある理由 ' + seen + '件' };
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
    // T-605：くわしく見るシートを開いているあいだ（見本 announce:info）は、裏の主ボタンはシートが押せなくしている（data-sheet-held。
    // 閉じると戻ることは selftest-singer.js の (c)・(d) が見る）。それ以外で押せないなら不合格
    var b = Array.prototype.filter.call(ctx.root.querySelectorAll('[data-primary]'), function (x) { return !x.closest('.sg-sheet-wrap'); })[0];
    if (!b || (b.disabled && !b.hasAttribute('data-sheet-held')) || b.textContent !== '決めて先へ') return '決めて先へが押せない';
    var bad = inViewport(ctx.root, '.an-card') || inViewport(ctx.root, '.announce [data-primary]');
    return bad || { ok: true, detail: '注目度 ' + an.buzz + '・初出場 ' + an.rookieCount + '・' + an.outlook.label };
  }, { screen: 'announce' });
  // T-307（宿題 H-036 の (2)）：組の箱の下に送らないと見えない中身があるときだけ「下に続く」の印が見え、ないときは見えない
  ui.registerSelfTest('announce：「下に続く」の札は、組の箱の下に隠れた行があるときだけ見える', function (ctx) {
    var box = ctx.root.querySelector('.an-teams');
    var mark = ctx.root.querySelector('.an-more');
    if (!box || !mark) return '組の箱か札がない';
    // 下限は screen-cast.js の MORE_SLACK_PX（箱の data-more-slack。T-505：字の下の余白だけが隠れているときは出さない＝宿題 H-044 (2)）。
    // 下限が行の字の下の余白（行の下の端から、行の中のいちばん下の字までの高さ）より大きいと、字が隠れても札が出ないので見張る
    var slack = Number(box.getAttribute('data-more-slack'));
    if (!(slack >= 0)) return '箱に data-more-slack がない';
    var rows = box.querySelectorAll('.an-row');
    var pad = Infinity;
    for (var i = 0; i < rows.length; i++) {
      var rb = rows[i].getBoundingClientRect();
      var kids = rows[i].querySelectorAll('*');
      var low = -Infinity;
      for (var k = 0; k < kids.length; k++) {
        var kr = kids[k].getBoundingClientRect();
        if (kr.height > 0 && kids[k].textContent) low = Math.max(low, kr.bottom);
      }
      if (low > -Infinity) pad = Math.min(pad, rb.bottom - low);
    }
    if (pad !== Infinity && slack > pad + 1) return '下限 ' + slack + 'px が行の字の下の余白 ' + Math.round(pad) + 'px より大きい（字が隠れても札が出ない）';
    var hidden = box.scrollHeight - box.clientHeight - box.scrollTop;
    var shown = getComputedStyle(mark).display !== 'none';
    if (shown !== hidden > slack) return '隠れた高さ ' + Math.round(hidden) + 'px なのに札が' + (shown ? '見える' : '見えない');
    if (shown) {
      var m = mark.getBoundingClientRect();
      var b = box.getBoundingClientRect();
      if (m.top < b.bottom - 1 || m.bottom > window.innerHeight) return '札が箱のすぐ下の表示領域にない';
    }
    return { ok: true, detail: '隠れた高さ ' + Math.max(0, Math.round(hidden)) + 'px・下限 ' + slack + 'px（字の下の余白 ' + Math.round(pad) + 'px）・札' + (shown ? 'あり' : 'なし') };
  }, { screen: 'announce' });
  // T-505（宿題 H-058 (3)）：予算を超える提示の注意（.of-over）で、「ケチ進行」が語の途中で行をまたがない（幅320で「ケ／チ進行」に割れた）。
  // 注意の字は前と同じ（つなげると元の文）。注意がない状態では見るものがない
  ui.registerSelfTest('offer：予算を超える提示の注意で「ケチ進行」が行をまたがない', function (ctx) {
    var box = ctx.root.querySelector('.of-over');
    if (!box) return { ok: true, detail: '注意なし' };
    if (box.textContent !== '予算を超える提示。承諾されると、あとでケチ進行になる') return '注意の字が「' + box.textContent + '」';
    var word = box.querySelector('.of-over-word');
    if (!word || word.textContent !== 'ケチ進行') return '「ケチ進行」の区切りがない';
    var range = document.createRange();
    range.selectNodeContents(word);
    var tops = {};
    var rects = range.getClientRects();
    for (var i = 0; i < rects.length; i++) if (rects[i].width > 0) tops[Math.round(rects[i].top)] = true;
    var lines = Object.keys(tops).length;
    return lines === 1 ? { ok: true, detail: '1行（注意の高さ ' + Math.round(box.getBoundingClientRect().height) + 'px）' } : '「ケチ進行」が ' + lines + '行にまたがる';
  }, { screen: 'offer' });
})();
