// ドパ歌のバランス検証の入口（Dopa.sim.decide・playRun・many・stats）と3つの遊び方（docs/api.md 9.5節・13.9。T-112・T-815）。
// 期待する決まりは docs/api.md 9.5節（RunSummary・yearRow の形、秒数の数え方）から写す。
// AI は view に出ている数だけを見る（state の中を覗かない）ことを、state を見張りつきの Proxy にして確かめる。
// 3つの遊び方の決め方（どこで引き直すか）は draw-t806.test.mjs の (8)。M8 の T-802b で、場面ごとの決め方の項目となくなった仕組みの値の項目は仕組みごと消した（docs/api.md 13.8）。
// T-815 で、判定に使わない2つの AI（balanced・popular）と「主ボタンだけの人」（styles）を消し、同じ項目を3つの遊び方（Dopa.sim.plays）で見る形にした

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
const PLAYS = ['none', 'spend', 'save'];
// いまの目標では2年で更迭になる（点の決まりを作る前。T-805・T-815 で測り直す）ので、何年も続くプレイは目標を下げたエンジンで見る（足場）
const LONG = loadEngine();
LONG.config.producer.targetStart = 0;

// docs/api.md 9.5節の yearRow の項目
const YEAR_ROW_KEYS = [
  'year', 'decidedAtLast', 'avgRating', 'target', 'met', 'rivalTop', 'rivalDiff', 'rank', 'seconds',
  'canRetire', // T-151（D-042）
  'air', 'theme', 'host', 'themeAir', 'themeRepeat', 'hostRoll', 'rival', // T-722（12.10。値は plan-t722.test.mjs の (5)）
  'tickets', // T-806（この年の結果のあとに残った引き直し券）
  'taps', 'redraws', 'pulled', 'promise', // T-815（抽選の数えと、約束を守れたか）
];
// docs/api.md 9.5節の stats の項目（不変条件と参考）。これで全部（なくなった仕組みの値は入れない）
const STATS_KEYS = [
  'n', 'years', 'survive5Rate', 'decidedAtLastRate', 'yearSecondsMax', 'firedFastRate', 'ticketsBadRate', 'unfinished', 'margin',
  // 参考（T-815）
  'ticketsOutRate', 'ticketsOverRate', 'ticketsMean', 'redrawYearRate', 'redrawsMean', 'tapsMean', 'tapsMax', 'promiseKeptRate', 'pulledRates', 'yearsDist', 'byYear',
  'metRate', 'avgRatingMean', 'rivalWinRate', 'rankDist',
  'yearsMean', 'firstYearRatingMean', 'yearSecondsMean', // 参考（T-112）
  'rivalTopMean', 'rivalTopSd', 'rivalTopMin', 'rivalTopMax', // 参考（T-117。D-026）
  'retireYearRate', 'retireRunRate', // 参考（T-151。D-042）
];
const MARGIN_KEYS = ['survive5Rate', 'decidedAtLastRate', 'firedFastRate', 'ticketsBadRate', 'redrawYearRate', 'yearsMean', 'metRate', 'avgRatingMean'];

const near = (a, b) => Math.abs(a - b) < 1e-9;
// 抽選の演出の秒（config.sim.drawSeconds の頭の注の式）
function drawSec({ what, again, items }) {
  const t = config.sim.drawSeconds;
  const at = (list) => items.reduce((a, x) => a + list[config.gacha.rarities.indexOf(x.rarity)], 0);
  if (['plan', 'sponsor'].includes(what)) return t.wheel;
  if (what === 'host') return at(t.host);
  return again ? at(t.one) : t.set[what] + at(t.many);
}

// 遊び方のとおりに進める。onStep(state, action) を apply の前に呼ぶ（true を返したら止める）。maxYear の結果まで、または終わりまで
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

test('decide はいつも actions(state) の1つ（返すのは actions が返したオブジェクトと同じ中身）を返し、apply が断らない（3つの遊び方、何年も）', () => {
  for (const policy of PLAYS) {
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
  for (const policy of PLAYS) {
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
  // decide に渡す state を見張りつきの Proxy にする。simView・view・actions には中身を渡し、それ以外で phase のほかを読んだら落とす。
  // simView（T-816）の値が view の同じ欄とまったく同じことは、sim-view-t816.test.mjs が見る
  const E = loadEngine();
  const raw = new WeakMap();
  const orig = E.engine;
  const unwrap = (s) => (raw.has(s) ? raw.get(s) : s);
  E.engine = Object.assign({}, orig, { simView: (s) => orig.simView(unwrap(s)), view: (s) => orig.view(unwrap(s)), actions: (s) => orig.actions(unwrap(s)) });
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
  for (const policy of PLAYS) {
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
  for (const [sim, policy] of PLAYS.flatMap((p) => [[S, p], [MID.sim, p]])) {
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
    const r = E.sim.playRun({ seed, mode: 'normal', policy: 'none' });
    assert.deepEqual([r.ended, r.years], ['cap', 4]);
  }
  const E2 = loadEngine();
  E2.config.sim.yearStepCap = 3;
  const r2 = E2.sim.playRun({ seed: 1, mode: 'normal', policy: 'spend' });
  assert.equal(r2.ended, 'cap');
  assert.equal(r2.years, 0);
});

test('同じシードと policy なら同じ RunSummary（JSON にできる素の値だけ）', () => {
  for (const policy of PLAYS) {
    const a = S.playRun({ seed: 11, mode: 'normal', policy });
    const b = loadEngine().sim.playRun({ seed: 11, mode: 'normal', policy });
    assert.deepEqual(plain(a), plain(b));
    assert.deepEqual(plain(a), JSON.parse(JSON.stringify(a)));
  }
  // many はシード seedFrom から n 人分を順に回す
  const rows = S.many({ n: 3, mode: 'normal', policy: 'spend', seedFrom: 5 });
  assert.deepEqual(plain(rows.map((r) => r.seed)), [5, 6, 7]);
  assert.deepEqual(plain(rows[1]), plain(S.playRun({ seed: 6, mode: 'normal', policy: 'spend' })));
});

test('yearRow の項目は docs/api.md 9.5節・13.8 のとおりで、値は result の phase（nextYear の前）の state・view から作る（秒数は yearSeconds ＋ 抽選の演出）', () => {
  LONG.config.sim.yearCap = 6;
  for (const D of [Dopa, LONG]) {
    for (const policy of PLAYS) {
      const seed = 2;
      const E = D.engine;
      const want = [];
      const seconds = []; // 年の進行と本番の秒（抽選の演出を入れない）
      let state = E.create({ seed });
      let redraws = 0;
      let taps = 0;
      let promise = null;
      const draws = [];
      for (let i = 0; i < 40000 && state.phase !== 'ending'; i += 1) {
        if (state.phase === 'result') {
          const v = E.view(state);
          taps += 1; // 結果の「次の年へ」「結果カードへ」
          want.push({
            year: state.year,
            decidedAtLast: v.result.decidedAtLast,
            avgRating: v.result.avgRating,
            target: v.result.target,
            met: v.result.met,
            rivalTop: v.result.rivalTop,
            rivalDiff: v.result.rivalDiff,
            rank: v.result.rank,
            redraws,
            taps,
            promise,
            tickets: v.tickets,
            canRetire: v.result.canRetire, // T-151（D-042）：その年の result の canRetire
          });
          seconds.push(E.yearSeconds(state));
          redraws = 0;
          taps = 0;
          if (state.year >= D.config.sim.yearCap) break;
        }
        const action = D.sim.decide(state, policy);
        const v = E.view(state);
        if (v.draw) taps += 1;
        if (action.type === 'redraw') redraws += 1;
        if (state.phase === 'stage' && action.type === 'proceed') promise = v.lineup.promise ? v.lineup.promise.now >= v.lineup.promise.need : null;
        const res = E.apply(state, action);
        for (const e of res.events) if (e.type === 'drawn') draws.push({ year: state.year, e });
        state = res.state;
      }
      const r = D.sim.playRun({ seed, mode: 'normal', policy });
      assert.equal(r.yearRows.length, want.length);
      assert.ok(D === LONG ? want.length === 6 : want.length >= 2 && want.length < config.sim.yearCap, `足場：打ち切りの6年と、更迭まで（${want.length}年）`);
      assert.equal(r.years, want.length);
      r.yearRows.forEach((row, i) => {
        assert.deepEqual(Object.keys(row).sort(), YEAR_ROW_KEYS.slice().sort());
        for (const k of Object.keys(want[i])) assert.deepEqual(plain(row[k]), want[i][k], `${policy} ${i + 1}年目の ${k}`);
        const mine = draws.filter((x) => x.year === row.year).map((x) => x.e);
        // 出たもの（引き直しも数える）：くじごと・珍しさごとの数を足すと、drawn の items と同じ
        const rarities = plain(D.config.gacha.rarities);
        const pulled = {};
        for (const e of mine) {
          for (const x of e.items) {
            const key = e.what === 'cast' ? 'singer' : e.what === 'stage' && x.at === 2 ? 'guest' : e.what;
            pulled[key] = pulled[key] || rarities.map(() => 0);
            pulled[key][rarities.indexOf(x.rarity)] += 1;
          }
        }
        assert.deepEqual(plain(row.pulled), pulled, `${policy} ${i + 1}年目の pulled`);
        assert.ok(near(row.seconds, seconds[i] + mine.reduce((a, e) => a + drawSec(e), 0)), `${policy} ${i + 1}年目の秒`);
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
    { seed: 1, mode: 'normal', policy: 'none', years: sy, ended: 'fired', yearRows: long },
    { seed: 2, mode: 'normal', policy: 'none', years: 2, ended: 'cap', yearRows: [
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
  const short = S.stats([{ seed: 1, mode: 'normal', policy: 'none', years: sy - 1, ended: 'fired', yearRows: long.slice(0, sy - 1) }]);
  assert.equal(short.survive5Rate, 0);
});

// T-815（企画書12節 I6・I7 と、backlog の「参考」）
test('stats（T-815）：最短の年数で交代・券が0枚か余りすぎの年・引き直した年・約束・押す回数・出た割合・年数の分布・年目ごと', () => {
  const { missLimit } = config.producer;
  const { ticketsOver } = config.sim;
  const y = (year, o) => Object.assign({ year, avgRating: 30, target: 34, rank: 'B', seconds: 100, rivalTop: 18, rivalDiff: 1, met: false, tickets: 3, redraws: 0, taps: 11, promise: null, pulled: {} }, o);
  const rows = [
    // 最短の年数で交代
    { years: missLimit, ended: 'fired', yearRows: [y(1, { tickets: 0, promise: true }), y(2, { tickets: ticketsOver - 1, promise: false, avgRating: 32 })] },
    // 同じ年数でも打ち切りは数えない
    { years: missLimit, ended: 'cap', yearRows: [y(1, { tickets: ticketsOver, met: true, redraws: 3, taps: 14, promise: true }), y(2, { target: 36, pulled: { singer: [1, 0, 0, 0] } })] },
    { years: missLimit + 1, ended: 'fired', yearRows: [y(1, { met: true }), y(2, { redraws: 1, taps: 12, pulled: { singer: [4, 2, 0, 1], guest: [0, 1, 0, 0] } }), y(3)] },
    { years: missLimit + 1, ended: 'fired', yearRows: [y(1), y(2, { met: true }), y(3, { tickets: ticketsOver + 5 })] },
  ];
  const s = plain(S.stats(rows));
  const years = 10;
  assert.equal(s.firedFastRate, 1 / 4);
  assert.deepEqual([s.ticketsOutRate, s.ticketsOverRate, s.ticketsBadRate], [1 / years, 2 / years, 3 / years]);
  assert.equal(s.ticketsMean, (0 + ticketsOver - 1 + ticketsOver + 3 + 9 + 6 + ticketsOver + 5) / years);
  assert.deepEqual([s.redrawYearRate, s.redrawsMean, s.tapsMean, s.tapsMax], [2 / years, 4 / years, (8 * 11 + 14 + 12) / years, 14]);
  assert.equal(s.promiseKeptRate, 2 / 3); // 約束のない年（null）は数えない
  assert.deepEqual(s.pulledRates.singer, [5 / 8, 2 / 8, 0, 1 / 8]);
  assert.deepEqual(s.pulledRates.guest, [0, 1, 0, 0]);
  assert.deepEqual(s.pulledRates.host, [0, 0, 0, 0]);
  assert.deepEqual(Object.keys(s.pulledRates), ['plan', 'sponsor', 'host', 'singer', 'stage', 'guest']);
  assert.deepEqual(s.yearsDist, { [missLimit]: 0.5, [missLimit + 1]: 0.5 });
  assert.deepEqual(s.byYear, [
    { year: 1, years: 4, metRate: 0.5, avgRatingMean: 30, targetMean: 34 },
    { year: 2, years: 4, metRate: 0.25, avgRatingMean: 30.5, targetMean: 34.5 },
    { year: 3, years: 2, metRate: 0, avgRatingMean: 30, targetMean: 34 },
  ]);
});

test('stats の margin（揺れの幅。±、95%）：プレイの割合は 1.96 × √(p(1−p)/n)。年の割合は、同じプレイの年をひとまとまりに数える。人数が4倍なら半分', () => {
  const y = (met) => ({ year: 1, avgRating: 30, rank: 'B', seconds: 100, rivalTop: 18, rivalDiff: 1, met, tickets: 3 });
  const long = { years: config.sim.surviveYears, ended: 'fired', yearRows: [y(true), y(true)] };
  const short = { years: 3, ended: 'fired', yearRows: [y(false), y(false)] };
  const rows = [long, short, short, short, short].flatMap((r) => [r, r]);
  const s = S.stats(rows);
  assert.deepEqual(Object.keys(plain(s.margin)).sort(), MARGIN_KEYS.slice().sort());
  assert.ok(near(s.margin.survive5Rate, 1.96 * Math.sqrt((0.2 * 0.8) / 10)));
  // 2年ずつそろって動くので、20年ではなく10プレイ分の揺れ
  assert.equal(s.metRate, 0.2);
  assert.ok(near(s.margin.metRate, 1.96 * Math.sqrt((0.2 * 0.8) / 10)));
  assert.ok(near(S.stats([rows, rows, rows, rows].flat()).margin.metRate, s.margin.metRate / 2));
  assert.equal(s.margin.avgRatingMean, 0); // どの年も同じ値
});

// T-151（D-042。docs/api.md 9.5節）：retireYearRate は canRetire の年 ÷ すべての年、retireRunRate は canRetire の年が1回でもあったプレイ ÷ プレイの数
test('stats の勇退の参考：retireYearRate は勇退を選べる年 ÷ すべての年、retireRunRate は選べる年が1回でもあったプレイ ÷ プレイの数。年が0なら0', () => {
  const y = (year, canRetire) => ({ year, decidedAtLast: false, avgRating: 30, target: 30, met: true, rivalTop: 18, rivalDiff: 12, rank: 'B', seconds: 100, canRetire });
  const run = (seed, flags) => ({ seed, mode: 'normal', policy: 'none', years: flags.length, ended: 'fired', yearRows: flags.map((f, i) => y(i + 1, f)) });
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

test('3つの遊び方は勇退しない：勇退を選べる年（yearRow.canRetire）があっても nextYear で続け、ended は retired にならない', () => {
  let retireYears = 0;
  LONG.config.sim.yearCap = 10;
  for (const policy of PLAYS) {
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
  const groups = ['rankDist', 'margin', 'pulledRates', 'yearsDist', 'byYear'];
  for (const k of STATS_KEYS) if (!groups.includes(k)) assert.equal(empty[k], 0, k);
  for (const k of groups) assert.ok(Object.values(plain(empty[k])).flat().every((x) => x === 0), k);
});

// ---------------------------------------------------------------------------
// 決め方（docs/api.md 13.9。引き直しの選び方は draw-t806.test.mjs の (8)）
// ---------------------------------------------------------------------------

test('結果：続投なら nextYear（勇退を選べる年も勇退しない）、更迭なら toEnding', () => {
  const [state] = statesAt('none', 'result', { want: 1 });
  const canRetire = structuredClone(state);
  canRetire.judged.canRetire = true; // 勇退を選べる年にする（テストの下ごしらえ）
  assert.ok(U.actions(canRetire).some((a) => a.type === 'retire'));
  for (const policy of PLAYS) assert.deepEqual(plain(S.decide(canRetire, policy)), { type: 'nextYear' });
  const fired = structuredClone(state);
  fired.judged.verdict = 'fired';
  for (const policy of PLAYS) assert.deepEqual(plain(S.decide(fired, policy)), { type: 'toEnding' });
});

test('引き直しのほかは、いつも actions の先頭：遊び方は3つだけで、知らない名前は none と同じ（docs/api.md 13.9）', () => {
  assert.deepEqual(plain(S.plays), PLAYS);
  assert.deepEqual(Object.keys(S).sort(), ['decide', 'many', 'playRun', 'plays', 'stats']);
  playYears(U, 1, 3, {
    onStep: (before, action) => {
      for (const play of ['none', 'x', undefined]) assert.deepEqual(plain(S.decide(before, play)), plain(action));
      for (const play of ['spend', 'save']) if (before.phase !== 'cast') assert.deepEqual(plain(S.decide(before, play)), plain(action));
    },
  });
});
