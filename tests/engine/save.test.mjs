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

// 往復とその後の遊びを見るシード（balanced で3年目まで届く。足場で確かめる）
// T-617（企画書15.2a）：最初の顔ぶれが名物歌手になり乱数の順が変わって、seed 7 は2年目で終わるようになったので、3年目より先まで届く seed 9 にした（足場）
// T-703（企画書16.2）：暦が変わり AI が声がけをするようになって、seed 9 は2年目で終わるようになったので、6年目まで届く seed 7 に戻した（足場）
// T-704（企画書16.4）：急上昇が入って乱数の順が変わり、seed 7 は2年目で終わるようになったので、6年目まで届く seed 2 にした（足場）
// T-707（企画書15.6・16.6。回446-1）：指名の歌手が少し損になる人に変わって、seed 2 は2年目で終わるようになったので、7年目まで届く seed 3 にした（足場）
// T-716（企画書16.8）：候補から選ぶようになって、seed 3 は2年目で終わるようになった。式や数値を変えるたびに選び直してきたので、
// 3年目の始めまで届く最初のシードを探す形にした（足場）
const RT_SEED = Array.from({ length: 40 }, (_, i) => i + 1).find((seed) => playAll(seed, 'balanced').filter(isStart).length >= 4);
const RT_PLAY = playAll(RT_SEED, 'balanced');
const RT_STARTS = RT_PLAY.filter(isStart);
const YEAR1 = RT_STARTS[0];

test('T-303 足場：往復を見るシードは3年目の年の始めまで届き、年の始めは create のあとと nextYear のあとだけ', () => {
  assert.ok(RT_STARTS.length >= 3, '3年目まで届かない');
  assert.deepEqual(RT_STARTS.slice(0, 3).map((s) => s.year), [1, 2, 3]);
  assert.equal(RT_PLAY[0], YEAR1);
  // 年の始め（phase year・day 0）は年に1つずつ
  assert.deepEqual(RT_STARTS.map((s) => s.year), RT_STARTS.map((_, i) => i + 1));
});

test('T-303 state の形の版：create の v は config.storage.stateVersion（いまは 1。M3 では変えない）', () => {
  assert.equal(config.storage.stateVersion, 1);
  for (const seed of [1, 2, 99]) assert.equal(E.create({ seed }).v, config.storage.stateVersion);
  for (const s of RT_STARTS) assert.equal(s.v, 1);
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
    run.money.adjust.push({ key: 'x', label: 'x', value: 1 });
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

test('T-303 toRun：年の始めでない state（予算会議の最中、year の day 2、企画会議、本番、結果、ending、finish のあと）は null', () => {
  const pick = (pred, label) => {
    const s = RT_PLAY.find(pred);
    assert.ok(s, label + ' の state が見つからない（足場）');
    return s;
  };
  const cases = [
    ['予算会議（回す前）', pick((s) => s.phase === 'budget' && !s.meeting.spun, 'budget')],
    ['予算会議（回したあと）', pick((s) => s.phase === 'budget' && s.meeting.spun, 'budget spun')],
    ['year の day 2', pick((s) => s.phase === 'year' && s.day === 2, 'year day 2')],
    ['year の day 0 より先', pick((s) => s.phase === 'year' && s.day > 2, 'year day>2')],
    ['企画会議', pick((s) => s.phase === 'plan', 'plan')],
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
    ['v 2', (r) => (r.v = 2)],
    ['v 文字列', (r) => (r.v = '1')],
    ['game が違う', (r) => (r.game = 'kyu')],
    ['phase が show', (r) => (r.phase = 'show')],
    ['day 1', (r) => (r.day = 1)],
    ['day 2', (r) => (r.day = 2)], // T-409（宿題 H-043 (3)）：4月3日（予算会議の日）。day 1 だけでは day 2 を緩めても通しのテストしか落ちない
    ['done が空でない', (r) => (r.done = ['budget'])],
    ['event がある', (r) => (r.event = { key: 'budget', day: 0, random: false })],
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
      const action = Dopa.sim.decide(a, 'balanced');
      assert.equal(json(Dopa.sim.decide(b, 'balanced')), json(action), s.year + '年目 ' + steps + '歩目：AI の操作が違う');
      const ra = E.apply(a, action);
      const rb = E.apply(b, action);
      assert.equal(json(rb.events), json(ra.events), s.year + '年目 ' + steps + '歩目：イベントが違う');
      assert.equal(json(rb.state), json(ra.state), s.year + '年目 ' + steps + '歩目：state が違う');
      a = ra.state;
      b = rb.state;
      if ((isStart(a) && a.year === s.year + 1) || a.phase === 'ending') break;
    }
    assert.ok(steps > 50 && steps < 5000, s.year + '年目：1年分を進めていない（' + steps + '歩）');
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
  run.money.adjust.push({ key: 'x', label: 'x', value: 1 });
  assert.equal(json(state), after, 'run と state が中身を分け合っている');
  // resume を何度呼んでも同じ
  assert.equal(json(S.resume(S.toRun(YEAR1))), json(YEAR1));
  assert.equal(json(S.resume(S.toRun(YEAR1))), json(YEAR1));
});

test('T-303 seed 1〜5 を終わりまで遊ぶと、年の始めの state はどれも toRun → resume で同じ state に戻り、ほかの state はどれも toRun が null', () => {
  for (let seed = 1; seed <= 5; seed += 1) {
    const all = playAll(seed, seed % 2 ? 'balanced' : 'popular');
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
  r.money.self = r;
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
  ['v が 2', () => badRun((r) => (r.v = 2))],
  ['v が文字列の 1', () => badRun((r) => (r.v = '1'))],
  ['phase が show', () => badRun((r) => (r.phase = 'show'))],
  ['phase が budget', () => badRun((r) => (r.phase = 'budget'))],
  ['day が 2', () => badRun((r) => (r.day = 2))],
  ['day が文字列の 0', () => badRun((r) => (r.day = '0'))],
  ['finished が true', () => badRun((r) => (r.finished = true))],
  ['ending がある', () => badRun((r) => (r.ending = { reason: 'retired' }))],
  ['done が空でない', () => badRun((r) => (r.done = ['budget']))],
  ['event がある', () => badRun((r) => (r.event = { key: 'budget', day: 0, random: false }))],
  ['singers がない', () => badRun((r) => delete r.singers)],
  ['money がない', () => badRun((r) => delete r.money)],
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
  ['view が例外を投げる形（money が null）', () => badRun((r) => (r.money = null))],
  ['advance が例外を投げる形（counts の中身がない）', () => badRun((r) => (r.counts = {}))],
  ['advance が例外を投げる形（happened が null）', () => badRun((r) => (r.happened = null))],
  ['循環している', cyclic],
  ['読むと例外を投げるキー', throwingGetter],
  ['BigInt が入っている', () => badRun((r) => (r.borrow = BigInt(1)))],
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
  // T-703（docs/api.md 12.6）：声がけのキーは、M6 までの形の保存にはないので、欠けていれば年の始めの値で埋めて読む（前の期待：どのキーも欠けたら null）
  const FILLED = ['booking', 'bookings', 'grudges', 'surged', 'retiring', 'suspended', 'binds', 'broken', 'air', 'lastPlan', 'hitCount', 'season', 'shown']; // season・shown は T-734（夏フェスと流行り・札に出た歌手）、air・lastPlan・hitCount は T-721（毎年ちがう企画会議）、 binds・broken は T-707（スポンサーの縛り）、 grudges は T-704（T-703 までの形の保存にはない）、surged は D-079（今年の話題）、retiring は T-705（引退宣言）、suspended は T-706（活動自粛）
  assert.ok(S.resume(plain(YEAR1)), '足場：元の run が読めない');
  for (const k of keys) {
    if (FILLED.includes(k)) assert.equal(json(S.resume(badRun((r) => delete r[k]))[k]), json(YEAR1[k]), 'キー ' + k + ' を埋めて読む');
    else assert.equal(S.resume(badRun((r) => delete r[k])), null, 'キー ' + k + ' がなくても読めた');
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
  D2.config.storage.stateVersion = 2;
  const s2 = D2.engine.create({ seed: 3 });
  assert.equal(s2.v, 2, 'create が定数を読んでいない');
  const run2 = D2.save.toRun(s2);
  assert.ok(run2, 'toRun が定数を読んでいない');
  assert.ok(D2.save.resume(run2), 'resume が定数を読んでいない');
  assert.equal(D2.save.toRun(oldRun), null, '前の版の state を toRun した');
  assert.equal(D2.save.resume(oldRun), null, '前の版の run を resume した');
  // v のほかは同じ
  assert.equal(json(Object.assign({}, run2, { v: 1 })), json(oldRun));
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
// money・counts・offers・cast の中が壊れた run は、view と最初の advance を通ってしまう（T-303 の qa、回163・169・170）ので、
// 入口の形の検査で null にする。形だけを見る（値が空・0 かどうか、数の範囲は見ない＝D-052 (3)）
// ---------------------------------------------------------------------------

const NESTED_BAD = [
  // money（money.js の頭の注：{ decided, meeting, adjust: [{ key, label, value }], spend: [{ key, label, value }] }）
  ['money.adjust が文字列', (r) => (r.money.adjust = 'x')],
  ['money.adjust が null', (r) => (r.money.adjust = null)],
  ['money.adjust がない', (r) => delete r.money.adjust],
  ['money.adjust がオブジェクト', (r) => (r.money.adjust = { value: 1 })],
  ['money.adjust の行が数', (r) => (r.money.adjust = [1])],
  ['money.adjust の行が null', (r) => (r.money.adjust = [null])],
  ['money.adjust の行が配列', (r) => (r.money.adjust = [[1]])],
  ['money.adjust の行に value がない', (r) => (r.money.adjust = [{ key: 'x', label: 'x' }])],
  ['money.adjust の行の value が文字列', (r) => (r.money.adjust = [{ key: 'x', label: 'x', value: '1' }])],
  ['money.adjust の行の value が null（NaN を保存した形）', (r) => (r.money.adjust = [{ key: 'x', label: 'x', value: null }])],
  ['money.spend が文字列', (r) => (r.money.spend = 'x')],
  ['money.spend がない', (r) => delete r.money.spend],
  ['money.spend の行が文字列', (r) => (r.money.spend = ['x'])],
  ['money.spend の行の value が文字列', (r) => (r.money.spend = [{ key: 'x', label: 'x', value: '1' }])],
  ['money が {}', (r) => (r.money = {})],
  ['money.decided が文字列', (r) => (r.money.decided = 'false')],
  ['money.decided がない', (r) => delete r.money.decided],
  ['money.meeting が null', (r) => (r.money.meeting = null)],
  ['money.meeting が文字列', (r) => (r.money.meeting = '0')],
  // counts（uta.js の emptyCounts：{ steps: { month, week, day }, opened, spins: { budget, booking, bookingReach, offer, search }, show, performs }）
  ['counts.steps がない', (r) => delete r.counts.steps],
  ['counts.steps が null', (r) => (r.counts.steps = null)],
  ['counts.steps が数', (r) => (r.counts.steps = 0)],
  ['counts.steps が配列', (r) => (r.counts.steps = [0, 0, 0])],
  ['counts.steps が {}', (r) => (r.counts.steps = {})],
  ['counts.steps.month が文字列', (r) => (r.counts.steps.month = '0')],
  ['counts.steps.day がない', (r) => delete r.counts.steps.day],
  ['counts.steps に数でない余分なキー', (r) => (r.counts.steps.extra = 'x')],
  ['counts.spins がない', (r) => delete r.counts.spins],
  ['counts.spins が文字列', (r) => (r.counts.spins = 'x')],
  ['counts.spins が {}', (r) => (r.counts.spins = {})],
  ['counts.spins.search が null', (r) => (r.counts.spins.search = null)], // T-701（企画書16.1）：前は counts.spins.train
  ['counts.spins.offer がない', (r) => delete r.counts.spins.offer],
  ['counts.opened が文字列', (r) => (r.counts.opened = '0')],
  ['counts.show がない', (r) => delete r.counts.show],
  ['counts.performs が null', (r) => (r.counts.performs = null)],
  // offers（casting.js の頭の注：{ declined: [id], holds: { id: 回数 }, last: { singerId, answer } | null }）
  ['offers が {}', (r) => (r.offers = {})],
  ['offers.holds が文字列（H-043 (4)）', (r) => (r.offers.holds = 'x')],
  ['offers.holds が null', (r) => (r.offers.holds = null)],
  ['offers.holds が配列', (r) => (r.offers.holds = [])],
  ['offers.holds がない', (r) => delete r.offers.holds],
  ['offers.holds の回数が文字列', (r) => (r.offers.holds = { sg1: '1' })],
  ['offers.holds の回数が null', (r) => (r.offers.holds = { sg1: null })],
  ['offers.declined が文字列', (r) => (r.offers.declined = 'sg1')],
  ['offers.declined がない', (r) => delete r.offers.declined],
  ['offers.declined の中が数', (r) => (r.offers.declined = [1])],
  ['offers.last が数', (r) => (r.offers.last = 5)],
  ['offers.last が配列', (r) => (r.offers.last = [])],
  ['offers.last がない', (r) => delete r.offers.last],
  // cast（uta.js の頭の注：[{ id, fee, feeKey, team }]）
  ['cast の中が数（H-043 (4)）', (r) => (r.cast = [1])],
  ['cast の中が null', (r) => (r.cast = [null])],
  ['cast の中が文字列', (r) => (r.cast = ['sg1'])],
  ['cast の中の id が数', (r) => (r.cast = [{ id: 1, fee: 1, feeKey: 'standard', team: null }])],
  ['cast の中に fee がない', (r) => (r.cast = [{ id: 'sg1', feeKey: 'standard', team: null }])],
  ['cast の中の fee が文字列', (r) => (r.cast = [{ id: 'sg1', fee: '1', feeKey: 'standard', team: null }])],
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

test('T-409 resume：money.adjust が文字列の run は null（D-052 (2)。T-303 では view と最初の advance を通っていた形）', () => {
  const run = badRun((r) => (r.money.adjust = 'x'));
  // 足場：この run は年の始めの8条件と一番上のキーの種類（RUN_SHAPE）を満たし、view と最初の advance も例外を出さない
  assert.ok(S.toRun(run), '足場：年の始めでない');
  assert.doesNotThrow(() => E.view(run));
  assert.doesNotThrow(() => E.apply(run, { type: 'advance' }));
  assert.equal(S.resume(run), null);
});

test('T-409 resume：入れ子の検査が見る counts のキーは create の counts と同じ（steps・spins のキーを1つ消すと null。T-716 で足した2つは、前の版の保存のために 0 で埋めて読む）', () => {
  const c = YEAR1.counts;
  const FILLED = ['booking', 'bookingRounds', 'bookingReach']; // bookingRounds は T-734
  assert.deepEqual(Object.keys(c), ['steps', 'opened', 'spins', 'show', 'performs']);
  for (const k of Object.keys(c)) assert.equal(S.resume(badRun((r) => delete r.counts[k])), null, 'counts.' + k + ' がなくても読めた');
  for (const group of ['steps', 'spins']) {
    for (const k of Object.keys(c[group])) {
      const less = S.resume(badRun((r) => delete r.counts[group][k]));
      if (group === 'spins' && FILLED.includes(k)) assert.deepEqual(plain(less), plain(YEAR1));
      else assert.equal(less, null, 'counts.' + group + '.' + k + ' がなくても読めた');
      assert.equal(S.resume(badRun((r) => (r.counts[group][k] = 'x'))), null, 'counts.' + group + '.' + k + ' が "x" でも読めた');
    }
  }
  for (const k of Object.keys(YEAR1.money)) assert.equal(S.resume(badRun((r) => delete r.money[k])), null, 'money.' + k + ' がなくても読めた');
  for (const k of Object.keys(YEAR1.offers)) assert.equal(S.resume(badRun((r) => delete r.offers[k])), null, 'offers.' + k + ' がなくても読めた');
});

test('T-409 resume：入れ子が正しい形なら、空でなくても読める（年の途中の本物の money・counts・offers・cast の形を年の始めの run に入れても null にしない）', () => {
  // 足場：打診のあと（cast・offers が埋まり、money に協賛・出演料の行があり、counts が数えている）の本物の state
  const mid = RT_PLAY.find((s) => s.phase === 'announce');
  assert.ok(mid, '足場：出場歌手の発表の state がない');
  assert.ok(mid.cast.length > 0 && mid.money.adjust.length > 0 && mid.money.spend.length > 0 && mid.counts.spins.offer > 0, '足場：中身が空');
  const withHolds = plain(mid.offers);
  withHolds.holds = { sg1: 1, sg2: 2 };
  withHolds.declined = ['sg3'];
  withHolds.last = { singerId: 'sg1', answer: 'hold' };
  const grafts = [
    ['money', (r) => (r.money = plain(mid.money))],
    ['counts', (r) => (r.counts = plain(mid.counts))],
    ['offers', (r) => (r.offers = withHolds)],
    ['cast', (r) => (r.cast = plain(mid.cast))],
    ['余分なキー', (r) => {
      r.money.adjust = [{ key: 'x', label: 'x', value: -1.5, extra: [1] }];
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
    const policy = seed % 2 ? 'popular' : 'balanced';
    // 1年目の始めから遊ぶ
    for (const s of playAll(seed, policy).filter(isStart)) {
      assert.equal(json(S.resume(JSON.parse(json(S.toRun(s))))), json(s), 'seed ' + seed + ' ' + s.year + '年目');
      checked += 1;
    }
  }
  // 続きから：2年目の始めの run を resume して遊び続け、そのあとの年の始めの run も通る
  for (const seed of [7, 11, 23]) {
    const second = playAll(seed, 'balanced').filter(isStart)[1];
    if (!second) continue;
    let s = S.resume(JSON.parse(json(S.toRun(second))));
    assert.ok(s);
    for (let i = 0; i < 40000 && !s.finished; i += 1) {
      if (isStart(s)) {
        assert.equal(json(S.resume(JSON.parse(json(S.toRun(s))))), json(s), '続きから seed ' + seed + ' ' + s.year + '年目');
        checked += 1;
      }
      s = E.apply(s, Dopa.sim.decide(s, 'balanced')).state;
    }
  }
  assert.ok(checked >= 80, '確かめた年の始めが少ない（' + checked + '）');
});
