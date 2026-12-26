// 暦（Dopa.calendar）と予算（Dopa.money）のテスト（T-103。企画書2節、docs/api.md 3節「暦」・4.2節・4.4節・7節、D-014・D-017）。
// 期待する決まり（12月31日が 274、進み方の切りかわり、1歩の大きさ、履歴の並び）は docs/api.md から写す。
// 日付と確率は config の仮の値なので、値そのものではなく決まりを見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const C = Dopa.calendar;
const M = Dopa.money;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));

const LAST = 274; // docs/api.md 3節「暦」：12月31日は 274
const d = (month, day) => C.dayIndex({ month, day });
const ANNOUNCE = d(config.calendar.eventDates.announce.month, config.calendar.eventDates.announce.day);
const DEC24 = d(12, 24);
const DEC25 = d(12, 25);

// ---------------------------------------------------------------------------
// 暦の数え方
// ---------------------------------------------------------------------------

test('暦：4月1日が 0、12月31日が 274（docs/api.md 3節）', () => {
  assert.equal(d(4, 1), 0);
  assert.equal(d(12, 31), LAST);
  assert.equal(C.lastDay(), LAST);
  assert.equal(d(5, 1), 30);
  assert.equal(d(1, 1), -1, '4月〜12月にない月は -1');
});

test('暦：通し番号 → 月日 → 通し番号 で戻る（全部の日）', () => {
  for (let day = 0; day <= LAST; day += 1) {
    const t = C.dateOf(day);
    assert.equal(d(t.month, t.dayOfMonth), day, `day ${day}`);
    assert.ok(t.dayOfMonth >= 1 && t.dayOfMonth <= 31);
  }
});

test('暦：日付の見せ方は「7月20日」、週は「11月 第4週」の形（docs/api.md 7節）', () => {
  assert.equal(C.dateLabel(d(7, 20)), '7月20日');
  assert.equal(C.dateLabel(0), '4月1日');
  assert.equal(C.dateLabel(LAST), '12月31日');
  assert.equal(C.weekLabel(d(11, 22)), '11月 第4週');
  assert.equal(C.weekLabel(d(12, 1)), '12月 第1週');
  assert.equal(C.weekLabel(d(12, 8)), '12月 第2週');
});

test('暦：予定のイベントの日は config の並び（日付の順）で、どれも 4月1日〜12月31日の中', () => {
  const days = C.eventDays();
  // T-701（企画書16.1。D-073）から8個（前の期待：11個。育成スピンの trainSpring・trainSummer・trainAutumn があった）
  // T-734（企画書16.12）から11個（出演交渉が1年に3回）。T-703（企画書16.2）から9個（前の期待：8個。声がけ会議 booking がスポンサー営業のあとに増えた）
  assert.deepEqual(plain(days.map((e) => e.key)), ['budget', 'plan', 'sponsor', 'booking', 'summer', 'trend', 'offer', 'stage', 'announce', 'order', 'show']);
  for (let i = 0; i < days.length; i += 1) {
    assert.ok(days[i].day >= 0 && days[i].day <= LAST, days[i].key);
    if (i) assert.ok(days[i].day > days[i - 1].day, `${days[i].key} が前より後`);
    assert.equal(C.eventOn(days[i].day), days[i].key);
  }
  assert.equal(days[days.length - 1].day, LAST, '本番は12月31日');
});

test('暦：日ごとの予定の履歴は12月25日〜31日の7つ', () => {
  const found = [];
  for (let day = 0; day <= LAST; day += 1) if (C.dailyNoteOn(day)) found.push(day);
  assert.deepEqual(found, [DEC25, DEC25 + 1, DEC25 + 2, DEC25 + 3, DEC25 + 4, DEC25 + 5, LAST]);
});

// ---------------------------------------------------------------------------
// 進み方（D-014）と1歩の大きさ（docs/api.md 4.2節）
// ---------------------------------------------------------------------------

test('進み方：出場歌手の発表の日まで month、翌日から12月24日まで week、12月25日から day', () => {
  for (let day = 0; day <= LAST; day += 1) {
    const want = day <= ANNOUNCE ? 'month' : day <= DEC24 ? 'week' : 'day';
    assert.equal(C.periodOf(day), want, `day ${day}（${C.dateLabel(day)}）`);
  }
});

test('1歩：month はその月の終わりまで（発表の日を越えない）、week は7日（12月24日を越えない）、day は1日', () => {
  const starts = C.monthStarts();
  for (let day = 0; day < LAST; day += 1) {
    const { period, target } = C.stepTarget(day);
    assert.equal(period, C.periodOf(day + 1), `day ${day} の進み方`);
    assert.ok(target > day && target <= LAST, `day ${day} → ${target}`);
    if (period === 'month') {
      const mi = C.dateOf(day + 1).monthIndex;
      const end = starts[mi] + config.calendar.months[mi].days - 1;
      assert.equal(C.dateOf(target).monthIndex, mi, `day ${day}：月をまたがない`);
      assert.equal(target, Math.min(end, ANNOUNCE), `day ${day}：月の終わりか発表の日`);
    } else if (period === 'week') {
      assert.equal(target, Math.min(day + 7, DEC24), `day ${day}`);
    } else {
      assert.equal(target, day + 1, `day ${day}`);
    }
  }
});

test('月の帯：いまの月が now、前が done、後が later', () => {
  const strip = C.monthsStrip(d(7, 20));
  assert.deepEqual(plain(strip.map((m) => m.month)), [4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.deepEqual(plain(strip.map((m) => m.state)), ['done', 'done', 'done', 'now', 'later', 'later', 'later', 'later', 'later']);
  assert.equal(strip[0].label, '4月');
});

// ---------------------------------------------------------------------------
// 履歴の並び（docs/api.md 4.2節：新しい順、月の見出し）
// ---------------------------------------------------------------------------

test('履歴：view の形は新しい順で、各月のかたまりの上に月の見出し（kind month）が入る。もとの配列は変えない', () => {
  const feed = [
    C.feedItem(d(4, 3), 'money', 'a', 8),
    C.feedItem(d(4, 20), 'world', 'b'),
    C.feedItem(d(6, 2), 'event', 'c'),
  ];
  const before = JSON.stringify(feed);
  const v = C.feedView(feed);
  assert.equal(JSON.stringify(feed), before);
  assert.deepEqual(plain(v.map((x) => [x.kind, x.text])), [['month', '6月'], ['event', 'c'], ['month', '4月'], ['world', 'b'], ['money', 'a']]);
  assert.equal(v[0].day, d(6, 1));
  assert.equal(v[0].delta, null);
  assert.equal(v[4].delta, 8);
  assert.equal(v[4].dateLabel, '4月3日');
  assert.deepEqual(plain(C.feedView([])), []);
});

// ---------------------------------------------------------------------------
// 勢い・人気の上下と世の中の動き（D-017。docs/api.md 4.3節）
// ---------------------------------------------------------------------------

test('勢い・人気の上下：動くのは config の field だけで、幅の中、範囲を守る。世の中の動きは数値を動かさない', () => {
  const roster = Dopa.singers.fromSeed(5);
  const rng = Dopa.rng.create(99);
  const kinds = Object.fromEntries(config.momentumKinds.map((k) => [k.key, k]));
  const seen = { world: 0 };
  let singers = structuredClone(roster.singers);
  // 端に寄せた歌手も混ぜて、範囲の外に出ないことを見る
  singers[0].buzz = config.singer.statRange.buzz[1];
  singers[1].buzz = config.singer.statRange.buzz[0];
  singers[2].popularity = config.singer.statRange.popularity[1];
  for (let i = 0; i < 6000; i += 1) {
    const before = structuredClone(singers);
    const r = C.rollAmbient(rng, singers, 100);
    if (!r.item) {
      assert.deepEqual(singers, before);
      continue;
    }
    if (!r.momentum) {
      seen.world += 1;
      assert.equal(r.item.kind, 'world');
      assert.ok(config.ambient.world.includes(r.item.text));
      assert.deepEqual(singers, before, '世の中の動きは数値を動かさない');
      continue;
    }
    const m = r.momentum;
    const k = kinds[m.kind];
    seen[m.kind] = (seen[m.kind] || 0) + 1;
    assert.equal(r.item.kind, 'singer');
    assert.equal(m.field, k.field);
    const idx = before.findIndex((s) => s.id === m.singerId);
    assert.equal(m.before, before[idx][m.field]);
    assert.equal(singers[idx][m.field], m.after);
    const range = config.singer.statRange[m.field];
    assert.ok(m.after >= range[0] && m.after <= range[1], `${m.after}`);
    const step = m.after - m.before;
    if (m.after !== range[0] && m.after !== range[1]) assert.ok(step >= k.delta[0] && step <= k.delta[1], `${m.kind} ${step}`);
    else assert.ok(step * Math.sign(k.delta[0]) >= 0, `${m.kind}：端では向きだけ守る ${step}`);
    assert.ok(r.item.text.includes(before[idx].name), '文に歌手の名前');
    // ほかの歌手と、ほかの数値は動かない
    for (let j = 0; j < singers.length; j += 1) {
      for (const f of ['popularity', 'skill', 'buzz', 'stability', 'fee']) {
        if (j === idx && f === m.field) continue;
        assert.equal(singers[j][f], before[j][f]);
      }
    }
  }
  // T-704（企画書16.4。D-076 (2)）：声がけ会議のあとだけの種類（急上昇）は、opts.surge なしでは起きない（起きたときの確かめは promise-t704.test.mjs）
  for (const k of config.momentumKinds) assert.equal(seen[k.key] > 0, !k.afterBooking, `${k.key} ${seen[k.key]}`);
  assert.ok(seen.world > 0);
});

test('勢い・人気の上下：1日に流れる割合は config の確率に近い', () => {
  // H-008 (1) で、上限・下限で止まった日は流さなくなった。同じ配列を 20000 日動かし続けると話題性が上限に張りついて
  // 止まる日が増えるので、毎日生成したときの数値から始める（見ているのは「その日に何か流れるか」の確率）
  const fresh = Dopa.singers.fromSeed(3).singers;
  const rng = Dopa.rng.create(1234);
  const n = 20000;
  let hit = 0;
  for (let i = 0; i < n; i += 1) if (C.rollAmbient(rng, structuredClone(fresh), 50).item) hit += 1;
  assert.ok(Math.abs(hit / n - config.ambient.prob) < 0.015, `${hit / n}`);
});

// ---------------------------------------------------------------------------
// 予算会議（企画書2節：スロットで予算。去年の結果がよいほど当たりやすい）と予算の式（docs/api.md 4.4節）
// ---------------------------------------------------------------------------

test('予算会議：1年目（去年なし）は firstYear、去年の最終評価で当たりやすさが決まる', () => {
  assert.equal(M.oddsFor(null).key, config.budgetMeeting.firstYear);
  for (const rank of ['S', 'A', 'B', 'C', 'D']) {
    assert.equal(M.oddsFor({ avgRating: 30, rivalDiff: 0, rank }).key, config.budgetMeeting.byRank[rank]);
  }
  for (const o of config.budgetMeeting.odds) {
    assert.equal(o.weights.length, config.budgetMeeting.amounts.length, o.key);
    assert.ok(o.weights.every((w) => w >= 0) && o.weights.some((w) => w > 0), o.key);
    assert.ok(typeof o.label === 'string' && o.label.length > 0);
  }
});

test('予算会議：額は config の表の中、大当たりは jackpotFrom 以上のとき', () => {
  const rng = Dopa.rng.create(7);
  const seen = new Set();
  for (let i = 0; i < 3000; i += 1) {
    const r = M.spinBudget(rng, null);
    assert.ok(config.budgetMeeting.amounts.includes(r.amount), `${r.amount}`);
    assert.equal(r.jackpot, r.amount >= config.budgetMeeting.jackpotFrom);
    seen.add(r.amount);
  }
  assert.equal(seen.size, config.budgetMeeting.amounts.length, 'どの額も出る');
  assert.ok(config.budgetMeeting.amounts.some((a) => a >= config.budgetMeeting.jackpotFrom), '大当たりの役がある');
});

test('予算会議：去年の結果がよいほど、平均の額と大当たりの割合が上がる（S ≥ B ≥ D、S > D）', () => {
  const n = 8000;
  const meanOf = (rank) => {
    const rng = Dopa.rng.create(42);
    let sum = 0;
    let jackpot = 0;
    for (let i = 0; i < n; i += 1) {
      const r = M.spinBudget(rng, rank ? { avgRating: 30, rivalDiff: 0, rank } : null);
      sum += r.amount;
      if (r.jackpot) jackpot += 1;
    }
    return { mean: sum / n, jackpot: jackpot / n };
  };
  const S = meanOf('S');
  const B = meanOf('B');
  const D = meanOf('D');
  assert.ok(S.mean >= B.mean && B.mean >= D.mean && S.mean > D.mean, `${S.mean} ${B.mean} ${D.mean}`);
  assert.ok(S.jackpot > D.jackpot, `${S.jackpot} ${D.jackpot}`);
});

test('予算の式：予算会議の前は合計も使ったお金も0、決まったら 合計＝額＋増減、残り＝合計−使ったお金', () => {
  const m0 = M.empty();
  assert.deepEqual(plain(M.view(m0, [])), { decided: false, total: 0, spent: 0, left: 0, lastDelta: null, lines: [] });
  const m1 = M.decide(m0, 8, 0);
  assert.deepEqual(plain(m0), plain(M.empty()), 'decide はもとを変えない');
  assert.equal(M.total(m1), 8);
  assert.equal(M.left(m1), 8);
  assert.deepEqual(plain(M.view(m1, []).lines), [{ key: 'meeting', label: config.money.lineLabels.meeting, value: 8 }]);
  const m2 = M.decide(m0, 7, 1.5);
  assert.equal(M.total(m2), 5.5);
  assert.deepEqual(plain(M.view(m2, []).lines.map((x) => [x.key, x.value])), [['meeting', 7], ['penalty', -1.5]]);
  // 使ったお金と増減（T-104 以降が足す形）
  const m3 = Object.assign({}, m1, { adjust: [{ key: 's1', label: 'x', value: 1.2 }], spend: [{ key: 'host', label: 'y', value: 0.7 }, { key: 'cast', label: 'z', value: 3.1 }] });
  assert.equal(M.total(m3), 9.2);
  assert.equal(M.spent(m3), 3.8);
  assert.equal(M.left(m3), 5.4);
  const feed = [C.feedItem(2, 'money', 'a', 8), C.feedItem(40, 'event', 'b'), C.feedItem(41, 'money', 'c', -0.7), C.feedItem(42, 'world', 'd')];
  assert.equal(M.view(m3, feed).lastDelta, -0.7, 'いちばん新しい、予算が動いた行');
  assert.deepEqual(plain(M.view(m3, feed).lines.map((x) => [x.key, x.value])), [['meeting', 8], ['s1', 1.2], ['host', -0.7], ['cast', -3.1]]);
});

test('H-008 (1)：勢い・人気が上限・下限で止まって動かないときは、履歴の行も momentum も出さない（乱数は動いたときと同じだけ引く）', () => {
  const roster = Dopa.singers.fromSeed(5);
  const hit = config.momentumKinds.find((k) => k.delta[0] > 0 && k.field === 'buzz');
  const slump = config.momentumKinds.find((k) => k.delta[1] < 0 && k.field === 'buzz');
  const max = config.singer.statRange.buzz[1];
  const min = config.singer.statRange.buzz[0];
  let stuck = 0;
  let moved = 0;
  for (let seed = 1; seed <= 4000; seed += 1) {
    // みんなを上限（または下限）に寄せて回すと、上がる種類（下がる種類）は必ず止まる
    const singers = structuredClone(roster.singers).map((s, i) => Object.assign(s, { buzz: i % 2 ? max : min }));
    const before = structuredClone(singers);
    const rng = Dopa.rng.create(seed);
    const r = C.rollAmbient(rng, singers, 100);
    // 同じシードで、端に寄せていない歌手で回したときと、引いた乱数の数（あとの rng）が同じ
    const free = structuredClone(roster.singers).map((s) => Object.assign(s, { buzz: 50 }));
    const rng2 = Dopa.rng.create(seed);
    const r2 = C.rollAmbient(rng2, free, 100);
    assert.equal(rng.save(), rng2.save(), `seed ${seed}：乱数の数`);
    if (r2.momentum && r2.momentum.field === 'buzz') {
      const s = before.find((x) => x.id === r2.momentum.singerId);
      const k = config.momentumKinds.find((x) => x.key === r2.momentum.kind);
      const blocked = (k.delta[0] > 0 && s.buzz === max) || (k.delta[1] < 0 && s.buzz === min);
      if (blocked) {
        stuck += 1;
        assert.equal(r.item, null, `seed ${seed}：止まったら履歴の行なし`);
        assert.equal(r.momentum, null, `seed ${seed}：止まったら momentum なし`);
        assert.deepEqual(singers, before);
      } else {
        moved += 1;
        assert.ok(r.momentum && r.momentum.before !== r.momentum.after);
      }
    }
    if (r.momentum) assert.notEqual(r.momentum.before, r.momentum.after, 'momentum は必ず動いた値');
  }
  assert.ok(hit && slump);
  assert.ok(stuck > 50 && moved > 50, `止まった ${stuck}・動いた ${moved}`);
});
