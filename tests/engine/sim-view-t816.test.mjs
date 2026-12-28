// T-816（道具）：遊び方の AI が見る数（Dopa.engine.simView）は、画面に出る view の同じ欄とまったく同じ。sim は view を丸ごと作らない（速さのため）。
// AI が結果（運の当たり外れ・乱数の続き）を先に見る道を作らないこと、も見る。決め方そのものは draw-t806.test.mjs の (8) と sim-ai.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const plain = (v) => JSON.parse(JSON.stringify(v));
const PLAYS = ['none', 'spend', 'save'];

// 3つの遊び方で遊び、歌手ガチャと演出・ゲストガチャの state ごとに see(state) を呼ぶ
function walk(D, seeds, see) {
  const E = D.engine;
  for (const play of PLAYS) {
    for (let seed = 1; seed <= seeds; seed += 1) {
      let state = E.create({ seed });
      for (let i = 0; i < 3000 && state.phase !== 'ending' && !(state.phase === 'result' && state.year >= 4); i += 1) {
        if (state.phase === 'cast' || state.phase === 'stage') see(state, `${play} seed ${seed} ${state.year}年目 ${state.phase} ${state.gacha.stage}`);
        state = E.apply(state, D.sim.decide(state, play)).state;
      }
    }
  }
}

const read = (D, state) => {
  const s = D.engine.simView(state);
  return plain({ missStreak: s.missStreak, target: s.target, powers: s.powers(), base: s.base() });
};

test('simView の4つは、view の missStreak・lineup.forecast の target と base・lineup.rows の power と同じ（引く前・引いたあと・引き直したあと・演出を引いたあと）', () => {
  const D = loadEngine();
  const seen = { ready: 0, cast: 0, redrawn: 0, stage: 0, missed: 0, luck: 0 };
  walk(D, 12, (state, name) => {
    const v = plain(D.engine.view(state));
    const got = read(D, state);
    assert.deepEqual(Object.keys(D.engine.simView(state)), ['missStreak', 'target', 'powers', 'base'], '見せるものを増やすときは、view に出ているものかを確かめる');
    assert.equal(got.missStreak, v.missStreak, name);
    assert.equal(got.target, v.lineup.forecast.target, name);
    assert.equal(got.base, v.lineup.forecast.base, name);
    assert.deepEqual(got.powers, v.lineup.rows.map((r) => r.power).filter((x) => x !== null), name);
    if (!state.cast.length) seen.ready += 1;
    else {
      assert.equal(got.powers.length, v.lineup.rows.length, name);
      seen[state.phase] += 1;
      if (state.gacha.seen.length > state.cast.length) seen.redrawn += 1;
      if (state.missStreak) seen.missed += 1;
      if (D.lineup.castOf(state).some((s) => D.lineup.luckOf(state, s))) seen.luck += 1;
    }
  });
  for (const [key, n] of Object.entries(seen)) assert.ok(n > 20, `足場：${key} が ${n}`);
});

test('simView は結果を先に見ない：運の当たり外れ（lineup.luckOf）を求めず、本筋の乱数の続きで変わらず、state を書き換えない', () => {
  const D = loadEngine();
  const E = loadEngine();
  E.lineup.luckOf = () => {
    throw new Error('運の当たり外れを読んだ');
  };
  let n = 0;
  walk(D, 6, (state, name) => {
    if (!state.cast.length) return;
    const want = read(D, state);
    const before = JSON.stringify(state);
    assert.deepEqual(read(E, state), want, name);
    assert.deepEqual(read(E, { ...state, rng: (state.rng ^ 0x5a5a5a5a) >>> 0 }), want, name);
    assert.equal(JSON.stringify(state), before, `${name}：state を書き換えた`);
    n += 1;
  });
  assert.ok(n > 100, `${n}`);
});

test('sim は view を1回も作らず、見込みを求めるのは、使い分ける人が去年届かなかった年の歌手ガチャだけ', () => {
  const D = loadEngine();
  const E = loadEngine();
  E.engine.view = () => {
    throw new Error('sim が view を作った');
  };
  let bases = 0;
  const { forecastAvg } = E.show;
  E.show.forecastAvg = (state) => {
    assert.ok(state.phase === 'cast' && state.missStreak > 0, `${state.phase} missStreak ${state.missStreak}`);
    bases += 1;
    return forecastAvg(state);
  };
  for (const policy of PLAYS) {
    bases = 0;
    for (let seed = 1; seed <= 8; seed += 1) {
      const o = { seed, mode: 'normal', policy };
      assert.deepEqual(plain(E.sim.playRun(o)), plain(D.sim.playRun(o)));
    }
    assert.equal(bases > 0, policy === 'save', policy);
  }
});
