'use strict';
// 出場が8組より少ない年の、曲順の位置の名前（持ち主：qa。回434。T-711 の検証で足した）。
// 企画書16.2「声がけの枠は6つ：はじめの2組（1番目・2番目）、中締め（前半の終わり）、イベント枠、トリ、大トリ」、
// 16.7（D-074 (b2)）「はじめの2組＝1・2番目、中締め＝前半の最後、イベント枠＝後ろから3番目、トリ＝最後から2番目、大トリ＝最後」。
// 8組の位置（1・2・4・6・7・8番目）は uta-booking.test.js が見る。ここは、降板で枠を詰めた年（7組・6組）。
// 画面（order・show）はこの view の slotKey をそのまま位置の名前にする。
// 中締めは、組の数が奇数の年の「前半の終わり」が企画書から1つに決まらないので、前半と後半の境目の2つの位置のどちらでもよい。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

const KEYS = ['opener1', 'opener2', 'midpoint', 'feature', 'tori', 'ootori'];
const WANT = [7, 6]; // 見る組の数
const SEEDS = 600;

// 降板は「枠を詰める」で手当てする（組が減る）。ほかは balanced の AI
function shortOrders() {
  const x = D.load();
  const found = new Map();
  for (let seed = 1; seed <= SEEDS && found.size < WANT.length; seed += 1) {
    let state = x.E.create({ seed });
    for (let step = 0; step < 3000; step += 1) {
      const view = x.E.view(state);
      if (view.year > 2) break;
      const acts = x.E.actions(state);
      if (!acts.length) break;
      const n = state.phase === 'order' ? view.order.slots.length : null;
      if (WANT.includes(n) && !found.has(n)) found.set(n, { seed, x, state });
      const shrink = state.phase === 'trouble' ? acts.find((a) => a.type === 'shrink') : null;
      state = x.E.apply(state, state.phase === 'year' ? acts[0] : shrink || x.Dopa.sim.decide(state, 'balanced')).state;
    }
  }
  return found;
}

function checkKeys(slots, label) {
  const n = slots.length;
  const at = {};
  Array.from(slots).forEach((s, i) => {
    if (s.slotKey) at[s.slotKey] = i;
  });
  assert.deepEqual(Array.from(slots).map((s) => s.slotKey).filter(Boolean), KEYS, `${label}：6つの枠が、曲順の前からこの順に1つずつ`);
  assert.deepEqual([at.opener1, at.opener2], [0, 1], `${label}：はじめの2組は1・2番目`);
  assert.ok([Math.floor(n / 2) - 1, Math.ceil(n / 2) - 1].includes(at.midpoint), `${label}：中締めは前半の終わり（${at.midpoint + 1}番目／${n}組）`);
  assert.equal(at.feature, n - 3, `${label}：イベント枠は後ろから3番目`);
  assert.deepEqual([at.tori, at.ootori], [n - 2, n - 1], `${label}：トリ・大トリは最後の2組`);
}

test('16.2・16.7 出場が7組・6組の年も、曲順と本番の位置の名前は6つの枠の位置（はじめの2組・前半の終わり・後ろから3番目・最後の2組）', () => {
  const found = shortOrders();
  for (const n of WANT) assert.ok(found.has(n), `${n}組の曲順の発表が seed 1〜${SEEDS} にない`);
  for (const [n, { seed, x, state }] of found) {
    const order = JSON.parse(JSON.stringify(x.E.view(state).order));
    checkKeys(order.slots, `seed ${seed}・曲順・${n}組`);
    // 曲順の発表を開いた時点で、何もしていないのに調整は出ない
    assert.equal(order.adjust.length, 0, `seed ${seed}・${n}組：開いた時点で調整がある`);
    // 本番の view も同じ
    let t = x.E.apply(state, x.E.actions(state).find((a) => a.type === 'proceed')).state;
    for (let step = 0; step < 200 && t.phase !== 'show'; step += 1) {
      const acts = x.E.actions(t);
      t = x.E.apply(t, t.phase === 'year' ? acts[0] : x.Dopa.sim.decide(t, 'balanced')).state;
    }
    assert.equal(t.phase, 'show', `seed ${seed}：本番に着かない`);
    const show = JSON.parse(JSON.stringify(x.E.view(t).show));
    if (show.slots.length === n) checkKeys(show.slots, `seed ${seed}・本番・${n}組`);
  }
});
