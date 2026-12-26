'use strict';
// 毎年ちがう企画会議（企画書16.9。docs/api.md 12.10。T-721）を、seed × 2つの AI × 10年で遊んで確かめる道具（tests/engine/plan-years-*.test.mjs。並べて回すためにファイルを分ける）。
// 期待する決まりは 12.10 の A1〜A5 と「札の数はそのとおりに効かせる」から写し、エンジンの式（plan.js）を使わずに config と state から確かめる。

const assert = require('node:assert/strict');
const { loadEngine } = require('./engine.js');
const { fitsKind } = require('./rounds.js');

const plain = (v) => JSON.parse(JSON.stringify(v));
const PLAN_PARTS = [[1, 75], [76, 150], [151, 225], [226, 300]]; // plan-t721.test.mjs が、1〜300 を覆うことを見る
const YEARS = 10;

const tierOf = (config, s) => config.tiers.filter((t) => s.appearances >= t.minAppearances).slice(-1)[0].key;
const fitsWho = (config, who, s) => (who.genres || []).includes(s.genre) || (who.tiers || []).includes(tierOf(config, s));

// 決まりを入れた札の数（自分で掛ける）：{ prob, value }
// season（state.season。省けば季節の分なし）：夏フェスの1位は確率、今年の流行りに合う歌手は上乗せも掛け合わせ、企画の「当たりなし」は受けない（docs/api.md 12.12。D-094 (f3)）
function wantOdds(config, themeId, singer, rowKey, tierKey, season) {
  const t = config.booking.tiers.find((x) => x.key === tierKey);
  let { prob, value } = t;
  for (const r of config.plan.themes.find((x) => x.id === themeId).rules) {
    if (r.kind !== 'odds') continue;
    if (r.who && !fitsWho(config, r.who, singer)) continue;
    if (r.rows && !r.rows.includes(rowKey)) continue;
    if (r.tiers && !r.tiers.includes(tierKey)) continue;
    prob *= r.prob === undefined ? 1 : r.prob;
    value *= r.value === undefined ? 1 : r.value;
  }
  const first = !!season && rowKey === 'openers' && !!season.fest && season.fest[0].singerId === singer.id;
  const kind = season && rowKey === 'feature' && config.season.trend.kinds.find((k) => k.key === season.trend);
  const fits = !!kind && fitsKind(config, kind, singer);
  if ((first || fits) && !(prob > 0)) ({ prob, value } = t);
  if (first) prob *= config.season.fest.prob;
  if (fits) value *= config.season.trend.value;
  return prob > 0 ? { prob: Math.min(config.plan.probMax, prob), value } : { prob: 0, value: 0 };
}

// 年の始めの state の air が A1〜A5 を守っているか。last は去年の { theme, themes, hosts } か null
function checkAir(config, state, last, label, seen) {
  const P = config.plan;
  const theme = (id) => P.themes.find((t) => t.id === id);
  const count = (t) => (t.who ? state.singers.filter((s) => fitsWho(config, t.who, s)).length : 0);
  const able = P.themes.filter((t) => count(t) >= t.need).map((t) => t.id);
  const { key, themes, hosts } = plain(state.air);
  const good = P.airs.find((a) => a.key === key).themes;
  const same = (a, b) => a.slice().sort().join() === b.slice().sort().join();
  // A1
  assert.equal(new Set(themes).size, 3, label);
  const fits = themes.filter((id) => good.includes(id));
  assert.ok(fits.length === 1 || fits.length === 2, `${label}：空気に合う企画が ${fits.length}`);
  // A4
  for (const id of themes) assert.ok(able.includes(id), `${label}：${id} は相手が ${count(theme(id))} 人`);
  if (last) {
    // A2（例外：合うほかの企画がどれも出せない年）
    if (good.some((id) => able.includes(id) && id !== last.theme)) assert.ok(fits.some((id) => id !== last.theme), `${label}：空気に合うのが去年の企画だけ`);
    else seen.only += 1;
    // A3
    assert.ok(!same(themes, last.themes), `${label}：去年と同じ3つ`);
    if (themes.includes(last.theme)) seen.repeat += 1;
    seen.kept[themes.filter((id) => last.themes.includes(id)).length] += 1;
  }
  // A5
  const list = hosts.map((id) => P.hosts.find((h) => h.id === id));
  const others = list.filter((h) => !h.anchor);
  assert.deepEqual([new Set(hosts).size, others.length], [3, 2], `${label}：局アナ1人とほかの2人`);
  assert.ok(others.some((h) => h.cost <= 1.1), `${label}：1.1億円以下の司会`);
  for (let i = 1; i < 3; i += 1) assert.ok(list[i - 1].cost >= list[i].cost, `${label}：出演料の高い順`);
  if (last) assert.ok(!same(others.map((h) => h.id), last.hosts.filter((id) => !P.hosts.find((h) => h.id === id).anchor)), `${label}：去年と同じ司会`);
  for (const id of themes) seen.themes[id] = (seen.themes[id] || 0) + 1;
  for (const id of hosts) seen.hosts[id] = (seen.hosts[id] || 0) + 1;
}

function registerPlanYears(test, part) {
  const [from, to] = PLAN_PARTS[part];
  test(`今年の空気・企画3つ・司会3人（A1〜A5）と、札の数・スロット・本番の上乗せが同じこと：seed ${from}〜${to} × ${YEARS}年 × 2つの AI`, () => {
    const D = loadEngine();
    const E = D.engine;
    const config = structuredClone(D.config);
    const seen = { years: 0, only: 0, repeat: 0, kept: [0, 0, 0, 0], themes: {}, hosts: {}, played: {}, off: 0, back: 0, hits: 0, bonus: 0, top: 0 };
    for (const policy of ['balanced', 'popular']) {
      for (let seed = from; seed <= to; seed += 1) {
        let s = E.create({ seed });
        let last = null;
        let cards = {};
        let hits = 0; // 今年の出演交渉で当たった組の数（3回の合計）
        const airs = [];
        checkAir(config, s, last, `${policy} seed ${seed} 1年目`, seen);
        airs.push(s.air.key);
        for (let i = 0; i < 100000; i += 1) {
          const label = `${policy} seed ${seed} ${s.year}年目`;
          if (s.phase === 'result') {
            seen.years += 1;
            if (s.year === YEARS) break;
            last = { theme: s.choices.theme, themes: plain(s.air.themes), hosts: plain(s.air.hosts) };
            s = plain(s);
            if (s.judged.verdict === 'fired') s.judged.verdict = 'warned'; // 更迭の年も続けて見る（play-years.js と同じ）
            s.missStreak = 0;
            const r = E.apply(s, { type: 'nextYear' });
            s = r.state;
            assert.equal(r.events[0].air, s.air.key);
            assert.deepEqual(plain(s.lastPlan), last, label);
            assert.equal(s.hitCount, 0);
            checkAir(config, s, last, `${policy} seed ${seed} ${s.year}年目`, seen);
            airs.push(s.air.key);
            continue;
          }
          const r = E.apply(s, D.sim.decide(s, policy));
          const e = r.events[0];
          if (s.phase === 'plan' && r.state.phase !== 'plan') {
            seen.played[r.state.choices.theme] = (seen.played[r.state.choices.theme] || 0) + 1;
            assert.ok(s.air.themes.includes(r.state.choices.theme), label);
          }
          if (r.state.phase === 'booking' && s.phase !== 'booking') {
            if (r.state.booking.round === 'booking') [cards, hits] = [{}, 0];
            for (const row of E.view(r.state).booking.rows) {
              for (const c of row.cards) {
                const want = wantOdds(config, s.choices.theme, s.singers.find((x) => x.id === c.singerId), row.key, c.tier, r.state.season);
                assert.ok(Math.abs(c.prob - want.prob) < 1e-9 && Math.abs(c.value - want.value) < 1e-9, `${label} ${c.singerId}：札 ${c.prob}・${c.value}、決まり ${want.prob}・${want.value}`);
                if (row.key !== 'ootori' && row.key !== 'tori' && row.key !== 'midpoint' && want.prob > 0 && !(wantOdds(config, s.choices.theme, s.singers.find((x) => x.id === c.singerId), row.key, c.tier).prob > 0)) seen.back += 1;
                cards[c.singerId] = c;
                if (!c.prob) seen.off += 1;
              }
            }
          }
          if (e && e.type === 'bookingSpun') {
            const picks = s.booking.rows.flatMap((x) => x.picks).filter((id) => cards[id].prob > 0);
            assert.deepEqual(plain(e.spins.map((x) => x.singerId)).sort(), plain(picks).sort(), `${label}：回るのは当たりのある札だけ`);
            for (const x of e.spins) assert.deepEqual([x.prob, x.value], [cards[x.singerId].prob, cards[x.singerId].value], label);
            hits += e.spins.filter((x) => x.hit).length;
            assert.equal(r.state.hitCount, hits, label);
            const rule = config.plan.themes.find((t) => t.id === s.choices.theme).rules.find((x) => x.kind === 'hits');
            assert.deepEqual(plain(e.bonus), rule ? { need: rule.atLeast, value: rule.value, now: hits, got: hits >= rule.atLeast ? true : e.round === 'trend' ? false : null } : null, label);
            if (e.bonus && e.bonus.got && e.round === 'trend') seen.bonus += 1;
          }
          if (e && e.type === 'performed') {
            if (e.hit) {
              assert.equal(e.hitBoost, cards[e.singerId].value, `${label}：本番の上乗せは札の数`);
              seen.hits += 1;
            }
            seen.top = Math.max(seen.top, ...e.curve.map((p) => p.us));
          }
          s = r.state;
        }
        // 8年で8つの空気が1回ずつ。同じ空気は2年続かない
        assert.equal(new Set(airs.slice(0, 8)).size, 8, `${policy} seed ${seed}：${airs}`);
        for (let i = 1; i < airs.length; i += 1) assert.notEqual(airs[i], airs[i - 1]);
      }
    }
    const n = (to - from + 1) * 2 * YEARS;
    assert.equal(seen.years, n);
    assert.ok(seen.top < config.show.clamp[1], `自局の数字が上限 ${config.show.clamp[1]} に当たると、札の数がうそになる（最高 ${seen.top}）`);
    // どの企画も、どの司会もよく出る（9つから3つ・6人から2人なので、ならせば3年に1回）
    for (const t of config.plan.themes) assert.ok(seen.themes[t.id] > n * 0.2 && seen.played[t.id] > 0, `${t.id} ${seen.themes[t.id]}/${n}`);
    for (const h of config.plan.hosts) assert.ok(h.anchor ? seen.hosts[h.id] === n : seen.hosts[h.id] > n * 0.2, `${h.id} ${seen.hosts[h.id]}/${n}`);
    assert.ok(seen.repeat > 0 && seen.off > 0 && seen.back > 0 && seen.hits > 0 && seen.bonus > 0, JSON.stringify(seen));
    if (process.env.PLAN_LOG) console.log(JSON.stringify(seen));
  });
}

module.exports = { PLAN_PARTS, registerPlanYears, wantOdds, fitsWho };
