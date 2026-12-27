// 【動き】声がけの取り消し（画面 offer。T-710・T-719。企画書16.3・16.8、docs/backlog.md「T-710 の完了条件」の2・7・11・12、「T-719 の
// 完了条件」の6・12。持ち主：e2e）
// - 取り消しは、上に並ぶ声がけ済みの歌手の顔を押したシートの中だけ（どの大きさでも）。2回押し：1回目はエンジンに何も出さず、違約金と
//   取り消したあとの残りを見せるだけ。2回目でそのとおりの額が引かれ、顔が消え、空いた枠の行ができて、その見出しに違約金が出る。
//   すぐの二度押し（ui.notice.tapGuardMs まで）では取り消さない
// - シートを閉じるとやめる（次の1回は、また1回目）
// - 打診がそろったあとの「知らせだけ」の画面でも、確かめているあいだは待ちが止まって進まない。やめると待ちが初めから入り、自動で進む
// - 頼める「今年の話題」の歌手は札に出て、予想が「話題で○%」になり、送らなくても見える
//
// 360×640 の環境では 360×560（SHORT_VIEWPORT）でも同じことを回す。
// 押すのは全部 locator.click() か browser.mouse（本物の入力。守りは click の detail で見分けるので、式の click() では確かめられない）
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, SHORT_VIEWPORT, guard, logSeed, waitReady } from './support.mjs';

const SEED = 11; // 1年目の打診の場面を探し始めるシード。歌手や額は決め打ちにせず、画面とエンジンから読む
const TRIES = 100; // 探すシードの数
const DOUBLE_GAP = 100; // 指の二度押しの間（ミリ秒）
const LATE = 700; // 待ちが予定より遅れてよいミリ秒（notice.e2e.mjs と同じ幅）
const EARLY = 5; // 予定より早くてよいミリ秒（タイマーの丸め）
const PAUSED = '確かめているあいだは進まない';
const RUNNING = 'まもなく年の進行へ戻る・タップですぐ';

// body を今の大きさで回し、360×640 の環境では 360×560 でも回す
function sized(name, body) {
  test(name, async ({ app, browser }) => {
    const net = await guard(browser);
    await body({ app, browser, label: name });
    const [w, h] = await browser.evaluate(() => [innerWidth, innerHeight]);
    if (w === 360 && h === 640) {
      await browser.setViewport(SHORT_VIEWPORT);
      await body({ app, browser, label: `${name}（360x560）` });
      expect(await browser.evaluate(() => innerHeight)).toBe(SHORT_VIEWPORT.height);
    }
    expect(net).toEqual([]);
  });
}

// 遊ぶ起動（本物のタイマーで動く）を「はじめる」から始め、1年目の打診の始めまで決まった進め方で進める。前提を満たさなければ次のシードへ。
// 前提：release＝取り消せる歌手がいる／full＝おまかせで埋めても予算に収まり、そのあとも取り消せる歌手がいる／
// hot＝まだ頼める「今年の話題」がいる
async function toOffer({ app, browser, label }, want) {
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  const at = await browser.evaluate(([w, from, tries]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click();
    const releasable = (v) => v.offer.booked.some((r) => r.release && r.release.penalty > 0);
    const ready = {
      release: (s) => releasable(E.view(s)),
      full: (s) => {
        const v = E.view(E.apply(s, { type: 'autoOffer' }).state);
        return v.budget.left >= 0 && v.offer.canProceed && releasable(v);
      },
      hot: (s) => E.view(s).singers.some((x) => x.surged && !x.booked && !x.suspended && !x.retireAway),
    }[w];
    let found = false;
    for (let n = 0; n < tries && !found; n++) {
      if (n > 0) ui.startGame(from + n);
      found = ui.drive((v, s) => s.year > 1 || s.phase === 'offer') && ui.app.state.year === 1 && ready(ui.app.state);
    }
    if (!found) return { error: `${w} の場面になるシードがない（seed ${from} から ${tries} 個）` };
    ui.route();
    return { seed: ui.app.seed, still: !!ui.still, faces: document.querySelectorAll('.of-bks [data-booked]').length, releases: document.querySelectorAll('[data-release]').length };
  }, [want, SEED, TRIES]);
  expect(at.error).toBeUndefined();
  logSeed(label, SEED, at.seed);
  expect(at.still).toBe(false);
  expect(at.faces).toBe(6); // 声がけ済みは、上に顔が並ぶだけ
  expect(at.releases).toBe(0); // 取り消しは、シートの外には出ていない
  return at;
}

// 画面の様子。state はエンジンの状態まるごと（1回目で何も変わらないことを見る）。ask は、id の箱に見えている見込みの字
const read = (browser, id = null) => browser.evaluate((who) => {
  const ui = globalThis.Dopa.ui;
  const text = (sel) => (document.querySelector(sel) || {}).textContent ?? null;
  // 目に見えている（画面の中にあり、ほかのものに隠れていない）ものの字
  const seen = (el) => {
    if (!el || !el.getClientRects().length) return null;
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) ? el.textContent : null;
  };
  const box = who && document.querySelector(`.sg-sheet-wrap [data-release-box="${who}"]`);
  const v = globalThis.Dopa.engine.view(ui.app.state);
  return {
    screen: document.getElementById('app').getAttribute('data-screen'),
    state: JSON.stringify(ui.app.state),
    left: text('.offer [data-left]'),
    budget: ui.fmt.money(v.budget.left),
    noteText: Object.fromEntries([...document.querySelectorAll('.offer [data-row]')].map((x) => [x.getAttribute('data-row'), x.querySelector('h3 small').textContent])),
    filled: document.querySelectorAll('.offer [data-row][data-filled]').length,
    notes: [...document.querySelectorAll('.offer [data-row]')].map((x) => [x.getAttribute('data-row'), seen(x.querySelector('h3 small'))]),
    name: who ? v.singers.find((x) => x.id === who).name : null,
    booked: [...document.querySelectorAll('.offer [data-booked]')].map((x) => x.getAttribute('data-info')),
    rows: [...document.querySelectorAll('.offer [data-row]')].map((x) => ({ key: x.getAttribute('data-row'), cards: x.querySelectorAll('[data-singer]').length, open: x.querySelectorAll('button[data-singer]:not([disabled])').length })),
    fits: ((b) => !!b && b.scrollHeight <= b.clientHeight + 1)(document.querySelector('.offer .pk-rows')),
    onCard: !!(who && document.querySelector(`.offer [data-row] [data-singer="${who}"]`)),
    slot: who ? (document.querySelector(`.offer [data-booked][data-info="${who}"]`) || { getAttribute: () => null }).getAttribute('data-booked') : null,
    armed: [...document.querySelectorAll('.armed')].map((x) => x.getAttribute('data-release-box')),
    asking: ui.releaseAsk.id(),
    sheet: ui.singerInfo.openId(),
    ask: box ? [seen(box.querySelector('.rl-penalty')), seen(box.querySelector('.rl-left'))] : null,
    engineBooked: v.singers.filter((x) => x.booked).map((x) => x.id),
  };
}, id);

// 取り消せる歌手（違約金の高い順）と、見込みの額の字（エンジンの値を画面と同じ書き方にしたもの）
const releasable = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  return globalThis.Dopa.engine.view(ui.app.state).offer.booked.filter((r) => r.release).sort((a, b) => b.release.penalty - a.release.penalty)
    .map((r) => ({ id: r.singerId, slot: r.slot, ask: [ui.fmt.money(r.release.penalty), ui.fmt.money(r.release.leftAfter)] }));
});

const buttonOf = (id) => `.sg-sheet-wrap [data-release="${id}"][data-confirm]`;

// 顔を押してシートを開く（取り消しのボタンはこの中だけ）
async function reach(browser, id) {
  await browser.locator(`.offer [data-booked][data-info="${id}"]`).click();
  expect((await read(browser)).sheet).toBe(id);
}

// 1回目を押した時刻の守りが明けるまで待つ
const waitGuard = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  while (performance.now() < ui.releaseAsk.at() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});

// 1回目を押した形：エンジンは何も変わらず、その歌手だけが確かめになり、違約金と残りが見える
function expectArmed(s, before, target) {
  expect(s.state === before.state).toBe(true);
  expect([s.screen, s.rows, s.left]).toEqual([before.screen, before.rows, before.left]);
  expect(s.booked).toEqual(before.booked);
  expect([s.asking, s.armed]).toEqual([target.id, [target.id]]);
  expect(s.ask).toEqual(target.ask);
}
// やめた形：エンジンは何も変わらず、確かめも見込みもない
function expectDisarmed(s, before) {
  expect(s.state === before.state).toBe(true);
  expect([s.screen, s.rows, s.asking, s.armed]).toEqual([before.screen, before.rows, null, []]);
}
// 取り消した形：見せた見込みのとおりに予算が減り（増え）、顔が消えて空いた枠の行が1つ増え、その行の見出しに違約金が出る。もう頼めない
function expectReleased(s, before, target) {
  expect(s.screen).toBe('offer');
  expect(s.budget).toBe(target.ask[1]); // 残りは見せたとおり（画面の「残り」は、選んでいる人のギャラも引いた数）
  expect(s.filled).toBe(before.filled);
  expect(s.booked).toEqual(before.booked.filter((x) => x !== target.id));
  expect(s.engineBooked).toEqual(before.engineBooked.filter((x) => x !== target.id));
  expect(s.rows.length).toBe(before.rows.length + 1); // 空いた枠の行
  const row = s.rows.find((x) => !before.rows.some((y) => y.key === x.key));
  expect(row.key).toBe(target.slot);
  // 違約金も見せたとおりで、その行の見出しに出る（行の箱を送らずに入る大きさなら、そのまま見えている）
  const note = s.notes.find((x) => x[0] === target.slot)[1];
  if (s.fits) expect(note).toBe(`取り消した（違約金 ${target.ask[0]}）`);
  else expect([null, `取り消した（違約金 ${target.ask[0]}）`]).toContain(note);
  expect(s.noteText[target.slot]).toBe(`取り消した（違約金 ${target.ask[0]}）`);
  expect(row.open).toBeGreaterThan(0);
  expect(row.cards).toBeLessThanOrEqual(3);
  expect(s.onCard).toBe(false); // 取り消した歌手は、どの札にも出ない
  expect([s.asking, s.armed, s.sheet]).toEqual([null, [], null]);
}

async function noProblems(browser) {
  expect(await browser.evaluate(() => window.__dopaProblems || ['記録がない（guard を呼んでいない）'])).toEqual([]);
}

// 届いたタップを、画面が受けるかどうかを決める前（capture）に記録する
const recordTaps = (browser) => browser.evaluate(() => {
  window.__taps = [];
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    window.__taps.push({ at: e.timeStamp, real: e.isTrusted && e.detail > 0, release: b ? b.getAttribute('data-release') : null });
  }, true);
});

// ボタンの真ん中を、二度押しの間で2回押す（マウスは動かさない）。返すのは届いたタップ
async function doubleTap(browser, sel) {
  const p = await browser.evaluate((q) => {
    window.__taps.length = 0;
    const b = document.querySelector(q);
    b.scrollIntoView({ block: 'nearest' });
    const r = b.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, sel);
  await browser.mouse.move(p.x, p.y);
  await browser.mouse.down();
  await browser.mouse.up();
  await new Promise((r) => setTimeout(r, DOUBLE_GAP));
  await browser.mouse.down();
  await browser.mouse.up();
  return browser.evaluate(() => ({ taps: window.__taps.slice(), askAt: globalThis.Dopa.ui.releaseAsk.at(), guard: globalThis.Dopa.ui.notice.tapGuardMs }));
}

sized('release two taps', async (t) => {
  const { browser } = t;
  await toOffer(t, 'release');
  const before = await read(browser);
  expect([before.booked.length, before.rows.length]).toEqual([6, 2]);
  const target = (await releasable(browser))[0];
  await reach(browser, target.id);
  expect((await read(browser, target.id)).ask).toEqual([null, null]); // 押す前は、見込みは見えていない
  await recordTaps(browser);
  // 1回目と、すぐの二度押し：2回目は同じボタンに守りのあいだに届いているが、取り消さない
  const d = await doubleTap(browser, buttonOf(target.id));
  expect(d.taps.map((x) => [x.real, x.release])).toEqual([[true, target.id], [true, target.id]]);
  expect(d.taps[1].at - d.askAt).toBeGreaterThanOrEqual(0);
  expect(d.taps[1].at - d.askAt).toBeLessThan(d.guard);
  expectArmed(await read(browser, target.id), before, target);
  // 待ってからの2回目で取り消す。その続きの二度押しは、描き直した画面の同じ場所に来たほかの歌手のボタンに効かない
  await waitGuard(browser);
  await doubleTap(browser, buttonOf(target.id));
  expectReleased(await read(browser, target.id), before, target);
  await noProblems(browser);
});

sized('release cancel', async (t) => {
  const { browser } = t;
  await toOffer(t, 'release');
  const before = await read(browser);
  const [target, other] = await releasable(browser);
  expect(typeof (other && other.id)).toBe('string');
  const button = buttonOf(target.id);
  // やめ方：シートの「閉じる」・シートの外
  const ways = [() => browser.locator('.sg-sheet-wrap [data-close]').click(), async () => {
    const p = await browser.evaluate(() => {
      const r = document.querySelector('.sg-backdrop').getBoundingClientRect();
      const x = Math.round(r.left + r.width / 2);
      const y = Math.round(r.top + 8);
      const el = document.elementFromPoint(x, y);
      return { x, y, on: el && el.className };
    });
    expect(p.on).toBe('sg-backdrop');
    await browser.mouse.move(p.x, p.y);
    await browser.mouse.down();
    await browser.mouse.up();
  }];
  for (const cancel of ways) {
    await reach(browser, target.id);
    await browser.locator(button).click(); // やめたあとの1回は、また1回目（取り消さない）
    expectArmed(await read(browser, target.id), before, target);
    await waitGuard(browser);
    await cancel();
    const s = await read(browser);
    expectDisarmed(s, before);
    expect(s.sheet).toBe(null);
  }
  // 確かめのままシートを閉じ、ほかの歌手のシートを開いても、確かめは残っていない
  await reach(browser, target.id);
  await browser.locator(button).click();
  await browser.locator('.sg-sheet-wrap [data-close]').click();
  await reach(browser, other.id);
  expectDisarmed(await read(browser), before);
  await noProblems(browser);
});

// ---- 打診がそろったあと（知らせだけの画面。触らなければ holdSec 秒で年の進行へ戻る） ----

const holdOf = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  const root = document.querySelector('.screen[data-notice="hold"]');
  const e = ui.notice.log[0];
  return {
    screen: document.getElementById('app').getAttribute('data-screen'),
    phase: ui.app.state.phase,
    paused: ui.notice.paused(),
    mark: !!(root && root.matches('.notice-paused')),
    text: (document.querySelector('[data-notice-hint] .nt-text') || {}).textContent ?? null,
    hold: ui.notice.state(),
    waits: e ? e.waits : null,
    open: document.querySelectorAll('.offer [data-row]:not([data-filled])').length,
  };
});

// おまかせで埋め、そろって待ちが始まったところで、取り消しの1回目を押したところまで
async function armOnHold(t) {
  const { browser } = t;
  await toOffer(t, 'full');
  await browser.locator('#app[data-screen="offer"] [data-primary][data-auto]').click();
  const ms = await browser.evaluate(async () => {
    const lim = performance.now() + 8000;
    while (!document.querySelector('.offer[data-mode="list"][data-notice="hold"]') && performance.now() < lim) await new Promise((r) => setTimeout(r, 10));
    const h = globalThis.Dopa.ui.notice.state();
    return h && h.ms;
  });
  expect(ms).toBe(await browser.evaluate(() => globalThis.Dopa.config.timing.noticeHold * 1000));
  const before = await read(browser);
  expect([before.booked.length, before.filled]).toEqual([6, 2]);
  const target = (await releasable(browser))[0];
  await browser.evaluate(async () => { // 返事が出た直後のタップは、画面のどこでも受けない（二度押しの守り）。明けるのを待つ
    const ui = globalThis.Dopa.ui;
    while (performance.now() < ui.notice.shownAt() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
  });
  await reach(browser, target.id);
  await browser.locator(buttonOf(target.id)).click();
  const asked = { screen: 'offer', phase: 'offer', paused: true, mark: true, text: PAUSED, hold: { phase: 'offer', ms, ticking: false }, open: 0 };
  expectArmed(await read(browser, target.id), before, target); // 1回目で画面が進まない
  expect(await holdOf(browser)).toMatchObject(asked); // 待ちが止まっている
  await new Promise((r) => setTimeout(r, ms + 700)); // 待ちの長さを過ぎても、進まず、確かめのまま
  expectArmed(await read(browser, target.id), before, target);
  expect(await holdOf(browser)).toMatchObject(asked);
  return { before, target, ms };
}

sized('release on hold cancel', async (t) => {
  const { browser } = t;
  const { before, ms } = await armOnHold(t);
  // やめる（シートを閉じる。進む合図にはならない）。押した時刻から測る
  await browser.evaluate(() => document.addEventListener('click', (e) => { window.__cancelAt = e.timeStamp; }, { capture: true, once: true }));
  await browser.locator('.sg-sheet-wrap [data-close]').click();
  const h = await holdOf(browser);
  expect(h).toMatchObject({ screen: 'offer', phase: 'offer', paused: false, mark: false, text: RUNNING, hold: { phase: 'offer', ms, ticking: true } });
  expectDisarmed(await read(browser), before);
  // 触らずにいると、やめた所から初めの長さだけ待って、自動で年の進行へ進む
  const r = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const at = () => document.getElementById('app').getAttribute('data-screen');
    const lim = performance.now() + 8000;
    while (at() === 'offer' && performance.now() < lim) await new Promise((r) => setTimeout(r, 10));
    return { ms: performance.now() - window.__cancelAt, screen: at(), phase: ui.app.state.phase, skipped: ui.notice.log[0].skipped };
  });
  expect([r.screen, r.phase, r.skipped]).toEqual(['year', 'year', false]);
  expect(r.ms).toBeGreaterThanOrEqual(ms - EARLY);
  expect(r.ms).toBeLessThanOrEqual(ms + LATE);
  await noProblems(browser);
});

sized('release on hold confirm', async (t) => {
  const { browser } = t;
  const { before, target, ms } = await armOnHold(t);
  await browser.locator(buttonOf(target.id)).click(); // 2回目
  expectReleased(await read(browser, target.id), before, target);
  // そろっていないので、待ちはなくなり、触らなければこの画面のまま（空いた枠を打診で埋められる）
  await new Promise((r) => setTimeout(r, ms + 700));
  const h = await holdOf(browser);
  expect([h.screen, h.phase, h.paused, h.hold, h.text, h.open]).toEqual(['offer', 'offer', false, null, null, 1]);
  expect(await browser.locator('.offer button[data-singer]:not([disabled])').count()).toBeGreaterThan(0);
  await noProblems(browser);
});

// 今年の話題の歌手（声がけしていない・頼める）は、打診を開いたときに札に出ている。その歌手の札だけ、「予想」が「話題で○%」（上乗せの入った数）になり、
// 2行なら行の箱を送らなくても見える
sized('offer hot card', async (t) => {
  const { browser } = t;
  await toOffer(t, 'hot');
  const r = await browser.evaluate(() => {
    const D = globalThis.Dopa;
    const v = D.engine.view(D.ui.app.state);
    const cards = v.offer.rows.flatMap((x) => x.cards);
    const seen = (el) => { const q = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); };
    const box = document.querySelector('.offer .pk-rows');
    const all = [...document.querySelectorAll('.offer [data-row] [data-item="rating"] .v')].filter((m) => m.textContent.startsWith('話題で'));
    return {
      hot: v.singers.filter((x) => x.surged && !x.booked && !x.suspended && !x.retireAway).map((x) => x.id).sort(),
      want: cards.filter((c) => c.boost !== null).map((c) => [c.singerId, `話題で${D.ui.fmt.rating(c.rating)}`]).sort(),
      got: all.map((m) => [m.closest('[data-singer]').getAttribute('data-singer'), m.textContent]).sort(),
      seen: all.every(seen),
      scroll: box.scrollTop,
      fits: box.scrollHeight <= box.clientHeight + 1,
    };
  });
  expect(r.hot.length).toBeGreaterThan(0);
  expect(r.want.map((x) => x[0])).toEqual(r.hot); // 頼める話題の歌手は、もれなく札に出ている
  expect(r.got).toEqual(r.want);
  expect(r.scroll).toBe(0);
  if (r.fits) expect(r.seen).toBe(true);
  await noProblems(browser);
});
