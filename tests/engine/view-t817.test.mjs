// 抽選の見せ方のために view とイベントへ足したもの（T-817。企画書17.8・D-130 (2)(4)、docs/api.md 13.5・13.6）：
// pool（司会・演出・特別ゲストの候補の一覧）、luck（珍しさごとのひと言）、draw.redraw.after、ticketsChanged.singerIds。
// どれも足すだけで、いまある項目・乱数・引く前に当たりを教えないこと（漏れ）は変えない。珍しさの表は draw-t806 の (4)

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { withChoices } = require('../helpers/choices.js');

const Dopa = loadEngine();
const config = structuredClone(Dopa.config);
const G = config.gacha;
const P = config.plan;
const plain = (v) => JSON.parse(JSON.stringify(v));
const DRAWS = ['plan', 'sponsor', 'host', 'cast', 'stage'];
const LUCK = { SSR: '大当たり！', SR: '当たり！', R: 'まずまず', N: 'はずれ…' }; // 企画書17.8
const ITEM_KEYS = ['id', 'name', 'text', 'rarity', 'none', 'job', 'ability', 'face', 'color', 'hit', 'luck'];

const viewOf = (s) => plain(Dopa.engine.view(s));
function step(s, a = Dopa.engine.actions(s)[0]) {
  const r = Dopa.engine.apply(s, a);
  assert.notEqual(r.events[0].type, 'rejected', `${s.phase} の ${JSON.stringify(a)}`);
  return r;
}
function to(seed, phase, stage) {
  let s = Dopa.engine.create({ seed });
  for (let i = 0; i < 3000 && !(s.phase === phase && s.gacha.stage === stage); i += 1) s = step(s).state;
  assert.deepEqual([s.phase, s.gacha.stage], [phase, stage]);
  return s;
}
const hits = (pool) => pool.map((g) => g.items.filter((x) => x.hit).map((x) => x.id));
const noHit = (pool) => pool.map((g) => ({ ...g, items: g.items.map(({ hit, ...rest }) => rest) }));

test('pool の形：司会は1つ、演出は演出と特別ゲストの2つ。候補の全部が、珍しいものから（同じ珍しさは表の並び）並ぶ', () => {
  const order = (list) => ['SSR', 'SR', 'R', 'N'].flatMap((r) => list.filter((x) => x.rarity === r));
  const host = viewOf(to(1, 'host', 'ready')).pool;
  assert.deepEqual(host.map((g) => [Object.keys(g), g.key, g.label]), [[['key', 'label', 'rates', 'items'], 'host', '司会']]);
  assert.deepEqual(host[0].items, order(P.hosts).map((h) => ({
    id: h.id, name: h.short, text: Dopa.plan.textOf(h, 'text'), rarity: h.rarity, none: false, job: h.job, ability: h.ability, face: h.face, color: h.color, hit: false, luck: LUCK[h.rarity],
  })));
  assert.equal(host[0].items.length, 12);
  const stage = viewOf(to(1, 'stage', 'ready')).pool;
  assert.deepEqual(stage.map((g) => [g.key, g.label]), [['stage', '演出'], ['guest', '特別ゲスト']]);
  for (const [g, list] of [[stage[0], G.stages], [stage[1], G.guests]]) {
    assert.deepEqual(g.items, order(list).map((x) => ({
      id: x.id, name: x.name, text: Dopa.plan.textOf(x, 'text'), rarity: x.rarity, none: x.id === 'nobody', job: null, ability: null, face: null, color: null, hit: false, luck: LUCK[x.rarity],
    })));
  }
  for (const g of host.concat(stage)) for (const x of g.items) assert.deepEqual(Object.keys(x), ITEM_KEYS);
  const nobody = stage[1].items.at(-1);
  assert.deepEqual([nobody.id, nobody.rarity, nobody.none, nobody.luck], ['nobody', 'N', true, 'はずれ…'], 'だれも来ない年（D-130 (2)）');
});

test('pool の rates：珍しいものからの順で、合計100。引く前も、引いたあとも、引き直したあとも「はじめの数」のまま。企画「豪華セット大作戦」の確定は入る', () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    for (const phase of ['host', 'stage']) {
      let s = to(seed, phase, 'ready');
      const base = noHit(viewOf(s).pool);
      for (const g of base) {
        assert.deepEqual(g.rates.map((r) => r.rarity), ['SSR', 'SR', 'R', 'N']);
        assert.equal(g.rates.reduce((a, r) => a + r.chance, 0), 100);
      }
      // はじめの数は、引く前の「出る確率」のシートと同じ
      assert.deepEqual(base.map((g) => g.rates.slice().reverse()), viewOf(s).oddsTable.groups.map((g) => g.rates));
      for (const a of [{ type: 'draw' }, { type: 'redraw', at: 0 }, { type: 'redraw', at: 2 }]) {
        s = step(s, phase === 'host' && a.at !== undefined ? { type: 'redraw' } : a).state;
        assert.deepEqual(noHit(viewOf(s).pool), base, `seed ${seed} ${phase}`);
      }
    }
  }
  const plan = (theme, stage) => viewOf(withChoices(to(2, 'stage', 'ready'), theme, null, { stage })).pool.map((g) => g.rates.map((r) => r.chance));
  const want = (kind, floor) => {
    const w = G.odds[kind].map((x, k) => (k < floor ? 0 : x));
    return Dopa.gacha.percents(w).reverse();
  };
  assert.deepEqual(plan(null, null), [plain(want('stage', 0)), plain(want('guest', 0))]);
  assert.deepEqual(plan('set', null), [plain(want('stage', 2)), plain(want('guest', 2))]);
  for (const r of plan('set', null)) assert.deepEqual(r.slice(2), [0, 0], 'R と N は出ない');
});

test('pool の hit：引く前は全部 false。引いたあとは tiles と同じものだけが true（司会1人、演出2つ、特別ゲスト1つ）', () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    let h = to(seed, 'host', 'ready');
    assert.deepEqual(hits(viewOf(h).pool), [[]]);
    for (let k = 0; k < 3; k += 1) {
      h = step(h, k ? { type: 'redraw' } : undefined).state;
      const v = viewOf(h);
      assert.deepEqual(hits(v.pool), [[h.choices.host]]);
      const [t] = v.tiles;
      const row = v.pool[0].items.find((x) => x.hit);
      for (const key of ['id', 'name', 'text', 'rarity', 'none', 'job', 'ability', 'face', 'color', 'luck']) assert.deepEqual(row[key], t[key], key);
    }
    let s = to(seed, 'stage', 'ready');
    assert.deepEqual(hits(viewOf(s).pool), [[], []]);
    for (let k = 0; k < 4; k += 1) {
      s = step(s, k ? { type: 'redraw', at: k - 1 } : undefined).state;
      const [stages, guests] = hits(viewOf(s).pool);
      assert.deepEqual(stages.slice().sort(), plain(s.choices.stage).sort());
      assert.deepEqual(guests, [s.guest]);
    }
  }
});

test('luck：5つの抽選で同じ言葉（config.gacha.texts.luck）。珍しさだけで決まり、wheel・tiles・lineup・pool のどの行も、その行の珍しさのひと言', () => {
  assert.deepEqual(G.texts.luck, LUCK);
  const seen = new Set();
  for (let seed = 1; seed <= 12; seed += 1) {
    for (const phase of DRAWS) for (const stage of ['ready', 'done']) {
      const v = viewOf(to(seed, phase, stage));
      const rows = [...(v.wheel ? v.wheel.options : []), ...(v.tiles || []), ...(v.pool || []).flatMap((g) => g.items), ...(v.lineup ? v.lineup.rows : [])];
      for (const x of rows) {
        assert.equal(x.luck, x.rarity ? LUCK[x.rarity] : null, `${phase} ${stage}`);
        seen.add(x.luck);
      }
      if (phase === 'cast' && stage === 'ready') assert.ok(v.lineup.rows.every((x) => x.luck === null), '引く前の歌手の行は null');
    }
  }
  assert.deepEqual([...seen].filter(Boolean).sort(), Object.values(LUCK).sort());
  // 言葉は config の1か所から
  const D = loadEngine();
  D.config.gacha.texts.luck.N = 'ちがう言葉';
  const s = D.engine.apply(D.engine.create({ seed: 1 }), { type: 'advance' }).state;
  const { options } = D.engine.view(withChoices(Object.assign(plain(s), { phase: 'sponsor' }), null, null)).wheel;
  assert.equal(options.find((x) => x.rarity === 'N').luck, 'ちがう言葉');
});

test('漏れ：引く前の view は、次に引くものが変わっても（乱数が違っても）同じ＝hit・luck も当たりを教えない', () => {
  for (const phase of DRAWS) {
    const s = to(5, phase, 'ready');
    const base = viewOf(s);
    const got = new Set();
    for (let k = 1; k <= 12; k += 1) {
      const other = Object.assign(plain(s), { rng: s.rng + k * 7919 });
      assert.deepEqual(viewOf(other), base, phase);
      got.add(JSON.stringify(step(other).events[0].items.map((x) => x.id)));
    }
    assert.ok(got.size > 1, `${phase}：足場（引くものが変わっている）`);
    for (const x of (base.wheel ? base.wheel.options : []).concat((base.pool || []).flatMap((g) => g.items))) assert.equal(x.hit, false);
  }
});

test('pool は司会と演出の抽選だけ。ほかの phase では null。view は state を書き換えず、返した face を書き換えても config は変わらない', () => {
  let s = Dopa.engine.create({ seed: 3 });
  const seen = new Set();
  for (let i = 0; i < 3000 && s.year === 1 && s.phase !== 'ending'; i += 1) {
    const json = JSON.stringify(s);
    assert.equal(Dopa.engine.view(s).pool !== null, ['host', 'stage'].includes(s.phase), s.phase);
    assert.equal(JSON.stringify(s), json);
    seen.add(s.phase);
    s = step(s).state;
  }
  for (const phase of ['year', 'plan', 'host', 'stage', 'show', 'result']) assert.ok(seen.has(phase), phase);
  const D = loadEngine();
  let h = D.engine.create({ seed: 3 });
  while (h.phase !== 'host') h = D.engine.apply(h, D.engine.actions(h)[0]).state;
  const before = JSON.stringify(D.config.plan.hosts);
  D.engine.view(h).pool[0].items[0].face.hair = 99;
  assert.equal(JSON.stringify(D.config.plan.hosts), before);
});

test('draw.redraw.after：引き直しに使ったあとの枚数で、そのとき出る drawn の tickets.after と同じ（スポンサーは返す分も引く）。引く前・引き直せないときは null', () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    for (const phase of DRAWS) {
      assert.equal(viewOf(to(seed, phase, 'ready')).draw.redraw.after, null);
      const s = to(seed, phase, 'done');
      const { redraw } = viewOf(s).draw;
      assert.equal(redraw.after, s.tickets - redraw.cost);
      const r = step(s, Dopa.engine.actions(s).find((a) => a.type === 'redraw'));
      assert.equal(r.events[0].tickets.after, redraw.after, phase);
      const poor = Object.assign(plain(s), { tickets: redraw.cost - 1 });
      assert.deepEqual([viewOf(poor).draw.redraw.can, viewOf(poor).draw.redraw.after], [false, null], phase);
      const just = Object.assign(plain(s), { tickets: redraw.cost });
      assert.equal(viewOf(just).draw.redraw.after, 0);
    }
  }
});

test('ticketsChanged.singerIds：能力でふえたときは、その能力の歌手（場所の順。引き直しなら出た1人）。スポンサー・目標達成では空', () => {
  const count = { ability: 0, two: 0, again: 0, sponsor: 0, win: 0 };
  for (let seed = 1; seed <= 80; seed += 1) {
    let s = Dopa.engine.create({ seed });
    for (let i = 0; i < 3000 && s.phase !== 'ending' && s.year === 1; i += 1) {
      const more = s.phase === 'cast' && s.tickets > 0 && Dopa.engine.actions(s).find((a) => a.type === 'redraw' && a.at === s.tickets % 8);
      const r = step(s, more || undefined);
      for (const e of plain(r.events.filter((x) => x.type === 'ticketsChanged'))) {
        if (e.why !== 'ability') assert.deepEqual(e.singerIds, [], e.why);
        else {
          const items = plain(r.events[0].items);
          const want = items.map((x) => r.state.singers.find((y) => y.id === x.id)).filter((x) => x.ability === 'planner' && Dopa.singers.rarityOf(x) !== 'N').map((x) => x.id);
          assert.ok(want.length > 0);
          assert.deepEqual(e.singerIds, want);
          assert.equal(e.after - e.before, want.length);
          if (want.length > 1) count.two += 1;
          if (more) count.again += 1;
        }
        count[e.why] += 1;
      }
      s = r.state;
    }
  }
  assert.ok(Object.values(count).every((n) => n > 0), JSON.stringify(count));
});
