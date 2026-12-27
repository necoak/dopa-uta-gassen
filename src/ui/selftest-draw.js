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
  // 回っている画面から、結果が分からないか（見出し・一覧・券・ボタン）
  function leakProblem(ctx) {
    var options = T.view().wheel.options.map(function (x) { return Object.assign({}, x, { hit: false }); });
    if (ctx.root.querySelector('.dr-op.hit, .dr-op.off, [aria-current="true"]')) return '回っているのに、一覧で当たりが分かる';
    return same('見出し', text(ctx.root, '.dr-title'), 'どれに止まる？') || same('券', text(ctx.root, '.dr-tickets strong'), String(drawnNow().tickets.after)) ||
      wheelProblem(ctx.root, options) || (foot(ctx).querySelectorAll('button').length !== 1 || !foot(ctx).querySelector('[data-primary][data-stop]') ? '「止める」だけになっていない' : null);
  }
  // 演出を本物と同じ道で動かす（動きを減らす設定・見本でも）。求めた音と振動は、鳴らさずに fn の引数の配列に入れる
  function withMotion(fn) {
    var live = ui.motion.live();
    var reduced = ui.motion.reduced;
    var fast = ui.pace.fast();
    var asked = [];
    var keep = { cue: ui.sound.cue, buzz: ui.vibe.buzz, tick: ui.vibe.tick };
    ui.sound.cue = function (name) { asked.push(name); return { stop: function () {} }; };
    ui.vibe.buzz = function (name) { asked.push('振動:' + name); return false; };
    ui.vibe.tick = function () { return false; };
    ui.motion.live(true);
    ui.motion.reduced = function () { return false; };
    if (fast) ui.pace.toggleFast();
    try {
      return fn(asked);
    } finally {
      ui.draw.play.cancel();
      ui.sound.cue = keep.cue;
      ui.vibe.buzz = keep.buzz;
      ui.vibe.tick = keep.tick;
      ui.motion.reduced = reduced;
      ui.motion.live(live);
      if (ui.pace.fast() !== fast) ui.pace.toggleFast();
    }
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
        same('券', text(ctx.root, '.dr-tickets strong'), String(playing(ctx) ? drawnNow().tickets.after : v.tickets)) ||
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
      if (playing(ctx)) return leakProblem(ctx) || { ok: true, detail: '回っている途中（止める）' };
      var re = T.all(ctx.root, '[data-redraw]');
      if (v.draw.stage === 'ready') {
        if (!big[0].hasAttribute('data-draw')) return '主ボタンが「引く」でない';
        if (re.length || f.querySelectorAll('button').length !== 1) return '引く前に、ほかのボタンがある';
        var art = ctx.root.querySelector('[data-pull]');
        return art && T.shown(art) ? { ok: true, detail: big[0].textContent } : '引く絵（円・機械）がない';
      }
      if (!big[0].hasAttribute('data-next')) return '主ボタンが「次へ」でない';
      var want = actionsOf('redraw').map(function (a) { return a.at === undefined ? 'all' : String(a.at); }).sort().join(',');
      var got = re.filter(function (b) { return !b.disabled; }).map(function (b) { return b.getAttribute('data-redraw'); }).sort().join(',');
      if (got !== want) return '押せる「引き直す」が ' + (got || 'なし') + '（actions は ' + (want || 'なし') + '）';
      if (!re.length) return '「引き直す」がない';
      var bad = same('引き直せない理由', text(f, '[data-why]'), v.draw.redraw.why);
      if (bad) return bad;
      var back = v.wheel ? v.wheel.options.filter(function (x) { return x.hit; })[0].tickets || 0 : 0;
      var costText = back ? '券' + (v.draw.redraw.cost - back) + '枚＋もらった' + back + '枚を返す' : '券を' + v.draw.redraw.cost + '枚使う';
      if (re[0].getAttribute('data-redraw') === 'all' && re[0].textContent !== '引き直す' + costText) return '引き直しの枚数が違う（' + re[0].textContent + '）';
      return { ok: true, detail: big[0].textContent + '・引き直し ' + (got || '不可（' + v.draw.redraw.why + '）') };
    }, { screen: screen });

    // 完了条件5：二度押し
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
          tapAfter(art, 1);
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
      var had = ctx.root.querySelector('[data-sheet-wrap]');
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
            tapAfter(i % 2 ? ctx.root.querySelector('.dr-op') : foot(ctx).querySelector('[data-stop]'), guard);
            if (P.on() || playing(ctx)) return '押しても止まらない';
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

  ui.registerSelfTest('host：司会の名前・珍しさ・能力・効き目が view と同じ', function (ctx) {
    var v = T.view();
    if (v.draw.stage === 'ready') {
      var g = v.oddsTable.groups[0];
      return first(g.rates, function (r) { return same(r.rarity, text(ctx.root, '[data-rate="' + r.rarity + '"] dd'), r.chance + '%'); }) || { ok: true, detail: '引く前（珍しさの % ' + g.rates.length + 'つ）' };
    }
    var h = v.tiles[0];
    var c = ctx.root.querySelector('.dr-card');
    return same('名前', text(c, 'h3'), h.name) || same('珍しさ', text(c, '.dr-bd'), h.rarity) || same('肩書き', text(c, '.dr-job'), h.job) ||
      same('能力', text(c, '.dr-ability'), h.ability || null) || same('効き目', text(c, '.dr-effect'), h.text) || { ok: true, detail: h.rarity + ' ' + h.name };
  }, { screen: 'host' });

  ui.registerSelfTest('cast：8行（ポジション・相性・珍しさ・名前・特殊能力・足される視聴率）と見込み・約束・あと何回が view と同じ', function (ctx) {
    var v = T.view();
    var L = v.lineup;
    var rows = T.all(ctx.root, '.dr-row');
    if (v.draw.stage === 'ready') return rows.length ? '引く前に行がある' : { ok: true, detail: '引く前（ピックアップ ' + (L.pickupId || 'なし') + '）' };
    if (rows.length !== L.rows.length) return rows.length + '行（view は ' + L.rows.length + '）';
    var bad = first(L.rows, function (r, i) {
      var n = rows[i];
      var s = T.findBy(v.singers, 'id', r.singerId);
      var ab = text(n, '.dr-ab');
      return same('ポジション', text(n, '.dr-pos b'), r.label) || same(r.label + ' のひとこと', text(n, '.dr-pos b + span'), r.note) || same('相性', text(n, '[data-fit]'), ['△', '○', '◎'][r.fit]) ||
        same(r.label + ' の珍しさ', text(n, '.dr-bd'), r.rarity) || same(r.label + ' の名前', text(n, '[data-sname]'), s.name) ||
        same(r.label + ' の足される視聴率', text(n, '[data-power]'), ui.signed(r.power)) ||
        (r.ability ? same('特殊能力', ab, r.ability.label + ' ' + r.ability.text) : r.marks.length || ab.indexOf('能力なし') >= 0 ? null : '能力なしの行に「能力なし」がない') ||
        first(r.marks, function (m) { return T.all(n, '.dr-mark').some(function (x) { return x.textContent === m; }) ? null : '印「' + m + '」がない'; });
    });
    if (bad) return bad;
    bad = same('見込み', text(ctx.root, '[data-forecast]'), ui.fmt.rating(L.forecast.average)) || same('あと何回', text(ctx.root, '[data-pity] strong'), L.pityLeft + '回');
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

  ui.registerSelfTest('stage：演出2つと特別ゲストが view と同じ', function (ctx) {
    var v = T.view();
    var tiles = T.all(ctx.root, '.dr-tile');
    if (v.draw.stage === 'ready') return tiles.length ? '引く前に札がある' : { ok: true, detail: '引く前' };
    if (tiles.length !== v.tiles.length) return tiles.length + '枚（view は ' + v.tiles.length + '）';
    return first(v.tiles, function (t, i) {
      return same('名前', text(tiles[i], '.dr-tile-name'), t.name) || same('効き目', text(tiles[i], '.dr-tile-text'), t.text) || same('珍しさ', text(tiles[i], '.dr-bd'), t.none ? null : t.rarity);
    }) || same('見込み', text(ctx.root, '[data-forecast]'), ui.fmt.rating(v.lineup.forecast.average)) || { ok: true, detail: v.tiles.map(function (t) { return t.name; }).join('・') };
  }, { screen: 'stage' });

  // 390×844 では8組が送らずに全部見える（ユーザーの指定：リストで1画面）
  ui.registerSelfTest('cast：高さ844では8行が送らずに見える', function (ctx) {
    var box = ctx.root.querySelector('.dr-main');
    if (!box.classList.contains('list') || window.innerHeight < 844) return { ok: true, detail: '見ない大きさ・引く前' };
    var over = box.scrollHeight - box.clientHeight;
    return { ok: over <= 0, detail: over > 0 ? over + 'px 入りきらない' : '全部見える' };
  }, { screen: 'cast' });
})();
