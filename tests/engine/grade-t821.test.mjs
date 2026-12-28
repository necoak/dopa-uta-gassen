// 歌手の行の総合の評価（view.lineup.rows[].grade）と、◎○△ をやめた言葉、8組の結論（T-821。企画書17.9 (4)(6)(7)・D-137）。
// 評価は「その行を引き直したとき、いまより力が上の人が出る確率」。ここでは、本当の引き直しを何千回も引いた割合と、手で組んだくじの両方と比べる

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const G = structuredClone(Dopa.config).gacha;
const plain = (v) => JSON.parse(JSON.stringify(v));
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const ORDER = ['weak', 'normal', 'good', 'best'];
const levelOf = (row) => ORDER.indexOf(row.grade.key);

function to(D, seed, phase, stage = 'done') {
  let s = D.engine.create({ seed });
  for (let i = 0; i < 3000 && !(s.phase === phase && s.gacha.stage === stage); i += 1) s = D.engine.apply(s, D.engine.actions(s)[0]).state;
  assert.equal(s.phase, phase);
  return s;
}
const lineup = (D, s) => D.engine.view(s).lineup;

// 評価の段を細かくして、確率そのものを読めるようにしたエンジン（段は 1/STEPS ずつ。key は確率の下の端）
const STEPS = 10000;
const fine = loadEngine();
fine.config.gacha.grades = Array.from({ length: STEPS }, (_, i) => ({ key: i / STEPS, label: '', under: (i + 1) / STEPS })).concat({ key: 1, label: '', under: null });
const chanceOf = (s) => lineup(fine, s).rows.map((r) => r.grade.key);

test('評価は4つ（最高・いい・ふつう・弱い）で、境目は小さい順、終わりの段だけ境目がない。境目ちょうどは下の段', () => {
  assert.deepEqual(G.grades.map((g) => [g.key, g.label]), [['best', '最高'], ['good', 'いい'], ['normal', 'ふつう'], ['weak', '弱い']]);
  const cuts = G.grades.map((g) => g.under);
  assert.equal(cuts.pop(), null);
  assert.ok(cuts.every((x, i) => x > (cuts[i - 1] || 0) && x < 1), cuts.join());
  const s = to(Dopa, 3, 'cast');
  // 上の人が出ない（確率0）行と、必ずどこかの段に入る行
  const D = loadEngine();
  D.config.gacha.grades = [{ key: 'zero', label: 'a', under: 0 }, { key: 'rest', label: 'b', under: null }];
  assert.ok(lineup(D, s).rows.every((r) => r.grade.key === 'rest'), '0 は「0 に届かない」に入らない');
});

test('gacha.chances：候補1つずつの確率は、珍しさの重さ × 同じ珍しさの中の重さ。合計1で、draw と同じ割合で出る。出せるものがなければ空', () => {
  const list = [['a', 'N'], ['b', 'N'], ['c', 'R'], ['d', 'SR'], ['e', 'SR'], ['f', 'SSR'], ['g', 'SSR']].map(([id, rarity]) => ({ id, rarity }));
  const opts = { times: { SSR: 4 }, weightOf: (x) => ({ a: 3, g: 0 }[x.id] ?? 1), not: ['e'] };
  const got = Object.fromEntries(Dopa.gacha.chances('singer', list, opts).map(({ item, p }) => [item.id, p]));
  const want = { a: (45 * 3) / 4, b: 45 / 4, c: 35, d: 15, f: 20 }; // 合計 115
  assert.deepEqual(Object.keys(got), Object.keys(want));
  for (const k of Object.keys(want)) assert.ok(near(got[k], want[k] / 115), k);
  const rng = Dopa.rng.create(5);
  const n = 40000;
  const count = {};
  for (let i = 0; i < n; i += 1) {
    const { id } = Dopa.gacha.draw(rng, 'singer', list, opts);
    count[id] = (count[id] || 0) + 1;
  }
  for (const k of Object.keys(want)) assert.ok(near(count[k] / n, got[k], 0.012), `${k} ${count[k] / n}`);
  assert.deepEqual(Dopa.gacha.chances('singer', list, { floor: 'SR', not: ['e'] }).map((x) => x.item.id).join(''), 'dfg');
  assert.equal(Dopa.gacha.chances('singer', list, { not: list.map((x) => x.id) }).length, 0);
});

test('確率は本当の引き直しと同じ：いろいろな企画・確定・夏フェス・約束の年に、8行とも3000回ずつ引き直した割合と 0.04 も離れない', () => {
  const themes = new Set();
  let sure = 0;
  for (const seed of [1, 2, 4, 6, 7, 9, 12, 15, 21, 28, 33, 40]) {
    const s = to(Dopa, seed, 'cast');
    themes.add(s.choices.theme);
    const p = chanceOf(s);
    const rows = lineup(Dopa, s).rows;
    const boost = Dopa.lineup.boost(s, true);
    for (const at of [0, 3, 6, 7]) {
      const n = 3000;
      let better = 0;
      for (let i = 0; i < n; i += 1) {
        const x = { ...s, rng: s.rng + i * 7919, gacha: { ...s.gacha, pity: 0, seen: s.gacha.seen.slice() }, cast: plain(s.cast) };
        Dopa.engine.applyInPlace(x, { type: 'redraw', at });
        const got = x.singers.find((y) => y.id === x.cast[at].id);
        assert.notEqual(got.id, rows[at].singerId);
        if (boost(got, at, 8) > rows[at].power) better += 1;
      }
      assert.ok(near(better / n, p[at], 0.04), `シード ${seed}（${s.choices.theme}）${rows[at].label}：引いた ${better / n}・計算 ${p[at]}`);
    }
    if (Dopa.plan.rules(s, 'sure').length) sure += 1;
  }
  assert.ok(themes.size >= 5 && sure >= 1, `${[...themes]}・確定のある年 ${sure}`);
});

test('同じ場所で力が同じなら評価も同じ、力が上なら評価は下がらない（全員を全部の場所に置いて見る）', () => {
  let same = 0;
  for (const seed of [1, 5, 8, 13]) {
    const s = to(Dopa, seed, 'cast');
    for (let at = 0; at < 8; at += 1) {
      const seen = s.singers.map((who) => {
        const x = plain(s);
        x.gacha.seen = s.singers.slice(0, 12).map((y) => y.id); // 出た人をそろえて、置く人だけを変える
        x.cast[at].id = who.id;
        const row = lineup(Dopa, x).rows[at];
        return [row.power, levelOf(row)];
      }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (let i = 1; i < seen.length; i += 1) {
        assert.ok(seen[i][1] >= seen[i - 1][1], `シード ${seed} 場所 ${at}：力 ${seen[i - 1]} → ${seen[i]}`);
        if (seen[i][0] === seen[i - 1][0]) {
          same += 1;
          assert.equal(seen[i][1], seen[i - 1][1], `シード ${seed} 場所 ${at}：力 ${seen[i]}`);
        }
      }
    }
  }
  assert.ok(same > 200, `同じ力の組 ${same}`);
});

test('天井・券の枚数・乱数の位置では評価が変わらない。view は state を書き換えず、乱数を引かない', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = to(Dopa, seed, 'cast');
    const base = plain(lineup(Dopa, s).rows.map((r) => r.grade));
    for (const x of [{ tickets: 0 }, { tickets: 99 }, { rng: s.rng + 1 }, { gacha: { ...s.gacha, pity: G.pity.times - 1 } }]) {
      const t = Object.assign(plain(s), plain(x));
      const json = JSON.stringify(t);
      assert.deepEqual(plain(lineup(Dopa, t).rows.map((r) => r.grade)), base, JSON.stringify(x));
      assert.equal(JSON.stringify(t), json);
    }
  }
});

test('引ける人が尽きても評価は出る：いまの8組のほかの全員で比べるので、弱い人が「最高」にならない', () => {
  let weak = 0;
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = plain(to(Dopa, seed, 'cast'));
    s.gacha.seen = s.singers.map((x) => x.id);
    const { rows } = lineup(Dopa, s);
    for (const r of rows.filter((x) => x.rarity === 'N')) assert.ok(['normal', 'weak'].includes(r.grade.key), `${r.label} ${r.power}`);
    weak += rows.filter((r) => r.grade.key === 'weak').length;
  }
  assert.ok(weak > 5, `弱い ${weak}`);
});

test('引き直しなしの8組の評価の割合は、およそ 最高10・いい25・ふつう35・弱い30%（400シードの1年目。±8）。ほとんどの SSR は「いい」以上、SR は「弱い」になりにくい', () => {
  const count = { best: 0, good: 0, normal: 0, weak: 0 };
  const by = { SSR: [], SR: [] };
  for (let seed = 1; seed <= 400; seed += 1) {
    for (const r of lineup(Dopa, to(Dopa, seed, 'cast')).rows) {
      count[r.grade.key] += 1;
      if (by[r.rarity]) by[r.rarity].push(levelOf(r));
    }
  }
  const pct = Object.fromEntries(Object.entries(count).map(([k, v]) => [k, (v / 3200) * 100]));
  for (const [k, want] of Object.entries({ best: 10, good: 25, normal: 35, weak: 30 })) assert.ok(near(pct[k], want, 8), `${k} ${pct[k].toFixed(1)}%`);
  const share = (list, of) => list.filter(of).length / list.length;
  assert.ok(share(by.SSR, (x) => x >= 2) > 0.8, `SSR の「いい」以上 ${share(by.SSR, (x) => x >= 2)}`);
  assert.ok(share(by.SR, (x) => x === 0) < 0.12, `SR の「弱い」 ${share(by.SR, (x) => x === 0)}`);
});

test('引く前：評価も向きも結論も null（珍しさの数は 0）で、パートの名前と「合う人」の文だけが出る。乱数の位置がちがっても view は同じ（当たりが漏れない）', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = to(Dopa, seed, 'cast', 'ready');
    const v = plain(lineup(Dopa, s));
    assert.deepEqual(v.forecast, { average: null, target: s.target, left: null, reach: null });
    assert.deepEqual(v.rarities, [{ rarity: 'SSR', count: 0 }, { rarity: 'SR', count: 0 }, { rarity: 'R', count: 0 }, { rarity: 'N', count: 0 }]);
    for (const r of v.rows) {
      assert.deepEqual([r.grade, r.fit, r.fitLabel, r.fitWhy, r.singerId, r.power], [null, null, null, null, null, null]);
      assert.ok(r.label && /合う|だれでもよい/.test(r.note), r.note);
    }
    const other = Object.assign(plain(s), { rng: s.rng + 12345 });
    assert.deepEqual(plain(Dopa.engine.view(other)), plain(Dopa.engine.view(s)), `シード ${seed}`);
  }
});

test('結論：left は目標まであと何%（届く見込みなら 0）、reach は average >= target。珍しさごとの数は8組の数え上げ（珍しいものから）。引き直すと付いてくる', () => {
  const seen = { yes: 0, no: 0 };
  for (let seed = 1; seed <= 40; seed += 1) {
    let s = to(Dopa, seed, 'cast');
    for (let k = 0; k < 3; k += 1) {
      const { rows, forecast: f, rarities } = plain(lineup(Dopa, s));
      assert.equal(f.reach, f.average >= f.target);
      assert.ok(f.reach ? f.left === 0 : f.left > 0 && near(f.left, f.target - f.average) && String(f.left).length <= 4, JSON.stringify(f));
      seen[f.reach ? 'yes' : 'no'] += 1;
      assert.deepEqual(rarities.map((x) => x.rarity), ['SSR', 'SR', 'R', 'N']);
      for (const x of rarities) assert.equal(x.count, rows.filter((r) => r.rarity === x.rarity).length);
      assert.equal(rarities.reduce((a, x) => a + x.count, 0), 8);
      // 見込みちょうどの目標は「届く見込み」、0.1 高い目標は「あと0.1」
      assert.deepEqual(plain(lineup(Dopa, { ...s, target: f.average }).forecast), { average: f.average, target: f.average, left: 0, reach: true });
      const { left, reach } = lineup(Dopa, { ...s, target: Math.round((f.average + 0.1) * 10) / 10 }).forecast;
      assert.deepEqual([left, reach], [0.1, false]);
      s = Dopa.engine.apply(s, { type: 'redraw', at: k }).state;
    }
  }
  assert.ok(seen.yes + seen.no === 120 && seen.no > 3, JSON.stringify(seen));
});

test('向きの言葉：fit 2 は「合う」、0 は「合わない」と理由（ジャンルの場所は歌手のジャンル、トリ・大トリは「初出場」）、1 はどちらも null', () => {
  const why = new Set();
  const GOOD = { 0: '合わない', 1: null, 2: '合う' };
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = to(Dopa, seed, 'cast');
    for (const r of plain(lineup(Dopa, s).rows)) {
      const who = s.singers.find((x) => x.id === r.singerId);
      assert.equal(r.fitLabel, GOOD[r.fit]);
      const genre = Dopa.config.genres.find((g) => g.key === who.genre).card;
      assert.equal(r.fitWhy, r.fit !== 0 ? null : ['tori', 'ootori'].includes(r.key) ? '初出場' : genre, `${r.label} ${who.name}`);
      if (r.fitWhy) why.add(r.fitWhy);
    }
  }
  assert.deepEqual([...why].sort(), ['2010年代', '2020年代', '今年の曲', '初出場', '歌謡曲', '演歌'].sort());
});

test('◎○△ は、config のどの文にも、5つの抽選から次の年までのどの view にも出ない（企画書17.9 (6)）', () => {
  const marks = /[◎○△]/;
  const texts = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(texts) : []);
  assert.deepEqual(texts(plain(Dopa.config)).filter((t) => marks.test(t)), []);
  assert.deepEqual(texts(plain(Dopa.lineup.positionViews())).filter((t) => marks.test(t)), []);
  for (let seed = 1; seed <= 6; seed += 1) {
    let s = Dopa.engine.create({ seed });
    for (let i = 0; i < 400 && s.year === 1 && Dopa.engine.actions(s).length; i += 1) {
      assert.deepEqual(texts(plain(Dopa.engine.view(s))).filter((t) => marks.test(t)), [], s.phase);
      s = Dopa.engine.apply(s, Dopa.engine.actions(s)[0]).state;
    }
  }
});
