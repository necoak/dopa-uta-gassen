'use strict';
// T-815 の検証（qa）。バランスの物差しの独立の突き合わせ。
// 正は docs/game-design.md 12節：「使い分ける人＝去年届かなかった年だけ券を使う人」、I1〜I7 の文。
// 遊び方（引き直さない・すぐ使い切る・使い分ける）と数え方を、ここで別に書き、少ない人数で Dopa.sim の結果と照らす。
// sim.js の数え方（playRun・stats）は使わない。config の数（5年・2年・10枚）が企画書の文と同じことは tests/engine/sim-goals.test.mjs が見る。
// 数そのもの（合否）は見ない（値合わせ T-816 で動く）

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('../helpers/engine.js');

const N = 40; // 人数（速さのための道具の数。3つの遊び方で約100年ずつ以上）

// 1プレイを、公開の apply・actions・view だけで遊び、年ごとの事実を書き留める
function play(D, seed, how, onDecide) {
  const E = D.engine;
  const maxPoints = D.show.maxPoints();
  let state = E.create({ seed, mode: 'normal' });
  let missedLastYear = false;
  let fired = false;
  const years = [];
  let lastGroupCanDecide = null;
  for (let step = 0; state.phase !== 'ending'; step += 1) {
    assert.ok(step < 100000, '終わらない');
    const acts = E.actions(state);
    if (state.phase === 'result') {
      const view = E.view(state);
      years.push({ canDecide: lastGroupCanDecide, tickets: view.tickets });
      missedLastYear = !state.judged.met;
      fired = state.judged.verdict === 'fired';
      if (!fired && state.year >= D.config.sim.yearCap) break;
    }
    // 勇退はしない。引き直しは歌手ガチャだけ
    let action = acts.find((a) => a.type !== 'redraw' && a.type !== 'retire');
    const redraws = state.phase === 'cast' ? acts.filter((a) => a.type === 'redraw') : [];
    if (redraws.length && how !== 'none') {
      const { lineup } = E.view(state);
      const uses = how === 'spend' || (missedLastYear && lineup.forecast.base < lineup.forecast.target);
      if (uses) {
        // 上乗せのいちばん小さい組（同じなら先の組）
        action = redraws.reduce((best, a) => (lineup.rows[a.at].power < lineup.rows[best.at].power ? a : best));
      }
    }
    if (onDecide) onDecide(state, action);
    const result = E.apply(state, action);
    state = result.state;
    for (const e of result.events) {
      assert.notEqual(e.type, 'rejected', JSON.stringify(e));
      if (e.type === 'showEnded') {
        // 最後の組が歌う前、その組の側が同点か負けで、差が1組の最高点以下＝最後の1組で勝敗が決まりうる（docs/api.md 6節）
        const last = state.show.results[state.show.results.length - 1];
        const scores = state.show.scores;
        const other = Object.keys(scores).find((k) => k !== last.team);
        const gap = scores[other] - (scores[last.team] - last.score);
        lastGroupCanDecide = gap >= 0 && gap <= maxPoints;
      }
    }
  }
  return { fired, years };
}

function measure(D, how) {
  const runs = Array.from({ length: N }, (_, i) => play(D, i + 1, how));
  const years = runs.flatMap((r) => r.years);
  const c = D.config;
  return {
    years: years.length,
    survive5Rate: runs.filter((r) => r.years.length >= c.sim.surviveYears).length / N,
    firedFastRate: runs.filter((r) => r.fired && r.years.length <= c.producer.missLimit).length / N,
    decidedAtLastRate: years.filter((y) => y.canDecide).length / years.length,
    ticketsBadRate: years.filter((y) => y.tickets === 0 || y.tickets >= c.sim.ticketsOver).length / years.length,
  };
}

test('T-815：3つの遊び方を別に書いて遊んだ I1・I2・I3・I4・I6・I7 の値が、Dopa.sim.stats と同じ（同じシード）', () => {
  const D = loadEngine();
  for (const how of ['none', 'spend', 'save']) {
    const mine = measure(D, how);
    const theirs = D.sim.stats(D.sim.many({ n: N, mode: 'normal', policy: how, seedFrom: 1 }));
    for (const key of Object.keys(mine)) {
      assert.ok(Math.abs(mine[key] - theirs[key]) < 1e-9, `${how} の ${key}：別に数えると ${mine[key]}、sim は ${theirs[key]}`);
    }
  }
});

test('T-815：遊び方の AI（Dopa.sim.decide）は、1手ごとに企画書の遊び方どおり（使い分ける人は、届かなかった次の年だけ、見込みが目標に届くまで）', () => {
  const D = loadEngine();
  const seen = { redraw: 0, stopAtTarget: 0, holdBecauseMet: 0 };
  for (const how of ['none', 'spend', 'save']) {
    for (let seed = 1; seed <= 14; seed += 1) {
      play(D, seed, how, (state, action) => {
        const theirs = D.sim.decide(state, how);
        assert.deepEqual([theirs.type, theirs.at], [action.type, action.at], `${how} seed ${seed} ${state.year}年目 ${state.phase}`);
        if (action.type === 'redraw') seen.redraw += 1;
        if (how === 'save' && state.phase === 'cast' && action.type === 'proceed' && state.tickets > 0) {
          if (state.missStreak === 0) seen.holdBecauseMet += 1;
          else seen.stopAtTarget += 1;
        }
      });
    }
  }
  // 分かれ目を本当に通っていること（通っていなければ、この確かめは空）
  assert.ok(seen.redraw > 80 && seen.stopAtTarget > 0 && seen.holdBecauseMet > 0, JSON.stringify(seen));
});

test('T-815：遊び方の AI は結果を先に見ない（state の乱数の続きや、運の当たり外れを決めるシードを変えても、歌手ガチャの判断は同じ）', () => {
  const D = loadEngine();
  let checked = 0;
  let withLuck = 0;
  for (const how of ['spend', 'save']) {
    for (let seed = 1; seed <= 14; seed += 1) {
      play(D, seed, how, (state) => {
        if (state.phase !== 'cast' || state.gacha.stage !== 'done') return;
        const want = D.sim.decide(state, how);
        for (const change of [{ rng: (state.rng ^ 0x5a5a5a5a) >>> 0 }, { seed: state.seed + 987654 }]) {
          const got = D.sim.decide(Object.assign({}, state, change), how);
          assert.deepEqual([got.type, got.at], [want.type, want.at], `${how} seed ${seed} ${state.year}年目 ${JSON.stringify(change)}`);
        }
        checked += 1;
        if (D.lineup.castOf(state).some((s) => D.lineup.luckOf(state, s))) withLuck += 1;
      });
    }
  }
  assert.ok(checked > 100 && withLuck > 50, `${checked} ${withLuck}`);
});
