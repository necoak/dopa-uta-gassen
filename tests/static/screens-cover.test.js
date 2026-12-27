'use strict';
// エンジンの全 phase に画面があり、遊んでいるときの道に「仮の進め方」と見本用の決め方が戻っていないことを見る
// （宿題 H-031。回119 の qa の指摘。T-210 で作り直した。T-804 で M8 の新しい流れに直した。持ち主：qa）。
//
// 前の形（T-209 まで）：phase が「画面の登録」か「仮の進め方（src/ui/app.js の PROVISIONAL）」のどちらかで覆われているかを見ていた。
// T-210（完了条件4、UC7）で仮の進め方はなくなった。いまの形は、それを見張る：
//   1. 全 phase に画面が登録されている（仮の進め方で逃げられない。画面のない phase は、遊ぶと例外で止まる）。
//      phase の一覧は、エンジンから作る：year・config.events の各キー・result・ending と、エンジンを実際に遊ばせて出会った phase。
//      だから phase が増えて画面がなければ落ちる（抽選の phase を足す T-806〜 でもこのファイルは直さない）
//   2. PROVISIONAL・provisionalPhases が src/ui/ のどこにも戻っていない
//   3. Dopa.sim は、見本の作り方の関数の中だけ（いまは app.js の autoStep だけ）
//   4. 遊ぶ道（ui.route・ui.run・ui.act、year の tick・schedule・stepOn、show の tickShow・scheduleShow）から、
//      Dopa.sim と見本の作り方（autoStep・ui.drive・ui.findSeed・ui.withEasyTarget・easily）に入らない。ui.route は操作を出さない
//   5. 見本の下ごしらえ ui.withEasyTarget（目標を下げる。T-803）は、見本の作り方（定義・easily・presets・open）の中からだけ呼ぶ
//   6. 画面の名前が phase の名前と同じ（title だけは phase ではない）で、同じ名前が2回登録されていない
// コメントは見ない（コードだけを見る）。関数の範囲は { } の対応で切り出す。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadEngine, ROOT } = require('../helpers/engine');
const D = require('../flow/uta-driver.js');

// エンジンから作る phase の一覧（タイトルは phase ではない）。予定のイベントは、キーと同じ名前の phase を開く（docs/api.md 3節・13.1）
const EXPECTED = ['year', ...Array.from(loadEngine().config.events, (e) => e.key), 'result', 'ending'];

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
  const m = headerRe.exec(code[file]);
  assert.ok(m, `${file} に ${headerRe} がない（関数の名前が変わったなら、このテストの表を直す）`);
  return braceRange(file, m.index, m[0].length, headerRe);
}
// at から始まる見出し（長さ len）の次の { から対応する } までの範囲
function braceRange(file, at, len, what) {
  const src = code[file];
  const open = src.indexOf('{', at + len);
  assert.ok(open >= 0, `${file}: ${what} の本文の { がない`);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    const c = src[i];
    if (c === "'" || c === '"' || c === '`') {
      i++;
      while (i < src.length && src[i] !== c && src[i] !== '\n') i += src[i] === '\\' ? 2 : 1;
    } else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return [at, i + 1];
  }
  assert.fail(`${file}: ${what} の本文の } が見つからない`);
}

const body = (file, headerRe) => { const [a, b] = functionRange(file, headerRe); return code[file].slice(a, b); };

// 見本の作り方（Dopa.sim を使ってよい3か所）
const PRESET_FUNCS = [
  { file: 'app.js', re: /function autoStep\s*\(/ },
];

// 遊ぶ道（人が押す・タイマーが進める道）
const PLAY_FUNCS = [
  { file: 'app.js', re: /ui\.route\s*=\s*function/ },
  { file: 'app.js', re: /ui\.run\s*=\s*function/ },
  { file: 'app.js', re: /ui\.act\s*=\s*function/ },
  { file: 'screen-year.js', re: /function schedule\s*\(/ },
  { file: 'screen-year.js', re: /function tick\s*\(/ },
  { file: 'screen-year.js', re: /function stepOn\s*\(/ },
  { file: 'screen-show.js', re: /function scheduleShow\s*\(/ },
  { file: 'screen-show.js', re: /function tickShow\s*\(/ },
];

// 遊ぶ道から入ってはいけないもの：Dopa.sim と、見本の作り方
const SIM_RE = /\bDopa\s*\.\s*sim\b|\bsim\s*\.\s*decide\b/;
const PRESET_CALL_RE = /\bautoStep\s*\(|\bui\.drive\s*\(|\bui\.findSeed\s*\(|\bwithEasyTarget\s*\(|\beasily\s*\(/;

function registeredScreens() {
  const names = [];
  for (const f of uiFiles) if (/^screen-.*\.js$/.test(f)) for (const m of code[f].matchAll(/ui\.defineScreen\(\s*'([a-z]+)'/g)) names.push(m[1]);
  return names;
}

// エンジンを、先へ進む操作を多めにしたでたらめな操作で最後まで遊ばせて、出会った phase を集める。
// 目標を低くして長く続ける足場の回も混ぜる（更迭だけで終わる phase 一覧にならないように）
let played = null;
function playedPhases() {
  if (played) return played;
  const seen = new Set();
  for (const low of [false, true]) {
    const { Dopa, E } = D.load();
    if (low) Object.assign(Dopa.config.producer, { targetStart: 0, targetStep: 0, targetFollow: 0 });
    for (let seed = 1; seed <= 20; seed++) {
      const rnd = D.mulberry32(seed * 7919);
      let state = E.create({ seed });
      for (let n = 0; n < D.STEP_CAP; n++) {
        seen.add(state.phase);
        const acts = E.actions(state);
        if (!acts.length) break;
        state = E.apply(state, D.pickAction(acts, rnd)).state;
      }
    }
  }
  played = seen;
  return played;
}

test('全 phase に画面が登録されている。画面の名前は phase と同じで、2回登録されていない（H-031）', () => {
  const screens = registeredScreens();
  const phases = [...new Set([...EXPECTED, ...playedPhases()])];
  assert.deepEqual(phases.filter((p) => !screens.includes(p)), [], '画面のない phase がある（遊ぶと「画面のない phase です」で止まる）');
  assert.deepEqual(screens.filter((s) => s !== 'title' && !phases.includes(s)), [], '画面の名前が phase の名前と違う（なくなった phase の画面が残っている）');
  assert.ok(screens.includes('title'), 'title の画面がない');
  assert.equal(new Set(screens).size, screens.length, '同じ名前の画面が2回登録されている');
});

test('仮の進め方（PROVISIONAL）が src/ui/ に戻っていない（T-210 完了条件4）', () => {
  const found = [];
  for (const f of uiFiles) if (/PROVISIONAL|provisionalPhases/i.test(code[f])) found.push(f);
  assert.deepEqual(found, [], '仮の進め方の名前が残っている（T-210 でなくした。画面を作って替える）');
});

test('Dopa.sim は、見本の作り方の関数（app.js の autoStep）の中だけ（T-210 完了条件4）', () => {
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

test('エンジンの phase の一覧（year・config.events・result・ending）の phase は、遊ぶと全部出会う', () => {
  const seen = playedPhases();
  assert.deepEqual(EXPECTED.filter((p) => !seen.has(p)), [], '遊んでも出会わない phase がある（config.events か遊ばせ方が違う）');
});

test('見本の下ごしらえ ui.withEasyTarget（目標を下げる）と easily は、見本の作り方（定義・easily・presets・open）の中からだけ呼ぶ（T-803・T-804）', () => {
  // presets: { … } と open: function (…) { … } と function easily(…) の範囲、app.js の定義
  const allowedRanges = (file) => {
    const out = [];
    for (const re of [/\bpresets\s*:/g, /\bopen\s*:\s*function[^)]*\)/g, /function easily\s*\([^)]*\)/g, /ui\.withEasyTarget\s*=\s*function[^)]*\)/g]) {
      for (const m of code[file].matchAll(re)) out.push(braceRange(file, m.index, m[0].length, re));
    }
    return out;
  };
  const outside = [];
  let calls = 0;
  for (const f of uiFiles) {
    const ranges = allowedRanges(f);
    for (const m of code[f].matchAll(/\bwithEasyTarget\b|\beasily\s*\(/g)) {
      calls += 1;
      if (!ranges.some(([a, b]) => m.index >= a && m.index < b)) outside.push(`${f}:${code[f].slice(0, m.index).split('\n').length}`);
    }
  }
  assert.deepEqual(outside, [], '目標を下げる下ごしらえが、見本の作り方の外にある');
  assert.ok(calls >= 2, `withEasyTarget・easily が ${calls} か所（なくなったなら、この見張りを外す）`);
});
