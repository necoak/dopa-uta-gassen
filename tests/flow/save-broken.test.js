'use strict';
// 壊れた保存・古い形の保存を読んでも止まらないことの自動テスト（持ち主：qa。T-305 の完了条件3・9。docs/api.md 8節・8.1節、企画書9節・D-004・D-052）。
//
// 通しプレイで作った**本物の保存の文字列**（年の始めの run を `Dopa.save.serialize` したもの）を、わざと壊して `Dopa.save.parse`・`resume` に通す。
// 決まり（docs/api.md 8節・8.1節）：どんな入力でも例外を投げない。読めないものは null か `broken` true。読める最高記録は残る。
// （保存データを読み書きする ui の道具は save-storage.test.js が見る。ここは文字列と run の形だけ）
//
//   (1) 文字列をいろいろな位置で切る：どの位置で切っても（先頭を落としても）、例外なく broken で、best も run も null。全部あれば broken でない
//   (2) キーを消す：format → 全部読めない。best か run のキー（と best の4つの数）→ 読めたほうを返して broken。run の中のキー（create の state のキー全部）→ resume が null
//   (3) 型を変える：top-level の format・best・run、best の4つの数、run の中のキー全部を、null・文字列・数・真偽・配列・オブジェクト・Infinity・負の数に替える。
//       例外を投げない。resume は null か、書いてあるとおりの中身の state（resume は中身を直さない）。元が数・文字列・真偽・配列・オブジェクト（空でない形）のキーを
//       別の種類に替えたものは resume が null
//   (4) `v`・phase・day・done・event・finished・ending・game・singers・rng・seed・year・mode を決まりの外にする（docs/api.md 8.1節の「読めない」の一覧）→ resume が null
//   (5) 読める最高記録は残る：run が読めなくても best は返り、best が読めなくても run は返る
//   (6) 深い壊れ（D-052。T-804 で M8 の新しい state の形に直した：history・singers・relations・feed の要素が null、歌手の id や届く世代がない、
//       counts・air・cast・target が壊れている …）：resume が null にするか、通すなら遊ぶと例外が出る（＝画面の守りが要る）。通して遊びきれてしまう形は、その旨を数える
//       （画面の守りの確かめは save-storage.test.js と docs/qa/save-check.tpl.js の m9）。
//       歌手の genre・farewells が壊れた保存は、読めてしまって途中で例外になることがある（宿題 H-081）。must にはせず、数える

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');
const S = require('./save-driver.js');

const BEST = { years: 4, bestRating: 30.5, rivalWins: 1, legendCount: 2, mode: 'balanced' };

// 本物の通しプレイから、年の始めの run を集める（seed 5001・5002 と 9001 の年の始め）。3年目以上の run を含む
function realRuns() {
  const { Dopa, E } = D.load();
  const runs = [];
  for (const seed of [5001, 5002, 5003]) {
    const ys = S.yearStarts(E, Dopa, seed);
    for (const st of ys.starts) runs.push({ seed, year: st.year, run: st });
  }
  const long = D.load();
  long.Dopa.config.producer.targetStart = 5;
  const ys = S.yearStarts(long.E, long.Dopa, 9001, { chooser: (s, a, rnd) => D.pickAction(a, rnd) });
  for (const st of ys.starts) runs.push({ seed: 9001, year: st.year, run: st });
  return runs;
}

const { Dopa, E } = D.load();
const REAL = realRuns();
const REAL_PICK = [REAL[0], REAL.find((r) => r.year === 2), REAL.find((r) => r.year >= 3)];
const textOf = (run, best) => Dopa.save.serialize({ best: best === undefined ? BEST : best, run });
const clone = (x) => JSON.parse(JSON.stringify(x));
const kindOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v);

// parse は例外を投げず、{ best, run, broken } の形を返す
function parseSafe(text) {
  let r;
  assert.doesNotThrow(() => { r = Dopa.save.parse(text); }, `parse が例外を投げた（${String(text).slice(0, 60)}）`);
  assert.deepStrictEqual(Object.keys(r), ['best', 'run', 'broken'], 'parse の戻りのキーが best・run・broken でない');
  assert.equal(typeof r.broken, 'boolean');
  return r;
}
function resumeSafe(run) {
  let r;
  assert.doesNotThrow(() => { r = Dopa.save.resume(run); }, 'resume が例外を投げた');
  assert.ok(r === null || (r && typeof r === 'object' && !Array.isArray(r)), `resume の戻りが null か state でない（${typeof r}）`);
  return r;
}

test('足場：本物の保存の文字列に、1年目・2年目・3年目以降の年の始めがある。全部読めて broken でなく、resume できる', () => {
  assert.ok(REAL.some((r) => r.year === 1) && REAL.some((r) => r.year === 2) && REAL.some((r) => r.year >= 3), '年の始めの run が足りない');
  for (const r of REAL) {
    const p = parseSafe(textOf(r.run));
    assert.equal(p.broken, false);
    assert.deepStrictEqual(D.plain(p.best), BEST);
    const s = resumeSafe(p.run);
    assert.ok(s, `seed ${r.seed}・${r.year}年目の run が resume できない`);
    assert.equal(JSON.stringify(s), JSON.stringify(r.run));
    // resume は run とは別のオブジェクトを返す：返したあとで run を書き換えても state は変わらない（docs/api.md 8.1節）
    assert.notStrictEqual(s, p.run, 'resume が run と同じオブジェクトを返した');
    const frozen = JSON.stringify(s);
    p.run.year = 999;
    p.run.singers.length = 0;
    assert.equal(JSON.stringify(s), frozen, 'run を書き換えたら resume した state も変わった');
  }
});

test('(1) 本物の保存の文字列を、いろいろな位置で切る（先頭から・後ろから）：例外なく broken で、best も run も読めない。全部あれば broken でない', () => {
  let cases = 0;
  for (const r of REAL_PICK) {
    const text = textOf(r.run);
    const cuts = new Set();
    for (let i = 0; i <= Math.min(160, text.length); i += 1) cuts.add(i); // 頭のほうは全部の位置
    for (let i = 0; i < text.length; i += 97) cuts.add(i);
    for (let i = Math.max(0, text.length - 60); i < text.length; i += 1) cuts.add(i); // 終わりのほうも全部の位置
    for (const i of cuts) {
      const head = parseSafe(text.slice(0, i));
      assert.equal(head.broken, true, `先頭 ${i} 文字で切ったものが broken にならない`);
      assert.equal(head.best, null, `先頭 ${i} 文字で切ったのに best が返った`);
      assert.equal(head.run, null, `先頭 ${i} 文字で切ったのに run が返った`);
      assert.equal(resumeSafe(head.run), null);
      if (i > 0) {
        const tail = parseSafe(text.slice(i)); // 先頭を落とす（後ろ側だけ残る）
        assert.equal(tail.broken, true, `先頭 ${i} 文字を落としたものが broken にならない`);
        assert.equal(tail.run, null);
      }
      cases += 1;
    }
    const whole = parseSafe(text);
    assert.equal(whole.broken, false, '切らない文字列が broken');
    assert.ok(resumeSafe(whole.run), '切らない文字列の run が resume できない');
  }
  assert.ok(cases >= 400, `切る位置の数 ${cases}`);
});

test('(1b) 文字列でないもの（数・真偽・配列・オブジェクト・関数）と、JSON でないもの、JSON だが保存の形でないものは、例外なく broken で読めない', () => {
  const inputs = [0, 1, true, false, [], [1], {}, { format: 2 }, () => 1, Symbol('x'), NaN, '', ' ', 'null', '[]', '0', '"x"', 'true', '{', '{}', '{"format":2}', '{"format":"2","best":null,"run":null}',
    '{"format":1,"records":[]}', '{"format":3,"best":null,"run":null}', '{"best":null,"run":null}', '\u0000', '{"format":2,"best":null,"run":null}x', 'undefined', 'NaN'];
  for (const x of inputs) {
    const p = parseSafe(x);
    assert.equal(p.broken, true, `${String(x).slice(0, 40)} が broken にならない`);
    assert.equal(p.best, null);
    assert.equal(p.run, null);
  }
  // まだ何も保存していない（null・undefined）は broken でない
  for (const x of [null, undefined]) {
    const p = parseSafe(x);
    assert.deepStrictEqual(D.plain(p), { best: null, run: null, broken: false });
  }
});

test('(2) キーを消す：format → 全部読めない／best・run のキー → 読めたほうを返して broken／run の中のキーは create の state のキーのどれがなくても resume が null', () => {
  for (const r of REAL_PICK) {
    const obj = JSON.parse(textOf(r.run));
    // format を消す
    const noFormat = clone(obj);
    delete noFormat.format;
    const pf = parseSafe(JSON.stringify(noFormat));
    assert.deepStrictEqual(D.plain(pf), { best: null, run: null, broken: true }, 'format がないものは全部読めない');
    // best を消す：run は読める
    const noBest = clone(obj);
    delete noBest.best;
    const pb = parseSafe(JSON.stringify(noBest));
    assert.equal(pb.broken, true);
    assert.equal(pb.best, null);
    assert.ok(resumeSafe(pb.run), 'best がなくても run は読める');
    // run を消す：best は読める
    const noRun = clone(obj);
    delete noRun.run;
    const pr = parseSafe(JSON.stringify(noRun));
    assert.equal(pr.broken, true);
    assert.equal(pr.run, null);
    assert.deepStrictEqual(D.plain(pr.best), BEST, 'run がなくても best は読める');
    // best の4つの数を1つずつ消す
    for (const k of ['years', 'bestRating', 'rivalWins', 'legendCount']) {
      const o = clone(obj);
      delete o.best[k];
      const p = parseSafe(JSON.stringify(o));
      assert.equal(p.broken, true, `best.${k} がないのに broken でない`);
      assert.equal(p.best, null, `best.${k} がないのに best が返った`);
      assert.ok(resumeSafe(p.run), `best.${k} がなくても run は読める`);
    }
    // best の mode を消す：読める（mode は余分な項目）
    const noMode = clone(obj);
    delete noMode.best.mode;
    assert.equal(parseSafe(JSON.stringify(noMode)).broken, false, 'best.mode がなくても broken にしない');
    // run の中のキーを1つずつ消す：parse は通り、resume は null。
    // T-804：M8 の新しい state に、前の版の保存を埋めて読む道はない（D-107 (a4)「古い保存の続きは読まない」）。どのキーがなくても null
    let n = 0;
    for (const k of Object.keys(r.run)) {
      const o = clone(obj);
      delete o.run[k];
      const p = parseSafe(JSON.stringify(o));
      assert.equal(p.broken, false, `run.${k} を消しても parse は通る（中身は resume が見る）`);
      assert.equal(resumeSafe(p.run), null, `run.${k} がないのに resume が通った（seed ${r.seed}・${r.year}年目）`);
      n += 1;
    }
    // 空回りでない：create の state のキーを1つも欠かさず消した
    assert.equal(n, Object.keys(Dopa.engine.create({ seed: 1 })).length, `run のキーの数 ${n} が create の state のキーの数と違う`);
  }
});

test('(3) 型を変える：top-level と best の数と run の中のキー全部を、いろいろな値に替えても例外を投げない。resume は null か書いてあるとおりの state。種類が違えば null', () => {
  const values = [
    ['null', null], ['文字列', 'x'], ['数字の文字列', '1'], ['0', 0], ['-1', -1], ['true', true], ['配列', []], ['中身つき配列', [null]], ['空のオブジェクト', {}], ['Infinity', '__INF__'],
  ];
  const text = (o) => JSON.stringify(o).replace('"__INF__"', '1e999');
  let resumed = 0;
  let nulled = 0;
  let combos = 0;
  // null も入る「オブジェクトか null」のキー（lastYear など）：どの本物の run かで null のことがある。null への置き換えは種類違いに数えない
  const nullable = new Set();
  for (const r of REAL) for (const k of Object.keys(r.run)) if (r.run[k] === null) nullable.add(k);
  for (const r of REAL_PICK) {
    const obj = JSON.parse(textOf(r.run));
    // top-level
    for (const k of ['format', 'best', 'run']) {
      for (const [, v] of values) {
        const o = clone(obj);
        o[k] = v;
        const p = parseSafe(text(o));
        if (k === 'format') assert.deepStrictEqual(D.plain(p), { best: null, run: null, broken: true }, `format=${JSON.stringify(v)} が読めてしまう`);
        else if (k === 'best' && v === null) assert.equal(p.broken, false, 'best が null は「まだない」で broken でない');
        else if (k === 'run' && v === null) assert.equal(p.broken, false, 'run が null は「続きがない」で broken でない');
        else if (k === 'run' && v && typeof v === 'object' && !Array.isArray(v)) assert.equal(resumeSafe(p.run), null, '中身のない run は resume できない');
        else if (k === 'run') assert.deepStrictEqual([p.run, p.broken, D.plain(p.best)], [null, true, BEST], `run=${JSON.stringify(v)}：run は読めず broken。best は残る`);
        else assert.deepStrictEqual([p.best, p.broken], [null, true], `best=${JSON.stringify(v)}：best は読めず broken`);
        if (k !== 'run') resumeSafe(p.run);
      }
    }
    // best の4つの数
    for (const k of ['years', 'bestRating', 'rivalWins', 'legendCount']) {
      for (const [, v] of values) {
        const o = clone(obj);
        o.best[k] = v;
        const p = parseSafe(text(o));
        // 有限の数（0・-1）は読める。ほかは読めず broken（docs/api.md 8節：best の4つの数のどれかが有限の数でない）
        const finite = typeof v === 'number';
        assert.equal(p.broken, !finite, `best.${k}=${JSON.stringify(v)} の読み方が決まりと違う`);
        if (finite) assert.equal(p.best[k], v);
        else assert.equal(p.best, null);
        assert.ok(resumeSafe(p.run), 'best が読めなくても run は読める');
      }
    }
    // run の中のキー
    for (const k of Object.keys(r.run)) {
      const orig = r.run[k];
      for (const [name, v] of values) {
        const o = clone(obj);
        o.run[k] = v;
        const p = parseSafe(text(o));
        assert.equal(p.broken, false, `run.${k} を ${name} にしても parse は通る`);
        const s = resumeSafe(p.run);
        if (s) {
          // resume は中身を直さない：書いてあるとおりの state
          const expect = JSON.parse(text(o)).run;
          assert.equal(JSON.stringify(s), JSON.stringify(expect), `run.${k}=${name}：resume が中身を変えた`);
          resumed += 1;
        } else nulled += 1;
        // 元が数・文字列・真偽・配列・オブジェクトのキーを、種類の違う値に替えたら読めない（null どうしの入れ替えは除く）。
        // 例外：元が空のオブジェクト・配列のキーは、中身の種類を決められないので数えない（元が空の配列に空でない配列、など）
        const sameKind = kindOf(orig) === kindOf(JSON.parse(text({ v })).v);
        combos += 1;
        if (!sameKind && ['number', 'string', 'boolean', 'array', 'object'].includes(kindOf(orig)) && !((v === null || name === 'Infinity') && nullable.has(k))) { // Infinity は JSON の往復で null になる
          assert.equal(s, null, `run.${k}（元は ${kindOf(orig)}）を ${name} にしたのに resume が通った（seed ${r.seed}・${r.year}年目）`);
        }
      }
    }
  }
  // T-804：run のキーが約45→29に減ったので、前の下限（約1350通りのうち 1000 が null。74%）を割合でそろえる
  assert.equal(nulled + resumed, combos, '数え落とし');
  assert.ok(combos >= 29 * values.length * REAL_PICK.length, `試した形 ${combos}`);
  assert.ok(nulled >= combos * 0.74, `resume が null にした形 ${nulled}／${combos}`);
  console.log('save-broken 型を変える：', JSON.stringify({ combos, nulled, resumed }));
  assert.ok(resumed >= 10, `resume が通した形 ${resumed}（同じ種類に替えたものがあるはず）`);
});

test('(4) 読めない run（docs/api.md 8.1節の一覧）：game・v・phase・day・done・event・finished・ending・singers・rng・seed・year・mode が決まりの外なら resume は null', () => {
  const base = REAL_PICK[1].run;
  const bad = {
    game: ['yakyu', '', null, 1],
    v: [undefined, 0, 1, 3, 99, -1, '1', null, 1.5, NaN],
    phase: ['budget', 'ending', 'show', 'nope', null],
    day: [1, 2, 100, -1, '0', null, NaN],
    done: [['budget'], ['x'], null, 'x'],
    event: [{ key: 'plan' }, {}, 'x'],
    finished: [true, 1, null],
    ending: [{}, { reason: 'fired' }, 'x', 0],
    singers: [[], null, {}, 'x'],
    rng: [NaN, 'x', null, Infinity],
    seed: ['x', null, NaN],
    year: [0, -1, 1.5, '2', null, NaN],
    mode: ['nope', '', null, 0],
  };
  let n = 0;
  for (const [k, list] of Object.entries(bad)) {
    for (const v of list) {
      const o = clone(base);
      if (v === undefined) delete o[k];
      else if (typeof v === 'number' && !Number.isFinite(v)) o[k] = '__X__';
      else o[k] = v;
      const text = JSON.stringify(o).replace('"__X__"', v === Infinity ? '1e999' : 'null');
      const p = parseSafe(JSON.stringify({ format: 2, best: BEST, run: JSON.parse(text) }));
      assert.equal(p.broken, false);
      assert.equal(resumeSafe(p.run), null, `run.${k}=${String(v)} なのに resume が通った`);
      n += 1;
    }
  }
  assert.ok(n >= 50, `${n} 通り`);
  // resume の入口：オブジェクトでないもの
  for (const x of [null, undefined, 0, 1, 'x', '', true, [], [base], () => 1, NaN]) assert.equal(resumeSafe(x), null, `resume(${String(x)})`);
  // 循環・BigInt は JSON で往復できないので null（例外にならない）
  const circ = clone(base);
  circ.self = circ;
  assert.equal(resumeSafe(circ), null, '循環する run');
  assert.equal(resumeSafe(Object.assign(clone(base), { big: 10n })), null, 'BigInt を含む run');
  // 読むと例外を投げるキーを持つ run
  const trap = clone(base);
  Object.defineProperty(trap, 'singers', { get() { throw new Error('読めない'); }, enumerable: true });
  assert.equal(resumeSafe(trap), null, '読むと例外を投げるキー');
  // 元は書き換えない
  const keep = JSON.stringify(base);
  Dopa.save.resume(base);
  assert.equal(JSON.stringify(base), keep, 'resume が run を書き換えた');
});

test('(5) 読める最高記録は残る：run が読めなくても best は返り、best が読めなくても run は返る。run が古い版（v）でも best は返る', () => {
  const run = REAL_PICK[1].run;
  for (const bad of ['x', 0, true, [], [run], null]) {
    const p = parseSafe(JSON.stringify({ format: 2, best: BEST, run: bad }));
    assert.deepStrictEqual(D.plain(p.best), BEST, `run=${JSON.stringify(bad)}：best が残らない`);
    assert.equal(p.run, null);
    assert.equal(p.broken, bad !== null, `run=${JSON.stringify(bad)}：broken の知らせ`);
  }
  for (const bad of ['x', 0, true, [], {}, { years: 'x' }, { years: 1, bestRating: 1, rivalWins: 1 }, { years: null, bestRating: 1, rivalWins: 1, legendCount: 1 }]) {
    const p = parseSafe(JSON.stringify({ format: 2, best: bad, run }));
    assert.equal(p.best, null);
    assert.equal(p.broken, true);
    assert.ok(resumeSafe(p.run), `best=${JSON.stringify(bad)}：run が残らない`);
  }
  // 古い版・別の局面の run：parse は通り（best は返る）、resume が null
  for (const [k, v] of [['v', 0], ['v', 1], ['phase', 'budget'], ['day', 1]]) {
    const o = clone(run);
    o[k] = v;
    const p = parseSafe(JSON.stringify({ format: 2, best: BEST, run: o }));
    assert.equal(p.broken, false);
    assert.deepStrictEqual(D.plain(p.best), BEST);
    assert.equal(resumeSafe(p.run), null, `${k}=${v}`);
  }
  // 余分なキーは捨てる（broken にしない）：best の余分なキー、top-level の余分なキー
  const p = parseSafe(JSON.stringify({ format: 2, best: Object.assign({ extra: 1 }, BEST), run: null, junk: [1] }));
  assert.equal(p.broken, false);
  assert.deepStrictEqual(Object.keys(p.best).sort(), Object.keys(BEST).sort());
  // 往復：serialize は読めない best を null、オブジェクトでない run を null にして書く（例外なし）
  for (const d of [undefined, null, 0, 'x', [], {}, { best: 'x', run: 'y' }, { best: { years: NaN }, run: [] }]) {
    let t;
    assert.doesNotThrow(() => { t = Dopa.save.serialize(d); });
    const q = parseSafe(t);
    assert.equal(q.broken, false, `serialize(${JSON.stringify(d)}) を読み直すと broken`);
    assert.deepStrictEqual([q.best, q.run], [null, null]);
  }
});

// ---- (6) 深い壊れ ----
// 深い壊れの一覧。must：resume が null にするか、通すなら遊ぶと例外が出る（通って遊びきれてはいけない）。
// must でない形（passes）は、通して遊びきれるかもしれない（意味の壊れ）。歌手の genre・farewells（H-081）は、年によって遊びきれることも例外になることもある
const DEEP = {
  'history に null': { must: true, f: (r) => { r.history = [null]; } },
  'singers に null': { must: true, f: (r) => { r.singers.push(null); } },
  'singers[0] が数': { must: true, f: (r) => { r.singers[0] = 5; } },
  'singers[1].id がない': { must: true, f: (r) => { delete r.singers[1].id; } },
  'singers[0].reach がない': { must: true, f: (r) => { delete r.singers[0].reach; } },
  'relations に null': { must: true, f: (r) => { r.relations = [null]; } },
  'feed に null': { must: true, f: (r) => { r.feed = [null]; } },
  'counts.steps の値が文字列': { must: true, f: (r) => { r.counts.steps.month = 'x'; } },
  'air が {}': { must: true, f: (r) => { r.air = {}; } },
  'air.key が知らないキー': { must: true, f: (r) => { r.air.key = 'zzz'; } },
  'cast に数': { must: true, f: (r) => { r.cast = [5]; } },
  // 年の始めの cast は空（T-806。歌手は抽選で決まる）。1行だけ入れた壊れた形にする
  'cast の team が知らないキー': { must: true, f: (r) => { r.cast = [{ id: r.singers[0].id, team: 'x' }]; } },
  'cast の id が顔ぶれにない': { must: true, f: (r) => { r.cast = [{ id: 'nobody', team: 'shu' }]; } },
  'target が文字列': { must: true, f: (r) => { r.target = 'x'; } },
  'singers[0].genre が知らないキー': { must: false, f: (r) => { r.singers[0].genre = 'zzz'; } },
  'farewells に null': { must: false, f: (r) => { r.farewells = [null]; } },
  'judged が {}': { must: false, f: (r) => { r.judged = {}; } },
  'show が {}': { must: false, f: (r) => { r.show = {}; } },
};

// T-806 の抽選のキーの壊れ（年の始めの形でないもの。docs/api.md 13.4・13.8。D-117 (3)）。どれも resume は null（上の「must か数」より厳しい）。
// 上の DEEP の「守りが要る形の数」に混ぜない（混ぜると、null の数が増えて、その確かめが緩くなる）
const DRAW_DEEP = {
  'tickets が -1': (r) => { r.tickets = -1; },
  'tickets が 1.5': (r) => { r.tickets = 1.5; },
  'tickets が文字列': (r) => { r.tickets = '3'; },
  'tickets がない': (r) => { delete r.tickets; },
  'gacha が {}': (r) => { r.gacha = {}; },
  'gacha.stage が done': (r) => { r.gacha.stage = 'done'; },
  'gacha.pity が -1': (r) => { r.gacha.pity = -1; },
  'gacha.wheel に知らない企画': (r) => { r.gacha.wheel[0] = 'zzz'; },
  'gacha.wheel に同じ企画が2つ': (r) => { r.gacha.wheel[1] = r.gacha.wheel[0]; },
  'gacha.festId が顔ぶれにない': (r) => { r.gacha.festId = 'nobody'; },
  'gacha.seen が空でない': (r) => { r.gacha.seen = [r.singers[0].id]; },
  'cast が空でない（正しい形の1行）': (r) => { r.cast = [{ id: r.singers[0].id, team: 'shu' }]; },
  'choices が {}': (r) => { r.choices = {}; },
  'choices.theme が決まっている': (r) => { r.choices.theme = r.gacha.wheel[0]; },
  'choices.sponsor が決まっている': (r) => { r.choices.sponsor = 'x'; },
  'guest が決まっている': (r) => { r.guest = 'x'; },
};

test('(6b) 抽選のキーが年の始めの形でない run：resume は例外を投げず null', () => {
  let n = 0;
  for (const r of REAL_PICK) {
    assert.ok(resumeSafe(clone(r.run)), `${r.year}年目の始め：壊す前の run が resume できない`);
    for (const [name, f] of Object.entries(DRAW_DEEP)) {
      const run = clone(r.run);
      f(run);
      assert.equal(resumeSafe(run), null, `${name}（${r.year}年目の始め）`);
      n += 1;
    }
  }
  assert.ok(n >= Object.keys(DRAW_DEEP).length, `${n}`);
});

// resume した state を、year は advance・ほかは actions()[0] で ending まで遊ばせる。例外が出たらその文を、遊びきったら null を返す
function playOutFirst(s0) {
  let s = s0;
  try {
    for (let i = 0; i < 4000; i += 1) {
      const acts = E.actions(s);
      if (!acts.length) return { error: null, steps: i, state: s };
      s = E.apply(s, acts[0]).state;
      E.view(s);
    }
    return { error: '終わらない', steps: 4000, state: s };
  } catch (e) {
    return { error: String(e && e.message), steps: -1, state: s };
  }
}

test('(6) 深い壊れの run：resume は例外を投げない。null にするか、通すなら遊ぶと例外が出る（must の形）。通って遊べてしまう形があれば数える', () => {
  const summary = {};
  for (const r of REAL_PICK) {
    for (const [name, d] of Object.entries(DEEP)) {
      const run = clone(r.run);
      d.f(run);
      const s = resumeSafe(run);
      let outcome;
      if (!s) outcome = 'resume が null';
      else {
        const res = playOutFirst(s);
        outcome = res.error ? (res.error === '終わらない' ? '終わらない' : '遊ぶと例外') : '遊びきれた';
      }
      summary[name] = summary[name] || {};
      summary[name][outcome] = (summary[name][outcome] || 0) + 1;
      if (d.must) assert.ok(outcome === 'resume が null' || outcome === '遊ぶと例外', `${name}（${r.year}年目の始め）：resume を通って遊びきれた（画面の守りの必要がなくなった？ ならこの形を must から外す前に、resume の守りが入ったか見る）`);
      assert.notEqual(outcome, '終わらない', `${name}：遊んでも終わらず例外も出ない（止まる）`);
    }
  }
  // 画面の守り（ui.act・show の try/catch）が要る形が、実際にあること（なければこのテストは空回り）
  const needGuard = Object.values(summary).filter((o) => o['遊ぶと例外']).length;
  assert.ok(needGuard >= 5 || Object.values(summary).filter((o) => o['resume が null']).length >= 8, `遊ぶと例外になる形が ${needGuard} 個（守りが要る形がない。resume が強くなったなら、その旨を直す）`);
  console.log('save-broken 深い壊れ：', JSON.stringify(summary));
});
