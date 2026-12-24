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
  // 知らせが出た直後のタップを受けない長さ（ミリ秒。H-065 (1)。T-702）。二度押しの2回目は、知らせを読んで押したタップではないので、
  // これだけのあいだは進まない。長さの理由：指の二度押しの間はふつう 0.1〜0.3秒（端末の二度押しの判定も 0.3〜0.5秒）で、
  // 新しい画面を見てからねらって押すには 0.5秒くらいかかる。その境い目に置く。早送りの待ち（noticeHold 2.5秒 ÷ 3 ＝ 約0.83秒）より短い。
  // 指の速さは変わらないので、早送りでも動きを減らす設定でも縮めない
  var TAP_GUARD_MS = 450;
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
    c.paint(box, c.finals[i]);
    box.classList.remove('moving');
    setReel(box, 'stopped');
  }
  function paintText(box, glyph) {
    box.textContent = glyph;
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
        if (c.onStop) c.onStop(i);
        continue;
      }
      left++;
      next = Math.min(next, c.stopAt[i] - elapsed);
      if (!c.reduced) c.paint(c.boxes[i], c.glyphs[(c.frame + i * REEL_PHASE) % c.glyphs.length]);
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
    // opts.stopAt：1本ずつの止まる時（ミリ秒。渡すと全体の長さはそのいちばん遅いもので、記録の ms もその長さ）、opts.onStop(i)：1本止まるごとに、
    // opts.paint(box, glyph)：字の描き方（既定は字をそのまま入れる。T-718 の出演交渉は目のキーを絵にする）。
    // 止まったら done({ skipped })。回る音 tick を1回求め（長さは回る長さ）、1本止まるごとに stop を求める
    spin: function (boxes, finals, key, done, opts) {
      var o = opts || {};
      ui.reel.cancel();
      var total = ui.motion.ms(key);
      var stagger = boxes.length > 1 ? ui.motion.ms('reelStagger') : 0;
      var stopAt = o.stopAt || boxes.map(function (b, i) {
        return Math.max(0, total - (boxes.length - 1 - i) * stagger);
      });
      var reduced = ui.motion.reduced();
      boxes.forEach(function (b) {
        setReel(b, 'spinning');
        if (!reduced) b.classList.add('moving');
      });
      var glyphs = o.glyphs && o.glyphs.length ? o.glyphs : REEL_GLYPHS;
      current = { boxes: boxes, finals: finals.map(String), glyphs: glyphs, stopAt: stopAt, start: now(), frame: 0, timer: null, reduced: reduced, done: done || null, onStop: o.onStop || null, paint: o.paint || paintText, entry: null, tick: null };
      current.entry = ui.motion.begin(o.fx || 'reel', key, o.root || null);
      if (o.stopAt) current.entry.ms = Math.max.apply(null, stopAt);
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

  // ---- ui.notice（知らせだけの画面を止めない。T-607。企画書15.3、docs/api.md 11.3 (r2)・11.6、PO の判断 (4)(12)） ----
  // view の notice.only が true の画面（押せるのが「決めて先へ」だけ）を、触らずに notice.holdSec 秒（早送りなら ui.pace.wait で割る。
  // 演出ではなく読む待ちなので、動きを減らす設定でも短くしない＝config の注のとおり effectKeys に入れない）待つか、画面のどこかを
  // 押したら、画面が actions() の proceed を出して年の進行へ戻す。エンジンには proceed を1回出すだけ（主ボタンを押したのと同じ）。
  // 効くのは PHASES の phase だけ（phase の名前で絞る）。T-620 で offer（打診のそろったあと）・show（本番の全員のあと）・cut（ケチ進行で
  // 0以上に戻ったあと）を足した（docs/api.md 11.3 (r3)。D-072 (k2)）。本番の全員のあとは、年の進行ではなく結果の画面へ進む（proceed）。
  // T-718 で booking（出演交渉のスロットの結果）を足した（arm は回し終わってから画面が呼ぶので、待ちはそこから数える）。
  // スポンサーの好調（news）は、遊んでいるときは年の進行の上の知らせ（screen-year.js）で出して戻すので、news の画面に来るのは
  // 演出を動かさないとき（見本・?screen=）だけ。
  // - 画面の根（.screen）に data-notice="hold"（目印。qa の道具・e2e が読む）と data-notice-ms（待つミリ秒）を付ける
  // - タイマーは1つ（arm で入れ、cancel・fire で止める）。演出を動かさないとき（ui.motion.active() が false：見本・?screen=）は入れない（FX6）
  // - くわしく見るシート（ui.singerInfo）が開いているあいだに時間が来たら、待ちをもう1回入れ直す（読んでいる途中で閉じない）
  // - ui.notice.fire() はタイマーが呼ぶのと同じ関数（自己テストが時刻を使わずに確かめる。FX6）
  // - 知らせが出た直後（TAP_GUARD_MS）のタップでは進まない（H-065 (1)）。画面の地も主ボタン（「決めて先へ」「結果へ」）も同じ：
  //   「止める」と「決めて先へ」は同じ場所に出るので、主ボタンだけ通すと二度押しで結果を見ないまま進む。ねらって押したかどうかは
  //   時刻で分ける（知らせが出たあとに見て押したタップは、これより遅い）。受けなかったタップは何もしない（待ちはそのまま続き、
  //   もう1回押せばすぐ進む）。受けないのは指とマウスのタップだけで、そうでない押し方（click の detail が 0。
  //   キーボードの Enter・Space、式の click()）はすぐ通す：描き直しでフォーカスが外れるので二度押しでは届かず、新しいボタンを
  //   選び直して押した＝ねらって押したと分かる。「i」（くわしく見る）は進む操作ではないので止めない。年の進行の上の好調の知らせ（screen-year.js）も
  //   同じ ui.notice.tooSoon を使う
  var NOTICE_PHASES = ['budget', 'booking', 'news', 'offer', 'show', 'cut'];
  // 「まもなく〜・タップですぐ」の行の文（画面の言い方。proceed の行き先：本番の全員のあとは結果の画面、ほかは年の進行）
  var NOTICE_TEXT = { show: 'まもなく結果へ進む・タップですぐ', booking: 'まもなく先へ進む・タップですぐ' }; // booking は、残りが0を割っていればケチ進行へ進む
  var NOTICE_TEXT_DEFAULT = 'まもなく年の進行へ戻る・タップですぐ';
  var NOTICE_TEXT_PAUSED = '確かめているあいだは進まない'; // ui.notice.pause のあいだ（T-710）
  var hold = null; // { phase, ms, root, timer, entry, at, paused }
  var nlog = [];
  function noticeOf(state) {
    if (!state || NOTICE_PHASES.indexOf(state.phase) < 0) return null;
    var n = Dopa.engine.view(state).notice;
    return n && n.only ? n : null;
  }
  function holdStop() {
    if (hold && hold.timer !== null) clearTimeout(hold.timer);
    if (hold) hold.timer = null;
  }
  function holdStart() {
    holdStop();
    hold.timer = setTimeout(function () {
      hold.timer = null;
      ui.notice.fire();
    }, hold.ms);
  }
  // 終える：止めて記録を閉じ、まだ同じ知らせだけの画面なら proceed を出して phase に合う画面へ（ui.run）
  function holdEnd(skipped) {
    var h = hold;
    if (!h) return false;
    holdStop();
    hold = null;
    if (h.entry && h.entry.endedAt === null) {
      h.entry.endedAt = now();
      h.entry.skipped = !!skipped;
    }
    var s = ui.app.state;
    if (!s || s.phase !== h.phase || !noticeOf(s)) return false;
    var a = ui.findAction('proceed');
    if (!a) return false;
    ui.run(a);
    return true;
  }
  ui.notice = {
    phases: NOTICE_PHASES,
    now: now, // 押した時刻を覚えるときの時計（tooSoon に渡す at と同じ）
    tapGuardMs: TAP_GUARD_MS,
    // 知らせが出た時刻 at（performance.now）から見て、このタップ（click のイベント）は早すぎるか（進む操作として受けない）。
    // 出る前の時刻のものは押し方によらず早すぎる。出たあとは、指とマウス（detail が 1 以上）だけ TAP_GUARD_MS まで
    tooSoon: function (at, e) {
      if (!e || typeof e.timeStamp !== 'number') return false;
      return e.timeStamp < at || (e.detail > 0 && e.timeStamp - at < TAP_GUARD_MS);
    },
    // いまの state が、画面を止めない知らせだけの画面なら view の notice（{ only, holdSec }）、ほかは null
    of: function (state) {
      return noticeOf(state === undefined ? ui.app.state : state);
    },
    // 画面の根に目印を付け、押したらすぐ戻るようにし、演出を動かすときは待ちのタイマーを入れる。知らせだけの画面でなければ何もしない
    arm: function (root) {
      var n = noticeOf(ui.app.state);
      if (!n || !root) return false;
      if (hold && hold.root === root) return true;
      ui.notice.cancel();
      var ms = ui.pace.wait(n.holdSec);
      hold = { phase: ui.app.state.phase, ms: ms, root: root, timer: null, entry: null, at: now() };
      root.setAttribute('data-notice', 'hold');
      root.setAttribute('data-notice-ms', String(ms));
      // 押したらすぐ戻る。ただし知らせが出た直後のタップは数えない（ui.notice.tooSoon。待ちを始めた押し方そのもの＝予算会議の「止める」で
      // 止まったときなど、同じクリックが根まで上がってくるものも、出る前の時刻なのでここで外れる）
      root.addEventListener('click', function (e) {
        if (!hold || hold.root !== root || hold.paused || ui.notice.tooSoon(hold.at, e)) return;
        holdEnd(true);
      });
      // 主ボタンは自分の onclick で proceed を出すので、出た直後のタップはボタンに届く前（capture）に止める
      root.addEventListener('click', function (e) {
        if (!hold || hold.root !== root || !ui.notice.tooSoon(hold.at, e)) return;
        if (e.target && e.target.closest && e.target.closest('[data-primary]')) e.stopPropagation();
      }, true);
      if (ui.motion.active()) {
        hold.entry = { name: 'notice:' + hold.phase, holdSec: n.holdSec, ms: ms, fast: ui.pace.fast(), startedAt: now(), endedAt: null, skipped: false, waits: 1 };
        pushLog(nlog, hold.entry);
        holdStart();
        var fill = root.querySelector('.nt-fill');
        if (fill) fill.style.animationDuration = ms + 'ms';
        root.classList.add('notice-live');
      }
      return true;
    },
    // 2回押しの確かめのあいだ、待ちを止める（T-710。打診のそろったあとの「声がけを取り消す」）：on のあいだはタイマーも地を押すのも
    // 効かない（主ボタンは、押した人が選んだ道なので効く）。off で待ちを初めから入れ直し、帯も初めから減らす。
    // off にしたタップそのもの（根まで上がってくる）では進まない（hold.at を今にするので tooSoon で外れる）
    pause: function (on) {
      if (!hold || !!hold.paused === !!on) return false;
      hold.paused = !!on;
      hold.root.classList.toggle('notice-paused', hold.paused);
      var t = hold.root.querySelector('.nt-text');
      if (t) t.textContent = hold.paused ? NOTICE_TEXT_PAUSED : ui.notice.text(hold.phase);
      if (hold.paused) holdStop();
      else {
        hold.at = now();
        if (ui.motion.active()) {
          if (hold.entry) hold.entry.waits++;
          holdStart();
        }
      }
      return true;
    },
    paused: function () {
      return !!(hold && hold.paused);
    },
    pausedText: NOTICE_TEXT_PAUSED,
    // タイマーが呼ぶ（時間が来た）。シートが開いていれば待ちを入れ直す
    fire: function () {
      if (!hold || hold.paused) return false;
      if (ui.singerInfo && ui.singerInfo.openId() && ui.motion.active()) {
        if (hold.entry) hold.entry.waits++;
        holdStart();
        return false;
      }
      return holdEnd(false);
    },
    // 画面を離れるとき（leave()）：タイマーを止める（proceed は出さない）
    cancel: function () {
      if (!hold) return;
      holdStop();
      if (hold.entry && hold.entry.endedAt === null) {
        hold.entry.endedAt = now();
        hold.entry.skipped = true;
      }
      hold = null;
    },
    // いまの待ち（なければ null）：{ phase, ms, ticking }
    state: function () {
      return hold ? { phase: hold.phase, ms: hold.ms, ticking: hold.timer !== null } : null;
    },
    // いまの知らせが出た時刻（performance.now。なければ null）。自己テストが、この時刻からの差でタップを作る（FX6）
    shownAt: function () {
      return hold ? hold.at : null;
    },
    log: nlog,
    // 主ボタンの行（.actions）に、知らせだけの画面なら hint の1行を先頭に足して返す（主ボタンの文字と働きは前のまま。押せばすぐ戻る）
    foot: function (row) {
      if (noticeOf(ui.app.state)) row.insertBefore(ui.notice.hint(), row.firstChild);
      return row;
    },
    // 主ボタンの上の1行（自分で戻ることの説明と、減っていく帯。帯は演出を動かすときだけ減る。動きを減らす設定では減らさない）。
    // 文は phase（省けばいまの state の phase）で決める（本番の全員のあとは「結果へ進む」。T-620）
    text: function (phase) {
      var ph = phase === undefined ? ui.app.state && ui.app.state.phase : phase;
      return NOTICE_TEXT[ph] || NOTICE_TEXT_DEFAULT;
    },
    hint: function (phase) {
      return ui.el('p', { class: 'nt-hint', 'data-notice-hint': '1' }, [
        ui.el('span', { class: 'nt-text', 'data-nowrap': true, text: ui.notice.text(phase) }),
        ui.el('span', { class: 'nt-bar', 'aria-hidden': 'true' }, [ui.el('span', { class: 'nt-fill' })]),
      ]);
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
