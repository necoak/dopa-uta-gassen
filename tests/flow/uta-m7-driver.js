'use strict';
// 企画書16.5（引退宣言・活動自粛）の通しテストが使う道具（持ち主：qa。回439）。テストではない。
// 読むのは view と actions と events。config を書き換えるのは足場（起きる回数を変える・ほかのできごとを止める）だけ。

const assert = require('node:assert/strict');
const D = require('./uta-driver.js');
const P = require('./uta-pick-driver.js');

const plain = D.plain;
const r1 = (v) => Math.round(v * 10) / 10;
const EPS = 1e-9;

const isRejected = (r) => r.events.length === 1 && r.events[0].type === 'rejected';
const byType = (events, type) => events.filter((e) => e.type === type);
const clone = (x) => JSON.parse(JSON.stringify(x));

function load(...configures) {
  const x = D.load();
  for (const f of configures) f(x.Dopa.config);
  return x;
}

// 足場（起きる回数だけを変える。規則は通常のまま）
const scaffold = {
  // 勝手に起きるもの（ニュース・急な話・軽い/重いトラブル）と活動自粛を止める
  quiet(c) {
    c.news.boom.prob = 0;
    c.news.scandal.prob = 0;
    c.guest.prob = 0;
    c.trouble.light.prob = 0;
    c.trouble.heavy.dayCap = 0;
    c.trouble.suspension.rate = 0;
  },
  noSuspend(c) { c.trouble.suspension.rate = 0; },
  manySuspend(c) { c.trouble.suspension.rate = 0.3; },
  alwaysSuspend(c) { c.trouble.suspension.rate = 1; },
  manyTroubles(c) { c.trouble.heavy.base *= 25; },
  manySurges(c) { c.momentumKinds.find((k) => k.key === 'surge').weight = 6; },
  keepGoing(c) { c.producer.targetStart = 5; }, // 更迭されずに次の年へ
  allAnnounce(c) { c.growth.farewell.announce.rate = 1; }, // うわさの歌手がみな宣言する
  alwaysComes(c) { c.growth.farewell.announce.lastStageBooked = 1; },
  neverComes(c) { c.growth.farewell.announce.lastStageBooked = 0; },
};

function apply(Eng, state, action) {
  const r = Eng.apply(state, action);
  assert.ok(!isRejected(r), `${state.phase} の ${action.type} が断られた（${r.events[0] && r.events[0].reason}）`);
  return r;
}

// 約束を守る進め方：打診はおまかせ、ほかは先頭の操作（主ボタン）
function stepAction(Eng, s) {
  const acts = Eng.actions(s);
  assert.ok(acts.length > 0, `操作がなくなった（${s.phase}）`);
  if (s.phase === 'offer') return acts.find((a) => a.type === 'proceed') || acts.find((a) => a.type === 'autoOffer') || acts[0];
  return acts[0];
}

// phase に着くまで進める。onStep(before, action, result)
function reach(Eng, state, phase, onStep) {
  let s = state;
  for (let n = 0; s.phase !== phase; n += 1) {
    assert.ok(n <= D.STEP_CAP, `${phase} に着かない（今 ${s.phase}）`);
    const a = stepAction(Eng, s);
    const r = apply(Eng, s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}

// 次の年の 4月まで（結果の画面の nextYear）。更迭なら null
function nextYear(Eng, state, onStep) {
  const s = reach(Eng, state, 'result', onStep);
  const acts = Eng.actions(s);
  if (!acts.some((a) => a.type === 'nextYear')) return null;
  return apply(Eng, s, { type: 'nextYear' }).state;
}

// year 年目の始めの state（約束を守って進める）。更迭なら null
function yearStart(Eng, seed, year, onStep) {
  let s = Eng.create({ seed });
  for (let y = 1; s && y < year; y += 1) s = nextYear(Eng, s, onStep);
  return s;
}

const singersOf = (Eng, s) => new Map(Eng.view(s).singers.map((x) => [x.id, x]));
const singerOf = (Eng, s, id) => Eng.view(s).singers.find((x) => x.id === id);
const castOf = (Eng, s) => Eng.view(s).singers.filter((x) => x.cast).map((x) => x.id);
const linesOf = (Eng, s, name) => plain(Eng.view(s).budget.lines).filter((l) => l.label.includes(name));
const starting = (lines, head) => lines.filter((l) => l.label.startsWith(head));

// 出演交渉で、札に出ているうわさ（farewellHint）の歌手を選ぶ（企画書16.8：選べるのは候補の札だけ。1行に選べる数まで。turn で、同じ行に何人も
// いるときの選ぶ人を回す）。ほかの行はおすすめのまま
function bookHinted(Eng, s, turn) {
  const hinted = new Set(Eng.view(s).singers.filter((q) => q.farewellHint).map((q) => q.id));
  let t = s;
  for (const row of Eng.view(s).booking.rows) {
    const ids = Array.from(row.cards, (c) => c.singerId).filter((id) => hinted.has(id));
    if (!ids.length) continue;
    const from = turn % ids.length;
    for (const id of ids.slice(from).concat(ids.slice(0, from)).slice(0, row.take)) {
      if (!P.bookingCard(Eng, t, id).picked) t = P.toggle(Eng, t, id);
      assert.ok(P.bookingCard(Eng, t, id).picked, 'うわさの歌手が選ばれない');
    }
  }
  return t;
}

// 出演交渉で、うわさの歌手の札を外す（空き＝9月に探す）
function unbookHinted(Eng, s) {
  const hinted = new Set(Eng.view(s).singers.filter((q) => q.farewellHint).map((q) => q.id));
  return P.pickedIds(Eng, s).filter((id) => hinted.has(id)).reduce((t, id) => P.toggle(Eng, t, id), s);
}

module.exports = {
  D, plain, r1, EPS, isRejected, byType, clone, load, scaffold, apply, stepAction, reach, nextYear, yearStart,
  singersOf, singerOf, castOf, linesOf, starting, bookHinted, unbookHinted,
};
