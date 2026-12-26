'use strict';
// ジャンルの曲（src/ui/sound.js の ui.music）の見張り（持ち主：qa。T-403 の検証・回194で足した）。
//
// ブラウザなしで、sound.js だけを vm に読み（DOM も AudioContext もない世界）、ui.music.compose を呼んで曲の「作り」を確かめる。
// 期待は企画書3節（ジャンルの型）とタスクの完了条件1・12から **この書き方で別に決める**（実装の式を写さない）。
// - キーは config.genres と同じ7つ、曲の数は config.sound.tunes（3）。合わせて 7×3＝21曲
// - compose は決まって同じ（2回呼んでも、読み込み直しても、Math.random を壊した世界でも同じ）。どの2曲も違う
// - 1曲は maxSeconds（16秒）まで、音の高さは range（ui.music.range）の中、音は曲の中で終わる
// - ジャンルの型（企画書3節）が曲に出ている：テンポの並び、90年代の四つ打ち、今年の跳ねるアルペジオ、演歌のヨナ抜き短音階、短調
// - play・stop・playing の約束（音を出さない見本・オフ・止める・自分で終わる）
// 聞こえ方・気持ちよさ・ジャンルらしさそのものは device-check（実機）。ここは「作りが約束どおりか」だけを見る。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { engineFiles, ROOT } = require('../helpers/engine.js');

const SOUND_JS = path.join(ROOT, 'src', 'ui', 'sound.js');

// 企画書3節と完了条件1が決めた数（実装の値を写さない）
const SPEC_GENRES = 7;
const SPEC_TUNES = 3;
const SPEC_MAX_SECONDS = 16;

// opts.random：vm の中の Math.random を差し替える関数（既定は呼ばれたら例外）。opts.audio・opts.timers：play の確かめ用
function loadMusic(opts) {
  const o = opts || {};
  const sandbox = { console: { log() {}, warn() {}, error() {} } };
  sandbox.globalThis = sandbox;
  if (o.timers) {
    sandbox.setTimeout = o.timers.setTimeout;
    sandbox.clearTimeout = o.timers.clearTimeout;
  }
  if (o.audio) {
    sandbox.AudioContext = o.audio;
    sandbox.navigator = { userActivation: { hasBeenActive: true } };
  }
  const context = vm.createContext(sandbox);
  vm.runInContext('Math.random = function () { throw new Error("Math.random が呼ばれた"); };', context);
  if (o.random) sandbox.__random = o.random;
  if (o.random) vm.runInContext('Math.random = function () { return globalThis.__random(); };', context);
  for (const f of engineFiles()) vm.runInContext(fs.readFileSync(f, 'utf8'), context, { filename: path.relative(ROOT, f) });
  sandbox.Dopa.ui = sandbox.Dopa.ui || {};
  vm.runInContext(fs.readFileSync(SOUND_JS, 'utf8'), context, { filename: 'src/ui/sound.js' });
  return { Dopa: sandbox.Dopa, ui: sandbox.Dopa.ui, sandbox };
}

const m = loadMusic();
const GENRES = m.Dopa.config.genres.map((g) => g.key); // config.genres は { key, label } の配列
const TUNES = m.Dopa.config.sound.tunes;
const SONGS = [];
for (const g of GENRES) for (let t = 1; t <= TUNES; t++) SONGS.push({ g, t, song: m.ui.music.compose(g, t) });
const songOf = (g, t) => SONGS.find((s) => s.g === g && s.t === t).song;
const json = (x) => JSON.stringify(x);

// ---- 数と形 ----
test('曲の数：ジャンルは7つ、曲は各3つ、合わせて21曲。ui.music.genres のキーは config.genres と同じ並び', () => {
  assert.equal(GENRES.length, SPEC_GENRES, '企画書3節：ジャンルは7種類');
  assert.equal(TUNES, SPEC_TUNES, '企画書3節：各ジャンル3曲ずつ');
  assert.equal(SONGS.length, 21);
  // vm の中で作った配列と比べるので、JSON にして比べる（realm がちがうと deepEqual は構造が同じでも落ちる）
  assert.equal(json(Object.keys(m.ui.music.genres)), json(GENRES));
  assert.equal(json([...m.ui.music.keys]), json(GENRES));
});

test('ui.music の入口：maxSeconds は16秒まで、range は低い音から高い音へ（歌える・聞ける高さ）', () => {
  assert.ok(m.ui.music.maxSeconds > 0 && m.ui.music.maxSeconds <= SPEC_MAX_SECONDS, `maxSeconds ${m.ui.music.maxSeconds}`);
  const { lo, hi } = m.ui.music.range;
  assert.ok(Number.isInteger(lo) && Number.isInteger(hi) && lo < hi);
  assert.ok(lo >= 36 && hi <= 96, `メロディの高さの範囲 ${lo}〜${hi} が広すぎる（MIDI 36〜96 に収める）`);
});

// ---- 決まって同じ ----
test('compose は決まって同じ：21曲を2回呼んで同じ。読み込み直しても同じ', () => {
  const again = loadMusic();
  for (const { g, t, song } of SONGS) {
    assert.equal(json(m.ui.music.compose(g, t)), json(song), `${g}:${t} を2回呼ぶと違う`);
    assert.equal(json(again.ui.music.compose(g, t)), json(song), `${g}:${t} が読み込み直しで違う`);
  }
});

test('compose は Math.random を使わない：Math.random を呼んだら例外にした世界でも、別の値を返す世界でも、同じ曲を返す', () => {
  // m は Math.random が呼ばれたら例外の世界（loadMusic の既定）で組んである。ここでは別の値を返す世界でも同じになることを見る
  for (const rnd of [() => 0.123, () => 0.987]) {
    const w = loadMusic({ random: rnd });
    for (const { g, t, song } of SONGS) assert.equal(json(w.ui.music.compose(g, t)), json(song), `${g}:${t} が Math.random に左右される`);
  }
});

test('compose は音を出さず、DOM・AudioContext に触らない：作っても ui.sound.log・playing に何も残らない', () => {
  const w = loadMusic();
  for (const g of GENRES) w.ui.music.compose(g, 1);
  assert.equal(w.ui.sound.log.length, 0);
  assert.equal(w.ui.music.playing(), null);
  assert.equal(w.ui.sound.created(), false);
});

test('compose の入力：知らないジャンル・1以上の整数でない番号は例外', () => {
  assert.throws(() => m.ui.music.compose('nope', 1), /ジャンル/);
  assert.throws(() => m.ui.music.compose('enka', 0), /番号/);
  assert.throws(() => m.ui.music.compose('enka', 1.5), /番号/);
  assert.throws(() => m.ui.music.compose('enka', NaN), /番号/);
  assert.throws(() => m.ui.music.compose('enka', -1), /番号/);
});

// ---- どれも違う ----
test('21曲はどの2曲も違う：メロディの音の並びも、全体も。同じジャンルの3曲は、移調しただけの同じメロディでもない', () => {
  const shape = (s) => s.notes.map((n) => [n.t, n.d, n.m]);
  // 移調を除いた形（最初の音からの隔たり）
  const contour = (s) => s.notes.map((n) => [n.t, n.d, n.m - s.notes[0].m]);
  for (let i = 0; i < SONGS.length; i++) {
    for (let j = i + 1; j < SONGS.length; j++) {
      const a = SONGS[i];
      const b = SONGS[j];
      assert.notEqual(json(a.song), json(b.song), `${a.g}:${a.t} と ${b.g}:${b.t} が同じ曲`);
      assert.notEqual(json(shape(a.song)), json(shape(b.song)), `${a.g}:${a.t} と ${b.g}:${b.t} のメロディが同じ`);
      if (a.g === b.g) assert.notEqual(json(contour(a.song)), json(contour(b.song)), `${a.g} の曲${a.t}と曲${b.t}は、移調しただけの同じメロディ`);
    }
  }
});

// ---- 長さ・音域・音の形 ----
test('どの曲も16秒まで（maxSeconds まで）。短すぎない（4秒以上）。length は最後の音の終わりより前でない', () => {
  for (const { g, t, song } of SONGS) {
    assert.ok(song.length <= SPEC_MAX_SECONDS, `${g}:${t} が ${song.length} 秒`);
    assert.ok(song.length <= m.ui.music.maxSeconds, `${g}:${t} が maxSeconds を超えている`);
    assert.ok(song.length >= 4, `${g}:${t} が短すぎる ${song.length} 秒`);
    assert.ok(song.bars >= 1 && song.bpm > 0 && song.step > 0);
    assert.ok(Math.abs(song.length - song.bars * 16 * song.step) < 0.01, `${g}:${t} の length が 小節 × 拍 と合わない`);
  }
});

test('メロディの高さは range の中（整数の MIDI 番号）。伴奏の高さも聞こえる範囲', () => {
  const { lo, hi } = m.ui.music.range;
  for (const { g, t, song } of SONGS) {
    assert.ok(song.notes.length >= 8, `${g}:${t} のメロディの音が少なすぎる`);
    for (const n of song.notes) {
      assert.ok(Number.isInteger(n.m), `${g}:${t} の音の高さが整数でない ${n.m}`);
      assert.ok(n.m >= lo && n.m <= hi, `${g}:${t} の音 ${n.m} が range ${lo}〜${hi} の外`);
    }
    for (const n of song.backing) {
      assert.ok(Number.isInteger(n.m) && n.m > 0 && n.m <= 108, `${g}:${t} の伴奏の音 ${n.m}`);
      assert.ok(n.part === 'pad' || n.part === 'bass', `${g}:${t} の part ${n.part}`);
    }
  }
});

test('音は曲の中で始まって終わる：t は 0 以上、長さは正、最後の音の終わりが曲の長さを超えない。メロディは重ならない。太鼓も曲の中', () => {
  const eps = 0.002;
  for (const { g, t, song } of SONGS) {
    let prevEnd = 0;
    for (const n of song.notes) {
      assert.ok(n.t >= 0 && n.d > 0, `${g}:${t} の音 ${json(n)}`);
      assert.ok(n.t + n.d <= song.length + eps, `${g}:${t} のメロディが曲の外へはみ出す ${json(n)}`);
      assert.ok(n.t + eps >= prevEnd, `${g}:${t} のメロディが前の音と重なる ${json(n)}`);
      prevEnd = n.t + n.d;
    }
    for (const n of song.backing) {
      assert.ok(n.t >= 0 && n.d > 0 && n.t + n.d <= song.length + eps, `${g}:${t} の伴奏が曲の外 ${json(n)}`);
    }
    for (const d of song.drums) {
      assert.ok(d.t >= 0 && d.t < song.length, `${g}:${t} の太鼓が曲の外 ${json(d)}`);
      assert.equal(typeof d.k, 'string');
    }
    assert.ok(song.drums.length > 0 && song.backing.length > 0, `${g}:${t} に伴奏か太鼓がない`);
  }
});

// ---- ジャンルの型（企画書3節の表）----
test('テンポ：演歌がいちばんゆったり、今年がいちばん速い。2000年代はミドルテンポで、2010年代は速い。2020年代はゆるい', () => {
  const bpm = (g) => songOf(g, 1).bpm;
  for (const g of GENRES) {
    assert.equal(new Set([1, 2, 3].map((t) => songOf(g, t).bpm)).size, 1, `${g} の3曲でテンポが違う（ジャンルの型のはず）`);
    if (g !== 'enka') assert.ok(bpm('enka') < bpm(g), `演歌（${bpm('enka')}）が ${g}（${bpm(g)}）よりゆったりでない`);
    if (g !== 'now') assert.ok(bpm('now') > bpm(g), `今年（${bpm('now')}）が ${g}（${bpm(g)}）より速くない`);
  }
  assert.ok(bpm('y00') > bpm('enka') && bpm('y00') < bpm('y10'), 'y00 はミドル（演歌より速く、2010年代より遅い）');
  assert.ok(bpm('y20') < bpm('y10'), '2020年代は2010年代よりゆるい');
});

test('90年代の四つ打ち：キックが毎拍（1小節に4つ、4マスおき）に鳴る', () => {
  for (let t = 1; t <= TUNES; t++) {
    const s = songOf('y90', t);
    const kicks = s.drums.filter((d) => d.k === 'kick').map((d) => d.t);
    assert.equal(kicks.length, s.bars * 4, `y90:${t} のキックの数`);
    const beat = s.step * 4;
    kicks.forEach((k, i) => assert.ok(Math.abs(k - i * beat) < 0.01, `y90:${t} のキック ${i} が拍の上にない（${k}）`));
  }
  // 四つ打ちはほかのジャンルの型ではない（演歌・歌謡曲・2000年代は毎拍のキックでない）
  for (const g of ['enka', 'kayo', 'y00', 'y20']) {
    const s = songOf(g, 1);
    assert.ok(s.drums.filter((d) => d.k === 'kick').length < s.bars * 4, `${g} が四つ打ちになっている`);
  }
});

test('今年の跳ねるアルペジオ：伴奏は和音を同時に鳴らさず、16分で1つずつ刻み、1小節のうちに高さが上がって下がる。ほかのジャンルより細かい', () => {
  // 1小節あたりの、伴奏の「音が始まる時刻」の数（和音を同時に鳴らすパッドは、同じ時刻の音が重なるので少なくなる）
  const startsPerBar = (s) => new Set(s.backing.filter((n) => n.part === 'pad').map((n) => n.t)).size / s.bars;
  for (let t = 1; t <= TUNES; t++) {
    const s = songOf('now', t);
    const bar = s.step * 16;
    const first = s.backing.filter((n) => n.part === 'pad' && n.t < bar - 1e-6).sort((a, b) => a.t - b.t);
    assert.ok(first.length >= 16, `now:${t} の1小節目の伴奏が ${first.length} 音（16分で刻む）`);
    assert.equal(new Set(first.map((n) => n.t)).size, first.length, `now:${t} のアルペジオが和音（同じ時刻に重なる音）になっている`);
    const ms = first.map((n) => n.m);
    assert.ok(new Set(ms).size >= 3, `now:${t} のアルペジオが同じ高さだけ`);
    let up = 0;
    let down = 0;
    for (let i = 1; i < ms.length; i++) { if (ms[i] > ms[i - 1]) up++; if (ms[i] < ms[i - 1]) down++; }
    assert.ok(up >= 2 && down >= 2, `now:${t} のアルペジオが上がって下がっていない（上 ${up}・下 ${down}）`);
    for (const g of GENRES) if (g !== 'now') assert.ok(startsPerBar(s) > startsPerBar(songOf(g, 1)), `今年の伴奏が ${g} より細かくない`);
  }
});

test('2020年代のメジャーセブンス：伴奏に、根から長7度（11半音）の音を含む4和音がある（3曲とも）', () => {
  for (let t = 1; t <= TUNES; t++) {
    const s = songOf('y20', t);
    const byT = new Map();
    for (const n of s.backing.filter((x) => x.part === 'pad')) byT.set(n.t, (byT.get(n.t) || []).concat(n.m));
    const has = [...byT.values()].some((ms) => { const lo = Math.min(...ms); return ms.length >= 4 && ms.some((x) => x - lo === 11); });
    assert.ok(has, `y20:${t} の伴奏にメジャーセブンスの和音がない`);
  }
});

test('演歌のヨナ抜き短音階：メロディの音の大半が、終わりの音（主音）から数えて 0・2・3・7・8 半音の上。4度・7度の音は少ない', () => {
  // 最後の音は主音の1オクターブ上に置く作り（メロディの終わりの落ち着き）。ここでは「最後の音を主音」とみなして音階を数える
  const YONANUKI = new Set([0, 2, 3, 7, 8]);
  for (let t = 1; t <= TUNES; t++) {
    const s = songOf('enka', t);
    const tonic = s.notes[s.notes.length - 1].m;
    const pcs = s.notes.map((n) => (((n.m - tonic) % 12) + 12) % 12);
    const inside = pcs.filter((p) => YONANUKI.has(p)).length / pcs.length;
    assert.ok(inside >= 0.6, `enka:${t} のヨナ抜きの割合 ${inside.toFixed(2)}（0.6 以上）`);
    const fourthSeventh = pcs.filter((p) => p === 5 || p === 10 || p === 11 || p === 6).length / pcs.length;
    assert.ok(fourthSeventh <= 0.3, `enka:${t} の4度・7度の音が多い ${fourthSeventh.toFixed(2)}`);
  }
});

test('短調のジャンル（演歌・歌謡曲・今年）：メロディは短3度（3半音）が長3度（4半音）より多い。長調のジャンル（90年代・2000年代・2010年代）は逆', () => {
  const thirds = (s) => {
    const tonic = s.notes[s.notes.length - 1].m;
    let minor = 0;
    let major = 0;
    for (const n of s.notes) {
      const p = (((n.m - tonic) % 12) + 12) % 12;
      if (p === 3) minor++;
      if (p === 4) major++;
    }
    return { minor, major };
  };
  for (const g of ['enka', 'kayo', 'now']) {
    let minor = 0;
    let major = 0;
    for (let t = 1; t <= TUNES; t++) {
      const r = thirds(songOf(g, t));
      minor += r.minor;
      major += r.major;
    }
    assert.ok(minor > major, `${g} は短調のはずなのに 短3度 ${minor} ≦ 長3度 ${major}`);
  }
  for (const g of ['y00', 'y10']) {
    let minor = 0;
    let major = 0;
    for (let t = 1; t <= TUNES; t++) {
      const r = thirds(songOf(g, t));
      minor += r.minor;
      major += r.major;
    }
    assert.ok(major > minor, `${g} は長調のはずなのに 長3度 ${major} ≦ 短3度 ${minor}`);
  }
});

// ---- play・stop・playing ----
function fakeTimers() {
  const q = [];
  let seq = 0;
  return {
    q,
    setTimeout: (f, ms) => { seq += 1; q.push({ id: seq, f, ms }); return seq; },
    clearTimeout: (id) => { const i = q.findIndex((x) => x.id === id); if (i >= 0) q.splice(i, 1); },
    fire() { const t = q.shift(); if (t) t.f(); return !!t; },
  };
}

test('play（音を出さない場合）：オフは鳴らさず playing は null、ログに why off。見本（still）は鳴らさないが曲の長さのあいだ playing は曲を返し、stop で null（onEnd は呼ばない）、自分で終わると onEnd が呼ばれる', () => {
  const timers = fakeTimers();
  const w = loadMusic({ timers });
  const { ui } = w;
  // AudioContext がない世界：unsupported（鳴らさない・playing は null）
  assert.equal(ui.music.play('enka', 2), false);
  assert.equal(ui.sound.log[0].name, 'music:enka:2');
  assert.equal(ui.sound.log[0].played, false);
  assert.equal(ui.sound.log[0].why, 'unsupported');
  assert.equal(ui.music.playing(), null);

  const w2 = loadMusic({ timers, audio: class { constructor() { throw new Error('作ってはいけない'); } } });
  const u2 = w2.ui;
  u2.still = true; // 見本
  let ended = 0;
  assert.equal(u2.music.play('y10', 1, { onEnd: () => { ended += 1; } }), true);
  assert.equal(u2.sound.log[0].why, 'still');
  assert.equal(u2.sound.log[0].played, false);
  assert.equal(json(u2.music.playing()), json({ genre: 'y10', tune: 1 }));
  assert.equal(u2.sound.created(), false, '見本では AudioContext を作らない');
  u2.music.stop();
  assert.equal(u2.music.playing(), null);
  assert.equal(ended, 0, 'stop は onEnd を呼ばない');
  assert.equal(timers.q.length, 0, 'stop でタイマーが残っていない');
  // 自分で終わる：タイマーを進める
  assert.equal(u2.music.play('y10', 1, { onEnd: () => { ended += 1; } }), true);
  assert.equal(timers.q.length, 1);
  const wait = timers.q[0].ms / 1000;
  const len = u2.music.compose('y10', 1).length;
  assert.ok(wait >= len && wait <= len + 2, `曲の終わりのタイマー ${wait} 秒（曲 ${len} 秒）`);
  timers.fire();
  assert.equal(ended, 1);
  assert.equal(u2.music.playing(), null);
  // 音をオフにする：鳴っていた曲は止まり、onEnd が呼ばれる。オフのあとは鳴らさない
  assert.equal(u2.music.play('now', 3, { onEnd: () => { ended += 1; } }), true);
  u2.sound.set(false);
  assert.equal(u2.music.playing(), null);
  assert.equal(ended, 2);
  assert.equal(u2.music.play('now', 3), false);
  assert.equal(u2.sound.log[0].why, 'off');
  assert.equal(u2.music.playing(), null);
  // 別の曲を鳴らすと切りかわる（同時に2曲は鳴らない）
  u2.sound.set(true);
  u2.music.play('enka', 1);
  u2.music.play('y20', 2);
  assert.equal(json(u2.music.playing()), json({ genre: 'y20', tune: 2 }));
  assert.equal(timers.q.length, 1, 'タイマーはいつも1つ');
  u2.music.stop();
  assert.equal(timers.q.length, 0);
  assert.throws(() => u2.music.play('nope', 1), /ジャンル/);
});

test('play（本物の鳴らし方、作り物の AudioContext）：最初のタップのあとだけ鳴らし、メロディの音の数だけ発振器を作り、opts.seconds で短く切る。stop で音量を下げる', () => {
  const log = { created: 0, osc: 0, gainRamps: 0, resumed: 0 };
  const param = () => { const p = { value: 0 }; for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'cancelScheduledValues']) p[k] = (...a) => { if (k === 'linearRampToValueAtTime') log.gainRamps += 1; void a; return p; }; return p; };
  const node = (kind) => { const n = { kind, connect() {}, disconnect() {}, start() {}, stop() {} }; for (const k of ['frequency', 'gain', 'detune', 'Q']) n[k] = param(); return n; };
  class Ctx {
    constructor() { log.created += 1; this.currentTime = 0; this.sampleRate = 8000; this.state = 'suspended'; this.destination = {}; }
    createGain() { return node('gain'); }
    createOscillator() { log.osc += 1; return node('osc'); }
    createBiquadFilter() { return node('filter'); }
    createDynamicsCompressor() { return node('comp'); }
    createBufferSource() { return node('src'); }
    createBuffer(c, len) { return { getChannelData: () => new Float32Array(len) }; }
    resume() { this.state = 'running'; log.resumed += 1; return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
  }
  const timers = fakeTimers();
  const w = loadMusic({ timers, audio: Ctx });
  const { ui } = w;
  // タップの前（locked）：鳴らさず AudioContext を作らない
  assert.equal(ui.music.play('kayo', 1), true);
  assert.equal(ui.sound.log[0].why, 'locked');
  assert.equal(log.created, 0);
  ui.music.stop();
  // タップのあと（unlock）：鳴らす
  assert.equal(ui.sound.unlock(), true);
  assert.equal(log.created, 1);
  const song = ui.music.compose('kayo', 1);
  log.osc = 0;
  assert.equal(ui.music.play('kayo', 1), true);
  assert.equal(ui.sound.log[0].played, true);
  assert.equal(ui.sound.log[0].why, null);
  assert.ok(log.osc >= song.notes.length + song.backing.length, `発振器 ${log.osc} 個（メロディ ${song.notes.length} ＋ 伴奏 ${song.backing.length} は要る）`);
  const ramps = log.gainRamps;
  ui.music.stop();
  assert.ok(log.gainRamps > ramps, 'stop が音量を下げていない（プツッと切れる）');
  assert.equal(ui.music.playing(), null);
  // opts.seconds：短く切る（鳴らす音の数が減り、終わりのタイマーも短い）
  log.osc = 0;
  ui.music.play('kayo', 1, { seconds: 2 });
  const shortOsc = log.osc;
  assert.ok(shortOsc < song.notes.length + song.backing.length, '2秒だけでは曲の全部の音を作らない');
  assert.ok(timers.q[0].ms / 1000 <= 2.6, `2秒で切るタイマーが ${timers.q[0].ms / 1000} 秒`);
  ui.music.stop();
});

// ---- T-506（回246。H-048 (4)）：作り物の世界（Dopa.ui = {} だけ）が、いまの sound.js の依存に足りているか ----
// 見直した結果：sound.js が読む ui.* は、自分で作る ui.sound・ui.music と、見本・自己テストの起動かの印 ui.still・ui.params（params は `ui.params &&` で守る）だけ。
// fx.js（ui.motion・ui.pace・ui.el など）には依存しない。DOM は globalThis.document（読み込みの時点で持たなくてよい）、時計は globalThis.performance（なければ Date.now）。
// そこで loadMusic の「Dopa.ui = {}」だけで足りている。sound.js が fx.js などに依存し始めたら、読み込みで TypeError になる前に、この見張りが名前を挙げて落ちる
// （fx-base.test.js の loadFx は、fx.js と sound.js を一緒に読むので、その依存は足りる）。
test('sound.js が読む ui.*（コメントを除く）は、この作り物の世界にあるものだけ：sound・music（自分で作る）と still・params（見本・自己テストの印。なくてよい）', () => {
  const src = fs.readFileSync(SOUND_JS, 'utf8').split('\n').map((l) => l.replace(/\/\/.*$/, '')).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
  const used = [...new Set([...src.matchAll(/\bui\.([A-Za-z_$][\w$]*)/g)].map((m) => m[1]))].sort();
  const provided = ['sound', 'music', 'still', 'params'];
  const extra = used.filter((n) => !provided.includes(n));
  assert.deepEqual(extra, [], `sound.js が ${extra.join('・')} に依存している。music.test.js の loadMusic（Dopa.ui = {} だけ）に足すか、依存を見直す`);
  // 実際に、作り物の世界の ui には、sound.js が自分で作ったものだけが付く
  assert.deepEqual(Object.keys(m.ui).sort(), ['music', 'sound'], 'sound.js が ui に足したもの');
});

test('sound.js は、読み込みの時点で document・navigator・AudioContext を持たない世界でも読め（DOM なし）、見本（ui.still）と ?selftest（ui.params）の印がなくても動く', () => {
  const w = loadMusic();
  assert.equal(typeof w.ui.music.compose, 'function');
  assert.equal(w.ui.sound.created(), false);
  w.ui.sound.cue('win');
  assert.equal(w.ui.sound.log[0].played, false);
  assert.ok(['unsupported', 'locked'].includes(w.ui.sound.log[0].why), `AudioContext がない世界の理由 ${w.ui.sound.log[0].why}`);
});

// ======================================================================
// T-615（M7 の検証で足した。企画書15.7・16.5、3節の「型」の表）：歌手の曲のメリハリ
// ここで見るのは「曲の中身の列」と「作り物の AudioContext に予約した音」だけ。聞き分け・盛り上がり・うるささは device-check（耳は合格にしない）。
// ======================================================================
const SINGERS = m.Dopa.config.singer.stars.map((s, i) => ({ id: 'sg' + (i + 1), genre: s.genre, name: s.name, tune: m.Dopa.singers.tuneOf('sg' + (i + 1)) }));
const PERFORM = m.Dopa.config.timing.perform; // 本番の1組の秒数（I5。変えない）
const DROP = m.Dopa.config.timing.gradeSpin; // 出来のリールが止まるまで
const SPEEDS = [1, m.Dopa.config.timing.fastForward];
const TOP = m.Dopa.config.producer.legendGrade;
// 出番の種類（本番の画面が view から渡すもの）
const PLAIN = { grade: 'good' };
const FLAGS = ['tori', 'ootori', 'last', 'hit'];
const withFlag = (grade, ...flags) => Object.assign({ grade }, ...flags.map((f) => ({ [f]: true })));
const optsOf = (x, speed, stage) => ({ id: x.id, seconds: PERFORM / speed, drop: DROP / speed, stage });
const arr = (x, speed, stage) => m.ui.music.arrange(x.genre, x.tune, optsOf(x, speed, stage));
const everything = (s) => s.notes.concat(s.backing, s.drums, s.extras || []);

// 予約した音を書き留める作り物の AudioContext（currentTime は 0 のまま）
function recorder() {
  const log = { events: [], kinds: new Set(), ramps: [] };
  const param = () => {
    const p = { value: 0, ev: [] };
    for (const k of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime']) p[k] = (v, t) => { p.ev.push([k, v, t]); return p; };
    p.cancelScheduledValues = () => p;
    return p;
  };
  const node = (kind) => {
    const n = { kind, out: null, connect(x) { if (!n.out) n.out = x; }, disconnect() {}, frequency: param(), gain: param(), detune: param(), Q: param() };
    return n;
  };
  class Ctx {
    constructor() { this.currentTime = 0; this.sampleRate = 8000; this.state = 'running'; this.destination = node('dest'); }
    createGain() { log.kinds.add('gain'); const g = node('gain'); g.gain.value = 1; return g; }
    createOscillator() {
      log.kinds.add('osc');
      const o = node('osc');
      o.type = 'sine';
      o.wave = null;
      o.setPeriodicWave = (w) => { o.wave = w; };
      o.start = (t) => { o.at = t; log.events.push(o); };
      o.stop = (t) => { o.end = t; };
      return o;
    }
    createPeriodicWave(re, im) { return { re: Array.from(re), im: Array.from(im) }; }
    createBiquadFilter() { log.kinds.add('filter'); return node('filter'); }
    createDynamicsCompressor() { return node('comp'); }
    createBufferSource() { log.kinds.add('noise'); const s = node('noise'); s.start = (t, off, len) => { s.at = t; s.end = t + len; log.events.push(s); }; return s; }
    createBuffer(c, len) { return { getChannelData: () => new Float32Array(len) }; }
    createMediaElementSource() { throw new Error('音のファイルは使わない'); }
    decodeAudioData() { throw new Error('音のファイルは使わない'); }
    resume() { return Promise.resolve(); }
    suspend() { return Promise.resolve(); }
  }
  return { Ctx, log };
}
const rec = recorder();
const recTimers = fakeTimers();
const rw = loadMusic({ audio: rec.Ctx, timers: recTimers });
rw.ui.sound.unlock();

// 1回鳴らして、聞こえる音（LFO を除く）を { at, end, type, freq, vol, bus } の列にする
function record(genre, tune, opts) {
  rec.log.events.length = 0;
  rw.ui.music.stop();
  rec.log.events.length = 0;
  assert.equal(rw.ui.music.play(genre, tune, opts), true);
  assert.equal(rw.ui.sound.log[0].played, true);
  const out = [];
  let bus = null;
  for (const e of rec.log.events) {
    let g = e.out;
    if (g && g.kind === 'filter') g = g.out;
    // 揺れ（vibrato）の発振器は、揺れの深さのつまみから発振器の detune（つまみ。kind がない）につながる。聞こえる音ではないので数えない
    if (!g || g.kind !== 'gain' || !g.out || !g.out.kind) continue;
    bus = g.out;
    const ev = g.gain.ev;
    const vol = Math.max(...ev.map((x) => x[1]));
    const f = e.kind === 'osc' ? (e.frequency.ev.length ? e.frequency.ev[0][1] : e.frequency.value) : 0;
    out.push({ at: e.at, end: e.end, type: e.kind === 'noise' ? 'noise' : e.type, duty: e.wave ? 'pulse' : null, freq: Math.round(f * 100) / 100, vol: Math.round(vol * 1e5) / 1e5 });
  }
  const busEv = bus ? bus.gain.ev.map((x) => [x[0], x[1], Math.round(x[2] * 1000) / 1000]) : [];
  rw.ui.music.stop();
  return { notes: out, bus: busEv };
}
const LEAD_IN = 0.08 + 1e-6; // 鳴らし始めるまでの間の上限として、この秒だけ余裕を見る

test('T-615：歌手の曲の音色は 8bit のまま（矩形波・三角波・ノイズだけ）。試聴と、いちばん派手な本番の1組で、全歌手', () => {
  assert.ok(SINGERS.length === 16, '最初の顔ぶれ16組');
  const types = new Set();
  for (const x of SINGERS) {
    for (const o of [{ id: x.id }, optsOf(x, 1, withFlag(TOP, 'ootori', 'last', 'hit'))]) {
      const r = record(x.genre, x.tune, o);
      assert.ok(r.notes.length > 20);
      r.notes.forEach((n) => types.add(n.type));
    }
  }
  assert.deepEqual([...types].sort(), ['noise', 'square', 'triangle']);
});

test('T-615：ジャンルごとの違い（3節の型）：どの2つのジャンルも、テンポ・サビの太鼓の刻み方・ベースの刻み方が違い、音域か矩形波の山の幅も違う', () => {
  const shape = GENRES.map((g) => {
    const s = songOf(g, 1);
    const inChorus = (n) => n.t >= s.chorusAt - 1e-6;
    const pos = (t) => ((Math.round(t / s.step) % 16) + 16) % 16;
    const drums = [...new Set(s.drums.filter(inChorus).map((d) => d.k + pos(d.t)))].sort().join(' ');
    const bass = [...new Set(s.backing.filter((n) => n.part === 'bass' && inChorus(n)).map((n) => pos(n.t)))].sort((a, b) => a - b).join(' ');
    const ms = s.notes.filter(inChorus).map((n) => n.m);
    const G = m.ui.music.genres[g];
    return { g, bpm: s.bpm, drums, bass, sound: `${Math.min(...ms)}-${Math.max(...ms)} ${G.lead.type}:${G.lead.duty || ''}` };
  });
  for (let i = 0; i < shape.length; i++) {
    for (let j = i + 1; j < shape.length; j++) {
      for (const k of ['bpm', 'drums', 'bass', 'sound']) assert.notEqual(shape[i][k], shape[j][k], `${shape[i].g} と ${shape[j].g} の ${k} が同じ`);
    }
  }
  const duties = new Set(GENRES.map((g) => m.ui.music.genres[g].lead.duty || m.ui.music.genres[g].lead.type));
  assert.ok(duties.size >= 4, `矩形波の山の幅（と三角波）の種類が少ない ${[...duties]}`);
});

test('T-615：1曲に山場がある：21曲と全歌手の曲で、サビは前半よりメロディ・伴奏・太鼓の数と音量の合計が多く、メロディが高い。境目は曲の中ほど', () => {
  const list = SONGS.map((s) => [s.g + ':' + s.t, s.song]).concat(SINGERS.map((x) => [x.id, m.ui.music.compose(x.genre, x.tune, x.id)]));
  for (const [name, s] of list) {
    assert.ok(s.chorusAt >= s.length * 0.3 && s.chorusAt <= s.length * 0.7, `${name} のサビの頭 ${s.chorusAt}／${s.length}`);
    const half = (l, big) => l.filter((n) => (n.t >= s.chorusAt - 1e-6) === big);
    for (const k of ['notes', 'backing', 'drums']) {
      assert.ok(half(s[k], true).length > half(s[k], false).length, `${name} のサビの ${k} が前半より多くない`);
    }
    const sum = (big) => half(everything(s), big).reduce((a, n) => a + n.v, 0);
    assert.ok(sum(true) > sum(false) * 2, `${name} のサビの音量の合計 ${sum(true).toFixed(1)}／前半 ${sum(false).toFixed(1)}`);
    const mean = (big) => { const l = half(s.notes, big); return l.reduce((a, n) => a + n.m, 0) / l.length; };
    assert.ok(mean(true) >= mean(false) + 1, `${name} のサビのメロディが高くない`);
  }
});

test('T-615：本番の1組は、ふつうと早送りの両方で、前半のあとにサビ（旋律と太鼓）が入り、1組の秒数（timing.perform ÷ 速さ）に収まる。サビは出来のリールが止まる時刻より前に始まらない', () => {
  const stages = [{ grade: 'flop' }, PLAIN, { grade: TOP }, withFlag(TOP, 'ootori', 'last', 'hit')];
  for (const x of SINGERS) {
    for (const speed of SPEEDS) {
      for (const stage of stages) {
        const a = arr(x, speed, stage);
        const seconds = PERFORM / speed;
        const name = `${x.id} ×${speed} ${JSON.stringify(stage)}`;
        assert.ok(Math.abs(a.length - seconds) < 1e-3, `${name} の長さ ${a.length}`);
        assert.ok(a.chorusAt > 0 && a.chorusAt < seconds / 2, `${name} のサビの頭 ${a.chorusAt}`);
        assert.ok(a.chorusAt + LEAD_IN >= DROP / speed, `${name} はリールが止まる前にサビに入る（${a.chorusAt}）`);
        const big = (l) => l.filter((n) => n.t >= a.chorusAt - 1e-6);
        const small = (l) => l.filter((n) => n.t < a.chorusAt - 1e-6);
        assert.ok(big(a.notes).length >= 2 && big(a.drums).length >= 2, `${name} のサビに旋律 ${big(a.notes).length}・太鼓 ${big(a.drums).length}`);
        assert.ok(big(a.notes).length > small(a.notes).length, `${name} の旋律がサビで増えない`);
        assert.ok(big(everything(a)).length > small(everything(a)).length, `${name} の音数がサビで増えない`);
        for (const n of everything(a)) assert.ok(n.t >= 0 && n.t + (n.d || 0) <= seconds + 0.002, `${name} の音が秒数の外 ${JSON.stringify(n)}`);
      }
    }
  }
});

test('T-615：サビより前に予約する音（時刻・高さ・音量）は、どの出来・どの出番でも同じ（出来が出る前に、音で先に分からない）', () => {
  const all = [{ grade: 'flop' }, { grade: 'normal' }, PLAIN, { grade: 'great' }, { grade: TOP }];
  for (const f of FLAGS) all.push(withFlag('normal', f), withFlag(TOP, f));
  all.push(withFlag(TOP, 'ootori', 'last', 'hit'), withFlag('flop', 'ootori', 'last', 'hit'));
  for (const x of SINGERS) {
    for (const speed of SPEEDS) {
      const chorusAt = arr(x, speed, PLAIN).chorusAt;
      let want = null;
      for (const stage of all) {
        assert.equal(arr(x, speed, stage).chorusAt, chorusAt, `${x.id} のサビの頭が出番で変わる`);
        const r = record(x.genre, x.tune, optsOf(x, speed, stage));
        const head = json(r.notes.filter((n) => n.at < chorusAt + 0.079).map((n) => [n.at, n.type, n.freq, n.vol, n.end]));
        assert.ok(head.length > 2);
        if (want === null) want = head;
        else assert.equal(head, want, `${x.id} ×${speed} のサビの前が ${JSON.stringify(stage)} で変わる`);
      }
    }
  }
});

test('T-615・16.5：名演・伝説の名演・トリ・大トリ・ラストステージ・当たりは派手（足す音が増え、鳴っている量＝音量×長さが増え、終わりは短くならない）。伝説は名演より、大トリはトリより上。失敗は控えめ', () => {
  // 音の「数」は比べない：終わりを長くするとサビが8分1つ短くなるので、足した音より削れた音が多い曲がある（docs/qa/log.md の T-615）。
  // 企画書15.7の「音を足す・長くする」は、足した音の数・サビから先の音量×長さの合計・終わりの長さで見る
  for (const x of SINGERS) {
    for (const speed of SPEEDS) {
      const of = (stage) => {
        const a = arr(x, speed, stage);
        const big = everything(a).filter((n) => n.t >= a.chorusAt - 1e-6);
        return { added: a.extras.length, amount: big.reduce((s, n) => s + n.v * (n.d || 0.1), 0), hold: a.length - a.endAt };
      };
      const more = (a, b, what) => {
        const p = of(a);
        const q = of(b);
        const name = `${x.id} ×${speed} ${what}`;
        assert.ok(p.added > q.added, `${name}：足す音が ${p.added}（比べる相手 ${q.added}）`);
        assert.ok(p.amount > q.amount, `${name}：鳴っている量 ${p.amount.toFixed(1)}（比べる相手 ${q.amount.toFixed(1)}）`);
        assert.ok(p.hold >= q.hold - 1e-6, `${name}：終わりが短い`);
      };
      more({ grade: 'great' }, PLAIN, '名演');
      more({ grade: TOP }, { grade: 'great' }, '伝説の名演');
      for (const f of FLAGS) more(withFlag('good', f), PLAIN, f);
      more(withFlag('good', 'ootori'), withFlag('good', 'tori'), '大トリとトリ');
      more(withFlag(TOP, 'ootori'), { grade: TOP }, '伝説の大トリ');
      // 失敗：ほかに何もなければふつうの出番と同じ。大トリ・ラストステージ・当たりが重なっても、名演より派手にしない
      assert.equal(json(arr(x, speed, { grade: 'flop' })), json(arr(x, speed, { grade: 'normal' })), `${x.id} の失敗`);
      const flop = of(withFlag('flop', 'ootori', 'last', 'hit'));
      assert.ok(flop.added <= of({ grade: 'great' }).added && flop.amount <= of({ grade: 'great' }).amount + 1e-6, `${x.id} ×${speed} の大トリの失敗が名演より派手`);
      assert.ok(flop.added < of({ grade: TOP }).added && flop.amount < of({ grade: TOP }).amount, `${x.id} ×${speed} の大トリの失敗が伝説の名演と同じくらい派手`);
    }
  }
});

test('T-615：同じ歌手はいつも同じ曲（読み込み直しても）。同じジャンルの別の歌手は、移調と速さを除いても違う旋律', () => {
  const again = loadMusic();
  for (const x of SINGERS) assert.equal(json(again.ui.music.compose(x.genre, x.tune, x.id)), json(m.ui.music.compose(x.genre, x.tune, x.id)), x.id);
  // 曲の番号まで同じ2人（同じジャンルで tune が重なる人がいてもいなくても、id が違えば違う曲）
  for (const g of GENRES) {
    const a = m.ui.music.compose(g, 1, 'sg1');
    const b = m.ui.music.compose(g, 1, 'sg2');
    assert.notEqual(json(a.notes.map((n) => n.m - a.tonic)), json(b.notes.map((n) => n.m - b.tonic)), `${g}：番号が同じで id が違う2人`);
  }
  for (let i = 0; i < SINGERS.length; i++) {
    for (let j = i + 1; j < SINGERS.length; j++) {
      const p = SINGERS[i];
      const q = SINGERS[j];
      if (p.genre !== q.genre) continue;
      const a = m.ui.music.compose(p.genre, p.tune, p.id);
      const b = m.ui.music.compose(q.genre, q.tune, q.id);
      const sa = a.notes.filter((n) => n.t >= a.chorusAt - 1e-6).map((n) => n.m - a.tonic);
      const sb = b.notes.filter((n) => n.t >= b.chorusAt - 1e-6).map((n) => n.m - b.tonic);
      assert.notEqual(json(sa), json(sb), `${p.name} と ${q.name} のサビが同じ`);
    }
  }
});

test('T-615：試聴と本番は同じ曲：本番の1組のサビの旋律は、試聴（同じ歌手）のサビの頭からの並びと同じ高さ', () => {
  for (const x of SINGERS) {
    const full = m.ui.music.compose(x.genre, x.tune, x.id);
    const heard = full.notes.filter((n) => n.t >= full.chorusAt - 1e-6).map((n) => n.m);
    for (const speed of SPEEDS) {
      for (const stage of [PLAIN, withFlag(TOP, 'ootori', 'last', 'hit')]) {
        const a = arr(x, speed, stage);
        const got = a.notes.filter((n) => n.t >= a.chorusAt - 1e-6).map((n) => n.m);
        assert.equal(json(got), json(heard.slice(0, got.length)), `${x.id} ×${speed}`);
      }
    }
  }
});

test('T-615：鳴らす長さは変えない（I5）：本番の1組は timing.perform ÷ 速さ で音量を0にし、そのあとに始まる音はない', () => {
  for (const x of SINGERS) {
    for (const speed of SPEEDS) {
      const seconds = PERFORM / speed;
      const r = record(x.genre, x.tune, optsOf(x, speed, withFlag(TOP, 'ootori', 'last', 'hit')));
      const zero = r.bus.filter((e) => e[0] === 'linearRampToValueAtTime' && e[1] === 0);
      assert.ok(zero.length >= 1, `${x.id}：曲を小さくして止めていない`);
      assert.ok(zero[0][2] <= seconds + 0.08 + 0.15 + 0.005, `${x.id} ×${speed}：${zero[0][2]} 秒まで鳴る`);
      for (const n of r.notes) assert.ok(n.at < seconds + LEAD_IN, `${x.id} ×${speed}：${n.at} 秒に始まる音`);
    }
  }
});
