// 【動き】スポンサーの縛り（画面 sponsor・booking・stage・offer・announce・order・cut・year。T-713・T-714。企画書15.6・16.7、
// docs/backlog.md の M6「T-613・T-614 の完了条件」と M7「T-713・T-714 の完了条件」。持ち主：e2e）
// - 営業：契約の前に、協賛の額・縛り・指名の歌手と枠が見える。「i」でくわしく見るシートが開く。契約も外すのも1タップ
// - 破る決め方（8月の出演交渉・発表の確定、声がけの取り消し）は2回押し。1回目では画面も state も変わらず、ほかを押すとやめる。
//   2回目で決まり（3回にならない）、残りの字は押す前の箱の「残り」と同じ。すぐの連打では決まらない。破らない決め方は1タップ。
//   出演交渉（T-737）は、2回目でスロットが回り（選びはここで固まる）、結果を見せたあとの「9月へ進む」で、お金と会社が動く
// - 8月の推し（スポンサーが指名する歌手）の札には「外すと −○億」。外す・同じ行の別の人に替えると、その額が減る箱が出て、戻すと消える（企画書16.12）
// - 曲順では何を動かしても、指名の会社は降りない（枠を求める指名はなくなった。D-094）
// - 破って決めると、次に年の進行へ入ったときに1回だけ撤退の箱が出る（間にケチ進行が入っても）。止めない。履歴に目立つ行が残る
// - 禁止の演出は、押しても選ばれず、理由が見える
//
// 押すのは全部 locator.click() か browser.mouse（本物の入力。守りは click の detail で見分けるので、式の click() では確かめられない）。
// 箱の額は、画面の字と、エンジンの値（決めたあとの budget.left）・config の協賛の額の両方とくらべる
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, SHORT_VIEWPORT, guard, logSeed, pathOf, waitReady } from './support.mjs';

const DOUBLE_GAP = 100; // 指の二度押しの間（ミリ秒）
const SEED = 1; // 探し始めるシード
const TRIES = 300; // 探すシードの数
const COMMON = ['横スクロールなし', '縦に1画面に収まる', 'はみ出しなし', '名前が1行で枠に収まる', '1行の文字が折れていない', 'いちばん下のボタンが主ボタン（V1）', 'タップ領域が最小値以上', '文字が最小の大きさ以上（U6）'];
const PRIMARY = '#app [data-primary]';

// body を今の大きさで回し、360×640 の環境では 360×560 でも回す（高さで形が変わるため）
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

// 届いた本物のタップを、画面が受けるかどうかを決める前に記録する
const recordTaps = (browser) => browser.evaluate(() => {
  window.__taps = [];
  document.addEventListener('click', (e) => window.__taps.push({ at: e.timeStamp, real: e.isTrusted && e.detail > 0, screen: globalThis.Dopa.ui.app.screen, mid: !!e.target.closest('.y-mid') }), true);
});

async function openPreset({ app, browser }, screen, preset) {
  await app.open(pathOf({ screen, preset }, { selftest: false }));
  await waitReady(browser);
  await recordTaps(browser);
}

// 画面の共通の自己テストを、いまの場面のまま回す（見本ではない場面でも崩れていない）
async function expectFits(browser) {
  const bad = await browser.evaluate((names) => {
    const ui = globalThis.Dopa.ui;
    const ctx = { screen: ui.app.screen, root: document.getElementById('app'), params: {} };
    const list = ui.selfTests.filter((t) => names.includes(t.name) && !t.screen);
    if (list.length !== names.length) return [`共通の自己テストが ${list.length} 件しかない`];
    return list.map((t) => [t.name, t.fn(ctx)]).filter(([, r]) => !(r === true || (r && r.ok))).map(([n, r]) => `${n}：${typeof r === 'string' ? r : r && r.detail}`);
  }, COMMON);
  expect.soft(bad).toEqual([]); // 崩れがあっても、続きの動きまで確かめる（テストは不合格になる）
}

const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));
// 時刻 what（breakAsk・orderAsk・releaseAsk の1回目、notice＝知らせだけの画面）の二度押しの守りが明けるまで待つ
async function waitGuard(browser, what) {
  const err = await browser.evaluate(async (key) => {
    const ui = globalThis.Dopa.ui;
    const at = { ask: () => ui.breakAsk.at(), order: () => ui.orderAsk.at(), moved: () => ui.orderAsk.movedAt(), release: () => ui.releaseAsk.at(), notice: () => ui.notice.shownAt(), closed: () => ui.singerInfo.closedAt(), mid: () => ui.yearRun.state().mid.shownAt }[key]();
    if (typeof at !== 'number' || !(ui.notice.tapGuardMs > 0)) return `${key} の時刻か守りの長さが読めない（${at}・${ui.notice.tapGuardMs}）`;
    while (performance.now() < at + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
    return null;
  }, what);
  expect(err).toBe(null);
}

// 札を選んだ直後の二度押しの守り（D-101 (3)）が明けるまで待つ。選んだ札をもう一度押して「くわしく」を開く前に呼ぶ
const waitChosen = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  while (performance.now() < ui.pick.choseAt() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});
// sel の真ん中を、二度押しの間で n 回押す（マウスは動かさない）。全部が守りの長さのうちに届いたことも見る。
// got：届くはずの click の数（押せない形のボタンに当たったものは、ブラウザが click を出さない）
async function tapTimes(browser, sel, n, got = n) {
  const p = await browser.evaluate((q) => {
    window.__taps.length = 0;
    const r = document.querySelector(q).getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, sel);
  await browser.mouse.move(p.x, p.y);
  for (let i = 0; i < n; i++) {
    if (i) await waitMs(DOUBLE_GAP);
    await browser.mouse.down();
    await browser.mouse.up();
  }
  const { taps, ms } = await browser.evaluate(() => ({ taps: window.__taps.slice(), ms: globalThis.Dopa.ui.notice.tapGuardMs }));
  expect(taps.map((t) => t.real)).toEqual(Array(got).fill(true));
  expect(taps[got - 1].at - taps[0].at).toBeLessThan(ms); // ここが外れたら、守りを確かめたことにならない
  return { taps, ms };
}

// 画面の様子。box は見えている箱（なければ null）。want は、その画面の view の breaks と、破る社の協賛の合計（config の値）から作った字
const read = (browser) => browser.evaluate(() => {
  const D = globalThis.Dopa;
  const ui = D.ui;
  const text = (el, sel) => (el && el.querySelector(sel) ? el.querySelector(sel).textContent : null);
  // 目に見えている：画面の中にあり、真ん中も四辺の真ん中も、ほかのものに隠れていない（角は丸いので見ない）
  const seen = (el) => {
    if (!el || !el.getClientRects().length) return false;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    return [[cx, cy], [r.left + 3, cy], [r.right - 3, cy], [cx, r.top + 3], [cx, r.bottom - 3]].every(([x, y]) => el.contains(document.elementFromPoint(x, y)));
  };
  const v = D.engine.view(ui.app.state);
  const row = v.offer && ui.releaseAsk.id() ? v.offer.booked.find((r) => r.singerId === ui.releaseAsk.id()) : null;
  const src = v.booking || v.announce || v.order || (row && row.release) || { breaks: [] };
  const add = (id) => D.config.sponsor.options.find((o) => o.id === id).add;
  const boxes = [...document.querySelectorAll('.br')].filter((b) => b.getClientRects().length);
  const b = boxes[0];
  const prim = document.querySelector('.screen [data-primary]');
  return {
    screen: document.getElementById('app').getAttribute('data-screen'),
    phase: ui.app.state.phase,
    state: JSON.stringify(ui.app.state),
    spins: v.booking ? v.booking.rows.flatMap((r) => r.cards).filter((c) => c.picked && c.prob > 0).length : null, // スロットを回す組の数
    left: v.budget.left,
    leftText: text(document, '.y-left') || text(document, '.screen.pk [data-left]') || text(document, '.ev-left') || text(document, '.ct-left strong'),
    leftWant: ui.fmt.money(v.budget.left),
    boxes: boxes.length,
    box: b ? { seen: seen(b), top: Math.round(b.getBoundingClientRect().top), names: [...b.querySelectorAll('.br-name')].map((x) => x.textContent), amount: text(b, '.br-amount'), left: text(b, '.br-left'), cut: !!b.querySelector('.br-cut'), lines: b.querySelectorAll('.br-line').length, head: text(b, '.br-head') } : null,
    want: { ids: src.breaks.map((x) => x.sponsorId), names: src.breaks.map((x) => x.name), amount: src.breaks.length ? ui.fmt.money(src.breaks.reduce((a, x) => a + add(x.sponsorId), 0)) : null, left: src.breaks.length ? ui.fmt.money(src.leftAfterBreaks) : null, under: src.leftAfterBreaks < 0 },
    binds: v.policy.binds.map((x) => x.sponsorId),
    primary: prim ? prim.textContent : null,
    primarySeen: seen(prim),
    confirm: !!prim && prim.hasAttribute('data-confirm'),
    pressed: prim ? prim.getAttribute('aria-pressed') : null,
    done: text(document, '.br-done'),
    doneSeen: seen(document.querySelector('.br-done')),
  };
});

// 箱がただ1つ見えていて、だれが降り・いくら減り・残りがいくらか、エンジンの見込みと協賛の額のとおり
function expectBox(s) {
  expect(s.want.ids.length).toBeGreaterThan(0);
  expect(s.boxes).toBe(1);
  expect([s.box.seen, s.box.names, s.box.amount, s.box.left, s.box.cut, s.box.lines]).toEqual([true, s.want.names, s.want.amount, s.want.left, s.want.under, s.want.ids.length]);
}
const LABEL = /^(決めて先へ|声をかけて回す|声をかける|声をかけずに進む)/; // 主ボタンの字の始め。出演交渉は、困ることの1行が続くことがある
function expectNoBox(s) {
  expect([s.want.ids, s.boxes, s.confirm, s.primarySeen]).toEqual([[], 0, false, true]);
  // 出演交渉：回す組がなければ「声をかける」（当たりなしの札だけを選んだ年。T-726）
  expect(s.primary).toMatch(s.screen === 'booking' ? (s.spins ? /^声をかけて回す/ : /^声をかける/) : /^決めて先へ$/);
}
// 決まった：残りの字は、押す前の箱の「残り」と同じ。降りた社の約束はもうない
function expectDecided(s, before) {
  expect(s.phase).toBe(before.want.under ? 'cut' : 'year');
  expect(s.screen).toBe(s.phase);
  expect([s.leftText, s.leftWant]).toEqual([before.box.left, before.box.left]);
  expect(s.binds.filter((x) => before.want.ids.includes(x))).toEqual([]);
}
// 出演交渉：決めたあとの結果の場面。全部の結果が出るまで待つ。まだお金も会社も動いていない（残りの字は、もう箱の「残り」）。箱は出ない
async function expectSpun(browser, before) {
  expect(await browser.evaluate(async () => {
    const lim = performance.now() + 20000;
    while (!document.querySelector('.screen.booking[data-spin="done"][data-notice="hold"]') && performance.now() < lim) await new Promise((r) => setTimeout(r, 10));
    return document.getElementById('app').getAttribute('data-stage');
  })).toBe('spun');
  const s = await read(browser);
  expect([s.screen, s.phase, s.primarySeen, s.confirm, s.boxes]).toEqual(['booking', 'booking', true, false, 0]);
  expect(s.primary).toMatch(before.want.under ? /^先へ進む/ : /^(\d+月へ|先へ)進む/); // 残りが0を割っていれば、次の月ではなくケチ進行へ

  expect([s.left, s.binds]).toEqual([before.left, before.binds]);
  if (before.box) expect(s.leftText).toBe(before.box.left);
  await waitGuard(browser, 'notice');
}
// 決めたあと、次の画面まで（出演交渉だけは、結果を見て「先へ進む」。回す組がなければ、結果の場面はない）
async function settle(browser, before) {
  if (before.screen !== 'booking' || !before.spins) return;
  await expectSpun(browser, before);
  await browser.locator(PRIMARY).click();
}

// ---- 確定の2回押し（8月の出演交渉・発表） ----

// others：1回目のあとに押す「ほか」（画面を替えないもの）
const CONFIRMS = [
  { screen: 'booking', ask: 'ask', others: ['.br-head', '.pk-eye'] },
  { screen: 'announce', ask: 'ask', others: ['.br-head', '.ev-head h2'] },
];
for (const z of CONFIRMS) {
  sized(`binds ${z.screen} confirm`, async (t) => {
    const { browser } = t;
    await openPreset(t, z.screen, 'breaks');
    const s = await read(browser);
    expectBox(s);
    const cost = s.primary.replace(LABEL, ''); // 出演交渉は、困ることの1行（ケチ進行・約束）が続くことがある
    expect([s.confirm, s.pressed, s.primarySeen, LABEL.test(s.primary)]).toEqual([true, 'false', true, true]);
    for (const other of z.others) {
      await browser.locator(PRIMARY).click();
      const a = await read(browser);
      expect(a.state === s.state).toBe(true);
      expect([a.screen, a.primary, a.pressed, a.primarySeen]).toEqual([z.screen, `もう一度押す${cost}`, 'true', true]);
      expectBox(a);
      expect(a.box.top).toBe(s.box.top); // 指の下のものが動かない
      await expectFits(browser);
      await waitGuard(browser, z.ask);
      await browser.locator(other).click();
      const b = await read(browser);
      expect(b.state === s.state).toBe(true);
      expect([b.screen, b.primary, b.pressed]).toEqual([z.screen, s.primary, 'false']); // やめた
      expectBox(b);
    }
    await browser.locator(PRIMARY).click();
    await waitGuard(browser, z.ask);
    expect((await read(browser)).state === s.state).toBe(true);
    await browser.locator(PRIMARY).click(); // 2回目で決まる（3回にならない）
    await settle(browser, s);
    expectDecided(await read(browser), s);
  });

  // すぐの連打（2回目も3回目も守りのうち）では決まらない。そのあと落ち着いて1回押せば決まる
  sized(`binds ${z.screen} rapid taps`, async (t) => {
    const { browser } = t;
    await openPreset(t, z.screen, 'breaks');
    const s = await read(browser);
    const { taps } = await tapTimes(browser, PRIMARY, 3);
    expect(taps.map((x) => x.screen)).toEqual([z.screen, z.screen, z.screen]);
    const a = await read(browser);
    expect(a.state === s.state).toBe(true);
    expect([a.screen, a.pressed, /^もう一度押す/.test(a.primary)]).toEqual([z.screen, 'true', true]);
    await waitGuard(browser, z.ask);
    await browser.locator(PRIMARY).click();
    await settle(browser, s);
    expectDecided(await read(browser), s);
  });
}

// 曲順では、指名の会社は降りない（D-094。指名は「8月に声をかける」までの約束で、枠は問わない）：指名の歌手をどこへ動かしても、撤退の箱が出ず、
// 決めても約束が残る（調整費の2回押しは order.e2e.mjs が見る）
sized('binds order nominee', async ({ app, browser, label }) => {
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  const at = await browser.evaluate(([from, tries]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click();
    const sign = ui.signWith((o) => !!o.nominee);
    const pick = (s, acts) => sign(s, acts) || (s.phase === 'booking' ? acts.find((a) => a.type === 'proceed') : null);
    for (let n = 0; n < tries; n++) {
      if (n > 0) ui.startGame(from + n);
      if (!ui.drive((v, s) => s.year > 1 || s.phase === 'order', pick) || ui.app.state.year > 1) continue;
      const v = E.view(ui.app.state);
      const on = v.policy.binds.find((b) => b.key === 'nominate' && !b.off && v.order.slots.some((x) => x.singerId === b.singerId));
      if (!on || v.order.adjust.length || v.order.slots.findIndex((x) => x.singerId === on.singerId) < 1) continue;
      ui.app.events = [];
      ui.route();
      return { seed: ui.app.seed, singer: on.singerId, sponsor: on.sponsorId };
    }
    return { error: `場面になるシードがない（seed ${from} から ${tries} 個）` };
  }, [SEED, TRIES]);
  expect(at.error).toBeUndefined();
  logSeed(label, SEED, at.seed);
  await recordTaps(browser);
  const s = await read(browser);
  expectNoBox(s);
  expect(s.binds).toContain(at.sponsor);
  for (let k = 0; k < 2; k++) {
    const i = await browser.evaluate((id) => Number(document.querySelector(`.od-row[data-singer="${id}"]`).getAttribute('data-index')), at.singer);
    if (i < 1) break;
    await browser.locator(`.od-row[data-singer="${at.singer}"] [data-swap="${i - 1}:${i}"]`).click();
    const a = await read(browser);
    expect([a.want.ids, a.boxes, await browser.evaluate((id) => Number(document.querySelector(`.od-row[data-singer="${id}"]`).getAttribute('data-index')), at.singer)]).toEqual([[], 0, i - 1]);
    await expectFits(browser);
  }
  const a = await read(browser);
  await waitGuard(browser, 'moved');
  await browser.locator(PRIMARY).click();
  if (a.confirm) { // 調整費のかかる曲順は2回押し
    await waitGuard(browser, 'order');
    await browser.locator(PRIMARY).click();
  }
  const b = await read(browser);
  expect(b.phase).not.toBe('order');
  expect(b.binds).toContain(at.sponsor); // 降りていない
});

// ---- 声がけの取り消し（どの大きさでも、顔を押したシートの中だけ。T-719） ----

const releaseButton = (browser) => browser.evaluate(() => `.sg-sheet-wrap [data-release="${globalThis.Dopa.ui.releaseAsk.id()}"]`);

sized('binds release', async (t) => {
  const { browser } = t;
  await openPreset(t, 'offer', 'breaks');
  const s = await read(browser); // 開いた時点が、1回目を押した形
  expectBox(s);
  const btn = await releaseButton(browser);
  const id = /"(.+)"/.exec(btn)[1];
  await expectFits(browser);
  await waitGuard(browser, 'release');
  await browser.locator(btn).click();
  const a = await read(browser);
  expect([a.screen, a.phase, a.boxes]).toEqual(['offer', 'offer', 0]);
  expect(a.leftWant).toBe(s.box.left); // 画面の「残り」は、選んでいる人のギャラも引いた数（offer.e2e.mjs が見る）
  expect([a.doneSeen, a.done]).toEqual([true, `${s.want.names[0]}が撤退（−${s.want.amount}）`]);
  expect(a.binds.filter((x) => s.want.ids.includes(x))).toEqual([]);
  expect(await browser.evaluate((x) => globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state).singers.find((y) => y.id === x).booked, id)).toBeFalsy();
  await expectFits(browser);
});

// 取り消しも、すぐの連打では進まない（いったんやめてから、1回目から押す）
sized('binds release rapid taps', async (t) => {
  const { browser } = t;
  await openPreset(t, 'offer', 'breaks');
  const s = await read(browser);
  const btn = await releaseButton(browser);
  await browser.locator('.sg-sheet-wrap [data-close]').click(); // シートを閉じるとやめる → 開き直すと、もとの字
  await waitGuard(browser, 'closed');
  await browser.locator(`.offer [data-booked][data-info="${/"(.+)"/.exec(btn)[1]}"]`).click();
  expect(await browser.evaluate(() => globalThis.Dopa.ui.releaseAsk.id())).toBe(null);
  expect((await read(browser)).state === s.state).toBe(true);
  await tapTimes(browser, btn, 3);
  const a = await read(browser);
  expect(a.state === s.state).toBe(true);
  expectBox(a); // 確かめのまま
  await waitGuard(browser, 'release');
  await browser.locator(btn).click();
  expect((await read(browser)).leftWant).toBe(s.box.left);
});

// ---- 破らなければ1タップ。推しを外す・替えると箱が出て、戻すと消える ----

sized('binds kept one tap', async (t) => {
  for (const [screen, preset] of [['booking', null], ['booking', 'summer'], ['booking', 'trend'], ['announce', null]]) {
    await openPreset(t, screen, preset);
    const s = await read(t.browser);
    expectNoBox(s);
    await t.browser.locator(PRIMARY).click();
    await settle(t.browser, s); // 出演交渉は、1タップで回る
    const a = await read(t.browser);
    expect([a.phase, a.screen]).toEqual(['year', 'year']);
    expect(a.binds).toEqual(expect.arrayContaining(s.binds)); // だれも降りていない
  }
});

// 8月の札：推しの歌手（会社・減る額）・ほかの歌手・選んでいる人（画面の印）と、札の「協賛」の字
const nominees = (browser) => browser.evaluate(() => {
  const D = globalThis.Dopa;
  const v = D.engine.view(D.ui.app.state);
  const rows = v.booking.rows.flatMap((r) => r.cards);
  return {
    list: rows.filter((c) => c.pact).map((c) => ({ by: c.pact.sponsorId, add: D.config.sponsor.options.find((o) => o.id === c.pact.sponsorId).add, singer: c.singerId })),
    others: rows.filter((c) => !c.pact).map((c) => c.singerId),
    words: Object.fromEntries([...document.querySelectorAll('.booking [data-item="pact"] .v')].map((x) => [x.closest('[data-singer]').getAttribute('data-singer'), x.textContent])),
    cost: Object.fromEntries(rows.map((c) => [c.singerId, Math.round(c.cost * 10)])),
  };
});
const pressed = (browser) => browser.evaluate(() => [...document.querySelectorAll('.booking [data-singer][aria-pressed="true"]')].map((c) => c.getAttribute('data-singer')));
const cardOf = (id) => `.booking [data-singer="${id}"]`;
const tenthsOf = (text) => { const m = /^([−-]?)(\d+(?:\.\d)?)億円$/.exec(text); return Math.round(Number(m[2]) * 10) * (m[1] ? -1 : 1); };
const spots = (browser) => browser.evaluate(() => { // 行の箱の中は、送りを足した場所
  const top = document.querySelector('.booking .pk-rows').scrollTop;
  return [...document.querySelectorAll('.booking .pk-steps, .booking .pk-eye, .booking .pk-card, .booking .pk-st, .booking [data-primary]')].map((n) => { const r = n.getBoundingClientRect(); return [r.left, r.top + (n.matches('.pk-card') ? top : 0), r.width, r.height].map(Math.round).join('/'); });
});

// 推しを外す（くわしくの「枠を空ける」）・ほかの人に替えると、その会社の箱が出て、下の1行の残りが「値段の差」と「協賛の額」だけ動く。札も下の1行も
// 主ボタンも動かない。戻すと消えて、もとどおり
sized('binds booking cards', async (t) => {
  const { browser } = t;
  await openPreset(t, 'booking', 'summer');
  const s0 = await read(browser);
  const p0 = await pressed(browser);
  const at = await spots(browser);
  expectNoBox(s0);
  const n = await nominees(browser);
  expect(n.list.length).toBe(1); // 指名を出すのは1社だけ（D-094）
  const [one] = n.list;
  expect(p0).toContain(one.singer); // おすすめに入っている
  expect(n.words).toEqual({ ...Object.fromEntries(n.others.map((id) => [id, '—'])), [one.singer]: `外すと −${one.add}億` });
  const back = async () => {
    const b = await read(browser);
    expectNoBox(b);
    expect([b.primary, b.leftText, (await pressed(browser)).sort(), await spots(browser)]).toEqual([s0.primary, s0.leftText, [...p0].sort(), at]);
  };
  // 枠を空ける
  await waitChosen(browser);
  await browser.locator(cardOf(one.singer)).click();
  await browser.locator(`.sg-sheet-wrap [data-empty="${one.singer}"]`).click();
  await waitGuard(browser, 'closed');
  const a = await read(browser);
  expectBox(a);
  expect([a.want.ids, a.confirm, a.primarySeen, await spots(browser)]).toEqual([[one.by], true, true, at]);
  expect(tenthsOf(a.leftText)).toBe(tenthsOf(s0.leftText) + n.cost[one.singer] - Math.round(one.add * 10));
  await expectFits(browser);
  await browser.locator(cardOf(one.singer)).click();
  await back();
  // ほかの人に替える：推しが外れるまで押す（3人目を押すと、2人のまま1人だけ入れ替わる）
  for (const id of n.others) {
    if ((await pressed(browser)).includes(id)) continue;
    await browser.locator(cardOf(id)).click();
  }
  let now = await pressed(browser);
  if (now.includes(one.singer)) { // 推しでないほうが抜けた：推しの枠を空けて、残りの人を入れる
    await waitChosen(browser);
    await browser.locator(cardOf(one.singer)).click();
    await browser.locator(`.sg-sheet-wrap [data-empty="${one.singer}"]`).click();
    await waitGuard(browser, 'closed');
    await browser.locator(cardOf(n.others.find((id) => !now.includes(id)))).click();
    now = await pressed(browser);
  }
  expect([...now].sort()).toEqual([...n.others].sort());
  const c = await read(browser);
  expectBox(c);
  expect([c.want.ids, await spots(browser)]).toEqual([[one.by], at]);
  await expectFits(browser);
  // 推しを押すと戻る（だれと入れ替わるかはエンジンが決めるので、もとの2人になるまで直す）
  await browser.locator(cardOf(one.singer)).click();
  expectNoBox(await read(browser));
  const left = p0.find((id) => id !== one.singer);
  now = await pressed(browser);
  if (!now.includes(left)) {
    const extra = now.find((id) => id !== one.singer);
    await waitChosen(browser);
    await browser.locator(cardOf(extra)).click();
    await browser.locator(`.sg-sheet-wrap [data-empty="${extra}"]`).click();
    await waitGuard(browser, 'closed');
    await browser.locator(cardOf(left)).click();
  }
  await back();
});

// ---- 撤退の知らせ（年の進行） ----

// 遊ぶ起動（本物のタイマーで動く）で、指名のある社と契約した1年目の8月まで進め、推しの歌手の枠を画面で空ける。
// under なら外すと残りが0を割る年、ちがえば0以上の年。返すのは、箱が出ている画面の様子
async function toBroken({ app, browser, label }, under) {
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  const at = await browser.evaluate(([from, tries, want]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click();
    const sign = ui.signWith((o) => !!o.nominee);
    // under の年は、お金の残らない決まった操作（いちばん高い司会など）で進める
    const pick = (s, acts) => sign(s, acts) || (want && ui.spendPick(s, acts)) || (s.phase === 'booking' ? acts.find((a) => a.type === 'proceed') : null);
    for (let n = 0; n < tries; n++) {
      if (n > 0) ui.startGame(from + n);
      if (!ui.drive((v, s) => s.year > 1 || ui.atRound('summer', 1)(v, s), pick) || ui.app.state.year > 1) continue;
      const pact = E.view(ui.app.state).booking.rows.flatMap((r) => r.cards).find((c) => c.pact && c.picked);
      if (!pact) continue;
      const v = E.view(E.apply(ui.app.state, { type: 'toggleCandidate', singerId: pact.singerId }).state);
      if (v.booking.breaks.length !== 1 || v.booking.leftAfterBreaks < 0 !== want) continue;
      if (!v.booking.rows.some((r) => r.cards.some((c) => c.picked && c.prob > 0))) continue; // 回す組がある（このあと結果の場面を見る）
      ui.app.events = [];
      ui.route();
      return { seed: ui.app.seed, still: !!ui.still, id: pact.singerId };
    }
    return { error: `場面になるシードがない（seed ${from} から ${tries} 個）` };
  }, [SEED, TRIES, under]);
  expect(at.error).toBeUndefined();
  logSeed(label, SEED, at.seed);
  expect(at.still).toBe(false);
  await recordTaps(browser);
  await waitChosen(browser);
  await browser.locator(cardOf(at.id)).click();
  await browser.locator(`.sg-sheet-wrap [data-empty="${at.id}"]`).click();
  await waitGuard(browser, 'closed');
  const s = await read(browser);
  expectBox(s);
  expect(s.want.under).toBe(under);
  return s;
}
// 2回押しで決めて、結果の場面の、主ボタンを押せるところまで（会社はまだ降りていない）
async function confirmSpun(browser, s) {
  await browser.locator(PRIMARY).click();
  await waitGuard(browser, 'ask');
  await browser.locator(PRIMARY).click();
  await expectSpun(browser, s);
}

// 年の進行の撤退の箱と、履歴の目立つ行
const readYear = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  const box = document.querySelector('.y-mid');
  const r = box && box.getBoundingClientRect();
  const ys = ui.yearRun.state();
  const plain = document.querySelector('.feed-line:not([data-alert]) .feed-text');
  return {
    screen: ui.app.screen,
    day: ui.app.state.day,
    items: box ? [...box.querySelectorAll('[data-mid-kind="broken"]')].map((x) => ({ id: x.getAttribute('data-mid-sponsor'), label: x.querySelector('.y-mid-label').textContent, name: x.querySelector('.y-mid-name').textContent, delta: x.querySelector('.delta').textContent, text: x.querySelector('.y-mid-text').textContent })) : [],
    seen: !!box && box.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && r.top >= 0 && r.bottom <= innerHeight,
    alerts: [...document.querySelectorAll('.feed-line[data-alert]')].map((x) => ({ text: x.querySelector('.feed-text').textContent, delta: (x.querySelector('.delta') || {}).textContent ?? null, marked: !plain || getComputedStyle(x).backgroundColor !== getComputedStyle(plain.closest('.feed-line')).backgroundColor || getComputedStyle(x).borderLeftColor !== getComputedStyle(plain.closest('.feed-line')).borderLeftColor })),
    run: [ys.paused, ys.ticking],
  };
});
function expectNews(y, s) {
  expect([y.screen, y.seen]).toEqual(['year', true]);
  expect(y.items.map((x) => [x.id, x.label, x.name])).toEqual(s.want.ids.map((id, i) => [id, '撤退', s.want.names[i]]));
  for (const x of y.items) expect(x.text).toContain('約束を守れなかった：');
  if (s.want.ids.length === 1) expect(y.items[0].delta).toBe(`−${s.want.amount}`);
  for (const name of s.want.names) {
    const line = y.alerts.find((x) => x.text.includes(name));
    expect(line === undefined).toBe(false);
    expect([/^−/.test(line.delta || ''), line.marked]).toEqual([true, true]);
  }
}
// 触らずに待つ：箱が消えて、日が進む
const watchGone = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  const day = ui.app.state.day;
  const at = ui.yearRun.state().mid.shownAt;
  const lim = performance.now() + 8000;
  while (document.querySelector('.y-mid [data-mid-kind="broken"]') && performance.now() < lim) await new Promise((r) => setTimeout(r, 10));
  const len = performance.now() - at;
  while (ui.app.state.day === day && performance.now() < lim) await new Promise((r) => setTimeout(r, 10));
  return { gone: !document.querySelector('.y-mid [data-mid-kind="broken"]'), len, hold: globalThis.Dopa.config.timing.noticeHold * 1000, moved: ui.app.state.day > day, paused: ui.yearRun.state().paused };
});

sized('binds broken news', async (t) => {
  const { browser } = t;
  const s = await toBroken(t, false);
  await confirmSpun(browser, s);
  await browser.locator(PRIMARY).click();
  const y = await readYear(browser);
  expectNews(y, s);
  expect(y.run).toEqual([false, true]); // 年の進行は止まっていない
  expectDecided(await read(browser), s);
  await expectFits(browser);
  const g = await watchGone(browser);
  expect([g.gone, g.moved, g.paused]).toEqual([true, true, false]);
  expect(g.len).toBeGreaterThanOrEqual(g.hold - 5); // 読めるだけ出ている
  // 次のイベントのあと、もう1度年の進行に入っても、箱は出ない。履歴の行は残っている
  const again = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    if (!ui.drive((v, st) => st.phase === 'offer')) return null;
    ui.app.events = [];
    ui.route();
    const at = ui.app.screen;
    if (!ui.drive((v, st) => st.phase === 'year')) return null;
    ui.app.events = [];
    ui.route();
    return at;
  });
  expect(again).toBe('offer');
  const z = await readYear(browser);
  expect([z.screen, z.items]).toEqual(['year', []]);
});

// ケチ進行が間に入っても、年の進行へ戻ったときに1回出る。「先へ進む」がそのまま二度押しになっても、ケチ進行は進まない・削らない
// （余分の1回は、まだ押せない「決めて先へ」に当たって届かない）
sized('binds broken news after cut', async (t) => {
  const { browser } = t;
  const s = await toBroken(t, true);
  await confirmSpun(browser, s);
  const { taps } = await tapTimes(browser, PRIMARY, 2, 1);
  expect(taps[0].screen).toBe('booking');
  const c = await read(browser);
  expectDecided(c, s); // 削られていない（残りが箱の数のまま）
  expect(await browser.evaluate(() => !!document.querySelector('.y-mid'))).toBe(false);
  await waitMs(500);
  await browser.locator('.ct-auto[data-auto]').click();
  await browser.evaluate(async () => { // 0以上に戻ると、触らずに年の進行へ戻る
    const lim = performance.now() + 8000;
    while (globalThis.Dopa.ui.app.screen === 'cut' && performance.now() < lim) await new Promise((r) => setTimeout(r, 10));
  });
  expectNews(await readYear(browser), s);
  await expectFits(browser);
});

// 出た直後の二度押しでは閉じず、守りが明けて押せばすぐ閉じる（それだけで日は進まない）
sized('binds broken news tap', async (t) => {
  const { browser } = t;
  const s = await toBroken(t, false);
  await confirmSpun(browser, s);
  await tapTimes(browser, PRIMARY, 1);
  const st = (await read(browser)).state;
  const { taps, ms } = await tapTimes(browser, '.y-mid', 2);
  const at = await browser.evaluate(() => (globalThis.Dopa.ui.yearRun.state().mid || {}).shownAt ?? null);
  expect(typeof at).toBe('number'); // 閉じていない
  expect(taps.map((x) => x.mid)).toEqual([true, true]);
  for (const x of taps) expect(x.at - at).toBeLessThan(ms); // どちらも守りのうちに届いた
  expectNews(await readYear(browser), s);
  await waitGuard(browser, 'mid');
  await browser.locator('.y-mid').click();
  const r = await browser.evaluate(() => ({ box: !!document.querySelector('.y-mid'), state: JSON.stringify(globalThis.Dopa.ui.app.state), run: [globalThis.Dopa.ui.yearRun.state().paused, globalThis.Dopa.ui.yearRun.state().ticking] }));
  expect([r.box, r.state === st, r.run]).toEqual([false, true, [false, true]]);
});

// 見本：指名の会社（1社だけになった。D-094）の箱が見えていて、押すと閉じる
sized('binds year preset', async (t) => {
  const { browser } = t;
  await openPreset(t, 'year', 'broken');
  const y = await readYear(browser);
  expect([y.seen, y.items.length, y.items.map((x) => x.label)]).toEqual([true, 1, ['撤退']]);
  await waitGuard(browser, 'mid');
  await browser.locator('.y-mid[data-mid="1"]').click();
  expect((await readYear(browser)).items).toEqual([]);
});

// ---- スポンサー営業 ----

sized('binds sponsor', async (t) => {
  const { browser } = t;
  await openPreset(t, 'sponsor', null);
  const opts = await browser.evaluate(() => {
    const v = globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state);
    return v.sponsor.options.map((o) => ({ id: o.id, picked: o.picked, add: globalThis.Dopa.ui.fmt.delta(o.add), kinds: o.binds.map((b) => b.key), texts: o.binds.filter((b) => b.key !== 'nominate').map((b) => b.text), who: o.nominee ? o.nominee.singerId : null, name: o.nominee ? v.singers.find((x) => x.id === o.nominee.singerId).name : null, sponsor: o.name }));
  });
  expect(opts.filter((o) => o.who && !o.picked).length + opts.filter((o) => o.who && o.picked).length).toBe(1); // 指名のある社は1つ（D-094）
  // どの社も（契約する前から）額・縛り・指名の歌手と枠が、送れば全部見える
  for (const o of opts) {
    const c = await browser.evaluate((id) => {
      const card = document.querySelector(`[data-sponsor="${id}"]`);
      card.scrollIntoView({ block: 'nearest' });
      const vis = (el) => { const r = el.getBoundingClientRect(); return card.contains(document.elementFromPoint(r.left + 2, r.top + r.height / 2)) && el.scrollWidth <= el.clientWidth + 1; };
      const all = (q) => [...card.querySelectorAll(q)];
      return { add: card.querySelector('.pick-cost').textContent, kinds: all('[data-bind]').map((x) => x.getAttribute('data-bind')), texts: all('.bd-text').map((x) => x.textContent), name: all('.bd-name').map((x) => x.textContent), slot: all('.bd-slot').map((x) => x.textContent), hidden: all('.pick-cost, .bd-kind, .bd-text, .bd-name, .bd-slot').filter((x) => !vis(x)).map((x) => x.textContent) };
    }, o.id);
    expect([c.add, c.kinds, c.texts, c.name, c.hidden]).toEqual([o.add, o.kinds, o.texts, o.who ? [o.name] : [], []]);
    expect(c.slot.length).toBe(o.who ? 1 : 0);
  }
  await expectFits(browser);
  const pickedOf = () => browser.evaluate(() => [...document.querySelectorAll('[data-sponsor][aria-pressed="true"]')].map((x) => x.getAttribute('data-sponsor')));
  const first = await pickedOf();
  // 「i」でその歌手のシートが開く（契約は変わらない）
  for (const o of opts.filter((x) => x.who)) {
    await browser.locator(`.sg-info[data-info="${o.who}"]`).click();
    const sheet = await browser.evaluate(() => ({ id: globalThis.Dopa.ui.singerInfo.openId(), text: document.querySelector('.sg-sheet-wrap').textContent }));
    expect(sheet.id).toBe(o.who);
    expect(sheet.text).toContain(o.name);
    expect(sheet.text).toContain(`${o.sponsor}：${o.picked ? '' : '契約すると、'}`);
    await browser.locator('.sg-sheet-wrap [data-close]').click();
    await waitGuard(browser, 'closed');
    expect(await pickedOf()).toEqual(first);
  }
  // 契約も、外すのも1タップ。そのまま1タップで先へ
  const target = opts.find((o) => o.picked && o.who) || opts.find((o) => o.who);
  await browser.locator(`[data-sponsor="${target.id}"]`).click({ position: { x: 20, y: 14 } });
  expect((await pickedOf()).includes(target.id)).toBe(!target.picked);
  await browser.locator(`[data-sponsor="${target.id}"]`).click({ position: { x: 20, y: 14 } });
  expect(await pickedOf()).toEqual(first);
  expect(await browser.evaluate(() => document.querySelectorAll('[data-confirm]').length)).toBe(0);
  await browser.locator(PRIMARY).click();
  expect((await read(browser)).phase).not.toBe('sponsor');
});

// ---- 禁止の演出 ----

// 場面は遊ぶ起動で探す：指名のある社と契約し、禁止の演出のほかに、買える演出もある年（見本 stage:banned は、ほかの演出が買えない年になることがある）
sized('binds stage banned', async (t) => {
  const { app, browser, label } = t;
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  const at = await browser.evaluate(([from, tries]) => {
    const ui = globalThis.Dopa.ui;
    document.querySelector('#app[data-screen="title"] [data-primary]').click();
    const sign = ui.signWith((o) => !!o.nominee);
    const pick = (s, acts) => sign(s, acts) || (s.phase === 'booking' ? acts.find((a) => a.type === 'proceed') : null);
    for (let n = 0; n < tries; n++) {
      if (n > 0) ui.startGame(from + n);
      if (!ui.drive((v, s) => s.year > 1 || s.phase === 'stage', pick) || ui.app.state.year > 1) continue;
      const o = globalThis.Dopa.engine.view(ui.app.state).stage.options;
      if (!o.some((x) => x.banned) || !o.some((x) => !x.banned && (x.canPick || x.picked))) continue;
      ui.app.events = [];
      ui.route();
      return { seed: ui.app.seed };
    }
    return { error: `場面になるシードがない（seed ${from} から ${tries} 個）` };
  }, [SEED, TRIES]);
  expect(at.error).toBeUndefined();
  logSeed(label, SEED, at.seed);
  await recordTaps(browser);
  const s = await read(browser);
  const b = await browser.evaluate(() => {
    const v = globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state);
    const o = v.stage.options.find((x) => x.banned);
    const card = document.querySelector(`[data-stage="${o.id}"]`);
    card.scrollIntoView({ block: 'nearest' });
    const why = card.querySelector('[data-ban]');
    const r = card.getBoundingClientRect();
    const w = why.getBoundingClientRect();
    return { id: o.id, reason: o.banReason, text: why.textContent, seen: why.contains(document.elementFromPoint(w.left + 4, w.top + 6)) && w.right <= r.right && w.bottom <= r.bottom, x: r.left + r.width / 2, y: r.top + r.height / 2, free: (v.stage.options.find((x) => !x.banned && (x.canPick || x.picked)) || {}).id };
  });
  expect([b.seen, b.text]).toEqual([true, b.reason]);
  expect(b.text).toContain('約束で使えない');
  await browser.mouse.move(b.x, b.y);
  await browser.mouse.down();
  await browser.mouse.up();
  const a = await read(browser);
  expect([a.state === s.state, a.screen]).toEqual([true, 'stage']);
  const pressed = (id) => browser.evaluate((x) => document.querySelector(`[data-stage="${x}"]`).getAttribute('aria-pressed'), id);
  expect(await pressed(b.id)).toBe('false');
  // ほかの演出は、いつもどおり1タップで替わる
  const was = await pressed(b.free);
  await browser.locator(`[data-stage="${b.free}"]`).click();
  expect(await pressed(b.free)).toBe(was === 'true' ? 'false' : 'true');
});
