// 声がけ会議のテスト（T-703 の2回目。企画書16.2・16.5・16.7、D-074 (b2)(b11)(b15)、D-075、docs/api.md 12.2・12.7、
// docs/backlog.md「T-703 の完了条件」11〜14）。期待する決まりは企画書と docs/api.md の文から写す。値は仮なので config から読む。
// (11) イベント枠の効き目　(12) 「引く手あまた」の声がけ料　(13) sim の2つの AI の声がけ（T-716：枠ごとの候補の札の中から。企画書16.8・docs/api.md 12.9）と曲順　(14) は sim-ai.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { noRules } = require('../helpers/plan.js'); // T-721（企画書16.9）
const { draftOf, pickAt, closeBooking } = require('../helpers/booking.js');

const Dopa = loadEngine();
noRules(Dopa.config); // T-721（企画書16.9）：イベント枠の効き目が出る、合う相手のいる企画の年で見る
const U = Dopa.engine;
const S = Dopa.sim;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10) / 10 + 0; // お金は 0.1億円、視聴率は 0.1%
const SLOTS = ['opener1', 'opener2', 'midpoint', 'feature', 'tori', 'ootori'];
const NEED = config.cast.perTeam * 2;
const FEATURE = config.booking.feature;

function engineWith(patch) {
  const D = loadEngine();
  noRules(D.config);
  patch(D.config);
  return D;
}
function lcg(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}
const step = (E, s, a) => {
  const r = E.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
  return r.state;
};
// decide（省けば先頭の操作）で stop まで進める
function run(E, s, stop, decide = (x) => E.actions(x)[0]) {
  for (let i = 0; i < 40000 && !stop(s); i += 1) s = step(E, s, decide(s));
  assert.ok(stop(s), '足場：届かない');
  return s;
}
const toPhase = (E, seed, phase, decide) => run(E, E.create({ seed }), (s) => s.phase === phase, decide);
const ai = (policy) => (s) => S.decide(s, policy);
// 声がけを picks（{ 枠: 歌手 }）どおりにして確定する
const book = (E, s, picks) => closeBooking(E, pickAt(E, s, picks)).state;

// ---------------------------------------------------------------------------
// (11) イベント枠の効き目（企画書16.2「テーマに合う歌手をイベント枠に入れると、本番での効き目が大きい」、
//      16.7「その位置で歌う歌手がテーマに合えば、声がけしていなくても効く」）
// ---------------------------------------------------------------------------

const OFF = engineWith((c) => {
  c.booking.feature = {};
});
const probs = (D, s, id) => D.show.gradeProbs(s, s.singers.find((x) => x.id === id)).map((p) => p.prob);
// 失敗〜名演の確率を value の割合だけ1つ上の出来へ寄せる（持ち味 closer と同じ形。docs/api.md 11.7 (u3)）
const shifted = (p, value) => p.map((x, i) => x - (i < p.length - 1 ? x * value : 0) + (i > 0 ? p[i - 1] * value : 0));
const near = (a, b, msg) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9, `${msg}：${a} / ${b}`));
const fitOf = (s, id) => U.view(s).singers.find((x) => x.id === id).themeFit;

test('(11) 効き目の値は config.booking.feature にあり、どちらも効く値（出来の寄せ 0〜1・視聴率の上乗せ 正）', () => {
  assert.deepEqual(Object.keys(FEATURE), ['grade', 'rating']);
  assert.ok(FEATURE.grade > 0 && FEATURE.grade < 1);
  assert.ok(FEATURE.rating > 0);
});

test('(11) 出来：イベント枠の位置（後ろから3番目）で歌うテーマに合う歌手だけ、持ち味「大トリの貫禄」と同じ形で上に寄る。声がけしていなくても効き、声がけした歌手でもほかの位置では効かない（8組・7組・6組）', () => {
  const seen = { fit: 0, free: 0, notFit: 0, other: 0 };
  for (let seed = 1; seed <= 12; seed += 1) {
    const base = plain(toPhase(U, seed, 'order'));
    for (const n of [8, 7, 6]) {
      if (n > base.order.length) continue; // 降板で7組の年
      const s = plain(base);
      s.order = s.order.slice(0, n);
      s.cast = s.cast.filter((c) => s.order.includes(c.id));
      for (const id of s.order.slice()) {
        // その歌手をイベント枠の位置（n 組のうち後ろから3番目）へ
        const x = plain(s);
        const i = x.order.indexOf(id);
        [x.order[i], x.order[n - 3]] = [x.order[n - 3], x.order[i]];
        const fit = fitOf(x, id);
        const before = probs(OFF, x, id);
        // 持ち味「ムラがある」は最後に両端を広げるので、寄せたあとの形がちがう（効くことだけを下で見る）
        if (s.singers.find((q) => q.id === id).trait !== 'erratic') near(probs(Dopa, x, id), fit ? shifted(before, FEATURE.grade) : before, `seed ${seed} ${id}`);
        const moved = probs(Dopa, x, id).some((p, k) => Math.abs(p - before[k]) > 1e-12);
        assert.equal(moved, fit, `seed ${seed} n ${n} ${id}：テーマに合うときだけ`);
        assert.ok(Math.abs(probs(Dopa, x, id).reduce((a, b) => a + b, 0) - 1) < 1e-9);
        const booked = x.bookings.some((b) => b.singerId === id);
        if (fit) seen.fit += 1;
        else seen.notFit += 1;
        if (fit && !booked) seen.free += 1;
        // 声がけの印を消しても同じ（位置の効き目）
        const y = plain(x);
        y.bookings = [];
        for (const c of y.cast) delete c.booked;
        near(probs(Dopa, y, id), probs(Dopa, x, id), '声がけによらない');
        // ほかの位置では効かない
        for (const other of x.order) {
          if (other === id) continue;
          near(probs(Dopa, x, other), probs(OFF, x, other), 'ほかの位置');
          seen.other += 1;
        }
      }
    }
  }
  assert.ok(seen.fit > 20 && seen.free > 3 && seen.notFit > 20 && seen.other > 100, JSON.stringify(seen));
});

test('(11) 曲順がまだないとき（発表の前）は効かない。テーマのない state でも例外にならない', () => {
  const s = plain(toPhase(U, 2, 'announce'));
  assert.equal(s.order, null);
  for (const x of s.singers) near(probs(Dopa, s, x.id), probs(OFF, s, x.id), x.id);
  const t = plain(toPhase(U, 2, 'order'));
  t.choices.theme = null;
  for (const id of t.order) near(probs(Dopa, t, id), probs(OFF, t, id), id);
});

test('(11) 視聴率：イベント枠でテーマに合う歌手が歌う時間だけ、自局の数字が上がる（上乗せ × 世代の取りこぼしの係数）。ほかの組の時間・他局・出来は変わらない', () => {
  // 出来の寄せを切って、視聴率の上乗せだけの差を見る（出来が同じになる）
  const ON = engineWith((c) => {
    c.booking.feature.grade = 0;
  });
  let fits = 0;
  let nots = 0;
  for (let seed = 1; seed <= 14; seed += 1) {
    let s = toPhase(U, seed, 'order');
    // シードの半分は、テーマに合わない歌手（いれば）をイベント枠の位置へ入れ替える
    const j = s.order.findIndex((id) => !fitOf(s, id));
    const at = s.order.length - 3;
    if (seed % 2 && j >= 0 && j !== at) s = step(U, s, { type: 'swap', a: Math.min(j, at), b: Math.max(j, at) });
    s = run(U, s, (x) => x.phase === 'show');
    const a = run(ON.engine, s, (x) => x.show.index >= x.show.total);
    const b = run(OFF.engine, s, (x) => x.show.index >= x.show.total);
    assert.deepEqual(plain(a.show.results), plain(b.show.results));
    const n = s.order.length;
    const slots = Dopa.show.slots(s);
    const t0 = slots[n - 3].time;
    const t1 = slots[n - 2].time;
    const fit = fitOf(s, s.order[n - 3]);
    const want = fit ? FEATURE.rating * Dopa.show.shortfallFactor(s) : 0;
    a.show.curve.forEach((p, i) => {
      const q = b.show.curve[i];
      const d = p.us - q.us;
      if (p.minute >= t0 && p.minute < t1) assert.ok(Math.abs(d - want) <= 0.1 + 1e-9, `seed ${seed} ${p.minute}：${d} / ${want}`);
      else assert.equal(p.us, q.us, `seed ${seed} ${p.minute}`);
      for (const r of ['r1', 'r2', 'r3']) assert.equal(p[r], q[r]);
    });
    if (fit) fits += 1;
    else nots += 1;
  }
  assert.ok(fits >= 3 && nots >= 3, `${fits} / ${nots}`);
});

test('(11) 曲順の見込み（outlook のもとの expectedAvg）にも同じ効き目が入る', () => {
  let up = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    const s = toPhase(U, seed, 'order');
    const d = Dopa.show.expectedAvg(s) - OFF.show.expectedAvg(s);
    if (fitOf(s, s.order[s.order.length - 3])) {
      assert.ok(d > 0, `seed ${seed}`);
      up += 1;
    } else assert.equal(d, 0);
  }
  assert.ok(up > 0);
});

// ---------------------------------------------------------------------------
// (12) 「引く手あまた」の声がけ料（企画書16.2・16.5・16.7。D-074 (b15)）
// ---------------------------------------------------------------------------

test('(12) 「引く手あまた」は声がけ料も残りも bookingRate 倍（丸めは 0.1億円）。base は年の初めの相場のまま。ほかの持ち味・持ち味なしは変わらない', () => {
  const rate = config.singer.traits.find((t) => t.key === 'soughtAfter').effect.bookingRate;
  assert.ok(rate > 1);
  const { depositRate, totalRate } = config.booking;
  let dearer = 0;
  for (const fee of [0.2, 0.5, 0.8, 1, 1.3, 2, 3.1]) {
    const x = plain(U.create({ seed: 1 }).singers[0]);
    for (const trait of [null, ...config.singer.traits.map((t) => t.key)]) {
      const q = plain(Dopa.booking.quote(Object.assign({}, x, { fee, trait })));
      const k = trait === 'soughtAfter' ? rate : 1;
      const deposit = r1(fee * depositRate * k);
      assert.deepEqual(q, { base: fee, deposit, rest: r1(fee * totalRate * k - deposit) }, `${fee} ${trait}`);
      if (trait === 'soughtAfter' && q.deposit + q.rest > fee * totalRate + 0.05) dearer += 1;
    }
  }
  assert.ok(dearer >= 5, '丸めで消えずに高くなる');
});

test('(12) 出演交渉の札・確定した額・効き目の文にも出る', () => {
  const s = toPhase(U, 3, 'booking');
  const sought = s.singers.filter((x) => x.trait === 'soughtAfter');
  assert.ok(sought.length > 0, '足場');
  for (const x of sought) {
    const q = Dopa.booking.quote(x);
    const t = pickAt(U, s, { tori: x.id });
    const v = U.view(t);
    const card = v.booking.rows.flatMap((r) => r.cards).find((c) => c.singerId === x.id);
    assert.deepEqual([card.deposit, card.rest], [q.deposit, q.rest]);
    assert.match(v.singers.find((y) => y.id === x.id).trait.text, /声がけ料/);
    const after = closeBooking(U, t).state;
    assert.equal(after.bookings[0].deposit + after.bookings[0].rest, q.deposit + q.rest);
  }
});

// ---------------------------------------------------------------------------
// (13) sim の2つの AI（docs/api.md 12.7）
// ---------------------------------------------------------------------------

// 声がけの合計は相場より安い（totalRate 0.9）ので、いまの値では1組でも払えれば6組まで払える（0組か6組になる）。
// 途中で止まる場面は、声がけの合計が相場より高い値のエンジンで作る（決め方の式は同じ）
const DEAR = engineWith((c) => {
  c.booking.totalRate = 1.4;
});
const TIGHT = [3, 3.4, 3.8, 4.2, 4.6, 5, 5.5, 6];

// AI で声がけ会議を閉じるまで進めた state と、押した操作
function bookBy(policy, s, D = Dopa) {
  const acts = [];
  let x = s;
  while (x.phase === 'booking') {
    const a = D.sim.decide(x, policy);
    acts.push(plain(a));
    x = step(D.engine, x, a);
    assert.ok(acts.length <= SLOTS.length * 2 + 2, '出演交渉が終わらない');
  }
  return { after: x, acts, picks: Object.fromEntries(x.bookings.map((b) => [b.slot, b.singerId])) };
}
// 予算の残りを room（億円）だけにした、声がけ会議の state
function withLeft(s, left) {
  const x = plain(s);
  x.money.meeting = r1(x.money.meeting - (Dopa.money.left(x.money) - left));
  return x;
}
const offerWeight = (s) => {
  const w = config.sim.balanced.offerWeights;
  return s.popularity * w.popularity + s.skill * w.skill + s.buzz * w.buzz;
};
// T-707（企画書16.6・16.7。docs/api.md 12.5・12.7）：契約した会社の縛りの守り方。view の policy.binds を読む。
// 指名の歌手（{ singerId, slot }）と、出る歌手 list で出演の要求に足りない組数の合計
const nominees = (v) => v.policy.binds.filter((b) => b.key === 'nominate');
const lackOf = (v, list) =>
  v.policy.binds
    .filter((b) => b.key === 'castCount')
    .reduce((a, b) => a + Math.max(0, b.value - list.filter((s) => (!b.genres.length || b.genres.includes(s.genre)) && (!b.tiers.length || b.tiers.includes(s.tier))).length), 0);
// 縛りのある state（契約のまま）と、縛りを外した state（T-703 の決め方のまま）の両方で確かめる
const tiedAndFree = (s) => [s, Object.assign(plain(s), { binds: [] })];

// 札の全部（行・段の並び）と、その行にまだ選べる数が残っているか
const listOf = (v) => v.booking.rows.flatMap((r) => r.cards.map((c) => ({ s: v.singers.find((x) => x.id === c.singerId), cost: c.deposit + c.rest, row: r.key, take: r.take })));
const roomIn = (chosen, x) => chosen.filter((c) => c.row === x.row).length < x.take;
const membersOf = (chosen) => plain(chosen.map((x) => x.s.id)).sort();

// docs/api.md 12.9・12.7 の文から書いた、balanced の選ぶ歌手（選んだ順）。指名の歌手をいちばん先に（払えるときだけ）、ほかは、選べる数の残る行の札のうち、
// 払える範囲・残りの席で出演の要求を埋められる人から、点のいちばん高い人。recount を false にすると、最初の点のまま上から取る（してはいけない形）
function expectBalanced(v, recount = true) {
  const cards = listOf(v);
  const chosen = [];
  const scoreOf = (s, with_) => s.reach.reduce((a, x, g) => a + x / (1 + with_.reduce((b, c) => b + c.s.reach[g], 0)), 0) * offerWeight(s);
  const payable = (x) => {
    if (chosen.includes(x) || !roomIn(chosen, x)) return false;
    const all = chosen.concat(x);
    const fill = v.singers.filter((y) => !all.some((c) => c.s === y)).map((y) => y.fee).sort((a, b) => a - b).slice(0, NEED - all.length);
    const left = v.budget.left - all.reduce((a, c) => a + c.cost, 0) - fill.reduce((a, b) => a + b, 0);
    return left >= v.budget.total * config.sim.reserve - 1e-9;
  };
  for (const n of nominees(v)) {
    const x = cards.find((c) => c.s.id === n.singerId);
    if (payable(x)) chosen.push(x);
  }
  for (;;) {
    const open = v.singers.map((s) => cards.find((x) => x.s === s)).filter((x) => x && payable(x) && lackOf(v, chosen.concat(x).map((c) => c.s)) <= NEED - chosen.length - 1);
    if (!open.length) return chosen;
    const scored = open.map((x) => ({ x, score: scoreOf(x.s, recount ? chosen : []) }));
    const top = Math.max(...scored.map((y) => y.score));
    chosen.push(scored.find((y) => y.score === top).x);
  }
}

test('(13) balanced：選べる数の残る行の札から、1組選ぶたびに届き方を足して点を数え直し、払える範囲は全額（声がけ料＋残り）で、残りの出場の枠をいちばん安い歌手で埋めても予備費が残るまで', () => {
  const sizes = {};
  let recountMatters = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    for (const opened of tiedAndFree(toPhase(U, seed, 'booking', ai('balanced'))))
    for (const [D, left] of [[Dopa, null], ...TIGHT.map((x) => [Dopa, x]), ...TIGHT.map((x) => [DEAR, x])]) {
      const s = left === null ? opened : withLeft(opened, left);
      const v = D.engine.view(s);
      const chosen = expectBalanced(v);
      const got = bookBy('balanced', s, D);
      assert.deepEqual(Object.values(got.picks).sort(), membersOf(chosen), `seed ${seed} left ${left}`);
      for (const [slot, id] of Object.entries(got.picks)) assert.equal(slot.startsWith('opener') ? 'openers' : slot, chosen.find((x) => x.s.id === id).row, '枠は行で決まる');
      sizes[chosen.length] = (sizes[chosen.length] || 0) + 1;
      if (membersOf(expectBalanced(v, false)).join() !== membersOf(chosen).join()) recountMatters += 1;
      // 声がけのあと、埋まらない枠をいちばん安い歌手で埋めても予備費が残る＝声がけではケチ進行にならない
      // （指名の歌手を払えずに呼ばなければ、会社に降りられるので、そのときは見ない。T-707）
      if (chosen.length && !got.after.broken.length) {
        const fill = v.singers.filter((x) => !Object.values(got.picks).includes(x.id)).map((x) => x.fee).sort((a, b) => a - b).slice(0, NEED - chosen.length);
        assert.ok(U.view(got.after).budget.left - fill.reduce((a, b) => a + b, 0) >= v.budget.total * config.sim.reserve - 0.05 - 1e-9);
        assert.notEqual(got.after.phase, 'cut');
      }
    }
  }
  assert.ok(recountMatters > 20, `足場：数え直しで変わる場面 ${recountMatters}`);
  assert.ok(sizes[6] > 20 && Object.keys(sizes).some((k) => k > 0 && k < 6) && sizes[0] > 0, `足場：選んだ組の数のばらつき ${JSON.stringify(sizes)}`);
});

test('(13) balanced は断られる目安（config.sim.refuseLimit）を声がけでは使わない', () => {
  const D = engineWith((c) => {
    c.sim.refuseLimit = 0;
  });
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = toPhase(U, seed, 'booking', ai('balanced'));
    assert.deepEqual(bookBy('balanced', s, D).picks, bookBy('balanced', s).picks);
  }
});

test('(13) popular：選べる数の残る行の札から、人気の高い順に（払えなくても選ぶ）。指名の歌手を先に、出演の要求の席は残す', () => {
  let over = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const opened = toPhase(U, seed, 'booking', ai('popular'));
    for (const s of [opened, withLeft(opened, 1)].flatMap(tiedAndFree)) {
      const v = U.view(s);
      const all = listOf(v);
      const cards = Array.from(v.singers, (x) => all.find((c) => c.s === x)).filter(Boolean); // 人気の高い順
      const chosen = cards.filter((x) => nominees(v).some((n) => n.singerId === x.s.id));
      for (let x = true; x; ) {
        x = cards.find((c) => !chosen.includes(c) && roomIn(chosen, c) && lackOf(v, chosen.concat(c).map((y) => y.s)) <= NEED - chosen.length - 1);
        if (x) chosen.push(x);
      }
      if (!s.binds.length) assert.equal(chosen.length, 6);
      const got = bookBy('popular', s);
      assert.deepEqual(Object.values(got.picks).sort(), membersOf(chosen), `seed ${seed}`);
      if (got.after.phase === 'cut') over += 1;
    }
  }
  assert.ok(over > 0, '払えない声がけは、すぐケチ進行になる');
});

test('(13) どちらの AI も、開いたときのおすすめやそれまでの選び方によらず同じ声がけにし、違う札だけを押し直す', () => {
  for (const policy of S.policies) {
    for (let seed = 1; seed <= 12; seed += 1) {
      const s = toPhase(U, seed, 'booking', ai(policy));
      const want = bookBy(policy, s);
      const rand = lcg(seed);
      let x = s;
      for (let i = 0; i < 15; i += 1) {
        const acts = U.actions(x).slice(1);
        x = step(U, x, acts[Math.floor(rand() * acts.length)]);
      }
      assert.deepEqual(bookBy(policy, x).picks, want.picks, `${policy} seed ${seed}`);
      const [now, then] = [Object.values(draftOf(U, s)), Object.values(want.picks)];
      const differ = now.filter((id) => !then.includes(id)).length + then.filter((id) => !now.includes(id)).length;
      // T-716（企画書16.8）：だれか選んでいれば、最後は「回す」と「閉じる」の2回（前の期待：1回）
      const tail = then.length ? 2 : 1;
      assert.equal(want.acts.length - tail, differ, `${policy} seed ${seed}：押した回数 ${want.acts.length - tail}・違う札 ${differ}`);
      assert.ok(want.acts.slice(-tail).every((a) => a.type === 'proceed'));
    }
  }
});

test('(13) 曲順：声がけした歌手の位置を動かさない（balanced も popular も）。ほかの歌手は空いた位置に、組の残りの多いほう（同じなら直前と違う組）から、同じ世代が続かないように歌唱力の低い順', () => {
  let moved = 0;
  for (let seed = 1; seed <= 42; seed += 1) {
    let s = toPhase(U, seed, 'booking', ai('balanced'));
    const k = seed % 7; // 声がけの数を 0〜6 に変える（少ないほど、並べ替えるところが多い）
    const rand = lcg(seed);
    const pool = s.singers.map((x) => x.id);
    const slots = SLOTS.slice();
    const picks = {};
    for (let i = 0; i < k; i += 1) picks[slots.splice(Math.floor(rand() * slots.length), 1)[0]] = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    s = run(U, book(U, s, picks), (x) => x.phase === 'order', ai('balanced'));
    const first = plain(s.order);
    assert.equal(S.decide(s, 'popular').type, 'proceed');
    let x = s;
    while (x.phase === 'order') {
      const a = S.decide(x, 'balanced');
      if (a.type === 'swap') {
        moved += 1;
        for (const i of [a.a, a.b]) assert.ok(!Dopa.booking.isBooked(x, x.order[i]), `seed ${seed}：声がけした歌手を動かした`);
      }
      if (a.type === 'proceed') break;
      x = step(U, x, a);
    }
    for (const b of s.bookings) assert.equal(x.order.indexOf(b.singerId), first.indexOf(b.singerId));
    const v = U.view(x);
    const sv = (id) => v.singers.find((y) => y.id === id);
    const gen = (id) => sv(id).reach.indexOf(Math.max(...sv(id).reach));
    const rest = { shu: [], gin: [] };
    for (const y of v.order.slots) if (!sv(y.singerId).booked) rest[y.team].push(y.singerId);
    for (const t of Object.keys(rest)) rest[t].sort((a, b) => sv(a).skill - sv(b).skill);
    let prev = null;
    for (const y of v.order.slots) {
      if (!sv(y.singerId).booked) {
        const other = y.team === 'shu' ? 'gin' : 'shu';
        assert.ok(rest[y.team].length >= rest[other].length, `seed ${seed}：残りの多い組から`);
        if (prev && rest[y.team].length === rest[other].length) assert.notEqual(y.team, prev.team, `seed ${seed}：同じ数なら直前と違う組`);
        const list = rest[y.team];
        if (!prev || gen(list[0]) !== gen(prev.singerId)) assert.equal(sv(y.singerId).skill, sv(list[0]).skill, `seed ${seed}：歌唱力の低い順`);
        else if (list.some((id) => gen(id) !== gen(prev.singerId))) assert.notEqual(gen(y.singerId), gen(prev.singerId), `seed ${seed}：同じ世代が続いた`);
        list.splice(list.indexOf(y.singerId), 1);
      }
      prev = y;
    }
  }
  assert.ok(moved > 5, `足場：入れ替え ${moved}`);
});

test('(13) 1年を通して、2つの AI は自分から約束を破らない：声がけした歌手は、降板のほかで外れず、本番の曲順で枠の位置にいる', () => {
  for (const policy of S.policies) {
    for (let seed = 1; seed <= 20; seed += 1) {
      const s = toPhase(U, seed, 'show', ai(policy));
      const booked = s.bookings;
      assert.ok(booked.length > 0);
      if (s.dropouts.length) continue; // 降板のあと（曲順が詰まる・代役）は booking-t703.test.mjs
      for (const b of booked) assert.equal(s.order.indexOf(b.singerId), Dopa.show.slotIndex(b.slot, s.order.length), `${policy} seed ${seed} ${b.slot}`);
    }
  }
});
