'use strict';
// 企画書 17.8（区切りB の見せ方の直し。D-128・D-130・D-131）の決まりを、公開の操作だけで何人も遊んで確かめる（持ち主：qa）。
// 期待する字と印は、企画書と決定から先に書き写したもの（config から読まない）。画面の見え方は確かめない（e2e と目視）。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

// 17.8 (2)・D-130
const LUCK = { SSR: '大当たり！', SR: '当たり！', R: 'まずまず', N: 'はずれ…' };
const ORDER = { SSR: 0, SR: 1, R: 2, N: 3 };
const PLAN_MARKS = {
  大トリ一本勝負: 'SSR', 大穴まつり: 'SSR', 豪華セット大作戦: 'SSR',
  歌い出し勝負: 'SR', 次世代ブレイク: 'SR', 涙と感動の名曲: 'SR',
  平成リバイバル: 'R', 朱銀ガチ対決: 'R', 全員が主役: 'R',
};
const SPONSOR_MARKS = { ミナト飲料: 'SSR', ひかり自動車: 'SR', こがね食品: 'R', しおさい保険: 'N', あさなぎ化粧品: 'N' };
const DRAWS = ['plan', 'sponsor', 'host', 'cast', 'stage'];

const PEOPLE = 40;
const YEARS = 6;

// 引き直しを多めにして遊び、抽選の画面の view と、1手ごとのイベントを集める
function walk(visit) {
  const { Dopa, E } = D.load();
  const seen = { phases: new Set(), redraws: 0, gains: new Set(), hosts: new Set(), words: new Set(), broke: 0, results: 0 };
  for (let seed = 8100; seed < 8100 + PEOPLE; seed++) {
    const rnd = D.mulberry32(seed * 31);
    let state = E.create({ seed });
    for (let n = 0; n < 3000 && state.phase !== 'ending' && state.year <= YEARS; n++) {
      const actions = E.actions(state);
      const view = E.view(state);
      visit.screen({ Dopa, state, view, actions, seen });
      // 引けるうちは、6割で引き直しを選ぶ
      const again = actions.filter((a) => a.type === 'redraw');
      const action = again.length && rnd() < 0.6 ? again[Math.floor(rnd() * again.length)] : actions[0];
      const out = E.apply(state, action);
      assert.ok(!out.events.some((e) => e.type === 'rejected'), `seed ${seed}: 出した操作が断られた`);
      if (visit.step) visit.step({ Dopa, before: state, action, events: out.events, state: out.state, seen });
      state = out.state;
    }
  }
  return seen;
}

test('17.8 (1)：企画とスポンサーの一覧の全部の行に、回す前から珍しさの印がある。印は D-130 のとおりで、当たりはまだ分からない', () => {
  const marks = { plan: PLAN_MARKS, sponsor: SPONSOR_MARKS };
  const met = { plan: new Set(), sponsor: new Set() };
  walk({
    screen({ state, view }) {
      if (state.phase !== 'plan' && state.phase !== 'sponsor') return;
      for (const o of view.wheel.options) {
        assert.equal(o.rarity, marks[state.phase][o.name], `${state.phase}「${o.name}」の印`);
        met[state.phase].add(o.name);
        // o.luck は、印ごとに決まる言葉（どの行にも付き、画面は当たりの行にだけ出す）。引く前に立ってはいけないのは hit
        if (view.draw.stage === 'ready') assert.ok(!o.hit, `引く前に当たりがある（${o.name}）`);
      }
    },
  });
  assert.equal(met.plan.size, Object.keys(PLAN_MARKS).length, '企画が全部は出ていない');
  assert.equal(met.sponsor.size, Object.keys(SPONSOR_MARKS).length, 'スポンサーが全部は出ていない');
});

test('17.8 (2)：5つの抽選で、当たった行・札のひと言が珍しさと合い、同じ言葉を使う', () => {
  const words = {};
  const check = (phase, x, where) => {
    assert.equal(x.luck, LUCK[x.rarity], `${phase} ${where}：${x.rarity} のひと言`);
    (words[phase] = words[phase] || new Set()).add(x.rarity);
  };
  walk({
    screen({ state, view }) {
      if (!DRAWS.includes(state.phase) || view.draw.stage !== 'done') return;
      if (view.wheel) {
        const hit = view.wheel.options.filter((o) => o.hit);
        assert.equal(hit.length, 1, `${state.phase}：当たりの行が1つでない`);
        check(state.phase, hit[0], hit[0].name);
      } else if (view.tiles) {
        for (const t of view.tiles) check(state.phase, t, t.name);
      } else {
        for (const r of view.lineup.rows) check(state.phase, r, r.label);
      }
    },
  });
  for (const p of DRAWS) assert.ok(words[p] && words[p].size >= 3, `${p}：ひと言を3種類以上は見ていない（${words[p] && [...words[p]]}）`);
});

test('17.8 (3)：司会は、引く前も引いたあとも12人が珍しさの順に並び、引いたあとは選ばれた1人の行だけが当たり', () => {
  const hosts = new Set();
  walk({
    screen({ state, view }) {
      if (state.phase !== 'host') return;
      assert.equal(view.pool.length, 1);
      const items = view.pool[0].items;
      assert.equal(items.length, 12, '12人でない');
      assert.equal(new Set(items.map((x) => x.id)).size, 12, '同じ人が2回出ている');
      for (let i = 1; i < items.length; i++) assert.ok(ORDER[items[i - 1].rarity] <= ORDER[items[i].rarity], '珍しさの順でない');
      for (const x of items) assert.ok(x.name && x.face && x.rarity, `${x.name || x.id}：顔か印がない`);
      const hit = items.filter((x) => x.hit);
      if (view.draw.stage === 'ready') {
        assert.equal(hit.length, 0, '引く前に当たりがある');
        return;
      }
      assert.equal(hit.length, 1, '当たりの行が1つでない');
      assert.equal(hit[0].id, state.choices.host, '光る行が、決まった司会でない');
      assert.equal(hit[0].luck, LUCK[hit[0].rarity]);
      hosts.add(hit[0].id);
    },
  });
  assert.equal(hosts.size, 12, `当たった司会が12人そろっていない（${hosts.size}）`);
});

test('17.8 (4)：演出と特別ゲストは、引いた3枚と残りの一覧を合わせると、候補の全部が1回ずつになる', () => {
  let checked = 0;
  walk({
    screen({ Dopa, state, view }) {
      if (state.phase !== 'stage') return;
      const all = [...Dopa.config.gacha.stages, ...Dopa.config.gacha.guests].map((x) => x.id).sort();
      const listed = Array.from(view.pool).flatMap((g) => Array.from(g.items, (x) => x.id)).sort(); // vm の配列を、こちらの配列に写して比べる
      assert.deepEqual(listed, all, '一覧に抜けか重なりがある');
      for (const g of view.pool) for (let i = 1; i < g.items.length; i++) assert.ok(ORDER[g.items[i - 1].rarity] <= ORDER[g.items[i].rarity], `${g.label}：珍しさの順でない`);
      if (view.draw.stage !== 'done') return;
      const tiles = Array.from(view.tiles, (t) => t.id);
      assert.equal(tiles.length, 3);
      assert.equal(new Set(tiles).size, 3, '同じものが2枚');
      for (const id of tiles) assert.ok(listed.includes(id), `札の ${id} が一覧にない`);
      checked++;
    },
  });
  assert.ok(checked > 100);
});

test('17.8 (5)：引き直し券の枚数は、どの抽選の画面でも持っている枚数。使ったあとの枚数・ふえた枚数・結果の枚数が、実際の増減と合う', () => {
  const whys = new Set();
  let gainedYears = 0;
  let promised = 0;
  walk({
    screen({ state, view, actions }) {
      if (DRAWS.includes(state.phase)) {
        assert.equal(view.tickets, state.tickets, `${state.phase}：帯の枚数`);
        if (view.draw.stage === 'done') {
          const rd = view.draw.redraw;
          assert.equal(rd.can, actions.some((a) => a.type === 'redraw'), `${state.phase}：引けるかの表示`);
          if (rd.can) assert.equal(rd.after, state.tickets - rd.cost, `${state.phase}：使ったあとの枚数`);
          else if (state.tickets < rd.cost) assert.ok(rd.why, `${state.phase}：足りないのに理由がない`);
        }
      }
      if (state.phase === 'result') {
        const t = view.result.tickets;
        assert.equal(t.now, state.tickets, '結果の枚数');
        if (view.result.met) {
          assert.ok(t.gained > 0, '目標を達成したのに券がふえていない');
          gainedYears++;
        } else assert.ok(!t.gained, '届かなかったのに券がふえている');
      }
    },
    step({ before, action, events, state }) {
      const drawn = events.find((e) => e.type === 'drawn');
      const changed = events.filter((e) => e.type === 'ticketsChanged');
      if (!drawn) return;
      const rd = before && action.type === 'redraw';
      if (rd) {
        assert.equal(drawn.tickets.before, before.tickets);
        promised++;
      }
      assert.ok(drawn.tickets.after >= 0, '券がマイナス');
      let now = drawn.tickets.after;
      for (const c of changed) {
        assert.equal(c.before, now, `${c.why}：前の数がつながらない`);
        assert.ok(c.after > c.before);
        now = c.after;
        whys.add(c.why);
        if (c.why === 'ability') {
          assert.ok(c.singerIds && c.singerIds.length, '能力でふえたのに、だれの能力かがない');
          assert.equal(new Set(c.singerIds).size, c.singerIds.length);
          for (const id of c.singerIds) assert.ok(state.singers.some((s) => s.id === id), id);
        }
      }
      assert.equal(state.tickets, now, '引いたあとの持ち枚数');
    },
  });
  assert.ok(whys.has('sponsor') && whys.has('ability'), `ふえ方を全部は見ていない（${[...whys]}）`);
  assert.ok(gainedYears > 0 && promised > 0);
});

test('17.8 (2) の漏れ：引く前の view は、乱数の位置がちがっても同じ（先の結果が入っていない）', () => {
  let states = 0;
  walk({
    screen({ Dopa, state, view }) {
      if (!DRAWS.includes(state.phase) || view.draw.stage !== 'ready') return;
      for (const rng of [1, 123456789, 4000000000]) {
        assert.deepEqual(Dopa.engine.view(Object.assign({}, state, { rng })), view, `${state.phase}：引く前の画面の中身が乱数で変わる`);
      }
      states++;
    },
  });
  assert.ok(states > 500);
});
