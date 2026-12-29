// 歌手の行の総合の評価（view.lineup.rows[].grade）と、◎○△ をやめた言葉、8組の結論（T-821。企画書17.9 (4)(6)(7)・D-137・D-138）。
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
// 企画で、場所 key の珍しさが確定している年か（「大トリ一本勝負」の大トリ、「歌い出し勝負」の歌い出し）
const isSure = (s, key) => Dopa.plan.rules(s, 'sure').some((x) => x.at.includes(key));

// 評価で比べる力：1組ごとの上乗せ ＋ 番組全体に足す能力（引く手あまた）を、その組の時間の割合で割ったもの（D-141）
const allOf = (singer) => (Dopa.singers.abilityOf(singer) || { effect: {} }).effect.all || 0;
const worthOf = (power, singer, at) => power + allOf(singer) / Dopa.show.shares(8)[at];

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

test('1組引き直しても、触っていないほかの行の評価は変わらない（D-142）：券をたっぷり持って、1年に40回引き直す', () => {
  let moved = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = to(Dopa, seed, 'cast');
    s.tickets = 40;
    for (let i = 0; i < 40; i += 1) {
      const at = (i * 3 + seed) % 8;
      const before = lineup(Dopa, s).rows.map((r) => r.grade.key);
      if (!Dopa.engine.actions(s).some((a) => a.type === 'redraw' && a.at === at)) break;
      Dopa.engine.applyInPlace(s, { type: 'redraw', at });
      const after = lineup(Dopa, s).rows.map((r) => r.grade.key);
      if (after[at] !== before[at]) moved += 1;
      before[at] = after[at];
      assert.deepEqual(plain(after), plain(before), `シード ${seed}・${i + 1}回目・場所 ${at}`);
    }
  }
  assert.ok(moved > 500, `引き直した行の評価が変わった回数 ${moved}`);
});

// くじには今年もう出た人も数える（D-142）ので、本当の引き直しも、だれも出ていないことにして引く
test('確率は本当の引き直しと同じ：いろいろな企画・夏フェス・約束の年に、確定のない場所を3000回ずつ引き直した割合と 0.04 も離れない', () => {
  const themes = new Set();
  let sure = 0;
  let seen = 0;
  for (const seed of [1, 2, 4, 6, 7, 9, 12, 15, 21, 28, 33, 40]) {
    const s = to(Dopa, seed, 'cast');
    themes.add(s.choices.theme);
    const p = chanceOf(s);
    const rows = lineup(Dopa, s).rows;
    const boost = Dopa.lineup.boost(s, true);
    for (const at of [0, 3, 6, 7]) {
      if (isSure(s, rows[at].key)) {
        sure += 1; // 確定のある場所は、わざと本当の引き直しとちがう（下のテスト）
        continue;
      }
      seen += 1;
      const n = 3000;
      let better = 0;
      for (let i = 0; i < n; i += 1) {
        const x = { ...s, rng: s.rng + i * 7919, gacha: { ...s.gacha, pity: 0, seen: [] }, cast: plain(s.cast) };
        Dopa.engine.applyInPlace(x, { type: 'redraw', at });
        const got = x.singers.find((y) => y.id === x.cast[at].id);
        if (worthOf(boost(got, at, 8), got, at) > worthOf(rows[at].power, s.singers.find((y) => y.id === rows[at].singerId), at)) better += 1;
      }
      assert.ok(near(better / n, p[at], 0.04), `シード ${seed}（${s.choices.theme}）${rows[at].label}：引いた ${better / n}・計算 ${p[at]}`);
    }
  }
  assert.ok(themes.size >= 5 && sure >= 1 && seen >= 40, `${[...themes]}・確定の場所 ${sure}・見た場所 ${seen}`);
});

test('場所の確定は評価に入らない（D-138）：確定の決まりだけを config から抜いたエンジンでも、同じ8組の評価は同じ。確定で出た大トリの SSR は「いい」以上', () => {
  const D = loadEngine();
  for (const x of D.config.plan.themes) x.rules = x.rules.filter((r) => r.kind !== 'sure');
  const seen = { ootori: 0, opening1: 0 };
  for (let seed = 1; seed <= 200; seed += 1) {
    const s = to(Dopa, seed, 'cast');
    if (!Dopa.plan.rules(s, 'sure').length) continue;
    const { rows } = lineup(Dopa, s);
    assert.deepEqual(plain(rows.map((r) => r.grade)), plain(lineup(D, s).rows.map((r) => r.grade)), `シード ${seed}（${s.choices.theme}）`);
    for (const key of Object.keys(seen)) if (isSure(s, key)) seen[key] += 1;
    if (isSure(s, 'ootori')) assert.ok(levelOf(rows[7]) >= 2, `シード ${seed} 大トリ ${rows[7].rarity} ${rows[7].power}`);
  }
  assert.ok(seen.ootori >= 5 && seen.opening1 >= 5, JSON.stringify(seen));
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
        return [worthOf(row.power, who, at), levelOf(row)];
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

test('番組全体に足す能力（引く手あまた）も評価に入る（D-141）：持ち主の行の確率は、本当に引き直して「その組の時間の分 ＋ 番組全体の分」が上がる割合と 0.04 も離れない', () => {
  const shares = Dopa.show.shares(8);
  let seen = 0;
  let moved = 0;
  for (let seed = 1; seed <= 200 && seen < 15; seed += 1) {
    const s = to(Dopa, seed, 'cast');
    const { rows } = lineup(Dopa, s);
    const p = chanceOf(s);
    const boost = Dopa.lineup.boost(s, true);
    for (const row of rows) {
      const me = s.singers.find((x) => x.id === row.singerId);
      if (!allOf(me) || isSure(s, row.key)) continue;
      seen += 1;
      const n = 3000;
      let up = 0;
      let powerUp = 0;
      for (let i = 0; i < n; i += 1) {
        const x = { ...s, rng: s.rng + i * 7919, gacha: { ...s.gacha, pity: 0, seen: [] }, cast: plain(s.cast) };
        Dopa.engine.applyInPlace(x, { type: 'redraw', at: row.at });
        const got = x.singers.find((y) => y.id === x.cast[row.at].id);
        const more = boost(got, row.at, 8) - row.power;
        if (more * shares[row.at] + allOf(got) - allOf(me) > 0) up += 1;
        if (more > 0) powerUp += 1;
      }
      assert.ok(near(up / n, p[row.at], 0.04), `シード ${seed}（${s.choices.theme}）${row.label}：上がった ${up / n}・計算 ${p[row.at]}`);
      if (powerUp / n - up / n > 0.1) moved += 1;
    }
  }
  assert.ok(seen >= 15 && moved >= 5, `見た行 ${seen}・能力を入れて確率が 0.1 より下がった行 ${moved}`);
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

test('引き直しなしの8組の評価の割合は、およそ 最高11・いい25・ふつう25・弱い39%（400シードの1年目。±4）で、「弱い」は8組中およそ3組。珍しさとの食い違いは少ない', () => {
  const count = { best: 0, good: 0, normal: 0, weak: 0 };
  const by = { SSR: [], SR: [], R: [], N: [] };
  const last = []; // 大トリの、初出場の N
  const years = 400;
  for (let seed = 1; seed <= years; seed += 1) {
    for (const r of lineup(Dopa, to(Dopa, seed, 'cast')).rows) {
      count[r.grade.key] += 1;
      by[r.rarity].push(levelOf(r));
      if (r.key === 'ootori' && r.rarity === 'N' && r.isNew) last.push(levelOf(r));
    }
  }
  const pct = Object.fromEntries(Object.entries(count).map(([k, v]) => [k, (v / years / 8) * 100]));
  for (const [k, want] of Object.entries({ best: 11, good: 25, normal: 25, weak: 39 })) assert.ok(near(pct[k], want, 4), `${k} ${pct[k].toFixed(1)}%`);
  assert.ok(near(count.weak / years, 3, 0.5), `「弱い」 ${count.weak / years}組`);
  const share = (list, of) => list.filter(of).length / list.length;
  assert.ok(share(by.SSR, (x) => x >= 2) > 0.85, `SSR の「いい」以上 ${share(by.SSR, (x) => x >= 2)}`);
  assert.ok(share(by.SSR, (x) => x === 0) < 0.03, `SSR の「弱い」 ${share(by.SSR, (x) => x === 0)}`);
  assert.ok(share(by.SR, (x) => x === 0) < 0.08, `SR の「弱い」 ${share(by.SR, (x) => x === 0)}`);
  assert.ok(share(by.N, (x) => x >= 2) < 0.03, `N の「いい」以上 ${share(by.N, (x) => x >= 2)}`);
  assert.ok(last.length > 80 && share(last, (x) => x === 0) > 0.95, `大トリの初出場の N の「弱い」 ${share(last, (x) => x === 0)}（${last.length}組）`);
});

test('引く前：評価も向きも結論も null（珍しさの数は 0）で、パートの名前と「合う人」の文だけが出る。乱数の位置がちがっても view は同じ（当たりが漏れない）', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = to(Dopa, seed, 'cast', 'ready');
    const v = plain(lineup(Dopa, s));
    assert.deepEqual(v.forecast, { average: null, base: null, stageMean: null, target: s.target, left: null, reach: null });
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
      assert.deepEqual(plain(lineup(Dopa, { ...s, target: f.average }).forecast), { ...f, target: f.average, left: 0, reach: true });
      const { left, reach } = lineup(Dopa, { ...s, target: Math.round((f.average + 0.1) * 10) / 10 }).forecast;
      assert.deepEqual([left, reach], [0.1, false]);
      s = Dopa.engine.apply(s, { type: 'redraw', at: k }).state;
    }
  }
  assert.ok(seen.yes + seen.no === 120 && seen.no > 3, JSON.stringify(seen));
});

test('演出の平均（D-138）：average は base ＋ stageMean。base は8組だけの見込みで、足すのは演出を引くまで。引いたあとは本当の値だけで、stageMean は null', () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    const s = to(Dopa, seed, 'cast');
    const f = plain(lineup(Dopa, s).forecast);
    assert.deepEqual(Object.keys(f), ['average', 'base', 'stageMean', 'target', 'left', 'reach']);
    assert.equal(f.base, Dopa.show.forecastAvg(s));
    assert.ok(f.stageMean > 0.5 && near(f.average, f.base + f.stageMean) && String(f.average).length <= 4, JSON.stringify(f));
    const ready = Dopa.engine.apply(s, { type: 'proceed' }).state;
    assert.deepEqual([ready.phase, ready.gacha.stage], ['stage', 'ready']);
    assert.deepEqual(plain(lineup(Dopa, ready).forecast), f, '演出を引く前の画面でも同じ');
    const done = Dopa.engine.apply(ready, { type: 'draw' }).state;
    const g = plain(lineup(Dopa, done).forecast);
    assert.deepEqual([g.average, g.base, g.stageMean], [Dopa.show.forecastAvg(done), g.average, null]);
    assert.equal(g.reach, g.average >= g.target);
  }
});

test('演出の平均は、本当に演出を引いたときの見込みの平均と同じ：200回ずつ引いて、1年ごとに 0.5、全部の平均で 0.1 も離れない（「豪華セット」の年は、確定の分だけ多い）', () => {
  const off = [];
  const mean = { set: [], other: [] };
  for (const seed of Array.from({ length: 60 }, (_, i) => i + 1)) {
    const s = to(Dopa, seed, 'cast');
    const isSet = s.choices.theme === 'set';
    const f = lineup(Dopa, s).forecast;
    mean[isSet ? 'set' : 'other'].push(f.stageMean);
    if (!isSet && seed > 15) continue;
    const ready = Dopa.engine.apply(s, { type: 'proceed' }).state;
    let sum = 0;
    for (let i = 0; i < 200; i += 1) sum += Dopa.show.forecastAvg(Dopa.engine.apply({ ...ready, rng: ready.rng + i * 7919 }, { type: 'draw' }).state);
    off.push(sum / 200 - f.average);
    assert.ok(near(off.at(-1), 0, 0.5), `シード ${seed}（${s.choices.theme}）ずれ ${off.at(-1)}`);
  }
  const avg = (list) => list.reduce((a, b) => a + b, 0) / list.length;
  assert.ok(near(avg(off), 0, 0.1), `ずれの平均 ${avg(off)}（${off.length}年）`);
  assert.ok(mean.set.length >= 2 && avg(mean.set) > avg(mean.other) + 2, `豪華セット ${avg(mean.set)}・ほか ${avg(mean.other)}`);
});

test('演出の平均：演出が2つ、ゲストが1人しかいなければ、必ず出るので、引いたあとの見込みと同じ。演出とゲストの決まりは、数えている2種類（all・act）だけ', () => {
  for (const x of G.stages.concat(G.guests)) for (const r of x.rules) assert.ok(['all', 'act'].includes(r.kind), `${x.name} ${r.kind}（draws.js の stageMeanOf に足す）`);
  const D = loadEngine();
  const all = (id, rules) => ({ id, name: id, rarity: 'N', text: '', rules });
  D.config.gacha.stages = [all('a', [{ kind: 'all', value: 1 }]), all('b', [{ kind: 'act', add: 8, at: ['ootori'] }])];
  D.config.gacha.guests = [all('g', [{ kind: 'act', add: 9, who: { genres: ['enka', 'kayo'], label: '演歌・歌謡曲' } }])];
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = to(D, seed, 'cast');
    const { average, stageMean } = lineup(D, s).forecast;
    assert.ok(stageMean >= 1.9, `${stageMean}`);
    const done = to(D, seed, 'stage');
    assert.deepEqual(plain(done.cast), plain(s.cast));
    assert.ok(near(lineup(D, done).forecast.average, average, 0.11), `シード ${seed}：${average} → ${lineup(D, done).forecast.average}`);
  }
});

test('遊び方の AI は、演出の平均を足す前の見込み（base）で決める：base が目標に届かなければ、average が届いていても引き直す', () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = { ...to(Dopa, seed, 'cast'), missStreak: 1 };
    const { base, average } = lineup(Dopa, s).forecast;
    assert.equal(Dopa.sim.decide({ ...s, target: average }, 'save').type, 'redraw');
    assert.equal(Dopa.sim.decide({ ...s, target: base }, 'save').type, 'proceed');
  }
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
