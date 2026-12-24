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

module.exports = { draftOf, dropOne, unpick, pickAt, moveTo };
