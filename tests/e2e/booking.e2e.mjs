// 【動き】出演交渉（画面 booking。T-718。企画書16.8・16.3、docs/backlog.md「T-718 の完了条件」の3〜10・15、D-086・D-087。持ち主：e2e）
// - 札を押すと選ぶ／外す。満杯の行で別の人を押すと入れ替わる（はじめの2組は、3人目を押すと2人のまま入れ替わる）。列の見出しでまとめて選ぶ。
//   そのたびに、主ボタンの合計と見出しの残りの字が、選んでいる歌手の額（エンジンの値）のとおりに変わる。どの行も札は3枚まで
// - 「くわしく」で、最後に押した歌手のシートが開く
// - 「声をかけて回す」→ 曲順の前から1組ずつ、リールが左から1本ずつ止まる → まだの組の結果・当たりの数・合計は、止まるまでどこにも出ない →
//   全部止まったら結果を見せ、触らなければ自分で年の進行へ。見せた残りのとおりに予算が減り、当たりがエンジンに残る
// - 回っているあいだに押すと、残りの結果が全部すぐ出る（年の進行へは進まない）。早送りは1/3、動きを減らす設定ではゆれ・点滅・目の入れ替わりがない
// - 二度押しの守り（H-065 (1)(5)）：「声をかけて回す」の2回目では飛ばさない。結果が出た直後の二度押しでは進まない。
//   「先へ進む」の2回目が、年の進行の「止める」「早送り」に当たっても受けない
// - 予算を超えるときだけ、主ボタンの中に「すぐケチ進行になる」と出て、決めると本当にケチ進行になる（見本 booking:tight）
// スポンサーの縛りを破る決め方の2回押しは binds.e2e.mjs が見る。
//
// 押すのは全部 locator.click() か browser.mouse（ブラウザに届く本物の入力）。額は画面の字から読む。億円の小数1けたなので、0.1億円の整数で比べる
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, SHORT_VIEWPORT, guard, logSeed, pathOf, waitReady } from './support.mjs';

const SEED = 11; // 1年目の出演交渉を探し始めるシード。額や歌手は決め打ちにせず、画面とエンジンから読む
const TRIES = 500; // 探すシードの数
const ROOM = 1; // おすすめのまま決めたあとに残っていてほしい額（億円）。予算に余裕のある会議で確かめる（足りない会議は見本 booking:tight）
const DOUBLE_GAP = 100; // 指の二度押しの間（ミリ秒）
const LATE = 700; // 待ちが予定より遅れてよいミリ秒（notice.e2e.mjs と同じ幅）
const EARLY = 5; // 予定より早くてよいミリ秒（タイマーの丸め）
const CARDS = 3; // 1行の札の数の上限（ユーザーの決定 D-086。config を読まずに決め打ちにする）
const ROWS = ['openers', 'midpoint', 'feature', 'tori', 'ootori'];
const PRIMARY = '#app[data-screen="booking"] [data-primary]';
const card = (id) => `.booking [data-singer="${id}"]`;
const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));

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

// 画面の字と形（選ぶ場面・スロットの場面）と、エンジンの値
const read = (browser) => browser.evaluate(() => {
  const D = globalThis.Dopa;
  const ui = D.ui;
  const text = (sel, el = document) => (el && el.querySelector(sel) ? el.querySelector(sel).textContent : null);
  // 目に見えている（画面の中にあり、ほかのものに隠れていない）
  const seen = (el) => {
    if (!el || !el.getClientRects().length) return false;
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight + 0.5 && r.left >= 0 && r.right <= innerWidth + 0.5 && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  };
  const v = D.engine.view(ui.app.state);
  const b = v.booking;
  const engine = b ? b.rows.map((r) => ({ key: r.key, take: r.take, cards: r.cards.map((c) => ({ id: c.singerId, tier: c.tier, picked: c.picked, cost: Math.round((c.deposit + c.rest) * 10), nominee: !!c.nominatedBy })) })) : null;
  const main = document.querySelector('#app [data-primary]');
  return {
    screen: document.getElementById('app').getAttribute('data-screen'),
    phase: ui.app.state.phase,
    stage: document.getElementById('app').getAttribute('data-stage'),
    state: JSON.stringify(ui.app.state),
    engine,
    rows: [...document.querySelectorAll('.booking [data-row]')].map((r) => ({
      key: r.getAttribute('data-row'),
      right: text('.cr-right', r),
      seen: seen(r),
      cards: [...r.querySelectorAll('[data-singer]')].map((c) => ({ id: c.getAttribute('data-singer'), tier: c.getAttribute('data-tier'), picked: c.getAttribute('aria-pressed') === 'true', mark: !!c.querySelector('.sc-ok'), seen: seen(c) })),
    })),
    total: main && main.querySelector('.bk-go-sub') ? (/声がけ ([−\d.億円]+)/.exec(main.querySelector('.bk-go-sub').textContent) || [])[1] ?? null : null,
    over: main && main.querySelector('[data-over]') ? main.querySelector('[data-over]').textContent : null,
    left: text('.booking [data-left]'),
    primary: main ? main.textContent : null,
    primarySeen: seen(main),
    last: (document.querySelector('.bk-info') || { getAttribute: () => null }).getAttribute('data-last'),
    more: (document.querySelector('.bk-more') || { getAttribute: () => null }).getAttribute('data-info'),
    budget: v.budget.left,
    height: innerHeight,
  };
});

// 「1.4億円」「−2.3億円」「0.2」→ 0.1億円の整数
function tenths(text) {
  const m = /^([−-]?)(\d+(?:\.\d)?)(?:億円)?$/.exec(text || '');
  if (!m) throw new Error(`額の字が読めない：${text}`);
  return Math.round(Number(m[2]) * 10) * (m[1] ? -1 : 1);
}
const picksOf = (s, key) => s.rows.find((r) => r.key === key).cards.filter((c) => c.picked).map((c) => c.id);
const allPicks = (s) => s.rows.flatMap((r) => r.cards.filter((c) => c.picked).map((c) => c.id));

// 選ぶ場面の決まり：5行・1行に3枚まで・全部見えている・札の印がエンジンの選びと同じ・合計と残りの字が、選んでいる歌手の額のとおり
function expectPick(s) {
  expect([s.screen, s.phase, s.stage]).toEqual(['booking', 'booking', 'pick']);
  expect(s.rows.map((r) => r.key)).toEqual(ROWS);
  for (const r of s.rows) {
    expect(r.cards.length).toBeGreaterThan(0);
    expect(r.cards.length).toBeLessThanOrEqual(CARDS);
    expect([r.key, r.seen, r.cards.map((c) => c.seen)]).toEqual([r.key, true, r.cards.map(() => true)]); // 送らずに見える
    for (const c of r.cards) expect(c.mark).toBe(c.picked); // 色だけでなく ✓ でも分かる
    const e = s.engine.find((x) => x.key === r.key);
    expect(r.cards.map((c) => [c.id, c.tier, c.picked])).toEqual(e.cards.map((c) => [c.id, c.tier, c.picked]));
    const miss = e.take - r.cards.filter((c) => c.picked).length;
    expect(r.right).toBe(miss === 0 ? null : miss < e.take ? `あと${miss}組は9月に探す` : '空きは9月に探す');
  }
  const cost = s.engine.flatMap((r) => r.cards).filter((c) => c.picked).reduce((a, c) => a + c.cost, 0);
  const n = allPicks(s).length;
  expect(s.primarySeen).toBe(true);
  expect(s.primary.startsWith(n ? '声をかけて回す' : '声をかけずに進む')).toBe(true);
  if (n) expect(tenths(s.total)).toBe(cost);
  expect(tenths(s.left)).toBe(Math.round(s.budget * 10) - cost);
  expect(s.over !== null).toBe(tenths(s.left) < 0);
}

// 遊ぶ起動（?seed=…。本物のタイマーで動く）を「はじめる」から始め、1年目の出演交渉まで決まった進め方で進めて、開いた画面を読む。
// 前提（want）を満たさなければ、次のシードで始め直して探す。前提はエンジンで先を見るだけ（state は変えない）
// - room：おすすめのままで予算に ROOM 億円以上の余裕が残り、どの行も3枚。指名の歌手はいない（外すと会社が降りる年は binds.e2e.mjs）
// - spin：その上に、おすすめのまま回すと、当たりと外れがあり、当たりのあとに外れ・まだの当たりがある（途中で合計を漏らしていれば分かる）
// - early：年の進行のまま、次の1歩で出演交渉が開くところ（早送りを押してから開くのを待つ）。中身は spin と同じ
async function toBooking({ app, browser, label }, want = 'room') {
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  const at = await browser.evaluate(([w, from, tries, room]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click();
    const roomy = (s) => { const b = E.view(s).booking; return b.leftAfter >= room && b.rows.every((r) => r.cards.length === 3 && r.cards.every((c) => !c.nominatedBy)); };
    const lively = (s) => {
      const spins = E.view(E.apply(s, { type: 'proceed' }).state).booking.spins;
      const hits = spins.map((x) => x.hit);
      return hits.filter(Boolean).length >= 2 && hits.slice(hits.indexOf(true)).includes(false) && spins.some((x) => x.reels[0] === x.reels[1] && !x.hit);
    };
    let found = false;
    for (let n = 0; n < tries && !found; n++) {
      if (n > 0) ui.startGame(from + n); // 「はじめる」と同じ始め方で、次のシードへ
      const next = (s) => (s.phase === 'year' ? E.apply(s, E.actions(s)[0]).state : s);
      found = ui.drive((v, s) => s.year > 1 || (w === 'early' ? next(s) : s).phase === 'booking') && ui.app.state.year === 1;
      const s = found && (w === 'early' ? next(ui.app.state) : ui.app.state);
      found = found && roomy(s) && (w === 'room' || lively(s));
    }
    if (!found) return { error: `${w} の出演交渉になるシードがない（seed ${from} から ${tries} 個）` };
    ui.app.events = [];
    ui.route();
    return { still: !!ui.still, year: ui.app.state.year, seed: ui.app.seed };
  }, [want, SEED, TRIES, ROOM]);
  expect(at.error).toBeUndefined();
  logSeed(label, SEED, at.seed);
  expect([at.still, at.year]).toEqual([false, 1]);
  if (want === 'early') return null;
  const s = await read(browser);
  expectPick(s);
  expect(allPicks(s).length).toBe(6); // おすすめの6組が選ばれている
  return s;
}

// ---- 札を選ぶ ----

sized('booking pick', async (t) => {
  const { browser } = t;
  const s = await toBooking(t);
  // 1人の枠：外す → もう一度押すと戻る
  const id = picksOf(s, 'midpoint')[0];
  await browser.locator(card(id)).click();
  const off = await read(browser);
  expectPick(off);
  expect([picksOf(off, 'midpoint'), allPicks(off).length]).toEqual([[], 5]);
  expect(tenths(off.left)).toBeGreaterThan(tenths(s.left));
  await browser.locator(card(id)).click();
  const on = await read(browser);
  expect(on.state === s.state).toBe(true);
  expect([on.total, on.left, on.primary]).toEqual([s.total, s.left, s.primary]);
  // 満杯の行で別の人を押すと入れ替わる（1タップ。確かめは出ない）。ほかの行は変わらない
  for (const key of ['midpoint', 'feature', 'tori', 'ootori']) {
    const before = await read(browser);
    const other = before.rows.find((r) => r.key === key).cards.find((c) => !c.picked).id;
    await browser.locator(card(other)).click();
    const q = await read(browser);
    expectPick(q);
    expect(picksOf(q, key)).toEqual([other]);
    for (const k of ROWS) if (k !== key) expect(picksOf(q, k)).toEqual(picksOf(before, k));
    expect(q.rows.map((r) => r.cards.map((c) => c.id))).toEqual(s.rows.map((r) => r.cards.map((c) => c.id))); // 札は並びも人も変わらない
    expect(q.more).toBe(other); // 「くわしく」の相手は、最後に押した歌手
    if (q.height >= 640) expect(q.last).toBe(other);
  }
});

// はじめの2組：3人目を押すと、2人のまま入れ替わる（押した人が入り、前の2人の片方が残る）
sized('booking pick openers', async (t) => {
  const { browser } = t;
  const s = await toBooking(t);
  const cards = s.rows[0].cards;
  expect([cards.length, picksOf(s, 'openers').length]).toEqual([3, 2]);
  let before = s;
  for (let i = 0; i < 3; i++) {
    const was = picksOf(before, 'openers');
    const third = cards.find((c) => !was.includes(c.id)).id;
    await browser.locator(card(third)).click();
    const q = await read(browser);
    expectPick(q);
    const now = picksOf(q, 'openers');
    expect(now.length).toBe(2);
    expect(now).toContain(third);
    expect(was.filter((x) => now.includes(x)).length).toBe(1);
    before = q;
  }
  // 1人外すと「あと1組は9月に探す」（expectPick が見る）、空きに入れるときは入れ替わらない
  const [a, b] = picksOf(before, 'openers');
  await browser.locator(card(a)).click();
  const one = await read(browser);
  expectPick(one);
  expect(picksOf(one, 'openers')).toEqual([b]);
  const third = cards.find((c) => c.id !== a && c.id !== b).id;
  await browser.locator(card(third)).click();
  const two = await read(browser);
  expectPick(two);
  expect(picksOf(two, 'openers').sort()).toEqual([b, third].sort());
});

// 列の見出し：どの行も、その列の札が選ばれる（指名の歌手がいる行だけは、そのまま）。押したあとも1枚ずつ替えられる
sized('booking pick tier', async (t) => {
  const { app, browser } = t;
  await toBooking(t);
  const nominee = async () => {
    await app.open(pathOf({ screen: 'booking', preset: 'nominee' }, { selftest: false }));
    await waitReady(browser);
  };
  for (const open of [null, nominee]) {
    if (open) await open();
    for (const tier of ['longshot', 'rival', 'favorite']) {
      await browser.locator(`[data-tier-all="${tier}"]`).click();
      const q = await read(browser);
      expectPick(q);
      expect(allPicks(q).length).toBe(6);
      let kept = 0;
      for (const r of q.engine) {
        const mine = r.cards.find((c) => c.tier === tier);
        const nominees = r.cards.filter((c) => c.nominee);
        for (const n of nominees) expect(n.picked).toBe(true); // 指名の歌手は外れない
        kept += nominees.length;
        if (nominees.length < r.take && mine) expect([r.key, mine.picked]).toEqual([r.key, true]);
      }
      expect(kept).toBe(open ? 2 : 0);
    }
  }
  // まとめて選んだあとに、1枚だけ替える
  const s = await read(browser);
  const row = s.engine.find((r) => r.take === 1 && r.cards.length > 1 && !r.cards.some((c) => c.nominee));
  const other = row.cards.find((c) => !c.picked).id;
  await browser.locator(card(other)).click();
  const q = await read(browser);
  expectPick(q);
  expect(allPicks(q).filter((x) => !allPicks(s).includes(x))).toEqual([other]);
});

// くわしく：最後に押した歌手のシート。読むだけで、何も変わらない
sized('booking info', async (t) => {
  const { browser } = t;
  const s = await toBooking(t);
  const id = s.rows[2].cards.find((c) => !c.picked).id;
  await browser.locator(card(id)).click();
  const p = await read(browser);
  await browser.locator('.bk-more').click();
  const sheet = await browser.evaluate((x) => {
    const D = globalThis.Dopa;
    const v = D.engine.view(D.ui.app.state);
    const c = v.booking.rows.flatMap((r) => r.cards).find((y) => y.singerId === x);
    const box = document.querySelector('.sg-sheet-wrap .sg-sheet');
    return { open: D.ui.singerInfo.openId(), name: v.singers.find((y) => y.id === x).name, text: box ? box.textContent : '', cost: `いま ${D.ui.fmt.money(c.deposit)}＋発表 ${D.ui.fmt.money(c.rest)}` };
  }, id);
  expect(sheet.open).toBe(id);
  expect(sheet.text).toContain(sheet.name);
  expect(sheet.text).toContain(sheet.cost); // 声がけ料と残り
  await browser.locator('.sg-sheet-wrap [data-close]').click();
  const q = await read(browser);
  expectPick(q);
  expect(q.state === p.state).toBe(true);
});

// ---- 回す ----

// 回っているあいだの様子を、描くたび（requestAnimationFrame）に記録する。同じ様子は1つにまとめる
const record = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  window.__spin = [];
  const root = () => document.querySelector('.screen.booking');
  const text = (sel) => (document.querySelector(sel) || {}).textContent ?? null;
  const shot = () => {
    const r = root();
    if (!r) return { screen: ui.app.screen };
    const run = ui.bookingRun.state();
    return {
      screen: ui.app.screen,
      stage: document.getElementById('app').getAttribute('data-stage'),
      spin: r.getAttribute('data-spin'),
      i: run && run.i,
      plays: [...r.querySelectorAll('[data-play]')].map((p) => ({
        no: Number(p.getAttribute('data-play-no')), id: p.getAttribute('data-play'), state: p.getAttribute('data-state'),
        result: (p.querySelector('.bk-res') || { getAttribute: () => null }).getAttribute('data-result'), res: (p.querySelector('.bk-res') || {}).textContent ?? null,
        reels: [...p.querySelectorAll('.bk-reel')].map((x) => (x.getAttribute('data-reel') === 'stopped' ? x.textContent : '…')),
        moving: p.querySelectorAll('.bk-reel.moving').length,
      })).sort((a, b) => a.no - b.no),
      banner: text('.bk-banner'),
      sum: text('.bk-sum strong'),
      primary: text('[data-primary]'),
      left: text('[data-left]'),
      running: document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.bk-rows')).length,
    };
  };
  let last = '';
  const look = () => {
    const s = shot();
    const key = JSON.stringify(s);
    if (key !== last) window.__spin.push({ at: performance.now(), ...s });
    last = key;
    if (s.screen === 'booking') requestAnimationFrame(look);
  };
  look();
});
// 全部止まった形が DOM に出てから、次の描画でまだ記録されていないことがある（機械が混んでいるとき）。記録が追いつくのを待ってから読む
const readRecord = (browser) => browser.evaluate(async () => {
  const end = performance.now() + 2000;
  while (!window.__spin.some((x) => x.spin === 'done') && performance.now() < end) await new Promise((r) => requestAnimationFrame(r));
  return window.__spin;
});

// エンジンが決めた結果（画面の字にしたもの）と、秒数の設定
const spinsOf = (browser) => browser.evaluate(() => {
  const D = globalThis.Dopa;
  const ui = D.ui;
  const v = D.engine.view(ui.app.state);
  const plus = (x) => `+${Math.round(x * 10) / 10}`;
  const t = D.config.timing;
  return {
    spins: v.booking.spins.map((x) => ({ id: x.singerId, name: v.singers.find((s) => s.id === x.singerId).name, tier: x.tier, hit: x.hit, value: x.value, plus: plus(x.value), reels: x.reels.map((k) => ui.bookingRun.glyph(k)), close: x.reels[0] === x.reels[1] })),
    total: plus(v.booking.spins.filter((x) => x.hit).reduce((a, x) => a + x.value, 0)),
    hits: v.booking.spins.filter((x) => x.hit).length,
    sec: { spin: t.bookingSpin, reach: t.bookingReach, gap: t.reelStagger, big: t.eventFlash, hold: t.noticeHold, reduced: t.reducedMotion, fast: t.fastForward },
    left: v.booking.leftAfterBreaks,
  };
});
const plusOf = (list) => `+${Math.round(list.reduce((a, x) => a + (x.hit ? x.value : 0), 0) * 10) / 10}`;
const endOf = (x) => (x.hit ? (x.tier === 'longshot' ? 'big' : 'win') : 'miss');

// 全部の結果が出そろうまで待つ
const waitDone = (browser, ms = 30_000) => browser.evaluate(async (lim) => {
  const end = performance.now() + lim;
  while (!document.querySelector('.screen.booking[data-spin="done"][data-notice="hold"]') && performance.now() < end) await new Promise((r) => setTimeout(r, 10));
  return !!document.querySelector('.screen.booking[data-spin="done"][data-notice="hold"]');
}, ms);

// 結果が全部出た画面：どの組もエンジンの結果のとおりの目と字・当たりの組数と合計・主ボタン
const readDone = (browser) => browser.evaluate(() => ({
  plays: [...document.querySelectorAll('.booking [data-play]')].map((p) => ({ no: Number(p.getAttribute('data-play-no')), id: p.getAttribute('data-play'), state: p.getAttribute('data-state'), result: p.querySelector('.bk-res').getAttribute('data-result'), res: p.querySelector('.bk-res').textContent, reels: [...p.querySelectorAll('.bk-reel')].map((x) => x.textContent) })).sort((a, b) => a.no - b.no),
  rows: [...document.querySelectorAll('.booking [data-row]')].map((r) => { const q = r.getBoundingClientRect(); return q.top >= 0 && q.bottom <= innerHeight && r.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)); }),
  banner: document.querySelector('.bk-banner-text').textContent,
  hint: (document.querySelector('[data-notice-hint] .nt-text') || {}).textContent ?? null,
  sum: document.querySelector('.bk-sum strong').textContent,
  primary: document.querySelector('[data-primary]').textContent,
}));
function expectDone(d, e) {
  expect(d.plays).toEqual(e.spins.map((x, k) => ({ no: k, id: x.id, state: endOf(x), result: x.hit ? 'hit' : 'miss', res: x.hit ? `${x.tier === 'longshot' ? '大当たり' : '当たり'}${x.plus}` : '出演は決定', reels: x.reels })));
  expect(d.rows).toEqual([true, true, true, true, true]); // 5行とも、送らずに読める
  expect(d.banner).toBe(e.hits ? `${e.hits}組が当たり！　上乗せ ${e.total}` : `${e.spins.length}組とも、出演が決まった`);
  expect([d.sum, d.primary, d.hint]).toEqual([e.total, '先へ進む', 'まもなく先へ進む・タップですぐ']);
}

// 年の進行に戻った：見せた残りのとおりに減り、当たりの上乗せがエンジンの声がけの行に残っている
async function expectClosed(browser, s, e) {
  const y = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    const ys = ui.yearRun.state();
    return {
      screen: ui.app.screen, phase: ui.app.state.phase, left: document.querySelector('.y-left').textContent, delta: (document.querySelector('.y-budget .delta') || {}).textContent ?? null, budget: globalThis.Dopa.engine.view(ui.app.state).budget.left,
      booked: ui.app.state.bookings.map((x) => [x.singerId, x.hit, x.boost]), day: ui.app.state.day, pause: document.querySelector('.y-pause').textContent, run: { paused: ys.paused, fast: ys.fast, ticking: ys.ticking },
    };
  });
  expect([y.screen, y.phase]).toEqual(['year', 'year']);
  expect(y.left).toBe(s.left); // 決める前に見せた「残り」
  expect(Math.round(y.budget * 10)).toBe(Math.round(s.budget * 10) - tenths(s.total)); // 減ったのは、主ボタンに出ていた合計
  expect(tenths(y.delta.replace(/^[^\d]*/, ''))).toBe(tenths(s.total)); // 減った額が残りの横に出る
  const by = (a, b) => (a[0] < b[0] ? -1 : 1);
  expect(y.booked.sort(by)).toEqual(e.spins.map((x) => [x.id, x.hit, x.hit ? x.value : 0]).sort(by)); // 選んだ歌手だけ、見せた当たりのまま
  expect(allPicks(s).sort()).toEqual(e.spins.map((x) => x.id).sort());
  return y;
}
// 触らずにいると、年の進行がひとりでに進む（日が動く）
async function expectGoesOn(browser, day) {
  const r = await browser.evaluate(async (d) => {
    const ui = globalThis.Dopa.ui;
    const end = performance.now() + 5000;
    while (ui.app.state.day === d && performance.now() < end) await new Promise((r) => setTimeout(r, 10));
    return { moved: ui.app.state.day > d, paused: ui.yearRun.state().paused };
  }, day);
  expect(r).toEqual({ moved: true, paused: false });
}

// 記録した様子を頭から見る：順に1組ずつ・リールは左から1本ずつ・まだの組の結果はどこにも出ない・合計は止まった組の分だけ
function expectOrder(log, e, { moving, budgetText }) {
  const n = e.spins.length;
  const run = log.filter((x) => x.screen === 'booking' && x.stage === 'spun' && x.spin === 'run');
  expect(run.length).toBeGreaterThan(n * 3);
  const order = [];
  let prev = null;
  for (const f of run) {
    const settled = f.plays.filter((p) => ['win', 'big', 'miss'].includes(p.state)).map((p) => p.no);
    expect(settled).toEqual([...Array(settled.length).keys()]); // 前から順に決まる
    if (order[order.length - 1] !== settled.length) order.push(settled.length);
    expect(f.plays.filter((p) => p.state === 'spin' || p.state === 'reach').length).toBeLessThanOrEqual(1); // 回るのは1組ずつ
    for (const p of f.plays) {
      const x = e.spins[p.no];
      expect(p.id).toBe(x.id);
      if (p.no < settled.length) {
        expect([p.state, p.result, p.reels]).toEqual([endOf(x), x.hit ? 'hit' : 'miss', x.reels]);
        continue;
      }
      // まだの組：結果の字はどの組も「当たれば +○」のまま（当たりか外れか、見分けが付かない）
      expect([p.result, p.res]).toEqual(['', `当たれば${x.plus}`]);
      if (p.no > settled.length) expect([p.state, p.reels]).toEqual(['wait', ['…', '…', '…']]); // 先の組の目は出ていない
      const stopped = p.reels.map((r) => r !== '…');
      expect(['000', '100', '110', '111']).toContain(stopped.map(Number).join('')); // 左から1本ずつ
      p.reels.forEach((r, j) => { if (r !== '…') expect(r).toBe(x.reels[j]); }); // 止まった目は、エンジンの目
      if (p.state === 'reach') expect(x.close).toBe(true); // リーチは、はじめの2つがそろった組だけ
    }
    // 合計・見出し・主ボタンが先の結果を言わない。予算の字も、まだ動かない（見せた残りのまま）
    expect(f.sum).toBe(plusOf(e.spins.slice(0, settled.length)));
    expect(f.banner).toMatch(/^返事を待っています　\d\/\d組押すと、残りの結果がすぐ出る$/);
    expect([f.primary, f.left]).toEqual(['結果を全部見る', budgetText]);
    if (!moving) expect([f.plays.reduce((a, p) => a + p.moving, 0), f.running]).toEqual([0, 0]); // 動きを減らす設定：目の入れ替わりも、ゆれ・点滅もない
    prev = f;
  }
  expect(prev === null).toBe(false);
  // 0組 → 1組 → … と1つずつ増える（最後の組は、止まると同時に全部の結果になる）
  expect(order.slice(0, n)).toEqual([...Array(n).keys()]);
  // 途中の形も見えていた：1本だけ・2本だけ止まった形、リーチ
  const shapes = new Set(run.flatMap((f) => f.plays.map((p) => `${p.no}:${p.reels.filter((r) => r !== '…').length}`)));
  for (let k = 0; k < n; k++) for (const c of [1, 2]) expect([...shapes]).toContain(`${k}:${c}`);
  const reach = new Set(run.flatMap((f) => f.plays.filter((p) => p.state === 'reach').map((p) => p.no)));
  expect([...reach].sort()).toEqual(e.spins.map((x, k) => (x.close ? k : null)).filter((k) => k !== null));
  if (moving) expect(run.some((f) => f.plays.some((p) => p.moving > 0))).toBe(true);
}
// 1組目が回り始めてから全部止まるまでの、予定のミリ秒（組ごとの長さ＋リーチ＋組の間）
function spinTime(e, k = 1) {
  const s = e.sec;
  return e.spins.reduce((a, x, i) => a + s.spin + (x.close ? s.reach : 0) + (i === e.spins.length - 1 ? 0 : endOf(x) === 'big' ? s.big : s.gap), 0) * 1000 * k;
}
const lengthOf = (log) => log.find((x) => x.spin === 'done').at - log.find((x) => x.spin === 'run').at;

// 触らない：順に止まる → 全部の結果 → 自分で年の進行へ → 年の進行が続く
sized('booking spin', async (t) => {
  const { browser } = t;
  const s = await toBooking(t, 'spin');
  await browser.emulateMedia({ reducedMotion: 'no-preference' }); // ふつうの設定（リールの目が回る）
  await record(browser);
  await browser.locator(PRIMARY).click(); // 1回押すだけ（縛りを破らなければ、確かめの2回目はない）
  const e = await spinsOf(browser);
  expect(await waitDone(browser)).toBe(true);
  expectDone(await readDone(browser), e);
  const r = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const end = performance.now() + 6000;
    while (ui.app.screen === 'booking' && performance.now() < end) await new Promise((q) => setTimeout(q, 10));
    const n = ui.notice.log[0];
    return { name: n.name, skipped: n.skipped, ms: n.ms, len: n.endedAt - n.startedAt };
  });
  expect([r.name, r.skipped, r.ms]).toEqual(['notice:booking', false, e.sec.hold * 1000]); // 触らずに、読めるだけ待って進んだ
  expect(r.len).toBeGreaterThanOrEqual(r.ms - EARLY);
  expect(r.len).toBeLessThanOrEqual(r.ms + LATE);
  const y = await expectClosed(browser, s, e);
  await expectGoesOn(browser, y.day);
  const log = await readRecord(browser);
  expectOrder(log, e, { moving: true, budgetText: s.left });
  const want = spinTime(e);
  expect(lengthOf(log)).toBeGreaterThanOrEqual(want - 50);
  expect(lengthOf(log)).toBeLessThanOrEqual(want + 2000); // 組ごとのタイマーの遅れ（6組×3本）を足した幅
  await browser.emulateMedia({ reducedMotion: 'reduce' });
});

// 結果が全部出た形で、どの組の目（リール）も結果の字も、札の枠の下で切れていない（当たり・大当たり・外れがそろう見本で見る）
sized('booking results not clipped', async ({ app, browser }) => {
  for (const preset of ['spinning', 'spun']) {
    await app.open(pathOf({ screen: 'booking', preset }, { selftest: false }));
    await waitReady(browser);
    const r = await browser.evaluate(() => [...document.querySelectorAll('.booking [data-play]')].map((p) => {
      const inner = p.getBoundingClientRect().bottom - parseFloat(getComputedStyle(p).borderBottomWidth);
      const over = Math.max(...[...p.querySelectorAll('.bk-reel, .bk-res')].map((x) => x.getBoundingClientRect().bottom)) - inner;
      return { state: p.getAttribute('data-state'), over };
    }));
    expect(r.length).toBeGreaterThan(2);
    expect.soft(r.filter((x) => x.over >= 1).map((x) => `${preset}（${x.state}）：枠の下に ${x.over.toFixed(1)}px はみ出して切れている`)).toEqual([]);
  }
});

// 動きを減らす設定（端末の設定）：結果が順にすぐ出る。目の入れ替わり・ゆれ・点滅はない
sized('booking spin reduced motion', async (t) => {
  const { browser } = t;
  const s = await toBooking(t, 'spin');
  await record(browser);
  await browser.locator(PRIMARY).click();
  const e = await spinsOf(browser);
  expect(await waitDone(browser)).toBe(true);
  expectDone(await readDone(browser), e);
  const log = await readRecord(browser);
  expectOrder(log, e, { moving: false, budgetText: s.left });
  const want = spinTime(e, e.sec.reduced);
  expect(lengthOf(log)).toBeGreaterThanOrEqual(want - 50);
  expect(lengthOf(log)).toBeLessThanOrEqual(want + 2000);
});

// 早送り（年の進行のボタンで入れて、出演交渉がひとりでに開くのを待つ）：1/3 の長さで、順番と見せ方は同じ
test('booking spin fast forward', async ({ app, browser }) => {
  const net = await guard(browser);
  await toBooking({ app, browser, label: 'booking spin fast forward' }, 'early');
  await browser.emulateMedia({ reducedMotion: 'no-preference' });
  await waitGuard(browser);
  await browser.locator('.y-fast').click();
  const opened = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const end = performance.now() + 8000;
    while (ui.app.screen !== 'booking' && performance.now() < end) await new Promise((q) => setTimeout(q, 10));
    return [ui.app.screen, ui.pace.fast()];
  });
  expect(opened).toEqual(['booking', true]);
  const s = await read(browser);
  expectPick(s);
  await record(browser);
  await browser.locator(PRIMARY).click();
  const e = await spinsOf(browser);
  expect(await waitDone(browser)).toBe(true);
  expectDone(await readDone(browser), e);
  const log = await readRecord(browser);
  expectOrder(log, e, { moving: true, budgetText: s.left });
  const want = spinTime(e, 1 / e.sec.fast);
  expect(lengthOf(log)).toBeGreaterThanOrEqual(want - 50);
  expect(lengthOf(log)).toBeLessThan(spinTime(e) / 2); // ふつうの半分より短い（遅れを入れても）
  expect([...await browser.evaluate(() => window.__dopaProblems), ...net]).toEqual([]);
});

// ---- 途中で押す・二度押し ----

// 届いたタップを、画面が受けるかどうかを決める前（capture）に記録する。since は、押す前の画面で守りを数え始めた時刻から
async function recordTaps(browser) {
  await browser.evaluate(() => {
    window.__taps = [];
    document.addEventListener('click', (e) => {
      const ui = globalThis.Dopa.ui;
      const b = e.target.closest('button');
      const at = ui.app.screen === 'year' ? ui.yearRun.state().enteredAt : ui.notice.shownAt() ?? (ui.app.state.booking && ui.app.state.booking.stage === 'spun' ? ui.bookingRun.startedAt() : null);
      window.__taps.push({
        screen: ui.app.screen,
        since: at === null ? null : e.timeStamp - at,
        real: e.isTrusted && e.detail > 0,
        on: b ? (b.matches('.y-pause') ? '止める' : b.matches('.y-fast') ? '早送り' : b.matches('[data-primary]') ? b.firstChild.textContent : b.className) : 'ほか',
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
  await waitMs(DOUBLE_GAP);
  await browser.mouse.down();
  await browser.mouse.up();
}
const pointIn = (browser, sel, side = 0.5) => browser.evaluate(([q, k]) => {
  const r = document.querySelector(q).getBoundingClientRect();
  return { x: Math.round(r.left + r.width * k), y: Math.round(r.top + r.height / 2) };
}, [sel, side]);

// 2回目のタップが、守りのあいだに、ねらったボタンに当たっている（ここが外れたら、守りを確かめたことにならない）
function expectSecond({ taps, guard }, first, screen, on) {
  expect(taps.map((t) => t.on)).toEqual([first, on]);
  expect([taps[1].real, taps[1].screen]).toEqual([true, screen]);
  expect(taps[1].since).toBeGreaterThanOrEqual(0);
  expect(taps[1].since).toBeLessThan(guard);
}

// いまの場面（年の進行・回っている途中・結果が出たところ）の二度押しの守りが明けるまで待つ
async function waitGuard(browser) {
  const err = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const at = ui.app.screen === 'year' ? ui.yearRun.state().enteredAt : ui.notice.shownAt() ?? ui.bookingRun.startedAt();
    if (typeof at !== 'number' || !(ui.notice.tapGuardMs > 0)) return `出した時刻か守りの長さが読めない（${at}・${ui.notice.tapGuardMs}）`;
    while (performance.now() < at + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
    return null;
  });
  expect(err).toBe(null);
}

// 「声をかけて回す」の二度押し：2回目は「結果を全部見る」に当たるが、飛ばさずに回り続ける。落ち着いて押せば、残りの結果が全部すぐ出る
// （年の進行へは進まない・エンジンには何も出ない）。続きの二度押しでも飛び越えない。もう1回押せばすぐ年の進行へ
for (const [name, where] of [['booking spin skip by button', PRIMARY], ['booking spin skip by ground', '.booking .bk-banner']]) {
  sized(name, async (t) => {
    const { browser } = t;
    const s = await toBooking(t, 'spin');
    await browser.emulateMedia({ reducedMotion: 'no-preference' });
    await recordTaps(browser);
    await doubleTap(browser, await pointIn(browser, PRIMARY));
    expectSecond(await readTaps(browser), '声をかけて回す', 'booking', '結果を全部見る');
    const e = await spinsOf(browser);
    const running = await browser.evaluate(() => [globalThis.Dopa.ui.bookingRun.state(), document.querySelector('.screen.booking').getAttribute('data-spin'), JSON.stringify(globalThis.Dopa.ui.app.state)]);
    expect([running[0].running, running[0].i, running[1]]).toEqual([true, 0, 'run']); // まだ1組目
    // 1組目が止まるのを待って、途中で押す
    await browser.evaluate(async () => {
      const end = performance.now() + 5000;
      while (globalThis.Dopa.ui.bookingRun.state().i < 1 && performance.now() < end) await new Promise((q) => setTimeout(q, 10));
    });
    const p = await pointIn(browser, where);
    await doubleTap(browser, p); // 1回目で全部の結果が出て、すぐの2回目では進まない
    const mid = await browser.evaluate(() => [globalThis.Dopa.ui.app.screen, JSON.stringify(globalThis.Dopa.ui.app.state)]);
    expect([mid[0], mid[1] === running[2]]).toEqual(['booking', true]);
    expectDone(await readDone(browser), e);
    const { taps, guard: ms } = await readTaps(browser);
    expect(taps.length).toBe(4);
    expect(taps[3].since).toBeGreaterThanOrEqual(0);
    expect(taps[3].since).toBeLessThan(ms);
    await waitGuard(browser);
    await browser.mouse.down();
    await browser.mouse.up();
    await expectClosed(browser, s, e); // 守りが明けた1回で、待たずに進む
    expect(await browser.evaluate(() => globalThis.Dopa.ui.notice.log[0].skipped)).toBe(true);
    await browser.emulateMedia({ reducedMotion: 'reduce' });
  });
}

// 「先へ進む」の二度押し（H-065 (5)）：2回目が年の進行の「止める」「早送り」に当たっても、止まらず・速くならずに進む。
// 押す点は、「先へ進む」の中で、年の進行の「止める」か「早送り」が出る所（先に年の進行を開いて、ボタンの場所を測る）
for (const [name, on, sel] of [['booking decide double tap pause', '止める', '.y-pause'], ['booking decide double tap fast', '早送り', '.y-fast']]) {
  sized(name, async (t) => {
    const { app, browser } = t;
    await app.open(pathOf({ screen: 'year', preset: null }, { selftest: false }));
    await waitReady(browser);
    const rect = (q) => browser.evaluate((x) => { const r = document.querySelector(x).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }, q);
    const next = await rect(sel);
    const s = await toBooking(t, 'spin');
    await browser.locator(PRIMARY).click();
    const e = await spinsOf(browser);
    expect(await waitDone(browser)).toBe(true);
    const box = await rect('#app [data-primary]');
    const both = { l: Math.max(box.l, next.l), r: Math.min(box.r, next.r), t: Math.max(box.t, next.t), b: Math.min(box.b, next.b) };
    // 低い画面の結果の場面では、主ボタンの左に合計が並ぶので、「早送り」には重ならない（2回目が当たらない。重なるのは「止める」だけ）
    if (on === '早送り' && both.r - both.l < 6) return;
    expect([both.r - both.l >= 6, both.b - both.t >= 6]).toEqual([true, true]);
    const p = { x: Math.round((both.l + both.r) / 2), y: Math.round((both.t + both.b) / 2) };
    await waitGuard(browser);
    await recordTaps(browser);
    await doubleTap(browser, p);
    const got = await readTaps(browser);
    expect([got.taps[0].on, got.taps[1].screen, got.taps[1].real]).toEqual(['先へ進む', 'year', true]);
    expect(got.taps[1].since).toBeLessThan(got.guard);
    expect(got.taps[1].on).toBe(on);
    const y = await expectClosed(browser, s, e);
    expect([y.pause, y.run]).toEqual(['■ 止める', { paused: false, fast: false, ticking: true }]); // 止まっていない・速くなっていない
    await expectGoesOn(browser, y.day);
    // 守りが明けたら、同じ点を押すと効く（守りが残り続けていない）
    await waitGuard(browser);
    await browser.mouse.down();
    await browser.mouse.up();
    const z = await browser.evaluate(() => { const q = globalThis.Dopa.ui.yearRun.state(); return [q.paused, q.fast]; });
    expect(z).toEqual([on === '止める', on === '早送り']);
  });
}

// 札の二度押し：2回とも同じ札に当たり、もとの選びに戻る（描き直しで行の高さが少し変わっても、指の下が別の札にならない）
sized('booking card double tap', async (t) => {
  const { browser } = t;
  const s = await toBooking(t);
  await browser.evaluate(() => {
    window.__cards = [];
    document.addEventListener('click', (e) => { const c = e.target.closest('[data-singer]'); window.__cards.push([e.isTrusted && e.detail > 0, c && c.getAttribute('data-singer')]); }, true);
  });
  for (const row of s.rows) for (const c of row.cards.filter((x) => x.picked)) {
    await browser.evaluate(() => { window.__cards.length = 0; });
    await doubleTap(browser, await pointIn(browser, card(c.id)));
    expect(await browser.evaluate(() => window.__cards)).toEqual([[true, c.id], [true, c.id]]);
  }
  const q = await read(browser);
  expectPick(q);
  expect([allPicks(q), q.total, q.left]).toEqual([allPicks(s), s.total, s.left]);
});

// ---- 予算を超える・だれにも声をかけない ----

sized('booking tight', async ({ app, browser }) => {
  await app.open(pathOf({ screen: 'booking', preset: 'tight' }, { selftest: false }));
  await waitReady(browser);
  const s = await read(browser);
  expectPick(s);
  expect(tenths(s.left)).toBeLessThan(0);
  expect(s.over).toBe(`声がけ ${s.total}・すぐケチ進行になる`);
  // 後ろの行から外していくと、残りが0以上に戻ったところで注意が消える（expectPick が、注意は0を割っているあいだだけなのを見る）
  let q = s;
  let cleared = 0;
  for (const id of allPicks(s).reverse()) {
    if (tenths(q.left) >= 0) break;
    await browser.locator(card(id)).click();
    const next = await read(browser);
    expectPick(next);
    expect(tenths(next.left)).toBeGreaterThan(tenths(q.left));
    q = next;
    cleared++;
  }
  expect(cleared).toBeGreaterThan(0);
  expect(q.over).toBe(null);
});

// 注意のとおり、超えたまま決めると（2回押しにはしない。D-078 (2)）、結果を見せたあと、年の進行へ戻る前にケチ進行の画面になる
sized('booking tight decide', async ({ app, browser }) => {
  await app.open(pathOf({ screen: 'booking', preset: 'tight' }, { selftest: false }));
  await waitReady(browser);
  await browser.evaluate(() => globalThis.Dopa.ui.motion.live(true));
  const s = await read(browser);
  await browser.locator(PRIMARY).click();
  expect(await waitDone(browser)).toBe(true);
  const m = await read(browser);
  expect([m.screen, m.phase, m.stage, m.left]).toEqual(['booking', 'booking', 'spun', s.left]); // 結果を見せているあいだは、まだお金は動かない
  expect(Math.round(m.budget * 10)).toBe(Math.round(s.budget * 10));
  await waitGuard(browser);
  await browser.locator(PRIMARY).click();
  const c = await read(browser);
  expect([c.screen, c.phase]).toEqual(['cut', 'cut']);
  expect(Math.round(c.budget * 10)).toBe(tenths(s.left));
});

// 全部空けて進む：回さずに、そのまま年の進行へ。何も引かれない
sized('booking none', async (t) => {
  const { browser } = t;
  const s = await toBooking(t);
  for (const id of allPicks(s)) await browser.locator(card(id)).click();
  const q = await read(browser);
  expectPick(q);
  expect([allPicks(q), q.primary]).toEqual([[], '声をかけずに進む全部の枠を9月に探す']);
  await browser.locator(PRIMARY).click();
  const y = await read(browser);
  expect([y.screen, y.phase, y.budget]).toEqual(['year', 'year', s.budget]);
  expect(await browser.evaluate(() => globalThis.Dopa.ui.app.state.bookings.length)).toBe(0);
});

// どの年・どの状態でも、1行の札は3枚まで（ユーザーの決定。画面の札を数える）。5行と主ボタンは送らずに見える
test('booking three cards', async ({ app, browser }) => {
  const net = await guard(browser);
  await app.open(`${PAGE}?seed=1`);
  await waitReady(browser);
  const r = await browser.evaluate(([max, keys]) => {
    const ui = globalThis.Dopa.ui;
    document.querySelector('#app[data-screen="title"] [data-primary]').click();
    const out = { years: 0, bad: [], counts: {} };
    for (let seed = 1; seed <= 25; seed++) {
      if (seed > 1) ui.startGame(seed);
      for (let year = 1; year <= 4; year++) {
        if (!ui.drive((v, s) => s.year === year && s.phase === 'booking')) break;
        ui.app.events = [];
        ui.route();
        out.years++;
        const rows = [...document.querySelectorAll('.booking [data-row]')];
        if (rows.map((x) => x.getAttribute('data-row')).join() !== keys.join()) out.bad.push(`seed ${seed} ${year}年目：行が ${rows.length}`);
        for (const row of rows) {
          const n = row.querySelectorAll('button[data-singer]').length;
          const tops = new Set([...row.querySelectorAll('button[data-singer]')].map((x) => Math.round(x.getBoundingClientRect().top)));
          out.counts[n] = (out.counts[n] || 0) + 1;
          if (n < 1 || n > max || tops.size !== 1) out.bad.push(`seed ${seed} ${year}年目 ${row.getAttribute('data-row')}：札 ${n} 枚・${tops.size} 段`);
        }
        const all = [...document.querySelectorAll('.booking [data-singer]')].map((x) => x.getAttribute('data-singer'));
        if (new Set(all).size !== all.length) out.bad.push(`seed ${seed} ${year}年目：同じ歌手が2つの札にいる`);
        const p = document.querySelector('.booking [data-primary]').getBoundingClientRect();
        const bottom = Math.max(...rows.map((x) => x.getBoundingClientRect().bottom));
        if (bottom > p.top + 0.5 || p.bottom > innerHeight) out.bad.push(`seed ${seed} ${year}年目：行の下 ${bottom}・主ボタン ${p.top}〜${p.bottom}`);
      }
    }
    return out;
  }, [CARDS, ROWS]);
  expect(r.years).toBeGreaterThan(60);
  expect(r.bad).toEqual([]);
  expect([...await browser.evaluate(() => window.__dopaProblems), ...net]).toEqual([]);
});
