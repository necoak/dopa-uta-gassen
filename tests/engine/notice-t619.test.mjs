// 知らせだけの画面のテスト（T-619。企画書15.3「知らせだけの画面を止まる画面にしない」、docs/api.md 11.3 (r3)・9.5節「秒数の数え方」、D-072 (k2)）。
// M8 の T-802b で、打診とケチ進行の知らせ・おまかせで削る（autoCut）の項目は仕組みごと消した。残るのは本番の全員のあとの1つ。
// (1) notice の境目：(b) 本番は最後の1組が歌う前は null、歌ったあと { only, holdSec }。notice があるとき actions は [proceed] だけ
// (3) yearSeconds：本番の全員のあとの1回 × noticeHold を足す
// (4) 純粋：view・actions は state を変えず、同じ state で2回呼んで同じ

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const HOLD = { only: true, holdSec: config.timing.noticeHold };

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}

// actions()[0] で phase が want になるまで進める
function until(s, want, D = U) {
  for (let i = 0; i < 20000 && s.phase !== want; i += 1) {
    if (s.phase === 'ending') return null;
    s = D.apply(s, D.actions(s)[0]).state;
  }
  return s.phase === want ? s : null;
}

// ---------------------------------------------------------------------------
// (1) notice の境目
// ---------------------------------------------------------------------------

test('(1b) 本番：最後の1組が歌う前は notice が null、全員が歌ったあと（view の show.done）は { only, holdSec } で actions は [proceed] だけ', () => {
  for (const seed of [1, 2, 3]) {
    let s = until(U.create({ seed }), 'show');
    assert.ok(s);
    while (s.show.index < s.show.total) {
      assert.equal(U.view(s).notice, null, `${s.show.index}/${s.show.total} 組目の前`);
      assert.equal(U.view(s).show.done, false);
      s = U.apply(s, { type: 'perform' }).state;
    }
    assert.equal(U.view(s).show.done, true);
    assert.deepEqual(plain(U.view(s).notice), HOLD);
    assert.deepEqual(plain(U.actions(s)), [{ type: 'proceed' }]);
    const r = U.apply(s, { type: 'proceed' }).state;
    assert.equal(r.phase, 'result');
    assert.equal(U.view(r).notice, null, '結果の画面は止める（取り返しのつかない知らせ）');
  }
});

// T-802b で recommend-t606.test.mjs の (5) から移した（予算会議の代わりに本番で見る）
test('(1) notice の phase は config.notice で決まる（外せば null、知らない when は null で、秒数にも入らない）', () => {
  let s = until(U.create({ seed: 3 }), 'show');
  while (s.show.index < s.show.total) s = U.apply(s, { type: 'perform' }).state;
  assert.deepEqual(plain(U.view(s).notice), HOLD);
  const none = engineWith((c) => (c.notice.phases = [])).engine;
  assert.equal(none.view(s).notice, null);
  const odd = engineWith((c) => (c.notice.phases = [{ phase: 'show', when: 'nope' }])).engine;
  assert.equal(odd.view(s).notice, null);
  assert.equal(odd.yearSeconds(s), none.yearSeconds(s));
  const other = engineWith((c) => (c.notice.phases = [{ phase: 'result', when: 'done' }])).engine;
  assert.equal(other.view(s).notice, null);
});

// T-802b で breaks-t707.test.mjs の (4)（宿題 H-064 (2)）から移した
test('(1) 知らせだけの画面の when の条件だけを単独で確かめる（actions の守りがなくても、その時だけ true）', () => {
  assert.deepEqual([...U.noticeWhens], ['done']);
  const count = { true: 0, false: 0 };
  for (let seed = 1; seed <= 6; seed += 1) {
    let s = U.create({ seed });
    while (s.phase !== 'ending') {
      const want = s.phase === 'show' && s.show.results.length === s.order.length;
      assert.equal(U.noticeWhen('done', s), want, `${s.phase} ${s.year}年目 ${s.day}日`);
      count[want] += 1;
      s = U.apply(s, U.actions(s)[0]).state;
    }
  }
  assert.ok(count.true >= 5 && count.false >= 100, JSON.stringify(count));
});

// ---------------------------------------------------------------------------
// (3) yearSeconds
// ---------------------------------------------------------------------------

test('(3) yearSeconds：本番の全員のあと、noticeHold を1回だけ足す（それまでは 0 回）', () => {
  const t = config.timing;
  const none = engineWith((c) => (c.notice.phases = [])).engine;
  const extra = (s) => U.yearSeconds(s) - none.yearSeconds(s);
  for (const seed of [4, 5, 6]) {
    const start = U.create({ seed });
    assert.ok(Math.abs(extra(start)) < 1e-9);
    let show = until(start, 'show');
    while (show.show.index < show.show.total - 1) show = U.apply(show, { type: 'perform' }).state;
    assert.ok(Math.abs(extra(show)) < 1e-9, '最後の1組の前は 0');
    const done = U.apply(show, { type: 'perform' }).state;
    assert.ok(Math.abs(extra(done) - t.noticeHold) < 1e-9);
    const result = U.apply(done, { type: 'proceed' }).state;
    assert.ok(Math.abs(extra(result) - t.noticeHold) < 1e-9, '閉じたあとも1回');
  }
});

// ---------------------------------------------------------------------------
// (4) 純粋
// ---------------------------------------------------------------------------

test('(4) view・actions は state を変えず、同じ state で2回呼んで同じ（notice の前と後）', () => {
  let s = until(U.create({ seed: 2 }), 'show');
  const states = [s];
  while (s.show.index < s.show.total) s = U.apply(s, { type: 'perform' }).state;
  states.push(s);
  assert.deepEqual(states.map((x) => plain(U.view(x).notice)), [null, HOLD]);
  for (const x of states) {
    const json = JSON.stringify(x);
    assert.deepEqual(plain(U.view(x)), plain(U.view(x)));
    assert.deepEqual(plain(U.actions(x)), plain(U.actions(x)));
    assert.equal(U.yearSeconds(x), U.yearSeconds(x));
    assert.equal(JSON.stringify(x), json);
  }
});
