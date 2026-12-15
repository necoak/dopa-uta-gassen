// 演出の土台（T-402。docs/api.md 9節「演出・音・振動（M4）」）：ui.motion（演出の秒数と記録）、ui.reel（リールの部品）、ui.vibe（振動）。
// 音は src/ui/sound.js（ui.sound）。どれも 2つ以上の画面が使う道具（「app.js を変えてよい範囲」の 2 と同じ扱いで、ファイルを分けた）。
//
// 決まり（docs/backlog.md の M4 の FX1〜FX9）
// - 演出は結果を変えない：画面は操作を押した瞬間に ui.act で1回だけエンジンに出し、演出は見せるのを遅らせるだけ。
//   リールの止まる字は、エンジンのイベント・view の値を画面が渡す（ここでは乱数を引かない。回っている途中の字も決まった順に回す）
// - 主ボタンを止める演出の長さは ui.motion.ms(<config.timing のキー>)。動きを減らす設定では timing.reducedMotion を掛け、
//   早送り（ui.pace.fast()）では timing.fastForward で割る
// - タイマーはいつも1つ（ui.reel の setTimeout を1本ずつつなぐ）。画面の leave() から ui.reel.cancel() を呼んで止める
// - 見本（ui.still）のあいだは、ui.motion.live(true) を呼ぶまで演出を動かさない（ui.motion.active() が false）。
//   見本の途中の絵は ui.reel.freeze（決まった字で止めた静止画。動かない）
// - 目印：リールの箱に data-reel（idle・spinning・stopped）、演出のあいだ画面の根（.screen）に data-fx（ui.motion.log の name）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  // ---- 画面だけの数（UC6。ゲームの数ではない） ----
  var LOG_MAX = 50; // ui.motion.log・ui.vibe.log に残す件数（新しいほうから）
  var REEL_FRAME_MS = 60; // 回っているリールの字を替える間（見本 docs/mock/screen-flow.html の spinReels の 60ms）
  var REEL_GLYPHS = '0123456789'; // 回っている途中に出す字（決まった順に回す。乱数を使わない）
  var REEL_PHASE = 3; // リールごとに回る字をずらす数（並んだリールが同じ字にならないように）
  // 振動のパターン（ミリ秒。振動・休み・振動…。1回 400ms まで。docs/api.md 9節の ui.vibe）
  var VIBE_PATTERNS = {
    jackpot: [60, 40, 60, 40, 120], // 大当たり（合計 320ms）
    legend: [90, 40, 90, 40, 140], // 伝説の名演（合計 400ms）
    alarm: [180, 80, 120], // 降板・不祥事（合計 380ms）
    rank: [40, 30, 40], // 評価・勝ち組の発表（合計 110ms）
  };

  function now() {
    var p = globalThis.performance;
    return p && typeof p.now === 'function' ? p.now() : Date.now();
  }
  function pushLog(list, entry) {
    list.unshift(entry);
    if (list.length > LOG_MAX) list.length = LOG_MAX;
  }
  // 見本・?screen=・自己テストの起動か（音と振動を求めない。FX7）
  function quiet() {
    return !!ui.still || !!(ui.params && ui.params.selftest);
  }

  // ---- ui.motion ----
  var motion = { live: false };
  var mlog = [];
  ui.motion = {
    // 端末が動きを減らす設定か
    reduced: function () {
      try {
        return !!(globalThis.matchMedia && globalThis.matchMedia('(prefers-reduced-motion: reduce)').matches);
      } catch (e) {
        return false;
      }
    },
    // config.timing[key] 秒を、いまの動きの設定と速さで直したミリ秒
    ms: function (key) {
      var t = Dopa.config.timing;
      var sec = t[key];
      if (typeof sec !== 'number') throw new Error('ui.motion.ms: config.timing にない秒数のキーです: ' + key);
      if (t.effectKeys.indexOf(key) >= 0 && ui.motion.reduced()) sec *= t.reducedMotion;
      if (ui.pace.fast()) sec /= t.fastForward;
      return sec * 1000;
    },
    // ui.still のあいだも、操作のあとの演出を本物の秒数で動かす（qa の式と e2e のテストだけが呼ぶ）
    live: function (on) {
      if (on !== undefined) motion.live = !!on;
      return motion.live;
    },
    // 操作のあとの演出を動かすか（遊んでいるとき、または live(true) のあと）
    active: function () {
      return !ui.still || motion.live;
    },
    log: mlog,
    // 演出を始める（記録に1行足し、画面の根に data-fx を付ける）。戻りの行を end に渡す
    begin: function (name, key, root) {
      var entry = { name: name, key: key, ms: ui.motion.ms(key), reduced: ui.motion.reduced(), fast: ui.pace.fast(), startedAt: now(), endedAt: null, skipped: false };
      // 画面の根は記録の中身に出さない（JSON にしたときに DOM が混ざらないように）
      Object.defineProperty(entry, 'root', { value: root || null, enumerable: false, writable: true });
      pushLog(mlog, entry);
      if (root) root.setAttribute('data-fx', name);
      return entry;
    },
    end: function (entry, skipped) {
      if (!entry || entry.endedAt !== null) return;
      entry.endedAt = now();
      entry.skipped = !!skipped;
      if (entry.root && entry.root.getAttribute('data-fx') === entry.name) entry.root.removeAttribute('data-fx');
    },
  };

  // ---- ui.reel ----
  // 回っているリールはいつも1組（画面は1つずつなので）。current：{ boxes, finals, stopAt, start, frame, timer, entry, tick, done }
  var current = null;

  function setReel(box, state) {
    box.setAttribute('data-reel', state);
  }

  function settle(i) {
    var c = current;
    var box = c.boxes[i];
    box.textContent = c.finals[i];
    box.classList.remove('moving');
    setReel(box, 'stopped');
  }

  function finish(skipped) {
    var c = current;
    current = null;
    if (c.timer !== null) clearTimeout(c.timer);
    if (c.tick) c.tick.stop();
    ui.motion.end(c.entry, skipped);
    if (c.done) c.done({ skipped: !!skipped });
  }

  function step() {
    var c = current;
    if (!c) return;
    c.timer = null;
    var elapsed = now() - c.start;
    c.frame++;
    var left = 0;
    var next = Infinity;
    for (var i = 0; i < c.boxes.length; i++) {
      if (c.boxes[i].getAttribute('data-reel') !== 'spinning') continue;
      if (elapsed >= c.stopAt[i]) {
        settle(i);
        ui.sound.cue('stop');
        continue;
      }
      left++;
      next = Math.min(next, c.stopAt[i] - elapsed);
      if (!c.reduced) c.boxes[i].textContent = c.glyphs[(c.frame + i * REEL_PHASE) % c.glyphs.length];
    }
    if (left === 0) return finish(false);
    c.timer = setTimeout(step, Math.max(0, Math.min(REEL_FRAME_MS, next)));
  }

  ui.reel = {
    // リールの箱（data-reel="idle"）。opts.glyph：回す前の字（既定「？」）、opts.class：足す class
    create: function (opts) {
      var o = opts || {};
      return ui.el('span', { class: 'reel' + (o.class ? ' ' + o.class : ''), 'data-reel': 'idle', text: o.glyph === undefined ? '？' : o.glyph });
    },
    // boxes を回し、finals の字で止める。全体の長さは ui.motion.ms(key)（最後のリールが止まるまで）。2本目からは
    // ui.motion.ms('reelStagger') ずつ遅れて止まる（config の注のとおり、reelStagger は key の秒数の中に収める）。
    // opts.fx：演出の名前（ui.motion.log の name・data-fx）、opts.root：data-fx を付ける画面の根、
    // opts.glyphs：回っている途中に決まった順で出す字の並び（文字列か配列。既定は数字。T-404 の役・返事のリールは config のラベル）。
    // 止まったら done({ skipped })。回る音 tick を1回求め（長さは回る長さ）、1本止まるごとに stop を求める
    spin: function (boxes, finals, key, done, opts) {
      var o = opts || {};
      ui.reel.cancel();
      var total = ui.motion.ms(key);
      var stagger = boxes.length > 1 ? ui.motion.ms('reelStagger') : 0;
      var stopAt = boxes.map(function (b, i) {
        return Math.max(0, total - (boxes.length - 1 - i) * stagger);
      });
      var reduced = ui.motion.reduced();
      boxes.forEach(function (b) {
        setReel(b, 'spinning');
        if (!reduced) b.classList.add('moving');
      });
      var glyphs = o.glyphs && o.glyphs.length ? o.glyphs : REEL_GLYPHS;
      current = { boxes: boxes, finals: finals.map(String), glyphs: glyphs, stopAt: stopAt, start: now(), frame: 0, timer: null, reduced: reduced, done: done || null, entry: null, tick: null };
      current.entry = ui.motion.begin(o.fx || 'reel', key, o.root || null);
      current.tick = ui.sound.cue('tick', { seconds: total / 1000 });
      step();
    },
    // 回っているリールをその場で止める（「止める」のボタン）。止めたものがあれば true
    stop: function () {
      if (!current) return false;
      var any = false;
      for (var i = 0; i < current.boxes.length; i++) {
        if (current.boxes[i].getAttribute('data-reel') !== 'spinning') continue;
        settle(i);
        any = true;
      }
      if (any) ui.sound.cue('stop'); // 残りをまとめて止めた音は1回（重ねない）
      finish(true);
      return true;
    },
    // 画面を離れるとき（leave()）：タイマーを止める。done は呼ばない
    cancel: function () {
      if (!current) return;
      var c = current;
      current = null;
      if (c.timer !== null) clearTimeout(c.timer);
      if (c.tick) c.tick.stop();
      ui.motion.end(c.entry, true);
    },
    spinning: function () {
      return !!current;
    },
    // 見本の静止画（data-reel="spinning" の見た目で、決まった字で止める。動かない）
    freeze: function (boxes, glyphs) {
      boxes.forEach(function (b, i) {
        b.textContent = glyphs[i];
        b.classList.remove('moving');
        setReel(b, 'spinning');
      });
    },
  };

  // ---- ui.vibe（振動） ----
  // 初めの値はオン（D-056 (2)。起動のときに ui.store.applyPrefs が保存の設定を入れる。T-403）
  var vibe = { on: true };
  var vlog = [];
  ui.vibe = {
    on: function () {
      return vibe.on;
    },
    set: function (on) {
      vibe.on = !!on;
      return vibe.on;
    },
    // 振動できる端末か（navigator.vibrate がある）。iPhone の Safari は false。振動の切りかえ（data-vibe）は true のときだけ出す（T-403）
    supported: function () {
      var nav = globalThis.navigator;
      return !!nav && typeof nav.vibrate === 'function';
    },
    patterns: VIBE_PATTERNS,
    log: vlog,
    // 振動を求める。iPhone の Safari などは navigator.vibrate がない（unsupported）。
    // 見本・自己テスト（still）、まだタップがない（locked）、設定がオフ（off）なら振動しない
    buzz: function (name) {
      var pattern = VIBE_PATTERNS[name];
      if (!pattern) throw new Error('ui.vibe.buzz: 知らない振動の名前です: ' + name);
      var entry = { name: name, at: now(), done: false, why: null };
      var nav = globalThis.navigator;
      var ua = nav && nav.userActivation;
      if (!vibe.on) entry.why = 'off';
      else if (!nav || typeof nav.vibrate !== 'function') entry.why = 'unsupported';
      else if (quiet()) entry.why = 'still';
      else if (ua ? !ua.hasBeenActive : !ui.sound.tapped()) entry.why = 'locked';
      else {
        try {
          entry.done = nav.vibrate(pattern) !== false;
          if (!entry.done) entry.why = 'unsupported';
        } catch (e) {
          entry.why = 'unsupported';
        }
      }
      pushLog(vlog, entry);
      return entry.done;
    },
  };
})();
