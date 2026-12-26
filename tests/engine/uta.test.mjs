// ドパ歌のエンジンの入口（Dopa.engine）のテスト（T-103：入口4つ・暦（advance）・履歴・予算会議。docs/api.md 3節〜7節、D-009・D-014・D-017）。
// 期待する決まり（イベントの順、進み方の切りかわり、イベントの並び、view の項目）は docs/api.md から写す。
// 日付・確率・額は config の仮の値なので、値そのものより決まりを見る。共通の完了条件 C6（純粋）・C7（actions は断られない）もここで見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { cardsOf } = require('../helpers/offer.js'); // T-717：頼めるのは札の歌手だけ（企画書16.8）

const Dopa = loadEngine();
const U = Dopa.engine;
const C = Dopa.calendar;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));

const LAST = 274; // docs/api.md 3節「暦」
// docs/api.md 3節・4.2節。T-701（企画書16.1。D-073）から8つ（前の期待：11。育成スピンの3つがあり、どれも phase train で開いた）。
// 予定のイベントのキーは、開く phase（eventOpened.key）と同じ名前
// T-703（企画書16.2）から9つ（前の期待：8つ。スポンサー営業のあとに声がけ会議 booking）
const EVENT_ORDER = ['budget', 'plan', 'sponsor', 'booking', 'summer', 'trend', 'offer', 'stage', 'announce', 'order', 'show'];
const RANDOM_KEYS = ['news', 'guest', 'trouble']; // docs/api.md 3節「勝手に起きるイベント」
// T-106 から、素通り（先頭の操作）の年にも、勝手に起きるもの（急な話）とケチ進行（打診を閉じて残りが0を割ったとき）の画面が開く。
// 予定のイベントの決まりを見るテストは、予定のイベント（random が false で、key が cut でないもの）だけを取り出して見る
const planned = (e) => e.scheduled || e.key; // 予定のイベントのキー（出演交渉の3回は phase がどれも booking。T-734）
const isScheduled = (e) => e.type === 'eventOpened' && !e.random && e.key !== 'cut';
const FEED_KINDS = ['month', 'world', 'singer', 'money', 'event', 'trouble']; // docs/api.md 3節
const d = (month, day) => C.dayIndex({ month, day });
const dateOfKey = (key) => C.dayIndex(config.calendar.eventDates[key]);
const ANNOUNCE = dateOfKey('announce');
const DEC24 = d(12, 24);
const DEC25 = d(12, 25);

// 1つ目の出せる操作を選び続ける（素通りだけで進める）。onStep(before, action, result) を毎回呼ぶ。
// 年が untilYear を越えるか、steps 回で止める
function run(state, { untilYear, steps = 2000, onStep, pickAction } = {}) {
  let s = state;
  for (let i = 0; i < steps; i += 1) {
    if (untilYear !== undefined && s.year > untilYear) break;
    const acts = U.actions(s);
    if (!acts.length) break;
    const a = pickAction ? pickAction(acts, i) : acts[0];
    const r = U.apply(s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}

// 1年を素通りで回し、イベントを全部集める
function playYear(seed) {
  const all = [];
  const end = run(U.create({ seed }), {
    untilYear: 1,
    onStep: (before, action, r) => all.push({ before, action, events: r.events, after: r.state }),
  });
  return { all, end };
}

// ---------------------------------------------------------------------------
// 完了条件1：入口4つと create
// ---------------------------------------------------------------------------

test('入口：Dopa.engine に create・apply・view・actions・yearSeconds がある。M1 の仮の名前空間（uta）と見本のエンジンはない（T-201。D-009）', () => {
  for (const k of ['create', 'apply', 'view', 'actions', 'yearSeconds']) assert.equal(typeof U[k], 'function', k);
  assert.equal('uta' in Dopa, false, 'M1 の仮の名前空間（uta）が残っている');
  assert.equal(Dopa.engine.create({ seed: 1 }).phase, 'year', 'Dopa.engine の create がドパ歌の state（year）でない');
  assert.equal(Dopa.engine.create({ seed: 1 }).game, 'uta');
});

test('create：1年目の4月1日の year（day 0）。イベントを返さない（state だけ）', () => {
  const s = U.create({ seed: 11 });
  assert.equal(s.phase, 'year');
  assert.equal(s.day, 0);
  assert.equal(s.year, 1);
  assert.equal(s.events, undefined, 'state にイベントを混ぜない');
  assert.equal(s.mode, 'normal');
  const v = U.view(s);
  assert.equal(v.phase, 'year');
  assert.equal(v.date.label, '4月1日');
  assert.equal(v.budget.decided, false);
  assert.deepEqual(plain(v.feed), []);
  assert.deepEqual(plain(U.actions(s)), [{ type: 'advance' }]);
});

test('create：顔ぶれは T-102 の関数（Dopa.singers）でシードから作る。同じシードで同じ、違うシードで違う', () => {
  for (const seed of [1, 2, 'abc']) {
    const s = U.create({ seed });
    const r = Dopa.singers.fromSeed(seed);
    assert.deepEqual(plain(s.singers), plain(r.singers));
    assert.deepEqual(plain(s.relations), plain(r.relations));
    assert.equal(s.nextSingerId, r.nextId);
    assert.equal(s.rng, r.rng, '乱数の続きも同じ');
  }
  assert.deepEqual(plain(U.create({ seed: 5 })), plain(U.create({ seed: 5 })));
  assert.notDeepEqual(plain(U.create({ seed: 5 }).singers), plain(U.create({ seed: 6 }).singers));
});

// ---------------------------------------------------------------------------
// 完了条件2・3・9：advance、予定のイベントの順と日付、本番、次の年
// ---------------------------------------------------------------------------

// T-701（企画書16.1）：11 → 8つ
test('1年：素通りだけで進めると、11の予定のイベントがこの順で、config の日に開き、12月31日に show（showStarted）', () => {
  for (const seed of [1, 2, 3, 77, 'x']) {
    const { all } = playYear(seed);
    const opened = [];
    const others = [];
    for (const step of all) for (const e of step.events) if (isScheduled(e)) opened.push(e);
    else if (e.type === 'eventOpened') others.push(e);
    assert.deepEqual(plain(opened.map(planned)), EVENT_ORDER, `seed ${seed}`);
    // 予定のほかに開くのは、勝手に起きるもの（random true）と、ケチ進行（random false、detail { need }）だけ
    for (const e of others) {
      if (e.key === 'cut') assert.ok(e.random === false && e.detail.need > 0, JSON.stringify(e));
      else assert.ok(e.random === true && RANDOM_KEYS.includes(e.key), JSON.stringify(e));
    }
    for (const [i, e] of opened.entries()) {
      assert.equal(e.day, dateOfKey(EVENT_ORDER[i]), `${EVENT_ORDER[i]} の日`);
      assert.equal(e.random, false);
      if (!['summer', 'trend'].includes(planned(e))) assert.equal(e.detail, null); // 夏フェスの順位・今年の流行り（T-734）
    }
    const showStep = all.find((s) => s.events.some((e) => e.type === 'showStarted'));
    const types = showStep.events.map((e) => e.type);
    assert.equal(types[types.length - 1], 'showStarted', 'showStarted は最後');
    assert.equal(types[types.length - 2], 'eventOpened');
    assert.equal(showStep.after.day, LAST);
    assert.equal(showStep.after.phase, 'show');
  }
});

test('1年：イベントが開いたら、その phase に入って止まる（advance は出せず、そのイベントの操作だけ。plan・sponsor・stage は T-104、offer・announce は T-105）', () => {
  const { all } = playYear(9);
  for (const step of all) {
    const open = step.events.find((e) => e.type === 'eventOpened');
    if (!open) continue;
    assert.equal(step.after.phase, open.key);
    assert.equal(step.after.day, open.day, '開いた日で止まる（残りの日は進めない）');
    const acts = plain(U.actions(step.after).map((a) => a.type));
    // docs/api.md 4節の「出せる操作」。sponsor・stage は proceed と選ぶ操作。
    // T-606（企画書15.3。docs/api.md 11.3 (r1')）：plan もおすすめのテーマと司会を選んだ状態で開くので、先頭は proceed、続けてテーマ3つ・払える司会
    // （前の期待：選ぶ前なので proceed は出ない＝テーマ3つ・払える司会）
    const hostCount = config.plan.hosts.filter((h) => step.after.air.hosts.includes(h.id) && h.cost <= U.view(step.after).budget.left).length;
    // T-703（企画書16.2）：offer は声がけした歌手がもう出場者にいるので、残りの歌手 × 提示の3つ（前の期待：全員 × 提示の3つ）
    // T-717（企画書16.8）：頼めるのは札の歌手だけ（前の期待：残りの歌手の全員）
    const free = open.key === 'offer' ? cardsOf(U.view(step.after)).length : 0;
    if (open.key === 'offer') assert.ok(free <= 3 * (config.cast.perTeam * 2 - step.after.cast.length));
    const want = {
      budget: ['spinBudget'],
      plan: ['proceed', ...step.after.air.themes.map(() => 'pickTheme'), // T-721（企画書16.9）：今年の3つずつ
         ...Array(hostCount).fill('pickHost')],
      // T-708：おすすめで2社まで選ばれて開くので、出るのは外す2つだけ（前の期待：1社だけ選ばれて開き、全社の分）
      sponsor: ['proceed', ...Array(config.sponsor.max).fill('toggleSponsor')],
      // offer：おまかせと、札の歌手 × 提示の3つ。announce：決めて先へと、朱組 × 銀組の入れ替え
      // T-704（企画書16.3）：いちばん後ろに、声がけした歌手の取り消し
      offer: ['autoOffer', ...Array(free * config.offer.fees.length).fill('offer'), ...step.after.bookings.map(() => 'releaseBooking')],
      // T-107：発表の前に降板して枠を詰めると、組の数がそろわないことがある（docs/api.md 4.3節）ので、朱組の数 × 銀組の数
      announce: ['proceed', ...Array(open.key === 'announce' ? U.view(step.after).announce.teams.shu.length * U.view(step.after).announce.teams.gin.length : 0).fill('swapTeam')],
      // T-106：ニュースは proceed（不祥事は searchSponsor も）、急な話は見送る・呼ぶ（開くのは払えるときだけ）、ケチ進行は削り方だけ
      news: open.detail && open.detail.kind === 'scandal' ? ['proceed', 'searchSponsor'] : ['proceed'],
      guest: ['passGuest', 'inviteGuest'],
      // T-107：降板は詰める（先頭）と、代役の候補ごとの substitute（docs/api.md 4節）
      trouble: ['shrink', ...Array(open.key === 'trouble' ? U.view(step.after).trouble.candidates.length : 0).fill('substitute')],
      // T-108：曲順の発表は決めて先へと、a < b の位置の入れ替え（n(n−1)/2 通り）。本番は perform だけ（全員のあとに proceed）
      order: ['proceed', ...Array(open.key === 'order' ? (step.after.order.length * (step.after.order.length - 1)) / 2 : 0).fill('swap')],
      show: ['perform'],
    }[open.key];
    if (open.key === 'cut') {
      // T-619（11.3 (r4)）：削り方のあと、いちばん後ろに autoCut（前の期待：どれも cut）
      assert.ok(acts.length >= 2 && acts.slice(0, -1).every((t) => t === 'cut') && acts[acts.length - 1] === 'autoCut', acts.join(','));
    } else if (open.key === 'booking') {
      // T-716（企画書16.8。docs/api.md 12.9）：決めて先へ、札ごとに1つ（T-734：作戦でまとめて選ぶ3つをなくした）
      const cards = step.after.booking.rows.reduce((a, r) => a + r.cards.length, 0);
      assert.ok(cards <= step.after.booking.rows.length * 3);
      assert.deepEqual(acts, ['proceed', ...Array(cards).fill('toggleCandidate')]);
    } else if (open.key === 'stage') {
      assert.equal(acts[0], 'proceed');
      assert.ok(acts.slice(1).every((t) => t === 'toggleStage'));
    } else assert.deepEqual(acts, want || ['proceed'], open.key);
    const r = U.apply(step.after, { type: 'advance' });
    assert.equal(r.events[0].type, 'rejected');
    assert.equal(r.state, step.after);
  }
});

// T-602（15.1。予算会議の額を 2〜6億円に下げ、出場を8組にした）：先頭の操作の1年は、シードによってケチ進行に入る（proceed のあと
// eventOpened（cut）が続く）・勝手に起きるもので月ごとの歩みが止まる。素通りの決まりを見るテストは、その条件のない年のシードを
// 決まった順に探して使う（見ていること＝素通りの1年の決まり、は同じ。発表の前に降板のないシードを探す casting.test.mjs の NO_DROP_SEEDS と同じ形）
function firstSeed(from, ok) {
  for (let seed = from; seed < from + 100; seed += 1) if (ok(playYear(seed))) return seed;
  throw new Error(`シード ${from} から100個に条件に合う年がない`);
}
// ケチ進行に入らず、前借りのない年（T-701 で足した条件。T-707：翌年の予算が引かれるのは前借りの分だけになった。
// 前の書き方は「スポンサーの条件を全部満たした年」）
const NO_CUT_SEED = firstSeed(4, ({ all }) => !all.some((x) => x.after.phase === 'cut') && all.some((x) => x.after.phase === 'result' && x.after.judged.nextBudgetPenalty === 0));
// 発表の日までに勝手に起きるもの（eventOpened の random）とケチ進行が開かない年
// T-606（企画書15.3。docs/api.md 11.3 (r1')）：開いたときにおすすめのスポンサーが選ばれ、先頭の操作の年にもスポンサーのニュースが起きうる
// （週ごとの期間に開くと週ごとの歩みが1つ増える）。12月24日まで、勝手に起きるものとケチ進行が開かない年にした（見ていること＝歩みの区切りと数は同じ）
const QUIET_MONTHS_SEED = firstSeed(14, ({ all }) => !all.some((x) => x.events.some((e) => e.type === 'eventOpened' && (e.random || e.key === 'cut') && e.day <= DEC24)));

test('1年：仮の素通りは proceed で閉じ（eventClosed → fed）、year に戻る。show のあとは result、nextYear で2年目の4月1日', () => {
  const { all, end } = playYear(NO_CUT_SEED);
  for (const step of all) {
    if (step.action.type !== 'proceed') continue;
    const key = step.before.phase;
    // T-716（企画書16.8）：出演交渉の1回目は回すだけで、2回目で閉じる
    if (key === 'booking' && step.before.booking.stage === 'pick') {
      assert.deepEqual([plain(step.events.map((e) => e.type)), step.after.phase], [['bookingSpun'], 'booking']);
      continue;
    }
    let types = plain(step.events.map((e) => e.type));
    // T-703（docs/api.md 12.2）：声がけ会議は先頭に bookingClosed が出る。そのあとは同じ
    if (key === 'booking') assert.equal(types.shift(), 'bookingClosed');
    // T-109 から、show を閉じたときだけ最後に yearJudged が続く（docs/api.md 6節の並び）
    assert.deepEqual(types, key === 'show' ? ['eventClosed', 'fed', 'yearJudged'] : ['eventClosed', 'fed'], key);
    const closed = step.events.find((e) => e.type === 'eventClosed');
    assert.equal(closed.key, key);
    assert.equal(closed.next, key === 'show' ? 'result' : 'year');
    assert.equal(step.after.phase, closed.next);
    assert.ok(typeof closed.summary === 'string' && closed.summary.length > 0);
    const fed = step.events.find((e) => e.type === 'fed');
    // T-708：スポンサー営業は、契約した会社の指名の行が続く（T-707。おすすめの会社が指名を出すようになった）
    assert.equal(fed.items.length, 1 + (key === 'sponsor' ? step.after.binds.filter((b) => b.key === 'nominate').length : 0));
    assert.equal(fed.items[0].text, closed.summary, 'fed にも同じ行');
  }
  const resultStep = all.find((s) => s.before.phase === 'result');
  assert.deepEqual(plain(U.actions(resultStep.before)), [{ type: 'nextYear' }]);
  // T-110：新人がいれば yearStarted に続けて debuted（docs/api.md 6節の並び）
  const debut = resultStep.events.find((e) => e.type === 'debuted');
  assert.deepEqual(plain(resultStep.events.map((e) => e.type)), debut ? ['yearStarted', 'debuted'] : ['yearStarted']);
  const ys = resultStep.events[0];
  assert.equal(ys.year, 2);
  assert.equal(ys.target, end.target);
  assert.equal(ys.budgetPenalty, 0);
  assert.deepEqual(plain(ys.farewell), []);
  assert.equal(end.year, 2);
  assert.equal(end.phase, 'year');
  assert.equal(end.day, 0);
  const v = U.view(end);
  assert.deepEqual(plain(v.feed), [], '履歴は空');
  assert.equal(v.budget.decided, false, '予算は未定');
  assert.equal(v.budget.total, 0);
  assert.equal(v.next.key, 'budget');
  // 顔ぶれは年をまたいで残る（T-110 から、出場回数・数値は育ち、新人が加わる。2年目の始めは引退がない（1年目にほのめかしがない）ので、去年の全員がいる）
  const ids = end.singers.map((x) => x.id);
  for (const x of resultStep.before.singers) assert.ok(ids.includes(x.id), `${x.id} が残る`);
  assert.equal(end.singers.length, resultStep.before.singers.length + (debut ? debut.singerIds.length : 0));
});

// T-117（D-024）で視聴率に世代の取りこぼしの係数が掛かり、シード 21 は actions の先頭（おまかせの打診）で進めると2年目で更迭になる。
// 3年目まで続投するシード 24 に替えた（見ていること＝毎年同じ順で開くことは同じ）
// T-113（調整1。H-019 の (4)）で予算・目標・他局の値を動かし、シード 24 は2年目の終わりに更迭になる。3年目まで続投するシード 27 に替えた
// T-120（D-034）でおまかせ（actions の先頭）の選び方が変わり、シード 27 は3年目の前に更迭になる。値や選び方が変わるたびに替えなくて済むよう、
// 27 から順に、3年目の本番まで続投する最初のシードを使う（見ていること＝毎年同じ順で開くことは同じ。3年分そろわないシードは数えない）
// T-152（D-043）でギャラの相場の決め方が変わり（2年目の打診の額が変わる）、27〜79 に3年目まで続投するシードがなくなった
// （T-151 では 28・58。T-152 では最初が 100）。探す上限を 80 → 400 に広げた（足場だけ。見ていることは同じ）
// T-701（企画書16.1）：11 → 8つ
test('何年も：毎年、11の予定のイベントが同じ順で開く（3年）', () => {
  let perYear = null;
  for (let seed = 27; seed < 400 && !perYear; seed += 1) {
    const got = {};
    run(U.create({ seed }), {
      untilYear: 3,
      onStep: (before, a, r) => {
        for (const e of r.events) if (isScheduled(e)) (got[before.year] = got[before.year] || []).push(planned(e));
      },
    });
    if (got[3] && got[3].includes('show')) perYear = got;
  }
  assert.ok(perYear, '3年目の本番まで続投するシードがない');
  for (const y of [1, 2, 3]) assert.deepEqual(perYear[y], EVENT_ORDER, `${y}年目`);
});

// T-113（調整1。H-019 の (4)）で値を動かし（乱数の使われ方が変わり）、シード 13 は1年目の月ごとの期間に急な話が来て止まる
// （月ごとの歩みが1つ増える）。月ごとの期間に勝手に起きるもので止まらないシード 14 に替えた（見ていること＝歩みの区切りと数は同じ）
test('歩み：月ごとは4月〜出場歌手の発表の日、週ごとは発表の翌日〜12月24日、日ごとは12月25日〜31日。月ごとの1歩は月をまたがない', () => {
  const { all, end } = playYear(QUIET_MONTHS_SEED);
  const count = { month: 0, week: 0, day: 0 };
  for (const step of all) {
    const adv = step.events.find((e) => e.type === 'advanced');
    if (!adv) continue;
    assert.equal(step.events[0].type, 'advanced', 'advanced が最初');
    count[adv.period] += 1;
    assert.equal(adv.from, step.before.day);
    assert.equal(adv.to, step.after.day);
    assert.ok(adv.to > adv.from);
    assert.equal(adv.period, C.periodOf(adv.from + 1));
    if (adv.period === 'month') {
      assert.ok(adv.to <= ANNOUNCE, `月ごとの歩みが発表の日を越えた ${adv.from}→${adv.to}`);
      assert.equal(C.dateOf(adv.from + 1).monthIndex, C.dateOf(adv.to).monthIndex, '月をまたがない');
    } else if (adv.period === 'week') {
      assert.ok(adv.from >= ANNOUNCE && adv.to <= DEC24, `${adv.from}→${adv.to}`);
      assert.ok(adv.to - adv.from <= 7);
    } else {
      assert.ok(adv.from >= DEC24 && adv.to >= DEC25 && adv.to <= LAST);
      assert.equal(adv.to - adv.from, 1);
    }
  }
  // 素通りの1年：月ごとは月ごとに1歩、予定のイベントで止まった分だけ増える。週ごとと日ごとは日数から決まる
  const monthEvents = EVENT_ORDER.filter((k) => dateOfKey(k) <= ANNOUNCE);
  const monthsTouched = C.dateOf(ANNOUNCE).monthIndex + 1;
  const eventsMidMonth = monthEvents.filter((k) => {
    const day = dateOfKey(k);
    const t = C.dateOf(day);
    return day !== ANNOUNCE && day !== C.monthStarts()[t.monthIndex] + config.calendar.months[t.monthIndex].days - 1;
  }).length;
  assert.equal(count.month, monthsTouched + eventsMidMonth, '月ごとの歩みの数');
  assert.equal(count.day, LAST - DEC24, '日ごとの歩みの数（12月25日〜31日）');
  assert.equal(count.week, Math.ceil((DEC24 - ANNOUNCE) / 7), '週ごとの歩みの数');
  assert.deepEqual(plain(end.counts), plain(U.create({ seed: QUIET_MONTHS_SEED }).counts), '次の年で数は0に戻る');
});

// ---------------------------------------------------------------------------
// 完了条件5：予算会議
// ---------------------------------------------------------------------------

// 予算会議が開くまで進める
function toBudget(seed, patch) {
  let s = Object.assign(U.create({ seed }), patch || {});
  s = run(s, { pickAction: (acts) => acts[0], steps: 1 });
  assert.equal(s.phase, 'budget');
  return s;
}

test('予算会議：spinBudget は1回だけ → proceed。回す前の proceed、2回目の spinBudget は断られる', () => {
  const s0 = toBudget(3);
  assert.deepEqual(plain(U.actions(s0)), [{ type: 'spinBudget' }]);
  assert.equal(U.apply(s0, { type: 'proceed' }).events[0].type, 'rejected');
  const v0 = U.view(s0);
  assert.equal(v0.budgetMeeting.spun, false);
  assert.equal(v0.budgetMeeting.amount, null);
  assert.equal(v0.budgetMeeting.lastYear, null, '1年目は去年なし');
  assert.deepEqual(plain(v0.budgetMeeting.odds), { key: config.budgetMeeting.firstYear, label: config.budgetMeeting.odds.find((o) => o.key === config.budgetMeeting.firstYear).label });
  const r1 = U.apply(s0, { type: 'spinBudget' });
  assert.deepEqual(plain(r1.events.map((e) => e.type)), ['budgetSpun']);
  const { amount, jackpot } = r1.events[0];
  assert.ok(config.budgetMeeting.amounts.includes(amount));
  assert.equal(jackpot, amount >= config.budgetMeeting.jackpotFrom);
  const s1 = r1.state;
  assert.equal(s1.phase, 'budget');
  assert.deepEqual(plain(U.actions(s1)), [{ type: 'proceed' }]);
  assert.equal(U.apply(s1, { type: 'spinBudget' }).events[0].type, 'rejected');
  const v1 = U.view(s1);
  assert.equal(v1.budgetMeeting.spun, true);
  assert.equal(v1.budgetMeeting.amount, amount);
  assert.equal(v1.budgetMeeting.jackpot, jackpot);
  assert.equal(v1.budget.decided, false, '閉じるまで予算は決まらない');
  const r2 = U.apply(s1, { type: 'proceed' });
  assert.deepEqual(plain(r2.events.map((e) => e.type)), ['eventClosed', 'fed']);
  assert.equal(r2.events[0].delta, amount);
  const s2 = r2.state;
  assert.equal(s2.phase, 'year');
  const v2 = U.view(s2);
  assert.equal(v2.budgetMeeting, null);
  assert.equal(v2.budget.decided, true);
  assert.equal(v2.budget.total, amount);
  assert.equal(v2.budget.spent, 0);
  assert.equal(v2.budget.left, amount);
  assert.equal(v2.budget.lastDelta, amount);
  assert.deepEqual(plain(v2.budget.lines), [{ key: 'meeting', label: config.money.lineLabels.meeting, value: amount }]);
  // 予算会議の行に delta（docs/api.md 4.2節・6節）
  const line = v2.feed.find((x) => x.kind === 'money');
  assert.equal(line.delta, amount);
  assert.equal(line.day, dateOfKey('budget'));
  assert.ok(line.text.includes(String(amount)));
  assert.equal(s2.counts.spins.budget, 1);
});

test('予算会議：前の年の差し引き（budgetPenalty。D-019）は予算会議の額から引き、内訳に出す', () => {
  let s = toBudget(3, { budgetPenalty: 1.5 });
  s = U.apply(s, { type: 'spinBudget' }).state;
  const amount = s.meeting.amount;
  const r = U.apply(s, { type: 'proceed' });
  const v = U.view(r.state);
  assert.equal(v.budget.total, Dopa.util.round(amount - 1.5, 1));
  assert.deepEqual(plain(v.budget.lines.map((x) => [x.key, x.value])), [['meeting', amount], ['penalty', -1.5]]);
  assert.equal(r.events[0].delta, Dopa.util.round(amount - 1.5, 1));
  assert.equal(r.state.budgetPenalty, 0, '引いたら0に戻る');
});

test('予算会議：去年の結果がよいほど当たりやすい（去年の最終評価 S の年は D の年より平均の額が高い）。view の odds と lastYear', () => {
  const amounts = { S: [], D: [] };
  for (let seed = 1; seed <= 600; seed += 1) {
    for (const rank of ['S', 'D']) {
      const lastYear = { avgRating: 31.4, rivalDiff: 3.2, rank };
      const s = toBudget(seed, { lastYear });
      if (seed === 1) {
        const v = U.view(s);
        assert.deepEqual(plain(v.budgetMeeting.lastYear), lastYear);
        assert.equal(v.budgetMeeting.odds.key, config.budgetMeeting.byRank[rank]);
      }
      amounts[rank].push(U.apply(s, { type: 'spinBudget' }).events[0].amount);
    }
  }
  const mean = (xs) => xs.reduce((a, x) => a + x, 0) / xs.length;
  assert.ok(mean(amounts.S) > mean(amounts.D), `S ${mean(amounts.S)} / D ${mean(amounts.D)}`);
});

// ---------------------------------------------------------------------------
// 完了条件6：履歴（月の見出し、日ごとの文、勢い・人気の上下、世の中の動き）
// ---------------------------------------------------------------------------

test('履歴：view の feed は新しい順、月の見出しはそのかたまりの上、種類は docs/api.md 3節のどれか。delta は予算の行だけ', () => {
  // T-708：トラブルの行にお金の動きのない（降板・活動自粛のない）年を探して使う（前：シード 8。契約する会社が変わり、声がけした歌手が活動自粛になる年になった）
  const { all } = playYear(firstSeed(8, (y) => !y.all.some((x) => x.events.some((e) => e.type === 'suspended' || (e.type === 'eventOpened' && e.key === 'trouble')))));
  const beforeShow = all.find((s) => s.after.phase === 'show').after;
  const feed = U.view(beforeShow).feed;
  assert.ok(feed.length > 10);
  let lastDay = Infinity;
  let currentMonth = null;
  for (const item of feed) {
    assert.ok(FEED_KINDS.includes(item.kind), item.kind);
    for (const k of ['day', 'dateLabel', 'kind', 'text', 'delta']) assert.ok(k in item, k);
    const m = C.dateOf(item.day).month;
    if (item.kind === 'month') {
      currentMonth = m;
      assert.equal(item.text, `${m}月`);
      continue;
    }
    assert.ok(item.day <= lastDay, '新しい順');
    lastDay = item.day;
    assert.equal(m, currentMonth, '見出しの月の行');
    assert.equal(item.dateLabel, C.dateLabel(item.day));
    if (item.kind === 'money') assert.ok(typeof item.delta === 'number');
    else assert.equal(item.delta, null);
  }
  assert.equal(feed[0].kind, 'month');
  // 12月25日〜31日の日ごとの文は、その日の行として入る
  for (const n of config.calendar.dailyNotes) {
    const day = C.dayIndex(n);
    assert.ok(feed.some((x) => x.day === day && x.kind === 'event' && x.text === n.text), `${n.month}/${n.day}`);
  }
});

// T-701（企画書16.1「できごとと毎年の伸び・衰えだけで動く」）：歌手の数値を動かす育成スピン（trainSpun）と、それを閉じた行（種類 singer）がなくなった
// T-153 で1年目の乱数の順が変わり、シード 2・6・10 は出場歌手の発表のあとに週刊誌の報道（軽いトラブル。話題性が動くが momentum を出さない
// ＝docs/api.md 4.3節。このテストは発表のときに出場者の話題性を写し直すので、発表より前の報道は見ない）が起きる年になった。
// 発表のあとに報道で話題性が動かないシード 1・3・5 に替えた（足場だけ。見ていることは同じ）
// T-617（企画書15.2a）：最初の顔ぶれが名物歌手になり乱数の順が変わって、シード 5 が発表のあとに報道の起きる年になったので、シード 6 にした（足場）
// T-703（企画書16.2）：暦が変わって乱数の順が変わり、シード 6 が発表のあとに報道の起きる年になったので、シード 5 にした（足場）
test('履歴：勢い・人気の上下は momentum のイベントで歌手の数値を動かし、範囲を守る。それ以外では歌手の数値は動かない', () => {
  for (const seed of [1, 3, 5]) {
    const start = U.create({ seed });
    const values = Object.fromEntries(start.singers.map((s) => [s.id, plain(s)]));
    let momentumCount = 0;
    let worldCount = 0;
    let atResult = null;
    run(start, {
      untilYear: 1,
      onStep: (before, a, r) => {
        if (r.state.phase === 'result' && !atResult) atResult = r.state;
        const types = r.events.map((e) => e.type);
        // 並び：advanced → momentum（あれば）→ fed（あれば）→ eventOpened
        const order = ['advanced', 'momentum', 'surged', 'retireAnnounced', 'suspended', 'fed', // surged は T-704、retireAnnounced は T-705、suspended は T-706
          'eventOpened', 'slotsOpened', 'showStarted'];
        if (a.type === 'advance') {
          const idx = types.map((t) => order.indexOf(t));
          for (let i = 1; i < idx.length; i += 1) assert.ok(idx[i] >= idx[i - 1], types.join(','));
        }
        const singerLines = [];
        const moves = []; // この歩みで動いた数値（{ id, field, before, after }）
        for (const e of r.events) {
          if (e.type === 'fed') for (const it of e.items) {
            if (it.kind === 'singer') singerLines.push(it);
            if (it.kind === 'world') worldCount += 1;
          }
          if (e.type !== 'momentum') continue;
          momentumCount += 1;
          assert.ok(config.momentumKinds.some((k) => k.key === e.kind && (k.deltas ? e.field in k.deltas : k.field === e.field))); // T-704：急上昇は数値ごとに1つ
          moves.push({ id: e.singerId, field: e.field, before: e.before, after: e.after });
          const range = config.singer.statRange[e.field];
          assert.ok(e.after >= range[0] && e.after <= range[1]);
        }
        // 週刊誌の報道で動く話題性は、momentum を出さない（履歴の行だけ。docs/api.md 4.3節）。行の「勢い 前→後」を写す
        // （T-706 で暦の乱数がずれて、報道のあとに勢いが動く歌手がこのシードに出た）
        for (const e of r.events) if (e.type === 'fed') for (const it of e.items) {
          const m = it.kind === 'trouble' && /勢い (\d+)→(\d+)/.exec(it.text);
          if (!m) continue;
          const who = r.state.singers.find((x) => it.text.startsWith(x.name + 'に'));
          moves.push({ id: who.id, field: 'buzz', before: Number(m[1]), after: Number(m[2]) });
        }
        // 1つの歩みの中では報道と上下のどちらが先の日か分からないので、いまの値から続くものを順にたどる（T-716 で暦の乱数がずれて、同じ歩みで
        // 報道のあとに勢いが動く歌手がこのシードに出た。前は momentum を先に写していた）
        while (moves.length) {
          const k = moves.findIndex((m) => values[m.id][m.field] === m.before);
          assert.ok(k >= 0, `前の値から続かない：${JSON.stringify(moves)}`);
          const [m] = moves.splice(k, 1);
          values[m.id][m.field] = m.after;
        }
        // 出場歌手の発表に入るとき、出場者の話題性が動く（T-105。中身は casting.test.mjs で確かめる）。ここでは写すだけ
        if (r.events.some((e) => e.type === 'slotsOpened')) {
          for (const c of r.state.cast) values[c.id].buzz = r.state.singers.find((x) => x.id === c.id).buzz;
        }
        // T-704（企画書16.4・16.7）：急上昇は行1つに surged 1つ（momentum は動いた数値ごと）。その歌手の相場も上がる
        const surges = r.events.filter((e) => e.type === 'surged');
        for (const e of surges) values[e.singerId].fee = e.fee.after;
        const plainMoves = r.events.filter((e) => e.type === 'momentum' && e.kind !== 'surge');
        assert.equal(singerLines.length, plainMoves.length + surges.length, '歌手の行1つに momentum 1つ（急上昇は surged 1つ）');
      },
    });
    // 1年のうち（結果まで）を見る。nextYear の年をまたぐ育ち（T-110）は result.test・growth.test で見る
    for (const s of atResult.singers) assert.deepEqual(plain(s), values[s.id], `${s.id} は momentum のとおりにだけ動く`);
    assert.ok(momentumCount > 0 && worldCount > 0, `seed ${seed}: ${momentumCount} ${worldCount}`);
  }
});

// T-701（企画書16.1）：育成スピンを閉じた行（種類 singer）がなくなったので、除かずに全部の操作の fed を見る
test('履歴：予定のイベントの日には、勢い・人気の上下と世の中の動きは流れない', () => {
  let lines = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    const { all } = playYear(seed);
    const eventDays = new Set(EVENT_ORDER.map(dateOfKey));
    for (const step of all) {
      for (const e of step.events) {
        if (e.type !== 'fed') continue;
        for (const it of e.items) {
          if ((it.kind !== 'singer' && it.kind !== 'world') || it.kind === 'world' && it.major) continue; // 主な話の世の中の行は、夏フェスの結果と今年の流行り（T-734。その日に決まる）
          lines += 1;
          assert.ok(!eventDays.has(it.day), `${step.action.type} ${it.day} ${it.text}`);
        }
      }
    }
  }
  assert.ok(lines > 0, '見た行がある');
});

// ---------------------------------------------------------------------------
// 完了条件7：view の共通の項目（docs/api.md 7節）
// ---------------------------------------------------------------------------

test('view：共通の項目（date・period・daysLeft・months・next・hot・feed・budget）と、その phase でない項目は null', () => {
  const { all } = playYear(17);
  const nulls = ['ending']; // 1年目は終わりにならない（T-109）
  const own = ['plan', 'sponsor', 'stage', 'offer', 'announce', 'news', 'guest', 'cut', 'trouble', 'order', 'show', 'result']; // T-104〜T-109：その phase のときだけ入る
  for (const step of all) {
    const s = step.after;
    const v = U.view(s);
    for (const k of ['phase', 'version', 'mode', 'modeLabel', 'year', 'target', 'missStreak', 'teams', 'generations', 'singers',
      'date', 'period', 'daysLeft', 'months', 'next', 'hot', 'feed', 'budget', 'budgetMeeting']) assert.ok(k in v, k);
    for (const k of nulls) assert.equal(v[k], null, k);
    for (const k of own) assert.equal(v[k] === null, s.phase !== k, k);
    if (s.phase !== 'budget') assert.equal(v.budgetMeeting, null);
    const t = C.dateOf(s.day);
    assert.deepEqual(plain(v.date), { day: s.day, month: t.month, dayOfMonth: t.dayOfMonth, label: C.dateLabel(s.day), weekLabel: C.weekLabel(s.day) });
    const pk = C.periodOf(Math.min(s.day + 1, LAST));
    assert.deepEqual(plain(v.period), { key: pk, label: config.periods.find((p) => p.key === pk).label });
    assert.equal(v.daysLeft, LAST - s.day);
    assert.deepEqual(plain(v.months), plain(C.monthsStrip(s.day)));
    // next：次の予定のイベント（開いているもの・閉じたものは入れない）
    if (s.phase === 'result') assert.equal(v.next, null);
    else {
      // 開いているものは除く（T-734：出演交渉の3回は、予定のイベントのキーが phase の名前と違う）
      const openKey = s.event ? planned(s.event) : null;
      const want = C.eventDays().find((e) => !s.done.includes(e.key) && e.key !== openKey && e.day >= s.day);
      if (want) assert.deepEqual(plain(v.next), { key: want.key, label: want.label, day: want.day, dateLabel: C.dateLabel(want.day), daysUntil: want.day - s.day });
      else assert.equal(v.next, null);
    }
    // hot：勢いのある順に config の人数
    assert.equal(v.hot.length, config.yearView.hotCount);
    const buzz = Object.fromEntries(s.singers.map((x) => [x.id, x.buzz]));
    const top = Math.min(...v.hot.map((id) => buzz[id]));
    assert.ok(s.singers.filter((x) => !v.hot.includes(x.id)).every((x) => x.buzz <= top));
    for (let i = 1; i < v.hot.length; i += 1) assert.ok(buzz[v.hot[i - 1]] >= buzz[v.hot[i]]);
    // 顔ぶれは人気の高い順（暫定）。T-102 の singer の形
    assert.equal(v.singers.length, s.singers.length);
    for (let i = 1; i < v.singers.length; i += 1) assert.ok(v.singers[i - 1].popularity >= v.singers[i].popularity);
    // cast・team は今年の出場者（state.cast。T-105）。組は発表の前は null（D-020）
    for (const x of v.singers) {
      const c = s.cast.find((y) => y.id === x.id);
      assert.equal(x.cast, !!c, x.id);
      assert.equal(x.team, c ? c.team : null, x.id);
    }
    for (const k of ['decided', 'total', 'spent', 'left', 'lastDelta', 'lines']) assert.ok(k in v.budget, k);
  }
  const v0 = U.view(U.create({ seed: 17 }));
  assert.equal(v0.year, 1);
  assert.equal(v0.target, config.producer.targetStart);
  assert.equal(v0.missStreak, 0);
  assert.equal(v0.version, config.version);
  assert.deepEqual(plain(v0.teams), plain(config.teams));
  assert.deepEqual(plain(v0.generations), plain(config.generations));
  assert.equal(v0.daysLeft, LAST);
  assert.deepEqual(plain(v0.period), { key: 'month', label: '月ごとに進む' });
  assert.equal(v0.next.key, 'budget');
  assert.equal(v0.next.dateLabel, C.dateLabel(dateOfKey('budget')));
});

test('view：週ごと・日ごとの時期の date と period', () => {
  const { all } = playYear(1);
  const wk = all.find((s) => s.after.phase === 'year' && s.after.day > ANNOUNCE && s.after.day < DEC24).after;
  const v = U.view(wk);
  assert.equal(v.period.key, 'week');
  assert.match(v.date.weekLabel, /^\d+月 第\d週$/);
  const dy = all.find((s) => s.after.phase === 'year' && s.after.day >= DEC24).after;
  assert.equal(U.view(dy).period.key, 'day');
});

// ---------------------------------------------------------------------------
// 完了条件8：I5 のための数（docs/api.md 9.5節「秒数の数え方」）
// ---------------------------------------------------------------------------

test('I5 の数：歩みの回数（進み方ごと）・開いたイベントの数・スロットの回数を state.counts に残し、yearSeconds が 9.5節の式で数える', () => {
  for (const seed of [1, 2, 3]) {
    const { all } = playYear(seed);
    const atResult = all.find((s) => s.after.phase === 'result').after;
    const want = { month: 0, week: 0, day: 0 };
    let opened = 0;
    let scheduled = 0;
    let spins = 0;
    let offerSpins = 0; // 打診の返事のスロット（T-105 から数える。docs/api.md 9.5節）
    let searchSpins = 0; // 代わりのスポンサー探しのスロット（T-106 から数える）
    let bookingSpins = []; // 出演交渉のスロット（T-716 から数える。企画書16.8）
    let rounds = 0; // 出演交渉で回した回数（T-734。1年に最大3）
    let performs = 0; // 本番の1組（T-108 から数える）
    let booms = 0; // スポンサーの好調（T-606 から、知らせだけの画面の待ち noticeHold に数える。docs/api.md 11.3 (r2)）
    let cuts = 0; // ケチ進行に入った回数（T-619 から、0以上に戻ったあとの知らせだけの画面の待ちに数える。11.3 (r3) (c)）
    for (const step of all) {
      if (step.before.year !== 1) continue;
      for (const e of step.events) {
        if (e.type === 'eventOpened' && e.key === 'news' && e.detail && e.detail.kind === 'boom') booms += 1;
        if (e.type === 'eventOpened' && e.key === 'cut') cuts += 1;
        if (e.type === 'advanced') want[e.period] += 1;
        if (e.type === 'eventOpened') opened += 1;
        if (isScheduled(e)) scheduled += 1;
        if (e.type === 'budgetSpun') spins += 1;
        if (e.type === 'offered') offerSpins += 1;
        if (e.type === 'bookingSpun') {
          bookingSpins = bookingSpins.concat(e.spins);
          rounds += 1;
        }
        if (e.type === 'sponsorSearched') searchSpins += 1;
        if (e.type === 'performed') performs += 1;
      }
    }
    const c = atResult.counts;
    assert.deepEqual(plain(c.steps), want);
    assert.equal(c.opened, opened, '開いた数は、勝手に起きたものとケチ進行も入れる（T-106）');
    assert.equal(scheduled, EVENT_ORDER.length, '予定のイベントは11（T-701 で8つ、T-703 で声がけ会議が増え、T-734 で出演交渉が3回に。企画書16.1・16.2・16.12）');
    assert.deepEqual(Object.keys(c.spins), ['budget', 'booking', 'bookingRounds', 'bookingReach', 'offer', 'search'], 'スロットは4種類と、出演交渉の回した回数・リーチの数（T-734。T-701：train をなくした。T-716：出演交渉を足した）');
    const reach = bookingSpins.filter((x) => x.reels[0] === x.reels[1]).length; // 当たりの組も、最後のリールがおそく止まる（回504-1。前の期待：リーチの組だけ）
    assert.ok(bookingSpins.length > 0);
    assert.deepEqual([c.spins.booking, c.spins.bookingRounds, c.spins.bookingReach], [bookingSpins.length, rounds, reach]);
    assert.equal(c.spins.search, searchSpins);
    assert.equal(c.spins.budget, spins);
    assert.equal(c.spins.budget, 1);
    assert.equal(c.show, 1);
    assert.equal(c.spins.offer, offerSpins);
    // T-703（企画書16.2「打診のスロットは回さない」）：声がけした歌手の分は回さない（前の期待：出場者の数以上）
    const booked = all.flatMap((x) => (x.before.year === 1 ? x.events : [])).filter((e) => e.type === 'bookingClosed').reduce((a, e) => a + e.picks.length, 0);
    assert.ok(booked > 0 && offerSpins >= config.cast.perTeam * 2 - booked, '声がけで埋めなかった出場の数だけは打診した');
    assert.equal(c.performs, performs);
    assert.equal(performs, atResult.order.length, '本番の perform は出場者の数だけ');
    const t = config.timing;
    // T-606（docs/api.md 11.3 (r2)・9.5節）：知らせだけの画面（予算会議の回したあと、好調）で自分で戻る待ち noticeHold × 回数を足した
    // （前の期待：noticeHold の項なし）
    // T-619（11.3 (r3)）：打診のそろったあと（1回）・本番の全員のあと（1回）・ケチ進行で0以上に戻ったあと（入った回数）も足した
    // （前の期待：spins + trainSpins + booms。T-701 で trainSpins をなくした）
    // T-716（企画書16.8。docs/api.md 12.9）：出演交渉の結果も足した（T-734：回した回数だけ）
    const notices = spins + rounds + booms + 1 + 1 + cuts;
    const sec = want.month * t.month + want.week * t.week + want.day * t.day + opened * t.eventFlash + spins * t.budgetSpin + offerSpins * t.offerSpin + searchSpins * t.searchSpin + bookingSpins.length * t.bookingSpin + reach * t.bookingReach + (bookingSpins.length - 1) * t.bookingGap + t.showOpen + performs * t.perform + t.result + notices * t.noticeHold;
    assert.ok(Math.abs(U.yearSeconds(atResult) - sec) < 1e-9, `${U.yearSeconds(atResult)} ${sec}`);
    assert.ok(U.yearSeconds(atResult) < 300, '素通りの年は5分より短い');
  }
});

// ---------------------------------------------------------------------------
// C6：純粋・同じシードで同じ・view と actions は乱数を引かない・JSON で往復できる
// ---------------------------------------------------------------------------

test('C6：apply は渡した state を書き換えない（2年ぶんの全部の操作で、前後の JSON が同じ）', () => {
  run(U.create({ seed: 31 }), {
    untilYear: 2,
    onStep: (before, a, r) => {
      const json = JSON.stringify(before);
      U.apply(before, a);
      assert.equal(JSON.stringify(before), json);
      assert.notEqual(r.state, before);
    },
  });
});

test('C6：同じシードと同じ操作の並びなら、同じ state と同じイベント', () => {
  const trace = (seed) => {
    const out = [];
    const end = run(U.create({ seed }), { untilYear: 2, onStep: (b, a, r) => out.push(r.events) });
    return { end: plain(end), events: plain(out) };
  };
  assert.deepEqual(trace(44), trace(44));
  assert.deepEqual(trace('seed'), trace('seed'));
  assert.notDeepEqual(trace(44).events, trace(45).events);
});

test('C6：view と actions を何度呼んでも、そのあとの結果は変わらない（乱数を引かない）', () => {
  const plainRun = (withViews) => {
    const out = [];
    run(U.create({ seed: 52 }), {
      untilYear: 1,
      pickAction: (acts) => acts[0],
      onStep: (b, a, r) => {
        if (withViews) {
          for (let i = 0; i < 3; i += 1) {
            U.view(r.state);
            U.actions(r.state);
          }
        }
        out.push(r.events);
      },
    });
    return plain(out);
  };
  assert.deepEqual(plainRun(true), plainRun(false));
  const s = U.create({ seed: 52 });
  const json = JSON.stringify(s);
  U.view(s);
  U.actions(s);
  assert.equal(JSON.stringify(s), json, 'view・actions は state を変えない');
});

test('C6：state は JSON で往復でき、往復した state から続けても同じ結果（undefined・関数を入れない）', () => {
  run(U.create({ seed: 63 }), {
    untilYear: 2,
    onStep: (before, a, r) => {
      const back = JSON.parse(JSON.stringify(r.state));
      assert.deepEqual(back, plain(r.state));
      const again = U.apply(JSON.parse(JSON.stringify(before)), a);
      assert.deepEqual(plain(again), plain(r));
    },
  });
});

// ---------------------------------------------------------------------------
// C7：actions が出す操作は断られない。出せない操作は rejected（例外を投げない）
// ---------------------------------------------------------------------------

test('C7：actions(state) が出す操作は、どれも断られない（多数のシードで2年ずつ）', () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    run(U.create({ seed }), {
      untilYear: 2,
      onStep: (before, a, r) => {
        assert.ok(!r.events.some((e) => e.type === 'rejected'), `seed ${seed} ${before.phase} ${a.type}`);
        for (const x of U.actions(before)) assert.ok(!U.apply(before, x).events.some((e) => e.type === 'rejected'));
      },
    });
  }
});

test('C7：出せない操作は rejected を返し、state はそのまま（例外を投げない）', () => {
  const year = U.create({ seed: 3 });
  const budget = toBudget(3);
  const bad = [
    [year, { type: 'proceed' }],
    [year, { type: 'spinBudget' }],
    [year, { type: 'nextYear' }],
    [year, { type: 'perform' }],
    [year, { type: 'nope' }],
    [year, null],
    [year, {}],
    [budget, { type: 'advance' }],
    [budget, { type: 'nextYear' }],
    [budget, { type: 'proceed' }],
  ];
  for (const [s, a] of bad) {
    let r;
    assert.doesNotThrow(() => {
      r = U.apply(s, a);
    });
    assert.equal(r.events.length, 1);
    assert.equal(r.events[0].type, 'rejected');
    assert.ok(typeof r.events[0].reason === 'string' && r.events[0].reason.length > 0);
    assert.equal(r.state, s);
  }
});
