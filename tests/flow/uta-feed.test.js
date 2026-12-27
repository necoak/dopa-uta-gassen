'use strict';
// 履歴の大事さ（持ち主：qa。T-609 の検証。企画書15.4・16節・D-085）。
// 期待は企画書の一覧から決める（config.feedKinds・行の kind は読まない。行の中身は、その操作が出したイベントと操作の前の state から見分ける）。
//   主な話：予算が動いた行、予定のイベントで決めたこと、声がけした・出場が決まった・打診中・指名の歌手に関わる行、トラブル、急な話、急上昇、引退宣言、活動自粛
//   小さな動き：それ以外の歌手の勢い・人気の上下、他局・世の中の動き、日ごとの予定
//   目立たせる：トラブル・活動自粛、引退宣言、縛りを破った知らせ、スポンサーの不祥事、予算会議で差し引かれて予算が減ったとき（自分で決めた支払いは目立たせない）
// 「打診中」は打診の画面を開いているあいだだけ（打診を閉じたあとの保留の歌手は、打診中ではない）。
// 流れる行の数（いまの半分以下）は docs/qa/feed-count.mjs と tests/engine/feed-t609.test.mjs が見る。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

const { Dopa, E } = D.load();
const C = Dopa.calendar;
const plain = D.plain;
const DAILY = new Set(plain(Dopa.config.calendar.dailyNotes).map((n) => n.text));
const WORLD = new Set(plain(Dopa.config.ambient.world));

function apply(state, action) {
  const r = E.apply(state, action);
  assert.ok(!(r.events[0] && r.events[0].type === 'rejected'), `${state.phase} ${JSON.stringify(action)}`);
  return r;
}
const fedOf = (r) => plain(r.events.filter((e) => e.type === 'fed').flatMap((e) => e.items));

// 1回の操作で流れた行それぞれに、企画書から決めた [主な話か, 目立たせるか] を付ける。企画書が決めていない行は null（見ない）
function expected(b, r, items, count) {
  const ev = (type) => r.events.filter((e) => e.type === type);
  const nameOf = (id) => r.state.singers.find((x) => x.id === id).name;
  const about = (item, id) => item.text.startsWith(`${nameOf(id)} `);
  const closed = ev('eventClosed')[0];
  const broken = ev('sponsorBroken');
  const left = ev('retireAnnounced').concat(ev('suspended')).map((e) => e.singerId);
  const away = b.suspended.concat(b.dropouts, b.retiring.filter((x) => x.away)).map((x) => x.singerId);
  const nominees = b.binds.filter((x) => x.key === 'nominate' && b.choices.sponsors.includes(x.sponsorId)).map((x) => x.singerId);
  const mine = new Set(b.bookings.map((x) => x.singerId).concat(b.cast.map((x) => x.id), nominees));
  const want = (key, value) => {
    count[key] = (count[key] || 0) + 1;
    return value.concat(key);
  };
  return items.map((x) => {
    if (broken.some((e) => x.text.includes(e.name) && x.delta === -e.amount && !(closed && closed.summary === x.text))) return want('broken', [true, true]);
    if (closed && x.text === closed.summary) {
      if (closed.key === 'trouble') return want('resolved', [true, true]);
      if (closed.key === 'news' && b.news.kind === 'scandal') return want('scandal', [true, true]);
      if (closed.key === 'budget') return b.budgetPenalty > 0 ? want('deducted', [true, true]) : want('budget', [true, false]);
      return want('decided', [true, false]);
    }
    if (b.phase !== 'year') return want('other', [true, false]); // 取り消し・指名の知らせなど（予算か、予定のイベントで決めたこと）
    // T-722（企画書16.9・docs/api.md 12.10）：年の始めの1歩に、今年の空気と裏番組の行（主な話）
    // T-734（企画書16.12・docs/api.md 12.12）：8月の回を開くと夏フェスの結果、9月の回を開くと今年の流行りが、その日の主な話に1行ずつ（目立たせない）
    const season = ev('eventOpened').find((e) => e.key === 'booking' && e.detail);
    if (season && season.detail.fest && x.text.startsWith('夏フェスの結果')) {
      for (const f of season.detail.fest) assert.ok(x.text.includes(nameOf(f.singerId)), `夏フェスの行に ${nameOf(f.singerId)} がない：${x.text}`);
      return want('fest', [true, false]);
    }
    if (season && season.detail.trend && x.text.startsWith('今年の流行り')) {
      assert.ok(x.text.includes(Dopa.config.season.trend.kinds.find((k) => k.key === season.detail.trend).title), `流行りの行に流行りの名前がない：${x.text}`);
      return want('trend', [true, false]);
    }
    if (x.text.startsWith('今年の空気：')) {
      assert.equal(b.day, 0, `今年の空気の行は年の始めの1歩だけ：${x.text}`);
      const air = Dopa.config.plan.airs.find((a) => a.key === r.state.air.key);
      assert.ok(x.text.includes(air.label), `今年の空気の行に空気の名前がない：${x.text}`);
      return want('air', [true, false]);
    }
    if (DAILY.has(x.text)) return want('daily', [false, false]);
    if (WORLD.has(x.text)) return want('world', [false, false]);
    if (x.text.includes('急上昇') && ev('surged').some((e) => about(x, e.singerId))) return want('surge', [true, false]);
    if (x.text.includes('引退') && ev('retireAnnounced').some((e) => x.text.includes(nameOf(e.singerId)))) return want('retire', [true, true]);
    if (x.text.includes('活動自粛') && ev('suspended').some((e) => x.text.includes(nameOf(e.singerId)))) return want('suspended', [true, true]);
    if (x.text.includes('予算が足りず見送った')) return want('guestMissed', [true, false]);
    const moved = ev('momentum').find((m) => about(x, m.singerId) && x.text.includes(`${m.before}→${m.after}`));
    if (moved) {
      const id = moved.singerId;
      if (left.includes(id) || (nominees.includes(id) && away.includes(id))) return null;
      if (mine.has(id)) return want('mine', [true, false]);
      return b.offers.holds[id] > 0 ? want('heldAfterOffer', [false, false]) : want('others', [false, false]);
    }
    const trouble = b.cast.find((c) => x.text.includes(nameOf(c.id)));
    assert.ok(trouble, `見分けられない行：${x.text}`);
    return want('lightTrouble', [true, true]);
  });
}

// seed と遊び方（'balanced'・'popular'・'mix'＝半分はでたらめな操作・'random'）で3年目の本番の後まで
function play(seed, policy, onStep) {
  let s = E.create({ seed });
  const rnd = D.mulberry32(seed * 31 + policy.length);
  for (let i = 0; i < 20000 && s.phase !== 'ending' && !(s.phase === 'result' && s.year >= 3); i += 1) {
    const ai = policy === 'balanced' || policy === 'popular' ? policy : policy === 'mix' && rnd() < 0.5 ? 'balanced' : null;
    const action = (ai && Dopa.sim.decide(s, ai)) || D.pickAction(E.actions(s), rnd);
    const r = apply(s, action);
    onStep(s, r);
    s = r.state;
  }
}

test('主な話・小さな動き・目立たせる行が企画書15.4・16節・D-085 のとおり（seed・遊び方・でたらめな操作）', () => {
  const count = {};
  const bad = {};
  for (const [policy, seeds] of [['balanced', 20], ['popular', 20], ['mix', 40], ['random', 40]]) {
    for (let seed = 1; seed <= seeds; seed += 1) {
      play(seed, policy, (b, r) => {
        const items = fedOf(r);
        if (!items.length) return;
        assert.deepEqual(plain(r.state.feed).slice(-items.length), items, 'fed の行は state.feed の行と同じ');
        expected(b, r, items, count).forEach((want, i) => {
          const x = items[i];
          assert.deepEqual(Object.keys(x), ['day', 'dateLabel', 'kind', 'text', 'delta', 'major', 'alert']);
          assert.equal(typeof x.major, 'boolean');
          assert.equal(typeof x.alert, 'boolean');
          if (!want || (x.major === want[0] && x.alert === want[1])) return;
          const key = `${want[2]}：期待 major=${want[0]} alert=${want[1]}／実際 major=${x.major} alert=${x.alert}`;
          bad[key] = bad[key] || { n: 0, first: `${policy} seed ${seed}：${x.text}` };
          bad[key].n += 1;
        });
      });
    }
  }
  for (const key of ['decided', 'resolved', 'scandal', 'broken', 'daily', 'world', 'surge', 'retire', 'suspended', 'mine', 'others', 'lightTrouble', 'air', 'fest', 'trend']) {
    assert.ok(count[key] > 0, `${key} が1回も出ない（確かめになっていない）`);
  }
  assert.deepEqual(bad, {});
});

test('view.feed：月の見出しの minorCount はその月の小さな動きの数で、主な話の行と合わせると全部の行になる', () => {
  for (let seed = 1; seed <= 15; seed += 1) {
    play(seed, 'mix', (b, r) => {
      if (r.state.phase !== 'result') return;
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
});

test('予算会議で前の年の差し引きを引かれた行は目立たせる（D-085）。引かれていなければ目立たせない', () => {
  for (const penalty of [0, 0.5, 2]) {
    let s = E.create({ seed: 3 });
    for (let i = 0; i < 100 && s.phase !== 'budget'; i += 1) s = apply(s, E.actions(s)[0]).state;
    s = plain(s);
    s.budgetPenalty = penalty;
    s = apply(s, { type: 'spinBudget' }).state;
    const row = fedOf(apply(s, { type: 'proceed' }))[0];
    assert.equal(row.alert, penalty > 0, `差し引き ${penalty}億円：${row.text}（増減 ${row.delta}）`);
  }
});

test('打診を閉じたあと、保留のまま出なかった歌手の勢い・人気の上下は小さな動き（もう打診中ではない）', () => {
  // 打診の画面で1組が「保留」になるまで打診し、残りはおまかせで埋めて閉じる
  let found = 0;
  const majors = [];
  for (let seed = 1; seed <= 60 && found < 10; seed += 1) {
    let s = E.create({ seed });
    for (let i = 0; i < 2000 && s.phase !== 'offer'; i += 1) s = apply(s, Dopa.sim.decide(s, 'balanced')).state;
    let held = null;
    for (const a of E.actions(s).filter((x) => x.type === 'offer')) {
      if (held !== null || !E.actions(s).some((x) => JSON.stringify(x) === JSON.stringify(a))) continue;
      s = apply(s, a).state;
      held = Object.keys(s.offers.holds)[0] || null;
    }
    if (held === null) continue;
    for (let i = 0; i < 2000 && s.phase === 'offer'; i += 1) {
      const acts = E.actions(s);
      const a = acts.find((x) => x.type === 'proceed') || acts.find((x) => x.type === 'autoOffer') || Dopa.sim.decide(s, 'balanced');
      s = apply(s, a).state;
    }
    if (s.cast.some((c) => c.id === held) || !(s.offers.holds[held] > 0)) continue;
    found += 1;
    const name = s.singers.find((x) => x.id === held).name;
    for (let i = 0; i < 2000 && s.phase !== 'result'; i += 1) {
      const nominee = s.binds.some((x) => x.key === 'nominate' && x.singerId === held);
      const r = apply(s, Dopa.sim.decide(s, 'balanced'));
      if (!nominee && !r.state.cast.some((c) => c.id === held)) {
        for (const x of fedOf(r)) if (x.text.startsWith(`${name} `) && x.text.includes('→') && !x.text.includes('急上昇') && !x.text.includes('引退') && x.major) majors.push(`seed ${seed}：${x.text}`);
      }
      s = r.state;
    }
  }
  assert.ok(found > 0, '保留のまま打診を閉じた年が作れない（確かめになっていない）');
  assert.deepEqual(majors, []);
});
