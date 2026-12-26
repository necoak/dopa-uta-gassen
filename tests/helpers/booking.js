'use strict';
// 出演交渉（phase booking。企画書16.8。T-716）で、足場の声がけを選ぶ道具。
// 候補は枠ごとに3人までなので、だれをどの枠に声がけしたかを足場にするテストは、pickAt で札を組み替えてから、ふつうの操作（toggleCandidate）で選ぶ。
// 候補の決まりそのもの（K1〜K5）は spring-rows.js、選び方は candidates-t716.test.mjs が見る。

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
  return Object.fromEntries(E.view(s).booking.slots.filter((x) => x.singerId).map((x) => [x.key, x.singerId]));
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

// picks（{ 枠のキー: singerId }）だけを選んだ state。札にいない歌手は、その行の札に入れてから選ぶ（ほかの行にいれば、そこから移す）。
// はじめの2組は、2人いれば人気の低いほうが opener1、1人なら opener1（docs/api.md 12.9）
function pickAt(E, state, picks) {
  const s = plain(state);
  const at = (id) => s.singers.findIndex((x) => x.id === id);
  const wanted = Object.values(picks);
  for (const r of s.booking.rows) {
    const mine = ROWS[r.key].map((k) => picks[k]).filter(Boolean);
    const ids = mine.concat(r.cards.map((x) => x.singerId).filter((id) => !wanted.includes(id))).slice(0, TIERS.length);
    ids.sort((a, b) => s.singers[at(b)].popularity - s.singers[at(a)].popularity || at(a) - at(b));
    r.cards = ids.map((singerId, i) => ({ singerId, tier: TIERS[i] }));
    r.picks = [];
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
    const keep = r.cards.filter((c) => c.picked && c.nominatedBy).map((c) => c.singerId);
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

// スロットのない版（T-716 の2回目より前）の保存の run に、読んだときに埋まる数（出演交渉で回した組・回数・リーチの組。0）と、T-734 で足した空のキー
// （夏フェスと流行り・札に出た歌手）を足す。run を書き換えて返す
function withSpins(run) {
  Object.assign(run.counts.spins, { booking: 0, bookingRounds: 0, bookingReach: 0 });
  Object.assign(run, { season: { fest: null, trend: null }, shown: [] });
  return run;
}

module.exports = { withSpins, draftOf, dropOne, unpick, pickAt, pickColumn, moveTo, closeBooking };
