// 履歴の大事さ（主な話・小さな動き・目立たせる行）のテスト（T-609。企画書15.4・16.4・16.5、docs/api.md 11.4、
// docs/backlog.md「T-609 の完了条件」と「T-609 の書き足し（M7）」。M8 の T-802b で、なくなった仕組みの行の分を外した）。期待する分け方は企画書の一覧から写す（config の feedKinds からは読まない）。
// (1) 1行の形と決まり　(2) 遊んだ年の全部の行が一覧のとおり　(4) あとで出場者が変わっても変えない　(5) 月の見出しの minorCount と fed
// (6) 1年に流れる主な話の行の数　(7) 乱数を引かない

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
const KEYS = ['day', 'dateLabel', 'kind', 'text', 'delta', 'major', 'alert'];
const NOTES = config.calendar.dailyNotes.map((n) => n.text);
const flags = (x) => [x.major, x.alert];

function step(E, s, a) {
  const r = E.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
  return r;
}
function run(E, state, stop, onStep = () => {}) {
  let s = state;
  for (let i = 0; i < 20000 && !stop(s); i += 1) {
    const r = step(E, s, E.actions(s)[0]);
    onStep(s, r);
    s = r.state;
  }
  assert.ok(stop(s), `着かない（${s.phase}）`);
  return s;
}
const fedOf = (r) => plain(r.events.filter((e) => e.type === 'fed').flatMap((e) => e.items));

// 主な話にする歌手（企画書15.4）：今年の出場者。state から数え直す（前は、声がけ・保留・指名の歌手も。T-802b で仕組みごとなくなった）
const followed = (s) => new Set(s.cast.map((c) => c.id));

test('(1) 1行の形：major・alert は真偽の値。種類ごとの大事さ、小さな動きは目立たせない。delta はいつも null', () => {
  const of = (...a) => plain(C.feedItem(3, ...a));
  assert.deepEqual(Object.keys(of('world', 'x')), KEYS);
  // 種類 → [major, alert]
  for (const [kind, want] of [['world', [false, false]], ['singer', [false, false]], ['event', [true, false]], ['trouble', [true, true]]]) {
    assert.deepEqual(flags(of(kind, 'x')), want, kind);
    assert.equal(of(kind, 'x').delta, null);
  }
  assert.deepEqual(flags(of('singer', 'x', { major: true })), [true, false]);
  assert.deepEqual(flags(of('singer', 'x', { major: true, alert: true })), [true, true]);
  assert.deepEqual(flags(of('event', 'x', { major: false })), [false, false]);
  assert.deepEqual(flags(of('singer', 'x', { major: false, alert: true })), [false, false], '小さな動きは目立たせない');
});

test('(2) 遊んだ年の全部の行：できごと・トラブル・今年の出場者の上下が主な話、ほかの歌手の上下・世の中の動き・日ごとの予定は小さな動き', () => {
  const seen = {};
  const note = (key) => (seen[key] = (seen[key] || 0) + 1);
  for (let seed = 1; seed <= 80; seed += 1) {
    run(U, U.create({ seed }), (s) => (s.phase === 'result' && s.year >= 2) || s.phase === 'ending', (b, r) => {
      const nameOf = (id) => r.state.singers.find((x) => x.id === id).name;
      const ups = r.events.filter((e) => e.type === 'momentum');
      const mine = followed(b);
      for (const x of fedOf(r)) {
        assert.deepEqual(Object.keys(x), KEYS);
        let want;
        if (x.kind === 'trouble') want = note('trouble') && [true, true];
        else if (x.kind === 'world') want = note('world') && [false, false];
        else if (x.kind === 'event') want = NOTES.includes(x.text) ? note('daily') && [false, false] : note('event') && [true, false];
        else {
          assert.equal(x.kind, 'singer');
          const e = ups.find((q) => x.text.startsWith(nameOf(q.singerId) + ' ') && x.text.includes(`${q.before}→${q.after}`));
          assert.ok(e, x.text);
          want = mine.has(e.singerId) ? note('mine') && [true, false] : note('other') && [false, false];
        }
        assert.deepEqual(flags(x), want, `seed ${seed}：${x.text}`);
      }
    });
  }
  for (const k of ['trouble', 'world', 'daily', 'event', 'mine', 'other']) assert.ok(seen[k] > 5, `${k} ${seen[k]}`);
});

test('(4) 大事さは行を作ったときに決めて、あとで出場者が変わっても変えない', () => {
  let changed = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    let last = [];
    const keep = (b, r) => {
      const feed = plain(r.state.feed);
      assert.deepEqual(feed.slice(0, last.length), last);
      last = feed;
    };
    // 9月の終わりまで進め、出場者を、そのときまで出ていなかった8組に替えて（テストのための state）、残りを進める
    const s = run(U, U.create({ seed }), (x) => x.day >= C.dayIndex({ month: 9, day: 30 }), keep);
    const others = s.singers.filter((x) => !s.cast.some((c) => c.id === x.id)).slice(0, s.cast.length);
    const swapped = Object.assign(plain(s), { cast: s.cast.map((c, i) => Object.assign({}, c, { id: others[i].id })) });
    if (s.feed.some((x) => x.kind === 'singer' && !x.major && others.some((o) => x.text.startsWith(o.name + ' ')))) changed += 1;
    run(U, swapped, (x) => x.phase === 'result' || x.phase === 'ending', keep);
  }
  assert.ok(changed > 0, '途中で出場者になった歌手の、前の行（小さな動き）がある');
});

test('(5) view：月の見出しに minorCount（その月の小さな動きの数）。見出しは major true・alert false。ほかの行には minorCount がない。fed の行も state と同じ形', () => {
  const feed = [C.feedItem(2, 'trouble', 'a'), C.feedItem(3, 'world', 'b'), C.feedItem(4, 'singer', 'c'), C.feedItem(40, 'event', 'd')];
  assert.deepEqual(plain(C.feedView(feed)).map((x) => [x.kind, x.minorCount]), [['month', 0], ['event', undefined], ['month', 2], ['singer', undefined], ['world', undefined], ['trouble', undefined]]);
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = run(U, U.create({ seed }), (x) => x.phase === 'result', (b, r) => {
      const items = fedOf(r);
      if (items.length) assert.deepEqual(plain(r.state.feed).slice(-items.length), items);
    });
    const v = plain(U.view(s).feed);
    const heads = v.filter((x) => x.kind === 'month');
    for (const h of heads) {
      assert.deepEqual(flags(h), [true, false]);
      const month = C.dateOf(h.day).month;
      assert.equal(h.minorCount, s.feed.filter((x) => C.dateOf(x.day).month === month && !x.major).length);
    }
    assert.equal(heads.reduce((a, h) => a + h.minorCount, 0) + v.filter((x) => x.kind !== 'month' && x.major).length, s.feed.length, '主な話と「ほか○件」で、全部の行');
    assert.ok(v.every((x) => x.kind === 'month' || !('minorCount' in x)));
  }
});

test('(6) 1年に流れる主な話の行は、M6 の前の全部の行（63.3行。T-601 の記録）の半分以下（seed 1〜60 の1年目の平均）', () => {
  let sum = 0;
  for (let seed = 1; seed <= 60; seed += 1) sum += run(U, U.create({ seed }), (x) => x.phase === 'result').feed.filter((x) => x.major).length;
  assert.ok(sum / 60 <= 63.3 / 2, `${sum / 60}`);
});

test('(7) 大事さを決めるのに乱数を引かない：isFollowed があってもなくても、引いた数・歌手の数値・文が同じ', () => {
  const { singers } = Dopa.singers.fromSeed(5);
  for (let seed = 1; seed <= 200; seed += 1) {
    const out = [undefined, (id) => id === singers[0].id, () => true].map((isFollowed) => {
      const rng = Dopa.rng.create(seed);
      const list = structuredClone(plain(singers));
      const r = C.rollAmbient(rng, list, 100, { isFollowed });
      return plain([rng.save(), list, r.item && r.item.text]);
    });
    assert.deepEqual(out[1], out[0]);
    assert.deepEqual(out[2], out[0]);
  }
});
