// 作戦（T-729。企画書16.10「作戦（手堅く・おすすめ・一発狙い）。どれも指名と約束を守り、世代の穴を空けない」、D-090・D-091、docs/api.md 12.11「作戦」、
// docs/backlog.md「T-729 の完了条件」5・6）。操作 pickTactic は candidates-t716.test.mjs の (3)、予算の少ない年は booking-t703.test.mjs の (6) が見る。
// 札の組の全部を、エンジンの式を使わずに config と state から作り直して確かめる。見込みの比べ（(3)）だけは board を使う

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { plain } = require('../helpers/spring-rows.js');
const { canKeep } = require('../helpers/autumn-rows.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const F = config.forecast;
const C = config.booking;
const NEED = config.cast.perTeam * 2;
const r1 = (v) => Math.round(v * 10) / 10 + 0;
const sum = (list) => list.reduce((a, x) => a + x, 0);
const combos = (list, n) => (n === 0 ? [[]] : list.flatMap((x, i) => combos(list.slice(i + 1), n - 1).map((c) => [x].concat(c))));

// 主ボタンだけで進めた 1〜3年目の、出演交渉を開いた state（seed の範囲）
function* openings(from, to, years = 3) {
  for (let seed = from; seed <= to; seed += 1) {
    let s = U.create({ seed });
    while (s.phase !== 'ending') {
      if (s.phase === 'result' && s.year === years) break;
      if (s.phase === 'booking' && s.booking.stage === 'pick') yield { s, label: `seed ${seed} ${s.year}年目` };
      s = U.apply(s, U.actions(s)[0]).state;
    }
  }
}

// 作戦の決まりを、view の数だけで見るための下ごしらえ
function tableOf(s) {
  const v = U.view(s);
  const byId = Object.fromEntries(v.singers.map((x) => [x.id, x]));
  const cards = v.booking.rows.map((r) => ({ key: r.key, take: r.take, cards: r.cards.map((c) => Object.assign({ x: byId[c.singerId] }, c)) }));
  const demands = v.policy.binds.filter((b) => b.key === 'castCount');
  const fits = (b, x) => (!b.genres.length || b.genres.includes(x.genre)) && (!b.tiers.length || b.tiers.includes(x.tier));
  // 選んだ歌手 ids で、出演の要求を果たせる会社の数（秋に、残りの席と選んでいない歌手で。2社とも無理なら1社）
  const kept = (ids) => {
    const lacks = demands.map((b) => Math.max(0, b.value - ids.filter((id) => fits(b, byId[id])).length));
    const pool = v.singers.filter((x) => !ids.includes(x.id));
    const can = (ks) => canKeep(ks.map((k) => ({ lack: lacks[k], fits: (x) => fits(demands[k], x) })), pool, NEED - ids.length);
    const short = demands.map((b, k) => k).filter((k) => lacks[k] > 0);
    return demands.length - short.length + (can(short) ? short.length : short.some((k) => can([k])) ? 1 : 0);
  };
  const cost = (ids) => r1(sum(cards.flatMap((r) => r.cards).filter((c) => ids.includes(c.singerId)).map((c) => c.cost)));
  const holes = (ids) => {
    const line = (config.show.shortfall.need * Math.max(6, ids.length)) / NEED;
    return config.generations.filter((g, k) => sum(ids.map((id) => byId[id].reach[k])) < line * F.half).length;
  };
  return { v, cards, kept, cost, holes, demands };
}

test('(1) 3つの作戦とも：指名の歌手が求められた枠に入り、果たせる約束を果たし、残りを超えない。世代の穴を空けない組が選べる年は × が 0（seed 1〜300 × 1〜3年目）', () => {
  const seen = { years: 0, nominees: 0, demands: 0, tight: 0, holes: 0 };
  for (const { s, label } of openings(1, 300)) {
    const t = tableOf(s);
    assert.deepEqual(plain(s.booking.tactics.map((x) => x.key)), ['safe', 'rec', 'big']);
    seen.years += 1;
    let clear = null; // × のない組が選べるか（選んだ組に × があった年だけ、総当たりで見る）
    for (const x of s.booking.tactics) {
      const at = `${label} ${x.key}`;
      assert.deepEqual(Object.keys(x.picks), C.rows.map((r) => r.key));
      const ids = Object.values(plain(x.picks)).flat();
      for (const r of t.cards) {
        assert.equal(x.picks[r.key].length, r.take, `${at} ${r.key}：予算が足りるのに空けている`);
        for (const id of x.picks[r.key]) assert.ok(r.cards.some((c) => c.singerId === id), at);
        for (const c of r.cards) if (c.nominatedBy) assert.ok(x.picks[r.key].includes(c.singerId), `${at}：指名の ${c.singerId}`);
      }
      const after = U.view(U.apply(s, { type: 'pickTactic', tactic: x.key }).state).booking;
      assert.deepEqual([plain(after.breaks), after.leftAfter >= 0, after.demands.every((d) => d.ok)], [[], true, true], at);
      assert.equal(t.kept(ids), t.demands.length, at);
      seen.demands += t.demands.length;
      if (t.holes(ids)) {
        seen.holes += 1;
        if (clear === null) {
          clear = t.cards
            .map((r) => combos(r.cards, r.take).filter((c) => r.cards.every((y) => !y.nominatedBy || c.includes(y))).map((c) => c.map((y) => y.singerId)))
            .reduce((out, ways) => out.flatMap((a) => ways.map((b) => a.concat(b))), [[]])
            .some((q) => t.cost(q) <= t.v.budget.left && t.kept(q) === t.demands.length && t.holes(q) === 0);
        }
        assert.ok(!clear, `${at}：× のない組があるのに選んでいない`);
      }
    }
    seen.nominees += t.cards.flatMap((r) => r.cards).filter((c) => c.nominatedBy).length;
  }
  assert.ok(seen.years > 700 && seen.nominees > 700 && seen.demands > 1500, JSON.stringify(seen));
});

test('(2) 開いたときに「おすすめ」が選ばれている。乱数を引かず、同じ state なら同じ組。閉じるまで変わらない', () => {
  for (const { s, label } of openings(1, 25, 2)) {
    const rec = s.booking.tactics.find((x) => x.key === 'rec');
    for (const r of s.booking.rows) assert.deepEqual(plain(r.picks), plain(rec.picks[r.key]), label);
    const v = U.view(s).booking;
    assert.deepEqual(plain(v.tactics.map((x) => [x.key, x.label])), F.tactics.map((x) => [x.key, x.label]));
    assert.ok(v.tactics.find((x) => x.key === 'rec').on);
    assert.deepEqual(plain(v.recommended.picks), plain(rec.picks));
    const json = JSON.stringify(s);
    assert.deepEqual(plain(Dopa.forecast.tactics(s)), plain(s.booking.tactics));
    assert.equal(JSON.stringify(s), json);
    assert.deepEqual(plain(U.apply(s, { type: 'proceed' }).state.booking.tactics), plain(s.booking.tactics));
  }
});

test('(3) board で数えて：おすすめの見込みは3つの中でいちばん高いか3ポイント以内の年が 80% 以上、一発狙いの最高はいちばん高いか 0.1 以内の年が 90% 以上。手堅くは全部はずれのときに強い', () => {
  const seen = { years: 0, rec: 0, big: 0, safe: 0 };
  for (const { s } of openings(1, 90)) {
    const b = Object.fromEntries(s.booking.tactics.map((x) => [x.key, U.board(U.apply(s, { type: 'pickTactic', tactic: x.key }).state)]));
    const top = (key) => Math.max(...Object.values(b).map((x) => x[key]));
    seen.years += 1;
    if (b.rec.chance >= top('chance') - 3) seen.rec += 1;
    if (b.big.high >= top('high') - 0.1 - 1e-9) seen.big += 1;
    if (b.safe.low >= top('low') - 0.1 - 1e-9) seen.safe += 1;
  }
  assert.ok(seen.years > 220 && seen.rec >= seen.years * 0.8 && seen.big >= seen.years * 0.9 && seen.safe >= seen.years * 0.7, JSON.stringify(seen));
});

test('(4) 一発狙いは、全部はずれたときに目標を bigLoss より大きく下回る組を避ける（ほかに組があるとき）。おすすめより最高が低くならない', () => {
  // bigLoss を小さくすると、最高より「はずれても大きく下がらない」ことを先に見る
  const strict = loadEngine();
  strict.config.forecast.bigLoss = 0;
  let changed = 0;
  let years = 0;
  for (const { s } of openings(1, 40, 1)) {
    const high = (tactics, key) => U.board(Object.assign({}, s, { booking: Object.assign({}, s.booking, { rows: s.booking.rows.map((r) => Object.assign({}, r, { picks: tactics.find((x) => x.key === key).picks[r.key] })) }) }));
    const [a, b] = [high(s.booking.tactics, 'big'), high(strict.forecast.tactics(s), 'big')];
    assert.ok(a.high >= b.high - 0.3, `${a.high} ${b.high}`);
    if (b.low > a.low + 0.1) changed += 1;
    years += 1;
  }
  assert.ok(changed >= 5, `${changed}/${years}`);
});
