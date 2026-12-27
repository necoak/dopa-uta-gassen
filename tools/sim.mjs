#!/usr/bin/env node
// ドパ歌 バランス検証。
//
//   node tools/sim.mjs                 既定の人数で回し、不変条件（企画書「バランス設計」）の合否を出す
//   node tools/sim.mjs --n 4000        policy ごとの人数
//   node tools/sim.mjs --quick         少ない人数で素早く見る（形の確認用）
//   node tools/sim.mjs --only I1,I3    見たい不変条件だけ出す（測るのは全部。最後の行も全部で数える）
//   node tools/sim.mjs --plans         毎年ちがう企画会議の物差し G1〜G6 と、企画・空気・司会・裏番組ごとの表だけを出す（下の「企画会議の物差し」。T-722。不変条件は測らない）
//   node tools/sim.mjs --forecast      目標に届く見込み（Dopa.engine.board）の正しさ：出した見込みと、実際に届いた割合の表だけを出す（下の「見込みの正しさ」。T-729。不変条件は測らない）
//   node tools/sim.mjs --stars         札の★の物差し S1〜S4 の表だけを出す（下の「★の物差し」。T-735。不変条件は測らない）
//   node tools/sim.mjs --workers 4     並べて回すスレッドの数（既定は CPU の数、4 まで。1 なら並べない。結果はスレッドの数によらず同じ）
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
// どの policy の行で測るかは docs/api.md 9.5節の表のとおり。
// 表の下に「参考」（前借りの年の割合・他局の年ごとのばらつきなど。不変条件ではない）を出す。最後の「結果:」の行の数には入れない（docs/api.md 9.5節）。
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
// 2種類のプロデューサーの AI（企画書「バランス設計」、docs/api.md 9.5節）
export const POLICIES = ['balanced', 'popular'];
const POLICY_LABEL = { balanced: '世代のバランスを取る', popular: '人気の上から取る' };

export const UNMEASURED_REASON = 'エンジンに Dopa.sim.playRun がない（docs/api.md 9.5節。M1 で作る）';

// ---------------------------------------------------------------------------
// 不変条件の目標の数（企画書12節「バランス設計」の表の「目標」の列と同じ数。宿題 H-003 の (3)）。
//   min：その値以上（含む）、max：その値以下（含む）、above：その値より大きい（同じは不合格）
//   率は 0〜1（企画書の % ÷ 100）、I5 は秒（企画書の分 × 60）、I3 は平均視聴率の差（ポイント。balanced − popular）
// tests/engine/sim-goals.test.mjs が、企画書の表から読んだ数とこの数が同じこと、判定（ok）の境目がこの数であることを見る。
// 企画書の目標を変えたら、ここも同じ数に直す（直さなければ、そのテストが落ちる）
// ---------------------------------------------------------------------------
export const GOALS = {
  I1: { min: 0.2, max: 0.4 }, // 20〜40%
  I2: { min: 0.3 }, // 30%以上
  I3: { min: 1.0 }, // 前者が1.0ポイント以上高い（D-024）
  I4: { min: 0.3, max: 0.5 }, // 30〜50%
  I5: { max: 300 }, // 5分以内
  I6: { min: 0.1, max: 0.3 }, // 10〜30%（D-025）
  I7: { min: 0.2, max: 0.4 }, // 20〜40%（D-025）
};

// 値が目標の中か（GOALS の形）
export function within(goal, v) {
  if (!isNum(v)) return false;
  if (goal.min !== undefined && v < goal.min) return false;
  if (goal.max !== undefined && v > goal.max) return false;
  if (goal.above !== undefined && !(v > goal.above)) return false;
  return true;
}

// ---------------------------------------------------------------------------
// 不変条件（企画書「バランス設計」の表と同じ番号・同じ目標）
//   measure(byPolicy) は { value, actual } か { missing: '欠けている値の説明' } を返す
//   ok(value) が目標の中かどうか（GOALS の数で決める）
// ---------------------------------------------------------------------------
const pct = (v) => (v * 100).toFixed(1) + '%';
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function field(byPolicy, policy, key) {
  const s = byPolicy[policy];
  const v = s ? s[key] : undefined;
  return isNum(v) ? { ok: true, value: v } : { ok: false, missing: policy + ' の stats.' + key + ' がない' };
}

export const INVARIANTS = [
  {
    id: 'I1',
    label: '出場者の誰かが降板する年の割合',
    target: '20〜40%',
    measure(byPolicy) {
      const f = field(byPolicy, 'balanced', 'dropoutYearRate');
      return f.ok ? { value: f.value, actual: pct(f.value) } : { missing: f.missing };
    },
    ok: (v) => within(GOALS.I1, v),
  },
  {
    id: 'I2',
    label: 'うまく組んだとき、組の勝敗が最後の1組で決まる年の割合',
    target: '30%以上',
    measure(byPolicy) {
      const f = field(byPolicy, 'balanced', 'decidedAtLastRate');
      return f.ok ? { value: f.value, actual: pct(f.value) } : { missing: f.missing };
    },
    ok: (v) => within(GOALS.I2, v),
  },
  {
    id: 'I3',
    // 差の大きさは D-024 で決めた（balanced − popular が 1.0 ポイント以上）
    label: '世代のバランスを取る AI の平均視聴率が、人気の上から取る AI より高い',
    target: '前者が1.0ポイント以上高い',
    measure(byPolicy) {
      const a = field(byPolicy, 'balanced', 'avgRatingMean');
      const b = field(byPolicy, 'popular', 'avgRatingMean');
      if (!a.ok || !b.ok) return { missing: [a.missing, b.missing].filter(Boolean).join('、') };
      const gap = a.value - b.value;
      return { value: gap, actual: 'バランス ' + a.value.toFixed(2) + ' / 人気順 ' + b.value.toFixed(2) + ' / 差 ' + gap.toFixed(2) };
    },
    ok: (v) => within(GOALS.I3, v),
  },
  {
    id: 'I4',
    label: '通常モードで、5年以上続投できるプレイの割合',
    target: '30〜50%',
    measure(byPolicy) {
      const f = field(byPolicy, 'balanced', 'survive5Rate');
      return f.ok ? { value: f.value, actual: pct(f.value) } : { missing: f.missing };
    },
    ok: (v) => within(GOALS.I4, v),
  },
  {
    id: 'I5',
    // 上限の条件なので、2つの policy の悪いほう（大きいほう）で測る（docs/api.md 9.5節）
    label: '1年が5分以内で終わる（押し続けの演出の秒数の合計）',
    target: '5分以内（300秒）',
    measure(byPolicy) {
      const a = field(byPolicy, 'balanced', 'yearSecondsMax');
      const b = field(byPolicy, 'popular', 'yearSecondsMax');
      if (!a.ok || !b.ok) return { missing: [a.missing, b.missing].filter(Boolean).join('、') };
      const worst = Math.max(a.value, b.value);
      return { value: worst, actual: '最長 ' + worst.toFixed(1) + '秒' };
    },
    ok: (v) => within(GOALS.I5, v),
  },
  {
    id: 'I6',
    // 予算がほどほどに厳しい（D-025）。balanced の行（docs/api.md 9.5節）
    label: '世代のバランスを取る AI で、ケチ進行が起きる年の割合',
    target: '10〜30%',
    measure(byPolicy) {
      const f = field(byPolicy, 'balanced', 'cutYearRate');
      return f.ok ? { value: f.value, actual: pct(f.value) } : { missing: f.missing };
    },
    ok: (v) => within(GOALS.I6, v),
  },
  {
    id: 'I7',
    // 予算がほどほどに余る（D-025）。演出の発注を開いたときの残りで演出を全部買える年。balanced の行（docs/api.md 9.5節）
    label: '世代のバランスを取る AI で、演出を全部買える残りがある年の割合',
    target: '20〜40%',
    measure(byPolicy) {
      const f = field(byPolicy, 'balanced', 'richYearRate');
      return f.ok ? { value: f.value, actual: pct(f.value) } : { missing: f.missing };
    },
    ok: (v) => within(GOALS.I7, v),
  },
];

// ---------------------------------------------------------------------------
// 測る（エンジンを受け取る。テストでは偽のエンジンを渡す）
// 返すもの: { results: [{ id, label, target, verdict: '合格'|'不合格'|'未測定', actual }], byPolicy, reason, error }
// ---------------------------------------------------------------------------
export function hasRunEntry(Dopa) {
  return !!(Dopa && Dopa.sim && typeof Dopa.sim.playRun === 'function');
}

export function measureStats(Dopa, n) {
  const byPolicy = {};
  for (const policy of POLICIES) {
    const rows = Dopa.sim.many({ n, mode: MODE, policy, seedFrom: 1 });
    byPolicy[policy] = withYears(Dopa.sim.stats(rows), rows);
  }
  return byPolicy;
}

// 年目ごとの数（参考。T-602。15.1）：年目（yearRow.year）ごとに、年の数・平均視聴率・年の始めの顔ぶれの人数（平均・最小・最大）・
// ジャンルごとの人数の平均（config.genres の並び）。stats に byYear として足す（エンジンの stats の形は変えない）。
// 行に rosterSize がない（偽のエンジン）ときは足さない
export const BY_YEAR_MAX = 10; // 出す年目の上限（それより後は数が少ない。道具の数）
export function yearsOf(rows) {
  const out = [];
  for (const r of rows) {
    for (const y of r.yearRows || []) {
      if (!isNum(y.year) || !isNum(y.rosterSize) || y.year > BY_YEAR_MAX) continue;
      const k = y.year - 1;
      const b = (out[k] = out[k] || { year: y.year, years: 0, rating: 0, size: 0, min: Infinity, max: -Infinity, genres: [], stars: 0, starYears: 0 });
      b.years += 1;
      // T-617（15.2a）：年の始めに残っている名物歌手の人数（行に rosterStars がないエンジンでは数えない）
      if (isNum(y.rosterStars)) {
        b.stars += y.rosterStars;
        b.starYears += 1;
      }
      b.rating += y.avgRating;
      b.size += y.rosterSize;
      if (y.rosterSize < b.min) b.min = y.rosterSize;
      if (y.rosterSize > b.max) b.max = y.rosterSize;
      (y.rosterGenres || []).forEach((x, i) => (b.genres[i] = (b.genres[i] || 0) + x));
    }
  }
  return out.filter(Boolean).map((b) => ({ year: b.year, years: b.years, ratingMean: b.rating / b.years, sizeMean: b.size / b.years, sizeMin: b.min, sizeMax: b.max, genreMean: b.genres.map((x) => x / b.years), starsMean: b.starYears ? b.stars / b.starYears : null }));
}
function withYears(stats, rows) {
  const years = yearsOf(rows);
  return years.length ? Object.assign({}, stats, { byYear: years }) : stats;
}

export function judge(byPolicy) {
  return INVARIANTS.map((inv) => {
    const m = inv.measure(byPolicy || {});
    if (m.missing) return { id: inv.id, label: inv.label, target: inv.target, verdict: '不合格', actual: '測れない：' + m.missing };
    return { id: inv.id, label: inv.label, target: inv.target, verdict: inv.ok(m.value) ? '合格' : '不合格', actual: m.actual };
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

export async function measureStatsParallel(Dopa, n, workers) {
  const tasks = [];
  for (const policy of POLICIES) for (const c of splitSeeds(n, workers)) tasks.push({ policy, mode: MODE, seedFrom: c.seedFrom, n: c.n });
  const results = await runTasks(tasks, workers);
  const byPolicy = {};
  for (const policy of POLICIES) {
    const rows = [];
    tasks.forEach((t, i) => {
      if (t.policy === policy) for (const r of results[i]) rows.push(r);
    });
    byPolicy[policy] = withYears(Dopa.sim.stats(rows), rows);
  }
  return byPolicy;
}

// 遊び方ごとの stats（参考。T-716。renderStyles）：{ <遊び方>: stats }。styles を省けば Dopa.sim.styles の全部
export async function measureStyles(Dopa, n, workers, only) {
  const styles = only || Dopa.sim.styles || [];
  const tasks = [];
  for (const style of styles) for (const c of splitSeeds(n, workers)) tasks.push({ policy: 'balanced', style, mode: MODE, seedFrom: c.seedFrom, n: c.n });
  const results = await runTasks(tasks, workers);
  const out = {};
  for (const style of styles) out[style] = Dopa.sim.stats(results.filter((r, i) => tasks[i].style === style).flat());
  return out;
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

function unmeasured() {
  return {
    results: INVARIANTS.map((inv) => ({ id: inv.id, label: inv.label, target: inv.target, verdict: '未測定', actual: UNMEASURED_REASON })),
    byPolicy: null,
    reason: UNMEASURED_REASON,
    error: null,
  };
}

// 入口があるのに測れない（例外が出る）ときは、全部を不合格にする（未測定にしない）
function failedAll(e) {
  const why = '測る途中で例外：' + (e && e.message ? e.message : String(e));
  return {
    results: INVARIANTS.map((inv) => ({ id: inv.id, label: inv.label, target: inv.target, verdict: '不合格', actual: why })),
    byPolicy: null,
    reason: null,
    error: why,
  };
}

export function evaluate(Dopa, options) {
  const n = (options && options.n) || RECOMMENDED_N;
  if (!hasRunEntry(Dopa)) return unmeasured();
  let byPolicy;
  try {
    byPolicy = measureStats(Dopa, n);
  } catch (e) {
    return failedAll(e);
  }
  return { results: judge(byPolicy), byPolicy, reason: null, error: null };
}

// 本物のエンジンをスレッドに分けて測る（直接動かしたときに使う）。workers が 1 以下なら evaluate と同じ（このスレッドで回す）
export async function evaluateParallel(Dopa, options) {
  const n = (options && options.n) || RECOMMENDED_N;
  const workers = (options && options.workers) || 1;
  if (workers <= 1) return evaluate(Dopa, { n });
  if (!hasRunEntry(Dopa)) return unmeasured();
  let byPolicy;
  try {
    byPolicy = await measureStatsParallel(Dopa, n, workers);
  } catch (e) {
    return failedAll(e);
  }
  return { results: judge(byPolicy), byPolicy, reason: null, error: null };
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
// ケチ進行の年（cutYearRate）と潤沢な年（richYearRate）は T-117 から不変条件 I6・I7 なので、ここから外した（policy ごとの表に出す）
export const REFERENCE = [
  ['borrowYearRate', '前借りした年（目安 5% 以下）', pct],
  ['metRate', '目標に届いた年', pct],
  ['rivalWinRate', '他局トップに勝った年', pct],
  ['rivalTopMean', '他局トップの平均（年ごとの平均）', (x) => x.toFixed(2)],
  ['rivalTopSd', '他局トップの平均の年ごとのばらつき（標準偏差）', (x) => x.toFixed(2)],
  ['rivalTopMin', '他局トップの平均の最小', (x) => x.toFixed(1)],
  ['rivalTopMax', '他局トップの平均の最大', (x) => x.toFixed(1)],
  ['rankDist', '最終評価 S/A/B/C/D', (d) => ['S', 'A', 'B', 'C', 'D'].map((k) => (isNum(d && d[k]) ? (d[k] * 100).toFixed(0) : '?')).join('/') + '%'],
  ['boomYearRate', 'スポンサーの好調が起きた年', pct],
  ['scandalYearRate', 'スポンサーの不祥事が起きた年（目安 2〜3割）', pct],
  ['guestYearRate', '急な話が来た年', pct],
  ['guestInviteRate', '急な話を呼んだ年', pct],
  ['heavyPerYear', '降板の回数（1年あたり）', (x) => x.toFixed(2)],
  ['declineRate', '打診が断られた割合', pct],
  ['leftAtStageMean', '演出の前の残り（平均・億円）', (x) => x.toFixed(2)],
  ['yearsMean', '在任年数（平均）', (x) => x.toFixed(2)],
  ['firstYearRatingMean', '1年目の平均視聴率', (x) => x.toFixed(2)],
  ['yearSecondsMean', '1年の秒数（平均）', (x) => x.toFixed(1)],
  // T-151（D-042）：勇退の条件を緩めたことの確かめ。2つの AI は勇退しないので、retireRunRate は「最初に選べた年に勇退する人なら、
  // 勇退で終わる割合」と読む。目安 20〜40% は PO の判断（D-044 の (2)。企画書12節の表の下の文）。目安で見るのは balanced の列
  ['retireYearRate', '勇退を選べる年', pct],
  ['retireRunRate', '勇退を選べる年があったプレイ（最初に選べた年に勇退すれば勇退で終わる）（目安 20〜40%）', pct],
  // T-602（D-066。15.1）：顔ぶれを減らしたことの確かめ。年の始めの人数（平均・最小〜最大）、ジャンルごとの人数の平均
  // （演/歌/90/00/10/20/今＝config.genres の並び）、代役の候補が0人・3人に満たない降板の割合、ケチ進行で「安い歌手に替える」が出せた割合
  ['rosterSizeMean', '年の始めの顔ぶれの人数（平均）', (x) => x.toFixed(2)],
  ['rosterSizeMin', '年の始めの顔ぶれの人数（最小）', (x) => String(x)],
  ['rosterSizeMax', '年の始めの顔ぶれの人数（最大）', (x) => String(x)],
  ['rosterGenreMean', '年の始めのジャンルの内訳 演/歌/90/00/10/20/今（平均）', (d) => d.map((x) => x.toFixed(1)).join('/')],
  ['subZeroRate', '代役の候補が0人の降板', pct],
  ['subShortRate', '代役の候補が3人に満たない降板', pct],
  ['cutSingerRate', 'ケチ進行で「安い歌手に替える」が出せた割合', pct],
  // T-703（企画書16.2。docs/api.md 12.7）：声がけした枠の数（1年あたり。最大6）、1年目の声がけがおすすめと全部同じだったプレイ（D-075：balanced は半分以下）
  ['bookedMean', '声がけした枠の数（平均）', (x) => x.toFixed(2)],
  ['bookedSameFirstRate', '1年目の声がけがおすすめと同じだったプレイ', pct],
  // T-716（企画書16.8。docs/api.md 12.9）：出演交渉のスロット。1年に当たった組の数・当たった割合・上乗せの合計（%ポイント）と、そのうち本番で歌った分
  ['hitsMean', '出演交渉で当たった組の数（1年あたり）', (x) => x.toFixed(2)],
  ['hitRate', '出演交渉で回した組のうち、当たった割合', pct],
  ['hitBoostMean', '当たりの上乗せの合計（1年あたり・ポイント）', (x) => x.toFixed(2)],
  ['hitsPlayedMean', '当たった組のうち、本番で歌った組の数（1年あたり）', (x) => x.toFixed(2)],
  ['hitBoostPlayedMean', '本番で歌った組の、当たりの上乗せの合計（1年あたり・ポイント）', (x) => x.toFixed(2)],
  // T-704（docs/api.md 12.3・12.7。企画書16.3・16.4）。2つの AI は自分から約束を破らないので、外した年は 0 のはず。
  // 動かした年は、T-705 から、引退を宣言した歌手を打診で呼んで大トリを譲った年（企画書16.5 のしわ寄せ）だけ
  ['movedYearRate', '声がけした歌手の枠を動かした年', pct],
  ['releasedYearRate', '声がけを外した年', pct],
  ['surgeMean', '急上昇の回数（1年あたり）', (x) => x.toFixed(2)],
  ['surgeBookedRate', '急上昇した歌手が声がけ済みだった割合', pct],
  ['surgeInviteYearRate', '打診の前に、声がけしていない歌手が急上昇した年', pct],
  // T-705（docs/api.md 12.4・12.7。企画書16.5・16.7）：引退宣言とラストステージ
  ['retireAnnounceYearRate', '引退宣言のある年（目安 30〜40%）', pct],
  ['lastStageYearRate', 'ラストステージになった年', pct],
  ['lastStageBookedYearRate', 'ラストステージになった年（声がけした歌手）', pct],
  ['lastStageInvitedYearRate', 'ラストステージになった年（打診で呼んだ歌手）', pct],
  ['retireAwayRate', '声がけした歌手が引退を宣言して、来なかった割合', pct],
  ['retireInviteRate', '声がけしていない歌手が引退を宣言して、ラストステージになった割合', pct],
  // T-706（docs/api.md 12.4 (x1)・12.7。企画書16.5・16.7）：活動自粛（企画書の「謹慎」）。打診のあとの年は、不変条件 I1 の降板の年にも入る
  ['suspendYearRate', '活動自粛のあった年', pct],
  ['suspendBeforeYearRate', '活動自粛のあった年（打診の前。声がけから外れる）', pct],
  ['suspendAfterYearRate', '活動自粛のあった年（打診のあと。降板の年にも入る）', pct],
  // T-707（docs/api.md 12.5・12.7。企画書15.6「参考の値として、縛りを破った年の割合も測る」）
  ['brokenYearRate', 'スポンサーの縛りを破った年（目安 5% 以下）', pct],
];

// 年目ごと（参考。T-602）：年の数、年の始めの人数、ジャンルの内訳、平均視聴率（balanced・popular）と差（その年目の I3 の読み）、
// 年の始めに残っている名物歌手の人数の平均（T-617。15.2a）
export function renderByYear(byPolicy) {
  const a = byPolicy.balanced && byPolicy.balanced.byYear;
  const b = byPolicy.popular && byPolicy.popular.byYear;
  if (!a || !b) return '';
  const out = ['## 年目ごと（参考。年の始めの顔ぶれと、年目ごとの平均視聴率の差）', ''];
  const rows = [];
  for (const x of a) {
    const y = b.find((z) => z.year === x.year);
    const g = (s) => s.genreMean.map((v) => v.toFixed(1)).join('/');
    rows.push([
      String(x.year),
      x.years + ' / ' + (y ? y.years : 0),
      x.sizeMean.toFixed(2) + '（' + x.sizeMin + '〜' + x.sizeMax + '）',
      g(x),
      y ? y.sizeMean.toFixed(2) + '（' + y.sizeMin + '〜' + y.sizeMax + '）' : 'なし',
      y ? g(y) : 'なし',
      x.ratingMean.toFixed(2) + ' / ' + (y ? y.ratingMean.toFixed(2) : 'なし'),
      y ? (x.ratingMean - y.ratingMean).toFixed(2) : 'なし',
      (isNum(x.starsMean) ? x.starsMean.toFixed(2) : 'なし') + ' / ' + (y && isNum(y.starsMean) ? y.starsMean.toFixed(2) : 'なし'),
    ]);
  }
  out.push(table(rows, ['年目', '年の数 b/p', '人数 balanced', '内訳 balanced 演/歌/90/00/10/20/今', '人数 popular', '内訳 popular', '平均視聴率 b/p', '差', '名物歌手 b/p']));
  out.push('');
  return out.join('\n');
}

// 遊び方ごと（参考。T-716。企画書16.8「プロデューサーは勝負の仕方を選ぶ」。docs/api.md 12.9）：どの画面もおすすめのまま進める
// 「主ボタンだけの人」（T-708。sim.js の MAIN_BUTTON）と、balanced のほかの決め方のまま、出演交渉だけを「おすすめのまま」で通したときの数。人数は不変条件の STYLE_SHARE 分の1（目安を見るだけなので少なくてよい。道具の数）
export const STYLE_SHARE = 4;
const STYLE_LABEL = { mainButton: '主ボタンだけの人', recommended: 'おすすめのまま' };
// 企画の選び方だけを替えた遊び方（T-722。sim.js の planStyles）の見出し。names は { <企画の id>: 名前 }（themeNames）
function styleLabel(k, names) {
  if (k === 'planAir') return 'いつも空気に合う企画';
  if (k === 'planRandom') return '企画はくじで決める';
  const id = k.startsWith('theme:') ? k.slice(6) : null;
  return id ? '出れば必ず「' + ((names || {})[id] || id) + '」' : STYLE_LABEL[k] || k;
}
export function themeNames(Dopa) {
  return Object.fromEntries(Dopa.config.plan.themes.map((t) => [t.id, t.name]));
}
export function renderStyles(byStyle, n, labels) {
  const names = Object.keys(byStyle || {});
  if (!names.length) return '';
  const f2 = (x) => x.toFixed(2);
  const cols = [['avgRatingMean', '平均視聴率', f2], ['survive5Rate', '5年続投', pct], ['metRate', '目標に届いた年', pct], ['rivalWinRate', '他局トップに勝った年', pct], ['hitsMean', '当たった組（1年）', f2], ['hitBoostMean', '上乗せの合計（1年）', f2], ['cutYearRate', 'ケチ進行の年', pct], ['brokenYearRate', '縛りを破った年', pct], ['yearSecondsMax', '1年の最長秒', (x) => x.toFixed(1)]];
  const rows = names.map((k) => [styleLabel(k, labels) + '（' + k + '）'].concat(cols.map(([key, , f]) => (isNum(byStyle[k][key]) ? f(byStyle[k][key]) : 'なし'))));
  return ['## 遊び方ごと（参考。それぞれ ' + n + '人）', '', '主ボタンだけの人は、どの画面もおすすめのまま・打診はおまかせ・曲順もそのまま（5年続投の目安 20〜35%）。ほかは出演交渉だけ、または企画だけの遊び方で、ほかの場面は balanced の決め方のまま（balanced の出演交渉は、★を見ずに見込みのいちばん高い組。企画の遊び方は、その企画が出ない年は空気に合うものを選ぶ）。', '', table(rows, ['遊び方'].concat(cols.map((c) => c[1]))), ''].join('\n');
}

export function renderReference(byPolicy) {
  const out = [];
  out.push('## 参考（不変条件ではない。最後の「結果:」の行に入れない）');
  out.push('');
  const cell = (s, key, f) => {
    const x = s ? s[key] : undefined;
    if (key === 'rankDist' || key === 'rosterGenreMean') return x && typeof x === 'object' ? f(x) : 'なし';
    return isNum(x) ? f(x) : 'なし';
  };
  out.push(
    table(
      REFERENCE.map(([key, label, f]) => [label + '（' + key + '）'].concat(POLICIES.map((p) => cell(byPolicy[p], key, f)))),
      ['項目'].concat(POLICIES),
    ),
  );
  out.push('');
  return out.join('\n');
}

export function render(evaluation, options) {
  const n = options.n;
  const out = [];
  out.push('ドパ歌 バランス検証（policy ごと ' + n + '人／' + options.elapsed + '秒）');
  out.push('');
  if (evaluation.byPolicy && n < RECOMMENDED_N) {
    out.push('注意: 人数が ' + n + '人 なので、率は当てになりません（既定の ' + RECOMMENDED_N + '人 以上で測ってください）。');
    out.push('');
  }
  const shown = options.only ? evaluation.results.filter((r) => options.only.includes(r.id)) : evaluation.results;
  out.push(table(shown.map((r) => [r.id, r.label, r.target, r.actual, r.verdict]), ['番号', '不変条件', '目標', '実測', '判定']));
  out.push('');
  if (evaluation.byPolicy) {
    const v = (x, f) => (isNum(x) ? f(x) : 'なし');
    out.push('## policy ごと');
    out.push('');
    out.push(
      table(
        POLICIES.map((p) => {
          const s = evaluation.byPolicy[p] || {};
          return [POLICY_LABEL[p] + '（' + p + '）', v(s.n, String), v(s.dropoutYearRate, pct), v(s.decidedAtLastRate, pct), v(s.avgRatingMean, (x) => x.toFixed(2)), v(s.survive5Rate, pct), v(s.yearSecondsMax, (x) => x.toFixed(1)), v(s.cutYearRate, pct), v(s.richYearRate, pct), v(s.unfinished, String)];
        }),
        ['policy', 'n', '降板の年', '最後で決着', '平均視聴率', '5年続投', '1年の最長秒', 'ケチ進行の年', '潤沢な年', '打ち切り'],
      ),
    );
    out.push('');
  }
  if (evaluation.byPolicy) out.push(renderReference(evaluation.byPolicy));
  if (evaluation.byPolicy) {
    const by = renderByYear(evaluation.byPolicy);
    if (by) out.push(by);
  }
  if (evaluation.byStyle) out.push(renderStyles(evaluation.byStyle, options.styleN, options.themeNames));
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
// 企画会議の物差し（--plans。T-722。docs/backlog.md「T-723 の完了条件」の G1〜G6。不変条件ではない。最後の「結果:」の行は出さない）
//
// 測り方：balanced で進めた 1〜PLAN_YEARS 年目の企画会議の state を PLAN_STATES 個（年目ごとに同じ数）。その年の balanced の選び（企画・司会）をもとに、
//   企画だけを今年の3つのそれぞれ、司会だけを今年の3人（払えた人）のそれぞれに替え、続きを balanced で PLAN_TRIALS 通り（司会は、差が大きいので半分。state.rng を替える）
//   本番まで進めて平均視聴率を測る。裏番組・司会の当たり外れ・活動自粛・引退宣言は、シードと年で決まるので、どの続きでも同じ（その state の年の性質）
//   企画・司会ごとの差は、同じ state どうしで比べる（state ごとの高い低いを引いた差。effectsOf）。そのまま平均すると、出た年の顔ぶれと年目の差が混ざる
//   G2 は、前半で「いちばんよい企画」と「企画の平均の順番」を決めて後半で測り、前と後ろを入れかえてもう一度測って平均する（同じ数で決めて測ると、まぐれが得に見える）
// ---------------------------------------------------------------------------
export const PLAN_STATES = 300;
export const PLAN_TRIALS = 40;
export const PLAN_YEARS = 5;
export const PLAN_GOALS = {
  G1: { max: 1.0 }, // 企画ごとの平均（空気・去年と同じの分を引いたもの）の、いちばん上と下の差
  G2: { min: 0.2 }, // 年ごとのいちばんよい企画 − いつも同じ順番
  G3: { min: 0.15, max: 0.55 }, // その年の3つの中でいちばんだった割合（企画ごと）
  G4: { min: 0.3, max: 1.0 }, // 空気に合う企画 − 合わない企画
  G5: { max: 0.05 }, // 決め打ちの人の5年続投 − planAir の5年続投
  G6: { max: 1.0 }, // 司会ごとの平均の、いちばんの人との差（局アナは除く）
};

const mean = (list) => (list.length ? list.reduce((a, x) => a + x, 0) / list.length : 0);

// seed の balanced のプレイを、year 年目の企画会議が開いたところまで進めた state（そこまで続かなければ null）
export function planState(Dopa, seed, year) {
  const E = Dopa.engine;
  let s = E.create({ seed, mode: MODE });
  while (s.phase !== 'ending') {
    if (s.phase === 'plan' && s.year === year) return s;
    s = E.apply(s, Dopa.sim.decide(s, 'balanced')).state;
  }
  return null;
}

// 測る state の { seed, year }：年目 y は seed y, y + PLAN_YEARS, … のうち、y 年目まで続いたもの
export function planSeeds(Dopa, states) {
  const out = [];
  for (let year = 1; year <= PLAN_YEARS; year += 1) {
    const want = Math.floor(states / PLAN_YEARS) + (year <= states % PLAN_YEARS ? 1 : 0);
    for (let seed = year, got = 0; got < want; seed += PLAN_YEARS) {
      if (!planState(Dopa, seed, year)) continue;
      out.push({ seed, year });
      got += 1;
    }
  }
  return out;
}

// 1つの state の表：{ seed, year, air, rival, theme・host（balanced の選び）, themes: [{ id, flat（空気と去年と同じの上乗せ）, air, ratings }], hosts: [{ id, roll, ratings }] }
export function planTrials(Dopa, { seed, year }, trials) {
  const E = Dopa.engine;
  const start = planState(Dopa, seed, year);
  const next = (s) => E.apply(s, Dopa.sim.decide(s, 'balanced')).state;
  let own = start;
  while (own.phase === 'plan') own = next(own);
  const { theme, host } = own.choices;
  const play = (pick, times) => {
    let last = null;
    const ratings = [];
    for (let k = 0; k < times; k += 1) {
      let s = Object.assign({}, start, { rng: Dopa.rng.toSeed(['plans', seed, year, k].join(':')) });
      for (const a of [{ type: 'pickTheme', theme: pick.theme || theme }, { type: 'pickHost', host: pick.host || host }, { type: 'proceed' }]) s = E.apply(s, a).state;
      while (s.phase !== 'result') s = next(s);
      ratings.push(s.judged.avgRating);
      last = s;
    }
    return { ratings, last };
  };
  const themes = Array.from(start.air.themes, (id) => {
    const b = Dopa.plan.bonusFor(start, id);
    return { id, air: b.air, flat: b.air + b.repeat, ratings: play({ theme: id }, trials).ratings };
  });
  const hosts = E.view(start)
    .plan.hosts.filter((h) => h.canPick)
    .map((h) => {
      const r = play({ host: h.id }, trials / 2);
      const roll = Dopa.plan.flatParts(Object.assign({}, r.last, { choices: Object.assign({}, r.last.choices, { host: h.id }) })).find((x) => x.kind === 'roll');
      return { id: h.id, roll: roll ? roll.value : null, ratings: r.ratings };
    });
  return { seed, year, air: start.air.key, rival: Dopa.plan.rivalOf(start).key, theme, host, themes, hosts };
}

// rows：[{ at（どの state か）, id, y }] → { <id>: { effect（同じ state どうしで比べた差。id で重みなしに平均すると 0）, se, n } }（state と id の足し算の形に最小二乗で当てはめる）
export function effectsOf(rows) {
  const by = (key) => {
    const m = new Map();
    for (const r of rows) m.set(r[key], (m.get(r[key]) || []).concat([r]));
    return m;
  };
  const ats = by('at');
  const ids = by('id');
  const t = Object.fromEntries([...ids.keys()].map((k) => [k, 0]));
  const s = {};
  for (let i = 0; i < 300; i += 1) {
    for (const [k, list] of ats) s[k] = mean(list.map((r) => r.y - t[r.id]));
    for (const [k, list] of ids) t[k] = mean(list.map((r) => r.y - s[r.at]));
  }
  const mid = mean(Object.values(t));
  const out = {};
  for (const [k, list] of ids) {
    const sd = Math.sqrt(mean(list.map((r) => (r.y - s[r.at] - t[k]) ** 2)));
    out[k] = { effect: t[k] - mid, se: sd / Math.sqrt(list.length), n: list.length };
  }
  return out;
}

const topOf = (list, value) => list.reduce((a, b) => (value(b) > value(a) ? b : a));
const spread = (list) => Math.max(...list) - Math.min(...list);

// planTrials の表の並び → 企画・司会ごとの数と G1〜G4・G6（G5 は byStyle から）
export function planReport(trials, anchor) {
  const half = (list, k) => list.slice(k ? list.length / 2 : 0, k ? list.length : list.length / 2);
  const rowsOf = (kind, y) => trials.flatMap((x, at) => x[kind].map((c) => ({ at, id: c.id, y: y(c) })));
  const themes = effectsOf(rowsOf('themes', (c) => mean(c.ratings) - c.flat));
  const base = mean(trials.map((x) => mean(x.themes.map((c) => mean(c.ratings) - c.flat))));
  for (const id of Object.keys(themes)) {
    const seen = trials.flatMap((x) => x.themes.filter((c) => c.id === id).map((c) => ({ x, c })));
    themes[id].rating = base + themes[id].effect;
    themes[id].plain = mean(seen.map(({ c }) => mean(c.ratings) - c.flat));
    themes[id].best = mean(seen.map(({ x, c }) => (topOf(x.themes, (y) => mean(y.ratings)) === c ? 1 : 0)));
    themes[id].picked = mean(seen.map(({ x }) => (x.theme === id ? 1 : 0)));
  }
  // G2：前半で決めて後半で測る（と、その逆）。noAir は空気・去年と同じの上乗せを引いた数で同じことをしたもの
  const gains = (flat) => {
    const out = { best: [], air: [], balanced: [], tops: {} };
    for (const k of [0, 1]) {
      const y = (c, h) => mean(half(c.ratings, h)) - (flat ? 0 : c.flat);
      const order = effectsOf(rowsOf('themes', (c) => mean(half(c.ratings, k)) - c.flat));
      for (const x of trials) {
        const fixed = y(topOf(x.themes, (c) => order[c.id].effect), 1 - k);
        const best = topOf(x.themes, (c) => y(c, k));
        out.best.push(y(best, 1 - k) - fixed);
        const fits = x.themes.filter((c) => c.air > 0);
        out.air.push(y(topOf(fits, (c) => c.flat), 1 - k) - fixed);
        out.balanced.push(y(x.themes.find((c) => c.id === x.theme), 1 - k) - fixed);
        out.tops[best.id] = (out.tops[best.id] || 0) + 1;
      }
    }
    // 前と後ろを入れかえた2つは同じ state なので、標準誤差は state の数で数える
    const se = (list) => Math.sqrt(mean(list.map((v) => (v - mean(list)) ** 2)) / trials.length);
    return { best: mean(out.best), bestSe: se(out.best), air: mean(out.air), balanced: mean(out.balanced) };
  };
  const g2 = gains(true);
  const g2NoAir = gains(false);
  const g4 = mean(trials.map((x) => mean(x.themes.filter((c) => c.air > 0).map((c) => mean(c.ratings))) - mean(x.themes.filter((c) => !(c.air > 0)).map((c) => mean(c.ratings)))));
  const hosts = effectsOf(rowsOf('hosts', (c) => mean(c.ratings)));
  const paid = Object.keys(hosts).filter((id) => id !== anchor);
  const top = Math.max(...paid.map((id) => hosts[id].effect));
  for (const id of Object.keys(hosts)) hosts[id].fromTop = hosts[id].effect - top;
  // 当たり外れのある司会：当たった年・外れた年の、同じ state の局アナとの差
  const rolls = { won: [], lost: [] };
  for (const x of trials) {
    const h = x.hosts.find((c) => c.roll !== null);
    const a = x.hosts.find((c) => c.id === anchor);
    if (h && a) rolls[h.roll > 0 ? 'won' : 'lost'].push(mean(h.ratings) - mean(a.ratings));
  }
  return {
    themes, hosts, rolls, g2, g2NoAir,
    values: { G1: spread(Object.values(themes).map((t) => t.effect)), G2: g2.best, G3: Object.values(themes).map((t) => t.best), G4: g4, G6: -Math.min(...paid.map((id) => hosts[id].fromTop)) },
  };
}

// 年ごとの行（yearRow）を key の値で分けた、年の数・平均視聴率・目標に届いた割合
function groupYears(rows, key) {
  const out = new Map();
  for (const y of rows) out.set(String(y[key]), (out.get(String(y[key])) || []).concat([y]));
  return Object.fromEntries([...out].map(([k, list]) => [k, { n: list.length, rating: mean(list.map((y) => y.avgRating)), met: mean(list.map((y) => (y.met ? 1 : 0))) }]));
}

export async function measurePlans(Dopa, { n, styleN, states, trials, workers }) {
  const seeds = planSeeds(Dopa, states);
  const parts = splitSeeds(seeds.length, workers * 8).map((c) => ({ plans: seeds.slice(c.seedFrom - 1, c.seedFrom - 1 + c.n), trials }));
  const list = (await runTasks(parts, workers)).flat();
  const runs = (await runTasks(splitSeeds(n, workers).map((c) => Object.assign({ policy: 'balanced', mode: MODE }, c)), workers)).flat();
  const years = runs.flatMap((r) => r.yearRows);
  const byStyle = await measureStyles(Dopa, styleN, workers, ['mainButton'].concat(Dopa.sim.planStyles));
  const report = planReport(list, Dopa.config.plan.hosts.find((h) => h.anchor).id);
  const survive = (k) => byStyle[k].survive5Rate;
  report.values.G5 = Math.max(...Dopa.sim.planStyles.filter((k) => k.startsWith('theme:')).map((k) => survive(k) - survive('planAir')));
  return Object.assign(report, { byStyle, years: years.length, groups: Object.fromEntries(['theme', 'air', 'host', 'rival', 'hostRoll'].map((k) => [k, groupYears(years, k)])) });
}

export function renderPlans(Dopa, r, o) {
  const P = Dopa.config.plan;
  const f2 = (x) => x.toFixed(2);
  const signed = (x) => (x < 0 ? '−' : '＋') + Math.abs(x).toFixed(2);
  const name = (list, id) => (list.find((x) => x.id === id) || { name: id }).name;
  const v = r.values;
  const out = ['ドパ歌 企画会議の物差し（balanced の ' + o.states + '個の企画会議 × ' + o.trials + '通り、年ごとの表 ' + o.n + '人、遊び方 ' + o.styleN + '人ずつ／' + o.elapsed + '秒）', ''];
  const g3 = v.G3;
  const rows = [
    ['G1', '企画ごとの平均の幅（空気・去年と同じの分を引く）', '1.0 以内', f2(v.G1), within(PLAN_GOALS.G1, v.G1)],
    ['G2', '年ごとにいちばんよい企画を選ぶ得（いつも同じ順番との差）', '＋0.2 以上', signed(v.G2) + '（±' + f2(r.g2.bestSe) + '）。空気の分を引くと ' + signed(r.g2NoAir.best) + '（±' + f2(r.g2NoAir.bestSe) + '）', within(PLAN_GOALS.G2, v.G2)],
    ['G3', 'その年の3つの中でいちばんだった割合', '15〜55%', pct(Math.min(...g3)) + '〜' + pct(Math.max(...g3)), g3.every((x) => within(PLAN_GOALS.G3, x))],
    ['G4', '空気に合う企画 − 合わない企画', '＋0.3〜＋1.0', signed(v.G4), within(PLAN_GOALS.G4, v.G4)],
    ['G5', '決め打ちの人の5年続投 − いつも空気に合う人（いちばん高い決め打ち）', '＋5pt 以内', signed(v.G5 * 100) + 'pt', within(PLAN_GOALS.G5, v.G5)],
    ['G6', '司会ごとの平均の、いちばんの人との差（局アナは除く）', '1.0 以内', f2(v.G6), within(PLAN_GOALS.G6, v.G6)],
  ];
  out.push(table(rows.map((x) => x.slice(0, 4).concat([x[4] ? '目安の中' : '目安の外'])), ['番号', '物差し', '目安', '実測', '判定']), '');
  out.push('いつも同じ順番との差（空気と去年と同じの上乗せを入れて）：いつも空気に合う企画 ' + signed(r.g2.air) + '、balanced の選び ' + signed(r.g2.balanced), '');
  const year = (g, k) => (g[k] ? [String(g[k].n), f2(g[k].rating), pct(g[k].met)] : ['0', 'なし', 'なし']);
  out.push('## 企画ごと', '');
  out.push(
    table(
      P.themes.map((t) => {
        const x = r.themes[t.id];
        const s = r.byStyle['theme:' + t.id];
        return [t.name + '（' + t.id + '）'].concat(x ? [String(x.n), signed(x.effect) + '（±' + f2(x.se) + '）', f2(x.rating), pct(x.best), pct(x.picked)] : ['0', '', '', '', ''], year(r.groups.theme, t.id), [s ? pct(s.survive5Rate) : '']);
      }),
      ['企画', '出た数', '差（同じ年の中で）', '平均視聴率', 'いちばんだった', 'balanced が選んだ', '選んだ年', 'その年の平均視聴率', '目標に届いた', '決め打ちの5年続投'],
    ),
    '',
    '差と平均視聴率は、空気・去年と同じの上乗せを引いたもの。「選んだ年」から右の3つは、balanced の ' + o.n + '人の年ごとの行（引いていない）。',
    '',
  );
  out.push('## 今年の空気ごと・裏番組ごと（balanced の年ごとの行）', '');
  out.push(table(P.airs.map((a) => [a.label + '（' + a.key + '）'].concat(year(r.groups.air, a.key))), ['今年の空気', '年', '平均視聴率', '目標に届いた']), '');
  const rivals = Dopa.config.show.rivals.map((x) => [x.key, x.ura.label]).concat([['null', Dopa.config.show.rivalYear.quiet.label]]);
  out.push(table(rivals.map(([k, label]) => [label].concat(year(r.groups.rival, k))), ['裏番組', '年', '平均視聴率', '目標に届いた']), '');
  out.push('## 司会ごと', '');
  out.push(
    table(
      P.hosts.map((h) => {
        const x = r.hosts[h.id];
        return [h.name + '（' + h.id + '）', h.cost.toFixed(1)].concat(x ? [String(x.n), signed(x.effect) + '（±' + f2(x.se) + '）', signed(x.fromTop)] : ['0', '', ''], year(r.groups.host, h.id));
      }),
      ['司会', '出演料（億円）', '払えた数', '差（同じ年の中で）', 'いちばんの人との差', '選んだ年', 'その年の平均視聴率', '目標に届いた'],
    ),
    '',
    '当たり外れのある司会（同じ年の局アナとの差）：当たり ' + r.rolls.won.length + '回 ' + signed(mean(r.rolls.won)) + '、外れ ' + r.rolls.lost.length + '回 ' + signed(mean(r.rolls.lost)),
    '',
  );
  out.push(renderStyles(r.byStyle, o.styleN, themeNames(Dopa)));
  const ok = rows.filter((x) => x[4]).length;
  out.push('物差し: ' + ok + '/' + rows.length + ' 目安の中');
  return { text: out.join('\n') + '\n', exitCode: ok === rows.length ? 0 : 1 };
}

// ---------------------------------------------------------------------------
// 見込みの正しさ（--forecast。T-729・T-735。docs/api.md 12.11「正しさの物差し」・12.12。不変条件ではない。最後の「結果:」の行は出さない）
//
// 測り方：FORECAST_WAYS の選び方ごとに FORECAST_N 人、FORECAST_YEARS 年目まで（更迭ならそこまで）。5月・8月・9月の出演交渉を回す直前と、10月の打診を開いた直後の board の chance を
//   書きとめ、その年の目標に届いたかを数える。見込みは「このあとは主ボタンだけ」の数なので、札をくじで選ぶ人は、年ごとにくじで決めた回までをくじで選び、
//   その回からあとの見込みだけを書きとめる（それより前の見込みのあとは、主ボタンだけになっていない）。
//   見込みを10%ごとに区切り、出した見込みの平均と、届いた割合を並べる。FORECAST_COUNT 件以上の区切りは、差が ±FORECAST_LIMIT ポイント以内が目安
//   参考：5月をおすすめのまま回して、あとを balanced で進めた年（見込みより高く出るはず）
//   穴の年：打診を閉じたとき・本番で、世代の取りこぼしの係数が FORECAST_HOLE 未満の年（企画書16.10 の PO の測りと同じ境目）
// ---------------------------------------------------------------------------
export const FORECAST_N = 600;
export const FORECAST_YEARS = 4;
export const FORECAST_COUNT = 100;
export const FORECAST_LIMIT = 10;
const FORECAST_HOLE = 0.99;
// 4つの回（config.booking.rounds のキーと、打診）
export const PICK_ROUNDS = [{ key: 'booking', label: '5月（トリ・中締め）' }, { key: 'summer', label: '8月（歌い出し）' }, { key: 'trend', label: '9月（イベント枠）' }, { key: 'offer', label: '10月（残りの組）' }];
// 選び方：おすすめのまま・札をくじで選ぶ（行ごとに、選べる数だけ）・参考（5月のおすすめのあとを balanced で）
export const FORECAST_WAYS = [
  { key: 'rec', label: 'おすすめ' },
  { key: 'random', label: '札をくじで選ぶ', random: true },
];
export const FORECAST_REFERENCE = { key: 'balanced', label: 'おすすめ → あとは balanced', policy: 'balanced' };

const streamFor = (Dopa, name, state) => Dopa.rng.create(Dopa.rng.toSeed([name, state.seed, state.year, state.booking ? state.booking.round : ''].join(':')));

// 出演交渉の札を picks（{ <行のキー>: [singerId] }）に選び直した state
function pickWays(Dopa, state, picks) {
  let s = state;
  for (const row of state.booking.rows) {
    const want = picks[row.key];
    for (const id of row.picks.filter((x) => !want.includes(x)).concat(want.filter((x) => !row.picks.includes(x)))) s = Dopa.engine.apply(s, { type: 'toggleCandidate', singerId: id }).state;
  }
  return s;
}
const takeOf = (Dopa, key) => Dopa.config.booking.rows.find((r) => r.key === key).slots.length;

// 出演交渉の札を、シードと年のくじで選んだ state（本筋の乱数は引かない）
function pickRandom(Dopa, state) {
  const rng = streamFor(Dopa, 'forecast-random', state);
  return pickWays(Dopa, state, Object.fromEntries(state.booking.rows.map((row) => [row.key, rng.shuffle(row.cards.map((x) => x.singerId)).slice(0, takeOf(Dopa, row.key))])));
}

// 1つのシードを、選び方 way で進めた年ごとの行：{ year, booking, summer, trend, offer（回ごとの見込み。%。数えない回はない）, met, avg, mid（10月の平均視聴率の期待値）,
//   holeOffer, holeShow, drop（打診のあと来なくなった組があるか） }
export function forecastRun(Dopa, way, seed) {
  const E = Dopa.engine;
  const keys = PICK_ROUNDS.map((r) => r.key);
  const rows = [];
  let s = E.create({ seed, mode: MODE });
  let row = {};
  let seen = false; // 今年の5月の出演交渉を回したか（参考の行は、ここからあとが way.policy）
  let last = -1; // くじで選ぶ、今年の最後の回
  const hole = (state) => Dopa.show.shortfallFactor(state) < FORECAST_HOLE;
  while (s.phase !== 'ending') {
    if (s.phase === 'result') {
      rows.push(Object.assign(row, { year: s.year, met: s.judged.met, avg: s.judged.avgRating, holeShow: hole(s), drop: s.dropouts.length > 0 }));
      row = {};
      seen = false;
      if (s.year >= FORECAST_YEARS) break;
    }
    if (s.phase === 'booking' && s.booking.stage === 'pick' && !(seen && way.policy)) {
      const at = keys.indexOf(s.booking.round);
      if (at === 0) last = way.random ? streamFor(Dopa, 'forecast-last', s).int(3) : -1;
      if (at <= last) s = pickRandom(Dopa, s);
      if (at >= last) row[keys[at]] = E.board(s).chance;
      seen = true;
      s = E.apply(s, { type: 'proceed' }).state;
      continue;
    }
    if (s.phase === 'offer' && row.offer === undefined && !way.policy) {
      row.offer = E.board(s, []).chance;
      row.mid = Dopa.forecast.look(s, []).mid;
    }
    const action = seen && way.policy && s.phase !== 'result' ? Dopa.sim.decide(s, way.policy) : E.actions(s)[0];
    const next = E.apply(s, action).state;
    if (s.phase === 'offer' && next.phase !== 'offer') row.holeOffer = hole(s);
    s = next;
  }
  return rows;
}

// 見込み（key の列）を10%ごとに区切った表：[{ from, n, chance（出した見込みの平均。%）, met（届いた割合。%） }]
export function forecastBins(rows, key) {
  const bins = new Map();
  for (const r of rows) {
    if (!isNum(r[key])) continue;
    const from = Math.min(90, Math.floor(r[key] / 10) * 10);
    bins.set(from, (bins.get(from) || []).concat([r]));
  }
  return [...bins].sort((a, b) => a[0] - b[0]).map(([from, list]) => ({ from, n: list.length, chance: mean(list.map((r) => r[key])), met: mean(list.map((r) => (r.met ? 100 : 0))) }));
}

const signed = (v, digits) => (v < 0 ? '−' : '＋') + Math.abs(v).toFixed(digits);

export async function measureForecast(Dopa, { n, workers }) {
  const ways = FORECAST_WAYS.concat([FORECAST_REFERENCE]);
  const tasks = ways.flatMap((way) => splitSeeds(n, workers).map((c) => ({ forecast: way, seedFrom: c.seedFrom, n: c.n })));
  const results = await runTasks(tasks, workers);
  return Object.fromEntries(ways.map((way) => [way.key, results.filter((r, i) => tasks[i].forecast === way).flat()]));
}

export function renderForecast(byWay, o) {
  const out = ['ドパ歌 見込みの正しさ（選び方ごとに ' + o.n + '人・' + FORECAST_YEARS + '年目まで。あとは主ボタンだけ／' + o.elapsed + '秒）', ''];
  const all = FORECAST_WAYS.flatMap((w) => byWay[w.key]);
  let far = 0;
  const lines = (label, rows, key, judged) =>
    forecastBins(rows, key).map((b) => {
      const gap = b.met - b.chance;
      const seen = b.n >= FORECAST_COUNT;
      const ok = Math.abs(gap) <= FORECAST_LIMIT;
      if (judged && seen && !ok) far += 1;
      return [label, b.from + '%〜', String(b.n), b.chance.toFixed(1), b.met.toFixed(1), signed(gap, 1), !judged ? '参考' : !seen ? '件数が少ない' : ok ? '目安の中' : '目安の外'];
    });
  const head = ['選び方', '見込み', '件数', '見込みの平均', '届いた割合', '差', '判定'];
  for (const round of PICK_ROUNDS) out.push('## ' + round.label + 'の見込み', '', table(lines('合わせて', all, round.key, true).concat(FORECAST_WAYS.flatMap((w) => lines(w.label, byWay[w.key], round.key, false))), head), '');
  out.push('## 参考：5月の見込みと、' + FORECAST_REFERENCE.label, '', table(lines(FORECAST_REFERENCE.label, byWay[FORECAST_REFERENCE.key], 'booking', false), head), '');
  out.push('## 選び方ごと', '');
  const share = (rows, key) => pct(mean(rows.map((r) => (r[key] ? 1 : 0))));
  out.push(
    table(
      FORECAST_WAYS.concat([FORECAST_REFERENCE]).map((w) => {
        const rows = byWay[w.key];
        const errors = rows.filter((r) => isNum(r.mid)).map((r) => r.avg - r.mid);
        const lift = mean(errors);
        const first = rows.filter((r) => r.year === 1);
        const chances = PICK_ROUNDS.map(({ key }) => rows.filter((r) => isNum(r[key])).map((r) => r[key]));
        return [w.label, String(rows.length), mean(rows.map((r) => r.avg)).toFixed(2), share(rows, 'met'), chances.map((x) => (x.length ? mean(x).toFixed(1) : '−')).join(' / '), errors.length ? signed(lift, 2) : '−', errors.length ? Math.sqrt(mean(errors.map((x) => (x - lift) ** 2))).toFixed(2) : '−', share(rows, 'holeOffer') + ' / ' + share(rows, 'holeShow'), share(first, 'holeOffer') + ' / ' + share(first, 'holeShow'), share(rows, 'drop')];
      }),
      ['選び方', '年', '平均視聴率', '目標に届いた', '見込みの平均（5・8・9・10月）', '本番 − 10月の期待', 'そのばらつき', '穴の年（打診のあと / 本番）', '1年目の穴', '降板の年'],
    ),
    '',
  );
  out.push('見込みの目安（4つの表の「合わせて」で、' + FORECAST_COUNT + '件以上の区切りが全部 ±' + FORECAST_LIMIT + ' ポイント以内）: ' + (far ? '外れた区切り ' + far : '全部の区切りが目安の中'));
  return { text: out.join('\n') + '\n', exitCode: far ? 1 : 0 };
}

// ---------------------------------------------------------------------------
// ★の物差し（--stars。T-735。docs/backlog.md「T-739 の完了条件」の4。不変条件ではない。最後の「結果:」の行は出さない）
//
// 測り方：主ボタンだけの人 STARS_N 人を STARS_YEARS 年目まで進め、4つの画面（5月・8月・9月・10月）を開いたところで、ほかの行をおすすめのまま、1行ずつ札を替えて見込み（丸める前）を比べる。
//   はじめの2組は、2人の組どうしを比べる。数える行は、★の多い選び方と少ない選び方の両方がある行だけ
//   S1 ★の少ない選び方の見込みがいちばん高い行の割合　S2 その視点ごと　S3 ★のまま（おすすめの札）にしたときと、いちばん高い札の、見込みの差の平均　S4 いちばん多い理由の文の割合（画面に出た札の全部のうち）
// ---------------------------------------------------------------------------
export const STARS_N = 300;
export const STARS_YEARS = 4;
export const STARS_GOALS = { S1: { min: 0.3, max: 0.6 }, S2: { min: 0.15 }, S3: { max: 5 }, S4: { max: 0.25 } };

// 画面 s（開いたところ）の行ごとの { round, theme, off（★の少ない選び方がいちばん高いか）, loss（★のままの損。%ポイント） }
function starRows(Dopa, s, v) {
  const out = [];
  const spring = s.phase === 'booking';
  const x = spring ? v.booking : v.offer;
  for (const row of x.rows) {
    const cards = spring ? row.cards : row.cards.filter((c) => c.state === 'free' || c.state === 'held');
    const take = spring ? row.take : 1;
    const ways = cards.flatMap((a, i) => (take === 1 ? [[a]] : cards.slice(i + 1).map((b) => [a, b])));
    const stars = (way) => way.filter((c) => c.reason.star).length;
    const most = Math.max(0, ...ways.map(stars));
    if (!ways.some((w) => stars(w) < most)) continue;
    const rec = spring ? x.recommended.picks[row.key] : [row.recommended];
    const scored = ways.map((way) => {
      const ids = way.map((c) => c.singerId);
      const chance = spring ? Dopa.forecast.lookOf(s, Object.assign({}, x.recommended.picks, { [row.key]: ids })).chance : Dopa.forecast.look(s, [{ type: 'offer', singerId: ids[0], fee: 'standard' }]).chance;
      return { chance: chance * 100, stars: stars(way), rec: ids.every((id) => rec.includes(id)) };
    });
    const best = Math.max(...scored.map((w) => w.chance));
    const starred = scored.filter((w) => w.stars === most);
    const kept = starred.find((w) => w.rec) || starred[0];
    out.push({ round: spring ? s.booking.round : 'offer', theme: s.choices.theme, off: !starred.some((w) => w.chance === best), loss: best - kept.chance });
  }
  return out;
}

// 1つのシードの { rows（starRows の全部）, texts: { <理由の文>: 枚数 } }
export function starsRun(Dopa, seed) {
  const E = Dopa.engine;
  const out = { rows: [], texts: {} };
  let s = E.create({ seed, mode: MODE });
  let opened = ''; // もう見た画面
  while (s.phase !== 'ending' && s.year <= STARS_YEARS) {
    const key = s.phase === 'booking' && s.booking.stage === 'pick' ? s.booking.round : s.phase === 'offer' ? 'offer' : null;
    if (key && opened !== s.year + key) {
      opened = s.year + key;
      const v = E.view(s);
      out.rows.push(...starRows(Dopa, s, v));
      for (const c of (key === 'offer' ? v.offer : v.booking).rows.flatMap((r) => r.cards)) out.texts[c.reason.text] = (out.texts[c.reason.text] || 0) + 1;
    }
    s = E.apply(s, E.actions(s)[0]).state;
  }
  return out;
}

export async function measureStars({ n, workers }) {
  const results = await runTasks(splitSeeds(n, workers * 4).map((c) => ({ stars: true, seedFrom: c.seedFrom, n: c.n })), workers);
  const texts = {};
  for (const r of results.flat()) for (const t of Object.keys(r.texts)) texts[t] = (texts[t] || 0) + r.texts[t];
  return { rows: results.flat().flatMap((r) => r.rows), texts };
}

export function renderStars(Dopa, { rows, texts }, o) {
  const names = themeNames(Dopa);
  const off = (list) => mean(list.map((r) => (r.off ? 1 : 0)));
  const loss = (list) => mean(list.map((r) => r.loss));
  const line = (label, list) => [label, String(list.length), list.length ? pct(off(list)) : '−', list.length ? loss(list).toFixed(1) : '−'];
  const head = ['', '行', '★でない札がいちばん高い行', '★のままの損（ポイント）'];
  const total = Object.values(texts).reduce((a, x) => a + x, 0);
  const top = Object.entries(texts).sort((a, b) => b[1] - a[1]);
  const views = PICK_ROUNDS.map((r) => ({ label: r.label, list: rows.filter((x) => x.round === r.key) }));
  const range = (g) => (g.min !== undefined ? pct(g.min) : '') + '〜' + (g.max !== undefined ? pct(g.max) : '');
  const checks = [
    ['S1', '★でない札の見込みがいちばん高い行', range(STARS_GOALS.S1), pct(off(rows)), within(STARS_GOALS.S1, off(rows))],
    ['S2', '4つの視点のどれでも', range(STARS_GOALS.S2), views.map((x) => pct(off(x.list))).join('・'), views.every((x) => x.list.length > 0 && within(STARS_GOALS.S2, off(x.list)))],
    ['S3', '★のままの損（1行の平均）', STARS_GOALS.S3.max + ' ポイント以内', loss(rows).toFixed(2), within(STARS_GOALS.S3, loss(rows))],
    ['S4', '1つの理由の文の、札の全部のうちの割合', range(STARS_GOALS.S4), '「' + top[0][0] + '」' + pct(top[0][1] / total), within(STARS_GOALS.S4, top[0][1] / total)],
  ];
  const out = [
    'ドパ歌 ★の物差し（主ボタンだけの人 ' + o.n + '人・' + STARS_YEARS + '年目まで／' + o.elapsed + '秒）',
    '',
    table(checks.map((c) => c.slice(0, 4).concat([c[4] ? '目安の中' : '目安の外'])), ['番号', '物差し', '目安', '実測', '判定']),
    '',
    '## 視点ごと',
    '',
    table([line('全部', rows)].concat(views.map((x) => line(x.label, x.list))), head),
    '',
    '## 5月の企画ごと',
    '',
    table(Object.keys(names).map((id) => line(names[id], rows.filter((r) => r.round === 'booking' && r.theme === id))), head),
    '',
    '## 理由の文（多い順に15。札 ' + total + '枚）',
    '',
    table(top.slice(0, 15).map(([t, k]) => [t, String(k), pct(k / total)]), ['文', '枚数', '割合']),
    '',
  ];
  return { text: out.join('\n') + '\n', exitCode: checks.every((c) => c[4]) ? 0 : 1 };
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
  const out = { n: RECOMMENDED_N, only: null, quick: false, plans: false, forecast: false, stars: false, help: false, workers: Math.max(1, Math.min(MAX_WORKERS, availableParallelism())) };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--quick') out.quick = true;
    else if (a === '--plans') out.plans = true;
    else if (a === '--forecast') out.forecast = true;
    else if (a === '--stars') out.stars = true;
    else if (a === '--n') out.n = Number(argv[(i += 1)]);
    else if (a.startsWith('--n=')) out.n = Number(a.slice(4));
    else if (a === '--only') out.only = String(argv[(i += 1)]).split(',').map((s) => s.trim().toUpperCase());
    else if (a.startsWith('--only=')) out.only = a.slice(7).split(',').map((s) => s.trim().toUpperCase());
    else if (a === '--workers') out.workers = Number(argv[(i += 1)]);
    else if (a.startsWith('--workers=')) out.workers = Number(a.slice(10));
    else if (a === '--help' || a === '-h') out.help = true;
    else {
      process.stderr.write('知らない引数: ' + a + '\n');
      process.exit(2);
    }
  }
  if (out.quick) out.n = QUICK_N;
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
    process.stdout.write('使い方: node tools/sim.mjs [--n N] [--quick] [--only I1,I2] [--plans] [--forecast] [--stars] [--workers N]\n');
    process.exit(0);
  }
  let Dopa;
  try {
    Dopa = loadEngine();
  } catch (e) {
    process.stderr.write('エンジンを読み込めません: ' + (e && e.message ? e.message : e) + '\n');
    process.exit(2);
  }
  const started = Date.now();
  if (opts.plans) {
    const o = { n: opts.n, styleN: Math.max(10, Math.round(opts.n / STYLE_SHARE)), states: opts.quick ? 30 : PLAN_STATES, trials: opts.quick ? 10 : PLAN_TRIALS, workers: opts.workers };
    const report = await measurePlans(Dopa, o);
    const { text, exitCode } = renderPlans(Dopa, report, Object.assign(o, { elapsed: ((Date.now() - started) / 1000).toFixed(1) }));
    process.stdout.write(text);
    process.exit(exitCode);
  }
  if (opts.stars) {
    const o = { n: opts.quick ? 40 : STARS_N, workers: opts.workers };
    const report = await measureStars(o);
    const { text, exitCode } = renderStars(Dopa, report, Object.assign(o, { elapsed: ((Date.now() - started) / 1000).toFixed(1) }));
    process.stdout.write(text);
    process.exit(exitCode);
  }
  if (opts.forecast) {
    const o = { n: opts.quick ? 60 : FORECAST_N, workers: opts.workers };
    const byWay = await measureForecast(Dopa, o);
    const { text, exitCode } = renderForecast(byWay, Object.assign(o, { elapsed: ((Date.now() - started) / 1000).toFixed(1) }));
    process.stdout.write(text);
    process.exit(exitCode);
  }
  const evaluation = await evaluateParallel(Dopa, { n: opts.n, workers: opts.workers });
  const styleN = Math.max(10, Math.round(opts.n / STYLE_SHARE));
  if (evaluation.byPolicy && !opts.only) evaluation.byStyle = await measureStyles(Dopa, styleN, opts.workers);
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  const { text, exitCode } = render(evaluation, { n: opts.n, only: opts.only, elapsed, styleN, themeNames: themeNames(Dopa) });
  process.stdout.write(text);
  process.exit(exitCode);
}

// 並べて回すスレッド（measureStatsParallel が作る）：受け取ったシードの範囲を回し、行を返す
function chunkMain() {
  const { policy, style, mode, seedFrom, n, plans, trials, forecast, stars } = workerData.simChunk;
  const Dopa = loadEngine();
  if (plans) {
    parentPort.postMessage(JSON.parse(JSON.stringify(plans.map((x) => planTrials(Dopa, x, trials)))));
    return;
  }
  if (stars) {
    parentPort.postMessage(JSON.parse(JSON.stringify(Array.from({ length: n }, (x, i) => starsRun(Dopa, seedFrom + i)))));
    return;
  }
  if (forecast) {
    parentPort.postMessage(Array.from({ length: n }, (x, i) => forecastRun(Dopa, forecast, seedFrom + i)).flat());
    return;
  }
  parentPort.postMessage(Dopa.sim.many({ n, mode, policy, style, seedFrom }));
}

if (!isMainThread && workerData && workerData.simChunk) chunkMain();
else if (isMainThread && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
