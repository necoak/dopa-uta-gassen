'use strict';
// 企画書16.3・16.4・16.7（声がけの約束を守る・破る、急上昇、今年の話題。D-073〜D-080）から書いたテスト（持ち主：qa。M7 の回425。「T-704 の完了条件」12）。
//
// 期待値は企画書の文と PO の決定（D-074・D-075・D-076・D-079・D-080）から決めた。実装の出力は写していない。
// config を読むのは足場（起きる回数を増やす・降板をなくす／増やす・更迭をなくす）だけで、そこに注を付けた。
// 「上乗せ」「下振れ」の確かめは、同じ state の写しから印だけを消し（機嫌を0に、今年の話題を空に）、同じ操作（同じ乱数）で本番を回して比べる。
// 読むのは view と actions と events。state を書き換えるのは、この「印を消した写し」と、壊れた保存の形だけ。
// 回506a（企画書16.8・D-086・D-087）：声をかけるのは候補の札の歌手だけ（足場で札を差し替えない）。出演交渉は「回す」「次へ」の2回で閉じる。
// 打診の画面は行と札で、声がけ済みの歌手は行の外（offer.booked。取り消しはそこ）。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');
const P = require('./uta-pick-driver.js');
const PL = require('./uta-plan-driver.js');
const { noBinds } = require('../helpers/engine.js');

const plain = D.plain;
const r1 = (v) => Math.round(v * 10) / 10;
const EPS = 1e-9;
const BOOKING_DAY = D.dayIndexOf(5, 26); // 16.2「声がけ会議」5/26
const TORI = 7; // 16.7：トリ＝7番目（8組）
const OOTORI = 8; // 16.7：大トリ＝8番目
const FREE_AT = [2, 4]; // 16.7：声がけの枠でない位置＝3・5番目（0から数えて 2・4）
const BOOKED_AT = [0, 1, 3, 5, 6, 7]; // 16.7：枠の位置＝1・2・4・6・7・8番目

const isRejected = (r) => r.events.length === 1 && r.events[0].type === 'rejected';
const byType = (events, type) => events.filter((e) => e.type === type);
const clone = (x) => JSON.parse(JSON.stringify(x));

function load(configure) {
  const x = D.load();
  if (configure) configure(x.Dopa.config);
  return x;
}
// 足場（起きる回数だけを変える。規則は通常のまま）
// 活動自粛（T-706）も止める。約束の決まりを「出られなくなる」なしで見る（活動自粛が約束を破ったことにならないのは uta-suspend.test.js）
const noTrouble = (c) => { c.trouble.heavy.maxPerYear = 0; c.trouble.suspension.rate = 0; };
const manyTroubles = (c) => { c.trouble.heavy.base *= 25; };
const manySurges = (c) => { c.momentumKinds.find((k) => k.key === 'surge').weight = 6; };
const keepGoing = (c) => { c.producer.targetStart = 5; }; // 更迭されずに次の年へ
// 調整費・違約金のお金だけを見る足場（T-708）：おすすめの会社に指名を出す会社が入るので、指名の歌手を外す・動かすと会社の撤退（15.6・16.6）が混ざる。
// どの会社にも縛りがないようにする（撤退の見込みと確定は uta-binds.test.js が見る）
const moneyOnly = (c) => { noTrouble(c); noBinds(c); };

function apply(Eng, state, action) {
  const r = Eng.apply(state, action);
  assert.ok(!isRejected(r), `${state.phase} の ${action.type} が断られた（${r.events[0] && r.events[0].reason}）`);
  return r;
}

// 約束を守る進め方：打診はおまかせ、ほかは先頭の操作（主ボタン）
function stepAction(Eng, s) {
  const acts = Eng.actions(s);
  assert.ok(acts.length > 0, `操作がなくなった（${s.phase}）`);
  if (s.phase === 'offer') return acts.find((a) => a.type === 'proceed') || acts.find((a) => a.type === 'autoOffer') || acts[0];
  return acts[0];
}

function reach(Eng, state, phase, onStep) {
  let s = state;
  for (let n = 0; s.phase !== phase; n += 1) {
    assert.ok(n <= D.STEP_CAP, `${phase} に着かない（今 ${s.phase}）`);
    const a = stepAction(Eng, s);
    const r = apply(Eng, s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}

const viewSingers = (Eng, s) => new Map(Eng.view(s).singers.map((x) => [x.id, x]));
const castOf = (Eng, s) => plain(Eng.view(s).singers.filter((x) => x.cast).map((x) => x.id));
const cardOf = (Eng, s, id) => P.offerCard(Eng, s, id);
const linesStarting = (Eng, s, head) => plain(Eng.view(s).budget.lines).filter((l) => l.label.startsWith(head));
const linesOf = (Eng, s, name) => plain(Eng.view(s).budget.lines).filter((l) => l.label.includes(name));

// 声がけ会議を閉じて打診がそろったところ（おすすめの声がけのまま）
function fullOffer(Eng, seed) {
  let s = reach(Eng, Eng.create({ seed }), 'offer');
  if (Eng.actions(s).some((a) => a.type === 'autoOffer')) s = apply(Eng, s, { type: 'autoOffer' }).state;
  return s;
}

// 声がけの6枠をすべて埋めて（おすすめは予算しだいで6組とは限らない。16.2「全部埋めなくてよい」）閉じ、phase まで約束を守って進める。
// 選ぶ6組は、行ごとの札の中から seed で変える（残りの額がいろいろになる）。16.12：出演交渉は5月（3枠）・8月（2枠）・9月（1枠）の3回
function sixBooked(Eng, seed, phase) {
  const rnd = D.mulberry32(seed * 101 + 5);
  let picked = 0;
  const s = P.toOffer(Eng, reach(Eng, Eng.create({ seed }), 'booking'), {
    pick: (t) => {
      const order = new Map(P.bookingCards(Eng, t).map((c) => [c.singerId, rnd()]));
      const u = P.pickBest(Eng, t, (a, b) => order.get(a.singerId) - order.get(b.singerId));
      picked += P.pickedIds(Eng, u).length;
      return u;
    },
  }).state;
  assert.equal(picked, 6, `seed ${seed}：6組そろわない`);
  return reach(Eng, s, phase);
}

// 本番を最後まで歌わせて performed を集める
function performAll(Eng, state) {
  let s = state;
  const out = [];
  for (let n = 0; s.phase === 'show' && Eng.actions(s).some((a) => a.type === 'perform'); n += 1) {
    assert.ok(n < 20);
    const r = apply(Eng, s, { type: 'perform' });
    out.push(...byType(r.events, 'performed'));
    s = r.state;
  }
  return { performed: out, state: s };
}

const meanUs = (p) => p.curve.reduce((a, q) => a + q.us, 0) / p.curve.length;

// ---------------------------------------------------------------------------
// 16.3 約束を守る
// ---------------------------------------------------------------------------

test('16.3 約束を守れば調整費も違約金もかからない：声がけした歌手を枠に置いたまま（声がけの枠でない位置の入れ替え・戻した入れ替えを含む）確定して本番まで進むと、機嫌も下がらない', () => {
  const x = load(noTrouble);
  let years = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    let s = sixBooked(x.E, seed, 'order');
    let v = x.E.view(s);
    assert.deepEqual(plain(v.order.adjust), [], `seed ${seed}：開いたままで動かしたことになっている`);
    assert.equal(v.order.adjustCost, 0);
    assert.equal(v.order.leftAfterAdjust, v.budget.left);
    // 声がけの枠でない2つの位置の入れ替えは、約束と関係ない
    s = apply(x.E, s, { type: 'swap', a: FREE_AT[0], b: FREE_AT[1] }).state;
    assert.deepEqual(plain(x.E.view(s).order.adjust), [], `seed ${seed}：3・5番目の入れ替えで調整費`);
    // 枠の歌手を動かしても、確定の前に戻せば払わない（判定は確定のときだけ）
    s = apply(x.E, s, { type: 'swap', a: 0, b: 7 }).state;
    assert.equal(x.E.view(s).order.adjust.length, 2, `seed ${seed}`);
    assert.equal(x.E.view(s).budget.left, v.budget.left, `seed ${seed}：確定の前にお金が動いた`);
    s = apply(x.E, s, { type: 'swap', a: 0, b: 7 }).state;
    v = x.E.view(s);
    assert.deepEqual(plain(v.order.adjust), []);
    const r = apply(x.E, s, { type: 'proceed' });
    assert.equal(byType(r.events, 'bookingMoved').length, 0);
    assert.equal(x.E.view(r.state).budget.left, v.budget.left, `seed ${seed}：約束を守ったのに確定でお金が動いた`);
    const events = [];
    const end = reach(x.E, r.state, 'result', (b, a, res) => {
      events.push(...res.events);
      if (res.state.phase === 'show') for (const q of x.E.view(res.state).show.slots) assert.equal(q.mood, 0, `seed ${seed}：機嫌が下がった`);
    });
    assert.equal(byType(events, 'bookingMoved').length + byType(events, 'bookingReleased').length, 0);
    assert.equal(linesStarting(x.E, end, '調整費').length + linesStarting(x.E, end, '違約金').length, 0, `seed ${seed}：調整費・違約金の行`);
    years += 1;
  }
  assert.equal(years, 30);
});

// ---------------------------------------------------------------------------
// 16.3・16.4 枠を動かす
// ---------------------------------------------------------------------------

test('16.3・16.4 声がけした歌手の枠を動かすと調整費がかかり機嫌が下がる。お金と出来への響きは確定の前に view に出て、確定の結果と同じ。払うのは確定のときだけ', () => {
  const x = load(moneyOnly);
  const pairs = []; // [rest, 調整費]
  let cases = 0;
  let cutAfter = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const s0 = sixBooked(x.E, seed, 'order');
    const names = viewSingers(x.E, s0);
    const rest = new Map();
    for (const l of plain(x.E.view(s0).budget.lines).filter((q) => q.label.startsWith('出演料の残り'))) {
      for (const [id, q] of names) if (l.label.includes(q.name)) rest.set(id, -l.value);
    }
    const before = x.E.view(s0).budget.left;
    const rnd = D.mulberry32(seed * 31);
    const a = BOOKED_AT[Math.floor(rnd() * BOOKED_AT.length)];
    let b = Math.floor(rnd() * 8);
    if (b === a) b = (a + 1) % 8;
    const s = apply(x.E, s0, { type: 'swap', a: Math.min(a, b), b: Math.max(a, b) }).state;
    const v = x.E.view(s);
    const moved = plain(v.order.slots.filter((q) => q.booked && q.booked !== q.slotKey).map((q) => q.singerId)).sort();
    assert.ok(moved.length >= 1, `seed ${seed}：枠の歌手を動かしていない`);
    assert.deepEqual(plain(v.order.adjust.map((q) => q.singerId)).sort(), moved, `seed ${seed}：見込みの相手が、枠を外れた歌手と違う`);
    for (const q of v.order.adjust) {
      assert.ok(q.cost > 0, `seed ${seed}：調整費が 0`);
      assert.ok(q.mood < 0, `seed ${seed}：機嫌の下がりが見込みにない`);
      assert.ok(rest.has(q.singerId), `seed ${seed}：残りの行がない`);
      pairs.push([rest.get(q.singerId), q.cost]);
    }
    assert.equal(v.order.adjustCost, r1(v.order.adjust.reduce((m, q) => m + q.cost, 0)));
    assert.equal(v.order.leftAfterAdjust, r1(before - v.order.adjustCost), `seed ${seed}：残りの見込み`);
    assert.equal(v.budget.left, before, `seed ${seed}：確定の前に払った`);
    assert.ok(v.order.slots.every((q) => q.mood === 0), '確定の前に機嫌が下がっている');
    const r = apply(x.E, s, { type: 'proceed' });
    const after = x.E.view(r.state);
    assert.equal(after.budget.left, v.order.leftAfterAdjust, `seed ${seed}：確定の結果が見込みと違う`);
    const lines = linesStarting(x.E, r.state, '調整費');
    assert.equal(lines.length, moved.length, `seed ${seed}：調整費の行`);
    for (const q of v.order.adjust) {
      const mine = lines.filter((l) => l.label.includes(names.get(q.singerId).name));
      assert.deepEqual(mine.map((l) => l.value), [-q.cost], `seed ${seed}：${names.get(q.singerId).name} の調整費`);
    }
    assert.equal(byType(r.events, 'bookingMoved').length, 1);
    // 払えない調整はケチ進行（打診と同じく、0を割れば削る）
    if (v.order.leftAfterAdjust < 0) { assert.equal(r.state.phase, 'cut', `seed ${seed}`); cutAfter += 1; }
    else assert.notEqual(r.state.phase, 'cut', `seed ${seed}`);
    // 約束は残り（出演はする）、本番の画面でその歌手の機嫌が下がっている
    let t = r.state;
    for (let n = 0; t.phase !== 'show'; n += 1) {
      assert.ok(n < D.STEP_CAP);
      t = apply(x.E, t, stepAction(x.E, t)).state;
    }
    for (const q of x.E.view(t).show.slots) {
      const hit = v.order.adjust.find((m) => m.singerId === q.singerId);
      assert.equal(q.mood, hit ? hit.mood : 0, `seed ${seed}：本番の機嫌が見込みと違う`);
    }
    assert.equal(x.E.view(t).show.slots.filter((q) => q.booked).length, 6, `seed ${seed}：約束が消えた`);
    cases += 1;
  }
  // 16.3「残りの払いが値上がりする」：残りが高い歌手ほど調整費は高い（下がらない）
  pairs.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  for (let i = 1; i < pairs.length; i += 1) assert.ok(pairs[i][1] >= pairs[i - 1][1] - EPS, `残り ${pairs[i][0]} の調整費 ${pairs[i][1]} が、残り ${pairs[i - 1][0]} の ${pairs[i - 1][1]} より安い`);
  assert.ok(pairs[pairs.length - 1][1] > pairs[0][1], '残りがちがっても調整費が同じ');
  assert.ok(cases === 60 && pairs.length >= 80, `見た数 ${cases}・${pairs.length}・ケチ進行 ${cutAfter}`);
});

test('16.3 機嫌が下がると本番の出来が下振れしやすい：同じ state で機嫌だけを0にした写しと比べ、同じ乱数で、動かした歌手の出来は上がらず、下がる回がある。ほかの歌手は同じ', () => {
  const x = load(noTrouble);
  let moved = 0;
  let worse = 0;
  let others = 0;
  for (let seed = 1; seed <= 150; seed += 1) {
    let s = sixBooked(x.E, seed, 'order');
    s = apply(x.E, s, { type: 'swap', a: 0, b: 7 }).state;
    s = apply(x.E, s, { type: 'swap', a: 1, b: 6 }).state;
    s = apply(x.E, s, { type: 'proceed' }).state;
    s = reach(x.E, s, 'show');
    const calm = clone(s);
    for (const b of calm.bookings) b.mood = 0;
    const bad = performAll(x.E, s).performed;
    const good = performAll(x.E, calm).performed;
    assert.equal(bad.length, good.length);
    const sad = new Set(x.E.view(s).show.slots.filter((q) => q.mood < 0).map((q) => q.singerId));
    assert.equal(sad.size, 4, `seed ${seed}：動かした4組`);
    for (let i = 0; i < bad.length; i += 1) {
      assert.equal(bad[i].singerId, good[i].singerId);
      if (sad.has(bad[i].singerId)) {
        moved += 1;
        assert.ok(bad[i].score <= good[i].score, `seed ${seed}：機嫌が下がったのに出来が上がった`);
        if (bad[i].score < good[i].score) worse += 1;
      } else {
        others += 1;
        assert.equal(bad[i].grade, good[i].grade, `seed ${seed}：動かしていない歌手の出来が変わった`);
      }
    }
  }
  assert.ok(moved === 600 && others === 600, `${moved}・${others}`);
  assert.ok(worse >= 30, `出来が下がった回 ${worse}/600（下振れしやすい、と言える数がない）`);
});

test('16.4 出来への響きは決める前の見込みに入る：曲順の画面の見込み（outlook）は、確定して機嫌が下がったあとの出来で数える', () => {
  // 回426。見込みは3段の言い方なので、足場として目標だけを「機嫌が下がる前なら届く側・下がったあとなら届かない側」の境目に置く。
  // 視聴率の期待値は、エンジンの内部の式（Dopa.show.expectedAvg）で同じ曲順の「確定の前（機嫌なし）」と「確定の後」を読んで境目を決める。
  // このファイルでは、ここだけ view の外を読む
  const x = load(noTrouble);
  const even = x.Dopa.config.show.outlook.even;
  let cases = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    let s = sixBooked(x.E, seed, 'order');
    s = apply(x.E, s, { type: 'swap', a: 0, b: 7 }).state;
    s = apply(x.E, s, { type: 'swap', a: 1, b: 6 }).state;
    // 足場：出演交渉の当たりの上乗せ（16.8。bookings の印）は消す。下で約束の記録を丸ごと消した写しと比べるので、機嫌の分だけの差にする
    s = clone(s);
    for (const b of s.bookings) Object.assign(b, { hit: false, boost: 0 });
    const after = apply(x.E, s, { type: 'proceed' }).state;
    const calm = x.Dopa.show.expectedAvg(s);
    const sad = x.Dopa.show.expectedAvg(after);
    assert.ok(calm > sad, `seed ${seed}：機嫌が下がっても期待値が下がらない（${calm} → ${sad}）`);
    const t = clone(s);
    t.target = (calm + sad) / 2 - even;
    const u = clone(t);
    u.bookings = []; // 約束がなければ機嫌の下がりもない：同じ曲順・同じ目標の見込み
    assert.equal(x.E.view(u).order.outlook.key, 'even', `seed ${seed}：足場（機嫌なしなら境目の上）`);
    assert.equal(x.E.view(t).order.outlook.key, 'low', `seed ${seed}：枠を動かした機嫌の下がりが、決める前の見込みに入っていない`);
    cases += 1;
  }
  assert.equal(cases, 20);
});

test('16.4・16.3 声がけの枠の位置（トリ・大トリなど）に打診の歌手を入れたいときは、そこにいる声がけの歌手を動かすことになり、調整費がかかる。どの位置でも同じ', () => {
  const x = load(noTrouble);
  let cases = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = sixBooked(x.E, seed, 'order');
    const v = x.E.view(s);
    assert.equal(v.order.slots.filter((q) => q.booked).length, 6, `seed ${seed}：声がけの6組`);
    for (const free of FREE_AT) {
      assert.ok(!v.order.slots[free].booked);
      for (const at of BOOKED_AT) {
        const t = apply(x.E, s, { type: 'swap', a: Math.min(free, at), b: Math.max(free, at) }).state;
        const adjust = x.E.view(t).order.adjust;
        assert.deepEqual(plain(adjust.map((q) => q.singerId)), [v.order.slots[at].singerId], `seed ${seed}：${at + 1}番目に打診の歌手を入れた`);
        assert.ok(adjust[0].cost > 0);
        cases += 1;
      }
    }
    assert.ok([TORI - 1, OOTORI - 1].every((i) => BOOKED_AT.includes(i)));
  }
  assert.equal(cases, 20 * 12);
});

// ---------------------------------------------------------------------------
// 16.3・16.7 声がけを外す（打診の画面）
// ---------------------------------------------------------------------------

test('16.3・16.7 声がけを外すと違約金（残りの払いの一部）がかかり、声がけ料は戻らず、残りは払わない。外す前に見えた違約金と残りが、そのとおりになる', () => {
  const x = load(moneyOnly);
  let cases = 0;
  let penaltySum = 0;
  let restSum = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    for (const full of [false, true]) {
      let s = full ? fullOffer(x.E, seed) : reach(x.E, x.E.create({ seed }), 'offer');
      const names = viewSingers(x.E, s);
      const booked = x.E.view(s).singers.filter((q) => q.booked).map((q) => q.id);
      const id = booked[seed % booked.length];
      const name = names.get(id).name;
      const before = x.E.view(s).budget;
      const l0 = linesOf(x.E, s, name);
      const dep = l0.filter((l) => l.label.startsWith('声がけ料'));
      const rest = l0.filter((l) => l.label.startsWith('出演料の残り'));
      assert.equal(dep.length, 1);
      assert.equal(rest.length, 1);
      const rel = P.releaseOf(x.E, s, id);
      assert.ok(rel, `seed ${seed}：外す見込みがない（${full ? 'そろったあと' : 'そろう前'}）`);
      assert.ok(rel.penalty > 0, `seed ${seed}：違約金が 0`);
      assert.ok(rel.penalty <= -rest[0].value + EPS, `seed ${seed}：違約金 ${rel.penalty} が残り ${-rest[0].value} より高い`);
      assert.equal(rel.leftAfter, r1(before.left - rest[0].value - rel.penalty), `seed ${seed}：残りの見込み`);
      // 違約金と残りは、打診を進める前に見える（見るだけではお金は動かない）
      assert.equal(x.E.view(s).budget.left, before.left);
      const r = apply(x.E, s, { type: 'releaseBooking', singerId: id });
      const v = x.E.view(r.state);
      assert.equal(r.state.phase, 'offer');
      assert.equal(v.budget.left, rel.leftAfter, `seed ${seed}：外した結果が見込みと違う`);
      const l1 = linesOf(x.E, r.state, name);
      assert.deepEqual(l1.filter((l) => l.label.startsWith('声がけ料')), dep, `seed ${seed}：声がけ料が戻った`);
      assert.equal(l1.filter((l) => l.label.startsWith('出演料の残り')).length, 0, `seed ${seed}：残りの行が残った`);
      assert.deepEqual(l1.filter((l) => l.label.startsWith('違約金')).map((l) => l.value), [-rel.penalty]);
      const ev = byType(r.events, 'bookingReleased');
      assert.equal(ev.length, 1);
      assert.equal(ev[0].penalty, rel.penalty);
      assert.ok(!castOf(x.E, r.state).includes(id), '出場者に残った');
      assert.ok(!v.singers.find((q) => q.id === id).booked, '約束が残った');
      assert.equal(v.offer.count, x.E.view(s).offer.count - 1);
      penaltySum += rel.penalty;
      restSum += -rest[0].value;
      cases += 1;
    }
  }
  assert.equal(cases, 80);
  const part = penaltySum / restSum;
  assert.ok(part > 0.2 && part < 0.9, `違約金 ÷ 残り ＝ ${part}（「残りの払いの一部」）`);
});

test('16.4 空いた枠がないときは、声がけした歌手を外せば打診で呼べる。外した歌手はその年はもう頼めない（打診・代役・ケチ進行の替わり。D-079 (4)）', () => {
  // 足場：降板とケチ進行を起こして、代役の候補・替わりの歌手も見る
  const x = load(manyTroubles);
  let called = 0;
  let subs = 0;
  let swaps = 0;
  for (let seed = 1; seed <= 200; seed += 1) {
    let s = fullOffer(x.E, seed);
    if (s.phase !== 'offer') continue;
    assert.ok(!x.E.actions(s).some((a) => a.type === 'offer'), 'そろったのに打診できる');
    const booked = x.E.view(s).singers.filter((q) => q.booked).map((q) => q.id);
    const id = booked[0];
    s = apply(x.E, s, { type: 'releaseBooking', singerId: id }).state;
    const acts = x.E.actions(s);
    assert.ok(acts.some((a) => a.type === 'offer'), `seed ${seed}：外しても打診できない`);
    assert.ok(!acts.some((a) => a.type === 'offer' && a.singerId === id), `seed ${seed}：外した歌手を打診できる`);
    for (const fee of ['low', 'standard', 'high']) assert.ok(isRejected(x.E.apply(s, { type: 'offer', singerId: id, fee })), '外した歌手への打診が通った');
    assert.ok(isRejected(x.E.apply(s, { type: 'releaseBooking', singerId: id })), '2回外せた');
    assert.equal(P.releaseOf(x.E, s, id), undefined, `seed ${seed}：外した歌手が声がけ済みに残った`);
    const card = cardOf(x.E, s, id);
    assert.ok(!card || card.state === 'declined', `seed ${seed}：外した歌手が打診の札で頼める`);
    called += 1;
    let guard = 0;
    while (s.phase !== 'result') {
      assert.ok(guard++ < D.STEP_CAP);
      if (s.phase === 'offer') assert.ok(!castOf(x.E, s).includes(id));
      if (s.phase === 'trouble') {
        const subsNow = x.E.actions(s).filter((a) => a.type === 'substitute');
        assert.ok(!subsNow.some((a) => a.singerId === id), `seed ${seed}：外した歌手が代役の候補`);
        subs += subsNow.length;
      }
      if (s.phase === 'cut') {
        for (const o of x.E.view(s).cut.options.filter((q) => q.kind === 'singer')) {
          swaps += 1;
          assert.ok(!String(o.id).split(':').includes(id), `seed ${seed}：外した歌手がケチ進行の替わり`);
        }
      }
      s = apply(x.E, s, stepAction(x.E, s)).state;
    }
    assert.ok(!castOf(x.E, s).includes(id), `seed ${seed}：外した歌手がその年に出た`);
  }
  assert.ok(called >= 150 && subs >= 50 && swaps >= 20, `外した ${called}・代役の候補 ${subs}・替わり ${swaps}`);
});

test('16.7・D-074 (b8) 声がけを外せるのは打診の画面だけ。打診で呼んだ歌手（声がけしていない）は外せない', () => {
  const x = load(noTrouble);
  for (let seed = 1; seed <= 8; seed += 1) {
    let s = x.E.create({ seed });
    const seen = new Set();
    for (let n = 0; s.phase !== 'result'; n += 1) {
      assert.ok(n < D.STEP_CAP);
      const booked = x.E.view(s).singers.filter((q) => q.booked).map((q) => q.id);
      if (booked.length && s.phase !== 'offer') {
        seen.add(s.phase);
        assert.ok(!x.E.actions(s).some((a) => a.type === 'releaseBooking'), `${s.phase} で外せる`);
        const r = x.E.apply(s, { type: 'releaseBooking', singerId: booked[0] });
        assert.ok(isRejected(r), `${s.phase} の releaseBooking が通った`);
        assert.deepEqual(plain(r.state), plain(s));
      }
      if (s.phase === 'offer') {
        const free = castOf(x.E, s).filter((id) => !booked.includes(id));
        for (const id of free) assert.ok(isRejected(x.E.apply(s, { type: 'releaseBooking', singerId: id })), '声がけしていない歌手を外せた');
      }
      s = apply(x.E, s, stepAction(x.E, s)).state;
    }
    for (const p of ['year', 'announce', 'order', 'show']) assert.ok(seen.has(p), `seed ${seed}：${p} を見ていない`);
  }
});

test('16.3・16.7 外した歌手は翌年は声がけで選べず、打診も断りやすい。その次の年からは元どおり。年の始めの保存を読み直しても同じ', () => {
  const x = load((c) => { noTrouble(c); keepGoing(c); });
  let second = 0;
  let third = 0;
  let raised = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    let s = fullOffer(x.E, seed);
    const booked = x.E.view(s).singers.filter((q) => q.booked).map((q) => q.id);
    const id = booked[0];
    const kept = booked[1];
    s = apply(x.E, s, { type: 'releaseBooking', singerId: id }).state;
    s = apply(x.E, s, { type: 'autoOffer' }).state;
    s = reach(x.E, s, 'result');
    if (x.E.view(s).result.verdict === 'fired') continue;
    s = apply(x.E, s, { type: 'nextYear' }).state;
    // 足場：年の始めの保存を読み直した state で続ける（9節。約束を破った記録が残る）
    const back = x.Dopa.save.resume(plain(x.Dopa.save.toRun(s)));
    assert.ok(back, `seed ${seed}：読めない`);
    assert.deepEqual(plain(back), plain(s));
    s = reach(x.E, back, 'booking');
    if (!x.E.view(s).singers.some((q) => q.id === id)) continue; // 引退した
    second += 1;
    // 16.7「外した歌手は翌年は声がけで選べず」：候補の札に出ない（おすすめにも入らない）。押しても断られる
    assert.ok(!P.bookingCard(x.E, s, id), `seed ${seed}：翌年も候補の札に出る`);
    assert.ok(isRejected(x.E.apply(s, { type: 'toggleCandidate', singerId: id })), '翌年に声がけが通った');
    assert.ok(!Object.values(plain(x.E.view(s).booking.recommended.picks)).flat().includes(id), 'おすすめに入った');
    // 外していない歌手は札を押して選べる
    for (const c of P.bookingCards(x.E, s)) if (!c.picked) assert.ok(!isRejected(x.E.apply(s, { type: 'toggleCandidate', singerId: c.singerId })), `seed ${seed}：外していない歌手が選べない`);
    // 打診は断りやすい：声がけをすべて空けて打診に入り（8行。出られる歌手は札に出る）、外した記録だけを消した写しと比べる
    let t = P.closeBooking(x.E, P.clearPicks(x.E, s)).state;
    t = reach(x.E, t, 'offer');
    const forgot = clone(t);
    forgot.grudges = [];
    const mine = cardOf(x.E, t, id);
    if (mine && mine.state !== 'declined') {
      for (const fee of ['low', 'standard', 'high']) {
        const a = mine.refusal[fee];
        const b = cardOf(x.E, forgot, id).refusal[fee];
        assert.ok(a.p >= b.p - EPS, `seed ${seed}：断りにくくなった`);
        assert.ok(a.reasons.length > b.reasons.length, `seed ${seed}：理由が出ない`);
        if (a.p > b.p + EPS) raised += 1;
      }
      assert.ok(x.E.actions(t).some((q) => q.type === 'offer' && q.singerId === id), '翌年の打診ができない');
    }
    // その次の年
    t = reach(x.E, t, 'result');
    if (x.E.view(t).result.verdict === 'fired') continue;
    t = apply(x.E, t, { type: 'nextYear' }).state;
    t = reach(x.E, t, 'booking');
    if (!x.E.view(t).singers.some((q) => q.id === id)) continue;
    assert.ok(!t.grudges.some((g) => g.singerId === id && g.year === t.year - 1), `seed ${seed}：その次の年も外した扱い`);
    const later = P.bookingCard(x.E, t, id);
    if (!later) continue;
    third += 1;
    if (!later.picked) assert.ok(!isRejected(x.E.apply(t, { type: 'toggleCandidate', singerId: id })), `seed ${seed}：その次の年も選べない`);
  }
  assert.ok(second >= 15 && third >= 8 && raised >= 30, `翌年 ${second}・その次 ${third}・断りやすい提示 ${raised}`);
});

test('16.7 降板は約束を破ったことにしない：声がけした歌手が降板して枠が詰まっても、動かさなければ調整費も違約金もかからず、翌年の声がけに響かない', () => {
  const x = load((c) => { manyTroubles(c); keepGoing(c); });
  let dropped = 0;
  let next = 0;
  let shrunkOrder = 0;
  for (let seed = 1; seed <= 150; seed += 1) {
    let s = x.E.create({ seed });
    const outs = [];
    for (let n = 0; s.phase !== 'result'; n += 1) {
      assert.ok(n < D.STEP_CAP);
      if (s.phase === 'order') {
        const v = x.E.view(s);
        if (v.order.slots.length < 8) shrunkOrder += 1;
        assert.deepEqual(plain(v.order.adjust), [], `seed ${seed}：降板で詰まった枠を「動かした」にした（${v.order.slots.length}組）`);
        assert.equal(v.order.adjustCost, 0);
      }
      const a = stepAction(x.E, s);
      if (s.phase === 'trouble') {
        const v = x.E.view(s);
        const out = v.singers.find((q) => q.id === v.trouble.singerId);
        if (out.booked) { outs.push(out.id); dropped += 1; }
      }
      const r = apply(x.E, s, a);
      assert.equal(byType(r.events, 'bookingMoved').length + byType(r.events, 'bookingReleased').length, 0, `seed ${seed}：約束を破ったことになった`);
      s = r.state;
    }
    assert.equal(linesStarting(x.E, s, '調整費').length + linesStarting(x.E, s, '違約金').length, 0, `seed ${seed}`);
    if (!outs.length || x.E.view(s).result.verdict === 'fired') continue;
    s = reach(x.E, apply(x.E, s, { type: 'nextYear' }).state, 'booking');
    for (const id of outs) {
      if (!x.E.view(s).singers.some((q) => q.id === id)) continue; // 引退した
      assert.ok(!s.grudges.some((g) => g.singerId === id), `seed ${seed}：降板が約束を破った扱い`);
      const card = P.bookingCard(x.E, s, id);
      if (!card) continue;
      if (!card.picked) assert.ok(!isRejected(x.E.apply(s, { type: 'toggleCandidate', singerId: id })), `seed ${seed}：降板した歌手が翌年の声がけで選べない`);
      next += 1;
    }
  }
  assert.ok(dropped >= 30 && next >= 15 && shrunkOrder >= 20, `降板した声がけ ${dropped}・翌年 ${next}・組が減った曲順 ${shrunkOrder}`);
});

// ---------------------------------------------------------------------------
// 16.4・16.7 急上昇
// ---------------------------------------------------------------------------

test('16.4・16.7・D-076 急上昇：声がけ会議のあとだけに起き、人気・勢いが上がって履歴に流れ、相場が上がる（下がらない）。声がけしていない歌手の打診は上がった相場になる', () => {
  const x = load((c) => { noTrouble(c); manySurges(c); });
  const seen = { surges: 0, unbooked: 0, booked: 0, rose: 0, offered: 0, dearer: 0, later: 0 };
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = x.E.create({ seed });
    const startFee = new Map(x.E.view(s).singers.map((q) => [q.id, q.fee]));
    const surged = new Set();
    for (let n = 0; s.phase !== 'offer'; n += 1) {
      assert.ok(n < D.STEP_CAP);
      const before = viewSingers(x.E, s);
      const r = apply(x.E, s, stepAction(x.E, s));
      const hits = byType(r.events, 'surged');
      for (const e of hits) {
        seen.surges += 1;
        surged.add(e.singerId);
        assert.ok(e.day > BOOKING_DAY, `seed ${seed}：声がけ会議より前に急上昇`);
        assert.ok(e.fee.after >= e.fee.before, '相場が下がった');
        if (e.fee.after > e.fee.before) seen.rose += 1;
        const now = viewSingers(x.E, r.state).get(e.singerId);
        const was = before.get(e.singerId);
        // 同じ1歩のあいだに、ほかの上げ下げが重ならない歌手だけで比べる
        const others = byType(r.events, 'momentum').filter((m) => m.singerId === e.singerId && m.kind !== 'surge');
        if (!others.length) {
          assert.ok(now.popularity >= was.popularity && now.buzz >= was.buzz, '急上昇で下がった');
          assert.ok(now.popularity > was.popularity || now.buzz > was.buzz, '急上昇で何も上がらない');
        }
        assert.equal(now.surged, true, '今年の話題の印がない');
        const fed = byType(r.events, 'fed').flatMap((f) => f.items);
        assert.ok(fed.some((it) => it.text.includes(now.name) && it.text.includes('急上昇')), `seed ${seed}：履歴に急上昇が流れない（${now.name}）`);
      }
      for (const q of x.E.view(r.state).singers) assert.equal(!!q.surged, surged.has(q.id), `seed ${seed}：今年の話題の印が急上昇した歌手と違う`);
      s = r.state;
    }
    const v = x.E.view(s);
    for (const q of v.singers) {
      if (!surged.has(q.id)) continue;
      if (q.booked) { seen.booked += 1; continue; }
      const card = cardOf(x.E, s, q.id);
      if (!card || card.state === 'declined') continue; // 16.8：札に出ていない（打診の前に活動自粛・引退で来ない、など）
      seen.unbooked += 1;
      // 標準の提示の額は、いまの（上がった）相場
      assert.equal(card.refusal.standard.amount, q.fee, `seed ${seed}：打診の額が上がった相場でない`);
      seen.offered += 1;
      if (q.fee > startFee.get(q.id)) seen.dearer += 1;
    }
    // 打診のあとの急上昇でも、決まった出場者のお金は変わらない（相場が上がるだけ）
    for (let n = 0; s.phase !== 'result'; n += 1) {
      assert.ok(n < D.STEP_CAP);
      const a = stepAction(x.E, s);
      const r = apply(x.E, s, a);
      if (a.type === 'advance' && byType(r.events, 'surged').length) {
        assert.deepEqual(plain(x.E.view(r.state).budget), plain(x.E.view(s).budget), `seed ${seed}：急上昇で予算の行が変わった`);
        seen.later += 1;
      }
      s = r.state;
    }
  }
  assert.ok(seen.surges >= 100 && seen.rose >= 80 && seen.booked >= 10 && seen.unbooked >= 30 && seen.dearer >= 25 && seen.later >= 30, JSON.stringify(seen));
});

test('16.4・16.7 声がけした歌手が急上昇しても、残りは約束の額のまま（早く声をかけた得）：取り分けた行は変わらず、発表でその額を払う', () => {
  const x = load((c) => { noTrouble(c); manySurges(c); });
  let cases = 0;
  let dearer = 0;
  for (let seed = 1; seed <= 80; seed += 1) {
    let s = reach(x.E, x.E.create({ seed }), 'booking');
    s = P.closeBooking(x.E, s).state;
    const names = viewSingers(x.E, s);
    const contract = new Map();
    for (const q of x.E.view(s).singers.filter((q0) => q0.booked)) contract.set(q.id, plain(linesOf(x.E, s, q.name)));
    const surged = new Set();
    s = reach(x.E, s, 'announce', (b, a, r) => byType(r.events, 'surged').forEach((e) => { if (contract.has(e.singerId)) surged.add(e.singerId); }));
    if (!surged.size) continue;
    const left = x.E.view(s).budget.left;
    for (const id of surged) assert.deepEqual(linesOf(x.E, s, names.get(id).name), contract.get(id), `seed ${seed}：急上昇で約束の行が変わった`);
    const announced = apply(x.E, s, { type: 'proceed' });
    const after = announced.state;
    // 発表で出演の要求が足りずに会社が降りる年は、その協賛の分だけ残りが減る（15.6）。約束の残りの支払いでは動かない
    const lost = byType(announced.events, 'sponsorBroken').reduce((a, e) => a + e.amount, 0);
    assert.equal(x.E.view(after).budget.left, r1(left - lost), `seed ${seed}：発表で残りが動いた`);
    for (const id of surged) {
      const name = names.get(id).name;
      assert.deepEqual(linesOf(x.E, after, name).map((l) => l.value), contract.get(id).map((l) => l.value), `seed ${seed}：払った額が約束と違う`);
      const paid = -contract.get(id).reduce((m, l) => m + l.value, 0);
      if (viewSingers(x.E, after).get(id).fee > paid) dearer += 1;
      cases += 1;
    }
  }
  assert.ok(cases >= 30 && dearer >= 20, `急上昇した声がけ ${cases}・いまの相場より安く呼べている ${dearer}`);
});

// ---------------------------------------------------------------------------
// 16.4 今年の話題（D-079・D-080）
// ---------------------------------------------------------------------------

test('16.4・D-079 今年の話題はトリ・大トリに置くと上乗せが大きい：曲順の画面に、置く位置ごとの上乗せが決める前に出る。声がけ済みの歌手も同じ', () => {
  const x = load((c) => { noTrouble(c); manySurges(c); });
  const seen = { booked: 0, unbooked: 0, none: 0 };
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = reach(x.E, x.E.create({ seed }), 'order');
    const v = x.E.view(s);
    const singers = viewSingers(x.E, s);
    for (let i = 0; i < 8; i += 1) {
      const q = v.order.slots[i];
      if (!singers.get(q.singerId).surged) {
        assert.equal(q.surgedBoost, 0, `seed ${seed}：急上昇していない歌手に上乗せ`);
        assert.equal(q.surgedClosing, false);
        seen.none += 1;
        continue;
      }
      seen[q.booked ? 'booked' : 'unbooked'] += 1;
      // その歌手を1〜8番目に置いたときの上乗せ
      const boost = [];
      for (let j = 0; j < 8; j += 1) {
        const t = j === i ? s : apply(x.E, s, { type: 'swap', a: Math.min(i, j), b: Math.max(i, j) }).state;
        const at = x.E.view(t).order.slots[j];
        assert.equal(at.singerId, q.singerId);
        assert.ok(at.surgedBoost > 0, '上乗せがない位置がある');
        assert.equal(at.surgedClosing, j + 1 === TORI || j + 1 === OOTORI, `seed ${seed}：${j + 1}番目`);
        boost.push(at.surgedBoost);
      }
      const normal = boost.slice(0, TORI - 1);
      assert.equal(new Set(normal).size, 1, `トリ・大トリでない位置で上乗せがちがう ${boost}`);
      assert.ok(boost[TORI - 1] > normal[0] && boost[OOTORI - 1] > normal[0], `トリ・大トリの上乗せが大きくない ${boost}`);
    }
  }
  assert.ok(seen.booked >= 20 && seen.unbooked >= 5 && seen.none >= 100, JSON.stringify(seen));
});

test('16.4・D-079 今年の話題は、本番でその歌手の時間の視聴率に上乗せがある（出来は変わらない・ほかの歌手の時間は変わらない）。トリ・大トリではもっと上がる', () => {
  const x = load((c) => { noTrouble(c); manySurges(c); });
  const gain = { closing: [], normal: [] };
  let others = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = reach(x.E, x.E.create({ seed }), 'order');
    s = apply(x.E, s, { type: 'proceed' }).state;
    s = reach(x.E, s, 'show');
    const flat = clone(s);
    flat.surged = [];
    const on = performAll(x.E, s).performed;
    const off = performAll(x.E, flat).performed;
    const singers = viewSingers(x.E, s);
    assert.equal(on.length, 8);
    for (let i = 0; i < 8; i += 1) {
      assert.equal(on[i].singerId, off[i].singerId);
      assert.equal(on[i].grade, off[i].grade, `seed ${seed}：今年の話題で出来が変わった`);
      assert.equal(on[i].surged, !!singers.get(on[i].singerId).surged, `seed ${seed}：performed の印`);
      assert.equal(off[i].surged, false);
      if (on[i].surged) {
        const d = meanUs(on[i]) - meanUs(off[i]);
        assert.ok(d > 0 || meanUs(on[i]) >= 99.9, `seed ${seed}：上乗せがない（${d}）`);
        assert.ok(on[i].surgedBoost > 0);
        gain[i + 1 === TORI || i + 1 === OOTORI ? 'closing' : 'normal'].push(d);
      } else {
        others += 1;
        assert.equal(on[i].surgedBoost, 0);
        assert.deepEqual(plain(on[i].curve), plain(off[i].curve), `seed ${seed}：ほかの歌手の時間が変わった`);
      }
    }
  }
  const mean = (a) => a.reduce((m, v) => m + v, 0) / a.length;
  assert.ok(gain.closing.length >= 5 && gain.normal.length >= 20 && others >= 100, `${gain.closing.length}・${gain.normal.length}・${others}`);
  assert.ok(mean(gain.closing) > mean(gain.normal) * 1.5, `トリ・大トリの上がり ${mean(gain.closing)}、ほか ${mean(gain.normal)}`);
});

test('16.4・D-079 今年の話題はその年だけ：翌年は印も上乗せもない', () => {
  const x = load((c) => { noTrouble(c); manySurges(c); keepGoing(c); });
  let cases = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    let s = reach(x.E, x.E.create({ seed }), 'result');
    const hot = x.E.view(s).singers.filter((q) => q.surged).map((q) => q.id);
    if (!hot.length || x.E.view(s).result.verdict === 'fired') continue;
    s = apply(x.E, s, { type: 'nextYear' }).state;
    assert.equal(x.E.view(s).singers.filter((q) => q.surged).length, 0, `seed ${seed}：翌年に今年の話題が残った`);
    // 翌年の本番：急上昇をもう起こさない足場（重みを0に）にして、前の年の歌手が出ても上乗せがないことを見る
    const kind = x.Dopa.config.momentumKinds.find((k) => k.key === 'surge');
    const weight = kind.weight;
    kind.weight = 0;
    s = reach(x.E, s, 'show');
    const out = performAll(x.E, s).performed;
    kind.weight = weight;
    for (const p of out) {
      assert.equal(p.surged, false, `seed ${seed}：翌年の本番に上乗せ`);
      assert.equal(p.surgedBoost, 0);
      if (hot.includes(p.singerId)) cases += 1;
    }
  }
  assert.ok(cases >= 10, `前の年に急上昇した歌手が翌年も歌った ${cases}`);
});

test('16.4・D-079 急上昇した歌手が降板したら、今年の話題の上乗せは効かない', () => {
  const x = load((c) => { manyTroubles(c); manySurges(c); });
  let cases = 0;
  for (let seed = 1; seed <= 250; seed += 1) {
    let s = x.E.create({ seed });
    const out = new Set();
    for (let n = 0; s.phase !== 'show'; n += 1) {
      assert.ok(n < D.STEP_CAP);
      if (s.phase === 'trouble') out.add(x.E.view(s).trouble.singerId);
      s = apply(x.E, s, stepAction(x.E, s)).state;
    }
    const singers = viewSingers(x.E, s);
    const gone = [...out].filter((id) => singers.get(id).surged && !castOf(x.E, s).includes(id));
    if (!gone.length) continue;
    const shown = x.E.view(s).show.extras.join(' ');
    const res = performAll(x.E, s).performed;
    for (const id of gone) {
      assert.ok(!res.some((p) => p.singerId === id), `seed ${seed}：降板した歌手が歌った`);
      assert.ok(!shown.includes(singers.get(id).name), `seed ${seed}：本番の効き目に降板した歌手の名前`);
      cases += 1;
    }
    assert.equal(res.filter((p) => p.surged).length, res.filter((p) => singers.get(p.singerId).surged).length);
  }
  assert.ok(cases >= 3, `急上昇して降板した歌手 ${cases}`);
});

// ---------------------------------------------------------------------------
// 16.2 枠の意味・イベント枠の効き目の印（D-077 (2)・D-078 (4)）
// ---------------------------------------------------------------------------

test('16.2・16.12・D-077 (2) 曲順と本番の view は、イベント枠（6番目）の位置と、そこの歌手が今年の流行りに合う（効き目が出る）かを示し、本番の performed の印もそれと同じ', () => {
  const x = load(noTrouble);
  const seen = { fit: 0, miss: 0, replaced: 0 };
  for (let seed = 1; seed <= 40; seed += 1) {
    let s = sixBooked(x.E, seed, 'order');
    const singers = viewSingers(x.E, s);
    // 6番目にいろいろな歌手を置いて印を見る
    const to = seed % 8;
    if (to !== 5) s = apply(x.E, s, { type: 'swap', a: Math.min(to, 5), b: Math.max(to, 5) }).state;
    const v = x.E.view(s).order;
    const fit = PL.fitsTrend(x.Dopa, plain(x.E.view(s).trend), singers.get(v.slots[5].singerId)); // D-094 (f4)：効き目の相手は企画でなく今年の流行り
    assert.equal(v.featureIndex, 5, `seed ${seed}`);
    assert.equal(v.featureFit, fit, `seed ${seed}：印が流行りに合うかと違う`);
    let t = apply(x.E, s, { type: 'proceed' }).state;
    t = reach(x.E, t, 'show');
    assert.equal(x.E.view(t).show.featureIndex, 5);
    // 曲順のあとで6番目の歌手が替わることがある（ケチ進行の「安い歌手に替える」。回562-1：seed 4 が、D-100 のあとの通り道でこれを通る）。
    // 本番の印は、本番で6番目にいる歌手で決まる。替わっていなければ、曲順の印と同じ
    const show = x.E.view(t).show;
    const there = show.slots[5].singerId;
    const last = PL.fitsTrend(x.Dopa, plain(x.E.view(t).trend), viewSingers(x.E, t).get(there));
    if (there === v.slots[5].singerId) assert.equal(last, fit, `seed ${seed}：同じ歌手なのに、流行りに合うかが変わった`);
    else seen.replaced += 1;
    assert.equal(show.featureFit, last, `seed ${seed}：本番の印が、6番目の歌手 ${there} と違う`);
    const res = performAll(x.E, t).performed;
    res.forEach((p, i) => assert.equal(p.feature, i === 5 && last, `seed ${seed}：${i + 1}番目の performed.feature`));
    seen[fit ? 'fit' : 'miss'] += 1;
  }
  assert.ok(seen.fit >= 5 && seen.miss >= 5 && seen.replaced <= 5, JSON.stringify(seen));
});

test('16.2・16.12・D-078 (4) 声がけの6つの枠には、枠の意味の一言がある（はじめの2組・中締め・イベント枠・トリ・大トリ）。イベント枠は流行りの見せ場', () => {
  // T-724（企画書16.9）で字は「テーマ」でなく「企画」になり、D-094 (f4)・16.12 でイベント枠の効き目の相手が企画から今年の流行りに替わった
  // （前の期待：相手のある企画の年は「企画の見せ場」）。6つの枠は5月（3枠）・8月（2枠）・9月（1枠）の回に分かれて出る
  const { E } = D.load();
  const WHO = ['tear', 'heisei', 'next']; // 相手のある企画（16.9 の表）
  const seen = { who: 0, free: 0 };
  for (let seed = 1; seed <= 40; seed += 1) {
    const first = reach(E, E.create({ seed }), 'booking');
    const theme = E.view(first).policy.theme.id;
    seen[WHO.includes(theme) ? 'who' : 'free'] += 1;
    // 全部空けて打診へ進むと、6つの枠の行が出る（view.booking.slots は 16.12 でなくなった。一言は枠の行の note）
    const offer = P.toOffer(E, first, { pick: (s) => P.clearPicks(E, s) }).state;
    const slots = plain(E.view(offer).offer.rows).filter((r) => r.key in P.SLOT_INDEX);
    assert.equal(slots.length, 6, `seed ${seed}`);
    for (const q of slots) assert.ok(typeof q.note === 'string' && q.note.length >= 3, `${q.label} の一言がない`);
    const note = Object.fromEntries(slots.map((q) => [q.label, q.note]));
    // 16.2「はじめの2組は番組の入りの視聴率の立ち上がり、中締めは前半の山、イベント枠は見せ場、トリ・大トリはいちばん見られる2組」
    assert.ok(note['はじめの1組目'].includes('立ち上がり') && note['中締め'].includes('前半の山'), JSON.stringify(note));
    assert.ok(note['イベント枠'].includes('番組の見せ場') && note['イベント枠'].includes('流行り'), `${theme} ${note['イベント枠']}`);
    assert.ok(!note['イベント枠'].includes('企画'), `${theme}：イベント枠の効き目の相手は企画でない（${note['イベント枠']}）`);
    assert.ok(note['トリ'].includes('いちばん見られる') && note['大トリ'].includes('いちばん見られる'), JSON.stringify(note));
  }
  assert.ok(seen.who >= 5 && seen.free >= 5, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// 保存の形（9節）
// ---------------------------------------------------------------------------

test('9節・D-052 約束を破った記録と今年の話題の形が壊れた保存は読まない（例外を投げない）', () => {
  const { Dopa, E } = D.load();
  const run = plain(Dopa.save.toRun(E.create({ seed: 3 })));
  assert.ok(Dopa.save.resume(clone(run)));
  const id = E.view(E.create({ seed: 3 })).singers[0].id;
  assert.ok(Dopa.save.resume(Object.assign(clone(run), { grudges: [{ singerId: id, year: 1 }] })), '正しい形の grudges');
  for (const [key, bad] of [
    ['grudges', [null]], ['grudges', [1]], ['grudges', [{ singerId: 1, year: 1 }]], ['grudges', [{ singerId: id }]], ['grudges', {}], ['grudges', 'x'],
    ['surged', [null]], ['surged', [1]], ['surged', {}], ['surged', 'x'],
  ]) {
    const o = Object.assign(clone(run), { [key]: bad });
    let r;
    assert.doesNotThrow(() => { r = Dopa.save.resume(o); }, `${key}=${JSON.stringify(bad)}`);
    assert.equal(r, null, `${key}=${JSON.stringify(bad)} が読めた`);
  }
});
