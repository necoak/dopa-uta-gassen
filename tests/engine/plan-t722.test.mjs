// 毎年ちがう企画会議の2回目（T-722。企画書16.9、D-088、docs/api.md 12.10、docs/backlog.md「T-722 の完了条件」）。
// 期待する決まりは企画書と 12.10 の表から写す。数は仮なので config から読み、文と同じこと・そのとおり効くことを見る。
// (1) 司会7人の性格　(2) 空気・去年と同じの上乗せ　(3) 裏番組　(4) 履歴・extras の文　(5) sim の AI と遊び方・年の行　(6) tools/sim.mjs --plans
// (7) 画面のための view（T-723）：policy.theme の air・repeat、show・result の extras・extraItems、planHistory と、企画の記録のない保存

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { pinTheme, noRules, offerPlan } = require('../helpers/plan.js');
const { pickColumn, toRound } = require('../helpers/booking.js');
const tool = await import(new URL('../../tools/sim.mjs', import.meta.url).href);

const Dopa = loadEngine();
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
// 降板・活動自粛・引退宣言・ニュース・急な話のない年（企画会議の効き目だけを見る足場）
function quiet(c) {
  c.trouble.heavy.maxPerYear = 0;
  c.trouble.suspension.rate = 0;
  c.growth.farewell.announce.rate = 0;
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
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
const at = (D, seed, phase) => run(D.engine, D.engine.create({ seed }), (x) => x.phase === phase);
// 本番の全部の点（[{ minute, us, singer, … }]）。出来は state.rng で決まるので、同じ state なら同じ
function curveOf(D, s) {
  const out = [];
  run(D.engine, s, (x) => x.show.index === x.show.total, (b, r) => {
    const e = r.events[0];
    for (const p of e.curve) out.push(Object.assign({ singer: s.singers.find((x) => x.id === e.singerId), hit: e.hit, closeBonus: e.closeBonus }, p));
  });
  return out;
}
const withHost = (s, host) => Object.assign(plain(s), { choices: Object.assign(plain(s.choices), { host }) });

// 企画の決まりも空気の上乗せもないエンジン（司会と裏番組だけを見る）
const BARE = engineWith((c) => (quiet(c), noRules(c), (c.plan.bonus.air = 0)));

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
  for (let seed = 1; seed <= 2000; seed += 1) for (const year of [1, 2]) if (BARE.plan.flat(Object.assign({}, s, { seed, year })) > 0) won += 1;
  assert.ok(near(won / 4000, r.prob, 0.03), `${won / 4000}`);
});

test('(1) 毒舌芸人の当たり外れは、本番に入るまで view とイベントに出ない（見込みは期待値）。本番に入ると extras に出る', () => {
  const E = BARE.engine;
  const r = ruleOf('doku', 'roll');
  const mean = r.prob * r.hit + (1 - r.prob) * r.miss;
  let pairs = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const order = withHost(at(BARE, seed, 'order'), 'doku');
    // 司会の当たり外れだけがちがうシード（裏番組の見出しは同じ）を探して、同じ場面の見え方を比べる
    const rollAt = (x) => BARE.plan.flat(Object.assign({}, order, { seed: x }));
    const rival = JSON.stringify(E.view(order).air);
    let other = 1000 * seed;
    while (rollAt(other) === rollAt(order.seed) || JSON.stringify(E.view(Object.assign({}, order, { seed: other })).air) !== rival) other += 1;
    assert.deepEqual(plain(E.view(Object.assign({}, order, { seed: other }))), plain(E.view(order)), `seed ${seed}`);
    pairs += 1;
    assert.ok(near(BARE.show.expectedAvg(order) - BARE.show.expectedAvg(withHost(order, 'ana')), mean, 1e-6));
    // 司会を決めてから本番の前の日まで、イベントと履歴に出ない（どちらのシードでも文は同じひな形）
    const texts = [];
    const show = run(E, order, (x) => x.phase === 'show', (b, x) => x.state.phase !== 'show' && texts.push(JSON.stringify(x.events)));
    assert.ok(texts.every((x) => !/大当たり|空回り|roll/.test(x)));
    assert.ok(E.view(show).show.extras.some((x) => /毒舌|黒部/.test(x) && /大当たり（全体 \+4）|空回り（全体 −1）/.test(x)));
  }
  assert.equal(pairs, 12);
});

test('(1) ケチ進行で局アナに替えると、どの司会の効き目も消える（本番が、はじめから局アナの年と同じ）', () => {
  const E = BARE.engine;
  for (const h of P.hosts.filter((x) => !x.anchor)) {
    const s = withHost(at(BARE, 3, 'order'), h.id);
    s.money = plain(s.money);
    s.money.meeting += 10; // T-729：高い司会に替えても、曲順を閉じたときにもう一度ケチ進行にならないように（足場）
    s.money.spend = s.money.spend.filter((x) => x.key !== 'host').concat([{ key: 'host', id: h.id, label: h.name, value: h.cost }]);
    const cut = Object.assign(plain(s), { phase: 'cut', cutting: { done: [], gain: 0 }, event: { key: 'cut', day: s.day, random: true } });
    cut.money.meeting -= 50;
    const opt = E.view(cut).cut.options.find((o) => o.kind === 'host');
    assert.ok(opt.loss.includes(Dopa.plan.textOf(h, 'text')), opt.loss);
    const after = step(E, cut, { type: 'cut', id: opt.id }).state;
    assert.equal(after.choices.host, 'ana');
    // 曲順の画面に戻して、本番まで
    const back = Object.assign(plain(after), { phase: 'order', cutting: null, event: plain(s.event) });
    back.money.meeting += 50;
    const show = run(E, back, (x) => x.phase === 'show');
    assert.ok(E.view(show).show.extras.every((x) => !/大当たり|空回り/.test(x)));
    const ana = run(E, withHost(s, 'ana'), (x) => x.phase === 'show');
    assert.deepEqual(curveOf(BARE, show).map((p) => p.us), curveOf(BARE, ana).map((p) => p.us), h.id);
  }
});

// ---------------------------------------------------------------------------
// (2) 空気・去年と同じ（企画書16.9「空気に合う企画は、番組全体に上乗せ」「去年と同じだと飽きられる」。完了条件2）
// ---------------------------------------------------------------------------

test('(2) 空気に合う企画は、番組全体にちょうど札の数（+0.5）、去年と同じ企画は −1。両方なら足した数。世代の取りこぼしで減らない', () => {
  const D = engineWith((c) => (quiet(c), noRules(c)));
  const E = D.engine;
  let lacks = 0;
  const good = 'heisei'; // 決まりのない企画（noRules）。どの空気にも合う
  for (let seed = 1; seed <= 6; seed += 1) {
    const show = plain(at(D, seed, 'show'));
    if (seed % 2) for (const x of show.singers) x.reach[6] *= 0.3; // T-729：おすすめ・おまかせが世代の穴を埋めるので、70代に届かない年を足場で作る
    if (D.show.shortfallFactor(show) < 0.98) lacks += 1; // 取りこぼしのある顔ぶれ
    const last = { theme: good, themes: [good, 'all', 'set'], hosts: ['big', 'pop', 'ana'] };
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

test('(2) 企画会議の札に出した air・repeat が、そのまま本番の数字になる（本物の数。どの企画・どの空気でも。2年目以降も）', () => {
  const D = engineWith(quiet);
  const E = D.engine;
  let seen = { air: 0, repeat: 0, none: 0 };
  for (let seed = 1; seed <= 25; seed += 1) {
    let s = E.create({ seed });
    for (let year = 1; year <= 2; year += 1) {
      s = run(E, s, (x) => x.phase === 'plan');
      // 去年の企画があれば、それを選ぶ
      const cards = plain(E.view(s).plan.themes);
      const card = cards.find((t) => t.repeat) || cards[seed % 3];
      s = run(E, step(E, s, { type: 'pickTheme', theme: card.id }).state, (x) => x.phase === 'show');
      const parts = D.plan.flatParts(s);
      const got = (k) => sum(parts.filter((x) => x.kind === k).map((x) => x.value));
      assert.deepEqual([got('air'), got('repeat')], [card.air, card.repeat]);
      seen[card.repeat ? 'repeat' : card.air ? 'air' : 'none'] += 1;
      s = run(E, s, (x) => x.phase === 'result');
      if (!E.actions(s).some((a) => a.type === 'nextYear')) break;
      s = step(E, s, { type: 'nextYear' }).state;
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

test('(3) 裏番組は、表の世代・時間だけ数字を取っていき、強く届く歌手・当たった歌手の時間は取られない。静かな年は何も引かない', () => {
  const D = engineWith(quiet);
  const none = engineWith((c) => (quiet(c), c.show.rivals.forEach((r) => (r.ura.drain = 0))));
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
        const drain = config.show.rivals.find((r) => r.key === key).ura.drain;
        assert.equal(drain, URA_DRAIN[key]);
        for (const g of u.gens) {
          const reach = p.singer.reach[config.generations.findIndex((x) => x.key === g)];
          const kept = u.kept === 'hit' ? p.hit : reach >= strong;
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

test('(3) 目玉の局の本番の数字は、その年いちばん強い段（食いちがいがない）。見込み（曲順の発表）にも裏番組の分が入る', () => {
  const none = engineWith((c) => (quiet(c), c.show.rivals.forEach((r) => (r.ura.drain = 0))));
  const D = engineWith(quiet);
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
  const D = engineWith(quiet);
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
      if (!E.actions(s).some((a) => a.type === 'nextYear')) break;
      s = step(E, s, { type: 'nextYear' }).state;
    }
  }
});

test('(4) 企画会議の履歴：空気に合う・去年と同じの上乗せをかっこの中に。どちらでもなければ付けない', () => {
  const D = engineWith(quiet);
  const E = D.engine;
  const s0 = at(D, 2, 'plan');
  const air = P.airs.find((a) => a.key === 'showa'); // 合うのは tear・rivalry
  const text = (theme, lastTheme) => {
    const s = offerPlan(s0, { key: air.key, themes: ['tear', 'heisei', 'next'] });
    s.lastPlan = lastTheme ? { theme: lastTheme, themes: ['tear', 'heisei', 'next'], hosts: ['big', 'pop', 'ana'] } : null;
    const r = step(E, step(E, step(E, s, { type: 'pickTheme', theme }).state, { type: 'pickHost', host: 'ana' }).state, { type: 'proceed' });
    return r.events.find((e) => e.type === 'eventClosed').summary;
  };
  assert.equal(text('tear', null), '企画「涙と感動の名曲」・司会は局アナ（若手）（今年の空気に合う +0.5）');
  assert.equal(text('heisei', null), '企画「平成リバイバル」・司会は局アナ（若手）');
  assert.equal(text('heisei', 'heisei'), '企画「平成リバイバル」・司会は局アナ（若手）（去年と同じ −1）');
  assert.equal(text('tear', 'tear'), '企画「涙と感動の名曲」・司会は局アナ（若手）（今年の空気に合う +0.5・去年と同じ −1）');
});

test('(4) 出演交渉の履歴：回さない組のある年は、回した組の数が分かる。かっこの中を省いても意味が変わらない。「○組以上」に3回の合計で届いた回は全体の上乗せも', () => {
  // round の回で対抗の列を選んで回し、当たりの数を hits（前の回までの合計は before）にして閉じたときの文
  const closed = (id, hits, round = 'booking', before = 0) => {
    const D = engineWith((c) => (quiet(c), pinTheme(c, id)));
    const E = D.engine;
    const s = plain(step(E, pickColumn(E, toRound(E, E.create({ seed: 2 }), round), 'rival'), { type: 'proceed' }).state);
    const spun = s.booking.spins.length;
    s.booking.spins.forEach((x, i) => (x.hit = i < hits));
    s.hitCount = before + hits;
    return { spun, text: step(E, s, { type: 'proceed' }).events.find((e) => e.type === 'eventClosed').summary };
  };
  assert.deepEqual([closed('finale', 1).spun, short(closed('finale', 1).text)], [1, '3組に声をかけ、回した1組が当たり']);
  assert.equal(short(closed('finale', 0).text), '3組に声をかけ、回した1組は外れ');
  assert.match(closed('finale', 0).text, /^3組に声をかけ、回した1組は外れ（声がけ料 [\d.]+億円・発表で払う残り [\d.]+億円）$/);
  assert.equal(short(closed('open', 0).text), '3組に声をかけ、当たりはなし');
  assert.equal(short(closed('open', 3).text), '3組に声をかけ、3組が当たり');
  assert.equal(short(closed('open', 2, 'summer').text), '2組に声をかけ、2組が当たり');
  assert.equal(short(closed('open', 1, 'trend').text), '1組に声をかけ、1組が当たり');
  assert.ok(!closed('all', 3).text.includes('番組全体'));
  assert.ok(!closed('all', 1, 'summer', 2).text.includes('番組全体'));
  assert.match(closed('all', 1, 'summer', 3).text, /^2組に声をかけ、1組が当たり（視聴率の上乗せは合わせて \+[\d.]+・番組全体に \+1\.5）。声がけ料/);
  assert.ok(!closed('all', 1, 'trend', 4).text.includes('番組全体'), '届いた回だけに書く');
  // 大穴まつりで本命を混ぜると、回すのは残りだけ
  const D = engineWith((c) => (quiet(c), pinTheme(c, 'longshot')));
  const E = D.engine;
  const s = plain(at(D, 2, 'booking'));
  s.booking.rows.forEach((r, i) => (r.picks = [r.cards[i ? 1 : 0].singerId]));
  const v = plain(step(E, s, { type: 'proceed' }).state);
  const spun = v.booking.spins.length;
  assert.equal(spun, 2);
  v.booking.spins.forEach((x, i) => (x.hit = i < 1));
  v.hitCount = 1;
  assert.equal(short(step(E, v, { type: 'proceed' }).events.find((e) => e.type === 'eventClosed').summary), '3組に声をかけ、回した2組のうち1組が当たり');
});

test('(4) showStarted.extras：空気・○組以上・裏番組は { kind, id: null }。view の extras と同じ数の文で、{…} が残らない', () => {
  const D = engineWith((c) => (quiet(c), pinTheme(c, 'all')));
  const E = D.engine;
  const kinds = new Set();
  for (let seed = 1; seed <= 30; seed += 1) {
    let started = null;
    const s = run(E, E.create({ seed }), (x) => x.phase === 'show', (b, r) => (started = r.events.find((e) => e.type === 'showStarted') || started));
    const own = plain(started.extras).filter((x) => ['air', 'repeat', 'hits', 'roll', 'ura'].includes(x.kind));
    for (const x of own) {
      assert.equal(x.id, null);
      kinds.add(x.kind);
    }
    const texts = plain(E.view(s).show.extras);
    assert.ok(texts.every((x) => !/[{}]|undefined|NaN/.test(x)), texts.join());
    assert.equal(texts.includes('4組以上当たった（全体 +1.5）'), s.hitCount >= 4);
    assert.ok(texts.includes('今年の空気に合う企画（全体 +0.5）'));
    const grouped = ['lastStage', 'surged', 'hit'];
    assert.equal(texts.length, started.extras.filter((x) => !grouped.includes(x.kind)).length + grouped.filter((k) => started.extras.some((x) => x.kind === k)).length);
  }
  assert.deepEqual([...kinds].sort(), ['air', 'hits', 'ura']);
});

// ---------------------------------------------------------------------------
// (5) sim の AI・遊び方・年の行（12.10「sim の2つの AI」。完了条件4）
// ---------------------------------------------------------------------------

// AI で企画会議・出演交渉を1つ決める
function decided(D, s, policy, style) {
  let x = s;
  for (let i = 0; i < 60 && x.phase === s.phase && !(x.booking && x.booking.stage === 'spun'); i += 1) x = step(D.engine, x, D.sim.decide(x, policy, style)).state;
  return x;
}

test('(5) balanced の企画：空気 ＋ 去年と同じ ＋ themeWorth のいちばん大きいもの。popular は並びの先頭。司会は払える中で worth のいちばん大きい人（毒舌芸人は期待値で数える）', () => {
  const worth = { tear: 0.2, heisei: 1.5, next: 0.4, finale: -0.5, longshot: 0.9, open: 0, all: 0.6, rivalry: 0.3, set: -0.2 };
  const D = engineWith((c) => (c.sim.balanced.themeWorth = worth));
  const E = D.engine;
  let notAir = 0;
  let doku = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = at(D, seed, 'plan');
    if (seed % 2) s = Object.assign(plain(s), { lastPlan: { theme: s.air.themes[0], themes: plain(s.air.themes), hosts: ['big', 'pop', 'ana'] } });
    const v = E.view(s).plan;
    const score = (t) => t.air + t.repeat + worth[t.id];
    const best = Math.max(...v.themes.map(score));
    const x = decided(D, s, 'balanced').choices;
    assert.ok(near(score(v.themes.find((t) => t.id === x.theme)), best), `seed ${seed}`);
    if (!v.themes.find((t) => t.id === x.theme).air) notAir += 1;
    const room = E.view(s).budget.left - E.view(s).budget.total * config.sim.reserve;
    const hosts = s.air.hosts.map(hostOf).filter((h) => h.cost <= room);
    assert.equal(hostOf(x.host).worth, Math.max(...hosts.map((h) => h.worth)));
    if (x.host === 'doku') doku += 1;
    assert.equal(decided(D, s, 'popular').choices.theme, s.air.themes[0]);
  }
  assert.ok(notAir > 5 && doku > 0, `${notAir} ${doku}`);
  const r = ruleOf('doku', 'roll');
  assert.ok(near(hostOf('doku').worth, r.prob * r.hit + (1 - r.prob) * r.miss, 0.06), '毒舌芸人の worth は期待値');
});

// T-734：作戦（tactics）がなくなった。balanced がどの組を選ぶか（T-735 で「見込みのいちばん高い組」）は、その式のテストが見る
test('(5) 出演交渉：popular は人気の順で、企画の確率・上乗せを変えても同じ選び（3回とも）。balanced は同じ state なら、いつも同じ選び', () => {
  const picksOf = (D, s, policy) => {
    let x = s;
    for (let i = 0; i < 40; i += 1) {
      const a = D.sim.decide(x, policy);
      if (a.type === 'proceed') break;
      x = step(D.engine, x, a).state;
    }
    return plain(x.booking.rows.map((r) => r.picks.slice().sort()));
  };
  for (const { id } of P.themes) {
    const D = engineWith((c) => (quiet(c), pinTheme(c, id)));
    // 札の確率の上限と上乗せだけを変えたエンジン（札の並びは同じ）
    const Q = engineWith((c) => (quiet(c), pinTheme(c, id), (c.plan.probMax = 0.5), c.booking.tiers.forEach((t) => (t.value *= 3))));
    for (let seed = 1; seed <= 6; seed += 1) for (const round of ['booking', 'summer', 'trend']) {
      const s = toRound(D.engine, D.engine.create({ seed }), round);
      assert.deepEqual(picksOf(D, s, 'popular'), picksOf(Q, s, 'popular'), `${id} seed ${seed} ${round}`);
      const empty = Object.assign(plain(s), {});
      for (const r of empty.booking.rows) r.picks = [];
      assert.deepEqual(picksOf(D, empty, 'balanced'), picksOf(D, s, 'balanced'), `${id} seed ${seed} ${round}`);
    }
  }
});

test('(5) 遊び方：theme:<id> は出た年に必ずその企画（ほかの年は空気に合うもの）、planAir はいつも空気に合うもの、planRandom はくじ。どれも、企画のほかは balanced と同じ', () => {
  assert.deepEqual(plain(Dopa.sim.planStyles), P.themes.map((t) => `theme:${t.id}`).concat(['planAir', 'planRandom']));
  const styles = plain(Dopa.sim.styles);
  for (const x of ['mainButton', 'recommended', 'planAir', 'planRandom']) assert.ok(styles.includes(x), x);
  const random = [0, 0, 0];
  for (let seed = 1; seed <= 40; seed += 1) {
    const s = at(Dopa, seed, 'plan');
    const fits = P.airs.find((a) => a.key === s.air.key).themes;
    const own = decided(Dopa, s, 'balanced');
    for (const style of Dopa.sim.planStyles) {
      const x = decided(Dopa, s, 'balanced', style);
      const id = style.replace('theme:', '');
      if (s.air.themes.includes(id)) assert.equal(x.choices.theme, id);
      else if (style === 'planRandom') random[s.air.themes.indexOf(x.choices.theme)] += 1;
      else assert.ok(fits.includes(x.choices.theme), `${style} ${x.choices.theme}`);
      assert.deepEqual([x.choices.host, x.rng], [own.choices.host, own.rng], '司会と乱数は同じ');
      assert.equal(decided(Dopa, s, 'balanced', style).choices.theme, x.choices.theme);
    }
    const b = at(Dopa, seed, 'booking');
    assert.deepEqual(plain(decided(Dopa, b, 'balanced', 'planAir').booking), plain(decided(Dopa, b, 'balanced').booking), '出演交渉も同じ');
  }
  assert.ok(random.every((n) => n >= 5), random.join());
});

test('(5) 年の行：空気・企画・司会・上乗せ・裏番組は、その年に見えていたもの（1プレイを自分で歩いて比べる）', () => {
  const seen = { repeat: 0, hits: 0, roll: 0, quietYear: 0 };
  for (let seed = 1; seed <= 25; seed += 1) {
    const rows = plain(Dopa.sim.playRun({ seed, policy: 'balanced', style: 'planRandom' }).yearRows);
    let s = Dopa.engine.create({ seed });
    for (const y of rows) {
      let card = null;
      let bonus = null;
      while (s.phase !== 'result') {
        const r = step(Dopa.engine, s, Dopa.sim.decide(s, 'balanced', 'planRandom'));
        if (s.phase === 'plan') card = Dopa.engine.view(s).plan.themes.find((t) => t.picked);
        bonus = (r.events.find((e) => e.type === 'bookingSpun') || { bonus }).bonus;
        s = r.state;
      }
      const roll = s.choices.host === 'doku' ? [ruleOf('doku', 'roll').hit, ruleOf('doku', 'roll').miss] : [0];
      assert.deepEqual([y.air, y.theme, y.host, y.themeAir, y.themeRepeat, y.hitsBonus, y.rival], [s.air.key, card.id, s.choices.host, card.air, card.repeat, bonus && bonus.got ? bonus.value : 0, Dopa.engine.view(s).air.rival.key]);
      assert.ok(roll.includes(y.hostRoll));
      if (y.themeRepeat) seen.repeat += 1;
      if (y.hitsBonus) seen.hits += 1;
      if (y.hostRoll) seen.roll += 1;
      if (y.rival === null) seen.quietYear += 1;
      if (y !== rows[rows.length - 1]) s = step(Dopa.engine, s, { type: 'nextYear' }).state;
    }
  }
  assert.ok(Object.values(seen).every((n) => n > 0), JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// (6) tools/sim.mjs --plans（docs/backlog.md「T-723 の完了条件」の G1〜G6。完了条件5）
// ---------------------------------------------------------------------------

test('(6) G の目安の数は backlog の表と同じ', () => {
  assert.deepEqual(tool.PLAN_GOALS, { G1: { max: 1.0 }, G2: { min: 0.2 }, G3: { min: 0.15, max: 0.55 }, G4: { min: 0.3, max: 1.0 }, G5: { max: 0.05 }, G6: { max: 1.0 } });
  assert.deepEqual([tool.PLAN_STATES, tool.PLAN_TRIALS, tool.PLAN_YEARS], [300, 40, 5]);
});

// 企画 a・b・c・d の本当の強さと、年ごとの得意・不得意が分かっている作り物の表（年の高い低いも混ぜる）
function fake({ worth, swing, air }) {
  const ids = Object.keys(worth);
  const rng = Dopa.rng.create(7);
  return Array.from({ length: 200 }, (_, i) => {
    const level = 25 + rng.next() * 10;
    const three = ids.filter((id, k) => k !== i % ids.length);
    const noise = () => rng.next() + rng.next() - 1;
    const themes = three.map((id, k) => {
      const flat = k === i % 3 ? air : 0;
      const mine = level + worth[id] + (rng.next() < 0.5 ? swing : -swing) + flat;
      return { id, air: flat, flat, ratings: Array.from({ length: 40 }, () => mine + noise()) };
    });
    const hosts = [['big', 1], ['doku', i % 2 ? 4 : -1], ['ana', 0]].map(([id, v]) => ({ id, roll: id === 'doku' ? v : null, ratings: Array.from({ length: 20 }, () => level + v + noise()) }));
    return { seed: i, year: 1, air: 'x', rival: null, theme: three[0], host: 'big', themes, hosts };
  });
}

test('(6) 物差しの計算：年の高い低いを引いて比べる。いつも同じ企画がいちばんなら G2 は 0、年でいちばんが変われば大きい。空気だけで決まるなら G4 が大きい', () => {
  const always = tool.planReport(fake({ worth: { a: 2, b: 0, c: -1, d: -1 }, swing: 0, air: 0.001 }), 'ana');
  assert.ok(near(always.values.G1, 3, 0.1), `${always.values.G1}`);
  assert.ok(near(always.themes.a.effect, 2, 0.1) && near(always.themes.d.effect, -1, 0.1));
  assert.ok(near(always.values.G2, 0, 0.05), `${always.values.G2}`);
  assert.equal(always.themes.a.best, 1);
  const varied = tool.planReport(fake({ worth: { a: 0, b: 0, c: 0, d: 0 }, swing: 1, air: 0.001 }), 'ana');
  assert.ok(varied.values.G1 < 0.6 && varied.values.G2 > 0.4, JSON.stringify([varied.values.G1, varied.values.G2]));
  const airy = tool.planReport(fake({ worth: { a: 0, b: 0, c: 0, d: 0 }, swing: 0, air: 3 }), 'ana');
  assert.ok(near(airy.values.G4, 3, 0.1) && near(airy.values.G1, 0, 0.15) && airy.g2.best > 1.5 && Math.abs(airy.g2NoAir.best) < 0.05, JSON.stringify([airy.values, airy.g2, airy.g2NoAir]));
  // 司会：局アナを除いた、いちばんの人との差。当たり外れは局アナと比べる
  assert.deepEqual([airy.rolls.won.length, airy.rolls.lost.length], [100, 100]);
  assert.ok(near(sum(airy.rolls.won) / 100, 4, 0.1) && near(sum(airy.rolls.lost) / 100, -1, 0.1));
  assert.ok(near(airy.values.G6, 0.5, 0.15) && near(airy.hosts.ana.fromTop, -1.5, 0.15), JSON.stringify(airy.hosts));
});

test('(6) 1つの企画会議の測り方：今年の3つの企画と払える司会のそれぞれを、同じ続きで本番まで。何度やっても同じ。表の全部が文字になる', async () => {
  const x = { seed: 2, year: 1 };
  const a = plain(tool.planTrials(Dopa, x, 4));
  assert.deepEqual(plain(tool.planTrials(Dopa, x, 4)), a);
  const s = tool.planState(Dopa, 2, 1);
  assert.deepEqual([s.phase, s.year], ['plan', 1]);
  assert.deepEqual(a.themes.map((t) => t.id), plain(s.air.themes));
  assert.deepEqual(a.hosts.map((h) => h.id), plain(Dopa.engine.view(s).plan.hosts.filter((h) => h.canPick).map((h) => h.id)));
  assert.ok(a.themes.every((t) => t.ratings.length === 4 && new Set(t.ratings).size > 1) && a.hosts.every((h) => h.ratings.length === 2));
  // balanced の選びの企画と司会は、続きも同じ（乱数だけ替えたもの）
  assert.deepEqual(a.themes.find((t) => t.id === a.theme).ratings.slice(0, 2), a.hosts.find((h) => h.id === a.host).ratings);
  assert.deepEqual(tool.planSeeds(Dopa, 7).map((y) => y.year), [1, 1, 2, 2, 3, 4, 5]);
  const o = { n: 10, styleN: 4, states: 5, trials: 2, workers: 2 };
  const { text } = tool.renderPlans(Dopa, await tool.measurePlans(Dopa, o), Object.assign(o, { elapsed: '0' }));
  for (const id of ['G1', 'G2', 'G3', 'G4', 'G5', 'G6'].concat(P.themes.map((t) => t.id), P.airs.map((k) => k.key), P.hosts.map((h) => h.id))) assert.ok(text.includes(id), id);
  assert.ok(!/undefined|NaN/.test(text), text);
  assert.match(text.trim().split('\n').pop(), /^物差し: \d\/6 目安の中$/);
});

// ---------------------------------------------------------------------------
// (7) 画面のための view（T-723）
// ---------------------------------------------------------------------------

test('(7) policy.theme の air・repeat：いま選んだ企画の上乗せ（企画会議の札・本番の文と同じ数）。なければ 0', () => {
  const D = engineWith(quiet);
  const E = D.engine;
  const s0 = offerPlan(at(D, 2, 'plan'), { key: 'showa', themes: ['tear', 'heisei', 'next'] }); // 昭和に合うのは tear
  const seen = (theme, last) => {
    const s = Object.assign(plain(s0), { lastPlan: last ? { theme: last, themes: ['tear', 'heisei', 'next'], hosts: ['big', 'pop', 'ana'] } : null });
    const x = [{ type: 'pickTheme', theme }, { type: 'pickHost', host: 'ana' }, { type: 'proceed' }].reduce((y, a) => step(E, y, a).state, s);
    const t = E.view(x).policy.theme;
    return [t.air, t.repeat];
  };
  assert.deepEqual([seen('tear', null), seen('heisei', null), seen('heisei', 'heisei'), seen('tear', 'tear')], [[P.bonus.air, 0], [0, 0], [0, P.bonus.repeat], [P.bonus.air, P.bonus.repeat]]);
});

test('(7) extraItems：extras と同じ並びの文に、種類と、番組全体への上乗せの数（空気・去年と同じ・○組以上・司会の当たり外れだけ。ほかは null）。本番の始めから結果まで変わらない', () => {
  const FLAT = ['air', 'repeat', 'hits', 'roll'];
  const kinds = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    const D = seed % 2 ? Dopa : BARE;
    const E = D.engine;
    let s = plain(at(D, seed, 'show'));
    if (seed % 4 === 2) s = withHost(s, 'doku');
    if (seed % 8 === 3) [s.choices.theme, s.hitCount] = ['all', 4]; // T-729：「○組以上」に届いた年（おすすめが変わって、このシードでは出なくなったので足場で作る）
    if (seed % 5 === 0) s.lastPlan = { theme: s.choices.theme, themes: plain(s.air.themes), hosts: plain(s.air.hosts) };
    const v = plain(E.view(s).show);
    assert.deepEqual(v.extraItems.map((x) => x.text), v.extras);
    for (const x of v.extraItems) {
      assert.deepEqual(Object.keys(x), ['kind', 'text', 'value']);
      kinds.add(x.kind);
      assert.equal(x.value !== null, FLAT.includes(x.kind), x.kind);
      if (x.value !== null) assert.ok(x.text.includes(`（全体 ${x.value < 0 ? '−' : '+'}${Math.abs(x.value)}）`), `${x.text} ${x.value}`);
    }
    assert.ok(near(sum(v.extraItems.map((x) => x.value || 0)), D.plan.flat(s)), '数の合計は、式に足す数');
    const end = run(E, s, (x) => x.phase === 'result');
    const r = plain(E.view(end).result);
    assert.deepEqual([r.extras, r.extraItems], [v.extras, v.extraItems], '結果でも同じ');
  }
  for (const k of ['host', 'air', 'repeat', 'hits', 'roll', 'ura', 'hit']) assert.ok(kinds.has(k), `${k} が出ていない`);
});

test('(7) planHistory：去年までの企画を古い年から。1年目は空、今年の分は結果の画面でも入らない。どの局面でも同じ', () => {
  let long = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const E = Dopa.engine;
    let s = E.create({ seed });
    const past = [];
    for (let i = 0; i < 20000 && s.phase !== 'ending'; i += 1) {
      assert.deepEqual(plain(E.view(s).planHistory), past, `${s.year}年目 ${s.phase}`);
      const x = step(E, s, Dopa.sim.decide(s, 'balanced')).state;
      if (x.year > s.year) {
        const t = P.themes.find((y) => y.id === s.choices.theme);
        past.push({ year: s.year, themeId: t.id, name: t.name, big: Dopa.plan.textOf(t, 'big'), avg: s.judged.avgRating });
      }
      s = x;
    }
    assert.deepEqual(plain(E.view(s).planHistory), past, '終わりの画面');
    if (past.length >= 3) long += 1;
  }
  assert.ok(long >= 3, `${long}`);
});

test('(7) 企画の記録のない保存：去年の分だけ lastPlan から埋まり、ほかの年は planHistory に出ない。読んでも乱数は変わらず、遊べば今年の分から足される', () => {
  const E = Dopa.engine;
  let n = 0;
  const years = (s) => plain(E.view(s).planHistory).map((x) => x.year);
  const play = (s) => run(E, s, (x) => x.phase === 'ending' || x.year > s.year);
  // T-721・T-722 の形：history に theme がなく、lastPlan はある
  for (let seed = 1; seed <= 20; seed += 1) {
    let s = E.create({ seed });
    while (s.phase !== 'ending' && s.year < 3) s = step(E, s, Dopa.sim.decide(s, 'balanced')).state;
    if (s.phase === 'ending') continue;
    const old = plain(Dopa.save.toRun(s));
    assert.deepEqual(plain(Dopa.save.resume(old)), plain(s), 'いまの形の保存は、そのまま続く');
    for (const h of old.history) delete h.theme;
    const back = Dopa.save.resume(old);
    assert.deepEqual([years(back), back.rng, plain(back.history.map((h) => 'theme' in h))], [[2], s.rng, [false, true]]);
    assert.equal(E.view(back).planHistory[0].themeId, s.lastPlan.theme);
    delete old.lastPlan;
    const none = Dopa.save.resume(old);
    assert.deepEqual([years(none), plain(none.history)], [[], old.history], '分からない年は、そのまま');
    const next = play(none);
    if (next.phase !== 'ending') assert.deepEqual(years(next), [3]);
    n += 1;
  }
  assert.ok(n >= 5, `${n}`);
  // T-720 までの本物の保存
  let real = 0;
  for (const name of ['m6', 't609', 't703', 't704', 't705', 't706', 't711']) {
    const data = require(`./fixtures/${name}-save.json`);
    for (const key of Object.keys(data).filter((k) => /^(year|penalty)/.test(k))) {
      const s = Dopa.save.resume(Dopa.save.parse(data[key]).run);
      assert.deepEqual(years(s), []);
      if (s.history.length) real += 1;
      const next = play(s);
      if (next.phase !== 'ending') assert.deepEqual(years(next), [s.year]);
    }
  }
  assert.ok(real >= 5, `${real}`);
  // config にない企画の年は出さない
  const s = plain(E.create({ seed: 1 }));
  s.year = 3;
  s.history = [{ year: 1, avgRating: 30, theme: 'gone' }, { year: 2, avgRating: 31.5, theme: 'set' }];
  assert.deepEqual(plain(E.view(s).planHistory), [{ year: 2, themeId: 'set', name: '豪華セット大作戦', big: '演出 半額', avg: 31.5 }]);
});
