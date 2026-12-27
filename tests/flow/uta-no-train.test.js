'use strict';
// 育成スピンを外した（企画書16.1。D-073）ことを、企画書の文から確かめるテスト（持ち主：qa。M7 の回409。T-701）。
// 前の uta-train.test.js・uta-train-dropout.test.js（2節・5節の「春・夏・秋の育成スピン」と D-045）は、16.1 がその節を置きかえたので消し、
// 代わりにこの1本を置いた（「勢い・人気の上下は裏側で動く」「次の予定の並び」は16.1の形にしてここに残した）。
//
// 確かめる文（docs/game-design.md 16.1・2節）：
//   (1) 「春・夏・秋の育成スピンをなくす」「プレイヤーが歌手を直接育てる手段は持たない」
//   (2) 5月〜10月に止まるのは、企画会議（5月）・スポンサー営業（5月）・出演交渉（16.12・D-093：5月・8月・9月の3回）・歌手の打診（10月）・演出の発注（10月）と、
//       勝手に起きるもの（2節の表）だけ。ケチ進行は「予算が足りなくなったとき」の画面なので、残りが0を割ったときだけ許す
//   (3) 「歌手の数値（人気・勢いなど）は、年の中のできごと（新曲のヒット・ドラマの主題歌・話題・不祥事）と、毎年の伸び・衰えだけで動く」
//       ＝ 年の中の人気・勢いの動きは、履歴の勢い・人気の上下の行の合計と合う。行のない動きは、2節「出場歌手の発表…話題性が動く」の
//       発表だけ（出場者の勢いが下がらず動く。docs/api.md では発表の画面に入るとき）。歌唱力・安定度は年の中で動かない
// 数値は企画書にないので決め打たない。「空回りでないこと」の下限は、測った値の半分以下に置いた。
// 乱数はテスト側のシード付き。エンジンは Dopa.engine。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

const RUNS_NORMAL = 250;
const RUNS_LONG = 30;
const LONG_YEAR_CAP = 9;
const LOW_TARGET = 5; // uta-play.test.js と同じ足場：更迭されずに何年も続けるため（このテストだけ）
const FIELD_OF = { 人気: 'popularity', 勢い: 'buzz', 話題性: 'buzz' }; // 画面の言葉（3節の表「話題性（勢い）」）→ 歌手の数値
const ROW_RE = /(人気|勢い|話題性) (\d+(?:\.\d+)?)→(\d+(?:\.\d+)?)/g;
// 予定のイベントのキー（docs/api.md 12.12 の暦）→ 画面の phase と、止まる月。1年に1回ずつ
const PLAN_EVENTS = { plan: ['plan', 5], sponsor: ['sponsor', 5], booking: ['booking', 5], summer: ['booking', 8], trend: ['booking', 9], offer: ['offer', 10], stage: ['stage', 10] };

const monthOfDay = (day) => {
  let d = day;
  for (let m = 4; m <= 12; m += 1) {
    if (d < D.MONTH_DAYS[m]) return m;
    d -= D.MONTH_DAYS[m];
  }
  throw new Error('日付の外 ' + day);
};

// 履歴の行 → 歌手の数値の動き。名前は長いほうを先に当てる（名前の一部が別の名前でも取り違えない）
function statRows(items, singers, where) {
  const byLen = singers.slice().sort((a, b) => b.name.length - a.name.length);
  const out = [];
  for (const it of items) {
    const text = String(it.text || '');
    for (const m of text.matchAll(ROW_RE)) {
      const s = byLen.find((x) => text.includes(x.name));
      assert.ok(s, `${where}：勢い・人気の行に顔ぶれの歌手の名前がない「${text}」`);
      out.push({ id: s.id, field: FIELD_OF[m[1]], before: Number(m[2]), after: Number(m[3]), text });
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// 通しプレイ（通常の config と、目標を低くして何年も続ける config）。1回だけ走らせて、全部の確かめを1歩ごとに行い、数を返す
// ---------------------------------------------------------------------------
let scanned = null;
let scanFail = null;
function scan() {
  if (scanFail) throw scanFail;
  if (scanned) return scanned;
  const count = {
    years: 0, stepsChecked: 0, months: {}, scheduled: Object.fromEntries(Object.keys(PLAN_EVENTS).map((k) => [k, 0])), random: {}, cut: 0,
    rows: 0, rowsBuzzUp: 0, rowsBuzzDown: 0, rowsPopUp: 0, newSong: 0, drama: 0, tabloid: 0, announceMoved: 0, yearsSummed: 0, growthMoved: 0, rejected: 0,
  };
  const run = (Dopa, E, seed, opts) => {
    const seenPhase = new Set();
    let start = null; // 今年の4月1日の view の歌手
    let announce = {}; // 今年の発表で動いた勢い { id: 幅 }
    let yearScheduled = {};
    const snap = (state) => new Map(E.view(state).singers.map((s) => [s.id, { popularity: s.popularity, buzz: s.buzz, skill: s.skill, stability: s.stability, name: s.name }]));
    D.playOne(E, {
      seed,
      yearCap: opts.yearCap,
      maxSteps: opts.yearCap ? D.STEP_CAP_LONG : D.STEP_CAP,
      weights: opts.weights,
      onState(state, ctx) {
        if (ctx.result === null) start = snap(state);
      },
      onStep({ before, action, result }) {
        const after = result.state;
        const where = `seed ${seed}・${before.year}年目・${before.phase}→${after.phase}・${action.type}`;
        count.stepsChecked += 1;

        // (1) 育成スピンはどこにもない
        assert.notEqual(after.phase, 'train', `${where}：phase train がある`);
        assert.ok(!E.actions(after).some((a) => a.type === 'spinTrain'), `${where}：spinTrain が出ている`);
        for (const e of result.events) {
          assert.notEqual(e.type, 'trainSpun', `${where}：trainSpun が出た`);
          if (e.type === 'eventOpened') assert.ok(!/train/i.test(e.key), `${where}：育成のイベント ${e.key} が開いた`);
          if (e.type === 'fed') for (const it of e.items) assert.ok(!String(it.text).includes('育成'), `${where}：履歴に育成の行「${it.text}」`);
        }
        if (!seenPhase.has(after.phase) && after.phase !== 'ending') {
          // 前の版の操作を出しても断られ、何も変わらない（phase ごとに1回）
          seenPhase.add(after.phase);
          const json = JSON.stringify(after);
          const r = E.apply(after, { type: 'spinTrain', singerId: after.singers[0].id });
          assert.ok(r.events.length === 1 && r.events[0].type === 'rejected' && JSON.stringify(r.state) === json, `${where}：${after.phase} で spinTrain が通った`);
          count.rejected += 1;
          const v = E.view(after);
          assert.ok(!v.train, `${where}：view に train がある`);
        }

        // (2) 5月〜10月に止まる画面
        if (before.phase === 'year' && after.phase !== 'year') {
          assert.ok(result.events.some((e) => e.type === 'eventOpened' && e.key === after.phase), `${where}：eventOpened なしで画面が変わった`);
        }
        for (const e of result.events) {
          if (e.type !== 'eventOpened') continue;
          const month = monthOfDay(e.day);
          if (month < 5 || month > 10) continue;
          count.months[month] = (count.months[month] || 0) + 1;
          if (['plan', 'sponsor', 'booking', 'offer', 'stage'].includes(e.key) && !e.random) {
            const k = e.scheduled || e.key; // 予定のキー（docs/api.md 12.12。出演交渉は3回とも key は booking で、scheduled が回ごと）
            assert.ok(PLAN_EVENTS[k] && PLAN_EVENTS[k][0] === e.key, `${where}：予定のキー ${k} と画面 ${e.key} が合わない`);
            assert.equal(month, PLAN_EVENTS[k][1], `${where}：予定のイベント ${k} が ${month}月`);
            count.scheduled[k] += 1;
            yearScheduled[k] = (yearScheduled[k] || 0) + 1;
          } else if (['news', 'guest', 'trouble'].includes(e.key)) {
            count.random[e.key] = (count.random[e.key] || 0) + 1;
          } else if (e.key === 'cut') {
            assert.ok(E.view(after).budget.left < 0, `${where}：残りが0以上なのにケチ進行`);
            count.cut += 1;
          } else {
            assert.fail(`${where}：${month}月に、16.1 で止まるはずのない画面 ${e.key} が開いた（random ${e.random}）`);
          }
        }

        if (action.type === 'nextYear') {
          // 毎年の伸び・衰え：年をまたぐときは行がなくても動く
          const now = snap(after);
          for (const [id, s] of now) {
            const b = before.singers.find((x) => x.id === id);
            if (b && (b.popularity !== s.popularity || b.buzz !== s.buzz)) count.growthMoved += 1;
          }
          start = now;
          announce = {};
          yearScheduled = {};
          return;
        }

        // (3) 年の中の動き（1歩ごと）
        const items = result.events.filter((e) => e.type === 'fed').flatMap((e) => e.items);
        const rows = statRows(items, after.singers, where);
        // 出場歌手の発表（docs/api.md：発表の画面に入るときに話題性が動く）。出場者は開いたあとの view で見る
        const isAnnounce = result.events.some((e) => e.type === 'eventOpened' && e.key === 'announce');
        if (action.type !== 'advance') assert.deepEqual(rows.map((r) => r.text), [], `${where}：年の進行でない操作で勢い・人気の上下の行が出た`);
        const castIds = isAnnounce ? new Set(E.view(after).singers.filter((x) => x.cast).map((x) => x.id)) : new Set();
        assert.deepEqual(after.singers.map((s) => s.id), before.singers.map((s) => s.id), `${where}：年の途中で顔ぶれが変わった`);
        after.singers.forEach((s, i) => {
          const b = before.singers[i];
          assert.equal(s.skill, b.skill, `${where}：${s.name} の歌唱力が年の途中で動いた`);
          assert.equal(s.stability, b.stability, `${where}：${s.name} の安定度が年の途中で動いた`);
          for (const field of ['popularity', 'buzz']) {
            let value = b[field];
            for (const r of rows.filter((x) => x.id === s.id && x.field === field)) {
              assert.equal(r.before, value, `${where}：行の「前」が直前の値と違う「${r.text}」`);
              value = r.after;
            }
            if (isAnnounce && field === 'buzz' && castIds.has(s.id)) {
              // 行のぶん（発表の日までの年の進行）に、発表で動いた分が上に足される
              assert.ok(s.buzz >= value, `${where}：発表で ${s.name} の勢いが下がった ${value}→${s.buzz}`);
              if (s.buzz > value) { announce[s.id] = (announce[s.id] || 0) + (s.buzz - value); count.announceMoved += 1; }
              continue;
            }
            assert.equal(s[field], value, `${where}：${s.name} の ${field} の動き（${b[field]}→${s[field]}）が、履歴の行の合計と合わない`);
          }
        });
        for (const r of rows) {
          count.rows += 1;
          if (r.field === 'buzz' && r.after > r.before) count.rowsBuzzUp += 1;
          if (r.field === 'buzz' && r.after < r.before) count.rowsBuzzDown += 1;
          if (r.field === 'popularity' && r.after > r.before) count.rowsPopUp += 1;
          if (r.text.includes('新曲')) count.newSong += 1;
          if (r.text.includes('主題歌')) count.drama += 1;
          if (r.text.includes('週刊誌')) count.tabloid += 1;
        }

        // (3) 年の合計：結果の画面で、4月1日からの動き ＝ 今年の履歴の行の合計 ＋ 発表で動いた分
        if (after.phase === 'result' && before.phase !== 'result') {
          count.years += 1;
          for (const k of Object.keys(count.scheduled)) assert.equal(yearScheduled[k], 1, `${where}：5月〜10月の予定のイベント ${k} が ${yearScheduled[k] || 0} 回`);
          const v = E.view(after);
          const all = statRows(v.feed, after.singers, where + '（1年の履歴）');
          for (const s of v.singers) {
            const b = start.get(s.id);
            assert.ok(b, `${where}：4月1日にいない歌手 ${s.name}`);
            for (const field of ['popularity', 'buzz']) {
              const sum = all.filter((x) => x.id === s.id && x.field === field).reduce((a, x) => a + (x.after - x.before), 0);
              const bonus = field === 'buzz' ? announce[s.id] || 0 : 0;
              assert.equal(s[field] - b[field], sum + bonus, `${where}：${s.name} の1年の ${field} の動き（${b[field]}→${s[field]}）が、履歴の行の合計 ${sum} ＋ 発表 ${bonus} と合わない`);
              count.yearsSummed += 1;
            }
            assert.equal(s.skill, b.skill, `${where}：${s.name} の歌唱力が1年の中で動いた`);
            assert.equal(s.stability, b.stability, `${where}：${s.name} の安定度が1年の中で動いた`);
          }
        }
      },
    });
  };
  try {
    const normal = D.load();
    for (let i = 0; i < RUNS_NORMAL; i += 1) run(normal.Dopa, normal.E, 63000 + i, {});
    const long = D.load();
    long.Dopa.config.producer.targetStart = LOW_TARGET;
    for (let i = 0; i < RUNS_LONG; i += 1) run(long.Dopa, long.E, 73000 + i, { yearCap: LONG_YEAR_CAP });
  } catch (e) { scanFail = e; throw e; }
  scanned = count;
  console.log('uta-no-train：', JSON.stringify(count));
  return count;
}

test('16.1 育成スピンをなくす：予定のイベントにも config にも育成スピンがない（春・夏・秋のどれもない）', () => {
  const { Dopa, E } = D.load();
  for (const ev of Dopa.config.events) assert.ok(!/train/i.test(ev.key) && !ev.label.includes('育成'), `config.events に育成スピン ${ev.key}`);
  for (const key of Object.keys(Dopa.config.calendar.eventDates)) assert.ok(!/train/i.test(key), `予定の日に育成スピン ${key}`);
  for (const seed of [11, 12, 13]) {
    let s = E.create({ seed });
    const seen = [];
    for (let n = 0; s.phase !== 'result' && n < D.STEP_CAP; n += 1) {
      if (s.phase === 'year') {
        const label = E.view(s).next && E.view(s).next.label;
        if (seen[seen.length - 1] !== label) seen.push(label);
      }
      s = E.apply(s, E.actions(s)[0]).state;
    }
    assert.equal(s.phase, 'result', `seed ${seed}：結果まで進めた`);
    // 2節の表（育成スピンの3行を除く）に声がけ会議（16.2。スポンサー営業のあと＝D-074 (b3)。名前は16.8で「出演交渉」）と、8月・9月の回（16.12）を足した順に
    // 「次の予定」が出る
    assert.deepEqual(seen, ['予算会議', '企画会議', 'スポンサー営業', '出演交渉', '夏の出演交渉', '秋の出演交渉', '歌手の打診', '演出の発注', '出場歌手の発表', '曲順の発表', '大晦日 本番'], `seed ${seed}：次の予定の並び`);
  }
});

test('16.1 育成スピンをなくす：通しプレイのどの画面・操作・イベント・履歴にも育成がなく、前の版の操作 spinTrain は断られる', () => {
  const c = scan();
  assert.ok(c.stepsChecked >= 40000, `見た歩数 ${c.stepsChecked}`);
  assert.ok(c.rejected >= (RUNS_NORMAL + RUNS_LONG) * 5, `spinTrain が断られるのを見た数 ${c.rejected}`);
});

test('16.1・16.12 5月〜10月に止まるのは、企画会議・スポンサー営業・出演交渉（5月・8月・9月）・打診・演出の発注（毎年1回ずつ）と勝手に起きるもの（とお金が足りないときのケチ進行）だけ', () => {
  const c = scan();
  assert.ok(c.years >= 400, `見た年 ${c.years}`);
  assert.ok((c.random.news || 0) >= 30 && (c.random.guest || 0) >= 5, `勝手に起きるもの ${JSON.stringify(c.random)}（空回りでない）`);
  // 前の版の夏の育成スピン（8月）はない。8月の予定は夏の出演交渉だけ（月と予定のキーの組は scan で1歩ずつ確かめた）
  assert.ok(c.scheduled.summer >= c.years && c.scheduled.booking >= c.years && c.scheduled.trend >= c.years, `出演交渉の回 ${JSON.stringify(c.scheduled)}（年 ${c.years}）`);
});

test('16.1 歌手の人気・勢いは、年の中では履歴の上下の行（と発表の話題性）だけ、年をまたぐと伸び・衰えで動く。歌唱力・安定度は年の中で動かない', () => {
  const c = scan();
  assert.ok(c.yearsSummed >= 400 * 16 * 2 * 0.9, `1年の合計を比べた数 ${c.yearsSummed}`);
  assert.ok(c.rows >= 1000, `勢い・人気の上下の行 ${c.rows}`);
  assert.ok(c.rowsBuzzUp >= 200 && c.rowsBuzzDown >= 100 && c.rowsPopUp >= 100, `向きごとの行 ${JSON.stringify(c)}`);
  assert.ok(c.newSong >= 100 && c.drama >= 100 && c.tabloid >= 20, `できごとごとの行：新曲 ${c.newSong}・主題歌 ${c.drama}・週刊誌 ${c.tabloid}`);
  assert.ok(c.announceMoved >= 500, `発表で勢いが動いた ${c.announceMoved}`);
  assert.ok(c.growthMoved >= 100, `年をまたいで人気・勢いが動いた ${c.growthMoved}`);
});
