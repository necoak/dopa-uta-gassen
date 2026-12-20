// 【動き】止まらない知らせと、回したあとに自分で戻る（T-607。企画書15.3、docs/backlog.md「T-607 の完了条件」の7。持ち主：e2e）
// - 知らせだけの画面（予算会議・育成スピンを回したあと＝ui.notice、ニュースの好調＝年の進行の上の知らせ .y-flash[data-flash-hold]）は、
//   触らずに待つと notice.holdSec 秒で年の進行へ戻り、触ればすぐ戻る
// - 年をまたいだ知らせ（.y-news）で年の進行が止まらない（最初の1歩の待ちが max(歩み, noticeHold) 秒に延びるだけ）
// - 打診のそろったあと・本番の全員のあと（T-619 の notice）は、T-620 まで主ボタンで止まる（T-620 でこのテストを「戻る」に書き替える）
//
// 遊ぶ起動（?seed=…。?screen= でも見本でもないので ui.still でなく、本物のタイマーで動く）を開き、タイトルの「はじめる」から始めて、
// 目的の場面の手前まではエンジンを ui.drive（見本と同じ決まった進め方）で進めてから、その画面を出す。乱数はシードで決まる。
// 待ちは本物の時間（動きを減らす設定でも noticeHold は縮まない）。ページの中で画面の目印と Dopa.ui の状態を 10ms ごとに見て測る
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, guard, waitReady } from './support.mjs';

const SEED = 11; // 1年目に 予算会議 → 企画会議 → 育成スピン → … → スポンサーの好調（news の notice.only）が出る。2年目の4月1日に年をまたいだ知らせ
const LATE = 700; // 予定より遅れてよいミリ秒（タイマーと 10ms ごとの見回りの遅れ。WebKit・2並列でも収まる幅）
const EARLY = 5; // 予定より早くてよいミリ秒（タイマーの丸め）。測り始めは、画面が待ちを始めた時刻（ui.notice.log・ui.motion.log の startedAt）か、
// 押した瞬間（document の capture で記録）にする。evaluate の往復のあとから測ると、その分だけ短く出て揺れる

// 遊ぶ起動を開き、「はじめる」を押して、want の場面まで進めてその画面を出す。返すのは着いた場面の様子
async function playTo(app, browser, want) {
  const net = await guard(browser);
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  const at = await browser.evaluate((w) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click(); // 遊ぶ形で始める（ui.startGame・ui.yearRun.reset(false)）。年の進行のタイマーはこの evaluate の中では動かない
    const nextIsBoom = (s) => {
      if (s.phase !== 'year') return false;
      const r = E.apply(s, E.actions(s)[0]); // エンジンは純粋なので、先を見るだけ（state は変えない）
      const n = r.state.phase === 'news' ? E.view(r.state).notice : null;
      return !!(n && n.only);
    };
    const until = {
      budget: (v, s) => s.phase === 'budget',
      train: (v, s) => s.phase === 'train',
      boom: (v, s) => nextIsBoom(s),
      result: (v, s) => s.phase === 'result',
      offerFull: (v, s) => s.phase === 'offer' && !!E.view(s).notice,
      showDone: (v, s) => s.phase === 'show' && !!E.view(s).show.done,
    }[w];
    if (!ui.drive(until)) return { error: `${w} に着かない（seed ${ui.app.seed}）` };
    ui.route();
    const s = ui.app.state;
    return { screen: document.getElementById('app').getAttribute('data-screen'), phase: s.phase, year: s.year, still: !!ui.still, active: ui.motion.active() };
  }, want);
  expect(at.error).toBeUndefined();
  expect(at.still).toBe(false); // 遊ぶ起動（本物のタイマーが動く）
  expect(at.active).toBe(true);
  return { at, net };
}

// 例外・console.error・外部への通信がないこと（support.mjs の guard が記録したもの）
async function noProblems(browser, net) {
  const problems = await browser.evaluate(() => window.__dopaProblems || ['記録がない（guard を呼んでいない）']);
  expect([...problems, ...net]).toEqual([]);
}

// 予算会議・育成スピンの主ボタン（回す）を押し、リールが止まって知らせだけの画面になる（.screen[data-notice="hold"]）まで待つ
async function spinToHold(browser, phase) {
  await browser.locator(`#app[data-screen="${phase}"] [data-primary]`).click();
  return browser.evaluate(async (ph) => {
    const ui = globalThis.Dopa.ui;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const lim = performance.now() + 5000;
    while (!document.querySelector('.screen[data-notice="hold"]') && performance.now() < lim) await sleep(10);
    const root = document.querySelector('.screen[data-notice="hold"]');
    if (!root) return { error: `回したあと 5 秒で知らせだけの画面にならない（画面 ${document.getElementById('app').getAttribute('data-screen')}・phase ${ui.app.state.phase}）` };
    const n = ui.notice.of();
    return {
      screen: document.getElementById('app').getAttribute('data-screen'),
      phase: ui.app.state.phase,
      want: ph,
      notice: n,
      hold: ui.notice.state(),
      ms: Number(root.getAttribute('data-notice-ms')),
      noticeHold: globalThis.Dopa.config.timing.noticeHold,
      hint: !!document.querySelector('[data-notice-hint]'),
      primary: (document.querySelector('[data-primary]') || {}).textContent || null,
    };
  }, phase);
}

function expectHold(h, phase) {
  expect(h.error).toBeUndefined();
  expect([h.screen, h.phase]).toEqual([phase, phase]);
  // view の notice（知らせだけの印と、holdSec＝config.timing.noticeHold）。tests/static/guards.test.js が「o-n-l-y と コロン」の書き方を禁じるので、配列で比べる
  expect([h.notice && h.notice.only, h.notice && h.notice.holdSec]).toEqual([true, h.noticeHold]);
  expect(h.ms).toBe(h.noticeHold * 1000); // data-notice-ms。動きを減らす設定でも縮めない
  expect(h.hold).toEqual({ phase, ms: h.ms, ticking: true }); // 待ちのタイマーが動いている
  expect(h.hint).toBe(true); // 「まもなく年の進行へ戻る・タップですぐ」
  expect(h.primary).toBe('決めて先へ'); // 主ボタンの文字と働きは前のまま
}

// 触らずに待つ。年の進行（画面 year・phase year）に戻るまでのミリ秒と、そのあいだに通った画面を返す
async function waitBack(browser, phase) {
  return browser.evaluate(async (ph) => {
    const ui = globalThis.Dopa.ui;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const scr = () => document.getElementById('app').getAttribute('data-screen');
    const t0 = performance.now();
    const seen = [];
    while (performance.now() < t0 + 6000) {
      const sc = scr();
      if (seen[seen.length - 1] !== sc) seen.push(sc);
      if (sc !== ph) break;
      await sleep(10);
    }
    const t1 = performance.now();
    const e = ui.notice.log[0];
    return {
      ms: e ? Math.round(t1 - e.startedAt) : null, // 待ちを始めた時刻（ui.notice.arm）から、年の進行に戻ったのに気づくまで
      seen,
      screen: scr(),
      phase: ui.app.state.phase,
      hold: ui.notice.state(),
      entry: e ? { name: e.name, ms: e.ms, skipped: e.skipped, len: Math.round(e.endedAt - e.startedAt) } : null,
    };
  }, phase);
}

for (const phase of ['budget', 'train']) {
  test(`notice ${phase} wait`, async ({ app, browser }) => {
    const { at, net } = await playTo(app, browser, phase);
    expect([at.screen, at.phase, at.year]).toEqual([phase, phase, 1]);
    const h = await spinToHold(browser, phase);
    expectHold(h, phase);
    const r = await waitBack(browser, phase);
    expect(r.seen).toEqual([phase, 'year']); // 知らせだけの画面から、ほかの画面を通らずに年の進行へ
    expect([r.screen, r.phase, r.hold]).toEqual(['year', 'year', null]);
    expect(r.ms).toBeGreaterThanOrEqual(h.ms - EARLY); // holdSec より早く戻らない
    expect(r.ms).toBeLessThanOrEqual(h.ms + LATE); // holdSec で戻る
    expect(r.entry).toMatchObject({ name: `notice:${phase}`, ms: h.ms, skipped: false }); // 時間が来て戻った（押して飛ばしたのではない）
    expect(r.entry.len).toBeGreaterThanOrEqual(h.ms - 1);
    expect(r.entry.len).toBeLessThanOrEqual(h.ms + LATE);
    await noProblems(browser, net);
  });

  test(`notice ${phase} touch`, async ({ app, browser }) => {
    const { at, net } = await playTo(app, browser, phase);
    expect([at.screen, at.phase, at.year]).toEqual([phase, phase, 1]);
    const h = await spinToHold(browser, phase);
    expectHold(h, phase);
    // 主ボタンでない所（「タップですぐ」の1行）を押す。画面のどこを押してもすぐ戻る
    await browser.locator('[data-notice-hint]').click();
    const r = await browser.evaluate(() => {
      const ui = globalThis.Dopa.ui;
      const e = ui.notice.log[0];
      return {
        screen: document.getElementById('app').getAttribute('data-screen'),
        phase: ui.app.state.phase,
        hold: ui.notice.state(),
        entry: e ? { name: e.name, ms: e.ms, skipped: e.skipped, len: Math.round(e.endedAt - e.startedAt) } : null,
      };
    });
    expect([r.screen, r.phase, r.hold]).toEqual(['year', 'year', null]); // 押したらすぐ年の進行（待ちの途中）
    expect(r.entry).toMatchObject({ name: `notice:${phase}`, ms: h.ms, skipped: true });
    expect(r.entry.len).toBeLessThan(h.ms - 500); // holdSec を待たずに戻った
    await noProblems(browser, net);
  });
}

// ニュースの好調：年の進行の上の知らせ（.y-flash[data-flash-hold]）として出し、ニュースの画面へ移らずに年の進行を続ける
async function waitBoomFlash(browser) {
  return browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const scr = () => document.getElementById('app').getAttribute('data-screen');
    const lim = performance.now() + 5000;
    const seen = [];
    while (performance.now() < lim) {
      if (seen[seen.length - 1] !== scr()) seen.push(scr());
      if (document.querySelector('.y-flash[data-flash-hold]')) break;
      await sleep(10);
    }
    const box = document.querySelector('.y-flash[data-flash-hold]');
    const f = ui.yearRun.state().flash;
    return {
      found: !!box,
      seen,
      phase: ui.app.state.phase,
      flash: f ? { key: f.key, hold: f.hold, left: f.left } : null,
      fx: (document.querySelector('#app > .screen') || { getAttribute: () => null }).getAttribute('data-fx'),
      notice: globalThis.Dopa.engine.view(ui.app.state).notice,
      noticeHold: globalThis.Dopa.config.timing.noticeHold,
    };
  });
}

function expectBoom(b) {
  expect(b.found).toBe(true);
  expect(b.seen).toEqual(['year']);
  expect(b.phase).toBe('news'); // エンジンは好調の news に着いている（画面は year のまま）
  expect([b.notice && b.notice.only, b.notice && b.notice.holdSec]).toEqual([true, b.noticeHold]);
  expect(b.flash).toEqual({ key: 'news', hold: true, left: b.noticeHold * 1000 });
  expect(b.fx).toBe('flash:notice');
}

test('notice boom wait', async ({ app, browser }) => {
  const { at, net } = await playTo(app, browser, 'boom');
  expect([at.screen, at.phase, at.year]).toEqual(['year', 'year', 1]);
  const b = await waitBoomFlash(browser);
  expectBoom(b);
  const r = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const scr = () => document.getElementById('app').getAttribute('data-screen');
    const t0 = performance.now();
    const seen = [];
    while (performance.now() < t0 + 6000) {
      if (seen[seen.length - 1] !== scr()) seen.push(scr());
      if (!document.querySelector('.y-flash[data-flash-hold]')) break;
      await sleep(10);
    }
    const t1 = performance.now();
    const e = ui.motion.log.find((x) => x.name === 'flash:notice');
    return {
      ms: e ? Math.round(t1 - e.startedAt) : null, // 知らせを出した時刻（ui.motion.begin）から、消えたのに気づくまで
      seen,
      screen: scr(),
      phase: ui.app.state.phase,
      ticking: ui.yearRun.state().ticking,
      paused: ui.yearRun.state().paused,
      entry: e ? { key: e.key, ms: e.ms, skipped: e.skipped, len: Math.round(e.endedAt - e.startedAt) } : null,
    };
  });
  expect(r.seen).toEqual(['year']); // ニュースの画面へ移らない
  expect([r.screen, r.phase]).toEqual(['year', 'year']); // proceed を出して年の進行へ
  expect([r.ticking, r.paused]).toEqual([true, false]); // 年の進行が続く
  expect(r.ms).toBeGreaterThanOrEqual(b.noticeHold * 1000 - EARLY);
  expect(r.ms).toBeLessThanOrEqual(b.noticeHold * 1000 + LATE);
  expect(r.entry).toMatchObject({ key: 'noticeHold', ms: b.noticeHold * 1000, skipped: false });
  await noProblems(browser, net);
});

test('notice boom touch', async ({ app, browser }) => {
  const { at, net } = await playTo(app, browser, 'boom');
  expect([at.screen, at.phase, at.year]).toEqual(['year', 'year', 1]);
  const b = await waitBoomFlash(browser);
  expectBoom(b);
  await browser.locator('.y-flash[data-flash-hold]').click();
  const r = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    const e = ui.motion.log.find((x) => x.name === 'flash:notice');
    return {
      screen: document.getElementById('app').getAttribute('data-screen'),
      phase: ui.app.state.phase,
      flash: !!document.querySelector('.y-flash'),
      ticking: ui.yearRun.state().ticking,
      paused: ui.yearRun.state().paused,
      entry: e ? { key: e.key, skipped: e.skipped, len: Math.round(e.endedAt - e.startedAt) } : null,
    };
  });
  expect([r.screen, r.phase, r.flash]).toEqual(['year', 'year', false]); // 押したらすぐ年の進行（ニュースの画面へ移らない）
  expect([r.ticking, r.paused]).toEqual([true, false]);
  expect(r.entry).toMatchObject({ key: 'noticeHold', skipped: true });
  expect(r.entry.len).toBeLessThan(b.noticeHold * 1000 - 500);
  await noProblems(browser, net);
});

// 年をまたいだ知らせ：1年目の結果の「次の年へ」で2年目の4月1日へ。知らせ（.y-news）が出ても年の進行は止まらない
async function toNewYear(app, browser) {
  const { at, net } = await playTo(app, browser, 'result');
  expect([at.screen, at.phase, at.year]).toEqual(['result', 'result', 1]);
  const next = await browser.evaluate(() => {
    const p = document.querySelector('#app[data-screen="result"] [data-primary]');
    return p ? p.textContent : null;
  });
  expect(next).toBe('次の年へ');
  // 押した瞬間を記録する（年の進行の最初の1歩のタイマーは、この押し方の中で入る）
  await browser.evaluate(() => document.addEventListener('click', () => { window.__clickAt = performance.now(); }, { capture: true, once: true }));
  await browser.locator('#app[data-screen="result"] [data-primary]').click();
  const y = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const s = ui.app.state;
    const v = E.view(s);
    const ys = ui.yearRun.state();
    const t = globalThis.Dopa.config.timing;
    return {
      screen: document.getElementById('app').getAttribute('data-screen'),
      phase: s.phase,
      year: s.year,
      day: s.day,
      news: !!document.querySelector('.y-news'),
      notice: ui.newYearNotice.get(),
      paused: ys.paused,
      ticking: ys.ticking,
      wait: ys.wait,
      want: Math.max(t[v.period.key], t.noticeHold) * 1000,
      step: t[v.period.key] * 1000,
      pause: (document.querySelector('.y-pause') || {}).textContent || null,
    };
  });
  expect([y.screen, y.phase, y.year, y.day]).toEqual(['year', 'year', 2, 0]);
  expect(y.news).toBe(true);
  expect(y.notice && y.notice.year).toBe(2);
  expect([y.paused, y.ticking]).toEqual([false, true]); // 止まらない（D-051 の「止めて始める」はやめた）
  expect(y.pause).toBe('■ 止める'); // 主ボタンは「▶ 進める」でない
  expect(y.wait).toBe(y.want); // 最初の1歩の待ちが max(歩み, noticeHold) 秒
  return { y, net };
}

test('newyear notice wait', async ({ app, browser }) => {
  const { y, net } = await toNewYear(app, browser);
  // 触らずに待つ：最初の1歩（day が進む）で知らせが消え、そのあとも年の進行が続く（2歩目も勝手に進む）
  const r = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const t0 = window.__clickAt; // 「次の年へ」を押した瞬間
    const day0 = ui.app.state.day;
    while (ui.app.state.day === day0 && performance.now() < t0 + 8000) await sleep(10);
    const t1 = performance.now();
    const first = { day: ui.app.state.day, news: !!document.querySelector('.y-news'), notice: ui.newYearNotice.get() };
    const day1 = ui.app.state.day;
    while (ui.app.state.day === day1 && ui.app.state.phase === 'year' && performance.now() < t1 + 4000) await sleep(10);
    return {
      clicked: typeof t0 === 'number',
      firstMs: Math.round(t1 - t0),
      first,
      moved: ui.app.state.day !== day1 || ui.app.state.phase !== 'year',
      paused: ui.yearRun.state().paused,
    };
  });
  expect(r.clicked).toBe(true);
  expect(r.first.day).toBeGreaterThan(0);
  expect(r.firstMs).toBeGreaterThanOrEqual(y.want - EARLY); // 知らせを読めるだけ待ってから
  expect(r.firstMs).toBeLessThanOrEqual(y.want + LATE); // 押さずに進みが始まる
  expect([r.first.news, r.first.notice]).toEqual([false, null]); // 最初の1歩で知らせが消える
  expect(r.moved).toBe(true); // そのあとも止まらない
  expect(r.paused).toBe(false);
  await noProblems(browser, net);
});

test('newyear notice touch', async ({ app, browser }) => {
  const { y, net } = await toNewYear(app, browser);
  await browser.locator('.y-news').click(); // 押すと知らせが消える。年の進行はそのまま
  const r = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const after = { news: !!document.querySelector('.y-news'), notice: ui.newYearNotice.get(), paused: ui.yearRun.state().paused, ticking: ui.yearRun.state().ticking, wait: ui.yearRun.state().wait, day: ui.app.state.day };
    const t0 = performance.now();
    while (ui.app.state.day === after.day && ui.app.state.phase === 'year' && performance.now() < t0 + 4000) await sleep(10);
    return { after, moved: ui.app.state.day !== after.day || ui.app.state.phase !== 'year', ms: Math.round(performance.now() - t0) };
  });
  expect([r.after.news, r.after.notice, r.after.paused, r.after.ticking]).toEqual([false, null, false, true]);
  expect(r.after.wait).toBe(y.step); // 知らせのない1歩の待ちに入れ直す
  expect(r.moved).toBe(true);
  expect(r.ms).toBeLessThanOrEqual(y.step + LATE);
  await noProblems(browser, net);
});

// T-619 の notice（打診のそろったあと・本番の全員のあと）は、T-620 まで主ボタンで止まる（「T-607 の完了条件」の3）。
// T-620 で「触らずに戻る・触ればすぐ戻る」に書き替える
for (const [want, phase] of [['offerFull', 'offer'], ['showDone', 'show']]) {
  test(`notice ${phase} stays until T-620`, async ({ app, browser }) => {
    const { at, net } = await playTo(app, browser, want);
    expect([at.screen, at.phase]).toEqual([phase, phase]);
    const r = await browser.evaluate(async (ph) => {
      const ui = globalThis.Dopa.ui;
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      const before = { notice: globalThis.Dopa.engine.view(ui.app.state).notice, of: ui.notice.of(), hold: ui.notice.state(), mark: !!document.querySelector('.screen[data-notice="hold"]'), hint: !!document.querySelector('[data-notice-hint]') };
      const j0 = JSON.stringify(ui.app.state);
      await sleep(globalThis.Dopa.config.timing.noticeHold * 1000 + 1000);
      return { before, screen: document.getElementById('app').getAttribute('data-screen'), same: JSON.stringify(ui.app.state) === j0, phase: ui.app.state.phase, want: ph };
    }, phase);
    expect(r.before.notice && r.before.notice.only).toBe(true); // エンジンは知らせだけの印を付けている（T-619）
    expect([r.before.of, r.before.hold, r.before.mark, r.before.hint]).toEqual([null, null, false, false]); // 画面は待ちを入れない
    expect([r.screen, r.phase, r.same]).toEqual([phase, phase, true]); // holdSec ＋1秒たっても動かない
    await noProblems(browser, net);
  });
}
