// 不変条件の目標の数が、企画書の表と数値まで同じか（宿題 H-003 の (3)。T-815 で M8 の表に）。
// 企画書12節「バランス設計」の表の「目標」の列を読み、数にして、tools/sim.mjs の GOALS と比べる。
// あわせて、sim.mjs の判定（INVARIANTS[].ok）の境目が GOALS の数であること（端は合格、すぐ外は不合格）と、
// 条件の言葉に入っている数（5年以上・最短の2年・10枚以上）が、Dopa.sim.stats が数えるときに読む config の数と同じことを見る。
// 目標の言い方が下の読み方に当たらない形に変わったら、このテストは落ちる（読み方を足してから、数を照らす）。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { loadConfig, ROOT } = require('../helpers/engine.js');
const sim = await import(new URL('../../tools/sim.mjs', import.meta.url).href);

const fix = (x) => Number(x.toFixed(6));

// 企画書の表の行：[{ id, condition, target }]
function designRows() {
  const design = readFileSync(join(ROOT, 'docs', 'game-design.md'), 'utf8');
  const start = design.search(/\n## (?:\d+\. )?バランス設計\n/);
  const end = design.indexOf('\n## ', start + 1);
  return [...design.slice(start, end).matchAll(/^\| (I\d+) \| ([^|]+) \| ([^|]+) \|$/gm)].map((m) => ({ id: m[1], condition: m[2].trim(), target: m[3].trim() }));
}

// 目標の言葉を数にする（sim.mjs の GOALS と同じ形。率は ÷100、分は ×60 秒）
function parseTarget(text) {
  let m = text.match(/^(\d+(?:\.\d+)?)〜(\d+(?:\.\d+)?)%$/);
  if (m) return { min: fix(Number(m[1]) / 100), max: fix(Number(m[2]) / 100) };
  m = text.match(/^(\d+(?:\.\d+)?)%以上$/);
  if (m) return { min: fix(Number(m[1]) / 100) };
  m = text.match(/^(\d+(?:\.\d+)?)%以下$/);
  if (m) return { max: fix(Number(m[1]) / 100) };
  m = text.match(/^(\d+(?:\.\d+)?)分以内$/);
  if (m) return { max: fix(Number(m[1]) * 60) };
  // I1・I3：前者が N ポイント以上高い（5年以上続く人の割合の差。% どうしの引き算）
  m = text.match(/^前者が(\d+(?:\.\d+)?)ポイント以上高い$/);
  if (m) return { min: fix(Number(m[1])) };
  return null;
}

test('企画書の不変条件の表の目標の数と、tools/sim.mjs の GOALS（判定の境目）が同じ', () => {
  const rows = designRows();
  assert.deepEqual(rows.map((r) => r.id), ['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'I7']);
  assert.deepEqual(Object.keys(sim.GOALS), rows.map((r) => r.id), 'GOALS の番号が企画書の表と違う');
  for (const r of rows) {
    const want = parseTarget(r.target);
    assert.ok(want, `${r.id} の目標「${r.target}」を数にできない（読み方を足す）`);
    const got = Object.fromEntries(Object.entries(sim.GOALS[r.id]).map(([k, v]) => [k, fix(v)]));
    assert.deepEqual(got, want, `${r.id} の目標の数が企画書（${r.target}）と違う`);
  }
});

test('sim.mjs の判定（ok）の境目は GOALS の数で、端を含む', () => {
  const eps = 1e-6;
  for (const inv of sim.INVARIANTS) {
    const g = sim.GOALS[inv.id];
    assert.ok(g, `${inv.id} の GOALS がない`);
    if (g.min !== undefined) {
      assert.equal(inv.ok(g.min), true, `${inv.id}：下の端 ${g.min} が合格でない`);
      assert.equal(inv.ok(g.min - eps), false, `${inv.id}：下の端のすぐ下が不合格でない`);
    }
    if (g.max !== undefined) {
      assert.equal(inv.ok(g.max), true, `${inv.id}：上の端 ${g.max} が合格でない`);
      assert.equal(inv.ok(g.max + eps), false, `${inv.id}：上の端のすぐ上が不合格でない`);
    }
    // 数でないものは不合格
    assert.equal(inv.ok(NaN), false);
    assert.equal(inv.ok(undefined), false);
  }
});

test('条件の言葉の数は、stats が読む config の数と同じ：I1・I3・I4 の「5年以上」は sim.surviveYears、I6 の「最短の2年」は producer.missLimit、I7 の「10枚以上」は sim.ticketsOver', () => {
  const { sim: c, producer } = loadConfig();
  const rows = designRows();
  for (const [id, re, want] of [
    ['I1', /(\d+)年以上/, c.surviveYears],
    ['I3', /(\d+)年以上/, c.surviveYears],
    ['I4', /(\d+)年以上/, c.surviveYears],
    ['I6', /最短の(\d+)年/, producer.missLimit],
    ['I7', /(\d+)枚以上/, c.ticketsOver],
  ]) {
    const { condition } = rows.find((r) => r.id === id);
    const m = condition.match(re);
    assert.ok(m, `${id} の条件から数が読めない：${condition}`);
    assert.equal(want, Number(m[1]), id);
  }
});
