// 画面 offer（10月の打診。T-738）の自己テスト。検査用の1枚 dist/index.test.html にだけ入る。
// 帯・視点・札・大きさの確かめは、5月〜9月と同じもの（selftest-booking.js の ui.T.pick）を使う。シートの開け閉めと顔（6U2・6U4）は selftest-singer.js、
// 降りる会社の箱は selftest-binds.js が見る。数を決め打ちしない：どれも view・Dopa.engine.board の値と比べる。
// 操作を出す項目は、終わったら state と見せ方（選び・返事の途中・シート・取り消しの確かめ）を元に戻す
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var ON = { screen: 'offer' };
  var TAP = 44;
  var GUARD = ui.notice.tapGuardMs;
  var P = ui.T.pick;
  var view = ui.T.view;
  var findBy = ui.T.findBy;
  var all = ui.T.all;
  var shown = ui.T.shown;
  var stateText = ui.T.stateText;
  var preset = ui.T.preset;
  var tapAt = ui.T.tapAt;
  var run = ui.offerRun;
  var ORDER_SEEDS = 40; // 頼む順が行の並びと違う組を探すシードの数
  var SKIP = { ok: true, detail: 'この見本では見ない' };

  function cardsOf(v) {
    return v.offer.rows.reduce(function (a, r) { return a.concat(r.cards); }, []);
  }
  function isOpen(c) {
    return c.state === 'free' || c.state === 'held';
  }
  function openCards(v) {
    return v.offer.canProceed ? [] : cardsOf(v).filter(isOpen);
  }
  function node(root, id) {
    return root.querySelector('.offer [data-singer="' + id + '"]');
  }
  function primary(root) {
    return root.querySelector('.screen.offer [data-primary]');
  }
  function mode(root) {
    return root.querySelector('.screen.offer').getAttribute('data-mode');
  }
  // 選ぶ面で、シートも確かめも開いていない
  function plain(root) {
    return mode(root) === 'list' && !ui.singerInfo.openId();
  }
  function restoring(fn) {
    var putBack = ui.T.keepPlay();
    var asked = ui.releaseAsk.id();
    var sheet = ui.singerInfo.openId();
    var back = run.save();
    try {
      return fn();
    } finally {
      putBack();
      back();
      if (asked) ui.releaseAsk.open(asked);
      else {
        ui.show('offer');
        if (sheet) ui.singerInfo.open(sheet);
      }
    }
  }
  function apply(state, a) {
    return Dopa.engine.apply(state, a).state;
  }
  function act(type, fields) {
    return ui.findActionWith(type, fields || {});
  }
  function offerOf(id, fee) {
    return act('offer', { singerId: id, fee: fee || 'standard' });
  }
  // 選び picks（run.picks）を頼む操作。エンジンの頼む順（D-100）
  function asksOf(picks) {
    return Dopa.engine.askOrder(ui.app.state, picks.map(function (p) { return p.fee === 'stage' ? act('offerFarewellStage', { singerId: p.id }) : offerOf(p.id, p.fee); }));
  }
  function askedIds() {
    return ui.app.events.filter(function (e) { return e.type === 'offered'; }).map(function (e) { return e.singerId; }).join();
  }
  function amountOf(c, fee) {
    return fee === 'stage' ? Dopa.money.round(c.farewellStage.fee + c.farewellStage.cost) : c.refusal[fee].amount;
  }

  // ---- 画面の並び・行と札 ----
  ui.registerSelfTest('offer：5月〜9月と同じ並び（帯・視点・行・下の1行・主ボタンだけ）で、帯・視点・7世代の升が view と同じ', function (ctx) {
    var v = view();
    if (mode(ctx.root) === 'spin') return { ok: true, detail: '返事のリール' };
    if (ctx.root.getAttribute('data-stage') !== (v.offer.canProceed ? 'done' : 'pick')) return '目印が違う';
    return P.top(ctx.root, v, v.offer.eye) || { ok: true, detail: v.offer.eye.title };
  }, ON);

  // いまの画面の行と札が view と選びのとおりか。悪ければその文
  function rowsProblem(root) {
    var v = view();
    var picks = run.picks();
    var rows = all(root, '.offer [data-row]');
    if (rows.map(function (r) { return r.getAttribute('data-row'); }).join() !== v.offer.rows.map(function (r) { return r.key; }).join()) return '行が ' + rows.length + '（view は ' + v.offer.rows.length + '）';
    for (var i = 0; i < rows.length; i++) {
      var r = v.offer.rows[i];
      var got = all(rows[i], '[data-singer]').map(function (n) { return n.getAttribute('data-singer'); });
      var want = r.cards.map(function (c) { return c.singerId; });
      if (got.slice().sort().join() !== want.slice().sort().join()) return r.key + ' の札が ' + got.join() + '（view は ' + want.join() + '）';
      if (rows[i].getAttribute('data-filled') !== r.filledBy) return r.key + ' の決まった歌手が違う';
      if (rows[i].querySelector('h3').textContent.indexOf(r.label) !== 0) return r.key + ' の見出しが違う';
      var pick = findBy(picks, 'row', r.key);
      if (!!pick !== !r.filledBy) return r.key + ' で選ばれている人がいない';
      for (var k = 0; k < r.cards.length; k++) {
        var c = r.cards[k];
        var n = node(root, c.singerId);
        var on = !!pick && pick.id === c.singerId;
        var fee = on ? pick.fee : 'standard';
        var shape = Object.assign({}, c, { cost: amountOf(c, fee), held: c.state === 'held', picked: on || c.state === 'cast', reply: fee === 'stage' ? 100 : fee === 'standard' ? c.reply : Math.round((1 - c.refusal[fee].p) * 100) });
        var bad = P.card(n, findBy(v.singers, 'id', c.singerId), shape, v.offer.items);
        if (bad) return bad;
        if (n.getAttribute('data-state') !== c.state) return c.singerId + ' の状態が ' + n.getAttribute('data-state');
        if ((n.tagName === 'BUTTON') !== (isOpen(c) && !!offerOf(c.singerId))) return c.singerId + '（' + c.state + '）の押せる／押せないが actions() と違う';
        var end = n.querySelector('.pk-slot');
        if ((end ? end.textContent : '') !== (c.state === 'cast' ? '◎出演決定！' : c.state === 'declined' ? '断られた' : '')) return c.singerId + '（' + c.state + '）の札の字が「' + (end && end.textContent) + '」';
      }
    }
    return null;
  }
  ui.registerSelfTest('offer：行と札が view の並びで、理由・全項目・★と光る行が view と同じ。どの行も1人が選ばれ（はじめはおすすめ）、断られた札と決まった札は押せない', function (ctx) {
    if (mode(ctx.root) !== 'list') return { ok: true, detail: '返事のリール' };
    if (!preset(ctx) && !run.picks().every(function (x) { return x.same; })) return '開いたときの選びが、おすすめでない';
    return rowsProblem(ctx.root) || { ok: true, detail: view().offer.rows.map(function (r) { return r.cards.length; }).join('・') + '枚' };
  }, ON);

  // ---- 大きさ ----
  function fitProblem(root) {
    ui.endMotion(root);
    var r = P.fit(root, view().offer.rows.length > 2);
    if (r.bad) return r.bad;
    var small = all(root, '.screen.offer button').filter(function (b) { var q = b.getBoundingClientRect(); return q.width < TAP - 0.5 || q.height < TAP - 0.5; })[0];
    if (small) return '「' + (small.getAttribute('aria-label') || small.textContent) + '」が小さい';
    var over = all(root, '.pk-sub, .of-bk-slot').filter(function (n) { var q = n.getBoundingClientRect(); var p = n.parentNode.getBoundingClientRect(); return n.scrollWidth > n.clientWidth + 1 || q.left < p.left || q.right > p.right || q.bottom > p.bottom + 0.5; })[0];
    return over ? '「' + over.textContent + '」がはみ出す' : null;
  }
  ui.registerSelfTest('offer：札の字が切れず・重ならず、2行の年は 360×640 以上で送らずに全部見える。押せる場所は 44px 以上', function (ctx) {
    return fitProblem(ctx.root) || { ok: true, detail: view().offer.rows.length + '行。箱 ' + ctx.root.querySelector('.pk-rows').clientHeight + 'px' };
  }, ON);
  ui.registerSelfTest('offer：いちばん長い名前・理由・数・知らせと、どの視点の文・約束の1行があってもなくても、字が切れず・詰めすぎず、札の場所が変わらない', function (ctx) {
    if (!plain(ctx.root)) return SKIP;
    var names = ui.longestNames();
    var reasons = P.reasons();
    // 10月の4つの視点（足りない世代は、出うるいちばん長い並び）と、約束の1行のいちばん長い形：出演の要求のある会社、全部
    var autumn = Dopa.config.booking.autumn;
    var a = autumn.pledge;
    var eyes = [autumn.eye, autumn.all, autumn.none, autumn.full].map(function (e) {
      var fill = function (t) { return t.replace('{gens}', '50・60・70'); };
      return { lead: fill(e.lead), title: fill(e.title), strong: fill(e.strong) };
    });
    var pledge = a.text.replace('{list}', Dopa.config.sponsor.options.reduce(function (o, x) { return o.concat(x.binds); }, []).filter(function (b) { return b.key === 'castCount'; })
      .map(function (b) { return a.item.replace('{name}', b.short.indexOf('{') < 0 ? b.short : b.label).replace('{n}', b.value); }).join(a.sep));
    return restoring(function () {
      var tops = function () { return all(ctx.root, '.pk-card').map(function (n) { var q = n.getBoundingClientRect(); return [q.left, q.top, q.width, q.height].map(Math.round).join('/'); }).join(); };
      var first = tops();
      for (var i = 0; i < Math.ceil(reasons.length / 6); i++) {
        var bad = ui.withView(function (v) {
          v.singers.forEach(function (s, k) { s.name = k % 2 ? names.made : names.roster[k % names.roster.length]; });
          v.offer.demands = Dopa.config.sponsor.options.filter(function (o) { return o.binds.some(function (b) { return b.key === 'castCount'; }); }).slice(0, 1 + (i & 1)).map(function (o) { return { sponsorId: o.id, value: 3, count: 1, ok: false }; });
          v.budget.left = i & 1 ? 0 : v.budget.left;
          Object.assign(v.offer.eye, eyes[i % eyes.length], { text: i & 1 ? '' : pledge });
          cardsOf(v).forEach(function (c, k) {
            var y = reasons[(i * 6 + k) % reasons.length];
            Object.assign(c, { reason: { key: 'x', text: y.text, star: y.star, lit: v.offer.items.slice() }, rookie: true, gens: { from: '10', to: '70' }, boost: 1, reply: 98 });
            if (isOpen(c)) c.state = i & 1 ? c.state : 'held';
          });
        }, function () {
          view().offer.rows.forEach(function (r) { run.missed()[r.key] = view().singers[i & 1].id; }); // 見出しの知らせも、いちばん長い名前で
          ui.show('offer');
          return fitProblem(ctx.root) || (tops() !== first ? '札の場所か大きさが変わった' : null);
        });
        if (bad) return i + '：' + bad;
      }
      return { ok: true, detail: reasons.length + '個の理由' };
    });
  }, ON);

  // ---- 下の1行・主ボタン ----
  // 下の1行と主ボタンが、選びと board のとおりか。悪ければその文
  function footProblem(root) {
    var v = view();
    var o = v.offer;
    var picks = run.picks();
    var same = picks.every(function (x) { return x.same; });
    var left = picks.reduce(function (a, x) { return Dopa.money.round(a - amountOf(findBy(cardsOf(v), 'singerId', x.id), x.fee)); }, v.budget.left);
    var asks = same ? [] : picks.map(function (x) { return x.fee === 'stage' ? act('offerFarewellStage', { singerId: x.id }) : offerOf(x.id, x.fee); });
    var b = Dopa.engine.board(ui.app.state, asks);
    var d = run.delta();
    var text = '目標に届く見込み ' + b.chance + '%' + (d ? (d > 0 ? '+' : '−') + Math.abs(d) : '') + '残り ' + ui.fmt.money(left);
    if (ui.T.text(root, '.pk-st') !== text) return '下の1行が「' + ui.T.text(root, '.pk-st') + '」（「' + text + '」のはず）';
    var go = primary(root);
    if (go.disabled !== !!ui.singerInfo.openId()) return '主ボタンの押せる／押せないが違う';
    if (go.firstChild.textContent !== (o.canProceed ? '先へ進む' : '出演を頼む')) return '主ボタンが「' + go.textContent + '」';
    if (go.hasAttribute('data-auto') !== (!o.canProceed && same)) return 'おまかせの目印が違う';
    if (!!root.querySelector('.screen[data-notice="hold"]') !== o.canProceed) return '知らせだけの画面の目印が違う';
    if (o.canProceed) return null;
    var short = o.demands.filter(function (x) { return !x.ok || x.count + picks.filter(function (y) { return findBy(cardsOf(v), 'singerId', y.id).demandedBy.indexOf(x.sponsorId) >= 0; }).length < x.value; });
    var warn = root.querySelector('.pk-foot [data-warn]:not(.br-done)');
    if (root.querySelector('.br-done')) return null;
    if (!!warn !== (short.length > 0 || left < 0)) return '知らせの出方が違う（足りない約束 ' + short.length + '・残り ' + left + '）';
    return !warn || (warn.textContent.indexOf('約束') >= 0 === short.length > 0 && warn.textContent.indexOf('ケチ進行') >= 0 === left < 0 && shown(warn)) ? null : '知らせが「' + warn.textContent + '」';
  }
  ui.registerSelfTest('offer：下の1行（見込み・差・残り）と、主ボタンの字・おまかせの目印・困ることの知らせが、選びと board のとおり', function (ctx) {
    if (mode(ctx.root) !== 'list') return { ok: true, detail: '返事のリール' };
    return footProblem(ctx.root) || { ok: true, detail: ui.T.text(ctx.root, '.pk-st') };
  }, ON);

  // ---- 選ぶ・頼む ----
  // 行ごとの札の場所（{ 行: { 歌手: [x, y] } }。行の箱の送り位置を足す）
  function places(root) {
    ui.endMotion(root);
    var out = {};
    var y = root.querySelector('.offer .pk-rows').scrollTop;
    all(root, '.offer [data-row]').forEach(function (r) {
      var at = (out[r.getAttribute('data-row')] = {});
      all(r, '[data-singer]').forEach(function (n) {
        var q = n.getBoundingClientRect();
        at[n.getAttribute('data-singer')] = [Math.round(q.left), Math.round(q.top + y)];
      });
    });
    return out;
  }
  ui.registerSelfTest('offer：札を押すと入れ替わり、見込みの差が出て、どこも動かない（エンジンに何も出さない）。選んだ札をもう一度押すと「くわしく」', function (ctx) {
    if (!plain(ctx.root) || view().offer.canProceed) return SKIP;
    return restoring(function () {
      var before = stateText();
      var at = JSON.stringify(places(ctx.root));
      var turns = 0;
      var list = openCards(view());
      for (var i = 0; i < list.length; i++) {
        var id = list[i].singerId;
        if (findBy(run.picks(), 'id', id)) continue;
        var was = run.chance();
        node(ctx.root, id).click();
        if (!findBy(run.picks(), 'id', id)) return '押しても選ばれない';
        if (run.delta() !== run.chance() - was) return '見込みの差が ' + run.delta() + '（' + was + ' → ' + run.chance() + '）';
        var bad = footProblem(ctx.root) || (turns ? null : rowsProblem(ctx.root));
        if (bad) return bad;
        if (JSON.stringify(places(ctx.root)) !== at) return '選んだら札の場所が動いた';
        turns++;
      }
      var last = run.picks()[0].id;
      node(ctx.root, last).click();
      if (ui.singerInfo.openId() !== last) return 'もう一度押しても「くわしく」が開かない';
      return stateText() === before ? { ok: true, detail: turns + '枚を入れ替え' } : '選んだだけで state が変わった';
    });
  }, ON);

  ui.registerSelfTest('offer：札を選んだ直後（' + GUARD + 'ms まで）の二度押しでは「くわしく」が開かず、守りが明ければ・キーボードなら開く', function (ctx) {
    var other = plain(ctx.root) && openCards(view()).filter(function (c) { return !findBy(run.picks(), 'id', c.singerId) && !!offerOf(c.singerId); })[0];
    if (!other) return SKIP;
    return restoring(function () { return P.twice(ctx.root, other.singerId) || { ok: true, detail: other.singerId }; });
  }, ON);

  ui.registerSelfTest('offer：替えていなければ、主ボタン1回（autoOffer）で全員そろう。選ばれていた人に断られて別の人に決まった行は、見出しで分かる', function (ctx) {
    if (!plain(ctx.root) || !primary(ctx.root).hasAttribute('data-auto')) return SKIP;
    return restoring(function () {
      var want = JSON.stringify(apply(ui.app.state, act('autoOffer')));
      var picks = run.picks();
      primary(ctx.root).click();
      if (stateText() !== want || !view().offer.canProceed) return '1回でそろわない';
      var bad = rowsProblem(ctx.root) || footProblem(ctx.root) || fitProblem(ctx.root);
      if (bad) return bad;
      var turned = 0;
      view().offer.rows.forEach(function (r) {
        var p = findBy(picks, 'row', r.key);
        var no = p && ui.app.events.filter(function (e) { return e.type === 'offered' && e.singerId === p.id; })[0];
        var said = ctx.root.querySelector('[data-row="' + r.key + '"] h3').textContent.indexOf('の代わりに決まった') >= 0;
        if (said !== !!(no && no.answer !== 'accept')) bad = r.key + ' の見出しが違う';
        if (said) turned++;
      });
      return bad || { ok: true, detail: '替わった行 ' + turned };
    });
  }, ON);

  // そろうまで、1行を替えて頼む。1回ごとに：エンジンに出した操作・残った札の場所・断られた札・次のおすすめ・入れかわりの知らせ
  ui.registerSelfTest('offer：替えた年は、選んだ人に、頼む前に1回だけ決めた順（Dopa.engine.askOrder）で頼む。返事のあとで残った札は動かず、断られた札はその場に残って押せず、次のおすすめが選ばれる。入れかわった行は字で分かる', function (ctx) {
    if (!plain(ctx.root) || view().offer.canProceed) return SKIP;
    return restoring(function () {
      var seen = { accept: 0, decline: 0, hold: 0, fresh: 0, turns: 0 };
      while (!view().offer.canProceed) {
        if (++seen.turns > 60) return 'そろわない';
        var v = view();
        // 断られやすい札に替える（返事のいろいろを見るため）。おすすめと同じなら、おまかせにならないように、どれか1行を替える
        run.picks().forEach(function (p) {
          var c = findBy(v.offer.rows, 'key', p.row).cards.filter(function (x) { return isOpen(x) && !!offerOf(x.singerId); }).sort(function (a, b) { return a.reply - b.reply; })[0];
          if (c.singerId !== p.id) node(ctx.root, c.singerId).click();
        });
        var picks = run.picks();
        if (picks.every(function (x) { return x.same; })) {
          if (seen.turns > 1) break; // 替える札がない
          return { ok: true, detail: 'おすすめが、いちばん断られやすい札' };
        }
        var want = ui.app.state;
        var offered = [];
        asksOf(picks).forEach(function (p) {
          var a = Dopa.engine.actions(want).filter(function (x) { return x.type === 'offer' && x.singerId === p.singerId && x.fee === p.fee; })[0];
          if (!a) return;
          want = apply(want, a);
          offered.push(p.singerId);
          seen[Dopa.engine.view(want).offer.last.answer]++;
        });
        var at = places(ctx.root);
        primary(ctx.root).click();
        if (stateText() !== JSON.stringify(want)) return '頼んだ結果が、頼む順に offer を出した state と違う';
        if (askedIds() !== offered.join()) return '頼んだ順が ' + askedIds() + '（' + offered.join() + ' のはず）';
        if (!run.picks().every(function (x) { return x.same; })) return '頼んだあとの選びが、おすすめでない';
        var bad = rowsProblem(ctx.root) || footProblem(ctx.root) || fitProblem(ctx.root);
        if (bad) return seen.turns + '回目のあと：' + bad;
        var now = places(ctx.root);
        view().offer.rows.forEach(function (r) {
          var fresh = r.filledBy ? 0 : r.cards.filter(function (c) { return !at[r.key][c.singerId]; }).length;
          r.cards.forEach(function (c) {
            var was = at[r.key][c.singerId];
            if (was && was.join() !== now[r.key][c.singerId].join()) bad = c.singerId + ' の札が動いた（' + was + ' → ' + now[r.key][c.singerId] + '）';
          });
          var head = ctx.root.querySelector('[data-row="' + r.key + '"] h3').textContent;
          if ((head.indexOf('入れかわった') >= 0 || !!run.missed()[r.key]) !== (fresh > 0 || !!run.missed()[r.key])) bad = r.key + ' の「入れかわった」の出方が違う（新しい札 ' + fresh + '枚）';
          if (fresh) seen.fresh++;
        });
        if (bad) return seen.turns + '回目のあと：' + bad;
      }
      return { ok: true, detail: seen.turns + '回（受けた ' + seen.accept + '・断られた ' + seen.decline + '・保留 ' + seen.hold + '・入れかわった行 ' + seen.fresh + '）' };
    });
  }, ON);

  // D-100：頼む順が行の並びと逆になる組を探して、本当に押す（返事を見せる順は、下の返事のリールの項目が見本 spinning で見る）。板の「＋N」は、おすすめのままの見込みとの差だけ（並びでは変わらない）
  ui.registerSelfTest('offer：札を替えて頼むと、行の並びでなく Dopa.engine.askOrder の順に頼む。板の「＋N」は board の差と同じで、頼む並びを渡し替えても変わらない', function (ctx) {
    if (preset(ctx)) return { ok: true, detail: '見本では見ない（見本なしの offer で見る）' };
    return restoring(function () {
      for (var s = ui.app.seed, end = s + ORDER_SEEDS; s < end; s++) {
        ui.newGame(s);
        if (!ui.drive(ui.at('offer', 1))) continue;
        ui.app.events = [];
        ui.show('offer');
        var rows = view().offer.rows;
        for (var r = 0; r < rows.length; r++) {
          for (var k = 0; k < rows[r].cards.length; k++) {
            var id = rows[r].cards[k].singerId;
            ui.show('offer');
            if (findBy(run.picks(), 'id', id) || !offerOf(id)) continue;
            var was = Dopa.engine.board(ui.app.state, asksOf(run.picks())).chance;
            node(ctx.root, id).click();
            var asks = asksOf(run.picks());
            var now = Dopa.engine.board(ui.app.state, asks).chance;
            if (Dopa.engine.board(ui.app.state, asks.slice().reverse()).chance !== now) return '渡す並びで見込みが変わる';
            var em = ctx.root.querySelector('.pk-st [data-delta]');
            if ((em ? Number(em.getAttribute('data-delta')) : 0) !== now - was || ui.T.text(ctx.root, '.pk-st [data-chance]') !== now + '%') return '板が「' + ui.T.text(ctx.root, '.pk-st') + '」（' + was + ' → ' + now + '）';
            var order = asks.map(function (a) { return a.singerId; });
            if (order.join() === run.picks().map(function (p) { return p.id; }).join() || primary(ctx.root).hasAttribute('data-auto')) continue;
            // 先の返事で札から外れる人のいる組は、上の項目が見る
            if (!act('offer', { singerId: order[1] }) || !Dopa.engine.actions(apply(ui.app.state, asks[0])).some(function (a) { return a.type === 'offer' && a.singerId === order[1]; })) continue;
            primary(ctx.root).click();
            return askedIds() === order.join() ? { ok: true, detail: 'seed ' + s + '：' + order.join(' → ') + '（行の並びと逆）' } : '頼んだ順が ' + askedIds() + '（' + order.join() + ' のはず）';
          }
        }
      }
      return '頼む順が行の並びと違う組が見つからない';
    });
  }, ON);

  // H-077 (1)：2行で頼み、先に頼んだ人の返事のあとで、もう1人が札から外れたら、まだ頼んでいないことをその行の見出しで名前と知らせる
  ui.registerSelfTest('offer：選んで頼んだ歌手が前の返事で候補から外れたら、その行の見出しに名前と「頼む前に外れた」が出る。札は動かず、次に頼むと消える', function (ctx) {
    var gone = Object.keys(run.missed());
    if (preset(ctx) === 'missed' && gone.length !== 1) return '見本 missed で、外れた歌手がいない';
    if (preset(ctx) && preset(ctx) !== 'missed') return gone.length ? '外れた歌手の知らせが、この見本に出ている' : SKIP;
    return restoring(function () {
      var ids = run.seekMissed(ui.app.seed);
      if (!ids) return '候補から外れる組が見つからない';
      ui.show('offer');
      ids.forEach(function (id) { if (!findBy(run.picks(), 'id', id)) node(ctx.root, id).click(); });
      var row = findBy(run.picks(), 'id', ids[1]).row;
      var was = places(ctx.root);
      if (primary(ctx.root).hasAttribute('data-auto')) return '外れる組が、おすすめのまま（おまかせになる）';
      primary(ctx.root).click();
      var asked = ui.app.events.filter(function (e) { return e.type === 'offered'; }).map(function (e) { return e.singerId; });
      if (asked.join() !== ids[0] || run.missed()[row] !== ids[1]) return '頼んだのが ' + asked.join() + '、外れたのが ' + JSON.stringify(run.missed());
      var note = function () { return ctx.root.querySelector('[data-row="' + row + '"] h3 small'); };
      var text = findBy(view().singers, 'id', ids[1]).name + 'は、頼む前に外れた';
      if (!shown(note()) || note().textContent !== text) return '知らせが「' + note().textContent + '」（' + text + ' のはず）';
      var bad = fitProblem(ctx.root);
      if (bad) return bad;
      var now = places(ctx.root);
      if (Object.keys(now[row]).some(function (id) { return was[row][id] && was[row][id].join() !== now[row][id].join(); })) return '知らせで札が動いた';
      primary(ctx.root).click();
      if (Object.keys(run.missed()).length || note().textContent === text) return '次に頼んでも知らせが消えない';
      return { ok: true, detail: ids[0] + ' に頼み、' + ids[1] + ' が外れる（seed ' + ui.app.seed + '）' };
    });
  }, ON);

  // 時刻を使わずに、1人ずつ止めた形（freeze）で確かめる
  ui.registerSelfTest('offer：返事のリールは選んだ札の上で回り、まだの返事・見込み・升・残りを先に見せない。途中で押すと全部出て、すぐの二度押しでは飛ばさず、出た直後のタップでは何も頼まない', function (ctx) {
    var now = run.state();
    if (preset(ctx) === 'spinning' && !now) return '見本 spinning が途中で止まっていない';
    if (!now && (!plain(ctx.root) || view().offer.canProceed)) return SKIP;
    var look = function (list, i, eye, line) {
      if (mode(ctx.root) !== 'spin' || ctx.root.getAttribute('data-stage') !== 'spin') return '返事のリールの面でない';
      var got = all(ctx.root, '.offer [data-answer]').filter(function (n) { return ['declined', 'cast'].indexOf(n.closest('[data-singer]').getAttribute('data-state')) < 0; })
        .map(function (n) { return n.closest('[data-singer]').getAttribute('data-singer') + n.getAttribute('data-answer'); }).sort().join();
      if (got !== list.slice(0, i).map(function (e) { return e.singerId + e.answer; }).sort().join()) return '返事の出た札が ' + got;
      if (all(ctx.root, '[data-reel="spinning"]').map(function (n) { return n.closest('[data-singer]').getAttribute('data-singer'); }).sort().join() !== list.slice(i).map(function (e) { return e.singerId; }).sort().join()) return 'まだの人のリールが、その歌手の札にない';
      if (eye && ctx.root.querySelector('.pk-eye').textContent !== eye) return '視点（升）が、返事が出そろう前に変わった';
      if (line && ctx.root.querySelector('.pk-st').textContent !== line) return '見込みか残りが、返事が出そろう前に変わった';
      if (all(ctx.root, '.offer .pk-card').some(function (n) { return n.tagName === 'BUTTON'; })) return '回っているあいだに札が押せる';
      return fitProblem(ctx.root);
    };
    if (now && now.list.map(function (e) { return e.singerId; }).join() !== askedIds()) return '返事を見せる順が、頼んだ順（' + askedIds() + '）と違う';
    if (now) return look(now.list, now.i) || { ok: true, detail: '見本の途中 ' + now.i + '/' + now.list.length };
    return restoring(function () {
      var before = view();
      var was = run.shown();
      var eye = ctx.root.querySelector('.pk-eye').textContent;
      if (run.delta()) return SKIP; // 差の出ている見本では、下の1行の字が替わる
      var line = ctx.root.querySelector('.pk-st').textContent;
      var list = [];
      asksOf(run.picks()).forEach(function (p) {
        if (!offerOf(p.singerId, p.fee)) return;
        ui.act(offerOf(p.singerId, p.fee));
        list = list.concat(ui.app.events.filter(function (e) { return e.type === 'offered'; }));
      });
      var state = stateText();
      for (var i = 0; i < list.length; i++) {
        run.freeze(before, list, i, was);
        var bad = look(list, i, eye, line);
        if (bad) return (i + 1) + '人目で止めた形：' + bad;
      }
      var at = run.state().at;
      tapAt(primary(ctx.root), at, at ? GUARD - 1 : -1);
      if (mode(ctx.root) !== 'spin') return '回し始めてすぐの二度押しで飛ばした';
      tapAt(primary(ctx.root), performance.now(), GUARD);
      if (mode(ctx.root) !== 'list') return '押しても返事が全部出ない';
      if (stateText() !== state) return '返事を出すだけなのに、エンジンに操作を出した';
      bad = rowsProblem(ctx.root) || footProblem(ctx.root);
      if (bad) return '全部出たあと：' + bad;
      tapAt(primary(ctx.root), run.doneAt(), GUARD - 1);
      if (stateText() !== state) return '返事が出てすぐのタップで、次の操作を出した';
      tapAt(primary(ctx.root), Math.max(run.doneAt(), ui.notice.shownAt() || 0), GUARD);
      return stateText() === state ? '守りのあとのタップが効かない' : { ok: true, detail: list.length + '人' };
    });
  }, ON);

  // ---- くわしくのシート ----
  // シートの頼み方が card（view の札）と同じか。悪ければその文
  function termsProblem(root, id) {
    var v = view();
    var card = findBy(cardsOf(v), 'singerId', id);
    var box = root.querySelector('.sg-sheet [data-terms="' + id + '"]');
    if (!box) return id + ' のシートに頼み方がない';
    var special = !!card.refusal[v.offer.farewellFee.key];
    var fees = v.offer.fees.concat(special ? [v.offer.farewellFee] : []).map(function (f) { return f.key; }).concat(card.farewellStage ? ['stage'] : []);
    var btns = all(box, '[data-fee]');
    if (btns.map(function (b) { return b.getAttribute('data-fee'); }).join() !== fees.join()) return '提示が ' + btns.length + '（' + fees.join() + ' のはず）';
    if (!!card.farewellStage !== !!act('offerFarewellStage', { singerId: id })) return '無理な演出が actions() と違う';
    var x = card.farewellStage;
    var picked = (findBy(run.picks(), 'id', id) || { fee: null }).fee;
    for (var i = 0; i < btns.length; i++) {
      var r = card.refusal[fees[i]];
      var want = r ? ui.fmt.money(r.amount) + (fees[i] === 'standard' ? card.reply : Math.round((1 - r.p) * 100)) + '%で受ける' : ui.fmt.money(x.fee).replace('億円', '') + '＋' + ui.fmt.money(x.cost) + '必ず受ける';
      if (btns[i].textContent.indexOf(want) < 0) return fees[i] + ' の提示が「' + btns[i].textContent + '」（' + want + ' のはず）';
      if ((btns[i].getAttribute('aria-pressed') === 'true') !== (picked === fees[i])) return fees[i] + ' の選択が違う';
      var q = btns[i].getBoundingClientRect();
      if (q.height < TAP - 0.5 || q.width < TAP - 0.5) return '提示のボタンが小さい';
    }
    var show = box.getAttribute('data-show');
    if (show !== (picked || show)) return '見せている提示が、選んだものでない';
    var t = show === 'stage' ? x : card.refusal[show];
    if (box.querySelector('.of-after-num').textContent !== ui.fmt.money(t.leftAfter)) return '受けたあとの残りが違う';
    if (!!box.querySelector('[data-over]') !== t.over) return '予算を超える注意が違う';
    if (t.over && box.querySelector('[data-over]').textContent.indexOf('ケチ進行') < 0) return '注意に「ケチ進行」がない';
    var no = box.querySelector('[data-noback]');
    if (!!no !== (show === 'stage') || (no && no.textContent.indexOf('演出の代金は戻らない') < 0)) return '演出の代金が戻らないことの出方が違う';
    if (show !== 'stage') {
      var lines = all(box, '.of-reason');
      if (box.querySelector('.of-why-p').textContent !== t.pLabel || lines.map(function (l) { return l.querySelector('.of-reason-text').textContent; }).join('|') !== t.reasons.map(function (y) { return y.text; }).join('|')) return '断られる理由が refusal と違う';
    }
    var push = box.querySelector('[data-push]');
    if (!!push !== special) return '大トリに立つことの1行の有無が違う';
    if (push && card.displaces) {
      var need = [findBy(v.singers, 'id', card.displaces.singerId).name, '調整費 ' + ui.fmt.money(card.displaces.cost), '機嫌も下がる'];
      var miss = need.filter(function (w) { return push.textContent.indexOf(w) < 0; });
      if (miss.length) return 'しわ寄せの1行に ' + miss.join('・') + ' がない';
    }
    // 送らなくても、提示・注意・受けたあとの残りが見える（頼む前に読むもの）
    var body = box.closest('.scroll').getBoundingClientRect();
    var hidden = all(box, '.of-feebtn, .of-noback, .of-push, .of-after').filter(function (n) { return n.getBoundingClientRect().bottom > body.bottom + 1; });
    if (window.innerHeight >= 560 && box.closest('.scroll').scrollTop === 0 && hidden.length) return '「' + hidden[0].textContent + '」が、送らないと見えない';
    var cut = all(box, '[data-nowrap]').filter(function (n) { return n.getBoundingClientRect().right > box.getBoundingClientRect().right + 1; });
    return cut.length ? '「' + cut[0].textContent + '」がはみ出す' : null;
  }
  ui.registerSelfTest('offer：「くわしく」のシートの提示・断られる理由・受けたあとの残り・注意が view と同じで、押した提示が札と主ボタンに出て、その提示で頼む', function (ctx) {
    var id = ui.singerInfo.openId();
    if (preset(ctx) && ['sheet', 'over', 'info', 'farewell', 'grudge'].indexOf(preset(ctx)) >= 0 && !id) return '見本なのにシートが開いていない';
    if (preset(ctx) === 'over' && !ctx.root.querySelector('.sg-sheet [data-over]')) return '見本 over に注意がない';
    if (preset(ctx) === 'farewell' && findBy(run.picks(), 'id', id).fee !== 'stage') return '見本 farewell で無理な演出を選んでいない';
    var v = view();
    if (id) {
      var c0 = findBy(cardsOf(v), 'singerId', id);
      if (!c0 || !isOpen(c0)) return { ok: true, detail: '声がけ済みの歌手のシート' };
      return termsProblem(ctx.root, id) || { ok: true, detail: id + ' のシート' };
    }
    if (mode(ctx.root) !== 'list' || v.offer.canProceed) return { ok: true, detail: 'この見本では見ない' };
    return restoring(function () {
      var start = ui.app.state;
      // 引退を宣言した歌手がいればその歌手、いなければ先頭の頼める札
      var card = openCards(v).filter(function (c) { return !!c.farewellStage; })[0] || openCards(v)[0];
      var sid = card.singerId;
      var fees = Object.keys(card.refusal).concat(card.farewellStage ? ['stage'] : []);
      for (var i = 0; i < fees.length; i++) {
        ui.app.state = start;
        ui.show('offer');
        if (!findBy(run.picks(), 'id', sid)) node(ctx.root, sid).click();
        node(ctx.root, sid).click();
        var bad = termsProblem(ctx.root, sid);
        if (bad) return bad;
        ctx.root.querySelector('.sg-sheet [data-fee="' + fees[i] + '"]').click();
        bad = termsProblem(ctx.root, sid);
        if (bad) return fees[i] + ' を選んだあと：' + bad;
        if (stateText() !== JSON.stringify(start)) return '提示を選んだだけで state が変わった';
        ctx.root.querySelector('[data-close]').click();
        var x = card.farewellStage;
        if (findBy(run.picks(), 'id', sid).fee !== fees[i] || node(ctx.root, sid).getAttribute('data-fee') !== fees[i]) return '選びが違う';
        bad = rowsProblem(ctx.root) || footProblem(ctx.root) || fitProblem(ctx.root);
        if (bad) return fees[i] + ' を選んだ札：' + bad;
        // この行の人に頼んだ結果。ほかの行にも同じ押し方で頼むので、頼む順に出した state と比べる
        var want = start;
        var mine = null;
        var same = run.picks().every(function (p) { return p.same; });
        if (same) want = apply(want, act('autoOffer'));
        else asksOf(run.picks()).forEach(function (p) {
          var a = Dopa.engine.actions(want).filter(function (y) { return y.type === p.type && y.singerId === p.singerId && y.fee === p.fee; })[0];
          if (a) want = apply(want, a);
          if (p.singerId === sid) mine = Dopa.engine.view(want).offer.last;
        });
        primary(ctx.root).click();
        if (stateText() !== JSON.stringify(want)) return fees[i] + ' で頼んだ state が違う';
        if (fees[i] === 'stage' && mine.answer !== 'accept') return '無理な演出の結果が見込みと違う';
      }
      return { ok: true, detail: sid + '：' + fees.join('・') };
    });
  }, ON);

  // 去年約束を破られた歌手（見本 grudge）：シートの理由と、最後に押した歌手の1行に、エンジンの文のまま出る
  ui.registerSelfTest('offer：去年約束を破られた歌手は、シートの理由にエンジンの文のまま出る', function (ctx) {
    if (preset(ctx) !== 'grudge') return { ok: true, detail: '見本 grudge で見る' };
    var text = Dopa.config.offer.texts.grudge;
    var lines = all(ctx.root, '.of-reason-text').map(function (n) { return n.textContent; });
    return lines.indexOf(text) >= 0 ? { ok: true, detail: '「' + text + '」' } : '理由に「' + text + '」がない';
  }, ON);

  // T-504（宿題 H-049 (5)）：理由の括弧の部分が行の途中で割れない。括弧の始めの字と終わりの字が同じ行にある（1行より長いときは見ない）
  function charTop(text, index) {
    var g = document.createRange();
    g.setStart(text, index);
    g.setEnd(text, index + 1);
    var r = g.getClientRects();
    return r.length ? r[0].top : null;
  }
  ui.registerSelfTest('offer：シートの理由の括弧の部分が行の途中で割れない', function (ctx) {
    var n = 0;
    var bad = all(ctx.root, '.of-reason-text').filter(function (x) {
      var s = x.textContent;
      var open = s.indexOf('（');
      if (open <= 0 || s.charAt(s.length - 1) !== '）' || (s.length - open) * parseFloat(getComputedStyle(x).fontSize) > x.getBoundingClientRect().width) return false;
      n++;
      return Math.abs(charTop(x.firstChild, open) - charTop(x.firstChild, s.length - 1)) > 1;
    });
    return bad.length ? '「' + bad[0].textContent + '」' : { ok: true, detail: '括弧のある理由 ' + n + '件' };
  }, ON);

  // T-404：試聴の曲が view の singer.genre・tune。主ボタンでも2回押しでもなく、見本では鳴っていない
  ui.registerSelfTest('offer：シートの試聴のボタンの曲が view の singer.genre・tune と同じ', function (ctx) {
    var id = ui.singerInfo.openId();
    var b = ctx.root.querySelector('[data-listen]');
    if (!b) return ctx.root.querySelector('.of-terms') ? '試聴のボタンがない' : { ok: true, detail: '頼み方のシートでない' };
    var s = findBy(view().singers, 'id', id);
    if (b.getAttribute('data-genre') !== s.genre || b.getAttribute('data-tune') !== String(s.tune) || !ui.music.genres[s.genre]) return '曲が違う';
    if (s.tune < 1 || s.tune > Dopa.config.sound.tunes) return '曲の番号が 1〜' + Dopa.config.sound.tunes + ' の外: ' + s.tune;
    if (b.hasAttribute('data-primary') || b.hasAttribute('data-confirm') || b.disabled || b.getAttribute('aria-pressed') !== 'false') return '試聴のボタンの形が違う';
    var r = b.getBoundingClientRect();
    return r.height < TAP - 0.5 || r.width < TAP - 0.5 ? '試聴のボタンが小さい' : { ok: true, detail: s.genre + ':' + s.tune };
  }, ON);

  // ---- 声がけ済みの顔と取り消し ----
  ui.registerSelfTest('offer：声がけ済みの顔が view.offer.booked の並びで1段に並び、枠の札が合う。取り消しは、取り消せる歌手のシートの中だけ（2回押し・主ボタンでない）', function (ctx) {
    if (mode(ctx.root) !== 'list') return { ok: true, detail: '返事のリール' };
    var b = view().offer.booked;
    var faces = all(ctx.root, '.offer [data-booked]');
    if (faces.map(function (n) { return n.getAttribute('data-info') + ':' + n.getAttribute('data-booked'); }).join() !== b.map(function (x) { return x.singerId + ':' + x.slot; }).join()) return '顔が ' + faces.length + '（view は ' + b.length + '）';
    if (faces.length !== ui.app.state.bookings.length) return '顔の数が bookings と違う';
    for (var i = 0; i < faces.length; i++) {
      if (faces[i].querySelector('.of-bk-slot').textContent !== findBy(Dopa.config.booking.slots, 'key', b[i].slot).short) return b[i].singerId + ' の枠の札が違う';
      if (!!faces[i].querySelector('[data-surged]') !== !!findBy(view().singers, 'id', b[i].singerId).surged) return b[i].singerId + ' の話題の印が違う';
      if (faces[i].getBoundingClientRect().top !== faces[0].getBoundingClientRect().top) return '顔が1段に並んでいない';
    }
    if (ctx.root.querySelector('.screen.offer [data-release]')) return 'シートの外に取り消しのボタンがある';
    if (ui.singerInfo.openId()) return { ok: true, detail: b.length + '組' };
    return restoring(function () {
      for (var k = 0; k < b.length; k++) {
        ctx.root.querySelector('[data-info="' + b[k].singerId + '"][data-booked]').click();
        var r = ctx.root.querySelector('.sg-sheet [data-release="' + b[k].singerId + '"]');
        if (!!r !== !!b[k].release) return b[k].singerId + ' の取り消しのボタンの有無が違う';
        if (r && (!r.hasAttribute('data-confirm') || r.hasAttribute('data-primary') || r.getAttribute('aria-pressed') !== 'false' || r.getBoundingClientRect().height < TAP - 0.5)) return '取り消しのボタンの形が違う';
        ui.singerInfo.close();
      }
      return { ok: true, detail: b.length + '組（取り消せる ' + b.filter(function (x) { return !!x.release; }).length + '組）' };
    });
  }, ON);

  function shownText(box, sel) {
    var n = box.querySelector(sel);
    return shown(n) ? n.textContent : null;
  }
  ui.registerSelfTest('offer：声がけの取り消しは2回押し（1回目は違約金・残り・戻らないことの全部を出すだけ。すぐの二度押しでは取り消さず、2回目で見込みどおり。空いた枠の行が増える）', function (ctx) {
    if (mode(ctx.root) !== 'list') return { ok: true, detail: '返事のリール' };
    if (preset(ctx) === 'release' && !ui.releaseAsk.id()) return '見本 release で、1回目を押した形でない';
    var list = view().offer.booked.filter(function (x) { return !!x.release; });
    if (!list.length) return { ok: true, detail: '取り消せる歌手がいない' };
    return restoring(function () {
      var x = list[list.length - 1];
      var id = x.singerId;
      var v = view();
      var swapped = v.offer.rows.map(function (r) { return r.filledBy ? null : r.cards.filter(function (c) { return isOpen(c) && c.singerId !== r.recommended && !!offerOf(c.singerId); })[0]; }).filter(Boolean);
      swapped.forEach(function (c) { run.choose(c.singerId, 'standard'); });
      ui.show('offer');
      var before = stateText();
      var press = function () {
        ctx.root.querySelector('[data-info="' + id + '"][data-booked]').click();
        var b = ctx.root.querySelector('.sg-sheet [data-release="' + id + '"]');
        b.click();
        return b;
      };
      var b = press();
      if (stateText() !== before || ui.app.screen !== 'offer') return '1回目で state か画面が変わった';
      if (ui.releaseAsk.id() !== id || b.getAttribute('aria-pressed') !== 'true') return '1回目で確かめにならない';
      var box = b.closest('[data-release-box]');
      if (shownText(box, '.rl-penalty') !== ui.fmt.money(x.release.penalty) || shownText(box, '.rl-left') !== ui.fmt.money(x.release.leftAfterBreaks)) return '見込みが view と違う';
      var warn = box.querySelector('.rl-note').innerText;
      var miss = ['声がけ料は戻らない', '今年はもう頼めない', '来年は声がけできず', '断られやすい'].filter(function (w) { return warn.indexOf(w) < 0; });
      if (miss.length) return '確かめの字に ' + miss.join('・') + ' がない';
      if (!shownText(b, '.rl-on') || shownText(b, '.rl-off')) return 'ボタンの字が「もう一度」に変わらない';
      tapAt(b, ui.releaseAsk.at(), GUARD - 1);
      if (stateText() !== before) return 'すぐの二度押しで取り消した';
      ctx.root.querySelector('[data-close]').click();
      if (ui.releaseAsk.id() || stateText() !== before) return '閉じてもやめない';
      b = press();
      tapAt(b, ui.releaseAsk.at(), GUARD);
      var w = view();
      if (w.budget.left !== x.release.leftAfterBreaks || w.offer.count !== v.offer.count - 1) return '取り消した結果が見込みと違う';
      if (ui.singerInfo.openId() || ui.releaseAsk.id()) return '取り消したあとにシートか確かめが残った';
      if (w.offer.rows.length !== v.offer.rows.length + 1) return '空いた枠の行が増えない';
      var bad = rowsProblem(ctx.root);
      if (bad) return '取り消したあと：' + bad;
      // 前からあった行の札が入れかわっていれば字で分かり、消えた札の選びはおすすめに戻る（残った札の選びは残る）
      v.offer.rows.forEach(function (r) {
        var now = findBy(w.offer.rows, 'key', r.key);
        var n = now.filledBy ? 0 : now.cards.filter(function (c) { return !findBy(r.cards, 'singerId', c.singerId); }).length;
        if ((ctx.root.querySelector('[data-row="' + r.key + '"] h3').textContent.indexOf('入れかわった') >= 0) !== n > 0) bad = r.key + ' の「入れかわった」の出方が違う（新しい札 ' + n + '枚）';
        var c = swapped.filter(function (y) { return !!findBy(r.cards, 'singerId', y.singerId); })[0];
        if (c && now.cards.filter(isOpen).some(function (y) { return y.singerId === c.singerId; }) !== (findBy(run.picks(), 'row', r.key).id === c.singerId)) bad = c.singerId + ' の選びが、札の入れかわりと合わない';
      });
      bad = bad || footProblem(ctx.root) || fitProblem(ctx.root);
      if (bad) return '取り消したあと：' + bad;
      var note = ctx.root.querySelector('[data-row="' + x.slot + '"] h3 small');
      if (!shown(note) || note.textContent.indexOf('取り消した') < 0 || note.textContent.indexOf(ui.fmt.money(x.release.penalty)) < 0) return '空いた行の見出しに、払った違約金がない';
      var state = stateText();
      tapAt(primary(ctx.root), run.doneAt(), GUARD - 1);
      return stateText() === state ? { ok: true, detail: id + '：違約金 ' + ui.fmt.money(x.release.penalty) } : '取り消してすぐのタップで、次の操作を出した';
    });
  }, ON);

  ui.registerSelfTest('offer：そろったあとの知らせだけの画面で、取り消しの確かめのあいだは自分で進まず、やめると待ちに戻る', function (ctx) {
    if (mode(ctx.root) !== 'list') return { ok: true, detail: '返事のリール' };
    return restoring(function () {
      var auto = ui.findAction('autoOffer');
      if (auto) ui.app.state = apply(ui.app.state, auto);
      var x = view().offer.booked.filter(function (b) { return !!b.release; })[0];
      if (!x) return { ok: true, detail: '取り消せる歌手がいない' };
      var before = stateText();
      var live = ui.motion.live();
      ui.motion.live(true); // 待ちのタイマーを本物で入れる（この項目は待たないので、鳴る前に止める）
      try {
        ui.show('offer');
        var hint = function () { return ctx.root.querySelector('.nt-text').textContent; };
        if (!ui.notice.state() || !ui.notice.state().ticking) return 'そろったのに待ちがない';
        ctx.root.querySelector('[data-info="' + x.singerId + '"][data-booked]').click();
        if (ui.app.state.phase !== 'offer') return '顔を押したら画面が進んだ';
        ctx.root.querySelector('.sg-sheet [data-release]').click();
        if (!ui.notice.paused() || ui.notice.state().ticking || hint() !== ui.notice.pausedText) return '確かめのあいだも待ちが進んでいる';
        ui.notice.fire();
        if (stateText() !== before) return '確かめのあいだに時間で進んだ';
        ctx.root.querySelector('[data-close]').click();
        if (stateText() !== before || ui.releaseAsk.id() || ui.notice.paused() || !ui.notice.state().ticking || hint() !== ui.notice.text('offer')) return 'やめても待ちに戻らない';
        tapAt(ctx.root.querySelector('.pk-eye'), Math.max(ui.notice.shownAt(), run.doneAt() || 0), GUARD);
        return ui.app.state.phase !== 'offer' ? { ok: true, detail: '確かめで止まり、やめたあとは地を押すと進む' } : 'やめたあと、地を押しても進まない';
      } finally {
        ui.notice.cancel();
        ui.motion.live(live);
      }
    });
  }, ON);

  // 見本が、見せる約束のもの（docs/backlog.md の T-738 の表）を見せているか
  function weak(v) {
    return v.offer.eye.gens.filter(function (g) { return g.state !== 'ok'; }).length;
  }
  function has(v, fn) {
    return cardsOf(v).some(fn);
  }
  var SHOWS = {
    reached: function (v) { return !weak(v) && !v.offer.canProceed && !v.offer.eye.text && run.picks().every(function (p) { return findBy(cardsOf(v), 'singerId', p.id).reason.star; }); },
    gens: function (v) { return weak(v) === 2 && run.picks().every(function (p) { return findBy(cardsOf(v), 'singerId', p.id).reason.star; }); },
    afford: function (v, root) { return run.shown().left >= 0 && !!root.querySelector('.pk-card.on[data-reason="afford"] .pk-in.hl[data-item="cost"]'); },
    picked: function () { return run.picks().some(function (p) { return !p.same; }) && !!run.delta(); },
    declined: function (v) { return !v.offer.canProceed && has(v, function (c) { return c.state === 'declined'; }) && has(v, function (c) { return c.state === 'cast'; }) && has(v, function (c) { return c.state === 'passed'; }); },
    held: function (v) { return has(v, function (c) { return c.state === 'held'; }); },
    fresh: function (v, root) { return root.querySelector('.pk-rows').textContent.indexOf('入れかわった') >= 0; },
    demand: function (v) { return v.offer.demands.some(function (d) { return d.count < d.value; }) && has(v, function (c) { return c.reason.key === 'needed'; }); },
    many: function (v, root) { return v.offer.rows.length === v.offer.need && !root.querySelector('.of-bks'); },
    retire: function (v, root) { return !!root.querySelector('.pk-new[data-item="retiring"]'); },
    full: function (v) { return v.offer.canProceed && !weak(v); },
  };
  ui.registerSelfTest('offer：見本が、見せる約束のものを見せている', function (ctx) {
    var f = SHOWS[preset(ctx)];
    return !f ? SKIP : f(view(), ctx.root) ? { ok: true, detail: preset(ctx) } : '見本 ' + preset(ctx) + ' が見せるはずのものがない';
  }, ON);

  // ---- 音・振動（FX7）と秒数 ----
  ui.registerSelfTest('offer：見本と自己テストでは音も振動もなく、AudioContext を作らず、リールも曲も止まっている。返事のリールの長さが config のとおり', function () {
    var on = function (list, key) { return list.filter(function (e) { return e[key]; }).length; };
    if (on(ui.sound.log, 'played') || on(ui.vibe.log, 'done') || ui.sound.created()) return '音か振動が出た';
    if (ui.reel.spinning() || ui.music.playing()) return 'リールか曲が動いている';
    var t = Dopa.config.timing;
    var want = t.offerSpin * 1000 * (ui.motion.reduced() ? t.reducedMotion : 1) / (ui.pace.fast() ? t.fastForward : 1);
    var got = ui.motion.ms('offerSpin');
    return Math.abs(got - want) < 1e-9 ? { ok: true, detail: got + 'ms' } : got + 'ms（期待 ' + want + 'ms）';
  }, ON);
})();
