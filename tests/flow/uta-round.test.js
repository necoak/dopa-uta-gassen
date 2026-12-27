'use strict';
// お金の 0.1億円の丸め（持ち主：qa。M7 の回439）。端（ちょうど 0.05）は大きいほうへ丸め、決める前に見える額と実際に動く額が同じ。
//
// 期待値は、額を整数（0.01億円）にして数え直した四捨五入（端は切り上げ）。声がけ料 ×0.3・合計 ×0.9 は企画書16.3・16.7、
// 違約金（残りの一部）と調整費の率は企画書に数がないので config から読む（注）。
// state を書き換えるのは足場の1か所だけ（声がけの残りの額 rest を 0.1〜3.0 にして、端を必ず通す）。

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./uta-m7-driver.js');
const P = require('./uta-pick-driver.js');
const { noBinds } = require('../helpers/engine.js');

const { plain, byType, clone, load, scaffold, apply, reach } = M;

const up = (hundredths) => Math.floor((hundredths + 5) / 10) / 10; // 0.01億円の整数 → 0.1億円（端は切り上げ）
const tenths = (v) => Math.round(v * 10);

test('16.3・16.7 声がけ料（相場の×0.3）と合計（×0.9）は、端（0.15・0.45 など）で切り上げ。声がけ会議の見込みと、確定で引かれる額が同じ', () => {
  const x = load(scaffold.quiet);
  let n = 0;
  let edges = 0;
  // 16.8 で見える額は候補の札（1年に15枚まで）の分だけになったので、見るシードを 150 → 200 に広げた（下限はそのまま）。
  // T-740（企画書16.12）：札は5月・8月・9月の3回に分かれて出るので、3回とも見る。額の元は、その日の相場（docs/api.md 12.12。view の歌手の fee）
  for (let seed = 1; seed <= 200; seed += 1) {
    let s = reach(x.E, x.E.create({ seed }), 'booking');
    for (let round = 0; round < 3; round += 1) {
      const v = x.E.view(s);
      for (const row of P.bookingCards(x.E, s)) { // 16.8：見える額は候補の札の額
        const q = v.singers.find((y) => y.id === row.singerId);
        if (q.trait && q.trait.key === 'soughtAfter') continue;
        const t = tenths(q.fee);
        assert.equal(row.deposit, up(t * 3), `seed ${seed}：相場 ${q.fee} の声がけ料 ${row.deposit}`);
        assert.equal(tenths(row.deposit) + tenths(row.rest), tenths(up(t * 9)), `seed ${seed}：相場 ${q.fee} の合計 ${row.deposit}＋${row.rest}`);
        if ((t * 3) % 10 === 5 || (t * 9) % 10 === 5) edges += 1;
        n += 1;
      }
      const after = P.closeBooking(x.E, s).state;
      assert.equal(x.E.view(after).budget.left, v.booking.leftAfter, `seed ${seed}：見込みと確定（${v.booking.round}）`);
      if (round < 2) s = reach(x.E, after, 'booking');
    }
  }
  assert.ok(n >= 2000 && edges >= 100, `見た歌手 ${n}・端 ${edges}`);
});

test('16.3 違約金と調整費は、どの残りの額でも端を切り上げ、決める前に見える額・払う行・予算の残りが同じ', () => {
  // 足場（T-708）：指名の歌手を外す・動かすと会社の撤退が混ざるので、どの会社にも縛りがないようにする
  const x = load(scaffold.quiet, noBinds);
  const rate = x.Dopa.config.booking.release.rate; // 企画書に数がない（「残りの払いの一部」）
  const move = x.Dopa.config.booking.move; // 企画書に数がない（調整費）
  const offer = reach(x.E, x.E.create({ seed: 1 }), 'offer');
  const order = reach(x.E, x.E.create({ seed: 1 }), 'order');
  let edges = { penalty: 0, adjust: 0 };
  for (let k = 1; k <= 30; k += 1) {
    const rest = k / 10;
    // 違約金
    const s = clone(offer);
    const b = s.bookings[s.bookings.length - 1];
    b.rest = rest;
    const want = up(Math.round(k * 10 * rate));
    if (Math.round(k * 10 * rate) % 10 === 5) edges.penalty += 1;
    const seen = P.releaseOf(x.E, s, b.singerId);
    assert.equal(seen.penalty, want, `残り ${rest} の違約金`);
    const r = apply(x.E, s, { type: 'releaseBooking', singerId: b.singerId });
    assert.equal(x.E.view(r.state).budget.left, seen.leftAfter, `残り ${rest}：違約金のあとの残り`);
    const name = M.singerOf(x.E, s, b.singerId).name;
    assert.deepEqual(M.starting(M.linesOf(x.E, r.state, name), '違約金').map((l) => l.value), [-want]);
    // 調整費（大トリの歌手を3番目へ）
    const t = clone(order);
    const ootori = t.order[t.order.length - 1];
    const c = t.bookings.find((q) => q.singerId === ootori);
    assert.ok(c, '足場：大トリに声がけがある');
    c.rest = rest;
    const hundredths = Math.round(move.fixed * 100 + k * 10 * move.restRate);
    const cost = up(hundredths);
    if (hundredths % 10 === 5) edges.adjust += 1;
    const u = apply(x.E, t, { type: 'swap', a: 2, b: t.order.length - 1 }).state;
    const view = x.E.view(u).order;
    assert.deepEqual(plain(view.adjust.map((q) => [q.singerId, q.cost])), [[ootori, cost]], `残り ${rest} の調整費`);
    const p = apply(x.E, u, { type: 'proceed' });
    assert.equal(x.E.view(p.state).budget.left, view.leftAfterAdjust, `残り ${rest}：調整のあとの残り`);
    assert.equal(byType(p.events, 'bookingMoved')[0].cost, cost);
    assert.deepEqual(M.starting(M.linesOf(x.E, p.state, M.singerOf(x.E, t, ootori).name), '調整費').map((l) => l.value), [-cost]);
  }
  assert.ok(edges.penalty >= 10 && edges.adjust >= 10, `端を通った回数 ${JSON.stringify(edges)}`);
});
