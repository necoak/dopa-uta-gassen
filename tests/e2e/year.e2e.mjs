// 【動き】年の進行の年表と、今年の方針（画面 year・stage・order・booking・offer。T-610・T-611。企画書15.4・15.5、D-085、docs/api.md 11.2 (q5)・11.4、
// docs/backlog.md「T-610 の完了条件」「T-611 の完了条件」。持ち主：e2e）
// - 本物のタイマーで進む1年のあいだ、描くたびに、年表は view.feed の major の行だけ（数・順・全文・増減・日）、月の見出しの「ほか○件」は minorCount、
//   小さな動きの字は年表のどこにも出ない（日ごとの予定だけは「今日」の箱に出る）
// - 年表を押すと全文、もう一度で短い形。押しても、1歩の待ち・早送り・止めているかは変わらない。進んでも、開いた形のまま
// - 送って読んでいる途中に、進んでも・止めても・全文にしても、読んでいた行が見えなくならない
// - 目立つのは alert の行だけ。色のほかに「!」の印がある。自分で決めた支払いは目立たない
// - 方針（テーマ・司会・目標）は、どの画面でもエンジンの値のとおりで、切れずに見える。約束は、足りないあいだ「まだ」と足りない分、そろうと「✓」
//
// 期待する値は、画面の部品（ui.policyParts など）や policy.line でなく、エンジンの view と config の元の値から組む。
// 押すのは locator.click() か browser.mouse（本物の入力）
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, SHORT_VIEWPORT, guard, logSeed, waitReady } from './support.mjs';

const SEED = 1;
const TRIES = 200;
const LATE = 700; // 予定より遅れてよいミリ秒（notice.e2e.mjs と同じ）
const EARLY = 60; // 予定より早く読めてもよいミリ秒（描いた時刻と予約した時刻のずれ）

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

// 遊ぶ起動で開き、「はじめる」を押す。ページの中で使う読み方（window.__t）も置く
async function begin({ app, browser }) {
  await app.open(`${PAGE}?seed=${SEED}`);
  await waitReady(browser);
  await browser.locator('#app[data-screen="title"] [data-primary]').click();
  await browser.evaluate(() => {
    const D = globalThis.Dopa;
    const ui = D.ui;
    const view = () => D.engine.view(ui.app.state);
    const box = (el) => el.getBoundingClientRect();
    // 目に見えている：大きさがあり、画面の中にあり、左右の端と真ん中がほかのものに隠れず、送る箱・切る箱からもはみ出していない
    const seen = (el) => {
      if (!el || !el.getClientRects().length) return false;
      const r = box(el);
      const y = r.top + r.height / 2;
      return r.width > 0 && r.left >= -0.5 && r.right <= innerWidth + 0.5 && [r.left + 1.5, r.left + r.width / 2, r.right - 1.5].every((x) => { const t = document.elementFromPoint(x, y); return !!t && el.contains(t); });
    };
    const shown = (el) => !!el && el.getClientRects().length > 0 && box(el).height > 0;
    // 年表の行を、画面から読んだもの（got）と view から組んだもの（want）
    const feed = () => {
      const v = view();
      const list = document.querySelector('.feed');
      const got = [...list.querySelectorAll('[data-kind]')].map((n) => (n.getAttribute('data-kind') === 'month'
        ? { month: n.querySelector('.feed-month-name').textContent, minor: n.querySelector('.feed-minor') ? n.querySelector('.feed-minor').textContent : null }
        : { kind: n.getAttribute('data-kind'), day: n.querySelector('.feed-date').textContent, text: n.querySelector('.feed-text').textContent, delta: n.querySelector('.delta') ? n.querySelector('.delta').textContent : null, alert: n.hasAttribute('data-alert') }));
      const want = v.feed.filter((f) => f.major).map((f) => (f.kind === 'month'
        ? { month: f.text, minor: f.minorCount > 0 ? `ほか${f.minorCount}件` : null }
        : { kind: f.kind, day: f.dateLabel.replace(/^\d+月/, ''), text: f.text, delta: f.delta === null ? null : ui.fmt.delta(f.delta), alert: f.alert }));
      // 小さな動きの字が、年表（全文と、かっこを外した1文目）にも画面のほかの所（全文）にもない。日ごとの予定の今日の行だけは「今日」の箱（data-today）に出る
      const majors = v.feed.filter((f) => f.major).map((f) => f.text);
      const short = (t) => t.replace(/（[^（）]*）/g, '').split('。')[0];
      const rest = document.getElementById('app').cloneNode(true);
      rest.querySelectorAll('[data-today], .y-flash, .y-mid').forEach((n) => n.remove());
      const minors = v.feed.filter((f) => !f.major);
      const leaked = minors.map((f) => f.text).filter((t) => !majors.some((m) => m.includes(short(t))) && (rest.textContent.includes(t) || list.textContent.includes(short(t))));
      const today = document.querySelector('[data-today]');
      const note = minors.filter((f) => f.kind === 'event' && f.day === v.date.day).map((f) => f.text);
      if (!!today !== note.length > 0 || (today && !note[0].startsWith(today.textContent))) leaked.push(`今日の箱「${today && today.textContent}」（${note}）`);
      return { got, want, leaked, minors: minors.length };
    };
    window.__t = { view, box, seen, shown, feed };
  });
}
// いまの場面（ui.app.state）を描く。前の場面のイベントは消す（知らせの箱が混ざらないように）
const routeNow = (browser) => browser.evaluate(() => { globalThis.Dopa.ui.app.events = []; globalThis.Dopa.ui.route(); });
const waitGuard = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  while (performance.now() < ui.yearRun.state().enteredAt + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});

// ---- 本物のタイマーの1年 ----
test('year feed live', async ({ app, browser }) => {
  const net = await guard(browser);
  await begin({ app, browser });
  await waitGuard(browser);
  await browser.locator('.y-fast').click(); // 早送りのまま1年（待ちは3分の1。進み方は同じ）
  await browser.evaluate(() => {
    const ui = globalThis.Dopa.ui;
    const log = { renders: 0, days: [], bad: [], alerts: 0, months: 0, maxRows: 0, today: 0, done: null };
    window.__log = log;
    const look = () => {
      if (ui.app.screen !== 'year' || !document.querySelector('.feed')) return;
      const day = ui.app.state.day;
      const f = window.__t.feed();
      log.renders += 1;
      if (log.days[log.days.length - 1] !== day) log.days.push(day);
      log.maxRows = Math.max(log.maxRows, f.want.length);
      log.months = Math.max(log.months, f.want.filter((x) => x.minor).length);
      log.alerts = Math.max(log.alerts, f.want.filter((x) => x.alert).length);
      if (document.querySelector('[data-today]')) log.today += 1;
      if (JSON.stringify(f.got) !== JSON.stringify(f.want)) log.bad.push({ day, got: f.got.filter((x, i) => JSON.stringify(x) !== JSON.stringify(f.want[i])).slice(0, 3), rows: [f.got.length, f.want.length] });
      if (f.leaked.length) log.bad.push({ day, leaked: f.leaked });
    };
    look();
    // 描き直しのたびに（#app の中身が入れかわった直後に）見る。年の進行のほかの画面は、見本と同じ決まった進め方で閉じて戻る
    new MutationObserver(() => {
      look();
      if (ui.app.screen === 'year' || log.done || !ui.app.state) return;
      setTimeout(() => {
        if (ui.app.screen === 'year' || log.done) return;
        ui.drive((v, s) => s.phase === 'year' || s.phase === 'result' || s.phase === 'ending');
        if (ui.app.state.phase !== 'year') { log.done = ui.app.state.phase; return; }
        ui.app.events = [];
        ui.route();
      }, 0);
    }).observe(document.getElementById('app'), { childList: true });
  });
  let log;
  for (let i = 0; i < 90; i++) {
    log = await browser.evaluate(async () => { for (let k = 0; k < 10 && !window.__log.done; k++) await new Promise((r) => setTimeout(r, 100)); return window.__log; });
    if (log.done) break;
  }
  console.log(`[年表] 描いた回数 ${log.renders}・日 ${log.days.length}・主な話 ${log.maxRows}行・目立つ行 ${log.alerts}・「ほか○件」の月 ${log.months}・今日の箱 ${log.today}`);
  expect(log.done).toBe('result');
  expect(log.bad).toEqual([]);
  expect(log.days.length).toBeGreaterThan(20); // タイマーで進んだ歩みを、1歩ずつ見ている
  expect(log.maxRows).toBeGreaterThan(15);
  expect(log.months).toBeGreaterThan(5);
  expect(log.today).toBeGreaterThan(3);
  expect([...await browser.evaluate(() => window.__dopaProblems), ...net]).toEqual([]);
});

// 年の進行の途中：年表が長く（主な話 18行以上）、このあと 5歩はイベントも年の途中の知らせも開かず、そのあいだに主な話の行が増える場面。
// 本物のタイマーで、ふつうの速さか早送り（fast）で動いている
const QUIET = 5;
async function toLong(t, fast) {
  const { browser, label } = t;
  await begin(t);
  const at = await browser.evaluate(([from, tries, n]) => {
    const D = globalThis.Dopa;
    const ui = D.ui;
    const E = D.engine;
    const rows = (s) => E.view(s).feed.filter((f) => f.major).length;
    const quiet = (s) => {
      const have = rows(s);
      if (have < 18) return false;
      let cur = s;
      let grown = 0;
      for (let i = 0; i < n; i++) {
        const r = E.apply(cur, E.actions(cur)[0]);
        cur = r.state;
        if (cur.phase !== 'year' || r.events.some((e) => ['retireAnnounced', 'suspended', 'sponsorBroken', 'eventOpened'].includes(e.type))) return false;
        if (i < n - 1) grown = rows(cur) - have;
      }
      return grown > 0;
    };
    for (let k = 0; k < tries; k++) {
      if (k > 0) ui.startGame(from + k);
      if (ui.drive((v, s) => s.year > 1 || (s.phase === 'year' && quiet(s))) && ui.app.state.year === 1) return { seed: ui.app.seed };
    }
    return null;
  }, [SEED, TRIES, QUIET]);
  expect(at === null).toBe(false);
  logSeed(label, SEED, at.seed);
  await routeNow(browser);
  await waitGuard(browser);
  if (fast) await browser.locator('.y-fast').click();
}
const LINE = '.feed .feed-line';
// 年表の様子：全部の行の、短い形と全文のどちらが見えているか（どの行も同じ）。全文は切れていない
const look = (browser) => browser.evaluate(() => {
  const { shown } = window.__t;
  const ui = globalThis.Dopa.ui;
  const rows = [...document.querySelectorAll('.feed .feed-line')];
  const kinds = [...new Set(rows.map((r) => `${shown(r.querySelector('.feed-short'))}/${shown(r.querySelector('.feed-text'))}`))];
  const ys = ui.yearRun.state();
  const cut = rows.map((r) => r.querySelector('.feed-text')).filter((n) => shown(n) && (n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1 || n.getBoundingClientRect().right > innerWidth)).map((n) => n.textContent);
  return { form: kinds.join() === 'true/false' ? 'short' : kinds.join() === 'false/true' ? 'full' : kinds.join(), cut, hint: document.querySelector('.feed-hint').textContent, wide: document.documentElement.scrollWidth > innerWidth, state: JSON.stringify(ui.app.state), run: [ys.paused, ys.fast, ys.ticking] };
});
const nextStep = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  const day = ui.app.state.day;
  const lim = performance.now() + 8000;
  while (ui.app.state.day === day && performance.now() < lim) await new Promise((r) => setTimeout(r, 5));
  return { t: performance.now(), wait: ui.yearRun.state().wait, moved: ui.app.state.day > day, screen: ui.app.screen };
});

for (const fast of [false, true]) {
  sized(`year feed tap ${fast ? 'fast' : 'running'}`, async (t) => {
    const { browser } = t;
    await toLong(t, fast);
    const first = await nextStep(browser); // 1歩目の直後から数える
    expect([first.moved, first.screen]).toEqual([true, 'year']);
    const a = await look(browser);
    expect([a.form, a.hint, a.run]).toEqual(['short', '押すと全文', [false, fast, true]]);
    // 押すたびに、その1回の始末の前と後で、進みのタイマーに触ったか・描き直したか・state が変わったかを見る（早送りでは押す間に1歩が挟まりうる）。
    // 1歩ごとの時刻も残す
    await browser.evaluate(() => {
      const ui = globalThis.Dopa.ui;
      const at = () => ({ list: document.querySelector('.feed'), state: ui.app.state, timers: log.timers });
      const log = { timers: 0, taps: [], steps: [] };
      window.__touch = log;
      let from = null;
      for (const k of ['setTimeout', 'clearTimeout']) { const f = window[k].bind(window); window[k] = (...x) => { log.timers += 1; return f(...x); }; }
      window.addEventListener('click', () => { from = at(); }, true);
      window.addEventListener('click', () => { const to = at(); log.taps.push([to.list === from.list, to.state === from.state, to.timers - from.timers]); });
      let day = ui.app.state.day;
      new MutationObserver(() => {
        if (ui.app.state.day === day) return;
        day = ui.app.state.day;
        log.steps.push({ t: performance.now(), wait: ui.yearRun.state().wait });
      }).observe(document.getElementById('app'), { childList: true });
    });
    await browser.locator(LINE).first().click();
    const b = await look(browser);
    expect([b.form, b.hint, b.cut, b.wide, b.run]).toEqual(['full', '押すと短く', [], false, [false, fast, true]]);
    await browser.locator(LINE).first().click();
    const c = await look(browser);
    expect([c.form, c.hint, c.run]).toEqual(['short', '押すと全文', [false, fast, true]]);
    await browser.locator(LINE).first().click();
    // 3回押しても、どの1歩も元の待ちのとおりに来る（延びも縮みもしない）。開いた形は、進んでも続く
    const step = await nextStep(browser);
    expect([step.moved, step.screen]).toEqual([true, 'year']);
    const touch = await browser.evaluate(() => window.__touch);
    expect(touch.taps).toEqual([[true, true, 0], [true, true, 0], [true, true, 0]]);
    [{ t: first.t, wait: first.wait }, ...touch.steps].forEach((x, i, all) => {
      if (i === 0) return;
      expect(x.t - all[i - 1].t).toBeGreaterThanOrEqual(all[i - 1].wait - EARLY);
      expect(x.t - all[i - 1].t).toBeLessThanOrEqual(all[i - 1].wait + LATE);
    });
    const d = await look(browser);
    expect([d.form, d.hint, d.cut, d.run]).toEqual(['full', '押すと短く', [], [false, fast, true]]);
    // 止めているあいだに押しても、進み始めない
    await browser.locator('.y-pause').click();
    const p = await look(browser);
    await browser.locator(LINE).first().click();
    const q = await look(browser);
    expect([p.form, q.form, p.run, q.run]).toEqual(['full', 'short', [true, fast, false], [true, fast, false]]);
    expect(p.state === q.state).toBe(true);
  });
}

// ---- 送って読んでいる途中 ----
// 年表を at の割合（0.5 は真ん中、1 はいちばん下）まで送り、箱の真ん中の行を「読んでいた行」として覚える
const startReading = (browser, at = 0.5) => browser.evaluate((k) => {
  const list = document.querySelector('.feed');
  const o = window.__t.box(list);
  list.scrollTop = (list.scrollHeight - list.clientHeight) * k;
  const row = [...list.querySelectorAll('.feed-line')].find((r) => window.__t.box(r).bottom > o.top + o.height / 2);
  window.__reading = row.querySelector('.feed-date').textContent + row.querySelector('.feed-text').textContent;
  return { room: list.scrollHeight - list.clientHeight, rows: list.querySelectorAll('[data-kind]').length, scroll: list.scrollTop, y: Math.round(window.__t.box(row).top - o.top), box: Math.round(o.height) };
}, at);
const readingNow = (browser) => browser.evaluate(() => {
  const list = document.querySelector('.feed');
  const o = window.__t.box(list);
  const row = [...list.querySelectorAll('.feed-line')].find((r) => r.querySelector('.feed-date').textContent + r.querySelector('.feed-text').textContent === window.__reading);
  const r = window.__t.box(row);
  return { inside: r.top >= o.top - 1 && r.bottom <= o.bottom + 1, scroll: Math.round(list.scrollTop), y: Math.round(r.top - o.top), rows: list.querySelectorAll('[data-kind]').length };
});

sized('year feed reading while running', async (t) => {
  const { browser } = t;
  await toLong(t, false);
  expect((await nextStep(browser)).moved).toBe(true);
  const from = await startReading(browser);
  expect(from.room).toBeGreaterThan(40); // 送れる長さがある
  const places = [];
  for (let i = 0; i < 3; i++) {
    expect((await nextStep(browser)).screen).toBe('year');
    places.push(await readingNow(browser));
  }
  console.log(`[読んでいる行] ${t.label}：始め y=${from.y}（箱 ${from.box}）→ ${places.map((p) => `y=${p.y}・送り ${p.scroll}・${p.rows}行`).join(' → ')}`);
  expect(places[2].rows).toBeGreaterThan(from.rows); // 新しい行が来た
  expect(places.map((p) => p.inside)).toEqual([true, true, true]);
});

sized('year feed reading then pause', async (t) => {
  const { browser } = t;
  await toLong(t, false);
  expect((await nextStep(browser)).moved).toBe(true);
  const from = await startReading(browser);
  await browser.locator('.y-pause').click();
  const p = await readingNow(browser);
  console.log(`[読んでいる行] ${t.label}：始め y=${from.y} → 止めたあと y=${p.y}・送り ${p.scroll}`);
  expect(p.inside).toBe(true);
});

sized('year feed reading full text', async (t) => {
  const { browser } = t;
  await toLong(t, false);
  await browser.locator('.y-pause').click();
  for (const part of [0.5, 1]) {
    const from = await startReading(browser, part);
    const at = await browser.evaluate(() => { const o = window.__t.box(document.querySelector('.feed')); return { x: o.left + o.width / 2, y: o.top + o.height / 2 }; });
    const seen = [];
    for (let i = 0; i < 2; i++) { // 読んでいる行を押して全文、もう一度で短い形
      await browser.mouse.move(at.x, at.y);
      await browser.mouse.down();
      await browser.mouse.up();
      seen.push(await readingNow(browser));
    }
    console.log(`[読んでいる行] ${t.label}（${part === 1 ? 'いちばん下' : '真ん中'}）：始め y=${from.y}（箱 ${from.box}）→ 全文 y=${seen[0].y} → 短い形 y=${seen[1].y}`);
    expect.soft(seen.map((s) => s.inside), part === 1 ? 'いちばん下まで送ったとき' : '真ん中まで送ったとき').toEqual([true, true]); // 押した行の全文が、その場で読める
  }
});

// ---- 目立つ行 ----
sized('year feed alerts', async (t) => {
  const { browser, label } = t;
  await begin(t);
  const total = { alert: {}, paid: 0, plain: 0 };
  for (let n = 0; n < 8; n++) {
    for (let year = 1; year <= 3; year++) {
      const at = await browser.evaluate(([from, k, y]) => {
        const ui = globalThis.Dopa.ui;
        if (y === 1) ui.startGame(from + k);
        // その年の最後の年の進行（年表がいちばん長い）。更迭ならそこまで
        const ok = ui.drive((v, s) => s.phase === 'ending' || (s.year === y && s.phase === 'year' && v.daysLeft <= 3), ui.signWith((o) => !!o.nominee));
        if (!ok || ui.app.state.phase !== 'year') return false;
        ui.yearRun.reset(true);
        ui.app.events = [];
        ui.route();
        return true;
      }, [SEED, n, year]);
      if (!at) break;
      for (const form of ['short', 'full']) {
        const r = await browser.evaluate(() => {
          const v = window.__t.view();
          const want = v.feed.filter((f) => f.major);
          const rows = [...document.querySelectorAll('.feed [data-kind]')];
          const list = document.querySelector('.feed');
          const base = getComputedStyle(list).backgroundColor;
          const bad = [];
          const out = { alert: [], paid: 0, plain: 0 };
          rows.forEach((n, i) => {
            if (want[i].kind === 'month') return;
            const cs = getComputedStyle(n);
            const colored = !['rgba(0, 0, 0, 0)', base].includes(cs.backgroundColor);
            const marks = [...n.querySelectorAll('.feed-ic *')].filter((x) => !x.children.length && x.textContent.trim() === '!' && window.__t.shown(x) && window.__t.box(x).width >= 10);
            if (colored !== want[i].alert || (marks.length === 1) !== want[i].alert) bad.push([want[i].text, colored, marks.length]);
            if (want[i].alert) out.alert.push(want[i].kind);
            else if (want[i].delta < 0) out.paid += 1;
            else out.plain += 1;
            if (want[i].alert && marks[0]) { // 印は送って見えるところに出したとき、隠れていない
              n.scrollIntoView({ block: 'nearest' });
              if (!window.__t.seen(marks[0])) bad.push([want[i].text, '印が隠れている']);
            }
          });
          if (rows.length !== want.length) bad.push([rows.length, want.length]);
          list.scrollTop = 0;
          return { bad, out };
        });
        expect(r.bad).toEqual([]);
        if (form === 'short') {
          for (const k of r.out.alert) total.alert[k] = (total.alert[k] || 0) + 1;
          total.paid += r.out.paid;
          total.plain += r.out.plain;
        }
        await waitGuard(browser);
        await browser.locator(LINE).first().click();
      }
    }
  }
  console.log(`[目立つ行] ${label}：${JSON.stringify(total)}`);
  for (const k of ['trouble', 'singer', 'money']) expect(total.alert[k]).toBeGreaterThan(0); // トラブル・引退宣言・お金の困りごとを、どれも1つは見た
  expect(total.paid).toBeGreaterThan(20); // 自分で決めた支払いは目立たない
});

// ---- 今年の方針 ----
// いまの画面の方針の部品。text は元の字、seen は目に見えるか（切れていない）、k は字の詰まり（1 は詰めていない）
const readPolicy = (browser) => browser.evaluate(() => {
  const D = globalThis.Dopa;
  const { view, seen, box, shown } = window.__t;
  const v = view();
  const plan = D.config.plan;
  const ch = D.ui.app.state.choices || {};
  const theme = plan.themes.find((x) => x.id === ch.theme) || null;
  const host = plan.hosts.find((x) => x.id === ch.host) || null;
  const part = (key) => {
    const all = [...document.querySelectorAll(`[data-policy="${key}"]`)];
    if (!all.length) return null;
    const n = all[0];
    const inner = n.closest('.fitn-in');
    const k = inner && shown(inner) ? box(inner).width / parseFloat(getComputedStyle(inner).width) : 1;
    // 部品の字の終わりが、部品を入れた箱（切る箱）の中にある
    const wrap = n.closest('.pl-line, .bk-rest, .pl-box, .bk-title') || n.parentElement;
    const inside = box(n).right <= box(wrap).right + 1 && box(n).left >= box(wrap).left - 1;
    return { n: all.length, text: n.textContent, seen: seen(n) && inside, hidden: !shown(n), k: Math.round(k * 100) / 100 };
  };
  const binds = v.policy.binds.map((b) => {
    const s = b.singerId ? v.singers.find((x) => x.id === b.singerId) : null;
    const open = b.key === 'castCount' ? b.count < b.value : b.key === 'nominate' ? !b.off && !s.booked : false;
    return { key: b.key, open, sponsor: b.sponsorId, singer: s && s.name, count: b.count ?? null, value: b.value ?? null };
  });
  const chip = document.querySelector('.pl-bind');
  const bar = document.querySelector('.pl-box .bd-bar');
  const demands = (v.booking || v.offer || {}).demands || [];
  const dm = document.querySelector('.bk-demand');
  return {
    screen: D.ui.app.screen,
    want: { theme: theme && theme.name, favors: theme && theme.favors, host: host && host.short, target: `${v.target.toFixed(D.config.rating.decimals)}%` },
    theme: part('theme'),
    host: part('host'),
    target: part('target'),
    favors: document.querySelector('.pl-f') && { text: document.querySelector('.pl-f').textContent, seen: seen(document.querySelector('.pl-f')) },
    binds,
    chip: chip && { text: chip.textContent, kept: chip.getAttribute('data-kept'), seen: seen(chip) },
    bar: bar && { text: bar.textContent, seen: [...bar.querySelectorAll('.bd')].every(seen), noms: [...bar.querySelectorAll('[data-bind="nominate"]')].map((x) => x.textContent), casts: [...bar.querySelectorAll('[data-sponsor-of]')].map((x) => [x.getAttribute('data-sponsor-of'), x.textContent]) },
    demands: demands.map((d) => ({ id: d.sponsorId, ok: d.ok, count: d.count, value: d.value })),
    demand: dm && { seen: seen(dm), ok: dm.getAttribute('data-demand-ok'), rows: [...dm.querySelectorAll('[data-demand]')].map((x) => [x.getAttribute('data-demand'), x.textContent]) },
    wide: document.documentElement.scrollWidth > innerWidth,
  };
});
function expectPolicy(p, where) {
  const card = p.screen === 'booking' || p.screen === 'offer'; // 題の右のテーマの札と、2行目の残り
  const theme = p.want.theme ? (card ? p.want.theme : p.screen === 'year' ? `テーマ${p.want.theme}${p.want.favors}` : `テーマ${p.want.theme}`) : 'テーマはまだ決めていない';
  expect([where, p.theme && [p.theme.n, p.theme.text, p.theme.seen]]).toEqual([where, [1, theme, true]]);
  if (p.want.host) expect([where, p.host && [p.host.n, p.host.text]]).toEqual([where, [1, `司会${p.want.host}`]]);
  else expect([where, p.host]).toEqual([where, null]);
  expect([where, p.target && [p.target.n, p.target.text]]).toEqual([where, [1, `目標${p.want.target}`]]);
  if (p.screen === 'year' && p.want.theme) expect([where, p.favors]).toEqual([where, { text: p.want.favors, seen: true }]);
  for (const key of ['host', 'target']) if (p[key] && !(card && p[key].hidden)) expect([where, key, p[key].seen]).toEqual([where, key, true]);
  expect([where, p.wide]).toEqual([where, false]);
}
function expectPromise(p, where) {
  const open = p.binds.filter((b) => b.open);
  if (!p.binds.length) {
    expect([where, p.chip, p.bar]).toEqual([where, null, null]);
    return;
  }
  expect([where, p.chip]).toEqual([where, { text: open.length ? '約束 まだ' : '約束 ✓', kept: open.length ? '0' : '1', seen: true }]);
  if (!open.length) {
    expect([where, p.bar]).toEqual([where, null]);
    return;
  }
  const casts = open.filter((b) => b.key === 'castCount');
  const noms = open.filter((b) => b.key === 'nominate');
  expect([where, p.bar && p.bar.seen]).toEqual([where, true]);
  expect([where, p.bar.casts.map((x) => x[0])]).toEqual([where, casts.map((b) => b.sponsor)]);
  casts.forEach((b, i) => expect(p.bar.casts[i][1]).toMatch(new RegExp(`${b.count}/${b.value}組$`)));
  expect([where, p.bar.noms.length]).toEqual([where, noms.length]);
  noms.forEach((b, i) => expect(p.bar.noms[i]).toContain(b.singer));
}

// テーマと司会の組み合わせを替えて、企画会議の前から曲順まで、年の進行に戻るたびと、方針の出る画面ごとに読む。
// 契約はどの年も2社：指名のある社（nominee）か、出演の要求のある社（castCount）を先に選ぶ
sized('year policy walk', async (t) => {
  const { browser, label } = t;
  await begin(t);
  const SCREENS = ['booking', 'offer', 'stage', 'order'];
  const stat = { hidden: {}, minK: 1, chips: {}, seq: [], reads: 0 };
  for (let n = 0; n < 6; n++) {
    let chips = '';
    await browser.evaluate(([from, k]) => {
      const D = globalThis.Dopa;
      const ui = D.ui;
      ui.startGame(from + k);
      ui.yearRun.reset(true);
      const p = D.config.plan;
      const theme = p.themes[k % p.themes.length].id;
      const host = p.hosts[(k + Math.floor(k / 3)) % p.hosts.length].id;
      const sign = ui.signWith((o) => D.config.sponsor.options.find((x) => x.id === o.id).binds.some((b) => b.key === (k % 2 ? 'nominate' : 'castCount')));
      window.__pick = (s, acts) => {
        if (s.phase === 'plan') {
          const v = D.engine.view(s).plan;
          if (!v.themes.find((x) => x.id === theme).picked) return acts.find((a) => a.type === 'pickTheme' && a.theme === theme);
          if (!v.hosts.find((x) => x.id === host).picked) return acts.find((a) => a.type === 'pickHost' && a.host === host);
          return acts.find((a) => a.type === 'proceed');
        }
        return sign(s, acts);
      };
      ui.app.events = [];
      ui.route();
    }, [SEED, n]);
    const met = [];
    for (let i = 0; i < 40; i++) {
      const p = await readPolicy(browser);
      const where = `${label} seed ${SEED + n} ${p.screen}`;
      stat.reads += 1;
      met.push(p.screen);
      expectPolicy(p, where);
      if (p.screen === 'year') {
        expectPromise(p, where);
        const c = p.chip ? (p.chip.kept === '1' ? '✓' : 'ま') : '−';
        if (!chips.endsWith(c)) chips += c;
      } else if (p.demands.length) {
        // 出演交渉・打診の2行目：足りない社があればその社だけ、なければ全部。組数はエンジンのとおり、足りていれば「✓」
        const bad = p.demands.filter((d) => !d.ok);
        const rows = bad.length ? bad : p.demands;
        expect([where, p.demand && [p.demand.seen, p.demand.ok, p.demand.rows.map((x) => x[0])]]).toEqual([where, [true, bad.length ? '0' : '1', rows.map((d) => d.id)]]);
        rows.forEach((d, j) => expect(p.demand.rows[j][1]).toMatch(new RegExp(`${d.count}/${d.value}組${d.count >= d.value ? '✓' : ''}$`)));
      }
      for (const key of ['theme', 'host', 'target']) {
        if (!p[key]) continue;
        if (p[key].hidden) stat.hidden[`${p.screen}:${key}`] = (stat.hidden[`${p.screen}:${key}`] || 0) + 1;
        else if (p[key].k < stat.minK) { stat.minK = p[key].k; stat.minAt = where; }
      }
      const more = await browser.evaluate((screens) => {
        const ui = globalThis.Dopa.ui;
        const from = ui.app.state.phase;
        let left = false;
        // 次の「方針の出る画面」か、イベントを閉じて戻った年の進行まで
        const ok = ui.drive((v, s) => {
          if (s.phase !== from) left = true;
          return s.year > 1 || s.phase === 'show' || (left && (screens.includes(s.phase) || s.phase === 'year'));
        }, window.__pick);
        if (!ok) throw new Error(`先へ進めない（${ui.app.state.phase}）`);
        if (ui.app.state.year > 1 || ui.app.state.phase === 'show') return false;
        ui.app.events = [];
        ui.route();
        return true;
      }, SCREENS);
      if (!more) break;
    }
    expect([...new Set(met)].sort()).toEqual([...SCREENS, 'year'].sort());
    stat.seq.push(chips);
  }
  console.log(`[方針] ${label}：読んだ ${stat.reads}・約束の札 ${stat.seq.join(' ')}・いちばん詰まった字 ${stat.minK}（${stat.minAt}）・隠れた部品 ${JSON.stringify(stat.hidden)}`);
  expect(stat.seq.some((x) => /ま✓/.test(x))).toBe(true); // 「まだ」から「✓」に変わる年を見た
});
