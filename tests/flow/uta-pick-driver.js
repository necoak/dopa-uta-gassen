'use strict';
// 企画書16.8「歌手選びは1枠3人まで」の通しテストが使う道具（持ち主：qa。M7 の回506a）。テストではない。
// 読むのは view と events。することは、遊ぶ人が画面でできる操作（札を押す toggleCandidate・回して閉じる proceed）だけ（足場で札を差し替えない）。

const assert = require('node:assert/strict');

const rejected = (r) => r.events.length === 1 && r.events[0].type === 'rejected';

function apply(Eng, state, action) {
  const r = Eng.apply(state, action);
  assert.ok(!rejected(r), `${state.phase} の ${action.type} が断られた（${r.events[0] && r.events[0].reason}）`);
  return r;
}

// 出演交渉の札の全部（行・札の並び）。row は行のキー、take はその行で選べる数
// （view はテストの外の世界の値なので、素の値に写してから比べる）
const plain = (v) => JSON.parse(JSON.stringify(v));
const bookingCards = (Eng, s) => plain(Eng.view(s).booking.rows).flatMap((r) => r.cards.map((c) => Object.assign({ row: r.key, take: r.take }, c)));
const bookingCard = (Eng, s, id) => bookingCards(Eng, s).find((c) => c.singerId === id);
const pickedIds = (Eng, s) => bookingCards(Eng, s).filter((c) => c.picked).map((c) => c.singerId);

const toggle = (Eng, s, id) => apply(Eng, s, { type: 'toggleCandidate', singerId: id }).state;

// 全部の札を空ける（9月に探す）
const clearPicks = (Eng, s) => pickedIds(Eng, s).reduce((t, id) => toggle(Eng, t, id), s);

// ids（どれも札にいること）だけを選んだ state
function choose(Eng, s, ids) {
  const t = ids.reduce((u, id) => toggle(Eng, u, id), clearPicks(Eng, s));
  assert.deepEqual(pickedIds(Eng, t).slice().sort(), ids.slice().sort(), '選んだとおりの札にならない');
  return t;
}

// 本命・対抗・大穴の列でまとめて選んだのと同じ形を、札を押す操作だけで作る（まとめて選ぶ操作は、企画書16.12 でなくなった）。いま開いている回の行だけ。
// 決まりは 16.8 のまま：選んでいる指名の歌手は残し、残りの席はその段の札から（2人選ぶ行の2人目と、その段がない行は、左の段から近い順、なければ右の段）。
// 行の札の並びは、左から本命・対抗・大穴
const COLUMNS = ['favorite', 'rival', 'longshot'];
function pickColumn(Eng, s, tier) {
  const at = COLUMNS.indexOf(tier);
  assert.ok(at >= 0, `知らない段 ${tier}`);
  let t = s;
  for (const row of plain(Eng.view(s).booking.rows)) {
    const picked = row.cards.filter((c) => c.picked).map((c) => c.singerId);
    const keep = row.cards.filter((c) => c.picked && c.pact).map((c) => c.singerId); // 指名の歌手（札の pact。docs/api.md 12.12）
    const ids = row.cards.map((c) => c.singerId);
    const prefer = ids.slice(0, at + 1).reverse().concat(ids.slice(at + 1)).filter((id) => !keep.includes(id));
    const want = keep.concat(prefer.slice(0, row.take - keep.length));
    for (const id of picked) if (!want.includes(id)) t = toggle(Eng, t, id);
    for (const id of want) if (!bookingCard(Eng, t, id).picked) t = toggle(Eng, t, id);
    assert.deepEqual(row.cards.map((c) => c.singerId).filter((id) => bookingCard(Eng, t, id).picked).sort(), want.slice().sort(), `${row.key}：列の形にならない`);
  }
  return t;
}

// 行ごとに、compare の順で先のほうから、選べる数だけ選ぶ
function pickBest(Eng, s, compare) {
  const ids = plain(Eng.view(s).booking.rows).flatMap((r) => r.cards.sort(compare).slice(0, r.take).map((c) => c.singerId));
  return choose(Eng, s, ids);
}

// 出演交渉を閉じる：選んだ歌手がいれば「回す」と「次へ」の2回、いなければ1回の proceed。戻り：{ state, events（全部）, steps }
function closeBooking(Eng, s) {
  assert.equal(s.phase, 'booking', '出演交渉でない');
  let t = s;
  const events = [];
  let steps = 0;
  while (t.phase === 'booking') {
    assert.ok(steps < 2, '出演交渉が2回の proceed で閉じない');
    const r = apply(Eng, t, { type: 'proceed' });
    events.push(...r.events);
    t = r.state;
    steps += 1;
  }
  return { state: t, events, steps };
}

// 出演交渉の3回（5月・8月・9月。企画書16.12）を通って打診まで。出演交渉を開くたびに pick(state, round) が返す state で閉じる（pick がなければおすすめのまま）。
// ほかの画面は先頭の操作（主ボタン）。onStep(before, action, result)。戻り：{ state（打診）, events（全部）, rounds: [回のキー] }
function toOffer(Eng, s0, opts) {
  const o = opts || {};
  let s = s0;
  const events = [];
  const rounds = [];
  const step = (action) => {
    const r = apply(Eng, s, action);
    events.push(...r.events);
    if (o.onStep) o.onStep(s, action, r);
    s = r.state;
  };
  for (let n = 0; s.phase !== 'offer'; n += 1) {
    assert.ok(n < 3000, `打診に着かない（今 ${s.phase}）`);
    if (s.phase === 'booking' && s.booking.stage === 'pick') {
      rounds.push(s.booking.round);
      if (o.pick) s = o.pick(s, s.booking.round);
    }
    const acts = Eng.actions(s);
    assert.ok(acts.length > 0, `操作がなくなった（${s.phase}）`);
    step(acts[0]);
  }
  return { state: s, events, rounds };
}

// 枠の曲順の位置（企画書16.7：はじめの2組＝1・2番目、中締め＝4番目、イベント枠＝6番目、トリ＝7番目、大トリ＝8番目）
const SLOT_INDEX = { opener1: 1, opener2: 2, midpoint: 4, feature: 6, tori: 7, ootori: 8 };
// いまの回で選んでいる札を、枠ごとに（view の札の slot。view.booking.slots は 16.12 でなくなった＝docs/api.md 12.12「消すもの」）
const pickedSlots = (Eng, s) => bookingCards(Eng, s).filter((c) => c.picked).map((c) => ({ key: c.slot, index: SLOT_INDEX[c.slot], singerId: c.singerId, deposit: c.deposit, rest: c.rest }));

// 当たりの数が違う2つのエンジンに同じ操作を出す。10月のおまかせは、おすすめが見込みで決まる（当たりの数が違うと別の歌手を選びうる）ので、
// 片方でおまかせをして、頼んだ順と提示をそのままもう片方に出す（返事の乱数は同じ順に引かれる）。
// おまかせは押したときのおすすめの人にそのまま頼む（先の人が受けて札が入れかわっても。T-739 の不具合A の直し）ので、後の人がもう札にいない年は、
// 1つずつの打診に写せない。そういう年は、もう片方でもおまかせを押し、同じ人に同じ順で頼んで同じ返事になったことを確かめて、2つの流れをそろえる
// （違えば落とす）。写せた数と写せなかった数は mirrored に数える。戻り：[a, b]
const mirrored = { written: 0, pressed: 0 };
const asksOf = (events) => plain(events.filter((e) => e.type === 'offered').map((e) => [e.singerId, e.fee, e.amount, e.answer, !!e.farewellStage]));
function mirror(on, off, a, b, action) {
  const r = apply(on, a, action);
  if (action.type !== 'autoOffer') return [r.state, apply(off, b, action).state];
  let t = b;
  for (const e of r.events) {
    if (e.type !== 'offered') continue;
    const q = off.apply(t, e.farewellStage ? { type: 'offerFarewellStage', singerId: e.singerId } : { type: 'offer', singerId: e.singerId, fee: e.fee });
    if (rejected(q)) {
      const auto = apply(off, b, action);
      assert.deepEqual(asksOf(auto.events), asksOf(r.events), '2つの流れのおまかせが、違う人に頼んだか、違う返事になった');
      mirrored.pressed += 1;
      return [r.state, auto.state];
    }
    t = q.state;
  }
  mirrored.written += 1;
  return [r.state, t];
}

// 打診の札の全部（行・札の並び）
const offerCards = (Eng, s) => plain(Eng.view(s).offer.rows).flatMap((r) => r.cards.map((c) => Object.assign({ row: r.key }, c)));
const offerCard = (Eng, s, id) => offerCards(Eng, s).find((c) => c.singerId === id);
// 打診の画面で「いま声がけを取り消したら」（声がけ済みの顔を押したシート）
const releaseOf = (Eng, s, id) => {
  const b = plain(Eng.view(s).offer.booked).find((x) => x.singerId === id);
  return b ? b.release : undefined;
};

module.exports = { rejected, plain, apply, bookingCards, bookingCard, pickedIds, toggle, clearPicks, choose, pickColumn, pickBest, closeBooking, toOffer, SLOT_INDEX, pickedSlots, mirror, mirrored, offerCards, offerCard, releaseOf };
