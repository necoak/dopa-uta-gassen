// ギャラの相場が人気の上下に合わせて毎年動くテスト（T-152。D-043。企画書3節「ギャラの相場：人気に合わせて毎年動く
// （育てて大物になるほど高くなる）」、docs/api.md 4節「ギャラの相場が毎年動く決まり」・4.2節・3.2節）。
// 期待する決まりは企画書・docs/api.md・docs/backlog.md「T-152 の完了条件」から写す：
//   (a) 年をまたいで人気・話題性・格が変わらなかった歌手は、相場が変わらない（毎年の乱数で引き直さない）
//   (b) 話題性と格が変わらず人気が上がった歌手の相場は下がらない。人気が下がった歌手の相場は上がらない
//   (c) 相場はいつも singer.fee.range の中、fee.decimals の刻み
//   (d) 格が上がると相場が上がる向き（fee.tierRate）
//   2  年の途中（勢い・人気の上下、週刊誌の報道、発表の話題性）では相場が動かない
//   3  生まれのとき（create）の state と乱数は T-151 と同じ（個人差のキー feeJitter を除く）
// 「年をまたいで」の比べ方：相場を決めた時どうし（Y 年の始め＝create か nextYear の直後 → Y+1 年の始め）。
// 年の途中で人気が動いた分は、その年の相場には入らず、翌年の相場に入る（D-043 の理由の文）ので、
// Y 年の結果（nextYear の前）と Y+1 年の始めを比べる読み方では (a)(b) は言えない（報告の「あいまいな点」）。
// 数は config の仮の値なので、値そのものではなく「向き」「幅の中か」「式と同じか」を見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, m5Values } = require('../helpers/engine.js');
const { dropPlan } = require('../helpers/plan.js'); // T-721（企画書16.9）
const { beforeCards, beforeForecast, withCard } = require('../helpers/offer.js'); // T-717：頼めるのは札の歌手だけ（企画書16.8）

const Dopa = loadEngine();
const U = Dopa.engine;
const G = Dopa.growth;
const S = Dopa.singers;
const config = structuredClone(Dopa.config);
const f = config.singer.fee;
const plain = (v) => JSON.parse(JSON.stringify(v));
const TIERS = config.tiers.map((t) => t.key);

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}

function onStep(f2) {
  return Math.abs(f2 * 10 ** f.decimals - Math.round(f2 * 10 ** f.decimals)) < 1e-9;
}

// 相場が幅の中・刻みにそろい、年の始めの値（人気・話題性・格・個人差）の式と同じ
function checkFees(D, state, label) {
  const ff = D.config.singer.fee;
  for (const s of state.singers) {
    assert.equal(typeof s.feeJitter, 'number', `${label}：${s.id} に個人差がある`);
    assert.ok(s.feeJitter >= -ff.spread && s.feeJitter <= ff.spread, `${label}：${s.id} feeJitter=${s.feeJitter}`);
    assert.ok(s.fee >= ff.range[0] && s.fee <= ff.range[1], `${label}：${s.id} fee=${s.fee}`);
    assert.ok(onStep(s.fee), `${label}：${s.id} 刻み fee=${s.fee}`);
    assert.equal(s.fee, D.singers.feeAt(s.popularity, s.buzz, D.singers.tierOf(s.appearances), s.feeJitter, s.trait), `${label}：${s.id} 相場は年の始めの値の式`);
  }
}

// actions の先頭で years 年目の結果まで回す。更迭の年は growth.test.mjs の playYears と同じく「目標に届かず」に書き換えて続ける。
// onYearStart(state)：create の直後と nextYear の直後。onInYear(before, after, events)：nextYear 以外の操作の前後
function playYears(E, seed, years, { onYearStart, onInYear } = {}) {
  let s = E.create({ seed });
  if (onYearStart) onYearStart(s);
  for (let i = 0; i < 200000; i += 1) {
    if (s.phase === 'result') {
      if (s.year >= years) return s;
      const x = plain(s);
      if (x.judged.verdict === 'fired') {
        x.judged.verdict = 'warned';
        x.missStreak = 1;
      }
      const r = E.apply(x, { type: 'nextYear' });
      assert.notEqual(r.events[0].type, 'rejected');
      s = r.state;
      if (onYearStart) onYearStart(s);
      continue;
    }
    const r = E.apply(s, E.actions(s)[0]);
    assert.notEqual(r.events[0] && r.events[0].type, 'rejected', s.phase);
    if (onInYear) onInYear(s, r.state, r.events);
    s = r.state;
  }
  throw new Error('歩数の上限');
}

function byId(state) {
  const m = {};
  for (const s of state.singers) m[s.id] = s;
  return m;
}

// 年をまたいだ歌手ごとに (a)(b) を数える（相場を決めた時どうし）
function tally(prev, next, out) {
  const a = byId(prev);
  for (const y of next.singers) {
    const x = a[y.id];
    if (!x) continue;
    if (x.buzz !== y.buzz || S.tierOf(x.appearances) !== S.tierOf(y.appearances)) continue;
    if (y.popularity > x.popularity) {
      out.up += 1;
      assert.ok(y.fee >= x.fee, `${y.id}：人気 ${x.popularity}→${y.popularity} で相場 ${x.fee}→${y.fee}（下がった）`);
    } else if (y.popularity < x.popularity) {
      out.down += 1;
      assert.ok(y.fee <= x.fee, `${y.id}：人気 ${x.popularity}→${y.popularity} で相場 ${x.fee}→${y.fee}（上がった）`);
    } else {
      out.same += 1;
      assert.equal(y.fee, x.fee, `${y.id}：人気・話題性・格が同じで相場 ${x.fee}→${y.fee}`);
    }
  }
}

// 年をまたぐ育ちだけを直に呼ぶための、数値が動かない世界（ぶれ 0・戻り 0・引退とデビューなし・相性の入れかわりなし）
function stillEngine() {
  return engineWith((c) => {
    for (const k of ['popularity', 'skill', 'buzz']) {
      c.growth.drift[k].rate = 0;
      c.growth.drift[k].noise = 0;
    }
    c.growth.drift.stability.rate = 0;
    c.growth.farewell.max = 0;
    c.growth.debut.count = [0, 0];
    c.growth.roster.min = 0;
    c.growth.relations.fade = 0;
  });
}

function stillState(D, seed) {
  const roster = D.singers.fromSeed(seed);
  return { year: 2, singers: roster.singers, relations: roster.relations, nextSingerId: roster.nextId, farewellHints: [], farewells: [], show: { results: [] } };
}

// ---------------------------------------------------------------------------
// 式（singers.feeAt。乱数を引かない）
// ---------------------------------------------------------------------------

test('feeAt：人気が上がれば相場は下がらず、格が上がれば相場は下がらない。幅の中で刻みにそろう（(b)(c)(d) の式の向き）', () => {
  let tierUp = 0;
  for (const jitter of [-f.spread, -f.spread / 2, 0, f.spread / 3, f.spread]) {
    for (let buzz = config.singer.statRange.buzz[0]; buzz <= config.singer.statRange.buzz[1]; buzz += 7) {
      for (const tier of TIERS) {
        let last = -Infinity;
        for (let p = config.singer.statRange.popularity[0]; p <= config.singer.statRange.popularity[1]; p += 1) {
          const v = S.feeAt(p, buzz, tier, jitter);
          assert.ok(v >= f.range[0] && v <= f.range[1] && onStep(v), `fee=${v}`);
          assert.ok(v >= last, `人気 ${p} で相場が下がった（${last}→${v}）`);
          last = v;
        }
      }
      for (let p = config.singer.statRange.popularity[0]; p <= config.singer.statRange.popularity[1]; p += 5) {
        for (let i = 1; i < TIERS.length; i += 1) {
          const lo = S.feeAt(p, buzz, TIERS[i - 1], jitter);
          const hi = S.feeAt(p, buzz, TIERS[i], jitter);
          assert.ok(hi >= lo, `格 ${TIERS[i - 1]}→${TIERS[i]} で相場が下がった（${lo}→${hi}）`);
          if (hi > lo) tierUp += 1;
        }
      }
    }
  }
  assert.ok(tierUp > 0, '格が上がって相場が上がる組がある');
  // 格の倍率は初出場 < 常連 < 大御所（育てて大物になるほど高くなる）
  for (let i = 1; i < TIERS.length; i += 1) assert.ok(f.tierRate[TIERS[i]] > f.tierRate[TIERS[i - 1]]);
  assert.ok(f.perPopularity > 0);
});

test('feeAt：乱数を引かず、feeOf（個人差を1つ引く）と同じ式。feeOf は T-151 と同じく float を1つだけ引く', () => {
  for (const seed of [1, 2, 3]) {
    const a = Dopa.rng.create(seed);
    const b = Dopa.rng.create(seed);
    const fee = S.feeOf(a, 60, 40, 'regular');
    const jitter = b.float(-f.spread, f.spread);
    assert.equal(fee, S.feeAt(60, 40, 'regular', jitter));
    assert.equal(a.save(), b.save(), 'feeOf は乱数を1つだけ引く');
  }
});

// ---------------------------------------------------------------------------
// (a)(b)(d)：年をまたぐとき（growth.nextYear を直に呼ぶ。数値が動かない世界で、数値だけを手で動かす）
// ---------------------------------------------------------------------------

test('(a) 年をまたいで人気・話題性・格が変わらなかった歌手は、何年たっても相場が変わらない（毎年の乱数で引き直さない）', () => {
  const D = stillEngine();
  for (const seed of [1, 2, 3, 4, 5]) {
    let state = stillState(D, seed);
    const first = plain(state.singers);
    const rng = D.rng.create(seed + 77);
    for (let y = 0; y < 10; y += 1) {
      state = plain(state);
      state.year += 1;
      D.growth.nextYear(state, rng);
    }
    assert.equal(state.singers.length, first.length);
    for (let i = 0; i < first.length; i += 1) {
      const x = first[i];
      const s = state.singers[i];
      assert.equal(s.id, x.id);
      assert.deepEqual([s.popularity, s.buzz, s.appearances], [x.popularity, x.buzz, x.appearances]);
      assert.equal(s.fee, x.fee, `${s.id}：相場 ${x.fee}→${s.fee}`);
      assert.equal(s.feeJitter, x.feeJitter, '個人差は年をまたいで残る');
    }
  }
});

test('(b) 話題性と格が変わらず、人気が上がった歌手の相場は下がらず、下がった歌手の相場は上がらない（年の途中で動いた人気は翌年の相場に入る）', () => {
  const D = stillEngine();
  let rose = 0;
  let fell = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const before = stillState(D, seed);
    const state = plain(before);
    const pr = config.singer.statRange.popularity;
    // 年の途中の勢い・人気の上下（育成スピン）のかわりに、人気を手で動かす（偶数番目は上げ、奇数番目は下げる）
    state.singers.forEach((s, i) => {
      s.popularity = Math.max(pr[0], Math.min(pr[1], s.popularity + (i % 2 === 0 ? 1 + (i % 9) : -(1 + (i % 7)))));
    });
    const moved = plain(state.singers);
    state.year += 1;
    D.growth.nextYear(state, D.rng.create(seed));
    state.singers.forEach((s, i) => {
      const x = before.singers[i];
      assert.equal(s.popularity, moved[i].popularity, '数値が動かない世界');
      assert.equal(s.buzz, x.buzz);
      if (s.popularity > x.popularity) {
        assert.ok(s.fee >= x.fee, `${s.id}：人気 ${x.popularity}→${s.popularity}、相場 ${x.fee}→${s.fee}`);
        if (s.fee > x.fee) rose += 1;
      } else if (s.popularity < x.popularity) {
        assert.ok(s.fee <= x.fee, `${s.id}：人気 ${x.popularity}→${s.popularity}、相場 ${x.fee}→${s.fee}`);
        if (s.fee < x.fee) fell += 1;
      } else {
        assert.equal(s.fee, x.fee);
      }
    });
  }
  assert.ok(rose > 0, '人気が上がって相場が上がった歌手がいる（人気に合わせて動く）');
  assert.ok(fell > 0, '人気が下がって相場が下がった歌手がいる');
});

test('(d) 本番で歌って格が上がった歌手は、人気・話題性が同じなら相場が下がらない（上がる歌手がいる。育てて大物になるほど高くなる）', () => {
  const D = stillEngine();
  const borders = config.tiers.map((t) => t.minAppearances);
  let up = 0;
  let crossed = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const before = stillState(D, seed);
    const state = plain(before);
    // 全員を、次の格の境目の1つ手前に置いて、全員が歌ったことにする（出場回数を変えたので、その出場回数での相場を前の値にする）
    state.singers.forEach((s, i) => {
      const b = borders[1 + (i % (borders.length - 1))];
      s.appearances = b - 1;
      s.fee = D.singers.feeAt(s.popularity, s.buzz, D.singers.tierOf(s.appearances), s.feeJitter, s.trait); // T-617：持ち味（堅実で安い）つきの式
    });
    const prev = plain(state.singers);
    state.show = { results: state.singers.map((s) => ({ singerId: s.id })) };
    state.year += 1;
    D.growth.nextYear(state, D.rng.create(seed));
    state.singers.forEach((s, i) => {
      const x = prev[i];
      const t0 = D.singers.tierOf(x.appearances);
      const t1 = D.singers.tierOf(s.appearances);
      assert.notEqual(t0, t1, '格が上がった');
      assert.ok(TIERS.indexOf(t1) > TIERS.indexOf(t0));
      crossed += 1;
      assert.ok(s.fee >= x.fee, `${s.id}：格 ${t0}→${t1}、相場 ${x.fee}→${s.fee}`);
      if (s.fee > x.fee) up += 1;
    });
  }
  assert.ok(crossed > 0);
  assert.ok(up > crossed / 2, `格が上がって相場が上がった歌手が半分より多い（${up}/${crossed}）`);
});

// ---------------------------------------------------------------------------
// 通しで（年の進行ごと回す）：相場は年の始めの値の式どおり、(a)(b) の向き、(c) 幅と刻み、2 年の途中で動かない
// ---------------------------------------------------------------------------

test('通しで：相場は年の始めの（人気・話題性・格・個人差）の式どおりで、幅と刻みの中。年をまたいで (a)(b) の向き。デビューした歌手も個人差を持つ（6 シード × 4年）', () => {
  const out = { up: 0, down: 0, same: 0 };
  let debuts = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let prev = null;
    playYears(U, seed, 4, {
      onYearStart: (s) => {
        checkFees(Dopa, s, `シード ${seed} ${s.year}年目`);
        if (prev) {
          tally(prev, s, out);
          const old = byId(prev);
          debuts += s.singers.filter((x) => !old[x.id]).length;
        }
        prev = plain(s);
      },
    });
  }
  assert.ok(debuts > 0, 'デビューした歌手がいる');
  assert.ok(out.up + out.down > 0, `話題性と格が同じで人気が動いた歌手がいる（${JSON.stringify(out)}）`);
});

// T-701（企画書16.1）：育成スピンがなくなったので、育成スピンの回数と動きの確かめ（trainSteps・trainMoved）を外した
// T-704（企画書16.7「急上昇では、その歌手の相場が上がる（上がるだけ）」。D-075 H1）：前の期待「年の途中で相場は動かない」→ 新しい期待「急上昇した歌手の
// 相場だけが、生まれの式の額まで上がる。ほかは動かない」
test('2 年の途中（勢い・人気の上下、週刊誌の報道、発表の話題性）では、人気・話題性が動いても相場は動かない。動くのは急上昇した歌手だけで、上がるだけ（6 シード × 2年）', () => {
  let movedStats = 0;
  let surged = 0;
  let steps = 0;
  for (const seed of [11, 12, 13, 14, 15, 16]) {
    playYears(U, seed, 2, {
      onInYear: (before, after, events) => {
        const up = {};
        for (const e of events) if (e.type === 'surged') up[e.singerId] = e.fee.after;
        const a = byId(before);
        for (const s of after.singers) {
          const x = a[s.id];
          assert.ok(x, '年の途中で顔ぶれは変わらない');
          if (x.popularity !== s.popularity || x.buzz !== s.buzz) movedStats += 1;
          if (up[s.id] !== undefined) {
            assert.equal(s.fee, up[s.id]);
            assert.ok(s.fee >= x.fee, `${s.id}：急上昇で相場が下がった`);
            surged += 1;
          } else assert.equal(s.fee, x.fee, `${s.id}：${before.phase} で相場 ${x.fee}→${s.fee}`);
          assert.equal(s.feeJitter, x.feeJitter);
        }
        steps += 1;
      },
    });
  }
  assert.ok(steps > 0);
  assert.ok(movedStats > 0, '年の途中で人気・話題性が動いた歌手がいる（見ていることが空でない）');
  assert.ok(surged > 0, '急上昇した歌手がいる（見ていることが空でない）');
});

test('2 打診の額は、年の途中で人気が上がっても、その年の始めの相場から出す（相場 × 提示の倍率）', () => {
  let s = U.create({ seed: 5 });
  while (s.phase !== 'offer') s = U.apply(s, U.actions(s)[0]).state;
  const x = plain(s);
  // T-703（企画書16.2）：声がけした歌手には打診しないので、出場がまだ決まっていない先頭の歌手で見る（前：顔ぶれの先頭）
  const one = x.singers.find((q) => !x.cast.some((c) => c.id === q.id));
  const id = one.id;
  const fee0 = one.fee;
  const amount0 = Dopa.casting.amountOf(one, 'standard');
  // 年の途中の上下のかわりに、人気と話題性を手で上げる（相場は動かさない）
  one.popularity = config.singer.statRange.popularity[1];
  one.buzz = config.singer.statRange.buzz[1];
  const r = U.apply(withCard(Dopa, x, id), { type: 'offer', singerId: id, fee: 'standard' });
  const offered = r.events.find((e) => e.type === 'offered');
  assert.ok(offered, JSON.stringify(r.events[0]));
  assert.equal(offered.amount, amount0);
  assert.equal(r.state.singers.find((q) => q.id === id).fee, fee0);
});

// ---------------------------------------------------------------------------
// 3：生まれのときは変えない（create の state は T-151 と同じ。個人差のキーを除く）。乱数の順（dev-engine の案：前と同じ数を引いて捨てる）
// ---------------------------------------------------------------------------

// T-151（00fe99f）の create の state（JSON。歌手の feeJitter を除く）の sha256 の頭16桁と、state.rng。
// T-152 の作業の前に HEAD で測った値（docs/backlog.md「T-152 の完了条件」3）
const CREATE_AT_00FE99F = {
  1: { hash: 'b4c3268bc9c777e3', rng: 2497037481 },
  2: { hash: 'a71f7e474d01c5f3', rng: 1865201812 },
  3: { hash: '9ede294161b3cdec', rng: 1233366143 },
  7: { hash: '3615a02950370bce', rng: 2497037487 },
  42: { hash: '15d4c7973d53f596', rng: 1233366182 },
  12345: { hash: 'b50169f7d8c07e85', rng: 2497049825 },
};

const sha16 = (v) => createHash('sha256').update(JSON.stringify(v)).digest('hex').slice(0, 16);

// T-602（15.1）：固定の値は顔ぶれ24組で測った値なので、T-601 までの値（m5Values）のエンジンで create する（乱数の引く順は変えていない）
const M5 = beforeForecast(beforeCards(engineWith(m5Values))); // T-717・T-729：固定の値は、どの頼める歌手にも頼めて、おまかせが世代を1人だけ見たころの値

test('3 create の state は T-151 と同じ（歌手の個人差のキー feeJitter を除く）。相場は生まれの個人差の式どおり', () => {
  for (const [seed, want] of Object.entries(CREATE_AT_00FE99F)) {
    const s = plain(M5.engine.create({ seed: Number(seed) }));
    checkFees(M5, s, `シード ${seed}`); // T-617：M5 の値のエンジン（持ち味の効き目なし）の式で見る
    assert.equal(s.rng, want.rng, `シード ${seed}：create のあとの乱数`);
    // T-701（企画書16.1）：T-153 で足したキー（state.train と counts.spins.train）がなくなった（前の期待：null と 0 で、除いて比べた）
    assert.ok(!('train' in s) && !('train' in s.counts.spins));
    // T-716（企画書16.8）で足したキー（出演交渉で回した組・リーチの組の数。年の始めは 0）を除く
    assert.deepEqual([s.counts.spins.booking, s.counts.spins.bookingReach], [0, 0]);
    delete s.counts.spins.booking;
    delete s.counts.spins.bookingReach;
    // T-703（企画書16.2）で足したキー（声がけ。年の始めは空）を除く
    assert.deepEqual([s.booking, s.bookings], [null, []]);
    delete s.booking;
    delete s.bookings;
    // T-704（企画書16.3）で足したキー（約束を破られた歌手。はじめは空）を除く
    assert.deepEqual(s.grudges, []);
    delete s.grudges;
    // D-079（企画書16.4）で足したキー（今年の話題。年の始めは空）を除く
    assert.deepEqual(s.surged, []);
    delete s.surged;
    // T-705（企画書16.5）で足したキー（引退を宣言した歌手。年の始めは空）を除く
    assert.deepEqual(s.retiring, []);
    delete s.retiring;
    // T-706（企画書16.5）で足したキー（活動自粛になった歌手。年の始めは空）を除く
    assert.deepEqual(s.suspended, []);
    delete s.suspended;
    // T-707（企画書15.6）で足したキー（スポンサーの縛り。年の始めは空）を除く
    assert.deepEqual(s.binds, []);
    delete s.binds;
    // T-707（縛りを破って降りられたスポンサー。年の始めは空）も除く
    assert.deepEqual(s.broken, []);
    delete s.broken;
    dropPlan(s); // T-721（企画書16.9）で足したキー（今年の空気と企画・司会、去年の企画、当たった組の数。本筋の乱数は引かない）も除く
    // T-617（企画書15.2a）で足したキー（star・trait・face。名物歌手の印・持ち味・顔）も除く。持ち味は名前の流れで名前のあとに引き、
    // 顔は乱数を引かないので、除けば T-151 と同じ
    for (const x of s.singers) {
      assert.deepEqual(Object.keys(x), ['id', 'name', 'genre', 'appearances', 'popularity', 'skill', 'buzz', 'stability', 'fee', 'feeJitter', 'reach', 'star', 'trait', 'face']);
      delete x.feeJitter;
      delete x.star;
      delete x.trait;
      delete x.face;
    }
    assert.equal(sha16(s), want.hash, `シード ${seed}：create の state`);
  }
});

test('3 個人差は view に出さない（view の singer は T-151 と同じキー）', () => {
  const s = U.create({ seed: 3 });
  const v = U.view(s);
  for (const x of v.singers) assert.ok(!('feeJitter' in x), 'view の singer に feeJitter がない');
  assert.equal(v.singers.length, s.singers.length);
});

// T-151（00fe99f）で、1年目の結果（actions の先頭で回す）から nextYear したあとの state.rng と、歌手（fee・feeJitter を除く）の sha256 の頭16桁。
// 年をまたぐときのギャラの float は「引いて使わない」（dev-engine の案）ので、乱数と歌手のほかの数値は T-151 と同じで、変わるのは相場だけ
const NEXTYEAR_AT_00FE99F = {
  7: { rng: 3101898754, hash: '1374d569b7c78339' },
  8: { rng: 2534004282, hash: '58dfb0856154ef44' },
  9: { rng: 2342180692, hash: '7fb2db7d596f52b5' },
};

// 固定の値は育成スピンのない暦（T-151）で測った値。T-153〜T-700 は育成スピンを予定のイベントから外したエンジンで比べた。T-701（企画書16.1）で
// 育成スピンがなくなったので、T-601 までの値（m5Values。T-602 の15.1。上の M5）のエンジンでそのまま同じになる

test('乱数の順：年をまたぐときも T-151 と同じ数を引く（ギャラの float を引いて使わない）。1年目の結果からの nextYear の乱数と、歌手の相場のほかは T-151 と同じ', () => {
  const U = M5.engine;
  for (const [seed, want] of Object.entries(NEXTYEAR_AT_00FE99F)) {
    let s = U.create({ seed: Number(seed) });
    while (s.phase !== 'result') s = U.apply(s, U.actions(s)[0]).state;
    const x = plain(s);
    if (x.judged.verdict === 'fired') {
      x.judged.verdict = 'warned';
      x.missStreak = 1;
    }
    const r = U.apply(x, { type: 'nextYear' });
    assert.equal(r.state.rng, want.rng, `シード ${seed}：nextYear のあとの乱数`);
    const singers = plain(r.state.singers);
    checkFees(M5, r.state, `シード ${seed}`); // T-617：M5 の値のエンジン（持ち味の効き目なし）の式で見る
    for (const y of singers) {
      delete y.fee;
      delete y.feeJitter;
      // T-617（企画書15.2a）で足したキー（名物歌手の印・持ち味・顔）を除く（持ち味は名前の流れで名前のあと、顔は乱数なし）
      delete y.star;
      delete y.trait;
      delete y.face;
    }
    assert.equal(sha16(singers), want.hash, `シード ${seed}：歌手の相場のほかの数値`);
  }
});

test('乱数の順：相場の決め方は乱数の続きに効かない（個人差を変えても、nextYear のあとの乱数と、相場のほかは同じ）', () => {
  for (const seed of [1, 2]) {
    const roster = S.fromSeed(seed);
    const base = { year: 2, singers: roster.singers, relations: roster.relations, nextSingerId: roster.nextId, farewellHints: [], farewells: [], show: { results: [] } };
    const a = plain(base);
    const b = plain(base);
    for (const s of b.singers) s.feeJitter = -s.feeJitter;
    const ra = Dopa.rng.create(seed + 5);
    const rb = Dopa.rng.create(seed + 5);
    G.nextYear(a, ra);
    G.nextYear(b, rb);
    assert.equal(ra.save(), rb.save());
    const strip = (st) => st.singers.map((s) => Object.assign({}, s, { fee: 0, feeJitter: 0 }));
    assert.deepEqual(strip(a), strip(b));
  }
});
