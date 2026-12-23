'use strict';
// 企画書16.5・16.7・2節（活動自粛。企画書の言葉は「謹慎」。D-074 (b10)・D-075 H3・D-083）から書いたテスト（持ち主：qa。M7 の回439。「T-706 の完了条件」10）。
// 後ろの半分は、引退宣言・活動自粛・今年の話題・取り消し・降板が重なる組み合わせ。
//
// 期待値は企画書の文と PO の決定から決めた。実装の出力は写していない（「1年に1回まで」「打診の前は声がけした歌手、あとは出場者」
// 「声がけ料は戻らない・残りは払わない」「代役の候補3人」「画面の字は活動自粛」）。
// config を読むのは足場（起きる回数を変える・ほかのできごとを止める）だけ。読むのは view と actions と events。state は書き換えない。

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./uta-m7-driver.js');

const { D, plain, r1, byType, load, scaffold, apply, stepAction, reach, isRejected } = M;

const CAST = 8;
const MIN_CAST = 6; // 降板は1年に2回まで（D-083 (1)「6組を割らないため」）
const NG_WORDS = ['謹慎', '不祥事']; // 16.7・D-074 (b10)：歌手の活動自粛の言い方には使わない

const suspendedIds = (Eng, s) => Eng.view(s).singers.filter((q) => q.suspended).map((q) => q.id);

// 1年を、打診はおまかせ・降板は rnd で選んで進め、活動自粛の起きた所を1件ずつ fn に渡す。戻り：年の終わり（result）の state と、歌った歌手
function playYear(x, start, rnd, fn) {
  let s = start;
  const events = [];
  const sung = new Map();
  for (let n = 0; s.phase !== 'result'; n += 1) {
    assert.ok(n < D.STEP_CAP, `結果に着かない（${s.phase}）`);
    let a = stepAction(x.E, s);
    if (s.phase === 'trouble') {
      const acts = x.E.actions(s);
      a = acts[Math.floor(rnd() * acts.length)];
    }
    const r = apply(x.E, s, a);
    for (const e of r.events) {
      events.push({ e, before: s, after: r.state });
      if (e.type === 'performed') sung.set(e.singerId, e);
      if (fn) fn(e, s, r);
    }
    s = r.state;
  }
  return { state: s, events, sung };
}

test('16.5・2節 活動自粛の起きる相手と形：打診の前は声がけした歌手だけに、止めない知らせ（目立つ行）。打診のあとは出場者だけに、降板の画面（代役の候補3人）。字は活動自粛で、1年に1回まで', () => {
  const x = load(scaffold.manySuspend, scaffold.keepGoing);
  const seen = { before: 0, after: 0, booked: 0, invited: 0 };
  for (let seed = 1; seed <= 150; seed += 1) {
    let s = x.E.create({ seed });
    for (let year = 1; year <= 2; year += 1) {
      let count = 0;
      const who = new Set();
      const got = playYear(x, s, D.mulberry32(seed * 7 + year), (e, before, r) => {
        const where = `seed ${seed}・${year}年目`;
        if (e.type !== 'suspended') {
          // 16.5・D-083 (3)：活動自粛になった歌手には、その年の急上昇・勢いの上下・引退宣言が起きない
          if (['momentum', 'surged', 'retireAnnounced'].includes(e.type)) assert.ok(!who.has(e.singerId), `${where}：活動自粛の歌手に ${e.type}`);
          return;
        }
        count += 1;
        who.add(e.singerId);
        const q = M.singerOf(x.E, before, e.singerId);
        const after = M.singerOf(x.E, r.state, e.singerId);
        assert.equal(after.suspended, true, `${where}：view の印`);
        const texts = D.collectStrings(plain([x.E.view(r.state), r.events]), []).filter((t) => t.includes(q.name));
        assert.ok(!texts.some((t) => NG_WORDS.some((w) => t.includes(w))), `${where}：活動自粛の言い方 ${texts.join('／')}`);
        if (e.before) {
          seen.before += 1;
          assert.ok(q.booked, `${where}：声がけしていない歌手が打診の前に活動自粛`);
          assert.notEqual(r.state.phase, 'trouble', `${where}：打診の前に画面で止まった`);
          assert.ok(!r.events.some((z) => z.type === 'eventOpened' && z.key === 'trouble'));
          const lines = byType(r.events, 'fed').flatMap((f) => f.items).filter((i) => i.alert && i.text.includes(q.name) && i.text.includes('活動自粛'));
          assert.equal(lines.length, 1, `${where}：知らせの行`);
        } else {
          seen.after += 1;
          seen[q.booked ? 'booked' : 'invited'] += 1;
          assert.ok(q.cast, `${where}：出場者でない歌手が打診のあとに活動自粛`);
          assert.equal(r.state.phase, 'trouble', `${where}：降板の画面が開かない`);
          const t = x.E.view(r.state).trouble;
          assert.equal(t.singerId, e.singerId);
          assert.equal(t.kindLabel, '活動自粛');
          assert.equal(t.candidates.length, 3, `${where}：代役の候補`);
          assert.equal(new Set(t.candidates.map((c) => c.singerId)).size, 3);
          assert.ok(!t.candidates.some((c) => who.has(c.singerId)), `${where}：活動自粛の歌手が代役の候補`);
          const acts = x.E.actions(r.state);
          assert.ok(acts.some((a) => a.type === 'shrink') && acts.filter((a) => a.type === 'substitute').length === 3, `${where}：手当ての操作`);
        }
      });
      assert.ok(count <= 1, `seed ${seed}・${year}年目：活動自粛が ${count} 回`);
      for (const id of who) assert.ok(!got.sung.has(id), `seed ${seed}・${year}年目：活動自粛の歌手が歌った`);
      if (!x.E.actions(got.state).some((a) => a.type === 'nextYear')) break;
      s = apply(x.E, got.state, { type: 'nextYear' }).state;
    }
  }
  assert.ok(seen.before >= 50 && seen.after >= 50 && seen.booked >= 30 && seen.invited >= 5, JSON.stringify(seen));
});

test('16.5・16.7 活動自粛で出られなくなると、払った声がけ料は戻らず、残りは払わない（打診の前も、発表のあとも）。打診で呼んだ歌手のギャラは戻る。約束を破ったことにはしない（翌年も声がけできる）', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing, (c) => { c.trouble.suspension.rate = 0.3; });
  const seen = { before: 0, afterBooked: 0, afterPaid: 0, invited: 0, nextYear: 0, substitute: 0, shrink: 0 };
  for (let seed = 1; seed <= 500; seed += 1) {
    const rnd = D.mulberry32(seed * 11);
    const hit = [];
    let pendingLines = null;
    const got = playYear(x, x.E.create({ seed }), rnd, (e, before, r) => {
      const where = `seed ${seed}`;
      if (e.type === 'suspended') {
        const q = M.singerOf(x.E, before, e.singerId);
        hit.push({ id: q.id, name: q.name, booked: !!q.booked });
        const l0 = M.linesOf(x.E, before, q.name);
        if (!e.before) { pendingLines = l0; return; }
        const l1 = M.linesOf(x.E, r.state, q.name);
        assert.deepEqual(plain(l1), plain(M.starting(l0, '声がけ料')), `${where}：打診の前の活動自粛のあとの行`);
        assert.equal(l1.length, 1, `${where}：声がけ料の行`);
        const rest = -M.starting(l0, '出演料の残り')[0].value;
        assert.equal(x.E.view(r.state).budget.left, r1(x.E.view(before).budget.left + rest), `${where}：残りの分だけが戻る`);
        assert.equal(M.singerOf(x.E, r.state, q.id).booked, null, `${where}：約束が残った`);
        seen.before += 1;
      } else if (e.type === 'troubleResolved' && hit.length && hit[0].id === e.singerId) {
        const t = hit[0];
        const l1 = M.linesOf(x.E, r.state, t.name);
        if (t.booked) {
          assert.deepEqual(plain(l1), plain(M.starting(pendingLines, '声がけ料')), `${where}：打診のあとの活動自粛のあとの行 ${JSON.stringify(l1)}`);
          assert.equal(l1.length, 1);
          seen.afterBooked += 1;
          if (!M.starting(pendingLines, '出演料の残り')[0].pending) seen.afterPaid += 1;
        } else {
          assert.deepEqual(l1, [], `${where}：打診で呼んだ歌手のギャラが戻らない ${JSON.stringify(l1)}`);
          seen.invited += 1;
        }
        seen[e.choice === 'shrink' ? 'shrink' : 'substitute'] += 1;
      }
    });
    if (!hit.length) continue;
    const t = hit[0];
    const lines = plain(x.E.view(got.state).budget.lines);
    assert.equal(M.starting(lines, '違約金').length + M.starting(lines, '調整費').length, 0, `seed ${seed}：約束を破った扱いの行`);
    assert.ok(!lines.some((l) => l.pending), `seed ${seed}：取り分けた行が残った`);
    if (!x.E.actions(got.state).some((a) => a.type === 'nextYear')) continue;
    const next = reach(x.E, apply(x.E, got.state, { type: 'nextYear' }).state, 'booking');
    const row = x.E.view(next).booking.rows.find((q) => q.singerId === t.id);
    if (!row) continue; // 引退した
    assert.deepEqual([row.canPick, row.reason], [true, null], `seed ${seed}：活動自粛の翌年に声がけできない`);
    assert.equal(M.singerOf(x.E, next, t.id).suspended, false);
    seen.nextYear += 1;
  }
  assert.ok(seen.before >= 40 && seen.afterBooked >= 40 && seen.afterPaid >= 10 && seen.invited >= 5 && seen.nextYear >= 80 && seen.substitute >= 20 && seen.shrink >= 5, JSON.stringify(seen));
});

test('16.5 打診の前に空いた枠は打診で埋まる。活動自粛になった歌手は、その年は打診もできない', () => {
  const x = load(scaffold.quiet, scaffold.alwaysSuspend, (c) => { c.trouble.suspension.to = { month: 9, day: 4 }; }); // 足場：打診の前に必ず起こす
  let n = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = reach(x.E, x.E.create({ seed }), 'offer');
    const gone = suspendedIds(x.E, s);
    assert.equal(gone.length, 1, `seed ${seed}`);
    const row = x.E.view(s).offer.rows.find((r) => r.singerId === gone[0]);
    assert.equal(row.state, 'declined');
    assert.ok(isRejected(x.E.apply(s, { type: 'offer', singerId: gone[0], fee: 'high' })), `seed ${seed}：打診できた`);
    s = apply(x.E, s, { type: 'autoOffer' }).state;
    assert.equal(M.castOf(x.E, s).length, CAST, `seed ${seed}：8組そろわない`);
    assert.ok(!M.castOf(x.E, s).includes(gone[0]));
    n += 1;
  }
  assert.equal(n, 60);
});

test('16.5 「お騒がせ」の持ち味の歌手ほど活動自粛になりやすい（声がけした歌手のうち、活動自粛になる割合）', () => {
  const x = load(scaffold.quiet, (c) => { c.trouble.suspension.rate = 0.15; }); // 足場：回数を増やす
  const by = { scandal: { n: 0, hit: 0 }, other: { n: 0, hit: 0 } };
  for (let seed = 1; seed <= 500; seed += 1) {
    let s = reach(x.E, x.E.create({ seed }), 'booking');
    // お騒がせの歌手を声がけに入れる（いれば）
    const v = x.E.view(s);
    const hot = v.singers.find((q) => q.trait && q.trait.key === 'scandal');
    if (hot && !v.booking.slots.some((q) => q.singerId === hot.id)) s = apply(x.E, s, { type: 'pickBooking', slot: v.booking.slots[0].key, singerId: hot.id }).state;
    const booked = x.E.view(s).booking.slots.filter((q) => q.singerId).map((q) => q.singerId);
    const key = (id) => { const q = M.singerOf(x.E, s, id); return q.trait && q.trait.key === 'scandal' ? 'scandal' : 'other'; };
    const kinds = new Map(booked.map((id) => [id, key(id)]));
    s = apply(x.E, s, { type: 'proceed' }).state;
    // 打診の日まで（この間に当たりうるのは声がけした歌手だけ）
    s = reach(x.E, s, 'offer');
    const gone = new Set(suspendedIds(x.E, s));
    // 1年に1回までなので、当たった年は最初の1人だけを数え、当たらなかった年はみな「ならなかった」
    for (const [id, k] of kinds) { by[k].n += 1; if (gone.has(id)) by[k].hit += 1; }
  }
  const rate = (k) => by[k].hit / by[k].n;
  assert.ok(by.scandal.n >= 200 && by.other.n >= 2000, JSON.stringify(by));
  assert.ok(rate('scandal') > rate('other') * 2, `お騒がせ ${rate('scandal').toFixed(3)}、ほか ${rate('other').toFixed(3)}`);
});

// ---------------------------------------------------------------------------
// 重なる組み合わせ
// ---------------------------------------------------------------------------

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
      const row = x.E.view(after).offer.rows.find((r) => r.singerId === target);
      assert.equal(row.state, 'declined', `seed ${seed}`);
      assert.equal(row.farewellStage, null, `seed ${seed}：無理な演出で頼み直せる`);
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
    const row = x.E.view(s).offer.rows.find((r) => r.singerId === target);
    assert.equal(row.state, 'declined');
    assert.equal(row.farewellStage, null);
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

test('組み合わせ：出場が最少の年でも番組が成り立つ。活動自粛・降板が重なり、引退の歌手がみな来ず、取り消しもして、ランダムに遊んでも、操作がなくならず、打診で8組そろい、本番は6組以上が歌って終わる', (t) => {
  const x = load(scaffold.keepGoing, scaffold.allAnnounce, scaffold.neverComes, scaffold.alwaysSuspend, scaffold.manyTroubles, scaffold.manySurges);
  const sizes = {};
  let shows = 0;
  let suspended = 0;
  let away = 0;
  for (let seed = 1; seed <= 150; seed += 1) {
    let sung = 0;
    D.playOne(x.E, {
      seed: 7000 + seed,
      yearCap: 3,
      maxSteps: D.STEP_CAP_LONG,
      // 降板は半分を「枠を詰める」にして、少ない年を作る
      chooser: (state, actions, rnd) => (state.phase === 'trouble' && rnd() < 0.7 ? actions.find((a) => a.type === 'shrink') : D.pickAction(actions, rnd)),
      onStep({ before, result }) {
        assert.ok(!(result.events.length === 1 && result.events[0].type === 'rejected'), `seed ${seed}：出た操作が断られた`);
        for (const e of result.events) {
          if (e.type === 'suspended') suspended += 1;
          else if (e.type === 'retireAnnounced' && e.away) away += 1;
          else if (e.type === 'eventClosed' && e.key === 'offer') assert.equal(M.castOf(x.E, result.state).length, CAST, `seed ${seed}：打診で8組そろわない`);
          else if (e.type === 'performed') sung += 1;
          else if (e.type === 'showEnded') {
            assert.ok(sung >= MIN_CAST && sung <= CAST, `seed ${seed}・${before.year}年目：歌った組 ${sung}`);
            assert.equal(sung, M.castOf(x.E, result.state).length);
            sizes[sung] = (sizes[sung] || 0) + 1;
            sung = 0;
            shows += 1;
          }
        }
      },
    });
  }
  t.diagnostic(`本番 ${shows}回。歌った組の数 ${JSON.stringify(sizes)}、活動自粛 ${suspended}、引退で来ない ${away}`);
  assert.ok(shows >= 250 && sizes[MIN_CAST] >= 20 && suspended >= 200 && away >= 30, `${shows}・${JSON.stringify(sizes)}・${suspended}・${away}`);
});
