'use strict';
// config.js の形のテスト。数値はすべて config に置く（CLAUDE.md）。ここでは形と整合だけを見る。

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadConfig } = require('../helpers/engine.js');

const config = loadConfig();

test('役の確率の合計は1', () => {
  const sum = config.reel.tiers.reduce((a, t) => a + t.prob, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9, `合計 ${sum}`);
});

test('役は伸びの小さい順に並び、伸びの幅は min ≤ max', () => {
  let last = -1;
  for (const t of config.reel.tiers) {
    assert.ok(t.growth[0] <= t.growth[1], t.key);
    assert.ok(t.growth[0] >= last, `${t.key} が前の役より小さい`);
    last = t.growth[0];
  }
  assert.ok(config.reel.tiers.some((t) => t.key === config.reel.hugeTierFrom));
});

test('ランクは S から G まで、min の大きい順', () => {
  assert.deepEqual(config.ranks.map((r) => r.rank), ['S', 'A', 'B', 'C', 'D', 'E', 'F', 'G']);
  for (let i = 1; i < config.ranks.length; i += 1) assert.ok(config.ranks[i].min < config.ranks[i - 1].min);
  assert.equal(config.ranks[config.ranks.length - 1].min, 0);
});

test('能力の key が重ならず、abilityKeys と同じ並び', () => {
  assert.deepEqual(config.abilityKeys, config.abilities.map((a) => a.key));
  assert.equal(new Set(config.abilityKeys).size, config.abilityKeys.length);
});

test('モードの最初は通常', () => {
  assert.equal(config.modes[0].key, 'normal');
});
