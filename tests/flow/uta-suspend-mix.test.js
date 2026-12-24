'use strict';
// 企画書16.5・16.7：引退宣言・活動自粛・今年の話題・取り消しが重なる組み合わせ（持ち主：qa。回439。期待の決め方は uta-suspend.test.js の頭の注）。
// 回448：並べて回すと縮むように、3つのファイルに分けた（uta-suspend・uta-suspend-mix・uta-suspend-min。seed の範囲・回数・しきい値は同じ。道具は uta-suspend-driver.js）。

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./uta-m7-driver.js');
const P = require('./uta-pick-driver.js');
const { suspendedIds, playYear } = require('./uta-suspend-driver.js');

const { D, load, scaffold, apply, reach, isRejected } = M;

test('組み合わせ：引退を宣言した歌手の活動自粛。ラストステージはなくなり、歌わず、特別な上乗せ・無理な演出でも頼み直せず、次の年には引退している。うわさの歌手が先に活動自粛になったら宣言しない', () => {
  // 足場：活動自粛を必ず起こす。半分の回は打診のあと（9月6日から）に起こして、宣言したあとの出場者にも当てる
  const early = load(scaffold.quiet, scaffold.keepGoing, scaffold.allAnnounce, scaffold.alwaysComes, scaffold.alwaysSuspend);
  const late = load(scaffold.quiet, scaffold.keepGoing, scaffold.allAnnounce, scaffold.alwaysComes, scaffold.alwaysSuspend, (c) => { c.trouble.suspension.from = { month: 9, day: 6 }; });
  const seen = { announcedThenSuspended: 0, hintedSuspendedFirst: 0, after: 0, next: 0 };
  for (let seed = 1; seed <= 300; seed += 1) {
    const x = seed % 2 ? early : late;
    let s = M.yearStart(x.E, seed, 2);
    if (!s) continue;
    const hinted = new Set(x.E.view(s).singers.filter((q) => q.farewellHint).map((q) => q.id));
    s = reach(x.E, s, 'booking');
    s = M.bookHinted(x.E, s, seed);
    const announced = new Set();
    let target = null;
    const got = playYear(x, apply(x.E, s, { type: 'proceed' }).state, D.mulberry32(seed), (e, before, r) => {
      // 打診のあとの活動自粛は、手当て（詰める・代役）を決めたところで出場者から外れる
      if (e.type === 'troubleResolved' && e.singerId === target) assert.equal(M.singerOf(x.E, r.state, e.singerId).lastStage, false, `seed ${seed}：手当てのあともラストステージ`);
      if (e.type === 'retireAnnounced') {
        assert.ok(!target || target !== e.singerId, `seed ${seed}：活動自粛のあとに宣言した`);
        announced.add(e.singerId);
      }
      if (e.type !== 'suspended') return;
      target = e.singerId;
      const q = M.singerOf(x.E, r.state, e.singerId);
      if (e.before) assert.equal(q.lastStage, false, `seed ${seed}：活動自粛なのにラストステージ`);
      else seen.after += 1;
      if (announced.has(e.singerId)) {
        seen.announcedThenSuspended += 1;
        if (r.state.phase === 'year') {
          assert.equal(q.booked, null);
          assert.ok(!x.E.actions(r.state).some((a) => a.singerId === e.singerId));
        }
      } else if (hinted.has(e.singerId)) seen.hintedSuspendedFirst += 1;
    });
    if (!target || !hinted.has(target)) continue;
    assert.ok(!got.sung.has(target), `seed ${seed}：活動自粛の歌手が歌った`);
    const q = M.singerOf(x.E, got.state, target);
    assert.equal(q.lastStage, false);
    for (const { e, after } of got.events) {
      if (e.type !== 'eventOpened' || e.key !== 'offer') continue;
      if (!suspendedIds(x.E, after).includes(target)) continue;
      // 16.8：打診の札にないか、「断られた」の札（頼めない）
      const card = P.offerCard(x.E, after, target);
      if (card) {
        assert.equal(card.state, 'declined', `seed ${seed}`);
        assert.equal(card.farewellStage, null, `seed ${seed}：無理な演出で頼み直せる`);
      }
      for (const a of [{ type: 'offer', singerId: target, fee: 'farewell' }, { type: 'offerFarewellStage', singerId: target }]) assert.ok(isRejected(x.E.apply(after, a)), `seed ${seed}：${a.type} が通った`);
    }
    if (!x.E.actions(got.state).some((a) => a.type === 'nextYear')) continue;
    const next = apply(x.E, got.state, { type: 'nextYear' }).state;
    assert.equal(M.singerOf(x.E, next, target), undefined, `seed ${seed}：引退していない`);
    seen.next += 1;
  }
  assert.ok(seen.announcedThenSuspended >= 15 && seen.hintedSuspendedFirst >= 15 && seen.after >= 1 && seen.next >= 30, JSON.stringify(seen));
});

test('組み合わせ：今年の話題の歌手の活動自粛。上乗せは残らず（代役にも付かない）、本番の理由の行にも名前が出ない', () => {
  const early = load(scaffold.quiet, scaffold.manySurges, scaffold.alwaysSuspend);
  const late = load(scaffold.quiet, scaffold.manySurges, scaffold.alwaysSuspend, (c) => { c.trouble.suspension.from = { month: 9, day: 6 }; }); // 足場：打診のあと（代役が立つ）
  let n = 0;
  let sub = 0;
  for (let seed = 1; seed <= 300; seed += 1) {
    const x = seed % 2 ? early : late;
    let target = null;
    let subId = null;
    let subSurgedBefore = false;
    let extrasChecked = false;
    playYear(x, x.E.create({ seed }), D.mulberry32(seed), (e, before, r) => {
      if (e.type === 'suspended' && M.singerOf(x.E, before, e.singerId).surged) target = M.singerOf(x.E, before, e.singerId);
      if (e.type === 'troubleResolved' && target && e.singerId === target.id && e.subId) {
        subId = e.subId;
        subSurgedBefore = M.singerOf(x.E, before, e.subId).surged;
      }
      if (e.type === 'showStarted' && target) {
        const v = x.E.view(r.state).show;
        assert.ok(!v.extras.some((t) => t.includes(target.name)), `seed ${seed}：理由の行に活動自粛の歌手 ${v.extras.join('／')}`);
        assert.ok(!v.slots.some((q) => q.singerId === target.id), `seed ${seed}：曲順に残った`);
        extrasChecked = true;
      }
      if (e.type === 'performed' && target) {
        assert.notEqual(e.singerId, target.id);
        if (e.singerId === subId && !subSurgedBefore && !e.surged) { assert.equal(e.surgedBoost, 0); sub += 1; }
      }
    });
    if (target) { assert.ok(extrasChecked, `seed ${seed}`); n += 1; }
  }
  assert.ok(n >= 25 && sub >= 3, `今年の話題の歌手の活動自粛 ${n}・代役が歌った ${sub}`);
});

test('組み合わせ：取り消した歌手には活動自粛もラストステージも起きず、その年は歌わない。宣言した歌手の声がけを取り消すとラストステージでなくなり、頼み直せない', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing, scaffold.allAnnounce, scaffold.alwaysComes, scaffold.alwaysSuspend, (c) => { c.trouble.suspension.from = { month: 9, day: 6 }; }); // 足場：取り消しのあと（打診のあと）に起こす
  let released = 0;
  let farewell = 0;
  for (let seed = 1; seed <= 200; seed += 1) {
    let s = M.yearStart(x.E, seed, 2);
    if (!s) continue;
    s = reach(x.E, s, 'booking');
    s = M.bookHinted(x.E, s, seed);
    s = apply(x.E, s, { type: 'proceed' }).state;
    s = reach(x.E, s, 'offer');
    const v = x.E.view(s);
    const rel = x.E.actions(s).filter((a) => a.type === 'releaseBooking').map((a) => a.singerId);
    const target = rel.find((id) => v.singers.find((q) => q.id === id).retiring) || rel[seed % Math.max(rel.length, 1)];
    if (!target) continue;
    const was = v.singers.find((q) => q.id === target);
    s = apply(x.E, s, { type: 'releaseBooking', singerId: target }).state;
    released += 1;
    const now = M.singerOf(x.E, s, target);
    assert.equal(now.lastStage, false, `seed ${seed}：取り消したのにラストステージ`);
    const card = P.offerCard(x.E, s, target);
    if (card) {
      assert.equal(card.state, 'declined');
      assert.equal(card.farewellStage, null);
    }
    for (const a of [{ type: 'offer', singerId: target, fee: 'farewell' }, { type: 'offerFarewellStage', singerId: target }]) assert.ok(isRejected(x.E.apply(s, a)), `seed ${seed}：取り消した歌手に ${a.type}`);
    if (was.retiring) farewell += 1;
    const got = playYear(x, s, D.mulberry32(seed), (e) => {
      if (e.type === 'suspended') assert.notEqual(e.singerId, target, `seed ${seed}：取り消した歌手が活動自粛`);
    });
    assert.ok(!got.sung.has(target), `seed ${seed}：取り消した歌手が歌った`);
    assert.equal(M.singerOf(x.E, got.state, target).lastStage, false);
  }
  assert.ok(released >= 100 && farewell >= 40, `取り消し ${released}（うち引退を宣言した歌手 ${farewell}）`);
});
