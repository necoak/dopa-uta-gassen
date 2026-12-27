// 出演交渉のスロットと、本番の上乗せ（T-716 の2回目。企画書16.8「出演交渉のスロット」、D-086・D-087、docs/api.md 12.9、docs/backlog.md「T-716 の完了条件」6〜10）。
// 期待する決まりは企画書と docs/api.md の文から写す。確率・上乗せ・秒数は仮なので config から読む。
// T-734（企画書16.12）：出演交渉は1年に3回（5月・8月・9月）。どの回も同じ2段で回すので、(1)・(3)・(7)・(8) は3回とも見る。
// なくしたもの：作戦（pickTactic）と、sim の遊び方「手堅く・一発狙い」（作戦がなくなった。遊び方「おすすめのまま」が残る。(9)）。
// (1) 回して閉じる2段　(2) 乱数1つから決まる結果　(3) 出る割合　(4) 本番の上乗せ　(5) 消える・残る　(6) 画面に出す値　(7) 知らせだけの画面と秒数　(8) 履歴と保存　(9) sim の参考の行

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { noRules, noAir } = require('../helpers/plan.js'); // T-721（企画書16.9）
const { plain } = require('../helpers/rounds.js');
const { draftOf, unpick, pickColumn, closeBooking, toRound } = require('../helpers/booking.js');
const T609 = require('./fixtures/t609-save.json'); // スロットのない版で書いた保存

function engineWith(patch) {
  const D = loadEngine();
  noRules(D.config); // T-721（企画書16.9）：ここではいつもの年の数だけを見る（企画の決まりを入れた数は plan-t721.test.mjs）
  patch(D.config);
  return D;
}
const Dopa = engineWith(() => {});
const U = Dopa.engine;
const B = Dopa.booking;
const config = structuredClone(Dopa.config);
const C = config.booking;
const NEED = config.cast.perTeam * 2;
const r1 = (x) => Math.round(x * 10) / 10;
const sum = (list) => list.reduce((a, b) => a + b, 0);
// 降板・活動自粛・引退宣言・スポンサーのニュースのない年（上乗せだけを見る足場）
const quiet = (c) => {
  noAir(c); // T-722：空気の上乗せと裏番組（当たった歌手の時間は取られない局がある）を止めて、当たりの上乗せだけを見る
  c.trouble.heavy.maxPerYear = 0;
  c.trouble.suspension.rate = 0;
  c.growth.farewell.announce.rate = 0;
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
};
const QUIET = engineWith(quiet);
const step = (s, a, E = U) => {
  const r = E.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
  return r;
};
function run(s, stop, E = U, seen) {
  let x = s;
  for (let i = 0; i < 20000 && !stop(x); i += 1) {
    const r = step(x, E.actions(x)[0], E);
    if (seen) seen(x, r);
    x = r.state;
  }
  assert.ok(stop(x), `${x.phase} で止まらない`);
  return x;
}
const ROUNDS = ['booking', 'summer', 'trend'];
// 今年の回 key の出演交渉を開いたところ（前の回はおすすめのまま）
const opened = (seed, E = U, key = 'booking') => toRound(E, E.create({ seed }), key);
const spun = (seed, E = U, key = 'booking') => step(opened(seed, E, key), { type: 'proceed' }, E);
// 3回とも、段 tier の札を選んで閉じたところ
const columnYear = (seed, E, tier) => ROUNDS.reduce((s, key) => closeBooking(E, pickColumn(E, toRound(E, s, key), tier)).state, E.create({ seed }));
// 閉じた state の、id の歌手のスロットの結果を書き換える（段と当たり外れだけを替えて、ほかを同じにするための足場）
function rigged(state, id, hit) {
  const s = plain(state);
  const b = s.bookings.find((x) => x.singerId === id);
  b.hit = hit;
  b.boost = hit ? C.tiers.find((t) => t.key === b.tier).value : 0;
  return s;
}

// ---------------------------------------------------------------------------
// (1) 回して閉じる（企画書16.8「主ボタンで、選んだ歌手の分だけスロットが順に回る」「外れても損はなく、出演は決まる」）
// ---------------------------------------------------------------------------

test('(1) 3回とも、1回目の決定で回る：bookingSpun だけが出て、選んだ歌手ごとの結果が曲順の前から並ぶ。お金・約束・履歴・日は動かず、もう選び直せない', () => {
  for (let seed = 1; seed <= 30; seed += 1) for (const key of ROUNDS) {
    const s = opened(seed, U, key);
    const draft = draftOf(U, s);
    const r = step(s, { type: 'proceed' });
    assert.deepEqual(plain(r.events.map((e) => e.type)), ['bookingSpun']);
    const e = r.events[0];
    assert.equal(e.round, key);
    assert.deepEqual(plain(e.spins.map((x) => [x.slot, x.singerId])), C.slots.filter((x) => draft[x.key]).map((x) => [x.key, draft[x.key]]));
    for (const x of e.spins) {
      const card = U.view(s).booking.rows.flatMap((q) => q.cards).find((q) => q.singerId === x.singerId);
      assert.deepEqual([x.tier, x.prob, x.value], [card.tier, card.prob, card.value], '回る前に見せた確率と上乗せのとおり');
    }
    const hits = e.spins.filter((x) => x.hit);
    assert.deepEqual([e.count, e.total], [hits.length, r1(sum(hits.map((x) => x.value)))]);
    // 動くのは stage・spins・乱数・回した数だけ
    const back = plain(r.state);
    assert.equal(back.booking.stage, 'spun');
    assert.deepEqual(back.booking.spins, plain(e.spins));
    // 数は1年分を足していく（T-734）
    assert.equal(back.counts.spins.booking, s.counts.spins.booking + e.spins.length);
    assert.equal(back.counts.spins.bookingRounds, s.counts.spins.bookingRounds + 1);
    assert.equal(back.counts.spins.bookingReach, s.counts.spins.bookingReach + e.spins.filter((x) => x.reels[0] === x.reels[1]).length, 'はじめの2つがそろった組（当たり・リーチ）');
    back.booking.stage = 'pick';
    back.booking.spins = null;
    back.rng = s.rng;
    back.counts.spins = plain(s.counts.spins);
    assert.equal(back.hitCount, s.hitCount + e.count); // T-721：当たった組の数（3回の合計）
    back.hitCount = s.hitCount;
    assert.deepEqual(back, plain(s));
    assert.deepEqual(plain(U.actions(r.state)), [{ type: 'proceed' }]);
    const a = s.booking.rows[0].cards[0].singerId;
    for (const x of [{ type: 'toggleCandidate', singerId: a }]) {
      const no = U.apply(r.state, x);
      assert.equal(no.events[0].type, 'rejected');
      assert.equal(no.state, r.state);
    }
  }
});

test('(1) 3回とも、2回目の決定で閉じる：いままでと同じ並びで、お金の行・約束・予算の残りは当たり外れによらない。bookings に結果が写り、乱数は引かない', () => {
  for (let seed = 1; seed <= 30; seed += 1) for (const key of ROUNDS) {
    const s = opened(seed, U, key);
    const v = U.view(s);
    const a = step(s, { type: 'proceed' }).state;
    const r = step(a, { type: 'proceed' });
    assert.deepEqual(plain(r.events.map((e) => e.type)).slice(0, 1), ['bookingClosed']);
    assert.equal(r.state.rng, a.rng);
    assert.equal(r.state.booking, null);
    assert.equal(Dopa.money.left(r.state.money), v.booking.leftAfterBreaks, '回す前に見せた見込みのとおり');
    const mine = r.state.bookings.filter((b) => !s.bookings.some((x) => x.singerId === b.singerId)); // この回の分
    assert.deepEqual(plain(mine.map((b) => [b.slot, b.singerId, b.tier, b.prob, b.hit, b.boost])), plain(a.booking.spins.map((x) => [x.slot, x.singerId, x.tier, x.prob, x.hit, x.hit ? x.value : 0])));
    // 全部外れでも、全員が同じ約束・同じ額
    const miss = plain(a);
    for (const x of miss.booking.spins) x.hit = false;
    const m = step(miss, { type: 'proceed' }).state;
    assert.deepEqual(plain(m.money), plain(r.state.money));
    assert.deepEqual(plain(m.bookings).map((b) => Object.assign(b, { hit: 0, boost: 0 })), plain(r.state.bookings).map((b) => Object.assign(b, { hit: 0, boost: 0 })));
  }
});

test('(1) だれも選んでいなければ、回さずに1回で閉じる（3回とも）。乱数も引かない', () => {
 for (const key of ROUNDS) {
  const s = unpick(U, opened(2, U, key));
  const r = step(s, { type: 'proceed' });
  assert.equal(r.events[0].type, 'bookingClosed');
  assert.ok(!r.events.some((e) => e.type === 'bookingSpun'));
  assert.equal(r.state.rng, s.rng);
  assert.notEqual(r.state.phase, 'booking');
  assert.deepEqual(plain(r.state.counts.spins), plain(s.counts.spins));
 }
});

test('(1) 乱数は選んだ組の数だけ、1組に1つずつ、回る順に引く。同じ state なら同じ結果', () => {
  for (let seed = 1; seed <= 20; seed += 1) for (const key of ROUNDS) {
    const s = opened(seed, U, key);
    const picked = Object.values(draftOf(U, s));
    const some = unpick(U, s, picked.slice(0, seed % picked.length)); // 1組は残す
    const n = Object.keys(draftOf(U, some)).length;
    const rng = Dopa.rng.create(some.rng);
    const values = Array.from({ length: n }, () => rng.next());
    const r = step(some, { type: 'proceed' });
    assert.equal(r.state.rng, rng.save(), `${n}組`);
    for (const [i, x] of r.state.booking.spins.entries()) assert.deepEqual(plain({ hit: x.hit, reach: x.reach, reels: x.reels }), plain(B.spinOf({ prob: x.prob, symbol: Dopa.util.find(Dopa.config.booking.tiers, x.tier).symbol }, values[i]))); // T-734：確率は札の数（夏フェスの1位は2倍）
    assert.equal(JSON.stringify(step(some, { type: 'proceed' })), JSON.stringify(r));
  }
});

// ---------------------------------------------------------------------------
// (2) 1つの乱数から決まる結果（docs/api.md 12.9）
// ---------------------------------------------------------------------------

test('(2) 当たりは3つともその段の目。リーチははじめの2つがその段の目で3つ目が違う。はずれははじめの2つが違う。見せた目と当たり外れが食い違わない', () => {
  const N = 6000;
  for (const tier of C.tiers) {
    const reels = { hit: new Set(), reach: new Set(), miss: new Set() };
    const n = { hit: 0, reach: 0, miss: 0 };
    for (let i = 0; i < N; i += 1) {
      const r = i / N;
      const x = plain(B.spinOf(tier, r));
      assert.equal(x.reels.length, 3);
      for (const k of x.reels) assert.ok(C.spin.symbols.includes(k));
      const [a, b, c] = x.reels;
      const kind = x.hit ? 'hit' : x.reach ? 'reach' : 'miss';
      assert.equal(x.hit, r < tier.prob);
      assert.equal(x.hit, a === b && b === c, '3つそろうのは当たりだけ');
      if (x.hit) assert.equal(a, tier.symbol);
      if (x.reach) assert.ok(!x.hit && a === tier.symbol && b === tier.symbol && c !== a);
      if (kind === 'miss') assert.notEqual(a, b);
      reels[kind].add(x.reels.join());
      n[kind] += 1;
    }
    const near = (a, b) => assert.ok(Math.abs(a - b) < 0.001, `${tier.key} ${a} ${b}`);
    near(n.hit / N, tier.prob);
    near(n.reach / (n.reach + n.miss), C.spin.reachRate);
    assert.equal(reels.reach.size, C.spin.symbols.length - 1, 'リーチの最後の目は、違う目の全部が出る');
    assert.ok(reels.miss.size >= C.spin.symbols.length * (C.spin.symbols.length - 1), 'はずれの目は決まりきらない');
  }
  assert.ok(B.spinOf(C.tiers[0], 1 - Number.EPSILON).reels.every(Boolean), '乱数の端でも目がある');
});

// ---------------------------------------------------------------------------
// (3) 遊んだときに出る割合（企画書16.8「本命・対抗・大穴」の確率）
// ---------------------------------------------------------------------------

test('(3) 札に出した確率どおりに当たり、外れのうち reachRate がリーチになる（それぞれの段で 4000回ほど。3回の札の全部。夏フェスの1位は2倍の確率どおり）', () => {
  const start = Array.from({ length: 60 }, (x, i) => ROUNDS.map((key) => opened(i + 1, U, key))).flat();
  let boosted = 0;
  for (const tier of C.tiers) {
    const t = { n: 0, hit: 0, reach: 0, want: 0, spread: 0 };
    for (const s0 of start) {
      const s = plain(pickColumn(U, s0, tier.key));
      for (let k = 0; k < 18; k += 1) {
        s.rng = (s0.rng + k * 2654435761) >>> 0;
        for (const x of step(s, { type: 'proceed' }).state.booking.spins) {
          if (x.tier !== tier.key) continue;
          assert.equal(x.prob, s.season.fest && s.season.fest[0].singerId === x.singerId ? Math.min(0.95, tier.prob * 2) : tier.prob);
          if (x.prob !== tier.prob) boosted += 1;
          t.n += 1;
          t.want += x.prob;
          t.spread += x.prob * (1 - x.prob);
          if (x.hit) t.hit += 1;
          if (x.reach) t.reach += 1;
        }
      }
    }
    assert.ok(t.n >= 3500, `${t.n}`);
    assert.ok(Math.abs(t.hit - t.want) < 4 * Math.sqrt(t.spread), `${tier.key} 当たり ${t.hit} ${t.want}`);
    const [got, want, n] = [t.reach / (t.n - t.hit), C.spin.reachRate, t.n - t.hit];
    assert.ok(Math.abs(got - want) < 4 * Math.sqrt((want * (1 - want)) / n), `${tier.key} リーチ ${got} ${want}`);
  }
  assert.ok(boosted > 200, `${boosted}`);
});

// ---------------------------------------------------------------------------
// (4) 本番の上乗せ（企画書16.8「当たれば、本番でその歌手の時間の視聴率に上乗せ」「札の数字のとおりに効く（世代の取りこぼしで減らさない）」）
// ---------------------------------------------------------------------------

test('(4) 当たった歌手の時間だけ、自局の数字が札の数字のとおり上がる。ほかの組の時間・世代ごとの数字・他局・審査・出来・乱数は変わらない（取りこぼしのある年でも）', () => {
  const E = QUIET.engine;
  let lacking = 0;
  let checked = 0;
  for (let seed = 1; seed <= 120; seed += 1) { // T-734：12 → 36、T-739：36 → 120（10月のおまかせが足りない世代を埋めるので、取りこぼしの残る年が減った）
    // T-729：おすすめは世代の穴を空けにくいので、3回とも段ごとに選んで、取りこぼしのある年も作る
    const s = run(columnYear(seed, E, ['favorite', 'rival', 'longshot'][seed % 3]), (x) => x.phase === 'show', E);
    const factor = QUIET.show.shortfallFactor(s);
    if (factor < 0.95) lacking += 1;
    const b = s.bookings[seed % s.bookings.length];
    const off = s.bookings.reduce((x, y) => rigged(x, y.singerId, false), s);
    const on = rigged(off, b.singerId, true);
    const boost = C.tiers.find((t) => t.key === b.tier).value;
    const play = (state) => {
      const list = [];
      const end = run(state, (x) => x.show.index >= x.show.total, E, (x, r) => list.push(plain(r.events[0])));
      return { list, gens: plain(end.show.genTotals), rng: end.rng };
    };
    const [a0, a1] = [play(off), play(on)];
    const [p0, p1] = [a0.list, a1.list];
    assert.deepEqual([a1.gens, a1.rng], [a0.gens, a0.rng]);
    assert.equal(p1.length, NEED);
    for (const [i, e] of p1.entries()) {
      const mine = e.singerId === b.singerId;
      assert.deepEqual([e.hit, e.hitBoost], mine ? [true, boost] : [false, 0]);
      assert.deepEqual([p0[i].hit, p0[i].hitBoost], [false, 0]);
      assert.deepEqual([e.grade, e.score, e.closeBonus], [p0[i].grade, p0[i].score, p0[i].closeBonus]);
      for (const [k, pt] of e.curve.entries()) {
        const was = p0[i].curve[k];
        assert.deepEqual([pt.r1, pt.r2, pt.r3], [was.r1, was.r2, was.r3]);
        if (mine) {
          assert.ok(Math.abs(pt.us - Math.min(config.show.clamp[1], was.us + boost)) <= 0.1 + 1e-9, `seed ${seed} 係数 ${factor}：${was.us} → ${pt.us}（+${boost}）`);
          checked += 1;
        } else assert.equal(pt.us, was.us);
      }
    }
  }
  assert.ok(checked > 40);
  assert.ok(lacking >= 2, `足場：世代の取りこぼしのある年 ${lacking}`);
});

test('(4) 位置では変わらない：どの位置で歌っても同じ数。見込み（曲順の outlook の元）にも同じだけ入る', () => {
  const E = QUIET.engine;
  const s = run(opened(4, E), (x) => x.phase === 'order', E);
  const b = s.bookings[0];
  const on = rigged(s, b.singerId, true);
  const boost = on.bookings[0].boost;
  for (let i = 0; i < s.order.length; i += 1) {
    const x = plain(on);
    const at = x.order.indexOf(b.singerId);
    [x.order[at], x.order[i]] = [x.order[i], x.order[at]];
    const rows = E.view(x).order.slots;
    assert.equal(rows[i].hitBoost, boost);
    for (const q of rows) assert.equal(q.hitBoost, QUIET.booking.boostOf(x, q.singerId));
    const gain = QUIET.show.expectedAvg(x) - QUIET.show.expectedAvg(rigged(x, b.singerId, false));
    assert.ok(gain > 0 && gain < boost, `${gain}`);
    assert.ok(Math.abs(gain - boost / s.order.length) < (boost / s.order.length) * 0.35, `1組の時間の分：${gain}`);
  }
});

// ---------------------------------------------------------------------------
// (5) 消える・残る（企画書16.8「来られなくなったら（活動自粛・ほかの場での引退・取り消し・降板）消える」「上乗せは今年だけ」）
// ---------------------------------------------------------------------------

const hitOf = (E, s, id) => plain(E.view(s).singers.find((x) => x.id === id).hit);

test('(5) 取り消し・来ない引退・打診の前の活動自粛・降板：約束がなくなった歌手の上乗せは消え、ほかの歌手の分は残る', () => {
  const seen = { release: 0, away: 0, before: 0, dropout: 0 };
  const cases = [
    ['release', quiet, null],
    ['away', (c) => { quiet(c); c.growth.farewell.announce.rate = 1; c.growth.farewell.announce.lastStageBooked = 0; }, 'retireAnnounced'],
    ['before', (c) => { quiet(c); c.trouble.suspension.rate = 0.9; }, 'suspended'],
    ['dropout', (c) => { quiet(c); c.trouble.heavy.maxPerYear = 2; c.trouble.heavy.base = 0.05; c.trouble.dayChance = 0.2; }, 'troubleResolved'],
  ];
  for (const [name, patch, type] of cases) {
    const D = engineWith(patch);
    const E = D.engine;
    for (let seed = 1; seed <= 40 && seen[name] < 4; seed += 1) {
      let s = closeBooking(E, opened(seed, E)).state;
      s = s.bookings.reduce((x, b) => rigged(x, b.singerId, true), s);
      const all = plain(s.bookings);
      if (name === 'away') s.farewellHints = all.map((b) => b.singerId); // うわさは2年目から立つので、足場で立てる
      for (const b of all) assert.deepEqual(hitOf(E, s, b.singerId), { tier: b.tier, boost: b.boost });
      let gone = null;
      if (name === 'release') {
        s = run(s, (x) => x.phase === 'offer', E);
        gone = all[seed % all.length].singerId;
        s = step(s, { type: 'releaseBooking', singerId: gone }, E).state;
      } else {
        for (let i = 0; i < 2000 && !gone && !['result', 'ending'].includes(s.phase) && s.year === 1; i += 1) {
          const r = step(s, E.actions(s)[0], E);
          s = r.state;
          const e = r.events.find((x) => x.type === type && all.some((b) => b.singerId === x.singerId) && (name === 'dropout' || (name === 'away' ? x.away : x.before)));
          if (e) gone = e.singerId;
        }
      }
      if (!gone) continue;
      seen[name] += 1;
      assert.equal(hitOf(E, s, gone), null, name);
      assert.equal(D.booking.boostOf(s, gone), 0);
      const rest = all.filter((b) => D.booking.isBooked(s, b.singerId));
      assert.ok(rest.length > 0);
      for (const b of rest) assert.deepEqual(hitOf(E, s, b.singerId), { tier: b.tier, boost: b.boost });
    }
  }
  for (const k of Object.keys(seen)) assert.ok(seen[k] >= 2, `${k} ${seen[k]}`);
});

test('(5) 約束の枠から動かしただけなら残る（調整費と機嫌は前のとおり）。翌年には残らない', () => {
  const E = QUIET.engine;
  let s = run(opened(3, E), (x) => x.phase === 'order', E);
  s = s.bookings.reduce((x, b) => rigged(x, b.singerId, true), s);
  const at = s.bookings.map((b) => s.order.indexOf(b.singerId));
  const r = step(step(s, { type: 'swap', a: Math.min(at[0], at[2]), b: Math.max(at[0], at[2]) }, E).state, { type: 'proceed' }, E);
  assert.ok(r.events.some((e) => e.type === 'bookingMoved'));
  const moved = r.state.bookings.filter((b) => b.moved);
  assert.ok(moved.length >= 1);
  for (const b of moved) assert.ok(b.mood < 0 && b.hit && b.boost === s.bookings.find((x) => x.singerId === b.singerId).boost);
  const sung = {};
  const end = run(r.state, (x) => x.phase === 'result', E, (x, q) => { for (const e of q.events) if (e.type === 'performed') sung[e.singerId] = e.hitBoost; });
  assert.equal(Object.keys(sung).length, NEED);
  for (const b of s.bookings) assert.equal(sung[b.singerId], b.boost, '動かした歌手も、本番で札のとおり上がる');
  const next = run(end, (x) => x.phase !== 'result', E);
  if (next.phase === 'year') for (const x of E.view(next).singers) assert.equal(x.hit, null);
});

// ---------------------------------------------------------------------------
// (6) 画面に出す値（docs/api.md 12.9 の view）
// ---------------------------------------------------------------------------

test('(6) view：回す前は spins・hits とも null。回したあとは結果と、当たった組の数・上乗せの合計。本番の番組の顔ぶれに「出演交渉の当たり」が、出る順の名前で出る', () => {
  const E = QUIET.engine;
  let lines = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s = opened(seed, E);
    const v0 = E.view(s).booking;
    assert.deepEqual([v0.stage, v0.spins, v0.hits], ['pick', null, null]);
    const r = step(s, { type: 'proceed' }, E);
    const v = E.view(r.state).booking;
    const e = r.events[0];
    assert.deepEqual(plain([v.stage, v.spins, v.hits]), plain(['spun', e.spins, { count: e.count, total: e.total }]));
    const rest = (x) => Object.assign(plain(x), { stage: 0, spins: 0, hits: 0 });
    assert.deepEqual(rest(v), rest(v0), 'ほかの値（札・枠・額・見込み）は回す前のまま');
    for (const x of E.view(r.state).singers) assert.equal(x.hit, null, '約束になるのは閉じたとき');
    const show = run(r.state, (x) => x.phase === 'show', E);
    const vs = E.view(show);
    const names = show.order.filter((id) => QUIET.booking.boostOf(show, id) > 0).map((id) => show.singers.find((x) => x.id === id).name);
    const text = '出演交渉の当たり：' + names.join(config.feedTexts.listSeparator);
    assert.equal(vs.show.extras.filter((x) => x.startsWith('出演交渉の当たり')).length, names.length ? 1 : 0);
    if (names.length) {
      assert.ok(vs.show.extras.includes(text), vs.show.extras.join(' / '));
      lines += 1;
    }
    for (const q of vs.show.slots) assert.equal(q.hitBoost, (hitOf(E, show, q.singerId) || { boost: 0 }).boost);
  }
  assert.ok(lines >= 8);
  // 本番に入るときのイベントにも、当たった歌手が1人1つ
  const before = run(opened(5, E), (x) => x.phase === 'order', E);
  let started = null;
  run(before, (x) => x.phase === 'show', E, (x, r) => { started = r.events.find((e) => e.type === 'showStarted') || started; });
  assert.deepEqual(plain(started.extras.filter((x) => x.kind === 'hit').map((x) => x.id)), plain(before.order.filter((id) => QUIET.booking.hitOf(before, id))));
});

// ---------------------------------------------------------------------------
// (7) 知らせだけの画面と1年の秒数（企画書15.3・16.8。docs/api.md 9.5節・12.9）
// ---------------------------------------------------------------------------

test('(7) 結果の段は、3回とも知らせだけの画面（触らなければ数秒で進む）。選ぶ段はそうでない', () => {
 for (const key of ROUNDS) {
  const s = opened(1, U, key);
  assert.equal(U.view(s).notice, null);
  assert.equal(U.noticeWhen('spun', s), false);
  const a = step(s, { type: 'proceed' }).state;
  assert.equal(U.noticeWhen('spun', a), true);
  assert.deepEqual(plain(U.view(a).notice), { only: true, holdSec: config.timing.noticeHold });
 }
});

test('(7) 1年の秒数：回した組の数と、はじめの2つがそろった組（当たり・リーチ）の延びる分と、組と組の間と、結果を見せる待ちだけ増える。だれも選ばなければ増えない', () => {
  const t = config.timing;
  let reach = 0;
  for (let seed = 1; seed <= 20; seed += 1) for (const key of ROUNDS) {
    const s = opened(seed, U, key);
    const a = step(s, { type: 'proceed' }).state;
    const n = a.booking.spins.length;
    const k = a.booking.spins.filter((x) => x.reels[0] === x.reels[1]).length;
    reach += k;
    const want = n * t.bookingSpin + k * t.bookingReach + (s.counts.spins.booking ? n : n - 1) * t.bookingGap + t.noticeHold; // 組と組の間は、1年の合計の組の数 − 1
    assert.ok(Math.abs(U.yearSeconds(a) - U.yearSeconds(s) - want) < 1e-9);
    const done = step(a, { type: 'proceed' }).state;
    if (done.phase === 'year') assert.ok(Math.abs(U.yearSeconds(done) - U.yearSeconds(s) - want) < 1e-9, '閉じても同じ');
    const none = unpick(U, s);
    const shut = step(none, { type: 'proceed' }).state;
    if (shut.phase === 'year') assert.equal(U.yearSeconds(shut), U.yearSeconds(none)); // 指名を破って降りられ、ケチ進行に入った年は、その画面の分が足される
  }
  assert.ok(reach >= 10);
});

// ---------------------------------------------------------------------------
// (8) 履歴の文と保存
// ---------------------------------------------------------------------------

test('(8) イベントの名前は「出演交渉」。履歴の行（主な話）に、当たった組の数と上乗せの合計。1組も当たらなければ「当たりはなし」（3回とも）', () => {
  assert.deepEqual(ROUNDS.map((k) => config.events.find((x) => x.key === k).label), ['出演交渉', '夏の出演交渉', '秋の出演交渉']);
  let some = 0;
  for (let seed = 1; seed <= 15; seed += 1) for (const key of ROUNDS) {
    const a = spun(seed, U, key).state;
    const flat = plain(a);
    for (const x of flat.booking.spins) x.hit = false;
    for (const s of [a, flat]) {
      const r = step(s, { type: 'proceed' });
      const item = r.events.find((e) => e.type === 'fed').items[0];
      const { deposit, rest } = r.events[0];
      const hits = s.booking.spins.filter((x) => x.hit);
      const tail = `声がけ料 ${deposit}億円・発表で払う残り ${rest}億円`;
      const n = s.booking.spins.length;
      assert.equal(item.text, hits.length ? `${n}組に声をかけ、${hits.length}組が当たり（視聴率の上乗せは合わせて +${r1(sum(hits.map((x) => x.value)))}）。${tail}` : `${n}組に声をかけ、当たりはなし（${tail}）`);
      assert.equal(item.major, true);
      if (hits.length) some += 1;
    }
  }
  assert.ok(some >= 10);
});

test('(8) スロットのない版の保存（counts.spins に booking がない）は 0 で埋めて続きから遊べ、その年に回る。形の違う数は読まない', () => {
  for (const key of ['year1', 'year2']) {
    const run0 = Dopa.save.parse(T609[key]).run;
    assert.ok(!('booking' in run0.counts.spins), '足場');
    const s = Dopa.save.resume(run0);
    assert.deepEqual([s.counts.spins.booking, s.counts.spins.bookingReach], [0, 0]);
    const end = run(s, (x) => x.phase === 'result');
    assert.ok(end.counts.spins.booking > 0);
  }
  const base = plain(U.create({ seed: 1 }));
  assert.deepEqual(plain(Dopa.save.resume(Dopa.save.toRun(base))), base);
  for (const bad of ['1', null, NaN]) {
    const x = plain(base);
    x.counts.spins.booking = bad;
    assert.equal(Dopa.save.resume(x), null);
  }
});

// ---------------------------------------------------------------------------
// (9) sim の参考の行（docs/api.md 12.9「sim の2つの AI」の終わり）
// ---------------------------------------------------------------------------

test('(9) sim：年の行の当たりの数と上乗せの合計は、3回のイベントの合計のとおり。遊び方「おすすめのまま」は、どの回も開いたときの選び方のまま回す', () => {
  const styles = plain(Dopa.sim.styles); // 企画だけを替える遊び方 planAir・planRandom は plan-t722.test.mjs、主ボタンだけの人 mainButton は recommend-t606.test.mjs
  assert.ok(styles.includes('mainButton') && styles.includes('recommended') && !styles.includes('safe') && !styles.includes('big'), styles.join());
  const tiersOf = (style, seed, key) => {
    let s = opened(seed, U, key);
    for (let i = 0; i < 20 && s.booking.stage === 'pick'; i += 1) s = step(s, Dopa.sim.decide(s, 'balanced', style)).state;
    assert.equal(s.booking.stage, 'spun', `${style}`);
    return s;
  };
  for (let seed = 1; seed <= 10; seed += 1) for (const key of ROUNDS) assert.deepEqual(plain(tiersOf('recommended', seed, key)), plain(spun(seed, U, key).state));
  const rows = Dopa.sim.many({ n: 4, policy: 'balanced', style: 'recommended' });
  const years = rows.flatMap((r) => r.yearRows);
  const { hitsMean, hitRate, hitBoostMean, hitsPlayedMean, hitBoostPlayedMean } = Dopa.sim.stats(rows);
  const mean = (k) => sum(years.map((y) => y[k])) / years.length;
  assert.deepEqual([hitsMean, hitBoostMean, hitsPlayedMean, hitBoostPlayedMean], ['hits', 'hitBoost', 'hitsPlayed', 'hitBoostPlayed'].map(mean));
  assert.equal(hitRate, sum(years.map((y) => y.hits)) / sum(years.map((y) => y.spun)));
  for (const y of years) assert.ok(y.spun === 6 && y.hitsPlayed <= y.hits && y.hitBoostPlayed <= y.hitBoost + 1e-9);
  // 1年目を自分で歩いて数えたものと同じ
  let s = U.create({ seed: 1 });
  const spins = [];
  while (s.phase !== 'result') {
    const r = step(s, Dopa.sim.decide(s, 'balanced', 'recommended'));
    spins.push(...r.events.filter((x) => x.type === 'bookingSpun'));
    s = r.state;
  }
  assert.deepEqual(plain(spins.map((e) => e.round)), ROUNDS);
  assert.deepEqual([years[0].hits, r1(years[0].hitBoost)], [sum(spins.map((e) => e.count)), r1(sum(spins.map((e) => e.total)))]);
});
