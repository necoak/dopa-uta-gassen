'use strict';
// 企画書 0.2 から書いたテスト（持ち主：qa。T-111。docs/backlog.md「T-111 の完了条件」2）。ドパ歌のもの。
//
// ここは `docs/game-design.md`（0.2）と、そこが引く決定（D-010〜D-016・D-021）の文章だけから期待値を書く。
// 実装（src/engine/）の中身には合わせない。数字は企画書から写す（config から読まない。config と企画書が食い違ったら、ここが落ちて知らせる）。
// config や state の中身を読むのは、企画書に数がない（Q3・Q6・Q7 で M1 が決めるもの）ところと、テストの足場（目標を低くして長く続ける）だけで、そこに注を付けた。
// 画面に出す言葉と phase・操作・イベントの名前は docs/api.md のキー（企画書の言葉と対応する）。
// テスト名の先頭は企画書の節（「2節」「D-015」など）。
// 乱数はテスト側のシード付き。エンジンは Dopa.engine。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');
const P = require('./uta-pick-driver.js');
const { noPreselect } = require('../helpers/engine.js');

const { Dopa, E } = D.load();

// ---------------------------------------------------------------------------
// 企画書から写した数字と言葉
// ---------------------------------------------------------------------------
// 出場の数は config（cast.perTeam）から読む（15.1 で6→4に変わったように、企画書の見直しで動く数なので決め打ちしない）。
// ただし企画書の数そのものは、下の「15.1 顔ぶれと出場の数」のテストが企画書から写した 4 と 16 で固定している（config が企画書とずれたらそこが落ちる）
const PER_TEAM = Dopa.config.cast.perTeam; // 13節・15.1：各組の組数（D-066 で4）
const CAST = PER_TEAM * 2;
const MAX_SPONSORS = 2; // 2節：スポンサー営業は2社まで
const TEAM_LABELS = ['朱組', '銀組']; // D-003
const GENRES = ['enka', 'kayo', 'y90', 'y00', 'y10', 'y20', 'now']; // 3節のジャンル7つ（docs/api.md 3節のキー）
const SCHEDULED = D.SCHEDULED; // 2節「1年の流れ」の順（11個。16.1・16.2・16.12）：予算会議・企画会議・スポンサー営業・出演交渉（5月・8月・9月）・歌手の打診・演出の発注・出場歌手の発表・曲順の発表・本番
const RANK_ORDER = ['D', 'C', 'B', 'A', 'S']; // 6節：最終評価 S〜D（右ほどよい）
const rankIdx = (r) => RANK_ORDER.indexOf(r);
const DEC24 = D.dayIndexOf(12, 24);
const DEC25 = D.dayIndexOf(12, 25);
const DEC30 = D.dayIndexOf(12, 30);
const DEC31 = D.dayIndexOf(12, 31);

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
const first = (state, actions) => actions[0];

// reach の歩数の上限（T-118・H-016 (1)）。年の初めから目的の phase までは実測の最長 256 歩（最長 reach2 は 56 歩）→ 3000（約 12 倍）。
// 詰まる壊れ方（proceed が出続ける、進める操作が出ない）で、20000 歩を何回も回して約5分止まらず、数秒で落ちるように。理由の全体は uta-driver.js の STEP_CAP
const REACH_CAP = D.STEP_CAP;

// いちばん先へ進める操作（actions の先頭）だけで、phase が目的に着くまで進める。降板は shrink（先頭）で済ませる
function reach(state, phase, chooser) {
  let s = state;
  for (let n = 0; s.phase !== phase; n += 1) {
    if (n > REACH_CAP) throw Object.assign(new Error(`${phase} に着かない（今 ${s.phase}。${REACH_CAP} 歩で打ち切り）`), { stuck: true }); // stuck は、呼ぶ側が握りつぶさず詰まりとして落とすための印
    const acts = E.actions(s);
    if (!acts.length) throw new Error(`操作がなくなった（${s.phase}）で ${phase} に着かない`);
    const a = (chooser || first)(s, acts);
    const r = E.apply(s, a);
    assert.ok(!r.events.some((e) => e.type === 'rejected'), `reach：${a.type} が断られた（${s.phase}）`);
    s = r.state;
  }
  return s;
}

const isRejected = (r) => r.events.length === 1 && r.events[0].type === 'rejected';
const types = (acts) => Array.from(acts, (a) => a.type);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// 打診の画面の札（企画書16.8：空いた枠ごとに1行、3人まで。頼めるのは札の歌手だけ）
const rowOf = (view, id) => view.offer.rows.flatMap((r) => Array.from(r.cards)).find((c) => c.singerId === id);
// 出演交渉の札を全部空けて閉じ、打診まで（8行になり、出られる歌手がいちばん多く札に出る）。16.12：出演交渉は5月・8月・9月の3回なので、3回とも空ける
const offerWithNoBooking = (state) => P.toOffer(E, reach(state, 'booking'), { pick: (s) => P.clearPicks(E, s) }).state;

// 降板は代役を立てる（立てられなければ詰める）。出場者を CAST 組に保つ
function substituteFirst(state, acts) {
  if (state.phase === 'trouble') return acts.find((a) => a.type === 'substitute') || acts[0];
  return acts[0];
}

// ケチ進行を作る足場：開いたときに選ばれているスポンサーを外してから歩く（遊ぶ人ができる操作）。T-708 でおすすめが協賛の大きい2社になり、
// そのままでは予算を超える年がほとんどないため
function dropSponsors(state, acts) {
  const off = state.phase === 'sponsor' && E.view(state).sponsor.options.find((o) => o.picked);
  return off ? { type: 'toggleSponsor', sponsor: off.id } : acts[0];
}

// 歌手を1人、ギャラの提示 fee で打診する
function offerTo(state, singerId, fee) {
  return E.apply(state, { type: 'offer', singerId, fee });
}
const answerOf = (r) => r.events.find((e) => e.type === 'offered').answer;

// 打診の画面で、そろうまで1人ずつ打診する（高い提示。ギャラの高い順）。そろったらそこで止める
function castOneByOne(state, fee, onEach) {
  let s = state;
  for (let n = 0; n < 500; n += 1) {
    const acts = E.actions(s);
    if (acts.some((a) => a.type === 'proceed')) return s;
    const cand = acts.filter((a) => a.type === 'offer' && a.fee === fee);
    if (!cand.length) throw new Error('打診できる歌手がいなくなった');
    const v = E.view(s);
    const fee2 = (id) => v.singers.find((x) => x.id === id).fee;
    cand.sort((x, y) => fee2(y.singerId) - fee2(x.singerId));
    const r = E.apply(s, cand[0]);
    assert.ok(!isRejected(r), '打診が断られた');
    if (onEach) onEach(r, s);
    s = r.state;
  }
  throw new Error('そろわない');
}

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
    let cast = new Set();
    let contracted = new Set();
    let offerClosed = false;
    let booked = []; // 今年の声がけ（16.3「約束を守って1年を過ごせば、必ず出てくれる」。打診に入ると出場者）
    const newYear = (n) => {
      Y = {
        year: n, opened: [], advances: [], troubles: [], guests: [], news: [], lightBeforeOfferClosed: 0, suspendedBefore: [], performed: [], showEnded: null,
        judged: null, result: null, resultActions: null, cutEntered: 0, offered: [], shrinkBeforeAnnounce: 0, announceTeams: null, cutLeaveLeft: [],
        targetAtYear: null,
      };
      run.years.push(Y);
      cast = new Set();
      contracted = new Set();
      offerClosed = false;
      booked = [];
    };
    newYear(1);
    const playOut = D.playOne(Eng, {
      seed,
      yearCap: o.yearCap,
      weights: o.weights,
      chooser: o.chooser,
      maxSteps: o.maxSteps, // 通常は D.STEP_CAP（3000）。長く続ける回だけ D.STEP_CAP_LONG（8000）
      onStep({ before, action, result }) {
        const after = result.state;
        for (const e of result.events) {
          if (e.type === 'advanced') Y.advances.push({ from: e.from, to: e.to, period: e.period, phaseAfter: after.phase });
          else if (e.type === 'eventOpened') {
            Y.opened.push({ key: D.keyOf(e), day: e.day, random: !!e.random });
            if (e.key === 'cut') Y.cutEntered += 1;
            // 15.3：スポンサー営業は開いたときにおすすめの会社が選ばれている（toggleSponsor の selected イベントなしで契約が決まる）ので、開いたときの view の選ばれた会社から数え始める
            if (e.key === 'sponsor') contracted = new Set(Eng.view(after).sponsor.options.filter((o) => o.picked).map((o) => o.id));
            if (e.key === 'trouble') {
              const v = Eng.view(after);
              const castV = v.singers.filter((x) => x.cast);
              const t = v.trouble;
              Y.troubles.push({ day: e.day, singerId: e.detail.singerId, kind: e.detail.kind, team: e.detail.team, wasCast: cast.has(e.detail.singerId), offerClosed, castStab: castV.map((x) => x.stability), stab: (v.singers.find((x) => x.id === e.detail.singerId) || {}).stability, view: t });
            }
            if (e.key === 'guest') {
              const v = Eng.view(after);
              Y.guests.push({ day: e.day, cost: v.guest.cost, left: v.budget.left, canInvite: v.guest.canInvite });
            }
            if (e.key === 'news') {
              const v = Eng.view(after);
              Y.news.push({ day: e.day, kind: v.news.kind, delta: v.news.delta, sponsorId: v.news.sponsorId, contracted: Array.from(contracted), canSearch: v.news.canSearch });
            }
            if (e.key === 'offer') for (const id of booked) cast.add(id);
          } else if (e.type === 'bookingClosed') {
            booked = booked.concat(e.picks.map((p) => p.singerId)); // 16.12：出演交渉は3回。今年の声がけに足していく
          } else if (e.type === 'selected' && e.what === 'sponsor') {
            if (contracted.has(e.value)) contracted.delete(e.value); else contracted.add(e.value);
          } else if (e.type === 'sponsorSearched' && e.found) contracted.add(e.sponsorId);
          else if (e.type === 'offered') {
            Y.offered.push({ singerId: e.singerId, answer: e.answer, fee: e.fee });
            if (e.answer === 'accept') cast.add(e.singerId);
          } else if (e.type === 'troubleResolved') {
            cast.delete(e.singerId);
            if (e.subId) cast.add(e.subId);
            if (e.choice === 'shrink' && !Y.opened.some((x) => x.key === 'announce')) Y.shrinkBeforeAnnounce += 1;
          } else if (e.type === 'cutDone' && e.kind === 'singer') {
            // ケチ進行の「歌手を安い歌手に替える」：id は 'singer:替える歌手:替わる歌手'（docs/api.md 4.4節のとおり id はエンジンが付ける文字列。ここだけ形を読む）
            const parts = String(e.id).split(':');
            if (parts.length === 3) { cast.delete(parts[1]); cast.add(parts[2]); }
          } else if (e.type === 'eventClosed' && e.key === 'offer') offerClosed = true;
          // 2節・16.5・16.7：声がけした歌手の活動自粛だけは、打診の前にも起きる（約束から外れる）
          else if (e.type === 'suspended' && e.before) {
            Y.suspendedBefore.push({ singerId: e.singerId, wasBooked: booked.includes(e.singerId), name: Eng.view(after).singers.find((x) => x.id === e.singerId).name, lines: 0 });
            booked = booked.filter((id) => id !== e.singerId);
          } else if (e.type === 'retireAnnounced' && e.away) booked = booked.filter((id) => id !== e.singerId); // 16.7：引退で来ない
          else if (e.type === 'fed') {
            for (const it of e.items) {
              if (it.kind !== 'trouble' || offerClosed) continue;
              // 打診の前に流れてよいのは、活動自粛の知らせ（そのイベントの歌手の名前と「活動自粛」の字）だけ
              const hit = Y.suspendedBefore.find((x) => x.lines === 0 && it.text.includes(x.name) && it.text.includes('活動自粛'));
              if (hit) hit.lines += 1; else Y.lightBeforeOfferClosed += 1;
            }
          } else if (e.type === 'performed') Y.performed.push({ singerId: e.singerId, team: e.team, grade: e.grade });
          else if (e.type === 'showEnded') Y.showEnded = e;
          else if (e.type === 'yearJudged') Y.judged = e;
          else if (e.type === 'gameOver') run.gameOver = e;
        }
        if (before.phase === 'cut' && after.phase !== 'cut') Y.cutLeaveLeft.push(Eng.view(after).budget.left);
        if (after.phase === 'announce' && before.phase !== 'announce') Y.announceTeams = Eng.view(after).announce.teams;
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

// スポンサーのニュースを多めに起こした通しプレイ（T-121 の足場）。T-121 で好調 0.0015 → 0.001、不祥事 0.003 → 0.00145 に下げたので（D-033）、
// 通常の config の220回では好調・不祥事それぞれの件数が下限 20 に足りない。ニュースの確率だけを 0.003 に上げて、件数を集める
// （契約したスポンサーにだけ起きる、額の動き、1年に1回まで、の規則は通常のままのエンジンで、同じ検査をかける）
let newsRuns = null;
let newsFail = null;
function getNewsRuns() {
  if (newsFail) throw newsFail;
  if (!newsRuns) {
    const { Dopa: ND, E: NE } = D.load();
    ND.config.news.boom.prob = 0.003;
    ND.config.news.scandal.prob = 0.003;
    try {
      newsRuns = collect(Array.from({ length: 150 }, (_, i) => 51000 + i), { engine: NE });
    } catch (e) { newsFail = e; throw e; }
  }
  return newsRuns;
}

// ---------------------------------------------------------------------------
// 2節 1年の流れ・時間の進み方（D-014）
// ---------------------------------------------------------------------------

test('2節・16.1・16.2・16.12 1年の流れ：予定のイベントは毎年、予算会議→企画会議→スポンサー営業→出演交渉（5月・8月・9月）→歌手の打診→演出の発注→出場歌手の発表→曲順の発表→本番の順に1回ずつ開き、そのあとが結果（育成スピンはない）', () => {
  const runs = getNormalRuns();
  let years = 0;
  for (const run of runs) {
    for (const Y of run.years) {
      if (!Y.result) continue; // 結果まで行った年だけ
      years += 1;
      const sched = Y.opened.filter((x) => SCHEDULED.includes(x.key) && !x.random);
      // 11個（16.1 で育成スピンの3つがなくなり、16.2 の声がけ会議が入り、16.12 で出演交渉が3回になった）
      assert.equal(sched.length, 11, `seed ${run.seed}・${Y.year}年目：予定のイベントは11個`);
      assert.deepEqual(Y.opened.filter((x) => /train/i.test(x.key)), [], `seed ${run.seed}・${Y.year}年目：育成スピンのイベントは開かない`);
      assert.deepEqual(sched.map((x) => x.key), SCHEDULED, `seed ${run.seed}・${Y.year}年目：予定のイベントの順`);
      // 日付は企画書2節の表の時期と16.2：予算会議は4月上旬、企画会議は5月、スポンサー営業は5月（前の期待は6月。16.2「企画会議 → スポンサー営業 → 声がけ会議」
      // 5月下旬・D-074 (b3)。16節は前の節より優先）、出演交渉は5月下旬・8月・9月（16.12）、歌手の打診は10月（16.12・D-094 (f6)。前の期待は9月）、演出の発注は10月、
      // 出場歌手の発表は11月下旬、曲順の発表は12月下旬、本番は大晦日
      const dates = Object.fromEntries(sched.map((x) => [x.key, dateOf(x.day)]));
      assert.equal(dates.budget.month, 4);
      assert.ok(dates.budget.dayOfMonth <= 10, `予算会議は4月上旬（${dates.budget.dayOfMonth}日）`);
      assert.equal(dates.plan.month, 5);
      assert.equal(dates.sponsor.month, 5);
      assert.equal(dates.booking.month, 5);
      assert.ok(dates.booking.dayOfMonth >= 21, `声がけ会議は5月下旬（${dates.booking.dayOfMonth}日）`);
      assert.ok(dates.plan.dayOfMonth < dates.sponsor.dayOfMonth && dates.sponsor.dayOfMonth < dates.booking.dayOfMonth, '企画会議 → スポンサー営業 → 声がけ会議');
      assert.equal(dates.summer.month, 8);
      assert.equal(dates.trend.month, 9);
      assert.equal(dates.offer.month, 10);
      assert.ok(dates.offer.dayOfMonth < dates.stage.dayOfMonth, '打診 → 演出の発注');
      assert.equal(dates.stage.month, 10);
      assert.equal(dates.announce.month, 11);
      assert.ok(dates.announce.dayOfMonth >= 20, `出場歌手の発表は11月下旬（${dates.announce.dayOfMonth}日。20日は中旬との境目なので含める）`);
      assert.equal(dates.order.month, 12);
      assert.ok(dates.order.dayOfMonth >= 21 && dates.order.dayOfMonth <= 24, `曲順の発表は12月下旬で、最終週（25日〜）の前（${dates.order.dayOfMonth}日）`);
      assert.deepEqual(dates.show, { month: 12, dayOfMonth: 31 }, '本番は大晦日');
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
  assert.equal(v0.budget.decided, false, '予算会議の前は予算が決まっていない');
  // 本番まで進めて結果を見て、次の年へ
  let s = reach(s0, 'show', substituteFirst);
  assert.equal(E.view(s).date.label, '12月31日');
  s = reach(s, 'result', substituteFirst);
  assert.equal(s.phase, 'result');
  const view = E.view(s);
  if (view.result.verdict !== 'fired') {
    const r = E.apply(s, { type: 'nextYear' });
    assert.equal(r.state.phase, 'year');
    assert.equal(E.view(r.state).date.label, '4月1日');
    assert.equal(E.view(r.state).year, 2);
    assert.equal(E.view(r.state).feed.length, 0, '次の年の履歴は空から');
  }
});

test('D-014 時間の進み方：4月〜出場歌手の発表までは月ごと、発表〜12月24日は週ごと、12月25日〜31日は日ごと（月ごと→週ごと→日ごとの順で戻らない）', () => {
  const runs = getNormalRuns();
  let steps = 0;
  const seen = { month: 0, week: 0, day: 0 };
  for (const run of runs) {
    for (const Y of run.years) {
      const ann = Y.opened.find((x) => x.key === 'announce');
      if (!ann) continue;
      const order = [];
      for (const st of Y.advances) {
        steps += 1;
        seen[st.period] += 1;
        if (order[order.length - 1] !== st.period) order.push(st.period);
        const len = st.to - st.from;
        assert.ok(len >= 1, `歩みが1日未満 ${JSON.stringify(st)}`);
        if (st.period === 'month') {
          assert.ok(st.from < ann.day && st.to <= ann.day, `月ごとの歩みが出場歌手の発表を越えた ${JSON.stringify(st)}（発表 ${ann.day}）`);
          // 月ごと：その月の終わりまで進む。途中で止まるのはイベントが開いたとき
          assert.ok(monthEnds.includes(st.to) || st.phaseAfter !== 'year', `月ごとの歩みが月末でもイベントでもないところで止まった ${JSON.stringify(st)}`);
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

test('2節 履歴：新しいものから流れ、月の見出しが入り、予算が動いた行には増減が付く', () => {
  let checkedMoney = 0;
  let checkedMonth = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = E.create({ seed });
    for (let n = 0; n < 1500 && s.phase !== 'show'; n += 1) {
      const acts = E.actions(s);
      s = E.apply(s, substituteFirst(s, acts)).state;
      if (n % 15 !== 0) continue;
      const feed = E.view(s).feed;
      // 月の見出しごとの塊の中は新しい順（日付が減っていく）。見出しは塊の先頭
      let prev = Infinity;
      for (const it of feed) {
        if (it.kind === 'month') { prev = Infinity; checkedMonth += 1; continue; }
        assert.ok(it.day <= prev, `seed ${seed}：履歴が新しい順でない（${it.day} の次に ${prev}）`);
        prev = it.day;
        if (it.kind === 'money') { assert.equal(typeof it.delta, 'number', '予算が動いた行に増減がない'); assert.ok(it.delta !== 0); checkedMoney += 1; }
      }
      if (feed.length) assert.equal(feed[0].kind, 'month', '先頭は月の見出し');
    }
  }
  assert.ok(checkedMonth > 30, `月の見出し ${checkedMonth}`);
  assert.ok(checkedMoney > 5, `お金の行 ${checkedMoney}`);
});

// ---------------------------------------------------------------------------
// 2節 予算会議・スポンサー・企画
// ---------------------------------------------------------------------------

test('2節 予算会議：スロットは1年に1回で、回すと今年の予算が決まる（回す前は決まっていない）', () => {
  let s = reach(E.create({ seed: 4 }), 'budget');
  assert.deepEqual(types(E.actions(s)), ['spinBudget']);
  assert.equal(E.view(s).budget.decided, false);
  const r = E.apply(s, { type: 'spinBudget' });
  const spun = r.events.find((e) => e.type === 'budgetSpun');
  assert.ok(spun && spun.amount > 0, '予算のスロットで今年の額が出る');
  s = r.state;
  assert.equal(E.view(s).budgetMeeting.spun, true);
  assert.equal(E.view(s).budgetMeeting.amount, spun.amount);
  assert.ok(isRejected(E.apply(s, { type: 'spinBudget' })), '1年に1回しか回せない');
  assert.deepEqual(types(E.actions(s)), ['proceed']);
  s = E.apply(s, { type: 'proceed' }).state;
  assert.equal(E.view(s).budget.decided, true, '予算会議のあとは今年の予算が決まっている');
  assert.ok(E.view(s).budget.total > 0);
});

test('2節・15.3 スポンサー営業：開いたときはおすすめの会社が選ばれていて主ボタンで進める。選び直しは2社まで（3社目は選べない）。0社でも先へ進める', () => {
  // 前の期待（T-605 まで）：開いたときは何も選んでいない（0社で proceed が出る）→ 2社を選ぶと3社目は断られる。
  // 新しい期待（企画書15.3「スポンサー営業は、開いたときに『おすすめ』が選ばれた状態にし、主ボタン1回で進める（選び直しは自由）」、2節「2社まで」「0社でも進める」）：
  //   開いたときに選ばれている会社は2社以内で、actions()[0] が proceed。外して0社にしても進める。選び直しても2社を超えられない
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let s = reach(E.create({ seed }), 'sponsor');
    const v = E.view(s).sponsor;
    assert.equal(v.max, MAX_SPONSORS);
    assert.ok(v.options.length >= 3, '3社目を試すだけの候補がある');
    const ids = v.options.map((o) => o.id);
    // 開いたとき：おすすめが選ばれている（2社以内）。主ボタンで進める
    const opened = v.options.filter((o) => o.picked).map((o) => o.id);
    assert.ok(opened.length <= MAX_SPONSORS, `開いたときに選ばれた会社が ${opened.length} 社`);
    assert.equal(E.actions(s)[0].type, 'proceed', '開いたとき、先頭の操作が proceed でない');
    // 外して0社にしても進める（外す操作が通る）
    for (const id of opened) {
      const r = E.apply(s, { type: 'toggleSponsor', sponsor: id });
      assert.ok(!isRejected(r), '選ばれている会社を外せない');
      s = r.state;
    }
    assert.equal(E.view(s).sponsor.options.filter((o) => o.picked).length, 0);
    assert.ok(E.actions(s).some((a) => a.type === 'proceed'), '0社でも進める');
    const zero = s;
    // 選び直す：2社まで選べて、3社目は選べない
    s = E.apply(s, { type: 'toggleSponsor', sponsor: ids[0] }).state;
    s = E.apply(s, { type: 'toggleSponsor', sponsor: ids[1] }).state;
    const v2 = E.view(s).sponsor;
    assert.equal(v2.options.filter((o) => o.picked).length, 2);
    for (const id of ids.slice(2)) {
      assert.ok(!E.actions(s).some((a) => a.type === 'toggleSponsor' && a.sponsor === id), '3社目が actions に出ている');
      const r = E.apply(s, { type: 'toggleSponsor', sponsor: id });
      assert.ok(isRejected(r), '3社目が選べた');
      assert.ok(same(r.state, s), '断られたのに state が変わった');
    }
    assert.equal(E.view(s).sponsor.options.filter((o) => o.picked).length, MAX_SPONSORS);
    // 外せば別の社を選べる
    s = E.apply(s, { type: 'toggleSponsor', sponsor: ids[0] }).state;
    s = E.apply(s, { type: 'toggleSponsor', sponsor: ids[2] }).state;
    assert.equal(E.view(s).sponsor.options.filter((o) => o.picked).length, MAX_SPONSORS);
    // 契約した社の分だけ予算が増える（スポンサーの協賛）。0社で閉じたときの予算と比べる
    const before = E.view(E.apply(zero, { type: 'proceed' }).state).budget.total;
    const done = E.apply(s, { type: 'proceed' }).state;
    assert.ok(E.view(done).budget.total > before, `スポンサーで予算が増える（${before} → ${E.view(done).budget.total}）`);
  }
});

test('2節・15.3 企画会議：開いたときはテーマと司会がおすすめで選ばれていて主ボタンで進める。選び直せる。両方が選ばれていないと先へ進めない（司会は大物ほどギャラが高い）', () => {
  // 前の期待（T-605 まで）：開いたときは何も選んでいない。proceed が出ず、理由（blockers）が言葉で出る。テーマだけでは進めない。両方選ぶと進める。
  // 新しい期待（企画書15.3「企画会議は、開いたときに『おすすめ』が選ばれた状態にし、主ボタン1回で進める（選び直しは自由）」）：
  //   開いたとき：テーマと司会が1つずつ選ばれ、proceed が出て、進めない理由は空。選び直せる。
  //   「両方を選ぶまで先へ進めない」（2節）は、何も選んでいない開き方（config.recommend.preselect を空にした、T-605 までの開き方）で今も守られている
  const s = reach(E.create({ seed: 9 }), 'plan');
  assert.equal(E.actions(s)[0].type, 'proceed', '開いたとき、先頭の操作が proceed でない');
  const v = E.view(s).plan;
  assert.equal(v.themes.filter((t) => t.picked).length, 1, 'テーマが1つ選ばれている');
  assert.equal(v.hosts.filter((h) => h.picked).length, 1, '司会が1人選ばれている');
  assert.ok(v.canProceed === true && v.blockers.length === 0, '進めない理由が残っている');
  assert.ok(v.hosts.find((h) => h.picked).canPick, '選ばれている司会が払えない');
  // 選び直せる：別のテーマ・別の司会に変えられ、変えたものが選ばれる
  const other = v.themes.find((t) => !t.picked);
  let t = E.apply(s, { type: 'pickTheme', theme: other.id }).state;
  assert.equal(E.view(t).plan.themes.find((x) => x.id === other.id).picked, true);
  assert.equal(E.view(t).plan.themes.filter((x) => x.picked).length, 1);
  const host = E.view(t).plan.hosts.find((h) => h.canPick && !h.picked);
  t = E.apply(t, { type: 'pickHost', host: host.id }).state;
  assert.equal(E.view(t).plan.hosts.find((x) => x.id === host.id).picked, true);
  assert.ok(types(E.actions(t)).includes('proceed'));
  // 大物ほどギャラが高い：高い司会ほどギャラが大きい（コストの並びが名前順でなく、最大と最小に差がある）
  const costs = v.hosts.map((h) => h.cost);
  assert.ok(Math.max(...costs) > Math.min(...costs));
  // 何も選んでいない開き方（T-605 までと同じ）では、テーマと司会の両方を選ぶまで先へ進めない
  const { Dopa: ND, E: NE } = D.load();
  noPreselect(ND.config);
  const n0 = (() => { let x = NE.create({ seed: 9 }); for (let i = 0; x.phase !== 'plan'; i += 1) { assert.ok(i < REACH_CAP); x = NE.apply(x, NE.actions(x)[0]).state; } return x; })();
  assert.ok(!types(NE.actions(n0)).includes('proceed'), '何も選ばずに proceed が出ている');
  assert.ok(isRejected(NE.apply(n0, { type: 'proceed' })));
  const nv = NE.view(n0).plan;
  assert.ok(nv.canProceed === false && nv.blockers.length > 0, '進めない理由が言葉で出る');
  let m = NE.apply(n0, { type: 'pickTheme', theme: nv.themes[0].id }).state;
  assert.ok(!types(NE.actions(m)).includes('proceed'), 'テーマだけで進める');
  m = NE.apply(m, { type: 'pickHost', host: NE.view(m).plan.hosts.find((h) => h.canPick).id }).state;
  assert.ok(types(NE.actions(m)).includes('proceed'));
});

// ---------------------------------------------------------------------------
// 3節 歌手の打診とお断り（D-012）
// ---------------------------------------------------------------------------

test('3節 打診とお断り：断られた歌手は、その年はもう頼めない（次の年は頼める）。保留の歌手はもう一度頼める', () => {
  let declined = 0;
  let held = 0;
  let nextYearChecked = 0;
  // 顔ぶれが 24→16 組に減った（15.1）ぶん、保留に出会う回が減った（40 年で 5→3）ので、見る年を 40→120 に増やした（下限 20・5 は下げていない）
  for (let seed = 1; seed <= 120; seed += 1) {
    // 出演交渉の札を全部空けて、打診の枠を8つ残す（16.2「全部埋めなくてよい」。声がけ6組だと打診は2組で埋まり、断られる例が足りない）
    const s0 = offerWithNoBooking(E.create({ seed }));
    assert.equal(E.view(s0).offer.count, 0, `seed ${seed}：声がけなしなのに出場者がいる`);
    const v0 = E.view(s0);
    // 勢いの高い歌手に相場より安い提示：断られやすい
    const order = v0.singers.slice().sort((a, b) => b.buzz - a.buzz).map((x) => x.id);
    let s = s0;
    let declinedId = null;
    for (const id of order) {
      const now = rowOf(E.view(s), id);
      if (!now || now.state !== 'free') continue; // 16.8：頼めるのは札の歌手だけ
      const r = offerTo(s, id, 'low');
      assert.ok(!isRejected(r));
      const ans = answerOf(r);
      s = r.state;
      if (ans === 'decline') {
        declined += 1;
        declinedId = id;
        // その年はもう頼めない
        assert.ok(!E.actions(s).some((a) => a.type === 'offer' && a.singerId === id), 'お断りの歌手が actions に出ている');
        for (const fee of ['low', 'standard', 'high']) {
          const bad = offerTo(s, id, fee);
          assert.ok(isRejected(bad), `お断りの歌手に ${fee} で打診できた`);
          assert.ok(same(bad.state, s));
        }
        // 16.8「断られた歌手の札はその場に残して『断られた』」。行に頼める人がいなくなれば、次の3人に入れかわる
        const card = rowOf(E.view(s), id);
        assert.ok(!card || card.state === 'declined', `seed ${seed}：お断りの歌手の札が ${card && card.state}`);
        break;
      }
      if (ans === 'hold') {
        held += 1;
        // 保留：もう一度頼める
        assert.ok(E.actions(s).some((a) => a.type === 'offer' && a.singerId === id), '保留の歌手に頼み直せない');
        assert.ok(!isRejected(offerTo(s, id, 'high')), '保留の歌手に頼み直せなかった');
        assert.equal(rowOf(E.view(s), id).state, 'held');
        break;
      }
    }
    if (declinedId && nextYearChecked < 12) {
      // 次の年の打診では、また頼める（その年だけ）
      let t = s;
      let guard = 0;
      while (t.phase !== 'result' && guard++ < 1500) t = E.apply(t, substituteFirst(t, E.actions(t))).state;
      if (t.phase === 'result' && E.view(t).result.verdict !== 'fired') {
        t = E.apply(t, { type: 'nextYear' }).state;
        // 次の年も出演交渉の札を全部空ける（前の期待：free か cast。おすすめの声がけにその歌手が入ると booked になるので、
        // 空けて打診の状態そのものを見る。新しい期待：free で、打診の操作がある）
        t = offerWithNoBooking(t);
        const row = rowOf(E.view(t), declinedId);
        if (row) {
          assert.equal(row.state, 'free', `次の年に ${declinedId} が ${row.state}`);
          assert.ok(E.actions(t).some((a) => a.type === 'offer' && a.singerId === declinedId), '次の年に打診できない');
          nextYearChecked += 1;
        }
      }
    }
  }
  assert.ok(declined >= 20 && held >= 5, `お断り ${declined}、保留 ${held}`);
  assert.ok(nextYearChecked >= 5, `次の年を見られた ${nextYearChecked}`);
});

test('3節 打診とお断り：断られる確率の目安が打診の前に出る（安く頼むほど・勢いがあるほど断られやすい。上乗せするほど受けやすい）', () => {
  let strictLowHigh = 0;
  let pairs = 0;
  const xs = [];
  const ys = [];
  for (let seed = 1; seed <= 40; seed += 1) {
    const v = E.view(reach(E.create({ seed }), 'offer'));
    for (const row of v.offer.rows.flatMap((r) => Array.from(r.cards))) {
      const lo = row.refusal.low.p;
      const st = row.refusal.standard.p;
      const hi = row.refusal.high.p;
      for (const p of [lo, st, hi]) assert.ok(p >= 0 && p <= 1, `確率 ${p}`);
      assert.ok(lo >= st && st >= hi, `相場より安く ${lo}・相場どおり ${st}・上乗せ ${hi} の順に断られやすい`);
      if (lo > hi) strictLowHigh += 1;
      pairs += 1;
      assert.ok(/%/.test(row.refusal.standard.pLabel), '確率の目安が言葉（%）で出る');
      assert.ok(row.refusal.standard.reasons.length >= 1, '理由が付く');
      // 上乗せは提示額が大きい
      assert.ok(row.refusal.high.amount >= row.refusal.standard.amount && row.refusal.standard.amount >= row.refusal.low.amount);
      xs.push(v.singers.find((x) => x.id === row.singerId).buzz);
      ys.push(st);
    }
  }
  assert.ok(strictLowHigh / pairs > 0.9, '提示で確率が動く');
  // 勢い（話題性）と確率の相関は正
  const mean = (a) => a.reduce((p, c) => p + c, 0) / a.length;
  const mx = mean(xs);
  const my = mean(ys);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < xs.length; i += 1) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  const corr = sxy / Math.sqrt(sxx * syy);
  assert.ok(corr > 0.3, `勢いと断られる確率の相関 ${corr}`);
});

test('3節 打診とお断り：すでに出る歌手に不仲の相手がいると断られやすくなり、仲よしがいると受けやすくなる（相性）', () => {
  let dislike = { up: 0, same: 0, down: 0 };
  let like = { up: 0, same: 0, down: 0 };
  let skipped = 0;
  // 16.8 で打診の相手は札の歌手だけなので、出演交渉を全部空けて札を多くする（組の数の下限はそのまま）
  for (let seed = 1; seed <= 60; seed += 1) {
    const s0 = offerWithNoBooking(E.create({ seed }));
    const v0 = E.view(s0);
    // 16.5：打診の前に活動自粛になった歌手は、打診の相手にならない（札にないか「断られた」、打診は通らない）
    for (const x of v0.singers.filter((q) => q.suspended)) {
      const card = rowOf(v0, x.id);
      assert.ok(!card || card.state === 'declined', `seed ${seed}：活動自粛の歌手の札`);
      assert.ok(isRejected(offerTo(s0, x.id, 'high')), `seed ${seed}：活動自粛の歌手に打診できた`);
    }
    for (const x of v0.singers) {
      for (const rel of x.relations) {
        const y = rel.singerId;
        if (!rowOf(v0, x.id) || !rowOf(v0, y)) continue;
        if (v0.singers.some((q) => (q.id === x.id || q.id === y) && q.suspended)) { skipped += 1; continue; } // 活動自粛の歌手（上で確かめた）
        const p0 = rowOf(v0, x.id).refusal.standard.p;
        // y を高い提示で打診して、出ることが決まった（承諾）あとの x の確率
        const r = offerTo(s0, y, 'high');
        if (answerOf(r) !== 'accept') continue;
        const row = rowOf(E.view(r.state), x.id);
        if (!row || row.state === 'cast') continue;
        const p1 = row.refusal.standard.p;
        const bucket = rel.kind === 'dislike' ? dislike : like;
        if (p1 > p0 + 1e-9) bucket.up += 1; else if (p1 < p0 - 1e-9) bucket.down += 1; else bucket.same += 1;
      }
    }
  }
  assert.ok(skipped <= 20, `活動自粛で飛ばした組 ${skipped}`);
  assert.ok(dislike.up + dislike.same + dislike.down >= 30 && like.up + like.same + like.down >= 30, `見た組 不仲 ${JSON.stringify(dislike)}、仲よし ${JSON.stringify(like)}`);
  assert.equal(dislike.down, 0, `不仲の相手が出るのに、確率が下がった ${JSON.stringify(dislike)}`);
  assert.ok(dislike.up > dislike.same, `不仲で確率が上がる ${JSON.stringify(dislike)}`);
  assert.equal(like.up, 0, `仲よしの相手が出るのに、確率が上がった ${JSON.stringify(like)}`);
  assert.ok(like.down > like.same, `仲よしで確率が下がる ${JSON.stringify(like)}`);
});

test('3節・16.2 打診：出場者は各組4組、合計8組そろうまで先へ進めない（声がけした組の残りの枠を打診で埋める）。おまかせは1回の操作で8組そろえる（15.1）', (t) => {
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = reach(E.create({ seed }), 'offer');
    assert.equal(E.view(s).offer.need, CAST);
    assert.ok(!types(E.actions(s)).includes('proceed'));
    assert.ok(isRejected(E.apply(s, { type: 'proceed' })));
    // 16.2「声がけで埋めなかった枠と、声がけの枠でない2つの位置は、9月の打診で埋める」：承諾で埋まるのは 8組 − 声がけの組
    const booked = E.view(s).singers.filter((x) => x.booked).length;
    assert.ok(booked >= 1 && booked <= 6, `声がけ ${booked} 組`);
    assert.equal(E.view(s).offer.count, booked);
    let accepted = 0;
    s = castOneByOne(s, 'high', (r) => { if (answerOf(r) === 'accept') accepted += 1; });
    assert.equal(accepted, CAST - booked, `承諾が ${accepted}（声がけ ${booked} 組）`);
    assert.equal(E.view(s).offer.count, CAST);
    assert.equal(E.view(s).singers.filter((x) => x.cast).length, CAST);
    assert.ok(types(E.actions(s)).includes('proceed'));
  }
  // D-071（T-617 の回309-5a）：おまかせの選び方を見るテストと、全部のシードでの割合を数えるだけの部分に分けた。
  // 見るシードは 300（30 → 300 は回309-5。数のぶれ 標準偏差 約2.7 を ±3 ポイントに抑える）。置き方は回309-5 と同じ：スポンサー0社の1年目、reach の先頭の操作で打診の始めまで進める。
  // 「収まる見込みのある」シードの数え方（16.8 で頼めるのは札の歌手だけになったので、回506a で札で数えるように直した）：打診の始めの view で、
  // 空いた行ごとに、頼める札の相場どおりの額（refusal.standard.amount）のいちばん安いものを足した合計が、残りの予算（budget.left）以下。
  // ① 見込みのあるシードだけで、おまかせで予算の中に収まった（打診のあと budget.left >= 0）割合が半分以上（下限は前と同じ半分＝T-120 から）。分母が小さすぎないことも見る
  // ② 全部のシードでの割合は合否にせず、数を出す（t.diagnostic。T-612 の報告で同じ数を出して、半分を下回るなら PO が budgetMeeting か試験の置き方を決める）
  const SEEDS_BUDGET = 300;
  const MIN_FEASIBLE = 100;
  let withinBudget = 0;
  let feasible = 0;
  let feasibleWithin = 0;
  for (let seed = 1; seed <= SEEDS_BUDGET; seed += 1) {
    const s = reach(E.create({ seed }), 'offer');
    const v0 = E.view(s);
    const open = v0.offer.rows.filter((r) => !r.filledBy);
    assert.equal(open.length, v0.offer.need - v0.offer.count, `seed ${seed}：空いた枠の行の数`);
    const cheapest = open.map((r) => Math.min(...Array.from(r.cards).filter((c) => c.state !== 'declined').map((c) => c.refusal.standard.amount)));
    const canFit = cheapest.reduce((a, b) => a + b, 0) <= v0.budget.left + 1e-9;
    const r = E.apply(s, { type: 'autoOffer' });
    assert.ok(!isRejected(r));
    assert.equal(E.view(r.state).offer.count, CAST, '1回のおまかせでそろわない');
    assert.ok(types(E.actions(r.state)).includes('proceed'));
    const within = E.view(r.state).budget.left >= 0;
    if (within) withinBudget += 1;
    if (canFit) { feasible += 1; if (within) feasibleWithin += 1; }
  }
  t.diagnostic(`おまかせで予算の中に収まった（全部のシード。合否にしない）${withinBudget}/${SEEDS_BUDGET}＝${(100 * withinBudget / SEEDS_BUDGET).toFixed(1)}%。いちばん安い8組が残りに収まる見込みのあるシード ${feasible}/${SEEDS_BUDGET}、そのうち収まった ${feasibleWithin}/${feasible}＝${(100 * feasibleWithin / Math.max(1, feasible)).toFixed(1)}%`);
  assert.ok(feasible >= MIN_FEASIBLE, `収まる見込みのあるシードが少なすぎる ${feasible}/${SEEDS_BUDGET}（分母は ${MIN_FEASIBLE} 以上）`);
  assert.ok(feasibleWithin >= feasible / 2, `おまかせで予算の中に収まった（収まる見込みのあるシードだけ）${feasibleWithin}/${feasible}（予算の中で残りの枠を埋められる、が企画書3節。下限は半分＝T-120 から）`);
});

test('3節 打診：予算を超えても打診はできる。そのあとはケチ進行になる（2節）', () => {
  let overCases = 0;
  // 16.8 で頼めるのは札の歌手だけになり、予算を超える年が減ったので、見るシードを 40 → 150 に広げた（下限はそのまま）
  for (let seed = 1; seed <= 150; seed += 1) {
    let s = reach(E.create({ seed }), 'offer', dropSponsors);
    let sawOver = false;
    s = castOneByOne(s, 'high', (r) => {
      const left = E.view(r.state).budget.left;
      // 予算を超える打診（打診のあとに残りが0を割る）が断られずに通る
      if (left < 0) sawOver = true;
      assert.ok(!isRejected(r));
    });
    if (!sawOver) continue;
    overCases += 1;
    assert.ok(E.view(s).budget.left < 0);
    assert.ok(types(E.actions(s)).includes('proceed'), '予算を超えていても打診を閉じられる');
    const closed = E.apply(s, { type: 'proceed' });
    assert.equal(closed.state.phase, 'cut', '予算を超えたのでケチ進行になる');
  }
  assert.ok(overCases >= 10, `予算を超えた例 ${overCases}/150`);
});

// ---------------------------------------------------------------------------
// 2節 ケチ進行
// ---------------------------------------------------------------------------

test('2節 ケチ進行：予算の残りが0以上に戻るまで先へ進めない（proceed が出ず、断られる）。削り方は必ず1つはあり、削ると残りが増える', () => {
  let cases = 0;
  let sawProceedAtEnd = 0;
  // 16.8 でケチ進行になる年が減ったので、40 → 150 に広げた（下限はそのまま）
  for (let seed = 1; seed <= 150; seed += 1) {
    let s = castOneByOne(reach(E.create({ seed }), 'offer', dropSponsors), 'high');
    s = E.apply(s, { type: 'proceed' }).state;
    if (s.phase !== 'cut') continue;
    cases += 1;
    let guard = 0;
    for (;;) {
      const v = E.view(s);
      assert.equal(s.phase, 'cut');
      if (v.budget.left >= 0) {
        assert.ok(types(E.actions(s)).includes('proceed'), '0以上に戻ったのに proceed が出ない');
        assert.equal(v.cut.canProceed, true);
        const out = E.apply(s, { type: 'proceed' });
        assert.equal(out.state.phase, 'year', 'ケチ進行のあとは元の年の進行へ');
        assert.ok(E.view(out.state).budget.left >= 0);
        sawProceedAtEnd += 1;
        break;
      }
      assert.equal(v.cut.canProceed, false);
      assert.ok(!types(E.actions(s)).includes('proceed'), '0を割っているのに proceed が出ている');
      const bad = E.apply(s, { type: 'proceed' });
      assert.ok(isRejected(bad), '0を割っているのに先へ進めた');
      assert.ok(same(bad.state, s));
      const cuts = E.actions(s).filter((a) => a.type === 'cut');
      assert.ok(cuts.length >= 1, '削り方が1つもない（詰まる）');
      // 削り方は view に並ぶ（失うものが言葉で出る）
      assert.ok(v.cut.options.length >= 1 && v.cut.options.every((o) => o.label && o.loss !== undefined));
      const r = E.apply(s, cuts[0]);
      assert.ok(!isRejected(r));
      const gain = r.events.find((e) => e.type === 'cutDone');
      assert.ok(gain && gain.left > v.budget.left, `削ると残りが増える（${v.budget.left} → ${gain && gain.left}）`);
      s = r.state;
      assert.ok(++guard < 40, '削り続けても抜けられない');
    }
  }
  assert.ok(cases >= 10 && sawProceedAtEnd === cases, `ケチ進行の例 ${cases}`);
});

test('2節 ケチ進行：予算が0を割ったら、どのイベントのあとでも年の進行には戻れない（年の進行の残りは常に0以上）', () => {
  const runs = getNormalRuns();
  let entered = 0;
  for (const run of runs) for (const Y of run.years) { entered += Y.cutEntered; for (const left of Y.cutLeaveLeft) assert.ok(left >= -1e-9, `seed ${run.seed}：ケチ進行を抜けたときの残り ${left}`); }
  assert.ok(entered >= 30, `ケチ進行に入った ${entered}`);
});

// ---------------------------------------------------------------------------
// D-013 トラブル
// ---------------------------------------------------------------------------

test('D-013・2節 トラブル：歌手のトラブル（軽いものも重いものも）は、出場が決まったあと（打診を閉じたあと）にだけ起き、出場が決まった歌手に起きる。本番の前日までありうる。打診の前に起きるのは、声がけした歌手の活動自粛だけ（16.5）', () => {
  const runs = getNormalRuns();
  let heavy = 0;
  let beforeAnnounce = 0;
  let lastWeek = 0;
  let wasNotCast = 0;
  let early = 0;
  for (const run of runs) {
    for (const Y of run.years) {
      assert.equal(Y.lightBeforeOfferClosed, 0, `seed ${run.seed}：打診を閉じる前にトラブルの履歴が流れた`);
      assert.ok(Y.suspendedBefore.length <= 1, `seed ${run.seed}・${Y.year}年目：打診の前の活動自粛が2回（D-083：1年に1回まで）`);
      for (const x of Y.suspendedBefore) {
        early += 1;
        assert.ok(x.wasBooked, `seed ${run.seed}・${Y.year}年目：声がけしていない歌手が打診の前に活動自粛`);
        assert.equal(x.lines, 1, `seed ${run.seed}・${Y.year}年目：活動自粛の知らせの行`);
      }
      const annDay = (Y.opened.find((x) => x.key === 'announce') || {}).day;
      for (const t of Y.troubles) {
        heavy += 1;
        assert.ok(t.offerClosed, `seed ${run.seed}・${Y.year}年目：打診を閉じる前に降板が起きた（day ${t.day}）`);
        if (!t.wasCast) wasNotCast += 1;
        assert.ok(t.day <= DEC30, `本番の前日（12月30日）より後に降板（day ${t.day}）`);
        assert.equal(t.view.singerId, t.singerId);
        if (annDay !== undefined && t.day < annDay) { beforeAnnounce += 1; assert.equal(t.team, null, '組み分けの前の降板に組がある'); }
        if (t.day >= DEC25) lastWeek += 1;
      }
    }
  }
  assert.equal(wasNotCast, 0, '出場が決まっていない歌手の降板');
  assert.ok(early >= 1, `打診の前の活動自粛 ${early}`);
  assert.ok(heavy >= 100, `降板 ${heavy}`);
  assert.ok(beforeAnnounce >= 10, `出場歌手の発表より前の降板 ${beforeAnnounce}`);
  assert.ok(lastWeek >= 3, `12月最終週の降板 ${lastWeek}（本番の前日もありうる）`);
});

test('2節 勝手に起きるもの：安定度が低い歌手ほど降板しやすい（降板した歌手の安定度の平均は、出場者の平均より低い）', () => {
  const runs = getNormalRuns();
  let sumT = 0;
  let nT = 0;
  let sumC = 0;
  let nC = 0;
  for (const run of runs) {
    for (const Y of run.years) {
      for (const t of Y.troubles) {
        if (typeof t.stab !== 'number') continue;
        sumT += t.stab;
        nT += 1;
        for (const v of t.castStab) { sumC += v; nC += 1; }
      }
    }
  }
  assert.ok(nT >= 100);
  assert.ok(sumT / nT < sumC / nC - 2, `降板した歌手の安定度 ${(sumT / nT).toFixed(1)}、出場者の平均 ${(sumC / nC).toFixed(1)}`);
});

test('2節 降板の手当て：枠を詰めるか代役を立てるか選ぶ。代役は出場していない歌手で、詰めると出場者が1人減る', () => {
  let subs = 0;
  let shrinks = 0;
  for (let seed = 1; seed <= 200 && subs + shrinks < 24; seed += 1) {
    let s;
    try { s = reach(E.create({ seed }), 'trouble', (st, acts) => (st.phase === 'offer' ? acts.find((a) => a.type === 'autoOffer') || acts[0] : acts[0])); } catch (e) { if (e.stuck) throw e; continue; } // 降板が起きずに終わる遊びもある（操作がなくなる）。歩数の上限に当たった詰まりは握りつぶさず落とす
    const v = E.view(s);
    const acts = E.actions(s);
    assert.ok(types(acts).includes('shrink'), '枠を詰める操作がある');
    assert.ok(!types(acts).includes('proceed'), '降板の画面は手当てを決めるまで進めない');
    const castBefore = E.view(s).singers.filter((x) => x.cast).map((x) => x.id);
    const sub = acts.find((a) => a.type === 'substitute');
    if (seed % 2 === 0 && sub) {
      const r = E.apply(s, sub);
      subs += 1;
      const castAfter = E.view(r.state).singers.filter((x) => x.cast).map((x) => x.id);
      assert.ok(!castBefore.includes(sub.singerId), '代役はもう出ている歌手');
      assert.ok(castAfter.includes(sub.singerId));
      assert.ok(!castAfter.includes(v.trouble.singerId), '降板した歌手がまだ出場者にいる');
      assert.equal(castAfter.length, castBefore.length, '代役を立てても人数が変わる');
    } else {
      const r = E.apply(s, { type: 'shrink' });
      shrinks += 1;
      const castAfter = E.view(r.state).singers.filter((x) => x.cast).map((x) => x.id);
      assert.equal(castAfter.length, castBefore.length - 1, '枠を詰めても人数が減らない');
      assert.ok(!castAfter.includes(v.trouble.singerId));
    }
  }
  assert.ok(subs >= 5 && shrinks >= 5, `代役 ${subs}、詰める ${shrinks}`);
});

// ---------------------------------------------------------------------------
// 2節 出場歌手の発表・13節
// ---------------------------------------------------------------------------

test('13節 出場歌手の発表：各組4組の組み分け（朱組・銀組。15.1）。降板で枠を詰めたときだけ減る。同じ歌手が両方の組に入らない', () => {
  let exact = 0;
  for (const run of getNormalRuns()) {
    for (const Y of run.years) {
      if (!Y.announceTeams) continue;
      const shu = Array.from(Y.announceTeams.shu);
      const gin = Array.from(Y.announceTeams.gin);
      const total = shu.length + gin.length;
      assert.equal(total, CAST - Y.shrinkBeforeAnnounce, `seed ${run.seed}：発表の人数 ${total}（発表の前に詰めたのは ${Y.shrinkBeforeAnnounce}）`);
      assert.ok(shu.length <= PER_TEAM && gin.length <= PER_TEAM);
      assert.ok(Math.abs(shu.length - gin.length) <= 1);
      assert.equal(new Set(shu.concat(gin)).size, total, '同じ歌手が2回出ている');
      if (Y.shrinkBeforeAnnounce === 0) { assert.equal(shu.length, PER_TEAM); assert.equal(gin.length, PER_TEAM); exact += 1; }
    }
  }
  assert.ok(exact >= 300, `${PER_TEAM}組ずつで発表された年 ${exact}`);
  // 代役を立てれば、いつも各組 PER_TEAM 組ずつ
  for (let seed = 1; seed <= 25; seed += 1) {
    const s = reach(E.create({ seed }), 'announce', substituteFirst);
    const v = E.view(s);
    assert.equal(v.announce.teams.shu.length, PER_TEAM);
    assert.equal(v.announce.teams.gin.length, PER_TEAM);
    assert.deepEqual(Array.from(v.teams, (t) => t.label), TEAM_LABELS);
    // 入れ替えても各組の数は変わらない
    const a = v.announce.teams.shu[0];
    const b = v.announce.teams.gin[0];
    const r = E.apply(s, { type: 'swapTeam', a, b });
    assert.ok(!isRejected(r));
    const v2 = E.view(r.state);
    assert.equal(v2.announce.teams.shu.length, PER_TEAM);
    assert.ok(v2.announce.teams.shu.includes(b) && v2.announce.teams.gin.includes(a));
  }
});

test('2節 曲順の発表：出場者全員が1回ずつ並び、最後の2組がトリと大トリ', () => {
  for (let seed = 1; seed <= 15; seed += 1) {
    const s = reach(E.create({ seed }), 'order', substituteFirst);
    const o = E.view(s).order;
    assert.equal(o.slots.length, CAST);
    assert.equal(new Set(o.slots.map((x) => x.singerId)).size, CAST);
    assert.equal(o.ootoriIndex, CAST - 1, '大トリは最後');
    assert.equal(o.toriIndex, CAST - 2, 'トリは最後の1つ前');
    // 入れ替えると、その位置の歌手が入れ替わる
    const a = o.slots[0].singerId;
    const b = o.slots[5].singerId;
    const r = E.apply(s, { type: 'swap', a: 0, b: 5 });
    assert.ok(!isRejected(r));
    const o2 = E.view(r.state).order;
    assert.equal(o2.slots[0].singerId, b);
    assert.equal(o2.slots[5].singerId, a);
  }
});

// ---------------------------------------------------------------------------
// 2節 勝手に起きるもの：スポンサーのニュースと急な話
// ---------------------------------------------------------------------------

test('2節 勝手に起きるもの：スポンサーのニュースは契約したスポンサーにだけ起き、好調は予算が増え、不祥事は減る。代わりの探しは1回だけ', () => {
  let boom = 0;
  let scandal = 0;
  let normalNews = 0;
  // 通常の config の通しプレイと、ニュースを多めに起こした通しプレイ（getNewsRuns）の両方に、同じ規則の検査をかける。件数（下限 20）は両方の合計
  for (const run of getNormalRuns().concat(getNewsRuns())) {
    const isNormal = normalRuns.includes(run);
    for (const Y of run.years) {
      if (isNormal) normalNews += Y.news.length;
      for (const n of Y.news) {
        assert.ok(n.contracted.length >= 1, `seed ${run.seed}：スポンサーと契約していないのにニュース`);
        assert.ok(n.contracted.includes(n.sponsorId), `契約していないスポンサーのニュース ${n.sponsorId}（契約 ${n.contracted}）`);
        // 前の期待は 6月1日より後（営業が6月だったとき）。新しい期待は、その年の営業（5月。D-074 (b3)）より後
        const sp = Y.opened.find((x) => x.key === 'sponsor');
        assert.ok(sp && n.day > sp.day, `営業の前にニュース（day ${n.day}）`);
        if (n.kind === 'boom') { boom += 1; assert.ok(n.delta > 0, '好調で予算が増えない'); }
        else if (n.kind === 'scandal') { scandal += 1; assert.ok(n.delta < 0, '不祥事で予算が減らない'); }
        else assert.fail('知らないニュース ' + n.kind);
      }
      assert.ok(Y.news.filter((n) => n.kind === 'boom').length <= 1 && Y.news.filter((n) => n.kind === 'scandal').length <= 1, '同じニュースが1年に2回');
    }
  }
  assert.ok(boom >= 20 && scandal >= 20, `好調 ${boom}、不祥事 ${scandal}`);
  assert.ok(normalNews >= 1, '通常の config の通しプレイでニュースが1件も起きない');
  // 代わりのスポンサー探しは1回だけ
  let searched = 0;
  for (let seed = 1; seed <= 400 && searched < 8; seed += 1) {
    let s = E.create({ seed });
    let guard = 0;
    let found = null;
    const sponsorPick = (st, acts) => {
      if (st.phase === 'sponsor') return acts.find((a) => a.type === 'toggleSponsor') || acts[0];
      if (st.phase === 'news') return acts.find((a) => a.type === 'searchSponsor') ? acts.find((a) => a.type === 'searchSponsor') : acts[0];
      return acts[0];
    };
    // スポンサーを1社選ぶまで進める（actions の先頭ではなく、sponsor では toggleSponsor を選ぶ）
    while (s.phase !== 'result' && guard++ < 1500) {
      const acts = E.actions(s);
      let a = sponsorPick(s, acts);
      if (s.phase === 'sponsor' && E.view(s).sponsor.options.some((o) => o.picked)) a = acts.find((x) => x.type === 'proceed');
      if (s.phase === 'news' && E.view(s).news.kind === 'scandal' && E.view(s).news.canSearch) { found = s; break; }
      s = E.apply(s, a).state;
    }
    if (!found) continue;
    searched += 1;
    const r = E.apply(found, { type: 'searchSponsor' });
    assert.ok(!isRejected(r));
    assert.ok(r.events.some((e) => e.type === 'sponsorSearched'));
    assert.ok(!E.actions(r.state).some((a) => a.type === 'searchSponsor'), '2回目の探しが出ている');
    assert.ok(isRejected(E.apply(r.state, { type: 'searchSponsor' })), '代わり探しを2回できた');
    assert.equal(E.view(r.state).news.canSearch, false);
  }
  assert.ok(searched >= 3, `代わり探しを試せた ${searched}`);
});

test('2節・D-021 急な話：予算に余裕があるときだけ画面が出る（出演料が残り以下）。演出の発注の翌日から曲順の発表の前まで、1年に1回まで', () => {
  let guests = 0;
  for (const run of getNormalRuns()) {
    for (const Y of run.years) {
      assert.ok(Y.guests.length <= 1, '急な話が1年に2回');
      const stageDay = (Y.opened.find((x) => x.key === 'stage') || {}).day;
      const orderDay = (Y.opened.find((x) => x.key === 'order') || {}).day;
      for (const g of Y.guests) {
        guests += 1;
        assert.ok(g.cost <= g.left + 1e-9, `余裕がないのに急な話の画面（出演料 ${g.cost}、残り ${g.left}）`);
        assert.ok(stageDay !== undefined && g.day > stageDay, `演出の発注より前に急な話（${g.day} ≤ ${stageDay}）`);
        assert.ok(orderDay !== undefined ? g.day < orderDay : true, '曲順の発表より後に急な話');
      }
    }
  }
  assert.ok(guests >= 30, `急な話の画面 ${guests}`);
  // 呼ぶと出演料がかかり、見送ると何もかからない
  let tried = 0;
  for (let seed = 1; seed <= 300 && tried < 5; seed += 1) {
    let s = E.create({ seed });
    let guard = 0;
    while (s.phase !== 'guest' && s.phase !== 'ending' && guard++ < 3000) {
      if (s.phase === 'result') { if (E.view(s).result.verdict === 'fired') break; s = E.apply(s, { type: 'nextYear' }).state; continue; }
      s = E.apply(s, substituteFirst(s, E.actions(s))).state;
    }
    if (s.phase !== 'guest') continue;
    tried += 1;
    const left0 = E.view(s).budget.left;
    const pass = E.apply(s, { type: 'passGuest' });
    assert.equal(E.view(pass.state).budget.left, left0, '見送ったのに予算が動いた');
    if (E.actions(s).some((a) => a.type === 'inviteGuest')) {
      const inv = E.apply(s, { type: 'inviteGuest' });
      assert.ok(Math.abs(E.view(inv.state).budget.left - (left0 - E.view(s).guest.cost)) < 1e-9, '呼んだのに出演料の分だけ残りが減らない');
    }
  }
  assert.ok(tried >= 2);
});

// ---------------------------------------------------------------------------
// D-015 本番
// ---------------------------------------------------------------------------

test('D-015 本番：自動で進む。perform を繰り返すだけで1組ずつ歌い、全員のあとに終わる（途中で選ぶことがない）。他局と並べた分ごとの視聴率が出る', () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    let s = reach(E.create({ seed }), 'show', substituteFirst);
    const total = E.view(s).show.total;
    assert.equal(total, CAST - (E.view(s).singers.filter((x) => x.cast).length === CAST ? 0 : CAST - E.view(s).singers.filter((x) => x.cast).length));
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
  LD.config.producer.targetStart = 40;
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

test('6節 終わりの結果カード：在任年数・最高視聴率・他局に勝った年の数・伝説の名演の数・組の勝敗の記録・ケチ進行の回数が、毎年の結果と合う', () => {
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
    assert.equal(card.cutCount, done.reduce((n, Y) => n + Y.cutEntered, 0), `seed ${run.seed}：ケチ進行の回数`);
  }
});
function plainRecord(r) { return { shu: r.shu, gin: r.gin, draw: r.draw }; }

// ---------------------------------------------------------------------------
// 3節 歌手の数値・育ち・保存
// ---------------------------------------------------------------------------

test('3節 歌手：人気・歌唱力・話題性（勢い）・届く世代（10代〜70代）・ギャラの相場・安定度・相性が見え、ジャンルは7つ（演歌・歌謡曲・J-POP 90年代〜今年）。旬の人ほど安定度が低い傾向', () => {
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
      for (const k of ['name', 'genre', 'popularity', 'skill', 'buzz', 'stability', 'fee', 'reach', 'relations']) assert.ok(s[k] !== undefined, `歌手に ${k} がない`);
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
      s = reach2(LE, s, 'result');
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
function reach2(Eng, state, phase) {
  let s = state;
  for (let n = 0; s.phase !== phase; n += 1) {
    if (n > REACH_CAP) throw new Error('着かない');
    const acts = Eng.actions(s);
    const a = s.phase === 'trouble' ? acts.find((x) => x.type === 'substitute') || acts[0] : acts[0];
    s = Eng.apply(s, a).state;
  }
  return s;
}

// ---------------------------------------------------------------------------
// 15.1 歌手の顔ぶれを減らす（D-066。企画書15.1の文から書いた。数は企画書から写し、config とずれたらここが落ちる）
// ---------------------------------------------------------------------------

// 企画書15.1：顔ぶれ（年の始めにいる歌手）は16組、出場は各組4組・計8組（D-066。5組・10組では I3 が約0になるため）。
// ジャンルの内訳は古いジャンル（演歌・歌謡曲・90年代）に寄せる（例：演歌2・歌謡曲3・90年代3・2000年代2・2010年代2・2020年代2・今年2。仮）。
// 「16組前後」の幅は PM の読み（回301：seed 1〜100 の1〜5年目で 14〜18）
const ROSTER_15_1 = 16;
const PER_TEAM_15_1 = 4;
const ROSTER_RANGE_15_1 = [14, 18];
const OLD_GENRES = ['enka', 'kayo', 'y90']; // 古いジャンル
const NEW_GENRES = ['y20', 'now']; // 新しいジャンル（2020年代・今年）

function genreCounts(singers) {
  const c = {};
  for (const g of GENRES) c[g] = 0;
  for (const x of singers) c[x.genre] += 1;
  return c;
}
const sumOf = (c, keys) => keys.reduce((a, k) => a + c[k], 0);

test('15.1 顔ぶれ16組・各組4組（計8組）：config の数と、打診の need・出場の数が企画書と同じ', () => {
  assert.equal(Dopa.config.cast.perTeam, PER_TEAM_15_1, '各組の組数が企画書15.1（4組）と違う');
  const total = Object.values(Dopa.config.singer.roster.perGenre).reduce((a, b) => a + b, 0);
  assert.equal(total, ROSTER_15_1, '顔ぶれの数（singer.roster.perGenre の合計）が企画書15.1（16組）と違う');
  for (const g of GENRES) assert.ok(Dopa.config.singer.roster.perGenre[g] >= 2, `${g} が 2 組未満`);
  // 古いジャンル寄り（企画書15.1）
  assert.ok(sumOf(Dopa.config.singer.roster.perGenre, OLD_GENRES) >= sumOf(Dopa.config.singer.roster.perGenre, NEW_GENRES), '内訳が古いジャンル寄りでない');
  for (const seed of [1, 2, 3]) {
    const v = E.view(E.create({ seed }));
    assert.equal(v.singers.length, ROSTER_15_1, `seed ${seed}：1年目の顔ぶれが 16 組でない`);
    const o = E.view(reach(E.create({ seed }), 'offer'));
    assert.equal(o.offer.need, PER_TEAM_15_1 * 2, `seed ${seed}：打診の need が 8 でない`);
    assert.equal(o.teams.length, 2);
  }
});

test('15.1 顔ぶれ：年の始めは16組前後（14〜18）。内訳は古いジャンル（演歌・歌謡曲・90年代）の合計が新しいジャンル（2020年代・今年）の合計を下回らず、デビューのあとも新しいジャンルへ戻らない（seed 1〜100・1〜5年目）', () => {
  const lo = ROSTER_RANGE_15_1[0];
  const hi = ROSTER_RANGE_15_1[1];
  let starts = 0;
  let sizeSum = 0;
  let sizeMin = 99;
  let sizeMax = 0;
  let debuts = 0;
  const oldLessThanNew = []; // 古い合計が新しい合計を下回った年の始め（1組ごとに必ずそうなる、とは企画書にない。「寄せる」＝傾き）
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
      assert.ok(singers.length >= lo && singers.length <= hi, `seed ${seed}・${year}年目の始め：顔ぶれ ${singers.length} 組（${lo}〜${hi}の外）`);
      if (year === 1) {
        assert.equal(singers.length, ROSTER_15_1, `seed ${seed}：1年目の始めは 16 組ちょうど`);
        for (const g of GENRES) assert.ok(c[g] >= 2, `seed ${seed}：1年目の ${g} が ${c[g]} 組（各ジャンル2組以上）`);
      }
      const o = sumOf(c, OLD_GENRES);
      const n = sumOf(c, NEW_GENRES);
      oldSum[year - 1] += o;
      newSum[year - 1] += n;
      if (o < n) oldLessThanNew.push(`seed ${seed}・${year}年目 ${JSON.stringify(c)}`);
      if (year === 1) assert.ok(o >= n, `seed ${seed}：1年目の始めで古いジャンル ${o} 組が新しいジャンル ${n} 組を下回った（${JSON.stringify(c)}）`);
      for (const x of singers) if (!names0.has(x.name)) { debuts += 1; names0.add(x.name); }
      if (year === 5) break;
      s = reach2(LE, s, 'result');
      s = LE.apply(s, { type: 'nextYear' }).state;
    }
  }
  assert.equal(starts, 500);
  // 企画書15.1「内訳は古いジャンルに寄せる」「デビューと引退があっても」＝傾きが年を重ねても残る。年ごとの平均（100組の顔ぶれ）で、古い合計が新しい合計を下回らない。
  // 1組の顔ぶれごとには、引退の重なりで下回る年がまれにある（2%まで。実測は 500 の年の始めで 3 件＝0.6%：4年目1・5年目2）
  for (let y = 0; y < 5; y += 1) assert.ok(oldSum[y] >= newSum[y] + 100, `${y + 1}年目の始めの平均：古いジャンル ${oldSum[y] / 100} 組、新しいジャンル ${newSum[y] / 100} 組（古い側が 1 組以上多いはず）`);
  assert.ok(oldLessThanNew.length <= starts * 0.02, `古いジャンルが新しいジャンルを下回った年の始め ${oldLessThanNew.length}/${starts}：${oldLessThanNew.join(' ／ ')}`);
  assert.ok(debuts >= 100, `デビューを ${debuts} 人しか見なかった（デビューのあとの内訳を見ていない）`);
  console.log('15.1 年の始めの顔ぶれ：', JSON.stringify({ 平均: Math.round((sizeSum / starts) * 100) / 100, 最小: sizeMin, 最大: sizeMax, 年の数: starts, デビュー: debuts, 古いが新しいを下回った年の始め: oldLessThanNew.length }));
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
