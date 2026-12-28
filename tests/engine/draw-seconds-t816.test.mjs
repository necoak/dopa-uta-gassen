// T-816（道具）：抽選の演出の秒（config.sim.drawSeconds。測るためだけの数）が、いまの画面の演出の長さと同じこと。
// 画面（src/ui/draw.js・screen-draw.js）の長さを変えてこのテストが落ちたら、config.sim.drawSeconds を画面に合わせる（docs/api.md 9節の表も）。
//
// 長さは、draw.js を作り物の画面で読み込み、本物の ui.draw.roll・sweep・flip に作らせて比べる（数を写さない）。
// screen-draw.js の3つの長さ（HOST_CUT_MS・OOTORI_SHAKE_MS・GUEST_SHAKE_MS）は外に出ていないので、ソースの字から読む。その3つの使い方（どこに足すか）は
// 下の castMs・stageMs・hostMs に写してある。使い方が変わったことまでは、ここでは気づけない（画面が本当に使った長さ ui.motion.log を見るのは、ブラウザの検証）

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadConfig, loadEngine, ROOT } = require('../helpers/engine.js');

const config = loadConfig();
const { rarities } = config.gacha;
const t = config.sim.drawSeconds;
const source = (name) => fs.readFileSync(path.join(ROOT, 'src', 'ui', name), 'utf8');

const NOOP = () => {};
function loadDraw() {
  const box = { Dopa: { ui: { singerInfo: { panel: NOOP } }, config: loadEngine().config }, document: { addEventListener: NOOP }, addEventListener: NOOP };
  box.globalThis = box;
  vm.runInContext(source('draw.js'), vm.createContext(box), { filename: 'src/ui/draw.js' });
  return box.Dopa.ui.draw;
}
const draw = loadDraw();

const screenSource = source('screen-draw.js');
function num(name) {
  const found = [...screenSource.matchAll(new RegExp(`\\bvar ${name} = (\\d+);`, 'g'))];
  assert.equal(found.length, 1, `src/ui/screen-draw.js に var ${name} = 数; が1つない（名前か書き方が変わったら、このテストと config.sim.drawSeconds を見直す）`);
  return Number(found[0][1]);
}

// 画面の長さ（ミリ秒）。items は珍しさの並び。shakes は光る長さ（0 ならふつう。screen-draw.js の itemOf と同じ）
const flipMs = (items, shakes, one) =>
  draw.flip({ items: items.map((rarity, i) => ({ rarity, cut: (one ? draw.cutMs.one : draw.cutMs.many)[rarity] || 0, shake: one ? 0 : shakes[i] || 0 })), one, on: {} }).ms;
const lastShake = (items, ms) => items.map((x, i) => (i === items.length - 1 ? ms : 0));
const castMs = (items) => flipMs(items, lastShake(items, num('OOTORI_SHAKE_MS')), false);
const stageMs = (items) => flipMs(items, lastShake(items, num('GUEST_SHAKE_MS')), false);
const oneMs = (rarity) => flipMs([rarity], [], true);
const hostMs = (rarity, from, to) => draw.sweep(config.plan.hosts.length, from, to).ms + (rarity === 'SSR' ? num('HOST_CUT_MS') : 0);

// sim の数え方（config.sim.drawSeconds の頭の注の式）
const setSec = (what, items) => t.set[what] + items.reduce((a, x) => a + t.many[rarities.indexOf(x)], 0);
const same = (sec, ms, name) => assert.ok(Math.abs(sec * 1000 - ms) < 1e-6, `${name}：config.sim.drawSeconds は ${sec}秒、画面は ${ms / 1000}秒`);

test('ルーレットと司会の1回（引き直しも同じ）は、画面の長さと同じ。どこから回っても・どれが当たりでも変わらない', () => {
  const options = [10, 20, 30, 40].map((chance, i) => ({ chance, hit: i === 2 }));
  for (const [from, turn] of [[0, -100], [-100, -300], [55, 10]]) same(t.wheel, draw.roll(options, from, turn).ms, 'wheel');
  const n = config.plan.hosts.length;
  rarities.forEach((r, k) => {
    for (const [from, to] of [[0, 0], [0, n - 1], [5, 2]]) same(t.host[k], hostMs(r, from, to), `host ${r}`);
  });
});

test('歌手・演出・ゲストの、1つだけの引き直しは、画面の長さと同じ', () => {
  rarities.forEach((r, k) => same(t.one[k], oneMs(r), `one ${r}`));
});

test('8組・3つをまとめて引く長さは、画面の長さと同じ（どれも同じ珍しさ・1つだけちがう・混ざった並び）', () => {
  const sizes = { cast: [config.cast.perTeam * config.teams.length, castMs], stage: [3, stageMs] };
  for (const [what, [n, screenMs]] of Object.entries(sizes)) {
    const sets = rarities.flatMap((r) => [
      Array.from({ length: n }, () => r),
      Array.from({ length: n }, (_, i) => (i === n - 1 ? r : 'N')),
      Array.from({ length: n }, (_, i) => (i === 0 ? r : 'R')),
    ]);
    sets.push(Array.from({ length: n }, (_, i) => rarities[i % rarities.length]));
    for (const items of sets) same(setSec(what, items), screenMs(items), `${what} ${items.join()}`);
  }
});

test('まとめて引く長さは、docs/api.md 9節の表のとおり（SSR なし 4.56秒・2.76秒、全部 SSR 19.76秒・8.46秒）', () => {
  const all = (n, r) => Array.from({ length: n }, () => r);
  for (const [what, n, r, sec] of [['cast', 8, 'SR', 4.56], ['cast', 8, 'SSR', 19.76], ['stage', 3, 'SR', 2.76], ['stage', 3, 'SSR', 8.46]]) same(setSec(what, all(n, r)), sec * 1000, `${what} ${r}`);
});
