'use strict';
// 企画書15.2・15.2a・15.5 の「歌手の見せ方・テーマに合うか・今年の方針」から書いたテスト（持ち主：qa。T-603。docs/backlog.md「T-603 の完了条件」6V3）。
//
// ここは `docs/game-design.md` 15.2・15.2a・15.5 の文と、config のテーマの効き目（世代・ジャンル・格）だけから期待値を書く。
// 実装（src/engine/singers.js の themeFit・blurbOf、uta.js の policyView）の式は読み写さない：
//   - テーマに合う＝「テーマの effect の世代・ジャンル・格に当てはまる歌手」（15.5）。当てはまりは、下の表を手で書いて数える
//     （世代は「いちばん強く届く世代」＝ reach のいちばん大きい世代、同じなら若い世代。docs/api.md 11.2 (q4)）
//   - キャラ付けの一文は、上限（blurbMax）に収まり、禁止語に当たらず、同じ数値なら同じ文（15.2）。名物歌手は固定の文、新人は数値から作る文（15.2a）
//   - 今年の方針の1行は、15.5 の例「テーマ：…（…）｜司会：…｜目標 …%」の形。企画会議の前は「テーマはまだ決めていない」
//   - 持ち味・顔は、state と同じ番号・文字（view は state の写し）

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const D = require('./uta-driver.js');

const WORDS_URL = pathToFileURL(path.join(__dirname, '..', '..', 'tools', 'check-words.mjs')).href;
const { Dopa, E } = D.load();
const C = Dopa.config;

const GEN_KEYS = ['g10', 'g20', 'g30', 'g40', 'g50', 'g60', 'g70']; // 10代〜70代（reach の並び）
// 15.5 とテーマの effect を手で書いた表（config を読み写さない）。各テーマで「合う」条件：世代の組・ジャンルの組・格の組
const THEME_RULES = {
  tear: { gens: ['g50', 'g60', 'g70'], genres: ['enka', 'kayo'], tiers: [] }, // 涙と感動の名曲：50代以上・演歌/歌謡曲
  heisei: { gens: ['g30', 'g40'], genres: ['y90', 'y00'], tiers: [] }, // 平成リバイバル：30代〜40代・90年代/2000年代
  next: { gens: ['g10', 'g20'], genres: [], tiers: ['rookie'] }, // 次世代ブレイク：10代〜20代・初出場
};
const tierOf = (appearances) => (appearances >= 6 ? 'veteran' : appearances >= 1 ? 'regular' : 'rookie'); // 初出場 0／常連 1〜5／大御所 6〜
const mainGenKey = (reach) => {
  let best = 0;
  for (let i = 1; i < reach.length; i += 1) if (reach[i] > reach[best]) best = i;
  return GEN_KEYS[best];
};
const fitsByHand = (singer, themeId) => {
  const r = THEME_RULES[themeId];
  return r.gens.includes(mainGenKey(singer.reach)) || r.genres.includes(singer.genre) || r.tiers.includes(tierOf(singer.appearances));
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

test('15.5 テーマに合う：企画会議の前は全員 false、3つのテーマのどれでも、当てはまる歌手だけ true（手で数えた表と一致）', () => {
  const s = E.create({ seed: 3 });
  assert.equal(E.view(s).singers.filter((x) => x.themeFit).length, 0, '企画会議の前は全員 false');
  // 全部のテーマを、いろいろな顔ぶれ（5年分のデビューと育ちを含む）で
  let checked = 0;
  const trueCount = { tear: 0, heisei: 0, next: 0 };
  for (let seed = 1; seed <= 12; seed += 1) {
    walk(seed, (st) => {
      for (const theme of C.plan.themes) {
        for (const sg of st.singers) {
          const v = Dopa.singers.view(sg, [], { theme });
          const expect = fitsByHand(sg, theme.id);
          assert.equal(v.themeFit, expect, `seed ${seed} ${theme.id} ${sg.name}（${sg.genre}・出場${sg.appearances}・世代${mainGenKey(sg.reach)}）`);
          checked += 1;
          if (expect) trueCount[theme.id] += 1;
        }
      }
    });
  }
  assert.ok(checked > 10000, `確かめた数 ${checked}`);
  // 合う歌手が1人もいない・全員というテーマは、印の意味がない
  for (const id of Object.keys(trueCount)) assert.ok(trueCount[id] > 0 && trueCount[id] < checked / 3, `${id} の true の数 ${trueCount[id]}／${checked / 3}`);
});

test('15.5 テーマに合う：view（企画会議を閉じたあと・企画会議のあいだ）は、決めた・選んでいるテーマで出る', () => {
  let planChecked = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let s = E.create({ seed });
    let planSeen = false;
    let afterSeen = false;
    for (let i = 0; i < 6000 && !afterSeen && s.phase !== 'ending'; i += 1) {
      const v = E.view(s);
      if (s.phase === 'plan' && s.draft && s.draft.theme) {
        planSeen = true;
        planChecked += 1;
        for (const x of v.singers) assert.equal(x.themeFit, fitsByHand(s.singers.find((y) => y.id === x.id), s.draft.theme), `plan ${seed} ${x.name}`);
      } else if (s.choices && s.choices.theme && s.phase !== 'plan') {
        afterSeen = true;
        for (const x of v.singers) assert.equal(x.themeFit, fitsByHand(s.singers.find((y) => y.id === x.id), s.choices.theme), `決めたあと ${seed} ${x.name}`);
      } else if (!s.choices || !s.choices.theme) {
        if (s.phase !== 'plan') for (const x of v.singers) assert.equal(x.themeFit, false, `企画会議の前 ${seed} ${x.name}`);
      }
      s = E.apply(s, s.phase === 'plan' ? E.actions(s)[0] : Dopa.sim.decide(s, 'balanced')).state;
    }
    assert.ok(afterSeen, `seed ${seed}：決めたあとの view に着かなかった`);
    void planSeen;
  }
  assert.ok(planChecked > 0, '企画会議のあいだ（テーマを選んだあと）の view を1度も確かめていない');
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

test('15.5 今年の方針：1行の形（テーマ（だれに効くか）｜司会｜目標）。企画会議の前は「テーマはまだ決めていない」。ケチ進行で司会が替われば替わった司会', () => {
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
          // 15.5「打診・演出の発注・曲順の画面の上にも…その画面に効く縛りを先に」：出演の要求は打診、演出の禁止は演出の発注、指名は打診と曲順に効く
          const need = { nominate: ['offer', 'order'], castCount: ['offer'], stageBan: ['stage'] }[b.key];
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
        assert.ok(p.line.startsWith('テーマはまだ決めていない'), p.line);
        assert.ok(!p.line.includes('司会'), p.line);
      } else {
        const t = themeById[ch.theme];
        withTheme += 1;
        assert.ok(p.line.startsWith(`テーマ：${t.name}（${t.favors}）｜司会：`), p.line);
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

test('15.5 企画会議のテーマの選択肢：だれに効くかの文があり、効き目の文は世代・ジャンル・格の字が effect と食い違わない', () => {
  const genLabel = { g10: '10代', g20: '20代', g30: '30代', g40: '40代', g50: '50代', g60: '60代', g70: '70代' };
  for (const t of C.plan.themes) {
    const r = THEME_RULES[t.id];
    const eff = t.effect;
    // effect の世代・ジャンル・格が、手書きの表（企画書15.5）と同じ
    assert.deepEqual(D.plain(Object.keys(eff.generations || {})), r.gens, `${t.id} の世代`);
    const part = eff.grade || eff.buzz;
    assert.deepEqual(D.plain(part.genres || []), r.genres, `${t.id} のジャンル`);
    assert.deepEqual(D.plain(part.tiers || []), r.tiers, `${t.id} の格`);
    // 文：いちばん若い世代の字（30代〜40代・10代〜20代・50代以上）が効き目の文と favors に入る
    const first = genLabel[r.gens[0]];
    assert.ok(t.effectTexts[0].includes(first) && t.favors.includes(first), `${t.id} 世代の文`);
    // 世代が「以上」なら「以上」、「〜」なら終わりの世代
    if (r.gens.length === 3) assert.ok(t.effectTexts[0].includes('以上') && t.favors.includes('以上'), `${t.id}`);
    else assert.ok(t.effectTexts[0].includes(genLabel[r.gens[1]]) && t.favors.includes(genLabel[r.gens[1]]), `${t.id}`);
    // ジャンル・格
    const words = { enka: '演歌', kayo: '歌謡曲', y90: '90', y00: '2000', rookie: '初出場' };
    for (const k of r.genres.concat(r.tiers)) assert.ok(t.effectTexts[1].includes(words[k]) && t.favors.includes(words[k]), `${t.id} ${k}`);
    // 出来（grade）か話題性（buzz）の言い直し
    assert.ok(t.effectTexts[1].includes(eff.grade ? '出来' : '話題'), `${t.id} 出来か話題`);
  }
});
