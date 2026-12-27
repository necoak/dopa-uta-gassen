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
//   (6) 深い壊れ（D-052。回163 の qa の一覧：money.adjust が文字列・null・要素が null、money.spend が文字列、money が {}、offers が {}、counts.spins がない、history に null …）：
//       resume が null にするか、通すなら遊ぶと例外が出る（＝画面の守りが要る）。通して遊びきれてしまう形は、その旨を数える（画面の守りの確かめは save-storage.test.js と docs/qa/save-check.tpl.js の m9）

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

// 今年の空気の形（企画書16.9：空気が1つ・企画3つ・司会3人。id は config にあるもの）
function assertAir(air, what) {
  const c = Dopa.config.plan;
  assert.ok(air && c.airs.some((a) => a.key === air.key), `${what}：空気がない`);
  for (const [list, of] of [[air.themes, c.themes], [air.hosts, c.hosts]]) {
    assert.equal(new Set(list).size, 3, `${what}：3つでない ${JSON.stringify(list)}`);
    for (const id of list) assert.ok(of.some((x) => x.id === id), `${what}：config にない ${id}`);
  }
}

test('(2) キーを消す：format → 全部読めない／best・run のキー → 読めたほうを返して broken／run の中のキーは create の state のキー全部が resume で null', () => {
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
    // ただし T-703 で足した bookings・booking と、T-704 で足した grudges（外した歌手）・surged（今年の話題）、T-705 の retiring（引退を宣言した歌手）、
    // T-706 の suspended（活動自粛になった歌手）、T-707 の binds（今年の縛り）・broken（今年降りたスポンサー）は別（前の期待：全部のキーが null → 新しい期待：この8つは年の始めの
    // 既定の値で埋めて読む。企画書16.7「古い保存：そのまま続けられる」・docs/api.md 12.6・T-707 の完了条件の15。足す前の版の保存にはこのキーがない）
    // T-721（企画書16.9・docs/api.md 12.10「保存」）で足した lastPlan（null）・hitCount（0）・air も同じ。air は固定の値でなく、同じ年の始めの顔ぶれから
    // 作り直すので、「今年の空気の形で、企画と司会が3つずつ」を見る（あとの版で足したキーは、この一覧に足す）
    // T-734（企画書16.12・docs/api.md 12.12「保存」：版 v は 1 のまま、足りない分は年の始めの値で埋める）で足した season（夏フェスと流行り。どちらも
    // 年の始めはまだない）と shown（今年の札にもう出た歌手）も同じ
    const FILLED = { bookings: [], booking: null, grudges: [], surged: [], retiring: [], suspended: [], binds: [], broken: [], lastPlan: null, hitCount: 0, air: 'redraw', season: { fest: null, trend: null }, shown: [] };
    let n = 0;
    for (const k of Object.keys(r.run)) {
      const o = clone(obj);
      delete o.run[k];
      const p = parseSafe(JSON.stringify(o));
      assert.equal(p.broken, false, `run.${k} を消しても parse は通る（中身は resume が見る）`);
      if (Object.prototype.hasOwnProperty.call(FILLED, k)) {
        const back = resumeSafe(p.run);
        assert.ok(back, `run.${k} がないだけの保存が読めない（seed ${r.seed}・${r.year}年目）`);
        if (FILLED[k] === 'redraw') assertAir(back.air, `run.${k} の埋め方（seed ${r.seed}・${r.year}年目）`);
        else assert.deepStrictEqual(D.plain(back[k]), FILLED[k], `run.${k} の埋め方`);
        assert.deepStrictEqual(Object.keys(back).sort(), Object.keys(r.run).sort(), `run.${k}：埋めたあとのキーが create の state と違う`);
      } else {
        assert.equal(resumeSafe(p.run), null, `run.${k} がないのに resume が通った（seed ${r.seed}・${r.year}年目）`);
      }
      n += 1;
    }
    assert.ok(n >= 40, `run のキーが ${n} 個しかない`);
  }
});

test('(3) 型を変える：top-level と best の数と run の中のキー全部を、いろいろな値に替えても例外を投げない。resume は null か書いてあるとおりの state。種類が違えば null', () => {
  const values = [
    ['null', null], ['文字列', 'x'], ['数字の文字列', '1'], ['0', 0], ['-1', -1], ['true', true], ['配列', []], ['中身つき配列', [null]], ['空のオブジェクト', {}], ['Infinity', '__INF__'],
  ];
  const text = (o) => JSON.stringify(o).replace('"__INF__"', '1e999');
  let resumed = 0;
  let nulled = 0;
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
        // docs/api.md 12.10「保存」：air は「config にある id の3つ（なければ作り直す）」。空のオブジェクトは読めて、air だけ作り直される（ほかは書いてあるとおり）
        const redrawn = k === 'air' && s && JSON.stringify(v) === '{}';
        if (redrawn) assertAir(s.air, `run.air=${name}`);
        if (s) {
          // resume は中身を直さない：書いてあるとおりの state
          const expect = JSON.parse(text(o)).run;
          if (redrawn) expect.air = D.plain(s.air);
          assert.equal(JSON.stringify(s), JSON.stringify(expect), `run.${k}=${name}：resume が中身を変えた`);
          resumed += 1;
        } else nulled += 1;
        // 元が数・文字列・真偽・配列・オブジェクトのキーを、種類の違う値に替えたら読めない（null どうしの入れ替えは除く）。
        // 例外：元が空のオブジェクト・配列のキーは、中身の種類を決められないので数えない（元が空の配列に空でない配列、など）
        const sameKind = kindOf(orig) === kindOf(JSON.parse(text({ v })).v);
        if (!redrawn && !sameKind && ['number', 'string', 'boolean', 'array', 'object'].includes(kindOf(orig)) && !((v === null || name === 'Infinity') && nullable.has(k))) { // Infinity は JSON の往復で null になる
          assert.equal(s, null, `run.${k}（元は ${kindOf(orig)}）を ${name} にしたのに resume が通った（seed ${r.seed}・${r.year}年目）`);
        }
      }
    }
  }
  assert.ok(nulled >= 1000, `resume が null にした形 ${nulled}`);
  assert.ok(resumed >= 10, `resume が通した形 ${resumed}（同じ種類に替えたものがあるはず）`);
});

test('(4) 読めない run（docs/api.md 8.1節の一覧）：game・v・phase・day・done・event・finished・ending・singers・rng・seed・year・mode が決まりの外なら resume は null', () => {
  const base = REAL_PICK[1].run;
  const bad = {
    game: ['yakyu', '', null, 1],
    v: [undefined, 0, 2, 99, -1, '1', null, 1.5, NaN],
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
  for (const [k, v] of [['v', 0], ['v', 2], ['phase', 'budget'], ['day', 1]]) {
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
// 回163 の qa の一覧：resume を通るが遊ぶと落ちる run。must：回163 で「actions()[0] で遊ぶと落ちる」と確かめた形。
// 落ちる場所は、遊ぶ操作を選ぶ道（year は advance、ほかは actions()[0]）。ほかの形（passes）は、通して遊びきれるかもしれない（意味の壊れ）
const DEEP = {
  'money.adjust が文字列': { must: true, f: (r) => { r.money.adjust = 'x'; } },
  'money.adjust が null': { must: true, f: (r) => { r.money.adjust = null; } },
  'money.adjust の要素が null': { must: true, f: (r) => { r.money.adjust = [null]; } },
  'money.spend が文字列': { must: true, f: (r) => { r.money.spend = 'x'; } },
  'money が {}': { must: true, f: (r) => { r.money = {}; } },
  'offers が {}': { must: true, f: (r) => { r.offers = {}; } },
  'counts.spins がない': { must: true, f: (r) => { delete r.counts.spins; } },
  'history に null': { must: true, f: (r) => { r.history = [null]; } },
  'offers.holds が文字列': { must: false, f: (r) => { r.offers.holds = 'x'; } },
  'guest が {}': { must: true, f: (r) => { r.guest = {}; } },
  'cast に数': { must: false, f: (r) => { r.cast = [5]; } },
  'counts が {}': { must: false, f: (r) => { r.counts = {}; } },
};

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
