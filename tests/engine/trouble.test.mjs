// 勝手に起きる軽いトラブルのテスト（T-107。企画書2節「勝手に起きるもの」・10節「権利」、D-013・D-107 (a1)・D-111 (3)、docs/api.md 13節）。
// M8 の T-802b から、軽いもの（履歴の行だけ。画面は開かない）だけになった。重いもの（画面を開いて手当てを選ぶもの）の項目は、仕組みごと消した。
// 確率は config の仮の値なので、値そのものより決まりを見る。確率を書き換えた別のエンジン（loadEngine で読み直して config を書き換えたもの）で確かめる。
// 共通の完了条件 C6（純粋）・C7（actions は断られない）は、全部の操作について uta.test.mjs が見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const C = Dopa.calendar;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));

const FROM = C.dayIndex({ month: 10, day: 10 }); // D-111 (3)：この日の翌日から（前は打診を閉じた翌日。同じ日）
const SHOW_DAY = C.dayIndex(config.calendar.eventDates.show);
const EVENT_DAYS = [SHOW_DAY]; // 画面が開く日（抽選しない）
// docs/api.md 3節「トラブルの中身」。企画書10節：言い方はここまで
const LIGHT = [['tabloid', '週刊誌の報道'], ['agency', '事務所とのトラブル']];

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}

// 先頭の操作で、stop(state) が true になるか年が変わるまで進める。onStep(before, action, result)
function play(E, state, { stop, onStep, steps = 5000 } = {}) {
  let s = state;
  const year = s.year;
  for (let i = 0; i < steps && s.year === year; i += 1) {
    if (stop && stop(s)) return s;
    const a = E.actions(s)[0];
    const r = E.apply(s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}

// トラブルの起きないエンジンで進めた、10月10日の year（次の日から抽選が始まる）
const QUIET = engineWith((c) => (c.trouble.light.prob = 0));
function before1011(seed) {
  const s = play(QUIET.engine, QUIET.engine.create({ seed }), { stop: (x) => x.day >= FROM - 10 });
  // 月ごとの歩みは月の終わりで止まるので、日だけを動かして10月10日にそろえる（あとは同じ state）
  return Object.assign(plain(s), { day: FROM });
}

const singerOf = (s, id) => s.singers.find((x) => x.id === id);

test('期間：軽いトラブルは10月11日から12月30日まで（本番の日は抽選しない）。画面は開かず、出場する8組も変わらない（多数のシード）', () => {
  assert.deepEqual(config.trouble.light.from, { month: 10, day: 10 });
  const n = 300;
  const days = new Set();
  let total = 0;
  let none = 0;
  for (let seed = 1; seed <= n; seed += 1) {
    const s0 = U.create({ seed });
    let mine = 0;
    const end = play(U, s0, {
      stop: (x) => x.phase === 'result',
      onStep: (before, a, r) => {
        const opened = r.events.filter((e) => e.type === 'eventOpened');
        assert.ok(opened.length <= 1 && opened.every((e) => e.key === 'show'), `seed ${seed}：トラブルで画面は開かない`);
        for (const e of r.events) if (e.type === 'fed') for (const it of e.items) if (it.kind === 'trouble') {
          mine += 1;
          days.add(it.day);
          assert.ok(it.day > FROM && it.day < SHOW_DAY, `seed ${seed} day ${it.day}`);
          assert.ok(it.major, '主な話');
        }
      },
    });
    assert.deepEqual(plain(end.cast), plain(s0.cast), `seed ${seed}：8組は変わらない`);
    total += mine;
    if (!mine) none += 1;
  }
  // 起きない年もあり、起きた日はばらける（予定の日に置かない。D-013）
  assert.ok(total > n && none > 0, `起きた回数 ${total}・起きない年 ${none}`);
  assert.ok(days.size > 60, `起きた日 ${days.size}通り`);
});

test('期間（確率を1にしたエンジン）：10月11日から毎日起き、12月30日にも起きる。その前の日と本番の日には起きない', () => {
  const E = engineWith((c) => (c.trouble.light.prob = 1)).engine;
  for (const seed of [1, 2, 3]) {
    const days = [];
    play(E, E.create({ seed }), {
      stop: (x) => x.phase === 'show',
      onStep: (b, a, r) => r.events.forEach((e) => e.type === 'fed' && e.items.forEach((it) => it.kind === 'trouble' && days.push(it.day))),
    });
    assert.deepEqual(days, Array.from({ length: SHOW_DAY - FROM - 1 }, (_, i) => FROM + 1 + i), `seed ${seed}`);
  }
});

test('軽いトラブル：画面は開かず、履歴（kind trouble）だけ。週刊誌の報道は話題性が lightBuzzDelta の幅（お騒がせは ＋ effect.buzz。T-617）で上がることもある。事務所とのトラブルは数値を動かさない。その日はほかに何も流れない', () => {
  const E = engineWith((c) => {
    c.trouble.light.prob = 1;
  }).engine;
  const seen = { tabloid: 0, tabloidBuzz: 0, agency: 0 };
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    let s = before1011(seed);
    for (let i = 0; i < 40 && s.phase === 'year' && s.day < SHOW_DAY - 1; i += 1) {
      const r = E.apply(s, { type: 'advance' });
      assert.ok(!r.events.some((e) => e.type === 'eventOpened' && e.key === 'trouble'), '画面は開かない');
      assert.ok(!r.events.some((e) => e.type === 'momentum'), 'その日は勢い・人気の上下も引かない');
      const items = (r.events.find((e) => e.type === 'fed') || { items: [] }).items;
      for (let day = s.day + 1; day <= r.state.day; day += 1) {
        if (EVENT_DAYS.includes(day)) continue;
        const lines = items.filter((it) => it.day === day && it.kind !== 'event'); // event は発表の行と日ごとの予定の行
        assert.equal(lines.length, 1, `day ${day}`);
        const it = lines[0];
        assert.equal(it.kind, 'trouble');
        assert.equal(it.delta, null);
        const castNames = s.cast.map((c) => singerOf(s, c.id).name);
        const who = castNames.find((nm) => it.text.startsWith(nm));
        assert.ok(who, `出場者の誰か：${it.text}`);
        const before = s.singers.find((x) => x.name === who);
        const afterS = r.state.singers.find((x) => x.name === who);
        if (it.text.includes('事務所とのトラブル')) {
          seen.agency += 1;
          assert.equal(it.text, config.trouble.texts.agency.replace('{name}', who));
        } else {
          assert.ok(it.text.includes('週刊誌の報道'));
          if (it.text === config.trouble.texts.tabloid.replace('{name}', who)) seen.tabloid += 1;
          else {
            seen.tabloidBuzz += 1;
            const m = it.text.match(/(\d+)→(\d+)/);
            const d = Number(m[2]) - Number(m[1]);
            // T-617（企画書15.2a「お騒がせ」。docs/api.md 11.7 (u3)）：お騒がせの歌手は、上がり幅に effect.buzz を足す（上限で切れることもある）
            const bonus = before.trait === 'scandal' ? config.singer.traits.find((t) => t.key === 'scandal').effect.buzz : 0;
            const top = Number(m[2]) >= config.singer.statRange.buzz[1];
            assert.ok(d <= config.trouble.lightBuzzDelta[1] + bonus, it.text);
            assert.ok(d >= (top ? 1 : config.trouble.lightBuzzDelta[0] + bonus), it.text);
          }
        }
        // 1歩の中で同じ歌手に2回起きることもあるので、数値は歩みの前後の差が幅の中に収まるかだけを見る
        assert.ok(afterS.buzz >= before.buzz);
      }
      s = r.state;
    }
  }
  assert.ok(seen.tabloid > 0 && seen.tabloidBuzz > 0 && seen.agency > 0, JSON.stringify(seen));
});

test('言い方：トラブルの中身のラベルは企画書10節の2つだけ。履歴の文は config にあり、2つの言い方のどちらか1つを含む（ほかの言葉で中身を書かない）', () => {
  assert.deepEqual(config.trouble.kinds.light.map((k) => [k.key, k.label]), LIGHT);
  assert.deepEqual(Object.keys(config.trouble.kinds), ['light']);
  const texts = [];
  for (let seed = 1; seed <= 120; seed += 1) {
    play(U, U.create({ seed }), {
      onStep: (b, a, r) => {
        for (const e of r.events) if (e.type === 'fed') for (const it of e.items) if (it.kind === 'trouble') texts.push(it.text);
      },
    });
  }
  assert.ok(texts.length > 100);
  for (const t of texts) {
    assert.equal(LIGHT.filter((k) => t.includes(k[1])).length, 1, t);
    assert.ok(!/謹慎|不祥事|体調|喉/.test(t), t);
  }
});

test('乱数の順：抽選が始まるまで（10月10日まで）は、トラブルの確率に関係なく同じ state（乱数を引かない）', () => {
  const always = engineWith((c) => (c.trouble.light.prob = 1)).engine;
  const stop = (x) => x.day >= C.dayIndex({ month: 9, day: 30 });
  for (const seed of [1, 2, 3]) assert.deepEqual(plain(play(always, always.create({ seed }), { stop })), plain(play(QUIET.engine, QUIET.engine.create({ seed }), { stop })));
});
