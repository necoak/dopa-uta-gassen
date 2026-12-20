// 画面 train・stage・guest の自己テスト（T-206。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  // 見本 train:spinning（回っている途中の静止画。T-404）か。回っているあいだの一覧は押す前の view で描く
  function spinningPreset(ctx) {
    return !!(ctx.params && ctx.params.screen === 'train' && ctx.params.preset === 'spinning');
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
  // くわしく見るシート（T-618）を開いているあいだは、裏の画面（inert）のボタンは入れない（シートの「閉じる」が主ボタン）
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

  ['train', 'stage', 'guest'].forEach(function (name) {
    ui.registerSelfTest(name + '：主ボタンがいちばん下にある', function (ctx) {
      var low = lowestRow(ctx.root);
      if (!low.length) return 'ボタンがない';
      var p = low.filter(function (b) { return b.hasAttribute('data-primary'); });
      return (p.length === 1 && low.length === 1) || 'いちばん下の行が主ボタンだけではない（' + low.length + '個、主ボタン ' + p.length + '個）';
    }, { screen: name });
  });

  // ---- train ----
  ui.registerSelfTest('train：一覧の行の数と並びが view.singers と同じ', function (ctx) {
    var v = view();
    var rows = ctx.root.querySelectorAll('.tr-list [data-singer]');
    if (rows.length !== v.singers.length) return '行が ' + rows.length + '（view.singers は ' + v.singers.length + '）';
    if (spinningPreset(ctx)) {
      // 回っている途中は押す前の並び（人気の順の並び直しは止まってから）なので、顔ぶれが同じことだけを見る
      var ids = v.singers.map(function (x) { return x.id; }).sort().join(',');
      var got = Array.prototype.map.call(rows, function (x) { return x.getAttribute('data-singer'); }).sort().join(',');
      return ids === got ? { ok: true, detail: rows.length + '行（押す前の並び）' } : '顔ぶれが view.singers と違う';
    }
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].getAttribute('data-singer') !== v.singers[i].id) return i + '行目が ' + rows[i].getAttribute('data-singer') + '（view は ' + v.singers[i].id + '）';
    }
    return { ok: true, detail: rows.length + '行' };
  }, { screen: 'train' });

  ui.registerSelfTest('train：選んでいる歌手の行が1つだけ（回したあとは結果の歌手）', function (ctx) {
    var v = view();
    var picked = ctx.root.querySelectorAll('.tr-list .tr-row.picked');
    if (picked.length !== 1) return '選んでいる行が ' + picked.length + ' 個';
    var id = picked[0].getAttribute('data-singer');
    if (v.train.result) return id === v.train.result.singerId || '選んでいる行 ' + id + '（結果は ' + v.train.result.singerId + '）';
    var btn = ctx.root.querySelector('[data-primary]');
    var a = ui.findAction('spinTrain', 'singerId', id);
    if (!a) return '選んでいる歌手 ' + id + ' の spinTrain が actions() にない';
    return (btn && btn.getAttribute('data-singer') === id) ? { ok: true, detail: id } : '主ボタンの歌手が選んでいる行と違う';
  }, { screen: 'train' });

  ui.registerSelfTest('train：ランクが上がる見込み・上限・出場・降板の印が view と合う', function (ctx) {
    var v = view();
    var bad = [];
    if (spinningPreset(ctx)) {
      // 回っている途中は、回した歌手の行に上がる前の数（trainSpun.changes の before）が出ている（結果を先に見せない）
      var r = v.train.result;
      var node0 = r && ctx.root.querySelector('.tr-list [data-singer="' + r.singerId + '"]');
      if (!node0) return '回した歌手の行がない';
      r.changes.forEach(function (c) {
        var n = node0.querySelector('[data-field="' + c.field + '"] .tr-stat-num');
        if (!n || n.textContent !== String(c.before)) bad.push(c.field + ' が ' + (n && n.textContent) + '（上がる前は ' + c.before + '）');
      });
      return bad.length ? bad.join('、') : { ok: true, detail: '回した歌手の行は上がる前の数' };
    }
    var rows = v.train.rows || [];
    v.singers.forEach(function (s) {
      var node = ctx.root.querySelector('.tr-list [data-singer="' + s.id + '"]');
      if (!node) return bad.push(s.id + ' の行がない');
      var row = null;
      for (var i = 0; i < rows.length; i++) if (rows[i].singerId === s.id) row = rows[i];
      var p = node.querySelector('.tr-up-p').textContent;
      if (p !== (row && row.rankUp ? row.rankUp.pLabel : '—')) bad.push(s.id + ' 見込み ' + p);
      var caps = Array.prototype.map.call(node.querySelectorAll('[data-capped]'), function (x) { return x.getAttribute('data-capped'); }).join(',');
      if (caps !== (row ? row.capped.join(',') : '')) bad.push(s.id + ' 上限 ' + caps);
      if (!!node.querySelector('[data-cast]') !== !!s.cast) bad.push(s.id + ' 出場の印');
      if (!!node.querySelector('[data-dropped]') !== !!s.dropped) bad.push(s.id + ' 降板の印');
    });
    return bad.length ? bad.slice(0, 5).join('、') : { ok: true, detail: v.singers.length + '人（出場 ' + v.singers.filter(function (s) { return s.cast; }).length + '・降板 ' + v.singers.filter(function (s) { return s.dropped; }).length + '）' };
  }, { screen: 'train' });

  ui.registerSelfTest('train：回す前は役の確率の目安、回したあとは変わった数値の行が view と合う', function (ctx) {
    var t = view().train;
    var b = ctx.root.querySelector('[data-primary]');
    if (!t.result) {
      var odds = ctx.root.querySelectorAll('.tr-odds [data-odd]');
      if (odds.length !== t.odds.length) return '役の行が ' + odds.length + '（view は ' + t.odds.length + '）';
      for (var i = 0; i < odds.length; i++) {
        if (odds[i].querySelector('.tr-odd-p').textContent !== t.odds[i].pLabel) return t.odds[i].key + ' の確率が違う';
      }
      if (ctx.root.querySelector('.tr-result')) return '回す前に結果が出ている';
      // くわしく見るシート（T-618）を開いているあいだは、裏の主ボタンを押せなくしている（data-sheet-held）。その前の押せる／押せないで見る
      var off = b && b.disabled && !b.hasAttribute('data-sheet-held');
      return (b && b.textContent === '回す' && !off) || '主ボタンが「回す」でない／押せない';
    }
    if (spinningPreset(ctx)) {
      // 回っている途中：結果（数値とランクアップ）を出さず、役の確率の目安のまま。主ボタンは「止める」
      if (ctx.root.querySelector('.tr-result') || ctx.root.querySelector('.tr-rankup')) return '回っている途中に結果が出ている';
      if (ctx.root.querySelectorAll('.tr-odds [data-odd]').length !== t.odds.length) return '回っている途中に役の確率の目安がない';
      if (ctx.root.querySelector('button.tr-row')) return '回っている途中に歌手を選べる';
      return (b && b.textContent === '止める' && !b.disabled) ? { ok: true, detail: '回っている途中（結果は出していない）' } : '主ボタンが「止める」でない／押せない';
    }
    var rows = ctx.root.querySelectorAll('.tr-result .tr-change');
    if (rows.length !== t.result.changes.length) return '変わった数値の行が ' + rows.length + '（view は ' + t.result.changes.length + '）';
    for (var j = 0; j < rows.length; j++) {
      var c = t.result.changes[j];
      if (rows[j].querySelector('.tr-change-num').textContent !== c.before + ' → ' + c.after) return c.field + ' の数が違う';
    }
    if (!!ctx.root.querySelector('.tr-rankup') !== !!t.result.rankUp) return 'ランクアップの印が rankUp と違う';
    if (ctx.root.querySelector('button.tr-row')) return '回したあとも歌手を選べる';
    return (b && b.textContent === '決めて先へ' && !b.disabled) ? { ok: true, detail: rows.length + '行、' + t.result.outcomeLabel } : '主ボタンが「決めて先へ」でない／押せない';
  }, { screen: 'train' });

  // 高さ560でも、主ボタンと役の確率の目安（回したあとは結果）が全部見え、一覧の箱に行が見えている
  ui.registerSelfTest('train：主ボタンと役の確率の目安が表示領域に見え、一覧の箱に行が見える', function (ctx) {
    var need = ['[data-primary]', '.tr-slot', view().train.result && !spinningPreset(ctx) ? '.tr-result' : '.tr-odds'];
    for (var i = 0; i < need.length; i++) {
      var n = ctx.root.querySelector(need[i]);
      if (!n) return need[i] + ' がない';
      var r = n.getBoundingClientRect();
      if (r.top < -1 || r.bottom > window.innerHeight + 1) return need[i] + ' が表示領域の外（' + Math.round(r.top) + '〜' + Math.round(r.bottom) + '）';
    }
    var list = ctx.root.querySelector('.tr-list');
    var row = ctx.root.querySelector('.tr-list .tr-row');
    if (!list || !row) return '一覧がない';
    var h = list.getBoundingClientRect().height;
    var rh = row.getBoundingClientRect().height;
    return h >= rh * 2 ? { ok: true, detail: '箱 ' + Math.round(h) + 'px（1行 ' + Math.round(rh) + 'px）' } : '一覧の箱が低い（' + Math.round(h) + 'px、1行 ' + Math.round(rh) + 'px）';
  }, { screen: 'train' });

  // T-404 の完了条件6：役のリールの data-reel が見本と view に合う（回す前 idle、見本 spinning は spinning、止まったら stopped で
  // 役の字が trainSpun.outcome のラベルと同じ）。見本では data-fx がない
  ui.registerSelfTest('train：役のリールの data-reel が view と合う（止まったら役の字が結果と同じ）', function (ctx) {
    var t = view().train;
    var boxes = ctx.root.querySelectorAll('.tr-slot [data-reel]');
    if (boxes.length !== 1) return '役のリールが ' + boxes.length + '本';
    var box = boxes[0];
    var want = !t.result ? 'idle' : spinningPreset(ctx) ? 'spinning' : 'stopped';
    var got = box.getAttribute('data-reel');
    if (got !== want) return 'data-reel が ' + got + '（期待 ' + want + '）';
    if (ctx.root.querySelector('[data-fx]')) return '見本なのに data-fx が付いている';
    var labels = Dopa.config.train.outcomes.map(function (o) { return o.label; });
    if (want === 'stopped') {
      var e = (ui.app.events || []).filter(function (x) { return x.type === 'trainSpun'; })[0];
      if (box.textContent !== t.result.outcomeLabel) return '止まった字「' + box.textContent + '」が ' + t.result.outcomeLabel + ' と違う';
      if (e && e.outcome !== t.result.outcome) return 'trainSpun.outcome ' + e.outcome + ' が view と違う';
      var slot = ctx.root.querySelector('.tr-slot');
      if (!slot.classList.contains('out-' + t.result.outcome)) return '役の色が ' + t.result.outcome + ' でない';
    } else if (want === 'spinning') {
      if (labels.indexOf(box.textContent) < 0) return '回っている途中の字「' + box.textContent + '」が役のラベルでない';
    } else if (box.textContent !== '？') return '回す前の字が「' + box.textContent + '」';
    return { ok: true, detail: want + ' ' + box.textContent };
  }, { screen: 'train' });

  // T-505 の完了条件3（宿題 H-049 (7)。H-044 (1) と同じ形）：役のスロットの歌手の名前（回っている途中と止まったあと）が「…」で
  // 切れていない（幅320・?name=long で切れていた。いつも走る。回す前は名前を出さない）
  ui.registerSelfTest('train：役のスロットの歌手の名前が切れていない（長い名前・幅320でも）', function (ctx) {
    var t = view().train;
    var node = ctx.root.querySelector('.tr-slot .tr-out-name');
    if (!t.result) return node ? '回す前なのに名前が出ている' : { ok: true, detail: '回す前（名前なし）' };
    if (!node) return '回したあとなのに名前がない';
    var s = null;
    for (var i = 0; i < view().singers.length; i++) if (view().singers[i].id === t.result.singerId) s = view().singers[i];
    if (!s || node.textContent !== s.name) return '名前「' + node.textContent + '」が結果の歌手と違う';
    if (node.scrollWidth > node.clientWidth + 1) return '名前が切れている「' + s.name + '」（' + node.scrollWidth + 'px／' + node.clientWidth + 'px）';
    var long = !!(ui.params && ui.params.name === 'long');
    return { ok: true, detail: (long ? '長い名前 ' : '') + '「' + s.name + '」' + node.clientWidth + 'px' };
  }, { screen: 'train' });

  // FX7：見本・自己テストでは音も振動もなく、AudioContext を作らず、リールが回っていない
  ['train'].forEach(function (name) {
    ui.registerSelfTest(name + '：見本と自己テストでは音も振動もなく、AudioContext を作っていない', function () {
      var played = ui.sound.log.filter(function (e) { return e.played; });
      var done = ui.vibe.log.filter(function (e) { return e.done; });
      var bad = [];
      if (played.length) bad.push('鳴らした音 ' + played.map(function (e) { return e.name; }).join('・'));
      if (done.length) bad.push('振動 ' + done.map(function (e) { return e.name; }).join('・'));
      if (ui.sound.created()) bad.push('AudioContext を作った');
      if (ui.reel.spinning()) bad.push('リールが回っている（タイマーがある）');
      if (ui.music.playing()) bad.push('曲が鳴っている');
      return bad.length ? bad.join('、') : { ok: true, detail: '音の記録 ' + ui.sound.log.length + '件・振動の記録 ' + ui.vibe.log.length + '件' };
    }, { screen: name });
  });

  ui.registerSelfTest('train：ui.motion.ms(trainSpin) が config.timing.trainSpin × いまの倍率', function () {
    var t = Dopa.config.timing;
    var want = t.trainSpin * 1000 * (ui.motion.reduced() ? t.reducedMotion : 1) / (ui.pace.fast() ? t.fastForward : 1);
    var got = ui.motion.ms('trainSpin');
    return Math.abs(got - want) < 1e-9 ? { ok: true, detail: got + 'ms' } : got + 'ms（期待 ' + want + 'ms）';
  }, { screen: 'train' });

  // ---- stage ----
  ui.registerSelfTest('stage：選べない演出の数が canPick false の数と同じ', function (ctx) {
    var st = view().stage;
    var want = st.options.filter(function (o) { return !o.canPick; }).length;
    var cards = ctx.root.querySelectorAll('[data-stage]');
    if (cards.length !== st.options.length) return '演出のボタンが ' + cards.length + ' 個（view は ' + st.options.length + '）';
    var off = 0;
    for (var i = 0; i < cards.length; i++) if (cards[i].disabled) off++;
    return off === want ? { ok: true, detail: '押せない ' + off + ' 個' } : '押せないボタンが ' + off + ' 個（canPick false は ' + want + '）';
  }, { screen: 'stage' });

  ui.registerSelfTest('stage：選んでいるもの・選んだあとの残りが view と合い、決めて先へが押せる', function (ctx) {
    var st = view().stage;
    var bad = [];
    st.options.forEach(function (o) {
      var c = ctx.root.querySelector('[data-stage="' + o.id + '"]');
      if (!c || (c.getAttribute('aria-pressed') === 'true') !== o.picked) bad.push(o.id);
    });
    var rest = ctx.root.querySelector('.st-rest-num');
    if (!rest || rest.textContent.indexOf(ui.fmt.money(st.restAfter)) < 0) bad.push('残り');
    var b = ctx.root.querySelector('[data-primary]');
    if (!b || b.disabled) bad.push('決めて先へが押せない');
    return bad.length ? bad.join('、') : { ok: true, detail: '残り ' + rest.textContent };
  }, { screen: 'stage' });

  // T-306（宿題 H-035 の (2)）：買えない演出（選んでいなくて canPick false）にだけ「予算が足りない」が付く
  ui.registerSelfTest('stage：「予算が足りない」は買えない演出にだけ付く', function (ctx) {
    var st = view().stage;
    var bad = [];
    var short = 0;
    st.options.forEach(function (o) {
      var c = ctx.root.querySelector('[data-stage="' + o.id + '"]');
      var has = !!(c && c.querySelector('.pick-short'));
      if (has) short++;
      if (has !== (!o.picked && !o.canPick)) bad.push(o.id);
    });
    if (ctx.params && ctx.params.preset === 'poor' && short === 0) bad.push('見本 poor なのに「予算が足りない」がない');
    return bad.length ? bad.join('、') : { ok: true, detail: '予算が足りない ' + short + ' 個' };
  }, { screen: 'stage' });

  // ---- guest ----
  ui.registerSelfTest('guest：呼んだあとの残りの文字が view.guest.leftAfter を含む', function (ctx) {
    var g = view().guest;
    var node = ctx.root.querySelector('.gu-left');
    if (!node) return '呼んだあとの残りが出ていない';
    var want = ui.fmt.money(g.leftAfter);
    return node.textContent.indexOf(want) >= 0 ? { ok: true, detail: node.textContent } : '「' + node.textContent + '」に ' + want + ' がない';
  }, { screen: 'guest' });

  ui.registerSelfTest('guest：「呼ぶ」は canInvite のときだけ、「見送る」は押せる', function (ctx) {
    var g = view().guest;
    var inv = ctx.root.querySelector('[data-invite]');
    var b = ctx.root.querySelector('[data-primary]');
    if (!!inv !== !!g.canInvite) return '「呼ぶ」が ' + (inv ? 'ある' : 'ない') + '（canInvite ' + g.canInvite + '）';
    if (!b || b.disabled || b.textContent !== '見送る') return '主ボタンが押せる「見送る」でない';
    return { ok: true, detail: 'canInvite ' + g.canInvite };
  }, { screen: 'guest' });
})();
