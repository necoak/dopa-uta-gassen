// 【動き】声がけ会議（画面 booking。T-709。企画書16.2・16.3、docs/backlog.md「T-709 の完了条件」の11、D-078 (2)。持ち主：e2e）
// - 枠を押して歌手を選ぶと、合計（いま払う・発表で払う）と両方引いた残りの字が変わり、6つの枠の面に戻る。選んだとおりの額が年の進行の予算から減る
// - おすすめのまま「決めて先へ」1タップで年の進行に戻り、予算の残りが減って、年の進行が続く
// - 予算を超えるときだけ、主ボタンのすぐ上に「すぐケチ進行になる」と出て、決めると本当にすぐケチ進行になる（見本 booking:tight）
// - 二度押しの守り（H-065 (1)(5)）：「決めて先へ」の2回目が年の進行の「早送り」「止める」に当たっても、枠の2回目が一覧の歌手に当たっても受けない
//
// 押すのは全部 locator.click() か browser.mouse（ブラウザに届く本物の入力）。面が替わって・年の進行に入って ui.notice.tapGuardMs までのタップは
// 画面が受けないので、その守りが明けるのを待ってから押す（守りを確かめるテストだけ、明ける前に押す）。
// 額は画面の字から読む。億円の小数1けたの足し算なので、0.1億円の整数にして比べる
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, guard, logSeed, pathOf, waitReady } from './support.mjs';

const SEED = 11; // 1年目の声がけ会議を探し始めるシード。額や歌手は決め打ちにせず、画面から読む（エンジンの乱数の道はタスクごとに変わる）
const TRIES = 100; // 探すシードの数
const ROOM = 1; // おすすめのまま決めたあとに残っていてほしい額（億円）。予算に余裕のある会議で確かめる（足りない会議は見本 booking:tight）
const DOUBLE_GAP = 100; // 指の二度押しの間（ミリ秒）

// 画面の字（枠・合計・注意・主ボタン）と、エンジンの残り
const read = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  const text = (sel) => (document.querySelector(sel) || {}).textContent ?? null;
  // 目に見えている（画面の中にあり、ほかのものに隠れていない）
  const seen = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  };
  const root = document.querySelector('.screen.booking');
  const v = globalThis.Dopa.engine.view(ui.app.state);
  return {
    screen: document.getElementById('app').getAttribute('data-screen'),
    phase: ui.app.state.phase,
    mode: root ? root.getAttribute('data-mode') : null,
    slots: [...document.querySelectorAll('.bk-slot[data-slot]')].map((b) => ({
      key: b.getAttribute('data-slot'),
      singer: b.getAttribute('data-slot-singer') || null,
      name: (b.querySelector('.bk-name') || {}).textContent ?? null,
      cost: (b.querySelector('[data-cost]') || {}).textContent ?? null,
    })),
    deposit: text('.bk-deposit .bk-total-num'),
    rest: text('.bk-rest .bk-total-num'),
    after: text('.bk-after .bk-total-num'),
    over: text('[data-over]'),
    overSeen: seen('[data-over]'),
    primary: text('#app [data-primary]'),
    primarySeen: seen('#app [data-primary]'),
    left: v.budget.left,
  };
});

// 「1.4億円」「−2.3億円」「0.2」→ 0.1億円の整数
function tenths(text) {
  const m = /^([−-]?)(\d+(?:\.\d)?)(?:億円)?$/.exec(text || '');
  if (!m) throw new Error(`額の字が読めない：${text}`);
  return Math.round(Number(m[2]) * 10) * (m[1] ? -1 : 1);
}
// 「0.2＋0.5」（いま＋発表）→ [2, 5]
const costOf = (text) => text.split('＋').map(tenths);
// 6つの枠の額を足すと、合計の字と同じ
function expectTotals(s) {
  const sum = [0, 0];
  for (const x of s.slots) if (x.cost) costOf(x.cost).forEach((n, i) => { sum[i] += n; });
  expect([tenths(s.deposit), tenths(s.rest)]).toEqual(sum);
}

// いまの面（年の進行では、入った時刻）の二度押しの守りが明けるまで待つ
async function waitGuard(browser) {
  const err = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const at = ui.app.screen === 'year' ? ui.yearRun.state().enteredAt : ui.bookingFace.shownAt();
    if (typeof at !== 'number' || !(ui.notice.tapGuardMs > 0)) return `面を出した時刻か守りの長さが読めない（${at}・${ui.notice.tapGuardMs}）`;
    while (performance.now() < at + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
    return null;
  });
  expect(err).toBe(null);
}

// 遊ぶ起動（?seed=…。本物のタイマーで動く）を「はじめる」から始め、1年目の声がけ会議まで決まった進め方で進めて、開いた画面を読む。
// おすすめのままで予算に ROOM 億円以上の余裕が残る会議でなければ、次のシードで始め直して探す
async function toBooking(app, browser) {
  const net = await guard(browser);
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  const at = await browser.evaluate(([from, tries, room]) => {
    const ui = globalThis.Dopa.ui;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click();
    let found = false;
    for (let n = 0; n < tries && !found; n++) {
      if (n > 0) ui.startGame(from + n); // 「はじめる」と同じ始め方で、次のシードへ
      found = ui.drive((v, s) => s.year > 1 || s.phase === 'booking') && ui.app.state.year === 1 && globalThis.Dopa.engine.view(ui.app.state).booking.leftAfter >= room;
    }
    if (!found) return { error: `余裕のある声がけ会議になるシードがない（seed ${from} から ${tries} 個）` };
    ui.route();
    return { still: !!ui.still, year: ui.app.state.year, seed: ui.app.seed };
  }, [SEED, TRIES, ROOM]);
  expect(at.error).toBeUndefined();
  logSeed('booking', SEED, at.seed);
  expect([at.still, at.year]).toEqual([false, 1]);
  await waitGuard(browser);
  const s = await read(browser);
  expect([s.screen, s.phase, s.mode, s.primary]).toEqual(['booking', 'booking', 'slots', '決めて先へ']);
  expect(s.slots.length).toBe(6);
  expect(s.slots.filter((x) => x.singer).length).toBe(6); // おすすめの6組が選ばれている
  expectTotals(s);
  return { s, net };
}

// 年の進行の様子（予算の字、直前の増減、止める・早送りのボタン）
const readYear = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  const ys = ui.yearRun.state();
  const text = (sel) => (document.querySelector(sel) || {}).textContent ?? null;
  return {
    screen: document.getElementById('app').getAttribute('data-screen'),
    phase: ui.app.state.phase,
    day: ui.app.state.day,
    left: text('.y-left'),
    delta: text('.y-budget .delta'),
    pause: text('.y-pause'),
    fast: text('.y-fast'),
    fastOn: (document.querySelector('.y-fast') || { getAttribute: () => null }).getAttribute('aria-pressed'),
    state: { paused: ys.paused, fast: ys.fast, ticking: ys.ticking },
  };
});
const RUNNING = { paused: false, fast: false, ticking: true };

// 年の進行に戻った。予算の残りは、会議で見せた「両方引いた残り」になり、会議の前より減っている
async function expectDecided(browser, before, decided) {
  const y = await readYear(browser);
  expect([y.screen, y.phase]).toEqual(['year', 'year']);
  expect(y.left).toBe(decided.after);
  expect(tenths(y.left)).toBeLessThan(Math.round(before.left * 10));
  expect(tenths(y.left)).toBe(Math.round(before.left * 10) - tenths(decided.deposit) - tenths(decided.rest));
  expect([y.pause, y.state]).toEqual(['■ 止める', RUNNING]);
  return y;
}

// 触らずにいると、年の進行がひとりでに進む（日が動く）
async function expectGoesOn(browser, day) {
  const r = await browser.evaluate(async (d) => {
    const ui = globalThis.Dopa.ui;
    const end = performance.now() + 5000;
    while (ui.app.state.day === d && performance.now() < end) await new Promise((r) => setTimeout(r, 10));
    const ys = ui.yearRun.state();
    return { moved: ui.app.state.day > d, state: { paused: ys.paused, fast: ys.fast } };
  }, day);
  expect(r).toEqual({ moved: true, state: { paused: false, fast: false } });
}

async function noProblems(browser, net) {
  const problems = await browser.evaluate(() => window.__dopaProblems || ['記録がない（guard を呼んでいない）']);
  expect([...problems, ...net]).toEqual([]);
}

test('booking pick', async ({ app, browser }) => {
  const { s, net } = await toBooking(app, browser);
  const target = s.slots[5]; // 大トリ
  await browser.locator(`.bk-slot[data-slot="${target.key}"]`).click();
  const p = await read(browser);
  expect(p.mode).toBe('pick');
  expect([p.deposit, p.rest, p.after]).toEqual([s.deposit, s.rest, s.after]); // 枠を押しただけでは変わらない
  await waitGuard(browser);
  // ほかの枠に入っていなくて、額が「いま」も「発表」も足した額もいまの歌手と違い（合計と残りの字が3つとも変わるはず）、
  // 替えても予算に収まる歌手（決めたあとケチ進行でなく年の進行へ戻る）
  const rows = await browser.evaluate(() => [...document.querySelectorAll('[data-group="free"] .bk-row[data-singer]:not([disabled])')]
    .map((b) => ({ id: b.getAttribute('data-singer'), name: b.querySelector('.bk-name').textContent, cost: b.querySelector('[data-cost]').textContent })));
  const [d, r] = costOf(target.cost);
  const pick = rows.find((x) => {
    const [a, b] = costOf(x.cost);
    return a !== d && b !== r && a + b !== d + r && tenths(s.after) + d + r - a - b >= 0;
  }) || null;
  expect(pick === null).toBe(false);
  await browser.locator(`.bk-row[data-singer="${pick.id}"]`).click(); // 1回押すだけ（確かめの2段目はない）
  const q = await read(browser);
  expect([q.phase, q.mode]).toEqual(['booking', 'slots']); // 6つの枠の面に戻る
  expect(q.slots[5]).toEqual({ key: target.key, singer: pick.id, name: pick.name, cost: pick.cost });
  expect(q.slots.slice(0, 5)).toEqual(s.slots.slice(0, 5)); // ほかの枠は変わらない
  // 合計と残りの字は、替えた2人の額の差だけ変わる
  const [d1, r1] = costOf(pick.cost);
  expect([q.deposit === s.deposit, q.rest === s.rest, q.after === s.after]).toEqual([false, false, false]);
  expect([tenths(q.deposit), tenths(q.rest)]).toEqual([tenths(s.deposit) - d + d1, tenths(s.rest) - r + r1]);
  expect(tenths(q.after)).toBe(tenths(s.after) + d + r - d1 - r1);
  expectTotals(q);
  // 選び直したまま決めると、見せた残りのとおりに減る
  await browser.locator('#app[data-screen="booking"] [data-primary]').click();
  await expectDecided(browser, s, q);
  await noProblems(browser, net);
});

test('booking decide', async ({ app, browser }) => {
  const { s, net } = await toBooking(app, browser);
  expect(s.over).toBe(null); // 予算に収まっているので、注意は出ない
  await browser.locator('#app[data-screen="booking"] [data-primary]').click(); // おすすめのまま1タップ
  const y = await expectDecided(browser, s, s);
  expect(tenths(y.delta.replace(/^[^\d]*/, ''))).toBe(tenths(s.deposit) + tenths(s.rest)); // 減った額が残りの横に出る
  // エンジンに入ったのも、画面に出ていた6組
  const booked = await browser.evaluate(() => globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state).singers.filter((x) => x.booked).map((x) => x.id));
  expect(booked.sort()).toEqual(s.slots.map((x) => x.singer).sort());
  await expectGoesOn(browser, y.day);
  await noProblems(browser, net);
});

test('booking tight', async ({ app, browser }) => {
  const net = await guard(browser);
  await app.open(pathOf({ screen: 'booking', preset: 'tight' }, { selftest: false }));
  await waitReady(browser);
  const s = await read(browser);
  expect([s.phase, s.mode]).toEqual(['booking', 'slots']);
  expect(tenths(s.after)).toBeLessThan(0);
  expect(s.over).toBe('予算を超える。決めると、すぐケチ進行になる');
  expect([s.overSeen, s.primarySeen]).toEqual([true, true]); // 注意も主ボタンも、隠れずに見えている
  // 枠を後ろから空けていくと、残りが0以上に戻ったところで注意が消える（注意は0を割っているあいだだけ）
  let left = s.after;
  let cleared = 0;
  for (; cleared < 6; cleared++) {
    if (tenths(left) >= 0) break;
    await waitGuard(browser);
    await browser.locator(`.bk-slot[data-slot="${s.slots[5 - cleared].key}"]`).click();
    await waitGuard(browser);
    await browser.locator('[data-clear-slot]').click();
    const c = await read(browser);
    expect([c.mode, c.slots[5 - cleared].singer]).toEqual(['slots', null]);
    expect(tenths(c.after)).toBeGreaterThan(tenths(left)); // 空けた分だけ残りが戻る
    expect(c.over !== null).toBe(tenths(c.after) < 0);
    left = c.after;
  }
  expect(cleared).toBeGreaterThan(0);
  expect(tenths(left)).toBeGreaterThanOrEqual(0);
  await noProblems(browser, net);
});

// 注意のとおり、超えたまま決めると（2回押しにはしない。D-078 (2)）、年の進行へ戻る前にケチ進行の画面になる
test('booking tight decide', async ({ app, browser }) => {
  const net = await guard(browser);
  await app.open(pathOf({ screen: 'booking', preset: 'tight' }, { selftest: false }));
  await waitReady(browser);
  const s = await read(browser);
  await browser.locator('#app[data-screen="booking"] [data-primary]').click();
  const c = await read(browser);
  expect([c.screen, c.phase]).toEqual(['cut', 'cut']);
  expect(Math.round(c.left * 10)).toBe(tenths(s.after));
  await noProblems(browser, net);
});

// 届いたタップを、画面が受けるかどうかを決める前（capture）に記録する。since は年の進行に入ってから（声がけ会議では面が出てから）のミリ秒
async function recordTaps(browser) {
  await browser.evaluate(() => {
    window.__taps = [];
    document.addEventListener('click', (e) => {
      const ui = globalThis.Dopa.ui;
      const year = ui.app.screen === 'year';
      const b = e.target.closest('button');
      window.__taps.push({
        screen: ui.app.screen,
        since: e.timeStamp - (year ? ui.yearRun.state().enteredAt : ui.bookingFace.shownAt()),
        real: e.isTrusted && e.detail > 0,
        on: b ? (b.matches('.y-pause') ? '止める' : b.matches('.y-fast') ? '早送り' : b.matches('.bk-row') ? '歌手' : b.matches('.bk-slot') ? '枠' : b.textContent) : 'ほか',
      });
    }, true);
  });
}
const readTaps = (browser) => browser.evaluate(() => ({ taps: window.__taps, guard: globalThis.Dopa.ui.notice.tapGuardMs }));

// 同じ点を、二度押しの間で2回押す（マウスは動かさない）
async function doubleTap(browser, p) {
  await browser.mouse.move(p.x, p.y);
  await browser.mouse.down();
  await browser.mouse.up();
  await new Promise((r) => setTimeout(r, DOUBLE_GAP));
  await browser.mouse.down();
  await browser.mouse.up();
}

// 2回目のタップが、守りのあいだに、ねらったボタンに当たっている（ここが外れたら、守りを確かめたことにならない）
function expectSecond({ taps, guard }, first, screen, on) {
  expect(taps.map((t) => t.on)).toEqual([first, on]);
  expect([taps[1].real, taps[1].screen]).toEqual([true, screen]);
  expect(taps[1].since).toBeGreaterThanOrEqual(0);
  expect(taps[1].since).toBeLessThan(guard);
}

// 「決めて先へ」の二度押し（H-065 (5)）：2回目が年の進行の「止める」「早送り」に当たっても、止まらず・速くならずに進む。
// 押す点は、「決めて先へ」の中で、年の進行の「止める」（右寄り）か「早送り」（左寄り）が出る所
for (const [name, on, side] of [['booking decide double tap pause', '止める', 0.7], ['booking decide double tap fast', '早送り', 0.15]]) {
  test(name, async ({ app, browser }) => {
    const { s, net } = await toBooking(app, browser);
    await recordTaps(browser);
    const p = await browser.evaluate((k) => {
      const r = document.querySelector('#app[data-screen="booking"] [data-primary]').getBoundingClientRect();
      return { x: Math.round(r.left + r.width * k), y: Math.round(r.top + r.height / 2) };
    }, side);
    await doubleTap(browser, p);
    expectSecond(await readTaps(browser), '決めて先へ', 'year', on);
    const y = await expectDecided(browser, s, s); // 止まっていない・速くなっていない
    expect([y.fast, y.fastOn]).toEqual(['早送り ×3', 'false']); // 「オン」が付いていない（字は早送りのあいだも「早送り ×3」で始まるので、ちょうどの字で見る）
    await expectGoesOn(browser, y.day);
    // 守りが明けたら、同じ点を押すと効く（守りが残り続けていない）
    await waitGuard(browser);
    await browser.mouse.down();
    await browser.mouse.up();
    const z = await readYear(browser);
    expect([z.state.paused, z.state.fast]).toEqual([on === '止める', on === '早送り']);
    expect([z.fast, z.fastOn]).toEqual(on === '早送り' ? ['早送り ×3オン', 'true'] : ['早送り ×3', 'false']);
    await noProblems(browser, net);
  });
}

// 枠の二度押し（H-065 (1)）：2回目が、替わった面の一覧の歌手に当たっても、知らずに替わらない
test('booking slot double tap', async ({ app, browser }) => {
  const { s, net } = await toBooking(app, browser);
  await recordTaps(browser);
  // 押す点：トリの枠の中で、替わった面では一覧の歌手の行になる所（画面の大きさで変わるので、一度開いて探してから6つの枠の面に戻す）
  const p = await browser.evaluate((key) => {
    const ui = globalThis.Dopa.ui;
    const r = document.querySelector(`.bk-slot[data-slot="${key}"]`).getBoundingClientRect();
    const x = Math.round(r.left + r.width / 2);
    ui.bookingFace.open(key);
    let y = null;
    for (let k = Math.ceil(r.top) + 4; k < r.bottom - 4 && y === null; k++) {
      const at = document.elementFromPoint(x, k);
      if (at && at.closest('.bk-row[data-singer]:not([disabled])')) y = k + 2;
    }
    ui.bookingFace.open(null);
    return y === null ? null : { x, y };
  }, s.slots[4].key);
  expect(p === null).toBe(false);
  await waitGuard(browser);
  await doubleTap(browser, p);
  expectSecond(await readTaps(browser), '枠', 'booking', '歌手');
  const q = await read(browser);
  expect(q.mode).toBe('pick'); // 選ぶ面のまま
  expect([q.deposit, q.rest, q.after]).toEqual([s.deposit, s.rest, s.after]);
  await waitGuard(browser);
  await browser.locator('[data-back]').click();
  const b = await read(browser);
  expect(b.mode).toBe('slots');
  expect(b.slots).toEqual(s.slots); // どの枠も替わっていない
  await noProblems(browser, net);
});
