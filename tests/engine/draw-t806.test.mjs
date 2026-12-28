// 5つの抽選・引き直し券・企画／スポンサー／司会／演出／特別ゲストの決まり・3つの遊び方（T-806。企画書17.7・D-106、docs/api.md 13節、
// docs/backlog.md「M8 の計画」T-806 の完了条件1〜4・6〜8）。期待する表と数は、見本 docs/mock/gacha-3.html から手で写した
// （企画とスポンサーの珍しさの印は、見本と4つちがう。T-817・D-130）。view に T-817 で足したもの（pool・luck など）は view-t817 のテスト。
// 引く部品（重さ・確定・天井）は gacha-t801、1組の上乗せと能力は lineup-t805、本番の式は show-formula-t802、保存の形は save の各テスト。
// 完了条件5（遊び方ごとに5年続く人の割合）は `node tools/sim.mjs --plays` で測る（ここでは、差の向きだけを少ない人数で見る）

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { withChoices, drawn } = require('../helpers/choices.js');

const Dopa = loadEngine();
const config = structuredClone(Dopa.config);
const G = config.gacha;
const P = config.plan;
const plain = (v) => JSON.parse(JSON.stringify(v));
const DRAWS = ['plan', 'sponsor', 'host', 'cast', 'stage'];
const LEVEL = { N: 0, R: 1, SR: 2, SSR: 3 };
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config, D);
  return D;
}
function step(D, s, a = D.engine.actions(s)[0]) {
  const r = D.engine.apply(s, a);
  assert.notEqual(r.events[0].type, 'rejected', `${s.phase} の ${JSON.stringify(a)}：${r.events[0].reason}`);
  return r;
}
function walk(D, s, stop) {
  let x = s;
  for (let i = 0; i < 3000 && !stop(x); i += 1) x = step(D, x).state;
  assert.ok(stop(x), `${x.phase} で止まらない`);
  return x;
}
const at = (phase, stage) => (s) => s.phase === phase && s.gacha.stage === stage;
const start = (D, seed) => D.engine.create({ seed });
const to = (D, seed, phase, stage = 'done') => walk(D, start(D, seed), at(phase, stage));
const redraws = (D, s) => plain(D.engine.actions(s).filter((a) => a.type === 'redraw'));
const rarityOf = (D, s, id) => D.singers.rarityOf(s.singers.find((x) => x.id === id));
// 券のたくさんあるエンジン（引き直しを何度も見る足場）
const rich = (patch = () => {}) => engineWith((c, D) => {
  c.gacha.tickets.start = 500;
  patch(c, D);
});

// ---------------------------------------------------------------------------
// 1. 局面と操作（13.1・13.2）
// ---------------------------------------------------------------------------

test('(1) 抽選は ready → done の2段で、proceed するまで phase が変わらない。操作は ready で draw だけ、done で proceed（先頭）と redraw。ほかは断る', () => {
  for (let seed = 1; seed <= 6; seed += 1) {
    let s = step(Dopa, start(Dopa, seed)).state;
    for (const [i, phase] of DRAWS.entries()) {
      assert.deepEqual([s.phase, s.gacha.stage, plain(Dopa.engine.actions(s))], [phase, 'ready', [{ type: 'draw' }]]);
      for (const bad of ['proceed', 'redraw', 'advance']) assert.equal(Dopa.engine.apply(s, { type: bad, at: 0 }).events[0].type, 'rejected');
      const r = step(Dopa, s);
      assert.equal(r.events[0].type, 'drawn');
      s = r.state;
      const ats = { cast: 8, stage: 3 }[phase];
      const want = ats ? Array.from({ length: ats }, (_, k) => ({ type: 'redraw', at: k })) : [{ type: 'redraw' }];
      assert.deepEqual(plain(Dopa.engine.actions(s)), [{ type: 'proceed' }, ...want]);
      for (const bad of [{ type: 'draw' }, { type: 'advance' }, { type: 'redraw', at: 8 }, { type: 'redraw', at: -1 }].concat(ats ? [{ type: 'redraw' }] : [])) {
        if (!ats && bad.type === 'redraw') continue; // 全体の引き直しは at を見ない
        const x = Dopa.engine.apply(s, bad);
        assert.deepEqual([x.events[0].type, x.state], ['rejected', s], `${phase} ${JSON.stringify(bad)}`);
      }
      const again = step(Dopa, s, want[0]).state;
      assert.deepEqual([again.phase, again.gacha.stage, again.day], [phase, 'done', s.day], '引き直しても、ルーレットの画面のまま');
      s = step(Dopa, again).state;
      assert.equal(s.phase, DRAWS[i + 1] || 'year');
    }
    assert.equal(s.gacha.stage, 'ready');
    assert.deepEqual(plain(Dopa.calendar.dateOf(s.day)), { month: 10, dayOfMonth: 10, monthIndex: 6 }, '日付は抽選の日へ飛ぶ');
    // 年表は、年の始めの1行と、抽選ごとに1行だけ（飛ばした日の小さなできごとは引かない）
    assert.deepEqual(plain(s.feed.map((x) => [x.kind, x.major])), Array.from({ length: 6 }, () => ['event', true]));
    assert.ok(s.feed.every((x) => !/[{}]|undefined|null/.test(x.text)), s.feed.map((x) => x.text).join());
  }
});

test('(1) drawn の形：what・again・at・items（場所・id・珍しさ）・券の前後。items は、そのあとの state と同じ', () => {
  const D = Dopa;
  for (let seed = 1; seed <= 5; seed += 1) {
    let s = step(D, start(D, seed)).state;
    while (DRAWS.includes(s.phase)) {
      const what = s.phase;
      for (const a of [{ type: 'draw' }, null]) {
        const before = s.tickets;
        const act = a || D.engine.actions(s).at(-1);
        const r = step(D, s, act);
        s = r.state;
        const e = plain(r.events[0]);
        assert.deepEqual(Object.keys(e), ['type', 'what', 'again', 'at', 'items', 'tickets']);
        const cost = before - e.tickets.after;
        assert.deepEqual([e.what, e.again, e.at, e.tickets.before], [what, !a, act.at === undefined ? null : act.at, before]);
        assert.ok(a ? cost === 0 : cost >= 1);
        const now = plain({ plan: [s.choices.theme], sponsor: [s.choices.sponsor], host: [s.choices.host], cast: s.cast.map((c) => c.id), stage: (s.choices.stage || []).concat(s.guest) }[what]);
        assert.deepEqual(e.items.map((x) => x.id), act.at === undefined ? now : [now[act.at]]);
        assert.deepEqual(e.items.map((x) => x.at), act.at === undefined ? now.map((_, i) => i) : [act.at]);
        for (const x of e.items) assert.ok(x.rarity in LEVEL);
      }
      s = step(D, s).state;
    }
  }
});

test('(6) 引き直さなければ、1年に押すのは11回（抽選5つ × 2 と、次の年へ。advance・perform・本番の終わりの知らせは自動）', () => {
  const D = engineWith((c) => (c.producer.targetStart = 0));
  for (let seed = 1; seed <= 5; seed += 1) {
    let s = start(D, seed);
    let press = 0;
    while (s.year === 1) {
      const a = D.engine.actions(s)[0];
      if (!['advance', 'perform'].includes(a.type) && !D.engine.view(s).notice) press += 1;
      s = step(D, s, a).state;
    }
    assert.equal(press, 11);
  }
});

// ---------------------------------------------------------------------------
// 2. 引き直し券（通算）
// ---------------------------------------------------------------------------

test('(2) 券：1年目は10枚。ふえるのはスポンサー・目標達成（+1）・段取り上手（+1）だけで、減るのは引き直しだけ。年をまたいで残り、マイナスにならない', () => {
  assert.deepEqual(G.tickets, { start: 10, win: 1 });
  const why = { sponsor: 0, win: 0, ability: 0, redraw: 0 };
  for (let seed = 1; seed <= 30; seed += 1) {
    let s = start(Dopa, seed);
    assert.equal(s.tickets, 10);
    for (let i = 0; i < 2000 && s.year <= 3 && !s.finished; i += 1) {
      const redraw = seed % 2 && (i * 7 + seed) % 3 ? redraws(Dopa, s)[(i + seed) % 8] : null; // 半分のシードは、適当な場所を引き直す
      const r = step(Dopa, s, redraw || undefined);
      let now = s.tickets;
      for (const e of plain(r.events)) {
        if (e.type === 'drawn') {
          assert.equal(e.tickets.before, now);
          if (e.again) why.redraw += 1;
          else assert.equal(e.tickets.after, now, 'はじめの1回は券を使わない');
          now = e.tickets.after;
        }
        if (e.type !== 'ticketsChanged') continue;
        assert.deepEqual([Object.keys(e), e.before], [['type', 'before', 'after', 'why', 'singerIds'], now]); // singerIds は T-817 で足した（D-130 (4)）
        const add = e.after - e.before;
        if (e.why === 'win') assert.deepEqual([add, r.state.judged.met], [1, true]);
        else if (e.why === 'sponsor') assert.equal(add, G.sponsors.find((x) => x.id === r.state.choices.sponsor).tickets);
        else {
          assert.equal(e.why, 'ability');
          const got = r.events[0].items.map((x) => r.state.singers.find((y) => y.id === x.id)).filter((x) => Dopa.singers.rarityOf(x) !== 'N' && x.ability === 'planner');
          assert.equal(add, got.length);
          assert.deepEqual(e.singerIds, plain(got.map((x) => x.id)));
        }
        if (e.why !== 'ability') assert.deepEqual(e.singerIds, []);
        why[e.why] += 1;
        now = e.after;
      }
      assert.equal(r.state.tickets, now, 'イベントのないところで動かない');
      assert.ok(now >= 0);
      if (s.phase === 'show' && r.state.phase === 'result') {
        const gained = r.state.judged.met ? 1 : 0;
        assert.deepEqual(plain(Dopa.engine.view(r.state).result.tickets), { gained, now });
      }
      s = r.state;
      assert.equal(Dopa.engine.view(s).tickets, s.tickets);
    }
  }
  assert.ok(Object.values(why).every((n) => n > 5), JSON.stringify(why));
});

test('(2) スポンサーの引き直しは、もらった券を返して1枚使う（cost ＝ もらった券 ＋ 1）。足りなければ出さず、理由を出す。0枚なら、どの抽選でも redraw が出ない', () => {
  let short = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = to(Dopa, seed, 'sponsor');
    const { tickets } = G.sponsors.find((x) => x.id === s.choices.sponsor);
    assert.equal(s.tickets, 10 + tickets);
    assert.deepEqual(plain(Dopa.engine.view(s).draw), { what: 'sponsor', stage: 'done', redraw: { can: true, cost: tickets + 1, after: 9, why: null } }); // after は T-817 で足した：10＋もらった券 −（1＋もらった券）
    const r = step(Dopa, s, { type: 'redraw' });
    const next = G.sponsors.find((x) => x.id === r.state.choices.sponsor);
    assert.notEqual(next.id, s.choices.sponsor, '直前と同じものは出ない');
    assert.deepEqual(plain(r.events.map((e) => e.tickets || [e.before, e.after])), [{ before: 10 + tickets, after: 9 }, [9, 9 + next.tickets]]);
    const poor = Object.assign(plain(s), { tickets });
    assert.deepEqual(redraws(Dopa, poor), []);
    assert.deepEqual(plain(Dopa.engine.view(poor).draw.redraw), { can: false, cost: tickets + 1, after: null, why: `引き直し券が足りない（${tickets + 1}枚いる）` });
    assert.equal(Dopa.engine.apply(poor, { type: 'redraw' }).events[0].type, 'rejected');
    short += 1;
  }
  assert.equal(short, 20);
  for (const phase of DRAWS) {
    const s = to(Dopa, 3, phase);
    assert.deepEqual(plain(Dopa.engine.actions(Object.assign(plain(s), { tickets: 0 }))), [{ type: 'proceed' }], phase);
    if (phase === 'sponsor') continue;
    const one = Object.assign(plain(s), { tickets: 1 });
    const r = step(Dopa, one, redraws(Dopa, one)[0]);
    assert.equal(r.events[0].tickets.after, 0, `${phase}：1枚で1回`);
  }
});

test('(2) 引ける人が1人もいなければ redraw が出ず、理由が出る。顔ぶれの残りが1人なら、その人が出る', () => {
  const s = plain(to(rich(), 4, 'cast'));
  const others = s.singers.filter((x) => !s.gacha.seen.includes(x.id)).map((x) => x.id);
  const one = Object.assign(plain(s), { gacha: Object.assign(plain(s.gacha), { seen: s.gacha.seen.concat(others.slice(1)) }) });
  assert.equal(redraws(Dopa, one).length, 8);
  const r = step(Dopa, one, { type: 'redraw', at: 2 });
  assert.equal(r.state.cast[2].id, others[0]);
  assert.deepEqual(plain(Dopa.engine.actions(r.state)), [{ type: 'proceed' }]);
  assert.deepEqual(plain(Dopa.engine.view(r.state).draw.redraw), { can: false, cost: 1, after: null, why: 'もう引ける人がいない' });
});

// ---------------------------------------------------------------------------
// 3. 歌手ガチャ（8連・天井・夏フェス）、同じシードなら同じ、保存
// ---------------------------------------------------------------------------

test('(3) 8連：重ならず、SR 以上が必ず1組。引き直しは選んだ1組だけが替わり、同じ年に一度出た歌手は出ない。SR 以上は5回目までに必ず出る（年をまたいで数える）', () => {
  const D = rich();
  let sure = 0;
  let carried = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    let s = start(D, seed);
    let miss = 0;
    for (let year = 1; year <= 2; year += 1) {
      s = walk(D, s, at('cast', 'done'));
      assert.equal(s.gacha.pity, miss, 'はじめの8連では数えない');
      if (year === 2 && miss) carried += 1;
      assert.equal(new Set(s.cast.map((c) => c.id)).size, 8);
      assert.ok(s.cast.some((c) => LEVEL[rarityOf(D, s, c.id)] >= 2), `seed ${seed} ${year}年目`);
      const seen = new Set(s.cast.map((c) => c.id));
      for (let k = 0; k < 13; k += 1) {
        const i = (k * 3 + seed) % 8;
        assert.equal(D.engine.view(s).lineup.pityLeft, 5 - miss);
        const r = step(D, s, { type: 'redraw', at: i });
        const { id } = r.state.cast[i];
        assert.ok(!seen.has(id), '一度出た歌手が、もう一度出た');
        seen.add(id);
        assert.deepEqual(plain(r.state.cast.filter((_, j) => j !== i)), plain(s.cast.filter((_, j) => j !== i)));
        assert.equal(r.state.cast[i].team, s.cast[i].team);
        const good = LEVEL[rarityOf(D, r.state, id)] >= 2;
        if (miss === 4) {
          assert.ok(good, '5回目は必ず');
          sure += 1;
        }
        miss = good ? 0 : miss + 1;
        assert.equal(r.state.gacha.pity, miss);
        s = r.state;
      }
      if (year === 1) {
        s = plain(walk(D, s, (x) => x.phase === 'result'));
        if (s.judged.verdict === 'fired') [s.judged.verdict, s.missStreak] = ['warned', 1];
        s = step(D, s).state;
        assert.deepEqual([s.gacha.pity, plain(s.gacha.seen)], [miss, []]);
      }
    }
  }
  assert.ok(sure > 20 && carried > 5, `${sure} ${carried}`);
});

test('(3) 夏フェス1位：SR 以上の歌手から年ごとに1人。同じ珍しさの中で4倍出やすく、出たら上乗せ +4 と印', () => {
  assert.deepEqual([G.pickup.weight, G.pickup.power], [4, 4]);
  let hit = 0;
  let same = 0;
  let rows = 0;
  for (let seed = 1; seed <= 1500; seed += 1) {
    const s = to(Dopa, seed, 'cast');
    const { festId } = s.gacha;
    const level = rarityOf(Dopa, s, festId);
    assert.ok(LEVEL[level] >= 2);
    const e = s.cast.filter((c) => rarityOf(Dopa, s, c.id) === level);
    hit += e.some((c) => c.id === festId) ? 1 : 0;
    same += e.length / s.singers.filter((x) => Dopa.singers.rarityOf(x) === level).length;
    const row = Dopa.engine.view(s).lineup.rows.find((x) => x.singerId === festId);
    if (!row || rows > 20) continue;
    rows += 1;
    assert.ok(row.marks.includes('フェス1位'));
    const boost = (x) => Dopa.lineup.boost(x, true)(x.singers.find((y) => y.id === festId), row.at, 8);
    assert.ok(near(boost(s) - boost(Object.assign(plain(s), { gacha: Object.assign(plain(s.gacha), { festId: null }) })), 4));
  }
  // 重さがみな同じなら hit は same ほど。4倍なので、ずっと多い（1回の8連で同じ人は出ないので、4倍より少し小さい）
  assert.ok(hit / same > 2.2 && hit / same < 4.2 && rows > 5, `${hit} / ${same.toFixed(1)}`);
});

test('(3) 同じシードと操作なら同じ結果。年の始めの保存から続けても同じ（券・天井の数えも続く）。抽選の途中は保存できない', () => {
  const D = rich((c) => (c.producer.targetStart = 0));
  const pick = (s, i) => {
    const acts = D.engine.actions(s);
    return acts[DRAWS.includes(s.phase) && i % 3 ? (i * 5) % acts.length : 0];
  };
  const play = (from, years) => {
    let s = from;
    const log = [];
    for (let i = 0; s.year < from.year + years; i += 1) {
      if (!(s.phase === 'year' && s.day === 0)) assert.equal(D.save.toRun(s), null);
      const r = step(D, s, pick(s, i));
      log.push(...r.events);
      s = r.state;
    }
    return { s, log: JSON.stringify(log) };
  };
  for (const seed of [1, 2, 3]) {
    const a = play(start(D, seed), 2);
    assert.equal(JSON.stringify(play(start(D, seed), 2)), JSON.stringify(a));
    const back = D.save.resume(D.save.parse(D.save.serialize({ best: null, run: D.save.toRun(a.s) })).run);
    assert.equal(JSON.stringify(back), JSON.stringify(a.s), 'resume は乱数を進めない');
    assert.ok(a.log.includes('"again":true'), '引き直しを含む');
    assert.equal(JSON.stringify(play(back, 1)), JSON.stringify(play(a.s, 1)));
  }
});

// ---------------------------------------------------------------------------
// 4. 企画・スポンサー・司会・演出・ゲストの表と、1つずつの決まり
// ---------------------------------------------------------------------------

// 珍しさの印の4つ（豪華セット大作戦 SSR・歌い出し勝負 SR・平成リバイバル R・あさなぎ化粧品 N）は、見本とちがう。
// 測った強さの順にそろえた（T-817。D-130。見本では SR・R・SR・R）。数と文は見本のまま
test('(4) 表：珍しさ（D-130 の4つのほか）・券・約束・文が見本のとおり', () => {
  const by = (list) => Object.fromEntries(['N', 'R', 'SR', 'SSR'].map((r) => [r, list.filter((x) => x.rarity === r).map((x) => x.name)]));
  assert.deepEqual(by(P.themes), {
    N: [], R: ['平成リバイバル', '全員が主役', '朱銀ガチ対決'], SR: ['涙と感動の名曲', '次世代ブレイク', '歌い出し勝負'], SSR: ['大トリ一本勝負', '大穴まつり', '豪華セット大作戦'],
  });
  assert.deepEqual(by(P.hosts.map((h) => ({ rarity: h.rarity, name: h.short }))), {
    N: ['局アナ（若手）', '局アナ（中堅）', '気象予報士'], R: ['湊川ことり', '双子の漫才師', '早瀬 リク'], SR: ['月野', '白石のぞみ', '黒部'], SSR: ['天野まさる', '夜桜 麗華', '福笑い ゴロー'],
  });
  assert.deepEqual(by(G.stages), { N: ['紙吹雪', 'スモーク', '手作りの看板'], R: ['フルオーケストラ', 'ドローンの演出'], SR: ['豪華なLEDセット', '年越しの花火'], SSR: ['空飛ぶステージ'] });
  assert.deepEqual(by(G.guests), { N: ['来られず……'], R: ['話題の天才子役'], SR: ['マックス・ブライトン選手'], SSR: ['伝説の歌姫 星川つばめ'] });
  const v = Dopa.engine.view(to(Dopa, 1, 'sponsor'));
  assert.deepEqual(plain(v.wheel.options.map((x) => [x.name, x.rarity, x.text, x.promise && x.promise.need])), [
    ['しおさい保険', 'N', '引き直し券 +1枚。約束なし', null],
    ['あさなぎ化粧品', 'N', '引き直し券 +1枚。約束：初出場を2組', 2],
    ['こがね食品', 'R', '引き直し券 +2枚。約束：演歌・歌謡曲を2組', 2],
    ['ひかり自動車', 'SR', '引き直し券 +3枚。約束：90・2000年代を2組', 2],
    ['ミナト飲料', 'SSR', '引き直し券 +5枚。約束：2010年代から後を3組', 3],
  ]);
  const texts = G.stages.concat(G.guests).map((x) => Dopa.plan.textOf(x, 'text'));
  assert.deepEqual(texts, ['番組全体 +0.2', '番組全体 +0.2', '番組全体 +0.1', '演歌・歌謡曲に +4', '2020年代・今年の曲に +4', '番組全体 +1.5', '大トリに +12', '番組全体 +3',
    '今年は都合がつかなかった', 'つなぎの時間に +6', '海外のメジャーリーガー。イベントの時間に +12', '一夜限りの復活。イベントから後ろ全部に +5']);
  assert.deepEqual(G.promise, { weight: 2, broken: -1 });
});

test('(4) 企画ルーレット：違う企画が6つ。今年の空気に合うものは必ず入り、airFits が付く。合う企画なら番組全体に +1', () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const s = to(Dopa, seed, 'plan', 'ready');
    const good = P.airs.find((a) => a.key === s.air.key).themes;
    assert.equal(new Set(s.gacha.wheel).size, 6);
    assert.ok(good.every((id) => s.gacha.wheel.includes(id)), `seed ${seed}`);
    const { options } = Dopa.engine.view(s).wheel;
    assert.deepEqual(plain(options.map((x) => [x.id, x.airFits])), plain(s.gacha.wheel.map((id) => [id, good.includes(id)])));
  }
  assert.equal(P.bonus.air, 1);
});

// 8連を何度も引いて、条件 is に合う歌手の割合を数える（choices を決めた歌手ガチャの ready から。seed を替えて n 回）
function castShare(D, choices, is, n = 400) {
  let got = 0;
  for (let seed = 1; seed <= n; seed += 1) {
    const s = withChoices(to(D, 1 + (seed % 20), 'cast', 'ready'), choices.theme || null, null, { sponsor: choices.sponsor || null });
    s.rng = seed * 7919;
    s.gacha.festId = null;
    const r = step(D, s).state;
    got += r.cast.filter((c) => is(r.singers.find((x) => x.id === c.id))).length;
  }
  return got / (n * 8);
}

test('(4) 企画の「出やすさ」：演歌・歌謡曲3倍、平成2倍、SSR 4倍、約束の相手2倍。引き直しの重さにも入る', () => {
  const enka = (x) => ['enka', 'kayo'].includes(x.genre);
  const heisei = (x) => ['y90', 'y00', 'y10'].includes(x.genre);
  const recent = (x) => ['y10', 'y20', 'now'].includes(x.genre);
  const odds = (p) => p / (1 - p);
  for (const [name, choices, is, times] of [['tear', { theme: 'tear' }, enka, 3], ['heisei', { theme: 'heisei' }, heisei, 2], ['promise', { sponsor: 'minato' }, recent, 2]]) {
    const ratio = odds(castShare(Dopa, choices, is)) / odds(castShare(Dopa, {}, is));
    assert.ok(ratio > times * 0.75 && ratio < times * 1.3, `${name} ${ratio.toFixed(2)}`);
  }
  const chance = (theme) => plain(Dopa.engine.view(withChoices(to(Dopa, 2, 'cast', 'ready'), theme, null)).oddsTable.groups[0].rates.map((x) => x.chance));
  assert.deepEqual(chance(null), [45, 35, 15, 5]);
  assert.deepEqual(chance('longshot'), [39, 31, 13, 17], '5 → 20 の割合');
});

test('(4) 企画の「確定」：歌い出し勝負は歌い出し2組が SR 以上、大トリ一本勝負は大トリが SSR。引き直しでも同じ。豪華セット大作戦は演出もゲストも SR 以上', () => {
  const D = rich();
  for (let seed = 1; seed <= 40; seed += 1) {
    for (const [theme, ats, floor] of [['open', [0, 1], 'SR'], ['finale', [7], 'SSR']]) {
      let s = step(D, withChoices(to(D, seed, 'cast', 'ready'), theme, null)).state;
      for (const i of ats) {
        assert.ok(LEVEL[rarityOf(D, s, s.cast[i].id)] >= LEVEL[floor], theme);
        s = step(D, s, { type: 'redraw', at: i }).state;
        assert.ok(LEVEL[rarityOf(D, s, s.cast[i].id)] >= LEVEL[floor], `${theme} の引き直し`);
      }
    }
    let s = step(D, withChoices(to(D, seed, 'stage', 'ready'), 'set', null)).state;
    for (let k = 0; k < 4; k += 1) {
      for (const x of D.engine.view(s).tiles) assert.ok(LEVEL[x.rarity] >= 2 && !x.none, x.name);
      s = step(D, s, { type: 'redraw', at: k % 3 }).state;
    }
  }
});

test('(4) 企画の「力」：演歌・歌謡曲1.5倍、平成1.3倍、初出場1.8倍（珍しさの力だけ）。全員が主役は、N がいなければ番組全体に +3', () => {
  const who = { tear: [1.5, (x) => ['enka', 'kayo'].includes(x.genre)], heisei: [1.3, (x) => ['y90', 'y00', 'y10'].includes(x.genre)], next: [1.8, (x) => x.appearances === 0] };
  const POWER = { N: 3, R: 6, SR: 10, SSR: 16 };
  const seen = { tear: 0, heisei: 0, next: 0 };
  const base = to(Dopa, 6, 'cast');
  for (const [theme, [times, is]] of Object.entries(who)) {
    for (const x of base.singers) {
      const s = singerWithout(x);
      const [on, off] = [theme, null].map((t) => Dopa.lineup.boost(withChoices(base, t, null), true)(s, 3, 8)); // つなぎ：だれでも○・重さ1
      const fest = x.id === base.gacha.festId ? 4 : 0;
      assert.ok(near(off, POWER[Dopa.singers.rarityOf(x)] + fest, 1e-6), `${x.name} ${off}`);
      assert.ok(near(on - fest, (off - fest) * (is(x) ? times : 1), 0.051), `${theme} ${x.name}`);
      if (is(x)) seen[theme] += 1;
    }
  }
  assert.ok(Object.values(seen).every((n) => n > 3));
  const items = (s) => plain(Dopa.show.extraItems(s)).filter((x) => x.kind === 'theme');
  const s = withChoices(base, 'all', null);
  const allN = plain(s);
  const noN = plain(s);
  for (const c of s.cast) {
    allN.singers.find((x) => x.id === c.id).appearances = 0;
    noN.singers.find((x) => x.id === c.id).appearances = 3;
  }
  assert.deepEqual(items(noN), [{ kind: 'theme', text: '企画「全員が主役」（全体 +3）', value: 3 }]);
  assert.deepEqual(items(allN), []);
  assert.ok(near(Dopa.show.expectedAvg(Object.assign(withChoices(noN, 'all', null), { order: noN.cast.map((c) => c.id) })) - Dopa.show.expectedAvg(Object.assign(withChoices(noN, null, null), { order: noN.cast.map((c) => c.id) })) - Dopa.plan.bonusFor(noN, 'all').air, 3, 1e-6));
});
const singerWithout = (x) => Object.assign({}, plain(x), { ability: null, star: x.star });

test('(4) 約束：本番までに組の数がそろえば何もなく、足りなければ番組全体に −1（文にも出る）。view の promise はいまの数', () => {
  const seen = { kept: 0, broken: 0 };
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = to(Dopa, seed, 'cast');
    const sponsor = G.sponsors.find((x) => x.id === s.choices.sponsor);
    const v = plain(Dopa.engine.view(s).lineup.promise);
    const items = plain(Dopa.show.extraItems(s)).filter((x) => x.kind === 'promise');
    if (!sponsor.promise) {
      assert.deepEqual([v, items], [null, []]);
      continue;
    }
    const { who, need } = sponsor.promise;
    const now = s.cast.map((c) => s.singers.find((x) => x.id === c.id)).filter((x) => (who.genres || []).includes(x.genre) || (who.tiers && x.appearances === 0)).length;
    assert.deepEqual(v, { label: who.label, need, now });
    assert.deepEqual(items, now >= need ? [] : [{ kind: 'promise', text: `${sponsor.name}の約束を守れず（全体 −1）`, value: -1 }]);
    seen[now >= need ? 'kept' : 'broken'] += 1;
  }
  assert.ok(seen.kept > 3 && seen.broken > 3, JSON.stringify(seen));
});

test('(4) 演出と特別ゲスト：決まった場所・相手の組だけ、または番組全体に、表の数。来ない年は何も足さない。2つの演出は重ならず、直前と同じものは出ない', () => {
  const s = withChoices(to(Dopa, 6, 'stage'), null, null);
  const enka = (x) => ['enka', 'kayo'].includes(x.genre);
  const young = (x) => ['y20', 'now'].includes(x.genre);
  const add = { // [1組ごと (i, 歌手), 番組全体]
    confetti: [() => 0, 0.2], smoke: [() => 0, 0.2], handmade: [() => 0, 0.1], orchestra: [(i, x) => (enka(x) ? 4 : 0), 0], drone: [(i, x) => (young(x) ? 4 : 0), 0],
    led: [() => 0, 1.5], fireworks: [(i) => (i === 7 ? 12 : 0), 0], flying: [() => 0, 3],
    nobody: [() => 0, 0], prodigy: [(i) => (i === 3 ? 6 : 0), 0], slugger: [(i) => (i === 4 ? 12 : 0), 0], legend: [(i) => (i >= 4 ? 5 : 0), 0],
  };
  const boosts = (x) => s.singers.flatMap((who) => Array.from({ length: 8 }, (_, i) => Dopa.lineup.boost(x, true)(who, i, 8)));
  const base = boosts(s);
  for (const x of G.stages.concat(G.guests)) {
    const on = withChoices(s, null, null, G.guests.includes(x) ? { guest: x.id } : { stage: [x.id] });
    const [each, all] = add[x.id];
    boosts(on).forEach((b, k) => assert.ok(near(b - base[k], each(k % 8, s.singers[Math.floor(k / 8)]), 1e-6), `${x.name} ${k}`));
    const items = plain(Dopa.show.extraItems(on)).filter((y) => y.kind === 'stage');
    assert.deepEqual(items, all ? [{ kind: 'stage', text: `${x.name}（全体 +${all}）`, value: all }] : [], x.name);
  }
  const D = rich();
  const none = new Set();
  for (let seed = 1; seed <= 30; seed += 1) {
    let x = to(D, seed, 'stage');
    for (let k = 0; k < 9; k += 1) {
      const before = x.choices.stage.concat(x.guest);
      assert.notEqual(before[0], before[1]);
      none.add(D.engine.view(x).tiles[2].none);
      x = step(D, x, { type: 'redraw', at: k % 3 }).state;
      const after = x.choices.stage.concat(x.guest);
      after.forEach((id, i) => assert.equal(id !== before[i], i === k % 3));
    }
  }
  assert.deepEqual([...none].sort(), [false, true], '来る年も来ない年もある');
});

test('(4) 司会の50%は plan.js の roll：引いても当たり外れは見えず（見込みは期待値）、state.rng を進めない', () => {
  const D = engineWith((c) => (c.gacha.odds.host = [0, 0, 1, 0]));
  let doku = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const s = to(D, seed, 'cast');
    if (s.choices.host !== 'doku') continue;
    doku += 1;
    const v = D.engine.view(s);
    const other = D.engine.view(withChoices(s, s.choices.theme, null, { sponsor: s.choices.sponsor }));
    assert.ok(near(v.lineup.forecast.average - other.lineup.forecast.average, 1.5, 0.11), '+4 と −1 の真ん中');
    // 行の luck（T-817。歌手の珍しさのひと言）は「大当たり！」になりうるが、珍しさだけで決まる（view-t817）。それを除いて、司会のくじの結果の文を探す
    const lineup = { ...v.lineup, rows: v.lineup.rows.map(({ luck, ...rest }) => rest) };
    assert.ok(!/大当たり|空回り/.test(JSON.stringify([lineup, v.tiles, v.feed, v.policy])));
  }
  assert.ok(doku > 5);
});

// ---------------------------------------------------------------------------
// 7. view（13.6）
// ---------------------------------------------------------------------------

test('(7) ルーレットの view：一覧と % は、引く前も、止まったあとも、引き直したあとも同じ（合計100）。変わるのは hit の1つだけ', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    for (const phase of ['plan', 'sponsor']) {
      let s = to(Dopa, seed, phase, 'ready');
      const strip = (x) => plain(Dopa.engine.view(x).wheel.options.map(({ hit, ...rest }) => rest));
      const base = strip(s);
      assert.equal(base.reduce((a, x) => a + x.chance, 0), 100);
      assert.deepEqual(plain(Dopa.engine.view(s).wheel.options.filter((x) => x.hit)), []);
      for (const a of [{ type: 'draw' }, { type: 'redraw' }, { type: 'redraw' }]) {
        s = step(Dopa, s, a).state;
        const v = Dopa.engine.view(s);
        assert.deepEqual(strip(s), base);
        assert.deepEqual(plain(v.wheel.options.filter((x) => x.hit).map((x) => x.id)), [phase === 'plan' ? s.choices.theme : s.choices.sponsor]);
        assert.deepEqual(plain(v.oddsTable.groups[0].items.map((x) => x.chance)), base.map((x) => x.chance));
        assert.ok(v.oddsTable.notes.includes('引き直しでは、いまのもの以外から出る'));
      }
    }
  }
});

test('(7) steps・tiles・lineup：形と、ready では歌手の欄が null。power はガチャの上乗せだけで、forecast は目標と見込み', () => {
  for (let seed = 1; seed <= 8; seed += 1) {
    for (const [i, phase] of DRAWS.entries()) for (const stage of ['ready', 'done']) {
      const s = to(Dopa, seed, phase, stage);
      const v = plain(Dopa.engine.view(s));
      assert.deepEqual(v.steps.map((x) => [x.key, x.label]), [['plan', '企画'], ['sponsor', 'スポンサー'], ['host', '司会'], ['cast', '歌手'], ['stage', '演出'], ['show', '本番']]);
      assert.deepEqual(v.steps.map((x) => x.state), v.steps.map((_, k) => (k < i ? 'done' : k === i ? 'now' : 'next')));
      assert.deepEqual([v.draw.what, v.draw.stage, v.draw.redraw.can], [phase, stage, stage === 'done']);
      for (const g of v.oddsTable.groups) if (g.rates) assert.equal(g.rates.reduce((a, x) => a + x.chance, 0), 100);
      if (v.tiles) {
        assert.equal(v.tiles.length, stage === 'ready' ? 0 : phase === 'host' ? 1 : 3);
        for (const t of v.tiles) for (const k of ['at', 'kind', 'id', 'name', 'text', 'rarity', 'none']) assert.ok(k in t, k);
      }
      if (!v.lineup) continue;
      assert.deepEqual(Object.keys(v.lineup), ['rows', 'forecast', 'promise', 'pityLeft', 'pickupId']);
      const { rows, forecast } = v.lineup;
      assert.equal(rows.length, 8);
      assert.equal(forecast.target, s.target);
      const empty = phase === 'cast' && stage === 'ready';
      assert.equal(forecast.average === null, empty);
      rows.forEach((r, at0) => {
        assert.deepEqual(Object.keys(r), ['at', 'key', 'label', 'note', 'good', 'bad', 'singerId', 'rarity', 'fit', 'ability', 'power', 'marks', 'isNew', 'luck']); // luck は T-817 で足した
        assert.equal(r.at, at0);
        assert.equal(r.label, G.positions[at0].label);
        assert.equal(r.singerId, empty ? null : s.cast[at0].id);
        assert.ok(r.marks.length <= 2);
        if (empty) assert.deepEqual([r.rarity, r.fit, r.power], [null, null, null]);
        else {
          const x = s.singers.find((y) => y.id === r.singerId);
          assert.ok(near(r.power, Dopa.lineup.boost(s, true)(x, at0, 8)) && [0, 1, 2].includes(r.fit) && r.isNew === (x.appearances === 0));
        }
      });
    }
  }
});

test('(7) forecast.average は、その8組で本番をしたときの平均視聴率の見込み：60シードの平均が、本番の平均と 0.5 も離れない。乱数を引かない', () => {
  let sum = 0;
  let real = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = to(Dopa, seed, 'stage');
    const json = JSON.stringify(s);
    sum += Dopa.engine.view(s).lineup.forecast.average;
    assert.equal(JSON.stringify(s), json);
    for (let k = 1; k <= 6; k += 1) real += walk(Dopa, Object.assign(plain(s), { rng: s.rng + k * 7919 }), (x) => x.phase === 'result').judged.avgRating / 6;
  }
  assert.ok(near(sum / 60, real / 60, 0.5), `見込み ${(sum / 60).toFixed(2)}・本番 ${(real / 60).toFixed(2)}`);
});

// ---------------------------------------------------------------------------
// 8. 遊び方（13.9）
// ---------------------------------------------------------------------------

test('(8) 遊び方：none は引き直さず（balanced と同じ）、spend は歌手ガチャで券を使い切り、save は去年届かなかった年だけ使う。続く年数は none < spend < save', () => {
  const S = Dopa.sim;
  assert.deepEqual(plain([S.policies, S.plays]), [['balanced', 'popular'], ['none', 'spend', 'save']]);
  const used = (policy, seed) => {
    const years = [];
    let s = start(Dopa, seed);
    while (s.phase !== 'ending' && s.year <= 12) {
      const a = S.decide(s, policy);
      if (a.type === 'redraw') {
        assert.equal(s.phase, 'cast');
        const power = Dopa.engine.view(s).lineup.rows.map((r) => r.power);
        assert.equal(power[a.at], Math.min(...power), 'いちばん足しの小さい1組から');
        years.push([s.year, s.missStreak]);
      }
      const r = step(Dopa, s, a);
      if (policy === 'spend' && s.phase === 'cast' && a.type === 'proceed') assert.equal(s.tickets, 0);
      s = r.state;
    }
    return years;
  };
  for (let seed = 1; seed <= 10; seed += 1) {
    assert.deepEqual(used('none', seed), []);
    assert.ok(used('spend', seed).some(([y]) => y === 1));
    assert.ok(used('save', seed).every(([, miss]) => miss > 0));
  }
  const run = (policy) => S.many({ n: 60, mode: 'normal', policy });
  const rows = run('none');
  assert.equal(JSON.stringify(rows.map((r) => r.yearRows)), JSON.stringify(run('balanced').map((r) => r.yearRows)));
  for (const r of rows) assert.equal(r.tickets, r.yearRows.at(-1).tickets);
  const mean = [rows, run('spend'), run('save')].map((x) => S.stats(x).yearsMean);
  assert.ok(mean[0] < mean[1] && mean[1] < mean[2], mean.join());
});
