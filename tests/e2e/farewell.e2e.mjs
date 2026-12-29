// 【動き】引退宣言・ラストステージ・活動自粛（画面 year・offer・trouble・order・show・result。T-705・T-706・T-712。企画書16.5・16.7、
// D-082・D-083、docs/backlog.md「T-712 の完了条件」の1〜5。持ち主：e2e）
// - 知らせの箱（.y-mid）は年の進行を止めずに出て、触らなければ自分で消える。出た直後のタップでは閉じず、進みもしない。
//   同じ1歩でイベントが開いたら、箱 → イベントの知らせ → その画面の順
// - 打診（T-738）：頼める引退の歌手は必ず札に出る。くわしく見るシートで「特別な上乗せ」「無理な演出」を選べ、閉じて主ボタンで頼む。
//   無理な演出は、代金が戻らないことと大トリの調整費が頼む前に見える。二度押しで2回払わない・次の画面まで進まない。
//   活動自粛の歌手・ほかの場で引退する歌手は、札に出ない（頼めない）
// - 降板の画面が活動自粛でも開き、枠を詰める・代役のどちらでも先へ進める。引退を宣言した歌手でも、ラストステージの印を出さない
// - 曲順がはじめから調整ありの年：理由・調整費・返す相手の名前が見え、「約束に戻す」→「大トリへ」1タップでもとに戻る。連打では決まらない。
//   見せた額だけ払い、見せた上乗せが本番に出る
// - 本番の札・一覧・番組の札と、結果の「ラストステージ」の欄が view と合う。名簿の歌手の名前が切れない（一覧は幅360以上）
//
// 場面は、遊ぶ起動（本物のタイマーで動く）を ui.drive（見本と同じ決まった進め方）で進め、前提を満たすシードを順に探して作る。
// 押すのは全部 locator.click() か browser.mouse（本物の入力。守りは click の detail で見分けるので、式の click() では確かめられない）。
// どの場面でも、画面の共通の自己テスト（横スクロール・はみ出し・名前・1行の字・タップの大きさ・字の大きさ）を、本物の場面のまま回す
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, SHORT_VIEWPORT, guard, logSeed, waitReady } from './support.mjs';

const DOUBLE_GAP = 100; // 指の二度押しの間（ミリ秒）
const LATE = 700; // 待ちが予定より遅れてよいミリ秒（notice.e2e.mjs と同じ幅）
const EARLY = 5; // 予定より早くてよいミリ秒（タイマーの丸め）
const YEARS = 3; // 探すのは何年目まで（引退のうわさは2年目の始めから立つ）
const TRIES = 200; // 探すシードの数
// 探し始めるシード。まれな場面は、起きるシードの近くから始める（乱数の道が変わったら、続きのシードから見つける）
const FROM = {
  midFree: 1, midLast: 1, midAway: 1, midSuspend: 1, midTwo: 1, midEvent: 60,
  special: 1, stage: 1, stageFull: 1,
  shrink: 1, substitute: 1, lostStage: 660,
  pushed: 10, same: 10, showLast: 1, showFit: 350, showNone: 1,
};
const COMMON = ['横スクロールなし', '縦に1画面に収まる', 'はみ出しなし', '名前が1行で枠に収まる', '1行の文字が折れていない', 'いちばん下のボタンが主ボタン（V1）', 'タップ領域が最小値以上', '文字が最小の大きさ以上（U6）'];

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

// 「はじめる」から始め、want の場面（1〜YEARS 年目）まで進めてその画面を出す。前提を満たさなければ次のシードへ。
// 前提に書くのは場面の条件だけ。確かめる中身（いくら払う、だれが先頭か、など）は書かない
async function playTo({ app, browser, label }, want) {
  await app.open(`${PAGE}?seed=${FROM[want]}`);
  await waitReady(browser);
  const at = await browser.evaluate(([w, from, tries, years]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click();
    const singer = (v, id) => v.singers.find((x) => x.id === id);
    // 次の1歩（advance）で起きる、年の途中の知らせと、開くイベント
    const mid = (ok) => (v, s) => {
      if (s.phase !== 'year') return false;
      const r = E.apply(s, E.actions(s)[0]);
      const ev = r.events;
      const items = ev.filter((e) => e.type === 'retireAnnounced' || (e.type === 'suspended' && e.before));
      return items.length > 0 && ok(items, ev.find((e) => e.type === 'eventOpened') || null, r.state);
    };
    // calm：その次の1歩では知らせが起きない（続けて起きる年は、箱が消えずに次の知らせに替わる）
    const calm = (s) => s.phase === 'year' && !E.apply(s, E.actions(s)[0]).events.some((e) => e.type === 'retireAnnounced' || (e.type === 'suspended' && e.before));
    const one = (type, ok) => mid((items, open, next) => items.length === 1 && !open && items[0].type === type && ok(items[0]) && calm(next));
    const retiree = (v) => v.offer.rows.flatMap((r) => r.cards).find((r) => r.farewellStage && !r.farewellStage.over && r.displaces);
    const offer = (ok) => (v, s) => s.phase === 'offer' && v.offer.count === s.bookings.length && ok(v, s);
    const pushed = (v) => {
      const o = v.order;
      const g = o.slots[o.ootoriIndex];
      const back = g.lastStage && !g.booked && o.adjust.find((a) => a.slot === g.slotKey);
      // 約束の大トリが今年の話題なら、戻したあとの1タップの勧めは「トリへ」になる（大トリへ動かすより得）ので除く
      return !!back && o.leftAfterAdjust >= 0 && !singer(v, back.singerId).lastStage && !singer(v, back.singerId).surged;
    };
    const suspended = (ok) => (v, s) => s.phase === 'trouble' && v.trouble.kind === 'suspension' && ok(v, singer(v, v.trouble.singerId));
    const scene = {
      midFree: one('retireAnnounced', (e) => !e.lastStage && !e.away),
      midLast: one('retireAnnounced', (e) => e.lastStage),
      midAway: one('retireAnnounced', (e) => e.away),
      midSuspend: one('suspended', () => true),
      midTwo: mid((items, open) => items.length === 2 && !open),
      midEvent: mid((items, open) => items.length === 1 && !!open && open.key === 'offer'),
      special: offer((v) => !!retiree(v)),
      stage: offer((v) => !!retiree(v)),
      stageFull: offer((v) => !!retiree(v) && v.budget.left >= 4),
      shrink: suspended((v, s) => !!s.booked),
      substitute: suspended((v, s) => !!s.booked && v.trouble.candidates.length > 0),
      lostStage: suspended((v, s) => s.lastStage),
      pushed: (v, s) => s.phase === 'order' && pushed(v),
      // 決めたあと、本番まで曲順も今年の話題も変わらない年（本番の数と比べるため）
      same: (v, s) => {
        if (s.phase !== 'order' || !pushed(v)) return false;
        const key = (x) => JSON.stringify([x.slots.map((y) => [y.singerId, y.surgedBoost > 0])]);
        let t = E.apply(s, { type: 'proceed' }).state;
        for (let i = 0; i < 60 && t.phase !== 'show'; i++) {
          if (t.phase !== 'year') return false;
          t = E.apply(t, E.actions(t)[0]).state;
        }
        return t.phase === 'show' && key(E.view(t).show) === key(v.order);
      },
      showLast: (v, s) => s.phase === 'show' && v.show.slots.some((x, i) => x.lastStage && i === v.show.index && i < v.show.total - 1 && !(v.show.featureFit && i === v.show.featureIndex)),
      showFit: (v, s) => s.phase === 'show' && v.show.featureFit && v.show.index === v.show.featureIndex && v.show.slots[v.show.featureIndex].lastStage,
      showNone: (v, s) => s.phase === 'show' && v.show.index === 0 && !v.show.slots.some((x) => x.lastStage),
    }[w];
    let found = false;
    for (let n = 0; n < tries && !found; n++) {
      if (n > 0) ui.startGame(from + n);
      found = ui.drive((v, s) => s.year > years || scene(v, s)) && ui.app.state.year <= years;
    }
    const shown = found && E.view(ui.app.state).show; // 画面を出す前の、次に歌う組
    if (!found) return { error: `${w} の場面になるシードがない（seed ${from} から ${tries} 個）` };
    ui.app.events = [];
    ui.route();
    // 届いた本物のタップを、画面が受けるかどうかを決める前に記録する
    window.__taps = [];
    document.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      window.__taps.push({
        at: e.timeStamp, real: e.isTrusted && e.detail > 0, phase: ui.app.state.phase,
        on: b ? (b.getAttribute('data-goto') ? '大トリへ' : b.hasAttribute('data-restore') ? '戻す' : b.hasAttribute('data-primary') ? '主' : b.className) : e.target.closest('.y-mid') ? '箱' : e.target.closest('.y-flash') ? '知らせ' : 'ほか',
      });
    }, true);
    return { seed: ui.app.seed, year: ui.app.state.year, still: !!ui.still, height: innerHeight, index: shown ? shown.index : null };
  }, [want, FROM[want], TRIES, YEARS]);
  expect(at.error).toBeUndefined();
  logSeed(`${label}（${want}、${at.year}年目）`, FROM[want], at.seed);
  expect(at.still).toBe(false);
  return at;
}

// 画面の共通の自己テストを、いまの場面のまま回す（見本ではない場面でも崩れていない）
async function expectFits(browser) {
  const bad = await browser.evaluate((names) => {
    const ui = globalThis.Dopa.ui;
    const ctx = { screen: ui.app.screen, root: document.getElementById('app'), params: {} };
    const list = ui.selfTests.filter((t) => names.includes(t.name) && !t.screen);
    if (list.length !== names.length) return [`共通の自己テストが ${list.length} 件しかない`];
    const out = [];
    for (const t of list) {
      const r = t.fn(ctx);
      if (!(r === true || (r && r.ok))) out.push(`${t.name}：${typeof r === 'string' ? r : r && r.detail}`);
    }
    return out;
  }, COMMON);
  expect.soft(bad).toEqual([]); // 崩れがあっても、続きの動きまで確かめる（テストは不合格になる）
}

const waitMs = (ms) => new Promise((r) => setTimeout(r, ms));
const guardMs = (browser) => browser.evaluate(() => globalThis.Dopa.ui.notice.tapGuardMs);
const stateOf = (browser) => browser.evaluate(() => JSON.stringify(globalThis.Dopa.ui.app.state));
const screenOf = (browser) => browser.evaluate(() => [document.getElementById('app').getAttribute('data-screen'), globalThis.Dopa.ui.app.state.phase]);
// sel の、目に見えている（画面の中にあり、ほかのものに隠れていない）字。見えていなければ null
const seen = (browser, sel) => browser.evaluate((q) => {
  const el = document.querySelector(q);
  if (!el || !el.getClientRects().length) return null;
  const r = el.getBoundingClientRect();
  return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) ? el.textContent : null;
}, sel);

// sel の真ん中を、二度押しの間で n 回押す（マウスは動かさない。2回目からは、そのとき同じ場所にあるものに当たる）。
// 返すのは届いたタップ（押せない形のボタンに当たったものは、ブラウザが click を出さないので入らない。何に当たったかは呼ぶ側で見る）
async function tapTimes(browser, sel, n) {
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
  const { taps, end } = await browser.evaluate(() => ({ taps: window.__taps.slice(), end: performance.now() }));
  expect(taps.length).toBeGreaterThan(0);
  expect(taps.every((t) => t.real)).toBe(true); // 本物の入力で届いている
  expect(end - taps[0].at).toBeLessThan(await guardMs(browser)); // 守りの長さのうちに押し終えている（ここが外れたら、守りを確かめたことにならない）
  return taps;
}

// ---- 年の進行の知らせの箱 ----

// 箱が出るまで待って、中身を読む
async function waitMid(browser) {
  const b = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const day0 = ui.app.state.day;
    const lim = performance.now() + 6000;
    while (!document.querySelector('.y-mid') && performance.now() < lim) await new Promise((r) => setTimeout(r, 10));
    const box = document.querySelector('.y-mid');
    if (!box) return { error: '6 秒待っても知らせの箱が出ない' };
    const v = globalThis.Dopa.engine.view(ui.app.state);
    const ys = ui.yearRun.state();
    const t = globalThis.Dopa.config.timing;
    const r = box.getBoundingClientRect();
    const eventsOf = ui.app.events.filter((e) => e.type === 'retireAnnounced' || (e.type === 'suspended' && e.before));
    return {
      day0,
      day: ui.app.state.day,
      at: ys.mid && ys.mid.shownAt,
      queued: ys.mid && ys.mid.queued,
      items: [...box.querySelectorAll('.y-mid-item')].map((x) => ({
        kind: x.getAttribute('data-mid-kind'), singer: x.getAttribute('data-mid-singer'),
        label: x.querySelector('.y-mid-label').textContent, name: x.querySelector('.y-mid-name').textContent, text: x.querySelector('.y-mid-text').textContent,
        cut: x.querySelector('.y-mid-name').scrollWidth > x.querySelector('.y-mid-name').clientWidth,
      })),
      want: eventsOf.map((e) => ({ type: e.type, singer: e.singerId, name: v.singers.find((x) => x.id === e.singerId).name, lastStage: !!e.lastStage, away: !!e.away })),
      feed: [...document.querySelectorAll('.feed-line[data-alert]')].length,
      seen: box.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) && r.top >= 0 && r.bottom <= innerHeight,
      flash: !!document.querySelector('.y-flash'),
      paused: ys.paused,
      ticking: ys.ticking,
      hold: t.noticeHold * 1000,
      step: t[v.period.key] * 1000,
    };
  });
  expect(b.error).toBeUndefined();
  expect(b.day).toBeGreaterThan(b.day0);
  expect([b.seen, b.flash, b.paused, b.ticking]).toEqual([true, false, false, true]); // 箱が見えていて、年の進行は止まっていない
  expect(b.feed).toBeGreaterThan(0); // 履歴にも目立つ行がある
  // だれの、何の知らせか
  expect(b.items.map((x) => [x.kind, x.singer, x.name, x.cut])).toEqual(b.want.map((x) => [x.type === 'suspended' ? 'suspend' : 'retire', x.singer, x.name, false]));
  b.items.forEach((x, i) => {
    const w = b.want[i];
    expect(x.label).toBe(w.type === 'suspended' ? '活動自粛' : '引退宣言');
    expect(x.text).toContain(w.type === 'suspended' ? '今年は出られない' : w.lastStage ? 'この番組がラストステージ' : w.away ? 'ほかの場で最後' : '打診で頼める');
  });
  return b;
}

// 箱が消えるまでを 10ms ごとに見る。返すのは、消えるまでの長さ（箱を出した時刻から）、そのあいだの日の動き、消えたあとの様子
const watchMid = (browser, limit) => browser.evaluate(async (ms) => {
  const ui = globalThis.Dopa.ui;
  const day0 = ui.app.state.day;
  const at = ui.yearRun.state().mid.shownAt;
  const lim = performance.now() + ms;
  let moved = false;
  while (document.querySelector('.y-mid') && performance.now() < lim) {
    if (ui.app.state.day !== day0) moved = true;
    await new Promise((r) => setTimeout(r, 10));
  }
  const len = Math.round(performance.now() - at);
  const gone = !document.querySelector('.y-mid');
  const flash = ui.yearRun.state().flash;
  const after = { screen: document.getElementById('app').getAttribute('data-screen'), day: ui.app.state.day, flash: flash && flash.key };
  // そのあとも、触らずに進む
  const end = performance.now() + 5000;
  while (ui.app.state.day === after.day && ui.app.state.phase === 'year' && performance.now() < end) await new Promise((r) => setTimeout(r, 10));
  return { len, gone, moved, day0, after, goesOn: ui.app.state.day !== after.day || ui.app.state.phase !== 'year', paused: ui.yearRun.state().paused };
}, limit);

// 触らない：止まらずに出て、読めるだけ待ってから自分で消え、年の進行が続く
for (const [name, want] of [['farewell notice retire', 'midFree'], ['farewell notice suspend', 'midSuspend']]) {
  sized(name, async (t) => {
    const { browser } = t;
    await playTo(t, want);
    const b = await waitMid(browser);
    expect([b.items.length, b.queued]).toEqual([1, null]);
    await expectFits(browser);
    const r = await watchMid(browser, 8000);
    const want2 = Math.max(b.hold, b.step);
    expect([r.gone, r.moved]).toEqual([true, false]);
    expect(r.len).toBeGreaterThanOrEqual(want2 - EARLY);
    expect(r.len).toBeLessThanOrEqual(want2 + LATE);
    expect(r.after.day).toBeGreaterThan(r.day0); // 消えたのは次の1歩
    expect([r.goesOn, r.paused]).toEqual([true, false]);
  });
}

// ほかの中身（この番組がラストステージ・ほかの場で引退・1歩で2つ）でも、箱が画面に収まり、だれの何かが分かる
sized('farewell notice words', async (t) => {
  for (const want of ['midLast', 'midAway', 'midTwo']) {
    await playTo(t, want);
    const b = await waitMid(t.browser);
    expect(b.items.length).toBe(want === 'midTwo' ? 2 : 1);
    await expectFits(t.browser);
  }
});

// 出た直後の二度押しでは閉じず、何も進まない。守りが明けて押せばすぐ閉じる（それだけで日は進まない）
sized('farewell notice tap', async (t) => {
  const { browser } = t;
  await playTo(t, 'midFree');
  const b = await waitMid(browser);
  const state = await stateOf(browser);
  const taps = await tapTimes(browser, '.y-mid', 2);
  expect(taps.map((x) => x.on)).toEqual(['箱', '箱']);
  const guardLen = await guardMs(browser);
  for (const x of taps) {
    expect(x.at).toBeGreaterThanOrEqual(b.at);
    expect(x.at - b.at).toBeLessThan(guardLen); // どちらも守りのうちに届いた（ここが外れたら、守りを確かめたことにならない）
  }
  expect(await seen(browser, '.y-mid') === null).toBe(false);
  expect(await stateOf(browser) === state).toBe(true);
  await browser.evaluate(async ([at, ms]) => { while (performance.now() < at + ms + 10) await new Promise((r) => setTimeout(r, 10)); }, [b.at, guardLen]);
  await browser.locator('.y-mid').click();
  const r = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const s = { box: !!document.querySelector('.y-mid'), state: JSON.stringify(ui.app.state), screen: ui.app.screen, ticking: ui.yearRun.state().ticking, paused: ui.yearRun.state().paused, wait: ui.yearRun.state().wait };
    const day = ui.app.state.day;
    const t0 = performance.now();
    while (ui.app.state.day === day && performance.now() < t0 + 5000) await new Promise((q) => setTimeout(q, 10));
    return { ...s, moved: ui.app.state.day > day };
  });
  expect([r.box, r.screen, r.ticking, r.paused, r.moved]).toEqual([false, 'year', true, false, true]);
  expect(r.state === state).toBe(true);
  expect(r.wait).toBe(b.step); // 知らせのない1歩の待ちに戻る
});

// 次に開く画面を、出た順に並べる（箱 → イベントの知らせ → その画面）
const watchOrder = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  const lim = performance.now() + 9000;
  const log = [];
  const at = ui.yearRun.state().mid.shownAt;
  while (performance.now() < lim) {
    const screen = document.getElementById('app').getAttribute('data-screen');
    const f = document.querySelector('.y-flash');
    const now = screen !== 'year' ? screen : [document.querySelector('.y-mid') ? '箱' : null, f ? '知らせ' : null].filter(Boolean).join('＋') || 'year';
    if (!log.length || log[log.length - 1].now !== now) log.push({ now, ms: Math.round(performance.now() - at) });
    if (screen !== 'year') break;
    await new Promise((r) => setTimeout(r, 10));
  }
  return { log, phase: ui.app.state.phase, sent: ui.app.state.phase === 'offer' ? globalThis.Dopa.engine.view(ui.app.state).offer.last : null };
});

sized('farewell notice then event', async (t) => {
  const { browser } = t;
  // 触らない：箱を読めるだけ出してから、打診の知らせ、打診の画面
  await playTo(t, 'midEvent');
  const b = await waitMid(browser);
  expect(b.queued).toBe('offer');
  await expectFits(browser);
  const r = await watchOrder(browser);
  expect(r.log.map((x) => x.now)).toEqual(['箱', '知らせ', 'offer']);
  expect(r.log[1].ms).toBeGreaterThanOrEqual(b.hold - EARLY);
  expect(r.log[1].ms).toBeLessThanOrEqual(b.hold + LATE);
  expect([r.phase, r.sent]).toEqual(['offer', null]); // 打診は、まだ何もしていない
  // 箱を押すと、すぐ打診の知らせに替わる（知らせも打診も飛ばさない）
  await playTo(t, 'midEvent');
  const c = await waitMid(browser);
  await browser.evaluate(async ([at, ms]) => { while (performance.now() < at + ms + 10) await new Promise((q) => setTimeout(q, 10)); }, [c.at, await guardMs(browser)]);
  const state = await stateOf(browser);
  const order = browser.evaluate(async () => {
    // 押す前から見張る：押したあとの往復のあいだに知らせが消えても、順番を見落とさない
    const ui = globalThis.Dopa.ui;
    const log = [];
    const lim = performance.now() + 9000;
    while (performance.now() < lim) {
      const screen = ui.app.screen;
      const now = screen !== 'year' ? screen : document.querySelector('.y-flash') ? '知らせ' : document.querySelector('.y-mid') ? '箱' : 'year';
      if (log[log.length - 1] !== now) log.push(now);
      if (screen !== 'year') break;
      await new Promise((q) => setTimeout(q, 5));
    }
    return { log, ms: Math.round(performance.now() - window.__taps[0].at) };
  });
  await browser.locator('.y-mid').click();
  const o = await order;
  expect(o.log).toEqual(['箱', '知らせ', 'offer']);
  expect(o.ms).toBeLessThan(c.hold); // 待たずに進んだ
  expect(await stateOf(browser) === state).toBe(true); // 押したことで、エンジンには何も出ていない
});

// 箱が出ているあいだに「止める」：箱もその後のイベントも待つ。「進める」で続きから
sized('farewell notice pause', async (t) => {
  const { browser } = t;
  await playTo(t, 'midEvent');
  const b = await waitMid(browser);
  const state = await stateOf(browser);
  await browser.evaluate(async (ms) => { const at = globalThis.Dopa.ui.yearRun.state().enteredAt; while (performance.now() < at + ms + 10) await new Promise((q) => setTimeout(q, 10)); }, await guardMs(browser));
  await browser.locator('.y-pause').click();
  await waitMs(b.hold + 500);
  expect(await browser.evaluate(() => { const y = globalThis.Dopa.ui.yearRun.state(); return [!!document.querySelector('.y-mid'), !!document.querySelector('.y-flash'), y.paused, y.ticking, y.mid && y.mid.queued]; })).toEqual([true, false, true, false, 'offer']);
  expect(await stateOf(browser) === state).toBe(true);
  await browser.locator('.y-pause').click();
  const r = await watchOrder(browser);
  expect(r.log.map((x) => x.now)).toEqual(['箱', '知らせ', 'offer']);
});

// ---- 打診 ----

// 打診の様子：引退の歌手（頼める札）と、その見込み、予算の行。id を渡すと、その歌手の札
const readOffer = (browser, id = null) => browser.evaluate((who) => {
  const ui = globalThis.Dopa.ui;
  const v = globalThis.Dopa.engine.view(ui.app.state);
  const name = (x) => v.singers.find((y) => y.id === x).name;
  const cards = v.offer ? v.offer.rows.flatMap((r) => r.cards) : [];
  const row = who ? cards.find((r) => r.singerId === who) : cards.find((r) => r.farewellStage && !r.farewellStage.over && r.displaces);
  const m = ui.fmt.money;
  const node = row && document.querySelector(`.offer [data-row] [data-singer="${row.singerId}"]`);
  const seen = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) ? el.textContent : null; };
  const box = document.querySelector('.offer .pk-rows');
  const word = (k) => (node ? node.querySelector(`[data-item="${k}"] .v`).textContent : null);
  return {
    screen: ui.app.screen,
    phase: ui.app.state.phase,
    fits: !!box && box.scrollHeight <= box.clientHeight + 1,
    // 札ごと・提示ごとの、受けたときに払う額（ほかの行の人も、いっしょに頼む）
    amounts: Object.fromEntries(cards.filter((c) => c.refusal).map((c) => [c.singerId, { ...Object.fromEntries(Object.entries(c.refusal).filter(([, x]) => x).map(([k, x]) => [k, x.amount])), ...(c.farewellStage ? { stage: c.farewellStage.fee + c.farewellStage.cost } : {}) }])),
    mode: (document.querySelector('.screen.offer') || { getAttribute: () => null }).getAttribute('data-mode'),
    sheet: ui.singerInfo.openId(),
    left: v.budget.left,
    leftText: (document.querySelector('.offer [data-left]') || {}).textContent ?? null,
    count: v.offer && v.offer.count,
    need: v.offer && v.offer.need,
    lines: v.budget.lines.map((x) => ({ key: x.key, value: x.value, label: x.label })),
    card: node && { mark: seen(node.querySelector('[data-item="retiring"]')), fee: node.getAttribute('data-fee'), cost: word('cost'), reply: word('reply'), answer: (node.querySelector('.pk-slot') || {}).textContent ?? null, pressed: node.getAttribute('aria-pressed'), state: node.getAttribute('data-state') },
    primary: (document.querySelector('.offer [data-primary]') || {}).textContent ?? null,
    row: row && {
      id: row.singerId, name: name(row.singerId), state: row.state,
      special: !row.refusal.farewell ? null : { label: v.offer.farewellFee.label, amount: row.refusal.farewell.amount, text: m(row.refusal.farewell.amount), p: row.refusal.farewell.pLabel, reply: `${Math.round((1 - row.refusal.farewell.p) * 100)}%で受ける` },
      stage: !row.farewellStage ? null : { fee: row.farewellStage.fee, cost: row.farewellStage.cost, feeText: m(row.farewellStage.fee), costText: m(row.farewellStage.cost), sumText: m(Math.round((row.farewellStage.fee + row.farewellStage.cost) * 10) / 10), leftAfter: row.farewellStage.leftAfter, leftText: m(row.farewellStage.leftAfter) },
      push: !row.displaces ? null : { name: name(row.displaces.singerId), cost: m(row.displaces.cost) },
      lastStage: v.singers.find((x) => x.id === row.singerId).lastStage,
    },
    events: ui.app.events.filter((e) => e.type === 'offered').map((e) => ({ id: e.singerId, fee: e.fee, answer: e.answer, stage: !!e.farewellStage })),
  };
}, id);

const FEE = (key) => `.sg-sheet-wrap .of-feebtn[data-fee="${key}"]`;
const ASK = '#app[data-screen="offer"] .screen.offer [data-primary]';
const waitList = (browser) => browser.evaluate(async () => {
  const lim = performance.now() + 5000;
  while (!document.querySelector('.screen.offer[data-mode="list"]') && performance.now() < lim) await new Promise((q) => setTimeout(q, 10));
});

// 引退の歌手の札（顔の隅に「引」が付く。2行が入る大きさなら、送らなくても見える）を押して選び、もう一度押してシートを開く
async function openRetiree(browser) {
  const s = await readOffer(browser);
  expect([s.screen, s.mode, s.sheet]).toEqual(['offer', 'list', null]);
  if (s.fits) expect(s.card.mark).toBe('引退');
  expect(s.card.pressed).toBe('false'); // 特別な頼み方が要る人なので、はじめのおすすめにはならない
  await expectFits(browser);
  const card = `.offer [data-row] [data-singer="${s.row.id}"]`;
  await browser.locator(card).click();
  const p = await readOffer(browser);
  expect([p.card.pressed, p.card.fee, p.card.mark, p.sheet, p.left]).toEqual(['true', 'standard', '引退', null, s.left]);
  await waitChosen(browser);
  await browser.locator(card).click();
  const d = await readOffer(browser);
  expect([d.sheet, d.left]).toEqual([s.row.id, s.left]);
  await expectFits(browser);
  return s;
}
// 札を選んだ直後の二度押しの守り（D-101 (3)）が明けるまで待つ。選んだ札をもう一度押して「くわしく」を開く前に呼ぶ
const waitChosen = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  while (performance.now() < ui.pick.choseAt() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});
// シートを閉じ、閉じた直後の守りが明けるまで待つ
async function closeSheet(browser) {
  await browser.locator('.sg-sheet-wrap [data-close]').click();
  await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    while (performance.now() < ui.singerInfo.closedAt() + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
  });
}

// 頼める引退の歌手は、打診の始めに必ず札に出ている（見落とせば、最後の舞台に出てもらう機会がなくなる）。休み・ほかの場で引退する歌手は、
// どの札にも、声がけ済みの顔にも出ない（「お断り」と言われることも、押せることもない）
sized('farewell offer who is on cards', async ({ app, browser }) => {
  await app.open(`${PAGE}?seed=1`);
  await waitReady(browser);
  const r = { retiring: 0, cannot: 0, bad: [] };
  // 1回の evaluate の時間切れ（30秒）に入るように、10シードずつ
  for (let from = 1; from <= 100; from += 10) {
    const x = await browser.evaluate(lookAtCards, [from, 10, YEARS]);
    r.retiring += x.retiring;
    r.cannot += x.cannot;
    r.bad.push(...x.bad);
  }
  expect([r.retiring > 5, r.cannot > 5, r.retiring, r.cannot]).toEqual([true, true, r.retiring, r.cannot]);
  expect(r.bad).toEqual([]);
});
function lookAtCards([from, count, years]) {
  const ui = globalThis.Dopa.ui;
  const E = globalThis.Dopa.engine;
  const out = { retiring: 0, cannot: 0, bad: [] };
  const go = (s, acts) => (s.phase === 'booking' ? acts.find((a) => a.type === 'proceed') : null); // 出演交渉はおすすめのまま（組を総当たりする AI より速い）
  for (let seed = from; seed < from + count; seed++) {
    ui.startGame(seed);
    for (let year = 2; year <= years; year++) {
      if (!ui.drive((v, s) => s.year === year && s.phase === 'offer' && v.offer.count === s.bookings.length, go)) break;
      const v = E.view(ui.app.state);
      const no = v.singers.filter((x) => x.suspended || x.retireAway);
      const yes = v.singers.filter((x) => x.retiring && !x.booked && !x.suspended && !x.retireAway);
      if (!no.length && !yes.length) continue;
      ui.app.events = [];
      ui.route();
      const can = new Set(E.actions(ui.app.state).map((a) => a.singerId));
      const at = `seed ${seed} ${year}年目`;
      for (const x of yes) {
        out.retiring++;
        const c = document.querySelector(`.offer [data-row] button[data-singer="${x.id}"]:not([disabled])`);
        // 顔の隅の印は「引」。初出場でもこちらが先（D-101 (1)）
        if (!c || !c.querySelector('[data-item="retiring"]')) out.bad.push(`${at}：引退の${x.name}（${x.id}）が札に${c ? '印なしで' : ''}出ていない`);
      }
      for (const x of no) {
        out.cannot++;
        if (document.querySelector(`.offer [data-singer="${x.id}"], .offer [data-info="${x.id}"]`) || can.has(x.id)) out.bad.push(`${at}：頼めない${x.name}（${x.id}）が画面に出ている`);
      }
      if (/断られた/.test(document.querySelector('.screen.offer').textContent)) out.bad.push(`${at}：始めから「断られた」と出ている`);
    }
  }
  return out;
}

// 頼んだあとの [残り, そろった数]：受けた人の、その提示の額だけ減っている
function paidFor(s, a) {
  const yes = a.events.filter((e) => e.answer === 'accept');
  return [Math.round((s.left - yes.reduce((sum, e) => sum + s.amounts[e.id][e.stage ? 'stage' : e.fee], 0)) * 10) / 10, s.count + yes.length];
}

// 特別な上乗せ：額と断られやすさが見え、打診は1回だけ。受けたら見せた額だけ払い、ラストステージになる
sized('farewell offer special', async (t) => {
  const { browser } = t;
  await playTo(t, 'special');
  const s = await openRetiree(browser);
  const { special } = s.row;
  expect(await browser.evaluate((q) => document.querySelector(q).innerText, FEE('farewell'))).toContain(special.text);
  await browser.locator(FEE('farewell')).click();
  expect(await seen(browser, FEE('farewell'))).toContain(special.reply);
  expect(await browser.evaluate(() => document.querySelector('.of-why-p').textContent)).toBe(special.p);
  await expectFits(browser);
  await closeSheet(browser);
  const picked = await readOffer(browser);
  expect([picked.left, picked.events, picked.sheet]).toEqual([s.left, [], null]); // 選んだだけでは頼んでいない
  expect([picked.card.fee, picked.card.cost, picked.card.reply]).toEqual(['farewell', special.text.replace('円', ''), special.reply]); // 札も、選んだ条件の数
  expect(picked.primary.startsWith('出演を頼む')).toBe(true);
  await expectFits(browser);
  await tapTimes(browser, ASK, 2); // 2回目は、回り始めた返事のリールの上
  await waitList(browser);
  const a = await readOffer(browser, s.row.id);
  expect([a.screen, a.phase, a.mode]).toEqual(['offer', 'offer', 'list']);
  const mine = a.events.filter((e) => e.id === s.row.id);
  expect(mine.map((e) => e.fee)).toEqual(['farewell']); // この人に頼んだのは1回
  expect(new Set(a.events.map((e) => e.id)).size).toBe(a.events.length); // ほかの行の人にも、2回は頼んでいない
  expect([a.left, a.count]).toEqual(paidFor(s, a));
  if (mine[0].answer === 'accept') expect([a.row.lastStage, a.card.state, a.card.answer]).toEqual([true, 'cast', '◎出演決定！']);
  await expectFits(browser);
});

// 無理な演出を選んだところ：払うもの2つ・戻らないこと・大トリの調整費と機嫌・残りが、頼む前に見える。返すのは選ぶ前の様子
async function pickStage(browser) {
  const s = await openRetiree(browser);
  await browser.locator(FEE('stage')).click();
  const { stage, push } = s.row;
  expect(await seen(browser, FEE('stage'))).toBe(`無理な演出${stage.feeText.replace('億円', '')}＋${stage.costText}必ず受ける`);
  expect(await seen(browser, '[data-noback]')).toContain('演出の代金は戻らない');
  const note = await seen(browser, '[data-push]');
  expect(note).toContain('大トリ');
  expect(note).toContain(push.name);
  expect(note).toContain(`調整費 ${push.cost}`);
  expect(note).toContain('機嫌も下がる'); // H-074 (3)
  expect(await seen(browser, '.of-after-num')).toBe(stage.leftText);
  await expectFits(browser);
  await closeSheet(browser);
  const p = await readOffer(browser, s.row.id);
  expect([p.left, p.events, p.row.lastStage]).toEqual([s.left, [], false]); // まだ何も払っていない
  expect([p.card.fee, p.card.cost, p.card.reply]).toEqual(['stage', stage.sumText.replace('円', ''), '必ず受ける']);
  expect(p.primary.startsWith('出演を頼む')).toBe(true);
  await expectFits(browser);
  return s;
}
// 1回だけ払って受けている
function expectStaged(a, s) {
  expect([a.screen, a.phase]).toEqual(['offer', 'offer']); // 次の画面まで進んでいない
  expect(a.events.filter((e) => e.id === s.row.id).map((e) => [e.stage, e.answer])).toEqual([[true, 'accept']]);
  expect([a.left, a.count]).toEqual(paidFor(s, a));
  expect(a.lines.filter((x) => x.key === 'farewellStage').map((x) => [x.value, x.label.includes(s.row.name)])).toEqual([[-s.row.stage.cost, true]]);
  expect([a.row.state, a.row.lastStage]).toEqual(['cast', true]);
}

sized('farewell offer stage double tap', async (t) => {
  const { browser } = t;
  await playTo(t, 'stage');
  const s = await pickStage(browser);
  await tapTimes(browser, ASK, 3);
  await waitList(browser);
  const a = await readOffer(browser, s.row.id);
  expectStaged(a, s);
  expect(a.mode).toBe('list');
  await expectFits(browser);
});

// 最後の1組として頼む：受けるとそろって、同じ場所に押せる「先へ進む」が出る。二度押しの続きでは進まず、そろったのを見せる
sized('farewell offer stage fills', async (t) => {
  const { browser } = t;
  await playTo(t, 'stageFull');
  // 引退の歌手のほかで、あと1組になるまで先に頼んでおく（引退の歌手が大トリを約束の歌手から取る前提は変わらない）
  const left = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    for (let i = 0; i < 40; i++) {
      const v = E.view(ui.app.state);
      if (v.offer.count === v.offer.need - 1) break;
      const r = v.offer.rows.filter((x) => !x.filledBy).flatMap((x) => x.cards).find((x) => ['free', 'held'].includes(x.state) && !x.farewellStage && !x.refusal.high.over);
      if (!r) break;
      ui.act({ type: 'offer', singerId: r.singerId, fee: 'high' });
    }
    ui.app.events = [];
    ui.show('offer');
    const v = E.view(ui.app.state);
    return v.offer.need - v.offer.count;
  });
  expect(left).toBe(1);
  const s = await pickStage(browser);
  const taps = await tapTimes(browser, ASK, 3);
  expect(taps.map((x) => x.on)).toEqual(['主', '主', '主']); // 続きのタップは「先へ進む」に当たっている
  await waitList(browser);
  const a = await readOffer(browser, s.row.id);
  expectStaged(a, s);
  expect(a.count).toBe(a.need);
  expect(await seen(browser, ASK)).toMatch(/^先へ進む/);
});

// ---- 出場者の活動自粛 ----

const readTrouble = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  const v = globalThis.Dopa.engine.view(ui.app.state);
  const t = v.trouble;
  const s = v.singers.find((x) => x.id === t.singerId);
  return {
    id: s.id, name: s.name, lastStage: s.lastStage, booked: s.booked, left: v.budget.left, cands: t.candidates.map((c) => ({ id: c.singerId, leftAfter: c.leftAfter })), after: t.countAfterShrink,
    title: document.querySelector('.ev-title, .ev-name, h2').textContent, card: document.querySelector('.tb-card').textContent, screen: document.querySelector('#app .screen').textContent, lost: (document.querySelector('.tb-lost') || {}).textContent ?? null,
    fates: [...document.querySelectorAll('#app [data-fate]')].map((x) => x.getAttribute('data-fate')),
  };
});
const members = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  const s = ui.app.state;
  const v = globalThis.Dopa.engine.view(s);
  return { screen: ui.app.screen, phase: s.phase, left: v.budget.left, cast: s.cast.map((x) => x.singerId ?? x.id ?? x), lines: v.budget.lines.map((x) => ({ key: x.key, value: x.value, label: x.label })) };
});

for (const how of ['shrink', 'substitute']) {
  sized(`farewell suspended ${how}`, async (t) => {
    const { browser } = t;
    await playTo(t, how);
    const s = await readTrouble(browser);
    expect(s.screen).toContain('活動自粛の知らせ');
    expect(s.card).toContain(`${s.name}が週刊誌の報道を受けて活動自粛`);
    expect(s.card).not.toContain('降板');
    expect(await seen(browser, '.tb-lost')).toContain('声がけ料は戻らない');
    await expectFits(browser);
    const before = await members(browser);
    expect(before.cast).toContain(s.id);
    if (how === 'shrink') await browser.locator('#app[data-screen="trouble"] [data-primary]').click();
    else await browser.locator(`.tb-cand[data-singer="${s.cands[0].id}"]`).click();
    const a = await members(browser);
    expect(a.phase).not.toBe('trouble'); // 1タップで片が付き、先へ進む
    expect(a.screen).toBe(a.phase);
    expect(a.cast).not.toContain(s.id);
    expect(a.cast.length).toBe(how === 'shrink' ? s.after : before.cast.length);
    // 声がけ料は戻らず、出演料の残りだけが（払っていれば）戻る
    const paid = (x, key) => x.lines.filter((y) => y.key === key && y.label.includes(s.name)).reduce((n, y) => n + y.value, 0);
    expect(paid(before, 'booking')).toBeLessThan(0);
    expect(paid(a, 'booking')).toBe(paid(before, 'booking'));
    expect(paid(a, 'bookingRest')).toBe(0);
    expect(a.left).toBeCloseTo(how === 'shrink' ? s.left - paid(before, 'bookingRest') : s.cands[0].leftAfter, 6);
    if (how === 'substitute') expect(a.cast).toContain(s.cands[0].id);
    // 本番まで行ける
    expect(await browser.evaluate(() => globalThis.Dopa.ui.drive((v, x) => x.phase === 'show'))).toBe(true);
  });
}

// 引退を宣言した（この番組がラストステージの）歌手が活動自粛になった：ラストステージがなくなると言い、印は活動自粛。あとの画面にも印が残らない
sized('farewell suspended last stage', async (t) => {
  const { browser } = t;
  await playTo(t, 'lostStage');
  const s = await readTrouble(browser);
  expect(s.lastStage).toBe(true); // 手当てを決めるまで、view の印は立ったまま
  expect(await seen(browser, '.tb-lost')).toContain('ラストステージはなくなる');
  expect(s.fates).not.toContain('last');
  await expectFits(browser);
  await browser.locator('.tb-who-btn').click(); // くわしく見るシート
  const sheet = await browser.evaluate(() => { const x = document.querySelector('.sg-sheet'); return { fates: [...x.querySelectorAll('[data-fate]')].map((y) => y.getAttribute('data-fate')), text: x.textContent }; });
  expect(sheet.fates).toEqual(['suspended']);
  expect(sheet.text).toContain('今年は出られない');
  expect(sheet.text).not.toContain('この番組がラストステージ');
  await browser.locator('.sg-sheet-wrap .sg-close').click();
  await waitMs(await guardMs(browser));
  await browser.locator('#app[data-screen="trouble"] [data-primary]').click();
  const rest = await browser.evaluate((id) => {
    const ui = globalThis.Dopa.ui;
    const out = {};
    for (const p of ['order', 'show', 'result']) {
      if (!ui.drive((v, x) => x.phase === p)) return { error: `${p} まで進めない` };
      ui.route();
      const v = globalThis.Dopa.engine.view(ui.app.state);
      const list = p === 'result' ? v.result.lastStage : v[p].slots.map((x) => x.singerId);
      out[p] = [list.includes(id), !!document.querySelector(`[data-singer="${id}"] [data-fate="last"], [data-last-stage="${id}"]`)];
    }
    return out;
  }, s.id);
  expect(rest).toEqual({ order: [false, false], show: [false, false], result: [false, false] });
});

// ---- 曲順：はじめから調整がある年 ----

const readOrder = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  const v = globalThis.Dopa.engine.view(ui.app.state);
  const o = v.order;
  const name = (id) => v.singers.find((x) => x.id === id).name;
  const vis = (sel) => {
    const el = document.querySelector(sel);
    if (!el || !el.getClientRects().length) return null;
    const r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) ? el.textContent : null;
  };
  return {
    screen: ui.app.screen, phase: ui.app.state.phase, left: v.budget.left, asking: ui.orderAsk.on(),
    order: o && {
      ids: o.slots.map((x) => x.singerId), last: o.slots.map((x) => x.lastStageBoost), hot: o.slots.map((x) => x.surgedBoost), adjust: o.adjust, cost: o.adjustCost, after: o.leftAfterAdjust,
      costText: ui.fmt.money(o.adjustCost), afterText: ui.fmt.money(o.leftAfterAdjust), closer: name(o.slots[o.ootoriIndex].singerId), closerBoost: ui.fmt.points(o.slots[o.ootoriIndex].lastStageBoost + o.slots[o.ootoriIndex].surgedBoost),
      movedNames: o.adjust.map((a) => name(a.singerId)), closerId: o.slots[o.ootoriIndex].singerId, closerBooked: o.slots[o.ootoriIndex].booked,
    },
    marks: [...document.querySelectorAll('.od-row')].map((r) => r.querySelectorAll('[data-fate="last"]').length),
    because: vis('.od-because'),
    gain: vis('.od-gain'),
    cost: vis('.od-cost'),
    after: vis('.od-left-after'),
    mood: vis('.od-mood'),
    restore: vis('[data-restore]'),
    goto: vis('[data-goto="ootori"]'),
    primary: vis('#app [data-primary]'),
    paid: v.budget.lines.filter((x) => x.key === 'adjust').map((x) => x.value),
  };
});

// はじめの形：なぜ調整費が出ているか（だれのラストステージか）・額・だれの機嫌が下がるか・大トリをだれに返せるかが、触る前に見える
async function expectPushed(browser, at) {
  const s = await readOrder(browser);
  const o = s.order;
  expect(s.phase).toBe('order');
  expect([s.left, s.paid]).toEqual([s.left, []]); // まだ払っていない
  expect(o.adjust.length).toBe(1);
  expect(o.cost).toBeGreaterThan(0);
  expect(o.closerBooked).toBe(null);
  expect(s.marks).toEqual(o.last.map((x) => (x > 0 ? 1 : 0))); // ラストステージの印は、その歌手の行だけ
  expect(s.gain).toContain(`${o.closer}が大トリ`);
  expect(s.gain).toContain('ラスト');
  expect(s.gain).toContain(o.closerBoost);
  if (at.height >= 740) expect(s.because).toBe(`${o.closer}のラストステージのため`);
  expect([s.cost, s.after]).toEqual([o.costText, o.afterText]);
  expect(s.mood).toContain(o.movedNames[0]);
  expect(s.restore).toBe(`約束に戻す大トリを${o.movedNames[0]}へ`);
  expect(s.primary).toBe(`決めて先へ調整費 ${o.costText}`);
  await expectFits(browser);
  return s;
}
const PRIMARY = '#app[data-screen="order"] [data-primary]';
const waitMoved = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  while (performance.now() < Math.max(ui.orderAsk.movedAt() || 0, ui.orderAsk.at() || 0) + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});

sized('farewell order restore and back', async (t) => {
  const { browser } = t;
  const at = await playTo(t, 'pushed');
  const s = await expectPushed(browser, at);
  await browser.locator('[data-restore]').click();
  const k = await readOrder(browser);
  expect([k.phase, k.order.adjust, k.order.cost, k.order.after]).toEqual(['order', [], 0, s.left]);
  expect(k.order.closer).toBe(s.order.movedNames[0]); // 大トリは、書いてあった歌手に返る
  expect([k.cost, k.restore, k.primary]).toEqual([null, null, '決めて先へ']);
  expect(k.goto).toContain('大トリへ');
  await expectFits(browser);
  await waitMoved(browser);
  await browser.locator('[data-goto="ootori"]').click(); // 1タップで、もとの形
  const b = await readOrder(browser);
  expect(b.order).toEqual(s.order);
  expect([b.because, b.gain, b.cost, b.after, b.mood, b.restore, b.primary]).toEqual([s.because, s.gain, s.cost, s.after, s.mood, s.restore, s.primary]);
});

// 連打：「約束に戻す」「大トリへ」「決めて先へ」のどれを続けて押しても、曲順は決まらず、1回押したのと同じ形
sized('farewell order rapid taps', async (t) => {
  const { browser } = t;
  const at = await playTo(t, 'pushed');
  const s = await expectPushed(browser, at);
  await tapTimes(browser, '[data-restore]', 4);
  const k = await readOrder(browser);
  expect([k.phase, k.order.adjust, k.order.closer, k.asking]).toEqual(['order', [], s.order.movedNames[0], false]);
  await waitMoved(browser);
  await tapTimes(browser, '[data-goto="ootori"]', 4);
  const g = await readOrder(browser);
  expect([g.phase, g.order.ids, g.paid]).toEqual(['order', s.order.ids, []]);
  await waitMoved(browser);
  if (!(await readOrder(browser)).asking) {
    await tapTimes(browser, PRIMARY, 4);
    const p = await readOrder(browser);
    expect([p.phase, p.asking, p.left, p.paid]).toEqual(['order', true, s.left, []]); // 1回目の確かめのまま
  }
});

// 決める：見せた額だけ払い、残りも見せたとおり。本番のラストステージの上乗せも、曲順で見せた数のまま
sized('farewell order decide', async (t) => {
  const { browser } = t;
  const at = await playTo(t, 'same');
  const s = await expectPushed(browser, at);
  await browser.locator(PRIMARY).click();
  const q = await readOrder(browser);
  expect([q.phase, q.asking, q.left, q.primary]).toEqual(['order', true, s.left, `もう一度押す調整費 ${s.order.costText}`]);
  await expectFits(browser);
  await waitMoved(browser);
  await browser.locator(PRIMARY).click();
  const d = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const v = E.view(ui.app.state);
    const out = { phase: ui.app.state.phase, left: v.budget.left, paid: v.budget.lines.filter((x) => x.key === 'adjust').map((x) => x.value) };
    if (!ui.drive((w, x) => x.phase === 'show')) return { ...out, error: '本番まで進めない' };
    const slots = E.view(ui.app.state).show.slots;
    return { ...out, ids: slots.map((x) => x.singerId), last: slots.map((x) => x.lastStageBoost) };
  });
  expect(d.error).toBeUndefined();
  expect([d.phase, d.left, d.paid]).toEqual(['year', s.order.after, [-s.order.cost]]);
  expect([d.ids, d.last]).toEqual([s.order.ids, s.order.last]);
});

// ---- 本番・結果 ----

// 本番の画面の、ラストステージの印（いま歌っている組の札・一覧の行・番組の札）と、view の値
const readShow = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  const sh = globalThis.Dopa.engine.view(ui.app.state).show;
  const v = globalThis.Dopa.engine.view(ui.app.state);
  const card = document.querySelector('.sh-now');
  const at = Number(card.getAttribute('data-singing'));
  const s = sh.slots[at];
  const eff = card.querySelector('[data-effect="lastStage"]');
  const vis = (el) => !!el && el.getClientRects().length > 0;
  return {
    screen: ui.app.screen, at, spin: !!document.querySelector('.show.is-spin'),
    last: s.lastStage,
    // 上乗せの字。上乗せが2つ以上（話題・出演交渉の当たり）重なる組は、1行に入るように「pt」を省く
    boost: [s.lastStageBoost, s.surgedBoost, s.hitBoost].filter(Boolean).length > 1 ? ui.fmt.points(s.lastStageBoost).replace('pt', '') : ui.fmt.points(s.lastStageBoost), name: v.singers.find((x) => x.id === s.singerId).name,
    card: { mark: card.hasAttribute('data-last-stage'), tag: vis(card.querySelector('.sh-now-last')) ? card.querySelector('.sh-now-last').innerText : null, eff: vis(eff) ? eff.innerText : null, name: card.querySelector('.sh-now-name').textContent },
    rows: [...document.querySelectorAll('.sh-row')].map((x) => x.querySelectorAll('[data-fate="last"]').length),
    want: sh.slots.map((x) => (x.lastStage ? 1 : 0)),
    extras: [...document.querySelectorAll('.sh-extras .last')].map((x) => x.textContent),
    names: sh.slots.filter((x) => x.lastStage).map((x) => v.singers.find((y) => y.id === x.singerId).name),
  };
});

// 本番の、at 番目の組の札になるまで待つ（遊ぶ起動では自動で次の組へ進む）
const waitSinging = (browser, at) => browser.evaluate(async (n) => {
  const lim = performance.now() + 12000;
  while (performance.now() < lim) {
    const c = document.querySelector('.sh-now[data-singing]');
    if (c && Number(c.getAttribute('data-singing')) >= n) return Number(c.getAttribute('data-singing'));
    await new Promise((r) => setTimeout(r, 10));
  }
  return null;
}, at);

sized('farewell show and result', async (t) => {
  const { browser } = t;
  const start = await playTo(t, 'showLast');
  expect(await waitSinging(browser, start.index)).toBe(start.index);
  const s = await readShow(browser);
  expect([s.screen, s.last, s.card.mark, s.card.name]).toEqual(['show', true, true, s.name]);
  expect(s.card.tag).toContain('★ラスト');
  expect(s.card.eff.replace(/^ラスト /, '')).toBe(s.boost); // 上乗せの数は show の値
  expect(s.rows).toEqual(s.want);
  expect(s.extras.length).toBe(1);
  for (const n of s.names) expect(s.extras[0]).toContain(n);
  await expectFits(browser);
  // 次の組に移ると、札の印は次の組に合わせて変わる
  expect(await waitSinging(browser, s.at + 1)).toBe(s.at + 1);
  const n = await readShow(browser);
  expect([n.card.mark, n.card.tag !== null, n.card.eff !== null]).toEqual([n.last, n.last, n.last]);
  // 結果の欄
  const r = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    if (!ui.drive((v, x) => x.phase === 'result')) return { error: '結果まで進めない' };
    ui.route();
    const v = globalThis.Dopa.engine.view(ui.app.state);
    return { ids: v.result.lastStage, names: v.result.lastStage.map((id) => v.singers.find((x) => x.id === id).name), rows: [...document.querySelectorAll('[data-block="lastStage"] [data-last-stage]')].map((x) => [x.getAttribute('data-last-stage'), x.querySelector('[data-sname]').textContent]) };
  });
  expect(r.error).toBeUndefined();
  expect(r.ids.length).toBe(s.names.length);
  expect(r.names).toEqual(s.names);
  expect(r.rows).toEqual(r.ids.map((id, i) => [id, r.names[i]]));
  expect(await seen(browser, '[data-block="lastStage"]')).toContain('ラストステージ');
  await expectFits(browser);
});

// イベント枠の効き目も出るラストステージの組：札の1行目に「イベント」「★ラストステージ」「★効く」が並ぶ（字がいちばん多い形）。はみ出さない
sized('farewell show event slot', async (t) => {
  const { browser } = t;
  const start = await playTo(t, 'showFit');
  expect(await waitSinging(browser, start.index)).toBe(start.index);
  const s = await readShow(browser);
  expect([s.last, s.card.mark, s.card.eff.replace(/^ラスト /, '')]).toEqual([true, true, s.boost]);
  expect(await seen(browser, '.sh-now [data-effect="feature"]')).toContain('★');
  await expectFits(browser);
});

// ラストステージの歌手がいない年：本番にも結果にも、印も欄もない
sized('farewell none', async (t) => {
  const { browser } = t;
  await playTo(t, 'showNone');
  expect(await waitSinging(browser, 0)).toBe(0);
  const s = await readShow(browser);
  expect([s.last, s.card.mark, s.card.tag, s.card.eff, s.extras]).toEqual([false, false, null, null, []]);
  expect(s.rows).toEqual(s.want);
  const r = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    if (!ui.drive((v, x) => x.phase === 'result')) return '結果まで進めない';
    ui.route();
    return !!document.querySelector('[data-block="lastStage"], [data-last-stage]');
  });
  expect(r).toBe(false);
});

// ---- 名前が切れない（T-712 の差し戻し (2)(3)） ----
// 約束：名簿の歌手の名前は、幅360以上の本番の一覧と、すべての幅の結果の「ラストステージ」の欄・番組の札で「…」にならず、
// 番組の札では名前の途中で折れない。どれが切れるかは字と印の幅で決まるので、いちばん込み合う年を view の値（名前の長さと印）だけで探す。
// 切れは字の幅（Range）で測る：scrollWidth は1px に丸められ、1px 未満の切れ（それでも「…」になる）を見逃す
const NAME_YEARS = { // 探し始めるシード（FROM と同じ役目）
  lastFit: 1, // ラストステージ＋イベント枠の効き目（どちらも印が付く）で、名前が7字以上
  lastHotFit: 1, // その上に今年の話題も付く（印が3つ）
  threeLast: 80, // ラストステージ3組（番組の札がいちばん長い）。名前を足して17字以上
  threeHot: 45, // 今年の話題3組。同じく17字以上
  resultLast: 1, // 結果の欄に4組以上、うち1組は8字以上
};
const FULL_NAME_W = 360; // 本番の一覧で名前を切らない約束の幅（下限。幅320は切れてよい＝PO の判断。回441）

// threeLast・threeHot のほかは、そのままではとてもまれ（200〜1000個に1つ）で、値やシードの道が変わるたびに見つからなくなるので、近い年の state に
// 印を足して作る（T-726 の回）：lastFit・lastHotFit はイベント枠の効き目が出る7字以上の歌手を、ラストステージ（と今年の話題）にする。
// resultLast は本番に8字以上の歌手がいる年の、名前の長いほうから4組をラストステージにする。作ったあとの view が、ほしい形そのものなのを見る（ok）

// want の年の本番の始まり（resultLast なら結果）まで進める
async function playToNames({ app, browser, label }, want) {
  const from = NAME_YEARS[want];
  await app.open(`${PAGE}?seed=${from}`);
  await waitReady(browser);
  const at = await browser.evaluate(([w, seed0, tries, years]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    document.querySelector('#app[data-screen="title"] [data-primary]').click();
    const nameOf = (v, id) => v.singers.find((x) => x.id === id).name;
    const total = (v, key) => v.show.slots.filter((x) => x[key]).map((x) => nameOf(v, x.singerId));
    const long = (list) => list.length === 3 && list.join('').length >= 17;
    const fit = (v, hot) => {
      const x = v.show.slots[v.show.featureIndex];
      return v.show.featureFit && x.lastStage && (!hot || x.surgedBoost > 0) && nameOf(v, x.singerId).length >= 7;
    };
    const ok = {
      lastFit: (v) => fit(v, false),
      lastHotFit: (v) => fit(v, true),
      threeLast: (v) => long(total(v, 'lastStage')),
      threeHot: (v) => long(total(v, 'surgedBoost')) && !v.show.slots.some((x) => x.lastStage), // 低い画面では番組の札は1段だけで、ラストステージの札が先に出る
      resultLast: (v) => v.result.lastStage.length >= 4 && v.result.lastStage.some((id) => nameOf(v, id).length >= 8),
    }[w];
    // 作る場面：近い年の条件（near）と、足す印（add。state の写しに書く）
    const featured = (v) => v.show.slots[v.show.featureIndex].singerId;
    const nearFit = (v) => v.show.featureFit && nameOf(v, featured(v)).length >= 7;
    const last = (s, ids) => { s.retiring = [...s.retiring.filter((x) => !ids.includes(x.singerId)), ...ids.map((singerId) => ({ singerId, day: 200, lastStage: true, away: false }))]; };
    const made = {
      lastFit: { near: nearFit, add: (v, s) => last(s, [featured(v)]) },
      lastHotFit: { near: nearFit, add: (v, s) => { last(s, [featured(v)]); if (!s.surged.includes(featured(v))) s.surged.push(featured(v)); } },
      resultLast: {
        near: (v) => v.show.slots.some((x) => nameOf(v, x.singerId).length >= 8),
        add: (v, s) => {
          last(s, v.show.slots.map((x) => x.singerId).sort((a, b) => nameOf(v, b).length - nameOf(v, a).length).slice(0, 4));
        },
      },
    }[w];
    const phase = w === 'resultLast' ? 'result' : 'show';
    let found = false;
    for (let n = 0; n < tries && !found; n++) {
      if (n > 0) ui.startGame(seed0 + n);
      found = ui.drive((v, s) => s.year > years || (s.phase === 'show' && (made ? made.near(v) : ok(v)))) && ui.app.state.year <= years;
      if (!found || !made) continue;
      const s = JSON.parse(JSON.stringify(ui.app.state));
      made.add(E.view(s), s);
      ui.app.state = s;
      found = ui.drive((v, x) => x.phase === phase) && ok(E.view(ui.app.state));
    }
    if (!found) return { error: `${w} の年になるシードがない（seed ${seed0} から ${tries} 個）` };
    ui.app.events = [];
    ui.route();
    return { seed: ui.app.seed, year: ui.app.state.year, width: innerWidth, total: phase === 'show' ? E.view(ui.app.state).show.total : null };
  }, [want, from, TRIES, YEARS]);
  expect(at.error).toBeUndefined();
  logSeed(`${label}（${want}、${at.year}年目）`, from, at.seed);
  return at;
}

// いまの画面の sel の名前のうち、「…」になっている・枠（box）からはみ出しているもの。count は見た名前の数
const namesCut = (browser, sel, box) => browser.evaluate(([q, b]) => {
  const all = [...document.querySelectorAll(q)];
  const bad = all.filter((n) => {
    const g = document.createRange();
    g.selectNodeContents(n);
    const t = g.getBoundingClientRect();
    const css = getComputedStyle(n);
    const room = n.getBoundingClientRect().width - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
    const out = n.closest(b).getBoundingClientRect();
    return t.width > room + 0.02 || t.left < out.left || t.right > out.right + 0.02; // 0.02：WebKit の長さの刻み（1/64px）
  }).map((n) => `「${n.textContent}」（${n.closest(b).innerText.replace(/\s+/g, ' ')}）`);
  return { count: all.length, bad };
}, [sel, box]);

// 番組の札（見えているもの）の名前のうち、途中で折れている・札からはみ出して消えているもの
const chipNamesBroken = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  const names = globalThis.Dopa.engine.view(ui.app.state).singers.map((x) => x.name);
  const out = { seen: [], bad: [] };
  for (const chip of document.querySelectorAll('.sh-extras .hot')) {
    if (!chip.getClientRects().length) continue;
    // 「…」になるのは、字が内側の幅（余白を除いた幅）を超えたとき。余白の中まではみ出しただけでも名前は消える
    const css = getComputedStyle(chip);
    const box = chip.getBoundingClientRect();
    const right = box.right - parseFloat(css.paddingRight) - parseFloat(css.borderRightWidth);
    const walk = document.createTreeWalker(chip, NodeFilter.SHOW_TEXT);
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      for (const n of names) {
        const at = t.nodeValue.indexOf(n);
        if (at < 0) continue;
        out.seen.push(n);
        const g = document.createRange();
        g.setStart(t, at);
        g.setEnd(t, at + n.length);
        const q = [...g.getClientRects()];
        if (new Set(q.map((x) => Math.round(x.top))).size !== 1) out.bad.push(`「${n}」が名前の途中で折れている`);
        else if (q.some((x) => x.right > right + 0.02 || x.bottom > box.bottom + 0.02)) out.bad.push(`「${n}」が札に入らず「…」になっている（入る右端 ${Math.round(right - box.left)}px、字の右 ${Math.round(q[q.length - 1].right - box.left)}px）`);
      }
    }
  }
  return out;
});

// 本番の始まりから全員のあとまで、1組ずつ進めて（出来が入ると行の字が増える）、一覧の名前を全部見る
sized('farewell show names', async (t) => {
  const { browser } = t;
  for (const want of ['lastFit', 'lastHotFit', 'threeLast', 'threeHot']) {
    const at = await playToNames(t, want);
    if (at.width < FULL_NAME_W) return; // 幅320では一覧の名前は切れてよい（結果と番組の札は下の2つで見る）
    const bad = [];
    for (let i = 0; i <= at.total; i++) {
      const moved = await browser.evaluate((n) => {
        const ui = globalThis.Dopa.ui;
        const ok = ui.drive((v, s) => s.phase !== 'show' || v.show.index === n) && ui.app.state.phase === 'show';
        ui.app.events = [];
        ui.route();
        return ok;
      }, i);
      expect(moved).toBe(true);
      const r = await namesCut(browser, '.sh-row .sh-row-name', '.sh-row');
      expect(r.count).toBe(at.total);
      bad.push(...r.bad.map((x) => `${i}組のあと：${x}`));
    }
    expect.soft(bad).toEqual([]);
  }
});

// 番組の札：名前が3組並んでも、名前の途中で折れず、うしろの名前も消えない
sized('farewell show chip names', async (t) => {
  for (const [want, key] of [['threeLast', 'lastStage'], ['threeHot', 'surgedBoost']]) {
    await playToNames(t, want);
    const names = await t.browser.evaluate((k) => {
      const v = globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state);
      return v.show.slots.filter((x) => x[k]).map((x) => v.singers.find((y) => y.id === x.singerId).name);
    }, key);
    const r = await chipNamesBroken(t.browser);
    for (const n of names) expect(r.seen).toContain(n); // 札が出ている
    expect.soft(r.bad).toEqual([]);
  }
});

// 結果の「ラストステージ」の欄
sized('farewell result names', async (t) => {
  await playToNames(t, 'resultLast');
  const r = await namesCut(t.browser, '[data-block="lastStage"] [data-sname]', '[data-last-stage]');
  expect(r.count).toBeGreaterThanOrEqual(4);
  expect(r.bad).toEqual([]);
});

// 本物の時計で：出来が決まって行の字が増え、名前を切らないために行が2段になる瞬間も、名前は一度も切れず、いまの組の行は一覧の中に全部見える
sized('farewell show row grows', async (t) => {
  const { app, browser } = t;
  await app.open(`${PAGE}?seed=8`);
  await waitReady(browser);
  await browser.emulateMedia({ reducedMotion: 'no-preference' }); // ふつうの設定（リールが回って止まるまで見る）
  const at = await browser.evaluate(([tries, years]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    document.querySelector('#app[data-screen="title"] [data-primary]').click();
    // 次に歌う組が、話題かラストステージの印つきで、出来がいちばん長い字（伝説の名演）になる
    const next = (v, s) => {
      const x = v.show.slots[v.show.index];
      if (!x || v.show.index < 3 || !(x.surgedBoost || x.lastStage) || v.singers.find((y) => y.id === x.singerId).name.length < 6) return false;
      return E.view(E.apply(s, E.actions(s)[0]).state).show.slots[v.show.index].grade === 'legend';
    };
    let found = false;
    for (let n = 0; n < tries && !found; n++) {
      if (n > 0) ui.startGame(8 + n);
      found = ui.drive((v, s) => s.year > years || (s.phase === 'show' && next(v, s))) && ui.app.state.year <= years;
    }
    if (!found) return { error: '場面になるシードがない' };
    const index = E.view(ui.app.state).show.index;
    ui.app.events = [];
    ui.route();
    window.__rows = { frames: 0, spin: false, legend: false, moved: [], cut: [], hidden: [] };
    const log = window.__rows;
    const look = () => {
      const list = document.querySelector('.sh-list');
      const now = document.querySelector('.sh-now');
      // 大トリの出来が決まると、札は勝ち組の発表に替わる（data-singing がない）。その画面を離れるまで、大トリの行を見続ける
      const singing = !now || !list ? null : now.hasAttribute('data-singing') ? Number(now.getAttribute('data-singing')) : list.children.length - 1;
      if (singing === null || singing > index) { log.done = true; return; }
      log.frames++;
      const box = list.getBoundingClientRect();
      const row = list.querySelector(`[data-index="${index}"]`);
      if (singing === index) {
        if (document.querySelector('.show.is-spin')) log.spin = true;
        else log.legend = !!row.querySelector('.g-legend');
        const r = row.getBoundingClientRect();
        if (r.top < box.top - 0.5 || r.bottom > box.bottom + 0.5) log.hidden.push(`${Math.round(r.top - box.top)}〜${Math.round(r.bottom - box.top)}／${Math.round(box.height)}`);
      }
      for (const n of list.querySelectorAll('.sh-row-name')) {
        const g = document.createRange();
        g.selectNodeContents(n);
        if (g.getBoundingClientRect().width > n.getBoundingClientRect().width + 0.02) log.cut.push(n.textContent);
      }
      requestAnimationFrame(look);
    };
    look();
    return { seed: ui.app.seed, year: ui.app.state.year, width: innerWidth };
  }, [TRIES, YEARS]);
  expect(at.error).toBeUndefined();
  logSeed(`${t.label}（${at.year}年目）`, 8, at.seed);
  const log = await browser.evaluate(async () => {
    const lim = performance.now() + 15000;
    while (!window.__rows.done && performance.now() < lim) await new Promise((r) => setTimeout(r, 50));
    return { ...window.__rows, cut: [...new Set(window.__rows.cut)], hidden: [...new Set(window.__rows.hidden)] };
  });
  expect([log.done, log.spin, log.legend]).toEqual([true, true, true]); // 回って止まるところまで見た
  expect(log.frames).toBeGreaterThan(30);
  if (at.width >= FULL_NAME_W) expect.soft(log.cut).toEqual([]);
  expect(log.hidden).toEqual([]);
});
