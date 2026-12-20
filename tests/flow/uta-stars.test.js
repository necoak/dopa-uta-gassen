'use strict';
// 企画書15.2a「名物歌手と持ち味」から書いたテスト（持ち主：qa。T-617。docs/backlog.md「T-617 の完了条件」の「tests/flow で確かめること」）。
//
// ここは `docs/game-design.md` 15.2a（と 15.1）の文だけから期待値を書く。実装（src/engine/）の中身には合わせない。
// 企画書に数のないもの（名物歌手の名前・数値の出だし、持ち味の効き目の大きさ）は config を読むが、
// 「毎回同じか」「持ち味を1つ持つか」「偏らないか」は、企画書の文から決めた形で、生きて動いている state で確かめる。
// 持ち味が名前どおりに効くか（8種）は uta-traits.test.js。
//
// 15.2a の文：
//   - 最初の顔ぶれ16組は毎回同じ（名前・ジャンル・格・持ち味・顔・紹介の一文を固定）。数値の出だしは少しだけ揺らしてよい
//   - プレイの途中でデビューする新人は、いまどおり抽選で作る（持ち味も抽選）
//   - 16組のジャンルの内訳は 15.1 に合わせる
//   - どの歌手も持ち味を1つ持つ（持ち味は表の8種）
//   - 顔は歌手ごとに決めた値。名物歌手は毎回同じ顔
//   - 名前は架空で、禁止語に当たらない

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const D = require('./uta-driver.js');
const { m5Values } = require('../helpers/engine.js');

const WORDS_URL = pathToFileURL(path.join(__dirname, '..', '..', 'tools', 'check-words.mjs')).href;

// 企画書15.2a「持ち味」の表の8種（表の並び）
const TRAIT_LABELS = ['本番で化ける', 'ムラがある', 'お騒がせ', '若者に刺さる', 'お茶の間の顔', '堅実で安い', '大トリの貫禄', '引く手あまた'];
const STAR_COUNT = 16; // 15.2a「最初の顔ぶれ16組」
const GENRE_KEYS = ['enka', 'kayo', 'y90', 'y00', 'y10', 'y20', 'now'];
const OLD_GENRES = ['enka', 'kayo', 'y90'];
const NEW_GENRES = ['y20', 'now'];

const { Dopa, E } = D.load();
const traitKeys = () => Dopa.config.singer.traits.map((t) => t.key);
const stars = () => Dopa.config.singer.stars;

function faceOk(face) {
  const parts = Dopa.config.singer.faceParts;
  if (!face || typeof face !== 'object') return false;
  return Object.keys(parts).every((k) => Number.isInteger(face[k]) && face[k] >= 0 && face[k] < parts[k]);
}

// ---------------------------------------------------------------------------
// 最初の顔ぶれ（名物歌手16組）
// ---------------------------------------------------------------------------

test('15.2a 持ち味は表の8種（名前が表のとおり）。どれにも効き目の一文がある', () => {
  const traits = Dopa.config.singer.traits;
  assert.equal(traits.length, 8);
  assert.deepEqual(D.plain(traits.map((t) => t.label)), TRAIT_LABELS);
  for (const t of traits) assert.ok(typeof t.text === 'string' && t.text.length > 0, `${t.key} の効き目の一文`);
});

test('15.2a 名物歌手：最初の顔ぶれ16組は、どのシードでも同じ名前・ジャンル・格（出場回数）・持ち味・顔。数値の出だしは少しだけ揺れる', () => {
  const ref = E.create({ seed: 1 });
  assert.equal(ref.singers.length, STAR_COUNT);
  const sig = (s) => ({ id: s.id, name: s.name, genre: s.genre, appearances: s.appearances, trait: s.trait, face: D.plain(s.face), star: s.star });
  const refSig = D.plain(ref.singers.map(sig));
  const stat = ref.singers.map(() => ({ popularity: [], skill: [], buzz: [], stability: [] }));
  const SEEDS = 120;
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const s = E.create({ seed });
    assert.deepEqual(D.plain(s.singers.map(sig)), refSig, `seed ${seed}：名物歌手が seed 1 と違う`);
    s.singers.forEach((x, i) => { for (const k of Object.keys(stat[i])) stat[i][k].push(x[k]); });
  }
  // 数値は少しだけ（出だしの揺れ。企画書は幅を決めていない。「少しだけ」を、同じ歌手の最大と最小の差 10 以内と読む）
  stat.forEach((st, i) => {
    for (const k of Object.keys(st)) {
      const spread = Math.max(...st[k]) - Math.min(...st[k]);
      assert.ok(spread <= 10, `${refSig[i].name} の ${k} が seed によって ${spread} も違う（少しだけ、が企画書15.2a）`);
    }
  });
  // 歌手ごとに数値の出だしを決めてある（全員が同じ値ではない）
  const meanPop = stat.map((st) => st.popularity.reduce((a, b) => a + b, 0) / SEEDS);
  assert.ok(Math.max(...meanPop) - Math.min(...meanPop) >= 10, `人気の出だしが歌手ごとに違わない ${meanPop.map((x) => x.toFixed(0)).join(',')}`);
  // 名前は16組とも違う。顔も16組とも違う（歌手ごとに顔がある）
  assert.equal(new Set(refSig.map((x) => x.name)).size, STAR_COUNT);
  assert.equal(new Set(refSig.map((x) => JSON.stringify(x.face))).size, STAR_COUNT, '顔が重なっている');
  // 名物歌手の印（star）がある。config の一覧の並びと同じ
  assert.deepEqual(D.plain(refSig.map((x) => x.name)), D.plain(stars().map((x) => x.name)));
  assert.ok(refSig.every((x) => typeof x.star === 'string' && x.star.length > 0), '名物歌手に star の印がない');
});

test('15.2a 名物歌手：view の名前・ジャンルの表示も、どのシードでも同じ（画面が読むもの）', () => {
  // view の歌手の並びは人気の高い順（数値が少し揺れると並びが変わる）。id で並べ直して比べる
  const sig = (v) => v.singers.map((s) => [s.id, s.name, s.genre, s.genreLabel, s.tier, s.tierLabel]).sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }));
  const ref = sig(E.view(E.create({ seed: 1 })));
  for (let seed = 2; seed <= 40; seed += 1) assert.deepEqual(D.plain(sig(E.view(E.create({ seed })))), D.plain(ref), `seed ${seed}`);
});

test('15.2a 名物歌手：16組のジャンルの内訳は 15.1（T-602 で決めた内訳）と同じ。古いジャンル（演歌・歌謡曲・90年代）に寄る', () => {
  const s = E.create({ seed: 1 });
  const count = Object.fromEntries(GENRE_KEYS.map((g) => [g, 0]));
  for (const x of s.singers) count[x.genre] += 1;
  const per = Dopa.config.singer.roster.perGenre;
  for (const g of GENRE_KEYS) assert.equal(count[g], per[g], `${g}：${count[g]}組（15.1 の内訳は ${per[g]}）`);
  const old = OLD_GENRES.reduce((a, g) => a + count[g], 0);
  const young = NEW_GENRES.reduce((a, g) => a + count[g], 0);
  assert.ok(old > young, `古い ${old} が 新しい ${young} より多くない`);
  assert.ok(GENRE_KEYS.every((g) => count[g] >= 2), '2組に満たないジャンルがある');
});

test('15.2a 名物歌手：どの歌手も持ち味を1つ持ち、8種とも名物歌手の中にいる（1種類に偏らない）。顔は番号の幅の中', () => {
  const s = E.create({ seed: 1 });
  const keys = traitKeys();
  const share = Object.fromEntries(keys.map((k) => [k, 0]));
  for (const x of s.singers) {
    assert.ok(keys.includes(x.trait), `${x.name} の持ち味 ${x.trait} が8種にない`);
    assert.ok(faceOk(x.face), `${x.name} の顔 ${JSON.stringify(x.face)}`);
    share[x.trait] += 1;
  }
  for (const k of keys) assert.ok(share[k] >= 1, `持ち味 ${k} の名物歌手がいない`);
  assert.ok(Math.max(...Object.values(share)) <= 4, `1つの持ち味が ${Math.max(...Object.values(share))} 組（偏っている）`);
});

test('15.2a 名物歌手：名前と紹介の一文が禁止語・画面に出さない語に当たらない（実在の歌手を思わせない、は目でも見る＝qa の検証）', async () => {
  const { FORBIDDEN, HIDDEN } = await import(WORDS_URL);
  const forbidden = FORBIDDEN.flatMap((g) => g.words.map((w) => ({ group: g.group, re: new RegExp(w.pattern, 'iu') })));
  const hidden = HIDDEN.words.length ? new RegExp(HIDDEN.words.join('|'), 'u') : null;
  const bad = [];
  const max = Dopa.config.singer.blurbMax;
  assert.equal(stars().length, STAR_COUNT, '名物歌手の一覧が16組でない');
  for (const st of stars()) {
    for (const text of [st.name, st.blurb]) {
      const n = String(text).normalize('NFKC');
      for (const f of forbidden) { const m = f.re.exec(n); if (m) bad.push(`「${m[0]}」（${f.group}）：${text}`); }
      if (hidden) { const m = hidden.exec(n); if (m) bad.push(`「${m[0]}」（画面に出さない語）：${text}`); }
    }
    assert.ok(typeof st.blurb === 'string' && st.blurb.length > 0 && st.blurb.length <= max, `${st.name} の紹介の一文の長さ ${String(st.blurb).length}（上限 ${max}）`);
  }
  assert.deepEqual(bad, []);
});

// ---------------------------------------------------------------------------
// 途中でデビューする新人（抽選。持ち味も抽選）
// ---------------------------------------------------------------------------

// 1〜5年目を、ランダムな操作で遊ぶ（更迭されずに続く足場：目標を低くする）。年が6年目の始めになったら止める
function playYears(seed, years, onYearStart) {
  Dopa.config.producer.targetStart = 12;
  let state = E.create({ seed });
  const rnd = D.mulberry32(seed * 7 + 1);
  const weights = { forward: 10, retire: 0, other: 1 };
  for (let steps = 0; ; steps += 1) {
    if (steps > D.STEP_CAP_LONG) throw new Error(`終わらない（seed ${seed}）`);
    const actions = E.actions(state);
    if (!actions.length) break;
    const r = E.apply(state, D.pickAction(actions, rnd, weights));
    for (const e of r.events) if (e.type === 'yearStarted' && e.year > years) return state;
    state = r.state;
    for (const e of r.events) if (e.type === 'debuted' || e.type === 'yearStarted') onYearStart(e, state);
  }
  return state;
}

test('15.2a 新人：途中でデビューする新人は、抽選で名前が変わり、名物歌手の名前と重ならず、持ち味を1つ持ち、持ち味が1種類に偏らない（seed 1〜100 の1〜5年目）', () => {
  const keys = traitKeys();
  const starNames = new Set(stars().map((x) => x.name));
  const traitCount = Object.fromEntries(keys.map((k) => [k, 0]));
  const firstDebutNames = new Set(); // 同じ id（sg17）の新人の名前がシードによってどれだけ変わるか
  let sg17 = 0;
  let debuts = 0;
  const problems = [];
  for (let seed = 1; seed <= 100; seed += 1) {
    const everSeen = new Set(stars().map((x) => x.name)); // 引退した歌手を含めて、同じ遊びの中の名前が重ならない
    playYears(seed, 5, (e, state) => {
      if (e.type === 'yearStarted') {
        // 年の始めごとに、顔ぶれの全員が持ち味を1つ持ち、顔が番号の幅の中
        for (const x of state.singers) {
          if (!keys.includes(x.trait)) problems.push(`seed ${seed} ${e.year}年目：${x.name} の持ち味 ${x.trait}`);
          if (!faceOk(x.face)) problems.push(`seed ${seed} ${e.year}年目：${x.name} の顔`);
        }
        return;
      }
      for (const id of e.singerIds) {
        const s = state.singers.find((x) => x.id === id);
        debuts += 1;
        if (s.star !== null) problems.push(`seed ${seed}：新人 ${s.name} が名物歌手の印を持つ`);
        if (!keys.includes(s.trait)) problems.push(`seed ${seed}：新人 ${s.name} の持ち味 ${s.trait}`);
        else traitCount[s.trait] += 1;
        if (!faceOk(s.face)) problems.push(`seed ${seed}：新人 ${s.name} の顔`);
        if (starNames.has(s.name)) problems.push(`seed ${seed}：新人の名前が名物歌手と同じ ${s.name}`);
        if (everSeen.has(s.name)) problems.push(`seed ${seed}：新人の名前が同じ遊びの中で重なった ${s.name}`);
        everSeen.add(s.name);
        if (id === 'sg17') { sg17 += 1; firstDebutNames.add(s.name); }
      }
    });
  }
  assert.deepEqual(problems.slice(0, 10), []);
  assert.ok(debuts >= 300, `見たデビュー ${debuts}`);
  // 抽選：同じ id の新人（sg17）の名前が、シードによってばらばらに変わる（固定なら1種類）
  assert.ok(sg17 >= 90, `sg17 のデビューを見た回数 ${sg17}`);
  assert.ok(firstDebutNames.size >= sg17 * 0.5, `sg17 の名前の種類 ${firstDebutNames.size}／${sg17}（抽選で散っている）`);
  // 持ち味：8種とも出て、1つが全体の 1/4 を超えない（偏らない。企画書は割合を決めていない。同じ重みの抽選なら約 1/8 ずつ）
  for (const k of keys) {
    const share = traitCount[k] / debuts;
    assert.ok(share >= 0.05, `持ち味 ${k} の新人が ${(share * 100).toFixed(1)}%（少なすぎる）`);
    assert.ok(share <= 0.25, `持ち味 ${k} の新人が ${(share * 100).toFixed(1)}%（偏っている）`);
  }
});

// ---------------------------------------------------------------------------
// 保存（M5 の形の保存＝持ち味・顔・名物歌手の印のない歌手から続ける）
// ---------------------------------------------------------------------------

// 年の始めまで遊んだ run から、持ち味・顔・名物歌手の印を消す（M5 の形の保存）。year 年目の年の始めまで遊ぶ
function m5ShapeRun(Eng, Dp, seed, year) {
  let state = Eng.create({ seed });
  const rnd = D.mulberry32(seed * 7 + 1);
  const weights = { forward: 10, retire: 0, other: 1 };
  for (let steps = 0; state.year < year; steps += 1) {
    if (steps > D.STEP_CAP_LONG) throw new Error(`終わらない（seed ${seed}）`);
    const actions = Eng.actions(state);
    if (!actions.length) return null;
    state = Eng.apply(state, D.pickAction(actions, rnd, weights)).state;
  }
  const run = Dp.save.toRun(state);
  if (!run) return null;
  const copy = D.plain(run);
  for (const x of copy.singers) { delete x.star; delete x.trait; delete x.face; }
  return copy;
}

test('15.2a 保存：M5 の形の保存（持ち味・顔のない歌手。顔ぶれ24組と16組）から続けると、全員が持ち味を1つ持ち、顔があり、名物歌手の印は付かず、最後まで遊べる', () => {
  let checked = 0;
  for (const form of ['24組（M5）', '16組（T-602 のあと）']) {
    const { Dopa: Dp, E: Eng } = D.load();
    Dp.config.producer.targetStart = 12;
    if (form.startsWith('24')) m5Values(Dp.config); // 顔ぶれ24組・出場12組
    Dp.config.singer.stars = []; // 名物歌手のない、抽選の顔ぶれ（M5 の形の保存を作る）
    const keys = Dp.config.singer.traits.map((t) => t.key);
    for (let seed = 1; seed <= 6; seed += 1) {
      const run = m5ShapeRun(Eng, Dp, seed, 2);
      if (!run) continue;
      assert.ok(run.singers.every((x) => !('trait' in x) && !('face' in x) && !('star' in x)), `${form} seed ${seed}：M5 の形になっていない`);
      const parsed = Dp.save.parse(Dp.save.serialize({ best: null, run }));
      assert.equal(parsed.broken, false, `${form} seed ${seed}`);
      const state = Dp.save.resume(parsed.run);
      assert.ok(state, `${form} seed ${seed}：読めない`);
      assert.equal(state.singers.length, run.singers.length);
      state.singers.forEach((x, i) => {
        assert.equal(x.name, run.singers[i].name, '名前は変わらない');
        assert.ok(keys.includes(x.trait), `${form} seed ${seed} ${x.name}：持ち味 ${x.trait}`);
        assert.ok(faceOk2(Dp, x.face), `${form} seed ${seed} ${x.name}：顔`);
        assert.equal(x.star, null, `${form} seed ${seed} ${x.name}：名物歌手の印`);
      });
      // 続きを最後まで遊ぶ。新しく出る新人も持ち味と顔がある
      const out = D.playOne(Eng, { seed, weights: { retire: 0 }, maxSteps: D.STEP_CAP_LONG, onState: (st, ctx) => (ctx.steps === 0 ? state : undefined) });
      assert.equal(out.state.phase, 'ending', `${form} seed ${seed}`);
      for (const x of out.state.singers) assert.ok(keys.includes(x.trait) && faceOk2(Dp, x.face), `${form} seed ${seed} 最後 ${x.name}`);
      checked += 1;
    }
  }
  assert.ok(checked >= 8, `続けて遊んだ保存 ${checked}`);
});

function faceOk2(Dp, face) {
  const parts = Dp.config.singer.faceParts;
  return !!face && Object.keys(parts).every((k) => Number.isInteger(face[k]) && face[k] >= 0 && face[k] < parts[k]);
}
