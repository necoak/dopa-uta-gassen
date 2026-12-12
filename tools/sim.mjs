#!/usr/bin/env node
// ドパ歌 バランス検証。
//
//   node tools/sim.mjs                 既定の人数で回し、不変条件（企画書「バランス設計」）の合否を出す
//   node tools/sim.mjs --n 4000        policy ごとの人数
//   node tools/sim.mjs --quick         少ない人数で素早く見る（形の確認用）
//   node tools/sim.mjs --only I1,I3    見たい不変条件だけ出す（測るのは全部。最後の行も全部で数える）
//
// 判定は「合格」「不合格」「未測定」の3つ（docs/api.md 9.5節「tools/sim.mjs の出力の約束」、D-007）。
//   - 未測定にしてよいのは、エンジンに測る入口（Dopa.sim.playRun）がまだないときだけ（理由も出す）
//   - 入口があるのに値が欠けて測れない不変条件は、不合格
//
// 終了コード: 0 全部合格 / 1 1つでも不合格 / 2 道具の失敗 / 3 不合格はないが未測定がある
// 最後の行は「結果: 合格数/全体 合格」。未測定があれば「（未測定 n：I1〜I5）」を後ろに足す（tools/gate.mjs が読む）。
//
// エンジンは src/engine/order.json の順に vm で読み込む（tests/helpers/engine.js と同じ作り）。
// ブラウザの `?sim` と同じ src/engine/sim.js を使う（docs/dev-plan.md 8節）。
//
// 不変条件の正は docs/game-design.md の「バランス設計」の節。ここに目標を独自に足さない。
// どの policy の行で測るかは docs/api.md 9.5節の表のとおり。
//
// このファイルは import もできる（tests/engine/sim-invariants.test.mjs が判定の分かれ目を確かめる）。
// 直接 node で動かしたときだけ、測って表を出す。

import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE_DIR = join(ROOT, 'src', 'engine');
export const RECOMMENDED_N = 4000;
const QUICK_N = 300;

// 測るときのモード（企画書 I4「通常モードで」。MVP は通常だけ＝docs/api.md 3節）
export const MODE = 'normal';
// 2種類のプロデューサーの AI（企画書「バランス設計」、docs/api.md 9.5節）
export const POLICIES = ['balanced', 'popular'];
const POLICY_LABEL = { balanced: '世代のバランスを取る', popular: '人気の上から取る' };

export const UNMEASURED_REASON = 'エンジンに Dopa.sim.playRun がない（docs/api.md 9.5節。M1 で作る）';

// ---------------------------------------------------------------------------
// 不変条件（企画書「バランス設計」の表と同じ番号・同じ目標）
//   measure(byPolicy) は { value, actual } か { missing: '欠けている値の説明' } を返す
//   ok(value) が目標の中かどうか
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
    ok: (v) => v >= 0.2 && v <= 0.4,
  },
  {
    id: 'I2',
    label: 'うまく組んだとき、組の勝敗が最後の1組で決まる年の割合',
    target: '30%以上',
    measure(byPolicy) {
      const f = field(byPolicy, 'balanced', 'decidedAtLastRate');
      return f.ok ? { value: f.value, actual: pct(f.value) } : { missing: f.missing };
    },
    ok: (v) => v >= 0.3,
  },
  {
    id: 'I3',
    // 差の大きさは M1 で決める（企画書 I3）。決まるまでは「前者が高い」＝差が0より大きい
    label: '世代のバランスを取る AI の平均視聴率が、人気の上から取る AI より高い',
    target: '前者が高い（差の大きさは M1 で決める）',
    measure(byPolicy) {
      const a = field(byPolicy, 'balanced', 'avgRatingMean');
      const b = field(byPolicy, 'popular', 'avgRatingMean');
      if (!a.ok || !b.ok) return { missing: [a.missing, b.missing].filter(Boolean).join('、') };
      const gap = a.value - b.value;
      return { value: gap, actual: 'バランス ' + a.value.toFixed(2) + ' / 人気順 ' + b.value.toFixed(2) + ' / 差 ' + gap.toFixed(2) };
    },
    ok: (v) => v > 0,
  },
  {
    id: 'I4',
    label: '通常モードで、5年以上続投できるプレイの割合',
    target: '30〜50%',
    measure(byPolicy) {
      const f = field(byPolicy, 'balanced', 'survive5Rate');
      return f.ok ? { value: f.value, actual: pct(f.value) } : { missing: f.missing };
    },
    ok: (v) => v >= 0.3 && v <= 0.5,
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
    ok: (v) => v <= 300,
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
    byPolicy[policy] = Dopa.sim.stats(rows);
  }
  return byPolicy;
}

export function judge(byPolicy) {
  return INVARIANTS.map((inv) => {
    const m = inv.measure(byPolicy || {});
    if (m.missing) return { id: inv.id, label: inv.label, target: inv.target, verdict: '不合格', actual: '測れない：' + m.missing };
    return { id: inv.id, label: inv.label, target: inv.target, verdict: inv.ok(m.value) ? '合格' : '不合格', actual: m.actual };
  });
}

export function evaluate(Dopa, options) {
  const n = (options && options.n) || RECOMMENDED_N;
  if (!hasRunEntry(Dopa)) {
    return {
      results: INVARIANTS.map((inv) => ({ id: inv.id, label: inv.label, target: inv.target, verdict: '未測定', actual: UNMEASURED_REASON })),
      byPolicy: null,
      reason: UNMEASURED_REASON,
      error: null,
    };
  }
  // 入口があるのに測れない（例外が出る）ときは、全部を不合格にする（未測定にしない）
  let byPolicy;
  try {
    byPolicy = measureStats(Dopa, n);
  } catch (e) {
    const why = '測る途中で例外：' + (e && e.message ? e.message : String(e));
    return {
      results: INVARIANTS.map((inv) => ({ id: inv.id, label: inv.label, target: inv.target, verdict: '不合格', actual: why })),
      byPolicy: null,
      reason: null,
      error: why,
    };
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
          return [POLICY_LABEL[p] + '（' + p + '）', v(s.n, String), v(s.dropoutYearRate, pct), v(s.decidedAtLastRate, pct), v(s.avgRatingMean, (x) => x.toFixed(2)), v(s.survive5Rate, pct), v(s.yearSecondsMax, (x) => x.toFixed(1)), v(s.unfinished, String)];
        }),
        ['policy', 'n', '降板の年', '最後で決着', '平均視聴率', '5年続投', '1年の最長秒', '打ち切り'],
      ),
    );
    out.push('');
  }
  if (evaluation.reason) out.push('未測定の理由: ' + evaluation.reason);
  if (evaluation.error) out.push('不合格の理由: ' + evaluation.error);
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
  const out = { n: RECOMMENDED_N, only: null, quick: false, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--quick') out.quick = true;
    else if (a === '--n') out.n = Number(argv[(i += 1)]);
    else if (a.startsWith('--n=')) out.n = Number(a.slice(4));
    else if (a === '--only') out.only = String(argv[(i += 1)]).split(',').map((s) => s.trim().toUpperCase());
    else if (a.startsWith('--only=')) out.only = a.slice(7).split(',').map((s) => s.trim().toUpperCase());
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
  return out;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    process.stdout.write('使い方: node tools/sim.mjs [--n N] [--quick] [--only I1,I2]\n');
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
  const evaluation = evaluate(Dopa, { n: opts.n });
  const elapsed = ((Date.now() - started) / 1000).toFixed(1);
  const { text, exitCode } = render(evaluation, { n: opts.n, only: opts.only, elapsed });
  process.stdout.write(text);
  process.exit(exitCode);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
