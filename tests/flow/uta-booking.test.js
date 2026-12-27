'use strict';
// 企画書16.2・16.3・16.7（声がけ会議。D-073〜D-076）から書いたテスト（持ち主：qa。M7 の回418。「T-703 の完了条件」18）。
//
// 期待値は企画書の文（と PO の決定 D-074〜D-076）から決めた。実装の出力は写していない。数は企画書から写す
// （声がけの枠6つ、曲順の 1・2・4・6・7・8番目、声がけ料は相場の3割ほど、合計は×0.9 前後）。config を読むのは足場（トラブルの確率を
// 上げる・下げる、イベント枠の効き目を消した写しと比べる）だけで、そこに注を付けた。
// T-705・T-706（回439）：「約束を守れば必ず出る」の例外は、降板・取り消しのほかに、打診の前の活動自粛と、引退を宣言して来ない歌手の2つ
// （16.5・16.7。イベントで名指しする。例外そのものは uta-suspend.test.js・uta-farewell.test.js が見る）。乱数はテスト側のシード付き。
// 読むのは view と actions と events。state を直接書き換えるのは「年の途中で相場が上がった」足場（16.3）だけ。
// 回506a（企画書16.8・D-086・D-087）：選び方は「枠ごとに3人までの札を押す」になった。ここで選ぶ歌手は、すべて候補の札から（足場で札を差し替えない）。
// 出演交渉を閉じるのは「回す」「次へ」の2回の proceed（だれも選ばなければ1回）。お金の決まり（16.3・16.7）は変わらない。
// T-740（企画書16.12・D-093）：出演交渉は5月（大トリ・トリ・中締め）・8月（はじめの2組）・9月（イベント枠）の3回に分かれた。6つの枠・曲順の位置・お金の
// 決まりは、3回をまとめて見る。値段は回を開いた日の相場（docs/api.md 12.12）。列でまとめて選ぶ操作はなくなった。イベント枠の効き目の相手は流行り（D-094 (f4)）。
// おすすめの決め方（推し → 約束 → 払える → ★の枚数 → 見込み）は uta-seasons.test.js が見る。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');
const P = require('./uta-pick-driver.js');
const PL = require('./uta-plan-driver.js');
const { noBinds } = require('../helpers/engine.js');

const { Dopa, E } = D.load();

const SLOT_COUNT = 6; // 16.2「声がけの枠は6つ」
const CAST = 8; // 15.1・16.2：出場は各組4組・計8組
const POSITIONS = [1, 2, 4, 6, 7, 8]; // 16.7：はじめの2組＝1・2番目、中締め＝4番目、イベント枠＝6番目、トリ＝7番目、大トリ＝8番目
const FEATURE_AT = 5; // イベント枠＝6番目（0から数えて5）
const DEPOSIT_RATE = 0.3; // 16.3「3割ほど」・16.7「×0.3 前後」
const TOTAL_RATE = 0.9; // 16.7「声がけの得」：×0.9 前後
const EPS = 1e-9;

const plain = D.plain;
const r1 = (v) => Math.round(v * 10) / 10;
const isRejected = (r) => r.events.length === 1 && r.events[0].type === 'rejected';
const types = (acts) => Array.from(acts, (a) => a.type);
const byType = (events, type) => events.filter((e) => e.type === type);

function load(configure) {
  const x = D.load();
  if (configure) configure(x.Dopa.config);
  return x;
}
// 足場：降板と活動自粛をなくす（曲順の位置・約束の額、を「出られなくなる」なしで見る。活動自粛は uta-suspend.test.js）
const noTrouble = (c) => { c.trouble.heavy.maxPerYear = 0; c.trouble.suspension.rate = 0; };

function apply(Eng, state, action) {
  const r = Eng.apply(state, action);
  assert.ok(!isRejected(r), `${state.phase} の ${action.type} が断られた（${r.events[0] && r.events[0].reason}）`);
  return r;
}

// 決まった進め方：打診はおまかせ、ほかは先頭の操作（主ボタンにあたるもの）
function stepAction(Eng, s) {
  const acts = Eng.actions(s);
  assert.ok(acts.length > 0, `操作がなくなった（${s.phase}）`);
  if (s.phase === 'offer') return acts.find((a) => a.type === 'proceed') || acts.find((a) => a.type === 'autoOffer') || acts[0];
  return acts[0];
}

function reach(Eng, state, phase, onStep) {
  let s = state;
  for (let n = 0; s.phase !== phase; n += 1) {
    assert.ok(n <= D.STEP_CAP, `${phase} に着かない（今 ${s.phase}）`);
    const a = stepAction(Eng, s);
    const r = apply(Eng, s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}

const toBooking = (Eng, seed) => reach(Eng, Eng.create({ seed }), 'booking');

// 出演交渉の3回を順に開き、pick(state, round) が返す state で閉じる（打診まで）。onStep はすべての歩を見る
const rounds = (Eng, s, pick, onStep) => P.toOffer(Eng, s, { pick, onStep });

const filled = (Eng, s) => P.pickedSlots(Eng, s); // いまの回で選んだ枠（札の slot）

// 札の相場（声がけ料＋残り）の安い順・高い順
const cheapFirst = (a, b) => a.deposit + a.rest - (b.deposit + b.rest);
const dearFirst = (a, b) => cheapFirst(b, a);
const closeBooking = (Eng, s) => P.closeBooking(Eng, s);

const nameOf = (Eng, s, id) => Eng.view(s).singers.find((x) => x.id === id).name;
const castOf = (Eng, s) => plain(Eng.view(s).singers.filter((x) => x.cast).map((x) => x.id));
const bookedOf = (Eng, s) => plain(Eng.view(s).singers.filter((x) => x.booked).map((x) => x.id));

// 予算の行のうち、その歌手の「声がけ料」と「出演料の残り」（16.7「予算の行は『声がけ料（払った）』と『出演料の残り（発表で払う）』に分けて見せる」）
function linesOf(Eng, s, name) {
  const lines = plain(Eng.view(s).budget.lines).filter((l) => l.label.includes(name));
  return { deposit: lines.filter((l) => l.label.startsWith('声がけ料')), rest: lines.filter((l) => l.label.startsWith('出演料の残り')) };
}

// ---------------------------------------------------------------------------
// 16.2 会議の時期と枠
// ---------------------------------------------------------------------------

test('16.2・16.12・D-074 (b3) 出演交渉は毎年3回（5月下旬・8月・9月）、企画会議とスポンサー営業のあと・打診の前に開き、テーマと司会が決まってから選ぶ', () => {
  let years = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    let s = E.create({ seed });
    for (let year = 1; year <= 2; year += 1) {
      const opened = [];
      s = reach(E, s, 'result', (before, a, r) => {
        for (const e of byType(r.events, 'eventOpened')) {
          opened.push(D.keyOf(e));
          if (e.key !== 'booking') continue;
          const v = E.view(r.state);
          assert.equal(v.date.month, { booking: 5, summer: 8, trend: 9 }[D.keyOf(e)], `${D.keyOf(e)} の月`);
          if (D.keyOf(e) === 'booking') assert.ok(v.date.dayOfMonth >= 21, `5月下旬（${v.date.dayOfMonth}日）`);
          assert.ok(v.policy.theme && v.policy.host, 'テーマと司会が決まってから');
          assert.ok(v.booking, 'view に booking がある');
        }
      });
      years += 1;
      const order = opened.filter((k) => ['plan', 'sponsor', 'booking', 'summer', 'trend', 'offer'].includes(k));
      assert.deepEqual(order, ['plan', 'sponsor', 'booking', 'summer', 'trend', 'offer'], `seed ${seed}・${year}年目`);
      if (year === 2 || E.view(s).result.verdict === 'fired') break;
      s = apply(E, s, { type: 'nextYear' }).state;
    }
  }
  assert.ok(years >= 40, `見た年 ${years}`);
});

test('16.2・16.7・16.12 声がけの枠は6つ（はじめの2組・中締め・イベント枠・トリ・大トリ）で、曲順の1・2・4・6・7・8番目。どのテーマでも6つで、3回で6つ全部に声をかけられる', () => {
  const themes = E.view(reach(E, E.create({ seed: 3 }), 'plan')).plan.themes.map((t) => t.id);
  assert.ok(themes.length >= 2, 'テーマが2つ以上');
  for (const theme of themes) {
    let s = reach(E, E.create({ seed: 3 }), 'plan');
    s = apply(E, s, E.actions(s).find((a) => a.type === 'pickTheme' && a.theme === theme) || { type: 'pickTheme', theme }).state;
    s = reach(E, s, 'booking');
    assert.equal(E.view(s).policy.theme.id, theme);
    const all = [];
    const rowLabels = [];
    const end = rounds(E, s, (opened) => {
      rowLabels.push(...plain(E.view(opened).booking.rows).map((r) => r.label));
      // 選べる数より多くは選べない：札にない歌手（16.8「番組が枠ごとに3人まで候補を出す」）は断られ、state は変わらない
      const carded = new Set(P.bookingCards(E, opened).map((c) => c.singerId));
      const others = E.view(opened).singers.filter((q) => !carded.has(q.id));
      assert.ok(others.length >= 1, `${theme}：札にない歌手がいない`);
      for (const q of others) {
        const extra = E.apply(opened, { type: 'toggleCandidate', singerId: q.id });
        assert.ok(isRejected(extra), `${theme}：札にない ${q.name} を選べた`);
        assert.deepEqual(plain(extra.state), plain(opened));
      }
      const t = P.pickBest(E, opened, dearFirst);
      all.push(...filled(E, t));
      return t;
    });
    assert.equal(all.length, SLOT_COUNT, `${theme}：6つ全部埋まる`);
    assert.deepEqual(all.map((x) => x.key).sort(), Object.keys(P.SLOT_INDEX).sort(), `${theme}：6つの枠`);
    assert.deepEqual(rowLabels.slice().sort(), ['はじめの2組', 'イベント枠', 'トリ', '中締め', '大トリ'].sort(), `${theme}：行の名前`);
    // 曲順の位置（1・2・4・6・7・8番目）は、下の「枠は曲順の位置を決める」が曲順の画面で確かめる
    assert.ok(Object.values(P.SLOT_INDEX).every((i, n) => i === POSITIONS[n]));
    assert.equal(E.view(end.state).singers.filter((x) => x.booked).length, SLOT_COUNT);
  }
});

test('16.2 全部埋めなくてよい：全部空けても1つだけでも主ボタンで進める。空けた枠にはお金がかからず（16.7）、打診で8組そろえる', () => {
  // 足場（T-708）：おすすめの会社に指名を出す会社が入るので、全部空けると「指名を破った」撤退で協賛が引かれる（15.6・16.6）。この試験は枠のお金だけを
  // 見るので、どの会社にも縛りがないようにする（撤退の見込みと確定は uta-binds.test.js が見る）
  const { E } = load(noBinds);
  for (let seed = 1; seed <= 10; seed += 1) {
    const s0 = toBooking(E, seed);
    for (const keep of [0, 1, 3]) {
      // 5月の回の大トリの行から、1行に1組ずつ keep 組。8月・9月の回は全部空ける
      const paidBy = (state) => E.view(state).budget.lines.filter((l) => /^(声がけ料|出演料の残り)/.test(l.label));
      const end = rounds(E, s0, (s, round) => {
        const ids = round === 'booking' ? Array.from(E.view(s).booking.rows).slice(0, keep).map((x) => x.cards[x.cards.length - 1].singerId) : [];
        const t = P.choose(E, s, ids);
        assert.equal(filled(E, t).length, ids.length);
        assert.equal(E.actions(t)[0].type, 'proceed', `seed ${seed}：${ids.length} 組でも進める`);
        // 回と回のあいだには不祥事の撤退などでお金が動く日があるので、声がけなしの回は、閉じる前と後で比べる
        if (!ids.length) assert.equal(E.view(closeBooking(E, t).state).budget.left, E.view(t).budget.left, `seed ${seed}：声がけなしでお金が動いた（${round}）`);
        return t;
      });
      const paid = paidBy(end.state);
      assert.equal(paid.length, keep * 2, `seed ${seed}：${keep} 組の行`);
      assert.equal(bookedOf(E, end.state).length, keep);
      assert.equal(E.view(end.state).offer.count, keep, '打診の始めは声がけの組だけ');
      const full = apply(E, end.state, { type: 'autoOffer' }).state;
      assert.equal(E.view(full).offer.count, CAST, '空いた枠は打診で埋まる');
      assert.equal(castOf(E, full).length, CAST);
    }
  }
});

test('16.2・16.8 声がけは歌手1組につき1つの枠、選べるのは行の枠の数まで：札を押す・もう一度押すを繰り返しても、1枠1組・1組1枠。満杯の行で別の人を押すと、その行の中で入れ替わる', () => {
  // 前の期待（T-705 まで）：歌手を別の枠に入れると移る。新しい決まり（16.8）：1人は1つの行の札にだけ出るので、別の枠へ移す操作はない。
  // 16.12：列の見出しでまとめて選ぶ操作はなくなった
  let off = 0;
  let replaced = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const rnd = D.mulberry32(seed * 13);
    const want = [];
    const end = rounds(E, toBooking(E, seed), (opened) => {
      let s = opened;
      for (let i = 0; i < 40; i += 1) {
        const cards = P.bookingCards(E, s);
        const before = new Set(P.pickedIds(E, s));
        const c = cards[Math.floor(rnd() * cards.length)];
        const inRow = cards.filter((q) => q.row === c.row && before.has(q.singerId)).map((q) => q.singerId);
        s = P.toggle(E, s, c.singerId);
        const after = new Set(P.pickedIds(E, s));
        for (const q of cards) if (q.row !== c.row) assert.equal(after.has(q.singerId), before.has(q.singerId), `seed ${seed}：ほかの行が動いた`);
        if (before.has(c.singerId)) {
          off += 1;
          assert.ok(!after.has(c.singerId), `seed ${seed}：もう一度押しても空かない`);
          assert.equal(after.size, before.size - 1);
        } else {
          assert.ok(after.has(c.singerId), `seed ${seed}：押した札が選ばれない`);
          if (inRow.length >= c.take) {
            replaced += 1;
            assert.equal(after.size, before.size, `seed ${seed}：満杯の行で、数が変わった`);
            assert.equal(inRow.filter((id) => !after.has(id)).length, 1, `seed ${seed}：入れ替わったのが1人でない`);
          } else assert.equal(after.size, before.size + 1);
        }
        for (const row of E.view(s).booking.rows) assert.ok(row.cards.filter((q) => q.picked).length <= row.take, `seed ${seed} ${row.key}：選びすぎ`);
        const on = filled(E, s).map((x) => x.singerId);
        assert.equal(new Set(on).size, on.length, `seed ${seed}：1組が2つの枠に入った`);
        assert.deepEqual(plain(on).sort(), P.pickedIds(E, s).sort(), `seed ${seed}：枠と選んだ札が違う`);
      }
      want.push(...filled(E, s).map((x) => [x.singerId, x.key]));
      return s;
    });
    assert.equal(new Set(want.map((w) => w[0])).size, want.length, `seed ${seed}：1組が2回の回で声がけされた`);
    // 8月・9月の回の前に活動自粛・引退で来ない歌手は、約束から外れる（16.5）
    const gone = new Set(byType(end.events, 'suspended').map((e) => e.singerId).concat(byType(end.events, 'retireAnnounced').filter((e) => e.away).map((e) => e.singerId)));
    assert.deepEqual(plain(E.view(end.state).singers.filter((x) => x.booked).map((x) => [x.id, x.booked]).sort()), plain(want.filter((w) => !gone.has(w[0])).sort()), '確定した枠が選んだとおり');
  }
  assert.ok(off >= 100 && replaced >= 100, `外した ${off}・入れ替わった ${replaced}`);
});

// ---------------------------------------------------------------------------
// 16.2・16.3 断られない・必ず出る・曲順の位置
// ---------------------------------------------------------------------------

test('16.2 声がけでは打診のスロットを回さない：断られやすい（勢いの高い）6組でも、打診に入るとみな（打診の前に活動自粛になった歌手を除く）出場者にいて、返事の抽選も打診の操作もない', () => {
  let gone = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const hot = [];
    // 回ごと・行ごとに、札の中の勢いの高い順
    const end = rounds(E, toBooking(E, seed), (opened) => {
      const buzz = new Map(E.view(opened).singers.map((x) => [x.id, x.buzz]));
      const t = P.pickBest(E, opened, (a, b) => buzz.get(b.singerId) - buzz.get(a.singerId));
      hot.push(...P.pickedIds(E, t));
      return t;
    });
    assert.equal(hot.length, SLOT_COUNT);
    const s = end.state;
    assert.equal(byType(end.events, 'offered').length, 0, `seed ${seed}：返事の抽選があった`);
    assert.equal(s.counts.spins.offer, 0, `seed ${seed}：打診のスロットを回した`);
    const v = E.view(s);
    // 例外は活動自粛（16.5）と、引退で来ないと言った歌手だけ。イベントで名指しされた歌手を引いた残りが、出場者にいる
    const suspended = byType(end.events, 'suspended').filter((e) => e.before).map((e) => e.singerId);
    const away = byType(end.events, 'retireAnnounced').filter((e) => e.away).map((e) => e.singerId);
    const stay = hot.filter((id) => !suspended.includes(id) && !away.includes(id));
    gone += SLOT_COUNT - stay.length;
    assert.ok(suspended.every((id) => hot.includes(id)), `seed ${seed}：声がけしていない歌手の打診の前の活動自粛`);
    assert.deepEqual(castOf(E, s).sort(), stay.slice().sort(), `seed ${seed}：声がけした歌手が出場者にいる`);
    assert.equal(v.offer.count, stay.length);
    // 16.8「声がけ済みの歌手は、上に小さく顔を並べるだけ」：打診の行の札には出ない
    assert.deepEqual(plain(v.offer.booked.map((x) => x.singerId)).sort(), stay.slice().sort(), `seed ${seed}：声がけ済みの顔`);
    assert.ok(!P.offerCards(E, s).some((c) => hot.includes(c.singerId)), `seed ${seed}：声がけした歌手が打診の札にいる`);
    assert.ok(!E.actions(s).some((a) => (a.type === 'offer' && hot.includes(a.singerId))), '声がけした歌手を打診できる');
    for (const id of hot) assert.ok(isRejected(E.apply(s, { type: 'offer', singerId: id, fee: 'standard' })), '声がけした歌手への打診が通った');
  }
  assert.ok(gone <= 5, `活動自粛で外れた ${gone}（例外がほとんどになっていないか）`);
});

test('16.2・16.7 枠は曲順の位置を決める：曲順の発表で、声がけした6組は1・2・4・6・7・8番目にいて、打診で呼んだ2組が3・5番目（声がけの枠でない位置）', () => {
  const x = load(noTrouble);
  let seen = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    // 行ごとの安い6組（予算に収まりやすい組）。3回とも
    const want = [];
    let s = rounds(x.E, toBooking(x.E, seed), (opened) => {
      const t = P.pickBest(x.E, opened, cheapFirst);
      want.push(...filled(x.E, t).map((r) => [r.index, r.singerId]));
      return t;
    }).state;
    assert.equal(want.length, SLOT_COUNT, `seed ${seed}`);
    s = reach(x.E, s, 'order');
    const ids = x.E.view(s).order.slots.map((r) => r.singerId);
    assert.equal(ids.length, CAST, `seed ${seed}`);
    for (const [index, id] of want) assert.equal(ids[index - 1], id, `seed ${seed}：${index}番目`);
    const booked = new Set(want.map((w) => w[1]));
    assert.deepEqual([2, 4].map((i) => booked.has(ids[i])), [false, false], `seed ${seed}：3・5番目は打診の歌手`);
    seen += 1;
  }
  assert.equal(seen, 40);
});

test('16.3 約束を守れば必ず出る・16.2 空いた枠は打診で埋まる：ランダムに遊んでも、声がけした歌手は（降板・取り消し・活動自粛・引退で来ない、のほかは）打診から本番まで出場者にいて本番で歌う。取り消した・活動自粛になった・来ないと言った歌手はその年は出ない', () => {
  const x = load((c) => { c.producer.targetStart = 20; }); // 足場：何年も続けて、年をまたいだ顔ぶれでも見る
  let years = 0;
  let bookedSung = 0;
  let dropped = 0;
  let cutSwaps = 0;
  let releasedCount = 0;
  let suspendedBooked = 0;
  let awayBooked = 0;
  for (let seed = 1; seed <= 150; seed += 1) {
    let booked = new Set();
    let sung = new Set();
    let released = new Set(); // 今年、声がけを取り消した歌手（16.3「外す」＝約束を破った。D-079 (4)：その年はもう頼めない）
    let offerOpen = false;
    D.playOne(x.E, {
      seed: 9000 + seed,
      yearCap: 3,
      maxSteps: D.STEP_CAP_LONG,
      onStep({ before, result }) {
        for (const e of result.events) {
          if (e.type === 'bookingClosed') {
            // 5月の回が今年の始まり。8月・9月の回の声がけは足していく（16.12）
            if (e.round === 'booking') { booked = new Set(); sung = new Set(); released = new Set(); }
            for (const p of e.picks) booked.add(p.singerId);
          }
          else if (e.type === 'bookingReleased') {
            assert.ok(offerOpen, `seed ${seed}：打診の画面でないところで取り消せた`);
            assert.ok(booked.delete(e.singerId), `seed ${seed}：声がけしていない歌手の取り消し`);
            released.add(e.singerId);
            releasedCount += 1;
          }
          // 例外その1（16.5・16.7）：打診の前の活動自粛。声がけから外れ、その年は出ない（打診のあとの分は降板の画面＝troubleResolved）
          else if (e.type === 'suspended') {
            if (e.before) { assert.ok(booked.delete(e.singerId), `seed ${seed}：声がけしていない歌手の、打診の前の活動自粛`); released.add(e.singerId); suspendedBooked += 1; }
          }
          // 例外その2（16.5・16.7）：引退を宣言して、ほかの場で最後を迎える（声がけ料は戻る）。それ以外の引退宣言では約束は残る
          else if (e.type === 'retireAnnounced') {
            if (e.away) { assert.ok(booked.delete(e.singerId), `seed ${seed}：声がけしていない歌手が「来ない」`); released.add(e.singerId); awayBooked += 1; }
          }
          else if (e.type === 'eventOpened' && e.key === 'offer') {
            offerOpen = true;
            const cast = new Set(castOf(x.E, result.state));
            for (const id of booked) assert.ok(cast.has(id), `seed ${seed}：打診に入ったのに声がけの歌手がいない`);
          } else if (e.type === 'offered') assert.ok(!booked.has(e.singerId), `seed ${seed}：声がけした歌手に打診の返事`);
          else if (e.type === 'eventClosed' && e.key === 'offer') {
            offerOpen = false;
            assert.equal(castOf(x.E, result.state).length, CAST, `seed ${seed}：打診で8組そろわない`);
          } else if (e.type === 'troubleResolved') { if (booked.delete(e.singerId)) dropped += 1; }
          else if (e.type === 'cutDone' && e.kind === 'singer') {
            cutSwaps += 1;
            const [, out, inn] = String(e.id).split(':');
            assert.ok(!booked.has(out) && !booked.has(inn), `seed ${seed}：ケチ進行で声がけした歌手を替えた ${e.id}`);
          } else if (e.type === 'performed') sung.add(e.singerId);
          else if (e.type === 'showEnded') {
            years += 1;
            for (const id of booked) { assert.ok(sung.has(id), `seed ${seed}・${before.year}年目：声がけした歌手が歌わなかった`); bookedSung += 1; }
            for (const id of released) assert.ok(!sung.has(id), `seed ${seed}・${before.year}年目：取り消した・活動自粛になった・来ないと言った歌手が歌った`);
          }
        }
        if (offerOpen && result.state.phase === 'offer') {
          const cast = new Set(castOf(x.E, result.state));
          for (const id of booked) assert.ok(cast.has(id), `seed ${seed}：打診の途中で声がけの歌手が外れた`);
        }
      },
    });
  }
  assert.ok(years >= 200 && bookedSung >= 800, `年 ${years}・声がけで歌った延べ ${bookedSung}`);
  assert.ok(dropped >= 5 && cutSwaps >= 20, `降板した声がけ ${dropped}・ケチ進行の歌手の入れ替え ${cutSwaps}（空回りでない）`);
  assert.ok(releasedCount >= 20, `取り消した声がけ ${releasedCount}（空回りでない）`);
  // 例外は少ない（来ないは引退宣言の5%前後なので、ここでは起きないこともある。uta-farewell.test.js が多数で見る）
  assert.ok(suspendedBooked >= 1 && suspendedBooked + awayBooked < bookedSung / 20, `例外：活動自粛 ${suspendedBooked}・来ない ${awayBooked}・歌った ${bookedSung}`);
});

test('16.7 組は自由：声がけした歌手も、出場歌手の発表で朱組・銀組を入れ替えられる', () => {
  let checked = 0;
  for (let seed = 1; seed <= 10; seed += 1) {
    const s = reach(E, E.create({ seed }), 'announce');
    const booked = bookedOf(E, s);
    const swaps = E.actions(s).filter((a) => a.type === 'swapTeam');
    for (const id of booked) { assert.ok(swaps.some((a) => a.a === id || a.b === id), `seed ${seed}：${id} の組を替えられない`); checked += 1; }
  }
  assert.ok(checked >= 30, `見た声がけ ${checked}`);
});

// ---------------------------------------------------------------------------
// 16.3・16.7 お金
// ---------------------------------------------------------------------------

test('16.3・16.7 声がけ料は年の初めの相場の3割ほど、残りと合わせて相場より少し安い（×0.9 前後）。引く手あまただけは相場より少し高い（D-077）。2年目もその年の初めの相場から', () => {
  const sum = { n: 0, dep: 0, tot: 0, fee: 0, sn: 0, stot: 0, sfee: 0, year2: 0 };
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = E.create({ seed });
    for (let year = 1; year <= 2; year += 1) {
      const end = rounds(E, reach(E, s, 'booking'), (b) => {
        const v = E.view(b);
        // 値段は回を開いた日の相場（docs/api.md 12.12。5月は年の初めの相場。急上昇した歌手は8月・9月には高い）
        const fees = new Map(v.singers.map((q) => [q.id, q.fee]));
        for (const row of P.bookingCards(E, b)) {
          const fee = fees.get(row.singerId);
          const trait = v.singers.find((q) => q.id === row.singerId).trait;
          const total = r1(row.deposit + row.rest);
          assert.ok(row.deposit >= 0 && row.rest >= 0);
          if (year === 2) sum.year2 += 1;
          if (trait && trait.key === 'soughtAfter') {
            sum.sn += 1; sum.stot += total; sum.sfee += fee;
            assert.ok(total >= fee - EPS && total <= fee * 1.3 + EPS, `seed ${seed}：引く手あまたの合計 ${total}（相場 ${fee}）は相場より少し高く、打診の上乗せより安い`);
            continue;
          }
          sum.n += 1; sum.dep += row.deposit; sum.tot += total; sum.fee += fee;
          assert.ok(Math.abs(row.deposit - DEPOSIT_RATE * fee) <= 0.05 + 1e-6, `seed ${seed}：声がけ料 ${row.deposit}（相場 ${fee}）`);
          assert.ok(Math.abs(total - TOTAL_RATE * fee) <= 0.05 + 1e-6, `seed ${seed}：合計 ${total}（相場 ${fee}）`);
          assert.ok(total <= fee + EPS, `seed ${seed}：合計が相場より高い ${total} > ${fee}`);
          if (fee >= 0.6 - EPS) assert.ok(total < fee - EPS, `seed ${seed}：相場 ${fee} の歌手が安くならない`); // D-076 (3)：安くならないのは 0.5億円まで
        }
        // 確定で払うのは声がけ料。選んだ歌手ごとに「声がけ料」の行が deposit の額
        const picks = filled(E, b).map((q) => ({ name: nameOf(E, b, q.singerId), deposit: q.deposit, rest: q.rest }));
        for (const q of filled(E, b)) {
          const card = P.bookingCard(E, b, q.singerId);
          assert.deepEqual([q.deposit, q.rest], [card.deposit, card.rest], `seed ${seed}：札の額と枠の額が違う`);
        }
        const after = closeBooking(E, b).state;
        for (const p of picks) assert.deepEqual(linesOf(E, after, p.name).deposit.map((l) => l.value), [-p.deposit], `seed ${seed}：${p.name} の声がけ料`);
        return b;
      });
      if (year === 2) break;
      s = reach(E, end.state, 'result');
      if (E.view(s).result.verdict === 'fired') break;
      s = apply(E, s, { type: 'nextYear' }).state;
    }
  }
  assert.ok(sum.n >= 1500 && sum.sn >= 20 && sum.year2 >= 400, JSON.stringify(sum));
  const dr = sum.dep / sum.fee;
  const tr = sum.tot / sum.fee;
  const sr = sum.stot / sum.sfee;
  assert.ok(dr >= 0.27 && dr <= 0.33, `声がけ料の割合 ${dr}`);
  assert.ok(tr >= 0.87 && tr <= 0.93, `合計の割合 ${tr}`);
  assert.ok(sr > 1.0 && sr < 1.2, `引く手あまたの合計の割合 ${sr}`);
});

test('16.7 予算の残りは、発表で払う予定の残りを先に引いた数。行は「声がけ料」と「出演料の残り（発表で払う）」に分かれ、確定の前の見込み（leftAfter）と同じになる', () => {
  let checked = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    rounds(E, toBooking(E, seed), (s) => {
      const v = E.view(s);
      const picks = filled(E, s);
      const total = picks.reduce((a, p) => a + p.deposit + p.rest, 0);
      const after = closeBooking(E, s).state;
      const a = E.view(after).budget;
      assert.equal(a.left, r1(v.budget.left - total), `seed ${seed}：残りが声がけ料と残りの両方を引いた数でない`);
      assert.equal(a.left, v.booking.leftAfter, `seed ${seed}：見込みと違う`);
      for (const p of picks) {
        const l = linesOf(E, after, nameOf(E, s, p.singerId));
        assert.equal(l.deposit.length, 1);
        assert.equal(l.rest.length, 1);
        assert.equal(l.deposit[0].value, -p.deposit);
        assert.equal(l.rest[0].value, -p.rest);
        assert.ok(l.rest[0].label.includes('発表で払う'), l.rest[0].label);
        assert.equal(l.rest[0].pending, true);
        assert.ok(!l.deposit[0].pending);
        checked += 1;
      }
      return s;
    });
  }
  assert.ok(checked >= 120, `見た声がけ ${checked}`);
});

test('16.3 残りは出場歌手の発表のとき、約束の額（年の初めの相場から）で払う。年の途中で相場が上がっても高くならない。予算の残りは発表では動かない', () => {
  const x = load(noTrouble);
  let checked = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    const picks = [];
    let s = rounds(x.E, toBooking(x.E, seed), (opened) => {
      picks.push(...filled(x.E, opened).map((p) => ({ id: p.singerId, name: nameOf(x.E, opened, p.singerId), rest: p.rest })));
      return opened;
    }).state;
    // 足場：声がけのあと、声がけした歌手の相場が上がった（年の途中の急上昇は T-704。ここは相場を直接上げる）
    s = JSON.parse(JSON.stringify(s));
    for (const q of s.singers) if (picks.some((p) => p.id === q.id)) q.fee = r1(q.fee + 1);
    s = reach(x.E, s, 'announce');
    for (const p of picks) assert.equal(linesOf(x.E, s, p.name).rest[0].pending, true, `seed ${seed}：発表の前は払っていない`);
    const left = x.E.view(s).budget.left;
    const after = apply(x.E, s, { type: 'proceed' }).state;
    assert.equal(x.E.view(after).budget.left, left, `seed ${seed}：発表で残りが動いた`);
    for (const p of picks) {
      const l = linesOf(x.E, after, p.name);
      assert.equal(l.rest.length, 1);
      assert.equal(l.rest[0].value, -p.rest, `seed ${seed}：${p.name} の残りが約束の額でない`);
      assert.ok(!l.rest[0].pending && !l.rest[0].label.includes('発表で払う'), `seed ${seed}：払ったことになっていない ${l.rest[0].label}`);
      assert.equal(l.deposit.length, 1);
      assert.ok(!x.E.view(after).budget.lines.some((q) => q.label.startsWith('出演料（') && q.label.includes(p.name)), `seed ${seed}：声がけの歌手に打診の出演料も払った`);
      checked += 1;
    }
  }
  assert.ok(checked >= 120, `見た声がけ ${checked}`);
});

// 予算を細くして声がけ会議を開く：いちばんギャラの高い司会を選び、スポンサーを全部外す（どちらも遊ぶ人が選べる）
function leanBooking(seed) {
  let s = reach(E, E.create({ seed }), 'plan');
  const host = E.view(s).plan.hosts.filter((h) => h.canPick).sort((a, b) => b.cost - a.cost)[0];
  if (!host.picked) s = apply(E, s, { type: 'pickHost', host: host.id }).state;
  s = reach(E, s, 'sponsor');
  for (const o of E.view(s).sponsor.options.filter((q) => q.picked)) s = apply(E, s, { type: 'toggleSponsor', sponsor: o.id }).state;
  return reach(E, s, 'booking');
}

test('16.7 予算を超えても声がけはでき、払えない声がけをすると声がけ会議のすぐあとにケチ進行になる。払える声がけならならない。ケチ進行のあとも約束は残る', () => {
  let over = 0;
  let within = 0;
  for (let seed = 1; seed <= 120; seed += 1) {
    const dear = [];
    let t = leanBooking(seed);
    for (let n = 0; t.phase !== 'offer'; n += 1) {
      assert.ok(n < D.STEP_CAP, `seed ${seed}：打診に着かない（${t.phase}）`);
      if (t.phase !== 'booking') {
        const acts = E.actions(t);
        t = apply(E, t, t.phase === 'cut' ? acts.find((a) => a.type === 'proceed') || acts.find((a) => a.type === 'autoCut') || acts[0] : stepAction(E, t)).state;
        continue;
      }
      const s = P.pickBest(E, t, dearFirst); // 行ごとの高い組
      const here = P.pickedIds(E, s);
      dear.push(...here);
      const leftAfter = E.view(s).booking.leftAfter;
      const left0 = E.view(s).budget.left;
      assert.equal(E.actions(s)[0].type, 'proceed', `seed ${seed}：予算を超える声がけが確定できない`);
      // 1回目の proceed は回すだけ（お金は動かず、ケチ進行にならない）。2回目で閉じる
      const first = apply(E, s, { type: 'proceed' });
      let r = first;
      if (first.state.phase === 'booking') {
        assert.equal(E.view(first.state).budget.left, left0, `seed ${seed}：回しただけでお金が動いた`);
        assert.equal(E.view(first.state).booking.leftAfter, leftAfter, `seed ${seed}：回したら見込みが変わった`);
        r = apply(E, first.state, { type: 'proceed' });
      }
      t = r.state;
      if (leftAfter >= 0) {
        within += 1;
        assert.notEqual(r.state.phase, 'cut', `seed ${seed}：払えるのにケチ進行`);
        continue;
      }
      over += 1;
      assert.equal(r.state.phase, 'cut', `seed ${seed}：払えない声がけ（残り ${leftAfter}）のすぐあとがケチ進行でない（${r.state.phase}）`);
      assert.ok(byType(r.events, 'eventOpened').some((e) => e.key === 'cut'));
      const opts = E.view(r.state).cut.options;
      assert.ok(!opts.some((o) => o.kind === 'singer' && dear.some((id) => String(o.id).split(':').includes(id))), '声がけした歌手を替える削り方');
      for (let k = 0; t.phase === 'cut'; k += 1) {
        assert.ok(k < 100, 'ケチ進行から出られない');
        const acts = E.actions(t);
        t = apply(E, t, acts.find((a) => a.type === 'proceed') || acts.find((a) => a.type === 'autoCut') || acts[0]).state;
      }
      const booked = bookedOf(E, t);
      assert.ok(here.every((id) => booked.includes(id)), `seed ${seed}：ケチ進行で約束が消えた`);
    }
  }
  assert.ok(over >= 20 && within >= 5, `払えない ${over}・払える ${within}`);
});

test('16.7 ケチ進行の「安い歌手に替える」の相手（替える歌手にも替わりの歌手にも）に、声がけした歌手は出ない', () => {
  let cuts = 0;
  let pairs = 0;
  // 声がけが3回に分かれ（16.12）、打診のあとにケチ進行になる年が減ったので、下限はそのままにシードを 300 → 500 に広げた
  for (let seed = 1; seed <= 500; seed += 1) {
    // 足場：安い6組に声をかけ、残り2組は人気の高い順に上乗せで打診して、打診のあとのケチ進行を作る
    const booked = [];
    const through = rounds(E, toBooking(E, seed), (opened) => {
      const t = P.pickBest(E, opened, cheapFirst);
      booked.push(...filled(E, t).map((r) => r.singerId));
      return t;
    });
    let s = through.state;
    // 例外（16.5）：打診の前に活動自粛になった歌手・引退で来ないと言った歌手は、約束から外れる（イベントで名指し。出場者に残らない）
    const gone = byType(through.events, 'suspended').filter((e) => e.before).map((e) => e.singerId)
      .concat(byType(through.events, 'retireAnnounced').filter((e) => e.away).map((e) => e.singerId));
    for (let n = 0; !E.actions(s).some((a) => a.type === 'proceed'); n += 1) {
      assert.ok(n < 200);
      const acts = E.actions(s);
      const fee = new Map(E.view(s).singers.map((q) => [q.id, q.fee]));
      const high = acts.filter((a) => a.type === 'offer' && a.fee === 'high').sort((a, b) => fee.get(b.singerId) - fee.get(a.singerId));
      s = apply(E, s, high[0]).state;
    }
    s = apply(E, s, { type: 'proceed' }).state;
    if (s.phase !== 'cut') continue;
    cuts += 1;
    for (let n = 0; s.phase === 'cut' && E.view(s).cut.need > 0; n += 1) {
      assert.ok(n < 100);
      const opts = E.view(s).cut.options;
      for (const o of opts.filter((q) => q.kind === 'singer')) {
        pairs += 1;
        const ids = String(o.id).split(':').slice(1);
        assert.equal(ids.length, 2, o.id);
        assert.ok(!ids.some((id) => booked.includes(id)), `seed ${seed}：声がけした歌手が削り方にある ${o.label}`);
      }
      const pick = opts.find((q) => q.kind === 'singer') || opts[0];
      s = apply(E, s, { type: 'cut', id: pick.id }).state;
    }
    for (const id of booked) assert.equal(castOf(E, s).includes(id), !gone.includes(id), `seed ${seed}：ケチ進行で声がけの歌手が外れた（活動自粛を除く）`);
  }
  assert.ok(cuts >= 30 && pairs >= 50, `打診のあとのケチ進行 ${cuts}・「安い歌手に替える」${pairs}`);
});

test('16.7 声がけした歌手が降板したら、声がけ料は戻らず、残りは払わない（発表の前も後も）。画面の「手当てのあとの残り」と実際が同じ', () => {
  // 足場：降板を起きやすくする
  const x = load((c) => { c.trouble.heavy.base *= 25; c.producer.targetStart = 20; });
  const seen = { before: 0, after: 0, shrink: 0, substitute: 0 };
  for (let seed = 1; seed <= 200; seed += 1) {
    let s = toBooking(x.E, seed);
    const rnd = D.mulberry32(seed);
    for (let n = 0; s.phase !== 'result'; n += 1) {
      assert.ok(n < D.STEP_CAP, `seed ${seed}：結果に着かない`);
      let a = stepAction(x.E, s);
      if (s.phase !== 'trouble') { s = apply(x.E, s, a).state; continue; }
      const v = x.E.view(s);
      const out = v.singers.find((q) => q.id === v.trouble.singerId);
      const acts = x.E.actions(s);
      a = acts[Math.floor(rnd() * acts.length)];
      if (!out.booked) { s = apply(x.E, s, a).state; continue; }
      const l0 = linesOf(x.E, s, out.name);
      assert.equal(l0.deposit.length, 1);
      assert.equal(l0.rest.length, 1);
      const paid = !l0.rest[0].pending;
      const predicted = a.type === 'substitute' ? v.trouble.candidates.find((c) => c.singerId === a.singerId).leftAfter : null;
      const r = apply(x.E, s, a);
      const l1 = linesOf(x.E, r.state, out.name);
      assert.deepEqual(plain(l1.deposit), plain(l0.deposit), `seed ${seed}：声がけ料の行が変わった`);
      assert.equal(l1.rest.length, 0, `seed ${seed}：降板した歌手の残りを払っている（${paid ? '発表のあと' : '発表の前'}）`);
      const leftNow = x.E.view(r.state).budget.left;
      if (a.type === 'substitute') assert.equal(leftNow, predicted, `seed ${seed}：代役の見込みと違う`);
      else assert.equal(leftNow, r1(v.budget.left - l0.rest[0].value), `seed ${seed}：残りの分が戻っていない`);
      assert.ok(!bookedOf(x.E, r.state).includes(out.id), '約束が残っている');
      seen[paid ? 'after' : 'before'] += 1;
      seen[a.type === 'substitute' ? 'substitute' : 'shrink'] += 1;
      s = r.state;
    }
    // その年の終わりまで、払っていない残りが残らない
    assert.ok(!x.E.view(s).budget.lines.some((l) => l.pending), `seed ${seed}：取り分けた行が残った`);
  }
  assert.ok(seen.before >= 5 && seen.after >= 5 && seen.shrink >= 5 && seen.substitute >= 5, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// 16.2 おすすめ・イベント枠
// ---------------------------------------------------------------------------

test('D-075 おすすめは balanced の AI の声がけと別の決まり：6つの枠が全部同じになる1年目は seed 1〜100 の半分以下', () => {
  let same = 0;
  for (let seed = 1; seed <= 100; seed += 1) {
    // 同じ乱数の列で、おすすめのままと balanced の AI のままを、打診まで歩く（出演交渉は3回）
    const rec = {};
    rounds(E, toBooking(E, seed), (opened) => {
      for (const q of filled(E, opened)) rec[q.key] = q.singerId;
      return opened;
    });
    let t = toBooking(E, seed);
    for (let n = 0; t.phase !== 'offer'; n += 1) {
      assert.ok(n < D.STEP_CAP);
      t = apply(E, t, t.phase === 'booking' ? Dopa.sim.decide(t, 'balanced') : E.actions(t)[0]).state;
    }
    const ai = Object.fromEntries(E.view(t).singers.filter((q) => q.booked).map((q) => [q.booked, q.id]));
    if (Dopa.config.booking.slots.every((q) => (rec[q.key] || null) === (ai[q.key] || null))) same += 1;
  }
  assert.ok(same <= 50, `おすすめと同じ年 ${same}/100`);
});

test('16.2・16.12 今年の流行りに合う歌手がイベント枠（6番目）で歌うと本番での効き目が大きい（声がけしていなくても）。合わない歌手、ほかの位置は変わらない', () => {
  // 足場：同じエンジンで、イベント枠の効き目（config.booking.feature）だけを消した写しと、同じ操作で比べる。効き目の相手は、16.12・D-094 (f4) で
  // 企画の相手から今年の流行りに替わった
  const on = load(noTrouble);
  const off = load((c) => { noTrouble(c); c.booking.feature = {}; });
  const seen = { fit: 0, other: 0, better: 0, gradeUp: 0, sumOn: 0, sumOff: 0, booked: 0 };
  const play = (seed, wantFit, book) => {
    const booked = [];
    let s = rounds(on.E, toBooking(on.E, seed), (opened) => {
      const t = book ? opened : P.clearPicks(on.E, opened);
      booked.push(...P.pickedIds(on.E, t));
      return t;
    }).state;
    s = reach(on.E, s, 'order');
    const v = on.E.view(s);
    const trend = plain(v.trend);
    assert.ok(trend, `seed ${seed}：今年の流行りがない`);
    const fit = (id) => PL.fitsTrend(on.Dopa, trend, v.singers.find((q) => q.id === id));
    const ids = v.order.slots.map((q) => q.singerId);
    const at = ids.findIndex((id) => fit(id) === wantFit);
    if (at < 0) return;
    if (at !== FEATURE_AT) s = apply(on.E, s, { type: 'swap', a: Math.min(at, FEATURE_AT), b: Math.max(at, FEATURE_AT) }).state;
    s = reach(on.E, s, 'show');
    const singerId = on.E.view(s).show.slots ? on.E.view(s).show.slots[FEATURE_AT].singerId : ids[at];
    let a = s;
    let b = JSON.parse(JSON.stringify(s));
    const ra = [];
    const rb = [];
    for (let n = 0; a.phase === 'show' && on.E.actions(a).some((q) => q.type === 'perform'); n += 1) {
      assert.ok(n < 20);
      const x = apply(on.E, a, { type: 'perform' });
      const y = apply(off.E, b, { type: 'perform' });
      ra.push(...byType(x.events, 'performed'));
      rb.push(...byType(y.events, 'performed'));
      a = x.state;
      b = y.state;
    }
    assert.equal(ra.length, CAST);
    assert.equal(rb.length, CAST);
    assert.equal(ra[FEATURE_AT].singerId, singerId);
    // イベント枠より前の組は同じ
    assert.deepEqual(plain(ra.slice(0, FEATURE_AT)), plain(rb.slice(0, FEATURE_AT)), `seed ${seed}：ほかの位置が変わった`);
    const p = ra[FEATURE_AT];
    const q = rb[FEATURE_AT];
    if (!wantFit) {
      seen.other += 1;
      assert.deepEqual(plain(p), plain(q), `seed ${seed}：流行りに合わない歌手に効いた`);
      return;
    }
    seen.fit += 1;
    if (book && booked.includes(singerId)) seen.booked += 1;
    // その組の時間の視聴率（分ごとの点の平均）
    const mean = (e) => e.curve.reduce((m, z) => m + z.us, 0) / e.curve.length;
    assert.ok(mean(p) >= mean(q) - EPS, `seed ${seed}：流行りに合う歌手が下がった ${mean(q)}→${mean(p)}`);
    seen.sumOn += mean(p);
    seen.sumOff += mean(q);
    if (mean(p) > mean(q) + EPS) seen.better += 1;
    if (p.grade !== q.grade) seen.gradeUp += 1;
  };
  for (let seed = 1; seed <= 90; seed += 1) {
    play(seed, true, false);
    play(seed, false, false);
    play(seed, true, true);
  }
  assert.ok(seen.fit >= 60 && seen.other >= 30, JSON.stringify(seen));
  assert.ok(seen.better >= seen.fit * 0.9 && seen.sumOn / seen.fit - seen.sumOff / seen.fit >= 0.5, `効き目が大きくない ${JSON.stringify(seen)}`);
  assert.ok(seen.gradeUp >= 1, `出来がよくなる回がない ${JSON.stringify(seen)}`);
});

// ---------------------------------------------------------------------------
// 16.7 古い保存
// ---------------------------------------------------------------------------

test('16.7 古い保存はそのまま続けられ、声がけのない年は作らない：声がけのキーがない年の始めの保存から続けて、その年に声がけ会議が開き、結果まで行ける', () => {
  let resumed = 0;
  for (let seed = 1; seed <= 8; seed += 1) {
    let s = E.create({ seed });
    for (let year = 1; year <= 2; year += 1) {
      const run = plain(Dopa.save.toRun(s));
      delete run.bookings;
      delete run.booking;
      const back = Dopa.save.resume(run);
      assert.ok(back, `seed ${seed}・${year}年目：読めない`);
      assert.deepEqual(plain(back), plain(s), '足したキーは年の始めの値で埋まる');
      const opened = [];
      const end = reach(E, back, 'result', (b, a, r) => opened.push(...byType(r.events, 'eventOpened').map(D.keyOf)));
      for (const k of ['booking', 'summer', 'trend']) assert.equal(opened.filter((q) => q === k).length, 1, `seed ${seed}・${year}年目：出演交渉（${k}）が開かない`);
      resumed += 1;
      if (E.view(end).result.verdict === 'fired') break;
      s = apply(E, end, { type: 'nextYear' }).state;
    }
  }
  assert.ok(resumed >= 8, `続けた数 ${resumed}`);
});
