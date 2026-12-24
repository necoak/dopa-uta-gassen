// 音（T-402。docs/api.md 9節「演出・音・振動（M4）」の ui.sound）。効果音を Web Audio の発振器・雑音・フィルタでその場で作る。
// 音のファイル・audio の要素・data の URL の音・外部の URL を使わない（CLAUDE.md「外部通信の禁止」）。実在の曲を使わない。
// 音の作りは見本 docs/mock/screen-flow.html の audio()・voice()・drum() を下敷きにした。ただし端末の乱数（Math の random）を使わない
// （雑音のバッファは決まった自前の乱数で作る。D-056）。ジャンルの曲（ui.music）は T-403 で下の「ジャンルの曲」に足した。
//
// 鳴らす条件（FX7）
// - AudioContext は、ユーザーの最初のタップ（文書の pointerdown・click。navigator.userActivation.hasBeenActive が true のとき、
//   それがない端末ではタップの処理の中）でだけ作る（ui.sound.unlock）。見本・?screen=（ui.still）と ?selftest では作らない
// - 音の設定がオフなら鳴らさない。初めの値はオン（D-056 (2)。起動のときに ui.store.applyPrefs が保存の設定（dopautagassen.v1.prefs）を入れる。T-403）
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
    } else if (o.chirp) {
      // 跳ねる頭（1オクターブ上から一瞬で落ちる。ジャンル「今年」のリード）
      osc.frequency.setValueAtTime(f * 2, t);
      osc.frequency.exponentialRampToValueAtTime(f, t + 0.03);
    } else osc.frequency.setValueAtTime(f, t);
    if (o.glide) osc.frequency.exponentialRampToValueAtTime(mtof(o.glide), t + dur);
    if (o.vib && dur > 0.3) {
      var lfo = ctx.createOscillator();
      var lg = ctx.createGain();
      lfo.frequency.value = o.vib;
      lg.gain.setValueAtTime(0, t);
      // 揺れの深さ（セント）と、揺れ始めるまでの間（こぶし）。効果音は既定の 12 セント・0.25 秒
      lg.gain.linearRampToValueAtTime(o.vibDepth || 12, t + (o.vibDelay !== undefined ? o.vibDelay + 0.15 : 0.25));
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
    if (o.decay) g.gain.exponentialRampToValueAtTime(peak * 0.25, t + o.decay); // ピアノのように減っていく音
    g.gain.setValueAtTime(o.decay ? peak * 0.25 : peak, Math.max(t + a, t + dur - 0.02));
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
    } else if (kind === 'snare') {
      f.type = 'bandpass';
      f.frequency.value = 1800;
      len = 0.16;
    } else if (kind === 'ohat') {
      f.type = 'highpass';
      f.frequency.value = 7000;
      len = 0.18;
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

  // ---- 効果音（11個。名前は docs/api.md 9節の案のままと、T-718 の reach）。どれも (ctx, out, t, opts) で鳴らし、終わる時刻を返す ----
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
    // リーチ（出演交渉で2つそろった）：半音ずつせり上がる短い音。3本目が止まるまで鳴る
    reach: function (ctx, out, t) {
      var end = t;
      for (var i = 0; i < 10; i++) end = voice(ctx, out, t + i * 0.09, 0.05, 72 + i, { type: 'square', vol: 0.05 + i * 0.004, a: 0.003, r: 0.03, cut: 3600 });
      return end;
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
      haltSong(true); // 曲も止める（ui.music。画面の「再生中」の印を消せるように onEnd を呼ぶ）
    },
  };

  // ---- ジャンルの曲（T-403。docs/api.md 9節の ui.music。企画書3節「ジャンル」） ----
  // 曲は音のファイルを持たず、ジャンルの型（音階・テンポ・和音の進行・リズムの型・音色）から決まった手順で組む。
  // 下敷きは見本 docs/mock/screen-flow.html の GENRES・compose・playSong（ユーザーが聞いた形）。見本から変えたところ：
  // - 曲の番号ごとに和音の進行（progs）と調（keys）を替える（見本は番号でメロディだけが替わった。3曲の違いが分かるように）
  // - 乱数の種はジャンルのキーと番号の文字から作る（端末の乱数を使わない。同じ引数なら同じ曲）
  // - メロディの高さは MELODY_LO〜MELODY_HI に収める（外れたらオクターブで折り返す）
  // compose は音を出さず、DOM と AudioContext に触らない（node で src/ui/sound.js を読んで確かめられる）。
  var MAX_SONG_S = 16; // 1曲の長さの上限（秒。docs/backlog.md「T-403 の完了条件」1）
  var MELODY_LO = 48; // メロディの高さの下限（MIDI の番号。48＝ド3）
  var MELODY_HI = 88; // メロディの高さの上限（MIDI の番号。88＝ミ6）
  var SONG_TAIL_S = 0.6; // 最後の音の余韻（曲の終わりの知らせはこのぶん遅らせる）
  var SONG_LEAD_S = 0.08; // 鳴らし始めるまでの間（秒）
  var SONG_FADE_S = 0.15; // 曲を止めるとき・opts.seconds で切るときに小さくする時間（秒）
  var REST_RATE = 0.12; // 弱拍の音を休みにする割合（見本と同じ）
  var QUAL = { M: [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10] };
  // 太鼓（16分の16マスで1小節。見本の DRUMS）
  var DRUMS = {
    enka: { kick: [0, 8], wood: [4, 12] },
    kayo: { kick: [0, 8], snare: [4, 12], hat: [2, 6, 10, 14] },
    four: { kick: [0, 4, 8, 12], snare: [4, 12], ohat: [2, 6, 10, 14] },
    rnb: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] },
    edm: { kick: [0, 4, 8, 12], clap: [4, 12], hat: [2, 3, 6, 7, 10, 11, 14, 15] },
    lofi: { kick: [0, 6, 10], snare: [4, 12], hat: [0, 3, 6, 8, 11, 14] },
    hyper: { kick: [0, 3, 6, 8, 11, 14], clap: [4, 12], hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] },
  };
  // ジャンルの型。キーは config.genres と同じ7つ（名前は config.genres の label を使う。sub は試聴の面に出す型のひとこと）。
  // progs：曲の番号ごとの和音の進行（[根の半音, 和音の種類] を1小節ずつ）。keys：曲の番号ごとの移調（半音）。
  // rhythms：1小節のメロディの長さの並び（16分の数。足して16）。bass：root5（1拍目と3拍目の根と5度）か octave（8分のオクターブ）。
  // pad：strings（のばす弦）・piano（減っていく和音）・bell（きらきら）・saw（8分の和音）・ep（やわらかい鍵盤）・arp（跳ねる分散和音）
  var GENRES = {
    enka: {
      sub: 'ヨナ抜き短音階・こぶし・ゆったり', bpm: 76, root: 57, scale: [0, 2, 3, 7, 8], bars: 4,
      progs: [[[0, 'm'], [0, 'm'], [5, 'm'], [7, '7']], [[0, 'm'], [5, 'm'], [7, '7'], [0, 'm']], [[0, 'm'], [8, 'M'], [5, 'm'], [7, '7']]],
      keys: [0, -2, 2],
      lead: { type: 'sawtooth', cut: 1800, a: 0.06, r: 0.25, vib: 6, vibDepth: 18, vibDelay: 0.25, slide: true },
      bass: 'root5', drums: 'enka', pad: 'strings',
      rhythms: [[4, 2, 2, 8], [2, 2, 4, 8], [6, 2, 8], [4, 4, 8]],
    },
    kayo: {
      sub: '短調・ストリングス', bpm: 108, root: 62, scale: [0, 2, 3, 5, 7, 8, 11], bars: 4,
      progs: [[[0, 'm'], [5, 'm'], [7, '7'], [0, 'm']], [[0, 'm'], [8, 'M'], [5, 'm'], [7, '7']], [[0, 'm'], [3, 'M'], [5, 'm'], [7, '7']]],
      keys: [0, -3, 2],
      lead: { type: 'square', cut: 2400, a: 0.02, r: 0.12, vib: 5.5, vibDepth: 10, vibDelay: 0.2 },
      bass: 'root5', drums: 'kayo', pad: 'strings',
      rhythms: [[2, 2, 2, 2, 4, 4], [3, 1, 2, 2, 8], [2, 2, 4, 4, 4], [4, 2, 2, 8]],
    },
    y90: {
      sub: 'きらきらシンセ・四つ打ち', bpm: 132, root: 60, scale: [0, 2, 4, 7, 9], bars: 8,
      progs: [[[0, 'M'], [7, 'M'], [9, 'm'], [5, 'M']], [[9, 'm'], [5, 'M'], [7, 'M'], [0, 'M']], [[0, 'M'], [9, 'm'], [5, 'M'], [7, 'M']]],
      keys: [0, 2, -1],
      lead: { type: 'square', cut: 3200, a: 0.01, r: 0.08 },
      bass: 'octave', drums: 'four', pad: 'bell',
      rhythms: [[2, 2, 2, 2, 2, 2, 4], [4, 2, 2, 4, 4], [2, 2, 4, 2, 2, 4], [1, 1, 2, 4, 8]],
    },
    y00: {
      sub: 'ピアノ・王道進行・ミドルテンポ', bpm: 96, root: 55, scale: [0, 2, 4, 5, 7, 9, 11], bars: 4,
      progs: [[[5, 'M7'], [7, 'M'], [4, 'm7'], [9, 'm']], [[5, 'M7'], [7, '7'], [4, 'm7'], [9, 'm7']], [[5, 'M7'], [7, 'M'], [9, 'm'], [0, 'M']]],
      keys: [0, 2, -2],
      lead: { type: 'triangle', cut: 4000, a: 0.005, r: 0.35 },
      bass: 'root5', drums: 'rnb', pad: 'piano',
      rhythms: [[3, 1, 2, 2, 4, 4], [2, 2, 2, 2, 8], [1, 1, 2, 4, 2, 2, 4], [4, 4, 8]],
    },
    y10: {
      sub: '速い16分・ノリのいいシンセ', bpm: 152, root: 65, scale: [0, 2, 4, 5, 7, 9], bars: 8,
      progs: [[[9, 'm'], [5, 'M'], [0, 'M'], [7, 'M']], [[0, 'M'], [7, 'M'], [9, 'm'], [5, 'M']], [[5, 'M'], [7, 'M'], [9, 'm'], [9, 'm']]],
      keys: [0, -2, -4],
      lead: { type: 'sawtooth', cut: 3000, a: 0.005, r: 0.06 },
      bass: 'octave', drums: 'edm', pad: 'saw',
      rhythms: [[1, 1, 1, 1, 2, 2, 4, 4], [2, 1, 1, 2, 2, 4, 4], [1, 1, 2, 1, 1, 2, 8], [2, 2, 2, 2, 2, 2, 2, 2]],
    },
    y20: {
      sub: 'メジャーセブンス・ゆるいシンコペーション', bpm: 92, root: 63, scale: [0, 2, 4, 7, 9, 11, 14], bars: 4,
      progs: [[[0, 'M7'], [9, 'm7'], [2, 'm7'], [7, '7']], [[5, 'M7'], [4, 'm7'], [2, 'm7'], [0, 'M7']], [[2, 'm7'], [7, '7'], [0, 'M7'], [9, 'm7']]],
      keys: [0, -3, 2],
      lead: { type: 'triangle', cut: 2200, a: 0.02, r: 0.2, vib: 4.5, vibDepth: 6, vibDelay: 0.3 },
      bass: 'root5', drums: 'lofi', pad: 'ep',
      rhythms: [[3, 3, 2, 4, 4], [1, 2, 1, 4, 3, 5], [2, 3, 3, 8], [3, 1, 4, 2, 6]],
    },
    now: {
      sub: '速いテンポ・跳ねるアルペジオ', bpm: 172, root: 59, scale: [0, 2, 3, 5, 7, 8, 10], bars: 8,
      progs: [[[0, 'm'], [8, 'M'], [3, 'M'], [10, 'M']], [[8, 'M'], [10, 'M'], [0, 'm'], [0, 'm']], [[0, 'm'], [10, 'M'], [8, 'M'], [7, 'M']]],
      keys: [0, 2, -2],
      lead: { type: 'square', cut: 5000, a: 0.002, r: 0.05, chirp: true },
      bass: 'octave', drums: 'hyper', pad: 'arp',
      rhythms: [[1, 1, 1, 1, 1, 1, 2, 2, 2, 4], [2, 1, 1, 2, 2, 1, 1, 2, 4], [1, 1, 2, 1, 1, 2, 1, 1, 2, 4]],
    },
  };
  var GENRE_KEYS = Object.keys(GENRES);

  // 文字から乱数の種を作る（FNV-1a。同じ文字なら同じ種）
  function seedOf(text) {
    var h = 0x811c9dc5;
    for (var i = 0; i < text.length; i++) {
      h ^= text.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  }
  function pickOf(list, tune) {
    return list[(tune - 1) % list.length];
  }
  function fold(m) {
    while (m > MELODY_HI) m -= 12;
    while (m < MELODY_LO) m += 12;
    return m;
  }
  function round(x) {
    return Math.round(x * 10000) / 10000;
  }

  // 曲を組む（音を出さない）。戻り：{ genre, tune, bpm, step, bars, length, notes: [{ t, d, m }]（メロディ）,
  // backing: [{ t, d, m, part }]（part：pad・bass）, drums: [{ t, k }] }。t・d は秒、m は MIDI の音の高さ
  function compose(genre, tune) {
    var G = GENRES[genre];
    if (!G) throw new Error('ui.music.compose: 知らないジャンルです: ' + genre);
    if (!(tune >= 1) || Math.floor(tune) !== tune) throw new Error('ui.music.compose: 曲の番号は1からの整数です: ' + tune);
    var r = makeRng(seedOf('dopauta:' + genre + ':' + tune));
    var step = 60 / G.bpm / 4; // 16分の長さ（秒）
    var bars = G.bars;
    while (bars > 1 && bars * 16 * step > MAX_SONG_S) bars--;
    var root = G.root + pickOf(G.keys, tune);
    var prog = pickOf(G.progs, tune);
    var scaleNotes = [];
    for (var o = -1; o <= 2; o++) for (var si = 0; si < G.scale.length; si++) scaleNotes.push(root + o * 12 + G.scale[si]);
    var baseIdx = G.scale.length; // 根の1オクターブ上のあたりから
    var deg = 2 + Math.floor(r() * 2);
    var notes = [];
    var backing = [];
    var drums = [];
    for (var bar = 0; bar < bars; bar++) {
      var ch = prog[bar % prog.length];
      var quality = QUAL[ch[1]];
      var chordTones = quality.map(function (x) { return (ch[0] + x) % 12; });
      var tb = bar * 16 * step;
      // メロディ
      var rhythm = G.rhythms[Math.floor(r() * G.rhythms.length)];
      var pos = 0;
      for (var i = 0; i < rhythm.length; i++) {
        var len = rhythm[i];
        var strong = pos % 8 === 0;
        var last = bar === bars - 1 && i === rhythm.length - 1;
        if (r() < REST_RATE && !strong && !last) {
          pos += len;
          continue;
        }
        var stepDeg = Math.round((r() - 0.5) * 4);
        if (Math.abs(stepDeg) > 2) stepDeg = stepDeg > 0 ? 2 : -2;
        deg = Math.max(-1, Math.min(G.scale.length + 2, deg + stepDeg));
        var midi = scaleNotes[baseIdx + deg];
        if (strong || last) {
          // 強拍と最後は和音の音に寄せる
          var best = midi;
          var bd = 99;
          for (var d = -3; d <= 3; d++) {
            var pc = (((midi + d - root) % 12) + 12) % 12;
            if (chordTones.indexOf(pc) >= 0 && Math.abs(d) < bd) {
              bd = Math.abs(d);
              best = midi + d;
            }
          }
          midi = best;
        }
        if (last) midi = root + 12;
        notes.push({ t: round(tb + pos * step), d: round(len * step * 0.95), m: fold(midi) });
        pos += len;
      }
      // 伴奏（和音）
      var tones = quality.map(function (x) { return root - 12 + ch[0] + x; });
      var k;
      if (G.pad === 'strings') tones.forEach(function (m) { backing.push({ t: round(tb), d: round(16 * step * 0.98), m: m, part: 'pad' }); });
      else if (G.pad === 'piano' || G.pad === 'ep') [0, 6, 8, 14].forEach(function (s) { tones.forEach(function (m) { backing.push({ t: round(tb + s * step), d: round(step * 1.6), m: m, part: 'pad' }); }); });
      else if (G.pad === 'bell') [0, 4, 8, 12].forEach(function (s, j) { backing.push({ t: round(tb + s * step), d: round(step * 2), m: tones[j % tones.length] + 24, part: 'pad' }); });
      else if (G.pad === 'arp') {
        // 跳ねる分散和音：上がって下がる（根・3度・5度・オクターブ・5度・3度…）を16分で
        var up = tones.slice(0, 3).map(function (m) { return m + 12; }).concat([tones[0] + 24]);
        var arp = up.concat(up.slice(1, up.length - 1).reverse());
        for (k = 0; k < 16; k++) backing.push({ t: round(tb + k * step), d: round(step * (k % 2 ? 0.6 : 1.1)), m: arp[k % arp.length], part: 'pad' });
      } else for (k = 0; k < 16; k += 2) backing.push({ t: round(tb + k * step), d: round(step * 1.2), m: tones[(k / 2) % tones.length] + 12, part: 'pad' });
      // ベース
      var bm = root - 24 + ch[0];
      if (G.bass === 'octave') for (k = 0; k < 16; k += 2) backing.push({ t: round(tb + k * step), d: round(step * 0.9), m: bm + (k % 4 ? 12 : 0), part: 'bass' });
      else [0, 8].forEach(function (s, j) { backing.push({ t: round(tb + s * step), d: round(step * 7), m: bm + (j ? 7 : 0), part: 'bass' }); });
      // 太鼓
      var D = DRUMS[G.drums];
      Object.keys(D).forEach(function (kind) { D[kind].forEach(function (s) { drums.push({ t: round(tb + s * step), k: kind }); }); });
    }
    return { genre: genre, tune: tune, bpm: G.bpm, step: round(step), bars: bars, length: round(bars * 16 * step), notes: notes, backing: backing, drums: drums };
  }

  // 太鼓の一打（kick は発振器、ほかは雑音）
  function drumHit(ctx, out, t, kind) {
    if (kind !== 'kick') return hit(ctx, out, t, kind, kind === 'ohat' ? 0.1 : kind === 'hat' ? 0.07 : kind === 'wood' ? 0.35 : 0.28);
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(0.55, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + 0.3);
    return t + 0.25;
  }
  // 伴奏の音色（見本の playSong のまま）
  function backingVoice(G, part) {
    if (part === 'bass') return G.bass === 'octave' ? { type: 'square', cut: 700, a: 0.003, r: 0.04, vol: 0.07 } : { type: 'triangle', a: 0.01, r: 0.1, vol: 0.12 };
    if (G.pad === 'strings') return { type: 'sawtooth', cut: 900, a: 0.25, r: 0.4, vol: 0.035 };
    if (G.pad === 'piano' || G.pad === 'ep') return { type: 'triangle', cut: 2200, a: 0.003, r: 0.3, vol: 0.03, decay: 0.2 };
    if (G.pad === 'bell') return { type: 'sine', a: 0.002, r: 0.4, vol: 0.04, decay: 0.1 };
    if (G.pad === 'arp') return { type: 'square', cut: 2600, a: 0.002, r: 0.04, vol: 0.022 };
    return { type: 'sawtooth', cut: 1600, a: 0.003, r: 0.05, vol: 0.025 };
  }

  // 鳴っている曲（いつも1つ）：{ genre, tune, bus, timer, onEnd }
  var song = null;
  // 曲を止める。notify が true なら onEnd を呼ぶ（曲が終わった・音をオフにした・画面を裏に回した）。
  // 画面が自分で止めるとき（ui.music.stop）は呼ばない
  function haltSong(notify) {
    if (!song) return;
    var cur = song;
    song = null;
    if (cur.timer !== null) clearTimeout(cur.timer);
    if (cur.bus && st.ctx) {
      try {
        var t = st.ctx.currentTime;
        cur.bus.gain.cancelScheduledValues(t);
        cur.bus.gain.setValueAtTime(cur.bus.gain.value, t);
        cur.bus.gain.linearRampToValueAtTime(0, t + SONG_FADE_S);
      } catch (e) { /* 何もしない */ }
    }
    if (notify && typeof cur.onEnd === 'function') cur.onEnd();
  }

  ui.music = {
    genres: GENRES,
    keys: GENRE_KEYS,
    maxSeconds: MAX_SONG_S,
    range: { lo: MELODY_LO, hi: MELODY_HI },
    compose: compose,
    // 曲を鳴らす。opts.seconds：頭からその秒数だけ鳴らして小さくして止める（本番の1組の待ち）。opts.onEnd：曲が自分で終わったとき
    // （と、音をオフにした・画面を裏に回したとき）に呼ぶ。求めた曲は ui.sound.log に music:<genre>:<tune> で残す。
    // 音がオフ（off）・Web Audio がない（unsupported）ときは鳴らさず、playing() は null のまま。見本（still）・タップの前（locked）は
    // 音を出さないが、playing() は曲の長さのあいだ { genre, tune } を返す（画面の「再生中」の印と qa の式のため）。
    // 戻り：playing() に入ったら true
    play: function (genre, tune, opts) {
      var o = opts || {};
      var made = compose(genre, tune);
      haltSong(false);
      var entry = { name: 'music:' + genre + ':' + tune, at: now(), played: false, why: null };
      if (!st.on) entry.why = 'off';
      else if (!audioClass()) entry.why = 'unsupported';
      else if (quiet()) entry.why = 'still';
      else if (!st.ctx || st.ctx.state === 'closed') entry.why = 'locked';
      slog.unshift(entry);
      if (slog.length > LOG_MAX) slog.length = LOG_MAX;
      if (entry.why === 'off' || entry.why === 'unsupported') return false;
      var seconds = o.seconds > 0 ? Math.min(made.length, o.seconds) : made.length;
      var cur = { genre: genre, tune: tune, bus: null, timer: null, onEnd: o.onEnd || null };
      if (!entry.why) {
        try {
          var G = GENRES[genre];
          var t0 = st.ctx.currentTime + SONG_LEAD_S;
          var bus = st.ctx.createGain();
          bus.gain.value = 1;
          bus.connect(st.master);
          var lead = { vol: 0.15 };
          Object.keys(G.lead).forEach(function (k) { lead[k] = G.lead[k]; });
          made.notes.forEach(function (n) { if (n.t < seconds) voice(st.ctx, bus, t0 + n.t, Math.min(n.d, seconds - n.t), n.m, lead); });
          var pad = backingVoice(G, 'pad');
          var bass = backingVoice(G, 'bass');
          made.backing.forEach(function (n) { if (n.t < seconds) voice(st.ctx, bus, t0 + n.t, Math.min(n.d, seconds - n.t), n.m, n.part === 'bass' ? bass : pad); });
          made.drums.forEach(function (n) { if (n.t < seconds) drumHit(st.ctx, bus, t0 + n.t, n.k); });
          if (seconds < made.length) {
            bus.gain.setValueAtTime(1, t0 + seconds);
            bus.gain.linearRampToValueAtTime(0, t0 + seconds + SONG_FADE_S);
          }
          cur.bus = bus;
          entry.played = true;
        } catch (e) {
          entry.why = 'unsupported';
          return false;
        }
      }
      song = cur;
      cur.timer = setTimeout(function () {
        if (song !== cur) return;
        cur.timer = null;
        haltSong(true);
      }, (seconds + (seconds < made.length ? SONG_FADE_S : SONG_TAIL_S)) * 1000);
      return true;
    },
    // 鳴っている曲を止める（onEnd は呼ばない。画面の「もどる」・leave()・同じボタンをもう一度）
    stop: function () {
      haltSong(false);
    },
    // 鳴っている曲（{ genre, tune }）か null
    playing: function () {
      return song ? { genre: song.genre, tune: song.tune } : null;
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
