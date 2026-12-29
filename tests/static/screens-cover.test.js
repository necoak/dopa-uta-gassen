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
//   4. 遊ぶ道（ui.route・ui.run・ui.act、year の tick・schedule・stepOn、show の tickShow・scheduleShow、抽選の画面の押す所と演出（T-808）、
//      タイトルの「はじめる」「続きから」、結果の「次の年へ」「勇退する」）から、Dopa.sim と見本の作り方に入らない。ui.route は操作を出さない
//   5. 見本の道具（ui.drive・ui.findSeed・ui.openAt・ui.presetAt・autoStep）と、それを使う下ごしらえの関数は、見本の作り方
//      （presets・open・下の HELPERS の表）の中からだけ呼ぶ。遊ぶ state と config を書き替える下ごしらえが src/ui/ にない
//      （T-803 の「目標を下げる下ごしらえ ui.withEasyTarget」は T-807 でなくなった。戻ったら落ちる）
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
  // T-807：抽選の5つの画面で人が押す所
  { file: 'screen-draw.js', re: /function tap\s*\(/ },
  { file: 'screen-draw.js', re: /function doing\s*\(/ },
  { file: 'screen-draw.js', re: /function foot\s*\(/ },
  { file: 'screen-draw.js', re: /function reButton\s*\(/ },
  { file: 'screen-draw.js', re: /function castRow\s*\(/ },
  { file: 'screen-draw.js', re: /function render\s*\(/ },
  // T-808：抽選の演出（始める・描く・終える・取りやめる・裏に回した）と、回っている画面・結果への描き直し
  { file: 'draw.js', re: /function startPlay\s*\(/ },
  { file: 'draw.js', re: /function paintPlay\s*\(/ },
  { file: 'draw.js', re: /function finishPlay\s*\(/ },
  { file: 'draw.js', re: /function cancelPlay\s*\(/ },
  { file: 'draw.js', re: /function hidePlay\s*\(/ },
  { file: 'screen-draw.js', re: /function playScreen\s*\(/ },
  { file: 'screen-draw.js', re: /function reveal\s*\(/ },
  // T-809：歌手の8連と1行の引き直し（玉のめくり・1組のカットイン・開く）と、ルーレットの回り方
  { file: 'draw.js', re: /function flip\s*\(/ },
  { file: 'draw.js', re: /function flipFrame\s*\(/ },
  { file: 'screen-draw.js', re: /function castPlay\s*\(/ },
  { file: 'screen-draw.js', re: /function openPod\s*\(/ },
  { file: 'screen-draw.js', re: /function castCut\s*\(/ },
  { file: 'screen-draw.js', re: /function wheelPlay\s*\(/ },
  // T-810：司会の演出・演出とゲストの3連（共通のめくり flipPlay、札を開く openTile）と、音の切りかえ
  { file: 'screen-draw.js', re: /function flipPlay\s*\(/ },
  { file: 'screen-draw.js', re: /function hostPlay\s*\(/ },
  { file: 'screen-draw.js', re: /function stagePlay\s*\(/ },
  { file: 'screen-draw.js', re: /function openTile\s*\(/ },
  { file: 'screen-draw.js', re: /function veilGacha\s*\(/ },
  { file: 'draw.js', re: /function soundButton\s*\(/ },
  // T-818・T-819：結果を伏せる view、券の帯（使ったあとの枚数・ふえた券と理由・足りない理由）、ひと言、当たりの行と残りの一覧
  { file: 'screen-draw.js', re: /function veil\s*\(/ },
  { file: 'screen-draw.js', re: /function veilDraw\s*\(/ },
  { file: 'screen-draw.js', re: /function unhit\s*\(/ },
  { file: 'screen-draw.js', re: /function gainOf\s*\(/ },
  { file: 'screen-draw.js', re: /function costText\s*\(/ },
  // D-132 (3)：1つずつ引き直す抽選の、帯の「使ったあとの枚数」と、その前の字
  { file: 'screen-draw.js', re: /function bandUse\s*\(/ },
  { file: 'screen-draw.js', re: /function bandNote\s*\(/ },
  { file: 'screen-draw.js', re: /function stay\s*\(/ },
  { file: 'screen-draw.js', re: /function hostBody\s*\(/ },
  { file: 'screen-draw.js', re: /function tilesBody\s*\(/ },
  { file: 'draw.js', re: /function tickets\s*\(/ },
  { file: 'draw.js', re: /function luck\s*\(/ },
  { file: 'draw.js', re: /function verdict\s*\(/ },
  { file: 'draw.js', re: /function optionList\s*\(/ },
  // タイトルと結果で人が押す所
  { file: 'screen-title.js', re: /function start\s*\(/ },
  { file: 'screen-title.js', re: /function restart\s*\(/ },
  { file: 'screen-title.js', re: /function resumeFrom\s*\(/ },
  { file: 'screen-result.js', re: /function nextYearRow\s*\(/ },
  { file: 'screen-result.js', re: /function retireButton\s*\(/ },
];

// 見本の道具（定義もここ）と、presets・open から呼ぶ下ごしらえの関数。name は呼び出しを見張る名前（定義の行は数えない）
const HELPERS = [
  { file: 'app.js', re: /ui\.drive\s*=\s*function/ },
  { file: 'app.js', re: /ui\.findSeed\s*=\s*function/ },
  { file: 'app.js', re: /ui\.openAt\s*=\s*function/ },
  { file: 'app.js', re: /ui\.presetAt\s*=\s*function/ },
  { file: 'app.js', re: /function autoStep\s*\(/ },
  { file: 'screen-draw.js', re: /function made\s*\(/, name: 'made' },
  { file: 'screen-result.js', re: /function resultWhere\s*\(/, name: 'resultWhere' },
  { file: 'screen-result.js', re: /function presetRecord\s*\(/, name: 'presetRecord' },
  { file: 'screen-result.js', re: /function sameAsNow\s*\(/, name: 'sameAsNow' },
  { file: 'screen-result.js', re: /function openFired\s*\(/, name: 'openFired' },
  { file: 'screen-show.js', re: /function openShow\s*\(/, name: 'openShow' },
  { file: 'screen-title.js', re: /function withBest\s*\(/, name: 'withBest' },
  { file: 'screen-year.js', re: /function preset\s*\(/, name: 'preset' },
  { file: 'screen-year.js', re: /function flashPreset\s*\(/, name: 'flashPreset' },
  { file: 'screen-year.js', call: /var dailyPreset\s*=\s*preset\(/ }, // 読み込みのときに、見本の関数を1つ作るだけ（遊ぶ道ではない）
];
const TOOL_RE = /\bui\s*\.\s*(?:drive|findSeed|openAt|presetAt|drawFrozen)\s*\(|\bautoStep\s*\(/g; // drawFrozen（T-808）：回っている静止画で止める
// 検査用の1枚にだけ入るファイル（自己テストは state を作り替えて元に戻す）は、書き替えの見張りから外す
const shipped = uiFiles.filter((f) => !/^selftest/.test(f));

// 遊ぶ道から入ってはいけないもの：Dopa.sim と、見本の作り方
const SIM_RE = /\bDopa\s*\.\s*sim\b|\bsim\s*\.\s*decide\b/;
const PRESET_CALL_RE = /\bautoStep\s*\(|\bui\s*\.\s*(?:drive|findSeed|openAt|presetAt|newGame|drawFrozen)\s*\(|\b(?:made|resultWhere|presetRecord|sameAsNow|openFired|openShow|withBest|flashPreset)\s*\(/;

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

// 見本の作り方の範囲：presets: { … }、open: function … / open: ui.openAt(…)、HELPERS の関数
function presetRanges(file) {
  const out = [];
  for (const re of [/\bpresets\s*:/g, /\bopen\s*:\s*function[^)]*\)/g]) {
    for (const m of code[file].matchAll(re)) out.push(braceRange(file, m.index, m[0].length, re));
  }
  for (const m of code[file].matchAll(/\bopen\s*:\s*(?:ui\.openAt\([^)]*\)|openShow\b)/g)) out.push([m.index, m.index + m[0].length]);
  for (const h of HELPERS) {
    if (h.file !== file) continue;
    if (h.call) { const m = h.call.exec(code[file]); assert.ok(m, `${file} に ${h.call} がない`); out.push([m.index, m.index + m[0].length]); } else out.push(functionRange(h.file, h.re));
  }
  return out;
}

test('見本の道具と下ごしらえの関数は、見本の作り方（presets・open・下ごしらえの関数）の中からだけ呼ぶ（T-803・T-807）', () => {
  const names = HELPERS.filter((h) => h.name).map((h) => h.name);
  const outside = [];
  let calls = 0;
  for (const f of uiFiles.filter((x) => !/^selftest/.test(x))) {
    const ranges = presetRanges(f);
    const res = [TOOL_RE];
    // 下ごしらえの関数は、同じファイルの中からしか呼べない（定義の行は範囲の中）
    for (const h of HELPERS) if (h.file === f && h.name) res.push(new RegExp(`(?<!\\bfunction )(?<![.\\w])${h.name}\\s*\\(`, 'g'));
    for (const re of res) {
      for (const m of code[f].matchAll(re)) {
        calls += 1;
        if (!ranges.some(([a, b]) => m.index >= a && m.index < b)) outside.push(`${f}:${code[f].slice(0, m.index).split('\n').length} ${m[0]}`);
      }
    }
  }
  assert.deepEqual(outside, [], '見本の道具が、見本の作り方の外（遊ぶ道かもしれない）にある');
  assert.ok(calls >= 10 && names.length >= 6, `見本の道具の呼び出しが ${calls} か所しか見つからない（表か正規表現が古い）`);
});

test('src/ui/ は、遊ぶ state と config を書き替えない（見本の下ごしらえで目標などを下げる形が戻っていない。T-807）', () => {
  const bad = [];
  let assigns = 0;
  const at = (f, m) => `${f}:${code[f].slice(0, m.index).split('\n').length} ${m[0]}`;
  for (const f of shipped) {
    for (const re of [/withEasyTarget|EASY_TARGET|\beasily\s*\(/g, // なくなった下ごしらえ
      /\bapp\s*\.\s*state\s*(?:\.\s*\w+|\[[^\]]*\])+\s*(?:[-+*/]?=)(?!=)/g, // state の中身の書き替え
      /\bapp\s*\.\s*state\s*=\s*Object\.assign/g,
      /\bDopa\s*\.\s*config\s*(?:\.\s*\w+|\[[^\]]*\])+\s*(?:[-+*/]?=)(?!=)/g]) { // 数値の書き替え
      for (const m of code[f].matchAll(re)) bad.push(at(f, m));
    }
    for (const m of code[f].matchAll(/\bapp\s*\.\s*state\s*=(?!=)\s*([^;\n]*)/g)) {
      assigns += 1;
      // state を作る・進めるのは app.js だけ。ほかのファイルは捨てる（null）だけ
      if (f !== 'app.js' && m[1].trim() !== 'null') bad.push(at(f, m));
    }
  }
  assert.deepEqual(bad, [], '遊ぶ state か config を書き替える所がある');
  assert.ok(assigns >= 4, `app.state の代入が ${assigns} か所しか見つからない（書き方が変わったなら、この見張りを直す）`);
});
