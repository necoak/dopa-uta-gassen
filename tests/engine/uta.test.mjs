// ドパ歌のエンジンの入口（Dopa.engine）のテスト（T-103：入口4つ・暦（advance）・履歴。docs/api.md 3節〜7節・13節、D-009・D-014・D-017）。
// 期待する決まり（イベントの順、進み方の切りかわり、イベントの並び、view の項目）は docs/api.md から写す。
// 日付・確率は config の仮の値なので、値そのものより決まりを見る。共通の完了条件 C6（純粋）・C7（actions は断られない）もここで見る。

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

const LAST = 274; // docs/api.md 3節「暦」
// docs/api.md 13.1。画面が開く予定のイベントは、抽選の5つと本番（T-806。T-802b では本番だけ）。キーは、開く phase（eventOpened.key）と同じ名前
const DRAWS = ['plan', 'sponsor', 'host', 'cast', 'stage'];
const EVENT_ORDER = DRAWS.concat('show');
const FEED_KINDS = ['month', 'world', 'singer', 'event', 'trouble']; // docs/api.md 3節
const d = (month, day) => C.dayIndex({ month, day });
const dateOfKey = (key) => C.dayIndex(config.calendar.eventDates[key]);
const ANNOUNCE = dateOfKey('announce');
const DEC24 = d(12, 24);
const DEC25 = d(12, 25);

// 1つ目の出せる操作を選び続ける（素通りだけで進める）。onStep(before, action, result) を毎回呼ぶ。
// 年が untilYear を越えるか、until(state) が true になるか、steps 回で止める
function run(state, { untilYear, until, steps = 2000, onStep, pickAction } = {}) {
  let s = state;
  for (let i = 0; i < steps; i += 1) {
    if (untilYear !== undefined && s.year > untilYear) break;
    if (until && until(s)) break;
    const acts = U.actions(s);
    if (!acts.length) break;
    const a = pickAction ? pickAction(acts, i) : acts[0];
    const r = U.apply(s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}

// 1年を素通りで回し、イベントを全部集める
function playYear(seed) {
  const all = [];
  const end = run(U.create({ seed }), {
    untilYear: 1,
    onStep: (before, action, r) => all.push({ before, action, events: r.events, after: r.state }),
  });
  return { all, end };
}

// ---------------------------------------------------------------------------
// 完了条件1：入口4つと create
// ---------------------------------------------------------------------------

test('入口：Dopa.engine に create・apply・view・actions・yearSeconds がある。M1 の仮の名前空間（uta）と見本のエンジンはない（T-201。D-009）', () => {
  for (const k of ['create', 'apply', 'view', 'actions', 'yearSeconds']) assert.equal(typeof U[k], 'function', k);
  assert.equal('uta' in Dopa, false, 'M1 の仮の名前空間（uta）が残っている');
  assert.equal(Dopa.engine.create({ seed: 1 }).phase, 'year', 'Dopa.engine の create がドパ歌の state（year）でない');
  assert.equal(Dopa.engine.create({ seed: 1 }).game, 'uta');
});

test('create：1年目の4月1日の year（day 0）。イベントを返さない（state だけ）', () => {
  const s = U.create({ seed: 11 });
  assert.equal(s.phase, 'year');
  assert.equal(s.day, 0);
  assert.equal(s.year, 1);
  assert.equal(s.events, undefined, 'state にイベントを混ぜない');
  assert.equal(s.mode, 'normal');
  const v = U.view(s);
  assert.equal(v.phase, 'year');
  assert.equal(v.date.label, '4月1日');
  assert.deepEqual(plain(v.feed), []);
  assert.deepEqual(plain(U.actions(s)), [{ type: 'advance' }]);
});

test('create：顔ぶれは T-102 の関数（Dopa.singers）でシードから作る。同じシードで同じ、違うシードで違う', () => {
  for (const seed of [1, 2, 'abc']) {
    const s = U.create({ seed });
    const r = Dopa.singers.fromSeed(seed);
    assert.deepEqual(plain(s.singers), plain(r.singers));
    assert.deepEqual(plain(s.relations), plain(r.relations));
    assert.equal(s.nextSingerId, r.nextId);
    assert.equal(s.rng, r.rng, '乱数の続きも同じ');
  }
  assert.deepEqual(plain(U.create({ seed: 5 })), plain(U.create({ seed: 5 })));
  assert.notDeepEqual(plain(U.create({ seed: 5 }).singers), plain(U.create({ seed: 6 }).singers));
});

// ---------------------------------------------------------------------------
// 完了条件2・3・9：advance、予定のイベントの順と日付、本番、次の年
// ---------------------------------------------------------------------------

test('1年：先頭の操作だけで進めると、抽選の5つがその日付で順に開き、12月31日に show が開く（showStarted が最後）', () => {
  for (const seed of [1, 2, 3, 77, 'x']) {
    const { all } = playYear(seed);
    const opened = all.flatMap((step) => step.events.filter((e) => e.type === 'eventOpened'));
    assert.deepEqual(plain(opened), EVENT_ORDER.map((key) => ({ type: 'eventOpened', key, day: dateOfKey(key), random: false, detail: null })), `seed ${seed}`);
    const showStep = all.find((s) => s.events.some((e) => e.type === 'showStarted'));
    const types = showStep.events.map((e) => e.type);
    assert.equal(types[types.length - 1], 'showStarted', 'showStarted は最後');
    assert.equal(types[types.length - 2], 'eventOpened');
    assert.equal(showStep.after.day, LAST);
    assert.equal(showStep.after.phase, 'show');
  }
});

test('1年：イベントが開いたら、その phase に入って止まる（advance は出せず、そのイベントの操作だけ）', () => {
  let seen = 0;
  for (const step of playYear(9).all) {
    const open = step.events.find((e) => e.type === 'eventOpened');
    if (!open) continue;
    seen += 1;
    assert.equal(step.after.phase, open.key);
    assert.equal(step.after.day, open.day, '開いた日で止まる');
    assert.deepEqual(plain(U.actions(step.after)), [{ type: open.key === 'show' ? 'perform' : 'draw' }]);
    const r = U.apply(step.after, { type: 'advance' });
    assert.equal(r.events[0].type, 'rejected');
    assert.equal(r.state, step.after);
  }
  assert.equal(seen, EVENT_ORDER.length);
});

test('1年：抽選は proceed で閉じて（eventClosed → fed）次の抽選へ直に進む。本番は proceed で閉じて（eventClosed → fed → yearJudged）result、nextYear で2年目の4月1日', () => {
  const { all, end } = playYear(4);
  const closes = all.filter((step) => step.action.type === 'proceed');
  assert.deepEqual(plain(closes.map((step) => step.before.phase)), EVENT_ORDER);
  closes.forEach((step, i) => {
    const key = EVENT_ORDER[i];
    const next = [...DRAWS.slice(1), 'year', 'result'][i]; // 抽選のあいだは year に戻らない（13.1）
    // 本番のあとは判定と、目標に届いた年だけ引き直し券（13.5）。抽選のあとは、次の抽選が開く
    const after = key === 'show' ? ['yearJudged'].concat(step.after.judged.met ? ['ticketsChanged'] : []) : next === 'year' ? [] : ['eventOpened'];
    assert.deepEqual(plain(step.events.map((e) => e.type)), ['eventClosed', 'fed', ...after]);
    const [closed, fed] = step.events;
    assert.deepEqual([closed.key, closed.next, step.after.phase], [key, next, next]);
    assert.ok(typeof closed.summary === 'string' && closed.summary.length > 0);
    assert.equal(fed.items.length, 1);
    assert.equal(fed.items[0].text, closed.summary, 'fed にも同じ行');
    assert.equal(fed.items[0].day, step.before.day, '閉じた日の行');
  });
  const resultStep = all.find((s) => s.before.phase === 'result');
  assert.deepEqual(plain(U.actions(resultStep.before)), [{ type: 'nextYear' }]);
  // T-110：新人がいれば yearStarted に続けて debuted（docs/api.md 6節の並び）
  const debut = resultStep.events.find((e) => e.type === 'debuted');
  assert.deepEqual(plain(resultStep.events.map((e) => e.type)), debut ? ['yearStarted', 'debuted'] : ['yearStarted']);
  const ys = resultStep.events[0];
  assert.equal(ys.year, 2);
  assert.equal(ys.target, end.target);
  assert.deepEqual(plain(ys.farewell), []);
  assert.equal(end.year, 2);
  assert.equal(end.phase, 'year');
  assert.equal(end.day, 0);
  const v = U.view(end);
  assert.deepEqual(plain(v.feed), [], '履歴は空');
  assert.equal(v.next.key, DRAWS[0]);
  // 顔ぶれは年をまたいで残る（T-110 から、出場回数・数値は育ち、新人が加わる。2年目の始めは引退がない（1年目にほのめかしがない）ので、去年の全員がいる）
  const ids = end.singers.map((x) => x.id);
  for (const x of resultStep.before.singers) assert.ok(ids.includes(x.id), `${x.id} が残る`);
  assert.equal(end.singers.length, resultStep.before.singers.length + (debut ? debut.singerIds.length : 0));
});

test('何年も：毎年、予定のイベントが同じ順で開く（3年）', () => {
  // いまの視聴率では2年目で更迭になるので、3年目まで続くように、このテストのエンジンだけ目標を下げる（足場）
  const E = loadEngine();
  E.config.producer.targetStart = 0;
  let s = E.engine.create({ seed: 27 });
  const got = {};
  while (s.year <= 3) {
    const year = s.year;
    const r = E.engine.apply(s, E.engine.actions(s)[0]);
    for (const e of r.events) if (e.type === 'eventOpened') (got[year] = got[year] || []).push(e.key);
    s = r.state;
  }
  assert.deepEqual(got, { 1: EVENT_ORDER, 2: EVENT_ORDER, 3: EVENT_ORDER });
});

test('歩み：月ごとは4月〜出場歌手の発表の日、週ごとは発表の翌日〜12月24日、日ごとは12月25日〜31日。月ごとの1歩は、最初の抽選へ飛ぶ1歩のほかは月をまたがない', () => {
  const { all, end } = playYear(14);
  const count = { month: 0, week: 0, day: 0 };
  for (const step of all) {
    const adv = step.events.find((e) => e.type === 'advanced');
    if (!adv) continue;
    assert.equal(step.events[0].type, 'advanced', 'advanced が最初');
    count[adv.period] += 1;
    assert.equal(adv.from, step.before.day);
    assert.equal(adv.to, step.after.day);
    assert.ok(adv.to > adv.from);
    assert.equal(adv.period, C.periodOf(adv.from + 1));
    if (adv.from === 0) {
      assert.deepEqual([adv.period, adv.to], ['month', dateOfKey(DRAWS[0])], '4月1日の1歩は、最初の抽選の日へ飛ぶ（13.1）');
    } else if (adv.period === 'month') {
      assert.ok(adv.to <= ANNOUNCE, `月ごとの歩みが発表の日を越えた ${adv.from}→${adv.to}`);
      assert.equal(C.dateOf(adv.from + 1).monthIndex, C.dateOf(adv.to).monthIndex, '月をまたがない');
    } else if (adv.period === 'week') {
      assert.ok(adv.from >= ANNOUNCE && adv.to <= DEC24, `${adv.from}→${adv.to}`);
      assert.ok(adv.to - adv.from <= 7);
    } else {
      assert.ok(adv.from >= DEC24 && adv.to >= DEC25 && adv.to <= LAST);
      assert.equal(adv.to - adv.from, 1);
    }
  }
  // 月ごとは、4月1日の1歩と、最後の抽選のあとの月ごとに1歩。週ごとと日ごとは日数から決まる
  assert.equal(count.month, 1 + C.dateOf(ANNOUNCE).monthIndex - C.dateOf(dateOfKey(DRAWS[4])).monthIndex + 1, '月ごとの歩みの数');
  assert.equal(count.day, LAST - DEC24, '日ごとの歩みの数（12月25日〜31日）');
  assert.equal(count.week, Math.ceil((DEC24 - ANNOUNCE) / 7), '週ごとの歩みの数');
  assert.deepEqual(plain(end.counts), plain(U.create({ seed: 14 }).counts), '次の年で数は0に戻る');
});

// ---------------------------------------------------------------------------
// 完了条件6：履歴（月の見出し、日ごとの文、勢い・人気の上下、世の中の動き）
// ---------------------------------------------------------------------------

test('履歴：view の feed は新しい順、月の見出しはそのかたまりの上、種類は docs/api.md 3節のどれか。delta（お金の動き）はいつも null', () => {
  const { all } = playYear(8);
  const beforeShow = all.find((s) => s.after.phase === 'show').after;
  const feed = U.view(beforeShow).feed;
  assert.ok(feed.length > 10);
  let lastDay = Infinity;
  let currentMonth = null;
  for (const item of feed) {
    assert.ok(FEED_KINDS.includes(item.kind), item.kind);
    for (const k of ['day', 'dateLabel', 'kind', 'text', 'delta']) assert.ok(k in item, k);
    const m = C.dateOf(item.day).month;
    if (item.kind === 'month') {
      currentMonth = m;
      assert.equal(item.text, `${m}月`);
      continue;
    }
    assert.ok(item.day <= lastDay, '新しい順');
    lastDay = item.day;
    assert.equal(m, currentMonth, '見出しの月の行');
    assert.equal(item.dateLabel, C.dateLabel(item.day));
    assert.equal(item.delta, null);
  }
  assert.equal(feed[0].kind, 'month');
  // 12月25日〜31日の日ごとの文は、その日の行として入る
  for (const n of config.calendar.dailyNotes) {
    const day = C.dayIndex(n);
    assert.ok(feed.some((x) => x.day === day && x.kind === 'event' && x.text === n.text), `${n.month}/${n.day}`);
  }
});

test('履歴：勢い・人気の上下は momentum のイベントで歌手の数値を動かし、範囲を守る。それ以外では歌手の数値は動かない', () => {
  for (const seed of [1, 3, 5]) {
    const start = U.create({ seed });
    const values = Object.fromEntries(start.singers.map((s) => [s.id, plain(s)]));
    let momentumCount = 0;
    let worldCount = 0;
    let atResult = null;
    run(start, {
      untilYear: 1,
      onStep: (before, a, r) => {
        if (r.state.phase === 'result' && !atResult) atResult = r.state;
        const types = r.events.map((e) => e.type);
        // 並び：advanced → momentum（あれば）→ fed（あれば）→ eventOpened
        const order = ['advanced', 'momentum', 'fed', 'eventOpened', 'showStarted'];
        if (a.type === 'advance') {
          const idx = types.map((t) => order.indexOf(t));
          for (let i = 1; i < idx.length; i += 1) assert.ok(idx[i] >= idx[i - 1], types.join(','));
        }
        const singerLines = [];
        const moves = []; // この歩みで動いた数値（{ id, field, before, after }）
        for (const e of r.events) {
          if (e.type === 'fed') for (const it of e.items) {
            if (it.kind === 'singer') singerLines.push(it);
            if (it.kind === 'world') worldCount += 1;
          }
          if (e.type !== 'momentum') continue;
          momentumCount += 1;
          assert.ok(config.momentumKinds.some((k) => k.key === e.kind && k.field === e.field));
          moves.push({ id: e.singerId, field: e.field, before: e.before, after: e.after });
          const range = config.singer.statRange[e.field];
          assert.ok(e.after >= range[0] && e.after <= range[1]);
        }
        // 週刊誌の報道で動く話題性は、momentum を出さない（履歴の行だけ。docs/api.md 4.3節）。行の「勢い 前→後」を写す
        // （T-706 で暦の乱数がずれて、報道のあとに勢いが動く歌手がこのシードに出た）
        for (const e of r.events) if (e.type === 'fed') for (const it of e.items) {
          const m = it.kind === 'trouble' && /勢い (\d+)→(\d+)/.exec(it.text);
          if (!m) continue;
          const who = r.state.singers.find((x) => it.text.startsWith(x.name + 'に'));
          moves.push({ id: who.id, field: 'buzz', before: Number(m[1]), after: Number(m[2]) });
        }
        // 1つの歩みの中では報道と上下のどちらが先の日か分からないので、いまの値から続くものを順にたどる（T-716 で暦の乱数がずれて、同じ歩みで
        // 報道のあとに勢いが動く歌手がこのシードに出た。前は momentum を先に写していた）
        while (moves.length) {
          const k = moves.findIndex((m) => values[m.id][m.field] === m.before);
          assert.ok(k >= 0, `前の値から続かない：${JSON.stringify(moves)}`);
          const [m] = moves.splice(k, 1);
          values[m.id][m.field] = m.after;
        }
        assert.equal(singerLines.length, r.events.filter((e) => e.type === 'momentum').length, '歌手の行1つに momentum 1つ');
      },
    });
    // 1年のうち（結果まで）を見る。nextYear の年をまたぐ育ち（T-110）は result.test・growth.test で見る
    for (const s of atResult.singers) assert.deepEqual(plain(s), values[s.id], `${s.id} は momentum のとおりにだけ動く`);
    assert.ok(momentumCount > 0 && worldCount > 0, `seed ${seed}: ${momentumCount} ${worldCount}`);
  }
});

test('履歴：予定のイベントの日には、勢い・人気の上下と世の中の動きは流れない', () => {
  let lines = 0;
  for (const seed of [1, 2, 3, 4, 5]) {
    const { all } = playYear(seed);
    const eventDays = new Set(EVENT_ORDER.map(dateOfKey));
    for (const step of all) {
      for (const e of step.events) {
        if (e.type !== 'fed') continue;
        for (const it of e.items) {
          if (it.kind !== 'singer' && it.kind !== 'world') continue;
          lines += 1;
          assert.ok(!eventDays.has(it.day), `${step.action.type} ${it.day} ${it.text}`);
        }
      }
    }
  }
  assert.ok(lines > 0, '見た行がある');
});

// ---------------------------------------------------------------------------
// 完了条件7：view の共通の項目（docs/api.md 7節）
// ---------------------------------------------------------------------------

test('view：共通の項目（date・period・daysLeft・months・next・hot・feed）と、その phase でない項目は null', () => {
  const { all } = playYear(17);
  const nulls = ['ending']; // 1年目は終わりにならない（T-109）
  const own = ['show', 'result']; // その phase のときだけ入る
  for (const step of all) {
    const s = step.after;
    const v = U.view(s);
    for (const k of ['phase', 'version', 'mode', 'modeLabel', 'year', 'target', 'missStreak', 'teams', 'generations', 'singers',
      'tickets', 'steps', 'draw', 'wheel', 'tiles', 'lineup', 'oddsTable', 'pool', 'date', 'period', 'daysLeft', 'months', 'next', 'hot', 'feed', 'policy', 'air', 'planHistory', 'show', 'result', 'ending', 'notice']) assert.ok(k in v, k);
    for (const k of nulls) assert.equal(v[k], null, k);
    for (const k of own) assert.equal(v[k] === null, s.phase !== k, k);
    // 抽選の項目（13.6）：steps・draw・oddsTable は抽選の5つ、wheel・tiles・lineup・pool はその中の2つずつ
    for (const [k, on] of [['steps', DRAWS], ['draw', DRAWS], ['oddsTable', DRAWS], ['wheel', ['plan', 'sponsor']], ['tiles', ['host', 'stage']], ['pool', ['host', 'stage']], ['lineup', ['cast', 'stage']]]) assert.equal(v[k] === null, !on.includes(s.phase), `${s.phase} の ${k}`);
    const t = C.dateOf(s.day);
    assert.deepEqual(plain(v.date), { day: s.day, month: t.month, dayOfMonth: t.dayOfMonth, label: C.dateLabel(s.day), weekLabel: C.weekLabel(s.day) });
    const pk = C.periodOf(Math.min(s.day + 1, LAST));
    assert.deepEqual(plain(v.period), { key: pk, label: config.periods.find((p) => p.key === pk).label });
    assert.equal(v.daysLeft, LAST - s.day);
    assert.deepEqual(plain(v.months), plain(C.monthsStrip(s.day)));
    // next：次の予定のイベント（開いているもの・閉じたものは入れない）
    if (s.phase === 'result') assert.equal(v.next, null);
    else {
      const openKey = s.event ? s.event.key : null; // 開いているものは除く
      const want = C.eventDays().find((e) => !s.done.includes(e.key) && e.key !== openKey && e.day >= s.day);
      if (want) assert.deepEqual(plain(v.next), { key: want.key, label: want.label, day: want.day, dateLabel: C.dateLabel(want.day), daysUntil: want.day - s.day });
      else assert.equal(v.next, null);
    }
    // hot：勢いのある順に config の人数
    assert.equal(v.hot.length, config.yearView.hotCount);
    const buzz = Object.fromEntries(s.singers.map((x) => [x.id, x.buzz]));
    const top = Math.min(...v.hot.map((id) => buzz[id]));
    assert.ok(s.singers.filter((x) => !v.hot.includes(x.id)).every((x) => x.buzz <= top));
    for (let i = 1; i < v.hot.length; i += 1) assert.ok(buzz[v.hot[i - 1]] >= buzz[v.hot[i]]);
    // 顔ぶれは人気の高い順（暫定）。T-102 の singer の形
    assert.equal(v.singers.length, s.singers.length);
    for (let i = 1; i < v.singers.length; i += 1) assert.ok(v.singers[i - 1].popularity >= v.singers[i].popularity);
    // cast・team は今年の出場者（state.cast。歌手ガチャで決まる。13.4）
    for (const x of v.singers) {
      const c = s.cast.find((y) => y.id === x.id);
      assert.equal(x.cast, !!c, x.id);
      assert.equal(x.team, c ? c.team : null, x.id);
    }
  }
  const v0 = U.view(U.create({ seed: 17 }));
  assert.equal(v0.year, 1);
  assert.equal(v0.target, config.producer.targetStart);
  assert.equal(v0.missStreak, 0);
  assert.equal(v0.version, config.version);
  assert.deepEqual(plain(v0.teams), plain(config.teams));
  assert.deepEqual(plain(v0.generations), plain(config.generations));
  assert.equal(v0.daysLeft, LAST);
  assert.deepEqual(plain(v0.period), { key: 'month', label: '月ごとに進む' });
  assert.deepEqual(plain(v0.next), { key: 'plan', label: config.events.find((e) => e.key === 'plan').label, day: dateOfKey('plan'), dateLabel: '5月10日', daysUntil: dateOfKey('plan') });
});

test('view：週ごと・日ごとの時期の date と period', () => {
  const { all } = playYear(1);
  const wk = all.find((s) => s.after.phase === 'year' && s.after.day > ANNOUNCE && s.after.day < DEC24).after;
  const v = U.view(wk);
  assert.equal(v.period.key, 'week');
  assert.match(v.date.weekLabel, /^\d+月 第\d週$/);
  const dy = all.find((s) => s.after.phase === 'year' && s.after.day >= DEC24).after;
  assert.equal(U.view(dy).period.key, 'day');
});

// ---------------------------------------------------------------------------
// 完了条件8：I5 のための数（docs/api.md 9.5節「秒数の数え方」）
// ---------------------------------------------------------------------------

test('I5 の数：歩みの回数（進み方ごと）・開いたイベントの数・本番の組の数を state.counts に残し、yearSeconds が 9.5節の式で数える', () => {
  for (const seed of [1, 2, 3]) {
    const { all } = playYear(seed);
    const atResult = all.find((s) => s.after.phase === 'result').after;
    const want = { month: 0, week: 0, day: 0 };
    let opened = 0;
    let performs = 0; // 本番の1組（T-108 から数える）
    for (const step of all) {
      if (step.before.year !== 1) continue;
      for (const e of step.events) {
        if (e.type === 'advanced') want[e.period] += 1;
        if (e.type === 'eventOpened') opened += 1;
        if (e.type === 'performed') performs += 1;
      }
    }
    const c = atResult.counts;
    assert.deepEqual(Object.keys(c), ['steps', 'opened', 'show', 'performs']);
    assert.deepEqual(plain(c.steps), want);
    assert.equal(c.opened, opened);
    assert.equal(opened, EVENT_ORDER.length);
    assert.equal(c.show, 1);
    assert.equal(c.performs, performs);
    assert.equal(performs, atResult.order.length, '本番の perform は出場者の数だけ');
    const t = config.timing;
    // 知らせだけの画面の待ち（noticeHold）は、本番の全員のあとの1回（T-619。11.3 (r3)）
    const sec = want.month * t.month + want.week * t.week + want.day * t.day + opened * t.eventFlash + t.showOpen + performs * t.perform + t.result + t.noticeHold;
    assert.ok(Math.abs(U.yearSeconds(atResult) - sec) < 1e-9, `${U.yearSeconds(atResult)} ${sec}`);
    assert.ok(U.yearSeconds(atResult) < 300, '先頭の操作だけの年は5分より短い');
  }
});

// ---------------------------------------------------------------------------
// C6：純粋・同じシードで同じ・view と actions は乱数を引かない・JSON で往復できる
// ---------------------------------------------------------------------------

test('C6：apply は渡した state を書き換えない（2年ぶんの全部の操作で、前後の JSON が同じ）', () => {
  run(U.create({ seed: 31 }), {
    untilYear: 2,
    onStep: (before, a, r) => {
      const json = JSON.stringify(before);
      U.apply(before, a);
      assert.equal(JSON.stringify(before), json);
      assert.notEqual(r.state, before);
    },
  });
});

test('C6：同じシードと同じ操作の並びなら、同じ state と同じイベント', () => {
  const trace = (seed) => {
    const out = [];
    const end = run(U.create({ seed }), { untilYear: 2, onStep: (b, a, r) => out.push(r.events) });
    return { end: plain(end), events: plain(out) };
  };
  assert.deepEqual(trace(44), trace(44));
  assert.deepEqual(trace('seed'), trace('seed'));
  assert.notDeepEqual(trace(44).events, trace(45).events);
});

test('C6：view と actions を何度呼んでも、そのあとの結果は変わらない（乱数を引かない）', () => {
  const plainRun = (withViews) => {
    const out = [];
    run(U.create({ seed: 52 }), {
      untilYear: 1,
      pickAction: (acts) => acts[0],
      onStep: (b, a, r) => {
        if (withViews) {
          for (let i = 0; i < 3; i += 1) {
            U.view(r.state);
            U.actions(r.state);
          }
        }
        out.push(r.events);
      },
    });
    return plain(out);
  };
  assert.deepEqual(plainRun(true), plainRun(false));
  const s = U.create({ seed: 52 });
  const json = JSON.stringify(s);
  U.view(s);
  U.actions(s);
  assert.equal(JSON.stringify(s), json, 'view・actions は state を変えない');
});

test('C6：state は JSON で往復でき、往復した state から続けても同じ結果（undefined・関数を入れない）', () => {
  run(U.create({ seed: 63 }), {
    untilYear: 2,
    onStep: (before, a, r) => {
      const back = JSON.parse(JSON.stringify(r.state));
      assert.deepEqual(back, plain(r.state));
      const again = U.apply(JSON.parse(JSON.stringify(before)), a);
      assert.deepEqual(plain(again), plain(r));
    },
  });
});

// ---------------------------------------------------------------------------
// C7：actions が出す操作は断られない。出せない操作は rejected（例外を投げない）
// ---------------------------------------------------------------------------

test('C7：actions(state) が出す操作は、どれも断られない（多数のシードで2年ずつ）', () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    run(U.create({ seed }), {
      untilYear: 2,
      onStep: (before, a, r) => {
        assert.ok(!r.events.some((e) => e.type === 'rejected'), `seed ${seed} ${before.phase} ${a.type}`);
        for (const x of U.actions(before)) assert.ok(!U.apply(before, x).events.some((e) => e.type === 'rejected'));
      },
    });
  }
});

test('C7：出せない操作は rejected を返し、state はそのまま（例外を投げない）', () => {
  const year = U.create({ seed: 3 });
  const show = run(U.create({ seed: 3 }), { steps: 200, pickAction: (acts) => acts[0], until: (s) => s.phase === 'show' });
  assert.equal(show.phase, 'show');
  const bad = [
    [year, { type: 'proceed' }],
    [year, { type: 'toEnding' }],
    [year, { type: 'nextYear' }],
    [year, { type: 'perform' }],
    [year, { type: 'nope' }],
    [year, null],
    [year, {}],
    [show, { type: 'advance' }],
    [show, { type: 'nextYear' }],
    [show, { type: 'proceed' }],
  ];
  for (const [s, a] of bad) {
    let r;
    assert.doesNotThrow(() => {
      r = U.apply(s, a);
    });
    assert.equal(r.events.length, 1);
    assert.equal(r.events[0].type, 'rejected');
    assert.ok(typeof r.events[0].reason === 'string' && r.events[0].reason.length > 0);
    assert.equal(r.state, s);
  }
});
