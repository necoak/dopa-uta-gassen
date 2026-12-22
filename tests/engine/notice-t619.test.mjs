// 知らせだけの画面を3つ足す・「おまかせで削る」のテスト（T-619。企画書15.3「知らせだけの画面を止まる画面にしない」
// 「ケチ進行にも『おまかせで削る』を置く」、docs/api.md 11.3 (r3)(r4)・4.4節・9.5節「秒数の数え方」、D-072 (k2)(k3)、
// docs/backlog.md「T-619 の完了条件」の1〜3・7）。
// (1) notice の境目：(a) 打診は最後の1組が承諾する前は null、承諾したあと { only, holdSec }。(b) 本番は最後の1組が歌う前は null、歌ったあと。
//     (c) ケチ進行は0を割っているあいだ null、0以上に戻ったあと。どれも notice があるとき actions は [proceed] だけ
// (2) autoCut：0を割っているあいだだけ actions のいちばん後ろに出る。actions()[0] は前と同じ（cutOptions の先頭の cut）。
//     押すと、先頭の cut を1つずつ続けて出したのと同じ state・budget.lines・イベント。乱数を引かない。前借りしか残らなければ前借りする
// (3) yearSeconds：3つの知らせだけの画面の回数 × noticeHold を足す（打診のそろったあと 1・本番の全員のあと 1・ケチ進行で戻ったあと 入った回数）
// (4) 純粋：view・actions は state を変えず、同じ state で2回呼んで同じ

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const HOLD = { only: true, holdSec: config.timing.noticeHold };
const left = (s) => Dopa.money.left(s.money);

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}

// actions()[0] で phase が want になるまで進める（打診の先頭は autoOffer）
function until(s, want, D = U) {
  for (let i = 0; i < 20000 && s.phase !== want; i += 1) {
    if (s.phase === 'ending') return null;
    s = D.apply(s, D.actions(s)[0]).state;
  }
  return s.phase === want ? s : null;
}

// ケチ進行に入った state を集める（actions()[0] の歩き方。1〜2年目）
const CUTS = (() => {
  const out = [];
  for (let seed = 1; seed <= 200 && out.length < 12; seed += 1) {
    let s = U.create({ seed });
    for (let i = 0; i < 20000 && s.year <= 2 && s.phase !== 'ending'; i += 1) {
      if (s.phase === 'cut' && left(s) < 0 && s.cutting && s.cutting.done.length === 0) {
        out.push(s);
        break;
      }
      s = U.apply(s, U.actions(s)[0]).state;
    }
  }
  return out;
})();

// ---------------------------------------------------------------------------
// (1) notice の境目
// ---------------------------------------------------------------------------

test('(1a) 打診：最後の1組が承諾する前は notice が null（判断の場面）、承諾してそろったあとは { only, holdSec } で actions は proceed（と、声がけの取り消し）だけ', () => {
  // T-704（企画書16.3・16.4）：声がけした歌手の取り消し（releaseBooking）は、そろったあとも出る。約束を守って進む人のタップを増やさないため、
  // 知らせだけの画面のまま（前の期待：actions は [proceed] だけ → 新しい期待：先頭が proceed で、ほかは releaseBooking だけ）
  let checked = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let s = until(U.create({ seed }), 'offer');
    assert.ok(s, `seed ${seed}`);
    for (let i = 0; i < 400 && s.phase === 'offer'; i += 1) {
      const full = s.cast.length >= Dopa.casting.need();
      const n = plain(U.view(s).notice);
      if (!full) {
        assert.equal(n, null, `seed ${seed}：そろう前（${s.cast.length}/${Dopa.casting.need()}）は止める`);
        // 1組ずつ相場どおりに打診する（おまかせを使わない）。断られたら次の歌手
        const standard = config.offer.fees.find((f) => f.rate === 1).key; // 相場どおり
        const next = U.actions(s).find((a) => a.type === 'offer' && a.fee === standard);
        const before = s.cast.length;
        s = U.apply(s, next).state;
        if (s.cast.length === Dopa.casting.need() && before === Dopa.casting.need() - 1) {
          // 最後の1組が承諾した直後
          assert.deepEqual(plain(U.view(s).notice), HOLD, `seed ${seed}：最後の1組が承諾したあと`);
          assert.deepEqual(plain(U.actions(s)), [{ type: 'proceed' }, ...s.bookings.map((b) => ({ type: 'releaseBooking', singerId: b.singerId }))]);
          checked += 1;
        }
      } else {
        assert.deepEqual(n, HOLD);
        s = U.apply(s, { type: 'proceed' }).state;
      }
    }
    assert.notEqual(s.phase, 'offer', `seed ${seed}：打診を抜けた`);
  }
  assert.equal(checked, 6);
});

test('(1a) 打診：おまかせ（autoOffer）でそろっても同じく notice が付く', () => {
  for (const seed of [7, 8, 9]) {
    const s = until(U.create({ seed }), 'offer');
    assert.equal(U.view(s).notice, null);
    const r = U.apply(s, { type: 'autoOffer' }).state;
    assert.equal(r.cast.length, Dopa.casting.need());
    assert.deepEqual(plain(U.view(r).notice), HOLD);
  }
});

test('(1b) 本番：最後の1組が歌う前は notice が null、全員が歌ったあと（view の show.done）は { only, holdSec } で actions は [proceed] だけ', () => {
  for (const seed of [1, 2, 3]) {
    let s = until(U.create({ seed }), 'show');
    assert.ok(s);
    while (s.show.index < s.show.total) {
      assert.equal(U.view(s).notice, null, `${s.show.index}/${s.show.total} 組目の前`);
      assert.equal(U.view(s).show.done, false);
      s = U.apply(s, { type: 'perform' }).state;
    }
    assert.equal(U.view(s).show.done, true);
    assert.deepEqual(plain(U.view(s).notice), HOLD);
    assert.deepEqual(plain(U.actions(s)), [{ type: 'proceed' }]);
    const r = U.apply(s, { type: 'proceed' }).state;
    assert.equal(r.phase, 'result');
    assert.equal(U.view(r).notice, null, '結果の画面は止める（取り返しのつかない知らせ）');
  }
});

test('(1c) ケチ進行：0を割っているあいだは notice が null、actions()[0] の削り方で0以上に戻ったら { only, holdSec } で actions は [proceed] だけ', () => {
  assert.ok(CUTS.length >= 5, `ケチ進行に入る state が足りない（${CUTS.length}）`);
  for (const c of CUTS) {
    let s = c;
    let steps = 0;
    while (left(s) < 0) {
      assert.equal(U.view(s).notice, null, '0を割っているあいだは止める');
      s = U.apply(s, U.actions(s)[0]).state;
      steps += 1;
    }
    assert.ok(steps >= 1);
    assert.equal(s.phase, 'cut');
    assert.deepEqual(plain(U.view(s).notice), HOLD);
    assert.deepEqual(plain(U.actions(s)), [{ type: 'proceed' }]);
    const r = U.apply(s, { type: 'proceed' }).state;
    assert.notEqual(r.phase, 'cut');
  }
});

// ---------------------------------------------------------------------------
// (2) autoCut
// ---------------------------------------------------------------------------

test('(2) autoCut は、ケチ進行で0を割っているあいだだけ actions のいちばん後ろに出る。actions()[0] は cutOptions の先頭の cut（前と同じ）', () => {
  let seenCut = 0;
  for (let seed = 1; seed <= 16; seed += 1) {
    let s = U.create({ seed });
    for (let i = 0; i < 20000 && s.year <= 2 && s.phase !== 'ending'; i += 1) {
      const acts = U.actions(s);
      const autos = acts.filter((a) => a.type === 'autoCut');
      if (s.phase === 'cut' && left(s) < 0) {
        seenCut += 1;
        assert.equal(autos.length, 1);
        assert.deepEqual(plain(acts[acts.length - 1]), { type: 'autoCut' }, 'いちばん後ろ');
        const opts = Dopa.money.cutOptions(s);
        assert.deepEqual(plain(acts.slice(0, -1)), plain(opts.map((o) => ({ type: 'cut', id: o.id }))));
        assert.deepEqual(plain(acts[0]), { type: 'cut', id: opts[0].id });
      } else {
        assert.equal(autos.length, 0, `${s.phase} で autoCut は出ない`);
        assert.equal(U.apply(s, { type: 'autoCut' }).events[0].type, 'rejected');
      }
      s = U.apply(s, acts[0]).state;
    }
  }
  assert.ok(seenCut > 0, 'ケチ進行を通っていない');
});

// 先頭の cut を1つずつ続けて出す（autoCut と比べる相手）
function cutOneByOne(s, D = U) {
  const events = [];
  while (left(s) < 0) {
    const r = D.apply(s, D.actions(s)[0]);
    assert.equal(r.events[0].type, 'cutDone');
    events.push(...r.events);
    s = r.state;
  }
  return { state: s, events };
}

test('(2) autoCut：先頭の cut を0以上に戻るまで1つずつ続けて出したのと、state・budget.lines・イベントの並びが同じ。乱数を引かない', () => {
  for (const c of CUTS) {
    const json = JSON.stringify(c);
    const a = U.apply(c, { type: 'autoCut' });
    const b = cutOneByOne(c);
    assert.equal(JSON.stringify(c), json, 'apply は前の state を変えない');
    assert.deepEqual(plain(a.state), plain(b.state));
    assert.deepEqual(plain(a.events), plain(b.events));
    assert.ok(a.events.length >= 1 && a.events.every((e) => e.type === 'cutDone'));
    assert.deepEqual(plain(U.view(a.state).budget), plain(U.view(b.state).budget));
    assert.deepEqual(plain(U.view(a.state).cut), plain(U.view(b.state).cut));
    assert.deepEqual(plain(a.state.rng), plain(c.rng), '乱数を引かない');
    assert.ok(left(a.state) >= 0);
    assert.deepEqual(plain(U.view(a.state).notice), HOLD, '戻ったあとは知らせだけの画面');
    // そのあとの年の進み方も同じ（proceed で閉じる）
    const pa = U.apply(a.state, { type: 'proceed' });
    const pb = U.apply(b.state, { type: 'proceed' });
    assert.deepEqual(plain(pa), plain(pb));
  }
});

test('(2) autoCut：ほかの削り方が尽きたら前借り（borrow）する（4.4節と同じ）。残りはちょうど 0', () => {
  const c = CUTS[0];
  // 大きな差し引きを足して、どの削り方でも戻りきらない state にする（テストのための state）
  const deep = structuredClone(c);
  deep.money = Dopa.money.withLines(deep.money, [{ key: 'penalty', label: 'テスト', value: -500 }], []);
  const a = U.apply(deep, { type: 'autoCut' });
  const b = cutOneByOne(deep);
  assert.deepEqual(plain(a.state), plain(b.state));
  assert.deepEqual(plain(a.events), plain(b.events));
  const kinds = a.events.map((e) => e.kind);
  assert.equal(kinds[kinds.length - 1], 'borrow', kinds.join(','));
  assert.equal(kinds.filter((k) => k === 'borrow').length, 1);
  assert.equal(left(a.state), 0);
  // 前借りしか残っていない state でも、autoCut は前借りする
  const onlyBorrow = structuredClone(b.state);
  onlyBorrow.money = Dopa.money.withLines(onlyBorrow.money, [{ key: 'penalty', label: 'テスト', value: -1 }], []);
  const opts = Dopa.money.cutOptions(onlyBorrow);
  assert.deepEqual(plain(opts.map((o) => o.kind)), ['borrow']);
  const r = U.apply(onlyBorrow, { type: 'autoCut' });
  assert.deepEqual(plain(r.events.map((e) => e.kind)), ['borrow']);
  assert.equal(left(r.state), 0);
});

test('(2) sim の2つの AI は autoCut を使わない（decide は cut の phase で cut を出す）', () => {
  for (const c of CUTS) {
    for (const policy of ['balanced', 'popular']) {
      const a = Dopa.sim.decide(c, policy);
      assert.equal(a.type, 'cut', policy);
    }
  }
});

// ---------------------------------------------------------------------------
// (3) yearSeconds
// ---------------------------------------------------------------------------

test('(3) yearSeconds：打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあとも noticeHold を1回ずつ足す', () => {
  const t = config.timing;
  const none = engineWith((c) => (c.notice.phases = c.notice.phases.filter((r) => !['offer', 'show', 'cut'].includes(r.phase)))).engine;
  const extra = (s) => U.yearSeconds(s) - none.yearSeconds(s);
  // 打診：そろう前は 0、そろったら 1 回、閉じたあとも 1 回
  const offer = until(U.create({ seed: 4 }), 'offer');
  assert.ok(Math.abs(extra(offer)) < 1e-9);
  const full = U.apply(offer, { type: 'autoOffer' }).state;
  assert.ok(Math.abs(extra(full) - t.noticeHold) < 1e-9);
  const closed = U.apply(full, { type: 'proceed' }).state;
  assert.ok(Math.abs(extra(closed) - t.noticeHold) < 1e-9);
  // 本番：最後の1組の前は打診の1回だけ、全員のあとは2回
  let show = until(closed, 'show');
  while (show.show.index < show.show.total - 1) show = U.apply(show, { type: 'perform' }).state;
  const cutsBefore = show.cutTimes || 0;
  assert.ok(Math.abs(extra(show) - (1 + cutsBefore) * t.noticeHold) < 1e-9);
  const done = U.apply(show, { type: 'perform' }).state;
  assert.ok(Math.abs(extra(done) - (2 + cutsBefore) * t.noticeHold) < 1e-9);
  const result = U.apply(done, { type: 'proceed' }).state;
  assert.ok(Math.abs(extra(result) - (2 + cutsBefore) * t.noticeHold) < 1e-9);
  // ケチ進行：0を割っているあいだは数えない、戻ったら1回
  for (const c of CUTS.slice(0, 4)) {
    const base = extra(c);
    const back = U.apply(c, { type: 'autoCut' }).state;
    assert.ok(Math.abs(extra(back) - base - t.noticeHold) < 1e-9);
    const out = U.apply(back, { type: 'proceed' }).state;
    assert.ok(Math.abs(extra(out) - base - t.noticeHold) < 1e-9);
  }
});

// ---------------------------------------------------------------------------
// (4) 純粋
// ---------------------------------------------------------------------------

test('(4) view・actions は state を変えず、同じ state で2回呼んで同じ（notice・autoCut）', () => {
  const states = CUTS.slice(0, 4).flatMap((c) => [c, U.apply(c, { type: 'autoCut' }).state]);
  const offer = until(U.create({ seed: 2 }), 'offer');
  states.push(offer, U.apply(offer, { type: 'autoOffer' }).state);
  for (const s of states) {
    const json = JSON.stringify(s);
    assert.deepEqual(plain(U.view(s)), plain(U.view(s)));
    assert.deepEqual(plain(U.actions(s)), plain(U.actions(s)));
    assert.equal(U.yearSeconds(s), U.yearSeconds(s));
    assert.equal(JSON.stringify(s), json);
  }
});
