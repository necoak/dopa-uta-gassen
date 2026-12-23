// 代役の候補を性格の違う3人にする（T-521。D-061〜D-063、企画書の「歌手のトラブル」の行、docs/api.md 5節「代役の候補（M5。T-521）」・
// 7節 (o3)、docs/backlog.md「T-521 の完了条件」の 5 の (a)〜(j)）。
// 期待は tests/helpers/substitute.js（5節の文から別に書いた数え方）と、ここで組み立てた state の形から決める。
// state は JSON の素の値なので、降板が開いた state（phase trouble）の歌手の額・人気・ジャンル・届く世代を書き換えて形を作る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { expectedCandidates, strongestGen } = require('../helpers/substitute.js');

const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10) / 10 + 0;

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
// トラブルの起きないエンジンと、重いトラブルが毎日必ず起きるエンジン（1年に1回）
const QUIET = engineWith((c) => {
  noNews(c);
  c.trouble.light.prob = 0;
  c.trouble.heavy.dayCap = 0;
  c.trouble.suspension.rate = 0; // T-706：活動自粛も止める
});
const HEAVY1 = engineWith((c) => {
  noNews(c);
  c.trouble.light.prob = 0;
  Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 1, maxPerYear: 1 });
});
const E = HEAVY1.engine;
const config = structuredClone(HEAVY1.config);
const SUB = config.trouble.substitute;
const RATE = config.offer.fees.find((f) => f.key === SUB.fee).rate;
const LABEL = Object.fromEntries(SUB.kinds.map((k) => [k.key, k.label]).concat([['spare', SUB.spareLabel]]));

// トラブルの起きないエンジンで予定のイベント key を閉じたあとまで進め、重いトラブルのエンジンで1歩進めて降板を開く
function openAfter(key, seed) {
  let s = QUIET.engine.create({ seed });
  for (let i = 0; i < 5000 && !(s.done.includes(key) && s.phase === 'year'); i += 1) s = QUIET.engine.apply(s, QUIET.engine.actions(s)[0]).state;
  assert.equal(s.phase, 'year');
  const r = E.apply(s, { type: 'advance' });
  assert.equal(r.state.phase, 'trouble');
  return r.state;
}

// もと（出場していない・断っていない・今年降板していない歌手）
function poolOf(s) {
  const dropped = (s.dropouts || []).map((d) => d.singerId);
  const cutOut = s.offers.cutOut || []; // T-617（D-069 (1)）：ケチ進行で外した歌手は戻らない
  return s.singers.filter((x) => !s.cast.some((c) => c.id === x.id) && !s.offers.declined.includes(x.id) && !dropped.includes(x.id) && !cutOut.includes(x.id));
}
const outOf = (s) => s.singers.find((x) => x.id === s.trouble.singerId);
const viewCands = (s) => plain(E.view(s).trouble.candidates);
const triples = (s) => viewCands(s).map(({ singerId, fee, kind }) => ({ singerId, fee, kind }));
// いちばん強く届く世代を h にした reach（ほかの世代は低く）
const peakAt = (h) => Array.from({ length: config.generations.length }, (_, g) => (g === h ? 90 : 10));

// Dopa.trouble.candidates の戻り（singer は id だけにした素の値）
function engineCandidates(s) {
  return plain(HEAVY1.trouble.candidates(s).map((c) => ({ singer: { id: c.singer.id }, fee: c.fee, kind: c.kind })));
}

// T-617（企画書15.2a）：最初の顔ぶれが名物歌手になり乱数の順が変わって、seed 5 のもと（頼める歌手）が4人になり、(d) と candidates 5 の形が
// 組めなくなったので、もとが8人の seed 6 にした（足場。見ていることは同じ）
// T-701（企画書16.1）：乱数の順がまた変わったので、6 から順に、もとが8人以上の最初のシードを使う（足場。前の期待：seed 6 に固定）
const BASE = (() => {
  for (let seed = 6; seed < 100; seed += 1) {
    const s = openAfter('offer', seed);
    if (poolOf(s).length >= 8) return s;
  }
  throw new Error('もとが8人以上の降板が見つからない');
})();

test('T-521 (a)(b)(c)(d)：3枠がそろうとき kind は cheap・popular・fill の順で3人は違う人。cheap は額の安い順の先頭、popular はもとでいちばん人気、fill は世代かジャンルが同じ', () => {
  let full = 0;
  for (let seed = 1; seed <= 24; seed += 1) {
    const s = openAfter(seed % 2 ? 'offer' : 'announce', seed);
    const got = triples(s);
    assert.deepEqual(got, expectedCandidates(s, config), `seed ${seed}`);
    if (got.map((c) => c.kind).join() !== 'cheap,popular,fill') continue;
    full += 1;
    assert.equal(new Set(got.map((c) => c.singerId)).size, 3);
    const pool = poolOf(s);
    const fee = (x) => r1(x.fee * RATE);
    const cheapest = Math.min(...pool.map(fee));
    assert.equal(got[0].fee, cheapest, '(b) cheap はいちばん安い額');
    const maxPop = Math.max(...pool.map((x) => x.popularity));
    assert.equal(s.singers.find((x) => x.id === got[1].singerId).popularity, maxPop, '(c) popular はもとでいちばん人気');
    const out = outOf(s);
    const f = s.singers.find((x) => x.id === got[2].singerId);
    const g = strongestGen(out.reach);
    assert.ok(strongestGen(f.reach) === g || f.genre === out.genre, '(d) fill は世代かジャンルが同じ');
    const sameGenLeft = pool.filter((x) => x.id !== got[0].singerId && x.id !== got[1].singerId && strongestGen(x.reach) === g);
    if (sameGenLeft.length) assert.equal(strongestGen(f.reach), g, '(d) 世代が同じ人がいれば、その人が先');
  }
  assert.ok(full >= 5, `3枠がそろった降板 ${full} 回`);
});

test('T-521 (d)：fill は世代が同じ人をジャンルが同じ人より先に、世代とジャンルの両方が同じ人をさらに先に選ぶ', () => {
  const s = structuredClone(BASE);
  const out = outOf(s);
  const g = strongestGen(out.reach);
  const other = (g + 3) % config.generations.length;
  const otherGenre = config.genres.find((x) => x.key !== out.genre).key;
  // もとの人をみな「世代もジャンルも違う」にしてから、2人だけ当てはまる形にする（どちらも cheap・popular にならない高い額・低い人気）
  const pool = poolOf(s);
  for (const x of pool) {
    x.reach = peakAt(other);
    x.genre = otherGenre;
  }
  const [genreOnly, genOnly, both] = pool.slice(-3);
  for (const x of [genreOnly, genOnly, both]) {
    x.fee = 999;
    x.popularity = 1;
  }
  genreOnly.genre = out.genre;
  genOnly.reach = peakAt(g);
  let got = triples(s);
  assert.deepEqual(got, expectedCandidates(s, config));
  assert.equal(got[2].kind, 'fill');
  assert.equal(got[2].singerId, genOnly.id, '世代が同じ人がジャンルだけ同じ人より先');
  both.reach = peakAt(g);
  both.genre = out.genre;
  got = triples(s);
  assert.equal(got[2].singerId, both.id, '世代もジャンルも同じ人がさらに先');
  // 世代が同じ人がいなければ、ジャンルが同じ人
  genOnly.reach = peakAt(other);
  both.reach = peakAt(other);
  both.genre = otherGenre;
  got = triples(s);
  assert.equal(got[2].singerId, genreOnly.id);
  assert.deepEqual(got, expectedCandidates(s, config));
});

test('T-521 (e)：いちばん人気の人がいちばん安い（重なり）と、2枠目は spare（額の安い順の次の人）', () => {
  const s = structuredClone(BASE);
  const pool = poolOf(s);
  const fee = (x) => r1(x.fee * RATE);
  const cheap = pool.slice().sort((a, b) => fee(a) - fee(b) || b.popularity - a.popularity)[0];
  cheap.popularity = 100;
  const got = triples(s);
  assert.deepEqual(got, expectedCandidates(s, config));
  assert.equal(got[0].singerId, cheap.id);
  assert.equal(got[0].kind, 'cheap');
  assert.equal(got[1].kind, 'spare');
  const second = pool.filter((x) => x.id !== cheap.id).sort((a, b) => fee(a) - fee(b) || b.popularity - a.popularity || s.singers.indexOf(a) - s.singers.indexOf(b))[0];
  assert.equal(got[1].singerId, second.id);
  assert.equal(new Set(got.map((c) => c.singerId)).size, got.length);
  const v = E.view(s).trouble.candidates;
  assert.equal(v[1].kindLabel, SUB.spareLabel);
});

test('T-521 (f)：fill に当てはまる人がいない（世代もジャンルも違う）と、3枠目は spare', () => {
  const s = structuredClone(BASE);
  const out = outOf(s);
  const other = (strongestGen(out.reach) + 2) % config.generations.length;
  const otherGenre = config.genres.find((x) => x.key !== out.genre).key;
  for (const x of poolOf(s)) {
    x.reach = peakAt(other);
    x.genre = otherGenre;
  }
  const got = triples(s);
  assert.deepEqual(got.map((c) => c.kind), ['cheap', 'popular', 'spare']);
  assert.deepEqual(got, expectedCandidates(s, config));
});

test('T-521 (g)：もとが 2人・1人・0人。0人なら actions() は [shrink] だけ', () => {
  for (const n of [2, 1, 0]) {
    const s = structuredClone(BASE);
    const pool = poolOf(s);
    s.offers.declined = s.offers.declined.concat(pool.slice(n).map((x) => x.id));
    const got = triples(s);
    assert.equal(got.length, n);
    assert.deepEqual(got, expectedCandidates(s, config));
    assert.equal(new Set(got.map((c) => c.singerId)).size, n);
    assert.deepEqual(plain(E.actions(s)), [{ type: 'shrink' }, ...got.map((c) => ({ type: 'substitute', singerId: c.singerId }))]);
    if (n) assert.equal(got[0].kind, 'cheap');
  }
});

test('T-521 (h)：view の kind・kindLabel と actions() の並びが候補と同じ。leftAfter は 4.4節の式（残り ＋ 戻る出演料 − 代役の額）のまま', () => {
  for (const seed of [3, 5, 8, 11]) {
    const s = openAfter('offer', seed);
    const v = E.view(s);
    const out = s.cast.find((c) => c.id === s.trouble.singerId);
    // T-703（企画書16.7）：声がけした歌手なら、出演料のかわりに、取り分けた残りが戻る
    const b = s.bookings.find((x) => x.singerId === out.id);
    const back = b ? b.rest : out.fee;
    const cands = engineCandidates(s);
    assert.deepEqual(plain(v.trouble.candidates.map((c) => [c.singerId, c.fee, c.kind])), cands.map((c) => [c.singer.id, c.fee, c.kind]));
    for (const c of v.trouble.candidates) {
      assert.equal(c.kindLabel, LABEL[c.kind]);
      assert.equal(c.leftAfter, r1(v.budget.left + back - c.fee));
    }
    assert.deepEqual(plain(E.actions(s)), [{ type: 'shrink' }, ...v.trouble.candidates.map((c) => ({ type: 'substitute', singerId: c.singerId }))]);
  }
});

test('T-521 (i)：同じ state で2回呼んでも同じ。呼んでも state と次の apply は変わらず、乱数も引かない（C6）', () => {
  const s = structuredClone(BASE);
  const before = JSON.stringify(s);
  const a = engineCandidates(s);
  const v1 = plain(E.view(s));
  const acts1 = plain(E.actions(s));
  assert.deepEqual(engineCandidates(s), a);
  assert.deepEqual(plain(E.view(s)), v1);
  assert.deepEqual(plain(E.actions(s)), acts1);
  assert.equal(JSON.stringify(s), before);
  const fresh = structuredClone(BASE);
  for (const act of acts1) assert.deepEqual(plain(E.apply(s, act)), plain(E.apply(fresh, act)));
});

test('T-521 (j)：どの kind の候補でも substitute が通り、降板した歌手の位置と組に代役が入り、残りが leftAfter になる', () => {
  const seen = new Set();
  for (const seed of [2, 5, 9, 14]) {
    for (const key of ['offer', 'announce']) {
      const s = openAfter(key, seed);
      const idx = s.cast.findIndex((c) => c.id === s.trouble.singerId);
      const out = s.cast[idx];
      for (const c of E.view(s).trouble.candidates) {
        seen.add(c.kind);
        const r = E.apply(s, { type: 'substitute', singerId: c.singerId });
        assert.deepEqual(plain(r.events[0]), { type: 'troubleResolved', singerId: out.id, choice: 'substitute', subId: c.singerId });
        assert.deepEqual(plain(r.state.cast[idx]), { id: c.singerId, fee: c.fee, feeKey: SUB.fee, team: out.team });
        assert.equal(r.state.cast.length, s.cast.length);
        assert.equal(E.view(r.state).budget.left, c.leftAfter);
        assert.equal(r.state.rng, s.rng, 'substitute は乱数を引かない');
      }
    }
  }
  for (const k of ['cheap', 'popular', 'fill']) assert.ok(seen.has(k), `${k} の候補を試した`);
});

test('T-521：Dopa.trouble.candidates を state.trouble が null で呼んでも落ちない（fill は spare で埋める）', () => {
  const s = Object.assign(structuredClone(BASE), { trouble: null });
  const got = engineCandidates(s);
  assert.deepEqual(got.map((c) => c.kind), ['cheap', 'popular', 'spare']);
  assert.deepEqual(got.map((c) => ({ singerId: c.singer.id, fee: c.fee, kind: c.kind })), expectedCandidates(s, config));
  // phase trouble でなければ view.trouble は null のまま
  assert.equal(E.view(Object.assign(structuredClone(BASE), { trouble: null, phase: 'year' })).trouble, null);
});

test('T-521：candidates の人数が kinds より多いと、残りは spare（額の安い順）。少ないと kinds の前から', () => {
  const more = engineWith((c) => {
    c.trouble.substitute.candidates = 5;
  });
  const fewer = engineWith((c) => {
    c.trouble.substitute.candidates = 2;
  });
  const conf = (D) => structuredClone(D.config);
  const a = plain(more.trouble.candidates(BASE).map((c) => ({ singerId: c.singer.id, fee: c.fee, kind: c.kind })));
  assert.deepEqual(a.map((c) => c.kind).slice(3), ['spare', 'spare']);
  assert.deepEqual(a, expectedCandidates(BASE, conf(more)));
  const b = plain(fewer.trouble.candidates(BASE).map((c) => c.kind));
  assert.deepEqual(b, ['cheap', 'popular']);
});

test('T-521：いちばん強く届く世代（Dopa.singers.mainGen）は reach のいちばん大きい世代で、同じなら若い世代。sim の曲順も同じ式を使う', () => {
  const S = HEAVY1.singers;
  assert.equal(S.mainGen({ reach: [10, 20, 30, 30, 5, 0, 0] }), 2);
  assert.equal(S.mainGen({ reach: [40, 20, 30, 40, 5, 0, 0] }), 0);
  assert.equal(S.mainGen({ reach: [0, 0, 0, 0, 0, 0, 9] }), 6);
  for (const x of BASE.singers) assert.equal(S.mainGen(x), strongestGen(x.reach), x.id);
});
