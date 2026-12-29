// 【動き】早送りのボタン（画面 year・show。T-714 の差し戻しの直し。持ち主：e2e）
// - 字はいつも「早送り ×3」。押すと塗られて「オン」が付き、もう一度押すと消える（前は早送りのあいだ「ふつう ×1」になり、意味が逆に見えた）
// - 切りかえても、このボタンと隣の主ボタンの場所と大きさが変わらない（指の下のものが動かない）
//
// 見本で開く（年の進行は歩みが 1 秒ほどで、見ているあいだに画面が替わりうるため）。押すのは browser.mouse の本物の入力で、
// 2回とも同じ点（1回目の前のボタンの真ん中）を押す。早送りで本当に速くなることは、自己テストと booking の二度押しのテストが見る
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { SHORT_VIEWPORT, guard, pathOf, waitReady } from './support.mjs';

const LABEL = '早送り ×3';

const read = (browser, sel) => browser.evaluate((q) => {
  const ui = globalThis.Dopa.ui;
  const all = [...document.querySelectorAll(q)];
  const b = all[0];
  if (!b) return { error: `${q} がない` };
  const rect = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; };
  // 目に見えている字だけ：ボタンの中に収まり、ほかのものに隠れていない行
  const box = b.getBoundingClientRect();
  const lines = [...b.children].filter((x) => {
    const r = x.getBoundingClientRect();
    return r.height > 0 && r.top >= box.top && r.bottom <= box.bottom && r.left >= box.left && r.right <= box.right
      && x.scrollWidth <= x.clientWidth && b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }).map((x) => x.textContent);
  return {
    count: all.length,
    lines,
    text: b.textContent,
    pressed: b.getAttribute('aria-pressed'),
    fast: ui.pace.fast(),
    fill: getComputedStyle(b).backgroundColor,
    button: rect(b),
    primary: rect(document.querySelector('.screen > .actions [data-primary]')),
  };
}, sel);

const OFF = { lines: [LABEL], text: LABEL, pressed: 'false', fast: false };
const ON = { lines: [LABEL, 'オン'], text: `${LABEL}オン`, pressed: 'true', fast: true };
const look = (s) => ({ lines: s.lines, text: s.text, pressed: s.pressed, fast: s.fast });

// 年の進行は、入ってすぐのタップを受けない（H-065 (5)）
const waitGuard = (browser) => browser.evaluate(async () => {
  const ui = globalThis.Dopa.ui;
  const at = ui.app.screen === 'year' ? ui.yearRun.state().enteredAt : null;
  while (at !== null && performance.now() < at + ui.notice.tapGuardMs + 10) await new Promise((r) => setTimeout(r, 10));
});

async function toggles({ app, browser }, screen, preset, sel, first) {
  await app.open(pathOf({ screen, preset }, { selftest: false }));
  await waitReady(browser);
  const a = await read(browser, sel);
  expect(a.error).toBeUndefined();
  expect(a.count).toBe(1);
  expect(look(a)).toEqual(first);
  await waitGuard(browser);
  await browser.mouse.move(a.button[0] + a.button[2] / 2, a.button[1] + a.button[3] / 2);
  const seen = [a];
  for (const want of [first === OFF ? ON : OFF, first]) {
    await browser.mouse.down();
    await browser.mouse.up();
    const s = await read(browser, sel);
    expect(look(s)).toEqual(want);
    expect([s.button, s.primary]).toEqual([a.button, a.primary]); // 1px も動かない
    seen.push(s);
  }
  expect(seen[1].fill === a.fill).toBe(false); // 早送りのあいだだけ塗る
  expect(seen[2].fill).toBe(a.fill);
}

for (const [name, screen, preset, sel, first] of [
  ['pace year fast button', 'year', null, '.y-fast', OFF],
  ['pace year fast button on', 'year', 'fast', '.y-fast', ON],
  ['pace show fast button', 'show', 'mid', '.sh-fast', OFF],
]) {
  test(name, async ({ app, browser }) => {
    const net = await guard(browser);
    await toggles({ app, browser }, screen, preset, sel, first);
    const [w, h] = await browser.evaluate(() => [innerWidth, innerHeight]);
    if (w === 360 && h === 640) {
      await browser.setViewport(SHORT_VIEWPORT);
      await toggles({ app, browser }, screen, preset, sel, first);
    }
    expect([...await browser.evaluate(() => window.__dopaProblems || ['記録がない（guard を呼んでいない）']), ...net]).toEqual([]);
  });
}
