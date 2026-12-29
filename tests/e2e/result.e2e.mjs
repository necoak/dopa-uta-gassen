// 【動き】結果の「お金の使いみち」のまとめ（画面 result。T-611。持ち主：e2e）
// - まとめた数行の額の合計は、エンジンの内訳（view.result.spending）の合計と同じで、予算の合計から引くと「年末の予算の残り」になる
// - まとめの行の「内訳」を押すと、その種類の行が開き、もう一度で閉じる。開くと、エンジンの行が1つずつ、字と額のとおりに全部ある
// - 開いた内訳は、「勇退する」の1回目の描き直しでも閉じない。押しても state は変わらない
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, SHORT_VIEWPORT, guard, pathOf, waitReady } from './support.mjs';

const SEED = 1;
const SEEDS = 6;
const YEARS = 3;

const read = (browser) => browser.evaluate(() => {
  const ui = globalThis.Dopa.ui;
  const v = globalThis.Dopa.engine.view(ui.app.state);
  const yen = (t) => { const m = /^([−+±]?)([\d.]+)億円$/.exec(t); return m ? Math.round((m[1] === '−' ? -1 : 1) * Number(m[2]) * 10) : NaN; }; // 画面の字の額を 0.1億円の数で
  const shown = (el) => el.checkVisibility() && el.getBoundingClientRect().height > 0; // 閉じた <details> の中は、大きさがあっても見えない
  const rowOf = (n) => ({ label: n.querySelector('.rs-line-label').textContent, value: yen(n.querySelector('.rs-line-value').textContent), shown: shown(n) });
  const tops = [...document.querySelectorAll('[data-block="spending"] > .rs-lines > li')];
  return {
    screen: ui.app.screen,
    state: JSON.stringify(ui.app.state),
    lines: v.result.spending.map((x) => ({ label: x.label, value: Math.round(x.value * 10) })),
    total: Math.round(v.budget.total * 10),
    left: Math.round(v.result.leftAtEnd * 10),
    end: tops.filter((n) => n.matches('.is-total')).map(rowOf),
    tops: tops.filter((n) => !n.matches('.is-total')).map((n) => (n.matches('.rs-group')
      ? { group: n.getAttribute('data-group'), open: n.querySelector('details').open, ...rowOf(n.querySelector('summary')), rows: [...n.querySelectorAll('ul > li.rs-line')].map(rowOf) }
      : { group: null, ...rowOf(n) })),
    wide: document.documentElement.scrollWidth > innerWidth,
  };
});
const sum = (list) => list.reduce((a, x) => a + x.value, 0);
const sorted = (list) => list.map((x) => `${x.label}${x.value}`).sort();

function expectSums(r, where) {
  expect([where, r.screen, r.wide]).toEqual([where, 'result', false]);
  expect([where, r.tops.length <= 4, r.tops.every((x) => x.shown)]).toEqual([where, true, true]); // 司会・歌手・演出・そのほか
  expect([where, sum(r.tops)]).toEqual([where, sum(r.lines)]);
  for (const g of r.tops.filter((x) => x.group)) expect([where, g.group, g.value]).toEqual([where, g.group, sum(g.rows)]);
  expect([where, sorted(r.tops.flatMap((x) => (x.group ? x.rows : [x])))]).toEqual([where, sorted(r.lines)]); // 1行も落とさず、重ねない
  expect([where, r.end.map((x) => x.value), r.total + sum(r.lines)]).toEqual([where, [r.left], r.left]);
}

test('result spending', async ({ app, browser }) => {
  const net = await guard(browser);
  const body = async () => {
    await app.open(`${PAGE}?seed=${SEED}`);
    await waitReady(browser);
    await browser.locator('#app[data-screen="title"] [data-primary]').click();
    const stat = { years: 0, groups: {}, lines: 0 };
    for (let n = 0; n < SEEDS; n++) {
      for (let year = 1; year <= YEARS; year++) {
        const at = await browser.evaluate(([from, k, y]) => {
          const ui = globalThis.Dopa.ui;
          if (y === 1) ui.startGame(from + k);
          if (!ui.drive((v, s) => s.phase === 'ending' || (s.year === y && s.phase === 'result')) || ui.app.state.phase !== 'result') return false;
          ui.app.events = [];
          ui.route();
          return true;
        }, [SEED, n, year]);
        if (!at) break;
        const where = `seed ${SEED + n}・${year}年目`;
        const a = await read(browser);
        expectSums(a, where);
        const groups = a.tops.filter((x) => x.group);
        expect([where, groups.map((g) => [g.open, g.rows.some((x) => x.shown)])]).toEqual([where, groups.map(() => [false, false])]); // どの年も閉じて始まる
        stat.years += 1;
        stat.lines = Math.max(stat.lines, a.lines.length);
        for (const g of groups) {
          stat.groups[g.group] = (stat.groups[g.group] || 0) + 1;
          const sel = `[data-group="${g.group}"] summary`;
          await browser.locator(sel).click();
          const b = await read(browser);
          expect([where, b.tops.filter((x) => x.group).map((x) => x.open)]).toEqual([where, groups.map((x) => x.group === g.group)]); // 押した種類だけ開く
          expect([where, b.tops.find((x) => x.group === g.group).rows.every((x) => x.shown)]).toEqual([where, true]);
          expectSums(b, where);
          expect(b.state === a.state).toBe(true);
          await browser.locator(sel).click();
          const d = await read(browser);
          expect([where, d.tops.find((x) => x.group === g.group).open, d.tops.find((x) => x.group === g.group).rows.some((x) => x.shown)]).toEqual([where, false, false]);
        }
        if (groups.length) { // 開いたまま次の年へ：次の年は閉じて始まる（上の「どの年も閉じて始まる」で見る）
          await browser.locator(`[data-group="${groups[0].group}"] summary`).click();
        }
      }
    }
    console.log(`[お金の使いみち] ${JSON.stringify(stat)}`);
    expect(stat.years).toBeGreaterThan(SEEDS);
    expect(stat.groups.singer).toBe(stat.years); // 歌手の行は、どの年もまとめになる
    // 勇退を選べる年：「勇退する」の1回目は描き直すだけ。開いた内訳は開いたまま
    await app.open(pathOf({ screen: 'result', preset: 'retire' }, { selftest: false }));
    await waitReady(browser);
    const before = await read(browser);
    await browser.locator('[data-group="singer"] summary').click();
    await browser.locator('.rs-retire').click();
    expect(await browser.evaluate(() => document.querySelector('.rs-retire').textContent)).toBe('もう一度押すと勇退する');
    const c = await read(browser);
    expect([c.screen, c.tops.filter((x) => x.open).map((x) => x.group), c.state === before.state]).toEqual(['result', ['singer'], true]);
    expect(c.tops.find((x) => x.group === 'singer').rows.every((x) => x.shown)).toBe(true);
    expectSums(c, '勇退の1回目');
  };
  await body();
  const [w, h] = await browser.evaluate(() => [innerWidth, innerHeight]);
  if (w === 360 && h === 640) {
    await browser.setViewport(SHORT_VIEWPORT);
    await body();
  }
  expect([...await browser.evaluate(() => window.__dopaProblems || ['記録がない（guard を呼んでいない）']), ...net]).toEqual([]);
});
