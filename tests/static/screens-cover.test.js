'use strict';
// エンジンの全 phase が、画面の登録（Dopa.ui.defineScreen）と仮の進め方（src/ui/app.js の PROVISIONAL）の
// どちらかで覆われているかを見る（宿題 H-031。回119 の qa の指摘。持ち主：qa）。
// 外し忘れ（画面を作ったのに PROVISIONAL に残る）は、本物の画面が出ないだけで自己テストに気づかれない。
// 外しすぎ（画面がないのに外した）は、遊ぶと「画面のない phase です」で止まる。どちらもここで止める。
// 正は docs/api.md 4節の phase の一覧。エンジンを実際に遊ばせて出会った phase と突き合わせる（実装に合わせて期待を決めない）。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadEngine, ROOT } = require('../helpers/engine');

// docs/api.md 4節の phase（タイトルは phase ではない）
const PHASES = ['year', 'budget', 'plan', 'train', 'sponsor', 'news', 'offer', 'stage', 'guest', 'cut', 'announce', 'trouble', 'order', 'show', 'result', 'ending'];

const uiDir = path.join(ROOT, 'src', 'ui');
const read = (f) => fs.readFileSync(path.join(uiDir, f), 'utf8');

function registeredScreens() {
  const files = fs.readdirSync(uiDir).filter((f) => /^screen-.*\.js$/.test(f));
  const names = [];
  for (const f of files) for (const m of read(f).matchAll(/ui\.defineScreen\(\s*'([a-z]+)'/g)) names.push(m[1]);
  return names;
}

function provisionalPhases() {
  const m = read('app.js').match(/var PROVISIONAL = \[([^\]]*)\]/);
  assert.ok(m, 'app.js に PROVISIONAL の一覧がない');
  return [...m[1].matchAll(/'([a-z]+)'/g)].map((x) => x[1]);
}

// エンジンを、おまかせの AI と決まった順の乱数の操作で最後まで遊ばせて、出会った phase を集める
function playedPhases() {
  const Dopa = loadEngine();
  const seen = new Set();
  for (let seed = 1; seed <= 40; seed++) {
    let state = Dopa.engine.create({ seed });
    let r = seed * 7919;
    for (let n = 0; n < 40000; n++) {
      seen.add(state.phase);
      const acts = Dopa.engine.actions(state);
      if (!acts.length) break;
      r = (r * 1103515245 + 12345) & 0x7fffffff;
      const a = n % 3 === 0 ? acts[r % acts.length] : Dopa.sim.decide(state, 'balanced');
      state = Dopa.engine.apply(state, a).state;
    }
  }
  return seen;
}

test('全 phase が、画面の登録か仮の進め方のどちらかで覆われている（H-031）', () => {
  const screens = registeredScreens();
  const provisional = provisionalPhases();
  const covered = new Set([...screens, ...provisional]);
  assert.deepEqual(PHASES.filter((p) => !covered.has(p)), [], '画面も仮の進め方もない phase がある（遊ぶと止まる）');
  assert.deepEqual(screens.filter((s) => provisional.includes(s)), [], '画面があるのに PROVISIONAL に残っている phase がある');
  assert.deepEqual(provisional.filter((p) => !PHASES.includes(p)), [], 'PROVISIONAL に phase でない名前がある');
  assert.deepEqual(screens.filter((s) => s !== 'title' && !PHASES.includes(s)), [], '画面の名前が phase の名前と違う');
  assert.equal(new Set(screens).size, screens.length, '同じ名前の画面が2回登録されている');
});

test('エンジンを遊ばせて出会う phase が、一覧（api.md 4節）と同じ', () => {
  const seen = playedPhases();
  assert.deepEqual([...seen].filter((p) => !PHASES.includes(p)).sort(), [], '一覧にない phase が出た');
  assert.deepEqual(PHASES.filter((p) => !seen.has(p)), [], '遊んでも出会わない phase がある（一覧か遊ばせ方が違う）');
});
