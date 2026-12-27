// 目標に届く見込み（T-729。企画書16.10「根拠を見て選べる出演交渉」、D-090・D-091、docs/api.md 12.11、docs/backlog.md「T-729 の完了条件」1〜4・7・8）。
// 期待する決まりは企画書と docs/api.md の文から写す。確率・上乗せ・ばらつきなどの数は仮なので config から読む。見込みが本当の割合と合うかは tools/sim.mjs --forecast。
// T-734（企画書16.12。docs/api.md 12.12）：出演交渉は5月・8月・9月の3回。札の予想は、開いたときに1回だけ数えて view の札 rating に入る（前：board の cards）。「当たったときの予想」hitRating は
// なくなった（当たりの分は、札の上乗せの数 value。本番でそのとおり上がることは spin-t716.test.mjs の (4)）。
// T-735（docs/api.md 12.12）：board は { chance, gens } だけ。丸める前の見込みと、平均視聴率の期待値 mid は、エンジンの中の口 Dopa.forecast.look で見る。まだ開いていない回も数える
// (1) 口の形と場面・純粋　(2) 式は1か所　(3) 当たりの場合分け　(4) 世代の升・札の数　(5) 秋の asks　(6) おまかせのつもり（recommended）　(7) ここまでの平均　(8) まだ開いていない回・覚え書き

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { FORECAST_WAYS, PICK_ROUNDS, forecastRun, starsRun } from '../../tools/sim.mjs';

const require = createRequire(import.meta.url);
const { loadEngine, ENGINE_DIR } = require('../helpers/engine.js');
const { plain, lcg } = require('../helpers/rounds.js');
const { pinTheme } = require('../helpers/plan.js');
const { unpick, toRound } = require('../helpers/booking.js');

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
const lookAt = (D, s, asks) => plain(D.forecast.look(s, asks)); // { chance（0〜1）, mid }
const lookRest = (D, s) => plain(D.forecast.lookOffer(s, [])); // 打診：だれも決めずに、残りの行を軽いおまかせで埋めたときの見込み（asks のあとの行の埋め方）
const at = (D, seed, phase) => run(D.engine, D.engine.create({ seed }), (x) => x.phase === phase);
const singerOf = (s, id) => s.singers.find((x) => x.id === id);
const ROUNDS = ['booking', 'summer', 'trend'];
const openAt = (D, seed, round) => toRound(D.engine, D.engine.create({ seed }), round); // 今年の出演交渉の回を開いたところ
const cardsOf = (s) => U.view(s).booking.rows.flatMap((r) => r.cards);
const ratingsOf = (s) => Object.fromEntries(cardsOf(s).map((c) => [c.singerId, c.rating]));
const autumnOf = (s) => Object.fromEntries(U.view(s).offer.rows.flatMap((x) => x.cards).map((c) => [c.singerId, c.rating])); // 打診の札の予想
// いま決まっている歌手（前の回で声をかけた歌手と、いま選んでいる歌手）
const picksOf = (s) => s.bookings.map((b) => b.singerId).concat(s.booking.rows.flatMap((r) => r.picks));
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

test('(1) board は出演交渉（3回とも。選ぶ場面と回したあと）と打診で { chance, gens }、ほかの場面では null。見込みは決まりの幅の整数、世代の升は7つ', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 4; seed += 1) {
    for (let s = U.create({ seed }); s.phase !== 'ending' && s.year <= 2; s = step(U, s, U.actions(s)[0])) {
      const b = U.board(s);
      assert.equal(b !== null, ['booking', 'offer'].includes(s.phase), s.phase);
      seen.add(s.phase === 'booking' ? `${s.booking.round} ${s.booking.stage}` : s.phase);
      if (!b) continue;
      assert.deepEqual(Object.keys(b), ['chance', 'gens']);
      assert.ok(Number.isInteger(b.chance) && b.chance >= F.chance[0] && b.chance <= F.chance[1]);
      assert.deepEqual(plain(b.gens.map((g) => [g.key, g.label])), GENS.map((k) => [k, k.slice(1)]));
      for (const g of b.gens) assert.ok(['ok', 'half', 'no'].includes(g.state));
    }
  }
  for (const k of [...ROUNDS.flatMap((r) => [`${r} pick`, `${r} spun`]), 'offer', 'show', 'stage', 'plan']) assert.ok(seen.has(k), k);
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
  assert.deepEqual([...new Set(reads)].sort(), ['booking', 'booking.rounds', 'booking.rows', 'forecast', 'generations', 'rating.decimals'].sort());
  assert.ok(!/shortfall|strongAt|reachBase|generationWeights|highlight|refusal\.|\.prob \* \d|sim\b/.test(code));
  assert.deepEqual([...code.matchAll(/\bc\.(\w+)/g)].map((m) => m[1]).filter((k) => !['samples', 'draws', 'lift', 'stream', 'rows', 'tiers', 'id', 'row', 'tier', 'includes'].includes(k)), []);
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
    const b = lookAt(D, s, []);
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

test('(3) 9月：札の当たりの確率を 0 から 1 にすると、期待値は、選んだ札の上乗せ ÷ 組の数（1組来なくなる分だけ小さい）だけ上がる。「4組以上」の上乗せも入る', () => {
  const seen = { plain: 0, bonus: 0 };
  for (const [id, drop] of [['set', 0], ['all', 0.5]]) {
    const [none, sure] = [0, 1].map((prob) => engineWith((c) => {
      pinTheme(c, id);
      c.show.rivals.forEach((x) => (x.ura.drain = 0)); // 当たった歌手の時間は取られない局の分を止めて、上乗せだけを見る
      c.forecast.drop = drop;
      c.plan.probMax = 1;
      for (const t of c.booking.tiers) t.prob = prob;
    }));
    for (let seed = 1; seed <= 24; seed += 1) {
      const s = plain(openAt(engineWith((c) => pinTheme(c, id)), seed, 'trend'));
      if (seed % 3 === 0) s.hitCount = 3; // 5月・8月に3組当たった年
      const [a, b] = [none, sure].map((D) => lookAt(D, s));
      const { bonus, rows } = sure.engine.view(s).booking;
      const got = bonus && s.hitCount + 1 === bonus.need ? bonus.value : 0;
      const want = (sum(rows[0].cards.filter((x) => x.picked).map((x) => x.value)) / NEED) * (1 - drop / NEED) + got;
      assert.ok(near(b.mid - a.mid, want, 0.2), `${id} seed ${seed}：${b.mid - a.mid} ${want}`); // 組の時間は等分（点の数が1つちがう組があるので、少しの幅を見る）
      assert.ok(b.chance >= a.chance);
      seen[got ? 'bonus' : 'plain'] += 1;
    }
  }
  assert.ok(seen.plain > 20 && seen.bonus >= 5, JSON.stringify(seen));
});

test('(3) 回したあと（spun）は、出た当たりを入れて数え直す：3回とも、当たった組があればその分上がり、外れれば下がる。9月は、回す前の見込みが、結果ごとの見込みを当たりの確率で重みづけした平均とちょうど同じ', () => {
  const seen = { hit: 0, miss: 0, exact: 0 };
  for (let seed = 1; seed <= 40; seed += 1) for (const round of ROUNDS) {
    const s = openAt(Dopa, seed, round);
    const spun = step(U, s, { type: 'proceed' });
    if (spun.phase !== 'booking') continue; // 回す組がなかった
    const as = (hits) => {
      const x = plain(spun);
      x.booking.spins.forEach((y, i) => (y.hit = hits(i)));
      x.hitCount = s.hitCount + x.booking.spins.filter((y) => y.hit).length;
      return lookAt(Dopa, x);
    };
    const [before, all, none, real] = [lookAt(Dopa, s), as(() => true), as(() => false), lookAt(Dopa, spun)];
    const label = `seed ${seed} ${round}`;
    assert.ok(all.mid > before.mid && before.mid > none.mid && all.chance >= before.chance && before.chance >= none.chance, label);
    const n = spun.booking.spins.filter((y) => y.hit).length;
    if (n) assert.ok(real.mid > none.mid, label);
    else assert.deepEqual(real, none, label);
    seen[n ? 'hit' : 'miss'] += 1;
    if (round !== 'trend') continue;
    const { prob } = spun.booking.spins[0];
    assert.ok(near(before.chance, prob * all.chance + (1 - prob) * none.chance) && near(before.mid, prob * all.mid + (1 - prob) * none.mid), label);
    seen.exact += 1;
  }
  assert.ok(seen.hit > 50 && seen.miss > 15 && seen.exact > 25, JSON.stringify(seen));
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
    const [a, b] = [full, Object.assign({}, full, { seed: other })].map((x) => lookAt(D, x, []));
    assert.deepEqual(plain(a), plain(b));
    pairs += 1;
    // 当たりの確率を 1・0 にすると、見込みが上下に動く
    const only = (prob) => {
      const X = engineWith((c) => {
        c.plan.hosts.find((h) => h.id === 'doku').rules[0].prob = prob;
        c.show.rivals.forEach((r) => (r.ura.drain = 0));
      });
      return lookAt(X, full, []);
    };
    const [win, lose] = [only(1), only(0)];
    const rule = config.plan.hosts.find((h) => h.id === 'doku').rules[0];
    assert.ok(near(win.mid - lose.mid, rule.hit - rule.miss, 0.05), `${win.mid} ${lose.mid}`);
    assert.ok(near(a.mid, rule.prob * win.mid + (1 - rule.prob) * lose.mid, 0.05));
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

test('(4) 3回とも、gens・reach・cost は、素の reach と札の数から数え直したものと同じ（前の回で声をかけた歌手も数える。seed 1〜100。札をくじで押した選び方でも）', () => {
  const strong = config.show.fatigue.strongAt;
  const seen = { ok: 0, half: 0, no: 0 };
  for (let seed = 1; seed <= 100; seed += 1) for (const round of ROUNDS) {
    const s = shaken(U, openAt(Dopa, seed, round), seed, seed % 7);
    const b = U.board(s);
    const chosen = picksOf(s);
    const line = (config.show.shortfall.need * Math.max(6, chosen.length)) / 8;
    const cover = GENS.map((k, g) => sum(chosen.map((id) => singerOf(s, id).reach[g])));
    const states = cover.map((x) => stateOf(x, line));
    assert.deepEqual(plain(b.gens.map((g) => g.state)), states, `seed ${seed} ${round}`);
    states.forEach((x) => (seen[x] += 1));
    for (const c of cardsOf(s)) {
      assert.deepEqual(plain(c.reach), plain(singerOf(s, c.singerId).reach).map((x) => (x >= strong ? 'strong' : x >= F.some ? 'some' : 'none')));
      assert.equal(c.cost, r1(c.deposit + c.rest));
    }
  }
  assert.ok(seen.ok > 100 && seen.half > 50 && seen.no > 20, JSON.stringify(seen));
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

test('(4) 札の予想は、どの札を選んでも変わらない（3回とも。開いたときに1回だけ決まる）。当たりの確率・上乗せの数にもよらない', () => {
  for (let seed = 1; seed <= 25; seed += 1) for (const round of ROUNDS) {
    const s = openAt(Dopa, seed, round);
    const want = ratingsOf(s);
    assert.ok(Object.values(want).every((x) => x === r1(x) && x > 0));
    for (const x of [unpick(U, s), shaken(U, s, seed, 5)]) assert.deepEqual(ratingsOf(x), want, `seed ${seed} ${round}`);
    // 当たりの確率・上乗せの違うエンジンでも、同じ札なら同じ予想（当たりは入れない）
    const D = engineWith((c) => c.booking.tiers.forEach((t) => Object.assign(t, { prob: 0.5, value: 20 })));
    assert.deepEqual(plain(D.forecast.ratings(s)), plain(Dopa.forecast.ratings(s)), `seed ${seed} ${round}`);
  }
});

test('(4) 札の予想：同じ歌手なら後ろの枠ほど高く、同じ枠なら世代に広く届く人気の歌手ほど高い。全世代に届いているときの数（取りこぼしで下げない）', () => {
  const s = at(Dopa, 3, 'booking');
  const usual = { gap: F.gap, stage: [] };
  const rate = Dopa.show.rater(s, usual);
  for (const x of s.singers) {
    // イベント枠・トリの持ち味などの効き目のない位置どうし
    const list = [0, 1, 2, 3, 4].map((i) => rate(x, i));
    for (let i = 1; i < list.length; i += 1) assert.ok(list[i] > list[i - 1], `${x.id} ${list}`);
    const more = Object.assign({}, x, { popularity: x.popularity + 10, reach: x.reach.map((v) => Math.min(1, v + 0.2)) });
    assert.ok(rate(more, 4) > rate(x, 4));
  }
  // 選び方を変えて取りこぼしを大きくしても同じ
  const hole = Object.assign({}, s, { cast: [] });
  assert.equal(Dopa.show.rater(hole, usual)(s.singers[0], 3), rate(s.singers[0], 3));
});

// T-730（D-092 (2)「札の『予想』は、本番のその枠の数字とそろえる」）
test('(4) 札の予想は、本番のその枠の数字とそろう：その枠で歌った組の、歌うあいだの平均との差が、枠ごとに平均 ±1.0 ポイント以内（穴のない年。出演交渉の3回の当たりなし・当たり（当たりは札の上乗せを足して比べる）、10月の決めていない位置。主ボタンだけ・seed 1〜300・3年目まで）', () => {
  const seen = {};
  for (let seed = 1; seed <= 300; seed += 1) {
    let spring = null;
    let autumn = null;
    for (let s = U.create({ seed }); s.phase !== 'ending' && s.year <= 3; ) {
      if (s.phase === 'booking' && s.booking.stage === 'pick') [spring, autumn] = [Object.assign(s.booking.round === 'booking' ? {} : spring, ratingsOf(s)), null];
      if (s.phase === 'offer' && !autumn) autumn = autumnOf(s);
      const r = U.apply(s, U.actions(s)[0]);
      const e = r.events.find((x) => x.type === 'performed');
      if (e && s.show.total === NEED && Dopa.show.shortfallFactor(s) === 1) {
        const booked = s.bookings.find((b) => b.singerId === e.singerId);
        const place = Dopa.show.placeKeys(NEED)[e.index];
        const rating = (booked ? spring : autumn)[e.singerId];
        // 当たった歌手の時間が裏番組に取られない年は、当たりの得が札の上乗せより大きいので、当たった組は見ない
        const guard = booked && booked.hit && config.show.rivals.find((x) => x.key === Dopa.plan.rivalOf(s).key)?.ura.guard === 'hit';
        const c = s.cast.find((x) => x.id === e.singerId);
        if (rating !== undefined && !guard && (booked ? booked.slot : c.place) === place) {
          const key = `${booked ? (booked.hit ? '春・当たり' : '春') : '秋'} ${place}`;
          (seen[key] = seen[key] || []).push(sum(e.curve.map((p) => p.us)) / e.curve.length - rating - (booked ? booked.boost : 0));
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
    const s = openAt(engineWith((c) => c.sponsor.options.forEach((x) => (x.binds = []))), seed, 'summer');
    const cards = s.booking.rows.find((r) => r.key === 'openers').cards.map((c) => singerOf(s, c.singerId)).sort((a, b) => b.popularity - a.popularity);
    if (cards.length < 3) continue;
    const shown = ratingsOf(s);
    // どの札にも同じだけ付く分（接戦・目玉・演出）を外して、枠のちがいを見る
    const rate = Dopa.show.rater(s, { gap: F.gap, stage: [] });
    const gain = (x, of) => shown[x.id] - of;
    const [high, mid, low] = [gain(cards[0], rate(cards[0], 1)), gain(cards[1], (rate(cards[1], 0) + rate(cards[1], 1)) / 2), gain(cards[2], rate(cards[2], 0))];
    const stages = config.stage.options.map((o) => o.effect.value);
    for (const x of [high, mid, low]) assert.ok(x >= -0.051 && x <= sum(stages) + 0.051, `seed ${seed}：${[high, mid, low]}`);
    assert.ok(rate(cards[0], 1) > rate(cards[0], 0) + 0.5);
  }
});

// ---------------------------------------------------------------------------
// (5) 秋の asks（docs/api.md 12.11「秋：asks ＝ 画面で選んでいる歌手への操作そのもの」）
// ---------------------------------------------------------------------------

test('(5) 秋：選んだ歌手は決まった歌手として世代の升に入る。必ず受ける歌手に頼むと、その歌手のいる見込みになる。asks を省くのと空は同じで、おすすめの人（rows[].recommended）に頼んだときの見込み（D-096 (3)）', () => {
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
    const base = lookAt(sure, s, []);
    const rec = E.view(s).offer.rows.map((r) => singerOf(s, r.recommended));
    assert.deepEqual(base, lookAt(sure, s, sure.casting.askOrder(s, rec).map((x) => ({ type: 'offer', singerId: x.id, fee: 'standard' }))));
    for (const singer of sure.cards.asks(s)) {
      const ask = { type: 'offer', singerId: singer.id, fee: 'standard' };
      const b = E.board(s, [ask]);
      const look = lookAt(sure, s, [ask]);
      const chosen = cast.concat([singer.id]);
      const line = (config.show.shortfall.need * Math.max(6, chosen.length)) / 8;
      assert.deepEqual(plain(b.gens.map((g) => g.state)), GENS.map((k, g) => sum(chosen.map((id) => singerOf(s, id).reach[g]))).map((x) => stateOf(x, line)));
      // だれも断らないので、頼んでから残りを埋めた打診の見込みと同じ
      const after = lookRest(sure, step(E, s, ask));
      assert.ok(near(look.chance, after.chance) && near(look.mid, after.mid), `seed ${seed} ${singer.id}`);
      if (look.mid !== base.mid) moved += 1;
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
      return lookAt(D, s, [{ type: 'offer', singerId: a.id, fee: 'standard' }]).mid;
    };
    const [taken, half, refused] = [many(0), many(0.5), many(1)];
    assert.ok(taken >= half - 0.05 && half >= refused - 0.05, `seed ${seed}：${taken} ${half} ${refused}`);
    if (taken > refused + 0.3) better += 1;
    const out = s.singers.find((x) => !Dopa.cards.asks(s).some((y) => y.id === x.id) && !s.cast.some((c) => c.id === x.id));
    assert.equal(lookAt(Dopa, s, [{ type: 'offer', singerId: out.id, fee: 'standard' }]).mid, lookRest(Dopa, s).mid, '札にいない歌手');
    assert.ok(lookAt(Dopa, s, [{ type: 'offer', singerId: b.id, fee: 'high' }]).mid > 0);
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
    const b = lookAt(Dopa, x, [act]);
    assert.equal(JSON.stringify(x), json);
    const after = lookRest(Dopa, step(U, x, act));
    assert.ok(near(b.chance, after.chance) && near(b.mid, after.mid), `seed ${seed}`); // 必ず受ける
    // 札の予想には、受けてくれたときのラストステージの上乗せが入る
    const gain = Dopa.forecast.autumnRatings(x)[guest.id] - Dopa.forecast.autumnRatings(Object.assign({}, x, { retiring: [] }))[guest.id];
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
    if (seed % 3 === 0) {
      Dopa.cards.open(s);
      Dopa.reasons.noteOffer(s);
    }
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
  assert.ok(seen.rows > 300 && seen.other < seen.rows * 0.02, JSON.stringify(seen)); // D-096 (3)：おまかせは、おすすめの人に頼む（札が入れかわった行だけ、別の人になることがある）
});

test('(6) おまかせのあとに世代の穴が残る年が、世代の分を外したおまかせより少ない（主ボタンだけ。1年目。seed 1〜400）。必ずそろい、果たせる約束は破らない', () => {
  const G0 = loadEngine();
  G0.casting.generationPick = () => null;
  const holes = [0, 0];
  const YEARS = 400; // T-739：200 → 400（線は同じ10%。200年だと、まぐれのゆれが ±4 年ある）
  for (let seed = 1; seed <= YEARS; seed += 1) {
    const s = at(Dopa, seed, 'offer');
    assert.ok(U.view(s).offer.demands.every((d) => d.ok));
    // D-096 (3)：おまかせは、★と見込みで選ぶおすすめの人に頼む。比べる相手は、世代を見ないふつうの決め方（人気 ÷ ギャラ）
    const plainAuto = plain(s);
    G0.casting.autoOffer(plainAuto, G0.rng.create(plainAuto.rng));
    [[Dopa, step(U, s, { type: 'autoOffer' })], [G0, plainAuto]].forEach(([D, x], k) => {
      assert.equal(x.cast.length, NEED);
      assert.ok(D.engine.view(x).offer.demands.every((d) => d.lack === 0), `seed ${seed}：約束`);
      if (Dopa.show.shortfallFactor(x) < 0.99) holes[k] += 1;
    });
  }
  assert.ok(holes[0] < holes[1] && holes[0] <= YEARS * 0.1, holes.join());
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
// (8) まだ開いていない回・覚え書き（docs/api.md 12.12「見込み」。docs/backlog.md「T-735 の完了条件」4）
// ---------------------------------------------------------------------------

test('(8) その年の本当の夏フェスと流行りを使わない：本当の流れの名前だけを替えた config でも、5月の見込みは同じ。8月は、もう出た順位は使い、流行りは使わない。替えた年は、夏フェスか流行りが実際に変わる', () => {
  const X = engineWith((c) => (c.season.stream = 'ほかの流れ'));
  let changed = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    for (const round of ['booking', 'summer']) {
      const s = openAt(Dopa, seed, round);
      assert.deepEqual(lookAt(X, s), lookAt(Dopa, s), `seed ${seed} ${round}`);
      assert.deepEqual(plain(X.engine.board(s)), plain(U.board(s)));
    }
    if (JSON.stringify(openAt(X, seed, 'trend').season) !== JSON.stringify(openAt(Dopa, seed, 'trend').season)) changed += 1;
  }
  assert.ok(changed > 30, String(changed));
});

test('(8) 5月・8月の見込みは、このあとの回も声をかけて進むとして数える（このあとの回の札に当たりがなければ、見込みは低い）', () => {
  const off = (rows) => engineWith((c) => c.plan.themes.forEach((t) => t.rules.push({ kind: 'odds', rows, prob: 0 })));
  const lower = { booking: 0, summer: 0 };
  const drops = { booking: [], summer: [] };
  // 夏フェスの1位と流行りは「当たりなし」を受けないので、その効き目も止める
  const quiet = (D) => ((D.season.rules = () => []), D);
  for (let seed = 1; seed <= 25; seed += 1) for (const [round, rows] of [['booking', ['openers', 'feature']], ['summer', ['feature']]]) {
    const s = openAt(Dopa, seed, round);
    const [a, b] = [quiet(engineWith(() => {})), quiet(off(rows))].map((D) => lookAt(D, s).mid);
    drops[round].push(a - b); // 当たりがないと、軽いおすすめが別の人を選ぶことがあるので、年によっては少し上がる
    if (b < a - 0.05) lower[round] += 1;
  }
  assert.ok(lower.booking > 18 && lower.summer > 15 && sum(drops.booking) > 25 * 0.3 && sum(drops.summer) > 25 * 0.1, JSON.stringify([lower, Object.values(drops).map((x) => sum(x) / x.length)]));
});

test('(8) 覚え書き：同じ選び方をくり返し聞いても、間にほかの画面・ほかの選び方を聞いても、はじめて聞いたエンジンと同じ答え。お金・目標など中身を変えた state は数え直す', () => {
  const list = [];
  for (let seed = 1; seed <= 6; seed += 1) for (const round of ROUNDS) for (const n of [0, 1, 4]) list.push(shaken(U, openAt(Dopa, seed, round), seed + n, n));
  const fresh = (s) => plain(engineWith(() => {}).forecast.look(s));
  const want = list.map(fresh);
  for (let k = 0; k < 2; k += 1) list.forEach((s, i) => assert.deepEqual(plain(lookAt(Dopa, s)), want[i]));
  for (const s of list.slice(0, 9)) {
    for (const x of [{ target: s.target + 2 }, { money: Object.assign({}, s.money, { meeting: s.money.meeting + 5 }) }, { hitCount: 3 }]) {
      const y = Object.assign({}, s, x);
      assert.deepEqual(plain(lookAt(Dopa, y)), fresh(y));
    }
  }
});

test('(8) 遊び方：balanced は、推し・出演の要求・予算・埋める数を守る組のうち見込みのいちばん高い組を選ぶ（8月・9月は全部の組、5月は軽い点の上から recheck 組の中）。mainButton はおすすめのまま、popular は見込みもおすすめも見ない', () => {
  const seen = { star: 0, off: 0 };
  const gains = [];
  const picksFrom = (s, policy, style) => {
    let x = s;
    for (let i = 0; i < 20; i += 1) {
      const a = Dopa.sim.decide(x, policy, style);
      if (a.type === 'proceed') return Object.fromEntries(x.booking.rows.map((r) => [r.key, plain(r.picks).sort()]));
      x = step(U, x, a);
    }
    return null;
  };
  for (let seed = 1; seed <= 40; seed += 1) for (const round of ROUNDS) {
    const s = openAt(Dopa, seed, round);
    const label = `seed ${seed} ${round}`;
    const rec = U.view(s).booking.recommended.picks;
    const sorted = (p) => Object.fromEntries(Object.entries(plain(p)).map(([k, v]) => [k, v.slice().sort()]));
    assert.deepEqual(picksFrom(s, 'balanced', 'mainButton'), sorted(rec), label);
    const got = picksFrom(s, 'balanced');
    const best = Dopa.forecast.lookOf(s, got).chance;
    const gain = best - Dopa.forecast.lookOf(s, rec).chance;
    if (round === 'booking') gains.push(gain); // 27組のうち5組だけを数えるので、おすすめのほうが高い年もある
    else assert.ok(gain >= -1e-9, label);
    seen[JSON.stringify(got) === JSON.stringify(sorted(rec)) ? 'star' : 'off'] += 1;
    const blind = Object.assign(plain(s), {});
    blind.booking.rec = Object.fromEntries(Object.keys(rec).map((k) => [k, []]));
    for (const r of blind.booking.rows) for (const c of r.cards) c.reason = Object.assign({}, c.reason, { star: false });
    assert.deepEqual(picksFrom(blind, 'popular'), picksFrom(s, 'popular'), label);
    assert.deepEqual(picksFrom(blind, 'balanced'), got, '★を見ない');
    if (round === 'booking') continue;
    // 全部の組（満席。払える・指名を守る・要求を果たせる数が最大）の中でいちばん
    const row = s.booking.rows[0];
    const ids = row.cards.map((c) => c.singerId);
    const ways = round === 'trend' ? ids.map((x) => [x]) : ids.flatMap((x, i) => ids.slice(i + 1).map((y) => [x, y]));
    const booked = s.singers.filter((x) => s.bookings.some((b) => b.singerId === x.id));
    const kept = (w) => Dopa.binds.demands(s, booked.concat(w.map((id) => singerOf(s, id)))).filter((d) => d.ok).length;
    const cost = (w) => r1(sum(cardsOf(s).filter((c) => w.includes(c.singerId)).map((c) => c.cost)));
    const able = ways.filter((w) => kept(w) === Math.max(...ways.map(kept)) && cost(w) <= Dopa.money.left(s.money));
    if (!able.length || cardsOf(s).some((c) => c.pact)) continue;
    assert.equal(best, Math.max(...able.map((w) => Dopa.forecast.lookOf(s, { [row.key]: w }).chance)), label);
  }
  assert.ok(seen.star > 20 && seen.off > 20 && sum(gains) / gains.length > 0.02, JSON.stringify([seen, sum(gains) / gains.length]));
});

test('(8) 道具：tools/sim.mjs の --forecast は4つの回の見込みを書きとめ（札をくじで選ぶ人は、くじの回からあとだけ）、--stars は★の多い選び方と少ない選び方の両方がある行だけを、行ごとに比べる', () => {
  const keys = ['booking', 'summer', 'trend', 'offer'];
  assert.deepEqual(PICK_ROUNDS.map((r) => r.key), keys);
  const [rec, random] = FORECAST_WAYS.map((way) => [1, 2, 3].flatMap((seed) => forecastRun(Dopa, way, seed)));
  for (const r of rec) for (const k of keys) assert.ok(r[k] >= F.chance[0] && r[k] <= F.chance[1], k);
  for (const r of random) {
    const seen = keys.map((k) => r[k] !== undefined);
    assert.ok(seen[2] && seen[3] && (!seen[0] || seen[1]), seen.join());
  }
  assert.ok(new Set(random.map((r) => keys.filter((k) => r[k] !== undefined).length)).size > 1);
  assert.deepEqual(plain(forecastRun(Dopa, FORECAST_WAYS[0], 1)).map((r) => r.met), plain(rec.slice(0, forecastRun(Dopa, FORECAST_WAYS[0], 1).length)).map((r) => r.met));
  const { rows, texts } = starsRun(Dopa, 1);
  assert.ok(rows.length > 10 && rows.every((r) => keys.includes(r.round) && r.loss >= 0 && (r.off ? r.loss > 0 : true)), JSON.stringify(rows.slice(0, 3)));
  assert.ok(Object.values(texts).reduce((a, x) => a + x, 0) > 15 && texts['フェスで1位！'] > 0);
  // 1年目の5月の1行を、手で数え直す
  const s = openAt(Dopa, 1, 'booking');
  const v = U.view(s).booking;
  const first = v.rows.find((r) => r.cards.some((c) => c.reason.star) && r.cards.some((c) => !c.reason.star));
  const chance = (id) => Dopa.forecast.lookOf(s, Object.assign(plain(v.recommended.picks), { [first.key]: [id] })).chance;
  const best = Math.max(...first.cards.map((c) => chance(c.singerId)));
  const kept = first.cards.find((c) => c.picked && c.reason.star) || first.cards.find((c) => c.reason.star);
  assert.equal(rows[0].loss, (best - chance(kept.singerId)) * 100);
  assert.equal(rows[0].off, !first.cards.some((c) => c.reason.star && chance(c.singerId) === best));
});
