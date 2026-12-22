'use strict';
// エンジンの全 phase に画面があり、遊んでいるときの道に「仮の進め方」が戻っていないことを見る
// （宿題 H-031。回119 の qa の指摘。T-210 で作り直した。持ち主：qa）。
//
// 前の形（T-209 まで）：phase が「画面の登録」か「仮の進め方（src/ui/app.js の PROVISIONAL）」のどちらかで覆われているかを見ていた。
// T-210（完了条件4、UC7）で仮の進め方はなくなった。いまの形は、それを見張る：
//   1. 全 phase に画面が登録されている（仮の進め方で逃げられない。画面のない phase は、遊ぶと例外で止まる）
//   2. PROVISIONAL・provisionalPhases が src/ui/ のどこにも戻っていない
//   3. Dopa.sim は、見本の作り方の3か所の関数の中だけ（app.js の autoStep、screen-show.js の driveWith、screen-incident.js の drivePolicy）
//   4. 遊ぶ道（ui.route・ui.run・ui.act、year の tick・schedule、show の tickShow・scheduleShow）から、
//      Dopa.sim と見本の作り方（autoStep・ui.drive・ui.findSeed・driveWith・drivePolicy）に入らない。ui.route は操作を出さない
//   5. 画面の名前が phase の名前と同じ（title だけは phase ではない）で、同じ名前が2回登録されていない
// 正は docs/api.md 4節の phase の一覧。エンジンを実際に遊ばせて出会った phase とも突き合わせる（実装に合わせて期待を決めない）。
// コメントは見ない（コードだけを見る）。関数の範囲は { } の対応で切り出す。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadEngine, ROOT } = require('../helpers/engine');

// docs/api.md 4節の phase（タイトルは phase ではない）。企画書16.1（D-073）で train（育成スピン）はなくなった（docs/api.md 12.1。4節の表への写しは PM の回413）。
// 企画書16.2 の声がけ会議（booking。docs/api.md 12.2。T-703）を足した（画面は T-709）
const PHASES = ['year', 'budget', 'plan', 'sponsor', 'booking', 'news', 'offer', 'stage', 'guest', 'cut', 'announce', 'trouble', 'order', 'show', 'result', 'ending'];

const uiDir = path.join(ROOT, 'src', 'ui');
const uiFiles = fs.readdirSync(uiDir).filter((f) => f.endsWith('.js')).sort();

// 行コメント（// …）と複数行コメント（/* … */）を、文字の位置を変えずに空白へ替える（文字列の中は残す）
function stripComments(src) {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    const d = src[i + 1];
    if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      out += src.slice(i, j + 1);
      i = j + 1;
    } else if (c === '/' && d === '/') {
      while (i < src.length && src[i] !== '\n') { out += ' '; i++; }
    } else if (c === '/' && d === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end < 0 ? src.length : end + 2;
      out += src.slice(i, stop).replace(/[^\n]/g, ' ');
      i = stop;
    } else {
      out += c;
      i++;
    }
  }
  return out;
}

const code = {};
for (const f of uiFiles) code[f] = stripComments(fs.readFileSync(path.join(uiDir, f), 'utf8'));

// 見出し（headerRe）の次の { から対応する } までの範囲 [始め, 終わり) を返す。文字列の中の括弧は数えない
function functionRange(file, headerRe) {
  const src = code[file];
  const m = headerRe.exec(src);
  assert.ok(m, `${file} に ${headerRe} がない（関数の名前が変わったなら、このテストの表を直す）`);
  const open = src.indexOf('{', m.index + m[0].length);
  assert.ok(open >= 0, `${file}: ${headerRe} の本文の { がない`);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === "'" || c === '"' || c === '`') {
      i++;
      while (i < src.length && src[i] !== c && src[i] !== '\n') i += src[i] === '\\' ? 2 : 1;
    } else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return [m.index, i + 1];
  }
  assert.fail(`${file}: ${headerRe} の本文の } が見つからない`);
}

const body = (file, headerRe) => { const [a, b] = functionRange(file, headerRe); return code[file].slice(a, b); };

// 見本の作り方（Dopa.sim を使ってよい3か所）
const PRESET_FUNCS = [
  { file: 'app.js', re: /function autoStep\s*\(/ },
  { file: 'screen-show.js', re: /function driveWith\s*\(/ },
  { file: 'screen-incident.js', re: /function drivePolicy\s*\(/ },
];

// 遊ぶ道（人が押す・タイマーが進める道）
const PLAY_FUNCS = [
  { file: 'app.js', re: /ui\.route\s*=\s*function/ },
  { file: 'app.js', re: /ui\.run\s*=\s*function/ },
  { file: 'app.js', re: /ui\.act\s*=\s*function/ },
  { file: 'screen-year.js', re: /function schedule\s*\(/ },
  { file: 'screen-year.js', re: /function tick\s*\(/ },
  { file: 'screen-show.js', re: /function scheduleShow\s*\(/ },
  { file: 'screen-show.js', re: /function tickShow\s*\(/ },
];

// 遊ぶ道から入ってはいけないもの：Dopa.sim と、見本の作り方
const SIM_RE = /\bDopa\s*\.\s*sim\b|\bsim\s*\.\s*decide\b/;
const PRESET_CALL_RE = /\bautoStep\s*\(|\bui\.drive\s*\(|\bui\.findSeed\s*\(|\bdriveWith\s*\(|\bdrivePolicy\s*\(/;

function registeredScreens() {
  const names = [];
  for (const f of uiFiles) if (/^screen-.*\.js$/.test(f)) for (const m of code[f].matchAll(/ui\.defineScreen\(\s*'([a-z]+)'/g)) names.push(m[1]);
  return names;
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

test('全 phase に画面が登録されている。画面の名前は phase と同じで、2回登録されていない（H-031）', () => {
  const screens = registeredScreens();
  assert.deepEqual(PHASES.filter((p) => !screens.includes(p)), [], '画面のない phase がある（遊ぶと「画面のない phase です」で止まる）');
  assert.deepEqual(screens.filter((s) => s !== 'title' && !PHASES.includes(s)), [], '画面の名前が phase の名前と違う');
  assert.ok(screens.includes('title'), 'title の画面がない');
  assert.equal(new Set(screens).size, screens.length, '同じ名前の画面が2回登録されている');
});

test('仮の進め方（PROVISIONAL）が src/ui/ に戻っていない（T-210 完了条件4）', () => {
  const found = [];
  for (const f of uiFiles) if (/PROVISIONAL|provisionalPhases/i.test(code[f])) found.push(f);
  assert.deepEqual(found, [], '仮の進め方の名前が残っている（T-210 でなくした。画面を作って替える）');
});

test('Dopa.sim は、見本の作り方の3か所（autoStep・driveWith・drivePolicy）の中だけ（T-210 完了条件4）', () => {
  const allowed = {};
  for (const p of PRESET_FUNCS) (allowed[p.file] = allowed[p.file] || []).push(functionRange(p.file, p.re));
  const outside = [];
  for (const f of uiFiles) {
    for (const m of code[f].matchAll(new RegExp(SIM_RE.source, 'g'))) {
      const inside = (allowed[f] || []).some(([a, b]) => m.index >= a && m.index < b);
      if (!inside) outside.push(`${f}:${code[f].slice(0, m.index).split('\n').length}`);
    }
  }
  assert.deepEqual(outside, [], 'Dopa.sim が、見本の作り方の外（遊ぶ道かもしれない）にある');
  // 見本の作り方の側は、まだ Dopa.sim を使っている（表の関数名が変わって、何も見張らなくなるのを止める）
  for (const p of PRESET_FUNCS) assert.match(body(p.file, p.re), SIM_RE, `${p.file} の ${p.re} が Dopa.sim を使っていない（表が古い。関数の名前を確かめる）`);
});

test('遊ぶ道は、Dopa.sim と見本の作り方に入らない。ui.route は操作を出さない（T-210 完了条件4・UC7）', () => {
  for (const p of PLAY_FUNCS) {
    const b = body(p.file, p.re);
    assert.doesNotMatch(b, SIM_RE, `${p.file} の ${p.re} が Dopa.sim を使っている（遊ぶ道に仮の進め方が戻っている）`);
    assert.doesNotMatch(b, PRESET_CALL_RE, `${p.file} の ${p.re} が見本の作り方（autoStep・ui.drive など）を呼んでいる`);
  }
  // 見本の作り方は、遊ぶ道の関数の中にない（上の検査が空振りしないよう、本体が切り出せていることも見る）
  const route = body('app.js', /ui\.route\s*=\s*function/);
  assert.doesNotMatch(route, /\bui\.act\s*\(|\bui\.run\s*\(|Dopa\.engine\.apply\s*\(/, 'ui.route が操作を出している（T-210 から、route は画面を切りかえるだけ）');
  assert.match(route, /throw\b/, 'ui.route が、画面のない phase で例外を投げない（黙って別の phase へ進める形になっていないか）');
});

test('エンジンを遊ばせて出会う phase が、一覧（api.md 4節）と同じ', () => {
  const seen = playedPhases();
  assert.deepEqual([...seen].filter((p) => !PHASES.includes(p)).sort(), [], '一覧にない phase が出た');
  assert.deepEqual(PHASES.filter((p) => !seen.has(p)), [], '遊んでも出会わない phase がある（一覧か遊ばせ方が違う）');
});
