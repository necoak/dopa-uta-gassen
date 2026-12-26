// 活動自粛（企画書の「謹慎」。エンジン）のテスト（T-706。企画書16.5・16.7・2節「歌手のトラブル」・10節、D-074 (b10)(b15)・D-075 H3、
// docs/api.md 12.4 (x1)、docs/backlog.md「T-706 の完了条件」）。期待する決まりは企画書の文から写す。確率・上限は仮の値なので config から読む。
// T-734（企画書16.12）：声がけは5月・8月・9月の3回、打診は10月10日になった。足場は「3回とも閉じたところ」（start）から、9月28日（打診の前）・10月14日（打診のあと）に起こす。
// 回のあいだ（7月10日）に起きたときは (2) の2つ目。
// (1) いつ・だれに　(2) 打診の前　(3) 打診のあと　(4) I1 の数え方と上限　(5) ほかの決まりとの組み合わせ　(6) 8組そろう　(7) sim　(8) 純粋・乱数　(9) 保存

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { withSpins, toRound, closeBooking } = require('../helpers/booking.js');
const { withPlan } = require('../helpers/plan.js'); // T-721（企画書16.9）
const { loadEngine } = require('../helpers/engine.js');
const { cardOf } = require('../helpers/offer.js'); // T-717：頼めるのは札の歌手だけ（企画書16.8）
const { expectedCandidates } = require('../helpers/substitute.js');
const M6 = require('./fixtures/m6-save.json');
const T705 = require('./fixtures/t705-save.json'); // T-705 の版（928929e）で書いた保存（suspended なし。seed 2 の1年目と balanced の3年目の始め）

const Dopa = loadEngine();
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10 + 1e-6) / 10 + 0;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const NEED = config.cast.perTeam * 2;
const SUSPENSION = config.trouble.suspension;
const d = (month, day) => Dopa.calendar.dayIndex({ month, day });
const dayOf = (key) => Dopa.calendar.dayIndex(config.calendar.eventDates[key]);
const EVENT_DAYS = Dopa.calendar.eventDays().map((e) => e.day);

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
  c.trouble.suspension.rate = 0;
  c.growth.farewell.announce.rate = 0;
  c.momentumKinds.find((k) => k.key === 'surge').weight = 0;
}
// 持ち味「お騒がせ」の歌手だけが、その日に必ず活動自粛になるエンジン（ほかの勝手に起きるものなし）。だれに起きるかは only で決める
const onDay = (month, day, more) =>
  engineWith((c) => {
    quiet(c);
    Object.assign(c.trouble.suspension, { rate: 1e-12, from: { month, day }, to: { month, day } });
    c.singer.traits.find((t) => t.key === 'scandal').effect.suspension = 1e12;
    if (more) more(c);
  });
// state の歌手のうち ids だけをお騒がせにする（写しを返す）
function only(state, ids) {
  const s = plain(state);
  for (const x of s.singers) x.trait = ids.includes(x.id) ? 'scandal' : null;
  return s;
}
const QUIET = engineWith(quiet);
const JULY = onDay(7, 10); // 5月と8月の出演交渉のあいだ
const SEPTEMBER = onDay(9, 28); // 3回の出演交渉のあと・打診の前
const OCTOBER = onDay(10, 14); // 打診のあと・発表の前
const NOVEMBER = onDay(11, 28); // 発表のあと・曲順の前
const DECEMBER = onDay(12, 30); // 曲順のあと・本番の前の日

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
const toPhase = (X, s, phase, onStep) => run(X, s, (x) => x.phase === phase, onStep);
const afterEvent = (X, s, key) => run(X, s, (x) => x.phase === 'year' && x.done.includes(key));
const viewOf = (X, s, id) => X.view(s).singers.find((x) => x.id === id);
const linesOf = (X, s, key, id) => plain(s.money.spend.filter((x) => x.key === key && (!id || x.id === id)));
const nameOf = (s, id) => s.singers.find((x) => x.id === id).name;
const start = (seed) => afterEvent(QUIET.engine, QUIET.engine.create({ seed }), 'trend'); // 3回の出演交渉を閉じたところ（6組に声がけ）
const startMay = (seed) => afterEvent(QUIET.engine, QUIET.engine.create({ seed }), 'booking'); // 5月の回を閉じたところ（3組に声がけ）

// ---------------------------------------------------------------------------
// (1) いつ・だれに（16.7「起きる相手は声がけした歌手と出場が決まった歌手」・16.5「お騒がせの持ち味ほど起きやすい」）
// ---------------------------------------------------------------------------

test('(1) 値：時期は5月の出演交渉の次の日から本番の前の日まで（打診の日をまたぐ）。字は活動自粛。重いトラブルの抽選では出ない（prob 0）', () => {
  assert.equal(d(SUSPENSION.from.month, SUSPENSION.from.day), dayOf('booking') + 1);
  assert.equal(d(SUSPENSION.to.month, SUSPENSION.to.day), dayOf('show') - 1);
  assert.ok(SUSPENSION.rate > 0 && SUSPENSION.rate < 0.1);
  assert.ok(SUSPENSION.maxPerYear >= 1);
  const kind = config.trouble.kinds.heavy.find((k) => k.key === 'suspension');
  assert.deepEqual(plain(kind), { key: 'suspension', label: '活動自粛', prob: 0 });
  for (let k = 1; k <= 300; k += 1) {
    const D = Dopa;
    const s = { day: 200, year: 1, dropoutYears: [], happened: { heavy: 0 }, cast: [{ id: 'sg1', team: null }], singers: [Object.assign(plain(D.engine.create({ seed: 1 }).singers[0]), { id: 'sg1' })] };
    const r = D.trouble.rollHeavy(s, Object.assign(D.rng.create(k), { chance: () => true }));
    assert.notEqual(r.detail.kind, 'suspension');
  }
});

test('(1) 起きる日：時期の中の、予定のイベントでない日にばらける。確率は rate、お騒がせは × effect.suspension。同じシード・年・歌手なら同じ', () => {
  const weight = config.singer.traits.find((t) => t.key === 'scandal').effect.suspension;
  assert.ok(weight > 1);
  const count = { scandal: 0, clutch: 0 };
  const days = new Set();
  let before = 0;
  const n = 20000;
  for (let seed = 1; seed <= n; seed += 1) {
    for (const trait of ['scandal', 'clutch']) {
      const day = Dopa.trouble.suspendPlan({ seed, year: 3 }, { id: 'sg4', trait });
      if (day === null) continue;
      assert.equal(day, Dopa.trouble.suspendPlan({ seed, year: 3 }, { id: 'sg4', trait }));
      count[trait] += 1;
      days.add(day);
      if (day < dayOf('offer')) before += 1;
      assert.ok(day > dayOf('booking') && day < dayOf('show') && !EVENT_DAYS.includes(day), `${day}`);
    }
  }
  assert.ok(near(count.clutch / n, SUSPENSION.rate, 0.004), `${count.clutch / n}`);
  assert.ok(near(count.scandal / n, SUSPENSION.rate * weight, 0.006), `${count.scandal / n}`);
  assert.ok(days.size > 150, `${days.size}`);
  const all = count.scandal + count.clutch;
  // 打診の前と後に、日の数のとおりに分かれる（T-734：打診が10月10日になって、前が約6割）
  const free = Array.from({ length: dayOf('show') }, (_, i) => i).filter((i) => i > dayOf('booking') && !EVENT_DAYS.includes(i));
  const share = free.filter((i) => i < dayOf('offer')).length / free.length;
  assert.ok(share > 0.5 && share < 0.7 && near(before / all, share, 0.03), `${before / all} ${share}`);
});

test('(1) 起きる相手：打診の前は声がけした歌手だけ、打診のあとは出場者だけ。声がけ会議より前・ほかの歌手には起きない（多数のシード）', () => {
  const D = engineWith((c) => {
    c.trouble.suspension.rate = 0.05;
  });
  let before = 0;
  let after = 0;
  for (let seed = 1; seed <= 150; seed += 1) {
    let s = D.engine.create({ seed });
    while (s.phase !== 'result') {
      const r = step(D.engine, s, D.sim.decide(s, seed % 2 ? 'balanced' : 'popular'));
      for (const e of r.events) {
        if (e.type !== 'suspended') continue;
        assert.ok(s.done.includes('booking') && !EVENT_DAYS.includes(e.day));
        assert.equal(e.before, !s.done.includes('offer'));
        assert.equal(e.booked, s.bookings.some((b) => b.singerId === e.singerId));
        if (e.before) assert.ok(e.booked && e.day < dayOf('offer'));
        else assert.ok(s.cast.some((c) => c.id === e.singerId) && e.day > dayOf('offer') && e.day < dayOf('show'));
        if (e.before) before += 1;
        else after += 1;
      }
      s = r.state;
    }
  }
  assert.ok(before > 10 && after > 10, `${before} ${after}`);
  // だれにも声をかけていない・声がけしていない歌手だけがその日に当たる：何も起きない
  const s = start(1);
  const free = s.singers.filter((x) => !s.bookings.some((b) => b.singerId === x.id)).map((x) => x.id);
  assert.equal(s.bookings.length, 6, '足場');
  const t = toPhase(SEPTEMBER.engine, only(s, free), 'offer');
  assert.deepEqual([plain(t.suspended), t.bookings.length], [[], 6]);
});

// ---------------------------------------------------------------------------
// (2) 打診の前（16.7「止めない知らせ（枠が空く）」・16.5「払った声がけ料は戻らない」）
// ---------------------------------------------------------------------------

test('(2) 打診の前：画面を止めず、イベント suspended と目立たせる履歴の行が1つ。声がけから外れ、声がけ料の行は残り、残りの行だけが消える', () => {
  const X = SEPTEMBER.engine;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s0 = start(seed);
    const b = s0.bookings[seed % s0.bookings.length];
    const id = b.singerId;
    const s1 = only(s0, [id]);
    const left = X.view(s1).budget.left;
    let seen = 0;
    const s = toPhase(X, s1, 'offer', (p, a, r) => {
      assert.ok(['year', 'stage', 'cut'].includes(p.phase), p.phase);
      for (const e of r.events) assert.ok(!(e.type === 'eventOpened' && e.key === 'trouble'), '降板の画面は開かない');
      const ev = r.events.filter((e) => e.type === 'suspended');
      if (!ev.length) return;
      seen += 1;
      assert.deepEqual(plain(ev), [{ type: 'suspended', singerId: id, day: d(9, 28), booked: true, before: true, delta: b.rest }]);
      const items = r.events.filter((e) => e.type === 'fed').flatMap((e) => e.items).filter((x) => x.alert);
      assert.equal(items.length, 1);
      assert.deepEqual([items[0].day, items[0].kind, items[0].delta], [d(9, 28), 'trouble', b.rest]);
      assert.ok(items[0].text.includes(nameOf(s0, id)) && items[0].text.includes('活動自粛') && items[0].text.includes('戻らない'), items[0].text);
      assert.ok(!/謹慎|不祥事|[{}]/.test(items[0].text), items[0].text);
      assert.ok(X.view(r.state).feed.some((x) => x.alert && x.text === items[0].text));
      assert.equal(X.view(r.state).budget.left, r1(X.view(p).budget.left + b.rest));
      assert.deepEqual([viewOf(X, p, id).suspended, viewOf(X, r.state, id).suspended], [false, true]);
    });
    assert.equal(seen, 1);
    assert.ok(Number.isFinite(left));
    assert.equal(linesOf(X, s, 'booking', id).length, 1, '声がけ料は戻らない');
    assert.equal(linesOf(X, s, 'booking', id)[0].value, b.deposit);
    assert.deepEqual(linesOf(X, s, 'bookingRest', id), [], '残りは払わない');
    assert.deepEqual(plain(s.suspended), [{ singerId: id, day: d(9, 28), before: true }]);
    assert.equal(s.bookings.length, s0.bookings.length - 1);
    // 枠が空き、もう頼めない（打診で埋める）
    // T-717（前：rows に declined で残る）：声がけ済みの並びにも札にも出ず、空いた枠の行がある
    assert.ok(!X.view(s).offer.booked.some((x) => x.singerId === id) && !cardOf(X.view(s), id));
    assert.ok(X.view(s).offer.rows.some((r) => r.key === b.slot));
    assert.ok(!X.actions(s).some((a) => a.singerId === id));
    for (const fee of ['standard', 'high']) assert.equal(X.apply(s, { type: 'offer', singerId: id, fee }).events[0].type, 'rejected');
    assert.ok(!SEPTEMBER.casting.available(s).some((x) => x.id === id));
    const full = toPhase(X, s, 'show');
    assert.equal(full.order.length, NEED);
    assert.ok(!full.order.includes(id));
    assert.deepEqual(linesOf(X, full, 'bookingRest', id), [], '発表でも残りを払わない');
  }
});

test('(2) 出演交渉の回のあいだ（7月10日）に起きたとき：5月に声がけした歌手が外れ、8月・9月の札には出ない。空いた枠は次の回には出ず、10月の打診の行になる（企画書16.12）', () => {
  const X = JULY.engine;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s0 = startMay(seed);
    assert.deepEqual(plain(s0.bookings.map((b) => b.slot)).sort(), ['midpoint', 'ootori', 'tori']);
    const b = s0.bookings[seed % 3];
    let s = only(s0, [b.singerId]);
    for (const key of ['summer', 'trend']) {
      s = toRound(X, s, key);
      assert.deepEqual(plain(s.suspended), [{ singerId: b.singerId, day: d(7, 10), before: true }]);
      assert.ok(!s.booking.rows.some((r) => r.key === b.slot || r.cards.some((c) => c.singerId === b.singerId)), `seed ${seed} ${key}`);
      s = closeBooking(X, s).state;
    }
    s = toPhase(X, s, 'offer');
    assert.equal(s.bookings.length, 5);
    assert.ok(X.view(s).offer.rows.some((r) => r.key === b.slot));
    assert.deepEqual([linesOf(X, s, 'booking', b.singerId).length, linesOf(X, s, 'bookingRest', b.singerId)], [1, []]);
    const full = toPhase(X, s, 'show');
    assert.ok(full.order.length === NEED && !full.order.includes(b.singerId));
  }
});

// ---------------------------------------------------------------------------
// (3) 打診のあと（16.7「降板の画面（代役の候補3人）」）
// ---------------------------------------------------------------------------

test('(3) 打診のあと：降板の画面が開き、代役の候補3人か枠を詰める。声がけした歌手なら声がけ料は戻らず、残りは払わない（発表のあとでも）。見込みと確定が同じ', () => {
  let subs = 0;
  for (const [D, key] of [[OCTOBER, 'offer'], [NOVEMBER, 'announce'], [DECEMBER, 'order']]) {
    const X = D.engine;
    for (const seed of [1, 2, 3]) {
      const s0 = afterEvent(QUIET.engine, start(seed), key);
      const b = s0.bookings[seed];
      const id = b.singerId;
      let ev = null;
      const s = toPhase(X, only(s0, [id]), 'trouble', (p, a, r) => {
        for (const e of r.events) if (e.type === 'suspended') ev = plain(e);
        if (ev) {
          const types = r.events.map((e) => e.type);
          assert.ok(types.indexOf('advanced') < types.indexOf('suspended') && types.indexOf('suspended') < types.indexOf('eventOpened'), types.join());
          assert.ok(!r.events.some((e) => e.type === 'fed' && e.items.some((x) => x.text.includes('活動自粛'))), '履歴の行は手当てを決めたとき');
          assert.equal(X.view(r.state).budget.left, X.view(p).budget.left, 'お金が動くのは手当てのとき');
        }
      });
      const team = s0.cast.find((c) => c.id === id).team;
      assert.deepEqual(ev, { type: 'suspended', singerId: id, day: s.day, booked: true, before: false, delta: 0 });
      assert.deepEqual([s.event.key, s.event.random, s.day], ['trouble', true, d(D.config.trouble.suspension.from.month, D.config.trouble.suspension.from.day)]);
      const v = X.view(s).trouble;
      assert.deepEqual([v.singerId, v.team, v.kind, v.kindLabel, v.candidates.length], [id, team, 'suspension', '活動自粛', config.trouble.substitute.candidates]);
      assert.deepEqual(plain(v.candidates.map((c) => c.singerId)), expectedCandidates(plain(s), config).map((c) => c.singerId));
      const shrunk = step(X, s, { type: 'shrink' });
      assert.equal(X.view(shrunk.state).budget.left, r1(X.view(s).budget.left + b.rest));
      assert.equal(shrunk.state.cast.length, NEED - 1);
      const c = v.candidates[1];
      const r = step(X, s, { type: 'substitute', singerId: c.singerId });
      assert.equal(X.view(r.state).budget.left, c.leftAfter);
      subs += 1;
      for (const t of [shrunk.state, r.state]) {
        assert.deepEqual([linesOf(X, t, 'booking', id).length, linesOf(X, t, 'bookingRest', id).length], [1, 0]);
        assert.ok(!t.bookings.some((x) => x.singerId === id));
        assert.deepEqual([t.dropouts[0].singerId, t.dropouts[0].kind], [id, 'suspension']);
        const line = t.feed.filter((x) => x.text.includes('活動自粛'));
        assert.equal(line.length, 1);
        assert.ok(line[0].text.includes('活動自粛で降板'), line[0].text);
        const show = toPhase(X, t, 'show');
        assert.ok(!show.order.includes(id));
        assert.equal(show.order.length, t.cast.length);
      }
    }
  }
  assert.equal(subs, 9);
});

test('(3) 打診で呼んだ歌手が活動自粛になったときは、いまの降板と同じ（ギャラは返る）', () => {
  const X = OCTOBER.engine;
  const s0 = afterEvent(QUIET.engine, start(2), 'offer');
  const c = s0.cast.find((x) => !x.booked);
  const s = toPhase(X, only(s0, [c.id]), 'trouble');
  assert.equal(s.trouble.singerId, c.id);
  const r = step(X, s, { type: 'shrink' });
  assert.equal(X.view(r.state).budget.left, r1(X.view(s).budget.left + c.fee));
  assert.deepEqual(linesOf(X, r.state, 'singer', c.id), []);
});

// ---------------------------------------------------------------------------
// (4) I1 の数え方（16.7「数えるのは打診のあとだけ」）と1年の上限
// ---------------------------------------------------------------------------

test('(4) I1：打診のあとの活動自粛は今年の降板（dropouts・dropoutYears・heavy の回数）に入り、打診の前は入らない', () => {
  const s0 = start(3);
  const id = s0.bookings[2].singerId;
  const a = toPhase(SEPTEMBER.engine, only(s0, [id]), 'show');
  assert.deepEqual([a.suspended.length, plain(a.dropouts), plain(a.dropoutYears), a.happened.heavy], [1, [], [], 0]);
  assert.equal(viewOf(SEPTEMBER.engine, a, id).dropped, false);
  const b = toPhase(OCTOBER.engine, only(s0, [id]), 'show');
  assert.deepEqual([b.suspended.length, b.dropouts.length, plain(b.dropoutYears), b.happened.heavy], [1, 1, [1], 1]);
  assert.equal(viewOf(OCTOBER.engine, b, id).dropped, true);
});

test('(4) 上限：活動自粛は打診の前と後を合わせて1年に maxPerYear 回まで。打診のあとは降板の上限（heavy.maxPerYear）にも数えるので、詰め続けても出場者は6組を下回らない', () => {
  const D = engineWith((c) => {
    quiet(c);
    c.trouble.suspension.rate = 1; // 全員が年のどこかで当たる
    Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 0.15 }); // T-734：0.02 → 0.15（打診から本番までが約35日短くなったため）
  });
  const FREE = engineWith((c) => {
    quiet(c);
    c.trouble.suspension.rate = 1;
    c.trouble.suspension.maxPerYear = 99;
    Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 0.15 }); // T-734：0.02 → 0.15（打診から本番までが約35日短くなったため）
  });
  let both = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const s = toPhase(D.engine, D.engine.create({ seed }), 'show');
    assert.equal(s.suspended.length, config.trouble.suspension.maxPerYear);
    assert.ok(s.dropouts.length <= config.trouble.heavy.maxPerYear);
    // 活動自粛の上限を外しても、降板の上限が出場者を守る
    const f = toPhase(FREE.engine, FREE.engine.create({ seed }), 'show');
    assert.equal(f.dropouts.length, config.trouble.heavy.maxPerYear);
    assert.equal(f.happened.heavy, config.trouble.heavy.maxPerYear);
    assert.equal(f.order.length, NEED - config.trouble.heavy.maxPerYear);
    if (new Set(f.dropouts.map((x) => x.kind === 'suspension')).size > 1) both += 1;
  }
  assert.ok(both > 0, '活動自粛とほかの降板が同じ年に起きたシードがある');
});

// ---------------------------------------------------------------------------
// (5) ほかの決まりとの組み合わせ（16.5「約束を破ったことにはしない」。変なことが残らない）
// ---------------------------------------------------------------------------

test('(5) 約束を破ったことにしない：違約金・調整費・grudges・機嫌が動かず、翌年は声がけで選べて、打診も断りやすくならない（前・あとのどちらも）', () => {
  for (const D of [SEPTEMBER, OCTOBER, DECEMBER]) {
    const X = D.engine;
    for (const seed of [2, 5]) {
      const s0 = start(seed);
      const id = s0.bookings[1].singerId;
      const s = toPhase(X, only(s0, [id]), 'result');
      assert.equal(s.suspended.length, 1);
      assert.deepEqual([linesOf(X, s, 'bookingPenalty'), linesOf(X, s, 'adjust'), plain(s.grudges)], [[], [], []]);
      assert.ok(s.bookings.every((b) => b.mood === 0 && !b.moved), '枠が詰まっても、ほかの歌手を動かしたことにならない');
      const n = step(X, s, X.actions(s)[0]).state;
      if (n.phase === 'ending') continue;
      assert.deepEqual([plain(n.suspended), viewOf(X, n, id).suspended], [[], false], '年が変われば消える');
      const m = toPhase(QUIET.engine, n, 'booking');
      assert.equal(QUIET.booking.holdsGrudge(m, id), false, 'T-716：翌年の候補に出られる');
    }
  }
});

test('(5) 引退を宣言した歌手（ラストステージ）が活動自粛になると、ラストステージが残らない：声がけ料は戻らず、特別な上乗せ・無理な演出でも頼み直せず、大トリも求めない。次の年の始めに引退する', () => {
  for (const D of [SEPTEMBER, OCTOBER]) {
    const X = D.engine;
    const s0 = only(start(4), []);
    const b = s0.bookings.find((x) => x.slot === 'ootori') || s0.bookings[s0.bookings.length - 1];
    const id = b.singerId;
    s0.farewellHints = [id];
    s0.retiring = [{ singerId: id, day: d(6, 10), lastStage: true, away: false }];
    s0.singers.find((x) => x.id === id).trait = 'scandal';
    assert.equal(viewOf(X, s0, id).lastStage, true);
    const s = toPhase(X, s0, D === SEPTEMBER ? 'offer' : 'announce');
    assert.deepEqual([viewOf(X, s, id).retiring, viewOf(X, s, id).lastStage, viewOf(X, s, id).suspended], [true, false, true]);
    assert.deepEqual([linesOf(X, s, 'booking', id).length, linesOf(X, s, 'bookingRest', id).length], [1, 0]);
    if (s.phase === 'offer') {
      assert.equal(cardOf(X.view(s), id), undefined); // T-717：札に出ない（前：declined の行）
      assert.equal(X.apply(s, { type: 'offerFarewellStage', singerId: id }).events[0].type, 'rejected');
      assert.equal(X.apply(s, { type: 'offer', singerId: id, fee: 'farewell' }).events[0].type, 'rejected');
    }
    const seen = [];
    const e = toPhase(X, s, 'result', (p, a, r) => {
      for (const x of r.events) if (x.type === 'performed') seen.push(x);
    });
    assert.ok(seen.length >= NEED - 1 && seen.every((x) => !x.lastStage && !x.lastStageBoost && x.singerId !== id));
    assert.deepEqual(plain(X.view(e).result.lastStage), []);
    const n = step(X, e, X.actions(e)[0]).state;
    if (n.phase !== 'ending') assert.ok(!n.singers.some((x) => x.id === id));
  }
});

test('(5) 無理な演出で呼んだラストステージの歌手が活動自粛になったら、降板と同じ：ギャラは返り、演出の代金は戻らず、大トリのしわ寄せは残らない', () => {
  const s0 = plain(start(6));
  const free = s0.singers.find((x) => !s0.bookings.some((b) => b.singerId === x.id)).id;
  s0.farewellHints = [free];
  s0.retiring = [{ singerId: free, day: d(6, 10), lastStage: false, away: false }];
  const X = OCTOBER.engine;
  const o = toPhase(X, only(s0, [free]), 'offer');
  const asked = step(X, o, { type: 'offerFarewellStage', singerId: free }).state;
  assert.equal(viewOf(X, asked, free).lastStage, true);
  const t = toPhase(X, asked, 'trouble');
  assert.equal(t.trouble.singerId, free);
  const fee = t.cast.find((c) => c.id === free).fee;
  const r = step(X, t, { type: 'shrink' }).state;
  assert.equal(X.view(r).budget.left, r1(X.view(t).budget.left + fee));
  assert.deepEqual([linesOf(X, r, 'singer', free).length, linesOf(X, r, 'farewellStage', free).length], [0, 1]);
  const order = toPhase(X, r, 'order');
  assert.deepEqual([viewOf(X, order, free).lastStage, plain(X.view(order).order.adjust)], [false, []]);
});

test('(5) うわさの歌手が活動自粛になったら、その年はもう引退を宣言しない（同じ日でも）。次の年の始めにうわさのとおり引退する', () => {
  let same = 0;
  let later = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s0 = plain(startMay(seed));
    const id = s0.bookings[0].singerId;
    s0.farewellHints = [id];
    const RUMOR = engineWith((c) => (quiet(c), (c.growth.farewell.announce.rate = 1)));
    const plan = RUMOR.growth.announcePlan(s0, id).day;
    for (const day of [plan, dayOf('booking') + 1]) {
      const t = Dopa.calendar.dateOf(day);
      if (EVENT_DAYS.includes(day)) continue;
      const D = onDay(t.month, t.dayOfMonth, (c) => (c.growth.farewell.announce.rate = 1));
      const events = [];
      const s = toPhase(D.engine, only(s0, [id]), 'result', (p, a, r) => events.push(...r.events));
      assert.equal(events.filter((e) => e.type === 'suspended').length, 1);
      assert.equal(events.filter((e) => e.type === 'retireAnnounced').length, 0);
      assert.deepEqual(plain(s.retiring), []);
      const n = step(D.engine, s, D.engine.actions(s)[0]).state;
      if (n.phase !== 'ending') assert.ok(!n.singers.some((x) => x.id === id));
      if (day === plan) same += 1;
      else later += 1;
    }
  }
  assert.ok(same > 5 && later > 5, `${same} ${later}`);
});

test('(5) 今年の話題の歌手が活動自粛になったら、上乗せは残らない（代役にも付かない）。活動自粛のあとは、勢いの上下も急上昇も起きない', () => {
  const X = OCTOBER.engine;
  const s0 = afterEvent(QUIET.engine, start(3), 'offer');
  const id = s0.bookings[0].singerId;
  const s1 = only(s0, [id]);
  s1.surged = [id];
  const t = toPhase(X, s1, 'trouble');
  for (const a of X.actions(t)) {
    const show = toPhase(X, step(X, t, a).state, 'show');
    assert.ok(X.view(show).show.slots.every((x) => !x.surgedBoost && x.singerId !== id));
  }
  // 急上昇が毎日のように起きるエンジン：活動自粛の歌手には来ない
  const HOT = onDay(6, 1, (c) => {
    c.ambient.prob = 1;
    c.momentumKinds.find((k) => k.key === 'surge').weight = 50;
  });
  let moved = 0;
  for (const seed of [1, 2, 3]) {
    const s = startMay(seed);
    const who = s.bookings[0].singerId;
    let out = false;
    toPhase(HOT.engine, only(s, [who]), 'offer', (p, a, r) => {
      for (const e of r.events) {
        if (e.type === 'momentum' && out) assert.notEqual(e.singerId, who);
        if (e.type === 'momentum') moved += 1;
      }
      if (r.state.suspended.length) out = true;
    });
    assert.ok(out);
  }
  assert.ok(moved > 100, `${moved}`);
});

test('(5) 枠を動かして機嫌の下がった歌手が活動自粛になっても、残り・調整費を二重に払わない（調整費は払ったまま、機嫌は消える）', () => {
  const X = DECEMBER.engine;
  const s0 = afterEvent(QUIET.engine, start(5), 'announce');
  const o = toPhase(QUIET.engine, s0, 'order');
  const b = o.bookings.find((x) => x.slot === 'ootori') || o.bookings[0];
  const at = o.order.indexOf(b.singerId);
  const other = o.order.findIndex((id) => !o.bookings.some((x) => x.singerId === id));
  const moved = step(QUIET.engine, o, { type: 'swap', a: Math.min(at, other), b: Math.max(at, other) }).state;
  const closed = step(QUIET.engine, moved, { type: 'proceed' }).state;
  assert.equal(closed.bookings.find((x) => x.singerId === b.singerId).mood, -1);
  const t = toPhase(X, only(closed, [b.singerId]), 'trouble');
  const r = step(X, t, { type: 'shrink' }).state;
  assert.equal(X.view(r).budget.left, r1(X.view(t).budget.left + b.rest));
  assert.deepEqual([linesOf(X, r, 'adjust', b.singerId).length, linesOf(X, r, 'bookingRest', b.singerId).length, linesOf(X, r, 'booking', b.singerId).length], [1, 0, 1]);
  assert.equal(DECEMBER.booking.moodOf(r, b.singerId), 0);
});

test('(5) 今年取り消した歌手には起きない。去年の約束を破られた歌手も、呼べていれば同じ決まりで、grudges は増えも減りもしない', () => {
  const X = OCTOBER.engine;
  const s = toPhase(QUIET.engine, start(2), 'offer');
  const id = s.bookings[0].singerId;
  const rel = step(QUIET.engine, s, { type: 'releaseBooking', singerId: id }).state;
  const e = toPhase(X, only(rel, [id]), 'show');
  assert.deepEqual([plain(e.suspended), plain(e.grudges)], [[], [{ singerId: id, year: 1 }]]);
  // 去年の grudges を持つ歌手（1年目の state の year だけを進めた形）が出場者のとき
  const c = afterEvent(QUIET.engine, start(2), 'offer');
  const guest = c.cast.find((x) => !x.booked).id;
  const g = only(c, [guest]);
  g.grudges = [{ singerId: guest, year: 0 }];
  const f = toPhase(X, g, 'show');
  assert.equal(f.suspended.length, 1);
  assert.deepEqual(plain(f.grudges), [{ singerId: guest, year: 0 }]);
});

// ---------------------------------------------------------------------------
// (6) どんな並びでも8組そろう（casting.slack。docs/api.md 5節）
// ---------------------------------------------------------------------------

test('(6) 声がけした組がみな活動自粛・来ない引退で外れても、打診で8組そろう（顔ぶれが最少の人数でも。断り続けても）', () => {
  let empty = 0;
  for (const comes of [0, 1]) {
    const D = engineWith((c) => {
      quiet(c);
      // 3回の出演交渉のあと・打診の前の19日のうちに
      Object.assign(c.trouble.suspension, { rate: 1, maxPerYear: 99, from: { month: 9, day: 21 }, to: { month: 10, day: 9 } });
      Object.assign(c.growth.farewell.announce, { rate: 1, lastStageBooked: comes, from: { month: 9, day: 21 }, to: { month: 10, day: 9 } });
      c.offer.refusal.range = [0.98, 0.98]; // ほとんど断る
    });
    const X = D.engine;
    for (let seed = 1; seed <= 12; seed += 1) {
      const s0 = plain(start(seed));
      while (s0.singers.length > config.growth.roster.min) {
        const i = s0.singers.findIndex((x) => !s0.bookings.some((b) => b.singerId === x.id));
        const [gone] = s0.singers.splice(i, 1);
        s0.relations = s0.relations.filter((r) => r.a !== gone.id && r.b !== gone.id);
      }
      s0.farewellHints = s0.singers.map((x) => x.id);
      const s = toPhase(X, s0, 'offer');
      assert.ok(s.bookings.length <= 2, `${s.bookings.length}`); // 同じ日に2人が当たると、起きるのは1人だけ（1日に1人まで）
      if (!s.bookings.length) empty += 1;
      assert.ok(D.casting.slack(s) >= 0, `${D.casting.slack(s)}`);
      const full = run(X, s, (x) => x.phase !== 'offer', (p) => assert.ok(D.casting.slack(p) >= 0));
      assert.equal(full.cast.length, NEED);
      assert.equal(new Set(full.cast.map((c) => c.id)).size, NEED);
    }
  }
  assert.ok(empty > 5, `${empty}`);
});

// ---------------------------------------------------------------------------
// (7) sim（yearRow の値そのものは sim-ai.test.mjs）
// ---------------------------------------------------------------------------

test('(7) sim の行：打診のあとの活動自粛の年は降板の年（I1）に入り、打診の前だけの年は入らない。打ち切りなし', () => {
  const D = engineWith((c) => {
    c.trouble.heavy.dayCap = 0; // ほかの降板なし
    c.trouble.suspension.rate = 0.05;
  });
  let before = 0;
  let after = 0;
  for (const policy of ['balanced', 'popular']) {
    for (const r of D.sim.many({ n: 40, policy })) {
      assert.notEqual(r.ended, 'cap');
      for (const y of r.yearRows) {
        assert.equal(y.dropout, y.suspendedAfter > 0);
        assert.equal(y.heavyTroubles, y.suspendedAfter);
        assert.ok(y.suspendedBefore + y.suspendedAfter <= config.trouble.suspension.maxPerYear);
        before += y.suspendedBefore;
        after += y.suspendedAfter;
      }
    }
  }
  assert.ok(before > 10 && after > 10, `${before} ${after}`);
});

// ---------------------------------------------------------------------------
// (8) 純粋・乱数
// ---------------------------------------------------------------------------

test('(8) 本筋の乱数を引かない：活動自粛のない年は、活動自粛のないエンジン（T-705 と同じ）と同じ state・同じ乱数。ある年も、打診の前なら次の打診まで乱数の引く数が同じ', () => {
  const OFF = engineWith((c) => {
    c.trouble.suspension.rate = 0;
  });
  let same = 0;
  let hit = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    let a = Dopa.engine.create({ seed });
    let b = OFF.engine.create({ seed });
    while (a.phase !== 'result' && !a.suspended.length) {
      a = step(Dopa.engine, a, Dopa.engine.actions(a)[0]).state;
      if (a.suspended.length) break;
      b = step(OFF.engine, b, OFF.engine.actions(b)[0]).state;
    }
    if (a.suspended.length) hit += 1;
    else {
      assert.equal(JSON.stringify(a), JSON.stringify(b), `seed ${seed}`);
      same += 1;
    }
  }
  assert.ok(same > 40 && hit > 0, `${same} ${hit}`);
  // 打診の前の1歩：乱数の状態は、活動自粛のないエンジンと同じ（QUIET は勢いの上下だけを引く。引く数は相手によらない）
  for (const seed of [1, 2, 3, 4]) {
    const s = start(seed);
    const id = s.bookings[0].singerId;
    const x = only(s, [id]);
    assert.equal(toPhase(SEPTEMBER.engine, x, 'offer').rng, toPhase(QUIET.engine, x, 'offer').rng, `seed ${seed}`);
  }
});

test('(8) 純粋：渡した state を書き換えず、同じシードと操作なら同じ結果。view・actions は state を変えない。state は JSON の素の値', () => {
  for (const D of [SEPTEMBER, OCTOBER, DECEMBER]) {
    const s0 = start(4);
    const x = only(s0, [s0.bookings[3].singerId]);
    const go = () =>
      toPhase(D.engine, x, 'result', (p, a) => {
        const before = JSON.stringify(p);
        D.engine.view(p);
        D.engine.actions(p);
        D.engine.apply(p, a);
        assert.equal(JSON.stringify(p), before);
      });
    const a = go();
    assert.equal(a.suspended.length, 1);
    assert.equal(JSON.stringify(a), JSON.stringify(go()));
    assert.deepEqual(plain(a), JSON.parse(JSON.stringify(a)));
  }
});

// ---------------------------------------------------------------------------
// (9) 保存（7E4。版 v は 1 のまま）
// ---------------------------------------------------------------------------

test('(9) M6・T-705 の形の保存（suspended なし）は空で埋めて読み、ほかは変わらない。1年遊べて次の年も保存できる', () => {
  let next = 0;
  for (const [name, data] of [['M6', M6], ['T-705', T705]]) {
    for (const key of ['year1', 'year3']) {
      const parsed = Dopa.save.parse(data[key]);
      assert.equal(parsed.broken, false);
      assert.ok(!('suspended' in parsed.run), `足場：${name} の形に suspended はない`);
      const s = Dopa.save.resume(parsed.run);
      assert.ok(s, `${name} ${key}`);
      assert.deepEqual([plain(s.suspended), s.v], [[], 1]);
      if (name === 'T-705') assert.deepEqual(plain(s), withPlan(Dopa, withSpins(Object.assign(plain(parsed.run), { suspended: [], binds: [], broken: [] }))), 'ほかは変わらない');
      for (const way of ['first', 'balanced', 'popular']) {
        const X = { actions: (q) => (way === 'first' ? Dopa.engine.actions(q) : [Dopa.sim.decide(q, way)]), apply: Dopa.engine.apply };
        const x = run(X, s, (q) => q.year > s.year || q.phase === 'ending', (b, a, r) => Dopa.engine.view(r.state));
        if (x.phase === 'ending') continue;
        assert.deepEqual(plain(x.suspended), []);
        assert.deepEqual(plain(Dopa.save.resume(Dopa.save.toRun(x))), plain(x));
        next += 1;
      }
    }
  }
  assert.ok(next >= 4, `${next}`);
});

test('(9) 壊れた suspended は読まない', () => {
  const s = plain(Dopa.engine.create({ seed: 3 }));
  assert.deepEqual(s.suspended, []);
  assert.ok(Dopa.save.resume(plain(s)));
  for (const bad of [null, {}, 'x', [1], ['sg1'], [{ singerId: 1, day: 3 }], [{ singerId: 'sg1' }]]) assert.equal(Dopa.save.resume(Object.assign(plain(s), { suspended: bad })), null, JSON.stringify(bad));
});
