// 持ち味の効き目（T-617 の2回目。企画書15.2a の「持ち味」の表、D-067、docs/api.md 11.7 (u3)、docs/backlog.md「T-617 の完了条件」の2回目の 2・3）と、
// ケチ進行の「安い歌手に替える」で外した歌手が戻らない決まり（D-069 (1)）。
// 持ち味ごとに、持ち味だけが違う同じ歌手（trait を null にした写し）と比べ、向きが名前どおりかを確率・値で見る（乱数の結果では比べない）。
// 大きさは PM の目安（持ち味のない同じ歌手の 1.1倍以上か、2ポイント以上の差）が見える大きさか、も見る（効き目を 0 にしていない）。
//   本番で化ける clutch      ：show.gradeProbs の名演・伝説の名演の和が大きい（失敗は小さい）
//   ムラがある erratic       ：show.gradeProbs の失敗も伝説の名演も大きい
//   お騒がせ scandal         ：trouble.lightWeight（軽いトラブルが誰に起きるかの重み）が大きい。週刊誌の報道の上がり幅が大きい。trouble.risk は同じ
//   若者に刺さる youth       ：作った reach の 10代・20代が大きい（ほかの世代は同じ）
//   お茶の間の顔 broad       ：作った reach のいちばん小さい世代が大きい。reachLabel の幅が広いか同じ
//   堅実で安い thrifty       ：feeAt が安い。stabilityAnchor と生まれの安定度が高い（だから trouble.risk が小さい）
//   大トリの貫禄 closer      ：トリ・大トリでだけ名演以上が大きい。ほかの出番では同じ
//   引く手あまた soughtAfter ：casting.refusal の p が高い（理由の行が出る）。ほかに頼める歌手が残っていないときは 0。announceBuzz の上がりが大きい

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noBooking } = require('../helpers/engine.js');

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
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.trouble.light.prob = 0;
  c.trouble.heavy.dayCap = 0;
  c.trouble.suspension.rate = 0; // T-706：活動自粛も止める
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

test('効き目の大きさ：8種とも config.singer.traits[].effect にあり、効かない値（0・1）にしていない', () => {
  assert.ok(effectOf('clutch').value > 0);
  assert.ok(effectOf('erratic').rate > 1);
  assert.ok(effectOf('scandal').weight > 1 && effectOf('scandal').buzz > 0);
  assert.ok(effectOf('youth').add > 0);
  assert.deepEqual(effectOf('youth').gens, ['g10', 'g20'], '10代・20代（企画書15.2a）');
  assert.ok(effectOf('broad').floor > config.singer.reach.floor);
  assert.ok(effectOf('thrifty').feeRate < 1 && effectOf('thrifty').stability > 0);
  assert.ok(effectOf('closer').value > 0);
  assert.ok(effectOf('soughtAfter').refusal > 0 && effectOf('soughtAfter').buzz > 0);
  assert.ok(effectOf('soughtAfter').bookingRate > 1, 'T-703（企画書16.2「声がけ料が高くなる持ち味」）');
});

test('持ち味のない歌手・知らないキーは効き目なし（effectOf が null。gradeProbs・lightWeight・feeAt・traitReach が持ち味なしと同じ）', () => {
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
  assert.equal(S.feeAt(60, 50, 'regular', 0, 'unknownTrait'), S.feeAt(60, 50, 'regular', 0));
  assert.equal(S.stabilityAnchor(50, 'regular', 'unknownTrait'), S.stabilityAnchor(50, 'regular'));
});

// ---------------------------------------------------------------------------
// 本番の出来（show.gradeProbs）：本番で化ける・ムラがある・大トリの貫禄
// ---------------------------------------------------------------------------

test('本番で化ける：どの歌唱力でも、名演・伝説の名演の確率の和が大きく、失敗が小さい。合計1。目安の大きさが見える。テーマと重ねて効く', () => {
  const s = toPhase('show', 21);
  const noTheme = Object.assign(plain(s), { choices: Object.assign(plain(s.choices), { theme: null }) });
  const base = s.singers.find((x) => x.id === s.order[0]);
  for (let skill = config.singer.statRange.skill[0]; skill <= config.singer.statRange.skill[1]; skill += 5) {
    const a = byKey(Dopa.show.gradeProbs(noTheme, Object.assign(withTrait(base, 'clutch'), { skill })));
    const b = byKey(Dopa.show.gradeProbs(noTheme, Object.assign(withTrait(base, null), { skill })));
    assert.ok(near(Object.values(a).reduce((x, y) => x + y, 0), 1));
    assert.ok(a.great + a.legend > b.great + b.legend, `skill ${skill}`);
    assert.ok(a.flop < b.flop, `skill ${skill}`);
    assert.ok(near(a.flop, b.flop * (1 - effectOf('clutch').value)), 'テーマの effect.grade と同じ形（失敗は × (1 − value)）');
    if (skill === config.show.grade.skillMid) assert.ok(visible(a.great + a.legend, b.great + b.legend, 0.02), `目安：${a.great + a.legend} / ${b.great + b.legend}`);
  }
  // テーマ（effect.grade）に合う歌手は、テーマと持ち味が重ねて効く
  const theme = config.plan.themes.find((t) => t.effect.grade);
  const withTheme = Object.assign(plain(s), { choices: Object.assign(plain(s.choices), { theme: theme.id }) });
  const fit = Object.assign(withTrait(base, 'clutch'), { genre: theme.effect.grade.genres[0] });
  const both = byKey(Dopa.show.gradeProbs(withTheme, fit));
  const only = byKey(Dopa.show.gradeProbs(noTheme, fit));
  assert.ok(both.flop < only.flop && both.legend > only.legend);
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

test('お騒がせ：軽いトラブルが誰に起きるかの重みが大きい（× weight）。週刊誌の報道の上がり幅に ＋ buzz。降板の起きやすさ（trouble.risk）は同じ', () => {
  const s = toPhase('show', 7);
  const base = s.singers[0];
  const e = effectOf('scandal');
  assert.equal(Dopa.trouble.lightWeight(withTrait(base, 'scandal')), e.weight);
  assert.equal(Dopa.trouble.lightWeight(withTrait(base, null)), 1);
  assert.ok(visible(e.weight, 1, 2));
  assert.equal(Dopa.trouble.tabloidBonus(withTrait(base, 'scandal')), e.buzz);
  assert.ok(e.buzz >= 2, '目安：2ポイント以上');
  for (const x of s.singers) assert.equal(Dopa.trouble.risk(withTrait(x, 'scandal')), Dopa.trouble.risk(withTrait(x, null)), x.id);
});

test('お騒がせ：rollLight を多数の乱数で回すと、お騒がせの出場者に起きる割合が重みの割合（weight ÷（weight ＋ 人数 − 1））の近く。報道の上がりは幅 ＋ buzz', () => {
  const E = engineWith((c) => {
    c.news.boom.prob = 0;
    c.news.scandal.prob = 0;
    c.trouble.light.prob = 1;
    c.trouble.heavy.dayCap = 0;
    c.trouble.suspension.rate = 0; // T-706：活動自粛も止める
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

test('堅実で安い：ギャラの相場が安い（× feeRate。目安が見える）。年をまたいで戻る先（stabilityAnchor）と生まれの安定度が高く、だから降板しにくい（trouble.risk が小さいか同じ）', () => {
  const e = effectOf('thrifty');
  let cheaper = 0;
  for (const tier of config.tiers.map((t) => t.key)) {
    for (let pop = 20; pop <= 90; pop += 10) {
      const a = S.feeAt(pop, 50, tier, 0, 'thrifty');
      const b = S.feeAt(pop, 50, tier, 0, null);
      assert.ok(a <= b, `${tier} ${pop}`);
      if (a < b) cheaper += 1;
    }
    assert.equal(S.stabilityAnchor(50, tier, 'thrifty'), S.stabilityAnchor(50, tier, null) + e.stability);
  }
  assert.ok(cheaper > 10, `安くなった ${cheaper}`);
  assert.ok(visible(S.feeAt(60, 50, 'regular', 0, null), S.feeAt(60, 50, 'regular', 0, 'thrifty'), 0.2), '目安（安くなる向きに 1.1倍以上）');
  // 生まれ：同じ歌手で、持ち味だけを変えて applyBirthTrait
  const raw = { id: 'sg99', name: 'x', genre: 'kayo', appearances: 3, popularity: 60, skill: 60, buzz: 50, stability: 55, fee: 0, feeJitter: 0, reach: S.reachCurve(4.8, 1.1, 0.9), star: null, face: null };
  const a = S.applyBirthTrait(Object.assign(plain(raw), { trait: 'thrifty' }));
  const b = S.applyBirthTrait(Object.assign(plain(raw), { trait: null }));
  assert.equal(a.stability, b.stability + e.stability);
  assert.ok(a.fee < b.fee);
  assert.ok(Dopa.trouble.risk(a) <= Dopa.trouble.risk(b));
  assert.ok(visible(a.stability, b.stability, 2));
});

test('生まれの効き目は、名物歌手（createStar）・新人（デビュー）の両方に入る：同じ歌手で持ち味だけを変えると、名前どおりの値だけが変わる', () => {
  const star = config.singer.stars[0];
  for (const trait of ['youth', 'broad', 'thrifty']) {
    const a = S.createStar(Dopa.rng.create(5), Object.assign(plain(star), { trait }), 'sg1');
    const b = S.createStar(Dopa.rng.create(5), Object.assign(plain(star), { trait: 'clutch' }), 'sg1');
    assert.deepEqual(plain(a.reach), plain(S.traitReach(b.reach, trait)), trait);
    if (trait === 'thrifty') {
      assert.ok(a.stability > b.stability && a.fee < b.fee);
    } else {
      assert.equal(a.stability, b.stability);
      assert.equal(a.fee, b.fee);
    }
  }
  // 新人：同じ年の終わりの state から、本物の config と効き目なしの config（noEffects）で nextYear すると、乱数の引く数と順は同じなので
  // デビューした歌手の生まれの数値と持ち味は同じで、本物のほうにだけ持ち味の生まれの効き目が入っている（reach は traitReach、
  // 堅実で安いは安定度 ＋ stability と相場が feeAt（持ち味つき））
  const NE = engineWith((c) => {
    for (const t of c.singer.traits) t.effect = {};
  });
  let seen = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    let s = U.create({ seed });
    for (let i = 0; i < 40000 && s.phase !== 'result'; i += 1) s = U.apply(s, Dopa.sim.decide(s, 'balanced')).state;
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
      assert.equal(y.fee, S.feeAt(y.popularity, y.buzz, S.tierOf(y.appearances), y.feeJitter, y.trait), id);
      for (const k of ['name', 'genre', 'popularity', 'skill', 'buzz', 'feeJitter']) assert.equal(y[k], z[k], `${id} ${k}`);
      seen += 1;
    }
  }
  assert.ok(seen > 5, `デビュー ${seen}人`);
});

// ---------------------------------------------------------------------------
// 打診と発表（casting.refusal・announceBuzz）：引く手あまた
// ---------------------------------------------------------------------------

test('引く手あまた：断られる確率が高い（＋ refusal。理由の行が出る。目安が見える）。ほかに頼める歌手が残っていないときは断らない（8組そろう）', () => {
  const s = toPhase('offer', 4);
  const e = effectOf('soughtAfter');
  let checked = 0;
  for (const x of s.singers.slice(0, 8)) {
    for (const fee of ['low', 'standard', 'high']) {
      const a = Dopa.casting.refusal(s, withTrait(x, 'soughtAfter'), fee);
      const b = Dopa.casting.refusal(s, withTrait(x, null), fee);
      assert.ok(a.p >= b.p, `${x.id} ${fee}`);
      if (b.p > config.offer.refusal.range[0] && b.p + e.refusal <= config.offer.refusal.range[1]) {
        assert.ok(Math.abs(a.p - (b.p + e.refusal)) < 1e-9, `${x.id} ${fee}`);
        assert.ok(visible(a.p, b.p, 0.02), `目安 ${x.id} ${fee}`);
        checked += 1;
      }
      assert.ok(a.reasons.some((r) => r.text === config.offer.texts.soughtAfter && r.delta === e.refusal));
      assert.ok(!b.reasons.some((r) => r.text === config.offer.texts.soughtAfter));
    }
  }
  assert.ok(checked > 10);
  // ほかに頼める歌手が残っていない（slack 0）：断らない
  const t = plain(s);
  const need = Dopa.casting.need();
  // T-703（企画書16.2）：声がけした歌手がもう出場者にいるので、残す8組は出場者を先に数える（前：顔ぶれの先頭の8組）
  const cast = t.cast.map((x) => x.id);
  const keep = cast.concat(t.singers.map((x) => x.id).filter((id) => !cast.includes(id))).slice(0, need);
  t.offers.declined = t.singers.filter((x) => !keep.includes(x.id)).map((x) => x.id);
  assert.equal(Dopa.casting.slack(t), 0);
  for (const id of keep) {
    const r = Dopa.casting.refusal(t, withTrait(t.singers.find((x) => x.id === id), 'soughtAfter'), 'low');
    assert.equal(r.p, 0, id);
  }
});

test('引く手あまた：出場歌手の発表で話題性の上がりが大きい（＋ buzz。目安が見える）。出ない歌手は動かない', () => {
  const s = toPhase('announce', 6);
  const cast = s.cast.map((c) => c.id);
  const make = (trait) => {
    const x = plain(s);
    for (const y of x.singers) {
      y.trait = trait;
      y.buzz = 40;
    }
    Dopa.casting.announceBuzz(x);
    return x;
  };
  const a = make('soughtAfter');
  const b = make(null);
  for (const y of a.singers) {
    const z = b.singers.find((w) => w.id === y.id);
    if (cast.includes(y.id)) {
      assert.equal(y.buzz - z.buzz, effectOf('soughtAfter').buzz, y.id);
      assert.ok(visible(y.buzz, z.buzz, 2));
    } else assert.equal(y.buzz, 40, y.id);
  }
});

// ---------------------------------------------------------------------------
// sim の AI は持ち味を見ない（企画書15.2a。PM の決定）
// ---------------------------------------------------------------------------

test('sim の AI は持ち味を見ない：歌手の持ち味のキーだけを入れかえても（効き目なしの config で）、AI の選ぶ操作は同じ', () => {
  const NE = engineWith((c) => {
    for (const t of c.singer.traits) t.effect = {};
  });
  const keys = config.singer.traits.map((t) => t.key);
  for (const policy of ['balanced', 'popular']) {
    for (const seed of [1, 2]) {
      let s = NE.engine.create({ seed });
      for (let i = 0; i < 4000 && s.phase !== 'result'; i += 1) {
        const other = plain(s);
        for (const x of other.singers) x.trait = keys[(keys.indexOf(x.trait) + 3) % keys.length];
        const a = NE.sim.decide(s, policy);
        assert.deepEqual(plain(NE.sim.decide(other, policy)), plain(a), `${policy} seed ${seed} ${s.phase}`);
        s = NE.engine.apply(s, a).state;
      }
    }
  }
});

// ---------------------------------------------------------------------------
// ケチ進行の「安い歌手に替える」で外した歌手は、その年は戻らない（D-069 (1)）
// ---------------------------------------------------------------------------

// 打診を閉じたあとの state（出場8組）に、使ったお金を大きく足して残りを0より下にする
// T-703：声がけした歌手は「替える」に出ない（企画書16.7）ので、全員を打診で呼んだ年で見る（noBooking）
function deficitState(seed) {
  const s = toPhase('stage', seed, engineWith(noBooking).engine);
  const x = plain(s);
  x.money.spend.push({ key: 'test', id: 'test', label: 'test', value: 30 });
  return x;
}

test('D-069 (1)：替えて外した歌手は、同じケチ進行のほかの「替える」の相手・代役の候補・頼める歌手に戻らない（offers.cutOut）', () => {
  let swaps = 0;
  // T-703：乱数の順が変わり、シード 1〜12 では替えた回数が1回だけになったので、1〜40 を見る（足場。替えた回数の目安 3 は変えない）
  for (let seed = 1; seed <= 40; seed += 1) {
    const s = deficitState(seed);
    const outs = plain(s.offers.cutOut || []); // T-717（足場）：打診の相手が変わり、演出の発注の前にもう替えた年（seed 31）が入った
    for (let k = 0; k < 4; k += 1) {
      const opt = Dopa.money.cutOptions(s).find((o) => o.kind === 'singer');
      if (!opt) break;
      for (const id of outs) assert.notEqual(opt.ref.to, id, `seed ${seed}：外した ${id} が替える相手に戻った`);
      Dopa.money.applyCut(s, opt);
      outs.push(opt.ref.from);
      swaps += 1;
      assert.deepEqual(plain(s.offers.cutOut), outs, `seed ${seed}`);
      const avail = Dopa.casting.available(s).map((x) => x.id);
      for (const id of outs) assert.ok(!avail.includes(id), `seed ${seed}：${id} が頼める歌手に戻った`);
      for (const o of Dopa.money.cutOptions(s).filter((y) => y.kind === 'singer')) for (const id of outs) assert.notEqual(o.ref.to, id);
      // 代役の候補にも出ない
      const t = plain(s);
      t.trouble = { singerId: t.cast[0].id, team: t.cast[0].team, kind: config.trouble.kinds.heavy[0].key };
      for (const c of Dopa.trouble.candidates(t)) assert.ok(!outs.includes(c.singer.id), `seed ${seed}：${c.singer.id} が代役の候補に戻った`);
    }
  }
  assert.ok(swaps >= 3, `替えた回数 ${swaps}`);
});

test('D-069 (1)：外した歌手が、ほかの出場者の「替える」の相手として戻らない（T-616 までは戻りえた形を作って見る）', () => {
  // 形：出場者の相場を高い順に 2.0・1.6・…、頼める歌手を「とても安い1人」と「とても高い残り」にする。
  // 1回目は いちばん高い出場者 → とても安い歌手。外した歌手（2.0）は、2回目のいちばん高い出場者（1.6）より安くはないので、
  // 外した歌手の相場を 1.0 に下げて、T-616 までなら 2回目の相手（1.6 → 1.0）になる形にする
  let checked = 0;
  for (const seed of [1, 2, 3, 4]) {
    const s = deficitState(seed);
    s.cast.forEach((c, i) => {
      const fee = Math.round((2.0 - i * 0.2) * 10) / 10;
      c.fee = fee;
      s.singers.find((x) => x.id === c.id).fee = fee;
    });
    s.offers.declined = [];
    const free = Dopa.casting.available(s);
    if (free.length < 2) continue;
    free.forEach((x, i) => (x.fee = i === 0 ? 0.1 : 5.0));
    const first = Dopa.money.cutOptions(s).find((o) => o.kind === 'singer');
    assert.ok(first, `seed ${seed}`);
    assert.equal(first.ref.to, free[0].id);
    const outId = first.ref.from;
    Dopa.money.applyCut(s, first);
    s.singers.find((x) => x.id === outId).fee = 1.0;
    const pairs = Dopa.money.cutOptions(s).filter((o) => o.kind === 'singer');
    for (const o of pairs) assert.notEqual(o.ref.to, outId, `seed ${seed}：外した ${outId} が ${o.ref.from} の替える相手に戻った`);
    // 外した記録を消すと（T-616 までの形）、戻る相手になる＝このテストは戻りうる形を見ている
    const old = plain(s);
    delete old.offers.cutOut;
    assert.ok(Dopa.money.cutOptions(old).some((o) => o.kind === 'singer' && o.ref.to === outId), `seed ${seed}：足場（戻りうる形）`);
    checked += 1;
  }
  assert.ok(checked >= 3, `見た形 ${checked}`);
});

test('D-069 (1)：外した記録はその年だけ（年の始めの offers は T-616 までと同じ形。ケチ進行で替えた年の次の年も）', () => {
  let found = 0;
  for (let seed = 1; seed <= 400 && found < 2; seed += 1) {
    let s = U.create({ seed });
    let cutYear = null;
    for (let i = 0; i < 40000 && s.phase !== 'ending' && s.year <= 3; i += 1) {
      const a = Dopa.sim.decide(s, 'popular');
      const r = U.apply(s, a);
      if (a.type === 'cut' && String(a.id).startsWith('singer:')) cutYear = s.year;
      if (cutYear && r.events.some((e) => e.type === 'yearStarted')) {
        assert.deepEqual(plain(r.state.offers), { declined: [], holds: {}, last: null }, `seed ${seed}`);
        found += 1;
        break;
      }
      if (cutYear && s.phase === 'cut' && r.state.offers.cutOut) assert.ok(r.state.offers.cutOut.length > 0);
      s = r.state;
    }
  }
  assert.ok(found >= 1, 'ケチ進行で歌手を替えた年のある遊び方が見つかった');
});
