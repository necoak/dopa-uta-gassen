// 演出・音・振動の【動き】（T-518。持ち主：e2e）。下敷きは docs/qa/fx-check.tpl.js（qa の式。回220 の37回、総合テストの rfx の48回）。
// 式の本体は fx-page.mjs に写した（fxPage(MODE)。変えたところはそのファイルの頭）。ここは、下敷きを shot で回していた形（tools/gate.mjs の FX_MODES）を
// e2e のテストにする：節（MODE）ごとに、shot と同じページ（?screen=…&preset=…&selftest）を開き、自己テストの合格を待ってから式を動かし、
// 式の NG の行・skip・例外・時間切れを落とす。あわせて guard（support.mjs）が集めた例外・console.error・外部への通信が0件であることを見る。
// 式が確かめること（下敷きのまま）：リールと知らせの data-reel・data-fx の移り、ui.motion.log の ms（動きを減らす設定で ×0.25、早送りで ÷3）と実際の長さ、
// 「止める」で state が同じ・エンジンに出さない、音・振動を求める並び（docs/api.md 9節の FX8 の表）、見本・?selftest で鳴らさない、
// AudioContext を最初のタップの前に作らない、画面を離れると止まる、動きを減らす設定で CSS の @keyframes が走らない（40ms ごとの標本）。
//
// 動きの設定と環境（T-518 で決めた。報告で PO に上げた）：
//   下敷きは 390×844 の Chromium だけで、各節を既定（reduce）と normal の2回回していた（1回あたり合わせて約12分）。e2e は登録したテストを4環境すべてで回し、
//   テストを飛ばす書き方は使わない（tests/static/guards.test.js）。そこで節ごとに1つのテストにし、動きの設定を環境で分ける（PLAN）。どの環境も全部の節を1回、本当に回す。
//     chromium-390x844 → 既定（reduce。下敷きの既定と同じ）
//     chromium-360x640 → normal
//     chromium-320x568 → 既定（幅320。下敷きは newsreal だけ幅320で回していた）
//     webkit-390x844   → normal（iPhone の Safari の代わり。動きを減らさない、いちばん多い設定）
//   これで Chromium は既定と normal の両方、WebKit は normal を回す（WebKit の既定は回さない。案は報告に書いた）。
//   normal は e2e.config.mjs を変えずに、テストの中で browser.emulateMedia で替えてから開く（基準画像は reduce のまま）。
//   式は matchMedia を作り物にして、1回の中でも reduce と normal の倍率を比べる（下敷きのまま）。
//
// guard との関係：guard は navigator.userActivation を「操作なし」に固定する。式はページの中で click() を呼び、e2e のクリックは使わない。
//   - 見本・?selftest のページ（ui.still）では、式は「鳴らしていない（played false・why still）・AudioContext を作っていない」を見る。固定とぶつからない
//   - 本物の起動（real・titlereal・newsreal）は、下敷きのとおりページの中の srcdoc の iframe で行う。guard の固定は iframe にも入るが、式が iframe の頭で
//     userActivation を自分の作り物（window.__act）に置きかえ、「タップの前（__act false）は locked で AudioContext を作らない → タップ（__act true と pointerdown）
//     のあと作る」を見る
//   - 本物の起動の1枚を e2e の本物のクリックで押して確かめる形は、下の 'fx tap'。guard の固定のまま e2e がクリックしても AudioContext を作らない
//     （e2e の evaluate とクリックで、ブラウザの本当の userActivation は true になっている）→ テストが「タップあり」に切りかえてから e2e がクリックすると作る
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, guard, loadTargets, pathOf, readSelftest, waitReady } from './support.mjs';
import { fxPage } from './fx-page.mjs';

// 環境ごとの動きの設定（上の説明）
const PLAN = {
  'chromium-390x844': { tag: '既定', media: null },
  'chromium-360x640': { tag: 'normal', media: { reducedMotion: 'no-preference' } },
  'chromium-320x568': { tag: '既定', media: null },
  'webkit-390x844': { tag: 'normal', media: { reducedMotion: 'no-preference' } },
};

// ページの中で式を始める（待たずに戻る。e2e の evaluate は1回30秒までなので、終わりは window.__fxDone を見て待つ）
const START = `(mode) => {
  window.__fxDone = null;
  const run = ${fxPage.toString()};
  run(mode).then(
    (r) => { window.__fxDone = { r }; },
    (e) => { window.__fxDone = { thrown: String((e && e.stack) || e) }; },
  );
  return true;
}`;

// 節と開くページ（tools/gate.mjs の FX_MODES と同じ。boot は全画面・全見本）。limit は1ページの式の上限（秒）
const MODES = [
  { mode: 'budget', targets: ['budget'], limit: 120 },
  { mode: 'preset', targets: ['budget:spinning'], limit: 30 },
  { mode: 'real', targets: ['budget'], limit: 60 },
  { mode: 'title', targets: ['title'], limit: 120 },
  { mode: 'titlereal', targets: ['title'], limit: 120 },
  { mode: 'train', targets: ['train'], limit: 120 },
  { mode: 'offer', targets: ['offer'], limit: 120 },
  { mode: 'trainpreset', targets: ['train:spinning'], limit: 30 },
  { mode: 'offerpreset', targets: ['offer:spinning'], limit: 30 },
  { mode: 'news', targets: ['news'], limit: 120 },
  { mode: 'newsreal', targets: ['news'], limit: 60, both: ['chromium-320x568'] }, // 下敷きは幅320でも既定と normal の両方（揺れの横はみ出し）
  { mode: 'newspreset', targets: ['news:searching', 'news:searchfound'], limit: 30 },
  { mode: 'year', targets: ['year'], limit: 180 },
  { mode: 'yearpreset', targets: ['year:flash', 'year:alarm', 'year:scandal', 'year:guest'], limit: 30 },
  { mode: 'show', targets: ['show'], limit: 180 },
  { mode: 'showfast', targets: ['show'], limit: 180 },
  { mode: 'showctl', targets: ['show'], limit: 180 },
  { mode: 'showguest', targets: ['show'], limit: 120 },
  { mode: 'showreopen', targets: ['show'], limit: 120 },
  { mode: 'showpreset', targets: ['show', 'show:mid', 'show:ootori', 'show:done', 'show:grade', 'show:legend', 'show:guest'], limit: 30 },
  { mode: 'result', targets: ['show'], limit: 180 },
  { mode: 'resultpreset', targets: ['result', 'result:warned', 'result:fired', 'result:retire', 'result:penalty', 'ending', 'ending:retired', 'ending:record'], limit: 30 },
];
const BOOT = loadTargets().map((t) => (t.preset ? `${t.screen}:${t.preset}` : t.screen)); // 全画面・全見本（targets.json）

const targetOf = (name) => {
  const [screen, preset] = name.split(':');
  return { screen, preset: preset || null };
};

// いまの環境の名前（e2e.config.mjs の名前と同じ形）と、その環境の動きの設定。知らない環境なら落とす（黙って何もしない、をしない）
async function planOf(browser) {
  await browser.goto('about:blank');
  const [w, h] = await browser.evaluate(() => [innerWidth, innerHeight]);
  const env = `${browser.name}-${w}x${h}`;
  const plan = PLAN[env];
  expect(plan, `環境 ${env} の動きの設定が PLAN にない`).toBeTruthy();
  return { env, ...plan };
}

// 1ページで式を1回動かす。結果の行（ok と NG）を返す
async function runOne(browser, mode, limitSec) {
  await browser.evaluate(START, mode);
  const until = Date.now() + limitSec * 1000;
  let done = null;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 300));
    done = await browser.evaluate(() => window.__fxDone);
    if (done) break;
  }
  if (!done) return { ng: [`式が ${limitSec} 秒で終わらない`], lines: [] };
  if (done.thrown) return { ng: [`式が例外で止まった：${done.thrown}`], lines: [] };
  const r = done.r;
  if (r === 'skip') return { ng: ['式が skip を返した（開いたページが節の対象でない）'], lines: [] };
  if (!r || typeof r !== 'object' || typeof r.text !== 'string') return { ng: [`式の結果が読めない：${JSON.stringify(r)}`], lines: [] };
  const lines = r.text.split('\n');
  const ng = lines.filter((l) => /^\s*NG /.test(l));
  if (r.ok !== true && !ng.length) ng.push(`ok が ${r.ok} なのに NG の行がない`);
  if (r.ok === true && ng.length) ng.push('ok が true なのに NG の行がある');
  if (!lines.some((l) => /^ok /.test(l))) ng.push('ok の行が1つもない（何も確かめていない）');
  return { ng, lines };
}

const NORMAL = { tag: 'normal', media: { reducedMotion: 'no-preference' } };
const REDUCE = { tag: '既定', media: { reducedMotion: 'reduce' } };

// 節を1つ回す：その環境の動きの設定で、節のページを順に開き、自己テストのあとに式を動かす。m.both に入る環境では既定と normal の両方
async function runMode(app, browser, m) {
  const net = await guard(browser);
  const plan = await planOf(browser);
  const runs = (m.both || []).includes(plan.env) ? [{ ...plan, ...REDUCE }, { ...plan, ...NORMAL }] : [plan];
  const problems = [];
  for (const p of runs) {
    if (p.media) await browser.emulateMedia(p.media);
    for (const name of m.targets) {
      await app.open(pathOf(targetOf(name)));
      const st = await readSelftest(browser);
      expect.soft(st.failed, `${name} の自己テスト`).toEqual([]);
      const reduce = await browser.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
      expect(reduce, `${name} の動きを減らす設定（${p.env} は ${p.tag}）`).toBe(p.tag === '既定');
      const r = await runOne(browser, m.mode, m.limit);
      if (process.env.DOPA_FX_LOG) console.log(`[fx-check ${m.mode}（${p.env}・${p.tag}）${name}]\n${r.lines.join('\n')}`); // 式の行を全部出す（qa が中身を読むとき）
      expect.soft(r.ng, `fx-check ${m.mode}（${p.env}・${p.tag}）${name}\n${r.lines.join('\n')}`).toEqual([]);
      problems.push(...(await browser.evaluate(() => (window.__dopaProblems || ['記録がない（guard を呼んでいない）']).slice())).map((x) => `${name}: ${x}`));
    }
  }
  expect([...problems, ...net], '例外・console.error・外部への通信').toEqual([]);
}

// (A) boot：起動の直後。全画面・全見本・?selftest で、鳴らしていない・振動していない・AudioContext を作っていない・演出が動いていない・live でない
test('fx boot', { timeout: 600_000 }, async ({ app, browser }) => {
  expect(BOOT.length, 'targets.json が読めない').toBeGreaterThan(0);
  await runMode(app, browser, { mode: 'boot', targets: BOOT, limit: 30 });
});

for (const m of MODES) {
  test(`fx ${m.mode}`, { timeout: (m.limit * m.targets.length + 60) * 1000 }, async ({ app, browser }) => {
    await runMode(app, browser, m);
  });
}

// ===== tap：本物の起動の1枚で、e2e の本物のクリックが「最初のタップ」になるまで AudioContext を作らない =====
// 開くのは引数なしの1枚（ui.still でない。?selftest もない）。AudioContext の作りを数える（作り物の AudioContext にはしない。数えるだけ）。
// 1) 開いた直後と、e2e の evaluate を何度も呼んだあと（ブラウザの本当の userActivation は true になる）：作っていない
// 2) guard の固定（操作なし）のまま、e2e の本物のクリックで試聴の面を開き、曲を押す：文書の最初のタップは来る（tapped true）が、作らない。曲は locked
// 3) テストが「タップあり」（navigator.userActivation を true）に切りかえてから、e2e の本物のクリックで曲を押す：その pointerdown で1つだけ作り、曲は played
// 4) 曲を止め、もう一度押しても AudioContext は1つのまま。例外・console.error・外部への通信は0件
test('fx tap', async ({ app, browser }) => {
  const net = await guard(browser);
  await browser.addInitScript(() => {
    const w = window;
    w.__acMade = 0;
    for (const k of ['AudioContext', 'webkitAudioContext']) {
      const C = w[k];
      if (typeof C !== 'function') continue;
      w[k] = new Proxy(C, { construct(target, args, nt) { w.__acMade++; return Reflect.construct(target, args, nt); } });
    }
  });
  await app.open(PAGE);
  await waitReady(browser);
  const read = () => browser.evaluate(() => {
    const u = window.Dopa.ui; const l = u.sound.log[0] || null;
    return {
      screen: document.getElementById('app').getAttribute('data-screen'), still: u.still, selftest: !!u.params.selftest,
      created: u.sound.created(), made: window.__acMade, tapped: u.sound.tapped(), hasAudio: typeof (window.AudioContext || window.webkitAudioContext) === 'function',
      act: [navigator.userActivation.isActive, navigator.userActivation.hasBeenActive],
      last: l && { name: l.name, played: l.played, why: l.why || null }, playing: u.music.playing(),
      on: Array.from(document.querySelectorAll('.tt-tune.on')).map((b) => b.getAttribute('data-genre') + ':' + b.getAttribute('data-tune')),
    };
  });
  let s = await read();
  for (let i = 0; i < 5; i++) s = await read(); // e2e の evaluate を何度も呼ぶ（ページは本当は「操作の直後」になる）
  expect(s.hasAudio, 'この環境に Web Audio がない（確かめられない）').toBe(true);
  expect([s.screen, s.still, s.selftest], '1) 本物の起動のタイトル').toEqual(['title', false, false]);
  expect([s.created, s.made, s.tapped, s.act], '1) タップの前：AudioContext なし・タップなし・guard の固定は操作なし').toEqual([false, 0, false, [false, false]]);

  await browser.locator('[data-face-open="sounds"]').click();
  await browser.locator('.tt-tune[data-genre="enka"][data-tune="1"]').click();
  s = await read();
  expect([s.tapped, s.created, s.made], '2) guard の固定のまま本物のクリック：タップは来るが AudioContext を作らない').toEqual([true, false, 0]);
  expect([s.last, s.on], '2) 曲は求めるが鳴らさない（locked）').toEqual([{ name: 'music:enka:1', played: false, why: 'locked' }, ['enka:1']]);
  await browser.locator('.tt-tune[data-genre="enka"][data-tune="1"]').click(); // 止める
  expect((await read()).playing, '2) もう一度押すと止まる').toBe(null);

  await browser.evaluate(() => { navigator.userActivation = { isActive: true, hasBeenActive: true }; }); // テストが「タップあり」を宣言する（guard が書きかえられる形にしてある）
  expect((await read()).made, '3) 切りかえただけでは作らない（タップの処理の中でだけ作る）').toBe(0);
  await browser.locator('.tt-tune[data-genre="kayo"][data-tune="2"]').click();
  s = await read();
  expect([s.created, s.made], '3) タップのあとの本物のクリック：AudioContext を1つ作る').toEqual([true, 1]);
  expect([s.last, s.playing, s.on], '3) 曲が played').toEqual([{ name: 'music:kayo:2', played: true, why: null }, { genre: 'kayo', tune: 2 }, ['kayo:2']]);
  await browser.locator('.tt-tune[data-genre="kayo"][data-tune="2"]').click(); // 止める
  await browser.locator('.tt-tune[data-genre="now"][data-tune="1"]').click();
  s = await read();
  expect([s.made, s.last && s.last.played], '4) 2曲目も鳴り、AudioContext は1つのまま').toEqual([1, true]);
  await browser.locator('[data-back]').click();
  s = await read();
  expect([s.playing, s.made], '4) もどると曲が止まる').toEqual([null, 1]);
  const problems = await browser.evaluate(() => (window.__dopaProblems || ['記録がない（guard を呼んでいない）']).slice());
  expect([...problems, ...net], '例外・console.error・外部への通信').toEqual([]);
});
