// longNames のテスト（T-204。D-048 (6)。docs/api.md 3節「longNames の決まり」）。(v7) create の longNames。
// M8 の T-802b で、view の書き足し (v1)〜(v6)（降板・打診・ニュース・ケチ進行の「決めたあとの残り」）は仕組みごと消した。
// 共通の完了条件 C6（view・actions は乱数を引かず、何度呼んでもあとの結果が変わらない）と C7（actions は断られない）も、longNames ありとなしで見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));

// テストの中だけで使う、決まった並びの乱数（エンジンの乱数とは別）
function lcg(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// (v7) create の longNames
// ---------------------------------------------------------------------------

// config.names の部品で作れる名前をすべて（テストの中で作る。エンジンの関数を使わない）
function allPartNames() {
  const n = config.names;
  const out = new Set();
  for (const pool of Object.values(n.solo)) {
    for (const f of pool.family) for (const g of pool.given) out.add(`${f}${/^[㐀-鿿]/.test(g) ? n.space : ''}${g}`);
  }
  for (const pt of n.group.patterns) for (const h of n.group.head) for (const t of n.group.tail) out.add(pt.replace('{h}', h).replace('{t}', t));
  return out;
}
const PARTS = allPartNames();
const len = (name) => Array.from(name).length;
const withoutNames = (s) => {
  const t = plain(s);
  for (const x of t.singers) delete x.name;
  return t;
};

test('(v7) longNames：同じシードなら名前のほかの state（数値・相性・個人差・rng・並び）は longNames なしと同じで、キーも同じ。名前はどれも短くならない', () => {
  const maxLen = Math.max(...[...PARTS].map(len));
  let longer = 0;
  for (let seed = 1; seed <= 2000; seed += 1) {
    const a = U.create({ seed });
    const b = U.create({ seed, longNames: true });
    assert.deepEqual(withoutNames(b), withoutNames(a), `seed ${seed}`);
    assert.deepEqual(Object.keys(b), Object.keys(a));
    assert.equal(b.rng, a.rng, '本流の乱数は同じだけ引く');
    const names = b.singers.map((x) => x.name);
    assert.equal(new Set(names).size, names.length, `seed ${seed}：顔ぶれの中で重ならない`);
    b.singers.forEach((x, i) => {
      assert.ok(PARTS.has(x.name), `seed ${seed}：${x.name} は部品で作れる名前`);
      assert.ok(len(x.name) >= len(a.singers[i].name), `seed ${seed}：${x.name} が ${a.singers[i].name} より短い`);
      if (len(x.name) > len(a.singers[i].name)) longer += 1;
    });
    if (seed <= 50) assert.equal(Math.max(...names.map(len)), maxLen, 'いちばん長い名前が入る');
  }
  assert.ok(longer > 2000 * 10, `長くなった歌手 ${longer}`);
  // 省けば false（ふつうの名前）。longNames: false も同じ
  assert.deepEqual(plain(U.create({ seed: 3, longNames: false })), plain(U.create({ seed: 3 })));
});

test('(v7) longNames：同じ操作の並びなら、名前のほかは longNames なしと同じ結果（1年目の終わりまで。名前の入る文を除く）', () => {
  // デビューする歌手の名前が、長くした名前とたまたま重なるシードは使えない（引き直すので、同じ名前の流れから引く持ち味もずれる。T-617 から。60シードに2つ。いまは 2 と 10）
  for (const seed of [1, 3, 4]) {
    let a = U.create({ seed });
    let b = U.create({ seed, longNames: true });
    for (let i = 0; i < 4000 && a.year === 1; i += 1) {
      const act = U.actions(a)[0];
      assert.deepEqual(plain(U.actions(b)[0]), plain(act));
      a = U.apply(a, act).state;
      b = U.apply(b, act).state;
      assert.equal(b.rng, a.rng);
      assert.equal(b.phase, a.phase);
      assert.equal(b.day, a.day);
      assert.deepEqual(withoutNames(b).singers, withoutNames(a).singers);
    }
    assert.equal(a.year, 2);
    // 年をまたいでデビューする歌手（4節 nextYear の (5)）の名前は、ふつうの引き方のまま
    const debutA = a.singers.filter((x) => !U.create({ seed }).singers.some((y) => y.id === x.id));
    const debutB = b.singers.filter((x) => !U.create({ seed }).singers.some((y) => y.id === x.id));
    assert.deepEqual(debutB.map((x) => x.name), debutA.map((x) => x.name));
  }
});

// ---------------------------------------------------------------------------
// C6・C7：足した項目について
// ---------------------------------------------------------------------------

test('C6・C7：どの phase でも、view・actions を何度呼んでも state（rng）とあとの結果が変わらない。actions は断られない（longNames ありとなし）', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 12; seed += 1) {
    const rand = lcg(seed * 17 + 3);
    let s = U.create({ seed, longNames: seed % 2 === 0 });
    for (let i = 0; i < 4000 && s.year === 1; i += 1) {
      const json = JSON.stringify(s);
      const v1 = plain(U.view(s));
      const acts = U.actions(s);
      assert.deepEqual(plain(U.view(s)), v1);
      assert.deepEqual(plain(U.actions(s)), plain(acts));
      assert.equal(JSON.stringify(s), json, 'view・actions は state を書き換えない');
      seen.add(s.phase);
      const a = acts[Math.floor(rand() * acts.length)];
      const r = U.apply(s, a);
      assert.notEqual(r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
      // view を呼ばずに同じ操作をしたのと同じ結果
      assert.deepEqual(plain(r.state), plain(U.apply(JSON.parse(json), a).state));
      s = r.state;
    }
  }
  assert.deepEqual([...seen].sort(), ['cast', 'host', 'plan', 'result', 'show', 'sponsor', 'stage', 'year']);
});
