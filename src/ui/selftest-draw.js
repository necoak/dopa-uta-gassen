// 5つの抽選の画面（src/ui/screen-draw.js・draw.js。T-807）の自己テスト。検査用の1枚 dist/index.test.html にだけ入る。
// 比べる相手はいつも view と actions()（docs/api.md 13.6・13.9）。描き直す項目は、終わりに元の state を描き直して見本の形に戻す
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var T = ui.T;
  var SCREENS = ['plan', 'sponsor', 'host', 'cast', 'stage'];

  function same(what, got, want) {
    return got === want ? null : what + 'が「' + got + '」（view は「' + want + '」）';
  }
  function first(list, fn) {
    for (var i = 0; i < list.length; i++) {
      var bad = fn(list[i], i);
      if (bad) return bad;
    }
    return null;
  }
  function text(box, sel) {
    var n = box.querySelector(sel);
    return n ? n.textContent : null;
  }
  // いまの遊びの写しの上で fn を動かし、終わったら元の画面（開いていたシートも）に戻す
  function onCopy(ctx, fn) {
    var restore = T.keepPlay();
    var sheet = ctx.root.querySelector('[data-sheet-wrap]');
    var openId = sheet && sheet.getAttribute('data-sheet-wrap');
    var still = ui.drawFrozen(); // 見本の「回っている途中」は、結果の形にして確かめ、あとで戻す
    ui.drawFrozen(null);
    ui.app.live = false;
    try {
      return fn();
    } finally {
      ui.singerInfo.close();
      ui.singerInfo.endGuard();
      restore();
      ui.drawFrozen(still);
      if (openId) ui.singerInfo.queue(openId);
      ui.show(ui.app.state.phase);
    }
  }
  function foot(ctx) {
    return ctx.root.querySelector('.dr-foot');
  }
  function actionsOf(type) {
    return Dopa.engine.actions(ui.app.state).filter(function (a) { return a.type === type; });
  }
  // 画面を描いた時刻から ms 後のタップ
  function tapAfter(node, ms) {
    T.tapAt(node, ui.drawShownAt(), ms);
  }

  function playing(ctx) {
    return ctx.root.querySelector('.dr').getAttribute('data-stage') === 'playing';
  }
  function drawnNow() {
    return ui.app.events.filter(function (e) { return e.type === 'drawn'; })[0];
  }
  // 印の下が当たりの区切りか（deg は円の向き）
  function underPin(options, deg) {
    var hit = options.filter(function (x) { return x.hit; })[0];
    var a = ui.draw.angles(options)[options.indexOf(hit)];
    var at = (((-deg) % 360) + 360) % 360;
    return at > a.from && at < a.from + a.size ? null : '印の下が当たり（' + hit.name + '）でない（' + at.toFixed(1) + '度）';
  }
  // ---- 引き直し券の帯とひと言（T-818） ----
  function band(ctx) {
    return ctx.root.querySelector('.dr-foot > .dr-tickets');
  }
  // 帯の数・字・場所（どの画面でも、いちばん下のボタンのすぐ上に1つだけ）
  function bandProblem(ctx, count) {
    var b = band(ctx);
    if (!b || ctx.root.querySelectorAll('.dr [data-tickets]').length !== 1) return '引き直し券の帯が1つでない';
    var n = b.querySelector('strong');
    if (parseFloat(getComputedStyle(n).fontSize) < 20) return '券の数の字が小さい';
    if (!T.inView(b)) return '券の帯が画面の中にない';
    var big = foot(ctx).querySelector('[data-primary]').getBoundingClientRect();
    if (big.height > 57) return 'ボタンが高くなり、券の帯の場所がほかの抽選とずれる（' + big.height + 'px）';
    var gap = big.top - b.getBoundingClientRect().bottom;
    if (gap < 0 || gap > 12) return '券の帯が、ボタンのすぐ上にない（' + gap + 'px）';
    return same('券', n.textContent, String(count)) || same('券の印', b.getAttribute('data-tickets'), String(count)) ||
      same('券の文', text(b, '.dr-tickets-now'), '引き直し券 のこり ' + count + '枚');
  }
  // 演出の途中：券は払ったあとの数のまま。ふえた分・使ったあとの枚数・理由・一覧のひと言が、まだどこにもない（字も属性も）
  function secretProblem(ctx) {
    if (ctx.root.querySelector('.dr-gain, [data-gain], [data-why], .dr-after, [data-use], [data-redraw="all"]')) return '演出中に、ふえた券か、引き直しの数・理由が出ている';
    if (ctx.root.querySelector('.dr-op:not(.dim), [aria-current="true"]')) return '演出中に、一覧で当たりが分かる';
    if (ctx.root.querySelector('.dr-opts .dr-luck, .dr-verdict, .dr-row.wait .dr-luck, .dr-tile.wait .dr-luck')) return '演出中に、ひと言が出ている';
    var from = band(ctx) && band(ctx).querySelector('[data-from]');
    if (from && from.getAttribute('data-from') !== String(drawnNow().tickets.before)) return '券の前の数が、引く前の数でない';
    return bandProblem(ctx, drawnNow().tickets.after);
  }
  // 引き直せるときは、使ったあとの枚数「12→11」がどの抽選でも1か所に見える（全体を引き直す抽選はボタンの中、1つずつの抽選は帯。券がふえた直後も）
  function useProblem(ctx) {
    var v = T.view();
    var r = v.draw.redraw;
    var list = T.all(foot(ctx), '.dr-after, [data-use]');
    if (r.after === null) return list.length ? '引き直せないのに、使ったあとの枚数がある' : null;
    if (list.length !== 1) return '使ったあとの枚数が ' + list.length + 'か所';
    var n = list[0].querySelector('.fitn-in') || list[0];
    var change = v.tickets + '→' + r.after;
    if (list[0].hasAttribute('data-use') ? n.textContent !== r.cost + '枚使う ' + change : n.textContent !== change) return '使ったあとの枚数が「' + n.textContent + '」（view は ' + change + '）';
    var a = n.getBoundingClientRect();
    var box = list[0].getBoundingClientRect();
    if (!T.inView(n) || a.right > box.right + 1 || a.left < box.left - 1) return '使ったあとの枚数が切れる';
    if (a.width / n.offsetWidth < 0.7) return '使ったあとの枚数を詰めすぎ';
    return hitText([n], T.all(foot(ctx), '.dr-tickets-now, .dr-gain b, .dr-gain-why .fitn-in, .dr-first > span:not(.dr-use)'), '使ったあとの枚数');
  }
  // nodes の字・地の実際の矩形が、others のどれかと重なっていたら、その組を言う（1px までは、字の上下の余白どうしの触れ合い）
  function rectsOf(n) {
    var g = document.createRange();
    g.selectNodeContents(n);
    var own = getComputedStyle(n).backgroundColor === 'rgba(0, 0, 0, 0)' ? [] : [n.getBoundingClientRect()];
    return own.concat(Array.prototype.slice.call(g.getClientRects())).filter(function (r) { return r.width > 0 && r.height > 0; });
  }
  function hitText(nodes, others, what) {
    return first(nodes, function (n) {
      var mine = rectsOf(n);
      return first(others, function (o) {
        return rectsOf(o).some(function (q) {
          return mine.some(function (r) { return Math.min(r.right, q.right) - Math.max(r.left, q.left) > 1 && Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top) > 1; });
        }) ? what + 'が「' + o.textContent + '」に重なる' : null;
      });
    });
  }
  // 珍しさのひと言は config の1か所の字
  function luckProblem(box, x) {
    var n = box && box.querySelector('.dr-luck');
    return n ? same('ひと言', n.textContent, Dopa.config.gacha.texts.luck[x.rarity]) || same('ひと言の色', n.getAttribute('data-luck'), x.rarity) : (x.name || '') + ' のひと言がない';
  }
  // 回っている画面から、結果が分からないか（見出し・一覧・券・ボタン）
  function leakProblem(ctx) {
    if (T.view().tiles) return tileLeak(ctx);
    if (!T.view().wheel) return castLeak(ctx);
    var options = T.view().wheel.options.map(function (x) { return Object.assign({}, x, { hit: false }); });
    return same('見出し', text(ctx.root, '.dr-title'), 'どれに止まる？') || secretProblem(ctx) ||
      wordLeak(ctx) || wheelProblem(ctx.root, options) || stopProblem(ctx, '止める');
  }
  // 回っている画面のどこにも、ひと言の字がない
  function wordLeak(ctx) {
    var t = ctx.root.querySelector('.dr').innerHTML;
    return first(Object.keys(Dopa.config.gacha.texts.luck), function (k) { var w = Dopa.config.gacha.texts.luck[k]; return t.indexOf(w) >= 0 ? '回っているのに「' + w + '」がある' : null; });
  }
  // まだ決まっていない行：薄い色で、中身は顔の「？」・場所の名前・合う人だけ（引く前も、途中も、同じ形）
  function waitProblem(row, r) {
    if (!row || !row.classList.contains('wait')) return r.label + ' の行が、薄い色でない';
    if (row.className.replace(/ (wait|lit)\b/g, '') !== 'dr-row' || row.hasAttribute('data-cast')) return r.label + ' の行の印が先に出ている（' + row.className + '）';
    return same(r.label + ' の行の中身', row.textContent, '？' + r.label + r.note);
  }
  // 歌手の演出の途中の画面から、まだ決まっていない組が分からないか（字も属性も）。forecast：引き直す前に出ていた見込み
  function castLeak(ctx, forecast) {
    var v = T.view();
    var d = drawnNow();
    var root = ctx.root;
    var html = root.innerHTML;
    var bad = first(v.lineup.rows, function (r) {
      if (d.at !== null && r.at !== d.at) return null;
      var row = root.querySelector('.dr-row[data-at="' + r.at + '"]');
      var open = row && !row.classList.contains('wait');
      if (open) return row.getAttribute('data-cast') === r.singerId ? null : r.label + ' の行の歌手が違う';
      var wait = waitProblem(row, r);
      if (wait || root.querySelector('.dr-cut [data-sname="' + r.singerId + '"]') || r.singerId === v.lineup.pickupId) return wait;
      var s = T.findBy(v.singers, 'id', r.singerId);
      return html.indexOf(s.name) >= 0 || html.indexOf('"' + s.id + '"') >= 0 ? 'まだ決まっていない' + r.label + 'の歌手（' + s.name + '）が画面にある' : null;
    });
    if (bad) return bad;
    if (d.at === null && root.querySelector('[data-forecast], [data-goal], [data-count], [data-pity], [data-promise]')) return '8組が決まる前に、結論・見込み・当たりの数・約束・あと何回が出ている';
    if (forecast && text(root, '[data-forecast]') !== forecast) return '引き直しの途中の見込みが ' + text(root, '[data-forecast]') + '（前は ' + forecast + '）';
    var lucks = root.querySelectorAll('.dr-row .dr-luck');
    if (lucks.length > 1) return 'ひと言が ' + lucks.length + '行に出ている';
    return secretProblem(ctx) || (root.querySelector('.dr-delta') ? '途中で、上がった・下がったが出ている' : null) ||
      stopProblem(ctx, d.at === null ? '全部開く' : 'すぐ見る');
  }
  // 演出中のボタンは1つで、文は D-123 のとおり
  function stopProblem(ctx, label) {
    var list = foot(ctx).querySelectorAll('button');
    if (list.length !== 1 || !list[0].hasAttribute('data-primary') || !list[0].hasAttribute('data-stop')) return '演出中のボタンが1つになっていない';
    return same('演出中のボタン', list[0].textContent, label);
  }
  // 司会・演出・特別ゲストの一覧の1組が view と同じか。open：札で見せていて一覧に出さない id。secret：まだ当たりを見せない（どの行も同じ形）
  function poolProblem(ol, group, open, secret) {
    var items = group.items.filter(function (x) { return open.indexOf(x.id) < 0; });
    if (!ol) return group.label + 'の一覧がない';
    if (ol.children.length !== items.length) return group.label + 'の一覧が ' + ol.children.length + '行（' + items.length + '）';
    var done = !secret && items.some(function (x) { return x.hit; });
    return first(items, function (x, i) {
      var li = ol.children[i];
      var hit = done && x.hit;
      var body = x.face ? (x.ability || '') + x.text : x.text;
      return same((i + 1) + '行目', li.getAttribute('data-pool'), x.id) || same(x.name + ' の名前', text(li, 'strong'), x.name) || same(x.name + ' の珍しさ', text(li, '.dr-bd'), x.rarity) ||
        same(x.name + ' の効き目', text(li, '.dr-op-text'), body) || same(x.name + ' の肩書き', text(li, '.dr-op-job'), x.job) || same(x.name + ' の顔', !!li.querySelector('.sface'), !!x.face) ||
        same(x.name + ' の行の形', secret ? li.className.replace(' lit', '') : li.className, 'dr-op r-' + x.rarity + (hit ? ' hit' : ' dim')) || same(x.name + ' の当たりの印', li.getAttribute('aria-current'), hit ? 'true' : null) ||
        (hit ? luckProblem(li, x) : li.querySelector('.dr-luck') ? x.name + ' は当たっていないのに、ひと言がある' : null);
    });
  }
  // 演出の途中の一覧：司会の12人と、演出の3枚の下。いま引いているものも抜けずに並び、どの行も同じ薄い色（光は1行だけ）
  function poolLeak(ctx, d) {
    var v = T.view();
    if (v.phase === 'host') return ctx.root.querySelectorAll('.dr-op.lit').length > 1 ? '2行が光っている' : poolProblem(ctx.root.querySelector('.pool-host'), v.pool[0], [], true);
    if (!ctx.root.querySelector('.dr-tilebox')) return '3枚の札がない';
    var open = d.at === null ? [] : v.tiles.filter(function (t) { return t.at !== d.at; }).map(function (t) { return t.id; });
    return first(v.pool, function (g) { return poolProblem(ctx.root.querySelector('.pool-' + g.key), g, open, true); });
  }
  // 司会・演出の途中の画面から、まだ開いていないものが分からないか。全部の候補の名前が並ぶ所（.dr-pool）は、当たりが分からないことを poolLeak で見て、
  // ほかの所には名前がどこにもないことを見る。forecast：引き直す前の見込み
  function tileLeak(ctx, forecast) {
    var v = T.view();
    var d = drawnNow();
    var host = v.phase === 'host';
    var copy = ctx.root.querySelector('.dr').cloneNode(true);
    T.all(copy, '.dr-pool').forEach(function (n) { n.remove(); });
    var cut = copy.querySelector('.dr-cut');
    var cutText = cut ? cut.textContent : '';
    if (cut) cut.remove();
    if (copy.querySelector('.dr-headline.won')) return '司会の見出しが先に出ている';
    var bad = poolLeak(ctx, d) || first(v.tiles, function (t) {
      var box = copy.querySelector('.dr-tile[data-at="' + t.at + '"]');
      if (!host && d.at !== null && t.at !== d.at) return box && text(box, '.dr-tile-name') === t.name ? null : t.name + ' の札が変わった';
      if (box && !box.classList.contains('wait')) return text(box, '.dr-tile-name') === t.name ? null : '開いた札の名前が違う';
      if (cutText.indexOf(t.name) >= 0) return null; // いまカットインで見せている
      if (box && (box.querySelector('.dr-bd') || / r-/.test(box.className) || box.hasAttribute('data-tile'))) return t.name + ' の札の印が先に出ている';
      var twin = v.tiles.some(function (x) { return x !== t && x.name === t.name; });
      return !twin && copy.innerHTML.indexOf(t.name) >= 0 ? 'まだ開いていない「' + t.name + '」が画面にある' : null;
    });
    if (bad) return bad;
    if (!host && d.at === null && copy.querySelector('[data-forecast]') && !copy.querySelector('[data-mean]')) return '決まる前に、決まったあとの見込みが出ている';
    if (forecast && text(copy, '[data-forecast]') !== forecast) return '引き直しの途中の見込みが ' + text(copy, '[data-forecast]') + '（前は ' + forecast + '）';
    return secretProblem(ctx) || (copy.querySelector('.dr-delta') ? '途中で、上がった・下がったが出ている' : null) ||
      stopProblem(ctx, host || d.at !== null ? 'すぐ見る' : '全部開く');
  }
  // 引いたばかりの行・札がはねる動き（dr-pop。0.3秒）を終わりまで進める。はねている途中の大きさを、位置として測らないため。
  // ほかの動きは止めない。at を渡すと、その場所だけ（ほかの行・札がはねたら、位置のずれとして見つかる）
  function settlePop(ctx, at) {
    T.all(ctx.root, '.dr-row, .dr-tile').forEach(function (n) {
      if (at !== undefined && n.getAttribute('data-at') !== at) return;
      n.getAnimations().forEach(function (a) { if (a.animationName === 'dr-pop') a.finish(); });
    });
  }
  // 演出を本物と同じ道で動かす（動きを減らす設定・見本でも）。求めた音と振動は、鳴らさずに fn の引数の配列に入れる。
  // 演出の記録（ui.motion.log）も、終わったら前の中身に戻す（配列は fx.js が持つので、入れ替えずに中身を戻す）
  function withMotion(fn) {
    var live = ui.motion.live();
    var reduced = ui.motion.reduced;
    var asked = [];
    var keep = { cue: ui.sound.cue, buzz: ui.vibe.buzz, tick: ui.vibe.tick, log: ui.motion.log.slice() };
    ui.sound.cue = function (name) { asked.push(name); return { stop: function () {} }; };
    ui.vibe.buzz = function (name) { asked.push('振動:' + name); return false; };
    ui.vibe.tick = function () { return false; };
    ui.motion.live(true);
    ui.motion.reduced = function () { return false; };
    try {
      return fn(asked);
    } finally {
      ui.draw.play.cancel();
      ui.sound.cue = keep.cue;
      ui.vibe.buzz = keep.buzz;
      ui.vibe.tick = keep.tick;
      ui.motion.reduced = reduced;
      ui.motion.live(live);
      ui.motion.log.length = 0;
      ui.motion.log.push.apply(ui.motion.log, keep.log);
    }
  }

  // 円の場所と大きさ・券の帯の場所（送っていない位置で）
  function wheelPlace(ctx) {
    var r = ctx.root.querySelector('.dr-wheel').getBoundingClientRect();
    return [r.top + ctx.root.querySelector('.dr-main').scrollTop, r.width, band(ctx).getBoundingClientRect().top].map(Math.round).join('/');
  }
  // 確率・効き目の一覧（ルーレット）が view と同じか
  function wheelProblem(root, options, sameChance) {
    var rows = T.all(root, '.dr-opts > li');
    var slices = T.all(root, '[data-slice]');
    if (rows.length !== options.length || slices.length !== options.length) return '一覧 ' + rows.length + '行・円 ' + slices.length + '区切り（view は ' + options.length + '）';
    var sum = options.reduce(function (a, x) { return a + x.chance; }, 0);
    return first(options, function (x, i) {
      var li = rows[i];
      if (li.getAttribute('data-option') !== x.id || slices[i].getAttribute('data-slice') !== x.id) return (i + 1) + '番目の並びが違う';
      if (!T.shown(li)) return x.name + ' の行が見えない';
      var deg = Number(slices[i].getAttribute('data-deg'));
      if (Math.abs(deg - (x.chance / sum) * 360) > 0.02) return x.name + ' の区切りが ' + deg + '度（' + x.chance + '%）';
      return same(x.name + ' の名前', text(li, 'strong'), x.name) ||
        same(x.name + ' の %', text(li, '.dr-op-chance'), (sameChance ? sameChance[i] : x.chance) + '%') ||
        same(x.name + ' の効き目', text(li, '.dr-op-text'), x.text) ||
        same(x.name + ' の珍しさ', text(li, '.dr-bd'), x.rarity) ||
        same(x.name + ' の空気の印', !!li.querySelector('.dr-air'), !!x.airFits) ||
        (x.hit ? luckProblem(li, x) : li.querySelector('.dr-luck') ? x.name + ' は当たっていないのに、ひと言がある' : null) ||
        same(x.name + ' の当たりの印', li.classList.contains('hit'), !!x.hit);
    });
  }

  SCREENS.forEach(function (screen) {
    // 完了条件2：どの抽選にも同じ形で、6段・券・主ボタン・確率
    ui.registerSelfTest(screen + '：いまどこか（6段）・目標・引き直し券・「出る確率」が view と同じで、いつも画面の中にある', function (ctx) {
      var v = T.view();
      var li = T.all(ctx.root, '.dr-steps > li');
      if (li.length !== v.steps.length) return '段が ' + li.length + '（view は ' + v.steps.length + '）';
      var bad = first(v.steps, function (s, i) { return same('段', li[i].textContent + ':' + li[i].getAttribute('data-state'), s.label + ':' + s.state); }) ||
        bandProblem(ctx, playing(ctx) ? drawnNow().tickets.after : v.tickets) ||
        same('目標', text(ctx.root, '.dr-target'), '目標 ' + ui.fmt.rating(v.target));
      if (bad) return bad;
      var parts = [ctx.root.querySelector('.dr-steps'), ctx.root.querySelector('[data-odds]'), foot(ctx).querySelector('[data-primary]')];
      return first(parts, function (n) { return n && T.inView(n) ? null : '見えない部品がある'; }) || { ok: true, detail: '券 ' + v.tickets + '枚' };
    }, { screen: screen });

    // 完了条件2・4：出ている操作が actions() と同じ
    ui.registerSelfTest(screen + '：押せるボタンが actions() と同じ（引く前は大きな「引く」1つ、引いたあとは「次へ」と「引き直す」。引き直せないときは理由が出る）', function (ctx) {
      var v = T.view();
      var f = foot(ctx);
      var big = f.querySelectorAll('[data-primary]');
      if (big.length !== 1) return '主ボタンが ' + big.length + '個';
      if (big[0].getBoundingClientRect().height < 55) return '主ボタンの高さが足りない';
      if (playing(ctx)) return leakProblem(ctx) || { ok: true, detail: '演出の途中（' + big[0].textContent + '）' };
      var re = T.all(ctx.root, '[data-redraw]');
      if (v.draw.stage === 'ready') {
        if (!big[0].hasAttribute('data-draw')) return '主ボタンが「引く」でない';
        if (re.length || f.querySelectorAll('button').length !== 1) return '引く前に、ほかのボタンがある';
        var art = ctx.root.querySelector('[data-pull]');
        if (!!art !== !!v.wheel || (art && !T.shown(art))) return '引く前に押せる円が、ルーレットだけにない';
        return { ok: true, detail: big[0].textContent };
      }
      if (!big[0].hasAttribute('data-next')) return '主ボタンが「次へ」でない';
      var want = actionsOf('redraw').map(function (a) { return a.at === undefined ? 'all' : String(a.at); }).sort().join(',');
      var got = re.filter(function (b) { return !b.disabled; }).map(function (b) { return b.getAttribute('data-redraw'); }).sort().join(',');
      if (got !== want) return '押せる「引き直す」が ' + (got || 'なし') + '（actions は ' + (want || 'なし') + '）';
      if (!re.length) return '「引き直す」がない';
      var bad = same('引き直せない理由', text(f, '[data-why]'), v.draw.redraw.why);
      if (bad) return bad;
      var back = v.wheel ? v.wheel.options.filter(function (x) { return x.hit; })[0].tickets || 0 : 0;
      var costText = v.draw.redraw.why || (v.draw.redraw.cost - back) + '枚使う' + (back ? '＋もらった' + back + '枚を返す' : '') + v.tickets + '→' + v.draw.redraw.after;
      if (re[0].getAttribute('data-redraw') === 'all' && re[0].textContent !== '引き直す' + costText) return '引き直しの枚数が違う（' + re[0].textContent + '）';
      return { ok: true, detail: big[0].textContent + '・引き直し ' + (got || '不可（' + v.draw.redraw.why + '）') };
    }, { screen: screen });

    // 完了条件5：二度押し
    ui.registerSelfTest(screen + '：引き直せるときは、使ったあとの枚数が1か所に見える（引き直したあと・券がふえた直後も。ほかの字に重ならない）', function (ctx) {
      if (playing(ctx)) return secretProblem(ctx) || { ok: true, detail: '演出の途中（出さない）' };
      var bad = useProblem(ctx);
      if (bad) return bad;
      return onCopy(ctx, function () {
        ui.singerInfo.close();
        ui.singerInfo.endGuard();
        var said = [];
        for (var i = 0; i < 6; i++) {
          var a = ui.findAction('draw') || ui.findAction('redraw');
          if (!a) break;
          ui.run(a);
          bad = useProblem(ctx);
          if (bad) return bad;
          said.push(T.view().tickets + '→' + T.view().draw.redraw.after + (band(ctx).querySelector('.dr-gain') ? '（ふえた）' : ''));
        }
        return { ok: true, detail: said.join('・') || '引き直せない' };
      });
    }, { screen: screen });

    ui.registerSelfTest(screen + '：二度押しの2回目は受けない（引く・引き直す・次へ。券は1回ぶんだけ減り、守りが明ければ押せる）', function (ctx) {
      return onCopy(ctx, function () {
        ui.singerInfo.close();
        var v = T.view();
        var phase = ui.app.state.phase;
        var guard = ui.notice.tapGuardMs;
        ui.show(phase);
        if (v.draw.stage === 'ready') {
          var s0 = T.stateText();
          var art = ctx.root.querySelector('[data-pull]');
          tapAfter(foot(ctx).querySelector('[data-draw]'), guard - 1);
          if (art) tapAfter(art, 1);
          if (T.stateText() !== s0) return '開いてすぐのタップで引けた';
          tapAfter(foot(ctx).querySelector('[data-draw]'), guard);
          if (T.view().draw.stage !== 'done') return '「引く」で引けない';
        }
        // 引いた直後：同じ場所の次へ・引き直しに当たらない
        ui.show(phase);
        var s1 = T.stateText();
        T.all(ctx.root, '[data-redraw], [data-next]').forEach(function (b) { if (b.isConnected && !b.disabled) tapAfter(b, guard - 1); });
        if (T.stateText() !== s1) return '引いてすぐのタップが、次へ・引き直しに届いた';
        var done = '引く';
        var b0 = ctx.root.querySelector('[data-redraw]:not(:disabled)');
        if (b0) {
          var at = b0.getAttribute('data-redraw');
          var before = T.view();
          tapAfter(b0, guard);
          var after = T.view();
          var drawn = ui.app.events.filter(function (e) { return e.type === 'drawn'; })[0];
          if (!drawn) return '引き直しのイベントがない';
          // スポンサーは、もらった券を返して引き、新しいぶんがふえる（drawn のあとの ticketsChanged）
          var paid = drawn.tickets.before - drawn.tickets.after;
          if (drawn.tickets.before !== before.tickets || paid !== before.draw.redraw.cost) return '券が ' + drawn.tickets.before + ' → ' + drawn.tickets.after + '（1回 ' + before.draw.redraw.cost + '枚）';
          var s2 = T.stateText();
          var again = ctx.root.querySelector('[data-redraw="' + at + '"]:not(:disabled)');
          if (again) tapAfter(again, 1);
          if (T.stateText() !== s2) return '引き直しの2回目で、もう1回引いた';
          done += '・引き直す（券 ' + before.tickets + '→' + after.tickets + '）';
        }
        tapAfter(ctx.root.querySelector('[data-next]'), guard);
        return ui.app.state.phase !== phase ? { ok: true, detail: done + '・次へ' } : '「次へ」で進まない';
      });
    }, { screen: screen });

    // 完了条件6：出る確率のシート
    ui.registerSelfTest(screen + '：「出る確率」のシートの数・名前・文が view.oddsTable と同じで、横にはみ出さない', function (ctx) {
      var t = T.view().oddsTable;
      var had = ctx.root.querySelector('[data-sheet-wrap="odds"]');
      var other = had ? null : ui.singerInfo.openId();
      var w = had || ui.singerInfo.open('odds');
      try {
        if (!w || !w.querySelector('[data-sheet="odds"]')) return 'シートが開かない';
        var groups = T.all(w, '[data-odds-group]');
        if (groups.length !== t.groups.length) return '組が ' + groups.length + '（view は ' + t.groups.length + '）';
        var n = 0;
        var bad = first(t.groups, function (g, i) {
          var rows = T.all(groups[i], '.dr-odd-line');
          if (rows.length !== g.items.length) return g.label + ' が ' + rows.length + '行（view は ' + g.items.length + '）';
          return same('組の名前', text(groups[i], 'h4'), g.label) ||
            first(g.rates || [], function (r) {
              n++;
              var box = groups[i].querySelector('[data-rate="' + r.rarity + '"]');
              return box ? same(g.label + ' の ' + r.rarity, text(box, 'dd'), r.chance + '%') : r.rarity + ' がない';
            }) ||
            first(g.items, function (x, k) {
              n++;
              return same(x.id + ' の名前', text(rows[k], 'strong'), x.name) || same(x.name + ' の文', text(rows[k], '.dr-odd-main > span'), x.text) ||
                same(x.name + ' の %', text(rows[k], '[data-chance]'), x.chance === null ? null : x.chance + '%') || same(x.name + ' の珍しさ', text(rows[k], '.dr-bd'), x.rarity);
            });
        });
        if (bad) return bad;
        var notes = T.all(w, '.dr-odd-notes > li').map(function (x) { return x.textContent; }).join('|');
        if (notes !== t.notes.join('|')) return '決まりの文が違う';
        var body = w.querySelector('.sg-body');
        if (body.scrollWidth > body.clientWidth + 1) return '横にはみ出す';
        return { ok: true, detail: '数 ' + n + '個・決まり ' + t.notes.length + '行' };
      } finally {
        if (!had) ui.singerInfo.close();
        if (other) ui.singerInfo.open(other);
      }
    }, { screen: screen });
  });

  // 完了条件3・6：ルーレット
  ['plan', 'sponsor'].forEach(function (screen) {
    ui.registerSelfTest(screen + '：円の区切りと一覧が view.wheel と同じで、当たりは印の下に来る', function (ctx) {
      if (playing(ctx)) return leakProblem(ctx) || { ok: true, detail: '回っている途中' };
      var options = T.view().wheel.options;
      var bad = wheelProblem(ctx.root, options);
      if (bad) return bad;
      var hit = options.filter(function (x) { return x.hit; })[0];
      var turn = Number(ctx.root.querySelector('.dr-turn').getAttribute('data-turn'));
      if (!hit) return turn === 0 ? { ok: true, detail: '引く前 ' + options.length + '個' } : '引く前に円が回っている';
      bad = underPin(options, turn);
      if (bad) return bad;
      bad = luckProblem(ctx.root.querySelector('.dr-verdict'), hit) || same('大きいひと言の珍しさ', text(ctx.root, '.dr-verdict .dr-bd'), hit.rarity);
      if (bad) return bad;
      return { ok: true, detail: '当たり ' + hit.name + '・残り ' + (options.length - 1) + '個も出ている' };
    }, { screen: screen });

    ui.registerSelfTest(screen + '：引いても引き直しても画面は変わらず、全部の候補が残り、% は最初の数のまま', function (ctx) {
      return onCopy(ctx, function () {
        ui.show(screen);
        var chance = T.view().wheel.options.map(function (x) { return x.chance; });
        if (T.view().draw.stage === 'ready') ui.run(ui.findAction('draw'));
        var seen = [];
        for (var i = 0; i < 3; i++) {
          if (ctx.root.getAttribute('data-screen') !== screen) return '画面が変わった';
          var options = T.view().wheel.options;
          var bad = wheelProblem(ctx.root, options, chance);
          if (bad) return bad;
          seen.push(options.filter(function (x) { return x.hit; })[0].name);
          var a = ui.findAction('redraw');
          if (!a) break;
          ui.run(a);
        }
        return { ok: true, detail: seen.join(' → ') };
      });
    }, { screen: screen });
  });

  // T-808：回る → 止める → 結果（引く・引き直す）。時刻はタップに書いた時刻で作り、待たない
  ['plan', 'sponsor'].forEach(function (screen) {
    ui.registerSelfTest(screen + '：回っているあいだは結果が分からず、止める（画面のどこでも）ですぐ結果になる。どの二度押しも次へ・引き直しに届かない', function (ctx) {
      return onCopy(ctx, function () {
        return withMotion(function (asked) {
          var guard = ui.notice.tapGuardMs;
          var P = ui.draw.play;
          var names = [];
          ui.show(screen);
          for (var i = 0; i < 3; i++) {
            var b = ctx.root.querySelector(T.view().draw.stage === 'ready' ? '[data-draw]' : '[data-redraw]:not(:disabled)');
            if (!b) break;
            tapAfter(b, guard);
            var state = T.stateText();
            if (!P.on() || !playing(ctx)) return '押しても回らない';
            var bad = leakProblem(ctx);
            if (bad) return bad;
            if (ctx.root.querySelector('.screen').getAttribute('data-fx') !== 'draw:' + screen) return 'data-fx がない';
            // 「回す」の二度押しでは止まらない。守りが明けたら、ボタンでも一覧でも止まる
            tapAfter(foot(ctx).querySelector('[data-stop]'), guard - 1);
            if (!P.on()) return '「回す」の二度押しで止まった';
            if (asked.indexOf('stop') >= 0) return '止まる前に、止まった音が鳴る';
            var place = wheelPlace(ctx);
            tapAfter(i % 2 ? ctx.root.querySelector('.dr-op') : foot(ctx).querySelector('[data-stop]'), guard);
            if (P.on() || playing(ctx)) return '押しても止まらない';
            if (wheelPlace(ctx) !== place) return '止まったら円が動いた（' + place + ' → ' + wheelPlace(ctx) + '）';
            if (asked.filter(function (x) { return x === 'stop'; }).length !== 1 || asked.join().split('振動:').length !== 2) return '止まった音と振動が1回でない（' + asked.join('・') + '）';
            asked.length = 0;
            var options = T.view().wheel.options;
            var hit = options.filter(function (x) { return x.hit; })[0];
            bad = wheelProblem(ctx.root, options) || underPin(options, Number(ctx.root.querySelector('.dr-turn').getAttribute('data-turn')));
            if (bad) return bad;
            if (text(ctx.root, '.dr-title').indexOf(hit.name) < 0) return '見出しに ' + hit.name + ' がない';
            // 「止める」の二度押し
            T.all(ctx.root, '[data-redraw], [data-next]').forEach(function (n) { if (n.isConnected && !n.disabled) tapAfter(n, guard - 1); });
            if (T.stateText() !== state) return '「止める」の二度押しが、次へ・引き直しに届いた';
            names.push(hit.name);
          }
          // 途中で離れて戻ると、結果の画面になる
          var a = ui.findAction('redraw');
          if (a) {
            ui.run(a);
            ui.show('title');
            if (P.on()) return '画面を離れても回っている';
            ui.show(screen);
            if (P.on() || playing(ctx)) return '戻ったら回ったまま';
          }
          return { ok: true, detail: names.join(' → ') || '引き直せない（見ない）' };
        });
      });
    }, { screen: screen });

    ui.registerSelfTest(screen + '：円はどの候補でも、どの向きから回っても、当たりの上で止まり、止まったあとは動かない', function () {
      var options = T.view().wheel.options;
      var n = 0;
      return first(options, function (x, i) {
        var list = options.map(function (o, k) { return Object.assign({}, o, { hit: k === i }); });
        return first([0, -40.5, -181, -359.9], function (from) {
          return first([-0.35, 0, 0.35], function (lean) {
            var turn = ui.draw.turnOf(list, lean);
            var r = ui.draw.roll(list, from, turn);
            var last = from;
            for (var ms = 0; ms <= r.ms; ms += 50) {
              if (r.at(ms) < last - 1e-9) return x.name + '：逆に回る';
              last = r.at(ms);
            }
            n++;
            var off = ((r.at(r.ms) - turn) % 360 + 360) % 360;
            if (Math.min(off, 360 - off) > 0.01) return x.name + '：止まる向きが結果の画面と違う';
            if (r.passed(r.ms) < 5 * options.length) return x.name + '：越えた区切りが ' + r.passed(r.ms);
            return underPin(list, r.at(r.ms));
          });
        });
      }) || { ok: true, detail: n + '通り' };
    }, { screen: screen });

    // D-120 (2)
    ui.registerSelfTest(screen + '：引いたあとの見出しが隠れず、当たりの行が見える（低い画面でも）', function (ctx) {
      if (T.view().draw.stage === 'ready' || playing(ctx)) return { ok: true, detail: '引いたあとではない' };
      var h = ctx.root.querySelector('.dr-headline').getBoundingClientRect();
      var head = ctx.root.querySelector('.dr-head').getBoundingClientRect();
      var box = ctx.root.querySelector('.dr-main').getBoundingClientRect();
      var row = ctx.root.querySelector('.dr-op.hit').getBoundingClientRect();
      if (h.top < head.bottom - 1 || h.bottom > box.top + 1) return '見出しが隠れる';
      if (row.top < box.top - 1 || row.bottom > box.bottom + 1) return '当たりの行が見えない';
      return { ok: true, detail: '円 ' + Math.round(ctx.root.querySelector('.dr-wheel').getBoundingClientRect().width) + 'px・送り ' + ctx.root.querySelector('.dr-main').scrollTop + 'px' };
    }, { screen: screen });
  });

  // T-818：券が動いたら、前の数から後の数へ。ふえたら枚数と、だれの何でふえたか
  SCREENS.forEach(function (screen) {
    ui.registerSelfTest(screen + '：引き直し券は引く前もあともボタンのすぐ上。動いたら前の数から後の数へ動き、ふえた枚数と理由が出る（動きを減らす設定では動かない）', function (ctx) {
      var gainProblem = function () {
        var e = ui.app.events.filter(function (x) { return x.type === 'ticketsChanged'; })[0];
        var g = band(ctx).querySelector('.dr-gain');
        if (!e) return g ? 'ふえていないのに「' + g.textContent + '」' : null;
        var v = T.view();
        var who = e.why === 'sponsor' ? v.wheel.options.filter(function (x) { return x.hit; })[0].name : T.findBy(v.singers, 'id', e.singerIds[0]).name;
        if (!g || text(g, 'b') !== '+' + (e.after - e.before) + '枚' || text(g, '.dr-gain-why').indexOf(who) !== 0) return 'ふえた枚数か理由が違う（' + (g && g.textContent) + '）';
        return first(T.all(g, '.fitn-in'), function (n) { return n.getBoundingClientRect().width / n.offsetWidth < 0.7 ? '理由を詰めすぎ' : null; });
      };
      if (!playing(ctx) && gainProblem()) return gainProblem();
      return onCopy(ctx, function () {
        return withMotion(function () {
          var said = [];
          ui.show(screen);
          for (var i = 0; i < 4; i++) {
            var b = ctx.root.querySelector(T.view().draw.stage === 'ready' ? '[data-draw]' : '[data-redraw]:not(:disabled)');
            if (!b) break;
            tapAfter(b, ui.notice.tapGuardMs);
            var d = drawnNow();
            var bad = secretProblem(ctx);
            if (bad) return bad;
            if (d.tickets.before !== d.tickets.after && !band(ctx).querySelector('[data-from="' + d.tickets.before + '"]')) return '使った券の数が動かない';
            ui.draw.play.stop();
            bad = gainProblem() || bandProblem(ctx, T.view().tickets);
            if (bad) return bad;
            var from = band(ctx).querySelector('[data-from]');
            var gained = T.view().tickets - d.tickets.after;
            if (from ? from.getAttribute('data-from') !== String(d.tickets.after) : gained) return 'ふえた券の数が動かない';
            if (gained) said.push('+' + gained);
          }
          ui.motion.reduced = function () { return true; };
          var a = ui.findAction('redraw');
          if (a) ui.run(a);
          if (window.getComputedStyle(band(ctx).querySelector('.dr-tickets-now')).animationName !== 'none' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return '動きを減らす設定で動く';
          return { ok: true, detail: said.join('・') || 'ふえない' };
        });
      });
    }, { screen: screen });
  });


  // T-819：引く前もあとも12人の一覧。当たった行だけが光り、送らずに見える
  function hostProblem(ctx) {
    var v = T.view();
    var bad = poolProblem(ctx.root.querySelector('.pool-host'), v.pool[0], [], false);
    if (bad || v.draw.stage === 'ready') return bad;
    var h = v.tiles[0];
    var rows = ctx.root.querySelectorAll('.dr-op.hit');
    if (rows.length !== 1 || rows[0].getAttribute('data-pool') !== h.id) return '光っている行が ' + h.name + ' でない';
    var row = rows[0].getBoundingClientRect();
    var box = ctx.root.querySelector('.dr-main').getBoundingClientRect();
    if (row.top < box.top - 0.5 || row.bottom > box.bottom + 0.5) return h.name + ' の行が、送らないと見えない';
    if (first(T.all(rows[0], 'strong, b, .dr-op-job, .dr-op-text span'), function (n) { var r = n.getBoundingClientRect(); return r.right > row.right + 0.5 ? '切れる' : null; })) return h.name + ' の行の字が切れる';
    if (!T.inView(ctx.root.querySelector('.dr-headline'))) return '見出しが見えない';
    return luckProblem(ctx.root.querySelector('.dr-verdict'), h) || same('大きいひと言の珍しさ', text(ctx.root, '.dr-verdict .dr-bd'), h.rarity) || same('見出し', text(ctx.root, '.dr-title'), '司会は「' + h.name + '」');
  }
  ui.registerSelfTest('host：12人の一覧（珍しい順。印・顔・名前・肩書き・能力）が view と同じ。引いたあとは見出しがその人で、その行だけが光って見える', function (ctx) {
    var v = T.view();
    if (playing(ctx)) return tileLeak(ctx) || { ok: true, detail: '演出の途中' };
    var order = v.pool[0].items.map(function (x) { return ['SSR', 'SR', 'R', 'N'].indexOf(x.rarity); });
    if (order.join() !== order.slice().sort().join()) return '珍しい順に並んでいない';
    return hostProblem(ctx) || { ok: true, detail: v.draw.stage === 'ready' ? '引く前 ' + order.length + '人' : v.tiles[0].rarity + ' ' + v.tiles[0].name + '・送り ' + Math.round(ctx.root.querySelector('.dr-main').scrollTop) + 'px' };
  }, { screen: 'host' });

  ui.registerSelfTest('host：12人のだれが当たっても、その行が送らずに見え、字が切れない', function (ctx) {
    return onCopy(ctx, function () {
      if (T.view().draw.stage === 'ready') ui.act(ui.findAction('draw'));
      var state = ui.app.state;
      return first(Dopa.config.plan.hosts, function (h) {
        ui.app.state = Object.assign({}, state, { choices: Object.assign({}, state.choices, { host: h.id }) });
        ui.show('host');
        return hostProblem(ctx);
      }) || { ok: true, detail: Dopa.config.plan.hosts.length + '人' };
    });
  }, { screen: 'host' });

  // 結論：大きい字は「届くか・あと何%」だけ。演出の平均を足した見込みなら、そう添える
  function goalProblem(ctx, f) {
    var g = ctx.root.querySelector('[data-goal]');
    if (!g) return '結論がない';
    if (parseFloat(getComputedStyle(g.querySelector('strong')).fontSize) < 18) return '結論の字が小さい';
    var delta = text(g, '.dr-delta') || '';
    return same('結論', g.textContent.slice(0, g.textContent.length - delta.length), f.reach ? '目標に届く見込み！' : '目標まで あと' + ui.fmt.rating(f.left)) ||
      same('見込み', text(ctx.root, '[data-forecast]'), ui.fmt.rating(f.average)) || same('演出の平均こみ', text(ctx.root, '[data-mean]'), f.stageMean === null ? null : '（演出の平均こみ）');
  }
  // 引く前の、今年の決まり4つ（ないものは出ない）
  function rulesProblem(ctx, v) {
    var box = ctx.root.querySelector('.dr-sum.rules');
    if (!box) return '今年の決まりがない';
    var host = T.findBy(Dopa.config.plan.hosts, 'id', v.policy.host.id);
    var pick = T.findBy(v.singers, 'id', v.lineup.pickupId);
    var p = v.lineup.promise;
    return first([v.policy.theme.text, host.short, Dopa.plan.textOf(host, 'text'), p ? '約束' + p.label + 'を' + p.need + '組' : '', pick ? '夏フェス1位' + pick.name : ''], function (t) { return box.textContent.indexOf(t) >= 0 ? null : '今年の決まりに「' + t + '」がない'; }) ||
      (!p && box.textContent.indexOf('約束') >= 0 ? '約束がないのに、約束と出ている' : null);
  }
  // 引き直すボタンの字：押せれば「引き直す／券1枚」、券がなければ「券が足りない」
  function redoProblem(box, v) {
    var b = box.querySelector('.dr-re');
    return b ? same('引き直すボタンの字', b.textContent, v.tickets < v.draw.redraw.cost ? '券が足りない' : '引き直す券' + v.draw.redraw.cost + '枚') : '引き直すボタンがない';
  }

  ui.registerSelfTest('cast：8行（ポジション・評価・合う合わない・珍しさ・名前・特殊能力・足される視聴率）と結論・見込み・当たりの数・約束・あと何回が view と同じ', function (ctx) {
    var v = T.view();
    var L = v.lineup;
    var rows = T.all(ctx.root, '.dr-row');
    if (playing(ctx)) return castLeak(ctx) || (ctx.root.querySelector('.dr.all') ? first(T.all(ctx.root, '.dr-re'), function (b) { return getComputedStyle(b).visibility === 'hidden' ? null : '8組の途中で、引き直すボタンが見えている'; }) : null) || { ok: true, detail: '演出の途中（決まった組 ' + T.all(ctx.root, '.dr-row:not(.wait)').length + '）' };
    if (rows.length !== L.rows.length) return rows.length + '行（view は ' + L.rows.length + '）';
    if (v.draw.stage === 'ready') return first(L.rows, function (r, i) { return waitProblem(rows[i], r); }) || rulesProblem(ctx, v) || { ok: true, detail: '引く前 ' + rows.length + '行' };
    var bad = first(L.rows, function (r, i) {
      var n = rows[i];
      var s = T.findBy(v.singers, 'id', r.singerId);
      var ab = text(n, '.dr-ab');
      return same('ポジション', text(n, '.dr-pos b'), r.label) || same(r.label + ' の向き', text(n, '.dr-pos b + span'), r.fitLabel ? r.fitLabel + (r.fitWhy ? '（' + r.fitWhy + '）' : '') : r.note) ||
        same(r.label + ' の評価', T.all(n, '.dr-grade').map(function (g) { return g.getAttribute('data-grade') + ':' + g.textContent; }).join(), r.grade.key + ':' + r.grade.label) ||
        same(r.label + ' の珍しさ', text(n, '.dr-bd'), r.rarity) || same(r.label + ' の名前', text(n, '[data-sname]'), s.name) ||
        same(r.label + ' の足される視聴率', text(n, '[data-power]'), ui.signed(r.power)) ||
        (r.ability ? same('特殊能力', ab, r.ability.label + ' ' + r.ability.text) : r.marks.length || ab.indexOf('能力なし') >= 0 ? null : '能力なしの行に「能力なし」がない') ||
        first(r.marks, function (m) { return n.textContent.split(m).length === 2 ? null : r.label + ' の「' + m + '」が1か所でない'; }) || redoProblem(n, v);
    });
    if (bad) return bad;
    // ひと言は、いま1行だけ引き直したその行にだけ（D-129）
    var d = drawnNow();
    var said = T.all(ctx.root, '.dr-row .dr-luck').map(function (n) { return n.closest('.dr-row').getAttribute('data-at'); }).join();
    if (said !== (d && d.at !== null ? String(d.at) : '')) return 'ひと言の付いた行が「' + said + '」';
    if (said) bad = luckProblem(rows[d.at], L.rows[d.at]);
    if (bad) return bad;
    bad = goalProblem(ctx, L.forecast) || same('当たりの数', text(ctx.root, '[data-count]'), 'SSR ' + L.rarities[0].count + '・SR ' + L.rarities[1].count) || same('あと何回', text(ctx.root, '[data-pity] strong'), L.pityLeft + '回');
    if (bad) return bad;
    if (!!L.promise !== !!ctx.root.querySelector('[data-promise]')) return '約束の行が view と違う';
    return { ok: true, detail: '見込み ' + ui.fmt.rating(L.forecast.average) };
  }, { screen: 'cast' });

  ui.registerSelfTest('cast：1行だけ引き直すと、その行だけ変わる。名前を押すとその歌手のシートが開く', function (ctx) {
    if (T.view().draw.stage === 'ready') return { ok: true, detail: '引く前（見ない）' };
    return onCopy(ctx, function () {
      ui.singerInfo.close();
      ui.singerInfo.endGuard();
      ui.show('cast');
      var who = ctx.root.querySelector('.dr-who');
      var id = who.getAttribute('data-info');
      tapAfter(who, ui.notice.tapGuardMs);
      if (ui.singerInfo.openId() !== id) return '名前を押してもシートが開かない';
      ui.singerInfo.close();
      ui.singerInfo.endGuard();
      var b = ctx.root.querySelector('[data-redraw]:not(:disabled)');
      if (!b) return { ok: true, detail: 'シートだけ（券がない）' };
      var at = Number(b.getAttribute('data-redraw'));
      var ids = function () { return T.view().lineup.rows.map(function (r) { return r.singerId; }); };
      var before = ids();
      tapAfter(b, ui.notice.tapGuardMs);
      var after = ids();
      if (after[at] === before[at]) return '引き直しても変わらない';
      return after.some(function (x, i) { return i !== at && x !== before[i]; }) ? 'ほかの行も変わった' : { ok: true, detail: before[at] + ' → ' + after[at] };
    });
  }, { screen: 'cast' });

  // D-132 (1)：どの行を引き直しても、どのひと言でも、字と地の実際の矩形が、その行と上下の行の字・印・ボタンに重ならない。名前も詰めすぎない
  ui.registerSelfTest('cast：1行だけ引き直したあとのひと言が、評価・上乗せ・位置の説明・名前・能力・上下の行・ボタンに重ならず、行の高さも変わらない（8行×4つの言葉）', function (ctx) {
    var v = T.view();
    if (v.draw.stage !== 'done') return { ok: true, detail: '引く前（見ない）' };
    return onCopy(ctx, function () {
      ui.singerInfo.close();
      ui.singerInfo.endGuard();
      var words = Dopa.config.gacha.texts.luck;
      var min = 1;
      ui.app.events = [];
      ui.show('cast');
      var tall = T.all(ctx.root, '.dr-row').map(function (n) { return n.getBoundingClientRect().height; });
      return first(v.lineup.rows, function (r, at) {
        // その行を引き直した直後と同じ画面（中身はいまの8組のまま）
        ui.app.events = [{ type: 'drawn', at: at, items: [], tickets: { before: v.tickets, after: v.tickets } }];
        ui.show('cast');
        var rows = T.all(ctx.root, '.dr-row');
        var row = rows[at];
        var luck = row.querySelector('.dr-luck');
        if (!luck) return (at + 1) + '行目にひと言がない';
        var others = rows.slice(Math.max(0, at - 1), at + 2).reduce(function (out, n) { return out.concat(T.all(n, '.dr-pos b, .dr-pos b + span, .dr-mark, .dr-bd, .dr-name .fitn-in, .dr-ab .fitn-in, .dr-grade, [data-power], .dr-re')); }, []);
        return first(Object.keys(words), function (k) {
          luck.textContent = words[k];
          ui.fitNames(row);
          var a = luck.getBoundingClientRect();
          var b = row.getBoundingClientRect();
          var g = rectsOf(luck)[1];
          var name = row.querySelector('.dr-name .fitn-in');
          var k2 = name.getBoundingClientRect().width / name.offsetWidth;
          min = Math.min(min, k2);
          var where = (at + 1) + '行目「' + words[k] + '」：';
          if (a.top < b.top || a.bottom > b.bottom || a.left < b.left || a.right > b.right) return where + '行からはみ出す';
          if (g.left < a.left - 0.5 || g.right > a.right + 0.5) return where + '字が札からはみ出す';
          if (k2 < 0.7) return where + '名前を詰めすぎ（' + k2.toFixed(2) + '）';
          if (Math.abs(b.height - tall[at]) > 0.1) return where + '行の高さが変わる（' + tall[at] + ' → ' + b.height + '）';
          var bad = hitText([luck], others, 'ひと言');
          return bad && where + bad;
        });
      }) || { ok: true, detail: '名前はいちばん詰めて ' + min.toFixed(2) };
    });
  }, { screen: 'cast' });

  // 行を、一覧の箱の中に全部入れる
  function intoView(ctx, row) {
    var main = ctx.root.querySelector('.dr-main');
    var a = row.getBoundingClientRect();
    var b = main.getBoundingClientRect();
    main.scrollTop += Math.min(0, a.top - 1 - b.top) || Math.max(0, a.bottom + 2 - b.bottom);
  }
  // T-819：端で半分切れている行を押しても、引き直しているあいだも、終わったあとも、その行（とひと言）が全部見える
  ui.registerSelfTest('cast：1行だけ引き直すと、その行が見える所に残る（端で切れていた行も）', function (ctx) {
    if (T.view().draw.stage === 'ready' || T.view().tickets === 0) return { ok: true, detail: '引く前か、券がない（見ない）' };
    return onCopy(ctx, function () {
      return withMotion(function () {
        ui.singerInfo.close();
        ui.singerInfo.endGuard();
        var main = function () { return ctx.root.querySelector('.dr-main'); };
        var seen = 0;
        return first([7, 0, 4, 2], function (at, i) {
          ui.show('cast');
          var b = ctx.root.querySelector('.dr-row [data-redraw="' + at + '"]:not(:disabled)');
          if (!b) return null;
          var r = b.closest('.dr-row').getBoundingClientRect();
          var box = main().getBoundingClientRect();
          main().scrollTop += i % 2 ? r.top + 20 - box.top : r.bottom - 20 - box.bottom; // 上か下の端で20px 切れる所（送れるだけ）
          tapAfter(b, ui.notice.tapGuardMs);
          var look = function (when) {
            var row = ctx.root.querySelector('.dr-row[data-at="' + at + '"]');
            settlePop(ctx);
            var a = row.getBoundingClientRect();
            box = main().getBoundingClientRect();
            return a.top < box.top - 0.5 || a.bottom > box.bottom + 0.5 ? when + '、' + (at + 1) + '行目が切れる' : null;
          };
          var bad = look('引き直しの途中');
          ui.draw.play.stop();
          seen++;
          return bad || look('引き直したあと');
        }) || { ok: true, detail: seen + '回' };
      });
    });
  }, { screen: 'cast' });

  // T-809
  ui.registerSelfTest('cast：「ポジションの見方」に、評価4つの意味（弱い＝引き直すと良くなりやすい）と、8つの場所の説明がある', function (ctx) {
    var v = T.view();
    return onCopy(ctx, function () {
      ui.singerInfo.close();
      ui.singerInfo.endGuard();
      ui.show('cast');
      var rows = v.lineup.rows;
      tapAfter(ctx.root.querySelector('[data-how]'), ui.notice.tapGuardMs);
      if (ui.singerInfo.openId() !== 'how') return '「ポジションの見方」が開かない';
      var list = T.all(ctx.root, '[data-how-position]');
      if (list.length !== rows.length) return '説明が ' + list.length + '個';
      var marks = T.all(ctx.root, '[data-how-grade]');
      var bad = first(Dopa.config.gacha.grades, function (g, i) { return marks[i] ? same('評価', text(marks[i], '.dr-grade'), g.label) : g.label + ' の意味がない'; }) ||
        (marks[3].textContent.indexOf('引き直すと、もっといい人が出やすい') < 0 ? '「弱い」の意味がない' : null);
      if (bad) return bad;
      return first(Dopa.lineup.positionViews(), function (p, i) { return same('名前', text(list[i], 'b'), p.label) || same(p.label + ' の説明', text(list[i], 'b + span'), p.text); }) || { ok: true, detail: '8つ' };
    });
  }, { screen: 'cast' });

  // 8行の並び・場所・高さと、一覧の箱・上の帯の高さ（送っていない位置で）
  function rowPlace(ctx) {
    var main = ctx.root.querySelector('.dr-main');
    var tall = function (n) { return Math.round(n.getBoundingClientRect().height * 2); };
    return [tall(ctx.root.querySelector('.dr-sum')), tall(main)].concat(T.all(main, '.dr-row').map(function (n) { return n.getAttribute('data-at') + ':' + Math.round((n.getBoundingClientRect().top + main.scrollTop) * 2) + '/' + tall(n); })).join(' ');
  }
  // 演出の全部のこまで、まだ開いていないものが漏れない。早送りでも演出を見せる（D-121）
  ui.registerSelfTest('cast：8組は上から1組ずつ、その場の行が結果に変わり、大トリが最後。途中のどこでも、まだの組・見込み・約束・天井・券が分からない。行の場所・高さ・並びは引く前とあとで同じ（早送りでも）', function (ctx) {
    return onCopy(ctx, function () {
      return withMotion(function (asked) {
        if (T.view().draw.stage !== 'ready') return { ok: true, detail: '引いたあと（見ない）' };
        ui.show('cast');
        var place = rowPlace(ctx);
        var fast = ui.pace.fast();
        if (!fast) ui.pace.toggleFast();
        try {
          tapAfter(foot(ctx).querySelector('[data-draw]'), ui.notice.tapGuardMs);
        } finally {
          if (!fast) ui.pace.toggleFast();
        }
        var P = ui.draw.play;
        if (!P.on() || !playing(ctx)) return '早送りのとき、演出が出ない';
        var order = [];
        var cuts = [];
        var ms = ui.motion.log[0].ms;
        for (var t = 0; t < ms; t += 40) {
          P.seek(t);
          var bad = castLeak(ctx);
          if (bad) return t + 'ms：' + bad;
          T.all(ctx.root, '.dr-row:not(.wait)').forEach(function (n) { if (order.indexOf(n.getAttribute('data-at')) < 0) order.push(n.getAttribute('data-at')); });
          settlePop(ctx);
          if (rowPlace(ctx) !== place) return t + 'ms：行の場所か高さが変わった';
          var lit = ctx.root.querySelector('.dr-row.lit');
          if (lit && !T.inView(lit)) return t + 'ms：いま開く行が見えない';
          var c = ctx.root.querySelector('.dr-cut');
          if (c && cuts.indexOf(c.textContent) < 0) cuts.push(c.textContent);
        }
        var rows = T.view().lineup.rows;
        if (order.join() !== rows.map(function (r) { return r.at; }).join()) return '開いた順が ' + order.join();
        var want = rows.filter(function (r) { return r.rarity === 'SSR'; }).length;
        if (cuts.length !== want) return 'カットインが ' + cuts.length + '回（SSR は ' + want + '組）';
        if (ms > 20000) return '長すぎる（' + ms + 'ms）';
        asked.length = 0;
        tapAfter(ctx.root.querySelector('.dr-main'), ui.notice.tapGuardMs);
        if (P.on() || playing(ctx) || ctx.root.querySelector('.dr-row.wait') || T.all(ctx.root, '.dr-row').length !== rows.length) return '押しても8組が決まらない';
        settlePop(ctx);
        if (rowPlace(ctx) !== place) return '終わったら、行の場所か高さが変わった（' + place + ' → ' + rowPlace(ctx) + '）';
        if (asked.length) return '全部開いたあとに、もう1回音が鳴る（' + asked.join('・') + '）';
        return { ok: true, detail: (ms / 1000).toFixed(1) + '秒・カットイン ' + want + '回' };
      });
    });
  }, { screen: 'cast' });

  ui.registerSelfTest('cast：1行の引き直しは、その行だけ動き、ほかの行・送り位置・高さは変わらない。途中は前の見込みのまま、終わると上がった・下がったが出る', function (ctx) {
    if (T.view().draw.stage === 'ready') return { ok: true, detail: '引く前（見ない）' };
    return onCopy(ctx, function () {
      return withMotion(function () {
        var P = ui.draw.play;
        ui.singerInfo.close();
        ui.singerInfo.endGuard();
        ui.show('cast');
        var said = [];
        var tops = function () { return T.all(ctx.root, '.dr-row').map(function (n) { var r = n.getBoundingClientRect(); return Math.round(r.top * 2) + '/' + Math.round(r.height * 2); }).join(); };
        var others = function (at) { return T.all(ctx.root, '.dr-row').filter(function (n) { return n.getAttribute('data-at') !== at; }).map(function (n) { return text(n, '.dr-lines') + text(n, '.dr-score'); }).join('|'); };
        for (var i = 0; i < 4; i++) {
          var b = T.all(ctx.root, '.dr-row [data-redraw]:not(:disabled)').slice(-1 - i)[0];
          if (!b) break;
          var at = b.getAttribute('data-redraw');
          intoView(ctx, b.closest('.dr-row')); // 押せるのは見えている行だけ
          var top = ctx.root.querySelector('.dr-main').scrollTop;
          settlePop(ctx);
          var place = tops();
          var rest = others(at);
          var fore = text(ctx.root, '[data-forecast]');
          var before = T.view().lineup.forecast.average;
          tapAfter(b, ui.notice.tapGuardMs);
          if (!P.on() || !playing(ctx)) return '押しても演出が出ない';
          for (var t = 0; t < ui.motion.log[0].ms; t += 40) {
            P.seek(t);
            var bad = castLeak(ctx, fore);
            if (bad) return t + 'ms：' + bad;
            if (tops() !== place || ctx.root.querySelector('.dr-main').scrollTop !== top) return t + 'ms：行か送り位置が動いた';
            if (others(at) !== rest) return t + 'ms：ほかの行が変わった';
          }
          P.stop();
          settlePop(ctx, at);
          if (tops() !== place || ctx.root.querySelector('.dr-main').scrollTop !== top) return '終わったら、行か送り位置が動いた';
          if (others(at) !== rest) return '終わったら、ほかの行が変わった';
          var chip = ctx.root.querySelector('.dr-delta');
          var diff = T.view().lineup.forecast.average - before;
          var way = Math.abs(diff) < 0.05 ? 'same' : diff > 0 ? 'up' : 'down';
          if (!chip || chip.getAttribute('data-delta') !== way) return '見込みの変わり方が出ない（' + diff.toFixed(1) + '）';
          said.push(chip.textContent);
        }
        return { ok: true, detail: said.join(' ') || '券がない' };
      });
    });
  }, { screen: 'cast' });

  // D-122：0.1〜0.4秒おきの連打
  SCREENS.forEach(function (screen) {
    ui.registerSelfTest(screen + '：守りのあいだに押し続けても「次へ」「引き直す」に届かない。やめて ' + ui.notice.tapGuardMs + 'ms たてば押せる', function (ctx) {
      return onCopy(ctx, function () {
        ui.singerInfo.close();
        ui.singerInfo.endGuard();
        if (T.view().draw.stage === 'ready') ui.act(ui.findAction('draw'));
        var state = T.stateText();
        var bad = first(['[data-next]', '[data-redraw]:not(:disabled)'], function (sel) {
          return first([100, 250, 400], function (gap) {
            ui.show(screen);
            var b = ctx.root.querySelector(sel);
            var from = ui.drawShownAt();
            for (var i = 1; b && i <= 12; i++) T.tapAt(b, from, gap * i);
            return T.stateText() !== state ? gap + 'ms おきの連打が ' + sel + ' に届いた' : null;
          });
        });
        if (bad) return bad;
        tapAfter(ctx.root.querySelector('[data-next]'), ui.notice.tapGuardMs);
        return T.stateText() !== state ? { ok: true, detail: '100・250・400ms おき' } : 'やめて待っても押せない';
      });
    }, { screen: screen });
  });

  ui.registerSelfTest('stage：演出2つと特別ゲスト（引く前は薄い「？」の3枚）と、その下のほかの候補の一覧が view と同じ。一覧を送っても3枚は見える', function (ctx) {
    var v = T.view();
    var tiles = T.all(ctx.root, '.dr-tile');
    if (playing(ctx)) return tileLeak(ctx) || { ok: true, detail: '演出の途中（開いた札 ' + T.all(ctx.root, '.dr-tile:not(.wait)').length + '）' };
    if (tiles.length !== 3) return tiles.length + '枚';
    var open = v.tiles.map(function (t) { return t.id; });
    var main = ctx.root.querySelector('.dr-main');
    var bad = first(v.pool, function (g) { return poolProblem(ctx.root.querySelector('.pool-' + g.key), g, open, false); });
    if (bad) return bad;
    if (main.clientHeight < 60) return '一覧の見える所が ' + main.clientHeight + 'px しかない';
    var was = main.scrollTop;
    main.scrollTop = 99999;
    var hidden = !tiles.every(T.inView) || !T.inView(main.lastElementChild);
    main.scrollTop = was;
    if (hidden) return '一覧を送ると3枚が隠れるか、一覧の終わりまで送れない';
    if (v.draw.stage === 'ready') return first(tiles, function (n, i) { return n.className !== 'dr-tile wait' ? (i + 1) + '枚目が薄い色でない' : same('引く前の札', n.textContent, ['演出？', '演出？', '特別ゲスト？'][i]); }) || goalProblem(ctx, v.lineup.forecast) || { ok: true, detail: '引く前' };
    return first(v.tiles, function (t, i) {
      return redoProblem(tiles[i], v) || luckProblem(tiles[i], t) || same('名前', text(tiles[i], '.dr-tile-name'), t.name) || same('効き目', text(tiles[i], '.dr-tile-text'), t.text) || same('珍しさ', text(tiles[i], '.dr-bd'), t.rarity);
    }) || goalProblem(ctx, v.lineup.forecast) || { ok: true, detail: v.tiles.map(function (t) { return t.name; }).join('・') };
  }, { screen: 'stage' });

  // D-125 (3)：札の説明の文が、語の途中（ui.words の区切りの中）で折れない。全部の演出とゲストの文を、いまの幅の札に入れて測る
  ui.registerSelfTest('stage：演出とゲストの説明が、どれも語の途中で折れない', function (ctx) {
    var G = Dopa.config.gacha;
    var width = ctx.root.querySelector('.dr-main').clientWidth;
    var list = ui.el('ol', { class: 'dr-tiles' }, [ui.el('li', { class: 'dr-tile' }), ui.el('li'), ui.el('li')]);
    list.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;width:' + width + 'px';
    ctx.root.querySelector('.dr').appendChild(list);
    var bad = null;
    var max = 0;
    try {
      G.stages.concat(G.guests).forEach(function (t) {
        var rule = t.rules[0] || {};
        var want = Dopa.calendar.fill(t.text, { value: rule.value, add: rule.add });
        var p = ui.el('span', { class: 'dr-tile-text' }, ui.words(want));
        list.firstChild.textContent = '';
        list.firstChild.appendChild(p);
        if (p.textContent !== want) bad = bad || '文が変わった「' + p.textContent + '」';
        var line = parseFloat(window.getComputedStyle(p).lineHeight);
        max = Math.max(max, Math.round(p.getBoundingClientRect().height / line));
        T.all(p, '.phrase').forEach(function (n) {
          if (n.querySelector('.phrase')) return;
          var r = n.getBoundingClientRect();
          if (r.height > line * 1.5 || n.scrollWidth > n.clientWidth + 1) bad = bad || t.name + 'の「' + n.textContent + '」が途中で折れる';
        });
      });
    } finally {
      list.parentNode.removeChild(list);
    }
    return bad || { ok: true, detail: (G.stages.length + G.guests.length) + 'つの文。いちばん長くて ' + max + '行' };
  }, { screen: 'stage' });

  // 司会の12行の場所と高さ（送っていない位置で）
  function hostPlace(ctx) {
    var main = ctx.root.querySelector('.dr-main');
    // 当たりの行がふくらむ動きは終わらせてから、本当の場所と高さを測る
    T.all(main, '.dr-op').forEach(function (n) { n.getAnimations().forEach(function (x) { if (x.animationName === 'dr-pop') x.finish(); }); });
    return T.all(main, '.dr-op').map(function (n) { var r = n.getBoundingClientRect(); return Math.round((r.top + main.scrollTop) * 2) + '/' + Math.round(r.height * 2); }).join(' ');
  }
  // T-810：司会・3連・1枚の引き直しを、本物と同じ道で全部のこままで見る
  ui.registerSelfTest('host：引いても引き直しても、光が一覧の上を走って当たりの行で止まり、それまで司会が分からない。行の場所は変わらない。カットインは SSR だけ。押すとすぐ結果になる', function (ctx) {
    return onCopy(ctx, function () {
      return withMotion(function (asked) {
        var P = ui.draw.play;
        var said = [];
        ui.show('host');
        var place = hostPlace(ctx);
        for (var i = 0; i < 4; i++) {
          var b = ctx.root.querySelector(T.view().draw.stage === 'ready' ? '[data-draw]' : '[data-redraw]:not(:disabled)');
          if (!b) break;
          tapAfter(b, ui.notice.tapGuardMs);
          if (!P.on() || !playing(ctx)) return '押しても演出が出ない';
          asked.length = 0;
          var h = T.view().tiles[0];
          var ms = ui.motion.log[0].ms;
          var cut = null;
          var lit = [];
          for (var t = 0; t <= ms; t += 20) {
            P.seek(t);
            var bad = tileLeak(ctx);
            if (bad) return t + 'ms：' + bad;
            if (hostPlace(ctx) !== place) return t + 'ms：行の場所か高さが変わった';
            var n = ctx.root.querySelector('.dr-op.lit');
            var c = ctx.root.querySelector('.dr-cut');
            if (!n || !T.inView(n)) return t + 'ms：光っている行が見えない';
            if (lit[lit.length - 1] !== n.getAttribute('data-pool')) lit.push(n.getAttribute('data-pool'));
            if (c && (c.textContent.indexOf(h.name) < 0 || luckProblem(c, h))) return 'カットインが違う';
            if (c && cut === null) cut = t;
          }
          if (lit.length < 20) return '光が走っていない（' + lit.length + '行）';
          if (lit[lit.length - 1] !== h.id) return '光が当たりの行で止まらない';
          if ((cut !== null) !== (h.rarity === 'SSR')) return h.rarity + ' のカットインが' + (cut === null ? '出ない' : '出る');
          if (ms > 4000) return '長すぎる（' + ms + 'ms）';
          var heard = asked.filter(function (x) { return x === 'stop'; }).length;
          tapAfter(cut === null ? ctx.root.querySelector('.dr-op') : ctx.root.querySelector('.dr-cut'), ui.notice.tapGuardMs);
          if (P.on() || playing(ctx) || text(ctx.root, '.dr-op.hit strong') !== h.name) return '押しても結果にならない';
          if (heard + (cut === null ? 1 : 0) !== asked.filter(function (x) { return x === 'stop'; }).length || (cut !== null) !== !!heard) return '止まった音が1回でない';
          if (hostPlace(ctx) !== place) return '終わったら、行の場所か高さが変わった';
          said.push((ms / 1000).toFixed(1) + '秒');
        }
        return { ok: true, detail: said.join('・') || '券がない' };
      });
    });
  }, { screen: 'host' });

  ui.registerSelfTest('stage：3枚は順に開き、途中で先の札・見込みが分からない。1枚の引き直しはその札だけで、ほかの札は変わらず動かない', function (ctx) {
    return onCopy(ctx, function () {
      return withMotion(function () {
        var P = ui.draw.play;
        var said = [];
        var tops = function () { return T.all(ctx.root, '.dr-tile').map(function (n) { var r = n.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join('/'); }).join(); };
        var html = function (at) { return T.all(ctx.root, '.dr-tile').filter(function (n) { return n.getAttribute('data-at') !== at; }).map(function (n) { return n.innerHTML; }).join('|'); };
        ui.show('stage');
        if (T.view().draw.stage === 'ready') {
          var fore0 = text(ctx.root, '[data-forecast]');
          var ready3 = tops();
          tapAfter(foot(ctx).querySelector('[data-draw]'), ui.notice.tapGuardMs);
          if (!P.on() || !playing(ctx)) return '押しても演出が出ない';
          var order = [];
          var ms = ui.motion.log[0].ms;
          var place3 = ready3; // 引く前と同じ所
          for (var k = 0; k < ms; k += 40) {
            P.seek(k);
            var bad3 = tileLeak(ctx, fore0);
            if (bad3) return k + 'ms：' + bad3;
            T.all(ctx.root, '.dr-tile:not(.wait)').forEach(function (n) {
              var opened = n.getAttribute('data-at');
              if (order.indexOf(opened) >= 0) return;
              order.push(opened);
              settlePop(ctx, opened); // いま開いた札だけ
            });
            if (ctx.root.querySelector('.dr-tile')) {
              if (place3 && tops() !== place3) return k + 'ms：札が動いた';
              place3 = tops();
            }
          }
          if (order.join() !== '0,1,2') return '開いた順が ' + order.join();
          if (ms > 10000) return '長すぎる（' + ms + 'ms）';
          P.stop();
          settlePop(ctx);
          if (tops() !== place3) return '終わったら札が動いた（' + place3 + ' → ' + tops() + '）';
          said.push('3連 ' + (ms / 1000).toFixed(1) + '秒');
        }
        for (var i = 0; i < 3; i++) {
          ui.show('stage');
          var b = ctx.root.querySelector('.dr-tile [data-redraw="' + i + '"]:not(:disabled)');
          if (!b) break;
          var fore = text(ctx.root, '[data-forecast]');
          settlePop(ctx);
          var place = tops();
          var rest = html(String(i));
          tapAfter(b, ui.notice.tapGuardMs);
          if (!P.on() || !playing(ctx)) return '押しても演出が出ない';
          for (var t = 0; t < ui.motion.log[0].ms; t += 40) {
            P.seek(t);
            var bad = tileLeak(ctx, fore);
            if (bad) return t + 'ms：' + bad;
            if (tops() !== place) return t + 'ms：札が動いた';
          }
          P.stop();
          settlePop(ctx, String(i));
          if (tops() !== place) return '終わったら札が動いた';
          if (T.view().tickets > 0 && html(String(i)) !== rest) return '引き直していない札が変わった';
          if (!ctx.root.querySelector('.dr-delta')) return '見込みの変わり方が出ない';
          said.push(text(ctx.root, '.dr-delta'));
        }
        return { ok: true, detail: said.join('・') || '券がない' };
      });
    });
  }, { screen: 'stage' });

  ui.registerSelfTest('stage：どの演出・どのゲストの名前も、札の中で1字だけの行にならず、枠に入る', function (ctx) {
    var v = T.view();
    var cfg = Dopa.config.gacha;
    var box = document.createElement('ol');
    box.className = 'dr-tiles';
    var main = ctx.root.querySelector('.dr-main');
    main.appendChild(box);
    try {
      var min = 1;
      var list = cfg.stages.map(function (x) { return { kind: 'stage', x: x }; }).concat(cfg.guests.map(function (x) { return { kind: 'guest', x: x }; }));
      return first(list, function (o) {
        var li = ui.drawTile(v, { at: 0, kind: o.kind, id: o.x.id, name: o.x.name, text: Dopa.plan.textOf(o.x, 'text'), rarity: o.x.rarity, none: !!o.x.none, luck: cfg.texts.luck[o.x.rarity] });
        box.textContent = '';
        box.appendChild(li);
        ui.fitNames(box);
        var lines = T.all(li, '.dr-tile-name .fitn-in');
        var high = li.offsetHeight;
        if (high > parseFloat(getComputedStyle(li).minHeight) + 1) return o.x.name + ' の札が高くなる（' + high + 'px。開いたときに動く）';
        var top = li.querySelector('.dr-tile-head');
        if (top.scrollWidth > top.clientWidth + 1 || top.getBoundingClientRect().width > li.clientWidth) return o.x.name + ' の札の頭（種類と印）がはみ出す';
        if (text(li, '.dr-tile-name') !== o.x.name) return o.x.name + ' の字が変わる';
        return first(lines, function (n) {
          var w = n.getBoundingClientRect().width;
          if (n.textContent.trim().length < 2) return o.x.name + ' が1字だけの行になる';
          if (n.getClientRects().length !== 1 || n.offsetHeight > 24) return o.x.name + ' の行が折れる';
          min = Math.min(min, w / n.offsetWidth);
          return w > li.clientWidth + 1 ? o.x.name + ' が枠の外' : min < 0.7 ? o.x.name + ' を詰めすぎ（' + min.toFixed(2) + '）' : null;
        });
      }) || { ok: true, detail: list.length + '個・いちばん詰めて ' + min.toFixed(2) };
    } finally {
      box.remove();
    }
  }, { screen: 'stage' });

  // T-810：抽選の画面で音を切れる
  SCREENS.forEach(function (screen) {
    ui.registerSelfTest(screen + '：音の切りかえが見えていて44px以上。演出の途中に押しても、演出は終わらず、画面も変わらない', function (ctx) {
      var look = function () { return ctx.root.querySelector('.dr-head [data-sound]'); };
      var r = look() && look().getBoundingClientRect();
      if (!r || !T.inView(look()) || r.width < 44 || r.height < 44) return '見えないか、小さい';
      if (look().getAttribute('data-sound') !== (ui.sound.on() ? 'on' : 'off')) return '音の設定と違う';
      return onCopy(ctx, function () {
        return withMotion(function () {
          ui.singerInfo.close();
          ui.singerInfo.endGuard();
          ui.show(screen);
          var b = ctx.root.querySelector('[data-draw], [data-redraw]:not(:disabled)');
          if (b) tapAfter(b, ui.notice.tapGuardMs);
          var going = ui.draw.play.on();
          var state = T.stateText();
          var was = ui.sound.on();
          var said = [];
          for (var i = 0; i < 2; i++) {
            tapAfter(look(), ui.notice.tapGuardMs + i);
            said.push(ui.sound.on() + ':' + look().getAttribute('data-sound') + ':' + look().textContent);
          }
          if (said.join() !== [!was, was].map(function (x) { return x + ':' + (x ? 'on' : 'off') + ':音' + (x ? 'オン' : 'オフ'); }).join()) return '切りかわり方が違う（' + said.join() + '）';
          if (ui.draw.play.on() !== going || T.stateText() !== state) return '音を切りかえたら、演出が終わったか、遊びが進んだ';
          return { ok: true, detail: going ? '演出の途中' : '引き直せない（演出なし）' };
        });
      });
    }, { screen: screen });
  });

  // T-819：390×664（実機のブラウザの帯がある高さ）でも、大トリまでの8行が送らずに全部見える（ユーザーの指定：リストで1画面）
  ui.registerSelfTest('cast：幅375・高さ660以上では、8行が（引く前もあとも）送らずに全部見える', function (ctx) {
    var box = ctx.root.querySelector('.dr-main');
    if (ui.viewBox().height < 660 || window.innerWidth < 375) return { ok: true, detail: '見ない大きさ' };
    var over = box.scrollHeight - box.clientHeight;
    var rows = T.all(ctx.root, '.dr-row');
    var b = box.getBoundingClientRect();
    if (over > 0 || !rows.every(function (n) { var r = n.getBoundingClientRect(); return r.top >= b.top && r.bottom <= b.bottom; })) return over + 'px 入りきらない';
    var cut = first(rows, function (n) {
      var r = n.getBoundingClientRect();
      return first(T.all(n, '.dr-pos, .dr-name, .dr-ab, .dr-grade, [data-power], .dr-re'), function (x) { var q = x.getBoundingClientRect(); return q.top < r.top + 0.5 || q.bottom > r.bottom - 0.5 ? (Number(n.getAttribute('data-at')) + 1) + '行目の ' + x.className + ' が行からはみ出す' : null; });
    });
    return cut || { ok: true, detail: '1行 ' + Math.round(rows[0].getBoundingClientRect().height) + 'px・残り ' + Math.round(b.bottom - rows[7].getBoundingClientRect().bottom) + 'px' };
  }, { screen: 'cast' });

  // ---- T-822（企画書17.9） ----
  function lum(css) {
    var c = String(css).match(/[\d.]+/g).slice(0, 3).map(function (x) { x = Number(x) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  // 字の色と、いちばん近い地の色の比（grayscale の顔は見ない）
  function contrastOf(n) {
    var box = n;
    while (box && /rgba\(.*, 0\)|transparent/.test(getComputedStyle(box).backgroundColor)) box = box.parentElement;
    var a = lum(getComputedStyle(n).color);
    var b = lum(getComputedStyle(box).backgroundColor);
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  }
  var DIM = '.dr-op.dim, .dr-row.wait, .dr-tile.wait';
  SCREENS.forEach(function (screen) {
    ui.registerSelfTest(screen + '：引く前は、一覧の行・札がどれも同じ薄い色（字は 4.5:1 以上で読める）。引いたあとは、当たった所だけが元の色になる', function (ctx) {
      return onCopy(ctx, function () {
        ui.singerInfo.close();
        ui.singerInfo.endGuard();
        ui.show(screen);
        var v = T.view();
        var min = 99;
        var look = function () {
          var list = T.all(ctx.root, '.dr-op, .dr-row, .dr-tile');
          var dim = T.all(ctx.root, DIM);
          var bg = dim.map(function (n) { return getComputedStyle(n).backgroundColor; });
          if (first(bg, function (x) { return x !== bg[0] ? '違う' : null; })) return '薄い色が、行によって違う';
          var bad = first(dim, function (n) {
            return first(T.all(n, 'strong, b, .dr-bd, .dr-op-job, .dr-op-text, .dr-op-chance, .dr-note, .dr-tile-kind, .dr-q, .dr-air'), function (x) {
              var k = contrastOf(x);
              min = Math.min(min, k);
              return k < 4.5 ? '「' + x.textContent + '」の字が薄すぎる（' + k.toFixed(1) + '）' : null;
            });
          });
          if (bad) return bad;
          var bright = list.filter(function (n) { return dim.indexOf(n) < 0; });
          var want = T.view().draw.stage === 'ready' ? 0 : { cast: 8, stage: 3 }[screen] || 1;
          if (bright.length !== want) return '元の色の行・札が ' + bright.length + '（' + want + 'のはず）';
          return first(bright, function (n) { return getComputedStyle(n).backgroundColor === (bg[0] || '') ? '決まった所が薄いまま' : null; });
        };
        var bad = look();
        if (bad) return bad;
        if (v.draw.stage === 'ready') {
          if (ctx.root.querySelector('.dr-verdict, .dr-luck, .hit, [aria-current="true"]')) return '引く前に、当たりの印がある';
          ui.run(ui.findAction('draw'));
          bad = look();
          if (bad) return bad;
        }
        return { ok: true, detail: '字の比はいちばん低くて ' + (min === 99 ? '（薄い所なし）' : min.toFixed(1)) };
      });
    }, { screen: screen });
  });

  // 記号の評価は、どの画面・シートにも残っていない（字も、読み上げの字も）
  var MARKS = /[◎○△]/;
  function markProblem(root, where) {
    return first([root].concat(T.all(root, '[aria-label]')), function (n) {
      var t = n === root ? root.textContent : n.getAttribute('aria-label');
      return MARKS.test(t) ? where + 'に記号「' + t.match(MARKS)[0] + '」がある' : null;
    });
  }
  SCREENS.forEach(function (screen) {
    ui.registerSelfTest(screen + '：◎○△ の記号が、画面にもシート（出る確率・ポジションの見方）にもない', function (ctx) {
      return onCopy(ctx, function () {
        ui.singerInfo.close();
        ui.singerInfo.endGuard();
        if (T.view().draw.stage === 'ready') ui.act(ui.findAction('draw'));
        ui.show(screen);
        return markProblem(ctx.root, '画面') || first(['odds', 'how'], function (name) {
          var w = ui.singerInfo.open(name);
          var bad = w && w.querySelector('[data-sheet]') ? markProblem(w, 'シート') : screen === 'cast' ? name + ' のシートが開かない' : null;
          ui.singerInfo.close();
          ui.singerInfo.endGuard();
          return bad;
        }) || { ok: true, detail: '画面とシート' };
      });
    }, { screen: screen });
  });

  // どの評価も、色だけでなく字で出て、地の色は4つとも違い、評価が高いのに「合わない」と読める記号などと2段にならない
  ui.registerSelfTest('cast：行の評価は1行に1つの言葉で、行の中でいちばん大きい字。4つの評価は色も違い、字は 4.5:1 以上', function (ctx) {
    var labels = Dopa.config.gacha.grades.map(function (g) { return g.label; });
    var box = ui.el('div', { class: 'dr' }, Dopa.config.gacha.grades.map(ui.draw.grade));
    box.style.cssText = 'position:absolute;visibility:hidden;height:auto';
    ctx.root.appendChild(box);
    try {
      var colors = T.all(box, '.dr-grade').map(function (n) { return getComputedStyle(n).backgroundColor; });
      if (colors.some(function (c, i) { return colors.indexOf(c) !== i; })) return '同じ色の評価がある（' + colors.join() + '）';
      var bad = first(T.all(box, '.dr-grade'), function (n) { return contrastOf(n) < 4.5 ? n.textContent + ' の字が読みにくい（' + contrastOf(n).toFixed(1) + '）' : null; });
      if (bad) return bad;
    } finally {
      box.remove();
    }
    return first(T.all(ctx.root, '.dr-row:not(.wait)'), function (row) {
      var g = T.all(row, '.dr-grade');
      if (g.length !== 1 || labels.indexOf(g[0].textContent) < 0) return '評価が1つでない';
      var size = parseFloat(getComputedStyle(g[0]).fontSize);
      if (T.all(row, '*').some(function (n) { return n !== g[0] && n.children.length === 0 && n.textContent && parseFloat(getComputedStyle(n).fontSize) >= size; })) return '評価より大きい字がある';
      return g[0].scrollWidth > g[0].clientWidth + 1 ? '評価の字が切れる' : null;
    }) || { ok: true, detail: labels.join('・') };
  }, { screen: 'cast' });
})();
