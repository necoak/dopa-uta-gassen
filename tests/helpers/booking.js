'use strict';
// 出演交渉（phase booking。企画書16.8・16.12。T-716・T-734：5月・8月・9月の3回）で、足場の声がけを選ぶ道具。1回の画面の道具（draftOf・unpick・pickAt・moveTo・closeBooking）と、
// 3回をまたぐ道具（toRound・bookYear）。
// 候補は枠ごとに3人までなので、だれをどの枠に声がけしたかを足場にするテストは、pickAt で札を組み替えてから、ふつうの操作（toggleCandidate）で選ぶ。
// 候補の決まりそのもの（R1〜R5）は rounds.js、選び方は candidates-t716.test.mjs が見る。

const assert = require('node:assert/strict');

const plain = (v) => JSON.parse(JSON.stringify(v));
const ROWS = { openers: ['opener1', 'opener2'], midpoint: ['midpoint'], feature: ['feature'], tori: ['tori'], ootori: ['ootori'] };
const TIERS = ['favorite', 'rival', 'longshot'];

function toggle(E, s, singerId) {
  const r = E.apply(s, { type: 'toggleCandidate', singerId });
  assert.notEqual(r.events[0].type, 'rejected', `toggleCandidate ${singerId}`);
  return r.state;
}

// いま選んでいる歌手：{ 枠のキー: singerId }
function draftOf(E, s) {
  const cards = E.view(s).booking.rows.flatMap((r) => r.cards.filter((c) => c.picked));
  return Object.fromEntries(Object.values(ROWS).flat().flatMap((k) => cards.filter((c) => c.slot === k).map((c) => [k, c.singerId])));
}

// 選んでいる歌手を1人外す操作（全部外れていれば undefined）。歩く途中の decide に使う
function dropOne(s) {
  const singerId = s.booking.rows.flatMap((r) => r.picks)[0];
  return singerId && { type: 'toggleCandidate', singerId };
}

// ids（省けば全員）の声がけを外す
function unpick(E, s, ids) {
  return (ids || Object.values(draftOf(E, s))).reduce((x, id) => toggle(E, x, id), s);
}

// picks（{ 枠のキー: singerId }。この回の枠だけ）だけを選んだ state。札にいない歌手は、その行の札に入れてから選ぶ（ほかの行にいれば、そこから移す）。
// はじめの2組は、2人いれば人気の低いほうが opener1、1人なら opener1（docs/api.md 12.9）
function pickAt(E, state, picks) {
  const s = plain(state);
  const at = (id) => s.singers.findIndex((x) => x.id === id);
  const wanted = Object.values(picks).filter(Boolean);
  for (const r of s.booking.rows) {
    const mine = ROWS[r.key].map((k) => picks[k]).filter(Boolean);
    const ids = mine.concat(r.cards.map((x) => x.singerId).filter((id) => !wanted.includes(id))).slice(0, TIERS.length);
    ids.sort((a, b) => s.singers[at(b)].popularity - s.singers[at(a)].popularity || at(a) - at(b));
    r.cards = ids.map((singerId, i) => Object.assign({}, r.cards.find((x) => x.singerId === singerId) || Object.assign({}, r.cards[0], { needed: false, star: false }), { singerId, tier: TIERS[i] }));
    r.picks = [];
  }
  // 8月：夏フェスの順位は札の3人のもの（企画書16.12）。入れ替わった人は、いなくなった人の順位に入る
  const cards = s.booking.rows.flatMap((r) => r.cards.map((x) => x.singerId));
  if (s.booking.round === 'summer') {
    const extra = cards.filter((id) => !s.season.fest.some((x) => x.singerId === id));
    for (const x of s.season.fest) if (!cards.includes(x.singerId)) x.singerId = extra.shift();
    s.season.fest = s.season.fest.filter((x) => x.singerId);
  }
  return wanted.reduce((x, id) => toggle(E, x, id), s);
}

// いまの選び方のまま、singerId だけを slot へ（そこにいた歌手は外れる）
function moveTo(E, state, slot, singerId) {
  const picks = Object.fromEntries(Object.entries(draftOf(E, state)).filter(([, id]) => id !== singerId));
  return pickAt(E, state, Object.assign(picks, { [slot]: singerId }));
}

// 段（favorite・rival・longshot）の札を、全部の行で選んだ state（T-729 で、まとめて選ぶ操作が段から作戦に替わったので、段ごとの札を足場にするテストのために
// 札を1枚ずつ押す）：その段がない行と、2人選ぶ行の2人目は、人気の高いほうの近い段、なければ低いほう。選んでいる指名の歌手は残す
function pickColumn(E, state, tier) {
  let s = state;
  for (const r of E.view(state).booking.rows) {
    const at = TIERS.indexOf(tier);
    const keep = r.cards.filter((c) => c.picked && c.pact).map((c) => c.singerId);
    const ids = r.cards.map((c) => c.singerId);
    const near = ids.slice(0, at + 1).reverse().concat(ids.slice(at + 1)).filter((id) => !keep.includes(id));
    const want = keep.concat(near.slice(0, r.take - keep.length));
    for (const c of r.cards) if (c.picked && !want.includes(c.singerId)) s = toggle(E, s, c.singerId);
    for (const id of want) if (!r.cards.find((c) => c.singerId === id).picked) s = toggle(E, s, id);
  }
  return s;
}

// 出演交渉を閉じる：回して（1回目の proceed。だれも選んでいなければ回らずに閉じる）、閉じる（2回目）。閉じた操作の apply の戻り { state, events } を返す
function closeBooking(E, state) {
  let r = { state, events: [] };
  for (let i = 0; i < 2 && r.state.phase === 'booking'; i += 1) r = E.apply(r.state, { type: 'proceed' });
  assert.equal(r.events[0].type, 'bookingClosed');
  return r;
}

// 今年の回 key（'booking'・'summer'・'trend'）の出演交渉を開いたところまで進む。pick(state, actions) は歩き方（省けば actions の先頭）。来ないまま年が終わったら null
function toRound(E, state, key, pick = (s, acts) => acts[0]) {
  let s = state;
  while (!(s.phase === 'booking' && s.booking.round === key && s.booking.stage === 'pick')) {
    if (s.phase === 'result' || s.phase === 'ending') return null;
    const r = E.apply(s, pick(s, E.actions(s)));
    assert.notEqual(r.events[0] && r.events[0].type, 'rejected', s.phase);
    s = r.state;
  }
  return s;
}

// 足場の数（お金・縛りなど）を書き換えたあと、いまの回を開き直した state（候補・おすすめを決め直す。この回の札は、まだ出ていなかったことにする）
function reopen(D, state) {
  const s = plain(state);
  const { round, rows } = s.booking;
  const now = rows.flatMap((r) => r.cards.map((c) => c.singerId));
  s.shown = s.shown.filter((id) => !now.includes(id));
  D.booking.open(s, round, true);
  return s;
}

const ROUND_KEYS = ['booking', 'summer', 'trend'];
const slotsIn = (s) => s.booking.rows.flatMap((r) => ROWS[r.key]);

// state から先の今年の出演交渉（5月・8月・9月のうち、まだ閉じていない回）で、picks（{ 枠のキー: singerId }。3回分をまとめて書く）だけに声をかけ、最後の回を閉じた
// ところまで進む。書いていない枠は空ける。途中は actions の先頭。edit(state) があれば、回を閉じるたびに呼んで足場を書き換える。picks が関数なら、回を開くたびに呼ぶ：(state) => この回の picks（null なら、おすすめのまま）。
// 戻り：{ state, closed: { <回のキー>: 閉じた操作の apply の戻り } }
function bookYear(E, state, picks, edit = (x) => x) {
  let s = state;
  const closed = {};
  for (const key of ROUND_KEYS) {
    if (s.done.includes(key)) continue;
    s = toRound(E, s, key);
    const mine = typeof picks === 'function' ? picks(s) : Object.fromEntries(Object.entries(picks).filter(([slot]) => slotsIn(s).includes(slot)));
    closed[key] = closeBooking(E, mine ? pickAt(E, s, mine) : s);
    s = edit(closed[key].state);
  }
  return { state: s, closed };
}

// スロットのない版（T-716 の2回目より前）の保存の run に、読んだときに埋まる数（出演交渉で回した組・回数・リーチの組。0）と、T-734 で足した空のキー
// （夏フェスと流行り・札に出た歌手）を足す。run を書き換えて返す
function withSpins(run) {
  Object.assign(run.counts.spins, { booking: 0, bookingRounds: 0, bookingReach: 0 });
  Object.assign(run, { season: { fest: null, trend: null }, shown: [] });
  return run;
}

module.exports = { withSpins, draftOf, dropOne, unpick, pickAt, pickColumn, moveTo, closeBooking, toRound, reopen, bookYear };
