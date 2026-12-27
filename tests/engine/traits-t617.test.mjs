// 持ち味の効き目（T-617 の2回目。企画書15.2a の「持ち味」の表、D-067、docs/api.md 11.7 (u3)、docs/backlog.md「T-617 の完了条件」の2回目の 2・3）。
// M8 の T-802b で、ギャラ・打診・発表に効く分と、「安い歌手に替える」の決まり（D-069 (1)）の項目は仕組みごと消した。
// 持ち味ごとに、持ち味だけが違う同じ歌手（trait を null にした写し）と比べ、向きが名前どおりかを確率・値で見る（乱数の結果では比べない）。
// 大きさは PM の目安（持ち味のない同じ歌手の 1.1倍以上か、2ポイント以上の差）が見える大きさか、も見る（効き目を 0 にしていない）。
//   本番で化ける clutch      ：show.gradeProbs の名演・伝説の名演の和が大きい（失敗は小さい）
//   ムラがある erratic       ：show.gradeProbs の失敗も伝説の名演も大きい
//   お騒がせ scandal         ：trouble.lightWeight（軽いトラブルが誰に起きるかの重み）が大きい。週刊誌の報道の上がり幅が大きい
//   若者に刺さる youth       ：作った reach の 10代・20代が大きい（ほかの世代は同じ）
//   お茶の間の顔 broad       ：作った reach のいちばん小さい世代が大きい。reachLabel の幅が広いか同じ
//   堅実で安い thrifty       ：stabilityAnchor と生まれの安定度が高い
//   大トリの貫禄 closer      ：トリ・大トリでだけ名演以上が大きい。ほかの出番では同じ
//   引く手あまた soughtAfter ：いまは効き目がない（T-805 で付ける）

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const S = Dopa.singers;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const effectOf = (key) => config.singer.traits.find((t) => t.key === key).effect;
const byKey = (probs) => Object.fromEntries(probs.map((p) => [p.key, p.prob]));
const near = (a, b) => Math.abs(a - b) < 1e-9;
// PM の目安：持ち味のある値 a が、持ち味のない値 b の 1.1倍以上か、2ポイント（確率は 0.02、数値は 2）以上の差
const visible = (a, b, point) => a >= b * 1.1 || a - b >= point;

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
const QUIET = engineWith((c) => {
  c.trouble.light.prob = 0;
});

// 1つ目の操作で phase まで進める（QUIET のエンジン）
function toPhase(phase, seed, E = QUIET.engine) {
  let s = E.create({ seed });
  for (let i = 0; i < 40000 && s.phase !== phase; i += 1) s = E.apply(s, E.actions(s)[0]).state;
  assert.equal(s.phase, phase, `seed ${seed}`);
  return plain(s);
}

// 持ち味だけを変えた写し
const withTrait = (singer, trait) => Object.assign(plain(singer), { trait });

// ---------------------------------------------------------------------------
// 効き目の大きさは config から読み、0 にしていない（docs/backlog.md「T-617 の完了条件」(a)）
// ---------------------------------------------------------------------------

test('効き目の大きさ：引く手あまたのほかの7種は config.singer.traits[].effect にあり、効かない値（0・1）にしていない', () => {
  assert.ok(effectOf('clutch').value > 0);
  assert.ok(effectOf('erratic').rate > 1);
  assert.ok(effectOf('scandal').weight > 1 && effectOf('scandal').buzz > 0);
  assert.ok(effectOf('youth').add > 0);
  assert.deepEqual(effectOf('youth').gens, ['g10', 'g20'], '10代・20代（企画書15.2a）');
  assert.ok(effectOf('broad').floor > config.singer.reach.floor);
  assert.ok(effectOf('thrifty').stability > 0);
  assert.ok(effectOf('closer').value > 0);
  assert.deepEqual(effectOf('soughtAfter'), {}, '引く手あまたの効き目は T-805 で付ける');
});

test('持ち味のない歌手・知らないキーは効き目なし（effectOf が null。gradeProbs・lightWeight・stabilityAnchor・traitReach が持ち味なしと同じ）', () => {
  const s = toPhase('show', 3);
  const base = s.singers.find((x) => x.id === s.order[0]);
  for (const t of [null, undefined, 'unknownTrait', 42]) {
    const x = withTrait(base, t);
    for (const k of config.singer.traits.map((y) => y.key)) assert.equal(S.effectOf(x, k), null, `${t} ${k}`);
    assert.deepEqual(plain(Dopa.show.gradeProbs(s, x)), plain(Dopa.show.gradeProbs(s, withTrait(base, null))));
    assert.equal(Dopa.trouble.lightWeight(x), 1);
    assert.equal(Dopa.trouble.tabloidBonus(x), 0);
    assert.deepEqual(plain(S.traitReach(base.reach, t)), plain(base.reach));
  }
  assert.equal(S.stabilityAnchor(50, 'regular', 'unknownTrait'), S.stabilityAnchor(50, 'regular'));
});

// ---------------------------------------------------------------------------
// 本番の出来（show.gradeProbs）：本番で化ける・ムラがある・大トリの貫禄
// ---------------------------------------------------------------------------

test('本番で化ける：どの歌唱力でも、名演・伝説の名演の確率の和が大きく、失敗が小さい。合計1。目安の大きさが見える', () => {
  const s = toPhase('show', 21);
  const noTheme = Object.assign(plain(s), { choices: Object.assign(plain(s.choices), { theme: null }) });
  const base = s.singers.find((x) => x.id === s.order[0]);
  for (let skill = config.singer.statRange.skill[0]; skill <= config.singer.statRange.skill[1]; skill += 5) {
    const a = byKey(Dopa.show.gradeProbs(noTheme, Object.assign(withTrait(base, 'clutch'), { skill })));
    const b = byKey(Dopa.show.gradeProbs(noTheme, Object.assign(withTrait(base, null), { skill })));
    assert.ok(near(Object.values(a).reduce((x, y) => x + y, 0), 1));
    assert.ok(a.great + a.legend > b.great + b.legend, `skill ${skill}`);
    assert.ok(a.flop < b.flop, `skill ${skill}`);
    assert.ok(near(a.flop, b.flop * (1 - effectOf('clutch').value)), '失敗は × (1 − value)');
    if (skill === config.show.grade.skillMid) assert.ok(visible(a.great + a.legend, b.great + b.legend, 0.02), `目安：${a.great + a.legend} / ${b.great + b.legend}`);
  }
});

test('ムラがある：失敗も伝説の名演も確率が大きい（失敗と伝説の名演は × rate、あいだの出来は同じ比で縮む）。合計1。目安の大きさが見える', () => {
  const s = toPhase('show', 21);
  const base = s.singers.find((x) => x.id === s.order[0]);
  const rate = effectOf('erratic').rate;
  for (let skill = config.singer.statRange.skill[0]; skill <= config.singer.statRange.skill[1]; skill += 5) {
    const a = byKey(Dopa.show.gradeProbs(s, Object.assign(withTrait(base, 'erratic'), { skill })));
    const b = byKey(Dopa.show.gradeProbs(s, Object.assign(withTrait(base, null), { skill })));
    assert.ok(near(Object.values(a).reduce((x, y) => x + y, 0), 1));
    assert.ok(a.flop > b.flop && a.legend > b.legend, `skill ${skill}`);
    assert.ok(near(a.flop, b.flop * rate) && near(a.legend, b.legend * rate), `skill ${skill}`);
    assert.ok(near(a.normal / a.good, b.normal / b.good), 'あいだの出来は同じ比');
    assert.ok(visible(a.flop, b.flop, 0.02) && visible(a.legend, b.legend, 0.02), `目安 skill ${skill}`);
  }
});

test('大トリの貫禄：トリ・大トリの出番でだけ名演以上が大きい（目安が見える）。ほかの出番では持ち味なしと同じ', () => {
  const s = toPhase('show', 21);
  const n = s.order.length;
  const tori = Dopa.show.toriIndex(n);
  const ootori = Dopa.show.ootoriIndex(n);
  for (let i = 0; i < n; i += 1) {
    // i 番目の歌手を、持ち味だけ変えて比べる（曲順の位置は state.order のまま）
    const id = s.order[i];
    const base = s.singers.find((x) => x.id === id);
    const a = byKey(Dopa.show.gradeProbs(s, withTrait(base, 'closer')));
    const b = byKey(Dopa.show.gradeProbs(s, withTrait(base, null)));
    if (i === tori || i === ootori) {
      assert.ok(a.great + a.legend > b.great + b.legend, `${i} 番目（トリ・大トリ）`);
      assert.ok(a.flop < b.flop);
      assert.ok(visible(a.great + a.legend, b.great + b.legend, 0.02), `目安 ${i} 番目`);
    } else {
      assert.deepEqual(a, b, `${i} 番目（トリ・大トリでない）は同じ`);
    }
  }
  // 曲順にいない歌手（曲順の前）も効かない
  const out = Object.assign(withTrait(s.singers[0], 'closer'), { id: 'nobody' });
  assert.deepEqual(byKey(Dopa.show.gradeProbs(s, out)), byKey(Dopa.show.gradeProbs(s, Object.assign(withTrait(s.singers[0], null), { id: 'nobody' }))));
});

test('本番：perform の出来は gradeProbs（持ち味つき）で引く。本番で化けるの歌手は、多数の乱数で名演以上の割合が持ち味なしより高い', () => {
  const s = toPhase('show', 5);
  const id = s.order[0];
  const count = (trait) => {
    let hi = 0;
    const N = 3000;
    for (let k = 1; k <= N; k += 1) {
      const x = plain(s);
      x.singers.find((y) => y.id === id).trait = trait;
      x.rng = (k * 2654435761) >>> 0;
      const e = QUIET.engine.apply(x, { type: 'perform' }).events.find((y) => y.type === 'performed');
      if (e.grade === 'great' || e.grade === 'legend') hi += 1;
    }
    return hi / N;
  };
  const a = count('clutch');
  const b = count(null);
  assert.ok(a > b, `名演以上 化ける ${a} / なし ${b}`);
});

// ---------------------------------------------------------------------------
// 軽いトラブル（trouble.rollLight）：お騒がせ
// ---------------------------------------------------------------------------

test('お騒がせ：軽いトラブルが誰に起きるかの重みが大きい（× weight）。週刊誌の報道の上がり幅に ＋ buzz', () => {
  const s = toPhase('show', 7);
  const base = s.singers[0];
  const e = effectOf('scandal');
  assert.equal(Dopa.trouble.lightWeight(withTrait(base, 'scandal')), e.weight);
  assert.equal(Dopa.trouble.lightWeight(withTrait(base, null)), 1);
  assert.ok(visible(e.weight, 1, 2));
  assert.equal(Dopa.trouble.tabloidBonus(withTrait(base, 'scandal')), e.buzz);
  assert.ok(e.buzz >= 2, '目安：2ポイント以上');
});

test('お騒がせ：rollLight を多数の乱数で回すと、お騒がせの出場者に起きる割合が重みの割合（weight ÷（weight ＋ 人数 − 1））の近く。報道の上がりは幅 ＋ buzz', () => {
  const E = engineWith((c) => {
    c.trouble.light.prob = 1;
  });
  const s = toPhase('show', 9);
  // 出場者の1人目だけをお騒がせ、ほかを持ち味なしにする
  const castIds = s.cast.map((x) => x.id);
  const target = castIds[0];
  for (const x of s.singers) x.trait = x.id === target ? 'scandal' : null;
  for (const x of s.singers) x.buzz = 50;
  const w = effectOf('scandal').weight;
  const want = w / (w + castIds.length - 1);
  let hit = 0;
  let tabloid = 0;
  const N = 4000;
  for (let k = 1; k <= N; k += 1) {
    const x = plain(s);
    const rng = E.rng.create((k * 2654435761) >>> 0);
    const r = E.trouble.rollLight(x, rng, 100);
    const who = x.singers.find((y) => r.item.text.startsWith(y.name));
    if (who.id === target) {
      hit += 1;
      if (who.buzz !== 50) {
        tabloid += 1;
        const d = who.buzz - 50;
        assert.ok(d >= config.trouble.lightBuzzDelta[0] + effectOf('scandal').buzz && d <= config.trouble.lightBuzzDelta[1] + effectOf('scandal').buzz, `上がり ${d}`);
      }
    }
  }
  const sd = Math.sqrt((want * (1 - want)) / N);
  assert.ok(Math.abs(hit / N - want) < 4 * sd, `お騒がせに起きた割合 ${hit / N}（目安 ${want}）`);
  assert.ok(tabloid > 0);
});

// ---------------------------------------------------------------------------
// 歌手を作るとき：若者に刺さる・お茶の間の顔・堅実で安い（applyBirthTrait）
// ---------------------------------------------------------------------------

test('若者に刺さる：作った reach の 10代・20代が大きく（＋ add。1 まで）、ほかの世代は同じ。目安が見える', () => {
  const add = effectOf('youth').add;
  for (const g of config.singer.genres ? Object.keys(config.singer.genres) : []) {
    const gc = config.singer.genres[g];
    const reach = S.reachCurve(gc.reachCenter, gc.reachWidth, 0.85);
    const a = S.traitReach(reach, 'youth');
    for (let i = 0; i < reach.length; i += 1) {
      if (i <= 1) {
        assert.ok(a[i] > reach[i] || reach[i] === 1, `${g} ${i}`);
        assert.ok(near(a[i], Math.min(1, Math.round((reach[i] + add) * 100) / 100)), `${g} ${i}`);
        assert.ok(visible(a[i], reach[i], 0.02) || reach[i] >= 0.98, `目安 ${g} ${i}`);
      } else assert.equal(a[i], reach[i], `${g} ${i}`);
    }
  }
});

test('お茶の間の顔：作った reach のいちばん小さい世代が大きい（いちばん強い世代の × floor 以上）。いちばん強い世代は同じ。reachLabel の幅は広いか同じ', () => {
  const floor = effectOf('broad').floor;
  const gens = config.generations;
  const width = (label) => {
    const parts = label.split('〜');
    const idx = (l) => gens.findIndex((x) => x.label === l);
    return parts.length === 1 ? 1 : idx(parts[1]) - idx(parts[0]) + 1;
  };
  for (const g of Object.keys(config.singer.genres)) {
    const gc = config.singer.genres[g];
    const reach = S.reachCurve(gc.reachCenter, gc.reachWidth, 0.85);
    const a = S.traitReach(reach, 'broad');
    const max = Math.max(...reach);
    assert.equal(Math.max(...a), max, g);
    assert.ok(Math.min(...a) > Math.min(...reach), g);
    assert.ok(Math.min(...a) >= Math.round(max * floor * 100) / 100 - 1e-9, g);
    for (let i = 0; i < reach.length; i += 1) assert.ok(a[i] >= reach[i]);
    assert.ok(width(S.reachLabel(a)) >= width(S.reachLabel(reach)), `${g}：${S.reachLabel(reach)} → ${S.reachLabel(a)}`);
    assert.ok(visible(Math.min(...a), Math.min(...reach), 0.02), `目安 ${g}`);
  }
});

test('堅実で安い：年をまたいで戻る先（stabilityAnchor）と生まれの安定度が高い（＋ stability。目安が見える）', () => {
  const e = effectOf('thrifty');
  for (const tier of config.tiers.map((t) => t.key)) assert.equal(S.stabilityAnchor(50, tier, 'thrifty'), S.stabilityAnchor(50, tier, null) + e.stability);
  // 生まれ：同じ歌手で、持ち味だけを変えて applyBirthTrait
  const raw = { id: 'sg99', name: 'x', genre: 'kayo', appearances: 3, popularity: 60, skill: 60, buzz: 50, stability: 55, reach: S.reachCurve(4.8, 1.1, 0.9), star: null, face: null };
  const a = S.applyBirthTrait(Object.assign(plain(raw), { trait: 'thrifty' }));
  const b = S.applyBirthTrait(Object.assign(plain(raw), { trait: null }));
  assert.equal(a.stability, b.stability + e.stability);
  assert.ok(visible(a.stability, b.stability, 2));
});

test('生まれの効き目は、名物歌手（createStar）・新人（デビュー）の両方に入る：同じ歌手で持ち味だけを変えると、名前どおりの値だけが変わる', () => {
  const star = config.singer.stars[0];
  for (const trait of ['youth', 'broad', 'thrifty']) {
    const a = S.createStar(Dopa.rng.create(5), Object.assign(plain(star), { trait }), 'sg1');
    const b = S.createStar(Dopa.rng.create(5), Object.assign(plain(star), { trait: 'clutch' }), 'sg1');
    assert.deepEqual(plain(a.reach), plain(S.traitReach(b.reach, trait)), trait);
    if (trait === 'thrifty') assert.ok(a.stability > b.stability);
    else assert.equal(a.stability, b.stability);
  }
  // 新人：同じ年の終わりの state から、本物の config と効き目なしの config（noEffects）で nextYear すると、乱数の引く数と順は同じなので
  // デビューした歌手の生まれの数値と持ち味は同じで、本物のほうにだけ持ち味の生まれの効き目が入っている（reach は traitReach、
  // 堅実で安いは安定度 ＋ stability）
  const NE = engineWith((c) => {
    for (const t of c.singer.traits) t.effect = {};
  });
  let seen = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    let s = U.create({ seed });
    for (let i = 0; i < 40000 && s.phase !== 'result'; i += 1) s = U.apply(s, U.actions(s)[0]).state;
    const x = plain(s);
    if (x.judged.verdict === 'fired') {
      x.judged.verdict = 'warned';
      x.missStreak = 1;
    }
    const a = U.apply(plain(x), { type: 'nextYear' });
    const b = NE.engine.apply(plain(x), { type: 'nextYear' });
    assert.equal(a.state.rng, b.state.rng, `seed ${seed}`);
    const deb = a.events.find((e) => e.type === 'debuted');
    for (const id of deb ? deb.singerIds : []) {
      const y = a.state.singers.find((z) => z.id === id);
      const z = b.state.singers.find((w) => w.id === id);
      assert.equal(y.trait, z.trait, id);
      assert.deepEqual(plain(y.reach), plain(S.traitReach(z.reach, y.trait)), id);
      assert.equal(y.stability, Math.min(config.singer.statRange.stability[1], z.stability + (y.trait === 'thrifty' ? effectOf('thrifty').stability : 0)), id);
      for (const k of ['name', 'genre', 'popularity', 'skill', 'buzz']) assert.equal(y[k], z[k], `${id} ${k}`);
      seen += 1;
    }
  }
  assert.ok(seen > 5, `デビュー ${seen}人`);
});
