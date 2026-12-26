// view の書き足し（M3。T-301）のテスト。docs/api.md 7節「view の書き足し（M3。T-301）」、docs/backlog.md「T-301 の完了条件」。
// (m1) show.toriIndex・ootoriIndex（宿題 H-039 の (1)）：view.order と同じ数で、show.slots の最後の2組（出場者がそろった年＝perTeam × 2 組・降板で1組少ない年・2人降板で2組少ない年。T-602 から 8・7・6組、前は 12・11・10組）。
// (m2) plan.hosts[].leftAfter・plan.leftAfter（宿題 H-034 の (2)）：実際にその司会で proceed したあとの budget.left と同じ（払えない司会も）。
// 宿題 H-032：1年に2人降板した年の singer.dropped（2人とも true、ほかは false。droppedIds を最後の1人だけにすると落ちる形）。
// C6（view を何度呼んでも state とあとの結果が変わらない）を、足した項目について見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noPreselect } = require('../helpers/engine.js');
const { offerPlan } = require('../helpers/plan.js'); // T-721（企画書16.9）

const Dopa = loadEngine();
const U = Dopa.engine;
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10) / 10 + 0; // お金は 0.1億円で丸める（config.money.decimals）
const CAST = Dopa.config.cast.perTeam * 2; // 出場の組の数（T-602 から8。前は12）

// 確率などを書き換えた別のエンジン（このテストの中だけ。本物の config は変えない）
function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
function noNews(c) {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
}
function noTrouble(c) {
  c.trouble.light.prob = 0;
  c.trouble.heavy.dayCap = 0;
  c.trouble.suspension.rate = 0; // T-706：活動自粛も止める
}
// 重いトラブル（降板）が毎日必ず起きる（1年に max 回まで）。軽いトラブルは止める
function heavy(max) {
  return (c) => {
    c.trouble.light.prob = 0;
    Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 1, maxPerYear: max });
  };
}

const QUIET = engineWith((c) => {
  noNews(c);
  noTrouble(c);
});
const HEAVY1 = engineWith((c) => {
  noNews(c);
  heavy(1)(c);
});
const HEAVY2 = engineWith((c) => {
  noNews(c);
  heavy(2)(c);
});

// 方針（policy(state, acts) → action）で、stop(state) が true になるか年が変わるまで進める
function play(E, state, { policy, stop, steps = 5000 } = {}) {
  let s = state;
  const year = s.year;
  for (let i = 0; i < steps && s.year === year; i += 1) {
    if (stop && stop(s)) return s;
    const acts = E.actions(s);
    if (!acts.length) break;
    const a = policy ? policy(s, acts) : acts[0];
    s = E.apply(s, a).state;
  }
  return s;
}

// トラブルの起きないエンジンで打診を閉じたあとまで進め、毎日必ず起きるエンジンで1歩進めて降板を開く
function openTrouble(D, seed) {
  const s = play(QUIET.engine, QUIET.engine.create({ seed }), { stop: (x) => x.done.includes('offer') && x.phase === 'year' });
  assert.equal(s.phase, 'year');
  const r = D.engine.apply(s, { type: 'advance' });
  assert.equal(r.state.phase, 'trouble');
  return r.state;
}

// 予算会議を閉じたあとの残りを動かす（予算会議の額を書き換える）
function addMeeting(s, diff) {
  return Object.assign({}, s, { money: Object.assign({}, s.money, { meeting: r1(s.money.meeting + diff) }) });
}
const leftOf = (E, s) => E.view(s).budget.left;

// ---------------------------------------------------------------------------
// (m1) show.toriIndex・ootoriIndex
// ---------------------------------------------------------------------------

// 曲順の発表（phase order）の state から本番の最後まで、view.show のトリ・大トリを見る。見た本番の組の数を返す
function checkShow(E, orderState, label) {
  assert.equal(orderState.phase, 'order', label);
  const vo = E.view(orderState).order;
  const n = vo.slots.length;
  assert.equal(vo.toriIndex, n - 2, label);
  assert.equal(vo.ootoriIndex, n - 1, label);
  let s = E.apply(orderState, { type: 'proceed' }).state;
  s = play(E, s, { stop: (x) => x.phase === 'show' });
  assert.equal(s.phase, 'show', label);
  let seen = 0;
  for (;;) {
    const vs = E.view(s).show;
    assert.equal(vs.slots.length, n, label);
    assert.equal(vs.total, n, label);
    // view.order と同じ数で、show.slots の最後の2組
    assert.equal(vs.toriIndex, vo.toriIndex, label);
    assert.equal(vs.ootoriIndex, vo.ootoriIndex, label);
    assert.equal(vs.toriIndex, vs.slots.length - 2, label);
    assert.equal(vs.ootoriIndex, vs.slots.length - 1, label);
    // 同じ関数（Dopa.show.toriIndex・ootoriIndex）から出る
    assert.equal(vs.toriIndex, Dopa.show.toriIndex(n), label);
    assert.equal(vs.ootoriIndex, Dopa.show.ootoriIndex(n), label);
    // トリ・大トリの歌手は、曲順の発表のときの最後の2組と同じ歌手（曲順は本番で動かない）
    assert.equal(vs.slots[vs.toriIndex].singerId, vo.slots[vo.toriIndex].singerId, label);
    assert.equal(vs.slots[vs.ootoriIndex].singerId, vo.slots[vo.ootoriIndex].singerId, label);
    seen += 1;
    if (vs.done) break;
    s = E.apply(s, { type: 'perform' }).state;
  }
  assert.equal(seen, n + 1, label); // 歌う前・1組ごと・最後（done）で n + 1 回見た
  return n;
}

test('(m1) show.toriIndex・ootoriIndex：出場者がそろった年（perTeam × 2 組。T-602 から8組、前は12組）は view.order と同じ n − 2・n − 1 で、show.slots の最後の2組（本番の始めから done まで変わらない）', () => {
  for (const seed of [1, 2, 3, 4, 5]) {
    const s = play(QUIET.engine, QUIET.engine.create({ seed }), { stop: (x) => x.phase === 'order' });
    const n = checkShow(QUIET.engine, s, `seed ${seed}`);
    assert.equal(n, CAST);
  }
  // 本物の config（トラブル・ニュースあり）でも
  let checked = 0;
  for (const seed of [6, 7, 8, 9, 10, 11]) {
    const s = play(U, U.create({ seed }), { stop: (x) => x.phase === 'order' });
    if (s.phase !== 'order') continue;
    // T-602（15.1。顔ぶれと出場の数が変わり、シード7・10 は曲順の発表のあと本番の前に降板する）：その年は、曲順の発表と本番で組の数が違う
    // （checkShow は同じ数を見る）ので数えない（その年の決まりは下の降板のテストが見る）
    const atShow = play(U, U.apply(s, { type: 'proceed' }).state, { stop: (x) => x.phase === 'show' || x.phase === 'trouble' });
    if (atShow.phase !== 'show') continue;
    checkShow(U, s, `seed ${seed}（本物の config）`);
    checked += 1;
  }
  assert.ok(checked >= 3, `本物の config で見た年は ${checked}`);
});

test('(m1) show.toriIndex・ootoriIndex：降板で1組少なくなった年（shrink。T-602 から7組、前は11組）と、2人降板で2組少なくなった年（6組、前は10組）も、view.order と同じで show.slots の最後の2組', () => {
  const counts = new Set();
  for (const seed of [1, 2, 3, 4]) {
    // 1人降板して詰める → perTeam × 2 − 1 組
    const s1 = HEAVY1.engine.apply(openTrouble(HEAVY1, seed), { type: 'shrink' }).state;
    const o1 = play(QUIET.engine, s1, { stop: (x) => x.phase === 'order' });
    counts.add(checkShow(QUIET.engine, o1, `seed ${seed} ${CAST - 1}組`));
    // 2人降板して2回とも詰める → perTeam × 2 − 2 組
    let s2 = HEAVY2.engine.apply(openTrouble(HEAVY2, seed), { type: 'shrink' }).state;
    assert.equal(s2.phase, 'year');
    s2 = HEAVY2.engine.apply(s2, { type: 'advance' }).state;
    assert.equal(s2.phase, 'trouble');
    s2 = HEAVY2.engine.apply(s2, { type: 'shrink' }).state;
    const o2 = play(QUIET.engine, s2, { stop: (x) => x.phase === 'order' });
    counts.add(checkShow(QUIET.engine, o2, `seed ${seed} ${CAST - 2}組`));
  }
  assert.deepEqual([...counts].sort((a, b) => a - b), [CAST - 2, CAST - 1]);
});

test('(m1) phase show でないときの view.show は null のまま（toriIndex・ootoriIndex は view.show の中だけ）', () => {
  const s = play(QUIET.engine, QUIET.engine.create({ seed: 3 }), { stop: (x) => x.phase === 'order' });
  assert.equal(QUIET.engine.view(s).show, null);
});

// ---------------------------------------------------------------------------
// (m2) plan.hosts[].leftAfter・plan.leftAfter
// ---------------------------------------------------------------------------

// 企画会議（phase plan）を開いたところ
function toPlan(E, seed) {
  const s = play(E, E.create({ seed }), { stop: (x) => x.phase === 'plan' });
  assert.equal(s.phase, 'plan');
  return s;
}
const THEME = Dopa.config.plan.themes[0].id;

// テーマを選んだうえで、その司会を draft に入れて proceed したあとの state。
// 払えない司会（canPick false）は pickHost が受け付けないので、draft に直に入れる（proceed の計算だけを見るため）
function proceedWith(E, s, hostId, canPick) {
  let t = E.apply(s, { type: 'pickTheme', theme: THEME }).state;
  if (canPick) {
    const r = E.apply(t, { type: 'pickHost', host: hostId });
    assert.ok(!r.events.some((e) => e.type === 'rejected'), `pickHost ${hostId}`);
    t = r.state;
  } else {
    t = Object.assign({}, t, { draft: Object.assign({}, t.draft, { host: hostId }) });
  }
  return E.apply(t, { type: 'proceed' }).state;
}

test('(m2) plan.hosts[].leftAfter：その司会で proceed したあとの budget.left と同じ（払えない司会も。0 を割れば proceed で cut に入る）', () => {
  let unpayable = 0;
  let payable = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const base = toPlan(QUIET.engine, seed);
    const left0 = leftOf(QUIET.engine, base);
    // 残りをそのまま・いちばん高い司会の代金より少し少なく・0・マイナスにして、払えない司会を作る
    const costs = Dopa.config.plan.hosts.filter((h) => base.air.hosts.includes(h.id)).map((h) => h.cost); // T-721：今年の3人
    for (const diff of [0, Math.max(...costs) - 0.1 - left0, -left0, -left0 - 1]) {
      const s = addMeeting(base, diff);
      const v = QUIET.engine.view(s).plan;
      assert.equal(v.hosts.length, 3);
      for (const h of v.hosts) {
        assert.equal(typeof h.leftAfter, 'number');
        assert.equal(h.leftAfter, r1(leftOf(QUIET.engine, s) - h.cost), `seed ${seed} ${h.id}`); // いまの残り − 司会の代金
        const after = proceedWith(QUIET.engine, s, h.id, h.canPick);
        assert.equal(leftOf(QUIET.engine, after), h.leftAfter, `seed ${seed} diff ${diff} ${h.id}`);
        assert.equal(after.phase, h.leftAfter < 0 ? 'cut' : 'year');
        if (h.canPick) payable += 1;
        else unpayable += 1;
      }
    }
  }
  assert.ok(unpayable >= 10, `払えない司会は ${unpayable} 通り`);
  assert.ok(payable >= 10, `払える司会は ${payable} 通り`);
});

// T-606（企画書15.3。docs/api.md 11.3 (r1')）：企画会議はおすすめの司会を選んだ状態で開くので、「司会を選んでいない」は
// おすすめを選ばずに開くエンジン（Q0）で見る（前の期待：QUIET で開いた直後が null）。QUIET で開いた直後は、おすすめの司会の leftAfter
const Q0 = engineWith((c) => {
  noNews(c);
  noTrouble(c);
  noPreselect(c);
});
test('(m2) plan.leftAfter：司会を選んでいなければ null、選べばその司会の leftAfter。テーマや選んだ司会で hosts[].leftAfter は変わらない', () => {
  for (const seed of [1, 2, 3]) {
    const open = toPlan(QUIET.engine, seed);
    const vo = QUIET.engine.view(open).plan;
    assert.equal(vo.leftAfter, vo.hosts.find((h) => h.id === vo.recommended.host).leftAfter, 'T-606：開いた直後はおすすめの司会の leftAfter');
  }
  const E = Q0.engine;
  for (const seed of [1, 2, 3]) {
    const s = toPlan(E, seed);
    const v0 = E.view(s).plan;
    assert.equal(v0.leftAfter, null);
    const byId = Object.fromEntries(v0.hosts.map((h) => [h.id, h.leftAfter]));
    const withTheme = E.apply(s, { type: 'pickTheme', theme: THEME }).state;
    assert.equal(E.view(withTheme).plan.leftAfter, null, 'テーマだけ選んでも null');
    for (const h of v0.hosts.filter((x) => x.canPick)) {
      for (const t of [s, withTheme]) {
        const p = E.apply(t, { type: 'pickHost', host: h.id }).state;
        const v = E.view(p).plan;
        assert.equal(v.leftAfter, byId[h.id], `seed ${seed} ${h.id}`);
        assert.equal(v.leftAfter, v.hosts.find((x) => x.picked).leftAfter);
        assert.deepEqual(plain(Object.fromEntries(v.hosts.map((x) => [x.id, x.leftAfter]))), plain(byId));
      }
    }
  }
});

test('(m2) phase plan でないときの view.plan は null のまま', () => {
  const s = play(QUIET.engine, QUIET.engine.create({ seed: 2 }), { stop: (x) => x.done.includes('plan') && x.phase === 'year' });
  assert.equal(QUIET.engine.view(s).plan, null);
});

// ---------------------------------------------------------------------------
// 宿題 H-032：1年に2人降板した年の singer.dropped
// ---------------------------------------------------------------------------

test('(H-032) singer.dropped：1年に2人降板した年は、2人とも true で cast は false。ほかの歌手（代役を含む）は false。年の終わりまで変わらない', () => {
  const E = HEAVY2.engine;
  let seen = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    for (const first of ['shrink', 'substitute']) {
      for (const second of ['shrink', 'substitute']) {
        const s1 = openTrouble(HEAVY2, seed);
        const out1 = s1.trouble.singerId;
        const a1 = first === 'shrink' ? { type: 'shrink' } : E.actions(s1).find((a) => a.type === 'substitute');
        if (!a1) continue;
        const r1s = E.apply(s1, a1).state;
        if (r1s.phase !== 'year') continue; // 代役で残りが0を割ればケチ進行に入る（この組み合わせは見ない）
        // 1人目のあと：1人目だけ true
        assert.deepEqual(plain(E.view(r1s).singers.filter((x) => x.dropped).map((x) => x.id)), [out1]);
        const s2 = E.apply(r1s, { type: 'advance' }).state;
        assert.equal(s2.phase, 'trouble', `seed ${seed} 2人目の降板が開く`);
        const out2 = s2.trouble.singerId;
        assert.notEqual(out2, out1);
        // 手当ての前は2人目はまだ false・cast true
        const v2 = E.view(s2);
        assert.equal(v2.singers.find((x) => x.id === out2).dropped, false);
        assert.equal(v2.singers.find((x) => x.id === out2).cast, true);
        const a2 = second === 'shrink' ? { type: 'shrink' } : E.actions(s2).find((a) => a.type === 'substitute');
        if (!a2) continue;
        const done = E.apply(s2, a2).state;
        assert.equal(done.dropouts.length, 2);
        const va = E.view(done);
        const ids = plain(va.singers.filter((x) => x.dropped).map((x) => x.id)).sort();
        assert.deepEqual(ids, [out1, out2].sort(), `seed ${seed} ${first}・${second}`);
        for (const x of va.singers) {
          if (x.id === out1 || x.id === out2) {
            assert.equal(x.dropped, true);
            assert.equal(x.cast, false);
            assert.equal(x.team, null);
          } else {
            assert.equal(x.dropped, false, `${x.id} は降板していない`);
          }
        }
        // 代役は、その代役がのちに降板した（2人目の降板が1人目の代役だった）ときのほかは false
        for (const a of [a1, a2]) {
          if (a.type === 'substitute' && a.singerId !== out2) assert.equal(va.singers.find((x) => x.id === a.singerId).dropped, false, '代役は降板していない');
        }
        // 同じ年の後ろの phase（曲順の発表）でも2人とも true のまま
        const later = play(QUIET.engine, done, { stop: (x) => x.phase === 'order' });
        if (later.phase === 'order') {
          const ids2 = plain(QUIET.engine.view(later).singers.filter((x) => x.dropped).map((x) => x.id)).sort();
          assert.deepEqual(ids2, [out1, out2].sort());
        }
        seen += 1;
      }
    }
  }
  assert.ok(seen >= 12, `2人降板の年を見たのは ${seen} 通り`);
});

// ---------------------------------------------------------------------------
// C6：足した項目について、view を何度呼んでも state とあとの結果が変わらない
// ---------------------------------------------------------------------------

test('C6：phase plan・show で view を何度呼んでも state（rng）とあとの結果が変わらない。足した項目は呼ぶたびに同じ', () => {
  const states = [];
  for (const seed of [1, 4]) {
    const p = toPlan(U, seed);
    states.push(p);
    states.push(U.apply(U.apply(p, { type: 'pickTheme', theme: THEME }).state, { type: 'pickHost', host: U.view(p).plan.hosts.find((h) => h.canPick).id }).state);
    const o = play(U, U.create({ seed }), { stop: (x) => x.phase === 'show' });
    if (o.phase === 'show') {
      states.push(o);
      states.push(U.apply(o, { type: 'perform' }).state);
    }
  }
  assert.ok(states.length >= 6);
  for (const s of states) {
    const before = JSON.stringify(s);
    const v1 = U.view(s);
    const v2 = U.view(s);
    assert.equal(JSON.stringify(s), before, 'view が state を書き換えた');
    if (s.phase === 'plan') {
      assert.deepEqual(plain(v1.plan.hosts.map((h) => h.leftAfter)), plain(v2.plan.hosts.map((h) => h.leftAfter)));
      assert.equal(v1.plan.leftAfter, v2.plan.leftAfter);
    } else {
      assert.equal(v1.show.toriIndex, v2.show.toriIndex);
      assert.equal(v1.show.ootoriIndex, v2.show.ootoriIndex);
    }
    // view を呼んだ state と、呼ばない state（JSON で往復した写し）で、同じ操作のあとが同じ
    const fresh = JSON.parse(before);
    const act = U.actions(s)[0];
    assert.deepEqual(plain(U.apply(s, act)), plain(U.apply(fresh, act)));
  }
});
