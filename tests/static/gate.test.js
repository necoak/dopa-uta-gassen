'use strict';
// tools/gate.mjs が、バランスの「未測定」（tools/sim.mjs の終了コード 3）を合格と書かないことを見張る（T-007。持ち主：qa）。
//
// 本物の gate を、一時のディレクトリに置いた偽の tools/sim.mjs と一緒に回す（gate は自分のあるディレクトリの1つ上を root にする）。
// 偽の sim は、決めた出力と終了コードを返すだけ。`--only sim` なので、ビルドもテストも回さない（このテスト自身を回し直さない）。
// 数字と言葉の正は、docs/api.md 9.5節「tools/sim.mjs の出力の約束」と docs/backlog.md の T-007 の完了条件。
//
// gate を「終了コード3を合格と書く」形（status === 0 のときだけでなく 3 も合格に数える）に戻すと、ここが落ちる。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');

const UNMEASURED_OUT = [
  'ドパ歌 バランス検証',
  '| I1 | 出場者の誰かが降板する年の割合 | 20〜40% | エンジンに Dopa.sim.playRun がない | 未測定 |',
  '',
  '未測定の理由: エンジンに Dopa.sim.playRun がない（docs/api.md 9.5節。M1 で作る）',
  '結果: 0/5 合格（未測定 5：I1〜I5）',
].join('\n');

// 偽の sim を置いた作業場所で gate を回す。{ status, out, json }
function runGate(simExit, simOut, extra = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopa-gate-'));
  try {
    fs.mkdirSync(path.join(dir, 'tools'));
    fs.copyFileSync(path.join(ROOT, 'tools', 'gate.mjs'), path.join(dir, 'tools', 'gate.mjs'));
    fs.writeFileSync(path.join(dir, 'tools', 'sim.mjs'), `console.log(${JSON.stringify(simOut)});\nprocess.exit(${simExit});\n`);
    const jsonRel = 'out.json';
    const r = spawnSync(process.execPath, [path.join(dir, 'tools', 'gate.mjs'), '--only', 'sim', '--json', jsonRel, ...extra], { cwd: dir, encoding: 'utf8' });
    const jsonFile = path.join(dir, jsonRel);
    return { status: r.status, out: `${r.stdout}${r.stderr}`, json: fs.existsSync(jsonFile) ? JSON.parse(fs.readFileSync(jsonFile, 'utf8')) : null };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const simRow = (out) => out.split('\n').find((l) => l.startsWith('| バランス |')) || '';

test('gate：sim が終了コード3（未測定）のとき、バランスの行は「未測定」で、「合格」と書かない', () => {
  const g = runGate(3, UNMEASURED_OUT);
  const row = simRow(g.out);
  assert.ok(row, `表にバランスの行がない\n${g.out}`);
  const cells = row.split('|').map((c) => c.trim());
  assert.equal(cells[3], '未測定', `判定の列が「未測定」でない: ${cells[3]}`);
  assert.doesNotMatch(cells[3], /合格/, '判定の列に「合格」がある');
});

test('gate：未測定は「回していないもの」に、番号と理由つきで出る', () => {
  const g = runGate(3, UNMEASURED_OUT);
  assert.match(g.out, /回していないもの：バランス：I1〜I5 は未測定（エンジンに Dopa\.sim\.playRun がない/, `「回していないもの」に未測定の番号と理由がない\n${g.out}`);
  assert.deepEqual(g.json.notRun.filter((n) => /^バランス：/.test(n)).length, 1);
});

test('gate：最後の「結果:」の行は、未測定を合格に数えない', () => {
  const g = runGate(3, UNMEASURED_OUT);
  const last = g.out.split('\n').filter((l) => l.startsWith('結果:')).pop();
  assert.ok(last, '「結果:」の行がない');
  assert.doesNotMatch(last, /すべて合格/, `未測定があるのに「すべて合格」と書いた: ${last}`);
  assert.match(last, /合格 0件/, last);
  assert.match(last, /未測定 1件/, last);
});

test('gate：--json でも、未測定の行は合格の行と区別できる（verdict と ok）', () => {
  const g = runGate(3, UNMEASURED_OUT);
  const row = g.json.results.find((r) => r.key === 'sim');
  assert.equal(row.verdict, 'unmeasured');
  assert.equal(row.ok, false, '未測定の行が ok: true になっている');
  assert.equal(g.json.allPass, false, '未測定があるのに allPass が true');
  assert.equal(g.json.ok, true, '未測定だけなら、不合格はない（ok は不合格がないこと）');
});

test('gate：終了コードは、未測定だけなら 0', () => {
  assert.equal(runGate(3, UNMEASURED_OUT).status, 0);
});

test('gate：sim が 0 なら「合格」、1 なら「不合格」で、終了コードは 0 と 1（いままでと同じ）', () => {
  const pass = runGate(0, '結果: 5/5 合格');
  assert.equal(simRow(pass.out).split('|')[3].trim(), '合格');
  assert.equal(pass.json.results[0].verdict, 'pass');
  assert.equal(pass.json.allPass, true);
  assert.equal(pass.status, 0);
  assert.match(pass.out.split('\n').filter((l) => l.startsWith('結果:')).pop(), /すべて合格/);

  const fail = runGate(1, '結果: 3/5 合格');
  assert.match(simRow(fail.out).split('|')[3], /不合格/);
  assert.equal(fail.json.results[0].verdict, 'fail');
  assert.equal(fail.json.ok, false);
  assert.equal(fail.status, 1);
});

test('gate：sim が 2（道具の失敗）なら不合格で、終了コードは 1', () => {
  const g = runGate(2, '道具の失敗');
  assert.match(simRow(g.out).split('|')[3], /不合格/);
  assert.equal(g.status, 1);
});

test('gate：理由や番号が出力から読めなくても、未測定とは必ず出す（合格に倒さない）', () => {
  const g = runGate(3, '結果: 0/5 合格');
  assert.equal(simRow(g.out).split('|')[3].trim(), '未測定');
  assert.match(g.out, /回していないもの：バランス：.+は未測定（.+）/);
  assert.equal(g.status, 0);
});

// ---- M4 の終わりに足した段（回220。H-050 (1)・H-051 (1)・H-054 (3)）：long（名前の長い見本を幅320で）と save（save-check の式）----
// 本物の gate を、偽の tools/shot.mjs と一緒に回す。偽の shot は、受け取った引数を出力して、決めた終了コードで終わる。
// 段を外す・引数を変える（--name long や --sizes 320x568 を落とす、式のファイルを替える）・失敗を合格と書く、と落ちる。
function runGateWithShot(only, shotExit) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopa-gate-shot-'));
  try {
    fs.mkdirSync(path.join(dir, 'tools'));
    fs.copyFileSync(path.join(ROOT, 'tools', 'gate.mjs'), path.join(dir, 'tools', 'gate.mjs'));
    fs.writeFileSync(path.join(dir, 'tools', 'shot.mjs'), `console.log('ARGV ' + JSON.stringify(process.argv.slice(2)));\nconsole.log('1枚を撮影（0.1秒、動きを減らす設定: reduce）');\nconsole.log(${shotExit === 0 ? "'結果: すべて合格'" : "'結果: 問題あり（1件）'"});\nprocess.exit(${shotExit});\n`);
    const r = spawnSync(process.execPath, [path.join(dir, 'tools', 'gate.mjs'), '--only', only, '--json', 'out.json'], { cwd: dir, encoding: 'utf8' });
    const jsonFile = path.join(dir, 'out.json');
    return { status: r.status, out: `${r.stdout}${r.stderr}`, json: fs.existsSync(jsonFile) ? JSON.parse(fs.readFileSync(jsonFile, 'utf8')) : null };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const rowOf = (out, name) => out.split('\n').find((l) => l.startsWith(`| ${name}`)) || '';

test('gate：long の段は `--name long --sizes 320x568` で shot を回し、合格なら「合格」', () => {
  const g = runGateWithShot('long', 0);
  const row = rowOf(g.out, '画面（長い名前・幅320）');
  assert.ok(row, `表に long の行がない\n${g.out}`);
  assert.equal(row.split('|')[3].trim(), '合格', row);
  assert.equal(g.status, 0);
  assert.equal(g.json.results[0].key, 'long');
});

test('gate：long の段が shot の不合格（終了コード1）を「不合格」と書き、終了コードは 1', () => {
  const g = runGateWithShot('long', 1);
  assert.match(rowOf(g.out, '画面（長い名前・幅320）').split('|')[3], /不合格/);
  assert.equal(g.status, 1);
  assert.equal(g.json.results[0].verdict, 'fail');
  assert.equal(g.json.ok, false);
});

test('gate：save の段が shot の不合格を「不合格」と書き、合格なら「合格」', () => {
  const bad = runGateWithShot('save', 1);
  assert.match(rowOf(bad.out, '保存の動き（save-check）').split('|')[3], /不合格/);
  assert.equal(bad.status, 1);
  const good = runGateWithShot('save', 0);
  assert.equal(rowOf(good.out, '保存の動き（save-check）').split('|')[3].trim(), '合格');
  assert.equal(good.status, 0);
});

test('gate：long・save の段が shot に渡す引数（名前の長い見本・幅320、式のファイル）', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopa-gate-argv-'));
  try {
    fs.mkdirSync(path.join(dir, 'tools'));
    fs.copyFileSync(path.join(ROOT, 'tools', 'gate.mjs'), path.join(dir, 'tools', 'gate.mjs'));
    fs.writeFileSync(path.join(dir, 'tools', 'shot.mjs'), `import { appendFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(path.join(dir, 'argv.log'))}, JSON.stringify(process.argv.slice(2)) + '\\n');\nconsole.log('結果: すべて合格');\n`);
    const r = spawnSync(process.execPath, [path.join(dir, 'tools', 'gate.mjs'), '--only', 'long,save'], { cwd: dir, encoding: 'utf8' });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    const lines = fs.readFileSync(path.join(dir, 'argv.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(lines.length, 2, '偽の shot が2回呼ばれていない');
    const [longArgs, saveArgs] = lines;
    assert.deepEqual(longArgs.slice(0, 4), ['--name', 'long', '--sizes', '320x568']);
    assert.ok(longArgs.includes('--out'), 'long の画像を一時の置き場に書く（--out がない。docs/qa/shots の画像を上書きしない）');
    assert.equal(saveArgs[0], 'title');
    assert.ok(saveArgs.includes('--no-presets'));
    assert.equal(saveArgs[saveArgs.indexOf('--eval') + 1], 'docs/qa/save-check.tpl.js');
    assert.equal(saveArgs[saveArgs.indexOf('--sizes') + 1], '390x844');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
