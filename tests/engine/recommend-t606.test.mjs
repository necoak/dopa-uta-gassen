// おすすめの既定と「知らせだけ」の印のテスト（T-606。企画書15.3、docs/api.md 11.3 (r1)(r1')(r2)・9.5節「秒数の数え方」、
// docs/backlog.md「T-606 の完了条件」の1〜6）。
// (1) recommended の決まり（config.recommend の頭の注）を、このテストの中で config から自分で数えて比べる（企画会議・スポンサー・演出。T-701 で育成スピンを外した）
// (2) 開いたときの選択（11.3 (r1')）：plan・sponsor・stage は recommended を選んだ draft で始まり、actions()[0] は proceed、blockers は空。選び直せる
// (3) 払える：おすすめのまま proceed しても cut に入らない（企画会議・演出の発注。スポンサーは予算を増やす）
// (4) config.sim を読まない（sim の値を変えたエンジンでも同じおすすめ）。balanced の AI の選択と同じでない年がある
// (5) notice（11.3 (r2)）：予算会議の回したあと、好調のニュースだけ { only: true, holdSec }。ほかは null。phase は config.notice で決まる
//     T-619（11.3 (r3)）から、打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあとも（tests/engine/notice-t619.test.mjs）
// (6) yearSeconds（9.5節）：知らせだけの画面の回数 × noticeHold を足す
// (7) 乱数を引かない：おすすめで開いても、おすすめを選ばずに開いたエンジン（noPreselect）と state.rng が同じ。view は state を変えず、同じ state で2回呼んで同じ
// (8) sim の AI（11.3 確かめ方）：開いたときのおすすめを自分の選び方に合わせて外し・足すので、決まるものと1プレイの結果は、おすすめを選ばずに開いたときと同じ
// (9) 主ボタンだけの人（T-708）：sim の遊び方 mainButton は、どの画面でも actions の先頭を選ぶ
// T-708 で、テーマ（同じ人数ならくじ）・スポンサー（協賛の大きい2社。人気の低い指名は後回し）の決まりを替えた。(1) はその決まり

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noPreselect } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10 + 1e-6) / 10 + 0; // お金は 0.1億円で丸める（config.money.decimals。ちょうど真ん中は大きいほうへ＝money.round と同じ。3億円の 35% など）
const R = config.recommend;
const PRE = ['plan', 'sponsor', 'booking', 'stage']; // T-703（企画書16.2）で booking（声がけ会議）が増えた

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
  const out = { plan: [], sponsor: [], stage: [] };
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

test('集めた場面：plan・sponsor・stage を開いた直後が十分にある', () => {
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

// T-721（企画書16.9。docs/api.md 12.10）：今年の空気に合う企画。2つあれば、去年と同じでないほう → 合う相手の多いほう → 並びの前。前の期待（T-708）：合う歌手のいちばん多いテーマ
function wantTheme(s) {
  const air = config.plan.airs.find((a) => a.key === s.air.key).themes;
  const count = (id) => s.singers.filter((x) => Dopa.singers.themeFit(x, config.plan.themes.find((t) => t.id === id))).length;
  const old = (id) => (s.lastPlan && s.lastPlan.theme === id ? 1 : 0);
  return sortStable(plain(s.air.themes).filter((id) => air.includes(id)), (a, b) => old(a) - old(b) || count(b) - count(a))[0];
}

function wantPlan(s) {
  const left = U.view(s).budget.left;
  const limit = r1(left * R.host.share);
  // 今年の3人のうち、当たり外れのある司会（roll）のほか
  const hosts = plain(s.air.hosts).map((id) => config.plan.hosts.find((h) => h.id === id)).filter((h) => !h.rules.some((r) => r.kind === 'roll'));
  const fits = hosts.filter((h) => h.cost <= limit);
  const host = fits.length ? sortStable(fits, (a, b) => b.worth - a.worth || a.cost - b.cost)[0] : sortStable(hosts, (a, b) => a.cost - b.cost)[0];
  return { theme: wantTheme(s), host: host.id, reason: fits.length ? R.texts.plan : R.texts.planCheap };
}

// T-708：協賛の大きい順に2社。顔ぶれの人気の下半分の歌手を指名する会社は、協賛を weakCost だけ少なく見る（前の期待：テーマと向きの合う会社。なければ1社）
function wantSponsors(s) {
  const pool = config.sponsor.options.filter((x) => !x.spare);
  const worth = (x) => {
    const b = s.binds.find((y) => y.sponsorId === x.id && y.key === 'nominate');
    if (!b) return x.add;
    const rank = sortStable(s.singers, (p, q) => q.popularity - p.popularity).findIndex((y) => y.popularity === s.singers.find((z) => z.id === b.singerId).popularity);
    return x.add - (rank >= s.singers.length * R.sponsor.weakFrom ? R.sponsor.weakCost : 0);
  };
  const picked = sortStable(pool, (p, q) => worth(q) - worth(p)).slice(0, config.sponsor.max);
  return { ids: pool.filter((x) => picked.includes(x)).map((x) => x.id), reason: R.texts.sponsor };
}

function wantStage(s) {
  const limit = r1(U.view(s).budget.left * R.stage.share);
  // T-707（企画書15.6「その演出は選べない」）：契約したスポンサーが禁止した演出は除く
  const banned = config.sponsor.options.filter((x) => s.choices.sponsors.includes(x.id)).flatMap((x) => x.binds.filter((b) => b.key === 'stageBan').map((b) => b.stage));
  let sum = 0;
  const chosen = [];
  // T-721（企画書16.9）：豪華セット大作戦の年は、半額の代金で数える
  const set = config.plan.themes.find((t) => t.id === 'set');
  const price = (o) => r1(o.cost * (s.choices.theme === 'set' ? set.rules[0].times : 1));
  for (const o of sortStable(config.stage.options.filter((x) => !banned.includes(x.id)), (a, b) => price(a) - price(b))) {
    if (r1(sum + price(o)) <= limit) {
      chosen.push(o.id);
      sum = r1(sum + price(o));
    }
  }
  const ids = config.stage.options.filter((o) => chosen.includes(o.id)).map((o) => o.id);
  return { ids, reason: ids.length ? R.texts.stage : R.texts.stageNone };
}

test('(1) 企画会議のおすすめ：今年の空気に合う企画、残り × host.share 以下でいちばん効く司会（いなければいちばん安い司会。当たり外れのある司会は選ばない）', () => {
  const seen = { theme: new Set(), host: new Set() };
  for (const s of OPENED.plan) {
    const rec = plain(U.view(s).plan.recommended);
    assert.deepEqual(rec, wantPlan(s));
    seen.theme.add(rec.theme);
    seen.host.add(rec.host);
  }
  assert.ok(seen.theme.size >= 6 && seen.host.size >= 4 && !seen.host.has('doku'), `企画 ${[...seen.theme]}・司会 ${[...seen.host]}`);
  // 予算が少なく、share の中に司会がいないとき：いちばん安い司会（理由も替わる）
  const s = OPENED.plan[0];
  const poor = Object.assign({}, s, { money: Object.assign({}, s.money, { meeting: 0.3, adjust: [], spend: [] }) });
  assert.deepEqual(plain(U.view(poor).plan.recommended), Object.assign(wantPlan(poor), { host: 'ana', reason: R.texts.planCheap }));
});

test('(1) スポンサー営業のおすすめ（T-708）：協賛の大きい2社。人気の低い歌手を指名する会社は後回し', () => {
  const seen = {};
  for (const s of OPENED.sponsor) {
    const rec = plain(U.view(s).sponsor.recommended);
    assert.deepEqual(rec, wantSponsors(s));
    seen[rec.ids.join('+')] = true;
  }
  // T-734（D-094 (f2)）：指名を出すのは s2 だけになったので、選ばれる組は2通り（前の期待：3通り以上）
  assert.deepEqual(Object.keys(seen).sort(), ['s1+s2', 's1+s4']);
  // 指名の歌手を決めて見る：s2（協賛4）が指名、s1（6）・s3（2）・s4（3）は出演の要求だけ
  const s = plain(OPENED.sponsor[0]);
  const byPop = sortStable(s.singers, (a, b) => b.popularity - a.popularity).map((x) => x.id);
  const last = byPop.length - 1;
  const by = (at) => {
    const binds = s.binds.map((x) => (x.key === 'nominate' ? Object.assign({}, x, { singerId: byPop[at] }) : x));
    return plain(U.view(Object.assign({}, s, { binds })).sponsor.recommended.ids);
  };
  assert.deepEqual(by(0), ['s1', 's2'], '人気が高い');
  assert.deepEqual(by(last), ['s1', 's4'], 's2 の指名の人気が低い');
});

test('(1) おすすめのスポンサーの縛りは、出演交渉の候補の中から選んで必ず果たせる（docs/api.md 12.12 の R3。T-734：3回とも見る。指名は8月だけ）', () => {
  for (const s of OPENED.sponsor) {
   let t = U.apply(s, { type: 'proceed' }).state;
   for (const round of ['booking', 'summer', 'trend']) {
    for (let i = 0; i < 80 && !(t.phase === 'booking' && t.booking.round === round); i += 1) t = U.apply(t, U.actions(t)[0]).state;
    const v = U.view(t).booking;
    for (const b of Dopa.binds.active(t)) {
      if (b.key === 'nominate') assert.equal(t.booking.rows.some((r) => r.picks.includes(b.singerId)), round === 'summer', '指名の歌手が選ばれている');
    }
    assert.ok(v.demands.every((d) => d.ok), `seed ${s.seed} ${s.year}年目`);
    assert.deepEqual(plain(v.breaks), []);
   }
  }
});

test('(1) 演出の発注のおすすめ：代金の安い順に、合計が残り × stage.share 以下に収まるあいだ足す（収まらなければなし）', () => {
  const seen = new Set();
  for (const s of OPENED.stage) {
    const rec = plain(U.view(s).stage.recommended);
    assert.deepEqual(rec, wantStage(s));
    seen.add(rec.ids.join('+'));
  }
  assert.ok(seen.size >= 2, [...seen].join(' / '));
  const s = OPENED.stage.find((x) => x.choices.theme !== 'set');
  const at = (left) => U.view(Object.assign({}, s, { money: { decided: true, meeting: left, adjust: [], spend: [] } })).stage.recommended;
  assert.deepEqual(plain(at(1.0)), { ids: [], reason: R.texts.stageNone });
  assert.deepEqual(plain(at(20)), { ids: config.stage.options.map((o) => o.id), reason: R.texts.stage });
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
});

test('(2) 選び直せる：別のテーマ・司会・スポンサー・演出を選ぶと、それで決まる（recommended は変わらない）', () => {
  let plans = 0;
  for (const s of OPENED.plan.slice(0, 10)) {
    const v = U.view(s).plan;
    const other = v.themes.find((t) => t.id !== v.recommended.theme);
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
    if (s.air.hosts.some((id) => config.plan.hosts.find((h) => h.id === id).cost <= left)) {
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
    c.sim.balanced.themeWorth = { set: 99, next: 98, all: 97 };
    c.sim.balanced.sponsors = ['s2'];
    c.sim.balanced.offerWeights = { popularity: 0, skill: 0, buzz: 9 };
  }).engine;
  for (const k of ['plan', 'sponsor', 'stage']) {
    for (const s of OPENED[k].slice(0, 15)) assert.deepEqual(plain(W.view(s)[k].recommended), plain(U.view(s)[k].recommended), k);
  }
});

test('(4) balanced の AI の選択と同じでない年がある（企画会議・スポンサー営業・演出の発注）', () => {
  const diff = { plan: 0, sponsor: 0, stage: 0 };
  for (const k of Object.keys(diff)) {
    for (const s of OPENED[k]) {
      const rec = U.view(s)[k].recommended;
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

test('(5) notice：予算会議は回したあとだけ、ニュースは好調だけ { only: true, holdSec }。ほかの phase と回す前・不祥事は null（T-619 の3つの時を除く）', () => {
  const seen = {};
  let scandal = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const D = seed % 2 ? U : engineWith((c) => (c.news.boom.prob = 0.02)).engine; // 好調の年を増やしたエンジンも
    let s = D.create({ seed });
    for (let i = 0; i < 20000 && s.year <= 2 && s.phase !== 'ending'; i += 1) {
      const n = plain(D.view(s).notice);
      const acts = D.actions(s);
      let want = null;
      if (s.phase === 'budget' && s.meeting && s.meeting.spun) want = HOLD;
      if (s.phase === 'news' && s.news.kind === 'boom') want = HOLD;
      if (s.phase === 'booking' && s.booking.stage === 'spun') want = HOLD; // T-716（企画書16.8）：出演交渉のスロットの結果
      // T-619（11.3 (r3)）：打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあとも（前の期待：この3つは null）
      if (s.phase === 'offer' && s.cast.length >= Dopa.casting.need()) want = HOLD;
      if (s.phase === 'show' && s.show.index >= s.show.total) want = HOLD;
      if (s.phase === 'cut' && Dopa.money.left(s.money) >= 0) want = HOLD;
      if (s.phase === 'news' && s.news.kind === 'scandal') scandal += 1;
      assert.deepEqual(n, want, `seed ${seed} ${s.phase}`);
      // T-704：打診のそろったあとは、声がけの取り消し（releaseBooking）も後ろに出る（前の期待：proceed だけ）
      if (n) assert.deepEqual(plain(acts).filter((a) => !(s.phase === 'offer' && a.type === 'releaseBooking')), [{ type: 'proceed' }], '知らせだけの画面は proceed しか出せない');
      if (n) assert.equal(acts[0].type, 'proceed');
      seen[s.phase + (n ? ':notice' : '')] = true;
      s = D.apply(s, Dopa.sim.decide(s, 'balanced') || acts[0]).state;
    }
  }
  for (const k of ['budget', 'budget:notice', 'news:notice', 'plan', 'sponsor', 'booking', 'booking:notice', 'offer', 'offer:notice', 'stage', 'announce', 'order', 'show', 'show:notice', 'result', 'year']) assert.ok(seen[k], `${k} を通っていない`);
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
  const onlyNews = engineWith((c) => (c.notice.phases = c.notice.phases.filter((r) => r.phase === 'news'))).engine; // T-701：前の期待は train だけを残した
  assert.equal(onlyNews.view(budget).notice, null);
  assert.equal(U.view(s0).notice, null);
});

// ---------------------------------------------------------------------------
// (6) yearSeconds
// ---------------------------------------------------------------------------

test('(6) yearSeconds：知らせだけの画面の回数（予算会議の回したあと、好調）× noticeHold を足す', () => {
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
      // T-716：出演交渉の選んでいる途中は state.booking.rows[].picks（docs/api.md 12.9。候補の札は同じ）
      if (a.phase === 'booking') for (const p of [pa, pb]) for (const r of p.booking.rows) delete r.picks;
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

// ---------------------------------------------------------------------------
// (9) 主ボタンだけの人（T-708。sim の遊び方 mainButton）
// ---------------------------------------------------------------------------

test('(9) sim の遊び方 mainButton：1プレイの全部の画面で actions の先頭を選ぶ（開いたときのおすすめのまま）。縛りを破る年は5%以下、テーマも会社も1つに偏らない', () => {
  const rows = plain(Dopa.sim.many({ n: 60, policy: 'balanced', style: 'mainButton' }));
  const years = rows.flatMap((r) => r.yearRows);
  assert.ok(years.every((y) => y.booked === 0 || y.bookedAsRecommended));
  assert.ok(years.filter((y) => y.sponsorsBroken).length <= years.length * 0.05);
  const seen = { themes: {}, sponsors: {} };
  let n = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    let s = U.create({ seed });
    const got = [];
    while (s.phase !== 'ending') {
      const acts = U.actions(s);
      const a = s.phase === 'result' ? acts.find((x) => x.type === 'nextYear') || acts.find((x) => x.type === 'toEnding') : acts[0];
      if (s.phase === 'sponsor') {
        const ids = U.view(s).sponsor.recommended.ids.join('+');
        seen.themes[s.choices.theme] = (seen.themes[s.choices.theme] || 0) + 1;
        seen.sponsors[ids] = (seen.sponsors[ids] || 0) + 1;
        n += 1;
      }
      if (s.phase === 'result') got.push(s.judged.avgRating);
      s = U.apply(s, a).state;
    }
    assert.deepEqual(rows[seed - 1].yearRows.map((y) => y.avgRating), got, `seed ${seed}`);
  }
  // T-734（D-094 (f2)）：会社の組は s1+s2・s1+s4 の2通りになった（指名を出すのが s2 だけになったため。前の期待：3通り以上）
  for (const [k, x] of Object.entries(seen)) assert.ok(Object.keys(x).length >= (k === 'sponsors' ? 2 : 3) && Math.max(...Object.values(x)) <= n * 0.7, `${k} ${JSON.stringify(x)}`);
});
