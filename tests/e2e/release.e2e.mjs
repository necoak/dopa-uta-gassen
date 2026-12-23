// 【動き】声がけの取り消し（画面 offer。T-710。企画書16.3、docs/backlog.md「T-710 の完了条件」の2・7・11・12。持ち主：e2e）
// - 取り消しは2回押し：1回目はエンジンに何も出さず、違約金と取り消したあとの残りを見せるだけ。2回目でそのとおりの額が引かれ、
//   行が「取り消した」に移り、そろった数が1減る。すぐの二度押し（ui.notice.tapGuardMs まで）では取り消さない
// - ほかを押す・シートを閉じるとやめる（次の1回は、また1回目）
// - 打診がそろったあとの「知らせだけ」の画面でも、確かめているあいだは待ちが止まって進まない。やめると待ちが初めから入り、自動で進む
// - 頼める「今年の話題」の歌手は、打診の一覧の先頭で、送らなくても見える
//
// 高さで形が変わる：740 以上は升（.of-bk。その場で押す）、低い画面は1段の札（.of-bkc。押すとシートが開き、取り消しはシートの中）。
// どちらの形かは画面から読み、360×640 の環境では 360×560（SHORT_VIEWPORT）でも同じことを回す。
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
// hot＝頼める「今年の話題」がいて、ふつうの並びでは先頭でない
async function toOffer({ app, browser, label }, want) {
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  const at = await browser.evaluate(([w, from, tries]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click();
    const releasable = (v) => v.offer.rows.some((r) => r.release && r.release.penalty > 0);
    const ready = {
      release: (s) => releasable(E.view(s)),
      full: (s) => {
        const v = E.view(E.apply(s, { type: 'autoOffer' }).state);
        return v.budget.left >= 0 && v.offer.canProceed && releasable(v);
      },
      hot: (s) => {
        const v = E.view(s);
        const surged = (r) => v.singers.find((x) => x.id === r.singerId).surged;
        const asks = v.offer.rows.filter((r) => r.state !== 'booked');
        return !surged(asks[0]) && asks.some((r) => r.state === 'free' && surged(r));
      },
    }[w];
    let found = false;
    for (let n = 0; n < tries && !found; n++) {
      if (n > 0) ui.startGame(from + n);
      found = ui.drive((v, s) => s.year > 1 || s.phase === 'offer') && ui.app.state.year === 1 && ready(ui.app.state);
    }
    if (!found) return { error: `${w} の場面になるシードがない（seed ${from} から ${tries} 個）` };
    ui.route();
    return { seed: ui.app.seed, still: !!ui.still, tall: !ui.listTagNarrow(), sheetShape: !!document.querySelector('.of-bks'), height: innerHeight };
  }, [want, SEED, TRIES]);
  expect(at.error).toBeUndefined();
  logSeed(label, SEED, at.seed);
  expect(at.still).toBe(false);
  expect([at.tall, at.sheetShape]).toEqual([at.height >= 740, at.height < 740]); // 高い画面は升、低い画面は1段の札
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
  const row = (el) => el && { tag: el.tagName, state: el.getAttribute('data-state'), chip: (el.querySelector('[data-released]') || {}).textContent ?? null, why: (el.querySelector('[data-row-why]') || { getAttribute: () => null }).getAttribute('data-row-why') };
  const box = who && (document.querySelector(`.sg-sheet-wrap [data-release-box="${who}"]`) || document.querySelector(`.of-list [data-release-box="${who}"]`));
  const v = globalThis.Dopa.engine.view(ui.app.state);
  return {
    screen: document.getElementById('app').getAttribute('data-screen'),
    state: JSON.stringify(ui.app.state),
    left: text('.ev-left'),
    count: text('.of-count-num'),
    desc: text('.ev-desc'),
    title: text('.of-bk-title'),
    booked: [...document.querySelectorAll('.of-list [data-state="booked"]')].map((x) => x.getAttribute('data-singer')),
    row: who ? row(document.querySelector(`.of-list .of-item > [data-singer="${who}"]`)) : null,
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
  return globalThis.Dopa.engine.view(ui.app.state).offer.rows.filter((r) => r.release).sort((a, b) => b.release.penalty - a.release.penalty)
    .map((r) => ({ id: r.singerId, ask: [ui.fmt.money(r.release.penalty), ui.fmt.money(r.release.leftAfter)] }));
});

const BUTTON = { tall: (id) => `.of-bk[data-singer="${id}"] [data-release="${id}"][data-confirm]`, low: (id) => `.sg-sheet-wrap [data-release="${id}"][data-confirm]` };
const buttonOf = (at, id) => (at.tall ? BUTTON.tall : BUTTON.low)(id);

// 取り消しのボタンが見える所まで（低い画面は、1段の札を押してシートを開く）
async function reach(browser, at, id) {
  if (at.tall) return;
  await browser.locator(`.of-bkc[data-singer="${id}"] [data-info]`).click();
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
  expect([s.screen, s.count, s.left]).toEqual([before.screen, before.count, before.left]);
  expect(s.booked).toEqual(before.booked);
  expect([s.asking, s.armed]).toEqual([target.id, [target.id]]);
  expect(s.ask).toEqual(target.ask);
}
// やめた形：エンジンは何も変わらず、確かめも見込みもない
function expectDisarmed(s, before) {
  expect(s.state === before.state).toBe(true);
  expect([s.screen, s.count, s.asking, s.armed]).toEqual([before.screen, before.count, null, []]);
}
// 取り消した形：見せた見込みのとおりに予算が減り（増え）、行が「取り消した」に移り、そろった数が1減る
function expectReleased(s, before, target) {
  expect(s.screen).toBe('offer');
  expect(s.left).toBe(target.ask[1]); // 残りは見せたとおり
  expect(s.desc).toContain(`違約金 ${target.ask[0]}）`); // 違約金も見せたとおり
  const [n, need] = before.count.replace('組', '').split('／').map(Number);
  expect(s.count).toBe(`${n - 1}／${need}組`);
  expect(s.booked).toEqual(before.booked.filter((x) => x !== target.id));
  expect(s.engineBooked).toEqual(before.engineBooked.filter((x) => x !== target.id));
  expect(s.title).toContain(`声がけ済み ${before.booked.length - 1}組`);
  expect(s.row).toEqual({ tag: 'DIV', state: 'declined', chip: '取り消した', why: 'released' }); // 打診する側の、押せない行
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
  const at = await toOffer(t, 'release');
  const before = await read(browser);
  expect(before.count).toBe('6／8組');
  expect(before.booked.length).toBe(6);
  const target = (await releasable(browser))[0];
  await reach(browser, at, target.id);
  expect((await read(browser, target.id)).ask).toEqual([null, null]); // 押す前は、見込みは見えていない
  await recordTaps(browser);
  // 1回目と、すぐの二度押し：2回目は同じボタンに守りのあいだに届いているが、取り消さない
  const d = await doubleTap(browser, buttonOf(at, target.id));
  expect(d.taps.map((x) => [x.real, x.release])).toEqual([[true, target.id], [true, target.id]]);
  expect(d.taps[1].at - d.askAt).toBeGreaterThanOrEqual(0);
  expect(d.taps[1].at - d.askAt).toBeLessThan(d.guard);
  expectArmed(await read(browser, target.id), before, target);
  // 待ってからの2回目で取り消す。その続きの二度押しは、描き直した画面の同じ場所に来たほかの歌手のボタンに効かない
  await waitGuard(browser);
  await doubleTap(browser, buttonOf(at, target.id));
  expectReleased(await read(browser, target.id), before, target);
  await noProblems(browser);
});

sized('release cancel', async (t) => {
  const { browser } = t;
  const at = await toOffer(t, 'release');
  const before = await read(browser);
  const [target, other] = await releasable(browser);
  expect(typeof (other && other.id)).toBe('string');
  const button = buttonOf(at, target.id);
  // やめ方：高い画面はほかの所を押す・その歌手の升の左を押す、低い画面はシートの「閉じる」・シートの外
  const ways = at.tall
    ? [() => browser.locator('.of-status').click(), () => browser.locator(`.of-bk[data-singer="${target.id}"] [data-info]`).click()]
    : [() => browser.locator('.sg-sheet-wrap [data-close]').click(), async () => {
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
    await reach(browser, at, target.id);
    await browser.locator(button).click(); // やめたあとの1回は、また1回目（取り消さない）
    expectArmed(await read(browser, target.id), before, target);
    await waitGuard(browser);
    await cancel();
    const s = await read(browser);
    expectDisarmed(s, before);
    expect(s.sheet).toBe(null);
  }
  if (at.tall) {
    // 確かめのあいだにほかの歌手の「取り消す」を押すと、確かめがそちらへ移るだけ（どちらも取り消さない）
    await browser.locator(button).click();
    await waitGuard(browser);
    await browser.locator(buttonOf(at, other.id)).click();
    expectArmed(await read(browser, other.id), before, other);
  } else {
    // 確かめのままシートを閉じ、ほかの歌手のシートを開いても、確かめは残っていない
    await reach(browser, at, target.id);
    await browser.locator(button).click();
    await browser.locator('.sg-sheet-wrap [data-close]').click();
    await reach(browser, at, other.id);
    expectDisarmed(await read(browser), before);
  }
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
    count: (document.querySelector('.of-count-num') || {}).textContent ?? null,
  };
});

// おまかせで埋め、そろって待ちが始まったところで、取り消しの1回目を押したところまで
async function armOnHold(t) {
  const { browser } = t;
  const at = await toOffer(t, 'full');
  await browser.locator('.of-auto[data-auto]').click();
  const ms = await browser.evaluate(async () => {
    const lim = performance.now() + 8000;
    while (!document.querySelector('.offer[data-mode="list"][data-notice="hold"]') && performance.now() < lim) await new Promise((r) => setTimeout(r, 10));
    const h = globalThis.Dopa.ui.notice.state();
    return h && h.ms;
  });
  expect(ms).toBe(await browser.evaluate(() => globalThis.Dopa.config.timing.noticeHold * 1000));
  const before = await read(browser);
  expect(before.count).toBe('8／8組');
  const target = (await releasable(browser))[0];
  await reach(browser, at, target.id);
  await browser.locator(buttonOf(at, target.id)).click();
  const asked = { screen: 'offer', phase: 'offer', paused: true, mark: true, text: PAUSED, hold: { phase: 'offer', ms, ticking: false }, count: '8／8組' };
  expectArmed(await read(browser, target.id), before, target); // 1回目で画面が進まない
  expect(await holdOf(browser)).toMatchObject(asked); // 待ちが止まっている
  await new Promise((r) => setTimeout(r, ms + 700)); // 待ちの長さを過ぎても、進まず、確かめのまま
  expectArmed(await read(browser, target.id), before, target);
  expect(await holdOf(browser)).toMatchObject(asked);
  return { at, before, target, ms };
}

sized('release on hold cancel', async (t) => {
  const { browser } = t;
  const { at, before, ms } = await armOnHold(t);
  // やめる（高い画面は地を押す。守りの明けた「画面を押す」だが、進む合図にはならない）。押した時刻から測る
  await browser.evaluate(() => document.addEventListener('click', (e) => { window.__cancelAt = e.timeStamp; }, { capture: true, once: true }));
  await browser.locator(at.tall ? '.of-status' : '.sg-sheet-wrap [data-close]').click();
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
  const { at, before, target, ms } = await armOnHold(t);
  await browser.locator(buttonOf(at, target.id)).click(); // 2回目
  expectReleased(await read(browser, target.id), before, target);
  // そろっていないので、待ちはなくなり、触らなければこの画面のまま（空いた枠を打診で埋められる）
  await new Promise((r) => setTimeout(r, ms + 700));
  const h = await holdOf(browser);
  expect([h.screen, h.phase, h.paused, h.hold, h.text, h.count]).toEqual(['offer', 'offer', false, null, null, '7／8組']);
  expect(await browser.locator('.of-list button.of-row').count()).toBeGreaterThan(0);
  await noProblems(browser);
});

sized('offer hot first', async (t) => {
  const { browser } = t;
  await toOffer(t, 'hot');
  const r = await browser.evaluate(() => {
    const v = globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state);
    const singer = (x) => v.singers.find((s) => s.id === x.singerId);
    const asks = v.offer.rows.filter((x) => x.state !== 'booked');
    const hot = asks.filter((x) => singer(x).surged); // 打診の始めなので、どの行もまだ頼める
    const els = [...document.querySelectorAll('.of-list .of-item > [data-singer][data-state]')];
    const list = document.querySelector('.of-list');
    const seen = (el) => {
      const q = el.getBoundingClientRect();
      const p = list.getBoundingClientRect();
      return q.top >= p.top && q.bottom <= p.bottom + 0.5 && el.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2));
    };
    const who = document.querySelector('.of-hot-who[data-hot]');
    return {
      want: hot.concat(asks.filter((x) => !singer(x).surged)).map((x) => x.singerId),
      got: els.map((x) => x.getAttribute('data-singer')),
      names: hot.map((x) => singer(x).name),
      marked: els.filter((x) => x.querySelector('[data-surged]')).map((x) => x.getAttribute('data-singer')),
      hotIds: hot.map((x) => x.singerId),
      head: who && [who.getAttribute('data-hot'), who.textContent],
      scroll: list.scrollTop,
      nameSeen: seen(els[0].querySelector('.of-name')),
    };
  });
  expect(r.got).toEqual(r.want); // 今年の話題が先頭、あとはふつうの並び
  expect(r.marked).toEqual(r.hotIds); // 印はその歌手だけ
  expect(r.head).toEqual([String(r.names.length), `今年の話題：${r.names.length > 1 ? `${r.names.length}組` : r.names[0]}`]);
  expect([r.scroll, r.nameSeen]).toEqual([0, true]); // 一覧を送らなくても名前が見える
  await noProblems(browser);
});
