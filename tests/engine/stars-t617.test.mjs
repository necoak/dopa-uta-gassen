// 名物歌手（T-617。企画書15.2a、D-067、docs/api.md 11.7）と、1年目の顔ぶれ（T-805。企画書17.7）。
// T-805（docs/api.md 13節）で、持ち味は特殊能力（gacha.abilities）に置きかわり、名物歌手に珍しさが付き、1年目は名物歌手16組＋抽選の35組になった。
// 能力の効き目・珍しさの表・何年も回したときの人数は lineup-t805.test.mjs
// (1) config：stars 16組（能力は8つを2組ずつ。格が混ざる。顔の組が重ならない。字の上限）
// (2) 1年目の顔ぶれ：どのシードでも sg1〜sg16 が stars どおりで、数値は揺れの幅の中。残りは抽選。乱数を引く順
// (3) 新人：能力は名前の流れから（名前と本流の乱数を変えない）。顔は id とジャンルから（同じ id なら同じ顔）。star は null
// (4) 保存：いまの形の保存は何も変わらない

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { FORBIDDEN, HIDDEN } from '../../tools/check-words.mjs';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { playYears } = require('../helpers/play-years.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const S = Dopa.singers;
const config = structuredClone(Dopa.config);
const c = config.singer;
const plain = (v) => JSON.parse(JSON.stringify(v));
const len = (t) => Array.from(String(t)).length;
const STAT_KEYS = ['popularity', 'skill', 'buzz', 'stability'];
const FACE_KEYS = ['hair', 'hairColor', 'eyes', 'mouth', 'extra'];
const ABILITY_KEYS = ['closer', 'clutch', 'erratic', 'scandal', 'youth', 'broad', 'planner', 'soughtAfter']; // docs/api.md 13.3 の8つ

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

// 1つ目の出せる操作で遊ぶ
function playUntil(E, state, stop, steps = 40000) {
  let s = state;
  for (let i = 0; i < steps && !stop(s); i += 1) {
    const a = E.actions(s)[0];
    const r = E.apply(s, a);
    assert.ok(!r.events.some((e) => e.type === 'rejected'), `断られた操作 ${JSON.stringify(a)}`);
    s = r.state;
  }
  return s;
}

// ---------------------------------------------------------------------------
// (1) config.singer.stars・faceParts（11.7 (u0)）
// ---------------------------------------------------------------------------

test('(1) stars：16組で、ジャンルの数は roster.perGenre に収まり、どのジャンルにも抽選の歌手がいる。key・名前は重ならない', () => {
  assert.equal(c.stars.length, 16);
  for (const g of config.genres) assert.ok(c.stars.filter((st) => st.genre === g.key).length < c.roster.perGenre[g.key], g.key);
  assert.equal(new Set(c.stars.map((st) => st.key)).size, c.stars.length);
  assert.equal(new Set(c.stars.map((st) => st.name)).size, c.stars.length);
});

test('(1) stars：能力は8つを2組ずつ。格は初出場・常連・大御所が混ざる。出場回数はジャンルの幅の中', () => {
  const byAbility = {};
  for (const st of c.stars) byAbility[st.ability] = (byAbility[st.ability] || 0) + 1;
  assert.deepEqual(byAbility, Object.fromEntries(ABILITY_KEYS.map((k) => [k, 2])));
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
// (2) 1年目の顔ぶれ（createRoster。11.7 (u1)。T-805 から、名物歌手のあとに抽選の歌手）
// ---------------------------------------------------------------------------

test('(2) 1年目の顔ぶれ：seed 1〜300 のどれでも、はじめの16組は stars の並び（id sg1〜sg16）。名前・ジャンル・出場回数・名物歌手の印・能力・顔・届く世代は stars どおり、数値は starJitter の幅の中', () => {
  const j = c.starJitter;
  const seenDiff = { popularity: false, skill: false, buzz: false, stability: false };
  for (let seed = 1; seed <= 300; seed += 1) {
    const s = U.create({ seed });
    const size = Object.values(c.roster.perGenre).reduce((a, n) => a + n, 0);
    assert.equal(s.singers.length, size);
    assert.equal(s.nextSingerId, size + 1);
    for (const g of config.genres) assert.equal(s.singers.filter((x) => x.genre === g.key).length, c.roster.perGenre[g.key], `seed ${seed} ${g.key}`);
    assert.equal(new Set(s.singers.map((x) => x.name)).size, size, `seed ${seed} 同じ名前がない`);
    for (const x of s.singers.slice(c.stars.length)) {
      assert.equal(x.star, null);
      assert.ok(ABILITY_KEYS.includes(x.ability), `seed ${seed} ${x.id}`);
    }
    s.singers.slice(0, c.stars.length).forEach((x, i) => {
      const st = c.stars[i];
      const label = `seed ${seed} ${st.name}`;
      assert.equal(x.id, S.idOf(i + 1), label);
      assert.equal(x.name, st.name, label);
      assert.equal(x.genre, st.genre, label);
      assert.equal(x.appearances, st.appearances, label);
      assert.equal(x.star, st.key, label);
      assert.equal(x.ability, st.ability, label);
      assert.deepEqual(plain(x.face), st.face, label);
      assert.deepEqual(plain(x.reach), plain(S.reachCurve(st.reach.center, st.reach.width, st.reach.peak)), label);
      for (const k of STAT_KEYS) {
        const [lo, hi] = c.statRange[k];
        const cl = (v) => Math.min(hi, Math.max(lo, v));
        const want = [cl(st[k] - j[k]), cl(st[k] + j[k])];
        assert.ok(Number.isInteger(x[k]) && x[k] >= want[0] && x[k] <= want[1], `${label} ${k} ${x[k]}`);
        if (x[k] !== cl(st[k])) seenDiff[k] = true;
      }
    });
  }
  assert.deepEqual(seenDiff, { popularity: true, skill: true, buzz: true, stability: true }, '数値は少し揺れる');
});

test('(2) 乱数を引く順：名物歌手ごとに 人気 → 歌唱力 → 話題性 → 安定度の揺れ（between）→ 使わない1つ（next）。そのあと、名前の流れの種 → 残りのジャンルの枠を混ぜる → 抽選の歌手ごとに createSinger → 相性（makeRelations）。名前の流れでは、全員の名前のあとに能力', () => {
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
      r2.next(); // T-802b：前はギャラのぶれ。ほかの数値を変えないように、引くだけ引く
      return x;
    });
    roster.singers.slice(0, list.length).forEach((x, i) => {
      for (const k of STAT_KEYS) assert.equal(x[k], list[i][k], `seed ${seed} ${x.id} ${k}`);
    });
    const names = Dopa.rng.create(r2.int(Dopa.rng.SEED_SPACE));
    const slots = config.genres.flatMap((g) => Array(c.roster.perGenre[g.key] - c.stars.filter((st) => st.genre === g.key).length).fill(g.key));
    const drawn = r2.shuffle(slots).map((genre, i) => S.createSinger(r2, { id: S.idOf(list.length + i + 1), genre }));
    const taken = Object.fromEntries(c.stars.map((st) => [st.name, true]));
    for (const x of drawn) taken[(x.name = S.drawName(names, x.genre, taken))] = true;
    for (const x of drawn) x.ability = S.drawAbility(names);
    assert.deepEqual(plain(roster.singers.slice(list.length)), plain(drawn), `seed ${seed} 抽選の歌手`);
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
// (3) 新人（デビュー）の能力と顔（11.7・13.3）
// ---------------------------------------------------------------------------

test('(3) 新人：star は null、能力は8つのどれか（使えるのは R になってから）、顔は faceOf(id, genre)（乱数を引かない・同じ id なら同じ顔）。名前は名物歌手の名前と重ならない（seed 1〜60、5年目の始めまで）', () => {
  const starNames = new Set(c.stars.map((st) => st.name));
  const abilities = {};
  let debuts = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    playYears(U, seed, 5, { onNextYear: (before, r) => {
      const deb = r.events.find((e) => e.type === 'debuted');
      const s = r.state;
      for (const id of deb ? deb.singerIds : []) {
        const x = s.singers.find((y) => y.id === id);
        assert.equal(x.star, null, id);
        assert.ok(ABILITY_KEYS.includes(x.ability), `${id} ${x.ability}`);
        assert.equal(S.abilityOf(x), null, `${id} は初出場なので、まだ使えない`);
        assert.deepEqual(plain(x.face), plain(S.faceOf(x.id, x.genre)), id);
        assert.ok(!starNames.has(x.name), `${x.name} は名物歌手の名前`);
        abilities[x.ability] = (abilities[x.ability] || 0) + 1;
        debuts += 1;
      }
      // 年の始めには、どの歌手も能力と顔を持つ
      for (const x of s.singers) {
        assert.ok(ABILITY_KEYS.includes(x.ability), `seed ${seed} ${x.id}`);
        for (const k of FACE_KEYS) assert.ok(Number.isInteger(x.face[k]) && x.face[k] >= 0 && x.face[k] < c.faceParts[k], `seed ${seed} ${x.id} ${k}`);
        assert.ok(x.star === null || c.stars.some((st) => st.key === x.star), `seed ${seed} ${x.id}`);
      }
    } });
  }
  assert.ok(debuts > 100, `デビュー ${debuts}人`);
  assert.deepEqual(Object.keys(abilities).sort(), ABILITY_KEYS.slice().sort(), '8つがどれも出る');
  const max = Math.max(...Object.values(abilities));
  assert.ok(max / debuts < 0.25, `能力が1種類に偏らない（いちばん多い ${max}/${debuts}）`);
});

test('(3) faceOf：乱数を引かず、同じ引数なら同じ値。番号は faceParts の中。散らばる', () => {
  const faces = new Set();
  for (let n = 1; n <= 400; n += 1) {
    const id = S.idOf(n);
    for (const g of config.genres) {
      const f = S.faceOf(id, g.key);
      assert.deepEqual(plain(f), plain(S.faceOf(id, g.key)));
      for (const k of FACE_KEYS) assert.ok(Number.isInteger(f[k]) && f[k] >= 0 && f[k] < c.faceParts[k]);
      faces.add(FACE_KEYS.map((k) => f[k]).join(','));
    }
  }
  assert.ok(faces.size > 1000, `顔の組 ${faces.size}`);
});

test('(3) 新人の能力は名前の流れで名前のあとに引く：能力の一覧を変えても、名前・数値・顔・相性・乱数の続きは同じで、能力だけが変わる（年をまたぐ）', () => {
  const ONE = engineWith((cf) => (cf.gacha.abilities = cf.gacha.abilities.filter((a) => a.key === 'closer')));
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
    const strip = (st) => plain(st.singers).map((y) => Object.assign(y, { ability: null }));
    assert.deepEqual(strip(a.state), strip(b.state), `seed ${seed}`);
    assert.deepEqual(plain(a.state.relations), plain(b.state.relations), `seed ${seed}`);
    for (const id of debuted) {
      assert.equal(b.state.singers.find((y) => y.id === id).ability, 'closer');
      if (a.state.singers.find((y) => y.id === id).ability !== 'closer') differ += 1;
    }
    // 名物歌手の能力は固定
    for (const y of b.state.singers.filter((z) => z.star)) assert.equal(y.ability, c.stars.find((st) => st.key === y.star).ability);
  }
  assert.ok(differ > 0, '一覧で能力が変わる');
});

// ---------------------------------------------------------------------------
// (4) 保存（6E4。11.7「保存」・8.1節）
// ---------------------------------------------------------------------------

test('(4) 保存：いまの形の保存（名物歌手・能力・顔のある歌手）は resume で何も変わらない。能力が知らないキーでも、ある値は書き換えない', () => {
  let s = U.create({ seed: 4 });
  const run = Dopa.save.toRun(s);
  assert.deepEqual(plain(Dopa.save.resume(run)), plain(run));
  s = playUntil(U, s, (x) => x.year === 2 || x.phase === 'ending');
  assert.equal(s.year, 2);
  const run2 = Dopa.save.toRun(s);
  assert.deepEqual(plain(Dopa.save.resume(run2)), plain(run2));
  const odd = plain(run);
  odd.singers[0].ability = 'unknownAbility';
  const t = Dopa.save.resume(odd);
  assert.ok(t);
  assert.equal(t.singers[0].ability, 'unknownAbility');
});
