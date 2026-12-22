// 名物歌手と持ち味（T-617 の1回目。企画書15.2a、D-067、docs/api.md 11.7 の案 (u0)(u1)・「保存」、docs/backlog.md「T-617 の完了条件」の1回目の 1〜8）。
// 効き目（11.7 (u3)）は2回目で式に足した（名前どおりに効くかは traits-t617.test.mjs）。ここは「名物歌手の固定・新人の持ち味と顔・保存の読み込み」を見る。
// (1) config：stars 16組（ジャンルの数は roster.perGenre と同じ。持ち味は8種を2組ずつ。格が混ざる。顔の組が重ならない。字の上限）
// (2) 最初の顔ぶれ：どのシードでも名前・ジャンル・出場回数・持ち味・顔・届く世代が stars どおりで、数値は揺れの幅の中。乱数を引く順
// (3) 新人：持ち味は debutWeight の重みで名前の流れから（名前と本流の乱数を変えない）。顔は id とジャンルから（同じ id なら同じ顔）。star は null
// (4) 保存：M5 の形の保存（持ち味・顔・名物歌手の印のない歌手。顔ぶれ24組と16組）から続けると、全員に乱数を引かずに埋まり、1年遊べる
// (5)（1回目の「効き目はまだ付けない」）は、2回目で traits-t617.test.mjs の「名前どおりに効く」に置き換えた

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { FORBIDDEN, HIDDEN } from '../../tools/check-words.mjs';

const require = createRequire(import.meta.url);
const { loadEngine, m5Values, noBooking } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const S = Dopa.singers;
const config = structuredClone(Dopa.config);
const c = config.singer;
const plain = (v) => JSON.parse(JSON.stringify(v));
const len = (t) => Array.from(String(t)).length;
const STAT_KEYS = ['popularity', 'skill', 'buzz', 'stability'];
const FACE_KEYS = ['hair', 'hairColor', 'eyes', 'mouth', 'extra'];
const TRAIT_KEYS = ['clutch', 'erratic', 'scandal', 'youth', 'broad', 'thrifty', 'closer', 'soughtAfter']; // 企画書15.2a の表の順（キーは 11.7 の案）

// 堅実で安いの安定度の上乗せ（T-617 の2回目。11.7 (u3)）。ほかの持ち味は 0
function thriftyAdd(trait) {
  return trait === 'thrifty' ? c.traits.find((t) => t.key === 'thrifty').effect.stability : 0;
}

// 持ち味の効き目をなくした config（効き目の式は effect に項目がなければ何もしない。乱数の引く数と順は同じ）
function noEffects(cf) {
  for (const t of cf.singer.traits) t.effect = {};
}

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}

// tools/check.mjs と同じ当て方（NFKC にして、大文字小文字を区別しない）
const FORBIDDEN_RES = FORBIDDEN.flatMap((g) => g.words.map((w) => ({ group: g.group, re: new RegExp(w.pattern, 'iu') })));
const HIDDEN_RE = HIDDEN.words.length ? new RegExp(HIDDEN.words.join('|'), 'u') : null;
function badWords(text) {
  const line = String(text).normalize('NFKC');
  const out = [];
  for (const f of FORBIDDEN_RES) if (f.re.test(line)) out.push(`${f.group}：${line}`);
  if (HIDDEN_RE && HIDDEN_RE.test(line)) out.push(`画面に出さない語：${line}`);
  return out;
}

// 名前の部品で作れる名前（ソロ：姓＋（space）＋名、グループ：patterns）をすべて
function allPartNames() {
  const n = config.names;
  const out = [];
  for (const pool of Object.values(n.solo)) for (const f of pool.family) for (const g of pool.given) out.push(`${f}${g}`, `${f}${n.space}${g}`);
  for (const p of n.group.patterns) for (const h of n.group.head) for (const t of n.group.tail) out.push(p.replace('{h}', h).replace('{t}', t));
  return out;
}

// 1つ目の出せる操作（または sim の AI）で遊ぶ
function playUntil(E, state, stop, { policy, D, steps = 40000 } = {}) {
  let s = state;
  for (let i = 0; i < steps && !stop(s); i += 1) {
    const a = policy ? D.sim.decide(s, policy) : E.actions(s)[0];
    const r = E.apply(s, a);
    assert.ok(!r.events.some((e) => e.type === 'rejected'), `断られた操作 ${JSON.stringify(a)}`);
    s = r.state;
  }
  return s;
}

// ---------------------------------------------------------------------------
// (1) config.singer.stars・traits・faceParts（11.7 (u0)）
// ---------------------------------------------------------------------------

test('(1) stars：16組で、ジャンルの数は roster.perGenre（T-602 で決めた内訳）と同じ。key・名前は重ならない', () => {
  assert.equal(c.stars.length, 16);
  const byGenre = {};
  for (const st of c.stars) byGenre[st.genre] = (byGenre[st.genre] || 0) + 1;
  assert.deepEqual(byGenre, c.roster.perGenre);
  assert.equal(new Set(c.stars.map((st) => st.key)).size, c.stars.length);
  assert.equal(new Set(c.stars.map((st) => st.name)).size, c.stars.length);
});

test('(1) traits：企画書15.2a の8種（表の順）。label・short・text があり、short は traitShortMax 字まで。debutWeight は正の数、effect はオブジェクト', () => {
  assert.deepEqual(c.traits.map((t) => t.key), TRAIT_KEYS);
  assert.deepEqual(c.traits.map((t) => t.label), ['本番で化ける', 'ムラがある', 'お騒がせ', '若者に刺さる', 'お茶の間の顔', '堅実で安い', '大トリの貫禄', '引く手あまた']);
  for (const t of c.traits) {
    assert.ok(t.short && len(t.short) <= c.traitShortMax, `${t.key} short ${t.short}`);
    assert.ok(t.text && len(t.text) > 0, t.key);
    assert.ok(Number.isFinite(t.debutWeight) && t.debutWeight > 0, t.key);
    assert.ok(t.effect && typeof t.effect === 'object' && !Array.isArray(t.effect), t.key);
  }
});

test('(1) stars：持ち味は8種を2組ずつ。格は初出場・常連・大御所が混ざる。出場回数はジャンルの幅の中', () => {
  const byTrait = {};
  for (const st of c.stars) byTrait[st.trait] = (byTrait[st.trait] || 0) + 1;
  assert.deepEqual(byTrait, Object.fromEntries(TRAIT_KEYS.map((k) => [k, 2])));
  const tiers = {};
  for (const st of c.stars) {
    const [lo, hi] = c.genres[st.genre].appearances;
    assert.ok(Number.isInteger(st.appearances) && st.appearances >= lo && st.appearances <= hi, `${st.key} 出場 ${st.appearances}`);
    const t = S.tierOf(st.appearances);
    tiers[t] = (tiers[t] || 0) + 1;
  }
  for (const t of config.tiers) assert.ok(tiers[t.key] >= 2, `${t.label} ${tiers[t.key] || 0}組`);
});

test('(1) stars：数値の出だしは statRange の中の整数。届く世代の形はジャンルの型（reachCenter ± centerJitter、reachWidth × widthRate、peak）の中', () => {
  const r = c.reach;
  const eps = 1e-9;
  for (const st of c.stars) {
    for (const k of STAT_KEYS) {
      const [lo, hi] = c.statRange[k];
      assert.ok(Number.isInteger(st[k]) && st[k] >= lo && st[k] <= hi, `${st.key} ${k}`);
    }
    const g = c.genres[st.genre];
    assert.ok(Math.abs(st.reach.center - g.reachCenter) <= r.centerJitter + eps, `${st.key} center ${st.reach.center}`);
    assert.ok(st.reach.width >= g.reachWidth * r.widthRate[0] - eps && st.reach.width <= g.reachWidth * r.widthRate[1] + eps, `${st.key} width`);
    assert.ok(st.reach.peak >= r.peak[0] && st.reach.peak <= r.peak[1], `${st.key} peak`);
  }
});

test('(1) stars：名前と持ち味が数値で読める（堅実で安いの安定度は顔ぶれの中ほどより上、本番で化けるの歌唱力は顔ぶれでいちばん低くない）', () => {
  const stab = c.stars.map((st) => st.stability).sort((a, b) => a - b);
  const median = (stab[7] + stab[8]) / 2;
  for (const st of c.stars.filter((x) => x.trait === 'thrifty')) assert.ok(st.stability > median, `${st.name} 安定度 ${st.stability}`);
  const minSkill = Math.min(...c.stars.map((st) => st.skill));
  for (const st of c.stars.filter((x) => x.trait === 'clutch')) assert.ok(st.skill > minSkill, `${st.name} 歌唱力 ${st.skill}`);
});

test('(1) stars：顔の番号の組は16組でどれも違い、どの番号も faceParts の数の中の整数', () => {
  assert.deepEqual(Object.keys(c.faceParts), FACE_KEYS);
  const keys = new Set();
  for (const st of c.stars) {
    assert.deepEqual(Object.keys(st.face), FACE_KEYS, st.key);
    for (const k of FACE_KEYS) assert.ok(Number.isInteger(st.face[k]) && st.face[k] >= 0 && st.face[k] < c.faceParts[k], `${st.key} ${k}`);
    keys.add(FACE_KEYS.map((k) => st.face[k]).join(','));
  }
  assert.equal(keys.size, c.stars.length);
});

test('(1)(2) 名前と紹介の一文：架空（禁止語・画面に出さない語に当たらない）。名前は部品で作れない（新人の名前と重ならない）、部品で作れるいちばん長い名前より長くない。一文は blurbMax 字まで', () => {
  const parts = allPartNames();
  const longest = Math.max(...parts.map(len));
  const partSet = new Set(parts);
  const problems = [];
  for (const st of c.stars) {
    problems.push(...badWords(st.name), ...badWords(st.blurb));
    assert.ok(!partSet.has(st.name), `${st.name} は部品で作れる`);
    assert.ok(len(st.name) <= longest, `${st.name}（${len(st.name)}字）が ${longest}字より長い`);
    assert.ok(st.blurb && len(st.blurb) <= c.blurbMax, `${st.name} の一文 ${len(st.blurb)}字`);
  }
  for (const t of c.traits) problems.push(...badWords(t.label), ...badWords(t.short), ...badWords(t.text));
  assert.deepEqual(problems, []);
});

// H-061 (1)：名物歌手の一文は格を言わない（格は出場回数で年ごとに変わるので、固定の文に書くとずれる）。
// 格の語＝config.tiers の label・blurbs.tier・blurbs.plain（新人のひな形で格の代わりに使う語）と、格を言う一般の語。
// 新人の一文（ひな形）はかならず blurbs.tier の語を含むので、格の語のない名物歌手の一文はひな形の文と取り違えない。
// ジャンルが読み取れるように、一文は blurbs.genre のそのジャンルの言い方を含む
const TIER_LIKE_WORDS = ['新人', 'ベテラン', '若手', '大物', 'デビュー', '初登場', '今年', '昨年', '来年', '今季']; // 格を言う一般の語（テストの期待）。T-619（宿題 H-061 (3)）：年が進むとずれる語（今年・昨年・来年・今季）も足した
test('(1) 名物歌手の一文：格の語（初出場・常連・大御所など）を含まず、そのジャンルの言い方を含む。16組の文はどれも違い、新人のひな形の文と重ならない（H-061）', () => {
  const b = c.blurbs;
  const tierWords = [...new Set([...config.tiers.map((t) => t.label), ...Object.values(b.tier), ...Object.values(b.plain), ...TIER_LIKE_WORDS])];
  assert.ok(tierWords.includes('初出場') && tierWords.includes('常連') && tierWords.includes('大御所'));
  const bad = [];
  for (const st of c.stars) {
    for (const w of tierWords) if (st.blurb.includes(w)) bad.push(`${st.name}「${st.blurb}」に「${w}」`);
    if (!st.blurb.includes(b.genre[st.genre])) bad.push(`${st.name}「${st.blurb}」にジャンルの言い方「${b.genre[st.genre]}」がない`);
  }
  assert.deepEqual(bad, []);
  assert.equal(new Set(c.stars.map((st) => st.blurb)).size, c.stars.length, '16組の一文はどれも違う');
  // 新人のひな形の文はかならず格の語を含む（ひな形の main と withLow が {tier} を持つ）
  assert.ok(b.main.includes('{tier}') && b.withLow.includes('{tier}'));
});

// ---------------------------------------------------------------------------
// (2) 最初の顔ぶれ（createRoster。11.7 (u1)）
// ---------------------------------------------------------------------------

test('(2) 最初の顔ぶれ：seed 1〜300 のどれでも stars の並び（id sg1〜sg16）。名前・ジャンル・出場回数・名物歌手の印・持ち味・顔・届く世代は stars どおり、数値は starJitter の幅の中、相場は feeAt の式', () => {
  const j = c.starJitter;
  const seenDiff = { popularity: false, skill: false, buzz: false, stability: false };
  for (let seed = 1; seed <= 300; seed += 1) {
    const s = U.create({ seed });
    assert.equal(s.singers.length, c.stars.length);
    assert.equal(s.nextSingerId, c.stars.length + 1);
    s.singers.forEach((x, i) => {
      const st = c.stars[i];
      const label = `seed ${seed} ${st.name}`;
      assert.equal(x.id, S.idOf(i + 1), label);
      assert.equal(x.name, st.name, label);
      assert.equal(x.genre, st.genre, label);
      assert.equal(x.appearances, st.appearances, label);
      assert.equal(x.star, st.key, label);
      assert.equal(x.trait, st.trait, label);
      assert.deepEqual(plain(x.face), st.face, label);
      // T-617 の2回目：届く世代に効く持ち味（若者に刺さる・お茶の間の顔）は reach に入れる（traitReach。11.7 (u3)）
      assert.deepEqual(plain(x.reach), plain(S.traitReach(S.reachCurve(st.reach.center, st.reach.width, st.reach.peak), st.trait)), label);
      for (const k of STAT_KEYS) {
        const [lo, hi] = c.statRange[k];
        const cl = (v) => Math.min(hi, Math.max(lo, v));
        // T-617 の2回目：堅実で安いは、揺らしたあとの安定度に ＋ effect.stability（applyBirthTrait）
        const add = k === 'stability' ? thriftyAdd(st.trait) : 0;
        const want = [cl(cl(st[k] - j[k]) + add), cl(cl(st[k] + j[k]) + add)];
        assert.ok(Number.isInteger(x[k]) && x[k] >= want[0] && x[k] <= want[1], `${label} ${k} ${x[k]}`);
        if (x[k] !== cl(st[k] + add)) seenDiff[k] = true;
      }
      assert.equal(x.fee, S.feeAt(x.popularity, x.buzz, S.tierOf(x.appearances), x.feeJitter, x.trait), label);
      assert.ok(Math.abs(x.feeJitter) <= c.fee.spread, label);
    });
  }
  assert.deepEqual(seenDiff, { popularity: true, skill: true, buzz: true, stability: true }, '数値は少し揺れる');
});

test('(2) 乱数を引く順：名物歌手ごとに 人気 → 歌唱力 → 話題性 → 安定度の揺れ（between）→ ギャラのぶれ（float）、そのあと相性（makeRelations）。名前の流れの種は引かない', () => {
  for (const seed of [1, 2, 3, 77, 12345]) {
    const rng = Dopa.rng.create(seed);
    const roster = S.createRoster(rng);
    const r2 = Dopa.rng.create(seed);
    const j = c.starJitter;
    const list = c.stars.map((st, i) => {
      const x = { id: S.idOf(i + 1), name: st.name, genre: st.genre, appearances: st.appearances };
      x.popularity = Math.min(c.statRange.popularity[1], Math.max(c.statRange.popularity[0], st.popularity + r2.between(-j.popularity, j.popularity)));
      x.skill = Math.min(c.statRange.skill[1], Math.max(c.statRange.skill[0], st.skill + r2.between(-j.skill, j.skill)));
      x.buzz = Math.min(c.statRange.buzz[1], Math.max(c.statRange.buzz[0], st.buzz + r2.between(-j.buzz, j.buzz)));
      x.stability = Math.min(c.statRange.stability[1], Math.max(c.statRange.stability[0], st.stability + r2.between(-j.stability, j.stability)));
      // T-617 の2回目：堅実で安いの安定度の上乗せ（乱数を引かない）
      x.stability = Math.min(c.statRange.stability[1], Math.max(c.statRange.stability[0], x.stability + thriftyAdd(st.trait)));
      x.feeJitter = r2.float(-c.fee.spread, c.fee.spread);
      return x;
    });
    roster.singers.forEach((x, i) => {
      for (const k of [...STAT_KEYS, 'feeJitter']) assert.equal(x[k], list[i][k], `seed ${seed} ${x.id} ${k}`);
    });
    const relations = S.makeRelations(r2, roster.singers, []);
    assert.deepEqual(plain(roster.relations), plain(relations), `seed ${seed} 相性`);
    assert.equal(rng.save(), r2.save(), `seed ${seed} 乱数の続き`);
  }
});

test('(2) 最初の顔ぶれ：相性は抽選のまま（シードで変わる）。同じシードなら同じ顔ぶれ', () => {
  const rel = new Set();
  for (let seed = 1; seed <= 40; seed += 1) rel.add(JSON.stringify(U.create({ seed }).relations));
  assert.ok(rel.size > 30, `相性の組み合わせ ${rel.size}/40`);
  assert.deepEqual(plain(U.create({ seed: 9 })), plain(U.create({ seed: 9 })));
  assert.deepEqual(plain(loadEngine().engine.create({ seed: 9 })), plain(U.create({ seed: 9 })));
});

test('(2) longNames（見本の --name long）：名物歌手の名前もいまどおり長くなり、名前のほかは同じ', () => {
  for (const seed of [1, 4]) {
    const a = plain(U.create({ seed }));
    const b = plain(U.create({ seed, longNames: true }));
    b.singers.forEach((x, i) => {
      assert.ok(len(x.name) >= len(a.singers[i].name), `${a.singers[i].name} → ${x.name}`);
      x.name = a.singers[i].name;
    });
    assert.deepEqual(b, a);
  }
});

// ---------------------------------------------------------------------------
// (3) 新人（デビュー）の持ち味と顔（11.7）
// ---------------------------------------------------------------------------

// T-703：声がけなしの年で回す（noBooking。AI の声がけの決め方が入る（T-703 の2回目）まで、おすすめのままでは2年目の終わりにほぼ更迭され、新人が足りない。足場だけ）
test('(3) 新人：star は null、持ち味は8種のどれか、顔は faceOf(id, genre)（乱数を引かない・同じ id なら同じ顔）。名前は名物歌手の名前と重ならない（seed 1〜60、5年目の始めまで）', () => {
  const starNames = new Set(c.stars.map((st) => st.name));
  const traits = {};
  let debuts = 0;
  const NB = engineWith(noBooking);
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = NB.engine.create({ seed });
    for (let i = 0; i < 80000 && s.phase !== 'ending' && s.year <= 5; i += 1) {
      const r = NB.engine.apply(s, NB.sim.decide(s, seed % 2 ? 'balanced' : 'popular'));
      const started = r.events.find((e) => e.type === 'yearStarted');
      const deb = r.events.find((e) => e.type === 'debuted');
      s = r.state;
      if (!started) continue;
      for (const id of deb ? deb.singerIds : []) {
        const x = s.singers.find((y) => y.id === id);
        assert.equal(x.star, null, id);
        assert.ok(TRAIT_KEYS.includes(x.trait), `${id} ${x.trait}`);
        assert.deepEqual(plain(x.face), plain(S.faceOf(x.id, x.genre)), id);
        assert.ok(!starNames.has(x.name), `${x.name} は名物歌手の名前`);
        traits[x.trait] = (traits[x.trait] || 0) + 1;
        debuts += 1;
      }
      // 年の始めには、どの歌手も持ち味と顔を持つ
      for (const x of s.singers) {
        assert.ok(TRAIT_KEYS.includes(x.trait), `seed ${seed} ${x.id}`);
        for (const k of FACE_KEYS) assert.ok(Number.isInteger(x.face[k]) && x.face[k] >= 0 && x.face[k] < c.faceParts[k], `seed ${seed} ${x.id} ${k}`);
        assert.ok(x.star === null || c.stars.some((st) => st.key === x.star), `seed ${seed} ${x.id}`);
      }
    }
  }
  assert.ok(debuts > 100, `デビュー ${debuts}人`);
  assert.deepEqual(Object.keys(traits).sort(), TRAIT_KEYS.slice().sort(), '8種がどれも出る');
  const max = Math.max(...Object.values(traits));
  assert.ok(max / debuts < 0.25, `持ち味が1種類に偏らない（いちばん多い ${max}/${debuts}）`);
});

test('(3) faceOf・traitOfId：乱数を引かず、同じ引数なら同じ値。番号は faceParts の中、持ち味は8種のどれか。散らばる', () => {
  const faces = new Set();
  const traits = {};
  for (let n = 1; n <= 400; n += 1) {
    const id = S.idOf(n);
    for (const g of config.genres) {
      const f = S.faceOf(id, g.key);
      assert.deepEqual(plain(f), plain(S.faceOf(id, g.key)));
      for (const k of FACE_KEYS) assert.ok(Number.isInteger(f[k]) && f[k] >= 0 && f[k] < c.faceParts[k]);
      faces.add(FACE_KEYS.map((k) => f[k]).join(','));
    }
    const t = S.traitOfId(id);
    assert.equal(t, S.traitOfId(id));
    assert.ok(TRAIT_KEYS.includes(t));
    traits[t] = (traits[t] || 0) + 1;
  }
  assert.ok(faces.size > 1000, `顔の組 ${faces.size}`);
  for (const k of TRAIT_KEYS) assert.ok(traits[k] >= 25, `${k} ${traits[k] || 0}/400`);
});

// T-617 の2回目：持ち味の生まれの効き目（届く世代・堅実で安いの安定度と相場）で新人の数値が持ち味しだいで変わるので、
// 引く順を見るこのテストは、効き目をなくした2つのエンジン（noEffects）で比べる（見ていること＝名前の流れで名前のあとに引く、は同じ）
test('(3) 新人の持ち味は名前の流れで名前のあとに引く：debutWeight を変えても、名前・数値・顔・相性・乱数の続きは同じで、持ち味だけが変わりうる（年をまたぐ。効き目なしの config で）', () => {
  const NE = engineWith(noEffects);
  const U = NE.engine;
  const ONE = engineWith((cf) => {
    noEffects(cf);
    for (const t of cf.singer.traits) t.debutWeight = t.key === 'closer' ? 1 : 0;
  });
  let differ = 0;
  for (const seed of [2, 3, 5]) {
    let s = playUntil(U, U.create({ seed }), (x) => x.phase === 'result');
    const x = plain(s);
    if (x.judged.verdict === 'fired') {
      x.judged.verdict = 'warned';
      x.missStreak = 1;
    }
    const a = U.apply(x, { type: 'nextYear' });
    const b = ONE.engine.apply(plain(x), { type: 'nextYear' });
    assert.equal(a.state.rng, b.state.rng, `seed ${seed}`);
    const deb = a.events.find((e) => e.type === 'debuted');
    const debuted = deb ? deb.singerIds : [];
    assert.ok(debuted.length > 0, `seed ${seed} デビューあり`);
    const strip = (st) => plain(st.singers).map((y) => Object.assign(y, { trait: null }));
    assert.deepEqual(strip(a.state), strip(b.state), `seed ${seed}`);
    assert.deepEqual(plain(a.state.relations), plain(b.state.relations), `seed ${seed}`);
    for (const id of debuted) {
      assert.equal(b.state.singers.find((y) => y.id === id).trait, 'closer');
      if (a.state.singers.find((y) => y.id === id).trait !== 'closer') differ += 1;
    }
    // 名物歌手の持ち味は重みに関係なく固定
    for (const y of b.state.singers.filter((z) => z.star)) assert.equal(y.trait, c.stars.find((st) => st.key === y.star).trait);
  }
  assert.ok(differ > 0, '重みで持ち味が変わる');
});

// ---------------------------------------------------------------------------
// (4) 保存（6E4。11.7「保存」・8.1節）
// ---------------------------------------------------------------------------

// D のエンジンで、sim の AI で year 年目の年の始めまで遊んだ run から、持ち味・顔・名物歌手の印を消す（M5 の形の保存）
function m5ShapeRun(D, seed, year) {
  let s = D.engine.create({ seed });
  s = playUntil(D.engine, s, (x) => (x.year === year && x.phase === 'year' && x.day === 0) || x.phase === 'ending', { policy: 'balanced', D });
  if (s.phase === 'ending') return null;
  const run = D.save.toRun(s);
  for (const x of run.singers) {
    delete x.star;
    delete x.trait;
    delete x.face;
  }
  return run;
}

test('(4) 保存：M5 の形の保存（顔ぶれ24組の M5 の値・16組の T-602 の値の2通り）を resume すると、全員に持ち味と顔が id から埋まり（star は null）、乱数を引かず、1年遊べる。版 v は 1 のまま', () => {
  const M5 = engineWith(m5Values); // 顔ぶれ24組・出場12組、名物歌手なし
  const T602 = engineWith((cf) => {
    cf.singer.stars = []; // T-602 のあと・T-617 の前：顔ぶれ16組の抽選
  });
  let checked = 0;
  for (const [name, D, size] of [['24組', M5, 24], ['16組', T602, 16]]) {
    for (let seed = 1; seed <= 8; seed += 1) {
      const run = m5ShapeRun(D, seed, 2);
      if (!run) continue;
      assert.ok(run.singers.length >= size - 4, `${name} seed ${seed}：顔ぶれ ${run.singers.length}`);
      assert.ok(run.singers.every((x) => !('trait' in x) && !('face' in x) && !('star' in x)));
      const text = Dopa.save.serialize({ best: null, run });
      const parsed = Dopa.save.parse(text);
      assert.equal(parsed.broken, false);
      const before = JSON.stringify(parsed.run);
      const t = Dopa.save.resume(parsed.run);
      assert.ok(t, `${name} seed ${seed}：読める`);
      assert.equal(JSON.stringify(parsed.run), before, 'resume は渡した run を書き換えない');
      assert.equal(t.v, 1);
      assert.equal(t.rng, run.rng, 'resume は乱数を引かない');
      for (const x of t.singers) {
        assert.equal(x.star, null, x.id);
        assert.equal(x.trait, S.traitOfId(x.id), x.id);
        assert.deepEqual(plain(x.face), plain(S.faceOf(x.id, x.genre)), x.id);
      }
      // 同じ run は何度読んでも同じ
      assert.deepEqual(plain(Dopa.save.resume(parsed.run)), plain(t));
      // 1年遊ぶ（次の年の始めか終わりまで。断られる操作がない）。デビューした新人も持ち味と顔を持つ
      const end = playUntil(U, t, (x) => x.year === 3 || x.phase === 'ending', { policy: 'balanced', D: Dopa });
      for (const x of end.singers) assert.ok(TRAIT_KEYS.includes(x.trait) && x.face && 'star' in x, `${name} seed ${seed} ${x.id}`);
      checked += 1;
    }
  }
  assert.ok(checked >= 10, `続けて遊んだ保存 ${checked}`);
});

test('(4) 保存：いまの形の保存（名物歌手・持ち味・顔のある歌手）は resume で何も変わらない。持ち味が知らないキーでも、ある値は書き換えない', () => {
  let s = U.create({ seed: 4 });
  const run = Dopa.save.toRun(s);
  assert.deepEqual(plain(Dopa.save.resume(run)), plain(run));
  s = playUntil(U, s, (x) => x.year === 2 || x.phase === 'ending', { policy: 'balanced', D: Dopa });
  if (s.year === 2) {
    const run2 = Dopa.save.toRun(s);
    assert.deepEqual(plain(Dopa.save.resume(run2)), plain(run2));
  }
  const odd = plain(run);
  odd.singers[0].trait = 'unknownTrait';
  const t = Dopa.save.resume(odd);
  assert.ok(t);
  assert.equal(t.singers[0].trait, 'unknownTrait');
});
