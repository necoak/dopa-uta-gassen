// 保存の形（docs/api.md 8節）のテスト。T-201（M2 の差し替えの回）で、見本の形（format 1、records）から
// { format: 2, best, run } に変えた。宿題 H-014 の (2)（出力の形＝format の値・余分なキーを見るテストがない）もここで見る。
// best の中身の決まり（toBest・mergeBest）は result.test.mjs（T-109）が見る。ここは文字列にする・読むところ。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
// T-802b：いまの視聴率では、どのシードも2年目で更迭される（つり合いは T-805・T-816 で決め直す）。何年も続くプレイの保存も見られるように、
// このファイルのエンジンだけ、1年目の目標を下げる（足場。保存の形と読み書きには関わらない）
Dopa.config.producer.targetStart = 24;
const E = Dopa.engine;
const S = Dopa.save;
const plain = (v) => JSON.parse(JSON.stringify(v));

// 決まったシードを AI（Dopa.sim.decide）で終わり（ending）まで遊んだ state。歯止めの回数はテストの足場
function endingState(seed) {
  let s = E.create({ seed });
  for (let i = 0; i < 20000 && s.phase !== 'ending'; i += 1) s = E.apply(s, Dopa.sim.decide(s, 'spend')).state;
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

// ---------------------------------------------------------------------------
// 続きから（docs/api.md 8.1節、D-004。T-303）：Dopa.save.toRun・resume
// ---------------------------------------------------------------------------

const config = Dopa.config;
const json = (v) => JSON.stringify(v);

// 決まったシードを AI（Dopa.sim.decide）で遊び、通った state を全部返す（終わり（finish のあと）まで。歯止めの回数はテストの足場）
function playAll(seed, policy) {
  const out = [];
  let s = E.create({ seed });
  out.push(s);
  for (let i = 0; i < 20000 && !s.finished; i += 1) {
    s = E.apply(s, Dopa.sim.decide(s, policy)).state;
    out.push(s);
  }
  assert.ok(s.finished, 'シード ' + seed + ' が終わりまで届かない（足場）');
  return out;
}

const isStart = (s) => s.phase === 'year' && s.day === 0;

// 往復とその後の遊びを見るシード：4年目の始めまで届く最初のシードを探す（足場）
const RT_SEED = Array.from({ length: 40 }, (_, i) => i + 1).find((seed) => playAll(seed, 'none').filter(isStart).length >= 4);
const RT_PLAY = playAll(RT_SEED, 'none');
const RT_STARTS = RT_PLAY.filter(isStart);
const YEAR1 = RT_STARTS[0];

test('T-303 足場：往復を見るシードは3年目の年の始めまで届き、年の始めは create のあとと nextYear のあとだけ', () => {
  assert.ok(RT_STARTS.length >= 3, '3年目まで届かない');
  assert.deepEqual(RT_STARTS.slice(0, 3).map((s) => s.year), [1, 2, 3]);
  assert.equal(RT_PLAY[0], YEAR1);
  // 年の始め（phase year・day 0）は年に1つずつ
  assert.deepEqual(RT_STARTS.map((s) => s.year), RT_STARTS.map((_, i) => i + 1));
});

test('T-303 state の形の版：create の v は config.storage.stateVersion（T-802b から 2。docs/api.md 13節）', () => {
  assert.equal(config.storage.stateVersion, 2);
  for (const seed of [1, 2, 99]) assert.equal(E.create({ seed }).v, config.storage.stateVersion);
  for (const s of RT_STARTS) assert.equal(s.v, 2);
});

test('T-303 toRun：年の始め（create のあとと nextYear のあと）は state の写し（JSON で往復できる素のオブジェクト）を返す', () => {
  for (const s of RT_STARTS.slice(0, 3)) {
    const before = json(s);
    const run = S.toRun(s);
    assert.ok(run, s.year + '年目の年の始めで null');
    assert.notEqual(run, s, '写しでない');
    assert.equal(json(run), before, s.year + '年目：中身が state と違う');
    assert.deepEqual(plain(run), plain(s));
    assert.equal(json(s), before, 'toRun が state を書き換えた');
    // 写しなので、run を書き換えても state は変わらない（深いところも）
    run.singers[0].popularity = -999;
    run.gacha.wheel[0] = 'x';
    assert.equal(json(s), before, 'run と state が中身を分け合っている');
  }
});

test('T-303 toRun：乱数を引かない（state.rng は変わらず、toRun を呼んでもそのあとの結果は同じ）', () => {
  const s = YEAR1;
  const a = E.apply(s, { type: 'advance' });
  S.toRun(s);
  S.toRun(s);
  const b = E.apply(s, { type: 'advance' });
  assert.equal(json(b), json(a));
  assert.equal(S.toRun(s).rng, s.rng);
});

test('T-303 toRun：年の始めでない state（year の1歩目のあと・12月の日ごと、本番、結果、ending、finish のあと）は null', () => {
  const pick = (pred, label) => {
    const s = RT_PLAY.find(pred);
    assert.ok(s, label + ' の state が見つからない（足場）');
    return s;
  };
  const cases = [
    ['year の1歩目のあと', pick((s) => s.phase === 'year' && s.day > 0, 'year 1歩目')],
    ['year の12月の日ごと', pick((s) => s.phase === 'year' && s.day > 267, 'year 12月')],
    ['本番（はじめの組の前）', pick((s) => s.phase === 'show' && s.show.results.length === 0, 'show 0組')],
    ['本番', pick((s) => s.phase === 'show', 'show')],
    ['結果', pick((s) => s.phase === 'result', 'result')],
    ['ending', pick((s) => s.phase === 'ending' && !s.finished, 'ending')],
    ['finish のあと', pick((s) => s.finished, 'finished')],
  ];
  for (const [label, s] of cases) {
    const before = json(s);
    assert.equal(S.toRun(s), null, label);
    assert.equal(json(s), before, label + '：toRun が state を書き換えた');
  }
});

test('T-303 toRun：年の始めの印が1つでも違えば null（v・game・done・event・finished・ending）、state でないものも null', () => {
  const base = plain(YEAR1);
  const variants = [
    ['v なし', (r) => delete r.v],
    ['v 0', (r) => (r.v = 0)],
    ['v 1（前の版）', (r) => (r.v = 1)],
    ['v 3', (r) => (r.v = 3)],
    ['v 文字列', (r) => (r.v = '2')],
    ['game が違う', (r) => (r.game = 'kyu')],
    ['phase が show', (r) => (r.phase = 'show')],
    ['day 1', (r) => (r.day = 1)],
    ['day 2', (r) => (r.day = 2)], // T-409（宿題 H-043 (3)）：day 1 だけでは、day 2 を緩めても通しのテストしか落ちない
    ['done が空でない', (r) => (r.done = ['show'])],
    ['event がある', (r) => (r.event = { key: 'show', day: 0, random: false })],
    ['finished が true', (r) => (r.finished = true)],
    ['ending がある', (r) => (r.ending = { reason: 'retired' })],
  ];
  for (const [label, edit] of variants) {
    const r = plain(base);
    edit(r);
    assert.equal(S.toRun(r), null, label);
  }
  for (const x of [null, undefined, 0, 'state', [], [base]]) assert.equal(S.toRun(x), null, String(x));
});

test('T-303 往復：create のあと・2年目・3年目の state を toRun → serialize → parse → resume すると、元の state と JSON で同じ（broken は false）', () => {
  for (const s of RT_STARTS.slice(0, 3)) {
    const text = S.serialize({ best: BEST, run: S.toRun(s) });
    assert.deepEqual(Object.keys(JSON.parse(text)), ['format', 'best', 'run'], 'serialize のキーが3つでない');
    const back = S.parse(text);
    assert.equal(back.broken, false, s.year + '年目：broken');
    assert.deepEqual(plain(back.best), plain(BEST), '最高記録が戻らない');
    const state = S.resume(back.run);
    assert.ok(state, s.year + '年目：resume が null');
    assert.equal(json(state), json(s), s.year + '年目：resume した state が元と違う');
    assert.equal(json(E.view(state)), json(E.view(s)), s.year + '年目：view が違う');
    assert.equal(json(E.actions(state)), json(E.actions(s)), s.year + '年目：actions が違う');
  }
});

test('T-303 往復：resume した state から1年分を同じ操作で進めると、元の state から進めたのと同じ state・同じイベントになる', () => {
  for (const s of RT_STARTS.slice(0, 3)) {
    let a = s;
    let b = S.resume(S.parse(S.serialize({ best: null, run: S.toRun(s) })).run);
    let steps = 0;
    // 次の年の始め（か終わり）まで。歯止めの回数はテストの足場
    for (; steps < 5000; steps += 1) {
      const action = Dopa.sim.decide(a, 'none');
      assert.equal(json(Dopa.sim.decide(b, 'none')), json(action), s.year + '年目 ' + steps + '歩目：AI の操作が違う');
      const ra = E.apply(a, action);
      const rb = E.apply(b, action);
      assert.equal(json(rb.events), json(ra.events), s.year + '年目 ' + steps + '歩目：イベントが違う');
      assert.equal(json(rb.state), json(ra.state), s.year + '年目 ' + steps + '歩目：state が違う');
      a = ra.state;
      b = rb.state;
      if ((isStart(a) && a.year === s.year + 1) || a.phase === 'ending') break;
    }
    // T-802b：1年は約30歩（前は選ぶ場面があり 50歩より多かった）。本番の8組も歌っている
    assert.ok(steps > 20 && steps < 5000 && a.history.length === s.history.length + 1, s.year + '年目：1年分を進めていない（' + steps + '歩）');
    assert.ok(isStart(a) || a.phase === 'ending');
  }
});

test('T-303 resume：run とは別のオブジェクトを返し、run を書き換えない。返したあとで run を書き換えても state は変わらない。rng は run のまま', () => {
  const run = S.toRun(YEAR1);
  const before = json(run);
  const state = S.resume(run);
  assert.ok(state);
  assert.notEqual(state, run);
  assert.equal(json(run), before, 'resume が run を書き換えた');
  assert.equal(state.rng, run.rng, 'rng が run と違う（乱数を引いた）');
  const after = json(state);
  run.singers[0].name = '書き換え';
  run.rng = 12345;
  run.gacha.wheel[0] = 'x';
  assert.equal(json(state), after, 'run と state が中身を分け合っている');
  // resume を何度呼んでも同じ
  assert.equal(json(S.resume(S.toRun(YEAR1))), json(YEAR1));
  assert.equal(json(S.resume(S.toRun(YEAR1))), json(YEAR1));
});

test('T-303 seed 1〜5 を終わりまで遊ぶと、年の始めの state はどれも toRun → resume で同じ state に戻り、ほかの state はどれも toRun が null', () => {
  for (let seed = 1; seed <= 5; seed += 1) {
    const all = playAll(seed, seed % 2 ? 'none' : 'spend');
    let starts = 0;
    for (const s of all) {
      const run = S.toRun(s);
      if (isStart(s)) {
        starts += 1;
        assert.ok(run, 'seed ' + seed + ' ' + s.year + '年目の年の始めで toRun が null');
        assert.equal(json(S.resume(JSON.parse(json(run)))), json(s), 'seed ' + seed + ' ' + s.year + '年目');
      } else {
        assert.equal(run, null, 'seed ' + seed + ' ' + s.year + '年目 ' + s.phase + ' day ' + s.day);
      }
    }
    assert.equal(starts, all[all.length - 1].year, 'seed ' + seed + '：年の始めの数が在任年数と違う');
  }
});

// 読めないもの（docs/api.md 8.1節。完了条件4）。どれも null で、例外を投げない
function badRun(edit) {
  const r = plain(YEAR1);
  edit(r);
  return r;
}
function cyclic() {
  const r = plain(YEAR1);
  r.counts.self = r;
  return r;
}
function throwingGetter() {
  const r = plain(YEAR1);
  Object.defineProperty(r, 'singers', { enumerable: true, get: () => { throw new Error('読めない'); } });
  return r;
}
const UNREADABLE = [
  ['null', () => null],
  ['undefined', () => undefined],
  ['数', () => 42],
  ['NaN', () => NaN],
  ['空文字', () => ''],
  ['文字列', () => 'run'],
  ['run を JSON にした文字列', () => json(YEAR1)],
  ['真偽', () => true],
  ['空の配列', () => []],
  ['run を入れた配列', () => [plain(YEAR1)]],
  ['空のオブジェクト', () => ({})],
  ['game が違う', () => badRun((r) => (r.game = 'kyu'))],
  ['game がない', () => badRun((r) => delete r.game)],
  ['v がない', () => badRun((r) => delete r.v)],
  ['v が 0', () => badRun((r) => (r.v = 0))],
  ['v が 1（前の版）', () => badRun((r) => (r.v = 1))],
  ['v が 3', () => badRun((r) => (r.v = 3))],
  ['v が文字列の 2', () => badRun((r) => (r.v = '2'))],
  ['phase が show', () => badRun((r) => (r.phase = 'show'))],
  ['phase が result', () => badRun((r) => (r.phase = 'result'))],
  ['day が 2', () => badRun((r) => (r.day = 2))],
  ['day が文字列の 0', () => badRun((r) => (r.day = '0'))],
  ['finished が true', () => badRun((r) => (r.finished = true))],
  ['ending がある', () => badRun((r) => (r.ending = { reason: 'retired' }))],
  ['done が空でない', () => badRun((r) => (r.done = ['show']))],
  ['event がある', () => badRun((r) => (r.event = { key: 'show', day: 0, random: false }))],
  ['singers がない', () => badRun((r) => delete r.singers)],
  ['cast がない', () => badRun((r) => delete r.cast)],
  ['air がない', () => badRun((r) => delete r.air)],
  ['counts がない', () => badRun((r) => delete r.counts)],
  ['singers が配列でない', () => badRun((r) => (r.singers = { 0: r.singers[0] }))],
  ['singers が空', () => badRun((r) => (r.singers = []))],
  ['rng が数でない', () => badRun((r) => (r.rng = '123'))],
  ['rng が NaN', () => badRun((r) => (r.rng = NaN))],
  ['rng が Infinity', () => badRun((r) => (r.rng = Infinity))],
  ['rng が null', () => badRun((r) => (r.rng = null))],
  ['year が文字列', () => badRun((r) => (r.year = '1'))],
  ['year が 0', () => badRun((r) => (r.year = 0))],
  ['year が整数でない', () => badRun((r) => (r.year = 1.5))],
  ['year が NaN', () => badRun((r) => (r.year = NaN))],
  ['seed が数でない', () => badRun((r) => (r.seed = 'seed'))],
  ['seed が Infinity', () => badRun((r) => (r.seed = -Infinity))],
  ['mode が config.modes にない', () => badRun((r) => (r.mode = 'easy'))],
  ['mode がない', () => badRun((r) => delete r.mode)],
  ['view が例外を投げる形（singers の1人が null）', () => badRun((r) => (r.singers[0] = null))],
  ['view が例外を投げる形（singers の1人が数）', () => badRun((r) => (r.singers = [1, 2, 3]))],
  ['view が例外を投げる形（air が null）', () => badRun((r) => (r.air = null))],
  ['advance が例外を投げる形（counts の中身がない）', () => badRun((r) => (r.counts = {}))],
  ['advance が例外を投げる形（feed が null）', () => badRun((r) => (r.feed = null))],
  ['循環している', cyclic],
  ['読むと例外を投げるキー', throwingGetter],
  ['BigInt が入っている', () => badRun((r) => (r.extra = BigInt(1)))],
];

for (const [label, make] of UNREADABLE) {
  test('T-303 resume：読めないもの「' + label + '」は null で、例外を投げない', () => {
    const run = make();
    let state;
    assert.doesNotThrow(() => {
      state = S.resume(run);
    });
    assert.equal(state, null);
  });
}

test('T-303 resume：create の state のキーが1つでも欠けるか、どのキーの値が文字列 "x" に替わっても null（resume が見るキーは create のキーと同じ）', () => {
  const keys = Object.keys(YEAR1);
  assert.ok(S.resume(plain(YEAR1)), '足場：元の run が読めない');
  for (const k of keys) {
    assert.equal(S.resume(badRun((r) => delete r[k])), null, 'キー ' + k + ' がなくても読めた');
    assert.equal(S.resume(badRun((r) => (r[k] = 'x'))), null, 'キー ' + k + ' が "x" でも読めた');
  }
  // 2年目以降の年の始め（lastYear・history などが中身を持つ）も同じキー
  for (const s of RT_STARTS) assert.deepEqual(Object.keys(s), keys, s.year + '年目の年の始めのキーが create と違う');
  // 余分なキーがあっても読める（いまの形に足りないものだけを見る）
  const extra = S.resume(badRun((r) => (r.extra = 1)));
  assert.ok(extra);
  assert.equal(extra.extra, 1);
});

test('T-303 state の形の版：create・toRun・resume は同じ定数（config.storage.stateVersion）を読む。版を上げると前の版の run は読めない', () => {
  const D2 = loadEngine();
  const oldRun = D2.save.toRun(D2.engine.create({ seed: 3 }));
  assert.ok(oldRun);
  assert.ok(D2.save.resume(oldRun));
  const next = D2.config.storage.stateVersion + 1;
  D2.config.storage.stateVersion = next;
  const s2 = D2.engine.create({ seed: 3 });
  assert.equal(s2.v, next, 'create が定数を読んでいない');
  const run2 = D2.save.toRun(s2);
  assert.ok(run2, 'toRun が定数を読んでいない');
  assert.ok(D2.save.resume(run2), 'resume が定数を読んでいない');
  assert.equal(D2.save.toRun(oldRun), null, '前の版の state を toRun した');
  assert.equal(D2.save.resume(oldRun), null, '前の版の run を resume した');
  // v のほかは同じ
  assert.equal(json(Object.assign({}, run2, { v: next - 1 })), json(oldRun));
});

// T-802b の完了条件5：M7 までの保存（state の形の版 1）。fixtures/t711-save.json は、T-711 のエンジンが書いた本物の保存の文字列（1年目と3年目の始め）
test('T-802b 前の版（版 1）の本物の保存：続きは読まず（null）、例外を投げず、最高記録は残る。そのまま新しい続きを書いて読める', () => {
  const old = require('./fixtures/t711-save.json');
  for (const key of ['year1', 'year3']) {
    const data = JSON.parse(old[key]);
    assert.equal(data.run.v, 1, '足場：版 1 の保存');
    data.best = plain(BEST);
    const back = S.parse(json(data));
    assert.equal(back.broken, false, key);
    assert.deepEqual(plain(back.best), plain(BEST), `${key}：最高記録は残る`);
    let state;
    assert.doesNotThrow(() => (state = S.resume(back.run)));
    assert.equal(state, null, `${key}：前の版の続きは読まない`);
    const again = S.parse(S.serialize({ best: back.best, run: S.toRun(YEAR1) }));
    assert.deepEqual(plain(again.best), plain(BEST));
    assert.equal(json(S.resume(again.run)), json(YEAR1), `${key}：新しい続きは読める`);
  }
});

test('T-303 serialize：run があるときもキーは format・best・run の3つだけで、parse で同じ run が戻る（broken は false）', () => {
  const run = S.toRun(RT_STARTS[1]);
  for (const best of [BEST, null]) {
    const text = S.serialize({ best, run, other: 1 });
    const data = JSON.parse(text);
    assert.deepEqual(Object.keys(data), ['format', 'best', 'run']);
    assert.equal(data.format, 2);
    assert.equal(json(data.run), json(run));
    const back = S.parse(text);
    assert.equal(back.broken, false);
    assert.equal(json(back.run), json(run));
  }
});

// ---------------------------------------------------------------------------
// T-409（宿題 H-043 (1)(4)、D-052 (2)。docs/api.md 8.1節の「限界」）：resume の入口の入れ子の形の検査。
// counts・cast・choices・air・lastPlan の中が壊れた run は、view と最初の advance を通ってしまうことがある（T-303 の qa、回163・169・170）ので、
// 入口の形の検査で null にする。形だけを見る（値が空・0 かどうか、数の範囲は見ない＝D-052 (3)）
// ---------------------------------------------------------------------------

const NESTED_BAD = [
  // counts（uta.js の emptyCounts：{ steps: { month, week, day }, opened, show, performs }）
  ['counts.steps がない', (r) => delete r.counts.steps],
  ['counts.steps が null', (r) => (r.counts.steps = null)],
  ['counts.steps が数', (r) => (r.counts.steps = 0)],
  ['counts.steps が配列', (r) => (r.counts.steps = [0, 0, 0])],
  ['counts.steps が {}', (r) => (r.counts.steps = {})],
  ['counts.steps.month が文字列', (r) => (r.counts.steps.month = '0')],
  ['counts.steps.day がない', (r) => delete r.counts.steps.day],
  ['counts.steps に数でない余分なキー', (r) => (r.counts.steps.extra = 'x')],
  ['counts.opened が文字列', (r) => (r.counts.opened = '0')],
  ['counts.show がない', (r) => delete r.counts.show],
  ['counts.performs が null', (r) => (r.counts.performs = null)],
  // 抽選（draws.js の頭の注。T-806）：年の始めは、券（0以上の整数）・天井の数え・企画ルーレットの並び・夏フェス1位だけがあり、決まったものはまだない
  ['tickets が負', (r) => (r.tickets = -1)],
  ['tickets が整数でない', (r) => (r.tickets = 1.5)],
  ['gacha が {}', (r) => (r.gacha = {})],
  ['gacha.stage が done', (r) => (r.gacha.stage = 'done')],
  ['gacha.pity が負', (r) => (r.gacha.pity = -1)],
  ['gacha.pity が文字列', (r) => (r.gacha.pity = '0')],
  ['gacha.wheel がない', (r) => delete r.gacha.wheel],
  ['gacha.wheel が1つ足りない', (r) => r.gacha.wheel.pop()],
  ['gacha.wheel が重なる', (r) => (r.gacha.wheel[1] = r.gacha.wheel[0])],
  ['gacha.wheel に知らない企画', (r) => (r.gacha.wheel[0] = 'x')],
  ['gacha.festId が顔ぶれにいない', (r) => (r.gacha.festId = 'nobody')],
  ['gacha.seen が空でない', (r) => (r.gacha.seen = [r.singers[0].id])],
  ['gacha.seen がない', (r) => delete r.gacha.seen],
  ['guest がある', (r) => (r.guest = 'legend')],
  ['choices.stage が空の配列', (r) => (r.choices.stage = [])],
  ['choices.sponsor がない', (r) => delete r.choices.sponsor],
  ['choices.theme が決まっている', (r) => (r.choices.theme = config.plan.themes[0].id)],
  ['cast の中が数（H-043 (4)）', (r) => (r.cast = [1])],
  ['cast の中が null', (r) => (r.cast = [null])],
  ['cast の中が文字列', (r) => (r.cast = [r.singers[0].id])],
  ['cast に歌手がいる（歌手ガチャで決まる。13.4）', (r) => (r.cast = [{ id: r.singers[0].id, team: 'shu' }])],
  // 顔ぶれと引退した歌手（H-081。singers.js・growth.js の形）：id は配った番号、ジャンルは config.genres のどれか
  ['singers[0].id が数', (r) => (r.singers[0].id = 1)],
  ['singers[0].id がない', (r) => delete r.singers[0].id],
  ['singers[0].id が空文字', (r) => (r.singers[0].id = '')],
  ['singers[0].id がちがう書き方', (r) => (r.singers[0].id = 'x1')],
  ['singers[0].id が番号でない', (r) => (r.singers[0].id = 'sgx')],
  ['singers[0].id の番号の頭に0', (r) => (r.singers[0].id = 'sg01')],
  ['singers[0].id が sg0', (r) => (r.singers[0].id = 'sg0')],
  ['singers[0].id が __proto__', (r) => (r.singers[0].id = '__proto__')],
  ['singers[0].id がまだ配っていない番号（次のデビューと重なる）', (r) => (r.singers[0].id = `sg${r.nextSingerId}`)],
  ['singers の id が重なる', (r) => (r.singers[1].id = r.singers[0].id)],
  ['singers[0].genre が知らない値', (r) => (r.singers[0].genre = 'x')],
  ['singers[0].genre が null', (r) => (r.singers[0].genre = null)],
  ['singers[0].genre がない', (r) => delete r.singers[0].genre],
  ['singers の最後の人の genre が知らない値', (r) => (r.singers.at(-1).genre = 'toString')],
  ['farewells の中が null', (r) => (r.farewells = [null])],
  ['farewells の中が文字列', (r) => (r.farewells = [r.singers[0].id])],
  ['farewells の id が壊れている', (r) => (r.farewells = [{ id: 'x', name: '名前', year: 1 }])],
  ['farewells の name がない', (r) => (r.farewells = [{ id: 'sg1', year: 1 }])],
  ['farewells の year が文字列', (r) => (r.farewells = [{ id: 'sg1', name: '名前', year: '1' }])],
  // choices（{ theme, sponsor, host, stage }。年の始めはどれも null）・air（{ key }）・lastPlan（{ theme } か null）：plan.js の頭の注
  ['choices が {}', (r) => (r.choices = {})],
  ['choices.theme が数', (r) => (r.choices.theme = 5)],
  ['choices.host が配列', (r) => (r.choices.host = [])],
  ['choices.host がない', (r) => delete r.choices.host],
  ['air が {}', (r) => (r.air = {})],
  ['air.key が知らない空気', (r) => (r.air.key = 'x')],
  ['lastPlan が {}', (r) => (r.lastPlan = {})],
  ['lastPlan.theme が数', (r) => (r.lastPlan = { theme: 1 })],
];

for (const [label, edit] of NESTED_BAD) {
  test('T-409 resume：入れ子の形が違う「' + label + '」は null で、例外を投げない', () => {
    for (const s of RT_STARTS.slice(0, 2)) {
      const run = plain(s);
      edit(run);
      let state;
      assert.doesNotThrow(() => {
        state = S.resume(run);
      });
      assert.equal(state, null, s.year + '年目');
    }
  });
}

test('T-409 resume：choices.theme が数の run は null（D-052 (2)。view と最初の advance は通る形）', () => {
  const run = badRun((r) => (r.choices.theme = 5));
  // 足場：この run は年の始めの8条件と一番上のキーの種類（RUN_SHAPE）を満たし、view と最初の advance も例外を出さない
  assert.ok(S.toRun(run), '足場：年の始めでない');
  assert.doesNotThrow(() => E.view(run));
  assert.doesNotThrow(() => E.apply(run, { type: 'advance' }));
  assert.equal(S.resume(run), null);
});

test('T-409 resume：入れ子の検査が見る counts のキーは create の counts と同じ（どのキーも、1つ消すか値を替えると null）', () => {
  const c = YEAR1.counts;
  assert.deepEqual(Object.keys(c), ['steps', 'opened', 'show', 'performs']);
  for (const k of Object.keys(c)) assert.equal(S.resume(badRun((r) => delete r.counts[k])), null, 'counts.' + k + ' がなくても読めた');
  assert.deepEqual(Object.keys(c.steps), ['month', 'week', 'day']);
  for (const k of Object.keys(c.steps)) {
    assert.equal(S.resume(badRun((r) => delete r.counts.steps[k])), null, 'counts.steps.' + k + ' がなくても読めた');
    assert.equal(S.resume(badRun((r) => (r.counts.steps[k] = 'x'))), null, 'counts.steps.' + k + ' が "x" でも読めた');
  }
});

test('T-409 resume：入れ子が正しい形なら、空でなくても読める（年の途中の本物の counts と、使った券・天井の数え・lastPlan を年の始めの run に入れても null にしない）', () => {
  const mid = RT_PLAY.find((s) => s.phase === 'result');
  assert.ok(mid && mid.cast.length > 0 && mid.counts.steps.month > 0 && mid.counts.performs > 0, '足場：中身が空');
  const grafts = [
    ['counts', (r) => (r.counts = plain(mid.counts))],
    ['tickets', (r) => (r.tickets = 0)],
    ['gacha.pity', (r) => (r.gacha.pity = 4)],
    ['gacha.festId', (r) => (r.gacha.festId = null)],
    ['lastPlan', (r) => (r.lastPlan = { theme: config.plan.themes[0].id })],
    ['farewells', (r) => (r.farewells = [{ id: 'sg1', name: r.singers[0].name, year: 1 }])],
    ['余分なキー', (r) => {
      r.gacha.extra = [1];
      r.counts.steps.extra = 3;
    }],
  ];
  for (const [label, edit] of grafts) {
    const run = badRun(edit);
    const state = S.resume(run);
    assert.ok(state, label + '：正しい形なのに null');
    assert.equal(json(state), json(run), label + '：run と中身が違う');
  }
});

test('T-409 resume：遊んで作られる年の始めの run は、どのシード・年・policy でも、入れ子の検査を通って同じ state に戻る（続きから遊んだ先の年も）', () => {
  let checked = 0;
  for (let seed = 6; seed <= 30; seed += 1) {
    const policy = seed % 2 ? 'spend' : 'none';
    // 1年目の始めから遊ぶ
    for (const s of playAll(seed, policy).filter(isStart)) {
      assert.equal(json(S.resume(JSON.parse(json(S.toRun(s))))), json(s), 'seed ' + seed + ' ' + s.year + '年目');
      checked += 1;
    }
  }
  // 続きから：2年目の始めの run を resume して遊び続け、そのあとの年の始めの run も通る
  for (const seed of [7, 11, 23]) {
    const second = playAll(seed, 'none').filter(isStart)[1];
    if (!second) continue;
    let s = S.resume(JSON.parse(json(S.toRun(second))));
    assert.ok(s);
    for (let i = 0; i < 40000 && !s.finished; i += 1) {
      if (isStart(s)) {
        assert.equal(json(S.resume(JSON.parse(json(S.toRun(s))))), json(s), '続きから seed ' + seed + ' ' + s.year + '年目');
        checked += 1;
      }
      s = E.apply(s, Dopa.sim.decide(s, 'none')).state;
    }
  }
  assert.ok(checked >= 80, '確かめた年の始めが少ない（' + checked + '）');
});
