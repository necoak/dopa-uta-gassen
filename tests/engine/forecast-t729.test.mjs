// 目標に届く見込み（T-729。企画書16.10「根拠を見て選べる出演交渉」、D-090・D-091、docs/api.md 12.11、docs/backlog.md「T-729 の完了条件」1〜4・7・8）。
// 期待する決まりは企画書と docs/api.md の文から写す。確率・上乗せ・ばらつきなどの数は仮なので config から読む。見込みが本当の割合と合うかは tools/sim.mjs --forecast。
// (1) 口の形と場面・純粋　(2) 式は1か所　(3) 当たりの場合分け　(4) 世代の升・札の数　(5) 秋の asks　(6) おまかせのつもり（recommended）　(7) ここまでの平均　(8) 上の板の差

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, ENGINE_DIR } = require('../helpers/engine.js');
const { plain, lcg } = require('../helpers/spring-rows.js');
const { pinTheme } = require('../helpers/plan.js');
const { unpick } = require('../helpers/booking.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const F = config.forecast;
const NEED = config.cast.perTeam * 2;
const GENS = config.generations.map((g) => g.key);
const r1 = (v) => Math.round(v * 10) / 10 + 0;
const sum = (list) => list.reduce((a, x) => a + x, 0);
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
const step = (E, s, a) => {
  const r = E.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
  return r.state;
};
function run(E, s, stop) {
  let x = s;
  for (let i = 0; i < 20000 && !stop(x); i += 1) x = step(E, x, E.actions(x)[0]);
  assert.ok(stop(x), `${x.phase} で止まらない`);
  return x;
}
const at = (D, seed, phase) => run(D.engine, D.engine.create({ seed }), (x) => x.phase === phase);
const singerOf = (s, id) => s.singers.find((x) => x.id === id);
const picksOf = (s) => s.booking.rows.flatMap((r) => r.picks);
// 札を n 回くじで押した出演交渉
function shaken(E, s, seed, n) {
  const rand = lcg(seed);
  let x = s;
  for (let i = 0; i < n; i += 1) {
    const acts = E.actions(x).filter((a) => a.type === 'toggleCandidate');
    x = step(E, x, acts[rand(acts.length)]);
  }
  return x;
}

// 世代の升：足し算の誤差を落としてから線と比べる（T-730。線ちょうどは ○）
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const stateOf = (v, line) => (r6(v) >= r6(line) ? 'ok' : r6(v) >= r6(line * F.half) ? 'half' : 'no');

// ---------------------------------------------------------------------------
// (1) 口の形と場面・純粋（完了条件1）
// ---------------------------------------------------------------------------

test('(1) board は出演交渉の選ぶ場面と打診だけ。ほかの場面と、回したあとは null。形は docs/api.md 12.11 のとおり', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 4; seed += 1) {
    for (let s = U.create({ seed }); s.phase !== 'ending' && s.year <= 2; s = step(U, s, U.actions(s)[0])) {
      const b = U.board(s);
      const spring = s.phase === 'booking' && s.booking.stage === 'pick';
      assert.equal(b !== null, spring || s.phase === 'offer', `${s.phase} ${s.booking && s.booking.stage}`);
      seen.add(s.phase === 'booking' ? s.booking.stage : s.phase);
      if (!b) continue;
      assert.deepEqual(Object.keys(b), ['chance', 'target', 'mid', 'low', 'high', 'gens', 'fills', 'cards']);
      assert.ok(Number.isInteger(b.chance) && b.chance >= F.chance[0] && b.chance <= F.chance[1]);
      assert.equal(b.target, s.target);
      assert.deepEqual(plain(b.gens.map((g) => [g.key, g.label])), GENS.map((k) => [k, k.slice(1)]));
      for (const g of b.gens) assert.ok(['ok', 'half', 'no'].includes(g.state));
      assert.equal(b.mid, r1(b.mid));
      if (spring) assert.ok(b.low === r1(b.low) && b.high === r1(b.high) && b.low <= b.mid && b.mid <= b.high, JSON.stringify([b.low, b.mid, b.high]));
      else assert.deepEqual([b.low, b.high], [null, null], '秋は当たりがもう決まっている');
      const cards = spring ? s.booking.rows.flatMap((r) => r.cards.map((c) => c.singerId)) : Dopa.cards.asks(s).map((x) => x.id);
      assert.deepEqual(Object.keys(b.cards).sort(), plain(cards).sort());
      for (const c of Object.values(b.cards)) {
        assert.deepEqual(Object.keys(c), ['rating', 'hitRating']);
        assert.equal(c.rating, r1(c.rating));
        if (!spring) assert.equal(c.hitRating, null);
      }
    }
  }
  for (const k of ['pick', 'spun', 'offer', 'show', 'stage', 'plan']) assert.ok(seen.has(k), k);
});

test('(1) board は state を書き換えず、本筋の乱数を引かず、2回呼んで同じ。board を呼びながら遊んでも、呼ばないプレイと一字も同じ', () => {
  for (let seed = 1; seed <= 4; seed += 1) {
    let a = U.create({ seed });
    let b = U.create({ seed });
    while (a.phase !== 'ending' && a.year <= 2) {
      const json = JSON.stringify(a);
      const x = U.board(a);
      assert.equal(JSON.stringify(a), json);
      assert.deepEqual(plain(U.board(plain(a))), plain(x));
      if (a.phase === 'offer') {
        const asks = U.actions(a).filter((y) => y.type === 'offer').slice(0, 2);
        U.board(a, asks);
        assert.equal(JSON.stringify(a), json);
      }
      const act = U.actions(a)[0];
      a = step(U, a, act);
      b = step(U, b, act);
    }
    assert.equal(JSON.stringify(a), JSON.stringify(b));
  }
});

// ---------------------------------------------------------------------------
// (2) 式は1か所（完了条件2）
// ---------------------------------------------------------------------------

test('(2) forecast.js は、視聴率・取りこぼし・当たり・断られる確率の数（show・booking・offer・trouble・plan の config）と sim を直に読まない', () => {
  const code = readFileSync(`${ENGINE_DIR}/forecast.js`, 'utf8').split('\n').map((x) => x.replace(/(^|\s)\/\/.*$/, '')).join('\n');
  const reads = [...code.matchAll(/Dopa\.config\.(\w+)(\.\w+)?/g)].map((m) => m[1] + (m[2] || '').replace('.map', ''));
  // 行の並び・枠・段の表（だれをどの枠に）と、世代の並び・丸めの桁だけは読んでよい
  assert.deepEqual([...new Set(reads)].sort(), ['booking', 'booking.rows', 'forecast', 'generations', 'rating.decimals'].sort());
  assert.ok(!/shortfall|strongAt|reachBase|generationWeights|highlight|refusal\.|\.prob \* \d|sim\b/.test(code));
  assert.deepEqual([...code.matchAll(/\bc\.(\w+)/g)].map((m) => m[1]).filter((k) => !['samples', 'stream', 'rows', 'tiers', 'id', 'row', 'tier', 'includes'].includes(k)), []);
});

test('(2) 見込みの部品から組み立てた平均が、当たりなしにした本番の state の show.expectedAvg と同じ（目玉・接戦を入れないとき。0.05 以内）。入れれば、その分だけ上がる', () => {
  const seen = { lacking: 0, ura: 0 };
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = plain(at(Dopa, seed, 'show'));
    for (const b of s.bookings) Object.assign(b, { hit: false, boost: 0 });
    s.hitCount = 0;
    if (seed % 5 === 0) for (const x of s.singers) x.reach[6] *= 0.2; // 取りこぼしのある年も
    const S = Dopa.show;
    const factor = S.factorOf(S.coverage(s));
    if (factor < 0.95) seen.lacking += 1;
    if (Dopa.plan.rivalOf(s).key) seen.ura += 1;
    const avgOf = (gap) => {
      const parts = S.forecastParts(s, gap);
      const count = sum(parts.map((p) => p.count));
      const after = sum(Dopa.plan.flatCases(s, 0).map((f) => f.p * f.value));
      return S.meanOf(sum(parts.map((p) => p.raw)) / count, sum(parts.map((p) => p.boost * p.count)) / count, factor, after);
    };
    assert.ok(near(avgOf(null), S.expectedAvg(s), 0.05), `seed ${seed}：${avgOf(null)} ${S.expectedAvg(s)}`);
    assert.ok(avgOf(F.gap) > avgOf(null) + 0.5, '目玉・接戦の分');
    assert.ok(avgOf(config.show.close.range) < avgOf(F.gap), '得点差が大きいほど、接戦の上乗せは小さい');
  }
  assert.ok(seen.lacking >= 8 && seen.ura >= 10, JSON.stringify(seen));
});

test('(2) 出場者がそろった打診の board は、その8組のまま進めた本番の曲順での見込み：1組来なくなる場合・ばらつきを外すと、mid は同じ state の部品の平均', () => {
  const D = engineWith((c) => {
    c.forecast.drop = 0;
  });
  for (let seed = 1; seed <= 15; seed += 1) {
    const s = step(D.engine, at(D, seed, 'offer'), { type: 'autoOffer' });
    const b = D.engine.board(s, []);
    assert.deepEqual([Object.keys(b.cards), Object.keys(b.fills)], [[], []], 'もう頼める札はない');
    // 降板・ニュース・急な話のないときの、主ボタンだけの続き
    const Q = engineWith((c) => {
      c.trouble.heavy.maxPerYear = 0;
      c.trouble.light.prob = 0;
      c.trouble.suspension.rate = 0;
      c.news.boom.prob = 0;
      c.news.scandal.prob = 0;
      c.guest.prob = 0;
      c.ambient.prob = 0;
    });
    const show = run(Q.engine, s, (x) => x.phase === 'show');
    const parts = Dopa.show.forecastParts(show, F.gap);
    const count = sum(parts.map((p) => p.count));
    const after = sum(Dopa.plan.flatCases(show, show.hitCount).map((f) => f.p * f.value));
    const want = Dopa.show.meanOf(sum(parts.map((p) => p.raw)) / count, sum(parts.map((p) => p.boost * p.count)) / count, Dopa.show.shortfallFactor(show), after);
    assert.ok(near(b.mid, want + F.lift, 0.051), `seed ${seed}：${b.mid} ${want}`);
  }
});

// ---------------------------------------------------------------------------
// (3) 当たりの場合分け（完了条件3）
// ---------------------------------------------------------------------------

const withProb = (prob) => engineWith((c) => {
  pinTheme(c, 'set'); // 当たりの決まりのない企画
  for (const t of c.booking.tiers) t.prob = prob;
});

test('(3) 全部の札が当たりなしなら low ＝ mid ＝ high。確率を 1 にすると mid が high、0 に近づけると mid が low', () => {
  const none = withProb(0);
  const sure = engineWith((c) => {
    pinTheme(c, 'set');
    c.plan.probMax = 1;
    for (const t of c.booking.tiers) t.prob = 1;
  });
  const rare = withProb(1e-6);
  for (let seed = 1; seed <= 8; seed += 1) {
    const [a, b, c] = [none, sure, rare].map((D) => D.engine.board(at(D, seed, 'booking')));
    assert.deepEqual([a.low, a.mid], [a.mid, a.high]);
    assert.ok(Object.values(a.cards).every((x) => x.hitRating === null));
    assert.ok(b.mid === b.high && b.low < b.high, JSON.stringify([b.low, b.mid, b.high]));
    assert.ok(c.mid === c.low && c.low < c.high);
    assert.ok(b.chance >= c.chance);
  }
});

test('(3) 全部当たりの分は、選んだ札の上乗せの合計 ÷ 組の数（1組来なくなる分だけ小さい）。「4組以上」の上乗せも入る', () => {
  const run1 = (id, drop) => {
    const D = engineWith((c) => {
      pinTheme(c, id);
      c.show.rivals.forEach((r) => (r.ura.drain = 0)); // 当たった歌手の時間は取られない局の分を止めて、上乗せだけを見る
      c.forecast.drop = drop;
    });
    for (let seed = 1; seed <= 8; seed += 1) {
      const s = at(D, seed, 'booking');
      const v = D.engine.view(s).booking;
      const picked = v.rows.flatMap((r) => r.cards).filter((x) => x.picked);
      const b = D.engine.board(s);
      const bonus = v.bonus && picked.filter((x) => x.prob > 0).length >= v.bonus.need ? v.bonus.value : 0;
      // 組の時間は等分（点の数が1つちがう組があるので、少しの幅を見る）
      const want = (sum(picked.map((x) => x.value)) / NEED) * (1 - drop / NEED) + bonus;
      assert.ok(near(b.high - b.low, want, 0.35), `${id} seed ${seed}：${b.high - b.low} ${want}`);
      const twice = D.engine.board(step(D.engine, s, { type: 'toggleCandidate', singerId: picked[0].singerId }));
      assert.ok(twice.high !== b.high || twice.low !== b.low, '選び方で動く');
    }
  };
  run1('set', 0);
  run1('all', 0.5);
});

test('(3) 当たり外れのある司会の年：見込みは2とおりを両方数える。今年がどちらかで board は変わらない（どちらだったかを読めない）', () => {
  let pairs = 0;
  for (let seed = 1; seed <= 30 && pairs < 6; seed += 1) {
    const s = plain(at(Dopa, seed, 'booking'));
    s.choices.host = 'doku';
    const flat = Dopa.plan.flat(s); // 本番の始めのくじ（今年の当たり外れ）
    // 当たり外れだけがちがうシードを探す（秋の試しのくじと裏番組はシードで決まるので、同じになるように止める）
    const D = engineWith((c) => {
      c.show.rivals.forEach((r) => (r.ura.drain = 0));
      c.forecast.samples = 1;
    });
    const other = Array.from({ length: 200 }, (x, i) => 5000 * seed + i).find((x) => Dopa.plan.flat(Object.assign({}, s, { seed: x })) !== flat);
    const full = step(U, run(U, s, (x) => x.phase === 'offer'), { type: 'autoOffer' }); // 秋のくじを使わない（そろっている）state で比べる
    const [a, b] = [full, Object.assign({}, full, { seed: other })].map((x) => D.engine.board(x, []));
    assert.deepEqual(plain(a), plain(b));
    pairs += 1;
    // 当たりの確率を 1・0 にすると、見込みが上下に動く
    const only = (prob) => {
      const E = engineWith((c) => {
        c.plan.hosts.find((h) => h.id === 'doku').rules[0].prob = prob;
        c.show.rivals.forEach((r) => (r.ura.drain = 0));
      }).engine;
      return E.board(full, []);
    };
    const [win, lose] = [only(1), only(0)];
    const rule = config.plan.hosts.find((h) => h.id === 'doku').rules[0];
    assert.ok(near(win.mid - lose.mid, rule.hit - rule.miss, 0.11), `${win.mid} ${lose.mid}`);
    assert.ok(near(a.mid, rule.prob * win.mid + (1 - rule.prob) * lose.mid, 0.11));
    assert.ok(win.chance >= a.chance && a.chance >= lose.chance);
  }
  assert.equal(pairs, 6);
});

test('(3) 目標を上げると見込みは下がり、下げると上がる。ばらつきが小さいほど、0% か 100%（出すのは上下の決まりまで）に近い', () => {
  for (let seed = 1; seed <= 6; seed += 1) {
    const s = at(Dopa, seed, 'booking');
    const chances = [-30, -3, 0, 3, 30].map((d) => U.board(Object.assign({}, s, { target: s.target + d })).chance);
    for (let i = 1; i < chances.length; i += 1) assert.ok(chances[i] <= chances[i - 1], chances.join());
    assert.deepEqual([chances[0], chances[4]], [F.chance[1], F.chance[0]]);
    assert.ok(chances[1] > chances[3]);
  }
});

// ---------------------------------------------------------------------------
// (4) 世代の升・札の数（完了条件4）
// ---------------------------------------------------------------------------

test('(4) gens・fills・reach・fit・cost は、素の reach と札の数から数え直したものと同じ（seed 1〜100。札をくじで押した選び方でも）', () => {
  const strong = config.show.fatigue.strongAt;
  const seen = { ok: 0, half: 0, no: 0, fills: 0, fit: 0 };
  for (let seed = 1; seed <= 100; seed += 1) {
    const s = shaken(U, at(Dopa, seed, 'booking'), seed, seed % 7);
    const b = U.board(s);
    const v = U.view(s);
    const chosen = picksOf(s);
    const line = (config.show.shortfall.need * Math.max(6, chosen.length)) / 8;
    const cover = GENS.map((k, g) => sum(chosen.map((id) => singerOf(s, id).reach[g])));
    const states = cover.map((x) => stateOf(x, line));
    assert.deepEqual(plain(b.gens.map((g) => g.state)), states, `seed ${seed}`);
    states.forEach((x) => (seen[x] += 1));
    const cards = v.booking.rows.flatMap((r) => r.cards);
    const fills = {};
    for (const c of cards.filter((x) => !x.picked)) {
      const keys = GENS.filter((k, g) => states[g] === 'no' && singerOf(s, c.singerId).reach[g] >= strong);
      if (keys.length) fills[c.singerId] = keys;
    }
    assert.deepEqual(plain(b.fills), fills, `seed ${seed}`);
    seen.fills += Object.keys(fills).length;
    for (const c of cards) {
      const tier = config.booking.tiers.find((t) => t.key === c.tier);
      assert.deepEqual(plain(c.reach), plain(singerOf(s, c.singerId).reach).map((x) => (x >= strong ? 'strong' : x >= F.some ? 'some' : 'none')));
      assert.equal(c.cost, r1(c.deposit + c.rest));
      assert.equal(c.fit, c.prob > 0 && (c.prob > tier.prob || c.value > tier.value));
      if (c.fit) seen.fit += 1;
      assert.equal(b.cards[c.singerId].hitRating === null, c.prob === 0);
    }
  }
  assert.ok(seen.ok > 100 && seen.half > 50 && seen.no > 20 && seen.fills > 20 && seen.fit > 100, JSON.stringify(seen));
});

test('(4) 世代の升：届き方の合計が線ちょうどなら ○（小数の誤差で △ にならない。T-730）', () => {
  // 7組までの線 1.05 ちょうどの届き方。この順に足すと 1.0499999999999998 になる
  const parts = [0.26, 0.1, 0.1, 0.02, 0.08, 0.24, 0.25];
  assert.ok(near((config.show.shortfall.need * parts.length) / NEED, 1.05) && sum(parts) < 1.05, '足場（need を変えたら、足す数も選び直す）');
  let s = at(Dopa, 2, 'offer');
  while (s.cast.length < parts.length) s = step(U, s, U.actions(s).find((a) => a.type === 'offer' && a.fee === 'standard'));
  const x = plain(s);
  x.singers.filter((y) => x.cast.some((c) => c.id === y.id)).forEach((y, i) => (y.reach = y.reach.map(() => parts[i])));
  assert.deepEqual(plain(U.board(x, []).gens.map((g) => g.state)), GENS.map(() => 'ok'));
});

test('(4) 札の予想は、どの札を選んでも変わらない。当たったときは、その札の上乗せだけ高い（当たった歌手の時間が裏番組に取られない年は、それより高い）', () => {
  let guarded = 0;
  for (let seed = 1; seed <= 25; seed += 1) {
    const s = at(Dopa, seed, 'booking');
    const cards = plain(U.board(s).cards);
    for (const x of [unpick(U, s), shaken(U, s, seed, 5), step(U, s, { type: 'pickTactic', tactic: 'big' })]) assert.deepEqual(plain(U.board(x).cards), cards, `seed ${seed}`);
    const ura = config.show.rivals.find((r) => r.key === Dopa.plan.rivalOf(s).key)?.ura;
    for (const c of U.view(s).booking.rows.flatMap((r) => r.cards)) {
      if (!c.prob) continue;
      const gain = cards[c.singerId].hitRating - cards[c.singerId].rating;
      if (ura && ura.guard === 'hit') guarded += gain > c.value + 0.3 ? 1 : 0;
      else assert.ok(near(gain, c.value, 0.1 + 1e-9), `seed ${seed} ${c.singerId}：${gain} ${c.value}`);
      assert.ok(gain >= c.value - 0.1 - 1e-9);
    }
  }
  assert.ok(guarded > 10, `${guarded}`);
});

test('(4) 札の予想：同じ歌手なら後ろの枠ほど高く、同じ枠なら世代に広く届く人気の歌手ほど高い。全世代に届いているときの数（取りこぼしで下げない）', () => {
  const s = at(Dopa, 3, 'booking');
  const rate = Dopa.show.rater(s);
  for (const x of s.singers) {
    // イベント枠・トリの持ち味などの効き目のない位置どうし
    const list = [0, 1, 2, 3, 4].map((i) => rate(x, i, 0));
    for (let i = 1; i < list.length; i += 1) assert.ok(list[i] > list[i - 1], `${x.id} ${list}`);
    const more = Object.assign({}, x, { popularity: x.popularity + 10, reach: x.reach.map((v) => Math.min(1, v + 0.2)) });
    assert.ok(rate(more, 4, 0) > rate(x, 4, 0) || rate(Object.assign({}, more, { id: 'z' }), 4, 0) > rate(x, 4, 0));
  }
  // 選び方を変えて取りこぼしを大きくしても同じ
  const hole = Object.assign({}, s, { cast: [] });
  assert.equal(Dopa.show.rater(hole)(s.singers[0], 3, 0), rate(s.singers[0], 3, 0));
});

// T-730（D-092 (2)「札の『予想』は、本番のその枠の数字とそろえる」）
test('(4) 札の予想は、本番のその枠の数字とそろう：その枠で歌った組の、歌うあいだの平均との差が、枠ごとに平均 ±1.0 ポイント以内（穴のない年。春の当たりなし・当たり、秋の決めていない位置。主ボタンだけ・seed 1〜300・3年目まで）', () => {
  const seen = {};
  for (let seed = 1; seed <= 300; seed += 1) {
    let spring = null;
    let autumn = null;
    for (let s = U.create({ seed }); s.phase !== 'ending' && s.year <= 3; ) {
      if (s.phase === 'booking' && s.booking.stage === 'pick') [spring, autumn] = [U.board(s).cards, null];
      if (s.phase === 'offer' && !autumn) autumn = U.board(s, []).cards;
      const r = U.apply(s, U.actions(s)[0]);
      const e = r.events.find((x) => x.type === 'performed');
      if (e && s.show.total === NEED && Dopa.show.shortfallFactor(s) === 1) {
        const booked = s.bookings.find((b) => b.singerId === e.singerId);
        const place = Dopa.show.placeKeys(NEED)[e.index];
        const card = (booked ? spring : autumn)[e.singerId];
        const c = s.cast.find((x) => x.id === e.singerId);
        if (card && (booked ? booked.slot : c.place) === place) {
          const key = `${booked ? (booked.hit ? '春・当たり' : '春') : '秋'} ${place}`;
          (seen[key] = seen[key] || []).push(sum(e.curve.map((p) => p.us)) / e.curve.length - (booked && booked.hit ? card.hitRating : card.rating));
        }
      }
      s = r.state;
    }
  }
  const many = Object.entries(seen).filter(([, list]) => list.length >= 100);
  for (const [key, list] of many) assert.ok(Math.abs(sum(list) / list.length) <= 1, `${key}：${(sum(list) / list.length).toFixed(2)}（${list.length}件）`);
  for (const slot of config.booking.slots) assert.ok(many.some(([key]) => key === `春 ${slot.key}`), slot.key);
  for (const key of ['秋 pos3', '秋 pos5']) assert.ok(many.some(([k]) => k === key), key);
});

test('(4) はじめの2組の札の予想は、歌うことになる枠の数：人気のいちばん低い札は1組目、高い札は2組目、まん中は2つの平均', () => {
  for (let seed = 1; seed <= 15; seed += 1) {
    const s = at(engineWith((c) => c.sponsor.options.forEach((x) => (x.binds = []))), seed, 'booking');
    const cards = s.booking.rows.find((r) => r.key === 'openers').cards.map((c) => singerOf(s, c.singerId)).sort((a, b) => b.popularity - a.popularity);
    if (cards.length < 3) continue;
    const shown = U.board(s).cards;
    // どの札にも同じだけ付く分（接戦・目玉・演出）を外して、枠のちがいを見る
    const rate = Dopa.show.rater(s, { gap: F.gap, stage: [] });
    const gain = (x, of) => shown[x.id].rating - of;
    const [high, mid, low] = [gain(cards[0], rate(cards[0], 1, 0)), gain(cards[1], (rate(cards[1], 0, 0) + rate(cards[1], 1, 0)) / 2), gain(cards[2], rate(cards[2], 0, 0))];
    const stages = config.stage.options.map((o) => o.effect.value);
    for (const x of [high, mid, low]) assert.ok(x >= -0.051 && x <= sum(stages) + 0.051, `seed ${seed}：${[high, mid, low]}`);
    assert.ok(rate(cards[0], 1, 0) > rate(cards[0], 0, 0) + 0.5);
  }
});

// ---------------------------------------------------------------------------
// (5) 秋の asks（docs/api.md 12.11「秋：asks ＝ 画面で選んでいる歌手への操作そのもの」）
// ---------------------------------------------------------------------------

test('(5) 秋：選んだ歌手は決まった歌手として世代の升に入る。必ず受ける歌手に頼むと、その歌手のいる見込みになる。asks を省くのと空は同じ', () => {
  const sure = engineWith((c) => {
    c.offer.refusal.range = [0, 0]; // だれも断らず、保留もしない
    c.offer.hold = 0;
  });
  const E = sure.engine;
  let moved = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = at(sure, seed, 'offer');
    assert.deepEqual(plain(E.board(s)), plain(E.board(s, [])));
    const cast = s.cast.map((c) => c.id);
    const base = E.board(s, []);
    for (const singer of sure.cards.asks(s)) {
      const ask = { type: 'offer', singerId: singer.id, fee: 'standard' };
      const b = E.board(s, [ask]);
      const chosen = cast.concat([singer.id]);
      const line = (config.show.shortfall.need * Math.max(6, chosen.length)) / 8;
      assert.deepEqual(plain(b.gens.map((g) => g.state)), GENS.map((k, g) => sum(chosen.map((id) => singerOf(s, id).reach[g]))).map((x) => stateOf(x, line)));
      assert.ok(!(singer.id in b.fills));
      // だれも断らないので、頼んでからおまかせで埋めた打診の board と同じ
      const after = step(E, s, ask);
      assert.deepEqual([b.chance, b.mid], [E.board(after, []).chance, E.board(after, []).mid], `seed ${seed} ${singer.id}`);
      if (b.mid !== base.mid) moved += 1;
    }
  }
  assert.ok(moved > 30, `${moved}`);
});

test('(5) 秋：断られる確率が見込みに入る。必ず断られる歌手に頼んでも、おまかせで埋めた見込みに近い数のまま。頼めない歌手・もう埋まった行への asks は飛ばす', () => {
  let better = 0;
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = plain(at(Dopa, seed, 'offer'));
    const [a, b] = Dopa.cards.asks(s);
    for (const x of s.singers) Object.assign(x, x.id === a.id ? { buzz: 90, reach: x.reach.map(() => 1) } : { buzz: 40 }); // a だけ、全世代に届くが忙しい
    const many = (p) => {
      const D = engineWith((c) => {
        c.offer.refusal.buzz.max = p;
        c.offer.refusal.buzz.per = 1;
        c.offer.refusal.range = [0, 1];
        c.offer.hold = 0;
      });
      return D.engine.board(s, [{ type: 'offer', singerId: a.id, fee: 'standard' }]).mid;
    };
    const [taken, half, refused] = [many(0), many(0.5), many(1)];
    assert.ok(taken >= half - 0.05 && half >= refused - 0.05, `seed ${seed}：${taken} ${half} ${refused}`);
    if (taken > refused + 0.3) better += 1;
    const out = s.singers.find((x) => !Dopa.cards.asks(s).some((y) => y.id === x.id) && !s.cast.some((c) => c.id === x.id));
    assert.deepEqual(plain(U.board(s, [{ type: 'offer', singerId: out.id, fee: 'standard' }]).mid), U.board(s, []).mid, '札にいない歌手');
    assert.ok(U.board(s, [{ type: 'offer', singerId: b.id, fee: 'high' }]).mid > 0);
  }
  assert.ok(better >= 5, `${better}`);
});

test('(5) 秋：無理な演出の約束（offerFarewellStage）も asks に入れられ、その代金が見込みに入る', () => {
  let seen = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s = plain(at(Dopa, seed, 'offer'));
    const guest = Dopa.cards.asks(s)[0];
    s.retiring = [{ singerId: guest.id, day: s.day - 10, lastStage: false, away: false }];
    const x = plain(s);
    Dopa.cards.settle(x);
    const act = U.actions(x).find((a) => a.type === 'offerFarewellStage' && a.singerId === guest.id);
    if (!act) continue;
    const json = JSON.stringify(x);
    const b = U.board(x, [act]);
    assert.equal(JSON.stringify(x), json);
    assert.deepEqual([b.chance, b.mid], ((y) => [y.chance, y.mid])(U.board(step(U, x, act), [])), `seed ${seed}`); // 必ず受ける
    // 札の予想には、受けてくれたときのラストステージの上乗せが入る
    const gain = U.board(x, []).cards[guest.id].rating - U.board(Object.assign({}, x, { retiring: [] }), []).cards[guest.id].rating;
    assert.ok([config.show.lastStage.value, config.show.lastStage.value + config.show.lastStage.closing].some((v) => near(gain, v, 0.11)), `${gain}`);
    seen += 1;
  }
  assert.ok(seen >= 6, `${seen}`);
});

// ---------------------------------------------------------------------------
// (6) おまかせのつもり（view の offer.rows[].recommended。完了条件7）
// ---------------------------------------------------------------------------

// T-730（qa の報告。前の期待：いつも autoOffer の結果と同じ＝いまの札にいない歌手のこともあった）
test('(6) rows[].recommended は、いまその行の札にいる頼める歌手（決まっていない行には必ず1人。決まった行は null）。全員が受けるくじの autoOffer がいまの札の歌手で決める行では、その歌手。state は変わらない', () => {
  const sure = engineWith((c) => {
    c.offer.refusal.range = [0, 0];
    c.offer.hold = 0;
  }).engine;
  const seen = { rows: 0, other: 0 };
  for (let seed = 1; seed <= 90; seed += 1) {
    let s = at(Dopa, seed, 'offer');
    if (seed % 3 === 0) s = Object.assign(plain(s), { cast: [], bookings: [] }); // 8行の年
    if (seed % 3 === 0) Dopa.cards.open(s);
    for (let i = 0; i < 6 && s.cast.length < NEED; i += 1) {
      const json = JSON.stringify(s);
      const v = U.view(s).offer;
      assert.equal(JSON.stringify(s), json);
      const end = step(sure, s, { type: 'autoOffer' });
      for (const r of v.rows) {
        const label = `seed ${seed} ${i}手目 ${r.key}`;
        if (r.filledBy) {
          assert.equal(r.recommended, null, label);
          continue;
        }
        const asks = r.cards.filter((c) => c.state === 'free' || c.state === 'held').map((c) => c.singerId);
        assert.ok(asks.includes(r.recommended), `${label}：${r.recommended} ${asks}`);
        const { filledBy } = end.offers.rows.find((x) => x.key === r.key);
        if (asks.includes(filledBy)) assert.equal(r.recommended, filledBy, label);
        else seen.other += 1;
        seen.rows += 1;
      }
      s = step(U, s, U.actions(s).find((a) => a.type === 'offer' && a.fee === 'standard'));
    }
  }
  assert.ok(seen.rows > 300 && seen.other > 5, JSON.stringify(seen));
});

test('(6) おまかせのあとに世代の穴が残る年が、世代の分を外したおまかせより少ない（主ボタンだけ。1年目。seed 1〜200）。必ずそろい、果たせる約束は破らない', () => {
  const G0 = loadEngine();
  G0.casting.generationPick = () => null;
  const holes = [0, 0];
  for (let seed = 1; seed <= 200; seed += 1) {
    const s = at(Dopa, seed, 'offer');
    assert.ok(U.view(s).offer.demands.every((d) => d.ok));
    [Dopa, G0].forEach((D, k) => {
      const x = step(D.engine, s, { type: 'autoOffer' });
      assert.equal(x.cast.length, NEED);
      assert.ok(D.engine.view(x).offer.demands.every((d) => d.lack === 0), `seed ${seed}：約束`);
      if (Dopa.show.shortfallFactor(x) < 0.99) holes[k] += 1;
    });
  }
  assert.ok(holes[0] < holes[1] && holes[0] <= 20, holes.join());
});

// ---------------------------------------------------------------------------
// (7) ここまでの平均（H-079 (3)。完了条件8）
// ---------------------------------------------------------------------------

test('(7) view の show.avg：はじめの組の前は null。1組ごとに performed の avgAfter と同じ数。最後の組のあとは結果の平均と同じ', () => {
  for (let seed = 1; seed <= 5; seed += 1) {
    let s = at(Dopa, seed, 'show');
    assert.equal(U.view(s).show.avg, null);
    while (s.show.index < s.show.total) {
      const r = U.apply(s, { type: 'perform' });
      const us = r.state.show.curve.map((p) => p.us);
      assert.equal(r.events[0].avgAfter, r1(sum(us) / us.length));
      assert.equal(U.view(r.state).show.avg, r.events[0].avgAfter);
      s = r.state;
    }
    assert.equal(U.view(s).show.avg, s.show.ended.avgRating);
  }
});

// ---------------------------------------------------------------------------
// (8) 上の板の差（docs/api.md 12.11 の boardChange）
// ---------------------------------------------------------------------------

test('(8) boardChange は、画面に出ている数どうしの差と、× になった・× でなくなった世代。秋の high は null。どちらかが null なら null', () => {
  const seen = { lost: 0, got: 0 };
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = at(Dopa, seed, 'booking');
    const x = shaken(U, s, seed + 7, 1);
    const [a, b] = [U.board(s), U.board(x)];
    const c = U.boardChange(a, b);
    assert.deepEqual(Object.keys(c), ['chance', 'mid', 'high', 'lost', 'got']);
    assert.deepEqual([c.chance, c.mid, c.high], [b.chance - a.chance, r1(b.mid - a.mid), r1(b.high - a.high)]);
    const no = (y) => plain(y.gens.filter((g) => g.state === 'no').map((g) => g.key));
    assert.deepEqual(plain(c.lost), no(b).filter((k) => !no(a).includes(k)));
    assert.deepEqual(plain(c.got), no(a).filter((k) => !no(b).includes(k)));
    seen.lost += c.lost.length;
    const back = U.boardChange(b, a);
    assert.deepEqual([plain(back.got), plain(back.lost), back.chance], [plain(c.lost), plain(c.got), -c.chance || 0]);
    seen.got += back.got.length;
    const o = at(Dopa, seed, 'offer');
    const ask = U.actions(o).find((y) => y.type === 'offer');
    assert.equal(U.boardChange(U.board(o, []), U.board(o, [ask])).high, null);
  }
  assert.ok(seen.lost > 0 && seen.got > 0, JSON.stringify(seen));
  assert.equal(U.boardChange(null, null), null);
});
