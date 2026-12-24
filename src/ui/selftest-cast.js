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

  // T-710 の足し分：一覧の並び。view.offer.rows のうち、まだ頼める（free・held）今年の話題（singer.surged）の歌手だけを、声がけ済みのすぐ後ろに出す。
  // T-712：引退を宣言した歌手（retiring）は、それよりさらに前
  function listOrder(v) {
    var place = function (r) {
      var s = findBy(v.singers, 'id', r.singerId);
      if (r.state === 'booked') return 0;
      if (r.state !== 'free' && r.state !== 'held') return 3;
      return s.retiring ? 1 : s.surged ? 2 : 3;
    };
    return [0, 1, 2, 3].reduce(function (out, n) { return out.concat(v.offer.rows.filter(function (r) { return place(r) === n; })); }, []);
  }

  ui.registerSelfTest('offer：一覧の行の数・状態が view.offer.rows と同じで（並びは頼める引退の歌手・今年の話題の歌手だけ先頭）、頼める歌手だけ押せる', function (ctx) {
    var v = view();
    var o = v.offer;
    if (sheetOpen(ctx.root) || spinOpen(ctx.root)) return { ok: true, detail: '詳細か返事のリール（一覧の項目は見ない）' };
    var rows = ctx.root.querySelectorAll('.of-list [data-singer]');
    if (rows.length !== o.rows.length) return '行が ' + rows.length + '（view.offer.rows は ' + o.rows.length + '）';
    var order = listOrder(v);
    for (var i = 0; i < rows.length; i++) {
      var want = order[i];
      if (rows[i].getAttribute('data-singer') !== want.singerId) return i + '行目が ' + rows[i].getAttribute('data-singer') + '（決めた並びでは ' + want.singerId + '）';
      if (rows[i].getAttribute('data-state') !== want.state) return want.singerId + ' の状態が ' + rows[i].getAttribute('data-state') + '（view は ' + want.state + '）';
      var chip = rows[i].querySelector('[data-state]');
      if (want.state === 'booked') {
        // T-709：声がけ済みの歌手の状態の印は、枠の札（字は config.booking.slots の short）
        var badge = rows[i].querySelector('[data-booked]');
        var bs = v.singers.filter(function (s) { return s.id === want.singerId; })[0];
        var slot = Dopa.config.booking.slots.filter(function (x) { return x.key === bs.booked; })[0];
        if (!slot || !badge || badge.textContent !== slot.short) return want.singerId + ' の枠の札が「' + (badge && badge.textContent) + '」（view は ' + bs.booked + '）';
      } else if ((want.state === 'free') !== !chip) return want.singerId + ' の状態の印';
      // T-710：今年声がけを取り消した歌手は、ふつうのお断りと違う字と理由。去年約束を破られた歌手の理由はエンジンの文のまま
      var decline = Dopa.config.offer.answers.filter(function (a) { return a.key === 'decline'; })[0].label;
      var ws = findBy(v.singers, 'id', want.singerId);
      // T-712：活動自粛と、ほかの場で引退する歌手は「お断り」と言わない
      var other = ws.suspended ? '活動自粛' : ws.retireAway ? '今年で引退' : null;
      if (want.state === 'declined' && other && !want.released && chip.textContent !== other) return want.singerId + ' が「' + chip.textContent + '」（' + other + ' のはず）';
      if (want.state === 'declined' && (chip.hasAttribute('data-released') !== want.released || (chip.textContent === decline) === (want.released || !!other))) return want.singerId + ' の「' + chip.textContent + '」が released（' + want.released + '）と合わない';
      if (want.state !== 'booked') {
        var why = rows[i].querySelector('[data-row-why]');
        var grudge = want.refusal.standard.reasons.some(function (x) { return x.text === Dopa.config.offer.texts.grudge; });
        var ask = want.state === 'free' || want.state === 'held';
        var key = want.released ? 'released' : ws.suspended ? 'suspended' : ws.retireAway ? 'away' : grudge ? 'grudge' : ask && ws.retiring ? 'retiring' : null;
        if ((why ? why.getAttribute('data-row-why') : null) !== key) return want.singerId + ' の理由の印が ' + (why && why.getAttribute('data-row-why')) + '（' + key + ' のはず）';
        if (key && !(why.scrollWidth <= why.clientWidth + 1)) return want.singerId + ' の理由の字が切れている';
        if (key === 'grudge' && why.textContent !== Dopa.config.offer.texts.grudge) return want.singerId + ' の理由が「' + why.textContent + '」';
      }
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

  function stageCosts(x) {
    return ui.fmt.money(x.fee).replace('億円', '') + '＋' + ui.fmt.money(x.cost);
  }
  function seenIn(node) {
    var r = node.getBoundingClientRect();
    var box = node.closest('.scroll').getBoundingClientRect();
    return r.height > 0 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
  }
  // 無理な演出を選んだところ：残り・注意・主ボタンが view と同じで、代金が戻らないこと（D-082 (5)）が、頼む前に送らずに読める。悪ければその文
  function stageProblem(root, id, row) {
    var x = row.farewellStage;
    if (root.querySelector('.of-after-num').textContent !== ui.fmt.money(x.leftAfter)) return '承諾したときの残りが farewellStage.leftAfter と違う';
    if (!!root.querySelector('[data-over]') !== x.over) return '予算を超える注意が over と違う';
    var no = root.querySelector('[data-noback]');
    if (!no || no.innerText.indexOf('演出の代金は戻らない') < 0 || !seenIn(no)) return '演出の代金が戻らないことが見えない';
    var b = root.querySelector('[data-primary]');
    if (b.disabled || b.textContent.replace(/\s/g, '').indexOf(stageCosts(x)) < 0) return '主ボタンが「' + b.textContent + '」';
    return { ok: true, detail: id + '・無理な演出 ' + stageCosts(x) };
  }

  ui.registerSelfTest('offer：詳細の提示・断られる確率・理由・承諾したときの残りが refusal と同じ', function (ctx) {
    var id = sheetOpen(ctx.root);
    if (!id) return { ok: true, detail: '詳細は開いていない' };
    var o = view().offer;
    var row = findBy(o.rows, 'singerId', id);
    if (!row) return id + ' の行が view にない';
    var btns = ctx.root.querySelectorAll('[data-fee].of-feebtn');
    // T-712：引退を宣言した歌手（特別な上乗せの見込みがある）だけ、特別な上乗せと無理な演出が足される
    var fees = o.fees.concat(row.refusal[o.farewellFee.key] ? [o.farewellFee] : []);
    var stage = ctx.root.querySelector('.of-stagebtn');
    if (!!stage !== !!row.farewellStage) return '無理な演出のボタンの有無が違う';
    if (!!row.farewellStage !== !!ui.findActionWith('offerFarewellStage', { singerId: id })) return '無理な演出が actions() と違う';
    if (btns.length !== fees.length + (stage ? 1 : 0)) return '提示のボタンが ' + btns.length + '（view は ' + fees.length + '＋' + (stage ? 1 : 0) + '）';
    if (stage && stage.innerText.replace(/\s/g, '').indexOf(stageCosts(row.farewellStage)) < 0) return '無理な演出の額が「' + stage.innerText + '」（' + stageCosts(row.farewellStage) + '）';
    var push = ctx.root.querySelector('[data-push]');
    if (!!push !== (fees.length > o.fees.length)) return 'しわ寄せの1行の有無が違う';
    if (push && row.displaces && (push.innerText.indexOf(ui.fmt.money(row.displaces.cost)) < 0 || push.innerText.replace(/\s/g, '').indexOf(findBy(view().singers, 'id', row.displaces.singerId).name.replace(/\s/g, '')) < 0)) return 'しわ寄せの1行が「' + push.innerText + '」';
    if (stage && stage.getAttribute('aria-pressed') === 'true') return stageProblem(ctx.root, id, row);
    var fee = null;
    for (var i = 0; i < fees.length; i++) {
      var f = fees[i];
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

  // ---- 声がけの取り消し・今年の話題（T-710） ----
  var SHORT_H = 560; // 打診する歌手が2組以上見える高さの下限（D-078 (3)）
  function listOpen(root) {
    return !!root.querySelector('.offer[data-mode="list"]');
  }
  function narrow() {
    return ui.listTagNarrow();
  }
  // fn を走らせ、state・イベント・確かめの途中・シート・一覧の送り位置を元に戻す
  function restoring(fn) {
    var state = ui.app.state;
    var events = ui.app.events;
    var asked = ui.releaseAsk.id();
    var sheet = ui.singerInfo.openId();
    var scroll = ui.offerScroll();
    try {
      return fn();
    } finally {
      ui.app.state = state;
      ui.app.events = events;
      ui.offerScroll(scroll);
      if (asked) ui.releaseAsk.open(asked);
      else {
        ui.show('offer');
        if (sheet) ui.singerInfo.open(sheet);
      }
    }
  }
  function stateText() {
    return JSON.stringify(ui.app.state);
  }
  // 時刻 at から ms あとに指で押したことにする（時刻を待たない）
  function tapAt(node, at, ms) {
    var e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
    Object.defineProperty(e, 'timeStamp', { value: at + ms });
    node.dispatchEvent(e);
  }
  // 取り消しのボタン（高い画面は升、低い画面は札を押して開くシートの中）
  function releaseBtn(root, id) {
    if (narrow() && !root.querySelector('.sg-sheet-wrap')) root.querySelector('.of-bkc[data-singer="' + id + '"] [data-info]').click();
    return root.querySelector((narrow() ? '.sg-sheet-wrap ' : '.of-list ') + '[data-release="' + id + '"]');
  }
  function shownText(box, sel) {
    var n = box.querySelector(sel);
    return n && n.getBoundingClientRect().width > 0 ? n.textContent : null;
  }
  function releasable(v) {
    return v.offer.rows.filter(function (r) { return !!r.release; });
  }

  ui.registerSelfTest('offer：声がけ済みの行の数が bookings と同じで、取り消しのボタンは取り消せる歌手（rows[].release）だけにあり、2回押し・44px以上・主ボタンでない', function (ctx) {
    if (!listOpen(ctx.root)) return { ok: true, detail: '一覧でない' };
    return restoring(function () {
      ui.show('offer');
      var v = view();
      var n = ctx.root.querySelectorAll('.of-list [data-singer][data-state="booked"]').length;
      if (n !== ui.app.state.bookings.length) return '声がけ済みの行が ' + n + '（bookings は ' + ui.app.state.bookings.length + '）';
      var booked = v.offer.rows.filter(function (r) { return r.state === 'booked'; });
      for (var i = 0; i < booked.length; i++) {
        ui.singerInfo.open(booked[i].singerId);
        var places = [['.sg-sheet-wrap', true], ['.of-list', !narrow()]];
        for (var p = 0; p < places.length; p++) {
          var b = ctx.root.querySelector(places[p][0] + ' [data-release="' + booked[i].singerId + '"]');
          if (!!b !== (places[p][1] && !!booked[i].release)) return booked[i].singerId + ' の取り消しのボタンが ' + places[p][0] + ' に' + (b ? 'ある' : 'ない');
          if (!b) continue;
          var r = b.getBoundingClientRect();
          if (r.width < 43.5 || r.height < 43.5) return '取り消しのボタンが ' + Math.round(r.width) + '×' + Math.round(r.height);
          if (!b.hasAttribute('data-confirm') || b.hasAttribute('data-primary')) return '取り消しのボタンが2回押しでないか、主ボタン';
          if (b.getAttribute('aria-pressed') !== 'false') return '押していないのに確かめの途中';
        }
        ui.singerInfo.close();
      }
      return { ok: true, detail: n + '組（取り消せる ' + releasable(v).length + '組）・' + (narrow() ? '1段の札' : '2列の升') };
    });
  }, { screen: 'offer' });

  ui.registerSelfTest('offer：声がけの取り消しは2回押し（1回目は見込みを出すだけ、すぐの二度押しも取り消さない、2回目で見込みどおりの残り）', function (ctx) {
    if (!listOpen(ctx.root)) return { ok: true, detail: '一覧でない' };
    if (!releasable(view()).length) return { ok: true, detail: '取り消せる歌手がいない' };
    return restoring(function () {
      ui.show('offer');
      var row = releasable(view()).pop();
      var id = row.singerId;
      var count = view().offer.count;
      var before = stateText();
      var b = releaseBtn(ctx.root, id);
      b.click();
      if (stateText() !== before || ui.app.screen !== 'offer') return '1回目で state か画面が変わった';
      if (ui.releaseAsk.id() !== id || b.getAttribute('aria-pressed') !== 'true' || !b.isConnected) return '1回目で確かめにならない';
      var box = b.closest('[data-release-box]');
      var got = [shownText(box, '.rl-penalty'), shownText(box, '.rl-left')];
      if (got[0] !== ui.fmt.money(row.release.penalty) || got[1] !== ui.fmt.money(row.release.leftAfterBreaks)) return '見込みが ' + got.join('・') + '（view は ' + row.release.penalty + '・' + row.release.leftAfterBreaks + '）';
      // 取り返しのつかないこと（D-081 (2)）：高い画面は見出しの1行（要点）、低い画面はシートに全部。見えている字だけを数える（H-071 (3)）
      var warn = (narrow() ? box.querySelector('.rl-note') : ctx.root.querySelector('.of-bk-title')).innerText;
      var miss = ['声がけ料は戻ら', '今年は', '頼め', '来年は声がけ'].concat(narrow() ? ['断られやすい'] : []).filter(function (w) { return warn.indexOf(w) < 0; });
      if (miss.length) return '確かめの字「' + warn + '」に ' + miss.join('・') + ' がない';
      if (!shownText(b, '.rl-on') || shownText(b, '.rl-off')) return 'ボタンの字が「もう一度」に変わらない';
      tapAt(b, ui.releaseAsk.at(), ui.notice.tapGuardMs - 1);
      if (stateText() !== before) return 'すぐの二度押しで取り消した';
      // やめる：高い画面はほかの所を押す、低い画面はシートを閉じる
      (narrow() ? ctx.root.querySelector('[data-close]') : ctx.root.querySelector('.of-status')).click();
      if (ui.releaseAsk.id() || stateText() !== before || ui.app.screen !== 'offer') return 'ほかを押してもやめない';
      b = releaseBtn(ctx.root, id);
      b.click();
      tapAt(b, ui.releaseAsk.at(), ui.notice.tapGuardMs);
      var v = view();
      if (v.budget.left !== row.release.leftAfterBreaks) return '取り消したあとの残りが ' + v.budget.left + '（見込みは ' + row.release.leftAfterBreaks + '）';
      if (v.offer.count !== count - 1 || ctx.root.querySelector('.of-count-num').textContent.indexOf(String(count - 1)) !== 0) return 'そろった数が1つ減らない';
      if (ui.singerInfo.openId() || ui.releaseAsk.id()) return '取り消したあとにシートか確かめが残った';
      var after = ctx.root.querySelector('.of-list [data-singer="' + id + '"]');
      if (!after || !after.querySelector('[data-released]') || after.tagName === 'BUTTON') return '取り消した歌手の行が違う';
      if (after.querySelector('[data-released]').textContent === Dopa.config.offer.answers.filter(function (x) { return x.key === 'decline'; })[0].label || !after.querySelector('[data-row-why="released"]')) return '取り消した歌手の字が、ふつうのお断りと同じ';
      if (ctx.root.querySelector('.ev-desc').textContent.indexOf(ui.fmt.money(row.release.penalty)) < 0) return '払った違約金の1行がない';
      if (!ui.findAction('autoOffer') || !ctx.root.querySelector('[data-auto]')) return '空いた枠を打診で埋められない';
      return { ok: true, detail: id + '：違約金 ' + got[0] + '・残り ' + got[1] };
    });
  }, { screen: 'offer' });

  // H-071 (1)：高い画面で一覧をいちばん下の声がけ済みの升まで送っていても、確かめの見出しが一覧の箱の中に見え、升に重ならない。
  // 出したり消したりで、升の位置はずれない
  ui.registerSelfTest('offer：高い画面で一覧を送っていても、取り消しの確かめの見出しが見える（H-071）', function (ctx) {
    if (!listOpen(ctx.root) || narrow()) return { ok: true, detail: '一覧でないか、低い画面（シートで確かめる）' };
    if (!releasable(view()).length) return { ok: true, detail: '取り消せる歌手がいない' };
    return restoring(function () {
      ui.show('offer');
      var box = ctx.root.querySelector('.of-list');
      var all = box.querySelectorAll('.of-bk [data-release]');
      var b = all[all.length - 1];
      var cell = b.closest('.of-bk');
      box.scrollTop = cell.getBoundingClientRect().top - box.getBoundingClientRect().top - 24; // 升のすぐ上に見出しの分だけ残す
      if (box.scrollTop < 40) return { ok: true, detail: '一覧を送れない（' + box.scrollTop + 'px）' };
      var top0 = b.getBoundingClientRect().top;
      b.click();
      var t = ctx.root.querySelector('.of-bk-title').getBoundingClientRect();
      var r = box.getBoundingClientRect();
      if (t.top < r.top - 1 || t.bottom > r.bottom + 1) return '見出しが箱の外（' + Math.round(t.top) + '、箱は ' + Math.round(r.top) + 'から）';
      if (Math.abs(b.getBoundingClientRect().top - top0) > 1) return '確かめで升が ' + Math.round(b.getBoundingClientRect().top - top0) + 'px ずれた';
      if (t.bottom > cell.getBoundingClientRect().top + 2) return '見出しが押した升に重なる';
      return { ok: true, detail: '一覧を ' + Math.round(box.scrollTop) + 'px 送っても見える' };
    });
  }, { screen: 'offer' });

  ui.registerSelfTest('offer：そろったあとの知らせだけの画面で、取り消しの確かめのあいだは自分で進まず、やめると待ちに戻る', function (ctx) {
    if (!listOpen(ctx.root)) return { ok: true, detail: '一覧でない' };
    return restoring(function () {
      var auto = ui.findAction('autoOffer');
      if (auto) ui.app.state = Dopa.engine.apply(ui.app.state, auto).state;
      var rows = releasable(view());
      if (!rows.length) return { ok: true, detail: '取り消せる歌手がいない' };
      var before = stateText();
      var live = ui.motion.live();
      ui.motion.live(true); // 待ちのタイマーを本物で入れる（この項目は待たないので、鳴る前に止める）
      try {
        ui.show('offer');
        if (!ui.notice.state() || !ui.notice.state().ticking) return 'そろったのに待ちがない';
        releaseBtn(ctx.root, rows[0].singerId).click();
        if (!ui.notice.paused() || ui.notice.state().ticking) return '確かめのあいだも待ちが進んでいる';
        if (ctx.root.querySelector('.nt-text').textContent !== ui.notice.pausedText) return '確かめのあいだの1行が違う';
        ui.notice.fire();
        if (stateText() !== before || ui.app.screen !== 'offer') return '確かめのあいだに時間で進んだ';
        if (narrow()) ctx.root.querySelector('[data-close]').click();
        else tapAt(ctx.root.querySelector('.of-status'), ui.notice.shownAt(), ui.notice.tapGuardMs + 100);
        if (stateText() !== before || ui.app.screen !== 'offer') return 'やめるタップで画面が進んだ';
        if (ui.releaseAsk.id() || ui.notice.paused() || !ui.notice.state().ticking) return 'やめても待ちに戻らない';
        if (ctx.root.querySelector('.nt-text').textContent !== ui.notice.text('offer')) return 'やめたあとの1行が違う';
        tapAt(ctx.root.querySelector('.of-status'), ui.notice.shownAt(), ui.notice.tapGuardMs);
        return ui.app.state.phase !== 'offer' ? { ok: true, detail: '確かめで止まり、やめたあとは地を押すと進む' } : 'やめたあと、地を押しても進まない';
      } finally {
        ui.notice.cancel();
        ui.motion.live(live);
      }
    });
  }, { screen: 'offer' });

  // 去年約束を破られた歌手（見本 offer:grudge）：詳細の理由の行と、一覧の行の3行目に、エンジンの文のまま出る
  ui.registerSelfTest('offer：去年約束を破られた歌手は、詳細の理由と一覧の行に、エンジンの文のまま出る', function (ctx) {
    var id = sheetOpen(ctx.root);
    var text = Dopa.config.offer.texts.grudge;
    var row = id ? findBy(view().offer.rows, 'singerId', id) : null;
    var has = !!row && row.refusal.standard.reasons.some(function (x) { return x.text === text; });
    if (!has) return ctx.params.preset === 'grudge' ? '見本 grudge の歌手に「' + text + '」の理由がない' : { ok: true, detail: '約束を破られた歌手の詳細でない' };
    var lines = Array.prototype.map.call(ctx.root.querySelectorAll('.of-reason-text'), function (n) { return n.textContent; });
    if (lines.indexOf(text) < 0) return '詳細の理由に「' + text + '」がない';
    ctx.root.querySelector('[data-back]').click();
    var item = ctx.root.querySelector('.of-list [data-singer="' + id + '"]');
    var why = item.querySelector('[data-row-why="grudge"]');
    var got = why ? why.textContent : null;
    item.click(); // 詳細に戻る（提示は相場どおり＝見本と同じ）
    if (sheetOpen(ctx.root) !== id) return '詳細に戻れない';
    return got === text ? { ok: true, detail: '「' + text + '」' } : '一覧の行の理由が「' + got + '」';
  }, { screen: 'offer' });

  // 「打診する歌手」の見出しの「今年の話題：○○」が、まだ頼める話題の歌手と合うか（声がけ済みが0組でも出る＝D-081 (4)）。悪ければその文
  function hotHead(root) {
    var v = view();
    var hot = v.offer.rows.filter(function (r) { return r.state === 'free' || r.state === 'held'; })
      .map(function (r) { return findBy(v.singers, 'id', r.singerId); })
      .filter(function (s) { return s.surged; });
    var head = root.querySelector('[data-hot]');
    if (!head) head = root.querySelector('[data-last]');
    if ((head ? head.getAttribute('data-hot') : '0') !== String(hot.length)) return '見出しの今年の話題が ' + (head && head.textContent) + '（頼める話題の歌手は ' + hot.length + '組）';
    // T-712：引退を宣言した歌手がいれば、その名前（話題の歌手もいれば、それぞれの数）
    var last = v.offer.rows.filter(function (r) { return !!r.farewellStage; }).map(function (r) { return findBy(v.singers, 'id', r.singerId); });
    if ((head ? head.getAttribute('data-last') : '0') !== String(last.length)) return '見出しの引退の歌手が ' + (head && head.textContent) + '（頼める引退の歌手は ' + last.length + '組）';
    if (hot.length && last.length) return head.textContent === '引退 ' + last.length + '組・話題 ' + hot.length + '組' ? null : '見出しが「' + head.textContent + '」';
    if (hot.length + last.length === 1 && head.textContent.indexOf(hot.concat(last)[0].name) < 0) return '見出しに名前がない';
    return null;
  }

  ui.registerSelfTest('offer：今年の話題の印が、singer.surged の歌手の行にだけある（頼める歌手にいれば、見出しでも分かる）', function (ctx) {
    if (!listOpen(ctx.root)) return { ok: true, detail: '一覧でない' };
    var v = view();
    var rows = ctx.root.querySelectorAll('.of-list [data-singer]');
    var hot = [];
    for (var i = 0; i < rows.length; i++) {
      var s = findBy(v.singers, 'id', rows[i].getAttribute('data-singer'));
      var m = rows[i].querySelectorAll('[data-surged]');
      if (m.length !== (s.surged ? 1 : 0)) return s.id + ' の話題の印が ' + m.length + '個（surged は ' + s.surged + '）';
      if (s.surged && ['free', 'held'].indexOf(rows[i].getAttribute('data-state')) >= 0) hot.push(s);
    }
    return hotHead(ctx.root) || { ok: true, detail: '頼める話題の歌手 ' + hot.length + '組' };
  }, { screen: 'offer' });

  // T-710 の足し分：約束を破ってでも呼ぶかを迷う相手なので、一覧を送らなくても行が見える所に出す
  ui.registerSelfTest('offer：まだ頼める今年の話題の歌手が打診する歌手の先頭に並び、返事・取り消しのあとも、ほかの行の順と送り位置が変わらない', function (ctx) {
    if (!listOpen(ctx.root)) return { ok: true, detail: '一覧でない' };
    var asks = function () { // 打診する歌手（見出しの下）の行の id
      return Array.prototype.map.call(ctx.root.querySelectorAll('.of-list .of-row'), function (n) { return n.getAttribute('data-singer'); });
    };
    // いまの一覧が決めた並びか：話題（まだ頼める）→ ほか（view のまま）。違えば、その文
    var wrong = function (when) {
      var v = view();
      var hot = [];
      var rest = [];
      var last = [];
      v.offer.rows.forEach(function (r) {
        if (r.state === 'booked') return;
        var s = findBy(v.singers, 'id', r.singerId);
        (['free', 'held'].indexOf(r.state) < 0 ? rest : s.retiring ? last : s.surged ? hot : rest).push(r.singerId);
      });
      return asks().join(',') === last.concat(hot, rest).join(',') ? null : when + '：並びが ' + asks().slice(0, 4).join(',') + '…（頼める話題の歌手は ' + (hot.join(',') || 'なし') + '）';
    };
    return restoring(function () {
      ui.show('offer');
      var bad = wrong('はじめ');
      if (bad) return bad;
      var v = view();
      var hot = v.offer.rows.filter(function (r) { return ['free', 'held'].indexOf(r.state) >= 0 && findBy(v.singers, 'id', r.singerId).surged; });
      if (!hot.length) return { ok: true, detail: '頼める話題の歌手がいない' };
      var row = function () { return ctx.root.querySelector('.of-list .of-row[data-singer="' + hot[0].singerId + '"]'); };
      var box = ctx.root.querySelector('.of-list');
      box.scrollTop = 0;
      var rb = row().getBoundingClientRect();
      if (window.innerHeight >= SHORT_H && (rb.top < box.getBoundingClientRect().top - 1 || rb.bottom > box.getBoundingClientRect().bottom + 1)) return '一覧を送らないと、話題の歌手の行が全部は見えない';
      var out = ['先頭 ' + hot.map(function (r) { return r.singerId; }).join(',')];
      var state = ui.app.state;
      // 打診して返事が出たあと（行を押す → 打診する → 一覧）
      if (row().tagName === 'BUTTON') {
        box.scrollTop = 20;
        row().click();
        ctx.root.querySelector('[data-primary]').click();
        if (!listOpen(ctx.root)) return '打診のあと一覧に戻らない';
        bad = wrong('返事（' + view().offer.last.answer + '）のあと');
        if (bad) return bad;
        if (ctx.root.querySelector('.of-list').scrollTop !== 20) return '返事のあとで送り位置が変わった';
        out.push('返事 ' + view().offer.last.answerLabel);
      }
      // 声がけを取り消したあと
      ui.app.state = state;
      ui.show('offer');
      var rel = releasable(view()).pop();
      if (rel) {
        ctx.root.querySelector('.of-list').scrollTop = 20;
        var b = releaseBtn(ctx.root, rel.singerId);
        b.click();
        tapAt(b, ui.releaseAsk.at(), ui.notice.tapGuardMs);
        bad = wrong('取り消しのあと');
        if (bad) return bad;
        if (ctx.root.querySelector('.of-list').scrollTop !== 20) return '取り消しのあとで送り位置が変わった';
        out.push('取り消し ' + rel.singerId);
      }
      // おまかせのあと
      if (ui.findAction('autoOffer')) {
        ctx.root.querySelector('.of-list').scrollTop = 35;
        ctx.root.querySelector('[data-auto]').click();
        bad = wrong('おまかせのあと');
        if (bad) return bad;
        if (ctx.root.querySelector('.of-list').scrollTop !== 35) return 'おまかせのあとで送り位置が変わった';
        out.push('おまかせ');
      }
      return { ok: true, detail: out.join('・') };
    });
  }, { screen: 'offer' });

  // 一覧の箱で全部見える、声がけ済みの歌手と打診する歌手の行の数（D-078 (3)。断られた・取り消した行も1つと数える＝D-081 (1)）。悪ければその文
  function rowsSeen(root) {
    var list = root.querySelector('.of-list');
    var box = list.getBoundingClientRect();
    var seen = function (sel) {
      return Array.prototype.filter.call(list.querySelectorAll(sel), function (n) {
        var r = n.getBoundingClientRect();
        return r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
      }).length;
    };
    var booked = seen('[data-state="booked"]');
    var n = seen('.of-row');
    var bad = booked !== list.querySelectorAll('[data-state="booked"]').length ? '声がけ済みが ' + booked + '組しか見えない' : n < 2 ? '打診する歌手が ' + n + '組しか見えない' : null;
    return { booked: booked, n: n, bad: bad };
  }

  ui.registerSelfTest('offer：高さ' + SHORT_H + '以上なら、一覧を送らずに、声がけ済みの全員と、打診する歌手の行が2つ以上見える（D-078 (3)）', function (ctx) {
    var list = ctx.root.querySelector('.of-list');
    if (!list || list.scrollTop > 0) return { ok: true, detail: list ? '一覧を送っている' : '一覧でない' };
    if (window.innerHeight < SHORT_H) return { ok: true, detail: '高さ ' + window.innerHeight + ' は約束の外' };
    var got = rowsSeen(ctx.root);
    return got.bad || { ok: true, detail: '声がけ済み ' + got.booked + '組・打診する歌手 ' + got.n + '組' };
  }, { screen: 'offer' });

  // D-081 (1)：返事の札・取り消した1行が次の行に折れると、一覧が低くなって打診する歌手が1組しか見えなくなる（回430 の差し戻し）
  ui.registerSelfTest('offer：返事（承諾・保留・お断り）のあとも、取り消しのあとも、打診する歌手の行が2つ以上見え、返事と違約金の字が切れない（D-081 (1)(4)）', function (ctx) {
    if (!listOpen(ctx.root)) return { ok: true, detail: '一覧でない' };
    return restoring(function () {
      var E = Dopa.engine;
      var start = ui.app.state;
      var out = [];
      var min = Infinity;
      // いまの state を一覧に描いて見る。悪ければその文
      var look = function (when) {
        ui.offerScroll(0);
        ui.show('offer');
        var root = ctx.root;
        var last = root.querySelector('.of-last');
        var count = root.querySelector('.of-count');
        if (last.getBoundingClientRect().top >= count.getBoundingClientRect().bottom) return when + '：返事の札が、そろった数の次の行に折れた';
        var whole = [['返事', root.querySelector('.of-last-ans')], ['取り消した1行', root.querySelector('.of-gone [data-nowrap]')]];
        for (var i = 0; i < whole.length; i++) {
          var n = whole[i][1];
          if (n && (n.scrollWidth > n.clientWidth + 1 && n.clientWidth > 0 || n.getBoundingClientRect().right > window.innerWidth)) return when + '：' + whole[i][0] + 'の字が切れた';
        }
        var head = hotHead(root);
        if (head) return when + '：' + head;
        if (window.innerHeight < SHORT_H) return null;
        var got = rowsSeen(root);
        min = Math.min(min, got.n);
        return got.bad ? when + '：' + got.bad : null;
      };
      // 3つの返事：始めの state から、出せる打診を全部1回ずつ（なければ、もう1回打診した先で）試して、返事ごとに初めて出たもの
      var found = {};
      var tryAll = function (state) {
        E.actions(state).forEach(function (a) {
          if (a.type !== 'offer') return;
          var r = E.apply(state, a);
          var ans = E.view(r.state).offer && E.view(r.state).offer.last.answer;
          if (ans && !found[ans]) found[ans] = r;
        });
      };
      var KEYS = Dopa.config.offer.answers.map(function (a) { return a.key; });
      tryAll(start);
      Object.keys(found).forEach(function (k) { if (KEYS.some(function (x) { return !found[x]; })) tryAll(found[k].state); });
      for (var k = 0; k < KEYS.length; k++) {
        if (!found[KEYS[k]]) continue;
        ui.app.state = found[KEYS[k]].state;
        ui.app.events = found[KEYS[k]].events;
        var bad = look(KEYS[k] + 'のあと');
        if (bad) return bad;
        out.push(KEYS[k]);
      }
      // 取り消し：打診の前からと、おまかせで埋めてから、1組ずつ全部
      var auto = E.actions(start).filter(function (a) { return a.type === 'autoOffer'; })[0];
      var froms = [['', start]].concat(auto ? [['おまかせ→', E.apply(start, auto).state]] : []);
      for (var f = 0; f < froms.length; f++) {
        ui.app.state = froms[f][1];
        ui.app.events = [];
        var n = 0;
        for (var row = releasable(view()).pop(); row; row = releasable(view()).pop()) {
          ui.act(ui.findActionWith('releaseBooking', { singerId: row.singerId }));
          n++;
          bad = look(froms[f][0] + n + '組取り消したあと');
          if (bad) return bad;
          if (!ctx.root.querySelector('.of-gone')) return '取り消した1行がない';
        }
        if (n) out.push(froms[f][0] + '取り消し' + n);
      }
      return { ok: true, detail: out.join('・') + '（見える行は最少 ' + min + '）' };
    });
  }, { screen: 'offer' });

  // H-070 (1)：リールが止まった直後だけの形なので、見本では見えない。打診して、その形で描いて測る（リールは回さない＝音を求めない）
  ui.registerSelfTest('offer：返事のリールが止まった直後、返事の字が箱の縦の真ん中にあり、はみ出さない（H-070 (1)）', function (ctx) {
    if (!listOpen(ctx.root)) return { ok: true, detail: '一覧でない' };
    var ask = ui.findAction('offer', 'fee', 'standard');
    if (!ask) return { ok: true, detail: '頼める歌手がいない' };
    return restoring(function () {
      ui.offerScroll(0);
      ui.act(ask);
      ui.offerReveal(ui.app.events);
      var box = ctx.root.querySelector('.of-last [data-reel="stopped"]');
      if (!box || box.textContent !== view().offer.last.answerLabel) return '止まったリールの箱に返事がない';
      var range = document.createRange();
      range.selectNodeContents(box);
      var t = range.getBoundingClientRect();
      var b = box.getBoundingClientRect();
      var off = (t.top + t.bottom - b.top - b.bottom) / 2;
      if (Math.abs(off) > 2) return '「' + box.textContent + '」が箱の真ん中から ' + off.toFixed(1) + 'px ずれている';
      if (t.left < b.left - 1 || t.right > b.right + 1) return '「' + box.textContent + '」が箱の横にはみ出している';
      var bad = window.innerHeight >= SHORT_H ? rowsSeen(ctx.root).bad : null;
      return bad || { ok: true, detail: '「' + box.textContent + '」のずれ ' + off.toFixed(1) + 'px' };
    });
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

  // ---- T-712（企画書16.5・16.7。D-082〜D-084） ----
  // view の戻りを一時的に替えて fn を走らせ、元に戻す（起きにくい組み合わせを、画面の描き方だけ確かめる）
  function withView(change, fn) {
    var real = Dopa.engine.view;
    Dopa.engine.view = function (s) {
      var v = real.call(Dopa.engine, s);
      if (v && v.offer) change(v);
      return v;
    };
    try {
      return restoring(fn);
    } finally {
      Dopa.engine.view = real;
      ui.show('offer');
    }
  }
  ui.registerSelfTest('offer：活動自粛・ほかの場で引退・引退のうわさの行の字（「お断り」と言わない。活動自粛はラストステージより先）が、どの幅でも切れない', function (ctx) {
    if (!listOpen(ctx.root)) return { ok: true, detail: '一覧でない' };
    if (ui.singerInfo.openId() || ui.releaseAsk.id()) return { ok: true, detail: 'シートか確かめの途中（見ない）' };
    var rows = view().offer.rows.filter(function (r) { return r.state === 'free'; });
    if (rows.length < 5) return { ok: true, detail: '頼める歌手が少ない' };
    var plan = [
      { set: { suspended: true, lastStage: true, retiring: true }, state: 'declined', chip: '活動自粛', why: '週刊誌の報道で、今年は出られない' },
      { set: { retiring: true, retireAway: true }, state: 'declined', chip: '今年で引退', why: 'ほかの場で最後を迎える' },
      { set: { farewellHint: true }, state: 'free', chip: window.innerWidth < 340 ? '引退？' : '引退のうわさ', why: null },
      { set: { farewellHint: true, surged: true }, state: 'free', chip: '引退？', why: null },
      { set: { retiring: true, surged: true, farewellHint: true }, state: 'held', chip: '引退', why: '最後の舞台は未定。特別な頼み方がある' },
    ];
    return withView(function (v) {
      plan.forEach(function (p, i) {
        var r = findBy(v.offer.rows, 'singerId', rows[i].singerId);
        if (r) r.state = p.state;
        var s = findBy(v.singers, 'id', rows[i].singerId);
        ['suspended', 'lastStage', 'retiring', 'retireAway', 'farewellHint', 'surged'].forEach(function (k) { s[k] = false; });
        Object.keys(p.set).forEach(function (k) { s[k] = p.set[k]; });
      });
    }, function () {
      ui.show('offer');
      for (var i = 0; i < plan.length; i++) {
        var row = ctx.root.querySelector('.of-row[data-singer="' + rows[i].singerId + '"]');
        var chip = row.querySelector('[data-fate]');
        if (!chip || chip.textContent !== plan[i].chip) return (i + 1) + '：札が「' + (chip && chip.textContent) + '」（「' + plan[i].chip + '」のはず）';
        if (row.innerText.indexOf('お断り') >= 0) return (i + 1) + '：「お断り」と言っている';
        var why = row.querySelector('[data-row-why]');
        if ((why ? why.textContent : null) !== plan[i].why) return (i + 1) + '：理由が「' + (why && why.textContent) + '」';
        if (why && why.scrollWidth > why.clientWidth + 1) return (i + 1) + '：理由の字が切れている';
        var chips = row.querySelectorAll('.of-name-line > :not(.of-name)');
        var box = row.querySelector('.of-name-line').getBoundingClientRect();
        for (var k = 0; k < chips.length; k++) if (chips[k].getBoundingClientRect().right > box.right + 1) return (i + 1) + '：「' + chips[k].textContent + '」がはみ出す';
        if (row.querySelector('.of-name').getBoundingClientRect().width < 40) return (i + 1) + '：名前の場所がない';
      }
      var first = ctx.root.querySelector('.of-list .of-row');
      if (first.getAttribute('data-singer') !== rows[4].singerId) return '引退を宣言した歌手が先頭にいない（' + first.getAttribute('data-singer') + '）';
      return { ok: true, detail: '5つの形' };
    });
  }, { screen: 'offer' });

  // 無理な演出は必ず受ける：リールを回さず一覧に戻り、見込みどおりの残りになる。二度押しの2回目は、一覧の主ボタン・おまかせに届かない
  ui.registerSelfTest('offer：無理な演出で頼むと、必ず受けて見込みどおりの残りになり、二度押しの続きでは先へ進まない', function (ctx) {
    var id = sheetOpen(ctx.root);
    var row = id ? findBy(view().offer.rows, 'singerId', id) : null;
    if (!row || !row.farewellStage) return { ok: true, detail: '引退を宣言した歌手の詳細でない' };
    var picked = ctx.root.querySelector('.of-feebtn[aria-pressed="true"]').getAttribute('data-fee');
    var state = ui.app.state;
    var events = ui.app.events;
    // fill：出場者があと1組でそろう形にしてから頼む（受けると主ボタン「決めて先へ」が押せる）。しなければ「おまかせ」が押せるまま残る
    function once(fill) {
      ui.app.state = state;
      openIt();
      for (var i = 0; fill && i < 60 && view().offer.need - view().offer.count > 1; i++) {
        var a = Dopa.engine.actions(ui.app.state).filter(function (x) { return x.type === 'offer' && x.fee === 'high' && x.singerId !== id; })[0];
        if (!a) break;
        ui.act(a);
      }
      var want = findBy(view().offer.rows, 'singerId', id).farewellStage;
      ui.show('offer');
      if (sheetOpen(ctx.root) !== id) return '詳細が閉じた';
      if (!ctx.root.querySelector('.of-stagebtn[aria-pressed="true"]')) ctx.root.querySelector('.of-stagebtn').click();
      ctx.root.querySelector('[data-primary]').click();
      var v = view();
      if (!listOpen(ctx.root) || !v.offer || v.offer.last.singerId !== id || v.offer.last.answer !== 'accept') return '受けて一覧に戻らない';
      if (v.budget.left !== want.leftAfter) return '残りが ' + v.budget.left + '（見込みは ' + want.leftAfter + '）';
      var s = findBy(v.singers, 'id', id);
      if (!s.lastStage || ctx.root.querySelector('.of-row[data-singer="' + id + '"] [data-fate]').getAttribute('data-fate') !== 'last') return 'ラストステージの印がない';
      var after = ui.app.state;
      var at = performance.now();
      ['[data-primary]', '[data-auto]'].forEach(function (sel) { var b = ctx.root.querySelector(sel); if (b && !b.disabled) tapAt(b, at, 1); });
      if (ui.app.state !== after) return '二度押しの続きで先へ進んだ（そろった ' + v.offer.count + '／' + v.offer.need + '）';
      seen.push(v.offer.count + '／' + v.offer.need + '・残り ' + ui.fmt.money(want.leftAfter));
      return null;
    }
    // その歌手の詳細を、はじめに選んでいた頼み方で開く
    function openIt() {
      if (sheetOpen(ctx.root)) ctx.root.querySelector('[data-back]').click();
      else ui.show('offer');
      ctx.root.querySelector('.of-list [data-singer="' + id + '"]').click();
      ctx.root.querySelector('.of-feebtn[data-fee="' + picked + '"]').click();
    }
    var seen = [];
    try {
      var bad = once(false) || once(true);
      return bad || { ok: true, detail: 'そろった ' + seen.join('、') };
    } finally {
      ui.app.state = state;
      openIt();
      ui.app.events = events;
      ui.show('offer');
    }
  }, { screen: 'offer' });

  // 回440-1：引退の歌手の詳細で、大トリの約束の歌手を動かす調整費の行は「受けると」で始まり、見える（いま払う額に読めない）
  ui.registerSelfTest('offer：引退の歌手の詳細の調整費の行に「受けると」が見える（低い画面でも）', function (ctx) {
    var note = ctx.root.querySelector('.of-push');
    if (!note) return { ok: true, detail: '引退を宣言した歌手の詳細でない' };
    var row = findBy(view().offer.rows, 'singerId', sheetOpen(ctx.root));
    var text = note.innerText.replace(/\s+/g, '');
    var want = row.displaces ? ['受けると', '大トリの' + findBy(view().singers, 'id', row.displaces.singerId).name.replace(/\s+/g, ''), '調整費' + ui.fmt.money(row.displaces.cost)] : ['受ければ'];
    if (text.indexOf(want[0]) !== 0) return '「' + want[0] + '」で始まらない（' + text + '）';
    var miss = want.filter(function (w) { return text.indexOf(w) < 0; });
    return miss.length ? '「' + miss.join('・') + '」がない（' + text + '）' : { ok: true, detail: text };
  }, { screen: 'offer' });

  // T-713（企画書15.6・16.7）：出演の要求はいま何組か（count／value）、問われなくなった指名は offText が、送らなくても見える所に出る
  function bindProblem(root, phase) {
    var v = view();
    var rows = v.policy.binds.filter(function (b) { return b.screens.indexOf(phase) >= 0; });
    var casts = rows.filter(function (b) { return b.key === 'castCount'; });
    var offs = rows.filter(function (b) { return b.key === 'nominate' && b.off; });
    var bar = root.querySelector('.bd-bar');
    if (!!bar !== casts.length + offs.length > 0) return '約束の行の有無が違う（出演 ' + casts.length + '・問われない指名 ' + offs.length + '）';
    if (!bar) return null;
    var shown = bar.querySelectorAll('.bd-cast');
    if (shown.length !== casts.length) return '出演の要求が ' + shown.length + '（view は ' + casts.length + '）';
    for (var i = 0; i < casts.length; i++) {
      var t = shown[i].textContent;
      if (t.indexOf(casts[i].count + '/' + casts[i].value + '組') < 0) return '「' + t + '」（view は ' + casts[i].count + '/' + casts[i].value + '）';
      if (casts[i].text.indexOf(t.split(' ')[0]) !== 0) return '「' + t + '」の呼び名が縛りの文「' + casts[i].text + '」と違う';
      if (shown[i].querySelector('.bd-num').classList.contains('ok') !== casts[i].count >= casts[i].value) return '「' + t + '」の足りた印が違う';
    }
    for (var k = 0; k < offs.length; k++) {
      var o = bar.querySelector('[data-off="' + offs[k].singerId + '"]');
      if (!o || o.textContent !== offs[k].offText) return '問われない指名の字が「' + (o && o.textContent) + '」（' + offs[k].offText + '）';
    }
    var r = bar.getBoundingClientRect();
    if (bar.closest('.scroll') || r.top < 0 || r.bottom > window.innerHeight) return '約束の行が、送ると隠れる所にある';
    return null;
  }
  ui.registerSelfTest('offer：出演の要求の数（count／value）が view.policy.binds と同じで、2社ぶん・問われなくなった指名でもはみ出さない', function (ctx) {
    // 詳細・返事のリールと、取り消した直後の低い画面（同じ場所に違約金の1行を出す）では出さない
    var list = ctx.root.querySelector('.screen.offer[data-mode="list"]');
    if (!list) return { ok: true, detail: '一覧でない' };
    var bad = bindProblem(ctx.root, 'offer');
    if (bad) return bad;
    var n = view().policy.binds.length;
    var real = Dopa.engine.view;
    var away = view().singers[0].id;
    restoring(function () { // 見本 release・breaks は、1回目を押した形に戻す（T-714）
      Dopa.engine.view = function (st) {
        var v = real(st);
        var on = ['offer', 'announce'];
        v.policy.binds = [
          { sponsorId: 's1', key: 'nominate', text: '', screens: ['booking', 'offer', 'order'], singerId: away, slot: 'tori', off: true, offText: Dopa.config.sponsor.bindTexts.off.suspended },
          { sponsorId: 's1', key: 'castCount', text: '2010年代からのJ-POPを2組以上', screens: on, count: 2, value: 2 },
          { sponsorId: 's4', key: 'castCount', text: '演歌・歌謡曲を3組以上', screens: on, count: 2, value: 3 },
        ];
        return v;
      };
      try {
        ui.show('offer');
        bad = bindProblem(ctx.root, 'offer');
        if (!bad && document.documentElement.scrollWidth > window.innerWidth) bad = '横にはみ出す';
        var c = ctx.root.querySelectorAll('.bd-cast');
        if (!bad && Math.abs(c[0].getBoundingClientRect().top - c[1].getBoundingClientRect().top) > 1) bad = '2社ぶんの出演の要求が1行に入らない';
      } finally {
        Dopa.engine.view = real;
      }
    });
    return bad ? '2社の形：' + bad : { ok: true, detail: '約束 ' + n + '行' };
  }, { screen: 'offer' });
  ui.registerSelfTest('announce：出演の要求の数（count／value）が view.policy.binds と同じ', function (ctx) {
    return bindProblem(ctx.root, 'announce') || { ok: true, detail: '約束 ' + ctx.root.querySelectorAll('.bd-cast').length + '件' };
  }, { screen: 'announce' });
  ui.registerSelfTest('offer：声がけ済みの指名の歌手にだけ「指名」の札が見える', function (ctx) {
    if (!ctx.root.querySelector('.screen.offer[data-mode="list"]') || ctx.root.querySelector('.armed')) return { ok: true, detail: '一覧でないか、確かめの途中' };
    var v = view();
    var n = 0;
    for (var i = 0; i < v.singers.length; i++) {
      var s = v.singers[i];
      var box = ctx.root.querySelector('.of-list [data-singer="' + s.id + '"][data-state="booked"]');
      if (!box) continue;
      var chip = box.querySelector('[data-nominee]');
      // 枠の札も「i」の下に隠れない（T-714 で気づいた直し）
      var slotChip = box.querySelector('.sg-booked');
      var mark = box.querySelector('.sg-info-i');
      if (slotChip && mark && mark.getBoundingClientRect().width) {
        var c1 = slotChip.getBoundingClientRect();
        var m1 = mark.getBoundingClientRect();
        if (c1.right > m1.left && c1.left < m1.right && c1.bottom > m1.top && c1.top < m1.bottom) return s.id + ' の枠の札が「i」と重なる';
      }
      if ((chip ? chip.getAttribute('data-nominee') : null) !== s.nominatedBy) return s.id + ' の指名の札が ' + (chip && chip.getAttribute('data-nominee')) + '（view は ' + s.nominatedBy + '）';
      if (!chip) continue;
      n++;
      var r = chip.getBoundingClientRect();
      var b = box.getBoundingClientRect();
      if (!r.width || r.left < b.left || r.right > b.right || r.bottom > b.bottom) return s.id + ' の指名の札がはみ出す';
      var icon = box.querySelector('.sg-info-i');
      var q = icon ? icon.getBoundingClientRect() : null;
      if (q && q.width && r.right > q.left && r.left < q.right && r.bottom > q.top && r.top < q.bottom) return s.id + ' の指名の札が「i」と重なる';
    }
    return { ok: true, detail: '指名 ' + n + '組' };
  }, { screen: 'offer' });
})();
