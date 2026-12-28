// 歌手の見せ方・テーマに合うか・今年の方針の view（T-603。企画書15.2・15.2a・15.5、docs/api.md 11.2 (q1)〜(q6)・11.7 (u2)、
// docs/backlog.md「T-603 の完了条件」）。どれも足すだけで、乱数を引かず state を書き換えない（M1 の C6。6E2）。
// (1) config：genres[].short、singer.blurbs（ひな形のどの組み合わせも blurbMax の中で禁止語に当たらない）、policyTexts、hosts の short
// (2) blurb：名物歌手は stars[].blurb、新人はひな形から（乱数なし・同じ数値なら同じ文）。seed 1〜100 の1〜5年目の全部の歌手で上限と禁止語
// (3) rank：人気のランク（PO の判断 (5)）。showRanks が false なら null
// (4) themeFit：テーマごとに 11.2 (q4) の定義どおり。企画が決まる前は全員 false、決まったあとはその企画
// (5) policy：企画と司会が決まる前・あと、目標の数
// (6) star・face（11.7 (u2)）・rarity・ability（13.6。T-805）：名物歌手・新人のどちらでもそろう。N と、知らない能力は null
// (7) view は乱数を引かず state を書き換えない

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

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}

// 何年も遊び（更迭の年も続けて見る。play-years.js）、通った全部の state を visit に渡す
function visitYears(seed, years, visit) {
  playYears(U, seed, years, { onStep: (before) => visit(before), onResult: visit });
}

// actions の先頭で phase まで進める
function untilPhase(state, phase) {
  let s = state;
  for (let i = 0; i < 500 && s.phase !== phase; i += 1) s = U.apply(s, U.actions(s)[0]).state;
  assert.equal(s.phase, phase);
  return s;
}

// 決まった企画と司会を入れた state。M8 の T-802b からは選ぶ画面がまだない（T-806 で足す）ので、choices に直に入れて見る
const withChoices = (s, theme, host) => Object.assign({}, s, { choices: { theme, host } });

// ---------------------------------------------------------------------------
// (1) config
// ---------------------------------------------------------------------------

test('(1) genres[].short：企画書15.2 の例の字（演・歌・90・00・10・20・今）がジャンルの並びで入る', () => {
  assert.deepEqual(config.genres.map((g) => g.short), ['演', '歌', '90', '00', '10', '20', '今']);
});

test('(1) singer.blurbs：どのジャンル・格・数値にも字があり、ひな形のどの組み合わせも blurbMax の中で禁止語に当たらない', () => {
  const b = c.blurbs;
  assert.deepEqual(b.statOrder, STAT_KEYS);
  for (const k of STAT_KEYS) {
    assert.ok(b.high[k] && b.low[k], k);
  }
  for (const g of config.genres) assert.ok(b.genre[g.key], g.key);
  for (const t of config.tiers) {
    assert.ok(b.plain[t.key], t.key);
    assert.equal(b.tier[t.key], t.label, `格の言い方は config.tiers の label と同じ（${t.key}）`);
  }
  assert.ok(b.highMin > b.lowMax, 'いちばん高い数値の目立つ境目は、低い数値の境目より上');
  let longest = 0;
  const highs = STAT_KEYS.map((k) => b.high[k]).concat(config.tiers.map((t) => b.plain[t.key]));
  const lows = STAT_KEYS.map((k) => b.low[k]);
  for (const g of config.genres) {
    for (const t of config.tiers) {
      for (const high of highs) {
        const vars = { high, genre: b.genre[g.key], tier: b.tier[t.key] };
        const main = b.main.replace(/\{(\w+)\}/g, (m, k) => vars[k]);
        assert.ok(len(main) <= c.blurbMax, main);
        assert.deepEqual(badWords(main), []);
        longest = Math.max(longest, len(main));
        for (const low of lows) {
          const full = b.withLow.replace(/\{(\w+)\}/g, (m, k) => (k === 'low' ? low : vars[k]));
          assert.ok(len(full) <= c.blurbMax, `${full}（${len(full)}字）`);
          assert.deepEqual(badWords(full), []);
          longest = Math.max(longest, len(full));
        }
      }
    }
  }
  assert.ok(longest <= c.blurbMax);
});

test('(1) plan.policyTexts と hosts[].short：方針の1行の部品がそろい、司会の短い名前は名前の中の字', () => {
  const tx = config.plan.policyTexts;
  for (const k of ['theme', 'none', 'host', 'target', 'sep']) assert.ok(typeof tx[k] === 'string' && tx[k].length > 0, k);
  assert.ok(tx.theme.includes('{theme}') && tx.theme.includes('{big}'));
  assert.ok(tx.host.includes('{host}'));
  assert.ok(tx.target.includes('{target}'));
  for (const h of config.plan.hosts) assert.ok(h.short && h.name.includes(h.short), h.id);
});

// ---------------------------------------------------------------------------
// (2) blurb
// ---------------------------------------------------------------------------

test('(2) blurb：名物歌手は stars[].blurb（固定の文）。どのシードでも同じ', () => {
  for (const seed of [1, 2, 3, 77]) {
    const v = U.view(U.create({ seed }));
    const stars = v.singers.filter((x) => x.star); // T-805：1年目にも抽選の歌手がいる
    assert.equal(stars.length, c.stars.length);
    for (const x of stars) {
      const st = c.stars.find((y) => y.name === x.name);
      assert.ok(st, x.name);
      assert.equal(x.blurb, st.blurb, x.name);
    }
  }
});

test('(2) blurb：新人の文は blurbs のひな形どおり（いちばん高い数値が highMin 以上なら high、届かなければ格の plain、いちばん低い数値が lowMax 以下なら low を付ける）', () => {
  const b = c.blurbs;
  const base = { id: 'sg99', name: 'x', genre: 'y00', appearances: 0, popularity: 50, skill: 50, buzz: 50, stability: 50, reach: [0.1, 0.2, 0.9, 0.3, 0.1, 0.05, 0.03], star: null, ability: 'clutch', face: S.faceOf('sg99', 'y00') };
  // 目立つ数値なし：格の plain だけ
  assert.equal(S.blurbOf(base), `${b.plain.rookie}${b.genre.y00}の${b.tier.rookie}`);
  // 勢いが高い・安定度が低い
  const hot = Object.assign({}, base, { buzz: 80, stability: 30 });
  assert.equal(S.blurbOf(hot), `${b.high.buzz}${b.genre.y00}の${b.tier.rookie}。${b.low.stability}`);
  // 歌唱力が高い大御所の演歌、低い数値は lowMax を超える（付けない）
  const vet = Object.assign({}, base, { genre: 'enka', appearances: 10, skill: 85, buzz: 45 });
  assert.equal(S.blurbOf(vet), `${b.high.skill}${b.genre.enka}の${b.tier.veteran}`);
  // 同じ値なら statOrder の前（人気と歌唱力が同じ高さなら人気）
  const tie = Object.assign({}, base, { popularity: 70, skill: 70 });
  assert.equal(S.blurbOf(tie), `${b.high.popularity}${b.genre.y00}の${b.tier.rookie}`);
  // 常連
  const reg = Object.assign({}, base, { appearances: 2 });
  assert.equal(S.blurbOf(reg), `${b.plain.regular}${b.genre.y00}の${b.tier.regular}`);
  // 名物歌手のキーが知らないものなら、新人と同じ作り方（star は false）
  const odd = Object.assign({}, hot, { star: 'unknownStar' });
  assert.equal(S.blurbOf(odd), S.blurbOf(hot));
  assert.equal(S.view(odd, []).star, false);
  // blurbOf は歌手を書き換えない
  const before = JSON.stringify(hot);
  S.blurbOf(hot);
  assert.equal(JSON.stringify(hot), before);
});

test('(2) blurb：seed 1〜100 の1〜5年目の全部の歌手（デビューした歌手も）で、上限の中・禁止語に当たらない・同じ歌手の同じ数値なら同じ文。新人の文は id によらない', () => {
  const byKey = new Map(); // 歌手の id と数値 → 文
  const byShape = new Map(); // 新人：ジャンル・出場回数・数値 → 文（id によらない）
  let count = 0;
  let debutSeen = 0;
  for (let seed = 1; seed <= 100; seed += 1) {
    let lastPhase = null;
    let lastYear = 0;
    visitYears(seed, 5, (s) => {
      if (s.phase === lastPhase && s.year === lastYear) return;
      lastPhase = s.phase;
      lastYear = s.year;
      for (const x of U.view(s).singers) {
        count += 1;
        assert.ok(typeof x.blurb === 'string' && x.blurb.length > 0, `seed ${seed} ${x.name}`);
        assert.ok(len(x.blurb) <= c.blurbMax, `seed ${seed} ${x.name}：${x.blurb}（${len(x.blurb)}字）`);
        const stats = STAT_KEYS.map((k) => x[k]).join(',');
        const key = `${seed}|${x.id}|${x.appearances}|${stats}`;
        if (byKey.has(key)) assert.equal(x.blurb, byKey.get(key), key);
        else {
          byKey.set(key, x.blurb);
          assert.deepEqual(badWords(x.blurb), [], x.blurb);
        }
        if (!x.star) {
          debutSeen += 1;
          const shape = `${x.genre}|${x.appearances}|${stats}`;
          if (byShape.has(shape)) assert.equal(x.blurb, byShape.get(shape), shape);
          else byShape.set(shape, x.blurb);
        }
      }
    });
  }
  assert.ok(count > 10000, `見た歌手 ${count}`);
  assert.ok(debutSeen > 500, `見た新人 ${debutSeen}`);
});

// ---------------------------------------------------------------------------
// (3) rank
// ---------------------------------------------------------------------------

test('(3) rank：人気のランク（ranks.popularity と同じ字。PO の判断 (5)）。showRanks が false なら null', () => {
  const s = untilPhase(U.create({ seed: 5 }), 'show');
  for (const x of U.view(s).singers) {
    assert.equal(x.rank, S.rankOf(x.popularity), x.name);
    assert.equal(x.rank, x.ranks.popularity);
  }
  const D = engineWith((cf) => {
    cf.singer.showRanks = false;
  });
  const v = D.engine.view(D.engine.create({ seed: 5 }));
  for (const x of v.singers) {
    assert.equal(x.rank, null);
    assert.equal(x.ranks, null);
  }
});

test('(3) genreShort・genreCard：config.genres の short（ジャンルのキーで引く）', () => {
  for (const x of U.view(U.create({ seed: 6 })).singers) {
    assert.equal(x.genreShort, config.genres.find((g) => g.key === x.genre).short, x.name);
    assert.equal(x.genreCard, { enka: '演歌', kayo: '歌謡曲', y90: '90年代', y00: '2000年代', y10: '2010年代', y20: '2020年代', now: '今年の曲' }[x.genre]); // T-735
  }
});

// ---------------------------------------------------------------------------
// (4) themeFit
// ---------------------------------------------------------------------------

// 12.10 の定義（T-721。前の期待：11.2 (q4) の、世代・ジャンル・格のどれか）：企画の相手 who のジャンルか格に当てはまる。相手のない企画はだれも合わない
function fitsByDefinition(x, theme) {
  return !!theme.who && ((theme.who.genres || []).includes(x.genre) || (theme.who.tiers || []).includes(x.tier));
}

test('(4) themeFit：企画が決まる前は全員 false。決まったあとは、その企画で 12.10 の定義どおり（どの phase でも）', () => {
  let trues = 0;
  let falses = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    visitYears(seed, 1, (s) => {
      if (s.choices.theme) return;
      for (const y of U.view(s).singers) assert.equal(y.themeFit, false, `seed ${seed} ${s.phase} ${y.name}`);
    });
    const start = U.create({ seed });
    for (const s of [start, untilPhase(start, 'show'), untilPhase(start, 'result')]) {
      for (const theme of config.plan.themes) {
        for (const y of U.view(withChoices(s, theme.id, null)).singers) {
          const want = fitsByDefinition(y, theme);
          assert.equal(y.themeFit, want, `seed ${seed} ${s.phase} ${theme.id} ${y.name}`);
          if (want) trues += 1;
          else falses += 1;
        }
      }
    }
  }
  assert.ok(trues > 0 && falses > 0, `合う ${trues}・合わない ${falses}`);
});

test('(4) themeFit：相手のいる企画には、合う歌手が3人以上いて、合わない歌手もいる。相手のいない企画はだれも合わない', () => {
  const NEED = 3; // 企画書16.9：相手のいる企画の need（T-802b で config の need はなくなった。数はそのまま見る）
  const s = U.create({ seed: 9 });
  for (const theme of config.plan.themes) {
    const v = U.view(withChoices(s, theme.id, null));
    const fit = v.singers.filter((x) => x.themeFit).length;
    if (theme.who) assert.ok(fit >= NEED && fit < v.singers.length, `${theme.id} 合う ${fit}組`);
    else assert.equal(fit, 0, `${theme.id} は相手のいない企画`);
    assert.equal(S.themeFit(s.singers[0], null), false);
  }
  assert.ok(config.plan.themes.some((t) => t.who) && config.plan.themes.some((t) => !t.who));
});

// ---------------------------------------------------------------------------
// (5) policy
// ---------------------------------------------------------------------------

// 企画の大きい字・決まりの文（文の数が決まりの数と同じことは plan-t721.test.mjs）
const bigOf = (theme) => Dopa.plan.textOf(theme, 'big');
function expectedLine(theme, host, target) {
  const tx = config.plan.policyTexts;
  const parts = [theme ? tx.theme.replace('{theme}', theme.name).replace('{big}', bigOf(theme)) : tx.none];
  if (host) parts.push(tx.host.replace('{host}', host.short));
  parts.push(tx.target.replace('{target}', Number(target).toFixed(config.rating.decimals)));
  return parts.join(tx.sep);
}

test('(5) policy：どの phase でも出る。決まる前はテーマ・司会が null で「企画はまだ決めていない」と目標。決まったあとはそのテーマと司会', () => {
  const { themes, hosts } = config.plan;
  let phases = new Set();
  let filled = 0;
  for (const seed of [1, 2, 3]) {
    visitYears(seed, 2, (s) => {
      phases.add(s.phase);
      const none = withChoices(s, null, null);
      if (!s.choices.theme) assert.deepEqual([s.phase, plain(U.view(s).policy)], [s.day ? 'plan' : 'year', plain(U.view(none).policy)], '決まるのは企画ルーレットを回したとき');
      assert.deepEqual(plain(U.view(none).policy), { theme: null, host: null, target: s.target, line: expectedLine(null, null, s.target) }, `seed ${seed} ${s.phase}`);
      assert.ok(U.view(none).policy.line.startsWith(config.plan.policyTexts.none));
      const drew = [themes.find((t) => t.id === s.choices.theme) || null, hosts.find((h) => h.id === s.choices.host) || null]; // 抽選で決まったもの（T-806）
      for (const [theme, host] of [drew, [themes[s.day % themes.length], hosts[s.day % hosts.length]], [themes[0], null], [null, hosts[0]]]) {
        const x = withChoices(s, theme && theme.id, host && host.id);
        assert.deepEqual(plain(U.view(x).policy), {
          theme: theme ? { id: theme.id, name: theme.name, big: bigOf(theme), text: Dopa.plan.textOf(theme, 'text'), favors: theme.who ? theme.who.label : '', ...plain(Dopa.plan.bonusFor(x, theme.id)) } : null, // air・repeat は T-723
          host: host ? { id: host.id, name: host.name } : null,
          target: s.target,
          line: expectedLine(theme, host, s.target),
        }, `seed ${seed} ${s.phase}`);
        filled += 1;
      }
    });
  }
  assert.deepEqual([...phases].sort(), ['cast', 'host', 'plan', 'result', 'show', 'sponsor', 'stage', 'year']);
  assert.ok(filled > 0);
});

test('(5) policy：例の形「企画：朱銀ガチ対決（接戦×1.5）｜司会：湊川ことり｜目標 xx.x%」。目標は view.target と同じ', () => {
  // T-802b：例の企画を「涙と感動の名曲（演歌×2）」から替えた（当たりの上乗せがなくなり、決まりの文が残るのは朱銀ガチ対決だけになった）
  const s = withChoices(U.create({ seed: 2 }), 'rivalry', 'pop');
  const p = U.view(s).policy;
  assert.equal(p.line, `企画：朱銀ガチ対決（接戦×1.5）｜司会：湊川ことり｜目標 ${s.target.toFixed(1)}%`);
  assert.equal(p.target, U.view(s).target);
  assert.deepEqual(plain(p.theme), { id: 'rivalry', name: '朱銀ガチ対決', big: '接戦×1.5', text: '朱組と銀組の接戦の上乗せが1.5倍', favors: '', ...plain(Dopa.plan.bonusFor(s, 'rivalry')) });
  assert.equal(U.view(withChoices(s, 'tear', null)).policy.theme.favors, '演歌・歌謡曲');
  assert.deepEqual(plain(p.host), { id: 'pop', name: '人気アナ 湊川ことり' });
});

// ---------------------------------------------------------------------------
// (6) star・face（11.7 (u2)）・rarity・ability（13.6。T-805。文の中身は lineup-t805.test.mjs）
// ---------------------------------------------------------------------------

test('(6) star・rarity・ability・face：名物歌手と新人（seed 1〜20 の1〜4年目）の全員でそろう。名物歌手は stars の珍しさ・能力・顔、ほかは出場回数の珍しさと state の写し。N の能力は null', () => {
  let stars = 0;
  let others = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    let lastYear = 0;
    visitYears(seed, 4, (s) => {
      if (s.year === lastYear) return;
      lastYear = s.year;
      const byId = Object.fromEntries(s.singers.map((y) => [y.id, y]));
      for (const x of U.view(s).singers) {
        const where = `seed ${seed} ${x.name}`;
        const st = byId[x.id];
        const row = c.stars.find((y) => y.key === st.star);
        assert.equal(x.star, !!row, where);
        assert.equal(x.rarity, row ? row.rarity : { rookie: 'N', regular: 'R', veteran: 'SR' }[x.tier], where);
        if (x.rarity === 'N') assert.equal(x.ability, null, where);
        else {
          assert.deepEqual(Object.keys(x.ability), ['key', 'label', 'text'], where);
          assert.equal(x.ability.key, row ? row.ability : st.ability, where);
        }
        assert.deepEqual(Object.keys(x.face), FACE_KEYS, where);
        for (const k of FACE_KEYS) assert.ok(Number.isInteger(x.face[k]) && x.face[k] >= 0 && x.face[k] < c.faceParts[k], `${where} ${k}`);
        assert.deepEqual(plain(x.face), plain(row ? row.face : st.face), where);
        if (row) stars += 1;
        else others += 1;
      }
    });
  }
  assert.ok(stars > 0 && others > 0, `名物歌手 ${stars}・ほか ${others}`);
});

test('(6) ability：知らない能力のキー・能力のない歌手では null。face がなければ null', () => {
  const s = U.create({ seed: 1 });
  const x = Object.assign({}, s.singers[0], { ability: 'unknownAbility' });
  assert.equal(S.view(x, []).ability, null);
  const y = Object.assign({}, s.singers[0]);
  delete y.ability;
  delete y.face;
  const vy = S.view(y, []);
  assert.equal(vy.ability, null);
  assert.equal(vy.face, null);
  // face は写し（view を書き換えても state は変わらない）
  const v = U.view(s);
  v.singers[0].face.hair = 99;
  assert.notEqual(s.singers.find((z) => z.id === v.singers[0].id).face.hair, 99);
});

// ---------------------------------------------------------------------------
// (7) 乱数を引かず state を書き換えない
// ---------------------------------------------------------------------------

test('(7) view（足した項目を含む）は乱数を引かず state を書き換えない。何度呼んでも同じ', () => {
  for (const phase of ['year', 'show', 'result', 'ending']) {
    const s = withChoices(untilPhase(U.create({ seed: 11 }), phase), 'next', 'doku');
    const before = JSON.stringify(s);
    const v1 = JSON.stringify(U.view(s));
    const v2 = JSON.stringify(U.view(s));
    assert.equal(JSON.stringify(s), before, phase);
    assert.equal(v1, v2, phase);
  }
});
