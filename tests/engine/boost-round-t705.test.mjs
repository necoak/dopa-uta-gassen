// お金の丸めの部品（宿題 H-069 (1)）と、view に出す上乗せの数（宿題 H-072）のテスト（T-705 の回）。
// H-069 (1)：0.1億円の丸めは1つの部品（Dopa.money.round）で、ちょうど真ん中はいつも大きいほうへ。調整費・違約金・見込みが同じ部品を使う
// H-072：slots[].surgedBoost・lastStageBoost と performed の同じ数は、世代の取りこぼしの係数を掛けたあとの、実際に効く数

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, engineFiles, noBinds } = require('../helpers/engine.js');
const { cardOf, deal } = require('../helpers/offer.js'); // T-717：頼めるのは札の歌手だけ（企画書16.8）

const Dopa = loadEngine();
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const near = (a, b, eps = 1e-9) => Math.abs(a - b) < eps;
const E = Dopa.engine;

function run(state, stop, X = E) {
  let s = state;
  for (let i = 0; i < 20000 && !stop(s); i += 1) s = X.apply(s, X.actions(s)[0]).state;
  assert.ok(stop(s));
  return s;
}
const toPhase = (seed, phase) => run(E.create({ seed }), (s) => s.phase === phase);

// ---------------------------------------------------------------------------
// H-069 (1)
// ---------------------------------------------------------------------------

test('H-069 (1) 0.1億円の丸め：ちょうど真ん中（0.05 刻み）は、浮動小数の誤差があっても、いつも大きいほうへ丸める。真ん中でない額はふつうに近いほう', () => {
  const R = Dopa.money.round;
  assert.ok(0.3 + 0.7 * 0.5 < 0.65, '足場：浮動小数では 0.65 に届かない');
  assert.equal(R(0.3 + 0.7 * 0.5), 0.7); // 前は 0.6 に落ちていた
  assert.equal(R(0.7 * 0.5), 0.4);
  assert.equal(R(0.35), 0.4);
  for (let k = 0; k < 400; k += 1) {
    const mid = (k + 0.5) / 10; // 0.05、0.15、…
    for (const e of [0, 1e-12, -1e-12, 1e-10, -1e-10]) assert.equal(R(mid + e), (k + 1) / 10, `${mid} ${e}`);
    for (const e of [0.01, 0.04, -0.01, -0.04]) assert.equal(R(k / 10 + e) + 0, k / 10, `${k / 10} ${e}`);
    assert.equal(R(-k / 10) + 0, -k / 10 + 0);
  }
});

test('H-069 (1) 調整費・違約金：どの残りの額でも、整数で数えた切り上げの額と同じで、見込み（displaces・release・adjust）と払う額が同じ', () => {
  // T-708：会社の縛りのないエンジンで見る（違約金・調整費の見込みに、会社の撤退が混ざらない。おすすめの会社が指名を出すようになった）
  const Dopa = loadEngine();
  noBinds(Dopa.config);
  const E = Dopa.engine;
  const move = config.booking.move;
  const release = config.booking.release;
  const tenths = (v) => Math.round(v * 10);
  // 0.01億円の整数で数える（浮動小数の誤差が出ない）。5 以上は切り上げ
  const up = (hundredths) => Math.floor((hundredths + 5) / 10);
  let edges = 0;
  for (let k = 0; k <= 30; k += 1) {
    const rest = k / 10;
    const adjust = Math.round(move.fixed * 100) + (k * 10 * Math.round(move.restRate * 100)) / 100;
    const penalty = (k * 10 * Math.round(release.rate * 100)) / 100;
    if (adjust % 10 === 5) edges += 1;
    assert.equal(tenths(Dopa.booking.adjustCostOf({ rest })), up(adjust), `調整費 残り ${rest}`);
    const s0 = plain(run(E.create({ seed: 1 }), (s) => s.phase === 'offer', E));
    const b = s0.bookings[s0.bookings.length - 1];
    assert.equal(b.slot, 'ootori');
    b.rest = rest;
    s0.money.spend.find((x) => x.key === 'bookingRest' && x.id === b.singerId).value = rest;
    const seen = Dopa.booking.releaseOf(s0, b.singerId);
    assert.equal(tenths(seen.penalty), up(penalty), `違約金 残り ${rest}`);
    const paid = E.apply(s0, { type: 'releaseBooking', singerId: b.singerId });
    assert.equal(paid.events[0].penalty, seen.penalty);
    assert.equal(E.view(paid.state).budget.left, seen.leftAfter);
    // 引退を宣言した歌手が大トリを求めたときの見込みも同じ額
    s0.retiring = [{ singerId: s0.singers.find((x) => !s0.bookings.some((y) => y.singerId === x.id)).id, day: 100, lastStage: false, away: false }];
    assert.equal(cardOf(E.view(deal(Dopa, s0)), s0.retiring[0].singerId).displaces.cost, Dopa.booking.adjustCostOf({ rest }));
  }
  assert.ok(edges > 5, `真ん中にあたる残り ${edges}`);
});

test('H-069 (1) 率を変えても（0.05〜0.95）、調整費・違約金・特別な上乗せ・声がけ料は、整数で数えた切り上げの額と同じ（どこかだけ別の丸めにしていない）', () => {
  const D = loadEngine();
  const c = D.config;
  const s0 = plain(toPhase(1, 'offer'));
  const b = s0.bookings[0];
  const up = (tenThousandths) => Math.floor((tenThousandths + 500) / 1000) / 10; // 0.0001億円の整数で数え、0.05 以上は切り上げ
  let noisy = 0;
  for (let r = 5; r <= 95; r += 5) {
    c.booking.release.rate = r / 100;
    c.booking.move.restRate = r / 100;
    c.offer.farewell.fee.rate = 1 + r / 100;
    c.booking.depositRate = r / 100;
    for (let k = 1; k <= 30; k += 1) {
      b.rest = k / 10;
      if (Math.round(b.rest * (r / 100) * 10) / 10 !== up(k * r * 10)) noisy += 1;
      assert.equal(D.booking.releaseOf(s0, b.singerId).penalty, up(k * r * 10), `違約金 ${k / 10} × ${r / 100}`);
      assert.equal(D.booking.adjustCostOf(b), up(Math.round(c.booking.move.fixed * 10000) + k * r * 10), `調整費 ${k / 10} × ${r / 100}`);
      assert.equal(D.casting.amountOf({ fee: k / 10 }, 'farewell'), up(k * (100 + r) * 10), `特別な上乗せ ${k / 10} × ${1 + r / 100}`);
      assert.equal(D.booking.quote({ fee: k / 10, trait: null }).deposit, up(k * r * 10), `声がけ料 ${k / 10} × ${r / 100}`);
    }
  }
  assert.ok(noisy > 0, `足場：浮動小数の端で落ちる組 ${noisy}`);
});

test('H-069 (1) お金の丸めの部品は1つだけ：エンジンのほかのファイルは config.money.decimals を直接読まない', () => {
  const users = engineFiles().filter((f) => /money\.decimals/.test(readFileSync(f, 'utf8').replace(/\/\/.*$/gm, '')));
  assert.deepEqual(users.map((f) => f.replace(/^.*\//, '')), ['money.js']);
});

// ---------------------------------------------------------------------------
// H-072
// ---------------------------------------------------------------------------

// 1人だけに上乗せを付けた state（surged か lastStage か両方）
const boosted = (s, id, kinds) => Object.assign(plain(s), { surged: kinds.includes('surged') ? [id] : [], retiring: kinds.includes('last') ? [{ singerId: id, day: 100, lastStage: true, away: false }] : [] });
const boostOf = (x) => x.surgedBoost + x.lastStageBoost;

test('H-072 曲順の行の数は、その歌手の時間に見込みの視聴率が実際に上がる分と同じ（世代の取りこぼしのある出場者でも）。どの位置に入れ替えても同じ決まりで、合計の差し引きも見込みの差と同じ', () => {
  const step = config.show.curveStep;
  let lacking = 0;
  let values = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s0 = plain(toPhase(seed, 'order'));
    if (seed % 3 === 0) for (const x of s0.singers) x.reach[6] *= 0.4; // T-729：おすすめ・おまかせが世代の穴を埋めるので、70代に届かない年を足場で作る
    const n = s0.order.length;
    const minutes = Dopa.show.times(n).map((t0, i, a) => {
      let k = 0;
      for (let m = config.show.start; m < config.show.end; m += step) if (m >= t0 && m < (i + 1 < n ? a[i + 1] : config.show.end)) k += 1;
      return k;
    });
    const all = minutes.reduce((a, b) => a + b, 0);
    if (Dopa.show.shortfallFactor(s0) < 0.95) lacking += 1;
    // トリ・大トリでない位置では、どこに置いても一字も同じ数（浮動小数の端も）
    const spread = new Set(Array.from({ length: n - 2 }, (_, i) => {
      const s = boosted(s0, s0.order[2], ['surged']);
      return E.view(i === 2 ? s : E.apply(s, { type: 'swap', a: Math.min(i, 2), b: Math.max(i, 2) }).state).order.slots[i].surgedBoost;
    }));
    assert.equal(spread.size, 1, [...spread].join());
    values += 1;
    for (const kinds of [['surged'], ['last'], ['surged', 'last']]) {
      const id = s0.order[2];
      for (const to of [2, 4, n - 2, n - 1]) {
        const s = boosted(s0, id, kinds);
        const x = to === 2 ? s : E.apply(s, { type: 'swap', a: 2, b: to }).state;
        const slot = E.view(x).order.slots[to];
        assert.equal(slot.singerId, id);
        const up = Dopa.show.expectedAvg(x) - Dopa.show.expectedAvg(boosted(x, id, []));
        assert.ok(near((up * all) / minutes[to], boostOf(slot), 1e-5), `seed ${seed} ${to}：${(up * all) / minutes[to]} / ${boostOf(slot)}`);
        assert.equal(slot.surgedBoost > 0, kinds.includes('surged'));
        assert.equal(slot.lastStageBoost > 0, kinds.includes('last'));
      }
    }
  }
  assert.equal(values, 12);
  assert.ok(lacking >= 3, `足場：取りこぼしのある出場者の年 ${lacking}`);
});

test('H-072 本番：performed の数・本番の行の数・曲順を決める前の見込みの数が同じで、曲線の上がりと同じ（0.1% の丸めと、数字の上の端のほか）。視聴率の値そのものは、上乗せの表示を変える前と同じ式', () => {
  let checked = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const o = toPhase(seed, 'order');
    const id = o.order[o.order.length - 1 - (seed % 3)];
    const before = E.view(boosted(o, id, ['surged', 'last'])).order.slots.find((x) => x.singerId === id);
    const s = run(o, (x) => x.phase === 'show');
    if (!s.order.includes(id) || s.order.join() !== o.order.join()) continue; // 降板・代役で出場者が変わった年
    const on = boosted(s, id, ['surged', 'last']);
    let a = on;
    let b = boosted(s, id, []);
    const row = E.view(on).show.slots.find((x) => x.singerId === id);
    for (let i = 0; i < s.order.length; i += 1) {
      const x = E.apply(a, { type: 'perform' });
      const y = E.apply(b, { type: 'perform' });
      const [p, q] = [x.events[0], y.events[0]];
      if (p.singerId === id) {
        assert.ok(near(boostOf(p), boostOf(before)) && near(boostOf(p), boostOf(row)));
        p.curve.forEach((z, k) => {
          if (z.us >= config.show.clamp[1]) return;
          assert.ok(near(z.us - q.curve[k].us, boostOf(p), 0.1 + 1e-9), `seed ${seed}：${z.us - q.curve[k].us} / ${boostOf(p)}`);
          checked += 1;
        });
      } else {
        assert.equal(boostOf(p), 0);
        assert.deepEqual(plain(p.curve), plain(q.curve));
      }
      a = x.state;
      b = y.state;
    }
  }
  assert.ok(checked > 50, `${checked}`);
});
