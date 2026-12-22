// 全画面と全見本を開き、自己テストの合否・横スクロール・例外・外部への通信を確かめてから、基準画像と比べる（S-01。持ち主：e2e）
// 高さ560でも収める約束の画面（support.mjs の SHORT_SCREENS）は、360×640 の環境で 360×560 も回す
//
// 確かめは全部 soft にする（H-065 (2)）。硬い expect が落ちるとそれだけがテストの失敗になり、その前の soft の失敗（自己テスト・横スクロール・例外）は
// 画面の出力に出ない（trace.md の「Also failed」にだけ残る。同梱の説明書 reference/expect.mdx「Soft assertions」）。
// 全部 soft なら、テストの不合格は変わらず（soft の失敗が1つでもあれば不合格）、どの失敗も1つの一覧に並ぶ
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { SHOT, SHORT_SCREENS, SHORT_VIEWPORT, guard, loadTargets, readSelftest, settle } from './support.mjs';

function check(r, net) {
  const at = `${r.innerWidth}x${r.innerHeight}`; // どの大きさでの失敗かを一覧で見分ける字
  expect.soft(r.failed, `自己テストの不合格（${at}）`).toEqual([]);
  expect.soft(r.scrollWidth, `横スクロール（${at}）`).toBeLessThanOrEqual(r.innerWidth);
  expect.soft([...r.problems, ...net], `例外・console.error・外部への通信（${at}）`).toEqual([]);
}

for (const t of loadTargets()) {
  test(t.name, async ({ app, screen, browser }) => {
    const net = await guard(browser);
    await app.open(t.path);
    const r = await readSelftest(browser);
    check(r, net);
    await settle(browser);
    // この画像が違う・ない（M6 は基準画像が0枚。D-064 (2)）ときも、テストを止めずに下の 360×560 の確かめまで回す
    await expect.soft(screen).toHaveScreenshot(`${t.name}.png`, SHOT);

    if (SHORT_SCREENS.includes(t.screen) && r.innerWidth === 360 && r.innerHeight === 640) {
      const size = `${SHORT_VIEWPORT.width}x${SHORT_VIEWPORT.height}`;
      try {
        await browser.setViewport(SHORT_VIEWPORT);
        await app.open(t.path);
        const short = await readSelftest(browser);
        check(short, net);
        await settle(browser);
        await expect.soft(screen).toHaveScreenshot(`${t.name}-${size}.png`, SHOT);
      } catch (e) {
        // 開けない・読めないなどで途中で止まったときも不合格にする。投げ直すと、上の soft の失敗が画面の出力から消える
        expect.soft(String((e && e.message) || e), `${size} の確かめが途中で止まった`).toBe('');
      }
    }
  });
}
