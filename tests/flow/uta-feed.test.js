'use strict';
// 履歴の大事さ（持ち主：qa。T-609 の検証。企画書15.4・D-085。T-804 で M8 の新しい流れに直した）。
// 期待は企画書の一覧から決める（config.feedKinds・行の kind は読まない。行の中身は、その操作が出したイベントと操作の前の state から見分ける）。
//   主な話：予定のイベントで決めたこと、出場する歌手に関わる行、トラブル（いまは軽いトラブル）、今年の空気、出場歌手の発表
//   小さな動き：それ以外の歌手の勢い・人気の上下、他局・世の中の動き、日ごとの予定
//   目立たせる：トラブル
// T-804：なくなった仕組みの行（予算会議・ケチ進行・打診・指名・急上昇・引退宣言・活動自粛・夏フェス・流行り・スポンサー）の確かめは外した（docs/qa/m8-removed.md の T-804 の節）。
// 流れる行の数は docs/qa/feed-count.mjs と tests/engine/feed-t609.test.mjs が見る。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

const { Dopa, E } = D.load();
const C = Dopa.calendar;
const plain = D.plain;
const DAILY = new Set(plain(Dopa.config.calendar.dailyNotes).map((n) => n.text));
const WORLD = new Set(plain(Dopa.config.ambient.world));
const ANNOUNCE = C.fill(Dopa.config.feedTexts.announce, { count: Dopa.config.cast.perTeam * 2 });

function apply(state, action) {
  const r = E.apply(state, action);
  assert.ok(!(r.events[0] && r.events[0].type === 'rejected'), `${state.phase} ${JSON.stringify(action)}`);
  return r;
}
const fedOf = (r) => plain(r.events.filter((e) => e.type === 'fed').flatMap((e) => e.items));

// 1回の操作で流れた行それぞれに、企画書から決めた [主な話か, 目立たせるか, 分類] を付ける
function expected(b, r, items, count) {
  const ev = (type) => r.events.filter((e) => e.type === type);
  const about = (item, id) => item.text.startsWith(`${r.state.singers.find((x) => x.id === id).name} `);
  const closed = ev('eventClosed')[0];
  const mine = new Set(b.cast.map((x) => x.id));
  const want = (key, value) => {
    count[key] = (count[key] || 0) + 1;
    return value.concat(key);
  };
  return items.map((x) => {
    if (closed && x.text === closed.summary) return want('decided', [true, false]);
    if (x.text.startsWith('今年の空気：')) {
      assert.equal(b.day, 0, `今年の空気の行は年の始めの1歩だけ：${x.text}`);
      const air = Dopa.config.plan.airs.find((a) => a.key === r.state.air.key);
      assert.ok(x.text.includes(air.label), `今年の空気の行に空気の名前がない：${x.text}`);
      return want('air', [true, false]);
    }
    if (x.text === ANNOUNCE) return want('announce', [true, false]);
    if (DAILY.has(x.text)) return want('daily', [false, false]);
    if (WORLD.has(x.text)) return want('world', [false, false]);
    const moved = ev('momentum').find((m) => about(x, m.singerId) && x.text.includes(`${m.before}→${m.after}`));
    if (moved) return mine.has(moved.singerId) ? want('mine', [true, false]) : want('others', [false, false]);
    const trouble = b.cast.find((c) => x.text.startsWith(b.singers.find((y) => y.id === c.id).name));
    assert.ok(trouble, `見分けられない行：${x.text}`);
    return want('lightTrouble', [true, true]);
  });
}

// seed と遊び方（先へ進む操作を選びやすいでたらめ）で3年目の本番の後まで。目標を低くして3年目まで続く足場（low）も混ぜる
const lowEngine = (() => {
  const L = D.load();
  Object.assign(L.Dopa.config.producer, { targetStart: 0, targetStep: 0, targetFollow: 0 });
  return L.E;
})();
function play(Eng, seed, onStep) {
  let s = Eng.create({ seed });
  const rnd = D.mulberry32(seed * 31 + 7);
  for (let i = 0; i < 20000 && s.phase !== 'ending' && !(s.phase === 'result' && s.year >= 3); i += 1) {
    const action = D.pickAction(Eng.actions(s), rnd);
    const r = Eng.apply(s, action);
    assert.ok(!(r.events[0] && r.events[0].type === 'rejected'), `${s.phase} ${JSON.stringify(action)}`);
    onStep(s, r);
    s = r.state;
  }
}

test('主な話・小さな動き・目立たせる行が企画書15.4・D-085 のとおり（いつもの遊びと、3年目まで続く遊び）', () => {
  const count = {};
  const bad = {};
  for (const [name, Eng] of [['normal', E], ['long', lowEngine]]) {
    for (let seed = 1; seed <= 60; seed += 1) {
      play(Eng, seed, (b, r) => {
        const items = fedOf(r);
        if (!items.length) return;
        assert.deepEqual(plain(r.state.feed).slice(-items.length), items, 'fed の行は state.feed の行と同じ');
        expected(b, r, items, count).forEach((want, i) => {
          const x = items[i];
          assert.deepEqual(Object.keys(x), ['day', 'dateLabel', 'kind', 'text', 'delta', 'major', 'alert']);
          assert.equal(typeof x.major, 'boolean');
          assert.equal(typeof x.alert, 'boolean');
          if (x.major === want[0] && x.alert === want[1]) return;
          const key = `${want[2]}：期待 major=${want[0]} alert=${want[1]}／実際 major=${x.major} alert=${x.alert}`;
          bad[key] = bad[key] || { n: 0, first: `${name} seed ${seed}：${x.text}` };
          bad[key].n += 1;
        });
      });
    }
  }
  for (const key of ['decided', 'air', 'announce', 'daily', 'world', 'mine', 'others', 'lightTrouble']) {
    assert.ok(count[key] > 0, `${key} が1回も出ない（確かめになっていない）`);
  }
  assert.deepEqual(bad, {});
});

test('view.feed：月の見出しの minorCount はその月の小さな動きの数で、主な話の行と合わせると全部の行になる', () => {
  let checked = 0;
  for (let seed = 1; seed <= 15; seed += 1) {
    play(E, seed, (b, r) => {
      if (r.state.phase !== 'result') return;
      checked += 1;
      const feed = plain(E.view(r.state).feed);
      const state = plain(r.state.feed);
      const rows = feed.filter((x) => x.kind !== 'month');
      assert.deepEqual(rows, state.slice().reverse());
      let total = 0;
      for (const h of feed.filter((x) => x.kind === 'month')) {
        const month = C.dateOf(h.day).month;
        assert.equal(h.major, true);
        assert.equal(h.alert, false);
        assert.equal(h.minorCount, state.filter((x) => C.dateOf(x.day).month === month && !x.major).length, `seed ${seed} ${month}月`);
        total += h.minorCount;
      }
      assert.equal(total + rows.filter((x) => x.major).length, state.length);
    });
  }
  assert.ok(checked >= 15, `結果を見た数 ${checked}`);
});
