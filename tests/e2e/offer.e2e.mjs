// 【動き】歌手の打診（画面 offer。T-719。企画書16.8「秋」・3節、docs/backlog.md「T-719 の完了条件」の1〜5・8・11・12、D-086・D-087。持ち主：e2e）
// - 空いた枠ごとに1行・札は3枚まで。札を押すと選ぶ／外す、1行に1人（別の札を押すと替わる）。主ボタンの組数とギャラは、選んだ札のとおり
// - 「選んだ○組に頼む」→ 返事のリールが札の場所で1人ずつ回る。まだの人の返事・数・残りは、止まるまで出ない
// - 断られた札は、その場に「断られた」で残る（押せない）。その行に頼める歌手がいなくなったら、次の候補に入れかわる
// - 頼んでいない札が替わるのは、引退宣言・急上昇の歌手が控えに戻ったとき・予算に収まる人を出すとき・スポンサーの約束の行に要る人を出すときだけ
//   （企画書16.8。docs/api.md 12.9 の F2〜F4）。
//   残った札は動かない。替わった札の選びは消え、残った札の選びは残る（expectKept、offer swapped card・offer picks after release）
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
// - swap：約束のない2行で、1人目が受けて、その行の急上昇（か引退宣言）の歌手（名前が8字以上）が、ほかの行の2人目の札と入れかわる
// - skipped：スポンサーの約束の行がある打診で、前の行の1人目が受けると、後ろの行の2人目が札から消える（頼む前に消える）
// - release：取り消せる声がけ済みの歌手がいる。返すのは、空いた行ごとの1枚目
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
    const find = (k) => ({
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
      swap: (s, rows, skipped) => {
        for (const row of rows) for (const a of row.cards) {
          const r = ask(s, [a.singerId]);
          if (r.out[0] !== 'accept') continue;
          const v = E.view(r.t);
          const left = v.offer.rows.filter((x) => !x.filledBy);
          const now = left.flatMap((x) => x.cards.map((c) => c.singerId));
          const long = left.some((x) => x.cards.some((c) => !rows.find((y) => y.key === x.key).cards.some((y) => y.singerId === c.singerId) && v.singers.find((y) => y.id === c.singerId).name.length >= 8));
          if (!skipped && !long) continue;
          const out = rows.slice(skipped ? rows.indexOf(row) + 1 : 0).filter((x) => x !== row).flatMap((x) => x.cards).find((c) => !now.includes(c.singerId));
          if (out) return [a.singerId, out.singerId];
        }
        return null;
      },
      release: (s, rows) => (E.view(s).offer.booked.some((b) => b.release) ? rows.map((r) => r.cards[0].singerId) : null),
      skipped: (s, rows) => find('swap')(s, rows, true),
    })[k];
    const need = { skipped: true }[w] || false; // 約束の行があってほしいか
    let ids = null;
    for (let n = 0; n < tries && !ids; n++) {
      if (n > 0) ui.startGame(from + n);
      if (!ui.drive((v, s) => s.year > 1 || s.phase === 'offer') || ui.app.state.year > 1) continue;
      const rows = E.view(ui.app.state).offer.rows;
      if (rows.length < 2 || rows.some((r) => r.demand) !== need) continue;
      ids = find(w)(ui.app.state, rows);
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
    engine: v.offer && v.offer.rows.map((r) => ({ key: r.key, filledBy: r.filledBy, demand: r.demand, cards: r.cards.map((c) => ({ id: c.singerId, state: c.state, first: c.state === 'held' || c.boost !== null || !!(c.refusal && c.refusal.farewell), std: c.refusal && { p: c.refusal.standard.pLabel, amount: ui.fmt.money(c.refusal.standard.amount), tenths: Math.round(c.refusal.standard.amount * 10) } })) })),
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

// 頼む（取り消す）前 s とあと a で、決まっていない行の札の残り方を見る（企画書16.8）。ids は頼んだ歌手。返すのは替わった札の数
// - 残った札（断られた札も）は、同じ行の同じ場所。断られた札・保留の札は消えない
// - 替わって入った札は、どれも訳がある：引退宣言・急上昇（・保留）の歌手が別の札から移った（決まった行から控えに戻った）か、
//   ほかに予算に収まる頼める札がないので、収まる人が入ったか、スポンサーの約束の行に当てはまる人が入った（その行へ移った人のあとに入った）か
// - 札が替わった行だけに「○枚入れかわった」と出る
function expectKept(s, a, ids = []) {
  const eng = (q, id) => q.engine.flatMap((r) => r.cards).find((c) => c.id === id);
  const old = new Set(s.rows.flatMap((r) => r.cards.map((c) => c.id)));
  const open = a.rows.filter((r) => !a.engine.find((e) => e.key === r.key).filledBy);
  const isNew = (r, c) => !s.rows.find((x) => x.key === r.key)?.cards.some((x) => x.id === c.id);
  const tenthsLeft = Math.round(a.left * 10);
  const stayFit = open.some((r) => r.cards.some((c) => !isNew(r, c) && ['free', 'held'].includes(c.state) && eng(a, c.id).std.tenths <= tenthsLeft));
  let changed = 0;
  for (const r of open) {
    const was = s.rows.find((x) => x.key === r.key);
    if (!was) continue; // 取り消して増えた行
    const fresh = r.cards.filter((c) => isNew(r, c));
    const gone = was.cards.filter((c) => !r.cards.some((x) => x.id === c.id));
    expect(r.cards.filter((c) => !fresh.includes(c)).map(place)).toEqual(was.cards.filter((c) => !gone.includes(c)).map(place));
    for (const c of gone) expect([c.id, ids.includes(c.id), c.state]).toEqual([c.id, false, 'free']);
    for (const c of fresh) {
      const moved = eng(a, c.id).first && old.has(c.id);
      const budget = !stayFit && eng(a, c.id).std.tenths <= tenthsLeft;
      const promise = a.engine.some((e) => e.demand && (e.key === r.key || e.cards.some((x) => gone.some((g) => g.id === x.id))));
      expect([c.id, moved || budget || promise]).toEqual([c.id, true]);
    }
    expect(r.right).toBe(!fresh.length ? null : fresh.length < r.cards.length ? `${fresh.length}枚入れかわった` : '次の候補に入れかわった');
    changed += fresh.length;
  }
  return changed;
}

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
  expectKept(s, a, [no, yes]); // 頼んでいない札が替わるのは、訳のあるときだけ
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
      expect(now.cards.map(place)).toEqual(row.cards.map(place)); // だれも受けていないので、控えに戻る人も予算の動きもない＝替わらない
      expect(now.cards.filter((c) => c.state === 'declined').map((c) => c.id).sort()).toEqual(ids.slice(0, i + 1).sort());
      expect(now.right).toBe(null);
      continue;
    }
    expect(now.cards.filter((c) => ids.includes(c.id))).toEqual([]); // 3人とも入れかわった
    expect(now.cards.some((c) => c.state === 'free')).toBe(true); // また頼める
    expect(now.right).toBe('次の候補に入れかわった');
    for (const r of s.rows) if (r.key !== row.key) expect(a.rows.find((x) => x.key === r.key).cards.map(place)).toEqual(r.cards.map(place)); // だれも受けていないので、ほかの行はそのまま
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
  expect(place(cardOf(a, ids[0]))).toEqual(place(cardOf(s, ids[0])));
  expectKept(s, a, ids);
});

// ある歌手が受けると、頼んでいない札が替わるとき。ほかの札は動かず、選びも残らない
// - swap：控えに戻った急上昇（引退宣言）の歌手が、ほかの行の札と入れかわる
// - skipped：約束の行の札が替わり、いっしょに選んでいた2人目が、頼む前に札から消える：2人目には頼まない（頼んだことにもならない）
//   返事のあとに「○○は候補から外れた。まだ頼んでいない」と名前で知らせる（H-077）。回っているあいだは出さない。札は動かない。
//   札を選び直しただけでは札は動かず（高さ640以上では知らせが最後に押した歌手の1行に戻る）、次に頼む・取り消すと消える。1組だけ頼む回（swap）では出ない
// 名前が切れないことも、ふつうの動きの設定で見る（動きを減らす設定だけで見ると、入れかわりの枠の太さを見落とす）
const missedNote = (browser) => browser.evaluate(() => {
  const st = globalThis.Dopa.ui.offerRun.state();
  const n = document.querySelector('.of-missed[data-missed]');
  const info = document.querySelector('.offer .bk-info');
  const out = { spin: !!st && st.mode === 'spin', info: !!info && info.getClientRects().length > 0, exists: !!n, seen: false };
  if (!n || !n.getClientRects().length) return out;
  const b = n.getBoundingClientRect();
  const lines = [...n.children].map((c) => {
    const g = document.createRange();
    g.selectNodeContents(c);
    return g.getBoundingClientRect();
  });
  // 見えている：どの行の真ん中も、ほかのものに隠れず、字が箱と画面に収まる
  out.seen = b.left >= 0 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5 && lines.length === 2
    && lines.every((q) => q.width > 0 && q.left >= b.left && q.right <= b.right && q.top >= b.top - 0.5 && q.bottom <= b.bottom + 0.5 && n.contains(document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2)));
  return { ...out, ids: n.getAttribute('data-missed'), text: n.textContent };
});
// 前 s とあと a の両方にある札の、画面の中の場所（送りも高さも含めて、同じはず）
const spots = (s, a) => a.rows.flatMap((r) => r.cards.filter((c) => cardOf(s, c.id) && rowOf(s, c.id).key === r.key).map((c) => [c.id, ...c.at, c.y]));
sized('offer swapped card', async (t) => {
  const { browser } = t;
  for (const [want, then] of [['swap', null], ['skipped', 'ask'], ['skipped', 'release']]) {
    const [yes, out] = await toOffer(t, want);
    await browser.emulateMedia({ reducedMotion: 'no-preference' });
    const s = await read(browser);
    expectList(s);
    if (want === 'skipped') await browser.locator(card(out)).click();
    await browser.locator(card(yes)).click();
    expect((await read(browser)).primary).toMatch(want === 'skipped' ? /^選んだ2組に頼む/ : /^選んだ1組に頼む/);
    expect((await missedNote(browser)).exists).toBe(false);
    await browser.locator(PRIMARY).click();
    const spin = await missedNote(browser);
    expect([spin.spin, spin.exists]).toEqual([true, false]); // 返事が出る前に、外れたことを見せない
    expect(await waitList(browser)).toBe(true);
    const a = await read(browser);
    const note = await missedNote(browser);
    expectList(a);
    expect(a.events).toEqual([{ id: yes, fee: 'standard', answer: 'accept' }]);
    expect(cardOf(a, out) && rowOf(a, out).key === rowOf(s, out).key).toBeFalsy();
    expect(expectKept(s, a, [yes])).toBeGreaterThan(want === 'swap' ? 0 : -1); // 約束の行では、消えるだけで足りることがある
    expect(a.rows.flatMap((r) => r.cards).filter((c) => c.picked)).toEqual([]);
    expect(a.primary).toMatch(/^おまかせ/);
    const names = await browser.evaluate(() => [...document.querySelectorAll('.offer [data-row] [data-singer] [data-sname]')].map((n) => {
      const g = document.createRange();
      g.selectNodeContents(n);
      const q = g.getBoundingClientRect();
      const b = n.closest('.fitn').getBoundingClientRect(); // 名前を切り取る箱（長い名前は、この幅まで字を詰める）
      return { name: n.textContent, over: b.width < 1 || q.left < b.left - 0.5 || q.right > b.right + 0.5 };
    }));
    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((n) => n.over).map((n) => n.name)).toEqual([]);
    await browser.emulateMedia({ reducedMotion: 'reduce' });
    if (want === 'swap') {
      expect(note.exists).toBe(false); // 1組だけ頼んだ回：頼んでいない札が替わっても、この知らせは出ない
      continue;
    }
    const name = await browser.evaluate((id) => globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state).singers.find((x) => x.id === id).name, out);
    expect([note.seen, note.ids, note.text, note.info]).toEqual([true, out, `${name}は候補から外れた。まだ頼んでいない`, false]);
    expect(spots(s, a).length).toBeGreaterThan(0);
    expect(spots(s, a)).toEqual(spots(a, s)); // 知らせが出ても、札は動かない
    await waitGuard(browser);
    if (then === 'ask') {
      const next = a.rows.flatMap((r) => r.cards).find((c) => !c.off).id;
      await browser.locator(card(next)).click();
      const b = await read(browser);
      expect(cardOf(b, next).picked).toBe(true);
      expect(spots(a, b)).toEqual(a.rows.flatMap((r) => r.cards.map((c) => [c.id, ...c.at, c.y]))); // 札を選んでも、札は動かない
      const [picked, high] = [await missedNote(browser), await browser.evaluate(() => innerHeight >= 640)];
      expect([picked.seen, picked.info]).toEqual([!high, high]);
      await browser.locator(PRIMARY).click();
      expect(await waitList(browser)).toBe(true);
      expect((await read(browser)).events.map((x) => x.id)).toEqual([next]);
    } else {
      const id = await browser.evaluate(() => (globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state).offer.booked.find((b) => b.release) || { singerId: null }).singerId);
      expect(id).not.toBe(null);
      await browser.locator(`.offer [data-booked][data-info="${id}"]`).click();
      const button = `.sg-sheet-wrap [data-release="${id}"][data-confirm]`;
      await browser.locator(button).click();
      await browser.evaluate(async () => { const ui = globalThis.Dopa.ui; while (performance.now() < ui.releaseAsk.at() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10)); });
      await browser.locator(button).click();
      expect(await browser.evaluate((x) => globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state).offer.booked.some((b) => b.singerId === x), id)).toBe(false);
    }
    expect((await missedNote(browser)).exists).toBe(false); // 次に頼む・取り消すと消える
  }
});

// 選んだまま、声がけを取り消す（行が増えて、ほかの札が替わることがある）：残った札の選びは残り、消えた札の選びだけが消える
sized('offer picks after release', async (t) => {
  const { browser } = t;
  const ids = await toOffer(t, 'release');
  for (const id of ids) await browser.locator(card(id)).click();
  const s = await read(browser);
  expectList(s);
  const pickedOf = (q) => q.rows.flatMap((r) => r.cards).filter((c) => c.picked).map((c) => c.id);
  expect(pickedOf(s).sort()).toEqual([...ids].sort());
  const id = await browser.evaluate(() => globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state).offer.booked.find((b) => b.release).singerId);
  await browser.locator(`.offer [data-booked][data-info="${id}"]`).click();
  const button = `.sg-sheet-wrap [data-release="${id}"][data-confirm]`;
  await browser.locator(button).click();
  await browser.evaluate(async () => { const ui = globalThis.Dopa.ui; while (performance.now() < ui.releaseAsk.at() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10)); });
  await browser.locator(button).click();
  const a = await read(browser);
  expectList(a);
  expect(a.rows.length).toBe(s.rows.length + 1);
  expectKept(s, a);
  const stay = ids.filter((x) => rowOf(a, x) && rowOf(a, x).key === rowOf(s, x).key);
  expect(pickedOf(a).sort()).toEqual(stay.sort());
  expect(a.primary).toMatch(stay.length ? new RegExp(`^選んだ${stay.length}組に頼む`) : /^おまかせ/);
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
