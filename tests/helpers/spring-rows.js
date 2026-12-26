'use strict';
// 春の候補（企画書16.8。docs/api.md 12.9。T-716）の約束 K1〜K5 と、K6（docs/api.md 12.10。T-721）を、エンジンの式を使わずに config と state から確かめる道具（tests/engine/spring-*.test.mjs）。

const assert = require('node:assert/strict');
const { loadEngine } = require('./engine.js');

const plain = (v) => JSON.parse(JSON.stringify(v));

// 決まった乱数（エンジンの乱数とは別の流れ）
function lcg(seed) {
  let a = (seed * 2654435761) >>> 0;
  return (n) => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return Math.floor((a / 4294967296) * n);
  };
}

function subsets(list, max) {
  let out = [[]];
  for (const x of list) out = out.concat(out.filter((q) => q.length < max).map((q) => q.concat([x])));
  return out;
}

const tierOf = (config, s) => config.tiers.filter((t) => s.appearances >= t.minAppearances).slice(-1)[0].key;
const fitsBind = (config, b, s) => (!b.genres.length || b.genres.includes(s.genre)) && (!b.tiers.length || b.tiers.includes(tierOf(config, s)));

// state（契約が済んで、今年の縛りが state.binds にある）と rows（[{ key, cards: [{ singerId, tier }] }]）が K1〜K6 を守っているか。戻り：札の数
function checkRows(D, state, rows, label) {
  const config = D.config;
  const c = config.booking;
  const byId = new Map(state.singers.map((s, i) => [s.id, { s, i }]));
  const angry = new Set((state.grudges || []).filter((g) => g.year === state.year - 1).map((g) => g.singerId));
  const pool = state.singers.filter((s) => !angry.has(s.id));
  const cardIds = rows.map((r) => r.cards.map((x) => x.singerId));
  const all = cardIds.flat();
  // K1
  assert.deepEqual(plain(rows.map((r) => r.key)), ['openers', 'midpoint', 'feature', 'tori', 'ootori'], label);
  assert.equal(new Set(all).size, all.length, `${label}：同じ歌手が2枚`);
  rows.forEach((r, i) => assert.ok(cardIds[i].length <= 3 && cardIds[i].length >= (r.key === 'openers' ? 2 : 1), `${label} ${r.key}：${cardIds[i].length}枚`));
  for (const id of all) assert.ok(byId.has(id) && !angry.has(id), `${label}：${id} は出せない`);
  assert.equal(all.length, Math.min(15, pool.length), `${label}：出せる人がいるのに札が足りない`);
  // K2
  rows.forEach((r, i) => {
    for (let k = 1; k < cardIds[i].length; k += 1) {
      const [a, b] = [byId.get(cardIds[i][k - 1]), byId.get(cardIds[i][k])];
      assert.ok(a.s.popularity > b.s.popularity || (a.s.popularity === b.s.popularity && a.i < b.i), `${label} ${r.key}：人気の順でない`);
    }
    assert.deepEqual(plain(r.cards.map((x) => x.tier)), ['favorite', 'rival', 'longshot'].slice(0, r.cards.length), label);
  });
  // K3
  const binds = state.binds.filter((b) => state.choices.sponsors.includes(b.sponsorId));
  const rowOfSlot = (slot) => (slot.startsWith('opener') ? 'openers' : slot);
  const nominees = [];
  for (const x of D.binds.nominations(state)) {
    nominees.push(x.singerId);
    assert.ok(cardIds[rows.findIndex((r) => r.key === rowOfSlot(x.place))].includes(x.singerId), `${label}：指名の ${x.singerId} が ${x.place} の行にいない`);
    const b = binds.find((q) => q.key === 'nominate' && q.singerId === x.singerId);
    if (b.slot) assert.equal(x.place, b.slot);
  }
  assert.equal(nominees.length, binds.filter((b) => b.key === 'nominate').length, label);
  // K4：行ごとの選び方の全部の組み合わせから探す（要求ごとの組数だけを見ればよいので、行ごとに「何組当てはまるか」の組にまとめてから掛け合わせる）
  const demands = binds.filter((b) => b.key === 'castCount');
  let reach = new Set([demands.map(() => 0).join()]);
  rows.forEach((r, i) => {
    const must = nominees.filter((id) => cardIds[i].includes(id));
    const ways = subsets(cardIds[i], r.key === 'openers' ? 2 : 1).filter((q) => must.every((id) => q.includes(id)));
    const counts = [...new Set(ways.map((q) => demands.map((b) => q.filter((id) => fitsBind(config, b, byId.get(id).s)).length).join()))];
    const next = new Set();
    for (const a of reach) for (const b of counts) next.add(demands.map((_, k) => Number(a.split(',')[k]) + Number(b.split(',')[k])).join());
    reach = next;
  });
  assert.ok([...reach].some((x) => demands.every((b, k) => Number(x.split(',')[k]) >= b.value)), `${label}：出演の要求を果たせる選び方がない（${binds.map((b) => JSON.stringify(b)).join(' ')}）`);
  // K5：指名でほかの行にいる人を除いて、企画に合う歌手がいれば、イベント枠の行に1人以上（T-721：合う相手のいない企画の年は、だれも合わない）
  const { who } = config.plan.themes.find((t) => t.id === state.choices.theme);
  const fits = (id) => !!who && ((who.genres || []).includes(byId.get(id).s.genre) || (who.tiers || []).includes(tierOf(config, byId.get(id).s)));
  const feature = cardIds[rows.findIndex((r) => r.key === 'feature')];
  if (pool.some((s) => fits(s.id) && !(nominees.includes(s.id) && !feature.includes(s.id)))) assert.ok(feature.some(fits), `${label}：イベント枠に企画に合う歌手がいない`);
  // K6：出せる歌手にいるかぎり、どの世代にも強く届く歌手が、春の札の全部のどこかに1人以上
  config.generations.forEach((g, k) => {
    const strong = (s) => s.reach[k] >= config.show.fatigue.strongAt;
    if (pool.some(strong)) assert.ok(all.some((id) => strong(byId.get(id).s)), `${label}：${g.key} に強く届く歌手がどの札にもいない`);
  });
  // ひと言の札：1〜2つ
  rows.forEach((r) => r.cards.forEach((x) => {
    const n = D.booking.labelsOf(state, byId.get(x.singerId).s, r.key).length;
    assert.ok(n >= 1 && n <= c.labelMax && c.labelMax === 2, `${label} ${x.singerId}：札が ${n} 個`);
  }));
  return all.length;
}

// 契約の組み合わせの全部（0〜2社。代わりのスポンサーを除く）
function contracts(config) {
  return subsets(config.sponsor.options.filter((o) => !o.spare).map((o) => o.id), config.sponsor.max);
}

const SPRING_PARTS = [[1, 100], [101, 200]];

// seed の範囲 × 2つの AI × years 年：年の始めの顔ぶれごとに、企画の全部 × 契約の全部の組み合わせ × 去年の約束を破られた歌手 0〜6 人で候補を作り、checkRows にかける
// （T-721：企画は9つ。破られた歌手の人数は、企画ごとに1つをくじで決める。0人の年は企画の全部で見る）
function registerSpringRows(test, part, years) {
  const [from, to] = SPRING_PARTS[part];
  test(`春の候補 K1〜K6：seed ${from}〜${to} × 2つの AI × ${years}年、企画9つ × 契約の組み合わせの全部 × 去年の約束を破られた歌手 0〜6 人（全探索。企画書16.8）`, () => {
    const D = loadEngine();
    const E = D.engine;
    const combos = contracts(D.config);
    assert.equal(combos.length, 11);
    const seen = { rows: 0, years: 0, small: 0, cut: 0, ootori: 0, cards: {} };
    for (const policy of ['balanced', 'popular']) {
      for (let seed = from; seed <= to; seed += 1) {
        const roll = lcg(seed * 2 + (policy === 'popular' ? 1 : 0));
        let s = E.create({ seed });
        for (let i = 0; i < 100000 && s.year <= years; i += 1) {
          if (s.phase === 'result') {
            if (s.year === years) break;
            s = plain(s);
            if (s.judged.verdict === 'fired') s.judged.verdict = 'warned'; // 更迭の年も続けて見る（play-years.js と同じ）
            s.missStreak = 0;
            s = E.apply(s, { type: 'nextYear' }).state;
            continue;
          }
          const r = E.apply(s, D.sim.decide(s, policy));
          if (r.state.phase === 'booking' && s.phase !== 'booking') {
            const label = `${policy} seed ${seed} ${s.year}年目`;
            checkRows(D, r.state, r.state.booking.rows, label); // 遊んだとおりの年
            seen.years += 1;
            if (s.singers.length === D.config.growth.roster.min) seen.small += 1;
            for (const { id: theme } of D.config.plan.themes) {
              for (const k of [0, 1 + roll(6)]) {
                const ids = s.singers.map((x) => x.id);
                const grudges = [];
                while (grudges.length < k) grudges.push({ singerId: ids.splice(roll(ids.length), 1)[0], year: s.year - 1 });
                const t = Object.assign({}, r.state, { grudges, choices: Object.assign({}, r.state.choices, { theme }) });
                const drawn = D.binds.draw(t);
                if (theme === 'finale') assert.ok(drawn.every((b) => b.slot !== 'ootori'), `${label}：大トリ一本勝負の年に、大トリの指名`);
                else seen.ootori += drawn.filter((b) => b.slot === 'ootori').length;
                for (const sponsors of combos) {
                  const x = Object.assign({}, t, { choices: Object.assign({}, t.choices, { sponsors }), binds: drawn.filter((b) => sponsors.includes(b.sponsorId)) });
                  const n = checkRows(D, x, D.booking.candidates(x), `${label} 企画 ${theme} 契約 ${sponsors} 破られた ${grudges.map((g) => g.singerId)}`);
                  seen.rows += 1;
                  if (n < 15) seen.cut += 1;
                  seen.cards[n] = (seen.cards[n] || 0) + 1;
                }
              }
            }
          }
          s = r.state;
        }
      }
    }
    assert.equal(seen.years, (to - from + 1) * 2 * years);
    assert.ok(seen.ootori > 0 && seen.small > 0 && seen.cut > 0, '顔ぶれがいちばん少ない年・札が15枚に足りない年を見ていない');
    if (process.env.SPRING_LOG) console.log(JSON.stringify(seen));
  });
}

module.exports = { checkRows, contracts, registerSpringRows, SPRING_PARTS, plain, lcg };
