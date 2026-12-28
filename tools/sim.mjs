#!/usr/bin/env node
// ドパ歌 バランス検証。
//
//   node tools/sim.mjs                 既定の人数で回し、不変条件（企画書「バランス設計」）の合否を出す
//   node tools/sim.mjs --n 1000        遊び方ごとの人数（値合わせの途中は 1000 人でよい。揺れは4000人の2倍）
//   node tools/sim.mjs --quick         少ない人数で素早く見る（形の確認用）
//   node tools/sim.mjs --only I1,I3    見たい不変条件だけ出す（測るのは全部。最後の行も全部で数える）
//   node tools/sim.mjs --set gacha.tickets.win=2 --set producer.targetStep=1
//                                      config の値を、この回だけ差し替えて測る（ファイルは書きかえない。書き方は setConfig の頭の注）
//   node tools/sim.mjs --workers 4     並べて回すスレッドの数（既定は CPU の数、4 まで。1 なら並べない。結果はスレッドの数によらず同じ）
//
// 遊び方は3つ（Dopa.sim.plays。docs/api.md 13.9）で、どれも同じシード（1〜人数）を遊ぶ：
//   none 引き直さない人／spend すぐ使い切る人／save 使い分ける人（去年届かなかった年だけ券を使う）
//
// 判定は「合格」「不合格」「未測定」の3つ（docs/api.md 9.5節「tools/sim.mjs の出力の約束」、D-007）。
//   - 未測定にしてよいのは、エンジンに測る入口（Dopa.sim.playRun）がまだないときだけ（理由も出す）
//   - 入口があるのに値が欠けて測れない不変条件は、不合格
//
// 終了コード: 0 全部合格 / 1 1つでも不合格 / 2 道具の失敗 / 3 不合格はないが未測定がある
// 最後の行は「結果: 合格数/全体 合格」。未測定があれば「（未測定 n：I1〜I7）」を後ろに足す（tools/gate.mjs が読む）。
//
// エンジンは src/engine/order.json の順に vm で読み込む（tests/helpers/engine.js と同じ作り）。
// ブラウザの `?sim` と同じ src/engine/sim.js を使う（docs/dev-plan.md 8節）。
//
// 不変条件の正は docs/game-design.md の「バランス設計」の節。ここに目標を独自に足さない。
// 目標の数は下の GOALS に置き、tests/engine/sim-goals.test.mjs が企画書の表の数と照らす（宿題 H-003 の (3)）。
// 表の下に「参考」（遊び方ごとの数。不変条件ではない）を出す。最後の「結果:」の行の数には入れない（docs/api.md 9.5節）。
// 「揺れ」は、人数が限られることによる値のぶれの幅（±。95%。sim.stats の margin）。目標の境目がこの幅の中なら、人数を増やして見直す
//
// このファイルは import もできる（tests/engine/sim-invariants.test.mjs が判定の分かれ目を確かめる）。
// 直接 node で動かしたときだけ、測って表を出す。

import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE_DIR = join(ROOT, 'src', 'engine');
export const RECOMMENDED_N = 4000;
const QUICK_N = 300;
const MAX_WORKERS = 4; // 既定で並べるスレッドの数の上限（道具の数。ゲームの数値ではない）

// 測るときのモード（企画書 I4「通常モードで」。MVP は通常だけ＝docs/api.md 3節）
export const MODE = 'normal';
// 遊び方（Dopa.sim.plays と同じ並び。tests/engine/sim-invariants.test.mjs が見る）
export const PLAYS = ['none', 'spend', 'save'];
const PLAY_LABEL = { none: '引き直さない', spend: 'すぐ使い切る', save: '使い分ける' };

export const UNMEASURED_REASON = 'エンジンに Dopa.sim.playRun がない（docs/api.md 9.5節）';

// ---------------------------------------------------------------------------
// 不変条件の目標の数（企画書12節「バランス設計」の表の「目標」の列と同じ数。宿題 H-003 の (3)）。
//   min：その値以上（含む）、max：その値以下（含む）
//   率は 0〜1（企画書の % ÷ 100）、I5 は秒（企画書の分 × 60）、I1・I3 は割合の差（ポイント＝% どうしの引き算）
// tests/engine/sim-goals.test.mjs が、企画書の表から読んだ数とこの数が同じこと、判定（ok）の境目がこの数であることを見る。
// 企画書の目標を変えたら、ここも同じ数に直す（直さなければ、そのテストが落ちる）
// ---------------------------------------------------------------------------
export const GOALS = {
  I1: { min: 20 }, // 前者が20ポイント以上高い
  I2: { min: 0.3 }, // 30%以上
  I3: { min: 10 }, // 前者が10ポイント以上高い
  I4: { min: 0.3, max: 0.5 }, // 30〜50%
  I5: { max: 300 }, // 5分以内
  I6: { max: 0.2 }, // 20%以下
  I7: { max: 0.5 }, // 50%以下
};

// 値が目標の中か（GOALS の形）
export function within(goal, v) {
  if (!isNum(v)) return false;
  if (goal.min !== undefined && v < goal.min) return false;
  if (goal.max !== undefined && v > goal.max) return false;
  return true;
}

// ---------------------------------------------------------------------------
// 不変条件（企画書「バランス設計」の表と同じ番号・同じ目標）
//   measure(byPlay) は { value, actual, margin } か { missing: '欠けている値の説明' } を返す（margin は揺れの幅の文。なければ空）
//   目標の中かどうかは、value と GOALS の数で決める（ok）
// ---------------------------------------------------------------------------
const pct = (v) => (v * 100).toFixed(1) + '%';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function field(byPlay, play, key) {
  const s = byPlay[play];
  const v = s ? s[key] : undefined;
  return isNum(v) ? { ok: true, value: v, margin: ((s && s.margin) || {})[key] } : { ok: false, missing: play + ' の stats.' + key + ' がない' };
}
// 1つの遊び方の割合1つ
const rateOf = (play, key) => (byPlay) => {
  const f = field(byPlay, play, key);
  return f.ok ? { value: f.value, actual: pct(f.value), margin: isNum(f.margin) ? '±' + (f.margin * 100).toFixed(1) : '' } : { missing: f.missing };
};
// 5年以上続く人の割合が、使い分ける人は遊び方 other の人より何ポイント高いか。揺れの幅は、2つの遊び方の揺れを別々のものとして足した幅
// （同じシードを遊ぶので、ほんとうの揺れはこれより小さいことはあっても、ふつう大きくない）
const gapOver = (other) => (byPlay) => {
  const a = field(byPlay, 'save', 'survive5Rate');
  const b = field(byPlay, other, 'survive5Rate');
  if (!a.ok || !b.ok) return { missing: [a.missing, b.missing].filter(Boolean).join('、') };
  const gap = Number(((a.value - b.value) * 100).toFixed(6)); // 引き算の端数で、ちょうどの差が境目を割らないように
  return { value: gap, actual: pct(a.value) + ' − ' + pct(b.value) + ' ＝ ' + gap.toFixed(1), margin: isNum(a.margin) && isNum(b.margin) ? '±' + (Math.hypot(a.margin, b.margin) * 100).toFixed(1) : '' };
};
const inv = (id, label, target, measure) => ({ id, label, target, measure, ok: (v) => within(GOALS[id], v) });

export const INVARIANTS = [
  inv('I1', '引き直しに意味がある：5年以上続く人（使い分ける − 引き直さない）', '前者が20ポイント以上高い', gapOver('none')),
  inv('I2', '使い分ける人で、組の勝敗が最後の1組で決まる年', '30%以上', rateOf('save', 'decidedAtLastRate')),
  inv('I3', '使いどころに意味がある：5年以上続く人（使い分ける − すぐ使い切る）', '前者が10ポイント以上高い', gapOver('spend')),
  inv('I4', '使い分ける人が、5年以上続投できる割合', '30〜50%', rateOf('save', 'survive5Rate')),
  // 上限の条件なので、3つの遊び方のいちばん長い年で測る
  inv('I5', '1年が5分以内で終わる（年の進行・本番・抽選の演出の秒の合計）', '5分以内（300秒）', (byPlay) => {
    const all = PLAYS.map((p) => field(byPlay, p, 'yearSecondsMax'));
    if (all.some((f) => !f.ok)) return { missing: all.map((f) => f.missing).filter(Boolean).join('、') };
    const worst = Math.max(...all.map((f) => f.value));
    return { value: worst, actual: '最長 ' + worst.toFixed(1) + '秒', margin: '' };
  }),
  inv('I6', '運だけで終わらない：使い分ける人が、最短の2年で交代になる割合', '20%以下', rateOf('save', 'firedFastRate')),
  inv('I7', '使い分ける人が、年の終わりに券が0枚か余りすぎの年', '50%以下', rateOf('save', 'ticketsBadRate')),
];

// ---------------------------------------------------------------------------
// 測る（エンジンを受け取る。テストでは偽のエンジンを渡す）
// 返すもの: { results: [{ id, label, target, verdict: '合格'|'不合格'|'未測定', actual, margin }], byPlay（遊び方 → stats）, reason, error }
// ---------------------------------------------------------------------------
export function hasRunEntry(Dopa) {
  return !!(Dopa && Dopa.sim && typeof Dopa.sim.playRun === 'function');
}

export function measureStats(Dopa, n) {
  return Object.fromEntries(PLAYS.map((policy) => [policy, Dopa.sim.stats(Dopa.sim.many({ n, mode: MODE, policy, seedFrom: 1 }))]));
}

export function judge(byPlay) {
  return INVARIANTS.map(({ id, label, target, measure, ok }) => {
    const m = measure(byPlay || {});
    if (m.missing) return { id, label, target, verdict: '不合格', actual: '測れない：' + m.missing, margin: '' };
    return { id, label, target, verdict: ok(m.value) ? '合格' : '不合格', actual: m.actual, margin: m.margin };
  });
}

// 本物のエンジンを、シードの範囲ごとに別のスレッド（worker_threads）で回す。シードの並び（1〜n）は measureStats と同じで、
// 各プレイはほかのプレイとかかわりがないので、結果（行の並びと stats）はスレッドの数によらず measureStats と同じになる。
// 行（RunSummary）をシードの順につなぎ、このスレッドの Dopa.sim.stats でまとめる
export function splitSeeds(n, parts) {
  const out = [];
  const k = Math.max(1, Math.min(parts, n));
  let from = 1;
  for (let i = 0; i < k; i += 1) {
    const size = Math.floor(n / k) + (i < n % k ? 1 : 0);
    out.push({ seedFrom: from, n: size });
    from += size;
  }
  return out;
}

function runChunk(chunk) {
  return new Promise((resolveChunk, reject) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { simChunk: chunk } });
    let done = false;
    w.once('message', (rows) => {
      done = true;
      resolveChunk(rows);
    });
    w.once('error', reject);
    w.once('exit', (code) => {
      if (!done) reject(new Error('sim のスレッドが結果を返さずに終わった（終了コード ' + code + '）'));
    });
  });
}

// sets は --set の並び（スレッドは自分でエンジンを読み込むので、同じ差し替えをする）
export async function measureStatsParallel(Dopa, n, workers, sets) {
  const tasks = PLAYS.flatMap((policy) => splitSeeds(n, workers).map((c) => ({ policy, mode: MODE, seedFrom: c.seedFrom, n: c.n, sets: sets || [] })));
  const results = await runTasks(tasks, workers);
  return Object.fromEntries(PLAYS.map((policy) => [policy, Dopa.sim.stats(results.filter((r, i) => tasks[i].policy === policy).flat())]));
}

// 仕事（runChunk の chunk）を workers 本のスレッドで順に片付け、結果を tasks の並びで返す
async function runTasks(tasks, workers) {
  const results = new Array(tasks.length);
  let next = 0;
  async function lane() {
    while (next < tasks.length) {
      const i = next;
      next += 1;
      results[i] = await runChunk(tasks[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(workers, tasks.length) }, lane));
  return results;
}

// 全部の不変条件に、同じ判定と理由を付ける
const allAs = (verdict, why) => INVARIANTS.map(({ id, label, target }) => ({ id, label, target, verdict, actual: why, margin: '' }));

function unmeasured() {
  return { results: allAs('未測定', UNMEASURED_REASON), byPlay: null, reason: UNMEASURED_REASON, error: null };
}

// 入口があるのに測れない（例外が出る）ときは、全部を不合格にする（未測定にしない）
function failedAll(e) {
  const why = '測る途中で例外：' + (e && e.message ? e.message : String(e));
  return { results: allAs('不合格', why), byPlay: null, reason: null, error: why };
}

const judged = (byPlay) => ({ results: judge(byPlay), byPlay, reason: null, error: null });

export function evaluate(Dopa, options) {
  const n = (options && options.n) || RECOMMENDED_N;
  if (!hasRunEntry(Dopa)) return unmeasured();
  try {
    return judged(measureStats(Dopa, n));
  } catch (e) {
    return failedAll(e);
  }
}

// 本物のエンジンをスレッドに分けて測る（直接動かしたときに使う）。workers が 1 以下なら evaluate と同じ（このスレッドで回す）。
// options.sets は、Dopa にもう当ててある差し替え（setConfig）の並び
export async function evaluateParallel(Dopa, options) {
  const n = (options && options.n) || RECOMMENDED_N;
  const workers = (options && options.workers) || 1;
  if (workers <= 1) return evaluate(Dopa, { n });
  if (!hasRunEntry(Dopa)) return unmeasured();
  try {
    return judged(await measureStatsParallel(Dopa, n, workers, options.sets));
  } catch (e) {
    return failedAll(e);
  }
}

// ---------------------------------------------------------------------------
// config の値を、この回だけ差し替える（--set 場所=値。ソースは書きかえない）
//   場所は、点でつないだ config のキー。配列の中は、番号（0 から）か、その行の key・id：
//     gacha.tickets.win=2　gacha.power.3=18　gacha.abilities.planner.effect.tickets=2　plan.hosts.captain.rules.0.add=4　gacha.stages.flying.rules.0.value=4
//   値は JSON で書く（数・true・[3,6,10,16] など）。JSON で読めないものは文字列とみなす。
//   場所がない・種類がちがう（数の所に文字列など）ときは例外（打ち間違いを、差し替えずに測った結果と取り違えないように）
// 戻り：{ path, before, after }
// ---------------------------------------------------------------------------
const kindOf = (v) => (v === null ? 'null' : Array.isArray(v) ? '配列' : typeof v);
export function setConfig(Dopa, text) {
  const at = text.indexOf('=');
  if (at < 1) throw new Error('--set は 場所=値 の形で書く：' + text);
  const path = text.slice(0, at).trim();
  const raw = text.slice(at + 1).trim();
  let after;
  try {
    after = JSON.parse(raw);
  } catch {
    after = raw;
  }
  let box = null;
  let last = null;
  let here = Dopa.config;
  for (const key of path.split('.')) {
    box = here;
    last = Array.isArray(here) && !/^\d+$/.test(key) ? here.findIndex((x) => x && (x.key === key || x.id === key)) : key;
    if (!box || typeof box !== 'object' || !Object.prototype.hasOwnProperty.call(box, last)) throw new Error('config に ' + path + ' がない（' + key + ' の所）');
    here = box[last];
  }
  if (here !== null && kindOf(here) !== kindOf(after)) throw new Error('config の ' + path + ' は' + kindOf(here) + 'なのに、' + kindOf(after) + 'を入れようとした：' + raw);
  box[last] = after;
  return { path, before: here, after };
}

// 番号の並びを短く書く（I1,I2,I3 → I1〜I3。飛びがあれば「、」でつなぐ）
export function formatIds(ids) {
  const nums = ids.map((id) => Number(id.slice(1))).sort((a, b) => a - b);
  const parts = [];
  for (let i = 0; i < nums.length; ) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j += 1;
    parts.push(j - i >= 2 ? 'I' + nums[i] + '〜I' + nums[j] : nums.slice(i, j + 1).map((x) => 'I' + x).join('、'));
    i = j + 1;
  }
  return parts.join('、');
}

// 最後の行と終了コード
export function summarize(results) {
  const passed = results.filter((r) => r.verdict === '合格').length;
  const failed = results.filter((r) => r.verdict === '不合格').length;
  const unmeasured = results.filter((r) => r.verdict === '未測定').map((r) => r.id);
  let line = '結果: ' + passed + '/' + results.length + ' 合格';
  if (unmeasured.length) line += '（未測定 ' + unmeasured.length + '：' + formatIds(unmeasured) + '）';
  const exitCode = failed ? 1 : unmeasured.length ? 3 : 0;
  return { line, exitCode, passed, failed, unmeasured };
}

// ---------------------------------------------------------------------------
// 出力
// ---------------------------------------------------------------------------
function width(text) {
  let w = 0;
  for (const ch of String(text)) w += /[　-鿿＀-｠゠-ヿ]/.test(ch) ? 2 : 1;
  return w;
}
function pad(text, to) {
  return text + ' '.repeat(Math.max(0, to - width(text)));
}
function table(rows, headers) {
  const widths = headers.map((h, i) => Math.max(width(h), ...rows.map((r) => width(String(r[i])))));
  const line = (cells) => '| ' + cells.map((c, i) => pad(String(c), widths[i])).join(' | ') + ' |';
  const sep = '|' + widths.map((w) => '-'.repeat(w + 2)).join('|') + '|';
  return [line(headers), sep].concat(rows.map((r) => line(r))).join('\n');
}

// 参考（不変条件ではない。docs/api.md 9.5節の stats の「参考」）。最後の「結果:」の行には入れない。
// 行：[項目の名前, その遊び方の stats → 文]。値が欠けていれば「なし」と出す
const f1 = (x) => x.toFixed(1);
const f2 = (x) => x.toFixed(2);
const p0 = (x) => (x * 100).toFixed(0);
const YEARS_SHOWN = 8; // 年目ごとの行に出す年目の数（道具の数）
const LONG_YEARS = [6, 10]; // 続いた年数の分布で、まとめる所（6〜9年・10年以上。道具の数）
const withMargin = (key, f, unit) => (s) => f(s[key]) + (isNum(s.margin && s.margin[key]) ? ' ±' + (unit === '%' ? f1(s.margin[key] * 100) : f(s.margin[key])) : '');
const plainOf = (key, f) => (s) => f(s[key]);
const byYearOf = (f) => (s) => s.byYear.slice(0, YEARS_SHOWN).map(f).join('/');
function yearsDist(s) {
  const [mid, long] = LONG_YEARS;
  const share = (lo, hi) => Object.entries(s.yearsDist).reduce((a, [y, x]) => (Number(y) >= lo && Number(y) <= hi ? a + x : a), 0);
  return [[0, 2], [3, 3], [4, 4], [5, mid - 1], [mid, long - 1], [long, Infinity]].map(([lo, hi]) => p0(share(lo, hi))).join('/') + '%';
}
const pulled = (key) => (s) => s.pulledRates[key].map((x) => f1(x * 100)).join('/') + '%';
export const REFERENCE = [
  ['5年以上続く人', withMargin('survive5Rate', pct, '%')],
  ['続いた年数（平均）', withMargin('yearsMean', f2)],
  ['続いた年数の分布 2/3/4/5/6〜9/10年〜', yearsDist],
  ['最短の2年で交代', withMargin('firedFastRate', pct, '%')],
  ['目標に届いた年', withMargin('metRate', pct, '%')],
  ['年目ごとの届いた割合（%） 1年目から', byYearOf((y) => p0(y.metRate))],
  ['年目ごとの平均視聴率 1年目から', byYearOf((y) => f1(y.avgRatingMean))],
  ['年目ごとの目標（平均） 1年目から', byYearOf((y) => f1(y.targetMean))],
  ['その年まで来た人の数 1年目から', byYearOf((y) => y.years)],
  ['平均視聴率', withMargin('avgRatingMean', f2)],
  ['組の勝敗が最後の1組で決まる年', withMargin('decidedAtLastRate', pct, '%')],
  ['1年の引き直しの回数', plainOf('redrawsMean', f2)],
  ['1回以上引き直した年', withMargin('redrawYearRate', pct, '%')],
  ['年の終わりの券（平均の枚数）', plainOf('ticketsMean', f1)],
  ['年の終わりの券 0枚の年', plainOf('ticketsOutRate', pct)],
  ['年の終わりの券 余りすぎの年', plainOf('ticketsOverRate', pct)],
  ['スポンサーの約束を守れた割合（約束のある年のうち）', plainOf('promiseKeptRate', pct)],
  ['1年の押す回数 平均（最多）', (s) => f1(s.tapsMean) + '（' + s.tapsMax + '）'],
  ['1年の秒 平均（最長）', (s) => f1(s.yearSecondsMean) + '（' + f1(s.yearSecondsMax) + '）'],
  ['出た割合 企画 N/R/SR/SSR', pulled('plan')],
  ['出た割合 スポンサー', pulled('sponsor')],
  ['出た割合 司会', pulled('host')],
  ['出た割合 歌手', pulled('singer')],
  ['出た割合 演出', pulled('stage')],
  ['出た割合 特別ゲスト', pulled('guest')],
  ['他局トップに勝った年', plainOf('rivalWinRate', pct)],
  ['最終評価 S/A/B/C/D', (s) => ['S', 'A', 'B', 'C', 'D'].map((k) => p0(s.rankDist[k])).join('/') + '%'],
  ['勇退を選べる年があった人', plainOf('retireRunRate', pct)],
  ['打ち切り（人）', plainOf('unfinished', String)],
];

export function renderReference(byPlay) {
  const cell = (s, f) => {
    try {
      const text = f(s);
      return /NaN|undefined/.test(text) ? 'なし' : text;
    } catch {
      return 'なし'; // 値が欠けている（偽のエンジン）
    }
  };
  return [
    '## 参考（不変条件ではない。最後の「結果:」の行に入れない）',
    '',
    table(REFERENCE.map(([label, f]) => [label].concat(PLAYS.map((p) => cell(byPlay[p], f)))), ['項目'].concat(PLAYS.map((p) => PLAY_LABEL[p] + '（' + p + '）'))),
    '',
  ].join('\n');
}

// options: { n, only, elapsed, changes }（changes は setConfig の戻りの並び）
export function render(evaluation, options) {
  const n = options.n;
  const out = [];
  out.push('ドパ歌 バランス検証（遊び方ごと ' + n + '人／' + options.elapsed + '秒）');
  for (const c of options.changes || []) out.push('差し替え: ' + c.path + ' ' + JSON.stringify(c.before) + ' → ' + JSON.stringify(c.after) + '（この回だけ。config.js の値ではない）');
  out.push('');
  if (evaluation.byPlay && n < RECOMMENDED_N) {
    out.push('注意: 人数が ' + n + '人 なので、合否は当てになりません（揺れの幅を見てください。合否は既定の ' + RECOMMENDED_N + '人 以上で決めます）。');
    out.push('');
  }
  const shown = options.only ? evaluation.results.filter((r) => options.only.includes(r.id)) : evaluation.results;
  out.push(table(shown.map((r) => [r.id, r.label, r.target, r.actual, r.margin, r.verdict]), ['番号', '不変条件', '目標', '実測', '揺れ', '判定']));
  out.push('');
  if (evaluation.byPlay) out.push(renderReference(evaluation.byPlay));
  if (evaluation.reason) out.push('未測定の理由: ' + evaluation.reason);
  if (evaluation.error) out.push('不合格の理由: ' + evaluation.error);
  else {
    // 測った結果の不合格（目標の外、または値が欠けて測れない）。docs/api.md 9.5節：不合格があれば最後の行の前に理由の行
    const failed = evaluation.results.filter((r) => r.verdict === '不合格');
    if (failed.length) out.push('不合格の理由: ' + failed.map((r) => r.id + ' は目標（' + r.target + '）に入らない（' + r.actual + '）').join('、'));
  }
  const s = summarize(evaluation.results);
  out.push(s.line);
  return { text: out.join('\n') + '\n', exitCode: s.exitCode };
}

// ---------------------------------------------------------------------------
// 直接動かしたとき
// ---------------------------------------------------------------------------
export function loadEngine() {
  const sandbox = { console };
  sandbox.globalThis = sandbox;
  const context = vm.createContext(sandbox);
  const order = JSON.parse(readFileSync(join(ENGINE_DIR, 'order.json'), 'utf8'));
  for (const name of order) {
    const file = join(ENGINE_DIR, name);
    vm.runInContext(readFileSync(file, 'utf8'), context, { filename: relative(ROOT, file) });
  }
  if (!sandbox.Dopa) throw new Error('エンジンを読み込んでも globalThis.Dopa がありません');
  return sandbox.Dopa;
}

function parseArgs(argv) {
  const out = { n: null, only: null, sets: [], quick: false, help: false, workers: Math.max(1, Math.min(MAX_WORKERS, availableParallelism())) };
  const upper = (s) => String(s).split(',').map((x) => x.trim().toUpperCase());
  for (let i = 0; i < argv.length; i += 1) {
    const m = argv[i].match(/^(--(?:n|only|set|workers))(?:=(.*))?$/);
    const value = () => (m[2] === undefined ? argv[(i += 1)] : m[2]);
    if (argv[i] === '--quick') out.quick = true;
    else if (argv[i] === '--help' || argv[i] === '-h') out.help = true;
    else if (m && m[1] === '--n') out.n = Number(value());
    else if (m && m[1] === '--only') out.only = upper(value());
    else if (m && m[1] === '--set') out.sets.push(String(value()));
    else if (m && m[1] === '--workers') out.workers = Number(value());
    else {
      process.stderr.write('知らない引数: ' + argv[i] + '\n');
      process.exit(2);
    }
  }
  if (out.quick) out.n = QUICK_N;
  else if (out.n === null) out.n = RECOMMENDED_N;
  if (!Number.isFinite(out.n) || out.n < 10) {
    process.stderr.write('--n は10以上の数にしてください\n');
    process.exit(2);
  }
  if (!Number.isInteger(out.workers) || out.workers < 1) {
    process.stderr.write('--workers は1以上の整数にしてください\n');
    process.exit(2);
  }
  return out;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    process.stdout.write('使い方: node tools/sim.mjs [--n N] [--quick] [--only I1,I2] [--set 場所=値]… [--workers N]\n');
    process.exit(0);
  }
  let Dopa;
  let changes;
  try {
    Dopa = loadEngine();
    changes = opts.sets.map((text) => setConfig(Dopa, text));
  } catch (e) {
    process.stderr.write('エンジンを用意できません: ' + (e && e.message ? e.message : e) + '\n');
    process.exit(2);
  }
  const started = Date.now();
  const evaluation = await evaluateParallel(Dopa, { n: opts.n, workers: opts.workers, sets: opts.sets });
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  const { text, exitCode } = render(evaluation, { n: opts.n, only: opts.only, elapsed, changes });
  process.stdout.write(text);
  process.exit(exitCode);
}

// 並べて回すスレッド（measureStatsParallel が作る）：受け取ったシードの範囲を回し、行を返す
function chunkMain() {
  const { policy, mode, seedFrom, n, sets } = workerData.simChunk;
  const Dopa = loadEngine();
  for (const text of sets) setConfig(Dopa, text);
  parentPort.postMessage(Dopa.sim.many({ n, mode, policy, seedFrom }));
}

if (!isMainThread && workerData && workerData.simChunk) chunkMain();
else if (isMainThread && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
