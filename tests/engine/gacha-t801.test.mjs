// 引く部品（T-801。企画書17.7、docs/api.md 13節、docs/backlog.md「T-801 の完了条件」）。まだゲームにはつながない。
// (1) 割合が config の重さどおり（1万回、±2ポイント）　(2) 確定・倍率・直前と同じものが出ない・空の珍しさ
// (3) まとめて引く　(4) 天井　(5) 画面の % の合計が100　(6) 同じシードなら同じ・書き換えない

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const G = Dopa.gacha;
const C = structuredClone(Dopa.config.gacha);
const R = C.rarities;
const N = 10000;
const plain = (v) => JSON.parse(JSON.stringify(v));
const rngOf = (seed) => Dopa.rng.create(seed);
const total = (list) => list.reduce((a, b) => a + b, 0);
const isSure = (x) => x.rarity === 'SR' || x.rarity === 'SSR'; // 「SR 以上」。config から読まない

// 珍しさごとに counts 人の候補
const poolOf = (counts) => R.flatMap((rarity, k) => Array.from({ length: counts[k] }, (_, i) => ({ id: `${rarity}${i}`, rarity })));
const POOL = poolOf([22, 14, 8, 6]);

// times 回引いて、キーごとの割合（%）
function shares(times, pick, keyOf) {
  const out = {};
  for (let i = 0; i < times; i += 1) {
    const key = keyOf(pick(i));
    out[key] = (out[key] || 0) + 100 / times;
  }
  return out;
}
function near(got, want, label) {
  for (const key of new Set([...Object.keys(got), ...Object.keys(want)])) {
    const [g, w] = [got[key] || 0, want[key] || 0];
    if (w === 0) assert.equal(g, 0, `${label}：${key} は出ないはず`);
    assert.ok(Math.abs(g - w) <= 2, `${label}：${key} は ${w.toFixed(1)}% のはずが ${g.toFixed(1)}%`);
  }
}
const byRarity = (weights) => Object.fromEntries(R.map((r, k) => [r, (weights[k] * 100) / total(weights)]));

test('(形) config.gacha：珍しさは弱い順に N・R・SR・SSR。重さはどれも4つで、強いほど出にくい', () => {
  assert.deepEqual(R, ['N', 'R', 'SR', 'SSR']);
  assert.deepEqual(Object.keys(C.odds).sort(), ['guest', 'host', 'singer', 'stage']);
  for (const w of [...Object.values(C.odds), C.wheel]) {
    assert.equal(w.length, 4);
    w.forEach((v, k) => assert.ok(v > 0 && (k === 0 || v < w[k - 1])));
  }
  assert.deepEqual(C.pity, { times: 5, floor: 'SR' }); // 企画書17.7「5回引き直すうちに SR 以上が必ず1回」
});

test('(1) 珍しさを引く：司会・歌手・演出・ゲストとも、1万回の割合が config の重さどおり', () => {
  for (const kind of Object.keys(C.odds)) {
    const rng = rngOf(`rarity-${kind}`);
    near(shares(N, () => G.draw(rng, kind, POOL), (x) => x.rarity), byRarity(C.odds[kind]), kind);
  }
});

test('(1) 候補から1つ引く：同じ珍しさの中では weightOf の割合。weightOf 0 は出ない', () => {
  const list = poolOf([4, 0, 0, 0]);
  const weights = { N0: 1, N1: 2, N2: 5, N3: 0 };
  const rng = rngOf('inside');
  near(shares(N, () => G.draw(rng, 'singer', list, { weightOf: (x) => weights[x.id] }), (x) => x.id), { N0: 12.5, N1: 25, N2: 62.5, N3: 0 }, '重さつき');
  near(shares(N, () => G.draw(rng, 'singer', list), (x) => x.id), { N0: 25, N1: 25, N2: 25, N3: 25 }, '重さなし');
});

const OPTIONS = ['R', 'R', 'SR', 'N', 'SSR', 'SR'].map((rarity, i) => ({ id: `p${i}`, rarity }));
const wheelWant = (not) => {
  const w = OPTIONS.map((x) => (x.id === not ? 0 : C.wheel[R.indexOf(x.rarity)]));
  return Object.fromEntries(OPTIONS.map((x, i) => [x.id, (w[i] * 100) / total(w)]));
};
test('(1) ルーレットの1つを引く：1万回の割合が幅どおり。引き直しでは直前と同じものが出ず、残りの幅の割合のまま', () => {
  const rng = rngOf('wheel');
  near(shares(N, () => G.wheelPick(rng, OPTIONS), (x) => x.id), wheelWant(null), 'ルーレット');
  for (const { id } of OPTIONS) near(shares(N, () => G.wheelPick(rng, OPTIONS, [id]), (x) => x.id), wheelWant(id), `${id} の引き直し`);
  assert.equal(G.wheelPick(rng, OPTIONS.slice(0, 1), ['p0']), null);
});

test('(2) 確定（floor）と倍率（times）：下の珍しさは出ず、残りは重さの割合のまま', () => {
  const rng = rngOf('floor');
  const [n, r, sr, ssr] = C.odds.singer;
  const cases = [
    [{ floor: 'SR' }, [0, 0, sr, ssr]],
    [{ floor: 'SSR' }, [0, 0, 0, ssr]],
    [{ times: { SSR: 4 } }, [n, r, sr, ssr * 4]],
    [{ floor: 'R', times: { SSR: 4 } }, [0, r, sr, ssr * 4]],
  ];
  for (const [opts, want] of cases) {
    near(shares(N, () => G.draw(rng, 'singer', POOL, opts), (x) => x.rarity), byRarity(want), JSON.stringify(opts));
    assert.deepEqual(plain(G.rates('singer', POOL, opts)), want); // 画面に出す確率のもとが、引いた割合と同じ重さ
  }
});

test('(2) 直前と同じものは出ない（not）：1万回、前のものを除いて引き続けても、続けて同じものが出ない', () => {
  const rng = rngOf('not');
  const list = poolOf([2, 1, 1, 1]);
  let last = G.draw(rng, 'host', list);
  for (let i = 0; i < N; i += 1) {
    const now = G.draw(rng, 'host', list, { not: [last.id] });
    assert.notEqual(now.id, last.id);
    last = now;
  }
});

test('(2) 候補が空の珍しさは、残りの珍しさへ重さの割合のまま割りふる', () => {
  const [n, r, sr, ssr] = C.odds.singer;
  const rng = rngOf('empty');
  const cases = [
    [poolOf([22, 0, 8, 6]), {}, [n, 0, sr, ssr]],
    [poolOf([22, 14, 8, 0]), {}, [n, r, sr, 0]],
    [poolOf([22, 14, 1, 6]), { not: ['SR0'] }, [n, r, 0, ssr]], // 出し尽くした
    [poolOf([22, 14, 0, 6]), { floor: 'SR' }, [0, 0, 0, ssr]],
    [poolOf([22, 14, 0, 0]), { floor: 'SSR' }, [0, r, 0, 0]], // 確定の珍しさも尽きたら、出せるいちばん近い下の珍しさ
  ];
  for (const [list, opts, want] of cases) {
    near(shares(N, () => G.draw(rng, 'singer', list, opts), (x) => x.rarity), byRarity(want), JSON.stringify(want));
  }
  const before = rng.save();
  assert.equal(G.draw(rng, 'singer', poolOf([1, 0, 0, 0]), { not: ['N0'] }), null);
  assert.equal(G.draw(rng, 'singer', []), null);
  assert.equal(rng.save(), before); // 引けないときは乱数を進めない
});

test('(3) まとめて8つ：同じものが出ず、枠ごとの確定を守り、SR 以上が必ず1つある（なければ最後の枠だけ引き直す）', () => {
  const none = Array(8).fill(null);
  let fixed = 0;
  for (let seed = 0; seed < 3000; seed += 1) {
    const got = G.drawSet(rngOf(seed), 'singer', POOL, none, {}, 7);
    assert.equal(new Set(got.map((x) => x.id)).size, 8);
    assert.ok(got.some(isSure));
    const raw = G.drawSet(rngOf(seed), 'singer', POOL, none); // 確定なしの同じシード
    if (raw.some(isSure)) assert.deepEqual(plain(got), plain(raw));
    else {
      fixed += 1;
      assert.deepEqual(plain(got.slice(0, 7)), plain(raw.slice(0, 7)));
      assert.ok(isSure(got[7]));
    }
  }
  assert.ok(fixed > 300, `確定が働いたのは ${fixed} 回`); // 0.8^8 ≒ 17%
  for (let seed = 0; seed < 300; seed += 1) {
    const got = G.drawSet(rngOf(seed), 'singer', POOL, ['SR', 'SR', null, null, null, null, null, 'SSR'], { not: ['SSR0'] }, 7);
    assert.ok(isSure(got[0]) && isSure(got[1]) && got[7].rarity === 'SSR' && !got.some((x) => x.id === 'SSR0'));
  }
});

// SR 以上がまず出ない重さ（天井でしか出ない）のエンジン
function stingy() {
  const D = loadEngine();
  D.config.gacha.odds.singer = [1e9, 1e9, 1, 1];
  return D;
}

test('(4) 天井：SR 以上の出ない引き直しが続いたら、pity 回目は必ず SR 以上。その前には確定しない', () => {
  const D = stingy();
  const rng = D.rng.create('pity');
  let pity = 0;
  for (let i = 1; i <= 2000; i += 1) {
    assert.equal(D.gacha.pityLeft(pity), 5 - ((i - 1) % 5)); // 残りの回数の表示
    const out = D.gacha.redraw(rng, 'singer', POOL, {}, pity);
    assert.equal(isSure(out.item), i % 5 === 0, `${i} 回目`);
    pity = out.pity;
  }
});

test('(4) 天井：途中で SR 以上が出たら、そこから数え直す', () => {
  const D = stingy();
  const rng = D.rng.create('reset');
  for (let hit = 1; hit <= 4; hit += 1) {
    let pity = 0;
    for (let i = 1; i < hit; i += 1) pity = D.gacha.redraw(rng, 'singer', POOL, {}, pity).pity;
    assert.equal(pity, hit - 1);
    const lucky = D.gacha.redraw(rng, 'singer', POOL, { floor: 'SR' }, pity); // hit 回目に、天井でなく出た
    assert.ok(isSure(lucky.item));
    assert.equal(lucky.pity, 0);
    pity = lucky.pity;
    const after = [];
    for (let i = 1; i <= 5; i += 1) {
      const out = D.gacha.redraw(rng, 'singer', POOL, {}, pity);
      after.push(isSure(out.item));
      pity = out.pity;
    }
    assert.deepEqual(after, [false, false, false, false, true], `${hit} 回目に出たあと`);
  }
});

test('(4) 天井：いまの重さで1万回引き直しても、出ない引き直しは4回までしか続かない。ほかの確定（SSR）は弱めない', () => {
  const rng = rngOf('pity-now');
  let pity = 0;
  let dry = 0;
  let longest = 0;
  let early = 0;
  for (let i = 0; i < N; i += 1) {
    const { item, pity: next } = G.redraw(rng, 'singer', POOL, {}, pity);
    if (isSure(item) && dry < 4) early += 1;
    dry = isSure(item) ? 0 : dry + 1;
    longest = Math.max(longest, dry);
    assert.equal(next, dry);
    pity = next;
  }
  assert.equal(longest, 4);
  assert.ok(early > 0);
  assert.equal(G.pityFloor(0, 'SSR'), 'SSR');
  assert.equal(G.pityFloor(4, 'SSR'), 'SSR');
  assert.equal(G.pityFloor(4, 'R'), 'SR');
  assert.equal(G.pityFloor(3, 'R'), 'R');
  assert.deepEqual(plain(G.redraw(rng, 'singer', [], {}, 3)), { item: null, pity: 3 });
});

test('(5) 画面に出す %：どんな重さでも整数で合計100。もとの割合との差は1未満。重さ0は0%', () => {
  const rng = rngOf('percents');
  const cases = [C.wheel, ...Object.values(C.odds), G.wheelRates(OPTIONS), G.wheelRates(OPTIONS, ['p3']), [1, 1, 1], [1, 1, 1, 1, 1, 1], [0, 0, 15, 5], [0, 7, 0]];
  for (let i = 0; i < 2000; i += 1) cases.push(Array.from({ length: 1 + rng.int(9) }, () => (rng.chance(0.2) ? 0 : rng.float(0.01, 50))));
  for (const w of cases) {
    const got = G.percents(w);
    if (total(w) === 0) assert.equal(total(got), 0);
    else assert.equal(total(got), 100, JSON.stringify(w));
    got.forEach((p, i) => {
      assert.ok(Number.isInteger(p));
      if (w[i] === 0) assert.equal(p, 0);
      else assert.ok(Math.abs(p - (w[i] * 100) / total(w)) < 1);
    });
  }
  assert.deepEqual(plain(G.percents(C.odds.singer)), C.odds.singer); // 合計100の重さはそのまま
});

test('(6) 同じシードなら同じ結果。渡した候補・opts と config を書き換えない', () => {
  const freeze = (x) => {
    if (x && typeof x === 'object') Object.values(x).forEach(freeze);
    return Object.freeze(x);
  };
  const D = loadEngine();
  const before = JSON.stringify(D.config);
  freeze(D.config.gacha);
  const list = freeze(structuredClone(POOL));
  const options = freeze(structuredClone(OPTIONS));
  const opts = freeze({ floor: 'R', times: { SSR: 4 }, not: ['R0', 'SR1'] });
  const floors = freeze(['SR', null, null, null, null, null, null, null]);
  const run = (seed) => {
    const rng = D.rng.create(seed);
    const out = [
      D.gacha.draw(rng, 'singer', list, opts), D.gacha.drawSet(rng, 'singer', list, floors, opts, 7), D.gacha.redraw(rng, 'singer', list, opts, 4),
      D.gacha.wheelPick(rng, options, opts.not), D.gacha.wheelRates(options, opts.not), D.gacha.rates('host', list, opts), D.gacha.percents(D.config.gacha.wheel),
    ];
    return JSON.stringify([out, rng.save()]);
  };
  const seen = new Set();
  for (let seed = 1; seed <= 50; seed += 1) {
    assert.equal(run(seed), run(seed));
    seen.add(run(seed));
  }
  assert.equal(seen.size, 50);
  assert.equal(JSON.stringify(D.config), before);
});
