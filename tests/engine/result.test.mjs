// 結果・評価・続投・終わり・最高記録のテスト（T-109。企画書6節「プロデューサーの評価と終わり方」、D-008・D-010・D-016・D-019、
// docs/api.md 4節〜8節の result・ending・yearJudged・yearStarted・gameOver・finished・toBest・mergeBest）。
// 期待する決まり（操作・イベントの並びと中身・view の項目、目標に届かなければ C 以下、2年続けて下回ると更迭）は企画書と docs/api.md から写す。
// 境目・目標の上がり方・勇退の年数は config の仮の値なので、config から読んで式の形を確かめる。
// 本番を終えた state（JSON の素の値）の目標・得点・記録を書き換えて、分かれ目を1つずつ確かめる。
// 共通の完了条件 C6（純粋）・C7（actions は断られない）も、phase result・ending についてここで見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const S = Dopa.save;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10) / 10;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;

const RANKS = ['S', 'A', 'B', 'C', 'D']; // docs/api.md 3節「最終評価」
const VERDICTS = ['continue', 'warned', 'fired']; // docs/api.md 3節「続投の判定」
const P = config.producer;

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}

// 勝手に起きるもの（軽いトラブル）を止める（確率0なので乱数も引かない）
function quiet(c) {
  c.trouble.light.prob = 0;
}
const QUIET = engineWith(quiet);

// actions の先頭（policy があればそれ）で、stop が true になるか年が変わるまで進める
function play(E, state, { stop, policy, steps = 6000 } = {}) {
  let s = state;
  const year = s.year;
  for (let i = 0; i < steps && s.year === year; i += 1) {
    if (stop && stop(s)) return s;
    const acts = E.actions(s);
    if (!acts.length) return s;
    const r = E.apply(s, policy ? policy(s, acts) : acts[0]);
    assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(r.events[0])}`);
    s = r.state;
  }
  return s;
}

const showDone = (s) => s.phase === 'show' && s.show && s.show.index >= s.show.total;

// 本番を全員歌い終えたところ（show の proceed の直前）まで進める
function toShowDone(E, s) {
  const x = play(E, s, { stop: showDone });
  assert.ok(showDone(x), `phase ${x.phase}`);
  return x;
}

// state の一部を書き換えた複製
function patched(s, fn) {
  const x = plain(s);
  fn(x);
  return x;
}

function proceedShow(E, s) {
  const r = E.apply(s, { type: 'proceed' });
  assert.notEqual(r.events[0].type, 'rejected', JSON.stringify(r.events[0]));
  return r;
}

// 目標を書き換えて本番を閉じる（miss なら目標を 99%、hit なら 0%）
function judgeWith(E, s, hit) {
  return proceedShow(E, patched(s, (x) => (x.target = hit ? 0 : 99)));
}

// 1年目の本番のあと（QUIET。シードごとに作り置き）
const DONE = {};
function done1(seed) {
  if (!DONE[seed]) DONE[seed] = toShowDone(QUIET.engine, QUIET.engine.create({ seed }));
  return DONE[seed];
}

// ---------------------------------------------------------------------------
// 完了条件1：show の proceed で yearJudged と result
// ---------------------------------------------------------------------------

test('show の proceed：eventClosed（next result）→ fed → yearJudged。yearJudged の中身は docs/api.md 6節のとおりで、乱数を引かない', () => {
  for (const seed of [1, 2, 3]) {
    const s = toShowDone(U, U.create({ seed }));
    const ended = s.show.ended;
    const r = proceedShow(U, s);
    assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed', 'yearJudged']);
    assert.equal(r.events[0].next, 'result');
    assert.equal(r.state.phase, 'result');
    assert.equal(r.state.rng, s.rng, '結果の判定は乱数を引かない');
    const e = r.events[2];
    assert.deepEqual(Object.keys(e), ['type', 'avgRating', 'target', 'met', 'rivalTop', 'rivalDiff', 'rank', 'verdict', 'canRetire']);
    assert.equal(e.avgRating, ended.avgRating);
    assert.equal(e.target, s.target);
    assert.equal(e.met, ended.avgRating >= s.target);
    const top = Math.max(...Object.values(ended.rivalAvg));
    assert.equal(e.rivalTop, top);
    assert.equal(e.rivalDiff, r1(ended.avgRating - top));
    assert.ok(RANKS.includes(e.rank));
    assert.ok(VERDICTS.includes(e.verdict));
    assert.equal(e.verdict, e.met ? 'continue' : 'warned', '1年目は更迭にならない');
    assert.equal(e.canRetire, false, '1年目は勇退を選べない');
    assert.equal(r.state.missStreak, e.met ? 0 : 1);
  }
});

test('view.result：docs/api.md 7節の項目。目標・他局・評価・組の勝ち負け・続投・本番の効き目', () => {
  const s = toShowDone(U, U.create({ seed: 4 }));
  const r = proceedShow(U, s);
  const v = U.view(r.state);
  assert.equal(v.phase, 'result');
  assert.equal(v.ending, null);
  assert.equal(v.next, null);
  const x = v.result;
  assert.deepEqual(Object.keys(x), ['avgRating', 'target', 'met', 'rivals', 'rivalTop', 'rivalDiff', 'rank', 'winner', 'winnerLabel', 'scores',
    'decidedAtLast', 'verdict', 'verdictLabel', 'verdictNote', 'missStreak', 'canRetire', 'nextTarget', 'tickets', 'extras', 'extraItems']); // tickets は T-806。 T-802b：お金・ケチ進行・ラストステージ・スポンサーの項目をなくした
  const e = r.events[2];
  for (const k of ['avgRating', 'target', 'met', 'rivalTop', 'rivalDiff', 'rank', 'verdict', 'canRetire']) assert.equal(x[k], e[k], k);
  assert.deepEqual(plain(x.rivals), config.show.rivals.map((rv) => ({ key: rv.key, name: rv.name, avg: s.show.ended.rivalAvg[rv.key] })));
  assert.equal(x.winner, s.show.ended.winner);
  assert.equal(x.winnerLabel, config.feedTexts.winners[x.winner]);
  assert.deepEqual(plain(x.scores), plain(s.show.scores));
  assert.equal(x.decidedAtLast, s.show.ended.decidedAtLast);
  assert.equal(x.verdictLabel, config.verdicts.find((d) => d.key === x.verdict).label);
  assert.equal(x.verdictNote, config.verdictNotes[x.verdict] || null);
  assert.equal(x.missStreak, v.missStreak);
  // view は乱数を引かず、state を変えない
  const json = JSON.stringify(r.state);
  for (let i = 0; i < 3; i += 1) assert.deepEqual(plain(U.view(r.state).result), plain(x));
  assert.equal(JSON.stringify(r.state), json);
});

test('最終評価：他局トップとの差で S〜D（境目は config.producer.rankBorders）。目標に届かなければ C 以下（D-010）', () => {
  const R = Dopa.result;
  const b = P.rankBorders;
  // 届いた年は差だけで決まる
  assert.equal(R.rankOf(b.S, true), 'S');
  assert.equal(R.rankOf(r1(b.S - 0.1), true), 'A');
  assert.equal(R.rankOf(b.A, true), 'A');
  assert.equal(R.rankOf(b.B, true), 'B');
  assert.equal(R.rankOf(r1(b.B - 0.1), true), 'C');
  assert.equal(R.rankOf(b.C, true), 'C');
  assert.equal(R.rankOf(r1(b.C - 0.1), true), 'D');
  assert.equal(R.rankOf(-50, true), 'D');
  // 届かなければ、他局に大差をつけても C まで（D はそのまま D）
  for (const diff of [99, b.S, b.A, b.B, b.C]) assert.equal(R.rankOf(diff, false), 'C', `${diff}`);
  assert.equal(R.rankOf(r1(b.C - 0.1), false), 'D');
  // 境目は上ほど大きい
  assert.ok(b.S > b.A && b.A > b.B && b.B > b.C);
  assert.equal(P.missRankCap, 'C');
});

test('目標に届かない年の最終評価は C 以下：本番の state の目標だけを上げて閉じると、他局に大差でも C、差が小さければ D', () => {
  for (const seed of [5, 6, 7]) {
    const s = done1(seed);
    const hit = judgeWith(QUIET.engine, s, true).events[2];
    const miss = judgeWith(QUIET.engine, s, false).events[2];
    assert.equal(hit.met, true);
    assert.equal(miss.met, false);
    assert.equal(hit.rivalDiff, miss.rivalDiff, '差は同じ');
    assert.ok(['C', 'D'].includes(miss.rank), miss.rank);
    if (RANKS.indexOf(hit.rank) <= RANKS.indexOf('C')) assert.equal(miss.rank, 'C');
    else assert.equal(miss.rank, 'D');
    // 他局トップとの差を大きくしても（自局の平均を書き換える）、届かなければ C
    const big = proceedShow(QUIET.engine, patched(s, (x) => {
      x.target = 99;
      x.show.ended.avgRating = 60;
    })).events[2];
    assert.equal(big.rank, 'C');
    assert.ok(big.rivalDiff >= P.rankBorders.S);
  }
});

test('何年も（多数のシード）：目標に届かない年の最終評価はいつも C か D、届いた年は境目どおり', () => {
  let misses = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = QUIET.engine.create({ seed });
    for (let y = 0; y < 12; y += 1) {
      s = toShowDone(QUIET.engine, s);
      const r = proceedShow(QUIET.engine, s);
      const e = r.events[2];
      if (!e.met) {
        misses += 1;
        assert.ok(['C', 'D'].includes(e.rank), `seed ${seed} 年 ${s.year} ${e.rank}`);
      }
      assert.equal(e.rank, Dopa.result.rankOf(e.rivalDiff, e.met));
      const acts = QUIET.engine.actions(r.state);
      if (acts[0].type !== 'nextYear') break;
      s = QUIET.engine.apply(r.state, { type: 'nextYear' }).state;
    }
  }
  assert.ok(misses > 0);
});

// ---------------------------------------------------------------------------
// 続投・更迭（企画書6節：目標を2年続けて下回ると更迭）
// ---------------------------------------------------------------------------

test('続投の判定：1年だけ下回ると warned（続き。nextYear だけ）、2年続けて下回ると fired（toEnding だけ）。届けば missStreak は0に戻る', () => {
  const E = QUIET.engine;
  const s1 = done1(8);
  // 1年目：下回る → warned、missStreak 1、続き
  const miss1 = judgeWith(E, s1, false);
  assert.equal(miss1.events[2].verdict, 'warned');
  assert.equal(miss1.state.missStreak, 1);
  assert.equal(U.view(miss1.state).missStreak, 1);
  assert.equal(E.view(miss1.state).result.verdictNote, config.verdictNotes.warned);
  assert.deepEqual(plain(E.actions(miss1.state)), [{ type: 'nextYear' }]);
  const y2 = E.apply(miss1.state, { type: 'nextYear' }).state;
  assert.equal(y2.year, 2);
  assert.equal(y2.missStreak, 1, '年をまたいで残る');
  const s2 = toShowDone(E, y2);
  // 2年目も下回る → fired、missStreak 2、toEnding だけ
  const miss2 = judgeWith(E, s2, false);
  assert.equal(miss2.events[2].verdict, 'fired');
  assert.equal(miss2.state.missStreak, P.missLimit);
  assert.deepEqual(plain(E.actions(miss2.state)), [{ type: 'toEnding' }]);
  assert.equal(E.apply(miss2.state, { type: 'nextYear' }).events[0].type, 'rejected');
  assert.equal(E.view(miss2.state).result.verdictLabel, '更迭');
  // 2年目に届く → continue、missStreak 0
  const hit2 = judgeWith(E, s2, true);
  assert.equal(hit2.events[2].verdict, 'continue');
  assert.equal(hit2.state.missStreak, 0);
  assert.deepEqual(plain(E.actions(hit2.state)), [{ type: 'nextYear' }]);
  // 届いたあとにまた下回っても warned（続けて下回った年数は1から数え直す）
  const y3 = toShowDone(E, E.apply(hit2.state, { type: 'nextYear' }).state);
  const miss3 = judgeWith(E, y3, false);
  assert.equal(miss3.events[2].verdict, 'warned');
  assert.equal(miss3.state.missStreak, 1);
});

test('更迭の終わり：toEnding → gameOver（fired、在任年数、最高視聴率）→ ending の view。finish → finished、そのあと actions は空', () => {
  const E = QUIET.engine;
  const y1 = judgeWith(E, done1(9), false).state;
  const y2done = toShowDone(E, E.apply(y1, { type: 'nextYear' }).state);
  const fired = judgeWith(E, y2done, false).state;
  const best = Math.max(...fired.history.map((h) => h.avgRating));
  const r = E.apply(fired, { type: 'toEnding' });
  assert.deepEqual(plain(r.events), [{ type: 'gameOver', reason: 'fired', years: 2, bestRating: best }]);
  assert.equal(r.state.phase, 'ending');
  assert.equal(r.state.rng, fired.rng, '乱数を引かない');
  const v = E.view(r.state);
  assert.equal(v.result, null);
  assert.equal(v.next, null);
  assert.deepEqual(Object.keys(v.ending), ['reason', 'reasonLabel', 'years', 'bestRating', 'rivalWins', 'legendCount', 'teamRecord']);
  assert.equal(v.ending.reason, 'fired');
  assert.equal(v.ending.reasonLabel, '更迭');
  assert.equal(v.ending.years, 2);
  assert.equal(v.ending.bestRating, best);
  assert.deepEqual(plain(E.actions(r.state)), [{ type: 'finish' }]);
  const f = E.apply(r.state, { type: 'finish' });
  assert.deepEqual(plain(f.events), [{ type: 'finished' }]);
  assert.deepEqual(plain(E.actions(f.state)), []);
  for (const bad of [{ type: 'finish' }, { type: 'nextYear' }, { type: 'retire' }, { type: 'toEnding' }, { type: 'advance' }]) {
    const x = E.apply(f.state, bad);
    assert.equal(x.events[0].type, 'rejected', JSON.stringify(bad));
    assert.equal(x.state, f.state);
  }
  // 結果カードは finish のあとも同じ
  assert.deepEqual(plain(E.view(f.state).ending), plain(v.ending));
});

// ---------------------------------------------------------------------------
// 勇退（D-008・D-016・D-042。T-151 から：在任 retireMinYears（4）年以上で、その年に目標に届いた年。在任中の最高でなくてよい。
// 条件は config.producer の retireMinYears・retireNeedsBest・retireNeedsMet。docs/api.md 5節「勇退の条件」）
// ---------------------------------------------------------------------------

// D-042 で書き換えた（T-151）。前の期待（T-109）：在任 retireMinYears（5）年以上で在任中の最高視聴率の年だけ選べ、
// 目標に届かなかった年（warned）でも最高視聴率の年なら選べた → 新しい期待（D-042）：在任4年以上で目標に届いた年だけ選べる。
// 最高でなくても選べる。届かなかった年（warned）は選べない
const h = (year, avgRating) => ({ year, avgRating, target: 30, met: true, rivalDiff: 10, rank: 'C', winner: 'shu', legends: 0, theme: null });
const before = (n, v) => Array.from({ length: n }, (_, i) => h(i + 1, v));
// 1年目の本番のあと（シード10）の年・記録・続けて下回った年数を書き換えて、目標に届く（hit）か届かないかで閉じる
function retireAt(E, year, history, hit, missStreak = 0) {
  return judgeWith(E, patched(done1(10), (x) => {
    x.year = year;
    x.history = history;
    x.missStreak = missStreak;
  }), hit);
}

test('勇退の条件の値は D-042（企画書6節「在任4年以上で、その年に目標に届いていれば勇退を選べる（在任中の最高視聴率でなくてよい）」）', () => {
  assert.equal(P.retireMinYears, 4);
  assert.equal(P.retireNeedsBest, false);
  assert.equal(P.retireNeedsMet, true);
});

test('勇退（D-042）：在任3年で届いた年は選べない。4年目で届いた年は選べる（nextYear の次）。4年以上でも届かなかった年（warned）・更迭の年は選べない', () => {
  const E = QUIET.engine;
  const avg = done1(10).show.ended.avgRating;
  const Y = P.retireMinYears;
  // 在任3年（retireMinYears − 1）で届いた年は出ない
  const short = retireAt(E, Y - 1, before(Y - 2, avg - 1), true);
  assert.equal(short.events[2].met, true);
  assert.equal(short.events[2].canRetire, false);
  assert.deepEqual(plain(E.actions(short.state)), [{ type: 'nextYear' }]);
  // 4年目で届いた年は出る
  const ok = retireAt(E, Y, before(Y - 1, avg - 1), true);
  assert.equal(ok.events[2].met, true);
  assert.equal(ok.events[2].verdict, 'continue');
  assert.equal(ok.events[2].canRetire, true);
  assert.equal(E.view(ok.state).result.canRetire, true);
  assert.deepEqual(plain(E.actions(ok.state)), [{ type: 'nextYear' }, { type: 'retire' }]);
  // 企画書6節の数（D-042）のとおり：在任3年は出ず、4年は出る
  assert.equal(retireAt(E, 3, before(2, avg - 1), true).events[2].canRetire, false, '在任3年');
  assert.equal(retireAt(E, 4, before(3, avg - 1), true).events[2].canRetire, true, '在任4年');
  // 長く続けた年（4年より後）で届いた年も出る
  assert.equal(retireAt(E, Y + 5, before(Y + 4, avg - 1), true).events[2].canRetire, true);
  // 4年以上でも届かなかった年（warned）は出ない（在任中の最高でも）
  for (const year of [Y, Y + 3]) {
    const warned = retireAt(E, year, before(year - 1, avg - 1), false);
    assert.equal(warned.events[2].verdict, 'warned');
    assert.equal(warned.events[2].canRetire, false, `${year}年目`);
    assert.deepEqual(plain(E.actions(warned.state)), [{ type: 'nextYear' }]);
    assert.equal(E.apply(warned.state, { type: 'retire' }).events[0].type, 'rejected');
  }
  // 更迭の年は出ない
  const firedYear = retireAt(E, Y, before(Y - 1, avg - 1), false, 1);
  assert.equal(firedYear.events[2].verdict, 'fired');
  assert.equal(firedYear.events[2].canRetire, false);
  assert.deepEqual(plain(E.actions(firedYear.state)), [{ type: 'toEnding' }]);
  // 出ていない年の retire は断られる
  assert.equal(E.apply(short.state, { type: 'retire' }).events[0].type, 'rejected');
  // retire → gameOver（retired）→ ending（流れは T-109 のまま）
  const r = E.apply(ok.state, { type: 'retire' });
  assert.deepEqual(plain(r.events), [{ type: 'gameOver', reason: 'retired', years: Y, bestRating: avg }]);
  assert.equal(r.state.phase, 'ending');
  assert.equal(E.view(r.state).ending.reason, 'retired');
  assert.equal(E.view(r.state).ending.reasonLabel, '勇退');
  assert.equal(E.view(r.state).ending.years, Y);
});

test('勇退（D-042）：在任中の最高でなくても、4年以上で届いていれば選べる（前の年までの最高より低い年も、同じ年も）', () => {
  const E = QUIET.engine;
  const avg = done1(10).show.ended.avgRating;
  const Y = P.retireMinYears;
  for (const year of [Y, Y + 3]) {
    // 前の年のほうがずっと高い（最高視聴率の年ではない）
    const notBest = retireAt(E, year, before(year - 1, avg + 5), true);
    assert.equal(notBest.events[2].met, true);
    assert.equal(notBest.events[2].canRetire, true, `${year}年目`);
    assert.deepEqual(plain(E.actions(notBest.state)), [{ type: 'nextYear' }, { type: 'retire' }]);
    // 前の年までの最高と同じ・最高を超えた年も選べる
    assert.equal(retireAt(E, year, before(year - 1, avg), true).events[2].canRetire, true);
    assert.equal(retireAt(E, year, before(year - 1, avg - 1), true).events[2].canRetire, true);
  }
});

// T-109 の条件（在任5年以上・在任中の最高・目標に届かなくてよい）。retireNeedsMet を false、retireNeedsBest を true、retireMinYears を 5 にしたエンジン
const T109_RETIRE = engineWith((c) => {
  quiet(c);
  c.producer.retireMinYears = 5;
  c.producer.retireNeedsBest = true;
  c.producer.retireNeedsMet = false;
});

test('勇退：retireNeedsMet を false・retireNeedsBest を true・retireMinYears を 5 にすると T-109 の条件に戻る（足した条件を外せる）', () => {
  const E = T109_RETIRE.engine;
  const avg = done1(10).show.ended.avgRating; // QUIET と T109_RETIRE は勇退の条件だけが違う（本番の結果は同じ state から閉じる）
  // 4年目は届いても出ない（在任5年から）
  assert.equal(retireAt(E, 4, before(3, avg - 1), true).events[2].canRetire, false);
  // 5年目で最高視聴率なら出る（届いた年も、届かなかった年（warned）も）
  const ok = retireAt(E, 5, before(4, avg - 1), true);
  assert.equal(ok.events[2].canRetire, true);
  assert.deepEqual(plain(E.actions(ok.state)), [{ type: 'nextYear' }, { type: 'retire' }]);
  assert.equal(retireAt(E, 5, before(4, avg), true).events[2].canRetire, true, '前の年までの最高と同じでもよい');
  const warned = retireAt(E, 5, before(4, avg - 1), false);
  assert.equal(warned.events[2].verdict, 'warned');
  assert.equal(warned.events[2].canRetire, true);
  // 最高視聴率の年でなければ出ない（届いていても）
  assert.equal(retireAt(E, 8, before(7, avg + 0.1), true).events[2].canRetire, false);
  // 更迭の年は出ない
  const fired = retireAt(E, 5, before(4, avg - 1), false, 1);
  assert.equal(fired.events[2].verdict, 'fired');
  assert.equal(fired.events[2].canRetire, false);
});

// 目標を 25 で頭打ちにして、長く続ける（足場）
// D-042 で書き換えた（T-151）。前の期待：retire が出るのは「在任 retireMinYears 年以上・更迭でない・在任中の最高視聴率」の年 →
// 新しい期待：「在任 retireMinYears 年以上・更迭でない・（retireNeedsBest なら）在任中の最高・（retireNeedsMet なら）目標に届いた」の年
// （docs/api.md 5節の式。今の config では在任4年以上で届いた年）。届かなかった年も混ざるように、目標の頭打ちを年ごとに 25 と 99 で入れ替える。
// T-109 の条件に戻したエンジン（T109_RETIRE）でも同じ式で確かめる
const RETIRE_SEEDS = 30;
function retireLongRun(D) {
  const E = D.engine;
  const p = D.config.producer;
  let seen = 0;
  let notSeen = 0;
  let missedLong = 0;
  for (let seed = 1; seed <= RETIRE_SEEDS; seed += 1) {
    let s = E.create({ seed });
    for (let y = 0; y < 14; y += 1) {
      const done = toShowDone(E, s);
      const prevBest = Math.max(-Infinity, ...done.history.map((x) => x.avgRating));
      // 長く続くように目標を下げる。7年目と11年目だけは届かないようにする（更迭にならないよう、続けては外さない）
      const miss = done.year === 7 || done.year === 11;
      const r = proceedShow(E, patched(done, (x) => (x.target = miss ? 99 : Math.min(x.target, 25))));
      const e = r.events[2];
      const want = e.verdict !== 'fired' && done.year >= p.retireMinYears && (!p.retireNeedsBest || e.avgRating >= prevBest) && (!p.retireNeedsMet || e.met);
      const acts = plain(E.actions(r.state));
      assert.equal(acts.some((a) => a.type === 'retire'), want, `seed ${seed} 年 ${done.year}`);
      assert.equal(e.canRetire, want);
      if (want) seen += 1;
      else notSeen += 1;
      if (!e.met && done.year >= p.retireMinYears && e.verdict !== 'fired') missedLong += 1;
      if (acts[0].type !== 'nextYear') break;
      s = E.apply(r.state, { type: 'nextYear' }).state;
    }
  }
  return { seen, notSeen, missedLong };
}

test('勇退：何年も回して、retire が出るのは docs/api.md 5節の式（在任・更迭でない・最高・目標に届いた）の年とちょうど同じ（D-042 の値と T-109 の値の両方）', () => {
  const now = retireLongRun(QUIET);
  assert.ok(now.seen > 0 && now.notSeen > 0, JSON.stringify(now));
  assert.ok(now.missedLong > 0, `4年以上で届かなかった年が足場に入っていない：${JSON.stringify(now)}`);
  const old = retireLongRun(T109_RETIRE);
  assert.ok(old.seen > 0 && old.notSeen > 0, JSON.stringify(old));
});

// ---------------------------------------------------------------------------
// 完了条件2：nextYear（年・目標・yearStarted）
// ---------------------------------------------------------------------------

test('次の年の目標：届いた年は targetStep 以上 targetRiseMax 以下で、平均が目標より高いほど上がる。届かなければ targetMissRise', () => {
  const R = Dopa.result;
  const t = 30;
  const rise = (avg, met) => r1(R.nextTarget(t, avg, met) - t);
  assert.equal(rise(30, true), r1(P.targetStep));
  assert.ok(rise(31, true) >= rise(30.5, true) && rise(30.5, true) >= rise(30, true));
  assert.ok(rise(31, true) > rise(30, true), '平均が高いほど上がる');
  assert.equal(rise(31, true), r1(Math.min(P.targetRiseMax, Math.max(P.targetStep, P.targetStep + 1 * P.targetFollow))));
  assert.equal(rise(99, true), r1(P.targetRiseMax), '上がり幅の上限');
  assert.equal(rise(29, false), r1(P.targetMissRise));
  assert.ok(P.targetRiseMax >= P.targetStep && P.targetStep >= 0 && P.targetMissRise >= 0, '目標は下がらない');
});

test('nextYear：年が1つ進み、目標が nextTarget に上がり、yearStarted（year・target・farewell・air）、4月1日の year（履歴は空）', () => {
  const E = QUIET.engine;
  for (const seed of [11, 12]) {
    const res = proceedShow(E, done1(seed)).state;
    const v = E.view(res).result;
    const r = E.apply(res, { type: 'nextYear' });
    // T-110：新人がいれば yearStarted に続けて debuted（docs/api.md 6節の並び）。1年目の顔ぶれには引退のほのめかしがないので、2年目の始めの引退は空
    const debut = r.events.find((e) => e.type === 'debuted');
    assert.deepEqual(plain(r.events.map((e) => e.type)), debut ? ['yearStarted', 'debuted'] : ['yearStarted']);
    assert.deepEqual(plain(r.events[0]), { type: 'yearStarted', year: 2, target: v.nextTarget, farewell: [], air: r.state.air.key }); // air は T-721（今年の空気）
    assert.equal(v.nextTarget, Dopa.result.nextTarget(v.target, v.avgRating, v.met));
    const s = r.state;
    assert.equal(s.year, 2);
    assert.equal(s.target, v.nextTarget);
    assert.ok(s.target >= res.target, '目標は下がらない');
    assert.equal(s.phase, 'year');
    assert.equal(s.day, 0);
    // T-109 までは nextYear は乱数を引かなかった。T-110 から、年をまたぐ育ち（growth.nextYear）の分だけ引く（それ以外では引かない）
    const g = structuredClone(plain(res));
    g.year += 1;
    const grow = QUIET.rng.create(res.rng);
    QUIET.growth.nextYear(g, grow);
    assert.equal(s.rng, grow.save(), '乱数は growth.nextYear の分だけ');
    assert.deepEqual(plain(s.singers), plain(g.singers));
    assert.equal(s.judged, null);
    assert.equal(s.history.length, 1);
    const nv = E.view(s);
    assert.deepEqual(plain(nv.feed), []);
    assert.equal(nv.result, null);
    assert.equal(nv.next.key, 'plan');
    assert.equal(nv.target, v.nextTarget);
  }
});

// ---------------------------------------------------------------------------
// 完了条件4：ending の view（結果カードの数）
// ---------------------------------------------------------------------------

test('ending の view：在任年数・最高視聴率・他局に勝った年の数・伝説の名演の数・組の勝敗の記録（年ごとの記録から）', () => {
  const E = QUIET.engine;
  const s = done1(17);
  const history = [
    { year: 1, avgRating: 31.2, target: 30, met: true, rivalDiff: 12.6, rank: 'A', winner: 'shu', legends: 1, theme: null },
    { year: 2, avgRating: 17.0, target: 30.5, met: false, rivalDiff: -1.6, rank: 'D', winner: 'gin', legends: 0, theme: null },
    { year: 3, avgRating: 18.6, target: 30.5, met: false, rivalDiff: 0, rank: 'D', winner: 'draw', legends: 2, theme: null },
  ];
  const st = patched(s, (x) => {
    x.year = 4;
    x.history = history;
    x.missStreak = 1;
    x.target = 99;
  });
  const res = proceedShow(E, st).state;
  assert.equal(res.judged.verdict, 'fired');
  const thisYear = res.history[3];
  assert.equal(thisYear.legends, s.show.results.filter((x) => x.grade === P.legendGrade).length);
  const end = E.apply(res, { type: 'toEnding' }).state;
  const v = E.view(end).ending;
  const all = res.history;
  const team = { shu: 0, gin: 0, draw: 0 };
  for (const h of all) team[h.winner] += 1;
  assert.deepEqual(plain(v), {
    reason: 'fired',
    reasonLabel: '更迭',
    years: 4,
    bestRating: Math.max(...all.map((h) => h.avgRating)),
    rivalWins: all.filter((h) => h.rivalDiff > 0).length,
    legendCount: all.reduce((a, h) => a + h.legends, 0),
    teamRecord: team,
  });
});

// ---------------------------------------------------------------------------
// 完了条件5：Dopa.save.toBest・mergeBest（docs/api.md 8節）
// ---------------------------------------------------------------------------

test('toBest：ending のときだけ Best { years, bestRating, rivalWins, legendCount, mode }。それ以外は null。JSON で往復できる', () => {
  const E = QUIET.engine;
  const res = judgeWith(E, done1(19), false).state;
  assert.equal(S.toBest(res), null, 'result では null');
  assert.equal(S.toBest(E.create({ seed: 1 })), null);
  assert.equal(S.toBest(null), null);
  const y2 = toShowDone(E, E.apply(res, { type: 'nextYear' }).state);
  const fired = judgeWith(E, y2, false).state;
  const end = E.apply(fired, { type: 'toEnding' }).state;
  const b = S.toBest(end);
  const v = E.view(end).ending;
  assert.deepEqual(plain(b), { years: v.years, bestRating: v.bestRating, rivalWins: v.rivalWins, legendCount: v.legendCount, mode: 'normal' });
  assert.deepEqual(JSON.parse(JSON.stringify(b)), plain(b));
  const fin = E.apply(end, { type: 'finish' }).state;
  assert.deepEqual(plain(S.toBest(fin)), plain(b), 'finish のあとも同じ');
  // ドパ歌の state（game が 'uta'）でなければ、ending でも null。見本の toRecord は T-201 で消した
  assert.equal(S.toBest(Object.assign({}, end, { game: 'other' })), null);
  assert.equal(S.toRecord, undefined);
});

test('mergeBest：在任年数と最高視聴率を、それぞれ大きいほうで残す。渡したものは書き換えない。片方がなければもう片方', () => {
  const a = { years: 7, bestRating: 30.1, rivalWins: 5, legendCount: 1, mode: 'normal' };
  const b = { years: 3, bestRating: 33.4, rivalWins: 2, legendCount: 4, mode: 'normal' };
  const ja = JSON.stringify(a);
  const jb = JSON.stringify(b);
  const m = S.mergeBest(a, b);
  assert.equal(m.years, 7);
  assert.equal(m.bestRating, 33.4);
  assert.equal(m.rivalWins, 5);
  assert.equal(m.legendCount, 4);
  assert.equal(m.mode, 'normal');
  assert.deepEqual(plain(S.mergeBest(b, a)), plain(m), '順番によらない');
  assert.equal(JSON.stringify(a), ja);
  assert.equal(JSON.stringify(b), jb);
  assert.notEqual(m, a);
  assert.notEqual(m, b);
  assert.deepEqual(plain(S.mergeBest(null, b)), plain(b));
  assert.notEqual(S.mergeBest(null, b), b);
  assert.deepEqual(plain(S.mergeBest(a, null)), plain(a));
  assert.deepEqual(plain(S.mergeBest(a, { broken: true })), plain(a), '形の違うものは捨てる');
  assert.equal(S.mergeBest(null, null), null);
  assert.deepEqual(JSON.parse(JSON.stringify(m)), plain(m));
});

// ---------------------------------------------------------------------------
// 乱数の順・C6・C7
// ---------------------------------------------------------------------------

// actions の先頭で1年目の result に着いたときの state.rng と平均視聴率（T-806 のエンジン。2026-12-27）。引く数と順が知らずに変わると落ちる。
// 前は、古い仕組みを消す前のエンジン（e784f6b）の値で「消しても同じ」を見ていた。T-805 で1年目の顔ぶれが16組 → 51組になり、createRoster で引く数が
// 変わったので、値を取り直した。T-806 で、抽選の5つが本筋の乱数を引き、4月〜10月9日の小さなできごとを引かなくなったので、もう一度取り直した（本番の式そのものは show-formula-t802.test.mjs が、T-802a の値のまま見張る）。
// T-817（D-130）で企画3つとスポンサー1つの印を直し、ルーレットの幅が変わったので、seed 8 の企画だけが「次世代ブレイク」→「全員が主役」になり、avg を 36 → 35 に取り直した。
// rng はどのシードも T-806 の値のまま（＝引く数と順は同じ）
const RNG_AT_T806 = { 7: { rng: 1819744017, avg: 25.6 }, 8: { rng: 1187908348, avg: 35 }, 9: { rng: 1060025955, avg: 28.7 }, 10: { rng: 3651309833, avg: 30.1 }, 11: { rng: 2259756100, avg: 28.6 } };

test('乱数の順：1年目の result までの state.rng は T-806 のとき、平均視聴率は T-817 のときと同じ', () => {
  for (const [seed, want] of Object.entries(RNG_AT_T806)) {
    let s = U.create({ seed: Number(seed) });
    for (let i = 0; i < 6000 && s.phase !== 'result'; i += 1) s = U.apply(s, U.actions(s)[0]).state;
    assert.equal(s.phase, 'result');
    assert.deepEqual({ rng: s.rng, avg: s.judged.avgRating }, want, `seed ${seed}`);
  }
});

test('C6・C7：result・ending で、出せる操作はどれも断られず、apply は state を書き換えず、JSON で往復でき、同じ操作なら同じ結果。view・actions は乱数を引かない', () => {
  const E = QUIET.engine;
  const states = [];
  const s = done1(20);
  states.push(proceedShow(E, s).state); // 1年目の result（続投か届かず）
  // D-042（T-151）：勇退を選べる年にするため、目標に届くようにする（目標 0）。前は在任の年数と記録（最高）だけで選べた
  const retireable = proceedShow(E, patched(s, (x) => {
    x.year = P.retireMinYears;
    x.history = [];
    x.target = 0;
  })).state;
  states.push(retireable);
  const fired = proceedShow(E, patched(s, (x) => {
    x.missStreak = 1;
    x.target = 99;
  })).state;
  states.push(fired);
  const ending = E.apply(retireable, { type: 'retire' }).state;
  states.push(ending);
  states.push(E.apply(fired, { type: 'toEnding' }).state);
  for (const st of states) {
    const json = JSON.stringify(st);
    for (let i = 0; i < 2; i += 1) {
      E.view(st);
      E.actions(st);
    }
    assert.equal(JSON.stringify(st), json, 'view・actions は state を変えない');
    assert.deepEqual(JSON.parse(json), plain(st), 'JSON で往復できる');
    for (const a of E.actions(st)) {
      const r = E.apply(st, a);
      assert.equal(JSON.stringify(st), json, '渡した state を書き換えない');
      assert.ok(!r.events.some((e) => e.type === 'rejected'), `${st.phase} ${JSON.stringify(a)}`);
      // T-110：nextYear だけは年をまたぐ育ち（growth.nextYear）の乱数を引く（retire・toEnding・finish は引かない）
      if (a.type !== 'nextYear') assert.equal(r.state.rng, st.rng, '乱数を引かない');
      assert.deepEqual(plain(E.apply(JSON.parse(json), a)), plain(r), '同じ操作なら同じ結果');
      assert.deepEqual(JSON.parse(JSON.stringify(r.state)), plain(r.state));
    }
  }
  assert.deepEqual(plain(E.actions(retireable)), [{ type: 'nextYear' }, { type: 'retire' }]);
});

test('C7：result・ending で出せない操作は rejected（例外を投げない）', () => {
  const E = QUIET.engine;
  const res = proceedShow(E, done1(21)).state;
  const fired = proceedShow(E, patched(done1(21), (x) => {
    x.missStreak = 1;
    x.target = 99;
  })).state;
  const ending = E.apply(fired, { type: 'toEnding' }).state;
  const cases = [
    [res, [{ type: 'retire' }, { type: 'toEnding' }, { type: 'finish' }, { type: 'proceed' }, { type: 'advance' }, { type: 'perform' }]],
    [fired, [{ type: 'nextYear' }, { type: 'retire' }, { type: 'finish' }, { type: 'proceed' }]],
    [ending, [{ type: 'nextYear' }, { type: 'retire' }, { type: 'toEnding' }, { type: 'proceed' }, { type: 'advance' }]],
  ];
  for (const [st, bads] of cases) {
    for (const bad of bads) {
      let r;
      assert.doesNotThrow(() => {
        r = E.apply(st, bad);
      });
      assert.equal(r.events[0].type, 'rejected', `${st.phase} ${JSON.stringify(bad)}`);
      assert.equal(r.state, st);
    }
  }
  // finish 以外の phase では finish・retire・toEnding は断られる
  const y = E.create({ seed: 21 });
  for (const t of ['finish', 'retire', 'toEnding']) assert.equal(E.apply(y, { type: t }).events[0].type, 'rejected');
});

test('何年も：本物の config で actions の先頭を続けると、どのシードも更迭で ending に着き、finish で actions が空になる。例外がない', () => {
  for (let seed = 30; seed < 36; seed += 1) {
    let s = U.create({ seed });
    let steps = 0;
    for (; steps < 200000; steps += 1) {
      const acts = U.actions(s);
      if (!acts.length) break;
      const r = U.apply(s, acts[0]);
      assert.notEqual(r.events[0] && r.events[0].type, 'rejected');
      s = r.state;
    }
    assert.equal(s.phase, 'ending', `seed ${seed}`);
    assert.equal(s.finished, true);
    assert.equal(s.ending.reason, 'fired', 'actions の先頭は勇退しない');
    assert.equal(s.history.length, s.year);
    assert.ok(s.year < config.sim.yearCap, `seed ${seed} 年 ${s.year}`);
    assert.ok(s.history.slice(-2).every((h) => !h.met), '最後の2年は目標に届いていない');
  }
});
