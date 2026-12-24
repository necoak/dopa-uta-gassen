// 【動き】曲順の調整と、最後の組の伝説の名演（画面 order・show。T-711。企画書16.2〜16.4、docs/backlog.md「T-711 の完了条件」の6・9〜11。持ち主：e2e）
// - 約束どおりの確定は1タップで、お金はかからない。約束の枠から動かした確定は2回押し：1回目はエンジンに何も出さず、調整費・残り・機嫌の
//   下がる歌手を見せるだけ。2回目で見せたとおりの額が引かれ、機嫌が下がる。すぐの二度押し（ui.notice.tapGuardMs まで）では決まらない
// - 「大トリへ」1タップ・▲▼のどちらで動かしても見込みが出る。「約束に戻す」1タップで見込みが消え、確定が1タップに戻る
// - 本番の最後の組が伝説の名演の年は、勝ち組の発表の札に金の飾りが出て、そのまま結果へ進む
//
// 見込みの額は、エンジンの view（order.adjust・adjustCost・leftAfterAdjust）と画面の字の両方を読み、確定したあとのエンジンの予算と比べる。
// 押すのは全部 locator.click() か browser.mouse（本物の入力。守りは click の detail で見分けるので、式の click() では確かめられない）。
// 高さで形が変わる（740 未満は行が低い）ので、360×640 の環境では 360×560（SHORT_VIEWPORT）でも同じことを回す
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, SHORT_VIEWPORT, guard, logSeed, waitReady } from './support.mjs';

const SEED = 11; // 1年目の場面を探し始めるシード。歌手や額は決め打ちにせず、画面とエンジンから読む
const TRIES = 300; // 探すシードの数（約束済みの歌手が話題になる年・最後の組の伝説の名演は、数十に1つ）
const DOUBLE_GAP = 100; // 指の二度押しの間（ミリ秒）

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
    expect([...await browser.evaluate(() => window.__dopaProblems || ['記録がない（guard を呼んでいない）']), ...net]).toEqual([]);
  });
}

// 遊ぶ起動（本物のタイマーで動く）を「はじめる」から始め、1年目の want の場面まで決まった進め方で進める。前提を満たさなければ次のシードへ。
// order の前提：hot は「トリ・大トリの外にいる今年の話題の歌手」（声がけしていない歌手が先）。大トリへ入れ替えたときに、
//   hot＝約束を破るのは大トリの1組で、払っても残りが0以上／hotCut＝払うと残りが0を割る／hotBooked＝話題の歌手も声がけ済みで、2組が動く
// show の前提：あと1組で、その出来が legend＝伝説の名演／plain＝伝説の名演でない
async function playTo({ app, browser, label }, want) {
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  const at = await browser.evaluate(([w, from, tries]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click();
    const toOotori = (s) => {
      const o = E.view(s).order;
      const hots = o.slots.map((x, i) => ({ x, i })).filter((z) => z.x.surgedBoost > 0 && !z.x.surgedClosing);
      const hot = hots.find((z) => !z.x.booked) || hots[0];
      if (!hot || o.adjust.length || o.slots.length !== 8) return null;
      const after = E.view(E.apply(s, { type: 'swap', a: hot.i, b: o.ootoriIndex }).state).order;
      return { hot, after };
    };
    const lastGrade = (s) => E.apply(s, { type: 'perform' }).events.find((e) => e.type === 'performed').grade;
    // 指名の歌手がいる年は除く（動かすと会社も降りて、残りの見込みに協賛の額も入る。binds.e2e.mjs が見る）
    const order = (ok) => ({ at: (v, s) => s.phase === 'order' && !v.policy.binds.some((b) => b.key === 'nominate'), ready: (s) => { const r = toOotori(s); return !!r && ok(r); } });
    const last = (ok) => ({ at: (v, s) => s.phase === 'show' && v.show.index === v.show.total - 1, ready: ok });
    const scene = {
      hot: order((r) => !r.hot.x.booked && r.after.adjust.length === 1 && r.after.leftAfterAdjust >= 0),
      hotCut: order((r) => r.after.adjust.length > 0 && r.after.leftAfterAdjust < 0),
      hotBooked: order((r) => !!r.hot.x.booked),
      legend: last((s) => lastGrade(s) === 'legend'),
      plain: last((s) => lastGrade(s) !== 'legend'),
    }[w];
    let found = false;
    for (let n = 0; n < tries && !found; n++) {
      if (n > 0) ui.startGame(from + n);
      found = ui.drive((v, s) => s.year > 1 || scene.at(v, s)) && ui.app.state.year === 1 && scene.ready(ui.app.state);
    }
    if (!found) return { error: `${w} の場面になるシードがない（seed ${from} から ${tries} 個）` };
    ui.route();
    // 届いた本物のタップと、そのタップの始末が全部済んだ直後（次のタイマーの前）の様子を記録する。
    // 確定すると年の進行のタイマーが動き出すので、あとから読むと次のできごとが混ざる
    window.__taps = [];
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      const t = { at: e.timeStamp, real: e.isTrusted && e.detail > 0, primary: !!b && b.hasAttribute('data-primary'), after: null };
      window.__taps.push(t);
      setTimeout(() => {
        const v = E.view(ui.app.state);
        t.after = {
          phase: ui.app.state.phase,
          screen: document.getElementById('app').getAttribute('data-screen'),
          left: v.budget.left,
          events: JSON.parse(JSON.stringify(ui.app.events)),
          paid: v.budget.lines.filter((x) => x.key === 'adjust').map((x) => ({ label: x.label, value: x.value })), // 予算の内訳の行（使ったお金は負）
          moods: ui.app.state.bookings.map((x) => ({ id: x.singerId, mood: x.mood, moved: !!x.moved })),
        };
      }, 0);
    }, true);
    return { seed: ui.app.seed, still: !!ui.still, narrow: ui.listTagNarrow(), height: innerHeight };
  }, [want, SEED, TRIES]);
  expect(at.error).toBeUndefined();
  logSeed(label, SEED, at.seed);
  expect(at.still).toBe(false);
  expect(at.narrow).toBe(at.height < 740); // 高い画面と低い画面の形を、環境どおりに見ている
  return at;
}

// 曲順の画面の様子。state はエンジンの状態まるごと（1回目で何も変わらないことを見る）
const read = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  // 目に見えている（画面の中にあり、ほかのものに隠れていない）ものの字。見えていなければ null
  const seen = (sel) => {
    const el = document.querySelector(sel);
    if (!el || !el.getClientRects().length) return null;
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) ? el.textContent : null;
  };
  const v = globalThis.Dopa.engine.view(ui.app.state);
  const o = v.order;
  const name = (id) => v.singers.find((x) => x.id === id).name;
  const prim = document.querySelector('[data-primary]');
  return {
    screen: document.getElementById('app').getAttribute('data-screen'),
    state: JSON.stringify(ui.app.state),
    phase: ui.app.state.phase,
    left: v.budget.left,
    order: o && { ids: o.slots.map((x) => x.singerId), booked: o.slots.filter((x) => x.booked).map((x) => ({ id: x.singerId, slot: x.booked })), keys: o.slots.map((x) => x.slotKey), adjust: o.adjust, cost: o.adjustCost, leftAfter: o.leftAfterAdjust },
    want: o && { cost: ui.fmt.money(o.adjustCost), leftAfter: ui.fmt.money(o.leftAfterAdjust), who: o.adjust.map((x) => name(x.singerId)) },
    deal: (document.querySelector('.od-deal') || { getAttribute: () => null }).getAttribute('data-deal'),
    cost: seen('.od-cost'),
    leftAfter: seen('.od-left-after'),
    cut: seen('.od-cut'),
    mood: seen('.od-mood'),
    warn: [seen('.od-warn'), seen('.od-pay > .od-more')],
    away: [...document.querySelectorAll('.od-row[data-away]')].map((x) => ({ id: x.getAttribute('data-singer'), slot: x.getAttribute('data-away') })),
    restore: seen('[data-restore]'),
    primary: seen('[data-primary]'),
    confirm: !!prim && prim.hasAttribute('data-confirm'),
    pressed: prim && prim.getAttribute('aria-pressed'),
    asking: ui.orderAsk.on(),
  };
});

// 約束どおり：払うものなし、確定は1タップの形
function expectKept(s) {
  expect([s.screen, s.phase]).toEqual(['order', 'order']);
  expect(s.order.adjust).toEqual([]);
  expect([s.order.cost, s.order.leftAfter]).toEqual([0, s.left]);
  expect([s.cost, s.leftAfter, s.mood, s.restore, s.away]).toEqual([null, null, null, null, []]);
  expect([s.primary, s.confirm, s.asking]).toEqual(['決めて先へ', false, false]);
}

// 動かした歌手がいる：見込みの額・残り・機嫌の下がる歌手が見えていて、エンジンの見込みと同じ。まだ何も払っていない
function expectPay(s, before, { asking = false } = {}) {
  expect([s.screen, s.phase, s.deal]).toEqual(['order', 'order', 'pay']);
  // 払うのは、約束の枠の位置にいない声がけ済みの歌手だけ（位置は画面の外から数え直す）
  const moved = s.order.booked.filter((x) => s.order.keys[s.order.ids.indexOf(x.id)] !== x.slot);
  expect(s.order.adjust.map((x) => x.singerId).sort()).toEqual(moved.map((x) => x.id).sort());
  expect(moved.length).toBeGreaterThan(0);
  expect(s.order.cost).toBeGreaterThan(0);
  expect(s.order.adjust.reduce((a, x) => a + x.cost, 0)).toBeCloseTo(s.order.cost, 6);
  expect(s.left).toBe(before.left);
  expect(s.order.leftAfter).toBeCloseTo(before.left - s.order.cost, 6);
  expect([s.cost, s.leftAfter]).toEqual([s.want.cost, s.want.leftAfter]);
  expect(s.cut).toBe(s.order.leftAfter < 0 ? '→ケチ進行' : null);
  expect(s.mood).toBe(`機嫌↓ ${moved.length > 1 ? `赤い行の${moved.length}組` : s.want.who[0]}`);
  expect(s.away.map((x) => x.id).sort()).toEqual(moved.map((x) => x.id).sort()); // 赤い行はその歌手だけ
  expect(s.restore).toBe('約束に戻す');
  expect([s.confirm, s.pressed, s.asking]).toEqual([true, String(asking), asking]);
  expect(s.primary).toBe(`${asking ? 'もう一度押す' : '決めて先へ'}調整費 ${s.want.cost}`);
  if (asking) expect(s.warn.filter(Boolean).join()).toContain('下振れしやすい'); // 確かめのあいだは、出来への響きもどの高さでも見える
}

const PRIMARY = '#app[data-screen="order"] [data-primary]';
const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));
// 1回目を押した時刻の守りが明けるまで待つ
const waitGuard = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  while (performance.now() < ui.orderAsk.at() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});
// これまでに届いたタップ（最後のタップの始末が済むのを待ってから読む）
const taps = (browser) => browser.evaluate(async () => {
  while (window.__taps.some((t) => !t.after)) await new Promise((r) => setTimeout(r, 5));
  return { list: window.__taps, askAt: globalThis.Dopa.ui.orderAsk.at(), guard: globalThis.Dopa.ui.notice.tapGuardMs };
});

// sel の真ん中を、二度押しの間で2回押す（マウスは動かさない。2回目に何があるかは見ない）。返すのは届いた2つのタップ
async function doubleTap(browser, sel) {
  const p = await browser.evaluate((q) => {
    window.__taps.length = 0;
    const r = document.querySelector(q).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, sel);
  await browser.mouse.move(p.x, p.y);
  await browser.mouse.down();
  await browser.mouse.up();
  await waitMs(DOUBLE_GAP);
  await browser.mouse.down();
  await browser.mouse.up();
  const t = await taps(browser);
  expect(t.list.map((x) => x.real)).toEqual([true, true]); // どちらも本物の入力で届いている
  expect(t.list[1].at - t.list[0].at).toBeLessThan(t.guard); // 2回目は守りの長さのうちに届いている
  return t;
}

// 話題の歌手を「大トリへ」1タップで動かす。動かす前の様子と、動かしたあとの様子を返す
async function toOotori(browser) {
  const before = await read(browser);
  expectKept(before);
  expect(before.deal).toBe('go');
  const pair = await browser.evaluate(() => document.querySelector('[data-goto="ootori"]').getAttribute('data-pair').split(':').map(Number));
  await browser.locator('[data-goto="ootori"]').click();
  const s = await read(browser);
  const ids = before.order.ids.slice();
  [ids[pair[0]], ids[pair[1]]] = [ids[pair[1]], ids[pair[0]]];
  expect(pair[1]).toBe(ids.length - 1); // 大トリは最後
  expect(s.order.ids).toEqual(ids); // その2組だけが入れ替わる
  return { before, s };
}

// 確定した：見せた見込みのとおりに払い、機嫌が下がり、phase へ進む
function expectPaid(after, s, phase) {
  expect([after.phase, after.screen]).toEqual([phase, phase]);
  expect(after.left).toBe(s.order.leftAfter);
  const e = after.events.filter((x) => x.type === 'bookingMoved');
  expect(e.length).toBe(1);
  expect(e[0].cost).toBe(s.order.cost);
  expect(e[0].moves).toEqual(s.order.adjust);
  expect(after.paid).toEqual(s.order.adjust.map((x, i) => ({ label: `調整費（${s.want.who[i]}）`, value: -x.cost })));
  const moved = s.order.adjust.map((x) => x.singerId);
  expect(after.moods.filter((x) => x.moved).map((x) => x.id).sort()).toEqual(moved.slice().sort());
  for (const m of after.moods) expect(m.mood).toBe(moved.includes(m.id) ? -1 : 0); // 機嫌が下がるのは動かした歌手だけ
}

// 1回目 → すぐの二度押し（決まらない）→ 守りの明けた2回目で決まる
async function confirmTwice(browser, before, s, phase) {
  const d = await doubleTap(browser, PRIMARY);
  expect(d.list.map((x) => x.primary)).toEqual([true, true]); // 2回目も同じボタンに届いているが、受けない
  expect(d.list[1].at - d.askAt).toBeLessThan(d.guard);
  const asked = await read(browser);
  expect(asked.state === s.state).toBe(true); // エンジンは何も変わらない
  expectPay(asked, before, { asking: true });
  await waitGuard(browser);
  await browser.locator(PRIMARY).click();
  const t = await taps(browser);
  expect(t.list.length).toBe(3);
  expectPaid(t.list[2].after, s, phase);
}

sized('order keep one tap', async (t) => {
  const { browser } = t;
  await playTo(t, 'hot');
  const s = await read(browser);
  expectKept(s);
  await browser.locator(PRIMARY).click(); // 1タップで決まる
  const { list } = await taps(browser);
  expect(list.length).toBe(1);
  const a = list[0].after;
  expect([a.phase, a.screen, a.left]).toEqual(['year', 'year', s.left]); // 残りは変わらない
  expect(a.events.filter((x) => x.type === 'bookingMoved')).toEqual([]);
  expect(a.paid).toEqual([]);
  expect(a.moods.filter((x) => x.moved || x.mood !== 0)).toEqual([]);
});

sized('order adjust two taps', async (t) => {
  const { browser } = t;
  await playTo(t, 'hot');
  const { before, s } = await toOotori(browser);
  expectPay(s, before);
  expect(s.order.adjust.length).toBe(1);
  await confirmTwice(browser, before, s, 'year');
});

// 払うと残りが0を割る：見込みに「→ケチ進行」が出ていて、決めると年の進行に戻らずケチ進行になる
sized('order adjust to cut', async (t) => {
  const { browser } = t;
  await playTo(t, 'hotCut');
  const { before, s } = await toOotori(browser);
  expectPay(s, before);
  expect(s.cut).toBe('→ケチ進行');
  await confirmTwice(browser, before, s, 'cut');
});

// 約束済みの歌手が今年の話題：大トリへ入れ替えると、その歌手と大トリの歌手の2組が約束の枠から動く
sized('order adjust two singers', async (t) => {
  const { browser } = t;
  await playTo(t, 'hotBooked');
  const { before, s } = await toOotori(browser);
  expectPay(s, before);
  expect(s.order.adjust.length).toBe(2);
  await confirmTwice(browser, before, s, s.order.leftAfter < 0 ? 'cut' : 'year');
});

sized('order adjust cancel', async (t) => {
  const { browser } = t;
  await playTo(t, 'hot');
  const { before, s } = await toOotori(browser);
  // 1回目のあと、ほかの所（見込みの箱）を押すとやめる。次の1回は、また1回目
  for (let i = 0; i < 2; i++) {
    await browser.locator(PRIMARY).click();
    const asked = await read(browser);
    expect(asked.state === s.state).toBe(true);
    expectPay(asked, before, { asking: true });
    await waitGuard(browser);
    await browser.locator('.od-deal').click();
    const off = await read(browser);
    expect(off.state === s.state).toBe(true);
    expectPay(off, before);
  }
  // 1回目のあとに▲で曲順を変えても、確かめは残らない（新しい額を見ないまま決まらない）
  await browser.locator(PRIMARY).click();
  await waitGuard(browser);
  await browser.locator(`[data-swap="${s.order.ids.length - 2}:${s.order.ids.length - 1}"]`).nth(0).click();
  const moved = await read(browser);
  expect(moved.order.ids.slice(-2)).toEqual(s.order.ids.slice(-2).reverse());
  expectPay(moved, before);
  await browser.locator(PRIMARY).click();
  const again = await read(browser);
  expect(again.state === moved.state).toBe(true);
  expectPay(again, before, { asking: true });
  // 「約束に戻す」1タップで全部の歌手が約束の枠に戻り、見込みが消えて、確定は1タップに戻る
  await waitGuard(browser);
  await browser.locator('[data-restore]').click();
  const back = await read(browser);
  expectKept(back);
  for (const x of back.order.booked) expect(back.order.keys[back.order.ids.indexOf(x.id)]).toBe(x.slot);
  await waitMs((await taps(browser)).guard);
  await browser.locator(PRIMARY).click();
  const a = (await taps(browser)).list.pop().after;
  expect([a.phase, a.left, a.paid]).toEqual(['year', before.left, []]);
});

// ▲▼での移動：トリと大トリ（どちらも声がけの枠）を入れ替えると、「大トリへ」と同じ見込みが出る。同じボタンでもう一度入れ替えると消える
sized('order adjust by arrows', async (t) => {
  const { browser } = t;
  await playTo(t, 'hot');
  const before = await read(browser);
  expectKept(before);
  const n = before.order.ids.length;
  expect(before.order.booked.map((x) => x.slot)).toContain('tori');
  const up = browser.locator(`.od-row[data-index="${n - 1}"] [data-swap="${n - 2}:${n - 1}"]`); // 大トリの行の▲
  await up.click();
  const s = await read(browser);
  expect(s.order.ids).toEqual([...before.order.ids.slice(0, n - 2), before.order.ids[n - 1], before.order.ids[n - 2]]);
  expectPay(s, before);
  expect(s.order.adjust.length).toBe(2);
  await up.click();
  const back = await read(browser);
  expectKept(back);
  expect(back.order.ids).toEqual(before.order.ids);
});

// 「約束に戻す」の二度押し：2回目は、描き直して広がった「決めて先へ」（約束どおりなら1タップ）の場所に当たる。
// 戻しただけのつもりで曲順が決まってしまわない（決めると選び直せない。二度押しの守りはほかの画面と同じ：H-065 (1)）
sized('order restore double tap', async (t) => {
  const { browser } = t;
  await playTo(t, 'hot');
  const { before } = await toOotori(browser);
  const d = await doubleTap(browser, '[data-restore]');
  expect(d.list.map((x) => x.after.phase)).toEqual(['order', 'order']);
  const back = await read(browser);
  expectKept(back);
  expect(back.order.ids).toEqual(before.order.ids);
});

// ---- 本番の最後の組 ----

// 遊ぶ起動のまま、触らずに最後の1組が歌い終わる（勝ち組の発表になる）まで待つ。途中で見えた金の札と、発表の札を返す
const watchLast = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const tag = () => (document.querySelector('.sh-legend-tag') || {}).textContent ?? null;
  const lim = performance.now() + 12000;
  let spin = 0;
  const early = [];
  while (!document.querySelector('.sh-now.is-done') && performance.now() < lim) {
    if (document.querySelector('.show.is-spin')) {
      spin++;
      if (tag() !== null) early.push(tag());
    }
    await sleep(10);
  }
  const card = document.querySelector('.sh-now.is-done');
  if (!card) return { error: `12 秒待っても勝ち組の発表にならない（画面 ${document.getElementById('app').getAttribute('data-screen')}）` };
  const v = globalThis.Dopa.engine.view(ui.app.state);
  const last = v.show.slots[v.show.slots.length - 1];
  const seen = (sel) => {
    const el = card.querySelector(sel);
    if (!el || !el.getClientRects().length) return null;
    const r = el.getBoundingClientRect();
    const c = card.getBoundingClientRect();
    if (r.left < c.left - 0.5 || r.right > c.right + 0.5 || r.top < c.top - 0.5 || r.bottom > c.bottom + 0.5) return '札からはみ出している';
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) ? el.textContent : null;
  };
  const glow = card.querySelector('.sh-legend-glow');
  const g = glow && glow.getBoundingClientRect();
  const gs = glow && getComputedStyle(glow);
  const r = {
    spin: spin > 0,
    early,
    grade: last.grade,
    want: `★${last.gradeLabel}★ ${v.singers.find((x) => x.id === last.singerId).name}`,
    tag: seen('.sh-legend-tag'),
    gold: card.classList.contains('grade-legend'),
    glow: !!glow && g.width >= card.clientWidth * 0.9 && g.height >= card.clientHeight * 0.9 && Number(gs.opacity) > 0 && gs.visibility === 'visible' && gs.backgroundImage !== 'none',
    winner: seen('.sh-winner'),
    winnerLabel: v.show.winnerLabel,
  };
  // 飾りがあっても、待ちは変わらず、触らずに結果へ進む
  const lim2 = performance.now() + globalThis.Dopa.config.timing.noticeHold * 1000 + 700;
  while (document.getElementById('app').getAttribute('data-screen') === 'show' && performance.now() < lim2) await sleep(10);
  r.next = document.getElementById('app').getAttribute('data-screen');
  return r;
});

sized('show last legend gold', async (t) => {
  await playTo(t, 'legend');
  const r = await watchLast(t.browser);
  expect(r.error).toBeUndefined();
  expect([r.spin, r.early]).toEqual([true, []]); // リールが回っているあいだに、結果が先に見えない
  expect(r.grade).toBe('legend');
  expect([r.tag, r.gold, r.glow]).toEqual([r.want, true, true]); // 金の札（歌手の名前つき）と光
  expect([r.winner, r.next]).toEqual([r.winnerLabel, 'result']); // 勝ち組の発表も同じ札に見える
});

sized('show last plain', async (t) => {
  await playTo(t, 'plain');
  const r = await watchLast(t.browser);
  expect(r.error).toBeUndefined();
  expect(r.grade === 'legend').toBe(false);
  expect([r.tag, r.gold, r.glow]).toEqual([null, false, false]); // 伝説の名演でなければ、金の飾りは出ない
  expect([r.winner, r.next]).toEqual([r.winnerLabel, 'result']);
});

// ---- 遊び方 ----

sized('howto adjust cost', async ({ app, browser }) => {
  await app.open(PAGE);
  await waitReady(browser);
  await browser.locator('[data-face-open="howto"]').click();
  const r = await browser.evaluate(async () => {
    // 「調整費」のある、いちばん内側の文
    const el = [...document.querySelectorAll('#app *')].filter((x) => x.textContent.includes('調整費') && ![...x.children].some((c) => c.textContent.includes('調整費')))[0];
    if (!el) return { text: null };
    el.scrollIntoView({ block: 'start' });
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    const q = el.getBoundingClientRect();
    return { text: el.textContent, seen: el.contains(document.elementFromPoint(q.left + q.width / 2, q.top + 10)), item: el.parentElement.textContent };
  });
  expect(r.text).toContain('曲順で約束の枠から動かすと、調整費がかかり、機嫌が下がります');
  expect(r.seen).toBe(true);
  expect(r.item).toContain('声がけ');
});
