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

// 打診の札の全部（行・札の並び）
const offerCards = (Eng, s) => plain(Eng.view(s).offer.rows).flatMap((r) => r.cards.map((c) => Object.assign({ row: r.key }, c)));
const offerCard = (Eng, s, id) => offerCards(Eng, s).find((c) => c.singerId === id);
// 打診の画面で「いま声がけを取り消したら」（声がけ済みの顔を押したシート）
const releaseOf = (Eng, s, id) => {
  const b = plain(Eng.view(s).offer.booked).find((x) => x.singerId === id);
  return b ? b.release : undefined;
};

module.exports = { rejected, plain, apply, bookingCards, bookingCard, pickedIds, toggle, clearPicks, choose, pickBest, closeBooking, offerCards, offerCard, releaseOf };
