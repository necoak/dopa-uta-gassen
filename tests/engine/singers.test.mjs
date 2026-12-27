// 歌手の生成（T-102。企画書3節・10節、docs/api.md 7節の singer）のテスト。
// 期待する向き（演歌は上の世代、旬の人ほど安定度が低い、など）は企画書から写し、幅と人数は config から読む
// （config の値は仮で M1 のあいだ動くので、値そのものではなく「config の幅の中か」を見る）。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { FORBIDDEN, HIDDEN } from '../../tools/check-words.mjs';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const S = Dopa.singers;
const config = structuredClone(Dopa.config);
const c = config.singer;

// T-617（企画書15.2a）：最初の顔ぶれは名物歌手（config.singer.stars。固定）になった。抽選の歌手の作り方（createSinger・名前の抽選・相性）は
// 途中でデビューする新人がそのまま使うので、このファイルの「多数のシードの顔ぶれ」は、名物歌手のない config（stars を空にしたエンジン LOT。
// T-616 までの抽選の顔ぶれ）で作って見る。名物歌手の顔ぶれは tests/engine/stars-t617.test.mjs
const LOT = loadEngine();
LOT.config.singer.stars = [];
const SEEDS = 400; // 多数のシードで見るときの数
const seeds = Array.from({ length: SEEDS }, (_, i) => i + 1);
const rosters = seeds.map((seed) => LOT.singers.fromSeed(seed));

// vm の中で作られた値を、このテストの世界の素の値に写す（deepStrictEqual のため）
const plain = (v) => JSON.parse(JSON.stringify(v));

const GENERATION_KEYS = ['g10', 'g20', 'g30', 'g40', 'g50', 'g60', 'g70']; // docs/api.md 3節
const GENRE_KEYS = ['enka', 'kayo', 'y90', 'y00', 'y10', 'y20', 'now']; // docs/api.md 3節（並びは古い順）

// ---------------------------------------------------------------------------
// 完了条件1：顔ぶれの形と人数（docs/api.md 7節の singer）
// ---------------------------------------------------------------------------

test('歌手：顔ぶれの人数は config のジャンルごとの数の合計で、打診でそろえる perTeam × 2 組（T-602 から8組、前は12組）より多い', () => {
  const size = Object.values(c.roster.perGenre).reduce((a, n) => a + n, 0);
  assert.ok(size > config.cast.perTeam * 2, `顔ぶれ ${size} 組`);
  for (const r of rosters) {
    assert.equal(r.singers.length, size);
    const byGenre = {};
    for (const s of r.singers) byGenre[s.genre] = (byGenre[s.genre] || 0) + 1;
    assert.deepEqual(byGenre, Object.fromEntries(Object.entries(c.roster.perGenre).filter(([, n]) => n > 0)));
  }
});

test('歌手：どのジャンルにも1組以上いる（7ジャンル。docs/api.md 3節）', () => {
  assert.deepEqual(Object.keys(c.roster.perGenre), GENRE_KEYS);
  for (const k of GENRE_KEYS) assert.ok(c.roster.perGenre[k] >= 1, k);
});

test('歌手：id は重ならず、次のデビューの番号（nextId）は顔ぶれのあと', () => {
  for (const r of rosters) {
    const ids = r.singers.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(r.nextId, r.singers.length + 1);
    assert.ok(!ids.includes(S.idOf(r.nextId)));
  }
});

test('歌手：view は docs/api.md 7節の singer の項目をすべて持つ', () => {
  const keys = [
    'id', 'name', 'genre', 'genreLabel', 'tier', 'tierLabel', 'appearances',
    'popularity', 'skill', 'buzz', 'stability', 'fee', 'ranks', 'reach', 'reachLabel',
    'relations', 'farewellHint', 'cast', 'team',
    'dropped', // T-204（(v1)。docs/api.md 7節「view の書き足し（T-204）」）
    'tune', // T-401（(n1)。docs/api.md 7節「view の書き足し（M4）」）
    'genreShort', 'genreCard', 'rank', 'blurb', 'themeFit', // T-603（docs/api.md 11.2 (q1)〜(q4)。企画書15.2・15.5）
    'booked', // T-703（docs/api.md 12.2 (v3)。企画書16.2）：今年声をかけた枠のキー
    'nominatedBy', // T-707（docs/api.md 11.5 (t3)。企画書15.6）：契約したスポンサーの指名の歌手なら、そのスポンサーの id
    'surged', // T-704（企画書16.4。D-079）：今年急上昇した（今年の話題）
    'hit', // T-716（docs/api.md 12.9。企画書16.8）：出演交渉のスロットの当たり { tier, boost } | null
    'suspended', // T-706（企画書16.5。docs/api.md 12.4 (x1)）：今年、活動自粛になった
    'retiring', 'lastStage', 'retireAway', // T-705（docs/api.md 12.4 (x3)。企画書16.5）：引退を宣言した・ラストステージになる・ほかの場で最後を迎える
    'star', 'trait', 'face', // T-603（docs/api.md 11.7 (u2)。企画書15.2a）
  ];
  const r = rosters[0];
  for (const s of r.singers) {
    const v = plain(S.view(s, r.relations));
    assert.deepEqual(Object.keys(v).sort(), keys.slice().sort());
    assert.equal(v.genreLabel, config.genres.find((g) => g.key === s.genre).label);
    assert.equal(v.tierLabel, config.tiers.find((t) => t.key === v.tier).label);
    assert.equal(v.cast, false);
    assert.equal(v.team, null);
    assert.equal(v.farewellHint, false);
    assert.equal(v.dropped, false);
  }
  const v = plain(S.view(r.singers[0], r.relations, { cast: true, team: 'gin', farewellHint: true }));
  assert.equal(v.cast, true);
  assert.equal(v.team, 'gin');
  assert.equal(v.farewellHint, true);
  assert.equal(v.dropped, false);
  assert.equal(plain(S.view(r.singers[0], r.relations, { dropped: true })).dropped, true);
});

test('歌手：格は出場回数から決まる（config.tiers の境目）', () => {
  const seen = new Set();
  for (const r of rosters) {
    for (const s of r.singers) {
      const tier = S.tierOf(s.appearances);
      let expected = config.tiers[0].key;
      for (const t of config.tiers) if (s.appearances >= t.minAppearances) expected = t.key;
      assert.equal(tier, expected);
      assert.equal(S.view(s, []).tier, tier);
      seen.add(tier);
    }
  }
  assert.deepEqual([...seen].sort(), config.tiers.map((t) => t.key).sort(), '初出場・常連・大御所がどれも出る');
});

test('歌手：初出場は話題性が高く、大御所は人気と歌唱力と安定度が高い傾向（企画書3節）', () => {
  const sum = {};
  for (const r of rosters) {
    for (const s of r.singers) {
      const t = S.tierOf(s.appearances);
      const a = (sum[t] = sum[t] || { n: 0, popularity: 0, skill: 0, buzz: 0, stability: 0 });
      a.n += 1;
      for (const k of ['popularity', 'skill', 'buzz', 'stability']) a[k] += s[k];
    }
  }
  const avg = (t, k) => sum[t][k] / sum[t].n;
  assert.ok(avg('rookie', 'buzz') > avg('veteran', 'buzz'));
  for (const k of ['popularity', 'skill', 'stability']) assert.ok(avg('veteran', k) > avg('rookie', k), k);
});

// ---------------------------------------------------------------------------
// 完了条件6：数値は config の幅の中
// ---------------------------------------------------------------------------

test('歌手：人気・歌唱力・話題性・安定度は config の幅の中の整数', () => {
  for (const r of rosters) {
    for (const s of r.singers) {
      for (const k of ['popularity', 'skill', 'buzz', 'stability']) {
        const [lo, hi] = c.statRange[k];
        assert.ok(Number.isInteger(s[k]) && s[k] >= lo && s[k] <= hi, `${s.id} ${k}=${s[k]}`);
      }
    }
  }
});

test('歌手：ギャラの相場は config の幅の中で、刻み（decimals）にそろっている', () => {
  const step = Math.pow(10, c.fee.decimals);
  for (const r of rosters) {
    for (const s of r.singers) {
      assert.ok(s.fee >= c.fee.range[0] && s.fee <= c.fee.range[1], `${s.id} fee=${s.fee}`);
      assert.ok(Math.abs(s.fee * step - Math.round(s.fee * step)) < 1e-9, `${s.id} fee=${s.fee}`);
    }
  }
});

test('歌手：出場回数は 0 以上の整数で、ジャンルの幅の中', () => {
  for (const r of rosters) {
    for (const s of r.singers) {
      const [lo, hi] = c.genres[s.genre].appearances;
      assert.ok(Number.isInteger(s.appearances) && s.appearances >= lo && s.appearances <= hi, `${s.id} ${s.appearances}`);
    }
  }
});

test('歌手：届く世代は7つ（g10〜g70）で、どれも 0〜1', () => {
  assert.deepEqual(config.generations.map((g) => g.key), GENERATION_KEYS);
  for (const r of rosters) {
    for (const s of r.singers) {
      assert.equal(s.reach.length, GENERATION_KEYS.length);
      for (const x of s.reach) assert.ok(Number.isFinite(x) && x >= 0 && x <= 1, `${s.id} reach ${s.reach}`);
      assert.ok(Math.max(...s.reach) > 0);
    }
  }
});

test('歌手：ランク（Q3 の案）は G〜S で、数値の大きいほど上', () => {
  const order = ['G', 'F', 'E', 'D', 'C', 'B', 'A', 'S'];
  assert.deepEqual(c.ranks.map((x) => x.rank), order.slice().reverse());
  let last = -1;
  for (let v = 0; v <= 100; v += 1) {
    const at = order.indexOf(S.rankOf(v));
    assert.ok(at >= last, `${v}`);
    last = at;
  }
  const v = plain(S.view(rosters[0].singers[0], []));
  for (const k of ['popularity', 'skill', 'buzz', 'stability']) assert.equal(v.ranks[k], S.rankOf(v[k]));
});

// ---------------------------------------------------------------------------
// 完了条件2：届く世代はジャンルの傾向に沿う
// ---------------------------------------------------------------------------

test('H-007 (1)：config.singer.ranks は S〜G の8段が切れ目なく並び、min は上から降順、いちばん下は数値の幅の下限以下', () => {
  assert.deepEqual(c.ranks.map((r) => r.rank), ['S', 'A', 'B', 'C', 'D', 'E', 'F', 'G']);
  for (let i = 1; i < c.ranks.length; i += 1) assert.ok(c.ranks[i].min < c.ranks[i - 1].min, `${c.ranks[i - 1].rank} > ${c.ranks[i].rank}`);
  const lowest = c.ranks[c.ranks.length - 1].min;
  for (const k of ['popularity', 'skill', 'buzz', 'stability']) assert.ok(lowest <= c.statRange[k][0], `${k} の下限にもランクがある`);
  // 幅の中のどの値にも、ちょうど1つのランク（上から見て最初に min 以上）が付く
  for (let v = 0; v <= 100; v += 1) {
    const want = c.ranks.find((r) => v >= r.min).rank;
    assert.equal(S.rankOf(v), want, `値 ${v}`);
  }
});

test('H-007 (1)：view の reach は歌手の reach の写しで、配列を共有しない（view を書き換えても歌手は変わらない）', () => {
  const r = rosters[1];
  const s = r.singers[0];
  const before = plain(s.reach);
  const v1 = S.view(s, r.relations);
  const v2 = S.view(s, r.relations);
  assert.notEqual(v1.reach, s.reach, '歌手の配列そのものではない');
  assert.notEqual(v1.reach, v2.reach, 'view ごとに別の配列');
  v1.reach[0] = 99;
  v1.reach.push(5);
  assert.deepEqual(plain(s.reach), before);
  assert.deepEqual(plain(v2.reach), before);
});

test('H-007 (1)：名前の流れの種は Dopa.rng.SEED_SPACE（32bit の整数の数）から引く', () => {
  assert.equal(Dopa.rng.SEED_SPACE, 2 ** 32);
});

test('歌手：届く世代の重心は、演歌 > 歌謡曲 > 90年代 > 2000年代 > 2010年代 > 2020年代 > 今年（企画書3節）', () => {
  const acc = {};
  for (const r of rosters) {
    for (const s of r.singers) {
      const w = s.reach.reduce((a, x) => a + x, 0);
      const center = s.reach.reduce((a, x, i) => a + x * i, 0) / w;
      const a = (acc[s.genre] = acc[s.genre] || { sum: 0, n: 0 });
      a.sum += center;
      a.n += 1;
    }
  }
  const centers = GENRE_KEYS.map((k) => acc[k].sum / acc[k].n);
  for (let i = 1; i < centers.length; i += 1) {
    assert.ok(centers[i] < centers[i - 1], `${GENRE_KEYS[i]}（${centers[i].toFixed(2)}）が ${GENRE_KEYS[i - 1]}（${centers[i - 1].toFixed(2)}）より若くない`);
  }
  // 演歌は 50代より上、今年は 30代より下に重心がある
  assert.ok(centers[0] > GENERATION_KEYS.indexOf('g50'));
  assert.ok(centers[centers.length - 1] < GENERATION_KEYS.indexOf('g30'));
});

// ---------------------------------------------------------------------------
// 完了条件3：旬の人（勢いが高い）ほど安定度が低い
// ---------------------------------------------------------------------------

test('歌手：話題性（勢い）と安定度は負の相関（企画書3節：旬の人ほど低い）', () => {
  const xs = [];
  const ys = [];
  for (const r of rosters) for (const s of r.singers) { xs.push(s.buzz); ys.push(s.stability); }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < xs.length; i += 1) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  const corr = sxy / Math.sqrt(sxx * syy);
  assert.ok(corr < -0.3, `相関 ${corr.toFixed(3)}`);
  // 勢いの上位4分の1は、下位4分の1より安定度の平均が低い
  const pairs = xs.map((x, i) => [x, ys[i]]).sort((a, b) => a[0] - b[0]);
  const q = Math.floor(pairs.length / 4);
  const low = mean(pairs.slice(0, q).map((p) => p[1]));
  const high = mean(pairs.slice(-q).map((p) => p[1]));
  assert.ok(high < low, `勢いの上位 ${high.toFixed(1)}、下位 ${low.toFixed(1)}`);
});

// ---------------------------------------------------------------------------
// 完了条件4：名前（架空の部品・同じシードで同じ・重ならない）
// ---------------------------------------------------------------------------

test('歌手：同じシードなら同じ顔ぶれ（名前・数値・相性・乱数の続き）', () => {
  for (const seed of [1, 2, 'abc', 123456789]) {
    assert.deepEqual(plain(S.fromSeed(seed)), plain(S.fromSeed(seed)));
  }
  // 別のエンジンの読み込み（別のコンテキスト）でも同じ
  const other = loadEngine();
  assert.deepEqual(plain(other.singers.fromSeed(7)), plain(S.fromSeed(7)));
});

test('歌手：違うシードなら違う顔ぶれ', () => {
  const keys = new Set(rosters.map((r) => JSON.stringify(r.singers)));
  assert.equal(keys.size, rosters.length);
  const nameSets = new Set(rosters.map((r) => r.singers.map((s) => s.name).join('/')));
  assert.equal(nameSets.size, rosters.length);
});

test('歌手：createRoster は渡した rng を進め、fromSeed の rng はその続き（state に入れられる整数）', () => {
  const rng = Dopa.rng.create(5);
  const roster = S.createRoster(rng);
  const viaSeed = S.fromSeed(5);
  assert.deepEqual(plain(roster.singers), plain(viaSeed.singers));
  assert.equal(rng.save(), viaSeed.rng);
  assert.ok(Number.isInteger(viaSeed.rng) && viaSeed.rng >= 0);
  assert.deepEqual(JSON.parse(JSON.stringify(viaSeed)), plain(viaSeed), 'JSON で往復できる');
});

test('歌手：1つの顔ぶれの中で名前が重ならない', () => {
  for (const r of rosters) {
    const ns = r.singers.map((s) => s.name);
    assert.equal(new Set(ns).size, ns.length, ns.join('、'));
  }
});

// 名前の部品から作れる形（ソロ：姓＋（space）＋名、グループ：patterns）
function isBuiltFromParts(name) {
  const n = config.names;
  for (const pool of Object.values(n.solo)) {
    for (const f of pool.family) {
      for (const g of pool.given) if (name === `${f}${g}` || name === `${f}${n.space}${g}`) return true;
    }
  }
  for (const p of n.group.patterns) {
    for (const h of n.group.head) for (const t of n.group.tail) if (name === p.replace('{h}', h).replace('{t}', t)) return true;
  }
  return false;
}

test('歌手：名前は config の架空の部品の組み合わせ', () => {
  for (const r of rosters) for (const s of r.singers) assert.ok(isBuiltFromParts(s.name), s.name);
});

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

test('歌手：多数のシードで、生成した名前と相性の理由が禁止語・画面に出さない語に当たらない', () => {
  const problems = [];
  const seen = new Set();
  for (let seed = 1; seed <= 3000; seed += 1) {
    const r = LOT.singers.fromSeed(seed); // T-617：抽選の顔ぶれ（名物歌手の名前と一文は stars-t617.test.mjs）
    for (const s of r.singers) if (!seen.has(s.name)) { seen.add(s.name); problems.push(...badWords(s.name)); }
    for (const rel of r.relations) problems.push(...badWords(rel.reason));
  }
  assert.deepEqual(problems, []);
  assert.ok(seen.size > 500, `名前の種類 ${seen.size}`);
});

test('歌手：部品から作れる名前は、すべて禁止語・画面に出さない語に当たらない（引き直しの予備も含めて）', () => {
  const n = config.names;
  const problems = [];
  for (const pool of Object.values(n.solo)) {
    for (const f of pool.family) for (const g of pool.given) problems.push(...badWords(`${f}${g}`), ...badWords(`${f}${n.space}${g}`));
  }
  for (const p of n.group.patterns) {
    for (const h of n.group.head) for (const t of n.group.tail) problems.push(...badWords(p.replace('{h}', h).replace('{t}', t)));
  }
  for (const kind of ['like', 'dislike']) for (const reason of c.relations.reasons[kind]) problems.push(...badWords(reason.text));
  for (const k of c.relations.kinds) problems.push(...badWords(k.label));
  assert.deepEqual(problems, []);
});

test('歌手：引き直しで見つからなくても、空いている名前を返す（重ならない）', () => {
  const n = config.names;
  // 演歌（ソロだけ。classic の部品）で、classic のソロの名前を1つ残して全部ふさぐ
  const pool = n.solo[c.genres.enka.namePool];
  assert.equal(c.genres.enka.solo, 1);
  const all = [];
  for (const f of pool.family) for (const g of pool.given) all.push(/^[\u3400-\u9fff]/.test(g) ? `${f}${n.space}${g}` : `${f}${g}`);
  const taken = Object.fromEntries(all.map((x) => [x, true]));
  const left = all[all.length - 1];
  delete taken[left];
  assert.equal(S.drawName(Dopa.rng.create(1), 'enka', taken), left);
  // 全部ふさいでも、ほかの書き方で重ならない名前を返す
  taken[left] = true;
  const name = S.drawName(Dopa.rng.create(1), 'enka', taken);
  assert.ok(!taken[name], name);
  assert.ok(isBuiltFromParts(name), name);
});

// ---------------------------------------------------------------------------
// 完了条件5：相性
// ---------------------------------------------------------------------------

test('歌手：相性は両方向で同じで、自分との相性はなく、同じ2人に2つ以上ない', () => {
  for (const r of rosters) {
    const ids = new Set(r.singers.map((s) => s.id));
    const pairs = new Set();
    for (const rel of r.relations) {
      assert.ok(ids.has(rel.a) && ids.has(rel.b), '顔ぶれの中の歌手');
      assert.notEqual(rel.a, rel.b, '自分との相性');
      const key = [rel.a, rel.b].sort().join('|');
      assert.ok(!pairs.has(key), `同じ2人 ${key}`);
      pairs.add(key);
    }
    for (const s of r.singers) {
      const mine = plain(S.relationsOf(r.relations, s.id));
      for (const m of mine) {
        assert.notEqual(m.singerId, s.id);
        const back = plain(S.relationsOf(r.relations, m.singerId)).filter((x) => x.singerId === s.id);
        assert.deepEqual(back, [{ singerId: s.id, kind: m.kind, label: m.label }], `${s.id} と ${m.singerId}`);
        assert.deepEqual(plain(S.relationBetween(r.relations, s.id, m.singerId)), plain(S.relationBetween(r.relations, m.singerId, s.id)));
      }
      assert.equal(S.relationBetween(r.relations, s.id, s.id), null);
    }
  }
});

test('歌手：相性の数は config のとおり（仲よし・不仲）で、1人の相性は maxPerSinger まで', () => {
  let full = 0;
  for (const r of rosters) {
    const like = r.relations.filter((x) => x.kind === 'like').length;
    const dislike = r.relations.filter((x) => x.kind === 'dislike').length;
    assert.ok(like <= c.relations.like && dislike <= c.relations.dislike);
    if (like === c.relations.like && dislike === c.relations.dislike) full += 1;
    const count = {};
    for (const rel of r.relations) for (const id of [rel.a, rel.b]) count[id] = (count[id] || 0) + 1;
    for (const n of Object.values(count)) assert.ok(n <= c.relations.maxPerSinger);
  }
  assert.ok(full / rosters.length > 0.95, `数がそろった顔ぶれ ${full}/${rosters.length}`);
});

// 宿題 H-007 (2)：理由の needs は条件のキーの配列（全部に合う2人にだけ付く）。条件の意味は config.singer.relations の頭の注から写す
const GENRE_INDEX = Object.fromEntries(GENRE_KEYS.map((k, i) => [k, i]));
function needHolds(need, a, b) {
  const gap = Math.abs(a.appearances - b.appearances);
  if (need === 'senior') return gap >= c.relations.seniorGap;
  if (need === 'peer') return gap <= c.relations.peerGap;
  if (need === 'sameGenre') return a.genre === b.genre;
  if (need === 'nearGenre') return Math.abs(GENRE_INDEX[a.genre] - GENRE_INDEX[b.genre]) <= c.relations.nearGenreGap;
  if (need === 'longCareer') return Math.min(a.appearances, b.appearances) >= c.relations.longCareer;
  throw new Error(`知らない条件：${need}`);
}

test('歌手：相性の理由は config の文で、理由の条件（先輩と後輩・同期・同じジャンル・近いジャンル・長い経歴）に全部合う2人にだけ付く', () => {
  const byText = {};
  for (const kind of ['like', 'dislike']) for (const reason of c.relations.reasons[kind]) byText[`${kind}|${reason.text}`] = reason;
  const used = new Set();
  for (const r of rosters) {
    const of = Object.fromEntries(r.singers.map((s) => [s.id, s]));
    for (const rel of r.relations) {
      const reason = byText[`${rel.kind}|${rel.reason}`];
      assert.ok(reason, `${rel.kind} の理由にない文：${rel.reason}`);
      used.add(`${rel.kind}|${rel.reason}`);
      const a = of[rel.a];
      const b = of[rel.b];
      assert.ok(Array.isArray(reason.needs), `needs は配列：${rel.reason}`);
      for (const need of reason.needs) assert.ok(needHolds(need, a, b), `${rel.reason}（${need}）：${a.genre}・${a.appearances}回 と ${b.genre}・${b.appearances}回`);
    }
  }
  assert.equal(used.size, Object.keys(byText).length, 'どの理由も使われる');
});

test('H-007 (2)：「師匠と弟子」「同じ年にデビューしたライバル」は離れたジャンル（演歌と J-POP など）に付かず、「昔から不仲」は出場の少ない2人に付かない', () => {
  const find = (kind, text) => c.relations.reasons[kind].find((x) => x.text === text);
  assert.ok(find('like', '師匠と弟子').needs.includes('nearGenre'));
  assert.ok(find('dislike', '同じ年にデビューしたライバル').needs.includes('nearGenre'));
  assert.ok(find('dislike', '昔から不仲のうわさ').needs.includes('longCareer'));
  assert.ok(c.relations.longCareer >= 1, '出場0回どうしは「昔から」にならない');
  // 直接の例：演歌の大御所と J-POP 今年の新人には「師匠と弟子」が付かない。出場0回どうしに「昔から不仲」が付かない
  const enka = { genre: 'enka', appearances: 12 };
  const now = { genre: 'now', appearances: 0 };
  assert.equal(S.fitsReason(find('like', '師匠と弟子').needs, enka, now), false);
  assert.equal(S.fitsReason(find('like', '師匠と弟子').needs, enka, { genre: 'kayo', appearances: 2 }), true);
  assert.equal(S.fitsReason(find('dislike', '昔から不仲のうわさ').needs, { genre: 'y10', appearances: 0 }, { genre: 'y10', appearances: 0 }), false);
  // 多数のシードで、演歌と J-POP（2000年代より新しい）の組に「師匠と弟子」がなく、出場0回の人に「昔から不仲」がない
  for (const r of rosters) {
    const of = Object.fromEntries(r.singers.map((s) => [s.id, s]));
    for (const rel of r.relations) {
      const a = of[rel.a];
      const b = of[rel.b];
      if (rel.reason === '師匠と弟子') assert.ok(Math.abs(GENRE_INDEX[a.genre] - GENRE_INDEX[b.genre]) <= 1, `${a.genre} と ${b.genre}`);
      if (rel.reason === '昔から不仲のうわさ') assert.ok(a.appearances > 0 && b.appearances > 0);
    }
  }
});

test('H-007 (2)：どちらの種類にも、だれにでも付く理由がある（理由がなくて2人を引き直すことがない＝乱数の順が理由の条件で変わらない）', () => {
  for (const kind of ['like', 'dislike']) assert.ok(c.relations.reasons[kind].some((x) => x.needs.length === 0), kind);
});

test('歌手：相性の view の kind は like・dislike で、kinds にラベルがある', () => {
  assert.deepEqual(c.relations.kinds.map((k) => k.key), ['like', 'dislike']);
  for (const k of c.relations.kinds) assert.ok(typeof k.label === 'string' && k.label.length > 0);
  for (const r of rosters.slice(0, 20)) {
    for (const s of r.singers) for (const rel of S.view(s, r.relations).relations) assert.ok(['like', 'dislike'].includes(rel.kind));
  }
});

// ---------------------------------------------------------------------------
// 完了条件6：reachLabel
// ---------------------------------------------------------------------------

test('歌手：reachLabel は「60代〜70代」「10代」の形', () => {
  assert.equal(S.reachLabel([0.03, 0.03, 0.05, 0.1, 0.3, 0.9, 1]), '60代〜70代');
  assert.equal(S.reachLabel([1, 0.7, 0.3, 0.1, 0.05, 0.03, 0.03]), '10代〜20代');
  assert.equal(S.reachLabel([0.03, 0.1, 0.4, 1, 0.4, 0.1, 0.03]), '40代');
  assert.equal(S.reachLabel([0.03, 0.1, 0.7, 1, 0.8, 0.1, 0.03]), '30代〜50代');
  const form = /^(10|20|30|40|50|60|70)代(〜(10|20|30|40|50|60|70)代)?$/;
  for (const r of rosters) {
    for (const s of r.singers) {
      const label = S.reachLabel(s.reach);
      assert.match(label, form);
      const m = label.match(/(\d+)代(?:〜(\d+)代)?/);
      const from = Number(m[1]);
      const to = Number(m[2] || m[1]);
      assert.ok(from < to || (from === to && !m[2]), label);
      // いちばん強い世代は、見せる幅の中にある
      const top = (s.reach.indexOf(Math.max(...s.reach)) + 1) * 10;
      assert.ok(top >= from && top <= to, `${label} の外に山（${top}代）`);
    }
  }
});

// ---------------------------------------------------------------------------
// C6：純粋（view は渡したものを書き換えず、乱数を引かない）・JSON で往復できる
// ---------------------------------------------------------------------------

test('歌手：view は渡した歌手と相性を書き換えない', () => {
  const r = S.fromSeed(11);
  const before = JSON.stringify(r);
  for (const s of r.singers) S.view(s, r.relations, { cast: true, team: 'shu' });
  S.relationsOf(r.relations, r.singers[0].id);
  S.reachLabel(r.singers[0].reach);
  assert.equal(JSON.stringify(r), before);
});

test('歌手：顔ぶれは JSON にできる素の値だけ（関数・undefined がない）', () => {
  for (const r of rosters.slice(0, 50)) {
    const text = JSON.stringify(r);
    assert.deepEqual(JSON.parse(text), plain(r));
    for (const s of r.singers) for (const v of Object.values(s)) assert.notEqual(v, undefined);
  }
});

test('歌手：createSinger に出場回数 0 を渡すと初出場（デビューの形）', () => {
  const rng = Dopa.rng.create(3);
  for (const genre of GENRE_KEYS) {
    const s = S.createSinger(rng, { id: S.idOf(99), genre, name: 'テスト', appearances: 0 });
    assert.equal(s.appearances, 0);
    assert.equal(S.tierOf(0), 'rookie');
    assert.equal(s.genre, genre);
  }
});
