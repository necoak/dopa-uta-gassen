// docs/qa/find-seeds.mjs（qa。T-724。T-804（M8）でいまの流れに合わせて書き直した）。画面の通しプレイの式（min-play・resume-play・save-check）で使うシードの候補を、エンジンだけで探す道具。
//
// なぜ要るか：エンジンの数値や乱数の通り道が変わると、「勇退できる」のシードが黙って外れる（min-play と save-check は外れると不合格）。値が決まったあと（バランス調整のあと）は、この道具で全部のシードを確かめ直す。
//
// 使い方：
//   node docs/qa/find-seeds.mjs              いま gate.mjs・save-check.tpl.js に書いてあるシードが、条件を満たすかを表にする（満たさなければ終了コード 1）
//   node docs/qa/find-seeds.mjs --find       条件ごとに、満たすシードの候補を小さい順に出す
//   --max N（候補を探す上限。既定 1200）
//
// 通し方は「先頭の操作だけを押す」（画面の主ボタン）。phase の名前は、足場のかかる本番（show）と勇退の結果だけを見る。勇退のシードは、式と同じ足場（本番の目標を 10% に下げる。T-806 で外せるか見直す）で通し、
// 勇退を選べるようになったら勇退する。M8 より前の条件（ケチ進行・1年目の好調・画面ごとの押し分け）は、当たる仕組みがないので消した（docs/qa/m8-removed.md の T-804 の節）。
// 手順：
//   1. node docs/qa/find-seeds.mjs           … 外れているものがあるかを見る
//   2. node docs/qa/find-seeds.mjs --find    … 外れた条件の候補を取る
//   3. tools/gate.mjs（MIN_RETIRE_SEEDS）、docs/qa/save-check.tpl.js の RETIRE_SEEDS を直し、tests/static/gate.test.js の同じ数を合わせる
//   4. node tools/gate.mjs --only build,save,rmin,rresume で、式が合格することを見る
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const require = createRequire(import.meta.url);
const { loadEngine } = require(join(root, 'tests', 'helpers', 'engine.js'));
const Dopa = loadEngine();
const E = Dopa.engine;

const argv = process.argv.slice(2);
const find = argv.includes('--find');
const maxAt = argv.indexOf('--max');
const MAX = maxAt >= 0 ? Number(argv[maxAt + 1]) : 1200;

// seed の通しプレイ：{ years, retired, screens（出会った phase） }。retire なら式と同じ足場をかけて、勇退を選べる結果で勇退する
const cache = new Map();
function play(seed, retire) {
  const key = `${seed}:${retire}`;
  if (cache.has(key)) return cache.get(key);
  let s = E.create({ seed });
  const out = { years: 0, retired: false, screens: new Set() };
  let lastPhase = '';
  for (let i = 0; i < 40000; i += 1) {
    if (retire && s.phase === 'show' && s.target !== 10) s = { ...s, target: 10 };
    const acts = E.actions(s);
    out.screens.add(s.phase);
    if (!acts.length) break;
    if (s.phase === 'result' && lastPhase !== 'result') out.years += 1;
    lastPhase = s.phase;
    const a = (retire && acts.find((x) => x.type === 'retire')) || acts[0];
    const r = E.apply(s, a);
    if (r.events.some((ev) => ev.type === 'rejected')) throw new Error(`seed ${seed} ${s.phase} ${a.type} が断られた`);
    if (a.type === 'retire') out.retired = true;
    s = r.state;
  }
  cache.set(key, out);
  return out;
}

// ---- いま書いてあるシード ----
const gate = readFileSync(join(root, 'tools', 'gate.mjs'), 'utf8');
const save = readFileSync(join(root, 'docs', 'qa', 'save-check.tpl.js'), 'utf8');
const nums = (text, re, what) => {
  const m = text.match(re);
  if (!m) throw new Error(`${what} のシードが読めない（道具の正規表現を直す）`);
  return m.slice(1).join(',').split(',').map((x) => Number(x.trim())).filter((x) => x);
};
const two = nums(gate, /\[(\d+, \d+, \d+)\]\.map\(\(seed\) => \(\{ label: `resume-play/, 'rresume の2社');
const zero = nums(gate, /resumeSubs\(\{ seeds: \[([\d, ]+)\], spon: 0 \}\)/, 'rresume の0社');
const checks = [
  { name: 'min-play の勇退（gate.mjs の MIN_RETIRE_SEEDS。3つとも）', seeds: nums(gate, /MIN_RETIRE_SEEDS = \[([\d, ]+)\]/, 'MIN_RETIRE_SEEDS'), ok: (p) => p.retired, want: 'all', count: 3 },
  { name: 'save-check の勇退（RETIRE_SEEDS。どれか1つ）', seeds: nums(save, /const RETIRE_SEEDS = \[([\d, ]+)\]/, 'RETIRE_SEEDS'), ok: (p) => p.retired, want: 'any', count: 3 },
];

let bad = 0;
for (const c of checks) {
  const good = (seed) => c.ok(play(seed, true));
  const rows = c.seeds.map((seed) => {
    const p = play(seed, true);
    return `${seed}${good(seed) ? ' ok' : ' NG'}（${p.years}年${p.retired ? '・勇退' : ''}）`;
  });
  const hits = c.seeds.filter(good).length;
  const pass = c.want === 'all' ? hits === c.seeds.length : hits > 0;
  if (!pass) bad += 1;
  console.log(`${pass ? '合格' : '外れ'}  ${c.name}：${rows.join('、')}`);
  if (find) {
    const found = [];
    for (let seed = 1; seed <= MAX && found.length < c.count + 3; seed += 1) if (good(seed)) found.push(seed);
    console.log(`      候補：${found.join(', ') || `seed 1〜${MAX} にない`}`);
  }
}
// resume-play の5シードで、式の __WANT__ の画面にひととおり出会うか（2社の3つと0社の2つを合わせる。いまは2社と0社で通り道は同じ）
const wantText = gate.match(/const WANT_SCREENS = "\[([^\]]+)\]"/);
if (!wantText) throw new Error('WANT_SCREENS が読めない（道具の正規表現を直す）');
const want = wantText[1].split(',').map((x) => x.replace(/'/g, '').trim()).filter((x) => x !== 'title');
const seen = new Set([...two, ...zero].flatMap((s) => [...play(s, false).screens]));
const miss = want.filter((s) => !seen.has(s));
if (miss.length) bad += 1;
console.log(`${miss.length ? '外れ' : '合格'}  resume-play の5シードで出会う画面：出会わない ${miss.join(',') || 'なし'}`);
process.exit(bad ? 1 : 0);
