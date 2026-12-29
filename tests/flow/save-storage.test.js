'use strict';
// 保存の読み書き（src/ui/storage.js の ui.store と、src/ui/app.js の ui.startGame・ui.resumeGame・ui.act・ui.abandon）の自動テスト
// （持ち主：qa。T-305 の完了条件2・4・5・9。docs/api.md 8節・8.1節、企画書9節、D-004・D-050・D-052・D-053）。
// ui のファイルは、エンジンと同じ vm の中に読む（DOM は作り物。画面は読まない。tests/flow/save-driver.js）。
//
//   (1) localStorage がふつう：ui.store の道具（read・write・load・loadBest・saveBest・loadRun・saveRun・clearRun・saveEnd）が書いたものを読み戻せる。
//       run を書いても最高記録が消えず、ending のとき（saveEnd）に run が null になり最高記録は合わさる。キーは1つだけ
//   (2) disable() のあとは読み書きしない（localStorage に触らない）
//   (3) localStorage が使えない：(ii) getItem・setItem が例外 (iii) ない（undefined・null・触ると例外）(iv) 満杯（setItem だけ例外）→ どの道具も例外を投げず、false か null
//   (4) 中身が壊れている（切れた文字列・format 違い・run や best だけが読めない）→ 例外なく、読める分は残り、書き直せる
//   (5) 企画書9節：キーは dopautagassen.v1（config.storage.key）、最高記録に在任年数と最高視聴率が入る
//   (6) ui の入口：ui.startGame・ui.act（yearStarted で run、gameOver で最高記録をまとめて書く）・ui.resumeGame で、毎年の往復と途中で閉じて開き直す続きが、
//       開き直さなかった遊びと ending まで同じになる。年の途中では保存を書き替えない
//   (7) localStorage が使えなくても、ui の入口から ending まで遊べる。遊んでいる最中に書けなくなっても止まらない
//   (8) 深い壊れの run を ui の道具に通す：resume が読まないか、遊ぶと落ちてタイトルに戻る。run が消え、最高記録が残り、「はじめる」で遊べる（D-052）。
//       読めるが遊ぶと落ちる形は H-081（T-815）の検査でなくなったので、落ちる側は、正しい run を読んだあと、エンジンの apply・view・actions を各 phase で例外にして確かめる（D-135 (1)）
//   (9) ui.act の守り：遊んでいるプレイ（startGame・resumeGame）で、保存してよい起動のときだけ効く（それ以外は例外をそのまま出す）。rejected は D-053（T-306）で、続き（年の始めの run）も最高記録も残す

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./uta-driver.js');
const S = require('./save-driver.js');

const KEY = S.KEY_LITERAL;
const BEST_A = { years: 5, bestRating: 20, rivalWins: 0, legendCount: 1, mode: 'balanced' };
const BEST_B = { years: 3, bestRating: 35, rivalWins: 2, legendCount: 0, mode: 'popular' };
const clone = (x) => JSON.parse(JSON.stringify(x));
const j = (x) => JSON.stringify(x);

// 画面（src/ui/screen-*.js）の名前。vm に読む作り物の画面は、この名前の phase の画面を持つ（ui.route・show が使う）
const PHASE_SCREENS = ['year', 'plan', 'sponsor', 'host', 'cast', 'stage', 'show', 'result', 'ending']; // M8 の局面（抽選の5つは T-807）。局面が増えたら足す（下の足場が落ちて知らせる）

// 作り物の画面を足す：描くとき、本物の画面と同じく view と actions を読む（そこで例外が出るのを show の守りが受ける）
function addFakeScreens(A) {
  for (const name of PHASE_SCREENS) {
    A.ui.defineScreen(name, {
      render(root, ctx) {
        A.shown.push(name);
        A.E.view(ctx.state);
        A.E.actions(ctx.state);
      },
    });
  }
}

function newApp(storage, configure) {
  const A = S.loadApp(storage);
  if (configure) configure(A.Dopa);
  addFakeScreens(A);
  return A;
}

const rawOf = (st) => (st.data.has(KEY) ? st.data.get(KEY) : null);
const parsedOf = (A, st) => A.Dopa.save.parse(rawOf(st));

// ----------------------------------------------------------------------------------------------------------------

test('足場：作り物の画面の名前が src/ui/screen-*.js の画面（title 以外）と同じ（名前が増えたらここも直す）', () => {
  const names = [];
  for (const f of fs.readdirSync(S.UI_DIR)) {
    if (!/^screen-.*\.js$/.test(f)) continue;
    const code = fs.readFileSync(path.join(S.UI_DIR, f), 'utf8');
    for (const m of code.matchAll(/ui\.defineScreen\('([a-z]+)'/g)) names.push(m[1]);
  }
  assert.deepStrictEqual(names.filter((n) => n !== 'title').sort(), [...PHASE_SCREENS].sort());
});

test('(1) localStorage がふつう：ui.store の道具で書いたものを読み戻せる。run を書いても最高記録が消えず、saveEnd で run が null になり最高記録が合わさる。キーは1つだけ', () => {
  const st = S.makeStorage('normal');
  const { Dopa, E, store } = S.loadStore(st);
  assert.equal(store.enabled(), true);
  assert.deepStrictEqual(D.plain(store.load()), { best: null, run: null, broken: false }, '何も保存していない');
  assert.equal(store.loadBest(), null);
  assert.equal(store.loadRun(), null);
  const run = Dopa.save.toRun(E.create({ seed: 5001 }));
  assert.ok(run);

  // run だけ書く：最高記録はまだない
  assert.equal(store.saveRun(run), true);
  assert.deepStrictEqual([...st.data.keys()], [KEY], '保存のキーは dopautagassen.v1 の1つだけ');
  assert.deepStrictEqual(Object.keys(JSON.parse(st.data.get(KEY))), ['format', 'best', 'run']);
  assert.equal(j(store.load().run), j(run), '書いた run を読み戻せる');
  const back = store.loadRun();
  assert.ok(back, 'loadRun は resume した state を返す');
  assert.equal(j(back), j(run));
  assert.notStrictEqual(back, run);
  assert.equal(store.loadBest(), null);

  // ending：最高記録 A を書き、run は null
  assert.equal(store.saveEnd(BEST_A), true);
  assert.deepStrictEqual(D.plain(store.loadBest()), BEST_A);
  assert.equal(store.load().run, null, 'saveEnd のあとは run が null');
  assert.equal(store.loadRun(), null);

  // run を書いても最高記録は消えない（saveRun・clearRun・saveRun(null)）
  assert.equal(store.saveRun(run), true);
  assert.deepStrictEqual(D.plain(store.loadBest()), BEST_A, 'saveRun が最高記録を消した');
  assert.equal(j(store.loadRun()), j(run));
  assert.equal(store.clearRun(), true);
  assert.equal(store.loadRun(), null);
  assert.deepStrictEqual(D.plain(store.loadBest()), BEST_A, 'clearRun が最高記録を消した');
  assert.equal(store.saveRun(run), true);
  assert.equal(store.saveRun(null), true);
  assert.equal(store.loadRun(), null, 'saveRun(null) で続きが消える');
  assert.deepStrictEqual(D.plain(store.loadBest()), BEST_A);

  // 2回目の ending：前の記録と合わせる（在任年数・最高視聴率はそれぞれ大きいほう）
  assert.equal(store.saveRun(run), true);
  assert.equal(store.saveEnd(BEST_B), true);
  assert.deepStrictEqual(D.plain(store.loadBest()), { years: 5, bestRating: 35, rivalWins: 2, legendCount: 1, mode: 'popular' });
  assert.equal(store.load().run, null, '2回目の saveEnd でも run が null');
  // 最高記録が null でも、前の記録は残り run は消える
  assert.equal(store.saveRun(run), true);
  assert.equal(store.saveEnd(null), true);
  assert.deepStrictEqual(D.plain(store.loadBest()), { years: 5, bestRating: 35, rivalWins: 2, legendCount: 1, mode: 'popular' });
  assert.equal(store.loadRun(), null);
  // 小さい記録を合わせても下がらない
  assert.equal(store.saveEnd({ years: 1, bestRating: 1, rivalWins: 0, legendCount: 0, mode: 'balanced' }), true);
  const b = D.plain(store.loadBest());
  assert.equal(b.years, 5);
  assert.equal(b.bestRating, 35);
  // M2 からの道具 saveBest も、合わせて書き run を null にする
  assert.equal(store.saveRun(run), true);
  assert.equal(store.saveBest({ years: 9, bestRating: 1, rivalWins: 0, legendCount: 0, mode: 'balanced' }), true);
  assert.equal(store.loadBest().years, 9);
  assert.equal(store.loadRun(), null);
  assert.equal(store.saveBest(null), false, 'best が null の saveBest は何も書かない');
  // 生の read・write
  assert.equal(store.write('k', 'v'), true);
  assert.equal(store.read('k'), 'v');
  assert.equal(store.read('nokey'), null);
  assert.deepStrictEqual([...st.data.keys()].sort(), [KEY, 'k'].sort());
  assert.ok(Dopa.config.storage.key === KEY);
});

test('(2) disable() のあと（?seed=・?screen=・?preset=・?selftest の確認用の起動）は読み書きせず、localStorage にも触らない', () => {
  const pre = S.loadStore(S.makeStorage('normal'));
  const run = pre.Dopa.save.toRun(pre.E.create({ seed: 5001 }));
  const text = pre.Dopa.save.serialize({ best: BEST_A, run });
  const st = S.makeStorage('normal', { [KEY]: text });
  const { store } = S.loadStore(st);
  assert.ok(store.loadRun(), '前提：disable の前は続きが読める');
  const before = { get: st.calls.get, set: st.calls.set, remove: st.calls.remove };
  store.disable();
  assert.equal(store.enabled(), false);
  assert.equal(store.read(KEY), null);
  assert.equal(store.write(KEY, 'x'), false);
  assert.deepStrictEqual(D.plain(store.load()), { best: null, run: null, broken: false });
  assert.equal(store.loadBest(), null);
  assert.equal(store.loadRun(), null);
  assert.equal(store.saveRun(run), false);
  assert.equal(store.clearRun(), false);
  assert.equal(store.saveEnd(BEST_B), false);
  assert.equal(store.saveBest(BEST_B), false);
  assert.deepStrictEqual({ get: st.calls.get, set: st.calls.set, remove: st.calls.remove }, before, 'disable のあとに localStorage を呼んだ');
  assert.equal(st.data.get(KEY), text, 'disable のあとに保存が変わった');
});

// 使えない localStorage の種類（(ii)(iii)(iv)。getterThrows はプライベートブラウズなどで触るだけで例外が出る形）
const UNUSABLE = ['throwAll', 'none', 'null', 'getterThrows', 'full'];

test('(3) localStorage が使えない（getItem・setItem が例外／ない／null／触ると例外／満杯）：どの道具も例外を投げず、読めないものは null、書けないものは false', () => {
  for (const kind of UNUSABLE) {
    const st = S.makeStorage(kind);
    const { Dopa, E, store } = S.loadStore(st);
    const run = Dopa.save.toRun(E.create({ seed: 5001 }));
    const c = (what) => `${kind}：${what}`;
    assert.doesNotThrow(() => {
      assert.equal(store.enabled(), true, c('enabled'));
      assert.equal(store.read(KEY), null, c('read'));
      assert.equal(store.write(KEY, 'x'), false, c('write'));
      assert.deepStrictEqual(D.plain(store.load()), { best: null, run: null, broken: false }, c('load（何も保存していないのと同じ）'));
      assert.equal(store.loadBest(), null, c('loadBest'));
      assert.equal(store.loadRun(), null, c('loadRun'));
      assert.equal(store.saveRun(run), false, c('saveRun'));
      assert.equal(store.saveRun(null), false, c('saveRun(null)'));
      assert.equal(store.clearRun(), false, c('clearRun'));
      assert.equal(store.saveEnd(BEST_A), false, c('saveEnd'));
      assert.equal(store.saveEnd(null), false, c('saveEnd(null)'));
      assert.equal(store.saveBest(BEST_A), false, c('saveBest'));
    }, c('例外を投げた'));
    assert.equal(store.loadBest(), null, c('書けなかったものが読めてしまった'));
  }
});

test('(3b) 満杯（setItem だけ例外）：もとの保存は消えず読める。書こうとして失敗しても、前の最高記録・続きはそのまま', () => {
  const pre = S.loadStore(S.makeStorage('normal'));
  const run = pre.Dopa.save.toRun(pre.E.create({ seed: 5001 }));
  const text = pre.Dopa.save.serialize({ best: BEST_A, run });
  const st = S.makeStorage('full', { [KEY]: text });
  const { store } = S.loadStore(st);
  assert.deepStrictEqual(D.plain(store.loadBest()), BEST_A, '満杯でも読める');
  assert.equal(j(store.loadRun()), j(run));
  assert.equal(store.saveRun(null), false);
  assert.equal(store.clearRun(), false);
  assert.equal(store.saveEnd(BEST_B), false);
  assert.equal(st.data.get(KEY), text, '書けなかったのに保存が変わった');
  assert.deepStrictEqual(D.plain(store.loadBest()), BEST_A);
});

test('(3c) 歪な localStorage（getItem だけ例外、setItem は成功）：前の最高記録を best: null で消さない。読めたことが一度もなければ書かない（T-505。宿題 H-043 (5)）', () => {
  const saved = S.loadStore(S.makeStorage('normal')).Dopa.save.serialize({ best: BEST_A, run: null });
  // (i) はじめから読めない：どの書く道具も書かず false。保存はそのまま
  let st = S.makeStorage('normal', { [KEY]: saved });
  st.fail.reads = true;
  let { Dopa, E, store } = S.loadStore(st);
  const run = Dopa.save.toRun(E.create({ seed: 5001 }));
  assert.equal(store.saveRun(run), false, '(i) saveRun');
  assert.equal(store.saveRun(null), false, '(i) saveRun(null)');
  assert.equal(store.clearRun(), false, '(i) clearRun');
  assert.equal(store.saveEnd(BEST_B), false, '(i) saveEnd');
  assert.equal(store.saveBest(BEST_B), false, '(i) saveBest');
  assert.equal(st.calls.set, 0, '(i) 読めないのに setItem を呼んだ');
  assert.equal(st.data.get(KEY), saved, '(i) 保存が変わった');
  // (ii) 一度読めたあとで読めなくなる：読めた最高記録を残して書く（best: null にしない）
  st = S.makeStorage('normal', { [KEY]: saved });
  ({ Dopa, E, store } = S.loadStore(st));
  assert.deepStrictEqual(D.plain(store.loadBest()), BEST_A);
  st.fail.reads = true;
  assert.equal(store.saveRun(run), true, '(ii) saveRun');
  st.fail.reads = false;
  let p = Dopa.save.parse(st.data.get(KEY));
  assert.deepStrictEqual(D.plain(p.best), BEST_A, '(ii) saveRun で最高記録が消えた');
  assert.ok(p.run, '(ii) run が書けていない');
  st.fail.reads = true;
  assert.equal(store.saveEnd(BEST_B), true, '(ii) saveEnd');
  st.fail.reads = false;
  p = Dopa.save.parse(st.data.get(KEY));
  assert.equal(p.run, null, '(ii) saveEnd で run が消えていない');
  assert.deepStrictEqual(D.plain(p.best), D.plain(Dopa.save.mergeBest(BEST_A, BEST_B)), '(ii) saveEnd で最高記録が合わさっていない');
  // (iii) 書いた最高記録も覚える：読めなくなったあとの saveBest も、さっき書いた分を土台に合わせる
  st.fail.reads = true;
  assert.equal(store.saveBest(BEST_A), true, '(iii) saveBest');
  st.fail.reads = false;
  assert.deepStrictEqual(D.plain(Dopa.save.parse(st.data.get(KEY)).best), D.plain(Dopa.save.mergeBest(Dopa.save.mergeBest(BEST_A, BEST_B), BEST_A)), '(iii) 書いた最高記録を覚えていない');
});

// 中身が壊れている保存の文字列（(v)）。best・run のどちらが読めるかも付ける（bestOk・runOk）
function brokenSamples(Dopa, E) {
  const run = Dopa.save.toRun(E.create({ seed: 5001 }));
  const full = Dopa.save.serialize({ best: BEST_A, run });
  const o = (best, runv) => JSON.stringify({ format: 2, best, run: runv });
  return [
    { name: '空文字', text: '', bestOk: false, runOk: false },
    { name: 'JSON でない', text: 'not json', bestOk: false, runOk: false },
    { name: '半分で切れている', text: full.slice(0, Math.floor(full.length / 2)), bestOk: false, runOk: false },
    { name: '最後の1文字がない', text: full.slice(0, -1), bestOk: false, runOk: false },
    { name: '配列', text: '[]', bestOk: false, runOk: false },
    { name: 'null という文字列', text: 'null', bestOk: false, runOk: false },
    { name: '見本の format 1', text: '{"format":1,"records":[]}', bestOk: false, runOk: false },
    { name: '知らない format 3', text: o(BEST_A, null).replace('"format":2', '"format":3'), bestOk: false, runOk: false },
    { name: 'run が文字列（best は読める）', text: o(BEST_A, 'x'), bestOk: true, runOk: false },
    { name: 'run が配列（best は読める）', text: o(BEST_A, [run]), bestOk: true, runOk: false },
    { name: 'best が壊れている（run は読める）', text: o({ years: 'x' }, run), bestOk: false, runOk: true },
    { name: 'run の v が違う（best は読める）', parseBroken: false, text: o(BEST_A, Object.assign(clone(run), { v: 99 })), bestOk: true, runOk: false },
    { name: 'run のキーが足りない（best は読める）', parseBroken: false, text: o(BEST_A, (() => { const r = clone(run); delete r.singers; return r; })()), bestOk: true, runOk: false },
    { name: 'run の phase が year でない（best は読める）', parseBroken: false, text: o(BEST_A, Object.assign(clone(run), { phase: 'show' })), bestOk: true, runOk: false },
  ];
}

test('(4) 中身が壊れている保存：どの道具も例外を投げず、読める分は残り、書き直すと正しい形（format 2・broken でない）になる', () => {
  const probe = S.loadStore(S.makeStorage('normal'));
  const samples = brokenSamples(probe.Dopa, probe.E);
  for (const sm of samples) {
    const c = (what) => `${sm.name}：${what}`;
    const st = S.makeStorage('normal', { [KEY]: sm.text });
    const { Dopa, E, store } = S.loadStore(st);
    let loaded;
    assert.doesNotThrow(() => { loaded = store.load(); }, c('load が例外'));
    // parse が見分けられるもの（JSON として読めない・format 違い・best か run が形として読めない）は broken。
    // run がオブジェクトの形のまま中身だけ古い・足りないもの（v・キー・phase）は parse は通り（broken でない）、resume が null にする
    assert.equal(loaded.broken, sm.parseBroken !== false, c('broken の知らせ'));
    const best = store.loadBest();
    if (sm.bestOk) assert.deepStrictEqual(D.plain(best), BEST_A, c('読める最高記録が残らない'));
    else assert.equal(best, null, c('読めない最高記録が返った'));
    const resumed = store.loadRun();
    assert.equal(!!resumed, sm.runOk, c('続きの読み方'));
    // 書き直す：run を書く → 読める最高記録は残る
    const fresh = Dopa.save.toRun(E.create({ seed: 5002 }));
    assert.equal(store.saveRun(fresh), true, c('saveRun'));
    const after = Dopa.save.parse(st.data.get(KEY));
    assert.equal(after.broken, false, c('書き直したあとも broken'));
    assert.deepStrictEqual(Object.keys(JSON.parse(st.data.get(KEY))), ['format', 'best', 'run']);
    assert.equal(JSON.parse(st.data.get(KEY)).format, 2);
    assert.equal(j(store.loadRun()), j(fresh), c('書いた続きが読めない'));
    if (sm.bestOk) assert.deepStrictEqual(D.plain(after.best), BEST_A, c('saveRun が読めた最高記録を消した'));
    // ending：読める最高記録と合わせて run を消す
    assert.equal(store.saveEnd(BEST_B), true, c('saveEnd'));
    const end = Dopa.save.parse(st.data.get(KEY));
    assert.equal(end.broken, false);
    assert.equal(end.run, null);
    assert.deepStrictEqual(D.plain(end.best), sm.bestOk ? { years: 5, bestRating: 35, rivalWins: 2, legendCount: 1, mode: 'popular' } : BEST_B, c('saveEnd で合わさった最高記録'));
  }
  // 空文字（getItem が '' を返す）も broken
  const empty = S.loadStore(S.makeStorage('normal', { [KEY]: '' }));
  assert.equal(empty.store.load().broken, true);
  assert.equal(empty.store.loadRun(), null);
});

test('(5) 企画書9節：キーは dopautagassen.v1（config.storage.key）で、最高記録に在任年数と最高視聴率が入る。ending の結果の値がそのまま保存される', () => {
  const st = S.makeStorage('normal');
  const A = newApp(st);
  assert.equal(A.Dopa.config.storage.key, 'dopautagassen.v1');
  assert.equal(KEY, 'dopautagassen.v1');
  A.ui.startGame(5003);
  let guard = 0;
  let view;
  while (A.ui.app.state && A.E.actions(A.ui.app.state).length) {
    guard += 1;
    assert.ok(guard < 4000, '終わらない');
    const s = A.ui.app.state;
    const a = A.E.actions(s).find((x) => x.type === 'finish') || D.pickAction(A.E.actions(s), D.mulberry32(guard));
    const r = A.ui.act(a);
    assert.ok(r, 'ui.act が null（捨てられた）');
    if (r.events.some((e) => e.type === 'gameOver')) view = A.E.view(A.ui.app.state);
  }
  assert.ok(view && view.ending, 'ending に着いた');
  assert.deepStrictEqual([...st.data.keys()], [KEY]);
  const saved = JSON.parse(st.data.get(KEY));
  assert.equal(saved.format, 2);
  assert.equal(saved.run, null, 'ending のあとは run が null');
  assert.equal(typeof saved.best.years, 'number');
  assert.equal(typeof saved.best.bestRating, 'number');
  assert.equal(saved.best.years, view.ending.years, '在任年数');
  assert.equal(saved.best.bestRating, view.ending.bestRating, '最高視聴率');
});

// ----------------------------------------------------------------------------------------------------------------
// ui の入口

// ui 経由で1回遊ぶ。chooser(state, actions) が操作を返す。onAct(ctx) は ui.act のたびに呼ぶ。
// 戻り：{ chosen, starts（yearStarted を通った歩数と保存の文字列）, ended（gameOver の歩数）, abandoned（ui.act が null を返した・route で捨てた）, final（最後の state） }
function playViaUi(A, opts) {
  const o = opts || {};
  const chosen = [];
  const starts = [];
  let ended = null;
  let abandoned = false;
  let final = null;
  for (let i = 0; i < 6000; i += 1) {
    const before = A.ui.app.state;
    if (!before) break;
    const acts = A.E.actions(before);
    if (!acts.length) {
      final = before;
      break;
    }
    const a = o.chooser(before, acts, i);
    chosen.push(a);
    const r = A.ui.act(a);
    if (r === null) {
      abandoned = true;
      break;
    }
    if (o.onAct) o.onAct({ step: i, before, action: a, result: r, state: A.ui.app.state, chosenIndex: chosen.length - 1 });
    for (const e of r.events) {
      if (e.type === 'yearStarted') starts.push({ at: chosen.length, year: A.ui.app.state.year });
      if (e.type === 'gameOver') ended = chosen.length;
    }
  }
  return { chosen, starts, ended, abandoned, final };
}

function randomChooser(seed) {
  const rnd = D.mulberry32(seed * 7 + 1);
  return (state, acts) => D.pickAction(acts, rnd);
}

test('(6) ui の入口で毎年の往復：startGame で1年目の4月1日の run を書き、年の途中では書き替えず、nextYear のあとだけ書き替え、ending に着いたとき run を消して最高記録を合わせる。前の最高記録は消えない', () => {
  const st = S.makeStorage('normal');
  let prevBest = null;
  let totalYears = 0;
  for (const seed of [5001, 5002, 5003, 5004, 5005, 5006, 5007, 5008]) {
    const A = newApp(st);
    const startState = A.ui.startGame(seed);
    assert.equal(A.ui.app.live, true);
    let p = parsedOf(A, st);
    assert.equal(p.broken, false);
    assert.equal(j(p.run), j(startState), `seed ${seed}：startGame が書いた run が1年目の4月1日の state と違う`);
    assert.equal(j(p.run), j(A.Dopa.save.toRun(startState)));
    assert.equal(j(A.store.loadBest()), j(prevBest), `seed ${seed}：startGame が前の最高記録を変えた`);
    let lastStartRaw = rawOf(st);
    let lastStartJson = j(startState);
    const res = playViaUi(A, {
      chooser: randomChooser(seed),
      onAct({ step, action, result, state }) {
        const startedNow = result.events.some((e) => e.type === 'yearStarted');
        const endedNow = result.events.some((e) => e.type === 'gameOver');
        if (startedNow) {
          // nextYear のあと：run が新しい年の4月1日の state に替わる（JSON で同じ。resume して読み戻せる）
          assert.equal(action.type, 'nextYear', `seed ${seed}：nextYear 以外で yearStarted`);
          const q = parsedOf(A, st);
          assert.equal(q.broken, false);
          assert.equal(j(q.run), j(state), `seed ${seed}・${state.year}年目：nextYear のあとの run が state と違う`);
          assert.equal(j(A.store.loadRun()), j(state), `seed ${seed}・${state.year}年目：loadRun が state と違う`);
          assert.notEqual(rawOf(st), lastStartRaw, '年が替わったのに保存が替わらない');
          lastStartRaw = rawOf(st);
          lastStartJson = j(state);
          totalYears += 1;
        } else if (endedNow) {
          assert.ok(['retire', 'toEnding'].includes(action.type), `seed ${seed}：${action.type} で gameOver`);
          const q = parsedOf(A, st);
          assert.equal(q.run, null, `seed ${seed}：ending に着いた直後（タイトルへを押す前）に run が残っている`);
          assert.equal(q.broken, false);
          const toBest = A.Dopa.save.toBest(state);
          assert.ok(toBest);
          assert.deepStrictEqual(D.plain(q.best), D.plain(A.Dopa.save.mergeBest(prevBest, toBest)), `seed ${seed}：最高記録が前の記録と合わさっていない`);
          assert.ok(q.best.years >= toBest.years && (!prevBest || q.best.years >= prevBest.years));
          assert.ok(q.best.bestRating >= toBest.bestRating && (!prevBest || q.best.bestRating >= prevBest.bestRating));
        } else if (state.phase !== 'ending' && step % 3 === 0) {
          // 年の途中：保存は、いまの年の4月1日のまま（書き替えない）
          assert.equal(rawOf(st), lastStartRaw, `seed ${seed}・${step}歩目・${action.type}：年の途中で保存が書き替わった`);
        }
      },
    });
    assert.equal(res.abandoned, false, `seed ${seed}：遊んでいる途中で捨てられた`);
    assert.ok(res.ended, `seed ${seed}：gameOver に着かなかった`);
    assert.ok(lastStartJson);
    // finish のあと：actions が空になり、保存は gameOver のときのまま（finish では書かない）
    const afterEnd = parsedOf(A, st);
    assert.equal(afterEnd.run, null);
    assert.equal(res.final.phase, 'ending');
    assert.equal(res.final.finished, true);
    prevBest = D.plain(afterEnd.best);
    // 「タイトルへ」（ui.route）：保存は変わらず、タイトルに戻る
    const rawBefore = rawOf(st);
    A.ui.route();
    assert.equal(rawOf(st), rawBefore, `seed ${seed}：タイトルへ戻ると保存が変わった`);
    assert.equal(A.ui.app.state, null);
    assert.equal(A.ui.app.live, false);
    assert.equal(A.shown[A.shown.length - 1], 'title');
    assert.equal(A.store.loadRun(), null, 'ending のあとは続きがない');
  }
  assert.ok(totalYears >= 8, `nextYear を通った回数 ${totalYears}`);
  assert.ok(prevBest && prevBest.years >= 1);
});

test('(6b) 年の始めで閉じて開き直す：保存の run を loadRun → resumeGame で続けた遊びは、開き直さなかった遊びと、操作の並びも ending の state も最高記録も同じ（短い目標の長い遊びも）', () => {
  const longCfg = (Dopa) => { Dopa.config.producer.targetStart = 5; };
  const cases = [[5001, null], [5002, null], [5003, null], [5004, null], [9001, longCfg], [9002, longCfg], [9003, longCfg], [9004, longCfg]];
  let resumedCount = 0;
  let maxYear = 0;
  for (const [seed, cfg] of cases) {
    // 1. 開き直さない遊び。年の始めごとに保存の文字列を取っておく
    const st = S.makeStorage('normal');
    st.data.set(KEY, ((x) => x.Dopa.save.serialize({ best: BEST_A, run: null }))(S.loadStore(S.makeStorage('normal'))));
    const A = newApp(st, cfg);
    A.ui.startGame(seed);
    const raws = [{ chosenAt: 0, raw: rawOf(st) }];
    const yearCap = cfg ? 8 : 0;
    const rnd = D.mulberry32(seed * 7 + 1);
    const res = playViaUi(A, {
      chooser: (s, acts) => (yearCap && s.year > yearCap ? acts.find((a) => a.type === 'retire') || D.pickAction(acts, rnd, { forward: 10, retire: 1000, other: 1 }) : D.pickAction(acts, rnd)),
      onAct({ result, chosenIndex }) {
        if (result.events.some((e) => e.type === 'yearStarted')) raws.push({ chosenAt: chosenIndex + 1, raw: rawOf(st) });
      },
    });
    assert.equal(res.abandoned, false);
    assert.ok(res.ended);
    const finalPlain = j(res.final);
    const bestPlain = j(parsedOf(A, st).best);
    maxYear = Math.max(maxYear, res.final.year);
    // 2. 年の始めのそれぞれで閉じて、開き直して続ける（最初・真ん中・最後の年の始めと、短い遊びは全部）
    const picks = raws.length <= 4 ? raws.map((_, i) => i) : [0, 1, Math.floor(raws.length / 2), raws.length - 1];
    for (const k of picks) {
      const { chosenAt, raw } = raws[k];
      const st2 = S.makeStorage('normal', { [KEY]: raw });
      const B = newApp(st2, cfg);
      assert.deepStrictEqual(D.plain(B.store.loadBest()), BEST_A, '開き直したときの最高記録');
      const state = B.store.loadRun();
      assert.ok(state, `seed ${seed}・${k + 1}回目の年の始め：「続きから」の続きが読めない`);
      assert.equal(j(state), j(B.Dopa.save.parse(raw).run), '読み戻した state が保存の run と違う');
      assert.equal(B.ui.app.live, false);
      B.ui.resumeGame(state);
      assert.equal(B.ui.app.live, true);
      assert.equal(B.ui.app.seed, seed);
      B.ui.route();
      assert.equal(B.shown[B.shown.length - 1], state.phase, '続きから：year が出る');
      const rest = res.chosen.slice(chosenAt);
      let i = 0;
      const res2 = playViaUi(B, { chooser: () => rest[i++] });
      assert.equal(res2.abandoned, false, `seed ${seed}・${k + 1}回目の年の始めから続けて捨てられた`);
      assert.equal(j(res2.final), finalPlain, `seed ${seed}・${k + 1}回目の年の始めから続けた最後の state が違う`);
      assert.equal(j(parsedOf(B, st2).best), bestPlain, `seed ${seed}・${k + 1}回目の年の始めから続けた最高記録が違う`);
      assert.equal(parsedOf(B, st2).run, null);
      resumedCount += 1;
    }
  }
  assert.ok(resumedCount >= 20, `開き直した回数 ${resumedCount}`);
  assert.ok(maxYear >= 5, `長い遊びが ${maxYear} 年しか続かない`);
});

test('(7) localStorage が使えなくても、ui の入口から ending まで遊べる（ない・null・触ると例外・getItem と setItem が例外・満杯）。保存は何も残らない', () => {
  for (const kind of UNUSABLE) {
    const st = S.makeStorage(kind);
    const A = newApp(st);
    assert.doesNotThrow(() => {
      A.ui.startGame(5001);
      const res = playViaUi(A, { chooser: randomChooser(5001) });
      assert.equal(res.abandoned, false, `${kind}：書けないだけで捨てられた`);
      assert.ok(res.ended && res.final.phase === 'ending', `${kind}：ending に着かない`);
    }, `${kind}：遊んでいて例外が出た`);
    assert.equal(A.ui.app.abandoned, null, `${kind}：abandoned が立った`);
    assert.equal(A.store.loadRun(), null);
    assert.equal(A.store.loadBest(), null);
    if (st.data.size) assert.equal(st.data.size, 0, `${kind}：書けないはずなのに保存が残った`);
  }
});

test('(7b) 遊んでいる最中に書けなくなる・読めなくなっても止まらず、ending まで遊べる。書けた分の保存は壊れない', () => {
  for (const mode of ['writes', 'reads', 'both']) {
    const st = S.makeStorage('normal');
    const A = newApp(st);
    A.ui.startGame(5002);
    const rawAtStart = rawOf(st);
    let cut = false;
    const res = playViaUi(A, {
      chooser: randomChooser(5002),
      onAct({ result }) {
        if (!cut && result.events.some((e) => e.type === 'yearStarted')) {
          // 2年目の4月1日の保存を書いたあとに、使えなくなる
          cut = true;
          if (mode !== 'reads') st.fail.writes = true;
          if (mode !== 'writes') st.fail.reads = true;
        }
      },
    });
    assert.ok(cut, '2年目に着かなかった（足場）');
    assert.equal(res.abandoned, false, `${mode}：使えなくなっただけで捨てられた`);
    assert.ok(res.ended, `${mode}：ending に着かない`);
    st.fail.writes = false;
    st.fail.reads = false;
    if (mode === 'reads') assert.equal(parsedOf(A, st).run, null);
    else {
      // 書けなくなったあとは保存が増えない：2年目の4月1日の run のまま（壊れていない・読める）
      const p = parsedOf(A, st);
      assert.equal(p.broken, false, `${mode}：保存が壊れた`);
      assert.notEqual(rawOf(st), rawAtStart);
    }
  }
});

// ---- (8) 深い壊れの run を ui に通す ----

// T-804：M8 の state の形に直した。どれも「続きから」で遊びきれてはいけない（resume が null か、落ちてタイトルに戻る）。
// nulled（歌手の id・genre・farewells）は、前は resume を通って年によって落ちるか遊びきれた形（宿題 H-081）。T-815 の検査で resume が null にする（「続きから」が出ない）ことまで見る
const DEEP = {
  'history に null': { must: true, f: (r) => { r.history = [null]; } },
  'singers に null': { must: true, f: (r) => { r.singers.push(null); } },
  'singers[0].reach がない': { must: true, f: (r) => { delete r.singers[0].reach; } },
  'relations に null': { must: true, f: (r) => { r.relations = [null]; } },
  'feed に null': { must: true, f: (r) => { r.feed = [null]; } },
  'counts が {}': { must: true, f: (r) => { r.counts = {}; } },
  'air が {}': { must: true, f: (r) => { r.air = {}; } },
  'cast に数': { must: true, f: (r) => { r.cast = [5]; } },
  'target が文字列': { must: true, f: (r) => { r.target = 'x'; } },
  'singers[1].id がない': { must: true, nulled: true, f: (r) => { delete r.singers[1].id; } },
  '歌手の genre がすべて知らないキー': { must: true, nulled: true, f: (r) => { for (const x of r.singers) x.genre = 'zzz'; } },
  'farewells に null': { must: true, nulled: true, f: (r) => { r.farewells = [null]; } },
};

// 読めるが遊ぶと落ちる形：resume を通ったあとの遊びの中で、エンジンの呼び出し call が phase の state で例外を投げる（D-135 (1)。save-check の a2 と同じ形）
const FAULT_CALLS = ['apply', 'view', 'actions'];
const FAULT_PHASES = ['year', 'plan', 'sponsor', 'host', 'cast', 'stage', 'show', 'result'];

// 捨てたあとの画面と保存：タイトルに戻り、run が消え、最高記録は残る
function assertDropped(A, st, c) {
  assert.equal(typeof A.ui.app.abandoned, 'string', c('abandoned に例外の文が入っていない'));
  assert.equal(A.ui.app.state, null, c('state が残っている'));
  assert.equal(A.ui.app.live, false, c('live が残っている'));
  assert.equal(A.shown[A.shown.length - 1], 'title', c('タイトルに戻っていない'));
  const p = parsedOf(A, st);
  assert.equal(p.run, null, c('捨てたのに保存の run が残っている（「続きから」が毎回止まる）'));
  assert.equal(p.broken, false, c('捨てたあとの保存が壊れている'));
  assert.deepStrictEqual(D.plain(p.best), BEST_A, c('最高記録が消えた'));
  assert.equal(A.store.loadRun(), null, c('捨てたあとも「続きから」が出る'));
}

// 「はじめる」で遊べる（startGame → ending まで。捨てられない）。最高記録は合わさって残る
function assertPlayable(A, st, c) {
  A.ui.startGame(6001);
  const p0 = parsedOf(A, st);
  assert.equal(j(p0.run), j(A.ui.app.state), c('はじめるが run を書かない'));
  const res = playViaUi(A, { chooser: randomChooser(6001) });
  assert.equal(res.abandoned, false, c('はじめるで遊んだら捨てられた'));
  assert.ok(res.ended, c('はじめるで ending に着かない'));
  const p1 = parsedOf(A, st);
  assert.equal(p1.run, null);
  assert.ok(p1.best.years >= BEST_A.years && p1.best.bestRating >= BEST_A.bestRating, c('最高記録が下がった'));
}

// 「続きから」：入口（resumeGame・route）を try/catch で包んで、例外なら abandon（screen-title.js の resumeFrom と同じ形）。
// そのあと、捨てられるか ending まで、actions の先頭を ui.act → ui.route で遊ぶ。acts は操作を選ぶための actions（例外を差し込んでいない元の関数）
function resumeAndPlay(A, state, actionsOf) {
  try {
    A.ui.resumeGame(state);
    A.ui.route();
  } catch (e) {
    A.ui.abandon(e);
  }
  for (let i = 0; i < 6000 && A.ui.app.state; i += 1) {
    const acts = actionsOf(A.ui.app.state);
    if (!acts.length) break;
    if (A.ui.act(acts[0]) === null) break;
    A.ui.route();
  }
  // route が捨てた（描く途中の例外）ときは state が null になるので、abandoned を見る
  return !A.ui.app.state && A.ui.app.abandoned !== null ? 'gone' : 'played';
}

test('(8) 深い壊れの run：resume が null にするか、「続きから」の入口と遊びで止まらずタイトルに戻る。読める run の遊びの途中でエンジンが例外を投げても、タイトルに戻り、run が消え、最高記録が残り、「はじめる」で ending まで遊べる', () => {
  const probe = S.loadStore(S.makeStorage('normal'));
  const bases = [];
  for (const seed of [5001, 5002]) {
    const ys = S.yearStarts(probe.E, probe.Dopa, seed);
    bases.push(ys.starts[0], ys.starts[1]); // 1年目と2年目の始め
  }
  assert.ok(bases.every(Boolean) && bases[1].year === 2 && bases[3].year === 2, '足場：1年目と2年目の始めがそろわない');

  // 前半：壊れた run
  const tally = {};
  for (const base of bases) {
    assert.ok(probe.Dopa.save.resume(clone(base)), '足場：壊す前の run が読めない');
    for (const [name, d] of Object.entries(DEEP)) {
      const run = clone(base);
      d.f(run);
      const c = (what) => `${name}（${base.year}年目の始め）：${what}`;
      const text = probe.Dopa.save.serialize({ best: BEST_A, run });
      const st = S.makeStorage('normal', { [KEY]: text });
      const A = newApp(st);
      // タイトルが出すときの読み方：loadRun（resume が null なら「続きから」は出ない）
      let state;
      assert.doesNotThrow(() => { state = A.store.loadRun(); }, c('loadRun が例外'));
      assert.deepStrictEqual(D.plain(A.store.loadBest()), BEST_A, c('最高記録が読めない'));
      let outcome = 'resume が null（続きから は出ない）';
      if (state) outcome = resumeAndPlay(A, state, (s) => A.E.actions(s)) === 'gone' ? '遊ぶと落ちて、タイトルに戻した' : '遊びきれた';
      tally[name] = tally[name] || {};
      tally[name][outcome] = (tally[name][outcome] || 0) + 1;
      if (d.nulled) assert.equal(state, null, c('resume が読んだ（H-081 の検査が効いていない）'));
      assert.notEqual(outcome, '遊びきれた', c('resume を通って遊びきれた（守りが要らなくなった？ must から外す前に resume の守りが入ったか見る）'));
      if (state) assertDropped(A, st, c);
      assertPlayable(A, st, c);
    }
  }
  assert.equal(Object.keys(tally).length, Object.keys(DEEP).length);

  // 後半：読める run を「続きから」で遊ぶ途中で、エンジンが例外を投げる
  let guarded = 0;
  for (const base of bases) {
    const text = probe.Dopa.save.serialize({ best: BEST_A, run: base });
    for (const call of FAULT_CALLS) {
      for (const phase of FAULT_PHASES) {
        const c = (what) => `${call} が ${phase} で例外（${base.year}年目の始め・seed ${base.seed}）：${what}`;
        const st = S.makeStorage('normal', { [KEY]: text });
        const A = newApp(st);
        const state = A.store.loadRun();
        assert.ok(state, c('正しい run が読めない'));
        const E = A.Dopa.engine;
        const orig = { apply: E.apply, view: E.view, actions: E.actions };
        let fired = 0;
        E[call] = (s, ...rest) => {
          if (s && s.phase === phase) {
            fired += 1;
            throw new Error('boom-8 ' + call + ' ' + phase);
          }
          return orig[call](s, ...rest);
        };
        let outcome;
        assert.doesNotThrow(() => { outcome = resumeAndPlay(A, state, orig.actions); }, c('例外が外に出た'));
        Object.assign(E, orig);
        assert.ok(fired >= 1, c('その phase に着かず、例外が一度も起きていない（確かめが空）'));
        assert.equal(outcome, 'gone', c('タイトルに戻していない'));
        assert.ok(String(A.ui.app.abandoned).includes('boom-8 ' + call + ' ' + phase), c('abandoned の文が違う：' + A.ui.app.abandoned));
        assertDropped(A, st, c);
        assertPlayable(A, st, c);
        guarded += 1;
      }
    }
  }
  assert.equal(guarded, bases.length * FAULT_CALLS.length * FAULT_PHASES.length);
  console.log('save-storage 深い壊れ（ui）：', JSON.stringify(tally), `遊びの途中の例外でタイトルに戻した ${guarded} 通り`);
});

// ---- (9) ui.act の守り ----

test('(9) ui.act の守り：保存してよい起動の遊びでだけ効く。遊びでないとき（newGame・見本・?seed=）と disable() のあとは、エンジンの例外をそのまま出して見つける', () => {
  // 遊んでいる（startGame）：state を壊すと null を返し、続きを消してタイトルへ。最高記録は残る
  {
    const st = S.makeStorage('normal', { [KEY]: ((x) => x.Dopa.save.serialize({ best: BEST_A, run: null }))(S.loadStore(S.makeStorage('normal'))) });
    const A = newApp(st);
    A.ui.startGame(5001);
    assert.equal(parsedOf(A, st).run !== null, true);
    A.ui.app.state.counts = null;
    let r;
    assert.doesNotThrow(() => { r = A.ui.act(A.E.actions(A.ui.app.state)[0]); });
    // counts を読む操作まで進める（最初の操作で落ちてもよい）
    for (let i = 0; r && i < 20 && A.ui.app.state; i += 1) r = A.ui.act(A.E.actions(A.ui.app.state)[0]);
    assert.equal(r, null, '壊れた state で遊んでも ui.act が null を返さない');
    assert.equal(A.ui.app.state, null);
    assert.equal(typeof A.ui.app.abandoned, 'string');
    const p = parsedOf(A, st);
    assert.equal(p.run, null, '例外のあと run が消えていない');
    assert.deepStrictEqual(D.plain(p.best), BEST_A);
    assert.equal(A.shown[A.shown.length - 1], 'title');
  }
  // 遊びではない（newGame）：例外をそのまま出し、保存には触らない
  {
    const st = S.makeStorage('normal');
    const A = newApp(st);
    A.ui.newGame(5001);
    assert.equal(A.ui.app.live, false);
    A.ui.app.state.counts = null;
    assert.throws(() => { for (let i = 0; i < 20; i += 1) A.ui.act(A.E.actions(A.ui.app.state)[0]); }, /./, '遊びでないときに例外が握りつぶされた');
    assert.equal(st.data.size, 0, '遊びでないのに保存に書いた');
    assert.equal(A.ui.app.abandoned, null);
  }
  // disable()（?seed= などの確認用の起動）：遊びでも例外をそのまま出す。保存には触らない
  {
    const st = S.makeStorage('normal');
    const A = newApp(st);
    A.ui.startGame(5001);
    A.store.disable();
    A.ui.app.state.counts = null;
    assert.throws(() => { for (let i = 0; i < 20; i += 1) A.ui.act(A.E.actions(A.ui.app.state)[0]); }, /./, 'disable のあとに例外が握りつぶされた');
    assert.equal(A.ui.app.abandoned, null);
  }
});

test('(9b) 操作が rejected（断られた）：遊んでいるときは null を返してタイトルへ戻る。最高記録も保存の run（年の始めのまま）も残る（D-053）', () => {
  const st = S.makeStorage('normal', { [KEY]: ((x) => x.Dopa.save.serialize({ best: BEST_A, run: null }))(S.loadStore(S.makeStorage('normal'))) });
  const A = newApp(st);
  const start = A.ui.startGame(5001);
  const startJson = j(start);
  const r = A.ui.act({ type: 'finish' }); // year では出せない操作（actions() にない）
  assert.equal(r, null, 'rejected のとき ui.act が null を返さない');
  assert.equal(A.ui.app.state, null);
  assert.match(String(A.ui.app.abandoned), /断られ/);
  assert.equal(A.shown[A.shown.length - 1], 'title');
  const p = parsedOf(A, st);
  assert.equal(p.broken, false);
  assert.deepStrictEqual(D.plain(p.best), BEST_A, '最高記録が消えた');
  // D-053（T-306）：rejected では続きを消さない。年の始めの run そのものが残る（null は不合格。例外のときは D-052 のまま消える）
  assert.ok(p.run !== null && j(p.run) === startJson, 'rejected のあとの保存の run が、年の始めの run のまま残っていない');
  console.log('save-storage rejected のあとの保存の run：残っている（D-053 の動き）');
});
