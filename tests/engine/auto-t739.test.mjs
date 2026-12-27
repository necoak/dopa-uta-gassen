// 打診のおまかせと、ケチ進行のおまかせが、画面のおすすめとスポンサーの約束（出演の要求）を守ること（T-739。qa が T-740 で見つけた不具合の直し。企画書16.8・16.12、D-087 (3)・D-096 (3)）。
//   A 押したときに選ばれていた人に頼む　B 果たせる約束は、断られ続けても必ず果たす　C 「安い歌手に替える」で約束を破らない　E 引退を宣言した人のほうが数字の高い行の★の文
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const D = loadEngine();
const E = D.engine;
D.config.producer.missLimit = 99; // 更迭なしで2年目も見る（この読み込みだけ）
const NEED = D.config.cast.perTeam * 2;
const CONTRACTS = [['s1', 's4'], ['s4'], ['s3', 's4'], ['s1', 's3'], ['s2', 's4'], ['s1', 's2'], ['s2', 's3']];
const next = (s) => E.apply(s, E.actions(s)[0]).state;
const singer = (s, id) => s.singers.find((x) => x.id === id);
const offered = (events) => [...events].filter((e) => e.type === 'offered');
const demandsOk = (s) => E.view(s)[s.phase].demands.every((d) => d.ok);

function contract(s, want) {
  let x = s;
  for (const id of x.draft.sponsors.filter((y) => !want.includes(y)).concat(want.filter((y) => !x.draft.sponsors.includes(y)))) x = E.apply(x, { type: 'toggleSponsor', sponsor: id }).state;
  assert.deepEqual([...x.draft.sponsors].sort(), [...want].sort());
  return E.apply(x, { type: 'proceed' }).state;
}
// 出演交渉の1回の札を、足りなくなる手前まで、出演の要求に当てはまる人をいちばん少なく選ぶ（同じ数なら前の組）
function fewest(s) {
  const rows = E.view(s).booking.rows;
  const setsOf = (r) => (r.take === 1 ? r.cards.map((c) => [c]) : r.cards.flatMap((a, i) => r.cards.slice(i + 1).map((b) => [a, b])));
  let best = null;
  for (const way of rows.reduce((all, r) => all.flatMap((w) => setsOf(r).map((x) => w.concat(x))), [[]])) {
    const hits = way.filter((c) => c.demandedBy.length).length;
    if (best && hits >= best.hits) continue;
    let x = s;
    const want = way.map((c) => c.singerId);
    const have = rows.flatMap((r) => r.cards).filter((c) => c.picked).map((c) => c.singerId);
    for (const id of have.filter((y) => !want.includes(y)).concat(want.filter((y) => !have.includes(y)))) x = E.apply(x, { type: 'toggleCandidate', singerId: id }).state;
    if (demandsOk(x)) best = { x, hits };
  }
  return best ? best.x : s;
}
// 打診を開いたところを、seed ごとに2年目まで見る。few なら、出演交渉は fewest で選ぶ
function visit(from, to, few, fn) {
  for (let seed = from; seed <= to; seed += 1) {
    let s = E.create({ seed });
    while (s.phase !== 'ending' && s.year <= 2) {
      if (s.phase === 'offer') s = fn(s, `seed ${seed} ${s.year}年目`) || s;
      if (s.phase === 'sponsor') s = contract(s, CONTRACTS[seed % CONTRACTS.length]);
      else if (few && s.phase === 'booking' && s.booking.stage === 'pick') s = E.apply(fewest(s), { type: 'proceed' }).state;
      else s = next(s);
    }
  }
}

test('A：だれも断らなければ、おまかせは、押したときに画面で選ばれていた人（rows[].recommended）の全員に、その行で頼む（受けた人のあとで札が入れかわっても）', () => {
  const seen = { all: 0, moved: 0 };
  visit(1, 160, false, (s, label) => {
    const rec = Object.fromEntries(E.view(s).offer.rows.filter((r) => !r.filledBy).map((r) => [r.recommended, r.key]));
    const { events, state } = E.apply(s, { type: 'autoOffer' });
    const asks = offered(events);
    if (!asks.length || asks.some((e) => e.answer !== 'accept')) return;
    assert.deepEqual(asks.map((e) => e.singerId).sort(), Object.keys(rec).sort(), label);
    for (const id of Object.keys(rec)) assert.equal(state.cast.find((c) => c.id === id).place, rec[id], label);
    seen.all += 1;
    // 1人目を手で頼むと、ほかのおすすめの人が札からいなくなる年（おまかせでは、そのまま頼む）
    const one = E.apply(s, { type: 'offer', singerId: asks[0].singerId, fee: 'standard' }).state;
    const cards = one.offers.rows.filter((r) => !r.filledBy).flatMap((r) => r.cards);
    if (asks.slice(1).some((e) => !cards.includes(e.singerId))) seen.moved += 1;
  });
  assert.ok(seen.all > 150 && seen.moved >= 3, JSON.stringify(seen));
});

test('B：打診を開いたときに果たせる約束（demands の ok）は、断られ続けても、おまかせで必ず果たす。約束に当てはまる人が、引退を宣言した人のほかにはぎりぎりの年も', () => {
  const seen = { years: 0, tight: 0, refused: 0 };
  visit(1, 140, true, (s, label) => {
    if (!E.view(s).offer.demands.some((d) => d.lack > 0) || !demandsOk(s)) return;
    seen.years += 1;
    if (s.retiring.some((x) => D.casting.canAskFarewell(s, x.singerId))) seen.tight += 1;
    for (const rng of [s.rng, 11 + s.seed, 9000 + s.seed]) { // 返事のくじを替えて3回
      const r = E.apply(Object.assign({}, s, { rng }), { type: 'autoOffer' });
      assert.equal(r.state.cast.length, NEED);
      const v = E.view(r.state).offer;
      assert.ok(v.demands.every((d) => d.lack === 0), `${label} くじ ${rng}：${JSON.stringify(v.demands)}`);
      if (offered(r.events).some((e) => e.answer === 'decline' && D.binds.demandedBy(s, singer(s, e.singerId)).length)) seen.refused += 1;
    }
  });
  assert.ok(seen.years > 100 && seen.tight > 25 && seen.refused > 60, JSON.stringify(seen));
  if (process.env.SEEN) console.log(seen);
});

test('B：引退を宣言した人がいないと果たせない約束がある年（画面の demands は ok）は、おすすめ・おまかせがその人に頼み、約束を果たす', () => {
  // seed 45 の2年目（契約 s1＋s3）：両方に当てはまる人が、宣言した1人だけ。残りの席は2つ、足りないのは s1 2組・s3 1組
  let s = E.create({ seed: 45 });
  while (!(s.phase === 'offer' && s.year === 2)) s = s.phase === 'sponsor' ? contract(s, ['s1', 's3']) : next(s);
  const id = s.retiring[0].singerId;
  assert.ok(demandsOk(s) && D.cards.plan(s, D.casting.standIns(s)).want.length === 1);
  assert.ok(E.view(s).offer.rows.some((r) => r.recommended === id));
  for (let rng = 1; rng <= 40; rng += 1) {
    const r = E.apply(Object.assign({}, s, { rng }), { type: 'autoOffer' });
    assert.ok(offered(r.events).some((e) => e.singerId === id && e.answer === 'accept'));
    assert.ok(E.view(r.state).offer.demands.every((d) => d.lack === 0), `くじ ${rng}`);
  }
});

test('B：約束に当てはまる人は、引退を宣言した人をぬいて数えてぎりぎりなら断らない（宣言した人は、ぎりぎりでなければ断ることがある）', () => {
  let n = 0;
  visit(1, 60, true, (s0, label) => {
    const s = JSON.parse(JSON.stringify(s0));
    const lacks = D.binds.lacks(s);
    if (lacks.length !== 1 || !s.retiring.length) return;
    const pool = D.casting.available(s).filter((x) => D.binds.counts(lacks[0].bind, x));
    const calm = pool.filter((x) => !s.retiring.some((y) => y.singerId === x.id));
    if (calm.length < lacks[0].lack || calm.length === pool.length) return;
    // 宣言していない人を、ぎりぎりの数になるまで断ったことにする
    for (const x of calm.splice(lacks[0].lack)) s.offers.declined.push(x.id);
    pool.splice(0, pool.length, ...D.casting.available(s).filter((x) => D.binds.counts(lacks[0].bind, x)));
    for (const x of calm) assert.equal(D.casting.refusal(s, x, 'standard').p, 0, label);
    for (const x of pool.filter((y) => !calm.includes(y))) assert.ok(D.casting.refusal(s, x, 'standard').p > 0, label);
    n += 1;
  });
  assert.ok(n >= 8, String(n));
});

test('C：ケチ進行の「おまかせで削る」は、出演の要求が果たせなくなる「安い歌手に替える」を、前借りも含むほかの手があるので選ばない（D-102）', () => {
  const seen = { cuts: 0, first: 0, swaps: 0, broken: 0, none: 0 };
  visit(1, 120, true, (s0, label) => {
    let s = E.apply(s0, { type: 'autoOffer' }).state;
    if (!E.view(s).offer.demands.length || E.view(s).offer.demands.some((d) => d.lack > 0)) return;
    const left = E.view(s).budget.left;
    for (const over of [0.2, 0.7, 1.5]) {
      const poor = JSON.parse(JSON.stringify(s));
      poor.money.meeting = Math.round((poor.money.meeting - left - over) * 10) / 10;
      let t = E.apply(poor, { type: 'proceed' }).state;
      assert.equal(t.phase, 'cut', label);
      const broken = (x) => D.binds.lacks(x).length > 0;
      // 失うものの小さい順だけで削っていくと、約束が破れる年がある
      let u = t;
      while (D.money.left(u.money) < 0) u = E.apply(u, { type: 'cut', id: [...D.money.cutOptions(u)].sort((a, b) => a.score - b.score || b.gain - a.gain)[0].id }).state;
      if (broken(u)) seen.first += 1;
      // 1つずつ削りながら見る：約束が破れる替え方は選ばない。ほかの手がなければ前借り（D-102）
      const x = JSON.parse(JSON.stringify(t));
      D.money.cutAll(x, (opt) => {
        const breaks = (o) => {
          const y = JSON.parse(JSON.stringify(x));
          D.money.applyCut(y, o);
          return broken(y);
        };
        assert.ok(!breaks(opt), `${label} −${over} ${opt.id}`);
        // 並び（view.cut.options と同じ）：破れる替え方はいちばん後ろ。前借りが出るのは、ほかの手がないか、みな破れる替え方のとき
        const list = [...D.money.cutOptions(x)];
        const bad = list.map(breaks);
        assert.ok(bad.every((b, i) => b || !bad[i - 1]), `${label} ${list.map((o) => o.id)}`);
        assert.equal(list.some((o) => o.kind === 'borrow'), list.every((o, i) => o.kind === 'borrow' || bad[i]), label);
        if (opt.kind === 'borrow' && list.length > 1) seen.none += 1;
        D.money.applyCut(x, opt);
      });
      t = E.apply(t, { type: 'autoCut' }).state;
      assert.ok(E.view(t).budget.left >= 0, label);
      assert.deepEqual(JSON.parse(JSON.stringify(t.cast)), JSON.parse(JSON.stringify(x.cast)));
      if (t.offers.cutOut) seen.swaps += 1;
      if (broken(t)) seen.broken += 1;
      seen.cuts += 1;
    }
  });
  assert.ok(seen.cuts > 200 && seen.first >= 5 && seen.swaps >= 5 && seen.broken === 0 && seen.none >= 1, JSON.stringify(seen));
  if (process.env.SEEN) console.log(seen);
});

test('E：全世代に届いた年の10月、行の中で引退を宣言した人の予想がいちばん高ければ、★は「数字はいちばん」でなく「数字が高い」（★は宣言した人には付かない）', () => {
  const seen = { most: 0, more: 0 };
  visit(1, 160, false, (s, label) => {
    for (const row of E.view(s).offer.rows) {
      const list = row.cards.filter((c) => c.state === 'free' || c.state === 'held');
      const best = list.find((c) => c.reason.key === 'best');
      if (!best) continue;
      const over = list.filter((c) => c.rating > best.rating);
      assert.equal(best.reason.text, over.length ? '数字が高い' : '数字はいちばん', `${label} ${row.key}`);
      for (const c of over) assert.ok(s.retiring.some((x) => x.singerId === c.singerId) && !c.reason.star, label);
      seen[over.length ? 'more' : 'most'] += 1;
    }
  });
  assert.ok(seen.most > 50 && seen.more >= 3, JSON.stringify(seen));
});

// ---- D-102：だれに頼むかを決めるのは、おすすめ（casting.offerPlan）の1か所だけ ----

// 引退を宣言した人の選び方を、頼める札の全部の組と比べる：果たせる約束の数がいちばん多く、その中で、よけられる人（その行にほかに頼める人がいる）をいちばん少なく選んでいる
function checkShy(X, s, label, seen) {
  const retires = (id) => s.retiring.some((x) => x.singerId === id);
  const rows = [...X.engine.view(s).offer.rows].filter((r) => !r.filledBy).map((r) => ({ rec: r.recommended, ids: [...r.cards].filter((c) => ['free', 'held'].includes(c.state)).map((c) => c.singerId) }));
  if (!rows.some((r) => r.ids.some(retires))) return;
  const lacks = X.binds.lacks(s);
  const kept = (ids) => lacks.filter((x) => ids.filter((id) => X.binds.counts(x.bind, singer(s, id))).length >= x.lack).length;
  const shy = (ids) => ids.filter((id, i) => retires(id) && !rows[i].ids.every(retires)).length;
  const ways = rows.map((r) => r.ids).reduce((all, list) => all.flatMap((w) => list.map((id) => w.concat(id))), [[]]);
  const most = Math.max(...ways.map(kept));
  const rec = rows.map((r) => r.rec);
  assert.equal(kept(rec), most, `${label}：約束をもっと果たせる`);
  assert.equal(shy(rec), Math.min(...ways.filter((w) => kept(w) === most).map(shy)), `${label}：よけられる人に頼む`);
  if (rows.some((r) => r.ids.every(retires))) seen.only += 1; // ほかに頼める人のいない行
  if (shy(rec)) seen.needed += 1; // その人でないと約束が果たせない
  else seen.shy += 1;
}

// スポンサーを選び替えながら（want が null なら、おすすめのまま）、主ボタンだけ（ケチ進行は「おまかせで削る」）で years 年目まで進め、おまかせ1回ごとに確かめる：
// 頼む相手は、押したとき・だれかが断った（保留した）ときに、画面に出るおすすめ（その場の state の view の rows[].recommended）の全員に、engine.askOrder の順で。
// 出演の約束で会社が降りる年はない
function mainButton(X, seed, years, want, seen) {
  const U = X.engine;
  const at = (s) => [...U.view(s).offer.rows].filter((r) => !r.filledBy).map((r) => r.recommended);
  const { ask } = X.casting;
  const { lookOffer } = X.forecast;
  let s = U.create({ seed });
  let done = 0;
  while (s.phase !== 'ending' && s.year <= years) {
    if (s.phase === 'sponsor' && want && done !== s.year) {
      done = s.year;
      for (const on of [true, false]) for (const o of [...U.view(s).sponsor.options]) if (!!o.picked === on && want.includes(o.id) !== on) s = U.apply(s, { type: 'toggleSponsor', sponsor: o.id }).state;
    }
    const acts = [...U.actions(s)];
    const act = acts.find((a) => a.type === 'autoCut') || acts[0];
    const label = `seed ${seed} ${s.year}年目（${want || 'おすすめの会社'}）`;
    if (act.type === 'autoOffer') {
      let list = []; // これから頼むはずの人
      let trying = false; // 見込みの試しの中（本当の打診ではない）
      X.forecast.lookOffer = (...args) => {
        trying = true;
        const out = lookOffer(...args);
        trying = false;
        return out;
      };
      X.casting.ask = (state, rng, singer, fee) => {
        if (trying) return ask(state, rng, singer, fee);
        if (!list.length) {
          const rec = at(state);
          checkShy(X, state, label, seen);
          assert.ok(rec.every(Boolean) && new Set(rec).size === rec.length, `${label}：${rec}`);
          list = [...U.askOrder(state, rec.map((id) => ({ type: 'offer', singerId: id, fee: 'standard' })))].map((a) => a.singerId);
        }
        const id = list.shift();
        assert.equal(singer.id, id, `${label}：おすすめと違う人に頼んだ（残りのおすすめ ${[id].concat(list)}）`);
        const r = ask(state, rng, singer, fee);
        if (r.answer !== 'accept') list = [];
        seen.asks += 1;
        if (r.answer !== 'accept') seen.missed += 1;
        if (s.retiring.some((x) => x.singerId === id)) seen.retiring += 1;
        return r;
      };
    }
    const r = U.apply(s, act);
    X.casting.ask = ask;
    X.forecast.lookOffer = lookOffer;
    for (const e of r.events) if (e.type === 'sponsorBroken') assert.notEqual(e.bindKey, 'castCount', `${label} ${s.phase}：出演の約束で ${e.sponsorId} が降りた`);
    if (s.phase === 'result') seen.years += 1;
    s = r.state;
  }
}
const engineOf = (keep) => {
  const X = loadEngine();
  if (keep) X.config.producer.targetStart = 5; // 更迭なし
  return X;
};
const blank = () => ({ years: 0, asks: 0, missed: 0, retiring: 0, only: 0, needed: 0, shy: 0 });

test('D-102：qa が見つけた年（回562-1）。おまかせはいつも画面のおすすめの人に頼み、出演の約束で会社は降りない', () => {
  const real = engineOf(false);
  const kept = engineOf(true);
  const seen = blank();
  for (const [X, seed, years, want] of [
    [real, 795, 2, null], [real, 268, 2, null], [real, 135, 3, null], [real, 46, 3, null], [kept, 135, 3, null], [kept, 46, 3, null],
    [real, 135, 3, CONTRACTS[135 % 7]], [real, 46, 3, CONTRACTS[46 % 7]], [kept, 135, 3, CONTRACTS[135 % 7]], [kept, 46, 3, CONTRACTS[46 % 7]], [kept, 444, 2, ['s1', 's4']],
    [real, 2032, 2, ['s1', 's3']], [kept, 305, 3, ['s2', 's3']], [kept, 321, 3, ['s3', 's4']], [real, 1423, 5, ['s1', 's3']],
  ]) mainButton(X, seed, years, want, seen);
  assert.ok(seen.missed >= 10 && seen.retiring >= 5, JSON.stringify(seen));
});

for (const [name, from, to, keep, swap] of [
  ['社を選び替えて、更迭なし', 1, 300, true, true],
  ['社を選び替えて、更迭なし（続き）', 301, 600, true, true],
  ['おすすめの会社のまま', 1, 300, false, false],
]) {
  test(`D-102：seed ${from}〜${to} の3年（${name}）で、頼む人はいつも画面のおすすめ。引退を宣言した人に頼むのは、その人でないと約束が果たせないか、行にほかに頼める人がいないときだけ。出演の約束で会社が降りる年は0`, () => {
    const X = engineOf(keep);
    const seen = blank();
    for (let seed = from; seed <= to; seed += 1) mainButton(X, seed, 3, swap ? CONTRACTS[seed % CONTRACTS.length] : null, seen);
    assert.ok(seen.years > 700 && seen.asks > 2000 && seen.missed > 300 && seen.retiring > 15, JSON.stringify(seen));
    if (process.env.SEEN) console.log(seen);
  });
}
