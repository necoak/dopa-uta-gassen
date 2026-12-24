// 画面 booking（出演交渉。T-718。企画書16.8、docs/api.md 12.9、見本 docs/mock/singer-pick.html。D-086・D-087）。
// view.booking を描き、actions() が出した操作（toggleCandidate・pickTier・proceed）をそのまま出すだけ（UC2）。候補・確率・上乗せ・おすすめ・
// スロットの止まる目は、どれもエンジンの値。画面では乱数を引かない。見た目は src/styles/booking.css、札は src/ui/cards.js。
//
// 画面の作り（1画面に5行。タブも歌手の一覧もない。目印は #app の data-stage）
// - data-stage="pick"：行（[data-row]）ごとに札が3枚まで（[data-singer][data-tier]。選んでいれば aria-pressed="true"）。列の見出し
//     （[data-tier-all]）でその列をまとめて選ぶ。札に出すのは 顔・名前・当たりの上乗せ・当たりの確率・ひと言（指名と約束の印を先に、2つまで）だけ。
//     額は主ボタンの中の合計と、最後に押した歌手の1行（[data-last]。高さ640以上）。ほかは「くわしく」[data-info] のシート
// - data-stage="spun"：1回目の proceed のあと。行の場所でスロットが曲順の前から順に回る。view には初めから全部の結果が入っているので、
//     回し終わるまで、まだの組の結果・当たりの数・合計を画面に出さない（run.i より後ろは「当たれば」のまま）
//     回っているあいだにどこかを押すと残りの結果が全部出る（エンジンには何も出さない）。全部出たら ui.notice.arm（触らなければ自分で進む。
//     待ちはここから数える。すぐの二度押しは受けない）。2回目の proceed は ui.notice か主ボタンが出す
// - 約束（view.booking.demands）は見出しの2行目。ok が false なら「足りなくなる」。指名を外して降りる会社が出るときは T-714 の箱と2回押し
//   （1回目の proceed に付ける。箱の場所は booking.css：高さ740より低い画面では列の見出しの場所、ほかは最後に押した歌手の1行の場所）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // ---- 画面だけの数（UC6。ゲームの数ではない） ----
  var PRESET_TRIES = 300; // 見本を探すシードの数
  var DEMAND_KEY = 'castCount';
  var GLYPH = { note: '♪', star: '★', seven: '7', heart: '♥\uFE0E' }; // リールの目の見た目（目のキーは config.booking.spin.symbols）
  var STOP_AT = [0.53, 0.77]; // 1本目・2本目の止まる時（1組の回る秒数 bookingSpin に対する割合）
  var STOP_AT_LONG = [0.3, 0.52]; // 大穴だけは早く2本止めて、3本目を長く待たせる（1組の長さは変えない）

  // 最後に押した歌手（くわしくの相手）・直前に押した札（小さな動き）・見本のとちゅうで止める組の番号
  var sel = { key: null, last: null, just: null, freeze: null };
  // スロットの進み：{ key, spins, i（いま回っている組。spins.length なら全部出た）, at（始めた時刻）, timer, still }
  var run = null;
  var doneKey = null; // 結果を全部見せ終わった年（描き直しても回し直さない）
  ui.onNewGame(function () {
    sel.key = sel.last = sel.just = sel.freeze = null;
    run = null;
    doneKey = null;
  });

  function view() {
    return Dopa.engine.view(ui.app.state);
  }
  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }
  function singerOf(v, id) {
    return findBy(v.singers, 'id', id);
  }
  function screenKey(v) {
    return ui.app.seed + ':' + v.year;
  }
  function tierOf(key) {
    return findBy(Dopa.config.booking.tiers, 'key', key);
  }
  // いちばん派手な段（大穴）
  function isLong(tier) {
    var t = Dopa.config.booking.tiers;
    return t[t.length - 1].key === tier;
  }
  function plus(x) {
    return '+' + Math.round(x * 10) / 10;
  }
  function percent(p) {
    return Math.round(p * 100) + '%';
  }
  function sumOf(b) {
    return b.totals.deposit + b.totals.rest;
  }
  function pickCount(b) {
    return b.slots.filter(function (x) { return !!x.singerId; }).length;
  }

  // ---- 選ぶ ----
  function toggle(id, e) {
    if (!ui.act(ui.findAction('toggleCandidate', 'singerId', id))) return;
    sel.last = id;
    redraw(id, e, '[data-singer="' + id + '"]');
  }
  function pickTier(tier, e) {
    if (!ui.act(ui.findAction('pickTier', 'tier', tier))) return;
    sel.last = null; // まとめて選んだあとは、いちばん下の行（大トリ）で選んだ歌手
    redraw('tier', e, '[data-tier-all="' + tier + '"]');
  }
  // 描き直す。行の箱の送り（降りる会社の箱が出ているときだけ動く）と、キーボードの位置は残す
  function redraw(just, e, at) {
    var box = document.querySelector('.bk-rows');
    var top = box ? box.scrollTop : 0;
    if (ui.motion.active()) ui.sound.cue('stop');
    sel.just = ui.motion.active() && !ui.motion.reduced() ? just : null;
    ui.route();
    sel.just = null;
    box = document.querySelector('.bk-rows');
    if (box) box.scrollTop = top;
    if (e && !(e.detail > 0)) {
      var b = document.querySelector('.screen.booking ' + at);
      if (b) b.focus({ preventScroll: true });
    }
  }

  // 札の印とひと言：指名 → 約束 → ひと言（合わせて2つまで。企画書16.8）
  function tagsOf(card) {
    var out = [];
    if (card.nominatedBy) out.push({ mark: true, key: 'nominee', label: '指名' });
    if (card.demandedBy.length) out.push({ mark: true, key: 'demand', label: '約束' });
    card.labels.forEach(function (x) { out.push({ mark: false, key: x.key, label: x.label }); });
    return out.slice(0, Dopa.config.booking.labelMax);
  }
  function cardNode(v, card, still) {
    return ui.singerCard(singerOf(v, card.singerId), {
      tone: card.tier,
      big: plus(card.value),
      sub: '当たり' + percent(card.prob),
      tags: tagsOf(card),
      pressed: card.picked,
      disabled: still,
      onclick: still ? null : function (e) { toggle(card.singerId, e); },
      attrs: { 'data-tier': card.tier },
    });
  }
  function rowNode(v, row, kids, opts) {
    var miss = row.take - row.cards.filter(function (c) { return c.picked; }).length;
    var o = {
      key: row.key,
      label: row.label,
      note: row.take > 1 ? row.cards.length + '組から' + row.take + '組' : row.note,
      keepNote: row.take > 1,
      right: !miss ? null : miss < row.take ? 'あと' + miss + '組は9月に探す' : '空きは9月に探す',
    };
    Object.keys(opts || {}).forEach(function (k) { o[k] = opts[k]; });
    return ui.cardRow(o, kids);
  }

  // ---- 見出し：画面の名前・決めたあとの残り・スポンサーとの約束（なければテーマ） ----
  function demandLine(v) {
    var list = v.booking.demands;
    if (!list.length) {
      return el('p', { class: 'bk-sub bk-theme' }, ['今年のテーマ「' + v.policy.theme.name + '」']);
    }
    var bad = list.filter(function (d) { return !d.ok; });
    var show = bad.length ? bad : list;
    return el('p', { class: 'bk-sub bk-demand' + (bad.length ? ' bad' : ''), 'data-demand-ok': bad.length ? '0' : '1' }, [
      el('span', { class: 'bd-kind', 'data-nowrap': true, text: '約束' }),
    ].concat(show.map(function (d) {
      var full = d.count >= d.value;
      return el('span', { class: 'bk-dm' + (full ? ' ok' : ''), 'data-demand': d.sponsorId, 'data-nowrap': true }, [
        ui.bindLabel(d.sponsorId, DEMAND_KEY) + ' ',
        el('strong', { text: d.count + '/' + d.value + '組' }),
        full ? el('span', { class: 'bk-dm-ok', text: '✓' }) : null,
      ]);
    }), bad.length ? [el('strong', { class: 'bk-short', 'data-nowrap': true, text: 'このままだと足りなくなる' })] : []));
  }
  function head(v) {
    var left = v.booking.leftAfterBreaks;
    return el('header', { class: 'bk-head' }, [
      el('div', { class: 'bk-title' }, [
        el('h2', { 'data-nowrap': true, text: '出演交渉' }),
        el('span', { class: 'bk-date', 'data-nowrap': true, text: v.year + '年目 ' + v.date.label }),
        el('span', { class: 'bk-left', 'data-nowrap': true }, ['残り ', el('strong', { class: left < 0 ? 'neg' : null, 'data-left': '1', text: ui.fmt.money(left) })]),
      ]),
      demandLine(v),
    ]);
  }

  // ---- 選ぶ場面 ----
  function lastCard(b) {
    var all = [];
    b.rows.forEach(function (r) { all = all.concat(r.cards); });
    return findBy(all, 'singerId', sel.last) || all.filter(function (c) { return c.picked; }).pop() || all[all.length - 1];
  }
  function lastLine(v, card) {
    var s = singerOf(v, card.singerId);
    return el('div', { class: 'bk-info', 'data-last': s.id }, [
      el('p', { class: 'bk-info-who' }, [
        ui.singerTag(s, { narrow: true }),
        ui.fitName(s),
        el('span', { class: 'bk-info-cost', 'data-nowrap': true, text: ui.fmt.money(card.deposit + card.rest) }),
      ]),
      el('p', { class: 'bk-info-text' }, ui.phrases(card.labels[0].text)),
    ]);
  }
  function renderPick(root, v) {
    var b = v.booking;
    var n = pickCount(b);
    var over = b.leftAfterBreaks < 0;
    var card = lastCard(b);
    var box = ui.breakBox(v, b.breaks, b.leftAfterBreaks);
    var foot = ui.breakRow(n ? '声をかけて回す' : '声をかけずに進む', b.breaks, function (btn) {
      btn.appendChild(el('small', { class: 'bk-go-sub' + (over ? ' warn' : ''), 'data-over': over ? '1' : null, 'data-nowrap': true },
        n ? ['声がけ ' + ui.fmt.money(sumOf(b)) + (over ? '・すぐケチ進行になる' : '・外れても出てくれる')] : ['全部の枠を9月に探す']));
    });
    foot.classList.add('row', 'bk-foot');
    foot.insertBefore(el('button', { type: 'button', class: 'ghost bk-more', 'data-info': card.singerId, onclick: function () { ui.singerInfo.open(card.singerId); } }, [el('span', { 'data-nowrap': true, text: 'くわしく' })]), foot.firstChild);
    root.appendChild(el('div', { class: 'screen booking fit' + (box ? ' has-br' : '') }, [
      head(v),
      el('div', { class: 'bk-cols', role: 'group', 'aria-label': 'まとめて選ぶ' }, Dopa.config.booking.tiers.map(function (t) {
        return el('button', { type: 'button', class: 'bk-col t-' + t.key, 'data-tier-all': t.key, onclick: function (e) { pickTier(t.key, e); } }, [
          el('strong', { 'data-nowrap': true, text: t.label }),
          el('small', { 'data-nowrap': true, text: 'まとめて選ぶ' }),
        ]);
      })),
      box,
      el('div', { class: 'bk-rows' + (box ? ' scroll' : '') }, b.rows.map(function (r) {
        return rowNode(v, r, r.cards.map(function (c) { return cardNode(v, c, false); }));
      })),
      lastLine(v, card),
      foot,
    ]));
    if (sel.just) {
      var j = root.querySelectorAll(sel.just === 'tier' ? '.sc[aria-pressed="true"]' : '.sc[data-singer="' + sel.just + '"]');
      for (var i = 0; i < j.length; i++) j[i].classList.add('just');
    }
  }

  // ---- スロット ----
  // 組 k の見せ方：'wait'（まだ）・'spin'（回っている）・'reach'（2つそろった）・'win'・'big'（大穴の当たり）・'miss'
  function endState(x) {
    return x.hit ? (isLong(x.tier) ? 'big' : 'win') : 'miss';
  }
  function resNode(x, state) {
    var end = state === 'win' || state === 'big' || state === 'miss';
    return el('span', { class: 'bk-res', 'data-result': end ? (x.hit ? 'hit' : 'miss') : '' }, !end || x.hit
      ? [el('span', { 'data-nowrap': true, text: end ? (state === 'big' ? '大当たり' : '当たり') : '当たれば' }), el('strong', { 'data-nowrap': true, text: plus(x.value) })]
      : [el('span', { 'data-nowrap': true, text: '出演は' }), el('span', { 'data-nowrap': true, text: '決定' })]);
  }
  function paint(box, key) {
    box.textContent = GLYPH[key] || '？';
    box.setAttribute('data-symbol', GLYPH[key] ? key : '');
  }
  function playNode(v, x, k) {
    var reels = [0, 1, 2].map(function () {
      var r = ui.reel.create({ class: 'bk-reel' });
      r.setAttribute('aria-hidden', 'true');
      return r;
    });
    return el('div', { class: 'bk-play t-' + x.tier, 'data-play': x.singerId, 'data-play-no': String(k), 'data-state': 'wait' }, [
      el('div', { class: 'bk-play-head' }, [
        ui.fitName(singerOf(v, x.singerId)),
        el('span', { class: 'bk-odds', 'data-nowrap': true, text: tierOf(x.tier).label + percent(x.prob) }),
      ]),
      // 回っている字は読み上げない（結果の字だけ）
      el('div', { class: 'bk-play-body' }, [ui.singerFace(singerOf(v, x.singerId), { size: 'm' })].concat(reels, [resNode(x, 'wait')])),
    ]);
  }
  function playAt(k) {
    return document.querySelector('[data-play-no="' + k + '"]');
  }
  function reelsOf(node) {
    return Array.prototype.slice.call(node.querySelectorAll('.bk-reel'));
  }
  function setState(k, state) {
    var node = playAt(k);
    if (!node) return;
    node.setAttribute('data-state', state);
    if (state === 'win' || state === 'big' || state === 'miss') {
      reelsOf(node).forEach(function (r, j) {
        paint(r, run.spins[k].reels[j]);
        r.classList.remove('moving');
        r.setAttribute('data-reel', 'stopped');
      });
      var old = node.querySelector('.bk-res');
      old.parentNode.replaceChild(resNode(run.spins[k], state), old);
    }
  }
  // いま見せてよいところまでの、当たった組の数と上乗せの合計（まだの組の結果は足さない）
  function shownHits() {
    var h = { count: 0, total: 0 };
    run.spins.forEach(function (x, k) {
      if (k >= run.i || !x.hit) return;
      h.count++;
      h.total += x.value;
    });
    return h;
  }
  function paintSum(pop) {
    var h = shownHits();
    var n = document.querySelector('.bk-sum strong');
    if (!n) return;
    n.textContent = plus(h.total);
    n.parentNode.classList.toggle('on', h.count > 0);
    if (!pop) return;
    n.classList.remove('pop');
    void n.offsetWidth; // 続けて当たったときも、もう一度はねさせる
    n.classList.add('pop');
  }
  function paintBanner() {
    var box = document.querySelector('.bk-banner');
    if (!box) return;
    var n = run.spins.length;
    var end = run.i >= n;
    var h = shownHits();
    box.textContent = '';
    box.classList.toggle('end', end);
    box.classList.toggle('hot', end && h.count > 0);
    box.appendChild(el('strong', { class: 'bk-banner-text', 'data-nowrap': true, text: !end ? '返事を待っています　' + (run.i + 1) + '/' + n + '組' : h.count ? h.count + '組が当たり！　上乗せ ' + plus(h.total) : n + '組とも、出演が決まった' }));
    box.appendChild(end ? ui.notice.hint('booking') : el('span', { class: 'bk-banner-sub', 'data-nowrap': true, text: '押すと、残りの結果がすぐ出る' }));
  }
  // 行の中身を、選んだ組のスロットに替える（その行の番が来たとき）
  function openRow(v, k) {
    var key = rowOf(v, run.spins[k].singerId).key;
    var box = document.querySelector('.bk-rows [data-row="' + key + '"]');
    if (box && !box.querySelector('[data-play]')) {
      box.parentNode.replaceChild(playRow(v, findBy(v.booking.rows, 'key', key)), box);
      ui.fitNames(document.querySelector('.bk-rows [data-row="' + key + '"]'));
    }
  }
  function rowOf(v, id) {
    return v.booking.rows.filter(function (r) { return r.cards.some(function (c) { return c.singerId === id; }); })[0];
  }
  function playRow(v, row) {
    var kids = [];
    run.spins.forEach(function (x, k) { if (rowOf(v, x.singerId).key === row.key) kids.push(playNode(v, x, k)); });
    return rowNode(v, row, kids, { wide: true, cls: kids.length > 1 ? 'two' : '' });
  }
  function screenNode() {
    return document.querySelector('#app .screen.booking');
  }

  function spinOne(v) {
    var k = run.i;
    var x = run.spins[k];
    openRow(v, k);
    paintBanner();
    setState(k, 'spin');
    var boxes = reelsOf(playAt(k));
    var spinMs = ui.motion.ms('bookingSpin');
    var close = x.reels[0] === x.reels[1]; // はじめの2つがそろった（当たりも外れも。ここで見分けが付かないように、同じ見せ方にする）
    var at = (isLong(x.tier) ? STOP_AT_LONG : STOP_AT).map(function (r) { return r * spinMs; });
    at.push(spinMs + (close ? ui.motion.ms('bookingReach') : 0));
    ui.reel.spin(boxes, x.reels, 'bookingSpin', function () { settle(v, k); }, {
      fx: 'booking',
      root: screenNode(),
      glyphs: Dopa.config.booking.spin.symbols,
      paint: paint,
      stopAt: at,
      onStop: function (j) {
        if (j !== 1 || !close) return;
        setState(k, 'reach');
        run.reach = ui.sound.cue('reach');
      },
    });
  }
  function settle(v, k) {
    var x = run.spins[k];
    if (run.reach) run.reach.stop();
    run.reach = null;
    run.i = k + 1;
    setState(k, endState(x));
    paintSum(x.hit);
    if (x.hit) {
      ui.sound.cue(isLong(x.tier) ? 'jackpot' : 'win');
      if (isLong(x.tier)) ui.vibe.buzz('jackpot');
    }
    if (run.i >= run.spins.length) return finish();
    // 大穴の当たりだけは、次を回す前に間を取る。ほかは少しだけ
    run.timer = setTimeout(function () {
      run.timer = null;
      spinOne(v);
    }, ui.motion.ms(x.hit && isLong(x.tier) ? 'eventFlash' : 'reelStagger'));
  }
  function stopTimers() {
    if (run && run.timer !== null) clearTimeout(run.timer);
    if (run) run.timer = null;
    if (run && run.reach) run.reach.stop();
    if (run) run.reach = null;
    ui.reel.cancel();
  }
  // 残りの結果を全部出す（押したとき・最後の組が止まったとき・演出を動かさないとき）。エンジンには何も出さない
  function finish(quiet) {
    if (!run) return;
    stopTimers();
    var v = view();
    var from = run.i;
    var hits = 0;
    run.i = run.spins.length;
    for (var k = from; k < run.i; k++) {
      openRow(v, k);
      setState(k, endState(run.spins[k]));
      if (run.spins[k].hit) hits = Math.max(hits, isLong(run.spins[k].tier) ? 2 : 1);
    }
    doneKey = run.key;
    run.still = false;
    paintSum(hits > 0 && !quiet && ui.motion.active());
    paintBanner();
    if (hits && !quiet && ui.motion.active()) {
      ui.sound.cue(hits > 1 ? 'jackpot' : 'win');
      if (hits > 1) ui.vibe.buzz('jackpot');
    }
    var scr = screenNode();
    scr.setAttribute('data-spin', 'done');
    scr.querySelector('[data-primary]').textContent = '先へ進む';
    ui.notice.arm(scr);
  }
  function running() {
    return !!run && run.i < run.spins.length;
  }

  function renderSpun(root, v) {
    var b = v.booking;
    var key = screenKey(v);
    run = { key: key, spins: b.spins, i: 0, at: ui.notice.now(), timer: null, reach: null, still: false };
    var go = ui.findAction('proceed');
    var foot = ui.primaryRow('結果を全部見る', go, { onclick: function () { if (!running()) ui.run(go); } });
    foot.classList.add('row', 'bk-foot');
    foot.insertBefore(el('p', { class: 'bk-sum' }, [el('span', { 'data-nowrap': true, text: '視聴率の上乗せ' }), el('strong', { 'data-nowrap': true, text: plus(0) })]), foot.firstChild);
    var scr = el('div', { class: 'screen booking fit spun', 'data-spin': 'run' }, [
      head(v),
      el('div', { class: 'bk-banner', role: 'status' }),
      el('div', { class: 'bk-rows' }, b.rows.map(function (r) {
        var any = r.cards.some(function (c) { return c.picked; });
        return any ? rowNode(v, r, r.cards.map(function (c) { return cardNode(v, c, true); })) : rowNode(v, r, [el('p', { class: 'bk-vacant', text: '空き。9月に探す' })], { wide: true, right: null });
      })),
      foot,
    ]);
    root.appendChild(scr);
    // 回っているあいだに押すと、残りの結果が全部出る。回し始めた直後の二度押しでは飛ばさない（主ボタンの2回目が当たるため）
    scr.addEventListener('click', function (e) {
      if (running() && !ui.notice.tooSoon(run.at, e)) finish();
    });
    if (doneKey === key) return finish(true);
    if (sel.freeze !== null) {
      // 見本：この組が2つそろって、3本目を待っている静止画
      for (var k = 0; k <= sel.freeze; k++) openRow(v, k);
      for (k = 0; k < sel.freeze; k++) setState(k, endState(run.spins[k]));
      run.i = sel.freeze;
      setState(run.i, 'reach');
      reelsOf(playAt(run.i)).forEach(function (r, j) {
        paint(r, j < 2 ? run.spins[run.i].reels[j] : 'heart');
        r.setAttribute('data-reel', j < 2 ? 'stopped' : 'spinning');
      });
      run.still = true;
      paintSum(false);
      return paintBanner();
    }
    paintBanner();
    if (!ui.motion.active()) return finish();
    spinOne(v);
  }

  function render(root) {
    var v = view();
    if (sel.key !== screenKey(v)) {
      sel.key = screenKey(v);
      sel.last = null;
    }
    root.setAttribute('data-stage', v.booking.stage);
    if (v.booking.stage === 'spun') renderSpun(root, v);
    else renderPick(root, v);
    ui.fitNames(root);
    ui.singerInfo.flush(); // 見本 info：くわしく見るシートを開いた形（ui.singerInfo.queue）
  }

  // スロットの進み（自己テストと、確かめる人が読む）
  ui.bookingRun = {
    // { running, i, count, shown: { count, total }, still } | null
    state: function () {
      return run ? { running: running(), i: run.i, count: run.spins.length, shown: shownHits(), still: run.still } : null;
    },
    startedAt: function () { return run ? run.at : null; },
    finish: function () { if (running()) finish(); },
    freeze: function (k) { sel.freeze = k; },
    frozen: function () { return sel.freeze; },
    replay: function () { doneKey = null; },
    forget: function () { sel.last = null; }, // 最後に押した歌手
    glyph: function (key) { return GLYPH[key]; },
  };

  // ---- 見本（決まったシードと決まった操作。UC5） ----

  function cardsOf(b) {
    return b.rows.reduce(function (a, r) { return a.concat(r.cards); }, []);
  }
  // 選んでいる札を全部外す
  ui.clearAllBookings = function () {
    cardsOf(view().booking).forEach(function (c) { if (c.picked) ui.act(ui.findAction('toggleCandidate', 'singerId', c.singerId)); });
    return pickCount(view().booking) === 0;
  };
  // 大穴の列でまとめて選ぶ
  function allLong() {
    var t = Dopa.config.booking.tiers;
    ui.act(ui.findAction('pickTier', 'tier', t[t.length - 1].key));
  }
  // お金の残らない決まった操作（見本 booking:tight・plan:tight）：企画会議はいちばん高い（選べる）司会、スポンサー営業は選ばれている社を外して
  // 0社で進む
  ui.spendPick = function (state, acts) {
    var v = Dopa.engine.view(state);
    var i;
    if (state.phase === 'plan') {
      var top = null;
      v.plan.hosts.forEach(function (h) { if ((h.canPick || h.picked) && (!top || h.cost > top.cost)) top = h; });
      if (top && !top.picked) for (i = 0; i < acts.length; i++) if (acts[i].type === 'pickHost' && acts[i].host === top.id) return acts[i];
    } else if (state.phase === 'sponsor') {
      var on = v.sponsor.options.filter(function (o) { return o.picked; })[0];
      if (on) for (i = 0; i < acts.length; i++) if (acts[i].type === 'toggleSponsor' && acts[i].sponsor === on.id) return acts[i];
    } else return null;
    for (i = 0; i < acts.length; i++) if (acts[i].type === 'proceed') return acts[i];
    return null;
  };
  // いちばん文字が多い歌手（仲よし・不仲の数 → 紹介と持ち味の一文の字数）
  function wordiest(v) {
    var best = null;
    v.booking.slots.forEach(function (x) {
      var s = x.singerId ? singerOf(v, x.singerId) : null;
      if (!s) return;
      var score = (s.relations || []).length * 1000 + String(s.blurb || '').length + (s.trait ? String(s.trait.text).length : 0);
      if (!best || score > best.score) best = { score: score, id: s.id };
    });
    return best ? best.id : null;
  }
  // 1年目に大穴の列でまとめて回した結果が ok(spins) に合う最初のシードで止める。ok の戻り（組の番号か true）を返す（なければ null）
  function spunWith(seed, ok) {
    for (var s = seed; s < seed + PRESET_TRIES; s++) {
      ui.newGame(s);
      if (!ui.drive(ui.at('booking', 1))) continue;
      allLong();
      ui.act(ui.findAction('proceed'));
      var got = ok(view().booking.spins || []);
      if (got === null || got === false) continue;
      ui.app.events = [];
      return got;
    }
    return null;
  }

  ui.defineScreen('booking', {
    render: render,
    leave: function () {
      if (running() && !run.still) doneKey = run.key; // 途中で離れたら、戻っても回し直さない
      stopTimers();
      ui.notice.cancel();
      ui.singerInfo.close();
      document.getElementById('app').removeAttribute('data-stage');
    },
    // （なし）＝1年目の開いた直後（おすすめが選ばれている）
    open: ui.openAt('booking', 1),
    presets: {
      // 大穴の列でまとめて選んだ
      longshot: ui.presetAt('booking', 1, function () {
        allLong();
        ui.app.events = [];
        return true;
      }),
      // 全部空けた（このまま進んでもよい）
      empty: ui.presetAt('booking', 1, function () {
        var ok = ui.clearAllBookings();
        ui.app.events = [];
        return ok;
      }),
      // 指名の歌手が2組と約束の印（T-713）：指名のある社の全部と契約した1年目の、開いた直後
      nominee: function (seed) {
        ui.newGame(seed);
        return ui.drive(ui.at('booking', 1), ui.signWith(function (o) { return !!o.nominee; })) &&
          view().booking.slots.filter(function (x) { return !!x.nominatedBy; }).length > 1;
      },
      // 降りる会社の箱（T-714）：2社の指名を守らず、残りも0を割る（字がいちばん多い形）
      breaks: function (seed) {
        return ui.breakNominees(seed, PRESET_TRIES, function (b) { return b.breaks.length > 1 && b.leftAfterBreaks < 0; });
      },
      // 予算が少なく、声がけで残りが0を割る見込み：ui.spendPick の決まった操作で進めた1年目に、行ごとに額の高い札を選んで0を割った最初のシード
      tight: function (seed) {
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(ui.at('booking', 1), ui.spendPick)) continue;
          ui.clearAllBookings();
          view().booking.rows.forEach(function (r) {
            r.cards.slice().sort(function (a, c) { return c.deposit + c.rest - a.deposit - a.rest; }).slice(0, r.take)
              .forEach(function (c) { ui.act(ui.findAction('toggleCandidate', 'singerId', c.singerId)); });
          });
          ui.app.events = [];
          if (view().booking.leftAfterBreaks < 0) return true;
        }
        return false;
      },
      // くわしく見るシートを開いた静止画：選んでいる歌手のうち、いちばん文字が多い歌手
      info: ui.presetAt('booking', 1, function () {
        var id = wordiest(view());
        if (!id) return false;
        ui.singerInfo.queue(id);
        return true;
      }),
      // スロットのとちゅう：大穴の組が2つそろって、3本目を待っている（その前に当たった組がある）
      spinning: function (seed) {
        var k = spunWith(seed, function (spins) {
          for (var i = 2; i < spins.length; i++) {
            if (isLong(spins[i].tier) && spins[i].reels[0] === spins[i].reels[1] && spins.slice(0, i).some(function (x) { return x.hit; })) return i;
          }
          return null;
        });
        if (k === null) return false;
        sel.freeze = k;
        return true;
      },
      // 全部止まった：大穴の当たり・ふつうの当たり・外れがそろっている
      spun: function (seed) {
        return spunWith(seed, function (spins) {
          return spins.some(function (x) { return x.hit && isLong(x.tier); }) && spins.some(function (x) { return x.hit && !isLong(x.tier); }) && spins.some(function (x) { return !x.hit; });
        }) !== null;
      },
    },
  });
})();
