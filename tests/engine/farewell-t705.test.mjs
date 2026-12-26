// 引退宣言（エンジン）のテスト（T-705。企画書16.5・16.7、D-074 (b9)(b15)・D-075 H5、docs/api.md 12.4、docs/backlog.md「T-705 の完了条件」）。
// 期待する決まりは企画書の文から写す。確率・額・上乗せは仮の値なので config から読む。
// T-734（企画書16.12）：声がけは5月・8月・9月の3回、打診は10月10日になった。足場は「3回とも閉じたところ」にうわさを立て、9月21日〜10月9日に宣言する。
// 回のあいだに宣言したときは (2) のさいごの2つ。
// (1) 宣言　(2) 声がけしていれば　(3) 声がけしていなければ：打診・特別な上乗せ・無理な演出・大トリのしわ寄せ　(4) 本番　(5) 翌年の引退
// (6) 代役・ケチ進行・おまかせ　(7) sim の2つの AI　(8) 純粋・乱数　(9) 保存

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noBinds } = require('../helpers/engine.js');
const { askable, cardOf, cardsOf, deal } = require('../helpers/offer.js'); // T-717：頼めるのは札の歌手だけ（企画書16.8）
const { withSpins, draftOf, bookYear, toRound, closeBooking } = require('../helpers/booking.js');
const { withPlan } = require('../helpers/plan.js'); // T-721（企画書16.9）
const M6 = require('./fixtures/m6-save.json');
const T704 = require('./fixtures/t704-save.json');
const T711 = require('./fixtures/t711-save.json'); // T-711 の版（3fd9943）で書いた保存（retiring なし。seed 2 の1年目と balanced の3年目の始め。うわさが3人）

const Dopa = loadEngine();
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10 + 1e-6) / 10 + 0;
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const NEED = config.cast.perTeam * 2;
const ANNOUNCE = config.growth.farewell.announce;
const FAREWELL = config.offer.farewell;
const LAST = config.show.lastStage;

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
  c.momentumKinds.find((k) => k.key === 'surge').weight = 0;
}
const announceOf = (c) => c.growth.farewell.announce;
// うわさの立った歌手が必ず宣言し、声がけしていれば必ず来る／必ず来ないエンジン（ほかの勝手に起きるものなし）
const LATE = { month: 9, day: 21 }; // 3回目の出演交渉（9月20日）の次の日
const COMES = engineWith((c) => (quiet(c), Object.assign(announceOf(c), { rate: 1, lastStageBooked: 1, from: LATE })));
const AWAY = engineWith((c) => (quiet(c), Object.assign(announceOf(c), { rate: 1, lastStageBooked: 0, from: LATE })));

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
const viewOf = (X, s, id) => X.view(s).singers.find((x) => x.id === id);
const rowOf = (X, s, id) => cardOf(X.view(s), id);
const linesOf = (X, s, key) => plain(X.view(s).budget.lines.filter((x) => x.key === key));
const d = (month, day) => Dopa.calendar.dayIndex({ month, day });
// 3回の出演交渉を閉じたすぐあとの state（1年目。6組に声がけ）に、うわさを立てる。pick(s) がうわさの歌手の id を選ぶ
function rumored(X, seed, pick) {
  const s = plain(run(X, X.create({ seed }), (x) => x.phase === 'year' && x.done.includes('trend')));
  s.farewellHints = pick(s);
  return s;
}
const notBooked = (s, k = 0) => plain(s.singers).filter((x) => !s.bookings.some((b) => b.singerId === x.id)).sort((a, b) => b.popularity - a.popularity)[k].id;
const toOffer = (X, s, onStep) => run(X, s, (x) => x.phase === 'offer', onStep);
const toPhase = (X, s, phase, onStep) => run(X, s, (x) => x.phase === phase, onStep);

// ---------------------------------------------------------------------------
// (1) 宣言（16.5「年の途中で『今年で引退』と発表することがある」・16.7「宣言は年の途中」「宣言するのは半分ほど」）
// ---------------------------------------------------------------------------

test('(1) 値：宣言の時期は、5月の出演交渉のあとから歌手の打診の前の日まで（枠を選び直せるうちに知らせる）。確率は 0〜1 で、声がけしていれば 95% 前後', () => {
  assert.ok(d(ANNOUNCE.from.month, ANNOUNCE.from.day) > d(config.calendar.eventDates.booking.month, config.calendar.eventDates.booking.day));
  assert.ok(d(ANNOUNCE.to.month, ANNOUNCE.to.day) < d(config.calendar.eventDates.offer.month, config.calendar.eventDates.offer.day));
  assert.ok(ANNOUNCE.rate > 0 && ANNOUNCE.rate < 1);
  assert.ok(ANNOUNCE.lastStageBooked >= 0.9 && ANNOUNCE.lastStageBooked < 1);
});

test('(1) うわさ（ほのめかし）の立った歌手だけが、rate の割合で、時期の中のある日に宣言する。うわさのない歌手は宣言しない。同じシード・年・歌手なら同じ', () => {
  let said = 0;
  let coming = 0;
  let all = 0;
  const months = {};
  for (let seed = 1; seed <= 1500; seed += 1) {
    for (const year of [2, 5]) {
      const s = { seed, year, farewellHints: ['sg1', 'sg7'] };
      for (const id of ['sg1', 'sg7']) {
        all += 1;
        const p = Dopa.growth.announcePlan(s, id);
        assert.deepEqual(plain(p), plain(Dopa.growth.announcePlan(s, id)));
        if (!p) continue;
        said += 1;
        if (p.coming) coming += 1;
        assert.ok(p.day >= d(ANNOUNCE.from.month, ANNOUNCE.from.day) && p.day <= d(ANNOUNCE.to.month, ANNOUNCE.to.day));
        const m = Dopa.calendar.dateOf(p.day).month;
        months[m] = (months[m] || 0) + 1;
      }
      assert.equal(Dopa.growth.announcePlan(s, 'sg2'), null);
    }
  }
  assert.ok(near(said / all, ANNOUNCE.rate, 0.03), `${said / all}`);
  assert.ok(near(coming / said, ANNOUNCE.lastStageBooked, 0.02), `${coming / said}`);
  for (const m of [6, 7, 8, 9]) assert.ok(months[m] / said > 0.2, JSON.stringify(months)); // 時期（T-734 で10月9日まで）の中で偏らない
});

test('(1) 宣言は止めない知らせ：年の進行のまま、イベント retireAnnounced と、目立たせる履歴の行（alert）が1つずつ流れる。前の日までは印がなく、宣言の日から singer.retiring', () => {
  const X = COMES.engine;
  for (const seed of [1, 2, 3, 4]) {
    const s0 = rumored(X, seed, (s) => [s.bookings[0].singerId, notBooked(s)]);
    const ids = s0.farewellHints;
    const plan = new Map(ids.map((id) => [id, COMES.growth.announcePlan(s0, id).day]));
    const seen = [];
    toOffer(X, s0, (b, a, r) => {
      const news = r.events.filter((e) => e.type === 'retireAnnounced');
      const items = r.events.filter((e) => e.type === 'fed').flatMap((e) => e.items).filter((x) => x.kind === 'singer' && x.alert); // T-609 から、予算が減った行・トラブルの行も alert
      assert.equal(items.length, news.length);
      news.forEach((e, i) => {
        assert.equal(e.day, plan.get(e.singerId));
        assert.ok(e.day > b.day && e.day <= r.state.day);
        assert.equal(items[i].day, e.day);
        assert.equal(items[i].kind, 'singer');
        assert.ok(items[i].text.includes(viewOf(X, r.state, e.singerId).name) && items[i].text.includes('引退'), items[i].text);
        assert.ok(X.view(r.state).feed.some((x) => x.alert && x.text === items[i].text));
        assert.deepEqual([viewOf(X, b, e.singerId).retiring, viewOf(X, r.state, e.singerId).retiring], [false, true]);
        assert.equal(viewOf(X, r.state, e.singerId).farewellHint, true, 'うわさの印の意味は変えない');
        seen.push(e.singerId);
      });
      if (news.length) assert.ok(r.state.phase === 'year' || r.state.phase === 'offer', r.state.phase);
      for (const x of X.view(r.state).singers) assert.equal(x.retiring, plan.has(x.id) && plan.get(x.id) <= r.state.day);
    });
    assert.deepEqual(seen.slice().sort(), ids.slice().sort());
  }
});

test('(1) 大御所ほど起きやすい（うわさの確率は格・出場回数で決まり、宣言はそのうちの同じ割合）。何年も遊ぶと、引退宣言のある年は1年目になく、2年目から起きる', () => {
  const s = Dopa.engine.create({ seed: 1 }).singers[0];
  const at = (n) => Dopa.growth.hintChance(Object.assign(plain(s), { appearances: n, popularity: 60 }));
  const veteran = config.tiers.find((t) => t.key === 'veteran').minAppearances;
  assert.ok(at(veteran) > at(1) && at(1) > 0);
  const rows = Dopa.sim.many({ n: 40, policy: 'balanced' }).flatMap((r) => plain(r.yearRows));
  assert.ok(rows.filter((y) => y.year === 1).every((y) => y.retires === 0));
  assert.ok(rows.some((y) => y.year === 2 && y.retires > 0));
});

// ---------------------------------------------------------------------------
// (2) 声がけしていれば（16.5「ほぼ確実にこの番組を引退の場にしてくれる」・16.7「来なかったときは声がけ料を戻す」）
// ---------------------------------------------------------------------------

test('(2) 声がけした歌手が宣言すると、ラストステージになる：声がけ・約束の額・予算はそのまま、打診なしで出場者に入り、約束の枠で歌う', () => {
  const X = COMES.engine;
  for (const seed of [1, 2, 3]) {
    const s0 = rumored(X, seed, (s) => [s.bookings[s.bookings.length - 1].singerId]);
    const id = s0.farewellHints[0];
    const s = toOffer(X, s0, (b, a, r) => {
      for (const e of r.events) if (e.type === 'retireAnnounced') assert.deepEqual(plain(e), { type: 'retireAnnounced', singerId: id, day: e.day, booked: true, lastStage: true, away: false, delta: 0 });
    });
    assert.deepEqual(plain(s.bookings), plain(s0.bookings));
    assert.equal(X.view(s).budget.left, X.view(s0).budget.left);
    const v = viewOf(X, s, id);
    assert.deepEqual([v.retiring, v.lastStage, v.retireAway, v.cast], [true, true, false, true]);
    // T-717：声がけ済みなので札にはいない（前：rows の booked の行）。特別な頼み方もない
    assert.ok(X.view(s).offer.booked.some((x) => x.singerId === id) && !rowOf(X, s, id));
    assert.deepEqual([COMES.casting.farewellStageOf(s, v), COMES.casting.displacesOf(s, v), COMES.casting.feesFor(s, id).some((x) => x.key === 'farewell')], [null, null, false]);
    const o = toPhase(X, s, 'order');
    const slot = s0.bookings[s0.bookings.length - 1].slot;
    assert.equal(o.order.indexOf(id), Dopa.show.slotIndex(slot, NEED));
    assert.deepEqual(plain(X.view(o).order.adjust), []);
  }
});

test('(2) 来ないとき：声がけから外れ、声がけ料も残りも戻る（予算の行が両方消える）。約束を破ったことにならず（違約金・調整費・翌年の断りやすさなし）、今年はもう頼めない。枠は打診で埋まる', () => {
  const X = AWAY.engine;
  for (const seed of [1, 2, 3]) {
    const s0 = rumored(X, seed, (s) => [s.bookings[1].singerId]);
    const b0 = s0.bookings[1];
    const id = b0.singerId;
    const before = X.view(s0).budget;
    let event = null;
    let line = null;
    const s = toOffer(X, s0, (b, a, r) => {
      for (const e of r.events) if (e.type === 'retireAnnounced') event = plain(e);
      if (event && !line) line = r.events.find((e) => e.type === 'fed').items.find((x) => x.kind === 'singer' && x.alert);
    });
    const back = r1(b0.deposit + b0.rest);
    assert.deepEqual(event, { type: 'retireAnnounced', singerId: id, day: event.day, booked: true, lastStage: false, away: true, delta: back });
    assert.equal(line.delta, back);
    const after = X.view(s);
    assert.equal(after.budget.left, r1(before.left + back));
    for (const key of ['booking', 'bookingRest']) assert.equal(linesOf(X, s, key).length, linesOf(X, s0, key).length - 1);
    for (const key of ['bookingPenalty', 'adjust']) assert.deepEqual(linesOf(X, s, key), []);
    assert.deepEqual(plain(s.grudges), []);
    assert.ok(!s.bookings.some((x) => x.singerId === id) && !s.cast.some((x) => x.id === id));
    const v = viewOf(X, s, id);
    assert.deepEqual([v.retiring, v.lastStage, v.retireAway, v.booked, v.cast], [true, false, true, null, false]);
    assert.ok(!rowOf(X, s, id) && !X.view(s).offer.booked.some((x) => x.singerId === id)); // T-717：札に出ない（前：declined の行）
    assert.ok(!X.actions(s).some((a) => a.singerId === id));
    // 頼める歌手にも数えない（残りの枠と同じ数まで減ったら断らない、の数え方が狂って8組そろわなくならないように）
    assert.ok(!AWAY.casting.available(s).some((x) => x.id === id));
    assert.equal(AWAY.casting.slack(s), s.singers.length - s.bookings.length - 1 - (NEED - s.cast.length));
    assert.equal(X.apply(s, { type: 'offerFarewellStage', singerId: id }).events[0].type, 'rejected');
    const full = toPhase(X, s, 'show');
    assert.equal(full.order.length, NEED);
    assert.ok(!full.order.includes(id));
  }
});

test('(2) ラストステージの声がけを取り消すと、もうラストステージではない（ふつうの取り消しと同じく違約金・翌年まで）。降板しても同じ', () => {
  const X = COMES.engine;
  const s0 = rumored(X, 2, (s) => [s.bookings[0].singerId]);
  const id = s0.farewellHints[0];
  const s = toOffer(X, s0);
  const r = step(X, s, { type: 'releaseBooking', singerId: id });
  assert.ok(r.events[0].penalty > 0);
  assert.deepEqual([viewOf(X, r.state, id).retiring, viewOf(X, r.state, id).lastStage], [true, false]);
  const t = plain(toPhase(X, s, 'announce'));
  t.trouble = { singerId: id, team: null, kind: config.trouble.kinds.heavy[0].key };
  COMES.trouble.resolve(t, null);
  assert.equal(viewOf(X, t, id).lastStage, false);
});

test('(2) 出演交渉の回のあいだの宣言（企画書16.12「うわさの人を先に選べばラストステージになりうる」）：5月に声がけしていれば、約束はそのままラストステージ。来ないなら声がけ料が戻り、空いた枠は次の回に出ず10月の行になる', () => {
  for (const coming of [1, 0]) {
    const D = engineWith((c) => (quiet(c), Object.assign(announceOf(c), { rate: 1, lastStageBooked: coming, from: { month: 6, day: 10 }, to: { month: 6, day: 20 } })));
    const X = D.engine;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const may = plain(run(X, X.create({ seed }), (x) => x.phase === 'year' && x.done.includes('booking')));
      const b = may.bookings[seed % 3];
      may.farewellHints = [b.singerId];
      const { state } = bookYear(X, may, () => null);
      const s = toOffer(X, state);
      const v = viewOf(X, s, b.singerId);
      assert.deepEqual([v.retiring, v.lastStage, v.retireAway, v.cast], coming ? [true, true, false, true] : [true, false, true, false]);
      assert.deepEqual(plain(s.bookings.filter((x) => x.slot === b.slot)), coming ? [b] : []);
      assert.equal(X.view(s).offer.rows.some((r) => r.key === b.slot), !coming);
      assert.equal(linesOf(X, s, 'booking').length, coming ? 6 : 5);
      const show = toPhase(X, s, 'show');
      assert.equal(show.order.includes(b.singerId), !!coming);
    }
  }
});

test('(2) 声がけしていない歌手が5月のあとに宣言すると、8月・9月の札には出ず、10月に特別な頼み方が出る（docs/api.md 12.12）', () => {
  const D = engineWith((c) => (quiet(c), Object.assign(announceOf(c), { rate: 1, from: { month: 6, day: 10 }, to: { month: 6, day: 20 } })));
  const X = D.engine;
  let shown = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const may = plain(run(X, X.create({ seed }), (x) => x.phase === 'year' && x.done.includes('booking')));
    const cards = (s) => plain(s.booking.rows.flatMap((r) => r.cards.map((c) => c.singerId)));
    const summer = toRound(X, may, 'summer');
    const later = cards(summer).concat(cards(toRound(X, closeBooking(X, summer).state, 'trend'))); // うわさがなければ出る人
    for (const id of new Set(later)) {
      if (may.bookings.some((b) => b.singerId === id)) continue;
      const rumor = Object.assign(plain(may), { farewellHints: [id] });
      let s = rumor;
      for (const key of ['summer', 'trend']) {
        s = toRound(X, s, key);
        assert.ok(viewOf(X, s, id).retiring && !cards(s).includes(id), `seed ${seed} ${key} ${id}`);
        s = closeBooking(X, s).state;
      }
      s = toOffer(X, s);
      assert.ok(rowOf(X, s, id).farewellStage, `seed ${seed} ${id}：10月の札`);
      shown += 1;
    }
  }
  assert.ok(shown > 50, `${shown}`);
});

// ---------------------------------------------------------------------------
// (3) 声がけしていなければ（16.5「かなり難しい」「ギャラを大きく上乗せするか、無理な演出」「ほかの歌手にしわ寄せ」）
// ---------------------------------------------------------------------------

test('(3) 打診は受けてもらいにくい：相場・安く・上乗せの提示に refusal が足され（理由の行）、特別な上乗せだけが大きく下げる。宣言していない歌手には特別な上乗せも無理な演出も出ない', () => {
  const X = COMES.engine;
  const cap = config.offer.refusal.range;
  let low = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    const s0 = rumored(X, seed, (s) => [notBooked(s, 2)]);
    const id = s0.farewellHints[0];
    const s = toOffer(X, s0);
    const v = X.view(s);
    assert.deepEqual(plain(v.offer.fees.map((f) => f.key)), config.offer.fees.map((f) => f.key), 'どの歌手にも出せる提示の並びは変わらない');
    assert.deepEqual(plain(v.offer.farewellFee), FAREWELL.fee);
    const row = cardOf(v, id);
    const calm = plain(s);
    calm.retiring = [];
    const was = rowOf(X, calm, id);
    assert.equal(was.refusal.farewell, undefined);
    const sum = (q) => q.reasons.reduce((a, x) => a + x.delta, 0);
    for (const f of config.offer.fees) {
      const [a, b] = [row.refusal[f.key], was.refusal[f.key]];
      assert.equal(a.amount, b.amount);
      assert.ok(near(sum(a) - sum(b), FAREWELL.refusal), `${sum(a)} ${sum(b)}`);
      assert.ok(a.reasons.some((x) => x.text === config.offer.texts.farewell));
      // 仲のいい相手が出るぶん（相性の理由の行）を除いて見る
      const friends = a.reasons.filter((x) => x.text.includes(' が出る（') && x.delta < 0).reduce((q, x) => q - x.delta, 0);
      assert.ok(a.p + friends >= 0.5 && (a.p > b.p || b.p === cap[1]), `${f.key} ${a.p}`); // かなり難しい（上の限りに届いていなければ、前より断られる）
    }
    const special = row.refusal.farewell;
    assert.equal(special.amount, r1(viewOf(X, s, id).fee * FAREWELL.fee.rate));
    assert.ok(near(special.p, Math.min(cap[1], Math.max(cap[0], sum(special)))));
    assert.ok(near(sum(special), sum(was.refusal.standard) + FAREWELL.refusal + config.offer.refusal.fee.farewell));
    assert.ok(special.p <= was.refusal.standard.p && special.p < row.refusal.high.p, `${special.p}`); // 宣言していない歌手に相場どおりで頼むくらいには受けやすい
    assert.equal(special.leftAfter, r1(v.budget.left - special.amount));
    if (special.p <= 0.2) low += 1;
    for (const x of cardsOf(v)) if (x.singerId !== id) assert.deepEqual([x.refusal.farewell, x.farewellStage, x.displaces], [undefined, null, null]);
    const acts = X.actions(s).filter((a) => a.type === 'offerFarewellStage' || a.fee === 'farewell');
    assert.deepEqual(plain(acts), [{ type: 'offer', singerId: id, fee: 'farewell' }, { type: 'offerFarewellStage', singerId: id }]);
  }
  assert.ok(low > 0);
});

test('(3) 特別な上乗せ：受けたらラストステージになり、出したギャラを払う。断られたら今年はもう頼めない（ふつうの打診と同じ）。相場どおりで受けてもらえたときも、ラストステージ', () => {
  const X = COMES.engine;
  const seen = { accept: 0, decline: 0, hold: 0 };
  let standard = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const s0 = rumored(X, seed, (s) => [notBooked(s, 1)]);
    const id = s0.farewellHints[0];
    const s = toOffer(X, s0);
    const left = X.view(s).budget.left;
    const r = step(X, s, { type: 'offer', singerId: id, fee: 'farewell' });
    const e = r.events[0];
    seen[e.answer] += 1;
    assert.equal(e.amount, r1(viewOf(X, s, id).fee * FAREWELL.fee.rate));
    const v = viewOf(X, r.state, id);
    assert.deepEqual([v.cast, v.lastStage], [e.answer === 'accept', e.answer === 'accept']);
    assert.equal(X.view(r.state).budget.left, e.answer === 'accept' ? r1(left - e.amount) : left);
    assert.equal(X.actions(r.state).some((a) => a.singerId === id), e.answer === 'hold');
    const t = step(X, s, { type: 'offer', singerId: id, fee: 'high' });
    if (t.events[0].answer === 'accept') {
      standard += 1;
      assert.equal(viewOf(X, t.state, id).lastStage, true);
    }
  }
  assert.ok(seen.accept > seen.decline && seen.decline > 0, JSON.stringify(seen));
  assert.ok(standard < seen.accept / 2, `上乗せだけで受けた ${standard}・特別な上乗せで受けた ${seen.accept}`);
});

test('(3) 無理な演出：必ず受ける（返事のスロットを回さない・乱数を引かない）。相場どおりのギャラと演出の代金を払い、見込み（leftAfter・over）と同じ残りになる。打診を閉じる行にも代金が入る', () => {
  const X = COMES.engine;
  for (let seed = 1; seed <= 10; seed += 1) {
    const s0 = rumored(X, seed, (s) => [notBooked(s)]);
    const id = s0.farewellHints[0];
    const s = toOffer(X, s0);
    const fee = viewOf(X, s, id).fee;
    const left = X.view(s).budget.left;
    const row = rowOf(X, s, id);
    assert.deepEqual(plain(row.farewellStage), { fee, cost: FAREWELL.stageCost, leftAfter: r1(left - fee - FAREWELL.stageCost), over: r1(left - fee - FAREWELL.stageCost) < 0 });
    const r = step(X, s, { type: 'offerFarewellStage', singerId: id });
    assert.deepEqual(plain(r.events), [{ type: 'offered', singerId: id, fee: 'standard', amount: fee, p: 0, answer: 'accept', farewellStage: FAREWELL.stageCost }]);
    assert.equal(r.state.rng, s.rng);
    assert.equal(r.state.counts.spins.offer, s.counts.spins.offer);
    assert.equal(X.view(r.state).budget.left, row.farewellStage.leftAfter);
    const name = viewOf(X, s, id).name;
    assert.deepEqual(linesOf(X, r.state, 'farewellStage'), [{ key: 'farewellStage', label: `特別なセット（${name}のラストステージ）`, value: -FAREWELL.stageCost, singerId: id }]); // singerId は T-707
    assert.deepEqual([viewOf(X, r.state, id).lastStage, viewOf(X, r.state, id).cast], [true, true]);
    assert.equal(X.apply(r.state, { type: 'offerFarewellStage', singerId: id }).events[0].type, 'rejected', '2回は頼めない');
    let close = null;
    run(X, r.state, (x) => x.phase !== 'offer', (b, a, q) => (close = q.events.find((e) => e.type === 'eventClosed') || close));
    const invited = linesOf(X, r.state, 'singer');
    assert.ok(close.summary.includes(`特別なセット ${FAREWELL.stageCost}億円`), close.summary);
    assert.ok(close.delta <= -r1(fee + FAREWELL.stageCost) && invited.length === 1);
  }
  // 出場者がそろったあとは頼めない
  const s0 = rumored(X, 3, (s) => [notBooked(s)]);
  const full = step(X, toOffer(X, s0), { type: 'autoOffer' }).state;
  assert.equal(COMES.casting.farewellStageOf(full, viewOf(X, full, s0.farewellHints[0])), null); // T-717：行が決まると札は残らない（前：rows の行）
  assert.ok(!X.actions(full).some((a) => a.type === 'offerFarewellStage'));
});

test('(3) 大トリのしわ寄せ：受けた歌手は最初の曲順で大トリ。そこにいた声がけした歌手は動いたことになり、調整費と機嫌の下がりが order.adjust に出る（頼む前の displaces と同じ額）。確定で払う', () => {
  const X = COMES.engine;
  for (let seed = 1; seed <= 10; seed += 1) {
    const s0 = rumored(X, seed, (s) => [notBooked(s)]);
    const id = s0.farewellHints[0];
    const s = toOffer(X, s0);
    const pushed = s.bookings.find((b) => b.slot === 'ootori');
    assert.ok(pushed, '足場：大トリに声がけした歌手がいる');
    const cost = r1(config.booking.move.fixed + pushed.rest * config.booking.move.restRate);
    assert.deepEqual(plain(rowOf(X, s, id).displaces), { singerId: pushed.singerId, slot: 'ootori', cost });
    const o = toPhase(X, step(X, s, { type: 'offerFarewellStage', singerId: id }).state, 'order');
    assert.equal(o.order[NEED - 1], id);
    assert.equal(new Set(o.order).size, NEED);
    const v = X.view(o);
    assert.deepEqual(plain(v.order.adjust), [{ singerId: pushed.singerId, slot: 'ootori', cost, mood: -1 }], '動くのは大トリの1組だけ');
    const r = step(X, o, { type: 'proceed' });
    assert.deepEqual(plain(r.events[0]), { type: 'bookingMoved', moves: plain(v.order.adjust), cost });
    assert.equal(X.view(r.state).budget.left, v.order.leftAfterAdjust);
    // 元の歌手に大トリを返せば（入れ替え）、調整費はかからない
    const at = o.order.indexOf(pushed.singerId);
    const back = step(X, o, { type: 'swap', a: at, b: NEED - 1 }).state;
    assert.deepEqual(plain(X.view(back).order.adjust), []);
  }
});

test('(3) 2人が受けたら、人気の高い1人だけが大トリを求める（動く声がけした歌手は1組のまま）。大トリに声がけがなければ、しわ寄せはない', () => {
  const X = COMES.engine;
  for (const seed of [1, 2, 3, 4]) {
    const s0 = rumored(X, seed, (s) => [notBooked(s, 3), notBooked(s, 1)]);
    const [lower, higher] = s0.farewellHints;
    let s = step(X, toOffer(X, s0), { type: 'offerFarewellStage', singerId: lower }).state;
    assert.equal(rowOf(X, s, higher).displaces, null, 'もう大トリを求めている歌手がいる');
    s = step(X, s, { type: 'offerFarewellStage', singerId: higher }).state;
    const o = toPhase(X, s, 'order');
    const pop = (id) => viewOf(X, o, id).popularity;
    // 同じ人気なら顔ぶれの並び（casting.farewellGuests。T-721 の顔ぶれで、同じ人気になる年が出た）
    const first = o.singers.find((x) => [lower, higher].includes(x.id) && x.popularity === Math.max(pop(higher), pop(lower)));
    assert.equal(o.order[NEED - 1], first.id);
    assert.equal(X.view(o).order.adjust.length, 1);
    assert.ok(o.order.includes(lower) && o.order.includes(higher));
  }
  const open = plain(bookYear(X, X.create({ seed: 1 }), (s) => Object.assign(draftOf(X, s), s.booking.round === 'booking' ? { ootori: undefined } : {})).state); // 大トリだけ空ける
  open.farewellHints = [notBooked(open)];
  const s = toOffer(X, open);
  assert.equal(rowOf(X, s, open.farewellHints[0]).displaces, null);
  const o = toPhase(X, step(X, s, { type: 'offerFarewellStage', singerId: open.farewellHints[0] }).state, 'order');
  assert.equal(o.order[NEED - 1], open.farewellHints[0]);
  assert.deepEqual(plain(X.view(o).order.adjust), []);
});

// ---------------------------------------------------------------------------
// (4) 本番（16.5「視聴率が大きく上がる（トリ・大トリならなおさら）」）
// ---------------------------------------------------------------------------

test('(4) ラストステージの歌手の時間の視聴率だけに value、トリ・大トリなら ＋ closing。出来・得点・乱数・ほかの組は同じ。今年の話題と重なる。上乗せの数は実際に上がった分', () => {
  assert.ok(LAST.value > config.show.surged.value && LAST.closing > 0, '大きく上がり、トリ・大トリでさらに大きい');
  const X = COMES.engine;
  const count = { closing: 0, other: 0, both: 0 };
  for (const seed of [1, 2, 3]) {
    const s0 = toPhase(X, X.create({ seed }), 'show');
    for (const b of s0.bookings) Object.assign(b, { hit: false, boost: 0 }); // 出演交渉の当たり（T-716）は別に足されるので、ここでは外れにそろえる
    const n = s0.order.length;
    const play = (s) => {
      const out = [];
      let x = s;
      for (let i = 0; i < n; i += 1) {
        const r = step(X, x, { type: 'perform' });
        out.push(plain(r.events.find((e) => e.type === 'performed')));
        x = r.state;
      }
      return { out, x };
    };
    const base = play(s0);
    assert.ok(base.out.every((e) => e.lastStage === false && e.lastStageBoost === 0));
    const factor = Dopa.show.shortfallFactor(s0);
    for (let k = 0; k < n; k += 1) {
      const id = s0.order[k];
      const surged = k % 2 ? [id] : [];
      const on = Object.assign(plain(s0), { surged, retiring: [{ singerId: id, day: 100, lastStage: true, away: false }] });
      assert.deepEqual(plain(X.view(on).show.extras.slice(-1 - surged.length)[0]), `ラストステージ：${viewOf(X, on, id).name}`);
      const got = play(on);
      assert.equal(got.x.rng, base.x.rng);
      const closing = k >= n - 2;
      const want = (LAST.value + (closing ? LAST.closing : 0)) * factor;
      const more = surged.length ? (config.show.surged.value + (closing ? config.show.surged.closing : 0)) * factor : 0;
      const slot = X.view(on).show.slots[k];
      assert.deepEqual([slot.lastStage, slot.lastStageClosing], [true, closing]);
      got.out.forEach((e, i) => {
        const b = base.out[i];
        assert.deepEqual([e.singerId, e.grade, e.score], [b.singerId, b.grade, b.score]);
        assert.equal(e.lastStage, i === k);
        assert.ok(near(e.lastStageBoost, i === k ? want : 0, 1e-5) && near(e.surgedBoost, i === k ? more : 0, 1e-5));
        if (i === k) assert.ok(near(slot.lastStageBoost, e.lastStageBoost));
        e.curve.forEach((p, j) => {
          const up = p.us - b.curve[j].us;
          if (i !== k) assert.equal(up, 0);
          else if (p.us < config.show.clamp[1]) assert.ok(near(up, want + more, 0.1 + 1e-9), `seed ${seed} ${i} 番目 ${up} / ${want + more}`);
        });
      });
      const done = step(X, got.x, { type: 'proceed' }).state;
      assert.deepEqual(plain(X.view(done).result.lastStage), [id]);
      count[closing ? 'closing' : 'other'] += 1;
      if (surged.length) count.both += 1;
    }
  }
  assert.ok(count.closing > 0 && count.other > 0 && count.both > 0, JSON.stringify(count));
});

// ---------------------------------------------------------------------------
// (5) 翌年（16.7「宣言しなかった歌手は、いまどおり年の始めに引退する」）
// ---------------------------------------------------------------------------

test('(5) 宣言した歌手は次の年の始めに必ず引退する（followThrough が 0 でも）。うわさだけの歌手は followThrough のまま。次の年には印が消える', () => {
  for (const followThrough of [0, 1]) {
    const X = engineWith((c) => (quiet(c), Object.assign(announceOf(c), { rate: 0.5, lastStageBooked: 1, from: LATE }), (c.growth.farewell.followThrough = followThrough), (c.producer.missLimit = 99)));
    let said = 0;
    let silent = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      const s0 = rumored(X.engine, seed, (s) => s.singers.slice(0, 4).map((x) => x.id));
      const s = toPhase(X.engine, s0, 'result');
      const retiring = s.retiring.map((x) => x.singerId);
      const r = step(X.engine, s, { type: 'nextYear' });
      const farewell = plain(r.events.find((e) => e.type === 'yearStarted').farewell);
      for (const id of s0.farewellHints) {
        const gone = !r.state.singers.some((x) => x.id === id);
        assert.equal(gone, farewell.includes(id));
        if (retiring.includes(id)) {
          assert.ok(gone, '宣言した歌手が残った');
          said += 1;
        } else {
          assert.equal(gone, followThrough === 1);
          silent += 1;
        }
      }
      assert.deepEqual(plain(r.state.retiring), []);
      assert.ok(X.engine.view(r.state).singers.every((x) => !x.retiring && !x.lastStage && !x.retireAway));
    }
    assert.ok(said > 5 && silent > 5, `${said} ${silent}`);
  }
});

// ---------------------------------------------------------------------------
// (6) 代役・ケチ進行・おまかせ
// ---------------------------------------------------------------------------

test('(6) おまかせは、ほかに頼める歌手がいるあいだ引退を宣言した歌手に頼まない（頼んだ覚えのない調整費を出さない）。代役の候補・ケチ進行の替わりにもならない', () => {
  const X = COMES.engine;
  for (let seed = 1; seed <= 15; seed += 1) {
    const s0 = rumored(X, seed, (s) => [notBooked(s, 0), notBooked(s, 1), notBooked(s, 2)]);
    const s = toOffer(X, s0);
    const r = step(X, s, { type: 'autoOffer' });
    assert.equal(r.state.cast.length, NEED);
    for (const e of r.events) assert.ok(!s0.farewellHints.includes(e.singerId));
    const t = plain(toPhase(X, r.state, 'announce'));
    t.trouble = { singerId: t.cast[0].id, team: null, kind: config.trouble.kinds.heavy[0].key };
    for (const c of COMES.trouble.candidates(t)) assert.ok(!s0.farewellHints.includes(c.singer.id));
    t.trouble = null;
    t.money.meeting -= 50; // 足りない年にする
    for (const o of COMES.money.cutOptions(t)) if (o.kind === 'singer') assert.ok(!s0.farewellHints.includes(o.ref.to));
  }
});

test('(6) ラストステージを約束した歌手は、ケチ進行で安い歌手に替えられない（演出の代金の行も残る）。降板したら、ギャラだけ戻り、演出の代金は戻らない', () => {
  const X = COMES.engine;
  for (const seed of [1, 2, 3]) {
    const s0 = rumored(X, seed, (s) => [notBooked(s)]);
    const id = s0.farewellHints[0];
    const s = plain(toPhase(X, step(X, toOffer(X, s0), { type: 'offerFarewellStage', singerId: id }).state, 'announce'));
    const poor = plain(s);
    poor.money.meeting -= 50;
    const opts = COMES.money.cutOptions(poor).filter((o) => o.kind === 'singer');
    assert.ok(opts.every((o) => o.ref.from !== id));
    const fee = s.cast.find((c) => c.id === id).fee;
    const left = X.view(s).budget.left;
    s.trouble = { singerId: id, team: s.cast.find((c) => c.id === id).team, kind: config.trouble.kinds.heavy[0].key };
    COMES.trouble.resolve(s, null);
    assert.equal(X.view(s).budget.left, r1(left + fee));
    assert.equal(linesOf(X, s, 'farewellStage').length, 1);
  }
});

// ---------------------------------------------------------------------------
// (7) sim の2つの AI（docs/api.md 12.7）
// ---------------------------------------------------------------------------

test('(7) balanced は、特別な上乗せと調整費を払っても予備費が残るなら頼み、残らないなら頼まない。popular は人気の順が回ってきたら予算を見ずに頼む。声がけの決め方は変えない', () => {
  const X = COMES.engine;
  const S = COMES.sim;
  let asked = 0;
  let skipped = 0;
  let top = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const s0 = rumored(X, seed, (s) => [notBooked(s)]);
    const id = s0.farewellHints[0];
    const s = plain(toOffer(X, s0));
    if (seed % 2) s.money.meeting -= COMES.money.left(s.money) - 1.5; // T-708：奇数のシードは残りを 1.5億円にする（おすすめの協賛が増え、残らない年がなくなったため）
    const v = X.view(s);
    const pop = (r) => viewOf(X, s, r.singerId).popularity;
    const first = askable(v).sort((a, b) => pop(b) - pop(a))[0].singerId; // T-717：札の中でいちばん人気の高い人
    assert.deepEqual(plain(S.decide(s, 'popular')), { type: 'offer', singerId: first, fee: first === id ? 'farewell' : 'standard' });
    if (first === id) top += 1;
    const row = rowOf(X, s, id);
    const others = askable(v).filter((r) => r.singerId !== id).map((r) => r.refusal.standard.amount).sort((a, b) => a - b);
    const total = row.refusal.farewell.amount + row.displaces.cost + (v.offer.need - v.offer.count - 1) * others[0];
    const can = total <= v.budget.left - v.budget.total * config.sim.reserve + 1e-9;
    const a = plain(S.decide(s, 'balanced'));
    assert.equal(a.singerId === id && a.fee === 'farewell', can, `seed ${seed}`);
    if (can) asked += 1;
    else {
      assert.equal(a.fee, 'standard');
      skipped += 1;
    }
  }
  assert.ok(asked > 0 && skipped > 0 && top > 10, `${asked} ${skipped} ${top}`);
  // 頼んで受けてもらったあと、曲順の AI はラストステージの歌手の位置を動かさない
  const s = toPhase(X, step(X, toOffer(X, rumored(X, 1, (q) => [notBooked(q)])), { type: 'offerFarewellStage', singerId: notBooked(rumored(X, 1, () => [])) }).state, 'order');
  let o = s;
  for (let i = 0; i < 40 && o.phase === 'order'; i += 1) {
    const a = S.decide(o, 'balanced');
    if (a.type === 'proceed') break;
    o = step(X, o, a).state;
  }
  assert.equal(o.order[NEED - 1], s.order[NEED - 1]);
});

// ---------------------------------------------------------------------------
// (8) 純粋・乱数
// ---------------------------------------------------------------------------

test('(8) 宣言は本筋の乱数を引かない：宣言のないエンジンと比べて、打診に入るまでの state.rng・歌手の数値が同じ。だれに声をかけたかで、宣言する・日は変わらない', () => {
  const NONE = engineWith((c) => (quiet(c), (announceOf(c).rate = 0)));
  for (const seed of [1, 2, 3, 4, 5]) {
    const s0 = rumored(COMES.engine, seed, (s) => [s.bookings[0].singerId, notBooked(s)]);
    const a = toOffer(COMES.engine, s0);
    const b = toOffer(NONE.engine, s0);
    assert.equal(a.retiring.length, 2);
    assert.equal(b.retiring.length, 0);
    assert.equal(a.rng, b.rng);
    assert.deepEqual(plain(a.singers), plain(b.singers));
    // T-717：打診の札は、引退を宣言した歌手を先に出すので、配り直してから比べる
    const same = Object.assign(plain(a), { retiring: [], feed: a.feed.filter((x) => !(x.kind === 'singer' && x.alert)) });
    assert.deepEqual(plain(deal(COMES, same)), plain(b));
    const other = plain(s0);
    other.bookings = [];
    assert.deepEqual(plain(COMES.growth.announcePlan(other, s0.farewellHints[0])), plain(COMES.growth.announcePlan(s0, s0.farewellHints[0])));
  }
});

test('(8) 1年目は宣言がない（うわさは2年目の始めから）：宣言のないエンジンと1年目の結果まで同じ state', () => {
  const NONE = engineWith((c) => (announceOf(c).rate = 0));
  for (let seed = 1; seed <= 10; seed += 1) {
    const a = toPhase(Dopa.engine, Dopa.engine.create({ seed }), 'result');
    assert.equal(JSON.stringify(a), JSON.stringify(toPhase(NONE.engine, NONE.engine.create({ seed }), 'result')));
  }
});

test('(8) 頼む操作は渡した state を書き換えず、view・actions は乱数を引かない。同じ state と操作なら同じ結果。actions が出す操作は断られない（いろいろな歩き方で3年）', () => {
  const X = engineWith((c) => (Object.assign(announceOf(c), { rate: 1, lastStageBooked: 0.6 }), (c.growth.farewell.max = 1), (c.growth.farewell.hint = { rookie: 0.3, regular: 0.3, veteran: 0.3 }), (c.producer.missLimit = 99)));
  const used = { stage: 0, farewell: 0, away: 0 };
  for (let seed = 1; seed <= 12; seed += 1) {
    let x = (seed * 7919) >>> 0;
    const rand = () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296);
    let s = X.engine.create({ seed });
    for (let i = 0; i < 4000 && s.year < 4 && s.phase !== 'ending'; i += 1) {
      const acts = X.engine.actions(s);
      const wish = acts.filter((a) => a.type === 'offerFarewellStage' || a.fee === 'farewell');
      const a = wish.length && rand() < 0.5 ? wish[Math.floor(rand() * wish.length)] : s.phase === 'offer' && rand() < 0.5 ? acts[Math.floor(rand() * acts.length)] : acts[0];
      const before = JSON.stringify(s);
      X.engine.view(s);
      const r = step(X.engine, s, a);
      assert.equal(JSON.stringify(s), before);
      if (a.type === 'offerFarewellStage' || a.fee === 'farewell') assert.equal(JSON.stringify(X.engine.apply(plain(s), plain(a))), JSON.stringify(r));
      if (a.type === 'offerFarewellStage') used.stage += 1;
      if (a.fee === 'farewell') used.farewell += 1;
      used.away += r.events.filter((e) => e.type === 'retireAnnounced' && e.away).length;
      if (s.phase === 'offer' && r.state.phase !== 'offer') assert.equal(r.state.cast.length, NEED, 'どんな頼み方でも出場者がそろう');
      assert.deepEqual(plain(r.state), r.state && JSON.parse(JSON.stringify(r.state)));
      s = r.state;
    }
  }
  assert.ok(used.stage > 3 && used.farewell > 3 && used.away > 0, JSON.stringify(used));
});

// ---------------------------------------------------------------------------
// (9) 保存（docs/api.md 12.6）
// ---------------------------------------------------------------------------

test('(9) M6・T-704・T-711 の形の保存（retiring なし）は空で埋めて読み、うわさはそのまま残る。うわさの歌手はその年の途中で宣言し、1年遊べて次の年も保存できる', () => {
  let said = 0;
  let next = 0;
  for (const [name, data] of [['M6', M6], ['T-704', T704], ['T-711', T711]]) {
    for (const key of ['year1', 'year3']) {
      const parsed = Dopa.save.parse(data[key]);
      assert.equal(parsed.broken, false);
      assert.ok(!('retiring' in parsed.run), `足場：${name} の形に retiring はない`);
      const s = Dopa.save.resume(parsed.run);
      assert.ok(s, `${name} ${key}`);
      assert.deepEqual([plain(s.retiring), s.v], [[], 1]);
      assert.deepEqual(plain(s.farewellHints), plain(parsed.run.farewellHints));
      if (name === 'T-711') assert.deepEqual(plain(s), withPlan(Dopa, withSpins(Object.assign(plain(parsed.run), { retiring: [], suspended: [], binds: [], broken: [] }))), 'ほかは変わらない'); // suspended は T-706、binds・broken は T-707、counts.spins の2つは T-716
      const plan = plain(s.farewellHints).filter((id) => Dopa.growth.announcePlan(s, id));
      for (const way of ['first', 'balanced', 'popular']) {
        const heard = [];
        const X = { actions: (q) => (way === 'first' ? Dopa.engine.actions(q) : [Dopa.sim.decide(q, way)]), apply: Dopa.engine.apply };
        const x = run(X, s, (q) => q.year > s.year || q.phase === 'ending', (b, a, r) => {
          for (const e of r.events) if (e.type === 'retireAnnounced') heard.push(e.singerId);
          Dopa.engine.view(r.state);
        });
        assert.deepEqual(heard.slice().sort(), plan.slice().sort());
        said += heard.length;
        if (x.phase === 'ending') continue;
        assert.ok(plan.every((id) => !x.singers.some((q) => q.id === id)));
        assert.deepEqual(plain(Dopa.save.resume(Dopa.save.toRun(x))), plain(x));
        next += 1;
      }
    }
  }
  assert.ok(said > 0 && next >= 6, `${said} ${next}`);
});

test('(9) 壊れた retiring は読まない', () => {
  const s = plain(Dopa.engine.create({ seed: 3 }));
  assert.deepEqual(s.retiring, []);
  assert.ok(Dopa.save.resume(plain(s)));
  for (const bad of [null, {}, 'x', [1], ['sg1'], [{ singerId: 1, day: 3 }], [{ singerId: 'sg1' }]]) assert.equal(Dopa.save.resume(Object.assign(plain(s), { retiring: bad })), null, JSON.stringify(bad));
});
