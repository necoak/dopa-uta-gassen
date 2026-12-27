// 10月の打診で頼む順を、いつも1つの決まりにする（D-100。企画書16.10・16.12）：約束に要る人 → 足りない世代をよく埋める人 → 行の並び。
// Dopa.engine.askOrder(state, asks) が並べかえ、board(state, asks) は渡された並びによらず、この順で数えた見込みを返す。おまかせも同じ順で頼む
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const D = loadEngine();
const E = D.engine;
D.config.producer.missLimit = 99; // 更迭なしで3年目まで見る（この読み込みだけ）
const { generations, show, tiers } = structuredClone(D.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const standard = (id) => ({ type: 'offer', singerId: id, fee: 'standard' });
const singerOf = (s, id) => s.singers.find((x) => x.id === id);
const openRows = (s) => [...E.view(s).offer.rows].filter((r) => !r.filledBy);
const orders = (list) => (list.length < 2 ? [list] : list.flatMap((x, i) => orders(list.filter((y, k) => k !== i)).map((o) => [x].concat(o))));

// 打診を開いたところを、seed ごとに3年目まで見る。行が2つの年は、声がけを1つ取り消して3つにした state も見る
function visit(from, to, fn) {
  for (let seed = from; seed <= to; seed += 1) {
    let s = E.create({ seed });
    while (s.phase !== 'ending' && s.year <= 3) {
      if (s.phase === 'offer' && !s.offers.last && openRows(s).length) {
        const label = `seed ${seed} ${s.year}年目`;
        fn(s, label);
        const release = E.actions(s).filter((a) => a.type === 'releaseBooking');
        if (release.length) {
          const x = E.apply(s, release[seed % release.length]).state;
          if (x.phase === 'offer') fn(x, `${label}（取り消し）`);
        }
      }
      s = E.apply(s, E.actions(s)[0]).state;
    }
  }
}

// 決まりを、view と state の素の数から書いたもの（src の式は使わない）：[{ id, wanted, cut（足りない世代の減り）, place }]
function ruleOf(s, ids) {
  const v = E.view(s);
  const lacks = v.offer.demands.filter((d) => d.lack > 0).map((d) => d.sponsorId);
  const binds = v.policy.binds.filter((b) => b.key === 'castCount' && lacks.includes(b.sponsorId));
  const tier = (x) => tiers.filter((t) => x.appearances >= t.minAppearances).slice(-1)[0].key;
  const fits = (b, x) => (!b.genres.length || b.genres.includes(x.genre)) && (!b.tiers.length || b.tiers.includes(tier(x)));
  const lackOf = (list) => generations.reduce((a, g, i) => a + Math.max(0, show.shortfall.need - list.reduce((b, x) => b + x.reach[i], 0)) / show.shortfall.need, 0);
  const cast = s.cast.map((c) => singerOf(s, c.id));
  const place = v.offer.rows.flatMap((r) => r.cards.map((c) => c.singerId));
  return ids.map((id) => {
    const x = singerOf(s, id);
    return { id, wanted: binds.some((b) => fits(b, x)), cut: Math.round((lackOf(cast) - lackOf(cast.concat(x))) * 1e6), place: place.indexOf(id) };
  });
}

// その年の頼み方をいくつか：おすすめのまま・行ごとに k 枚目・提示を替えたもの・引退を宣言した人に無理な演出を約束するもの
function askSets(s) {
  const rows = openRows(s);
  const rec = rows.map((r) => r.recommended);
  const cards = rows.map((r) => r.cards.filter((c) => c.state === 'free' || c.state === 'held').map((c) => c.singerId));
  const picks = [0, 1, 2].map((k) => cards.map((list) => list[Math.min(k, list.length - 1)]));
  const sets = { rec: rec.map(standard), first: picks[0].map(standard), last: picks[2].map(standard) };
  sets.fees = picks[1].map((id, i) => ({ type: 'offer', singerId: id, fee: ['low', 'high', 'standard'][i % 3] }));
  const at = cards.findIndex((list) => list.some((id) => D.casting.canAskFarewell(s, id)));
  if (at >= 0) sets.farewell = rec.map((id, i) => (i === at ? { type: 'offerFarewellStage', singerId: cards[at].find((x) => D.casting.canAskFarewell(s, x)) } : standard(id)));
  return sets;
}

test('askOrder：約束に要る人 → 足りない世代をよく埋める人 → 行の並び。渡した並びによらず同じ順。返すのは渡した操作そのもので、渡した並びも state も書き換えない', () => {
  const seen = { sets: 0, wanted: 0, cut: 0, place: 0, three: 0, farewell: 0 };
  visit(1, 40, (s, label) => {
    const before = JSON.stringify(s);
    for (const [name, asks] of Object.entries(askSets(s))) {
      const want = ruleOf(s, asks.map((a) => a.singerId)).sort((a, b) => b.wanted - a.wanted || b.cut - a.cut || a.place - b.place);
      for (const order of orders(asks)) {
        const given = order.slice();
        const got = E.askOrder(s, order);
        assert.deepEqual(plain(got).map((a) => a.singerId), plain(want.map((x) => x.id)), `${label} ${name}`);
        assert.ok(got.length === order.length && [...got].every((a) => order.includes(a)), '同じ物を返す');
        assert.ok(order.every((a, i) => a === given[i]), '渡した並びはそのまま');
      }
      seen.sets += 1;
      if (asks.length > 2) seen.three += 1;
      if (name === 'farewell') seen.farewell += 1;
      for (let i = 1; i < want.length; i += 1) seen[want[i - 1].wanted !== want[i].wanted ? 'wanted' : want[i - 1].cut !== want[i].cut ? 'cut' : 'place'] += 1;
    }
    assert.equal(JSON.stringify(s), before);
    assert.deepEqual(plain(E.askOrder(s, [])), []);
  });
  if (process.env.SEEN) console.log(JSON.stringify(seen));
  assert.ok(seen.wanted > 30 && seen.cut > 100 && seen.place > 30 && seen.three > 100 && seen.farewell > 10, JSON.stringify(seen));
});

test('board：asks の並びを変えても同じ見込み（行が3つの年・出演の要求が残る年・提示の違う asks・無理な演出の約束も）', () => {
  // 並べかえないエンジン（渡された並びのまま数える）なら、見込みが並びで変わる年が十分にある
  const raw = loadEngine();
  raw.casting.sortAsks = (state, asks) => asks;
  const seen = { sets: 0, three: 0, demand: 0, fees: 0, farewell: 0, wouldMove: 0 };
  visit(1, 12, (s, label) => {
    const demand = E.view(s).offer.demands.some((d) => d.lack > 0);
    for (const [name, asks] of Object.entries(askSets(s))) {
      const all = orders(asks);
      if (all.length < 2) continue;
      const base = D.forecast.look(s, asks);
      const shown = plain(E.board(s, asks));
      for (const order of all.slice(1)) {
        assert.deepEqual(plain(D.forecast.look(s, order)), plain(base), `${label} ${name}`);
        assert.deepEqual(plain(E.board(s, order)), shown, `${label} ${name}`);
      }
      seen.sets += 1;
      if (asks.length > 2) seen.three += 1;
      if (demand) seen.demand += 1;
      if (seen[name] !== undefined) seen[name] += 1;
      if (new Set(all.map((o) => raw.forecast.look(s, o).chance)).size > 1) seen.wouldMove += 1;
    }
  });
  if (process.env.SEEN) console.log(JSON.stringify(seen));
  assert.ok(seen.three > 40 && seen.demand > 40 && seen.fees > 20 && seen.farewell > 3 && seen.wouldMove > 30, JSON.stringify(seen));
});

test('board：おすすめの人をそのまま asks で渡したときと、asks を空にした・省いたときの見込みは、いつも同じ（丸める前も）', () => {
  let n = 0;
  visit(1, 60, (s, label) => {
    const asks = openRows(s).map((r) => standard(r.recommended));
    for (const order of [asks, asks.slice().reverse()]) assert.deepEqual(plain(D.forecast.look(s, order)), plain(D.forecast.look(s, [])), label);
    assert.equal(E.board(s, asks).chance, E.board(s).chance, label);
    n += 1;
  });
  assert.ok(n > 200, `${n}`);
});

// おまかせは、次の人が約束の人でないのに約束がまだ足りないとき（2つの約束が残る年に、1つ目の約束の人を2人続けて頼むところ、など）、そこで決め直す（casting.offPromise）。そこまでを見る
test('おまかせも同じ順：断られるか決め直すまでは、おすすめの人に askOrder の順で頼む（引退を宣言した人がおすすめの年は、その人をあと回しにするので除く）', () => {
  const seen = { years: 0, whole: 0, moved: 0, again: 0 };
  visit(1, 60, (s, label) => {
    const rec = openRows(s).map((r) => r.recommended);
    if (rec.some((id) => D.casting.canAskFarewell(s, id))) return;
    const asked = [...E.apply(s, { type: 'autoOffer' }).events].filter((e) => e.type === 'offered');
    const want = plain(E.askOrder(s, rec.map(standard))).map((a) => a.singerId);
    let t = s;
    let i = 0;
    for (; i < want.length; i += 1) {
      if (E.view(t).offer.demands.some((d) => d.lack > 0 && d.ok) && !ruleOf(t, [want[i]])[0].wanted) {
        seen.again += 1;
        break;
      }
      assert.equal(asked[i].singerId, want[i], `${label} ${i + 1}人目`);
      if (asked[i].answer !== 'accept') break;
      t = E.apply(t, standard(want[i])).state;
      if (!t.cast.some((c) => c.id === want[i])) break;
    }
    seen.years += 1;
    if (i === want.length) seen.whole += 1;
    if (want.some((id, k) => id !== rec[k])) seen.moved += 1;
  });
  if (process.env.SEEN) console.log(JSON.stringify(seen));
  assert.ok(seen.years > 150 && seen.whole > 60 && seen.moved > 40 && seen.again < seen.years * 0.1, JSON.stringify(seen));
});
