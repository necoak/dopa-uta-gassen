'use strict';
// 企画書15.2・15.2a・15.5・16.9 の「歌手の見せ方・企画に合うか・今年の方針」から書いたテスト（持ち主：qa。T-603。T-724 で 16.9 に合わせた。T-804 で M8 の新しい流れに直した）。
//
// ここは `docs/game-design.md` 15.2・15.2a・15.5・16.9 の文から期待値を書く。
// 実装（src/engine/singers.js の themeFit・blurbOf、uta.js の policyView）の式は読み写さない：
//   - 企画に合う＝「企画の決まりの相手」（16.9 の表：涙と感動の名曲＝演歌・歌謡曲、平成リバイバル＝90〜2010年代、次世代ブレイク＝初出場）。
//     ほかの6つの企画には相手がなく、全員 false。前のテーマの世代の効き目（16.9・D-088 (d3)）はなくなった。
//     M8 の T-804 の時点では企画を決める画面がまだない（T-806 で抽選になる）ので、決まった企画は state.choices に入れて見る
//   - キャラ付けの一文は、上限（blurbMax）に収まり、禁止語に当たらず、同じ数値なら同じ文（15.2）。名物歌手は固定の文、新人は数値から作る文（15.2a）
//   - 今年の方針の1行は「企画：名前（大きい字）｜司会：…｜目標 …%」（docs/api.md 12.10）。企画会議の前は「企画はまだ決めていない」
//   - 顔は state と同じ番号（view は state の写し）。珍しさ・特殊能力（17.7。T-805 の検証で持ち味から書き直した）：名物歌手は見本の表、
//     ほかは出場回数（0回 N・1回から R・6回から SR）。能力は R 以上だけで、名前と文は見本のとおり。N は null

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const D = require('./uta-driver.js');
const M = require('./uta-m8-mock.js');

const WORDS_URL = pathToFileURL(path.join(__dirname, '..', '..', 'tools', 'check-words.mjs')).href;
const { Dopa, E } = D.load();
const C = Dopa.config;

// 16.9 の表：企画9つと、相手（who）のある3つ
const THEME_IDS = ['tear', 'heisei', 'next', 'finale', 'longshot', 'open', 'all', 'rivalry', 'set'];
const WHO_IDS = ['tear', 'heisei', 'next'];
// 相手（16.9 の表：涙と感動の名曲＝演歌・歌謡曲、平成リバイバル＝90〜2010年代、次世代ブレイク＝初出場。ほかの6つには相手がない）
const WHO = { tear: { genres: ['enka', 'kayo'] }, heisei: { genres: ['y90', 'y00', 'y10'] }, next: { tiers: ['rookie'] } };
// 格は 初出場 0／常連 1〜5／大御所 6〜（15.2）
const tierOf = (appearances) => (appearances >= 6 ? 'veteran' : appearances >= 1 ? 'regular' : 'rookie');
const fitsByHand = (singer, themeId) => {
  const who = WHO[themeId];
  return !!who && ((who.genres || []).includes(singer.genre) || (who.tiers || []).includes(tierOf(singer.appearances)));
};
const len = (t) => Array.from(String(t)).length;

// 禁止語・画面に出さない語（tools/check-words.mjs）
let detector = null;
async function badWords(text) {
  if (!detector) {
    const { FORBIDDEN, HIDDEN } = await import(WORDS_URL);
    detector = {
      forbidden: FORBIDDEN.flatMap((g) => g.words.map((w) => ({ group: g.group, re: new RegExp(w.pattern, 'iu') }))),
      hidden: HIDDEN.words.length ? new RegExp(HIDDEN.words.join('|'), 'u') : null,
    };
  }
  const n = String(text).normalize('NFKC');
  const out = [];
  for (const f of detector.forbidden) if (f.re.test(n)) out.push(`${f.group}：${text}`);
  if (detector.hidden && detector.hidden.test(n)) out.push(`画面に出さない語：${text}`);
  return out;
}

// 目標を0にして更迭されずに5年目まで続く足場（いまの流れはどの目標でも2年目に終わりうる。足し方は tests/engine と同じ）で、
// 先頭の操作で通して遊び、年か局面が変わるたびの state を渡す
const walkEngine = (() => {
  const L = D.load();
  Object.assign(L.Dopa.config.producer, { targetStart: 0, targetStep: 0, targetFollow: 0 });
  return L;
})();
function walk(seed, visit, years = 5) {
  const Eng = walkEngine.E;
  let s = Eng.create({ seed });
  let lastYear = 0;
  let lastPhase = '';
  for (let i = 0; i < 40000 && s.year <= years; i += 1) {
    if (s.year !== lastYear || s.phase !== lastPhase) visit(s, Eng);
    lastYear = s.year;
    lastPhase = s.phase;
    const a = Eng.actions(s)[0];
    if (!a) break;
    s = Eng.apply(s, a).state;
  }
}

test('15.5・16.9 企画に合う：企画が決まる前は全員 false。9つのどの企画でも、決まりの相手の歌手だけ true（相手のない6つは全員 false）', () => {
  const s = E.create({ seed: 3 });
  assert.equal(E.view(s).singers.filter((x) => x.themeFit).length, 0, '企画が決まる前は全員 false');
  assert.deepEqual(D.plain(C.plan.themes.map((t) => t.id)).sort(), THEME_IDS.slice().sort(), '企画は9つ（16.9 の1回目）');
  let checked = 0;
  const trueCount = Object.fromEntries(THEME_IDS.map((id) => [id, 0]));
  for (let seed = 1; seed <= 12; seed += 1) {
    walk(seed, (st, Eng) => {
      const Dp = walkEngine.Dopa;
      for (const theme of Dp.config.plan.themes) {
        for (const sg of st.singers) {
          const v = Dp.singers.view(sg, [], { theme });
          const expect = fitsByHand(sg, theme.id);
          assert.equal(v.themeFit, expect, `seed ${seed} ${theme.id} ${sg.name}（${sg.genre}・出場${sg.appearances}）`);
          checked += 1;
          if (expect) trueCount[theme.id] += 1;
        }
      }
    });
  }
  assert.ok(checked > 10000, `確かめた数 ${checked}`);
  const per = checked / THEME_IDS.length;
  for (const id of THEME_IDS) {
    if (WHO_IDS.includes(id)) assert.ok(trueCount[id] > 0 && trueCount[id] < per / 2, `${id} の true の数 ${trueCount[id]}／${per}`);
    else assert.equal(trueCount[id], 0, `${id}：相手のない企画で合う歌手がいる`);
  }
});

test('15.5・16.9 企画に合う：view は、決まった企画（state.choices）で出る。決まる前は全員 false', () => {
  const who = new Set();
  const free = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    const s = E.create({ seed });
    for (const x of E.view(s).singers) assert.equal(x.themeFit, false, `決まる前 ${seed} ${x.name}`);
    for (const id of THEME_IDS) {
      const t = D.plain(s);
      t.choices.theme = id;
      for (const x of E.view(t).singers) assert.equal(x.themeFit, fitsByHand(t.singers.find((y) => y.id === x.id), id), `seed ${seed} ${id} ${x.name}`);
      (WHO_IDS.includes(id) ? who : free).add(id);
    }
  }
  assert.equal(who.size, 3);
  assert.equal(free.size, 6);
});

test('15.2 キャラ付けの一文：全員が一文を持ち、上限の中・禁止語なし・同じ歌手は同じ文。名物歌手は固定の文、新人は数値から作る文（seed 1〜100の1〜5年目）', async () => {
  const max = C.singer.blurbMax;
  const starBlurb = Object.fromEntries(C.singer.stars.map((st) => [st.key, st.blurb]));
  const texts = new Set();
  let n = 0;
  let rookies = 0;
  for (let seed = 1; seed <= 100; seed += 1) {
    walk(seed, (st, Eng) => {
      for (const v of Eng.view(st).singers) {
        const raw = st.singers.find((x) => x.id === v.id);
        assert.ok(typeof v.blurb === 'string' && v.blurb.length > 0, `${v.name} の一文がない`);
        assert.ok(len(v.blurb) <= max, `${v.blurb}（${len(v.blurb)}字）`);
        if (raw.star) assert.equal(v.blurb, starBlurb[raw.star], `名物歌手 ${v.name} の文が固定でない`);
        else rookies += 1;
        texts.add(v.blurb);
        n += 1;
      }
    });
  }
  assert.ok(n > 10000 && rookies > 100, `確かめた歌手 ${n}（新人 ${rookies}）`);
  const bad = [];
  for (const t of texts) bad.push(...(await badWords(t)));
  assert.deepEqual(bad, []);
  // 同じ数値なら同じ文：数値を同じにした2人の新人は同じ文（乱数に頼らない）
  const s = E.create({ seed: 1 });
  const a = JSON.parse(JSON.stringify(s.singers[0]));
  a.star = null;
  const b = JSON.parse(JSON.stringify(a));
  b.id = 'zz';
  assert.equal(Dopa.singers.view(a, [], null).blurb, Dopa.singers.view(b, [], null).blurb);
});

test('15.2・15.2a・17.7 歌手の view：ランクは人気のランク、ジャンルの短い字がある、顔・名物歌手の印は state の写し、珍しさと能力は見本と出場回数のとおり（乱数・state は動かさない）', () => {
  const stars = Object.fromEntries(M.STARS.map(([name, , k]) => [name, k]));
  const seen = Object.fromEntries(M.RARE.map((r) => [r, 0]));
  for (const seed of [1, 2, 3, 4, 5]) {
    walk(seed, (st, Eng) => {
      const before = JSON.stringify(st);
      const v = Eng.view(st);
      assert.equal(JSON.stringify(st), before, 'view が state を書き換えた');
      for (const x of v.singers) {
        const raw = st.singers.find((y) => y.id === x.id);
        assert.equal(x.rank, x.ranks.popularity, `${x.name} のランク`);
        assert.ok(typeof x.genreShort === 'string' && x.genreShort.length > 0 && len(x.genreShort) <= 2, `${x.name} のジャンルの字`);
        assert.equal(x.star, !!raw.star);
        const k = raw.star ? stars[x.name] : M.rarityByAppearances(raw.appearances);
        assert.equal(x.rarity, M.RARE[k], `${x.name}（出場 ${raw.appearances}）の珍しさ`);
        seen[x.rarity] += 1;
        const ab = M.ABILITIES[raw.ability];
        assert.ok(ab, `${x.name} の能力 ${raw.ability}`);
        assert.deepEqual(D.plain(x.ability), k === 0 ? null : { key: raw.ability, label: ab.label, text: ab.text }, x.name);
        assert.ok(!('trait' in x), '持ち味の欄が残っている');
        assert.deepEqual(D.plain(x.face), D.plain(raw.face));
      }
    });
  }
  assert.ok(Object.values(seen).every((n) => n > 0), `4つの珍しさを全部見た ${JSON.stringify(seen)}`);
});

test('15.5・16.9 今年の方針：1行の形（企画（大きい字）｜司会｜目標）。決まる前は「企画はまだ決めていない」（司会も出ない）', () => {
  const themeById = Object.fromEntries(C.plan.themes.map((t) => [t.id, t]));
  let withTheme = 0;
  let undecided = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const s = E.create({ seed });
    const goal = `目標 ${Number(s.target).toFixed(C.rating.decimals)}%`;
    const p0 = E.view(s).policy;
    assert.equal(p0.theme, null);
    assert.equal(p0.host, null);
    assert.ok(p0.line.startsWith('企画はまだ決めていない'), p0.line);
    assert.ok(!p0.line.includes('司会'), p0.line);
    assert.ok(p0.line.endsWith(goal), `行の終わりは目標：${p0.line}`);
    undecided += 1;
    for (const t of C.plan.themes) {
      for (const h of C.plan.hosts) {
        const x = D.plain(s);
        x.choices = { theme: t.id, host: h.id };
        const p = E.view(x).policy;
        const theme = themeById[t.id];
        const big = Dopa.plan.textOf(theme, 'big');
        withTheme += 1;
        assert.ok(p.line.startsWith(`企画：${theme.name}（${big}）｜司会：`), p.line);
        assert.ok(p.line.includes(`司会：${h.short}`), p.line);
        assert.ok(p.line.endsWith(goal), p.line);
        assert.equal(p.theme.big, big);
        assert.equal(p.theme.id, t.id);
        assert.equal(p.host.id, h.id);
        // 相手の短い文（いない企画は空）
        assert.equal(p.theme.favors !== '', WHO_IDS.includes(t.id), `${t.id} の相手の文「${p.theme.favors}」`);
      }
    }
  }
  assert.ok(withTheme > 1000 && undecided === 30, `テーマを決めたあとの view を確かめた数 ${withTheme}`);
});

test('16.9 企画の選択肢：企画の大きい字と決まりの文は、決まりの数と相手の字を言う（数を2か所に書かない）', () => {
  // 16.12「本命などの列の見出しはやめる」。T-804：札（当たりの数）と「○組以上」の決まりは M8 でなくなった（大穴まつり・全員が主役の文は、その字を求めない）。
  // 残る決まり（接戦の倍。close）は、数が文に出ること。当たり・札の字は、なくなった仕組みなので出ないこと
  const words = { tear: ['演歌', '歌謡曲'], heisei: ['90'], next: ['初出場'], finale: ['大トリ'], longshot: [], open: ['はじめの2組'], all: [], rivalry: ['朱組', '銀組', '接戦'], set: ['演出'] };
  let rules = 0;
  for (const t of C.plan.themes) {
    const text = Dopa.plan.textOf(t, 'text');
    const big = Dopa.plan.textOf(t, 'big');
    for (const w of words[t.id]) assert.ok(text.includes(w), `${t.id}：「${text}」に ${w} がない`);
    for (const r of t.rules) {
      if (typeof r.times === 'number') { assert.ok(text.includes(String(r.times)) && big.includes(String(r.times)), `${t.id}：決まりの倍 ${r.times} が文にない（${big}／${text}）`); rules += 1; }
    }
    assert.ok(!/[{}]/.test(text + big) && big.length > 0, `${t.id}：${big}／${text}`);
    assert.ok(!/本命|対抗|当たり|札/.test(text), `${t.id}：なくした仕組みの字がある「${text}」`);
  }
  assert.ok(rules >= 1, '決まりの数を確かめた企画がない');
});
