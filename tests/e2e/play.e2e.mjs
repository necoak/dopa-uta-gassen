// 通しプレイの【動き】（T-519。持ち主：e2e）。下敷きは docs/qa/min-play.tpl.js（T-211 の通しプレイ）と docs/qa/resume-play.tpl.js（T-308 の続きからの通しプレイ）。
// 式の本体は play-page.mjs に写した（minPlay(P)・resumePlay(P)。変えたところはそのファイルの頭）。ここは、下敷きを shot で回していた形
// （tools/gate.mjs の --release の rmin・rresume）を e2e のテストにする：shot と同じページ（?screen=title&selftest）を開き、自己テストの合格を待ってから式を動かし、
// 式の NG・skip・例外・時間切れを落とす。あわせて guard（support.mjs）が集めた例外・console.error・外部への通信が0件であることを見る。
//
// 式が確かめること（下敷きのまま）：タイトルの「はじめる」から終わり（タイトルに戻る）まで、本物のボタン（ページの中の click()）だけで遊ぶ。
// 1つの画面で押した数が最少（docs/api.md 4.1節）と違えば落とす。year は、知らせのある4月1日が止まって始まり「▶ 進める」の1タップ、知らせがなければ0タップ。
// 遊ぶ道から Dopa.sim.decide を呼ばない（対照：見本の作り方では数える）。勇退は2回押し。保存しない URL で localStorage に書かない。
// resumePlay は、年の始め（4月1日）に着くたびに iframe を捨てて保存だけから開き直し、「続きから」で同じ state（JSON で同じ）の同じ年の4月1日から続ける。
//
// 下敷きでは人が出力の行を読んで確かめていた数を、ここでは期待の値と突き合わせる（式の結果の data。下の plainCheck・reelCheck・resumeCheck と各テスト）：
//   - 何も起きない年（guest・news・cut・trouble がなく、勇退もしない年）のタップ数が、待つ形（「止める」を押していない）で 19 ＋ 社数（0社 19、2社 21）、
//     知らせのある年は 1 多い（0社 20、2社 22）。続きからで開き直した年は知らせが出ないので、いつも 19 ＋ 社数
//   - 出会った画面が17（listScreens の全部。0社は news が出ないので16）
//   - リール（live）：回った数と待った数が同じで、待った実際の時間が、リールの予定の秒数（ui.motion の ms。動きを減らす設定で ×0.25）から −30〜＋120ms
//   - 本物のタイマーの年（__TIMER__ = 1）：1年目の year を本物のタイマーで待ち、知らせの回数・待った長さが予定と合う（式の中で見る）。知らせが1回以上ある
// 最後の 'play clicks' だけは、式でなく e2e の本物のクリック（locator.click）で3つの道を通す（下の説明）。
//
// 環境ごとの範囲（PLAN。報告で PO・qa に上げる）：
//   下敷きの総合テスト（rmin 10回・rresume 3回）は 390×844 の Chromium だけで約10分。4環境で全部を回すと e2e が大きく延びるので、
//   どの環境も全部のテストを1回、本当に回し（飛ばさない）、重いもの（0社のシード、normal の続きから）は環境で範囲を分ける（PLAN の zero・resume）。
//   動きの設定は fx.e2e.mjs と同じ分け方（390・320 は既定＝reduce、360×640 と WebKit は normal）。0社の続きからは、下敷きと同じく既定だけ（どの環境も reduce にして回す）。
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { guard, readSelftest } from './support.mjs';
import { minPlay, resumePlay } from './play-page.mjs';

const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// 環境ごとの動きの設定と、環境で分ける範囲：zero＝0社の通しプレイのシード（下敷きの seed 1〜150 を 50 ずつ。WebKit は 1〜50）、
// resume＝続きからの2社のシード（下敷きは 4・33・39 を既定と normal。normal は1回で約250秒かかるので、normal の2環境はシードを分けた。
// 360×640 は 4（6年。17画面）、WebKit は 1・33（1 は何も起きない年がある短い道、33 は17画面）。既定の2環境は 4・33・39 の全部）
const PLAN = {
  'chromium-390x844': { tag: '既定', media: null, zero: range(1, 50), resume: [4, 33, 39] },
  'chromium-360x640': { tag: 'normal', media: { reducedMotion: 'no-preference' }, zero: range(51, 100), resume: [4] },
  'chromium-320x568': { tag: '既定', media: null, zero: range(101, 150), resume: [4, 33, 39] },
  'webkit-390x844': { tag: 'normal', media: { reducedMotion: 'no-preference' }, zero: range(1, 50), resume: [1, 33] },
};
const REDUCE = { tag: '既定', media: { reducedMotion: 'reduce' } };

const WANT = ['title', 'year', 'budget', 'plan', 'train', 'sponsor', 'news', 'offer', 'stage', 'guest', 'cut', 'announce', 'trouble', 'order', 'show', 'result', 'ending'];
const PAGE_TITLE = 'index.test.html?screen=title&selftest'; // shot が下敷きを回していたページと同じ（保存しない起動。resumePlay の iframe は保存してよい起動）
const BASE = 19; // 何も起きない年の最少のタップ（0社。知らせのある4月1日は ＋1、社数ぶん ＋1 ずつ）

// ページの中で式を始める（待たずに戻る。e2e の evaluate は1回30秒までなので、終わりは window.__playDone を見て待つ）
const startOf = (fn) => `(P) => {
  window.__playDone = null;
  const run = ${fn.toString()};
  run(P).then(
    (r) => { window.__playDone = { r }; },
    (e) => { window.__playDone = { thrown: String((e && e.stack) || e) }; },
  );
  return true;
}`;
const START = { min: startOf(minPlay), resume: startOf(resumePlay) };

async function planOf(browser) {
  await browser.goto('about:blank');
  const [w, h] = await browser.evaluate(() => [innerWidth, innerHeight]);
  const env = `${browser.name}-${w}x${h}`;
  const plan = PLAN[env];
  expect(plan, `環境 ${env} の範囲が PLAN にない`).toBeTruthy();
  return { env, ...plan };
}

// タイトルのページを開き、自己テストのあとに式を1回動かす。結果（r）と、式の行・NG を返す
// P はページの式に渡す引数。環境で変える引数（0社のシード）は、環境の範囲（plan）から作る関数で渡す
// reduce：環境によらず動きを減らす設定で回す（下敷きが既定だけで回していたもの）
async function run(app, browser, kind, P0, limitSec, { reduce: forceReduce = false } = {}) {
  const net = await guard(browser);
  const plan0 = await planOf(browser);
  const plan = forceReduce ? { ...plan0, ...REDUCE } : plan0;
  const P = typeof P0 === 'function' ? P0(plan) : P0;
  if (plan.media) await browser.emulateMedia(plan.media);
  await app.open(PAGE_TITLE);
  const st = await readSelftest(browser);
  expect.soft(st.failed, 'title の自己テスト').toEqual([]);
  const reduce = await browser.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches);
  expect(reduce, `動きを減らす設定（${plan.env} は ${plan.tag}）`).toBe(plan.tag === '既定');
  const t0 = Date.now();
  await browser.evaluate(START[kind], { want: WANT, ...P });
  const until = t0 + limitSec * 1000;
  let done = null;
  while (Date.now() < until) {
    await new Promise((r) => setTimeout(r, 500));
    done = await browser.evaluate(() => window.__playDone);
    if (done) break;
  }
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  const label = `${kind} ${JSON.stringify(P.seeds.length > 5 ? { ...P, seeds: `${P.seeds[0]}〜${P.seeds[P.seeds.length - 1]}` } : P)}（${plan.env}・${plan.tag}・${sec}秒）`;
  expect(done, `${label}：式が ${limitSec} 秒で終わらない`).toBeTruthy();
  expect(done.thrown, `${label}：式が例外で止まった`).toBeUndefined();
  const r = done.r;
  expect(r, `${label}：式が skip を返した（開いたページが対象でない）`).not.toBe('skip');
  expect(r && typeof r.text === 'string' && r.data, `${label}：式の結果が読めない`).toBeTruthy();
  if (process.env.DOPA_PLAY_LOG) console.log(`[${label}]\n${r.text}`); // 式の行を全部出す（qa が中身を読むとき）
  expect.soft(r.data.fails, `${label}\n${r.text}`).toEqual([]);
  expect.soft(r.ok, `${label}：ok\n${r.text}`).toBe(true);
  expect.soft(r.text.split('\n')[0], `${label}：1行目`).toBe('ok');
  const problems = await browser.evaluate(() => (window.__dopaProblems || ['記録がない（guard を呼んでいない）']).slice());
  expect([...problems, ...net], '例外・console.error・外部への通信').toEqual([]);
  return { r, d: r.data, label, plan };
}

// 何も起きない年の数を、待つ形（「止める」を押していない年）の 知らせなし／あり ごとに数える。期待と違う年があれば並べる
function plainCheck(d, spon, label) {
  const want0 = BASE + spon;
  const waits = d.plain.filter((p) => !p.stops);
  const bad = waits.filter((p) => p.taps !== want0 + (p.notice ? 1 : 0)).map((p) => `seed ${p.seed} ${p.y}年目 ${p.taps} タップ（知らせ${p.notice ? 'あり' : 'なし'}。期待 ${want0 + (p.notice ? 1 : 0)}）${p.seq}`);
  expect.soft(bad, `${label}：何も起きない年のタップ数（待つ形）`).toEqual([]);
  // 止める形（その年に「止める」を押した）：「止める」1回ごとに1タップ増える（下敷きの頭の回198：2社 21 → 26）
  const badStop = d.plain.filter((p) => p.stops && p.taps !== want0 + (p.notice ? 1 : 0) + p.stops).map((p) => `seed ${p.seed} ${p.y}年目 ${p.taps} タップ（知らせ${p.notice ? 'あり' : 'なし'}・止める ${p.stops}。期待 ${want0 + (p.notice ? 1 : 0) + p.stops}）${p.seq}`);
  expect.soft(badStop, `${label}：何も起きない年のタップ数（止める形）`).toEqual([]);
  return { quiet: waits.filter((p) => !p.notice).length, notice: waits.filter((p) => p.notice).length, stopped: d.plain.length - waits.length };
}

// リールの待ち（live）：回った数と待った数が同じで、待った実際の長さが予定の ms（動きの設定の倍率つき）に合う
function reelCheck(d, label) {
  expect.soft(d.reelRuns, `${label}：リールが1回も回っていない（live で待つ形を確かめていない）`).toBeGreaterThan(0);
  expect.soft([d.waited, d.reelSkipped], `${label}：待った数・skipped`).toEqual([d.reelRuns, 0]);
  expect.soft(d.waitMs.length, `${label}：待った長さの記録`).toBe(d.reelMs.length);
  if (process.env.DOPA_PLAY_LOG) { const dv = d.waitMs.map((w, i) => w - d.reelMs[i]); console.log(`[${label}] リールの予定 ${Math.min(...d.reelMs)}〜${Math.max(...d.reelMs)}ms・待った長さ − 予定 ${Math.min(...dv)}〜${Math.max(...dv)}ms`); }
  const bad = d.waitMs.map((w, i) => [w, d.reelMs[i]]).filter(([w, ms]) => !(w >= ms - 30 && w <= ms + 120)).map(([w, ms], i) => `${i}: 待った ${w}ms・予定 ${ms}ms`);
  expect.soft(bad, `${label}：リールを待った実際の長さが予定の ms と合わない`).toEqual([]);
}

// ===== 最少のタップ：スポンサー2社・勇退（下敷きの rmin の1つめ。seed 4・33・39 に seed 1 を足した）。リールは本物の秒数で回し、止まるのを待つ =====
// seed 1 を足したわけ：4・33・39 は勇退つきだと、2年目以降に何も起きない年がない（知らせのある年の 22 を確かめられない）。seed 1 は 1年目 21・2年目 22
test('play min 2社', { timeout: 300_000 }, async ({ app, browser }) => {
  const { d, label, plan } = await run(app, browser, 'min', { seeds: [1, 4, 33, 39], spon: 2, retire: 1, live: 1, stop: 0, search: 0, timer: 0 }, 240);
  expect(d.reduced, `${label}：ui.motion.reduced()`).toBe(plan.tag === '既定');
  const n = plainCheck(d, 2, label);
  expect.soft([n.quiet > 0, n.notice > 0], `${label}：何も起きない年が 知らせなし（21）・知らせあり（22）の両方ある ${JSON.stringify(n)}`).toEqual([true, true]);
  expect.soft(d.missing, `${label}：出会わない画面`).toEqual([]);
  expect.soft(Object.keys(d.all).sort(), `${label}：出会った画面`).toEqual([...WANT].sort());
  expect.soft(d.retired, `${label}：勇退の2回押しで終わった seed`).toBeGreaterThan(0);
  expect.soft(d.noticeTaps, `${label}：知らせのある4月1日の「▶ 進める」`).toBeGreaterThan(0);
  reelCheck(d, label);
});

// ===== 最少のタップ：スポンサー0社（下敷きの rmin の seed 1〜150。環境ごとに50シード。__LIVE__ = 0） =====
test('play min 0社', { timeout: 300_000 }, async ({ app, browser }) => {
  const { d, label } = await run(app, browser, 'min', (plan) => ({ seeds: plan.zero, spon: 0, retire: 0, live: 0, stop: 0, search: 0, timer: 0 }), 240);
  const n = plainCheck(d, 0, label);
  expect.soft([n.quiet > 0, n.notice > 0], `${label}：何も起きない年が 知らせなし（19）・知らせあり（20）の両方ある ${JSON.stringify(n)}`).toEqual([true, true]);
  expect.soft(d.missing, `${label}：出会わない画面（0社は news が出ない）`).toEqual(['news']);
});

// ===== 止める形・代わりを探す（下敷きの rmin の最後。seed 4・33・39 の2社・勇退）：「止める」で1画面1タップ増え、探すと news が1タップ増える =====
test('play min 止める', { timeout: 300_000 }, async ({ app, browser }) => {
  const { d, label } = await run(app, browser, 'min', { seeds: [4, 33, 39], spon: 2, retire: 1, live: 1, stop: 1, search: 1, timer: 0 }, 240);
  plainCheck(d, 2, label);
  expect.soft(d.stopsPressed, `${label}：「止める」を押した数がリールの回った数と同じ`).toBe(d.reelRuns);
  expect.soft(d.stopsPressed, `${label}：「止める」を押していない`).toBeGreaterThan(0);
  expect.soft(d.searchedN, `${label}：「代わりのスポンサーを探す」を押していない`).toBeGreaterThan(0);
  expect.soft(d.missing, `${label}：出会わない画面`).toEqual([]);
});

// ===== 本物のタイマーで1年（__TIMER__ = 1。下敷きの rmin の seed 4・2社）=====
test('play timer', { timeout: 300_000 }, async ({ app, browser }) => {
  const { d, label, plan } = await run(app, browser, 'min', { seeds: [4], spon: 2, retire: 0, live: 1, stop: 0, search: 0, timer: 1 }, 240);
  expect.soft(d.yearReps.length, `${label}：本物のタイマーで待った year の画面`).toBeGreaterThan(0);
  expect.soft(d.yearReps.every((x) => x.year === 1 && x.seed === 4), `${label}：本物のタイマーで待ったのは1年目だけ ${JSON.stringify(d.yearReps.map((x) => x.year))}`).toBe(true);
  expect.soft(d.yearReps.reduce((a, x) => a + x.flashes, 0), `${label}：知らせ（イベントの知らせ）が1回も出ていない`).toBeGreaterThan(0);
  expect.soft(d.timerBad, `${label}：本物のタイマーの不合格`).toBe(0);
  expect.soft(d.reduced, `${label}：ui.motion.reduced()`).toBe(plan.tag === '既定');
  plainCheck(d, 2, label);
  reelCheck(d, label);
});

// ===== 続きから：年の始めごとに保存だけから開き直し、「続きから」で同じ年の4月1日から続ける（下敷きの rresume。2社は PLAN の resume のシード、0社は seed 4 を既定で） =====
function resumeCheck(d, spon, label) {
  const want = `${BASE + spon}r`;
  expect.soft(d.reopens, `${label}：続きからで開き直した数`).toBeGreaterThan(0);
  expect.soft(d.boots, `${label}：iframe を開いた数（始め ＋ 開き直し ＋ 対照）`).toBe(d.reopens + d.lines.length + 1);
  expect.soft(Object.keys(d.plainHist), `${label}：何も起きない年はどれも開き直した年で ${BASE + spon} タップ ${JSON.stringify(d.plainHist)}`).toEqual([want]);
  expect.soft(d.reopenNoNotice, `${label}：知らせのある年の始めを開き直して、知らせが消えた回`).toBeGreaterThan(0);
}
test('play resume 2社', { timeout: 300_000 }, async ({ app, browser }) => {
  const { d, label } = await run(app, browser, 'resume', (plan) => ({ seeds: plan.resume, spon: 2, retire: 0, every: 1, stop: 0, search: 0 }), 240);
  resumeCheck(d, 2, label);
  expect.soft(d.missing, `${label}：出会わない画面`).toEqual([]);
});
test('play resume 0社', { timeout: 300_000 }, async ({ app, browser }) => {
  const { d, label } = await run(app, browser, 'resume', { seeds: [4], spon: 0, retire: 0, every: 1, stop: 0, search: 0 }, 240, { reduce: true }); // 下敷きも既定だけ
  resumeCheck(d, 0, label);
});

// ===== 本物のクリック：e2e のクリック（ブラウザの本当のポインターの操作）で、タイトルから終わりまで遊ぶ =====
// 上の式は、ページの中の click()（下敷きのまま）で押す。ここは、押すボタンをページの中で決めて印（data-e2e-tap）を付け、
// e2e の locator.click() で押す（ボタンが隠れていない・見えている・押せることを、環境の大きさごとに確かめる）。
// タイマーの代わりに出すのは下敷きと同じ2つだけ（year の advance、show の perform）。リールは本物の秒数で回し（live）、止まるのを待つ。
// 数えるもの：1つの画面で押した数（最少。下敷きと同じ期待）、何も起きない年のタップ数（0社 19・20、2社 21・22）、
// ページに届いたクリックが本物（isTrusted）で、印を付けたボタンに当たったこと。
const CLICK_GAMES = [{ seed: 1, spon: 2 }, { seed: 2, spon: 0 }, { seed: 19, spon: 0 }]; // seed 1：2社で 21・22、seed 2：0社で 19、seed 19：0社で 20（知らせのある年）
const EXPECT = { budget: 2, plan: 3, train: 2, offer: 2, stage: 1, guest: 1, news: 1, announce: 1, trouble: 1, order: 1, show: 1, result: 1, ending: 1 };

// ページの中の道具（文字列にして evaluate で入れる）。step() が、いまの画面で次にすることを決める：
//   tap（押すボタンに印を付けた）・wait（リール・知らせのあいだ）・auto（year の advance・show の perform を出した）・end（タイトルに戻った）・stuck（進めない）
function installClicks() {
  const ui = Dopa.ui; const E = Dopa.engine;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const scr = () => document.getElementById('app').getAttribute('data-screen');
  const T = { trusted: 0, untrusted: 0, missed: 0, spon: 0 };
  window.__PC = T;
  document.addEventListener('click', (e) => {
    if (!e.isTrusted) { T.untrusted++; return; }
    T.trusted++;
    const t = e.target && e.target.closest ? e.target.closest('[data-e2e-tap]') : null;
    if (!t) T.missed++; else t.removeAttribute('data-e2e-tap');
  }, true);
  const mark = (b, why) => {
    $$('[data-e2e-tap]').forEach((x) => x.removeAttribute('data-e2e-tap'));
    if (!b || b.disabled) return { kind: 'stuck', sc: scr(), why: '押せない ' + why };
    b.setAttribute('data-e2e-tap', '1');
    return { kind: 'tap', sc: scr(), why, notice: why === '▶ 進める' };
  };
  T.start = (seed, spon) => { ui.startSeed = seed; T.spon = spon; ui.motion.live(true); return mark($('[data-primary]'), 'はじめる'); };
  T.step = () => {
    const sc = scr(); const st = ui.app.state;
    if (sc === 'title') return { kind: st === null ? 'end' : 'stuck', sc, why: 'title なのに state が残る' };
    const pb = $('[data-primary]');
    if ((pb && pb.textContent === '止める' && ui.reel.spinning()) || $('.screen[data-fx]')) return { kind: 'wait', sc, why: 'リール' };
    if (sc === 'year') {
      if ($('.y-news')) {
        const ys = ui.yearRun.state();
        if (!ys.paused || ys.ticking) return { kind: 'stuck', sc, why: '知らせが出ているのに止まっていない' };
        return mark($('.y-pause'), '▶ 進める');
      }
      if (ui.yearRun.state().flash || st.phase !== 'year') return { kind: 'wait', sc, why: '知らせ' }; // 本物のタイマーが先に進めた（知らせのあいだは画面 year のまま）
      if (ui.yearRun.state().paused) return { kind: 'stuck', sc, why: '知らせがないのに year が止まっている' };
      let n = 0;
      while (scr() === 'year' && ui.app.state.phase === 'year' && !$('.y-news') && n++ < 2000) { ui.act(E.actions(ui.app.state)[0]); ui.route(); } // tick と同じ（知らせは自分で消さない）
      return { kind: 'auto', sc };
    }
    if (st && sc !== st.phase) return { kind: 'stuck', sc, why: 'phase ' + st.phase + ' なのに画面 ' + sc };
    if (document.documentElement.scrollWidth > innerWidth + 1) return { kind: 'stuck', sc, why: '横スクロール' };
    if (sc === 'show') {
      if (E.view(st).show.done) return mark(pb, '結果へ');
      ui.run(ui.findAction('perform')); return { kind: 'auto', sc };
    }
    if (sc === 'sponsor' && $$('[data-sponsor][aria-pressed="true"]').length < T.spon) return mark($('[data-sponsor]:not([disabled]):not([aria-pressed="true"])'), 'スポンサー');
    if (pb && !pb.disabled) return mark(pb, sc);
    if (sc === 'plan') return $('[data-theme][aria-pressed="true"]') ? mark($('[data-host]:not([disabled])'), '司会') : mark($('[data-theme]:not([disabled])'), 'テーマ');
    if (sc === 'offer') return mark($('[data-auto]'), 'おまかせ');
    if (sc === 'cut') return mark($('[data-cut]:not([disabled])'), '削り方');
    return { kind: 'stuck', sc, why: '主ボタンが押せない' };
  };
  return true;
}

test('play clicks', { timeout: 300_000 }, async ({ app, browser }) => {
  const net = await guard(browser);
  const plan = await planOf(browser);
  if (plan.media) await browser.emulateMedia(plan.media);
  await app.open(PAGE_TITLE);
  const st = await readSelftest(browser);
  expect.soft(st.failed, 'title の自己テスト').toEqual([]);
  await browser.evaluate(`(${installClicks.toString()})()`);
  const label = `play clicks（${plan.env}・${plan.tag}）`;
  const fails = []; const plain = []; const seen = new Set(); let taps = 0; let starts = 0;
  for (const g of CLICK_GAMES) {
    const s0 = await browser.evaluate(({ seed, spon }) => window.__PC.start(seed, spon), g);
    expect(s0.kind, `${label} seed ${g.seed}：タイトルの「はじめる」 ${s0.why}`).toBe('tap');
    await browser.locator('[data-e2e-tap]').click(); starts++; // はじめるは数えない
    let visit = null; let cur = null; let lead = { taps: 0, notice: 0 }; let ended = false;
    const endVisit = () => {
      if (!visit) return;
      const v = visit; visit = null;
      if (v.sc === 'year') { if (v.taps !== (v.notice ? 1 : 0)) fails.push(`seed ${g.seed} year の1回の画面で ${v.taps} タップ（知らせ${v.notice ? 'あり' : 'なし'}）`); return; }
      const want = v.sc === 'cut' ? v.cutClicks + 1 : v.sc === 'sponsor' ? 1 + g.spon : EXPECT[v.sc];
      if (want !== undefined && v.taps !== want) fails.push(`seed ${g.seed} ${v.sc} の1回の画面で ${v.taps} タップ（最少 ${want}）`);
    };
    for (let i = 0; i < 6000; i++) {
      const s = await browser.evaluate(() => window.__PC.step());
      if (s.kind === 'end') { endVisit(); ended = true; break; }
      if (s.kind === 'stuck') { fails.push(`seed ${g.seed} ${s.sc}：${s.why}`); break; }
      seen.add(s.sc);
      if (!visit || visit.sc !== s.sc) { endVisit(); visit = { sc: s.sc, taps: 0, cutClicks: 0, notice: false }; }
      if (s.sc === 'budget' && (!cur || cur.closed)) { cur = { taps: lead.taps, notice: lead.notice, events: [], closed: false }; lead = { taps: 0, notice: 0 }; }
      if (s.kind === 'wait') { await new Promise((r) => setTimeout(r, 20)); continue; }
      if (s.kind === 'auto') continue;
      await browser.locator('[data-e2e-tap]').click();
      taps++; visit.taps++;
      if (s.notice) visit.notice = true;
      if (s.sc === 'cut' && s.why === '削り方') visit.cutClicks++;
      if (!cur || cur.closed) { if (s.sc === 'year') { lead.taps++; if (s.notice) lead.notice = 1; } continue; }
      cur.taps++;
      if (['guest', 'news', 'cut', 'trouble'].includes(s.sc) && !cur.events.includes(s.sc)) cur.events.push(s.sc);
      if (s.sc === 'result') { cur.closed = true; if (!cur.events.length) plain.push({ seed: g.seed, spon: g.spon, taps: cur.taps, notice: cur.notice }); }
    }
    if (!ended) fails.push(`seed ${g.seed}：タイトルに戻らない`);
  }
  const pc = await browser.evaluate(() => ({ trusted: window.__PC.trusted, untrusted: window.__PC.untrusted, missed: window.__PC.missed }));
  if (process.env.DOPA_PLAY_LOG) console.log(`[${label}] クリック ${taps}（はじめる ${starts}）・ページに届いた ${JSON.stringify(pc)}・出会った画面 ${seen.size}・何も起きない年 ${JSON.stringify(plain)}`);
  expect.soft(fails, label).toEqual([]);
  expect.soft(pc, `${label}：ページに届いたクリックがどれも本物で、印のボタンに当たった`).toEqual({ trusted: taps + starts, untrusted: 0, missed: 0 });
  const bad = plain.filter((p) => p.taps !== BASE + p.spon + p.notice);
  expect.soft(bad, `${label}：何も起きない年のタップ数`).toEqual([]);
  expect.soft([...new Set(plain.map((p) => p.taps))].sort(), `${label}：何も起きない年の 19・20・21・22 を本物のクリックで通った`).toEqual([19, 20, 21, 22]);
  const problems = await browser.evaluate(() => (window.__dopaProblems || ['記録がない（guard を呼んでいない）']).slice());
  expect([...problems, ...net], '例外・console.error・外部への通信').toEqual([]);
});
