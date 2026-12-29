'use strict';
// 企画書17.7「決まった形」を、上から1項目ずつ確かめる通しテスト（T-811。持ち主：qa）。
//
// 期待は企画書17.7 の文から先に決めた。実装の表（点・重さ・枚数・能力の中身）は写さない（それは tests/engine/ の各テストが見本と突き合わせる）。
// 読むのは、外に出ている口だけ（docs/api.md 13節の actions・apply・events・view と、保存の Dopa.save）。state の中身は数えない。
// config を書き換えるのは足場だけ（rich：引き直しを何度も見るために、はじめの券を増やす。long：2年目より後を必ず見るために、目標を0にする）。
// 画面の見た目（円と一覧が残る・当たった行が光る・8行のリスト・シート）は、ブラウザの自己テスト（src/ui/selftest-draw.js）と
// 総合テストの rfx（docs/qa/fx-check.tpl.js の real）が見る。

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('../helpers/engine.js');

const plain = (v) => JSON.parse(JSON.stringify(v));
// 17.7 の表の順
const DRAWS = ['plan', 'sponsor', 'host', 'cast', 'stage'];
const STEP_LABELS = ['企画', 'スポンサー', '司会', '歌手', '演出', '本番'];
const RARITY = ['N', 'R', 'SR', 'SSR'];
const rank = (r) => {
  const i = RARITY.indexOf(r);
  assert.ok(i >= 0, `珍しさは SSR・SR・R・N のどれか：${r}`);
  return i;
};
const isSR = (r) => rank(r) >= 2;
const POLICIES = ['none', 'spend', 'save']; // 17.7 の物差し：引き直しをしない人・すぐ使い切る人・危ない年だけ使う人

const D = loadEngine();
const E = D.engine;
function patched(fn) {
  const x = loadEngine();
  fn(x.config);
  return x;
}
const rich = patched((c) => { c.gacha.tickets.start = 600; });
const long = patched((c) => { c.gacha.tickets.start = 600; c.producer.targetStart = 0; });

// 操作を出す。断られたら落とす
function step(X, state, action) {
  const a = action || X.engine.actions(state)[0];
  assert.ok(a, `操作がない（phase ${state.phase}）`);
  const r = X.engine.apply(state, a);
  const no = r.events.find((e) => e.type === 'rejected');
  assert.ok(!no, `${state.phase} の ${JSON.stringify(a)} が断られた：${no && no.reason}`);
  return r;
}
// いつも先へ進む操作（actions の先頭）で、stop が真になるまで
function walk(X, state, stop) {
  let s = state;
  for (let i = 0; i < 4000; i += 1) {
    if (stop(s)) return s;
    s = step(X, s).state;
  }
  throw new Error(`4000歩で着かない（phase ${s.phase}）`);
}
const ready = (X, seed, phase, year = 1) => walk(X, X.engine.create({ seed }), (s) => s.phase === phase && X.engine.view(s).year === year && X.engine.view(s).draw.stage === 'ready');
const drawn = (X, seed, phase, year = 1) => step(X, ready(X, seed, phase, year), { type: 'draw' });
const redrawAt = (X, state, at) => X.engine.actions(state).find((a) => a.type === 'redraw' && (at === undefined || a.at === at));
const singerMap = (v) => new Map(v.singers.map((x) => [x.id, x]));

// 文字列を全部集める（view の中の、画面に出るもの）
function strings(v, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) strings(v[k], out);
  return out;
}
function keys(v, out = new Set()) {
  if (v && typeof v === 'object') {
    for (const k of Object.keys(v)) {
      if (!Array.isArray(v)) out.add(k);
      keys(v[k], out);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1年の流れ
// ---------------------------------------------------------------------------

test('17.7 1年の流れ：企画→スポンサー→司会→歌手→演出と特別ゲスト→本番・結果。どの抽選も「引く前→引く→結果。引き直すか、次へ」（3年ぶん）', () => {
  for (let seed = 1; seed <= 8; seed += 1) {
    let s = long.engine.create({ seed });
    for (let year = 1; year <= 3; year += 1) {
      const order = [];
      for (let i = 0; i < 4000 && !(s.phase === 'year' && long.engine.view(s).year === year + 1); i += 1) {
        if (order[order.length - 1] !== s.phase && s.phase !== 'year') order.push(s.phase);
        const v = long.engine.view(s);
        if (DRAWS.includes(s.phase)) {
          assert.deepEqual(plain(v.steps.map((x) => x.label)), STEP_LABELS);
          assert.equal(v.steps.findIndex((x) => x.state === 'now'), DRAWS.indexOf(s.phase), '上の段の「いま」が、引いている抽選');
          const acts = plain(long.engine.actions(s));
          if (v.draw.stage === 'ready') {
            assert.deepEqual(acts, [{ type: 'draw' }], '引く前の画面でできるのは「引く」だけ');
          } else {
            assert.equal(acts[0].type, 'proceed', '引いたあとは「次へ」');
            assert.ok(acts.slice(1).length >= 1 && acts.slice(1).every((a) => a.type === 'redraw'), '引いたあとは、引き直せる（券があるとき）');
          }
          const r = step(long, s);
          if (v.draw.stage === 'ready') {
            assert.equal(r.state.phase, s.phase, '引いても、次の画面へ勝手に進まない');
            assert.equal(long.engine.view(r.state).draw.stage, 'done');
          }
          s = r.state;
        } else {
          s = step(long, s).state;
        }
      }
      assert.deepEqual(order, [...DRAWS, 'show', 'result'], `seed ${seed} ${year}年目の順`);
    }
  }
});

test('17.7 本番・結果：抽選で決まった8組が、その順に歌う（大トリは8行目の人）。結果は、平均視聴率と目標', () => {
  for (let seed = 1; seed <= 30; seed += 1) {
    const r = drawn(D, seed, 'cast');
    const rows = E.view(r.state).lineup.rows;
    let s = walk(D, r.state, (x) => x.phase === 'show');
    const sh = E.view(s).show;
    assert.deepEqual(plain(sh.slots.map((x) => x.singerId)), plain(rows.map((x) => x.singerId)), `seed ${seed}：歌う順`);
    assert.equal(sh.ootoriIndex, 7);
    s = walk(D, s, (x) => x.phase === 'result');
    const res = E.view(s).result;
    assert.ok(Number.isFinite(res.avgRating) && Number.isFinite(res.target));
    assert.equal(res.met, res.avgRating >= res.target);
  }
});

// ---------------------------------------------------------------------------
// ルーレット（企画・スポンサー）
// ---------------------------------------------------------------------------

test('17.7・D-106 (1) ルーレット：企画はその年の6つ、スポンサーは5社。止まったあとも、引き直したあとも、一覧（並びと %）は残り、当たりの1行だけに印が付く', () => {
  const size = { plan: 6, sponsor: 5 };
  for (let seed = 1; seed <= 30; seed += 1) {
    for (const phase of ['plan', 'sponsor']) {
      let s = ready(rich, seed, phase);
      const list = (x) => rich.engine.view(x).wheel.options.map((o) => ({ id: o.id, name: o.name, text: o.text, chance: o.chance }));
      const before = list(s);
      assert.equal(before.length, size[phase]);
      assert.equal(new Set(before.map((o) => o.id)).size, size[phase], '同じものが2つ並ばない');
      assert.ok(before.every((o) => o.name && o.text && Number.isInteger(o.chance) && o.chance > 0), JSON.stringify(before));
      assert.equal(before.reduce((n, o) => n + o.chance, 0), 100, '一覧の % の合計');
      assert.equal(rich.engine.view(s).wheel.options.filter((o) => o.hit).length, 0, '引く前に当たりはない');
      let prev = null;
      let action = { type: 'draw' };
      for (let n = 0; n < 8; n += 1) {
        const r = step(rich, s, action);
        s = r.state;
        assert.equal(s.phase, phase, 'ルーレットの画面のまま');
        assert.deepEqual(list(s), before, `seed ${seed} ${phase}：一覧が残る`);
        const hit = rich.engine.view(s).wheel.options.filter((o) => o.hit);
        assert.equal(hit.length, 1);
        assert.equal(r.events.find((e) => e.type === 'drawn').items[0].id, hit[0].id, '当たりの行は、引いた1つ');
        if (prev) assert.notEqual(hit[0].id, prev, '引き直しで同じものは出ない');
        prev = hit[0].id;
        action = redrawAt(rich, s);
        assert.ok(action, '引き直せる');
      }
    }
  }
});

// ---------------------------------------------------------------------------
// 出る確率
// ---------------------------------------------------------------------------

test('17.7 出る確率は画面から見られる（5つの抽選とも。珍しさごとの % は合計100）。出た割合は、画面の % と合う（4000回ずつ）', () => {
  const N = 4000;
  const expect = new Map(); // 「抽選:もの」→ 画面の % の和（回数の期待）
  const got = new Map();
  const add = (m, k, x) => m.set(k, (m.get(k) || 0) + x);
  const rates = (v, key) => v.oddsTable.groups.find((g) => g.key === key).rates;
  for (let seed = 1; seed <= N; seed += 1) {
    let s = E.create({ seed });
    for (const phase of DRAWS) {
      s = walk(D, s, (x) => x.phase === phase && E.view(x).draw.stage === 'ready');
      const v = E.view(s);
      assert.ok(v.oddsTable && v.oddsTable.groups.length, `${phase}：出る確率の中身がない`);
      for (const g of v.oddsTable.groups) if (g.rates) assert.equal(g.rates.reduce((n, x) => n + x.chance, 0), 100, `${phase} ${g.key}`);
      const r = step(D, s, { type: 'draw' });
      s = r.state;
      const items = r.events.find((e) => e.type === 'drawn').items;
      if (phase === 'plan' || phase === 'sponsor') {
        for (const o of v.wheel.options) add(expect, `${phase}:${o.id}`, o.chance / 100);
        add(got, `${phase}:${items[0].id}`, 1);
      } else if (phase === 'host') {
        for (const x of rates(v, 'host')) add(expect, `host:${x.rarity}`, x.chance / 100);
        add(got, `host:${items[0].rarity}`, 1);
      } else if (phase === 'cast') {
        // 歌手は、引いたあとの画面の % （次の1行の引き直しの確率）と、実際の引き直しを比べる。企画の確定がかからない「つなぎ」の行
        const after = E.view(s);
        const again = redrawAt(D, s, 3);
        assert.ok(again, 'つなぎの行を引き直せない');
        for (const x of rates(after, 'singer')) add(expect, `singer:${x.rarity}`, x.chance / 100);
        add(got, `singer:${E.view(step(D, s, again).state).lineup.rows[3].rarity}`, 1);
      } else if (phase === 'stage') {
        // 1枚目の演出と、ゲスト（2枚目は1枚目を除くので、画面の % とは別になる）
        for (const [key, at] of [['stage', 0], ['guest', 2]]) {
          for (const x of rates(v, key)) add(expect, `${key}:${x.rarity}`, x.chance / 100);
          add(got, `${key}:${items[at].rarity}`, 1);
        }
      }
    }
  }
  const off = [];
  for (const [k, n] of expect) {
    const diff = Math.abs((got.get(k) || 0) - n) / N;
    if (diff > 0.02) off.push(`${k} 画面 ${(100 * n / N).toFixed(1)}% 出た ${(100 * (got.get(k) || 0) / N).toFixed(1)}%`);
  }
  for (const k of got.keys()) assert.ok(expect.has(k), `画面の一覧にないものが出た：${k}`);
  assert.deepEqual(off, []);
});

// ---------------------------------------------------------------------------
// 司会
// ---------------------------------------------------------------------------

test('17.7 司会：ガチャ1回。SSR・SR・R・N で、SSR・SR・R は3人ずつ以上。R 以上に特殊能力。一覧の全員が引ける', () => {
  const list = E.view(ready(D, 1, 'host')).oddsTable.groups.find((g) => g.key === 'host').items;
  const count = (r) => list.filter((x) => x.rarity === r).length;
  for (const r of ['SSR', 'SR', 'R']) assert.ok(count(r) >= 3, `${r} の司会が ${count(r)}人`);
  assert.ok(count('N') >= 1);
  assert.equal(new Set(list.map((x) => x.name)).size, list.length, '同じ名前の司会がいない');
  const seen = new Set();
  for (let seed = 1; seed <= 1500; seed += 1) {
    const r = drawn(D, seed, 'host');
    const tiles = E.view(r.state).tiles;
    assert.equal(tiles.length, 1, 'ガチャ1回');
    const t = tiles[0];
    rank(t.rarity);
    seen.add(t.id);
    if (t.rarity === 'N') assert.ok(!t.ability, `N の司会に能力：${t.name} ${t.ability}`);
    else assert.ok(t.ability && t.text && !/能力なし/.test(t.text), `${t.rarity} の司会に能力がない：${t.name}`);
  }
  assert.deepEqual([...seen].sort(), plain(list.map((x) => x.id)).sort());
});

// ---------------------------------------------------------------------------
// 歌手の8連
// ---------------------------------------------------------------------------

test('17.7 歌手：8連。8行のリスト（ポジション・向き（合う・合わない。17.9 (6)）・珍しさ・名前・特殊能力・足される視聴率・もう1回引く）で、大トリが最後', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    const r = drawn(D, seed, 'cast');
    const v = E.view(r.state);
    const who = singerMap(v);
    const rows = v.lineup.rows;
    assert.equal(r.events.find((e) => e.type === 'drawn').items.length, 8);
    assert.equal(rows.length, 8);
    assert.equal(rows[7].label, '大トリ');
    assert.equal(rows[6].label, 'トリ');
    assert.equal(new Set(rows.map((x) => x.label)).size, 8, 'ポジションの名前は8つとも違う');
    assert.equal(new Set(rows.map((x) => x.singerId)).size, 8, '同じ人が2回並ばない');
    for (const row of rows) {
      const singer = who.get(row.singerId);
      assert.ok(singer && singer.name, '名前');
      assert.ok([0, 1, 2].includes(row.fit), '向き（合う・どちらでもない・合わない）の3段階');
      assert.equal(row.rarity, singer.rarity);
      if (row.rarity === 'N') assert.ok(!row.ability && !singer.ability, `N に能力：${singer.name}`);
      else assert.ok(singer.ability && singer.ability.label && singer.ability.text, `${row.rarity} に能力がない：${singer.name}`);
      assert.ok(Number.isFinite(row.power), '足される視聴率');
    }
    // もう1回引くは、行ごと（8つ）
    assert.deepEqual(plain(E.actions(r.state).filter((a) => a.type === 'redraw').map((a) => a.at)), [0, 1, 2, 3, 4, 5, 6, 7]);
    // 1行だけ引き直すと、その行だけ替わる
    const at = seed % 8;
    const again = step(D, r.state, { type: 'redraw', at });
    const next = E.view(again.state).lineup.rows;
    for (let i = 0; i < 8; i += 1) {
      if (i === at) assert.notEqual(next[i].singerId, rows[i].singerId);
      else assert.equal(next[i].singerId, rows[i].singerId);
    }
  }
});

test('17.7 8連は SR 以上が1組確定（3000回。確定が効く形＝ちょうど1組の年もある）', () => {
  let one = 0;
  for (let seed = 1; seed <= 3000; seed += 1) {
    const items = drawn(D, seed, 'cast').events.find((e) => e.type === 'drawn').items;
    const n = items.filter((x) => isSR(x.rarity)).length;
    assert.ok(n >= 1, `seed ${seed}：SR 以上が0組`);
    if (n === 1) one += 1;
  }
  assert.ok(one > 100, `SR 以上がちょうど1組の年が ${one}回しかない（確かめになっていない）`);
});

// 券の多い足場で、何年も引き直し続ける。歌手の引き直しを1回ずつ記録する
function redrawLog() {
  const log = [];
  const firsts = []; // 年の最初の8連のあとの pityLeft
  for (let seed = 1; seed <= 40; seed += 1) {
    let s = long.engine.create({ seed });
    let miss = 0; // SR 以上の出ない引き直しが続いた回数（17.7 の文から数える。年をまたいで数える）
    for (let year = 1; year <= 4; year += 1) {
      s = walk(long, s, (x) => x.phase === 'cast' && long.engine.view(x).draw.stage === 'ready');
      const r = step(long, s, { type: 'draw' });
      s = r.state;
      const used = new Set(r.events.find((e) => e.type === 'drawn').items.map((x) => x.id));
      const all = [...used];
      firsts.push({ seed, year, left: long.engine.view(s).lineup.pityLeft, miss });
      for (let n = 0; n < 14; n += 1) {
        const at = (seed * 3 + year + n * 5) % 8;
        const action = redrawAt(long, s, at);
        if (!action) break;
        const before = long.engine.view(s);
        const spare = before.singers.filter((x) => isSR(x.rarity) && !used.has(x.id)).length;
        const x = step(long, s, action);
        s = x.state;
        const item = x.events.find((e) => e.type === 'drawn').items[0];
        const after = long.engine.view(s);
        miss = isSR(item.rarity) ? 0 : miss + 1;
        used.add(item.id);
        all.push(item.id);
        log.push({ seed, year, at, rarity: item.rarity, was: before.lineup.rows[at].rarity, miss, spare, left: after.lineup.pityLeft, down: after.lineup.forecast.average < before.lineup.forecast.average });
      }
      assert.equal(new Set(all).size, all.length, `seed ${seed} ${year}年目：同じ年に同じ歌手がもう一度出た（${all.join()}）`);
      s = walk(long, s, (x) => x.phase === 'year' && long.engine.view(x).year === year + 1);
    }
  }
  return { log, firsts };
}

test('17.7 天井：5回引き直すうちに SR 以上が必ず1回出る（年をまたいで数える。「あと何回」も合う）。同じ年に同じ歌手は出ない', () => {
  const { log, firsts } = redrawLog();
  assert.ok(log.length > 1500, `引き直しが ${log.length}回`);
  // 「必ず」は、まだ出ていない SR 以上の歌手がいる間の話（使い切ったら出しようがない）
  const bad = log.filter((x) => x.miss >= 5 && x.spare > 0);
  assert.deepEqual(bad.slice(0, 5), [], 'SR 以上の出ない引き直しが5回続いた');
  assert.ok(log.some((x) => x.miss === 4), '4回続けて外れる形がない（天井の確かめになっていない）');
  const left = log.filter((x) => x.spare > 0 && x.left !== 5 - x.miss);
  assert.deepEqual(left.slice(0, 5), [], '「あと◯回」が、引いた結果と合わない');
  assert.deepEqual(firsts.filter((x) => x.left !== 5 - x.miss).slice(0, 5), [], '年が替わっても、数えは続く');
  assert.ok(firsts.some((x) => x.year > 1 && x.miss > 0), '年をまたぐ形がない');
  // 引き直しは、前より悪くなることもある
  assert.ok(log.some((x) => rank(x.rarity) < rank(x.was)), '珍しさが下がる引き直しがない');
  assert.ok(log.some((x) => x.down), '見込みが下がる引き直しがない');
});

// ---------------------------------------------------------------------------
// 演出と特別ゲスト
// ---------------------------------------------------------------------------

test('17.7 演出と特別ゲスト：3連（演出2つ＋ゲスト）。ゲストは来ない年もある。1枚だけ引き直せて、ほかは変わらない', () => {
  let none = 0;
  const N = 600;
  for (let seed = 1; seed <= N; seed += 1) {
    const r = drawn(D, seed, 'stage');
    const tiles = E.view(r.state).tiles;
    assert.deepEqual(plain(tiles.map((t) => t.kind)), ['stage', 'stage', 'guest']);
    assert.notEqual(tiles[0].id, tiles[1].id, '演出2つは別のもの');
    if (tiles[2].none) none += 1;
    const at = seed % 3;
    const next = E.view(step(D, r.state, { type: 'redraw', at }).state).tiles;
    for (let i = 0; i < 3; i += 1) {
      if (i === at) assert.notEqual(next[i].id, tiles[i].id);
      else assert.equal(next[i].id, tiles[i].id);
    }
  }
  assert.ok(none > 0 && none < N, `ゲストが来ない年：${none}／${N}`);
});

// ---------------------------------------------------------------------------
// 引き直し券
// ---------------------------------------------------------------------------

test('17.7・D-106 (2) 引き直し券は通算：1年目の初めに束でもらい、使わなければずっと残る。ふえるのはスポンサーと目標を達成した年（と能力「段取り上手」）', () => {
  let start = null;
  const seen = { sponsor: 0, met: 0, missed: 0, years: 0 };
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = E.create({ seed });
    const first = E.view(s).tickets;
    if (start === null) start = first;
    assert.equal(first, start, 'どのシードでも同じ束');
    for (let i = 0; i < 3000 && E.actions(s).length && E.view(s).year <= 8; i += 1) {
      const before = E.view(s);
      const a = E.actions(s)[0]; // 引き直さない
      if (a.type === 'finish') break;
      const r = step(D, s, a);
      s = r.state;
      const v = E.view(s);
      const d = v.tickets - before.tickets;
      assert.ok(d >= 0, `引き直していないのに券が減った（${before.phase} → ${v.phase}：${d}）`);
      if (before.phase === 'sponsor' && a.type === 'draw') {
        const hit = v.wheel.options.find((o) => o.hit);
        assert.ok(hit.tickets >= 1, 'スポンサーの行に、もらえる券の数がある');
        assert.equal(d, hit.tickets, `${hit.name} の券`);
        seen.sponsor += 1;
      } else if (before.phase === 'cast' && a.type === 'draw') {
        const who = singerMap(v);
        const planners = v.lineup.rows.filter((x) => { const ab = who.get(x.singerId).ability; return ab && ab.label === '段取り上手'; }).length;
        assert.equal(d, planners, '歌手の8連でふえる券は、段取り上手の人数');
      } else if (before.phase === 'show' && v.phase === 'result') {
        if (v.result.met) { assert.ok(d >= 1, '目標を達成した年はふえる'); seen.met += 1; }
        else { assert.equal(d, 0, '届かなかった年はふえない'); seen.missed += 1; }
        assert.equal(v.result.tickets.gained, d, '結果に出る「ふえた券」');
        assert.equal(v.result.tickets.now, v.tickets);
      } else {
        assert.equal(d, 0, `${before.phase} → ${v.phase} で券が ${d} 動いた`);
        if (before.phase === 'result') seen.years += 1;
      }
    }
  }
  assert.ok(start >= 3, `はじめの券 ${start}枚（束とは言えない）`);
  assert.ok(seen.sponsor > 50 && seen.met > 10 && seen.missed > 10 && seen.years > 10, JSON.stringify(seen));
});

test('17.7 引き直し券はどの抽選にも使え、1枚で1回。足りなければ引き直せない（4年ぶん、なくなるまで使う）', () => {
  const used = new Set();
  let short = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = E.create({ seed });
    // 3つに1つは最初の抽選で使い切るまで、ほかは1つの抽選で1〜2回ずつ（うしろの抽選まで券が残るように）
    const perDraw = seed % 3 === 0 ? Infinity : seed % 3;
    const done = new Map();
    for (let i = 0; i < 3000 && E.actions(s).length && E.view(s).year <= 4; i += 1) {
      const v = E.view(s);
      if (v.draw && v.draw.stage === 'done') {
        const acts = E.actions(s);
        const redo = acts.filter((a) => a.type === 'redraw');
        if (v.tickets < v.draw.redraw.cost) {
          assert.deepEqual(plain(redo), [], `券 ${v.tickets}枚・要る ${v.draw.redraw.cost}枚なのに引き直せる`);
          assert.ok(!v.draw.redraw.can && v.draw.redraw.why, '引き直せない理由が出る');
          short += 1;
        }
        const slot = `${v.year}:${v.phase}`;
        if (redo.length && (done.get(slot) || 0) < perDraw) {
          done.set(slot, (done.get(slot) || 0) + 1);
          const a = redo[i % redo.length];
          const granted = v.phase === 'sponsor' ? v.wheel.options.find((o) => o.hit).tickets : 0;
          const r = step(D, s, a);
          s = r.state;
          const after = E.view(s);
          if (v.phase === 'sponsor') {
            // もらった券は返して、1枚使い、新しい会社の券をもらう
            assert.equal(after.tickets, v.tickets - granted - 1 + after.wheel.options.find((o) => o.hit).tickets);
          } else {
            const who = singerMap(after);
            const back = v.phase === 'cast' && who.get(after.lineup.rows[a.at].singerId).ability && who.get(after.lineup.rows[a.at].singerId).ability.label === '段取り上手' ? 1 : 0;
            assert.equal(after.tickets, v.tickets - 1 + back, `${v.phase} の引き直し`);
          }
          assert.ok(after.tickets >= 0);
          used.add(v.phase);
          continue;
        }
      }
      if (E.actions(s)[0].type === 'finish') break;
      s = step(D, s).state;
    }
  }
  assert.deepEqual([...used].sort(), [...DRAWS].sort(), 'どの抽選でも引き直しに使えた');
  assert.ok(short > 20, `券が足りない形が ${short}回`);
});

// ---------------------------------------------------------------------------
// スポンサーの約束
// ---------------------------------------------------------------------------

// 約束の言葉（画面に出る）→ 当てはまる歌手。17.7「あるジャンルを○組」
const PROMISE = {
  初出場: (x) => x.appearances === 0,
  '演歌・歌謡曲': (x) => ['enka', 'kayo'].includes(x.genre),
  '90・2000年代': (x) => ['y90', 'y00'].includes(x.genre),
  '2010年代から後': (x) => ['y10', 'y20', 'now'].includes(x.genre),
};

test('17.7 約束（あるジャンルを○組）：引いたスポンサーの約束が、歌手の画面の「いま何組」と合う。守れないときだけ、本番が下がる', () => {
  const seen = { kept: 0, broken: 0, none: 0, labels: new Set() };
  for (let seed = 1; seed <= 250; seed += 1) {
    const sp = drawn(D, seed, 'sponsor');
    const hit = E.view(sp.state).wheel.options.find((o) => o.hit);
    let s = walk(D, sp.state, (x) => x.phase === 'cast' && E.view(x).draw.stage === 'ready');
    s = step(D, s, { type: 'draw' }).state;
    const v = E.view(s);
    let broken = false;
    if (hit.promise) {
      const fits = PROMISE[hit.promise.label];
      assert.ok(fits, `知らない約束の言葉「${hit.promise.label}」（このテストの表に足す）`);
      seen.labels.add(hit.promise.label);
      assert.ok(hit.promise.need >= 1);
      const who = singerMap(v);
      const now = v.lineup.rows.filter((x) => fits(who.get(x.singerId))).length;
      assert.deepEqual(plain(v.lineup.promise), { label: hit.promise.label, need: hit.promise.need, now }, `seed ${seed} ${hit.name}`);
      broken = now < hit.promise.need;
      seen[broken ? 'broken' : 'kept'] += 1;
    } else {
      assert.ok(!v.lineup.promise, '約束のない会社');
      seen.none += 1;
    }
    s = walk(D, s, (x) => x.phase === 'show');
    const items = E.view(s).show.extraItems.filter((x) => x.kind === 'promise' && x.value);
    assert.equal(items.length, broken ? 1 : 0, `seed ${seed}：約束の札（守れた＝なし）`);
    if (broken) assert.ok(items[0].value < 0);
  }
  assert.ok(seen.kept > 20 && seen.broken > 5 && seen.none > 5 && seen.labels.size === Object.keys(PROMISE).length, JSON.stringify([seen, [...seen.labels]]));
});

// ---------------------------------------------------------------------------
// ポジション・予算なし・押す回数
// ---------------------------------------------------------------------------

test('17.7 ポジションの解説：8つの場所に、名前と「どんな歌手が向くか」の説明がある。引く前から出る', () => {
  const rows = E.view(ready(D, 1, 'cast')).lineup.rows;
  assert.equal(rows.length, 8);
  for (const r of rows) assert.ok(r.label && r.note, JSON.stringify(r)); // 「だれでもよい」の場所は、向く・向かないの相手がない
  assert.ok(rows.filter((r) => r.good).length >= 6, '向く歌手がある場所');
  assert.ok(rows.every((r) => !r.singerId), '引く前は歌手がいない');
});

test('17.7 予算はなくす：どの画面の view にも予算・ギャラ・代金・ケチ進行がなく、プレイヤーが使うものは引き直し券だけ（3つの遊び方で3年）', () => {
  const words = /予算|ギャラ|出演料|ケチ|大赤字|億円|万円|前借り/;
  const types = new Set(['draw', 'redraw', 'proceed', 'advance', 'perform', 'nextYear', 'retire', 'toEnding', 'finish']);
  for (let seed = 1; seed <= 12; seed += 1) {
    for (const policy of POLICIES) {
      let s = E.create({ seed });
      for (let i = 0; i < 3000 && E.actions(s).length && E.view(s).year <= 3; i += 1) {
        const v = E.view(s);
        assert.deepEqual([...keys(v)].filter((k) => /budget|money|^fees?$|gala|borrow/i.test(k)), [], `${s.phase} の view`);
        assert.deepEqual(strings(v).filter((t) => words.test(t)), [], `${s.phase} の画面の文`);
        for (const a of E.actions(s)) assert.ok(types.has(a.type), `知らない操作 ${a.type}`);
        const a = D.sim.decide(s, policy);
        if (a.type === 'finish') break;
        s = step(D, s, a).state;
      }
    }
  }
});

test('17.7 押す回数は、引き直しをしなければ1年 11回（1年目も2年目も3年目も）', () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    let s = long.engine.create({ seed });
    const press = {};
    for (let i = 0; i < 4000 && long.engine.view(s).year <= 3; i += 1) {
      const v = long.engine.view(s);
      const a = long.engine.actions(s)[0];
      // 押すのは、抽選の「引く」「次へ」と、結果の「次の年へ」。年の進行・本番・全員が歌ったあとの知らせは自動
      if (!['advance', 'perform'].includes(a.type) && !v.notice) press[v.year] = (press[v.year] || 0) + 1;
      s = step(long, s, a).state;
    }
    assert.deepEqual(press, { 1: 11, 2: 11, 3: 11 }, `seed ${seed}`);
  }
});

// ---------------------------------------------------------------------------
// 保存と続き
// ---------------------------------------------------------------------------

function resume(state) {
  const run = D.save.toRun(state);
  assert.ok(run, '年の始めは保存できる');
  const back = D.save.parse(D.save.serialize({ run }));
  const s = D.save.resume(back && back.run);
  assert.ok(s, '続きが読めない');
  return s;
}

test('保存と続き（D-004・17.7 の券は通算）：年の始めの続きから遊んでも、同じ結果で、引き直し券と天井の数えも引き継ぐ（3つの遊び方で4年）', () => {
  const kept = { tickets: new Set(), pity: new Set() };
  for (let seed = 1; seed <= 15; seed += 1) {
    for (const policy of POLICIES) {
      let a = E.create({ seed });
      for (let year = 1; year <= 4 && a.phase === 'year'; year += 1) {
        let b = resume(a);
        assert.equal(E.view(b).tickets, E.view(a).tickets, '券が引き継がれる');
        assert.deepEqual(plain(E.view(b)), plain(E.view(a)), `seed ${seed} ${policy} ${year}年目の始め`);
        kept.tickets.add(E.view(a).tickets);
        let log = [];
        let logB = [];
        for (let i = 0; i < 3000 && E.actions(a).length && !(a.phase === 'year' && E.view(a).year === year + 1); i += 1) {
          const act = D.sim.decide(a, policy);
          if (act.type === 'finish') break;
          const ra = step(D, a, act);
          const rb = step(D, b, D.sim.decide(b, policy));
          a = ra.state;
          b = rb.state;
          log = log.concat(plain(ra.events));
          logB = logB.concat(plain(rb.events));
          if (a.phase === 'cast' && E.view(a).draw.stage === 'done') {
            kept.pity.add(E.view(a).lineup.pityLeft);
            // 年の途中は保存しない（続きは年の始めだけ）
            assert.equal(D.save.toRun(a), null, '抽選の途中は保存できない');
          }
        }
        assert.deepEqual(logB, log, `seed ${seed} ${policy} ${year}年目のできごと`);
      }
    }
  }
  assert.ok(kept.tickets.size > 5 && kept.pity.size > 2, `券 ${kept.tickets.size}通り・天井 ${kept.pity.size}通り`);
});

// ---------------------------------------------------------------------------
// 3つの遊び方で、最後まで
// ---------------------------------------------------------------------------

test('シード1〜30 を、3つの遊び方（引き直さない・すぐ使い切る・危ない年だけ使う）で終わりまで。例外なし。遊び方どおりに券を使う', () => {
  const RETIRE_FROM = 30; // この年からは、勇退できるなら勇退する（うまい遊び方が終わらないのを避ける）
  const used = { none: 0, spend: 0, save: 0 };
  let spendYear1 = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    for (const policy of POLICIES) {
      let s = E.create({ seed });
      let lastMissed = false;
      let i = 0;
      for (; i < 40000; i += 1) {
        const acts = E.actions(s);
        if (!acts.length) break;
        let a = D.sim.decide(s, policy);
        const retire = E.view(s).year >= RETIRE_FROM && acts.find((x) => x.type === 'retire');
        if (retire) a = retire;
        if (a.type === 'redraw') {
          used[policy] += 1;
          if (policy === 'spend' && E.view(s).year === 1) spendYear1 += 1;
          if (policy === 'save') assert.ok(lastMissed, `危ない年だけ使う遊び方が、去年届いた年（か1年目）に引き直した。seed ${seed} ${E.view(s).year}年目`);
        }
        s = step(D, s, a).state;
        const v = E.view(s);
        if (v.phase === 'result') lastMissed = !v.result.met;
        assert.ok(Number.isInteger(v.tickets) && v.tickets >= 0, `券 ${v.tickets}`);
        if (i % 7 === 0) assert.deepEqual(strings(v).filter((t) => /undefined|NaN|\[object|\{[a-zA-Z]+\}/.test(t)), [], `seed ${seed} ${policy} ${s.phase}`);
      }
      assert.equal(E.actions(s).length, 0, `seed ${seed} ${policy}：終わりに着かない（phase ${s.phase}・${E.view(s).year}年目）`);
    }
  }
  assert.equal(used.none, 0, '引き直さない遊び方が引き直した');
  assert.ok(spendYear1 > 100, `すぐ使い切る遊び方が、1年目にあまり使っていない（${spendYear1}回）`);
  assert.ok(used.save > 30, `危ない年だけ使う遊び方が、ほとんど使っていない（${used.save}回）`);
});
