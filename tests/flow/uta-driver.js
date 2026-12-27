'use strict';
// ドパ歌の通しテストの道具（持ち主：qa。T-111）。テストではない（名前が `.test.js` で終わらないので、`tests/index.js` は読まない）。
// uta-play.test.js と uta-spec.test.js と uta-words.test.js が使う。
//
// - エンジンは Dopa.engine（M1 のあいだは仮の名前空間（uta）だった。T-201 で Dopa.engine に入れ替わり、T-202 で読み替えた）
// - 乱数はテスト側のシード付き（mulberry32）。エンジンの乱数には触らない
// - 操作は actions(state) から選ぶ（エンジンの中身は見ない）。画面の phase の名前と操作の type の名前は docs/api.md 4節・5節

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

// 先へ進める操作（選び直しを続けて終わらないのを避けるため、重みを大きくする）。
// ほかの操作（選ぶ操作・打診・削り方・入れ替え）は重み 1。retire は取り返せない選択なので、先へ進む操作より小さい重み
const FORWARD = ['advance', 'spinBudget', 'proceed', 'nextYear', 'toEnding', 'finish', 'perform'];
const DEFAULT_WEIGHTS = { forward: 10, retire: 3, other: 1 };

function weightOf(action, weights) {
  if (FORWARD.includes(action.type)) return weights.forward;
  if (action.type === 'retire') return weights.retire;
  return weights.other;
}

// actions から重み付きで1つ選ぶ（rnd は 0以上1未満を返す関数）
function pickAction(actions, rnd, weights) {
  const w = weights || DEFAULT_WEIGHTS;
  let total = 0;
  for (const a of actions) total += weightOf(a, w);
  let x = rnd() * total;
  for (const a of actions) {
    x -= weightOf(a, w);
    if (x < 0) return a;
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

// 予定のイベントのキー（企画書2節「1年の流れ」の順。docs/api.md 3節・12.12 の暦）。
// 11個。企画書16.1（D-073）で春・夏・秋の育成スピン（2節の表の3行）がなくなり、16.2 の声がけ会議（T-703）が入り、16.12（D-093。T-734）で歌手選びが
// 5月・8月・9月・10月の4回に分かれた。
// 予算会議 4月上旬 → 企画会議 5月 → スポンサー営業 5月（D-074 (b3)）→ 出演交渉 5月下旬（booking）→ 8月（summer）→ 9月（trend）→ 歌手の打診 10月
// → 演出の発注 10月 → 出場歌手の発表 → 曲順の発表 → 本番。
// 画面の phase は出演交渉の3回とも booking。予定のキーは eventOpened の scheduled（出演交渉だけ）か key（keyOf）
const SCHEDULED = ['budget', 'plan', 'sponsor', 'booking', 'summer', 'trend', 'offer', 'stage', 'announce', 'order', 'show'];
const keyOf = (e) => e.scheduled || e.key;

// 1回の遊びを、フックを呼びながら ending の終わり（finish のあと）まで進める。
// 1回の遊びの歩数の上限（T-118・H-016 (1)）。詰まる種類の壊れ方（ケチ進行で proceed が出続ける、進める操作が出ない、など）で
// ゲートが数分止まらず、数秒で落ちるようにするための値。上限に当たったら例外を投げる。
//   通常の1回：平均約 220 歩、実測の最長 555 歩（uta-spec の 220 回、uta-play の 1000 回）→ 3000（平均の約 14 倍、最長の約 5 倍）
//   長く続ける回（目標を低くして 9〜12 年）：平均 1000〜1500 歩、実測の最長 2175 歩 → 8000（最長の約 3.7 倍）
// 通常の回で上限に近づいたら、詰まりではなくエンジンの回の長さが変わったということなので、値を見直す（緩める前に原因を見る）
const STEP_CAP = 3000;
const STEP_CAP_LONG = 8000;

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

module.exports = { STEP_CAP, STEP_CAP_LONG, load, mulberry32, pickAction, DEFAULT_WEIGHTS, FORWARD, SCHEDULED, keyOf, MONTH_DAYS, dayIndexOf, rankLetter, viewDay, playOne, collectStrings, plain };
