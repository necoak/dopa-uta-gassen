// 育成スピンを外したことのテスト（T-701。企画書16.1、docs/api.md 12.1、docs/backlog.md「T-701 の完了条件」1〜5。D-073）。
// (1) どこにも残っていない：config・Dopa・state・view・actions・イベント・sim・src/engine のコード（保存の「読んだら捨てる」だけは除く）
// (2) 5月〜10月に止まるのは、企画会議・スポンサー営業・声がけ会議（T-703）・打診・演出の発注と、勝手に起きるもの・ケチ進行だけ
// (3) 育成スピンの日だった5月26日・8月20日・10月5日も、ほかの日と同じく抽選をする（docs/api.md 4.2節の (3)(4)）
// (4) 歌手の数値は、できごと（勢い・人気の上下・週刊誌の報道・発表の話題性）でだけ動く。プレイヤーの操作では動かない
// (5) 乱数の順：5月の企画会議を閉じるまでは T-700 までと同じ state（固定の値）。育成スピンのない暦（T-152 まで）で測った固定の値と同じになることは
//     events・fee・result のテスト（RNG_AT_98B0BA9・NEXTYEAR_AT_00FE99F・RNG_AT_43A2F5F）が見る
// (6) 保存（7E4）：M6 の形の保存（3ba67a4 のエンジンが作った本物の文字列。fixtures/m6-save.json）から、壊れずに続けて遊べる

import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, engineFiles } = require('../helpers/engine.js');
const { withSpins } = require('../helpers/booking.js');
const { offerPlan, withPlan, dropPlan } = require('../helpers/plan.js'); // T-721（企画書16.9）
const M6 = require('./fixtures/m6-save.json');

const Dopa = loadEngine();
const U = Dopa.engine;
const C = Dopa.calendar;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const d = (month, day) => C.dayIndex({ month, day });
// 育成スピンの日だった日（T-700 までの calendar.eventDates）のうち、いまは予定のない日。5月26日は T-703（企画書16.2）で声がけ会議の日になったので外し、
// 代わりにスポンサー営業の日だった6月2日（T-703 で 5月19日へ動いた）を見る
const OLD_DAYS = [d(6, 2), d(8, 20), d(10, 5)];

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}
function quiet(c) {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
  c.guest.prob = 0;
  c.trouble.light.prob = 0;
  c.trouble.heavy.dayCap = 0;
  c.trouble.suspension.rate = 0; // T-706：活動自粛も止める
}
function lcg(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}
// 値の中に出てくるキーを全部集める
function keysOf(v, out = new Set()) {
  if (Array.isArray(v)) for (const x of v) keysOf(x, out);
  else if (v && typeof v === 'object') for (const k of Object.keys(v)) keysOf(v[k], out.add(k));
  return out;
}
// years 年分を AI か乱数で遊ぶ（onStep(before, action, result) を毎回呼ぶ）
function play(D, state, { way = 'balanced', years = 1, seed = 1, stop, onStep } = {}) {
  const rand = lcg(seed * 131 + 5);
  const until = state.year + years;
  let s = state;
  for (let i = 0; i < 20000 && s.year < until && s.phase !== 'ending' && !(stop && stop(s)); i += 1) {
    const acts = D.engine.actions(s);
    let a = acts[0];
    if (way === 'random') a = s.phase === 'result' ? acts[0] : acts[Math.floor(rand() * acts.length)];
    else if (way !== 'first') a = D.sim.decide(s, way);
    const r = D.engine.apply(s, a);
    assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(a)}`);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}
const WAYS = ['first', 'balanced', 'popular', 'random'];

// ---------------------------------------------------------------------------
// (1) 残っていない
// ---------------------------------------------------------------------------

test('(1) 育成スピンがどこにもない：Dopa.train・phase・操作・イベント・state と view のキー・sim の行（2年分をいろいろな歩き方で）', () => {
  assert.equal('train' in Dopa, false);
  const seen = { phases: new Set(), actions: new Set(), events: new Set(), keys: new Set() };
  for (let seed = 1; seed <= 12; seed += 1) {
    play(Dopa, U.create({ seed }), {
      way: WAYS[seed % 4],
      years: 2,
      seed,
      onStep: (before, a, r) => {
        for (const x of U.actions(r.state)) seen.actions.add(x.type);
        for (const e of r.events) {
          seen.events.add(e.type);
          if (e.type === 'eventOpened') seen.events.add(e.key);
        }
        if (r.state.phase !== before.phase) {
          seen.phases.add(r.state.phase);
          keysOf(plain(r.state), seen.keys);
          keysOf(plain(U.view(r.state)), seen.keys);
        }
      },
    });
  }
  const row = Dopa.sim.playRun({ seed: 1, mode: 'normal', policy: 'balanced' });
  keysOf(plain(row), seen.keys);
  keysOf(plain(Dopa.sim.stats([row])), seen.keys);
  for (const [name, set] of Object.entries(seen)) {
    assert.ok(set.size > 5, name);
    for (const k of set) assert.ok(!/train/i.test(k), `${name} に ${k}`);
  }
  assert.ok(config.events.every((e) => !/train/i.test(e.key))); // T-734：phase の名前と違う予定のイベント（scheduled）は、出演交渉の8月・9月の回だけ
});

test('(1) src/engine のコード（コメントを除く）に train と「育成」がない。残るのは保存の「読んだら捨てる」の2行だけ', () => {
  const left = [];
  for (const file of engineFiles()) {
    assert.ok(!/train/.test(file.split('/').pop()), file);
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      const code = line.replace(/(^|\s)\/\/.*$/, '');
      if (/train|育成/i.test(code)) left.push(`${file.split('/').pop()}: ${code.trim()}`);
    }
  }
  assert.deepEqual(left.map((x) => x.split(':')[0]), ['save.js', 'save.js'], left.join('\n'));
});

// ---------------------------------------------------------------------------
// (2) 年の中で止まるところ
// ---------------------------------------------------------------------------

test('(2) 5月〜10月に止まるのは、企画会議・スポンサー営業・声がけ会議・打診・演出の発注と、勝手に起きるもの・ケチ進行だけ', () => {
  const byKey = {};
  for (let seed = 1; seed <= 24; seed += 1) {
    const opened = [];
    play(Dopa, U.create({ seed }), {
      way: WAYS[seed % 4],
      seed,
      onStep: (before, a, r) => {
        for (const e of r.events) if (e.type === 'eventOpened' && e.day >= d(5, 1) && e.day <= d(10, 31)) opened.push(e);
      },
    });
    assert.deepEqual(opened.filter((e) => !e.random && e.key !== 'cut').map((e) => e.scheduled || e.key), ['plan', 'sponsor', 'booking', 'summer', 'trend', 'offer', 'stage'], `seed ${seed}`);
    for (const e of opened) byKey[e.key] = (byKey[e.key] || 0) + 1;
  }
  for (const k of Object.keys(byKey)) assert.ok(['plan', 'sponsor', 'booking', 'offer', 'stage', 'news', 'guest', 'trouble', 'cut'].includes(k), k);
});

test('(2) 次の予定：企画会議を閉じるとスポンサー営業、スポンサー営業を閉じると出演交渉、出演交渉の3回目を閉じると歌手の打診、打診を閉じると演出の発注', () => {
  const Q = engineWith(quiet);
  const got = {};
  play(Q, Q.engine.create({ seed: 4 }), {
    way: 'first',
    onStep: (before, a, r) => {
      const closed = r.events.find((e) => e.type === 'eventClosed');
      if (closed && Q.engine.view(r.state).next) got[closed.key] = Q.engine.view(r.state).next.key;
    },
  });
  assert.equal(got.plan, 'sponsor');
  assert.equal(got.sponsor, 'booking'); // T-703（企画書16.2）。前の期待：offer
  assert.equal(got.booking, 'offer');
  assert.equal(got.offer, 'stage');
});

// ---------------------------------------------------------------------------
// (3) 育成スピンの日だった3日の抽選
// ---------------------------------------------------------------------------

test('(3) (4) の抽選：6月2日・8月20日・10月5日にも、勢い・人気の上下か世の中の動きが流れる（毎日必ず起きるエンジンで）', () => {
  const D = engineWith((c) => {
    quiet(c);
    c.ambient.prob = 1;
  });
  const N = 20;
  const hit = Object.fromEntries(OLD_DAYS.map((x) => [x, 0]));
  for (let seed = 1; seed <= N; seed += 1) {
    const s = play(D, D.engine.create({ seed }), { way: 'first', stop: (x) => x.phase === 'result' });
    for (const day of OLD_DAYS) if (s.feed.some((x) => x.day === day && (x.kind === 'singer' || x.kind === 'world'))) hit[day] += 1;
  }
  // 上限・下限で動かなかった日は行が出ない（宿題 H-008 (1)）ので、全部の年とは限らない
  for (const day of OLD_DAYS) assert.ok(hit[day] >= N * 0.8, `${C.dateLabel(day)} ${hit[day]}/${N}`);
});

test('(3) (3) の抽選：8月20日にスポンサーの好調、10月5日に降板が起きうる（毎日必ず起きるエンジンで、前の日から1歩進める）', () => {
  const Q = engineWith(quiet);
  const BOOM = engineWith((c) => {
    quiet(c);
    c.news.boom.prob = 1;
  }).engine;
  const HEAVY = engineWith((c) => {
    quiet(c);
    Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 1, maxPerYear: 1 });
  }).engine;
  const at = (key, day) => Object.assign(plain(play(Q, Q.engine.create({ seed: 5 }), { way: 'balanced', stop: (x) => x.done.includes(key) && x.phase === 'year' })), { day });
  const news = BOOM.apply(at('sponsor', d(8, 19)), { type: 'advance' }).events.find((e) => e.type === 'eventOpened');
  assert.deepEqual([news.key, news.day, news.random], ['news', d(8, 20), true]);
  const trouble = HEAVY.apply(at('offer', d(10, 4)), { type: 'advance' }).events.find((e) => e.type === 'eventOpened');
  assert.deepEqual([trouble.key, trouble.day, trouble.random], ['trouble', d(10, 5), true]);
});

// ---------------------------------------------------------------------------
// (4) 歌手の数値が動くところ
// ---------------------------------------------------------------------------

test('(4) 年の中の歌手の数値：advance のほかの操作では動かない。advance で動くのは momentum・週刊誌の報道・発表の話題性の分だけ', () => {
  const by = { momentum: 0, tabloid: 0, announce: 0 };
  let actions = 0;
  for (let seed = 1; seed <= 24; seed += 1) {
    play(Dopa, U.create({ seed }), {
      way: WAYS[seed % 4],
      seed,
      onStep: (before, a, r) => {
        if (a.type === 'nextYear') return;
        if (a.type !== 'advance') {
          assert.deepEqual(plain(r.state.singers), plain(before.singers), `${before.phase} ${a.type}`);
          actions += 1;
          return;
        }
        // momentum のとおりに写してから、残りの差を見る。残ってよいのは話題性だけで、発表に入ったときの出場者か、報道の行に名前のある歌手
        const want = plain(before.singers);
        const at = (id) => want.find((x) => x.id === id);
        const lines = r.events.filter((e) => e.type === 'fed').flatMap((e) => plain(e.items)).filter((x) => x.kind === 'trouble');
        for (const e of r.events) {
          if (e.type !== 'momentum') continue;
          at(e.singerId)[e.field] += e.after - e.before;
          by.momentum += 1;
        }
        // T-704（企画書16.7。D-075 H1）：急上昇した歌手だけ、相場も上がる（前の期待：相場は年の途中で動かない）
        for (const e of r.events) if (e.type === 'surged') at(e.singerId).fee = e.fee.after;
        const announced = r.events.some((e) => e.type === 'eventOpened' && e.key === 'announce');
        for (const s of plain(r.state.singers)) {
          const w = at(s.id);
          if (s.buzz !== w.buzz) {
            const cast = announced && r.state.cast.some((c) => c.id === s.id);
            const line = lines.some((x) => x.text.includes(s.name));
            assert.ok(cast || line, `seed ${seed} ${s.id} 話題性 ${w.buzz}→${s.buzz}`);
            by[cast ? 'announce' : 'tabloid'] += 1;
            w.buzz = s.buzz;
          }
          assert.deepEqual(s, w, `seed ${seed}`);
        }
      },
    });
  }
  assert.ok(actions > 1000 && Object.values(by).every((n) => n > 0), JSON.stringify(by));
});

// ---------------------------------------------------------------------------
// (5) 乱数の順
// ---------------------------------------------------------------------------

// 企画会議を閉じたとき（5月12日。balanced の AI）の state.rng と、state（train と counts.spins.train を除く）の sha256 の頭16桁。
// T-700 まで（29f7936）のエンジンで測った値
const PLAN_AT_29F7936 = {
  1: { rng: 3960108712, hash: 'f3a9cabff047ab49' },
  2: { rng: 3456155437, hash: 'a403eec6191a66ca' },
  3: { rng: 1496707231, hash: 'a54699c4adb97f02' },
  4: { rng: 360918286, hash: '7d6f7aaeca9ce675' },
};

const TARGET_M6 = 31.5; // T-708 より前の1年目の目標（producer.targetStart。いまは 33.0）

// T-723 より前の予算会議の当たりやすさ（budgetMeeting.odds の weights）。動いたのは値だけなので、前の値のエンジンで比べる
const BEFORE_T723 = loadEngine();
BEFORE_T723.config.budgetMeeting.odds.find((o) => o.key === 'even').weights = [0.3, 0.7, 1, 1.2, 1.8];
// T-734 より前の、世の中の動きの文（夏フェス・流行りと食いちがう3つを、数を変えずに替えた）
BEFORE_T723.config.ambient.world.splice(3, 3, '街では昭和歌謡が静かなブーム', '夏フェスで2010年代の曲が大合唱', '短い動画で90年代の曲がはやっている');

test('(5) 乱数の順：企画会議を閉じるまでは、育成スピンを外す前と同じ state', () => {
  const U = BEFORE_T723.engine;
  for (const [seed, want] of Object.entries(PLAN_AT_29F7936)) {
    // T-721（企画書16.9）：前と同じ3つずつの企画と司会を、前の balanced と同じ選び方（平成リバイバルと、払える中でいちばん高い司会）で決める
    const p = play(BEFORE_T723, offerPlan(U.create({ seed: Number(seed) })), { stop: (x) => x.phase === 'plan' });
    p.draft = { theme: 'heisei', host: p.draft.host };
    const host = U.view(p).plan.hosts.find((h) => h.cost <= U.view(p).budget.left - U.view(p).budget.total * config.sim.reserve);
    p.draft.host = host.id;
    const s = play(BEFORE_T723, U.apply(p, { type: 'proceed' }).state, { stop: (x) => x.phase === 'year' });
    dropPlan(s);
    assert.equal(s.day, d(5, 12));
    assert.equal(s.rng, want.rng, `seed ${seed}`);
    // T-703 で足したキー（声がけ。企画会議のあとはまだ空）を除いて比べる
    assert.deepEqual([s.booking, plain(s.bookings)], [null, []]);
    delete s.booking;
    delete s.bookings;
    assert.deepEqual(plain(s.grudges), []); // T-704 で足したキー（約束を破られた歌手）も同じ
    delete s.grudges;
    assert.deepEqual(plain(s.surged), []); // D-079 で足したキー（今年の話題）も同じ
    delete s.surged;
    assert.deepEqual(plain(s.retiring), []); // T-705 で足したキー（引退を宣言した歌手）も同じ
    delete s.retiring;
    assert.deepEqual(plain(s.suspended), []); // T-706 で足したキー（活動自粛になった歌手）も同じ
    delete s.suspended;
    assert.deepEqual(plain(s.binds), []); // T-707 で足したキー（スポンサーの縛り）も同じ
    delete s.binds;
    assert.deepEqual(plain(s.broken), []); // T-707（縛りを破って降りられたスポンサー）も同じ
    delete s.broken;
    assert.deepEqual([s.counts.spins.booking, s.counts.spins.bookingReach], [0, 0]); // T-716 で足した数（出演交渉で回した組・リーチの組）も同じ
    delete s.counts.spins.booking;
    delete s.counts.spins.bookingReach;
    // T-722 で足した、年の始めの「今年の空気：…」の行と、企画の行のかっこの中（空気の上乗せ）も除く
    assert.equal(s.feed.filter((x) => x.text.startsWith('今年の空気：')).length, 1);
    s.feed = s.feed.filter((x) => !x.text.startsWith('今年の空気：')).map((x) => Object.assign(x, { text: x.text.replace(/（今年の空気に合う .*）$/, '') }));
    // T-609 で足した履歴の行の大事さ（major・alert）を除けば、行も前と同じ
    s.feed = s.feed.map(({ major, alert, ...x }) => (assert.deepEqual([typeof major, typeof alert], ['boolean', 'boolean']), x));
    assert.equal(s.target, config.producer.targetStart);
    s.target = TARGET_M6; // T-708 で動いたのは値だけなので、前の値に戻して比べる
    assert.equal(createHash('sha256').update(JSON.stringify(s)).digest('hex').slice(0, 16), want.hash, `seed ${seed}`);
  }
});

// ---------------------------------------------------------------------------
// (6) 保存（7E4）
// ---------------------------------------------------------------------------

test('(6) M6 の形の保存（1年目・3年目の始め）：broken でなく、train を捨てて読める。ほかは何も変わらず、乱数を引かず、渡した run を書き換えない。版 v は 1 のまま', () => {
  for (const [key, year] of [['year1', 1], ['year3', 3]]) {
    const parsed = Dopa.save.parse(M6[key]);
    assert.equal(parsed.broken, false);
    const run = plain(parsed.run);
    assert.ok('train' in run && 'train' in run.counts.spins, '足場：M6 の形（train のキーがある）');
    assert.equal(run.year, year);
    const before = JSON.stringify(parsed.run);
    const s = Dopa.save.resume(parsed.run);
    assert.ok(s, `${key} が読めない`);
    assert.equal(JSON.stringify(parsed.run), before);
    assert.equal(s.v, 1);
    assert.equal(s.v, config.storage.stateVersion);
    delete run.train;
    delete run.counts.spins.train;
    assert.ok(!('bookings' in run) && !('booking' in run), '足場：M6 の形には声がけのキーがない');
    Object.assign(run, { bookings: [], booking: null, grudges: [], surged: [], retiring: [], suspended: [], binds: [], broken: [] });
    withPlan(Dopa, withSpins(run)); // T-716（counts.spins の2つ）・T-721（企画会議の3つのキー）
    // T-703・T-704・D-079・T-705・T-706・T-707（docs/api.md 12.6）：足りないキーは年の始めの値で埋める
    assert.deepEqual(plain(s), run);
    // いちど書き直せば、いまの形の保存（train なし）になり、同じものに読める
    const again = Dopa.save.parse(Dopa.save.serialize({ best: parsed.best, run: Dopa.save.toRun(s) }));
    assert.equal(again.broken, false);
    assert.deepEqual(plain(again.best), plain(parsed.best), '最高記録はそのまま');
    assert.deepEqual(plain(Dopa.save.resume(again.run)), run);
  }
  // 1年目の始めの保存は、いまのエンジンの create と同じ state になる（目標だけは、保存したときの値のまま。T-708）
  assert.deepEqual(plain(Dopa.save.resume(Dopa.save.parse(M6.year1).run)), Object.assign(plain(U.create({ seed: 3 })), { target: TARGET_M6 }));
});

test('(6) M6 の形の保存から続けて1年遊べる（4つの歩き方）：断られず、次の年の始めも保存でき、育成スピンに一度も入らない', () => {
  let nextYears = 0;
  for (const key of ['year1', 'year3']) {
    for (const way of WAYS) {
      const s = Dopa.save.resume(Dopa.save.parse(M6[key]).run);
      const opened = [];
      const end = play(Dopa, s, {
        way,
        seed: 7,
        onStep: (before, a, r) => {
          for (const e of r.events) if (e.type === 'eventOpened' && !e.random && e.key !== 'cut') opened.push(e.scheduled || e.key);
          U.view(r.state);
        },
      });
      assert.deepEqual(opened, config.events.map((e) => e.key), `${key} ${way}`);
      if (end.phase === 'ending') continue;
      assert.equal(end.year, s.year + 1);
      assert.deepEqual(plain(Dopa.save.resume(Dopa.save.toRun(end))), plain(end));
      nextYears += 1;
    }
  }
  assert.ok(nextYears >= 4, `次の年まで続いた ${nextYears}`);
});

test('(6) 育成スピンの途中で閉じたとき：残っているのは年の始めの保存なので、その年の4月1日から続けられる。途中の state そのものは run にならず、渡されても null（例外を投げない）', () => {
  assert.equal(M6.spinning.phase, 'train', '足場');
  assert.equal(M6.spun.train.spun, true, '足場');
  for (const mid of [M6.spinning, M6.spun]) {
    assert.equal(Dopa.save.toRun(mid), null);
    assert.equal(Dopa.save.resume(mid), null);
    const parsed = Dopa.save.parse(Dopa.save.serialize({ best: null, run: mid }));
    assert.equal(Dopa.save.resume(parsed.run), null);
    // 同じ年の始めの保存からは続けられる
    const s = Dopa.save.resume(Dopa.save.parse(M6.year3).run);
    assert.equal(s.year, mid.year);
    assert.equal(s.day, 0);
  }
  // train に中身が残った年の始めの run も、中を見ずに捨てて読む（1年目の train に育成スピンの記録が入っていても）
  const run = plain(Dopa.save.parse(M6.year3).run);
  const want = plain(Dopa.save.resume(run));
  for (const junk of [M6.spun.train, 5, 'x', [1]]) {
    assert.deepEqual(plain(Dopa.save.resume(Object.assign(plain(run), { train: junk }))), want);
  }
  for (const n of [3, null, 'x']) {
    const r = plain(run);
    r.counts.spins.train = n;
    assert.deepEqual(plain(Dopa.save.resume(r)), want);
  }
});
