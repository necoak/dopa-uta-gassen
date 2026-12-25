'use strict';
// 演出の土台（src/ui/fx.js の ui.motion・ui.reel・ui.vibe、src/ui/sound.js の ui.sound）の見張り（持ち主：qa。T-402 の検証・回190で足した）。
//
// ブラウザなしで、土台を vm に読み、作り物の DOM・時計・AudioContext・navigator で確かめる。期待は **この書き方で別に決める**（実装の式を写さない）。
// - ui.motion.ms：config.timing[key] × 1000 × （effectKeys のキーで動きを減らす設定なら reducedMotion）÷ （早送りなら fastForward）。知らないキーは例外
// - ui.pace.fastForward は config.timing.fastForward（画面だけの定数 FAST_FORWARD をやめた。D-056 (7)）
// - 音：AudioContext は、最初のタップ（userActivation が活きたとき）のあとにだけ作る。見本（ui.still）・?selftest・設定オフ・タップの前は作らない・鳴らさない。
//   求めたことは ui.sound.log に残る（played・why）。効果音は案の10個で、どれも 1.5 秒以内。同じ名前を重ねない
// - 振動：オフ・未対応・見本・タップの前は振動しない。振動の形は4つ、1回 400ms 以内
// - リール：回るのは ui.motion.ms(key)、2本目は reelStagger 遅れて止まる。「止める」は残りをまとめて止め、skipped が true。cancel は done を呼ばない
// - 外部の資源がない：src/ui に audio の要素・data の音・new Audio・Math.random（本番のシードの1か所を除く）・http(s) の URL がない
// ブラウザで確かめるのは docs/qa/fx-check.tpl.js（本物の AudioContext・本物のタイマー・本物のボタン）。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { engineFiles, ROOT } = require('../helpers/engine.js');

const UI_DIR = path.join(ROOT, 'src', 'ui');
const UI_ORDER = JSON.parse(fs.readFileSync(path.join(UI_DIR, 'order.json'), 'utf8'));

// ---- 作り物 ----
class FakeNode {
  constructor(tag) {
    this.tag = tag;
    this.attrs = {};
    this.children = [];
    this.textContent = '';
    this.className = '';
    this._cls = new Set();
    const cls = this._cls;
    this.classList = { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) };
  }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  removeAttribute(k) { delete this.attrs[k]; }
  appendChild(c) { this.children.push(c); return c; }
  addEventListener() {}
}

function makeParam() {
  const p = { value: 0 };
  for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'cancelScheduledValues']) p[m] = () => p;
  return p;
}
function makeNode(log, kind) {
  const n = { kind, connect() {}, disconnect() {} };
  for (const k of ['frequency', 'gain', 'detune', 'Q']) n[k] = makeParam();
  n.start = (t, off, dur) => { log.starts.push({ kind, t }); if (dur !== undefined) log.stops.push(t + dur); }; // 雑音の一打は start の長さで終わる
  n.stop = (t) => { log.stops.push(t); };
  return n;
}
// 作り物の AudioContext（作った数・鳴らした発振器の止める時刻を数える）
function makeAudioClass(log) {
  return class FakeAudioContext {
    constructor() {
      log.created += 1;
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.state = 'suspended';
      this.destination = {};
    }
    createGain() { return makeNode(log, 'gain'); }
    createOscillator() { return makeNode(log, 'osc'); }
    createBiquadFilter() { return makeNode(log, 'filter'); }
    createDynamicsCompressor() { return makeNode(log, 'comp'); }
    createBufferSource() { return makeNode(log, 'src'); }
    createBuffer(ch, len) { return { getChannelData: () => new Float32Array(len) }; }
    resume() { this.state = 'running'; log.resumed += 1; return Promise.resolve(); }
    suspend() { this.state = 'suspended'; log.suspended += 1; return Promise.resolve(); }
  };
}

// 手で進める時計とタイマー
function makeClock() {
  const c = { t: 0, q: [], seq: 0 };
  c.performance = { now: () => c.t };
  c.setTimeout = (f, ms) => { c.seq += 1; c.q.push({ id: c.seq, at: c.t + (ms || 0), f }); return c.seq; };
  c.clearTimeout = (id) => { c.q = c.q.filter((x) => x.id !== id); };
  c.advance = (ms) => {
    const end = c.t + ms;
    for (;;) {
      c.q.sort((a, b) => a.at - b.at || a.id - b.id);
      const nx = c.q[0];
      if (!nx || nx.at > end) break;
      c.q.shift();
      c.t = nx.at;
      nx.f();
    }
    c.t = end;
  };
  return c;
}

// opts：reduced（動きを減らす設定）、audio（AudioContext を持つか）、active（userActivation.hasBeenActive）、vibrate（navigator.vibrate を持つか）
function loadFx(opts) {
  const o = Object.assign({ reduced: false, audio: true, active: false, vibrate: true, userActivation: true }, opts || {});
  const clock = makeClock();
  const log = { created: 0, resumed: 0, suspended: 0, stops: [], starts: [] };
  const handlers = {};
  const vibes = [];
  const nav = {};
  if (o.userActivation) nav.userActivation = { hasBeenActive: o.active };
  if (o.vibrate) nav.vibrate = (p) => { vibes.push(Array.from(p)); return true; };
  const sandbox = {
    console: { log() {}, warn() {}, error() {} },
    URLSearchParams,
    performance: clock.performance,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    navigator: nav,
    matchMedia: (q) => ({ matches: /reduce/.test(q) ? !!sandbox.__reduced : false }),
    document: {
      readyState: 'loading',
      createElement: (t) => new FakeNode(t),
      createTextNode: (t) => ({ text: t }),
      getElementById: () => null,
      documentElement: { setAttribute() {} },
      visibilityState: 'visible',
      addEventListener: (type, f) => { (handlers[type] = handlers[type] || []).push(f); },
    },
  };
  sandbox.__reduced = o.reduced;
  if (o.audio) sandbox.AudioContext = makeAudioClass(log);
  sandbox.globalThis = sandbox;
  const context = vm.createContext(sandbox);
  const files = [...engineFiles(), ...UI_ORDER.filter((f) => ['testapi.js', 'storage.js', 'app.js', 'fx.js', 'sound.js'].includes(f)).map((f) => path.join(UI_DIR, f))];
  for (const f of files) vm.runInContext(fs.readFileSync(f, 'utf8'), context, { filename: path.relative(ROOT, f) });
  const Dopa = sandbox.Dopa;
  const fire = (type) => (handlers[type] || []).forEach((f) => f({ type }));
  return { Dopa, ui: Dopa.ui, T: Dopa.config.timing, sandbox, clock, log, vibes, nav, fire, handlers };
}

const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;

// ---- ui.motion ----
test('ui.motion.ms：effectKeys は動きを減らす設定で reducedMotion 倍、早送りで 1/fastForward。それ以外の秒数は動きを減らす設定で変わらない', () => {
  for (const reduced of [false, true]) {
    const { ui, T, sandbox } = loadFx({ reduced });
    for (const k of T.effectKeys) {
      const want = T[k] * 1000 * (reduced ? T.reducedMotion : 1);
      assert.ok(near(ui.motion.ms(k), want), `${k}（reduced ${reduced}）: ${ui.motion.ms(k)} ≠ ${want}`);
    }
    for (const k of ['month', 'week', 'day', 'showOpen', 'perform', 'result']) {
      assert.ok(near(ui.motion.ms(k), T[k] * 1000), `${k} は動きを減らす設定で変わらない約束（reduced ${reduced}）`);
    }
    ui.pace.reset(true);
    ui.pace.toggleFast();
    for (const k of ['budgetSpin', 'reelStagger', 'gradeSpin', 'month', 'perform']) {
      const want = T[k] * 1000 * (reduced && T.effectKeys.includes(k) ? T.reducedMotion : 1) / T.fastForward;
      assert.ok(near(ui.motion.ms(k), want), `早送り ${k}（reduced ${reduced}）: ${ui.motion.ms(k)} ≠ ${want}`);
    }
    assert.throws(() => ui.motion.ms('noSuchKey'), /timing/);
    assert.equal(ui.motion.reduced(), reduced);
    void sandbox;
  }
});

test('ui.pace.fastForward は config.timing.fastForward（画面だけの定数をやめた。D-056 (7)）。config を変えて読み込み直すと、その値になる', () => {
  const a = loadFx();
  assert.equal(a.ui.pace.fastForward, a.T.fastForward);
  // config を書き換えた世界で読み込む：ui.pace.fastForward・ui.pace.wait・ui.motion.ms が、書き換えた値に従う（コードに 3 を書いていない）
  const clock = makeClock();
  const sandbox = { console: { log() {}, warn() {}, error() {} }, URLSearchParams, performance: clock.performance, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, navigator: {}, matchMedia: () => ({ matches: false }), document: { readyState: 'loading', createElement: (t) => new FakeNode(t), createTextNode: (t) => ({ text: t }), getElementById: () => null, documentElement: { setAttribute() {} }, addEventListener() {} } };
  sandbox.globalThis = sandbox;
  const context = vm.createContext(sandbox);
  const engine = engineFiles();
  const configIndex = engine.findIndex((f) => f.endsWith('config.js'));
  for (let i = 0; i < engine.length; i++) {
    vm.runInContext(fs.readFileSync(engine[i], 'utf8'), context, { filename: path.relative(ROOT, engine[i]) });
    if (i === configIndex) vm.runInContext('Dopa.config.timing.fastForward = 7;', context);
  }
  for (const f of UI_ORDER.filter((x) => ['testapi.js', 'storage.js', 'app.js', 'fx.js', 'sound.js'].includes(x))) vm.runInContext(fs.readFileSync(path.join(UI_DIR, f), 'utf8'), context, { filename: f });
  const ui = sandbox.Dopa.ui;
  assert.equal(ui.pace.fastForward, 7, 'ui.pace.fastForward が config.timing.fastForward を読んでいない');
  ui.pace.reset(true);
  ui.pace.toggleFast();
  assert.ok(near(ui.pace.wait(7), 1000), `ui.pace.wait（秒を渡す）が倍率 7 で割っていない: ${ui.pace.wait(7)}`);
  assert.ok(near(ui.motion.ms('perform'), sandbox.Dopa.config.timing.perform * 1000 / 7), 'ui.motion.ms が倍率 7 で割っていない');
});

// ---- ui.sound ----
// api.md 9節の案の10個と、出演交渉のリーチの音 reach（企画書16.8・T-718。回512 で足した。足りないのも余るのも不合格のまま）
const NAMES = ['tick', 'stop', 'win', 'jackpot', 'miss', 'event', 'alarm', 'cheer', 'fanfare', 'low', 'reach'];

test('ui.sound：効果音の名前は案の10個と出演交渉の reach。知らない名前は例外', () => {
  const { ui } = loadFx({ active: true });
  assert.deepEqual([...ui.sound.names].sort(), [...NAMES].sort());
  assert.throws(() => ui.sound.cue('nope'), /効果音/);
});

test('ui.sound：最初のタップの前は AudioContext を作らず、鳴らさない（locked）。タップ（pointerdown）のあとに作る。作るのは1回だけ', () => {
  const { ui, log, fire, nav } = loadFx({ active: false });
  assert.equal(ui.sound.created(), false);
  ui.sound.cue('win');
  assert.equal(ui.sound.log[0].played, false);
  assert.equal(ui.sound.log[0].why, 'locked');
  assert.equal(log.created, 0);
  fire('pointerdown'); // まだ activation がない端末：作らない
  assert.equal(log.created, 0, 'userActivation が活きていないのに AudioContext を作った');
  nav.userActivation.hasBeenActive = true;
  fire('pointerdown');
  assert.equal(log.created, 1);
  assert.equal(ui.sound.created(), true);
  fire('click');
  fire('pointerdown');
  assert.equal(log.created, 1, '2回目以降のタップでも AudioContext を作り直している');
  ui.sound.cue('win');
  assert.equal(ui.sound.log[0].played, true);
  assert.equal(ui.sound.log[0].why, null);
  assert.ok(log.resumed >= 1, 'suspended の AudioContext を resume していない');
});

test('ui.sound：userActivation がない端末（古い Safari）は、タップの処理の中で作る。AudioContext がない端末は何も起きず unsupported', () => {
  const a = loadFx({ userActivation: false });
  a.fire('pointerdown');
  assert.equal(a.log.created, 1, 'userActivation がない端末でタップのあとに作っていない');
  a.ui.sound.cue('stop');
  assert.equal(a.ui.sound.log[0].played, true);
  const b = loadFx({ audio: false, active: true });
  b.fire('pointerdown');
  assert.equal(b.ui.sound.created(), false);
  b.ui.sound.cue('win');
  assert.equal(b.ui.sound.log[0].why, 'unsupported');
  assert.equal(b.ui.sound.log[0].played, false);
});

test('ui.sound：見本（ui.still）と ?selftest では、タップがあっても AudioContext を作らず鳴らさない（still）。設定オフは off', () => {
  for (const mode of ['still', 'selftest']) {
    const { ui, log, fire } = loadFx({ active: true });
    if (mode === 'still') ui.still = true; else ui.params = { selftest: true };
    fire('pointerdown');
    fire('click');
    assert.equal(log.created, 0, `${mode}: AudioContext を作った`);
    assert.equal(ui.sound.unlock(), false);
    ui.sound.cue('jackpot');
    assert.equal(ui.sound.log[0].played, false);
    assert.equal(ui.sound.log[0].why, 'still', mode);
    ui.vibe.buzz('jackpot');
    assert.equal(ui.vibe.log[0].done, false, `${mode}: 振動した`);
  }
  const { ui, fire } = loadFx({ active: true });
  fire('pointerdown');
  ui.sound.set(false);
  ui.sound.cue('win');
  assert.equal(ui.sound.log[0].why, 'off');
  assert.equal(ui.sound.log[0].played, false);
  ui.sound.set(true);
  ui.sound.cue('win');
  assert.equal(ui.sound.log[0].played, true);
});

test('ui.sound：効果音はどれも鳴らせて（played）、鳴らす長さは 1.5 秒以内（発振器の止める時刻。余白 0.06 を許す）。tick は長さを渡しても 1.5 秒で切る', () => {
  const { ui, log, fire } = loadFx({ active: true });
  fire('pointerdown');
  for (const n of NAMES) {
    log.stops.length = 0;
    ui.sound.cue(n, n === 'tick' ? { seconds: 6 } : {});
    const e = ui.sound.log[0];
    assert.equal(e.name, n);
    assert.equal(e.played, true, `${n} が鳴らない（${e.why}）`);
    assert.ok(log.stops.length > 0, `${n}: 鳴らす音がない`);
    const dur = Math.max(...log.stops);
    assert.ok(dur > 0.02 && dur <= 1.5 + 0.06, `${n}: 長さ ${dur.toFixed(3)} 秒（1.5 秒以内のはず）`);
  }
});

test('ui.sound：画面の leave（stopAll）で鳴っている音を止める。ログの件数は上限（50）で切る。同じ名前の音は重ねず前を止める', () => {
  const { ui, fire } = loadFx({ active: true });
  fire('pointerdown');
  const h = ui.sound.cue('tick', { seconds: 1 });
  assert.equal(typeof h.stop, 'function');
  ui.sound.stopAll();
  h.stop(); // 止めたものをもう一度止めても例外にならない
  for (let i = 0; i < 80; i++) ui.sound.cue('win');
  assert.ok(ui.sound.log.length <= 50, `ログが ${ui.sound.log.length} 件`);
  // 画面を裏に回すと止まる（AudioContext を suspend）
  const b = loadFx({ active: true });
  b.fire('pointerdown');
  b.log.resumed = 0;
  b.sandbox.document.visibilityState = 'hidden';
  b.fire('visibilitychange');
  assert.equal(b.log.suspended, 1, '画面を裏に回しても AudioContext を止めていない');
});

// ---- ui.vibe ----
test('ui.vibe：オフ・未対応・見本・タップの前は振動しない。タップのあとオンなら navigator.vibrate にパターンが届く。振動は4つで 1回 400ms 以内', () => {
  const a = loadFx({ active: true });
  const pats = a.ui.vibe.patterns;
  assert.deepEqual(Object.keys(pats).sort(), ['alarm', 'jackpot', 'legend', 'rank']);
  for (const [n, p] of Object.entries(pats)) {
    const sum = Array.from(p).reduce((x, y) => x + y, 0);
    assert.ok(sum > 0 && sum <= 400, `${n}: 合計 ${sum}ms`);
    assert.ok(Array.from(p).every((x) => Number.isFinite(x) && x > 0));
  }
  assert.equal(a.ui.vibe.buzz('jackpot'), true);
  assert.deepEqual(a.vibes[0], Array.from(pats.jackpot));
  a.ui.vibe.set(false);
  assert.equal(a.ui.vibe.buzz('rank'), false);
  assert.equal(a.ui.vibe.log[0].why, 'off');
  assert.equal(a.vibes.length, 1, 'オフなのに振動した');
  a.ui.vibe.set(true);
  const b = loadFx({ active: true, vibrate: false });
  assert.equal(b.ui.vibe.buzz('jackpot'), false);
  assert.equal(b.ui.vibe.log[0].why, 'unsupported', 'iPhone の Safari（navigator.vibrate なし）は振動しない');
  const c = loadFx({ active: false });
  assert.equal(c.ui.vibe.buzz('jackpot'), false);
  assert.equal(c.ui.vibe.log[0].why, 'locked');
  assert.equal(c.vibes.length, 0, 'タップの前に振動した');
  assert.throws(() => a.ui.vibe.buzz('nope'), /振動/);
});

// ---- ui.reel ----
function spinSetup(opts) {
  const f = loadFx(opts);
  const boxes = [f.ui.reel.create(), f.ui.reel.create()];
  const root = new FakeNode('div');
  return Object.assign(f, { boxes, root });
}

test('ui.reel：回すと data-reel が spinning、決めた字で止まり、1本目は ms−reelStagger・2本目は ms で止まる。data-fx は演出のあいだだけ。ui.motion.log に行が1つ', () => {
  for (const reduced of [false, true]) {
    for (const fast of [false, true]) {
      const f = spinSetup({ reduced, active: true });
      if (fast) { f.ui.pace.reset(true); f.ui.pace.toggleFast(); }
      assert.deepEqual(f.boxes.map((b) => b.getAttribute('data-reel')), ['idle', 'idle']);
      let doneArg = null;
      f.ui.reel.spin(f.boxes, ['8', '0'], 'budgetSpin', (r) => { doneArg = r; }, { fx: 'reel:budget', root: f.root });
      const total = f.T.budgetSpin * 1000 * (reduced ? f.T.reducedMotion : 1) / (fast ? f.T.fastForward : 1);
      const stagger = f.T.reelStagger * 1000 * (reduced ? f.T.reducedMotion : 1) / (fast ? f.T.fastForward : 1);
      assert.deepEqual(f.boxes.map((b) => b.getAttribute('data-reel')), ['spinning', 'spinning']);
      assert.equal(f.root.getAttribute('data-fx'), 'reel:budget');
      assert.equal(f.ui.reel.spinning(), true);
      assert.equal(f.ui.motion.log.length, 1);
      assert.ok(near(f.ui.motion.log[0].ms, total, 1e-6), `ms ${f.ui.motion.log[0].ms} ≠ ${total}`);
      assert.equal(f.boxes[0].classList.contains('moving'), !reduced, '動きを減らす設定で揺れ（moving）が付く／付かない');
      f.clock.advance(total - stagger - 1);
      assert.deepEqual(f.boxes.map((b) => b.getAttribute('data-reel')), ['spinning', 'spinning'], '1本目が早く止まった');
      f.clock.advance(2);
      assert.deepEqual(f.boxes.map((b) => b.getAttribute('data-reel')), ['stopped', 'spinning'], '1本目が ms−reelStagger で止まっていない');
      assert.equal(f.boxes[0].textContent, '8');
      assert.equal(doneArg, null);
      f.clock.advance(stagger);
      assert.deepEqual(f.boxes.map((b) => b.getAttribute('data-reel')), ['stopped', 'stopped']);
      assert.deepEqual(f.boxes.map((b) => b.textContent), ['8', '0'], '止まった字が渡した字と違う');
      assert.deepEqual({ ...doneArg }, { skipped: false });
      assert.equal(f.root.getAttribute('data-fx'), null, '演出が終わっても data-fx が残る');
      assert.equal(f.ui.reel.spinning(), false);
      assert.equal(f.ui.motion.log[0].skipped, false);
      assert.ok(f.ui.motion.log[0].endedAt !== null);
    }
  }
});

test('ui.reel：回っている字は決まった順の数字（動きを減らす設定では字を回さない）。乱数を使わないので、同じ操作なら同じ字の並び', () => {
  const seqOf = (reduced) => {
    const f = spinSetup({ reduced, active: true });
    f.ui.reel.spin(f.boxes, ['8', '0'], 'budgetSpin', null, { root: f.root });
    const seq = [];
    // 動きを減らす設定の長さは 250ms（1本目は 180ms で止まる）なので、止まる前の 2 回（120ms）だけ見る
    for (let i = 0; i < (reduced ? 2 : 6); i++) { f.clock.advance(60); seq.push(f.boxes.map((b) => b.textContent).join('')); }
    return seq;
  };
  const a = seqOf(false); const b = seqOf(false);
  assert.deepEqual(a, b, '同じ操作で回っている字が違う（乱数を使っていないか）');
  assert.ok(a.every((s) => /^[0-9]{2}$/.test(s)), `数字でない字が出る: ${a.join(',')}`);
  assert.ok(new Set(a).size > 1, '字が回っていない');
  assert.ok(seqOf(true).every((s) => s === '？？'), '動きを減らす設定で字が回っている');
});

test('ui.reel：「止める」（stop）は残りをその場で止め、skipped true、done が1回。止まったリールがなければ false。cancel は done を呼ばず記録を閉じる', () => {
  const f = spinSetup({ active: true });
  assert.equal(f.ui.reel.stop(), false, '回っていないのに stop が true');
  let n = 0; let arg = null;
  f.ui.reel.spin(f.boxes, ['7', '5'], 'budgetSpin', (r) => { n++; arg = r; }, { fx: 'reel:budget', root: f.root });
  f.clock.advance(10);
  assert.equal(f.ui.reel.stop(), true);
  assert.deepEqual(f.boxes.map((b) => b.getAttribute('data-reel')), ['stopped', 'stopped']);
  assert.deepEqual(f.boxes.map((b) => b.textContent), ['7', '5']);
  assert.equal(n, 1);
  assert.deepEqual({ ...arg }, { skipped: true });
  assert.equal(f.ui.motion.log[0].skipped, true);
  assert.equal(f.root.getAttribute('data-fx'), null);
  assert.equal(f.ui.reel.spinning(), false);
  f.clock.advance(5000);
  assert.equal(n, 1, '止めたあとにもう一度 done が呼ばれた');
  assert.equal(f.clock.q.length, 0, 'タイマーが残っている');
  // stop の音は残りをまとめて1回（tick の長さは回る長さ）
  const g = spinSetup({ active: true });
  g.fire('pointerdown');
  g.ui.reel.spin(g.boxes, ['7', '5'], 'budgetSpin', null, { root: g.root });
  g.ui.reel.stop();
  assert.deepEqual(Array.from(g.ui.sound.log.slice(0, 2).map((e) => e.name)), ['stop', 'tick'], '音の求めの順（tick → stop が1回）');
  // cancel（画面を離れる）：done を呼ばず、タイマーが残らず、記録は skipped で閉じる
  const h = spinSetup({ active: true });
  let called = 0;
  h.ui.reel.spin(h.boxes, ['7', '5'], 'budgetSpin', () => { called++; }, { fx: 'reel:budget', root: h.root });
  h.ui.reel.cancel();
  assert.equal(h.ui.reel.spinning(), false);
  assert.equal(h.clock.q.length, 0, 'cancel のあとタイマーが残っている');
  h.clock.advance(5000);
  assert.equal(called, 0, 'cancel のあとに done が呼ばれた');
  assert.equal(h.ui.motion.log[0].skipped, true);
  assert.equal(h.root.getAttribute('data-fx'), null);
});

test('ui.reel：回る音 tick は回り始めに1回（長さは回る長さ）、stop は1本止まるごとに1回、リールの字を決める乱数を引かない（Dopa.rng を呼ばない）', () => {
  const f = spinSetup({ active: true });
  f.fire('pointerdown');
  let rngCalls = 0;
  const orig = f.Dopa.rng.create;
  f.Dopa.rng.create = function () { rngCalls++; return orig.apply(this, arguments); };
  f.ui.reel.spin(f.boxes, ['8', '0'], 'budgetSpin', null, { root: f.root });
  f.clock.advance(5000);
  assert.deepEqual(Array.from(f.ui.sound.log.map((e) => e.name)).reverse(), ['tick', 'stop', 'stop']);
  assert.equal(rngCalls, 0, 'リールがエンジンの乱数を作った');
});

test('ui.motion.live：見本（ui.still）では操作のあとの演出を動かさない（active false）。live(true) のあとと、遊んでいるとき（still でない）は動かす', () => {
  const a = loadFx();
  a.ui.still = true;
  assert.equal(a.ui.motion.active(), false);
  a.ui.motion.live(true);
  assert.equal(a.ui.motion.active(), true);
  a.ui.motion.live(false);
  assert.equal(a.ui.motion.active(), false);
  const b = loadFx();
  b.ui.still = false;
  assert.equal(b.ui.motion.active(), true);
});

// ---- 外部の資源がない（ソースの見張り） ----
test('src/ui に音のファイル・audio の要素・data の音・new Audio・外部の URL・端末の乱数（本番のシードの1か所を除く）がない', () => {
  const bad = [];
  for (const f of fs.readdirSync(UI_DIR).filter((n) => n.endsWith('.js'))) {
    const src = fs.readFileSync(path.join(UI_DIR, f), 'utf8');
    src.split('\n').forEach((line, i) => {
      const where = `${f}:${i + 1}`;
      if (/<audio|data:audio|new\s+Audio\s*\(|\.mp3|\.wav|\.ogg|\.m4a/i.test(line)) bad.push(`${where} 音の資源 ${line.trim().slice(0, 80)}`);
      if (/https?:\/\//.test(line)) bad.push(`${where} 外部の URL ${line.trim().slice(0, 80)}`);
      if (/Math\.random/.test(line) && !(f === 'app.js' && /本番の1回ごとのシード/.test(line))) bad.push(`${where} Math.random ${line.trim().slice(0, 80)}`);
    });
  }
  assert.deepEqual(bad, []);
  // 早送りの倍率を、画面のコードに数で書いていない
  const app = fs.readFileSync(path.join(UI_DIR, 'app.js'), 'utf8');
  assert.match(app, /FAST_FORWARD\s*=\s*Dopa\.config\.timing\.fastForward/, 'ui.pace の倍率が config.timing.fastForward から読まれていない');
  for (const f of fs.readdirSync(UI_DIR).filter((n) => n.endsWith('.js') && !n.startsWith('selftest'))) {
    const src = fs.readFileSync(path.join(UI_DIR, f), 'utf8');
    assert.ok(!/FAST_FORWARD\s*=\s*\d/.test(src), `${f}: 早送りの倍率を数で書いている`);
  }
});

// ---- T-506（回246。H-047 (3)）：M4 で増えた土台の使い方 ----
// 作り物の DOM は最小のまま足りるか（見直し）：fx.js・sound.js が DOM に求めるのは、箱の setAttribute・getAttribute・textContent・classList（add・remove）だけで、
// FakeNode はそれを持つ。M4 で増えた使い方は、(a) リール1本（打診・代わり探し・出来の3つ。育成スピンは企画書16.1でなくなった）、(b) 止めない演出（ui.motion.begin／end。年の知らせ flash:*）、
// (c) 見本の静止画（ui.reel.freeze）、(d) data-fx を付ける画面の根が回るたびに替わる、の4つ。いまの実装が使うリールは1本か2本だけだが、spin は何本でも回せる約束
// （2本目からは reelStagger ずつ遅れる）なので、3本も確かめる。下の4つのテストがそれ。
function spinOf(n, opts) {
  const f = loadFx(opts);
  const boxes = Array.from({ length: n }, () => f.ui.reel.create());
  const root = new FakeNode('div');
  return Object.assign(f, { boxes, root });
}
const states = (f) => f.boxes.map((b) => b.getAttribute('data-reel'));

test('ui.reel：1本のリール（打診の返事・代わり探し・出来）は reelStagger なしで、ms ちょうどに止まる。キーごとの長さ（動きを減らす設定・早送り）と、data-fx は演出のあいだだけ', () => {
  for (const key of ['offerSpin', 'searchSpin', 'gradeSpin']) {
    for (const reduced of [false, true]) {
      for (const fast of [false, true]) {
        const f = spinOf(1, { reduced, active: true });
        if (fast) { f.ui.pace.reset(true); f.ui.pace.toggleFast(); }
        const total = f.T[key] * 1000 * (reduced ? f.T.reducedMotion : 1) / (fast ? f.T.fastForward : 1);
        let doneArg = null;
        f.ui.reel.spin(f.boxes, ['好'], key, (r) => { doneArg = r; }, { fx: `reel:${key}`, root: f.root, glyphs: ['不', '可', '良', '好'] });
        assert.deepEqual(states(f), ['spinning']);
        assert.equal(f.root.getAttribute('data-fx'), `reel:${key}`);
        assert.ok(near(f.ui.motion.log[0].ms, total, 1e-6), `${key}（reduced ${reduced}・早送り ${fast}）：ms ${f.ui.motion.log[0].ms} ≠ ${total}`);
        assert.equal(f.ui.motion.log[0].key, key);
        f.clock.advance(total - 1);
        assert.deepEqual(states(f), ['spinning'], `${key}：1本のリールが ms より早く止まった（reelStagger を引いていないか）`);
        assert.equal(doneArg, null);
        f.clock.advance(2);
        assert.deepEqual(states(f), ['stopped']);
        assert.equal(f.boxes[0].textContent, '好');
        assert.deepEqual({ ...doneArg }, { skipped: false });
        assert.equal(f.root.getAttribute('data-fx'), null);
        assert.equal(f.clock.q.length, 0, `${key}：終わったあとタイマーが残っている`);
      }
    }
  }
});

test('ui.reel：3本のリールは、2本目からそれぞれ reelStagger ずつ遅れて止まり、最後が ms。止まるごとに stop の音が1回（全部で3回）。字は渡した順で止まる', () => {
  for (const reduced of [false, true]) {
    const f = spinOf(3, { reduced, active: true });
    f.fire('pointerdown');
    const total = f.T.budgetSpin * 1000 * (reduced ? f.T.reducedMotion : 1);
    const gap = f.T.reelStagger * 1000 * (reduced ? f.T.reducedMotion : 1);
    f.ui.reel.spin(f.boxes, ['1', '2', '3'], 'budgetSpin', null, { fx: 'reel:budget', root: f.root });
    assert.deepEqual(states(f), ['spinning', 'spinning', 'spinning']);
    const stops = [total - 2 * gap, total - gap, total];
    for (let i = 0; i < 3; i++) {
      f.clock.advance(stops[i] - f.clock.t - 1);
      assert.equal(states(f)[i], 'spinning', `${i + 1}本目が早く止まった（reduced ${reduced}）`);
      f.clock.advance(2);
      assert.equal(states(f)[i], 'stopped', `${i + 1}本目が止まらない（reduced ${reduced}）`);
      assert.equal(f.boxes[i].textContent, String(i + 1));
      assert.equal(states(f).filter((s) => s === 'stopped').length, i + 1, '同じときに2本以上止まった');
    }
    assert.equal(f.root.getAttribute('data-fx'), null);
    assert.equal(f.ui.sound.log.filter((e) => e.name === 'stop').length, 3, 'stop の音が止まるごとに1回でない');
    assert.equal(f.ui.sound.log.filter((e) => e.name === 'tick').length, 1, 'tick は回り始めに1回だけ');
  }
});

test('ui.reel：opts.glyphs（役・返事のラベルなど）は、回っている途中の字をそこから出す。文字列でも配列でもよい。決まった順で乱数なし。動きを減らす設定では字を替えない', () => {
  for (const glyphs of ['ABC', ['あ', 'い', 'う']]) {
    const f = spinOf(2, { reduced: false, active: true });
    f.ui.reel.spin(f.boxes, ['X', 'Y'], 'budgetSpin', null, { root: f.root, glyphs });
    const allowed = Array.from(glyphs);
    const seen = new Set();
    for (let i = 0; i < 8; i++) { f.clock.advance(60); for (const b of f.boxes) if (b.getAttribute('data-reel') === 'spinning') seen.add(b.textContent); }
    assert.ok(seen.size > 1, 'glyphs で字が回っていない');
    for (const ch of seen) assert.ok(allowed.includes(ch), `glyphs にない字「${ch}」が回っている`);
  }
  const r = spinOf(1, { reduced: true, active: true });
  r.boxes[0].textContent = '？';
  r.ui.reel.spin(r.boxes, ['好'], 'gradeSpin', null, { root: r.root, glyphs: ['不', '可'] });
  r.clock.advance(30);
  assert.equal(r.boxes[0].textContent, '？', '動きを減らす設定で字が回っている');
  assert.equal(r.boxes[0].classList.contains('moving'), false);
});

test('ui.motion.begin／end：止めない演出（年の知らせ flash:event・flash:alarm の形）。記録の形・data-fx・終わらせ方（二重に終わらせない・飛ばしたら skipped）・タイマーを持たない・リールと混ざらない', () => {
  for (const reduced of [false, true]) {
    const f = loadFx({ reduced, active: true });
    const root = new FakeNode('div');
    const e = f.ui.motion.begin('flash:event', 'eventFlash', root);
    const want = f.T.eventFlash * 1000 * (reduced ? f.T.reducedMotion : 1);
    assert.equal(root.getAttribute('data-fx'), 'flash:event');
    assert.deepEqual(Object.keys(f.ui.motion.log[0]).sort(), ['endedAt', 'fast', 'key', 'ms', 'name', 'reduced', 'skipped', 'startedAt'], '記録の形（docs/api.md 9節）');
    assert.ok(near(e.ms, want, 1e-6) && e.reduced === reduced && e.fast === false && e.skipped === false && e.endedAt === null);
    assert.doesNotThrow(() => JSON.stringify(f.ui.motion.log), '記録に DOM（root）が混ざって JSON にできない');
    assert.equal(f.ui.reel.spinning(), false, '止めない演出がリールとして数えられている');
    assert.equal(f.clock.q.length, 0, '止めない演出がタイマーを持っている（終わらせるのは画面）');
    f.clock.advance(300);
    f.ui.motion.end(e, false);
    assert.equal(e.skipped, false);
    assert.ok(e.endedAt !== null && root.getAttribute('data-fx') === null);
    const at = e.endedAt;
    f.clock.advance(50);
    f.ui.motion.end(e, true); // 終わったものをもう一度終わらせても、記録は変わらない
    assert.equal(e.endedAt, at);
    assert.equal(e.skipped, false, '終わったあとの end(…, true) が skipped を書き換えた');
    // 飛ばす（早送り・画面を離れる）：skipped
    const a = f.ui.motion.begin('flash:alarm', 'eventFlash', root);
    f.ui.motion.end(a, true);
    assert.equal(a.skipped, true);
    assert.equal(root.getAttribute('data-fx'), null);
    assert.equal(f.ui.motion.log[0], a, '新しい記録が先頭（新しいほうから）');
  }
});

test('ui.motion.begin／end：data-fx は、いまの演出が付けたものだけを外す（新しい演出が付けたあとに古い演出を終わらせても消えない）。root なし・知らないキー・記録の上限 50', () => {
  const f = loadFx({ active: true });
  const root = new FakeNode('div');
  const old = f.ui.motion.begin('flash:event', 'eventFlash', root);
  const next = f.ui.motion.begin('flash:alarm', 'eventFlash', root);
  assert.equal(root.getAttribute('data-fx'), 'flash:alarm');
  f.ui.motion.end(old, true);
  assert.equal(root.getAttribute('data-fx'), 'flash:alarm', '古い演出を終わらせたら、新しい演出の data-fx まで消えた');
  f.ui.motion.end(next, false);
  assert.equal(root.getAttribute('data-fx'), null);
  assert.doesNotThrow(() => f.ui.motion.end(f.ui.motion.begin('flash:event', 'eventFlash', null), false), 'root なしで例外');
  assert.doesNotThrow(() => f.ui.motion.end(null, false));
  assert.throws(() => f.ui.motion.begin('x', 'noSuchKey', root), /timing/);
  for (let i = 0; i < 80; i++) f.ui.motion.end(f.ui.motion.begin('flash:event', 'eventFlash', null), false);
  assert.equal(f.ui.motion.log.length, 50, `記録が ${f.ui.motion.log.length} 件（上限 50）`);
});

test('ui.reel.freeze：見本の静止画。決まった字で止め、data-reel は spinning のまま・揺れ（moving）なし。タイマー・記録・音を作らない。cancel しても何も起きない', () => {
  const f = spinOf(2, { active: true });
  f.fire('pointerdown');
  f.boxes.forEach((b) => b.classList.add('moving'));
  f.ui.reel.freeze(f.boxes, ['8', '？']);
  assert.deepEqual(f.boxes.map((b) => b.textContent), ['8', '？']);
  assert.deepEqual(states(f), ['spinning', 'spinning']);
  assert.ok(f.boxes.every((b) => !b.classList.contains('moving')), '静止画が揺れている');
  assert.equal(f.clock.q.length, 0);
  assert.equal(f.ui.motion.log.length, 0);
  assert.equal(f.ui.sound.log.length, 0);
  assert.equal(f.ui.reel.spinning(), false, '静止画が回っているリールとして数えられている');
  assert.doesNotThrow(() => f.ui.reel.cancel());
  assert.equal(f.ui.reel.stop(), false);
});

test('ui.reel.spin：回っている途中でもう一度 spin すると、前のものは done を呼ばずに skipped で閉じ、前の画面の data-fx を外す（画面の行き来でタイマーが2本にならない）', () => {
  const f = spinOf(1, { active: true });
  const other = new FakeNode('div');
  const box2 = f.ui.reel.create();
  let first = 0;
  f.ui.reel.spin(f.boxes, ['1'], 'searchSpin', () => { first++; }, { fx: 'reel:news', root: f.root });
  f.clock.advance(100);
  f.ui.reel.spin([box2], ['2'], 'offerSpin', null, { fx: 'reel:offer', root: other });
  assert.equal(first, 0, '前のリールの done が呼ばれた');
  assert.equal(f.root.getAttribute('data-fx'), null, '前の画面の data-fx が残った');
  assert.equal(other.getAttribute('data-fx'), 'reel:offer');
  assert.equal(f.ui.motion.log.length, 2);
  assert.equal(f.ui.motion.log[1].skipped, true);
  f.clock.advance(5000);
  assert.equal(first, 0);
  assert.equal(f.clock.q.length, 0, 'タイマーが残っている');
  assert.equal(box2.getAttribute('data-reel'), 'stopped');
});
