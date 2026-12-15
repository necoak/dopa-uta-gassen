// 音（T-402。docs/api.md 9節「演出・音・振動（M4）」の ui.sound）。効果音を Web Audio の発振器・雑音・フィルタでその場で作る。
// 音のファイル・audio の要素・data の URL の音・外部の URL を使わない（CLAUDE.md「外部通信の禁止」）。実在の曲を使わない。
// 音の作りは見本 docs/mock/screen-flow.html の audio()・voice()・drum() を下敷きにした。ただし端末の乱数（Math の random）を使わない
// （雑音のバッファは決まった自前の乱数で作る。D-056）。ジャンルの曲（ui.music）は T-403 でこのファイルに足す。
//
// 鳴らす条件（FX7）
// - AudioContext は、ユーザーの最初のタップ（文書の pointerdown・click。navigator.userActivation.hasBeenActive が true のとき、
//   それがない端末ではタップの処理の中）でだけ作る（ui.sound.unlock）。見本・?screen=（ui.still）と ?selftest では作らない
// - 音の設定がオフなら鳴らさない。初めの値はオン（D-056 (2)。保存は T-403 の ui.store の prefs。それまでは画面の中の記憶）
// - 求めた音は ui.sound.log に残す（鳴らさなかったら why に理由：off・unsupported・still・locked）
// - 画面を裏に回したら鳴っている音を止める
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var doc = globalThis.document;

  // ---- 画面だけの数（UC6。ゲームの数ではない） ----
  var LOG_MAX = 50; // ui.sound.log に残す件数（新しいほうから）
  var MASTER_GAIN = 0.5; // 全体の音量（見本の master 0.55 より少し小さく）
  var MAX_CUE_S = 1.5; // 効果音1つの長さの上限（秒）
  var TICK_GAP_S = 0.07; // 回る音のカチカチの間（秒）
  var TICK_DEFAULT_S = 0.6; // 回る音の長さを渡されなかったとき（秒）
  var NOISE_SEED = 20261215; // 雑音のバッファを作る自前の乱数の種（端末の乱数を使わない）
  var STOP_FADE_S = 0.02; // 止めるときに音量を下げる時間（プツッと鳴らないように）

  var st = { on: true, ctx: null, master: null, noise: null, tapped: false, playing: [] };
  var slog = [];

  function now() {
    var p = globalThis.performance;
    return p && typeof p.now === 'function' ? p.now() : Date.now();
  }
  function quiet() {
    return !!ui.still || !!(ui.params && ui.params.selftest);
  }
  function audioClass() {
    return globalThis.AudioContext || globalThis.webkitAudioContext || null;
  }
  function mtof(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }
  // 決まった自前の乱数（mulberry32。種が同じなら同じ並び）
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---- 音の部品（見本の voice・drum を下敷きにした） ----
  function noiseBuffer(ctx) {
    if (!st.noise) {
      var r = makeRng(NOISE_SEED);
      st.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var d = st.noise.getChannelData(0);
      for (var i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    }
    return st.noise;
  }
  // 1音（o：type・vol・a（立ち上がり）・r（余韻）・cut（低域通過）・slide（下から滑る）・glide（終わりの高さ）・vib（揺れの速さ））
  function voice(ctx, out, t, dur, midi, o) {
    var osc = ctx.createOscillator();
    osc.type = o.type || 'triangle';
    var f = mtof(midi);
    if (o.slide) {
      osc.frequency.setValueAtTime(f * Math.pow(2, -2 / 12), t);
      osc.frequency.exponentialRampToValueAtTime(f, t + 0.08);
    } else osc.frequency.setValueAtTime(f, t);
    if (o.glide) osc.frequency.exponentialRampToValueAtTime(mtof(o.glide), t + dur);
    if (o.vib && dur > 0.3) {
      var lfo = ctx.createOscillator();
      var lg = ctx.createGain();
      lfo.frequency.value = o.vib;
      lg.gain.setValueAtTime(0, t);
      lg.gain.linearRampToValueAtTime(12, t + 0.25);
      lfo.connect(lg);
      lg.connect(osc.detune);
      lfo.start(t);
      lfo.stop(t + dur + 0.3);
    }
    var g = ctx.createGain();
    var peak = o.vol || 0.16;
    var a = o.a || 0.01;
    var rel = o.r || 0.08;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, Math.max(t + a, t + dur - 0.02));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + rel);
    var node = osc;
    if (o.cut) {
      var fl = ctx.createBiquadFilter();
      fl.type = 'lowpass';
      fl.frequency.value = o.cut;
      osc.connect(fl);
      node = fl;
    }
    node.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + dur + rel + 0.05);
    return t + dur + rel;
  }
  // 雑音の一打（kind：wood・hat・clap）
  function hit(ctx, out, t, kind, vol) {
    var src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx);
    var f = ctx.createBiquadFilter();
    var g = ctx.createGain();
    var len = 0.06;
    if (kind === 'wood') {
      f.type = 'bandpass';
      f.frequency.value = 2600;
      f.Q.value = 8;
    } else if (kind === 'clap') {
      f.type = 'bandpass';
      f.frequency.value = 1400;
      len = 0.12;
    } else {
      f.type = 'highpass';
      f.frequency.value = 7000;
      len = 0.05;
    }
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    src.connect(f);
    f.connect(g);
    g.connect(out);
    src.start(t, 0, len + 0.02);
    return t + len;
  }

  // ---- 効果音（10個。名前は docs/api.md 9節の案のまま）。どれも (ctx, out, t, opts) で鳴らし、終わる時刻を返す ----
  var CUES = {
    // リールが回る：カチカチ（短い矩形波）を TICK_GAP_S ごと。長さは回る長さ（opts.seconds。上限 MAX_CUE_S）
    tick: function (ctx, out, t, o) {
      var dur = Math.min(MAX_CUE_S, Math.max(TICK_GAP_S, o.seconds || TICK_DEFAULT_S));
      var end = t;
      for (var k = 0; k * TICK_GAP_S < dur; k++) end = voice(ctx, out, t + k * TICK_GAP_S, 0.012, k % 2 ? 93 : 96, { type: 'square', vol: 0.05, a: 0.002, r: 0.02, cut: 4000 });
      return end;
    },
    // リールが1本止まる：木の音と低いドン
    stop: function (ctx, out, t) {
      hit(ctx, out, t, 'wood', 0.35);
      return voice(ctx, out, t, 0.05, 45, { type: 'sine', vol: 0.3, a: 0.003, r: 0.08, glide: 38 });
    },
    // 当たり・承諾・見つかった：上がる2音
    win: function (ctx, out, t) {
      voice(ctx, out, t, 0.09, 84, { type: 'triangle', vol: 0.18, a: 0.005, r: 0.04 });
      return voice(ctx, out, t + 0.1, 0.22, 91, { type: 'triangle', vol: 0.18, a: 0.005, r: 0.12 });
    },
    // 大当たり・伝説の名演：駆け上がる分散和音と、きらきら
    jackpot: function (ctx, out, t) {
      var notes = [72, 76, 79, 84, 88];
      for (var i = 0; i < notes.length; i++) voice(ctx, out, t + i * 0.07, 0.07, notes[i], { type: 'square', vol: 0.09, a: 0.003, r: 0.03, cut: 4200 });
      var h = t + notes.length * 0.07;
      [84, 88, 91].forEach(function (m) { voice(ctx, out, h, 0.5, m, { type: 'triangle', vol: 0.12, a: 0.01, r: 0.25, vib: 6 }); });
      for (var k = 0; k < 6; k++) hit(ctx, out, h + k * 0.08, 'hat', 0.08);
      return h + 0.75;
    },
    // はずれ・お断り・見つからない：下がる2音
    miss: function (ctx, out, t) {
      voice(ctx, out, t, 0.12, 64, { type: 'square', vol: 0.1, a: 0.005, r: 0.04, cut: 1400 });
      return voice(ctx, out, t + 0.14, 0.28, 59, { type: 'square', vol: 0.1, a: 0.005, r: 0.1, cut: 1200, glide: 57 });
    },
    // イベントの知らせ：2つのチャイム
    event: function (ctx, out, t) {
      voice(ctx, out, t, 0.15, 81, { type: 'sine', vol: 0.2, a: 0.005, r: 0.2 });
      return voice(ctx, out, t + 0.16, 0.25, 88, { type: 'sine', vol: 0.2, a: 0.005, r: 0.25 });
    },
    // 降板・不祥事：高低を3回くり返す警告
    alarm: function (ctx, out, t) {
      var end = t;
      for (var i = 0; i < 6; i++) end = voice(ctx, out, t + i * 0.13, 0.11, i % 2 ? 69 : 76, { type: 'sawtooth', vol: 0.08, a: 0.005, r: 0.02, cut: 2500 });
      return end;
    },
    // 名演：拍手（帯域を絞った雑音の粒。粒の間と強さは自前の乱数で決まった並び）
    cheer: function (ctx, out, t) {
      var r = makeRng(NOISE_SEED + 1);
      var at = t;
      var end = t;
      while (at < t + 1.1) {
        end = hit(ctx, out, at, 'clap', 0.08 + r() * 0.12);
        at += 0.03 + r() * 0.05;
      }
      return end;
    },
    // 目標に届いた・勝ち組の発表：ファンファーレ（タタタ・ターン）
    fanfare: function (ctx, out, t) {
      var o = { type: 'sawtooth', vol: 0.08, a: 0.01, r: 0.05, cut: 3000 };
      voice(ctx, out, t, 0.1, 67, o);
      voice(ctx, out, t + 0.12, 0.1, 67, o);
      voice(ctx, out, t + 0.24, 0.1, 72, o);
      var end = t;
      [72, 76, 79].forEach(function (m) { end = voice(ctx, out, t + 0.38, 0.6, m, { type: 'sawtooth', vol: 0.07, a: 0.02, r: 0.3, cut: 2600, vib: 5 }); });
      return end;
    },
    // 目標に届かず・更迭：下がる3音
    low: function (ctx, out, t) {
      voice(ctx, out, t, 0.24, 67, { type: 'triangle', vol: 0.16, a: 0.01, r: 0.05 });
      voice(ctx, out, t + 0.26, 0.24, 63, { type: 'triangle', vol: 0.16, a: 0.01, r: 0.05 });
      return voice(ctx, out, t + 0.52, 0.5, 60, { type: 'triangle', vol: 0.16, a: 0.01, r: 0.3, vib: 5 });
    },
  };

  // 鳴っている1つの音（cue の戻り）を止める
  function silence(p) {
    if (p.stopped) return;
    p.stopped = true;
    try {
      var t = st.ctx.currentTime;
      p.out.gain.cancelScheduledValues(t);
      p.out.gain.setValueAtTime(p.out.gain.value, t);
      p.out.gain.linearRampToValueAtTime(0, t + STOP_FADE_S);
    } catch (e) { /* 何もしない */ }
    var i = st.playing.indexOf(p);
    if (i >= 0) st.playing.splice(i, 1);
  }
  var NO_HANDLE = { stop: function () {} };

  ui.sound = {
    names: Object.keys(CUES),
    log: slog,
    on: function () {
      return st.on;
    },
    set: function (on) {
      st.on = !!on;
      if (!st.on) ui.sound.stopAll();
      return st.on;
    },
    // AudioContext を作ったか（自己テストと qa の式が「見本・自己テストでは作らない」を見る入口）
    created: function () {
      return !!st.ctx;
    },
    // 文書の最初のタップがあったか（userActivation のない端末の振動が見る）
    tapped: function () {
      return st.tapped;
    },
    // タップの処理から呼ぶ：AudioContext を作る・再開する。何度呼んでもよい。使えるようになったら true
    unlock: function () {
      if (quiet()) return false;
      var A = audioClass();
      if (!A) return false;
      var nav = globalThis.navigator;
      var ua = nav && nav.userActivation;
      if (ua && !ua.hasBeenActive) return false;
      if (!st.ctx) {
        try {
          st.ctx = new A();
          st.master = st.ctx.createGain();
          st.master.gain.value = MASTER_GAIN;
          var comp = st.ctx.createDynamicsCompressor();
          st.master.connect(comp);
          comp.connect(st.ctx.destination);
        } catch (e) {
          st.ctx = null;
          return false;
        }
      }
      if (st.ctx.state === 'suspended') {
        try {
          var p = st.ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        } catch (e) { /* 何もしない */ }
      }
      return true;
    },
    // 効果音を求める。opts.seconds：tick の長さ。戻りは { stop() }（鳴らさなかったときも同じ形）。
    // 同じ名前の音がまだ鳴っていれば、前のほうを止めてから鳴らす（連打で重ならない）
    cue: function (name, opts) {
      var make = CUES[name];
      if (!make) throw new Error('ui.sound.cue: 知らない効果音の名前です: ' + name);
      var entry = { name: name, at: now(), played: false, why: null };
      if (!st.on) entry.why = 'off';
      else if (!audioClass()) entry.why = 'unsupported';
      else if (quiet()) entry.why = 'still';
      else if (!st.ctx || st.ctx.state === 'closed') entry.why = 'locked';
      slog.unshift(entry);
      if (slog.length > LOG_MAX) slog.length = LOG_MAX;
      if (entry.why) return NO_HANDLE;
      var handle;
      try {
        var t0 = st.ctx.currentTime;
        // 鳴り終わったものを一覧から外し、同じ名前でまだ鳴っているものは止める
        st.playing = st.playing.filter(function (p) { return p.end > t0; });
        st.playing.slice().forEach(function (p) { if (p.name === name) silence(p); });
        var out = st.ctx.createGain();
        out.gain.value = 1;
        out.connect(st.master);
        handle = { name: name, out: out, stopped: false, end: Infinity };
        handle.end = make(st.ctx, out, t0 + 0.005, opts || {});
        st.playing.push(handle);
        entry.played = true;
      } catch (e) {
        entry.why = 'unsupported';
        return NO_HANDLE;
      }
      return { stop: function () { silence(handle); } };
    },
    // 鳴っている音を全部止める（画面の leave() と「音 オフ」から）
    stopAll: function () {
      st.playing.slice().forEach(silence);
    },
  };

  // 文書の最初のタップで音を使えるようにする（pointerdown がない端末は click）。画面を裏に回したら止める
  if (doc && typeof doc.addEventListener === 'function') {
    var onTap = function () {
      st.tapped = true;
      ui.sound.unlock();
    };
    doc.addEventListener('pointerdown', onTap, { capture: true, passive: true });
    doc.addEventListener('click', onTap, { capture: true, passive: true });
    doc.addEventListener('visibilitychange', function () {
      if (doc.visibilityState !== 'hidden') return;
      ui.sound.stopAll();
      if (st.ctx && st.ctx.state === 'running') {
        try {
          var p = st.ctx.suspend();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        } catch (e) { /* 何もしない */ }
      }
    });
  }
})();
