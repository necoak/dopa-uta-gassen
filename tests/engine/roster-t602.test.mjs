// 顔ぶれ16組・各組4組（計8組）のテスト（T-602。企画書15.1、D-066、docs/backlog.md「T-602 の完了条件」の 8・9・11・12、
// docs/api.md 11.1・4.4節・5節）。数の固定（顔ぶれ16・各組4・need の幅）は config.test.js。
// (1) 足りなくならない手当て (a)：どんな打診の並び（でたらめな歌手・提示）でも、断りで止まらずに8組そろう。おまかせでも8組そろう
// (2) 年の始めの顔ぶれ（D-070）：seed 1〜1000 の1〜5年目（2つの AI）で、人数は全部の年で growth.roster の幅の中。古いジャンル寄りは
//     ①年目ごと（1〜5年目、AI ごと）の平均で 演歌・歌謡曲・90年代の合計 ＞ 2020年代・今年の合計、②外れる年（古い ＜ 新しい）は全部の年の 1% 以下、
//     ③1年目は必ず16組・必ず古いジャンル寄り（古い ＞ 新しい）
// (3) 代役の候補（足りなくならない手当て (b)）：降板のとき、候補は substitute.candidates 人と頼める歌手の数の小さいほう。ケチ進行の
//     「安い歌手に替える」（(c)）は、頼める歌手のうち安い歌手と組になる
// (4) 本番の時刻（完了条件9）：8組でも放送の時間を等分し、トリ・大トリと急な話の時刻が放送の時間に収まる
// (5) 保存（6E4）：M5 の形の保存（顔ぶれ24組・出場12組の値で作った年の始めの run）から続けても遊べる（年をまたいで人数が幅に戻っていく）

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, m5Values, noBooking } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = Dopa.config;
const NEED = config.cast.perTeam * 2;
const GENRES = config.genres.map((g) => g.key);

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}

const NB = engineWith(noBooking); // 声がけなし（T-703）

// テストの中だけで使う、決まった並びの乱数（エンジンの乱数とは別）
function lcg(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

function until(E, state, want, steps = 3000) {
  let s = state;
  for (let i = 0; i < steps && s.phase !== want; i += 1) s = E.apply(s, E.actions(s)[0]).state;
  assert.equal(s.phase, want);
  return s;
}

// ---------------------------------------------------------------------------
// (1) どんな打診の並びでも8組そろう
// ---------------------------------------------------------------------------

test('(1) 打診：でたらめな歌手・提示の並びで打診し続けても、断りで頼める歌手が尽きずに8組（perTeam × 2）そろう（seed 1〜40 × 並び3つ）', () => {
  assert.equal(NEED, 8);
  for (let seed = 1; seed <= 40; seed += 1) {
    const s0 = until(U, U.create({ seed }), 'offer');
    for (let k = 1; k <= 3; k += 1) {
      const rnd = lcg(seed * 31 + k);
      let s = s0;
      let steps = 0;
      while (!U.view(s).offer.canProceed) {
        const offers = U.actions(s).filter((a) => a.type === 'offer');
        assert.ok(offers.length > 0, `seed ${seed} 並び ${k}：そろう前に打診できる歌手がいなくなった（${s.cast.length}組）`);
        const a = offers[Math.floor(rnd() * offers.length)];
        const r = U.apply(s, a);
        assert.notEqual(r.events[0].type, 'rejected');
        s = r.state;
        steps += 1;
        assert.ok(steps < 200, `seed ${seed} 並び ${k}：打診が終わらない`);
      }
      assert.equal(s.cast.length, NEED, `seed ${seed} 並び ${k}`);
    }
  }
});

test('(1) 打診：おまかせ（autoOffer）を押せば、1回で8組そろう（seed 1〜60）', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = until(U, U.create({ seed }), 'offer');
    const r = U.apply(s, { type: 'autoOffer' });
    assert.equal(r.state.cast.length, NEED, `seed ${seed}`);
    assert.equal(U.view(r.state).offer.canProceed, true, `seed ${seed}`);
  }
});

// ---------------------------------------------------------------------------
// (2) 年の始めの顔ぶれ（人数と内訳）
// ---------------------------------------------------------------------------

// seed 1〜1000 × 2つの AI を1回ずつ遊ぶので重い（このテストだけで約1分半）。①②③と人数の幅は同じ1回の通しから数える
const ROSTER_SEEDS = 1000;
const OFF_RATE_MAX = 0.01; // ② 外れる年の割合の上限（D-070：1% 以下）

// T-703：声がけなしの年で回す（noBooking。sim の2つの AI の声がけの決め方が入る（T-703 の2回目）まで、おすすめのままでは2年目の終わりにほぼ更迭され、
// 3〜5年目の年が足りない）。見ていること（引退・デビューの決まりで人数と内訳が幅に入る）は同じ
test(`(2) 年の始めの顔ぶれ：seed 1〜${ROSTER_SEEDS} の1〜5年目（2つの AI）で、人数は全部の年で growth.roster の幅の中。古いジャンル寄りは年目ごとの平均で守り、外れる年は ${OFF_RATE_MAX * 100}% 以下、1年目は必ず16組・必ず古いジャンル寄り（D-070）`, () => {
  const r = config.growth.roster;
  const idx = (k) => GENRES.indexOf(k);
  let years = 0;
  const off = [];
  const sums = {}; // `${policy} ${year}` → { old, young, n }
  for (const policy of ['balanced', 'popular']) {
    for (let seed = 1; seed <= ROSTER_SEEDS; seed += 1) {
      const run = NB.sim.playRun({ seed, mode: 'normal', policy });
      for (const y of run.yearRows) {
        if (y.year > 5) break;
        const label = `${policy} seed ${seed} ${y.year}年目`;
        assert.ok(y.rosterSize >= r.min && y.rosterSize <= r.max, `${label}：人数 ${y.rosterSize}`);
        const g = y.rosterGenres;
        assert.equal(g.reduce((a, n) => a + n, 0), y.rosterSize, label);
        const old = g[idx('enka')] + g[idx('kayo')] + g[idx('y90')];
        const young = g[idx('y20')] + g[idx('now')];
        if (y.year === 1) {
          // ③ 1年目は必ず16組、必ず古いジャンル寄り
          assert.equal(y.rosterSize, 16, label);
          assert.ok(old > young, `${label}：1年目の演歌・歌謡曲・90年代 ${old} が 2020年代・今年 ${young} より多くない`);
        }
        if (old < young) off.push(`${label}（古い ${old}・新しい ${young}）`);
        const key = `${policy} ${y.year}年目`;
        const sum = sums[key] || (sums[key] = { old: 0, young: 0, n: 0 });
        sum.old += old;
        sum.young += young;
        sum.n += 1;
        years += 1;
      }
    }
  }
  assert.ok(years > 5000, `見た年 ${years}`);
  // ① 年目ごと（AI ごと）の平均で、古い3ジャンルの合計 ＞ 2020年代・今年の合計
  for (const policy of ['balanced', 'popular']) {
    for (let year = 1; year <= 5; year += 1) {
      const sum = sums[`${policy} ${year}年目`];
      assert.ok(sum && sum.n > 0, `${policy} ${year}年目：見た年がない`);
      const avgOld = sum.old / sum.n;
      const avgYoung = sum.young / sum.n;
      assert.ok(avgOld > avgYoung, `${policy} ${year}年目（${sum.n}年）：平均の演歌・歌謡曲・90年代 ${avgOld.toFixed(2)} が 2020年代・今年 ${avgYoung.toFixed(2)} より多くない`);
    }
  }
  // ② 外れる年（古い ＜ 新しい）は全部の年の 1% 以下
  assert.ok(off.length <= years * OFF_RATE_MAX, `外れた年 ${off.length}/${years}（上限 ${OFF_RATE_MAX * 100}%）：${off.slice(0, 5).join('、')}${off.length > 5 ? ' ほか' : ''}`);
});

// ---------------------------------------------------------------------------
// (3) 代役の候補とケチ進行の「安い歌手に替える」
// ---------------------------------------------------------------------------

// 降板が毎日必ず起きる（1年に1回まで）。軽いトラブルとニュースは止める
const HEAVY = engineWith((c) => {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.trouble.light.prob = 0;
  Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 1, maxPerYear: 1 });
});

test('(3) 代役の候補：降板のとき、候補は substitute.candidates 人と頼める歌手の数の小さいほう（出場8組・顔ぶれ16組なら、ふつうは3人そろう）', () => {
  const E = HEAVY.engine;
  const want = config.trouble.substitute.candidates;
  let full = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const s = until(E, E.create({ seed }), 'trouble');
    const free = HEAVY.casting.available(s).length;
    const cands = E.view(s).trouble.candidates;
    assert.equal(cands.length, Math.min(want, free), `seed ${seed}：頼める歌手 ${free}`);
    assert.ok(free >= s.singers.length - s.cast.length - s.offers.declined.length - 1, `seed ${seed}`);
    if (cands.length === want) full += 1;
  }
  assert.ok(full >= 36, `3人そろった降板 ${full}/40`);
});

test('(3) ケチ進行の「安い歌手に替える」：ギャラの高い出場者と、頼める歌手のうち相場どおりの額の安い順の歌手の組で、戻るお金が正のものだけ', () => {
  let seen = 0;
  for (let seed = 1; seed <= 80 && seen < 10; seed += 1) {
    let s = U.create({ seed });
    for (let i = 0; i < 3000 && s.phase !== 'cut' && s.year === 1 && s.phase !== 'result'; i += 1) s = U.apply(s, U.actions(s)[0]).state;
    if (s.phase !== 'cut') continue;
    const opts = Dopa.money.cutOptions(s).filter((o) => o.kind === 'singer');
    const free = new Set(Dopa.casting.available(s).map((x) => x.id));
    for (const o of opts) {
      assert.ok(o.gain > 0, `seed ${seed}：戻るお金 ${o.gain}`);
      const [, from, to] = o.id.split(':');
      assert.ok(s.cast.some((c) => c.id === from), `seed ${seed}：${from} は出場者`);
      assert.ok(free.has(to), `seed ${seed}：${to} は頼める歌手`);
    }
    if (opts.length) seen += 1;
  }
  assert.ok(seen >= 5, `「安い歌手に替える」が出たケチ進行 ${seen}`);
});

// ---------------------------------------------------------------------------
// (4) 本番の時刻
// ---------------------------------------------------------------------------

test('(4) 本番の時刻：8組（と降板で減った7・6組）でも放送の時間を等分し、トリ・大トリの時刻は放送の時間の中で、急な話の時刻も放送の時間に収まる', () => {
  const c = config.show;
  for (const n of [NEED, NEED - 1, NEED - 2]) {
    const t = Dopa.show.times(n);
    assert.equal(t.length, n);
    assert.equal(t[0], c.start);
    for (let i = 1; i < n; i += 1) assert.ok(t[i] > t[i - 1], `${n}組：${i}組目`);
    const step = (c.end - c.start) / n;
    t.forEach((x, i) => assert.equal(x, c.start + Math.round(i * step), `${n}組：${i}組目は等分`));
    const tori = t[Dopa.show.toriIndex(n)];
    const ootori = t[Dopa.show.ootoriIndex(n)];
    assert.ok(c.start <= tori && tori < ootori && ootori < c.end, `${n}組：トリ ${tori}・大トリ ${ootori}`);
  }
  for (const g of config.guest.options) assert.ok(c.start <= g.at && g.at + g.length <= c.end, `急な話 ${g.id}：${g.at}〜${g.at + g.length}`);
});

// ---------------------------------------------------------------------------
// (5) M5 の形の保存から続ける（6E4）
// ---------------------------------------------------------------------------

test('(5) 保存：M5 の値（顔ぶれ24組・出場12組）で作った2年目の始めの保存から、今の値のエンジンで続けて遊べる。打診は8組でそろい、人数は年ごとに幅へ戻っていく', () => {
  const M5 = engineWith(m5Values);
  const r = config.growth.roster;
  let checked = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = M5.engine.create({ seed });
    for (let i = 0; i < 40000 && !(s.year === 2 && s.phase === 'year' && s.day === 0) && s.phase !== 'ending'; i += 1) {
      s = M5.engine.apply(s, M5.sim.decide(s, 'balanced')).state;
    }
    if (s.phase === 'ending') continue;
    const text = M5.save.serialize({ best: null, run: M5.save.toRun(s) });
    assert.ok(s.singers.length > r.max, `seed ${seed}：M5 の顔ぶれ ${s.singers.length}組`);
    const parsed = Dopa.save.parse(text);
    assert.equal(parsed.broken, false);
    let t = Dopa.save.resume(parsed.run);
    assert.ok(t, `seed ${seed}：読める`);
    assert.equal(t.v, 1, '保存の形の版は 1 のまま');
    // 2年目を AI で遊ぶ。打診は8組でそろい、3年目の始め（か終わり）まで断られる操作がない
    let size = t.singers.length;
    for (let i = 0; i < 40000 && t.phase !== 'ending' && t.year <= 3; i += 1) {
      if (t.phase === 'offer' && U.view(t).offer.canProceed) assert.equal(t.cast.length, NEED, `seed ${seed} ${t.year}年目`);
      const res = U.apply(t, Dopa.sim.decide(t, 'balanced'));
      assert.ok(!res.events.some((e) => e.type === 'rejected'), `seed ${seed}：断られた操作`);
      const year = t.year;
      t = res.state;
      if (t.year !== year && t.phase === 'year') {
        // 幅より多いあいだはデビューがなく、人数は増えない（引退で減っていく）
        assert.ok(t.singers.length <= Math.max(size, r.max), `seed ${seed} ${t.year}年目の始め：${size} → ${t.singers.length}`);
        size = t.singers.length;
      }
    }
    checked += 1;
  }
  assert.ok(checked >= 6, `続けて遊んだシード ${checked}`);
});
