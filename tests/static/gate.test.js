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

// ---- M4 の終わりに足した段（回220。H-050 (1)・H-051 (1)・H-054 (3)）：long（名前の長い見本を幅320と360で）と save（save-check の式）----
// 本物の gate を、偽の tools/shot.mjs と一緒に回す。偽の shot は、受け取った引数を出力して、決めた終了コードで終わる。
// 段を外す・引数を変える（--name long や --sizes 320x568,360x640 を落とす、式のファイルを替える）・失敗を合格と書く、と落ちる。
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

test('gate：long の段は `--name long --sizes 320x568,360x640` で shot を回し、合格なら「合格」', () => {
  const g = runGateWithShot('long', 0);
  const row = rowOf(g.out, '画面（長い名前・幅320と360）');
  assert.ok(row, `表に long の行がない\n${g.out}`);
  assert.equal(row.split('|')[3].trim(), '合格', row);
  assert.equal(g.status, 0);
  assert.equal(g.json.results[0].key, 'long');
});

test('gate：long の段が shot の不合格（終了コード1）を「不合格」と書き、終了コードは 1', () => {
  const g = runGateWithShot('long', 1);
  assert.match(rowOf(g.out, '画面（長い名前・幅320と360）').split('|')[3], /不合格/);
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

test('gate：long・save の段が shot に渡す引数（名前の長い見本・幅320と360、式のファイル）', () => {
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
    assert.deepEqual(longArgs.slice(0, 4), ['--name', 'long', '--sizes', '320x568,360x640']);
    assert.ok(longArgs.includes('--out'), 'long の画像を一時の置き場に書く（--out がない。docs/qa/shots の画像を上書きしない）');
    assert.equal(saveArgs[0], 'title');
    assert.ok(saveArgs.includes('--no-presets'));
    assert.equal(saveArgs[saveArgs.indexOf('--eval') + 1], 'docs/qa/save-check.tpl.js');
    assert.equal(saveArgs[saveArgs.indexOf('--sizes') + 1], '390x844');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

// ---- 総合テスト（--release。T-506。回246）----
// 本物の gate と、偽の tools（build・check・e2e・sim・shot）・偽の tests/flow/uta-play.test.js を置いた作業場所で回す。
// 本物の docs/qa/*.tpl.js（式のひな形）を写して置く：偽の shot が、式の本文から替えた値（MODE・SEEDS・TIMER など）を読んで記録する。
// 偽の shot の振る舞いは環境変数で決める：FAKE_BAD_RE（式の本文にこの正規表現が当たる回だけ）と FAKE_BAD_KIND（ng＝NG の行と終了コード1・ng0＝NG の行だけで終了コード0・skip・none＝結果なし・exit1＝ok の行はあるが終了コード1）。
// 段を外す・並びを変える・式の値を替える・失敗を合格と書く・skip や結果なしを見逃す、と落ちる。
function writeFakeRoot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopa-gate-release-'));
  const w = (rel, text) => {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text);
  };
  fs.mkdirSync(path.join(dir, 'tools'));
  fs.copyFileSync(path.join(ROOT, 'tools', 'gate.mjs'), path.join(dir, 'tools', 'gate.mjs'));
  for (const f of fs.readdirSync(path.join(ROOT, 'docs', 'qa')).filter((n) => n.endsWith('.tpl.js'))) {
    fs.mkdirSync(path.join(dir, 'docs', 'qa'), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'docs', 'qa', f), path.join(dir, 'docs', 'qa', f));
  }
  w('tools/build.mjs', `import { appendFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(path.join(dir, 'build.log'))}, 'build\\n');\nconsole.log('  dist/index.html: 100 バイト（0.1 KB）');\n`);
  w('tools/check.mjs', `console.log('結果: 全1項目に合格');\n`);
  w('tools/e2e.mjs', `console.log('e2e: 偽の環境（回せない）');\nprocess.exit(3);\n`);
  w('tools/sim.mjs', `console.log('結果: 7/7 合格');\n`);
  fs.mkdirSync(path.join(dir, 'tests'));
  fs.copyFileSync(path.join(ROOT, 'tests', 'index.js'), path.join(dir, 'tests', 'index.js')); // テストの段は、この一覧のファイルを回す
  w(
    'tests/flow/uta-play.test.js',
    `const test = require('node:test');
const mode = process.env.FAKE_PLAY || '';
test('偽の通しプレイ', { skip: mode === 'skip' }, () => {
  console.log('uta-play 通常：' + JSON.stringify({ runs: mode === 'ignoreenv' ? 1000 : Number(process.env.UTA_PLAY_RUNS) || 1000 }));
  if (mode === 'fail') throw new Error('わざと落とす');
});
`,
  );
  // 回448：通しプレイは2ファイル（保存の往復を分けた）。片方だけ環境変数が効かない形も見る
  w(
    'tests/flow/uta-play-save.test.js',
    `const test = require('node:test');
const mode = process.env.FAKE_PLAY || '';
test('偽の保存の往復', () => {
  console.log('uta-play 保存の往復：' + JSON.stringify({ runs: mode === 'ignoreenv' || mode === 'ignoresave' ? 1000 : Number(process.env.UTA_PLAY_RUNS) || 1000 }));
  if (mode === 'failsave') throw new Error('わざと落とす');
});
`,
  );
  w(
    'tools/shot.mjs',
    `import { appendFileSync, readFileSync } from 'node:fs';
import vm from 'node:vm';
const a = process.argv.slice(2);
const ef = a.indexOf('--eval') >= 0 ? a[a.indexOf('--eval') + 1] : null;
const text = ef ? readFileSync(ef, 'utf8') : '';
const consts = {};
for (const m of text.matchAll(/\\bconst (SEEDS|SPON|RETIRE|LIVE|STOP|SEARCH|TIMER|EVERY|PART) = ([^;]+);/g)) consts[m[1]] = m[2];
const mode = (text.match(/const MODE = '([^']*)'/) || [])[1] || null;
let syntax = true;
try { new vm.Script(text); } catch (e) { syntax = false; }
appendFileSync(${JSON.stringify(path.join(dir, 'argv.log'))}, JSON.stringify({ args: a, head: text.split('\\n')[0].slice(0, 60), mode, consts, leftover: (text.match(/__[A-Z][A-Z0-9]*__/g) || []).length, syntax }) + '\\n');
const bad = process.env.FAKE_BAD_RE && new RegExp(process.env.FAKE_BAD_RE).test(text) ? process.env.FAKE_BAD_KIND || 'ng' : '';
if (ef) {
  const lines = bad === 'none' ? [] : bad === 'skip' ? ['skip'] : bad === 'ng' || bad === 'ng0' ? ['NG 偽の不合格：わざと', 'ok 偽の確かめ'] : ['ok', 'ok 偽の確かめ1', 'ok 偽の確かめ2'];
  if (bad === 'ng' || bad === 'ng0') lines.unshift('NG [' + (mode || 'x') + '] 設定 reduce');
  if (lines.length) console.log('\\n[eval] ' + (a[0] || 'x') + ' 390x844\\n' + lines.join('\\n'));
}
console.log('\\n1枚を撮影（0.1秒、動きを減らす設定: reduce）');
console.log(bad === 'exit1' ? '結果: 問題あり（1件）' : '結果: すべて合格');
process.exit(bad === 'exit1' || bad === 'ng' ? 1 : 0);
`,
  );
  return dir;
}

function runReleaseGate(dir, args, env = {}) {
  // node --test の中から動かすと、入れ子の node --test（偽の rplay・test の段）が「再帰」で何もせず終わる。親のテストの環境変数を外して渡す
  const childEnv = { ...process.env, ...env };
  delete childEnv.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, [path.join(dir, 'tools', 'gate.mjs'), '--json', 'out.json', ...args], { cwd: dir, encoding: 'utf8', env: childEnv });
  const jsonFile = path.join(dir, 'out.json');
  const logFile = path.join(dir, 'argv.log');
  const calls = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const builds = fs.existsSync(path.join(dir, 'build.log')) ? fs.readFileSync(path.join(dir, 'build.log'), 'utf8').trim().split('\n').length : 0;
  return { status: r.status, out: `${r.stdout}${r.stderr}`, json: fs.existsSync(jsonFile) ? JSON.parse(fs.readFileSync(jsonFile, 'utf8')) : null, calls, builds };
}
function withFakeRoot(fn) {
  const dir = writeFakeRoot();
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const motionOf = (c) => (c.args.includes('--motion') ? c.args[c.args.indexOf('--motion') + 1] : 'reduce');
const sizesOf = (c) => c.args[c.args.indexOf('--sizes') + 1];
const RELEASE_KEYS = ['rsave', 'rfx', 'rmin', 'rresume', 'rplay'];
// 企画の決めた総合テストの式（T-506 の完了条件 1）。gate の中の表を読まず、ここに別に書く
// T-811：M8 で画面がなくなった節（budget・preset・offer・offerpreset・news・newsreal・newspreset・showguest）を外した（docs/qa/m8-removed.md）
const FX_MODES_SPEC = ['boot', 'real', 'title', 'titlereal', 'year', 'yearpreset', 'show', 'showfast', 'showctl', 'showreopen', 'showpreset', 'result', 'resultpreset'];

test('gate --release：--help に --release と総合テストの5段が書いてあり、終了コードは 0', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'gate.mjs'), '--help'], { encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /--release/);
  for (const k of RELEASE_KEYS) assert.ok(r.stdout.includes(k), `--help に ${k} がない`);
  assert.match(r.stdout, /--quick[^\n]*--release|--release[^\n]*--quick/, '--release と --quick を一緒に付けたときの動きが --help にない');
  assert.match(r.stdout, /--shot[^\n]*--release|--release[^\n]*--shot/, '--release と --shot を一緒に付けたときの動きが --help にない');
});

test('gate --release：--only と一緒に使えない（終了コード 2）。知らない段の名前も 2 で、使える名前に総合テストの5段が入っている', () => {
  withFakeRoot((dir) => {
    const a = runReleaseGate(dir, ['--release', '--only', 'sim']);
    assert.equal(a.status, 2, a.out);
    assert.match(a.out, /--release は --only と一緒に使えない/);
    const b = runReleaseGate(dir, ['--only', 'rsave,nosuch']);
    assert.equal(b.status, 2, b.out);
    assert.match(b.out, /知らないゲート: nosuch/);
    for (const k of RELEASE_KEYS) assert.ok(b.out.includes(k), `使える名前に ${k} がない`);
    assert.equal(b.calls.length, 0, '引数の間違いなのに shot を起動した');
  });
});

test('gate --release --quick --shot：段の並びは ふだんの段（バランスなし）→ rsave → rfx → rmin → rresume → rplay。バランスは「--quick で省いた」。ビルドは1回', () => {
  withFakeRoot((dir) => {
    const g = runReleaseGate(dir, ['--release', '--quick', '--shot']);
    assert.equal(g.status, 0, g.out);
    assert.deepEqual(g.json.results.map((r) => r.key), ['build', 'test', 'check', 'screen', 'long', 'save', ...RELEASE_KEYS]);
    assert.ok(g.json.results.every((r) => r.verdict === 'pass'), JSON.stringify(g.json.results.map((r) => [r.key, r.verdict])));
    assert.ok(g.json.notRun.some((n) => /^sim：--quick で省いた/.test(n)), `バランスを省いたことが「回していないもの」にない\n${g.out}`);
    assert.equal(g.json.results.find((r) => r.key === 'screen').name, '画面（shot）', '--shot が画面の段に効いていない');
    assert.equal(g.builds, 1, `ビルドが ${g.builds} 回走った（ビルドの段の1回だけのはず）`);
    // 表に1行ずつ（秒つき）：名前が出て、行が | で区切られた5列
    for (const name of ['保存の動き（save-check・normal）', '演出（fx-check）', '通しプレイ（min-play）', '続きからの通しプレイ（resume-play）', '通しプレイ1万回（uta-play）']) {
      const row = g.out.split('\n').find((l) => l.startsWith(`| ${name}`));
      assert.ok(row, `表に「${name}」の行がない\n${g.out}`);
      assert.equal(row.split('|')[3].trim(), '合格', row);
      assert.match(row.split('|')[5], /^\s*\d+\.\d\s*$/, `秒の列がない: ${row}`);
    }
    // 順序：表の行の並び
    const names = g.out.split('\n').filter((l) => l.startsWith('| ') && !l.startsWith('| ---') && !l.startsWith('| ゲート')).map((l) => l.split('|')[1].trim());
    assert.equal(names.length, 11, names.join(' / '));
    assert.deepEqual(names.slice(6), ['保存の動き（save-check・normal）', '演出（fx-check）', '通しプレイ（min-play）', '続きからの通しプレイ（resume-play）', '通しプレイ1万回（uta-play）']);
  });
});

test('gate（--release なし）：ふだんの段のまま。総合テストの段を足さず、normal の式を回さない（shot は 画面・long・save の3回だけ）', () => {
  withFakeRoot((dir) => {
    const g = runReleaseGate(dir, ['--quick', '--shot']);
    assert.equal(g.status, 0, g.out);
    assert.deepEqual(g.json.results.map((r) => r.key), ['build', 'test', 'check', 'screen', 'long', 'save']);
    assert.equal(g.calls.length, 3, 'shot は 画面・long・save の3回だけのはず');
    assert.equal(g.calls.filter((c) => c.args.includes('--eval')).length, 1, '式つき（--eval）の shot は save の段の1回だけのはず');
    assert.ok(!g.json.notRun.some((n) => /rsave|rfx|rmin|rresume|rplay/.test(n)), '--release なしの表に総合テストの段が出ている');
    assert.ok(!g.out.includes('総合テスト'), '--release なしの出力に総合テストの文言がある');
    assert.ok(g.calls.every((c) => motionOf(c) === 'reduce'));
  });
});

test('gate --only rsave,rfx,rmin,rresume：ビルドの段がなくても最初に1回ビルドし、各段が決めた式と引数で shot を回す', () => {
  withFakeRoot((dir) => {
    const g = runReleaseGate(dir, ['--only', 'rsave,rfx,rmin,rresume']);
    assert.equal(g.status, 0, g.out);
    assert.deepEqual(g.json.results.map((r) => r.key), ['rsave', 'rfx', 'rmin', 'rresume']);
    assert.equal(g.builds, 1, `ビルドが ${g.builds} 回（総合テストの前に1回のはず）`);
    assert.ok(g.calls.every((c) => c.leftover === 0 && c.syntax), '式に替え残した目印がある・構文が壊れている');
    assert.ok(g.calls.every((c) => c.args.includes('--no-build')), 'shot にビルドさせている');
    assert.ok(g.calls.every((c) => c.args[c.args.indexOf('--out') + 1].includes('dopa-gate-')), '画像を docs/qa/shots に書いている（一時の置き場でない）');

    // rsave：save-check を normal で、前半と後半の2回に分けて（回545・H-079 (6)。1回の上限300秒に余りを作る。中身は同じ）
    const save = g.calls.filter((c) => c.head.includes('save-check'));
    assert.deepEqual(save.map((c) => c.consts.PART), ["'1'", "'2'"], 'save-check の分け方');
    for (const c of save) {
      assert.equal(c.args[0], 'title');
      assert.ok(c.args.includes('--no-presets'));
      assert.equal(motionOf(c), 'normal');
      assert.equal(sizesOf(c), '390x844');
    }

    // rfx：決めた節ごとに、既定と normal を1回ずつ（どれも幅390）
    const fx = g.calls.filter((c) => c.head.includes('fx-check'));
    for (const mode of FX_MODES_SPEC) {
      const mine = fx.filter((c) => c.mode === mode && sizesOf(c) === '390x844');
      assert.deepEqual(mine.map(motionOf).sort(), ['normal', 'reduce'], `fx-check の ${mode} が既定と normal の1回ずつでない`);
    }
    assert.equal(fx.length, FX_MODES_SPEC.length * 2, `fx-check の回数 ${fx.length}`);
    // 本物のひな形が持つ節（MODE === '…'）が、ゲートに全部入っている（ひな形に節を足して、ゲートに足し忘れると落ちる）
    const tpl = fs.readFileSync(path.join(ROOT, 'docs', 'qa', 'fx-check.tpl.js'), 'utf8');
    const inTpl = [...new Set([...tpl.matchAll(/MODE (?:===|!==) '(\w+)'/g)].map((m) => m[1]))].sort();
    assert.deepEqual(inTpl, [...FX_MODES_SPEC].sort(), 'fx-check.tpl.js の節（MODE）と、ゲートの rfx の節が違う');
    // 見本の節は対象を名前で挙げ、画面1つの節は --no-presets（式が skip を返さない対象だけを開く）
    const of = (m) => fx.find((c) => c.mode === m && motionOf(c) === 'reduce' && sizesOf(c) === '390x844');
    assert.ok(of('show').args.includes('--no-presets') && !of('show').args.includes('show:mid'));
    // real は抽選の画面、yearpreset は大晦日の知らせの見本（T-811）
    assert.ok(of('real').args[0] === 'plan' && of('real').args.includes('--no-presets'));
    assert.ok(of('yearpreset').args[0] === 'year:flash' && !of('yearpreset').args.includes('--no-presets'));
    assert.ok(!of('showpreset').args.includes('--no-presets') && of('showpreset').args.includes('show:legend'));
    assert.ok(of('boot').args.indexOf('--eval') === 0 || !/^[a-z]/.test(of('boot').args[0]) || of('boot').args[0].startsWith('--'), 'boot は対象を指定しない（全画面・全見本）');

    // rmin：2社・勇退（既定は3シードを1回、normal は1シードずつ3回。回595）、0社 150 シードを 50 ずつ3回（既定・normal）、本物のタイマー1年（normal）、止める形（既定）
    const min = g.calls.filter((c) => c.head.includes('min-play'));
    // 2社・勇退のシードは場面で選ぶ。回418 で 17・654・1091 → 6・43・75（声がけ会議で乱数の通り道が変わり、勇退を選べなくなった）。回448 で 6・43・75 → 125・172・225（T-707 で勇退を選べなくなった）。回512 で 125・172・225 → 45・74・110（T-708 の値で勇退に着かなくなった。不祥事で代わりを探す止める形でも勇退に着くシードを選んだ）。回527 で 45・74・110 → 16・34・46（毎年ちがう企画会議の値。docs/qa/find-seeds.mjs で探した）。回562-1 で 16・34・46 → 4・13・27（T-739 の値合わせで 16・34・46 が3年で終わり勇退に着かなくなった）。回586 で 4・13・27 → 32・50・94（T-807。抽選が本番につながり、目標を下げる足場をやめた）。T-817 の検証で 94 → 100（D-130 の珍しさの印の直しで、seed 94 が勇退に着かなくなった）
    assert.equal(min.length, 12, `min-play の回数 ${min.length}`);
    const two = min.filter((c) => c.consts.SPON === '2' && c.consts.STOP === '0' && c.consts.TIMER === '0');
    for (const motion of ['reduce', 'normal']) {
      assert.deepEqual(two.filter((c) => motionOf(c) === motion).flatMap((c) => JSON.parse(c.consts.SEEDS)).sort((x, y) => x - y), [32, 50, 100], `${motion} の2社・勇退のシード`);
    }
    // 動きありは1シードずつ（抽選の演出が本物の秒数で回るので、まとめると shot の上限 300秒を超える。回595）
    assert.ok(two.filter((c) => motionOf(c) === 'normal').every((c) => JSON.parse(c.consts.SEEDS).length === 1));
    assert.ok(two.every((c) => c.consts.RETIRE === '1' && c.consts.LIVE === '1'));
    const zero = min.filter((c) => c.consts.SPON === '0');
    assert.equal(zero.length, 6);
    assert.ok(zero.every((c) => c.consts.LIVE === '0' && c.consts.STOP === '0' && c.consts.RETIRE === '0'), '0社の回はリールを動かさない（LIVE 0。50シードが300秒の上限に収まる）');
    const seeds = zero.map((c) => JSON.parse(c.consts.SEEDS));
    assert.deepEqual([...new Set(seeds.flat())].sort((x, y) => x - y), Array.from({ length: 150 }, (_, i) => i + 1), '0社の seed が 1〜150 でない');
    assert.ok(seeds.every((s) => s.length === 50));
    assert.deepEqual(zero.map(motionOf).sort(), ['normal', 'normal', 'normal', 'reduce', 'reduce', 'reduce']);
    const timer = min.filter((c) => c.consts.TIMER !== '0');
    assert.equal(timer.length, 1);
    assert.ok(Number(timer[0].consts.TIMER) >= 1, '__TIMER__ が1年以上でない');
    const stop = min.filter((c) => c.consts.STOP === '1');
    assert.equal(stop.length, 1);
    assert.equal(stop[0].consts.SEARCH, '1');

    // rresume：2社を既定と normal、0社を既定。毎年の始めに開き直す（EVERY = 1）。2社は1シードずつ（回512：まとめた回が shot の上限300秒の直前だった）
    const res = g.calls.filter((c) => c.head.includes('resume-play'));
    assert.equal(res.length, 7);
    assert.ok(res.every((c) => c.consts.EVERY === '1' && c.consts.STOP === '0'));
    for (const motion of ['reduce', 'normal']) {
      assert.deepEqual(res.filter((c) => c.consts.SPON === '2' && motionOf(c) === motion).flatMap((c) => JSON.parse(c.consts.SEEDS)).sort((a, b) => a - b), [3, 8, 9], `${motion} の2社のシード`);
    }
    assert.equal(res.filter((c) => c.consts.SPON === '0').length, 1);
    // 0社の回のシードは場面で選ぶ（1年目にケチ進行を通り、続きからの通しで「おまかせで削る」を確かめる。T-620・回405。
    // seed 1 → 6（回409。育成スピンを外して乱数の通り道が変わった）→ 57・59（回512。T-708 の値で 4・6 がケチ進行を通らなくなった）→ 12・14（回527。毎年ちがう企画会議の値で 59 が通らなくなった）→ 3・8（回562-1。T-739 の値合わせで 12・14 がケチ進行を通らなくなった。2社の 4・6 も同じで 3・8 に））
    assert.deepEqual(JSON.parse(res.find((c) => c.consts.SPON === '0').consts.SEEDS), [3, 8]);
  });
});

test('gate --release：総合テストのどの回でも、NG・skip・結果なし・shot の不合格のどれかなら、その段と全体が不合格（終了コード 1）。合格の回に埋もれない', () => {
  withFakeRoot((dir) => {
    const cases = [
      // [段, その段の中の1回だけに当たる正規表現, 名前に出るはずの文字列]
      ['rsave', 'save-check\\.tpl', 'save-check', true], // 4つ目が true の行は、その段の全部の回に当たる
      ['rsave', "const PART = '1';", '前半'],
      ['rsave', "const PART = '2';", '後半'],
      ['rfx', "const MODE = 'showctl'", 'showctl'],
      ['rmin', 'const TIMER = 1;', '本物のタイマー'],
      ['rmin', 'const STOP = 1;', '止める形'],
      ['rresume', 'const SPON = 0;', '0社'],
    ];
    for (const [stage, re, label, all] of cases) {
      for (const kind of ['ng', 'ng0', 'skip', 'none', 'exit1']) {
        const g = runReleaseGate(dir, ['--only', stage], { FAKE_BAD_RE: re, FAKE_BAD_KIND: kind });
        const row = g.out.split('\n').find((l) => /^\| .*\| `/.test(l) && !l.startsWith('| ---')) || '';
        assert.equal(g.status, 1, `${stage}（${kind}）が不合格にならない\n${g.out}`);
        assert.match(row.split('|')[3], /不合格/, `${stage}（${kind}）の行が不合格でない: ${row}`);
        assert.ok(g.out.includes(label), `${stage}（${kind}）の不合格の回の名前（${label}）が出ていない\n${g.out}`);
        assert.equal(g.json.results[0].verdict, 'fail');
        assert.ok(g.json.results[0].runs.some((r) => !r.ok) && g.json.results[0].runs.some((r) => r.ok) === !all, `${stage}（${kind}）：不合格の回だけが落ちている（ほかの回は合格のまま）`);
        fs.rmSync(path.join(dir, 'argv.log'), { force: true });
      }
    }
  });
});

test('gate --release：式のひな形に、ゲートが知らない __目印__ があれば不合格（式を足して、ゲートに値を足し忘れたとき）', () => {
  withFakeRoot((dir) => {
    const f = path.join(dir, 'docs', 'qa', 'resume-play.tpl.js');
    fs.writeFileSync(f, `${fs.readFileSync(f, 'utf8')}\n// 新しい目印 __NEWMARK__ を足した\n`);
    const g = runReleaseGate(dir, ['--only', 'rresume']);
    assert.equal(g.status, 1, g.out);
    assert.match(g.out, /替え残した目印がある（__NEWMARK__）/);
  });
});

test('gate --release：rplay は UTA_PLAY_RUNS=10000 で通しプレイを回し、runs が 10000 と出る。落ちる・環境変数が効かない・skip は、不合格（skip は注意の行）', () => {
  withFakeRoot((dir) => {
    const ok = runReleaseGate(dir, ['--only', 'rplay']);
    assert.equal(ok.status, 0, ok.out);
    assert.equal(ok.json.results[0].verdict, 'pass');
    assert.match(ok.json.results[0].detail, /1万回/);
    const bad = runReleaseGate(dir, ['--only', 'rplay'], { FAKE_PLAY: 'fail' });
    assert.equal(bad.status, 1, bad.out);
    assert.equal(bad.json.results[0].verdict, 'fail');
    const ignored = runReleaseGate(dir, ['--only', 'rplay'], { FAKE_PLAY: 'ignoreenv' });
    assert.equal(ignored.status, 1, ignored.out);
    assert.match(ignored.json.results[0].detail, /UTA_PLAY_RUNS=10000 が効いていない/);
    // 2つ目のファイル（保存の往復）だけが落ちる・1000回で回る・ない、も不合格
    for (const mode of ['failsave', 'ignoresave']) assert.equal(runReleaseGate(dir, ['--only', 'rplay'], { FAKE_PLAY: mode }).status, 1, mode);
    const file = path.join(dir, 'tests', 'flow', 'uta-play-save.test.js');
    const kept = fs.readFileSync(file, 'utf8');
    fs.rmSync(file);
    assert.equal(runReleaseGate(dir, ['--only', 'rplay']).status, 1, '保存の往復のファイルがないのに合格した');
    fs.writeFileSync(file, kept);
    const skipped = runReleaseGate(dir, ['--only', 'rplay'], { FAKE_PLAY: 'skip' });
    assert.ok(skipped.json.notes.some((n) => /skip/.test(n)), `skip が注意の行に出ていない\n${skipped.out}`);
  });
});

test('gate --release：ビルドが通らなければ、総合テストの段も回さない（「ビルドが通らないので回していない」）', () => {
  withFakeRoot((dir) => {
    fs.writeFileSync(path.join(dir, 'tools', 'build.mjs'), `console.log('ビルド失敗');\nprocess.exit(1);\n`);
    const g = runReleaseGate(dir, ['--release', '--quick', '--shot']);
    assert.equal(g.status, 1, g.out);
    assert.equal(g.json.results.length, 1);
    assert.ok(g.json.notRun.some((n) => /rsave・rfx・rmin・rresume・rplay.*ビルドが通らない/.test(n)), JSON.stringify(g.json.notRun));
    assert.equal(g.calls.length, 0);
  });
});

// ---- 単体・通しテストの段（ファイルごとに並べて回す）----
// 本物の gate と本物の tests/index.js を、偽のテストのファイルを置いた作業場所で `--only test` で回す。
// 守ること：一覧（*.test.js・*.test.mjs）の全部を回す。1つでも回らない・0件・読み込みで落ちる・途中で終わる・落ちる、なら不合格。
const okTest = (name) => `require('node:test')('${name}', () => {});\n`;
function runTestStage(files, { patchGate = null } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dopa-gate-test-stage-'));
  try {
    fs.mkdirSync(path.join(dir, 'tools'));
    let gate = fs.readFileSync(path.join(ROOT, 'tools', 'gate.mjs'), 'utf8');
    if (patchGate) {
      const [from, to] = patchGate;
      assert.ok(gate.includes(from), `gate.mjs を壊す場所が見つからない（書き方が変わったら、ここを合わせる）: ${from}`);
      gate = gate.replace(from, to);
    }
    fs.writeFileSync(path.join(dir, 'tools', 'gate.mjs'), gate);
    fs.mkdirSync(path.join(dir, 'tests'));
    fs.copyFileSync(path.join(ROOT, 'tests', 'index.js'), path.join(dir, 'tests', 'index.js'));
    for (const [rel, text] of Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), text);
    }
    const g = runReleaseGate(dir, ['--only', 'test']);
    return { ...g, row: g.out.split('\n').find((l) => l.startsWith('| 単体・通しテスト |')) || '' };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
const GOOD_FILES = {
  'tests/engine/a.test.js': okTest('a1') + okTest('a2'),
  'tests/engine/deep/b.test.mjs': `import test from 'node:test';\ntest('b1', () => {});\n`,
  'tests/build/c.test.js': okTest('c1'),
  'tests/helpers/not-a-test.js': `throw new Error('テストでないファイルは回さない');\n`,
};

test('gate test の段：*.test.js と *.test.mjs を全部（下の階層も）回し、件数は組を足した数。コマンドの欄は実際の回し方', () => {
  const g = runTestStage(GOOD_FILES);
  assert.equal(g.status, 0, g.out);
  assert.equal(g.row.split('|')[3].trim(), '合格', g.row);
  assert.match(g.row, /4件合格 \/ 0件不合格（全4件）、ファイル 3\/3本/);
  assert.match(g.row, /node --test --test-concurrency=\d+ <tests\/ の 2本> → node --test --test-concurrency=1 <dist を使う 1本>/);
  assert.deepEqual(g.json.results[0].files.map((f) => f.file).sort(), ['tests/build/c.test.js', 'tests/engine/a.test.js', 'tests/engine/deep/b.test.mjs']);
});

test('gate test の段：skip と todo は、これまでどおり「注意」に件数が出る（不合格にはしない）', () => {
  const g = runTestStage({ ...GOOD_FILES, 'tests/flow/s.test.js': `const test = require('node:test');\ntest('s', { skip: true }, () => {});\ntest('t', { todo: true }, () => { throw new Error('x'); });\n` });
  assert.equal(g.status, 0, g.out);
  assert.match(g.row, /skip 1件 \/ todo 1件/);
  assert.ok(g.json.notes.some((n) => /テスト 1件が skip/.test(n)), g.out);
  assert.ok(g.json.notes.some((n) => /テスト 1件が todo/.test(n)), g.out);
});

test('gate test の段：空・テストが0件・読み込みで落ちる・途中で process.exit・実行されないファイルは、どれも不合格で、名前が出る', () => {
  const cases = {
    空のファイル: ['tests/engine/empty.test.js', ''],
    '中身が空の describe だけ': ['tests/engine/suite.test.js', `require('node:test').describe('空', () => {});\n`],
    読み込みで落ちる: ['tests/engine/load.test.js', `throw new Error('読み込みで落とす');\n`],
    '構文の誤り（mjs）': ['tests/engine/syntax.test.mjs', `import {\n`],
    '読み込みで process.exit(0)': ['tests/engine/exit.test.js', `process.exit(0);\n`],
    '途中で process.exit(0)': ['tests/engine/midexit.test.js', `const test = require('node:test');\ntest('一つ目', () => {});\ntest('二つ目', () => process.exit(0));\ntest('三つ目', () => { throw new Error('回らない'); });\n`],
    // node --test は引数を glob として読むので、名前に [1] があるファイルは一覧にあっても実行されない
    実行されない名前: ['tests/engine/g[1].test.js', okTest('g')],
  };
  for (const [label, [rel, text]] of Object.entries(cases)) {
    const g = runTestStage({ ...GOOD_FILES, [rel]: text });
    assert.equal(g.status, 1, `${label}：不合格にならない\n${g.out}`);
    assert.match(g.row.split('|')[3], /不合格/, `${label}：${g.row}`);
    assert.ok(g.row.includes(`回っていない：${rel}`), `${label}：回っていないファイルの名前が出ない\n${g.row}`);
    assert.equal(g.json.results[0].verdict, 'fail');
  }
});

test('gate test の段：1件でも落ちれば不合格（並べて回す組でも、順に回す組でも）。落ちたテストの名前とファイルを出す', () => {
  for (const rel of ['tests/engine/ng.test.js', 'tests/build/ng.test.js']) {
    const g = runTestStage({ ...GOOD_FILES, [rel]: `require('node:test')('わざと落ちる', () => { throw new Error('理由の文'); });\n` });
    assert.equal(g.status, 1, g.out);
    assert.match(g.row.split('|')[3], /不合格/, g.row);
    assert.match(g.row, /4件合格 \/ 1件不合格（全5件）/);
    assert.ok(g.out.includes(`NG わざと落ちる（${rel}:1）：理由の文`), g.out);
  }
});

test('gate test の段：テストのファイルが1つもなければ不合格', () => {
  const g = runTestStage({});
  assert.equal(g.status, 1, g.out);
  assert.match(g.row.split('|')[3], /不合格/, g.row);
  assert.ok(g.out.includes('テストのファイルが1つもない'), g.out);
});

test('gate test の段：gate が回すファイルを1つ落とす形に壊れても、「回っていない」で不合格になる', () => {
  const g = runTestStage(GOOD_FILES, { patchGate: ['{ files: parallel, concurrency: CONCURRENCY }', '{ files: parallel.slice(1), concurrency: CONCURRENCY }'] });
  assert.equal(g.status, 1, g.out);
  assert.match(g.row, /ファイル 2\/3本。回っていない：tests\/engine\/a\.test\.js/);
});

// tests/ の下の実物のテストのファイル（tests/index.js と同じ決まりを、ここで別に数える）
function walkTests(dir = path.join(ROOT, 'tests'), out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkTests(full, out);
    else if (/\.test\.(js|mjs)$/.test(e.name)) out.push(path.relative(ROOT, full).split(path.sep).join('/'));
  }
  return out.sort();
}

test('gate test の段の一覧（tests/index.js の listTestFiles）は、tests/ の下の *.test.js・*.test.mjs の全部', () => {
  const listed = require('../index.js').listTestFiles().map((f) => path.relative(ROOT, f).split(path.sep).join('/')).sort();
  assert.deepEqual(listed, walkTests());
});

// dist/ を書く・読むテストが並ぶ組に混じると、書きかけの dist を読んで、ときどき落ちる。
// 実物の全ファイルの名前で偽のテストを置き、dist を使うファイルの偽物には「同時に2本入ったら落ちる」鍵を持たせて回す
test('gate test の段：dist/ や build.mjs・shot.mjs を使うテストは、1本ずつ順に回す（新しく足したファイルも gate の SERIAL_TESTS に入れる）', () => {
  const real = walkTests();
  const usesDist = (rel) =>
    fs
      .readFileSync(path.join(ROOT, rel), 'utf8')
      .split('\n')
      .filter((l) => !/^\s*\/\//.test(l))
      .some((l) => /\bROOT,\s*['"](dist['"]|tools['"],\s*['"](build|shot)\.mjs['"])/.test(l));
  const users = real.filter(usesDist);
  assert.ok(users.includes('tests/build/build.test.js') && users.includes('tests/flow/selftest-power.test.js') && users.includes('tests/static/check.test.js'), `dist を使うテストの見つけ方が壊れている: ${users.join(', ')}`);
  // 鍵は偽の helpers に置き、偽物から読み込む（.js は require、.mjs は import。同じ組の別のプロセスが同時に持つと 'wx' で落ちる）
  const lock = `const fs = require('node:fs');
const path = require('node:path');
require('node:test')('鍵', async () => {
  const file = path.join(__dirname, '..', '..', 'dist.lock');
  fs.writeFileSync(file, '', { flag: 'wx' });
  await new Promise((r) => setTimeout(r, 300));
  fs.rmSync(file);
});
`;
  const fake = (rel) => {
    if (!users.includes(rel)) return rel.endsWith('.mjs') ? `import test from 'node:test';\ntest('x', () => {});\n` : okTest('x');
    const to = path.posix.relative(path.posix.dirname(rel), 'tests/helpers/lock.js');
    return rel.endsWith('.mjs') ? `import '${to}';\n` : `require('${to}');\n`;
  };
  const files = { 'tests/helpers/lock.js': lock, ...Object.fromEntries(real.map((rel) => [rel, fake(rel)])) };
  const g = runTestStage(files);
  assert.equal(g.status, 0, `dist を使うテストが同時に回った（gate の SERIAL_TESTS に足す。dist を使うファイル: ${users.join(', ')}）\n${g.out}`);
  // tests/build/ はまとめて順の組なので、dist を使わないファイルが混じってよい（少なければ、足りていない）
  assert.ok(Number((g.row.match(/<dist を使う (\d+)本>/) || [])[1]) >= users.length, g.row);
});

test('save-check.tpl.js：rsave の2つの分け方で、どの確かめ（===== の見出し）も前半か後半のちょうど1つに入っている。分けずに渡すと全部を回し、知らない値は NG', () => {
  const text = fs.readFileSync(path.join(ROOT, 'docs', 'qa', 'save-check.tpl.js'), 'utf8');
  const at = (needle) => {
    assert.equal(text.split(needle).length - 1, 1, `「${needle}」が1回でない`);
    return text.indexOf(needle);
  };
  const [one, end1, two, end2] = ["if (part('1')) {", '// ---- 前半ここまで ----', "if (part('2')) {", '// ---- 後半ここまで ----'].map(at);
  assert.ok(one < end1 && end1 < two && two < end2, '前半と後半の並び');
  const heads = [...text.matchAll(/^ *\/\/ ===== (\S+)/gm)];
  assert.ok(heads.length >= 10, `確かめの見出し ${heads.length}`);
  for (const h of heads) {
    const inside = (h.index > one && h.index < end1) || (h.index > two && h.index < end2);
    assert.ok(inside, `どちらの回にも入らない確かめ：${h[1]}`);
  }
  assert.equal(text.split("'__PART__'").length - 1, 1, 'ゲートが替える目印は宣言の1か所');
  assert.match(text, /const WHOLE = PART\.indexOf\('__'\) === 0;/);
  assert.match(text, /知らない PART/);
});
