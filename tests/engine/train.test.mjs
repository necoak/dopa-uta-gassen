// 育成スピン（phase train）のテスト（T-153。D-041。企画書2節「春・夏・秋に1回ずつ、注目する歌手を1組選んでスロットを回す。
// 選んだ歌手の勢い・人気が上がる（はずれでも下がらない）」・5節、docs/api.md 3節の注「予定のイベントのキーと phase の名前」・4.1節・
// 4.2節・5節「育成スピンの決まり」・6節 trainSpun・7節 view の train・9.5節「育成スピンの決め方」と秒数）。
// 期待する決まりは企画書・docs/api.md・docs/backlog.md「T-153 の完了条件」1〜6・10 から写す。
// 役の確率と幅は config の仮の値（T-154 で決める）なので、値そのものではなく「幅の中か」「下がらないか」「式と同じか」を見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, m5Values } = require('../helpers/engine.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const C = Dopa.calendar;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));

// docs/api.md 3節・4.2節（T-153 から11個。日付の順）と、それが開く phase（3節の注）
const SCHEDULED = ['budget', 'plan', 'trainSpring', 'sponsor', 'trainSummer', 'offer', 'trainAutumn', 'stage', 'announce', 'order', 'show'];
const PHASE_OF = { trainSpring: 'train', trainSummer: 'train', trainAutumn: 'train' };
const SEASON_OF = { trainSpring: 'spring', trainSummer: 'summer', trainAutumn: 'autumn' };
const SEASON_LABEL = { spring: '春', summer: '夏', autumn: '秋' };
const EVENT_LABEL = { trainSpring: '春の育成スピン', trainSummer: '夏の育成スピン', trainAutumn: '秋の育成スピン' };
const OUTCOMES = ['jackpot', 'win', 'small', 'miss']; // docs/api.md 3節の表
const FIELDS = ['popularity', 'buzz']; // trainSpun.changes の並び（人気 → 話題性）
const UNMOVED = ['id', 'name', 'genre', 'appearances', 'skill', 'stability', 'fee', 'feeJitter', 'reach'];
const dayOf = (key) => C.dayIndex(config.calendar.eventDates[key]);
const isScheduled = (e) => e.type === 'eventOpened' && !e.random && e.key !== 'cut';

function engineWith(patch) {
  const D = loadEngine();
  patch(D.config);
  return D;
}

// 役を1つに決めたエンジン（ほかの役の確率を 0）
function forced(key) {
  return engineWith((c) => {
    for (const o of c.train.outcomes) o.prob = o.key === key ? 1 : 0;
  });
}

// actions の先頭で進め、stop(state) が true になったら止める
function playUntil(E, state, stop, limit = 6000) {
  let s = state;
  for (let i = 0; i < limit; i += 1) {
    if (stop(s)) return s;
    const acts = E.actions(s);
    if (!acts.length) break;
    s = E.apply(s, acts[0]).state;
  }
  throw new Error('止まる点に着かない');
}

// その季節の育成スピンを開いたところ（回す前）
function toTrain(E, seed, eventKey) {
  return playUntil(E, E.create({ seed }), (s) => s.phase === 'train' && s.event && s.event.scheduled === eventKey && !s.train.spun);
}

function rankOf(v) {
  return Dopa.singers.rankOf(v);
}

// ---------------------------------------------------------------------------
// 完了条件1：予定のイベントが毎年11個、日付の順に開く。育成スピンの3つは phase train
// ---------------------------------------------------------------------------

test('1 予定のイベントは11個、日付の順。育成スピンの3つは config の日に eventOpened key train（random false・detail null）で開く', () => {
  assert.deepEqual(config.events.map((e) => e.key), SCHEDULED);
  for (const [k, label] of Object.entries(EVENT_LABEL)) assert.equal(config.events.find((e) => e.key === k).label, label);
  assert.deepEqual(config.train.seasons.map((s) => [s.key, s.label, s.event]), [
    ['spring', '春', 'trainSpring'],
    ['summer', '夏', 'trainSummer'],
    ['autumn', '秋', 'trainAutumn'],
  ]);
  for (const seed of [1, 2, 3, 77]) {
    let s = U.create({ seed });
    const opened = [];
    for (let i = 0; i < 6000 && s.phase !== 'result'; i += 1) {
      const r = U.apply(s, U.actions(s)[0]);
      for (const e of r.events) if (isScheduled(e)) opened.push({ e, after: r.state });
      s = r.state;
    }
    assert.equal(opened.length, SCHEDULED.length, `seed ${seed}`);
    opened.forEach(({ e, after }, i) => {
      const key = SCHEDULED[i];
      assert.equal(e.key, PHASE_OF[key] || key, `seed ${seed}：${i + 1}つ目`);
      assert.equal(e.day, dayOf(key), `${key} の日`);
      assert.equal(e.random, false);
      assert.equal(e.detail, null);
      if (PHASE_OF[key]) {
        assert.equal(after.phase, 'train');
        assert.equal(after.event.key, 'train', 'state.event.key は phase の名前');
        assert.equal(after.train.season, SEASON_OF[key]);
      }
    });
    // done は予定のイベントのキーで入る（phase の名前 train ではない。docs/api.md 3.2節）
    assert.deepEqual(plain(s.done), SCHEDULED);
  }
});

test('1 何年も：毎年、育成スピンの3つが春・夏・秋の順に1回ずつ開く（2年目・3年目も）', () => {
  // 更迭の年は「目標に届かず」に書き換えて続ける（見ているのは開く順だけ）
  let s = U.create({ seed: 31 });
  const seasons = {};
  for (let i = 0; i < 20000 && s.year <= 3; i += 1) {
    if (s.phase === 'result') {
      const x = plain(s);
      if (x.judged.verdict === 'fired') {
        x.judged.verdict = 'warned';
        x.missStreak = 1;
      }
      s = U.apply(x, { type: 'nextYear' }).state;
      continue;
    }
    const r = U.apply(s, U.actions(s)[0]);
    for (const e of r.events) if (e.type === 'trainSpun') (seasons[s.year] = seasons[s.year] || []).push(e.season);
    s = r.state;
  }
  for (const y of [1, 2, 3]) assert.deepEqual(seasons[y], ['spring', 'summer', 'autumn'], `${y}年目`);
});

test('1 育成スピンの日は、勝手に起きるものと勢い・人気の上下の抽選をしない（その日は乱数を引かない）', () => {
  for (const key of ['trainSpring', 'trainSummer', 'trainAutumn']) {
    for (const seed of [4, 5]) {
      // 育成スピンの前の日まで進めた state（year）から、1日だけ進める
      const before = playUntil(U, U.create({ seed }), (s) => s.phase === 'year' && U.view(s).next.key === key);
      const x = plain(before);
      x.day = dayOf(key) - 1;
      const r = U.apply(x, { type: 'advance' });
      assert.deepEqual(plain(r.events.map((e) => e.type)), ['advanced', 'eventOpened'], `${key} seed ${seed}`);
      assert.equal(r.state.day, dayOf(key));
      assert.equal(r.state.rng, x.rng, `${key}：その日は乱数を引かない`);
      // 比べ：予定のイベントのない日は、何も起きなくても抽選の乱数を引く（ambient.prob の chance）
      const y = plain(before);
      y.day = dayOf(key) - 2;
      const r2 = U.apply(y, { type: 'advance' });
      assert.notEqual(r2.state.rng, y.rng, '予定のない日は乱数を引く');
    }
  }
});

// ---------------------------------------------------------------------------
// 完了条件2：spinTrain は1回だけ。断られるもの
// ---------------------------------------------------------------------------

test('2 actions：回す前は顔ぶれの全員の spinTrain（view の singers と同じ人気の高い順、先頭は人気がいちばん高い歌手）。回したあとは proceed だけ', () => {
  const s = toTrain(U, 6, 'trainSpring');
  const v = U.view(s);
  assert.deepEqual(plain(U.actions(s)), plain(v.singers.map((x) => ({ type: 'spinTrain', singerId: x.id }))));
  assert.equal(U.actions(s)[0].singerId, v.singers[0].id);
  const top = Math.max(...s.singers.map((x) => x.popularity));
  assert.equal(s.singers.find((x) => x.id === U.actions(s)[0].singerId).popularity, top);
  const r = U.apply(s, U.actions(s)[3]);
  assert.deepEqual(plain(U.actions(r.state)), [{ type: 'proceed' }]);
});

test('2 rejected：回す前の proceed、2回目の spinTrain、顔ぶれにいない歌手（引退した歌手・ない id）', () => {
  const s = toTrain(U, 6, 'trainSummer');
  const check = (st, action, label) => {
    const before = JSON.stringify(st);
    const r = U.apply(st, action);
    assert.deepEqual(plain(r.events.map((e) => e.type)), ['rejected'], label);
    assert.equal(r.state, st, label);
    assert.equal(JSON.stringify(st), before, label);
  };
  check(s, { type: 'proceed' }, '回す前の proceed');
  check(s, { type: 'spinTrain', singerId: 'sg999' }, 'ない id');
  check(s, { type: 'spinTrain' }, 'singerId なし');
  // 引退した歌手：顔ぶれから外れ、farewells に残る（docs/api.md 3.2節）
  const x = plain(s);
  const gone = x.singers.pop();
  x.farewells.push({ id: gone.id, name: gone.name, year: x.year });
  check(x, { type: 'spinTrain', singerId: gone.id }, '引退した歌手');
  const spun = U.apply(s, { type: 'spinTrain', singerId: s.singers[0].id }).state;
  check(spun, { type: 'spinTrain', singerId: s.singers[0].id }, '2回目（同じ歌手）');
  check(spun, { type: 'spinTrain', singerId: s.singers[1].id }, '2回目（ほかの歌手）');
});

// ---------------------------------------------------------------------------
// 完了条件3：役の効き目。下げない、幅の中、ほかの数値は変わらない、ランクは数値から
// ---------------------------------------------------------------------------

test('3 どの役でも：人気・話題性は下がらず、上がる幅は役の幅の中（上限で止まるのは除く）。ほかの数値・相性・お金は変わらない。momentum を出さない', () => {
  const range = config.singer.statRange;
  let moved = 0;
  for (const key of OUTCOMES) {
    const E = forced(key).engine;
    const o = config.train.outcomes.find((x) => x.key === key);
    for (const seed of [6, 7]) {
      const s = toTrain(E, seed, 'trainSpring');
      for (const act of E.actions(s)) {
        const r = E.apply(s, act);
        assert.deepEqual(plain(r.events.map((e) => e.type)), ['trainSpun'], 'spinTrain は trainSpun だけ（fed・momentum なし）');
        const ev = r.events[0];
        assert.equal(ev.outcome, key);
        assert.equal(ev.season, 'spring');
        assert.equal(ev.singerId, act.singerId);
        assert.deepEqual(plain(ev.changes.map((c) => c.field)), FIELDS, 'いつも2行（人気 → 話題性）');
        const b = s.singers.find((q) => q.id === act.singerId);
        const a = r.state.singers.find((q) => q.id === act.singerId);
        for (const c of ev.changes) {
          const w = o[c.field];
          assert.equal(c.before, b[c.field]);
          assert.equal(c.after, a[c.field]);
          assert.ok(c.after >= c.before, `${key}：${c.field} が下がった ${c.before}→${c.after}`);
          assert.ok(c.after <= range[c.field][1], '幅の上限');
          const add = c.after - c.before;
          if (c.after < range[c.field][1]) assert.ok(add >= w[0] && add <= w[1], `${key}：${c.field} +${add} が [${w}] の外`);
          else assert.ok(add <= w[1], '上限で止まったときも幅の上より上がらない');
          if (key === 'miss') assert.equal(add, 0, 'はずれは変わらない');
          assert.equal(c.rankBefore, rankOf(c.before));
          assert.equal(c.rankAfter, rankOf(c.after));
          if (add > 0) moved += 1;
        }
        for (const k of UNMOVED) assert.deepEqual(a[k], b[k], `${k} は動かない`);
        // 選ばなかった歌手・相性・お金・暦は変わらない
        const others = (st) => plain(st.singers.filter((q) => q.id !== act.singerId));
        assert.deepEqual(others(r.state), others(s));
        assert.deepEqual(plain(r.state.relations), plain(s.relations));
        assert.deepEqual(plain(r.state.money), plain(s.money));
        assert.equal(r.state.day, s.day);
        assert.equal(r.state.phase, 'train');
      }
    }
  }
  assert.ok(moved > 0, '上がった数値がある（見ていることが空でない）');
});

test('3 ランク：上がった数値が境目を越えればランクが上がり、trainSpun.changes の rankAfter と view の result.rankUp に出る', () => {
  const E = forced('jackpot');
  const s = toTrain(E.engine, 8, 'trainSpring');
  // 人気が S の境目のすぐ下（境目 − 1）の歌手にする。大当たりの人気の幅の下は 1 以上なので、必ず S に上がる
  const sBorder = config.singer.ranks.find((r) => r.rank === 'S').min;
  const x = plain(s);
  const id = x.singers[x.singers.length - 1].id;
  x.singers[x.singers.length - 1].popularity = sBorder - 1;
  assert.ok(config.train.outcomes.find((o) => o.key === 'jackpot').popularity[0] >= 1);
  const r = E.engine.apply(x, { type: 'spinTrain', singerId: id });
  const c = r.events[0].changes[0];
  assert.equal(c.field, 'popularity');
  assert.equal(c.rankBefore, rankOf(sBorder - 1));
  assert.equal(c.rankAfter, 'S');
  const v = E.engine.view(r.state);
  assert.equal(v.train.result.rankUp, true);
  assert.equal(v.singers.find((q) => q.id === id).ranks.popularity, 'S', 'view の singers のランクも上がったあと');
  // はずれならランクは変わらず rankUp は false
  const m = forced('miss').engine;
  const r2 = m.apply(x, { type: 'spinTrain', singerId: id });
  assert.equal(m.view(r2.state).train.result.rankUp, false);
  for (const ch of r2.events[0].changes) assert.equal(ch.rankBefore, ch.rankAfter);
});

test('3 showRanks が false なら rankBefore・rankAfter は null、rankUp は false（docs/api.md 6節・7節。暫定）', () => {
  const E = engineWith((c) => {
    c.singer.showRanks = false;
    for (const o of c.train.outcomes) o.prob = o.key === 'jackpot' ? 1 : 0;
  }).engine;
  const s = toTrain(E, 8, 'trainSpring');
  const r = E.apply(s, E.actions(s)[5]);
  for (const ch of r.events[0].changes) {
    assert.equal(ch.rankBefore, null);
    assert.equal(ch.rankAfter, null);
  }
  assert.equal(E.view(r.state).train.result.rankUp, false);
});

// ---------------------------------------------------------------------------
// 完了条件4：秋は出場が決まった歌手を選べ、上がった人気はその年の本番に効く
// ---------------------------------------------------------------------------

test('4 秋の育成スピンでは出場が決まった歌手も選べる（春・夏・秋とも顔ぶれの全員）', () => {
  const s = toTrain(U, 9, 'trainAutumn');
  assert.ok(s.cast.length > 0, '秋には出場者がいる（打診のあと）');
  const ids = U.actions(s).map((a) => a.singerId);
  for (const c of s.cast) assert.ok(ids.includes(c.id), `${c.id}（出場が決まった歌手）を選べる`);
  assert.equal(ids.length, s.singers.length);
  const v = U.view(s);
  assert.ok(v.singers.some((q) => q.cast), 'view の singers の cast で出場者が分かる');
  const castId = s.cast[0].id;
  const r = U.apply(s, { type: 'spinTrain', singerId: castId });
  assert.equal(r.events[0].type, 'trainSpun');
  assert.equal(r.events[0].season, 'autumn');
});

test('4 秋に出場者の人気を上げると、その年の本番の視聴率の式にそのまま効く（同じ出来なら、その歌手の時間の数字が上がる）', () => {
  const E = forced('jackpot').engine;
  let checked = 0;
  for (const seed of [9, 10, 11]) {
    const s = toTrain(E, seed, 'trainAutumn');
    const id = s.cast[0].id;
    const spun = E.apply(s, { type: 'spinTrain', singerId: id }).state;
    const ch = spun.train.changes[0];
    if (ch.after === ch.before) continue; // 上限で止まった
    // 本番に入るところまで進め、A（上がったまま）と B（その歌手の人気だけスピンの前に戻す）で本番を同じ操作で歌う。
    // 出来の確率は歌唱力だけで決まり（show.gradeProbs）、乱数の引き方は同じなので、出来は同じになる
    const atShow = playUntil(E, spun, (x) => x.phase === 'show' && x.show && x.show.index === 0);
    if (!atShow.order.includes(id)) continue; // 降板した
    const b0 = plain(atShow);
    b0.singers.find((q) => q.id === id).popularity -= ch.after - ch.before;
    const sing = (st) => {
      let x = st;
      const performed = [];
      while (x.phase === 'show' && E.actions(x)[0].type === 'perform') {
        const r = E.apply(x, { type: 'perform' });
        for (const e of r.events) if (e.type === 'performed') performed.push(e);
        x = r.state;
      }
      return { performed, end: x };
    };
    const A = sing(atShow);
    const B = sing(b0);
    assert.deepEqual(A.performed.map((p) => p.grade), B.performed.map((p) => p.grade), '出来は同じ');
    const pa = A.performed.find((p) => p.singerId === id);
    const pb = B.performed.find((p) => p.singerId === id);
    assert.ok(pa.curve.every((pt, i) => pt.us >= pb.curve[i].us), 'その歌手の時間の数字は下がらない');
    assert.ok(pa.curve.some((pt, i) => pt.us > pb.curve[i].us), 'その歌手の時間の数字が上がる');
    assert.ok(A.end.show.ended.avgRating >= B.end.show.ended.avgRating);
    checked += 1;
  }
  assert.ok(checked > 0, '確かめたシードがある');
});

// ---------------------------------------------------------------------------
// 完了条件5（C6・C7）と、proceed の並び・view・next・秒数（完了条件10）
// ---------------------------------------------------------------------------

test('C6・C7：train で、出せる操作はどれも断られず、apply は state を書き換えず、同じ操作なら同じ結果、JSON で往復できる。view・actions は乱数を引かない', () => {
  for (const key of ['trainSpring', 'trainAutumn']) {
    const s0 = toTrain(U, 12, key);
    const s1 = U.apply(s0, U.actions(s0)[2]).state;
    for (const s of [s0, s1]) {
      const json = JSON.stringify(s);
      assert.deepEqual(JSON.parse(json), plain(s), 'JSON で往復できる');
      for (let i = 0; i < 3; i += 1) {
        U.view(s);
        U.actions(s);
      }
      assert.equal(JSON.stringify(s), json, 'view・actions は state を変えない（乱数を引かない）');
      for (const a of U.actions(s)) {
        const r = U.apply(s, a);
        assert.notEqual(r.events[0].type, 'rejected', `${a.type} ${a.singerId || ''}`);
        assert.equal(JSON.stringify(s), json, 'apply は渡した state を書き換えない');
        const again = U.apply(JSON.parse(json), a);
        assert.deepEqual(plain(again), plain(r), '同じ state と操作なら同じ結果');
      }
    }
  }
});

test('proceed：eventClosed（key train・next year・delta 0）→ fed（種類 singer・delta null。同じ一文）。お金を動かさず、cut に入らない。done に予定のイベントのキー', () => {
  for (const key of ['trainSpring', 'trainSummer', 'trainAutumn']) {
    for (const outcome of ['jackpot', 'miss']) {
      const E = forced(outcome).engine;
      const s = toTrain(E, 13, key);
      const spun = E.apply(s, E.actions(s)[0]).state;
      const r = E.apply(spun, { type: 'proceed' });
      assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed']);
      const [closed, fed] = r.events;
      assert.equal(closed.key, 'train');
      assert.equal(closed.next, 'year');
      assert.equal(closed.delta, 0);
      assert.ok(typeof closed.summary === 'string' && closed.summary.length > 0);
      assert.equal(fed.items.length, 1);
      assert.equal(fed.items[0].kind, 'singer');
      assert.equal(fed.items[0].delta, null);
      assert.equal(fed.items[0].text, closed.summary);
      assert.equal(fed.items[0].day, dayOf(key));
      const name = s.singers.find((q) => q.id === E.actions(s)[0].singerId).name;
      assert.ok(closed.summary.includes(name), '歌手の名前が入る');
      assert.ok(closed.summary.includes(SEASON_LABEL[SEASON_OF[key]]), '季節が入る');
      assert.equal(r.state.phase, 'year');
      assert.equal(r.state.train, null);
      assert.equal(r.state.event, null);
      assert.ok(r.state.done.includes(key), `done に ${key}`);
      assert.ok(!r.state.done.includes('train'), 'done に phase の名前は入らない');
      assert.deepEqual(plain(r.state.money), plain(spun.money));
      assert.equal(r.state.rng, spun.rng, 'proceed は乱数を引かない');
    }
  }
});

test('view：train は phase train のときだけ。季節・ラベル・役の確率の目安（U9）・結果・決めて先へ。next は次の予定のイベント（予定のイベントのキー）', () => {
  const s = toTrain(U, 14, 'trainSpring');
  const v = U.view(s);
  assert.equal(v.phase, 'train');
  assert.equal(v.train.season, 'spring');
  assert.equal(v.train.seasonLabel, '春');
  assert.equal(v.train.label, '春の育成スピン');
  assert.equal(v.train.spun, false);
  assert.equal(v.train.result, null);
  assert.equal(v.train.canProceed, false);
  assert.ok(v.train.blockers.length === 1 && typeof v.train.blockers[0] === 'string' && v.train.blockers[0].length > 0);
  assert.deepEqual(plain(v.train.odds.map((o) => o.key)), OUTCOMES);
  const sum = v.train.odds.reduce((a, o) => a + o.p, 0);
  assert.ok(Math.abs(sum - 1) < 1e-9);
  for (const o of v.train.odds) {
    const c = config.train.outcomes.find((x) => x.key === o.key);
    assert.equal(o.label, c.label);
    assert.equal(o.p, c.prob);
    assert.equal(o.pLabel, `${Math.round(c.prob * 100)}%`);
    assert.ok(typeof o.gain === 'string' && o.gain.length > 0);
  }
  assert.equal(v.train.odds.find((o) => o.key === 'miss').gain, '変わらない');
  // next：いま開いている春は除き、次はスポンサー営業
  assert.equal(v.next.key, 'sponsor');
  // ほかの phase では null
  assert.equal(U.view(U.create({ seed: 14 })).train, null);
  // 回したあと
  const r = U.apply(s, U.actions(s)[1]);
  const v1 = U.view(r.state);
  assert.equal(v1.train.spun, true);
  assert.equal(v1.train.canProceed, true);
  assert.deepEqual(plain(v1.train.blockers), []);
  const res = v1.train.result;
  assert.equal(res.singerId, U.actions(s)[1].singerId);
  assert.equal(res.outcome, r.events[0].outcome);
  assert.equal(res.outcomeLabel, config.train.outcomes.find((o) => o.key === res.outcome).label);
  assert.deepEqual(
    plain(res.changes.map((c) => [c.field, c.label, c.before, c.after, c.rankBefore, c.rankAfter])),
    plain(r.events[0].changes.map((c) => [c.field, config.ambient.fieldLabels[c.field], c.before, c.after, c.rankBefore, c.rankAfter])),
  );
  // view の singers は上がったあとの値。ギャラの相場は動かない（D-043）
  const sv = v1.singers.find((q) => q.id === res.singerId);
  assert.equal(sv.popularity, res.changes[0].after);
  assert.equal(sv.fee, v.singers.find((q) => q.id === res.singerId).fee);
});

test('next：育成スピンの前は次の育成スピン（trainSpring など・ラベル・日）を出し、閉じた・開いている育成スピンは出さない', () => {
  let s = U.create({ seed: 15 });
  const seen = [];
  for (let i = 0; i < 6000 && s.phase !== 'result'; i += 1) {
    const v = U.view(s);
    if (v.next && (seen.length === 0 || seen[seen.length - 1] !== v.next.key)) seen.push(v.next.key);
    if (v.next) {
      assert.equal(v.next.day, dayOf(v.next.key));
      assert.equal(v.next.label, config.events.find((e) => e.key === v.next.key).label);
      assert.ok(!s.done.includes(v.next.key), '閉じたものは出さない');
      if (s.event) assert.notEqual(v.next.key, s.event.scheduled || s.event.key, '開いているものは出さない');
      assert.notEqual(v.next.key, 'train', 'phase の名前は出さない');
    }
    s = U.apply(s, U.actions(s)[0]).state;
  }
  assert.deepEqual(seen, SCHEDULED, '次の予定は11個を日付の順にたどる');
});

test('秒数：spinTrain は counts.spins.train を1つ増やし、yearSeconds に trainSpin の秒数が入る（育成スピンを開いた回は opened にも入る）', () => {
  const s = toTrain(U, 16, 'trainSpring');
  const r = U.apply(s, U.actions(s)[0]);
  assert.equal(r.state.counts.spins.train, s.counts.spins.train + 1);
  // T-606（docs/api.md 11.3 (r2)・9.5節）：回したあとは知らせだけの画面なので、自分で戻る待ち noticeHold も1回ぶん足す
  // （前の期待：trainSpin だけ）
  assert.ok(Math.abs(U.yearSeconds(r.state) - U.yearSeconds(s) - (config.timing.trainSpin + config.timing.noticeHold)) < 1e-9);
  assert.ok(config.timing.trainSpin > 0);
  // 1年で3回
  const end = playUntil(U, U.create({ seed: 16 }), (x) => x.phase === 'result');
  assert.equal(end.counts.spins.train, 3);
  const zero = plain(end);
  zero.counts.spins.train = 0;
  assert.ok(Math.abs(U.yearSeconds(end) - U.yearSeconds(zero) - 3 * (config.timing.trainSpin + config.timing.noticeHold)) < 1e-9); // T-606：同じく noticeHold も
  assert.deepEqual(plain(U.create({ seed: 16 }).counts.spins), { budget: 0, offer: 0, search: 0, train: 0 });
});

// ---------------------------------------------------------------------------
// 完了条件6：乱数の順
// ---------------------------------------------------------------------------

test('6 乱数：spinTrain は weighted（役）→ 人気の幅 → 話題性の幅の3つを引く。はずれ（幅 [0, 0]）でも、上限で止まっても同じ3つ', () => {
  const range = config.singer.statRange;
  for (const key of [null, 'jackpot', 'miss']) {
    const D = key ? forced(key) : Dopa;
    const E = D.engine;
    for (const seed of [17, 18]) {
      const s = toTrain(E, seed, 'trainSummer');
      for (const capped of [false, true]) {
        const x = plain(s);
        const id = x.singers[0].id;
        if (capped) {
          x.singers[0].popularity = range.popularity[1];
          x.singers[0].buzz = range.buzz[1];
        }
        const r = E.apply(x, { type: 'spinTrain', singerId: id });
        const rng = D.rng.create(x.rng);
        const o = rng.weighted(D.config.train.outcomes, (q) => q.prob);
        rng.next();
        rng.next();
        assert.equal(r.state.rng, rng.save(), `${key || '本物'} seed ${seed} ${capped ? '上限' : ''}：3つ引く`);
        assert.equal(r.events[0].outcome, o.key, '役は最初の weighted');
        if (capped) for (const c of r.events[0].changes) assert.equal(c.after, c.before, '上限で止まる');
      }
    }
  }
});

test('6 乱数：create は乱数を足さない（顔ぶれと乱数の続きは Dopa.singers.fromSeed と同じ）。育成スピンの前の日までは、育成スピンのないエンジンと同じ state', () => {
  for (const seed of [1, 2, 3]) {
    const s = U.create({ seed });
    assert.equal(s.rng, Dopa.singers.fromSeed(seed).rng);
  }
  // 育成スピンを予定のイベントから外したエンジン（T-152 の暦）と、春の育成スピンの前の日までは同じ
  const NO = engineWith((c) => {
    c.events = c.events.filter((e) => !PHASE_OF[e.key]);
    for (const k of Object.keys(PHASE_OF)) delete c.calendar.eventDates[k];
  }).engine;
  for (const seed of [1, 2, 3]) {
    const stop = (x) => x.phase === 'year' && x.done.includes('plan');
    const a = playUntil(U, U.create({ seed }), stop);
    const b = playUntil(NO, NO.create({ seed }), stop);
    assert.deepEqual(plain(a), plain(b), `seed ${seed}`);
  }
});

// 1年目の結果（actions の先頭で回す）に着いたときの state.rng と平均視聴率（T-153 の実装で測った値。2026-12-14）。
// 乱数の順や育成スピンの決まりを変えたら変わる（変えたときは報告に書いて測り直す）
const RNG_AT_T153 = {
  7: { rng: 4132534206, avg: 23.5 },
  8: { rng: 2045203606, avg: 27.4 },
  9: { rng: 1357003040, avg: 30.2 },
};

test('6 乱数：1年目の結果までの state.rng と平均視聴率は、T-153 で測った固定の値と同じ', () => {
  // T-602（15.1）：固定の値は顔ぶれ24組・出場12組で測った値なので、T-601 までの値（m5Values）のエンジンで回す（乱数の引く順は変えていない）
  const M5 = engineWith(m5Values).engine;
  for (const [seed, want] of Object.entries(RNG_AT_T153)) {
    const s = playUntil(M5, M5.create({ seed: Number(seed) }), (x) => x.phase === 'result');
    assert.equal(s.rng, want.rng, `seed ${seed}`);
    assert.equal(s.judged.avgRating, want.avg, `seed ${seed}`);
  }
});

// ---------------------------------------------------------------------------
// 完了条件7・10：2つの AI
// ---------------------------------------------------------------------------

test('7 AI：train で、どちらの AI も actions の1つを返し（回す前は spinTrain、回したあとは proceed）、乱数を引かない。balanced と popular で違う歌手を選ぶことがある', () => {
  let differ = 0;
  let checked = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    for (const key of ['trainSpring', 'trainAutumn']) {
      const s = toTrain(U, seed, key);
      const json = JSON.stringify(s);
      const picks = {};
      for (const policy of ['balanced', 'popular']) {
        const a = Dopa.sim.decide(s, policy);
        assert.ok(U.actions(s).some((x) => JSON.stringify(x) === JSON.stringify(a)), `${policy}：actions の1つ`);
        assert.equal(a.type, 'spinTrain');
        picks[policy] = a.singerId;
        const spun = U.apply(s, a).state;
        assert.deepEqual(plain(Dopa.sim.decide(spun, policy)), { type: 'proceed' });
      }
      assert.equal(JSON.stringify(s), json, 'decide は state を変えない');
      if (picks.balanced !== picks.popular) differ += 1;
      checked += 1;
    }
  }
  assert.ok(differ > 0, `違う歌手を選ぶ場面がある（${differ}/${checked}）`);
});

test('7 AI：popular は人気が上限に届いていない歌手のうち人気がいちばん高い歌手。秋は出場が決まった歌手の中から。上限の歌手は選ばない', () => {
  const top = config.singer.statRange.popularity[1];
  const s = toTrain(U, 19, 'trainSpring');
  const x = plain(s);
  const v0 = U.view(x);
  // いちばん人気の歌手を上限にする
  x.singers.find((q) => q.id === v0.singers[0].id).popularity = top;
  const v = U.view(x);
  const want = v.singers.filter((q) => q.popularity < top)[0].id;
  assert.equal(Dopa.sim.decide(x, 'popular').singerId, want);
  assert.notEqual(Dopa.sim.decide(x, 'popular').singerId, v0.singers[0].id);
  // みな上限なら actions の先頭
  const all = plain(s);
  for (const q of all.singers) q.popularity = top;
  assert.deepEqual(plain(Dopa.sim.decide(all, 'popular')), plain(U.actions(all)[0]));
  // 秋：出場が決まった歌手の中で人気がいちばん高い歌手
  const a = toTrain(U, 19, 'trainAutumn');
  const va = U.view(a);
  const castTop = va.singers.filter((q) => q.cast && q.popularity < top)[0];
  assert.equal(Dopa.sim.decide(a, 'popular').singerId, castTop.id);
});

test('7 AI：balanced は打診の点（届く世代の埋まり具合 × 歌手の重み）がいちばん高い歌手。秋は出場が決まった歌手の中で、その歌手自身も出場者に数える', () => {
  const w = config.sim.balanced.offerWeights;
  const weight = (q) => q.popularity * w.popularity + q.skill * w.skill + q.buzz * w.buzz;
  for (const key of ['trainSpring', 'trainAutumn']) {
    for (const seed of [20, 21, 22]) {
      const s = toTrain(U, seed, key);
      const v = U.view(s);
      const gens = v.generations.length;
      const cover = new Array(gens).fill(0);
      for (const q of v.singers) if (q.cast) for (let g = 0; g < gens; g += 1) cover[g] += q.reach[g];
      const anyCast = v.singers.some((q) => q.cast);
      assert.equal(anyCast, key === 'trainAutumn', '春は出場者がいない・秋はいる');
      let best = null;
      for (const q of v.singers) {
        if (anyCast && !q.cast) continue;
        let fill = 0;
        for (let g = 0; g < gens; g += 1) fill += q.reach[g] / (1 + cover[g]);
        const score = fill * weight(q);
        if (!best || score > best.score) best = { id: q.id, score };
      }
      assert.equal(Dopa.sim.decide(s, 'balanced').singerId, best.id, `${key} seed ${seed}`);
    }
  }
});

test('sim：yearRow に trainSpins・trainRankUps・trainOutcomes、stats に trainRankUpRate・trainOutcomeDist', () => {
  const runs = Dopa.sim.many({ n: 3, mode: 'normal', policy: 'balanced', seedFrom: 1 });
  let spins = 0;
  let ups = 0;
  const outs = { jackpot: 0, win: 0, small: 0, miss: 0 };
  for (const r of runs) {
    for (const y of r.yearRows) {
      assert.equal(y.trainSpins, 3, '1年に3回');
      assert.ok(y.trainRankUps >= 0 && y.trainRankUps <= y.trainSpins);
      assert.deepEqual(plain(Object.keys(y.trainOutcomes)), OUTCOMES);
      assert.equal(Object.values(y.trainOutcomes).reduce((a, b) => a + b, 0), y.trainSpins);
      spins += y.trainSpins;
      ups += y.trainRankUps;
      for (const k of OUTCOMES) outs[k] += y.trainOutcomes[k];
    }
  }
  const st = Dopa.sim.stats(runs);
  assert.ok(Math.abs(st.trainRankUpRate - ups / spins) < 1e-12);
  assert.deepEqual(plain(Object.keys(st.trainOutcomeDist)), OUTCOMES);
  for (const k of OUTCOMES) assert.ok(Math.abs(st.trainOutcomeDist[k] - outs[k] / spins) < 1e-12);
});
