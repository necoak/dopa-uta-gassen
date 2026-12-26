// 声がけ会議（エンジン）のテスト（T-703 の1回目。企画書16.2・16.3・16.7・15.3、D-073〜D-075、docs/api.md 12.2・12.6、
// docs/backlog.md「T-703 の完了条件」1〜10）。期待する決まりは企画書の文から写す。率（totalRate・share）は仮の値なので config から読む。
// (1) config と位置　(2) 選ぶ（全部空けても進める。札の押し方は candidates-t716.test.mjs）　(3) お金（声がけ料・取り分けた残り・発表の払い・ケチ進行）
// (4) 出られなくなったとき・ケチ進行の「替える」・打診を閉じる行　(5) 合流と最初の曲順　(6) おすすめ　(7) view・純粋・乱数　(8) 保存

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noBooking, ENGINE_DIR, noBinds } = require('../helpers/engine.js');
const { noRules, pinTheme } = require('../helpers/plan.js'); // T-721（企画書16.9）
const { cardsOf: offerCards } = require('../helpers/offer.js'); // T-717：頼めるのは札の歌手だけ（企画書16.8）
const { draftOf, unpick, pickAt, closeBooking } = require('../helpers/booking.js');
const M6 = require('./fixtures/m6-save.json');

const Dopa = loadEngine();
const U = Dopa.engine;
const C = Dopa.calendar;
const B = Dopa.booking;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10) / 10 + 0; // お金は 0.1億円で丸める（config.money.decimals）
const SLOTS = ['opener1', 'opener2', 'midpoint', 'feature', 'tori', 'ootori'];
const NEED = config.cast.perTeam * 2;
const label = (key, name) => config.money.lineLabels[key].replace('{name}', name);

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
}
function lcg(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}
const QUIET = engineWith(quiet);
const FREE = engineWith((c) => (quiet(c), noBinds(c))); // T-708：会社の縛りもない（声がけを空ける・替えるときのお金だけを見る）
// 重いトラブルが毎日必ず起きる（1年に1回）
const HEAVY = engineWith((c) => {
  quiet(c);
  Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 1, maxPerYear: 1 });
});

const step = (E, s, a) => {
  const r = E.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
  return r;
};
// 操作の先頭で stop まで進める（onStep(before, action, result)）
function run(E, state, stop, onStep) {
  let s = state;
  for (let i = 0; i < 20000 && !stop(s); i += 1) {
    const a = E.actions(s)[0];
    const r = step(E, s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  assert.ok(stop(s), `${s.phase} で止まらない`);
  return s;
}
const toPhase = (E, seed, phase) => run(E, E.create({ seed }), (s) => s.phase === phase);
const closed = (key) => (s) => s.done.includes(key) && s.phase === 'year';
// 声がけを picks（{ 枠: 歌手 }。候補の札にいなくてもよい）だけにする
const choose = (E, state, picks) => pickAt(E, state, picks);
const singerOf = (s, id) => s.singers.find((x) => x.id === id);
const linesOf = (E, s, key) => plain(E.view(s).budget.lines.filter((x) => x.key === key));

// ---------------------------------------------------------------------------
// (1) config と曲順の位置（企画書16.2・16.7）
// ---------------------------------------------------------------------------

test('(1) config：枠は6つで曲順の前から、日付は 企画 5/12 → 営業 5/19 → 声がけ 5/26、声がけ料は3割・合計は年の初めの相場より安い', () => {
  assert.deepEqual(config.booking.slots.map((x) => x.key), SLOTS);
  for (const x of config.booking.slots) assert.ok(x.label.length > 0 && x.short.length > 0);
  assert.equal(config.booking.slots.find((x) => x.key === 'midpoint').label, '中締め');
  assert.equal(config.booking.slots.find((x) => x.key === 'feature').label, 'イベント枠');
  assert.equal(config.booking.depositRate, 0.3);
  assert.ok(config.booking.totalRate > config.booking.depositRate && config.booking.totalRate < 1);
  assert.ok(config.booking.share > 0 && config.booking.share <= 1);
  const s = toPhase(U, 1, 'booking');
  assert.equal(C.dateLabel(s.day), '5月26日');
  assert.ok(s.done.includes('plan') && s.done.includes('sponsor'));
});

test('(1) 位置：8組なら 1・2・4・6・7・8番目（企画書16.7）。6〜8組で重ならず、トリ・大トリは最後の2組、並びは曲順の前から', () => {
  assert.deepEqual(SLOTS.map((k) => Dopa.show.slotIndex(k, 8) + 1), [1, 2, 4, 6, 7, 8]);
  for (const n of [6, 7, 8]) {
    const at = SLOTS.map((k) => Dopa.show.slotIndex(k, n));
    assert.equal(new Set(at).size, 6, `${n}組`);
    assert.deepEqual(at.slice().sort((a, b) => a - b), at, `${n}組`);
    assert.equal(at[2], Math.ceil(n / 2) - 1, `${n}組の中締めは前半の最後`);
    assert.equal(at[3], n - 3, `${n}組のイベント枠は後ろから3番目`);
    assert.deepEqual(at.slice(4), [Dopa.show.toriIndex(n), Dopa.show.ootoriIndex(n)]);
  }
  assert.equal(NEED - config.trouble.heavy.maxPerYear, 6, '出場者は最少で6組');
  assert.equal(Dopa.show.slotIndex('nobody', 8), null);
  assert.equal(Dopa.show.slotIndex('ootori', 0), null);
});

// ---------------------------------------------------------------------------
// (2) 選ぶ（企画書16.2「歌手1組につき1つの枠」「全部埋めなくてよい」）
// ---------------------------------------------------------------------------

test('(2) 全部空けても進める：お金は動かず、bookings は空、打診は8組とも打診で呼ぶ（お金の行は出演料だけ）', () => {
  const E = FREE.engine;
  const s = unpick(E, toPhase(E, 3, 'booking'));
  assert.deepEqual(plain(E.view(s).booking.blockers), []);
  const left = E.view(s).budget.left;
  const r = step(E, s, { type: 'proceed' });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['bookingClosed', 'eventClosed', 'fed']);
  assert.deepEqual(plain(r.events[0]), { type: 'bookingClosed', picks: [], deposit: 0, rest: 0 });
  assert.equal(r.events[1].summary, config.feedTexts.bookingNone);
  assert.equal(E.view(r.state).budget.left, left);
  assert.deepEqual(plain(r.state.bookings), []);
  const o = run(E, r.state, closed('offer'));
  assert.equal(o.cast.length, NEED);
  assert.equal(o.counts.spins.offer >= NEED, true);
  assert.ok(o.feed.some((x) => /^出場8組が決まった（ギャラ /.test(x.text)), '声がけなしの年は前と同じ文');
  const end = run(E, o, (x) => x.phase === 'result');
  assert.equal(end.feed.some((x) => /出演料の残り/.test(x.text)), false);
});

test('(2) 声がけの操作は phase booking だけ。でたらめに選んでも、出した操作は断られず、1組は1つの枠まで・枠は6つまで', () => {
  for (const type of ['toggleCandidate', 'pickTier']) assert.equal(U.apply(U.create({ seed: 1 }), { type, tier: 'longshot', singerId: 'sg1' }).events[0].type, 'rejected');
  const E = FREE.engine;
  for (let seed = 1; seed <= 20; seed += 1) {
    const rand = lcg(seed);
    let s = toPhase(E, seed, 'booking');
    for (let i = 0; i < 40; i += 1) {
      const acts = E.actions(s).slice(1);
      s = step(E, s, acts[Math.floor(rand() * acts.length)]).state;
      const draft = draftOf(E, s);
      const ids = Object.values(draft);
      assert.equal(new Set(ids).size, ids.length);
      assert.equal(ids.length, s.booking.rows.reduce((a, r) => a + r.picks.length, 0), '選んだ歌手はみな枠に入る');
      assert.ok(Object.keys(draft).every((k) => SLOTS.includes(k)));
    }
    const left = E.view(s).booking.leftAfter;
    const r = closeBooking(E, s);
    assert.equal(E.view(r.state).budget.left, left, `seed ${seed}：leftAfter は確定したあとの budget.left`);
    assert.equal(r.state.phase, left < 0 ? 'cut' : 'year', `seed ${seed}：0を割れば、すぐケチ進行`);
  }
});

// ---------------------------------------------------------------------------
// (3) お金（企画書16.3・16.7「声がけの得」「予算の残りの見せ方」）
// ---------------------------------------------------------------------------

test('(3) 声がけ料 ＝ 年の初めの相場 × 0.3、残り ＝ 年の初めの相場 × totalRate − 声がけ料。確定で両方の行が入り、budget.left は残りを先に引いた数', () => {
  const E = QUIET.engine;
  for (const seed of [1, 2, 3, 4, 5]) {
    const start = E.create({ seed });
    const s = run(E, start, (x) => x.phase === 'booking');
    const v0 = E.view(s);
    const spins = step(E, s, { type: 'proceed' }).state.booking.spins; // T-716：1回目の決定で回った結果
    const r = closeBooking(E, s);
    const ev = plain(r.events[0]);
    assert.ok(ev.picks.length > 0);
    for (const p of ev.picks) {
      const fee = singerOf(start, p.singerId).fee; // 4月1日の相場
      // 「引く手あまた」は声がけ料も残りも高い（企画書16.7「持ち味」。× bookingRate。くわしくは booking-ai-t703.test.mjs）
      const rate = singerOf(start, p.singerId).trait === 'soughtAfter' ? config.singer.traits.find((t) => t.key === 'soughtAfter').effect.bookingRate : 1;
      assert.equal(p.deposit, r1(fee * 0.3 * rate));
      assert.equal(p.rest, r1(fee * config.booking.totalRate * rate - p.deposit));
      const b = r.state.bookings.find((x) => x.singerId === p.singerId);
      // T-716（docs/api.md 12.9）：札の段と当たりの確率と、スロットの結果も持つ
      const spin = spins.find((x) => x.singerId === p.singerId);
      const card = v0.booking.rows.flatMap((x) => x.cards).find((x) => x.singerId === p.singerId);
      assert.deepEqual(plain(b), { slot: p.slot, singerId: p.singerId, base: fee, deposit: p.deposit, rest: p.rest, moved: false, mood: 0, tier: card.tier, prob: card.prob, hit: spin.hit, boost: spin.hit ? card.value : 0 });
    }
    assert.equal(ev.deposit, r1(ev.picks.reduce((a, p) => a + p.deposit, 0)));
    assert.equal(ev.rest, r1(ev.picks.reduce((a, p) => a + p.rest, 0)));
    const v1 = E.view(r.state);
    assert.equal(v1.budget.left, r1(v0.budget.left - ev.deposit - ev.rest));
    assert.equal(v1.budget.left, v0.booking.leftAfter);
    assert.deepEqual(plain(v0.booking.totals), { deposit: ev.deposit, rest: ev.rest });
    const names = ev.picks.map((p) => singerOf(s, p.singerId).name);
    assert.deepEqual(linesOf(E, r.state, 'booking'), ev.picks.map((p, i) => ({ key: 'booking', label: `声がけ料（${names[i]}）`, value: -p.deposit, singerId: p.singerId }))); // singerId は T-707
    assert.deepEqual(linesOf(E, r.state, 'bookingRest'), ev.picks.map((p, i) => ({ key: 'bookingRest', label: `出演料の残り（${names[i]}。発表で払う）`, value: -p.rest, singerId: p.singerId, pending: true })));
    assert.ok(v1.budget.lines.every((x) => x.key === 'bookingRest' || !('pending' in x)), 'ほかの行に pending を付けない');
    assert.equal(r.events[1].type, 'eventClosed');
    assert.equal(r.events[1].delta, -r1(ev.deposit + ev.rest));
    assert.equal(r.state.booking, null);
  }
});

test('(3) 残りは発表の確定で払ったことになる：pending が外れて見出しが替わり、額は約束のまま、budget.left は動かない。年の途中で相場が動くのは急上昇した歌手だけ', () => {
  const E = QUIET.engine;
  for (const seed of [1, 4, 6]) {
    const start = E.create({ seed });
    let s = run(E, start, closed('booking'));
    const want = plain(s.bookings);
    let moved = 0;
    const surged = new Set(); // T-704（企画書16.7。D-075 H1）：急上昇した歌手だけ相場が上がる（前の期待：だれの相場も動かない）
    s = run(E, s, (x) => x.phase === 'announce', (b, a, r) => {
      for (const e of r.events) if (e.type === 'surged') surged.add(e.singerId);
      moved += r.events.filter((e) => e.type === 'momentum').length;
    });
    assert.ok(moved > 0, '足場：勢い・人気が動いた');
    for (const x of s.singers) if (!surged.has(x.id)) assert.equal(x.fee, singerOf(start, x.id).fee, '相場は動かない');
    const before = E.view(s).budget;
    const r = step(E, s, { type: 'proceed' });
    const after = E.view(r.state).budget;
    assert.equal(after.left, before.left);
    assert.deepEqual(plain(r.state.bookings), want, '約束の額は変わらない');
    assert.deepEqual(linesOf(E, r.state, 'bookingRest'), want.map((b) => ({ key: 'bookingRest', label: `出演料の残り（${singerOf(s, b.singerId).name}）`, value: -b.rest, singerId: b.singerId })));
    assert.deepEqual(linesOf(E, r.state, 'booking'), linesOf(E, s, 'booking'));
    const close = r.events.find((e) => e.type === 'eventClosed');
    assert.equal(close.delta, 0);
    assert.ok(close.summary.includes(`出演料の残り ${r1(want.reduce((a, b) => a + b.rest, 0))}億円を払った`), close.summary);
    // 本番の終わりまで、声がけの行の合計は 声がけ料 ＋ 残り のまま
    const end = run(E, r.state, (x) => x.phase === 'result');
    const total = E.view(end).budget.lines.filter((x) => ['booking', 'bookingRest'].includes(x.key)).reduce((a, x) => a - x.value, 0);
    assert.equal(r1(total), r1(want.reduce((a, b) => a + b.deposit + b.rest, 0)));
  }
});

test('(3) 払えない声がけ：確定すると、声がけ会議のすぐあと（同じ日）にケチ進行が開く。「歌手を替える」は出ず、抜けると年の進行に戻る', () => {
  const E = QUIET.engine;
  let s = toPhase(E, 5, 'booking');
  s = Object.assign(plain(s), {});
  s.money.meeting = r1(s.money.meeting - E.view(s).budget.left); // 残りを 0 にする
  assert.equal(E.view(s).budget.left, 0);
  assert.ok(E.view(s).booking.leftAfter < 0);
  const r = closeBooking(E, s);
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['bookingClosed', 'eventClosed', 'fed', 'eventOpened']);
  assert.equal(r.events[1].next, 'cut');
  assert.deepEqual(plain(r.events[3]), { type: 'eventOpened', key: 'cut', day: s.day, random: false, detail: { need: r1(-E.view(s).booking.leftAfter) } });
  assert.ok(E.view(r.state).cut.options.length > 0);
  assert.ok(E.view(r.state).cut.options.every((o) => o.kind !== 'singer'));
  const after = run(E, r.state, (x) => x.phase !== 'cut');
  assert.equal(after.phase, 'year');
  assert.deepEqual(plain(after.bookings), plain(r.state.bookings), 'ケチ進行で声がけは外れない');
});

// ---------------------------------------------------------------------------
// (4) 出られなくなったとき・ケチ進行の「替える」・打診を閉じる行（企画書16.7。D-075 H3）
// ---------------------------------------------------------------------------

// 降板した歌手が声がけした歌手（booked が true）か打診の歌手かを選んで、降板を開いた state を作る
function openTrouble(key, want) {
  for (let seed = 1; seed <= 80; seed += 1) {
    const s = run(QUIET.engine, QUIET.engine.create({ seed }), closed(key));
    const r = HEAVY.engine.apply(s, { type: 'advance' });
    if (r.state.phase !== 'trouble') continue;
    if (r.state.bookings.some((b) => b.singerId === r.state.trouble.singerId) === want) return r.state;
  }
  throw new Error('足場：降板が見つからない');
}

for (const [name, key, pending] of [['発表の前', 'offer', true], ['発表のあと（払ったあと）', 'announce', false], ['曲順のあと', 'order', false]]) {
  test(`(4) 声がけした歌手の降板（${name}）：声がけ料の行は残り、残りの行は外れる（詰める・代役とも。手当ての leftAfter も同じ）`, () => {
    const E = HEAVY.engine;
    const s = openTrouble(key, true);
    const id = s.trouble.singerId;
    const b = s.bookings.find((x) => x.singerId === id);
    const nm = singerOf(s, id).name;
    assert.equal(linesOf(E, s, 'bookingRest').some((x) => x.label.includes(nm) && !!x.pending === pending), true);
    const left = E.view(s).budget.left;
    const v = E.view(s).trouble;
    const acts = [{ type: 'shrink' }].concat(v.candidates.map((c) => ({ type: 'substitute', singerId: c.singerId })));
    assert.ok(acts.length >= 2);
    for (const a of acts) {
      const r = step(E, s, a);
      const c = v.candidates.find((x) => x.singerId === a.singerId);
      const want = r1(left + b.rest - (c ? c.fee : 0));
      assert.equal(E.view(r.state).budget.left, want);
      if (c) assert.equal(c.leftAfter, want);
      assert.equal(r.events.find((e) => e.type === 'eventClosed').delta, r1(b.rest - (c ? c.fee : 0)));
      assert.ok(linesOf(E, r.state, 'booking').some((x) => x.label === label('booking', nm)), '声がけ料は戻らない');
      assert.ok(!linesOf(E, r.state, 'bookingRest').some((x) => x.label.includes(nm)), '残りは払わない');
      assert.ok(!r.state.bookings.some((x) => x.singerId === id), '声がけから外れる');
      assert.equal(r.state.bookings.length, s.bookings.length - 1);
      const sv = E.view(r.state).singers.find((x) => x.id === id);
      assert.deepEqual([sv.booked, sv.cast, sv.dropped], [null, false, true]);
      const slots = Dopa.show.slots(r.state);
      if (key === 'order') assert.ok(!slots.some((x) => x.singerId === id));
    }
  });
}

test('(4) 打診で呼んだ歌手の降板は前と同じ（出演料が返る。声がけの行は動かない）', () => {
  const E = HEAVY.engine;
  const s = openTrouble('offer', false);
  const entry = s.cast.find((c) => c.id === s.trouble.singerId);
  const r = step(E, s, { type: 'shrink' });
  assert.equal(E.view(r.state).budget.left, r1(E.view(s).budget.left + entry.fee));
  assert.deepEqual(plain(r.state.bookings), plain(s.bookings));
  assert.deepEqual(linesOf(E, r.state, 'bookingRest'), linesOf(E, s, 'bookingRest'));
});

test('(4) 出られなくなったときのお金の決まり（booking.drop）：声がけ料は戻らず、refundDeposit のとき（引退宣言で来ない。T-705）だけ戻る。声がけしていない歌手なら何もしない', () => {
  const s = run(QUIET.engine, QUIET.engine.create({ seed: 1 }), closed('booking'));
  const b = plain(s.bookings[0]);
  const left = Dopa.money.left(s.money);
  for (const refundDeposit of [false, true]) {
    const x = plain(s);
    const r = B.drop(x, b.singerId, { refundDeposit });
    assert.deepEqual(plain(r), { booking: b, delta: r1(b.rest + (refundDeposit ? b.deposit : 0)) });
    assert.equal(Dopa.money.left(x.money), r1(left + r.delta));
    assert.equal(x.money.spend.some((y) => y.key === 'booking' && y.id === b.singerId), !refundDeposit);
    assert.equal(x.money.spend.some((y) => y.key === 'bookingRest' && y.id === b.singerId), false);
    assert.equal(x.bookings.length, s.bookings.length - 1);
  }
  const y = plain(s);
  const other = s.singers.find((q) => !B.isBooked(s, q.id));
  assert.deepEqual(plain(B.drop(y, other.id)), { booking: null, delta: 0 });
  assert.deepEqual(y, plain(s));
});

test('(4) ケチ進行の「歌手を安い歌手に替える」：声がけした歌手は、替えられる側にも替わりの歌手にも出ない。代役の候補にも出ない', () => {
  let pairs = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const s = plain(run(QUIET.engine, QUIET.engine.create({ seed }), closed('offer')));
    s.money.meeting = r1(s.money.meeting - 30);
    const booked = s.bookings.map((b) => b.singerId);
    assert.ok(booked.length > 0);
    for (let k = 0; k < 6; k += 1) {
      const opts = Dopa.money.cutOptions(s).filter((o) => o.kind === 'singer');
      for (const o of opts) {
        assert.ok(!booked.includes(o.ref.from) && !booked.includes(o.ref.to), `seed ${seed}`);
        pairs += 1;
      }
      if (!opts.length) break;
      Dopa.money.applyCut(s, opts[0]);
    }
    for (const id of booked) assert.ok(s.cast.some((c) => c.id === id && c.booked), '声がけした歌手は出場者のまま');
  }
  assert.ok(pairs >= 5, `見た組 ${pairs}`);
});

test('(4) 打診を閉じる行：額は打診で呼んだ歌手のギャラだけ（delta と同じ）で、声がけした組の数が入る', () => {
  const E = QUIET.engine;
  for (const seed of [1, 2, 3, 4]) {
    let accepted = 0;
    let close = null;
    const s = run(E, E.create({ seed }), closed('offer'), (b, a, r) => {
      for (const e of r.events) {
        if (e.type === 'offered' && e.answer === 'accept') accepted += e.amount;
        if (e.type === 'eventClosed' && e.key === 'offer') close = e;
      }
    });
    const amount = r1(accepted);
    assert.equal(close.summary, `出場${NEED}組が決まった（声がけ${s.bookings.length}組・打診のギャラ ${amount}億円）`);
    assert.equal(close.delta, r1(-amount));
  }
});

// ---------------------------------------------------------------------------
// (5) 打診への合流と最初の曲順（企画書16.2・16.3）
// ---------------------------------------------------------------------------

test('(5) 合流：打診に入ると、声がけした歌手がもう出場者にいる（返事のスロットを回さず、乱数を引かない）。打診は残りの枠だけ。offer.booked に曲順の並びで出る', () => {
  const E = QUIET.engine;
  for (const seed of [1, 2, 3, 4, 5]) {
    let before = null;
    const s = run(E, E.create({ seed }), (x) => x.phase === 'offer', (b) => (before = b));
    const n = s.bookings.length;
    assert.ok(n > 0 && n <= 6);
    assert.deepEqual(plain(s.cast), plain(s.bookings).map((b) => ({ id: b.singerId, fee: 0, feeKey: 'booked', team: null, booked: b.slot })));
    assert.equal(s.counts.spins.offer, 0);
    // 声がけなしにした同じ state から進めても、乱数は同じ＝合流は乱数を引かない
    assert.equal(E.apply(Object.assign(plain(before), { bookings: [] }), { type: 'advance' }).state.rng, s.rng);
    const v = E.view(s).offer;
    assert.deepEqual([v.need, v.count], [NEED, n]);
    // T-717（docs/api.md 12.9。前の期待：rows の先頭に状態 booked で並ぶ）：声がけ済みは booked に、行は残りの枠だけ
    assert.deepEqual(plain(v.booked.map((x) => [x.slot, x.singerId])), plain(s.bookings).map((b) => [b.slot, b.singerId]));
    assert.equal(v.rows.length, NEED - n);
    assert.ok(offerCards({ offer: v }).every((c) => c.state === 'free' && !B.isBooked(s, c.singerId)));
    const acts = E.actions(s);
    assert.ok(!acts.some((a) => a.type === 'offer' && B.isBooked(s, a.singerId)));
    const r = step(E, s, { type: 'autoOffer' });
    assert.equal(r.state.cast.length, NEED);
    assert.equal(r.events.filter((e) => e.type === 'offered' && e.answer === 'accept').length, NEED - n);
    assert.ok(!r.events.some((e) => e.type === 'offered' && B.isBooked(s, e.singerId)));
    assert.deepEqual(plain(r.state.cast.slice(0, n)), plain(s.cast));
  }
});

test('(5) 約束を守って過ごせば必ず出る：降板・活動自粛のほかで出場者から外れない（seed 1〜40、AI 2つと先頭の操作）', () => {
  let years = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    let s = U.create({ seed });
    let booked = [];
    const dropped = new Set();
    while (s.phase !== 'result') {
      const a = seed % 3 ? Dopa.sim.decide(s, seed % 3 === 1 ? 'balanced' : 'popular') : U.actions(s)[0];
      const r = step(U, s, a);
      for (const e of r.events) {
        if (e.type === 'bookingClosed') booked = e.picks.map((p) => p.singerId);
        if (e.type === 'troubleResolved') dropped.add(e.singerId);
        if (e.type === 'suspended' && e.before) dropped.add(e.singerId); // T-706（企画書16.5）：打診の前の活動自粛（プレイヤーのせいでない）
      }
      s = r.state;
    }
    assert.ok(booked.length > 0 && booked.length <= 6);
    for (const id of booked) assert.equal(s.show.results.some((x) => x.singerId === id), !dropped.has(id), `seed ${seed} ${id}`);
    years += 1;
  }
  assert.equal(years, 40);
});

test('(5) 最初の曲順：声がけした歌手は枠の位置、打診の歌手はその行の枠の位置（空いた声がけの枠も。T-717）。お金はかからない', () => {
  const E = FREE.engine;
  for (let seed = 1; seed <= 20; seed += 1) {
    let s = toPhase(E, seed, 'booking');
    const pool = s.singers.slice().sort((a, b) => a.popularity - b.popularity).map((x) => x.id);
    // seed ごとに枠の数を変える（0〜6）。人気の低い歌手から後ろの枠に入れる（人気の順と逆＝枠が効いていることが見える）
    const k = seed % 7;
    const asked = {};
    SLOTS.slice().reverse().slice(0, k).forEach((slot, i) => (asked[slot] = pool[i]));
    s = choose(E, s, asked);
    const picks = draftOf(E, s); // はじめの2組の中の順だけは、人気の低いほうが前（企画書16.8・docs/api.md 12.9）
    assert.deepEqual([picks.ootori, picks.tori, picks.feature, picks.midpoint, Object.keys(picks).length], [asked.ootori, asked.tori, asked.feature, asked.midpoint, k]);
    s = step(E, s, { type: 'proceed' }).state;
    let left = null;
    s = run(E, s, (x) => x.phase === 'order', (b, a, r) => {
      if (r.state.phase === 'order') left = E.view(b).budget.left;
    });
    assert.equal(s.order.length, NEED);
    assert.deepEqual(plain(s.order).sort(), plain(s.cast.map((c) => c.id)).sort());
    for (const [slot, id] of Object.entries(picks)) assert.equal(s.order.indexOf(id), Dopa.show.slotIndex(slot, NEED), `seed ${seed} ${slot}`);
    // T-717（企画書16.8。前の期待：組ごとに人気の低い順で前から）：打診で入った出場者は、その行の枠の位置
    for (const c of s.cast.filter((x) => !x.booked)) assert.equal(s.order.indexOf(c.id), Dopa.show.placeIndex(c.place, NEED), `seed ${seed} ${c.place}`);
    assert.equal(E.view(s).budget.left, left, '曲順に置くのにお金はかからない');
  }
});

test('(5) 最初の曲順：声がけも打診の行の位置（T-717 の place）もなければ T-701 までの決まりのまま（人気の低い順で組が交互）', () => {
  const NB = engineWith((c) => (quiet(c), noBooking(c)));
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = plain(toPhase(NB.engine, seed, 'order'));
    for (const c of s.cast) delete c.place;
    s.order = NB.show.initialOrder(s);
    const teams = s.order.map((id) => s.cast.find((c) => c.id === id).team);
    for (let i = 1; i < teams.length; i += 1) assert.notEqual(teams[i], teams[i - 1], `seed ${seed}`);
    for (const team of ['shu', 'gin']) {
      const pops = s.order.filter((id) => s.cast.find((c) => c.id === id).team === team).map((id) => singerOf(s, id).popularity);
      assert.deepEqual(plain(pops), plain(pops).sort((a, b) => a - b));
    }
  }
});

test('(5) 降板で7組になっても、声がけした歌手は枠の位置（後ろの枠は後ろから数える）に置かれる', () => {
  const s0 = openTrouble('offer', true);
  let s = step(HEAVY.engine, s0, { type: 'shrink' }).state;
  s = run(QUIET.engine, s, (x) => x.phase === 'order');
  assert.equal(s.order.length, NEED - 1);
  for (const b of s.bookings) assert.equal(s.order.indexOf(b.singerId), Dopa.show.slotIndex(b.slot, NEED - 1), b.slot);
});

// ---------------------------------------------------------------------------
// (6) おすすめ（企画書16.2 の最後の行・15.3。docs/api.md 12.2 (v6)）
// ---------------------------------------------------------------------------

// 行のキーごとの { cards: [view の歌手（人気の高い順）], cost }
const cardsOf = (v) => v.booking.rows.map((r) => ({ key: r.key, take: r.take, cards: r.cards.map((c) => Object.assign({ cost: r1(c.deposit + c.rest) }, v.singers.find((x) => x.id === c.singerId))) }));

test('(6) 開いたときにおすすめが選ばれていて、主ボタン1回（actions の先頭の proceed）で進める。理由の一言がある。おすすめのままならケチ進行にならない', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = toPhase(U, seed, 'booking');
    const v = U.view(s).booking;
    assert.deepEqual(plain(U.actions(s)[0]), { type: 'proceed' });
    assert.deepEqual(plain(v.recommended.picks), Object.fromEntries(s.booking.rows.filter((r) => r.picks.length).map((r) => [r.key, plain(r.picks)])), `seed ${seed}`);
    assert.ok(v.recommended.reason.length > 0 && Array.from(v.recommended.reason).length <= 40 && !/[{}]/.test(v.recommended.reason));
    assert.equal(U.view(s).notice, null, '選択の画面なので、知らせだけの印は出ない');
    assert.ok(v.leftAfter >= 0, `seed ${seed}`);
    assert.ok(v.demands.every((d) => d.ok), `seed ${seed}：おすすめのままなら、出演の要求はまだ果たせる`);
  }
});

// T-721（企画書16.9）：企画の決まりは止めて、イベント枠に合う相手のいる企画の年で見る（当たりなしの札を後回しにすることは plan-t721.test.mjs）
test('(6) おすすめの決まり（企画書16.8・D-076 (1)）：イベント枠は企画に合う歌手のうちいちばん人気の高い人、ほかの行は人気の高い順に選べる数まで（払える範囲で切れず、契約がないとき）', () => {
  const D = engineWith((c) => {
    noRules(quiet(c) || c);
    c.booking.share = 1; // 払える範囲で切れないようにして、並びだけを見る
    c.budgetMeeting.amounts = c.budgetMeeting.amounts.map(() => 40);
  });
  for (let seed = 1; seed <= 30; seed += 1) {
    let s = toPhase(D.engine, seed, 'sponsor');
    for (const id of s.draft.sponsors.slice()) s = step(D.engine, s, { type: 'toggleSponsor', sponsor: id }).state;
    s = run(D.engine, step(D.engine, s, { type: 'proceed' }).state, (x) => x.phase === 'booking');
    const v = D.engine.view(s);
    const want = {};
    for (const r of cardsOf(v)) want[r.key] = (r.key === 'feature' ? [r.cards.find((x) => x.themeFit)] : r.cards.slice(0, r.take)).map((x) => x.id);
    assert.deepEqual(plain(v.booking.recommended.picks), plain(want), `seed ${seed}`);
    assert.deepEqual([want.openers.length, want.ootori.length], [2, 1]);
  }
});

test('(6) 使える額（予算の合計 × share）に収まる人がいない行は、いちばん安い人が予算の残りに収まればその人、収まらなければ空ける。1組も収まらなければ見送る（理由の文が替わる）', () => {
  const E = engineWith((c) => noRules(quiet(c) || c)).engine; // T-721：合う相手のいる企画の年
  const seen = { over: 0, empty: 0, none: 0 };
  for (let seed = 1; seed <= 20; seed += 1) {
    const base = plain(toPhase(E, seed, 'booking'));
    base.binds = []; // 指名・出演の要求のない年の決め方だけを見る
    for (const rest of [8, 4, 3, 2.4, 1.8, 1.2, 0.6, 0]) {
      const s = plain(base);
      s.money.meeting = r1(s.money.meeting - E.view(s).budget.left + rest);
      const v = E.view(s);
      const share = Math.min(r1(v.budget.total * config.booking.share), v.budget.left);
      const rows = cardsOf(v);
      const want = {};
      let paid = 0;
      const take = (r, x) => {
        want[r.key] = (want[r.key] || []).concat([x.id]);
        paid = r1(paid + x.cost);
      };
      const feature = rows.find((r) => r.key === 'feature');
      const star = feature.cards.find((x) => x.themeFit && r1(paid + x.cost) <= share);
      if (star) take(feature, star);
      for (const r of rows.slice().reverse()) {
        for (let k = (want[r.key] || []).length; k < r.take; k += 1) {
          const list = r.cards.filter((x) => !(want[r.key] || []).includes(x.id));
          const x = list.find((y) => r1(paid + y.cost) <= share);
          const cheap = list.reduce((a, b) => (b.cost < a.cost ? b : a));
          if (x) take(r, x);
          else if (r1(paid + cheap.cost) <= v.budget.left) {
            take(r, cheap);
            seen.over += 1;
          } else seen.empty += 1;
        }
      }
      assert.deepEqual(plain(v.booking.recommended.picks), Object.fromEntries(rows.filter((r) => want[r.key]).map((r) => [r.key, want[r.key]])), `seed ${seed} 残り ${rest}`);
      assert.equal(v.booking.recommended.reason, config.booking.texts[Object.keys(want).length ? 'recommend' : 'recommendNone']);
      if (!Object.keys(want).length) seen.none += 1;
    }
  }
  assert.ok(seen.over > 10 && seen.empty > 10 && seen.none >= 20, JSON.stringify(seen));
});

test('(6) おすすめは sim の AI の決め方（config.sim・sim.js）を読まない', () => {
  const code = readFileSync(`${ENGINE_DIR}/booking.js`, 'utf8').split('\n').map((x) => x.replace(/(^|\s)\/\/.*$/, '')).join('\n');
  assert.ok(!/\bsim\b/.test(code));
  const D = engineWith((c) => {
    c.sim = null;
  });
  const s = toPhase(U, 3, 'booking');
  assert.deepEqual(plain(D.booking.recommend(s)), plain(B.recommend(s)));
});

// ---------------------------------------------------------------------------
// (7) view・純粋・乱数
// ---------------------------------------------------------------------------

test('(7) view.booking と singers[].booked の形（docs/api.md 12.9）。phase booking のほかでは null', () => {
  const Dopa = engineWith((c) => pinTheme(c, 'all')); // T-721（企画書16.9）：札の数はいつもの年と同じで、「○組以上当たると」の企画の年
  const [U, B] = [Dopa.engine, Dopa.booking];
  let s = toPhase(U, 6, 'booking');
  const [a, b] = s.singers.map((x) => x.id);
  s = choose(U, s, { ootori: a, opener1: b });
  const v = U.view(s);
  assert.deepEqual(Object.keys(v.booking), ['stage', 'tiers', 'bonus', 'rows', 'spins', 'hits', 'demands', 'slots', 'totals', 'leftAfter', 'breaks', 'leftAfterBreaks', 'recommended', 'blockers']);
  assert.deepEqual([v.booking.stage, v.booking.spins, v.booking.hits], ['pick', null, null]);
  assert.deepEqual(plain(v.booking.tiers), config.booking.tiers.map((t) => ({ key: t.key, label: t.label, off: false }))); // T-721（docs/api.md 12.10）
  assert.deepEqual(plain(v.booking.bonus), { need: 4, value: 1.5, got: null });
  assert.deepEqual(plain(v.booking.slots.map((x) => [x.key, x.index, x.singerId])), [['opener1', 1, b], ['opener2', 2, null], ['midpoint', 4, null], ['feature', 6, null], ['tori', 7, null], ['ootori', 8, a]]);
  const cards = v.booking.rows.flatMap((r) => r.cards);
  for (const [i, x] of v.booking.slots.entries()) {
    assert.deepEqual([x.label, x.short], [config.booking.slots[i].label, config.booking.slots[i].short]);
    const card = cards.find((r) => r.singerId === x.singerId);
    assert.deepEqual([x.deposit, x.rest], card ? [card.deposit, card.rest] : [null, null]);
  }
  for (const r of v.booking.rows) {
    assert.deepEqual(Object.keys(r), ['key', 'label', 'note', 'take', 'cards']);
    for (const [i, c] of r.cards.entries()) {
      assert.deepEqual(Object.keys(c), ['singerId', 'tier', 'prob', 'value', 'labels', 'deposit', 'rest', 'picked', 'slot', 'nominatedBy', 'demandedBy']);
      const t = config.booking.tiers[i];
      assert.deepEqual([c.tier, c.prob, c.value], [t.key, t.prob, t.value]);
      const q = B.quote(singerOf(s, c.singerId));
      assert.deepEqual([c.deposit, c.rest], [q.deposit, q.rest]);
      assert.equal(c.slot, c.singerId === a ? 'ootori' : c.singerId === b ? 'opener1' : null);
      assert.equal(c.picked, c.slot !== null);
    }
  }
  assert.ok(v.singers.every((x) => x.booked === null), '確定の前は booked は null');
  const after = closeBooking(U, s).state;
  assert.equal(U.view(after).booking, null);
  const booked = Object.fromEntries(U.view(after).singers.filter((x) => x.booked).map((x) => [x.id, x.booked]));
  assert.deepEqual(booked, { [a]: 'ootori', [b]: 'opener1' });
  assert.equal(U.view(U.create({ seed: 1 })).booking, null);
});

test('(7) C6：出演交渉の操作はどれも、渡した state を書き換えず、乱数を引かず（引くのは回す決定だけ。T-716）、同じ操作なら同じ結果で、JSON で往復できる。view・actions も', () => {
  const s = toPhase(U, 8, 'booking');
  const json = JSON.stringify(s);
  U.view(s);
  U.view(s);
  U.actions(s);
  assert.equal(JSON.stringify(s), json);
  for (const a of U.actions(s)) {
    const r = step(U, s, a);
    assert.equal(JSON.stringify(s), json);
    assert.equal(r.state.rng === s.rng, a.type !== 'proceed');
    assert.deepEqual(plain(U.apply(JSON.parse(json), a)), plain(r));
  }
});

test('(7) 乱数：おすすめを選んで開いても選ばずに開いても、開いた直後の state は picks のほか同じ（候補の札も）。だれに声をかけても、閉じてから打診に入るまでに引く乱数の数は同じ', () => {
  const NB = engineWith(noBooking);
  for (const seed of [1, 2, 3, 4]) {
    const a = plain(toPhase(U, seed, 'booking'));
    const b = plain(toPhase(NB.engine, seed, 'booking'));
    assert.ok(b.booking.rows.every((r) => r.picks.length === 0) && a.booking.rows.some((r) => r.picks.length > 0));
    for (const x of [a, b]) for (const r of x.booking.rows) delete r.picks;
    assert.deepEqual(a, b, `seed ${seed}`);
    const E = QUIET.engine;
    const x = toPhase(E, seed, 'booking');
    // T-716（企画書16.8）：回すときに選んだ組の数だけ引くので、閉じたところで乱数をそろえて比べる（前の期待：そろえずに同じ）
    const rngAt = (st) => run(E, Object.assign(plain(closeBooking(E, st).state), { rng: x.rng }), (y) => y.phase === 'offer').rng;
    assert.equal(rngAt(x), rngAt(unpick(E, x)), `seed ${seed}`);
  }
});

// ---------------------------------------------------------------------------
// (8) 保存（docs/api.md 12.6・8.1節。7E4）
// ---------------------------------------------------------------------------

test('(8) 年の始めの state は bookings が空・booking が null。声がけをした年をまたいでも空に戻り、保存を往復できる', () => {
  let nextYears = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    let s = U.create({ seed });
    assert.deepEqual([plain(s.bookings), s.booking], [[], null]);
    s = run(U, s, (x) => x.year === 2 || x.phase === 'ending');
    if (s.phase === 'ending') continue;
    assert.deepEqual([plain(s.bookings), s.booking], [[], null]);
    const parsed = Dopa.save.parse(Dopa.save.serialize({ best: null, run: Dopa.save.toRun(s) }));
    assert.equal(parsed.broken, false);
    assert.deepEqual(plain(Dopa.save.resume(parsed.run)), plain(s));
    nextYears += 1;
  }
  assert.ok(nextYears >= 3, `${nextYears}`);
});

test('(8) M6 の形の保存（声がけのキーがない）から続けて、その年に声がけ会議が開き、声がけした歌手が出て、次の年の始めも保存できる', () => {
  let next = 0;
  for (const key of ['year1', 'year3']) {
    const run0 = Dopa.save.parse(M6[key]).run;
    assert.ok(!('bookings' in run0) && !('booking' in run0), '足場');
    const s = Dopa.save.resume(run0);
    assert.deepEqual([plain(s.bookings), s.booking, s.v], [[], null, 1]);
    let picks = null;
    const end = run(U, s, (x) => x.phase === 'result', (b, a, r) => {
      const e = r.events.find((y) => y.type === 'bookingClosed');
      if (e) picks = e.picks;
      U.view(r.state);
    });
    assert.ok(picks && picks.length > 0, key);
    assert.equal(end.year, s.year);
    const n = U.apply(end, U.actions(end)[0]).state;
    if (n.phase === 'ending') continue;
    assert.deepEqual(plain(Dopa.save.resume(Dopa.save.toRun(n))), plain(n));
    next += 1;
  }
  assert.ok(next >= 1);
});

test('(8) 声がけのキーの形が違う保存は読まない（null。例外を投げない）', () => {
  const run0 = plain(U.create({ seed: 1 }));
  assert.ok(Dopa.save.resume(run0));
  for (const patch of [{ bookings: null }, { bookings: 'x' }, { bookings: [1] }, { bookings: [{ slot: 'tori' }] }, { booking: 'x' }, { booking: [] }]) {
    assert.equal(Dopa.save.resume(Object.assign(plain(run0), patch)), null, JSON.stringify(patch));
  }
});
