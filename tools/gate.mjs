// 品質ゲートを決まった順に全部回して、1つの表にまとめる（S-03。持ち主：qa）。
// 実装した人も、検証する qa も、状況を集める PMO も、受け入れる PO も、同じこのコマンドの同じ表を見る。
//
//   node tools/gate.mjs                全部（ビルド → テスト → 静的チェック → 画面 → バランス）
//   node tools/gate.mjs --quick        バランス（node tools/sim.mjs。数分かかる）を省く
//   node tools/gate.mjs --only build,test,check,screen,long,save,sim   回すものを選ぶ（総合テストの段 rsave,rfx,rmin,rresume,rplay も選べる）
//   node tools/gate.mjs --release      総合テスト（M5。T-506）：ふだんの段のあとに、ゲートに入れていない式の段を足して同じ表に出す（下の「総合テスト」）
//   node tools/gate.mjs --shot         画面のゲートを e2e ではなく tools/shot.mjs で回す（実装の担当が自分で確かめるとき。
//                                      e2e は基準画像のない画面を見つけると画像を書き足すので、回すのはテストエージェントに任せる）
//   node tools/gate.mjs --json PATH    結果を JSON でも書く（既定は書かない。置き場は .gate/ を勧める）
//   node tools/gate.mjs --verbose      各コマンドの出力を、終わるたびに全部出す（既定は不合格のものだけ末尾を出す）
//
// 単体・通しテストの段：tests/ の下の *.test.js・*.test.mjs（一覧は tests/index.js の listTestFiles）を、ファイルごとに別のプロセスで並べて回す
//   （node --test --test-concurrency=<コア数>。1つのプロセスで順に回す node --test tests/ は約25分かかる）。
//   dist/ を書く・読むテスト（下の SERIAL_TESTS）は、書きかけの dist を読まないように、そのあとで1本ずつ順に回す。
//   **一覧のファイルを全部回したことを確かめる**：ファイルごとの集計（node の test:summary）がない・テストが0件のファイルは不合格
//   （実行されなかった・空・読み込みで落ちた・途中で process.exit した）。
// 画面のゲートのあとに、tools/shot.mjs で回す2つの段がある（M4 の終わり。D-052・H-050・H-051）：
//   long  選手の名前を8文字にして幅320で全画面と全見本を撮り、自己テストと折れ・はみ出しを見る（`--name long --sizes 320x568`。約30秒）。
//         ふつうの名前では落とせない名前の自己テスト（offer・trouble など）を、いつも効かせる
//   save  docs/qa/save-check.tpl.js（保存の【動き】m1〜m11。壊れた続きを画面の守り（D-052 (1)）が受けるか、設定・最高記録の書き方など。約80秒）
//         ゲートのテスト（DOM なし）では見つからない、画面とタイマーを通した回帰を見る。fx-check・min-play の本物のタイマーの通しは入れない（時間がかかる。M5 の総合テストで回す）
// 総合テスト（--release。T-506・PO の判断 (3)・D-058）：リリースの検証と、リリースのあとの直しで同じものを回す。ふだんの段（ビルド・テスト・静的チェック・画面・long・save・バランス）は
//   そのまま回し、そのあとに次の5段を足す（どれか1つでも不合格なら全体が不合格）。ふだんのゲート（--release なし）の段と時間は変わらない。
//   rsave    docs/qa/save-check.tpl.js を --motion normal で（保存の【動き】。既定の動きは save の段が見ている。合わせて約230秒。shot の --eval の上限 300秒に
//            収まるように、式の PART を '1'（m1〜m7）・'2'（m9〜m12・a1〜a3）に替えた2回に分ける。回545・H-079 (6)）
//   rfx      docs/qa/fx-check.tpl.js の全節（boot・budget・preset・real・title・titlereal・offer・offerpreset・news・newsreal・newspreset・year・yearpreset・
//            show・showfast・showctl・showguest・showreopen・showpreset・result・resultpreset）を既定（reduce）と --motion normal の両方で（newsreal は幅320も）。
//            1回ずつ shot を起動し、式（__MODE__）を替える。演出の【動き】の回帰
//   rmin     docs/qa/min-play.tpl.js の通しプレイ：seed 4・13・27 の2社（勇退つき。回595 から動きありは1シードずつ。回562-1 で docs/qa/find-seeds.mjs で探し直した。16・34・46 は歌手選びを4回に分けた値で勇退に着かなくなった）と seed 1〜150 の0社（50ずつ3回）を既定と normal で、
//            本物のタイマーで1年を通す __TIMER__ = 1 を1回、「止める」「代わりを探す」を押す形（止める形）を1回。1期＝最少のタップの確かめ
//   rresume  docs/qa/resume-play.tpl.js：年の始めごとに保存から開き直して通す。seed 3・8・9 の2社を既定と normal で、seed 3・8 の0社を既定で（どれもケチ進行を通る。T-620・回405。回527 で毎年ちがう企画会議の値のあとの通り道で探し直した（docs/qa/find-seeds.mjs）。回562-1（T-739 の値合わせのあと）で 4・6・12・14 がケチ進行を通らなくなり、2社 4・6・9 → 3・8・9、0社 12・14 → 3・8。0社＝社を足さないこと。開いたときのおすすめの社はそのまま＝D-072 (k1)）
//            2社は1シードずつ分けて回す（回512。3シードをまとめた normal の回が297秒で、shot の上限300秒の直前だった。通すシードと確かめは同じ）
//            T-807（M8）：抽選の5つの画面は「引く」→「次へ」（引き直しなしの1年は 11 回）。rmin の勇退のシードは目標を下げる足場なしで 32・50・94 に探し直した（上の 4・13・27 は前の値）
//            T-804（M8）：予算会議・打診・ケチ進行・好調の知らせはなくなった。2社・0社・止める形・代わりを探すの回は、当たる画面がないので同じ通り道を通る（回の構成は D の総合テストの作り直しで直す）。rfx は消えた画面の節が残っていて不合格になる（同じく D。docs/qa/m8-removed.md の T-804 の節）
//   rplay    UTA_PLAY_RUNS=10000 node --test tests/flow/uta-play.test.js tests/flow/uta-play-save.test.js（通しプレイ1万回。ランダムな操作と保存の往復。回448 で2ファイルに分けた）
//   式は shot の --eval で回す。式が 'skip' を返した・結果の行がなかった・NG の行があった・shot が不合格だった、のどれでも、その回は不合格（式の引数の間違いで「何も確かめていないのに合格」にならない）。
//   式のひな形の __名前__ を替え残したら、その回は不合格（ひな形に目印を足して、ここに足し忘れたとき）。
//   --release と一緒に付けたもの：--quick はバランス（sim）だけを省く（総合テストの5段は省かない）。--shot は画面の段だけに効く（総合テストの5段は、もともと e2e でなく shot で回す）。
//   --release と --only は一緒に使えない（終了コード 2）。総合テストの段だけを回すときは --only rsave,rfx,… と書く（--release は付けない）。
//   全体の時間は約40分以上（ふだんのゲート約8分半 ＋ 総合テスト）。ビルドの段を回さない（--only）ときは、総合テストの最初の段の前に1回ビルドする。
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
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism, tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
const release = flag('--release');
const jsonPath = value('--json');
const only = value('--only');
if (flag('--help') || argv.length) {
  console.log(
    [
      '使い方: node tools/gate.mjs [--quick] [--shot] [--release] [--only build,test,check,screen,long,save,sim,rsave,rfx,rmin,rresume,rplay] [--json PATH] [--verbose]',
      '  --quick    バランス（sim）を省く（--release と一緒でも、省くのは sim だけ）',
      '  --shot     画面の段を e2e でなく shot で回す（--release と一緒でも、効くのは画面の段だけ）',
      '  --release  総合テスト：ふだんの段のあとに rsave（save-check の normal）・rfx（fx-check の全節）・rmin（min-play）・rresume（resume-play）・rplay（通しプレイ1万回）を足す。約40分以上。--only とは一緒に使えない',
      '  --only     回す段を選ぶ。総合テストの段（rsave,rfx,rmin,rresume,rplay）もここで選べる',
    ].join('\n'),
  );
  process.exit(argv.length ? 2 : 0);
}

const ALL = ['build', 'test', 'check', 'screen', 'long', 'save', 'sim'];
const RELEASE = ['rsave', 'rfx', 'rmin', 'rresume', 'rplay']; // 総合テストの段（--release で ALL のあとに足す。T-506）
const KEYS = [...ALL, ...RELEASE];
if (release && only) {
  console.error('--release は --only と一緒に使えない（総合テストの段だけを回すときは --only rsave,rfx,rmin,rresume,rplay のように書く）');
  process.exit(2);
}
const wanted = only ? only.split(',').map((s) => s.trim()) : [...(quick ? ALL.filter((g) => g !== 'sim') : ALL), ...(release ? RELEASE : [])];
const unknown = wanted.filter((g) => !KEYS.includes(g));
if (unknown.length) {
  console.error(`知らないゲート: ${unknown.join(', ')}（使えるのは ${KEYS.join(', ')}）`);
  process.exit(2);
}

const TAIL_LINES = 40; // 不合格のときに出す出力の末尾の行数
const NOT_READY = 3; // tools/e2e.mjs の「準備が足りない」
const SIM_UNMEASURED = 3; // tools/sim.mjs の「不合格はないが、測れていない不変条件がある」

// 出力はいつも受け取る（表の「中身」と git の結果を読むため）。--verbose のときは、終わるたびに全部出す
function run(cmd, args, { echo = false, env = null } = {}) {
  const started = Date.now();
  const r = spawnSync(cmd, args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...(env ? { env: { ...process.env, ...env } } : {}) });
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


// ---- 総合テストの段（--release。T-506）----
// 式のひな形（docs/qa/*.tpl.js）の __名前__ を値で替えて一時のファイルに置き、tools/shot.mjs の --eval で回す。1回の起動が1つの「回」。
// 回の判定：shot が 0 で終わり、式の結果（[eval] の塊）が1つ以上あり、どれも先頭が ok（NG・skip・読めない形は不合格）。
const WANT_SCREENS = "['title','year','plan','sponsor','host','cast','stage','show','result','ending']"; // M8 の画面（抽選の5つは T-807）。画面が増えたら書き足す
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
// __LIVE__：1 はリールを本物の秒数で回して待つ（2社の回）。0 はリールを動かさず止まった絵にする（0社 150 シードの回。1シード約0.4秒。1にすると50シードが300秒の上限に収まらない）
const minSubs = (o) => ({ __WANT__: WANT_SCREENS, __LIVE__: String(o.live ?? 1), __SEEDS__: JSON.stringify(o.seeds), __SPON__: String(o.spon), __RETIRE__: String(o.retire || 0), __STOP__: String(o.stop || 0), __SEARCH__: String(o.search || 0), __TIMER__: String(o.timer || 0) });
const resumeSubs = (o) => ({ __WANT__: WANT_SCREENS, __SEEDS__: JSON.stringify(o.seeds), __SPON__: String(o.spon), __RETIRE__: '0', __EVERY__: '1', __STOP__: '0', __SEARCH__: '0' });
// fx-check の節（__MODE__）ごとの shot の対象。見本の節は、式が 'skip' を返さない見本だけを名前で挙げる（画面名だけだと、ほかの見本も開いて skip になる）
const FX_MODES = [
  ['boot', [], true], // 全画面・全見本（起動の直後。EV10）
  ['budget', ['budget'], false], ['preset', ['budget:spinning'], true], ['real', ['budget'], false],
  ['title', ['title'], false], ['titlereal', ['title'], false],
  ['offer', ['offer'], false], ['offerpreset', ['offer:spinning'], true],
  ['news', ['news'], false], ['newsreal', ['news'], false], ['newspreset', ['news:searching', 'news:searchfound'], true],
  ['year', ['year'], false], ['yearpreset', ['year:flash', 'year:alarm', 'year:scandal', 'year:guest'], true],
  ['show', ['show'], false], ['showfast', ['show'], false], ['showctl', ['show'], false], ['showguest', ['show'], false], ['showreopen', ['show'], false],
  ['showpreset', ['show', 'show:mid', 'show:ootori', 'show:done', 'show:grade', 'show:legend', 'show:guest'], true],
  ['result', ['show'], false],
  ['resultpreset', ['result', 'result:warned', 'result:fired', 'result:retire', 'result:penalty', 'ending', 'ending:retired', 'ending:record'], true],
];
// 見本の節（presetsOn）は、対象を名前で挙げるので --no-presets を付けない。画面1つの節は --no-presets（その画面だけを1回開く）
// min-play の勇退のシード（3つとも引き直さずに勇退に着き、合わせて全画面に出会う）。値や抽選の出し方が変わると勇退に着かなくなるので、そのたびに場面で探し直す（回448・回512）
// T-807（回586）：抽選が本番につながり、目標を下げる足場をやめたので、エンジンで seed 1〜120 から探し直した（4・13・27 → 32・50・94）
const MIN_RETIRE_SEEDS = [32, 50, 94];
const evalPlan = {
  rsave: () => [['1', '前半 m1〜m7'], ['2', '後半 m9〜m12']].map(([p, name]) => ({ label: `save-check（normal・${name}）`, tpl: 'docs/qa/save-check.tpl.js', subs: { __PART__: p }, targets: ['title'], noPresets: true, motion: 'normal' })),
  rfx: () => {
    const runs = [];
    for (const [mode, targets, presetsOn] of FX_MODES) {
      const sizes = ['390x844'];
      const base = { tpl: 'docs/qa/fx-check.tpl.js', subs: { __MODE__: mode, __TIMER__: '0' }, targets, noPresets: !presetsOn, sizes };
      // boot は全画面・全見本を開く（presetsOn で対象なし）
      for (const motion of ['reduce', 'normal']) runs.push({ ...base, label: `fx-check ${mode}（${motion === 'reduce' ? '既定' : 'normal'}）`, motion });
      if (mode === 'newsreal') for (const motion of ['reduce', 'normal']) runs.push({ ...base, label: `fx-check ${mode} 幅320（${motion === 'reduce' ? '既定' : 'normal'}）`, motion, sizes: ['320x568'] });
    }
    return runs;
  },
  rmin: () => {
    const runs = [];
    for (const motion of ['reduce', 'normal']) {
      const m = motion === 'reduce' ? '既定' : 'normal';
      // 動きあり（normal）の2社・勇退は1シードずつ（回595・T-810）：司会と演出にも抽選の演出が付き、1シード（4年）で約105秒になった。
      // 3シードをまとめると shot の --eval の上限 300秒を超える。通すシードと確かめは同じ
      for (const seeds of motion === 'normal' ? MIN_RETIRE_SEEDS.map((s) => [s]) : [MIN_RETIRE_SEEDS]) runs.push({ label: `min-play seed ${seeds.join('・')} の2社・勇退（${m}）`, tpl: 'docs/qa/min-play.tpl.js', subs: minSubs({ seeds, spon: 2, retire: 1 }), targets: ['title'], noPresets: true, motion });
      for (const [a, b] of [[1, 50], [51, 100], [101, 150]]) runs.push({ label: `min-play seed ${a}〜${b} の0社（${m}）`, tpl: 'docs/qa/min-play.tpl.js', subs: minSubs({ seeds: range(a, b), spon: 0, live: 0 }), targets: ['title'], noPresets: true, motion });
    }
    runs.push({ label: 'min-play 本物のタイマーで1年（__TIMER__ = 1。seed 18・24・2社。normal）', tpl: 'docs/qa/min-play.tpl.js', subs: minSubs({ seeds: [18, 24], spon: 2, timer: 1 }), targets: ['title'], noPresets: true, motion: 'normal' });
    runs.push({ label: 'min-play 止める形・代わりを探す（seed 32・50・94 の2社・勇退。既定）', tpl: 'docs/qa/min-play.tpl.js', subs: minSubs({ seeds: MIN_RETIRE_SEEDS, spon: 2, retire: 1, stop: 1, search: 1 }), targets: ['title'], noPresets: true, motion: 'reduce' });
    return runs;
  },
  rresume: () => [
    ...['reduce', 'normal'].flatMap((motion) => [3, 8, 9].map((seed) => ({ label: `resume-play seed ${seed} の2社（${motion === 'reduce' ? '既定' : 'normal'}）`, tpl: 'docs/qa/resume-play.tpl.js', subs: resumeSubs({ seeds: [seed], spon: 2 }), targets: ['title'], noPresets: true, motion }))),
    { label: 'resume-play seed 3・8 の0社（既定）', tpl: 'docs/qa/resume-play.tpl.js', subs: resumeSubs({ seeds: [3, 8], spon: 0 }), targets: ['title'], noPresets: true, motion: 'reduce' },
  ],
};

// shot の出力から、式の結果の塊（[eval] 名前 ＋ 本文）を取り出す。本文は次の [eval]・「n枚を撮影」の行の前まで
function evalBlocks(out) {
  const lines = out.split('\n');
  const blocks = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^\[eval\] /.test(lines[i])) continue;
    const body = [];
    for (let j = i + 1; j < lines.length && !/^\[eval\] /.test(lines[j]) && !/^\d+枚を撮影/.test(lines[j]); j++) body.push(lines[j]);
    while (body.length && body[body.length - 1] === '') body.pop();
    blocks.push({ label: lines[i].slice(7), body });
  }
  return blocks;
}
const blockVerdict = (b) => {
  const first = (b.body[0] || '').trim();
  return /^ok(\s|$)/.test(first) ? 'ok' : /^NG(\s|$)/.test(first) ? 'ng' : first === 'skip' ? 'skip' : 'unknown';
};

// 1つの回を回す。shot を起動して判定する。{ label, ok, status, seconds, why, blocks, items, out }
function evalRun(dir, i, plan) {
  const started = Date.now();
  let text = readFileSync(join(root, plan.tpl), 'utf8');
  for (const [k, v] of Object.entries(plan.subs)) text = text.split(k).join(v);
  const left = [...new Set(text.match(/__[A-Z][A-Z0-9]*__/g) || [])];
  const base = { label: plan.label, status: -1, blocks: 0, items: 0, out: '' };
  if (left.length) return { ...base, ok: false, seconds: 0, why: `式のひな形に替え残した目印がある（${left.join('・')}）` };
  const file = join(dir, `eval-${i}.js`);
  writeFileSync(file, text);
  const out = join(dir, `shots-${i}`);
  const args = ['tools/shot.mjs', ...plan.targets, ...(plan.noPresets ? ['--no-presets'] : []), '--no-build', '--sizes', (plan.sizes || ['390x844']).join(','), ...(plan.motion === 'normal' ? ['--motion', 'normal'] : []), '--out', out, '--eval', file];
  const r = node(...args);
  const blocks = evalBlocks(r.out);
  const verdicts = blocks.map(blockVerdict);
  const items = blocks.reduce((a, b) => a + b.body.slice(1).filter((l) => /^ok /.test(l)).length, 0);
  let why = '';
  if (r.status !== 0) why = `shot が ${r.status} で終わった`;
  else if (!blocks.length) why = '式の結果（[eval]）が出ていない';
  else if (verdicts.includes('skip')) why = `式が skip を返した（${verdicts.filter((v) => v === 'skip').length}件。対象や幅の引数の間違い）`;
  else if (verdicts.includes('unknown')) why = '式の結果の先頭が ok でも NG でもない';
  else if (verdicts.includes('ng')) why = `式が NG を返した（${verdicts.filter((v) => v === 'ng').length}件）`;
  return { label: plan.label, ok: !why, status: r.status, seconds: (Date.now() - started) / 1000, why, blocks: blocks.length, items, out: r.out };
}

// 総合テストの shot の段は、最初の段の前に1回だけビルドする（ビルドの段を回していないとき）。`--no-build` で回すので、古い dist を見ない
let releaseBuild = null;
function releaseReady() {
  if (releaseBuild) return releaseBuild;
  releaseBuild = wanted.includes('build') ? { status: 0, out: '' } : node('tools/build.mjs');
  return releaseBuild;
}

function evalStage(key, name, cmd) {
  const started = Date.now();
  const b = releaseReady();
  if (b.status !== 0) return { name, cmd, status: 1, seconds: (Date.now() - started) / 1000, out: `ビルドが通らない\n${b.out}`, detail: 'ビルドが通らないので回していない', runs: [] };
  const dir = mkdtempSync(join(tmpdir(), `dopa-gate-${key}-`));
  const runs = [];
  try {
    const plans = evalPlan[key]();
    plans.forEach((plan, i) => {
      process.stderr.write(`[gate]   ${key} ${i + 1}/${plans.length} ${plan.label} …\n`);
      const r = evalRun(dir, i, plan);
      runs.push(r);
      if (verbose) process.stdout.write(`${r.ok ? 'ok ' : 'NG '} ${r.label}（${r.seconds.toFixed(1)}秒）${r.why ? `：${r.why}` : ''}\n`);
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const bad = runs.filter((r) => !r.ok);
  // 不合格の回だけ、理由と NG の行と出力の末尾を出す（合格の回は1行）
  const out = runs
    .map((r) => (r.ok ? `ok  ${r.label}（${r.seconds.toFixed(1)}秒）` : [`NG  ${r.label}（${r.seconds.toFixed(1)}秒）：${r.why}`, ...r.out.split('\n').filter((l) => /^NG\s/.test(l)).slice(0, 12), ...r.out.trimEnd().split('\n').slice(-12)].join('\n')))
    .join('\n');
  const pages = runs.reduce((a, r) => a + r.blocks, 0);
  const items = runs.reduce((a, r) => a + r.items, 0);
  const detail = bad.length
    ? `${runs.length}回のうち不合格 ${bad.length}回（${bad.map((r) => r.label).slice(0, 3).join('、')}${bad.length > 3 ? ` ほか${bad.length - 3}回` : ''}）`
    : `${runs.length}回すべて合格（ページ ${pages}${items ? `・確かめ ${items}項目` : ''}）`;
  return { name, cmd, status: bad.length ? 1 : 0, seconds: (Date.now() - started) / 1000, out, detail, runs: runs.map((r) => ({ label: r.label, ok: r.ok, seconds: r.seconds, why: r.why })) };
}

// ---- 単体・通しテストの段 ----
const CONCURRENCY = availableParallelism(); // 並べて回すファイルの数（使えるコア数。親の node --test は待つだけ）
// dist/ を書く・読むテスト（ファイル名の先頭の一致）。並べると書きかけや --no-minify の dist を読むので、1本ずつ順に回す。
// 足し忘れは tests/static/gate.test.js が見つける
const SERIAL_TESTS = ['tests/build/', 'tests/static/check.test.js', 'tests/flow/selftest-power.test.js'];
// node --test に足す2つ目の報告役：ファイルごとの集計（test:summary。最後まで回ったファイルにだけ出る）と、落ちたテストの名前を1行ずつ書く
const FILE_REPORTER = `export default async function* (source) {
  for await (const e of source) {
    const d = e.data || {};
    if (e.type === 'test:summary' && d.file) yield JSON.stringify({ type: 'file', file: d.file, tests: d.counts.tests, ms: d.duration_ms }) + '\\n';
    else if (e.type === 'test:fail' && !d.todo) yield JSON.stringify({ type: 'fail', name: d.name, file: d.file, line: d.line, why: String(d.details?.error?.cause?.message ?? d.details?.error?.message ?? '').split('\\n')[0].slice(0, 160) }) + '\\n';
  }
}
`;
const posix = (file) => relative(root, file).split(sep).join('/');
const real = (file) => (existsSync(file) ? realpathSync(file) : resolve(file));

// 1組のファイルを node --test で回す。{ status, out, seconds, events }
function testBatch(dir, i, files, concurrency) {
  const reporter = join(dir, 'file-reporter.mjs');
  const log = join(dir, `files-${i}.jsonl`);
  writeFileSync(reporter, FILE_REPORTER);
  const r = node('--test', `--test-concurrency=${concurrency}`, '--test-reporter=tap', '--test-reporter-destination=stdout', `--test-reporter=${pathToFileURL(reporter).href}`, `--test-reporter-destination=${log}`, ...files);
  const events = existsSync(log) ? readFileSync(log, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  return { ...r, events };
}

const gates = {
  build() {
    const r = node('tools/build.mjs');
    const size = pick(r.out, /dist\/index\.html: (\d+ バイト（[^）]*）)/);
    return { name: 'ビルド', cmd: 'node tools/build.mjs', ...r, detail: size ? `dist/index.html ${size}` : '' };
  },
  test() {
    let listed = [];
    let listError = '';
    try {
      listed = createRequire(import.meta.url)(join(root, 'tests', 'index.js')).listTestFiles().map(posix);
    } catch (e) {
      listError = `tests/index.js から一覧を作れない：${String(e.message).split('\n')[0]}`;
    }
    const serial = listed.filter((f) => SERIAL_TESTS.some((p) => f.startsWith(p)));
    const parallel = listed.filter((f) => !serial.includes(f));
    // ファイルを1つも渡さない node --test は、既定のパターンを勝手に探すので、空の組は回さない
    const batches = [
      { files: parallel, concurrency: CONCURRENCY },
      { files: serial, concurrency: 1 },
    ].filter((b) => b.files.length);
    const dir = mkdtempSync(join(tmpdir(), 'dopa-gate-test-'));
    let done;
    try {
      done = batches.map((b, i) => testBatch(dir, i, b.files, b.concurrency));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    const events = done.flatMap((r) => r.events);
    const summaries = new Map(events.filter((e) => e.type === 'file').map((e) => [real(e.file), e]));
    // 回っていないファイル：一覧にあるのに、集計がない（実行されていない・読み込みで落ちた・途中で終わった・テストがない）か、テストが0件
    const missing = listed.filter((f) => !((summaries.get(real(join(root, f)))?.tests ?? 0) >= 1));
    const failed = events.filter((e) => e.type === 'fail');
    // 組ごとの TAP の集計を足す。どれかの組で読めなければ '?'
    const n = (k) => {
      const each = done.map((r) => pick(r.out, new RegExp(`^# ${k} (\\d+)`, 'm')));
      return each.length && each.every((v) => v !== null) ? each.reduce((a, v) => a + Number(v), 0) : '?';
    };
    const skipped = Number(n('skipped')) || 0;
    const todo = Number(n('todo')) || 0;
    const notes = [];
    if (skipped) notes.push(`テスト ${skipped}件が skip（確かめていない。合格ではない）`);
    if (todo) notes.push(`テスト ${todo}件が todo（差し戻し中の確かめ。合格ではない。docs/qa/log.md）`);
    const status = !listed.length || missing.length || done.some((r) => r.status !== 0) ? 1 : 0;
    const detail = `${n('pass')}件合格 / ${n('fail')}件不合格${skipped ? ` / skip ${skipped}件` : ''}${todo ? ` / todo ${todo}件` : ''}（全${n('tests')}件）、ファイル ${listed.length - missing.length}/${listed.length}本${missing.length ? `。回っていない：${missing.slice(0, 3).join('、')}${missing.length > 3 ? ` ほか${missing.length - 3}本` : ''}` : ''}`;
    // 不合格のときは末尾だけを出すので、落ちたテストと回っていないファイルを最後に並べる
    const tail = status
      ? [
          '',
          ...failed.slice(0, 20).map((e) => `NG ${e.name}${e.file ? `（${posix(e.file)}${e.line ? `:${e.line}` : ''}）` : ''}${e.why ? `：${e.why}` : ''}`),
          ...(failed.length > 20 ? [`NG ほか${failed.length - 20}件`] : []),
          ...missing.slice(0, 15).map((f) => `NG 回っていないファイル（テストが0件・読み込みで落ちた・途中で終わった・実行されていない）：${f}`),
          ...(listed.length ? [] : [`NG ${listError || 'tests/ の下にテストのファイルが1つもない'}`]),
          detail,
        ]
      : [];
    const cmd = [
      parallel.length ? `node --test --test-concurrency=${CONCURRENCY} <tests/ の ${parallel.length}本>` : '',
      serial.length ? `node --test --test-concurrency=1 <dist を使う ${serial.length}本>` : '',
    ].filter(Boolean).join(' → ');
    const files = events.filter((e) => e.type === 'file').map((e) => ({ file: posix(e.file), tests: e.tests, seconds: Math.round(e.ms / 100) / 10 })).sort((a, b) => b.seconds - a.seconds);
    return {
      name: '単体・通しテスト',
      cmd: cmd || 'node --test（ファイルがない）',
      status,
      seconds: done.reduce((a, r) => a + r.seconds, 0),
      out: [...done.map((r) => r.out.trimEnd()), ...tail].join('\n'),
      detail,
      notes,
      files,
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
  rsave: () => evalStage('rsave', '保存の動き（save-check・normal）', 'node tools/shot.mjs title --motion normal --eval docs/qa/save-check.tpl.js'),
  rfx: () => evalStage('rfx', '演出（fx-check）', 'node tools/shot.mjs <対象> --eval docs/qa/fx-check.tpl.js（全節×既定・normal）'),
  rmin: () => evalStage('rmin', '通しプレイ（min-play）', 'node tools/shot.mjs title --eval docs/qa/min-play.tpl.js（2社・0社・タイマー・止める形）'),
  rresume: () => evalStage('rresume', '続きからの通しプレイ（resume-play）', 'node tools/shot.mjs title --eval docs/qa/resume-play.tpl.js'),
  rplay() {
    // 通しプレイ1万回（企画書どおりの 2000 回より多い。ふだんのテストは 1000 回）。環境変数が効いていることを、出力の runs で確かめる
    const files = ['tests/flow/uta-play.test.js', 'tests/flow/uta-play-save.test.js'];
    const r = run(process.execPath, ['--test', ...files], { env: { UTA_PLAY_RUNS: '10000' }, echo: verbose });
    const n = (k) => pick(r.out, new RegExp(`^# ${k} (\\d+)`, 'm'));
    const skipped = Number(n('skipped') ?? 0);
    const todo = Number(n('todo') ?? 0);
    // 2つのファイルの両方が 10000 で回ったこと（片方だけが回った・環境変数が効かない、を合格にしない）
    const ran10000 = /uta-play 通常：.*"runs":10000\b/.test(r.out) && /uta-play 保存の往復：.*"runs":10000\b/.test(r.out);
    const g = { name: '通しプレイ1万回（uta-play）', cmd: `UTA_PLAY_RUNS=10000 node --test ${files.join(' ')}`, ...r, notes: [] };
    if (r.status === 0 && !ran10000) {
      g.status = 1;
      g.detail = 'UTA_PLAY_RUNS=10000 が効いていない（出力の runs が 10000 でない）';
    } else {
      g.detail = `${n('pass') ?? '?'}件合格 / ${n('fail') ?? '?'}件不合格${skipped ? ` / skip ${skipped}件` : ''}${todo ? ` / todo ${todo}件` : ''}、1万回`;
    }
    if (skipped) g.notes.push(`通しプレイ1万回：${skipped}件が skip（確かめていない。合格ではない）`);
    if (todo) g.notes.push(`通しプレイ1万回：${todo}件が todo（合格ではない）`);
    return g;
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
const left = ALL.filter((k) => !wanted.includes(k)); // 総合テストの段は、--release を付けなかったときも「回していないもの」に書かない（ふだんのゲートの表を変えない）
if (left.length) notRun.push(`${left.join('・')}：${only ? '--only で選ばなかった' : '--quick で省いた'}`);
for (const key of KEYS) {
  if (!wanted.includes(key)) continue;
  process.stderr.write(`[gate] ${key} …\n`);
  const g = gates[key]();
  // verdict：'pass'（合格）／ 'fail'（不合格）／ 'unmeasured'（未測定。合格ではない）。ok は 'pass' のときだけ true
  const verdict = g.unmeasured ? 'unmeasured' : g.status === 0 ? 'pass' : 'fail';
  results.push({ key, name: g.name, cmd: g.cmd, ok: verdict === 'pass', verdict, status: g.status, seconds: g.seconds, detail: g.detail, ...(g.runs ? { runs: g.runs } : {}), ...(g.files ? { files: g.files } : {}) });
  if (g.notRun) notRun.push(...g.notRun);
  if (g.notes) notes.push(...g.notes);
  if (verdict === 'fail' && !verbose) {
    console.log(`\n---- ${g.name}（${g.cmd}）の出力の末尾 ----`);
    console.log(g.out.trimEnd().split('\n').slice(-TAIL_LINES).join('\n'));
    console.log('----');
  }
  // ビルドが通らなければ、あとは回しても意味がない
  if (key === 'build' && g.status !== 0) {
    const rest = KEYS.filter((k) => k !== 'build' && wanted.includes(k));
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
  const p = resolve(root, jsonPath); // 絶対パスはそのまま（join だと作業ツリーの下に掘ってしまう。回409）
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, `${JSON.stringify({ head: rev, dirty, results, notRun, notes, ok: failed.length === 0, allPass: failed.length === 0 && unmeasured.length === 0 }, null, 1)}\n`);
}
process.exit(failed.length ? 1 : 0);
