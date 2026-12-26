// 画面 booking（出演交渉。T-737。企画書16.12「歌手選びを1年に分ける」、docs/api.md 12.12、見本 docs/mock/singer-pick-4.html。D-093）。
// 5月（大トリ・トリ・中締め。視点は今年の企画）・8月（はじめの2組。夏フェスと推し）・9月（イベント枠。流行り）の3回が、この1つの画面に来る（view.booking.round）。
// view.booking を描き、actions() が出した操作（toggleCandidate・proceed）をそのまま出すだけ（UC2）。候補・理由・★・光る行・数・おすすめ・
// スロットの止まる目は、どれもエンジンの値。画面では乱数を引かない。帯・視点・札・下の1行は src/ui/pick.js（10月の打診も使う）。
//
// 画面の作り（目印は #app の data-stage と data-round）
// - data-stage="pick"：札を押すと入れ替わり、下の1行に見込みの差が出る。選んだ札をもう一度押すと「くわしく」のシート。枠を空けるボタンはその中（(f5)）
//     知らせ：会社が降りる（breaks）→ 行の箱の下に ui.breakBox と2回押し。約束に足りなくなる・残りが0を割る → 主ボタンの中の1行（.pk-sub.warn）。
//     どれが出ても、札・下の1行・主ボタンの場所と大きさは動かない（行の箱だけが縮む）
// - data-stage="spun"：1回目の proceed のあと。選んだ札の上で、曲順の前から順にリールが回る。view には初めから全部の結果が入っているので、
//     回し終わるまで、まだの組の結果・当たりの数・見込みを画面に出さない（見込みは回す前の数のまま。すんだら替わり、差が出る）
//     回っているあいだにどこかを押すと残りが全部出る（エンジンには何も出さない）。全部出たら ui.notice.arm（触らなければ自分で進む）。2回目の proceed は
//     ui.notice か主ボタンが出す
// - 「○組以上当たると」の年（view.booking.bonus）：主ボタンの中の1行に「あと○組当たると」。届いた組の札に「番組全体 +○」。止まった組だけで数える
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;
  var plus = ui.pick.plus;

  // ---- 画面だけの数（UC6。ゲームの数ではない） ----
  var PRESET_TRIES = 300; // 見本を探すシードの数
  var GLYPH = { note: '♪', star: '★', seven: '7', heart: '♥\uFE0E' }; // リールの目の見た目（目のキーは config.booking.spin.symbols）
  // 1本目・2本目の止まる時（1組の回る秒数 bookingSpin に対する割合）。大穴と、1組だけ回すときは、早く2本止めて3本目を長く待たせる（1組の長さは変えない）
  var STOP_AT = [0.53, 0.77];
  var STOP_AT_LONG = [0.3, 0.52];
  var STOP_AT_ONE = [0.2, 0.42];

  // いまの回・見込みの差・直前に押した札（小さな動き）・見本のとちゅうで止める組の番号
  var sel = { key: null, delta: null, just: null, freeze: null };
  // スロットの進み：{ key, spins, i（いま回っている組。spins.length なら全部出た）, at（始めた時刻）, timer, still, before（回す前の見込み）, bonus }
  var run = null;
  var doneKey = null; // 結果を全部見せ終わった回（描き直しても回し直さない）
  var memo = { state: null, board: null }; // 見込みは1つの state に1回だけ数える
  var last = { key: null, chance: null }; // 選ぶ場面で最後に出した見込み（回しているあいだはこれを出す）
  ui.onNewGame(function () {
    sel.key = sel.delta = sel.just = sel.freeze = null;
    run = null;
    doneKey = null;
    last.key = null;
  });

  function view() {
    return Dopa.engine.view(ui.app.state);
  }
  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }
  function screenKey(v) {
    return ui.app.seed + ':' + v.year + ':' + v.booking.round;
  }
  // 目標に届く見込み（％の整数。数えられなければ null）
  function chance() {
    if (memo.state !== ui.app.state) memo = { state: ui.app.state, board: Dopa.engine.board(ui.app.state) };
    return memo.board && typeof memo.board.chance === 'number' ? memo.board.chance : null;
  }
  function diff(a, b) {
    return a === null || b === null ? null : b - a;
  }
  // いちばん派手な段（大穴）
  function isLong(tier) {
    var t = Dopa.config.booking.tiers;
    return t[t.length - 1].key === tier;
  }
  function cardsOf(b) {
    return b.rows.reduce(function (a, r) { return a.concat(r.cards); }, []);
  }
  function picked(list) {
    return list.filter(function (c) { return c.picked; });
  }
  function screenNode() {
    return document.querySelector('#app .screen.booking');
  }

  // ---- 選ぶ ----
  function swap(id, e) {
    var before = chance();
    if (!ui.act(ui.findAction('toggleCandidate', 'singerId', id))) return;
    sel.delta = diff(before, chance());
    redraw(id, e);
  }
  function tap(c, e) {
    if (c.picked) ui.singerInfo.open(c.singerId);
    else swap(c.singerId, e);
  }
  // 描き直す。行の箱の送りと、キーボードの位置は残す
  function redraw(id, e) {
    var box = document.querySelector('.pk-rows');
    var top = box ? box.scrollTop : 0;
    if (ui.motion.active()) ui.sound.cue('stop');
    sel.just = ui.motion.active() && !ui.motion.reduced() ? id : null;
    ui.route();
    sel.just = null;
    box = document.querySelector('.pk-rows');
    if (box) box.scrollTop = top;
    if (e && !(e.detail > 0)) {
      var b = document.querySelector('.screen.booking [data-singer="' + id + '"]');
      if (b) b.focus({ preventScroll: true });
    }
  }
  // 「くわしく」の中の、枠を空けるボタン（(f5)）
  ui.singerInfo.footWith(function (v, id) {
    var c = v.booking && v.booking.stage === 'pick' ? findBy(cardsOf(v.booking), 'singerId', id) : null;
    if (!c || !c.picked) return null;
    return { node: el('button', { type: 'button', class: 'ghost', 'data-empty': id, text: 'この枠を空ける（10月に探す）', onclick: function (e) {
      ui.singerInfo.closeByTap(e);
      swap(id, e);
    } }) };
  });

  function rowNode(b, r, v) {
    var miss = r.take - picked(r.cards).length;
    return ui.pick.row({
      key: r.key,
      label: r.label,
      note: !miss ? r.note : miss < r.take ? 'あと' + miss + '組は10月に探す' : '空き。10月に探す',
      one: b.rows.length === 1,
    }, r.cards.map(function (c) {
      return ui.pick.card(v, c, b.items, {
        picked: c.picked,
        onclick: b.stage === 'pick' ? function (e) { tap(c, e); } : null,
        cls: c.singerId === sel.just ? 'just' : b.stage === 'pick' || c.picked ? '' : 'out',
        attrs: { 'data-tier': c.tier, 'data-info': b.stage === 'pick' && c.picked ? c.singerId : null },
      });
    }));
  }
  // 画面の上の3つ（帯・視点・行の箱）
  function topNodes(v) {
    var b = v.booking;
    return [
      ui.pick.steps(v),
      ui.pick.eye(v, b.eye),
      el('div', { class: 'pk-rows scroll' }, b.rows.map(function (r) { return rowNode(b, r, v); })),
    ];
  }

  // 主ボタンの中の1行：このまま決めると困ること。なければ「あと○組当たると」（決まりのある年だけ）
  function warnText(b) {
    var short = b.demands.filter(function (d) { return !d.ok; });
    var out = [];
    if (short.length) out.push(short.length > 1 ? short.length + '社との約束を守れなくなる' : '約束の「' + ui.bindLabel(short[0].sponsorId, 'castCount') + '」に足りなくなる');
    if (b.leftAfterBreaks < 0) out.push('すぐケチ進行になる');
    return out;
  }
  function bonusText(x, now) {
    return now >= x.need ? x.need + '組当たった！ 番組全体 ' + plus(x.value) : 'あと' + (x.need - now) + '組当たると、番組全体 ' + plus(x.value);
  }
  function renderPick(root, v) {
    var b = v.booking;
    var on = picked(cardsOf(b));
    var box = ui.breakBox(v, b.breaks, b.leftAfterBreaks);
    var spin = on.some(function (c) { return c.prob > 0; });
    var foot = ui.breakRow(!on.length ? '声をかけずに進む' : spin ? '声をかけて回す' : '声をかける', b.breaks, function (btn) {
      var warn = warnText(b);
      if (warn.length || b.bonus) btn.appendChild(el('small', { class: 'pk-sub' + (warn.length ? ' warn' : ''), 'data-warn': warn.length ? '1' : null, 'data-nowrap': true, text: warn.length ? warn.join('・') : bonusText(b.bonus, b.bonus.now) }));
    });
    foot.classList.add('pk-foot');
    last = { key: screenKey(v), chance: chance() };
    foot.insertBefore(ui.pick.foot({ chance: last.chance, delta: sel.delta, left: b.leftAfterBreaks }), foot.firstChild);
    root.appendChild(el('div', { class: 'screen booking pk fit' }, topNodes(v).concat([box, foot])));
  }

  // ---- スロット ----
  // 組 k の見せ方：'spin'（回っている）・'reach'（2つそろった）・'win'・'big'（大穴の当たり）・'miss'。まだの組は、札のまま
  function endState(x) {
    return x.hit ? (isLong(x.tier) ? 'big' : 'win') : 'miss';
  }
  function paint(box, key) {
    box.textContent = GLYPH[key] || '？';
    box.setAttribute('data-symbol', GLYPH[key] ? key : '');
  }
  function cardAt(k) {
    return document.querySelector('.screen.booking [data-singer="' + run.spins[k].singerId + '"]');
  }
  function reelsOf(k) {
    return Array.prototype.slice.call(cardAt(k).querySelectorAll('.reel'));
  }
  // 止まった組だけで数えた、今年の当たりの組数（前の回の分も）
  function hitsNow() {
    return run.bonus.now + run.spins.filter(function (x, k) { return k < run.i && x.hit; }).length;
  }
  function gotBonus() {
    return !!run.bonus && hitsNow() >= run.bonus.need;
  }
  function setState(k, state) {
    var x = run.spins[k];
    var old = cardAt(k).querySelector('.pk-slot');
    var end = state === endState(x) && k < run.i;
    var reels = old ? reelsOf(k) : [0, 1, 2].map(function () { return ui.reel.create(); });
    var texts = state === 'reach' ? [{ big: true, text: 'リーチ！' }]
      : !end ? [{ text: '当たれば ' + plus(x.value) }]
        : x.hit ? [{ big: true, text: state === 'big' ? '大当たり！' : '当たり！' }, { text: '本番で ' + plus(x.value) }]
          : [{ big: true, text: 'はずれ' }, { text: '出演は決定' }];
    if (end && x.hit && run.bonus && hitsNow() === run.bonus.need && run.lastHit === k) texts.push({ text: '番組全体も ' + plus(run.bonus.value) });
    if (end) reels.forEach(function (r, j) {
      paint(r, x.reels[j]);
      r.classList.remove('moving');
      r.setAttribute('data-reel', 'stopped');
    });
    var node = ui.pick.slot(state, reels, texts);
    node.setAttribute('data-result', end ? (x.hit ? 'hit' : 'miss') : '');
    if (old) old.parentNode.replaceChild(node, old);
    else cardAt(k).appendChild(node);
  }
  // 組 k が止まった
  function setEnd(k) {
    run.i = k + 1;
    if (run.spins[k].hit) run.lastHit = k;
    setState(k, endState(run.spins[k]));
  }
  // その組の行が、送る箱の中に見えるように
  function reveal(k) {
    var box = document.querySelector('.pk-rows');
    var b = box.getBoundingClientRect();
    var r = cardAt(k).closest('[data-row]').getBoundingClientRect();
    if (r.top < b.top) box.scrollTop += r.top - b.top;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
  }
  // 下の1行：すむまでは回す前の見込み、すんだら替わった見込みと差
  function paintFoot(v) {
    var end = !running();
    var now = end ? chance() : run.before;
    var old = document.querySelector('.pk-st');
    old.parentNode.replaceChild(ui.pick.foot({ chance: now, delta: end ? diff(run.before, now) : null, left: v.booking.leftAfterBreaks }), old);
  }
  // 「○組以上」に届いた時：画面いっぱいに大きく出して、自分で消える（エンジンには何も出さない。動きを減らす設定では出さず、札の1行だけ）
  function burst() {
    ui.sound.cue('jackpot');
    ui.vibe.buzz('jackpot');
    if (ui.motion.reduced()) return;
    var n = el('div', { class: 'bk-burst', 'aria-hidden': 'true' }, [el('span', { text: run.bonus.need + '組達成！' }), el('strong', { text: '番組全体 ' + plus(run.bonus.value) })]);
    n.addEventListener('animationend', function (e) { if (e.target === n) n.remove(); });
    screenNode().appendChild(n);
  }
  function cheer(x) {
    ui.sound.cue(isLong(x.tier) ? 'jackpot' : 'win');
    if (isLong(x.tier)) ui.vibe.buzz('jackpot');
  }

  function spinOne(v) {
    var k = run.i;
    var x = run.spins[k];
    setState(k, 'spin');
    reveal(k);
    var spinMs = ui.motion.ms('bookingSpin');
    var close = x.reels[0] === x.reels[1]; // はじめの2つがそろった（当たりも外れも。ここで見分けが付かないように、同じ見せ方にする）
    var at = (run.spins.length === 1 ? STOP_AT_ONE : isLong(x.tier) ? STOP_AT_LONG : STOP_AT).map(function (r) { return r * spinMs; });
    at.push(spinMs + (close ? ui.motion.ms('bookingReach') : 0));
    ui.reel.spin(reelsOf(k), x.reels, 'bookingSpin', function () { settle(v, k); }, {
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
    var had = gotBonus();
    setEnd(k);
    var got = gotBonus() && !had; // いま届いた
    if (got) burst();
    else if (x.hit) cheer(x);
    else if (run.spins.length === 1) ui.sound.cue('miss');
    if (!running()) return finish();
    // 大穴の当たりだけは、次を回す前に間を取る。ほかは少しだけ
    run.timer = setTimeout(function () {
      run.timer = null;
      spinOne(v);
    }, ui.motion.ms(got || (x.hit && isLong(x.tier)) ? 'eventFlash' : 'bookingGap'));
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
    var had = gotBonus();
    var hits = run.spins.filter(function (x, k) { return k >= run.i && x.hit; }).sort(function (a, b) { return isLong(b.tier) - isLong(a.tier); });
    for (var k = run.i; k < run.spins.length; k++) setEnd(k);
    doneKey = run.key;
    run.still = false;
    if (!quiet && ui.motion.active()) {
      if (gotBonus() && !had) burst();
      else if (hits.length) cheer(hits[0]);
    }
    var scr = screenNode();
    var btn = scr.querySelector('[data-primary]');
    var next = v.steps && v.steps[v.steps.map(function (x) { return x.state; }).indexOf('now') + 1];
    scr.setAttribute('data-spin', 'done');
    btn.textContent = next && v.booking.leftAfterBreaks >= 0 ? next.month + 'へ進む' : '先へ進む';
    btn.appendChild(ui.notice.hint('booking'));
    paintFoot(v);
    ui.notice.arm(scr);
  }
  function running() {
    return !!run && run.i < run.spins.length;
  }

  function renderSpun(root, v) {
    var b = v.booking;
    var key = screenKey(v);
    run = { key: key, spins: b.spins, i: 0, at: ui.notice.now(), timer: null, reach: null, still: false, before: last.key === key ? last.chance : null, bonus: null, lastHit: -1 };
    // bonus.now にはこの回の当たりも入っているので、回す前の数に戻してから、止まった組だけを足していく
    if (b.bonus) run.bonus = { need: b.bonus.need, value: b.bonus.value, now: b.bonus.now - b.spins.filter(function (x) { return x.hit; }).length };
    var go = ui.findAction('proceed');
    var foot = ui.primaryRow('結果を全部見る', go, { onclick: function () { if (!running()) ui.run(go); } });
    foot.classList.add('pk-foot');
    foot.insertBefore(ui.pick.foot({ chance: run.before, delta: null, left: b.leftAfterBreaks }), foot.firstChild);
    var scr = el('div', { class: 'screen booking pk fit', 'data-spin': 'run' }, topNodes(v).concat([foot]));
    root.appendChild(scr);
    // 選んでいて、回らない組（当たりなし）は、はじめから「出演は決定」
    cardsOf(b).forEach(function (c) {
      if (c.picked && !c.prob) scr.querySelector('[data-singer="' + c.singerId + '"]').appendChild(ui.pick.slot('rest', [], [{ text: '回さずに' }, { big: true, text: '出演決定' }]));
    });
    // 回っているあいだに押すと、残りの結果が全部出る。回し始めた直後の二度押しでは飛ばさない（主ボタンの2回目が当たるため）
    scr.addEventListener('click', function (e) {
      if (running() && !ui.notice.tooSoon(run.at, e)) finish();
    });
    if (doneKey === key) return finish(true);
    if (sel.freeze !== null) {
      // 見本：この組が2つそろって、3本目を待っている静止画
      for (var k = 0; k < sel.freeze; k++) setEnd(k);
      setState(run.i, 'reach');
      reveal(run.i);
      reelsOf(run.i).forEach(function (r, j) {
        paint(r, j < 2 ? run.spins[run.i].reels[j] : 'heart');
        r.setAttribute('data-reel', j < 2 ? 'stopped' : 'spinning');
      });
      run.still = true;
      return;
    }
    if (!running() || !ui.motion.active()) return finish();
    spinOne(v);
  }

  function render(root) {
    var v = view();
    if (sel.key !== screenKey(v)) {
      sel.key = screenKey(v);
      sel.delta = null;
    }
    root.setAttribute('data-stage', v.booking.stage);
    root.setAttribute('data-round', v.booking.round);
    if (v.booking.stage === 'spun') renderSpun(root, v);
    else renderPick(root, v);
    ui.fitNames(root);
    ui.singerInfo.flush(); // 見本 info：くわしく見るシートを開いた形（ui.singerInfo.queue）
  }

  // スロットの進み（自己テストと、確かめる人が読む）
  ui.bookingRun = {
    // { running, i, count, shown（見せた当たりの組数）, before（回す前の見込み）, still } | null
    state: function () {
      return run ? { running: running(), i: run.i, count: run.spins.length, shown: run.spins.filter(function (x, k) { return k < run.i && x.hit; }).length, before: run.before, still: run.still } : null;
    },
    startedAt: function () { return run ? run.at : null; },
    finish: function () { if (running()) finish(); },
    freeze: function (k) { sel.freeze = k; },
    frozen: function () { return sel.freeze; },
    replay: function () { doneKey = null; },
    glyph: function (key) { return GLYPH[key]; },
    chance: chance,
    // 替えたときの差（書くのは、元に戻す自己テストだけ）
    delta: function (d) {
      if (d !== undefined) sel.delta = d;
      return sel.delta;
    },
  };

  // ---- 見本（決まったシードと決まった操作。UC5） ----

  // 選んでいる札を全部外す
  ui.clearAllBookings = function () {
    picked(cardsOf(view().booking)).forEach(function (c) { ui.act(ui.findAction('toggleCandidate', 'singerId', c.singerId)); });
    return picked(cardsOf(view().booking)).length === 0;
  };
  // 決まった操作（ui.drive の pick）：どの行も rank(札, 行の中の番号) の大きい札から選んで進む
  function pickBy(rank) {
    return function (state, acts) {
      if (state.phase !== 'booking') return null;
      var b = Dopa.engine.view(state).booking;
      var next = null;
      if (b.stage === 'pick') {
        b.rows.forEach(function (r) {
          var at = function (c) { return rank(c, r.cards.indexOf(c)); };
          var want = r.cards.slice().sort(function (a, c) { return at(c) - at(a); }).slice(0, r.take);
          next = next || r.cards.filter(function (c) { return c.picked && want.indexOf(c) < 0; })[0] || want.filter(function (c) { return !c.picked; })[0];
        });
      }
      return acts.filter(function (a) { return next ? a.type === 'toggleCandidate' && a.singerId === next.singerId : a.type === 'proceed'; })[0];
    };
  }
  // 推しの歌手、次に当たりにくいほうの札から（show:hit も使う）
  ui.longPick = pickBy(function (c, i) { return (c.pact ? 9 : 0) + i; });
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
  // 回 round（booking・summer・trend）を開いたところ（ui.drive の until）
  ui.atRound = function (round, year) {
    return function (v, s) {
      return s.phase === 'booking' && v.year === year && v.booking.round === round && v.booking.stage === 'pick';
    };
  };
  // seed から順に、1年目の回 round を開いて ok(view.booking) に合った最初のシード。pick は途中の決まった操作。出演交渉はおすすめのまま進める
  ui.seekRound = function (seed, round, pick, ok) {
    for (var s = seed; s < seed + PRESET_TRIES; s++) {
      ui.newGame(s);
      if (!ui.drive(ui.atRound(round, 1), function (state, acts) {
        return (pick && pick(state, acts)) || (state.phase === 'booking' ? acts.filter(function (a) { return a.type === 'proceed'; })[0] : null);
      })) continue;
      ui.app.events = [];
      if (!ok || ok(view().booking)) return true;
    }
    return false;
  };
  // 回したあとの形。回す前の見込みを覚えてから proceed を出す
  function spinNow() {
    last = { key: screenKey(view()), chance: chance() };
    ui.act(ui.findAction('proceed'));
    ui.app.events = [];
    return view().booking.spins;
  }
  // 札を押したあとの形（描かずに、見込みの差だけ覚える）
  function trySwap(id) {
    var before = chance();
    sel.key = screenKey(view());
    ui.act(ui.findAction('toggleCandidate', 'singerId', id));
    sel.delta = diff(before, chance());
    ui.app.events = [];
  }
  function count(list, fn) {
    return list.filter(fn).length;
  }
  function starsPicked(b) {
    return b.rows.every(function (r) { return r.cards.some(function (c) { return c.picked && c.reason.star; }); });
  }
  function theme(id) {
    return findBy(Dopa.config.plan.themes, 'id', id);
  }
  // 5月の見本：相手のいる企画で、どの行も★の札が選ばれている
  function may(seed) {
    return ui.seekRound(seed, 'booking', null, function (b) { return !!theme(view().policy.theme.id).who && starsPicked(b); });
  }
  // 大トリ一本勝負で、回すと当たる年（freeze なら、2つそろって3本目を待っているところ）
  function finaleHit(freeze) {
    return function (seed) {
      var ok = ui.seekRound(seed, 'booking', ui.planWith('finale'), function () {
        if (view().policy.theme.id !== 'finale') return false;
        var spins = spinNow();
        return spins.length === 1 && spins[0].hit;
      });
      if (ok && freeze) sel.freeze = 0;
      return ok;
    };
  }

  ui.defineScreen('booking', {
    render: render,
    leave: function () {
      if (running() && !run.still) doneKey = run.key; // 途中で離れたら、戻っても回し直さない
      stopTimers();
      ui.notice.cancel();
      ui.singerInfo.close();
      var app = document.getElementById('app');
      app.removeAttribute('data-stage');
      app.removeAttribute('data-round');
    },
    // （なし）＝1年目の5月を開いた直後。シードを渡されたときは、そのシードのまま
    open: function (seed) {
      if (ui.startSeed === null && may(seed)) return;
      ui.openAt('booking', 1)(seed);
    },
    presets: {
      // ★でない札に替えて、見込みの差が出ている
      swap: function (seed) {
        if (!may(seed)) return false;
        var b = view().booking;
        for (var i = 0; i < b.rows.length; i++) {
          var was = picked(b.rows[i].cards)[0];
          for (var k = 0; k < b.rows[i].cards.length; k++) {
            var c = b.rows[i].cards[k];
            if (c.picked || c.reason.star) continue;
            trySwap(c.singerId);
            if (sel.delta || chance() === null) return true;
            ui.act(ui.findAction('toggleCandidate', 'singerId', was.singerId));
          }
        }
        return false;
      },
      // 相手のいない企画（歌い出し勝負）：★の理由がその企画のもの
      free: function (seed) {
        return ui.seekRound(seed, 'booking', ui.planWith('open'), function (b) { return view().policy.theme.id === 'open' && starsPicked(b); });
      },
      // 大トリ一本勝負の年：大トリの行だけに当たりの数と★、ほかの行はどれも「当たり なし」
      finale: function (seed) {
        return ui.seekRound(seed, 'booking', ui.planWith('finale'), function (b) {
          return view().policy.theme.id === 'finale' && count(cardsOf(b), function (c) { return c.picked && c.reason.star; }) === 1;
        });
      },
      'finale-spin': finaleHit(true),
      'finale-hit': finaleHit(false),
      // 5月のスロットのとちゅう：当たった組があり、次の組が2つそろって3本目を待っている
      spinning: function (seed) {
        var k = null;
        if (!ui.seekRound(seed, 'booking', null, function () {
          var spins = spinNow();
          for (k = 1; k < spins.length - 1; k++) if (spins[k].reels[0] === spins[k].reels[1] && spins[k - 1].hit) return true;
          return false;
        })) return false;
        sel.freeze = k;
        return true;
      },
      // 5月の全部止まったところ：当たりとはずれの両方
      spun: function (seed) {
        return ui.seekRound(seed, 'booking', null, function () {
          var spins = spinNow();
          return spins.length === 3 && spins.some(function (x) { return x.hit; }) && spins.some(function (x) { return !x.hit; });
        });
      },
      // 8月：フェスの1位と、推しの2人が★
      summer: function (seed) {
        return ui.seekRound(seed, 'summer', ui.signWith(function (o) { return !!o.nominee; }), function (b) {
          return cardsOf(b).some(function (c) { return !!c.pact && c.fest.rank > 1; });
        });
      },
      // 8月：推しのいない年（協賛の行がない）
      open: function (seed) {
        return ui.seekRound(seed, 'summer', ui.signWith(function (o) { return !o.nominee; }), function (b) { return b.items.indexOf('pact') < 0; });
      },
      // 9月：流行りに合う札が★
      trend: function (seed) {
        return ui.seekRound(seed, 'trend', null, function (b) { return count(cardsOf(b), function (c) { return c.reason.star; }) > 0; });
      },
      // 9月：全員が主役の年に、この回で要る組数に届いた（番組全体の上乗せが出た）
      'all-hit': function (seed) {
        return ui.seekRound(seed, 'trend', ui.planWith('all'), function (b) {
          if (!b.bonus || b.bonus.now >= b.bonus.need) return false;
          spinNow();
          return view().booking.bonus.got;
        });
      },
      // 「約束に要る人」を外して、果たせなくなる知らせが出ている：曲の要求のある社と契約し、前の回では要求に当てはまらない札から選んだ9月か8月
      promise: function (seed) {
        var sign = ui.signWith(function (o) {
          return findBy(Dopa.config.sponsor.options, 'id', o.id).binds.some(function (b) { return b.key === 'castCount' && !!b.genres; });
        });
        var dodge = pickBy(function (c) { return -c.demandedBy.length; });
        return ['trend', 'summer'].some(function (round) {
          return ui.seekRound(seed, round, function (s, acts) { return sign(s, acts) || dodge(s, acts); }, function (b) {
            var list = cardsOf(b);
            var other = list.filter(function (c) { return !c.picked && !c.needed; })[0];
            if (!other || !list.some(function (c) { return c.needed && c.picked; })) return false;
            trySwap(other.singerId);
            b = view().booking;
            return b.demands.some(function (d) { return !d.ok; }) && cardsOf(b).some(function (c) { return c.needed && !c.picked; });
          });
        });
      },
      // 推しを外した2回押し（会社が降りる箱。T-714）
      breaks: function (seed) {
        return ui.breakNominees(seed, function (b) { return b.breaks.length > 0; });
      },
      // 残りが0を割る：お金の残らない決まった操作で進め、行ごとに額の高い札を選んだ
      tight: function (seed) {
        return ['booking', 'summer', 'trend'].some(function (round) {
          return ui.seekRound(seed, round, ui.spendPick, function () {
            ui.clearAllBookings();
            view().booking.rows.forEach(function (r) {
              r.cards.slice().sort(function (a, c) { return c.cost - a.cost; }).slice(0, r.take)
                .forEach(function (c) { ui.act(ui.findAction('toggleCandidate', 'singerId', c.singerId)); });
            });
            ui.app.events = [];
            return view().booking.leftAfterBreaks < 0;
          });
        });
      },
      // 「くわしく」を開いた静止画：選んでいる歌手のうち、いちばん文字が多い歌手（仲よし・不仲の数 → 紹介と持ち味の一文の字数）
      info: function (seed) {
        if (!may(seed)) return false;
        var v = view();
        var best = null;
        picked(cardsOf(v.booking)).forEach(function (c) {
          var s = findBy(v.singers, 'id', c.singerId);
          var score = (s.relations || []).length * 1000 + String(s.blurb || '').length + (s.trait ? String(s.trait.text).length : 0);
          if (!best || score > best.score) best = { score: score, id: s.id };
        });
        ui.singerInfo.queue(best.id);
        return true;
      },
    },
  });
})();
