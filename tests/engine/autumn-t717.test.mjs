// 打診の画面の札（T-717。企画書16.8「秋（打診の作り直し）」、docs/api.md 12.9、D-086・D-087）。
// F1〜F4・約束の最後の1人・必ずそろう、の確かめは autumn-rows-1〜4.test.mjs（多くのシードの歩き方）。ここは形・札の順・曲順・おまかせ・ケチ進行を1つずつ見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noBooking } = require('../helpers/engine.js');
const { cardsOf, cardOf, askable, withCard, deal } = require('../helpers/offer.js');
const { AUTUMN_PARTS, situation, canKeep } = require('../helpers/autumn-rows.js');

const plain = (v) => JSON.parse(JSON.stringify(v));
const NEED = 8;

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
// 勝手に起きるもの（ニュース・急な話・トラブル・引退宣言・活動自粛）を止めたエンジン
function quiet(c) {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
  c.trouble.light.prob = 0;
  Object.assign(c.trouble.heavy, { base: 0, min: 0, max: 0, dayCap: 0 });
  c.trouble.suspension.rate = 0;
  c.growth.farewell.announce.rate = 0;
}
const D = engineWith(quiet);
const E = D.engine;
const OPEN = engineWith((c) => (quiet(c), noBooking(c))); // 春を全部空けた年（打診は8行）
const config = structuredClone(D.config);

function step(X, s, a) {
  const r = X.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
  return r;
}
function toPhase(X, s, phase) {
  let x = s;
  for (let i = 0; i < 5000 && x.phase !== phase; i += 1) x = step(X, x, X.actions(x)[0]).state;
  assert.equal(x.phase, phase);
  return x;
}
const start = (X, seed) => plain(toPhase(X, X.create({ seed }), 'offer'));
const singerOf = (s, id) => s.singers.find((x) => x.id === id);
// 返事が answer になる乱数の状態で打診した結果
function ask(X, s, singerId, answer, fee = 'standard') {
  for (let k = 1; k < 5000; k += 1) {
    const r = X.apply(Object.assign({}, s, { rng: k }), { type: 'offer', singerId, fee });
    if (r.events[0].answer === answer) return r.state;
  }
  throw new Error(`${singerId} ${answer}`);
}
const rowsOf = (s) => plain(s.offers.rows);

test('autumn-rows の seed の組は 1〜200 をすき間なく覆う', () => {
  assert.deepEqual(AUTUMN_PARTS, [[1, 50], [51, 100], [101, 150], [151, 200]]);
});

test('行：空いている位置ごとに1つ、曲順の前から。声がけの枠なら枠のキーと見出し、3番目・5番目は pos3・pos5。春を全部空けた年は8行', () => {
  const label = Object.fromEntries(config.booking.slots.map((x) => [x.key, x.label]));
  const all = ['opener1', 'opener2', 'pos3', 'midpoint', 'pos5', 'feature', 'tori', 'ootori'];
  for (let seed = 1; seed <= 12; seed += 1) {
    const s = start(E, seed);
    const v = E.view(s).offer;
    const booked = s.bookings.map((b) => b.slot);
    assert.deepEqual(plain(v.rows.map((r) => r.key)), all.filter((k) => !booked.includes(k)));
    assert.deepEqual(plain(v.rows.map((r) => r.label)), all.filter((k) => !booked.includes(k)).map((k) => ({ pos3: '3番目', pos5: '5番目' })[k] || label[k]));
    for (const r of v.rows) assert.equal(r.note, { pos3: '前半のにぎやかし', pos5: '後半のつなぎ' }[r.key] || config.booking.slots.find((x) => x.key === r.key).note); // D-096 (5)
    assert.deepEqual(plain(v.booked.map((x) => [x.slot, x.singerId])), plain(s.bookings).map((b) => [b.slot, b.singerId]));
    const w = OPEN.engine.view(start(OPEN.engine, seed)).offer;
    assert.deepEqual([plain(w.rows.map((r) => r.key)), plain(w.booked)], [all, []]);
  }
});

test('view.offer の形：キーの並び。札の labels は1〜2つ、値は state から作り直せる。頼めるのは札の歌手だけ（actions）', () => {
  const s = start(E, 3);
  const v = E.view(s).offer;
  assert.deepEqual(Object.keys(v), ['need', 'count', 'eye', 'items', 'fees', 'farewellFee', 'last', 'demands', 'booked', 'rows', 'canProceed', 'blockers']);
  assert.deepEqual(Object.keys(v.rows[0]), ['key', 'label', 'note', 'filledBy', 'demand', 'recommended', 'cards']); // recommended は T-729（forecast-t729.test.mjs）
  assert.deepEqual(Object.keys(v.booked[0]), ['singerId', 'slot', 'release']);
  for (const c of cardsOf({ offer: v })) {
    assert.deepEqual(Object.keys(c), ['singerId', 'reason', 'rating', 'rookie', 'gens', 'reply', 'state', 'refusal', 'farewellStage', 'displaces', 'labels', 'reach', 'demandedBy', 'boost']);
    assert.ok(c.labels.length >= 1 && c.labels.length <= 2);
  }
  const ids = cardsOf({ offer: v }).map((c) => c.singerId);
  const acts = E.actions(s).filter((a) => a.type === 'offer');
  assert.deepEqual([...new Set(acts.map((a) => a.singerId))], ids);
  const other = D.casting.available(s).find((x) => !ids.includes(x.id));
  assert.equal(E.apply(s, { type: 'offer', singerId: other.id, fee: 'standard' }).events[0].type, 'rejected', '札にいない歌手には頼めない');
});

test('ひと言の札の説明：秋は秋の文（offerText）で、「先に決めておけば」と言わない。ほかの札は春と同じ文（T-708）。急上昇は打診のあとも年末まで起きる', () => {
  const surge = config.booking.labels.find((x) => x.key === 'surge');
  assert.deepEqual(config.booking.labels.filter((x) => x.offerText).map((x) => x.key), ['surge']);
  assert.ok(!surge.offerText.includes('先に') && surge.offerText !== surge.text);
  const seen = new Set();
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = start(E, seed);
    for (const c of cardsOf(E.view(s))) {
      for (const l of c.labels) {
        const x = config.booking.labels.find((y) => y.key === l.key);
        assert.equal(l.text, x.offerText || x.text);
        seen.add(l.key);
      }
    }
    const x = s.singers.find((y) => D.booking.hasLabel(y, 'surge'));
    if (x) {
      const spring = D.booking.labelsOf(Object.assign({}, s, { phase: 'booking' }), Object.assign({}, x, { trait: 'soughtAfter' }), 'tori');
      assert.equal(spring.find((l) => l.key === 'surge').text, surge.text);
    }
  }
  assert.ok(seen.has('surge'));
  let late = 0; // 打診のあとの日に起きた急上昇
  for (let seed = 1; seed <= 20 && !late; seed += 1) {
    let s = start(E, seed);
    for (let i = 0; i < 2000 && s.phase !== 'show'; i += 1) {
      const r = E.apply(s, E.actions(s)[0]);
      late += r.events.filter((ev) => ev.type === 'surged').length;
      s = r.state;
    }
  }
  assert.ok(late > 0);
});

test('断られた札はその場に残り、押せない。行に頼める札がなくなったら、次の3人に入れかわる。ほかの行は動かない。保留の札は残ってもう一度頼める', () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    let s = Object.assign(start(E, seed), { binds: [] });
    s = deal(D, s);
    s.money.meeting += 20; // 残りに収まる人を入れる直し（F4）が起きないように
    const [r0, r1] = rowsOf(s);
    assert.equal(r0.cards.length, 3);
    // 保留
    const held = ask(E, s, r0.cards[1], 'hold');
    assert.deepEqual(rowsOf(held), rowsOf(s));
    assert.equal(cardOf(E.view(held), r0.cards[1]).state, 'held');
    assert.ok(E.actions(held).some((a) => a.singerId === r0.cards[1]));
    // 1人目・2人目に断られても、札はその場に残る
    const a = ask(E, s, r0.cards[0], 'decline', 'low');
    const b = ask(E, a, r0.cards[2], 'decline', 'low');
    assert.deepEqual([rowsOf(a), rowsOf(b)], [rowsOf(s), rowsOf(s)]);
    assert.deepEqual(plain(E.view(b).offer.rows[0].cards.map((c) => c.state)), ['declined', 'free', 'declined']);
    assert.ok(!E.actions(b).some((x) => x.singerId === r0.cards[0] || x.singerId === r0.cards[2]));
    // 3人目にも断られたら、次の3人
    const c = ask(E, b, r0.cards[1], 'decline', 'low');
    const [n0, n1] = rowsOf(c);
    assert.ok(n0.cards.length >= 1 && n0.cards.length <= 3 && n0.cards.every((id) => !r0.cards.includes(id)), `seed ${seed}`);
    assert.deepEqual(n1, r1, 'もう1つの行は動かない');
  }
});

test('決まった行：歌手の札と断られた札だけがその場に残り、filledBy と place（行のキー）が付く。ほかの頼める人は控えに戻り、頼めなくなる（次に行が尽きたとき、また出られる）', () => {
  let back = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = Object.assign(start(E, seed), { binds: [] });
    const [r0, r1] = rowsOf(s);
    const a = ask(E, s, r0.cards[0], 'decline', 'low');
    let b = ask(E, a, r0.cards[1], 'accept', 'high');
    assert.deepEqual(rowsOf(b)[0], { key: r0.key, cards: r0.cards.slice(0, 2), filledBy: r0.cards[1], passed: r0.cards }); // passed：決まる前の札（D-096 (4)）
    assert.deepEqual(plain(b.cast.at(-1)).place, r0.key);
    assert.deepEqual(plain(E.view(b).offer.rows[0].cards.map((c) => c.state)), ['declined', 'cast'].concat(rowsOf(b)[1].cards.includes(r0.cards[2]) ? [] : ['passed'])); // 選ばなかった札は、押せないまま残る
    assert.ok(!E.actions(b).some((x) => x.singerId === r0.cards[2]));
    assert.ok(D.casting.available(b).some((x) => x.id === r0.cards[2]));
    for (const id of r1.cards) if (rowsOf(b)[1].cards.includes(id) && D.casting.available(b).some((x) => x.id === id)) b = ask(E, b, id, 'decline', 'low');
    if (rowsOf(b)[1].cards.includes(r0.cards[2])) back += 1;
  }
  assert.ok(back >= 5, `${back}`);
});

test('札を選ぶ順：保留 → 引退を宣言した歌手 → 今年の話題 → 約束に要る歌手 → ほか（人気・勢い・安い人を1枚ずつ。1行に同じ種類を固めないのは「ほか」の中だけ）', () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = start(E, seed);
    Object.assign(s, { binds: [], surged: [] });
    const free = D.casting.available(s);
    const by = (f) => free.slice().sort((a, b) => f(b) - f(a));
    // ふつうの行：人気のいちばん高い人・残りで勢いのいちばん高い人・残りでいちばん安い人（後ろの行から1枚ずつ）
    const plainRows = rowsOf(deal(D, s));
    const top = by((x) => x.popularity).slice(0, 2).map((x) => x.id);
    assert.deepEqual([plainRows[1].cards[0], plainRows[0].cards[0]], top, `seed ${seed}`);
    const rest = free.filter((x) => !top.includes(x.id)).sort((a, b) => b.buzz - a.buzz || b.popularity - a.popularity);
    assert.equal(singerOf(s, plainRows[1].cards[1]).buzz, rest[0].buzz);
    // 人気も勢いもない4人に印を付ける
    const [h, q, u1, u2] = by((x) => -x.popularity - x.buzz).map((x) => x.id);
    s.offers.holds = { [h]: 1 };
    s.retiring = [{ singerId: q, day: s.day - 20, lastStage: false, away: false }];
    s.surged = [u1, u2];
    const rows = rowsOf(deal(D, s));
    assert.deepEqual([rows[1].cards[0], rows[0].cards[0]], [h, q], `seed ${seed}`);
    assert.ok(rows[1].cards.includes(u1) !== rows[1].cards.includes(u2) && rows[0].cards.includes(u1) !== rows[0].cards.includes(u2), '今年の話題は、1行に1人ずつ');
  }
});

test('保留・引退を宣言した歌手・今年の話題は、席（行 × 3枚）に収まるかぎり全員が札に出る。1行に同じ種類が並んでもよい。収まらなければ、大事さの順に出す（企画書16.8「候補の優先順」。回504-1）', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = start(E, seed);
    Object.assign(s, { binds: [], surged: [], retiring: [] });
    s.money.meeting += 20; // F4 が起きないように
    const free = D.casting.available(s).sort((a, b) => a.popularity - b.popularity || a.buzz - b.buzz).map((x) => x.id); // 人気の低い人から
    const seats = s.offers.rows.length * 3;
    const away = (id) => ({ singerId: id, day: s.day - 20, lastStage: false, away: false });
    for (const [q, u] of [[seats, 0], [0, seats], [2, 3], [seats - 1, 3]]) {
      s.retiring = free.slice(0, q).map(away);
      s.surged = free.slice(q, q + u);
      const shown = rowsOf(deal(D, s)).flatMap((r) => r.cards);
      const first = s.retiring.map((x) => x.singerId).filter((id) => free.includes(id));
      for (const id of first) assert.ok(shown.includes(id), `seed ${seed} 引退を宣言した ${id}`);
      assert.equal(s.surged.filter((id) => shown.includes(id)).length, Math.min(s.surged.length, seats - first.length), `seed ${seed} 今年の話題`);
    }
    // 行が決まって控えに戻った大事な歌手は、残りの行の「ほか」の札と入れかわる
    s.retiring = free.slice(0, 4).map(away);
    s.surged = [];
    const x = deal(D, s);
    if (x.offers.rows.length !== 2) continue;
    const [r0, r1] = rowsOf(x);
    const y = ask(E, x, r0.cards.find((id) => free.slice(0, 4).includes(id)), 'accept', 'high');
    assert.deepEqual(rowsOf(y)[1].cards.slice().sort(), free.slice(0, 4).filter((id) => !y.cast.some((c) => c.id === id)).sort(), `seed ${seed}：${r1.cards}`);
  }
});

test('予算の残りに収まる人を入れるときは、まだ頼める札のほうを替え、断られた札は残す（F4。企画書16.8「断られた歌手の札はその場に残して」。回504-1）', () => {
  let seen = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    const s = Object.assign(start(E, seed), { binds: [], surged: [], retiring: [] });
    if (s.offers.rows.length !== 2) continue;
    const [r0] = rowsOf(s);
    const x = ask(E, s, r0.cards[0], 'decline', 'low');
    if (!rowsOf(x)[0].cards.includes(r0.cards[0])) continue;
    // 札の人だけ高くして、控えの1人しか収まらない残りにする
    const shown = rowsOf(x).flatMap((r) => r.cards);
    const y = plain(x);
    for (const q of y.singers) q.fee = shown.includes(q.id) ? 9 : 5;
    const cheap = D.casting.available(y).find((q) => !shown.includes(q.id));
    if (!cheap) continue;
    cheap.fee = 0.1;
    singerOf(y, cheap.id).fee = 0.1;
    y.money.meeting -= D.money.left(y.money) - 1;
    D.cards.settle(y);
    const now = rowsOf(y);
    assert.ok(now.some((r) => r.cards.includes(cheap.id)), `seed ${seed}：収まる人が札にいない`);
    assert.equal(now[0].cards[0], r0.cards[0], `seed ${seed}：断られた札が消えた`);
    seen += 1;
  }
  assert.ok(seen >= 10, `${seen}`);
});

test('約束の行：出演の要求に足りない組の数だけ demand が立ち、当てはまる歌手が2枚・ほかは1枚。札の demandedBy は、まだ足りない要求の会社だけ。足りたら印は消える', () => {
  let seen = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    let s = start(E, seed);
    s.choices.sponsors = ['s4'];
    s.binds = [{ sponsorId: 's4', key: 'castCount', genres: ['enka', 'kayo'], tiers: [], label: '演歌・歌謡曲', value: 1 }];
    const free = D.casting.available(s);
    for (const x of s.singers) x.genre = 'y00';
    // 当てはまる歌手は4人か、ちょうど2人（2人とも約束の行に入る。ほかの行で使わない）
    for (const x of free.slice(0, seed % 2 ? 4 : 2)) singerOf(s, x.id).genre = 'enka';
    s = deal(D, s);
    const v = E.view(s).offer;
    assert.deepEqual(plain(v.demands), [{ sponsorId: 's4', text: '演歌・歌謡曲を1組以上', value: 1, count: 0, lack: 1, ok: true }]);
    assert.equal(v.rows.filter((r) => r.demand).length, 1);
    const row = v.rows.find((r) => r.demand);
    const marks = row.cards.map((c) => c.demandedBy.length);
    assert.ok(marks.filter(Boolean).length >= 2 && marks.filter((x) => !x).length <= 1, JSON.stringify(marks));
    for (const c of cardsOf({ offer: v })) assert.deepEqual(plain(c.demandedBy), singerOf(s, c.singerId).genre === 'enka' ? ['s4'] : []);
    const done = E.view(ask(E, s, row.cards.find((c) => c.demandedBy.length).singerId, 'accept', 'high')).offer;
    assert.ok(done.demands[0].ok && done.demands[0].lack === 0 && done.rows.every((r) => !r.demand) && cardsOf({ offer: done }).every((c) => !c.demandedBy.length));
    // ほかの人で全部埋めると、約束は果たせなくなる（選ぶことはできる）。果たせなければ ok は false で、印も出ない
    const other = row.cards.concat(v.rows.find((r) => !r.demand).cards).find((c) => !c.demandedBy.length);
    if (!other) continue;
    const one = ask(E, s, other.singerId, 'accept', 'high');
    const w = E.view(one).offer;
    assert.ok(w.demands[0].ok && w.rows.filter((r) => r.demand).length === 1, '残りの1行が約束の行になる');
    const last = plain(one);
    last.offers.declined = last.offers.declined.concat(free.filter((x) => singerOf(s, x.id).genre === 'enka').map((x) => x.id));
    const gone = E.view(deal(D, last)).offer;
    assert.ok(!gone.demands[0].ok && gone.rows.every((r) => !r.demand));
    seen += 1;
  }
  assert.ok(seen >= 10);
});

test('約束の最後の1人は断らない（D-087 (3)）：理由の行「スポンサーとの約束のため」、確率 0・保留なし。もう1人いれば、ふつうに断る', () => {
  const s = start(E, 2);
  s.choices.sponsors = ['s4'];
  s.binds = [{ sponsorId: 's4', key: 'castCount', genres: ['enka'], tiers: [], label: '演歌', value: 1 }];
  for (const x of s.singers) Object.assign(x, { genre: 'y00', buzz: 90 });
  const [a, b] = D.casting.available(s).map((x) => x.id);
  singerOf(s, a).genre = 'enka';
  const one = deal(D, s);
  const card = cardOf(E.view(one), a);
  assert.ok(card, '約束の最後の1人は札にいる');
  for (const f of ['low', 'standard', 'high']) {
    assert.deepEqual([card.refusal[f].p, card.refusal[f].pLabel, plain(card.refusal[f].reasons.at(-1)).text], [0, '0%', 'スポンサーとの約束のため']);
    for (let k = 1; k <= 200; k += 1) assert.equal(E.apply(Object.assign({}, one, { rng: k * 7919 }), { type: 'offer', singerId: a, fee: f }).events[0].answer, 'accept');
  }
  singerOf(s, b).genre = 'enka';
  const two = deal(D, s);
  for (const id of [a, b]) assert.ok(cardOf(E.view(two), id).refusal.standard.p > 0);
  const left = ask(E, two, a, 'decline', 'low');
  assert.equal(cardOf(E.view(left), b).refusal.standard.p, 0, '1人に断られたら、もう1人は断らない');
});

test('2社の要求の両方に当てはまる歌手しか残りの枠で果たせないときも、その人たちは断らない（足りない組数の合計が残りの枠より多い年）', () => {
  const s = start(E, 2);
  s.choices.sponsors = ['s3', 's4'];
  s.binds = [
    { sponsorId: 's3', key: 'castCount', genres: [], tiers: ['rookie'], label: '初出場', value: 1 },
    { sponsorId: 's4', key: 'castCount', genres: ['enka'], tiers: [], label: '演歌', value: 2 },
  ];
  for (const x of s.singers) Object.assign(x, { genre: 'y00', appearances: 5 });
  const [a, b, c, d] = D.casting.available(s).map((x) => x.id);
  Object.assign(singerOf(s, a), { genre: 'enka', appearances: 0 }); // 両方
  for (const id of [b, c]) singerOf(s, id).genre = 'enka';
  singerOf(s, d).appearances = 0;
  // 残り2枠で、初出場1組・演歌2組：両方に当てはまる a が抜けると果たせない
  const x = deal(D, s);
  assert.equal(x.offers.rows.length, 2);
  const now = situation(D, x);
  assert.ok(canKeep(now.lacks, now.pool, now.seats));
  assert.equal(cardOf(E.view(x), a).refusal.standard.p, 0);
  assert.ok(E.view(x).offer.demands.every((q) => q.ok));
  assert.ok(D.casting.refusal(x, singerOf(x, b), 'standard').p > 0, 'c がいるので b は断れる');
});

test('最初の曲順：打診の歌手はその行の位置（約束ではないので、動かしても調整費も機嫌もない）。引退を宣言した歌手が大トリを求めたら、そこの声がけした歌手が空いた位置へ', () => {
  let pushes = 0;
  for (let seed = 1; seed <= 24; seed += 1) {
    const s = start(E, seed);
    const o = toPhase(E, s, 'order');
    for (const c of o.cast.filter((x) => x.place)) assert.equal(o.order.indexOf(c.id), ['opener1', 'opener2', 'pos3', 'midpoint', 'pos5', 'feature', 'tori', 'ootori'].indexOf(c.place));
    const free = o.cast.filter((x) => x.place).map((c) => o.order.indexOf(c.id));
    if (free.length >= 2) assert.deepEqual(plain(E.view(step(E, o, { type: 'swap', a: Math.min(...free), b: Math.max(...free) }).state).order.adjust), []);
    // 3番目の行で受けた引退の歌手は大トリへ、大トリにいた声がけの歌手は3番目へ
    const id = D.casting.available(s)[0].id;
    const x = plain(s);
    x.retiring = [{ singerId: id, day: x.day - 20, lastStage: false, away: false }];
    const z = step(E, withCard(D, x, id), { type: 'offerFarewellStage', singerId: id }).state;
    if (E.view(z).offer.demands.some((q) => !q.ok)) continue; // 約束が果たせなくなると、ケチ進行で出場者が入れかわる年がある（T-739 で s1 の要求が3組）
    const y = toPhase(E, z, 'order');
    const pushed = y.bookings.find((b) => b.slot === 'ootori');
    if (!pushed || y.cast.length !== NEED) continue;
    assert.equal(y.order[NEED - 1], id);
    assert.equal(y.order.indexOf(pushed.singerId), D.show.placeIndex(y.cast.find((c) => c.id === id).place, NEED));
    pushes += 1;
  }
  assert.ok(pushes >= 6, String(pushes));
});

test('boost：今年の話題の歌手の札だけに、その行の位置で歌うときの上乗せ（トリ・大トリなら ＋ closing）。春の当たりの上乗せは秋にはない', () => {
  const c = config.show.surged;
  const X = OPEN.engine;
  const s = start(X, 5);
  s.surged = D.casting.available(s).slice(0, 5).map((x) => x.id);
  const v = X.view(deal(OPEN, s)).offer;
  let n = 0;
  for (const r of v.rows) {
    for (const q of r.cards) {
      const on = s.surged.includes(q.singerId);
      assert.equal(q.boost, on ? c.value + (['tori', 'ootori'].includes(r.key) ? c.closing : 0) : null);
      n += on;
    }
  }
  assert.equal(n, 5);
});

test('取り消し：空いた枠の行が曲順の位置に増え、札が入る。乱数は引かない。違約金・見込みは promise-t704・breaks-t707.test.mjs', () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = start(E, seed);
    const b = s.bookings[s.bookings.length - 1];
    const r = step(E, s, { type: 'releaseBooking', singerId: b.singerId }).state;
    assert.equal(r.rng, s.rng);
    assert.equal(r.offers.rows.length, s.offers.rows.length + 1);
    assert.equal(r.offers.rows.at(-1).key, b.slot);
    assert.ok(r.offers.rows.at(-1).cards.length >= 1);
    assert.ok(!cardsOf(E.view(r)).some((c) => c.singerId === b.singerId));
  }
});

test('打診の札は乱数を引かず、同じ state なら同じ札。打診を開くまでは state にない（年の始めの offers の形は前のまま）。打診の途中の state は保存できない', () => {
  for (const seed of [1, 2, 3]) {
    const s0 = E.create({ seed });
    assert.deepEqual(Object.keys(s0.offers), ['declined', 'holds', 'last']);
    const s = start(E, seed);
    assert.deepEqual(rowsOf(deal(D, s)), rowsOf(s));
    assert.deepEqual(plain(JSON.parse(JSON.stringify(s))), s);
    assert.equal(D.save.toRun(s), null);
    assert.equal(D.save.resume(s), null);
    assert.ok(D.save.toRun(s0));
    // 次の年の始めにも残らない
    let y = s;
    while (y.year === s.year) y = step(E, y, E.actions(y)[0]).state.phase === 'ending' ? Object.assign({}, y, { year: -1 }) : step(E, y, E.actions(y)[0]).state;
    if (y.year > 0) assert.deepEqual(Object.keys(y.offers), ['declined', 'holds', 'last']);
  }
});

test('おまかせ：札の歌手だけに頼んでそろう。果たせる出演の要求は、必ず果たす。引退を宣言した歌手には、その人がいないと果たせない要求があるときのほか、ほかに頼める人がいるあいだ頼まない（seed 1〜300）', () => {
  let kept = 0;
  let years = 0;
  for (let seed = 1; seed <= 300; seed += 1) {
    const s = start(E, seed);
    if (seed % 3 === 0) {
      // 頼める歌手のうち4人が引退を宣言している
      s.retiring = D.casting.available(s).slice(0, 4).map((x) => ({ singerId: x.id, day: s.day - 20, lastStage: false, away: false }));
    }
    const x = deal(D, s);
    const now = situation(D, x);
    const others = now.pool.filter((y) => !x.retiring.some((q) => q.singerId === y.id));
    const r = step(E, x, { type: 'autoOffer' });
    assert.equal(r.state.cast.length, NEED);
    const rest = new Set(others.map((y) => y.id)); // ほかに頼める人（返事のたびに減る）
    for (const e of r.events) {
      // 宣言した歌手に頼むのは、ほかに頼める人がいないときか、その人がいないと果たせない約束があるとき（T-739）
      const only = now.lacks.length > 0 && canKeep(now.lacks, now.pool, now.seats) && !canKeep(now.lacks, others, now.seats);
      if (x.retiring.some((q) => q.singerId === e.singerId)) assert.ok(rest.size === 0 || (only && now.lacks.some((q) => q.fits(singerOf(x, e.singerId)))), `seed ${seed}`);
      else if (e.answer !== 'hold') rest.delete(e.singerId);
    }
    if (!now.lacks.length) continue;
    years += 1;
    if (canKeep(now.lacks, now.pool, now.seats)) {
      kept += 1;
      assert.equal(situation(D, r.state).lacks.length, 0, `seed ${seed}：おまかせで約束を破った`);
    }
  }
  assert.ok(kept >= 50, `足りない要求のあった年 ${years}・果たせる年 ${kept}`);
});

test('ほかの場面で選べる歌手も3人まで（企画書16.8）：ケチ進行の「安い歌手に替える」は、替える人も相手も3人まで、相手は1人ずつ。代役の候補も3人まで', () => {
  assert.equal(config.cut.singerOptions, 3);
  assert.equal(config.trouble.substitute.candidates, 3);
  let cuts = 0;
  for (let seed = 1; seed <= 60; seed += 1) {
    const s = plain(toPhase(OPEN.engine, start(OPEN.engine, seed), 'stage'));
    s.money.meeting -= 40;
    const opts = OPEN.money.cutOptions(s).filter((o) => o.kind === 'singer');
    for (const k of ['from', 'to']) {
      const ids = opts.map((o) => o.ref[k]);
      assert.ok(ids.length <= 3 && new Set(ids).size === ids.length);
    }
    if (opts.length) cuts += 1;
    s.trouble = { singerId: s.cast[0].id, team: null, kind: config.trouble.kinds.heavy[0].key };
    assert.ok(OPEN.trouble.candidates(s).length <= 3);
  }
  assert.ok(cuts >= 20, `足場：替えられる年 ${cuts}`);
});
