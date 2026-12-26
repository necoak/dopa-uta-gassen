// 春の出演交渉の選び方（T-716 の1回目。企画書16.8「歌手選びは1枠3人まで」、D-086・D-087、docs/api.md 12.9、docs/backlog.md「T-716 の完了条件」2・3）。
// 期待する決まりは企画書と docs/api.md の文から写す。確率・上乗せ・条件の数は仮なので config から読む。候補の約束 K1〜K5 の全探索は spring-rows-1・2.test.mjs。
// (1) config　(2) 札を押す　(3) 列でまとめて選ぶ　(4) 枠・約束の見込み　(5) 候補は開いたときに1回だけ　(6) ひと言の札と急上昇　(7) 足りない年　(8) 保存

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { checkRows, plain, lcg } = require('../helpers/spring-rows.js');
const { draftOf, unpick, closeBooking } = require('../helpers/booking.js');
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
// ids の会社だけと契約して、出演交渉を開いた state
function open(seed, ids, E = U) {
  let s = run(E.create({ seed }), (x) => x.phase === 'sponsor', E);
  for (const id of s.draft.sponsors.slice()) s = step(s, { type: 'toggleSponsor', sponsor: id }, E).state;
  for (const id of ids) s = step(s, { type: 'toggleSponsor', sponsor: id }, E).state;
  return run(step(s, { type: 'proceed' }, E).state, (x) => x.phase === 'booking', E);
}
const rowOf = (s, key) => s.booking.rows.find((r) => r.key === key);
const ids = (row) => plain(row.cards.map((c) => c.singerId));
const picksOf = (s, key) => plain(rowOf(s, key).picks);

// ---------------------------------------------------------------------------
// (1) config（企画書16.8）
// ---------------------------------------------------------------------------

test('(1) config：5行（はじめの2組だけ3人から2人、ほかは1人）で6つの枠がちょうど1回ずつ。1枠3人まで。段は本命・対抗・大穴で、当たりにくいほど大きい', () => {
  assert.deepEqual(C.rows.map((r) => [r.label, r.slots.length]), [['はじめの2組', 2], ['中締め', 1], ['イベント枠', 1], ['トリ', 1], ['大トリ', 1]]);
  assert.deepEqual(C.rows.flatMap((r) => r.slots), C.slots.map((x) => x.key));
  assert.equal(C.cards, 3);
  assert.deepEqual(C.tiers.map((t) => t.label), ['本命', '対抗', '大穴']);
  for (let i = 1; i < 3; i += 1) assert.ok(C.tiers[i].prob < C.tiers[i - 1].prob && C.tiers[i].value > C.tiers[i - 1].value && C.tiers[i].prob * C.tiers[i].value >= C.tiers[i - 1].prob * C.tiers[i - 1].value);
  for (const t of C.tiers) assert.ok(t.prob > 0 && t.prob < 1 && C.spin.symbols.includes(t.symbol));
  assert.equal(new Set(C.tiers.map((t) => t.symbol)).size, 3);
  assert.ok(C.spin.symbols.length >= 4 && C.spin.reachRate > 0 && C.spin.reachRate < 1);
  for (const list of [C.build.first, C.build.firstFree, C.build.shrink]) // firstFree は T-721（企画に合う相手がいない企画の年）
     assert.deepEqual(list.slice().sort(), C.rows.map((r) => r.key).sort());
  assert.deepEqual(C.labels.map((x) => x.label), ['お騒がせ', '急上昇の予感', '化けるかも', '若者に人気', '全世代に人気', '重鎮', '企画に合う', '安定感']);
  assert.equal(C.labelMax, 2);
});

// ---------------------------------------------------------------------------
// (2) 札を押す（企画書16.8「もう一度押すと空き（9月に探す）」）
// ---------------------------------------------------------------------------

test('(2) 操作は 決めて先へ・札ごとに1つ・列3つ だけ（前の pickBooking・clearBooking はない）。画面に出る歌手は1行3人まで', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = open(seed, []);
    const v = U.view(s);
    assert.ok(v.booking.rows.every((r) => r.cards.length <= 3));
    const cards = v.booking.rows.flatMap((r) => r.cards.map((c) => c.singerId));
    assert.deepEqual(plain(U.actions(s)), plain([{ type: 'proceed' }, ...cards.map((singerId) => ({ type: 'toggleCandidate', singerId })), ...C.tiers.map((t) => ({ type: 'pickTier', tier: t.key }))]));
    const out = v.singers.find((x) => !cards.includes(x.id));
    for (const a of [{ type: 'toggleCandidate', singerId: out.id }, { type: 'pickBooking', slot: 'tori', singerId: cards[0] }, { type: 'clearBooking', slot: 'tori' }, { type: 'pickTier', tier: 'x' }]) assert.equal(U.apply(s, a).events[0].type, 'rejected');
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
  const [x, y, z] = ids(rowOf(s0, 'openers'));
  const two = toggle(toggle(s0, y), x);
  assert.deepEqual(picksOf(two, 'openers'), [y, x], '選んだ順');
  assert.deepEqual(picksOf(toggle(two, z), 'openers'), [x, z], '先に選んだ y と入れ替わる');
});

test('(2) 満杯の行で入れ替わるとき、指名の歌手は後回し（1人の行では入れ替わる＝降りられる見込みが出る）', () => {
  let opener = 0;
  let single = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const D = engineWith((c) => {
      c.sponsor.nominate.place = seed % 2 ? ['opener2'] : ['midpoint'];
      c.growth.farewell.announce.rate = 0;
    });
    const s = open(seed, ['s2'], D.engine);
    const id = D.binds.nomineeOf(s, 's2').singerId;
    const row = s.booking.rows.find((r) => r.cards.some((c) => c.singerId === id));
    if (row.key === 'feature') continue; // テーマに合う指名はイベント枠
    const t = D.engine;
    let x = unpick(t, s);
    const others = ids(row).filter((q) => q !== id);
    if (row.key === 'openers' && others.length === 2) {
      for (const q of [id, others[0], others[1]]) x = step(x, { type: 'toggleCandidate', singerId: q }, t).state;
      assert.deepEqual(picksOf(x, 'openers'), [id, others[1]], '指名の歌手が先に選ばれていても残る');
      assert.deepEqual(plain(t.view(x).booking.breaks), []);
      opener += 1;
    } else if (row.key === 'midpoint' && others.length) {
      for (const q of [id, others[0]]) x = step(x, { type: 'toggleCandidate', singerId: q }, t).state;
      assert.deepEqual(picksOf(x, 'midpoint'), [others[0]]);
      assert.deepEqual(plain(t.view(x).booking.breaks).map((b) => b.sponsorId), ['s2']);
      single += 1;
    }
  }
  assert.ok(opener >= 5 && single >= 5, `${opener} ${single}`);
});

// ---------------------------------------------------------------------------
// (3) 列でまとめて選ぶ（企画書16.8「列の見出しを押すと、その列でまとめて選べる（指名の枠はそのまま）」）
// ---------------------------------------------------------------------------

test('(3) pickTier：全部の行でその段の札を選ぶ。はじめの2組の2人目は 本命→対抗・対抗→本命・大穴→対抗。その段がない行は1つ左の段。前の選び方によらない', () => {
  const at = { favorite: 0, rival: 1, longshot: 2 };
  for (let seed = 1; seed <= 20; seed += 1) {
    const full = open(seed, []);
    const short = plain(full); // 2枚・1枚の行を作る
    for (const [key, n] of [['midpoint', 2], ['tori', 1], ['openers', 2]]) {
      const r = rowOf(short, key);
      r.cards = r.cards.slice(0, n);
      r.picks = [];
    }
    for (const s of [full, short, unpick(U, full)]) {
      for (const [tier, i] of Object.entries(at)) {
        const r = step(s, { type: 'pickTier', tier });
        assert.deepEqual(plain(r.events.map((e) => [e.type, e.what, e.value.row])), C.rows.map((x) => ['selected', 'booking', x.key]));
        for (const row of r.state.booking.rows) {
          const cards = ids(row);
          const k = Math.min(i, cards.length - 1);
          const second = k === 0 ? 1 : k - 1;
          assert.deepEqual(plain(row.picks), row.key === 'openers' ? [cards[k], cards[second]] : [cards[k]], `seed ${seed} ${tier} ${row.key}`);
          assert.deepEqual(plain(r.events.find((e) => e.value.row === row.key).value.picks), plain(row.picks));
        }
        assert.equal(Object.keys(draftOf(U, r.state)).length, 6);
      }
    }
  }
});

test('(3) pickTier：選んでいる指名の歌手は残る（列で選んでも会社に降りられない）', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = open(seed, ['s1', 's2']);
    for (const t of C.tiers) {
      const x = step(s, { type: 'pickTier', tier: t.key }).state;
      assert.deepEqual(plain(U.view(x).booking.breaks), [], `seed ${seed} ${t.key}`);
      assert.equal(U.view(x).booking.slots.filter((q) => q.nominatedBy).length, 2);
      for (const r of x.booking.rows) assert.equal(r.picks.length, r.key === 'openers' ? 2 : 1);
    }
  }
});

// ---------------------------------------------------------------------------
// (4) 枠と、約束の見込み
// ---------------------------------------------------------------------------

test('(4) はじめの2組は、2人なら人気の低いほうが1組目、1人なら1組目。選んだ順によらない', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = unpick(U, open(seed, []));
    const [a, b, c] = ids(rowOf(s, 'openers')); // 人気の高い順
    for (const [hi, lo] of [[a, b], [a, c], [b, c]]) for (const order of [[hi, lo], [lo, hi]]) assert.deepEqual(draftOf(U, order.reduce(toggle, s)), { opener1: lo, opener2: hi });
    for (const id of [a, b, c]) assert.deepEqual(draftOf(U, toggle(s, id)), { opener1: id });
  }
});

test('(4) demands：出演の要求ごとに、いま当てはまる組数と足りない組数。ok は「秋の空きで本当に果たせる」（1人が2社の要求に当てはまる数え方も。回504-1）。全部は無理なら協賛の大きい会社だけ。false でも進めて、その場では降りられない', () => {
  const seen = { ok: 0, bad: 0, done: 0, both: 0 };
  for (let seed = 1; seed <= 60; seed += 1) {
    const rand = lcg(seed);
    let s = open(seed, [['s1', 's4'], ['s3', 's4'], ['s1', 's3']][seed % 3]);
    for (let i = 0; i < 12; i += 1) {
      const v = U.view(s);
      const chosen = v.booking.slots.filter((x) => x.singerId).map((x) => v.singers.find((y) => y.id === x.singerId));
      const binds = v.policy.binds.filter((b) => b.key === 'castCount');
      const lacks = binds.map((b) => Math.max(0, b.value - chosen.filter((x) => (!b.genres.length || b.genres.includes(x.genre)) && (!b.tiers.length || b.tiers.includes(x.tier))).length));
      const total = lacks.reduce((a, x) => a + x, 0);
      // 秋に、選んでいない歌手から残りの席の分だけ呼んで果たせるか（選び方を全部たどる）
      const pool = v.singers.filter((x) => !chosen.includes(x));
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
      const acts = U.actions(s).slice(1);
      s = step(s, acts[Math.floor(rand(acts.length))]).state;
    }
  }
  assert.ok(seen.ok > 20 && seen.bad > 5 && seen.done > 20 && seen.both > 0, JSON.stringify(seen));
});

test('(4) 要求の値は、春の候補に出られる人数（去年の約束を破られた歌手を除く）を超えない（企画書16.8「候補の中から選んで必ず果たせる」）。破られた歌手がいなければ前と同じ「当てはまる人数 − 1」まで', () => {
  const s = run(U.create({ seed: 1 }), (x) => x.phase === 'sponsor');
  const enka = s.singers.filter((x) => ['enka', 'kayo'].includes(x.genre)).map((x) => x.id);
  assert.equal(enka.length, 5);
  const value = (n) => Dopa.binds.draw(Object.assign({}, s, { grudges: enka.slice(0, n).map((singerId) => ({ singerId, year: s.year - 1 })) })).find((b) => b.sponsorId === 's4')?.value;
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(value), [3, 3, 3, 2, 1, undefined]);
});

// ---------------------------------------------------------------------------
// (5) 候補は開いたときに1回だけ決める（docs/api.md 12.9）
// ---------------------------------------------------------------------------

test('(5) 同じ state なら同じ候補で、選んでいる途中で札が変わらず、乱数を引かない。閉じると booking は null に戻る', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const rand = lcg(seed + 500);
    let s = open(seed, seed % 2 ? ['s1'] : ['s3', 's4']);
    const cards = JSON.stringify(s.booking.rows.map((r) => [r.key, r.cards]));
    assert.equal(JSON.stringify(B.candidates(s).map((r) => [r.key, r.cards])), cards);
    const { rng } = s;
    for (let i = 0; i < 25; i += 1) {
      const acts = U.actions(s).slice(1);
      s = step(s, acts[rand(acts.length)]).state;
      assert.equal(JSON.stringify(s.booking.rows.map((r) => [r.key, r.cards])), cards);
      assert.deepEqual([s.rng, s.booking.stage, s.booking.spins], [rng, 'pick', null]);
      assert.deepEqual(plain(U.view(s).booking.recommended), plain(U.view(open(seed, seed % 2 ? ['s1'] : ['s3', 's4'])).booking.recommended));
    }
    assert.equal(closeBooking(U, s).state.booking, null);
  }
});

test('(5) 札のちがう顔ぶれ：行の中の「いちばん届く世代」が3枚とも同じになるのは、まれ（作り方の④）', () => {
  let same = 0;
  let rows = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = open(seed, []);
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

test('(6) 札は表の上から2つまでで、どの歌手にも1つ以上。イベント枠の行だけ「テーマに合う」が先頭。持ち味8つは、どれも必ずどれかの札になる', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    const v = U.view(open(seed, []));
    for (const r of v.booking.rows) {
      for (const c of r.cards) {
        const x = v.singers.find((y) => y.id === c.singerId);
        const all = C.labels.map((l) => l.key).filter((k) => WHEN[k](x));
        const want = r.key === 'feature' && all.includes('theme') ? ['theme', ...all.filter((k) => k !== 'theme')] : all;
        assert.deepEqual(plain(c.labels.map((l) => l.key)), want.slice(0, 2), `seed ${seed} ${x.name}`);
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
  for (const t of config.singer.traits) assert.equal(B.labelsOf(state, Object.assign({}, plainSinger, { trait: t.key }), 'tori').length, 1, t.key);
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

test('(7) 出せる歌手が15人より少なければ、3枚目を 中締め → イベント枠 → トリ → 大トリ → はじめの2組 の順に減らし、続けて2枚目を同じ順に。はじめの2組は2枚のまま', () => {
  const base = open(1, []);
  const sizes = (n) => {
    const s = Object.assign({}, base, { grudges: base.singers.slice(n).map((x) => ({ singerId: x.id, year: base.year - 1 })) });
    const rows = B.candidates(s);
    checkRows(Dopa, s, rows, `${n}人`);
    return Object.fromEntries(rows.map((r) => [r.key, r.cards.length]));
  };
  const at = (openers, midpoint, feature, tori, ootori) => ({ openers, midpoint, feature, tori, ootori });
  assert.deepEqual(sizes(16), at(3, 3, 3, 3, 3));
  assert.deepEqual(sizes(15), at(3, 3, 3, 3, 3));
  assert.deepEqual(sizes(14), at(3, 2, 3, 3, 3));
  assert.deepEqual(sizes(13), at(3, 2, 2, 3, 3));
  assert.deepEqual(sizes(11), at(3, 2, 2, 2, 2));
  assert.deepEqual(sizes(10), at(2, 2, 2, 2, 2));
  assert.deepEqual(sizes(9), at(2, 1, 2, 2, 2));
  assert.deepEqual(sizes(8), at(2, 1, 1, 2, 2));
});

// ---------------------------------------------------------------------------
// (8) 保存（docs/api.md 12.9「版 v は 1 のまま」。7E4）
// ---------------------------------------------------------------------------

test('(8) 作り替えの前の版の保存から続けて、候補から選んで1年遊べ、次の年の始めも保存できる。前の版で約束を破られた歌手は候補に出ない', () => {
  for (const key of ['year1', 'year2']) {
    const s = Dopa.save.resume(Dopa.save.parse(T609[key]).run);
    assert.deepEqual([s.v, s.booking, plain(s.bookings)], [1, null, []]);
    const x = run(s, (q) => q.phase === 'booking');
    checkRows(Dopa, x, x.booking.rows, key);
    if (key === 'year2') {
      assert.equal(s.grudges.length, 2);
      for (const g of s.grudges) assert.ok(!x.booking.rows.some((r) => ids(r).includes(g.singerId)));
    }
    const end = run(step(x, { type: 'pickTier', tier: 'longshot' }).state, (q) => q.phase === 'result');
    const next = U.apply(end, U.actions(end)[0]).state;
    if (next.phase === 'ending') continue;
    assert.equal(next.year, s.year + 1);
    assert.deepEqual(plain(Dopa.save.resume(Dopa.save.parse(Dopa.save.serialize({ best: null, run: Dopa.save.toRun(next) })).run)), plain(next));
  }
});
