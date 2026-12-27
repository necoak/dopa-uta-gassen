'use strict';
// 出演交渉の3回（5月・8月・9月。企画書16.12。docs/api.md 12.12。T-734）の候補の約束 R1〜R5 を、エンジンの式（booking.js の候補・binds.js の promises・demands・cards.js の plan）を
// 使わずに、config と state の素の数から確かめる道具（tests/engine/round-rows-*.test.mjs・rounds-t734.test.mjs）。T-716 の K1〜K6 の道具（spring-rows.js。1回で6枠）の代わり。
//
// 要求を果たせるかの数え方（can）：当てはまり方（どの要求に当てはまるか）で歌手を組に分け、組ごとに何人を残りの席に置くかを全部ためす。

const assert = require('node:assert/strict');
const { loadEngine } = require('./engine.js');

const plain = (v) => JSON.parse(JSON.stringify(v));
const ROUND_ROWS = { booking: ['ootori', 'tori', 'midpoint'], summer: ['openers'], trend: ['feature'] };
const TAKE = { ootori: 1, tori: 1, midpoint: 1, openers: 2, feature: 1 };
const TIERS = ['favorite', 'rival', 'longshot'];
const CARDS = 3;
const SEATS = 8;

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

// 契約の組み合わせの全部（0〜2社。代わりのスポンサーを除く）
function contracts(config) {
  return subsets(config.sponsor.options.filter((o) => !o.spare).map((o) => o.id), config.sponsor.max);
}

const tierOf = (config, s) => config.tiers.filter((t) => s.appearances >= t.minAppearances).slice(-1)[0].key;
const fitsBind = (config, b, s) => (!b.genres.length || b.genres.includes(s.genre)) && (!b.tiers.length || b.tiers.includes(tierOf(config, s)));
const fitsWho = (config, who, s) => !!who && ((who.genres || []).includes(s.genre) || (who.tiers || []).includes(tierOf(config, s)));
const strongIn = (config, s, g) => s.reach[g] >= config.show.fatigue.strongAt;
// 流行り kind に合う歌手か（曲のジャンルか、強く届く世代）
const fitsKind = (config, kind, s) => (kind.who.genres ? kind.who.genres.includes(s.genre) : kind.who.gens.some((k) => strongIn(config, s, config.generations.findIndex((g) => g.key === k))));

// 今年の事情：声をかけた・約束を破られた（去年・今年）・来なくなった・引退を宣言した・指名の歌手、契約した会社の出演の要求
function facts(D, state) {
  const ids = (list) => new Set((list || []).map((x) => x.singerId));
  const binds = state.binds.filter((b) => state.choices.sponsors.includes(b.sponsorId));
  const away = new Set([...ids(state.suspended), ...ids((state.retiring || []).filter((x) => x.away)), ...ids(state.dropouts)]);
  return {
    config: D.config,
    booked: ids(state.bookings),
    angry: ids((state.grudges || []).filter((g) => g.year === state.year - 1)),
    released: ids((state.grudges || []).filter((g) => g.year === state.year)),
    away, // プレイヤーのせいでなく来なくなった歌手（出演の要求には数える）
    retiring: ids(state.retiring),
    nominees: binds.filter((b) => b.key === 'nominate').map((b) => b.singerId),
    demands: binds.filter((b) => b.key === 'castCount'),
  };
}

// 果たせる要求の数（多いほうの組み合わせ。全部で demands の数まで）を返す関数 can(chosen)：chosen（声をかけた人のほかに、いま選んだ歌手の id）を決めたあと、
// 残りの席を、まだ頼める歌手（10月は、去年の約束を破られた人・引退を宣言した人にも頼める）で埋めたとき
function counter(D, state) {
  const f = facts(D, state);
  const kindOf = new Map(state.singers.map((s) => [s.id, f.demands.map((b) => (fitsBind(D.config, b, s) ? 1 : 0)).join('')]));
  const free = state.singers.filter((s) => !f.booked.has(s.id) && !f.away.has(s.id) && !f.released.has(s.id)).map((s) => s.id);
  const coming = state.singers.filter((s) => f.booked.has(s.id) || f.away.has(s.id)).map((s) => s.id);
  const memo = new Map();
  return (chosen) => {
    if (!f.demands.length) return 0;
    const key = chosen.map((id) => kindOf.get(id)).sort().join();
    if (memo.has(key)) return memo.get(key);
    const have = f.demands.map((_, i) => coming.concat(chosen).filter((id) => kindOf.get(id)[i] === '1').length);
    const seats = SEATS - f.booked.size - chosen.length;
    const pool = free.filter((id) => !chosen.includes(id));
    const kinds = [...new Set(pool.map((id) => kindOf.get(id)))].filter((k) => k.includes('1'));
    let best = 0;
    const fill = (i, left, got) => {
      best = Math.max(best, got.filter((n, k) => n >= f.demands[k].value).length);
      if (i === kinds.length || best === f.demands.length) return;
      const n = pool.filter((id) => kindOf.get(id) === kinds[i]).length;
      for (let m = 0; m <= Math.min(n, left); m += 1) fill(i + 1, left - m, got.map((x, k) => x + (kinds[i][k] === '1' ? m : 0)));
    };
    fill(0, seats, have);
    memo.set(key, best);
    return best;
  };
}

// その回の札から選ぶ全部の選び方（どの行も選べる数まで埋める。空ける選び方は、席があとに残るだけなので、ほかより悪くならない）
function fullPicks(rows) {
  return rows.reduce((out, r) => {
    const ids = r.cards.map((x) => x.singerId);
    const n = Math.min(TAKE[r.key], ids.length);
    const ways = subsets(ids, n).filter((q) => q.length === n);
    return out.flatMap((a) => ways.map((q) => a.concat(q)));
  }, [[]]);
}

// 開いたばかりの回（state.booking。picks は見ない）が R1〜R5 を守っているか。shown は、その回を開く前に、今年の札にもう出ていた歌手の id。seen に見た数を足す
function checkRound(D, state, shown, label, seen = {}) {
  const config = D.config;
  const note = (key) => (seen[key] = (seen[key] || 0) + 1);
  const { round, rows } = state.booking;
  const f = facts(D, state);
  const byId = new Map(state.singers.map((s, i) => [s.id, { s, i }]));
  const all = rows.flatMap((r) => r.cards.map((x) => x.singerId));
  const total = ROUND_ROWS[round].length * CARDS;
  // この回の札に出せる人
  const pool = state.singers.filter((s) => !f.booked.has(s.id) && !f.angry.has(s.id) && !f.away.has(s.id) && !f.retiring.has(s.id) && (round === 'summer' || !f.nominees.includes(s.id)));
  const fresh = pool.filter((s) => !shown.includes(s.id));
  const hidden = pool.filter((s) => !all.includes(s.id));
  note(round);

  // R1：行・1人1枚・出せる人だけ・人気の高い順に本命・対抗・大穴。出せる人がいるかぎり3枚
  assert.deepEqual(plain(rows.map((r) => r.key)), ROUND_ROWS[round], label);
  assert.equal(new Set(all).size, all.length, `${label}：同じ歌手が2枚`);
  for (const id of all) assert.ok(pool.some((s) => s.id === id), `${label}：${id} は出せない（声がけ済み ${f.booked.has(id)}・破られた ${f.angry.has(id)}・来ない ${f.away.has(id)}・引退 ${f.retiring.has(id)}・指名 ${f.nominees.includes(id)}）`);
  assert.equal(all.length, Math.min(total, pool.length), `${label}：出せる人がいるのに札が足りない`);
  for (const r of rows) {
    assert.ok(r.cards.length <= CARDS && (r.cards.length > 0 || pool.length < rows.length), `${label} ${r.key}：${r.cards.length}枚`);
    r.cards.forEach((x, k) => {
      assert.equal(x.tier, TIERS[k], label);
      if (!k) return;
      const [a, b] = [byId.get(r.cards[k - 1].singerId), byId.get(x.singerId)];
      assert.ok(a.s.popularity > b.s.popularity || (a.s.popularity === b.s.popularity && a.i < b.i), `${label} ${r.key}：人気の順でない`);
    });
  }
  // 指名の歌手は8月の札にかならず出る（来なくなった・引退を宣言した人のほか）
  if (round === 'summer') {
    for (const id of f.nominees.filter((x) => pool.some((s) => s.id === x))) {
      note('nominee');
      assert.ok(all.includes(id), `${label}：指名の ${id} が札にいない`);
    }
  }

  // R3：要求。果たせる数（全部は無理なら、果たせるだけ）が減らない選び方が、札の中にある
  const can = counter(D, state);
  const goal = can([]);
  if (f.demands.length) note(goal === f.demands.length ? 'promise' : 'lost');
  const nominated = (q) => f.nominees.every((id) => !all.includes(id) || q.includes(id)); // 指名も守る選び方
  const ways = fullPicks(rows);
  assert.ok(!ways.length || ways.some((q) => nominated(q) && can(q) >= goal), `${label}：指名と出演の要求を果たせる選び方がない（${JSON.stringify(f.demands)}）`);
  // needed：だれも選ばずに席を埋めると、果たせる数が減る。needed の札がなければ、どう選んでも減らない
  const needed = rows.flatMap((r) => r.cards.filter((x) => x.needed).map((x) => x.singerId));
  if (needed.length) {
    note('needed');
    for (const q of ways) if (!q.some((id) => needed.includes(id))) assert.ok(can(q) < goal, `${label}：needed をだれも選ばなくても果たせる（${needed}）`);
    for (const id of needed) assert.ok(f.demands.some((b) => fitsBind(config, b, byId.get(id).s)), `${label}：${id} はどの要求にも当てはまらない`);
  } else {
    for (const q of ways) {
      if (can(q) >= goal) continue;
      assert.ok(!nominated(q), `${label}：needed の札がないのに、${q} を選ぶと果たせなくなる`);
      note('nomineeNeeded'); // 指名の歌手が要求の1組分も兼ねている（外せば、どのみち指名を破る）
    }
  }

  // 今回の視点に合う人
  const theme = config.plan.themes.find((t) => t.id === state.choices.theme) || null;
  const kind = round === 'trend' ? config.season.trend.kinds.find((k) => k.key === state.season.trend) : null;
  const fits = (s) => (round === 'trend' ? fitsKind(config, kind, s) : round === 'booking' && fitsWho(config, theme && theme.who, s));
  // R2：まだ札に出ていない歌手を先に。もう出た人がまた出てよいのは、(a) まだの人が札に全部出ている、(b) 約束に要る人で、同じ要求に当てはまる、まだの人がほかにいない、
  // (c) その行の、視点に合う人がもう2人で、まだの人が合う人しか残っていない（R4 の「1行に2枚まで」のため。回557 の PO の判断）
  const left = fresh.filter((s) => !all.includes(s.id));
  for (const r of rows) {
    for (const x of r.cards.filter((y) => shown.includes(y.singerId))) {
      note('again');
      if (!left.length) continue;
      const { s } = byId.get(x.singerId);
      const mine = f.demands.filter((b) => fitsBind(config, b, s));
      const rivals = left.filter((y) => mine.every((b) => fitsBind(config, b, y)));
      const two = r.cards.filter((y) => fits(byId.get(y.singerId).s)).length === 2 && !fits(s) && left.every(fits);
      if ((x.needed && !rivals.length) || two) note(two ? 'againTwo' : 'againNeeded');
      else (seen.r2 = seen.r2 || []).push(`${label} ${r.key}：まだ札に出ていない ${left.map((y) => y.id)} がいるのに、もう出た ${x.singerId} が出た`);
    }
  }

  // R4：★の元になる、視点に合う人
  if (round === 'booking' && theme && theme.who) {
    const n = pool.filter(fits).length;
    rows.forEach((r, i) => {
      const got = r.cards.filter((x) => fits(byId.get(x.singerId).s)).length;
      if (n > i) assert.ok(got >= 1, `${label} ${r.key}：企画に合う人が ${n} 人いるのに札にいない`);
      if (got > 2) assert.ok(hidden.every(fits), `${label} ${r.key}：企画に合う人が3枚`);
    });
  }
  if (round === 'summer') {
    assert.deepEqual(state.season.fest.map((x) => x.singerId).sort(), all.slice().sort(), `${label}：夏フェスの順位は札の3人`);
  }
  if (round === 'trend') {
    const got = all.filter((id) => fits(byId.get(id).s)).length;
    const possible = pool.filter((s) => all.includes(s.id) || !shown.includes(s.id));
    if (possible.some((s) => config.season.trend.kinds.some((k) => fitsKind(config, k, s)))) assert.ok(got >= 1, `${label}：流行り ${kind.key} に合う人がいない`);
    if (got > 2) assert.ok(hidden.every(fits), `${label}：流行りに合う人が3枚`);
  }
  // R5：5月の札の中に、出せる歌手にいるかぎり、どの世代にも強く届く人
  if (round === 'booking') {
    config.generations.forEach((g, k) => {
      if (pool.some((s) => strongIn(config, s, k))) assert.ok(all.some((id) => strongIn(config, byId.get(id).s, k)), `${label}：${g.key} に強く届く歌手がどの札にもいない`);
    });
  }
  // ひと言の札：1〜2つ
  for (const id of all) {
    const n = D.booking.labelsOf(state, byId.get(id).s).length;
    assert.ok(n >= 1 && n <= 2, `${label} ${id}：札が ${n} 個`);
  }
  if (all.length < total) note('short');
}

// 組ごとの [全部を見る seed の幅, 9月だけを見る seed の幅]。もう出た人が、約束に要るのでまた出る場面（againNeeded）は、9月の約1万回に3〜5回しかないので、見る幅を広げて集める
const ROWS_PARTS = [[[1, 100], [301, 550]], [[101, 200], [551, 800]], [[201, 300], [801, 1050]]];
const YEARS = 3;

// 更迭の年も続けて見る（play-years.js と同じ）：結果の画面の state → 次の年の始め
function onward(E, state) {
  const s = plain(state);
  if (s.judged.verdict === 'fired') s.judged.verdict = 'warned';
  s.missStreak = 0;
  return E.apply(s, { type: 'nextYear' }).state;
}

// seed の範囲 × 3つの歩き方（2つの AI と、出演交渉だけくじで選ぶ・空ける）× 3年 × 3回：遊んだとおりの回と、その回を開く前の state の、企画・契約・去年の約束を破られた歌手を
// 替えて開きなおした回（契約の組み合わせの全部 × 企画3つずつ。3年で9つとも。破られた歌手は 0〜6 人）を checkRound にかける。R2 だけは別のテストで見る
function registerRoundRows(test, part) {
  const [[from, to], [from9, to9]] = ROWS_PARTS[part];
  const seen = {};
  test(`出演交渉の候補 R1・R3〜R5：seed ${from}〜${to} × 歩き方3つ × ${YEARS}年 × 3回、契約の組み合わせの全部 × 企画 × 去年の約束を破られた歌手 0〜6 人（全部の選び方の総当たり。docs/api.md 12.12）。9月だけは seed ${from9}〜${to9} × 歩き方2つも`, () => {
    const D = loadEngine();
    const E = D.engine;
    const { lookOf } = D.forecast;
    const combos = contracts(D.config);
    assert.equal(combos.length, 11);
    const themes = D.config.plan.themes.map((t) => t.id);
    assert.equal(themes.length, 9);
    const ways = ['balanced', 'popular', 'dice'];
    for (const [way, lo, hi, only] of ways.map((x) => [x, from, to]).concat(['popular', 'dice'].map((x) => [x, from9, to9, 'trend']))) {
      const w = ways.indexOf(way);
      for (let seed = lo; seed <= hi; seed += 1) {
        const roll = lcg(seed * 3 + w);
        let s = E.create({ seed });
        let shown = [];
        for (;;) {
          if (s.phase === 'result') {
            if (s.year === YEARS) break;
            s = onward(E, s);
            shown = [];
            continue;
          }
          let a = D.sim.decide(s, way === 'dice' ? 'popular' : way);
          if (way === 'dice' && s.phase === 'booking' && s.booking.stage === 'pick' && roll(3)) a = E.actions(s)[roll(E.actions(s).length)];
          const r = E.apply(s, a).state;
          if (r.phase === 'booking' && s.phase !== 'booking' && (!only || r.booking.round === only)) {
            const key = r.booking.round;
            const label = `${way} seed ${seed} ${s.year}年目 ${key}`;
            checkRound(D, r, shown, label, seen);
            seen.played = (seen.played || 0) + 1;
            for (const sponsors of combos) {
              for (let t = 0; t < 3; t += 1) {
                const theme = themes[(t * 3 + s.year - 1 + seed) % 9];
                const ids = s.singers.map((x) => x.id);
                const grudges = [];
                for (let k = roll(2) * (1 + roll(6)); k > 0; k -= 1) grudges.push({ singerId: ids.splice(roll(ids.length), 1)[0], year: s.year - 1 });
                const x = Object.assign({}, r, { booking: null, shown: shown.slice(), season: Object.assign({}, s.season), grudges, choices: Object.assign({}, s.choices, { theme, sponsors }) });
                x.bookings = s.bookings.filter((b) => !grudges.some((g) => g.singerId === b.singerId));
                x.binds = D.binds.draw(x).filter((b) => sponsors.includes(b.sponsorId));
                // 5月より前に決まる縛りなので、もう声をかけた人・もう引退を宣言した人への指名は、その回にはありえない
                x.binds = x.binds.filter((b) => b.key !== 'nominate' || (!x.bookings.some((y) => y.singerId === b.singerId) && !x.retiring.some((y) => y.singerId === b.singerId) && !shown.includes(b.singerId)));
                D.forecast.lookOf = () => ({ chance: 0 }); // 見るのは候補だけなので、おすすめが比べる見込み（重い）は数えない
                D.booking.open(x, key, false);
                D.forecast.lookOf = lookOf;
                checkRound(D, x, shown, `${label} 企画 ${theme} 契約 ${sponsors} 破られた ${grudges.map((g) => g.singerId)}`, seen);
                seen.remade = (seen.remade || 0) + 1;
              }
            }
          }
          if (r.phase === 'booking' && s.phase !== 'booking') shown = shown.concat(r.booking.rows.flatMap((q) => q.cards.map((c) => c.singerId)));
          s = r;
        }
      }
    }
    if (process.env.ROWS_LOG) console.log(JSON.stringify(seen));
    assert.equal(seen.played, (to - from + 1) * 3 * YEARS * 3 + (to9 - from9 + 1) * 2 * YEARS);
    assert.equal(seen.remade, seen.played * 33);
    for (const key of ['promise', 'needed', 'nominee', 'again', 'againNeeded']) assert.ok(seen[key] >= 20, `${key} を見ていない：${JSON.stringify(seen)}`);
  });
  test(`出演交渉の候補 R2：seed ${from}〜${to}（上と同じ回の全部）。まだ札に出ていない歌手を先に出し、足りないときだけ、もう出た歌手がまた出る`, () => {
    assert.ok(seen.again >= 20, '上のテストが最後まで回っていない');
    assert.deepEqual(seen.r2 || [], []);
  });
}

module.exports = { checkRound, counter, facts, fullPicks, contracts, registerRoundRows, ROWS_PARTS, ROUND_ROWS, TAKE, onward, plain, lcg, tierOf, fitsBind, fitsKind };
