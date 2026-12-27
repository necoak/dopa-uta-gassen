// ドパ歌のバランス検証の入口（Dopa.sim.decide・playRun・many・stats）と2つの AI（docs/api.md 9.5節。T-112）。
// 期待する決まりは docs/api.md 9.5節（RunSummary・yearRow の形、秒数の数え方、2つの AI の決め方の表）から写す。
// AI は view に出ている数だけを見る（state の中を覗かない）ことを、state を見張りつきの Proxy にして確かめる。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { askable, cardOf } = require('../helpers/offer.js'); // T-717：頼めるのは札の歌手だけ（企画書16.8）
const { draftOf, dropOne } = require('../helpers/booking.js');

const Dopa = loadEngine();
const r1 = (v) => Math.round(v * 10) / 10; // お金の桁
const U = Dopa.engine;
const S = Dopa.sim;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
// state の一部を書き換えた複製（JSON の素の値なので、深く写してから書き換える）
const patched = (s, fn) => {
  const x = plain(s);
  fn(x);
  return x;
};
const POLICIES = ['balanced', 'popular'];

// docs/api.md 9.5節の yearRow の項目
const YEAR_ROW_KEYS = [
  'year', 'dropout', 'decidedAtLast', 'avgRating', 'target', 'met', 'rivalTop', 'rivalDiff', 'rank', 'seconds',
  'cut', 'cutCount', 'borrowed', 'budgetTotal', 'leftAtStage', 'stageAll', 'leftAtEnd',
  'offers', 'declines', 'boom', 'scandal', 'guestOffered', 'guestInvited', 'heavyTroubles',
  'canRetire', // T-151（D-042）
  'rosterSize', 'rosterGenres', 'subCandidates', 'cutOpened', 'cutSingerOffered', // T-602（15.1。D-066）
  'air', 'theme', 'host', 'themeAir', 'themeRepeat', 'hitsBonus', 'hostRoll', 'rival', // T-722（12.10。値は plan-t722.test.mjs の (5)）
  'rosterStars', // T-617（15.2a）：年の始めに残っている名物歌手の人数
  'booked', 'bookedAsRecommended', // T-703（企画書16.2。docs/api.md 12.7）：声がけした枠の数、おすすめと同じだったか
  'spun', 'hits', 'hitBoost', 'hitsPlayed', 'hitBoostPlayed', // T-716（企画書16.8。docs/api.md 12.9）：出演交渉で回した組・当たった組・上乗せの合計
  'bookingsMoved', 'bookingsReleased', 'surges', 'surgesBooked', 'surgesToInvite', // T-704（docs/api.md 12.3・12.7）：約束を破った数と急上昇
  'retires', 'retiresBooked', 'retiresAway', 'lastStagesBooked', 'lastStagesInvited', // T-705（docs/api.md 12.4・12.7）：引退宣言とラストステージ
  'suspendedBefore', 'suspendedAfter', // T-706（docs/api.md 12.4 (x1)・12.7）：活動自粛
  'sponsorsBroken', // T-707（docs/api.md 12.5・12.7）：縛りを破って降りられたスポンサーの数
];
// docs/api.md 9.5節の stats の項目（不変条件の5つと参考）
const STATS_KEYS = [
  'n', 'dropoutYearRate', 'decidedAtLastRate', 'avgRatingMean', 'survive5Rate', 'yearSecondsMax', 'unfinished',
  'cutYearRate', 'richYearRate', 'borrowYearRate', 'metRate', 'rivalWinRate', 'rankDist',
  'boomYearRate', 'scandalYearRate', 'guestYearRate', 'declineRate',
  'retireYearRate', 'retireRunRate', // 参考（T-151。D-042）
  'rosterSizeMean', 'rosterSizeMin', 'rosterSizeMax', 'rosterGenreMean', 'subZeroRate', 'subShortRate', 'cutSingerRate', // 参考（T-602。15.1）
  'bookedMean', 'bookedSameFirstRate', // 参考（T-703。docs/api.md 12.7）
  'hitsMean', 'hitRate', 'hitBoostMean', 'hitsPlayedMean', 'hitBoostPlayedMean', // 参考（T-716。docs/api.md 12.9）
  'movedYearRate', 'releasedYearRate', 'surgeMean', 'surgeBookedRate', 'surgeInviteYearRate', // 参考（T-704。docs/api.md 12.3・12.7）
  'retireAnnounceYearRate', 'lastStageYearRate', 'lastStageBookedYearRate', 'lastStageInvitedYearRate', 'retireAwayRate', 'retireInviteRate', // 参考（T-705）
  'suspendYearRate', 'suspendBeforeYearRate', 'suspendAfterYearRate', // 参考（T-706）
  'brokenYearRate', // 参考（T-707）：スポンサーの縛りを破った年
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

// seed のプレイを policy の AI で進めて、最初に phase になった state（なければ null）
function stateAt(seed, policy, phase, maxYear = 1) {
  let found = null;
  drive(seed, policy, {
    maxYear,
    onStep: (state) => {
      if (state.phase === phase) found = state;
      return !!found;
    },
  });
  return found;
}

// その phase のあいだ AI で進め、[{ state, action }] と、phase を抜けたあとの state を返す
function runPhase(state, policy) {
  const phase = state.phase;
  const steps = [];
  let s = state;
  for (let i = 0; i < 500 && s.phase === phase; i += 1) {
    const action = S.decide(s, policy);
    steps.push({ state: s, action });
    s = U.apply(s, action).state;
  }
  assert.notEqual(s.phase, phase, `${phase} が AI で終わらない`);
  return { steps, after: s };
}

test('decide はいつも actions(state) の1つ（返すのは actions が返したオブジェクトと同じ中身）を返し、apply が断らない（2つの AI、何年も）', () => {
  for (const policy of POLICIES) {
    for (let seed = 1; seed <= 6; seed += 1) {
      let steps = 0;
      drive(seed, policy, {
        maxYear: 3,
        onStep: (state, action) => {
          const acts = U.actions(state);
          assert.ok(acts.some((a) => JSON.stringify(a) === JSON.stringify(action)), `${policy} seed ${seed} ${state.phase}：actions にない操作 ${JSON.stringify(action)}`);
          const res = U.apply(state, action);
          assert.ok(!res.events.some((e) => e.type === 'rejected'), `${policy} seed ${seed}：断られた ${JSON.stringify(action)}`);
          steps += 1;
          return false;
        },
      });
      assert.ok(steps > 0);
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
  // T-735：balanced は、札を替えたときに画面に出る「目標に届く見込み」も見る（docs/api.md 12.12）。その口 booking.boldest だけは、view・actions と同じに中身を渡す
  const { boldest } = E.booking;
  E.booking.boldest = (s) => boldest(unwrap(s));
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
  for (const policy of POLICIES) {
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
  for (const policy of POLICIES) {
    for (let seed = 1; seed <= 4; seed += 1) {
      const r = S.playRun({ seed, mode: 'normal', policy });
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
});

test('playRun の打ち切り：config.sim.yearCap 年で cap、1年の apply の回数が config.sim.yearStepCap を超えても cap（無限ループの歯止め）', () => {
  const E = loadEngine();
  E.config.sim.yearCap = 2;
  for (let seed = 1; seed <= 3; seed += 1) {
    const r = E.sim.playRun({ seed, mode: 'normal', policy: 'balanced' });
    if (r.ended === 'cap') assert.equal(r.years, 2);
    else assert.ok(r.years <= 2);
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

test('yearRow の項目は docs/api.md 9.5節のとおりで、値は result の phase（nextYear の前）の state・view から作る（秒数は yearSeconds）', () => {
  for (const policy of POLICIES) {
    const seed = 2;
    const want = [];
    let leftAtStage = null;
    let stageAll = null; // T-721：その年に演出を全部買う額
    // T-602（15.1）：降板のたびの代役の候補の人数、ケチ進行を開いた回数と「安い歌手に替える」が出せた回数
    let subs = [];
    let cutOpened = 0;
    let cutSinger = 0;
    // T-704：約束を破った数と急上昇、T-705：引退宣言とラストステージ
    const zeros = () => ({ bookingsMoved: 0, bookingsReleased: 0, surges: 0, surgesBooked: 0, surgesToInvite: 0, retires: 0, retiresBooked: 0, retiresAway: 0, lastStagesBooked: 0, lastStagesInvited: 0, suspendedBefore: 0, suspendedAfter: 0, sponsorsBroken: 0, spun: 0, hits: 0, hitBoost: 0, hitsPlayed: 0, hitBoostPlayed: 0 });
    let promise = zeros();
    let bookedNow = []; // T-703：出演交渉の回を閉じるたびの声がけと、そのときのおすすめ
    let state = U.create({ seed });
    for (let i = 0; i < 40000 && state.phase !== 'ending'; i += 1) {
      if (state.phase === 'result') {
        const v = U.view(state);
        want.push({
          year: state.year,
          dropout: state.dropoutYears.includes(state.year),
          decidedAtLast: v.result.decidedAtLast,
          avgRating: v.result.avgRating,
          target: v.result.target,
          met: v.result.met,
          rivalTop: v.result.rivalTop,
          rivalDiff: v.result.rivalDiff,
          rank: v.result.rank,
          seconds: U.yearSeconds(state),
          leftAtEnd: v.result.leftAtEnd,
          budgetTotal: v.budget.total,
          leftAtStage,
          stageAll,
          cutCount: state.cutTimes,
          canRetire: v.result.canRetire, // T-151（D-042）：その年の result の canRetire
          // T-602（15.1）：顔ぶれ（年の始めの人数とジャンルごとの人数。view の singers は顔ぶれの全員）
          rosterSize: v.singers.length,
          rosterGenres: config.genres.map((g) => v.singers.filter((x) => x.genre === g.key).length),
          // T-617（15.2a）：名物歌手の人数（view の singer にはまだ star がないので、state の singer.star で数える）
          rosterStars: state.singers.filter((x) => x.star).length,
          subCandidates: subs,
          cutOpened,
          cutSingerOffered: cutSinger,
          booked: bookedNow.flatMap((x) => x.picks).length, // T-734：3回の合計
          bookedAsRecommended: bookedNow.length === 3 && bookedNow.every((x) => JSON.stringify(x.picks) === JSON.stringify(x.recommended)),
          ...promise,
        });
        promise = zeros();
        bookedNow = [];
        leftAtStage = null;
        stageAll = null;
        subs = [];
        cutOpened = 0;
        cutSinger = 0;
        if (state.year >= config.sim.yearCap) break;
      }
      const res = U.apply(state, S.decide(state, policy));
      if (state.phase === 'booking' && res.state.phase !== 'booking') bookedNow.push({ picks: Object.values(draftOf(U, state)).sort(), recommended: Object.values(U.view(state).booking.recommended.picks).flat().sort() });
      for (const e of res.events) if (e.type === 'eventOpened' && e.key === 'stage') {
        leftAtStage = U.view(res.state).budget.left;
        stageAll = r1(U.view(res.state).stage.options.reduce((a, o) => a + o.cost, 0));
      }
      for (const e of res.events) {
        if (e.type === 'surged') {
          promise.surges += 1;
          if (U.view(res.state).singers.find((x) => x.id === e.singerId).booked) promise.surgesBooked += 1;
          else if (!res.state.done.includes('offer')) promise.surgesToInvite += 1;
        }
        assert.ok(e.type !== 'bookingReleased', 'AI は自分から約束を破らない（企画書16.7）');
        // T-705（企画書16.5）：枠が動くのは、打診で呼んだラストステージの歌手に大トリを譲ったときだけ
        if (e.type === 'bookingMoved') {
          promise.bookingsMoved += e.moves.length;
          assert.ok(U.view(res.state).singers.some((x) => x.lastStage && !x.booked));
        }
        if (e.type === 'retireAnnounced') {
          promise.retires += 1;
          if (e.booked) promise.retiresBooked += 1;
          if (U.view(res.state).singers.find((x) => x.id === e.singerId).retireAway) promise.retiresAway += 1;
        }
        if (e.type === 'sponsorBroken') promise.sponsorsBroken += 1; // T-707
        // T-716（企画書16.8）：閉じる前の view の結果と、本番の曲順の行の上乗せから
        if (e.type === 'bookingSpun') {
          const b = U.view(res.state).booking;
          promise.spun += b.spins.length; // T-734：3回の合計
          promise.hits += b.hits.count;
          promise.hitBoost += b.hits.total;
        }
        if (e.type === 'performed' && e.hit) {
          promise.hitsPlayed += 1;
          promise.hitBoostPlayed += U.view(res.state).singers.find((x) => x.id === e.singerId).hit.boost;
        }
        // T-706：打診の前の活動自粛は年の進行のまま、あとは降板の画面が開く
        if (e.type === 'suspended') promise[res.state.phase === 'trouble' && res.state.trouble.singerId === e.singerId ? 'suspendedAfter' : 'suspendedBefore'] += 1;
        if (e.type === 'performed' && e.lastStage) promise[U.view(res.state).singers.find((x) => x.id === e.singerId).booked ? 'lastStagesBooked' : 'lastStagesInvited'] += 1;
      }
      for (const e of res.events) if (e.type === 'eventOpened' && e.key === 'trouble') subs.push(U.view(res.state).trouble.candidates.length);
      for (const e of res.events) {
        if (e.type !== 'eventOpened' || e.key !== 'cut') continue;
        cutOpened += 1;
        if (U.view(res.state).cut.options.some((o) => o.kind === 'singer')) cutSinger += 1;
      }
      state = res.state;
    }
    const r = S.playRun({ seed, mode: 'normal', policy });
    assert.equal(r.yearRows.length, want.length);
    r.yearRows.forEach((row, i) => {
      assert.deepEqual(Object.keys(row).sort(), YEAR_ROW_KEYS.slice().sort());
      for (const k of Object.keys(want[i])) assert.deepEqual(['rosterGenres', 'subCandidates'].includes(k) ? plain(row[k]) : row[k], want[i][k], `${policy} ${i + 1}年目の ${k}`);
      assert.equal(row.cut, row.cutCount > 0);
      assert.ok(row.seconds > 0);
    });
  }
});

test('stats（ドパ歌の形）：率の分母（年・プレイ・打診）、5年続投は在任 config.sim.surviveYears 年以上、潤沢は演出を全部買える残り、打ち切りは cap', () => {
  const allStage = config.stage.options.reduce((a, o) => a + o.cost, 0);
  const y = (o) =>
    Object.assign(
      { year: 1, dropout: false, decidedAtLast: false, avgRating: 30, target: 30, met: true, rivalTop: 18, rivalDiff: 12, rank: 'B', seconds: 100,
        cut: false, cutCount: 0, borrowed: false, budgetTotal: 10, leftAtStage: 0, stageAll: allStage, leftAtEnd: 0, offers: 10, declines: 0,
        boom: false, scandal: false, guestOffered: false, guestInvited: false, heavyTroubles: 0 },
      o,
    );
  const sy = config.sim.surviveYears;
  const long = Array.from({ length: sy }, (_, i) => y({ year: i + 1, avgRating: 32 }));
  const rows = [
    { seed: 1, mode: 'normal', policy: 'balanced', years: sy, ended: 'fired', yearRows: long },
    { seed: 2, mode: 'normal', policy: 'balanced', years: 2, ended: 'cap', yearRows: [
      y({ dropout: true, decidedAtLast: true, avgRating: 20, met: false, rivalDiff: -1, rank: 'D', seconds: 250, cut: true, cutCount: 2, borrowed: true, leftAtStage: allStage, offers: 15, declines: 3, boom: true, scandal: true, guestOffered: true, guestInvited: true, heavyTroubles: 2 }),
      y({ year: 2, avgRating: 26, seconds: 120, leftAtStage: allStage / 2, stageAll: allStage / 2 + 0.1 }), // T-721：半額の年は、半額の合計で数える
    ] },
  ];
  const s = S.stats(rows);
  for (const k of STATS_KEYS) assert.ok(k in s, `stats に ${k} がない`);
  for (const k of Object.keys(s)) assert.ok(!/train/i.test(k), `T-701（企画書16.1）：stats に育成スピンの ${k} が残っている`);
  const years = sy + 2;
  assert.equal(s.n, 2);
  assert.equal(s.dropoutYearRate, 1 / years);
  assert.equal(s.decidedAtLastRate, 1 / years);
  assert.equal(s.avgRatingMean, (32 * sy + 20 + 26) / years);
  assert.equal(s.survive5Rate, 1 / 2);
  assert.equal(s.yearSecondsMax, 250);
  assert.equal(s.unfinished, 1);
  assert.equal(s.cutYearRate, 1 / years);
  assert.equal(s.richYearRate, 1 / years);
  assert.equal(s.borrowYearRate, 1 / years);
  assert.equal(s.metRate, (years - 1) / years);
  assert.equal(s.rivalWinRate, (years - 1) / years);
  assert.equal(s.rankDist.D, 1 / years);
  assert.equal(s.rankDist.B, (years - 1) / years);
  assert.equal(s.boomYearRate, 1 / years);
  assert.equal(s.scandalYearRate, 1 / years);
  assert.equal(s.guestYearRate, 1 / years);
  assert.equal(s.declineRate, 3 / (10 * (years - 1) + 15));
  // 在任 surviveYears − 1 年のプレイは数えない
  const short = S.stats([{ seed: 1, mode: 'normal', policy: 'balanced', years: sy - 1, ended: 'fired', yearRows: long.slice(0, sy - 1) }]);
  assert.equal(short.survive5Rate, 0);
});

test('stats の参考（T-602。15.1）：年の始めの顔ぶれの人数の平均・最小・最大とジャンルごとの平均、代役の候補が0人・3人に満たない降板の割合、ケチ進行で安い歌手に替えるが出せた割合', () => {
  const G = config.genres.length;
  const want = config.trouble.substitute.candidates;
  const y = (o) => Object.assign({ year: 1, avgRating: 30, rank: 'B', seconds: 100, offers: 10, declines: 0, rivalTop: 18, rivalDiff: 1, heavyTroubles: 0, rosterSize: 16, rosterGenres: new Array(G).fill(1), subCandidates: [], cutOpened: 0, cutSingerOffered: 0 }, o);
  const rows = [
    { seed: 1, years: 2, ended: 'fired', yearRows: [y({ rosterSize: 14, subCandidates: [want, 0], cutOpened: 2, cutSingerOffered: 1 }), y({ year: 2, rosterSize: 18, rosterGenres: new Array(G).fill(3), subCandidates: [want - 1] })] },
    { seed: 2, years: 1, ended: 'fired', yearRows: [y({ rosterSize: 16, cutOpened: 1, cutSingerOffered: 1 })] },
  ];
  const s = S.stats(rows);
  assert.equal(s.rosterSizeMean, (14 + 18 + 16) / 3);
  assert.equal(s.rosterSizeMin, 14);
  assert.equal(s.rosterSizeMax, 18);
  assert.deepEqual(plain(s.rosterGenreMean), new Array(G).fill(5 / 3));
  assert.equal(s.subZeroRate, 1 / 3, '0人の降板 ÷ 降板の回数');
  assert.equal(s.subShortRate, 2 / 3, 'substitute.candidates 人に満たない降板 ÷ 降板の回数');
  assert.equal(s.cutSingerRate, 2 / 3, '出せた回数 ÷ ケチ進行を開いた回数');
  // T-703（docs/api.md 12.7）：声がけの数を持たない行は 0 と数える
  assert.equal(s.bookedMean, 0);
  assert.equal(s.bookedSameFirstRate, 0);
  const b = S.stats([
    { seed: 1, years: 2, ended: 'fired', yearRows: [y({ booked: 6, bookedAsRecommended: true }), y({ year: 2, booked: 3, bookedAsRecommended: true })] },
    { seed: 2, years: 1, ended: 'fired', yearRows: [y({ booked: 0, bookedAsRecommended: false })] },
  ]);
  assert.equal(b.bookedMean, 3, '声をかけた組の数の合計 ÷ すべての年');
  assert.equal(b.bookedSameFirstRate, 1 / 2, '1年目がおすすめと同じプレイ ÷ 1年目の年の数');
  // T-704（docs/api.md 12.3・12.7）：約束を破った年・急上昇。数を持たない行は 0 と数える
  for (const k of ['movedYearRate', 'releasedYearRate', 'surgeMean', 'surgeBookedRate', 'surgeInviteYearRate']) assert.equal(s[k], 0, k);
  const q = S.stats([
    { seed: 1, years: 2, ended: 'fired', yearRows: [y({ bookingsMoved: 2, surges: 3, surgesBooked: 1, surgesToInvite: 2 }), y({ year: 2, bookingsReleased: 1, surges: 1 })] },
    { seed: 2, years: 1, ended: 'fired', yearRows: [y({ bookingsMoved: 1 })] },
  ]);
  assert.equal(q.movedYearRate, 2 / 3);
  assert.equal(q.releasedYearRate, 1 / 3);
  assert.equal(q.surgeMean, 4 / 3);
  assert.equal(q.surgeBookedRate, 1 / 4, '声がけ済みの急上昇 ÷ 急上昇の回数');
  assert.equal(q.surgeInviteYearRate, 1 / 3, '打診の前に声がけしていない歌手が急上昇した年 ÷ 年の数');
  // T-705（docs/api.md 12.4・12.7）：引退宣言とラストステージ。数を持たない行は 0 と数える
  const FW = ['retireAnnounceYearRate', 'lastStageYearRate', 'lastStageBookedYearRate', 'lastStageInvitedYearRate', 'retireAwayRate', 'retireInviteRate'];
  for (const k of FW) assert.equal(s[k], 0, k);
  const f = S.stats([
    { seed: 1, years: 2, ended: 'fired', yearRows: [y({ retires: 3, retiresBooked: 2, retiresAway: 1, lastStagesBooked: 1, lastStagesInvited: 1 }), y({ year: 2, retires: 2, retiresBooked: 0 })] },
    { seed: 2, years: 1, ended: 'fired', yearRows: [y({ retires: 1, retiresBooked: 1, lastStagesBooked: 1 })] },
    { seed: 3, years: 1, ended: 'fired', yearRows: [y({})] },
  ]);
  assert.deepEqual(FW.map((k) => f[k]), [3 / 4, 2 / 4, 2 / 4, 1 / 4, 1 / 3, 1 / 3]);
  // T-706（docs/api.md 12.4 (x1)・12.7）：活動自粛のあった年（どちらか・打診の前・打診のあと）
  const SP = ['suspendYearRate', 'suspendBeforeYearRate', 'suspendAfterYearRate'];
  for (const k of SP) assert.equal(s[k], 0, k);
  const g = S.stats([
    { seed: 1, years: 3, ended: 'fired', yearRows: [y({ suspendedBefore: 1, suspendedAfter: 1 }), y({ year: 2, suspendedAfter: 2 }), y({ year: 3, suspendedAfter: 1 })] },
    { seed: 2, years: 1, ended: 'fired', yearRows: [y({})] },
  ]);
  assert.deepEqual(SP.map((k) => g[k]), [3 / 4, 1 / 4, 3 / 4]);
  // 行がなければ 0
  const z = S.stats([]);
  for (const k of SP) assert.equal(z[k], 0, k);
  for (const k of FW) assert.equal(z[k], 0, k);
  for (const k of ['rosterSizeMean', 'rosterSizeMin', 'rosterSizeMax', 'subZeroRate', 'subShortRate', 'cutSingerRate', 'bookedMean', 'bookedSameFirstRate', 'movedYearRate', 'releasedYearRate', 'surgeMean', 'surgeBookedRate', 'surgeInviteYearRate']) assert.equal(z[k], 0, k);
});

// T-151（D-042。docs/api.md 9.5節）：retireYearRate は canRetire の年 ÷ すべての年、retireRunRate は canRetire の年が1回でもあったプレイ ÷ プレイの数
test('stats の勇退の参考：retireYearRate は勇退を選べる年 ÷ すべての年、retireRunRate は選べる年が1回でもあったプレイ ÷ プレイの数。年が0なら0', () => {
  const y = (year, canRetire) => ({ year, dropout: false, decidedAtLast: false, avgRating: 30, target: 30, met: true, rivalTop: 18, rivalDiff: 12, rank: 'B',
    seconds: 100, cut: false, cutCount: 0, borrowed: false, budgetTotal: 10, leftAtStage: 0, leftAtEnd: 0, offers: 10, declines: 0,
    boom: false, scandal: false, guestOffered: false, guestInvited: false, heavyTroubles: 0, canRetire });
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
  for (const policy of POLICIES) {
    for (let seed = 1; seed <= 12; seed += 1) {
      const r = S.playRun({ seed, mode: 'normal', policy });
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
  assert.ok(retireYears > 0, '足場に勇退を選べる年がない');
});

test('many・stats はドパ歌の形だけ（見本の playOne と見本の形は T-201 で消した）。行がなければ率は 0', () => {
  assert.equal(S.playOne, undefined);
  const empty = S.stats([]);
  assert.equal(empty.n, 0);
  for (const k of ['dropoutYearRate', 'decidedAtLastRate', 'avgRatingMean', 'survive5Rate', 'yearSecondsMax', 'unfinished', 'cutYearRate', 'richYearRate']) {
    assert.equal(empty[k], 0, k);
  }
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

// T-721（docs/api.md 12.10。前の期待：balanced のテーマは決め打ち、司会はどちらもいちばん高い人）
test('企画会議：balanced は 空気＋去年と同じ＋themeWorth のいちばん大きい企画と、予備費を残して払える中で worth のいちばん大きい司会。popular は並びの先頭の企画と、払える中でいちばん高い司会', () => {
  for (const policy of POLICIES) {
    for (const state of statesAt(policy, 'plan', { want: 4 })) {
      const v = U.view(state);
      const room = v.budget.left - v.budget.total * config.sim.reserve;
      const pickable = v.plan.hosts.filter((h) => h.canPick);
      const fits = policy === 'balanced' ? pickable.filter((h) => h.cost <= room) : pickable;
      const worth = (h) => (policy === 'balanced' ? config.plan.hosts.find((x) => x.id === h.id).worth : h.cost);
      const wantHost = fits.length ? fits.reduce((a, h) => (worth(h) > worth(a) || (worth(h) === worth(a) && h.cost < a.cost) ? h : a)) : pickable.reduce((a, h) => (h.cost < a.cost ? h : a));
      const { after } = runPhase(state, policy);
      const score = (t) => t.air + t.repeat + (config.sim.balanced.themeWorth[t.id] || 0);
      const wantTheme = policy === 'balanced' ? v.plan.themes.reduce((a, t) => (score(t) > score(a) ? t : a)) : v.plan.themes[0];
      assert.equal(after.choices.theme, wantTheme.id);
      assert.equal(after.choices.host, wantHost.id);
    }
  }
});

test('スポンサー営業：popular は協賛の大きい2社、balanced は config.sim.balanced.sponsors の中で協賛の大きい2社', () => {
  for (const policy of POLICIES) {
    const [state] = statesAt(policy, 'sponsor', { want: 1 });
    const pool = config.sponsor.options.filter((o) => !o.spare && (policy === 'popular' || config.sim.balanced.sponsors.includes(o.id)));
    const want = pool
      .map((o, i) => ({ o, i }))
      .sort((a, b) => b.o.add - a.o.add || a.i - b.i)
      .slice(0, config.sponsor.max)
      .map((x) => x.o.id)
      .sort();
    const { after } = runPhase(state, policy);
    assert.deepEqual(plain(after.choices.sponsors.slice().sort()), want);
  }
});

test('打診：どちらも1人ずつ相場どおりで打診し、おまかせ（autoOffer）を使わない。popular は頼める中でいちばん人気の高い歌手', () => {
  for (const policy of POLICIES) {
    for (const state of statesAt(policy, 'offer', { want: 2 })) {
      const { steps } = runPhase(state, policy);
      for (const { state: s, action } of steps) {
        if (action.type === 'proceed') continue;
        assert.equal(action.type, 'offer');
        assert.equal(action.fee, 'standard');
        const v = U.view(s);
        const row = cardOf(v, action.singerId);
        assert.ok(row.state === 'free' || row.state === 'held');
        if (policy === 'popular') {
          const singer = (id) => v.singers.find((x) => x.id === id);
          const pop = (id) => singer(id).popularity;
          const free = askable(v).map((r) => r.singerId); // T-717：札の中から
          // T-707（企画書16.6・16.7）：契約した会社の出演の要求を、残りの席で埋められなくなる歌手は選ばない（当てはまる人がいるあいだ）
          const cast = v.singers.filter((x) => x.cast || x.dropped);
          const lack = (id) => v.policy.binds.filter((b) => b.key === 'castCount').reduce((a, b) => a + Math.max(0, b.value - cast.concat(singer(id)).filter((x) => (!b.genres.length || b.genres.includes(x.genre)) && (!b.tiers.length || b.tiers.includes(x.tier))).length), 0);
          const keeps = free.filter((id) => lack(id) <= v.offer.need - v.offer.count - 1);
          const best = Math.max(...(keeps.length ? keeps : free).map(pop));
          assert.equal(pop(action.singerId), best);
        }
      }
    }
  }
});

test('打診：balanced は届く世代の足りないところを埋める（おまかせとも popular とも違う顔ぶれになる）', () => {
  let diffAuto = 0;
  let diffPopular = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    const b = stateAt(seed, 'balanced', 'offer');
    const balanced = runPhase(b, 'balanced').after.cast.map((c) => c.id).sort();
    const auto = U.apply(b, { type: 'autoOffer' }).state.cast.map((c) => c.id).sort();
    const popular = runPhase(b, 'popular').after.cast.map((c) => c.id).sort();
    if (JSON.stringify(balanced) !== JSON.stringify(auto)) diffAuto += 1;
    if (JSON.stringify(balanced) !== JSON.stringify(popular)) diffPopular += 1;
  }
  assert.ok(diffAuto > 0, 'balanced の顔ぶれがおまかせと同じ');
  assert.ok(diffPopular > 0, 'balanced の顔ぶれが popular と同じ');
});

// 宿題 H-017 (1)（T-117）：届く世代の足りないところを埋める点（fill）を外すと落ちるテスト。
// 打診の途中（何人か決まったところ）で、決まった出場者が若い世代にだけ届くように書き換え、候補の届き方を2通りにして比べる。
// 候補がみな同じ届き方なら、balanced は歌手の重み（config.sim.balanced.offerWeights）のいちばん大きい X を選ぶ。
// 重みが X より小さい Y だけを「足りない上の世代に強く届く」ようにすると、Y を選ぶ（点が届き方の埋まり具合 × 重みなので）
test('打診：balanced は世代が偏った状況で、足りない世代に強く届く歌手を選ぶ（人気と歌唱力が少し低くても）', () => {
  const young = [1, 1, 1, 0.03, 0.03, 0.03, 0.03];
  const old = [0.03, 0.03, 0.03, 1, 1, 1, 1];
  const w = config.sim.balanced.offerWeights;
  const weight = (x) => x.popularity * w.popularity + x.skill * w.skill + x.buzz * w.buzz;
  const fillOf = (reach, cover) => reach.reduce((a, r, g) => a + r / (1 + cover[g]), 0);
  let tested = 0;
  for (let seed = 1; seed <= 40 && tested < 3; seed += 1) {
    const st = stateAt(seed, 'balanced', 'offer');
    if (!st || Dopa.binds.lacks(st).length) continue; // まだ足りない出演の要求があると、世代より先に約束の人を選ぶ（T-739 で s1 の要求が3組になり、増えた）
    // 4人以上決まったところまで balanced で進める
    let s = st;
    for (let i = 0; i < 200 && s.phase === 'offer' && s.cast.length < 4; i += 1) s = U.apply(s, S.decide(s, 'balanced')).state;
    if (s.phase !== 'offer' || U.view(s).offer.canProceed) continue;
    const castIds = s.cast.map((c) => c.id);
    const setReach = (x, ids, reach) => {
      for (const y of x.singers) if (ids.includes(y.id)) y.reach = reach.slice();
    };
    const cands = askable(U.view(s)).filter((r) => U.actions(s).some((a) => a.type === 'offer' && a.singerId === r.singerId && a.fee === 'standard'));
    const candIds = cands.map((r) => r.singerId);
    // 決まった出場者も候補も若い世代にだけ届く → 届き方が同じなので重みで決まる
    const same = patched(s, (x) => {
      setReach(x, castIds, young);
      setReach(x, candIds, young);
    });
    const pickX = S.decide(same, 'balanced');
    assert.equal(pickX.type, 'offer');
    const byId = Object.fromEntries(same.singers.map((y) => [y.id, y]));
    const rowOf = (id) => cands.find((r) => r.singerId === id);
    const X = byId[pickX.singerId];
    const xRow = rowOf(X.id);
    // Y：断られる目安が上限以下で、額が X 以下、重みが X より小さい中で重みのいちばん大きい歌手
    const ys = cands
      .filter((r) => r.singerId !== X.id && r.refusal.standard.p <= config.sim.refuseLimit && r.refusal.standard.amount <= xRow.refusal.standard.amount && weight(byId[r.singerId]) < weight(X))
      .sort((a, b) => weight(byId[b.singerId]) - weight(byId[a.singerId]));
    if (!ys.length) continue;
    const Y = byId[ys[0].singerId];
    const cover = young.map((v) => v * castIds.length);
    const ratio = fillOf(old, cover) / fillOf(young, cover);
    if (!(weight(X) / weight(Y) < ratio)) continue;
    // Y だけを、足りない上の世代に強く届くようにする
    const skewed = patched(same, (x) => setReach(x, [Y.id], old));
    const pick = S.decide(skewed, 'balanced');
    assert.deepEqual(plain(pick), { type: 'offer', singerId: Y.id, fee: 'standard' }, `seed ${seed}：足りない世代に届く ${Y.id} を選ぶ（重みのいちばん大きい ${X.id} ではなく）`);
    tested += 1;
  }
  assert.ok(tested >= 2, `確かめた場面が少ない（${tested}）`);
});

test('演出の発注：balanced は残りが予備費を割らない範囲で選び、popular は買えるものを残さない（高い順）', () => {
  for (const policy of POLICIES) {
    for (const state of statesAt(policy, 'stage', { want: 4 })) {
      const reserve = U.view(state).budget.total * config.sim.reserve;
      const { steps } = runPhase(state, policy);
      const last = steps[steps.length - 1];
      assert.equal(last.action.type, 'proceed');
      const v = U.view(last.state);
      const left = v.stage.options.filter((o) => !o.picked && o.canPick);
      if (policy === 'popular') assert.equal(left.length, 0, '買える演出が残っている');
      else {
        const picked = v.stage.options.filter((o) => o.picked);
        if (picked.length) assert.ok(v.stage.restAfter >= reserve - 1e-9, `予備費を割った（残り ${v.stage.restAfter}、予備費 ${reserve}）`);
        for (const o of left) assert.ok(o.cost > v.stage.restAfter - reserve + 1e-9, '予備費を残して買える演出が残っている');
      }
      // 選ぶ順は代金の高い順。T-606（企画書15.3。docs/api.md 11.3 (r1')）：開いたときにおすすめが選ばれているので、AI は
      // 自分の組にないものを先に外し、それから足す。足す（選んでいないものを選ぶ）操作の代金が高い順（前の期待：toggleStage はどれも足す操作）
      const toggles = steps.filter((x) => x.action.type === 'toggleStage');
      const isOn = (x) => !x.state.draft.stage.includes(x.action.stage);
      const ons = toggles.filter(isOn);
      assert.ok(toggles.slice(0, toggles.length - ons.length).every((x) => !isOn(x)), '外す操作が先');
      const costs = ons.map((x) => config.stage.options.find((o) => o.id === x.action.stage).cost);
      assert.deepEqual(costs, costs.slice().sort((a, b) => b - a));
      // 決まる組は、何も選んでいないところから選んだときと同じ（T-605 までの開き方）
      const empty = Object.assign({}, state, { draft: { stage: [] } });
      const fromEmpty = runPhase(empty, policy).after.choices.stage;
      assert.deepEqual(plain(runPhase(state, policy).after.choices.stage), plain(fromEmpty), 'おすすめで開いても、決まる演出は同じ');
    }
  }
});

test('出場歌手の発表：balanced は組の強さの差が小さくなる入れ替えだけをし、最後はどの1回の入れ替えでも差が縮まない。popular はそのまま進む', () => {
  const w = config.sim.balanced.teamStrength;
  for (const state of statesAt('balanced', 'announce', { want: 3 })) {
    const { steps } = runPhase(state, 'balanced');
    const diffOf = (s) => {
      const v = U.view(s);
      const str = (id) => {
        const x = v.singers.find((q) => q.id === id);
        return x.popularity * w.popularity + x.skill * w.skill;
      };
      const t = v.announce.teams;
      return { d: t.shu.reduce((a, id) => a + str(id), 0) - t.gin.reduce((a, id) => a + str(id), 0), t, str };
    };
    let prev = Infinity;
    for (const { state: s, action } of steps) {
      const { d, t, str } = diffOf(s);
      assert.ok(Math.abs(d) < prev + 1e-9);
      prev = Math.abs(d);
      if (action.type === 'proceed') {
        for (const a of t.shu) for (const b of t.gin) assert.ok(Math.abs(d - 2 * (str(a) - str(b))) >= Math.abs(d) - 1e-9);
      } else assert.equal(action.type, 'swapTeam');
    }
  }
  for (const state of statesAt('popular', 'announce', { want: 1 })) assert.deepEqual(plain(S.decide(state, 'popular')), { type: 'proceed' });
});

// T-703（企画書16.2）：声がけした歌手は枠の位置から動かない（docs/api.md 12.7）ので、この決まりが曲順の全部に効くのは声がけなしの年。
// 声がけ会議だけ手で全部空けて進めた年で見る（ほかは AI のまま）。声がけのある年の曲順は booking-ai-t703.test.mjs
const emptyBooking = {
  decide: (s, policy) => {
    if (s.phase !== 'booking') return S.decide(s, policy);
    return dropOne(s) || { type: 'proceed' };
  },
};
test('曲順の発表：balanced は組が交互で、各組の中の並びは同じ世代が続くのを避けるとき以外は歌唱力の低い順。popular はそのまま進む', () => {
  const states = [1, 2, 3].map((seed) => {
    let found = null;
    drive(seed, 'balanced', { sim: emptyBooking, onStep: (s) => ((found = s.phase === 'order' ? s : null), !!found) });
    assert.ok(found && !found.bookings.length, `足場：seed ${seed}`);
    return found;
  });
  for (const state of states) {
    const { steps, after } = runPhase(state, 'balanced');
    assert.ok(steps.length <= state.order.length + 1, '入れ替えが多すぎる');
    const v = U.view(steps[steps.length - 1].state);
    const teams = v.order.slots.map((x) => x.team);
    const counts = {};
    for (const t of teams) counts[t] = (counts[t] || 0) + 1;
    if (Object.keys(counts).length === 2 && Math.abs(Object.values(counts)[0] - Object.values(counts)[1]) <= 1) {
      for (let i = 1; i < teams.length; i += 1) assert.notEqual(teams[i], teams[i - 1], '組が交互でない');
    }
    // 各組の中では点（config.sim.balanced.orderKey）の低い順。ただし、その人がすぐ前の歌手といちばん強く届く世代が同じなら、同じでない人を先に
    const w = config.sim.balanced.orderKey;
    const sv = (id) => v.singers.find((x) => x.id === id);
    const key = (id) => sv(id).popularity * w.popularity + sv(id).skill * w.skill;
    const gen = (id) => sv(id).reach.indexOf(Math.max(...sv(id).reach));
    const rest = {};
    for (const x of v.order.slots) (rest[x.team] = rest[x.team] || []).push(x.singerId);
    for (const t of Object.keys(rest)) rest[t].sort((a, b) => key(a) - key(b));
    let prevGen = null;
    for (const x of v.order.slots) {
      const list = rest[x.team];
      const lowest = list[0];
      if (prevGen === null || gen(lowest) !== prevGen) assert.equal(key(x.singerId), key(lowest), '組の中で点の低い順でない');
      else if (list.some((id) => gen(id) !== prevGen)) assert.notEqual(gen(x.singerId), prevGen, '同じ世代が続いた（避けられたのに）');
      list.splice(list.indexOf(x.singerId), 1);
      prevGen = gen(x.singerId);
    }
    assert.notEqual(after.phase, 'order');
  }
  for (const state of statesAt('popular', 'order', { want: 1 })) assert.deepEqual(plain(S.decide(state, 'popular')), { type: 'proceed' });
});

test('ケチ進行：どちらも並びの先頭（失うものの小さい順）から削り、残りが0以上に戻ったら進む', () => {
  let seen = 0;
  for (const policy of POLICIES) {
    for (const state of statesAt(policy, 'cut', { want: 2, seeds: 60 })) {
      const { steps } = runPhase(state, policy);
      for (const { state: s, action } of steps) {
        const v = U.view(s);
        if (v.cut.canProceed) assert.deepEqual(plain(action), { type: 'proceed' });
        else assert.deepEqual(plain(action), { type: 'cut', id: v.cut.options[0].id });
        seen += 1;
      }
    }
  }
  assert.ok(seen > 0, 'ケチ進行が1回も起きなかった');
});

test('急な話：popular は払えるなら呼ぶ、balanced は呼んだあとも予備費が残るときだけ呼ぶ', () => {
  let seen = 0;
  for (const policy of POLICIES) {
    for (const state of statesAt(policy, 'guest', { want: 3, seeds: 30 })) {
      const v = U.view(state);
      const reserve = v.budget.total * config.sim.reserve;
      const invite = v.guest.canInvite && (policy === 'popular' || v.guest.leftAfter >= reserve - 1e-9);
      assert.deepEqual(plain(S.decide(state, policy)), { type: invite ? 'inviteGuest' : 'passGuest' });
      seen += 1;
    }
  }
  assert.ok(seen > 0);
});

test('スポンサーのニュース：不祥事で代わりを探せるなら探し、探したら（好調なら）進む', () => {
  let seen = 0;
  for (const policy of POLICIES) {
    for (const state of statesAt(policy, 'news', { want: 4, seeds: 30 })) {
      const v = U.view(state);
      assert.deepEqual(plain(S.decide(state, policy)), { type: v.news.canSearch ? 'searchSponsor' : 'proceed' });
      seen += 1;
    }
  }
  assert.ok(seen > 0);
});

test('トラブル：popular はいちばん人気の高い候補を代役に、balanced は残りで払える候補のうち届く世代の近い人（払えなければ詰める）', () => {
  let seen = 0;
  for (const policy of POLICIES) {
    for (const state of statesAt(policy, 'trouble', { want: 3, seeds: 40 })) {
      const v = U.view(state);
      const action = S.decide(state, policy);
      const cands = v.trouble.candidates;
      const sv = (id) => v.singers.find((x) => x.id === id);
      if (!cands.length) assert.deepEqual(plain(action), { type: 'shrink' });
      else if (policy === 'popular') {
        const best = Math.max(...cands.map((c) => sv(c.singerId).popularity));
        assert.equal(action.type, 'substitute');
        assert.equal(sv(action.singerId).popularity, best);
      } else {
        const ok = cands.filter((c) => v.budget.left - c.fee >= -1e-9);
        if (!ok.length) assert.deepEqual(plain(action), { type: 'shrink' });
        else {
          const out = sv(v.trouble.singerId);
          const dist = (c) => sv(c.singerId).reach.reduce((a, r, g) => a + Math.abs(r - out.reach[g]), 0);
          const best = Math.min(...ok.map(dist));
          assert.equal(action.type, 'substitute');
          assert.equal(dist(ok.find((c) => c.singerId === action.singerId)), best);
        }
      }
      seen += 1;
    }
  }
  assert.ok(seen > 0);
});
