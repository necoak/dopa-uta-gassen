// 履歴の大事さ（主な話・小さな動き・目立たせる行）のテスト（T-609。企画書15.4・16.4・16.5、docs/api.md 11.4、
// docs/backlog.md「T-609 の完了条件」と「T-609 の書き足し（M7）」）。期待する分け方は企画書の一覧から写す（config の feedKinds からは読まない）。
// (1) 1行の形と決まり　(2) 遊んだ年の全部の行が一覧のとおり　(3) まれな行　(4) あとで出場者が変わっても変えない　(5) 月の見出しの minorCount と fed
// (6) 1年に流れる主な話の行の数　(7) 乱数を引かない

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { dropOne, unpick, closeBooking } = require('../helpers/booking.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const C = Dopa.calendar;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const KEYS = ['day', 'dateLabel', 'kind', 'text', 'delta', 'major', 'alert'];
const NOTES = config.calendar.dailyNotes.map((n) => n.text);
const flags = (x) => [x.major, x.alert];

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
function step(E, s, a) {
  const r = E.apply(s, a);
  assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
  return r;
}
function run(E, state, stop, onStep = () => {}, pick = (s, acts) => acts[0]) {
  let s = state;
  for (let i = 0; i < 20000 && !stop(s); i += 1) {
    const r = step(E, s, pick(s, E.actions(s)));
    onStep(s, r);
    s = r.state;
  }
  assert.ok(stop(s), `着かない（${s.phase}）`);
  return s;
}
const fedOf = (r) => plain(r.events.filter((e) => e.type === 'fed').flatMap((e) => e.items));

// 主な話にする歌手（企画書15.4・T-609 の書き足し：声がけした・出場が決まった・保留の歌手と、契約したスポンサーの指名の歌手。今年はもう来ない
// 指名の歌手は除く）。state から数え直す
function followed(s) {
  const gone = s.suspended.concat(s.dropouts, s.retiring.filter((x) => x.away)).map((x) => x.singerId);
  return new Set(
    s.bookings.map((b) => b.singerId)
      .concat(s.cast.map((c) => c.id), s.done.includes('offer') ? [] : Object.keys(s.offers.holds))
      .concat(s.binds.filter((b) => b.key === 'nominate' && s.choices.sponsors.includes(b.sponsorId) && !gone.includes(b.singerId)).map((b) => b.singerId)),
  );
}

test('(1) 1行の形：major・alert は真偽の値。種類ごとの大事さ、予算が動いた行はいつも主な話、減っただけでは目立たせない（D-085）、小さな動きは目立たせない', () => {
  const of = (...a) => plain(C.feedItem(3, ...a));
  assert.deepEqual(Object.keys(of('world', 'x')), KEYS);
  // [種類, delta] → [major, alert]
  for (const [kind, delta, want] of [
    ['world', null, [false, false]], ['singer', null, [false, false]], ['event', null, [true, false]], ['trouble', null, [true, true]],
    ['money', 2, [true, false]], ['money', 0, [true, false]], ['money', -0.1, [true, false]],
    ['singer', 1.2, [true, false]], ['singer', -1.2, [true, false]], ['event', -1, [true, false]], ['trouble', 1.5, [true, true]],
  ]) assert.deepEqual(flags(of(kind, 'x', delta)), want, `${kind} ${delta}`);
  assert.deepEqual(flags(of('money', 'x', -1, { alert: true })), [true, true]);
  assert.deepEqual(flags(of('singer', 'x', null, { major: true })), [true, false]);
  assert.deepEqual(flags(of('singer', 'x', null, { major: true, alert: true })), [true, true]);
  assert.deepEqual(flags(of('event', 'x', null, { major: false })), [false, false]);
  assert.deepEqual(flags(of('singer', 'x', null, { major: false, alert: true })), [false, false], '小さな動きは目立たせない');
  assert.deepEqual(flags(of('event', 'x', -1, { major: false })), [true, false], '予算が動いた行は小さな動きにできない');
});

test('(2) 遊んだ年の全部の行：お金・決めたこと・トラブル・急上昇・引退宣言・注目している歌手の上下が主な話、ほかの歌手の上下・世の中の動き・日ごとの予定は小さな動き', () => {
  const seen = {};
  const note = (key) => (seen[key] = (seen[key] || 0) + 1);
  for (const policy of ['balanced', 'popular']) {
    for (let seed = 1; seed <= 40; seed += 1) {
      const decide = (s) => Dopa.sim.decide(s, policy);
      // 引退宣言は2年目からなので、2年目の終わりまで
      run(U, U.create({ seed }), (s) => (s.phase === 'result' && s.year >= 2) || s.phase === 'ending', (b, r) => {
        const items = fedOf(r);
        const nameOf = (id) => r.state.singers.find((x) => x.id === id).name;
        const ups = r.events.filter((e) => e.type === 'momentum');
        const surged = r.events.filter((e) => e.type === 'surged').map((e) => nameOf(e.singerId));
        const left = r.events.filter((e) => ['retireAnnounced', 'suspended'].includes(e.type)).map((e) => e.singerId);
        const mine = followed(b);
        for (const x of items) {
          assert.deepEqual(Object.keys(x), KEYS);
          let want;
          if (x.kind === 'money') {
            // 目立たせるのは、自分で決めていないのに起きた困りごとだけ（D-085）：縛りを破った撤退、スポンサーの不祥事、予算会議で前の年の差し引きがあったとき
            const closed = r.events.find((e) => e.type === 'eventClosed' && e.summary === x.text);
            const broke = r.events.some((e) => e.type === 'sponsorBroken' && x.text.includes(e.name)) && x.text.startsWith('約束を守れず');
            const scandal = !!closed && closed.key === 'news' && b.news.kind === 'scandal';
            const cut = !!closed && closed.key === 'budget' && b.budgetPenalty > 0;
            const bad = broke || scandal || cut;
            want = note(bad ? 'money!' : x.delta < 0 ? 'money-' : 'money+') && [true, bad];
          }
          else if (x.kind === 'trouble') want = note('trouble') && [true, true];
          else if (x.kind === 'world' && (x.text.startsWith('夏フェスの結果') || x.text.startsWith('今年の流行りは'))) want = note('season') && [true, false]; // T-734（企画書16.12）
          else if (x.kind === 'world') want = note('world') && [false, false];
          else if (x.kind === 'event') want = NOTES.includes(x.text) ? note('daily') && [false, false] : note('event') && [true, false];
          else if (x.text.includes('今年で引退すると発表')) want = note('retire') && [true, true];
          else if (x.text.includes('人気急上昇')) {
            assert.ok(surged.some((n) => x.text.startsWith(n)));
            want = note('surge') && [true, false];
          } else {
            const e = ups.find((q) => x.text.startsWith(nameOf(q.singerId) + ' ') && x.text.includes(`${q.before}→${q.after}`));
            assert.ok(e, x.text);
            if (left.includes(e.singerId)) continue; // 同じ歩みの中で宣言・活動自粛があった歌手は、前後で変わるので見ない
            want = mine.has(e.singerId) ? note('mine') && [true, false] : note('other') && [false, false];
          }
          assert.deepEqual(flags(x), want, `${policy} seed ${seed}：${x.text}`);
        }
      }, decide);
    }
  }
  for (const k of ['money!', 'money-', 'money+', 'trouble', 'world', 'season', 'daily', 'event', 'retire', 'surge', 'mine', 'other']) assert.ok(seen[k] > 5, `${k} ${seen[k]}`);
});

test('(3) 声がけしていない歌手でも急上昇は主な話。何も選ばないで進めた行（スポンサーなし・声がけなし・演出は最低限）・呼べなかった急な話・指名・縛りを破った知らせ・声がけの取り消しも主な話', () => {
  const D = engineWith((c) => {
    for (const k of c.momentumKinds) k.weight = k.key === 'surge' ? 1 : 0;
    c.ambient.worldWeight = 0;
    c.guest.prob = 1;
    for (const g of c.guest.options) g.cost = 99;
  });
  const E = D.engine;
  // 何も選ばずに進む
  const empty = run(E, E.create({ seed: 3 }), (s) => s.phase === 'result', () => {}, (s, acts) => {
    if (s.phase === 'sponsor' && s.draft.sponsors.length) return { type: 'toggleSponsor', sponsor: s.draft.sponsors[0] };
    if (s.phase === 'stage' && s.draft.stage.length) return { type: 'toggleStage', stage: s.draft.stage[0] };
    return (s.phase === 'booking' && dropOne(s)) || acts[0];
  });
  const T = config.feedTexts;
  const line = (s, text) => plain(s.feed.find((x) => x.text.includes(text)) || {});
  for (const text of [T.sponsorNone, T.bookingNone, T.stageNone, '予算が足りず見送った']) assert.deepEqual(flags(line(empty, text)), [true, false], text);
  const surges = empty.feed.filter((x) => x.text.includes('人気急上昇'));
  assert.ok(surges.some((x) => !empty.cast.some((c) => x.text.startsWith(empty.singers.find((y) => y.id === c.id).name))), '出ていない歌手の急上昇がある');
  assert.ok(surges.every((x) => x.major && !x.alert));

  // 指名の歌手を声がけの枠から外して閉じる → 降りられる。もう1人を打診の画面で取り消す
  let s = run(U, U.create({ seed: 1 }), (x) => x.phase === 'sponsor');
  if (!s.draft.sponsors.includes('s2')) s = step(U, s, { type: 'toggleSponsor', sponsor: 's2' }).state;
  s = run(U, s, (x) => x.phase === 'booking' && x.booking.round === 'summer'); // T-734：指名は s2 だけで、8月の回に出る
  const nominee = s.binds.find((b) => b.key === 'nominate' && b.sponsorId === 's2').singerId;
  assert.deepEqual(flags(line(s, 'の指名：')), [true, false]);
  s = unpick(U, s, [nominee]);
  s = closeBooking(U, s).state;
  const broken = line(s, '約束を守れず');
  assert.ok(broken.delta < 0);
  assert.deepEqual(flags(broken), [true, true]);
  s = run(U, s, (x) => x.phase === 'offer');
  const r = step(U, s, U.actions(s).find((a) => a.type === 'releaseBooking'));
  const released = fedOf(r).find((x) => x.text.includes('声がけ取り消し'));
  assert.deepEqual(flags(released), [true, false]);
});

test('(2) 指名の歌手は、声がけしていなくても主な話。活動自粛・引退宣言でもう来ない指名の歌手と、契約していない社の指名の歌手は小さな動き', () => {
  // 毎日だれかの新曲が話題になる。打診の前の1か月を、同じ乱数で state だけ変えて歩く
  const D = engineWith((c) => {
    for (const k of c.momentumKinds) k.weight = k.key === 'hit' ? 1 : 0;
    c.ambient.worldWeight = 0;
    c.ambient.prob = 1;
    c.trouble.suspension.rate = 0;
    c.growth.farewell.announce.rate = 0;
    c.news.boom.prob = 0;
    c.news.scandal.prob = 0;
  });
  const E = D.engine;
  const base = run(E, E.create({ seed: 1 }), (s) => s.done.includes('booking') && s.phase === 'year');
  const id = base.singers.find((x) => !base.bookings.some((b) => b.singerId === x.id)).id;
  const bind = { sponsorId: 's1', key: 'nominate', singerId: id, slot: null };
  const majors = (patch) => {
    const s = Object.assign(plain(base), { binds: [], retiring: [], suspended: [], dropouts: [] }, patch);
    s.singers.forEach((x) => (x.buzz = 20));
    const name = s.singers.find((x) => x.id === id).name;
    const got = [];
    run(E, s, (x) => x.phase === 'offer', (b, r) => got.push(...fedOf(r).filter((x) => x.text.startsWith(name + ' ')).map((x) => x.major)));
    return got;
  };
  const only = (list, want, msg) => assert.ok(list.length > 0 && list.every((x) => x === want), `${msg} ${JSON.stringify(list)}`);
  const signed = { choices: Object.assign(plain(base.choices), { sponsors: ['s1'] }) };
  only(majors({}), false, '指名なし');
  only(majors(Object.assign({ binds: [bind] }, signed)), true, '指名の歌手');
  only(majors({ binds: [bind], choices: Object.assign(plain(base.choices), { sponsors: [] }) }), false, '契約していない');
  only(majors(Object.assign({ binds: [bind], retiring: [{ singerId: id, day: 60, lastStage: false, away: true }] }, signed)), false, 'ほかの場で引退');
  only(majors(Object.assign({ offers: { declined: [], holds: { [id]: 1 }, last: null } })), true, '保留');
});

test('(4) 大事さは行を作ったときに決めて、あとで声がけ・出場が決まっても、外れても変えない', () => {
  let changed = 0;
  for (let seed = 1; seed <= 10; seed += 1) {
    let last = [];
    run(U, U.create({ seed }), (s) => s.phase === 'result' || s.phase === 'ending', (b, r) => {
      const feed = plain(r.state.feed);
      assert.deepEqual(feed.slice(0, last.length), last);
      last = feed;
    });
    // 春（声がけの前）に話題になった歌手が、あとで出場しても、春の行は小さな動きのまま
    const s = run(U, U.create({ seed }), (x) => x.phase === 'show');
    const spring = s.feed.filter((x) => x.kind === 'singer' && x.day < C.dayIndex(config.calendar.eventDates.sponsor));
    assert.ok(spring.every((x) => !x.major));
    if (spring.some((x) => s.cast.some((c) => x.text.startsWith(s.singers.find((y) => y.id === c.id).name + ' ')))) changed += 1;
  }
  assert.ok(changed > 0);
});

test('(5) view：月の見出しに minorCount（その月の小さな動きの数）。見出しは major true・alert false。ほかの行には minorCount がない。fed の行も state と同じ形', () => {
  const feed = [C.feedItem(2, 'money', 'a', 8), C.feedItem(3, 'world', 'b'), C.feedItem(4, 'singer', 'c'), C.feedItem(40, 'event', 'd')];
  assert.deepEqual(plain(C.feedView(feed)).map((x) => [x.kind, x.minorCount]), [['month', 0], ['event', undefined], ['month', 2], ['singer', undefined], ['world', undefined], ['money', undefined]]);
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = run(U, U.create({ seed }), (x) => x.phase === 'result', (b, r) => {
      const items = fedOf(r);
      if (items.length) assert.deepEqual(plain(r.state.feed).slice(-items.length), items);
    }, (x) => Dopa.sim.decide(x, 'balanced'));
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
  for (const policy of ['balanced', 'popular']) {
    let sum = 0;
    for (let seed = 1; seed <= 60; seed += 1) {
      const s = run(U, U.create({ seed }), (x) => x.phase === 'result', () => {}, (x) => Dopa.sim.decide(x, policy));
      sum += s.feed.filter((x) => x.major).length;
    }
    assert.ok(sum / 60 <= 63.3 / 2, `${policy} ${sum / 60}`);
  }
});

test('(7) 大事さを決めるのに乱数を引かない：isFollowed があってもなくても、引いた数・歌手の数値・文が同じ', () => {
  const { singers } = Dopa.singers.fromSeed(5);
  for (let seed = 1; seed <= 200; seed += 1) {
    const out = [undefined, (id) => id === singers[0].id, () => true].map((isFollowed) => {
      const rng = Dopa.rng.create(seed);
      const list = structuredClone(plain(singers));
      const r = C.rollAmbient(rng, list, 100, { surge: true, isFollowed });
      return plain([rng.save(), list, r.item && r.item.text]);
    });
    assert.deepEqual(out[1], out[0]);
    assert.deepEqual(out[2], out[0]);
  }
});
