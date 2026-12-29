'use strict';
// ドパ歌の通しテストの道具（持ち主：qa。T-111）。テストではない（名前が `.test.js` で終わらないので、`tests/index.js` は読まない）。
// tests/flow の通しテストが使う。
//
// - エンジンは Dopa.engine
// - 乱数はテスト側のシード付き（mulberry32）。エンジンの乱数には触らない
// - 操作は actions(state) から選ぶ（エンジンの中身は見ない）。**phase の名前は持たない**（T-804）：actions の先頭がいつも「先へ進む操作」
//   （docs/api.md 5節・13.2）なので、先頭を選びやすくして歩く。抽選の phase が増えても（T-806）直さずに歩ける

const { loadEngine } = require('../helpers/engine.js');

function load() {
  const Dopa = loadEngine();
  const E = Dopa.engine;
  if (!E || typeof E.create !== 'function' || typeof E.actions !== 'function') throw new Error('ドパ歌のエンジン（Dopa.engine）がありません');
  return { Dopa, E };
}

// シード付きの乱数（0以上1未満）
function mulberry32(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 重み：actions の先頭（いつも先へ進む操作。docs/api.md 13.2）は大きくする（選び直し・引き直しを続けて終わらないのを避ける）。
// retire は取り返せない選択なので、先へ進む操作より小さい重み。ほかの操作は 1
const DEFAULT_WEIGHTS = { forward: 10, retire: 3, other: 1 };

function weightOf(action, weights, index) {
  if (action.type === 'retire') return weights.retire;
  return index === 0 ? weights.forward : weights.other;
}

// actions から重み付きで1つ選ぶ（rnd は 0以上1未満を返す関数）
function pickAction(actions, rnd, weights) {
  const w = weights || DEFAULT_WEIGHTS;
  let total = 0;
  for (let i = 0; i < actions.length; i += 1) total += weightOf(actions[i], w, i);
  let x = rnd() * total;
  for (let i = 0; i < actions.length; i += 1) {
    x -= weightOf(actions[i], w, i);
    if (x < 0) return actions[i];
  }
  return actions[actions.length - 1];
}

// 日付（月・日）から 4月1日を 0 とする通し番号（カレンダーの事実。4月〜12月）
const MONTH_DAYS = { 4: 30, 5: 31, 6: 30, 7: 31, 8: 31, 9: 30, 10: 31, 11: 30, 12: 31 };
function dayIndexOf(month, dayOfMonth) {
  let n = 0;
  for (let m = 4; m < month; m += 1) n += MONTH_DAYS[m];
  return n + dayOfMonth - 1;
}

// view の date → 通し番号
function viewDay(view) {
  return dayIndexOf(view.date.month, view.date.dayOfMonth);
}

// 1回の遊びを、フックを呼びながら ending の終わり（finish のあと）まで進める。
// 1回の遊びの歩数の上限（T-118・H-016 (1)）。詰まる種類の壊れ方（proceed が出続ける、進める操作が出ない、など）で
// ゲートが数分止まらず、数秒で落ちるようにするための値。上限に当たったら例外を投げる。
//   実測の最長（旧の流れ。いまの流れは1年の歩数がこれより少ない）：通常の1回 555 歩 → 3000、長く続ける回 2175 歩 → 8000
// 通常の回で上限に近づいたら、詰まりではなくエンジンの回の長さが変わったということなので、値を見直す（緩める前に原因を見る）
const STEP_CAP = 3000;
const STEP_CAP_LONG = 8000;

// actions の先頭を押し続けて、stop(state) が真になるまで進める（phase の名前を持たない歩き方）。cap 歩で着かなければ例外
function press(E, state, stop, cap) {
  const limit = cap || STEP_CAP;
  let s = state;
  for (let n = 0; !stop(s); n += 1) {
    const a = E.actions(s)[0];
    if (!a) throw new Error(`操作がなくなった（phase ${s.phase}）`);
    if (n >= limit) throw new Error(`${limit} 歩で着かない（phase ${s.phase}）`);
    s = E.apply(s, a).state;
  }
  return s;
}

// opts: { seed, rnd, weights, maxSteps, yearCap（これを超えたら retire の重みを大きくする）, onStep(ctx), onState(state, ctx) }
// onStep は apply の前（before: state, view は読んだときだけ）と後（after: result）で呼ぶ
// onState（T-305 で足した。省くと今までと同じ）は、create のすぐあと（ctx.result は null）と、apply のたび（ctx.result はその結果）に、
//   これから遊び続ける state を渡して呼ぶ。state（別のオブジェクトでもよい）を返すと、遊びはその state で続く（保存して読み直した state で続ける通しプレイ）。
//   何も返さなければ（undefined）そのまま
function playOne(E, opts) {
  const rnd = opts.rnd || mulberry32(opts.seed * 7 + 1);
  const weights = Object.assign({}, DEFAULT_WEIGHTS, opts.weights || {});
  const maxSteps = opts.maxSteps || STEP_CAP;
  let state = E.create({ seed: opts.seed });
  if (opts.onState) state = opts.onState(state, { steps: 0, result: null }) || state;
  let steps = 0;
  const chosen = [];
  for (;;) {
    const actions = E.actions(state);
    if (!actions.length) break;
    steps += 1;
    if (steps > maxSteps) throw new Error(`終わらない（seed ${opts.seed}、${maxSteps} 歩、phase ${state.phase}）`);
    const w = opts.yearCap && state.year > opts.yearCap ? Object.assign({}, weights, { retire: 1000 }) : weights;
    const action = opts.chooser ? opts.chooser(state, actions, rnd) : pickAction(actions, rnd, w);
    chosen.push(action);
    const before = state;
    const result = E.apply(state, action);
    if (opts.onStep) opts.onStep({ before, action, result, actions, steps });
    state = result.state;
    if (opts.onState) state = opts.onState(state, { steps, result }) || state;
  }
  return { state, steps, chosen };
}

// 数値のランク（G〜S）。`ranks` は config.singer.ranks（min の大きい順）。企画書に境目の数がない（Q3）ので config から読む
function rankLetter(ranks, value) {
  for (const r of ranks) if (value >= r.min) return r.rank;
  return ranks[ranks.length - 1].rank;
}

// 文字列を、ネストした値の中から全部集める
function collectStrings(value, out) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) collectStrings(v, out);
  else if (value && typeof value === 'object') for (const k of Object.keys(value)) collectStrings(value[k], out);
  return out;
}

// vm の中で作られた値を、このテストの世界の素の値に写す（deepStrictEqual のため）
const plain = (v) => JSON.parse(JSON.stringify(v));

module.exports = { STEP_CAP, STEP_CAP_LONG, load, mulberry32, pickAction, DEFAULT_WEIGHTS, MONTH_DAYS, dayIndexOf, rankLetter, viewDay, press, playOne, collectStrings, plain };
