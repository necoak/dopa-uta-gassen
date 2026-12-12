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

// ===========================================================================
// ドパ歌の節（T-004）。期待するキーとラベルは docs/api.md 3節「名前の約束」の表から写す
// （config から読まない。config と api.md が食い違ったら、ここが落ちて知らせる）。
// ===========================================================================

// docs/api.md 3節の表の並び。ジャンルは「企画書の例。M1 で増減してよい」なので、増減したらここも直す
const NAMES = {
  teams: [['shu', '朱組'], ['gin', '銀組']],
  seasons: [['spring', '春'], ['summer', '夏'], ['autumn', '秋']],
  generations: [['g10', '10代'], ['g20', '20代'], ['g30', '30代'], ['g40', '40代'], ['g50', '50代'], ['g60', '60代'], ['g70', '70代']],
  stages: [['rookie', '初出場'], ['regular', '常連'], ['legend', '大御所']],
  genres: [
    ['enka', '演歌'], ['idol', 'アイドル'], ['band', 'バンド'], ['pop', 'ソロのポップス'],
    ['ssw', 'シンガーソングライター'], ['veteran', '大御所'], ['netNew', 'ネットで話題の新人'],
  ],
  troubleLevels: [['none', 'なし'], ['light', '軽いトラブル'], ['heavy', '重いトラブル（降板）']],
  troubleKinds: [['tabloid', '週刊誌の報道'], ['agency', '事務所とのトラブル'], ['health', '体調不良'], ['throat', '喉の不調']],
  grades: [['flop', '失敗'], ['normal', '普通'], ['good', '好演'], ['great', '名演'], ['legend', '伝説の名演']],
  verdicts: [['continue', '続投'], ['warned', '目標に届かず（あと1年）'], ['fired', '更迭']],
  endings: [['fired', '更迭'], ['retired', '勇退']],
};

function listOf(name) {
  if (name === 'troubleLevels') return config.trouble.levels;
  if (name === 'troubleKinds') return config.trouble.kinds;
  return config[name];
}

for (const [name, expected] of Object.entries(NAMES)) {
  test(`ドパ歌：${name} のキーとラベルは docs/api.md 3節と同じ並び`, () => {
    const list = listOf(name);
    assert.ok(Array.isArray(list), `${name} が配列でない`);
    assert.deepEqual(list.map((x) => [x.key, x.label]), expected);
  });

  test(`ドパ歌：${name} のキーが重ならず、ラベルが空でない`, () => {
    const list = listOf(name);
    assert.equal(new Set(list.map((x) => x.key)).size, list.length);
    for (const x of list) assert.ok(typeof x.label === 'string' && x.label.length > 0, x.key);
  });
}

test('ドパ歌：組は2つ、季節は3つ、世代は7つ', () => {
  assert.equal(config.teams.length, 2);
  assert.equal(config.seasons.length, 3);
  assert.equal(config.generations.length, 7);
});

test('ドパ歌：季節のスピンの役はキーが重ならず、ラベルがある', () => {
  assert.ok(config.seasonRoles.length > 0);
  assert.equal(new Set(config.seasonRoles.map((r) => r.key)).size, config.seasonRoles.length);
  for (const r of config.seasonRoles) assert.ok(typeof r.label === 'string' && r.label.length > 0, r.key);
});

test('ドパ歌：確率を置いたところは、どれも 0〜1 で合計1', () => {
  const lists = {
    seasonRoles: config.seasonRoles,
    'trouble.levels': config.trouble.levels,
    'trouble.kinds': config.trouble.kinds,
    grades: config.grades,
  };
  for (const [name, list] of Object.entries(lists)) {
    for (const x of list) assert.ok(x.prob >= 0 && x.prob <= 1, `${name}.${x.key} の prob ${x.prob}`);
    const sum = list.reduce((a, x) => a + x.prob, 0);
    assert.ok(Math.abs(sum - 1) < 1e-9, `${name} の合計 ${sum}`);
  }
});

test('ドパ歌：歌手の格は初出場が出場0回から始まり、境目の出場回数が増える順', () => {
  assert.equal(config.stages[0].minAppearances, 0);
  for (let i = 1; i < config.stages.length; i += 1) {
    assert.ok(Number.isInteger(config.stages[i].minAppearances));
    assert.ok(config.stages[i].minAppearances > config.stages[i - 1].minAppearances, config.stages[i].key);
  }
});

test('ドパ歌：軽いトラブルの話題性の幅は min ≤ max', () => {
  const [lo, hi] = config.trouble.lightBuzzDelta;
  assert.ok(Number.isFinite(lo) && Number.isFinite(hi) && lo <= hi);
});

test('ドパ歌：出場者は各組6組（企画書「MVPのスコープ」）で、予算は正の数', () => {
  assert.equal(config.cast.perTeam, 6);
  assert.ok(config.cast.budget > 0);
});

test('ドパ歌：1年のスピンは3回で、季節の数と同じ', () => {
  assert.equal(config.year.seasonSpins, 3);
  assert.equal(config.year.seasonSpins, config.seasons.length);
});

test('ドパ歌：プロデューサーは2年続けて下回ると更迭。目標と勇退の条件は数で置かれている', () => {
  const p = config.producer;
  assert.equal(p.missLimit, 2);
  assert.ok(p.targetStart > 0 && p.targetStart < 100, `targetStart ${p.targetStart}`);
  assert.ok(p.targetStep >= 0, `targetStep ${p.targetStep}`);
  assert.ok(Number.isInteger(p.retireMinYears) && p.retireMinYears >= 1);
  assert.equal(typeof p.retireNeedsBest, 'boolean');
  assert.ok(Number.isInteger(config.rating.decimals) && config.rating.decimals >= 0);
});

test('ドパ歌：演出の秒数は docs/api.md 4.1節の止まる操作ごとに正の数で置かれている', () => {
  const ops = ['spin', 'autoCast', 'confirmCast', 'drawTrouble', 'shrink', 'startShow', 'perform', 'result'];
  assert.deepEqual(Object.keys(config.timing), ops);
  for (const op of ops) assert.ok(config.timing[op] > 0, `${op}=${config.timing[op]}`);
});

test('ドパ歌：sim の打ち切りの年数は1以上の整数', () => {
  assert.ok(Number.isInteger(config.sim.yearCap) && config.sim.yearCap >= 1);
});

test('ドパ歌の節を足しても、見本のゲームの値は残っている（M1・M2 まで見本が動く）', () => {
  for (const key of ['abilities', 'abilityKeys', 'ranks', 'player', 'reel', 'game', 'modes']) {
    assert.ok(config[key] !== undefined, `${key} がない`);
  }
});
