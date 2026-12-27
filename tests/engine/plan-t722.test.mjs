// 毎年ちがう企画の2回目（T-722・T-723。企画書16.9、D-088、docs/api.md 12.10・13.7、docs/backlog.md「T-722 の完了条件」）。
// 期待する決まりは企画書と 12.10 の表から写す。数は仮なので config から読み、文と同じこと・そのとおり効くことを見る。
// (1) 司会7人の性格　(2) 空気・去年と同じの上乗せ　(3) 裏番組　(4) 履歴・extras の文　(5) sim の年の行
// (7) 画面のための view（T-723）：policy.theme の air・repeat、show・result の extras・extraItems、planHistory
// M8 の T-802b：企画と司会を選ぶ画面はまだない（T-806 で足す）ので、決まった企画と司会を choices に直に入れて見る。裏番組の効き目は止めている（D-110。
// config の drain が 0）ので、12.10 の表の数を入れたエンジンで式を見る。企画会議・出演交渉の履歴、AI の選び方、tools/sim.mjs --plans の項目は仕組みごと消した

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const P = config.plan;
const plain = (v) => JSON.parse(JSON.stringify(v));
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;
const sum = (list) => list.reduce((a, x) => a + x, 0);
const hostOf = (id) => P.hosts.find((h) => h.id === id);
const ruleOf = (id, kind) => hostOf(id).rules.find((r) => r.kind === kind);

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
const step = (E, s, a) => {
  const r = E.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
  return r;
};
function run(E, s, stop, each) {
  let x = s;
  for (let i = 0; i < 20000 && !stop(x); i += 1) {
    const r = step(E, x, E.actions(x)[0]);
    if (each) each(x, r);
    x = r.state;
  }
  assert.ok(stop(x), `${x.phase} で止まらない`);
  return x;
}
// 次の年へ（更迭の年も続けて見る：結果の判定だけを「目標に届かず」に書き換える。play-years.js と同じ足場）
function nextYear(E, end) {
  const s = plain(end);
  if (s.judged.verdict === 'fired') [s.judged.verdict, s.missStreak] = ['warned', 1];
  return step(E, s, { type: 'nextYear' }).state;
}
const at = (D, seed, phase) => run(D.engine, D.engine.create({ seed }), (x) => x.phase === phase);
// 本番の全部の点（[{ minute, us, singer, … }]）。出来は state.rng で決まるので、同じ state なら同じ
function curveOf(D, s) {
  const out = [];
  run(D.engine, s, (x) => x.show.index === x.show.total, (b, r) => {
    const e = r.events[0];
    for (const p of e.curve) out.push(Object.assign({ singer: s.singers.find((x) => x.id === e.singerId), boost: e.boost, closeBonus: e.closeBonus }, p));
  });
  return out;
}
const withChoices = (s, theme, host) => Object.assign(plain(s), { choices: { theme, host } });
const withHost = (s, host) => withChoices(s, null, host);
const rollSum = (D, s) => sum(plain(D.plan.flatParts(s)).map((x) => x.value));

// 司会だけを見るエンジン（企画を決めていないので、空気・去年と同じの上乗せもない。裏番組の効き目も止まっている）
const BARE = Dopa;

// ---------------------------------------------------------------------------
// (1) 司会7人（企画書16.9「性格がちがう：手堅い・当たり外れが大きい・世代に強い・接戦に強い」。完了条件1）
// ---------------------------------------------------------------------------

test('(1) 全体の司会は番組全体、世代の司会はその世代の重みの分だけ、局アナより高い（取りこぼしの係数の前）。双子は接戦の上乗せだけ', () => {
  const weights = config.show.generationWeights;
  for (let seed = 1; seed <= 6; seed += 1) {
    const show = at(BARE, seed, 'show');
    const k = BARE.show.shortfallFactor(show);
    const base = curveOf(BARE, withHost(show, 'ana'));
    const want = {
      big: () => ruleOf('big', 'rating').value * k,
      pop: () => ruleOf('pop', 'rating').value * k,
      actress: () => ruleOf('actress', 'gens').value * k * sum(['g50', 'g60', 'g70'].map((g) => weights[g])),
      idol: () => ruleOf('idol', 'gens').value * k * sum(['g10', 'g20', 'g30'].map((g) => weights[g])),
      twin: (p) => p.closeBonus * (ruleOf('twin', 'close').times - 1) * k,
    };
    for (const [id, f] of Object.entries(want)) {
      curveOf(BARE, withHost(show, id)).forEach((p, i) => assert.ok(near(p.us - base[i].us, f(base[i]), 0.16), `seed ${seed} ${id} ${p.minute}：${p.us} − ${base[i].us}`));
    }
  }
});

test('(1) 毒舌芸人：当たれば番組全体に +4・外れれば −1 が、札の数のとおり（係数の外）。当たるのは 35% ほどで、シードと年で決まり、本筋の乱数を引かない', () => {
  const r = ruleOf('doku', 'roll');
  const seen = { won: 0, lost: 0 };
  for (let seed = 1; seed <= 14; seed += 1) {
    const show = at(BARE, seed, 'show');
    const s = withHost(show, 'doku');
    const won = BARE.show.extraItems(s).some((x) => x.text.includes('大当たり'));
    seen[won ? 'won' : 'lost'] += 1;
    const base = curveOf(BARE, withHost(show, 'ana'));
    curveOf(BARE, s).forEach((p, i) => assert.ok(near(p.us - base[i].us, won ? r.hit : r.miss, 0.11), `seed ${seed}`));
  }
  assert.ok(seen.won > 0 && seen.lost > 0, JSON.stringify(seen));
  let won = 0;
  const s = plain(at(BARE, 1, 'show'));
  s.choices.host = 'doku';
  for (let seed = 1; seed <= 2000; seed += 1) for (const year of [1, 2]) if (rollSum(BARE, Object.assign({}, s, { seed, year })) > 0) won += 1;
  assert.ok(near(won / 4000, r.prob, 0.03), `${won / 4000}`);
});

test('(1) 毒舌芸人の当たり外れは、本番に入るまで view とイベントに出ない（見込みは期待値）。本番に入ると extras に出る', () => {
  const E = BARE.engine;
  const r = ruleOf('doku', 'roll');
  const mean = r.prob * r.hit + (1 - r.prob) * r.miss;
  let pairs = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    // 本番の1歩手前（12月30日）
    const eve = withHost(run(E, E.create({ seed }), (x) => E.view(x).daysLeft === 1), 'doku');
    // 司会の当たり外れだけがちがうシード（裏番組の見出しは同じ）を探して、同じ場面の見え方を比べる
    const rollAt = (x) => rollSum(BARE, Object.assign({}, eve, { seed: x }));
    const rival = JSON.stringify(E.view(eve).air);
    let other = 1000 * seed;
    while (rollAt(other) === rollAt(eve.seed) || JSON.stringify(E.view(Object.assign({}, eve, { seed: other })).air) !== rival) other += 1;
    assert.deepEqual(plain(E.view(Object.assign({}, eve, { seed: other }))), plain(E.view(eve)), `seed ${seed}`);
    pairs += 1;
    // 年の始めから本番の前の日まで、イベントと履歴に出ない（どちらのシードでも文は同じひな形）
    const texts = [];
    const show = run(E, withHost(E.create({ seed }), 'doku'), (x) => x.phase === 'show', (b, x) => x.state.phase !== 'show' && texts.push(JSON.stringify(x.events)));
    assert.ok(texts.length > 10 && texts.every((x) => !/大当たり|空回り|roll/.test(x)));
    // 本番の見込みは、当たり外れの期待値だけを足した数
    assert.ok(near(BARE.show.expectedAvg(show) - BARE.show.expectedAvg(withHost(show, 'ana')), mean, 1e-6));
    assert.ok(E.view(show).show.extras.some((x) => /毒舌|黒部/.test(x) && /大当たり（全体 \+4）|空回り（全体 −1）/.test(x)));
  }
  assert.equal(pairs, 12);
});

// ---------------------------------------------------------------------------
// (2) 空気・去年と同じ（企画書16.9「空気に合う企画は、番組全体に上乗せ」「去年と同じだと飽きられる」。完了条件2）
// ---------------------------------------------------------------------------

test('(2) 空気に合う企画は、番組全体にちょうど札の数（+0.5）、去年と同じ企画は −1。両方なら足した数。世代の取りこぼしで減らない', () => {
  const good = 'heisei'; // 決まりのない企画。このエンジンでは、どの空気にも合う
  const D = engineWith((c) => {
    c.plan.airs.forEach((a) => (a.themes = [good]));
    c.show.shortfall.strength = 1.4; // T-805 から config では 0（式は残してある）。取りこぼしが効く値を入れて、上乗せが減らないことを見る
  });
  const E = D.engine;
  let lacks = 0;
  for (let seed = 1; seed <= 6; seed += 1) {
    const show = withChoices(at(D, seed, 'show'), good, null);
    if (seed % 2) for (const x of show.singers) x.reach[6] *= 0.3; // T-729：おすすめ・おまかせが世代の穴を埋めるので、70代に届かない年を足場で作る
    if (D.show.shortfallFactor(show) < 0.98) lacks += 1; // 取りこぼしのある顔ぶれ
    const last = { theme: good };
    const d = (air, repeat) => {
      D.config.plan.bonus = { air, repeat };
      const s = Object.assign(plain(show), { lastPlan: last });
      return { curve: curveOf(D, s).map((p) => p.us), avg: D.show.expectedAvg(s), extras: plain(E.view(s).show.extras) };
    };
    const base = d(0, 0);
    for (const [air, repeat] of [[1, 0], [0, -1], [1, -1], [3, -2]]) {
      const x = d(air, repeat);
      assert.ok(near(x.avg - base.avg, air + repeat, 1e-6), `${air} ${repeat}`);
      x.curve.forEach((us, i) => assert.ok(near(us - base.curve[i], air + repeat, 0.11)));
      assert.equal(x.extras.includes(`今年の空気に合う企画（全体 +${air}）`), air > 0);
      assert.equal(x.extras.includes(`去年と同じ企画（全体 −${-repeat}）`), repeat < 0);
    }
    D.config.plan.bonus = { air: 1, repeat: -1 };
    assert.ok(!D.plan.flatParts(show).some((x) => x.kind === 'repeat'), '1年目に「去年と同じ」はない');
  }
  assert.ok(lacks > 0);
});

test('(2)(7) policy.theme の air・repeat（いま決まった企画の上乗せ。なければ 0）が、そのまま本番の数字になる（本物の数。どの企画・どの空気でも。2年目以降も）', () => {
  const D = Dopa;
  const E = D.engine;
  const seen = { air: 0, repeat: 0, none: 0 };
  for (let seed = 1; seed <= 25; seed += 1) {
    let s = E.create({ seed });
    for (let year = 1; year <= 2; year += 1) {
      // 去年の企画があれば、それをもう一度。なければ順に
      const theme = s.lastPlan ? s.lastPlan.theme : P.themes[seed % P.themes.length].id;
      s = run(E, withChoices(s, theme, null), (x) => x.phase === 'show');
      const card = plain(E.view(s).policy.theme);
      assert.equal(card.id, theme);
      assert.equal(card.air, P.airs.find((a) => a.key === s.air.key).themes.includes(theme) ? P.bonus.air : 0);
      assert.equal(card.repeat, year === 2 ? P.bonus.repeat : 0);
      const parts = D.plan.flatParts(s);
      const got = (k) => sum(parts.filter((x) => x.kind === k).map((x) => x.value));
      assert.deepEqual([got('air'), got('repeat')], [card.air, card.repeat]);
      seen[card.repeat ? 'repeat' : card.air ? 'air' : 'none'] += 1;
      if (year === 1) s = nextYear(E, run(E, s, (x) => x.phase === 'result'));
    }
  }
  assert.ok(seen.air > 0 && seen.repeat > 0 && seen.none > 0, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// (3) 裏番組（企画書16.9「その世代に強く届く歌手や、当たった歌手の時間は取られない」。12.10 の表。完了条件2）
// ---------------------------------------------------------------------------

// 12.10 の表（世代・いつまで・取られない時間）。引く数は config から
const URA = {
  r1: { gens: ['g50', 'g60', 'g70'], until: Infinity, kept: 'reach' },
  r2: { gens: ['g10', 'g20'], until: Infinity, kept: 'reach' },
  r3: { gens: ['g10', 'g20', 'g30', 'g40', 'g50', 'g60', 'g70'], until: 21 * 60, kept: 'hit' },
};
const URA_DRAIN = { r1: 1.5, r2: 3, r3: 1.5 };
const URA_ON = engineWith((c) => c.show.rivals.forEach((r) => (r.ura.drain = URA_DRAIN[r.key])));

test('(3) 裏番組は、表の世代・時間だけ数字を取っていき、強く届く歌手・上乗せのある歌手の時間は取られない。静かな年は何も引かない', () => {
  const D = loadEngine();
  D.config.show.rivals.forEach((r) => (r.ura.drain = URA_DRAIN[r.key]));
  const none = loadEngine();
  // 1組ごとの上乗せ（つなぎ口 actBoost）を、1組おきに付けたことにする（どちらのエンジンでも同じ）
  for (const X of [D, none]) X.show.actBoost = () => (singer, i) => (i % 2 ? 1 : 0);
  const strong = config.show.fatigue.strongAt;
  const count = { r1: 0, r2: 0, r3: 0, null: 0 };
  const seen = { kept: { reach: 0, hit: 0 }, taken: 0, late: 0 };
  for (let seed = 1; seed <= 60 && Object.values(count).some((n) => n < 5); seed += 1) {
    const s = at(D, seed, 'show');
    const key = D.engine.view(s).air.rival.key;
    if (count[key] >= 5) continue;
    count[key] += 1;
    const k = D.show.shortfallFactor(s);
    const [a, b] = [curveOf(D, s), curveOf(none, s)];
    assert.ok(a.length > 80);
    a.forEach((p, i) => {
      let want = 0;
      if (key !== null) {
        const u = URA[key];
        const drain = URA_DRAIN[key];
        for (const g of u.gens) {
          const reach = p.singer.reach[config.generations.findIndex((x) => x.key === g)];
          const kept = u.kept === 'hit' ? p.boost > 0 : reach >= strong;
          if (p.minute >= u.until) seen.late += 1;
          else if (kept) seen.kept[u.kept] += 1;
          else {
            seen.taken += 1;
            want += drain * config.show.generationWeights[g] * k;
          }
        }
      }
      assert.ok(near(b[i].us - p.us, want, 0.11), `seed ${seed} ${key} ${p.minute}分：${b[i].us} − ${p.us}、表では ${want}`);
    });
    const extras = D.engine.view(s).show.extras;
    assert.equal(extras.filter((x) => x.startsWith('裏は')).length, key === null ? 0 : 1);
    if (key !== null) assert.ok(extras.includes(D.engine.view(s).air.rival.label));
  }
  assert.deepEqual(count, { r1: 5, r2: 5, r3: 5, null: 5 });
  assert.ok(seen.kept.reach > 50 && seen.kept.hit > 50 && seen.taken > 200 && seen.late > 50, JSON.stringify(seen));
});

test('(3) 目玉の局の本番の数字は、その年いちばん強い段（食いちがいがない）。見込みにも裏番組の分が入る', () => {
  const none = loadEngine(); // いまの config（drain が 0）
  const D = engineWith((c) => c.show.rivals.forEach((r) => (r.ura.drain = URA_DRAIN[r.key])));
  // 1組ごとの上乗せ（T-805 からどの組にもある）は止める：r3 は「上乗せのある歌手の時間は取られない」ので、あると取っていかない
  for (const X of [none, D]) X.show.actBoost = () => () => 0;
  let seen = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s = at(D, seed, 'show');
    const key = D.engine.view(s).air.rival.key;
    const diff = D.show.expectedAvg(s) - none.show.expectedAvg(s);
    if (key === null) {
      assert.equal(diff, 0);
      continue;
    }
    seen += 1;
    assert.ok(diff < 0 && diff > -URA_DRAIN[key], `${diff}`);
    const p = step(D.engine, s, { type: 'perform' }).events[0].curve[0];
    const add = Object.fromEntries(config.show.rivals.map((r) => [r.key, p[r.key] - D.show.rivalAt(p.minute)[r.key]]));
    assert.ok(Object.values(add).every((v) => v <= add[key] + 0.11), JSON.stringify([key, add]));
  }
  assert.ok(seen >= 5);
});

// ---------------------------------------------------------------------------
// (4) 履歴と extras の文（完了条件3。年表の短い形＝かっこの中と2文目からを省く形でも、意味が変わらない）
// ---------------------------------------------------------------------------

const short = (text) => text.replace(/（[^（）]*）/g, '').split('。')[0];

test('(4) 年の始めの1歩に「今年の空気：…」の主な話が1行。view の空気・裏番組と同じ言葉。毎年1回だけ', () => {
  const D = Dopa;
  const E = D.engine;
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = E.create({ seed });
    for (let year = 1; year <= 2; year += 1) {
      const v = E.view(s).air;
      assert.deepEqual(plain(E.view(s).feed), [], '4月1日の履歴は空（保存の形は変わらない）');
      const r = step(E, s, { type: 'advance' });
      const fed = r.events.find((e) => e.type === 'fed').items[0];
      assert.deepEqual(plain(fed), { day: 0, dateLabel: D.calendar.dateLabel(0), kind: 'event', text: `今年の空気：${v.label}。${v.rival.label}`, delta: null, major: true, alert: false });
      assert.equal(short(fed.text), `今年の空気：${v.label}`);
      s = run(E, r.state, (x) => x.phase === 'result');
      assert.equal(s.feed.filter((x) => x.text.startsWith('今年の空気：')).length, 1);
      if (year === 1) s = nextYear(E, s);
    }
  }
});

test('(4) showStarted.extras：司会は { kind, id }、空気・去年と同じ・当たり外れ・裏番組・能力（T-805）は { kind, id: null }。view の extras と同じ数の文で、{…} が残らない', () => {
  const D = URA_ON;
  const E = D.engine;
  const kinds = new Set();
  for (let seed = 1; seed <= 30; seed += 1) {
    const start = E.create({ seed });
    const theme = P.airs.find((a) => a.key === start.air.key).themes[0]; // 空気に合う企画
    const s0 = Object.assign(withChoices(start, theme, P.hosts[seed % P.hosts.length].id), { lastPlan: seed % 3 ? null : { theme } });
    let started = null;
    const s = run(E, s0, (x) => x.phase === 'show', (b, r) => (started = r.events.find((e) => e.type === 'showStarted') || started));
    for (const x of plain(started.extras)) {
      assert.equal(x.id, x.kind === 'host' ? s0.choices.host : null);
      kinds.add(x.kind);
    }
    const texts = plain(E.view(s).show.extras);
    assert.ok(texts.every((x) => !/[{}]|undefined|NaN/.test(x)), texts.join());
    assert.ok(texts.includes('今年の空気に合う企画（全体 +0.5）'));
    assert.equal(texts.includes('去年と同じ企画（全体 −1）'), seed % 3 === 0);
    assert.equal(texts.length, started.extras.length);
  }
  assert.deepEqual([...kinds].sort(), ['ability', 'air', 'host', 'repeat', 'roll', 'ura']);
});

// ---------------------------------------------------------------------------
// (5) sim の年の行（12.10「sim の2つの AI」。完了条件4）
// ---------------------------------------------------------------------------

test('(5) 年の行：空気・企画・司会・上乗せ・裏番組は、その年に見えていたもの（1プレイを自分で歩いて比べる）', () => {
  const seen = { air: 0, repeat: 0, roll: 0, quietYear: 0, later: 0 };
  // 企画と司会を決めた1年目から始まるエンジン（選ぶ画面がまだないので、create に入れる足場）
  const D = loadEngine();
  const create = D.engine.create;
  const pick = (seed) => [P.themes[seed % P.themes.length].id, seed % 2 ? 'doku' : 'big'];
  D.engine.create = (o) => Object.assign(create(o), { choices: { theme: pick(o.seed)[0], host: pick(o.seed)[1] }, lastPlan: o.seed % 3 ? null : { theme: pick(o.seed)[0] } });
  const doku = ruleOf('doku', 'roll');
  for (let seed = 1; seed <= 25; seed += 1) {
    const rows = plain(D.sim.playRun({ seed, policy: 'balanced' }).yearRows);
    let s = D.engine.create({ seed });
    for (const y of rows) {
      s = run(D.engine, s, (x) => x.phase === 'show');
      const v = plain(D.engine.view(s));
      const t = v.policy.theme || { id: null, air: 0, repeat: 0 };
      const roll = v.show.extraItems.find((x) => x.kind === 'roll');
      assert.deepEqual([y.air, y.theme, y.host, y.themeAir, y.themeRepeat, y.hostRoll, y.rival], [v.air.key, t.id, v.policy.host && v.policy.host.id, t.air, t.repeat, roll ? roll.value : 0, v.air.rival.key], `seed ${seed} ${y.year}年目`);
      if (y.host === 'doku') assert.ok([doku.hit, doku.miss].includes(y.hostRoll));
      if (y.themeAir) seen.air += 1;
      if (y.themeRepeat) seen.repeat += 1;
      if (y.hostRoll) seen.roll += 1;
      if (y.rival === null) seen.quietYear += 1;
      if (y.year > 1) seen.later += 1;
      s = run(D.engine, s, (x) => x.phase === 'result');
      if (y !== rows[rows.length - 1]) s = step(D.engine, s, { type: 'nextYear' }).state;
    }
  }
  assert.ok(Object.values(seen).every((n) => n > 0), JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// (7) 画面のための view（T-723）
// ---------------------------------------------------------------------------

test('(7) extraItems：extras と同じ並びの文に、種類と、番組全体への上乗せの数（空気・去年と同じ・司会の当たり外れ・番組全体に効く能力（T-805）だけ。ほかは null）。本番の始めから結果まで変わらない', () => {
  const FLAT = ['air', 'repeat', 'roll', 'ability'];
  const kinds = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    const D = seed % 2 ? URA_ON : BARE;
    const E = D.engine;
    const s = withChoices(at(D, seed, 'show'), P.themes[seed % P.themes.length].id, P.hosts[seed % P.hosts.length].id);
    if (seed % 5 === 0) s.lastPlan = { theme: s.choices.theme };
    const v = plain(E.view(s).show);
    assert.deepEqual(v.extraItems.map((x) => x.text), v.extras);
    for (const x of v.extraItems) {
      assert.deepEqual(Object.keys(x), ['kind', 'text', 'value']);
      kinds.add(x.kind);
      assert.equal(x.value !== null, FLAT.includes(x.kind), x.kind);
      if (x.value !== null) assert.ok(x.text.includes(`（全体 ${x.value < 0 ? '−' : '+'}${Math.abs(x.value)}）`), `${x.text} ${x.value}`);
    }
    assert.ok(near(sum(v.extraItems.filter((x) => x.kind !== 'ability').map((x) => x.value || 0)), rollSum(D, s)), '数の合計は、式に足す数');
    const end = run(E, s, (x) => x.phase === 'result');
    const r = plain(E.view(end).result);
    assert.deepEqual([r.extras, r.extraItems], [v.extras, v.extraItems], '結果でも同じ');
  }
  for (const k of ['host', 'air', 'repeat', 'roll', 'ura', 'ability']) assert.ok(kinds.has(k), `${k} が出ていない`);
});

test('(7) planHistory：去年までの企画を古い年から。1年目は空、今年の分は結果の画面でも入らない。どの局面でも同じ', () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = U.create({ seed });
    const past = [];
    for (let year = 1; year <= 5; year += 1) {
      const t = P.themes[(seed * year) % P.themes.length];
      const seen = new Set();
      const look = (x) => {
        assert.deepEqual(plain(U.view(x).planHistory), past, `${x.year}年目 ${x.phase}`);
        seen.add(x.phase);
      };
      s = run(U, withChoices(s, t.id, null), (x) => x.phase === 'result', look);
      look(s);
      assert.deepEqual([...seen], ['year', 'show', 'result']);
      past.push({ year, themeId: t.id, name: t.name, big: Dopa.plan.textOf(t, 'big'), avg: s.judged.avgRating });
      if (year < 5) s = nextYear(U, s);
    }
    // 終わりの画面でも同じ（最後の年の分は入らない）
    s.judged.verdict = 'fired';
    s = step(U, s, { type: 'toEnding' }).state;
    assert.deepEqual(plain(U.view(s).planHistory), past.slice(0, -1), '終わりの画面');
  }
});

test('(7) 企画の決まっていない年・config にない企画の年は、planHistory に出さない。保存して続けても同じ', () => {
  const s = plain(U.create({ seed: 1 }));
  s.year = 4;
  s.history = [{ year: 1, avgRating: 30, theme: 'gone' }, { year: 2, avgRating: 31.5, theme: 'set' }, { year: 3, avgRating: 32, theme: null }];
  assert.deepEqual(plain(U.view(s).planHistory), [{ year: 2, themeId: 'set', name: '豪華セット大作戦', big: '豪華セット', avg: 31.5 }]);
  // 遊んだ年の記録：企画の決まっていない年は theme が null で残る。決まった年だけが出る。続きから読んでも同じ
  let x = nextYear(U, run(U, U.create({ seed: 2 }), (y) => y.phase === 'result'));
  x = nextYear(U, run(U, withChoices(x, 'tear', 'big'), (y) => y.phase === 'result'));
  assert.deepEqual(plain(x.history.map((h) => h.theme)), [null, 'tear']);
  assert.deepEqual(plain(U.view(x).planHistory).map((h) => [h.year, h.themeId]), [[2, 'tear']]);
  const back = Dopa.save.resume(Dopa.save.parse(Dopa.save.serialize({ best: null, run: Dopa.save.toRun(x) })).run);
  assert.deepEqual(plain(U.view(back).planHistory), plain(U.view(x).planHistory));
  assert.equal(back.rng, x.rng, '読んでも乱数は変わらない');
});
