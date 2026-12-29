'use strict';
// 企画書15.2a「名物歌手」と 17.7（顔ぶれ約50人・珍しさ・特殊能力）から書いたテスト（持ち主：qa。T-617。T-805 の検証で 17.7 と見本 docs/mock/gacha-3.html に書き直した。
// docs/qa/m8-removed.md の T-805 の節）。
//
// 期待値は企画書の文と見本の表（uta-m8-mock.js）から書く。実装（src/engine/）の中身には合わせない。
// 企画書に数のないもの（名物歌手の数値の出だし、顔の部品の数）は config を読むが、「毎回同じか」「偏らないか」は、生きて動いている state で確かめる。
// 能力が名前どおりに効くか（8つ）は uta-traits.test.js。
// T-804：M5 の形の保存（持ち味のない歌手）から続ける確かめは外した（D-107 (a4)）。
//
// 15.2a の文：
//   - 最初の16組（名物歌手）は毎回同じ（名前・ジャンル・格・能力・顔・紹介の一文を固定）。数値の出だしは少しだけ揺らしてよい
//   - プレイの途中でデビューする新人は抽選で作る（能力も抽選）
//   - 顔は歌手ごとに決めた値。名物歌手は毎回同じ顔
//   - 名前は架空で、禁止語に当たらない
// 17.7・D-107（T-805 の完了条件1）：顔ぶれは約50人。名物歌手の珍しさは見本のとおりで固定。どの年も SSR 4人以上・SR 8人以上。同じ年に同じ名前はない

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const D = require('./uta-driver.js');
const M = require('./uta-m8-mock.js');

const WORDS_URL = pathToFileURL(path.join(__dirname, '..', '..', 'tools', 'check-words.mjs')).href;

const STAR_COUNT = 16; // 15.2a の名物歌手16組
const ROSTER_RANGE = [48, 54]; // 17.7「約50人」
const GENRE_KEYS = M.GENRES;
const OLD_GENRES = ['enka', 'kayo', 'y90'];
const NEW_GENRES = ['y20', 'now'];
const ABILITY_KEYS = Object.keys(M.ABILITIES);

const { Dopa, E } = D.load();
// 年の始めの顔ぶれの先頭16組が名物歌手（id は固定）。名物歌手は star の印を持つ
const starsOf = (state) => state.singers.filter((x) => x.star);
const stars = () => Dopa.config.singer.stars;

function faceOk(face) {
  const parts = Dopa.config.singer.faceParts;
  if (!face || typeof face !== 'object') return false;
  return Object.keys(parts).every((k) => Number.isInteger(face[k]) && face[k] >= 0 && face[k] < parts[k]);
}

// ---------------------------------------------------------------------------
// 最初の顔ぶれ（名物歌手16組）
// ---------------------------------------------------------------------------

test('17.7 能力は8つ（見本の名前）。名物歌手は見本の表のとおりの名前・ジャンル・珍しさ・出場回数・能力（8つを2組ずつ）', () => {
  assert.deepEqual(D.plain(Dopa.config.gacha.abilities.map((a) => a.label)).sort(), Object.values(M.ABILITIES).map((a) => a.label).sort());
  const list = starsOf(E.create({ seed: 1 }));
  assert.equal(list.length, STAR_COUNT);
  const view = E.view(E.create({ seed: 1 })).singers;
  for (const [name, g, k, ap, ability] of M.STARS) {
    const raw = list.find((x) => x.name === name);
    assert.ok(raw, `${name} がいない`);
    assert.equal(raw.genre, M.GENRES[g], name);
    assert.equal(raw.appearances, ap, name);
    assert.equal(raw.ability, ability, name);
    const v = view.find((x) => x.id === raw.id);
    assert.equal(v.rarity, M.RARE[k], `${name} の珍しさ`);
    assert.equal(v.ability.label, M.ABILITIES[ability].label, name);
    assert.equal(v.ability.text, M.ABILITIES[ability].text, name);
  }
  const per = {};
  for (const x of list) per[x.ability] = (per[x.ability] || 0) + 1;
  assert.deepEqual(per, Object.fromEntries(ABILITY_KEYS.map((k) => [k, 2])));
  assert.equal(M.STARS.filter((x) => x[2] === 3).length, 7, '見本の表：SSR 7組');
});

test('15.2a 名物歌手：16組は、どのシードでも同じ名前・ジャンル・出場回数・能力・顔。数値の出だしは少しだけ揺れる', () => {
  const ref = E.create({ seed: 1 });
  const sig = (s) => ({ id: s.id, name: s.name, genre: s.genre, appearances: s.appearances, ability: s.ability, face: D.plain(s.face), star: s.star });
  const refSig = D.plain(starsOf(ref).map(sig));
  assert.equal(refSig.length, STAR_COUNT);
  const stat = refSig.map(() => ({ popularity: [], skill: [], buzz: [], stability: [] }));
  const SEEDS = 120;
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    const s = E.create({ seed });
    assert.deepEqual(D.plain(starsOf(s).map(sig)), refSig, `seed ${seed}：名物歌手が seed 1 と違う`);
    starsOf(s).forEach((x, i) => { for (const k of Object.keys(stat[i])) stat[i][k].push(x[k]); });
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
  assert.ok(refSig.every((x) => typeof x.star === 'string' && x.star.length > 0), '名物歌手に star の印がない');
});

test('15.2a 名物歌手：view の名前・ジャンル・珍しさの表示も、どのシードでも同じ（画面が読むもの）', () => {
  // view の歌手の並びは人気の高い順（数値が少し揺れると並びが変わる）。id で並べ直して比べる
  const sig = (v) => v.singers.filter((s) => s.star).map((s) => [s.id, s.name, s.genre, s.genreLabel, s.tier, s.tierLabel, s.rarity, s.blurb]).sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }));
  const ref = sig(E.view(E.create({ seed: 1 })));
  assert.equal(ref.length, STAR_COUNT);
  for (let seed = 2; seed <= 40; seed += 1) assert.deepEqual(D.plain(sig(E.view(E.create({ seed })))), D.plain(ref), `seed ${seed}`);
});

test('17.7 1年目の顔ぶれ：約50人（48〜54）で、どのジャンルも2組以上、古いジャンル（演歌・歌謡曲・90年代）に寄る。名前はシードで変わる歌手が半分より多い', () => {
  const names = new Set();
  for (let seed = 1; seed <= 100; seed += 1) {
    const s = E.create({ seed });
    assert.ok(s.singers.length >= ROSTER_RANGE[0] && s.singers.length <= ROSTER_RANGE[1], `seed ${seed}：${s.singers.length}人`);
    const count = Object.fromEntries(GENRE_KEYS.map((g) => [g, 0]));
    for (const x of s.singers) count[x.genre] += 1;
    assert.ok(GENRE_KEYS.every((g) => count[g] >= 2), `seed ${seed}：2組に満たないジャンルがある ${JSON.stringify(count)}`);
    const old = OLD_GENRES.reduce((a, g) => a + count[g], 0);
    const young = NEW_GENRES.reduce((a, g) => a + count[g], 0);
    assert.ok(old > young, `古い ${old} が 新しい ${young} より多くない`);
    assert.equal(new Set(s.singers.map((x) => x.name)).size, s.singers.length, `seed ${seed}：同じ名前がいる`);
    assert.ok(s.singers.length - starsOf(s).length > s.singers.length / 2, '抽選の歌手が半分以下');
    for (const x of s.singers) {
      assert.ok(ABILITY_KEYS.includes(x.ability), `seed ${seed} ${x.name} の能力 ${x.ability}`);
      assert.ok(faceOk(x.face), `seed ${seed} ${x.name} の顔`);
      names.add(x.name);
    }
  }
  assert.ok(names.size > 500, `100シードの名前の種類 ${names.size}`);
});

test('17.7・T-805 の1 20年続けても、どの年の始めも約50人で、SSR 4人以上・SR 8人以上がいて、同じ名前はない。名物歌手の珍しさは変わらない（シード1〜50）', () => {
  const L = D.load();
  // 足場：更迭されずに20年続ける（目標を0にして、上げない）
  Object.assign(L.Dopa.config.producer, { targetStart: 0, targetStep: 0, targetFollow: 0 });
  const starRarity = Object.fromEntries(M.STARS.map(([name, , k]) => [name, M.RARE[k]]));
  let years = 0;
  let debuts = 0;
  let starYears = 0;
  for (let seed = 1; seed <= 50; seed += 1) {
    let s = L.E.create({ seed });
    for (let year = 1; year <= 20; year += 1) {
      const list = L.E.view(s).singers;
      const where = `seed ${seed} ${year}年目`;
      assert.equal(s.year, year, where);
      assert.ok(list.length >= ROSTER_RANGE[0] && list.length <= ROSTER_RANGE[1], `${where}：${list.length}人`);
      const count = Object.fromEntries(M.RARE.map((r) => [r, 0]));
      for (const x of list) count[x.rarity] += 1;
      assert.ok(count.SSR >= 4 && count.SR >= 8, `${where}：${JSON.stringify(count)}`);
      assert.ok(count.N > 0, `${where}：N がいない`);
      assert.equal(new Set(list.map((x) => x.name)).size, list.length, `${where}：同じ名前`);
      for (const x of list) {
        if (x.star) { assert.equal(x.rarity, starRarity[x.name], `${where} ${x.name}`); starYears += 1; } else assert.notEqual(x.rarity, 'SSR', `${where} ${x.name}`);
      }
      years += 1;
      if (year === 20) break;
      const ids = new Set(list.map((x) => x.id));
      s = D.press(L.E, s, (x) => x.year === year + 1 && x.phase === 'year');
      debuts += s.singers.filter((x) => !ids.has(x.id)).length;
    }
  }
  assert.equal(years, 1000);
  assert.ok(debuts >= 1000 && starYears > 5000, `デビュー ${debuts}・名物歌手の年 ${starYears}`);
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

test('15.2a・17.7 新人：途中でデビューする新人は、抽選で名前が変わり、名物歌手の名前と重ならず、同じ遊びの中で名前が使い回されない。能力は8つのどれかで偏らず、デビューの年は N（能力なし）（seed 1〜100 の1〜5年目）', () => {
  const starNames = new Set(M.STARS.map((x) => x[0]));
  const abilityCount = Object.fromEntries(ABILITY_KEYS.map((k) => [k, 0]));
  let debuts = 0;
  const problems = [];
  let firstId = null; // いちばん若い新人の id。同じ id の名前がシードによってどれだけ変わるか
  const firstDebutNames = new Set();
  let firsts = 0;
  for (let seed = 1; seed <= 100; seed += 1) {
    const everSeen = new Set(E.create({ seed }).singers.map((x) => x.name));
    playYears(seed, 5, (e, state) => {
      if (e.type === 'yearStarted') {
        for (const x of state.singers) {
          if (!ABILITY_KEYS.includes(x.ability)) problems.push(`seed ${seed} ${e.year}年目：${x.name} の能力 ${x.ability}`);
          if (!faceOk(x.face)) problems.push(`seed ${seed} ${e.year}年目：${x.name} の顔`);
        }
        return;
      }
      const view = E.view(state).singers;
      for (const id of e.singerIds) {
        const s = state.singers.find((x) => x.id === id);
        debuts += 1;
        if (s.star !== null) problems.push(`seed ${seed}：新人 ${s.name} が名物歌手の印を持つ`);
        if (!ABILITY_KEYS.includes(s.ability)) problems.push(`seed ${seed}：新人 ${s.name} の能力 ${s.ability}`);
        else abilityCount[s.ability] += 1;
        const v = view.find((x) => x.id === id);
        if (v.rarity !== 'N' || v.ability !== null) problems.push(`seed ${seed}：新人 ${s.name} が N でない`);
        if (!faceOk(s.face)) problems.push(`seed ${seed}：新人 ${s.name} の顔`);
        if (starNames.has(s.name)) problems.push(`seed ${seed}：新人の名前が名物歌手と同じ ${s.name}`);
        if (everSeen.has(s.name)) problems.push(`seed ${seed}：新人の名前が同じ遊びの中で重なった ${s.name}`);
        everSeen.add(s.name);
        if (firstId === null) firstId = id;
        if (id === firstId) { firsts += 1; firstDebutNames.add(s.name); }
      }
    });
  }
  assert.deepEqual(problems.slice(0, 10), []);
  assert.ok(debuts >= 500, `見たデビュー ${debuts}`);
  assert.ok(firsts >= 90, `${firstId} のデビューを見た回数 ${firsts}`);
  assert.ok(firstDebutNames.size >= firsts * 0.5, `${firstId} の名前の種類 ${firstDebutNames.size}／${firsts}（抽選で散っている）`);
  // 能力：8つとも出て、1つが全体の 1/4 を超えない（偏らない。同じ重みの抽選なら約 1/8 ずつ）
  for (const k of ABILITY_KEYS) {
    const share = abilityCount[k] / debuts;
    assert.ok(share >= 0.05 && share <= 0.25, `能力 ${k} の新人が ${(share * 100).toFixed(1)}%`);
  }
});
