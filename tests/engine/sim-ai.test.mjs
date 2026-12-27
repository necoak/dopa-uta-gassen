// ドパ歌のバランス検証の入口（Dopa.sim.decide・playRun・many・stats）と2つの AI（docs/api.md 9.5節。T-112）。
// 期待する決まりは docs/api.md 9.5節（RunSummary・yearRow の形、秒数の数え方、2つの AI の決め方の表）から写す。
// AI は view に出ている数だけを見る（state の中を覗かない）ことを、state を見張りつきの Proxy にして確かめる。
// 引き直し券の使い方の3つ（Dopa.sim.plays。T-806）は draw-t806.test.mjs。M8 の T-802b：年の中で選ぶ場面がなくなったので、場面ごとの決め方の項目と、なくなった仕組みの値の項目は仕組みごと消した（docs/api.md 13.8）

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { playYears } = require('../helpers/play-years.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const S = Dopa.sim;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const POLICIES = ['balanced', 'popular'];
// いまの目標では2年で更迭になる（点の決まりを作る前。T-805・T-815 で測り直す）ので、何年も続くプレイは目標を下げたエンジンで見る（足場）
const LONG = loadEngine();
LONG.config.producer.targetStart = 0;

// docs/api.md 9.5節の yearRow の項目
const YEAR_ROW_KEYS = [
  'year', 'decidedAtLast', 'avgRating', 'target', 'met', 'rivalTop', 'rivalDiff', 'rank', 'seconds',
  'canRetire', // T-151（D-042）
  'rosterSize', 'rosterGenres', // T-602（15.1。D-066）
  'air', 'theme', 'host', 'themeAir', 'themeRepeat', 'hostRoll', 'rival', // T-722（12.10。値は plan-t722.test.mjs の (5)）
  'tickets', // T-806（この年の結果のあとに残った引き直し券）
  'rosterStars', // T-617（15.2a）：年の始めに残っている名物歌手の人数
];
// docs/api.md 9.5節の stats の項目（不変条件と参考）。これで全部（なくなった仕組みの値は入れない）
const STATS_KEYS = [
  'n', 'years', 'decidedAtLastRate', 'avgRatingMean', 'survive5Rate', 'yearSecondsMax', 'unfinished',
  'metRate', 'rivalWinRate', 'rankDist',
  'yearsMean', 'firstYearRatingMean', 'yearSecondsMean', // 参考（T-112）
  'rivalTopMean', 'rivalTopSd', 'rivalTopMin', 'rivalTopMax', // 参考（T-117。D-026）
  'retireYearRate', 'retireRunRate', // 参考（T-151。D-042）
  'rosterSizeMean', 'rosterSizeMin', 'rosterSizeMax', 'rosterGenreMean', // 参考（T-602。15.1）
];

// AI で進める。onStep(state, action) を apply の前に呼ぶ（true を返したら止める）。maxYear の結果まで、または終わりまで
function drive(seed, policy, { maxYear = 2, onStep, E = U, sim = S } = {}) {
  let state = E.create({ seed });
  for (let i = 0; i < 20000; i += 1) {
    if (state.phase === 'ending') return state;
    if (state.phase === 'result' && state.year >= maxYear) return state;
    const action = sim.decide(state, policy);
    if (onStep && onStep(state, action)) return state;
    state = E.apply(state, action).state;
  }
  throw new Error('drive が終わらない');
}

// policy の AI で進めて、phase のときの state を集める（見つかった数が want になったら止める）
function statesAt(policy, phase, { want = 3, seeds = 40, maxYear = 2 } = {}) {
  const out = [];
  for (let seed = 1; seed <= seeds && out.length < want; seed += 1) {
    drive(seed, policy, {
      maxYear,
      onStep: (state) => {
        if (state.phase === phase) {
          out.push(state);
          return true;
        }
        return false;
      },
    });
  }
  return out;
}

test('decide はいつも actions(state) の1つ（返すのは actions が返したオブジェクトと同じ中身）を返し、apply が断らない（2つの AI、何年も）', () => {
  for (const policy of POLICIES) {
    for (let seed = 1; seed <= 6; seed += 1) {
      let steps = 0;
      let lastYear = 0;
      drive(seed, policy, {
        maxYear: 3,
        E: LONG.engine,
        sim: LONG.sim,
        onStep: (state, action) => {
          const acts = LONG.engine.actions(state);
          lastYear = Math.max(lastYear, state.year);
          assert.ok(acts.some((a) => JSON.stringify(a) === JSON.stringify(action)), `${policy} seed ${seed} ${state.phase}：actions にない操作 ${JSON.stringify(action)}`);
          const res = LONG.engine.apply(state, action);
          assert.ok(!res.events.some((e) => e.type === 'rejected'), `${policy} seed ${seed}：断られた ${JSON.stringify(action)}`);
          steps += 1;
          return false;
        },
      });
      assert.ok(steps > 0 && lastYear === 3);
    }
  }
});

test('decide は純粋：state を書き換えず、何度呼んでも同じ操作を返し、乱数を引かない', () => {
  for (const policy of POLICIES) {
    drive(3, policy, {
      maxYear: 2,
      onStep: (state, action) => {
        const before = JSON.stringify(state);
        const again = S.decide(state, policy);
        assert.equal(JSON.stringify(state), before, `${state.phase}：decide が state を書き換えた`);
        assert.deepEqual(plain(again), plain(action), `${state.phase}：2回目の decide が違う操作を返した`);
        return false;
      },
    });
  }
});

test('AI は view と actions に出ているものだけを見る（state の中を直に読むのは phase だけ）', () => {
  // decide に渡す state を見張りつきの Proxy にする。view・actions には中身を渡し、それ以外で phase のほかを読んだら落とす
  const E = loadEngine();
  const raw = new WeakMap();
  const orig = E.engine;
  const unwrap = (s) => (raw.has(s) ? raw.get(s) : s);
  E.engine = Object.assign({}, orig, { view: (s) => orig.view(unwrap(s)), actions: (s) => orig.actions(unwrap(s)) });
  const watch = (state) => {
    const p = new Proxy(state, {
      get(target, key) {
        if (typeof key === 'symbol' || key === 'phase') return target[key];
        throw new Error('decide が state.' + String(key) + ' を直に読んだ');
      },
    });
    raw.set(p, state);
    return p;
  };
  for (const policy of [...POLICIES, ...S.plays]) {
    for (let seed = 1; seed <= 4; seed += 1) {
      let state = orig.create({ seed });
      for (let i = 0; i < 20000 && !(state.phase === 'result' && state.year >= 2) && state.phase !== 'ending'; i += 1) {
        const action = E.sim.decide(watch(state), policy);
        assert.deepEqual(plain(action), plain(S.decide(state, policy)));
        state = orig.apply(state, action).state;
      }
    }
  }
});

test('playRun は必ず終わる（ended は fired か cap）。years は年の行の数で、行は1年目から順に並ぶ', () => {
  // いまの目標と、もっと長く続く目標（途中で更迭になる）の両方で見る
  const MID = loadEngine();
  MID.config.producer.targetStart = 25;
  const lengths = new Set();
  for (const [sim, policy] of [[S, 'balanced'], [S, 'popular'], [MID.sim, 'balanced'], [MID.sim, 'popular']]) {
    for (let seed = 1; seed <= 4; seed += 1) {
      const r = sim.playRun({ seed, mode: 'normal', policy });
      lengths.add(r.years);
      assert.ok(r.ended === 'fired' || r.ended === 'cap', `ended が ${r.ended}`);
      assert.equal(r.seed, seed);
      assert.equal(r.mode, 'normal');
      assert.equal(r.policy, policy);
      assert.equal(r.years, r.yearRows.length);
      assert.ok(r.years >= 1);
      assert.deepEqual(plain(r.yearRows.map((y) => y.year)), Array.from({ length: r.years }, (_, i) => i + 1));
      if (r.ended === 'fired') {
        // 更迭の年は目標に届いていない（2年続けて下回った）
        assert.equal(r.yearRows[r.years - 1].met, false);
        if (r.years >= 2) assert.equal(r.yearRows[r.years - 2].met, false);
      }
    }
  }
  assert.ok(Math.max(...lengths) > 2, [...lengths].join());
});

test('playRun の打ち切り：config.sim.yearCap 年で cap、1年の apply の回数が config.sim.yearStepCap を超えても cap（無限ループの歯止め）', () => {
  const E = loadEngine();
  E.config.producer.targetStart = 0;
  E.config.sim.yearCap = 4;
  for (let seed = 1; seed <= 3; seed += 1) {
    const r = E.sim.playRun({ seed, mode: 'normal', policy: 'balanced' });
    assert.deepEqual([r.ended, r.years], ['cap', 4]);
  }
  const E2 = loadEngine();
  E2.config.sim.yearStepCap = 3;
  const r2 = E2.sim.playRun({ seed: 1, mode: 'normal', policy: 'popular' });
  assert.equal(r2.ended, 'cap');
  assert.equal(r2.years, 0);
});

test('同じシードと policy なら同じ RunSummary（JSON にできる素の値だけ）', () => {
  for (const policy of POLICIES) {
    const a = S.playRun({ seed: 11, mode: 'normal', policy });
    const b = loadEngine().sim.playRun({ seed: 11, mode: 'normal', policy });
    assert.deepEqual(plain(a), plain(b));
    assert.deepEqual(plain(a), JSON.parse(JSON.stringify(a)));
  }
  // many はシード seedFrom から n 人分を順に回す
  const rows = S.many({ n: 3, mode: 'normal', policy: 'popular', seedFrom: 5 });
  assert.deepEqual(plain(rows.map((r) => r.seed)), [5, 6, 7]);
  assert.deepEqual(plain(rows[1]), plain(S.playRun({ seed: 6, mode: 'normal', policy: 'popular' })));
});

test('yearRow の項目は docs/api.md 9.5節・13.8 のとおりで、値は result の phase（nextYear の前）の state・view から作る（秒数は yearSeconds）', () => {
  LONG.config.sim.yearCap = 6;
  for (const D of [Dopa, LONG]) {
    for (const policy of POLICIES) {
      const seed = 2;
      const E = D.engine;
      const want = [];
      let state = E.create({ seed });
      for (let i = 0; i < 40000 && state.phase !== 'ending'; i += 1) {
        if (state.phase === 'result') {
          const v = E.view(state);
          want.push({
            year: state.year,
            decidedAtLast: v.result.decidedAtLast,
            avgRating: v.result.avgRating,
            target: v.result.target,
            met: v.result.met,
            rivalTop: v.result.rivalTop,
            rivalDiff: v.result.rivalDiff,
            rank: v.result.rank,
            seconds: E.yearSeconds(state),
            tickets: v.tickets,
            canRetire: v.result.canRetire, // T-151（D-042）：その年の result の canRetire
            // T-602（15.1）：顔ぶれ（年の始めの人数とジャンルごとの人数。view の singers は顔ぶれの全員）
            rosterSize: v.singers.length,
            rosterGenres: config.genres.map((g) => v.singers.filter((x) => x.genre === g.key).length),
            rosterStars: state.singers.filter((x) => x.star).length, // T-617（15.2a）：名物歌手の人数
          });
          if (state.year >= D.config.sim.yearCap) break;
        }
        state = E.apply(state, D.sim.decide(state, policy)).state;
      }
      const r = D.sim.playRun({ seed, mode: 'normal', policy });
      assert.equal(r.yearRows.length, want.length);
      assert.ok(D === LONG ? want.length === 6 : want.length >= 2 && want.length < config.sim.yearCap, `足場：打ち切りの6年と、更迭まで（${want.length}年）`);
      assert.equal(r.years, want.length);
      r.yearRows.forEach((row, i) => {
        assert.deepEqual(Object.keys(row).sort(), YEAR_ROW_KEYS.slice().sort());
        for (const k of Object.keys(want[i])) assert.deepEqual(plain(row[k]), want[i][k], `${policy} ${i + 1}年目の ${k}`);
        assert.ok(row.seconds > 0);
      });
    }
  }
  LONG.config.sim.yearCap = config.sim.yearCap;
});

test('stats（ドパ歌の形）：率の分母（年・プレイ）、5年続投は在任 config.sim.surviveYears 年以上、打ち切りは cap。項目は表のものだけ', () => {
  const y = (o) => Object.assign({ year: 1, decidedAtLast: false, avgRating: 30, target: 30, met: true, rivalTop: 18, rivalDiff: 12, rank: 'B', seconds: 100 }, o);
  const sy = config.sim.surviveYears;
  const long = Array.from({ length: sy }, (_, i) => y({ year: i + 1, avgRating: 32 }));
  const rows = [
    { seed: 1, mode: 'normal', policy: 'balanced', years: sy, ended: 'fired', yearRows: long },
    { seed: 2, mode: 'normal', policy: 'balanced', years: 2, ended: 'cap', yearRows: [
      y({ decidedAtLast: true, avgRating: 20, met: false, rivalDiff: -1, rivalTop: 21, rank: 'D', seconds: 250 }),
      y({ year: 2, avgRating: 26, seconds: 120 }),
    ] },
  ];
  const s = S.stats(rows);
  assert.deepEqual(Object.keys(s).sort(), STATS_KEYS.slice().sort());
  const years = sy + 2;
  assert.equal(s.n, 2);
  assert.equal(s.years, years);
  assert.equal(s.decidedAtLastRate, 1 / years);
  assert.equal(s.avgRatingMean, (32 * sy + 20 + 26) / years);
  assert.equal(s.survive5Rate, 1 / 2);
  assert.equal(s.yearSecondsMax, 250);
  assert.equal(s.unfinished, 1);
  assert.equal(s.metRate, (years - 1) / years);
  assert.equal(s.rivalWinRate, (years - 1) / years);
  assert.equal(s.rankDist.D, 1 / years);
  assert.equal(s.rankDist.B, (years - 1) / years);
  assert.equal(s.yearsMean, years / 2);
  assert.equal(s.firstYearRatingMean, (32 + 20) / 2);
  assert.equal(s.yearSecondsMean, (100 * sy + 370) / years);
  assert.deepEqual([s.rivalTopMin, s.rivalTopMax], [18, 21]);
  // 在任 surviveYears − 1 年のプレイは数えない
  const short = S.stats([{ seed: 1, mode: 'normal', policy: 'balanced', years: sy - 1, ended: 'fired', yearRows: long.slice(0, sy - 1) }]);
  assert.equal(short.survive5Rate, 0);
});

test('stats の参考（T-602。15.1）：年の始めの顔ぶれの人数の平均・最小・最大とジャンルごとの平均', () => {
  const G = config.genres.length;
  const y = (o) => Object.assign({ year: 1, avgRating: 30, rank: 'B', seconds: 100, rivalTop: 18, rivalDiff: 1, rosterSize: 16, rosterGenres: new Array(G).fill(1) }, o);
  const rows = [
    { seed: 1, years: 2, ended: 'fired', yearRows: [y({ rosterSize: 14 }), y({ year: 2, rosterSize: 18, rosterGenres: new Array(G).fill(3) })] },
    { seed: 2, years: 1, ended: 'fired', yearRows: [y({ rosterSize: 16 })] },
  ];
  const s = S.stats(rows);
  assert.equal(s.rosterSizeMean, (14 + 18 + 16) / 3);
  assert.equal(s.rosterSizeMin, 14);
  assert.equal(s.rosterSizeMax, 18);
  assert.deepEqual(plain(s.rosterGenreMean), new Array(G).fill(5 / 3));
  // 行がなければ 0
  const z = S.stats([]);
  for (const k of ['rosterSizeMean', 'rosterSizeMin', 'rosterSizeMax']) assert.equal(z[k], 0, k);
});

// T-151（D-042。docs/api.md 9.5節）：retireYearRate は canRetire の年 ÷ すべての年、retireRunRate は canRetire の年が1回でもあったプレイ ÷ プレイの数
test('stats の勇退の参考：retireYearRate は勇退を選べる年 ÷ すべての年、retireRunRate は選べる年が1回でもあったプレイ ÷ プレイの数。年が0なら0', () => {
  const y = (year, canRetire) => ({ year, decidedAtLast: false, avgRating: 30, target: 30, met: true, rivalTop: 18, rivalDiff: 12, rank: 'B', seconds: 100, canRetire });
  const run = (seed, flags) => ({ seed, mode: 'normal', policy: 'balanced', years: flags.length, ended: 'fired', yearRows: flags.map((f, i) => y(i + 1, f)) });
  const rows = [
    run(1, [false, false, false, true, true, false]), // 選べる年が2つ（1回でもあったプレイ）
    run(2, [false, false, false, false]), // 選べる年なし
    run(3, [false, false, false, true]), // 選べる年が1つ
    run(4, [false]),
  ];
  const s = S.stats(rows);
  assert.equal(s.retireYearRate, 3 / 15);
  assert.equal(s.retireRunRate, 2 / 4);
  // どのプレイにも選べる年がない
  const none = S.stats([run(1, [false, false]), run(2, [false])]);
  assert.equal(none.retireYearRate, 0);
  assert.equal(none.retireRunRate, 0);
  // 年が0（年の行のないプレイだけ）のときは 0（割り算で NaN にしない）
  const empty = S.stats([run(1, []), run(2, [])]);
  assert.equal(empty.retireYearRate, 0);
  assert.equal(empty.retireRunRate, 0);
});

test('2つの AI は勇退しない：勇退を選べる年（yearRow.canRetire）があっても nextYear で続け、ended は retired にならない', () => {
  let retireYears = 0;
  LONG.config.sim.yearCap = 10;
  for (const policy of POLICIES) {
    for (let seed = 1; seed <= 12; seed += 1) {
      const r = LONG.sim.playRun({ seed, mode: 'normal', policy });
      assert.notEqual(r.ended, 'retired');
      r.yearRows.forEach((row, i) => {
        assert.equal(typeof row.canRetire, 'boolean');
        if (row.canRetire) {
          retireYears += 1;
          assert.ok(row.year >= config.producer.retireMinYears && (!config.producer.retireNeedsMet || row.met), `${policy} seed ${seed} ${row.year}年目`);
          assert.ok(i < r.yearRows.length - 1 || r.ended === 'cap', '選べた年のあとも続けている');
        }
      });
    }
  }
  LONG.config.sim.yearCap = config.sim.yearCap;
  assert.ok(retireYears > 0, '足場に勇退を選べる年がない');
});

test('many・stats はドパ歌の形だけ（見本の playOne と見本の形は T-201 で消した）。行がなければ率は 0', () => {
  assert.equal(S.playOne, undefined);
  const empty = S.stats([]);
  assert.equal(empty.n, 0);
  for (const k of STATS_KEYS) if (k !== 'rankDist' && k !== 'rosterGenreMean') assert.equal(empty[k], 0, k);
  for (const k of ['rankDist', 'rosterGenreMean']) assert.ok(Object.values(plain(empty[k])).every((x) => x === 0), k);
});

// ---------------------------------------------------------------------------
// 2つの AI の決め方（docs/api.md 9.5節の表）
// ---------------------------------------------------------------------------

test('結果：続投なら nextYear（勇退を選べる年も勇退しない）、更迭なら toEnding', () => {
  const [state] = statesAt('balanced', 'result', { want: 1 });
  const canRetire = structuredClone(state);
  canRetire.judged.canRetire = true; // 勇退を選べる年にする（テストの下ごしらえ）
  assert.ok(U.actions(canRetire).some((a) => a.type === 'retire'));
  for (const policy of POLICIES) assert.deepEqual(plain(S.decide(canRetire, policy)), { type: 'nextYear' });
  const fired = structuredClone(state);
  fired.judged.verdict = 'fired';
  for (const policy of POLICIES) assert.deepEqual(plain(S.decide(fired, policy)), { type: 'toEnding' });
});

test('年の中で選ぶ場面はない：decide は actions の先頭で、2つの policy と「主ボタンだけの人」（styles）が同じ結果になる（docs/api.md 13.8）', () => {
  assert.deepEqual(plain(S.policies), POLICIES);
  assert.deepEqual(plain(S.styles), ['mainButton']);
  for (let seed = 1; seed <= 3; seed += 1) {
    const [a, b, c] = [{ policy: 'balanced' }, { policy: 'popular' }, { policy: 'balanced', style: 'mainButton' }].map((o) => plain(LONG.sim.playRun(Object.assign({ seed, mode: 'normal' }, o)).yearRows));
    assert.deepEqual(b, a);
    assert.deepEqual(c, a);
  }
  playYears(U, 1, 3, { onStep: (before, action) => assert.deepEqual(plain(S.decide(before, 'balanced')), plain(action)) });
});
