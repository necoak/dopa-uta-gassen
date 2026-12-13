// tools/sim.mjs の不変条件の判定（T-006・宿題 H-002。docs/api.md 9.5節「tools/sim.mjs の出力の約束」、D-007）。
// 分かれ目：入口（Dopa.sim.playRun）がない → 未測定／入口があって値が欠ける → 不合格／全部そろって目標の中 → 合格。
// 偽のエンジンを evaluate に渡して確かめる。最後に、本物のエンジンで node tools/sim.mjs を動かして出力と終了コードを見る
// （T-112 から本物のエンジンに入口があるので、未測定0・7つとも判定が出ることを見る。I6・I7 は T-117 から）。

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { loadEngine, ROOT } = require('../helpers/engine.js');
const sim = await import(new URL('../../tools/sim.mjs', import.meta.url).href);

const IDS = ['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7'];

// 目標の中に入る stats（policy ごと）
function goodStats() {
  return {
    balanced: { n: 10, dropoutYearRate: 0.3, decidedAtLastRate: 0.35, avgRatingMean: 40, survive5Rate: 0.4, yearSecondsMax: 240, unfinished: 0, cutYearRate: 0.2, richYearRate: 0.3 },
    popular: { n: 10, dropoutYearRate: 0.3, decidedAtLastRate: 0.2, avgRatingMean: 35, survive5Rate: 0.25, yearSecondsMax: 250, unfinished: 0, cutYearRate: 0.6, richYearRate: 0.9 },
  };
}

// 入口のある偽のエンジン。many に渡された引数を記録し、stats は policy ごとに決めた値を返す
function fakeEngine(byPolicy) {
  const calls = [];
  return {
    calls,
    Dopa: {
      sim: {
        playRun: () => ({}),
        many: (options) => {
          calls.push(options);
          return [{ policy: options.policy }];
        },
        stats: (rows) => byPolicy[rows[0].policy],
      },
    },
  };
}

const verdicts = (ev) => Object.fromEntries(ev.results.map((r) => [r.id, r.verdict]));

test('不変条件の番号は企画書「バランス設計」の表と同じ I1〜I7 で、目標の言葉もそろう', () => {
  const design = readFileSync(join(ROOT, 'docs', 'game-design.md'), 'utf8');
  const start = design.search(/\n## (?:\d+\. )?バランス設計\n/);
  const end = design.indexOf('\n## ', start + 1);
  const rows = [...design.slice(start, end).matchAll(/^\| (I\d+) \| [^|]+ \| ([^|]+) \|$/gm)].map((m) => [m[1], m[2].trim()]);
  assert.deepEqual(rows.map((r) => r[0]), IDS);
  assert.deepEqual(sim.INVARIANTS.map((i) => i.id), IDS);
  // sim の目標は企画書の目標の言葉で始まる（5分以内 → 5分以内（300秒）など、補いは後ろに足すだけ）
  for (const [id, target] of rows) {
    const inv = sim.INVARIANTS.find((i) => i.id === id);
    assert.ok(inv.target.startsWith(target.replace(/（.*$/, '')), `${id} の目標が企画書（${target}）と違う：${inv.target}`);
  }
});

// 本物のエンジンから入口（playRun）だけを外したもの
function realWithoutEntry() {
  const Dopa = loadEngine();
  delete Dopa.sim.playRun;
  return Dopa;
}

test('入口（Dopa.sim.playRun）がない → I1〜I7 はすべて未測定、理由つき、最後の行は「結果: 0/7 合格（未測定 7：I1〜I7）」、終了コード3', () => {
  for (const Dopa of [realWithoutEntry(), {}, { sim: {} }, { sim: { many: () => [], stats: () => goodStats().balanced } }]) {
    const ev = sim.evaluate(Dopa, { n: 10 });
    assert.deepEqual(ev.results.map((r) => r.id), IDS);
    for (const r of ev.results) {
      assert.equal(r.verdict, '未測定', r.id);
      assert.match(r.actual, /Dopa\.sim\.playRun がない/, `${r.id} の表に理由がない`);
      assert.match(r.actual, /M1 で作る/);
    }
    const s = sim.summarize(ev.results);
    assert.equal(s.line, '結果: 0/7 合格（未測定 7：I1〜I7）');
    assert.equal(s.exitCode, 3);
  }
});

test('入口があって全部の値が目標の中 → I1〜I7 すべて合格、終了コード0、未測定の括弧は付かない', () => {
  const { Dopa, calls } = fakeEngine(goodStats());
  const ev = sim.evaluate(Dopa, { n: 10 });
  assert.deepEqual(verdicts(ev), { I1: '合格', I2: '合格', I3: '合格', I4: '合格', I5: '合格', I6: '合格', I7: '合格' });
  const s = sim.summarize(ev.results);
  assert.equal(s.line, '結果: 7/7 合格');
  assert.equal(s.exitCode, 0);
  // 測るのは通常モードで、policy は balanced と popular の2つ。同じシードの並びで比べる
  assert.deepEqual(calls.map((c) => [c.mode, c.policy, c.n, c.seedFrom]), [
    ['normal', 'balanced', 10, 1],
    ['normal', 'popular', 10, 1],
  ]);
});

test('入口があって値が欠ける → その不変条件は不合格（未測定にしない）。欠けた値の名前を表に出す', () => {
  const cases = [
    ['I1', (s) => delete s.balanced.dropoutYearRate, /balanced の stats\.dropoutYearRate がない/],
    ['I2', (s) => (s.balanced.decidedAtLastRate = undefined), /balanced の stats\.decidedAtLastRate がない/],
    ['I3', (s) => delete s.popular.avgRatingMean, /popular の stats\.avgRatingMean がない/],
    ['I4', (s) => (s.balanced.survive5Rate = NaN), /balanced の stats\.survive5Rate がない/],
    ['I5', (s) => (s.popular.yearSecondsMax = '240'), /popular の stats\.yearSecondsMax がない/],
    ['I6', (s) => delete s.balanced.cutYearRate, /balanced の stats\.cutYearRate がない/],
    ['I7', (s) => (s.balanced.richYearRate = null), /balanced の stats\.richYearRate がない/],
  ];
  for (const [id, breakIt, message] of cases) {
    const stats = goodStats();
    breakIt(stats);
    const ev = sim.evaluate(fakeEngine(stats).Dopa, { n: 10 });
    const want = Object.fromEntries(IDS.map((x) => [x, x === id ? '不合格' : '合格']));
    assert.deepEqual(verdicts(ev), want, `${id} を欠けさせたとき`);
    assert.match(ev.results.find((r) => r.id === id).actual, message);
    const s = sim.summarize(ev.results);
    assert.equal(s.line, '結果: 6/7 合格');
    assert.equal(s.exitCode, 1);
  }
  // stats が古い見本の形（I1〜I7 の値が1つもない）でも、全部不合格で、未測定にはならない
  const old = { clearRate: 0.3, totalMean: 100, spinsMin: 10, spinsMax: 10, unfinished: 0 };
  const ev = sim.evaluate(fakeEngine({ balanced: old, popular: old }).Dopa, { n: 10 });
  assert.deepEqual(verdicts(ev), Object.fromEntries(IDS.map((x) => [x, '不合格'])));
  assert.deepEqual(sim.summarize(ev.results), { line: '結果: 0/7 合格', exitCode: 1, passed: 0, failed: 7, unmeasured: [] });
});

test('入口があって測る途中で例外が出る → 全部不合格（未測定にしない）、理由を出す', () => {
  const Dopa = { sim: { playRun: () => ({}), many: () => { throw new Error('壊れた'); }, stats: () => ({}) } };
  const ev = sim.evaluate(Dopa, { n: 10 });
  assert.deepEqual(verdicts(ev), Object.fromEntries(IDS.map((x) => [x, '不合格'])));
  assert.match(ev.error, /壊れた/);
  const out = sim.render(ev, { n: 10, only: null, elapsed: '0.0' });
  assert.equal(out.exitCode, 1);
  assert.match(out.text, /不合格の理由: .*壊れた/);
  assert.equal(out.text.trimEnd().split('\n').pop(), '結果: 0/7 合格');
});

test('目標の境目：範囲の端は合格、外は不合格', () => {
  const one = (id, edit) => {
    const stats = goodStats();
    edit(stats);
    return verdicts(sim.evaluate(fakeEngine(stats).Dopa, { n: 10 }))[id];
  };
  // I1 20〜40%
  assert.equal(one('I1', (s) => (s.balanced.dropoutYearRate = 0.2)), '合格');
  assert.equal(one('I1', (s) => (s.balanced.dropoutYearRate = 0.4)), '合格');
  assert.equal(one('I1', (s) => (s.balanced.dropoutYearRate = 0.19)), '不合格');
  assert.equal(one('I1', (s) => (s.balanced.dropoutYearRate = 0.41)), '不合格');
  // I1 は balanced の行で測る（popular の値は見ない）
  assert.equal(one('I1', (s) => (s.popular.dropoutYearRate = 0.9)), '合格');
  // I2 30%以上（balanced）
  assert.equal(one('I2', (s) => (s.balanced.decidedAtLastRate = 0.3)), '合格');
  assert.equal(one('I2', (s) => (s.balanced.decidedAtLastRate = 0.29)), '不合格');
  // I3 balanced の平均視聴率が popular より 1.0 ポイント以上高い（D-024。ちょうど 1.0 は合格）
  assert.equal(one('I3', (s) => (s.popular.avgRatingMean = 39)), '合格');
  assert.equal(one('I3', (s) => (s.popular.avgRatingMean = 39.01)), '不合格');
  assert.equal(one('I3', (s) => (s.popular.avgRatingMean = 40)), '不合格');
  assert.equal(one('I3', (s) => (s.popular.avgRatingMean = 41)), '不合格');
  assert.equal(one('I3', (s) => (s.popular.avgRatingMean = 30)), '合格');
  // I3 は差で測る（balanced の値が低くても、差が 1.0 以上なら合格）
  assert.equal(one('I3', (s) => {
    s.balanced.avgRatingMean = 20;
    s.popular.avgRatingMean = 18.5;
  }), '合格');
  // I4 30〜50%（balanced）
  assert.equal(one('I4', (s) => (s.balanced.survive5Rate = 0.3)), '合格');
  assert.equal(one('I4', (s) => (s.balanced.survive5Rate = 0.5)), '合格');
  assert.equal(one('I4', (s) => (s.balanced.survive5Rate = 0.29)), '不合格');
  assert.equal(one('I4', (s) => (s.balanced.survive5Rate = 0.51)), '不合格');
  // I5 300秒以内。2つの policy の大きいほうで測る
  assert.equal(one('I5', (s) => (s.balanced.yearSecondsMax = 300)), '合格');
  assert.equal(one('I5', (s) => (s.popular.yearSecondsMax = 300.5)), '不合格');
  assert.equal(one('I5', (s) => (s.balanced.yearSecondsMax = 301)), '不合格');
  // I6 10〜30%（balanced の cutYearRate。popular の値は見ない）
  assert.equal(one('I6', (s) => (s.balanced.cutYearRate = 0.1)), '合格');
  assert.equal(one('I6', (s) => (s.balanced.cutYearRate = 0.3)), '合格');
  assert.equal(one('I6', (s) => (s.balanced.cutYearRate = 0.09)), '不合格');
  assert.equal(one('I6', (s) => (s.balanced.cutYearRate = 0.31)), '不合格');
  assert.equal(one('I6', (s) => (s.popular.cutYearRate = 0.2)), '合格');
  // I7 20〜40%（balanced の richYearRate。popular の値は見ない）
  assert.equal(one('I7', (s) => (s.balanced.richYearRate = 0.2)), '合格');
  assert.equal(one('I7', (s) => (s.balanced.richYearRate = 0.4)), '合格');
  assert.equal(one('I7', (s) => (s.balanced.richYearRate = 0.19)), '不合格');
  assert.equal(one('I7', (s) => (s.balanced.richYearRate = 0.41)), '不合格');
  assert.equal(one('I7', (s) => (s.popular.richYearRate = 0.1)), '合格');
});

test('最後の行の未測定の番号の書き方（続きは〜、飛びは、）と終了コードの優先（不合格があれば1）', () => {
  assert.equal(sim.formatIds(['I1', 'I2', 'I3', 'I4', 'I5']), 'I1〜I5');
  assert.equal(sim.formatIds(['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7']), 'I1〜I7');
  assert.equal(sim.formatIds(['I6', 'I7']), 'I6、I7');
  assert.equal(sim.formatIds(['I7', 'I5', 'I6', 'I1']), 'I1、I5〜I7');
  assert.equal(sim.formatIds(['I2', 'I4']), 'I2、I4');
  assert.equal(sim.formatIds(['I1', 'I2', 'I4']), 'I1、I2、I4');
  assert.equal(sim.formatIds(['I5', 'I1', 'I2', 'I3']), 'I1〜I3、I5');
  const r = (id, verdict) => ({ id, verdict });
  assert.deepEqual(sim.summarize([r('I1', '合格'), r('I2', '未測定'), r('I3', '未測定')]).line, '結果: 1/3 合格（未測定 2：I2、I3）');
  assert.equal(sim.summarize([r('I1', '合格'), r('I2', '未測定')]).exitCode, 3);
  assert.equal(sim.summarize([r('I1', '不合格'), r('I2', '未測定')]).exitCode, 1);
});

test('参考の値（前借りの年・他局のばらつきなど）は表の下に「参考」として出て、最後の「結果:」の行の数と終了コードに入らない', () => {
  const stats = goodStats();
  // 参考の値がどんな値でも、I1〜I7 が目標の中なら 7/7 合格（前借りは目安 5% 以下だが、不変条件ではない＝D-025）
  for (const p of ['balanced', 'popular']) Object.assign(stats[p], { borrowYearRate: 0.9, rivalWinRate: 0, rivalTopSd: 5.25, rankDist: { S: 0, A: 0, B: 0, C: 0, D: 1 } });
  const ev = sim.evaluate(fakeEngine(stats).Dopa, { n: 10 });
  const out = sim.render(ev, { n: 10, only: null, elapsed: '0.0' });
  assert.equal(out.exitCode, 0);
  const lines = out.text.trimEnd().split('\n');
  assert.equal(lines[lines.length - 1], '結果: 7/7 合格');
  const ref = lines.findIndex((l) => l.startsWith('## 参考'));
  assert.ok(ref > 0, '参考の見出しがない');
  assert.ok(lines.findIndex((l) => /^\| I1 /.test(l)) < ref, '参考は不変条件の表の下');
  assert.match(out.text, /前借りした年（目安 5% 以下）（borrowYearRate）\s*\| 90\.0%/);
  assert.match(out.text, /他局トップの平均の年ごとのばらつき.*（rivalTopSd）\s*\| 5\.25/);
  // I6・I7 の値（ケチ進行の年・潤沢な年）は参考ではなく不変条件の表に出る
  assert.doesNotMatch(lines.slice(ref).join('\n'), /cutYearRate|richYearRate/);
  assert.match(lines.find((l) => /^\| I6 /.test(l)), /\| 20\.0% +\| 合格 +\|$/);
  assert.match(lines.find((l) => /^\| I7 /.test(l)), /\| 30\.0% +\| 合格 +\|$/);
  // 参考の行は不変条件の表の行（| I数字 |）にならない
  assert.equal(lines.filter((l) => /^\| I\d+ /.test(l)).length, 7);
});

test('シードの分け方：1〜n を切れ目なく分ける（スレッドに分けても同じシードを回す）', () => {
  assert.deepEqual(sim.splitSeeds(10, 3), [{ seedFrom: 1, n: 4 }, { seedFrom: 5, n: 3 }, { seedFrom: 8, n: 3 }]);
  assert.deepEqual(sim.splitSeeds(2, 4), [{ seedFrom: 1, n: 1 }, { seedFrom: 2, n: 1 }]);
  assert.deepEqual(sim.splitSeeds(5, 1), [{ seedFrom: 1, n: 5 }]);
});

test('本物のエンジン：スレッドに分けて測った stats は、1つのスレッドで測った stats と同じ', async () => {
  const Dopa = loadEngine();
  const one = sim.measureStats(Dopa, 6);
  const many = await sim.measureStatsParallel(Dopa, 6, 3);
  assert.deepEqual(JSON.parse(JSON.stringify(many)), JSON.parse(JSON.stringify(one)));
  assert.equal(one.balanced.n, 6);
  assert.equal(one.popular.n, 6);
});

test('node tools/sim.mjs（本物のエンジン）：未測定0・測れない0、I1〜I7 の7つとも合格か不合格の判定が出る。最後の行は合格の数で、終了コードは 0 か 1。--only でも最後の行は全部で数える', () => {
  for (const args of [['--n', '10'], ['--n', '10', '--only', 'I2']]) {
    const r = spawnSync(process.execPath, [join(ROOT, 'tools', 'sim.mjs'), ...args], { encoding: 'utf8' });
    assert.ok(r.status === 0 || r.status === 1, `終了コードが 0 か 1 でない（${r.status}）\n${r.stdout}\n${r.stderr}`);
    const lines = r.stdout.trimEnd().split('\n');
    const last = lines[lines.length - 1];
    assert.match(last, /^結果: [0-7]\/7 合格$/, `最後の行に未測定の括弧が付いている、または形が違う：${last}`);
    assert.doesNotMatch(r.stdout, /未測定/);
    assert.doesNotMatch(r.stdout, /測れない/);
    assert.doesNotMatch(r.stdout, /測る途中で例外/);
    const tableRows = lines.filter((l) => /^\| I\d+ /.test(l));
    assert.deepEqual(tableRows.map((l) => l.match(/^\| (I\d+)/)[1]), args.includes('--only') ? ['I2'] : IDS);
    for (const l of tableRows) assert.match(l, /\| (合格|不合格) +\|$/);
    if (!args.includes('--only')) {
      const passed = tableRows.filter((l) => /\| 合格 +\|$/.test(l)).length;
      assert.equal(last, `結果: ${passed}/7 合格`);
      assert.equal(r.status, passed === 7 ? 0 : 1);
      if (passed < 7) assert.match(r.stdout, /^不合格の理由: /m);
    }
    // 参考は表の下で、最後の行より前
    const ref = lines.findIndex((l) => l.startsWith('## 参考'));
    assert.ok(ref > 0 && ref < lines.length - 1, '参考の見出しがない');
  }
});
