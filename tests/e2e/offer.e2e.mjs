// 【動き】歌手の打診（画面 offer。T-719。企画書16.8「秋」・3節、docs/backlog.md「T-719 の完了条件」の1〜5・8・11・12、D-086・D-087。持ち主：e2e）
// - 空いた枠ごとに1行・札は3枚まで。札を押すと選ぶ／外す、1行に1人（別の札を押すと替わる）。主ボタンの組数とギャラは、選んだ札のとおり
// - 「選んだ○組に頼む」→ 返事のリールが札の場所で1人ずつ回る。まだの人の返事・数・残りは、止まるまで出ない
// - 断られた札は、その場に「断られた」で残る（押せない）。その行に頼める歌手がいなくなったら、次の候補に入れかわる
// - 「くわしく」のシートで提示を替え、閉じて頼むと、その提示で頼む。取り消しは release、引退の歌手は farewell、そろったあとの待ちは notice の .e2e.mjs
// - 回っている途中に押すと、残りの返事が全部出る。すぐの二度押しでは飛ばさない
//
// 押すのは全部 locator.click() か browser.mouse（ブラウザに届く本物の入力）。場面のシードはエンジンで先を見て探す（state は変えない）
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, SHORT_VIEWPORT, guard, logSeed, waitReady } from './support.mjs';

const SEED = 11; // 1年目の打診を探し始めるシード。歌手や額は決め打ちにせず、画面とエンジンから読む
const TRIES = 200; // 探すシードの数
const DOUBLE_GAP = 100; // 指の二度押しの間（ミリ秒）
const CARDS = 3; // 1行の札の数の上限（ユーザーの決定 D-086。config を読まずに決め打ちにする）
const PRIMARY = '#app[data-screen="offer"] .screen.offer [data-primary]';
const card = (id) => `.offer [data-row] [data-singer="${id}"]`;
const ANSWER = { accept: '決定', decline: '断られた' };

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

// 遊ぶ起動（本物のタイマーで動く）を「はじめる」から始め、1年目の打診の始めまで進める。前提（want）を満たさなければ次のシードへ。
// 前提は、相場どおりで順に頼んだときの返事だけ（確かめる中身＝札がどう変わるか、は書かない）。返すのは頼む歌手
// - two：約束のない2行で、1人目が断られ、2人目が受ける。予算に収まる
// - three：約束のない1行の3人が、続けて断られる
// - held：始めの札の1人が保留になる
async function toOffer({ app, browser, label }, want) {
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  const at = await browser.evaluate(([w, from, tries]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click();
    const ask = (s, ids) => {
      const out = [];
      let t = s;
      for (const singerId of ids) {
        if (!E.actions(t).some((a) => a.type === 'offer' && a.singerId === singerId && a.fee === 'standard')) return { out: out.concat('頼めない'), t };
        t = E.apply(t, { type: 'offer', singerId, fee: 'standard' }).state;
        out.push(E.view(t).offer.last.answer);
      }
      return { out, t };
    };
    const find = {
      two: (s, rows) => {
        for (const a of rows[0].cards) for (const b of rows[1].cards) {
          const r = ask(s, [a.singerId, b.singerId]);
          if (r.out.join() === 'decline,accept' && E.view(r.t).budget.left >= 0) return [a.singerId, b.singerId];
        }
        return null;
      },
      three: (s, rows) => {
        const row = rows.find((r) => r.cards.length === 3 && ask(s, r.cards.map((c) => c.singerId)).out.join() === 'decline,decline,decline');
        return row ? row.cards.map((c) => c.singerId) : null;
      },
      held: (s, rows) => {
        const c = rows.flatMap((r) => r.cards).find((x) => ask(s, [x.singerId]).out[0] === 'hold');
        return c ? [c.singerId] : null;
      },
    }[w];
    let ids = null;
    for (let n = 0; n < tries && !ids; n++) {
      if (n > 0) ui.startGame(from + n);
      if (!ui.drive((v, s) => s.year > 1 || s.phase === 'offer') || ui.app.state.year > 1) continue;
      const rows = E.view(ui.app.state).offer.rows;
      if (rows.length < 2 || rows.some((r) => r.demand)) continue;
      ids = find(ui.app.state, rows);
    }
    if (!ids) return { error: `${w} の打診になるシードがない（seed ${from} から ${tries} 個）` };
    ui.app.events = [];
    ui.route();
    return { ids, seed: ui.app.seed, still: !!ui.still };
  }, [want, SEED, TRIES]);
  expect(at.error).toBeUndefined();
  logSeed(label, SEED, at.seed);
  expect(at.still).toBe(false);
  return at.ids;
}

// 画面の字と形と、エンジンの値
const read = (browser) => browser.evaluate(async () => {
  await Promise.all(document.getAnimations().filter((a) => a.effect && a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => null))); // 小さなはね（決まった札）が終わってから、場所を測る
  const D = globalThis.Dopa;
  const ui = D.ui;
  const text = (sel, el = document) => (el && el.querySelector(sel) ? el.querySelector(sel).textContent : null);
  const seen = (el) => {
    if (!el || !el.getClientRects().length) return false;
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight + 0.5 && r.left >= 0 && r.right <= innerWidth + 0.5 && el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  };
  const v = D.engine.view(ui.app.state);
  const root = document.querySelector('.screen.offer');
  return {
    screen: ui.app.screen,
    mode: root && root.getAttribute('data-mode'),
    state: JSON.stringify(ui.app.state),
    left: v.budget.left,
    leftText: text('.offer [data-left]'),
    leftWant: ui.fmt.money(v.budget.left),
    count: text('.of-count-num'),
    countWant: v.offer && `${v.offer.count}／${v.offer.need}組`,
    rows: [...document.querySelectorAll('.offer [data-row]')].map((r) => ({
      key: r.getAttribute('data-row'),
      seen: seen(r),
      right: text('.cr-right', r),
      cards: [...r.querySelectorAll('[data-singer]')].map((c) => {
        const b = c.getBoundingClientRect();
        return { id: c.getAttribute('data-singer'), state: c.getAttribute('data-state'), picked: c.getAttribute('aria-pressed') === 'true', mark: !!c.querySelector('.sc-ok'), off: c.disabled, seen: seen(c), big: text('.sc-big', c), sub: text('.sc-sub', c), fee: c.getAttribute('data-fee'), marks: [...c.querySelectorAll('[data-mark]')].map((m) => m.textContent), at: [Math.round(b.left), Math.round(b.width)], y: Math.round(b.top), up: b.top - r.getBoundingClientRect().top };
      }),
    })),
    engine: v.offer && v.offer.rows.map((r) => ({ key: r.key, filledBy: r.filledBy, cards: r.cards.map((c) => ({ id: c.singerId, state: c.state, std: c.refusal && { p: c.refusal.standard.pLabel, amount: ui.fmt.money(c.refusal.standard.amount), tenths: Math.round(c.refusal.standard.amount * 10) } })) })),
    primary: text('.offer [data-primary]'),
    primarySeen: seen(document.querySelector('.offer [data-primary]')),
    auto: [...document.querySelectorAll('.offer [data-auto]')].map((b) => b.textContent),
    events: ui.app.events.filter((e) => e.type === 'offered').map((e) => ({ id: e.singerId, fee: e.fee, answer: e.answer })),
  };
});

// 選ぶ場面の決まり：1行に3枚まで・行と札と状態がエンジンと同じ・字が数のとおり・押せるのは頼める札だけ・行も主ボタンも送らずに見える
function expectList(s) {
  expect([s.screen, s.mode]).toEqual(['offer', 'list']);
  expect([s.leftText, s.count, s.primarySeen]).toEqual([s.leftWant, s.countWant, true]);
  expect(s.rows.map((r) => r.key)).toEqual(s.engine.map((r) => r.key));
  s.rows.forEach((r, i) => {
    const e = s.engine[i];
    expect(r.cards.length).toBeGreaterThan(0);
    expect(r.cards.length).toBeLessThanOrEqual(CARDS);
    expect(new Set(r.cards.map((c) => c.y)).size).toBe(1); // 1段に並ぶ
    expect(new Set(r.cards.map((c) => c.at[0])).size).toBe(r.cards.length); // 重ならない
    expect(r.seen).toBe(true);
    expect(r.cards.map((c) => [c.id, c.state]).sort()).toEqual(e.cards.map((c) => [c.id, c.state]).sort());
    expect(r.cards.filter((c) => c.picked).length).toBeLessThanOrEqual(1); // 1行に1人
    for (const c of r.cards) {
      const open = ['free', 'held'].includes(c.state);
      const want = e.cards.find((x) => x.id === c.id).std;
      expect([c.seen, c.off, c.mark]).toEqual([true, !open || !!e.filledBy, c.picked]);
      if (open && (!c.fee || c.fee === 'standard')) expect([c.big, c.sub]).toEqual([want.p, want.amount]);
      if (!open) expect([c.big, c.sub]).toEqual([ANSWER[{ cast: 'accept', declined: 'decline' }[c.state]], null]);
      if (c.state === 'held') expect(c.marks).toContain('もう一度頼める');
    }
  });
}
const cardOf = (s, id) => s.rows.flatMap((r) => r.cards).find((c) => c.id === id);
const rowOf = (s, id) => s.rows.find((r) => r.cards.some((c) => c.id === id));
const place = (c) => [c.id, ...c.at, Math.round(c.up)];

// 返事が全部出て、選ぶ場面に戻るまで待つ
const waitList = (browser) => browser.evaluate(async () => {
  const lim = performance.now() + 15000;
  while (!document.querySelector('.screen.offer[data-mode="list"]') && performance.now() < lim) await new Promise((r) => setTimeout(r, 10));
  return !!document.querySelector('.screen.offer[data-mode="list"]');
});
const waitGuard = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  const st = ui.offerRun.state();
  const at = st ? st.at : ui.offerRun.doneAt();
  while (at !== null && performance.now() < at + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});

// 回っているあいだの様子を、描くたびに記録する
const record = (browser) => browser.evaluate(() => {
  window.__reel = [];
  let last = '';
  const look = () => {
    const r = document.querySelector('.screen.offer');
    const s = { mode: r && r.getAttribute('data-mode'), count: (document.querySelector('.of-count-num') || {}).textContent, left: (document.querySelector('.offer [data-left]') || {}).textContent, primary: (document.querySelector('.offer [data-primary]') || {}).textContent, moving: document.querySelectorAll('.of-reel.moving').length,
      asked: [...document.querySelectorAll('.offer [data-singer]')].filter((c) => c.querySelector('.of-reel')).map((c) => ({ id: c.getAttribute('data-singer'), answer: c.getAttribute('data-answer'), stopped: c.querySelector('.of-reel').getAttribute('data-reel') === 'stopped' })),
      words: [...document.querySelectorAll('.offer [data-singer]')].filter((c) => !c.querySelector('.of-reel')).map((c) => (c.querySelector('.sc-big') || {}).textContent).filter((x) => x && !/%$/.test(x)) };
    const key = JSON.stringify(s);
    if (key !== last) window.__reel.push(s);
    last = key;
    if (s.mode) requestAnimationFrame(look);
  };
  look();
});

// ---- 選んで頼む ----

sized('offer pick and ask', async (t) => {
  const { browser } = t;
  const [no, yes] = await toOffer(t, 'two');
  const s = await read(browser);
  expectList(s);
  expect([s.primary, s.auto]).toEqual(['おまかせで残りを埋める候補の中からまとめて頼む', ['おまかせで残りを埋める候補の中からまとめて頼む']]);
  expect(s.rows.flatMap((r) => r.cards).some((c) => c.picked)).toBe(false); // 始めは、だれも選ばれていない
  // 押す → 選ばれる → もう一度押す → 外れる → 同じ行の別の札 → 替わる。どれも、まだ何も頼まない
  const other = rowOf(s, no).cards.find((c) => c.id !== no).id;
  const sumOf = (q) => q.engine.flatMap((r) => r.cards).filter((c) => cardOf(q, c.id).picked).reduce((a, c) => a + c.std.tenths, 0);
  const steps = [[other, [other]], [other, []], [other, [other]], [no, [no]], [yes, [no, yes]]];
  for (const [press, want] of steps) {
    await browser.locator(card(press)).click();
    const q = await read(browser);
    expectList(q);
    expect(q.state === s.state).toBe(true);
    expect(q.rows.flatMap((r) => r.cards).filter((c) => c.picked).map((c) => c.id).sort()).toEqual([...want].sort());
    expect(q.rows.map((r) => r.cards.map(place))).toEqual(s.rows.map((r) => r.cards.map(place))); // 札は動かない
    if (!want.length) expect(q.primary).toBe(s.primary);
    else {
      expect(q.primary).toMatch(new RegExp(`^選んだ${want.length}組に頼む`));
      expect(Math.round(Number(/([\d.]+)億円/.exec(q.primary)[1]) * 10)).toBe(sumOf(q)); // 選んだ札のギャラの合計
      expect(q.auto).toEqual(['おまかせ']); // 横に小さく残る
    }
  }
  await browser.emulateMedia({ reducedMotion: 'no-preference' }); // ふつうの設定（リールの字が回る）
  await record(browser);
  await browser.locator(PRIMARY).click();
  expect(await waitList(browser)).toBe(true);
  const a = await read(browser);
  const log = (await browser.evaluate(() => window.__reel)).filter((x) => x.mode === 'spin');
  await browser.emulateMedia({ reducedMotion: 'reduce' });
  // 1人目に断られても、2人目に頼んでいる。順は行の並び
  const order = s.rows.flatMap((r) => r.cards.map((c) => c.id)).filter((x) => x === no || x === yes);
  expect(a.events).toEqual(order.map((id) => ({ id, fee: 'standard', answer: id === no ? 'decline' : 'accept' })));
  // 回っているあいだ：札の場所で1人ずつ。まだの人の返事も、そろった数も、残りも、止まるまで出ない
  expect(log.length).toBeGreaterThan(3);
  expect(log.some((x) => x.moving > 0)).toBe(true);
  for (const f of log) {
    expect([f.left, f.primary, f.words]).toEqual([s.leftText, '返事を全部見る', []]);
    const done = f.asked.filter((x) => x.answer);
    expect(f.asked.map((x) => x.id)).toEqual(order.slice(0, f.asked.length)); // 前の人の返事が出るまで、次の人は回らない
    expect(f.asked.length - done.length).toBeLessThanOrEqual(1);
    for (const x of f.asked) expect(x.answer).toBe(x.stopped ? (x.id === no ? 'decline' : 'accept') : null);
    const [n, need] = s.count.replace('組', '').split('／').map(Number);
    expect([`${n}／${need}組`, `${n + 1}／${need}組`]).toContain(f.count);
    if (!done.some((x) => x.id === yes)) expect(f.count).toBe(s.count);
  }
  // 頼んだあと：断られた札は同じ場所に「断られた」で残って押せない。決まった札も同じ場所に「決定」。額は受けた人の分だけ
  expectList(a);
  expect([cardOf(a, no).state, cardOf(a, no).big, cardOf(a, no).off]).toEqual(['declined', '断られた', true]);
  expect([cardOf(a, yes).state, cardOf(a, yes).big]).toEqual(['cast', '決定']);
  for (const id of [no, yes]) expect(place(cardOf(a, id))).toEqual(place(cardOf(s, id)));
  expect(rowOf(a, no).cards.map(place)).toEqual(rowOf(s, no).cards.map(place)); // 断られた行は、だれも動かない・替わらない
  expect(Math.round(a.left * 10)).toBe(Math.round(s.left * 10) - s.engine.flatMap((r) => r.cards).find((c) => c.id === yes).std.tenths);
  expect(a.rows.flatMap((r) => r.cards).some((c) => c.picked)).toBe(false);
  // 断られた札を押しても、選ばれない
  await waitGuard(browser);
  const p = await browser.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, card(no));
  await browser.mouse.move(p.x, p.y);
  await browser.mouse.down();
  await browser.mouse.up();
  const z = await read(browser);
  expect([z.state === a.state, cardOf(z, no).picked, z.primary]).toEqual([true, false, a.primary]);
});

// その行の3人に続けて断られる：2人目までは札がそのまま残り、3人目で、次の候補に入れかわる
sized('offer row changes after three', async (t) => {
  const { browser } = t;
  const ids = await toOffer(t, 'three');
  const s = await read(browser);
  expectList(s);
  const row = rowOf(s, ids[0]);
  expect(row.cards.map((c) => c.id).sort()).toEqual([...ids].sort());
  for (let i = 0; i < 3; i++) {
    await waitGuard(browser);
    await browser.locator(card(ids[i])).click();
    await browser.locator(PRIMARY).click();
    expect(await waitList(browser)).toBe(true);
    const a = await read(browser);
    expectList(a);
    expect(a.events).toEqual([{ id: ids[i], fee: 'standard', answer: 'decline' }]);
    expect([a.left, a.count]).toEqual([s.left, s.count]);
    const now = a.rows.find((r) => r.key === row.key);
    if (i < 2) {
      expect(now.cards.map(place)).toEqual(row.cards.map(place));
      expect(now.cards.filter((c) => c.state === 'declined').map((c) => c.id).sort()).toEqual(ids.slice(0, i + 1).sort());
      expect(now.right).toBe(null);
      continue;
    }
    expect(now.cards.filter((c) => ids.includes(c.id))).toEqual([]); // 3人とも入れかわった
    expect(now.cards.some((c) => c.state === 'free')).toBe(true); // また頼める
    expect(now.right).toBe('次の候補に入れかわった');
    expect(a.rows.filter((r) => r.key !== row.key).map((r) => r.cards.map(place))).toEqual(s.rows.filter((r) => r.key !== row.key).map((r) => r.cards.map(place))); // ほかの行はそのまま
  }
});

// 保留：札はその場に「もう一度頼める」で残り、また選んで頼める
sized('offer hold', async (t) => {
  const { browser } = t;
  const [id] = await toOffer(t, 'held');
  const s = await read(browser);
  await browser.locator(card(id)).click();
  await browser.locator(PRIMARY).click();
  expect(await waitList(browser)).toBe(true);
  const a = await read(browser);
  expectList(a);
  expect([cardOf(a, id).state, place(cardOf(a, id))]).toEqual(['held', place(cardOf(s, id))]);
  await waitGuard(browser);
  await browser.locator(card(id)).click();
  const p = await read(browser);
  expectList(p);
  expect([cardOf(p, id).picked, p.primary.startsWith('選んだ1組に頼む')]).toEqual([true, true]);
  await browser.locator(PRIMARY).click();
  expect(await waitList(browser)).toBe(true);
  const b = await read(browser);
  expect(b.events.map((x) => x.id)).toEqual([id]);
});

// くわしくのシートで提示を替えて頼む：提示ごとの額と断られる確率が見え、閉じると札と主ボタンがその提示の数になり、その提示で頼む
sized('offer sheet fee', async (t) => {
  const { browser } = t;
  const [id] = await toOffer(t, 'two');
  const s = await read(browser);
  const terms = await browser.evaluate((x) => {
    const D = globalThis.Dopa;
    const o = D.engine.view(D.ui.app.state).offer;
    const c = o.rows.flatMap((r) => r.cards).find((y) => y.singerId === x);
    return o.fees.map((f) => ({ key: f.key, label: f.label, p: c.refusal[f.key].pLabel, amount: D.ui.fmt.money(c.refusal[f.key].amount), after: D.ui.fmt.money(c.refusal[f.key].leftAfter) }));
  }, id);
  expect(terms.length).toBe(3);
  await browser.locator(card(id)).click();
  await browser.locator('.offer .bk-more').click();
  const seen = (sel) => browser.evaluate((q) => { const el = document.querySelector(q); if (!el) return null; const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) ? el.textContent : null; }, sel);
  expect(await browser.evaluate(() => globalThis.Dopa.ui.singerInfo.openId())).toBe(id);
  const fee = (key) => `.sg-sheet-wrap .of-feebtn[data-fee="${key}"]`;
  for (const f of terms) expect(await seen(fee(f.key))).toBe(`${f.label}${f.amount}断られる ${f.p}`);
  for (const f of [...terms].reverse()) {
    await browser.locator(fee(f.key)).click();
    expect(await browser.evaluate((q) => [...document.querySelectorAll('.sg-sheet-wrap .of-feebtn[aria-pressed="true"]')].map((b) => b.getAttribute('data-fee')))).toEqual([f.key]);
    expect(await browser.evaluate(() => [document.querySelector('.of-after-num').textContent, document.querySelector('.of-why-p').textContent])).toEqual([f.after, f.p]);
  }
  const f = terms.find((x) => x.key === 'high');
  await browser.locator(fee('high')).click();
  await browser.locator('.sg-sheet-wrap [data-close]').click();
  await browser.evaluate(async () => { const ui = globalThis.Dopa.ui; while (performance.now() < ui.singerInfo.closedAt() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10)); });
  const p = await read(browser);
  expectList(p);
  expect([p.state === s.state, cardOf(p, id).fee, cardOf(p, id).big, cardOf(p, id).sub, cardOf(p, id).marks[0]]).toEqual([true, 'high', f.p, f.amount, f.label]);
  expect(p.primary).toContain(f.amount);
  await browser.locator(PRIMARY).click();
  expect(await waitList(browser)).toBe(true);
  const a = await read(browser);
  expect(a.events.map((x) => [x.id, x.fee])).toEqual([[id, 'high']]);
  expect(a.leftText).toBe(a.events[0].answer === 'accept' ? f.after : s.leftText);
});

// 選んでいる途中でも「おまかせ」で残りを全部埋められる
sized('offer auto beside', async (t) => {
  const { browser } = t;
  const [id] = await toOffer(t, 'two');
  await browser.locator(card(id)).click();
  await browser.locator('.offer .of-auto[data-auto]').click();
  expect(await waitList(browser)).toBe(true);
  const a = await read(browser);
  const [n, need] = a.count.replace('組', '').split('／').map(Number);
  expect(n).toBe(need);
  expect(a.engine.every((r) => !!r.filledBy)).toBe(true);
  expect(a.rows.every((r) => r.cards.filter((c) => c.state === 'cast').length === 1 && r.cards.every((c) => c.off))).toBe(true); // どの行も1人決まり、もう押せない
});

// 途中で押す：頼んだ直後の二度押しでは飛ばさない。落ち着いて押すと残りの返事が全部出る（頼み直しにはならない）。続きの二度押しは効かない
sized('offer skip', async (t) => {
  const { browser } = t;
  const ids = await toOffer(t, 'two');
  const s = await read(browser);
  for (const id of ids) await browser.locator(card(id)).click();
  await browser.emulateMedia({ reducedMotion: 'no-preference' });
  const p = await browser.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, PRIMARY);
  const tap = async () => { await browser.mouse.down(); await browser.mouse.up(); };
  await browser.evaluate(() => {
    window.__taps = [];
    document.addEventListener('click', (e) => { const st = globalThis.Dopa.ui.offerRun.state(); window.__taps.push({ at: e.timeStamp, real: e.isTrusted && e.detail > 0, spinAt: st && st.at, doneAt: globalThis.Dopa.ui.offerRun.doneAt(), on: (e.target.closest('button') || { textContent: 'ほか' }).textContent }); }, true);
  });
  await browser.mouse.move(p.x, p.y);
  await tap();
  await new Promise((r) => setTimeout(r, DOUBLE_GAP));
  await tap();
  const st = await browser.evaluate(() => [globalThis.Dopa.ui.offerRun.state(), JSON.stringify(globalThis.Dopa.ui.app.state), globalThis.Dopa.ui.notice.tapGuardMs, window.__taps]);
  expect(st[0].mode).toBe('spin'); // 二度押しの2回目では飛ばない
  expect([st[3][1].on, st[3][1].real]).toEqual(['返事を全部見る', true]);
  expect(st[3][1].at - st[3][1].spinAt).toBeLessThan(st[2]);
  await waitGuard(browser);
  await tap();
  await new Promise((r) => setTimeout(r, DOUBLE_GAP));
  await tap(); // 返事が出た画面の、同じ場所の主ボタン（おまかせで残りを埋める）に当たっても、頼まない
  const a = await read(browser);
  const taps = await browser.evaluate(() => window.__taps);
  await browser.emulateMedia({ reducedMotion: 'reduce' });
  expectList(a); // すぐ全部の返事が出ている
  expect(a.state === st[1]).toBe(true); // 押したことで、エンジンには何も出ていない
  expect(a.events.map((x) => [x.id, x.answer]).sort()).toEqual([[ids[0], 'decline'], [ids[1], 'accept']].sort());
  expect(taps.length).toBe(4);
  expect(taps[3].on).toMatch(/^おまかせ/);
  expect(taps[3].at - taps[3].doneAt).toBeLessThan(st[2]);
  expect(rowOf(a, ids[0]).cards.map(place)).toEqual(rowOf(s, ids[0]).cards.map(place));
});

// どの年・どの状態でも、1行の札は3枚まで（ユーザーの決定。画面の札を数える）。始めと、1人ずつ頼んでいった途中の全部で見る。
// ふつうの2行は、行の箱を送らずに見える
test('offer three cards', async ({ app, browser }) => {
  const net = await guard(browser);
  await app.open(`${PAGE}?seed=1`);
  await waitReady(browser);
  const r = await browser.evaluate((max) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    document.querySelector('#app[data-screen="title"] [data-primary]').click();
    const out = { years: 0, seen: 0, bad: [], counts: {} };
    const look = (at) => {
      ui.app.events = [];
      ui.route();
      out.seen++;
      const rows = [...document.querySelectorAll('.offer [data-row]')];
      const v = E.view(ui.app.state);
      const all = [];
      for (const row of rows) {
        const cards = [...row.querySelectorAll('button[data-singer]')];
        cards.forEach((c) => all.push(c.getAttribute('data-singer')));
        const boxes = cards.map((c) => c.getBoundingClientRect());
        out.counts[cards.length] = (out.counts[cards.length] || 0) + 1;
        if (cards.length < 1 || cards.length > max || new Set(boxes.map((b) => Math.round(b.top))).size !== 1 || new Set(boxes.map((b) => Math.round(b.left))).size !== cards.length) out.bad.push(`${at} ${row.getAttribute('data-row')}：札 ${cards.length} 枚`);
        const er = v.offer.rows.find((x) => x.key === row.getAttribute('data-row'));
        if (!er.filledBy && !cards.some((c) => !c.disabled)) out.bad.push(`${at} ${row.getAttribute('data-row')}：頼める札がない`);
      }
      if (rows.length !== v.offer.rows.length) out.bad.push(`${at}：行が ${rows.length}`);
      if (new Set(all).size !== all.length) out.bad.push(`${at}：同じ歌手が2つの札にいる`);
      const box = document.querySelector('.offer .bk-rows');
      if (rows.length <= 2 && box.scrollHeight > box.clientHeight + 1) out.bad.push(`${at}：2行なのに送る（${box.scrollHeight}／${box.clientHeight}）`);
    };
    for (let seed = 1; seed <= 20; seed++) {
      if (seed > 1) ui.startGame(seed);
      for (let year = 1; year <= 3; year++) {
        if (!ui.drive((v, s) => s.year === year && s.phase === 'offer' && v.offer.count === s.bookings.length)) break;
        out.years++;
        look(`seed ${seed} ${year}年目`);
        for (let n = 1; n < 12; n++) {
          const a = E.actions(ui.app.state).filter((x) => x.type === 'offer' && x.fee === 'standard');
          if (!a.length) break;
          ui.act(a[(n * 7 + seed) % a.length]);
          look(`seed ${seed} ${year}年目 ${n}人のあと`);
        }
      }
    }
    return out;
  }, CARDS);
  expect([r.years > 40, r.seen > 120]).toEqual([true, true]);
  expect(r.bad).toEqual([]);
  expect([...await browser.evaluate(() => window.__dopaProblems), ...net]).toEqual([]);
});
