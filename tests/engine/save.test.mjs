// 保存の形（docs/api.md 8節）のテスト。T-201（M2 の差し替えの回）で、見本の形（format 1、records）から
// { format: 2, best, run } に変えた。宿題 H-014 の (2)（出力の形＝format の値・余分なキーを見るテストがない）もここで見る。
// best の中身の決まり（toBest・mergeBest）は result.test.mjs（T-109）が見る。ここは文字列にする・読むところ。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const E = Dopa.engine;
const S = Dopa.save;
const plain = (v) => JSON.parse(JSON.stringify(v));

// 決まったシードを AI（Dopa.sim.decide）で終わり（ending）まで遊んだ state。歯止めの回数はテストの足場
function endingState(seed) {
  let s = E.create({ seed });
  for (let i = 0; i < 20000 && s.phase !== 'ending'; i += 1) s = E.apply(s, Dopa.sim.decide(s, 'popular')).state;
  assert.equal(s.phase, 'ending', 'シード ' + seed + ' が終わりまで届かない（足場）');
  return s;
}

const BEST = S.toBest(endingState(3));

test('serialize：出力は { format: 2, best, run } の JSON で、キーは format・best・run の3つだけ（この並び）', () => {
  assert.ok(BEST, '足場の最高記録が作れない');
  for (const input of [{ best: BEST, run: null }, { best: null, run: null }, {}, undefined, null]) {
    const text = S.serialize(input);
    assert.equal(typeof text, 'string');
    const data = JSON.parse(text);
    assert.deepEqual(Object.keys(data), ['format', 'best', 'run'], JSON.stringify(input));
    assert.equal(data.format, 2);
    assert.equal(data.run, null, 'M2 では run はいつも null');
  }
  assert.deepEqual(JSON.parse(S.serialize({ best: BEST, run: null })).best, plain(BEST));
  assert.equal(JSON.parse(S.serialize({})).best, null);
});

test('serialize：best は Best のキー（years・bestRating・rivalWins・legendCount・mode）だけを書き、余分なキーは書かない。読めない best は null', () => {
  const extra = Object.assign({ secret: 1, history: [1, 2] }, plain(BEST));
  const data = JSON.parse(S.serialize({ best: extra, run: null, other: 5 }));
  assert.deepEqual(Object.keys(data), ['format', 'best', 'run']);
  assert.deepEqual(Object.keys(data.best).sort(), ['bestRating', 'legendCount', 'mode', 'rivalWins', 'years']);
  assert.deepEqual(data.best, plain(BEST));
  for (const bad of [{ years: '3', bestRating: 30, rivalWins: 0, legendCount: 0 }, { years: 3 }, 'best', 7, [1, 2]]) {
    assert.equal(JSON.parse(S.serialize({ best: bad, run: null })).best, null, JSON.stringify(bad));
  }
});

test('serialize は渡したものを書き換えない', () => {
  const input = { best: plain(BEST), run: null };
  const before = JSON.stringify(input);
  S.serialize(input);
  assert.equal(JSON.stringify(input), before);
});

test('parse：serialize の往復で同じ best と run が戻り、broken は false。mergeBest に渡せる', () => {
  const back = S.parse(S.serialize({ best: BEST, run: null }));
  assert.deepEqual(plain(back), { best: plain(BEST), run: null, broken: false });
  assert.deepEqual(plain(S.parse(S.serialize({ best: null, run: null }))), { best: null, run: null, broken: false });
  const merged = S.mergeBest(back.best, S.toBest(endingState(5)));
  assert.deepEqual(plain(S.parse(S.serialize({ best: merged, run: null }))).best, plain(merged));
});

test('parse：まだ何も保存していない（null・undefined）は、空で broken は false', () => {
  for (const text of [null, undefined]) assert.deepEqual(plain(S.parse(text)), { best: null, run: null, broken: false });
});

test('parse：壊れた入力（空文字、JSON でない、null、配列、format 1 の見本の形、ほかの版）は例外を投げず、空で broken', () => {
  const sample = JSON.stringify({ format: 1, records: [{ id: 's1-10', name: 'ドパ太郎', mode: 'normal', total: 50, totalRank: 'C', abilities: {} }] });
  for (const text of ['', '{', 'null', '[]', '"best"', '42', 'true', sample, '{"format":3,"best":null,"run":null}', '{"best":null,"run":null}', '{"format":"2","best":null,"run":null}']) {
    let r;
    assert.doesNotThrow(() => {
      r = S.parse(text);
    }, text);
    assert.deepEqual(plain(r), { best: null, run: null, broken: true }, text);
  }
});

test('parse：format 2 で best が読めない（数でない years など）・run がオブジェクトでない・キーがないときは、読めた分を返して broken', () => {
  const good = plain(BEST);
  const cases = [
    [{ format: 2, best: Object.assign({}, good, { years: '3' }), run: null }, { best: null, run: null }],
    [{ format: 2, best: Object.assign({}, good, { years: null }), run: null }, { best: null, run: null }],
    [{ format: 2, best: { bestRating: 30 }, run: null }, { best: null, run: null }],
    [{ format: 2, best: 'best', run: null }, { best: null, run: null }],
    [{ format: 2, best: good, run: [1, 2] }, { best: good, run: null }],
    [{ format: 2, best: good, run: 'run' }, { best: good, run: null }],
    [{ format: 2, best: good }, { best: good, run: null }],
    [{ format: 2, run: null }, { best: null, run: null }],
  ];
  for (const [data, want] of cases) {
    const text = JSON.stringify(data);
    let r;
    assert.doesNotThrow(() => {
      r = S.parse(text);
    }, text);
    assert.deepEqual(plain(r), Object.assign({}, want, { broken: true }), text);
  }
});

test('parse：best に余分なキーがあっても Best のキーだけを返す（broken にしない）', () => {
  const text = JSON.stringify({ format: 2, best: Object.assign({ secret: 1 }, plain(BEST)), run: null });
  assert.deepEqual(plain(S.parse(text)), { best: plain(BEST), run: null, broken: false });
});
