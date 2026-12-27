// 【動き】5月・8月・9月の出演交渉（画面 booking。T-737。企画書16.12、docs/backlog.md「T-737 の完了条件」の1〜7、D-093〜D-100。持ち主：e2e）
// - どの回も、1回の画面に視点は1つ・行は決める枠だけ・札は1行3枚まで。はじめから、おすすめの人が選ばれている
// - 札を押すと入れ替わり、下の1行の見込み・差・残りが替わる（札も行も下の1行も動かない）。選んだ札をもう一度押すと「くわしく」（すぐの二度押しでは開かない）。閉じても選びはそのまま。
//   枠を空けるのは「くわしく」の中（空けた枠は10月の打診の行になる）
// - 「声をかけて回す」1タップ → 選んだ札の上で、曲順の前から1組ずつ、リールが左から1本ずつ止まる → 全部止まったら見込みの差が出て、触らなければ自分で
//   年の進行へ。まだの組の結果も、替わったあとの見込みも、止まるまでどこにも出ない。見せた「残り」のとおりに予算が減り、当たりがエンジンに残る
// - 5月・8月・9月は1タップずつ、10月の「出演を頼む」も1タップで全員そろう
// - 回っているあいだにどこかを押すと、残りの結果が全部すぐ出る（年の進行へは進まない）。早送りは1/3、動きを減らす設定では目の入れ替わりがない
// - 二度押しの守り（H-065 (1)(5)）：「声をかけて回す」の2回目では飛ばさない。結果が出た直後の二度押しでは進まない。年の進行のボタンにも効かない
// - 企画の年（企画書16.9）：大トリ一本勝負は大トリだけが回る。全員が主役は「あと○組当たると」が3回の当たりの合計で数えられ、届いた時に大きく出る
// - 残りが0を割る・約束が果たせなくなる選びは、主ボタンの中に1行出て、1タップのまま（2回押しは会社が降りるときだけ。binds.e2e.mjs が見る）
//
// 押すのは全部 locator.click() か browser.mouse（ブラウザに届く本物の入力）。額は億円の小数1けたなので、0.1億円の整数で比べる
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, SHORT_VIEWPORT, guard, loadTargets, logSeed, pathOf, readSelftest, waitReady } from './support.mjs';

const SEED = 11; // 場面を探し始めるシード。額や歌手は決め打ちにせず、画面とエンジンから読む
const TRIES = 400; // 探すシードの数
const ROOM = 1; // おすすめのまま決めたあとに残っていてほしい額（億円）
const DOUBLE_GAP = 100; // 指の二度押しの間（ミリ秒）
const LATE = 700; // 待ちが予定より遅れてよいミリ秒（notice.e2e.mjs と同じ幅）
const EARLY = 5; // 予定より早くてよいミリ秒（タイマーの丸め）
const CARDS = 3; // 1行の札の数の上限（ユーザーの決定 D-086。config を読まずに決め打ちにする）
// 企画書16.12 の表：回 → [決める枠, 選ぶ組数]。10月は残り2組と、それまでに空けた枠
const ROUNDS = {
  booking: { rows: ['ootori', 'tori', 'midpoint'], take: 1, month: '5月', next: '8月へ進む' },
  summer: { rows: ['openers'], take: 2, month: '8月', next: '9月へ進む' },
  trend: { rows: ['feature'], take: 1, month: '9月', next: '10月へ進む' },
};
const WIDE = { width: 390, height: 727 }; // ユーザーの端末（アドレスバーのある縦390）で見える大きさ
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

// 画面の字と形と、エンジンの値
const read = (browser) => browser.evaluate(async () => {
  await Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.pk-card') && a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))); // 選んだ札の小さなはねが終わってから、場所を測る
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
  const main = document.querySelector('#app [data-primary]');
  const box = document.querySelector('.booking .pk-rows');
  const top = box ? box.scrollTop : 0;
  const app = document.getElementById('app');
  const num = (el, k) => (el && el.getAttribute(k) !== '' ? Number(el.getAttribute(k)) : null);
  const tenth = (x) => Math.round(x * 10);
  return {
    screen: app.getAttribute('data-screen'),
    phase: ui.app.state.phase,
    stage: app.getAttribute('data-stage'),
    round: app.getAttribute('data-round'),
    state: JSON.stringify(ui.app.state),
    engine: b && b.rows.map((r) => ({ key: r.key, take: r.take, cards: r.cards.map((c) => ({ id: c.singerId, picked: c.picked, star: c.reason.star, why: c.reason.text, prob: c.prob, value: c.value, cost: tenth(c.cost), needed: c.needed, pact: c.pact && tenth(c.pact.add), money: ui.fmt.money(c.cost).replace('円', '') })) })),
    want: b && { chance: D.engine.board(ui.app.state).chance, left: ui.fmt.money(b.leftAfterBreaks), leftNum: tenth(b.leftAfterBreaks), short: b.demands.filter((d) => !d.ok).length, breaks: b.breaks.length, bonus: b.bonus, title: b.eye.title },
    steps: [...document.querySelectorAll('.pk-steps [data-step]')].map((x) => [x.getAttribute('data-step'), x.getAttribute('data-state')]),
    eye: { title: text('.pk-eye .pk-title'), seen: seen(document.querySelector('.pk-eye')) },
    rows: [...document.querySelectorAll('.booking [data-row]')].map((r) => ({
      key: r.getAttribute('data-row'),
      note: text('h3 small', r),
      seen: seen(r),
      cards: [...r.querySelectorAll('[data-singer]')].map((c) => {
        const q = c.getBoundingClientRect();
        return { id: c.getAttribute('data-singer'), picked: c.getAttribute('aria-pressed') === 'true', mark: !!c.querySelector('.pk-ok'), star: c.hasAttribute('data-star'), why: text('.pk-why', c), lit: c.querySelectorAll('.pk-in.hl').length, cost: text('[data-item="cost"] .v', c), hit: text('[data-item="hit"] .v', c), pact: text('[data-item="pact"] .v', c), able: c.tagName === 'BUTTON' && !c.disabled, at: [q.left, q.top + top, q.width, q.height].map(Math.round) };
      }),
    })),
    fixed: ['.pk-steps', '.pk-eye', '.pk-st', '#app [data-primary]'].map((q) => { const e = document.querySelector(q); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join('/'); }),
    scroll: top,
    fits: !!box && box.scrollHeight <= box.clientHeight + 1,
    chance: num(document.querySelector('.booking [data-chance]'), 'data-chance'),
    delta: num(document.querySelector('.booking [data-delta]'), 'data-delta'),
    deltaText: text('.booking [data-delta]'),
    left: text('.booking [data-left]'),
    footSeen: seen(document.querySelector('.booking .pk-st')),
    label: main ? main.firstChild.textContent : null,
    sub: text('.pk-sub', main),
    warn: text('[data-warn]', main),
    confirm: !!main && main.hasAttribute('data-confirm'),
    box: !!document.querySelector('.booking .br'),
    primarySeen: seen(main),
    sheet: ui.singerInfo.openId(),
    budget: tenth(v.budget.left),
    height: innerHeight,
  };
});

const plusText = (x) => `+${Math.round(x * 10) / 10}`;
const allCards = (s) => s.engine.flatMap((r) => r.cards);
const picksOf = (s, key) => s.engine.filter((r) => !key || r.key === key).flatMap((r) => r.cards).filter((c) => c.picked).map((c) => c.id);
const spinPicks = (s) => allCards(s).filter((c) => c.picked && c.prob > 0).map((c) => c.id); // 当たりなしの札は回さない
const places = (s) => [s.fixed, s.rows.map((r) => r.cards.map((c) => [c.id, ...c.at]))];

// 選ぶ場面の決まり
function expectPick(s) {
  const R = ROUNDS[s.round];
  expect([s.screen, s.phase, s.stage]).toEqual(['booking', 'booking', 'pick']);
  expect(s.steps).toEqual(['booking', 'summer', 'trend', 'offer'].map((k, i, a) => [k, i < a.indexOf(s.round) ? 'done' : k === s.round ? 'now' : 'later']));
  expect([s.eye.title, s.eye.seen]).toEqual([s.want.title, true]);
  expect(s.rows.map((r) => r.key)).toEqual(R.rows); // この回に決める枠だけ
  s.rows.forEach((r, i) => {
    const e = s.engine[i];
    expect([e.key, e.take]).toEqual([r.key, R.take]);
    expect(r.cards.length).toBeGreaterThan(0);
    expect(r.cards.length).toBeLessThanOrEqual(CARDS);
    expect(new Set(r.cards.map((c) => c.at[1])).size).toBe(1); // 1段に並ぶ
    expect(r.cards.map((c) => [c.id, c.picked, c.mark, c.star, c.why, c.able, c.cost, c.hit])).toEqual(e.cards.map((c) => [c.id, c.picked, c.picked, c.star, (c.star ? '★' : '') + c.why, true, c.money, c.prob ? `${Math.round(c.prob * 100)}%で${plusText(c.value)}` : 'なし']));
    for (const c of r.cards) expect(c.lit).toBeLessThanOrEqual(2); // 光る項目は2つまで（D-098）
    const n = e.cards.filter((c) => c.picked).length;
    expect(n).toBeLessThanOrEqual(e.take);
    if (n < e.take) expect(r.note).toBe(n ? `あと${e.take - n}組は10月に探す` : '空き。10月に探す');
    else expect(r.note).not.toContain('10月に探す');
  });
  // 送らずに全部見える（360×640 以上。低い画面と、会社が降りる箱が出ているときは、行の箱だけを送ってよい）
  if (s.height >= 640 && !s.box) expect([s.fits, s.rows.map((r) => r.seen)]).toEqual([true, s.rows.map(() => true)]);
  // 下の1行：見込みはエンジンの整数、残りは「いまの予算 − 選んだ人の値段 − 降りる会社の協賛」
  const cost = allCards(s).filter((c) => c.picked).reduce((a, c) => a + c.cost, 0);
  const lost = s.want.breaks ? allCards(s).filter((c) => c.pact && !c.picked).reduce((a, c) => a + c.pact, 0) : 0;
  expect([s.chance, s.left, s.want.leftNum]).toEqual([s.want.chance, s.want.left, s.budget - cost - lost]);
  if (s.delta !== null) expect(s.deltaText).toBe((s.delta > 0 ? '+' : '−') + Math.abs(s.delta));
  // 主ボタン
  expect([s.footSeen, s.primarySeen, s.confirm]).toEqual([true, true, s.want.breaks > 0]);
  expect(s.label).toBe(!picksOf(s).length ? '声をかけずに進む' : spinPicks(s).length ? '声をかけて回す' : '声をかける');
  const bad = s.want.short > 0 || s.want.leftNum < 0;
  expect(s.warn !== null).toBe(bad);
  if (bad) expect([s.warn.includes('約束'), s.warn.includes('ケチ進行')]).toEqual([s.want.short > 0, s.want.leftNum < 0]);
  else expect(s.sub).toBe(s.want.bonus ? bonusSub(s.want.bonus) : null);
}
const bonusSub = (b) => (b.now >= b.need ? `${b.need}組当たった！ 番組全体 ${plusText(b.value)}` : `あと${b.need - b.now}組当たると、番組全体 ${plusText(b.value)}`);

// 遊ぶ起動（?seed=…。本物のタイマーで動く）を「はじめる」から始め、1年目の回 round までおすすめのまま進めて、開いた画面を読む。
// 前提（ok）を満たさなければ、次のシードで始め直して探す。前提はエンジンで先を見るだけ（state は変えない）
// - room：おすすめのままで予算に ROOM 億円以上の余裕が残り、どの行も3枚で枠が埋まっている。推し・足りない約束はない
// - year：room の上に、この年の10月まで一度もお金が0を割らない
// - lively：room の上に、回すと、当たり → はずれの順があり、2つそろった（リーチの）組もある
// - one：回す組がある（回の組数は問わない）
// - finale-hit／finale-miss：大トリ一本勝負で、当たる／外れる
// - got／lost：全員が主役で、この9月に「○組以上」に届く／届かない
async function toRound({ app, browser, label }, { round = 'booking', ok = 'room', theme = null, early = false } = {}) {
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  const at = await browser.evaluate(([rd, kind, themeId, isEarly, from, tries, room]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click();
    const plan = themeId ? ui.planWith(themeId) : null;
    const pick = (s, acts) => (plan && plan(s, acts)) || (s.phase === 'booking' ? acts.find((a) => a.type === 'proceed') : null);
    const next = (s) => (s.phase === 'year' ? E.apply(s, E.actions(s)[0]).state : s);
    const isRound = (v, s) => ui.atRound(rd, 1)(v, s);
    const until = (v, s) => { if (s.year > 1) return true; if (!isEarly) return isRound(v, s); const n = next(s); return n.phase === 'booking' && isRound(E.view(n), n); };
    const roomy = (b) => b.leftAfterBreaks >= room && !b.breaks.length && b.demands.every((d) => d.ok) && b.rows.every((r) => r.cards.length === 3 && r.cards.filter((c) => c.picked).length === r.take && r.cards.every((c) => !c.pact));
    const after = (s) => E.view(E.apply(s, { type: 'proceed' }).state).booking;
    const good = {
      room: (s, b) => roomy(b) && b.rows.some((r) => r.cards.some((c) => c.picked && c.prob > 0)),
      year: (s, b) => {
        if (!good.room(s, b)) return false;
        const seed = ui.app.seed;
        let low = false;
        const done = ui.drive((v, q) => { if (q.phase === 'cut' || (v.booking && v.booking.leftAfterBreaks < 0)) low = true; return low || q.year > 1 || q.phase === 'offer'; }, pick) && !low && ui.app.state.phase === 'offer';
        const fill = done && E.view(E.apply(ui.app.state, { type: 'autoOffer' }).state);
        ui.startGame(seed); // 先を見たので、始めからやり直す
        ui.drive(until, pick);
        return done && fill.offer.canProceed && fill.budget.left >= 0;
      },
      lively: (s, b) => { if (!roomy(b)) return false; const x = after(s).spins; const i = x.findIndex((y) => y.hit); return i >= 0 && x.slice(i).some((y) => !y.hit) && x.some((y) => y.reels[0] === y.reels[1]); },
      one: (s, b) => b.leftAfterBreaks >= 0 && !b.breaks.length && after(s).spins.length > 0,
      'finale-hit': (s, b) => b.leftAfterBreaks >= 0 && after(s).spins.length === 1 && after(s).spins[0].hit,
      'finale-miss': (s, b) => b.leftAfterBreaks >= 0 && after(s).spins.length === 1 && !after(s).spins[0].hit,
      got: (s, b) => b.leftAfterBreaks >= 0 && !b.breaks.length && b.bonus.now < b.bonus.need && after(s).bonus.got,
      lost: (s, b) => b.leftAfterBreaks >= 0 && !b.breaks.length && after(s).spins.length > 0 && !after(s).bonus.got,
    };
    for (let n = 0; n < tries; n++) {
      if (n > 0) ui.startGame(from + n); // 「はじめる」と同じ始め方で、次のシードへ
      if (!ui.drive(until, pick) || ui.app.state.year > 1 || (themeId && ui.app.state.choices.theme !== themeId)) continue;
      const s = isEarly ? next(ui.app.state) : ui.app.state;
      if (!good[kind](s, E.view(s).booking)) continue;
      ui.app.events = [];
      ui.route();
      return { still: !!ui.still, year: ui.app.state.year, seed: ui.app.seed };
    }
    return { error: `${rd}・${kind} の出演交渉になるシードがない（seed ${from} から ${tries} 個）` };
  }, [round, ok, theme, early, SEED, TRIES, ROOM]);
  expect(at.error).toBeUndefined();
  logSeed(label, SEED, at.seed);
  expect([at.still, at.year]).toEqual([false, 1]);
  if (early) return null;
  const s = await read(browser);
  expectPick(s);
  expect(s.round).toBe(round);
  return s;
}
// 見本を開く（静止画。自己テストは回さない）
async function toPreset({ app, browser }, preset) {
  await app.open(pathOf({ screen: 'booking', preset }, { selftest: false }));
  await waitReady(browser);
  const s = await read(browser);
  expectPick(s);
  return s;
}

// 札を選んだ直後の二度押しの守り（D-101 (3)）が明けるまで待つ。選んだ札をもう一度押して「くわしく」を開く前に呼ぶ
const waitChosen = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  while (performance.now() < ui.pick.choseAt() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});
// 「くわしく」を閉じた直後の守りが明けるまで待つ
const waitClosed = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  while (performance.now() < ui.singerInfo.closedAt() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});

// ---- 札を選ぶ ----

// 押したときの、行の箱の送り位置を覚える（低い画面では、押す札が見えるまで送ってから押すため、押す前に読んだ位置とは比べられない）
const keepTop = (browser) => browser.evaluate((q) => { document.addEventListener('click', () => { const b = document.querySelector(q); window.__top = b && b.scrollTop; }, true); }, '.booking .pk-rows');
const topAtTap = (browser) => browser.evaluate(() => window.__top);

// どの回でも：札を押すと替わり、見込み・差・残りが替わる。どこも動かない。もう一度押すと「くわしく」で、閉じても選びはそのまま。元の人を押すと元どおり
for (const round of Object.keys(ROUNDS)) sized(`booking pick ${round}`, async (t) => {
  const { browser } = t;
  const s = await toRound(t, { round });
  expect(picksOf(s).length).toBe(ROUNDS[round].rows.length * ROUNDS[round].take); // おすすめが選ばれている
  await keepTop(browser);
  let q = s;
  let moved = 0;
  for (const r of s.engine) {
    for (const c of r.cards) {
      const was = q.engine.find((x) => x.key === r.key).cards.filter((x) => x.picked).map((x) => x.id);
      if (was.includes(c.id)) continue;
      await browser.locator(card(c.id)).click();
      const p = await read(browser);
      expectPick(p);
      const now = picksOf(p, r.key);
      expect([now.length, now.includes(c.id), was.filter((x) => now.includes(x)).length]).toEqual([r.take, true, r.take - 1]); // 押した人が入り、1人だけ出る（8月は2人のまま）
      for (const y of s.engine) if (y.key !== r.key) expect(picksOf(p, y.key)).toEqual(picksOf(q, y.key));
      expect(p.delta ?? 0).toBe(p.chance - q.chance); // 差は、画面に出ている整数どうしの差
      expect(places(p)).toEqual(places(s)); // 札は並びも人も、場所も大きさも変わらない
      expect(p.scroll).toBe(await topAtTap(browser)); // 送り位置も
      if (p.left !== q.left || p.chance !== q.chance) moved++;
      // もう一度押すと「くわしく」。何も変わらず、閉じても選びはそのまま
      await waitChosen(browser);
      await browser.locator(card(c.id)).click();
      const d = await read(browser);
      expect([d.sheet, d.state === p.state]).toEqual([c.id, true]);
      await browser.locator('.sg-sheet-wrap [data-close]').click();
      await waitClosed(browser);
      const z = await read(browser);
      expectPick(z);
      expect([z.sheet, z.state === p.state, z.chance, z.left, places(z)]).toEqual([null, true, p.chance, p.left, places(p)]);
      q = z;
    }
    // 元の人に戻す
    for (const id of picksOf(s, r.key)) if (!picksOf(q, r.key).includes(id)) {
      await browser.locator(card(id)).click();
      q = await read(browser);
      expectPick(q);
    }
    if (r.take > 1) for (const id of picksOf(s, r.key)) expect(picksOf(q, r.key)).toContain(id);
  }
  expect(moved).toBeGreaterThan(0); // 札を替えると、数が替わっている
  expect([picksOf(q).sort(), q.chance, q.left]).toEqual([picksOf(s).sort(), s.chance, s.left]);
});

// 枠を空ける：「くわしく」の中のボタン。その行は「10月に探す」になり、もう一度札を押せば埋まる。全部空けると回さずに年の進行へ。空けた枠は、10月の行になる
sized('booking empty', async (t) => {
  const { browser } = t;
  const empty = async (id) => {
    await waitChosen(browser);
    await browser.locator(card(id)).click();
    expect((await read(browser)).sheet).toBe(id);
    await browser.locator(`.sg-sheet-wrap [data-empty="${id}"]`).click();
    await waitClosed(browser);
    const q = await read(browser);
    expectPick(q);
    expect([q.sheet, picksOf(q).includes(id)]).toEqual([null, false]);
    return q;
  };
  const s = await toRound(t);
  const first = picksOf(s, 'tori')[0];
  const one = await empty(first);
  expect(one.want.leftNum).toBeGreaterThan(s.want.leftNum);
  expect(places(one)[1]).toEqual(places(s)[1]);
  await browser.locator(card(first)).click();
  const back = await read(browser);
  expectPick(back);
  expect([back.sheet, picksOf(back).sort(), back.chance, back.left]).toEqual([null, picksOf(s).sort(), s.chance, s.left]);
  let q = back;
  for (const id of picksOf(s)) q = await empty(id);
  expect([picksOf(q), q.label]).toEqual([[], '声をかけずに進む']);
  await browser.locator(PRIMARY).click();
  const y = await read(browser);
  expect([y.screen, y.phase, y.budget]).toEqual(['year', 'year', s.budget]); // 何も引かれない
  const oct = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    const none = ui.app.state.bookings.length;
    ui.drive((v, x) => x.year > 1 || x.phase === 'offer', (x, acts) => (x.phase === 'booking' ? acts.find((a) => a.type === 'proceed') : null));
    ui.app.events = [];
    ui.route();
    return { none, screen: ui.app.screen, rows: [...document.querySelectorAll('.offer [data-row]')].map((r) => r.getAttribute('data-row')) };
  });
  expect([oct.none, oct.screen]).toEqual([0, 'offer']);
  expect(oct.rows).toEqual(expect.arrayContaining(ROUNDS.booking.rows));
});

// 札の素早い二度押し（D-101 (3)）：どの回でも、1回目でその人に替わり、2回目では「くわしく」が開かず、選びも外れない。守りが明けたあとのもう1回で開く
sized('booking card double tap', async (t) => {
  const { browser } = t;
  for (const round of Object.keys(ROUNDS)) {
    const s = await toRound({ ...t, label: `${t.label} ${round}` }, { round });
    const row = s.engine[s.engine.length - 1];
    const other = row.cards.find((c) => !c.picked).id;
    await recordCardTaps(browser);
    await browser.locator(card(other)).hover(); // 低い画面では、札が見えるまで送る
    await doubleTap(browser, await pointIn(browser, card(other)));
    const q = await read(browser);
    const tap = await browser.evaluate(() => ({ list: window.__cards, at: globalThis.Dopa.ui.pick.choseAt(), guard: globalThis.Dopa.ui.notice.tapGuardMs }));
    expect(tap.list.map((x) => [x.real, x.id])).toEqual([[true, other], [true, other]]); // どちらも同じ札に届いている
    expect(tap.list[1].t - tap.at).toBeLessThan(tap.guard);
    expectPick(q);
    expect([q.sheet, picksOf(q, row.key).includes(other), picksOf(q, row.key).length]).toEqual([null, true, row.take]);
    await waitChosen(browser);
    await browser.mouse.down();
    await browser.mouse.up();
    const z = await read(browser);
    expect([z.sheet, z.state === q.state]).toEqual([other, true]);
  }
});
const recordCardTaps = (browser) => browser.evaluate(() => {
  window.__cards = [];
  document.addEventListener('click', (e) => { const c = e.target.closest('[data-singer]'); window.__cards.push({ t: e.timeStamp, real: e.isTrusted && e.detail > 0, id: c && c.getAttribute('data-singer') }); }, true);
});

// 札を押してから描き終わるまで（1回押す → つぎの描画が終わる）。数を出すだけで、線（50ms。T-737 の7）の判定はしない：ほかの重い処理と同時に回ることがあり、
// 揺れるため。どの回も、いまの選びでない札を順に押す
test('booking tap to paint', async ({ app, browser }) => {
  const net = await guard(browser);
  for (const round of Object.keys(ROUNDS)) {
    const s = await toRound({ app, browser, label: `booking tap to paint ${round}` }, { round });
    await recordPaint(browser);
    for (let k = 0; k < 4; k++) for (const r of s.engine) {
      const now = await browser.evaluate((key) => [...document.querySelectorAll(`.booking [data-row="${key}"] [data-singer]`)].filter((c) => c.getAttribute('aria-pressed') !== 'true').map((c) => c.getAttribute('data-singer')), r.key);
      await browser.locator(card(now[k % now.length])).click();
    }
    const ms = await readPaint(browser);
    expect(ms.length).toBe(4 * s.engine.length);
    console.log(`[描くまで] ${round}：中央値 ${median(ms)}ms・最大 ${Math.max(...ms)}ms（${ms.length}回）`);
  }
  expect([...await browser.evaluate(() => window.__dopaProblems), ...net]).toEqual([]);
});
const median = (list) => list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)];
// 押した時刻（イベントの timeStamp）から、そのあとの最初の描画が終わるまで
const recordPaint = (browser) => browser.evaluate(() => {
  window.__paint = [];
  document.addEventListener('click', (e) => {
    const at = e.timeStamp;
    requestAnimationFrame(() => { const c = new MessageChannel(); c.port1.onmessage = () => window.__paint.push(Math.round((performance.now() - at) * 10) / 10); c.port2.postMessage(0); });
  }, true);
});
const readPaint = (browser) => browser.evaluate(async () => { await new Promise((r) => setTimeout(r, 100)); return window.__paint; });

// ---- 回す ----

// 回っているあいだの様子を、描くたび（requestAnimationFrame）と、画面が変わるたび（MutationObserver。機械が混んで描く間が空いても、1本ずつ止まった
// 途中の形を見落とさない）に記録する。同じ様子は1つにまとめる
const record = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  window.__spin = [];
  const text = (sel, el = document) => ((el && el.querySelector(sel)) || {}).textContent ?? null;
  const shot = () => {
    const r = document.querySelector('.screen.booking');
    if (!r) return { screen: ui.app.screen };
    const run = ui.bookingRun.state();
    return {
      screen: ui.app.screen,
      spin: r.getAttribute('data-spin'),
      i: run && run.i,
      began: ui.bookingRun.startedAt(), // 回し始めた時刻
      slots: [...r.querySelectorAll('.pk-slot')].map((p) => ({
        id: p.closest('[data-singer]').getAttribute('data-singer'), state: p.getAttribute('data-state'), result: p.getAttribute('data-result'),
        text: [...p.children].filter((x) => !x.matches('.pk-reels')).map((x) => x.textContent),
        reels: [...p.querySelectorAll('.reel')].map((x) => (x.getAttribute('data-reel') === 'stopped' ? x.textContent : '…')),
        moving: p.querySelectorAll('.reel.moving').length,
      })),
      chance: (r.querySelector('[data-chance]') || { getAttribute: () => null }).getAttribute('data-chance'),
      delta: text('[data-delta]', r),
      left: text('[data-left]', r),
      primary: text('[data-primary]', r),
      buttons: r.querySelectorAll('.pk-card[type="button"]').length,
      burst: text('.bk-burst'),
      burstFits: ((n) => { if (!n) return null; const q = n.getBoundingClientRect(); return q.left >= 0 && q.right <= innerWidth && q.top >= 0 && q.bottom <= innerHeight; })(document.querySelector('.bk-burst strong')),
      running: document.getAnimations().filter((a) => a.playState === 'running' && a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.pk-rows')).length,
    };
  };
  let last = '';
  const look = () => {
    const at = performance.now(); // 読む前の時刻
    const s = shot();
    const key = JSON.stringify(s);
    if (key !== last) window.__spin.push({ at, ...s });
    last = key;
    return s.screen === 'booking';
  };
  const frame = () => { if (look()) requestAnimationFrame(frame); else watch.disconnect(); };
  const watch = new MutationObserver(look);
  watch.observe(document.getElementById('app'), { childList: true, subtree: true, attributes: true, characterData: true });
  frame();
});
// 全部止まった形が DOM に出てから、次の描画でまだ記録されていないことがある（機械が混んでいるとき）。記録が追いつくのを待ってから読む
const readRecord = (browser) => browser.evaluate(async () => {
  const end = performance.now() + 2000;
  while (!window.__spin.some((x) => x.spin === 'done') && performance.now() < end) await new Promise((r) => requestAnimationFrame(r));
  return window.__spin;
});

// エンジンが決めた結果と、回したあとの見込み・秒数の設定
const spinsOf = (browser) => browser.evaluate(() => {
  const D = globalThis.Dopa;
  const ui = D.ui;
  const b = D.engine.view(ui.app.state).booking;
  const t = D.config.timing;
  return {
    round: b.round,
    spins: b.spins.map((x) => ({ id: x.singerId, tier: x.tier, hit: x.hit, value: x.value, reels: x.reels.map((k) => ui.bookingRun.glyph(k)), close: x.reels[0] === x.reels[1] })),
    rests: b.rows.flatMap((r) => r.cards).filter((c) => c.picked && !b.spins.some((x) => x.singerId === c.singerId)).map((c) => c.singerId), // 選んでいて、回らない歌手
    bonus: b.bonus, // now は、この回の当たりも入った数
    chance: D.engine.board(ui.app.state).chance,
    sec: { spin: t.bookingSpin, reach: t.bookingReach, gap: t.bookingGap, big: t.eventFlash, hold: t.noticeHold, reduced: t.reducedMotion, fast: t.fastForward },
  };
});
const endOf = (x) => (x.hit ? (x.tier === 'longshot' ? 'big' : 'win') : 'miss');
// k 組まで止まったところで、「○組以上」に届いているか
const gotAt = (e, k) => !!e.bonus && e.bonus.now - e.spins.filter((x) => x.hit).length + e.spins.slice(0, k).filter((x) => x.hit).length >= e.bonus.need;
const reachedBy = (e, k) => gotAt(e, k + 1) && !gotAt(e, k); // この組が止まって届いた
const endText = (e, k) => {
  const x = e.spins[k];
  if (!x.hit) return ['はずれ', '出演は決定'];
  return [endOf(x) === 'big' ? '大当たり！' : '当たり！', `本番で ${plusText(x.value)}`].concat(reachedBy(e, k) ? [`番組全体も ${plusText(e.bonus.value)}`] : []);
};
const burstText = (e) => `${e.bonus.need}組達成！番組全体 ${plusText(e.bonus.value)}`;

// 全部の結果が出そろうまで待つ
const waitDone = (browser, ms = 30_000) => browser.evaluate(async (lim) => {
  const end = performance.now() + lim;
  while (!document.querySelector('.screen.booking[data-spin="done"][data-notice="hold"]') && performance.now() < end) await new Promise((r) => setTimeout(r, 10));
  return !!document.querySelector('.screen.booking[data-spin="done"][data-notice="hold"]');
}, ms);

// 結果が全部出た画面：どの組もエンジンの結果のとおりの目と字・回したあとの見込みと差・主ボタン
async function expectDone(browser, s, e) {
  const d = await browser.evaluate(async () => {
    await Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.target && a.effect.target.closest && a.effect.target.closest('.pk-slot') && a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))); // 当たりの箱が1回はねる動きが終わってから、はみ出しを測る
    const num = (q) => { const n = document.querySelector(q); return n ? Number(n.getAttribute(q.slice(1, -1))) : null; };
    return {
      slots: [...document.querySelectorAll('.booking .pk-slot')].map((p) => {
        const c = p.closest('[data-singer]');
        const q = p.getBoundingClientRect();
        const b = c.getBoundingClientRect();
        return { id: c.getAttribute('data-singer'), state: p.getAttribute('data-state'), text: [...p.children].filter((x) => !x.matches('.pk-reels')).map((x) => x.textContent), reels: [...p.querySelectorAll('.reel')].map((x) => x.textContent), inside: q.left >= b.left - 0.5 && q.right <= b.right + 0.5 && q.top >= b.top - 0.5 && q.bottom <= b.bottom + 0.5 };
      }),
      chance: num('[data-chance]'),
      delta: num('[data-delta]'),
      left: document.querySelector('.booking [data-left]').textContent,
      label: document.querySelector('.booking [data-primary]').firstChild.textContent,
      hint: (document.querySelector('.booking [data-notice-hint] .nt-text') || {}).textContent ?? null,
    };
  });
  const by = (a, b) => (a.id < b.id ? -1 : 1);
  expect(d.slots.sort(by)).toEqual([
    ...e.spins.map((x, k) => ({ id: x.id, state: endOf(x), text: endText(e, k), reels: x.reels, inside: true })),
    ...e.rests.map((id) => ({ id, state: 'rest', text: ['回さずに', '出演決定'], reels: [], inside: true })),
  ].sort(by));
  expect([d.chance, d.delta ?? 0, d.left]).toEqual([e.chance, e.chance - s.chance, s.left]);
  expect([d.label, d.hint]).toEqual([s.want.leftNum < 0 ? '先へ進む' : ROUNDS[e.round].next, 'まもなく先へ進む・タップですぐ']);
}

// 年の進行に戻った：見せた残りのとおりに減り、当たりの上乗せがエンジンの声がけの行に残っている
async function expectClosed(browser, s, e) {
  const y = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    const ys = ui.yearRun.state();
    return {
      screen: ui.app.screen, phase: ui.app.state.phase, left: document.querySelector('.y-left').textContent, budget: Math.round(globalThis.Dopa.engine.view(ui.app.state).budget.left * 10),
      booked: ui.app.state.bookings.map((x) => [x.singerId, !!x.hit, x.boost]), day: ui.app.state.day, pause: document.querySelector('.y-pause').textContent, run: { paused: ys.paused, fast: ys.fast, ticking: ys.ticking },
    };
  });
  expect([y.screen, y.phase, y.left, y.budget]).toEqual(['year', 'year', s.left, s.want.leftNum]);
  const by = (a, b) => (a[0] < b[0] ? -1 : 1);
  const mine = picksOf(s);
  expect(y.booked.filter((x) => mine.includes(x[0])).sort(by)).toEqual([...e.spins.map((x) => [x.id, x.hit, x.hit ? x.value : 0]), ...e.rests.map((id) => [id, false, 0])].sort(by)); // 選んだ歌手だけ、見せた当たりのまま。回らなかった歌手も出演は決まる
  expect(spinPicks(s).sort()).toEqual(e.spins.map((x) => x.id).sort()); // 回ったのは、当たりのある札だけ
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

// 記録した様子を頭から見る：順に1組ずつ・リールは左から1本ずつ・まだの組の結果も、替わったあとの見込みも、止まるまでどこにも出ない
function expectOrder(log, s, e, { moving }) {
  const n = e.spins.length;
  const run = log.filter((x) => x.screen === 'booking' && x.spin === 'run');
  expect(run.length).toBeGreaterThan(n > 1 ? n * 3 : 2); // 1組だけで動きを減らす設定なら、0本・1本・2本止まった形の3つちょうど
  const order = [];
  for (const f of run) {
    const slots = f.slots.filter((p) => p.state !== 'rest');
    expect(f.slots.filter((p) => p.state === 'rest').every((p) => e.rests.includes(p.id))).toBe(true);
    const settled = slots.filter((p) => p.result).length;
    if (order[order.length - 1] !== settled) order.push(settled);
    expect(slots.length).toBeLessThanOrEqual(settled + 1); // 回るのは1組ずつ。まだの組は、ふつうの札のまま
    for (const p of slots) {
      const k = e.spins.findIndex((x) => x.id === p.id);
      const x = e.spins[k];
      if (k < settled) {
        expect([p.state, p.result, p.reels, p.text]).toEqual([endOf(x), x.hit ? 'hit' : 'miss', x.reels, endText(e, k)]);
        continue;
      }
      expect(k).toBe(settled); // 前から順に
      // 止まるまでは、当たりか外れか見分けが付かない
      expect([p.result, p.text]).toEqual(['', p.state === 'reach' ? ['リーチ！'] : [`当たれば ${plusText(x.value)}`]]);
      expect(['spin', 'reach']).toContain(p.state);
      if (p.state === 'reach') expect(x.close).toBe(true); // リーチは、はじめの2つがそろった組だけ
      expect(['000', '100', '110', '111']).toContain(p.reels.map((r) => Number(r !== '…')).join('')); // 左から1本ずつ
      p.reels.forEach((r, j) => { if (r !== '…') expect(r).toBe(x.reels[j]); }); // 止まった目は、エンジンの目
    }
    // 見込み・残り・主ボタンは、回す前のまま。札は押せない形
    expect([f.chance, f.delta, f.left, f.primary, f.buttons]).toEqual([String(s.chance), null, s.left, '結果を全部見る', 0]);
    if (f.burst !== null) expect([moving, gotAt(e, settled), f.burst, f.burstFits]).toEqual([true, true, burstText(e), true]); // 届く前には出ない。画面の中に
    if (!moving) expect([f.slots.reduce((a, p) => a + p.moving, 0), f.running]).toEqual([0, 0]); // 動きを減らす設定：目の入れ替わりも、ゆれ・点滅もない
  }
  // 0組 → 1組 → … と1つずつ増える（最後の組は、止まると同時に全部の結果になる）
  expect(order.slice(0, n)).toEqual([...Array(n).keys()]);
  // 途中の形も見えていた：1本だけ・2本だけ止まった形、リーチ
  const shapes = new Set(run.flatMap((f) => f.slots.map((p) => `${p.id}:${p.reels.filter((r) => r !== '…').length}`)));
  for (const x of e.spins) for (const c of [1, 2]) expect([...shapes]).toContain(`${x.id}:${c}`);
  expect([...new Set(run.flatMap((f) => f.slots.filter((p) => p.state === 'reach').map((p) => p.id)))].sort()).toEqual(e.spins.filter((x) => x.close).map((x) => x.id).sort());
  if (moving) expect(run.some((f) => f.slots.some((p) => p.moving > 0))).toBe(true);
}
// 1組目が回り始めてから全部止まるまでの、予定のミリ秒（組ごとの長さ＋リーチ＋組の間）
function spinTime(e, k = 1) {
  const s = e.sec;
  return e.spins.reduce((a, x, i) => a + s.spin + (x.close ? s.reach : 0) + (i === e.spins.length - 1 ? 0 : endOf(x) === 'big' || reachedBy(e, i) ? s.big : s.gap), 0) * 1000 * k;
}
// 数え始めは、画面が回し始めた時刻（はじめの記録は、描き終わってからなので数十ミリ秒遅れることがある）
const lengthOf = (log) => log.find((x) => x.spin === 'done').at - log.find((x) => x.spin === 'run').began;
function expectLength(log, want) {
  expect(lengthOf(log)).toBeGreaterThanOrEqual(want - 50);
  expect(lengthOf(log)).toBeLessThanOrEqual(want + 2000); // 組ごとのタイマーの遅れを足した幅
}

// 主ボタンを1回押し、触らずに結果まで。返すのは { e, log }
async function spinThrough(t, s, { moving = true } = {}) {
  const { browser } = t;
  if (moving) await browser.emulateMedia({ reducedMotion: 'no-preference' }); // ふつうの設定（リールの目が回る）
  await record(browser);
  await browser.locator(PRIMARY).click();
  const e = await spinsOf(browser);
  expect(await waitDone(browser)).toBe(true);
  await expectDone(browser, s, e);
  const log = await readRecord(browser);
  if (moving) await browser.emulateMedia({ reducedMotion: 'reduce' });
  return { e, log };
}
// 触らずに、読めるだけ待って自分で進むまで
async function waitGone(browser, e) {
  const r = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const end = performance.now() + 6000;
    while (ui.app.screen === 'booking' && performance.now() < end) await new Promise((q) => setTimeout(q, 10));
    const n = ui.notice.log[0];
    return { name: n.name, skipped: n.skipped, ms: n.ms, len: n.endedAt - n.startedAt };
  });
  expect([r.name, r.skipped, r.ms]).toEqual(['notice:booking', false, e.sec.hold * 1000]);
  expect(r.len).toBeGreaterThanOrEqual(r.ms - EARLY);
  expect(r.len).toBeLessThanOrEqual(r.ms + LATE);
}

// 1年の4回を通しで：5月・8月・9月は「声をかけて回す」1タップ → 結果 → 自分で年の進行へ。10月は「出演を頼む」1タップで全員そろい、自分で年の進行へ
sized('booking four rounds one tap each', async (t) => {
  const { browser } = t;
  let s = await toRound(t, { ok: 'year' });
  const titles = [];
  await browser.evaluate(() => { window.__clicks = []; document.addEventListener('click', (e) => window.__clicks.push([globalThis.Dopa.ui.app.screen, e.isTrusted && e.detail > 0]), true); });
  const toNext = () => browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    ui.drive((v, x) => x.year > 1 || x.phase === 'booking' || x.phase === 'offer');
    ui.app.events = [];
    ui.route();
  });
  const budgets = [];
  for (const round of Object.keys(ROUNDS)) {
    if (round !== 'booking') {
      await toNext();
      s = await read(browser);
      expectPick(s);
    }
    expect(s.round).toBe(round);
    titles.push(s.eye.title);
    const { e, log } = await spinThrough(t, s);
    expectOrder(log, s, e, { moving: true });
    await waitGone(browser, e);
    await expectClosed(browser, s, e);
    budgets.push(s.left);
  }
  expect(new Set(titles).size).toBe(3); // 視点は回ごとにちがう
  await toNext();
  const o = await browser.evaluate(() => ({ screen: globalThis.Dopa.ui.app.screen, now: document.querySelector('.pk-steps [data-state="now"]').getAttribute('data-step'), rows: document.querySelectorAll('.offer [data-row]').length }));
  expect(o).toEqual({ screen: 'offer', now: 'offer', rows: 2 });
  await browser.locator('#app[data-screen="offer"] [data-primary]').click();
  const f = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const end = performance.now() + 15000;
    while (!document.querySelector('.screen.offer[data-mode="list"][data-notice="hold"]') && performance.now() < end) await new Promise((r) => setTimeout(r, 10));
    const v = globalThis.Dopa.engine.view(ui.app.state);
    const full = [v.offer.canProceed, [...document.querySelectorAll('.offer [data-row]')].every((r) => r.querySelector('[data-answer="accept"]')), document.querySelector('.offer [data-primary]').firstChild.textContent];
    while (ui.app.screen === 'offer' && performance.now() < end) await new Promise((r) => setTimeout(r, 10));
    return { full, screen: ui.app.screen, clicks: window.__clicks };
  });
  expect([f.full, f.screen]).toEqual([[true, true, '先へ進む'], 'year']);
  expect(f.clicks).toEqual([['booking', true], ['booking', true], ['booking', true], ['offer', true]]); // 4回で4タップ
});

// 触らない：順に止まる → 全部の結果 → 自分で年の進行へ → 年の進行が続く。組ごとの長さは設定のとおり
sized('booking spin', async (t) => {
  const { browser } = t;
  const s = await toRound(t, { ok: 'lively' });
  const { e, log } = await spinThrough(t, s);
  await waitGone(browser, e);
  const y = await expectClosed(browser, s, e);
  await expectGoesOn(browser, y.day);
  expectOrder(log, s, e, { moving: true });
  expectLength(log, spinTime(e));
});

// 動きを減らす設定（端末の設定）：結果が順にすぐ出る。目の入れ替わり・ゆれ・点滅はない
sized('booking spin reduced motion', async (t) => {
  const s = await toRound(t, { ok: 'lively' });
  const { e, log } = await spinThrough(t, s, { moving: false });
  expectOrder(log, s, e, { moving: false });
  expectLength(log, spinTime(e, e.sec.reduced));
});

// 早送り（年の進行のボタンで入れて、出演交渉がひとりでに開くのを待つ）：1/3 の長さで、順番と見せ方は同じ
test('booking spin fast forward', async ({ app, browser }) => {
  const net = await guard(browser);
  const t = { app, browser, label: 'booking spin fast forward' };
  await toRound(t, { ok: 'lively', early: true });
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
  const { e, log } = await spinThrough(t, s);
  expectOrder(log, s, e, { moving: true });
  expect(lengthOf(log)).toBeGreaterThanOrEqual(spinTime(e, 1 / e.sec.fast) - 50);
  expect(lengthOf(log)).toBeLessThan(spinTime(e) / 2); // ふつうの半分より短い（遅れを入れても）
  expect([...await browser.evaluate(() => window.__dopaProblems), ...net]).toEqual([]);
});

// ---- 企画の年 ----

// 大トリ一本勝負：当たりの数があるのは大トリの行だけ。回るのは1組だけで、止まるまで結果がどこにも出ない（当たる年も外れる年も）。ほかの2組は「回さずに出演決定」
for (const want of ['finale-hit', 'finale-miss']) {
  sized(`booking ${want}`, async (t) => {
    const s = await toRound(t, { ok: want, theme: 'finale' });
    for (const r of s.engine) expect([r.key, r.cards.every((c) => (r.key === 'ootori' ? c.prob > 0 : c.prob === 0))]).toEqual([r.key, true]);
    const { e, log } = await spinThrough(t, s);
    expect([e.spins.map((x) => x.id), e.spins[0].hit, e.rests.length]).toEqual([picksOf(s, 'ootori'), want === 'finale-hit', 2]);
    expectOrder(log, s, e, { moving: true });
    expectLength(log, spinTime(e));
    await waitGuard(t.browser);
    await t.browser.locator(PRIMARY).click(); // 押せば、待たずに進む
    await expectClosed(t.browser, s, e);
    expect(await t.browser.evaluate(() => globalThis.Dopa.ui.notice.log[0].skipped)).toBe(true);
  });
}

// 当たりのない札だけを選ぶと、主ボタンは「声をかける」。回さずに、そのまま年の進行へ。出演は決まる
sized('booking no spin', async (t) => {
  const { browser } = t;
  const s = await toRound(t, { ok: 'finale-miss', theme: 'finale' });
  const id = picksOf(s, 'ootori')[0];
  await waitChosen(browser);
  await browser.locator(card(id)).click();
  await browser.locator(`.sg-sheet-wrap [data-empty="${id}"]`).click();
  await waitClosed(browser);
  const q = await read(browser);
  expectPick(q);
  expect([picksOf(q).length, spinPicks(q), q.label]).toEqual([2, [], '声をかける']);
  await browser.locator(PRIMARY).click();
  await expectClosed(browser, q, { spins: [], rests: picksOf(q) });
});

// 全員が主役：「あと○組」は3回の当たりの合計で数える（expectPick が主ボタンの1行を見る）。届いた時にだけ、大きく出て自分で消える
for (const [want, moving] of [['got', true], ['lost', true], ['got', false]]) {
  sized(`booking all ${want}${moving ? '' : ' reduced motion'}`, async (t) => {
    const s = await toRound(t, { round: 'trend', ok: want, theme: 'all' });
    expect(s.sub).toMatch(/^あと\d組当たると/);
    const { e, log } = await spinThrough(t, s, { moving });
    expectOrder(log, s, e, { moving });
    await waitGone(t.browser, e); // 大きく出ていても、自分で進む
    const all = await readRecord(t.browser);
    const big = all.filter((x) => x.burst);
    expect([...new Set(big.map((x) => x.burst))]).toEqual(want === 'got' && moving ? [burstText(e)] : []);
    if (big.length) expect(all.some((x) => x.at > big[big.length - 1].at && x.spin === 'done' && !x.burst)).toBe(true); // 進む前に消えている
    await expectClosed(t.browser, s, e);
  });
}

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

// 「声をかけて回す」の二度押し：2回目は「結果を全部見る」に当たるが、飛ばさずに回り続ける。落ち着いて押せば（主ボタンでも、札でも、上の視点でも）、残りの結果が
// 全部すぐ出る（年の進行へは進まない・エンジンには何も出ない）。続きの二度押しでも飛び越えない。もう1回押せばすぐ年の進行へ
for (const [name, where] of [['booking spin skip by button', PRIMARY], ['booking spin skip by ground', '.booking .pk-eye'], ['booking spin skip by card', '.booking [data-row="tori"] .pk-card']]) {
  sized(name, async (t) => {
    const { browser } = t;
    const s = await toRound(t, { ok: 'lively' });
    await browser.emulateMedia({ reducedMotion: 'no-preference' });
    await recordTaps(browser);
    await doubleTap(browser, await pointIn(browser, PRIMARY));
    const one = await readTaps(browser);
    expect(one.taps.map((x) => [x.on, x.real])).toEqual([['声をかけて回す', true], ['結果を全部見る', true]]);
    expect(one.taps[1].since).toBeGreaterThanOrEqual(0);
    expect(one.taps[1].since).toBeLessThan(one.guard);
    const e = await spinsOf(browser);
    const st = await browser.evaluate(() => [globalThis.Dopa.ui.bookingRun.state(), JSON.stringify(globalThis.Dopa.ui.app.state)]);
    expect([st[0].running, st[0].i]).toEqual([true, 0]); // まだ1組目
    // 1組目が止まるのを待って、途中で押す
    await browser.evaluate(async () => {
      const end = performance.now() + 5000;
      while (globalThis.Dopa.ui.bookingRun.state().i < 1 && performance.now() < end) await new Promise((q) => setTimeout(q, 10));
    });
    await doubleTap(browser, await pointIn(browser, where)); // 1回目で全部の結果が出て、すぐの2回目では進まない
    const mid = await browser.evaluate(() => [globalThis.Dopa.ui.app.screen, JSON.stringify(globalThis.Dopa.ui.app.state)]);
    expect([mid[0], mid[1] === st[1]]).toEqual(['booking', true]);
    await expectDone(browser, s, e);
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

// 「8月へ進む」の二度押し（H-065 (5)）：2回目が年の進行の「止める」「早送り」に当たっても、止まらず・速くならずに進む。
// 押す点は、「8月へ進む」の中で、年の進行の「止める」か「早送り」が出る所（先に年の進行を開いて、ボタンの場所を測る）
for (const [name, on, sel] of [['booking decide double tap pause', '止める', '.y-pause'], ['booking decide double tap fast', '早送り', '.y-fast']]) {
  sized(name, async (t) => {
    const { app, browser } = t;
    await app.open(pathOf({ screen: 'year', preset: null }, { selftest: false }));
    await waitReady(browser);
    const rect = (q) => browser.evaluate((x) => { const r = document.querySelector(x).getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; }, q);
    const next = await rect(sel);
    const s = await toRound(t, { ok: 'lively' });
    await browser.locator(PRIMARY).click();
    const e = await spinsOf(browser);
    expect(await waitDone(browser)).toBe(true);
    const box = await rect('#app [data-primary]');
    const both = { l: Math.max(box.l, next.l), r: Math.min(box.r, next.r), t: Math.max(box.t, next.t), b: Math.min(box.b, next.b) };
    expect([both.r - both.l >= 6, both.b - both.t >= 6]).toEqual([true, true]);
    const p = { x: Math.round((both.l + both.r) / 2), y: Math.round((both.t + both.b) / 2) };
    await waitGuard(browser);
    await recordTaps(browser);
    await doubleTap(browser, p);
    const got = await readTaps(browser);
    expect([got.taps[0].on, got.taps[1].screen, got.taps[1].real, got.taps[1].on]).toEqual([ROUNDS.booking.next, 'year', true, on]);
    expect(got.taps[1].since).toBeLessThan(got.guard);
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

// ---- 困ることの知らせ ----

// お金が足りない：主ボタンの中に「すぐケチ進行になる」。枠を空けていくと、0以上に戻ったところで消える（expectPick が、0を割っているあいだだけ出るのを見る）
sized('booking tight', async (t) => {
  const { browser } = t;
  const s = await toPreset(t, 'tight');
  expect([s.want.leftNum < 0, /ケチ進行/.test(s.warn)]).toEqual([true, true]);
  let q = s;
  for (const id of picksOf(s)) {
    if (q.want.leftNum >= 0) break;
    await waitChosen(browser);
    await browser.locator(card(id)).click();
    await browser.locator(`.sg-sheet-wrap [data-empty="${id}"]`).click();
    await waitClosed(browser);
    const next = await read(browser);
    expectPick(next);
    expect(next.want.leftNum).toBeGreaterThan(q.want.leftNum);
    q = next;
  }
  expect([q.want.leftNum >= 0, q.want.short > 0 || q.warn === null]).toEqual([true, true]);
});

// 知らせのとおり、超えたまま決めると（2回押しにはしない。D-078 (2)）、結果を見せたあと、年の進行へ戻る前にケチ進行の画面になる
sized('booking tight decide', async (t) => {
  const { browser } = t;
  const s = await toPreset(t, 'tight');
  await browser.evaluate(() => globalThis.Dopa.ui.motion.live(true));
  await browser.locator(PRIMARY).click();
  const e = await spinsOf(browser);
  expect(await waitDone(browser)).toBe(true);
  await expectDone(browser, s, e);
  const m = await read(browser);
  expect([m.phase, m.stage, m.left, m.budget]).toEqual(['booking', 'spun', s.left, s.budget]); // 結果を見せているあいだは、まだお金は動かない
  await waitGuard(browser);
  await browser.locator(PRIMARY).click();
  const c = await read(browser);
  expect([c.screen, c.phase, c.budget]).toEqual(['cut', 'cut', s.want.leftNum]);
});

// 約束に要る人を外すと、主ボタンの中に「約束の「○○」に足りなくなる」。その人に戻すと消える。外したままでも、1タップで進める（会社が降りるのは、ここではない）
sized('booking promise', async (t) => {
  const { browser } = t;
  const s = await toPreset(t, 'promise');
  expect([s.want.short > 0, /約束/.test(s.warn), s.confirm, s.box]).toEqual([true, true, false, false]);
  const need = allCards(s).find((c) => c.needed && !c.picked).id;
  const out = picksOf(s, s.engine.find((r) => r.cards.some((c) => c.id === need)).key);
  await browser.locator(card(need)).click();
  const a = await read(browser);
  expectPick(a);
  expect([a.want.short < s.want.short, places(a)]).toEqual([true, places(s)]);
  if (!a.want.short) expect(a.warn === null || !/約束/.test(a.warn)).toBe(true);
  // 戻す：もう一度外す（要る人の枠を空ける）→ 知らせがまた出る
  await waitChosen(browser);
  await browser.locator(card(need)).click();
  await browser.locator(`.sg-sheet-wrap [data-empty="${need}"]`).click();
  await waitClosed(browser);
  const again = out.find((id) => !picksOf(a).includes(id));
  await browser.locator(card(again)).click();
  const b = await read(browser);
  expectPick(b);
  expect([b.want.short, b.warn]).toEqual([s.want.short, s.warn]);
  await browser.locator(PRIMARY).click(); // 1タップで決まる
  expect((await read(browser)).stage === 'spun' || (await read(browser)).phase === 'year').toBe(true);
});

// ---- 大きさ・どの年でも ----

// 390×727（ユーザーの端末で見える高さ）：全部の見本で自己テストが合格し、選ぶ場面も結果の場面も、行と主ボタンが送らずに全部見える（会社が降りる箱が出ている
// breaks だけは、行の箱の中を送ってよい）
test('booking 390x727', async ({ app, browser }) => {
  const net = await guard(browser);
  await browser.setViewport(WIDE);
  for (const x of loadTargets().filter((y) => y.screen === 'booking')) {
    await app.open(x.path);
    const r = await readSelftest(browser);
    expect.soft(r.failed, `${x.name}：自己テストの不合格`).toEqual([]);
    expect.soft([r.innerHeight, r.scrollWidth <= WIDE.width, r.problems], x.name).toEqual([WIDE.height, true, []]);
    const s = await read(browser);
    const whole = await browser.evaluate(() => document.documentElement.scrollHeight <= innerHeight);
    if (!s.sheet) expect.soft([whole, s.footSeen, s.primarySeen, s.box || s.fits, s.box ? [] : s.rows.map((y) => y.seen)], `${x.name}：送らずに見える`).toEqual([true, true, true, true, s.box ? [] : s.rows.map(() => true)]);
  }
  expect(net).toEqual([]);
});

// どの年・どの回でも、1行の札は3枚まで（ユーザーの決定。画面の札を数える）で1段に並び、同じ人は2つの札にいない。360×640 以上なら送らずに全部見える
test('booking three cards', async ({ app, browser }) => {
  const net = await guard(browser);
  await app.open(`${PAGE}?seed=1`);
  await waitReady(browser);
  const r = await browser.evaluate(([max, rounds]) => {
    const ui = globalThis.Dopa.ui;
    document.querySelector('#app[data-screen="title"] [data-primary]').click();
    const out = { rounds: 0, bad: [], counts: {}, stars: {} };
    const go = (s, acts) => (s.phase === 'booking' ? acts.find((a) => a.type === 'proceed') : null);
    for (let seed = 1; seed <= 12; seed++) {
      if (seed > 1) ui.startGame(seed);
      for (let year = 1; year <= 3; year++) for (const round of Object.keys(rounds)) {
        if (!ui.drive((v, s) => s.year > year || ui.atRound(round, year)(v, s), go) || ui.app.state.year > year) continue;
        ui.app.events = [];
        ui.route();
        out.rounds++;
        const at = `seed ${seed} ${year}年目 ${round}`;
        const rows = [...document.querySelectorAll('.booking [data-row]')];
        if (rows.map((x) => x.getAttribute('data-row')).join() !== rounds[round].rows.join()) out.bad.push(`${at}：行が ${rows.length}`);
        for (const row of rows) {
          const cards = [...row.querySelectorAll('button[data-singer]')];
          const n = cards.length;
          out.counts[n] = (out.counts[n] || 0) + 1;
          if (n < 1 || n > max || new Set(cards.map((x) => Math.round(x.getBoundingClientRect().top))).size !== 1) out.bad.push(`${at} ${row.getAttribute('data-row')}：札 ${n} 枚`);
        }
        const all = [...document.querySelectorAll('.booking [data-singer]')].map((x) => x.getAttribute('data-singer'));
        if (new Set(all).size !== all.length) out.bad.push(`${at}：同じ歌手が2つの札にいる`);
        const stars = document.querySelectorAll('.booking [data-star]').length;
        out.stars[round] = (out.stars[round] || 0) + (stars > 0 ? 1 : 0);
        const p = document.querySelector('.booking [data-primary]').getBoundingClientRect();
        const box = document.querySelector('.booking .pk-rows');
        if (p.bottom > innerHeight || (innerHeight >= 640 && box.scrollHeight > box.clientHeight + 1)) out.bad.push(`${at}：行 ${box.scrollHeight}／${box.clientHeight}・主ボタンの下 ${p.bottom}`);
      }
    }
    return out;
  }, [CARDS, ROUNDS]);
  console.log(`[1行3枚まで] ${r.rounds}回分。枚数ごとの行 ${JSON.stringify(r.counts)}・★のある回 ${JSON.stringify(r.stars)}`);
  expect(r.rounds).toBeGreaterThan(80);
  expect(r.bad).toEqual([]);
  expect([...await browser.evaluate(() => window.__dopaProblems), ...net]).toEqual([]);
});
