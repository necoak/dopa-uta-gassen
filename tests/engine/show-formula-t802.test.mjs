// 本番の式の見張り（T-802a。D-108 (1)、docs/backlog.md の T-802 の完了条件3）：古い流れ（予算・声がけ・打診）を外しても、本番の式が変わっていないこと。
// 手で組んだ8組を Dopa.show.start・perform に直接渡し、出来・得点・分ごとの視聴率・他局・平均を、外す前に測って固定した結果と1つずつ比べる。
// config の値は tests/helpers/show-formula.js の写しを入れてから測る（config の値を変えても落ちない。落ちたら式か、乱数の引く数が変わっている）。
//
// 固定した結果 fixtures/show-formula-t802.json は、2026-12-27 に 819ab34（T-801 の未コミットの分を足しても同じ）で測ったもの。**測り直して合わせない**。
// 落ちたら、式を元に戻す。上乗せの入れ方（state の形）が変わっただけなら、show-formula.js の「つなぎ口」を直す。
// 式を変えると決めたとき（POの判断）だけ、理由を書いて測り直す。
//
// 足した分 fixtures/show-formula-t802-more.json（2026-12-27、回570。qa が見つけた見張りの穴。819ab34 の写しで測った）：
//   last … 最後の組が勝っている・同点・ちょうど最高点の差・最高点より大きい差で、最後の組が歌う本番（decidedAtLast の式の両端）
//   probs … 歌唱力ごとの出来の確率（出来の傾きの小さい変化は、引いた出来だけでは見えない）

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const F = require('../helpers/show-formula.js');
const FIXED = require('./fixtures/show-formula-t802.json');
const MORE = require('./fixtures/show-formula-t802-more.json'); // 回570で足した分（下の注）

const NOT_MATCHED = '固定した結果とちがう';
const hhmm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const list = (text) => text.split(' ').map(Number);
const fixedOf = (key, [seed, year]) => FIXED.cases[key][`${seed}/${year}`];

// ずれを「どの組の・どの数」の文にして並べる
function diffsOf(got, want, wantRivals, where) {
  const out = [];
  const put = (what, g, w) => {
    if (JSON.stringify(g) !== JSON.stringify(w)) out.push(`${where} ${what}：${JSON.stringify(w)} のはずが ${JSON.stringify(g)}`);
  };
  const { start, curveStep } = F.PINNED.show;
  const points = (what, g, w, from) => {
    if (g.length !== w.length) put(`${what} の点の数`, g.length, w.length);
    w.forEach((v, k) => k < g.length && put(`${what} ${hhmm(start + (from + k) * curveStep)} の数字`, g[k] / 10, v / 10));
  };
  put('放送開始の数字', got.opening, want.opening);
  put('点の時刻', got.minutes, got.minutes.map((m, k) => start + k * curveStep));
  let from = 0;
  want.acts.forEach((w, i) => {
    const g = got.acts[i];
    const act = `${i + 1}組目 ${w.singerId}`;
    for (const [k, label] of [['singerId', '歌手'], ['grade', '出来'], ['score', '得点'], ['shu', '朱組の点'], ['gin', '銀組の点'], ['close', '接戦ボーナス'], ['avg', 'ここまでの平均']]) put(`${act} ${label}`, g[k], w[k]);
    points(act, g.us, list(w.us), from);
    from += list(w.us).length;
  });
  for (const [k, text] of Object.entries(wantRivals)) points(`他局 ${k}`, got.rivals[k], list(text), 0);
  for (const [k, label] of [['winner', '勝ち組'], ['decidedAtLast', '最後の組で決まったか'], ['avg', '平均'], ['rivalAvg', '他局の平均']]) put(label, got.ended[k], want.ended[k]);
  F.GEN_KEYS.forEach((g, k) => put(`世代 ${g} の合計`, got.gens[k], want.gens[k]));
  put('本番のあとの乱数の状態', got.rng, want.rng);
  return out;
}

function check(Dopa, key) {
  const diffs = F.RUNS.flatMap((run) => diffsOf(F.measure(Dopa, key, run), fixedOf(key, run), FIXED.rivals[run.join('/')], `[${key} シード${run[0]}・${run[1]}年目]`));
  assert.ok(!diffs.length, `${NOT_MATCHED}（${F.CASES[key].label}）：${diffs.length} か所。はじめの12か所\n${diffs.slice(0, 12).join('\n')}`);
}

function engineFor(key, before) {
  const Dopa = loadEngine();
  if (before) before(Dopa.config);
  F.pin(Dopa.config, !!F.CASES[key].ura);
  return Dopa;
}

for (const key of Object.keys(F.CASES)) test(`(式) ${F.CASES[key].label}：出来・点・分ごとの視聴率・平均が、固定した結果と同じ`, () => check(engineFor(key), key));

test('(見張り) config の値を変えても、この見張りは落ちない（値は写しから入る）', () => {
  // config の数を全部ずらしてから、写しを入れる
  const shift = (x) => {
    for (const k of Object.keys(x)) {
      if (typeof x[k] === 'number') x[k] = x[k] * 1.5 + 1;
      else if (x[k] && typeof x[k] === 'object') shift(x[k]);
    }
  };
  for (const key of ['narrow', 'all']) check(engineFor(key, shift), key);
});

test('(見張り) 固定した結果に、5つの出来・朱銀と引き分け・接戦・上限と下限が入っている', () => {
  const runs = Object.values(FIXED.cases).flatMap((c) => Object.values(c));
  const of = (pick) => [...new Set(runs.flatMap(pick))].sort();
  assert.deepEqual(Object.keys(FIXED.cases), Object.keys(F.CASES));
  for (const c of Object.values(FIXED.cases)) assert.deepEqual(Object.keys(c), F.RUNS.map((r) => r.join('/')));
  assert.deepEqual(of((r) => r.acts.map((a) => a.grade)), F.PINNED.grades.map((g) => g.key).sort());
  assert.deepEqual(of((r) => [r.ended.winner]), ['draw', 'gin', 'shu']);
  assert.deepEqual(of((r) => [r.ended.decidedAtLast]), [false, true]);
  assert.deepEqual([...new Set(runs.map((r) => r.acts.length))], [8]);
  const all = runs.flatMap((r) => r.acts.flatMap((a) => list(a.us)));
  assert.deepEqual([Math.min(...all), Math.max(...all)], F.PINNED.show.clamp.map((v) => v * 10));
});

test('(式) 最後の組が歌う前に勝っている・同点・最高点の差のときも、固定した結果と同じ', () => {
  const Dopa = engineFor('even');
  const diffs = F.LAST_RUNS.flatMap(([key, seed, year, gap]) => {
    const got = F.measure(Dopa, key, [seed, year]);
    const want = MORE.last[`${key} ${seed}/${year}`];
    const where = `[${key} シード${seed}・${year}年目]`;
    const at = want.acts[6];
    assert.equal(at.shu - at.gin, gap, `${where} 固定した結果の、最後の組の前の得点差`);
    return diffsOf(got, want, MORE.rivals[`${seed}/${year}`], where);
  });
  assert.ok(!diffs.length, `${NOT_MATCHED}：${diffs.length} か所。はじめの12か所\n${diffs.slice(0, 12).join('\n')}`);
  // 固定した結果の側の見張り：勝っていれば false、同点と最高点ちょうどの差は true、それより大きい差は false
  assert.deepEqual(F.LAST_RUNS.map(([key, seed, year]) => MORE.last[`${key} ${seed}/${year}`].ended.decidedAtLast), F.LAST_RUNS.map((x) => x[3] >= 0 && x[3] <= 12));
});

test('(式) 歌唱力ごとの出来の確率が、固定した値と同じ（小数9桁）', () => {
  const Dopa = engineFor('even');
  assert.deepEqual(Object.keys(MORE.probs), F.SKILLS.map(String));
  for (const skill of F.SKILLS) assert.deepEqual([...F.measureProbs(Dopa, skill)], MORE.probs[skill], `歌唱力 ${skill}：${NOT_MATCHED}`);
});
