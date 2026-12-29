// 演出の秒数のキーと view の書き足し（M4。T-401）のテスト。docs/api.md 3.1節の M4 の行・7節「view の書き足し（M4。T-401）」・
// 8.2節・9.5節の M4 の注、docs/backlog.md「T-401 の完了条件」の 7。
// (i)  config：timing.fastForward・reducedMotion・effectKeys・reelStagger・gradeSpin と sound.tunes
// (ii) (n1) singer.tune：seed 1〜30 の顔ぶれ（1年目と3年目。デビューした歌手も）の全員で 1〜tunes、同じ歌手は年をまたいで同じ、
//      7ジャンルのそれぞれで2つ以上の番号。view に出る歌手の形のどこにも付く。歌手の id だけから決まる
// (iii)(n2) show.slots[].time：出場者がそろった年（perTeam × 2 組。T-602 から8組、前は12組）と1組少ない年で、Dopa.show.times と同じ（曲順の発表と急な話は T-802b でなくなった）
// (iv) Dopa.save.newBest：6通りと、mergeBest と同じ比べ方
// (v)  C6：足した項目について、view・newBest を何度呼んでも state とあとの結果が変わらない。state の形は変えない

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { drawn } = require('../helpers/choices.js');
const { playYears } = require('../helpers/play-years.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = Dopa.config;
const plain = (v) => JSON.parse(JSON.stringify(v));
const CAST = config.cast.perTeam * 2; // 出場の組の数（T-602 から8。前は12）

// 確率などを書き換えた別のエンジン（このテストの中だけ。本物の config は変えない）
function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}

// ---------------------------------------------------------------------------
// (i) config
// ---------------------------------------------------------------------------

test('(i) timing.effectKeys：どれも timing にある正の数。重なりがなく、自動の進み（month・week・day）と showOpen・perform・result を含まない', () => {
  const t = config.timing;
  assert.ok(Array.isArray(t.effectKeys) && t.effectKeys.length > 0);
  assert.deepEqual(plain(t.effectKeys), ['eventFlash', 'gradeSpin', 'reelStagger']); // T-802b：予算会議・打診・代わり探し・出演交渉のスロットをなくした
  assert.equal(new Set(t.effectKeys).size, t.effectKeys.length);
  for (const k of t.effectKeys) {
    assert.equal(typeof k, 'string');
    assert.ok(Number.isFinite(t[k]) && t[k] > 0, `${k}=${t[k]}`);
  }
  // 企画書11節（D-056 (4)）：年の進行の自動の進みと本番の秒数は変えない
  for (const k of ['month', 'week', 'day', 'showOpen', 'perform', 'result']) assert.ok(!t.effectKeys.includes(k), k);
});

test('(i) timing.gradeSpin は perform の中、reelStagger は出来のスロットの秒数（gradeSpin）より短い', () => {
  const t = config.timing;
  assert.ok(t.gradeSpin > 0 && t.gradeSpin <= t.perform, `gradeSpin ${t.gradeSpin} perform ${t.perform}`);
  assert.ok(t.reelStagger > 0 && t.reelStagger < t.gradeSpin, `reelStagger ${t.reelStagger} gradeSpin ${t.gradeSpin}`);
});

test('(i) timing.reducedMotion は 0 より大きく 1 以下、fastForward は 1 より大きい', () => {
  const t = config.timing;
  assert.ok(Number.isFinite(t.reducedMotion) && t.reducedMotion > 0 && t.reducedMotion <= 1, `reducedMotion ${t.reducedMotion}`);
  assert.ok(Number.isFinite(t.fastForward) && t.fastForward > 1, `fastForward ${t.fastForward}`);
});

test('(i) sound.tunes：企画書3節「各ジャンル3曲ずつ」の3', () => {
  assert.equal(config.sound.tunes, 3);
  assert.ok(Number.isInteger(config.sound.tunes));
});

test('(i) yearSeconds の式は M4 のキーを足さない（reelStagger・gradeSpin を変えても、fastForward・reducedMotion を変えても1年の秒数は同じ）', () => {
  const D = engineWith((c) => {
    c.timing.reelStagger = 0.9;
    c.timing.gradeSpin = 4.0;
    c.timing.fastForward = 7;
    c.timing.reducedMotion = 0.5;
  });
  for (const seed of [1, 2]) {
    let s = U.create({ seed });
    for (let i = 0; i < 20000 && s.phase !== 'result'; i += 1) s = U.apply(s, U.actions(s)[0]).state;
    assert.equal(s.phase, 'result');
    assert.equal(D.engine.yearSeconds(s), U.yearSeconds(s), `seed ${seed}`);
  }
});

// ---------------------------------------------------------------------------
// (ii) (n1) singer.tune
// ---------------------------------------------------------------------------

// view の中の、歌手の形（id・genre・genreLabel を持つオブジェクト）を全部集める
function singerShapes(v, out = []) {
  if (Array.isArray(v)) {
    for (const x of v) singerShapes(x, out);
  } else if (v && typeof v === 'object') {
    if ('id' in v && 'genre' in v && 'genreLabel' in v) out.push(v);
    for (const k of Object.keys(v)) singerShapes(v[k], out);
  }
  return out;
}

test('(ii) singer.tune：seed 1〜30 の1年目と3年目の顔ぶれ（デビューした歌手も）の全員で 1〜tunes、同じ歌手は年をまたいで同じ、7ジャンルのそれぞれで2つ以上の番号', () => {
  const tunes = config.sound.tunes;
  const byGenre = {};
  let debuted = 0;
  let third = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const seen = {}; // id → tune（このシードの中で）
    const initial = new Set(U.create({ seed }).singers.map((x) => x.id));
    const look = (st) => {
      for (const sv of U.view(st).singers) {
        assert.ok(Number.isInteger(sv.tune) && sv.tune >= 1 && sv.tune <= tunes, `seed ${seed} ${sv.id} tune ${sv.tune}`);
        assert.equal(sv.tune, Dopa.singers.tuneOf(sv.id), `seed ${seed} ${sv.id}`);
        if (seen[sv.id] !== undefined) assert.equal(sv.tune, seen[sv.id], `seed ${seed} ${sv.id} は年をまたいで同じ`);
        seen[sv.id] = sv.tune;
        (byGenre[sv.genre] = byGenre[sv.genre] || new Set()).add(sv.tune);
        if (!initial.has(sv.id)) debuted += 1;
      }
    };
    // 1年目の始めから3年目の終わりまでの全部の state（いろいろな phase）。更迭の年も続けて見る（play-years.js）
    const end = playYears(U, seed, 3, { onStep: (before) => look(before), onResult: look });
    look(end);
    if (end.year === 3) third += 1;
  }
  assert.ok(third >= 10, `3年目まで続いたシードは ${third}`);
  assert.ok(debuted > 0, 'デビューした歌手を見ていない');
  assert.deepEqual(Object.keys(byGenre).sort(), plain(config.genres.map((g) => g.key)).sort());
  for (const g of config.genres) assert.ok(byGenre[g.key].size >= 2, `${g.key} の番号 ${[...byGenre[g.key]]}`);
});

test('(ii) singer.tune：view に出る歌手の形のどこにも付き、view.singers の同じ歌手と同じ番号（1年分のどの phase でも）', () => {
  for (const seed of [3, 8]) {
    let s = U.create({ seed });
    const phases = new Set();
    for (let i = 0; i < 20000 && s.year === 1 && s.phase !== 'ending'; i += 1) {
      const v = U.view(s);
      const byId = Object.fromEntries(v.singers.map((x) => [x.id, x.tune]));
      const shapes = singerShapes(v);
      assert.ok(shapes.length >= v.singers.length);
      for (const x of shapes) {
        assert.ok('tune' in x, `seed ${seed} ${s.phase} ${x.id}`);
        assert.equal(x.tune, byId[x.id], `seed ${seed} ${s.phase} ${x.id}`);
      }
      phases.add(s.phase);
      s = U.apply(s, U.actions(s)[0]).state;
    }
    for (const p of ['year', 'show', 'result']) assert.ok(phases.has(p), `seed ${seed} で ${p} を見ていない`);
  }
});

test('(ii) singer.tune は歌手の id だけから決まる（数値・ジャンル・名前・出場回数を変えても同じ。id の符号の和 mod tunes ＋ 1）', () => {
  const s = U.create({ seed: 5 });
  const tunes = config.sound.tunes;
  const other = config.genres.map((g) => g.key);
  for (const x of s.singers) {
    const base = Dopa.singers.view(x, s.relations).tune;
    let sum = 0;
    for (const ch of x.id) sum += ch.charCodeAt(0);
    assert.equal(base, (sum % tunes) + 1, x.id);
    for (const genre of other) {
      const y = Object.assign({}, x, { genre, name: 'ちがう名前', popularity: 90, skill: 21, buzz: 50, appearances: 30 });
      assert.equal(Dopa.singers.view(y, s.relations, { cast: true, team: 'gin' }).tune, base, `${x.id} ${genre}`);
    }
  }
  // 1〜tunes がどれも出る（顔ぶれの id の並びで偏らない）
  assert.equal(new Set(s.singers.map((x) => Dopa.singers.tuneOf(x.id))).size, tunes);
});

test('(ii) singer.tune は state に入らない（歌手の state のキーは変わらない）', () => {
  let s = U.create({ seed: 9 });
  for (let i = 0; i < 20000 && s.year < 2; i += 1) s = U.apply(s, U.actions(s)[0]).state;
  assert.equal(s.year, 2);
  assert.equal(s.v, config.storage.stateVersion);
  for (const x of s.singers) assert.ok(!('tune' in x), x.id);
  assert.ok(!JSON.stringify(s).includes('"tune"'));
});

// ---------------------------------------------------------------------------
// (iii) (n2) show.slots[].time
// ---------------------------------------------------------------------------

// 抽選のあとの state から本番の最後まで、view.show の slots[].time を見る。組の数を返す
function checkTimes(start, label) {
  let s = start;
  for (let i = 0; i < 200 && s.phase !== 'show'; i += 1) s = U.apply(s, U.actions(s)[0]).state;
  assert.equal(s.phase, 'show', label);
  const n = start.cast.length;
  const times = plain(Dopa.show.times(n));
  let seen = 0;
  for (;;) {
    const vs = plain(U.view(s).show);
    assert.deepEqual(vs.slots.map((x) => [x.singerId, x.time, x.timeLabel]), plain(start.cast.map((c, i) => [c.id, times[i], Dopa.calendar.timeLabel(times[i])])), label);
    // curve[].minute と同じ物差し：歌った組の time は、curve の分の範囲に入る
    if (vs.curve.length) {
      const last = vs.curve[vs.curve.length - 1].minute;
      for (let i = 0; i < vs.index; i += 1) assert.ok(vs.slots[i].time <= last, `${label} ${i} ${vs.slots[i].time} ${last}`);
    }
    seen += 1;
    if (vs.done) break;
    s = U.apply(s, { type: 'perform' }).state;
  }
  assert.equal(seen, n + 1, label);
  return n;
}

test('(iii) show.slots[].time：出場者がそろった年（perTeam × 2 組）と1組少ない年で、Dopa.show.times と同じ。歌手は出場者の並びのとおり（本番の始めから done まで変わらない）', () => {
  for (let seed = 1; seed <= 8; seed += 1) {
    let s = U.create({ seed });
    while (!drawn(s)) s = U.apply(s, U.actions(s)[0]).state;
    assert.equal(checkTimes(s, `seed ${seed}`), CAST);
    assert.equal(checkTimes(Object.assign(plain(s), { cast: plain(s.cast).slice(1) }), `seed ${seed} 1組少ない`), CAST - 1);
  }
});

// ---------------------------------------------------------------------------
// (iv) Dopa.save.newBest
// ---------------------------------------------------------------------------

const PREV = { years: 4, bestRating: 31.2, rivalWins: 2, legendCount: 1, mode: 'normal' };
const best = (years, bestRating) => ({ years, bestRating, rivalWins: 0, legendCount: 0, mode: 'normal' });

test('(iv) newBest：前が null・前より長い・前より高い・どちらも同じ・前より短く低い・best が null の6通り', () => {
  const N = Dopa.save.newBest;
  assert.deepEqual(plain(N(null, best(1, 20.0))), { years: true, rating: true }, '前が null');
  assert.deepEqual(plain(N(PREV, best(5, 30.0))), { years: true, rating: false }, '前より長い');
  assert.deepEqual(plain(N(PREV, best(3, 31.3))), { years: false, rating: true }, '前より高い');
  assert.deepEqual(plain(N(PREV, best(4, 31.2))), { years: false, rating: false }, 'どちらも同じ');
  assert.deepEqual(plain(N(PREV, best(2, 25.0))), { years: false, rating: false }, '前より短く低い');
  assert.deepEqual(plain(N(PREV, null)), { years: false, rating: false }, 'best が null');
  assert.deepEqual(plain(N(null, null)), { years: false, rating: false }, '両方 null');
  assert.deepEqual(plain(N(PREV, best(6, 40.0))), { years: true, rating: true }, '両方とも更新');
  assert.deepEqual(Object.keys(N(PREV, best(6, 40.0))), ['years', 'rating']);
});

test('(iv) newBest：読めない best は両方 false、読めない prev は null と同じ（mergeBest が best を写す）。ほかの項目（rivalWins・legendCount・mode）では決まらない', () => {
  const N = Dopa.save.newBest;
  for (const bad of [undefined, {}, 'x', 3, [], { years: '5', bestRating: 30, rivalWins: 0, legendCount: 0 }, { years: 5, bestRating: NaN, rivalWins: 0, legendCount: 0 }]) {
    assert.deepEqual(plain(N(PREV, bad)), { years: false, rating: false }, `best ${JSON.stringify(bad)}`);
    assert.deepEqual(plain(N(bad, best(1, 10.0))), { years: true, rating: true }, `prev ${JSON.stringify(bad)}`);
  }
  assert.deepEqual(plain(N(PREV, { years: 4, bestRating: 31.2, rivalWins: 9, legendCount: 9, mode: 'x' })), { years: false, rating: false });
});

test('(iv) newBest は mergeBest と同じ比べ方（mergeBest が前の値から変えるときに true）', () => {
  const N = Dopa.save.newBest;
  const M = Dopa.save.mergeBest;
  let checked = 0;
  for (const py of [1, 3, 5]) {
    for (const pr of [20.0, 30.5, 30.6]) {
      for (const by of [0, 1, 2, 3, 4, 5, 6]) {
        for (const br of [19.9, 20.0, 30.5, 30.6, 30.7, 45.0]) {
          const prev = best(py, pr);
          const cur = best(by, br);
          const m = M(prev, cur);
          assert.deepEqual(plain(N(prev, cur)), { years: m.years !== prev.years, rating: m.bestRating !== prev.bestRating }, `${py}/${pr} → ${by}/${br}`);
          checked += 1;
        }
      }
    }
  }
  assert.equal(checked, 378);
});

test('(iv) newBest は渡したものを書き換えない。本物の終わり（ending）の toBest でも使える', () => {
  const prev = Object.freeze(Object.assign({}, PREV));
  const cur = Object.freeze(best(7, 33.3));
  assert.deepEqual(plain(Dopa.save.newBest(prev, cur)), { years: true, rating: true });
  // 本物の終わり
  let s = U.create({ seed: 4 });
  for (let i = 0; i < 100000 && s.phase !== 'ending'; i += 1) s = U.apply(s, U.actions(s)[0]).state;
  assert.equal(s.phase, 'ending');
  const b = Dopa.save.toBest(s);
  const json = JSON.stringify(b);
  assert.deepEqual(plain(Dopa.save.newBest(null, b)), { years: true, rating: true });
  assert.deepEqual(plain(Dopa.save.newBest(b, b)), { years: false, rating: false });
  const longer = Object.assign({}, b, { years: b.years - 1 });
  assert.deepEqual(plain(Dopa.save.newBest(longer, b)), { years: true, rating: false });
  assert.equal(JSON.stringify(b), json);
});

// ---------------------------------------------------------------------------
// (v) C6：足した項目について、view・newBest を何度呼んでもあとの結果が変わらない
// ---------------------------------------------------------------------------

test('(v) C6：view（singer.tune・show.slots[].time）を何度呼んでも、state とそのあとの apply の結果が変わらない', () => {
  for (const seed of [2, 6]) {
    let s = U.create({ seed });
    let showSeen = 0;
    for (let i = 0; i < 20000 && s.year === 1; i += 1) {
      const a = U.actions(s)[0];
      const plainNext = JSON.stringify(U.apply(s, a));
      const json = JSON.stringify(s);
      for (let k = 0; k < 3; k += 1) {
        const v = U.view(s);
        void v.singers.map((x) => x.tune);
        if (v.show) {
          void v.show.slots.map((x) => x.time);
          showSeen += 1;
        }
      }
      Dopa.save.newBest(PREV, best(1, 1));
      assert.equal(JSON.stringify(s), json, `seed ${seed} ${s.phase}`);
      const r = U.apply(s, a);
      assert.equal(JSON.stringify(r), plainNext, `seed ${seed} ${s.phase}`);
      s = r.state;
    }
    assert.ok(showSeen > 0, `seed ${seed} で本番を見ていない`);
  }
});
