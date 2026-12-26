// スポンサーのニュース・急な話・ケチ進行のテスト（T-106。企画書2節「勝手に起きるもの」「ケチ進行」、D-019・D-021、
// docs/api.md 4.3節・4.4節・5節〜7節の news・guest・cut）。
// 期待する決まり（操作・イベントの並び・view の項目）は docs/api.md から写す。確率と額は config の仮の値なので、値そのものより決まりを見る。
// 確率を 0 や 1 にした別のエンジン（loadEngine で読み直して config を書き換えたもの）で、起きる日と中身を決めて確かめる。
// 共通の完了条件 C6（純粋）・C7（actions は断られない）も、この3つの phase についてここで見る。
// 宿題 H-010 (2)：出場歌手の発表に入るときと swapTeam・proceed で state.rng が変わらないことも、ここで見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, m5Values, noPreselect } = require('../helpers/engine.js');
const { offerPlan } = require('../helpers/plan.js'); // T-721（企画書16.9）
const { beforeCards, withCard } = require('../helpers/offer.js'); // T-717：頼めるのは札の歌手だけ（企画書16.8）

// T-606（企画書15.3。docs/api.md 11.3 (r1')）：このファイルは actions()[0] で歩いて、T-605 までに決めたシードの場面（スポンサーなしの年・降板やケチ進行のある年など）を使う。
// おすすめを選んだ状態で開くと歩き方が変わるので、おすすめを選ばずに開くエンジンにする（noPreselect。見ていることは同じ。開いたときのおすすめは recommend-t606.test.mjs）
const Dopa = loadEngine();
noPreselect(Dopa.config);
const U = Dopa.engine;
const C = Dopa.calendar;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10) / 10 + 0; // お金は 0.1億円で丸める（config.money.decimals）

const dayOf = (key) => C.dayIndex(config.calendar.eventDates[key]);
const SPONSOR_DAY = dayOf('sponsor');
const STAGE_DAY = dayOf('stage');
const ANNOUNCE_DAY = dayOf('announce');
const ORDER_DAY = dayOf('order');
const SHOW_DAY = dayOf('show');
const CUT_KINDS = ['host', 'singer', 'stage', 'guest', 'reuseSet', 'borrow']; // docs/api.md 3節「ケチ進行の削り方」
const sponsorOf = (id) => config.sponsor.options.find((x) => x.id === id);
const SPARE = config.sponsor.options.find((x) => x.spare);
const GUEST = config.guest.options[0];

// 確率を書き換えた別のエンジン（このテストの中だけ。本物の config は変えない）
function engineWith(patch) {
  const D = loadEngine();
  noPreselect(D.config); // T-606（上の注）
  patch(D.config);
  return D;
}

// T-107：トラブル（打診を閉じた翌日から毎日の抽選）を起こさない。確率を0にするので乱数も引かない（rng.chance の決まり）。
// このファイルのニュース・急な話・ケチ進行を見るエンジンは、トラブルの抽選と画面が混ざらないように、これを足す（トラブルは trouble.test.mjs）
function noTrouble(c) {
  c.trouble.light.prob = 0;
  c.trouble.heavy.dayCap = 0;
  c.trouble.suspension.rate = 0; // T-706：活動自粛も止める
}

// テストの中だけで使う、決まった並びの乱数（エンジンの乱数とは別）
function lcg(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

// 方針（policy(state, acts) → action）で、stop(state) が true になるか年が変わるまで進める。onStep(before, action, result)
function play(E, state, { policy, stop, onStep, steps = 4000 } = {}) {
  let s = state;
  const year = s.year;
  for (let i = 0; i < steps && s.year === year; i += 1) {
    if (stop && stop(s)) return s;
    const acts = E.actions(s);
    const a = policy ? policy(s, acts) : acts[0];
    const r = E.apply(s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}

// スポンサー営業では先頭から n 社を選んで進み、ほかは先頭の操作で進む方針
function withSponsors(n) {
  return (s, acts) => {
    if (s.phase === 'sponsor' && s.draft.sponsors.length < n) return acts.find((a) => a.type === 'toggleSponsor' && !s.draft.sponsors.includes(a.sponsor));
    return acts[0];
  };
}

// 出演交渉（T-707・T-716。企画書15.6・16.8）：指名の歌手（必ずその枠の候補にいる）を選んで確定する。ここを空けたり、でたらめに選んだりすると、指名を破って
// スポンサーがみな降り、このファイルが見るニュース・急な話（お金が要る）がほとんど起きなくなる
function keepNominees(s, acts) {
  const picked = s.booking.rows.flatMap((r) => r.picks);
  const cards = s.booking.rows.flatMap((r) => r.cards.map((c) => c.singerId)); // T-734：指名の歌手の札は8月の回だけ
  const next = Dopa.binds.active(s).find((x) => x.key === 'nominate' && cards.includes(x.singerId) && !picked.includes(x.singerId));
  return next ? acts.find((a) => a.type === 'toggleCandidate' && a.singerId === next.singerId) : acts[0];
}

// 予算会議を閉じたあとの残りを動かす（予算会議の額を書き換える）
function addMeeting(s, diff) {
  return Object.assign({}, s, { money: Object.assign({}, s.money, { meeting: r1(s.money.meeting + diff) }) });
}

// ---------------------------------------------------------------------------
// 完了条件1・7：勝手に起きる抽選の期間と回数（多数のシード）。D-021
// ---------------------------------------------------------------------------

// 方針：スポンサーは0〜2社をシードで変え、ほかの選択は乱数で選ぶ（打診・演出・急な話・ニュースも）
function randomPolicy(seed) {
  const rand = lcg(seed * 7919 + 17);
  const want = seed % 3;
  return (s, acts) => {
    if (s.phase === 'sponsor') {
      if (s.draft.sponsors.length < want) return acts.find((a) => a.type === 'toggleSponsor' && !s.draft.sponsors.includes(a.sponsor));
      return acts[0];
    }
    if (s.phase === 'year' || s.phase === 'budget') return acts[0];
    if (s.phase === 'booking') return keepNominees(s, acts);
    return rand() < 0.4 ? acts[0] : acts[Math.floor(rand() * acts.length)];
  };
}

function yearLog(E, seed, policy) {
  const log = { news: [], guest: [], missed: [], cut: 0, opensPerAdvance: [], sponsorsAt: [] };
  play(E, E.create({ seed }), {
    policy: policy || randomPolicy(seed),
    onStep: (before, a, r) => {
      const opened = r.events.filter((e) => e.type === 'eventOpened');
      if (a.type === 'advance') log.opensPerAdvance.push(opened.length);
      for (const e of opened) {
        if (e.key === 'news') log.news.push({ day: e.day, detail: e.detail, sponsors: before.choices.sponsors.slice(), done: before.done.slice() });
        if (e.key === 'guest') log.guest.push({ day: e.day, done: before.done.slice() });
        if (e.key === 'cut') log.cut += 1;
      }
      for (const e of r.events) {
        if (e.type !== 'fed') continue;
        for (const it of e.items) if (it.text === config.feedTexts.guestMissed.replace('{what}', GUEST.what).replace('{name}', GUEST.name)) log.missed.push(it.day);
      }
    },
  });
  return log;
}

test('抽選の期間：好調・不祥事はスポンサー営業のあと契約したスポンサーがいる年だけ、それぞれ1年に1回まで。急な話は演出の発注の翌日〜曲順の発表の前、1年に1回まで（多数のシード）', () => {
  const n = 240;
  let boomYears = 0;
  let scandalYears = 0;
  let guestYears = 0;
  let missedYears = 0;
  const guestDays = new Set();
  for (let seed = 1; seed <= n; seed += 1) {
    const log = yearLog(Dopa.engine, seed);
    // 1日に開く画面は1つまで（1回の advance で eventOpened は1つまで）
    assert.ok(log.opensPerAdvance.every((k) => k <= 1));
    const booms = log.news.filter((x) => x.detail.kind === 'boom');
    const scandals = log.news.filter((x) => x.detail.kind === 'scandal');
    assert.ok(booms.length <= 1 && scandals.length <= 1, `seed ${seed}`);
    for (const x of log.news) {
      assert.ok(x.done.includes('sponsor'), 'スポンサー営業のあと');
      assert.ok(x.day > SPONSOR_DAY && x.day < SHOW_DAY);
      assert.ok(x.sponsors.length > 0, '契約したスポンサーがいる');
      assert.ok(x.sponsors.includes(x.detail.sponsorId));
    }
    for (const x of scandals) {
      // 代わりのスポンサーを除いて、協賛のいちばん大きいスポンサー（同じなら config の並び）
      const regular = config.sponsor.options.filter((o) => !o.spare && x.sponsors.includes(o.id));
      const best = regular.reduce((b, o) => (o.add > b.add ? o : b), regular[0]);
      assert.equal(x.detail.sponsorId, best.id);
      assert.equal(x.detail.delta, -best.add);
    }
    for (const x of booms) assert.equal(x.detail.delta, config.news.boom.add);
    // 急な話：画面か見送りの行か、どちらか1回まで。期間は演出の発注の翌日〜曲順の発表の前
    assert.ok(log.guest.length + log.missed.length <= 1, `seed ${seed}：急な話が2回`);
    for (const x of log.guest) assert.ok(x.done.includes('stage'));
    for (const day of log.guest.map((x) => x.day).concat(log.missed)) {
      assert.ok(day > STAGE_DAY && day < ORDER_DAY, `seed ${seed} day ${day}`);
      guestDays.add(day);
    }
    if (booms.length) boomYears += 1;
    if (scandals.length) scandalYears += 1;
    if (log.guest.length + log.missed.length) guestYears += 1;
    if (log.missed.length) missedYears += 1;
  }
  // スポンサーなしの年（シードの3分の1）にはニュースが起きないので、起きた年は3分の2より少ない。起きることはある
  assert.ok(boomYears > 0 && boomYears < (n * 2) / 3, `好調 ${boomYears}`);
  assert.ok(scandalYears > 0 && scandalYears < (n * 2) / 3, `不祥事 ${scandalYears}`);
  // D-021：予定の日に置かない（起きた日がばらける）。起きない年もある
  assert.ok(guestYears > n * 0.3 && guestYears < n * 0.9, `急な話 ${guestYears}`);
  assert.ok(guestDays.size > 15, `急な話の日 ${guestDays.size}通り`);
  assert.ok(missedYears < guestYears);
});

test('抽選の期間（確率を1にしたエンジン）：好調は契約の翌日、急な話は演出の発注の翌日に起きる。スポンサーなしの年はニュースが起きない', () => {
  const E = engineWith((c) => {
    c.news.boom.prob = 1;
    c.news.scandal.prob = 0;
    c.guest.prob = 1;
    noTrouble(c);
  }).engine;
  for (const seed of [1, 2, 3]) {
    const withS = yearLog(E, seed, withSponsors(1));
    assert.equal(withS.news.length, 1);
    assert.equal(withS.news[0].day, SPONSOR_DAY + 1);
    assert.equal(withS.guest.length + withS.missed.length, 1);
    assert.equal(withS.guest.length ? withS.guest[0].day : withS.missed[0], STAGE_DAY + 1);
    const none = yearLog(E, seed, (s, acts) => acts[0]);
    assert.equal(none.news.length, 0, 'スポンサーなしの年');
  }
});

// 宿題 H-011 (3)：コミット 98b0ba9（T-105。勝手に起きる抽選がまだなかった）のエンジンで、同じシード・同じ操作（actions の先頭、
// スポンサーは withSponsors(2)）で止めた点の state.rng。98b0ba9 の src/engine を git show で取り出して回した値（2026-12-13、T-107）。
// 抽選の期間の前に乱数を引かないなら、いまのエンジンでもこの値と同じになる。確率に関係なく毎日引く壊し方（確率0でも引く）は、
// 確率を0にしたエンジンとの比べだけでは落ちないので、この固定の値で落とす。
//   offer：打診を閉じたあとの year（本物の config のエンジン。トラブルの抽選は打診を閉じた翌日から）
//   stage：演出の発注を閉じたあとの year（トラブルだけ確率0にしたエンジン。スポンサーなしの年は急な話・ニュースの期間の前）
//   sponsor：スポンサー営業（2社）を閉じたあとの year（本物の config のエンジン）
const RNG_AT_98B0BA9 = {
  4: { offer: 1018813653, stage: 2906744363, sponsor: 2993414460 },
  5: { offer: 514860378, stage: 3602521231, sponsor: 3625250131 },
  6: { offer: 323036788, stage: 2338849892, sponsor: 4193144605 },
};

// T-120（D-034）でおまかせ（actions の先頭）が世代も見るようになり、選ぶ歌手（断られる回数＝乱数を引く回数）が変わった。
// 98b0ba9 と同じ操作にするため、ここのエンジンはどれもおまかせの世代の分を 0（T-105 の選び方。T-120 の完了条件4 (d) で同じと確かめている）にする。
// 見ていること（起きうる期間の前は乱数を引かない・固定の値と同じ）は同じ
// T-729（企画書16.10）：人数を決める値（offer.auto.generationPicks）はなくなったので、世代の分の決め方そのものを外す
function t105Auto(D) {
  D.casting.generationPick = () => null;
  return D;
}
// 固定の値は育成スピンのない暦（T-152 まで）で測った値。T-153〜T-700 のあいだは、育成スピンの予定のイベントを config から外して比べていた（noTrain）。
// T-701（企画書16.1。D-073）で育成スピンがなくなったので、外さなくても固定の値と同じになる（乱数の引く順が T-152 の順に戻った）

test('乱数の順：起きうる期間の前は乱数を引かない（確率を0にしたエンジンと同じ state。止めた点の state.rng が 98b0ba9 の固定の値と同じ）', () => {
  // Z：勝手に起きるものをすべて確率0（乱数を引かない）。T0：トラブルだけ確率0（T-107 のトラブルの抽選は打診を閉じた翌日から）
  // T-602（15.1）：固定の値は顔ぶれ24組・出場12組で測った値なので、どのエンジンも T-601 までの値（m5Values）で回す（乱数の引く順は変えていない）
  // T-717（企画書16.8）：固定の値は、どの頼める歌手にも頼めたころの値なので、beforeCards で頼む相手の範囲だけを戻す（下の「今の値」は戻さない）
  const Z = beforeCards(t105Auto(engineWith((c) => {
    m5Values(c);
    c.news.boom.prob = 0;
    c.news.scandal.prob = 0;
    c.guest.prob = 0;
    noTrouble(c);
  }))).engine;
  const T0 = beforeCards(t105Auto(engineWith((c) => {
    m5Values(c);
    noTrouble(c);
  }))).engine;
  // 本物の config のエンジン（おまかせの世代の分だけ 0。T-602 からは T-601 までの値）
  const U = beforeCards(t105Auto(engineWith((c) => {
    m5Values(c);
  }))).engine;
  const stopOffer = (s) => s.done.includes('offer') && s.phase === 'year';
  const stopStage = (s) => s.done.includes('stage') && s.phase === 'year';
  const stopS = (s) => s.done.includes('sponsor') && s.phase === 'year';
  for (const seed of [4, 5, 6]) {
    const want = RNG_AT_98B0BA9[seed];
    // 打診を閉じるまでは、本物の config のエンジンも乱数を引かない（スポンサーなしの年）
    const a = play(U, U.create({ seed }), { stop: stopOffer });
    assert.deepEqual(plain(a), plain(play(Z, Z.create({ seed }), { stop: stopOffer })), `seed ${seed} offer`);
    assert.equal(a.rng, want.offer, `seed ${seed} offer の state.rng`);
    // スポンサーなしの年は、演出の発注を閉じるまでニュース・急な話の乱数を引かない（T-106。トラブルの抽選は止めて比べる）
    const b = play(T0, T0.create({ seed }), { stop: stopStage });
    assert.deepEqual(plain(b), plain(play(Z, Z.create({ seed }), { stop: stopStage })), `seed ${seed} stage`);
    assert.equal(b.rng, want.stage, `seed ${seed} stage の state.rng`);
    // スポンサーと契約した年も、スポンサー営業を閉じるまでは同じ
    const c = play(U, U.create({ seed }), { stop: stopS, policy: withSponsors(2) });
    assert.deepEqual(plain(c), plain(play(Z, Z.create({ seed }), { stop: stopS, policy: withSponsors(2) })));
    assert.equal(c.rng, want.sponsor, `seed ${seed} sponsor の state.rng`);
  }
  // 今の値（顔ぶれ16組・出場8組）でも、起きうる期間の前は乱数を引かない（確率0のエンジンと同じ state。固定の値は見ない）
  const Zn = t105Auto(engineWith((c) => {
    c.news.boom.prob = 0;
    c.news.scandal.prob = 0;
    c.guest.prob = 0;
    noTrouble(c);
  })).engine;
  const T0n = t105Auto(engineWith((c) => {
    noTrouble(c);
  })).engine;
  const Un = t105Auto(engineWith(() => {})).engine;
  for (const seed of [4, 5, 6]) {
    assert.deepEqual(plain(play(Un, Un.create({ seed }), { stop: stopOffer })), plain(play(Zn, Zn.create({ seed }), { stop: stopOffer })), `seed ${seed} offer（今の値）`);
    assert.deepEqual(plain(play(T0n, T0n.create({ seed }), { stop: stopStage })), plain(play(Zn, Zn.create({ seed }), { stop: stopStage })), `seed ${seed} stage（今の値）`);
    const opt = { stop: stopS, policy: withSponsors(2) };
    assert.deepEqual(plain(play(Un, Un.create({ seed }), opt)), plain(play(Zn, Zn.create({ seed }), opt)), `seed ${seed} sponsor（今の値）`);
  }
});

// ---------------------------------------------------------------------------
// 完了条件2：news（好調・不祥事・searchSponsor）
// ---------------------------------------------------------------------------

const BOOM = engineWith((c) => {
  c.news.boom.prob = 1;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
  noTrouble(c);
});
const SCANDAL = engineWith((c) => {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 1;
  c.guest.prob = 0;
  noTrouble(c);
});

function toNews(D, seed, n = 2) {
  const s = play(D.engine, D.engine.create({ seed }), { policy: withSponsors(n), stop: (x) => x.phase === 'news' });
  assert.equal(s.phase, 'news');
  return s;
}

test('news（好調）：eventOpened（random true、detail { kind, sponsorId, delta }）。view.news の形。actions は proceed だけ。proceed で追加の協賛が合計に入る', () => {
  const E = BOOM.engine;
  for (const seed of [1, 2, 3, 4]) {
    const before = play(E, E.create({ seed }), { policy: withSponsors(2), stop: (x) => x.done.includes('sponsor') && x.phase === 'year' });
    const r = E.apply(before, { type: 'advance' });
    const op = r.events.find((e) => e.type === 'eventOpened');
    assert.equal(op.key, 'news');
    assert.equal(op.random, true);
    assert.equal(op.detail.kind, 'boom');
    assert.ok(before.choices.sponsors.includes(op.detail.sponsorId));
    assert.equal(op.detail.delta, config.news.boom.add);
    const s = r.state;
    const sp = sponsorOf(op.detail.sponsorId);
    const v = E.view(s);
    assert.deepEqual(plain(v.news), {
      kind: 'boom', kindLabel: '好調', sponsorId: sp.id, sponsorName: sp.name,
      headline: config.news.headlines.boom.replace('{name}', sp.name), delta: config.news.boom.add,
      canSearch: false, searched: false, found: null, replacement: null,
      // T-204（(v4)）：proceed したあとの残りと、cut に入るか
      leftAfter: r1(v.budget.left + config.news.boom.add), toCut: r1(v.budget.left + config.news.boom.add) < 0,
    });
    assert.equal(v.budget.total, E.view(before).budget.total, 'お金が動くのは proceed のとき');
    assert.deepEqual(plain(E.actions(s)), [{ type: 'proceed' }]);
    assert.equal(E.apply(s, { type: 'searchSponsor' }).events[0].type, 'rejected');
    const c = E.apply(s, { type: 'proceed' });
    assert.deepEqual(plain(c.events.map((e) => e.type)), ['eventClosed', 'fed']);
    assert.equal(c.events[0].key, 'news');
    assert.equal(c.events[0].next, 'year');
    assert.equal(c.events[0].delta, config.news.boom.add);
    assert.equal(c.events[0].summary, config.feedTexts.newsBoom.replace('{name}', sp.name));
    assert.equal(c.events[1].items[0].kind, 'money');
    assert.equal(c.events[1].items[0].delta, config.news.boom.add);
    const vb = E.view(c.state).budget;
    assert.equal(vb.total, r1(E.view(before).budget.total + config.news.boom.add));
    const line = vb.lines.find((x) => x.key === 'boom');
    assert.deepEqual(plain(line), { key: 'boom', label: config.money.lineLabels.boom.replace('{name}', sp.name), value: config.news.boom.add });
    assert.equal(E.view(c.state).news, null);
    assert.ok(!c.state.done.includes('news'), '勝手に起きたものは予定の done に入れない');
    // 好調は1年に1回まで：そのあと年の終わりまで news は開かない
    const rest = yearLog(E, seed, withSponsors(2));
    assert.equal(rest.news.length, 1);
  }
});

test('news（不祥事）：協賛のいちばん大きいスポンサー（代わりを除く）が撤退し、proceed で合計が減り、今年のスポンサーから外れる。actions の先頭は proceed、searchSponsor も出る', () => {
  const E = SCANDAL.engine;
  const s = toNews(SCANDAL, 7);
  const big = [...s.choices.sponsors].map(sponsorOf).sort((a, b) => b.add - a.add)[0];
  const v = E.view(s).news;
  assert.equal(v.kind, 'scandal');
  assert.equal(v.kindLabel, '不祥事');
  assert.equal(v.sponsorId, big.id);
  assert.equal(v.delta, -big.add);
  assert.equal(v.headline, config.news.headlines.scandal.replace('{name}', big.name));
  assert.equal(v.canSearch, true);
  assert.deepEqual(plain(E.actions(s)), [{ type: 'proceed' }, { type: 'searchSponsor' }]);
  const total = E.view(s).budget.total;
  const c = E.apply(s, { type: 'proceed' });
  assert.equal(c.events[0].delta, -big.add);
  assert.equal(c.events[0].summary, config.feedTexts.newsScandal.replace('{name}', big.name));
  assert.equal(E.view(c.state).budget.total, r1(total - big.add));
  assert.ok(!c.state.choices.sponsors.includes(big.id));
  const line = E.view(c.state).budget.lines.find((x) => x.key === 'scandal');
  assert.deepEqual(plain(line), { key: 'scandal', label: config.money.lineLabels.scandal.replace('{name}', big.name), value: -big.add });
  // 不祥事は1年に1回まで
  assert.equal(yearLog(E, 7, withSponsors(2)).news.length, 1);
});

test('searchSponsor：1回だけ（スロット1回、counts.spins.search）。見つかれば代わりのスポンサーが入り、協賛が合計に入る。見つからなければ撤退の分だけ減る', () => {
  const E = SCANDAL.engine;
  const s = toNews(SCANDAL, 8);
  const big = sponsorOf(s.news.sponsorId);
  let found = null;
  let miss = null;
  for (let k = 1; k < 200 && (!found || !miss); k += 1) {
    const r = E.apply(Object.assign({}, s, { rng: k }), { type: 'searchSponsor' });
    assert.deepEqual(plain(r.events.map((e) => e.type)), ['sponsorSearched']);
    if (r.events[0].found) found = found || r;
    else miss = miss || r;
  }
  assert.deepEqual(plain(found.events[0]), { type: 'sponsorSearched', found: true, sponsorId: SPARE.id, delta: SPARE.add });
  assert.deepEqual(plain(miss.events[0]), { type: 'sponsorSearched', found: false, sponsorId: null, delta: 0 });
  for (const r of [found, miss]) {
    assert.equal(r.state.counts.spins.search, s.counts.spins.search + 1);
    assert.deepEqual(plain(E.actions(r.state)), [{ type: 'proceed' }], '探すのは1回だけ');
    assert.equal(E.apply(r.state, { type: 'searchSponsor' }).events[0].type, 'rejected');
    assert.equal(E.view(r.state).news.searched, true);
    assert.equal(E.view(r.state).news.canSearch, false);
  }
  const vf = E.view(found.state).news;
  assert.equal(vf.found, true);
  assert.deepEqual(plain(vf.replacement), { id: SPARE.id, name: SPARE.name, add: SPARE.add });
  assert.equal(E.view(miss.state).news.found, false);
  assert.equal(E.view(miss.state).news.replacement, null);
  const total = E.view(s).budget.total;
  const cf = E.apply(found.state, { type: 'proceed' });
  assert.equal(cf.events[0].delta, r1(-big.add + SPARE.add));
  assert.equal(cf.events[0].summary, config.feedTexts.newsScandalFound.replace('{name}', big.name).replace('{replacement}', SPARE.name));
  assert.equal(E.view(cf.state).budget.total, r1(total - big.add + SPARE.add));
  assert.ok(cf.state.choices.sponsors.includes(SPARE.id), '代わりのスポンサーが今年のスポンサーに入る');
  const cm = E.apply(miss.state, { type: 'proceed' });
  assert.equal(E.view(cm.state).budget.total, r1(total - big.add));
  assert.ok(!cm.state.choices.sponsors.includes(SPARE.id));
});

test('searchSponsor：見つかる割合が config.news.search.prob の近く（4σ）', () => {
  const s = toNews(SCANDAL, 9);
  const n = 3000;
  let hit = 0;
  for (let k = 1; k <= n; k += 1) if (SCANDAL.engine.apply(Object.assign({}, s, { rng: (k * 2654435761) >>> 0 }), { type: 'searchSponsor' }).events[0].found) hit += 1;
  const p = config.news.search.prob;
  assert.ok(Math.abs(hit / n - p) < 4 * Math.sqrt((p * (1 - p)) / n), `${hit / n}`);
});

test('不祥事：代わりのスポンサーだけと契約している年は起きない（好調は代わりのスポンサーからでも起きる）', () => {
  const both = engineWith((c) => {
    c.news.boom.prob = 1;
    c.news.scandal.prob = 1;
    c.guest.prob = 0;
    noTrouble(c);
  }).engine;
  for (const seed of [1, 2, 3]) {
    let s = play(both, both.create({ seed }), { stop: (x) => x.done.includes('sponsor') && x.phase === 'year' });
    s = Object.assign({}, s, { choices: Object.assign({}, s.choices, { sponsors: [SPARE.id] }) });
    const news = [];
    play(both, s, {
      onStep: (before, a, r) => {
        for (const e of r.events) if (e.type === 'eventOpened' && e.key === 'news') news.push(e.detail);
      },
    });
    assert.deepEqual(plain(news), [{ kind: 'boom', sponsorId: SPARE.id, delta: config.news.boom.add }]);
  }
});

// ---------------------------------------------------------------------------
// 完了条件3・7：guest（inviteGuest・passGuest、見送り）
// ---------------------------------------------------------------------------

const GUESTY = engineWith((c) => {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 1;
  noTrouble(c);
});

// 演出の発注を閉じたあとの年の進行（急な話の前の日）まで進め、残りを left にする
function beforeGuest(D, seed, left) {
  let s = play(D.engine, D.engine.create({ seed }), { stop: (x) => x.done.includes('stage') && x.phase === 'year' });
  if (s.phase === 'cut') throw new Error('cut');
  s = addMeeting(s, r1(left - D.engine.view(s).budget.left));
  assert.equal(D.engine.view(s).budget.left, left);
  return s;
}

test('guest：残りが出演料以上なら画面 guest（eventOpened random true、detail null）。view.guest の形。actions は passGuest（先頭）と inviteGuest', () => {
  const E = GUESTY.engine;
  const s0 = beforeGuest(GUESTY, 11, 5);
  const r = E.apply(s0, { type: 'advance' });
  const op = r.events.find((e) => e.type === 'eventOpened');
  assert.deepEqual(plain(op), { type: 'eventOpened', key: 'guest', day: STAGE_DAY + 1, random: true, detail: null });
  const s = r.state;
  assert.equal(s.phase, 'guest');
  assert.deepEqual(plain(E.view(s).guest), {
    name: GUEST.name, what: GUEST.what, cost: GUEST.cost, at: GUEST.at,
    atLabel: `${Math.floor(GUEST.at / 60)}:${String(GUEST.at % 60).padStart(2, '0')}`,
    leftAfter: r1(5 - GUEST.cost), canInvite: true,
  });
  assert.deepEqual(plain(E.actions(s)), [{ type: 'passGuest' }, { type: 'inviteGuest' }]);
  assert.equal(E.apply(s, { type: 'advance' }).events[0].type, 'rejected');
});

test('inviteGuest：guestDecided（invited true、cost）→ eventClosed（delta −出演料）→ fed。出演料が使ったお金に入り、時刻と長さを state.guest に残す', () => {
  const E = GUESTY.engine;
  const s = E.apply(beforeGuest(GUESTY, 12, 4), { type: 'advance' }).state;
  const r = E.apply(s, { type: 'inviteGuest' });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['guestDecided', 'eventClosed', 'fed']);
  assert.deepEqual(plain(r.events[0]), { type: 'guestDecided', invited: true, cost: GUEST.cost });
  assert.equal(r.events[1].key, 'guest');
  assert.equal(r.events[1].next, 'year');
  assert.equal(r.events[1].delta, -GUEST.cost);
  assert.equal(r.events[1].summary, config.feedTexts.guestInvited.replace('{what}', GUEST.what).replace('{name}', GUEST.name));
  assert.equal(r.events[2].items[0].kind, 'money');
  assert.deepEqual(plain(r.state.guest), { id: GUEST.id, at: GUEST.at, length: GUEST.length });
  const vb = E.view(r.state).budget;
  assert.equal(vb.left, r1(4 - GUEST.cost));
  assert.deepEqual(plain(vb.lines.find((x) => x.key === 'guest')), { key: 'guest', label: config.money.lineLabels.guest.replace('{name}', GUEST.name), value: -GUEST.cost });
  assert.equal(E.view(r.state).guest, null);
  assert.equal(r.state.guestOffer, null);
  // 1年に1回まで：そのあと曲順の発表まで、急な話は起きない
  const rest = yearLog(E, 12, (x, acts) => (x.phase === 'guest' ? { type: 'inviteGuest' } : acts[0]));
  assert.ok(rest.guest.length + rest.missed.length <= 1);
});

test('passGuest：guestDecided（invited false、cost 0）→ eventClosed（delta 0）→ fed。お金は動かず、state.guest は null', () => {
  const E = GUESTY.engine;
  const s = E.apply(beforeGuest(GUESTY, 13, 4), { type: 'advance' }).state;
  const r = E.apply(s, { type: 'passGuest' });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['guestDecided', 'eventClosed', 'fed']);
  assert.deepEqual(plain(r.events[0]), { type: 'guestDecided', invited: false, cost: 0 });
  assert.equal(r.events[1].delta, 0);
  assert.equal(r.events[1].summary, config.feedTexts.guestPassed.replace('{what}', GUEST.what).replace('{name}', GUEST.name));
  assert.equal(r.events[2].items[0].delta, null);
  assert.equal(r.state.guest, null);
  assert.equal(E.view(r.state).budget.left, 4);
});

test('guest：残りが出演料に足りなければ、画面は開かず履歴に「見送った」の行だけ（その日は勢い・世の中の動きも流れない）。その年はもう起きない', () => {
  const E = GUESTY.engine;
  const s0 = beforeGuest(GUESTY, 14, r1(GUEST.cost - 0.1));
  const r = E.apply(s0, { type: 'advance' });
  assert.ok(!r.events.some((e) => e.type === 'eventOpened' && e.key === 'guest'));
  const text = config.feedTexts.guestMissed.replace('{what}', GUEST.what).replace('{name}', GUEST.name);
  const fed = r.events.find((e) => e.type === 'fed');
  const lines = fed.items.filter((it) => it.day === STAGE_DAY + 1);
  assert.deepEqual(plain(lines), [{ day: STAGE_DAY + 1, dateLabel: C.dateLabel(STAGE_DAY + 1), kind: 'event', text, delta: null, major: true, alert: false }]); // major・alert は T-609（企画書15.4：急な話は主な話）
  assert.equal(r.state.happened.guest, true);
  const rest = yearLog(E, 14, (x, acts) => acts[0]);
  assert.ok(rest.guest.length + rest.missed.length <= 1);
});

test('inviteGuest は残りで払えるときだけ（払えない state では actions に出ず、送っても rejected。canInvite false）', () => {
  const E = GUESTY.engine;
  let s = E.apply(beforeGuest(GUESTY, 15, 3), { type: 'advance' }).state;
  s = addMeeting(s, -2);
  assert.ok(E.view(s).budget.left < GUEST.cost);
  assert.deepEqual(plain(E.actions(s)), [{ type: 'passGuest' }]);
  assert.equal(E.view(s).guest.canInvite, false);
  const r = E.apply(s, { type: 'inviteGuest' });
  assert.equal(r.events[0].type, 'rejected');
  assert.equal(r.state, s);
});

// ---------------------------------------------------------------------------
// 完了条件4〜6：cut（ケチ進行）
// ---------------------------------------------------------------------------

// 打診の前まで進め、高い歌手に上乗せで打診して、残りが0を割ったまま打診を閉じる（cut に入る）
function toCut(D, seed, { stage = 0, host = null, extra = 0 } = {}) {
  const E = D.engine;
  let s = play(E, offerPlan(E.create({ seed })), {
    stop: (x) => x.phase === 'offer',
    policy: (x, acts) => {
      if (x.phase === 'plan' && host && x.draft.theme && x.draft.host !== host) return { type: 'pickHost', host };
      return acts[0];
    },
  });
  // 相場の高い歌手から4人に相場どおりで打診し（返事は抽選）、残りはおまかせで埋める（ギャラの高い出場者がいるように）
  const pricey = s.singers.slice().sort((a, b) => b.fee - a.fee).slice(0, 4);
  for (const x of pricey) s = E.apply(withCard(D, s, x.id), { type: 'offer', singerId: x.id, fee: 'standard' }).state;
  s = E.apply(s, { type: 'autoOffer' }).state;
  // 残りが −0.1 − extra になるように予算会議の額を書き換えてから閉じる
  s = addMeeting(s, -E.view(s).budget.left - 0.1 - extra);
  const r = E.apply(s, { type: 'proceed' });
  assert.equal(r.state.phase, 'cut');
  let c = r.state;
  if (stage) {
    // 演出を選んだ年のケチ進行：演出の発注まで進めて選び、残りを0未満にして閉じる
    c = play(E, addMeeting(c, 50), { stop: (x) => x.phase === 'stage', policy: (x, acts) => acts[0] });
    for (const o of config.stage.options.slice(0, stage)) c = E.apply(c, { type: 'toggleStage', stage: o.id }).state;
    c = addMeeting(c, -E.view(c).budget.left + config.stage.options.slice(0, stage).reduce((a, o) => a + o.cost, 0) - 0.1 - extra);
    const rr = E.apply(c, { type: 'proceed' });
    assert.equal(rr.state.phase, 'cut');
    c = rr.state;
  }
  return c;
}

const PLAIN_ENGINE = engineWith((c) => {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
  noTrouble(c);
});

test('cut：view.cut の形（left・need・options・done・canProceed）。options は削れるものだけ、失うものの小さい順。actions は削り方（先頭がいちばん失うものの小さいもの）で、proceed は出ない', () => {
  const E = PLAIN_ENGINE.engine;
  const s = toCut(PLAIN_ENGINE, 21, { host: 'big' });
  const v = E.view(s).cut;
  assert.equal(v.left, E.view(s).budget.left);
  assert.ok(v.left < 0);
  assert.equal(v.need, r1(-v.left));
  assert.deepEqual(plain(v.done), []);
  assert.equal(v.canProceed, false);
  assert.ok(v.options.length >= 1);
  for (const o of v.options) {
    assert.deepEqual(Object.keys(o).sort(), ['gain', 'id', 'kind', 'label', 'leftAfter', 'loss']); // leftAfter は T-204（(v6)）
    assert.ok(CUT_KINDS.includes(o.kind));
    assert.ok(typeof o.id === 'string' && o.id.length);
    assert.ok(o.gain > 0);
    assert.ok(typeof o.label === 'string' && o.label.length && typeof o.loss === 'string');
  }
  const kinds = v.options.map((o) => o.kind);
  assert.ok(kinds.includes('host'), '大物の司会を局アナに替えられる');
  assert.ok(kinds.includes('singer'));
  assert.ok(kinds.includes('reuseSet'));
  assert.ok(!kinds.includes('stage'), '演出を選んでいない');
  assert.ok(!kinds.includes('guest'), '急な話を呼んでいない');
  assert.ok(!kinds.includes('borrow'), 'ほかに削る手があるので前借りは出ない');
  // 並び：失うものの小さい順（点は money.cutOptions の score。config.cut の頭の注の式）
  const engOpts = PLAIN_ENGINE.money.cutOptions(s);
  assert.deepEqual(plain(engOpts.map((o) => o.id)), plain(v.options.map((o) => o.id)));
  for (let i = 1; i < engOpts.length; i += 1) assert.ok(engOpts[i - 1].score <= engOpts[i].score, `${engOpts[i - 1].id} ${engOpts[i].id}`);
  // T-619（docs/api.md 11.3 (r4)。企画書15.3）：0を割っているあいだは、削り方のあと、いちばん後ろに autoCut（おまかせで削る）
  // （前の期待：削り方だけ）
  assert.deepEqual(plain(E.actions(s)), plain(v.options.map((o) => ({ type: 'cut', id: o.id })).concat([{ type: 'autoCut' }])));
  assert.equal(E.apply(s, { type: 'proceed' }).events[0].type, 'rejected');
  assert.equal(E.apply(s, { type: 'advance' }).events[0].type, 'rejected');
  assert.equal(E.apply(s, { type: 'cut', id: 'nope' }).events[0].type, 'rejected');
});

test('失うものの点：config.cut.loss の重みで、司会は worth の差、演出は効き目 × 範囲の重み、使い回しは ratingLoss、歌手は人気の差（自分で足して確かめる）', () => {
  const s = toCut(PLAIN_ENGINE, 22, { host: 'big', stage: 4 });
  const opts = PLAIN_ENGINE.money.cutOptions(s);
  const L = config.cut.loss;
  const big = config.plan.hosts.find((h) => h.id === 'big');
  const ana = config.plan.hosts.find((h) => h.anchor);
  const byId = Object.fromEntries(opts.map((o) => [o.id, o]));
  assert.ok(Math.abs(byId.host.score - (big.worth - ana.worth) * L.host) < 1e-9);
  assert.equal(byId.host.gain, r1(big.cost - ana.cost));
  assert.equal(byId.host.loss, '司会の効き目（全体 +1.5）がなくなる'); // T-721：失うものの文は司会の効き目の一言
  for (const o of config.stage.options) {
    assert.ok(Math.abs(byId['stage:' + o.id].score - o.effect.value * L.stage[o.effect.target]) < 1e-9, o.id);
    assert.equal(byId['stage:' + o.id].gain, o.cost);
  }
  assert.ok(Math.abs(byId.reuseSet.score - config.cut.reuseSet.ratingLoss * L.reuseSet) < 1e-9);
  assert.equal(byId.reuseSet.gain, config.cut.reuseSet.gain);
  for (const o of opts.filter((x) => x.kind === 'singer')) {
    const [, from, to] = o.id.split(':');
    const a = s.singers.find((x) => x.id === from);
    const b = s.singers.find((x) => x.id === to);
    assert.ok(Math.abs(o.score - Math.max(0, a.popularity - b.popularity) * L.singer) < 1e-9);
    const fee = s.cast.find((c) => c.id === from).fee;
    assert.equal(o.gain, r1(fee - r1(b.fee * config.offer.fees.find((f) => f.key === 'standard').rate)));
  }
  assert.ok(opts.filter((x) => x.kind === 'singer').length <= config.cut.singerOptions);
  for (let i = 1; i < opts.length; i += 1) {
    const a = opts[i - 1];
    const b = opts[i];
    assert.ok(a.score < b.score || (a.score === b.score && a.gain >= b.gain), `${a.id} ${b.id}`);
  }
});

test('cut {id}：cutDone（id・kind・gain・left）。残りが gain だけ増える。司会は局アナに、演出は外れ、使い回しは1回きり。done にやったことが入る', () => {
  const E = PLAIN_ENGINE.engine;
  let s = toCut(PLAIN_ENGINE, 23, { host: 'big', stage: 2, extra: 20 });
  const seen = new Set();
  for (let i = 0; i < 200 && E.view(s).budget.left < 0; i += 1) {
    const v = E.view(s).cut;
    const o = v.options[0];
    const before = E.view(s).budget.left;
    const r = E.apply(s, { type: 'cut', id: o.id });
    assert.deepEqual(plain(r.events), [{ type: 'cutDone', id: o.id, kind: o.kind, gain: o.gain, left: r1(before + o.gain) }]);
    assert.equal(E.view(r.state).budget.left, r1(before + o.gain));
    assert.deepEqual(plain(E.view(r.state).cut.done), plain(v.done.concat([o.label])));
    seen.add(o.kind);
    s = r.state;
    if (o.kind === 'host') assert.equal(s.choices.host, config.plan.hosts.find((h) => h.anchor).id);
    if (o.kind === 'stage') assert.ok(!s.choices.stage.includes(o.id.split(':')[1]));
    if (o.kind === 'reuseSet') assert.equal(s.reuseSet, true);
    // 同じ削り方（singer の組を除く）は二度出ない
    if (['host', 'reuseSet'].includes(o.kind) || o.kind === 'stage') assert.ok(!E.view(s).cut || !E.view(s).cut.options.some((x) => x.id === o.id));
  }
  assert.ok(seen.has('borrow'), `前借りまで削った ${[...seen]}`);
  assert.equal(E.view(s).budget.left, 0, '前借りは足りない分ちょうど');
});

test('borrow：ほかに削る手がないときだけ出る（D-019）。足りない分を前借りし、翌年の予算会議の額から引く分を state.borrow に残す。lines に borrow の行', () => {
  const E = PLAIN_ENGINE.engine;
  let s = toCut(PLAIN_ENGINE, 24, { extra: 40 });
  let borrowSeen = 0;
  for (let i = 0; i < 200 && E.view(s).budget.left < 0; i += 1) {
    const opts = E.view(s).cut.options;
    const hasBorrow = opts.some((o) => o.kind === 'borrow');
    if (hasBorrow) {
      assert.equal(opts.length, 1, '前借りが出るのは、ほかの削り方がないときだけ');
      const need = E.view(s).cut.need;
      assert.equal(opts[0].gain, need);
      assert.equal(opts[0].label, config.cut.texts.borrow.replace('{amount}', String(need)));
      const r = E.apply(s, { type: 'cut', id: 'borrow' });
      assert.equal(r.state.borrow, r1(s.borrow + need));
      assert.deepEqual(plain(E.view(r.state).budget.lines.filter((x) => x.key === 'borrow')), [{ key: 'borrow', label: config.money.lineLabels.borrow, value: need }]);
      s = r.state;
      borrowSeen += 1;
    } else {
      // 先頭でない削り方も試す（最後の削り方を選ぶ）
      s = E.apply(s, { type: 'cut', id: opts[opts.length - 1].id }).state;
    }
  }
  assert.equal(borrowSeen, 1);
  assert.equal(E.view(s).budget.left, 0);
  assert.deepEqual(plain(E.actions(s)), [{ type: 'proceed' }], '0以上に戻ったら proceed だけ（削り方は出さない）');
  assert.deepEqual(plain(E.view(s).cut.options), []);
  assert.equal(E.view(s).cut.canProceed, true);
  // 年が変わると今年の前借りは空に戻る（翌年の予算会議の額から引くのは T-109）
  const y2 = play(E, E.apply(s, { type: 'proceed' }).state, { steps: 3000 });
  assert.equal(y2.year, 2);
  assert.equal(y2.borrow, 0);
});

test('cut の proceed：残りが0以上のときだけ。eventClosed（key cut、next year、summary はやったこと、delta は戻ったお金の合計）→ fed。year に戻り、done には入れない', () => {
  const E = PLAIN_ENGINE.engine;
  let s = toCut(PLAIN_ENGINE, 25, { host: 'big' });
  const day = s.day;
  const labels = [];
  let gain = 0;
  // 宿題 H-011 (3)：回数の上限を付ける（残りが負のまま proceed が出る・削り方が尽きる壊し方で、止まらずに落ちるように）
  for (let i = 0; E.view(s).budget.left < 0; i += 1) {
    assert.ok(i < 200, 'ケチ進行から抜けられない');
    const o = E.view(s).cut.options[0];
    labels.push(o.label);
    gain = r1(gain + o.gain);
    s = E.apply(s, { type: 'cut', id: o.id }).state;
  }
  const r = E.apply(s, { type: 'proceed' });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed']);
  assert.equal(r.events[0].key, 'cut');
  assert.equal(r.events[0].next, 'year');
  assert.equal(r.events[0].summary, config.feedTexts.cut.replace('{count}', String(labels.length)).replace('{list}', labels.join(config.feedTexts.listSeparator)));
  assert.equal(r.events[0].delta, gain);
  assert.equal(r.events[1].items[0].kind, 'money');
  assert.equal(r.state.phase, 'year');
  assert.equal(r.state.day, day, '入る前に閉じたイベントの続きから');
  assert.ok(!r.state.done.includes('cut'));
  assert.equal(E.view(r.state).cut, null);
  assert.deepEqual(plain(r.state.cuts), labels, '今年のケチ進行の記録');
  assert.deepEqual(plain(E.actions(r.state)), [{ type: 'advance' }]);
});

test('cut（歌手）：ギャラの高い出場者を、安い歌手（相場どおり）に替える。組と並びはそのまま、出演料の行が入れかわる', () => {
  const E = PLAIN_ENGINE.engine;
  let s = toCut(PLAIN_ENGINE, 26);
  // 発表のあと（組が決まったあと）のケチ進行も見るため、組を付けておく
  s = Object.assign({}, s, { cast: s.cast.map((c, i) => Object.assign({}, c, { team: i % 2 ? 'gin' : 'shu' })) });
  const o = E.view(s).cut.options.find((x) => x.kind === 'singer');
  const [, from, to] = o.id.split(':');
  const idx = s.cast.findIndex((c) => c.id === from);
  const team = s.cast[idx].team;
  const r = E.apply(s, { type: 'cut', id: o.id });
  const sub = s.singers.find((x) => x.id === to);
  const amount = r1(sub.fee * config.offer.fees.find((f) => f.key === 'standard').rate);
  assert.deepEqual(plain(r.state.cast[idx]), { id: to, fee: amount, feeKey: 'standard', team });
  assert.ok(!r.state.cast.some((c) => c.id === from));
  assert.equal(r.state.cast.length, s.cast.length);
  const lines = E.view(r.state).budget.lines.filter((x) => x.key === 'singer');
  assert.ok(!lines.some((x) => x.label === config.money.lineLabels.singer.replace('{name}', s.singers.find((y) => y.id === from).name)));
  assert.ok(lines.some((x) => x.label === config.money.lineLabels.singer.replace('{name}', sub.name) && x.value === -amount));
  // 替わりの歌手は出場していない・断っていない歌手
  assert.ok(!s.cast.some((c) => c.id === to) && !s.offers.declined.includes(to));
});

test('cut（急な話）：呼んだ急な話をとりやめると、出演料 − 違約金が戻り、違約金の行が残る。state.guest は null', () => {
  const E = GUESTY.engine;
  let s = E.apply(beforeGuest(GUESTY, 27, 6), { type: 'advance' }).state;
  s = E.apply(s, { type: 'inviteGuest' }).state;
  // 呼んだあとに予算が減った（不祥事の代わり）として、残りを0未満にし、イベントを閉じて cut に入る
  s = play(E, s, { stop: (x) => x.phase === 'announce' });
  s = addMeeting(s, -E.view(s).budget.left - 0.1);
  s = E.apply(s, { type: 'proceed' }).state;
  assert.equal(s.phase, 'cut');
  const o = E.view(s).cut.options.find((x) => x.kind === 'guest');
  assert.equal(o.gain, r1(GUEST.cost - config.guest.penalty));
  const r = E.apply(s, { type: 'cut', id: o.id });
  assert.equal(r.state.guest, null);
  assert.deepEqual(plain(E.view(r.state).budget.lines.filter((x) => x.key === 'guest')), [{ key: 'guest', label: config.money.lineLabels.guestPenalty.replace('{name}', GUEST.name), value: -config.guest.penalty }]);
  assert.ok(!E.view(r.state).cut.options.some((x) => x.kind === 'guest'));
});

test('cut に入る口：0を割ったまま閉じたイベントなら、どのイベントでも cut（不祥事の proceed）。show を閉じたときは入らない', () => {
  const E = SCANDAL.engine;
  let s = toNews(SCANDAL, 28, 1);
  s = addMeeting(s, -E.view(s).budget.left + 0.5); // 撤退で0を割る
  const r = E.apply(s, { type: 'proceed' });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed', 'eventOpened']);
  assert.equal(r.events[0].next, 'cut');
  assert.equal(r.events[2].key, 'cut');
  assert.deepEqual(plain(r.events[2].detail), { need: r1(-E.view(r.state).budget.left) });
  assert.equal(r.state.counts.opened, s.counts.opened + 1, 'ケチ進行も開いたイベントに数える');
});

test('どんな状態でも cut には削り方が1つ以上あり、必ず抜けられる（ランダムな操作で多数回。予算を小さくして cut を起こす）', () => {
  let cuts = 0;
  let borrows = 0;
  for (let seed = 1; seed <= 120; seed += 1) {
    const rand = lcg(seed * 31 + 7);
    let s = U.create({ seed });
    let inCut = 0;
    for (let i = 0; i < 4000 && s.year === 1; i += 1) {
      const acts = U.actions(s);
      assert.ok(acts.length >= 1, `seed ${seed} ${s.phase} に出せる操作がない`);
      if (s.phase === 'cut') {
        inCut += 1;
        assert.ok(inCut < 200, `seed ${seed}：ケチ進行から抜けられない`);
        const v = U.view(s).cut;
        if (v.left < 0) {
          assert.ok(v.options.length >= 1, '削り方が1つ以上');
          const b = v.options.filter((o) => o.kind === 'borrow');
          assert.ok(b.length === 0 || v.options.length === 1, '前借りはほかに削る手がないときだけ');
        } else assert.deepEqual(plain(acts), [{ type: 'proceed' }]);
      } else inCut = 0;
      let a = s.phase === 'year' ? acts[0] : acts[Math.floor(rand() * acts.length)];
      if (s.phase === 'sponsor' && rand() < 0.5) a = acts[acts.length - 1];
      const r = U.apply(s, a);
      assert.notEqual(r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
      for (const e of r.events) {
        if (e.type === 'eventOpened' && e.key === 'cut') cuts += 1;
        if (e.type === 'cutDone' && e.kind === 'borrow') borrows += 1;
      }
      s = r.state;
      // 予算会議を閉じたら、予算を小さくしてケチ進行を起こしやすくする
      if (a.type === 'proceed' && r.events[0].key === 'budget') s = addMeeting(s, -(seed % 4) * 2);
    }
    assert.equal(s.year, 2, `seed ${seed}：1年を終えられた`);
  }
  assert.ok(cuts > 30, `ケチ進行 ${cuts} 回`);
  assert.ok(borrows > 0, `前借り ${borrows} 回`);
});

// ---------------------------------------------------------------------------
// C6・C7：news・guest・cut について、純粋・同じシードで同じ・actions は断られない・出せない操作は rejected
// ---------------------------------------------------------------------------

test('C6・C7：news・guest・cut で、出せる操作はどれも断られず、apply は state を書き換えず、JSON で往復でき、同じ操作なら同じ結果。view・actions は乱数を引かない', () => {
  const engines = [U, BOOM.engine, SCANDAL.engine, GUESTY.engine];
  const counts = { news: 0, guest: 0, cut: 0 };
  for (const E of engines) {
    // T-107：トラブルの抽選が打診を閉じた翌日から入り、本物の config のエンジンの急な話の起き方が変わった（シード 1〜12 では 0 回になった）。
    // 急な話の画面を5回より多く通る（このテストが guest を見ている）ように、シードを 24 まで回す
    // T-723：予算会議の額が少し下がり、24 まででは5回になったので、40 まで
    for (let seed = 1; seed <= 40; seed += 1) {
      const rand = lcg(seed * 101 + 5);
      let s = E.create({ seed });
      for (let i = 0; i < 4000 && s.year === 1; i += 1) {
        const acts = E.actions(s);
        let a = s.phase === 'year' ? acts[0] : acts[Math.floor(rand() * acts.length)];
        if (s.phase === 'sponsor' && rand() < 0.6) a = acts[acts.length - 1];
        if (s.phase === 'booking') a = keepNominees(s, acts);
        // 宿題 H-012 (1)：残りが0を割っているケチ進行で proceed が出たら、すぐ落とす（先へ進めない決まり。壊れていると止まらずに遅くなるだけなので、先に見る）
        if (s.phase === 'cut' && E.view(s).budget.left < 0) assert.ok(!acts.some((x) => x.type === 'proceed'), `seed ${seed}：残りが0を割ったケチ進行で proceed が出た`);
        const json = JSON.stringify(s);
        const r = E.apply(s, a);
        if (['news', 'guest', 'cut'].includes(s.phase)) {
          counts[s.phase] += 1;
          assert.equal(JSON.stringify(s), json, 'apply が state を書き換えた');
          for (const x of acts) assert.notEqual(E.apply(s, x).events[0].type, 'rejected', `${s.phase} ${JSON.stringify(x)}`);
          const back = JSON.parse(json);
          for (let k = 0; k < 3; k += 1) {
            E.view(back);
            E.actions(back);
          }
          const again = E.apply(back, a);
          assert.deepEqual(plain(again), plain(r), '同じ state と操作なら同じ結果（view・actions を挟んでも）');
          assert.deepEqual(JSON.parse(JSON.stringify(r.state)), plain(r.state));
          assert.equal(JSON.stringify(E.view(s)), JSON.stringify(E.view(JSON.parse(json))));
        }
        s = r.state;
        if (a.type === 'proceed' && r.events[0].key === 'budget') s = addMeeting(s, -(seed % 3) * 2);
      }
    }
  }
  assert.ok(counts.news > 5 && counts.guest > 5 && counts.cut > 5, JSON.stringify(counts));
});

test('C7：news・guest・cut で出せない操作は rejected（例外を投げない）', () => {
  const news = toNews(BOOM, 31);
  const guest = GUESTY.engine.apply(beforeGuest(GUESTY, 31, 5), { type: 'advance' }).state;
  const cut = toCut(PLAIN_ENGINE, 31);
  const cases = [
    [BOOM.engine, news, [{ type: 'advance' }, { type: 'searchSponsor' }, { type: 'inviteGuest' }, { type: 'cut', id: 'reuseSet' }, { type: 'nextYear' }]],
    [GUESTY.engine, guest, [{ type: 'advance' }, { type: 'proceed' }, { type: 'searchSponsor' }, { type: 'cut', id: 'reuseSet' }]],
    [PLAIN_ENGINE.engine, cut, [{ type: 'advance' }, { type: 'proceed' }, { type: 'cut' }, { type: 'cut', id: 'borrow' }, { type: 'cut', id: 'singer:nobody:nobody' }, { type: 'passGuest' }]],
  ];
  for (const [E, s, bads] of cases) {
    for (const bad of bads) {
      let r;
      assert.doesNotThrow(() => {
        r = E.apply(s, bad);
      });
      assert.equal(r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(bad)}`);
      assert.equal(r.state, s);
    }
  }
});

// ---------------------------------------------------------------------------
// 宿題 H-010 (2)：出場歌手の発表に入るときと swapTeam・proceed で state.rng が変わらない
// ---------------------------------------------------------------------------

test('H-010 (2)：出場歌手の発表に入るとき（発表の日の1歩）と swapTeam・proceed で、state.rng が変わらない', () => {
  const E = PLAIN_ENGINE.engine;
  for (const seed of [1, 2, 3, 4]) {
    let s = play(E, E.create({ seed }), { stop: (x) => x.done.includes('stage') && x.phase === 'year' });
    if (s.phase === 'cut') s = play(E, s, { stop: (x) => x.phase === 'year' });
    // 発表の前の日に置き、1歩（発表の日だけ）進める。発表の日は予定のイベントの日なので、抽選はしない
    s = Object.assign({}, s, { day: ANNOUNCE_DAY - 1 });
    const rng = s.rng;
    const r = E.apply(s, { type: 'advance' });
    assert.equal(r.state.phase, 'announce');
    assert.equal(r.events.find((e) => e.type === 'advanced').to, ANNOUNCE_DAY);
    assert.equal(r.state.rng, rng, '発表に入るとき');
    const teams = E.view(r.state).announce.teams;
    const sw = E.apply(r.state, { type: 'swapTeam', a: teams.shu[0], b: teams.gin[0] });
    assert.equal(sw.state.rng, rng, 'swapTeam');
    const pr = E.apply(sw.state, { type: 'proceed' });
    assert.equal(pr.events[0].key, 'announce');
    assert.equal(pr.state.rng, rng, 'proceed');
  }
  // 本物の config のエンジンでも同じ（急な話の期間の中だが、発表の日は抽選しない）
  let s = play(U, U.create({ seed: 5 }), { stop: (x) => x.phase === 'announce' });
  const rng = s.rng;
  const t = U.view(s).announce.teams;
  s = U.apply(s, { type: 'swapTeam', a: t.shu[1], b: t.gin[1] }).state;
  assert.equal(s.rng, rng);
  assert.equal(U.apply(s, { type: 'proceed' }).state.rng, rng);
});
