// 本番・視聴率・他局・審査のテスト（T-108。企画書2節「1年の流れ」・4節「視聴率のしくみ」・5節「スロットの役」、
// docs/api.md 4節〜7節・13節の show・showStarted・performed・showEnded）。M8 の T-802b で、曲順の発表・演出・急な話の項目は仕組みごと消した。
// 期待する決まり（操作・イベントの並びと中身・view の項目）は docs/api.md と backlog の T-108 の完了条件から写す。
// 数値は config の仮の値なので、値そのものより決まり（向き・差の出どころ）を見る。出来を1つに決めた別のエンジン（loadEngine で読み直して
// config を書き換えたもの）と、本番の直前の state（JSON の素の値）を少し書き換えたもので、視聴率の動きを1つずつ確かめる。
// 共通の完了条件 C6（純粋）・C7（actions は断られない）も、phase show についてここで見る。
// いちばん下に、T-117（D-024・D-026）の視聴率の式の変更のテストを置く（世代の取りこぼしの係数、年ごとの他局、stats の他局のばらつき）。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { withChoices } = require('../helpers/choices.js');

// T-805（D-108 (4)・D-111 (1)）：人気・話題の傾きと取りこぼしの強さは、区切りA の config では 0（式は残してある）。このファイルは残した式を見るので、
// どのエンジンにも T-805 の前の値を入れる（config の値が 0 であることは config.test.js が見る）。1組ごとの上乗せ（actBoost）は本物のまま
const OLD = { singer: { popularityPer: 0.22, buzzPer: 0.05 }, strength: 1.4 };
function load() {
  const D = loadEngine();
  Object.assign(D.config.show.singer, OLD.singer);
  D.config.show.shortfall.strength = OLD.strength;
  return D;
}

const Dopa = load();
const U = Dopa.engine;
const C = Dopa.calendar;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));

const START = 19 * 60 + 15; // docs/backlog.md T-108 完了条件1：19:15〜23:45 を人数で割る
const END = 23 * 60 + 45;
const GRADE_KEYS = ['flop', 'normal', 'good', 'great', 'legend']; // docs/api.md 3節「本番の出来」
const RIVAL_KEYS = ['r1', 'r2', 'r3']; // docs/api.md 3節（他局 r1〜r3）
const hhmm = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
// T-117（D-024）：自局の数字には世代の取りこぼしの係数（0〜1。出場者の reach で決まる）が掛かる。
// 下の「全部の点に value が乗る」形のテストは、乗る分を（value × その本番の係数）で見る（係数が 1 の本番では今までと同じ）
const sf = (s) => Dopa.show.shortfallFactor(s);

function engineWith(patch) {
  const D = load();
  patch(D.config);
  return D;
}

// ほかの勝手に起きるもの（軽いトラブル）を止める（確率0なので乱数も引かない）
function quiet(c) {
  c.trouble.light.prob = 0;
}
const QUIET = engineWith(quiet);

// 抽選で決まったもの（企画・司会・演出・約束の効き目。T-806）を外した写し。式を1つずつ見る項目で使う
const bare = (s) => withChoices(s, null, null);

// 出来を1つに決めたエンジン
function forced(grade) {
  return engineWith((c) => {
    quiet(c);
    for (const g of c.grades) g.prob = g.key === grade ? 1 : 0;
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

// QUIET のエンジンで phase まで進める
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
// 見込み（show.outlook。乱数を引かない）
// ---------------------------------------------------------------------------

test('outlook：乱数を引かない（何度呼んでも同じ、state は変わらない）。目標が高いほど厳しく、低いほど届きそうに動く', () => {
  for (const seed of [8, 9, 10]) {
    const s = toPhase('show', seed);
    const json = JSON.stringify(s);
    const o = plain(Dopa.show.outlook(s));
    for (let i = 0; i < 3; i += 1) assert.deepEqual(plain(Dopa.show.outlook(s)), o);
    assert.equal(JSON.stringify(s), json);
    const exp = Dopa.show.expectedAvg(s);
    assert.ok(exp > 5 && exp < 55, `期待の平均 ${exp}`);
    const at = (target) => Dopa.show.outlook(patched(s, (x) => (x.target = target)));
    assert.equal(at(exp + 10).key, 'low');
    assert.equal(at(exp - 10).key, 'high');
    assert.equal(at(exp - (config.show.outlook.high + config.show.outlook.even) / 2).key, 'even');
    for (const t of [exp + 10, exp - 10]) assert.equal(at(t).label, config.outlooks.find((x) => x.key === at(t).key).label);
  }
});

// ---------------------------------------------------------------------------
// 完了条件2・3：show（showStarted・perform・performed・showEnded・proceed）
// ---------------------------------------------------------------------------

test('show に入るとき：showStarted { slots（曲順のとおり。時刻は 19:15〜23:45 を人数で割る）, extras（番組全体の効き目のキー） }。view.show の最初の形', () => {
  for (const seed of [16, 17, 18]) {
    let step = null;
    let s = play(QUIET.engine, QUIET.engine.create({ seed }), { stop: (x) => x.phase === 'show', onStep: (b, a, r) => (step = r) });
    const started = step.events.find((e) => e.type === 'showStarted');
    assert.equal(step.events[step.events.length - 1].type, 'showStarted');
    const n = s.order.length;
    assert.deepEqual(plain(s.order.slice().sort()), plain(s.cast.map((c) => c.id).sort()), '出場者がちょうど1回ずつ');
    assert.deepEqual(plain(started.slots), plain(s.order.map((id, i) => ({ singerId: id, team: teamOf(s, id), time: times(n)[i] }))));
    assert.deepEqual(plain(started.extras), plain(Dopa.show.extraItems(s).map((x) => ({ kind: x.kind, id: x.kind === 'host' ? s.choices.host : null }))));
    const v = U.view(s).show;
    // guestAt・featureIndex・featureFit は T-802b でなくなった。winner・winnerLabel は T-502（(o1)。歌い終える前は null）、avg は T-729（H-079 (3)）
    assert.deepEqual(Object.keys(v), ['index', 'total', 'slots', 'scores', 'curve', 'rating', 'rivals', 'extras', 'extraItems', 'done', 'toriIndex', 'ootoriIndex', 'winner', 'winnerLabel', 'avg']);
    assert.equal(v.winner, null);
    assert.equal(v.winnerLabel, null);
    assert.equal(v.index, 0);
    assert.equal(v.total, n);
    assert.equal(v.done, false);
    assert.equal(v.toriIndex, n - 2);
    assert.equal(v.ootoriIndex, n - 1);
    assert.deepEqual(plain(v.scores), { shu: 0, gin: 0 });
    assert.deepEqual(plain(v.curve), []);
    assert.ok(v.rating > 0);
    assert.deepEqual(plain(v.rivals), config.show.rivals.map((r) => ({ key: r.key, name: r.name })));
    assert.deepEqual(plain(v.rivals.map((r) => r.key)), RIVAL_KEYS);
    assert.equal(v.slots.length, n);
    assert.equal(v.slots[0].timeLabel, '19:15');
    v.slots.forEach((x, i) => {
      // time は T-401（(n2)）、boost は T-802b（1組ごとの上乗せ）
      assert.deepEqual(Object.keys(x), ['singerId', 'team', 'time', 'timeLabel', 'grade', 'gradeLabel', 'score', 'boost']);
      assert.equal(x.singerId, s.order[i]);
      assert.equal(x.time, times(n)[i]);
      assert.equal(x.timeLabel, hhmm(x.time));
      assert.equal(x.grade, null);
      assert.equal(x.gradeLabel, null);
      assert.equal(x.score, null);
    });
    assert.equal(v.extras.length, started.extras.length); // 1つの印に1つの文
    assert.deepEqual(plain(U.actions(s)), [{ type: 'perform' }]);
    // 司会のいる年の extras：いちばん前に司会（id つき）
    const hosted = withChoices(s, null, 'pop'); // 番組全体に効く司会
    const keys = plain(Dopa.show.extraKeys(hosted));
    assert.deepEqual(keys.slice(0, 2), [{ kind: 'host', id: 'pop' }, { kind: 'hostAll', id: null }]);
    assert.deepEqual(keys.slice(2), plain(Dopa.show.extraKeys(bare(s))));
    assert.equal(Dopa.show.extraItems(hosted).length, keys.length);
  }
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
      assert.deepEqual(Object.keys(e), ['type', 'index', 'singerId', 'team', 'grade', 'score', 'scores', 'ratingBefore', 'ratingAfter', 'avgAfter', 'curve', 'closeBonus', 'boost', 'luck']); // boost は T-802b（1組ごとの上乗せ）、luck は T-805（運のある能力の当たり外れ）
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
      // T-729（docs/api.md 12.11）：ここまでの平均は、歌った分の点の平均（view の show.avg は下の項目）
      points.push(...e.curve.map((p) => p.us));
      assert.equal(e.avgAfter, Math.round((points.reduce((a, x) => a + x, 0) / points.length) * 10) / 10);
      assert.equal(e.boost, Dopa.show.actBoost(s)(singerOf(s, s.order[i]), i, n), '1組ごとの上乗せ（つなぎ口 actBoost。T-805。中身は lineup-t805.test.mjs）');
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
    // T-806 から、目標に届いた年は引き直し券（ticketsChanged）が続く
    assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed', 'yearJudged'].concat(r.state.judged.met ? ['ticketsChanged'] : []));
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

// T-729（docs/api.md 12.11。H-079 (3)）。forecast-t729.test.mjs の (7) から移した（中身は同じ）
test('view の show.avg：はじめの組の前は null、歌うたびに performed の avgAfter と同じ、最後は結果の平均と同じ', () => {
  const avgOf = (curve) => Math.round((curve.reduce((a, p) => a + p.us, 0) / curve.length) * 10) / 10; // 自局のここまでの平均（小数1桁）
  for (const seed of [47, 48, 49]) {
    let s = toPhase('show', seed);
    const n = s.show.total;
    assert.equal(U.view(s).show.avg, null, `シード${seed}：歌う前`);
    const curve = [];
    for (let i = 0; i < n; i += 1) {
      const r = U.apply(s, { type: 'perform' });
      const p = r.events.find((e) => e.type === 'performed');
      curve.push(...p.curve);
      s = r.state;
      const v = U.view(s).show;
      assert.equal(p.avgAfter, avgOf(curve), `シード${seed}・${i + 1}組目の avgAfter`);
      assert.equal(v.avg, p.avgAfter, `シード${seed}・${i + 1}組目の view の avg`);
      assert.equal(avgOf(v.curve), v.avg, 'view の点の平均とも同じ');
    }
    const ended = U.apply(s, { type: 'proceed' }).state;
    assert.equal(ended.phase, 'result');
    assert.equal(U.view(s).show.avg, U.view(ended).result.avgRating, `シード${seed}：全組のあとの平均は結果の平均と同じ`);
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
  const base = singerOf(s, s.order[0]); // T-805：能力は出来の確率を変えない（lineup-t805.test.mjs）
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
test('出来の確率：どの企画でも変わらない', () => {
  const s = toPhase('show', 22);
  const singer = singerOf(s, s.order[0]); // 先頭で歌う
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
  const s = bare(toPhase('show', 29));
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
  const s = bare(toPhase('show', 29));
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
  const flatEngine = (lateGain) => {
    const D = engineWith((c) => {
      quiet(c);
      for (const g of c.grades) g.prob = g.key === 'normal' ? 1 : 0;
      c.show.base.rise = 0;
      c.show.grade.decay = 0;
      if (lateGain !== undefined) c.show.singer.lateGain = lateGain;
    });
    D.show.actBoost = () => () => 0; // 1組ごとの上乗せ（T-805。場所で変わる）は除いて、lateGain だけを見る
    return D.engine;
  };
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

const RATING_RULE = { kind: 'rating', value: 1.5 };
const GENS_RULE = { kind: 'gens', value: 2.5, gens: ['g50', 'g60', 'g70'] };
test('決まり rating は全部の点に乗る。gens はその世代の数字に乗る（どちらも取りこぼしの係数の前。いまの表にはないので、足場の司会に持たせる）', () => {
  const s = toPhase('show', 35);
  const E = engineWith((c) => {
    quiet(c);
    for (const g of c.grades) g.prob = g.key === 'normal' ? 1 : 0;
    const rules = (id, r) => (c.plan.hosts.find((h) => h.id === id).rules = [r]);
    rules('big', RATING_RULE);
    rules('actress', GENS_RULE);
  }).engine;
  const host = (id) => runShow(E, withChoices(s, null, id)).performed;
  const big = host('big');
  const ana = host('ana');
  ana.forEach((e, i) => e.curve.forEach((p, k) => assert.ok(near(big[i].curve[k].us - p.us, RATING_RULE.value * sf(s), 0.11))));
  // 世代に強い司会（T-721。前の期待：テーマ）：その世代の数字に value を足す（自局の数字は世代の重みの分だけ上がる）
  const w = GENS_RULE.gens.reduce((a, g) => a + GENS_RULE.value * config.show.generationWeights[g], 0);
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
// 乱数の順（本番に入るときは引かない。perform は1つ）
// ---------------------------------------------------------------------------

test('乱数の順：本番に入るときは乱数を引かない（勝手に起きるものと勢い・人気の抽選も止めたエンジンで、抽選の draw のほかは、年の始めから本番まで state.rng が変わらない）', () => {
  const Z = engineWith((c) => {
    quiet(c);
    c.ambient.prob = 0;
  }).engine;
  for (const seed of [45, 46]) {
    let s = Z.create({ seed });
    let shows = 0;
    s = play(Z, s, {
      stop: (x) => x.phase === 'show',
      onStep: (b, a, r) => {
        if (r.events.some((e) => e.type === 'showStarted')) shows += 1;
        assert.equal(r.state.rng === b.rng, a.type !== 'draw', `${b.phase} ${a.type}`);
      },
    });
    assert.equal(shows, 1);
    assert.equal(s.phase, 'show');
    // perform は1つだけ引く
    const r = Z.apply(s, { type: 'perform' });
    const x = Dopa.rng.create(s.rng);
    x.next();
    assert.equal(r.state.rng, x.save());
  }
});

// ---------------------------------------------------------------------------
// C6・C7：show について、純粋・同じシードで同じ・actions は断られない・出せない操作は rejected
// ---------------------------------------------------------------------------

test('C6・C7：show で、出せる操作はどれも断られず、apply は state を書き換えず、JSON で往復でき、同じ操作なら同じ結果。view・actions は乱数を引かない', () => {
  let count = 0;
  for (const E of [U, QUIET.engine]) {
    for (let seed = 1; seed <= 10; seed += 1) {
      const rand = lcg(seed * 977 + 3);
      let s = E.create({ seed });
      for (let i = 0; i < 6000 && s.year === 1; i += 1) {
        const acts = E.actions(s);
        assert.ok(acts.length >= 1);
        const a = s.phase === 'year' ? acts[0] : acts[Math.floor(rand() * acts.length)];
        const json = JSON.stringify(s);
        const r = E.apply(s, a);
        if (s.phase === 'show') {
          count += 1;
          assert.equal(JSON.stringify(s), json, 'apply が state を書き換えた');
          for (const x of acts) assert.notEqual(E.apply(s, x).events[0].type, 'rejected', `${s.phase} ${JSON.stringify(x)}`);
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
  assert.ok(count > 100, `${count}`);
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

test('C7：show で出せない操作は rejected（例外を投げない）', () => {
  const show = toPhase('show', 47);
  let done = show;
  while (done.show.index < done.show.total) done = U.apply(done, { type: 'perform' }).state;
  const cases = [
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
  assert.equal(U.apply(toPhase('year', 47), { type: 'perform' }).events[0].type, 'rejected');
});

// ===========================================================================
// T-117：視聴率の式の変更（D-024 世代の取りこぼし・D-026 年ごとに強さの変わる他局。企画書4節、docs/api.md 9.5節の「視聴率の式の変更」）。
// 期待する決まりは docs/backlog.md の T-117 の完了条件 1〜6・10 から写す。数値は config の仮の値なので、決まり（向き・何で決まるか）を見る
// ===========================================================================

const GENS = config.generations.length;

// 出来を「普通」に決め、勝手に起きるものを止めたエンジン。shortfall の strength・floor だけを替えられる
// 1組ごとの上乗せ（係数の外。T-805）も止める
function normalEngine(strength, floor) {
  const D = engineWith((c) => {
    quiet(c);
    for (const g of c.grades) g.prob = g.key === 'normal' ? 1 : 0;
    c.plan.bonus = { air: 0, repeat: 0 }; // T-722：空気の上乗せ（係数の外）と裏番組も止める
    for (const r of c.show.rivals) r.ura.drain = 0;
    if (strength !== undefined) c.show.shortfall.strength = strength;
    if (floor !== undefined) c.show.shortfall.floor = floor;
  });
  D.show.actBoost = () => () => 0;
  D.lineup.programItems = () => [];
  return D;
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

test('取りこぼし (d)：本番の係数は、本番に出る曲順の歌手から決まる（曲順から外した歌手は数えない）', () => {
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

// 先頭の操作で進め、年ごとの他局の数字（curve の r1〜r3 と showEnded.rivalAvg）を集める
function rivalsByYear(seed, change, maxYear) {
  const out = {};
  let s = patched(U.create({ seed }), change);
  for (let i = 0; i < 40000 && s.phase !== 'ending' && !(s.phase === 'result' && s.year >= maxYear); i += 1) {
    const year = s.year;
    const r = U.apply(s, U.actions(s)[0]);
    for (const e of r.events) {
      if (e.type === 'performed') (out[year] = out[year] || { curve: [], us: [], avg: null }).curve.push(...plain(e.curve).map((p) => [p.minute, p.r1, p.r2, p.r3]));
      if (e.type === 'performed') out[year].us.push(...e.curve.map((p) => p.us));
      if (e.type === 'showEnded') out[year].avg = plain(e.rivalAvg);
    }
    s = r.state;
  }
  return out;
}

// T-802b：前は2つの AI（balanced と popular）で遊び方を変えていた。いまは操作に選ぶものがなく2つの歩き方が同じになるので、
// 1年の途中の乱数・企画と司会・曲順を替えて、違う進み方を作る（見ていることは同じ）
test('他局 (a)：同じシードなら、違う進み方（途中の乱数・企画と司会・曲順）でも、同じ年の他局の数字（curve の r1〜r3・rivalAvg）が同じ', () => {
  for (const seed of [3, 7]) {
    const a = rivalsByYear(seed, () => {}, 2);
    const b = rivalsByYear(seed, (x) => {
      x.rng = (x.rng + 12345) >>> 0;
      x.choices = Object.assign({}, x.choices, { theme: 'heisei', host: 'big' });
      x.cast.reverse();
    }, 2);
    assert.notDeepEqual(b[1].us, a[1].us, '進み方は違う（自局の数字が違う）');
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
  const y = (year, rivalTop) => ({ year, dropout: false, decidedAtLast: false, avgRating: 30, target: 30, met: true, rivalTop, rivalDiff: 30 - rivalTop, rank: 'B', seconds: 100 });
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
