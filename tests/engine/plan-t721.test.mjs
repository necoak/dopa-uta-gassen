// 毎年ちがう企画会議（T-721。企画書16.9、D-088、docs/api.md 12.10、docs/backlog.md「T-721 の完了条件」）。
// 期待する決まりは企画書の表と 12.10 の文から写す。数は仮なので、文と同じこと・そのとおり効くことを見る。
// (1) 空気・裏番組の決まり方（A1〜A5 は plan-years-*.test.mjs）　(2) 企画の決まりと文　(3) odds：札・スロット・本番が同じ数　(4) hits　(5) stagePrice　(6) close
// (7) 合う相手のいない企画の年（K1〜K6 は spring-rows-*.test.mjs）　(8) おすすめ　(9) 保存　(10) なくしたもの・純粋

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, ENGINE_DIR } = require('../helpers/engine.js');
const { pinTheme, offerPlan } = require('../helpers/plan.js');
const { PLAN_PARTS, wantOdds } = require('../helpers/plan-years.js');
const { closeBooking, pickColumn } = require('../helpers/booking.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const P = config.plan;
const C = config.booking;
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10 + 1e-6) / 10;
const themeOf = (id) => P.themes.find((t) => t.id === id);
const hostOf = (id) => P.hosts.find((h) => h.id === id);
const near = (a, b, e = 1e-9) => Math.abs(a - b) <= e;

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
// 降板・活動自粛・引退宣言・ニュースのない年（企画の効き目だけを見る足場）
function quiet(c) {
  c.trouble.heavy.maxPerYear = 0;
  c.trouble.suspension.rate = 0;
  c.growth.farewell.announce.rate = 0;
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
}
const pinned = (id, more) => engineWith((c) => (quiet(c), pinTheme(c, id), more && more(c)));
const step = (E, s, a) => {
  const r = E.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
  return r;
};
function run(E, s, stop) {
  let x = s;
  for (let i = 0; i < 20000 && !stop(x); i += 1) x = step(E, x, E.actions(x)[0]).state;
  assert.ok(stop(x), `${x.phase} で止まらない`);
  return x;
}
const opened = (D, seed, phase) => run(D.engine, D.engine.create({ seed }), (x) => x.phase === phase);

// ---------------------------------------------------------------------------
// (1) 空気・裏番組（企画書16.9「毎年、年の始めに1つ決まる（8種ほど）」「裏番組も毎年ちがう」）
// ---------------------------------------------------------------------------

test('(1) plan-years の seed の組は 1〜300 をすき間なく覆う。同じシードと同じ選び方なら同じ年。本筋の乱数は引かない', () => {
  assert.deepEqual(PLAN_PARTS.flat().filter((_, i, a) => i === 0 || i === a.length - 1), [1, 300]);
  PLAN_PARTS.forEach((p, i) => i && assert.equal(p[0], PLAN_PARTS[i - 1][1] + 1));
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = U.create({ seed });
    assert.deepEqual(plain(s.air), plain(U.create({ seed }).air));
    const json = JSON.stringify(s);
    assert.deepEqual(plain(Dopa.plan.draw(s)), plain(s.air));
    U.view(s);
    assert.equal(JSON.stringify(s), json);
  }
  // 出るものを替えても、企画会議を閉じるまでの乱数は同じ（空気・企画・司会を決めるのに state.rng を引いていない）
  const at = (s) => run(U, s, (x) => x.done.includes('plan') && x.phase === 'year').rng;
  assert.equal(at(offerPlan(U.create({ seed: 4 }))), at(U.create({ seed: 4 })));
});

test('(1) 空気：8つが8年で1回ずつ、40年続けても同じ空気が2年続かない。シードで並びが変わる。view にはいつも（4月1日から）出る', () => {
  assert.equal(P.airs.length, 8);
  const orders = new Set();
  for (let seed = 1; seed <= 300; seed += 1) {
    const s = plain(U.create({ seed }));
    const keys = [];
    for (let year = 1; year <= 40; year += 1) keys.push(Dopa.plan.draw(Object.assign(s, { year })).key);
    for (let k = 0; k < 40; k += 8) assert.equal(new Set(keys.slice(k, k + 8)).size, 8, `seed ${seed}`);
    for (let i = 1; i < 40; i += 1) assert.notEqual(keys[i], keys[i - 1], `seed ${seed} ${i + 1}年目`);
    orders.add(keys.slice(0, 8).join());
  }
  assert.ok(orders.size > 290);
  let s = U.create({ seed: 5 });
  const phases = new Set();
  while (s.phase !== 'result') {
    const v = U.view(s).air;
    const a = P.airs.find((x) => x.key === s.air.key);
    assert.deepEqual(Object.keys(v), ['key', 'label', 'text', 'rival']);
    assert.deepEqual([v.key, v.label, v.text], [a.key, a.label, a.text]);
    phases.add(s.phase);
    s = step(U, s, U.actions(s)[0]).state;
  }
  assert.ok(phases.size >= 9);
});

test('(1) 裏番組：目玉はその年いちばん強い局（本番の他局の強さと食いちがわない）。強い局のない年だけ、半分ほどが「静かな年」。文の数は config の数', () => {
  const seen = { null: 0, r1: 0, r2: 0, r3: 0 };
  let calm = 0;
  const max = Math.max(...config.show.rivalYear.levels.map((l) => l.shift));
  for (let seed = 1; seed <= 2000; seed += 1) {
    for (const year of [1, 2]) {
      const rival = Dopa.plan.rivalOf({ seed, year });
      const strength = Dopa.show.rivalYear(seed, year);
      const top = Math.max(...Object.values(strength));
      const strong = near(top, config.show.rivalYear.lift + max);
      seen[rival.key] += 1;
      if (!strong) calm += 1;
      if (rival.key === null) {
        assert.ok(!strong, `seed ${seed}：強い局がある年に静か`);
        assert.equal(rival.label, '裏は静かな年');
      } else {
        assert.equal(strength[rival.key], top, `seed ${seed}：いちばん強い局でない`);
        const ura = config.show.rivals.find((r) => r.key === rival.key).ura;
        assert.equal(rival.label, ura.label);
        assert.ok(rival.text.includes(`−${ura.drain}`) && !/[{}]/.test(rival.text), rival.text);
        if (ura.until) assert.ok(rival.text.includes(`${ura.until / 60}時`));
      }
    }
  }
  assert.ok(near(seen.null / calm, config.show.rivalYear.quiet.rate, 0.05), `静かな年 ${seen.null}/${calm}`);
  for (const k of ['r1', 'r2', 'r3']) assert.ok(seen[k] > 4000 * 0.2, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// (2) 企画の決まりと文（企画書16.9 の表。完了条件2）
// ---------------------------------------------------------------------------

test('(2) 企画9つ・司会7人の文は、決まりの数と同じ（数を2か所に書かない）。どの空気にも、いつでも出せる企画がある', () => {
  const text = (list, key) => Object.fromEntries(list.map((x) => [x.id, Dopa.plan.textOf(x, key)]));
  assert.deepEqual(text(P.themes, 'big'), {
    tear: '演歌×2', heisei: '平成×2', next: '初出場2倍', finale: '大トリ×4', longshot: '大穴30%', open: 'はじめ2倍', all: '4組で+1.5', rivalry: '接戦×1.5', set: '演出 半額',
  });
  assert.deepEqual(text(P.themes, 'text'), {
    tear: '演歌・歌謡曲の歌手は、当たりの上乗せが2倍',
    heisei: '90〜2010年代の歌手は、当たりの上乗せが2倍',
    next: '初出場の歌手は、当たりの確率が2倍',
    finale: '大トリは、当たりの確率が2倍・上乗せが4倍。ほかの枠は当たりなし',
    longshot: '大穴の当たりの確率が2倍（30%）。本命は当たりなし',
    open: 'はじめの2組は、当たりの確率が2倍・上乗せが2倍',
    all: '4組以上当たると、番組全体に +1.5',
    rivalry: '朱組と銀組の接戦の上乗せが1.5倍',
    set: '演出の代金が半額',
  });
  assert.deepEqual(text(P.hosts, 'text'), {
    big: '全体 +1.5', actress: '50代以上 +2.5', idol: '10〜30代 +3', doku: '35%で全体 +4、外れで −1', pop: '全体 +0.7', twin: '接戦の上乗せ ×1.25', ana: '上乗せなし',
  });
  // config の文には数字を書かない（{…} だけ）。年代の字だけは名前
  for (const x of P.themes) for (const k of ['big', 'text', 'note', 'oddsNote']) assert.ok(!/\d/.test(x[k].replace(/90〜2010年代|はじめの2組/g, '').replace(/1回だけ/, '')), `${x.id} ${k}：${x[k]}`);
  // 数を変えれば文も変わる
  const D = engineWith((c) => {
    const rule = (id, i = 0) => c.plan.themes.find((t) => t.id === id).rules[i];
    rule('tear').value = 3;
    rule('longshot').prob = 3;
    Object.assign(rule('all'), { atLeast: 5, value: 1.5 });
    rule('set').times = 0.7;
    c.plan.hosts.find((h) => h.id === 'doku').rules[0].prob = 0.4;
  });
  const T = (id) => D.config.plan.themes.find((t) => t.id === id);
  assert.deepEqual([D.plan.textOf(T('tear'), 'big'), D.plan.textOf(T('longshot'), 'big'), D.plan.textOf(T('all'), 'big'), D.plan.textOf(T('set'), 'text')], ['演歌×3', '大穴45%', '5組で+1.5', '演出の代金が3割引']);
  assert.ok(D.plan.textOf(D.config.plan.hosts.find((h) => h.id === 'doku'), 'text').startsWith('40%で'));
  // 空気と企画の表
  for (const a of P.airs) {
    assert.ok(a.themes.length >= 2 && a.themes.every(themeOf), a.key);
    assert.ok(a.themes.some((id) => themeOf(id).need === 0), a.key);
  }
  for (const t of P.themes) {
    assert.ok(P.airs.some((a) => a.themes.includes(t.id)), `${t.id} に合う空気がない`);
    assert.equal(t.need > 0, !!t.who, t.id);
    for (const r of t.rules) assert.ok(['odds', 'hits', 'close', 'stagePrice'].includes(r.kind), t.id);
  }
  assert.equal(P.hosts.filter((h) => h.anchor).length, 1);
});

test('(2) 企画の id で分ける式がない：エンジンの式（config のほか）に、企画と空気の id の字が出ない', () => {
  // open・next・all・set・longshot は、ほかの意味でも使う字（行の空き・次・全体・集合・札の段）なので、企画の id との比べ（theme === '…'）だけを見る
  const own = ['tear', 'heisei', 'finale', 'rivalry', 'showa', 'oshi', 'viral'];
  for (const f of readdirSync(ENGINE_DIR).filter((x) => x.endsWith('.js') && x !== 'config.js')) {
    const code = readFileSync(`${ENGINE_DIR}/${f}`, 'utf8').split('\n').map((x) => x.replace(/(^|\s)\/\/.*$/, '')).join('\n');
    for (const id of own) assert.ok(!new RegExp(`['"\`]${id}['"\`]`).test(code), `${f}：${id}`);
    assert.ok(!/theme(\.id)?\s*[!=]==\s*['"]/.test(code), `${f}：企画の id と比べている`);
    // 完了条件9：なくしたもの（世代・出来・話題性の効き目、くじ、balanced の決め打ち）を読む式が残っていない
    for (const gone of [/effectTexts/, /theme\.effect/, /balanced\.theme\b/, /recommend\.theme/, /themeBuzz/, /\.boost - anchor/, /\.memo\b/]) assert.ok(!gone.test(code), `${f}：${gone}`);
  }
  assert.ok(!('theme' in config.sim.balanced) && !('theme' in config.recommend));
});

// ---------------------------------------------------------------------------
// (3) odds：札の数がそのとおり効く（企画書16.9「札の数字は、企画の決まりを入れたあとの数で出す」。完了条件3）
// ---------------------------------------------------------------------------

test('(3) 企画会議の「この企画の年の出演交渉」：企画ごとの数（見本 docs/mock/plan-meeting.html）。いつもの年とちがう段に changed', () => {
  const s = opened(Dopa, 3, 'plan');
  const at = (id) => {
    const o = U.view(step(U, offerPlan(s, { themes: [id].concat(['all', 'set', 'open'].filter((x) => x !== id).slice(0, 2)) }), { type: 'pickTheme', theme: id }).state).plan.odds;
    assert.equal(o.note, themeOf(id).oddsNote);
    assert.deepEqual(plain(o.tiers.map((t) => [t.key, t.label])), C.tiers.map((t) => [t.key, t.label]));
    return plain(o.tiers.map((t) => [t.prob, t.value, t.changed]));
  };
  const base = [[0.7, 1, false], [0.4, 2.5, false], [0.15, 8, false]];
  assert.deepEqual(at('tear'), [[0.7, 2, true], [0.4, 5, true], [0.15, 16, true]]);
  assert.deepEqual(at('heisei'), at('tear'));
  assert.deepEqual(at('next'), [[0.95, 1, true], [0.8, 2.5, true], [0.3, 8, true]], '確率の上限は 0.95');
  assert.deepEqual(at('open'), [[0.95, 2, true], [0.8, 5, true], [0.3, 16, true]]);
  assert.deepEqual(at('finale'), [[0.95, 4, true], [0.8, 10, true], [0.3, 32, true]], '3つの札の当たりやすさがちがう（上限で同じにならない）');
  assert.deepEqual(at('longshot'), [[0, 0, true], [0.4, 2.5, false], [0.3, 8, true]]);
  for (const id of ['all', 'rivalry', 'set']) assert.deepEqual(at(id), base, id);
});

test('(3) 大トリ一本勝負：回るのは大トリだけで、乱数も1つ。ほかの枠は当たりなしのまま声がけと出演が決まる。本命・対抗・大穴のどれを選んでも、札の数のまま本番に効く（上限で削られない）', () => {
  const D = pinned('finale');
  const E = D.engine;
  let top = 0;
  let hits = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    const s0 = opened(D, seed, 'booking');
    for (const tier of C.tiers) {
      const s = pickColumn(E, s0, tier.key);
      const v = E.view(s).booking;
      assert.ok(v.tiers.every((t) => !t.off), '大トリの行に当たりがあるので、列は灰色にしない');
      for (const row of v.rows) for (const c of row.cards) assert.equal(c.prob > 0, row.key === 'ootori');
      const r = step(E, s, { type: 'proceed' });
      const e = r.events[0];
      assert.deepEqual([e.type, e.spins.length, e.spins[0].slot], ['bookingSpun', 1, 'ootori']);
      const rng = Dopa.rng.create(s.rng);
      rng.next();
      assert.equal(r.state.rng, rng.save(), '引くのは1つ');
      assert.equal(r.state.counts.spins.booking, 1);
      const closed = step(E, r.state, { type: 'proceed' }).state;
      assert.equal(closed.bookings.length, 6, '6枠とも出演は決まる');
      for (const b of closed.bookings) if (b.slot !== 'ootori') assert.deepEqual([b.prob, b.hit, b.boost], [0, false, 0]);
      // 大トリを当たりにして本番まで進め、その組の時間の数字が、当たりのないときより札の数だけ高い
      const x = plain(closed);
      const b = x.bookings.find((y) => y.slot === 'ootori');
      const card = v.rows.find((y) => y.key === 'ootori').cards.find((c) => c.singerId === b.singerId);
      Object.assign(b, { hit: true, boost: card.value });
      const show = run(E, x, (y) => y.phase === 'show');
      const miss = plain(show);
      Object.assign(miss.bookings.find((y) => y.slot === 'ootori'), { hit: false, boost: 0 });
      const last = (st) => {
        const end = run(E, st, (y) => y.show.index === y.show.total);
        return end.show.curve.filter((p) => p.minute >= Dopa.show.times(st.order.length)[st.order.length - 1]).map((p) => p.us);
      };
      const [a, z] = [last(show), last(miss)];
      a.forEach((us, k) => assert.ok(near(us - z[k], card.value, 0.11), `seed ${seed} ${tier.key}：${us} − ${z[k]} が ${card.value} でない`));
      top = Math.max(top, ...a);
      hits += 1;
    }
  }
  assert.ok(hits === 120 && top > 70 && top < config.show.clamp[1] - 5, `最高 ${top}（前の上限 55・案の 70 では削られる）`);
});

test('(3) 大穴まつり：本命の列は当たりなし（off）で回らない。全員が本命なら、回さずに1回で閉じ、乱数も引かず、声がけ料と出演はいつもどおり', () => {
  const D = pinned('longshot');
  const E = D.engine;
  for (let seed = 1; seed <= 15; seed += 1) {
    const s0 = opened(D, seed, 'booking');
    const s = plain(s0);
    // どの行も本命（左の札）だけを選ぶ。はじめの2組は本命の1人だけ
    for (const r of s.booking.rows) r.picks = [r.cards[0].singerId];
    const v = E.view(s).booking;
    assert.deepEqual(plain(v.tiers.map((t) => t.off)), [true, false, false]);
    for (const row of v.rows) for (const c of row.cards) assert.deepEqual([c.prob, c.value].map((x) => x > 0), [c.tier !== 'favorite', c.tier !== 'favorite']);
    const r = step(E, s, { type: 'proceed' });
    assert.equal(r.events[0].type, 'bookingClosed', '回さない');
    assert.equal(r.state.rng, s.rng);
    assert.deepEqual([r.state.counts.spins.booking, r.state.hitCount], [0, 0]);
    assert.equal(r.state.bookings.length, 5);
    assert.equal(E.view(r.state).budget.left, v.leftAfterBreaks);
    // 対抗を1人入れれば、その1人だけ回る
    s.booking.rows[1].picks = [s.booking.rows[1].cards[1].singerId];
    assert.equal(step(E, s, { type: 'proceed' }).events[0].spins.length, 1);
  }
});

test('(3) 札に出した確率どおりに当たる（どの企画でも4000回。涙と感動・次世代・大トリ・大穴・歌い出し）', () => {
  for (const id of ['tear', 'next', 'finale', 'longshot', 'open']) {
    const D = pinned(id);
    const E = D.engine;
    const t = {};
    for (let seed = 1; seed <= 30; seed += 1) {
      const s0 = opened(D, seed, 'booking');
      for (const tier of C.tiers) {
        const s = plain(pickColumn(E, s0, tier.key));
        const cards = Object.fromEntries(E.view(s).booking.rows.flatMap((r) => r.cards.map((c) => [c.singerId, c])));
        for (let k = 0; k < 40; k += 1) {
          s.rng = (seed * 7919 + k * 2654435761) >>> 0;
          const r = step(E, s, { type: 'proceed' }); // 全員が当たりなしなら回さずに閉じる
          for (const x of r.events[0].spins || []) {
            assert.deepEqual([x.prob, x.value], [cards[x.singerId].prob, cards[x.singerId].value]);
            const o = (t[x.prob] = t[x.prob] || { n: 0, hit: 0 });
            o.n += 1;
            if (x.hit) {
              o.hit += 1;
              assert.deepEqual(new Set(x.reels).size, 1);
            }
          }
        }
      }
    }
    const n = Object.values(t).reduce((a, x) => a + x.n, 0);
    assert.ok(n >= 3000, `${id} ${n}`);
    for (const [p, x] of Object.entries(t)) assert.ok(near(x.hit / x.n, Number(p), 4 * Math.sqrt((p * (1 - p)) / x.n)), `${id} ${p}：${x.hit}/${x.n}`);
    assert.ok(Object.keys(t).some((p) => Number(p) === 0.95 || Number(p) === 0.3) || id === 'tear');
  }
});

// ---------------------------------------------------------------------------
// (4) hits：全員が主役（企画書16.9「4組以上当たると、番組全体に +1.5」。完了条件4）
// ---------------------------------------------------------------------------

// 当たりの数を n にした、回したあとの state（足場）
function withHits(D, seed, n) {
  const s = plain(step(D.engine, opened(D, seed, 'booking'), { type: 'proceed' }).state);
  s.booking.spins.forEach((x, i) => (x.hit = i < n));
  s.hitCount = n;
  return s;
}

test('(4) 全員が主役：届けば番組全体（歌の前から最後まで）の数字がちょうど +1.5。世代の取りこぼしで減らない。3組なら 0', () => {
  const D = pinned('all');
  const E = D.engine;
  for (let seed = 1; seed <= 6; seed += 1) {
    const curve = (n) => {
      const s = withHits(D, seed, n);
      const v = E.view(s).booking;
      assert.deepEqual(plain(v.bonus), { need: 4, value: 1.5, got: n >= 4 });
      const show = run(E, step(E, s, { type: 'proceed' }).state, (x) => x.phase === 'show');
      for (const b of show.bookings) Object.assign(b, { hit: false, boost: 0 }); // 組ごとの上乗せは外して、番組全体の分だけを見る
      show.hitCount = n;
      const end = run(E, show, (x) => x.show.index === x.show.total);
      return [show.show.rating].concat(end.show.curve.map((p) => p.us));
    };
    const [a, b, c] = [curve(4), curve(3), curve(6)];
    a.forEach((us, k) => assert.ok(near(us - b[k], 1.5, 0.11), `seed ${seed}：${us} − ${b[k]}`));
    assert.deepEqual(c, a, '5組・6組でも同じ');
  }
  // ほかの企画では bonus は null で、何組当たっても足さない
  const O = pinned('open');
  const s = step(O.engine, opened(O, 2, 'booking'), { type: 'proceed' });
  assert.equal(s.events[0].bonus, null);
  assert.equal(O.engine.view(s.state).booking.bonus, null);
  const hitsPart = (D2, st) => D2.plan.flatParts(st).filter((x) => x.kind === 'hits').map((x) => x.value); // 空気などの分（T-722）は plan-t722.test.mjs
  assert.deepEqual(plain(hitsPart(O, Object.assign({}, s.state, { hitCount: 6 }))), []);
});

test('(4) 当たった歌手があとで来られなくなっても、番組全体の上乗せは残る（組ごとの上乗せは消える）', () => {
  const D = pinned('all');
  const E = D.engine;
  const s = run(E, step(E, withHits(D, 3, 4), { type: 'proceed' }).state, (x) => x.phase === 'offer');
  const hitsPart = (st) => plain(D.plan.flatParts(st).filter((x) => x.kind === 'hits').map((x) => x.value));
  const id = s.bookings.find((b) => b.hit).singerId;
  const r = step(E, s, { type: 'releaseBooking', singerId: id }).state;
  assert.equal(r.bookings.filter((b) => b.hit).length, 3);
  assert.equal(D.booking.boostOf(r, id), 0);
  assert.deepEqual(hitsPart(r), [1.5]);
  const next = run(E, r, (x) => x.phase === 'show');
  assert.equal(next.hitCount, 4);
  // 降板でも同じ
  const gone = plain(next);
  D.booking.drop(gone, gone.bookings.find((b) => b.hit).singerId);
  assert.deepEqual(hitsPart(gone), [1.5]);
});

// ---------------------------------------------------------------------------
// (5) stagePrice：豪華セット大作戦（企画書16.9「演出の代金が半額」。完了条件5）
// ---------------------------------------------------------------------------

test('(5) 豪華セット大作戦：画面の代金・選んだあとの残り・払う額・ケチ進行で戻る額・おすすめ・sim の「全部買える」が、どれも半額', () => {
  const D = pinned('set', (c) => c.sponsor.options.forEach((x) => (x.binds = []))); // 演出の禁止は下で見る
  const E = D.engine;
  const half = Object.fromEntries(config.stage.options.map((o) => [o.id, r1(o.cost / 2)]));
  const all = r1(Object.values(half).reduce((a, x) => a + x, 0));
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = opened(D, seed, 'stage');
    for (const id of s.draft.stage.slice()) s = step(E, s, { type: 'toggleStage', stage: id }).state;
    s = Object.assign({}, s, { money: Object.assign({}, s.money, { meeting: r1(s.money.meeting - E.view(s).budget.left + all) }) }); // 残りを、半額でちょうど全部買える額に
    const v = E.view(s).stage;
    assert.deepEqual(plain(v.options.map((o) => [o.id, o.cost, o.baseCost, o.canPick])), config.stage.options.map((o) => [o.id, half[o.id], o.cost, true]));
    let sum = 0;
    for (const o of config.stage.options) {
      s = step(E, s, { type: 'toggleStage', stage: o.id }).state;
      sum = r1(sum + half[o.id]);
      assert.equal(E.view(s).stage.restAfter, r1(all - sum));
    }
    const r = step(E, s, { type: 'proceed' });
    assert.equal(r.events[0].delta, -all);
    assert.equal(E.view(r.state).budget.left, 0);
    assert.deepEqual(plain(E.view(r.state).budget.lines.filter((x) => x.key === 'stage').map((x) => x.value)), Object.values(half).map((x) => -x));
    // ケチ進行（残りを0より少なくして）：戻るのは払った半額
    const short = Object.assign(plain(r.state), { phase: 'cut', cutting: { done: [], gain: 0 }, event: { key: 'cut', day: r.state.day, random: true } });
    short.money.meeting = r1(short.money.meeting - 50);
    const opts = D.money.cutOptions(short).filter((o) => o.kind === 'stage');
    assert.deepEqual(plain(Object.fromEntries(opts.map((o) => [o.id.split(':')[1], o.gain]))), plain(Object.fromEntries(opts.map((o) => [o.id.split(':')[1], half[o.id.split(':')[1]]]))));
    assert.equal(opts.length, 4);
    const cut = step(E, short, { type: 'cut', id: opts[0].id });
    assert.equal(cut.events[0].left, r1(-50 + opts[0].gain));
  }
  // sim：その年の「全部買う額」（I7）も半額。ほかの企画の年は元の代金
  const total = r1(config.stage.options.reduce((a, o) => a + o.cost, 0));
  assert.ok(D.sim.playRun({ seed: 1, policy: 'balanced' }).yearRows.every((y) => near(y.stageAll, all)));
  assert.ok(pinned('open').sim.playRun({ seed: 1, policy: 'balanced' }).yearRows.every((y) => near(y.stageAll, total)));
});

test('(5) 半額の年でも、スポンサーに禁止された演出は選べない（ほかは半額）', () => {
  const D = pinned('set');
  const E = D.engine;
  let seen = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const s = opened(D, seed, 'stage');
    const banned = D.binds.active(s).filter((b) => b.key === 'stageBan').map((b) => b.stage);
    for (const o of E.view(s).stage.options) {
      assert.equal(o.cost, r1(o.baseCost / 2));
      assert.equal(o.banned, banned.includes(o.id));
      if (o.banned) {
        seen += 1;
        assert.ok(!o.canPick && !o.picked);
      }
    }
  }
  assert.ok(seen > 0);
});

// ---------------------------------------------------------------------------
// (6) close：朱銀ガチ対決（企画書16.9「組の勝負が接戦になるほど、最後の視聴率が上がる」）
// ---------------------------------------------------------------------------

test('(6) 朱銀ガチ対決：接戦ボーナスが1.5倍。双子の漫才師なら、さらに1.25倍。ケチ進行で局アナに替えると、司会の分だけ消える', () => {
  const D = pinned('rivalry');
  const E = D.engine;
  let some = 0;
  const { range, per } = config.show.close;
  for (let seed = 1; seed <= 8; seed += 1) {
    const show = run(E, D.engine.create({ seed }), (x) => x.phase === 'show');
    for (const [host, times] of [['pop', 1.5], ['twin', 1.875], ['ana', 1.5]]) {
      let s = Object.assign(plain(show), { choices: Object.assign(plain(show.choices), { host }) });
      const n = s.order.length;
      for (let i = 0; i < n; i += 1) {
        const r = step(E, s, { type: 'perform' });
        const e = r.events[0];
        const diff = Math.abs(e.scores.shu - e.scores.gin);
        assert.ok(near(e.closeBonus, Math.max(0, range - diff) * per * times * ((i + 1) / n), 0.051), `seed ${seed} ${host} ${i}`);
        if (e.closeBonus > 0) some += 1;
        s = r.state;
      }
    }
  }
  assert.ok(some > 50);
});

// ---------------------------------------------------------------------------
// (7) 合う相手のいない企画の年（完了条件6）
// ---------------------------------------------------------------------------

test('(7) 合う相手のいない企画の年：★・「企画に合う」の札・イベント枠の効き目が出ない。相手のいる企画の年は、イベント枠の行に相手がいて、札が先頭に付く', () => {
  for (const t of P.themes) {
    const D = pinned(t.id);
    const E = D.engine;
    let fitAtFeature = 0;
    for (let seed = 1; seed <= 6; seed += 1) {
      const s = opened(D, seed, 'booking');
      const v = E.view(s);
      const fit = new Set(v.singers.filter((x) => x.themeFit).map((x) => x.id));
      const labelled = v.booking.rows.flatMap((r) => r.cards.filter((c) => c.labels.some((l) => l.key === 'theme')).map((c) => c.singerId));
      assert.equal(v.policy.theme.favors, t.who ? t.who.label : '');
      if (!t.who) assert.deepEqual([fit.size, labelled.length], [0, 0], t.id);
      else {
        for (const id of labelled) assert.ok(fit.has(id));
        const row = v.booking.rows.find((r) => r.key === 'feature');
        for (const c of row.cards) assert.equal(c.labels[0].key === 'theme', fit.has(c.singerId), t.id);
        assert.ok(row.cards.some((c) => fit.has(c.singerId)), t.id);
      }
      const show = run(E, s, (x) => x.phase === 'show');
      if (E.view(show).show.featureFit) fitAtFeature += 1;
    }
    assert.equal(fitAtFeature > 0, !!t.who, `${t.id}：イベント枠の効き目 ${fitAtFeature}年`);
  }
});

test('(7) 大トリ一本勝負の年は、枠つきの指名は大トリに出ない（トリだけ）。ほかの企画の年は両方に出る', () => {
  const slots = (id) => {
    const D = pinned(id);
    const out = {};
    for (let seed = 1; seed <= 60; seed += 1) for (const b of opened(D, seed, 'sponsor').binds) if (b.slot) out[b.slot] = (out[b.slot] || 0) + 1;
    return out;
  };
  assert.deepEqual(slots('finale'), { tori: 60 });
  const other = slots('longshot');
  assert.ok(other.tori > 15 && other.ootori > 15, JSON.stringify(other));
});

// ---------------------------------------------------------------------------
// (8) おすすめ（完了条件7。決まりそのものは recommend-t606.test.mjs）
// ---------------------------------------------------------------------------

// T-729（企画書16.10）：おすすめは見込みで選ぶ。「当たりのある札を先に」という決まりはなくなったが、当たりのある札が目標に近づくので、当たりなしの札ばかりにはならない
test('(8) 出演交渉のおすすめ：大穴まつりで本命（当たりなし）だけにならず、大トリ一本勝負では大トリが回る。いつも残りで払える', () => {
  for (const id of ['longshot', 'finale']) {
    const D = pinned(id, (c) => c.sponsor.options.forEach((x) => (x.binds = [])));
    const E = D.engine;
    let [picks, wins] = [0, 0];
    for (let seed = 1; seed <= 20; seed += 1) {
      const s = opened(D, seed, 'booking');
      const v = E.view(s).booking;
      assert.equal(v.recommended.reason, C.texts[id === 'finale' ? 'recommendSolo' : 'recommend']);
      assert.ok(v.leftAfter >= 0);
      const picked = v.rows.flatMap((r) => r.cards.filter((c) => c.picked).map((c) => Object.assign({ row: r.key }, c)));
      assert.equal(picked.length, 6);
      picks += picked.length;
      wins += picked.filter((c) => c.prob > 0).length;
      if (id === 'finale') assert.ok(picked.find((c) => c.row === 'ootori').prob > 0);
      else assert.ok(picked.some((c) => c.prob > 0), `seed ${seed}`);
    }
    if (id === 'longshot') assert.ok(wins > picks / 2, `${wins}/${picks}`);
  }
});

test('(8) 回す枠が1つだけの年（大トリ一本勝負）は、その枠のおすすめも勝負に出る：払えて約束を守れるなら対抗（大穴にはしない）。指名の歌手が先。ほかの企画のおすすめには効かない', () => {
  const D = pinned('finale');
  const E = D.engine;
  const tierOf = (v, key) => v.rows.find((r) => r.key === key).cards.filter((c) => c.picked).map((c) => c.tier).join();
  const seen = {};
  for (let seed = 1; seed <= 80; seed += 1) {
    const s = opened(D, seed, 'booking');
    const v = E.view(s).booking;
    const nominee = v.rows.find((r) => r.key === 'ootori').cards.find((c) => c.nominatedBy);
    const tier = tierOf(v, 'ootori');
    if (nominee) assert.ok(nominee.picked, `seed ${seed}：指名が先`);
    else {
      seen[tier] = (seen[tier] || 0) + 1;
      assert.notEqual(tier, 'longshot', `seed ${seed}`);
    }
    assert.ok(v.leftAfter >= 0 && v.demands.every((d) => d.ok), `seed ${seed}：払えて、約束を守れる`);
    assert.equal(v.recommended.reason, C.texts[v.rows.some((r) => r.cards.some((c) => c.nominatedBy)) ? 'recommendNominee' : tier === 'rival' ? 'recommendSolo' : 'recommend']);
    assert.deepEqual(plain(v.rows.flatMap((r) => r.cards.filter((c) => c.picked).map((c) => c.singerId))).sort(), plain(Object.values(v.recommended.picks).flat()).sort(), '開いたときに選ばれている');
  }
  assert.ok(seen.rival >= 40 && seen.rival > 9 * (seen.favorite || 0), JSON.stringify(seen));
  // 対抗が払えないときは、ほかの2枚から。それも1枚しか払えなければその人
  const s = plain(opened(pinned('finale', (c) => c.sponsor.options.forEach((x) => (x.binds = []))), 3, 'booking'));
  const cards = s.booking.rows.find((r) => r.key === 'ootori').cards;
  const pick = () => D.booking.open(s, true).rows.find((r) => r.key === 'ootori').picks;
  assert.deepEqual(plain(pick()), [cards[1].singerId]);
  s.singers.find((x) => x.id === cards[1].singerId).fee = 90;
  assert.ok([cards[0].singerId, cards[2].singerId].includes(pick()[0]));
  s.singers.find((x) => x.id === cards[0].singerId).fee = 90;
  assert.deepEqual(plain(pick()), [cards[2].singerId]);
  // ほかの企画の年には、この決まりが効かない（段を替えても同じおすすめ）
  for (const id of P.themes.map((t) => t.id).filter((x) => x !== 'finale')) {
    const [a, b] = [pinned(id), pinned(id, (c) => (c.forecast.solo = 'longshot'))];
    for (let seed = 1; seed <= 8; seed += 1) assert.deepEqual(plain(opened(a, seed, 'booking').booking), plain(opened(b, seed, 'booking').booking), id);
  }
});

// ---------------------------------------------------------------------------
// (9) 保存（完了条件8。前の版の保存は no-train・promise・binds などの test も読む）
// ---------------------------------------------------------------------------

test('(9) T-720 までの形の保存（air・lastPlan・hitCount なし）：今年の空気と3つずつが同じ関数で決まり、1年遊べて次の年も保存できる。config にない id なら作り直す', () => {
  const names = ['m6', 't609', 't703', 't704', 't705', 't706', 't711'];
  let years = 0;
  for (const name of names) {
    const data = require(`./fixtures/${name}-save.json`);
    for (const key of Object.keys(data).filter((k) => /^(year|penalty)/.test(k))) {
      const run0 = Dopa.save.parse(data[key]).run;
      assert.ok(!('air' in run0), '足場');
      const s = Dopa.save.resume(run0);
      assert.ok(s, `${name} ${key}`);
      assert.deepEqual([s.lastPlan, s.hitCount], [null, 0]);
      assert.deepEqual(plain(s.air), plain(Dopa.plan.draw(s)));
      assert.ok(Dopa.plan.isAir(s.air));
      assert.equal(s.rng, run0.rng);
      for (const policy of ['balanced', 'popular', null]) {
        let x = s;
        for (let i = 0; i < 20000 && x.year === s.year && x.phase !== 'ending'; i += 1) x = step(U, x, policy ? Dopa.sim.decide(x, policy) : U.actions(x)[0]).state;
        if (x.phase === 'ending') continue;
        assert.deepEqual(plain(Dopa.save.resume(Dopa.save.toRun(x))), plain(x), '続きからで、空気・企画・去年の企画が変わらない');
        years += 1;
      }
    }
  }
  assert.ok(years >= 15, `${years}`);
  const base = plain(U.create({ seed: 8 }));
  for (const air of [{ key: 'x' }, { themes: ['tear', 'heisei', 'gone'] }, { hosts: ['big', 'ana'] }, { themes: ['tear', 'tear', 'all'] }]) {
    const bad = Object.assign(plain(base), { air: Object.assign(plain(base.air), air) });
    assert.deepEqual(plain(Dopa.save.resume(bad).air), plain(base.air), JSON.stringify(air));
  }
  // 決めたものは持ち続ける（作り直すと変わる組でも、config にある id なら変えない）
  const kept = offerPlan(base);
  assert.deepEqual(plain(Dopa.save.resume(kept).air), plain(kept.air));
  for (const bad of [{ air: null }, { air: 'x' }, { lastPlan: { theme: 1, themes: [], hosts: [] } }, { lastPlan: 3 }, { hitCount: null }]) assert.equal(Dopa.save.resume(Object.assign(plain(base), bad)), null, JSON.stringify(bad));
});

// ---------------------------------------------------------------------------
// (10) 純粋・view の形
// ---------------------------------------------------------------------------

test('(10) 今年の3つでない企画・司会は選べない。去年と同じ企画には repeat、空気に合う企画には air の数。fitCount は顔ぶれの相手の人数（相手がいなければ null）', () => {
  let repeats = 0;
  for (let seed = 1; seed <= 25; seed += 1) {
    let s = U.create({ seed });
    for (let year = 1; year <= 3; year += 1) {
      s = run(U, s, (x) => x.phase === 'plan');
      const v = U.view(s).plan;
      const good = P.airs.find((a) => a.key === s.air.key).themes;
      for (const t of v.themes) {
        assert.equal(t.air, good.includes(t.id) ? P.bonus.air : 0);
        assert.equal(t.repeat, s.lastPlan && s.lastPlan.theme === t.id ? P.bonus.repeat : 0);
        if (t.repeat) repeats += 1;
        const who = themeOf(t.id).who;
        assert.equal(t.fitCount, who ? s.singers.filter((x) => wantFits(who, x)).length : null);
      }
      for (const t of P.themes) assert.equal(U.apply(s, { type: 'pickTheme', theme: t.id }).events[0].type, s.air.themes.includes(t.id) ? 'selected' : 'rejected');
      for (const h of P.hosts) if (!s.air.hosts.includes(h.id)) assert.equal(U.apply(s, { type: 'pickHost', host: h.id }).events[0].type, 'rejected');
      assert.deepEqual(plain(v.hosts.map((h) => h.text)), plain(s.air.hosts).map((id) => Dopa.plan.textOf(hostOf(id), 'text')));
      s = run(U, s, (x) => x.phase === 'result' || x.phase === 'ending');
      if (s.phase === 'ending' || !U.actions(s).some((a) => a.type === 'nextYear')) break;
      s = step(U, s, { type: 'nextYear' }).state;
    }
  }
  assert.ok(repeats > 0);
});
function wantFits(who, s) {
  const tier = config.tiers.filter((t) => s.appearances >= t.minAppearances).slice(-1)[0].key;
  return (who.genres || []).includes(s.genre) || (who.tiers || []).includes(tier);
}

test('(10) どの企画でも、出演交渉から閉じるまで view・actions は state を書き換えず、JSON で往復でき、同じ操作なら同じ結果。札の数は自分で掛けた数と同じ', () => {
  for (const t of P.themes) {
    const D = pinned(t.id);
    const E = D.engine;
    const s = opened(D, 7, 'booking');
    const json = JSON.stringify(s);
    const v = E.view(s);
    E.actions(s);
    for (const r of v.booking.rows) {
      for (const c of r.cards) {
        const w = wantOdds(config, t.id, s.singers.find((x) => x.id === c.singerId), r.key, c.tier);
        assert.ok(near(c.prob, w.prob) && near(c.value, w.value), `${t.id} ${c.singerId}`);
      }
    }
    const a = closeBooking(E, s);
    assert.equal(JSON.stringify(s), json);
    assert.deepEqual(plain(closeBooking(E, JSON.parse(json))), plain(a));
  }
});
