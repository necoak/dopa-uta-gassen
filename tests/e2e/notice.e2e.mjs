// 【動き】止まらない知らせと、自分で戻る画面（T-607・T-620。企画書15.3、docs/backlog.md「T-607 の完了条件」の7・「T-620 の完了条件」の7。持ち主：e2e）
// - 知らせだけの画面（予算会議を回したあと＝ui.notice、ニュースの好調＝年の進行の上の知らせ .y-flash[data-flash-hold]）は、
//   触らずに待つと notice.holdSec 秒で年の進行へ戻り、触ればすぐ戻る
// - 年をまたいだ知らせ（.y-news）で年の進行が止まらない（最初の1歩の待ちが max(歩み, noticeHold) 秒に延びるだけ）
// - 打診のそろったあと・ケチ進行で0以上に戻ったあとは年の進行へ、本番の全員のあとは結果の画面へ、同じ仕組みで進む（T-620）。
//   「おまかせで削る」は1回押すだけで0以上に戻る。打診のそろう前・本番の歌っている途中・ケチ進行で0を割っているあいだは待ちが入らず止まる
// - 二度押しの守り（H-065 (1)。T-702）：知らせが出て ui.notice.tapGuardMs までのタップは受けない（主ボタン・好調の知らせも同じ）。
//   受けないのは指・マウスのタップ（click の detail が1以上）だけなので、ページの中の el.click()（detail 0）では確かめられない。
//   押すのは locator.click() か browser.mouse（ブラウザに届く本物の入力。e2e は指を模擬しないのでマウス）にする
//
// 遊ぶ起動（?seed=…。?screen= でも見本でもないので ui.still でなく、本物のタイマーで動く）を開き、タイトルの「はじめる」から始めて、
// 目的の場面の手前まではエンジンを ui.drive（見本と同じ決まった進め方）で進めてから、その画面を出す。乱数はシードで決まる。
// シードの中身（だれが承諾する・いつ不祥事が起きる）を当てにしない：エンジンの乱数の道はタスクごとに変わるので、場面の前提（playTo の
// scenes の ready）を満たすシードを、下のシードから順に探す。前提に書くのは場面の条件だけで、確かめる中身（1回で0以上に戻る、そろう、など）は書かない
// 待ちは本物の時間（動きを減らす設定でも noticeHold は縮まない）。ページの中で画面の目印と Dopa.ui の状態を 10ms ごとに見て測る
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, guard, logSeed, waitReady } from './support.mjs';

const SEED = 11; // 予算会議・打診・本番・結果と、2年目の4月1日の年をまたいだ知らせを探し始めるシード
const BOOM_SEED = 18; // 1年目のスポンサーの好調（news の notice.only）を探し始めるシード
const CUT_SEED = 7; // 1年目のケチ進行を探し始めるシード
const TRIES = 100; // 探すシードの数（1年を進めるのは1つ 20 ミリ秒ほど。好調は約5つに1つ、ケチ進行は約8つに1つのシードで起きる）
const LATE = 700; // 予定より遅れてよいミリ秒（タイマーと 10ms ごとの見回りの遅れ。WebKit・2並列でも収まる幅）
const EARLY = 5; // 予定より早くてよいミリ秒（タイマーの丸め）。測り始めは、画面が待ちを始めた時刻（ui.notice.log・ui.motion.log の startedAt）か、
// 押した瞬間（document の capture で記録）にする。evaluate の往復のあとから測ると、その分だけ短く出て揺れる

// 遊ぶ起動を開き、「はじめる」を押して、want の場面（1年目）まで進めてその画面を出す。返すのは着いた場面の様子。
// 前提を満たさないシードなら、次のシードで始め直して探す
async function playTo(app, browser, want, seed = SEED) {
  const net = await guard(browser);
  await app.open(`${PAGE}?seed=${seed}`);
  await waitReady(browser);
  const at = await browser.evaluate(([w, from, tries]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const start = document.querySelector('#app[data-screen="title"] [data-primary]');
    if (!start || start.textContent !== 'はじめる') return { error: 'タイトルの「はじめる」がない' };
    start.click(); // 遊ぶ形で始める（ui.startGame・ui.yearRun.reset(false)）。年の進行のタイマーはこの evaluate の中では動かない
    // エンジンは純粋なので、先を見るだけ（state は変えない）
    const nextIsBoom = (s) => {
      if (s.phase !== 'year') return false;
      const r = E.apply(s, E.actions(s)[0]);
      const n = r.state.phase === 'news' ? E.view(r.state).notice : null;
      return !!(n && n.only);
    };
    // 手で選ぶ相手：相場どおりで予算に収まり、断られる確率がいちばん低い（risky なら、いちばん高い）歌手（いなければ null）。
    // 収まる歌手にするのは、そろったあとケチ進行でなく年の進行へ戻る場面にするため
    window.__pickOffer = (s, risky = false) => {
      const can = new Set(E.actions(s).filter((a) => a.type === 'offer' && a.fee === 'standard').map((a) => a.singerId));
      const rows = E.view(s).offer.rows.flatMap((r) => r.cards).filter((r) => can.has(r.singerId) && !r.refusal.standard.over);
      rows.sort((a, b) => a.refusal.standard.p - b.refusal.standard.p);
      return rows.length ? rows[risky ? rows.length - 1 : 0].singerId : null;
    };
    // 1回目は断られやすい歌手に、そのあとは断られにくい歌手に、承諾まで打診し続けたときの返事の並び。予算に収まる相手がいなくなるなら null
    const answers = (s) => {
      const out = [];
      for (let t = s; !E.view(t).offer.canProceed;) {
        const singerId = window.__pickOffer(t, out.length === 0);
        if (singerId === null) return null;
        t = E.apply(t, { type: 'offer', singerId, fee: 'standard' }).state;
        out.push(E.view(t).offer.last.answer);
      }
      return out;
    };
    // at：場面に着いたか。ready：着いた場面の前提（なければ、着けばよい）。1年目に限る
    const scenes = {
      budget: { at: (v, s) => s.phase === 'budget' },
      boom: { at: (v, s) => nextIsBoom(s) },
      // 結果のあと、次の年に引退かデビューがある（エンジンのイベントで見る。画面の知らせが出るかはテストが確かめる）
      result: {
        at: (v, s) => s.phase === 'result',
        ready: (s) => E.actions(s).some((a) => a.type === 'nextYear')
          && E.apply(s, { type: 'nextYear' }).events.some((e) => (e.type === 'yearStarted' && (e.farewell || []).length > 0) || (e.type === 'debuted' && e.singerIds.length > 0)),
      },
      // 打診の始め：声がけした歌手が6組いて（T-703）、おまかせで埋めても予算に収まる
      offer: {
        at: (v, s) => s.phase === 'offer',
        ready: (s) => E.view(s).singers.filter((x) => x.booked).length === 6 && E.view(E.apply(s, { type: 'autoOffer' }).state).budget.left >= 0,
      },
      // あと1組：いちばん断られやすい人がおすすめでなく、1回目がお断りになり、承諾まで打診し続けても（answers）、予算に収まる相手がいなくならない。
      // 断られたあとの道を毎回通すための前提（H-069 (4)）。1回目を断られにくい歌手にすると、お断りになるシードは300のうち4つしかない
      offerDeclined: {
        at: (v, s) => s.phase === 'offer' && v.offer.count === v.offer.need - 1,
        ready: (s) => E.view(s).offer.rows.find((r) => !r.filledBy).recommended !== window.__pickOffer(s, true) && (answers(s) || [])[0] === 'decline',
      },
      showMid: { at: (v, s) => s.phase === 'show' && v.show.index === 2 }, // 2組が歌ったあと
      showLast: { at: (v, s) => s.phase === 'show' && v.show.index === v.show.total - 1 }, // 残りは大トリだけ
      // ケチ進行で0を割っていて、並びの先頭の1つを削っただけでは戻らない（いくつも削る場面）
      cut: { at: (v, s) => s.phase === 'cut', ready: (s) => E.view(s).cut.options[0].leftAfter < 0 },
    };
    const scene = scenes[w];
    let found = false;
    for (let n = 0; n < tries && !found; n++) {
      if (n > 0) ui.startGame(from + n); // 「はじめる」と同じ始め方で、次のシードへ
      found = ui.drive((v, s) => s.year > 1 || scene.at(v, s)) && ui.app.state.year === 1 && (!scene.ready || scene.ready(ui.app.state));
    }
    if (!found) return { error: `${w} の場面になるシードがない（seed ${from} から ${tries} 個）` };
    ui.route();
    const s = ui.app.state;
    return { screen: document.getElementById('app').getAttribute('data-screen'), phase: s.phase, year: s.year, seed: ui.app.seed, still: !!ui.still, active: ui.motion.active() };
  }, [want, seed, TRIES]);
  expect(at.error).toBeUndefined();
  logSeed(`notice ${want}`, seed, at.seed);
  expect(at.still).toBe(false); // 遊ぶ起動（本物のタイマーが動く）
  expect(at.active).toBe(true);
  return { at, net };
}

// 例外・console.error・外部への通信がないこと（support.mjs の guard が記録したもの）
async function noProblems(browser, net) {
  const problems = await browser.evaluate(() => window.__dopaProblems || ['記録がない（guard を呼んでいない）']);
  expect([...problems, ...net]).toEqual([]);
}

// 予算会議の主ボタン（回す）を押し、知らせだけの画面になるまで待つ
async function spinToHold(browser) {
  await browser.locator('#app[data-screen="budget"] [data-primary]').click();
  return waitHold(browser, 'budget', 'reel:budget');
}

// 知らせだけの画面になる（リールが止まって .screen[data-notice="hold"] が付く）まで待つ。reel は、その前に回ったリールの演出の名前
async function waitHold(browser, phase, reel = null) {
  return browser.evaluate(async ([ph, fx]) => {
    const ui = globalThis.Dopa.ui;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const lim = performance.now() + 8000; // 本番の1組（perform 4.2 秒＋出来のリール）より長く
    while (!document.querySelector('.screen[data-notice="hold"]') && performance.now() < lim) await sleep(10);
    const root = document.querySelector('.screen[data-notice="hold"]');
    if (!root) return { error: `8 秒待っても知らせだけの画面にならない（画面 ${document.getElementById('app').getAttribute('data-screen')}・phase ${ui.app.state.phase}）` };
    const n = ui.notice.of();
    const e = ui.notice.log[0];
    const m = fx ? ui.motion.log.find((x) => x.name === fx) : null;
    return {
      screen: document.getElementById('app').getAttribute('data-screen'),
      phase: ui.app.state.phase,
      want: ph,
      // リールが止まってから待ちを始めるまで（負なら、回っている途中に待ちが入っている）
      afterReel: fx ? (m && m.endedAt !== null && e ? e.startedAt - m.endedAt : 'リールの記録がない') : null,
      notice: n,
      hold: ui.notice.state(),
      ms: Number(root.getAttribute('data-notice-ms')),
      noticeHold: globalThis.Dopa.config.timing.noticeHold,
      hint: (document.querySelector('[data-notice-hint] .nt-text') || {}).textContent || null,
      primary: (document.querySelector('[data-primary]') || {}).textContent || null,
    };
  }, [phase, reel]);
}

const BACK = { hint: 'まもなく年の進行へ戻る・タップですぐ', primary: '決めて先へ' };
const TO_RESULT = { hint: 'まもなく結果へ進む・タップですぐ', primary: '結果へ' };
function expectHold(h, phase, text = BACK) {
  expect(h.error).toBeUndefined();
  expect([h.screen, h.phase]).toEqual([phase, phase]);
  // view の notice（知らせだけの印と、holdSec＝config.timing.noticeHold）。tests/static/guards.test.js が「o-n-l-y と コロン」の書き方を禁じるので、配列で比べる
  expect([h.notice && h.notice.only, h.notice && h.notice.holdSec]).toEqual([true, h.noticeHold]);
  expect(h.ms).toBe(h.noticeHold * 1000); // data-notice-ms。動きを減らす設定でも縮めない
  expect(h.hold).toEqual({ phase, ms: h.ms, ticking: true }); // 待ちのタイマーが動いている
  expect(h.hint).toBe(text.hint); // 主ボタンの上の1行
  expect(h.primary).toBe(text.primary); // 主ボタンの文字と働きは前のまま
}

// 触らずに待つ。次の画面（年の進行。本番のあとは結果）に進むまでのミリ秒と、そのあいだに通った画面を返す。
// keep は、進むまで見えていてほしいもの（セレクター）。shown は、そのうち見えた字の種類
async function waitBack(browser, phase, keep = []) {
  return browser.evaluate(async ([ph, sels]) => {
    const ui = globalThis.Dopa.ui;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const scr = () => document.getElementById('app').getAttribute('data-screen');
    const t0 = performance.now();
    const seen = [];
    const shown = sels.map(() => []);
    while (performance.now() < t0 + 6000) {
      const sc = scr();
      if (seen[seen.length - 1] !== sc) seen.push(sc);
      if (sc !== ph) break;
      sels.forEach((sel, i) => {
        const el = document.querySelector(sel);
        const t = el && el.getClientRects().length ? el.textContent : null;
        if (!shown[i].includes(t)) shown[i].push(t);
      });
      await sleep(10);
    }
    const t1 = performance.now();
    const e = ui.notice.log[0];
    return {
      ms: e ? Math.round(t1 - e.startedAt) : null, // 待ちを始めた時刻（ui.notice.arm）から、年の進行に戻ったのに気づくまで
      seen,
      shown,
      screen: scr(),
      phase: ui.app.state.phase,
      hold: ui.notice.state(),
      entry: e ? { name: e.name, ms: e.ms, skipped: e.skipped, len: Math.round(e.endedAt - e.startedAt) } : null,
    };
  }, [phase, keep]);
}

// 触らずに待ったら、holdSec 秒で to の画面へ進んだ（早すぎず遅すぎず、ほかの画面を通らず、押して飛ばしたのでもない）
function expectWaited(r, h, phase, to = 'year') {
  expect(r.seen).toEqual([phase, to]);
  expect([r.screen, r.phase, r.hold]).toEqual([to, to, null]);
  expect(r.ms).toBeGreaterThanOrEqual(h.ms - EARLY); // holdSec より早く進まない
  expect(r.ms).toBeLessThanOrEqual(h.ms + LATE); // holdSec で進む
  expect(r.entry).toMatchObject({ name: `notice:${phase}`, ms: h.ms, skipped: false }); // 時間が来て進んだ（押して飛ばしたのではない）
  expect(r.entry.len).toBeGreaterThanOrEqual(h.ms - 1);
  expect(r.entry.len).toBeLessThanOrEqual(h.ms + LATE);
}

// 二度押しの守りの長さ（ui.notice.tapGuardMs）が過ぎるまで待つ。shown は知らせが出た時刻を持つ所（'notice'＝知らせだけの画面、'flash'＝年の進行の上の知らせ）
async function waitGuard(browser, shown = 'notice') {
  const g = await browser.evaluate(async (kind) => {
    const ui = globalThis.Dopa.ui;
    const f = ui.yearRun.state().flash;
    const at = kind === 'flash' ? f && f.shownAt : ui.notice.shownAt();
    const guard = ui.notice.tapGuardMs;
    if (typeof at !== 'number' || !(guard > 0)) return { error: `知らせが出た時刻か守りの長さが読めない（${at}・${guard}）` };
    while (performance.now() < at + guard + 10) await new Promise((r) => setTimeout(r, 10));
    return { guard };
  }, shown);
  expect(g.error).toBeUndefined();
  return g.guard;
}

// 届いたタップを全部記録する（capture なので、画面が受けるかどうかを決める前）。知らせが出てから何ミリ秒か・本物の入力か・どこに当たったか
async function recordTaps(browser) {
  await browser.evaluate(() => {
    window.__taps = [];
    document.addEventListener('click', (e) => {
      const ui = globalThis.Dopa.ui;
      const f = ui.yearRun.state().flash;
      const at = f && f.hold ? f.shownAt : ui.notice.shownAt();
      const b = e.target.closest('button');
      window.__taps.push({
        since: at === null ? null : Math.round((e.timeStamp - at) * 10) / 10,
        real: e.isTrusted && e.detail > 0,
        on: b ? (b.matches('.y-flash') ? 'flash' : b.textContent) : e.target.closest('.screen[data-notice="hold"]') ? 'ground' : 'other',
      });
    }, true);
  });
}
const readTaps = (browser) => browser.evaluate(() => ({ taps: window.__taps, guard: globalThis.Dopa.ui.notice.tapGuardMs }));

// 守りのあいだに届いた本物のタップか（ここが外れたら、守りを確かめたことにならない）
function expectEarly(tap, guard) {
  expect(tap.real).toBe(true);
  expect(typeof tap.since).toBe('number');
  expect(tap.since).toBeGreaterThanOrEqual(0);
  expect(tap.since).toBeLessThan(guard);
}

// 要素の真ん中（窓の座標）
const centerOf = (browser, sel) => browser.evaluate((q) => {
  const r = document.querySelector(q).getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}, sel);

// 同じ場所を、二度押しの間（約0.1秒）で2回押す。2回目に何があるかは見ない（指の二度押しと同じ）
const DOUBLE_GAP = 100;
async function doubleTap(browser, p) {
  await browser.mouse.move(p.x, p.y);
  await browser.mouse.down();
  await browser.mouse.up();
  await new Promise((r) => setTimeout(r, DOUBLE_GAP));
  await browser.mouse.down();
  await browser.mouse.up();
}

// 守りの長さが過ぎてから、主ボタンでない所（「タップですぐ」の1行）を押すと、待ちの途中でもすぐ to の画面へ進む
async function touchBack(browser, h, phase, to = 'year') {
  const guard = await waitGuard(browser);
  await browser.locator('[data-notice-hint]').click();
  const r = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    const e = ui.notice.log[0];
    return {
      screen: document.getElementById('app').getAttribute('data-screen'),
      phase: ui.app.state.phase,
      hold: ui.notice.state(),
      entry: e ? { name: e.name, ms: e.ms, skipped: e.skipped, len: Math.round(e.endedAt - e.startedAt) } : null,
    };
  });
  expect([r.screen, r.phase, r.hold]).toEqual([to, to, null]); // 押したらすぐ（待ちの途中）
  expect(r.entry).toMatchObject({ name: `notice:${phase}`, ms: h.ms, skipped: true });
  expect(r.entry.len).toBeGreaterThanOrEqual(guard);
  expect(r.entry.len).toBeLessThan(h.ms - 500); // holdSec を待たずに進んだ
}

// 止める画面：holdSec ＋1秒（本番はその途中で1組歌う長さ）のあいだ 10ms ごとに見て、待ちも目印も1行も出ず、画面が動かないこと。
// tapAt（セレクター）を渡すと、見始めてすぐそこを1回押す（止める画面は、地を押しても進まない）
async function watchStop(browser, phase, { extraMs = 1000, tapAt = null } = {}) {
  const r = await browser.evaluate(async ([ph, extra, tap]) => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const logs = ui.notice.log.length;
    const state0 = JSON.stringify(ui.app.state);
    const out = { notice: E.view(ui.app.state).notice, of: ui.notice.of(), bad: [], tapped: null };
    const end = performance.now() + globalThis.Dopa.config.timing.noticeHold * 1000 + extra;
    if (tap) {
      const el = document.querySelector(tap);
      out.tapped = !!el;
      if (el) el.click();
    }
    while (performance.now() < end && out.bad.length === 0) {
      const sc = document.getElementById('app').getAttribute('data-screen');
      if (sc !== ph || ui.app.state.phase !== ph) out.bad.push(`画面が動いた（${sc}・${ui.app.state.phase}）`);
      if (ui.notice.state()) out.bad.push('待ちが入った');
      if (document.querySelector('[data-notice="hold"]')) out.bad.push('目印が付いた');
      if (document.querySelector('[data-notice-hint]')) out.bad.push('「タップですぐ」の1行が出た');
      await sleep(10);
    }
    out.same = JSON.stringify(ui.app.state) === state0;
    out.logged = ui.notice.log.length - logs;
    return out;
  }, [phase, extraMs, tapAt]);
  expect([r.notice, r.of]).toEqual([null, null]); // エンジンも知らせだけの印を付けていない
  expect(r.bad).toEqual([]);
  expect(r.logged).toBe(0);
  if (tapAt) expect(r.tapped).toBe(true);
  return r;
}

test('notice budget wait', async ({ app, browser }) => {
  const { at, net } = await playTo(app, browser, 'budget');
  expect([at.screen, at.phase, at.year]).toEqual(['budget', 'budget', 1]);
  const h = await spinToHold(browser);
  expectHold(h, 'budget');
  expect(h.afterReel).toBeGreaterThanOrEqual(0); // リールが止まってから待ちを始める
  expectWaited(await waitBack(browser, 'budget'), h, 'budget');
  await noProblems(browser, net);
});

test('notice budget touch', async ({ app, browser }) => {
  const { at, net } = await playTo(app, browser, 'budget');
  expect([at.screen, at.phase, at.year]).toEqual(['budget', 'budget', 1]);
  const h = await spinToHold(browser);
  expectHold(h, 'budget');
  await touchBack(browser, h, 'budget'); // 守りのあとなら、画面のどこを押してもすぐ戻る
  await noProblems(browser, net);
});

// 主ボタンの守り：「回す」「止める」「決めて先へ」は同じ場所に出る。続けて押しても、最後の1回では進まず、額を見せたまま自分で戻る
test('notice budget double tap', async ({ app, browser }) => {
  const { at, net } = await playTo(app, browser, 'budget');
  expect([at.screen, at.phase, at.year]).toEqual(['budget', 'budget', 1]);
  await recordTaps(browser);
  // 「回す」「止める」は間を置かずに（動きを減らす設定のリールは 0.25 秒で止まるので）。3回目は二度押しの間で、マウスを動かさずに押す
  await browser.locator('#app[data-screen="budget"] [data-primary]').click({ count: 2 });
  await new Promise((r) => setTimeout(r, DOUBLE_GAP));
  await browser.mouse.down();
  await browser.mouse.up();
  const h = await waitHold(browser, 'budget');
  expectHold(h, 'budget');
  const { taps, guard } = await readTaps(browser);
  expect(taps.map((t) => t.on)).toEqual(['回す', '止める', '決めて先へ']); // 3回目は主ボタンに当たっている
  expectEarly(taps[2], guard);
  const r = await waitBack(browser, 'budget', ['.actions [data-primary]']);
  expectWaited(r, h, 'budget');
  expect(r.shown).toEqual([['決めて先へ']]);
  await noProblems(browser, net);
});

// ニュースの好調：年の進行の上の知らせ（.y-flash[data-flash-hold]）として出し、ニュースの画面へ移らずに年の進行を続ける
async function waitBoomFlash(browser) {
  return browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const scr = () => document.getElementById('app').getAttribute('data-screen');
    const lim = performance.now() + 5000;
    const seen = [];
    while (performance.now() < lim) {
      if (seen[seen.length - 1] !== scr()) seen.push(scr());
      if (document.querySelector('.y-flash[data-flash-hold]')) break;
      await sleep(10);
    }
    const box = document.querySelector('.y-flash[data-flash-hold]');
    const f = ui.yearRun.state().flash;
    return {
      found: !!box,
      seen,
      phase: ui.app.state.phase,
      flash: f ? { key: f.key, hold: f.hold, left: f.left } : null,
      fx: (document.querySelector('#app > .screen') || { getAttribute: () => null }).getAttribute('data-fx'),
      notice: globalThis.Dopa.engine.view(ui.app.state).notice,
      noticeHold: globalThis.Dopa.config.timing.noticeHold,
      center: box ? ((r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 }))(box.getBoundingClientRect()) : null,
    };
  });
}

function expectBoom(b) {
  expect(b.found).toBe(true);
  expect(b.seen).toEqual(['year']);
  expect(b.phase).toBe('news'); // エンジンは好調の news に着いている（画面は year のまま）
  expect([b.notice && b.notice.only, b.notice && b.notice.holdSec]).toEqual([true, b.noticeHold]);
  expect(b.flash).toEqual({ key: 'news', hold: true, left: b.noticeHold * 1000 });
  expect(b.fx).toBe('flash:notice');
}

// 触らずに待ったら、noticeHold 秒で知らせが消えて年の進行が続く（早すぎず遅すぎず、ニュースの画面を通らず、押して飛ばしたのでもない）
async function expectBoomWaited(browser, b) {
  const r = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const scr = () => document.getElementById('app').getAttribute('data-screen');
    const t0 = performance.now();
    const seen = [];
    while (performance.now() < t0 + 6000) {
      if (seen[seen.length - 1] !== scr()) seen.push(scr());
      if (!document.querySelector('.y-flash[data-flash-hold]')) break;
      await sleep(10);
    }
    const t1 = performance.now();
    const e = ui.motion.log.find((x) => x.name === 'flash:notice');
    return {
      ms: e ? Math.round(t1 - e.startedAt) : null, // 知らせを出した時刻（ui.motion.begin）から、消えたのに気づくまで
      seen,
      screen: scr(),
      phase: ui.app.state.phase,
      ticking: ui.yearRun.state().ticking,
      paused: ui.yearRun.state().paused,
      entry: e ? { key: e.key, ms: e.ms, skipped: e.skipped, len: Math.round(e.endedAt - e.startedAt) } : null,
    };
  });
  expect(r.seen).toEqual(['year']); // ニュースの画面へ移らない
  expect([r.screen, r.phase]).toEqual(['year', 'year']); // proceed を出して年の進行へ
  expect([r.ticking, r.paused]).toEqual([true, false]); // 年の進行が続く
  expect(r.ms).toBeGreaterThanOrEqual(b.noticeHold * 1000 - EARLY);
  expect(r.ms).toBeLessThanOrEqual(b.noticeHold * 1000 + LATE);
  expect(r.entry).toMatchObject({ key: 'noticeHold', ms: b.noticeHold * 1000, skipped: false });
}

test('notice boom wait', async ({ app, browser }) => {
  const { at, net } = await playTo(app, browser, 'boom', BOOM_SEED);
  expect([at.screen, at.phase, at.year]).toEqual(['year', 'year', 1]);
  const b = await waitBoomFlash(browser);
  expectBoom(b);
  await expectBoomWaited(browser, b);
  await noProblems(browser, net);
});

// 好調の知らせも、出た直後の二度押しでは閉じない（どちらのタップも守りのあいだ）。触らなければ自分で消える
test('notice boom double tap', async ({ app, browser }) => {
  const { at, net } = await playTo(app, browser, 'boom', BOOM_SEED);
  expect([at.screen, at.phase, at.year]).toEqual(['year', 'year', 1]);
  await recordTaps(browser);
  const b = await waitBoomFlash(browser);
  expectBoom(b);
  await doubleTap(browser, b.center);
  const { taps, guard } = await readTaps(browser);
  expect(taps.map((t) => t.on)).toEqual(['flash', 'flash']);
  for (const t of taps) expectEarly(t, guard);
  await expectBoomWaited(browser, b);
  await noProblems(browser, net);
});

test('notice boom touch', async ({ app, browser }) => {
  const { at, net } = await playTo(app, browser, 'boom', BOOM_SEED);
  expect([at.screen, at.phase, at.year]).toEqual(['year', 'year', 1]);
  const b = await waitBoomFlash(browser);
  expectBoom(b);
  const guard = await waitGuard(browser, 'flash');
  await browser.locator('.y-flash[data-flash-hold]').click();
  const r = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    const e = ui.motion.log.find((x) => x.name === 'flash:notice');
    return {
      screen: document.getElementById('app').getAttribute('data-screen'),
      phase: ui.app.state.phase,
      flash: !!document.querySelector('.y-flash'),
      ticking: ui.yearRun.state().ticking,
      paused: ui.yearRun.state().paused,
      entry: e ? { key: e.key, skipped: e.skipped, len: Math.round(e.endedAt - e.startedAt) } : null,
    };
  });
  expect([r.screen, r.phase, r.flash]).toEqual(['year', 'year', false]); // 押したらすぐ年の進行（ニュースの画面へ移らない）
  expect([r.ticking, r.paused]).toEqual([true, false]);
  expect(r.entry).toMatchObject({ key: 'noticeHold', skipped: true });
  expect(r.entry.len).toBeGreaterThanOrEqual(guard - 1); // 測り始め（ui.motion.begin）は知らせを出した時刻のすぐあと
  expect(r.entry.len).toBeLessThan(b.noticeHold * 1000 - 500);
  await noProblems(browser, net);
});

// 年をまたいだ知らせ：1年目の結果の「次の年へ」で2年目の4月1日へ。知らせ（.y-news）が出ても年の進行は止まらない
async function toNewYear(app, browser) {
  const { at, net } = await playTo(app, browser, 'result');
  expect([at.screen, at.phase, at.year]).toEqual(['result', 'result', 1]);
  const next = await browser.evaluate(() => {
    const p = document.querySelector('#app[data-screen="result"] [data-primary]');
    return p ? p.textContent : null;
  });
  expect(next).toBe('次の年へ');
  // 押した瞬間を記録する（年の進行の最初の1歩のタイマーは、この押し方の中で入る）
  await browser.evaluate(() => document.addEventListener('click', () => { window.__clickAt = performance.now(); }, { capture: true, once: true }));
  await browser.locator('#app[data-screen="result"] [data-primary]').click();
  const y = await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    const E = globalThis.Dopa.engine;
    const s = ui.app.state;
    const v = E.view(s);
    const ys = ui.yearRun.state();
    const t = globalThis.Dopa.config.timing;
    return {
      screen: document.getElementById('app').getAttribute('data-screen'),
      phase: s.phase,
      year: s.year,
      day: s.day,
      news: !!document.querySelector('.y-news'),
      notice: ui.newYearNotice.get(),
      paused: ys.paused,
      ticking: ys.ticking,
      wait: ys.wait,
      want: Math.max(t[v.period.key], t.noticeHold) * 1000,
      step: t[v.period.key] * 1000,
      pause: (document.querySelector('.y-pause') || {}).textContent || null,
    };
  });
  expect([y.screen, y.phase, y.year, y.day]).toEqual(['year', 'year', 2, 0]);
  expect(y.news).toBe(true);
  expect(y.notice && y.notice.year).toBe(2);
  expect([y.paused, y.ticking]).toEqual([false, true]); // 止まらない（D-051 の「止めて始める」はやめた）
  expect(y.pause).toBe('■ 止める'); // 主ボタンは「▶ 進める」でない
  expect(y.wait).toBe(y.want); // 最初の1歩の待ちが max(歩み, noticeHold) 秒
  return { y, net };
}

test('newyear notice wait', async ({ app, browser }) => {
  const { y, net } = await toNewYear(app, browser);
  // 触らずに待つ：最初の1歩（day が進む）で知らせが消え、そのあとも年の進行が続く（2歩目も勝手に進む）
  const r = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const t0 = window.__clickAt; // 「次の年へ」を押した瞬間
    const day0 = ui.app.state.day;
    while (ui.app.state.day === day0 && performance.now() < t0 + 8000) await sleep(10);
    const t1 = performance.now();
    const first = { day: ui.app.state.day, news: !!document.querySelector('.y-news'), notice: ui.newYearNotice.get() };
    const day1 = ui.app.state.day;
    while (ui.app.state.day === day1 && ui.app.state.phase === 'year' && performance.now() < t1 + 4000) await sleep(10);
    return {
      clicked: typeof t0 === 'number',
      firstMs: Math.round(t1 - t0),
      first,
      moved: ui.app.state.day !== day1 || ui.app.state.phase !== 'year',
      paused: ui.yearRun.state().paused,
    };
  });
  expect(r.clicked).toBe(true);
  expect(r.first.day).toBeGreaterThan(0);
  expect(r.firstMs).toBeGreaterThanOrEqual(y.want - EARLY); // 知らせを読めるだけ待ってから
  expect(r.firstMs).toBeLessThanOrEqual(y.want + LATE); // 押さずに進みが始まる
  expect([r.first.news, r.first.notice]).toEqual([false, null]); // 最初の1歩で知らせが消える
  expect(r.moved).toBe(true); // そのあとも止まらない
  expect(r.paused).toBe(false);
  await noProblems(browser, net);
});

test('newyear notice touch', async ({ app, browser }) => {
  const { y, net } = await toNewYear(app, browser);
  await browser.locator('.y-news').click(); // 押すと知らせが消える。年の進行はそのまま
  const r = await browser.evaluate(async () => {
    const ui = globalThis.Dopa.ui;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const after = { news: !!document.querySelector('.y-news'), notice: ui.newYearNotice.get(), paused: ui.yearRun.state().paused, ticking: ui.yearRun.state().ticking, wait: ui.yearRun.state().wait, day: ui.app.state.day };
    const t0 = performance.now();
    while (ui.app.state.day === after.day && ui.app.state.phase === 'year' && performance.now() < t0 + 4000) await sleep(10);
    return { after, moved: ui.app.state.day !== after.day || ui.app.state.phase !== 'year', ms: Math.round(performance.now() - t0) };
  });
  expect([r.after.news, r.after.notice, r.after.paused, r.after.ticking]).toEqual([false, null, false, true]);
  expect(r.after.wait).toBe(y.step); // 知らせのない1歩の待ちに入れ直す
  expect(r.moved).toBe(true);
  expect(r.ms).toBeLessThanOrEqual(y.step + LATE);
  await noProblems(browser, net);
});

// ---- T-620：打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあと ----

// 打診の画面（目に見える形）：[決まった行・全部の行・声がけ済みの顔]。そろった数の字は画面に出なくなった（T-738）ので、行と顔で数える
const offerCount = (browser) => browser.evaluate(() => [document.querySelectorAll('.offer [data-row][data-filled] [data-answer="accept"]').length, document.querySelectorAll('.offer [data-row]').length, document.querySelectorAll('.offer .of-bks [data-booked]').length]);
const OFFER_DONE = { hint: BACK.hint, primary: '先へ進むまもなく年の進行へ戻る・タップですぐ' }; // 主ボタンの中に、自分で進むことの1行

// 打診の始めで「出演を頼む」を1回押し（替えていないので、おまかせ）、返事のリールが止まって全部の行が決まったところ（待ちの始まり）まで
async function autoFill(app, browser) {
  const { at, net } = await playTo(app, browser, 'offer');
  expect([at.screen, at.phase, at.year]).toEqual(['offer', 'offer', 1]);
  expect(await offerCount(browser)).toEqual([0, 2, 6]); // 声がけした6組は、打診の前から決まっている（企画書16.12）
  await browser.locator('#app[data-screen="offer"] [data-primary][data-auto]').click();
  const h = await waitHold(browser, 'offer', 'reel:offer');
  expectHold(h, 'offer', OFFER_DONE);
  expect(await offerCount(browser)).toEqual([2, 2, 6]);
  expect(h.afterReel).toBeGreaterThanOrEqual(0); // 返事のリールが止まってから待ちを始める
  return { h, net };
}

test('notice offer wait', async ({ app, browser }) => {
  const { h, net } = await autoFill(app, browser);
  const r = await waitBack(browser, 'offer', ['.offer [data-row]:first-child [data-answer]']);
  expectWaited(r, h, 'offer');
  expect(r.shown).toEqual([['◎出演決定！']]); // 決まったのを、戻るまで見せている
  await noProblems(browser, net);
});

test('notice offer touch', async ({ app, browser }) => {
  const { h, net } = await autoFill(app, browser);
  await touchBack(browser, h, 'offer');
  await noProblems(browser, net);
});

// そろったあとの、くわしく見るシートは戻る合図にならない。読んでいるあいだは戻らず、閉じたら待ち直した分で戻る。
// そろったあとにシートを開けるのは、上に並ぶ声がけ済みの顔だけ（T-719。行の札はもう押せない）。端の2つで見る
for (const [name, at] of [['notice offer info first', 'first'], ['notice offer info last', 'last']]) test(name, async ({ app, browser }) => {
  const { h, net } = await autoFill(app, browser);
  const faces = browser.locator('.offer .of-bks [data-booked]');
  expect(await faces.count()).toBe(6);
  await waitGuard(browser); // 返事が出た直後のタップは、画面のどこでも受けない
  await faces.nth(at === 'first' ? 0 : 5).click();
  const o = await browser.evaluate(async (ms) => {
    const ui = globalThis.Dopa.ui;
    const at = () => [document.getElementById('app').getAttribute('data-screen'), ui.app.state.phase, !!ui.singerInfo.openId()];
    const open = at();
    await new Promise((r) => setTimeout(r, ms + 500)); // 待ちの長さを過ぎても
    return { open, later: at(), waits: ui.notice.log[0].waits, hold: ui.notice.state() };
  }, h.ms);
  expect(o.open).toEqual(['offer', 'offer', true]); // 「i」を押しても戻らず、シートが開く
  expect(o.later).toEqual(['offer', 'offer', true]); // 読んでいる途中で閉じない
  expect(o.waits).toBe(2); // 待ちを1回入れ直した
  expect(o.hold).toEqual({ phase: 'offer', ms: h.ms, ticking: true });
  await browser.locator('.sg-close').click();
  const closed = await browser.evaluate(() => [document.getElementById('app').getAttribute('data-screen'), !!globalThis.Dopa.ui.singerInfo.openId()]);
  expect(closed).toEqual(['offer', false]); // シートの「閉じる」も戻る合図にならない
  const r = await waitBack(browser, 'offer');
  expect([r.seen, r.phase, r.hold]).toEqual([['offer', 'year'], 'year', null]);
  expect(r.entry.skipped).toBe(false);
  expect(r.ms).toBeGreaterThanOrEqual(2 * h.ms - EARLY);
  expect(r.ms).toBeLessThanOrEqual(2 * h.ms + LATE);
  await noProblems(browser, net);
});

// 返事のリールが止まって一覧に描き直されるまで待ち、返事・そろったか・待ち（知らせだけの画面）が入っているかを読む
const waitAnswer = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  const lim = performance.now() + 8000;
  while (!document.querySelector('.offer[data-mode="list"]') && performance.now() < lim) await new Promise((r) => setTimeout(r, 10));
  if (!document.querySelector('.offer[data-mode="list"]')) return { error: '8 秒待っても打診の一覧に戻らない' };
  const v = globalThis.Dopa.engine.view(ui.app.state);
  return {
    answer: v.offer.last && v.offer.last.answer,
    full: v.offer.canProceed,
    open: document.querySelectorAll('.offer [data-row]:not([data-filled])').length,
    held: !!(ui.notice.state() || document.querySelector('[data-notice="hold"]') || document.querySelector('[data-notice-hint]')),
  };
});

// あと1組：触らなければ止まったまま（地を押しても）。最後の1組を手で選んで頼み、承諾したら同じように自分で戻る。
// お断り・保留なら、返事のリールが止まってもそろっていないので止まったまま。次の歌手に、承諾されるまで頼む。
// 1回目がお断りになる場面で始めるので、断られて次の歌手に頼む道を毎回通る（H-069 (4)）
test('notice offer stops until full', async ({ app, browser }) => {
  const { at, net } = await playTo(app, browser, 'offerDeclined');
  expect([at.screen, at.phase, at.year]).toEqual(['offer', 'offer', 1]);
  const open = () => browser.evaluate(() => document.querySelectorAll('.offer [data-row]:not([data-filled])').length);
  expect(await open()).toBe(1);
  const s = await watchStop(browser, 'offer', { tapAt: '.pk-eye' });
  expect(s.same).toBe(true);
  const asked = [];
  for (let n = 1; ; n++) {
    expect(n).toBeLessThan(20); // 頼める歌手は残りの枠より少なくならない（最後の相手は必ず承諾する）ので、必ずそろう
    // 1回目は断られやすい歌手、そのあとは断られにくい歌手を選んで（もう選ばれていれば押さない）、相場どおりで頼む
    const id = await browser.evaluate((first) => window.__pickOffer(globalThis.Dopa.ui.app.state, first), n === 1);
    expect(typeof id).toBe('string');
    asked.push({ id });
    const card = `.offer [data-row] [data-singer="${id}"]`;
    const picked = () => browser.evaluate((q) => document.querySelector(q).getAttribute('aria-pressed'), card);
    if (await picked() !== 'true') await browser.locator(card).click();
    expect([await picked(), await browser.evaluate(() => document.querySelector('.offer [data-primary]').firstChild.textContent)]).toEqual(['true', '出演を頼む']);
    // おすすめのまま頼むと、断られても次の人まで続けて頼む（おまかせ）。1回目は、おすすめでない人を選んでいる
    const auto = await browser.evaluate(() => document.querySelector('.offer [data-primary]').hasAttribute('data-auto'));
    if (n === 1) expect(auto).toBe(false);
    await browser.locator('.offer[data-mode="list"] [data-primary]').click();
    const a = await waitAnswer(browser);
    expect(a.error).toBeUndefined();
    asked[n - 1].answer = a.answer;
    if (a.answer === 'accept') {
      expect(a).toEqual({ answer: 'accept', full: true, open: 0, held: true }); // そろったら、すぐ待ちが始まる
      break;
    }
    expect(auto).toBe(false);
    expect(['decline', 'hold']).toContain(a.answer);
    expect([a.full, a.open, a.held]).toEqual([false, 1, false]);
    await browser.evaluate(async () => { // 返事が出た直後のタップは、札でも受けない（二度押しの守り）。明けるのを待つ
      const ui = globalThis.Dopa.ui;
      while (performance.now() < ui.offerRun.doneAt() + ui.notice.tapGuardMs + 10) await new Promise((q) => setTimeout(q, 10));
    });
    if (n === 1) expect((await watchStop(browser, 'offer', { tapAt: '.pk-eye' })).same).toBe(true); // 断られたあとも、待っても地を押しても動かない
  }
  expect(asked[0].answer).toBe('decline');
  expect(asked.slice(1).map((x) => x.id)).not.toContain(asked[0].id); // 断られた歌手でなく、次の歌手に頼んだ
  const h = await waitHold(browser, 'offer', 'reel:offer');
  expectHold(h, 'offer', OFFER_DONE);
  expect(h.afterReel).toBeGreaterThanOrEqual(0);
  const r = await waitBack(browser, 'offer', ['.offer [data-primary]']);
  expectWaited(r, h, 'offer');
  expect(r.shown).toEqual([[OFFER_DONE.primary]]);
  await noProblems(browser, net);
});

// 本番：残りは大トリだけのところから、本物の時間で歌い終わり、勝ち組の発表が出たところ（待ちの始まり）まで
async function singLast(app, browser) {
  const { at, net } = await playTo(app, browser, 'showLast');
  expect([at.screen, at.phase, at.year]).toEqual(['show', 'show', 1]);
  const h = await waitHold(browser, 'show', 'reel:grade');
  expectHold(h, 'show', TO_RESULT);
  expect(h.afterReel).toBeGreaterThanOrEqual(0); // 最後の組の出来のリールが止まって、勝ち組を発表してから待ちを始める
  const w = await browser.evaluate(() => {
    const v = globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state);
    return { winner: v.show.winnerLabel, pts: `${v.show.scores.shu}−${v.show.scores.gin}`, shu: String(v.show.scores.shu), gin: String(v.show.scores.gin) };
  });
  return { h, w, net };
}

test('notice show wait', async ({ app, browser }) => {
  const { h, w, net } = await singLast(app, browser);
  const r = await waitBack(browser, 'show', ['.sh-winner', '.sh-win-box .sh-grade-pts', '.sh-pts-shu', '.sh-pts-gin']);
  expectWaited(r, h, 'show', 'result'); // 「結果へ」を押さずに結果の画面へ
  expect(r.shown).toEqual([[w.winner], [w.pts], [w.shu], [w.gin]]); // 勝ち組と組の得点は、進むまで見える
  const s = await watchStop(browser, 'result'); // 結果の画面は止める（続けて次の年へ進まない）
  expect(s.same).toBe(true);
  await noProblems(browser, net);
});

test('notice show touch', async ({ app, browser }) => {
  const { h, net } = await singLast(app, browser);
  await touchBack(browser, h, 'show', 'result');
  await noProblems(browser, net);
});

// 本番の歌っている途中（1組が歌い終わるのをまたぐ）：待ちは入らず、画面を押しても結果へ進まない
test('notice show stops while singing', async ({ app, browser }) => {
  const { at, net } = await playTo(app, browser, 'showMid');
  expect([at.screen, at.phase, at.year]).toEqual(['show', 'show', 1]);
  const index = () => browser.evaluate(() => globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state).show.index);
  expect(await index()).toBe(2);
  await watchStop(browser, 'show', { extraMs: 3000, tapAt: '.sh-now' }); // 2.5＋3 秒 ＞ 1組の 4.2 秒
  expect(await index()).toBe(3); // 見ているあいだに次の1組が歌った
  await noProblems(browser, net);
});

// ケチ進行：残り（view の cut.left）、やったことの行の数、いま削った行（.just）の数、「おまかせで削る」と主ボタン
const cutState = (browser) => browser.evaluate(() => {
  const c = globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state).cut;
  const auto = document.querySelector('.ct-auto[data-auto]');
  const p = document.querySelector('#app[data-screen="cut"] [data-primary]');
  return { left: c.left, leftText: globalThis.Dopa.ui.fmt.money(c.left), done: document.querySelectorAll('.ct-done-item').length, just: document.querySelectorAll('.ct-done-item.just').length, auto: auto ? auto.textContent : null, disabled: !!(p && p.disabled) };
});

async function toCut(app, browser) {
  const { at, net } = await playTo(app, browser, 'cut', CUT_SEED);
  expect([at.screen, at.phase, at.year]).toEqual(['cut', 'cut', 1]);
  const c = await cutState(browser);
  expect(c.left).toBeLessThan(0);
  expect([c.auto, c.disabled, c.done]).toEqual(['おまかせで削る', true, 0]);
  return net;
}

// 「おまかせで削る」を1回だけ押し、0以上に戻って待ちが始まったところまで
async function autoCut(app, browser) {
  const net = await toCut(app, browser);
  await browser.locator('.ct-auto[data-auto]').click();
  const h = await waitHold(browser, 'cut');
  expectHold(h, 'cut');
  const c = await cutState(browser);
  expect(c.left).toBeGreaterThanOrEqual(0); // 1回で0以上に戻る
  expect(c.auto).toBe(null); // もう削らないのでボタンは出ない
  expect(c.done).toBeGreaterThan(1); // 何を削ったかが並び、
  expect(c.just).toBe(c.done); // いま削った行に全部印が付く
  return { h, c, net };
}

test('notice cut wait', async ({ app, browser }) => {
  const { h, c, net } = await autoCut(app, browser);
  const r = await waitBack(browser, 'cut', ['.ct-left strong']);
  expectWaited(r, h, 'cut'); // 1タップで、あとは触らずに年の進行へ
  expect(r.shown).toEqual([[c.leftText]]); // 戻った残りは、戻るまで見える
  await noProblems(browser, net);
});

test('notice cut touch', async ({ app, browser }) => {
  const { h, net } = await autoCut(app, browser);
  await touchBack(browser, h, 'cut');
  await noProblems(browser, net);
});

// 「おまかせで削る」を二度押ししたところまで（H-065 (1)）：2回目は知らせだけの画面に当たるが、受けない。削った行が全部残っている
async function doubleAutoCut(app, browser) {
  const net = await toCut(app, browser);
  await recordTaps(browser);
  await doubleTap(browser, await centerOf(browser, '.ct-auto[data-auto]'));
  const h = await waitHold(browser, 'cut');
  expectHold(h, 'cut');
  const { taps, guard } = await readTaps(browser);
  expect(taps.length).toBe(2);
  expect(taps[0].on).toBe('おまかせで削る');
  expect(taps[1].on).toBe('ground'); // 2回目は「タップですぐ」の側（地）に当たっている
  expectEarly(taps[1], guard);
  const c = await cutState(browser);
  expect(c.left).toBeGreaterThanOrEqual(0);
  expect(c.done).toBeGreaterThan(1);
  expect(c.just).toBe(c.done); // 何を削ったかが残っている
  return { h, net };
}

// 二度押しでも画面に残り、削った行が読め、触らなければ自分で戻る
test('notice cut double tap', async ({ app, browser }) => {
  const { h, net } = await doubleAutoCut(app, browser);
  // 削った行がどれも、画面の中に見えている（はみ出したり、ほかのものに隠れたりしていない）
  const rows = await browser.evaluate(() => ({
    done: globalThis.Dopa.engine.view(globalThis.Dopa.ui.app.state).cut.done,
    seen: [...document.querySelectorAll('.ct-done-item.just')].filter((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    }).map((el) => el.textContent),
  }));
  expect(rows.seen).toEqual(rows.done);
  const r = await waitBack(browser, 'cut', ['.ct-done-list']);
  expectWaited(r, h, 'cut');
  expect(r.shown).toEqual([[rows.done.join('')]]); // 戻るまで、削った行が全部残っている
  await noProblems(browser, net);
});

// 受けなかったタップのあとも、守りが過ぎてからもう1回押せばすぐ戻る
test('notice cut double tap then touch', async ({ app, browser }) => {
  const { h, net } = await doubleAutoCut(app, browser);
  await touchBack(browser, h, 'cut');
  await noProblems(browser, net);
});

// 0を割っているあいだは止まったまま（地を押しても）。1つずつ削るのもでき、0以上に戻ったら同じように自分で戻る
test('notice cut stops below zero', async ({ app, browser }) => {
  const net = await toCut(app, browser);
  const s = await watchStop(browser, 'cut', { tapAt: '.ct-need' });
  expect(s.same).toBe(true);
  let taps = 0;
  for (;;) {
    const c = await cutState(browser);
    if (c.left >= 0) break;
    const hold = await browser.evaluate(() => [globalThis.Dopa.ui.notice.state(), !!document.querySelector('[data-notice="hold"]')]);
    expect(hold).toEqual([null, false]); // 削っている途中でも、0を割っていれば待ちは入らない
    expect(c.done).toBe(taps); // 1タップで1つ削る
    await browser.locator('.ct-opt[data-cut]').first().click();
    taps++;
    expect(taps).toBeLessThan(20);
  }
  expect(taps).toBeGreaterThan(1);
  const h = await waitHold(browser, 'cut');
  expectHold(h, 'cut');
  expectWaited(await waitBack(browser, 'cut'), h, 'cut');
  await noProblems(browser, net);
});
