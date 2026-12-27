'use strict';
// 10月の候補（打診の画面の札。企画書16.8。docs/api.md 12.9。T-717）の約束 F1〜F4・P（大事な歌手は、席に収まるかぎり札にいる）と「約束の最後の1人は断らない」を、エンジンの式（cards.js・binds.js）を
// 使わずに、config と state から確かめる道具（tests/engine/autumn-*.test.mjs）。

const assert = require('node:assert/strict');
const { loadEngine } = require('./engine.js');
const { contracts, plain, lcg } = require('./rounds.js');

const tierOf = (config, s) => config.tiers.filter((t) => s.appearances >= t.minAppearances).slice(-1)[0].key;
const fitsBind = (config, b, s) => (!b.genres.length || b.genres.includes(s.genre)) && (!b.tiers.length || b.tiers.includes(tierOf(config, s)));

// いまの打診のありさま：残りの枠・頼める歌手・足りない要求（[{ sponsorId, lack, fits(歌手) }]）
function situation(D, state) {
  const config = D.config;
  const ids = (list) => (list || []).map((x) => x.singerId);
  const cast = state.cast.map((c) => c.id);
  const released = state.grudges.filter((g) => g.year === state.year).map((g) => g.singerId);
  const away = ids(state.retiring.filter((x) => x.away));
  const gone = [...cast, ...state.offers.declined, ...(state.offers.cutOut || []), ...released, ...away, ...ids(state.suspended), ...ids(state.dropouts)];
  const comers = state.singers.filter((s) => cast.includes(s.id) || [...away, ...ids(state.suspended), ...ids(state.dropouts)].includes(s.id));
  const lacks = state.binds
    .filter((b) => b.key === 'castCount' && state.choices.sponsors.includes(b.sponsorId))
    .map((b) => ({ sponsorId: b.sponsorId, fits: (s) => fitsBind(config, b, s), lack: b.value - comers.filter((s) => fitsBind(config, b, s)).length }))
    .filter((x) => x.lack > 0);
  return { seats: config.cast.perTeam * 2 - cast.length, pool: state.singers.filter((s) => !gone.includes(s.id)), lacks };
}

// pool の中から seats 人までを選んで、足りない要求を全部果たせるか（1人ずつ「選ぶ・選ばない」の全部をたどる）。
// single が true なら、1人は1つの要求にしか数えない（＝足りない組数の合計だけの行に、別々の歌手を置けるか）
function canKeep(lacks, pool, seats, single) {
  let at = new Set([lacks.map((x) => x.lack).join() + '|' + seats]);
  for (const s of pool) {
    const hits = lacks.map((x) => (x.fits(s) ? 1 : 0));
    if (!hits.includes(1)) continue;
    for (const key of [...at]) {
      const [l, n] = key.split('|');
      if (Number(n) === 0) continue;
      const left = l.split(',').map(Number);
      const ways = single ? hits.map((h, i) => hits.map((_, j) => (i === j ? h : 0))).filter((w) => w.includes(1)) : [hits];
      for (const w of ways) at.add(left.map((x, i) => Math.max(0, x - w[i])).join() + '|' + (Number(n) - 1));
    }
  }
  return [...at].some((key) => key.split('|')[0].split(',').every((x) => Number(x) === 0));
}

// rows の並べ替えのどれかで、要求の並び need と全部 ok になるか
function anyOrder(need, rows, ok) {
  if (!need.length) return true;
  return rows.some((r, i) => ok(r, need[0]) && anyOrder(need.slice(1), rows.filter((_, j) => j !== i), ok));
}

// 打診の画面（phase offer）の state が F1〜F4 を守っているか。戻り：situation と、いま約束を果たせるか（keep）
function checkOffer(D, state, label) {
  const config = D.config;
  const now = situation(D, state);
  const { seats, pool, lacks } = now;
  const byId = new Map(pool.map((s) => [s.id, s]));
  const all = new Map(state.singers.map((s) => [s.id, s]));
  const rows = state.offers.rows;
  const open = rows.filter((r) => r.filledBy === null);
  assert.ok(pool.length >= seats, `${label}：頼める歌手 ${pool.length} が残りの枠 ${seats} より少ない（そろわなくなる）`);
  // 行：空いている枠ごとに1つ。決まった行も残る
  assert.equal(open.length, seats, `${label}：決まっていない行の数`);
  for (const r of rows.filter((x) => x.filledBy !== null)) {
    const c = state.cast.find((x) => x.id === r.filledBy);
    assert.ok(c && !c.booked && c.place === r.key && r.cards.includes(c.id), `${label} ${r.key}：決まった歌手`);
    assert.ok(r.cards.every((id) => id === c.id || !byId.has(id)), `${label} ${r.key}：決まった行に、頼める歌手が残っている`);
  }
  // F1
  const cards = rows.flatMap((r) => r.cards);
  assert.equal(new Set(cards).size, cards.length, `${label}：同じ歌手が2枚`);
  const asks = open.map((r) => r.cards.filter((id) => byId.has(id)).map((id) => byId.get(id)));
  open.forEach((r, i) => {
    assert.ok(r.cards.length <= 3, `${label} ${r.key}：${r.cards.length}枚`);
    assert.ok(asks[i].length >= 1, `${label} ${r.key}：頼める札がない`);
    for (const id of r.cards) assert.ok(byId.has(id) || state.offers.declined.includes(id), `${label} ${r.key}：${id} は頼めないのに、断られた札でもない`);
  });
  // F3
  const keys = seats ? D.engine.view(state).offer.rows.filter((r) => r.demand).map((r) => r.key) : [];
  const total = lacks.reduce((a, x) => a + x.lack, 0);
  const hidden = pool.filter((s) => !asks.flat().includes(s));
  now.keep = canKeep(lacks, pool, seats);
  now.full = total <= seats && canKeep(lacks, pool, seats, true);
  if (now.full) {
    assert.equal(keys.length, total, `${label}：約束の行の数`);
    const need = lacks.flatMap((x) => Array.from({ length: x.lack }, () => x));
    const flagged = open.map((r, i) => ({ r, ask: asks[i] })).filter((x) => keys.includes(x.r.key));
    assert.ok(anyOrder(need, flagged, (x, n) => x.ask.some(n.fits)), `${label}：約束の行に、当てはまる頼める札が1枚ずつない`);
    const good = (x, n) => {
      const hit = x.ask.filter(n.fits).length;
      return hit >= 1 && x.ask.length - hit <= 1 && (x.r.cards.filter((id) => n.fits(all.get(id))).length >= 2 || !hidden.some(n.fits));
    };
    assert.ok(anyOrder(need, flagged, good), `${label}：約束の行の札は、当てはまる歌手を2枚以上（いるだけ）、ほかは1枚まで：${JSON.stringify(flagged.map((x) => x.r))}`);
  } else if (!total) assert.equal(keys.length, 0, `${label}：足りない要求がないのに約束の行`);
  // F4
  const left = D.money.left(state.money);
  const fits = (s) => Math.round(s.fee * 10) / 10 <= left + 1e-9;
  if (seats && pool.some(fits)) assert.ok(asks.flat().some(fits), `${label}：残り ${left} に収まる歌手が札にいない`);
  // P：控えに大事な歌手（保留・引退宣言・今年の話題）がいるのは、空きを足しても、より大事でない頼める札と替えても、F3・F4 のどちらかが崩れるときだけ
  const at = (s) => rankOf(state, s);
  now.first = pool.filter((s) => at(s) < 3).length;
  now.waiting = hidden.filter((s) => at(s) < 3).length;
  for (const h of seats ? hidden.filter((s) => at(s) < 3) : []) {
    open.forEach((r, i) => {
      for (const c of asks[i].filter((x) => at(x) > at(h)).concat(r.cards.length < 3 ? [null] : [])) {
        const swap = (list) => (c ? list.map((x) => (x === (typeof x === 'string' ? c.id : c) ? (typeof x === 'string' ? h.id : h) : x)) : list.concat([typeof list[0] === 'string' ? h.id : h]));
        const asks2 = asks.map((x, j) => (j === i ? swap(x) : x));
        if (pool.some(fits) && !asks2.flat().some(fits)) continue; // F4
        if (keys.includes(r.key)) {
          if (!now.full) continue; // 1人が2社に当てはまる席がある年：行の割り当てが1通りでないので、約束の行は見ない
          const hidden2 = pool.filter((s) => !asks2.flat().includes(s));
          const need = lacks.flatMap((x) => Array.from({ length: x.lack }, () => x));
          const flagged = open.map((x, j) => ({ cards: j === i ? swap(plain(x.cards)) : x.cards, ask: asks2[j], key: x.key })).filter((x) => keys.includes(x.key));
          const good = (x, n) => x.ask.some(n.fits) && x.ask.filter((s) => !n.fits(s)).length <= 1 && (x.cards.filter((id) => n.fits(all.get(id))).length >= 2 || !hidden2.some(n.fits));
          if (!anyOrder(need, flagged, good)) continue; // F3
        }
        assert.fail(`${label}：${h.id}（大事さ ${at(h)}）が札にいない（${r.key} の ${c ? c.id : '空き'} の所に出せる）${JSON.stringify(open)}`);
      }
    });
  }
  // 約束の最後の1人は断らない：断る（保留する）ことのある札は、抜けても約束を果たせる人だけ
  for (const s of seats ? asks.flat() : []) {
    const tight = lacks.some((x) => x.fits(s) && pool.filter(x.fits).length <= x.lack);
    const needed = tight || (now.keep && !canKeep(lacks, pool.filter((x) => x !== s), seats));
    if (needed) {
      now.needed = (now.needed || 0) + 1;
      for (const f of D.casting.feesFor(state, s.id)) assert.equal(D.casting.refusal(state, s, f.key).p, 0, `${label}：約束の最後の1人 ${s.id} が断る（${f.key}）`);
      assert.equal(D.casting.holdChance(state, s), 0, `${label}：約束の最後の1人 ${s.id} が保留にする`);
    }
  }
  return now;
}

// 札の大事さ：0 保留・1 引退を宣言した歌手・2 今年の話題・3 ほか
function rankOf(state, s) {
  if (state.offers.holds[s.id]) return 0;
  if (state.retiring.some((x) => x.singerId === s.id)) return 1;
  return state.surged.includes(s.id) ? 2 : 3;
}

// 断られた札はその場に残る：1手の前後で、頼める札が残っている行の、断られた札の位置と中身が同じか。動いてよいのは、
//   demand  約束の行で、まだ足りない要求に当てはまる頼める歌手に替わった（F3）
//   budget  残りに収まる人を入れるのに、ほかに替えてよい頼める札がない：入った人のほかの頼める札は、みんな保留か約束の行の札（F4）
//   steal   頼める歌手がみんな札にいて、前の札がほかの行へ移った分だけ前へずれた（札は残っている）
// 戻り：{ declined, stay, demand, budget, steal }（数）
function checkDeclined(D, before, after, label) {
  const out = { declined: 0, stay: 0, demand: 0, budget: 0, steal: 0 };
  const { pool, lacks, seats } = situation(D, after);
  if (!seats) return out;
  const byId = new Map(pool.map((s) => [s.id, s]));
  const view = D.engine.view(after).offer.rows;
  const open = after.offers.rows.filter((r) => r.filledBy === null);
  const asks = open.flatMap((r) => r.cards.filter((id) => byId.has(id)));
  const left = D.money.left(after.money);
  const fits = (id) => Math.round(byId.get(id).fee * 10) / 10 <= left + 1e-9;
  for (const old of before.offers.rows) {
    const now = open.find((r) => r.key === old.key);
    if (!now || !old.cards.some((id) => byId.has(id))) continue;
    old.cards.forEach((id, i) => {
      if (!after.offers.declined.includes(id)) return;
      out.declined += 1;
      const to = now.cards[i];
      if (to === id) out.stay += 1;
      else if (byId.has(to) && view.find((r) => r.key === old.key).demand && lacks.some((x) => x.fits(byId.get(to)))) out.demand += 1;
      else if (byId.has(to) && fits(to) && asks.every((x) => x === to || (!fits(x) && (after.offers.holds[x] || view.some((r) => r.demand && r.cards.some((c) => c.singerId === x)))))) out.budget += 1;
      else if (now.cards.includes(id) && pool.every((s) => asks.includes(s.id))) out.steal += 1;
      else assert.fail(`${label} ${old.key}：断られた札 ${id} が消えた・動いた：${old.cards} → ${now.cards}`);
    });
  }
  return out;
}

// F2：1手の前後で、頼める札が残っている行の札が動いていないか。約束の行を作り直すとき（F3）と、残りに収まる人を入れるとき（F4）と、控えの大事な歌手を札に
// 出すとき（P）は動いてよいので、そのどれでもない手だけを見る。控えがいないとき（頼める歌手がみんな札にいるとき）は、頼める札のなくなった行へ、余った札が1枚だけ移ってよい。戻り：見たか・1枚移ったか
function checkStill(D, before, after, label) {
  const a = situation(D, before);
  const b = situation(D, after);
  if (a.lacks.length || b.lacks.length || after.offers.rows.length !== before.offers.rows.length) return { seen: false };
  const byId = new Map(b.pool.map((s) => [s.id, s]));
  const kept = before.offers.rows.filter((r, i) => after.offers.rows[i].filledBy === null && r.cards.some((id) => byId.has(id)));
  const left = D.money.left(after.money);
  if (!kept.some((r) => r.cards.some((id) => byId.has(id) && Math.round(byId.get(id).fee * 10) / 10 <= left + 1e-9))) return { seen: false };
  const stay = new Set(kept.flatMap((r) => r.cards));
  if (b.pool.some((s) => rankOf(after, s) < 3 && !stay.has(s.id))) return { seen: false };
  const short = kept.length < b.seats && b.pool.every((s) => kept.some((r) => r.cards.includes(s.id))); // 控えがいないのに、尽きた行がある
  let moved = 0;
  for (const r of kept) {
    const now = plain(after.offers.rows.find((x) => x.key === r.key).cards);
    moved += r.cards.length - now.length;
    assert.deepEqual(now, plain(r.cards).filter((id) => !short || now.includes(id)), `${label} ${r.key}：頼める札が残っているのに、札が動いた`);
  }
  assert.equal(moved, short ? 1 : 0, `${label}：移った札の数`);
  return { seen: true, moved: short };
}

// 出演交渉（5月・8月・9月の3回。T-734）の選び方：0 3回とも全部空ける（秋は8行）、1 でたらめ、2 おすすめのまま
function spring(D, state, mode, roll) {
  for (const r of state.booking.rows) {
    if (mode === 0) r.picks = [];
    if (mode === 1) r.picks = r.cards.map((x) => x.singerId).filter(() => roll(3) > 0).slice(0, D.config.booking.rows.find((x) => x.key === r.key).slots.length);
  }
  return state;
}

// 1回の打診を、決まった乱数で歩く（1手ごとに checkOffer・checkStill）。walk：
//   promise 約束の行の、約束の札だけに頼む（約束を果たせる年だけ。ほかの年は wild と同じ）　refuse できるだけ断らせる　wild でたらめ（取り消し・無理な演出も）
// 戻り：最後の state
function walkOffer(D, state, walk, roll, label, seen) {
  const E = D.engine;
  const need = D.config.cast.perTeam * 2;
  let s = state;
  let now = checkOffer(D, s, label);
  const promise = walk === 'promise' && now.keep && now.lacks.reduce((a, x) => a + x.lack, 0) <= now.seats;
  for (let i = 0; i < 100 && s.cast.length < need; i += 1) {
    const at = `${label} ${i}手目`;
    const acts = E.actions(s);
    assert.equal(acts[0].type, 'autoOffer', at);
    const release = acts.filter((a) => a.type === 'releaseBooking');
    let list = acts.filter((a) => a.type === 'offer' || a.type === 'offerFarewellStage');
    if (promise) {
      const rows = E.view(s).offer.rows.filter((r) => r.filledBy === null);
      const demand = rows.filter((r) => r.demand);
      const ids = (demand.length ? demand.flatMap((r) => r.cards.filter((c) => c.demandedBy.length)) : rows.flatMap((r) => r.cards)).map((c) => c.singerId);
      list = list.filter((a) => ids.includes(a.singerId));
    } else if (release.length && roll(6) === 0) list = release;
    assert.ok(list.length, `${at}：頼める札がない`);
    const a = list[roll(list.length)];
    let next = E.apply(s, a).state;
    // refuse：乱数の状態を変えて、断られるまで（12回まで）やり直す
    for (let k = 0; walk === 'refuse' && a.type === 'offer' && next.offers.last.answer === 'accept' && k < 12; k += 1) next = E.apply(Object.assign({}, s, { rng: roll(2 ** 31) }), a).state;
    const before = now;
    now = checkOffer(D, next, `${at} ${JSON.stringify(a)}`);
    const answer = a.type === 'offer' ? next.offers.last.answer : null;
    if (answer && answer !== 'accept') assert.ok(!before.keep || now.keep, `${at}：お断りで、果たせる約束が果たせなくなった`);
    if (answer) seen.answers[answer] += 1;
    for (const [k, n] of Object.entries(checkDeclined(D, s, next, at))) seen.cards[k] = (seen.cards[k] || 0) + n;
    if (now.first) seen.first += now.first;
    if (now.waiting) seen.waiting += now.waiting;
    const still = checkStill(D, s, next, at);
    if (still.seen) seen.still += 1;
    if (still.moved) seen.moved += 1;
    if (now.needed) seen.needed += 1;
    if (now.full && now.lacks.length) seen.demand += 1;
    if (a.type === 'releaseBooking') seen.release += 1;
    seen.steps += 1;
    if (roll(8) === 0) {
      const auto = E.apply(next, { type: 'autoOffer' }).state;
      if (next.cast.length < need) assert.equal(auto.cast.length, need, `${at}：おまかせでそろわない`);
      checkOffer(D, auto, `${at} おまかせ`);
    }
    s = next;
  }
  assert.equal(s.cast.length, need, `${label}：100手でそろわない`);
  if (promise) {
    assert.equal(now.lacks.length, 0, `${label}：約束の札だけに頼んだのに、出演の要求に足りない`);
    seen.promise += 1;
  }
  return s;
}

const AUTUMN_PARTS = [[1, 50], [51, 100], [101, 150], [151, 200]];

// seed の範囲 × years 年：遊んだ年の出演交渉から、契約の組み合わせ（11通りを年ごとに4つずつ順に）× 去年の約束を破られた歌手 0〜6 人 × 春の選び方 × 打診の
// 歩き方で、秋を1回ずつ歩く。みんな決まった乱数で、同じ seed なら同じ歩き
function registerAutumnRows(test, part, years) {
  const [from, to] = AUTUMN_PARTS[part];
  test(`秋の候補 F1〜F4・大事な歌手は札にいる・断られた札は残る・約束の最後の1人は断らない・必ずそろう：seed ${from}〜${to} × ${years}年、契約の組み合わせの全部 × 約束を破られた歌手 × 春の選び方 × 打診の歩き方（企画書16.8）`, () => {
    const D = loadEngine();
    // 見るのは札の決まりと、おまかせで約束が守れるかだけなので、おすすめの最後に比べる見込み（重い）は数えない（約束 → 払える → ★ の順はそのまま）
    D.forecast.lookOf = D.forecast.lookOffer = () => ({ chance: 0 });
    const E = D.engine;
    const combos = contracts(D.config);
    assert.equal(combos.length, 11);
    const seen = { walks: 0, small: 0, steps: 0, still: 0, moved: 0, needed: 0, demand: 0, release: 0, promise: 0, first: 0, waiting: 0, cards: {}, answers: { accept: 0, hold: 0, decline: 0 }, rows: {}, combos: {} };
    for (let seed = from; seed <= to; seed += 1) {
      const roll = lcg(seed);
      let s = E.create({ seed });
      while (s.year < years || s.phase !== 'result') {
        if (s.phase === 'result') {
          s = plain(s);
          if (s.judged.verdict === 'fired') s.judged.verdict = 'warned'; // 更迭の年も続けて見る（play-years.js と同じ）
          s.missStreak = 0;
          s = E.apply(s, { type: 'nextYear' }).state;
          continue;
        }
        const r = E.apply(s, D.sim.decide(s, seed % 2 ? 'balanced' : 'popular'));
        if (r.state.phase === 'booking' && s.phase !== 'booking' && r.state.booking.round === 'booking') { // 5月の回を開いたところから
          for (let k = 0; k < 4; k += 1) {
            const sponsors = combos[((seed - 1) * years * 4 + (s.year - 1) * 4 + k) % combos.length];
            const x = plain(r.state);
            const ids = x.singers.map((y) => y.id);
            x.grudges = Array.from({ length: roll(4) * 2 }, () => ({ singerId: ids.splice(roll(ids.length), 1)[0], year: x.year - 1 }));
            x.choices.sponsors = sponsors.slice();
            x.binds = D.binds.draw(x).filter((b) => sponsors.includes(b.sponsorId));
            Object.assign(x, { booking: null, shown: [] });
            D.booking.open(x, 'booking', true);
            const mode = roll(3);
            let y = spring(D, x, mode, roll);
            while (y.phase !== 'offer') {
              const z = E.apply(y, E.actions(y)[0]).state;
              y = z.phase === 'booking' && y.phase !== 'booking' ? spring(D, plain(z), mode, roll) : z; // 8月・9月の回
            }
            const walk = ['promise', 'refuse', 'wild'][roll(3)];
            const label = `seed ${seed} ${s.year}年目 契約 ${sponsors} 破られた ${x.grudges.length} 春 ${mode} ${walk}`;
            seen.rows[y.offers.rows.length] = (seen.rows[y.offers.rows.length] || 0) + 1;
            seen.combos[sponsors] = (seen.combos[sponsors] || 0) + 1;
            seen.walks += 1;
            if (x.singers.length === D.config.growth.roster.min) seen.small += 1;
            walkOffer(D, y, walk, roll, label, seen);
          }
        }
        s = r.state;
      }
    }
    if (process.env.AUTUMN_LOG) console.log(JSON.stringify(seen));
    assert.equal(seen.walks, (to - from + 1) * years * 4);
    assert.equal(Object.keys(seen.combos).length, 11);
    assert.ok(seen.rows[8] > 0 && seen.rows[2] > 0 && seen.small > 0, '8行の年・2行の年・顔ぶれがいちばん少ない年を見ていない');
    for (const k of ['still', 'needed', 'demand', 'release', 'promise']) assert.ok(seen[k] >= 50, `${k} ${seen[k]}`);
    assert.ok(seen.first >= 200, `大事な歌手 ${seen.first}`);
    assert.ok(seen.cards.stay >= 500 && seen.cards.budget + seen.cards.steal <= seen.cards.declined * 0.005, `断られた札 ${JSON.stringify(seen.cards)}`);
    assert.ok(seen.moved >= 50, `余った札を移した手 ${seen.moved}`);
    assert.ok(seen.answers.hold >= 50 && seen.answers.decline >= 500, JSON.stringify(seen.answers));
  });
}

module.exports = { registerAutumnRows, AUTUMN_PARTS, situation, canKeep, checkOffer, checkStill, contracts, plain, lcg, loadEngine };
