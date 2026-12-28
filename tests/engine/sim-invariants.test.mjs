// tools/sim.mjs の不変条件の判定（T-006・宿題 H-002。docs/api.md 9.5節「tools/sim.mjs の出力の約束」、D-007）。
// 分かれ目：入口（Dopa.sim.playRun）がない → 未測定／入口があって値が欠ける → 不合格／全部そろって目標の中 → 合格。
// 偽のエンジンを evaluate に渡して確かめる。最後に、本物のエンジンで node tools/sim.mjs を動かして出力と終了コードを見る
// （未測定0・測れない0で、7つとも判定が出ることを見る。合否そのものは、値で決まるのでここでは見ない）。T-815 で、M8 の不変条件と3つの遊び方に作り直した。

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

// 目標の中に入る stats（遊び方ごと）
function goodStats() {
  return {
    none: { n: 10, survive5Rate: 0.1, yearSecondsMax: 90 },
    spend: { n: 10, survive5Rate: 0.25, yearSecondsMax: 110 },
    save: { n: 10, survive5Rate: 0.4, decidedAtLastRate: 0.35, yearSecondsMax: 120, firedFastRate: 0.1, ticketsBadRate: 0.4, margin: { survive5Rate: 0.03, decidedAtLastRate: 0.02 } },
  };
}

// 入口のある偽のエンジン。many に渡された引数を記録し、stats は遊び方ごとに決めた値を返す
function fakeEngine(byPlay) {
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
        stats: (rows) => byPlay[rows[0].policy],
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
  for (const Dopa of [realWithoutEntry(), {}, { sim: {} }, { sim: { many: () => [], stats: () => goodStats().none } }]) {
    const ev = sim.evaluate(Dopa, { n: 10 });
    assert.deepEqual(ev.results.map((r) => r.id), IDS);
    for (const r of ev.results) {
      assert.equal(r.verdict, '未測定', r.id);
      assert.match(r.actual, /Dopa\.sim\.playRun がない/, `${r.id} の表に理由がない`);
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
  // 測るのは通常モードで、遊び方は Dopa.sim.plays の3つ。同じシードの並びで比べる
  assert.deepEqual(calls.map((c) => [c.mode, c.policy, c.n, c.seedFrom]), [
    ['normal', 'none', 10, 1],
    ['normal', 'spend', 10, 1],
    ['normal', 'save', 10, 1],
  ]);
  assert.deepEqual([...loadEngine().sim.plays], sim.PLAYS);
});

test('入口があって値が欠ける → その不変条件は不合格（未測定にしない）。欠けた値の名前を表に出す', () => {
  const cases = [
    ['I1', (s) => delete s.none.survive5Rate, /none の stats\.survive5Rate がない/],
    ['I2', (s) => (s.save.decidedAtLastRate = undefined), /save の stats\.decidedAtLastRate がない/],
    ['I3', (s) => (s.spend.survive5Rate = NaN), /spend の stats\.survive5Rate がない/],
    ['I1 I3 I4', (s) => delete s.save.survive5Rate, /save の stats\.survive5Rate がない/],
    ['I5', (s) => (s.spend.yearSecondsMax = '110'), /spend の stats\.yearSecondsMax がない/],
    ['I6', (s) => delete s.save.firedFastRate, /save の stats\.firedFastRate がない/],
    ['I7', (s) => (s.save.ticketsBadRate = null), /save の stats\.ticketsBadRate がない/],
  ];
  for (const [broken, breakIt, message] of cases) {
    const ids = broken.split(' ');
    const stats = goodStats();
    breakIt(stats);
    const ev = sim.evaluate(fakeEngine(stats).Dopa, { n: 10 });
    const want = Object.fromEntries(IDS.map((x) => [x, ids.includes(x) ? '不合格' : '合格']));
    assert.deepEqual(verdicts(ev), want, `${broken} を欠けさせたとき`);
    for (const id of ids) assert.match(ev.results.find((r) => r.id === id).actual, message);
    const s = sim.summarize(ev.results);
    assert.equal(s.line, `結果: ${7 - ids.length}/7 合格`);
    assert.equal(s.exitCode, 1);
  }
  // stats が古い見本の形（I1〜I7 の値が1つもない）でも、全部不合格で、未測定にはならない
  const old = { clearRate: 0.3, totalMean: 100, spinsMin: 10, spinsMax: 10, unfinished: 0 };
  const ev = sim.evaluate(fakeEngine({ none: old, spend: old, save: old }).Dopa, { n: 10 });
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
  const save = (id, key, value) => one(id, (s) => (s.save[key] = value));
  // I1 使い分ける人の 5年以上続く割合が、引き直さない人より20ポイント以上高い（引き算の端数で落とさない：0.3 − 0.1 など）
  for (const [a, b, want] of [[0.4, 0.2, '合格'], [0.3, 0.1, '合格'], [0.8, 0.6, '合格'], [0.4, 0.201, '不合格'], [0.4, 0.4, '不合格'], [0.4, 0.7, '不合格']]) {
    assert.equal(one('I1', (s) => {
      s.save.survive5Rate = a;
      s.none.survive5Rate = b;
    }), want, `I1 ${a} − ${b}`);
  }
  // I1 はすぐ使い切る人の値を、I3 は引き直さない人の値を見ない
  assert.equal(one('I1', (s) => (s.spend.survive5Rate = 0.9)), '合格');
  assert.equal(one('I3', (s) => (s.none.survive5Rate = 0.9)), '合格');
  // I2 30%以上
  assert.equal(save('I2', 'decidedAtLastRate', 0.3), '合格');
  assert.equal(save('I2', 'decidedAtLastRate', 0.29), '不合格');
  // I3 すぐ使い切る人より10ポイント以上高い
  for (const [a, b, want] of [[0.4, 0.3, '合格'], [0.8, 0.7, '合格'], [0.4, 0.301, '不合格'], [0.4, 0.6, '不合格']]) {
    assert.equal(one('I3', (s) => {
      s.save.survive5Rate = a;
      s.spend.survive5Rate = b;
    }), want, `I3 ${a} − ${b}`);
  }
  // I4 30〜50%
  assert.equal(save('I4', 'survive5Rate', 0.3), '合格');
  assert.equal(save('I4', 'survive5Rate', 0.5), '合格');
  assert.equal(save('I4', 'survive5Rate', 0.29), '不合格');
  assert.equal(save('I4', 'survive5Rate', 0.51), '不合格');
  // I5 300秒以内。3つの遊び方の、いちばん長い年で測る
  assert.equal(save('I5', 'yearSecondsMax', 300), '合格');
  for (const play of sim.PLAYS) assert.equal(one('I5', (s) => (s[play].yearSecondsMax = 300.5)), '不合格', play);
  // I6 20%以下
  assert.equal(save('I6', 'firedFastRate', 0.2), '合格');
  assert.equal(save('I6', 'firedFastRate', 0.21), '不合格');
  // I7 50%以下
  assert.equal(save('I7', 'ticketsBadRate', 0.5), '合格');
  assert.equal(save('I7', 'ticketsBadRate', 0.51), '不合格');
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

test('参考の値は表の下に「参考」として、遊び方ごとの列で出て、最後の「結果:」の行の数と終了コードに入らない。欠けた値は「なし」', () => {
  const stats = goodStats();
  // 参考の値がどんな値でも、I1〜I7 が目標の中なら 7/7 合格
  for (const p of sim.PLAYS) Object.assign(stats[p], { promiseKeptRate: 0, redrawYearRate: 0.125, rankDist: { S: 0, A: 0, B: 0, C: 0, D: 1 }, tapsMean: 11, tapsMax: 14, yearsDist: { 2: 0.25, 5: 0.25, 9: 0.25, 12: 0.25 } });
  const ev = sim.evaluate(fakeEngine(stats).Dopa, { n: 10 });
  const out = sim.render(ev, { n: 10, only: null, elapsed: '0.0' });
  assert.equal(out.exitCode, 0);
  const lines = out.text.trimEnd().split('\n');
  assert.equal(lines[lines.length - 1], '結果: 7/7 合格');
  const ref = lines.findIndex((l) => l.startsWith('## 参考'));
  assert.ok(ref > 0, '参考の見出しがない');
  assert.ok(lines.findIndex((l) => /^\| I1 /.test(l)) < ref, '参考は不変条件の表の下');
  const cells = (label) => lines.find((l) => l.startsWith(`| ${label}`)).split('|').slice(2, -1).map((x) => x.trim());
  assert.deepEqual(cells('項目'), ['引き直さない（none）', 'すぐ使い切る（spend）', '使い分ける（save）']);
  assert.deepEqual(cells('5年以上続く人'), ['10.0%', '25.0%', '40.0% ±3.0']);
  assert.deepEqual(cells('1回以上引き直した年'), ['12.5%', '12.5%', '12.5%']);
  assert.equal(cells('1年の押す回数')[0], '11.0（14）');
  assert.equal(cells('続いた年数の分布')[0], '25/0/0/25/25/25%');
  assert.equal(cells('最終評価')[2], '0/0/0/0/100%');
  assert.deepEqual(cells('出た割合 歌手'), ['なし', 'なし', 'なし']);
  assert.deepEqual(cells('打ち切り'), ['なし', 'なし', 'なし']);
  // 揺れの幅は、不変条件の表にも出る（差は2つの幅を足し合わせたもの）
  const i4 = lines.find((l) => /^\| I4 /.test(l));
  assert.match(i4, /\| 40\.0% +\| ±3\.0 +\| 合格 +\|$/);
  // 参考の行は不変条件の表の行（| I数字 |）にならない
  assert.equal(lines.filter((l) => /^\| I\d+ /.test(l)).length, 7);
});

test('--set（setConfig）：場所は点でつなぎ、配列は番号か key・id で引く。この回の config だけが変わる。場所がない・種類がちがうときは例外', () => {
  const Dopa = loadEngine();
  const c = Dopa.config;
  const one = (text) => JSON.parse(JSON.stringify(sim.setConfig(Dopa, text)));
  assert.deepEqual(one('gacha.tickets.win=2'), { path: 'gacha.tickets.win', before: 1, after: 2 });
  assert.equal(c.gacha.tickets.win, 2);
  one('gacha.power.3 = 18.5');
  assert.equal(c.gacha.power[3], 18.5);
  one('gacha.power=[3,6,11,17]');
  assert.deepEqual([...c.gacha.power], [3, 6, 11, 17]);
  one('gacha.abilities.planner.effect.tickets=2');
  assert.equal(c.gacha.abilities.find((a) => a.key === 'planner').effect.tickets, 2);
  one('gacha.stages.flying.rules.0.value=4');
  assert.equal(c.gacha.stages.find((x) => x.id === 'flying').rules[0].value, 4);
  one('producer.retireNeedsBest=true');
  assert.equal(c.producer.retireNeedsBest, true);
  for (const bad of ['gacha.tickets.wim=2', 'gacha.abilities.nobody.effect.tickets=2', 'gacha.power.9=2', 'gacha.tickets.win.x=2', 'gacha.tickets.win=two', 'gacha.tickets.win=', 'gacha.power=3', 'gacha.tickets.win', '=2', 'toString=2']) {
    assert.throws(() => one(bad), /config|--set/, bad);
  }
  assert.equal(c.gacha.tickets.win, 2);
  assert.equal(loadEngine().config.gacha.tickets.win, 1, 'ほかの回の config は変わらない');
});

test('シードの分け方：1〜n を切れ目なく分ける（スレッドに分けても同じシードを回す）', () => {
  assert.deepEqual(sim.splitSeeds(10, 3), [{ seedFrom: 1, n: 4 }, { seedFrom: 5, n: 3 }, { seedFrom: 8, n: 3 }]);
  assert.deepEqual(sim.splitSeeds(2, 4), [{ seedFrom: 1, n: 1 }, { seedFrom: 2, n: 1 }]);
  assert.deepEqual(sim.splitSeeds(5, 1), [{ seedFrom: 1, n: 5 }]);
});

test('本物のエンジン：スレッドに分けて測った stats は、1つのスレッドで測った stats と同じ（--set の差し替えも、どのスレッドにも効く）', async () => {
  const run = async (sets) => {
    const Dopa = loadEngine();
    for (const text of sets) sim.setConfig(Dopa, text);
    const one = JSON.parse(JSON.stringify(sim.measureStats(Dopa, 6)));
    assert.deepEqual(JSON.parse(JSON.stringify(await sim.measureStatsParallel(Dopa, 6, 3, sets))), one);
    for (const play of sim.PLAYS) assert.equal(one[play].n, 6);
    return one;
  };
  const base = await run([]);
  const low = await run(['producer.targetStart=20']);
  assert.ok(low.none.yearsMean > base.none.yearsMean, '目標を下げると長く続く');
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
    // 参考は表の下で、最後の行より前。本物のエンジンでは、どの項目にも値がある
    const ref = lines.findIndex((l) => l.startsWith('## 参考'));
    assert.ok(ref > 0 && ref < lines.length - 1, '参考の見出しがない');
    assert.doesNotMatch(r.stdout, /なし/);
  }
});

test('node tools/sim.mjs --set：差し替えた値を頭に出す。打ち間違いは測らずに終了コード2', () => {
  const run = (...args) => spawnSync(process.execPath, [join(ROOT, 'tools', 'sim.mjs'), '--n', '10', ...args], { encoding: 'utf8' });
  const ok = run('--set', 'gacha.tickets.win=3', '--set=gacha.tickets.start=4');
  assert.ok(ok.status === 0 || ok.status === 1, ok.stderr);
  assert.match(ok.stdout, /^差し替え: gacha\.tickets\.win 1 → 3/m);
  assert.match(ok.stdout, /^差し替え: gacha\.tickets\.start 10 → 4/m);
  const bad = run('--set', 'gacha.tickets.wim=3');
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /gacha\.tickets\.wim/);
  assert.equal(run('--sett', 'x=1').status, 2);
});
