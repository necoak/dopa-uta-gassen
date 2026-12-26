// docs/qa/find-seeds.mjs（qa。T-724）。画面の通しプレイの式（min-play・resume-play・save-check）で使うシードの候補を、エンジンだけで探す道具。
//
// なぜ要るか：エンジンの数値や乱数の通り道が変わると、「勇退できる」「ケチ進行を通る」「1年目に好調の知らせ」などのシードが黙って外れる。
// 式のいくつかは外れると不合格になる（min-play の勇退・save-check の m4・m11）が、resume-play のケチ進行と min-play の好調は、外れても合格のまま確かめが空になる。
// 値が決まったあと（バランス調整のあと）は、この道具で全部のシードを確かめ直す。
//
// 使い方：
//   node docs/qa/find-seeds.mjs              いま gate.mjs・save-check.tpl.js に書いてあるシードが、条件を満たすかを表にする（満たさなければ終了コード 1）
//   node docs/qa/find-seeds.mjs --find       条件ごとに、満たすシードの候補を小さい順に出す
//   --max N（候補を探す上限。既定 1200）
//
// 通し方は「画面の主ボタンだけを押す」（式の最少の操作）をエンジンの操作に読み替えたもの：
//   plan・sponsor・booking・stage はおすすめのまま proceed、offer は おまかせ → proceed、cut は おまかせで削る、trouble は枠を詰める、guest は見送る、
//   result は（勇退の回なら勇退を選べるときに勇退）次の年へ／結果カードへ。2社の回は、開いたときの選びが2社に足りなければ足す。0社の回は足さない（おすすめのまま）。
// **読み替えなので、候補は最後に式で回して確かめる**（式が不合格にしないもの＝ケチ進行・好調は、式の出力の「出会わない」と年ごとの画面の印で見る）。
// 手順：
//   1. node docs/qa/find-seeds.mjs           … 外れているものがあるかを見る
//   2. node docs/qa/find-seeds.mjs --find    … 外れた条件の候補を取る
//   3. tools/gate.mjs（MIN_RETIRE_SEEDS・rmin の好調の [..]・rresume の2社と0社）、docs/qa/save-check.tpl.js の RETIRE_SEEDS を直し、
//      tests/static/gate.test.js の同じ数（rresume のシード）を合わせる
//   4. node tools/gate.mjs --only build,save,rmin,rresume で、式が合格し、ケチ進行（cut）が「出会わない」に出ないことを見る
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

function primary(state, acts, retire) {
  const by = (...types) => {
    for (const t of types) {
      const a = acts.find((x) => x.type === t);
      if (a) return a;
    }
    return null;
  };
  switch (state.phase) {
    case 'offer': return by('proceed', 'autoOffer');
    case 'cut': return by('proceed', 'autoCut', 'cut');
    case 'trouble': return by('shrink', 'substitute');
    case 'guest': return by('passGuest');
    case 'result': return (retire && by('retire')) || by('nextYear', 'toEnding');
    default: return by('spinBudget', 'proceed', 'advance', 'perform', 'finish') || acts[0];
  }
}

// seed の通しプレイ：{ years, retired, cuts（ケチ進行を通った年の数）, screens（出会った phase）, boom1（1年目に好調の知らせ） }
const cache = new Map();
function play(seed, spon, retire, search) {
  const key = `${seed}:${spon}:${retire}:${!!search}`;
  if (cache.has(key)) return cache.get(key);
  let s = E.create({ seed });
  const out = { years: 0, retired: false, cuts: 0, screens: new Set(), boom1: false };
  let lastPhase = '';
  for (let i = 0; i < 40000; i += 1) {
    const acts = E.actions(s);
    if (!acts.length) break;
    out.screens.add(s.phase);
    if (s.phase === 'cut' && lastPhase !== 'cut') out.cuts += 1;
    if (s.phase === 'news' && s.year === 1 && s.news && s.news.kind === 'boom') out.boom1 = true;
    if (s.phase === 'result' && lastPhase !== 'result') out.years += 1;
    lastPhase = s.phase;
    let a = null;
    if (s.phase === 'sponsor' && spon) {
      const v = E.view(s).sponsor;
      if (v.options.filter((o) => o.picked).length < spon) {
        const next = v.options.find((o) => !o.picked && acts.some((x) => x.type === 'toggleSponsor' && x.sponsor === o.id));
        if (next) a = { type: 'toggleSponsor', sponsor: next.id };
      }
    }
    // 「代わりを探す」を押す回（min-play の __SEARCH__ = 1）：不祥事の知らせで探せるときは、先に1回だけ探す（乱数の通り道が変わる）
    if (s.phase === 'news' && search) a = acts.find((x) => x.type === 'searchSponsor') || null;
    a = a || primary(s, acts, retire);
    const r = E.apply(s, a);
    if (r.events.some((e) => e.type === 'rejected')) throw new Error(`seed ${seed} ${s.phase} ${a.type} が断られた`);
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
  // 2社・勇退のシードは、ふつうの回と、止める形・代わりを探す回（__SEARCH__ = 1）の両方で勇退に着くこと
  { name: 'min-play の勇退（gate.mjs の MIN_RETIRE_SEEDS。3つとも。代わりを探す形でも）', seeds: nums(gate, /MIN_RETIRE_SEEDS = \[([\d, ]+)\]/, 'MIN_RETIRE_SEEDS'), spon: 2, retire: true, both: true, ok: (p) => p.retired, want: 'all', count: 3 },
  { name: 'save-check の勇退（RETIRE_SEEDS。どれか1つ）', seeds: nums(save, /const RETIRE_SEEDS = \[([\d, ]+)\]/, 'RETIRE_SEEDS'), spon: 2, retire: true, ok: (p) => p.retired, want: 'any', count: 3 },
  { name: 'min-play 本物のタイマー（1年目に好調の知らせ。2社）', seeds: nums(gate, /minSubs\(\{ seeds: \[([\d, ]+)\], spon: 2, timer: 1 \}\)/, 'タイマーの回'), spon: 2, retire: false, ok: (p) => p.boom1, want: 'all', count: 2 },
  { name: 'resume-play の2社（ケチ進行を通る）', seeds: two, spon: 2, retire: false, ok: (p) => p.cuts > 0, want: 'all', count: 3 },
  { name: 'resume-play の0社（ケチ進行を通る）', seeds: zero, spon: 0, retire: false, ok: (p) => p.cuts > 0, want: 'all', count: 2 },
];

let bad = 0;
for (const c of checks) {
  const good = (seed) => c.ok(play(seed, c.spon, c.retire)) && (!c.both || c.ok(play(seed, c.spon, c.retire, true)));
  const rows = c.seeds.map((seed) => {
    const p = play(seed, c.spon, c.retire);
    return `${seed}${good(seed) ? ' ok' : ' NG'}（${p.years}年・ケチ進行 ${p.cuts}${p.retired ? '・勇退' : ''}${p.boom1 ? '・好調' : ''}）`;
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
// resume-play の5シードで、式の __WANT__ の画面にひととおり出会うか（2社の3つと0社の2つを合わせる）
const want = ['year', 'budget', 'plan', 'sponsor', 'booking', 'news', 'offer', 'stage', 'guest', 'cut', 'announce', 'trouble', 'order', 'show', 'result', 'ending'];
const seen = new Set([...two.flatMap((s) => [...play(s, 2, false).screens]), ...zero.flatMap((s) => [...play(s, 0, false).screens]), ...['ending']]);
const miss = want.filter((s) => !seen.has(s));
if (miss.length) bad += 1;
console.log(`${miss.length ? '外れ' : '合格'}  resume-play の5シードで出会う画面：出会わない ${miss.join(',') || 'なし'}`);
process.exit(bad ? 1 : 0);
