'use strict';
// 特殊能力は名前と文のとおりに効く（企画書17.7「R 以上に特殊能力」と見本 docs/mock/gacha-3.html の AB の表。持ち主：qa。T-805 の検証で、
// 企画書15.2a の持ち味8種（T-617）から書き直した。持ち味は特殊能力8つに置きかわった。docs/api.md 13.3・13.7。docs/qa/m8-removed.md の T-805 の節）。
//
// 期待値は見本の表（uta-m8-mock.js）から書き、実装（lineup.js・config.gacha）の式や数は読まない。
// 比べ方：同じ本番の直前の state で、1組の能力だけを変えて、エンジンの perform を8回通し、分ごとの自局の視聴率（performed.curve[].us）の差を見る。
//   「能力がない」歌手は、ability を表にないキー（'none'）にして作る。珍しさは出場回数で作る（0回 N、1回から R、大御所で SR）。
// 点は小数1桁に丸めて出るので、差の比べは 0.1 の丸めを許す。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');
const M = require('./uta-m8-mock.js');

const { Dopa, E } = D.load();
const NONE = 'none';
const CAST = 8;
const R_APPEARANCES = 3; // 能力の使える、常連（R）の出場回数
const R = 1;

const showOf = new Map();
function showState(seed) {
  if (!showOf.has(seed)) showOf.set(seed, D.plain(D.press(E, E.create({ seed }), (x) => x.phase === 'show')));
  return D.plain(showOf.get(seed));
}

// 曲順の i 番目で歌う歌手（state の歌手そのもの）
const singerAt = (s, i) => s.singers.find((x) => x.id === s.cast[i].id);

// 8組とも能力なしの抽選の歌手にした土台（番組全体の能力などが、比べに混ざらないように）。
// T-806：抽選の上乗せ（企画・スポンサー・司会・演出・ゲスト・夏フェス）も外し、能力だけの差を見る
function bare(seed) {
  const s = showState(seed);
  for (let i = 0; i < CAST; i += 1) singerAt(s, i).ability = NONE;
  s.choices = { theme: null, sponsor: null, host: null, stage: null };
  s.guest = null;
  s.gacha.festId = null;
  return s;
}

// 運のある能力の足場（D-117 (4)）：お騒がせの外れ（−）が、視聴率の下限（show.clamp）に当たると差が削れるので、土台の数字を上げて見る。
// 当たっていないことは、本番の全部の分で確かめる
const LUCK_BASE_START = 18;
function withLuckFooting(fn) {
  const base = Dopa.config.show.base;
  const start = base.start;
  base.start = LUCK_BASE_START;
  try { fn(); } finally { base.start = start; }
}
const aboveFloor = (run) => run.performed.every((e) => e.curve.every((p) => p.us > Dopa.config.show.clamp[0] && p.us < Dopa.config.show.clamp[1]));

// i 番目の組を、抽選の歌手（名物歌手でない）・ジャンル g・出場 ap 回・能力 ability にした写し
function withSinger(state, i, { g, ap, ability, star }) {
  const s = D.plain(state);
  Object.assign(singerAt(s, i), { star: star || null, genre: M.GENRES[g], appearances: ap, ability });
  return s;
}

// 本番を終わりまで通す。performed の列と、歌い終えた state
function perform(state) {
  let s = state;
  const out = [];
  for (let n = 0; n < CAST; n += 1) {
    const a = E.actions(s)[0];
    assert.equal(a && a.type, 'perform', `${n + 1}組目の操作`);
    const r = E.apply(s, a);
    s = r.state;
    for (const e of r.events) if (e.type === 'performed') out.push(e);
  }
  assert.equal(out.length, CAST);
  return { performed: out, state: s };
}

// 2つの本番の差（分ごと）。出来・得点・分の数が同じことも見る。戻りは、組ごとの { min, max }
function diffs(base, other, where) {
  return base.performed.map((e, i) => {
    const f = other.performed[i];
    assert.equal(f.grade, e.grade, `${where} ${i + 1}組目：能力で出来が変わった`);
    assert.deepEqual(D.plain(f.scores), D.plain(e.scores), `${where} ${i + 1}組目の得点`);
    assert.equal(f.curve.length, e.curve.length);
    const d = f.curve.map((p, j) => p.us - e.curve[j].us);
    return { min: Math.min(...d), max: Math.max(...d) };
  });
}
const near = (d, want) => Math.abs(d.min - want) <= 0.1001 && Math.abs(d.max - want) <= 0.1001;
const fmt = (ds) => ds.map((d) => `${d.min.toFixed(1)}〜${d.max.toFixed(1)}`).join(' / ');

test('17.7 能力は8つ：R 以上の歌手の view の能力は、見本の名前と文のとおり。N の歌手は null（能力なし）', () => {
  const keys = Object.keys(M.ABILITIES);
  assert.equal(keys.length, 8);
  const s = E.create({ seed: 1 });
  for (const key of keys) {
    const t = D.plain(s);
    const x = t.singers.find((y) => !y.star);
    Object.assign(x, { ability: key, appearances: R_APPEARANCES });
    const want = M.ABILITIES[key];
    assert.deepEqual(D.plain(E.view(t).singers.find((y) => y.id === x.id).ability), { key, label: want.label, text: want.text });
    x.appearances = 0;
    assert.equal(E.view(t).singers.find((y) => y.id === x.id).ability, null, `${want.label}：N（初出場）には能力がない`);
  }
});

// ---------------------------------------------------------------------------
// 場所で足す能力：大トリの貫禄・若者に刺さる
// ---------------------------------------------------------------------------

for (const key of ['closer', 'youth']) {
  const ab = M.ABILITIES[key];
  test(`17.7 ${ab.label}（${ab.text}）：8つの場所のどこに置いても、足されるのは見本の場所だけで、ほかの組の時間は変わらない`, () => {
    let hit = 0;
    for (let seed = 1; seed <= 6; seed += 1) {
      const base = bare(seed);
      for (let i = 0; i < CAST; i += 1) {
        const g = (seed + i) % M.GENRES.length;
        const off = perform(withSinger(base, i, { g, ap: R_APPEARANCES, ability: NONE }));
        const on = perform(withSinger(base, i, { g, ap: R_APPEARANCES, ability: key }));
        const ds = diffs(off, on, `seed ${seed} 場所 ${i}`);
        ds.forEach((d, j) => assert.ok(near(d, j === i ? ab.add(i) : 0), `seed ${seed} ${M.POSITIONS[i].name}に置いた：${fmt(ds)}`));
        if (ab.add(i)) hit += 1;
      }
    }
    assert.ok(hit >= 12);
  });
}

test('17.7・17.9 お茶の間の顔（どのポジションでも合う）：どのジャンル・どの場所でも、合う人の分まで力が足される（もとから合う場所は変わらない）', () => {
  let changed = 0;
  let same = 0;
  const base = bare(2);
  for (let g = 0; g < M.GENRES.length; g += 1) {
    for (let i = 0; i < CAST; i += 1) {
      const pos = M.POSITIONS[i];
      const fit = pos.fit(g, R_APPEARANCES, R);
      const want = M.POWER[R] * (M.FIT[2] - M.FIT[fit]) * pos.w;
      const off = perform(withSinger(base, i, { g, ap: R_APPEARANCES, ability: NONE }));
      const on = perform(withSinger(base, i, { g, ap: R_APPEARANCES, ability: 'broad' }));
      const ds = diffs(off, on, `ジャンル ${g} 場所 ${i}`);
      ds.forEach((d, j) => assert.ok(near(d, j === i ? want : 0), `${M.GENRES[g]}を${pos.name}に（向き ${fit}）：${fmt(ds)}（足し ${want}）`));
      if (want) changed += 1;
      else same += 1;
    }
  }
  assert.ok(changed > 20 && same > 10, `変わる ${changed}・変わらない ${same}`);
});

// ---------------------------------------------------------------------------
// 運のある能力：本番で化ける・ムラがある・お騒がせ
// ---------------------------------------------------------------------------

const LUCK_SEEDS = 400;

for (const key of ['clutch', 'erratic', 'scandal']) {
  const ab = M.ABILITIES[key];
  const [p, hit, miss] = ab.luck;
  test(`17.7 ${ab.label}（${ab.text}）：本番で当たりか外れのどちらかが足され、割合は約 ${p * 100}%。本番の前の見え方は、どの年も期待値だけ。出来も乱数の続きも変わらない`, () => withLuckFooting(() => {
    let wins = 0;
    for (let seed = 1; seed <= LUCK_SEEDS; seed += 1) {
      const i = seed % CAST;
      const g = seed % M.GENRES.length;
      const base = bare(seed);
      const offState = withSinger(base, i, { g, ap: R_APPEARANCES, ability: NONE });
      const onState = withSinger(base, i, { g, ap: R_APPEARANCES, ability: key });
      // 本番の前：曲順の欄の上乗せは「力＋期待値」で、当たりの年も外れの年も同じ
      const power = M.POWER[R] * M.FIT[M.POSITIONS[i].fit(g, R_APPEARANCES, R)] * M.POSITIONS[i].w;
      const before = E.view(onState).show.slots[i].boost;
      assert.ok(Math.abs(before - M.round1(power + p * hit + (1 - p) * miss)) <= 0.1001, `seed ${seed}：歌う前の上乗せ ${before}（期待値 ${power + p * hit + (1 - p) * miss}）`);
      const off = perform(offState);
      const on = perform(onState);
      assert.equal(on.state.rng, off.state.rng, `seed ${seed}：運が本番の乱数を進めた`);
      assert.ok(aboveFloor(off) && aboveFloor(on), `seed ${seed}：足場の数字が、視聴率の下限か上限に当たっている`);
      const ds = diffs(off, on, `seed ${seed}`);
      const won = near(ds[i], hit);
      assert.ok(won || near(ds[i], miss), `seed ${seed} ${M.POSITIONS[i].name}：${fmt(ds)}（当たり ${hit}・外れ ${miss}）`);
      ds.forEach((d, j) => assert.ok(j === i || near(d, 0), `seed ${seed}：ほかの組の時間が変わった ${fmt(ds)}`));
      if (won) wins += 1;
    }
    const share = wins / LUCK_SEEDS;
    const sd = Math.sqrt((p * (1 - p)) / LUCK_SEEDS);
    assert.ok(Math.abs(share - p) <= 3.5 * sd, `当たり ${(share * 100).toFixed(1)}%（${p * 100}% のはず）`);
  }));
}

test('17.7・D-108 (2) 運は、シード・年・歌手で決まる：同じ歌手は、どの場所で歌っても同じ当たり外れ。年が変われば変わりうる', () => {
  let flips = 0;
  for (let seed = 1; seed <= 100; seed += 1) {
    const base = bare(seed);
    const id = base.cast[0].id;
    const resultAt = (i, year) => {
      // i 番目と先頭を入れかえて、同じ歌手を i 番目で歌わせる
      const s = D.plain(base);
      s.year = year;
      [s.cast[0].id, s.cast[i].id] = [s.cast[i].id, s.cast[0].id];
      if (s.order) [s.order[0], s.order[i]] = [s.order[i], s.order[0]];
      Object.assign(s.singers.find((x) => x.id === id), { star: null, appearances: R_APPEARANCES, ability: 'clutch' });
      const off = D.plain(s);
      off.singers.find((x) => x.id === id).ability = NONE;
      return near(diffs(perform(off), perform(s), `seed ${seed}`)[i], 10);
    };
    const a = resultAt(0, 1);
    for (const i of [1, 3, 7]) assert.equal(resultAt(i, 1), a, `seed ${seed}：場所 ${i} で当たり外れが変わった`);
    if (resultAt(0, 2) !== a) flips += 1;
  }
  assert.ok(flips > 20 && flips < 80, `1年目と2年目で当たり外れが違う ${flips}/100`);
});

// ---------------------------------------------------------------------------
// 引く手あまた（番組全体）・段取り上手（券）・N
// ---------------------------------------------------------------------------

const linesOf = (state, label) => E.view(state).show.extras.filter((t) => t.includes(label));

test('17.7 引く手あまた（番組全体 +0.7）：どの場所に置いても、8組全部の時間に +0.7。2人いれば +1.4。番組の札に1人1行で出る', () => {
  const label = M.ABILITIES.soughtAfter.label;
  for (let seed = 1; seed <= 12; seed += 1) {
    const base = bare(seed);
    const i = seed % CAST;
    const j = (i + 3) % CAST;
    const off = withSinger(withSinger(base, i, { g: 1, ap: R_APPEARANCES, ability: NONE }), j, { g: 2, ap: R_APPEARANCES, ability: NONE });
    const one = withSinger(off, i, { g: 1, ap: R_APPEARANCES, ability: 'soughtAfter' });
    const two = withSinger(one, j, { g: 2, ap: R_APPEARANCES, ability: 'soughtAfter' });
    const baseRun = perform(off);
    diffs(baseRun, perform(one), `seed ${seed} 1人`).forEach((d) => assert.ok(near(d, 0.7), `seed ${seed} 1人：${d.min}〜${d.max}`));
    diffs(baseRun, perform(two), `seed ${seed} 2人`).forEach((d) => assert.ok(near(d, 1.4), `seed ${seed} 2人：${d.min}〜${d.max}`));
    assert.equal(linesOf(off, label).length, 0);
    assert.equal(linesOf(one, label).length, 1);
    assert.equal(linesOf(two, label).length, 2);
    assert.ok(linesOf(one, label)[0].includes('+0.7'), linesOf(one, label)[0]);
    assert.ok(linesOf(one, label)[0].includes(one.singers.find((x) => x.id === one.cast[i].id).name), 'だれの能力かが分かる');
  }
});

test('17.7 引く手あまたの通し：手を加えない本番で、出場する R 以上の持ち主の数 × 0.7 が全部の時間に足され、札の行の数も同じ（シード1〜300）', () => {
  const counts = {};
  for (let seed = 1; seed <= 300; seed += 1) {
    const s = showState(seed);
    const holders = s.cast
      .map((c) => s.singers.find((x) => x.id === c.id))
      .filter((x) => x.ability === 'soughtAfter' && (x.star ? true : x.appearances >= 1));
    counts[holders.length] = (counts[holders.length] || 0) + 1;
    assert.equal(linesOf(s, M.ABILITIES.soughtAfter.label).length, holders.length, `seed ${seed}`);
    const without = D.plain(s);
    for (const h of holders) without.singers.find((x) => x.id === h.id).ability = NONE;
    diffs(perform(without), perform(D.plain(s)), `seed ${seed}`).forEach((d) => assert.ok(near(d, 0.7 * holders.length), `seed ${seed}：${holders.length}人で ${d.min}〜${d.max}`));
  }
  assert.ok((counts[0] || 0) > 0 && (counts[1] || 0) > 0 && Object.keys(counts).some((n) => Number(n) >= 2), `持ち主の数の分かれ方 ${JSON.stringify(counts)}`);
});

test('17.7 段取り上手（引き直し券 +1枚）：本番の数字は変えない', () => {
  for (let seed = 1; seed <= 16; seed += 1) {
    const i = seed % CAST;
    const base = bare(seed);
    const off = perform(withSinger(base, i, { g: 1, ap: R_APPEARANCES, ability: NONE }));
    const on = perform(withSinger(base, i, { g: 1, ap: R_APPEARANCES, ability: 'planner' }));
    diffs(off, on, `seed ${seed}`).forEach((d) => assert.ok(near(d, 0), `seed ${seed}`));
  }
});

test('17.7 段取り上手（引き直し券 +1枚）：歌手ガチャで引いた持ち主（R 以上）1人につき、券が1枚ふえる（引き直しは 1枚使い、持ち主を引けば1枚戻る。D-117 (6)）', () => {
  const tk = M.ABILITIES.planner.tk;
  assert.equal(tk, 1);
  const holds = (state, id) => { const x = state.singers.find((y) => y.id === id); return x.ability === 'planner' && (!!x.star || x.appearances >= 1); };
  let onDraw = 0;
  let onRedraw = 0;
  let plain = 0;
  for (let seed = 1; seed <= 120; seed += 1) {
    let s = D.press(E, E.create({ seed }), (x) => x.phase === 'cast');
    const t0 = s.tickets;
    s = E.apply(s, { type: 'draw' }).state;
    const n = s.cast.filter((c) => holds(s, c.id)).length;
    assert.equal(s.tickets, t0 + n * tk, `seed ${seed}：8連で持ち主 ${n} 人`);
    onDraw += n;
    for (let k = 0; k < 8; k += 1) {
      const a = E.actions(s).find((x) => x.type === 'redraw' && x.at === k);
      if (!a) continue;
      const before = s.tickets;
      s = E.apply(s, a).state;
      const got = holds(s, s.cast[k].id) ? tk : 0;
      assert.equal(s.tickets, before - 1 + got, `seed ${seed} 場所 ${k} の引き直し`);
      if (got) onRedraw += 1;
      else plain += 1;
    }
  }
  assert.ok(onDraw >= 20 && onRedraw >= 20 && plain >= 200, `8連で ${onDraw}・引き直しで ${onRedraw}・持ち主でない ${plain}`);
});

test('17.7 能力は R 以上だけ：N（名物歌手でない初出場）は、どの能力を持っていても本番の数字が変わらない', () => {
  for (const key of Object.keys(M.ABILITIES)) {
    for (let i = 0; i < CAST; i += 1) {
      const base = bare(i + 1);
      const g = i % M.GENRES.length;
      const off = perform(withSinger(base, i, { g, ap: 0, ability: NONE }));
      const on = perform(withSinger(base, i, { g, ap: 0, ability: key }));
      diffs(off, on, `${key} 場所 ${i}`).forEach((d) => assert.ok(near(d, 0), `${M.ABILITIES[key].label}：N なのに効いた（場所 ${i}）`));
    }
  }
});

test('17.7・T-805 の2 初出場の N は、本番に出ると翌年 R になって能力が使える。出なければ N のまま（シード1〜60）', () => {
  let became = 0;
  let stayed = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const s0 = E.create({ seed });
    const v0 = E.view(s0);
    const n0 = v0.singers.filter((x) => x.rarity === 'N');
    for (const x of n0) assert.equal(x.ability, null);
    const shown = showState(seed); // 1年目の抽選のあと（出場者が決まった本番の前。T-806）
    const castIds = new Set(shown.cast.map((c) => c.id));
    assert.equal(castIds.size, CAST);
    const s1 = D.press(E, shown, (s) => s.year === 2 && s.phase === 'year');
    const v1 = E.view(s1);
    for (const x of n0) {
      const y = v1.singers.find((z) => z.id === x.id);
      if (!y) continue; // 引退
      if (castIds.has(x.id)) {
        assert.equal(y.rarity, 'R', `seed ${seed} ${x.name}`);
        assert.ok(y.ability && M.ABILITIES[y.ability.key], `seed ${seed} ${x.name}：翌年も能力がない`);
        became += 1;
      } else {
        assert.equal(y.rarity, 'N', `seed ${seed} ${x.name}`);
        assert.equal(y.ability, null);
        stayed += 1;
      }
    }
  }
  assert.ok(became >= 50 && stayed >= 200, `R になった ${became}・N のまま ${stayed}`);
});
