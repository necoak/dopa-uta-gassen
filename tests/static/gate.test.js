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
