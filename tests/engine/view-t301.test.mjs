// view の書き足し（M3。T-301）のテスト。docs/api.md 7節「view の書き足し（M3。T-301）」・13節、docs/backlog.md「T-301 の完了条件」。
// (m1) show.toriIndex・ootoriIndex（宿題 H-039 の (1)）：show.slots の最後の2組（出場者がそろった年＝perTeam × 2 組と、1組・2組少ない年）。
// C6（view を何度呼んでも state とあとの結果が変わらない）を、足した項目について見る。
// M8 の T-802b で、曲順の発表・司会の代金 (m2)・降板 (H-032) の項目は仕組みごと消した。少ない組の年は、降板の代わりに state の出場者を減らして作る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { drawn } = require('../helpers/choices.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const plain = (v) => JSON.parse(JSON.stringify(v));
const CAST = Dopa.config.cast.perTeam * 2; // 出場の組の数（T-602 から8。前は12）

// actions の先頭で、phase が show になるまで進める
function toShow(state) {
  let s = state;
  for (let i = 0; i < 200 && s.phase !== 'show'; i += 1) s = U.apply(s, U.actions(s)[0]).state;
  assert.equal(s.phase, 'show');
  return s;
}

// 抽選が5つとも済んだところまで
function toDrawn(state) {
  let s = state;
  while (!drawn(s)) s = U.apply(s, U.actions(s)[0]).state;
  return s;
}

// 本番の始めから最後まで、view.show のトリ・大トリを見る。cast は抽選のあとの出場者（歌う順）
function checkShow(cast, show, label) {
  const n = cast.length;
  let s = show;
  let seen = 0;
  for (;;) {
    const v = U.view(s).show;
    assert.deepEqual([v.slots.length, v.total, v.toriIndex, v.ootoriIndex], [n, n, n - 2, n - 1], label);
    // 同じ関数（Dopa.show.toriIndex・ootoriIndex）から出る
    assert.deepEqual([Dopa.show.toriIndex(n), Dopa.show.ootoriIndex(n)], [v.toriIndex, v.ootoriIndex], label);
    // トリ・大トリの歌手は、出場者の並びの最後の2組（曲順は本番で動かない）
    assert.deepEqual([v.slots[v.toriIndex].singerId, v.slots[v.ootoriIndex].singerId], [cast[n - 2].id, cast[n - 1].id], label);
    seen += 1;
    if (v.done) break;
    s = U.apply(s, { type: 'perform' }).state;
  }
  assert.equal(seen, n + 1, label); // 歌う前・1組ごと・最後（done）で n + 1 回見た
}

test('(m1) show.toriIndex・ootoriIndex：出場者がそろった年（perTeam × 2 組）は n − 2・n − 1 で、show.slots の最後の2組（本番の始めから done まで変わらない）', () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = toDrawn(U.create({ seed }));
    assert.equal(s.cast.length, CAST);
    checkShow(s.cast, toShow(s), `seed ${seed}`);
  }
});

test('(m1) show.toriIndex・ootoriIndex：1組少ない年と2組少ない年も、show.slots の最後の2組', () => {
  for (const seed of [1, 2, 3, 4]) {
    for (const less of [1, 2]) {
      const s = plain(toDrawn(U.create({ seed })));
      s.cast = s.cast.slice(less);
      checkShow(s.cast, toShow(s), `seed ${seed} ${CAST - less}組`);
    }
  }
});

test('(m1) phase show でないときの view.show は null のまま（toriIndex・ootoriIndex は view.show の中だけ）', () => {
  const s = U.create({ seed: 3 });
  assert.equal(U.view(s).show, null);
  let x = toShow(s);
  while (x.phase === 'show') x = U.apply(x, U.actions(x)[0]).state;
  assert.equal(x.phase, 'result');
  assert.equal(U.view(x).show, null);
});

test('C6：phase show で view を何度呼んでも state（rng）とあとの結果が変わらない。足した項目は呼ぶたびに同じ', () => {
  for (const seed of [1, 4]) {
    const open = toShow(U.create({ seed }));
    for (const s of [open, U.apply(open, { type: 'perform' }).state]) {
      const before = JSON.stringify(s);
      const v1 = U.view(s);
      const v2 = U.view(s);
      assert.equal(JSON.stringify(s), before, 'view が state を書き換えた');
      assert.equal(v1.show.toriIndex, v2.show.toriIndex);
      assert.equal(v1.show.ootoriIndex, v2.show.ootoriIndex);
      // view を呼んだ state と、呼ばない state（JSON で往復した写し）で、同じ操作のあとが同じ
      const act = U.actions(s)[0];
      assert.deepEqual(plain(U.apply(s, act)), plain(U.apply(JSON.parse(before), act)));
    }
  }
});
