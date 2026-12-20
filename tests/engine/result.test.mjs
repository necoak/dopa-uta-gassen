// 結果・評価・続投・終わり・最高記録のテスト（T-109。企画書6節「プロデューサーの評価と終わり方」、D-008・D-010・D-016・D-019、
// docs/api.md 4節〜8節の result・ending・yearJudged・yearStarted・gameOver・finished・toBest・mergeBest）。
// 期待する決まり（操作・イベントの並びと中身・view の項目、目標に届かなければ C 以下、2年続けて下回ると更迭）は企画書と docs/api.md から写す。
// 境目・目標の上がり方・勇退の年数・条件を落としたときの割合は config の仮の値なので、config から読んで式の形を確かめる。
// 本番を終えた state（JSON の素の値）の目標・得点・記録を書き換えて、分かれ目を1つずつ確かめる。
// 共通の完了条件 C6（純粋）・C7（actions は断られない）も、phase result・ending についてここで見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, m5Values, noPreselect } = require('../helpers/engine.js');

// T-606（企画書15.3。docs/api.md 11.3 (r1')）：このファイルは actions()[0] で歩いて、T-605 までに決めたシードの場面（スポンサーなしの年・降板やケチ進行のある年など）を使う。
// おすすめを選んだ状態で開くと歩き方が変わるので、おすすめを選ばずに開くエンジンにする（noPreselect。見ていることは同じ。開いたときのおすすめは recommend-t606.test.mjs）
const Dopa = loadEngine();
noPreselect(Dopa.config);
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
    assert.deepEqual(Object.keys(e), ['type', 'avgRating', 'target', 'met', 'rivalTop', 'rivalDiff', 'rank', 'verdict', 'canRetire', 'sponsorChecks']);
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
    assert.deepEqual(plain(e.sponsorChecks), []);
    assert.equal(r.state.missStreak, e.met ? 0 : 1);
  }
});

test('view.result：docs/api.md 7節の項目。目標・他局・評価・組の勝ち負け・続投・お金の使いみち・ケチ進行の記録・スポンサーの条件', () => {
  const s = toShowDone(U, U.create({ seed: 4 }));
  const r = proceedShow(U, s);
  const v = U.view(r.state);
  assert.equal(v.phase, 'result');
  assert.equal(v.ending, null);
  assert.equal(v.next, null);
  const x = v.result;
  assert.deepEqual(Object.keys(x), ['avgRating', 'target', 'met', 'rivals', 'rivalTop', 'rivalDiff', 'rank', 'winner', 'winnerLabel', 'scores',
    'decidedAtLast', 'verdict', 'verdictLabel', 'verdictNote', 'missStreak', 'canRetire', 'nextTarget', 'spending', 'leftAtEnd', 'cuts',
    'sponsorChecks', 'nextBudgetPenalty']);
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
  // お金の使いみち：budget.lines の使ったお金の行と同じ（負の数）。年末の残りは budget.left
  const spendLines = v.budget.lines.filter((l) => l.value < 0 && !['penalty', 'scandal'].includes(l.key));
  assert.deepEqual(plain(x.spending), plain(spendLines));
  assert.ok(x.spending.length >= 1 + config.cast.perTeam * 2 - 2, '司会と出場者の行がある');
  assert.equal(x.leftAtEnd, v.budget.left);
  assert.deepEqual(plain(x.cuts), plain(r.state.cuts));
  assert.equal(x.nextBudgetPenalty, r1((r.state.borrow || 0)));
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
  assert.deepEqual(Object.keys(v.ending), ['reason', 'reasonLabel', 'years', 'bestRating', 'rivalWins', 'legendCount', 'cutCount', 'teamRecord']);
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
const h = (year, avgRating) => ({ year, avgRating, target: 30, met: true, rivalDiff: 10, rank: 'C', winner: 'shu', legends: 0, cutTimes: 0 });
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

// T-113（調整1。H-019 の (4)）で予算などを動かし、平均視聴率が下がった（このシードの年の平均 約25%）。目標を 28 で頭打ちにしても多くのシードが
// 早く更迭になり、10シードで 41年、retire が出る年は 0 になった（seen > 0 が満たせない）。長く続ける足場の目標の頭打ちを 28 → 25 に下げた
// （10シードで 114年、retire が出る年は 8。判定の中身＝retire が出る年の条件は同じ）
// D-042 で書き換えた（T-151）。前の期待：retire が出るのは「在任 retireMinYears 年以上・更迭でない・在任中の最高視聴率」の年 →
// 新しい期待：「在任 retireMinYears 年以上・更迭でない・（retireNeedsBest なら）在任中の最高・（retireNeedsMet なら）目標に届いた」の年
// （docs/api.md 5節の式。今の config では在任4年以上で届いた年）。届かなかった年も混ざるように、目標の頭打ちを年ごとに 25 と 99 で入れ替える。
// T-109 の条件に戻したエンジン（T109_RETIRE）でも同じ式で確かめる
// T-617（企画書15.2a）：最初の顔ぶれが名物歌手になり乱数の順が変わって、seed 1〜10 では retire が出る年が 0 になった（seen 0・notSeen 53）。
// 見るシードを 10 → 20 に増やした（足場。15 で seen > 0 になる。判定の中身＝retire が出る年の条件は同じ）
const RETIRE_SEEDS = 20;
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
// 完了条件2：nextYear（年・目標・yearStarted・前の年の差し引き・予算会議の当たりやすさ）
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

test('nextYear：年が1つ進み、目標が nextTarget に上がり、yearStarted（year・target・budgetPenalty・farewell）、4月1日の year（履歴は空）', () => {
  const E = QUIET.engine;
  for (const seed of [11, 12]) {
    const res = proceedShow(E, done1(seed)).state;
    const v = E.view(res).result;
    const r = E.apply(res, { type: 'nextYear' });
    // T-110：新人がいれば yearStarted に続けて debuted（docs/api.md 6節の並び）。1年目の顔ぶれには引退のほのめかしがないので、2年目の始めの引退は空
    const debut = r.events.find((e) => e.type === 'debuted');
    assert.deepEqual(plain(r.events.map((e) => e.type)), debut ? ['yearStarted', 'debuted'] : ['yearStarted']);
    assert.deepEqual(plain(r.events[0]), { type: 'yearStarted', year: 2, target: v.nextTarget, budgetPenalty: v.nextBudgetPenalty, farewell: [] });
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
    assert.deepEqual(plain(s.lastYear), { avgRating: v.avgRating, rivalDiff: v.rivalDiff, rank: v.rank });
    const nv = E.view(s);
    assert.deepEqual(plain(nv.feed), []);
    assert.equal(nv.result, null);
    assert.equal(nv.next.key, 'budget');
    assert.equal(nv.target, v.nextTarget);
  }
});

test('前の年の差し引き：今年の前借り（state.borrow）は nextBudgetPenalty に入り、翌年の予算会議の額から引く（宿題 H-011 (5)、D-019）', () => {
  const E = QUIET.engine;
  const s = patched(done1(13), (x) => (x.borrow = 1.3));
  const res = proceedShow(E, s);
  assert.equal(E.view(res.state).result.nextBudgetPenalty, 1.3);
  const y2 = E.apply(res.state, { type: 'nextYear' });
  assert.equal(y2.events[0].budgetPenalty, 1.3);
  assert.equal(y2.state.borrow, 0, '前借りは年の始めに0に戻る');
  assert.equal(y2.state.budgetPenalty, 1.3);
  // 予算会議の額から引く（内訳の penalty の行）
  let b = play(E, y2.state, { stop: (x) => x.phase === 'budget' });
  b = E.apply(b, { type: 'spinBudget' }).state;
  const amount = b.meeting.amount;
  const closed = E.apply(b, { type: 'proceed' });
  const lines = E.view(closed.state).budget.lines;
  assert.deepEqual(plain(lines.find((l) => l.key === 'penalty')), { key: 'penalty', label: config.money.lineLabels.penalty, value: -1.3 });
  assert.equal(E.view(closed.state).budget.total, r1(amount - 1.3));
  assert.equal(closed.state.budgetPenalty, 0);
});

test('予算会議の当たりやすさに去年の結果を使う：2年目の budgetMeeting.lastYear は去年の結果、odds は去年の最終評価から（config.budgetMeeting.byRank）', () => {
  const E = QUIET.engine;
  const s = done1(14);
  const seen = new Set();
  for (const [hit, avg] of [[true, 60], [true, s.show.ended.avgRating], [false, 0]]) {
    const res = proceedShow(E, patched(s, (x) => {
      x.target = hit ? 0 : 99;
      x.show.ended.avgRating = avg;
    })).state;
    const rank = res.judged.rank;
    const b = play(E, E.apply(res, { type: 'nextYear' }).state, { stop: (x) => x.phase === 'budget' });
    const bm = E.view(b).budgetMeeting;
    assert.deepEqual(plain(bm.lastYear), { avgRating: avg, rivalDiff: res.judged.rivalDiff, rank });
    const key = config.budgetMeeting.byRank[rank];
    assert.equal(bm.odds.key, key, rank);
    assert.equal(bm.odds.label, config.budgetMeeting.odds.find((o) => o.key === key).label);
    seen.add(rank);
  }
  assert.ok(seen.has('S') && seen.has('D'), [...seen].join(','));
  // 1年目は去年なし
  assert.equal(E.view(play(E, E.create({ seed: 14 }), { stop: (x) => x.phase === 'budget' })).budgetMeeting.odds.key, config.budgetMeeting.firstYear);
});

// ---------------------------------------------------------------------------
// スポンサーの条件と翌年の予算の減り（企画書2節：条件を落とすと翌年の予算が減る。宿題 H-013 (2)・(3)）
// ---------------------------------------------------------------------------

test('スポンサーの条件：genRating（世代の genTotals ÷ curve.length の平均）・avgRating・rookieCount・genreCount・none。落とした分 × missPenaltyRate を翌年の予算から引く', () => {
  const E = QUIET.engine;
  const s = done1(15);
  const n = s.show.curve.length;
  const cond = Object.fromEntries(config.sponsor.options.map((o) => [o.id, o.condition]));
  const add = Object.fromEntries(config.sponsor.options.map((o) => [o.id, o.add]));
  const ids = config.sponsor.options.map((o) => o.id);
  const tierOf = (app) => {
    let k = config.tiers[0].key;
    for (const t of config.tiers) if (app >= t.minAppearances) k = t.key;
    return k;
  };
  // 条件ちょうどの state を作る：pass なら全部満たす、fail なら全部落とす
  const make = (pass) => patched(s, (x) => {
    x.choices.sponsors = ids.slice();
    // genRating：世代の平均 ＝ value（ちょうどは満たす）か value − 0.2
    const gr = cond.s1;
    for (const g of gr.generations) x.show.genTotals[g] = (pass ? gr.value : gr.value - 0.2) * n;
    // avgRating
    x.show.ended.avgRating = pass ? cond.s2.value : cond.s2.value - 0.1;
    // rookieCount・genreCount：出場者の出場回数とジャンルを書き換える
    const rookies = pass ? cond.s3.value : cond.s3.value - 1;
    const genre = pass ? cond.s4.value : cond.s4.value - 1;
    x.cast.forEach((c, i) => {
      const sg = x.singers.find((y) => y.id === c.id);
      sg.appearances = i < rookies ? 0 : 99;
      sg.genre = i >= x.cast.length - genre ? cond.s4.genres[0] : 'now';
    });
  });
  const okState = make(true);
  assert.equal(okState.cast.filter((c) => tierOf(okState.singers.find((y) => y.id === c.id).appearances) === 'rookie').length, cond.s3.value);
  const ok = proceedShow(E, okState);
  assert.deepEqual(plain(ok.events[2].sponsorChecks), ids.map((id) => ({ sponsorId: id, met: true })));
  assert.equal(E.view(ok.state).result.nextBudgetPenalty, 0);
  assert.deepEqual(plain(E.view(ok.state).result.sponsorChecks), config.sponsor.options.map((o) => ({ sponsorId: o.id, name: o.name, met: true })));
  const ng = proceedShow(E, make(false));
  assert.deepEqual(plain(ng.events[2].sponsorChecks), ids.map((id) => ({ sponsorId: id, met: cond[id].key === 'none' })));
  const want = ids.filter((id) => cond[id].key !== 'none').reduce((a, id) => a + r1(add[id] * config.sponsor.missPenaltyRate), 0);
  assert.equal(E.view(ng.state).result.nextBudgetPenalty, r1(want));
  // 前借りと足し合わせる
  const both = proceedShow(E, patched(make(false), (x) => (x.borrow = 0.7)));
  assert.equal(E.view(both.state).result.nextBudgetPenalty, r1(want + 0.7));
  assert.equal(E.apply(both.state, { type: 'nextYear' }).events[0].budgetPenalty, r1(want + 0.7));
  // genRating は genTotals ÷ curve.length（curve の点の数で割る）
  const g = cond.s1.generations;
  const avgOf = (x) => g.reduce((a, k) => a + x.show.genTotals[k] / x.show.curve.length, 0) / g.length;
  assert.ok(near(Dopa.result.genRating(okState, g[0]), okState.show.genTotals[g[0]] / n));
  assert.ok(near(avgOf(okState), cond.s1.value, 1e-9));
});

test('スポンサーの条件：判定するのは結果のときの今年のスポンサー（不祥事で撤退したものは外れ、代わりは入る）。0社なら空', () => {
  const E = QUIET.engine;
  const s = done1(16);
  assert.deepEqual(plain(proceedShow(E, s).events[2].sponsorChecks), []);
  const two = proceedShow(E, patched(s, (x) => (x.choices.sponsors = ['s3', 's5']))).events[2].sponsorChecks;
  assert.deepEqual(plain(two.map((x) => x.sponsorId)), ['s3', 's5']);
  assert.equal(two[1].met, true, '代わりのスポンサーは条件なし');
  // 本物の流れ：スポンサーを2社選んだ年の結果は、その2社を判定する
  const pick2 = (st, acts) => {
    if (st.phase === 'sponsor' && st.draft.sponsors.length < 2) return acts.find((a) => a.type === 'toggleSponsor' && !st.draft.sponsors.includes(a.sponsor));
    return acts[0];
  };
  const d = play(E, E.create({ seed: 16 }), { stop: showDone, policy: pick2 });
  const r = proceedShow(E, d);
  assert.deepEqual(plain(r.events[2].sponsorChecks.map((x) => x.sponsorId)), plain(d.choices.sponsors));
  assert.equal(d.choices.sponsors.length, 2);
});

// ---------------------------------------------------------------------------
// 完了条件4：ending の view（結果カードの数）
// ---------------------------------------------------------------------------

test('ending の view：在任年数・最高視聴率・他局に勝った年の数・伝説の名演の数・ケチ進行の回数・組の勝敗の記録（年ごとの記録から）', () => {
  const E = QUIET.engine;
  const s = done1(17);
  const history = [
    { year: 1, avgRating: 31.2, target: 30, met: true, rivalDiff: 12.6, rank: 'A', winner: 'shu', legends: 1, cutTimes: 0 },
    { year: 2, avgRating: 17.0, target: 30.5, met: false, rivalDiff: -1.6, rank: 'D', winner: 'gin', legends: 0, cutTimes: 2 },
    { year: 3, avgRating: 18.6, target: 30.5, met: false, rivalDiff: 0, rank: 'D', winner: 'draw', legends: 2, cutTimes: 1 },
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
    cutCount: all.reduce((a, h) => a + h.cutTimes, 0),
    teamRecord: team,
  });
});

test('ケチ進行の記録：結果の cuts は今年やったことの全部（state.cuts）、cutTimes はケチ進行の画面に入った回数（終わりの cutCount に足す）', () => {
  // 予算会議の額を小さくして、ケチ進行が起きる年を作る
  const E = engineWith((c) => {
    quiet(c);
    c.budgetMeeting.amounts = c.budgetMeeting.amounts.map(() => 3);
  }).engine;
  let opened = 0;
  let s = E.create({ seed: 18 });
  for (let i = 0; i < 6000 && !showDone(s); i += 1) {
    const r = E.apply(s, E.actions(s)[0]);
    opened += r.events.filter((e) => e.type === 'eventOpened' && e.key === 'cut').length;
    s = r.state;
  }
  assert.ok(opened >= 1, 'ケチ進行が起きた');
  assert.equal(s.cutTimes, opened);
  const res = proceedShow(E, s).state;
  assert.equal(res.judged.cutTimes, opened);
  assert.ok(res.cuts.length >= opened);
  assert.deepEqual(plain(E.view(res).result.cuts), plain(res.cuts));
  assert.equal(E.apply(res, { type: 'nextYear' }).state.cutTimes, 0, '年が変わると0');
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
// 乱数の順（T-108 までと同じ）・C6・C7
// ---------------------------------------------------------------------------

// コミット 43a2f5f（T-108）のエンジンで、actions の先頭で1年目の result に着いたときの state.rng と平均視聴率（2026-12-13、T-109 の作業の前に回した値）。
// T-109 は result までの乱数の順を変えない
const RNG_AT_43A2F5F = { 7: { rng: 845473462, avg: 30.8 }, 8: { rng: 149696596, avg: 29.9 }, 9: { rng: 2045203607, avg: 31.1 } };

// T-117（D-024）から、自局の視聴率に世代の取りこぼしの係数（0〜1）が掛かる。乱数の順（state.rng）は今の config のエンジンで同じことを見る。
// 平均視聴率は、取りこぼしの強さを 0 にしたエンジン（T-112 までの式）に T-108 のころの値を入れて T-108 と同じこと、
// 今の config では、今の値で強さ 0 にしたエンジンの平均 × 係数以下であることを見る。
// T-113（調整1。H-019 の (4)）で予算会議の額などを動かしたので、強さ 0 のエンジンに T-108 のころの値（T-113 で動かす前）を戻す。
// 予算の額（シード 8 は買えるものが変わる）と重いトラブルの起きやすさ（シード 9 は降板が変わる）が平均を動かす。
// 勝手に起きるもののお金・確率と急な話の出演料は、このシードの1年目の平均を動かさないが、T-108 のころの値にそろえておく
// （乱数を引く回数は確率によらないので、state.rng はどの値でも同じ）
function t108Values(c) {
  c.budgetMeeting.amounts = [6, 7, 8, 9, 10];
  c.budgetMeeting.jackpotFrom = 10;
  c.sponsor.options.find((o) => o.id === 's5').add = 2;
  c.news.boom.prob = 0.003;
  c.news.scandal.prob = 0.002;
  c.news.search.prob = 0.55;
  c.guest.options.find((o) => o.id === 'slugger').cost = 2.5;
  c.trouble.heavy.base = 0.0003;
  t105Auto(c);
}
// T-120（D-034）でおまかせ（actions の先頭）が世代も見るようになり、選ぶ歌手（断られる回数＝乱数を引く回数、顔ぶれ）が変わった。
// T-108 と同じ操作にするため、ここのエンジンはどれもおまかせの世代の分を 0（T-105 の選び方。T-120 の完了条件4 (d) で同じと確かめている）にする
function t105Auto(c) {
  c.offer.auto.generationPicks = 0;
  noTrain(c);
}
// T-153（D-041）で春・夏・秋の育成スピン（予定のイベント3つ）が入り、1年目から乱数の順が変わった（育成スピンの日は抽選をせず、
// spinTrain が乱数を3つ引く。docs/api.md 4.2節）。ここの固定の値は育成スピンのない暦で測った値なので、比べるエンジンはどれも
// 育成スピンを予定のイベントから外す（T-152 の暦。外せば T-152 と同じ値になることを、この固定の値で見ている）。
// 見ていること（起きうる期間の前は乱数を引かない・固定の値と同じ）は同じ。育成スピンのある暦の固定の値は train.test.mjs の RNG_AT_T153
function noTrain(c) {
  const keys = c.train.seasons.map((s) => s.event);
  c.events = c.events.filter((e) => !keys.includes(e.key));
  for (const k of keys) delete c.calendar.eventDates[k];
}
// T-602（15.1）：固定の値は顔ぶれ24組・出場12組で測った値なので、ここの3つのエンジンはどれも T-601 までの値（m5Values）を土台にする
// （乱数の引く順は変えていない。「今の値」は、T-602 で動かした値のほかの今の値）
const NO_SHORTFALL = engineWith((c) => {
  m5Values(c);
  c.show.shortfall.strength = 0;
  t108Values(c);
});
// 今の値のまま、取りこぼしの強さだけを 0 にしたエンジン（今の config で顔ぶれ・曲順・出来が同じときの、係数を掛ける前の平均）
const NO_SHORTFALL_NOW = engineWith((c) => {
  m5Values(c);
  c.show.shortfall.strength = 0;
  t105Auto(c);
});
// 今の値のまま、おまかせの世代の分だけ 0 にしたエンジン
const NOW_T105_AUTO = engineWith((c) => {
  m5Values(c);
  t105Auto(c);
});

test('乱数の順：1年目の result までは T-108（43a2f5f）と同じ。結果の判定・nextYear・retire・toEnding・finish は乱数を引かない', () => {
  for (const [seed, want] of Object.entries(RNG_AT_43A2F5F)) {
    const U = NOW_T105_AUTO.engine;
    let s = U.create({ seed: Number(seed) });
    for (let i = 0; i < 6000 && s.phase !== 'result'; i += 1) s = U.apply(s, U.actions(s)[0]).state;
    assert.equal(s.phase, 'result');
    assert.equal(s.rng, want.rng, `seed ${seed}`);
    // 取りこぼしの強さ 0（T-112 までの式）なら、平均視聴率も T-108 と同じ
    const E0 = NO_SHORTFALL.engine;
    let s0 = E0.create({ seed: Number(seed) });
    for (let i = 0; i < 6000 && s0.phase !== 'result'; i += 1) s0 = E0.apply(s0, E0.actions(s0)[0]).state;
    assert.equal(s0.phase, 'result');
    assert.equal(s0.rng, want.rng, `seed ${seed}（強さ 0）`);
    assert.equal(s0.judged.avgRating, want.avg, `seed ${seed}（強さ 0）`);
    // 今の config では、今の値で強さ 0 にしたエンジンより係数の分だけ低いか同じ（顔ぶれ・曲順・出来は同じ）
    const En = NO_SHORTFALL_NOW.engine;
    let sn = En.create({ seed: Number(seed) });
    for (let i = 0; i < 6000 && sn.phase !== 'result'; i += 1) sn = En.apply(sn, En.actions(sn)[0]).state;
    assert.equal(sn.phase, 'result');
    assert.equal(sn.rng, want.rng, `seed ${seed}（今の値で強さ 0）`);
    const base = sn.judged.avgRating;
    const f = NOW_T105_AUTO.show.shortfallFactor(s); // T-602：s を作ったエンジン（T-601 までの値）の係数
    assert.ok(s.judged.avgRating <= base + 1e-9 && Math.abs(s.judged.avgRating - base * f) <= 0.15, `seed ${seed}：${s.judged.avgRating} と ${base} × ${f}`);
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
