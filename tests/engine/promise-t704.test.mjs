// 声がけの約束（動かす・外す・機嫌・翌年）と急上昇（エンジン）のテスト（T-704。企画書16.3・16.4・16.7、D-074 (b7)(b8)・D-075 H1・D-076 (2)・
// D-077 (2)・D-078 (4)、docs/api.md 12.3、docs/backlog.md「T-704 の完了条件」）。期待する決まりは企画書の文から写す。率・幅は仮の値なので config から読む。
// (1) 動かす　(2) 機嫌　(3) 外す　(4) 翌年　(5) 破ったことにしないとき　(6) 急上昇　(7) イベント枠の印・枠の一言　(8) 純粋・乱数　(9) 保存　(10) 今年の話題（企画書16.4。D-079）

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { withSpins, toRound } = require('../helpers/booking.js');
const { withPlan } = require('../helpers/plan.js'); // T-721（企画書16.9）
const { loadEngine, noBinds } = require('../helpers/engine.js');
const { cardOf, cardsOf, deal, withCard } = require('../helpers/offer.js'); // T-717：頼めるのは札の歌手だけ（企画書16.8）
const M6 = require('./fixtures/m6-save.json');
const T703 = require('./fixtures/t703-save.json'); // T-703 の版（1a69643）で書いた保存（声がけあり・grudges なし。seed 3 の1年目と balanced の3年目の始め）
const T704 = require('./fixtures/t704-save.json'); // T-704 の1回目の版（a24d1bd）で書いた保存（grudges あり・surged なし。同じく seed 3 の1年目と3年目の始め）

const Dopa = loadEngine();
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10) / 10 + 0;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const NEED = config.cast.perTeam * 2;
const MOVE = config.booking.move;
const RELEASE = config.booking.release;
const SURGE = config.momentumKinds.find((k) => k.key === 'surge');

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
function quiet(c) {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
  c.trouble.light.prob = 0;
  c.trouble.heavy.dayCap = 0;
  c.trouble.suspension.rate = 0; // T-706：活動自粛も止める
  noBinds(c); // T-708：会社の縛りもない（actions の先頭で歩くと、指名を出す会社と契約するようになった）
}
const surgeOf = (c) => c.momentumKinds.find((k) => k.key === 'surge');
const QUIET = engineWith(quiet); // 勝手に起きるもの（ニュース・急な話・トラブル）なし
const CALM = engineWith((c) => (quiet(c), (surgeOf(c).weight = 0))); // 急上昇もなし
const STORM = engineWith((c) => (quiet(c), (c.ambient.prob = 0.5), (surgeOf(c).weight = 1e6))); // 声がけ会議のあとの上下はほぼ全部急上昇
const E = QUIET.engine;

const step = (X, s, a) => {
  const r = X.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)} ${JSON.stringify(r.events[0])}`);
  return r;
};
function run(X, state, stop, onStep) {
  let s = state;
  for (let i = 0; i < 20000 && !stop(s); i += 1) {
    const a = X.actions(s)[0];
    const r = step(X, s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  assert.ok(stop(s), `${s.phase} で止まらない`);
  return s;
}
const toPhase = (X, seed, phase) => run(X, X.create({ seed }), (s) => s.phase === phase);
const singerOf = (s, id) => s.singers.find((x) => x.id === id);
const linesOf = (X, s, key) => plain(X.view(s).budget.lines.filter((x) => x.key === key));
const slotAt = (key, n) => Dopa.show.slotIndex(key, n);

// ---------------------------------------------------------------------------
// (1) 動かす（企画書16.3「枠を動かす → 調整費がかかり、その歌手の機嫌が下がる」・16.4「決める前に見せる」）
// ---------------------------------------------------------------------------

test('(1) 約束を守れば0：最初の曲順のまま確定すると、調整費・機嫌の下がり・bookingMoved はない。声がけの枠でない2つの位置どうしを入れ替えても同じ', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let s = toPhase(E, seed, 'order');
    assert.ok(s.bookings.length > 0);
    const free = s.order.map((id, i) => i).filter((i) => !s.bookings.some((b) => b.singerId === s.order[i]));
    if (free.length >= 2) s = step(E, s, { type: 'swap', a: free[0], b: free[1] }).state;
    const v = E.view(s);
    assert.deepEqual([plain(v.order.adjust), v.order.adjustCost, v.order.leftAfterAdjust], [[], 0, v.budget.left]);
    const r = step(E, s, { type: 'proceed' });
    assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed']);
    assert.equal(r.events[0].delta, 0);
    assert.equal(E.view(r.state).budget.left, v.budget.left);
    assert.deepEqual(plain(r.state.bookings), plain(s.bookings));
  }
});

test('(1) 動かした歌手ごとに 調整費 ＝ fixed ＋ 残り × restRate。見込み（adjust・adjustCost・leftAfterAdjust）は確定の結果と同じ額。判定は確定の1回だけで、戻せばかからない', () => {
  let checked = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s0 = toPhase(E, seed, 'order');
    const n = s0.order.length;
    for (const [a, b] of [[n - 1, 2], [n - 2, n - 1], [0, 4], [2, 4]]) {
      const s = step(E, s0, { type: 'swap', a: Math.min(a, b), b: Math.max(a, b) }).state;
      assert.equal(E.view(s).budget.left, E.view(s0).budget.left, 'swap のたびには払わない');
      const want = plain(s.bookings)
        .filter((x) => s.order.indexOf(x.singerId) !== slotAt(x.slot, n))
        .map((x) => ({ singerId: x.singerId, slot: x.slot, cost: r1(MOVE.fixed + x.rest * MOVE.restRate), mood: -1 }));
      const total = r1(want.reduce((q, x) => q + x.cost, 0));
      const v = E.view(s);
      assert.deepEqual(plain(v.order.adjust), want);
      assert.equal(v.order.adjustCost, total);
      const r = step(E, s, { type: 'proceed' });
      const after = E.view(r.state).budget;
      assert.equal(after.left, v.order.leftAfterAdjust);
      assert.equal(after.left, r1(v.budget.left - total));
      const close = r.events.find((e) => e.type === 'eventClosed');
      assert.equal(close.delta + 0, -total + 0);
      if (!want.length) continue;
      assert.deepEqual(plain(r.events[0]), { type: 'bookingMoved', moves: want, cost: total });
      assert.deepEqual(linesOf(E, r.state, 'adjust'), want.map((x) => ({ key: 'adjust', label: `調整費（${singerOf(s, x.singerId).name}）`, value: -x.cost, singerId: x.singerId }))); // singerId は T-707
      assert.ok(close.summary.includes(`調整費 ${total}億円`), close.summary);
      for (const x of r.state.bookings) {
        const was = s.bookings.find((y) => y.singerId === x.singerId);
        const moved = want.some((y) => y.singerId === x.singerId);
        assert.deepEqual(plain(x), { ...plain(was), moved, mood: moved ? -1 : 0 });
      }
      const back = step(E, s, { type: 'swap', a: Math.min(a, b), b: Math.max(a, b) }).state;
      assert.deepEqual(plain(E.view(back).order.adjust), [], '元に戻せばかからない');
      checked += want.length;
    }
  }
  assert.ok(checked >= 20, `動かした歌手 ${checked}`);
});

test('(1) 調整費で残りが0を割れば、曲順のすぐあとにケチ進行（見込みの leftAfterAdjust も負）。機嫌の下がりは見込みの視聴率の計算にも入る', () => {
  const s = plain(toPhase(E, 2, 'order'));
  s.money.meeting = r1(s.money.meeting - E.view(s).budget.left);
  const n = s.order.length;
  const t = step(E, s, { type: 'swap', a: 2, b: n - 1 }).state;
  assert.ok(E.view(t).order.leftAfterAdjust < 0);
  const r = step(E, t, { type: 'proceed' });
  assert.equal(r.state.phase, 'cut');
  assert.equal(E.view(r.state).budget.left, E.view(t).order.leftAfterAdjust);
  // orderView の outlook は、確定したあとの state の見込みと同じ
  assert.deepEqual(plain(E.view(t).order.outlook), plain(QUIET.show.outlook(r.state)));
  assert.ok(QUIET.show.expectedAvg(r.state) < QUIET.show.expectedAvg(t), '機嫌が下がったぶん、見込みの平均が低い');
});

// ---------------------------------------------------------------------------
// (2) 機嫌（企画書16.3「本番の出来が下振れしやすい」）
// ---------------------------------------------------------------------------

test('(2) 機嫌：伝説の名演〜普通の確率を moodGrade × |機嫌| の割合だけ1つ下の出来へ寄せる（合計は1）。機嫌が0なら同じ。ほかの歌手は変わらない', () => {
  const order = config.grades.map((g) => g.key);
  for (const seed of [1, 2, 3, 4]) {
    const s = toPhase(E, seed, 'order');
    for (const b of s.bookings) {
      const singer = singerOf(s, b.singerId);
      if (singer.trait === 'erratic') continue; // ムラがあるは最後に両端を広げるので、下の式だけでは合わない（次のテストで向きを見る）
      const base = QUIET.show.gradeProbs(s, singer).map((p) => p.prob);
      for (const mood of [-1, -2]) {
        const x = plain(s);
        x.bookings.find((y) => y.singerId === b.singerId).mood = mood;
        const got = QUIET.show.gradeProbs(x, singerOf(x, b.singerId));
        assert.deepEqual(plain(got.map((p) => p.key)), order);
        const v = MOVE.moodGrade * -mood;
        got.forEach((p, i) => {
          const want = base[i] * (i > 0 ? 1 - v : 1) + (i + 1 < base.length ? base[i + 1] * v : 0);
          assert.ok(near(p.prob, want), `${p.key} ${p.prob} ${want}`);
        });
        assert.ok(near(got.reduce((q, p) => q + p.prob, 0), 1));
        const other = s.singers.find((y) => y.id !== b.singerId);
        assert.deepEqual(plain(QUIET.show.gradeProbs(x, other)), plain(QUIET.show.gradeProbs(s, other)));
      }
    }
  }
});

test('(2) ムラがある歌手でも、機嫌が下がると出来の期待値は下がる（持ち味・テーマ・イベント枠の寄せと重ねて効く）', () => {
  const value = config.show.grade.value;
  const mean = (s, id) => QUIET.show.gradeProbs(s, singerOf(s, id)).reduce((a, p) => a + p.prob * value[p.key], 0);
  const seen = new Set();
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = toPhase(E, seed, 'order');
    for (const b of s.bookings) {
      const x = plain(s);
      x.bookings.find((y) => y.singerId === b.singerId).mood = -1;
      assert.ok(mean(x, b.singerId) < mean(s, b.singerId));
      seen.add(singerOf(s, b.singerId).trait);
    }
  }
  assert.ok(seen.size >= 5, [...seen].join(','));
});

// ---------------------------------------------------------------------------
// (3) 外す（企画書16.3「外す → 違約金（残りの払いの一部）」・16.7「外せるのは打診の画面だけ」）
// ---------------------------------------------------------------------------

test('(3) 外す：違約金 ＝ 残り × rate。声がけ料は戻らず、残りの行は外れる。見込み（offer.booked[].release。T-717）は結果と同じ額。出場者から外れ、空いた枠は打診で埋められる', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s = toPhase(E, seed, 'offer');
    const n = s.bookings.length;
    for (const b of s.bookings) {
      const v = E.view(s);
      const row = v.offer.booked.find((x) => x.singerId === b.singerId);
      const penalty = r1(b.rest * RELEASE.rate);
      const left = r1(v.budget.left + b.rest - penalty);
      assert.equal(row.slot, b.slot);
      assert.deepEqual(plain(row.release), { penalty, leftAfter: left, breaks: [], leftAfterBreaks: left }); // T-707：縛りの見込みは breaks-t707.test.mjs
      const r = step(E, s, { type: 'releaseBooking', singerId: b.singerId });
      const name = singerOf(s, b.singerId).name;
      assert.deepEqual(plain(r.events.map((e) => e.type)), ['bookingReleased', 'fed']);
      assert.deepEqual(plain(r.events[0]), { type: 'bookingReleased', singerId: b.singerId, slot: b.slot, penalty, delta: r1(b.rest - penalty) });
      const item = r.events[1].items[0];
      assert.equal(item.kind, 'money');
      assert.equal(item.delta, r1(b.rest - penalty));
      assert.ok(item.text.includes(name) && item.text.includes(`違約金 ${penalty}億円`), item.text);
      const w = E.view(r.state);
      assert.equal(r.state.phase, 'offer');
      assert.equal(w.budget.left, left);
      assert.ok(linesOf(E, r.state, 'booking').some((x) => x.label.includes(name)), '声がけ料は戻らない');
      assert.ok(!linesOf(E, r.state, 'bookingRest').some((x) => x.label.includes(name)), '残りは払わない');
      assert.deepEqual(linesOf(E, r.state, 'bookingPenalty'), [{ key: 'bookingPenalty', label: `違約金（${name}）`, value: -penalty, singerId: b.singerId }]);
      assert.equal(w.offer.count, n - 1);
      assert.ok(!r.state.bookings.some((x) => x.singerId === b.singerId) && !r.state.cast.some((x) => x.id === b.singerId));
      assert.deepEqual(plain(r.state.grudges), [{ singerId: b.singerId, year: 1 }]);
      // 今年はもう頼めない。ほかの歌手で埋めて進める
      // T-717（前：rows に declined・released で残る）：booked からも札からも消え、空いた枠の行が曲順の位置に増える
      assert.ok(!w.offer.booked.some((x) => x.singerId === b.singerId) && !cardOf(w, b.singerId));
      assert.deepEqual([w.offer.rows.length, w.offer.rows.find((x) => x.key === b.slot).filledBy], [v.offer.rows.length + 1, null]);
      const at = w.offer.rows.map((x) => QUIET.show.placeIndex(x.key, NEED));
      assert.deepEqual(plain(at), plain(at).sort((x, y) => x - y));
      assert.ok(!E.actions(r.state).some((a) => a.singerId === b.singerId));
      assert.equal(E.apply(r.state, { type: 'releaseBooking', singerId: b.singerId }).events[0].type, 'rejected');
      const full = step(E, r.state, { type: 'autoOffer' }).state;
      assert.equal(full.cast.length, NEED);
      assert.ok(!full.cast.some((c) => c.id === b.singerId));
    }
  }
});

test('(3) 外せるのは打診の画面だけ：ほかの phase では releaseBooking が出ない。声がけしていない歌手は外せない。操作はいちばん後ろに出る（先頭は変わらない）', () => {
  let offers = 0;
  for (const seed of [1, 2, 3]) {
    run(E, E.create({ seed }), (s) => s.phase === 'result', (s) => {
      const acts = E.actions(s);
      const rel = acts.filter((a) => a.type === 'releaseBooking');
      if (s.phase !== 'offer') {
        assert.equal(rel.length, 0, s.phase);
        if (s.bookings.length) assert.equal(E.apply(s, { type: 'releaseBooking', singerId: s.bookings[0].singerId }).events[0].type, 'rejected');
        return;
      }
      offers += 1;
      assert.deepEqual(plain(rel.map((a) => a.singerId)), plain(s.bookings.map((b) => b.singerId)));
      assert.deepEqual(plain(acts.slice(-rel.length)), plain(rel));
      assert.ok(['autoOffer', 'proceed'].includes(acts[0].type));
      const other = s.singers.find((x) => !s.bookings.some((b) => b.singerId === x.id));
      assert.equal(E.apply(s, { type: 'releaseBooking', singerId: other.id }).events[0].type, 'rejected');
    });
  }
  assert.ok(offers >= 6);
});

test('(3) 空いた枠がないとき（出場者がそろったあと）も外せて、その枠に打診できる（企画書16.4）', () => {
  const s = step(E, toPhase(E, 4, 'offer'), { type: 'autoOffer' }).state;
  assert.equal(s.cast.length, NEED);
  assert.ok(!E.actions(s).some((a) => a.type === 'offer'), '足場：そろったあとは打診できない');
  const r = step(E, s, { type: 'releaseBooking', singerId: s.bookings[0].singerId }).state;
  assert.ok(E.actions(r).some((a) => a.type === 'offer'));
  assert.equal(E.view(r).notice, null, 'また選ぶ画面に戻る');
});

test('(3) 頼める歌手が残りの枠と同じ数まで減ったら外せない（どんな並びでも出場者がそろう決まりを守る）', () => {
  let s = plain(toPhase(E, 1, 'offer'));
  const free = QUIET.casting.available(s).map((x) => x.id);
  const need = NEED - s.cast.length;
  s.offers.declined = free.slice(need); // 頼める歌手 ＝ 残りの枠
  s = deal(QUIET, s);
  assert.equal(QUIET.casting.slack(s), 0);
  assert.ok(!E.actions(s).some((a) => a.type === 'releaseBooking'));
  assert.ok(E.view(s).offer.booked.every((x) => x.release === null));
  s.offers.declined = free.slice(need + 1);
  s = deal(QUIET, s);
  const rel = E.actions(s).find((a) => a.type === 'releaseBooking');
  s = step(E, s, rel).state;
  assert.equal(step(E, s, { type: 'autoOffer' }).state.cast.length, NEED);
});

// ---------------------------------------------------------------------------
// (4) 翌年（企画書16.3・16.7。D-074 (b7)）
// ---------------------------------------------------------------------------

// 1年目の打診で who 組を外し、更迭されない形で次の年へ進める
function nextYearOf(X, s) {
  let x = run(X, s, (q) => q.phase === 'result');
  if (x.judged.verdict === 'fired') {
    x = plain(x);
    x.judged.verdict = 'warned';
    x.missStreak = 1;
  }
  return step(X, x, { type: 'nextYear' }).state;
}

test('(4) 外した歌手は、翌年は声がけで選べず（理由つき。おすすめにも入らない）、打診は断りやすい（理由の行）。その次の年は元どおり', () => {
  let seen = 0;
  let refused = 0;
  let raised = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = toPhase(E, seed, 'offer');
    const ids = plain(s.bookings).slice(0, 2).map((b) => b.singerId);
    for (const id of ids) s = step(E, s, { type: 'releaseBooking', singerId: id }).state;
    s = nextYearOf(E, s);
    const here = ids.filter((id) => singerOf(s, id));
    assert.deepEqual(plain(s.grudges), here.map((id) => ({ singerId: id, year: 1 })));
    // T-716（企画書16.8）：候補に出ない（前の期待：一覧に出るが、理由つきで選べない）。T-734：5月・8月・9月の3回とも
    for (const [round, n] of [['booking', 9], ['summer', 3], ['trend', 3]]) {
      s = toRound(E, s, round);
      const v = E.view(s).booking;
      const cards = v.rows.flatMap((r) => r.cards.map((c) => c.singerId));
      assert.ok(cards.length === n && !cards.some((id) => here.includes(id)) && !Object.values(v.recommended.picks).flat().some((id) => here.includes(id)), `seed ${seed} ${round}`);
      for (const id of here) assert.equal(E.apply(s, { type: 'toggleCandidate', singerId: id }).events[0].type, 'rejected');
    }
    s = run(E, s, (x) => x.phase === 'offer');
    for (const id of here) {
      const asked = withCard(QUIET, s, id); // T-717：札にいなければ入れて見る
      const ref = cardOf(E.view(asked), id).refusal.standard;
      const line = ref.reasons.find((x) => x.text === config.offer.texts.grudge);
      assert.deepEqual(plain(line), { text: '去年、約束を破られた', delta: RELEASE.refusal });
      const calm = Object.assign(plain(asked), { grudges: [] });
      const base = cardOf(E.view(calm), id).refusal.standard;
      // T-707（足場）：前の年の条件の差し引きがなくなって2年目の展開が変わり、もとから断る確率が上限の歌手（引退を宣言した人など）が入った。上限なら上限のまま
      const max = config.offer.refusal.range[1];
      assert.ok(base.p === max ? ref.p === max : ref.p > base.p, `${ref.p} > ${base.p}`);
      if (base.p < max) raised += 1;
      assert.equal(ref.reasons.length, base.reasons.length + 1);
      refused += 1;
    }
    assert.ok(cardsOf(E.view(s)).every((x) => here.includes(x.singerId) || !x.refusal.standard.reasons.some((q) => q.text === config.offer.texts.grudge)));
    s = nextYearOf(E, s);
    assert.deepEqual(plain(s.grudges), [], 'その次の年には残らない');
    s = run(E, s, (x) => x.phase === 'booking');
    assert.ok(s.singers.every((x) => !Dopa.booking.holdsGrudge(s, x.id)), 'その次の年は、また候補に出られる');
    seen += here.length;
  }
  assert.ok(seen >= 12 && refused === seen && raised >= 12, `${seen} ${raised}`);
});

// ---------------------------------------------------------------------------
// (5) 破ったことにしないとき（企画書16.5・16.7。docs/api.md 12.3）
// ---------------------------------------------------------------------------

for (const [name, key] of [['打診のあと（発表の前）', 'offer'], ['発表のあと', 'announce']]) {
  test(`(5) 降板で枠が詰まっても（${name}）、動かした・外したことにしない：調整費・違約金・機嫌の下がり・grudges がない。詰めたあとの曲順でも声がけした歌手は自分の枠にいる`, () => {
    const HEAVY = engineWith((c) => {
      quiet(c);
      Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 1, maxPerYear: 2 });
    }).engine;
    let gone = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      for (const how of ['shrink', 'substitute']) {
        let s = run(E, E.create({ seed }), (x) => x.done.includes(key) && x.phase === 'year');
        const booked = s.bookings.map((b) => b.singerId);
        s = run({ actions: (x) => (x.phase === 'trouble' ? HEAVY.actions(x).filter((a) => a.type === how) : HEAVY.actions(x)), apply: HEAVY.apply }, s, (x) => x.phase === 'order');
        const out = s.dropouts.map((d) => d.singerId);
        assert.equal(out.length, 2);
        if (how === 'shrink') assert.equal(s.order.length, NEED - 2);
        gone += out.filter((id) => booked.includes(id)).length;
        assert.deepEqual(plain(E.view(s).order.adjust), []);
        for (const b of s.bookings) assert.equal(s.order.indexOf(b.singerId), slotAt(b.slot, s.order.length));
        const r = step(E, s, { type: 'proceed' });
        assert.ok(!r.events.some((e) => e.type === 'bookingMoved'));
        assert.ok(r.state.bookings.every((b) => b.mood === 0 && !b.moved));
        assert.deepEqual([linesOf(E, r.state, 'adjust'), linesOf(E, r.state, 'bookingPenalty'), plain(r.state.grudges)], [[], [], []]);
      }
    }
    assert.ok(gone >= 6, `声がけした歌手の降板 ${gone}`);
  });
}

test('(5) 曲順のあとの降板で位置がずれても、調整費も機嫌の下がりも増えない（判定は曲順の確定の1回だけ）', () => {
  const HEAVY = engineWith((c) => {
    quiet(c);
    Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 1, maxPerYear: 2 });
  }).engine;
  let shifted = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s = run(E, E.create({ seed }), (x) => x.done.includes('order') && x.phase === 'year');
    const end = run(HEAVY, s, (x) => x.phase === 'result');
    const n = end.order.length;
    shifted += end.bookings.filter((b) => end.order.indexOf(b.singerId) !== slotAt(b.slot, n)).length;
    assert.ok(end.bookings.every((b) => b.mood === 0 && !b.moved));
    assert.deepEqual(linesOf(E, end, 'adjust'), []);
  }
  assert.ok(shifted > 0, '足場：位置がずれた歌手がいる');
});

test('(5) 2つの AI は自分から約束を破らない（企画書16.7。balanced・popular の各20プレイ）。枠が動くのは、引退を宣言した歌手に大トリを譲った年だけ（16.5 のしわ寄せ。T-705）', () => {
  for (const policy of ['balanced', 'popular']) {
    const rows = Dopa.sim.many({ n: 20, policy });
    const st = Dopa.sim.stats(rows);
    assert.deepEqual([st.releasedYearRate, st.unfinished], [0, 0]);
    // T-705（docs/api.md 12.7）：前の期待は、動かした年も 0。引退を宣言した歌手を打診で呼んだ年は、大トリの1組だけが動く
    for (const y of rows.flatMap((r) => plain(r.yearRows))) assert.ok(y.bookingsMoved === 0 || (y.lastStagesInvited > 0 && y.bookingsMoved === 1), JSON.stringify(y));
    assert.ok(st.surgeMean > 0);
  }
  // 引退宣言のないエンジンでは、どの年も動かさない
  const NONE = engineWith((c) => (c.growth.farewell.announce.rate = 0));
  for (const policy of ['balanced', 'popular']) assert.equal(NONE.sim.stats(NONE.sim.many({ n: 20, policy })).movedYearRate, 0);
});

// ---------------------------------------------------------------------------
// (6) 急上昇（企画書16.4・16.7。D-075 H1・D-076 (2)）
// ---------------------------------------------------------------------------

test('(6) 急上昇は声がけ会議のあと（5月27日から）だけ。人気と勢いの両方が config の幅で上がり（上限で止まる）、履歴に1行、surged に相場の前と後', () => {
  const X = STORM.engine;
  const range = config.singer.statRange;
  const from = Dopa.calendar.dayIndex({ month: 5, day: 27 });
  let n = 0;
  const who = { booked: 0, free: 0, cast: 0 };
  for (let seed = 1; seed <= 8; seed += 1) {
    run(X, X.create({ seed }), (s) => s.phase === 'result', (before, a, r) => {
      const surges = r.events.filter((e) => e.type === 'surged');
      const moves = r.events.filter((e) => e.type === 'momentum' && e.kind === 'surge');
      if (!surges.length) {
        assert.equal(moves.length, 0);
        return;
      }
      const fed = r.events.find((e) => e.type === 'fed').items.filter((x) => x.text.includes('人気急上昇'));
      assert.equal(fed.length, surges.length);
      let k = 0;
      const now = {}; // その歩みの中の直前の値（同じ歌手に続けて起きることがある）
      surges.forEach((e, i) => {
        const s = singerOf(before, e.singerId);
        const w = (now[e.singerId] = now[e.singerId] || { popularity: s.popularity, buzz: s.buzz, fee: s.fee });
        assert.ok(e.day >= from, `${e.day}`);
        assert.equal(fed[i].day, e.day);
        assert.equal(fed[i].kind, 'singer');
        assert.ok(fed[i].text.includes(s.name));
        for (const field of ['popularity', 'buzz']) {
          const m = moves[k];
          if (!m || m.singerId !== e.singerId || m.field !== field) {
            assert.equal(w[field], range[field][1], '動かないのは上限にいるときだけ');
            continue;
          }
          k += 1;
          assert.equal(m.before, w[field]);
          const up = m.after - m.before;
          assert.ok(up <= SURGE.deltas[field][1] && (up >= SURGE.deltas[field][0] || m.after === range[field][1]), `${field} ＋${up}`);
          assert.ok(fed[i].text.includes(`${config.ambient.fieldLabels[field]} ${m.before}→${m.after}`), fed[i].text);
          w[field] = m.after;
        }
        // 相場：上がったあとの人気・話題性から、生まれの式（個人差・持ち味こみ）で決め直す。上がるだけ
        const want = Math.max(w.fee, STORM.singers.feeAt(w.popularity, w.buzz, STORM.singers.tierOf(s.appearances), s.feeJitter, s.trait));
        assert.deepEqual(plain(e.fee), { before: w.fee, after: want });
        w.fee = want;
        const booked = before.bookings.some((b) => b.singerId === s.id);
        assert.equal(e.booked, booked);
        assert.equal(fed[i].text.includes('約束の額のまま'), booked);
        who[booked ? 'booked' : before.cast.some((c) => c.id === s.id) ? 'cast' : 'free'] += 1;
        n += 1;
      });
      assert.equal(k, moves.length);
      for (const id of Object.keys(now)) assert.equal(singerOf(r.state, id).fee, now[id].fee);
    });
  }
  assert.ok(n > 100 && who.booked > 10 && who.free > 10 && who.cast > 0, JSON.stringify({ n, who }));
});

test('(6) 相場は上がるだけ：決め直した額がいまの相場より低ければ、いまのまま。ふつうの勢い・人気の上下では相場は動かない（D-043）', () => {
  const s = STORM.singers.fromSeed(1).singers;
  const high = config.singer.fee.range[1];
  for (let seed = 1; seed <= 400; seed += 1) {
    const list = plain(s).map((x) => Object.assign(x, { fee: high }));
    const r = STORM.calendar.rollAmbient(STORM.rng.create(seed), list, 100, { surge: true });
    if (r.surge) assert.deepEqual(plain(r.surge.fee), { before: high, after: high });
    assert.ok(list.every((x) => x.fee === high));
  }
  let moved = 0;
  for (const seed of [1, 2, 3]) {
    const start = CALM.engine.create({ seed });
    const end = run(CALM.engine, start, (x) => x.phase === 'result', (b, a, r) => (moved += r.events.filter((e) => e.type === 'momentum').length));
    for (const x of end.singers) assert.equal(x.fee, singerOf(start, x.id).fee);
  }
  assert.ok(moved > 0);
});

test('(6) 早く声をかけた得：声がけ済みの歌手が急上昇しても、発表で払う残りは約束の額のまま。打診で決まったギャラも決まった額のまま', () => {
  const X = STORM.engine;
  let booked = 0;
  let cast = 0;
  for (let seed = 1; seed <= 24; seed += 1) { // T-734：6 → 24（打診から発表までが約35日短くなり、そのあいだの急上昇が減った）
    // T-734：声がけは3回。それぞれ、閉じたときの額（want）と、そのときの相場（fee0）を覚えておく
    const want = [];
    const fee0 = {};
    const s0 = run(X, X.create({ seed }), (s) => s.done.includes('trend') && s.phase === 'year', (b, a, r) => {
      for (const x of r.state.bookings) {
        if (want.some((w) => w.singerId === x.singerId)) continue;
        want.push(plain(x));
        fee0[x.singerId] = singerOf(r.state, x.singerId).fee;
        assert.equal(x.base, fee0[x.singerId], '声をかけた日の相場');
      }
    });
    let offered = null;
    const s1 = run(X, s0, (s) => s.phase === 'announce', (b, a, r) => {
      if (b.phase === 'offer' && a.type === 'proceed') offered = plain(b.cast);
      for (const e of r.events) if (e.type === 'surged' && e.fee.after > e.fee.before && offered && offered.some((c) => c.id === e.singerId && !c.booked)) cast += 1;
    });
    booked += want.filter((b) => singerOf(s1, b.singerId).fee > fee0[b.singerId]).length;
    const byId = (list) => plain(list).sort((x, y) => (x.singerId < y.singerId ? -1 : 1));
    assert.deepEqual(byId(s1.bookings), byId(want));
    // ケチ進行で替えた歌手（あれば）のほかは、打診を閉じたときのギャラのまま
    const kept = s1.cast.filter((c) => offered.some((q) => q.id === c.id));
    assert.ok(kept.length >= NEED - 3);
    for (const c of kept) assert.equal(c.fee, offered.find((q) => q.id === c.id).fee);
    const r = step(X, s1, { type: 'proceed' });
    assert.equal(-r1(linesOf(X, r.state, 'bookingRest').reduce((a, x) => a + x.value, 0)), r1(want.reduce((a, b) => a + b.rest, 0)));
  }
  assert.ok(booked >= 5 && cast >= 1, `${booked} ${cast}`);
});

test('(6) 声がけしていない歌手が急上昇すると、打診の提示は決め直した相場で出る（相場 × 提示の倍率）。代役の額も同じ', () => {
  const X = STORM.engine;
  let n = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    const start = X.create({ seed });
    const s = run(X, start, (x) => x.phase === 'offer');
    for (const row of cardsOf(X.view(s))) {
      const now = singerOf(s, row.singerId).fee;
      if (now > singerOf(start, row.singerId).fee) n += 1;
      for (const f of config.offer.fees) assert.equal(row.refusal[f.key].amount, r1(now * f.rate));
    }
  }
  assert.ok(n >= 5, `${n}`);
});

// ---------------------------------------------------------------------------
// (7) イベント枠の印（D-077 (2)）と枠の意味の一言（D-078 (4)）、曲順の位置の名前
// ---------------------------------------------------------------------------

// T-734（D-094 (f4)）：効き目の相手は、企画から今年の流行りに替わった
test('(7) order・show の featureIndex・featureFit、performed の feature：イベント枠の位置で歌う歌手が今年の流行りに合うときだけ true（声がけしたかは見ない）。slotKey は位置の枠、booked は約束の枠', () => {
  const count = { fit: 0, unfit: 0 };
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = toPhase(E, seed, 'order');
    if (seed % 2) s = step(E, s, { type: 'swap', a: 4, b: slotAt('feature', s.order.length) }).state;
    const n = s.order.length;
    const check = (v, x) => {
      assert.equal(v.featureIndex, slotAt('feature', n));
      const { who } = config.season.trend.kinds.find((k) => k.key === x.season.trend);
      const at = singerOf(x, x.order[v.featureIndex]);
      const fit = who.genres ? who.genres.includes(at.genre) : who.gens.some((g) => at.reach[config.generations.findIndex((q) => q.key === g)] >= config.show.fatigue.strongAt);
      assert.equal(v.featureFit, fit);
      v.slots.forEach((q, i) => {
        const key = config.booking.slots.map((k) => k.key).find((k) => slotAt(k, n) === i) || null;
        const b = x.bookings.find((y) => y.singerId === q.singerId);
        assert.deepEqual([q.slotKey, q.booked, q.mood], [key, b ? b.slot : null, b ? b.mood : 0]);
      });
      return fit;
    };
    const fit = check(E.view(s).order, s);
    s = run(E, step(E, s, { type: 'proceed' }).state, (x) => x.phase === 'show');
    check(E.view(s).show, s);
    if (seed % 2) assert.ok(E.view(s).show.slots.some((q) => q.mood < 0) || !s.bookings.some((b) => b.slot === 'feature'));
    for (let i = 0; i < n; i += 1) {
      const r = step(E, s, { type: 'perform' });
      const e = r.events.find((q) => q.type === 'performed');
      assert.equal(e.feature, i === slotAt('feature', n) && fit);
      s = r.state;
    }
    count[fit ? 'fit' : 'unfit'] += 1;
  }
  assert.ok(count.fit > 0 && count.unfit > 0, JSON.stringify(count));
});

test('(7) booking.slots[].note：枠の意味の一言が、その枠の回（5月・8月・9月）の view に出る。イベント枠の一言は今年の流行り', () => {
  const E0 = Dopa.engine;
  const got = { slots: [], rows: [] };
  for (const key of ['booking', 'summer', 'trend']) {
    const v = E0.view(toRound(E0, E0.create({ seed: 1 }), key)).booking;
    got.slots.push(...plain(v.slots.map((x) => [x.key, x.note])));
    got.rows.push(...plain(v.rows.map((x) => [x.key, x.note])));
  }
  assert.deepEqual(got.slots.sort(), config.booking.slots.map((x) => [x.key, x.note]).sort());
  assert.deepEqual(got.rows.sort(), config.booking.rows.map((x) => [x.key, x.note]).sort());
  assert.ok(config.booking.slots.every((x) => typeof x.note === 'string' && x.note.length > 0));
  assert.ok(config.booking.slots.find((x) => x.key === 'feature').note.includes('流行り')); // T-734：企画に合う相手のいない年の別の一言（noteFree。T-721）は、なくなった
});

// ---------------------------------------------------------------------------
// (8) 純粋・乱数
// ---------------------------------------------------------------------------

test('(8) 外す・動かす・見込みは乱数を引かず、渡した state を書き換えない。同じシードと操作なら同じ結果', () => {
  for (const seed of [1, 2, 3]) {
    const s = toPhase(E, seed, 'offer');
    const json = JSON.stringify(s);
    E.view(s);
    E.actions(s);
    const r = step(E, s, { type: 'releaseBooking', singerId: s.bookings[0].singerId });
    assert.equal(JSON.stringify(s), json);
    assert.equal(r.state.rng, s.rng);
    assert.equal(JSON.stringify(step(E, s, { type: 'releaseBooking', singerId: s.bookings[0].singerId })), JSON.stringify(r));
    const o = step(E, toPhase(E, seed, 'order'), { type: 'swap', a: 0, b: 7 }).state;
    const oj = JSON.stringify(o);
    E.view(o);
    const c = step(E, o, { type: 'proceed' });
    assert.equal(JSON.stringify(o), oj);
    assert.equal(c.state.rng, o.rng);
  }
});

test('(8) 声がけ会議までの乱数は、急上昇がないエンジンと同じ（5月26日まで同じ state。違うのは5月27日から）', () => {
  const NONE = engineWith((c) => (surgeOf(c).weight = 0)).engine;
  let differ = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    const a = toPhase(Dopa.engine, seed, 'booking');
    const b = toPhase(NONE, seed, 'booking');
    assert.equal(JSON.stringify(a), JSON.stringify(b));
    const x = toPhase(Dopa.engine, seed, 'announce');
    const y = toPhase(NONE, seed, 'announce');
    if (JSON.stringify(x) !== JSON.stringify(y)) differ += 1;
  }
  assert.ok(differ > 0);
});

// ---------------------------------------------------------------------------
// (9) 保存（7E4。docs/api.md 12.6）
// ---------------------------------------------------------------------------

test('(9) grudges は年の始めの保存に入り、往復して同じ。続きから遊んでも同じ結果。壊れた grudges は読まない', () => {
  let s = toPhase(E, 3, 'offer');
  s = step(E, s, { type: 'releaseBooking', singerId: s.bookings[0].singerId }).state;
  s = nextYearOf(E, s);
  assert.equal(s.grudges.length, 1, '足場');
  const text = QUIET.save.serialize({ best: null, run: QUIET.save.toRun(s) });
  const back = QUIET.save.resume(QUIET.save.parse(text).run);
  assert.deepEqual(plain(back), plain(s));
  const end = (x) => JSON.stringify(run(E, x, (q) => q.phase === 'result'));
  assert.equal(end(back), end(s));
  for (const bad of [null, {}, [1], [{ singerId: 1, year: 1 }], [{ singerId: 'sg1' }]]) assert.equal(QUIET.save.resume(Object.assign(plain(s), { grudges: bad })), null, JSON.stringify(bad));
});

test('(9) T-703 の形の保存（声がけあり・grudges なし）と M6 の形の保存から、grudges を空で埋めて続けられ、1年遊べて次の年も保存できる（版 v は 1 のまま）', () => {
  let next = 0;
  for (const [name, data] of [['T-703', T703], ['M6', M6]]) {
    for (const key of ['year1', 'year3']) {
      const parsed = Dopa.save.parse(data[key]);
      assert.equal(parsed.broken, false);
      assert.ok(!('grudges' in parsed.run), `足場：${name} の形に grudges はない`);
      if (name === 'T-703') assert.ok('bookings' in parsed.run && 'booking' in parsed.run, '足場：声がけのキーはある');
      const s = Dopa.save.resume(parsed.run);
      assert.ok(s, `${name} ${key}`);
      assert.deepEqual(plain(s.grudges), []);
      assert.equal(s.v, 1);
      if (name === 'T-703') assert.deepEqual(plain(s), withPlan(Dopa, withSpins(Object.assign(plain(parsed.run), { grudges: [], surged: [], retiring: [], suspended: [], binds: [], broken: [] }))), 'ほかは変わらない');
      for (const way of ['first', 'balanced', 'popular']) {
        let x = s;
        for (let i = 0; i < 20000 && x.year === s.year && x.phase !== 'ending'; i += 1) {
          x = step(Dopa.engine, x, way === 'first' ? Dopa.engine.actions(x)[0] : Dopa.sim.decide(x, way)).state;
          Dopa.engine.view(x);
        }
        if (x.phase === 'ending') continue;
        assert.equal(x.year, s.year + 1);
        assert.deepEqual(plain(Dopa.save.resume(Dopa.save.toRun(x))), plain(x));
        next += 1;
      }
    }
  }
  assert.ok(next >= 6, `${next}`);
});

// ---------------------------------------------------------------------------
// (10) 今年の話題（企画書16.4「その年に急上昇した歌手は『今年の話題』になる」。D-079）
// ---------------------------------------------------------------------------

const SURGED = config.show.surged;
// H-072（T-705）：view・performed の上乗せの数は、世代の取りこぼしの係数（浮動小数の端を落とした値）を掛けたあとの、実際に効く数
const shown = (v, s) => v * Number(Dopa.show.shortfallFactor(s).toFixed(6));
const surgedIds = (X, s) => plain(X.view(s).singers.filter((x) => x.surged).map((x) => x.id)).sort();

test('(10) だれが今年の話題か：その年に急上昇した歌手だけ（声がけ済みも。2回急上昇しても1人）。声がけ・打診・発表・曲順・本番の singer.surged に出て、翌年は消える', () => {
  const X = STORM.engine;
  const seen = {};
  let booked = 0;
  let twice = 0;
  for (let seed = 1; seed <= 4; seed += 1) {
    let s = X.create({ seed });
    for (const year of [1, 2]) {
      const ids = [];
      assert.deepEqual([plain(s.surged), surgedIds(X, s)], [[], []], `${year}年目の始め`);
      s = run(X, s, (x) => x.phase === 'result', (b, a, r) => {
        for (const e of r.events) {
          if (e.type !== 'surged') continue;
          if (ids.includes(e.singerId)) twice += 1;
          else ids.push(e.singerId);
          if (e.booked) booked += 1;
        }
        assert.deepEqual(plain(r.state.surged), ids);
        if (['booking', 'offer', 'announce', 'order', 'show'].includes(r.state.phase)) {
          assert.deepEqual(surgedIds(X, r.state), ids.slice().sort(), r.state.phase);
          seen[r.state.phase] = Math.max(seen[r.state.phase] || 0, ids.length);
        }
      });
      if (year === 1) s = nextYearOf(X, s);
    }
  }
  assert.ok(seen.booking > 0 && seen.offer > 0 && seen.announce > 0 && seen.order > 0 && seen.show > 0, JSON.stringify(seen));
  assert.ok(booked > 0 && twice > 0, `${booked} ${twice}`);
});

test('(10) 本番：その歌手の時間の視聴率だけに value、トリ・大トリなら ＋ closing（世代の取りこぼしの係数が掛かる）。出来・得点・乱数・ほかの組は同じ。声がけしたかは見ない', () => {
  assert.ok(SURGED.value > 0 && SURGED.closing > 0, '上乗せがあり、トリ・大トリでさらに大きい');
  const count = { closing: 0, other: 0, booked: 0, free: 0 };
  for (const seed of [1, 2, 3]) {
    const s0 = toPhase(CALM.engine, seed, 'show');
    const n = s0.order.length;
    const play = (s) => {
      const out = [];
      let x = s;
      for (let i = 0; i < n; i += 1) {
        const r = step(CALM.engine, x, { type: 'perform' });
        out.push(plain(r.events.find((e) => e.type === 'performed')));
        x = r.state;
      }
      return { out, rng: x.rng };
    };
    const base = play(s0);
    assert.ok(base.out.every((e) => e.surged === false && e.surgedBoost === 0));
    const factor = Dopa.show.shortfallFactor(s0);
    for (let k = 0; k < n; k += 1) {
      const id = s0.order[k];
      const got = play(Object.assign(plain(s0), { surged: [id] }));
      assert.equal(got.rng, base.rng);
      const want = SURGED.value + (k >= n - 2 ? SURGED.closing : 0);
      got.out.forEach((e, i) => {
        const b = base.out[i];
        assert.deepEqual([e.singerId, e.grade, e.score, e.closeBonus], [b.singerId, b.grade, b.score, b.closeBonus]);
        assert.deepEqual([e.surged, e.surgedBoost], i === k ? [true, shown(want, s0)] : [false, 0]); // H-072（T-705）。前の期待：係数を掛ける前の want
        e.curve.forEach((p, j) => {
          const up = p.us - b.curve[j].us;
          if (i !== k) assert.equal(up, 0);
          else if (p.us < config.show.clamp[1]) assert.ok(near(up, want * factor, 0.1 + 1e-9), `seed ${seed} ${i} 番目 ${up} / ${want * factor}`);
          assert.deepEqual([p.minute, p.r1, p.r2, p.r3], [b.curve[j].minute, b.curve[j].r1, b.curve[j].r2, b.curve[j].r3]);
        });
      });
      count[k >= n - 2 ? 'closing' : 'other'] += 1;
      count[s0.bookings.some((x) => x.singerId === id) ? 'booked' : 'free'] += 1;
    }
    // 本番に出ていない歌手（呼ばなかった・降板した）が今年の話題でも、何も変わらない
    const out = s0.singers.find((x) => !s0.order.includes(x.id)).id;
    assert.deepEqual(play(Object.assign(plain(s0), { surged: [out] })), base);
  }
  assert.ok(count.closing > 0 && count.other > 0 && count.booked > 0 && count.free > 0, JSON.stringify(count));
});

test('(10) 曲順：slots の surgedBoost・surgedClosing はいまの位置の上乗せ。入れ替えると付き直し、見込み（outlook）にも同じ額が入る', () => {
  for (const seed of [1, 2, 3, 4]) {
    const s0 = toPhase(CALM.engine, seed, 'order');
    const n = s0.order.length;
    const id = s0.order[2]; // 声がけの枠でない位置（3番目）
    const s = Object.assign(plain(s0), { surged: [id] });
    const count = plain(Dopa.show.times(n)).map((t0, i, a) => Array.from({ length: 90 }, (_, k) => config.show.start + k * config.show.curveStep).filter((m) => m >= t0 && m < (i + 1 < n ? a[i + 1] : config.show.end)).length);
    for (const to of [2, 4, n - 2, n - 1]) {
      const x = to === 2 ? s : step(CALM.engine, s, { type: 'swap', a: 2, b: to }).state;
      const want = SURGED.value + (to >= n - 2 ? SURGED.closing : 0);
      E.view(x).order.slots.forEach((q, i) => {
        assert.deepEqual([q.singerId === id, q.surgedBoost, q.surgedClosing], i === to ? [true, shown(want, x), to >= n - 2] : [false, 0, false]); // H-072（T-705）
      });
      const none = Object.assign(plain(x), { surged: [] });
      const up = Dopa.show.expectedAvg(x) - Dopa.show.expectedAvg(none);
      assert.ok(near(up, (want * Dopa.show.shortfallFactor(x) * count[to]) / count.reduce((a, b) => a + b, 0), 1e-9), `${up}`);
      // 上乗せの分だけ目標との差が縮まる：なしなら「厳しい」、ありなら「五分五分」になる目標を置ける（機嫌の下がりは両方に入る）
      const after = (q) => Dopa.show.expectedAvg(Dopa.booking.withMoves(q, Dopa.booking.moves(q)));
      const target = after(none) - config.show.outlook.even + up / 2;
      assert.equal(E.view(Object.assign(none, { target })).order.outlook.key, 'low');
      assert.equal(E.view(Object.assign(plain(x), { target })).order.outlook.key, 'even');
    }
  }
});

test('(10) 本番の理由の行（show.extras）：今年の話題の歌手を出る順に1つの文で出す。showStarted の extras は歌手ごと。いなければ出さない', () => {
  const s0 = toPhase(CALM.engine, 2, 'show');
  const text = (s) => plain(E.view(s).show.extras);
  const base = text(s0);
  assert.ok(!base.some((x) => x.includes('今年の話題')));
  const [a, b] = [s0.order[1], s0.order[s0.order.length - 1]];
  const gone = s0.singers.find((x) => !s0.order.includes(x.id)).id;
  const s = Object.assign(plain(s0), { surged: [b, gone, a] });
  // T-716（企画書16.8）：出演交渉の当たりの文は、今年の話題のあとに出る
  const hits = base.filter((x) => x.startsWith('出演交渉の当たり'));
  assert.deepEqual(text(s), base.filter((x) => !hits.includes(x)).concat([`今年の話題：${singerOf(s, a).name}・${singerOf(s, b).name}`], hits));
  assert.deepEqual(plain(Dopa.show.extraKeys(s)).filter((x) => x.kind === 'surged'), [{ kind: 'surged', id: a }, { kind: 'surged', id: b }]);
  assert.deepEqual(plain(E.view(s).show.slots.map((x) => x.surgedBoost).filter((x) => x > 0)), [SURGED.value, SURGED.value + SURGED.closing].map((x) => shown(x, s))); // H-072（T-705）
});

// T-734：8月・9月の札の予想（rating）は今年の話題の上乗せも数えるので、おすすめのまま歩くと選ぶ歌手が替わりうる。人気の順で選ぶ popular で歩いて比べる
test('(10) 乱数を引く順は変えない：上乗せを 0 にしたエンジンと、1年目の本番に入るまで同じ state、本番のあとも同じ乱数・出来・得点', () => {
  const N = engineWith((c) => (c.show.surged = { value: 0, closing: 0 }));
  const walk = (D) => ({ actions: (s) => [D.sim.decide(s, 'popular')], apply: D.engine.apply });
  let differ = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    const a = run(walk(Dopa), Dopa.engine.create({ seed }), (s) => s.phase === 'show');
    const b = run(walk(N), N.engine.create({ seed }), (s) => s.phase === 'show');
    assert.equal(JSON.stringify(a), JSON.stringify(b));
    const x = run(Dopa.engine, a, (s) => s.phase === 'result');
    const y = run(N.engine, b, (s) => s.phase === 'result');
    assert.equal(x.rng, y.rng);
    assert.deepEqual(plain(x.show.results), plain(y.show.results));
    if (x.order.some((id) => x.surged.includes(id))) {
      assert.ok(x.show.ended.avgRating >= y.show.ended.avgRating);
      differ += 1;
    } else assert.equal(JSON.stringify(x), JSON.stringify(y));
  }
  assert.ok(differ > 0 && differ < 20, `${differ}`);
});

test('(10) 保存：surged は年の始めには空で入る。T-704 の1回目の形（surged なし）は空で埋めて読み、1年遊べて次の年も保存できる。壊れた surged は読まない', () => {
  let next = 0;
  for (const key of ['year1', 'year3']) {
    const parsed = Dopa.save.parse(T704[key]);
    assert.equal(parsed.broken, false);
    assert.ok('grudges' in parsed.run && !('surged' in parsed.run), '足場：T-704 の1回目の形');
    const s = Dopa.save.resume(parsed.run);
    assert.deepEqual(plain(s), withPlan(Dopa, withSpins(Object.assign(plain(parsed.run), { surged: [], retiring: [], suspended: [], binds: [], broken: [] })))); // retiring は T-705、suspended は T-706、binds は T-707
    for (const way of ['first', 'balanced', 'popular']) {
      const x = run({ actions: (q) => (way === 'first' ? Dopa.engine.actions(q) : [Dopa.sim.decide(q, way)]), apply: Dopa.engine.apply }, s, (q) => q.year > s.year || q.phase === 'ending');
      if (x.phase === 'ending') continue;
      assert.deepEqual(plain(x.surged), []);
      assert.deepEqual(plain(Dopa.save.resume(Dopa.save.toRun(x))), plain(x));
      next += 1;
    }
  }
  assert.ok(next >= 3, `${next}`);
  const s = plain(Dopa.engine.create({ seed: 3 }));
  assert.deepEqual(s.surged, []);
  assert.ok(Dopa.save.resume(plain(s)));
  for (const bad of [null, {}, 'x', [1], [{ singerId: 'sg1' }]]) assert.equal(Dopa.save.resume(Object.assign(plain(s), { surged: bad })), null, JSON.stringify(bad));
});
