// おすすめの既定と「知らせだけ」の印のテスト（T-606。企画書15.3、docs/api.md 11.3 (r1)(r1')(r2)・9.5節「秒数の数え方」、
// docs/backlog.md「T-606 の完了条件」の1〜6）。
// (1) recommended の決まり（config.recommend の頭の注）を、このテストの中で config から自分で数えて比べる（企画会議・スポンサー・演出・育成スピン）
// (2) 開いたときの選択（11.3 (r1')）：plan・sponsor・stage は recommended を選んだ draft で始まり、actions()[0] は proceed、blockers は空。選び直せる
// (3) 払える：おすすめのまま proceed しても cut に入らない（企画会議・演出の発注。スポンサーは予算を増やす）
// (4) config.sim を読まない（sim の値を変えたエンジンでも同じおすすめ）。balanced の AI の選択と同じでない年がある
// (5) notice（11.3 (r2)）：予算会議・育成スピンの回したあと、好調のニュースだけ { only: true, holdSec }。ほかは null。phase は config.notice で決まる
//     T-619（11.3 (r3)）から、打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあとも（tests/engine/notice-t619.test.mjs）
// (6) yearSeconds（9.5節）：知らせだけの画面の回数 × noticeHold を足す
// (7) 乱数を引かない：おすすめで開いても、おすすめを選ばずに開いたエンジン（noPreselect）と state.rng が同じ。view は state を変えず、同じ state で2回呼んで同じ
// (8) sim の AI（11.3 確かめ方）：開いたときのおすすめを自分の選び方に合わせて外し・足すので、決まるものと1プレイの結果は、おすすめを選ばずに開いたときと同じ

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noPreselect } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10) / 10 + 0; // お金は 0.1億円で丸める（config.money.decimals）
const R = config.recommend;
const PRE = ['plan', 'sponsor', 'stage'];

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
const P0 = engineWith(noPreselect); // おすすめを選ばずに開く（T-605 までの開き方）

// テストの中だけで使う、決まった並びの乱数（エンジンの乱数とは別）
function lcg(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

// いろいろな歩き方（actions()[0]・balanced・popular・乱数）で、phase を開いた直後の state を集める（1〜3年目）
const OPENED = (() => {
  const out = { plan: [], sponsor: [], stage: [], train: [] };
  const ways = ['first', 'balanced', 'popular', 'random'];
  for (let seed = 1; seed <= 24; seed += 1) {
    const way = ways[seed % ways.length];
    const rand = lcg(seed * 31 + 7);
    let s = U.create({ seed });
    let prev = null;
    for (let i = 0; i < 20000 && s.year <= 3 && s.phase !== 'ending'; i += 1) {
      if (s.phase !== prev && out[s.phase]) out[s.phase].push(s);
      prev = s.phase;
      const acts = U.actions(s);
      if (!acts.length) break;
      let a = acts[0];
      if (way === 'balanced' || way === 'popular') a = Dopa.sim.decide(s, way);
      else if (way === 'random' && s.phase !== 'result') a = acts[Math.floor(rand() * acts.length)];
      s = U.apply(s, a).state;
    }
  }
  return out;
})();

test('集めた場面：plan・sponsor・stage・train を開いた直後が十分にある', () => {
  for (const k of Object.keys(OPENED)) assert.ok(OPENED[k].length >= 40, `${k} ${OPENED[k].length}`);
});

// ---------------------------------------------------------------------------
// (1) recommended の決まり（config から自分で数える）
// ---------------------------------------------------------------------------

function sortStable(list, cmp) {
  return list
    .map((x, i) => ({ x, i }))
    .sort((a, b) => cmp(a.x, b.x) || a.i - b.i)
    .map((e) => e.x);
}

function wantPlan(s) {
  const fit = (t) => s.singers.filter((x) => Dopa.singers.themeFit(x, t)).length;
  const theme = sortStable(config.plan.themes, (a, b) => fit(b) - fit(a))[0];
  const left = U.view(s).budget.left;
  const limit = r1(left * R.host.share);
  const fits = config.plan.hosts.filter((h) => h.cost <= limit);
  const host = fits.length ? sortStable(fits, (a, b) => b.boost - a.boost || a.cost - b.cost)[0] : sortStable(config.plan.hosts, (a, b) => a.cost - b.cost)[0];
  return { theme: theme.id, host: host.id, reason: fits.length ? R.texts.plan : R.texts.planCheap };
}

function fitsTheme(sp, theme) {
  const e = theme.effect;
  const c = sp.condition;
  const parts = [e.grade, e.buzz].filter(Boolean);
  if (c.key === 'genRating') return c.generations.some((g) => e.generations && g in e.generations);
  if (c.key === 'genreCount') return parts.some((p) => (p.genres || []).some((g) => c.genres.includes(g)));
  if (c.key === 'rookieCount') return parts.some((p) => (p.tiers || []).includes('rookie'));
  return false;
}

function wantSponsors(s) {
  const theme = config.plan.themes.find((t) => t.id === s.choices.theme);
  const pool = config.sponsor.options.filter((x) => !x.spare);
  const byAdd = (l) => sortStable(l, (a, b) => b.add - a.add);
  const fit = byAdd(pool.filter((x) => fitsTheme(x, theme))).slice(0, config.sponsor.max);
  const picked = fit.length ? fit : byAdd(pool).slice(0, 1);
  return { ids: pool.filter((x) => picked.includes(x)).map((x) => x.id), reason: fit.length ? R.texts.sponsor : R.texts.sponsorTop };
}

function wantStage(s) {
  const limit = r1(U.view(s).budget.left * R.stage.share);
  let sum = 0;
  const chosen = [];
  for (const o of sortStable(config.stage.options, (a, b) => a.cost - b.cost)) {
    if (r1(sum + o.cost) <= limit) {
      chosen.push(o.id);
      sum = r1(sum + o.cost);
    }
  }
  const ids = config.stage.options.filter((o) => chosen.includes(o.id)).map((o) => o.id);
  return { ids, reason: ids.length ? R.texts.stage : R.texts.stageNone };
}

function wantTrain(s) {
  const v = U.view(s);
  const castIds = s.cast.map((c) => c.id);
  const all = v.singers.map((x) => s.singers.find((y) => y.id === x.id)); // view の並び（人気の高い順）
  const inCast = all.filter((x) => castIds.includes(x.id));
  const cands = inCast.length ? inCast : all;
  let best = cands[0];
  for (const x of cands) if (Dopa.train.rankUpChance(x) > Dopa.train.rankUpChance(best) + 1e-12) best = x;
  return { singerId: best.id, reason: inCast.length ? R.texts.trainCast : R.texts.train };
}

test('(1) 企画会議のおすすめ：顔ぶれに合う歌手がいちばん多いテーマ、残り × host.share 以下でいちばん効く司会（いなければいちばん安い司会）', () => {
  const seen = { theme: new Set(), host: new Set() };
  for (const s of OPENED.plan) {
    const rec = plain(U.view(s).plan.recommended);
    assert.deepEqual(rec, wantPlan(s));
    seen.theme.add(rec.theme);
    seen.host.add(rec.host);
  }
  assert.ok(seen.theme.size >= 2 && seen.host.size >= 2, `テーマ ${[...seen.theme]}・司会 ${[...seen.host]}`);
  // 予算が少なく、share の中に司会がいないとき：いちばん安い司会（理由も替わる）
  const s = OPENED.plan[0];
  const poor = Object.assign({}, s, { money: Object.assign({}, s.money, { meeting: 0.3, adjust: [], spend: [] }) });
  assert.deepEqual(plain(U.view(poor).plan.recommended), Object.assign(wantPlan(poor), { host: 'ana', reason: R.texts.planCheap }));
});

test('(1) スポンサー営業のおすすめ：テーマと条件の向きが合う会社を協賛の大きい順に2社まで、なければ協賛のいちばん大きい1社', () => {
  for (const s of OPENED.sponsor) assert.deepEqual(plain(U.view(s).sponsor.recommended), wantSponsors(s));
  // テーマごと（config の値で）：涙と感動＝演歌・歌謡曲の会社、平成＝合う会社がない、次世代＝若い世代と初出場の会社
  const s = OPENED.sponsor[0];
  const by = (theme) => plain(U.view(Object.assign({}, s, { choices: Object.assign({}, s.choices, { theme }) })).sponsor.recommended);
  assert.deepEqual(by('tear'), { ids: ['s4'], reason: R.texts.sponsor });
  assert.deepEqual(by('heisei'), { ids: ['s1'], reason: R.texts.sponsorTop });
  assert.deepEqual(by('next'), { ids: ['s1', 's3'], reason: R.texts.sponsor });
});

test('(1) 演出の発注のおすすめ：代金の安い順に、合計が残り × stage.share 以下に収まるあいだ足す（収まらなければなし）', () => {
  const seen = new Set();
  for (const s of OPENED.stage) {
    const rec = plain(U.view(s).stage.recommended);
    assert.deepEqual(rec, wantStage(s));
    seen.add(rec.ids.join('+'));
  }
  assert.ok(seen.size >= 2, [...seen].join(' / '));
  const s = OPENED.stage[0];
  const at = (left) => U.view(Object.assign({}, s, { money: { decided: true, meeting: left, adjust: [], spend: [] } })).stage.recommended;
  assert.deepEqual(plain(at(1.0)), { ids: [], reason: R.texts.stageNone });
  assert.deepEqual(plain(at(20)), { ids: config.stage.options.map((o) => o.id), reason: R.texts.stage });
});

test('(1) 育成スピンのおすすめ：出場者がいればその中、いなければ全員から、ランクがいちばん上がりやすい歌手（state で選ばない）', () => {
  let spring = 0;
  let autumn = 0;
  for (const s of OPENED.train) {
    const v = U.view(s);
    assert.deepEqual(plain(v.train.recommended), wantTrain(s));
    assert.ok(U.actions(s).some((a) => a.type === 'spinTrain' && a.singerId === v.train.recommended.singerId), '回せる歌手');
    if (s.cast.length) autumn += 1;
    else spring += 1;
  }
  assert.ok(spring > 0 && autumn > 0, `春・夏 ${spring}・秋 ${autumn}`);
});

// ---------------------------------------------------------------------------
// (2) 開いたときの選択・選び直し
// ---------------------------------------------------------------------------

test('(2) plan・sponsor・stage は開いたときに recommended を選んだ状態。actions()[0] は proceed、plan の blockers は空', () => {
  for (const s of OPENED.plan) {
    const v = U.view(s).plan;
    assert.deepEqual(plain(s.draft), { theme: v.recommended.theme, host: v.recommended.host });
    assert.deepEqual(plain(v.themes.filter((t) => t.picked).map((t) => t.id)), [v.recommended.theme]);
    assert.deepEqual(plain(v.hosts.filter((h) => h.picked).map((h) => h.id)), [v.recommended.host]);
    assert.equal(v.canProceed, true);
    assert.deepEqual(plain(v.blockers), []);
    assert.deepEqual(plain(U.actions(s)[0]), { type: 'proceed' });
  }
  for (const k of ['sponsor', 'stage']) {
    for (const s of OPENED[k]) {
      const v = U.view(s)[k];
      assert.deepEqual(plain(v.options.filter((o) => o.picked).map((o) => o.id)), plain(v.recommended.ids));
      assert.deepEqual(plain(U.actions(s)[0]), { type: 'proceed' });
    }
  }
  // 育成スピンは state で選ばない（spinTrain の並びは T-605 まで＝人気の高い順のまま）
  for (const s of OPENED.train) assert.deepEqual(plain(U.actions(s)), plain(P0.engine.actions(s)));
});

test('(2) 選び直せる：別のテーマ・司会・スポンサー・演出を選ぶと、それで決まる（recommended は変わらない）', () => {
  let plans = 0;
  for (const s of OPENED.plan.slice(0, 10)) {
    const v = U.view(s).plan;
    const other = config.plan.themes.find((t) => t.id !== v.recommended.theme);
    const host = v.hosts.find((h) => h.canPick && h.id !== v.recommended.host);
    let t = U.apply(s, { type: 'pickTheme', theme: other.id }).state;
    if (host) t = U.apply(t, { type: 'pickHost', host: host.id }).state;
    assert.deepEqual(plain(U.view(t).plan.recommended), plain(v.recommended));
    const r = U.apply(t, { type: 'proceed' });
    assert.equal(r.state.choices.theme, other.id);
    assert.equal(r.state.choices.host, host ? host.id : v.recommended.host);
    plans += 1;
  }
  assert.ok(plans > 0);
  for (const s of OPENED.sponsor.slice(0, 10)) {
    const rec = U.view(s).sponsor.recommended;
    let t = s;
    for (const id of rec.ids) t = U.apply(t, { type: 'toggleSponsor', sponsor: id }).state;
    assert.deepEqual(plain(U.view(t).sponsor.options.filter((o) => o.picked)), []);
    const r = U.apply(t, { type: 'proceed' });
    assert.deepEqual(plain(r.state.choices.sponsors), [], '外せば0社で進める');
  }
  for (const s of OPENED.stage.slice(0, 10)) {
    const rec = U.view(s).stage.recommended;
    let t = s;
    for (const id of rec.ids) t = U.apply(t, { type: 'toggleStage', stage: id }).state;
    const r = U.apply(t, { type: 'proceed' });
    assert.deepEqual(plain(r.state.choices.stage), []);
  }
});

// ---------------------------------------------------------------------------
// (3) 払える
// ---------------------------------------------------------------------------

test('(3) 払える：おすすめのまま proceed しても cut に入らない（企画会議・演出の発注）。スポンサーは予算を増やす', () => {
  for (const s of OPENED.plan) {
    const left = U.view(s).budget.left;
    const host = config.plan.hosts.find((h) => h.id === U.view(s).plan.recommended.host);
    if (config.plan.hosts.some((h) => h.cost <= left)) {
      assert.ok(host.cost <= left, `残り ${left} 司会 ${host.cost}`);
      assert.notEqual(U.apply(s, { type: 'proceed' }).state.phase, 'cut');
    }
  }
  for (const s of OPENED.stage) {
    const v = U.view(s);
    assert.ok(v.stage.restAfter >= 0, `残り ${v.stage.restAfter}`);
    assert.notEqual(U.apply(s, { type: 'proceed' }).state.phase, 'cut');
  }
  for (const s of OPENED.sponsor) {
    const before = U.view(s).budget.left;
    assert.ok(U.view(U.apply(s, { type: 'proceed' }).state).budget.left >= before);
  }
});

// ---------------------------------------------------------------------------
// (4) config.sim を読まない・balanced と同じでない年がある
// ---------------------------------------------------------------------------

test('(4) config.sim を読まない：sim の値（予備費・テーマ・スポンサー・重み）を変えたエンジンでも、同じ state なら同じおすすめ', () => {
  const W = engineWith((c) => {
    c.sim.reserve = 0.9;
    c.sim.refuseLimit = 0;
    c.sim.balanced.theme = 'next';
    c.sim.balanced.sponsors = ['s2'];
    c.sim.balanced.offerWeights = { popularity: 0, skill: 0, buzz: 9 };
  }).engine;
  for (const k of ['plan', 'sponsor', 'stage', 'train']) {
    for (const s of OPENED[k].slice(0, 15)) assert.deepEqual(plain(W.view(s)[k].recommended), plain(U.view(s)[k].recommended), k);
  }
});

test('(4) balanced の AI の選択と同じでない年がある（企画会議・スポンサー営業・演出の発注・育成スピン）', () => {
  const diff = { plan: 0, sponsor: 0, stage: 0, train: 0 };
  for (const k of Object.keys(diff)) {
    for (const s of OPENED[k]) {
      const rec = U.view(s)[k].recommended;
      if (k === 'train') {
        if (Dopa.sim.decide(s, 'balanced').singerId !== rec.singerId) diff[k] += 1;
        continue;
      }
      let t = s;
      for (let i = 0; i < 50 && t.phase === k; i += 1) t = U.apply(t, Dopa.sim.decide(t, 'balanced')).state;
      const ch = t.choices;
      const same = k === 'plan' ? ch.theme === rec.theme && ch.host === rec.host : JSON.stringify(ch[k === 'sponsor' ? 'sponsors' : 'stage']) === JSON.stringify(rec.ids);
      if (!same) diff[k] += 1;
    }
  }
  for (const k of Object.keys(diff)) assert.ok(diff[k] > 0, `${k} ${diff[k]}`);
});

// ---------------------------------------------------------------------------
// (5) notice
// ---------------------------------------------------------------------------

const HOLD = { only: true, holdSec: config.timing.noticeHold };

test('(5) notice：予算会議・育成スピンは回したあとだけ、ニュースは好調だけ { only: true, holdSec }。ほかの phase と回す前・不祥事は null（T-619 の3つの時を除く）', () => {
  const seen = {};
  let scandal = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const D = seed % 2 ? U : engineWith((c) => (c.news.boom.prob = 0.02)).engine; // 好調の年を増やしたエンジンも
    let s = D.create({ seed });
    for (let i = 0; i < 20000 && s.year <= 2 && s.phase !== 'ending'; i += 1) {
      const n = plain(D.view(s).notice);
      const acts = D.actions(s);
      let want = null;
      if ((s.phase === 'budget' && s.meeting && s.meeting.spun) || (s.phase === 'train' && s.train && s.train.spun)) want = HOLD;
      if (s.phase === 'news' && s.news.kind === 'boom') want = HOLD;
      // T-619（11.3 (r3)）：打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあとも（前の期待：この3つは null）
      if (s.phase === 'offer' && s.cast.length >= Dopa.casting.need()) want = HOLD;
      if (s.phase === 'show' && s.show.index >= s.show.total) want = HOLD;
      if (s.phase === 'cut' && Dopa.money.left(s.money) >= 0) want = HOLD;
      if (s.phase === 'news' && s.news.kind === 'scandal') scandal += 1;
      assert.deepEqual(n, want, `seed ${seed} ${s.phase}`);
      if (n) assert.deepEqual(plain(acts), [{ type: 'proceed' }], '知らせだけの画面は proceed しか出せない');
      seen[s.phase + (n ? ':notice' : '')] = true;
      s = D.apply(s, Dopa.sim.decide(s, 'balanced') || acts[0]).state;
    }
  }
  for (const k of ['budget', 'budget:notice', 'train', 'train:notice', 'news:notice', 'plan', 'sponsor', 'offer', 'offer:notice', 'stage', 'announce', 'order', 'show', 'show:notice', 'result', 'year']) assert.ok(seen[k], `${k} を通っていない`);
  assert.ok(scandal > 0, '不祥事のニュースを通っていない');
});

test('(5) notice の phase は config.notice で決まる（外せば null、知らない when は null）', () => {
  const s0 = U.apply(OPENED.plan[0], { type: 'proceed' }).state; // どこでもよい。予算会議の回したあとを作る
  const budget = (() => {
    let s = U.create({ seed: 3 });
    while (s.phase !== 'budget') s = U.apply(s, U.actions(s)[0]).state;
    return U.apply(s, { type: 'spinBudget' }).state;
  })();
  assert.deepEqual(plain(U.view(budget).notice), HOLD);
  const none = engineWith((c) => (c.notice.phases = [])).engine;
  assert.equal(none.view(budget).notice, null);
  const odd = engineWith((c) => (c.notice.phases = [{ phase: 'budget', when: 'nope' }])).engine;
  assert.equal(odd.view(budget).notice, null);
  const onlyTrain = engineWith((c) => (c.notice.phases = c.notice.phases.filter((r) => r.phase === 'train'))).engine;
  assert.equal(onlyTrain.view(budget).notice, null);
  assert.equal(U.view(s0).notice, null);
});

// ---------------------------------------------------------------------------
// (6) yearSeconds
// ---------------------------------------------------------------------------

test('(6) yearSeconds：知らせだけの画面の回数（予算会議・育成スピンの回したあと、好調）× noticeHold を足す', () => {
  const t = config.timing;
  let s = U.create({ seed: 5 });
  while (s.phase !== 'budget') s = U.apply(s, U.actions(s)[0]).state;
  const spun = U.apply(s, { type: 'spinBudget' }).state;
  assert.ok(Math.abs(U.yearSeconds(spun) - U.yearSeconds(s) - (t.budgetSpin + t.noticeHold)) < 1e-9);
  // 好調の年は1回ぶん足す（happened.boom）
  const boom = Object.assign({}, spun, { happened: Object.assign({}, spun.happened, { boom: true }) });
  assert.ok(Math.abs(U.yearSeconds(boom) - U.yearSeconds(spun) - t.noticeHold) < 1e-9);
  // notice の phase を外したエンジンでは足さない
  const none = engineWith((c) => (c.notice.phases = [])).engine;
  assert.ok(Math.abs(U.yearSeconds(spun) - none.yearSeconds(spun) - t.noticeHold) < 1e-9);
});

// ---------------------------------------------------------------------------
// (7) 乱数を引かない・純粋
// ---------------------------------------------------------------------------

test('(7) 乱数を引かない：おすすめで開いても、おすすめを選ばずに開いたエンジンと開いた直後の state は draft のほか同じ（state.rng も）', () => {
  // 1年を同じ操作（balanced の AI）で、2つのエンジンでたどる：開いた直後の state は draft のほか同じ
  for (const seed of [1, 2, 3, 4]) {
    let a = U.create({ seed });
    let b = P0.engine.create({ seed });
    for (let i = 0; i < 6000 && a.year === 1; i += 1) {
      if (PRE.includes(a.phase) && a.phase !== b.phase) assert.fail('phase がずれた');
      const pa = plain(a);
      const pb = plain(b);
      delete pa.draft;
      delete pb.draft;
      assert.deepEqual(pa, pb, `seed ${seed} ${a.phase} ${i}`);
      // 選ぶ画面では、両方とも balanced の AI でその phase を抜けるまで進めてから比べる（decide は draft に合わせて外し・足す）
      if (PRE.includes(b.phase)) {
        let x = a;
        while (x.phase === a.phase) x = U.apply(x, Dopa.sim.decide(x, 'balanced')).state;
        let y = b;
        while (y.phase === b.phase) y = P0.engine.apply(y, Dopa.sim.decide(y, 'balanced')).state;
        const px = plain(x);
        const py = plain(y);
        assert.deepEqual(px, py, `seed ${seed} ${a.phase} を抜けたあと`);
        a = x;
        b = y;
        continue;
      }
      const act = Dopa.sim.decide(a, 'balanced');
      a = U.apply(a, act).state;
      b = P0.engine.apply(b, act).state;
    }
  }
});

test('(7) view・actions は state を変えず、同じ state で2回呼んで同じ（recommended・notice）', () => {
  for (const k of Object.keys(OPENED)) {
    for (const s of OPENED[k].slice(0, 10)) {
      const json = JSON.stringify(s);
      const v1 = plain(U.view(s));
      const v2 = plain(U.view(s));
      assert.deepEqual(v1, v2);
      assert.deepEqual(plain(U.actions(s)), plain(U.actions(s)));
      assert.equal(JSON.stringify(s), json);
      assert.ok(v1[k].recommended && typeof v1[k].recommended.reason === 'string' && v1[k].recommended.reason.length > 0, k);
    }
  }
});

// ---------------------------------------------------------------------------
// (8) sim の AI
// ---------------------------------------------------------------------------

test('(8) sim の AI：おすすめで開いても、おすすめを選ばずに開いたエンジンと同じ1プレイになる（2つの AI。yearRow が全部同じ）', () => {
  for (const policy of ['balanced', 'popular']) {
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const a = Dopa.sim.playRun({ seed, mode: 'normal', policy });
      const b = P0.sim.playRun({ seed, mode: 'normal', policy });
      assert.deepEqual(plain(a), plain(b), `${policy} seed ${seed}`);
    }
  }
});
