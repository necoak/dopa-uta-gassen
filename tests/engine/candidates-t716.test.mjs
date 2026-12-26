// 出演交渉の選び方（T-716 の1回目。企画書16.8「歌手選びは1枠3人まで」、D-086・D-087、docs/api.md 12.9。T-734：企画書16.12・docs/api.md 12.12 で5月・8月・9月の3回になった）。
// 期待する決まりは企画書と docs/api.md の文から写す。確率・上乗せ・条件の数は仮なので config から読む。候補の約束 R1〜R5 の全探索は round-rows-*.test.mjs（K1〜K6 の代わり）。
// (3) 作戦でまとめて選ぶ（pickTactic）は T-734 でなくなった（操作も view もないことは seasons-t734.test.mjs の (10) と、この (2)）。
// (1) config　(2) 札を押す　(4) 枠・約束の見込み　(5) 候補は開いたときに1回だけ　(6) ひと言の札と急上昇　(7) 足りない年　(8) 保存

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { checkRound, ROUND_ROWS, plain, lcg } = require('../helpers/rounds.js');
const { draftOf, unpick, closeBooking, toRound } = require('../helpers/booking.js');
const { canKeep } = require('../helpers/autumn-rows.js');
const T609 = require('./fixtures/t609-save.json'); // 作り替えの前の版（5563eaa）で書いた保存（seed 2 の1年目の始めと、1年目に声がけを2組取り消した2年目の始め）

const Dopa = loadEngine();
const U = Dopa.engine;
const B = Dopa.booking;
const config = structuredClone(Dopa.config);
const C = config.booking;
const NEED = config.cast.perTeam * 2;
const addOf = (b) => config.sponsor.options.find((x) => x.id === b.sponsorId).add;

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
const step = (s, a, E = U) => {
  const r = E.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
  return r;
};
const toggle = (s, singerId) => step(s, { type: 'toggleCandidate', singerId }).state;
function run(s, stop, E = U) {
  let x = s;
  for (let i = 0; i < 20000 && !stop(x); i += 1) x = step(x, E.actions(x)[0], E).state;
  assert.ok(stop(x), `${x.phase} で止まらない`);
  return x;
}
const ROUNDS = Object.keys(ROUND_ROWS);
// ids の会社だけと契約して、出演交渉の回 key を開いた state（前の回はおすすめのまま）
function open(seed, ids, key = 'booking', E = U) {
  let s = run(E.create({ seed }), (x) => x.phase === 'sponsor', E);
  for (const id of s.draft.sponsors.slice()) s = step(s, { type: 'toggleSponsor', sponsor: id }, E).state;
  for (const id of ids) s = step(s, { type: 'toggleSponsor', sponsor: id }, E).state;
  return toRound(E, step(s, { type: 'proceed' }, E).state, key);
}
const rowOf = (s, key) => s.booking.rows.find((r) => r.key === key);
const ids = (row) => plain(row.cards.map((c) => c.singerId));
const picksOf = (s, key) => plain(rowOf(s, key).picks);

// ---------------------------------------------------------------------------
// (1) config（企画書16.8）
// ---------------------------------------------------------------------------

test('(1) config：3回で5行（はじめの2組だけ3人から2人、ほかは1人）、6つの枠がちょうど1回ずつ。1枠3人まで。段は本命・対抗・大穴で、当たりにくいほど大きい', () => {
  assert.deepEqual(C.rounds.map((r) => [r.key, r.rows]), Object.entries(ROUND_ROWS));
  assert.deepEqual(C.rounds.flatMap((r) => r.rows).sort(), C.rows.map((r) => r.key).sort());
  assert.deepEqual(C.rows.map((r) => [r.label, r.slots.length]), [['はじめの2組', 2], ['中締め', 1], ['イベント枠', 1], ['トリ', 1], ['大トリ', 1]]);
  assert.deepEqual(C.rows.flatMap((r) => r.slots), C.slots.map((x) => x.key));
  assert.equal(C.cards, 3);
  assert.deepEqual(C.tiers.map((t) => t.key), ['favorite', 'rival', 'longshot']);
  for (let i = 1; i < 3; i += 1) assert.ok(C.tiers[i].prob < C.tiers[i - 1].prob && C.tiers[i].value > C.tiers[i - 1].value && C.tiers[i].prob * C.tiers[i].value >= C.tiers[i - 1].prob * C.tiers[i - 1].value);
  for (const t of C.tiers) assert.ok(t.prob > 0 && t.prob < 1 && C.spin.symbols.includes(t.symbol));
  assert.equal(new Set(C.tiers.map((t) => t.symbol)).size, 3);
  assert.ok(C.spin.symbols.length >= 4 && C.spin.reachRate > 0 && C.spin.reachRate < 1);
  assert.deepEqual(C.labels.map((x) => x.label), ['お騒がせ', '急上昇の予感', '化けるかも', '若者に人気', '全世代に人気', '重鎮', '企画に合う', '安定感']);
  assert.equal(C.labelMax, 2);
});

// ---------------------------------------------------------------------------
// (2) 札を押す（企画書16.8「もう一度押すと空き（10月に探す）」）
// ---------------------------------------------------------------------------

test('(2) 操作は、3回とも 決めて先へ・札ごとに1つ だけ（前の pickBooking・clearBooking・pickTier・pickTactic はない）。画面に出る歌手は1行3人まで', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    for (const key of ROUNDS) {
      const s = open(seed, [], key);
      const v = U.view(s);
      assert.ok(v.booking.rows.every((r) => r.cards.length <= 3));
      const cards = v.booking.rows.flatMap((r) => r.cards.map((c) => c.singerId));
      assert.deepEqual(plain(U.actions(s)), plain([{ type: 'proceed' }, ...cards.map((singerId) => ({ type: 'toggleCandidate', singerId }))]));
      const out = v.singers.find((x) => !cards.includes(x.id));
      for (const a of [{ type: 'toggleCandidate', singerId: out.id }, { type: 'pickBooking', slot: 'tori', singerId: cards[0] }, { type: 'clearBooking', slot: 'tori' }, { type: 'pickTier', tier: 'rival' }, { type: 'pickTactic', tactic: 'rec' }, { type: 'pickTactic' }]) assert.equal(U.apply(s, a).events[0].type, 'rejected');
    }
  }
});

test('(2) 選んでいる札を押すと外れて空き、もう一度押すと戻る。満杯の行で別の札を押すと入れ替わる（はじめの2組は先に選んだほうと）。selected に行と、いま選んでいる歌手が出る', () => {
  const s0 = unpick(U, open(3, []));
  assert.deepEqual(draftOf(U, s0), {});
  const [a, b, c] = ids(rowOf(s0, 'tori'));
  const r = step(s0, { type: 'toggleCandidate', singerId: a });
  assert.deepEqual(plain(r.events), [{ type: 'selected', what: 'booking', value: { row: 'tori', picks: [a] } }]);
  assert.equal(draftOf(U, r.state).tori, a);
  assert.deepEqual(picksOf(toggle(r.state, b), 'tori'), [b]);
  assert.deepEqual(picksOf(toggle(toggle(r.state, b), c), 'tori'), [c]);
  assert.equal(JSON.stringify(toggle(r.state, a)), JSON.stringify(s0), '元に戻せる');
  const s1 = unpick(U, open(3, [], 'summer'));
  const [x, y, z] = ids(rowOf(s1, 'openers'));
  const two = toggle(toggle(s1, y), x);
  assert.deepEqual(picksOf(two, 'openers'), [y, x], '選んだ順');
  assert.deepEqual(picksOf(toggle(two, z), 'openers'), [x, z], '先に選んだ y と入れ替わる');
});

test('(2) はじめの2組が満杯で入れ替わるとき、指名の歌手は後回し（どの順に押しても残る）。自分で外したときだけ、降りられる見込みが出る', () => {
  let n = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const D = engineWith((c) => (c.growth.farewell.announce.rate = 0));
    const E = D.engine;
    const s = open(seed, ['s2'], 'summer', E);
    if (!s.binds.some((b) => b.key === 'nominate')) continue; // 不祥事で降りた年
    const { singerId } = D.binds.nomineeOf(s, 's2');
    const base = unpick(E, s);
    const [a, b] = ids(rowOf(s, 'openers')).filter((q) => q !== singerId);
    const press = (list) => list.reduce((x, q) => step(x, { type: 'toggleCandidate', singerId: q }, E).state, base);
    assert.deepEqual(picksOf(press([singerId, a, b]), 'openers'), [singerId, b], '指名の歌手が先に選ばれていても残る');
    assert.deepEqual(picksOf(press([a, singerId, b]), 'openers'), [singerId, b]);
    assert.deepEqual(plain(E.view(press([singerId, a, b])).booking.breaks), []);
    const off = press([singerId, a, singerId, b]);
    assert.deepEqual([picksOf(off, 'openers'), plain(E.view(off).booking.breaks).map((x) => x.sponsorId)], [[a, b], ['s2']]);
    n += 1;
  }
  assert.ok(n >= 30, `${n}`);
});

// ---------------------------------------------------------------------------
// (4) 枠と、約束の見込み
// ---------------------------------------------------------------------------

test('(4) はじめの2組は、2人なら人気の低いほうが1組目、1人なら1組目。選んだ順によらない', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = unpick(U, open(seed, [], 'summer'));
    const [a, b, c] = ids(rowOf(s, 'openers')); // 人気の高い順
    for (const [hi, lo] of [[a, b], [a, c], [b, c]]) for (const order of [[hi, lo], [lo, hi]]) assert.deepEqual(draftOf(U, order.reduce(toggle, s)), { opener1: lo, opener2: hi });
    for (const id of [a, b, c]) assert.deepEqual(draftOf(U, toggle(s, id)), { opener1: id });
  }
});

test('(4) demands：出演の要求ごとに、いま当てはまる組数と足りない組数。ok は「あとの席（あとの回と10月）で本当に果たせる」（1人が2社の要求に当てはまる数え方も。回504-1）。全部は無理なら協賛の大きい会社だけ。false でも進めて、その場では降りられない', () => {
  const seen = { ok: 0, bad: 0, done: 0, both: 0 };
  for (let seed = 1; seed <= 150; seed += 1) {
    const rand = lcg(seed);
    let s = open(seed, [['s1', 's4'], ['s3', 's4'], ['s1', 's3']][seed % 3]);
    // 3回とも、札をくじで押しながら見る。偶数のシードは、要求に当てはまる歌手を避けて閉じる（守れなくなる年を作る）
    for (let i = 0; i < 24; i += 1) {
      const v = U.view(s);
      const picked = v.booking.rows.flatMap((r) => r.cards).filter((c) => c.picked).map((c) => c.singerId);
      const away = [...s.suspended, ...s.retiring.filter((x) => x.away)].map((x) => x.singerId); // 来なくなった歌手も、要求には数える（席は使わない）
      const chosen = v.singers.filter((x) => x.booked || picked.includes(x.id));
      const gone = v.singers.filter((x) => away.includes(x.id));
      const binds = v.policy.binds.filter((b) => b.key === 'castCount');
      const lacks = binds.map((b) => Math.max(0, b.value - chosen.concat(gone).filter((x) => (!b.genres.length || b.genres.includes(x.genre)) && (!b.tiers.length || b.tiers.includes(x.tier))).length));
      const total = lacks.reduce((a, x) => a + x, 0);
      // あとの回と10月に、選んでいない歌手から残りの席の分だけ呼んで果たせるか（選び方を全部たどる）
      const pool = v.singers.filter((x) => !chosen.includes(x) && !gone.includes(x));
      const can = (ks) => canKeep(ks.map((k) => ({ lack: lacks[k], fits: (x) => (!binds[k].genres.length || binds[k].genres.includes(x.genre)) && (!binds[k].tiers.length || binds[k].tiers.includes(x.tier)) })), pool, NEED - chosen.length);
      const short = binds.map((b, k) => k).filter((k) => lacks[k] > 0).sort((a, b) => addOf(binds[b]) - addOf(binds[a]));
      const kept = can(short) ? short : short.filter((k) => can([k])).slice(0, 1);
      assert.deepEqual(plain(v.booking.demands), plain(binds.map((b, k) => ({ sponsorId: b.sponsorId, text: b.text, value: b.value, count: v.booking.demands[k].count, lack: lacks[k], ok: lacks[k] === 0 || kept.includes(k) }))));
      for (const [k, d] of v.booking.demands.entries()) assert.equal(Math.max(0, binds[k].value - d.count), lacks[k]);
      for (const card of v.booking.rows.flatMap((r) => r.cards)) {
        const x = v.singers.find((y) => y.id === card.singerId);
        assert.deepEqual(plain(card.demandedBy), plain(binds.filter((b) => (!b.genres.length || b.genres.includes(x.genre)) && (!b.tiers.length || b.tiers.includes(x.tier))).map((b) => b.sponsorId)));
      }
      seen[total === 0 ? 'done' : kept.length === short.length ? 'ok' : 'bad'] += 1;
      if (total > NEED - chosen.length && kept.length === short.length) seen.both += 1;
      if (kept.length < short.length) {
        const r = step(s, { type: 'proceed' });
        assert.ok(!r.events.some((e) => e.type === 'sponsorBroken' && e.bindKey === 'castCount'), '判定は発表の確定');
      }
      if (i % 8 === 7) {
        const key = ROUNDS[ROUNDS.indexOf(s.booking.round) + 1];
        const plainCards = v.booking.rows.map((r) => r.cards.filter((c) => !c.demandedBy.length).slice(0, r.take)).flat();
        if (seed % 2 === 0) s = plainCards.reduce((x, c) => toggle(x, c.singerId), unpick(U, s));
        s = key ? toRound(U, closeBooking(U, s).state, key) : s;
        if (!key) break;
        continue;
      }
      const acts = U.actions(s).filter((a) => a.type === 'toggleCandidate');
      s = step(s, acts[rand(acts.length)]).state;
    }
  }
  assert.ok(seen.ok > 20 && seen.bad > 5 && seen.done > 20 && seen.both > 0, JSON.stringify(seen));
});

test('(4) 要求の値は、出演交渉の候補に出られる人数（去年の約束を破られた歌手を除く）を超えない（企画書16.8「候補の中から選んで必ず果たせる」）。破られた歌手がいなければ前と同じ「当てはまる人数 − 1」まで', () => {
  const s = run(U.create({ seed: 1 }), (x) => x.phase === 'sponsor');
  const enka = s.singers.filter((x) => ['enka', 'kayo'].includes(x.genre)).map((x) => x.id);
  assert.equal(enka.length, 5);
  const value = (n) => Dopa.binds.draw(Object.assign({}, s, { grudges: enka.slice(0, n).map((singerId) => ({ singerId, year: s.year - 1 })) })).find((b) => b.sponsorId === 's4')?.value;
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(value), [3, 3, 3, 2, 1, undefined]);
});

// ---------------------------------------------------------------------------
// (5) 候補は開いたときに1回だけ決める（docs/api.md 12.12）
// ---------------------------------------------------------------------------

test('(5) 3回とも、同じ state なら同じ候補で、選んでいる途中で札が変わらず、乱数を引かない。閉じると booking は null に戻る', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const rand = lcg(seed + 500);
    for (const round of ROUNDS) {
      const at = () => open(seed, seed % 2 ? ['s1'] : ['s3', 's4'], round);
      let s = at();
      const cards = JSON.stringify(s.booking.rows.map((r) => [r.key, r.cards]));
      const recommended = plain(U.view(at()).booking.recommended);
      assert.equal(JSON.stringify(at().booking.rows.map((r) => [r.key, r.cards])), cards);
      const { rng } = s;
      for (let i = 0; i < 12; i += 1) {
        const acts = U.actions(s).slice(1);
        s = step(s, acts[rand(acts.length)]).state;
        assert.equal(JSON.stringify(s.booking.rows.map((r) => [r.key, r.cards])), cards);
        assert.deepEqual([s.rng, s.booking.stage, s.booking.spins], [rng, 'pick', null]);
        assert.deepEqual(plain(U.view(s).booking.recommended), recommended);
      }
      assert.equal(closeBooking(U, s).state.booking, null);
    }
  }
});

test('(5) 札のちがう顔ぶれ：行の中の「いちばん届く世代」が3枚とも同じになるのは、まれ（作り方の④）', () => {
  let same = 0;
  let rows = 0;
  for (let seed = 1; seed <= 60; seed += 1) for (const round of ROUNDS) {
    const s = open(seed, [], round);
    for (const r of s.booking.rows) {
      const gens = ids(r).map((id) => Dopa.singers.mainGen(s.singers.find((x) => x.id === id)));
      rows += 1;
      if (new Set(gens).size === 1) same += 1;
    }
  }
  assert.ok(same / rows < 0.05, `${same}/${rows}`);
});

// ---------------------------------------------------------------------------
// (6) ひと言の札（企画書16.8「どの歌手にも1つ以上」「『急上昇の予感』の札が付いた歌手は、本当に急上昇しやすい」）
// ---------------------------------------------------------------------------

// docs/api.md 12.9 の表を写したもの（数は config）
const WHEN = {
  scandal: (x) => x.trait.key === 'scandal',
  surge: (x) => x.buzz >= C.labels.find((l) => l.key === 'surge').when.buzz || x.trait.key === 'soughtAfter',
  swing: (x) => ['clutch', 'erratic'].includes(x.trait.key),
  young: (x) => x.trait.key === 'youth' || ['g10', 'g20'].includes(config.generations[x.reach.indexOf(Math.max(...x.reach))].key),
  everyone: (x) => x.trait.key === 'broad',
  veteran: (x) => x.tier === 'veteran' || x.trait.key === 'closer',
  theme: (x) => x.themeFit,
  steady: (x) => x.trait.key === 'thrifty' || x.stability >= C.labels.find((l) => l.key === 'steady').when.stability,
};

test('(6) 札は表の上から2つまでで、どの歌手にも1つ以上（3回とも）。持ち味8つは、どれも必ずどれかの札になる', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 40; seed += 1) for (const round of ROUNDS) {
    const v = U.view(open(seed, [], round));
    for (const r of v.booking.rows) {
      for (const c of r.cards) {
        const x = v.singers.find((y) => y.id === c.singerId);
        const all = C.labels.map((l) => l.key).filter((k) => WHEN[k](x));
        assert.deepEqual(plain(c.labels.map((l) => l.key)), all.slice(0, 2), `seed ${seed} ${round} ${x.name}`); // T-734：イベント枠の行だけ「企画に合う」を先頭にする決まりはなくなった（9月に見るのは流行り）
        assert.ok(c.labels.length >= 1);
        for (const l of c.labels) {
          assert.ok(l.label.length > 0 && l.text.length > 0);
          seen.add(l.key);
        }
      }
    }
  }
  assert.equal(seen.size, C.labels.length, [...seen].join());
  const plainSinger = Object.assign(plain(U.create({ seed: 1 }).singers[0]), { buzz: 10, stability: 10, appearances: 1, reach: [0, 0, 1, 0, 0, 0, 0] });
  const state = { singers: [plainSinger], choices: { theme: null } };
  for (const t of config.singer.traits) assert.equal(B.labelsOf(state, Object.assign({}, plainSinger, { trait: t.key })).length, 1, t.key);
});

test('(6) 急上昇は、「急上昇の予感」の条件に当てはまる歌手に、ほかの歌手の surge.likely 倍の割合で起きる。引く乱数の数は同じ（だれに起きるかだけが変わる）', () => {
  const kind = config.momentumKinds.find((k) => k.key === 'surge');
  assert.ok(kind.likely > 1);
  const D = engineWith((c) => {
    for (const k of c.momentumKinds) k.weight = k.key === 'surge' ? 1 : 0;
    c.ambient.worldWeight = 0;
    c.ambient.prob = 1;
  });
  const roster = plain(U.create({ seed: 4 }).singers);
  const hot = roster.filter((s) => s.buzz >= 60 || s.trait === 'soughtAfter').map((s) => s.id);
  assert.ok(hot.length >= 3 && hot.length <= roster.length - 3, `${hot.length}`);
  const rng = D.rng.create(77);
  const n = 20000;
  let hits = 0;
  for (let i = 0; i < n; i += 1) if (hot.includes(D.calendar.rollAmbient(rng, plain(roster), 100, { surge: true }).surge.singerId)) hits += 1;
  const want = (hot.length * kind.likely) / (hot.length * kind.likely + roster.length - hot.length);
  assert.ok(Math.abs(hits / n - want) < 0.015, `${hits / n} / ${want}`);
  // 重みなし（likely 1）でも、そのあとの乱数の位置は同じ
  const flat = engineWith((c) => {
    for (const k of c.momentumKinds) k.weight = k.key === 'surge' ? 1 : 0;
    c.ambient.worldWeight = 0;
    c.ambient.prob = 1;
    c.momentumKinds.find((k) => k.key === 'surge').likely = 1;
  });
  for (let seed = 1; seed <= 50; seed += 1) {
    const [a, b] = [D, flat].map((X) => {
      const r = X.rng.create(seed);
      X.calendar.rollAmbient(r, plain(roster), 100, { surge: true });
      return r.save();
    });
    assert.equal(a, b);
  }
});

// ---------------------------------------------------------------------------
// (7) 顔ぶれが足りない年（企画書16.8「足りない年は3人より少なくてよい（どの行も1人以上）」）
// ---------------------------------------------------------------------------

test('(7) 出せる歌手が足りない年は、どの行も同じ枚数ずつ減る（1枚目が全部の行にそろってから2枚目。どの行も1人以上）。8月・9月は、足りなければ前の回で選ばなかった人がまた出る', () => {
  const base = open(1, []);
  const sizes = (key, n) => {
    const from = open(1, [], key);
    // 声がけ済みのほかに、出せる歌手を n 人だけにする（ほかは去年の約束を破られた歌手）
    const free = from.singers.filter((x) => !from.bookings.some((b) => b.singerId === x.id));
    const s = Object.assign(plain(from), { booking: null, season: { fest: null, trend: null }, shown: plain(base.shown), grudges: free.slice(n).map((x) => ({ singerId: x.id, year: from.year - 1 })) });
    if (key === 'booking') s.shown = [];
    const shown = plain(s.shown);
    B.open(s, key, true);
    checkRound(Dopa, s, shown, `${key} ${n}人`);
    return plain(s.booking.rows.map((r) => r.cards.length));
  };
  assert.deepEqual([9, 8, 7, 6, 5, 4, 3].map((n) => sizes('booking', n)), [[3, 3, 3], [3, 3, 2], [3, 2, 2], [2, 2, 2], [2, 2, 1], [2, 1, 1], [1, 1, 1]]);
  for (const key of ['summer', 'trend']) assert.deepEqual([4, 3, 2, 1].map((n) => sizes(key, n)), [[3], [3], [2], [1]]);
});

// ---------------------------------------------------------------------------
// (8) 保存（docs/api.md 12.12「版 v は 1 のまま」。7E4）
// ---------------------------------------------------------------------------

test('(8) 作り替えの前の版の保存から続けて、候補から選んで1年遊べ、次の年の始めも保存できる。前の版で約束を破られた歌手は候補に出ない', () => {
  for (const key of ['year1', 'year2']) {
    const s = Dopa.save.resume(Dopa.save.parse(T609[key]).run);
    assert.deepEqual([s.v, s.booking, plain(s.bookings)], [1, null, []]);
    let x = s;
    let shown = [];
    for (const round of ROUNDS) {
      x = toRound(U, x, round);
      checkRound(Dopa, x, shown, `${key} ${round}`);
      if (key === 'year2') {
        assert.equal(s.grudges.length, 2);
        for (const g of s.grudges) assert.ok(!x.booking.rows.some((r) => ids(r).includes(g.singerId)));
      }
      shown = shown.concat(x.booking.rows.flatMap(ids));
      const [low] = ids(x.booking.rows[0]).slice(-1); // 先頭の行だけ、おすすめでなく大穴の人にする
      x = closeBooking(U, picksOf(x, x.booking.rows[0].key).includes(low) ? x : toggle(x, low)).state;
      assert.ok(x.bookings.some((b) => b.singerId === low));
    }
    const end = run(x, (q) => q.phase === 'result');
    const next = U.apply(end, U.actions(end)[0]).state;
    if (next.phase === 'ending') continue;
    assert.equal(next.year, s.year + 1);
    assert.deepEqual(plain(Dopa.save.resume(Dopa.save.parse(Dopa.save.serialize({ best: null, run: Dopa.save.toRun(next) })).run)), plain(next));
  }
});
