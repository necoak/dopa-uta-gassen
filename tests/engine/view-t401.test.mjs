// 演出の秒数のキーと view の書き足し（M4。T-401）のテスト。docs/api.md 3.1節の M4 の行・7節「view の書き足し（M4。T-401）」・
// 8.2節・9.5節の M4 の注、docs/backlog.md「T-401 の完了条件」の 7。
// (i)  config：timing.fastForward・reducedMotion・effectKeys・reelStagger・gradeSpin と sound.tunes
// (ii) (n1) singer.tune：seed 1〜30 の顔ぶれ（1年目と3年目。デビューした歌手も）の全員で 1〜tunes、同じ歌手は年をまたいで同じ、
//      7ジャンルのそれぞれで2つ以上の番号。view に出る歌手の形のどこにも付く。歌手の id だけから決まる
// (iii)(n2) show.slots[].time・show.guestAt：出場者がそろった年（perTeam × 2 組。T-602 から8組、前は12組）と降板で1組少なくなった年で、view.order の slots[].time・guestAt と同じ
// (iv) Dopa.save.newBest：6通りと、mergeBest と同じ比べ方
// (v)  C6：足した項目について、view・newBest を何度呼んでも state とあとの結果が変わらない。state の形は変えない（v は 1）

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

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
function noNews(c) {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
}
function noTrouble(c) {
  c.trouble.light.prob = 0;
  c.trouble.heavy.dayCap = 0;
  c.trouble.suspension.rate = 0; // T-706：活動自粛も止める
}
// 急な話が必ず来て、出演料 0 なので必ず呼べる（見るのは時刻だけ）
function alwaysGuest(c) {
  c.guest.prob = 1;
  for (const o of c.guest.options) o.cost = 0;
}
function noGuest(c) {
  c.guest.prob = 0;
}
// 重いトラブル（降板）が毎日必ず起きる（1年に1回まで）。軽いトラブルは止める
function heavy1(c) {
  c.trouble.light.prob = 0;
  Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 1, maxPerYear: 1 });
}

// ---------------------------------------------------------------------------
// (i) config
// ---------------------------------------------------------------------------

test('(i) timing.effectKeys：どれも timing にある正の数。重なりがなく、自動の進み（month・week・day）と showOpen・perform・result を含まない', () => {
  const t = config.timing;
  assert.ok(Array.isArray(t.effectKeys) && t.effectKeys.length > 0);
  assert.deepEqual(plain(t.effectKeys), ['eventFlash', 'budgetSpin', 'offerSpin', 'searchSpin', 'bookingSpin', 'bookingReach', 'bookingGap', 'gradeSpin', 'reelStagger']); // T-716（企画書16.8）：出演交渉のスロットの3つを足した。T-701（企画書16.1）：trainSpin をなくした
  assert.equal(new Set(t.effectKeys).size, t.effectKeys.length);
  for (const k of t.effectKeys) {
    assert.equal(typeof k, 'string');
    assert.ok(Number.isFinite(t[k]) && t[k] > 0, `${k}=${t[k]}`);
  }
  // 企画書11節（D-056 (4)）：年の進行の自動の進みと本番の秒数は変えない
  for (const k of ['month', 'week', 'day', 'showOpen', 'perform', 'result']) assert.ok(!t.effectKeys.includes(k), k);
});

test('(i) timing.gradeSpin は perform の中、reelStagger は各スロットの秒数（budgetSpin・offerSpin・searchSpin）より短い', () => {
  const t = config.timing;
  assert.ok(t.gradeSpin > 0 && t.gradeSpin <= t.perform, `gradeSpin ${t.gradeSpin} perform ${t.perform}`);
  for (const k of ['budgetSpin', 'offerSpin', 'searchSpin', 'bookingSpin']) {
    assert.ok(t.reelStagger > 0 && t.reelStagger < t[k], `reelStagger ${t.reelStagger} ${k} ${t[k]}`);
  }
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
    for (let i = 0; i < 20000 && s.phase !== 'result'; i += 1) s = U.apply(s, Dopa.sim.decide(s, 'balanced')).state;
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
    let s = U.create({ seed });
    const initial = new Set(s.singers.map((x) => x.id));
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
    look(s); // 1年目の始め
    for (let i = 0; i < 40000 && s.year < 3 && s.phase !== 'ending'; i += 1) {
      s = U.apply(s, Dopa.sim.decide(s, seed % 2 ? 'balanced' : 'popular')).state;
      if (s.phase === 'year' && s.day === 0) look(s); // 年の始め（2年目・3年目）
    }
    if (s.year === 3) {
      third += 1;
      // 3年目の途中（いろいろな phase）でも同じ
      for (let i = 0; i < 300 && s.phase !== 'ending' && s.year === 3; i += 1) {
        look(s);
        s = U.apply(s, Dopa.sim.decide(s, 'balanced')).state;
      }
    }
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
      s = U.apply(s, Dopa.sim.decide(s, 'balanced')).state;
    }
    for (const p of ['year', 'budget', 'plan', 'offer', 'order', 'show', 'result']) assert.ok(phases.has(p), `seed ${seed} で ${p} を見ていない`);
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
      const y = Object.assign({}, x, { genre, name: 'ちがう名前', popularity: 90, skill: 21, buzz: 50, appearances: 30, fee: 9.9 });
      assert.equal(Dopa.singers.view(y, s.relations, { cast: true, team: 'gin', dropped: true }).tune, base, `${x.id} ${genre}`);
    }
  }
  // 1〜tunes がどれも出る（顔ぶれの id の並びで偏らない）
  assert.equal(new Set(s.singers.map((x) => Dopa.singers.tuneOf(x.id))).size, tunes);
});

test('(ii) singer.tune は state に入らない（歌手の state のキーは変わらない。v は 1 のまま）', () => {
  let s = U.create({ seed: 9 });
  for (let i = 0; i < 20000 && s.year < 2; i += 1) s = U.apply(s, Dopa.sim.decide(s, 'balanced')).state;
  assert.equal(s.year, 2);
  assert.equal(s.v, 1);
  assert.equal(config.storage.stateVersion, 1);
  for (const x of s.singers) assert.ok(!('tune' in x), x.id);
  assert.ok(!JSON.stringify(s).includes('"tune"'));
});

// ---------------------------------------------------------------------------
// (iii) (n2) show.slots[].time・show.guestAt
// ---------------------------------------------------------------------------

// 方針：急な話は呼ぶ、降板は詰める（perTeam × 2 − 1 組にする）、ほかは actions の先頭
function policy(acts) {
  return acts.find((a) => a.type === 'inviteGuest') || acts.find((a) => a.type === 'shrink') || acts[0];
}
function playTo(E, seed, phase) {
  let s = E.create({ seed });
  for (let i = 0; i < 20000 && s.phase !== phase && s.year === 1; i += 1) s = E.apply(s, policy(E.actions(s))).state;
  assert.equal(s.phase, phase, `seed ${seed}`);
  return s;
}

// 曲順の発表（phase order）から本番の最後まで、view.show の slots[].time・guestAt を view.order と比べる。組の数を返す
function checkTimes(E, seed, label) {
  const o = playTo(E, seed, 'order');
  const vo = plain(E.view(o).order);
  const n = vo.slots.length;
  let s = E.apply(o, { type: 'proceed' }).state;
  for (let i = 0; i < 1000 && s.phase !== 'show'; i += 1) s = E.apply(s, policy(E.actions(s))).state;
  assert.equal(s.phase, 'show', label);
  const times = Dopa.show.times(n);
  let seen = 0;
  for (;;) {
    const vs = plain(E.view(s).show);
    assert.equal(vs.slots.length, n, label);
    vs.slots.forEach((x, i) => {
      assert.equal(x.time, vo.slots[i].time, `${label} ${i}`);
      assert.equal(x.timeLabel, vo.slots[i].timeLabel, `${label} ${i}`);
      assert.equal(x.singerId, vo.slots[i].singerId, `${label} ${i}`);
      assert.equal(x.time, times[i], `${label} ${i}（Dopa.show.times と同じ）`);
    });
    assert.deepEqual(vs.guestAt, vo.guestAt, label);
    // curve[].minute と同じ物差し：歌った組の time は、curve の分の範囲に入る
    if (vs.curve.length) {
      const last = vs.curve[vs.curve.length - 1].minute;
      for (let i = 0; i < vs.index; i += 1) assert.ok(vs.slots[i].time <= last, `${label} ${i} ${vs.slots[i].time} ${last}`);
    }
    seen += 1;
    if (vs.done) break;
    s = E.apply(s, { type: 'perform' }).state;
  }
  assert.equal(seen, n + 1, label);
  return { n, guestAt: vo.guestAt };
}

test('(iii) show.slots[].time・guestAt：出場者がそろった年（perTeam × 2 組）と降板で1組少なくなった年で、view.order と同じ（急な話を呼んだ年・呼ばなかった年）', () => {
  const engines = {
    [`${CAST}組・急な話あり`]: engineWith((c) => (noNews(c), noTrouble(c), alwaysGuest(c))),
    [`${CAST}組・急な話なし`]: engineWith((c) => (noNews(c), noTrouble(c), noGuest(c))),
    [`${CAST - 1}組・急な話あり`]: engineWith((c) => (noNews(c), heavy1(c), alwaysGuest(c))),
    [`${CAST - 1}組・急な話なし`]: engineWith((c) => (noNews(c), heavy1(c), noGuest(c))),
  };
  const g = config.guest.options[0];
  for (const [label, D] of Object.entries(engines)) {
    for (const seed of [1, 2, 3]) {
      const r = checkTimes(D.engine, seed, `${label} seed ${seed}`);
      assert.equal(r.n, label.startsWith(CAST + '組') ? CAST : CAST - 1, `${label} seed ${seed}`);
      if (label.endsWith('あり')) assert.deepEqual(r.guestAt, plain({ time: g.at, timeLabel: Dopa.money.timeLabel(g.at) }), `${label} seed ${seed}`);
      else assert.equal(r.guestAt, null, `${label} seed ${seed}`);
    }
  }
});

test('(iii) 本物の config でも、本番の view.show の slots[].time・guestAt は view.order と同じ（曲順のあとに降板のない年を8つ）', () => {
  // 曲順を決めたあとに降板があると、組が減る・代役に替わるので、直前に見た view.order とは変わる（その年は数えずに次のシードへ。T-707：指名の歌手が
  // 変わって抽選の流れが変わり、seed 1 がその年になった。減った年の時刻は上のテストが見る）
  let checked = 0;
  for (let seed = 1; checked < 8; seed += 1) {
    assert.ok(seed <= 16, `曲順のあとに降板のない年が足りない（${checked}）`);
    let s = U.create({ seed });
    let vo = null;
    let shows = 0;
    let orderDay = null;
    let cuts = 0; // 曲順の画面までのケチ進行の回数（T-734：曲順を閉じたあとのケチ進行で歌手が替わった年も数えない。seed 4 がその年になった）
    let changed = false;
    for (let i = 0; i < 20000 && s.year === 1; i += 1) {
      if (s.phase === 'order') {
        vo = plain(U.view(s).order);
        orderDay = s.day;
        cuts = s.cutTimes;
      }
      if (s.phase === 'show') {
        changed = s.dropouts.some((d) => d.day > orderDay) || s.cutTimes > cuts;
        if (changed) break;
        const vs = plain(U.view(s).show);
        assert.deepEqual(vs.slots.map((x) => [x.singerId, x.time, x.timeLabel]), vo.slots.map((x) => [x.singerId, x.time, x.timeLabel]), `seed ${seed}`);
        assert.deepEqual(vs.guestAt, vo.guestAt, `seed ${seed}`);
        shows += 1;
      }
      s = U.apply(s, Dopa.sim.decide(s, 'popular')).state;
    }
    if (changed) continue;
    assert.ok(shows > CAST - 2, `seed ${seed} の本番を見た回数 ${shows}`);
    checked += 1;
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
  for (let i = 0; i < 100000 && s.phase !== 'ending'; i += 1) s = U.apply(s, Dopa.sim.decide(s, 'balanced')).state;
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

test('(v) C6：view（singer.tune・show.slots[].time・show.guestAt）を何度呼んでも、state とそのあとの apply の結果が変わらない', () => {
  const E = engineWith((c) => (noNews(c), noTrouble(c), alwaysGuest(c))).engine;
  for (const seed of [2, 6]) {
    let s = E.create({ seed });
    let showSeen = 0;
    for (let i = 0; i < 20000 && s.year === 1; i += 1) {
      const a = policy(E.actions(s));
      const plainNext = JSON.stringify(E.apply(s, a));
      const json = JSON.stringify(s);
      for (let k = 0; k < 3; k += 1) {
        const v = E.view(s);
        void v.singers.map((x) => x.tune);
        if (v.show) {
          void v.show.slots.map((x) => x.time);
          void v.show.guestAt;
          showSeen += 1;
        }
      }
      Dopa.save.newBest(PREV, best(1, 1));
      assert.equal(JSON.stringify(s), json, `seed ${seed} ${s.phase}`);
      const r = E.apply(s, a);
      assert.equal(JSON.stringify(r), plainNext, `seed ${seed} ${s.phase}`);
      s = r.state;
    }
    assert.ok(showSeen > 0, `seed ${seed} で本番を見ていない`);
  }
});
