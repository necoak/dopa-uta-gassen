// 画面 news・cut・trouble の自己テスト（T-208。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  // 見えているボタンの下の端（見えていなければ null）。.scroll の箱の中のボタンは、箱の見えている範囲で切った下の端
  // （箱の下で一部が隠れた行は、指から見て箱の下の端まで）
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

  // いちばん下の行のボタン（押せないもの＝disabled も入れる。cut の「決めて先へ」は押せないことがあるため）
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

  function text(root, sel) {
    var n = root.querySelector(sel);
    return n ? n.textContent : null;
  }

  ['news', 'cut', 'trouble'].forEach(function (name) {
    ui.registerSelfTest(name + '：主ボタンがいちばん下にある', function (ctx) {
      var low = lowestRow(ctx.root);
      if (!low.length) return 'ボタンがない';
      var p = low.filter(function (b) { return b.hasAttribute('data-primary'); });
      return (p.length === 1 && low.length === 1) || 'いちばん下の行が主ボタンだけではない（' + low.length + '個、主ボタン ' + p.length + '個）';
    }, { screen: name });
  });

  // ---- news ----
  // 代わりのスポンサー探しのリールが回っている途中（T-405。見本 news:searching）か
  function searching(ctx) {
    return !!ctx.root.querySelector('.nw-spin');
  }
  // 回っている途中の見本：searching（見つからない側）と searchfound（見つかる側。T-503）
  function searchingPreset(ctx) {
    return !!(ctx.params && ctx.params.screen === 'news' && (ctx.params.preset === 'searching' || ctx.params.preset === 'searchfound'));
  }
  function lastSearched() {
    return (ui.app.events || []).filter(function (e) { return e.type === 'sponsorSearched'; }).pop() || null;
  }
  var SEARCH_WORDS = { found: '見つかった', none: '見つからない' }; // 止まったリールの字（screen-incident.js の SEARCH_LABEL と同じ）

  ui.registerSelfTest('news：残りの文字が view.news.leftAfter を含み、toCut のときだけ注意が出る', function (ctx) {
    var n = view().news;
    var t = text(ctx.root, '.nw-left .ic-row-num');
    if (t === null) return '先へ進んだあとの残りが出ていない';
    if (searching(ctx)) {
      // 回っている途中は押す前の残り（見つかった代わりの協賛を先に見せない）
      var add = n.found && n.replacement ? n.replacement.add : 0;
      if (add && t === ui.fmt.money(n.leftAfter)) return '回っている途中に、代わりの協賛が入った残り「' + t + '」が出ている';
      if (!add && t !== ui.fmt.money(n.leftAfter)) return '「' + t + '」（leftAfter ' + n.leftAfter + '）';
      return { ok: true, detail: '回っている途中、押す前の残り ' + t };
    }
    if (t.indexOf(ui.fmt.money(n.leftAfter)) < 0) return '「' + t + '」（leftAfter ' + n.leftAfter + '）';
    var warn = !!ctx.root.querySelector('[data-tocut]');
    if (warn !== n.toCut) return 'ケチ進行の注意が toCut（' + n.toCut + '）と合わない';
    return { ok: true, detail: t + (n.toCut ? '、注意あり' : '') };
  }, { screen: 'news' });

  // T-503 の完了条件2（H-050 (2)）：見本 searchfound は見つかる側で、代わりの協賛がある（上の「押す前の残り」の確かめが空振りしない）
  ui.registerSelfTest('news：見本 searchfound は見つかる側の回っている途中で、残りに代わりの協賛を先に入れていない', function (ctx) {
    if (!(ctx.params && ctx.params.screen === 'news' && ctx.params.preset === 'searchfound')) return { ok: true, detail: '見本 searchfound でない（見ない）' };
    var n = view().news;
    if (!searching(ctx)) return '見本 searchfound なのにリールが回っている途中でない';
    if (!n.searched || !n.found || !n.replacement) return '見本 searchfound なのに見つかる側でない（found ' + n.found + '）';
    var e = lastSearched();
    if (!e || !e.found) return 'sponsorSearched.found が true でない';
    if (!(n.replacement.add > 0)) return '代わりの協賛が 0（押す前と後の残りが同じで、確かめが効かない）';
    var t = text(ctx.root, '.nw-left .ic-row-num');
    if (t === ui.fmt.money(n.leftAfter)) return '回っている途中に、代わりの協賛が入った残り「' + t + '」が出ている';
    if (ctx.root.querySelector('.nw-rep, .nw-result')) return '回っている途中に代わりの名前・結果が出ている';
    return { ok: true, detail: '押す前の残り ' + t + '（探したあとは ' + ui.fmt.money(n.leftAfter) + '）' };
  }, { screen: 'news' });

  ui.registerSelfTest('news：種類・見出し・増減が view と同じで、代わり探しのボタンと結果が actions()・searched・found に合う', function (ctx) {
    var n = view().news;
    if (text(ctx.root, '.nw-kind') !== n.kindLabel) return '種類が kindLabel と違う';
    if (text(ctx.root, '.nw-headline') !== n.headline) return '見出しが headline と違う';
    if (text(ctx.root, '.nw-delta .delta') !== ui.fmt.delta(n.delta)) return '増減が delta と違う';
    var btn = ctx.root.querySelector('[data-search]');
    var can = !!ui.findAction('searchSponsor');
    if (!!btn !== can) return '代わり探しのボタン（' + !!btn + '）が actions() の searchSponsor（' + can + '）と違う';
    var res = ctx.root.querySelector('.nw-result');
    var p = ctx.root.querySelector('[data-primary]');
    if (searching(ctx)) {
      if (!n.searched) return '探す前なのにリールが回っている';
      if (res) return '回っている途中に結果が出ている';
      if (!p || p.disabled || p.textContent !== '止める') return '回っている途中の主ボタンが押せる「止める」でない';
      return { ok: true, detail: n.kindLabel + '、探している途中' };
    }
    if (!!res !== !!n.searched) return '探した結果の有無が searched と違う';
    if (res) {
      if ((res.getAttribute('data-found') === '1') !== !!n.found) return '結果が found と違う';
      if (n.found && text(ctx.root, '.nw-rep-name') !== n.replacement.name) return '代わりの名前が replacement.name と違う';
    }
    if (!p || p.disabled || p.textContent !== '決めて先へ') return '主ボタン「決めて先へ」が押せない';
    return { ok: true, detail: n.kindLabel + (btn ? '、探せる' : '') + (res ? '、' + (n.found ? '見つかった' : '見つからない') : '') };
  }, { screen: 'news' });

  // T-405 の完了条件6：代わり探しのリールの data-reel が見本と view に合う。探す前はリールがない、見本 searching は spinning で
  // 主ボタン「止める」、探したあとは stopped で字が sponsorSearched.found（と view.news.found）の字。見本に data-fx がない
  ui.registerSelfTest('news：代わり探しのリールの data-reel が見本と view・sponsorSearched に合う', function (ctx) {
    var n = view().news;
    var boxes = ctx.root.querySelectorAll('[data-reel]');
    if (ctx.root.querySelector('[data-fx]')) return '見本なのに data-fx が付いている';
    if (searchingPreset(ctx) !== searching(ctx)) return '見本 searching とリールの途中の画面が合わない';
    if (!n.searched) return boxes.length === 0 || '探す前なのにリールがある';
    if (boxes.length !== 1) return 'リールが ' + boxes.length + '本';
    var box = boxes[0];
    var state = box.getAttribute('data-reel');
    var e = lastSearched();
    if (e && !!e.found !== !!n.found) return 'sponsorSearched.found（' + e.found + '）と view.news.found（' + n.found + '）が違う';
    if (searching(ctx)) {
      if (state !== 'spinning') return '回っている途中の data-reel が ' + state;
      if (!box.closest('.nw-spin')) return 'リールが探している箱の中にない';
      if (!box.textContent) return '回っている途中の字がない';
      return { ok: true, detail: 'spinning「' + box.textContent + '」' };
    }
    if (state !== 'stopped') return '探したあとの data-reel が ' + state;
    var want = n.found ? SEARCH_WORDS.found : SEARCH_WORDS.none;
    if (box.textContent !== want) return '止まった字「' + box.textContent + '」（found ' + n.found + ' なら「' + want + '」）';
    return { ok: true, detail: 'stopped「' + box.textContent + '」' + (e ? '（sponsorSearched と同じ）' : '') };
  }, { screen: 'news' });

  // T-504 の完了条件2（宿題 H-050 (5)）：下が大きく空かない。先へ進んだあとの残りの行は主ボタンのすぐ上にあり、
  // 知らせのカード（と代わり探し）は、見出しと残りの行のあいだの縦の中ほど（上と下の空きが同じ）
  var NEWS_GAP_MAX = 16; // 残りの行と主ボタンの行のあいだの許す空き（画面の gap 8px ＋ 余り）
  var NEWS_CENTER_TOL = 4; // カードの上と下の空きの差の許す幅（px）
  ui.registerSelfTest('news：下が大きく空かない（残りの行が主ボタンのすぐ上、カードは縦の中ほど）', function (ctx) {
    var card = ctx.root.querySelector('.nw-card');
    var after = ctx.root.querySelector('.nw-after');
    var foot = ctx.root.querySelector('.actions');
    if (!card || !after || !foot) return 'カード・残りの行・主ボタンの行のどれかがない';
    var low = after.getBoundingClientRect();
    var gapFoot = foot.getBoundingClientRect().top - low.bottom;
    if (gapFoot > NEWS_GAP_MAX) return '残りの行と主ボタンのあいだが ' + Math.round(gapFoot) + 'px 空いている（' + NEWS_GAP_MAX + 'px まで）';
    var prev = card.previousElementSibling;
    var last = after.previousElementSibling;
    if (!prev || !last) return 'カードの前か残りの行の前がない';
    var up = card.getBoundingClientRect().top - prev.getBoundingClientRect().bottom;
    var down = low.top - last.getBoundingClientRect().bottom;
    if (Math.abs(up - down) > NEWS_CENTER_TOL) return 'カードが縦の中ほどにない（上の空き ' + Math.round(up) + 'px・下の空き ' + Math.round(down) + 'px）';
    return { ok: true, detail: '上と下の空き ' + Math.round(up) + 'px・' + Math.round(down) + 'px、主ボタンの上 ' + Math.round(gapFoot) + 'px' };
  }, { screen: 'news' });

  ui.registerSelfTest('news：ui.motion.ms(searchSpin) が config.timing.searchSpin × いまの倍率', function () {
    var t = Dopa.config.timing;
    var want = t.searchSpin * 1000 * (ui.motion.reduced() ? t.reducedMotion : 1) / (ui.pace.fast() ? t.fastForward : 1);
    var got = ui.motion.ms('searchSpin');
    return Math.abs(got - want) < 1e-9 ? { ok: true, detail: got + 'ms' } : got + 'ms（期待 ' + want + 'ms）';
  }, { screen: 'news' });

  // FX7 と T-405 の完了条件2・3：見本・自己テストでは音も振動もなく、AudioContext を作らない。news・trouble は開いても
  // 音と振動を求めない（知らせの音は年の進行の知らせ＝T-406。代わり探しのリールだけが win・miss を求める）ので、記録は0件
  ['news', 'trouble'].forEach(function (name) {
    ui.registerSelfTest(name + '：見本と自己テストでは音も振動も求めず、AudioContext を作っていない', function () {
      var bad = [];
      if (ui.sound.log.length) bad.push('音の記録 ' + ui.sound.log.map(function (e) { return e.name + (e.played ? '（鳴らした）' : ''); }).join('・'));
      if (ui.vibe.log.length) bad.push('振動の記録 ' + ui.vibe.log.map(function (e) { return e.name + (e.done ? '（振動した）' : ''); }).join('・'));
      if (ui.sound.created()) bad.push('AudioContext を作った');
      if (ui.reel.spinning()) bad.push('リールが回っている（タイマーがある）');
      if (ui.music.playing()) bad.push('曲が鳴っている');
      return bad.length ? bad.join('、') : { ok: true, detail: '音・振動の記録 0件' };
    }, { screen: name });
  });

  // ---- cut ----
  ui.registerSelfTest('cut：削り方の行の数・並びが view.cut.options と同じで、押せる行が actions() と合う', function (ctx) {
    var c = view().cut;
    var rows = ctx.root.querySelectorAll('.ct-list [data-cut]');
    if (rows.length !== c.options.length) return '行が ' + rows.length + '（view.cut.options は ' + c.options.length + '）';
    for (var i = 0; i < rows.length; i++) {
      var o = c.options[i];
      if (rows[i].getAttribute('data-cut') !== o.id) return i + '行目が ' + rows[i].getAttribute('data-cut') + '（view は ' + o.id + '）';
      if (rows[i].querySelector('.ct-label').textContent !== o.label) return o.id + ' の文が label と違う';
      if (rows[i].querySelector('.ct-after').textContent.indexOf(ui.fmt.money(o.leftAfter)) < 0) return o.id + ' の残りが leftAfter と違う';
      if (rows[i].disabled === !!ui.findAction('cut', 'id', o.id)) return o.id + ' の押せる／押せないが actions() と違う';
    }
    var done = ctx.root.querySelectorAll('.ct-done-item');
    if (done.length !== c.done.length) return 'やったことが ' + done.length + '行（view は ' + c.done.length + '）';
    return { ok: true, detail: rows.length + '行、やったこと ' + done.length + '行' };
  }, { screen: 'cut' });

  ui.registerSelfTest('cut：残りと足りない額が view と同じで、canProceed が false なら決めて先へが押せない', function (ctx) {
    var c = view().cut;
    var left = text(ctx.root, '.ct-left .ic-row-num');
    var need = text(ctx.root, '.ct-short .ic-row-num');
    if (left !== ui.fmt.money(c.left)) return '残りが「' + left + '」（left ' + c.left + '）';
    if (need !== ui.fmt.money(c.need)) return '足りない額が「' + need + '」（need ' + c.need + '）';
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || p.textContent !== '決めて先へ') return '主ボタンが「決めて先へ」でない';
    if (p.disabled === c.canProceed) return '決めて先への押せる／押せないが canProceed（' + c.canProceed + '）と違う';
    return { ok: true, detail: '残り ' + left + '、足りない ' + need + '、' + (c.canProceed ? '押せる' : '押せない') };
  }, { screen: 'cut' });

  // T-620（企画書15.3。docs/api.md 11.3 (r4)。D-072 (k3)）：「おまかせで削る」（[data-auto]）は actions() に autoCut があるときだけ出て、
  // 主ボタンではなく（V1）、主ボタンと同じ行の箱（.actions）の主ボタンより上にある。押すと（ここで本物のボタンを押す）、state が
  // actions() の autoCut を apply したものと JSON で同じになり、0以上に戻って（canProceed）知らせだけの画面（目印）になり、いま削った行
  // （cutDone の数）に印（.just）が付く。確かめたら state を戻して描き直す（自己テストのあいだだけ。エンジンは純粋なので戻せる）
  ui.registerSelfTest('cut：「おまかせで削る」が actions() の autoCut と合い、押すと autoCut と同じ state で0以上に戻る', function (ctx) {
    var auto = ui.findAction('autoCut');
    var b = ctx.root.querySelector('[data-auto]');
    if (!!b !== !!auto) return 'おまかせのボタン ' + !!b + '（actions() の autoCut ' + !!auto + '）';
    if (!b) return { ok: true, detail: 'autoCut なし（' + (view().cut.canProceed ? '0以上' : '0を割っている') + '）。ボタンなし' };
    if (b.hasAttribute('data-primary')) return 'おまかせのボタンが主ボタンになっている';
    if (b.textContent !== 'おまかせで削る') return 'おまかせのボタンの字が「' + b.textContent + '」';
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || b.parentNode !== p.parentNode || b.getBoundingClientRect().bottom > p.getBoundingClientRect().top + 1) return 'おまかせのボタンが主ボタンの行の箱の、主ボタンより上にない';
    var saved = ui.app.state;
    var savedEvents = ui.app.events;
    var r = Dopa.engine.apply(saved, auto);
    var want = JSON.stringify(r.state);
    var cuts = r.events.filter(function (e) { return e.type === 'cutDone'; }).length;
    var bad = [];
    try {
      b.click();
      var got = ui.app.state;
      var c = Dopa.engine.view(got).cut;
      if (JSON.stringify(got) !== want) bad.push('押したあとの state が autoCut を apply したものと違う');
      else if (!c || !c.canProceed) bad.push('押したあと0以上に戻っていない');
      else if (ctx.root.getAttribute('data-screen') !== 'cut') bad.push('押したあとの画面が ' + ctx.root.getAttribute('data-screen'));
      else {
        if (!ctx.root.querySelector('.screen[data-notice="hold"]') || !ctx.root.querySelector('[data-notice-hint]')) bad.push('0以上に戻ったのに知らせだけの画面（目印と1行）でない');
        if (ctx.root.querySelector('[data-auto]')) bad.push('0以上に戻ったのにおまかせのボタンが残る');
        var just = ctx.root.querySelectorAll('.ct-done-item.just').length;
        if (cuts < 1 || just !== cuts) bad.push('いま削った行の印が ' + just + '行（cutDone ' + cuts + '）');
        if (text(ctx.root, '.ct-left .ic-row-num') !== ui.fmt.money(c.left)) bad.push('戻った残りが view.cut.left と違う');
      }
    } finally {
      ui.app.state = saved;
      ui.app.events = savedEvents;
      ui.show('cut');
    }
    if (ui.notice.state()) bad.push('戻したあと（0を割っている）に待ちがある');
    return bad.length ? bad.join('、') : { ok: true, detail: '押すと ' + cuts + 'つ削って0以上（autoCut と同じ state）、知らせだけの画面' };
  }, { screen: 'cut' });

  // ---- trouble ----
  // T-505（D-061）：候補の行の性格の札（.tb-cand-kind）の字が kindLabel、data-kind が kind と同じ（並びは view のまま）
  ui.registerSelfTest('trouble：代役の候補の行の数・並び・残り・性格の札が view.trouble.candidates と同じ', function (ctx) {
    var t = view().trouble;
    var rows = ctx.root.querySelectorAll('.tb-cand[data-singer]');
    if (rows.length !== t.candidates.length) return '行が ' + rows.length + '（view.trouble.candidates は ' + t.candidates.length + '）';
    for (var i = 0; i < rows.length; i++) {
      var c = t.candidates[i];
      if (rows[i].getAttribute('data-singer') !== c.singerId) return i + '行目が ' + rows[i].getAttribute('data-singer') + '（view は ' + c.singerId + '）';
      if (rows[i].querySelector('.tb-fee').textContent.indexOf(ui.fmt.money(c.fee)) < 0) return c.singerId + ' のギャラが fee と違う';
      if (rows[i].querySelector('.tb-after').textContent.indexOf(ui.fmt.money(c.leftAfter)) < 0) return c.singerId + ' の残りが leftAfter と違う';
      if (rows[i].disabled !== !ui.findAction('substitute', 'singerId', c.singerId)) return c.singerId + ' の押せる／押せないが actions() と違う';
      var kinds = rows[i].querySelectorAll('.tb-cand-kind');
      if (kinds.length !== 1) return c.singerId + ' の性格の札が ' + kinds.length + '個';
      if (kinds[0].textContent !== c.kindLabel) return c.singerId + ' の札「' + kinds[0].textContent + '」が kindLabel「' + c.kindLabel + '」と違う';
      if (kinds[0].getAttribute('data-kind') !== c.kind) return c.singerId + ' の data-kind ' + kinds[0].getAttribute('data-kind') + ' が kind ' + c.kind + ' と違う';
    }
    var nosub = !!ctx.root.querySelector('[data-nosub]');
    if (nosub !== (t.candidates.length === 0)) return '候補がいない知らせが候補の数と合わない';
    var labels = t.candidates.map(function (c) { return c.kind; }).join('・');
    return { ok: true, detail: rows.length + '人' + (nosub ? '（候補なし）' : '（' + labels + '）') };
  }, { screen: 'trouble' });

  // 宿題 H-044 の (1) の trouble の分：?name=long でも幅320でも、代役の候補と降板した歌手の名前が「…」で切れていない
  // （候補の名前は data-name="clip" で、切れるときだけ「…」になる。いまの長さなら切れないことを見張る。いつも走る）
  ui.registerSelfTest('trouble：長い名前（?name=long）でも代役の候補と降板した歌手の名前が切れていない', function (ctx) {
    var names = ctx.root.querySelectorAll('.tb-cand-name, .tb-name');
    if (!names.length) return '名前がない';
    var long = !!(ui.params && ui.params.name === 'long');
    var bad = [];
    for (var i = 0; i < names.length; i++) {
      if (names[i].scrollWidth > names[i].clientWidth + 1) bad.push('「' + names[i].textContent + '」（' + names[i].scrollWidth + 'px／' + names[i].clientWidth + 'px）');
    }
    var longest = '';
    for (var k = 0; k < names.length; k++) if (names[k].textContent.length > longest.length) longest = names[k].textContent;
    return bad.length ? '名前が切れている: ' + bad.join('、') : { ok: true, detail: (long ? '長い名前 ' : '') + names.length + '個、いちばん長い「' + longest + '」' };
  }, { screen: 'trouble' });

  ui.registerSelfTest('trouble：降板した歌手・中身・組と、詰めたあとの数が view と同じ', function (ctx) {
    var v = view();
    var t = v.trouble;
    var card = ctx.root.querySelector('.tb-card');
    if (!card || card.getAttribute('data-singer') !== t.singerId) return '降板した歌手が singerId と違う';
    if (text(ctx.root, '.tb-kind') !== t.kindLabel) return '中身が kindLabel と違う';
    var team = ctx.root.querySelector('.tb-team');
    if (!team || team.getAttribute('data-team') !== (t.team || '')) return '組が team（' + t.team + '）と違う';
    var count = text(ctx.root, '.tb-count');
    if (!count || count.indexOf(String(t.countAfterShrink)) < 0) return '詰めたあとの数が「' + count + '」（countAfterShrink ' + t.countAfterShrink + '）';
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || p.disabled !== !ui.findAction('shrink')) return '主ボタン（枠を詰める）が actions() の shrink と合わない';
    return { ok: true, detail: t.kindLabel + '、' + count };
  }, { screen: 'trouble' });

  // T-712（企画書16.5。D-083）：活動自粛は、見出しと文が「活動自粛」で、手当てはいつもの2つ（枠を詰める・代役の候補）。声がけした歌手なら
  // 声がけ料が戻らないこと。手当てを決めるまで lastStage が残っていても、シートは活動自粛を先に言う
  ui.registerSelfTest('trouble：活動自粛（kind suspension）だけ見出しと文が「活動自粛」になり、手当てと戻らないものが出る', function (ctx) {
    var v = view();
    var t = v.trouble;
    var s = v.singers.filter(function (x) { return x.id === t.singerId; })[0];
    var on = t.kind === 'suspension';
    if (ctx.params.preset === 'suspend' && !on) return '見本 suspend が活動自粛でない（' + t.kind + '）';
    var head = ctx.root.querySelector('.ev-head h2, h2').textContent;
    if ((head === '活動自粛の知らせ') !== on || (!on && head !== '降板の知らせ')) return '見出しが「' + head + '」';
    var what = ctx.root.querySelector('.tb-what').textContent.replace(/[\u200b\u00ad]/g, '');
    if (what !== (on ? 'が週刊誌の報道を受けて活動自粛' : 'が' + t.kindLabel + 'で降板')) return '文が「' + what + '」';
    if (/謹慎|不祥事/.test(ctx.root.textContent)) return '10節で避けた言葉がある';
    var lost = ctx.root.querySelector('[data-lost]');
    if (on && s.booked && (!lost || lost.textContent.indexOf('声がけ料は戻らない') < 0)) return '声がけ料が戻らないことがない';
    if (on && ui.fateOf(s) !== 'suspended') return '活動自粛より先に ' + ui.fateOf(s);
    if (!ui.findAction('shrink') || ctx.root.querySelector('[data-primary]').disabled) return '枠を詰めるが押せない';
    return { ok: true, detail: t.kindLabel + '・候補 ' + t.candidates.length + '人' + (lost ? '・' + lost.textContent : '') };
  }, { screen: 'trouble' });
})();
