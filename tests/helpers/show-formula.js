'use strict';
// 本番の式の見張り（T-802a。D-108 (1)）の材料と道具：固定した config の値・手で組んだ8組・場合・測り方。
// 使うのは tests/engine/show-formula-t802.test.mjs。固定した結果は tests/engine/fixtures/show-formula-t802.json。
//
// - 入口は Dopa.show.start と Dopa.show.perform。1年の流れ（予算会議〜打診）の操作は通らない
// - 下の数は 2026-12-27（819ab34 ＋ T-801）の config の写し。config の値を変えても、ここは直さない（見張るのは式だけ）
// - T-802b 以降で state の形（上乗せの入れ方）が変わったら、下の「つなぎ口」の関数だけを直す。固定した結果と、上乗せの数は直さない

// ---------------------------------------------------------------------------
// 固定した config（式が読む値）
// ---------------------------------------------------------------------------

const at = (h, m) => h * 60 + m;
const GEN_KEYS = ['g10', 'g20', 'g30', 'g40', 'g50', 'g60', 'g70'];
const PINNED = {
  teams: [{ key: 'shu', label: '朱組' }, { key: 'gin', label: '銀組' }],
  generations: GEN_KEYS.map((key) => ({ key, label: key })),
  rating: { decimals: 1 },
  grades: [
    { key: 'flop', label: '失敗', prob: 0.1 },
    { key: 'normal', label: '普通', prob: 0.45 },
    { key: 'good', label: '好演', prob: 0.3 },
    { key: 'great', label: '名演', prob: 0.14 },
    { key: 'legend', label: '伝説の名演', prob: 0.01 },
  ],
  show: {
    start: at(19, 15),
    end: at(23, 45),
    curveStep: 3,
    clamp: [5, 95],
    generationWeights: { g10: 0.1, g20: 0.11, g30: 0.13, g40: 0.15, g50: 0.16, g60: 0.17, g70: 0.18 },
    base: { start: 18, rise: 10 },
    singer: { reachBase: 7, popularityMid: 50, popularityPer: 0.22, buzzMid: 50, buzzPer: 0.05, lateGain: 0.5 },
    grade: {
      skillMid: 55,
      skillPer: 20,
      tilt: { flop: -1.0, normal: -0.3, good: 0.2, great: 0.6, legend: 0.9 },
      value: { flop: -3, normal: 0, good: 2.5, great: 5, legend: 9 },
      points: { flop: 0, normal: 2, good: 4, great: 7, legend: 12 },
      flat: 0.5,
      reach: 1.0,
      decay: 0.4,
    },
    highlight: { grades: ['great', 'legend'], minutes: 6, rate: 0.4 },
    fatigue: { strongAt: 0.5, grace: 2, per: 0.8, cap: 6 },
    shortfall: { need: 1.2, strength: 1.4, floor: 0.5 },
    close: { range: 8, per: 0.8 },
    rivals: [
      {
        key: 'r1',
        name: 'r1',
        ura: { label: 'r1', text: '', gens: ['g50', 'g60', 'g70'], drain: 1.5, guard: 'reach' },
        points: [[19, 15, 14], [19, 45, 16.1], [20, 15, 17.9], [20, 45, 19.3], [21, 15, 19.9], [21, 45, 19.9], [22, 15, 19.1], [22, 45, 17.6], [22, 50, 21.4], [23, 15, 19.8], [23, 45, 17.7]],
      },
      {
        key: 'r2',
        name: 'r2',
        ura: { label: 'r2', text: '', gens: ['g10', 'g20'], drain: 3, guard: 'reach' },
        points: [[19, 15, 11], [19, 45, 12.7], [20, 15, 12.8], [20, 45, 11.3], [21, 15, 9.5], [21, 20, 19.5], [21, 45, 18.1], [22, 0, 18.9], [22, 5, 10], [22, 15, 10.4], [22, 45, 12.3], [23, 15, 13], [23, 45, 11.8]],
      },
      {
        key: 'r3',
        name: 'r3',
        ura: { label: 'r3', text: '', until: at(21, 0), drain: 1.5, guard: 'hit' },
        points: [[19, 15, 7], [23, 45, 10]],
      },
    ].map((r) => Object.assign(r, { points: r.points.map(([h, m, value]) => ({ at: at(h, m), value })) })),
    rivalYear: {
      stream: 'rivals',
      lift: 8,
      levels: [{ key: 'weak', rate: 0.3, shift: -3 }, { key: 'normal', rate: 0.5, shift: 0 }, { key: 'strong', rate: 0.2, shift: 5 }],
      quiet: { rate: 0.5, label: '静かな年', text: '' },
    },
  },
  // 企画・司会は、本番の式に効く決まり（rating・roll・close）を持つものと、空気に合うかを見るものだけ
  plan: {
    airs: [{ key: 'showa', label: '', text: '', themes: ['tear', 'rivalry'] }, { key: 'heisei', label: '', text: '', themes: ['heisei', 'open'] }],
    themes: [
      { id: 'tear', name: '', who: null, need: 0, rules: [] },
      { id: 'rivalry', name: '', who: null, need: 0, rules: [{ kind: 'close', times: 1.5 }] },
    ],
    hosts: [
      { id: 'big', name: '', short: '', rules: [{ kind: 'rating', value: 1.5 }] },
      { id: 'doku', name: '', short: '', rules: [{ kind: 'roll', prob: 0.35, hit: 4, miss: -1 }] },
    ],
    offer: { stream: 'plan' },
    bonus: { air: 0.5, repeat: -1 },
  },
};

// 固定した値を、このエンジンの config に入れる（節ごとに、書いてあるキーを丸ごと置きかえる）。
// ura が false なら、裏番組が取っていく分を 0 にする（区切りAでは効き目を止めるので、裏番組の入る場合と入らない場合を分けて見張る）
function pin(config, ura) {
  const values = structuredClone(PINNED);
  if (!ura) for (const r of values.show.rivals) r.ura.drain = 0;
  for (const key of Object.keys(values)) {
    if (Array.isArray(values[key])) config[key] = values[key];
    else config[key] = Object.assign(config[key] || {}, values[key]);
  }
}

// ---------------------------------------------------------------------------
// 手で組んだ8組（歌う順。朱組・銀組は交互。持ち味なし）
// ---------------------------------------------------------------------------

const singer = (id, skill, popularity, buzz, reach) => ({ id, skill, popularity, buzz, reach });
const LINEUPS = {
  // どの世代にも届く（取りこぼしの係数 1）
  even: [
    singer('a1', 35, 42, 80, [0.9, 0.8, 0.4, 0.2, 0.1, 0, 0]),
    singer('a2', 60, 55, 45, [0.1, 0.3, 0.7, 0.8, 0.5, 0.2, 0.1]),
    singer('a3', 88, 61, 30, [0, 0.1, 0.2, 0.4, 0.7, 0.9, 0.9]),
    singer('a4', 47, 50, 66, [0.6, 0.7, 0.5, 0.3, 0.2, 0.1, 0]),
    singer('a5', 72, 68, 52, [0.2, 0.4, 0.8, 0.9, 0.6, 0.3, 0.2]),
    singer('a6', 25, 38, 91, [0.8, 0.6, 0.3, 0.1, 0, 0, 0]),
    singer('a7', 95, 74, 48, [0.1, 0.1, 0.3, 0.5, 0.8, 0.9, 0.8]),
    singer('a8', 80, 83, 71, [0.3, 0.5, 0.7, 0.8, 0.8, 0.7, 0.6]),
  ],
  // 若い世代と70代に届かない（取りこぼしの係数 1 未満。続けて届かない世代が離れる）
  narrow: [
    singer('b1', 52, 47, 35, [0, 0.1, 0.3, 0.6, 0.7, 0.5, 0.1]),
    singer('b2', 90, 58, 40, [0.1, 0.1, 0.4, 0.7, 0.8, 0.4, 0.1]),
    singer('b3', 30, 44, 73, [0.2, 0.3, 0.6, 0.7, 0.4, 0.2, 0]),
    singer('b4', 66, 71, 22, [0, 0, 0.2, 0.5, 0.8, 0.7, 0.2]),
    singer('b5', 78, 52, 57, [0.1, 0.2, 0.5, 0.8, 0.6, 0.3, 0.1]),
    singer('b6', 41, 63, 88, [0.2, 0.2, 0.4, 0.6, 0.5, 0.3, 0.1]),
    singer('b7', 84, 79, 50, [0.1, 0.1, 0.3, 0.5, 0.9, 0.8, 0.3]),
    singer('b8', 97, 88, 64, [0.3, 0.2, 0.5, 0.8, 0.9, 0.8, 0.2]),
  ],
};
// 10代〜30代にまったく届かない（取りこぼしの係数の下限）
LINEUPS.lost = LINEUPS.narrow.map((s) => Object.assign({}, s, { reach: s.reach.map((v, k) => (k < 3 ? 0 : v)) }));

// ---------------------------------------------------------------------------
// つなぎ口：state の作り方と、上乗せの入れ方（いまのエンジンの形）
// ---------------------------------------------------------------------------

function baseState(lineup, seed, year) {
  const singers = structuredClone(LINEUPS[lineup]);
  return {
    seed,
    year,
    singers,
    cast: singers.map((s, i) => ({ id: s.id, team: i % 2 ? 'gin' : 'shu' })),
    order: singers.map((s) => s.id),
    choices: { theme: null, host: null },
  };
}

// 1組ごとの上乗せ（%ポイント。歌う順に8つ。取りこぼしの係数の外で足す）。
// T-802b から、入り口は show.js のつなぎ口 actBoost（(singer, i, n) を受ける）。list がなければ上乗せなし
function setBoosts(Dopa, list) {
  Dopa.show.actBoost = () => (singer, i) => (list ? list[i] : 0);
}

// 番組全体の上乗せ（show.js のつなぎ口 programItems が、企画と司会の決まりから項目にする）・接戦の倍率：企画 theme と司会 host（空気 air に合えば ＋、去年と同じ企画 last なら −）
function setPlan(state, { theme, host, air, last }) {
  state.choices = { theme, host };
  state.air = { key: air };
  state.lastPlan = last ? { theme: last } : null;
}

// ---------------------------------------------------------------------------
// 場合（それぞれ RUNS の全部で測る）
// ---------------------------------------------------------------------------

const BOOSTS = [4, 0, 10, 2.5, 0, 6, 1.5, 16];
const CASES = {
  even: { label: '上乗せなし（どの世代にも届く8組）', lineup: 'even' },
  narrow: { label: '上乗せなし（届かない世代のある8組）', lineup: 'narrow' },
  boost: { label: '1組ごとの上乗せ', lineup: 'narrow', boosts: BOOSTS },
  after: { label: '全体の上乗せ（係数の外：空気に合う・去年と同じ・司会の当たり外れ）', lineup: 'narrow', plan: { theme: 'tear', host: 'doku', air: 'showa', last: 'tear' } },
  flat: { label: '全体の上乗せ（係数の中：司会）', lineup: 'narrow', plan: { theme: 'tear', host: 'big', air: 'heisei' } },
  close: { label: '接戦の倍率', lineup: 'even', plan: { theme: 'rivalry', host: null, air: 'heisei' } },
  ura: { label: '裏番組', lineup: 'even', ura: true },
  all: { label: '全部を重ねる', lineup: 'narrow', boosts: BOOSTS, plan: { theme: 'rivalry', host: 'doku', air: 'showa' }, ura: true },
  clamp: { label: '数字の上限と下限・係数の下限', lineup: 'lost', boosts: [-60, 0, 90, 0, 0, -60, 0, 90] },
};
// [シード, 年]
const RUNS = [[1, 1], [4, 3], [7, 2], [23, 5], [404, 1], [90210, 8]];
// 最後の組（銀組）が歌う前の得点差が決まっている本番（回570で足した）：[場合, シード, 年, 相手の組の点 − 最後の組の点]。
// 上の RUNS は、どれも最後の組が負けている本番だけだった（decidedAtLast の gap >= 0 を消しても落ちない）
const LAST_RUNS = [['even', 9, 1, -3], ['even', 34, 1, -1], ['narrow', 37, 1, -12], ['narrow', 5, 1, 0], ['narrow', 39, 1, 0], ['even', 18, 1, 12], ['even', 1, 1, 13]];
// 出来の確率を見る歌唱力（0 と 100 は端。55 は skillMid）
const SKILLS = [0, 25, 40, 55, 72, 88, 100];

// ---------------------------------------------------------------------------
// 測る
// ---------------------------------------------------------------------------

const tenths = (v) => Math.round(v * 10); // 視聴率は小数1桁なので、10倍の整数で持つ
const micro = (v) => Math.round(v * 1e6) / 1e6; // 足し算の誤差だけを落とす

// 1回の本番を最後まで歌わせた結果（JSON にできる形。固定した結果と同じ形）。Dopa は pin を済ませたエンジン
function measure(Dopa, caseKey, [seed, year]) {
  const c = CASES[caseKey];
  const state = baseState(c.lineup, seed, year);
  setBoosts(Dopa, c.boosts);
  if (c.plan) setPlan(state, c.plan);
  const rng = Dopa.rng.create(seed);
  Dopa.show.start(state);
  const opening = state.show.rating;
  const acts = [];
  const rivals = { r1: [], r2: [], r3: [] };
  const minutes = [];
  let ended = null;
  for (let i = 0; i < state.singers.length; i += 1) {
    const res = Dopa.show.perform(state, rng);
    const p = res.performed;
    for (const x of p.curve) {
      minutes.push(x.minute);
      for (const k of Object.keys(rivals)) rivals[k].push(tenths(x[k]));
    }
    acts.push({ singerId: p.singerId, grade: p.grade, score: p.score, shu: p.scores.shu, gin: p.scores.gin, close: p.closeBonus, avg: p.avgAfter, us: p.curve.map((x) => tenths(x.us)) });
    ended = res.ended;
  }
  return {
    opening,
    acts,
    minutes,
    rivals,
    ended: { winner: ended.winner, decidedAtLast: ended.decidedAtLast, avg: ended.avgRating, rivalAvg: Object.assign({}, ended.rivalAvg) },
    gens: GEN_KEYS.map((g) => micro(state.show.genTotals[g])),
    rng: rng.save(), // 引いた乱数の数（1組に1回）が変わると、ここがずれる
  };
}

// 出来の確率（grades の並び。小数9桁）。歌唱力のほかは even の1組目のまま
const PROB_DIGITS = 1e9;
function measureProbs(Dopa, skill) {
  const state = baseState('even', 1, 1);
  state.singers[0].skill = skill;
  return Dopa.show.gradeProbs(state, state.singers[0]).map((p) => Math.round(p.prob * PROB_DIGITS) / PROB_DIGITS);
}

module.exports = { PINNED, LINEUPS, CASES, RUNS, LAST_RUNS, SKILLS, GEN_KEYS, pin, measure, measureProbs };
