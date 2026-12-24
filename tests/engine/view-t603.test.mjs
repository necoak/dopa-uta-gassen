// 歌手の見せ方・テーマに合うか・今年の方針の view（T-603。企画書15.2・15.2a・15.5、docs/api.md 11.2 (q1)〜(q6)・11.7 (u2)、
// docs/backlog.md「T-603 の完了条件」）。どれも足すだけで、乱数を引かず state を書き換えない（M1 の C6。6E2）。
// (1) config：genres[].short、singer.blurbs（ひな形のどの組み合わせも blurbMax の中で禁止語に当たらない）、themes の favors と effectTexts、policyTexts、hosts の short
// (2) blurb：名物歌手は stars[].blurb、新人はひな形から（乱数なし・同じ数値なら同じ文）。seed 1〜100 の1〜5年目の全部の歌手で上限と禁止語
// (3) rank：人気のランク（PO の判断 (5)）。showRanks が false なら null
// (4) themeFit：テーマごとに 11.2 (q4) の定義どおり。企画会議の前は全員 false、plan のあいだは選んでいるテーマ、閉じたあとは決まったテーマ
// (5) policy：企画会議の前・あと、ケチ進行で司会が局アナに替わったあと、目標の数。binds は空
// (6) star・trait・face（11.7 (u2)）：名物歌手・新人・M5 の形の保存から続けた歌手のどれでもそろう。short は上限の中。知らない持ち味は null
// (7) view は乱数を引かず state を書き換えない

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { FORBIDDEN, HIDDEN } from '../../tools/check-words.mjs';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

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

// sim の AI（または1つ目の出せる操作）で stop まで遊ぶ。visit は1歩ごとの state を受け取る
function playUntil(E, state, stop, { policy, D, steps = 40000, visit } = {}) {
  let s = state;
  for (let i = 0; i < steps && !stop(s); i += 1) {
    if (visit) visit(s);
    const a = policy ? D.sim.decide(s, policy) : E.actions(s)[0];
    const r = E.apply(s, a);
    assert.ok(!r.events.some((e) => e.type === 'rejected'), `断られた操作 ${JSON.stringify(a)}`);
    s = r.state;
  }
  return s;
}

function untilPhase(s, phase, policy = 'balanced') {
  return playUntil(U, s, (x) => x.phase === phase || x.phase === 'ending', { policy, D: Dopa });
}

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

test('(1) plan.themes：favors（だれに効くか）があり、effectTexts は2つ（世代と、出来か話題性）。数値（effect）の世代・ジャンル・格の字が文に入る', () => {
  const genLabel = Object.fromEntries(config.generations.map((g) => [g.key, g.label]));
  const genreWord = { enka: '演歌', kayo: '歌謡曲', y90: '90年代', y00: '2000年代', y10: '2010年代', y20: '2020年代', now: '今年' };
  const effWord = { enka: '演歌', kayo: '歌謡曲', y90: '90', y00: '2000年代', y10: '2010年代', y20: '2020年代', now: '今年' };
  for (const t of config.plan.themes) {
    assert.ok(typeof t.favors === 'string' && t.favors.length > 0, t.id);
    assert.equal(t.effectTexts.length, 2, t.id);
    const gens = Object.keys(t.effect.generations || {});
    // 1つ目の文と favors：いちばん若い世代の字（「50代以上」「30代〜40代」の形）
    const first = genLabel[gens[0]];
    assert.ok(t.effectTexts[0].includes(first) && t.favors.includes(first), `${t.id} ${first}`);
    // 2つ目の文と favors：出来（grade）か話題性（buzz）のジャンル・格の字
    const part = t.effect.grade || t.effect.buzz;
    const tierWords = (part.tiers || []).map((k) => config.tiers.find((x) => x.key === k).label);
    // T-619（宿題 H-061 (2)。D-072）：favors と効き目の文は、どちらも画面の札の幅に収まる「90/2000年代」「演歌/歌謡曲」の形にそろえる
    // （前の期待：favors は「90年代/2000年代」、効き目の文は「演歌・歌謡曲」「90/2000年代」で、書き方が違っていた）
    for (const w of (part.genres || []).map((g) => effWord[g]).concat(tierWords)) assert.ok(t.favors.includes(w), `${t.id} favors ${w}`);
    for (const w of (part.genres || []).map((g) => effWord[g]).concat(tierWords)) assert.ok(t.effectTexts[1].includes(w), `${t.id} effectTexts ${w}`);
    // ジャンルが2つ以上なら「/」でつなぎ、続く「○○年代」は最後の1つだけ「年代」を付ける。favors と効き目の文で同じ字の並び
    const gw = (part.genres || []).map((g) => genreWord[g]);
    if (gw.length >= 2) {
      const run = gw.map((w, i) => (i < gw.length - 1 && /年代$/.test(w) && /年代$/.test(gw[i + 1]) ? w.replace(/年代$/, '') : w)).join('/');
      assert.ok(t.favors.includes(run), `${t.id} favors に「${run}」`);
      assert.ok(t.effectTexts[1].includes(run), `${t.id} effectTexts に「${run}」`);
      assert.ok(!t.favors.includes('・' + gw[1]) && !t.effectTexts[1].includes('・' + gw[1]), `${t.id} ジャンルの区切りは「/」`);
    }
    assert.ok(t.effectTexts[1].includes(t.effect.grade ? '出来' : '話題'), `${t.id} 出来か話題性の文`);
    for (const text of t.effectTexts.concat([t.favors])) assert.deepEqual(badWords(text), []);
  }
});

test('(1) plan.policyTexts と hosts[].short：方針の1行の部品がそろい、司会の短い名前は名前の中の字', () => {
  const tx = config.plan.policyTexts;
  for (const k of ['theme', 'none', 'host', 'target', 'sep']) assert.ok(typeof tx[k] === 'string' && tx[k].length > 0, k);
  assert.ok(tx.theme.includes('{theme}') && tx.theme.includes('{favors}'));
  assert.ok(tx.host.includes('{host}'));
  assert.ok(tx.target.includes('{target}'));
  for (const h of config.plan.hosts) assert.ok(h.short && h.name.includes(h.short), h.id);
});

test('(1) traits[].text：効き目の一文が名前どおりの効き目を言う（T-617 の式と食い違わない字）', () => {
  const text = Object.fromEntries(c.traits.map((t) => [t.key, t.text]));
  assert.match(text.clutch, /本番/);
  assert.match(text.clutch, /上/);
  assert.match(text.erratic, /失敗/);
  assert.match(text.erratic, /伝説の名演/);
  assert.match(text.scandal, /軽いトラブル/);
  assert.match(text.scandal, /話題性/);
  assert.match(text.scandal, /活動自粛.*ほかの歌手より多い/); // T-706（企画書16.5・16.7。(b15)）：活動自粛になりやすい（T-705 までの「降板のしやすさは同じ」は事実でなくなった）
  assert.match(text.youth, /10代・20代/);
  assert.match(text.broad, /どの世代/);
  assert.match(text.thrifty, /ギャラ/);
  assert.match(text.thrifty, /安定度/);
  assert.match(text.closer, /トリ・大トリ/);
  assert.match(text.closer, /ほかの出番では変わらない/);
  assert.match(text.soughtAfter, /断られ/);
  assert.match(text.soughtAfter, /発表で話題性/);
  for (const t of c.traits) assert.deepEqual(badWords(`${t.label} ${t.short} ${t.text}`), []);
});

// ---------------------------------------------------------------------------
// (2) blurb
// ---------------------------------------------------------------------------

test('(2) blurb：名物歌手は stars[].blurb（固定の文）。どのシードでも同じ', () => {
  for (const seed of [1, 2, 3, 77]) {
    const v = U.view(U.create({ seed }));
    for (const x of v.singers) {
      const st = c.stars.find((y) => y.name === x.name);
      assert.ok(st, x.name);
      assert.equal(x.star, true);
      assert.equal(x.blurb, st.blurb, x.name);
    }
  }
});

test('(2) blurb：新人の文は blurbs のひな形どおり（いちばん高い数値が highMin 以上なら high、届かなければ格の plain、いちばん低い数値が lowMax 以下なら low を付ける）', () => {
  const b = c.blurbs;
  const base = { id: 'sg99', name: 'x', genre: 'y00', appearances: 0, popularity: 50, skill: 50, buzz: 50, stability: 50, fee: 0.5, reach: [0.1, 0.2, 0.9, 0.3, 0.1, 0.05, 0.03], star: null, trait: 'clutch', face: S.faceOf('sg99', 'y00') };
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
    playUntil(U, U.create({ seed }), (x) => x.year > 5 || x.phase === 'ending', {
      policy: 'balanced',
      D: Dopa,
      visit: (s) => {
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
      },
    });
  }
  assert.ok(count > 10000, `見た歌手 ${count}`);
  assert.ok(debutSeen > 500, `見た新人 ${debutSeen}`);
});

// ---------------------------------------------------------------------------
// (3) rank
// ---------------------------------------------------------------------------

test('(3) rank：人気のランク（ranks.popularity と同じ字。PO の判断 (5)）。showRanks が false なら null', () => {
  const s = untilPhase(U.create({ seed: 5 }), 'offer');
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

test('(3) genreShort：config.genres の short（ジャンルのキーで引く）', () => {
  for (const x of U.view(U.create({ seed: 6 })).singers) {
    assert.equal(x.genreShort, config.genres.find((g) => g.key === x.genre).short, x.name);
  }
});

// ---------------------------------------------------------------------------
// (4) themeFit
// ---------------------------------------------------------------------------

// 11.2 (q4) の定義を、エンジンの式を使わずに数える（いちばん強く届く世代＝reach のいちばん大きい世代。同じなら若い世代）
function fitsByDefinition(x, theme) {
  const e = theme.effect;
  let best = 0;
  for (let g = 1; g < x.reach.length; g += 1) if (x.reach[g] > x.reach[best]) best = g;
  if (e.generations && config.generations[best].key in e.generations) return true;
  for (const part of [e.grade, e.buzz]) {
    if (!part) continue;
    if ((part.genres || []).includes(x.genre)) return true;
    if ((part.tiers || []).includes(x.tier)) return true;
  }
  return false;
}

test('(4) themeFit：企画会議の前は全員 false。plan のあいだは選んでいるテーマ（選び直すと変わる）、閉じたあとは決まったテーマで 11.2 (q4) の定義どおり', () => {
  let trues = 0;
  let falses = 0;
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    let s = U.create({ seed });
    // 企画会議の前（年の始め・予算会議）
    const pre = playUntil(U, s, (x) => x.phase === 'plan', {
      policy: 'balanced',
      D: Dopa,
      visit: (x) => {
        for (const y of U.view(x).singers) assert.equal(y.themeFit, false, `seed ${seed} ${x.phase} ${y.name}`);
      },
    });
    // plan を開いた直後。T-606（企画書15.3。docs/api.md 11.3 (r1')）：おすすめのテーマを選んだ状態で開くので、そのテーマで
    // （前の期待：テーマを選ぶ前なので全員 false）
    const opened = config.plan.themes.find((t) => t.id === U.view(pre).plan.recommended.theme);
    for (const y of U.view(pre).singers) assert.equal(y.themeFit, fitsByDefinition(y, opened));
    // テーマを選ぶたびに、そのテーマで
    for (const theme of config.plan.themes) {
      s = U.apply(pre, { type: 'pickTheme', theme: theme.id }).state;
      const v = U.view(s);
      for (const y of v.singers) {
        const want = fitsByDefinition(y, theme);
        assert.equal(y.themeFit, want, `seed ${seed} ${theme.id} ${y.name}`);
        if (want) trues += 1;
        else falses += 1;
      }
    }
    // 閉じたあと：決まったテーマ（年の終わりまで。結果の画面でも）
    const closed = playUntil(U, pre, (x) => x.phase !== 'plan', { policy: 'balanced', D: Dopa });
    const theme = config.plan.themes.find((t) => t.id === closed.choices.theme);
    playUntil(U, closed, (x) => x.year > 1 || x.phase === 'ending', {
      policy: 'balanced',
      D: Dopa,
      visit: (x) => {
        if (x.phase === 'plan') return;
        for (const y of U.view(x).singers) assert.equal(y.themeFit, fitsByDefinition(y, theme), `seed ${seed} ${x.phase} ${y.name}`);
      },
    });
  }
  assert.ok(trues > 0 && falses > 0, `合う ${trues}・合わない ${falses}`);
});

test('(4) themeFit：テーマごとに、合う歌手がいて、合わない歌手もいる（名物歌手16組で）', () => {
  const s = untilPhase(U.create({ seed: 9 }), 'plan');
  for (const theme of config.plan.themes) {
    const v = U.view(U.apply(s, { type: 'pickTheme', theme: theme.id }).state);
    const fit = v.singers.filter((x) => x.themeFit).length;
    assert.ok(fit > 0 && fit < v.singers.length, `${theme.id} 合う ${fit}組`);
    assert.equal(S.themeFit(s.singers[0], null), false);
  }
});

// ---------------------------------------------------------------------------
// (5) policy
// ---------------------------------------------------------------------------

function expectedLine(theme, host, target) {
  const tx = config.plan.policyTexts;
  const parts = [theme ? tx.theme.replace('{theme}', theme.name).replace('{favors}', theme.favors) : tx.none];
  if (host) parts.push(tx.host.replace('{host}', host.short));
  parts.push(tx.target.replace('{target}', Number(target).toFixed(config.rating.decimals)));
  return parts.join(tx.sep);
}

test('(5) policy：どの phase でも出る。企画会議の前（plan のあいだも）はテーマ・司会が null で「テーマはまだ決めていない」と目標。閉じたあとは決まったテーマと司会。binds は空', () => {
  for (const seed of [1, 2, 3]) {
    let s = U.create({ seed });
    const v0 = U.view(s);
    assert.deepEqual(plain(v0.policy), { theme: null, host: null, target: s.target, line: expectedLine(null, null, s.target), binds: [] });
    assert.ok(v0.policy.line.startsWith(config.plan.policyTexts.none));
    s = untilPhase(s, 'plan');
    s = U.apply(s, { type: 'pickTheme', theme: 'tear' }).state;
    assert.equal(U.view(s).policy.theme, null, 'plan のあいだはまだ決まっていない');
    let seen = 0;
    playUntil(U, s, (x) => x.year > 1 || x.phase === 'ending', {
      policy: 'balanced',
      D: Dopa,
      visit: (x) => {
        const p = plain(U.view(x).policy);
        const theme = x.choices.theme ? config.plan.themes.find((t) => t.id === x.choices.theme) : null;
        const host = x.choices.host ? config.plan.hosts.find((h) => h.id === x.choices.host) : null;
        assert.deepEqual(p, {
          theme: theme ? { id: theme.id, name: theme.name, favors: theme.favors } : null,
          host: host ? { id: host.id, name: host.name } : null,
          target: x.target,
          line: expectedLine(theme, host, x.target),
          binds: plain(Dopa.binds.policyRows(x)), // T-707（docs/api.md 12.5）：契約した会社の縛り。中身は breaks-t707.test.mjs
        }, `seed ${seed} ${x.phase}`);
        if (theme) seen += 1;
      },
    });
    assert.ok(seen > 0);
  }
});

test('(5) policy：例の形「テーマ：涙と感動の名曲（50代以上・演歌/歌謡曲が強い）｜司会：早瀬あかり｜目標 xx.x%」', () => {
  let s = untilPhase(U.create({ seed: 2 }), 'plan');
  s = U.apply(s, { type: 'pickTheme', theme: 'tear' }).state;
  s = U.apply(s, { type: 'pickHost', host: 'pop' }).state;
  s = U.apply(s, { type: 'proceed' }).state;
  const p = U.view(s).policy;
  assert.equal(p.line, `テーマ：涙と感動の名曲（50代以上・演歌/歌謡曲が強い）｜司会：早瀬あかり｜目標 ${s.target.toFixed(1)}%`);
  assert.deepEqual(plain(p.theme), { id: 'tear', name: '涙と感動の名曲', favors: '50代以上・演歌/歌謡曲が強い' });
  assert.deepEqual(plain(p.host), { id: 'pop', name: '人気アナ 早瀬あかり' });
});

test('(5) policy：ケチ進行で司会を局アナに替えると、host と line が替わった司会になる。目標は年をまたいで view.target と同じ', () => {
  let found = 0;
  for (let seed = 1; seed <= 400 && found < 3; seed += 1) {
    let s = U.create({ seed });
    s = playUntil(U, s, (x) => x.phase === 'cut' || x.year > 2 || x.phase === 'ending', { policy: 'balanced', D: Dopa });
    if (s.phase !== 'cut' || !s.choices.host) continue;
    const opt = Dopa.money.cutOptions(s).find((o) => o.kind === 'host');
    if (!opt) continue;
    const t = U.apply(s, { type: 'cut', id: opt.id }).state;
    const anchor = config.plan.hosts.find((h) => h.anchor);
    assert.equal(t.choices.host, anchor.id);
    const p = U.view(t).policy;
    assert.deepEqual(plain(p.host), { id: anchor.id, name: anchor.name });
    assert.ok(p.line.includes(config.plan.policyTexts.host.replace('{host}', anchor.short)), p.line);
    assert.equal(p.target, U.view(t).target);
    found += 1;
  }
  assert.ok(found >= 1, `司会を替えたケチ進行 ${found}`);
});

// T-606（企画書15.3。docs/api.md 11.3 (r1')）：開いた直後はおすすめのテーマが picked（前の期待：picked はどれも false）
test('(6) plan.themes[].favors：view の plan に config の favors が入る（effects・picked は前のまま）', () => {
  const s = untilPhase(U.create({ seed: 3 }), 'plan');
  const v = U.view(s);
  const rec = v.plan.recommended.theme;
  assert.deepEqual(plain(v.plan.themes), config.plan.themes.map((t) => ({ id: t.id, name: t.name, effects: t.effectTexts, picked: t.id === rec, favors: t.favors })));
});

// ---------------------------------------------------------------------------
// (6) star・trait・face（11.7 (u2)）
// ---------------------------------------------------------------------------

function checkTraitFace(x, where) {
  assert.equal(typeof x.star, 'boolean', where);
  assert.ok(x.trait, `${where} trait`);
  assert.deepEqual(Object.keys(x.trait).sort(), ['key', 'label', 'short', 'text']);
  const t = c.traits.find((y) => y.key === x.trait.key);
  assert.ok(t, `${where} ${x.trait.key}`);
  assert.deepEqual(plain(x.trait), { key: t.key, label: t.label, short: t.short, text: t.text });
  assert.ok(len(x.trait.short) <= c.traitShortMax, where);
  assert.deepEqual(Object.keys(x.face), FACE_KEYS, where);
  for (const k of FACE_KEYS) assert.ok(Number.isInteger(x.face[k]) && x.face[k] >= 0 && x.face[k] < c.faceParts[k], `${where} ${k}`);
}

test('(6) star・trait・face：名物歌手と新人（seed 1〜20 の1〜4年目）の全員でそろう。名物歌手は stars の持ち味と顔、新人は state の写し', () => {
  let stars = 0;
  let debuts = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    let lastYear = 0;
    playUntil(U, U.create({ seed }), (x) => x.year > 4 || x.phase === 'ending', {
      policy: 'balanced',
      D: Dopa,
      visit: (s) => {
        if (s.year === lastYear) return;
        lastYear = s.year;
        const byId = Object.fromEntries(s.singers.map((y) => [y.id, y]));
        for (const x of U.view(s).singers) {
          checkTraitFace(x, `seed ${seed} ${x.name}`);
          const st = byId[x.id];
          assert.equal(x.trait.key, st.trait);
          assert.deepEqual(plain(x.face), plain(st.face));
          assert.equal(x.star, typeof st.star === 'string');
          if (x.star) {
            const row = c.stars.find((y) => y.key === st.star);
            assert.equal(x.trait.key, row.trait);
            assert.deepEqual(plain(x.face), plain(row.face));
            stars += 1;
          } else debuts += 1;
        }
      },
    });
  }
  assert.ok(stars > 0 && debuts > 0, `名物歌手 ${stars}・新人 ${debuts}`);
});

test('(6) star・trait・face：M5 の形の保存（持ち味・顔・名物歌手の印のない歌手）から続けた歌手でもそろう（star は false、blurb は作る文）', () => {
  let checked = 0;
  for (let seed = 1; seed <= 4; seed += 1) {
    let s = playUntil(U, U.create({ seed }), (x) => (x.year === 2 && x.phase === 'year' && x.day === 0) || x.phase === 'ending', { policy: 'balanced', D: Dopa });
    if (s.phase === 'ending') continue;
    const run = Dopa.save.toRun(s);
    for (const x of run.singers) {
      delete x.star;
      delete x.trait;
      delete x.face;
    }
    const t = Dopa.save.resume(Dopa.save.parse(Dopa.save.serialize({ best: null, run })).run);
    for (const x of U.view(t).singers) {
      checkTraitFace(x, `seed ${seed} ${x.name}`);
      assert.equal(x.star, false);
      assert.equal(x.blurb, S.blurbOf(Object.assign({}, t.singers.find((y) => y.id === x.id), { star: null })));
      assert.ok(len(x.blurb) <= c.blurbMax);
      checked += 1;
    }
  }
  assert.ok(checked > 0);
});

test('(6) trait：知らない持ち味のキー・持ち味のない歌手では null。face がなければ null', () => {
  const s = U.create({ seed: 1 });
  const x = Object.assign({}, s.singers[0], { trait: 'unknownTrait' });
  assert.equal(S.view(x, []).trait, null);
  const y = Object.assign({}, s.singers[0]);
  delete y.trait;
  delete y.face;
  const vy = S.view(y, []);
  assert.equal(vy.trait, null);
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
  for (const phase of ['year', 'plan', 'offer', 'announce', 'result']) {
    let s = untilPhase(U.create({ seed: 11 }), phase);
    if (phase === 'plan') s = U.apply(s, { type: 'pickTheme', theme: 'next' }).state;
    const before = JSON.stringify(s);
    const v1 = JSON.stringify(U.view(s));
    const v2 = JSON.stringify(U.view(s));
    assert.equal(JSON.stringify(s), before, phase);
    assert.equal(v1, v2, phase);
  }
});
