// 声がけ会議のテスト（T-703 の2回目。企画書16.2・16.5・16.7、D-074 (b2)(b11)(b15)、D-075、docs/api.md 12.2・12.7、
// docs/backlog.md「T-703 の完了条件」11〜14）。期待する決まりは企画書と docs/api.md の文から写す。値は仮なので config から読む。
// T-734（企画書16.12。D-094 (f4)）：イベント枠の効き目の相手は、企画（テーマ）から今年の流行りに替わった。声がけは5月・8月・9月の3回。
// (11) イベント枠の効き目　(12) 「引く手あまた」の声がけ料　(13) sim の2つの AI の声がけ（T-716：枠ごとの候補の札の中から。企画書16.8・docs/api.md 12.9）と曲順　(14) は sim-ai.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { noRules } = require('../helpers/plan.js'); // T-721（企画書16.9）
const { draftOf, pickAt, closeBooking, toRound, reopen, bookYear } = require('../helpers/booking.js');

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
const ROUNDS = ['booking', 'summer', 'trend'];

// ---------------------------------------------------------------------------
// (11) イベント枠の効き目（企画書16.12「イベント枠の効き目は、企画でなく今年の流行りに合う歌手に付く」、
//      16.7「その位置で歌う歌手が合えば、声がけしていなくても効く」）
// ---------------------------------------------------------------------------

const OFF = engineWith((c) => {
  c.booking.feature = {};
});
const probs = (D, s, id) => D.show.gradeProbs(s, s.singers.find((x) => x.id === id)).map((p) => p.prob);
// 失敗〜名演の確率を value の割合だけ1つ上の出来へ寄せる（持ち味 closer と同じ形。docs/api.md 11.7 (u3)）
const shifted = (p, value) => p.map((x, i) => x - (i < p.length - 1 ? x * value : 0) + (i > 0 ? p[i - 1] * value : 0));
const near = (a, b, msg) => a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-9, `${msg}：${a} / ${b}`));
// 今年の流行りに合う歌手か（曲のジャンルか、その世代への届き方が strongAt 以上。素の数から）
const fitOf = (s, id) => {
  const { who } = config.season.trend.kinds.find((k) => k.key === s.season.trend);
  const x = s.singers.find((y) => y.id === id);
  return who.genres ? who.genres.includes(x.genre) : who.gens.some((g) => x.reach[config.generations.findIndex((y) => y.key === g)] >= config.show.fatigue.strongAt);
};

test('(11) 効き目の値は config.booking.feature にあり、どちらも効く値（出来の寄せ 0〜1・視聴率の上乗せ 正）', () => {
  assert.deepEqual(Object.keys(FEATURE), ['grade', 'rating']);
  assert.ok(FEATURE.grade > 0 && FEATURE.grade < 1);
  assert.ok(FEATURE.rating > 0);
});

test('(11) 出来：イベント枠の位置（後ろから3番目）で歌う流行りに合う歌手だけ、持ち味「大トリの貫禄」と同じ形で上に寄る。声がけしていなくても効き、声がけした歌手でもほかの位置では効かない（8組・7組・6組）', () => {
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
        assert.equal(moved, fit, `seed ${seed} n ${n} ${id}：流行りに合うときだけ`);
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

test('(11) 曲順がまだないとき（発表の前）は効かない。流行りの決まっていない state（前の版の形）でも例外にならない', () => {
  const s = plain(toPhase(U, 2, 'announce'));
  assert.equal(s.order, null);
  for (const x of s.singers) near(probs(Dopa, s, x.id), probs(OFF, s, x.id), x.id);
  const t = plain(toPhase(U, 2, 'order'));
  t.season.trend = null;
  for (const id of t.order) near(probs(Dopa, t, id), probs(OFF, t, id), id);
});

test('(11) 視聴率：イベント枠で流行りに合う歌手が歌う時間だけ、自局の数字が上がる（上乗せ × 世代の取りこぼしの係数）。ほかの組の時間・他局・出来は変わらない', () => {
  // 出来の寄せを切って、視聴率の上乗せだけの差を見る（出来が同じになる）
  const ON = engineWith((c) => {
    c.booking.feature.grade = 0;
  });
  let fits = 0;
  let nots = 0;
  for (let seed = 1; seed <= 14; seed += 1) {
    let s = toPhase(U, seed, 'order');
    // シードの半分は、流行りに合わない歌手（いれば）をイベント枠の位置へ入れ替える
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

test('(12) 出演交渉の札・確定した額・効き目の文にも出る（3回とも）', () => {
 for (const [round, slot] of [['booking', 'tori'], ['summer', 'opener1'], ['trend', 'feature']]) {
  const s = toRound(U, U.create({ seed: 3 }), round);
  const sought = s.singers.filter((x) => x.trait === 'soughtAfter' && !Dopa.booking.isBooked(s, x.id));
  if (round === 'booking') assert.ok(sought.length > 0, '足場');
  for (const x of sought) {
    const q = Dopa.booking.quote(x);
    const t = pickAt(U, s, { [slot]: x.id });
    const v = U.view(t);
    const card = v.booking.rows.flatMap((r) => r.cards).find((c) => c.singerId === x.id);
    assert.deepEqual([card.deposit, card.rest], [q.deposit, q.rest]);
    assert.match(v.singers.find((y) => y.id === x.id).trait.text, /声がけ料/);
    const after = closeBooking(U, t).state;
    const b = after.bookings.find((y) => y.singerId === x.id);
    assert.deepEqual([b.deposit, b.rest], [q.deposit, q.rest]);
  }
 }
});

// ---------------------------------------------------------------------------
// (13) sim の2つの AI（docs/api.md 12.7）
// ---------------------------------------------------------------------------

// 予算の少ない年の足場。声がけの合計が相場より高い値のエンジンでも見る
const DEAR = engineWith((c) => {
  c.booking.totalRate = 1.4;
});
const TIGHT = [3, 3.4, 3.8, 4.2, 4.6, 5, 5.5, 6];

// その AI で、出演交渉の回 round まで進めたところ
const openAt = (policy, seed, round) => toRound(U, U.create({ seed }), round, ai(policy));
// AI でこの回の出演交渉を閉じるまで進めた state と、押した操作と、この回の声がけ
function bookBy(policy, s, D = Dopa) {
  const acts = [];
  let x = s;
  while (x.phase === 'booking') {
    const a = D.sim.decide(x, policy);
    acts.push(plain(a));
    x = step(D.engine, x, a);
    assert.ok(acts.length <= SLOTS.length * 2 + 2, '出演交渉が終わらない');
  }
  const fresh = x.bookings.filter((b) => !s.bookings.some((y) => y.singerId === b.singerId));
  return { after: x, acts, picks: Object.fromEntries(fresh.map((b) => [b.slot, b.singerId])) };
}
// 予算の残りを room（億円）だけにした、声がけ会議の state
function withLeft(s, left) {
  const x = plain(s);
  x.money.meeting = r1(x.money.meeting - (Dopa.money.left(x.money) - left));
  return x;
}
// T-707（企画書16.6・16.7。docs/api.md 12.5・12.7）：契約した会社の縛りの守り方。view の policy.binds を読む。
// 指名の歌手（{ singerId }）と、出る歌手 list で出演の要求に足りない組数の合計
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

// T-734：作戦（pickTactic）がなくなった。balanced がどの組を選ぶか（T-735 で「見込みのいちばん高い組」）は、その式のテストが見る。ここでは、どちらの決め方でも守ることを見る
test('(13) balanced：3回とも、指名の歌手を必ず選び、果たせる出演の要求を減らさず、指名の額のほかは残りの中で選ぶ。予算の少ない年・縛りのない年も同じ', () => {
  const sizes = {};
  let nominated = 0;
  for (let seed = 1; seed <= 25; seed += 1) {
    for (const round of ROUNDS) {
      // balanced の契約は決め打ちで指名のない2社なので、指名のある s2 とも契約した年（popular で歩いた年）でも見る
      for (const opened of [openAt('balanced', seed, round), openAt('popular', seed, round)].flatMap(tiedAndFree)) {
        for (const [D, left] of [[Dopa, null], ...TIGHT.map((x) => [Dopa, x]), ...TIGHT.slice(0, 3).map((x) => [DEAR, x])]) {
          const s = reopen(D, left === null ? opened : withLeft(opened, left)); // その予算・縛りで開いたところ
          const label = `seed ${seed} ${round} left ${left}`;
          const room = Dopa.money.left(s.money);
          const before = U.view(Object.assign(plain(s), { booking: Object.assign(plain(s.booking), { rows: plain(s.booking.rows).map((r) => Object.assign(r, { picks: [] })) }) })).booking.demands;
          const x = plain(s);
          const got = bookBy('balanced', x, D);
          const ids = Object.values(got.picks);
          const must = nominees(U.view(s)).filter((b) => !b.off && s.booking.rows.some((r) => r.cards.some((c) => c.singerId === b.singerId)));
          if (must.length) nominated += 1;
          for (const b of must) assert.ok(ids.includes(b.singerId), `${label}：指名`);
          const cost = r1(got.after.bookings.filter((b) => ids.includes(b.singerId) && !must.some((n) => n.singerId === b.singerId)).reduce((a, b) => a + b.deposit + b.rest, 0));
          assert.ok(cost <= Math.max(0, room), `${label}：${cost} / ${room}`);
          const demands = D.binds.demands(got.after, got.after.singers.filter((y) => D.booking.isBooked(got.after, y.id)));
          assert.ok(demands.filter((d) => d.ok).length >= before.filter((d) => d.ok && got.after.choices.sponsors.includes(d.sponsorId)).length, `${label}：出演の要求`);
          sizes[ids.length] = (sizes[ids.length] || 0) + 1;
        }
      }
    }
  }
  assert.ok(nominated > 100 && [1, 2, 3].every((k) => sizes[k] > 20), `足場：${nominated} ${JSON.stringify(sizes)}`);
});

test('(13) balanced は断られる目安（config.sim.refuseLimit）を声がけでは使わない', () => {
  const D = engineWith((c) => {
    c.sim.refuseLimit = 0;
  });
  for (let seed = 1; seed <= 20; seed += 1) for (const round of ROUNDS) {
    const s = openAt('balanced', seed, round);
    assert.deepEqual(bookBy('balanced', s, D).picks, bookBy('balanced', s).picks);
  }
});

test('(13) popular：3回とも、選べる数の残る行の札から、人気の高い順に（払えなくても選ぶ）。指名の歌手を先に、出演の要求の席は残す', () => {
  let over = 0;
  for (let seed = 1; seed <= 30; seed += 1) for (const round of ROUNDS) {
    const opened = openAt('popular', seed, round);
    if (opened.suspended.length) continue; // 来なくなった歌手の数え方は suspend-t706・breaks-t707.test.mjs
    const booked = U.view(opened).singers.filter((x) => x.booked).map((x) => ({ s: x, row: null })); // 前の回で声をかけた歌手
    for (const s of [opened, withLeft(opened, 1)].flatMap(tiedAndFree)) {
      const v = U.view(s);
      const all = listOf(v);
      const cards = Array.from(v.singers, (x) => all.find((c) => c.s === x)).filter(Boolean); // 人気の高い順
      const chosen = booked.concat(cards.filter((x) => nominees(v).some((n) => n.singerId === x.s.id)));
      for (let x = true; x; ) {
        x = cards.find((c) => !chosen.includes(c) && roomIn(chosen, c) && lackOf(v, chosen.concat(c).map((y) => y.s)) <= NEED - chosen.length - 1);
        if (x) chosen.push(x);
      }
      if (!s.binds.length) assert.equal(chosen.length, { booking: 3, summer: 5, trend: 6 }[round]);
      const got = bookBy('popular', s);
      assert.deepEqual(Object.values(got.picks).sort(), membersOf(chosen.filter((x) => x.row)), `seed ${seed} ${round}`);
      if (got.after.phase === 'cut') over += 1;
    }
  }
  assert.ok(over > 0, '払えない声がけは、すぐケチ進行になる');
});

test('(13) どちらの AI も、開いたときのおすすめやそれまでの選び方によらず同じ声がけにし、違う札だけを押し直す', () => {
  for (const policy of S.policies) {
    for (let seed = 1; seed <= 12; seed += 1) for (const round of ROUNDS) {
      const s = openAt(policy, seed, round);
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
      // T-716（企画書16.8）：回す組があれば、最後は「回す」と「閉じる」の2回（前の期待：1回）。当たりなしの札ばかりなら1回（T-721）
      const tail = then.some((id) => U.view(s).booking.rows.some((r) => r.cards.some((c) => c.singerId === id && c.prob > 0))) ? 2 : 1;
      assert.equal(want.acts.length - tail, differ, `${policy} seed ${seed} ${round}：押した回数 ${want.acts.length - tail}・違う札 ${differ}`);
      assert.ok(want.acts.slice(-tail).every((a) => a.type === 'proceed'));
    }
  }
});

test('(13) 曲順：声がけした歌手の位置を動かさない（balanced も popular も）。ほかの歌手は空いた位置に、組の残りの多いほう（同じなら直前と違う組）から、同じ世代が続かないように歌唱力の低い順', () => {
  let moved = 0;
  for (let seed = 1; seed <= 42; seed += 1) {
    let s = openAt('balanced', seed, 'booking');
    const k = seed % 7; // 声がけの数を 0〜6 に変える（少ないほど、並べ替えるところが多い）
    const rand = lcg(seed);
    const pool = s.singers.map((x) => x.id);
    const slots = SLOTS.slice();
    const picks = {};
    for (let i = 0; i < k; i += 1) picks[slots.splice(Math.floor(rand() * slots.length), 1)[0]] = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    s = run(U, bookYear(U, s, picks).state, (x) => x.phase === 'order', ai('balanced'));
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
