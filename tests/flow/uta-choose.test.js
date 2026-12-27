'use strict';
// 根拠を見て選べる出演交渉のうち、4回に分けたあと（企画書16.12・D-093）も生きている決まり（持ち主：qa。T-733 の分を T-740 で移した）。
// 企画書16.10（D-090）の「札の値段」「届く世代の7つの升」、docs/decisions.md D-091 (e1)（札の予想はほかの札で動かない）、16.12「理由の行だけ色が付く」の
// もとになる view、16.8 の秋のおまかせと約束、H-079 (3)（本番の平均）。作戦のボタン・上の板の確かめは、16.12 でなくなった（見込みの出る場面と世代は
// uta-seasons.test.js、見込みと届いた割合は uta-forecast.test.js、10月のおすすめは uta-seasons.test.js の D-096）。
// 読むのは view・board・actions・events と、歌手の素の数（届き方 reach）。config は数（世代の線）を読むだけ。

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./uta-m7-driver.js');
const P = require('./uta-pick-driver.js');

const { D, plain, r1, EPS, byType, load, scaffold, apply, stepAction, reach } = M;

const CAST = 8;
const COMBOS = [[], ['s1', 's2'], ['s1', 's3'], ['s1', 's4'], ['s2', 's3'], ['s2', 's4'], ['s3', 's4']];

const singerIn = (s, id) => s.singers.find((q) => q.id === id);
// 札の7つの升：届き方が show.fatigue.strongAt 以上 'strong'、forecast.some 以上 'some'、ほかは 'none'（docs/api.md 12.11「世代の升」）
function cellsOf(Dopa, reachList) {
  const strong = Dopa.config.show.fatigue.strongAt;
  const some = Dopa.config.forecast.some;
  return reachList.map((v) => (v >= strong ? 'strong' : v >= some ? 'some' : 'none'));
}
// 札の「世代」の行：強く届く世代の端（なければ null。docs/api.md 12.12）
function spanOf(Dopa, reachList) {
  const labels = Dopa.config.generations.map((g) => String(g.key).replace('g', ''));
  const at = reachList.map((v, i) => (v >= Dopa.config.show.fatigue.strongAt ? i : -1)).filter((i) => i >= 0);
  return at.length ? { from: labels[at[0]], to: labels[at[at.length - 1]] } : null;
}

// スポンサー営業で契約を want にそろえながら、主ボタン（打診はおまかせ）で phase まで進める
function go(E, state, phase, want) {
  let s = state;
  for (let n = 0; s.phase !== phase; n += 1) {
    assert.ok(n <= D.STEP_CAP, `${phase} に着かない（今 ${s.phase}）`);
    if (s.phase === 'sponsor' && want) {
      for (const picked of [true, false]) {
        for (const o of E.view(s).sponsor.options) if (!!o.picked === picked && want.includes(o.id) !== picked) s = apply(E, s, { type: 'toggleSponsor', sponsor: o.id }).state;
      }
    }
    s = apply(E, s, stepAction(E, s)).state;
  }
  return s;
}

// でたらめに札を押す（どの札も 3 回に 1 回くらい）
function scramble(E, s, rnd) {
  let t = s;
  for (const c of P.bookingCards(E, t)) if (rnd() < 0.35) t = P.toggle(E, t, c.singerId);
  return t;
}

// 秋の asks（頼める札から、行ごとに半分の確率で1人）
function randomAsks(E, s, rnd) {
  const out = [];
  for (const row of plain(E.view(s).offer.rows)) {
    const able = row.cards.filter((c) => c.state === 'free' || c.state === 'held');
    if (!row.filledBy && able.length && rnd() < 0.5) out.push({ type: 'offer', singerId: able[Math.floor(rnd() * able.length)].singerId, fee: 'standard' });
  }
  return out;
}

test('16.10・16.12 出演交渉の札の値段は声がけ料と残りの合計で、閉じると予算の行がその2つの額になる。世代の7つの升と「○〜○代」は、歌手の素の届き方と同じ（3回とも）', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing);
  const { E, Dopa } = x;
  const seen = { cards: 0, strong: 0, some: 0, none: 0, paid: 0, span: 0, nospan: 0 };
  for (let seed = 1; seed <= 40; seed += 1) {
    const want = COMBOS[seed % COMBOS.length];
    let s = E.create({ seed });
    for (let year = 1; year <= 2; year += 1) {
      const where = `seed ${seed} ${year}年目`;
      s = go(E, s, 'booking', want);
      s = P.toOffer(E, s, {
        pick: (t) => {
          const v = E.view(t);
          for (const c of P.bookingCards(E, t)) {
            const reachList = singerIn(t, c.singerId).reach;
            assert.equal(c.cost, r1(c.deposit + c.rest), `${where} ${c.singerId}：値段が声がけ料と残りの合計でない`);
            assert.deepEqual(plain(c.reach), plain(cellsOf(Dopa, reachList)), `${where} ${c.singerId}：届く世代の升`);
            const span = spanOf(Dopa, reachList);
            assert.deepEqual(plain(c.gens), span, `${where} ${c.singerId}：世代の行`);
            seen[span ? 'span' : 'nospan'] += 1;
            seen.cards += 1;
            for (const k of c.reach) seen[k] += 1;
          }
          // 実際のお金と同じ：閉じると「声がけ料」と「出演料の残り」の行が足り、残りは札の値段の合計だけ減る
          const picked = P.bookingCards(E, t).filter((c) => c.picked);
          const total = picked.reduce((a, c) => a + c.cost, 0);
          assert.ok(Math.abs(v.budget.left - total - v.booking.leftAfter) < EPS, `${where}：いまのまま決めたときの残り ${v.booking.leftAfter}（${v.budget.left} − ${total}）`);
          const lines = plain(E.view(P.closeBooking(E, t).state).budget.lines);
          for (const c of picked) {
            const mine = lines.filter((l) => l.singerId === c.singerId);
            const value = (key) => -mine.filter((l) => l.key === key).reduce((a, l) => a + l.value, 0);
            assert.ok(Math.abs(value('booking') - c.deposit) < EPS && Math.abs(value('bookingRest') - c.rest) < EPS, `${where} ${c.singerId}：予算の行 ${JSON.stringify(mine)}（札 ${c.deposit}+${c.rest}）`);
            seen.paid += 1;
          }
          return t;
        },
      }).state;
      s = go(E, s, 'result', want);
      if (!E.actions(s).some((a) => a.type === 'nextYear')) break;
      s = apply(E, s, { type: 'nextYear' }).state;
    }
  }
  assert.ok(seen.cards >= 1000 && seen.strong >= 1000 && seen.some >= 300 && seen.none >= 3000 && seen.paid >= 400 && seen.span >= 800, JSON.stringify(seen));
});

test('16.10・16.12 打診の札の世代も、素の届き方と同じ。予想と理由があり、当たりの数はない。返事の％は断られる確率の残り', () => {
  const x = load(scaffold.keepGoing);
  const { E, Dopa } = x;
  const seen = { cards: 0 };
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = go(E, E.create({ seed }), 'offer', COMBOS[seed % COMBOS.length]);
    for (const c of P.offerCards(E, s)) {
      const reachList = singerIn(s, c.singerId).reach;
      assert.deepEqual(plain(c.reach), plain(cellsOf(Dopa, reachList)), `seed ${seed} ${c.singerId}：届く世代の升`);
      assert.deepEqual(plain(c.gens), spanOf(Dopa, reachList), `seed ${seed} ${c.singerId}：世代の行`);
      if (c.state !== 'free' && c.state !== 'held') continue;
      assert.ok(c.rating > 0 && c.reason && c.reason.text, `seed ${seed} ${c.singerId}：予想と理由`);
      assert.equal(c.prob, undefined, `seed ${seed}：打診の札に当たりの確率`);
      assert.ok(Number.isInteger(c.reply) && Math.abs(c.reply - (1 - c.refusal.standard.p) * 100) <= 0.5 + 1e-6, `seed ${seed} ${c.singerId}：返事 ${c.reply}%（断る確率 ${c.refusal.standard.p}）`);
      seen.cards += 1;
    }
  }
  assert.ok(seen.cards >= 250, JSON.stringify(seen));
});

test('D-091 (e1) 札の予想と理由は、回を開いたときに決まり、ほかの札をどう押しても動かない（3回とも）', () => {
  const x = load(scaffold.quiet, scaffold.keepGoing);
  const { E } = x;
  const seen = { toggles: 0 };
  const shown = (s) => P.bookingCards(E, s).map((c) => [c.singerId, c.rating, c.prob, c.value, c.reason]);
  for (let seed = 1; seed <= 25; seed += 1) {
    P.toOffer(E, go(E, E.create({ seed }), 'booking', COMBOS[seed % COMBOS.length]), {
      pick: (s) => {
        const first = shown(s);
        const rnd = D.mulberry32(seed * 7 + first.length);
        let t = s;
        for (let k = 0; k < 4; k += 1) {
          t = scramble(E, t, rnd);
          assert.deepEqual(shown(t), first, `seed ${seed}：押したら札の予想・理由が動いた`);
          seen.toggles += 1;
        }
        return s;
      },
    });
  }
  assert.ok(seen.toggles === 25 * 3 * 4, JSON.stringify(seen));
});

test('16.10 見込みを数えても遊びは変わらない：board を呼ぶプレイと呼ばないプレイが、1歩ごとの state と出来事まで一字も同じ。同じ state なら同じ答えで、state は動かない', () => {
  const quiet = load(scaffold.keepGoing);
  const calls = load(scaffold.keepGoing);
  const seen = { steps: 0, booking: 0, offer: 0, nulls: 0 };
  for (let seed = 1; seed <= 12; seed += 1) {
    const rnd = D.mulberry32(seed * 97);
    let a = quiet.E.create({ seed });
    let b = calls.E.create({ seed });
    for (let n = 0; a.year <= 3; n += 1) {
      assert.ok(n < D.STEP_CAP * 4, `seed ${seed}：終わらない`);
      const acts = quiet.E.actions(a);
      if (!acts.length) break;
      // 呼ぶ側だけ：見込みを2回（打診は asks つきも）
      const frozen = JSON.stringify(b);
      const asks = b.phase === 'offer' ? randomAsks(calls.E, b, D.mulberry32(seed * 1000 + n)) : undefined;
      const one = calls.E.board(b, asks);
      if (asks) calls.E.board(b, []);
      const two = calls.E.board(b, asks);
      assert.deepEqual(plain(two), plain(one), `seed ${seed} ${b.phase}：同じ state で答えが違う`);
      assert.equal(JSON.stringify(b), frozen, `seed ${seed} ${b.phase}：board が state を書き換えた`);
      if (one === null) seen.nulls += 1;
      else seen[b.phase === 'offer' ? 'offer' : 'booking'] += 1;
      const act = D.pickAction(acts, rnd, { forward: 4, retire: 0.001, other: 1 });
      const ra = quiet.E.apply(a, act);
      const rb = calls.E.apply(b, act);
      assert.equal(JSON.stringify(rb.events), JSON.stringify(ra.events), `seed ${seed} ${a.phase} ${act.type}：出来事が違う`);
      a = ra.state;
      b = rb.state;
      assert.equal(JSON.stringify(b), JSON.stringify(a), `seed ${seed} ${act.type} のあと：state が違う`);
      seen.steps += 1;
    }
  }
  assert.ok(seen.steps >= 1500 && seen.booking >= 100 && seen.offer >= 60 && seen.nulls >= 1000, JSON.stringify(seen));
});

// pool の歌手を seats 人まで選んで、足りない組数を全部埋められるか
function canFill(lacks, pool, seats) {
  const matches = (bind, q) => (!bind.genres.length || bind.genres.includes(q.genre)) && (!bind.tiers.length || bind.tiers.includes(q.tier));
  let at = new Set([`${lacks.map((l) => l.lack).join()}|${seats}`]);
  for (const q of pool) {
    const hit = lacks.map((l) => (matches(l.bind, q) ? 1 : 0));
    if (!hit.includes(1)) continue;
    for (const key of [...at]) {
      const [l, n] = key.split('|');
      if (Number(n) === 0) continue;
      at.add(`${l.split(',').map((v, i) => Math.max(0, Number(v) - hit[i])).join()}|${Number(n) - 1}`);
    }
  }
  return [...at].some((key) => key.split('|')[0].split(',').every((v) => Number(v) === 0));
}

test('16.8・16.12 10月のおまかせは出演の約束を破らない：打診を開いたとき札の中で果たせる約束は、おまかせのあと足りない数が 0 で、8組そろい、発表でも出演の約束で降りる会社がない（出演交渉の3回はでたらめに選ぶ）', () => {
  const x = load(scaffold.keepGoing);
  const { E } = x;
  const seen = { opens: 0, lacking: 0, done: 0 };
  for (let seed = 1; seed <= 250; seed += 1) {
    const want = COMBOS[seed % COMBOS.length];
    const rnd = D.mulberry32(seed * 3 + 1);
    // 3回ともでたらめに選ぶ（約束の歌手を選ばない年を作る。3回に1回は全部空ける）
    const s = P.toOffer(E, go(E, E.create({ seed }), 'booking', want), { pick: (t) => (seed % 3 === 0 ? P.clearPicks(E, t) : scramble(E, t, rnd)) }).state;
    const v = E.view(s);
    const demands = plain(v.offer.demands);
    const binds = plain(v.policy.binds).filter((b) => b.key === 'castCount');
    if (!demands.length) continue;
    const lacks = demands.filter((d) => d.lack > 0).map((d) => ({ lack: d.lack, bind: binds.find((b) => b.sponsorId === d.sponsorId) }));
    const rows = plain(v.offer.rows).filter((r) => !r.filledBy).map((r) => r.cards.filter((c) => c.state === 'free' || c.state === 'held'));
    const singers = new Map(plain(v.singers).map((q) => [q.id, q]));
    if (!canFill(lacks, rows.flat().map((c) => singers.get(c.singerId)), rows.length)) continue;
    seen.opens += 1;
    if (lacks.length) seen.lacking += 1;
    const full = apply(E, s, { type: 'autoOffer' }).state;
    assert.equal(E.view(full).offer.count, CAST, `seed ${seed}：おまかせでそろわない`);
    assert.deepEqual(plain(E.view(full).offer.demands).filter((d) => d.lack > 0), [], `seed ${seed}：果たせる約束が足りないまま`);
    let t = full;
    for (let n = 0; t.phase !== 'order'; n += 1) {
      assert.ok(n <= D.STEP_CAP, `seed ${seed}：曲順に着かない（${t.phase}）`);
      // ここで見るのは10月のおまかせ。ケチ進行（不祥事で協賛が減った年など）では「安い歌手に替える」を選ばない（歌手を替えれば約束が足りなくなりうる）
      const cut = t.phase === 'cut' && E.view(t).cut.options.find((o) => o.kind !== 'singer');
      const r = apply(E, t, cut ? { type: 'cut', id: cut.id } : stepAction(E, t));
      for (const e of byType(r.events, 'sponsorBroken')) assert.notEqual(e.bindKey, 'castCount', `seed ${seed} ${t.phase}：おまかせのまま進めて出演の約束で降りた`);
      t = r.state;
    }
    seen.done += 1;
  }
  assert.ok(seen.opens >= 120 && seen.lacking >= 60 && seen.done === seen.opens, JSON.stringify(seen));
});

test('16.10・H-079 (3) 本番の「平均」：1組終わるごとに、それまでの本番の数字の平均になり、最後の組のあとは結果の平均と同じ。歌う前は出さない', () => {
  const { E } = load();
  let acts = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    let s = reach(E, E.create({ seed }), 'show');
    assert.equal(E.view(s).show.avg, null, `seed ${seed}`);
    const points = [];
    while (E.actions(s).some((a) => a.type === 'perform')) {
      const r = apply(E, s, { type: 'perform' });
      const e = byType(r.events, 'performed')[0];
      points.push(...e.curve.map((p) => p.us));
      const mean = points.reduce((a, v) => a + v, 0) / points.length;
      assert.ok(Math.abs(e.avgAfter - mean) <= 0.05 + 1e-6, `seed ${seed}：${e.avgAfter}（点の平均 ${mean}）`);
      s = r.state;
      assert.equal(E.view(s).show.avg, e.avgAfter, `seed ${seed}`);
      acts += 1;
    }
    s = reach(E, s, 'result');
    assert.equal(E.view(s).result.avgRating, r1(points.reduce((a, v) => a + v, 0) / points.length), `seed ${seed}：結果の平均`);
  }
  assert.ok(acts >= 150);
});
