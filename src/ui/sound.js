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
  var PULSE_PARTIALS = 40; // 細い矩形波を作る倍音の数
  var STOP_FADE_S = 0.02; // 止めるときに音量を下げる時間（プツッと鳴らないように）

  var st = { on: true, ctx: null, master: null, noise: null, pulses: {}, tapped: false, playing: [] };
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
  // 矩形波の山の幅（duty。0.5 なら ふつうの矩形波、0.25・0.125 は細くて鼻にかかった音）の波の形。使えない端末（作り物の世界も）は、ふつうの矩形波のまま
  function pulse(ctx, osc, duty) {
    if (!duty || duty === 0.5 || typeof ctx.createPeriodicWave !== 'function' || typeof osc.setPeriodicWave !== 'function') return;
    if (!st.pulses[duty]) {
      var re = new Float32Array(PULSE_PARTIALS);
      var im = new Float32Array(PULSE_PARTIALS);
      for (var n = 1; n < PULSE_PARTIALS; n++) {
        re[n] = Math.sin(2 * Math.PI * n * duty) / (n * Math.PI);
        im[n] = (1 - Math.cos(2 * Math.PI * n * duty)) / (n * Math.PI);
      }
      st.pulses[duty] = ctx.createPeriodicWave(re, im);
    }
    osc.setPeriodicWave(st.pulses[duty]);
  }
  // 1音（o：type・duty（矩形波の山の幅）・vol・a（立ち上がり）・r（余韻）・cut（低域通過）・slide（下から滑る）・glide（終わりの高さ）・vib（揺れの速さ））
  function voice(ctx, out, t, dur, midi, o) {
    var osc = ctx.createOscillator();
    osc.type = o.type || 'triangle';
    pulse(ctx, osc, o.duty);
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
    if (o.decay) g.gain.exponentialRampToValueAtTime(peak * 0.25, t + Math.min(o.decay, dur * 0.8)); // ピアノのように減っていく音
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
  // 雑音の一打（kind：wood・hat・ohat・clap・snare・crash）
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
    } else if (kind === 'crash') {
      f.type = 'highpass';
      f.frequency.value = 3500;
      len = 0.7;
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

  // ---- ジャンルの曲（T-403。メリハリは T-615。docs/api.md 9節の ui.music。企画書3節「ジャンル」・15.7） ----
  // 曲は音のファイルを持たず、ジャンルの型（音階・テンポ・和音の進行・リズムの型・音色）から決まった手順で組む。
  // メロディは、型（リズムの並びと音域）と自前の乱数で作る（実在の曲の旋律を写さない）。乱数の種はジャンルのキー・曲の番号・歌手の id の
  // 文字から作るので、同じ引数ならいつも同じ曲。
  // T-615：
  // - 音色は8bitのまま：矩形波（duty＝山の幅。0.5・0.25・0.125）・三角波・雑音だけ
  // - 1曲は「静かな前半（Aメロ）→ サビ」の2つ（半分ずつ。chorusAt がサビの頭の秒）。サビは音域を上げ、音数・音量・太鼓・和音の厚みを増やす。
  //   サビのメロディは、1小節の型（引っかかり）をくり返して最後だけ変える
  // - 本番の1組（arrange）：短い時間でもサビが必ず入るように、前半の終わりだけを drop 秒（出来が出るとき）まで弾いてサビに入る。
  //   出来の派手さ（lift）はサビの頭からだけ変える（出来が出る前に、音で先に分からないように）
  // compose・arrange・load は音を出さず、DOM と AudioContext に触らない（node で src/ui/sound.js を読んで確かめられる）。
  var MAX_SONG_S = 16; // 1曲の長さの上限（秒。docs/backlog.md「T-403 の完了条件」1）
  var MELODY_LO = 48; // メロディの高さの下限（MIDI の番号。48＝ド3）
  var MELODY_HI = 88; // メロディの高さの上限（MIDI の番号。88＝ミ6）
  var SONG_TAIL_S = 0.6; // 最後の音の余韻（曲の終わりの知らせはこのぶん遅らせる）
  var SONG_LEAD_S = 0.08; // 鳴らし始めるまでの間（秒）
  var SONG_FADE_S = 0.15; // 曲を止めるとき・opts.seconds で切るときに小さくする時間（秒）
  var VERSE_V = 0.55; // 前半の音量（サビを1としたとき）
  var VERSE_MOVES = [-2, -1, -1, 1, 1, 2]; // 前半のメロディの動き（音階の上の数。小さく動く）
  // 本番の1組（arrange）
  var LEAD_SHARE = 0.28; // 前半に使う割合の下限（seconds のうち）
  var LEAD_GRID = 2; // サビの頭をそろえる単位（16分の数。2＝8分）
  var MIN_CHORUS_STEPS = 8; // サビに入れたい長さ（16分の数）。足りなければテンポを上げる（早送り）
  var MAX_RATE = 1.6; // テンポを上げる上限（倍）
  var FULL_S = 4.2; // 終わりの長さ（ENDS）の元の秒数。これより短い待ちでは縮める
  var LIFTS = { great: 1, legend: 2, tori: 1, ootori: 2, last: 2, hit: 1 }; // 派手さの点（名演・伝説の名演・トリ・大トリ・ラストステージ・出演交渉の当たり）
  var FLOP = 'flop'; // 出来が失敗の組は、大トリでもファンファーレまでは鳴らさない
  var FLOP_MAX = 1;
  var LIFT_MAX = 3; // 重なったときの上限（足した点がこれを超えても、ここまで）
  var LIFT_V = [0.85, 0.95, 1.08, 1.2]; // サビから先の音量の倍率（派手さの段ごと。上限は LOAD_MAX）
  var ENDS = [0.5, 0.65, 0.95, 1.25]; // 終わりの和音をのばす秒数（派手さの段ごと）
  // 歌手ごとのちがい（id から決める）：テンポの倍率と移調（半音）。曲の番号の調（keys）に足す
  var SINGER_TEMPO = [0.94, 0.97, 1, 1.03, 1.06];
  var SINGER_KEYS = [-2, -1, 0, 1, 2];
  // 音量の上限：1曲で同時に鳴る音の大きさの合計がこれを超えたら、曲全体を下げる（× MASTER_GAIN で 1 を超えない＝音割れしない）
  var LOAD_MAX = 2;
  var QUAL = { M: [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], M7: [0, 4, 7, 11], m7: [0, 3, 7, 10] };
  // 太鼓（16分の16マスで1小節）。a：前半、fill：前半の最後の小節に足す、b：サビ
  var DRUMS = {
    enka: { a: { wood: [4, 12] }, fill: { wood: [8, 14] }, b: { kick: [0, 8, 10], snare: [12], wood: [4, 6, 14] } },
    kayo: { a: { hat: [4, 12], kick: [0] }, fill: { snare: [12, 14] }, b: { kick: [0, 6, 8], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] } },
    four: { a: { kick: [0, 4, 8, 12] }, fill: { snare: [8, 10, 12, 13, 14, 15] }, b: { kick: [0, 4, 8, 12], clap: [4, 12], ohat: [2, 6, 10, 14], hat: [0, 4, 8, 12] } },
    rnb: { a: { hat: [4, 12] }, fill: { snare: [12, 15] }, b: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14] } },
    edm: { a: { kick: [0, 8] }, fill: { snare: [0, 4, 8, 10, 12, 13, 14, 15] }, b: { kick: [0, 4, 8, 12], clap: [4, 12], hat: [2, 3, 6, 7, 10, 11, 14, 15], ohat: [2, 10] } },
    lofi: { a: { kick: [0], hat: [6, 14] }, fill: { snare: [12] }, b: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 3, 6, 8, 11, 14] } },
    hyper: { a: { kick: [0], hat: [8] }, fill: { snare: [8, 10, 12, 13, 14, 15] }, b: { kick: [0, 3, 6, 8, 11, 14], clap: [4, 12], hat: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] } },
  };
  // ジャンルの型。キーは config.genres と同じ7つ（名前は config.genres の label を使う。sub は試聴の面に出す型のひとこと）。
  // progs：曲の番号ごとの和音の進行（[根の半音, 和音の種類] を1小節ずつ）。keys：曲の番号ごとの移調（半音）。
  // low・high：メロディの音域（前半・サビ。MIDI の番号）。verse・rhythms：1小節のメロディの長さの並び（前半・サビ。16分の数。足して16）。
  // lead・soft：メロディの音色（サビ・前半で変えるところ）。duty：矩形波の山の幅（type が square のとき）。
  // bass：{ a, b } 1小節のベース（[始まる16分, 根からの半音, 長さ]）。pad：strings（のばす弦）・piano（減っていく和音）・bell（きらきら）・
  // saw（刻む和音）・ep（やわらかい鍵盤）・arp（跳ねる分散和音）。chop：和音を鳴らす16分の位置（前半・サビ）。swing：裏の16分を遅らせる割合
  var GENRES = {
    enka: {
      sub: 'ヨナ抜き短音階・こぶし・ゆったり', bpm: 76, root: 57, scale: [0, 2, 3, 7, 8], bars: 4,
      progs: [[[0, 'm'], [0, 'm'], [5, 'm'], [7, '7']], [[0, 'm'], [5, 'm'], [7, '7'], [0, 'm']], [[0, 'm'], [8, 'M'], [5, 'm'], [7, '7']]],
      keys: [0, -2, 2], low: [52, 65], high: [62, 77],
      lead: { type: 'square', duty: 0.125, cut: 2600, a: 0.05, r: 0.22, vib: 6, vibDepth: 28, vibDelay: 0.15, slide: true, vol: 0.24 }, soft: { cut: 1500 },
      bass: { a: [[0, 0, 14]], b: [[0, 0, 7], [8, 7, 5], [14, 12, 2]] }, bassTone: { type: 'triangle', a: 0.01, r: 0.1, vol: 0.2 },
      drums: 'enka', pad: 'strings', padTone: { type: 'square', duty: 0.25, cut: 1100, a: 0.2, r: 0.3, vol: 0.035 }, chop: { a: [0], b: [0, 8] },
      verse: [[8, 8], [4, 4, 8], [6, 10]], rhythms: [[3, 1, 4, 2, 2, 4], [2, 2, 4, 1, 1, 6], [4, 3, 1, 2, 2, 4], [2, 1, 1, 4, 2, 6]],
    },
    kayo: {
      sub: '短調・ストリングス', bpm: 108, root: 62, scale: [0, 2, 3, 5, 7, 8, 11], bars: 4,
      progs: [[[0, 'm'], [5, 'm'], [7, '7'], [0, 'm']], [[0, 'm'], [8, 'M'], [5, 'm'], [7, '7']], [[0, 'm'], [3, 'M'], [5, 'm'], [7, '7']]],
      keys: [0, -3, 2], low: [57, 69], high: [68, 82],
      lead: { type: 'square', duty: 0.25, cut: 3200, a: 0.015, r: 0.12, vib: 5.5, vibDepth: 14, vibDelay: 0.18, vol: 0.2 }, soft: { cut: 1800 },
      bass: { a: [[0, 0, 7], [8, 7, 7]], b: [[0, 0, 3], [4, 12, 2], [6, 0, 2], [8, 7, 3], [12, 12, 2], [14, 7, 2]] }, bassTone: { type: 'triangle', a: 0.006, r: 0.06, vol: 0.2 },
      drums: 'kayo', pad: 'strings', padTone: { type: 'square', duty: 0.25, cut: 1500, a: 0.08, r: 0.2, vol: 0.036 }, chop: { a: [0], b: [0, 6, 12] },
      verse: [[4, 4, 8], [6, 2, 8], [4, 2, 2, 8]], rhythms: [[2, 2, 2, 2, 4, 4], [3, 1, 2, 2, 4, 4], [2, 2, 3, 1, 4, 4], [3, 3, 2, 2, 2, 4]],
    },
    y90: {
      sub: 'きらきらシンセ・四つ打ち', bpm: 132, root: 60, scale: [0, 2, 4, 7, 9], bars: 8,
      progs: [[[0, 'M'], [7, 'M'], [9, 'm'], [5, 'M']], [[9, 'm'], [5, 'M'], [7, 'M'], [0, 'M']], [[0, 'M'], [9, 'm'], [5, 'M'], [7, 'M']]],
      keys: [0, 2, -1], low: [60, 72], high: [72, 86],
      lead: { type: 'square', duty: 0.5, cut: 3800, a: 0.006, r: 0.08, vol: 0.12 }, soft: { cut: 1800 },
      bass: { a: [[0, 0, 4], [8, 0, 4]], b: [[0, 0, 2], [2, 12, 2], [4, 0, 2], [6, 12, 2], [8, 0, 2], [10, 12, 2], [12, 0, 2], [14, 12, 2]] }, bassTone: { type: 'square', duty: 0.5, cut: 700, a: 0.003, r: 0.04, vol: 0.09 },
      drums: 'four', pad: 'bell', padTone: { type: 'square', duty: 0.125, cut: 7000, a: 0.002, r: 0.25, vol: 0.075, decay: 0.09 }, chop: { a: [0, 8], b: [0, 2, 4, 6, 8, 10, 12, 14] },
      verse: [[4, 4, 8], [8, 4, 4], [6, 2, 8]], rhythms: [[2, 2, 2, 2, 2, 2, 4], [4, 2, 2, 4, 2, 2], [2, 2, 4, 2, 2, 4], [3, 3, 2, 3, 3, 2]],
    },
    y00: {
      sub: 'ピアノ・王道進行・ミドルテンポ', bpm: 96, root: 55, scale: [0, 2, 4, 5, 7, 9, 11], bars: 4,
      progs: [[[5, 'M7'], [7, 'M'], [4, 'm7'], [9, 'm']], [[5, 'M7'], [7, '7'], [4, 'm7'], [9, 'm7']], [[5, 'M7'], [7, 'M'], [9, 'm'], [0, 'M']]],
      keys: [0, 2, -2], low: [55, 68], high: [66, 80],
      lead: { type: 'square', duty: 0.5, cut: 2000, a: 0.012, r: 0.25, vib: 5, vibDepth: 8, vibDelay: 0.3, vol: 0.14 }, soft: { type: 'triangle', cut: 4000, vol: 0.2 },
      bass: { a: [[0, 0, 15]], b: [[0, 0, 5], [6, 0, 2], [8, 7, 4], [12, 12, 4]] }, bassTone: { type: 'triangle', a: 0.01, r: 0.1, vol: 0.2 },
      drums: 'rnb', pad: 'piano', padTone: { type: 'triangle', cut: 3000, a: 0.003, r: 0.3, vol: 0.055, decay: 0.2 }, chop: { a: [0, 8], b: [0, 3, 6, 8, 11, 14] },
      verse: [[4, 4, 8], [2, 2, 4, 8], [6, 2, 8]], rhythms: [[3, 1, 2, 2, 4, 4], [2, 2, 2, 2, 4, 4], [1, 1, 2, 4, 2, 2, 4], [3, 3, 2, 2, 2, 4]],
    },
    y10: {
      sub: '速い16分・ノリのいいシンセ', bpm: 152, root: 65, scale: [0, 2, 4, 5, 7, 9], bars: 8,
      progs: [[[9, 'm'], [5, 'M'], [0, 'M'], [7, 'M']], [[0, 'M'], [7, 'M'], [9, 'm'], [5, 'M']], [[5, 'M'], [7, 'M'], [9, 'm'], [9, 'm']]],
      keys: [0, -2, -4], low: [62, 73], high: [73, 88],
      lead: { type: 'square', duty: 0.25, cut: 5200, a: 0.003, r: 0.05, vol: 0.19 }, soft: { cut: 2200 },
      bass: { a: [[0, 0, 3], [8, 0, 3]], b: [[0, 0, 1], [2, 0, 1], [3, 0, 1], [4, 0, 1], [6, 0, 1], [7, 0, 1], [8, 0, 1], [10, 0, 1], [11, 0, 1], [12, 0, 1], [14, 12, 1], [15, 12, 1]] }, bassTone: { type: 'square', duty: 0.25, cut: 1100, a: 0.003, r: 0.03, vol: 0.13 },
      drums: 'edm', pad: 'saw', padTone: { type: 'square', duty: 0.25, cut: 2600, a: 0.003, r: 0.05, vol: 0.036 }, chop: { a: [0, 6], b: [0, 2, 3, 6, 8, 10, 11, 14] },
      verse: [[4, 4, 4, 4], [2, 2, 4, 8], [4, 2, 2, 8]], rhythms: [[1, 1, 1, 1, 2, 2, 4, 4], [2, 1, 1, 2, 2, 1, 1, 2, 4], [1, 1, 2, 1, 1, 2, 2, 2, 4], [2, 1, 1, 2, 1, 1, 2, 2, 2, 2]],
    },
    y20: {
      sub: 'メジャーセブンス・ゆるいシンコペーション', bpm: 92, root: 63, scale: [0, 2, 4, 7, 9, 11, 14], bars: 4,
      progs: [[[0, 'M7'], [9, 'm7'], [2, 'm7'], [7, '7']], [[5, 'M7'], [4, 'm7'], [2, 'm7'], [0, 'M7']], [[2, 'm7'], [7, '7'], [0, 'M7'], [9, 'm7']]],
      keys: [0, -3, 2], low: [56, 68], high: [65, 80], swing: 0.34,
      lead: { type: 'triangle', cut: 5000, a: 0.012, r: 0.18, vib: 4.5, vibDepth: 8, vibDelay: 0.25, vol: 0.26 }, soft: { cut: 1800 },
      bass: { a: [[0, 0, 6], [10, 7, 4]], b: [[0, 0, 3], [3, 12, 2], [7, 0, 3], [10, 7, 3], [14, 12, 2]] }, bassTone: { type: 'triangle', a: 0.008, r: 0.06, vol: 0.2 },
      drums: 'lofi', pad: 'ep', padTone: { type: 'square', duty: 0.5, cut: 1000, a: 0.012, r: 0.25, vol: 0.036, decay: 0.3 }, chop: { a: [0, 10], b: [0, 3, 7, 10, 13] },
      verse: [[6, 10], [3, 5, 8], [6, 4, 6]], rhythms: [[3, 3, 2, 4, 4], [1, 2, 3, 3, 3, 4], [3, 3, 3, 3, 4], [3, 1, 3, 3, 2, 4]],
    },
    now: {
      sub: '速いテンポ・跳ねるアルペジオ', bpm: 172, root: 59, scale: [0, 2, 3, 5, 7, 8, 10], bars: 8,
      progs: [[[0, 'm'], [8, 'M'], [3, 'M'], [10, 'M']], [[8, 'M'], [10, 'M'], [0, 'm'], [0, 'm']], [[0, 'm'], [10, 'M'], [8, 'M'], [7, 'M']]],
      keys: [0, 2, -2], low: [64, 76], high: [75, 88],
      lead: { type: 'square', duty: 0.125, cut: 8000, a: 0.002, r: 0.04, chirp: true, vol: 0.24 }, soft: { cut: 3000, chirp: false },
      bass: { a: [[0, 0, 8]], b: [[0, 0, 2], [3, 0, 2], [6, 12, 2], [8, 0, 2], [11, 0, 2], [14, 12, 2]] }, bassTone: { type: 'square', duty: 0.125, cut: 1400, a: 0.002, r: 0.03, vol: 0.18 },
      drums: 'hyper', pad: 'arp', padTone: { type: 'square', duty: 0.25, cut: 3600, a: 0.002, r: 0.03, vol: 0.05 }, chop: { a: [], b: [0, 3, 6, 8, 11, 14] },
      verse: [[4, 4, 8], [8, 8], [6, 2, 8]], rhythms: [[1, 1, 1, 1, 1, 1, 2, 2, 2, 4], [2, 1, 1, 2, 2, 1, 1, 2, 4], [1, 1, 2, 1, 1, 2, 1, 1, 2, 4], [3, 3, 3, 3, 1, 1, 2]],
    },
  };
  var GENRE_KEYS = Object.keys(GENRES);
  // 本番の派手さで足す音色（part ごと）。harm：3度下のハモリ、oct：メロディの1オクターブ下、spark：高い16分の分散和音、
  // chord・top：終わりの和音とその上の音、fan：終わりの前のファンファーレ
  var EXTRA_TONES = {
    harm: { type: 'square', duty: 0.25, cut: 3000, a: 0.008, r: 0.08, vol: 0.12 },
    oct: { type: 'square', duty: 0.5, cut: 2400, a: 0.006, r: 0.08, vol: 0.08 },
    spark: { type: 'square', duty: 0.125, cut: 9000, a: 0.002, r: 0.05, vol: 0.08 },
    chord: { type: 'square', duty: 0.25, cut: 3200, a: 0.004, r: 0.1, vol: 0.06 },
    top: { type: 'square', duty: 0.25, cut: 4500, a: 0.004, r: 0.1, vib: 6, vibDepth: 16, vibDelay: 0.15, vol: 0.14 },
    fan: { type: 'square', duty: 0.25, cut: 4500, a: 0.003, r: 0.03, vol: 0.15 },
  };
  var DRUM_VOL = { kick: 0.5, snare: 0.28, clap: 0.28, wood: 0.35, hat: 0.07, ohat: 0.1, crash: 0.2 };
  var DRUM_LEN = { kick: 0.25, snare: 0.16, clap: 0.12, wood: 0.06, hat: 0.05, ohat: 0.18, crash: 0.7 }; // 打った音が消えるまで（秒。hit と drumHit）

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
  function round(x) {
    return Math.round(x * 10000) / 10000;
  }
  function mod12(x) {
    return ((x % 12) + 12) % 12;
  }
  // list（小さい順）の中で m にいちばん近い位置。ok(m) が false の音は飛ばす（1つもなければ、いちばん近い音）
  function nearest(list, m, ok) {
    var best = -1;
    for (var pass = 0; pass < 2 && best < 0; pass++) {
      for (var i = 0; i < list.length; i++) {
        if (pass === 0 && ok && !ok(list[i])) continue;
        if (best < 0 || Math.abs(list[i] - m) < Math.abs(list[best] - m)) best = i;
      }
    }
    return best;
  }

  // 曲を組む（音を出さない）。id（歌手の id。なくてよい）を渡すと、その歌手の曲（旋律・調・テンポが変わる）。
  // 戻り：{ genre, tune, bpm, step, bars, length, chorusAt（サビの頭の秒）, tonic（主音）, notes: [{ t, d, m, v }]（メロディ）,
  // backing: [{ t, d, m, v, part }]（part：pad・bass）, drums: [{ t, k, v }] }。t・d は秒、m は MIDI の音の高さ、v は音量の倍率（サビ＝1）
  function compose(genre, tune, id) {
    var G = GENRES[genre];
    if (!G) throw new Error('ui.music.compose: 知らないジャンルです: ' + genre);
    if (!(tune >= 1) || Math.floor(tune) !== tune) throw new Error('ui.music.compose: 曲の番号は1からの整数です: ' + tune);
    var own = id !== undefined && id !== null && id !== '';
    var r = makeRng(seedOf('dopauta:' + genre + ':' + tune + (own ? ':' + id : '')));
    function pick(list) { return list[Math.floor(r() * list.length)]; }
    var shift = own ? pick(SINGER_KEYS) : 0;
    var bpm = own ? Math.round(G.bpm * pick(SINGER_TEMPO)) : G.bpm;
    var step = 60 / bpm / 4; // 16分の長さ（秒）
    var bars = G.bars;
    while (bars > 2 && bars * 16 * step > MAX_SONG_S) bars -= 2;
    var half = bars / 2; // サビの頭の小節
    var root = G.root + pickOf(G.keys, tune) + shift;
    var prog = pickOf(G.progs, tune);
    var length = bars * 16 * step;
    function at(bar, pos) { return round((bar * 16 + pos + (G.swing && pos % 2 === 1 ? G.swing : 0)) * step); }
    function pool(range) {
      var list = [];
      for (var m = Math.max(MELODY_LO, range[0]); m <= Math.min(MELODY_HI, range[1]); m++) if (G.scale.some(function (x) { return mod12(m - root - x) === 0; })) list.push(m);
      return list;
    }
    var low = pool(G.low);
    var high = pool(G.high);
    var notes = [];
    var backing = [];
    var drums = [];
    // サビの型（引っかかり）：1小節のリズムと、音階の上の動き。1か所だけ大きく跳ねる
    var hook = pick(G.rhythms);
    var answer = pick(G.rhythms.filter(function (x) { return x !== hook; }));
    var moves = hook.map(function () { return Math.floor(r() * 5) - 2; });
    moves[1 + Math.floor(r() * (moves.length - 1))] = r() < 0.75 ? 3 : -3;
    var from = Math.floor(high.length * (0.4 + r() * 0.25)); // サビの最初の音（音域の中ほどから上）
    var idx = Math.floor(low.length * (0.3 + r() * 0.4)); // 前半の最初の音
    for (var bar = 0; bar < bars; bar++) {
      var big = bar >= half;
      var v = big ? 1 : VERSE_V;
      var ch = prog[bar % prog.length];
      var quality = QUAL[ch[1]];
      var inChord = function (m) { return quality.some(function (x) { return mod12(m - root - ch[0] - x) === 0; }); };
      // メロディ：前半は長い音で少しずつ動く。サビは型をくり返し（2小節ごとの2つ目と最後の小節は変える）
      var list = big ? high : low;
      var end = bar === bars - 1;
      var same = big && !end && (bar - half) % 4 !== 2;
      var rhythm = big ? (same ? hook : answer) : pick(G.verse);
      if (big && same) idx = from;
      var pos = 0;
      for (var i = 0; i < rhythm.length; i++) {
        var len = rhythm[i];
        var last = end && i === rhythm.length - 1;
        var mv = big ? (same ? (i ? moves[i] : 0) : Math.floor(r() * 5) - 2) : pick(VERSE_MOVES);
        idx += mv;
        if (idx < 0) idx = -idx;
        if (idx > list.length - 1) idx = 2 * (list.length - 1) - idx;
        if (last) idx = nearest(list, list[idx], function (m) { return mod12(m - root) === 0; });
        else if (pos % 8 === 0) idx = nearest(list, list[idx], inChord); // 強拍は和音の音に寄せる（音階の中で）
        notes.push({ t: at(bar, pos), d: round(len * step * 0.94), m: list[idx], v: v });
        pos += len;
      }
      // 伴奏（和音）
      var base = root - 12 + ch[0];
      while (base > 60) base -= 12;
      while (base < 45) base += 12;
      var tones = quality.map(function (x) { return base + x; });
      var chop = big ? G.chop.b : G.chop.a;
      chop.forEach(function (s, j) {
        var gap = (j + 1 < chop.length ? chop[j + 1] : 16) - s;
        var t = at(bar, s);
        if (G.pad === 'bell') { // きらきら：高い分散和音を1つずつ。サビは2つずつ
          backing.push({ t: t, d: round(step * 1.6), m: tones[j % tones.length] + 24, v: v, part: 'pad' });
          if (big) backing.push({ t: t, d: round(step * 1.6), m: tones[(j + 1) % tones.length] + (j % 2 ? 24 : 12), v: v, part: 'pad' });
          return;
        }
        var d = round(step * (G.pad === 'strings' ? gap * 0.95 : Math.min(gap * 0.8, 2.4)));
        tones.forEach(function (m) { backing.push({ t: t, d: d, m: m, v: v, part: 'pad' }); });
        if (big) backing.push({ t: t, d: d, m: base + 12, v: v, part: 'pad' }); // サビは根の1オクターブ上を足して厚く
      });
      if (G.pad === 'arp') {
        // 跳ねる分散和音：上がって下がる（根・3度・5度・オクターブ・5度・3度…）を16分で。サビは1オクターブ上
        var up = tones.slice(0, 3).map(function (m) { return m + 12; }).concat([base + 24]);
        var arp = up.concat(up.slice(1, up.length - 1).reverse());
        for (var k = 0; k < 16; k++) backing.push({ t: at(bar, k), d: round(step * (k % 2 ? 0.6 : 0.95)), m: arp[k % arp.length] + (big ? 12 : 0), v: v, part: 'pad' });
      }
      // ベース
      var bm = root - 24 + ch[0];
      while (bm > 47) bm -= 12;
      (big ? G.bass.b : G.bass.a).forEach(function (x) { backing.push({ t: at(bar, x[0]), d: round(x[2] * step * 0.9), m: bm + x[1], v: v, part: 'bass' }); });
      // 太鼓：前半の最後の小節はサビへの煽り（fill）を足す。サビの頭はシンバル
      var D = DRUMS[G.drums];
      var put = function (set, vol) { Object.keys(set).forEach(function (kind) { set[kind].forEach(function (s) { drums.push({ t: at(bar, s), k: kind, v: vol }); }); }); };
      put(big ? D.b : D.a, v);
      if (bar === half - 1) put(D.fill, v);
      if (bar === half) drums.push({ t: at(bar, 0), k: 'crash', v: 0.6 });
    }
    // ずらした（swing）ぶん、次の音・曲の終わりに重ならないように切る
    notes.forEach(function (n, i) {
      var limit = i + 1 < notes.length ? notes[i + 1].t : length;
      if (n.t + n.d > limit) n.d = round(limit - n.t);
    });
    backing.forEach(function (n) { if (n.t + n.d > length) n.d = round(length - n.t); });
    return { genre: genre, tune: tune, bpm: bpm, step: round(step), bars: bars, length: round(length), chorusAt: round(half * 16 * step), tonic: root, notes: notes, backing: backing, drums: drums };
  }

  // 派手さの段（0〜LIFT_MAX）。stage は本番の画面が view から渡す { grade（出来のキー）, tori・ootori・last（ラストステージ）・hit（出演交渉の当たり）}
  function liftOf(stage) {
    if (!stage) return 0;
    var n = LIFTS[stage.grade] || 0;
    ['tori', 'ootori', 'last', 'hit'].forEach(function (k) { if (stage[k]) n += LIFTS[k]; });
    return Math.min(stage.grade === FLOP ? FLOP_MAX : LIFT_MAX, n);
  }

  // 本番の1組の形に組みかえる（音を出さない）。opts：seconds（鳴らす秒数）・id（歌手）・drop（この秒より前にサビへ入らない。出来が出る時刻）・
  // stage（liftOf）。戻りは compose と同じ形で、length ＝ seconds、chorusAt ＝ 鳴らし始めてからサビまでの秒、
  // lift（派手さの段）・rate（テンポの倍率）・endAt（終わりの和音の秒）・extras: [{ t, d, m, v, part }]（EXTRA_TONES）が付く
  function arrange(genre, tune, opts) {
    var o = opts || {};
    var song = compose(genre, tune, o.id);
    var G = GENRES[genre];
    var seconds = o.seconds > 0 ? o.seconds : FULL_S;
    var lift = liftOf(o.stage);
    var wait = Math.max((o.drop || 0) - SONG_LEAD_S, seconds * LEAD_SHARE);
    // 短い待ち（早送り）ではテンポを上げて、サビに MIN_CHORUS_STEPS は入れる
    var rate = Math.max(1, Math.min(MAX_RATE, (MIN_CHORUS_STEPS * song.step) / Math.max(0.1, seconds - wait)));
    var step = song.step / rate;
    var chorusAt = Math.ceil(wait / step / LEAD_GRID - 1e-6) * LEAD_GRID * step;
    var endLen = ENDS[lift] * Math.min(1, Math.pow(seconds / FULL_S, 2));
    // 終わりの和音は8分の頭（サビの中に2つ以上の8分を残す）
    var endSteps = Math.max(LEAD_GRID * 2, Math.floor((seconds - endLen - chorusAt) / step / LEAD_GRID) * LEAD_GRID);
    var endAt = Math.min(seconds - step, chorusAt + endSteps * step);
    var fan = lift >= 2 && endSteps >= 12; // 短い待ち（早送り）ではファンファーレを入れない（サビのメロディを残す）
    var fanAt = fan ? endAt - 3 * step : endAt; // ファンファーレの3つの音のあいだ、メロディは休む
    function move(list, limit) {
      var out = [];
      list.forEach(function (n) {
        var t = (n.t - song.chorusAt) / rate + chorusAt;
        // 前半は、鳴らし始めにかかる長い音も頭から弾く（始まりが空かないように）
        if (n.d && t < 0 && t + n.d / rate > step) { n = { t: n.t, d: n.d + t * rate, m: n.m, v: n.v, part: n.part }; t = 0; }
        if (t < -1e-6 || t >= limit - 1e-6) return;
        var c = { t: round(Math.max(0, t)), v: n.v };
        if (n.d) { c.d = round(Math.min(n.d / rate, limit - t)); c.m = n.m; if (n.part) c.part = n.part; } else c.k = n.k;
        out.push(c);
      });
      return out;
    }
    var notes = move(song.notes, fanAt);
    var backing = move(song.backing, endAt);
    var drums = move(song.drums, endAt);
    var extras = [];
    var hold = round(seconds - endAt);
    var first = QUAL[G.progs[0].filter(function (x) { return x[0] === 0; }).concat([[0, 'M']])[0][1]]; // 主和音（ジャンルの長調・短調）
    var home = song.tonic;
    while (home > 66) home -= 12;
    while (home < 55) home += 12;
    // 終わり：主和音をのばす（どの段でも）。段が上がるほど長く（ENDS）、音を足す
    first.forEach(function (x) { extras.push({ t: round(endAt), d: hold, m: home + x, v: 1, part: 'chord' }); });
    backing.push({ t: round(endAt), d: hold, m: home - 24, v: 1, part: 'bass' });
    extras.push({ t: round(endAt), d: hold, m: home + (lift >= 2 ? 24 : 12), v: 1, part: 'top' });
    drums.push({ t: round(endAt), k: 'kick', v: 1 });
    drums.push({ t: round(endAt), k: 'crash', v: lift ? 1 : 0.6 });
    var scale = [];
    for (var m = MELODY_LO - 12; m <= MELODY_HI; m++) if (G.scale.some(function (x) { return mod12(m - song.tonic - x) === 0; })) scale.push(m);
    var chorus = notes.filter(function (n) { return n.t >= chorusAt - 1e-3; });
    if (lift >= 1) chorus.forEach(function (n) { extras.push({ t: n.t, d: n.d, m: scale[Math.max(0, scale.indexOf(n.m) - 2)], v: 1, part: 'harm' }); });
    if (lift >= 2) {
      var j = 0;
      for (var s = 0; chorusAt + s * step < fanAt - 1e-6; s += lift > 2 ? 1 : 2) extras.push({ t: round(chorusAt + s * step), d: round(step * 0.8), m: home + 24 + first[j++ % 3], v: 1, part: 'spark' });
      // ファンファーレ：主和音を下から3つ（タタタ）→ 終わりの和音（ターン）
      for (var f = 0; fan && f < 3; f++) extras.push({ t: round(fanAt + f * step), d: round(step * 0.8), m: home + 12 + first[f], v: 1, part: 'fan' });
      first.forEach(function (x) { extras.push({ t: round(endAt), d: hold, m: home + 12 + x, v: 0.8, part: 'chord' }); });
    }
    if (lift >= 3) chorus.forEach(function (n) { extras.push({ t: n.t, d: n.d, m: n.m - 12, v: 1, part: 'oct' }); });
    // 終わりをのばしているあいだ：駆け上がるきらきら（3段目は太鼓の連打も）
    for (var e = lift > 2 ? 1 : 2; lift >= 2 && e * step < hold - step; e += lift > 2 ? 1 : 2) {
      extras.push({ t: round(endAt + e * step), d: round(step * 0.8), m: home + 24 + first[e % 3] + (e % 6 > 2 ? 12 : 0), v: 0.8, part: 'spark' });
      if (lift > 2 && e % 2 === 0) drums.push({ t: round(endAt + e * step), k: 'snare', v: 0.5 });
    }
    [notes, backing, drums, extras].forEach(function (list) { list.forEach(function (n) { if (n.t >= round(chorusAt)) n.v = round(n.v * LIFT_V[lift]); }); });
    return { genre: genre, tune: tune, bpm: song.bpm, step: round(step), bars: song.bars, length: round(seconds), chorusAt: round(chorusAt), endAt: round(endAt), tonic: song.tonic, lift: lift, rate: round(rate), notes: notes, backing: backing, drums: drums, extras: extras };
  }

  // メロディの音色（v が1より小さい＝前半はやわらかく）
  function leadTone(G, soft) {
    var tone = {};
    [G.lead, soft ? G.soft : {}].forEach(function (o) { Object.keys(o).forEach(function (k) { tone[k] = o[k]; }); });
    return tone;
  }
  // 1曲を、鳴らす音の並び { t, d, m, tone, vol }（m のないものは太鼓で k）にする
  function voicesOf(song) {
    var G = GENRES[song.genre];
    var tones = { lead: leadTone(G, false), soft: leadTone(G, true), pad: G.padTone, bass: G.bassTone };
    var out = [];
    function add(n, tone) { out.push({ t: n.t, d: n.d, m: n.m, tone: tone, vol: tone.vol * n.v }); }
    song.notes.forEach(function (n) { add(n, n.t < song.chorusAt ? tones.soft : tones.lead); });
    song.backing.forEach(function (n) { add(n, tones[n.part]); });
    (song.extras || []).forEach(function (n) { add(n, EXTRA_TONES[n.part]); });
    song.drums.forEach(function (n) { out.push({ t: n.t, k: n.k, vol: DRUM_VOL[n.k] * n.v }); });
    return out;
  }
  // t 秒での1音の大きさ（voice・drumHit・hit の音量の動きと同じ式）
  function levelAt(x, t) {
    var at = t - x.t;
    if (at < 0) return 0;
    if (x.k) return at < DRUM_LEN[x.k] ? x.vol * Math.pow(0.002, at / DRUM_LEN[x.k]) : 0;
    var a = x.tone.a || 0.01;
    var rel = x.tone.r || 0.08;
    if (at > x.d + rel) return 0;
    if (at < a) return (x.vol * at) / a;
    var body = x.tone.decay ? x.vol * Math.pow(0.25, Math.min(1, (at - a) / Math.max(0.001, Math.min(x.tone.decay, x.d * 0.8) - a))) : x.vol;
    var hold = Math.max(a, x.d - 0.02);
    return at <= hold ? body : body * Math.pow(0.0001, (at - hold) / (x.d + rel - hold));
  }
  // 同時に鳴る音の数の最大（voices。余韻も数える）・大きさの合計の最大（sum。どの音の波も山が重なったと見た上限）・
  // サビから先に掛ける音量（gain）。山は音が立ち上がりきった時刻にあるので、その時刻だけを見る
  function load(song) {
    var list = voicesOf(song);
    var voices = 0;
    var sum = 0;
    list.forEach(function (x) {
      var t = x.t + (x.k ? 0 : x.tone.a || 0.01);
      var n = 0;
      var s = 0;
      list.forEach(function (y) {
        var v = levelAt(y, t);
        if (v > 0) n += 1;
        s += v;
      });
      voices = Math.max(voices, n);
      sum = Math.max(sum, s);
    });
    return { voices: voices, sum: round(sum), gain: round(Math.min(1, LOAD_MAX / sum)) };
  }

  // 太鼓の一打（kick は発振器、ほかは雑音）
  function drumHit(ctx, out, t, kind, vol) {
    if (kind !== 'kick') return hit(ctx, out, t, kind, vol);
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
    o.connect(g);
    g.connect(out);
    o.start(t);
    o.stop(t + 0.3);
    return t + 0.25;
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
    arrange: arrange,
    load: load,
    // 曲を鳴らす。opts.id：歌手の id（その歌手の曲。同じ歌手はいつも同じ曲）。opts.stage：本番の1組の形で鳴らす（arrange。opts.seconds・
    // opts.drop と一緒に渡す。前半の終わり → サビ → 終わりの和音が、その秒数に収まる）。opts.seconds：頭からその秒数だけ鳴らして小さくして止める（本番の1組の待ち）。opts.onEnd：曲が自分で終わったとき
    // （と、音をオフにした・画面を裏に回したとき）に呼ぶ。求めた曲は ui.sound.log に music:<genre>:<tune> で残す。
    // 音がオフ（off）・Web Audio がない（unsupported）ときは鳴らさず、playing() は null のまま。見本（still）・タップの前（locked）は
    // 音を出さないが、playing() は曲の長さのあいだ { genre, tune } を返す（画面の「再生中」の印と qa の式のため）。
    // 戻り：playing() に入ったら true
    play: function (genre, tune, opts) {
      var o = opts || {};
      var made = o.stage ? arrange(genre, tune, o) : compose(genre, tune, o.id);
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
      var cut = !!o.stage || seconds < made.length; // 曲の終わりの余韻を待たずに、小さくして止めるか
      var cur = { genre: genre, tune: tune, bus: null, timer: null, onEnd: o.onEnd || null };
      if (!entry.why) {
        try {
          var t0 = st.ctx.currentTime + SONG_LEAD_S;
          var gain = load(made).gain; // 音量の上限。前半は変えない（出来が出る前に、音の大きさで先に分からないように）
          var bus = st.ctx.createGain();
          bus.gain.value = 1;
          bus.connect(st.master);
          voicesOf(made).forEach(function (n) {
            if (n.t >= seconds) return;
            var vol = n.t < made.chorusAt ? n.vol : n.vol * gain;
            if (n.k) return drumHit(st.ctx, bus, t0 + n.t, n.k, vol);
            var tone = {};
            Object.keys(n.tone).forEach(function (k) { tone[k] = n.tone[k]; });
            tone.vol = vol;
            voice(st.ctx, bus, t0 + n.t, Math.min(n.d, seconds - n.t), n.m, tone);
          });
          if (cut) {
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
      }, (seconds + (cut ? SONG_FADE_S : SONG_TAIL_S)) * 1000);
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
