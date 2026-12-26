// スポンサーの縛りの「その場の判定」と守り方のテスト（T-707 の2回目。企画書15.6・16.6・16.7「スポンサーの縛り」、D-065 (6)(8)・D-074 (b4)、
// docs/api.md 12.5・12.7・11.5、docs/backlog.md「T-707 の完了条件」の8〜16）。期待する決まりは企画書の文から写す。どの社に何が付くか・値は仮なので config から読む。
// T-734（企画書16.12。D-094 (f2)）：指名を出すのは s2（ひかり自動車）だけで、枠を求めない。だから判定は3か所（8月の出演交渉を閉じるとき・打診の取り消し・発表）になり、曲順では
// 破れない。なくしたテスト：「枠を求められた指名の歌手が大トリにいるとき、2つの AI はそこへ動かす引退宣言の歌手に頼まない」（枠の約束がなくなり、動かしても破らない
// → (1)「④曲順」と (5)「最初の曲順」が、動かしても降りられないことを見る）。
// (1) 判定の3か所　(2) 破った罰と見込み（押す前の数＝押したあとの数）　(3) 破ったことにしないとき・決まりの穴　(4) 知らせだけの画面（宿題 H-064 (2)）
// (5) おまかせ・おすすめ・最初の曲順　(6) 今年の方針・履歴・結果　(7) sim の2つの AI　(8) 純粋・乱数　(9) 保存
// 縛りの形・指名の抽選・演出の禁止は binds-t707.test.mjs

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { deal } = require('../helpers/offer.js'); // T-717：頼めるのは札の歌手だけ（企画書16.8）
const { draftOf, dropOne, unpick, pickAt, closeBooking, toRound, bookYear } = require('../helpers/booking.js');
const T706 = require('./fixtures/t706-save.json');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10 + 1e-6) / 10 + 0;
const SP = config.sponsor;
const sponsorOf = (id) => SP.options.find((x) => x.id === id);
const singerOf = (s, id) => s.singers.find((x) => x.id === id);
const left = (s) => Dopa.money.left(s.money);

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
// 勝手に起きるもの（ニュース・急な話・トラブル・引退宣言・活動自粛）を止めたエンジン
function quiet(c) {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
  c.trouble.light.prob = 0;
  Object.assign(c.trouble.heavy, { base: 0, min: 0, max: 0, dayCap: 0 });
  c.trouble.suspension.rate = 0;
  c.growth.farewell.announce.rate = 0;
}
const QUIET = engineWith(quiet);
const Q = QUIET.engine;

function step(E, s, a) {
  const r = E.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)} ${JSON.stringify(r.events[0])}`);
  return r;
}
function run(E, state, stop, pick = (s, acts) => acts[0]) {
  let s = state;
  for (let i = 0; i < 20000 && !stop(s); i += 1) s = step(E, s, pick(s, E.actions(s))).state;
  assert.ok(stop(s), `着かない（${s.phase} ${s.year}年目）`);
  return s;
}
const toPhase = (E, s, phase) => run(E, s, (x) => x.phase === phase);
function contract(D, seed, ids) {
  const E = D.engine;
  let x = toPhase(E, E.create({ seed }), 'sponsor');
  for (const o of E.view(x).sponsor.options) if (o.picked !== ids.includes(o.id) && o.picked) x = step(E, x, { type: 'toggleSponsor', sponsor: o.id }).state;
  for (const id of ids) if (!x.draft.sponsors.includes(id)) x = step(E, x, { type: 'toggleSponsor', sponsor: id }).state;
  return step(E, x, { type: 'proceed' }).state;
}
const PROCEED = { type: 'proceed' };
// 決めて閉じる：出演交渉は回して閉じるまで（T-716。企画書16.8。判定は閉じるとき＝前と同じ）、ほかの画面は proceed 1回
const decide = (E, s) => (s.phase === 'booking' ? closeBooking(E, s) : step(E, s, PROCEED));
const brokenOf = (r) => plain(r.events.filter((e) => e.type === 'sponsorBroken')).map(({ type, ...x }) => x);
// 8月の出演交渉（指名の歌手の札が出る回。企画書16.12）を開いたところ
const toSummer = (seed, ids, D = QUIET) => toRound(D.engine, contract(D, seed, ids), 'summer');
const nomineeIn = (s) => QUIET.binds.nomineeOf(s, 's2').singerId;
// 出演交渉で、この歌手がいる枠
const at = (s, id) => Object.entries(draftOf(Q, s)).find(([, x]) => x === id)?.[0] || null;
// 曲順の発表を、指名の歌手がいるまま開く
const toOrder = (seed, ids = ['s2']) => toPhase(Q, contract(QUIET, seed, ids), 'order');

// ---------------------------------------------------------------------------
// (1) 判定の3か所（企画書16.7「声がけの確定・声がけの取り消し・出場歌手の発表の確定のその場で判定」。曲順は T-734 でなくなった）
// ---------------------------------------------------------------------------

test('(1) ①8月の出演交渉の確定：指名の歌手に声がけしないと、その場で降りられる。はじめの2組のどちらの枠でも守ったことになる。5月・9月の回では、何を選んでも降りられない', () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = contract(QUIET, seed, ['s1', 's2']);
    const nominee = nomineeIn(s);
    const ids = (x) => plain(Q.view(x).booking.breaks).map((b) => b.sponsorId);
    for (const key of ['booking', 'summer', 'trend']) {
      s = toRound(Q, s, key);
      assert.deepEqual(ids(s), [], '開いたときのおすすめのままなら守っている');
      const none = unpick(Q, s);
      const out = key === 'summer' ? unpick(Q, s, [nominee]) : none;
      const want = key === 'summer' ? ['s2'] : [];
      const cases = [[s, []], [none, want], [out, want]];
      if (key === 'summer') {
        const others = s.booking.rows[0].cards.map((c) => c.singerId).filter((id) => id !== nominee);
        cases.push([pickAt(Q, s, { opener1: others[0], opener2: others[1] }), want], [pickAt(Q, s, { opener1: nominee }), []]);
        for (const id of others) cases.push([pickAt(Q, s, { opener1: id, opener2: nominee }), []]); // どちらの枠に入るかは2人の人気で決まる
        assert.equal(at(s, nominee) !== null, true);
      }
      for (const [x, breaks] of cases) {
        assert.deepEqual(ids(x), breaks, `seed ${seed} ${key}`);
        if (x.booking.rows.some((r) => r.cards.some((c) => r.picks.includes(c.singerId)))) assert.deepEqual(brokenOf(step(Q, x, PROCEED)).length, QUIET.booking.spinners(x).length ? 0 : breaks.length, '回しただけでは降りられない');
        assert.deepEqual(brokenOf(decide(Q, x)).map((y) => y.sponsorId), breaks);
      }
      s = decide(Q, s).state;
    }
  }
});

test('(1) ②打診での声がけの取り消し：指名の歌手を取り消すと、その場で降りられる。指名でない歌手なら違約金だけ', () => {
  let both = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s = toPhase(Q, contract(QUIET, seed, ['s1', 's2']), 'offer');
    const nominees = { [nomineeIn(s)]: 's2' };
    for (const row of Q.view(s).offer.booked.filter((x) => x.release)) {
      const want = nominees[row.singerId] || null;
      assert.deepEqual(plain(row.release.breaks).map((b) => [b.sponsorId, b.bindKey]), want ? [[want, 'nominate']] : []);
      const r = step(Q, s, { type: 'releaseBooking', singerId: row.singerId });
      assert.deepEqual(brokenOf(r), plain(row.release.breaks));
      assert.deepEqual(plain(r.events).map((e) => e.type), want ? ['bookingReleased', 'sponsorBroken', 'fed'] : ['bookingReleased', 'fed']);
      assert.equal(row.release.leftAfterBreaks, r1(row.release.leftAfter - (want ? sponsorOf(want).add : 0)));
      assert.equal(left(r.state), row.release.leftAfterBreaks);
      assert.equal(r.state.phase, 'offer', '打診の画面のまま');
      both |= want ? 2 : 1;
    }
  }
  assert.equal(both, 3);
});

test('(1) ③発表の確定：出演の要求に当てはまる出場者が足りなければ、確定で降りられる。足りていれば何も起きない（組の数ごと）', () => {
  for (const [id, away, make] of [
    ['s4', (x) => (x.genre = 'y00'), (x) => (x.genre = 'enka')],
    ['s3', (x) => (x.appearances = 3), (x) => (x.appearances = 0)],
  ]) {
    const base = toPhase(Q, contract(QUIET, 4, [id]), 'announce');
    const bind = base.binds.find((b) => b.key === 'castCount');
    assert.ok(bind.value >= 1);
    for (let n = 0; n <= bind.value + 1; n += 1) {
      const s = plain(base);
      s.singers.forEach(away);
      s.cast.slice(0, n).forEach((c) => make(singerOf(s, c.id)));
      const v = Q.view(s).announce;
      const short = n < bind.value;
      assert.deepEqual(plain(v.breaks), short ? [{ sponsorId: id, name: sponsorOf(id).name, bindKey: 'castCount', text: `${bind.label}を${bind.value}組以上`, amount: sponsorOf(id).add }] : [], `${id} ${n}組`);
      const r = step(Q, s, PROCEED);
      assert.deepEqual(brokenOf(r), plain(v.breaks));
      assert.deepEqual(plain(r.events).map((e) => e.type).slice(0, short ? 3 : 2), short ? ['sponsorBroken', 'eventClosed', 'fed'] : ['eventClosed', 'fed']);
      assert.equal(left(r.state), r1(left(s) - (short ? sponsorOf(id).add : 0)));
    }
  }
});

test('(1) ③両方の条件（ジャンルと格）がある要求は、両方に当てはまる歌手だけを数える。組を入れ替えても数は変わらない', () => {
  const s = plain(toPhase(Q, contract(QUIET, 4, ['s4']), 'announce'));
  s.binds = [{ sponsorId: 's4', key: 'castCount', genres: ['enka'], tiers: ['rookie'], label: 'テスト', value: 1 }];
  s.singers.forEach((x) => Object.assign(x, { genre: 'y00', appearances: 3 }));
  const c = singerOf(s, s.cast[0].id);
  for (const [genre, appearances, ok] of [['enka', 3, false], ['y00', 0, false], ['enka', 0, true]]) {
    Object.assign(c, { genre, appearances });
    assert.equal(Q.view(s).announce.breaks.length, ok ? 0 : 1);
    const t = step(Q, s, Q.actions(s).find((a) => a.type === 'swapTeam')).state;
    assert.equal(Q.view(t).announce.breaks.length, ok ? 0 : 1);
  }
});

test('(1) ④曲順の確定では降りられない（T-734 で枠の約束がなくなった）：指名の歌手をどこへ動かしても、かかるのは調整費だけ。見込み（breaks）はいつも空', () => {
  let moved = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    const s = toOrder(seed, ['s1', 's2']);
    const nominee = nomineeIn(s);
    const home = s.order.indexOf(nominee);
    assert.ok(home === 0 || home === 1, 'はじめの2組');
    assert.deepEqual(plain(Q.view(s).order.breaks), []);
    for (const a of Q.actions(s).filter((x) => x.type === 'swap')) {
      const x = step(Q, s, a).state;
      const v = Q.view(x).order;
      assert.deepEqual([plain(v.breaks), v.leftAfterBreaks], [[], v.leftAfterAdjust]);
      if (x.order.indexOf(nominee) === home) continue;
      moved += 1;
      const r = step(Q, x, PROCEED);
      assert.deepEqual(brokenOf(r), []);
      assert.ok(r.events.some((e) => e.type === 'bookingMoved') && r.state.choices.sponsors.includes('s2'));
      assert.equal(left(r.state), v.leftAfterAdjust);
    }
  }
  assert.ok(moved > 0);
});

test('(1) 判定はこの3か所だけ：ほかの場面で縛りを満たしていなくても降りられない（出演交渉・発表の選び直しの途中、打診でそろったとき、演出の発注、指名の札が出る前に閉じた5月）', () => {
  // 打診：出演の要求に足りないままそろっても、発表の確定までは降りない
  const base = toPhase(Q, contract(QUIET, 4, ['s4']), 'offer');
  base.singers.forEach((x) => (x.genre = 'y00'));
  let s = base;
  while (s.phase === 'offer') s = step(Q, s, Q.actions(s)[0]).state;
  s = toPhase(Q, s, 'announce');
  assert.deepEqual(plain(s.choices.sponsors), ['s4']);
  assert.deepEqual(brokenOf(step(Q, s, PROCEED)).length, 1);
  // 5月：指名の歌手に声をかけていなくても、札が出る8月までは何も起きない
  const may = contract(QUIET, 4, ['s2']);
  const m = decide(Q, unpick(Q, toRound(Q, may, 'booking')));
  assert.deepEqual([brokenOf(m), plain(m.state.choices.sponsors)], [[], ['s2']]);
  // 8月：選び直しの途中では何も起きない
  const b = toRound(Q, m.state, 'summer');
  const c = step(Q, b, { type: 'toggleCandidate', singerId: nomineeIn(b) });
  assert.deepEqual([brokenOf(c), plain(c.state.choices.sponsors), left(c.state)], [[], ['s2'], left(b)]);
});

// ---------------------------------------------------------------------------
// (2) 破った罰（企画書15.6「破った罰はその年のうちに見せる」）と見込み
// ---------------------------------------------------------------------------

test('(2) 降りられたスポンサーは今年のスポンサーから外れ、協賛の額が予算から減り（行 broken）、縛りはその場で消える。イベントと、履歴の目立つ行が1つずつ', () => {
  const scenes = {
    booking: () => {
      const s = toSummer(5, ['s2', 's4']);
      return [unpick(Q, s, [nomineeIn(s)]), PROCEED, 's2', (v) => v.booking];
    },
    release: () => {
      const s = toPhase(Q, contract(QUIET, 5, ['s2', 's4']), 'offer');
      const id = nomineeIn(s);
      return [s, { type: 'releaseBooking', singerId: id }, 's2', (v) => v.offer.booked.find((x) => x.singerId === id).release];
    },
    announce: () => {
      const s = toPhase(Q, contract(QUIET, 5, ['s2', 's4']), 'announce');
      s.singers.forEach((x) => (x.genre = x.genre === 'enka' || x.genre === 'kayo' ? 'y00' : x.genre));
      return [s, PROCEED, 's4', (v) => v.announce];
    },
  };
  for (const [name, make] of Object.entries(scenes)) {
    const [s, action, id, pick] = make();
    const v = plain(pick(Q.view(s)));
    const add = sponsorOf(id).add;
    assert.deepEqual(v.breaks.map((b) => [b.sponsorId, b.name, b.amount]), [[id, sponsorOf(id).name, add]], name);
    const r = action === PROCEED ? decide(Q, s) : step(Q, s, action);
    const x = r.state;
    assert.deepEqual(brokenOf(r), v.breaks, name);
    assert.equal(left(x), v.leftAfterBreaks, `${name}：押す前に見えた残りと同じ`);
    const other = ['s2', 's4'].filter((y) => y !== id);
    assert.deepEqual(plain(x.choices.sponsors), other);
    assert.deepEqual([...new Set(x.binds.map((b) => b.sponsorId))], other);
    assert.ok(!Q.view(x).policy.binds.some((b) => b.sponsorId === id));
    assert.deepEqual(plain(Q.view(x).budget.lines.filter((l) => l.key === 'broken')), [{ key: 'broken', label: `約束を破って撤退（${sponsorOf(id).name}）`, value: -add }]);
    assert.equal(Q.view(x).budget.lines.filter((l) => l.key === 'sponsor').length, 2, '協賛の行は残り、撤退の行で引く');
    const fed = plain(r.events.find((e) => e.type === 'fed').items);
    const alerts = fed.filter((i) => i.alert && i.text.startsWith('約束を守れず'));
    assert.equal(alerts.length, 1);
    assert.equal(alerts[0].delta, -add);
    assert.ok(alerts[0].text.includes(sponsorOf(id).name) && alerts[0].text.includes(v.breaks[0].text), alerts[0].text);
    assert.deepEqual(plain(x.feed.slice(-fed.length)), fed, '履歴に残る');
    // 減った額の内わけ：イベントを閉じた分（eventClosed・bookingReleased の delta）と、撤退の分
    const own = r.events.find((e) => e.type === 'eventClosed' || e.type === 'bookingReleased').delta;
    assert.equal(left(x), r1(left(s) + own - add), name);
  }
});

test('(2) 降りられて残りが0を割れば、確定のすぐあとにケチ進行（発表の確定でも）。割らなければ年の進行へ。打診の取り消しで割ったら、打診を閉じたとき', () => {
  let seen = { cut: 0, year: 0 };
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = toSummer(seed, ['s2']);
    const x = unpick(Q, s, [nomineeIn(s)]);
    for (const less of [0, 6]) {
      const y = plain(x);
      y.money.meeting = r1(y.money.meeting - less);
      const after = Q.view(y).booking.leftAfterBreaks;
      const r = decide(Q, y);
      assert.equal(r.state.phase, after < 0 ? 'cut' : 'year', `seed ${seed} ${after}`);
      if (after < 0) assert.deepEqual(plain(r.events.at(-1)), { type: 'eventOpened', key: 'cut', day: y.day, random: false, detail: { need: r1(-after) } });
      seen[r.state.phase] += 1;
    }
  }
  assert.ok(seen.cut >= 5 && seen.year >= 5, JSON.stringify(seen));
  const o = plain(toPhase(Q, contract(QUIET, 5, ['s4']), 'announce')); // 発表：出演の要求に足りない
  o.singers.forEach((x) => (x.genre = 'y00'));
  o.money.meeting = r1(o.money.meeting - left(o) + 1);
  assert.equal(step(Q, o, PROCEED).state.phase, 'cut');
  let f = toPhase(Q, contract(QUIET, 5, ['s2']), 'offer');
  f.money.meeting = r1(f.money.meeting - left(f) + 1);
  f = step(Q, f, { type: 'releaseBooking', singerId: nomineeIn(f) }).state;
  assert.ok(left(f) < 0 && f.phase === 'offer');
  while (f.phase === 'offer') f = step(Q, f, Q.actions(f)[0]).state;
  assert.equal(f.phase, 'cut');
});

test('(2) 見込みと確定は、どの選び方でも同じ（でたらめに選んだ2年：3つの場面と曲順の breaks・leftAfterBreaks ＝ 押したあとのイベントと残り。見込みは空も含めていつも出る）', () => {
  const seen = { booking: 0, offer: 0, announce: 0, order: 0 };
  const quietYears = { n: 0 };
  for (let seed = 1; seed <= 120; seed += 1) { // 回504-1：60 → 120（約束に要る歌手が先に札に出るようになり、発表で約束を破る年が減ったので、見る年を増やした）
    const rng = Dopa.rng.create(seed * 7919);
    let s = U.create({ seed });
    while (s.phase !== 'ending' && s.year <= 2) {
      const acts = U.actions(s);
      let a = acts[0];
      const others = acts.filter((x) => ['toggleSponsor', 'toggleCandidate', 'releaseBooking', 'swap', 'offer', 'offerFarewellStage', 'swapTeam'].includes(x.type));
      if (others.length && rng.next() < (s.phase === 'offer' ? 0.6 : 0.5)) {
        const rel = others.filter((x) => x.type === 'releaseBooking');
        a = rel.length && rng.next() < 0.15 ? rng.pick(rel) : rng.pick(others);
      }
      const v = U.view(s);
      // 出演交渉は回すだけの決定では何も起きず（下の else）、閉じる決定で見込みのとおりになる（T-716）
      // 選んだ札が全部当たりなし（大トリ一本勝負で大トリを空けたなど）なら、回さずにそのまま閉じる（T-721）
      const spinning = s.phase === 'booking' && s.booking.stage === 'pick' && v.booking.rows.some((q) => q.cards.some((c) => c.picked && c.prob > 0));
      const look = a.type === 'releaseBooking' ? v.offer.booked.find((x) => x.singerId === a.singerId).release : a.type === 'proceed' && ['booking', 'announce', 'order'].includes(s.phase) && !spinning ? v[s.phase] : null;
      const r = step(U, s, a);
      if (look) {
        assert.deepEqual(brokenOf(r), plain(look.breaks), `seed ${seed} ${s.phase}`);
        assert.equal(left(r.state), look.leftAfterBreaks, `seed ${seed} ${s.phase}`);
        assert.equal(new Set(look.breaks.map((b) => b.sponsorId)).size, look.breaks.length);
        if (look.breaks.length) seen[s.phase] += 1;
        else quietYears.n += 1;
      } else assert.deepEqual(brokenOf(r), []);
      if (r.state.phase === 'result') {
        const res = plain(U.view(r.state).result.sponsorBroken);
        const lines = r.state.money.adjust.filter((x) => x.key === 'broken');
        assert.deepEqual(res.map((x) => [x.sponsorId, -x.amount]), plain(lines.map((x) => [x.id, x.value])));
        assert.equal(new Set(res.map((x) => x.sponsorId)).size, res.length, '同じ会社に二重に引かれない');
        assert.equal(lines.filter((x) => r.state.money.adjust.some((y) => y.key === 'scandal' && y.id === x.id)).length, 0, '不祥事で降りた会社から、もう一度引かない');
      }
      s = r.state;
    }
  }
  assert.equal(seen.order, 0, '曲順では破れない（T-734）');
  delete seen.order;
  assert.ok(Object.values(seen).every((n) => n >= 3) && quietYears.n > 50, JSON.stringify(seen));
});

test('(2) 1社が同じ場面で2つの縛りを破っても、降りるのも引かれるのも1回。好調の追加の協賛は引かれない', () => {
  const s = plain(toPhase(Q, contract(QUIET, 4, ['s4']), 'announce'));
  s.singers.forEach((x) => Object.assign(x, { genre: 'y00', appearances: 3 }));
  s.binds = s.binds.concat([{ sponsorId: 's4', key: 'castCount', genres: [], tiers: ['rookie'], label: '初出場', value: 1 }]);
  s.money.adjust.push({ key: 'boom', id: 's4', label: '追加', value: 2.5 });
  const r = step(Q, s, PROCEED);
  assert.equal(brokenOf(r).length, 1);
  assert.equal(left(r.state), r1(left(s) - sponsorOf('s4').add));
});

// ---------------------------------------------------------------------------
// (3) 破ったことにしないとき（企画書15.6「プレイヤーのせいでないとき」）・決まりの穴（完了条件の9）
// ---------------------------------------------------------------------------

test('(3)(c) 指名の歌手が打診の前に活動自粛・引退宣言（ほかの場）で来なくなっても、破ったことにしない。ほかの歌手で埋めて曲順まで確定できる', () => {
  for (const [name, patch] of [
    // T-734：指名の札は8月25日なので、そのあとの日（指名の歌手は8月の回を閉じるまで引退を宣言しない）
    ['活動自粛', (c) => Object.assign(c.trouble.suspension, { rate: 1, from: { month: 9, day: 28 }, to: { month: 9, day: 28 } })],
    ['引退宣言（来ない）', (c) => Object.assign(c.growth.farewell.announce, { rate: 1, lastStageBooked: 0, from: { month: 9, day: 28 }, to: { month: 9, day: 28 } })],
  ]) {
    const D = engineWith((c) => {
      quiet(c);
      patch(c);
    });
    const E = D.engine;
    for (let seed = 1; seed <= 5; seed += 1) {
      // 指名の歌手だけに声がけして、その歌手に引退のうわさを立てる
      let s = contract(D, seed, ['s2']);
      const n = D.binds.nomineeOf(s, 's2');
      s = bookYear(E, s, { opener1: n.singerId }, (x) => Object.assign(x, { farewellHints: [n.singerId] })).state;
      s = toPhase(E, s, 'offer');
      assert.equal(s.bookings.length, 0, `${name}：足場`);
      assert.equal(E.view(s).policy.binds.find((b) => b.key === 'nominate').off, true, name);
      const end = run(E, s, (x) => x.phase === 'show', (x, acts) => {
        if (x.phase === 'order') assert.deepEqual(plain(E.view(x).order.breaks), []);
        return acts[0];
      });
      assert.ok(!end.broken.some((b) => b.bindKey === 'nominate'), `${name} seed ${seed}`);
      assert.ok(end.money.adjust.every((x) => x.key !== 'broken') || end.broken.length > 0);
    }
  }
});

test('(3)(a)(c) 指名の歌手が打診のあとに降板しても、破ったことにしない（詰めても代役でも。発表の前でもあとでも）。協賛も減らない', () => {
  for (let seed = 1; seed <= 8; seed += 1) {
    const s = toPhase(Q, contract(QUIET, seed, ['s2']), 'announce');
    const id = nomineeIn(s);
    const y = step(Q, s, PROCEED).state;
    assert.equal(y.phase, 'year');
    const before = run(Q, toPhase(Q, contract(QUIET, seed, ['s2']), 'stage'), (x) => x.phase === 'year'); // 打診のあと・発表の前
    for (const state of [y, before]) {
      for (const how of ['shrink', 'substitute']) {
        const x = plain(state);
        Object.assign(x, { phase: 'trouble', event: { key: 'trouble', day: x.day, random: true }, trouble: { singerId: id, team: x.cast.find((c) => c.id === id).team, kind: 'health' } });
        x.happened.heavy += 1;
        const r = step(Q, x, Q.actions(x).find((a) => a.type === how));
        assert.deepEqual(brokenOf(r), []);
        const gone = run(Q, r.state, (q) => q.phase === 'order');
        assert.ok(!gone.order.includes(id));
        assert.deepEqual([plain(gone.broken), plain(gone.choices.sponsors), plain(Q.view(gone).order.breaks)], [[], ['s2'], []], `seed ${seed} ${how}`);
        assert.ok(!gone.money.adjust.some((q) => q.key === 'broken'));
      }
    }
  }
});

test('(3)(c) 出演の要求は、降板・活動自粛・引退宣言で来なくなった歌手も数える。取り消した歌手・ケチ進行で替えた歌手は数えない', () => {
  const base = plain(toPhase(Q, contract(QUIET, 4, ['s4']), 'announce'));
  base.singers.forEach((x) => (x.genre = 'y00'));
  const bind = base.binds.find((b) => b.key === 'castCount');
  const away = base.singers.filter((x) => !base.cast.some((c) => c.id === x.id))[0];
  base.cast.slice(0, bind.value - 1).forEach((c) => (singerOf(base, c.id).genre = 'kayo')); // 1組足りない
  away.genre = 'enka';
  const breaksWith = (patch) => Q.view(Object.assign(plain(base), patch)).announce.breaks.length;
  assert.equal(breaksWith({}), 1);
  const day = base.day - 10;
  assert.equal(breaksWith({ dropouts: [{ singerId: away.id, kind: 'health', day, choice: 'shrink', subId: null }] }), 0, '降板（D-065 (8)）');
  assert.equal(breaksWith({ suspended: [{ singerId: away.id, day, before: true }] }), 0, '活動自粛');
  assert.equal(breaksWith({ retiring: [{ singerId: away.id, day, lastStage: false, away: true }] }), 0, '引退宣言でほかの場へ');
  assert.equal(breaksWith({ retiring: [{ singerId: away.id, day, lastStage: false, away: false }] }), 1, '宣言しただけで、呼んでいない歌手は数えない');
  assert.equal(breaksWith({ grudges: [{ singerId: away.id, year: base.year }] }), 1, '取り消した歌手');
  assert.equal(breaksWith({ offers: Object.assign(plain(base.offers), { cutOut: [away.id] }) }), 1, 'ケチ進行で替えた歌手');
  // 降板した歌手が出場者にもいる（あるはずがない）形でも、二重に数えない
  const twice = base.cast[0].id;
  assert.equal(breaksWith({ dropouts: [{ singerId: twice, kind: 'health', day, choice: 'shrink', subId: null }] }), 1);
});

test('(3)(b) 降りられた会社・不祥事で先に降りた会社の縛りは、あとの場面で判定しない。協賛の額も二重に引かない', () => {
  // 8月に指名を破って降りられたあと、同じ会社の出演の要求が足りなくても、もう何も起きない（いまの表では指名と出演の要求の両方を出す会社はないので、s2 に足した config で見る）
  const D = engineWith((c) => {
    quiet(c);
    c.sponsor.options.find((x) => x.id === 's2').binds.push({ key: 'castCount', genres: ['y10', 'y20', 'now'], label: 'テスト', value: 2 });
  });
  let s = toSummer(6, ['s2'], D);
  assert.deepEqual(plain(s.binds.map((b) => b.key)), ['nominate', 'stageBan', 'castCount']);
  s = decide(D.engine, unpick(D.engine, s, [D.binds.nomineeOf(s, 's2').singerId])).state;
  assert.equal(s.broken.length, 1);
  s.singers.forEach((x) => (x.genre = 'enka'));
  const end = run(D.engine, s, (x) => x.phase === 'result', (x, acts) => {
    const v = D.engine.view(x);
    for (const k of ['announce', 'order']) if (x.phase === k) assert.deepEqual(plain(v[k].breaks), []);
    return acts[0];
  });
  assert.equal(end.money.adjust.filter((x) => x.key === 'broken').length, 1);
  // 不祥事で先に降りた会社
  const c = contract(QUIET, 6, ['s2']);
  const news = Object.assign(plain(c), { phase: 'news', event: { key: 'news', day: c.day, random: true }, news: { kind: 'scandal', sponsorId: 's2', delta: -4, searched: false, found: null, replacementId: null } });
  let x = step(Q, news, PROCEED).state;
  x = toRound(Q, x, 'summer');
  assert.ok(!Q.view(x).booking.rows[0].cards.some((q) => q.nominatedBy), '指名はもうない');
  x = unpick(Q, x);
  assert.deepEqual(plain(Q.view(x).booking.breaks), []);
  assert.equal(brokenOf(decide(Q, x)).length, 0);
});

// ---------------------------------------------------------------------------
// (4) 知らせだけの画面（完了条件の10。D-074 (b4)。宿題 H-064 (2)）
// ---------------------------------------------------------------------------

test('(4) 打診でそろったとき、出演の要求が足りないまま（発表で破る見込み）でも止めない（notice が付く）。確定の見込みは発表の画面に出る', () => {
  const s = toPhase(Q, contract(QUIET, 4, ['s4']), 'offer');
  s.singers.forEach((x) => (x.genre = 'y00'));
  const full = step(Q, s, { type: 'autoOffer' }).state;
  assert.equal(full.cast.length, Dopa.casting.need());
  assert.deepEqual(plain(Q.view(full).notice), { only: true, holdSec: config.timing.noticeHold });
  assert.equal(Q.view(toPhase(Q, step(Q, full, PROCEED).state, 'announce')).announce.breaks.length, 1);
});

test('(4) 宿題 H-064 (2)：知らせだけの画面の when の条件だけを単独で確かめる（actions の守りがなくても、その時だけ true）', () => {
  assert.deepEqual([...U.noticeWhens].sort(), ['boom', 'done', 'full', 'recovered', 'spun']);
  const count = {};
  const check = (when, s, want) => {
    assert.equal(U.noticeWhen(when, s), want, `${when} ${s.phase} ${s.year}年目 ${s.day}日`);
    count[`${when}:${want}`] = (count[`${when}:${want}`] || 0) + 1;
  };
  const kinds = { boom: 0, scandal: 0 };
  for (let seed = 1; seed <= 45; seed += 1) { // T-729：25 → 45（おすすめの声がけが変わって、ケチ進行の年が減ったため）
    let s = U.create({ seed });
    while (s.phase !== 'ending' && s.year <= 3) {
      // どの when も、企画書15.3 の「知らせだけ」になる時だけ true：予算会議・出演交渉（T-716。企画書16.8）を回したあと・好調のニュース・打診で8組そろったあと・全員が歌ったあと・
      // ケチ進行で残りが0以上に戻ったあと
      check('spun', s, (s.phase === 'budget' && s.meeting.spun) || (s.phase === 'booking' && s.booking.spins !== null));
      check('boom', s, s.phase === 'news' && s.news.kind === 'boom');
      check('full', s, s.phase === 'offer' && s.cast.length === 8);
      check('done', s, s.phase === 'show' && s.show.results.length === s.order.length);
      check('recovered', s, s.phase === 'cut' && left(s) >= 0);
      if (s.phase === 'news') kinds[s.news.kind] += 1;
      // 1組ずつ頼む（おまかせだと、そろう途中を通らない）
      const acts = U.actions(s);
      s = step(U, s, (s.phase === 'offer' && acts.find((a) => a.type === 'offer' && a.fee === 'standard')) || acts[0]).state;
    }
  }
  for (const w of U.noticeWhens) assert.ok(count[`${w}:true`] >= 5 && count[`${w}:false`] >= 100, `${w} ${JSON.stringify(count)}`);
  assert.ok(kinds.boom && kinds.scandal, JSON.stringify(kinds));
});

// ---------------------------------------------------------------------------
// (5) おまかせ・おすすめ・最初の曲順（完了条件の11。D-065 (6)(10)）
// ---------------------------------------------------------------------------

test('(5) おまかせの打診は、出演の要求に足りない組があるあいだ、当てはまる歌手を先に頼む。足りたら（満たせないなら）ふつうの選び方と同じ', () => {
  let asked = 0;
  let plainWay = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const s = toPhase(Q, contract(QUIET, seed, seed % 2 ? ['s4'] : ['s3']), 'offer');
    const bind = s.binds.find((b) => b.key === 'castCount');
    if (!bind) continue;
    const hit = (id) => QUIET.binds.counts(bind, singerOf(s, id));
    const r = step(Q, s, { type: 'autoOffer' });
    let have = s.cast.filter((c) => hit(c.id)).length;
    const pool = QUIET.casting.standIns(s).filter((x) => hit(x.id)).length;
    let gone = 0;
    for (const e of r.events.filter((x) => x.type === 'offered')) {
      const lack = bind.value - have;
      if (lack > 0 && pool - gone >= lack) {
        assert.ok(hit(e.singerId), `seed ${seed}：足りないのに、当てはまらない歌手に頼んだ`);
        asked += 1;
      }
      if (hit(e.singerId) && e.answer !== 'hold') gone += 1;
      if (hit(e.singerId) && e.answer === 'accept') have += 1;
    }
    // 縛りがなければ T-706 までと同じ並び（契約だけ外して比べる）
    // T-717：おまかせは札の中から頼むので、札も配り直して比べる
    const free = deal(QUIET, Object.assign(plain(s), { binds: [] }));
    assert.equal(QUIET.casting.demandPick(free), null);
    if (bind.value - s.cast.filter((c) => hit(c.id)).length <= 0) {
      assert.equal(QUIET.casting.demandPick(s), null);
      assert.deepEqual(plain(step(Q, free, { type: 'autoOffer' }).state.cast), plain(r.state.cast));
      plainWay += 1;
    }
  }
  assert.ok(asked >= 10 && plainWay >= 3, `${asked} ${plainWay}`);
});

test('(5) おまかせの出演の要求の分：残りに収まる人がいなければ当てはまる中のいちばん安い人。残りの枠・頼める人数で満たせない要求は見ない。2社の要求に当てはまる人が先', () => {
  const base = plain(toPhase(Q, contract(QUIET, 4, []), 'offer'));
  base.singers.forEach((x) => Object.assign(x, { genre: 'y00', appearances: 3 }));
  base.cast = base.cast.slice(0, 0);
  base.bookings = [];
  base.choices.sponsors = ['s3', 's4'];
  base.binds = [
    { sponsorId: 's3', key: 'castCount', genres: [], tiers: ['rookie'], label: '初出場', value: 1 },
    { sponsorId: 's4', key: 'castCount', genres: ['enka'], tiers: [], label: '演歌', value: 2 },
  ];
  const [a, b, c] = base.singers;
  Object.assign(a, { genre: 'enka', fee: 0.8 });
  Object.assign(b, { genre: 'enka', fee: 0.5 });
  Object.assign(c, { appearances: 0, fee: 0.4 });
  const pick = (patch) => {
    const s = Object.assign(plain(base), {});
    patch(s);
    // T-717：行を、いまの出場者で残っている枠の数にして札を配る（おまかせは札の中から頼む）
    s.offers.rows = QUIET.show.placeKeys(8).slice(s.cast.length).map((key) => ({ key, cards: [], filledBy: null }));
    const x = QUIET.casting.demandPick(deal(QUIET, s));
    return x && x.id;
  };
  const broke = (s) => (s.money.meeting = r1(s.money.meeting - left(s) - 1));
  assert.equal(pick((s) => (broke(s), (s.binds = s.binds.slice(1)))), b.id, '払えなくても、当てはまる中でいちばん安い人');
  assert.equal(pick((s) => (singerOf(s, a.id).appearances = 0)), a.id, '両方に当てはまる人');
  assert.equal(pick((s) => (singerOf(s, b.id).genre = 'y00')), c.id, '演歌が1人しかいないので s4 はもう満たせない。s3 だけを見る');
  const last = (s) => {
    s.cast = s.singers.slice(3, 10).map((x) => ({ id: x.id, fee: 0, feeKey: 'standard', team: null }));
    singerOf(s, b.id).fee = 0.1; // ふつうの決め方なら、いちばん得なのは b
  };
  assert.equal(pick(last), c.id, '残り1枠では2組の要求は満たせないので、s4 は見ない');
  assert.equal(pick((s) => (s.choices.sponsors = [])), null, '降りた会社の要求は見ない');
});

test('(5) おすすめの声がけは、3回とも、出演の要求の足りない組の分だけ、残りの席を空けておく（当てはまらない人だけで埋めない）', () => {
  let bound = 0;
  for (let seed = 1; seed <= 10; seed += 1) {
    const base = contract(QUIET, seed, ['s4']);
    base.money.meeting = 40; // 予算では止まらない
    base.choices.theme = 'heisei'; // 企画に合う相手（★）は、要求に当てはまらない2000年代の歌手
    // 人気の低いほうから5人だけが当てはまる
    const byPop = base.singers.slice().sort((a, b) => b.popularity - a.popularity);
    byPop.forEach((x, i) => (x.genre = i < byPop.length - 5 ? 'y00' : 'enka'));
    byPop.slice(-5).forEach((x) => (x.reach = x.reach.map((v) => v * 0.2))); // 予想だけなら選ばれない人たちにする
    const bind = base.binds.find((b) => b.key === 'castCount');
    const booked = (state) => {
      const { state: end } = bookYear(Q, state, () => null); // 3回とも、おすすめのまま閉じる
      return end.bookings.map((b) => singerOf(end, b.singerId));
    };
    const short = (list) => bind.value - list.filter((x) => x.genre === 'enka').length;
    const picks = booked(base);
    assert.equal(picks.length, 6, `seed ${seed}`);
    assert.ok(short(picks) <= 8 - picks.length, `seed ${seed} ${short(picks)}`);
    // 縛りがなければ、残りの席では埋まらない選び方をする年がある
    if (short(booked(Object.assign(plain(base), { binds: [] }))) > 2) bound += 1;
  }
  assert.ok(bound >= 3, `${bound}`);
});

test('(5) おすすめのまま（actions の先頭）3年進めれば、守れる縛りは守られる：指名は破らず、降りられる年は5%以下', () => {
  let years = 0;
  let broken = 0;
  let signed = 0;
  for (let seed = 1; seed <= 80; seed += 1) {
    let s = U.create({ seed });
    while (s.phase !== 'ending' && s.year <= 3) {
      if (s.phase === 'result') {
        years += 1;
        assert.ok(!s.broken.some((b) => b.bindKey === 'nominate'), `seed ${seed} ${s.year}年目`);
        if (s.broken.length) broken += 1;
        if (s.choices.sponsors.length || s.broken.length) signed += 1;
      }
      s = step(U, s, U.actions(s)[0]).state;
    }
  }
  assert.ok(years > 150 && signed > years * 0.6 && broken <= years * 0.05, `${broken}/${years}（契約 ${signed}）`);
});

test('(5) 最初の曲順：指名の歌手は、声がけした枠（はじめの2組）にいる。引退を宣言した歌手を打診で呼んで大トリを譲っても、指名は破らない', () => {
  let pushed = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s = toPhase(Q, contract(QUIET, seed, ['s2']), 'offer');
    const n = s.bookings.find((b) => b.singerId === nomineeIn(s));
    const guest = s.singers.find((x) => !s.bookings.some((b) => b.singerId === x.id));
    s.retiring = [{ singerId: guest.id, day: s.day - 20, lastStage: false, away: false }];
    s.money.meeting = r1(s.money.meeting + 20); // 特別なセットの代金で止まらない
    const x = run(Q, step(Q, deal(QUIET, s), { type: 'offerFarewellStage', singerId: guest.id }).state, (q) => q.phase === 'order');
    assert.equal(x.order.at(-1), guest.id, '大トリは引退を宣言した歌手');
    assert.equal(x.order.indexOf(n.singerId), { opener1: 0, opener2: 1 }[n.slot], `seed ${seed}`);
    assert.deepEqual([plain(Q.view(x).order.breaks), plain(x.broken)], [[], []]);
    if (s.bookings.some((b) => b.slot === 'ootori')) pushed += 1;
  }
  assert.ok(pushed >= 3);
});

// ---------------------------------------------------------------------------
// (6) 今年の方針・履歴・結果（完了条件の12）
// ---------------------------------------------------------------------------

test('(6) 今年の方針（policy.binds）：契約した会社の縛りが、文・効く画面・指名の歌手・要求の中身つきで出る。契約の前と、降りられたあとは出ない', () => {
  const s = toPhase(Q, contract(QUIET, 8, ['s1', 's2']), 'booking');
  const rows = plain(Q.view(s).policy.binds);
  for (const x of rows) delete x.slot; // T-733 までの画面が読む形（いつも null）
  const cast = sponsorOf('s1').binds.find((b) => b.key === 'castCount');
  assert.deepEqual(rows, [
    { sponsorId: 's1', key: 'castCount', text: `${cast.label}を${rows[0].value}組以上`, screens: ['offer', 'announce'], genres: cast.genres, tiers: [], value: Math.min(cast.value, s.singers.filter((x) => cast.genres.includes(x.genre)).length - 1), count: 0 },
    { sponsorId: 's2', key: 'nominate', text: `${singerOf(s, nomineeIn(s)).name}に声がけ`, screens: ['booking', 'offer'], singerId: nomineeIn(s), off: false, offText: null },
    { sponsorId: 's2', key: 'stageBan', text: '年越しの花火は使わない', screens: ['stage'] },
  ]);
  for (const row of rows) for (const p of row.screens) assert.ok(config.events.some((e) => e.key === p), p);
  assert.deepEqual(plain(Q.view(toPhase(Q, Q.create({ seed: 8 }), 'sponsor')).policy.binds), [], '契約の前');
  const x = toRound(Q, s, 'summer');
  const gone = decide(Q, unpick(Q, x, [nomineeIn(x)])).state;
  assert.deepEqual(plain(Q.view(gone).policy.binds.map((b) => b.sponsorId)), ['s1'], '降りられたあと');
});

test('(6) 出演の要求の count は、いまの組数（発表の判定と同じ数え方）：打診で1組そろうごとに増え、count が value に足りないときだけ、発表で降りられる見込みが出る', () => {
  const countOf = (s) => Q.view(s).policy.binds.find((b) => b.key === 'castCount');
  let [short, enough, grew] = [0, 0, 0];
  // T-708：12 → 40（おすすめのテーマが変わり、足りないまま発表まで行く年が 1〜12 になくなった）
  for (let seed = 1; seed <= 40; seed += 1) {
    let s = toPhase(Q, contract(QUIET, seed, ['s4']), 'offer');
    while (s.phase === 'offer') {
      const row = countOf(s);
      assert.equal(row.count, s.singers.filter((x) => row.genres.includes(x.genre) && s.cast.some((c) => c.id === x.id)).length, `seed ${seed}`);
      const before = row.count;
      const acts = Q.actions(s);
      // 偶数のシードは、当てはまらない歌手から頼む（足りないまま発表まで行く年を作る）。奇数はおすすめのまま
      const other = seed % 2 === 0 && acts.find((a) => a.type === 'offer' && !row.genres.includes(singerOf(s, a.singerId).genre));
      s = step(Q, s, other || acts[0]).state;
      if (countOf(s).count > before) grew += 1;
    }
    s = toPhase(Q, s, 'announce');
    const row = countOf(s);
    assert.equal(Q.view(s).announce.breaks.length, row.count < row.value ? 1 : 0, `seed ${seed}`);
    if (row.count < row.value) short += 1;
    else enough += 1;
    // 来なくなった歌手も、判定と同じく数える（企画書15.6「プレイヤーのせいでないとき」）
    const out = s.singers.find((x) => row.genres.includes(x.genre) && !s.cast.some((c) => c.id === x.id));
    if (!out) continue;
    const x = Object.assign(plain(s), { dropouts: [{ singerId: out.id, kind: 'health', day: s.day, choice: 'shrink', subId: null }] });
    assert.equal(countOf(x).count, row.count + 1);
  }
  assert.ok(short > 0 && enough > 0 && grew > 0, JSON.stringify({ short, enough, grew }));
});

test('(6) 出演の要求の count は、打診の前は声がけした歌手を数える（声がけした当てはまる歌手がいるのに 0 に見えない）：打診を開いたときの数と続く', () => {
  let some = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s = toPhase(Q, contract(QUIET, seed, ['s4']), 'offer');
    const before = Object.assign(plain(s), { phase: 'year', cast: [] }); // 打診を開く前の形（声がけは済み、出場者はまだいない）
    const row = Q.view(before).policy.binds.find((b) => b.key === 'castCount');
    const booked = s.bookings.filter((b) => row.genres.includes(singerOf(s, b.singerId).genre)).length;
    assert.equal(row.count, booked, `seed ${seed}`);
    assert.equal(Q.view(s).policy.binds.find((b) => b.key === 'castCount').count, booked, `seed ${seed}：打診を開いたとき`);
    if (booked > 0) some += 1;
    // 声がけした歌手が活動自粛になっても、二重には数えない
    const hit = s.bookings.find((b) => row.genres.includes(singerOf(s, b.singerId).genre));
    if (!hit) continue;
    const gone = Object.assign(plain(before), { suspended: [{ singerId: hit.singerId, day: s.day }] });
    assert.equal(Q.view(gone).policy.binds.find((b) => b.key === 'castCount').count, booked, `seed ${seed}：活動自粛`);
  }
  assert.ok(some > 0);
});

test('(6) 来なくなった指名の歌手の行：降板・活動自粛・引退宣言でほかの場、のときだけ off が true で、理由の短い文が付く（判定しない）。宣言しただけなら false', () => {
  const base = plain(toPhase(Q, contract(QUIET, 4, ['s1', 's2']), 'order'));
  const id = nomineeIn(base);
  const day = base.day - 10;
  const texts = config.sponsor.bindTexts.off;
  const drop = { singerId: id, kind: 'health', day, choice: 'shrink', subId: null };
  for (const [patch, text] of [
    [{}, null],
    [{ retiring: [{ singerId: id, day, lastStage: true, away: false }] }, null],
    [{ dropouts: [drop] }, texts.dropout],
    [{ suspended: [{ singerId: id, day, before: true }] }, texts.suspended],
    [{ suspended: [{ singerId: id, day, before: false }], dropouts: [drop] }, texts.suspended], // 打診のあとの活動自粛は降板にもなる
    [{ retiring: [{ singerId: id, day, lastStage: false, away: true }] }, texts.retired],
  ]) {
    const x = Object.assign(plain(base), patch);
    if (text) Object.assign(x, { cast: x.cast.filter((c) => c.id !== id), order: x.order.filter((y) => y !== id) });
    const v = Q.view(x);
    const rows = plain(v.policy.binds).filter((b) => b.key === 'nominate').map((b) => [b.singerId, b.off, b.offText]);
    assert.deepEqual(rows, [[id, text !== null, text]], text || 'そのまま');
    if (text) assert.deepEqual(brokenOf(step(Q, x, PROCEED)), [], text);
  }
  assert.equal(new Set(Object.values(texts)).size, 3);
  for (const t of Object.values(texts)) assert.ok(t && t.length <= 24, t);
});

test('(6) 履歴：契約したときに指名の行（どの会社が、だれを）が残る。指名のない会社だけなら出ない。結果（result.sponsorBroken）に降りられた会社が残り、翌年は空に戻る', () => {
  const s = contract(QUIET, 8, ['s1', 's2']);
  const lines = plain(s.feed).filter((x) => x.text.includes('の指名：')).map((x) => x.text);
  assert.deepEqual(lines, ['s2'].map((id) => `${sponsorOf(id).name}の指名：${QUIET.binds.textOf(s, s.binds.find((b) => b.sponsorId === id && b.key === 'nominate'))}`));
  assert.ok(!contract(QUIET, 8, ['s4']).feed.some((x) => x.text.includes('の指名：')));
  let x = toRound(Q, s, 'summer');
  x = unpick(Q, x);
  const want = plain(Q.view(x).booking.breaks);
  assert.deepEqual(want.map((b) => b.sponsorId), ['s2']);
  const end = run(Q, x, (q) => q.phase === 'result');
  assert.deepEqual(plain(Q.view(end).result.sponsorBroken), want);
  assert.equal(Q.view(end).result.nextBudgetPenalty, r1(end.borrow), '翌年の予算は縛りで減らない（前借りの分だけ）');
  const next = run(Q, end, (q) => q.phase !== 'result');
  if (next.phase !== 'ending') assert.deepEqual([plain(next.broken), plain(next.binds)], [[], []]);
});

// ---------------------------------------------------------------------------
// (7) sim の2つの AI（完了条件の13。企画書16.7「自分から約束を破らない」。docs/api.md 12.7）
// ---------------------------------------------------------------------------

// balanced の契約は config.sim.balanced.sponsors の決め打ち（s1・s4）で、指名のある s2 とは契約しない。偶数のシードは、どちらの AI にも s2 と s4 の契約を決めてやる
test('(7) 2つの AI は縛りを守る：指名の歌手に8月に声がけし、取り消さない。降りられる年は balanced・popular とも5%以下で、数は sim の行と同じ', () => {
  for (const policy of ['balanced', 'popular']) {
    let years = 0;
    let broken = 0;
    const nominated = { asked: 0, held: 0 };
    for (let seed = 1; seed <= 60; seed += 1) {
      let s = U.create({ seed });
      let ev = 0;
      const rows = [];
      while (s.phase !== 'ending' && s.year <= 3) {
        const forced = seed % 2 === 0 && s.phase === 'sponsor' && !(s.draft.sponsors.includes('s2') && s.draft.sponsors.includes('s4'));
        const flip = forced && (s.draft.sponsors.find((id) => !['s2', 's4'].includes(id)) || ['s2', 's4'].find((id) => !s.draft.sponsors.includes(id)));
        const a = forced ? { type: 'toggleSponsor', sponsor: flip } : s.phase === 'sponsor' && seed % 2 === 0 ? PROCEED : Dopa.sim.decide(s, policy);
        assert.notEqual(a.type, 'releaseBooking');
        const summer = s.phase === 'booking' && s.booking.round === 'summer';
        const want = summer && s.binds.find((b) => b.key === 'nominate');
        const r = step(U, s, a);
        ev += brokenOf(r).length;
        if (want && r.events.some((e) => e.type === 'bookingClosed')) {
          nominated.asked += 1;
          if (r.state.bookings.some((b) => b.singerId === want.singerId)) nominated.held += 1;
          assert.deepEqual(brokenOf(r), [], `${policy} seed ${seed} ${s.year}年目`);
        }
        if (r.state.phase === 'result' && s.phase === 'show') {
          rows.push(ev);
          ev = 0;
        }
        s = r.state;
      }
      years += rows.length;
      broken += rows.filter(Boolean).length;
      if (seed <= 11 && seed % 2) assert.deepEqual(plain(Dopa.sim.playRun({ seed, policy }).yearRows).slice(0, rows.length).map((y) => y.sponsorsBroken), rows, `${policy} seed ${seed}`);
    }
    assert.ok(years > 100 && nominated.asked > years * 0.2 && nominated.held === nominated.asked, `${policy} 指名を守った ${JSON.stringify(nominated)}/${years}`);
    assert.ok(broken <= years * 0.05, `${policy} ${broken}/${years}`);
  }
});

test('(7) 参考の数 brokenYearRate は、降りられたスポンサーのいる年 ÷ すべての年', () => {
  const runs = Dopa.sim.many({ n: 2, policy: 'balanced', seedFrom: 1 });
  const rows = runs.flatMap((r) => r.yearRows);
  rows.forEach((y, i) => (y.sponsorsBroken = i === 0 ? 2 : i === 1 ? 1 : 0));
  assert.equal(Dopa.sim.stats(runs).brokenYearRate, 2 / rows.length);
  assert.equal(Dopa.sim.stats([]).brokenYearRate, 0);
});

// ---------------------------------------------------------------------------
// (8) 純粋・乱数
// ---------------------------------------------------------------------------

test('(8) 見込みは state を書き換えず、判定・撤退は本筋の乱数を引かない（守っても破っても rng は同じ。出演交渉は回したあとの、閉じる決定で見る）', () => {
  const s = toSummer(7, ['s2', 's4']);
  const bad = unpick(Q, s, [nomineeIn(s)]);
  const o = toOrder(7, ['s2', 's4']);
  const n = toPhase(Q, contract(QUIET, 7, ['s2', 's4']), 'announce');
  const badNews = plain(n);
  badNews.singers.forEach((x) => (x.genre = 'y00'));
  const f = toPhase(Q, contract(QUIET, 7, ['s2', 's4']), 'offer');
  const spun = [s, bad].map((x) => (QUIET.booking.spinners(x).length ? step(Q, x, PROCEED).state : x));
  for (const x of [...spun, n, badNews, o, f]) {
    const json = JSON.stringify(x);
    const one = JSON.stringify(Q.view(x));
    assert.equal(JSON.stringify(Q.view(x)), one);
    const r = Q.apply(x, x.phase === 'offer' ? { type: 'releaseBooking', singerId: nomineeIn(x) } : PROCEED);
    if (x === spun[1] || x === badNews || x === f) assert.equal(brokenOf(r).length, 1);
    assert.equal(r.state.rng, x.rng);
    assert.equal(JSON.stringify(x), json);
  }
});

// ---------------------------------------------------------------------------
// (9) 保存（7E4）
// ---------------------------------------------------------------------------

test('(9) 記録（broken）のない形の保存は空で埋めて読み、破った年をはさんでも次の年の始めを保存して続けられる。壊れた broken は読まない', () => {
  const parsed = Dopa.save.parse(T706[Object.keys(T706).find((k) => /^year/.test(k))]);
  assert.ok(!('broken' in parsed.run));
  const s = Dopa.save.resume(parsed.run);
  assert.deepEqual(plain(s.broken), []);
  // ひかり自動車とも契約して、声がけを全部空ける（指名を破る）
  const spoil = (x, acts) => (x.phase === 'sponsor' && !x.draft.sponsors.includes('s2') && (x.draft.sponsors.length < 2 ? { type: 'toggleSponsor', sponsor: 's2' } : { type: 'toggleSponsor', sponsor: x.draft.sponsors.at(-1) })) || (x.phase === 'booking' && dropOne(x)) || acts[0];
  let broke = 0;
  for (const start of [s].concat([1, 2, 3, 4, 5, 6].map((seed) => U.create({ seed })))) {
    let hit = 0;
    const y = run(U, start, (x) => {
      hit = Math.max(hit, x.broken.length);
      return x.year > start.year || x.phase === 'ending';
    }, spoil);
    assert.ok(hit >= 1);
    if (y.phase === 'ending') continue;
    broke += 1;
    assert.deepEqual(plain(y.broken), []);
    assert.deepEqual(plain(Dopa.save.resume(Dopa.save.toRun(y))), plain(y));
  }
  assert.ok(broke >= 3, `破った年 ${broke}`);
  const c = plain(U.create({ seed: 3 }));
  for (const bad of [null, {}, 'x', [1], ['s1'], [{ sponsorId: 1, amount: 1 }], [{ sponsorId: 's1' }]]) assert.equal(Dopa.save.resume(Object.assign(plain(c), { broken: bad })), null, JSON.stringify(bad));
});
