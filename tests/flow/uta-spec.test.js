'use strict';
// 企画書から書いたテスト（持ち主：qa。T-111。docs/backlog.md「T-111 の完了条件」2。T-804 で M8 の新しい流れに直した）。ドパ歌のもの。
//
// ここは `docs/game-design.md` と、そこが引く決定（D-010・D-014〜D-016・D-042・D-066・D-107・D-111）の文章だけから期待値を書く。
// 実装（src/engine/）の中身には合わせない。数字は企画書から写す（config から読まない。config と企画書が食い違ったら、ここが落ちて知らせる）。
// config や state の中身を読むのは、企画書に数がないところと、テストの足場（目標を低くして長く続ける）だけで、そこに注を付けた。
// M8（企画書17.7・D-106・D-107）でなくなった仕組み（予算会議・スポンサー営業・企画会議・打診・ケチ進行・降板と代役・ニュース・急な話・
// 出場歌手の発表と曲順の画面）の確かめは外した（一覧は docs/qa/m8-removed.md の T-804 の節）。抽選（T-806〜）の確かめは、入った回に足す。
// テスト名の先頭は企画書の節（「2節」「D-015」など）。
// 乱数はテスト側のシード付き。エンジンは Dopa.engine。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');
const M = require('./uta-m8-mock.js');

const { Dopa, E } = D.load();

// ---------------------------------------------------------------------------
// 企画書から写した数字と言葉
// ---------------------------------------------------------------------------
// 出場の数は config（cast.perTeam）から読む（15.1 で6→4に変わったように、企画書の見直しで動く数なので決め打ちしない）。
// ただし企画書の数そのものは、下の「15.1 顔ぶれと出場の数」のテストが企画書から写した 4 と 16 で固定している（config が企画書とずれたらそこが落ちる）
const PER_TEAM = Dopa.config.cast.perTeam; // 13節・15.1：各組の組数（D-066 で4）
const CAST = PER_TEAM * 2;
const TEAM_LABELS = ['朱組', '銀組']; // D-003
const GENRES = ['enka', 'kayo', 'y90', 'y00', 'y10', 'y20', 'now']; // 3節のジャンル7つ（docs/api.md 3節のキー）
const RANK_ORDER = ['D', 'C', 'B', 'A', 'S']; // 6節：最終評価 S〜D（右ほどよい）
const rankIdx = (r) => RANK_ORDER.indexOf(r);
const DEC24 = D.dayIndexOf(12, 24);
const DEC25 = D.dayIndexOf(12, 25);
const DEC30 = D.dayIndexOf(12, 30);
const DEC31 = D.dayIndexOf(12, 31);
const LIGHT_FROM = D.dayIndexOf(10, 11); // D-111 (3)：軽いトラブルは10月10日の翌日から（仮）
// 出場歌手の発表の年表の行（D-107 (a2)：「出場者発表は年表の1行」）。文は config のひな形（文の字は企画書にない）
const ANNOUNCE_LINE = Dopa.calendar.fill(Dopa.config.feedTexts.announce, { count: CAST });

// 通し番号 → { month, dayOfMonth }
function dateOf(day) {
  let d = day;
  for (let m = 4; m <= 12; m += 1) {
    if (d < D.MONTH_DAYS[m]) return { month: m, dayOfMonth: d + 1 };
    d -= D.MONTH_DAYS[m];
  }
  throw new Error('日付の外 ' + day);
}
const monthEnds = (() => {
  const out = [];
  let n = 0;
  for (let m = 4; m <= 12; m += 1) { n += D.MONTH_DAYS[m]; out.push(n - 1); }
  return out;
})();

// ---------------------------------------------------------------------------
// 道具
// ---------------------------------------------------------------------------
const isRejected = (r) => r.events.length === 1 && r.events[0].type === 'rejected';
const types = (acts) => Array.from(acts, (a) => a.type);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// actions の先頭だけで、phase が目的に着くまで進める（目的の phase の名前はテストが決める。driver は持たない）
const reachWith = (Eng, state, phase) => D.press(Eng, state, (s) => s.phase === phase);
const reach = (state, phase) => reachWith(E, state, phase);

// ---------------------------------------------------------------------------
// 多数回の通しプレイから、年ごとの記録を集める（読み取りだけ。何を見るかは各テストが決める）
// ---------------------------------------------------------------------------
function collect(seeds, opts) {
  const o = opts || {};
  const Eng = o.engine || E;
  const runs = [];
  for (const seed of seeds) {
    const run = { seed, years: [], ending: null, endView: null };
    let Y = null;
    const newYear = (n) => {
      Y = { year: n, cast: null, opened: [], advances: [], light: [], announced: [], performed: [], showEnded: null, judged: null, result: null, resultActions: null, targetAtYear: null };
      run.years.push(Y);
    };
    newYear(1);
    const playOut = D.playOne(Eng, {
      seed,
      yearCap: o.yearCap,
      weights: o.weights,
      maxSteps: o.maxSteps, // 通常は D.STEP_CAP（3000）。長く続ける回だけ D.STEP_CAP_LONG（8000）
      onStep({ before, action, result }) {
        const after = result.state;
        // 出場者は歌手の抽選で決まる（T-806。17.7）。抽選を閉じたときの8組を覚える
        if (before.phase === 'cast' && action.type === 'proceed') Y.cast = after.cast.map((c) => ({ id: c.id, team: c.team }));
        for (const e of result.events) {
          if (e.type === 'advanced') Y.advances.push({ from: e.from, to: e.to, period: e.period, phaseAfter: after.phase });
          else if (e.type === 'eventOpened') Y.opened.push({ key: e.key, day: e.day });
          else if (e.type === 'fed') {
            for (const it of e.items) {
              if (it.text === ANNOUNCE_LINE) Y.announced.push(it.day);
              if (it.kind === 'trouble') {
                const hit = after.singers.filter((x) => it.text.includes(x.name)).map((x) => x.id);
                Y.light.push({ day: it.day, text: it.text, ids: hit });
              }
            }
          } else if (e.type === 'performed') Y.performed.push({ singerId: e.singerId, team: e.team, grade: e.grade, index: e.index });
          else if (e.type === 'showEnded') Y.showEnded = e;
          else if (e.type === 'yearJudged') Y.judged = e;
          else if (e.type === 'gameOver') run.gameOver = e;
        }
        if (after.phase === 'result' && before.phase !== 'result') {
          Y.result = Eng.view(after).result;
          Y.resultActions = types(Eng.actions(after));
          Y.targetAtYear = Eng.view(after).target;
        }
        if (action.type === 'nextYear') newYear(after.year);
      },
    });
    run.ending = playOut.state;
    run.chosen = playOut.chosen;
    run.endView = Eng.view(playOut.state).ending;
    runs.push(run);
  }
  return runs;
}

// 通常の config の通しプレイ（ランダムな操作。重みは uta-driver.js のとおり）。いくつかのテストが使い回す
// 詰まって collect が例外を投げたら、その例外を覚えて、あとのテストにも同じ例外をすぐ投げる（T-118。
// 覚えないと、collect を使う十数個のテストが毎回上限（歩数）まで回し直し、詰まったときの失敗が遅くなる）
let normalRuns = null;
let normalFail = null;
function getNormalRuns() {
  if (normalFail) throw normalFail;
  if (!normalRuns) {
    try { normalRuns = collect(Array.from({ length: 220 }, (_, i) => 31000 + i)); } catch (e) { normalFail = e; throw e; }
  }
  return normalRuns;
}

// 長く続けた通しプレイ。1年目の目標を低くする（足場。企画書の数値ではない）。勇退は年の上限（12年）を超えてから選ぶ（それまでは選ばない）。選べる年は D-042：在任4年以上で届いた年
let longRuns = null;
let longFail = null;
function getLongRuns() {
  if (longFail) throw longFail;
  if (!longRuns) {
    const { Dopa: LD, E: LE } = D.load();
    // 平均視聴率が目標を下回らず、更迭されずに続く足場。T-113（調整1）で遊びが厳しくなり（1年目の目標 31、取りこぼしの強さ 1.4 など）、
    // 目標 10・24回では勇退で終わるのが 8 回に減った（当時の勇退は、年の上限 12 を超えたあと、その年が最高視聴率のときだけ選べた。D-042 で、在任4年以上で届いた年なら選べる）。
    // 下限（勇退を選べた年・勇退で終わった回 10 以上）は下げず、足場の目標をもっと低く（10 → 5）、回数を増やして（24 → 40）届かせる
    LD.config.producer.targetStart = 5;
    try {
      longRuns = collect(Array.from({ length: 40 }, (_, i) => 41000 + i), { engine: LE, yearCap: 12, maxSteps: D.STEP_CAP_LONG, weights: { retire: 0 } });
    } catch (e) { longFail = e; throw e; }
  }
  return longRuns;
}

// 目標を少し低くした通しプレイ（T-113 の足場）。通常の config（1年目の目標 31）では、ランダムな操作だと目標に届く年が少なく、
// 「未達のあと達成」「目標が上がった年」の数が足りない。1年目の目標だけを 28 に下げて、届く年・届かない年の両方を増やす
// （続投・更迭の規則 missLimit と、目標の上がり方 targetStep・targetFollow・targetRiseMax・targetMissRise は通常のまま）。
let easyRuns = null;
let easyFail = null;
function getEasyRuns() {
  if (easyFail) throw easyFail;
  if (!easyRuns) {
    const { Dopa: ED, E: EE } = D.load();
    ED.config.producer.targetStart = 28;
    try {
      easyRuns = collect(Array.from({ length: 120 }, (_, i) => 31000 + i), { engine: EE, maxSteps: D.STEP_CAP_LONG });
    } catch (e) { easyFail = e; throw e; }
  }
  return easyRuns;
}

// ---------------------------------------------------------------------------
// 2節 1年の流れ・時間の進み方（D-014）
// ---------------------------------------------------------------------------

test('2節・17.7・D-107 (a2) 1年の流れ：予定のイベント（config.events）は毎年その順に1回ずつ決まった日に開き、本番は大晦日。出場歌手の発表は11月下旬の年表の1行が毎年1回。本番のあとが結果', () => {
  const runs = getNormalRuns();
  const keys = Array.from(Dopa.config.events, (e) => e.key);
  const dayOf = (key) => { const d = Dopa.config.calendar.eventDates[key]; return D.dayIndexOf(d.month, d.day); };
  assert.equal(keys[keys.length - 1], 'show', '予定のイベントの最後は本番（企画書2節・17.7）');
  let years = 0;
  for (const run of runs) {
    for (const Y of run.years) {
      if (!Y.result) continue; // 結果まで行った年だけ
      years += 1;
      assert.deepEqual(Y.opened.map((x) => x.key), keys, `seed ${run.seed}・${Y.year}年目：予定のイベントの順と数`);
      for (const x of Y.opened) assert.equal(x.day, dayOf(x.key), `seed ${run.seed}・${Y.year}年目：${x.key} の日付`);
      assert.deepEqual(dateOf(Y.opened[Y.opened.length - 1].day), { month: 12, dayOfMonth: 31 }, '本番は大晦日');
      assert.equal(Y.announced.length, 1, `seed ${run.seed}・${Y.year}年目：出場歌手の発表の行は1回`);
      const a = dateOf(Y.announced[0]);
      assert.equal(a.month, 11);
      assert.ok(a.dayOfMonth >= 20, `出場歌手の発表は11月下旬（${a.dayOfMonth}日。20日は中旬との境目なので含める）`);
      assert.ok(Y.result && Y.judged, '本番のあとに結果（1月1日）');
    }
  }
  assert.ok(years >= 400, `見た年が ${years}`);
});

test('2節 1年の流れ：4月1日の年の進行から始まり、本番（perform）のあとが結果、結果から次の年の4月1日へ戻る', () => {
  const s0 = E.create({ seed: 8 });
  assert.equal(s0.phase, 'year');
  const v0 = E.view(s0);
  assert.equal(v0.date.label, '4月1日');
  assert.equal(v0.year, 1);
  // 本番まで進めて結果を見て、次の年へ
  let s = reach(s0, 'show');
  assert.equal(E.view(s).date.label, '12月31日');
  s = reach(s, 'result');
  assert.equal(s.phase, 'result');
  const view = E.view(s);
  assert.notEqual(view.result.verdict, 'fired', '1年目で更迭になった（次の年を見られない）');
  const r = E.apply(s, { type: 'nextYear' });
  assert.equal(r.state.phase, 'year');
  assert.equal(E.view(r.state).date.label, '4月1日');
  assert.equal(E.view(r.state).year, 2);
  assert.equal(E.view(r.state).feed.length, 0, '次の年の履歴は空から');
});

test('D-014 時間の進み方：4月〜出場歌手の発表までは月ごと、発表〜12月24日は週ごと、12月25日〜31日は日ごと（月ごと→週ごと→日ごとの順で戻らない）', () => {
  const runs = getNormalRuns();
  let steps = 0;
  const seen = { month: 0, week: 0, day: 0 };
  for (const run of runs) {
    for (const Y of run.years) {
      if (!Y.announced.length) continue;
      const ann = { day: Y.announced[0] };
      const order = [];
      for (const st of Y.advances) {
        steps += 1;
        seen[st.period] += 1;
        if (order[order.length - 1] !== st.period) order.push(st.period);
        const len = st.to - st.from;
        assert.ok(len >= 1, `歩みが1日未満 ${JSON.stringify(st)}`);
        if (st.period === 'month') {
          assert.ok(st.from < ann.day && st.to <= ann.day, `月ごとの歩みが出場歌手の発表を越えた ${JSON.stringify(st)}（発表 ${ann.day}）`);
          // 月ごと：その月の終わりまで進む。途中で止まるのは出場歌手の発表の日とイベントが開いたとき
          assert.ok(monthEnds.includes(st.to) || st.to === ann.day || st.phaseAfter !== 'year', `月ごとの歩みが月末でも発表でもイベントでもないところで止まった ${JSON.stringify(st)}`);
        } else if (st.period === 'week') {
          assert.ok(st.from >= ann.day, `週ごとが発表より前から始まった ${JSON.stringify(st)}`);
          assert.ok(st.to <= DEC24, `週ごとの歩みが12月24日を越えた ${JSON.stringify(st)}`);
          assert.ok(len <= 7, `週ごとの歩みが7日より長い ${JSON.stringify(st)}`);
        } else if (st.period === 'day') {
          assert.equal(len, 1, `日ごとの歩みが1日でない ${JSON.stringify(st)}`);
          assert.ok(st.to >= DEC25 && st.to <= DEC31, `日ごとは12月25日〜31日 ${JSON.stringify(st)}`);
        } else assert.fail('知らない進み方 ' + st.period);
        // 逆から：発表より前に終わる歩みは月ごと、12月25日以降に着く歩みは日ごと
        if (st.to <= ann.day) assert.equal(st.period, 'month');
        if (st.to >= DEC25) assert.equal(st.period, 'day');
        if (st.from >= ann.day && st.to <= DEC24) assert.equal(st.period, 'week');
      }
      assert.deepEqual(order, ['month', 'week', 'day'], `進み方の並び ${order}`);
    }
  }
  assert.ok(steps > 3000 && seen.month > 500 && seen.week > 500 && seen.day > 500, `歩み ${steps}：${JSON.stringify(seen)}`);
});

test('2節 履歴：新しいものから流れ、月の見出しが入る', () => {
  let checkedMonth = 0;
  let checkedRows = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = E.create({ seed });
    for (let n = 0; n < 1500 && s.phase !== 'show'; n += 1) {
      s = E.apply(s, E.actions(s)[0]).state;
      const feed = E.view(s).feed;
      // 月の見出しごとの塊の中は新しい順（日付が減っていく）。見出しは塊の先頭
      let prev = Infinity;
      for (const it of feed) {
        if (it.kind === 'month') { prev = Infinity; checkedMonth += 1; continue; }
        assert.ok(it.day <= prev, `seed ${seed}：履歴が新しい順でない（${it.day} の次に ${prev}）`);
        prev = it.day;
        checkedRows += 1;
      }
      if (feed.length) assert.equal(feed[0].kind, 'month', '先頭は月の見出し');
    }
  }
  assert.ok(checkedMonth > 30, `月の見出し ${checkedMonth}`);
  assert.ok(checkedRows > 300, `行 ${checkedRows}`);
});

// ---------------------------------------------------------------------------
// D-013 軽いトラブル（M8 では軽いものだけ。D-107 (a1)(a2)。降板はない）
// ---------------------------------------------------------------------------

test('D-013・D-111 (3)・D-107 (a2) 軽いトラブル：出場する歌手にだけ、10月11日〜本番の前日にだけ起きる。降板はなく、抽選で決まった8組がそのまま本番で歌う', () => {
  const runs = getNormalRuns();
  let light = 0;
  let years = 0;
  for (const run of runs) {
    for (const Y of run.years) {
      if (!Y.result) continue;
      years += 1;
      assert.ok(Y.cast, `seed ${run.seed}・${Y.year}年目：結果が出たのに出場者を決めていない`);
      const cast = Array.from(Y.cast, (c) => c.id);
      assert.equal(cast.length, CAST);
      assert.deepEqual(Y.performed.map((p) => p.singerId).sort(), cast.slice().sort(), `seed ${run.seed}・${Y.year}年目：抽選で決まった出場者が本番で歌う`);
      for (const t of Y.light) {
        light += 1;
        assert.ok(t.day >= LIGHT_FROM && t.day <= DEC30, `seed ${run.seed}・${Y.year}年目：軽いトラブルの日 ${JSON.stringify(dateOf(t.day))}`);
        assert.equal(t.ids.length, 1, `seed ${run.seed}：行の歌手の名前が1つでない ${t.text}`);
        assert.ok(cast.includes(t.ids[0]), `seed ${run.seed}・${Y.year}年目：出場しない歌手の軽いトラブル ${t.text}`);
      }
    }
  }
  assert.ok(years >= 400 && light >= 200, `見た年 ${years}、軽いトラブル ${light}`);
});

// ---------------------------------------------------------------------------
// 13節・15.1 組み分け、2節 トリと大トリ
// ---------------------------------------------------------------------------

test('13節・15.1 組み分け：出場は朱組・銀組が各4組の8組。同じ歌手が2回出ない', () => {
  let exact = 0;
  for (const run of getNormalRuns()) {
    for (const Y of run.years) {
      if (!Y.cast) continue;
      const by = { shu: [], gin: [] };
      for (const c of Y.cast) by[c.team].push(c.id);
      assert.equal(by.shu.length, PER_TEAM, `seed ${run.seed}：朱組 ${by.shu.length}`);
      assert.equal(by.gin.length, PER_TEAM, `seed ${run.seed}：銀組 ${by.gin.length}`);
      assert.equal(new Set(Y.cast.map((c) => c.id)).size, CAST, '同じ歌手が2回出ている');
      exact += 1;
    }
  }
  assert.ok(exact >= 400, `見た年 ${exact}`);
  const v = E.view(reach(E.create({ seed: 3 }), 'show'));
  assert.deepEqual(Array.from(v.teams, (t) => t.label), TEAM_LABELS);
  assert.equal(v.singers.filter((x) => x.cast).length, CAST);
});

test('2節 本番の並び：出場者全員が1回ずつ歌い、最後の2組がトリと大トリ。歌う順は画面の並びのとおり', () => {
  for (let seed = 1; seed <= 15; seed += 1) {
    let s = reach(E.create({ seed }), 'show');
    const o = E.view(s).show;
    assert.equal(o.slots.length, CAST);
    assert.equal(new Set(o.slots.map((x) => x.singerId)).size, CAST);
    assert.equal(o.ootoriIndex, CAST - 1, '大トリは最後');
    assert.equal(o.toriIndex, CAST - 2, 'トリは最後の1つ前');
    const sung = [];
    while (E.actions(s)[0].type === 'perform') {
      const r = E.apply(s, E.actions(s)[0]);
      sung.push(r.events.find((e) => e.type === 'performed').singerId);
      s = r.state;
    }
    assert.deepEqual(sung, Array.from(o.slots, (x) => x.singerId), `seed ${seed}：歌う順が並びと違う`);
  }
});

// ---------------------------------------------------------------------------
// D-015 本番
// ---------------------------------------------------------------------------

test('D-015 本番：自動で進む。perform を繰り返すだけで1組ずつ歌い、全員のあとに終わる（途中で選ぶことがない）。他局と並べた分ごとの視聴率が出る', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    let s = reach(E.create({ seed }), 'show');
    const total = E.view(s).show.total;
    assert.equal(total, CAST);
    const seen = new Set();
    const teamCount = { shu: 0, gin: 0 };
    for (let i = 0; i < total; i += 1) {
      assert.deepEqual(types(E.actions(s)), ['perform'], `${i}組目のあとの操作は perform だけ`);
      assert.ok(isRejected(E.apply(s, { type: 'proceed' })), '本番の途中で proceed できた');
      const r = E.apply(s, { type: 'perform' });
      const p = r.events.find((e) => e.type === 'performed');
      assert.ok(p, 'performed が出ない');
      assert.equal(p.index, i, '曲順どおりに1組ずつ');
      assert.ok(!seen.has(p.singerId), '同じ歌手が2回歌った');
      seen.add(p.singerId);
      teamCount[p.team] += 1;
      assert.ok(['flop', 'normal', 'good', 'great', 'legend'].includes(p.grade), `出来 ${p.grade}`);
      assert.ok(Array.isArray(p.curve) && p.curve.length > 0, '分ごとの視聴率がない');
      for (const pt of p.curve) for (const k of ['us', 'r1', 'r2', 'r3']) assert.ok(Number.isFinite(pt[k]), `視聴率 ${k}=${pt[k]}`);
      if (i < total - 1) assert.ok(!r.events.some((e) => e.type === 'showEnded'));
      else {
        const end = r.events.find((e) => e.type === 'showEnded');
        assert.ok(end, '最後の1組のあとに終わりのイベントが出ない');
        assert.ok(['shu', 'gin', 'draw'].includes(end.winner));
        assert.ok(Number.isFinite(end.avgRating));
      }
      s = r.state;
    }
    assert.equal(seen.size, total);
    assert.equal(teamCount.shu + teamCount.gin, total);
    assert.ok(Math.abs(teamCount.shu - teamCount.gin) <= 1);
    assert.deepEqual(types(E.actions(s)), ['proceed'], '全員が歌ったあとは結果へ進む操作だけ');
    const v = E.view(s).show;
    assert.ok(v.rivals.length >= 1, '他局がグラフに並ぶ');
    assert.ok(v.curve.length > 0);
    assert.ok(isRejected(E.apply(s, { type: 'perform' })), '全員のあとに perform できた');
    assert.equal(E.apply(s, { type: 'proceed' }).state.phase, 'result');
  }
});

test('D-015・H-079 (3) 本番の「平均」：1組終わるごとに、それまでの本番の数字（分ごとの点）の平均になり、最後の組のあとは結果の平均と同じ。歌う前は出さない', () => {
  let acts = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    let s = reach(E.create({ seed }), 'show');
    assert.equal(E.view(s).show.avg, null, `seed ${seed}：歌う前に平均が出ている`);
    const points = [];
    while (E.actions(s).some((a) => a.type === 'perform')) {
      const r = E.apply(s, { type: 'perform' });
      const e = r.events.find((x) => x.type === 'performed');
      points.push(...e.curve.map((p) => p.us));
      const mean = points.reduce((a, v) => a + v, 0) / points.length;
      assert.ok(Math.abs(e.avgAfter - mean) <= 0.05 + 1e-6, `seed ${seed}：${e.avgAfter}（点の平均 ${mean}）`);
      s = r.state;
      assert.equal(E.view(s).show.avg, e.avgAfter, `seed ${seed}`);
      acts += 1;
    }
    s = reach(s, 'result');
    assert.equal(E.view(s).result.avgRating, Math.round((points.reduce((a, v) => a + v, 0) / points.length) * 10) / 10, `seed ${seed}：結果の平均`);
  }
  assert.ok(acts >= 20 * CAST, `歌った組 ${acts}`);
});

// ---------------------------------------------------------------------------
// 6節 評価と終わり方
// ---------------------------------------------------------------------------

test('6節 評価：目標視聴率に届いたか（met）と他局のいちばん高い番組との差（rivalDiff）の両方で見る。目標に届かない年の最終評価は、他局に大差をつけても C 以下', () => {
  let missYears = 0;
  let missBeatRival = 0;
  const metYears = [];
  for (const run of getNormalRuns()) {
    for (const Y of run.years) {
      const r = Y.result;
      if (!r) continue;
      // 目標（%）と平均視聴率の大小で met が決まる
      if (r.avgRating > r.target) assert.equal(r.met, true, `seed ${run.seed}：平均 ${r.avgRating} が目標 ${r.target} を上回るのに届いていない`);
      if (r.avgRating < r.target) assert.equal(r.met, false, `seed ${run.seed}：平均 ${r.avgRating} が目標 ${r.target} に届かないのに届いた`);
      // 他局との差 ＝ 平均視聴率 − 他局のいちばん高い番組（0.1 の丸め）
      const top = Math.max(...r.rivals.map((x) => x.avg));
      assert.ok(Math.abs(r.rivalTop - top) < 0.051, `他局トップ ${r.rivalTop} と 他局の平均の最大 ${top}`);
      assert.ok(Math.abs(r.rivalDiff - (r.avgRating - top)) < 0.101, `差 ${r.rivalDiff} ≠ ${r.avgRating} − ${top}`);
      assert.ok(RANK_ORDER.includes(r.rank));
      if (!r.met) {
        missYears += 1;
        assert.ok(rankIdx(r.rank) <= rankIdx('C'), `seed ${run.seed}・${Y.year}年目：目標に届かないのに最終評価 ${r.rank}（他局との差 ${r.rivalDiff}）`);
        if (r.rivalDiff > 0) missBeatRival += 1;
      } else metYears.push({ rank: r.rank, diff: r.rivalDiff });
    }
  }
  assert.ok(missYears >= 200 && missBeatRival >= 100, `届かなかった年 ${missYears}、そのうち他局には勝った年 ${missBeatRival}`);
  // 「他局に大差（10 ポイント以上）をつけたのに目標に届かない」年は、他局が強い通常の config ではふつうの遊びでほぼ起きない（D-026）。
  // なので、その場面を足場で決まった形に作る：別に読み込んだ config で、他局の強さの底上げ（show.rivalYear.lift）を 0 にし、1年目の目標を高くする
  // （確実に届かず、更迭の2年目まで続く）。そこで「届かず・大差」の年が十分にあることを確かめたうえで、その年の最終評価が C 以下かを見る。
  const { Dopa: LD, E: LE } = D.load();
  LD.config.show.rivalYear.lift = 0;
  LD.config.producer.targetStart = 80; // T-806 で抽選の上乗せが入り、平均が 40 を超える年ができたので 40 → 80（届かない足場。assert は同じ）
  let bigMiss = 0;
  let scenarioYears = 0;
  for (const run of collect(Array.from({ length: 40 }, (_, i) => 31000 + i), { engine: LE })) {
    for (const Y of run.years) {
      const r = Y.result;
      if (!r) continue;
      scenarioYears += 1;
      assert.equal(r.met, false, `足場：目標 ${r.target} に平均 ${r.avgRating} で届いてしまった（目標を上げる足場が効いていない）`);
      if (r.rivalDiff >= 10) {
        bigMiss += 1;
        assert.ok(rankIdx(r.rank) <= rankIdx('C'), `seed ${run.seed}・${Y.year}年目：目標に届かないのに、他局に ${r.rivalDiff} ポイントの大差で最終評価 ${r.rank}`);
      }
    }
  }
  assert.ok(scenarioYears >= 60, `足場の年 ${scenarioYears}`);
  assert.ok(bigMiss >= 20, `届かなかったのに他局に10ポイント以上の差をつけた年 ${bigMiss}（足場の年 ${scenarioYears}）`);
  // 届いた年は、他局との差が大きいほど評価が高い（差が大きいのに評価が低くならない）。
  // 通常の config のふつうの（ランダムな）遊びでは、届いた年が少ない（D-024 の取りこぼしの係数と強い他局で、届きにくい）。
  // 年数の足場として、長く続けた通しプレイ（getLongRuns：1年目の目標だけを低くした別の config。境目 rankBorders と、届かない年の上限 missRankCap は通常のまま）の
  // 届いた年を使う。足場だけで 100 年以上そろうことを確かめ（数は下げない）、足場だけでも、通常の通しプレイの届いた年と合わせても、単調性と「分かれる」を見る。
  const checkMet = (list, label) => {
    assert.ok(list.length >= 100, `${label}：届いた年 ${list.length}`);
    for (let i = 0; i < list.length; i += 1) {
      for (let j = 0; j < list.length; j += 1) {
        if (list[i].diff > list[j].diff) assert.ok(rankIdx(list[i].rank) >= rankIdx(list[j].rank), `${label}：差 ${list[i].diff}（${list[i].rank}）が 差 ${list[j].diff}（${list[j].rank}）より低い評価`);
      }
    }
    assert.ok(new Set(list.map((x) => x.rank)).size >= 3, `${label}：届いた年は評価が分かれる`);
  };
  const scaffoldMet = [];
  for (const run of getLongRuns()) {
    for (const Y of run.years) {
      const r = Y.result;
      if (r && r.met) scaffoldMet.push({ rank: r.rank, diff: r.rivalDiff });
    }
  }
  checkMet(scaffoldMet, '足場（目標を低くした通しプレイ）');
  checkMet(metYears.concat(scaffoldMet), '通常の通しプレイ＋足場');
});

test('6節 続投・更迭：目標を2年続けて下回ると更迭（ゲームが終わる）。1年だけなら続けられ、届けばその数え直し', () => {
  let fired = 0;
  let warnedThenMet = 0;
  let missMetMiss = 0;
  let consecutiveFired = 0;
  // 通常の config の通しプレイに、1年目の目標を少し低くした足場（getEasyRuns）を足して、同じ規則を見る
  // （通常の config だけでは未達のあと達成する年が少ない：T-113）。規則の確かめは全部の回に同じようにかける
  for (const run of getNormalRuns().concat(getEasyRuns())) {
    let prevMiss = false;
    for (let i = 0; i < run.years.length; i += 1) {
      const Y = run.years[i];
      const r = Y.result;
      if (!r) continue;
      const last = i === run.years.length - 1;
      if (r.met) {
        assert.equal(r.verdict, 'continue', `届いた年は続投（seed ${run.seed}）`);
        assert.equal(r.missStreak, 0);
        assert.ok(Y.resultActions.includes('nextYear'));
        assert.ok(!Y.resultActions.includes('toEnding'));
        prevMiss = false;
      } else if (prevMiss) {
        // 2年続けて下回った
        assert.equal(r.verdict, 'fired', `seed ${run.seed}・${Y.year}年目：2年続けて下回ったのに ${r.verdict}`);
        assert.deepEqual(Y.resultActions, ['toEnding'], '更迭では続けられない');
        assert.equal(run.endView.reason, 'fired');
        assert.ok(last, '更迭のあとも続いている');
        fired += 1;
        consecutiveFired += 1;
        prevMiss = true;
      } else {
        // 1年だけ下回った：続けられる
        assert.equal(r.verdict, 'warned', `seed ${run.seed}・${Y.year}年目：1年だけ下回ったのに ${r.verdict}`);
        assert.equal(r.missStreak, 1);
        assert.ok(Y.resultActions.includes('nextYear'), '1年だけなら続けられる');
        assert.ok(!Y.resultActions.includes('toEnding'));
        // このあとの年の様子
        const next = run.years[i + 1];
        if (next && next.result) {
          if (next.result.met) { warnedThenMet += 1; if (run.years[i + 2] && run.years[i + 2].result && !run.years[i + 2].result.met) { missMetMiss += 1; assert.equal(run.years[i + 2].result.verdict, 'warned', '届いたあとの1回の未達は、また警告から'); } }
        }
        prevMiss = true;
      }
    }
  }
  assert.ok(fired >= 100 && consecutiveFired === fired, `更迭 ${fired}`);
  assert.ok(warnedThenMet >= 20, `未達→達成 ${warnedThenMet}`);
  assert.ok(missMetMiss >= 5, `未達→達成→未達 ${missMetMiss}`);
});

test('6節 目標：目標視聴率は前の年の結果に応じて少しずつ上がる（下がらない）', () => {
  let rises = 0;
  // 通常の config の通しプレイに、1年目の目標を少し低くした足場（getEasyRuns）を足す（通常の config だけでは届く年が少なく、上がった年が足りない：T-113）
  for (const run of getNormalRuns().concat(getEasyRuns())) {
    for (let i = 1; i < run.years.length; i += 1) {
      const a = run.years[i - 1].result;
      const b = run.years[i].result;
      if (!a || !b) continue;
      assert.ok(b.target >= a.target - 1e-9, `seed ${run.seed}：目標が下がった ${a.target} → ${b.target}`);
      if (b.target > a.target + 1e-9) rises += 1;
      assert.ok(b.target - a.target < 5, `目標の上がり方が「少しずつ」でない ${a.target} → ${b.target}`);
      if (a.met) assert.ok(Math.abs(a.nextTarget - b.target) < 1e-9, '結果の画面の来年の目標と、次の年の目標が違う');
    }
  }
  assert.ok(rises >= 30, `上がった年 ${rises}`);
});

test('D-016・D-042・6節 勇退：在任4年以上で、その年に目標に届いた年（更迭でない。最高視聴率でなくてよい）だけ選べる。勇退でもゲームが終わる（終わりの結果カード → finish）', () => {
  // 6節（D-042。efc6e4d）：「在任4年以上で、その年に目標に届いていれば勇退を選べる（在任中の最高視聴率でなくてよい）」。数は企画書から写した
  const RETIRE_MIN_YEARS = 4;
  const runs = getLongRuns();
  let offered = 0;
  let retired = 0;
  let notBest = 0; // 選べた年のうち、その年が前の年までの在任中の最高でなかった年（最高でなくても選べる）
  for (const run of runs) {
    const avgs = [];
    for (const Y of run.years) {
      const r = Y.result;
      if (!r) continue;
      const bestSoFar = avgs.length ? Math.max(...avgs) : -Infinity;
      const canRetire = Y.resultActions.includes('retire');
      assert.equal(canRetire, r.canRetire, 'view の canRetire と actions の retire が食い違う');
      if (canRetire) {
        offered += 1;
        assert.ok(Y.year >= RETIRE_MIN_YEARS, `在任${Y.year}年目に勇退を選べる（在任が4年に満たない）`);
        assert.ok(r.verdict !== 'fired', '更迭の年に勇退を選べる');
        assert.ok(r.met, `目標に届かなかった年（平均 ${r.avgRating}、目標 ${r.target}）に勇退を選べる`);
        assert.ok(Y.resultActions.includes('nextYear'), '勇退を選べる年も続けられる');
        if (r.avgRating < bestSoFar - 1e-9) notBest += 1;
      }
      avgs.push(r.avgRating);
    }
    if (run.endView.reason === 'retired') {
      retired += 1;
      assert.equal(run.gameOver.reason, 'retired');
      assert.equal(run.ending.phase, 'ending');
      assert.equal(run.ending.finished, true, 'finish のあとは終わり');
      assert.ok(run.endView.reasonLabel.length > 0);
      assert.equal(run.endView.years, run.years.length);
      assert.equal(E.actions(run.ending).length, 0);
      assert.ok(Dopa.save.toBest(run.ending), '勇退でも最高記録が残る');
    }
  }
  assert.ok(offered >= 10 && retired >= 10, `勇退を選べた年 ${offered}、勇退で終わった ${retired}`);
  assert.ok(notBest >= 5, `在任中の最高でない年に勇退を選べた年 ${notBest}（最高でなくてよい）`);
  // 両方向（選べた年は必ず条件を満たす／条件を満たした年は必ず選べる）を、足場の通しプレイと、目標に届かない年がある通しプレイの全部の年で見る。
  // 選べない側（在任3年以下、更迭の年、届かなかった年）にも、それぞれ年があることを確かめる
  const seen = { offered: 0, early: 0, fired: 0, missed: 0 };
  for (const run of runs.concat(getEasyRuns(), getNormalRuns())) {
    for (const Y of run.years) {
      const r = Y.result;
      if (!r) continue;
      const canRetire = Y.resultActions.includes('retire');
      const expected = r.verdict !== 'fired' && Y.year >= RETIRE_MIN_YEARS && r.met;
      assert.equal(canRetire, expected, `seed ${run.seed}・${Y.year}年目：勇退を選べるか ${canRetire}（期待 ${expected}。verdict ${r.verdict}、目標に届いた ${r.met}）`);
      if (canRetire) seen.offered += 1;
      else if (Y.year < RETIRE_MIN_YEARS) seen.early += 1;
      else if (r.verdict === 'fired') seen.fired += 1;
      else if (!r.met) seen.missed += 1;
    }
  }
  assert.ok(seen.offered >= 10 && seen.early >= 30 && seen.fired >= 5 && seen.missed >= 5, `選べない側の年の数が足りない ${JSON.stringify(seen)}`);
  // 勇退した直後の操作：結果の画面から retire → ending（finish だけ）。更迭でない年に限る
  const run = runs.find((r) => r.endView.reason === 'retired');
  const retireAction = run.chosen[run.chosen.length - 2];
  assert.equal(retireAction.type, 'retire');
  assert.equal(run.chosen[run.chosen.length - 1].type, 'finish');
});

test('6節 終わりの結果カード：在任年数・最高視聴率・他局に勝った年の数・伝説の名演の数・組の勝敗の記録が、毎年の結果と合う', () => {
  const runs = getNormalRuns().concat(getLongRuns());
  for (const run of runs) {
    const card = run.endView;
    const done = run.years.filter((Y) => Y.judged);
    assert.equal(card.years, done.length, `seed ${run.seed}：在任年数`);
    const best = Math.max(...done.map((Y) => Y.judged.avgRating));
    assert.ok(Math.abs(card.bestRating - best) < 0.051, `seed ${run.seed}：最高視聴率 ${card.bestRating} ≠ ${best}`);
    assert.equal(card.rivalWins, done.filter((Y) => Y.judged.rivalDiff > 0).length, `seed ${run.seed}：他局に勝った年の数`);
    assert.equal(card.legendCount, done.reduce((n, Y) => n + Y.performed.filter((p) => p.grade === 'legend').length, 0), `seed ${run.seed}：伝説の名演の数`);
    const rec = { shu: 0, gin: 0, draw: 0 };
    for (const Y of done) rec[Y.showEnded.winner] += 1;
    assert.deepEqual(plainRecord(card.teamRecord), rec, `seed ${run.seed}：組の勝敗`);
  }
});
function plainRecord(r) { return { shu: r.shu, gin: r.gin, draw: r.draw }; }

// ---------------------------------------------------------------------------
// 3節 歌手の数値・育ち・保存
// ---------------------------------------------------------------------------

test('3節 歌手：人気・歌唱力・話題性（勢い）・届く世代（10代〜70代）・安定度・相性が見え、ジャンルは7つ（演歌・歌謡曲・J-POP 90年代〜今年）。旬の人ほど安定度が低い傾向', () => {
  const genres = new Set();
  const xs = [];
  const ys = [];
  let like = 0;
  let dislike = 0;
  for (let seed = 1; seed <= 150; seed += 1) {
    const v = E.view(E.create({ seed }));
    assert.ok(v.singers.length >= CAST, `歌手が ${v.singers.length} 組（出場の ${CAST} 組をそろえられる数）`);
    assert.equal(v.generations.length, 7);
    assert.deepEqual(Array.from(v.generations, (g) => g.label), ['10代', '20代', '30代', '40代', '50代', '60代', '70代']);
    for (const s of v.singers) {
      for (const k of ['name', 'genre', 'popularity', 'skill', 'buzz', 'stability', 'reach', 'relations']) assert.ok(s[k] !== undefined, `歌手に ${k} がない`);
      assert.equal(s.reach.length, 7);
      assert.ok(typeof s.name === 'string' && s.name.length > 0);
      genres.add(s.genre);
      xs.push(s.buzz);
      ys.push(s.stability);
      for (const r of s.relations) { if (r.kind === 'like') like += 1; else if (r.kind === 'dislike') dislike += 1; else assert.fail('相性の種類 ' + r.kind); }
      if (s.appearances === 0) assert.equal(s.tier, 'rookie', '出場0回は初出場');
      else assert.notEqual(s.tier, 'rookie');
    }
  }
  assert.deepEqual(Array.from(genres).sort(), GENRES.slice().sort());
  assert.ok(like > 50 && dislike > 50, `仲よし ${like}、不仲 ${dislike}`);
  const mean = (a) => a.reduce((p, c) => p + c, 0) / a.length;
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < xs.length; i += 1) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  assert.ok(sxy / Math.sqrt(sxx * syy) < -0.1, `旬（勢い）と安定度の相関 ${sxy / Math.sqrt(sxx * syy)}`);
});

test('3節・16.1 歌手の人気・勢いは、年の中では履歴の上下の行（と週刊誌の報道）だけで動き、歌唱力・安定度は年の中で動かない', () => {
  const stats = { rows: 0, tabloid: 0, years: 0, grown: 0 };
  for (let seed = 1; seed <= 100; seed += 1) {
    D.playOne(E, {
      seed: 52000 + seed,
      yearCap: 3,
      onStep({ before, action, result }) {
        const after = result.state;
        if (action.type === 'nextYear') {
          stats.years += 1;
          for (const x of after.singers) {
            const b = before.singers.find((y) => y.id === x.id);
            if (b && (b.popularity !== x.popularity || b.buzz !== x.buzz)) stats.grown += 1;
          }
          return;
        }
        // この1歩で流れた上下の行（歌手の上下と、週刊誌の報道の「勢い a→b」）を、流れた順に
        const moves = [];
        for (const e of result.events) {
          if (e.type !== 'fed') continue;
          for (const it of e.items) {
            const m = /（[^（）]*(勢い|人気) (\d+)→(\d+)）/.exec(it.text);
            if (!m) continue;
            const who = after.singers.find((x) => it.text.startsWith(`${x.name} `) || it.text.startsWith(`${x.name}に`));
            assert.ok(who, `seed ${seed}：上下の行の歌手が分からない ${it.text}`);
            moves.push({ id: who.id, field: m[1] === '勢い' ? 'buzz' : 'popularity', before: Number(m[2]), after: Number(m[3]) });
            if (it.kind === 'trouble') stats.tabloid += 1;
          }
        }
        stats.rows += moves.length;
        for (const x of after.singers) {
          const b = before.singers.find((y) => y.id === x.id);
          assert.equal(x.skill, b.skill, `seed ${seed} ${before.phase}：歌唱力が年の中で動いた（${x.name}）`);
          assert.equal(x.stability, b.stability, `seed ${seed} ${before.phase}：安定度が年の中で動いた（${x.name}）`);
          for (const field of ['popularity', 'buzz']) {
            let v = b[field];
            for (const m of moves.filter((y) => y.id === x.id && y.field === field)) {
              assert.equal(m.before, v, `seed ${seed}：${x.name} ${field} の行の前の値`);
              v = m.after;
            }
            assert.equal(x[field], v, `seed ${seed} ${before.phase}：${x.name} の ${field} が、行のないところで動いた（${b[field]}→${x[field]}）`);
          }
        }
      },
    });
  }
  assert.ok(stats.rows >= 500 && stats.tabloid >= 10 && stats.years >= 50 && stats.grown >= 50, JSON.stringify(stats));
});

test('3節 歌手は年をまたいで育つ：出場した歌手は出場回数が1回増え、初出場→常連→大御所と格が上がる。プレイの途中で新しい歌手がデビューする', () => {
  const tierRank = { rookie: 0, regular: 1, veteran: 2 };
  let grew = 0;
  let debuts = 0;
  let tierUp = 0;
  for (let seed = 1; seed <= 25; seed += 1) {
    const { Dopa: LD, E: LE } = D.load();
    LD.config.producer.targetStart = 10; // 更迭されずに何年も続ける足場（T-117：他局が強くなり、世代の取りこぼしの係数もかかるので、目標を十分に低くする）
    LD.config.producer.targetStep = 0; // 足場：目標が上がらない（T-120：おまかせが世代も見て自局の平均が少し下がり、年ごとの上がり幅で7〜8年目に目標が平均を超えるシードが出た。歌手の育ちを見るこのテストに、目標の上がり方は関係しない）
    LD.config.producer.targetRiseMax = 0;
    let s = LE.create({ seed });
    const names0 = new Set(LE.view(s).singers.map((x) => x.name));
    for (let year = 1; year <= 8; year += 1) {
      s = reachWith(LE, s, 'result');
      const before = LE.view(s).singers;
      const cast = new Set(before.filter((x) => x.cast).map((x) => x.id));
      const byId = new Map(before.map((x) => [x.id, x]));
      const r = LE.apply(s, { type: 'nextYear' });
      assert.ok(!isRejected(r));
      s = r.state;
      const after = LE.view(s).singers;
      const afterById = new Map(after.map((x) => [x.id, x]));
      for (const id of cast) {
        const a = afterById.get(id);
        if (!a) continue; // 引退
        assert.ok(a.appearances >= byId.get(id).appearances + 1, `${a.name}：出場したのに出場回数が増えない`);
        assert.ok(tierRank[a.tier] >= tierRank[byId.get(id).tier], '格が下がった');
        if (tierRank[a.tier] > tierRank[byId.get(id).tier]) tierUp += 1;
        grew += 1;
      }
      for (const [id, b] of byId) {
        if (cast.has(id)) continue;
        const a = afterById.get(id);
        if (a) assert.equal(a.appearances, b.appearances, `${a.name}：出場していないのに出場回数が変わった`);
      }
      for (const x of after) if (!names0.has(x.name)) { debuts += 1; names0.add(x.name); assert.equal(x.appearances, 0, '新人は出場0回'); assert.equal(x.tier, 'rookie'); }
      const evs = r.events.filter((e) => e.type === 'yearStarted');
      assert.equal(evs.length, 1);
      assert.ok(after.length >= CAST, `歌手が ${after.length} 組に減った（出場の ${CAST} 組をそろえられない）`);
    }
  }
  assert.ok(grew > 500, `出場して育った歌手 ${grew}`);
  assert.ok(debuts >= 20, `デビュー ${debuts}`);
  assert.ok(tierUp >= 20, `格が上がった ${tierUp}`);
});
// ---------------------------------------------------------------------------
// 15.1・17.7 歌手の顔ぶれと出場の数（出場は D-066。顔ぶれの数は 17.7「約50人」＝D-106・D-107 で、15.1 の16組から替わった。T-805 の検証で書き直した）
// ---------------------------------------------------------------------------

// 出場は各組4組・計8組（D-066。17.7 の8連）。顔ぶれは約50人（17.7。「前後」の幅は 48〜54 と読む）。
// ジャンルの内訳は古いジャンル（演歌・歌謡曲・90年代）に寄せる（15.1）
const PER_TEAM_15_1 = 4;
const ROSTER_RANGE_17_7 = [48, 54];
const OLD_GENRES = ['enka', 'kayo', 'y90']; // 古いジャンル
const NEW_GENRES = ['y20', 'now']; // 新しいジャンル（2020年代・今年）

function genreCounts(singers) {
  const c = {};
  for (const g of GENRES) c[g] = 0;
  for (const x of singers) c[x.genre] += 1;
  return c;
}
const sumOf = (c, keys) => keys.reduce((a, k) => a + c[k], 0);

test('15.1・17.7 顔ぶれ約50人・各組4組（計8組）：config の数と、1年目の顔ぶれ・出場の数', () => {
  assert.equal(Dopa.config.cast.perTeam, PER_TEAM_15_1, '各組の組数が企画書15.1（4組）と違う');
  const [lo, hi] = ROSTER_RANGE_17_7;
  const total = Object.values(Dopa.config.singer.roster.perGenre).reduce((a, b) => a + b, 0);
  assert.ok(total >= lo && total <= hi, `顔ぶれの数（singer.roster.perGenre の合計 ${total}）が約50人でない`);
  for (const g of GENRES) assert.ok(Dopa.config.singer.roster.perGenre[g] >= 2, `${g} が 2 組未満`);
  assert.ok(sumOf(Dopa.config.singer.roster.perGenre, OLD_GENRES) >= sumOf(Dopa.config.singer.roster.perGenre, NEW_GENRES), '内訳が古いジャンル寄りでない');
  for (const seed of [1, 2, 3]) {
    const v = E.view(E.create({ seed }));
    assert.ok(v.singers.length >= lo && v.singers.length <= hi, `seed ${seed}：1年目の顔ぶれ ${v.singers.length}人`);
    assert.equal(v.singers.filter((x) => x.cast).length, 0, `seed ${seed}：抽選の前に出場者がいる`);
    assert.equal(v.teams.length, 2);
    // 歌手の抽選のあと（本番の前）は、各組4組の8組
    const after = E.view(reach(E.create({ seed }), 'show')).singers.filter((x) => x.cast);
    assert.equal(after.length, PER_TEAM_15_1 * 2, `seed ${seed}：出場が 8 でない`);
    for (const t of v.teams) assert.equal(after.filter((x) => x.team === t.key).length, PER_TEAM_15_1, `seed ${seed}：${t.key}`);
  }
});

test('15.1・17.7 顔ぶれ：年の始めは約50人（48〜54）。内訳は古いジャンル（演歌・歌謡曲・90年代）の合計が新しいジャンル（2020年代・今年）の合計を下回らず、デビューのあとも新しいジャンルへ戻らない（seed 1〜100・1〜5年目）', () => {
  const lo = ROSTER_RANGE_17_7[0];
  const hi = ROSTER_RANGE_17_7[1];
  let starts = 0;
  let sizeSum = 0;
  let sizeMin = 99;
  let sizeMax = 0;
  let debuts = 0;
  const oldLessThanNew = []; // 古い合計が新しい合計を下回った年の始め（1回ごとに必ずそうなる、とは企画書にない。「寄せる」＝傾き）
  const oldSum = [0, 0, 0, 0, 0];
  const newSum = [0, 0, 0, 0, 0];
  for (let seed = 1; seed <= 100; seed += 1) {
    const { Dopa: LD, E: LE } = D.load();
    LD.config.producer.targetStart = 10; // 足場：更迭されずに5年続ける（歌手の顔ぶれを見るテストに、目標の上がり方は関係しない）
    LD.config.producer.targetStep = 0;
    LD.config.producer.targetRiseMax = 0;
    let s = LE.create({ seed });
    const names0 = new Set(LE.view(s).singers.map((x) => x.name));
    for (let year = 1; year <= 5; year += 1) {
      const singers = LE.view(s).singers;
      const c = genreCounts(singers);
      starts += 1;
      sizeSum += singers.length;
      sizeMin = Math.min(sizeMin, singers.length);
      sizeMax = Math.max(sizeMax, singers.length);
      assert.ok(singers.length >= lo && singers.length <= hi, `seed ${seed}・${year}年目の始め：顔ぶれ ${singers.length} 人（${lo}〜${hi}の外）`);
      if (year === 1) for (const g of GENRES) assert.ok(c[g] >= 2, `seed ${seed}：1年目の ${g} が ${c[g]} 組（各ジャンル2組以上）`);
      const o = sumOf(c, OLD_GENRES);
      const n = sumOf(c, NEW_GENRES);
      oldSum[year - 1] += o;
      newSum[year - 1] += n;
      if (o < n) oldLessThanNew.push(`seed ${seed}・${year}年目 ${JSON.stringify(c)}`);
      if (year === 1) assert.ok(o >= n, `seed ${seed}：1年目の始めで古いジャンル ${o} 組が新しいジャンル ${n} 組を下回った（${JSON.stringify(c)}）`);
      for (const x of singers) if (!names0.has(x.name)) { debuts += 1; names0.add(x.name); }
      if (year === 5) break;
      s = reachWith(LE, s, 'result');
      s = LE.apply(s, { type: 'nextYear' }).state;
    }
  }
  assert.equal(starts, 500);
  // 「内訳は古いジャンルに寄せる」「デビューと引退があっても」＝傾きが年を重ねても残る。年ごとの平均（100組の顔ぶれ）で、古い合計が新しい合計を下回らない
  for (let y = 0; y < 5; y += 1) assert.ok(oldSum[y] >= newSum[y] + 100, `${y + 1}年目の始めの平均：古いジャンル ${oldSum[y] / 100} 組、新しいジャンル ${newSum[y] / 100} 組（古い側が 1 組以上多いはず）`);
  assert.ok(oldLessThanNew.length <= starts * 0.02, `古いジャンルが新しいジャンルを下回った年の始め ${oldLessThanNew.length}/${starts}：${oldLessThanNew.join(' ／ ')}`);
  assert.ok(debuts >= 100, `デビューを ${debuts} 人しか見なかった（デビューのあとの内訳を見ていない）`);
  console.log('15.1・17.7 年の始めの顔ぶれ：', JSON.stringify({ 平均: Math.round((sizeSum / starts) * 100) / 100, 最小: sizeMin, 最大: sizeMax, 年の数: starts, デビュー: debuts, 古いが新しいを下回った年の始め: oldLessThanNew.length }));
});

// ---------------------------------------------------------------------------
// 17.7 ポジションと向き（見本の POS・C の表。uta-m8-mock.js）
// ---------------------------------------------------------------------------

test('17.7 ポジションと向き：歌う順の場所ごとに、足される分は「珍しさの力 × 向き（合う1.5・どちらでもない1・合わない0.5）× 場所の重み」。7ジャンル × 8か所 × 4つの珍しさが見本の表のとおりで、その分が本番の数字に入る', () => {
  const state = D.plain(reachWith(E, E.create({ seed: 4 }), 'show'));
  for (const c of state.cast) state.singers.find((x) => x.id === c.id).ability = 'none'; // 能力は uta-traits が見る
  // 抽選の上乗せ（企画・スポンサー・司会・演出・ゲスト・夏フェス）も外す。ここは場所と向きだけを見る（T-806）
  state.choices = { theme: null, sponsor: null, host: null, stage: null };
  state.guest = null;
  state.gacha.festId = null;
  // [出場回数, 名物歌手の印, 珍しさの番号]：N・R・SR は抽選の歌手（出場回数で決まる）、SSR は名物歌手（黒潮 剛平の印）で出場回数を変える
  const kinds = [[0, null, 0], [1, null, 1], [2, null, 1], [3, null, 1], [5, null, 1], [6, null, 2], [0, 'kuroshio', 3], [1, 'kuroshio', 3], [3, 'kuroshio', 3]];
  // 先頭から順に歌わせながら、i 番目の組の足し（performed.boost）を見る。同じ組の位置の違いを1回の本番でまとめて確かめる
  let checked = 0;
  for (let g = 0; g < M.GENRES.length; g += 1) {
    for (const [ap, star, k] of kinds) {
      let s = D.plain(state);
      for (const c of s.cast) Object.assign(s.singers.find((x) => x.id === c.id), { genre: M.GENRES[g], appearances: ap, star });
      for (let i = 0; i < CAST; i += 1) {
        const pos = M.POSITIONS[i];
        const want = M.POWER[k] * M.FIT[pos.fit(g, ap, k)] * pos.w;
        const r = E.apply(s, { type: 'perform' });
        s = r.state;
        const e = r.events.find((x) => x.type === 'performed');
        assert.ok(Math.abs(e.boost - want) <= 0.0501, `${M.GENRES[g]}・出場${ap}・${M.RARE[k]} を ${pos.name} に：足し ${e.boost}（見本は ${want}）`);
        checked += 1;
      }
    }
  }
  assert.equal(checked, M.GENRES.length * kinds.length * CAST);
  // 足した分は、その組の時間の分ごとの数字にそのまま入る（同じ state で、ジャンルだけを変えた2つの差）
  const run = (genre) => {
    let s = D.plain(state);
    Object.assign(s.singers.find((x) => x.id === s.cast[0].id), { genre, appearances: 1, star: null });
    const r = E.apply(s, { type: 'perform' });
    return r.events.find((x) => x.type === 'performed');
  };
  const [bad, good] = [run('enka'), run('now')]; // 歌い出し1：演歌は合わない、今年の曲は合う
  assert.equal(good.grade, bad.grade);
  good.curve.forEach((p, j) => assert.ok(Math.abs(p.us - bad.curve[j].us - (good.boost - bad.boost)) <= 0.1001, `${p.us} − ${bad.curve[j].us} と ${good.boost} − ${bad.boost}`));
  assert.ok(Math.abs(good.boost - bad.boost - 6) <= 0.0501);
});

test('9節 保存：キーは dopautagassen.v1。終わったプレイの記録（在任年数・最高視聴率）だけを toBest で取り出せ、途中の state からは取れない', () => {
  assert.equal(Dopa.config.storage.key, 'dopautagassen.v1');
  const s = E.create({ seed: 5 });
  assert.equal(Dopa.save.toBest(s), null, '途中の state から記録が取れる');
  const run = getNormalRuns()[0];
  const best = Dopa.save.toBest(run.ending);
  assert.ok(best);
  assert.equal(best.years, run.endView.years);
  assert.equal(best.bestRating, run.endView.bestRating);
  // 古い最高記録と合わせると、在任年数も最高視聴率も大きいほうが残る
  const merged = Dopa.save.mergeBest({ years: 99, bestRating: 1, rivalWins: 0, legendCount: 0, mode: 'normal' }, best);
  assert.equal(merged.years, 99);
  assert.equal(merged.bestRating, Math.max(1, best.bestRating));
});
