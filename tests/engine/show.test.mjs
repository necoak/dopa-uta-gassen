// 曲順・本番・視聴率・他局・審査のテスト（T-108。企画書2節「1年の流れ」・4節「視聴率のしくみ」・5節「スロットの役」、
// docs/api.md 4節〜7節の order・show・slotsOpened・showStarted・performed・showEnded）。
// 期待する決まり（操作・イベントの並びと中身・view の項目）は docs/api.md と backlog の T-108 の完了条件から写す。
// 数値は config の仮の値なので、値そのものより決まり（向き・差の出どころ）を見る。出来を1つに決めた別のエンジン（loadEngine で読み直して
// config を書き換えたもの）と、本番の直前の state（JSON の素の値）を少し書き換えたもので、視聴率の動きを1つずつ確かめる。
// 共通の完了条件 C6（純粋）・C7（actions は断られない）も、phase order・show についてここで見る。
// いちばん下に、T-117（D-024・D-026）の視聴率の式の変更のテストを置く（世代の取りこぼしの係数、年ごとの他局、stats の他局のばらつき）。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noPreselect } = require('../helpers/engine.js');
const { noRules, noAir } = require('../helpers/plan.js'); // T-721（企画書16.9）

// T-606（企画書15.3。docs/api.md 11.3 (r1')）：このファイルは actions()[0] で歩いて、T-605 までに決めたシードの場面（スポンサーなしの年・降板やケチ進行のある年など）を使う。
// おすすめを選んだ状態で開くと歩き方が変わるので、おすすめを選ばずに開くエンジンにする（noPreselect。見ていることは同じ。開いたときのおすすめは recommend-t606.test.mjs）
const Dopa = loadEngine();
noPreselect(Dopa.config);
const U = Dopa.engine;
const C = Dopa.calendar;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));

const START = 19 * 60 + 15; // docs/backlog.md T-108 完了条件1：19:15〜23:45 を人数で割る
const END = 23 * 60 + 45;
const GRADE_KEYS = ['flop', 'normal', 'good', 'great', 'legend']; // docs/api.md 3節「本番の出来」
const RIVAL_KEYS = ['r1', 'r2', 'r3']; // docs/api.md 3節（他局 r1〜r3）
const NEED = config.cast.perTeam * 2;
const hhmm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
// T-117（D-024）：自局の数字には世代の取りこぼしの係数（0〜1。出場者の reach で決まる）が掛かる。
// 下の「全部の点に value が乗る」形のテストは、乗る分を（value × その本番の係数）で見る（係数が 1 の本番では今までと同じ）
const sf = (s) => Dopa.show.shortfallFactor(s);

function engineWith(patch) {
  const D = loadEngine();
  noPreselect(D.config); // T-606（上の注）
  patch(D.config);
  return D;
}

// ほかの勝手に起きるもの（ニュース・急な話・トラブル）を止める（確率0なので乱数も引かない）
function quiet(c) {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
  c.trouble.light.prob = 0;
  c.trouble.heavy.dayCap = 0;
  c.trouble.suspension.rate = 0; // T-706：活動自粛も止める
}
const QUIET = engineWith(quiet);

// 出来を1つに決めたエンジン（テーマの出来の上振れも止める。T-704：持ち味（本番で化ける・大トリの貫禄）とイベント枠の寄せも止める。前は止めて
// いなかったので、その持ち味の歌手では1つ上の出来が混ざり、「同じ出来」にならないことがあった）
function forced(grade) {
  return engineWith((c) => {
    quiet(c);
    for (const g of c.grades) g.prob = g.key === grade ? 1 : 0;
    noRules(c); // T-721：イベント枠の効き目のほか、企画の決まりは止める
    for (const t of c.singer.traits) if (t.key === 'clutch' || t.key === 'closer') t.effect = {};
    c.booking.feature.grade = 0;
  });
}
const FORCED = Object.fromEntries(GRADE_KEYS.map((k) => [k, forced(k)]));

function lcg(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

function play(E, state, { policy, stop, onStep, steps = 5000 } = {}) {
  let s = state;
  const year = s.year;
  for (let i = 0; i < steps && s.year === year; i += 1) {
    if (stop && stop(s)) return s;
    const acts = E.actions(s);
    const a = policy ? policy(s, acts) : acts[0];
    const r = E.apply(s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}

// QUIET のエンジンで phase まで進める（ケチ進行は先頭の削り方で抜ける）
function toPhase(phase, seed, E = QUIET.engine) {
  const s = play(E, E.create({ seed }), { stop: (x) => x.phase === phase });
  assert.equal(s.phase, phase);
  return s;
}

const singerOf = (s, id) => s.singers.find((x) => x.id === id);
const teamOf = (s, id) => s.cast.find((c) => c.id === id).team;
const times = (n) => Array.from({ length: n }, (_, i) => START + Math.round((i * (END - START)) / n));

// 本番を最後まで回す（E のエンジンで perform を続ける）。イベントを集める
function runShow(E, s) {
  const performed = [];
  let ended = null;
  let x = s;
  while (x.phase === 'show' && x.show.index < x.show.total) {
    const r = E.apply(x, { type: 'perform' });
    assert.notEqual(r.events[0].type, 'rejected');
    for (const e of r.events) {
      if (e.type === 'performed') performed.push(e);
      if (e.type === 'showEnded') ended = e;
    }
    x = r.state;
  }
  return { performed, ended, state: x };
}

// 1組だけ歌わせ、その組の performed を返す
function performOnce(E, s) {
  const r = E.apply(s, { type: 'perform' });
  assert.equal(r.events[0].type, 'performed', JSON.stringify(r.events[0]));
  return r.events[0];
}

// state の一部を書き換えた複製（JSON の素の値なので、深く写してから書き換える）
function patched(s, fn) {
  const x = plain(s);
  fn(x);
  return x;
}

// ---------------------------------------------------------------------------
// 完了条件1：order（最初の曲順・時刻・トリと大トリ・急な話の時刻・見込み・swap・proceed）
// ---------------------------------------------------------------------------

test('order に入るとき：eventOpened → slotsOpened { slots: [{ singerId, team, time }] }。最初の曲順は、打診の歌手がその行の枠の位置（T-717 の place）、place がなければ人気の低い順で組が交互。時刻は 19:15〜23:45 を人数で割る', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let s = play(QUIET.engine, QUIET.engine.create({ seed }), { stop: (x) => x.done.includes('announce') && x.phase === 'year' });
    let step = null;
    while (s.phase === 'year') {
      step = QUIET.engine.apply(s, { type: 'advance' });
      s = step.state;
    }
    assert.equal(s.phase, 'order');
    const types = step.events.map((e) => e.type);
    assert.deepEqual(plain(types.slice(-2)), ['eventOpened', 'slotsOpened']);
    const slots = plain(step.events[step.events.length - 1].slots);
    const n = s.cast.length;
    assert.equal(slots.length, n);
    assert.deepEqual(slots.map((x) => x.singerId).slice().sort(), plain(s.cast.map((c) => c.id)).slice().sort(), '出場者がちょうど1回ずつ');
    assert.deepEqual(slots.map((x) => x.time), times(n));
    for (const x of slots) assert.equal(x.team, teamOf(s, x.singerId));
    assert.deepEqual(plain(s.order), slots.map((x) => x.singerId), 'state.order は出る順の歌手の id');
    // T-717（企画書16.8「秋に決まった歌手は、最初の曲順でその枠の位置に置く」）
    for (const c of s.cast) if (c.place) assert.equal(s.order.indexOf(c.id), Dopa.show.placeIndex(c.place, n), c.place); // ケチ進行で替わった歌手には place がない
    assert.equal(s.cast.filter((c) => c.place).length, n - (s.offers.cutOut || []).length); // place がないのは、ケチ進行で替わった歌手だけ
    // 位置の決まっていない出場者だけなら（降板のあとなど）、T-108 からの決まりのまま
    const free = patched(s, (x) => x.cast.forEach((c) => delete c.place));
    const old = plain(Dopa.show.initialOrder(free)).map((singerId) => ({ singerId, team: teamOf(s, singerId) }));
    // 組が交互（組の数がそろっているので）
    for (let i = 1; i < n; i += 1) assert.notEqual(old[i].team, old[i - 1].team, `seed ${seed} ${i}`);
    // 組の中では人気の低い順
    for (const t of ['shu', 'gin']) {
      const pops = old.filter((x) => x.team === t).map((x) => singerOf(s, x.singerId).popularity);
      for (let i = 1; i < pops.length; i += 1) assert.ok(pops[i] >= pops[i - 1], `seed ${seed} ${t} ${pops}`);
    }
    // 最初の1組は、組ごとのいちばん人気の低い歌手のうち、人気の低いほう
    const lowest = (t) => Math.min(...s.cast.filter((c) => c.team === t).map((c) => singerOf(s, c.id).popularity));
    assert.equal(singerOf(s, old[0].singerId).popularity, Math.min(lowest('shu'), lowest('gin')));
  }
});

test('view.order：slots（timeLabel つき）・toriIndex・ootoriIndex（最後の2組）・guestAt・outlook。急な話を呼んでいなければ guestAt は null', () => {
  const s = toPhase('order', 7);
  const v = U.view(s).order;
  // T-704（docs/api.md 12.3 (w5)。D-077 (2)）：イベント枠の位置と印、動かした歌手の見込み。中身は promise-t704.test.mjs
  assert.deepEqual(Object.keys(v), ['slots', 'toriIndex', 'ootoriIndex', 'guestAt', 'outlook', 'featureIndex', 'featureFit', 'adjust', 'adjustCost', 'leftAfterAdjust', 'breaks', 'leftAfterBreaks']); // 後ろの2つは T-707（breaks-t707.test.mjs）
  const n = s.order.length;
  assert.equal(v.toriIndex, n - 2);
  assert.equal(v.ootoriIndex, n - 1);
  assert.equal(v.guestAt, null);
  v.slots.forEach((x, i) => {
    assert.deepEqual(Object.keys(x), ['singerId', 'team', 'time', 'timeLabel', 'slotKey', 'booked', 'mood', 'surgedBoost', 'surgedClosing', 'lastStage', 'lastStageBoost', 'lastStageClosing', 'hitBoost']); // slotKey からの5つは T-704（surged は D-079）、lastStage からの3つは T-705、hitBoost は T-716
    assert.equal(x.singerId, s.order[i]);
    assert.equal(x.timeLabel, hhmm(x.time));
  });
  assert.equal(v.slots[0].timeLabel, '19:15');
  assert.ok(['low', 'even', 'high'].includes(v.outlook.key));
  assert.equal(v.outlook.label, config.outlooks.find((o) => o.key === v.outlook.key).label);
  // 急な話を呼んだ年は、その時刻（21:30）が出る
  const g = config.guest.options[0];
  const withGuest = patched(s, (x) => {
    x.guest = { id: g.id, at: g.at, length: g.length };
  });
  assert.deepEqual(plain(U.view(withGuest).order.guestAt), { time: g.at, timeLabel: hhmm(g.at) });
  assert.equal(hhmm(g.at), '21:30');
  // その phase でないときは null
  assert.equal(U.view(toPhase('announce', 7)).order, null);
});

test('outlook：乱数を引かない（view を何度呼んでも同じ、state は変わらない）。目標が高いほど厳しく、低いほど届きそうに動く', () => {
  for (const seed of [8, 9, 10]) {
    const s = toPhase('order', seed);
    const json = JSON.stringify(s);
    const o = plain(U.view(s).order.outlook);
    for (let i = 0; i < 3; i += 1) assert.deepEqual(plain(U.view(s).order.outlook), o);
    assert.equal(JSON.stringify(s), json);
    const exp = Dopa.show.expectedAvg(s);
    assert.ok(exp > 5 && exp < 55, `期待の平均 ${exp}`);
    assert.equal(U.view(patched(s, (x) => (x.target = exp + 10))).order.outlook.key, 'low');
    assert.equal(U.view(patched(s, (x) => (x.target = exp - 10))).order.outlook.key, 'high');
    assert.equal(U.view(patched(s, (x) => (x.target = exp - (config.show.outlook.high + config.show.outlook.even) / 2))).order.outlook.key, 'even');
  }
});

test('order の actions：先頭は proceed、続けて a < b の位置の入れ替え。swap は selected { what: order, value: [a, b] } でその場で入れ替わる。乱数を引かない', () => {
  const s = toPhase('order', 11);
  const n = s.order.length;
  const acts = plain(U.actions(s));
  assert.deepEqual(acts[0], { type: 'proceed' });
  const want = [];
  for (let a = 0; a < n; a += 1) for (let b = a + 1; b < n; b += 1) want.push({ type: 'swap', a, b });
  assert.deepEqual(acts.slice(1), want);
  const r = U.apply(s, { type: 'swap', a: 0, b: n - 1 });
  assert.deepEqual(plain(r.events), [{ type: 'selected', what: 'order', value: [0, n - 1] }]);
  assert.equal(r.state.order[0], s.order[n - 1]);
  assert.equal(r.state.order[n - 1], s.order[0]);
  assert.deepEqual(plain(r.state.order.slice(1, -1)), plain(s.order.slice(1, -1)));
  assert.equal(r.state.rng, s.rng);
  // 入れ替えたあとの view は新しい並び（時刻は位置で決まる）
  const v = U.view(r.state).order;
  assert.equal(v.slots[0].singerId, s.order[n - 1]);
  assert.equal(v.slots[0].time, START);
  // 向きが逆・同じ位置・範囲の外は断られる（例外を投げない）
  for (const bad of [{ type: 'swap', a: 1, b: 0 }, { type: 'swap', a: 2, b: 2 }, { type: 'swap', a: 0, b: n }, { type: 'swap', a: -1, b: 0 }, { type: 'swap' }, { type: 'perform' }, { type: 'advance' }]) {
    const x = U.apply(s, bad);
    assert.equal(x.events[0].type, 'rejected', JSON.stringify(bad));
    assert.equal(x.state, s);
  }
  // swap は order のときだけ
  assert.equal(U.apply(toPhase('announce', 11), { type: 'swap', a: 0, b: 1 }).events[0].type, 'rejected');
});

test('order の proceed：eventClosed（key order、next year、summary はトリ・大トリの名前）→ fed。曲順は残り、乱数を引かない', () => {
  const s0 = toPhase('order', 12);
  const s = U.apply(s0, { type: 'swap', a: 1, b: 4 }).state;
  const r = U.apply(s, { type: 'proceed' });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed']);
  const n = s.order.length;
  const name = (i) => singerOf(s, s.order[i]).name;
  const summary = config.feedTexts.order.replace('{tori}', name(n - 2)).replace('{ootori}', name(n - 1));
  assert.equal(r.events[0].key, 'order');
  assert.equal(r.events[0].next, 'year');
  assert.equal(r.events[0].summary, summary);
  assert.equal(r.events[0].delta, 0);
  assert.equal(r.events[1].items[0].text, summary);
  assert.equal(r.state.phase, 'year');
  assert.deepEqual(plain(r.state.order), plain(s.order));
  assert.equal(r.state.rng, s.rng);
  assert.ok(r.state.done.includes('order'));
});

test('最初の曲順：組の数が1つ違う（降板で枠を詰めた）ときも交互で、多い組が最初と最後。時刻は残りの数で割る', () => {
  for (const seed of [13, 14, 15]) {
    const s0 = toPhase('order', seed);
    // 発表のあと〜曲順の前に、朱組の1人が降板して詰めた形にする
    const out = s0.cast.find((c) => c.team === 'shu').id;
    const s = patched(s0, (x) => {
      x.cast = x.cast.filter((c) => c.id !== out);
    });
    const order = Dopa.show.initialOrder(s);
    assert.equal(order.length, NEED - 1);
    const teams = order.map((id) => teamOf(s, id));
    assert.equal(teams[0], 'gin');
    assert.equal(teams[teams.length - 1], 'gin');
    for (let i = 1; i < teams.length; i += 1) assert.notEqual(teams[i], teams[i - 1]);
    const withOrder = patched(s, (x) => (x.order = order));
    const v = U.view(withOrder).order;
    assert.deepEqual(plain(v.slots.map((x) => x.time)), times(NEED - 1));
    assert.equal(v.toriIndex, NEED - 3);
    assert.equal(v.ootoriIndex, NEED - 2);
  }
});

// ---------------------------------------------------------------------------
// 完了条件2・3：show（showStarted・perform・performed・showEnded・proceed）
// ---------------------------------------------------------------------------

test('show に入るとき：showStarted { slots（曲順のとおり）, extras（司会・演出・急な話・使い回しのキー） }。view.show の最初の形', () => {
  // 司会だけの年（演出・急な話・使い回しのない年）を使う。シード 16 はケチ進行でセットを使い回す年になったことがある（T-153）。
  // 今年の話題（D-079）の歌手も、出演交渉の当たり（T-716）の歌手も出ない年でもある（出る年の extras は promise-t704・spin-t716.test.mjs）。
  // 値や乱数の順が変わるたびに替えなくて済むよう、16 から順に司会だけの年を探す（足場だけ。見ていることは同じ）
  let s0 = null;
  for (let seed = 16; seed < 2000 && !s0; seed += 1) {
    const x = toPhase('order', seed);
    if (!x.choices.stage.length && !x.guest && !x.reuseSet && !x.order.some((id) => x.surged.includes(id) || Dopa.booking.hitOf(x, id))) s0 = x;
  }
  assert.ok(s0, '司会だけの年がない');
  const swapped = U.apply(s0, { type: 'swap', a: 0, b: 3 }).state;
  let step = null;
  let s = U.apply(swapped, { type: 'proceed' }).state;
  while (s.phase !== 'show') {
    step = QUIET.engine.apply(s, QUIET.engine.actions(s)[0]);
    s = step.state;
  }
  const started = step.events.find((e) => e.type === 'showStarted');
  assert.equal(step.events[step.events.length - 1].type, 'showStarted');
  const n = swapped.order.length;
  assert.deepEqual(plain(started.slots), plain(swapped.order.map((id, i) => ({ singerId: id, team: teamOf(s, id), time: times(n)[i] }))));
  // T-722（企画書16.9）：番組全体への上乗せと裏番組の印は、司会のあとに続く（中身は plan-t722.test.mjs）
  const own = ['air', 'repeat', 'hits', 'roll', 'ura'];
  assert.deepEqual(plain(started.extras).filter((x) => !own.includes(x.kind)), [{ kind: 'host', id: s.choices.host }]);
  assert.ok(started.extras.slice(1).every((x) => own.includes(x.kind) && x.id === null));
  const v = U.view(s).show;
  // guestAt は T-401（(n2)。docs/api.md 7節「view の書き足し（M4）」）。winner・winnerLabel は T-502（(o1)。7節「view の書き足し（M5）」。歌い終える前は null）
  assert.deepEqual(Object.keys(v), ['index', 'total', 'slots', 'scores', 'curve', 'rating', 'rivals', 'extras', 'done', 'toriIndex', 'ootoriIndex', 'guestAt', 'featureIndex', 'featureFit', 'winner', 'winnerLabel', 'avg', 'extraItems']); // avg は T-729（H-079 (3)）。 // featureIndex・featureFit は T-704（D-077 (2)）
  assert.equal(v.winner, null);
  assert.equal(v.winnerLabel, null);
  assert.equal(v.index, 0);
  assert.equal(v.total, n);
  assert.equal(v.done, false);
  assert.deepEqual(plain(v.scores), { shu: 0, gin: 0 });
  assert.deepEqual(plain(v.curve), []);
  assert.ok(v.rating > 0);
  assert.deepEqual(plain(v.rivals), config.show.rivals.map((r) => ({ key: r.key, name: r.name })));
  assert.deepEqual(plain(v.rivals.map((r) => r.key)), RIVAL_KEYS);
  for (const x of v.slots) {
    assert.deepEqual(Object.keys(x), ['singerId', 'team', 'timeLabel', 'grade', 'gradeLabel', 'score', 'time', 'slotKey', 'booked', 'mood', 'surgedBoost', 'surgedClosing', 'lastStage', 'lastStageBoost', 'lastStageClosing', 'hitBoost']); // time は T-401（(n2)）、slotKey からの5つは T-704（surged は D-079）、lastStage からの3つは T-705、hitBoost は T-716
    assert.equal(x.grade, null);
    assert.equal(x.gradeLabel, null);
    assert.equal(x.score, null);
  }
  assert.equal(v.extras.length, started.extras.length); // 1つの印に1つの文（T-722 で空気・裏番組が足された）
  assert.deepEqual(plain(U.actions(s)), [{ type: 'perform' }]);
  // 演出・急な話・使い回しのある年の extras
  const g = config.guest.options[0];
  const rich = patched(swapped, (x) => {
    x.choices.stage = ['led', 'fire'];
    x.guest = { id: g.id, at: g.at, length: g.length };
    x.reuseSet = true;
  });
  const keys = plain(Dopa.show.extraKeys(rich));
  assert.deepEqual(keys.slice(5).filter((x) => !own.includes(x.kind)), []); // T-722 の印は後ろに続く
  assert.deepEqual(keys.slice(0, 5), [{ kind: 'host', id: rich.choices.host }, { kind: 'stage', id: 'led' }, { kind: 'stage', id: 'fire' }, { kind: 'guest', id: g.id }, { kind: 'reuseSet', id: null }]);
  assert.equal(Dopa.show.extraItems(rich).length, keys.length);
});

test('perform：出場者の数だけ。performed の中身（docs/api.md 6節）、得点は出来から（Q4 の案 A）、curve はその組の時間。最後に showEnded、そのあと proceed だけ。proceed で result', () => {
  for (const seed of [17, 18, 19]) {
    const s = toPhase('show', seed);
    const n = s.show.total;
    const { performed, ended, state: done } = runShow(U, s);
    assert.equal(performed.length, n);
    const t = times(n);
    const sums = { shu: 0, gin: 0 };
    let prevAfter = s.show.rating;
    const allCurve = [];
    const points = [];
    performed.forEach((e, i) => {
      assert.deepEqual(Object.keys(e), ['type', 'index', 'singerId', 'team', 'grade', 'score', 'scores', 'ratingBefore', 'ratingAfter', 'avgAfter', 'curve', 'closeBonus', 'guestBoost', 'feature', 'surged', 'surgedBoost', 'lastStage', 'lastStageBoost', 'hit', 'hitBoost']); // hit・hitBoost は T-716。 feature・surged・surgedBoost は T-704（D-077 (2)・D-079）、lastStage・lastStageBoost は T-705
      assert.equal(e.index, i);
      assert.equal(e.singerId, s.order[i]);
      assert.equal(e.team, teamOf(s, e.singerId));
      assert.ok(GRADE_KEYS.includes(e.grade));
      assert.equal(e.score, config.show.grade.points[e.grade], '審査の得点は出来の点（Q4 の案 A）');
      sums[e.team] += e.score;
      assert.deepEqual(plain(e.scores), plain(sums));
      assert.equal(e.ratingBefore, prevAfter);
      prevAfter = e.ratingAfter;
      const t1 = i + 1 < n ? t[i + 1] : END;
      assert.ok(e.curve.length >= 1);
      for (const p of e.curve) {
        assert.deepEqual(Object.keys(p), ['minute', 'us', 'r1', 'r2', 'r3']);
        assert.ok(p.minute >= t[i] && p.minute < t1, `${p.minute} は ${t[i]}〜${t1}`);
        assert.equal((p.minute - START) % config.show.curveStep, 0);
        assert.ok(p.us >= config.show.clamp[0] && p.us <= config.show.clamp[1]);
      }
      assert.equal(e.ratingAfter, e.curve[e.curve.length - 1].us);
      // T-729（docs/api.md 12.11）：ここまでの平均は、歌った分の点の平均（view の show.avg は forecast-t729.test.mjs）
      points.push(...e.curve.map((p) => p.us));
      assert.equal(e.avgAfter, Math.round((points.reduce((a, x) => a + x, 0) / points.length) * 10) / 10);
      assert.equal(e.guestBoost, 0, '急な話を呼んでいない');
      assert.ok(e.closeBonus >= 0);
      allCurve.push(...e.curve);
    });
    // curve は放送の全部を3分ごとにすき間なく
    assert.equal(allCurve.length, (END - START) / config.show.curveStep);
    allCurve.forEach((p, k) => assert.equal(p.minute, START + k * config.show.curveStep));
    // showEnded
    assert.deepEqual(Object.keys(ended), ['type', 'scores', 'winner', 'decidedAtLast', 'avgRating', 'rivalAvg']);
    assert.deepEqual(plain(ended.scores), plain(sums));
    assert.equal(ended.winner, sums.shu === sums.gin ? 'draw' : sums.shu > sums.gin ? 'shu' : 'gin');
    const mean = (k) => Math.round((allCurve.reduce((a, p) => a + p[k], 0) / allCurve.length) * 10) / 10;
    assert.equal(ended.avgRating, mean('us'));
    assert.deepEqual(plain(ended.rivalAvg), { r1: mean('r1'), r2: mean('r2'), r3: mean('r3') });
    // decidedAtLast（docs/api.md 6節の注）：最後の組の前、その組の組が負けているか同点で、差が出来の最高の得点以下
    const last = performed[n - 1];
    const prev = n >= 2 ? performed[n - 2].scores : { shu: 0, gin: 0 };
    const other = last.team === 'shu' ? 'gin' : 'shu';
    const gap = prev[other] - prev[last.team];
    assert.equal(ended.decidedAtLast, gap >= 0 && gap <= Math.max(...Object.values(config.show.grade.points)));
    // 全員のあと
    assert.deepEqual(plain(U.actions(done)), [{ type: 'proceed' }]);
    assert.equal(U.apply(done, { type: 'perform' }).events[0].type, 'rejected');
    assert.equal(done.counts.performs, n);
    const v = U.view(done).show;
    assert.equal(v.done, true);
    assert.equal(v.index, n);
    v.slots.forEach((x, i) => {
      assert.equal(x.grade, performed[i].grade);
      assert.equal(x.gradeLabel, config.grades.find((g) => g.key === x.grade).label);
      assert.equal(x.score, performed[i].score);
    });
    assert.equal(v.curve.length, allCurve.length);
    assert.equal(v.rating, last.ratingAfter);
    const r = U.apply(done, { type: 'proceed' });
    // T-109 から、show の proceed は eventClosed → fed → yearJudged（docs/api.md 6節の並び）
    assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed', 'yearJudged']);
    assert.equal(r.events[0].key, 'show');
    assert.equal(r.events[0].next, 'result');
    assert.equal(r.events[0].summary, config.feedTexts.show.replace('{avg}', String(ended.avgRating)).replace('{winner}', config.feedTexts.winners[ended.winner]));
    assert.equal(r.state.phase, 'result');
    // 1年目は更迭も勇退もない（T-109：更迭は2年続けて下回ったとき、勇退は在任 producer.retireMinYears 年から）
    assert.deepEqual(plain(U.actions(r.state)), [{ type: 'nextYear' }]);
    // 本番の記録は結果の判定（T-109）のために result のあいだ残る。次の年で空になる
    assert.ok(r.state.show && r.state.show.ended);
    const y2 = U.apply(r.state, { type: 'nextYear' }).state;
    assert.equal(y2.show, null);
    assert.equal(y2.order, null);
  }
});

test('decidedAtLast：最後の組の組が勝っていれば false、負けて差が最高点以下なら true、最高点より大きく負けていれば false（state の得点を書き換えて確かめる）', () => {
  const s = toPhase('show', 20);
  const n = s.show.total;
  let x = s;
  for (let i = 0; i < n - 1; i += 1) x = U.apply(x, { type: 'perform' }).state;
  const lastTeam = teamOf(x, x.order[n - 1]);
  const other = lastTeam === 'shu' ? 'gin' : 'shu';
  const max = Math.max(...Object.values(config.show.grade.points));
  const cases = [
    [10, 9, false], // 最後の組の組が1点勝っている
    [10, 10, true], // 同点
    [10, 10 + max, true], // ちょうど最高点の差
    [10, 11 + max, false], // 最高点より大きい差
  ];
  for (const [mine, theirs, want] of cases) {
    const st = patched(x, (y) => {
      y.show.scores[lastTeam] = mine;
      y.show.scores[other] = theirs;
    });
    const ended = U.apply(st, { type: 'perform' }).events.find((e) => e.type === 'showEnded');
    assert.equal(ended.decidedAtLast, want, `${mine} 対 ${theirs}`);
  }
});

// ---------------------------------------------------------------------------
// 完了条件2：出来のスロット（歌唱力が高いほどぶれが小さく、名演が出やすい）
// ---------------------------------------------------------------------------

test('出来の確率：合計1。歌唱力が中くらい（skillMid）なら config.grades の prob。歌唱力が高いほど失敗が減り、名演・伝説の名演が増える', () => {
  const s = toPhase('show', 21);
  const noTheme = patched(s, (x) => (x.choices.theme = null));
  // T-617：持ち味の効き目（本番で化ける・ムラがある・大トリの貫禄）はここでは除く（持ち味なしの歌手。効き目は stars-t617-effects.test.mjs）
  const base = Object.assign({}, singerOf(s, s.order[0]), { trait: null });
  const probsAt = (skill) => Dopa.show.gradeProbs(noTheme, Object.assign({}, base, { skill }));
  const mid = probsAt(config.show.grade.skillMid);
  mid.forEach((p, i) => assert.ok(near(p.prob, config.grades[i].prob), `${p.key}`));
  let prev = null;
  for (let skill = config.singer.statRange.skill[0]; skill <= config.singer.statRange.skill[1]; skill += 5) {
    const ps = probsAt(skill);
    assert.ok(near(ps.reduce((a, p) => a + p.prob, 0), 1));
    assert.deepEqual(plain(ps.map((p) => p.key)), GRADE_KEYS);
    const by = Object.fromEntries(ps.map((p) => [p.key, p.prob]));
    if (prev) {
      assert.ok(by.flop < prev.flop, `skill ${skill}：失敗が減る`);
      assert.ok(by.great + by.legend > prev.great + prev.legend, `skill ${skill}：名演が増える`);
      assert.ok(by.legend > prev.legend);
    }
    prev = by;
  }
});

// T-721（企画書16.9・D-088 (d3)）：企画の効き目は決まりだけになり、出来の確率は変えない（前の期待：テーマの effect.grade に合う歌手はよい出来に寄る）。
// 残るのはイベント枠の寄せだけ（booking-ai-t703.test.mjs）
test('出来の確率：イベント枠のほかでは、どの企画でも変わらない', () => {
  const s = toPhase('show', 22);
  const singer = Object.assign({}, singerOf(s, s.order[0]), { trait: null }); // 先頭で歌う
  const want = plain(Dopa.show.gradeProbs(patched(s, (x) => (x.choices.theme = null)), singer));
  for (const t of config.plan.themes) assert.deepEqual(plain(Dopa.show.gradeProbs(patched(s, (x) => (x.choices.theme = t.id)), singer)), want, t.id);
});

test('出来の抽選：実際に出る出来の割合が gradeProbs の近く（4σ）。perform は乱数を1つだけ引く', () => {
  const s = toPhase('show', 23);
  const want = Dopa.show.gradeProbs(s, singerOf(s, s.order[0]));
  const count = Object.fromEntries(GRADE_KEYS.map((k) => [k, 0]));
  const n = 4000;
  for (let k = 1; k <= n; k += 1) {
    const st = Object.assign({}, s, { rng: (k * 2654435761) >>> 0 });
    const r = U.apply(st, { type: 'perform' });
    count[r.events[0].grade] += 1;
    if (k <= 20) {
      const rng = Dopa.rng.create(st.rng);
      rng.next();
      assert.equal(r.state.rng, rng.save(), '乱数は1つだけ');
    }
  }
  for (const p of want) {
    const sd = Math.sqrt((n * p.prob * (1 - p.prob)) || 1);
    assert.ok(Math.abs(count[p.key] - n * p.prob) <= 4 * sd + 1, `${p.key} ${count[p.key]} / ${n * p.prob}`);
  }
});

// ---------------------------------------------------------------------------
// 完了条件4・5・6：視聴率のしくみ（企画書4節）と他局
// ---------------------------------------------------------------------------

// T-117（D-026）で、他局の数字に年の強さ（Dopa.show.rivalYear(シード, 年)）が足されるようになった。
// 同じ年の中で組み方や出来で変わらないことはそのまま見る。比べる相手を「config の数字」から「config の数字 ＋ その年の強さ」に、
// 同じ時刻の数字が同じことを「シードをまたいで」から「同じシード・同じ年の中で」に直した（年とシードで強さが変わるのは D-026 の仕様）
test('他局の数字は組み方や出来で変わらない：違う顔ぶれ・違う曲順・違う出来でも、同じシード・同じ年の同じ時刻なら同じ数字（config の時間帯ごとの数字の直線 ＋ その年の強さ）', () => {
  const seen = {};
  const runs = [];
  for (const seed of [24, 25]) {
    const s = toPhase('show', seed);
    const strength = Dopa.show.rivalYear(s.seed, s.year);
    runs.push({ seed, strength, run: runShow(U, s) });
    runs.push({ seed, strength, run: runShow(FORCED.legend.engine, s) });
    runs.push({ seed, strength, run: runShow(FORCED.flop.engine, patched(s, (x) => x.order.reverse())) });
  }
  for (const { seed, strength, run: r } of runs) {
    for (const e of r.performed) {
      for (const p of e.curve) {
        const rv = plain(Dopa.show.rivalAt(p.minute, strength));
        assert.deepEqual({ r1: p.r1, r2: p.r2, r3: p.r3 }, rv);
        const key = seed + ':' + p.minute;
        if (seen[key]) assert.deepEqual(seen[key], rv);
        seen[key] = rv;
      }
    }
  }
  assert.equal(Object.keys(seen).length, 2 * ((END - START) / config.show.curveStep));
  // config の点の上ではその数字、あいだは直線
  for (const r of config.show.rivals) {
    for (const p of r.points) assert.equal(Dopa.show.rivalAt(p.at)[r.key], p.value);
    const a = r.points[0];
    const b = r.points[1];
    const mid = (a.at + b.at) / 2;
    assert.ok(near(Dopa.show.rivalAt(mid)[r.key], Math.round(((a.value + b.value) / 2) * 10) / 10, 0.051));
  }
  // 自局の平均は出来で変わるが、他局の平均は変わらない
  const avgs = runs.slice(0, 3).map((x) => x.run.ended.avgRating);
  assert.ok(avgs[1] > avgs[0] || avgs[1] > avgs[2]);
  assert.deepEqual(plain(runs[0].run.ended.rivalAvg), plain(runs[1].run.ended.rivalAvg));
  assert.deepEqual(plain(runs[0].run.ended.rivalAvg), plain(runs[2].run.ended.rivalAvg));
});

test('同じ顔ぶれで出来がよいほど視聴率が上がる（出来を1つに決めたエンジンで本番を通す。平均も、1組ずつの点も）', () => {
  for (const seed of [26, 27, 28]) {
    const s = toPhase('show', seed);
    const avg = GRADE_KEYS.map((k) => runShow(FORCED[k].engine, s).ended.avgRating);
    for (let i = 1; i < avg.length; i += 1) assert.ok(avg[i] > avg[i - 1], `seed ${seed}：${GRADE_KEYS[i]} ${avg[i]} > ${GRADE_KEYS[i - 1]} ${avg[i - 1]}`);
    // 1組だけを比べる（得点差を大きくして接戦ボーナスを0にそろえる）。どの点でも、出来のよいほうが高い
    const st = patched(s, (x) => {
      x.show.scores.shu = 1000;
    });
    const curves = GRADE_KEYS.map((k) => performOnce(FORCED[k].engine, st));
    for (const c of curves) assert.equal(c.closeBonus, 0);
    for (let i = 1; i < curves.length; i += 1) {
      curves[i].curve.forEach((p, k) => assert.ok(p.us > curves[i - 1].curve[k].us || p.us === config.show.clamp[1], `${GRADE_KEYS[i]} の ${p.minute}`));
    }
  }
});

test('接戦ボーナス：後半ほど、得点差が小さいほど大きい。そのぶん全部の点が上がる（同じ出来・同じ組で、得点だけ書き換えて比べる）', () => {
  const s = toPhase('show', 29);
  const n = s.show.total;
  let late = s;
  for (let i = 0; i < n - 1; i += 1) late = FORCED.normal.engine.apply(late, { type: 'perform' }).state;
  const lastTeam = teamOf(late, late.order[n - 1]);
  const other = lastTeam === 'shu' ? 'gin' : 'shu';
  const setGap = (st, gap) =>
    patched(st, (y) => {
      y.show.scores[other] = 20 + gap + config.show.grade.points.normal;
      y.show.scores[lastTeam] = 20;
    });
  const close = performOnce(FORCED.normal.engine, setGap(late, 0)); // この組のあと同点
  const mid = performOnce(FORCED.normal.engine, setGap(late, 3));
  const far = performOnce(FORCED.normal.engine, setGap(late, 30));
  const range = config.show.close.range;
  assert.equal(far.closeBonus, 0);
  assert.ok(close.closeBonus > mid.closeBonus && mid.closeBonus > 0);
  assert.ok(near(close.closeBonus, Math.round(range * config.show.close.per * 10) / 10), '最後の組は 進み 1');
  close.curve.forEach((p, k) => {
    assert.ok(near(p.us - far.curve[k].us, close.closeBonus * sf(late), 0.11), `${p.minute}`);
    assert.ok(p.us > mid.curve[k].us);
  });
  // 前半の組は、同じ差でもボーナスが小さい
  const early = performOnce(FORCED.normal.engine, patched(s, (y) => {
    y.show.scores = { shu: 0, gin: 0 };
  }));
  const sameGapLate = performOnce(FORCED.normal.engine, patched(late, (y) => {
    y.show.scores[lastTeam] = 0;
    y.show.scores[other] = config.show.grade.points.normal;
  }));
  assert.ok(early.closeBonus < sameGapLate.closeBonus, `${early.closeBonus} < ${sameGapLate.closeBonus}`);
});

// 宿題 H-013 (1)：接戦ボーナスの「後半ほど」の重み (i+1)/n を外すと落ちるテスト。この組のあとの得点差が同じ（0）で、組の番号だけを変えて比べる
test('接戦ボーナスの後半の重み：この組のあとの得点差が同じなら、ボーナスは range × per ×（組の番号 ＋ 1）÷ 出場者の数（前の組ほど小さい）', () => {
  const s = toPhase('show', 29);
  const n = s.show.total;
  const pts = config.show.grade.points.normal;
  const { range, per } = config.show.close;
  const bonusAt = (i) => {
    let st = s;
    for (let k = 0; k < i; k += 1) st = FORCED.normal.engine.apply(st, { type: 'perform' }).state;
    const team = teamOf(st, st.order[i]);
    const other = team === 'shu' ? 'gin' : 'shu';
    // この組が歌ったあとに同点になる得点にしておく
    const e = performOnce(FORCED.normal.engine, patched(st, (y) => {
      y.show.scores[team] = 20;
      y.show.scores[other] = 20 + pts;
    }));
    assert.equal(e.scores.shu, e.scores.gin, '歌ったあとは同点');
    return e.closeBonus;
  };
  const first = bonusAt(0);
  const mid = bonusAt(Math.floor(n / 2));
  const last = bonusAt(n - 1);
  assert.ok(near(first, Math.round(range * per * (1 / n) * 10) / 10), `最初の組 ${first}`);
  assert.ok(near(mid, Math.round(range * per * ((Math.floor(n / 2) + 1) / n) * 10) / 10), `真ん中の組 ${mid}`);
  assert.ok(near(last, Math.round(range * per * 10) / 10), `最後の組 ${last}`);
  assert.ok(first < mid && mid < last, `${first} < ${mid} < ${last}`);
});

// 宿題 H-013 (1)：目玉（highlight）を外すと落ちるテスト。前の組の出来だけを変えて、次の組のはじめ minutes 分の点を比べる
test('目玉：前の組が名演・伝説の名演なら、次の組のはじめ highlight.minutes 分だけ、その出来の value × rate が全部の点に乗る。そのあとの点と、ほかの出来のあとは乗らない', () => {
  const s = toPhase('show', 31);
  let st = s;
  for (let k = 0; k < 3; k += 1) st = FORCED.normal.engine.apply(st, { type: 'perform' }).state;
  const i = st.show.index;
  const n = st.show.total;
  const t0 = times(n)[i];
  const h = config.show.highlight;
  const after = (grade) => performOnce(FORCED.normal.engine, patched(st, (y) => {
    y.show.lastGrade = grade;
    y.show.scores = { shu: 1000, gin: 0 }; // 接戦ボーナスを0にする
  }));
  const base = after('normal');
  assert.equal(base.closeBonus, 0);
  const inside = (p) => p.minute < t0 + h.minutes;
  assert.ok(base.curve.some(inside) && base.curve.some((p) => !inside(p)), '目玉の時間とそのあとの点がある');
  for (const g of h.grades) {
    const boost = config.show.grade.value[g] * h.rate;
    assert.ok(boost > 0, g);
    const e = after(g);
    e.curve.forEach((p, k) => {
      const d = p.us - base.curve[k].us;
      if (inside(p)) assert.ok(near(d, boost * sf(st), 0.11), `${g} ${p.minute}：${d} と ${boost}`);
      else assert.ok(near(d, 0, 1e-9), `${g} ${p.minute}：目玉の時間のあとは乗らない`);
    });
  }
  // 目玉でない出来（好演）のあとは乗らない
  const good = after('good');
  assert.ok(!h.grades.includes('good'));
  good.curve.forEach((p, k) => assert.ok(near(p.us, base.curve[k].us, 1e-9), `${p.minute}`));
});

// 宿題 H-013 (1)：lateGain を外すと落ちるテスト。土台の上がり（base.rise）と出来の弱まり（grade.decay）を0にしたエンジンで、
// 同じ歌手を最初と最後の枠で歌わせる。lateGain を0にしたエンジンでは全部の点が同じになることも確かめる（差の出どころが lateGain だけ）
test('lateGain：土台の上がりを0にしても、同じ歌手・同じ出来なら後ろの枠ほど数字が高い（lateGain を0にすると同じ）', () => {
  const flatEngine = (lateGain) => engineWith((c) => {
    quiet(c);
    for (const g of c.grades) g.prob = g.key === 'normal' ? 1 : 0;
    noRules(c); // T-721：イベント枠の効き目のほか、企画の決まりは止める
    c.show.base.rise = 0;
    c.show.grade.decay = 0;
    if (lateGain !== undefined) c.show.singer.lateGain = lateGain;
  }).engine;
  const s = toPhase('show', 38);
  const st = patched(s, (x) => (x.show.scores.shu = 1000));
  const lateOf = (x0) => patched(x0, (x) => {
    const n = x.order.length;
    const t = x.order[0];
    x.order[0] = x.order[n - 1];
    x.order[n - 1] = t;
    x.show.index = n - 1;
  });
  const E = flatEngine();
  assert.ok(config.show.singer.lateGain > 0);
  const first = performOnce(E, st);
  const last = performOnce(E, lateOf(st));
  assert.equal(last.singerId, first.singerId);
  assert.ok(Math.min(...last.curve.map((p) => p.us)) > Math.max(...first.curve.map((p) => p.us)), '後ろの枠ほど高い');
  // lateGain を0にすると、最初の枠と最後の枠の点はどれも同じ
  const Z = flatEngine(0);
  const zf = performOnce(Z, st);
  const zl = performOnce(Z, lateOf(st));
  const v0 = zf.curve[0].us;
  for (const p of zf.curve.concat(zl.curve)) assert.ok(near(p.us, v0, 1e-9), `${p.minute}：${p.us} と ${v0}`);
});

test('急な話の上乗せは、急な話の時刻（at から length 分）の点にだけ乗る。その組の performed.guestBoost に出る', () => {
  const g = config.guest.options[0];
  for (const seed of [30, 31]) {
    const s = toPhase('show', seed);
    const withGuest = patched(s, (x) => {
      x.guest = { id: g.id, at: g.at, length: g.length };
    });
    const a = runShow(FORCED.normal.engine, s).performed;
    const b = runShow(FORCED.normal.engine, withGuest).performed;
    let hit = 0;
    a.forEach((e, i) => {
      let inAct = false;
      e.curve.forEach((p, k) => {
        const q = b[i].curve[k];
        const inWindow = p.minute >= g.at && p.minute < g.at + g.length;
        if (inWindow) {
          inAct = true;
          hit += 1;
          assert.ok(near(q.us - p.us, g.boost * sf(s), 0.11), `${p.minute}：${q.us} − ${p.us}`);
        } else assert.equal(q.us, p.us, `${p.minute}`);
      });
      assert.equal(b[i].guestBoost, inAct ? g.boost : 0);
      assert.equal(e.guestBoost, 0);
    });
    assert.equal(hit, g.length / config.show.curveStep);
  }
});

test('演出：オーケストラは演歌・歌謡曲の組の時間だけ、花火は大トリの時間だけ、LEDセットは全部、ドローンは若い歌手の組だけ上がる', () => {
  const opt = (id) => config.stage.options.find((o) => o.id === id);
  for (const seed of [32, 33, 34]) {
    const s = toPhase('show', seed);
    const none = runShow(FORCED.normal.engine, patched(s, (x) => (x.choices.stage = []))).performed;
    const n = none.length;
    for (const id of ['orch', 'fire', 'led', 'drone']) {
      const o = opt(id);
      const withIt = runShow(FORCED.normal.engine, patched(s, (x) => (x.choices.stage = [id]))).performed;
      withIt.forEach((e, i) => {
        const singer = singerOf(s, e.singerId);
        let hits = false;
        if (o.effect.target === 'all') hits = true;
        if (o.effect.target === 'genres') hits = o.effect.genres.includes(singer.genre);
        if (o.effect.target === 'ootori') hits = i === n - 1;
        e.curve.forEach((p, k) => {
          const d = p.us - none[i].curve[k].us;
          if (hits) assert.ok(near(d, o.effect.value * sf(s), 0.11), `${id} ${i} ${singer.genre} ${d}`);
          else assert.equal(d, 0, `${id} ${i} ${singer.genre}`);
        });
      });
    }
  }
  // オーケストラは演歌・歌謡曲、花火は大トリ（企画書4節）
  assert.deepEqual(opt('orch').effect.genres, ['enka', 'kayo']);
  assert.equal(opt('fire').effect.target, 'ootori');
});

test('セットの使い回しで少し下がる（全部の点が ratingLoss だけ下がる）。司会の上乗せは全部の点に乗る。世代に強い司会はその世代の数字に乗る', () => {
  // T-602（15.1。予算会議の額を 2〜6億円に下げた）：先頭の操作で進めると、シード35はケチ進行でセットを使い回した年になるので、
  // 使い回していない形にそろえてから比べる（見ていること＝使い回しの分だけ下がる、は同じ）
  const s = patched(toPhase('show', 35), (x) => (x.reuseSet = false));
  const base = runShow(FORCED.normal.engine, s).performed;
  const reuse = runShow(FORCED.normal.engine, patched(s, (x) => (x.reuseSet = true))).performed;
  const host = (id) => runShow(FORCED.normal.engine, patched(s, (x) => (x.choices.host = id))).performed;
  const big = host('big');
  const ana = host('ana');
  const boost = (id) => config.plan.hosts.find((h) => h.id === id).rules[0].value;
  base.forEach((e, i) =>
    e.curve.forEach((p, k) => {
      assert.ok(near(p.us - reuse[i].curve[k].us, config.cut.reuseSet.ratingLoss * sf(s), 0.11));
      assert.ok(near(big[i].curve[k].us - ana[i].curve[k].us, boost('big') * sf(s), 0.11));
    }),
  );
  assert.ok(config.cut.reuseSet.ratingLoss > 0 && config.cut.reuseSet.ratingLoss <= 2, '少し');
  assert.ok(Dopa.show.expectedAvg(patched(s, (x) => (x.reuseSet = true))) < Dopa.show.expectedAvg(s), '見込みも下がる');
  // 世代に強い司会（T-721。前の期待：テーマ）：その世代の数字に value を足す（自局の数字は世代の重みの分だけ上がる）
  const rule = config.plan.hosts.find((h) => h.id === 'actress').rules[0];
  const w = rule.gens.reduce((a, g) => a + rule.value * config.show.generationWeights[g], 0);
  const t1 = host('actress');
  const t0 = ana;
  t1.forEach((e, i) => e.curve.forEach((p, k) => assert.ok(near(p.us - t0[i].curve[k].us, w * sf(s), 0.11))));
});

test('歌手が届く世代の数字が上がる：同じ時間・同じ出来で、歌手の届く世代を替えると、その世代の数字（genTotals）が上がる。人気が高いほど上がる', () => {
  const s = toPhase('show', 36);
  const id = s.order[0];
  const gens = config.generations.map((g) => g.key);
  const delta = (st) => {
    const r = FORCED.normal.engine.apply(st, { type: 'perform' });
    return { gt: r.state.show.genTotals, us: r.events[0].curve.map((p) => p.us) };
  };
  const reachAt = (k) => gens.map((_, j) => (j === k ? 1 : 0.03));
  const young = delta(patched(s, (x) => (singerOf(x, id).reach = reachAt(0))));
  const old = delta(patched(s, (x) => (singerOf(x, id).reach = reachAt(6))));
  assert.ok(young.gt.g10 > old.gt.g10, 'g10 は若い世代に届く歌手のほうが高い');
  assert.ok(old.gt.g70 > young.gt.g70, 'g70 は上の世代に届く歌手のほうが高い');
  const pop = (p) => delta(patched(s, (x) => (singerOf(x, id).popularity = p))).us;
  const lo = pop(40);
  const hi = pop(80);
  hi.forEach((v, k) => assert.ok(v > lo[k]));
});

test('同じ世代に強い歌手を続けると、ほかの世代が離れる：続けて届いていない世代の数（runs）が増え、grace を超えるとその世代の数字が下がる', () => {
  const s = toPhase('show', 37);
  const gens = config.generations.map((g) => g.key);
  const f = config.show.fatigue;
  // 4組続けて上の世代（g60・g70）だけに届く歌手にする
  const oldReach = gens.map((g) => (g === 'g60' || g === 'g70' ? 1 : 0.03));
  let st = patched(s, (x) => {
    for (let i = 0; i < 4; i += 1) singerOf(x, x.order[i]).reach = oldReach;
    x.show.scores.shu = 1000; // 接戦ボーナスを0にそろえる
  });
  for (let i = 0; i < 4; i += 1) {
    st = FORCED.normal.engine.apply(st, { type: 'perform' }).state;
    assert.equal(st.show.runs.g10, i + 1);
    assert.equal(st.show.runs.g70, 0);
  }
  // 届く歌手が来たら、その世代は0に戻る
  const young = patched(st, (x) => (singerOf(x, x.order[4]).reach = gens.map((g) => (g === 'g10' ? 1 : 0.03))));
  const after = FORCED.normal.engine.apply(young, { type: 'perform' }).state;
  assert.equal(after.show.runs.g10, 0);
  assert.equal(after.show.runs.g70, 1);
  // 同じ組・同じ時間で、続けて届いていない数だけが違う2つを比べる：多いほうが低い（その世代の数字から引く）
  // T-602：次に歌う歌手（order[4]）も上の世代だけに届く歌手にする（下の世代に強く届くと、その世代の runs が0に戻って引かれない。
  // 顔ぶれが変わってシード37の order[4] が下の世代に強く届く歌手になったため。見ていることは同じ）
  const fresh = patched(st, (x) => {
    for (const g of gens) x.show.runs[g] = 0;
    singerOf(x, x.order[4]).reach = oldReach;
  });
  const tired = patched(st, (x) => {
    for (const g of gens) x.show.runs[g] = 0;
    singerOf(x, x.order[4]).reach = oldReach;
    for (const g of ['g10', 'g20', 'g30', 'g40', 'g50']) x.show.runs[g] = f.grace + 3;
  });
  const a = performOnce(FORCED.normal.engine, fresh);
  const b = performOnce(FORCED.normal.engine, tired);
  b.curve.forEach((p, k) => assert.ok(p.us < a.curve[k].us, `${p.minute}`));
  // 上限：cap を超えては引かない
  // T-701（企画書16.1）：係数は、次に歌う歌手の届く世代を書き換えたあと（fresh）のものを使う（前の期待：書き換える前の st の係数。
  // 書き換えで係数が変わらないシードでしか合わない式だった。乱数の順が変わり、シード37は 1.00 から下がる年になった）
  const veryTired = patched(tired, (x) => {
    for (const g of ['g10', 'g20', 'g30', 'g40', 'g50']) x.show.runs[g] = 1000;
  });
  const maxed = performOnce(FORCED.normal.engine, veryTired);
  const w = ['g10', 'g20', 'g30', 'g40', 'g50'].reduce((sum, g) => sum + config.show.generationWeights[g], 0);
  maxed.curve.forEach((p, k) => assert.ok(near(a.curve[k].us - p.us, f.cap * w * sf(fresh), 0.11), `${p.minute}`));
});

test('後半ほど見ている人が多い：同じ歌手・同じ出来でも、後ろの時間ほど数字が高い（lateGain と土台の上がり）', () => {
  const s = toPhase('show', 38);
  const st = patched(s, (x) => (x.show.scores.shu = 1000));
  const first = performOnce(FORCED.normal.engine, st);
  // 同じ歌手を最後の枠に置く（曲順の先頭と最後を入れ替える）
  let late = patched(st, (x) => {
    const n = x.order.length;
    const t = x.order[0];
    x.order[0] = x.order[n - 1];
    x.order[n - 1] = t;
    x.show.index = n - 1;
  });
  const last = performOnce(FORCED.normal.engine, late);
  assert.equal(last.singerId, first.singerId);
  assert.ok(Math.min(...last.curve.map((p) => p.us)) > Math.max(...first.curve.map((p) => p.us)));
});

// ---------------------------------------------------------------------------
// 曲順のあとの降板と、ケチ進行の歌手の入れ替え（宿題 H-012 (5)）
// ---------------------------------------------------------------------------

test('H-012 (5)：曲順のあとのケチ進行で歌手を安い歌手に替えると、曲順の同じ位置に入る（applyCut → dropFromOrder）', () => {
  const E = engineWith((c) => {
    quiet(c);
    c.trouble.refundDropped = false;
    Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 1, maxPerYear: 1 });
  }).engine;
  let checked = 0;
  for (let seed = 40; seed <= 400 && checked < 3; seed += 1) { // T-701（足場）：前は 80 まで。乱数の順が変わり、替えられる歌手のいる年が 80 までに1つになった
    // 曲順を閉じた日のあと（12月25日）に降板を起こし、残りを0にして代役でケチ進行に入る
    let s = play(QUIET.engine, QUIET.engine.create({ seed }), { stop: (x) => x.done.includes('order') && x.phase === 'year' });
    s = patched(s, (x) => {
      x.money.meeting = Math.round((x.money.meeting - QUIET.engine.view(s).budget.left) * 10) / 10;
    });
    const t = E.apply(s, { type: 'advance' });
    assert.equal(t.state.phase, 'trouble');
    const cand = E.view(t.state).trouble.candidates[0];
    if (!cand) continue; // T-701（足場）：乱数の順が変わり、代役の候補が0人の年に当たるシードがある。候補のいる年を3つ見る
    const outId = t.state.trouble.singerId;
    const pos = t.state.order.indexOf(outId);
    const c = E.apply(t.state, { type: 'substitute', singerId: cand.singerId }).state;
    assert.equal(c.phase, 'cut');
    assert.equal(c.order[pos], cand.singerId, '代役は曲順の同じ位置');
    assert.ok(!c.order.includes(outId));
    const opt = E.view(c).cut.options.find((o) => o.kind === 'singer');
    if (!opt) continue;
    const ref = Dopa.money.cutOptions(c).find((o) => o.id === opt.id).ref;
    const at = c.order.indexOf(ref.from);
    const r = E.apply(c, { type: 'cut', id: opt.id }).state;
    assert.equal(r.order[at], ref.to, '替えた歌手は曲順の同じ位置');
    assert.ok(!r.order.includes(ref.from));
    assert.equal(r.order.length, c.order.length);
    assert.deepEqual(plain(r.order.slice().sort()), plain(r.cast.map((x) => x.id).sort()), '曲順と出場者がそろう');
    checked += 1;
  }
  assert.equal(checked, 3, `ケチ進行の歌手の入れ替えを ${checked} 回見た`);
});

// ---------------------------------------------------------------------------
// 乱数の順（曲順の発表に入るとき・swap・proceed・本番に入るときは引かない。perform は1つ）
// ---------------------------------------------------------------------------

test('乱数の順：曲順の発表に入るとき・swap・proceed・本番に入るときは乱数を引かない（勝手に起きるものと勢い・人気の抽選も止めたエンジンで、発表のあと本番まで state.rng が変わらない）', () => {
  const Z = engineWith((c) => {
    quiet(c);
    c.ambient.prob = 0;
  }).engine;
  for (const seed of [45, 46]) {
    let s = play(Z, Z.create({ seed }), { stop: (x) => x.done.includes('announce') && x.phase === 'year' });
    const rng = s.rng;
    const seen = { order: 0, swap: 0, show: 0 };
    s = play(Z, s, {
      stop: (x) => x.phase === 'show',
      policy: (x, acts) => (x.phase === 'order' && seen.swap === 0 ? acts[1] : acts[0]),
      onStep: (b, a, r) => {
        if (r.state.phase === 'order' && b.phase === 'year') seen.order += 1;
        if (a.type === 'swap') seen.swap += 1;
        if (r.events.some((e) => e.type === 'showStarted')) seen.show += 1;
        assert.equal(r.state.rng, rng, `${b.phase} ${a.type}`);
      },
    });
    assert.deepEqual(seen, { order: 1, swap: 1, show: 1 });
    assert.equal(s.phase, 'show');
    // perform は1つだけ引く
    const r = Z.apply(s, { type: 'perform' });
    const x = Dopa.rng.create(s.rng);
    x.next();
    assert.equal(r.state.rng, x.save());
  }
});

// ---------------------------------------------------------------------------
// C6・C7：order・show について、純粋・同じシードで同じ・actions は断られない・出せない操作は rejected
// ---------------------------------------------------------------------------

test('C6・C7：order・show で、出せる操作はどれも断られず、apply は state を書き換えず、JSON で往復でき、同じ操作なら同じ結果。view・actions は乱数を引かない', () => {
  const counts = { order: 0, show: 0 };
  for (const E of [U, QUIET.engine]) {
    for (let seed = 1; seed <= 10; seed += 1) {
      const rand = lcg(seed * 977 + 3);
      let s = E.create({ seed });
      for (let i = 0; i < 6000 && s.year === 1; i += 1) {
        const acts = E.actions(s);
        assert.ok(acts.length >= 1);
        let a = s.phase === 'year' ? acts[0] : acts[Math.floor(rand() * acts.length)];
        // 曲順の発表は入れ替えを何回か挟んでから進む
        if (s.phase === 'order' && rand() < 0.3) a = acts[0];
        const json = JSON.stringify(s);
        const r = E.apply(s, a);
        if (s.phase === 'order' || s.phase === 'show') {
          counts[s.phase] += 1;
          assert.equal(JSON.stringify(s), json, 'apply が state を書き換えた');
          const sample = acts.length > 12 ? [acts[0], acts[1], acts[acts.length - 1], acts[Math.floor(rand() * acts.length)]] : acts;
          for (const x of sample) assert.notEqual(E.apply(s, x).events[0].type, 'rejected', `${s.phase} ${JSON.stringify(x)}`);
          const back = JSON.parse(json);
          for (let k = 0; k < 3; k += 1) {
            E.view(back);
            E.actions(back);
          }
          assert.deepEqual(plain(E.apply(back, a)), plain(r), '同じ state と操作なら同じ結果（view・actions を挟んでも）');
          assert.deepEqual(JSON.parse(JSON.stringify(r.state)), plain(r.state));
          assert.equal(JSON.stringify(E.view(s)), JSON.stringify(E.view(JSON.parse(json))));
          assert.equal(JSON.stringify(s), json, 'view・actions が state を書き換えた');
        }
        assert.notEqual(r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
        s = r.state;
      }
      assert.equal(s.year, 2, `seed ${seed}：1年を終えられた`);
    }
  }
  assert.ok(counts.order > 20 && counts.show > 100, JSON.stringify(counts));
  // 同じシードと同じ操作の並びなら、同じ state と同じイベント（1年を2回）
  for (const seed of [5, 6]) {
    const once = () => {
      const evs = [];
      const end = play(U, U.create({ seed }), { onStep: (b, a, r) => evs.push(r.events) });
      return plain({ end, evs });
    };
    assert.deepEqual(once(), once());
  }
});

test('C7：order・show で出せない操作は rejected（例外を投げない）', () => {
  const order = toPhase('order', 47);
  const show = toPhase('show', 47);
  let done = show;
  while (done.show.index < done.show.total) done = U.apply(done, { type: 'perform' }).state;
  const cases = [
    [order, [{ type: 'perform' }, { type: 'advance' }, { type: 'swap', a: 0 }, { type: 'swap', a: '0', b: '1' }, { type: 'nextYear' }, { type: 'swapTeam', a: order.order[0], b: order.order[1] }]],
    [show, [{ type: 'proceed' }, { type: 'advance' }, { type: 'swap', a: 0, b: 1 }, { type: 'nextYear' }]],
    [done, [{ type: 'perform' }, { type: 'advance' }, { type: 'nextYear' }]],
  ];
  for (const [s, bads] of cases) {
    for (const bad of bads) {
      let r;
      assert.doesNotThrow(() => {
        r = U.apply(s, bad);
      });
      assert.equal(r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(bad)}`);
      assert.equal(r.state, s);
    }
  }
  // perform は show でないときは断られる
  assert.equal(U.apply(order, { type: 'perform' }).events[0].type, 'rejected');
});

// ===========================================================================
// T-117：視聴率の式の変更（D-024 世代の取りこぼし・D-026 年ごとに強さの変わる他局。企画書4節、docs/api.md 9.5節の「視聴率の式の変更」）。
// 期待する決まりは docs/backlog.md の T-117 の完了条件 1〜6・10 から写す。数値は config の仮の値なので、決まり（向き・何で決まるか）を見る
// ===========================================================================

const GENS = config.generations.length;

// 出来を「普通」に決め、勝手に起きるものを止めたエンジン。shortfall の strength・floor だけを替えられる
function normalEngine(strength, floor) {
  return engineWith((c) => {
    quiet(c);
    for (const g of c.grades) g.prob = g.key === 'normal' ? 1 : 0;
    noRules(c); // T-721：イベント枠の効き目のほか、企画の決まりは止める
    noAir(c); // T-722：空気の上乗せ（係数の外）と裏番組も止める
    if (strength !== undefined) c.show.shortfall.strength = strength;
    if (floor !== undefined) c.show.shortfall.floor = floor;
  });
}

// 全世代に届く組み方の山の真ん中の並び（12組なら、どの世代にも2人ずつ真ん中が来る。端の世代は隣の山の分が少ないので先に置く）
const SPREAD = [0, 6, 1, 5, 2, 4, 3, 0, 6, 1, 5, 2];
// 届く世代の山（真ん中 center、それ以外は少しだけ）
const hill = (center) => Array.from({ length: GENS }, (_, g) => (g === center ? 1 : Math.abs(g - center) === 1 ? 0.5 : 0.03));

// 本番に出る歌手の reach を、i 番目の歌手に reachOf(i) を入れて書き換える
const withReach = (s, reachOf) =>
  patched(s, (x) => {
    x.order.forEach((id, i) => {
      x.singers.find((y) => y.id === id).reach = reachOf(i);
    });
  });

// ---------------------------------------------------------------------------
// 世代の取りこぼし（完了条件1〜3）
// ---------------------------------------------------------------------------

test('取りこぼし (a)：同じ顔ぶれ（人数・人気が同じ）で出来を同じにすると、2つ以上の世代に届かない組み方のほうが平均視聴率が低い。係数をかけなければ逆に高い組み方でも', () => {
  const E = normalEngine();
  const E0 = normalEngine(0);
  for (const seed of [41, 42, 43]) {
    const s = toPhase('show', seed);
    const n = s.order.length;
    // 全世代に届く：山の真ん中を 10代〜70代にばらす（端の世代にも2人ずつ）
    const spread = withReach(s, (i) => hill(SPREAD[i % SPREAD.length]));
    // 若い3世代（10代〜30代）に届かない：みな 40代〜70代（見ている人の多い世代）にだけ強く届く
    const narrow = withReach(s, () => [0.03, 0.03, 0.03, 1, 1, 1, 1]);
    const cover = Dopa.show.coverage(narrow);
    assert.ok([0, 1, 2].every((g) => cover[g] < config.show.shortfall.need), '10代〜30代に届いていない');
    assert.equal(Dopa.show.shortfallFactor(spread), 1, '全世代に届けば係数は 1');
    assert.ok(Dopa.show.shortfallFactor(narrow) < 1);
    const a = runShow(E.engine, spread).ended.avgRating;
    const b = runShow(E.engine, narrow).ended.avgRating;
    assert.ok(b < a, `seed ${seed}：取りこぼしのある組み方 ${b} < 全世代に届く組み方 ${a}`);
    // 係数をかけない（strength 0）と、見ている人の多い世代に寄せたほうが高い。差は係数から出ている
    const a0 = runShow(E0.engine, spread).ended.avgRating;
    const b0 = runShow(E0.engine, narrow).ended.avgRating;
    assert.ok(b0 > a0, `seed ${seed}：係数なしなら ${b0} > ${a0}`);
    assert.equal(a, a0, '全世代に届く組み方は係数の強さで変わらない');
    assert.equal(n, narrow.order.length);
  }
});

test('取りこぼし (b)：届かない世代が1つ増えるごとに係数が下がる（下限 floor まで）。全世代に届けば 1', () => {
  const s = toPhase('show', 44);
  const full = () => Array.from({ length: GENS }, () => 1);
  for (const [strength, floor] of [[config.show.shortfall.strength, config.show.shortfall.floor], [0.1, 0]]) {
    const E = normalEngine(strength, floor);
    let prev = E.show.shortfallFactor(withReach(s, full));
    assert.equal(prev, 1);
    for (let k = 1; k <= GENS; k += 1) {
      // 10代から k 世代に、だれも届かない
      const x = withReach(s, () => full().map((v, g) => (g < k ? 0 : v)));
      const f = E.show.shortfallFactor(x);
      const want = Math.max(floor, 1 - strength * k);
      assert.ok(Math.abs(f - want) < 1e-9, `strength ${strength}：${k} 世代で ${f}（${want}）`);
      if (want > floor) assert.ok(f < prev, `${k} 世代で下がる`);
      else assert.ok(f <= prev && f === floor);
      prev = f;
    }
  }
  // 薄く届く世代は、足りない分に比例して下がる（need の半分なら、届かない世代の半分）
  const need = config.show.shortfall.need;
  const n = s.order.length;
  const half = withReach(s, () => full().map((v, g) => (g === 0 ? need / 2 / n : v)));
  const none = withReach(s, () => full().map((v, g) => (g === 0 ? 0 : v)));
  const E = normalEngine(0.1, 0);
  assert.ok(Math.abs(1 - E.show.shortfallFactor(half) - (1 - E.show.shortfallFactor(none)) / 2) < 1e-9);
});

test('取りこぼし (c)：strength を 0 にすると係数は 1（T-112 の式のまま）。係数は自局の数字だけに掛かり、世代ごとの数字・他局・出来の抽選は変わらない', () => {
  const E0 = normalEngine(0);
  const E = normalEngine(0.2, 0.5);
  const s = withReach(toPhase('show', 45), (i) => hill(3 + (i % 4)));
  assert.equal(E0.show.shortfallFactor(s), 1);
  const f = E.show.shortfallFactor(s);
  assert.ok(f < 1 && f > 0.5, `係数 ${f}`);
  const x0 = runShow(E0.engine, s);
  const x = runShow(E.engine, s);
  // 世代ごとの数字（genTotals）と他局と出来は同じ。乱数の進み方も同じ
  assert.deepEqual(plain(x.state.show.genTotals), plain(x0.state.show.genTotals));
  assert.deepEqual(plain(x.ended.rivalAvg), plain(x0.ended.rivalAvg));
  assert.deepEqual(plain(x.performed.map((e) => e.grade)), plain(x0.performed.map((e) => e.grade)));
  assert.equal(x.state.rng, x0.state.rng);
  // 自局の数字は、どの点でも（係数なしの数字 × 係数）を clamp に収めたもの（0.1 の丸めの分だけずれてよい）
  const [lo, hi] = config.show.clamp;
  x.performed.forEach((e, i) => {
    e.curve.forEach((p, k) => {
      const base = x0.performed[i].curve[k];
      assert.equal(p.minute, base.minute);
      for (const r of RIVAL_KEYS) assert.equal(p[r], base[r]);
      const want = Math.min(hi, Math.max(lo, base.us * f));
      assert.ok(Math.abs(p.us - want) <= 0.051 * f + 0.051, `${p.minute}：${p.us} と ${want}`);
    });
  });
  // strength 0 では、自局の数字は世代ごとの数字を重みで足したもの（T-112 の式）：点の合計が genTotals の重みつきの合計と合う
  const w = config.show.generationWeights;
  const sumUs = x0.state.show.curve.reduce((a, p) => a + p.us, 0);
  const sumGen = Object.keys(w).reduce((a, g) => a + w[g] * x0.state.show.genTotals[g], 0);
  assert.ok(Math.abs(sumUs - sumGen) <= 0.051 * x0.state.show.curve.length, `${sumUs} と ${sumGen}`);
  // 係数をかけたほうは、その合計の係数倍
  const sumUsF = x.state.show.curve.reduce((a, p) => a + p.us, 0);
  assert.ok(Math.abs(sumUsF - sumGen * f) <= 0.051 * x.state.show.curve.length, `${sumUsF} と ${sumGen * f}`);
});

test('取りこぼし (d)：降板した歌手は数えず、代役は数える（トラブルで枠を詰める・代役を立てると、届き方がその歌手の reach の分だけ動く）', () => {
  let seen = 0;
  for (let seed = 1; seed <= 60 && seen < 3; seed += 1) {
    let s = U.create({ seed });
    for (let i = 0; i < 5000 && s.phase !== 'trouble' && s.phase !== 'show'; i += 1) s = U.apply(s, U.actions(s)[0]).state;
    if (s.phase !== 'trouble') continue;
    seen += 1;
    const out = s.singers.find((x) => x.id === s.trouble.singerId);
    const before = Dopa.show.coverage(s);
    const ids = (st) => (Array.isArray(st.order) && st.order.length ? st.order : st.cast.map((c) => c.id));
    assert.ok(ids(s).includes(out.id), '降板する歌手はまだ出場者');
    // 枠を詰める：その歌手の分だけ減る
    const shrunk = U.apply(s, { type: 'shrink' }).state;
    assert.ok(!ids(shrunk).includes(out.id));
    const afterShrink = Dopa.show.coverage(shrunk);
    afterShrink.forEach((v, g) => assert.ok(Math.abs(v - (before[g] - out.reach[g])) < 1e-9, `seed ${seed} 詰める ${g}`));
    // 代役：降板した歌手の分が減り、代役の分が増える
    const sub = U.actions(s).find((a) => a.type === 'substitute');
    if (sub) {
      const subbed = U.apply(s, sub).state;
      const inn = subbed.singers.find((x) => x.id === sub.singerId);
      assert.ok(ids(subbed).includes(inn.id) && !ids(subbed).includes(out.id));
      const afterSub = Dopa.show.coverage(subbed);
      afterSub.forEach((v, g) => assert.ok(Math.abs(v - (before[g] - out.reach[g] + inn.reach[g])) < 1e-9, `seed ${seed} 代役 ${g}`));
    }
  }
  assert.ok(seen >= 1, 'トラブルの場面が見つからない');
  // 本番の係数は、本番に出る曲順の歌手から決まる（曲順から外した歌手は数えない）
  const s = toPhase('show', 46);
  const gone = s.order[0];
  const less = patched(s, (x) => {
    x.order = x.order.slice(1);
    x.cast = x.cast.filter((c) => c.id !== gone);
  });
  const r = s.singers.find((x) => x.id === gone).reach;
  Dopa.show.coverage(less).forEach((v, g) => assert.ok(Math.abs(v - (Dopa.show.coverage(s)[g] - r[g])) < 1e-9));
});

// ---------------------------------------------------------------------------
// 年ごとに強さの変わる他局（完了条件4〜6）
// ---------------------------------------------------------------------------

// AI で進め、年ごとの他局の数字（curve の r1〜r3 と showEnded.rivalAvg）を集める
function rivalsByYear(seed, policy, maxYear) {
  const out = {};
  let s = U.create({ seed });
  for (let i = 0; i < 40000 && s.phase !== 'ending' && !(s.phase === 'result' && s.year >= maxYear); i += 1) {
    const year = s.year;
    const r = U.apply(s, Dopa.sim.decide(s, policy));
    for (const e of r.events) {
      if (e.type === 'performed') (out[year] = out[year] || { curve: [], avg: null }).curve.push(...plain(e.curve).map((p) => [p.minute, p.r1, p.r2, p.r3]));
      if (e.type === 'showEnded') out[year].avg = plain(e.rivalAvg);
    }
    s = r.state;
  }
  return out;
}

test('他局 (a)：同じシードなら、違う操作の並び（balanced と popular）でも、同じ年の他局の数字（curve の r1〜r3・rivalAvg）が同じ', () => {
  for (const seed of [3, 7]) {
    const a = rivalsByYear(seed, 'balanced', 2);
    const b = rivalsByYear(seed, 'popular', 2);
    const years = Object.keys(a).filter((y) => b[y]);
    assert.ok(years.length >= 1);
    for (const y of years) {
      assert.deepEqual(a[y].curve, b[y].curve, `seed ${seed} の ${y} 年目`);
      assert.deepEqual(a[y].avg, b[y].avg);
    }
  }
});

// 本番の直前の state の年だけを替えて本番を通し、他局トップの平均を返す（他局の数字はシードと年だけで決まるので、ほかは同じでよい）
function rivalTopAt(s, year, E = QUIET.engine) {
  const ended = runShow(E, patched(s, (x) => (x.year = year))).ended;
  return Math.max(...RIVAL_KEYS.map((k) => ended.rivalAvg[k]));
}

test('他局 (b)(c)：同じシードの中で年によって他局トップの平均が違い（20年で違う値が複数）、違うシードでは違う並びになる', () => {
  const s = toPhase('show', 47);
  const tops = [];
  for (let y = 1; y <= 20; y += 1) tops.push(rivalTopAt(s, y));
  assert.ok(new Set(tops).size >= 3, `20年の他局トップの平均 ${tops}`);
  // 年の強さは Dopa.show.rivalYear(シード, 年)。本番の他局の数字は、その強さを足した config の数字
  const strength = Dopa.show.rivalYear(s.seed, 5);
  const one = runShow(QUIET.engine, patched(s, (x) => (x.year = 5)));
  for (const e of one.performed) for (const p of e.curve) assert.deepEqual({ r1: p.r1, r2: p.r2, r3: p.r3 }, plain(Dopa.show.rivalAt(p.minute, strength)));
  // 違うシードでは、年ごとの強さの並びが違う
  const seq = (seed) => JSON.stringify(Array.from({ length: 20 }, (_, i) => Dopa.show.rivalYear(seed, i + 1)));
  const seqs = [1, 2, 3, 4, 5, 47].map(seq);
  assert.equal(new Set(seqs).size, seqs.length, 'シードごとに違う並び');
  // 違うシードの同じ顔ぶれ・同じ年の本番でも、他局の数字が違う（シードだけを替える）
  const other = patched(s, (x) => (x.seed = x.seed + 1));
  const tops2 = [];
  for (let y = 1; y <= 20; y += 1) tops2.push(rivalTopAt(other, y));
  assert.notDeepEqual(tops2, tops);
});

test('他局 (d)：同じシード・同じ年なら何度でも同じ。state を JSON で往復しても同じ。本筋の乱数（state.rng）を替えても、出場者・曲順を替えても他局の数字は変わらない', () => {
  const s = toPhase('show', 48);
  const a = runShow(QUIET.engine, s);
  const b = runShow(QUIET.engine, s);
  const c = runShow(QUIET.engine, JSON.parse(JSON.stringify(s)));
  const rivals = (x) => x.performed.flatMap((e) => e.curve.map((p) => [p.minute, p.r1, p.r2, p.r3]));
  assert.deepEqual(rivals(b), rivals(a));
  assert.deepEqual(rivals(c), rivals(a));
  assert.deepEqual(plain(c.ended.rivalAvg), plain(a.ended.rivalAvg));
  assert.deepEqual(Dopa.show.rivalYear(s.seed, s.year), Dopa.show.rivalYear(s.seed, s.year));
  // 乱数の状態・曲順・出場者の reach を替えても、他局の数字は同じ（自局は変わってよい）
  const other = patched(s, (x) => {
    x.rng = (x.rng + 12345) >>> 0;
    x.order.reverse();
    for (const y of x.singers) y.reach = y.reach.map((v) => 1 - v);
  });
  const d = runShow(QUIET.engine, other);
  assert.deepEqual(rivals(d), rivals(a));
  // 他局の数字を作っても、本筋の乱数は出来の1回ぶんしか進まない
  const r = QUIET.engine.apply(s, { type: 'perform' });
  const rng = Dopa.rng.create(s.rng);
  rng.next();
  assert.equal(r.state.rng, rng.save());
});

test('他局 (e)：rivalAt は、年の強さを渡せば時刻だけで決まる（config の数字 ＋ その局の強さ。0 を下回らない）。強さを省くと config の数字のまま。年の強さは config の lift ＋ levels の shift', () => {
  const st = Dopa.show.rivalYear(9, 3);
  assert.deepEqual(Object.keys(st), RIVAL_KEYS);
  const shifts = config.show.rivalYear.levels.map((l) => Math.round((config.show.rivalYear.lift + l.shift) * 10) / 10);
  for (const k of RIVAL_KEYS) assert.ok(shifts.includes(st[k]), `${k} の強さ ${st[k]} が lift ＋ shift のどれか`);
  const start = config.show.start;
  for (let m = start; m < config.show.end; m += 7) {
    const base = plain(Dopa.show.rivalAt(m));
    const withSt = plain(Dopa.show.rivalAt(m, st));
    for (const k of RIVAL_KEYS) assert.ok(Math.abs(withSt[k] - Math.max(0, base[k] + st[k])) <= 0.051, `${m} ${k}`);
    assert.deepEqual(plain(Dopa.show.rivalAt(m, st)), withSt, '同じ時刻・同じ強さなら同じ');
    assert.deepEqual(plain(Dopa.show.rivalAt(m, { r1: 0, r2: 0, r3: 0 })), base);
  }
  // 0 を下回らない
  assert.deepEqual(plain(Dopa.show.rivalAt(start, { r1: -100, r2: -100, r3: -100 })), { r1: 0, r2: 0, r3: 0 });
  // 20年 × 多くのシードで、どの局にも強い年・弱い年が出る（どの局が強いかも年で変わる）
  const seenLevels = Object.fromEntries(RIVAL_KEYS.map((k) => [k, new Set()]));
  for (let seed = 1; seed <= 10; seed += 1) for (let y = 1; y <= 20; y += 1) {
    const x = Dopa.show.rivalYear(seed, y);
    for (const k of RIVAL_KEYS) seenLevels[k].add(x[k]);
  }
  for (const k of RIVAL_KEYS) assert.equal(seenLevels[k].size, shifts.length, k);
});

test('stats の参考：他局トップの平均の年ごとのばらつき（rivalTopMean・rivalTopSd・rivalTopMin・rivalTopMax）', () => {
  const y = (year, rivalTop) => ({ year, dropout: false, decidedAtLast: false, avgRating: 30, target: 30, met: true, rivalTop, rivalDiff: 30 - rivalTop, rank: 'B', seconds: 100,
    cut: false, cutCount: 0, borrowed: false, budgetTotal: 10, leftAtStage: 0, leftAtEnd: 0, offers: 10, declines: 0, boom: false, scandal: false, guestOffered: false, guestInvited: false, heavyTroubles: 0 });
  const rows = [
    { seed: 1, mode: 'normal', policy: 'balanced', years: 2, ended: 'fired', yearRows: [y(1, 20), y(2, 24)] },
    { seed: 2, mode: 'normal', policy: 'balanced', years: 2, ended: 'fired', yearRows: [y(1, 28), y(2, 24)] },
  ];
  const s = Dopa.sim.stats(rows);
  assert.equal(s.rivalTopMean, 24);
  assert.ok(Math.abs(s.rivalTopSd - Math.sqrt(8)) < 1e-9);
  assert.equal(s.rivalTopMin, 20);
  assert.equal(s.rivalTopMax, 28);
  // 毎年同じなら 0
  const flat = Dopa.sim.stats([{ seed: 1, mode: 'normal', policy: 'balanced', years: 2, ended: 'fired', yearRows: [y(1, 22), y(2, 22)] }]);
  assert.equal(flat.rivalTopSd, 0);
});
