'use strict';
// 企画書15.2・15.2a・15.5・16.9 の「歌手の見せ方・企画に合うか・今年の方針」から書いたテスト（持ち主：qa。T-603。T-724 で 16.9 に合わせた）。
//
// ここは `docs/game-design.md` 15.2・15.2a・15.5・16.9 の文から期待値を書く。
// 実装（src/engine/singers.js の themeFit・blurbOf、uta.js の policyView）の式は読み写さない：
//   - 企画に合う＝「企画の決まりの相手」（16.9 の表：涙と感動の名曲＝演歌・歌謡曲、平成リバイバル＝90〜2010年代、次世代ブレイク＝初出場）。
//     ほかの6つの企画には相手がなく、全員 false。前のテーマの世代の効き目（16.9・D-088 (d3)）はなくなった。表は uta-plan-driver.js
//   - キャラ付けの一文は、上限（blurbMax）に収まり、禁止語に当たらず、同じ数値なら同じ文（15.2）。名物歌手は固定の文、新人は数値から作る文（15.2a）
//   - 今年の方針の1行は「企画：名前（大きい字）｜司会：…｜目標 …%」（docs/api.md 12.10）。企画会議の前は「企画はまだ決めていない」
//   - 持ち味・顔は、state と同じ番号・文字（view は state の写し）

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const D = require('./uta-driver.js');
const PL = require('./uta-plan-driver.js');

const WORDS_URL = pathToFileURL(path.join(__dirname, '..', '..', 'tools', 'check-words.mjs')).href;
const { Dopa, E } = D.load();
const C = Dopa.config;

// 16.9 の表の相手（uta-plan-driver.js）。格は 初出場 0／常連 1〜5／大御所 6〜（15.2）
const tierOf = (appearances) => (appearances >= 6 ? 'veteran' : appearances >= 1 ? 'regular' : 'rookie');
const fitsByHand = (singer, themeId) => PL.fits(Dopa, themeId, { genre: singer.genre, tier: tierOf(singer.appearances) });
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

// sim の balanced で5年目まで通して遊び、年が変わるたび（と企画会議・打診のあとの数歩ごと）の state を渡す
function walk(seed, visit, years = 5) {
  let s = E.create({ seed });
  let lastYear = 0;
  let lastPhase = '';
  for (let i = 0; i < 40000 && s.phase !== 'ending' && s.year <= years; i += 1) {
    if (s.year !== lastYear || s.phase !== lastPhase) visit(s);
    lastYear = s.year;
    lastPhase = s.phase;
    s = E.apply(s, Dopa.sim.decide(s, 'balanced')).state;
  }
}

test('15.5・16.9 企画に合う：企画会議の前は全員 false。9つのどの企画でも、決まりの相手の歌手だけ true（相手のない6つは全員 false）', () => {
  const s = E.create({ seed: 3 });
  assert.equal(E.view(s).singers.filter((x) => x.themeFit).length, 0, '企画会議の前は全員 false');
  assert.deepEqual(D.plain(C.plan.themes.map((t) => t.id)).sort(), PL.THEME_IDS.slice().sort(), '企画は9つ（16.9 の1回目）');
  let checked = 0;
  const trueCount = Object.fromEntries(PL.THEME_IDS.map((id) => [id, 0]));
  for (let seed = 1; seed <= 12; seed += 1) {
    walk(seed, (st) => {
      for (const theme of C.plan.themes) {
        for (const sg of st.singers) {
          const v = Dopa.singers.view(sg, [], { theme });
          const expect = fitsByHand(sg, theme.id);
          assert.equal(v.themeFit, expect, `seed ${seed} ${theme.id} ${sg.name}（${sg.genre}・出場${sg.appearances}）`);
          checked += 1;
          if (expect) trueCount[theme.id] += 1;
        }
      }
    });
  }
  assert.ok(checked > 10000, `確かめた数 ${checked}`);
  const per = checked / PL.THEME_IDS.length;
  for (const id of PL.THEME_IDS) {
    if (PL.WHO_IDS.includes(id)) assert.ok(trueCount[id] > 0 && trueCount[id] < per / 2, `${id} の true の数 ${trueCount[id]}／${per}`);
    else assert.equal(trueCount[id], 0, `${id}：相手のない企画で合う歌手がいる`);
  }
});

test('15.5・16.9 企画に合う：view（企画会議を閉じたあと・企画会議のあいだ）は、決めた・選んでいる企画で出る', () => {
  const seen = { plan: 0, after: 0, who: new Set(), free: new Set() };
  for (let seed = 1; seed <= 40; seed += 1) {
    let s = E.create({ seed });
    for (let i = 0; i < 6000 && s.phase !== 'plan'; i += 1) {
      for (const x of E.view(s).singers) assert.equal(x.themeFit, false, `企画会議の前 ${seed} ${x.name}`);
      s = E.apply(s, Dopa.sim.decide(s, 'balanced')).state;
    }
    // 出ている3つを順に選んで、選んでいる企画で印が替わることを見る
    for (const id of PL.offeredThemes(E, s)) {
      const t = E.apply(s, { type: 'pickTheme', theme: id }).state;
      for (const x of E.view(t).singers) assert.equal(x.themeFit, fitsByHand(t.singers.find((y) => y.id === x.id), id), `plan ${seed} ${id} ${x.name}`);
      seen.plan += 1;
      (PL.WHO_IDS.includes(id) ? seen.who : seen.free).add(id);
    }
    const chosen = PL.offeredThemes(E, s)[seed % 3];
    let t = PL.closePlan(E, s, chosen);
    for (let i = 0; i < 6000 && t.phase !== 'order'; i += 1) t = E.apply(t, Dopa.sim.decide(t, 'balanced')).state;
    for (const x of E.view(t).singers) assert.equal(x.themeFit, fitsByHand(t.singers.find((y) => y.id === x.id), chosen), `決めたあと ${seed} ${chosen} ${x.name}`);
    seen.after += 1;
  }
  assert.ok(seen.plan === 120 && seen.after === 40 && seen.who.size === 3 && seen.free.size === 6, `${seen.plan} ${seen.after} ${seen.who.size} ${seen.free.size}`);
});

test('15.2 キャラ付けの一文：全員が一文を持ち、上限の中・禁止語なし・同じ歌手は同じ文。名物歌手は固定の文、新人は数値から作る文（seed 1〜100の1〜5年目）', async () => {
  const max = C.singer.blurbMax;
  const starBlurb = Object.fromEntries(C.singer.stars.map((st) => [st.key, st.blurb]));
  const texts = new Set();
  let n = 0;
  let rookies = 0;
  for (let seed = 1; seed <= 100; seed += 1) {
    walk(seed, (st) => {
      for (const v of E.view(st).singers) {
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

test('15.2・15.2a 歌手の view：ランクは人気のランク、ジャンルの短い字がある、持ち味・顔・名物歌手の印は state の写し（乱数・state は動かさない）', () => {
  const traitText = Object.fromEntries(C.singer.traits.map((t) => [t.key, t]));
  for (const seed of [1, 2, 3, 4, 5]) {
    walk(seed, (st) => {
      const before = JSON.stringify(st);
      const v = E.view(st);
      assert.equal(JSON.stringify(st), before, 'view が state を書き換えた');
      for (const x of v.singers) {
        const raw = st.singers.find((y) => y.id === x.id);
        assert.equal(x.rank, x.ranks.popularity, `${x.name} のランク`);
        assert.ok(typeof x.genreShort === 'string' && x.genreShort.length > 0 && len(x.genreShort) <= 2, `${x.name} のジャンルの字`);
        assert.equal(x.star, !!raw.star);
        const t = traitText[raw.trait];
        assert.deepEqual(D.plain(x.trait), { key: t.key, label: t.label, short: t.short, text: t.text });
        assert.ok(len(x.trait.short) <= C.singer.traitShortMax, `${x.trait.key} の札の字`);
        assert.deepEqual(D.plain(x.face), D.plain(raw.face));
      }
    });
  }
});

test('15.5・16.9 今年の方針：1行の形（企画（大きい字）｜司会｜目標）。企画会議の前は「企画はまだ決めていない」。ケチ進行で司会が替われば替わった司会', () => {
  const themeById = Object.fromEntries(C.plan.themes.map((t) => [t.id, t]));
  let withTheme = 0;
  let replaced = 0;
  let binds = 0;
  // ケチ進行で司会が替わる年は少ない。T-708 で予算の足りない年が減ったので 30 → 90（下限はそのまま）
  for (let seed = 1; seed <= 90; seed += 1) {
    let s = E.create({ seed });
    let host = null;
    for (let i = 0; i < 40000 && s.phase !== 'ending' && s.year <= 3; i += 1) {
      const v = E.view(s);
      const p = v.policy;
      // 15.5「スポンサーの縛りがあれば」・16.7「縛りは3種類」・15.6「撤退」：いま契約している会社の縛りだけが出る（契約がなければ空。前の期待は「T-612 まで空」）
      {
        const signed = (s.choices && s.choices.sponsors) || [];
        const want = D.plain(C.sponsor.options.filter((o) => signed.includes(o.id)).flatMap((o) => o.binds.map((b) => `${o.id} ${b.key}`)));
        const rows = D.plain(p.binds);
        assert.deepEqual(rows.map((b) => `${b.sponsorId} ${b.key}`).sort(), want.sort(), `seed ${seed} ${s.phase}：契約した社の縛りがそろわない`);
        for (const b of rows) {
          assert.ok(['nominate', 'castCount', 'stageBan'].includes(b.key));
          assert.ok(b.text.length > 0 && b.screens.length > 0, `${b.sponsorId} ${b.key}`);
          // 15.5「打診・演出の発注・曲順の画面の上にも…その画面に効く縛りを先に」：出演の要求は打診、演出の禁止は演出の発注に効く。
          // 指名は、企画書16.12・D-094 (f2) で、枠を問わない1社（ひかり自動車）だけになった：8月の出演交渉で声をかけ、打診の画面で取り消すと破る。
          // 曲順の位置は問わないので、曲順には効かない（前の期待：打診と曲順。トリか大トリを求めるミナト飲料の指名があった）
          const need = { nominate: ['booking', 'offer'], castCount: ['offer'], stageBan: ['stage'] }[b.key];
          if (b.key === 'nominate') assert.ok(!b.slot, `指名が曲順の枠を求めている（${b.slot}）。それなら曲順にも効くはず`);
          assert.ok(need.every((ph) => b.screens.includes(ph)), `${b.key} が効く画面：${b.screens}`);
          binds += 1;
        }
      }
      assert.ok(p.line.endsWith(`目標 ${Number(s.target).toFixed(C.rating.decimals)}%`), `行の終わりは目標：${p.line}`);
      if (s.phase === 'year' && s.day === 0) host = null;
      const ch = s.choices || {};
      if (!ch.theme || s.phase === 'plan') {
        // 企画会議の前（と会議のあいだ）は、まだ決めていない
        assert.equal(p.theme, null);
        assert.equal(p.host, null);
        assert.ok(p.line.startsWith('企画はまだ決めていない'), p.line);
        assert.ok(!p.line.includes('司会'), p.line);
      } else {
        const t = themeById[ch.theme];
        withTheme += 1;
        const big = Dopa.plan.textOf(t, 'big');
        assert.ok(p.line.startsWith(`企画：${t.name}（${big}）｜司会：`), p.line);
        assert.equal(p.theme.big, big);
        // 相手の短い文（いない企画は空）
        assert.equal(p.theme.favors !== '', PL.WHO_IDS.includes(ch.theme), `${ch.theme} の相手の文「${p.theme.favors}」`);
        assert.equal(p.theme.id, ch.theme);
        assert.equal(p.host.id, ch.host);
        const hostMark = C.plan.hosts.find((h) => h.id === ch.host);
        assert.ok(p.line.includes(`司会：${hostMark.short}`), p.line);
        if (host && host !== ch.host) replaced += 1;
        host = ch.host;
      }
      s = E.apply(s, Dopa.sim.decide(s, 'popular')).state;
    }
  }
  assert.ok(withTheme > 1000, `テーマを決めたあとの view を確かめた数 ${withTheme}`);
  assert.ok(binds > 1000, `縛りのある view を確かめた数 ${binds}`);
  assert.ok(replaced >= 1, 'ケチ進行で司会が替わった場面が1つもなかった（このシード・方針では起きない）');
});

test('16.9 企画会議の選択肢：企画の大きい字と決まりの文は、決まりの数と相手の字を言う（数を2か所に書かない）', () => {
  // 16.12「本命などの列の見出しはやめる」：大穴まつりの文は、列の名前（大穴・本命）でなく札の言い方（前の期待：「大穴」「本命は当たりなし」）
  const words = { tear: ['演歌', '歌謡曲'], heisei: ['90'], next: ['初出場'], finale: ['大トリ', 'ほかの枠は当たりなし'], longshot: ['当たれば大きい札', '手堅い札は当たりなし'], open: ['はじめの2組'], all: ['組以上'], rivalry: ['朱組', '銀組', '接戦'], set: ['演出'] };
  for (const t of C.plan.themes) {
    const text = Dopa.plan.textOf(t, 'text');
    const big = Dopa.plan.textOf(t, 'big');
    for (const w of words[t.id]) assert.ok(text.includes(w), `${t.id}：「${text}」に ${w} がない`);
    assert.ok(!/[{}]/.test(text + big) && big.length > 0, `${t.id}：${big}／${text}`);
    assert.ok(!/本命|対抗/.test(text), `${t.id}：なくした列の名前がある「${text}」`);
  }
});
