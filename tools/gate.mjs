// 品質ゲートを決まった順に全部回して、1つの表にまとめる（S-03。持ち主：qa）。
// 実装した人も、検証する qa も、状況を集める PMO も、受け入れる PO も、同じこのコマンドの同じ表を見る。
//
//   node tools/gate.mjs                全部（ビルド → テスト → 静的チェック → 画面 → バランス）
//   node tools/gate.mjs --quick        バランス（node tools/sim.mjs。数分かかる）を省く
//   node tools/gate.mjs --only build,test,check,screen,long,save,sim   回すものを選ぶ
//   node tools/gate.mjs --shot         画面のゲートを e2e ではなく tools/shot.mjs で回す（実装の担当が自分で確かめるとき。
//                                      e2e は基準画像のない画面を見つけると画像を書き足すので、回すのはテストエージェントに任せる）
//   node tools/gate.mjs --json PATH    結果を JSON でも書く（既定は書かない。置き場は .gate/ を勧める）
//   node tools/gate.mjs --verbose      各コマンドの出力を、終わるたびに全部出す（既定は不合格のものだけ末尾を出す）
//
// 画面のゲートのあとに、tools/shot.mjs で回す2つの段がある（M4 の終わり。D-052・H-050・H-051）：
//   long  選手の名前を8文字にして幅320で全画面と全見本を撮り、自己テストと折れ・はみ出しを見る（`--name long --sizes 320x568`。約30秒）。
//         ふつうの名前では落とせない名前の自己テスト（offer・trouble など）を、いつも効かせる
//   save  docs/qa/save-check.tpl.js（保存の【動き】m1〜m11。壊れた続きを画面の守り（D-052 (1)）が受けるか、設定・最高記録の書き方など。約80秒）
//         ゲートのテスト（DOM なし）では見つからない、画面とタイマーを通した回帰を見る。fx-check・min-play の本物のタイマーの通しは入れない（時間がかかる。M5 の総合テストで回す）
// 画面のゲート：e2e の準備ができていれば npm run e2e（基準画像との比較まで）、できていなければ
// node tools/shot.mjs（自己テストとスクリーンショットだけ。比較はしない）に切り替え、表に「e2e は回せない」と出す。
// 終了コード：全部合格なら 0、1つでも不合格なら 1、引数の間違いは 2。「回せない」「選ばなかった」「未測定」は不合格にしないが、
// 表と最後の行に必ず出す（見ていないものを合格と読まないため）。
// バランス：tools/sim.mjs の終了コードが 0 なら「合格」、1 なら「不合格」、3 なら「未測定」（docs/api.md 9.5節。D-007・T-007）。
// 未測定は合格の件数に数えず、「回していないもの」に `バランス：I1〜I5 は未測定（理由）` と出す。--json では results[].verdict が 'unmeasured' になる。
// 「注意」も不合格にはしないが必ず出す：skip・todo のテスト（確かめていない・差し戻し中）と、コミットされていない基準画像
// （e2e は基準画像のない画面を見つけると、その回の画像を書き足して不合格にし、次の回からは合格にする。
//   書き足された画像は、テストエージェントと qa が見るまで「確かめた」ことにならない）。
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const flag = (name) => {
  const i = argv.indexOf(name);
  if (i < 0) return false;
  argv.splice(i, 1);
  return true;
};
const value = (name) => {
  const i = argv.indexOf(name);
  if (i < 0) return null;
  const v = argv[i + 1];
  if (v === undefined || v.startsWith('--')) {
    console.error(`${name} には値が要ります`);
    process.exit(2);
  }
  argv.splice(i, 2);
  return v;
};
const quick = flag('--quick');
const verbose = flag('--verbose');
const forceShot = flag('--shot');
const jsonPath = value('--json');
const only = value('--only');
if (flag('--help') || argv.length) {
  console.log('使い方: node tools/gate.mjs [--quick] [--shot] [--only build,test,check,screen,long,save,sim] [--json PATH] [--verbose]');
  process.exit(argv.length ? 2 : 0);
}

const ALL = ['build', 'test', 'check', 'screen', 'long', 'save', 'sim'];
const wanted = only ? only.split(',').map((s) => s.trim()) : quick ? ALL.filter((g) => g !== 'sim') : ALL;
const unknown = wanted.filter((g) => !ALL.includes(g));
if (unknown.length) {
  console.error(`知らないゲート: ${unknown.join(', ')}（使えるのは ${ALL.join(', ')}）`);
  process.exit(2);
}

const TAIL_LINES = 40; // 不合格のときに出す出力の末尾の行数
const NOT_READY = 3; // tools/e2e.mjs の「準備が足りない」
const SIM_UNMEASURED = 3; // tools/sim.mjs の「不合格はないが、測れていない不変条件がある」

// 出力はいつも受け取る（表の「中身」と git の結果を読むため）。--verbose のときは、終わるたびに全部出す
function run(cmd, args, { echo = false } = {}) {
  const started = Date.now();
  const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  const out = `${r.stdout || ''}${r.stderr || ''}`;
  if (echo && out) process.stdout.write(out.endsWith('\n') ? out : `${out}\n`);
  return { status: r.status ?? 1, out, seconds: (Date.now() - started) / 1000 };
}
const node = (...args) => run(process.execPath, args, { echo: verbose });
const pick = (out, re) => {
  const m = out.match(re);
  return m ? m[1] : null;
};
const lastLine = (out, re) => out.split('\n').filter((l) => re.test(l)).pop() || '';

// コミットされていない基準画像（足された・変わった・消えた）。見るまで「確かめた」ことにならないので、必ず出す
const MAX_LISTED = 8;
function baselineNotes() {
  const lines = run('git', ['status', '--porcelain', '--untracked-files=all', '--', 'tests/e2e']).out.split('\n').filter((l) => /\.png"?$/.test(l));
  if (!lines.length) return [];
  const names = lines.map((l) => `${l.slice(0, 2).trim()} ${l.slice(3).replace(/^.*\//, '').replace(/"$/, '')}`);
  const shown = names.slice(0, MAX_LISTED).join('、') + (names.length > MAX_LISTED ? ` ほか${names.length - MAX_LISTED}枚` : '');
  return [`コミットされていない基準画像の変更が ${lines.length}枚ある（${shown}）。テストエージェントと qa が見たものだけをコミットする`];
}

const gates = {
  build() {
    const r = node('tools/build.mjs');
    const size = pick(r.out, /dist\/index\.html: (\d+ バイト（[^）]*）)/);
    return { name: 'ビルド', cmd: 'node tools/build.mjs', ...r, detail: size ? `dist/index.html ${size}` : '' };
  },
  test() {
    const r = node('--test', 'tests/');
    const n = (k) => pick(r.out, new RegExp(`^# ${k} (\\d+)`, 'm'));
    const skipped = Number(n('skipped') ?? 0);
    const todo = Number(n('todo') ?? 0);
    const notes = [];
    if (skipped) notes.push(`テスト ${skipped}件が skip（確かめていない。合格ではない）`);
    if (todo) notes.push(`テスト ${todo}件が todo（差し戻し中の確かめ。合格ではない。docs/qa/log.md）`);
    return {
      name: '単体・通しテスト',
      cmd: 'node --test tests/',
      ...r,
      detail: `${n('pass') ?? '?'}件合格 / ${n('fail') ?? '?'}件不合格${skipped ? ` / skip ${skipped}件` : ''}${todo ? ` / todo ${todo}件` : ''}（全${n('tests') ?? '?'}件）`,
      notes,
    };
  },
  check() {
    const r = node('tools/check.mjs');
    return { name: '静的チェック', cmd: 'node tools/check.mjs', ...r, detail: lastLine(r.out, /^結果:/).replace(/^結果:\s*/, '') };
  },
  screen() {
    const ready = forceShot ? { status: -1, out: '' } : node('tools/e2e.mjs', '--check');
    // ビルドのゲートを先に回した回は、もう一度ビルドしない。回していない回（--only screen）は、道具にビルドさせる（古い dist を見ない）
    const noBuild = wanted.includes('build') ? ['--no-build'] : [];
    if (ready.status === 0) {
      const r = node('tools/e2e.mjs', ...noBuild);
      const tests = lastLine(r.out, /^\s*Tests\s/).trim().replace(/\s+/g, ' ');
      return { name: '画面（e2e）', cmd: 'npm run e2e', ...r, detail: tests, notes: baselineNotes() };
    }
    const why = forceShot ? '--shot を付けたので回していない' : ready.status === NOT_READY ? (ready.out.split('\n').find((l) => /^e2e: /.test(l)) || '').replace(/^e2e:\s*/, '') : `tools/e2e.mjs --check が ${ready.status} で終わった`;
    const r = node('tools/shot.mjs', ...noBuild);
    const shots = lastLine(r.out, /撮影/).trim();
    return {
      name: forceShot ? '画面（shot）' : '画面（shot。e2e は回せない）',
      cmd: 'node tools/shot.mjs',
      ...r,
      detail: `${lastLine(r.out, /^結果:/).replace(/^結果:\s*/, '')}${shots ? `、${shots}` : ''}`,
      notRun: [`e2e（基準画像との比較）：${why || ready.out.trim().split('\n')[0]}`],
      notes: baselineNotes(),
    };
  },
  long() {
    // 名前の長い見本（8文字）を幅320で撮る。ふつうの名前では落とせない名前の自己テストがここで効く（H-044 (1)・H-050 (1)）
    const noBuild = wanted.includes('build') ? ['--no-build'] : [];
    const out = mkdtempSync(join(tmpdir(), 'dopa-gate-long-'));
    try {
      const r = node('tools/shot.mjs', '--name', 'long', '--sizes', '320x568', '--out', out, ...noBuild);
      const shots = lastLine(r.out, /撮影/).trim();
      return { name: '画面（長い名前・幅320）', cmd: 'node tools/shot.mjs --name long --sizes 320x568', ...r, detail: `${lastLine(r.out, /^結果:/).replace(/^結果:\s*/, '')}${shots ? `、${shots}` : ''}` };
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  },
  save() {
    // 保存の【動き】（docs/qa/save-check.tpl.js）。画面とタイマーを通すので、DOM なしのテストでは見えない守りの崩れ（H-051 (1)・H-054 (3)）を見つける
    const noBuild = wanted.includes('build') ? ['--no-build'] : [];
    const out = mkdtempSync(join(tmpdir(), 'dopa-gate-save-'));
    try {
      const r = node('tools/shot.mjs', 'title', '--no-presets', '--sizes', '390x844', '--out', out, '--eval', 'docs/qa/save-check.tpl.js', ...noBuild);
      const fails = r.out.split('\n').filter((l) => /^NG\s/.test(l)).length; // 式が出す不合格の行（「NG 確かめの名前：理由」）
      return { name: '保存の動き（save-check）', cmd: 'node tools/shot.mjs title --eval docs/qa/save-check.tpl.js', ...r, detail: `${lastLine(r.out, /^結果:/).replace(/^結果:\s*/, '')}、確かめ ${r.out.split('\n').filter((l) => /^ok /.test(l)).length}項目${fails ? `、不合格 ${fails}` : ''}` };
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  },
  sim() {
    const r = node('tools/sim.mjs');
    const g = { name: 'バランス', cmd: 'node tools/sim.mjs', ...r, detail: `不変条件 ${lastLine(r.out, /^結果:/).replace(/^結果:\s*/, '')}` };
    if (r.status === SIM_UNMEASURED) {
      // 番号は「結果:」の行の（未測定 n：I1〜I5）から、理由は「未測定の理由: …」の行から読む。読めなくても、未測定とは必ず出す
      const ids = pick(lastLine(r.out, /^結果:/), /未測定 \d+：([^）)]+)/) || '番号は出力から読めなかった';
      const why = pick(lastLine(r.out, /^未測定の理由:/), /^未測定の理由:\s*(.+)$/) || '理由は出力から読めなかった';
      g.unmeasured = true;
      g.notRun = [`バランス：${ids} は未測定（${why}）`];
    }
    return g;
  },
};

const results = [];
const notRun = [];
const notes = [];
const left = ALL.filter((k) => !wanted.includes(k));
if (left.length) notRun.push(`${left.join('・')}：${only ? '--only で選ばなかった' : '--quick で省いた'}`);
for (const key of ALL) {
  if (!wanted.includes(key)) continue;
  process.stderr.write(`[gate] ${key} …\n`);
  const g = gates[key]();
  // verdict：'pass'（合格）／ 'fail'（不合格）／ 'unmeasured'（未測定。合格ではない）。ok は 'pass' のときだけ true
  const verdict = g.unmeasured ? 'unmeasured' : g.status === 0 ? 'pass' : 'fail';
  results.push({ key, name: g.name, cmd: g.cmd, ok: verdict === 'pass', verdict, status: g.status, seconds: g.seconds, detail: g.detail });
  if (g.notRun) notRun.push(...g.notRun);
  if (g.notes) notes.push(...g.notes);
  if (verdict === 'fail' && !verbose) {
    console.log(`\n---- ${g.name}（${g.cmd}）の出力の末尾 ----`);
    console.log(g.out.trimEnd().split('\n').slice(-TAIL_LINES).join('\n'));
    console.log('----');
  }
  // ビルドが通らなければ、あとは回しても意味がない
  if (key === 'build' && g.status !== 0) {
    const rest = ALL.filter((k) => k !== 'build' && wanted.includes(k));
    if (rest.length) notRun.push(`${rest.join('・')}：ビルドが通らないので回していない`);
    break;
  }
}

const rev = run('git', ['rev-parse', '--short', 'HEAD']).out.trim();
const dirty = run('git', ['status', '--porcelain']).out.trim().split('\n').filter(Boolean).length;
console.log(`\n品質ゲート（HEAD ${rev || '?'}${dirty ? `＋未コミットの変更 ${dirty} ファイル` : '、作業ツリーはきれい'}）\n`);
console.log('| ゲート | コマンド | 判定 | 中身 | 秒 |');
console.log('| --- | --- | --- | --- | --- |');
// 中身に | があると表が崩れる（e2e の「Tests 1 failed | 19 passed」）ので、／に替える
const cell = (text) => String(text || '').replace(/\s*\|\s*/g, '／');
for (const r of results) console.log(`| ${r.name} | \`${r.cmd}\` | ${r.verdict === 'pass' ? '合格' : r.verdict === 'unmeasured' ? '未測定' : '**不合格**'} | ${cell(r.detail)} | ${r.seconds.toFixed(1)} |`);
for (const n of notRun) console.log(`\n回していないもの：${n}`);
for (const n of notes) console.log(`\n注意：${n}`);

const failed = results.filter((r) => r.verdict === 'fail');
const unmeasured = results.filter((r) => r.verdict === 'unmeasured');
const passed = results.filter((r) => r.verdict === 'pass');
const asides = [notRun.length ? `回していないものが ${notRun.length}件` : '', notes.length ? `注意が ${notes.length}件` : ''].filter(Boolean).join('、');
// 未測定は合格に数えない（「回した n件はすべて合格」と書かない）
const summary = failed.length
  ? `不合格 ${failed.length}件（${failed.map((r) => r.name).join('、')}）${unmeasured.length ? `、未測定 ${unmeasured.length}件` : ''}`
  : unmeasured.length
    ? `回した ${results.length}件のうち合格 ${passed.length}件、未測定 ${unmeasured.length}件（${unmeasured.map((r) => r.name).join('、')}。合格ではない）${asides ? `（${asides}ある）` : ''}`
    : `回した ${results.length}件はすべて合格${asides ? `（${asides}ある）` : ''}`;
console.log(`\n結果: ${summary}`);

if (jsonPath) {
  const p = join(root, jsonPath);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, `${JSON.stringify({ head: rev, dirty, results, notRun, notes, ok: failed.length === 0, allPass: failed.length === 0 && unmeasured.length === 0 }, null, 1)}\n`);
}
process.exit(failed.length ? 1 : 0);
