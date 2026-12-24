// 企画会議・スポンサー営業・演出の発注のテスト（T-104。企画書2節「1年の流れ」・4節、docs/api.md 4節・4.4節・5節〜7節）。
// 期待する決まり（操作・イベントの並び・view の項目・予算の式）は docs/api.md から写す。
// 名前・額は config の仮の値なので、値そのものより決まりを見る。予算の式は、選んだものの値を config から自分で足して確かめる。
// 共通の完了条件 C6（純粋）・C7（actions は断られない）も、この3つの phase についてここで見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noPreselect } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
// T-606（企画書15.3。docs/api.md 11.3 (r1')）：企画会議・スポンサー営業・演出の発注は、おすすめを選んだ状態で開く。
// 「何も選んでいない」企画会議（テーマ・司会を外す操作はない）の決まり（blockers・先頭の操作）は、おすすめを選ばずに開くエンジン（P0）で見る。
// スポンサー・演出は、開いたあと選ばれているものを外して（選び直し）から見る（unpick）。開いたときの形は tests/engine/recommend-t606.test.mjs
const P0 = (() => {
  const D = loadEngine();
  noPreselect(D.config);
  return D.engine;
})();
const C = Dopa.calendar;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10) / 10; // お金は 0.1億円で丸める（config.money.decimals）

const PHASES = ['plan', 'sponsor', 'stage'];
const hostOf = (id) => config.plan.hosts.find((x) => x.id === id);
const sponsorOf = (id) => config.sponsor.options.find((x) => x.id === id);
const stageOf = (id) => config.stage.options.find((x) => x.id === id);
const visibleSponsors = config.sponsor.options.filter((x) => !x.spare);

// 1つ目の出せる操作で、phase が want になるまで進める（E を省けば U）
function until(state, want, steps = 500, E = U) {
  let s = state;
  for (let i = 0; i < steps && s.phase !== want; i += 1) s = E.apply(s, E.actions(s)[0]).state;
  assert.equal(s.phase, want);
  return s;
}

// T-606：スポンサー営業・演出の発注で、開いたときに選ばれているもの（おすすめ）を全部外す（toggleSponsor・toggleStage の選び直し）
function unpick(state) {
  let s = state;
  const v = U.view(s);
  const list = s.phase === 'sponsor' ? v.sponsor.options : v.stage.options;
  for (const o of list) if (o.picked) s = U.apply(s, s.phase === 'sponsor' ? { type: 'toggleSponsor', sponsor: o.id } : { type: 'toggleStage', stage: o.id }).state;
  return s;
}

// 予算会議のスロットのあと、前の年の差し引き（budgetPenalty）で、閉じたあとの残りを left にしてから閉じる
function withLeft(seed, left) {
  let s = until(U.create({ seed }), 'budget');
  s = U.apply(s, { type: 'spinBudget' }).state;
  s = Object.assign({}, s, { budgetPenalty: r1(s.meeting.amount - left) });
  s = U.apply(s, { type: 'proceed' }).state;
  assert.equal(U.view(s).budget.left, left);
  return s;
}

// 演出の発注まで進め、そのときの残りを left にする（企画会議では局アナを選び、スポンサーは選ばない）
function stageWithLeft(seed, left) {
  let s = until(withLeft(seed, r1(left + hostOf('ana').cost)), 'plan');
  s = U.apply(s, { type: 'pickTheme', theme: 'tear' }).state;
  s = U.apply(s, { type: 'pickHost', host: 'ana' }).state;
  s = unpick(until(U.apply(s, { type: 'proceed' }).state, 'sponsor')); // T-708：おすすめの会社を外す（花火を禁止する会社も選ばれるようになった）
  s = until(U.apply(s, { type: 'proceed' }).state, 'stage');
  // T-105：歌手の打診（演出の発注の前）で、承諾した歌手の出演料が使ったお金に入る（docs/api.md 4.4節）。
  // 演出の発注を開いたときの残りを left にするため、予算会議の額をその分だけ足し引きする
  const diff = r1(left - U.view(s).budget.left);
  s = Object.assign({}, s, { money: Object.assign({}, s.money, { meeting: r1(s.money.meeting + diff) }) });
  assert.equal(U.view(s).budget.left, left);
  return unpick(s); // T-606：開いたときのおすすめを外して、何も選んでいないところから見る
}

// テストの中だけで使う、決まった並びの乱数（エンジンの乱数とは別）
function lcg(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

// 出せる操作から乱数で選んで進める。onStep(before, action, result)
function randomRun(seed, { untilYear = 1, steps = 3000, onStep } = {}) {
  const rand = lcg(seed * 7919 + 13);
  let s = U.create({ seed });
  for (let i = 0; i < steps && s.year <= untilYear; i += 1) {
    const acts = U.actions(s);
    // T-109 から、更迭で終わり（finish のあと actions は空）になることがある
    if (!acts.length) break;
    // 選ぶ画面では、ときどき先へ進む（先頭は先へ進む操作）。そうでなければ乱数で選ぶ
    const a = PHASES.includes(s.phase) && rand() < 0.3 ? acts[0] : acts[Math.floor(rand() * acts.length)];
    const r = U.apply(s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}

// ---------------------------------------------------------------------------
// 完了条件1：企画会議
// ---------------------------------------------------------------------------

// T-606：「選ぶ前」は、おすすめを選ばずに開くエンジン（P0）で見る（前の期待：本物の config のエンジンで開いた直後が「選ぶ前」）
test('企画会議：テーマ3つと司会3つ（config）。選ぶ前は proceed が出ず、blockers に2つの理由。view の plan の形', () => {
  const U = P0;
  const s = until(U.create({ seed: 3 }), 'plan', 500, P0);
  const v = U.view(s);
  assert.equal(config.plan.themes.length, 3);
  assert.equal(config.plan.hosts.length, 3);
  assert.deepEqual(plain(v.plan.themes), config.plan.themes.map((t) => ({ id: t.id, name: t.name, effects: t.effectTexts, picked: false, favors: t.favors }))); // favors は T-603（11.2 (q6)）
  assert.deepEqual(plain(v.plan.hosts.map((h) => [h.id, h.name, h.cost, h.memo, h.picked, h.canPick])), config.plan.hosts.map((h) => [h.id, h.name, h.cost, h.memo, false, true]));
  assert.equal(v.plan.canProceed, false);
  assert.deepEqual(plain(v.plan.blockers), [config.plan.blockers.theme, config.plan.blockers.host]);
  assert.ok(!U.actions(s).some((a) => a.type === 'proceed'));
  assert.equal(U.apply(s, { type: 'proceed' }).events[0].type, 'rejected');
  assert.equal(v.sponsor, null);
  assert.equal(v.stage, null);
});

// T-606：片方だけ選んだ状態は、おすすめを選ばずに開くエンジン（P0）で見る（前の期待：本物の config のエンジン）
test('企画会議：pickTheme・pickHost は selected を出し、選び直せる。両方を選ぶと proceed が出る。片方だけなら blockers は残りの1つ', () => {
  const U = P0;
  let s = until(U.create({ seed: 4 }), 'plan', 500, P0);
  let r = U.apply(s, { type: 'pickTheme', theme: 'heisei' });
  assert.deepEqual(plain(r.events), [{ type: 'selected', what: 'theme', value: 'heisei' }]);
  s = r.state;
  let v = U.view(s);
  assert.deepEqual(plain(v.plan.themes.filter((t) => t.picked).map((t) => t.id)), ['heisei']);
  assert.deepEqual(plain(v.plan.blockers), [config.plan.blockers.host]);
  assert.equal(U.actions(s)[0].type, 'pickHost', '先頭はまだ選んでいない司会');
  s = U.apply(s, { type: 'pickTheme', theme: 'tear' }).state; // 選び直し
  r = U.apply(s, { type: 'pickHost', host: 'pop' });
  assert.deepEqual(plain(r.events), [{ type: 'selected', what: 'host', value: 'pop' }]);
  s = r.state;
  s = U.apply(s, { type: 'pickHost', host: 'big' }).state; // 選び直し
  v = U.view(s);
  assert.equal(v.plan.canProceed, true);
  assert.deepEqual(plain(v.plan.blockers), []);
  assert.deepEqual(plain(v.plan.themes.filter((t) => t.picked).map((t) => t.id)), ['tear']);
  assert.deepEqual(plain(v.plan.hosts.filter((h) => h.picked).map((h) => h.id)), ['big']);
  assert.deepEqual(plain(U.actions(s)[0]), { type: 'proceed' });
  assert.equal(v.budget.spent, 0, '選んでいるあいだは、まだ使ったお金に入らない（決まるのは proceed のとき）');
  // テーマだけ選ばずに司会を選んだときの blockers
  const s2 = U.apply(until(U.create({ seed: 4 }), 'plan', 500, P0), { type: 'pickHost', host: 'ana' }).state;
  assert.deepEqual(plain(U.view(s2).plan.blockers), [config.plan.blockers.theme]);
  assert.equal(U.actions(s2)[0].type, 'pickTheme');
});

test('企画会議：proceed で司会のギャラが使ったお金に入る。eventClosed（summary・delta −ギャラ）→ fed、履歴にお金の行', () => {
  let s = until(U.create({ seed: 5 }), 'plan');
  const before = U.view(s).budget;
  s = U.apply(s, { type: 'pickTheme', theme: 'next' }).state;
  s = U.apply(s, { type: 'pickHost', host: 'big' }).state;
  const r = U.apply(s, { type: 'proceed' });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed']);
  const closed = r.events[0];
  assert.equal(closed.key, 'plan');
  assert.equal(closed.next, 'year');
  assert.equal(closed.delta, -hostOf('big').cost);
  assert.ok(closed.summary.includes(config.plan.themes.find((t) => t.id === 'next').name));
  assert.ok(closed.summary.includes(hostOf('big').name));
  assert.deepEqual(plain(r.events[1].items), [{ day: s.day, dateLabel: C.dateLabel(s.day), kind: 'money', text: closed.summary, delta: -hostOf('big').cost, major: true, alert: false }]); // major・alert は T-609（自分で決めた支払いは目立たせない。D-085）
  const v = U.view(r.state);
  assert.equal(v.phase, 'year');
  assert.equal(v.plan, null);
  assert.equal(v.budget.spent, hostOf('big').cost);
  assert.equal(v.budget.total, before.total);
  assert.equal(v.budget.left, r1(before.total - hostOf('big').cost));
  assert.equal(v.budget.lastDelta, -hostOf('big').cost);
  assert.deepEqual(plain(v.budget.lines[v.budget.lines.length - 1]), { key: 'host', label: config.money.lineLabels.host.replace('{name}', hostOf('big').name), value: -hostOf('big').cost });
  assert.equal(v.feed[1].text, closed.summary, '履歴のいちばん新しい行（先頭は月の見出し）');
  assert.deepEqual(plain(r.state.choices), { theme: 'next', host: 'big', sponsors: [], stage: [] });
});

test('企画会議：司会は残りで払えるものだけ canPick（払えない司会の pickHost は断られる）。1つも払えないときは、いちばん安い司会だけ', () => {
  const s = until(withLeft(6, 1.0), 'plan');
  const v = U.view(s);
  for (const h of v.plan.hosts) assert.equal(h.canPick, h.cost <= 1.0, h.id);
  const hostActs = U.actions(s).filter((a) => a.type === 'pickHost').map((a) => a.host);
  assert.deepEqual(plain(hostActs), config.plan.hosts.filter((h) => h.cost <= 1.0).map((h) => h.id));
  const r = U.apply(s, { type: 'pickHost', host: 'big' });
  assert.equal(r.events[0].type, 'rejected');
  assert.equal(r.state, s);
  // ちょうど払える額は選べる
  const exact = until(withLeft(6, hostOf('pop').cost), 'plan');
  assert.ok(U.view(exact).plan.hosts.find((h) => h.id === 'pop').canPick);
  // 1つも払えない：いちばん安い司会だけ（先へ進めなくならない）
  const poor = until(withLeft(6, 0.1), 'plan');
  const cheapest = Math.min(...config.plan.hosts.map((h) => h.cost));
  assert.deepEqual(plain(U.view(poor).plan.hosts.filter((h) => h.canPick).map((h) => h.id)), config.plan.hosts.filter((h) => h.cost === cheapest).map((h) => h.id));
});

test('企画会議：知らないテーマ・司会、引数のない pickTheme は断られる（例外を投げない）', () => {
  const s = until(U.create({ seed: 7 }), 'plan');
  for (const a of [{ type: 'pickTheme', theme: 'nope' }, { type: 'pickTheme' }, { type: 'pickHost', host: 'nope' }, { type: 'pickHost' }, { type: 'toggleSponsor', sponsor: 's1' }, { type: 'toggleStage', stage: 'led' }]) {
    const r = U.apply(s, a);
    assert.equal(r.events.length, 1);
    assert.equal(r.events[0].type, 'rejected', JSON.stringify(a));
    assert.equal(r.state, s);
  }
});

// ---------------------------------------------------------------------------
// 完了条件2：スポンサー営業
// ---------------------------------------------------------------------------

// T-606：開いたときのおすすめを外してから見る（前の期待：開いた直後が0社）
test('スポンサー営業：選ぶ前から proceed が出る（0社でよい）。代わりのスポンサー（spare）は出さない。view の sponsor の形', () => {
  const s = unpick(until(U.create({ seed: 8 }), 'sponsor'));
  const v = U.view(s);
  assert.equal(v.sponsor.max, config.sponsor.max);
  assert.equal(config.sponsor.max, 2, '企画書2節「2社まで」');
  // T-707（docs/api.md 12.5）：条件の文 condition が、縛り binds と指名の歌手 nominee に替わった（中身は binds-t707.test.mjs）。condition は画面が替わる T-713 まで、縛りの文をつないで残す
  assert.deepEqual(
    plain(v.sponsor.options),
    visibleSponsors.map((x, i) => {
      const { binds, nominee } = plain(v.sponsor.options[i]);
      return { id: x.id, name: x.name, industry: x.industry, add: x.add, binds, nominee, condition: binds.map((b) => b.text).join('・'), picked: false, canPick: true };
    }),
  );
  assert.equal(v.sponsor.addTotal, 0);
  assert.deepEqual(plain(U.actions(s)[0]), { type: 'proceed' });
  assert.ok(config.sponsor.options.some((x) => x.spare), '代わりのスポンサーが config にある（T-106 が使う）');
  assert.equal(U.apply(s, { type: 'toggleSponsor', sponsor: config.sponsor.options.find((x) => x.spare).id }).events[0].type, 'rejected');
});

test('スポンサー営業：toggleSponsor は max 社まで。max 社選ぶとほかは canPick false（断られる）、選んだものは外せる', () => {
  let s = unpick(until(U.create({ seed: 9 }), 'sponsor')); // T-606：開いたときのおすすめを外してから
  let r = U.apply(s, { type: 'toggleSponsor', sponsor: 's2' });
  assert.deepEqual(plain(r.events), [{ type: 'selected', what: 'sponsor', value: 's2' }]);
  s = U.apply(r.state, { type: 'toggleSponsor', sponsor: 's4' }).state;
  let v = U.view(s);
  assert.deepEqual(plain(v.sponsor.options.filter((x) => x.picked).map((x) => x.id)), ['s2', 's4']);
  for (const o of v.sponsor.options) assert.equal(o.canPick, o.picked, o.id);
  assert.equal(v.sponsor.addTotal, r1(sponsorOf('s2').add + sponsorOf('s4').add));
  assert.deepEqual(plain(U.actions(s).filter((a) => a.type === 'toggleSponsor').map((a) => a.sponsor)), ['s2', 's4']);
  r = U.apply(s, { type: 'toggleSponsor', sponsor: 's1' });
  assert.equal(r.events[0].type, 'rejected');
  assert.equal(r.state, s);
  // 外す
  s = U.apply(s, { type: 'toggleSponsor', sponsor: 's2' }).state;
  v = U.view(s);
  assert.deepEqual(plain(v.sponsor.options.filter((x) => x.picked).map((x) => x.id)), ['s4']);
  assert.ok(v.sponsor.options.every((x) => x.canPick));
  assert.equal(v.sponsor.addTotal, sponsorOf('s4').add);
});

test('スポンサー営業：proceed で協賛が予算の合計に入る（config の add の合計）。eventClosed の delta ＋、履歴にお金の行', () => {
  let s = unpick(until(U.create({ seed: 10 }), 'sponsor')); // T-606：開いたときのおすすめを外してから
  const before = U.view(s).budget;
  s = U.apply(s, { type: 'toggleSponsor', sponsor: 's3' }).state;
  s = U.apply(s, { type: 'toggleSponsor', sponsor: 's1' }).state;
  const r = U.apply(s, { type: 'proceed' });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed']);
  const add = r1(sponsorOf('s1').add + sponsorOf('s3').add);
  assert.equal(r.events[0].delta, add);
  assert.ok(r.events[0].summary.includes(sponsorOf('s1').name) && r.events[0].summary.includes(sponsorOf('s3').name));
  assert.equal(r.events[1].items[0].kind, 'money');
  assert.equal(r.events[1].items[0].delta, add);
  const v = U.view(r.state);
  assert.equal(v.budget.total, r1(before.total + add));
  assert.equal(v.budget.spent, before.spent);
  assert.equal(v.budget.left, r1(before.left + add));
  // 内訳の行は config の並び（選んだ順によらない）で、合計の増減として＋
  const sp = v.budget.lines.filter((x) => x.key === 'sponsor');
  assert.deepEqual(plain(sp), ['s1', 's3'].map((id) => ({ key: 'sponsor', label: config.money.lineLabels.sponsor.replace('{name}', sponsorOf(id).name), value: sponsorOf(id).add })));
  assert.deepEqual(plain(r.state.choices.sponsors), ['s1', 's3']);
});

test('スポンサー営業：0社で proceed すると予算は変わらず、eventClosed の delta は0、履歴の行はお金の行にしない（delta null）', () => {
  const s = unpick(until(U.create({ seed: 11 }), 'sponsor')); // T-606：開いたときのおすすめを外してから（0社で proceed）
  const before = U.view(s).budget;
  const r = U.apply(s, { type: 'proceed' });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed']);
  assert.equal(r.events[0].delta, 0);
  assert.equal(r.events[0].summary, config.feedTexts.sponsorNone);
  assert.equal(r.events[1].items[0].kind, 'event');
  assert.equal(r.events[1].items[0].delta, null);
  assert.deepEqual(plain(U.view(r.state).budget), plain(before));
});

// 前の期待（T-706 まで）：条件 condition を genRating・avgRating・rookieCount・genreCount・none のキーと値で持つ
test('スポンサー：縛りは config に、種類のキーと値で持つ（企画書15.6・16.7 の3種類。1社に2つまで）', () => {
  const genres = config.genres.map((g) => g.key);
  const tiers = config.tiers.map((t) => t.key);
  const slots = config.booking.slots.map((x) => x.key);
  const ids = new Set();
  for (const x of config.sponsor.options) {
    assert.ok(!ids.has(x.id), x.id);
    ids.add(x.id);
    assert.ok(typeof x.name === 'string' && x.name && typeof x.industry === 'string' && x.industry, x.id);
    assert.ok(typeof x.add === 'number' && x.add > 0, x.id);
    assert.equal(typeof x.spare, 'boolean');
    assert.ok(!('condition' in x), x.id);
    assert.ok(x.binds.length <= 2 && (x.spare ? x.binds.length === 0 : x.binds.length >= 1), x.id);
    for (const b of x.binds) {
      assert.ok(['nominate', 'castCount', 'stageBan'].includes(b.key), `${x.id} ${b.key}`);
      if (b.key === 'nominate' && b.slots) assert.ok(b.slots.length && b.slots.every((k) => slots.includes(k)), x.id);
      if (b.key === 'castCount') {
        assert.ok(Number.isInteger(b.value) && b.value >= 1 && b.value <= config.cast.perTeam * 2 && b.label, x.id);
        assert.ok((b.genres || []).length + (b.tiers || []).length > 0, x.id);
        assert.ok((b.genres || []).every((g) => genres.includes(g)) && (b.tiers || []).every((t) => tiers.includes(t)), x.id);
      }
      if (b.key === 'stageBan') assert.ok(config.stage.options.some((o) => o.id === b.stage), x.id);
    }
    const fit = config.sponsor.industryFit[x.industry];
    assert.ok(fit && fit.genres.every((g) => genres.includes(g)) && fit.tiers.every((t) => tiers.includes(t)), x.industry);
  }
  // docs/api.md 3節の見本の id（s1〜s4 と代わりの s5）
  assert.deepEqual(visibleSponsors.map((x) => x.id), ['s1', 's2', 's3', 's4']);
  assert.deepEqual(config.sponsor.options.filter((x) => x.spare).map((x) => x.id), ['s5']);
});

// ---------------------------------------------------------------------------
// 完了条件3：演出の発注
// ---------------------------------------------------------------------------

test('演出の発注：選んだあとの残りで買えるものだけ canPick。restAfter は残り − 選んだ代金。買えないものの toggleStage は断られる', () => {
  // 残りを LED ＋ オーケストラの代金ちょうどにする：LED を選ぶと残りはオーケストラの代金。オーケストラは買えて、それを選ぶと残り 0 で、花火もドローンも買えない
  // （T-121：代金を config で動かしたので、残りを固定の 2.7億（LED 1.5 ＋ オーケストラ 1.2 のころの値）から代金の和に直した。見ていることは同じ）
  const LEFT = r1(stageOf('led').cost + stageOf('orch').cost);
  // T-617（企画書15.2a）：最初の顔ぶれが名物歌手になり乱数の順が変わって、seed 12 の予算会議の額（4億）が残りの 4.5億に届かなくなったので、
  // 届く seed 15（5億）にした（足場。見ていることは同じ）
  let s = stageWithLeft(15, LEFT);
  let v = U.view(s);
  assert.equal(v.stage.restAfter, LEFT);
  assert.deepEqual(plain(v.stage.options.map((o) => [o.id, o.name, o.cost, o.effect, o.picked])), config.stage.options.map((o) => [o.id, o.name, o.cost, o.effectText, false]));
  for (const o of v.stage.options) assert.equal(o.canPick, o.cost <= LEFT, o.id);
  assert.deepEqual(plain(U.actions(s)[0]), { type: 'proceed' });
  let r = U.apply(s, { type: 'toggleStage', stage: 'led' });
  assert.deepEqual(plain(r.events), [{ type: 'selected', what: 'stage', value: 'led' }]);
  s = r.state;
  v = U.view(s);
  const rest1 = r1(LEFT - stageOf('led').cost);
  assert.equal(v.stage.restAfter, rest1);
  for (const o of v.stage.options) assert.equal(o.canPick, o.picked || o.cost <= rest1, o.id);
  s = U.apply(s, { type: 'toggleStage', stage: 'orch' }).state;
  v = U.view(s);
  const rest2 = r1(rest1 - stageOf('orch').cost);
  assert.equal(v.stage.restAfter, rest2);
  for (const o of v.stage.options) assert.equal(o.canPick, o.picked || o.cost <= rest2, o.id);
  r = U.apply(s, { type: 'toggleStage', stage: 'drone' });
  assert.equal(r.events[0].type, 'rejected');
  assert.equal(r.state, s);
  assert.deepEqual(plain(U.actions(s).filter((a) => a.type === 'toggleStage').map((a) => a.stage)), ['led', 'orch']);
  // 外すと、また買える
  s = U.apply(s, { type: 'toggleStage', stage: 'led' }).state;
  v = U.view(s);
  assert.equal(v.stage.restAfter, r1(LEFT - stageOf('orch').cost));
  assert.ok(v.stage.options.find((o) => o.id === 'drone').canPick);
  assert.equal(v.budget.spent, U.view(stageWithLeft(15, LEFT)).budget.spent, '選んでいるあいだは、まだ使ったお金に入らない');
});

test('演出の発注：proceed で代金が使ったお金に入る。eventClosed の delta −代金、履歴にお金の行。0個なら予算は変わらず delta 0', () => {
  // T-105 から、打診の出演料で残りが減るので、演出の発注を開いたときの残りを決めて始める（花火とドローンが買える額）
  let s = stageWithLeft(13, 3.0);
  const before = U.view(s).budget;
  s = U.apply(s, { type: 'toggleStage', stage: 'fire' }).state;
  s = U.apply(s, { type: 'toggleStage', stage: 'drone' }).state;
  const r = U.apply(s, { type: 'proceed' });
  const cost = r1(stageOf('fire').cost + stageOf('drone').cost);
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed']);
  assert.equal(r.events[0].key, 'stage');
  assert.equal(r.events[0].delta, -cost);
  assert.equal(r.events[1].items[0].kind, 'money');
  assert.equal(r.events[1].items[0].delta, -cost);
  const v = U.view(r.state);
  assert.equal(v.stage, null);
  assert.equal(v.budget.spent, r1(before.spent + cost));
  assert.equal(v.budget.left, r1(before.left - cost));
  assert.equal(v.budget.total, before.total);
  assert.deepEqual(plain(v.budget.lines.filter((x) => x.key === 'stage')), ['fire', 'drone'].map((id) => ({ key: 'stage', label: config.money.lineLabels.stage.replace('{name}', stageOf(id).name), value: -stageOf(id).cost })));
  assert.deepEqual(plain(r.state.choices.stage), ['fire', 'drone']);

  const none = U.apply(stageWithLeft(13, 3.0), { type: 'proceed' });
  assert.equal(none.events[0].delta, 0);
  assert.equal(none.events[0].summary, config.feedTexts.stageNone);
  assert.equal(none.events[1].items[0].delta, null);
  assert.deepEqual(plain(U.view(none.state).budget), plain(before));
});

// ---------------------------------------------------------------------------
// 完了条件4：予算の view が docs/api.md 4.4節の式どおり（選んだものの値を config から足して確かめる）
// ---------------------------------------------------------------------------

test('予算：合計 ＝ 予算会議の額 − 前の年の差し引き ＋ 協賛、使ったお金 ＝ 司会 ＋ 声がけ料と残り（T-703）＋ 出場者のギャラ（T-105）＋ 演出、残り ＝ 合計 − 使ったお金。lines の並びと符号', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    let amount = null;
    let penalty = 0;
    const patchPenalty = seed % 5 === 0 ? 0.5 : 0;
    const picked = { host: null, sponsors: [], stage: [] };
    let castSpent = 0; // 打診で承諾した歌手の提示した額（offered の amount。docs/api.md 4.4節）
    // T-106：スポンサーのニュース（好調 ＋・不祥事 −・代わり ＋）、急な話の出演料、ケチ進行の削り方も 4.4節の式に入る。
    // 合計の増減は eventClosed（news）の delta と cutDone（reuseSet・borrow）の gain、使ったお金は guestDecided の cost と
    // cutDone（host・singer・stage・guest）の gain（使ったお金が gain だけ減る）から、イベントを読んで足す
    let newsAdj = 0;
    let otherSpent = 0;
    const rand = lcg(seed);
    let s = until(U.create({ seed }), 'budget');
    s = U.apply(s, { type: 'spinBudget' }).state;
    amount = s.meeting.amount;
    s = Object.assign({}, s, { budgetPenalty: patchPenalty });
    penalty = patchPenalty;
    for (let i = 0; i < 3000 && s.phase !== 'show'; i += 1) {
      const acts = U.actions(s);
      const a = PHASES.includes(s.phase) && rand() < 0.3 ? acts[0] : acts[Math.floor(rand() * acts.length)];
      if (a.type === 'proceed' && s.phase === 'plan') picked.host = s.draft.host;
      if (a.type === 'proceed' && s.phase === 'sponsor') picked.sponsors = s.draft.sponsors.slice();
      if (a.type === 'proceed' && s.phase === 'stage') picked.stage = s.draft.stage.slice();
      const res = U.apply(s, a);
      for (const e of res.events) {
        if (e.type === 'offered' && e.answer === 'accept') castSpent += e.amount;
        // T-703（企画書16.3・16.7）：声がけ料と、発表で払う残り（取り分け）は、声がけ会議を閉じたときから使ったお金に入る
        if (e.type === 'bookingClosed') castSpent += e.deposit + e.rest;
        // T-704（企画書16.3）：声がけを外すと違約金を払い、取り分けた残りは払わない（delta は残りの増減）。枠を動かすと調整費
        if (e.type === 'bookingReleased') castSpent -= e.delta;
        if (e.type === 'bookingMoved') castSpent += e.cost;
        // T-707（企画書15.6）：縛りを破って降りられたスポンサーの協賛は、合計から引く（行 broken）
        if (e.type === 'sponsorBroken') newsAdj -= e.amount;
        // T-706（企画書16.7）：打診の前の活動自粛は、取り分けた残りを払わない（delta。声がけ料は戻らない）。打診のあとは下の trouble
        if (e.type === 'suspended') castSpent -= e.delta;
        if (e.type === 'eventClosed' && e.key === 'news') newsAdj += e.delta;
        if (e.type === 'guestDecided') otherSpent += e.cost;
        // T-107：降板の手当て（代役のギャラ、降板した歌手の出演料の戻り）は eventClosed（trouble）の delta だけ使ったお金が減る
        if (e.type === 'eventClosed' && e.key === 'trouble') otherSpent -= e.delta;
        if (e.type === 'cutDone') {
          if (e.kind === 'reuseSet' || e.kind === 'borrow') newsAdj += e.gain;
          else otherSpent -= e.gain;
        }
      }
      s = res.state;
      const v = U.view(s).budget;
      if (!v.decided) continue;
      const done = s.done;
      const total = r1(amount - penalty + newsAdj + (done.includes('sponsor') ? picked.sponsors.reduce((x, id) => x + sponsorOf(id).add, 0) : 0));
      const spent = r1((done.includes('plan') ? hostOf(picked.host).cost : 0) + castSpent + otherSpent + (done.includes('stage') ? picked.stage.reduce((x, id) => x + stageOf(id).cost, 0) : 0));
      assert.equal(v.total, total, `seed ${seed} total`);
      assert.equal(v.spent, spent, `seed ${seed} spent`);
      assert.equal(v.left, r1(total - spent), `seed ${seed} left`);
      // lines：予算会議の額 → 合計の増減（＋も−も）→ 使ったお金（負の数）。足すと残り
      const keys = v.lines.map((x) => x.key);
      assert.equal(keys[0], 'meeting');
      const SPEND = ['host', 'singer', 'stage', 'guest', 'booking', 'bookingRest', 'adjust', 'bookingPenalty']; // adjust・bookingPenalty は T-704（調整費・違約金）、guest は T-106（出演料と違約金）、booking・bookingRest は T-703（声がけ料と残り）
      const firstSpend = keys.findIndex((k) => SPEND.includes(k));
      if (firstSpend >= 0) assert.ok(keys.slice(firstSpend).every((k) => SPEND.includes(k)), keys.join(','));
      for (const x of v.lines) {
        if (SPEND.includes(x.key)) assert.ok(x.value < 0);
        if (['sponsor', 'meeting', 'boom', 'reuseSet', 'borrow'].includes(x.key)) assert.ok(x.value > 0, x.key);
        if (['penalty', 'scandal', 'broken'].includes(x.key)) assert.ok(x.value < 0, x.key);
      }
      // + 0：小数の足し算が −0 に丸まることがある（出演料の行が増えて起きるようになった）ので、0 にそろえて比べる
      assert.equal(r1(v.lines.reduce((a2, x) => a2 + x.value, 0)) + 0, v.left + 0, `seed ${seed} lines の合計`);
      // 負の行のうち、合計の増減（前の年の差し引き・不祥事の撤退（T-106）・縛りを破って撤退（T-707））でないものが使ったお金
      assert.equal(r1(v.lines.filter((x) => x.value < 0 && !['penalty', 'scandal', 'broken'].includes(x.key)).reduce((a2, x) => a2 - x.value, 0)) + 0, v.spent + 0);
    }
    assert.equal(s.phase, 'show');
  }
});

// ---------------------------------------------------------------------------
// 完了条件6：効き目の値は config（使うのは T-108）
// ---------------------------------------------------------------------------

test('効き目：テーマ・司会・演出の効き目の数値が config にある（世代・ジャンル・格のキーは config の表のもの）', () => {
  const gens = config.generations.map((g) => g.key);
  const genres = config.genres.map((g) => g.key);
  const tiers = config.tiers.map((t) => t.key);
  const scope = (x) => {
    if (x === null) return;
    assert.ok(typeof x.value === 'number' && x.value > 0);
    assert.ok(x.genres !== null || x.tiers !== null, 'ジャンルか格のどちらか');
    if (x.genres) assert.ok(x.genres.every((g) => genres.includes(g)));
    if (x.tiers) assert.ok(x.tiers.every((t) => tiers.includes(t)));
  };
  assert.deepEqual(config.plan.themes.map((t) => t.id), ['tear', 'heisei', 'next']); // docs/api.md 3節の見本の id
  for (const t of config.plan.themes) {
    assert.ok(Array.isArray(t.effectTexts) && t.effectTexts.length > 0);
    const keys = Object.keys(t.effect.generations);
    assert.ok(keys.length > 0 && keys.every((g) => gens.includes(g)), t.id);
    for (const g of keys) assert.ok(t.effect.generations[g] > 0);
    scope(t.effect.grade);
    scope(t.effect.buzz);
  }
  assert.deepEqual(config.plan.hosts.map((h) => h.id), ['big', 'pop', 'ana']);
  for (const h of config.plan.hosts) {
    assert.ok(typeof h.cost === 'number' && h.cost > 0);
    assert.ok(typeof h.boost === 'number' && h.boost >= 0);
    assert.ok(typeof h.memo === 'string' && h.memo);
  }
  // 大物ほど視聴率に効くがギャラが高い（企画書2節）
  const byCost = config.plan.hosts.slice().sort((a, b) => a.cost - b.cost);
  for (let i = 1; i < byCost.length; i += 1) assert.ok(byCost[i].boost > byCost[i - 1].boost);
  assert.equal(config.plan.hosts.filter((h) => h.anchor).length, 1, 'ケチ進行で替える先の局アナが1人');
  assert.deepEqual(config.stage.options.map((o) => o.id), ['led', 'orch', 'fire', 'drone']);
  for (const o of config.stage.options) {
    assert.ok(typeof o.cost === 'number' && o.cost > 0);
    assert.ok(typeof o.effectText === 'string' && o.effectText);
    assert.ok(['all', 'genres', 'ootori'].includes(o.effect.target), o.id);
    assert.ok(typeof o.effect.value === 'number' && o.effect.value > 0);
    if (o.effect.target === 'genres') assert.ok(o.effect.genres.length > 0 && o.effect.genres.every((g) => genres.includes(g)));
    else assert.equal(o.effect.genres, null);
  }
});

// ---------------------------------------------------------------------------
// 完了条件7：view の next.daysUntil
// ---------------------------------------------------------------------------

test('next.daysUntil：1年目の4月1日（day 0）で予算会議まで 2', () => {
  const v = U.view(U.create({ seed: 1 }));
  assert.equal(v.date.day, 0);
  assert.equal(v.next.key, 'budget');
  assert.equal(v.next.daysUntil, 2);
});

test('next.daysUntil：どの日でも next.day − date.day と同じ。result では next ごと null', () => {
  for (const seed of [1, 2, 3, 4]) {
    let sawResult = false;
    randomRun(seed, {
      untilYear: 2,
      onStep: (before, a, r) => {
        const v = U.view(r.state);
        if (r.state.phase === 'result') {
          sawResult = true;
          assert.equal(v.next, null);
          return;
        }
        if (v.next === null) return;
        assert.equal(v.next.daysUntil, v.next.day - v.date.day);
        assert.ok(v.next.daysUntil >= 0);
      },
    });
    assert.ok(sawResult, `seed ${seed}`);
  }
});

// ---------------------------------------------------------------------------
// C6・C7：この3つの phase で、純粋・同じシードで同じ・乱数を引かない・JSON で往復・actions は断られない
// ---------------------------------------------------------------------------

test('C6・C7：乱数で選んで2年進めても、actions の操作は断られず、apply は state を書き換えず、JSON で往復できる', () => {
  for (let seed = 1; seed <= 25; seed += 1) {
    randomRun(seed, {
      untilYear: 2,
      onStep: (before, a, r) => {
        assert.ok(!r.events.some((e) => e.type === 'rejected'), `seed ${seed} ${before.phase} ${JSON.stringify(a)}`);
        if (!PHASES.includes(before.phase)) return;
        for (const x of U.actions(before)) {
          const json = JSON.stringify(before);
          const rr = U.apply(before, x);
          assert.equal(JSON.stringify(before), json, '渡した state を書き換えない');
          assert.ok(!rr.events.some((e) => e.type === 'rejected'), `${before.phase} ${JSON.stringify(x)}`);
          assert.equal(rr.state.rng, before.rng, '選ぶ操作と決めて先へは乱数を引かない');
        }
        assert.deepEqual(JSON.parse(JSON.stringify(r.state)), plain(r.state));
        assert.deepEqual(plain(U.apply(JSON.parse(JSON.stringify(before)), a)), plain(r));
      },
    });
  }
});

test('C6：同じシードと同じ操作の並びなら同じ state とイベント。view・actions を挟んでも結果は変わらない', () => {
  const trace = (seed, withViews) => {
    const out = [];
    const end = randomRun(seed, {
      untilYear: 2,
      onStep: (b, a, r) => {
        if (withViews) for (let i = 0; i < 2; i += 1) {
          U.view(r.state);
          U.actions(r.state);
        }
        out.push(r.events);
      },
    });
    return plain({ end, out });
  };
  assert.deepEqual(trace(5, false), trace(5, false));
  assert.deepEqual(trace(5, true), trace(5, false));
  const s = until(U.create({ seed: 5 }), 'plan');
  const json = JSON.stringify(s);
  U.view(s);
  U.actions(s);
  assert.equal(JSON.stringify(s), json);
});
