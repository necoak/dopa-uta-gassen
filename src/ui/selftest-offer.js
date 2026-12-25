// 画面 offer（歌手の打診。T-719）の自己テスト。検査用の1枚 dist/index.test.html にだけ入る。
// シートの開け閉めと顔（6U2・6U4）は selftest-singer.js、降りる会社の箱は selftest-binds.js が見る。
// 操作を出す項目は、終わったら state と見せ方（選び・返事の途中・シート・取り消しの確かめ）を元に戻す
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var ON = { screen: 'offer' };
  var CARDS = 3; // 1行の札の数（企画書16.8）
  var TAP = 44;
  var GUARD = ui.notice.tapGuardMs;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }
  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }
  function all(root, sel) {
    return Array.prototype.slice.call(root.querySelectorAll(sel));
  }
  function shown(n) {
    var r = n ? n.getBoundingClientRect() : null;
    return !!r && r.width > 0 && r.height > 0;
  }
  function stateText() {
    return JSON.stringify(ui.app.state);
  }
  function preset(ctx) {
    return ctx.params && ctx.params.preset;
  }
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
  function tapAt(n, at, ms) {
    var e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
    Object.defineProperty(e, 'timeStamp', { value: at + ms });
    n.dispatchEvent(e);
  }
  function restoring(fn) {
    var app = ui.app;
    var keep = { state: app.state, events: app.events, seed: app.seed, live: app.live, record: app.record };
    var asked = ui.releaseAsk.id();
    var sheet = ui.singerInfo.openId();
    var back = ui.offerRun.save();
    try {
      return fn();
    } finally {
      Object.keys(keep).forEach(function (k) { app[k] = keep[k]; });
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

  // ---- 行と札 ----
  // いまの画面の行と札が view のとおりか（並びは、先に決まった場所がなければ view の順）。悪ければその文
  function rowsProblem(root, ordered) {
    var v = view();
    var rows = all(root, '.offer [data-row]');
    if (rows.map(function (r) { return r.getAttribute('data-row'); }).join() !== v.offer.rows.map(function (r) { return r.key; }).join()) return '行が ' + rows.length + '（view は ' + v.offer.rows.length + '）';
    for (var i = 0; i < rows.length; i++) {
      var r = v.offer.rows[i];
      var got = all(rows[i], '[data-singer]').map(function (n) { return n.getAttribute('data-singer'); });
      var want = r.cards.map(function (c) { return c.singerId; });
      if (got.length > CARDS) return r.key + ' に ' + got.length + '枚';
      if (ordered ? got.join() !== want.join() : got.slice().sort().join() !== want.slice().sort().join()) return r.key + ' の札が ' + got.join() + '（view は ' + want.join() + '）';
      if (rows[i].getAttribute('data-filled') !== r.filledBy) return r.key + ' の決まった歌手が違う';
      if (rows[i].querySelector('.cr-head').textContent.indexOf(r.label) !== 0) return r.key + ' の見出しが違う';
      if (!!rows[i].querySelector('[data-demand-row]') !== r.demand) return r.key + ' の「約束」の印が view と違う';
      for (var k = 0; k < r.cards.length; k++) {
        var c = r.cards[k];
        var n = node(root, c.singerId);
        if (n.getAttribute('data-state') !== c.state) return c.singerId + ' の状態が ' + n.getAttribute('data-state');
        if (n.disabled !== !offerOf(c.singerId)) return c.singerId + '（' + c.state + '）の押せる／押せないが actions() と違う';
        if (c.state === 'declined' && (!n.disabled || n.querySelector('.sc-big').textContent !== '断られた')) return c.singerId + ' の断られた札が違う';
        if (c.state === 'cast' && n.querySelector('.sc-big').textContent !== '決定') return c.singerId + ' の決まった札が違う';
      }
    }
    var out = all(root, '[data-singer]').filter(function (n) { return !n.closest('[data-row]'); });
    return out.length ? '行の外に歌手の札がある' : null;
  }
  ui.registerSelfTest('offer：空いた枠ごとに1行・札は' + CARDS + '枚まで。行と札の数・並び・状態が view.offer.rows と同じで、断られた札と決まった札は押せない', function (ctx) {
    if (mode(ctx.root) !== 'list') return { ok: true, detail: '返事のリール' };
    return rowsProblem(ctx.root, true) || { ok: true, detail: view().offer.rows.map(function (r) { return r.cards.length; }).join('・') + '枚' };
  }, ON);

  // 印とひと言の決まり（合わせて2つまで。保留・今年で引退・今年の話題・指名・約束 → ひと言）
  function tagsOf(c, s) {
    if (c.state === 'declined') return [];
    var out = [];
    if (c.state === 'held') out.push('もう一度頼める');
    if (s.retiring) out.push(s.lastStage ? 'ラストステージ' : '今年で引退');
    if (c.boost !== null) out.push('今年の話題 +' + c.boost);
    if (c.state !== 'cast') out = out.concat(s.nominatedBy ? ['指名'] : [], c.demandedBy.length ? ['約束'] : [], c.labels.map(function (x) { return x.label; }));
    return out.slice(0, 2);
  }
  // 札の字：断られる確率（いちばん大きい字）・相場・名前・印とひと言だけ。悪ければその文
  function textProblem(root) {
    ui.endMotion(root);
    var v = view();
    var list = cardsOf(v);
    var picks = ui.offerRun.picks();
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      var s = findBy(v.singers, 'id', c.singerId);
      var n = node(root, c.singerId);
      if (n.getAttribute('aria-pressed') !== String(!!picks[c.singerId]) || !!n.querySelector('.sc-ok') !== !!picks[c.singerId]) return s.name + ' の選択が違う';
      if (picks[c.singerId] && picks[c.singerId] !== 'standard') continue;
      var tags = tagsOf(c, s);
      var got = all(n, '.sc-mark, .sc-lb').map(function (x) { return x.textContent; });
      if (got.slice().sort().join() !== tags.slice().sort().join()) return s.name + ' の印が ' + got.join('・') + '（' + tags.join('・') + ' のはず）';
      if (tags.length && !all(n, '.sc-mark, .sc-lb').some(shown)) return s.name + ' の印が1つも見えない';
      var num = c.state === 'declined' ? '断られた' : c.state === 'cast' ? '決定' : '断られる' + c.refusal.standard.pLabel + ui.fmt.money(c.refusal.standard.amount);
      if (n.querySelector('.sc-num').textContent !== num) return s.name + ' の数が「' + n.querySelector('.sc-num').textContent + '」（' + num + ' のはず）';
      if (n.textContent.replace('✓', '').length !== (s.name + num + tags.join('')).length) return s.name + ' の札に、決めたもの以外の字がある：' + n.textContent;
      if (isOpen(c)) {
        var big = parseFloat(getComputedStyle(n.querySelector('.sc-big')).fontSize);
        if (all(n, '.fitn, .sc-cap, .sc-sub, .sc-mark, .sc-lb').some(function (x) { return parseFloat(getComputedStyle(x).fontSize) >= big; })) return '断られる確率がいちばん大きい字でない';
      }
    }
    return null;
  }
  ui.registerSelfTest('offer：札の断られる確率・相場・名前・印とひと言（保留・引退・話題・指名・約束が先。2つまで）が view と同じで、ほかの字がない', function (ctx) {
    if (mode(ctx.root) !== 'list') return { ok: true, detail: '返事のリール' };
    var bad = textProblem(ctx.root);
    if (bad || !plain(ctx.root) || view().offer.canProceed) return bad || { ok: true, detail: '札 ' + cardsOf(view()).length + '枚' };
    // 起きにくい組み合わせ：保留・引退・話題・指名・約束が全部そろった歌手
    return restoring(function () {
      var id = openCards(view())[0].singerId;
      bad = ui.withView(function (v) {
        var c = findBy(cardsOf(v), 'singerId', id);
        var s = findBy(v.singers, 'id', id);
        s.retiring = true;
        s.nominatedBy = 's1';
        c.boost = 10.5;
        c.demandedBy = ['s1'];
      }, function () {
        ui.show('offer');
        return textProblem(ctx.root) || fitProblem(ctx.root);
      });
      return bad ? '全部そろった歌手：' + bad : { ok: true, detail: '札 ' + cardsOf(view()).length + '枚' };
    });
  }, ON);

  // ---- 大きさ ----
  // 札の字の重なり・主ボタン・押せる場所。whole なら、行の箱を送らずに全部見えるか。悪ければその文
  function fitProblem(root, whole) {
    ui.endMotion(root);
    var box = root.querySelector('.bk-rows');
    var go = primary(root).getBoundingClientRect();
    if (go.bottom > window.innerHeight + 1 || go.height < TAP - 0.5) return '主ボタンが画面の外か、低い';
    if (whole && box.scrollHeight > box.clientHeight + 1) return '行の中身 ' + box.scrollHeight + 'px が箱 ' + box.clientHeight + 'px に入らない';
    var cells = all(root, '.sc');
    for (var i = 0; i < cells.length; i++) {
      var bad = ui.cardProblem(cells[i]);
      if (bad) return bad;
    }
    var btns = all(root, '.screen.offer button');
    for (var k = 0; k < btns.length; k++) {
      var r = btns[k].getBoundingClientRect();
      if (r.width < TAP - 0.5 || r.height < TAP - 0.5) return '「' + (btns[k].getAttribute('aria-label') || btns[k].textContent) + '」が ' + Math.round(r.width) + '×' + Math.round(r.height);
      if (r.left < -1 || r.right > window.innerWidth + 1) return '「' + btns[k].textContent + '」が横にはみ出す';
    }
    return null;
  }
  // 送らずに見せる約束：2行は高さ560・幅320 から、3行は高さ640・幅360 から（それより多い年は送ってよい）
  function promised(n) {
    return n <= 2 ? window.innerHeight >= 560 : n === 3 && window.innerHeight >= 640 && window.innerWidth >= 360;
  }
  ui.registerSelfTest('offer：2行（高さ560・幅320 から）と3行（360×640 から）は送らずに全部見え、札の中の字が切れない・重ならない。押せる場所は44px 以上', function (ctx) {
    var n = view().offer.rows.length;
    var bad = fitProblem(ctx.root, promised(n));
    if (bad) return bad;
    if (!plain(ctx.root)) return { ok: true, detail: n + '行' };
    return restoring(function () {
      var out = [n + '行'];
      // 声がけを1組・2組取り消した3行・4行（取り消した直後の知らせが出ている形と、出ていない形）
      for (var i = 0; i < 2; i++) {
        var b = view().offer.booked.filter(function (x) { return !!x.release; })[0];
        if (!b) break;
        ui.act(act('releaseBooking', { singerId: b.singerId }));
        for (var e = 0; e < 2; e++) {
          ui.show('offer');
          var m = view().offer.rows.length;
          var wrong = fitProblem(ctx.root, promised(m));
          if (wrong) return m + '行' + (e ? '' : '（取り消した直後）') + '：' + wrong;
          ui.app.events = [];
        }
        out.push(view().offer.rows.length + '行');
      }
      return { ok: true, detail: out.join('・') + '。箱 ' + ctx.root.querySelector('.bk-rows').clientHeight + 'px' };
    });
  }, ON);

  ui.registerSelfTest('offer：いちばん長い名前（名簿・デビューするグループ）でも、札の名前が切れずに全部見える', function (ctx) {
    if (!plain(ctx.root)) return { ok: true, detail: 'この見本では見ない' };
    return restoring(function () {
      var names = ui.longestNames();
      var worst = 1;
      var bad = [names.roster[0], names.made].map(function (name) {
        return ui.withView(function (v) { v.singers.forEach(function (s) { s.name = name; }); }, function () {
          ui.show('offer');
          ui.endMotion(ctx.root);
          var list = all(ctx.root, '.offer .fitn:not(.bk-info-text)');
          for (var i = 0; i < list.length; i++) {
            if (!shown(list[i])) continue;
            var a = list[i].getBoundingClientRect();
            var b = list[i].firstChild.getBoundingClientRect();
            if (list[i].textContent.indexOf(name) !== 0 || b.right > a.right + 1 || b.left < a.left - 1) return name + ' が切れる（' + Math.round(b.width) + ' / ' + Math.round(a.width) + '）';
            if (list[i].closest('.sc')) worst = Math.min(worst, b.width / list[i].firstChild.offsetWidth);
          }
          return null;
        });
      }).filter(Boolean)[0];
      if (bad) return bad;
      return worst < 0.6 ? '名前を詰めすぎ（' + worst.toFixed(2) + '倍）' : { ok: true, detail: 'いちばん詰めて ' + worst.toFixed(2) + '倍' };
    });
  }, ON);

  // ---- 見出し・いちばん下 ----
  ui.registerSelfTest('offer：そろった数・残り・主ボタンの字と押せる／押せない・おまかせが view と actions() に合い、主ボタンがいちばん下にある', function (ctx) {
    var o = view().offer;
    var b = primary(ctx.root);
    var held = b.hasAttribute('data-sheet-held');
    if (b.disabled && !held) return '主ボタンが押せない';
    var low = all(ctx.root, '.screen.offer button').filter(function (n) { return n.getBoundingClientRect().bottom > b.getBoundingClientRect().bottom + 1 && !n.closest('.scroll'); });
    if (low.length) return '主ボタンより下に「' + low[0].textContent + '」がある';
    if (mode(ctx.root) === 'spin') return b.textContent === '返事を全部見る' && !ctx.root.querySelector('[data-auto]') ? { ok: true, detail: '返事のリール' } : '返事のリールの主ボタンが「' + b.textContent + '」';
    if (ctx.root.querySelector('.of-count-num').textContent !== o.count + '／' + o.need + '組') return 'そろった数が違う';
    if (ctx.root.querySelector('[data-left]').textContent !== ui.fmt.money(view().budget.left)) return '残りが違う';
    var n = Object.keys(ui.offerRun.picks()).length;
    var want = o.canProceed ? '決めて先へ' : n ? '選んだ' + n + '組に頼む' : 'おまかせで残りを埋める';
    if (b.textContent.indexOf(want) !== 0) return '主ボタンが「' + b.textContent + '」（' + want + ' のはず）';
    var auto = all(ctx.root, '[data-auto]');
    if (auto.length !== (ui.findAction('autoOffer') ? 1 : 0) || (auto[0] && (auto[0] === b) !== !n)) return 'おまかせのボタンが違う';
    if (!!ctx.root.querySelector('.screen.offer [data-info].bk-more') === o.canProceed) return '「くわしく」の有無が違う';
    // そろったあとだけ知らせだけの画面（T-620）
    if (!!ctx.root.querySelector('.screen[data-notice="hold"]') !== o.canProceed) return '知らせだけの画面の目印が違う';
    return { ok: true, detail: b.textContent };
  }, ON);

  // 約束：見出しの2行目が demands と同じ。もう果たせないときは、会社が降りることを書く。問われなくなった指名も字で出る
  ui.registerSelfTest('offer：約束（出演の要求）の組数が view.offer.demands と同じで、もう足りないときは「会社が降りる」と出る。2社ぶん・問われなくなった指名でも入る', function (ctx) {
    var look = function (list) {
      var bad = list.filter(function (d) { return !d.ok; });
      var nodes = all(ctx.root, '.offer [data-demand]');
      if (nodes.map(function (n) { return n.getAttribute('data-demand'); }).join() !== (bad.length ? bad : list).map(function (d) { return d.sponsorId; }).join()) return '約束の数が ' + nodes.length;
      for (var i = 0; i < nodes.length; i++) {
        var d = findBy(list, 'sponsorId', nodes[i].getAttribute('data-demand'));
        if (nodes[i].textContent.indexOf(d.count + '/' + d.value + '組') < 0 || (nodes[i].textContent.indexOf('✓') >= 0) !== d.count >= d.value) return '「' + nodes[i].textContent + '」が view と違う';
        if (ui.demandHidden(nodes[i])) return ui.demandHidden(nodes[i]);
      }
      var warn = ctx.root.querySelector('.bk-short');
      if (!!warn !== bad.length > 0 || (warn && (!shown(warn) || warn.textContent.indexOf('会社が降りる') < 0))) return '「会社が降りる」の出方が違う';
      return null;
    };
    var now = look((ui.offerRun.state() ? null : view().offer.demands) || []);
    if (mode(ctx.root) === 'spin') return { ok: true, detail: '返事のリール' };
    if (now) return now;
    if (preset(ctx) === 'demand' && view().offer.rows.filter(function (r) { return r.demand; }).length < 1) return '見本 demand に約束の行がない';
    if (!plain(ctx.root)) return { ok: true, detail: '約束 ' + view().offer.demands.length };
    return restoring(function () {
      var two = Dopa.config.sponsor.options.filter(function (o) { return o.binds.some(function (b) { return b.key === 'castCount'; }); }).slice(0, 2);
      var bad = [true, false].map(function (ok) {
        return ui.withView(function (v) {
          v.offer.demands = two.map(function (o) { return { sponsorId: o.id, text: '', value: 3, count: 1, lack: 2, ok: ok }; });
          v.policy.binds = [{ sponsorId: 's1', key: 'nominate', text: '', screens: ['booking', 'offer', 'order'], singerId: v.singers[0].id, slot: 'tori', off: true, offText: Dopa.config.sponsor.bindTexts.off.suspended }];
        }, function () {
          ui.show('offer');
          var off = ctx.root.querySelector('[data-off]');
          if (!shown(off) || off.textContent !== Dopa.config.sponsor.bindTexts.off.suspended) return '問われなくなった指名が出ない';
          return look(view().offer.demands) || fitProblem(ctx.root, promised(view().offer.rows.length));
        });
      }).filter(Boolean)[0];
      return bad ? '2社の形：' + bad : { ok: true, detail: '約束 ' + view().offer.demands.length };
    });
  }, ON);

  // ---- 選ぶ・頼む ----
  // 行ごとの札の場所（{ 行: { 歌手: [x, y] } }。行の箱の送り位置を足す＝入れかわった行を見せるために送ることはある）
  function places(root) {
    ui.endMotion(root);
    var out = {};
    var y = root.querySelector('.offer .bk-rows').scrollTop;
    all(root, '.offer [data-row]').forEach(function (r) {
      var at = (out[r.getAttribute('data-row')] = {});
      all(r, '[data-singer]').forEach(function (n) {
        var q = n.getBoundingClientRect();
        at[n.getAttribute('data-singer')] = [Math.round(q.left), Math.round(q.top + y)];
      });
    });
    return out;
  }
  ui.registerSelfTest('offer：札を押すと選ぶ／外す。1行に1人で、主ボタンの組数と額が選んだとおり。予算を超えると「ケチ進行」と出る', function (ctx) {
    var v = view();
    if (!plain(ctx.root) || v.offer.canProceed) return { ok: true, detail: 'この見本では見ない' };
    return restoring(function () {
      ui.offerRun.save()();
      Object.keys(ui.offerRun.picks()).forEach(function (id) { node(ctx.root, id).click(); });
      var before = stateText();
      var at = JSON.stringify(places(ctx.root));
      var rows = v.offer.rows.filter(function (r) { return !r.filledBy; });
      var sum = 0;
      for (var i = 0; i < rows.length; i++) {
        var list = rows[i].cards.filter(isOpen);
        list.forEach(function (c) { node(ctx.root, c.singerId).click(); });
        var last = list[list.length - 1];
        sum = Dopa.money.round(sum + last.refusal.standard.amount);
        var on = all(ctx.root, '[data-row="' + rows[i].key + '"] [aria-pressed="true"]').map(function (n) { return n.getAttribute('data-singer'); });
        if (on.join() !== last.singerId) return rows[i].key + ' で選んでいるのが ' + on.join() + '（1人だけのはず）';
        if (ctx.root.querySelector('.bk-more').getAttribute('data-info') !== last.singerId) return '「くわしく」が最後に押した歌手でない';
        var text = primary(ctx.root).textContent;
        if (text.indexOf('選んだ' + (i + 1) + '組に頼む') !== 0 || text.indexOf(ui.fmt.money(sum)) < 0) return '主ボタンが「' + text + '」（' + (i + 1) + '組・' + sum + '）';
      }
      var bad = textProblem(ctx.root);
      if (bad) return bad;
      if (JSON.stringify(places(ctx.root)) !== at) return '選んだら札の場所が動いた';
      bad = ui.withView(function (x) {
        x.budget.left = 0;
        cardsOf(x).forEach(function (c) { if (isOpen(c)) c.refusal.standard.over = true; });
      }, function () {
        ui.show('offer');
        var w = ctx.root.querySelector('[data-over]');
        return !shown(w) || w.textContent.indexOf('ケチ進行') < 0 ? 'ケチ進行の注意がない' : fitProblem(ctx.root);
      });
      if (bad) return '予算を超えるとき：' + bad;
      ui.show('offer');
      if (!!ctx.root.querySelector('[data-over]') !== sum > v.budget.left) return 'ケチ進行の注意の出方が違う';
      all(ctx.root, '.offer [aria-pressed="true"][data-singer]').forEach(function (n) { node(ctx.root, n.getAttribute('data-singer')).click(); });
      if (primary(ctx.root).textContent.indexOf('おまかせ') !== 0 || Object.keys(ui.offerRun.picks()).length) return 'もう一度押しても外れない';
      if (stateText() !== before) return '選んだだけで state が変わった';
      return { ok: true, detail: rows.length + '行' };
    });
  }, ON);

  // そろうまで、1行に1人ずつ選んで頼む。1回ごとに：エンジンに出した操作・残った札の場所・断られた札・入れかわりの知らせ
  ui.registerSelfTest('offer：選んだ全員に相場どおりで順に頼む。返事のあとで残った札の場所は動かず、断られた札はその場に残って押せない。入れかわった行は字で分かる', function (ctx) {
    if (!plain(ctx.root) || view().offer.canProceed) return { ok: true, detail: 'この見本では見ない' };
    return restoring(function () {
      Object.keys(ui.offerRun.picks()).forEach(function (id) { node(ctx.root, id).click(); });
      var seen = { decline: 0, hold: 0, fresh: 0, turns: 0 };
      while (!view().offer.canProceed) {
        if (++seen.turns > 60) return 'そろわない';
        var v = view();
        var rows = v.offer.rows.filter(function (r) { return !r.filledBy; });
        // 断られやすい札から選ぶ（入れかわりを見るため）
        rows.forEach(function (r) {
          node(ctx.root, r.cards.filter(isOpen).sort(function (a, b) { return b.refusal.standard.p - a.refusal.standard.p; })[0].singerId).click();
        });
        var want = ui.app.state;
        var ids = v.offer.rows.reduce(function (a, r) { return a.concat(all(ctx.root, '[data-row="' + r.key + '"] [aria-pressed="true"]')); }, []).map(function (n) { return n.getAttribute('data-singer'); });
        if (ids.length !== rows.length) return '選べたのが ' + ids.length + '組';
        var offered = 0;
        ids.forEach(function (id) {
          var a = Dopa.engine.actions(want).filter(function (x) { return x.type === 'offer' && x.singerId === id && x.fee === 'standard'; })[0];
          if (!a) return;
          want = apply(want, a);
          offered++;
          seen[Dopa.engine.view(want).offer.last.answer]++;
        });
        var at = places(ctx.root);
        primary(ctx.root).click();
        if (stateText() !== JSON.stringify(want)) return '頼んだ結果が、選んだ順に offer を出した state と違う';
        if (ui.app.events.filter(function (e) { return e.type === 'offered'; }).length !== offered) return '返事の数が違う';
        var bad = rowsProblem(ctx.root) || textProblem(ctx.root) || fitProblem(ctx.root, promised(view().offer.rows.length));
        if (bad) return seen.turns + '回目のあと：' + bad;
        var now = places(ctx.root);
        view().offer.rows.forEach(function (r) {
          var fresh = r.filledBy ? 0 : r.cards.filter(function (c) { return !at[r.key][c.singerId]; }).length;
          r.cards.forEach(function (c) {
            var was = at[r.key][c.singerId];
            if (was && was.join() !== now[r.key][c.singerId].join()) bad = c.singerId + ' の札が動いた（' + was + ' → ' + now[r.key][c.singerId] + '）';
          });
          var said = ctx.root.querySelector('[data-row="' + r.key + '"] .cr-head').textContent.indexOf('入れかわった') >= 0;
          if (said !== fresh > 0) bad = r.key + ' の「入れかわった」の出方が違う（新しい札 ' + fresh + '枚）';
          if (fresh) seen.fresh++;
        });
        if (bad) return seen.turns + '回目のあと：' + bad;
      }
      return { ok: true, detail: seen.turns + '回で全員（断られた ' + seen.decline + '・保留 ' + seen.hold + '・入れかわった行 ' + seen.fresh + '）' };
    });
  }, ON);

  // H-077 (1)：2行で1人ずつ選んで頼み、1人目が受けて2人目が札から外れたら、まだ頼んでいないことを名前で知らせる
  ui.registerSelfTest('offer：選んで頼んだ歌手が前の返事で候補から外れたら、名前と「まだ頼んでいない」が主ボタンの上に出る。札は動かず、次に頼むと消える', function (ctx) {
    var at = preset(ctx);
    if (at === 'missed' && ui.offerRun.missed().length !== 1) return '見本 missed で、外れた歌手がいない';
    if (at && at !== 'missed') return ui.offerRun.missed().length ? '外れた歌手の知らせが、この見本に出ている' : { ok: true, detail: 'この見本では見ない' };
    var note = function () { return ctx.root.querySelector('.of-missed'); };
    // 知らせの字と場所。悪ければその文
    var look = function (ids, text) {
      var n = note();
      if (!shown(n) || n.getAttribute('data-missed') !== ids.join()) return '知らせが見えない';
      if (n.textContent !== text) return '知らせが「' + n.textContent + '」（' + text + ' のはず）';
      var r = n.getBoundingClientRect();
      var box = ctx.root.querySelector('.bk-rows').getBoundingClientRect();
      if (r.top < box.bottom - 1 || r.bottom > primary(ctx.root).getBoundingClientRect().top + 1) return '知らせが、行の箱と主ボタンの間にない';
      for (var i = 0; i < n.children.length; i++) {
        var q = (n.children[i].querySelector('.fitn-in') || n.children[i]).getBoundingClientRect();
        if (q.left < r.left - 1 || q.right > r.right + 1 || q.top < r.top - 1 || q.bottom > r.bottom + 1) return '知らせの字がはみ出す';
      }
      return shown(ctx.root.querySelector('.bk-info')) ? '知らせと、最後に押した歌手の1行が両方出ている' : null;
    };
    var tail = 'は候補から外れた。まだ頼んでいない';
    var name = function (id) { return findBy(view().singers, 'id', id).name; };
    return restoring(function () {
      var list = ui.offerRun.seekMissed(ui.app.seed);
      if (!list) return '候補から外れる組が見つからない';
      ui.show('offer');
      list.forEach(function (x) { node(ctx.root, x.id).click(); });
      if (note()) return '頼む前から知らせが出ている';
      var was = places(ctx.root);
      primary(ctx.root).click();
      var out = list[1].id;
      var asked = ui.app.events.filter(function (e) { return e.type === 'offered'; }).map(function (e) { return e.singerId; });
      if (asked.join() !== list[0].id || ui.offerRun.missed().join() !== out) return '頼んだのが ' + asked.join() + '、外れたのが ' + ui.offerRun.missed().join();
      var bad = look([out], name(out) + tail) || fitProblem(ctx.root, promised(view().offer.rows.length));
      if (bad) return bad;
      var moved = function () {
        var now = places(ctx.root);
        return Object.keys(now).some(function (r) { return Object.keys(now[r]).some(function (id) { return was[r][id] && was[r][id].join() !== now[r][id].join(); }); });
      };
      if (moved()) return '知らせで札が動いた';
      was = places(ctx.root);
      var next = openCards(view())[0].singerId;
      node(ctx.root, next).click();
      if (moved()) return '知らせのあとに札を選ぶと、札が動いた';
      if (shown(note()) === shown(ctx.root.querySelector('.bk-info'))) return '札を選んだあと、知らせが、最後に押した歌手の1行に戻らない';
      primary(ctx.root).click();
      if (note()) return '次に頼んでも知らせが消えない';
      // いちばん長い名前で、1組・3組
      return ui.withView(function (v) { v.singers.forEach(function (s) { s.name = ui.longestNames().roster[0]; }); }, function () {
        var ids = view().singers.slice(0, 3).map(function (s) { return s.id; });
        ui.offerRun.miss(ids.slice(0, 1));
        bad = look(ids.slice(0, 1), name(ids[0]) + tail);
        ui.offerRun.miss(ids);
        bad = bad || look(ids, name(ids[0]) + '・' + name(ids[1]) + ' ほか1組' + tail);
        return bad ? '長い名前：' + bad : { ok: true, detail: list[0].id + ' が受け、' + out + ' が外れる（seed ' + ui.app.seed + '）' };
      });
    });
  }, ON);

  // 時刻を使わずに、1人ずつ止めた形（freeze）で確かめる
  ui.registerSelfTest('offer：返事のリールは札の場所で回り、まだの返事を先に見せない。途中で押すと全部出て、すぐの二度押しでは飛ばさず、出た直後のタップでは何も頼まない', function (ctx) {
    var run = ui.offerRun.state();
    if (preset(ctx) === 'spinning' && !run) return '見本 spinning が途中で止まっていない';
    if (!run && (!plain(ctx.root) || view().offer.canProceed)) return { ok: true, detail: 'この見本では見ない' };
    var label = function (k) { return findBy(Dopa.config.offer.answers, 'key', k).label; };
    var look = function (before, list, i) {
      if (mode(ctx.root) !== 'spin') return '返事のリールの面でない';
      var got = all(ctx.root, '.offer .sc.done');
      if (got.length !== i) return '返事の出た札が ' + got.length + '（' + i + ' のはず）';
      for (var k = 0; k < i; k++) {
        var reel = node(ctx.root, list[k].singerId).querySelector('[data-reel="stopped"]');
        if (!reel || reel.textContent !== label(list[k].answer)) return (k + 1) + '人目の返事が offered と違う';
      }
      var spin = all(ctx.root, '[data-reel="spinning"]');
      if (spin.length !== 1 || spin[0].closest('[data-singer]').getAttribute('data-singer') !== list[i].singerId) return (i + 1) + '人目のリールが、その歌手の札にない';
      var n = before.offer.count + list.slice(0, i).filter(function (e) { return e.answer === 'accept'; }).length;
      if (ctx.root.querySelector('.of-count-num').textContent !== n + '／' + before.offer.need + '組') return 'そろった数が、まだの返事を先に見せている';
      if (!all(ctx.root, '.offer [data-singer]').every(function (b) { return b.disabled; })) return '回っているあいだに札が押せる';
      return fitProblem(ctx.root);
    };
    if (run) {
      var now = look({ offer: { count: Number(ctx.root.querySelector('.of-count-num').textContent.split('／')[0]) - run.list.slice(0, run.i).filter(function (e) { return e.answer === 'accept'; }).length, need: view().offer.need } }, run.list, run.i);
      if (now) return now;
    }
    return restoring(function () {
      if (run) return { ok: true, detail: '見本の途中 ' + run.i + '/' + run.list.length };
      var before = view();
      var list = [];
      before.offer.rows.forEach(function (r) {
        var c = r.cards.filter(isOpen)[0];
        if (r.filledBy || !c || !offerOf(c.singerId)) return;
        ui.act(offerOf(c.singerId));
        list = list.concat(ui.app.events);
      });
      var state = stateText();
      for (var i = 0; i < list.length; i++) {
        ui.offerRun.freeze(before, list, i);
        var bad = look(before, list, i);
        if (bad) return (i + 1) + '人目で止めた形：' + bad;
      }
      var at = ui.offerRun.state().at;
      tapAt(primary(ctx.root), at, at ? GUARD - 1 : -1);
      if (mode(ctx.root) !== 'spin') return '回し始めてすぐの二度押しで飛ばした';
      tapAt(primary(ctx.root), performance.now(), GUARD);
      if (mode(ctx.root) !== 'list') return '押しても返事が全部出ない';
      if (stateText() !== state) return '返事を出すだけなのに、エンジンに操作を出した';
      bad = rowsProblem(ctx.root) || textProblem(ctx.root);
      if (bad) return '全部出たあと：' + bad;
      tapAt(primary(ctx.root), ui.offerRun.doneAt(), GUARD - 1);
      if (stateText() !== state) return '返事が出てすぐのタップで、次の操作を出した';
      tapAt(primary(ctx.root), Math.max(ui.offerRun.doneAt(), ui.notice.shownAt() || 0), GUARD);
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
    var picked = ui.offerRun.picks()[id] || null;
    for (var i = 0; i < btns.length; i++) {
      var r = card.refusal[fees[i]];
      var want = r ? ui.fmt.money(r.amount) + '断られる ' + r.pLabel : ui.fmt.money(x.fee).replace('億円', '') + '＋' + ui.fmt.money(x.cost) + '必ず受ける';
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
    if (preset(ctx) === 'farewell' && ui.offerRun.picks()[id] !== 'stage') return '見本 farewell で無理な演出を選んでいない';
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
        ui.singerInfo.open(sid);
        var bad = termsProblem(ctx.root, sid);
        if (bad) return bad;
        ctx.root.querySelector('.sg-sheet [data-fee="' + fees[i] + '"]').click();
        bad = termsProblem(ctx.root, sid);
        if (bad) return fees[i] + ' を選んだあと：' + bad;
        if (stateText() !== JSON.stringify(start)) return '提示を選んだだけで state が変わった';
        ctx.root.querySelector('[data-close]').click();
        var x = card.farewellStage;
        var amount = fees[i] === 'stage' ? Dopa.money.round(x.fee + x.cost) : card.refusal[fees[i]].amount;
        if (node(ctx.root, sid).getAttribute('data-fee') !== fees[i] || node(ctx.root, sid).querySelector('.sc-sub').textContent !== ui.fmt.money(amount)) return fees[i] + ' を選んでも札が変わらない';
        bad = fitProblem(ctx.root);
        if (bad) return fees[i] + ' を選んだ札：' + bad;
        var picks = ui.offerRun.picks();
        if (picks[sid] !== fees[i]) return '選びが違う';
        // ほかの行の選びは外して、この歌手だけに頼む
        Object.keys(picks).forEach(function (k) { if (k !== sid) node(ctx.root, k).click(); });
        if (primary(ctx.root).textContent.indexOf(ui.fmt.money(amount)) < 0) return '主ボタンの額が違う';
        var a = fees[i] === 'stage' ? act('offerFarewellStage', { singerId: sid }) : offerOf(sid, fees[i]);
        var want = JSON.stringify(apply(start, a));
        primary(ctx.root).click();
        if (stateText() !== want) return fees[i] + ' で頼んだ state が違う';
        if (fees[i] === 'stage' && (view().offer.last.answer !== 'accept' || view().budget.left !== x.leftAfter)) return '無理な演出の結果が見込みと違う';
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
      if (faces[i].querySelector('.sg-booked').textContent !== findBy(Dopa.config.booking.slots, 'key', b[i].slot).short) return b[i].singerId + ' の枠の札が違う';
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
      Object.keys(ui.offerRun.picks()).forEach(function (x) { ui.offerRun.pick(x, null); });
      v.offer.rows.forEach(function (r) { var c = r.filledBy ? null : r.cards.filter(isOpen).pop(); if (c) ui.offerRun.pick(c.singerId, 'standard'); });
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
      // 前からあった行の札が入れかわっていれば字で分かり、消えた札の選びは残らない（残った札の選びは残る）
      v.offer.rows.forEach(function (r) {
        var now = findBy(w.offer.rows, 'key', r.key);
        var n = now.filledBy ? 0 : now.cards.filter(function (c) { return !findBy(r.cards, 'singerId', c.singerId); }).length;
        if ((ctx.root.querySelector('[data-row="' + r.key + '"] .cr-head').textContent.indexOf('入れかわった') >= 0) !== n > 0) bad = r.key + ' の「入れかわった」の出方が違う（新しい札 ' + n + '枚）';
        var was = r.filledBy ? null : r.cards.filter(isOpen).pop();
        var stay = was && now.cards.filter(isOpen).some(function (c) { return c.singerId === was.singerId; });
        if (was && !!stay !== !!ui.offerRun.picks()[was.singerId]) bad = was.singerId + ' の選びが、札の入れかわりと合わない';
      });
      if (bad) return '取り消したあと：' + bad;
      var note = ctx.root.querySelector('.of-gone');
      if (!shown(note) || note.textContent.indexOf(ui.fmt.money(x.release.penalty)) < 0 || note.getBoundingClientRect().right > window.innerWidth) return '払った違約金の1行がないか、はみ出す';
      var state = stateText();
      tapAt(primary(ctx.root), ui.offerRun.doneAt(), GUARD - 1);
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
        tapAt(ctx.root.querySelector('.of-status'), Math.max(ui.notice.shownAt(), ui.offerRun.doneAt() || 0), GUARD);
        return ui.app.state.phase !== 'offer' ? { ok: true, detail: '確かめで止まり、やめたあとは地を押すと進む' } : 'やめたあと、地を押しても進まない';
      } finally {
        ui.notice.cancel();
        ui.motion.live(live);
      }
    });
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
