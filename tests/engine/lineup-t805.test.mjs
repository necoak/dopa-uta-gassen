// 歌手の珍しさ・特殊能力・ポジションの向き・約50人の顔ぶれ・本番へのつなぎ（T-805。企画書17.7、docs/api.md 13.3・13.6・13.7、
// docs/backlog.md「M8 の計画」T-805 の完了条件1〜4、D-107・D-108）。期待する決まりは、見本 docs/mock/gacha-3.html の表を手で写した。
// 完了条件5（人気・話題の傾きが 0）は config.test.js、本番の式は show-formula-t802.test.mjs（上乗せは差しかえる。本物の上乗せはここだけが見る）

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { FORBIDDEN, HIDDEN } from '../../tools/check-words.mjs';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { playYears } = require('../helpers/play-years.js');
const { withChoices } = require('../helpers/choices.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const S = Dopa.singers;
const L = Dopa.lineup;
const config = structuredClone(Dopa.config);
const G = config.gacha;
const plain = (v) => JSON.parse(JSON.stringify(v));
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

const GENRES = ['enka', 'kayo', 'y90', 'y00', 'y10', 'y20', 'now'];
const POSITIONS = ['opening1', 'opening2', 'first', 'bridge', 'event', 'late', 'tori', 'ootori'];

// 名物歌手の珍しさ（見本の歌手の表）
const STAR_RARITY = {
  SSR: ['黒潮 剛平', '笑窪 まどか', 'シルバーラグーン', 'ポカポカ日曜日', 'ミント彗星', '夜更かし同盟', '旬野 ミライ'],
  SR: ['水琴 しぐれ', '堅田 みのる', '空模様シスターズ', '騒木 タケル', '普段着ドライブ', '灯野 ルイ', '波線 ハルカ', 'ゴシップキャンディ', 'まいにちスニーカー'],
};

// 見た目を決めた歌手。珍しさは出場回数（N 0・R 1〜5・SR 6〜）か名物歌手で決まる
const singer = (o) => Object.assign({ id: 'sg90', name: '足場', genre: 'y90', appearances: 1, popularity: 50, skill: 55, buzz: 50, stability: 50, reach: [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5], star: null, ability: null }, o);
const abilityRow = (key) => G.abilities.find((a) => a.key === key);

// 本番まで。patch は、歌手ガチャで8組が決まったところで state を書き換える。企画・司会・演出・約束の効き目（T-806。draw-t806.test.mjs が見る）は外す
function toShow(D, seed, patch) {
  let s = D.engine.create({ seed });
  const go = () => (s = D.engine.apply(s, D.engine.actions(s)[0]).state);
  for (let i = 0; i < 500 && !(s.phase === 'year' && s.day > 0); i += 1) go();
  s = withChoices(s, null, null);
  if (patch) patch(s);
  for (let i = 0; i < 500 && s.phase !== 'show'; i += 1) go();
  assert.equal(s.phase, 'show');
  return s;
}
function runShow(D, s) {
  const performed = [];
  let ended = null;
  for (let x = s; !ended; ) {
    const r = D.engine.apply(x, { type: 'perform' });
    performed.push(r.events[0]);
    ended = r.events.find((e) => e.type === 'showEnded') || null;
    x = r.state;
    if (ended) return { performed, ended, state: x };
  }
  return null;
}

// ---------------------------------------------------------------------------
// 1. 顔ぶれと珍しさ
// ---------------------------------------------------------------------------

test('(1) 名物歌手16組の珍しさは見本のとおり（SSR 7・SR 9）。出場回数が増えても変わらない', () => {
  const got = { SSR: [], SR: [] };
  for (const s of U.create({ seed: 1 }).singers.filter((x) => x.star)) {
    got[S.rarityOf(s)].push(s.name);
    for (const appearances of [0, 1, 40]) assert.equal(S.rarityOf(Object.assign({}, s, { appearances })), S.rarityOf(s));
  }
  assert.deepEqual(got, STAR_RARITY);
});

test('(1) ほかの歌手の珍しさは、出場回数だけで N → R → SR と上がる（SSR にはならない）', () => {
  const at = (n) => S.rarityOf(singer({ appearances: n }));
  assert.deepEqual([0, 1, 2, 5, 6, 30].map(at), ['N', 'R', 'R', 'R', 'SR', 'SR']);
});

test('(1) シード1〜50を20年：どの年も約50人で、SSR 4人以上・SR 8人以上がいる。N もなくならない。同じ年に同じ名前がない', () => {
  const low = { size: Infinity, N: Infinity, SR: Infinity, SSR: Infinity };
  let years = 0;
  for (let seed = 1; seed <= 50; seed += 1) {
    playYears(U, seed, 20, {
      onResult: (s) => {
        const count = { size: s.singers.length, N: 0, R: 0, SR: 0, SSR: 0 };
        for (const x of s.singers) count[S.rarityOf(x)] += 1;
        for (const k of Object.keys(low)) low[k] = Math.min(low[k], count[k]);
        assert.ok(count.size >= config.growth.roster.min && count.size <= config.growth.roster.max, `シード ${seed} ${s.year}年目 ${count.size}人`);
        assert.equal(new Set(s.singers.map((x) => x.name)).size, count.size, `シード ${seed} ${s.year}年目に同じ名前`);
        years += 1;
      },
    });
  }
  assert.equal(years, 50 * 20);
  assert.ok(low.SSR >= 4 && low.SR >= 8 && low.N >= 1, JSON.stringify(low));
});

// ---------------------------------------------------------------------------
// 2. 特殊能力
// ---------------------------------------------------------------------------

test('(2) 能力は8つ。名前と文は見本のとおりで、文の数は config の数で埋まる。禁止語に当たらない', () => {
  const view = (key) => plain(S.abilityView(singer({ ability: key })));
  const want = [
    ['closer', '大トリの貫禄', 'トリ・大トリで +6'],
    ['clutch', '本番で化ける', '本番で50%の確率で +10'],
    ['erratic', 'ムラがある', '本番で +12 か −4'],
    ['scandal', 'お騒がせ', '80%で +6、20%で −8'],
    ['youth', '若者に刺さる', '歌い出し・イベントで +6'],
    ['broad', 'お茶の間の顔', 'どのポジションでも合う'],
    ['planner', '段取り上手', '出ると引き直し券 +1枚'],
    ['soughtAfter', '引く手あまた', '番組全体 +0.7'],
  ];
  assert.deepEqual(G.abilities.map((a) => a.key), want.map((x) => x[0]));
  for (const [key, label, text] of want) assert.deepEqual(view(key), { key, label, text });
  const D = loadEngine();
  D.config.gacha.abilities.find((a) => a.key === 'closer').effect.add = 9;
  assert.equal(D.singers.abilityView(singer({ ability: 'closer' })).text, 'トリ・大トリで +9');
  const res = FORBIDDEN.flatMap((g) => g.words.map((w) => new RegExp(w.pattern, 'iu'))).concat(HIDDEN.words.length ? new RegExp(HIDDEN.words.join('|'), 'u') : []);
  const words = [...G.abilities.map((a) => a.label + view(a.key).text), ...plain(L.positionViews()).map((p) => Object.values(p).join())];
  for (const w of words) assert.ok(!res.some((re) => re.test(w.normalize('NFKC'))), w);
});

test('(2) 能力は R 以上だけが使える。初出場の N は、本番に出ると翌年 R になって能力が付く。出なければ N のまま', () => {
  for (const a of G.abilities) {
    assert.equal(S.abilityOf(singer({ appearances: 0, ability: a.key })), null);
    for (const appearances of [1, 6]) assert.equal(S.abilityOf(singer({ appearances, ability: a.key })).key, a.key);
  }
  let went = 0;
  let stayed = 0;
  for (let seed = 1; seed <= 15; seed += 1) {
    playYears(U, seed, 4, {
      onNextYear: (before, r) => {
        const cast = new Set(before.cast.map((c) => c.id));
        const views = Object.fromEntries(U.view(r.state).singers.map((x) => [x.id, x]));
        for (const x of U.view(before).singers.filter((y) => y.rarity === 'N')) {
          assert.equal(x.ability, null);
          const next = views[x.id];
          if (!next) continue; // 引退した
          assert.equal(next.rarity, cast.has(x.id) ? 'R' : 'N', `シード ${seed} ${x.name}`);
          assert.equal(!!next.ability, cast.has(x.id));
          if (cast.has(x.id)) went += 1;
          else stayed += 1;
        }
      },
    });
  }
  assert.ok(went > 50 && stayed > 50, `R になった ${went}・N のまま ${stayed}`);
});

// ---------------------------------------------------------------------------
// 3. ポジションと向き
// ---------------------------------------------------------------------------

test('(3) ポジションは8つ。名前と重みは見本のとおりで、短い注は言葉（T-821 で ◎○△ をやめた。企画書17.9 (6)）。組の数が8でなくても、最後の2組はトリと大トリ', () => {
  const v = plain(L.positionViews());
  assert.deepEqual(v.map((p) => [p.key, p.label, p.note]), [
    ['opening1', '歌い出し1', '若い曲が合う'],
    ['opening2', '歌い出し2', '若い曲が合う'],
    ['first', '前半の山', '90・2000年代が合う'],
    ['bridge', 'つなぎ', 'だれでもよい'],
    ['event', 'イベント', '今どきの曲が合う'],
    ['late', '終盤', '演歌・歌謡が合う'],
    ['tori', 'トリ', '大物が合う・1.2倍'],
    ['ootori', '大トリ', '大物が合う・1.5倍'],
  ]);
  assert.deepEqual(G.positions.map((p) => p.weight), [1, 1, 1, 1, 1, 1, 1.2, 1.5]);
  assert.ok(v.every((p) => p.text && !/[{}]|null|undefined/.test(p.text + p.note)));
  assert.equal(v[7].text, '番組の最後で、いちばん大事。出場3回以上の大物が合う。初出場は合わない（SSRは別）。力が1.5倍');
  const line = (n) => Array.from({ length: n }, (_, i) => L.positionAt(i, n).key);
  assert.deepEqual(line(8), POSITIONS);
  assert.deepEqual(line(7), ['opening1', 'opening2', 'first', 'bridge', 'event', 'tori', 'ootori']);
  assert.deepEqual(line(1), ['ootori']);
  assert.deepEqual(line(10).slice(-3), ['late', 'tori', 'ootori']);
});

// 向き ◎○△（見本の決まりを手で写した表）。はじめの6つはジャンルで、トリと大トリは出場回数で決まる
const MARKS = ['△', '○', '◎'];
const FIT = {
  //     歌い出し1・2、前半の山、つなぎ、イベント、終盤
  enka: '△△○○△◎',
  kayo: '△△○○△◎',
  y90: '○○◎○○○',
  y00: '○○◎○○○',
  y10: '○○○○◎△',
  y20: '◎◎○○◎△',
  now: '◎◎○○◎△',
};

test('(3) 向き：全ジャンル × 全ポジション × 出場回数が、見本の表のとおり。トリ・大トリは3回以上◎・1〜2回○・初出場△（SSRなら○）', () => {
  const ssr = config.singer.stars.find((x) => x.rarity === 'SSR').key;
  for (const genre of GENRES) {
    for (const [appearances, star, closing] of [[0, null, '△'], [1, null, '○'], [2, null, '○'], [3, null, '◎'], [12, null, '◎'], [0, ssr, '○'], [2, ssr, '○'], [3, ssr, '◎']]) {
      const s = singer({ genre, appearances, star });
      const got = G.positions.map((p) => MARKS[L.fitOf(s, p)]).join('');
      assert.equal(got, FIT[genre] + closing + closing, `${genre} 出場${appearances}回${star ? '（SSR）' : ''}`);
      // お茶の間の顔は、どこでも◎（N のうちは使えない）
      const broad = G.positions.map((p) => MARKS[L.fitOf(singer({ genre, appearances, star, ability: 'broad' }), p)]).join('');
      assert.equal(broad, S.rarityOf(s) === 'N' ? got : '◎'.repeat(8));
    }
  }
});

// ---------------------------------------------------------------------------
// 4. 本番へのつなぎ
// ---------------------------------------------------------------------------

const POWER = { N: 3, R: 6, SR: 10, SSR: 16 };
const RATE = { '△': 0.5, '○': 1, '◎': 1.5 };
const WEIGHT = [1, 1, 1, 1, 1, 1, 1.2, 1.5];
const r1 = (v) => Math.round(v * 10) / 10;
const state = (o) => Object.assign({ seed: 5, year: 2, choices: { theme: null, host: null } }, o);

test('(4) 1組の上乗せ＝力 × 向き × ポジションの重さ ＋ 能力（場所の合うときだけ）。珍しさ × ポジション × 運のない能力の全部で', () => {
  const add = { closer: [0, 0, 0, 0, 0, 0, 6, 6], youth: [6, 6, 0, 0, 6, 0, 0, 0] };
  const act = Dopa.show.actBoost(state());
  for (const genre of GENRES) {
    for (const [appearances, star, closing] of [[0, null, '△'], [2, null, '○'], [9, null, '◎'], [2, config.singer.stars.find((x) => x.rarity === 'SSR').key, '○']]) {
      for (const ability of [null, 'closer', 'youth', 'broad', 'planner', 'soughtAfter']) {
        const s = singer({ genre, appearances, star, ability });
        const rarity = S.rarityOf(s);
        for (let i = 0; i < 8; i += 1) {
          const mark = ability === 'broad' && rarity !== 'N' ? '◎' : (FIT[genre] + closing + closing)[i];
          const extra = rarity !== 'N' && add[ability] ? add[ability][i] : 0;
          assert.equal(act(s, i, 8), r1(POWER[rarity] * RATE[mark] * WEIGHT[i] + extra), `${rarity} ${genre} ${ability} ${i + 1}組目`);
        }
      }
    }
  }
});

test('(4) 企画の倍率は力だけに掛かり（相手 who の合う人だけ）、夏フェスの分は当たった歌手だけに足す。どちらもなければ1倍・0（中身は T-806）', () => {
  const D = loadEngine();
  D.config.plan.themes.push({ id: 'x2', name: '', who: null, need: 0, rules: [{ kind: 'power', times: 2, who: { genres: ['enka'] } }] });
  const s = singer({ genre: 'enka', appearances: 9, ability: 'closer' }); // SR 10・大トリ ◎1.5 × 1.5 ＋ 6
  const at = (x, who = s) => D.show.actBoost(state(x))(who, 7, 8);
  const theme = { theme: 'x2', host: null };
  assert.equal(at({}), 28.5);
  assert.equal(at({ choices: theme }), 51, '力だけが2倍');
  assert.equal(at({ choices: theme }, Object.assign({}, s, { genre: 'y90' })), 28.5, '相手でない歌手には効かない');
  assert.equal(at({ gacha: { festId: s.id } }), 32.5);
  assert.equal(at({ gacha: { festId: 'sg1' } }), 28.5);
});

test('(4) 上乗せは、その組の時間の視聴率にそのまま入る。番組全体の能力は、全部の時間に足す（出場者だけ。extras に1行ずつ）', () => {
  const none = loadEngine();
  none.show.actBoost = () => () => 0;
  none.lineup.programItems = () => [];
  let withAll = 0;
  let acts = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = toShow(Dopa, seed);
    const all = s.cast.map((c) => s.singers.find((x) => x.id === c.id)).filter((x) => S.rarityOf(x) !== 'N' && x.ability === 'soughtAfter');
    const [got, base] = [runShow(Dopa, s), runShow(none, s)];
    got.performed.forEach((p, i) => {
      const want = p.boost + 0.7 * all.length;
      assert.ok(p.boost > 0 || p.luck, `シード ${seed}`);
      p.curve.forEach((x, k) => {
        const us = base.performed[i].curve[k].us;
        if (us + want < config.show.clamp[1] && us > config.show.clamp[0]) assert.ok(near(x.us - us, want, 0.11), `シード ${seed} ${i + 1}組目：${x.us} − ${us} は ${want} のはず`);
      });
      acts += 1;
    });
    const items = plain(U.view(s).show.extraItems).filter((x) => x.kind === 'ability');
    assert.deepEqual(items, plain(all.map((x) => ({ kind: 'ability', text: `${x.name}の「引く手あまた」（全体 +0.7）`, value: 0.7 }))));
    if (all.length) withAll += 1;
  }
  assert.ok(acts === 160 && withAll >= 3, `全体の能力のある年 ${withAll}`);
});

test('(4) 運のある能力：当たりと外れの両方が出て、割合は config のとおり。シード・年・歌手の id だけで決まる（だれと出ても・何番目でも・何度聞いても同じ）', () => {
  const want = { clutch: [0.5, 10, 0], erratic: [0.5, 12, -4], scandal: [0.8, 6, -8] };
  for (const [ability, [prob, hit, miss]] of Object.entries(want)) {
    const s = singer({ ability }); // R 6・○
    let won = 0;
    const n = 4000;
    for (let seed = 1; seed <= n; seed += 1) {
      const st = state({ seed, year: 1 + (seed % 5) });
      const luck = L.luckOf(st, s);
      assert.deepEqual(plain(luck), { won: luck.won, value: luck.won ? hit : miss });
      if (luck.won) won += 1;
      if (seed > 60) continue;
      const other = Object.assign({}, st, { rng: seed * 977, cast: [], order: ['x'], choices: { theme: 'tear', host: 'big' } });
      assert.deepEqual(plain(L.luckOf(other, Object.assign({}, s, { popularity: 90, skill: 10, name: '別の名前' }))), plain(luck));
      for (const i of [3, 7]) assert.equal(Dopa.show.actBoost(st)(s, i, 8), r1(6 * WEIGHT[i] + luck.value));
    }
    assert.ok(near(won / n, prob, 4 * Math.sqrt((prob * (1 - prob)) / n)), `${ability} ${won / n}`);
    const diff = (a, b) => Array.from({ length: 60 }, (_, k) => L.luckOf(a(k + 1), b(k + 1)).won).filter((w, k) => w !== L.luckOf(state({ seed: k + 1 }), s).won).length;
    assert.ok(diff((k) => state({ seed: k, year: 3 }), () => s) > 5, '年でも変わる');
    assert.ok(diff((k) => state({ seed: k }), () => Object.assign({}, s, { id: 'sg91' })) > 5, '歌手でも変わる');
  }
  assert.equal(L.luckOf(state(), singer({ ability: 'closer' })), null);
  assert.equal(L.luckOf(state(), singer({ ability: 'clutch', appearances: 0 })), null, 'N は能力なし');
});

test('(4) 運は state.rng を進めない：同じ8組で、能力の当たり外れが変わっても、8組の出来・得点・乱数の続きは同じ。performed の luck に、当たり外れと数が出る', () => {
  const D = loadEngine();
  const LUCKY = ['clutch', 'erratic', 'scandal'];
  const arm = (s) => s.cast.forEach((c, i) => Object.assign(s.singers.find((x) => x.id === c.id), { star: null, appearances: 1, ability: LUCKY[i % 3] }));
  const seen = { won: 0, lost: 0 };
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = toShow(D, seed, arm);
    const runs = [1, 0].map((prob) => {
      for (const a of D.config.gacha.abilities) if (a.effect.luck) a.effect.luck.prob = prob;
      return runShow(D, s);
    });
    const shape = (r) => plain([r.performed.map((p) => [p.singerId, p.grade, p.score, p.scores]), r.ended.winner, r.state.rng]);
    assert.deepEqual(shape(runs[0]), shape(runs[1]), `シード ${seed}`);
    runs.forEach((r, k) => r.performed.forEach((p) => assert.equal(p.luck.won, k === 0)));
    assert.ok(runs[0].ended.avgRating > runs[1].ended.avgRating);
    // 本物の確率で
    for (const p of runShow(Dopa, s).performed) {
      const { luck } = abilityRow(s.singers.find((x) => x.id === p.singerId).ability).effect;
      assert.deepEqual(plain(p.luck), { won: p.luck.won, value: p.luck.won ? luck.hit : luck.miss });
      seen[p.luck.won ? 'won' : 'lost'] += 1;
    }
  }
  assert.ok(seen.won > 10 && seen.lost > 10, JSON.stringify(seen));
  // 運のない能力・N では null
  const p = runShow(Dopa, toShow(Dopa, 3, (s) => s.cast.forEach((c) => (s.singers.find((x) => x.id === c.id).ability = 'broad')))).performed;
  assert.ok(p.every((x) => x.luck === null));
});

test('(4) 本番で歌うまで、当たり外れは view・actions・イベントに出ない：当たりの年と外れの年で、同じ見え方（上乗せは期待値）', () => {
  // 8組が決まったあと、4組目に「ムラがある」を持たせ、その人の当たり外れだけを決めた2つのエンジンで、同じ年を歩く
  let id = null;
  const make = (won) => {
    const D = loadEngine();
    const real = D.lineup.luckOf;
    D.lineup.luckOf = (st, s) => (s.id === id ? { won, value: won ? 12 : -4 } : real(st, s));
    return D;
  };
  const [win, lose] = [make(true), make(false)];
  let checked = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    const arm = (s) => Object.assign(s.singers.find((x) => x.id === s.cast[3].id), { star: null, appearances: 1, ability: 'erratic' });
    let a = win.engine.create({ seed });
    while (!(a.phase === 'cast' && a.gacha.stage === 'done')) a = win.engine.apply(a, win.engine.actions(a)[0]).state;
    a = withChoices(a, null, null); // 企画と司会の分は足さない
    a.gacha.festId = null;
    id = a.cast[3].id;
    arm(a);
    let b = plain(a);
    const slot = (v) => v.show && v.show.slots.find((x) => x.singerId === id);
    for (let i = 0; i < 500; i += 1) {
      assert.deepEqual(plain(win.engine.view(a)), plain(lose.engine.view(b)), `シード ${seed} ${a.phase} ${a.day}`);
      if (a.phase === 'show') {
        const s = a.singers.find((x) => x.id === id);
        assert.equal(slot(win.engine.view(a)).boost, r1(6 * RATE[FIT[s.genre][3]] + 4 + Dopa.plan.actAdd(a, s, 'bridge')), '期待値（＋12 と −4 の真ん中）');
        checked += 1;
      }
      const act = win.engine.actions(a)[0];
      assert.deepEqual(plain(act), plain(lose.engine.actions(b)[0]));
      const [x, y] = [win.engine.apply(a, act), lose.engine.apply(b, act)];
      if (x.events[0].type === 'performed' && x.events[0].singerId === id) {
        assert.equal(r1(x.events[0].boost - y.events[0].boost), 16);
        assert.deepEqual([x.events[0].luck.won, y.events[0].luck.won], [true, false]);
        break;
      }
      assert.deepEqual(plain(x.events), plain(y.events));
      [a, b] = [x.state, y.state];
    }
  }
  assert.equal(checked, 8 * 4);
});

test('(4) 能力は出来の確率を変えない（持ち味の寄せは T-805 でなくした）', () => {
  const s = toShow(Dopa, 4);
  const who = s.singers.find((x) => x.id === s.order[7]);
  const want = plain(Dopa.show.gradeProbs(s, Object.assign({}, who, { ability: null })));
  for (const a of G.abilities) assert.deepEqual(plain(Dopa.show.gradeProbs(s, Object.assign({}, who, { ability: a.key }))), want, a.key);
});
