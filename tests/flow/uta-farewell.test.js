'use strict';
// 企画書16.5・16.7（引退宣言・ラストステージ。D-073・D-074 (b9)・D-075 H5・D-082）から書いたテスト（持ち主：qa。M7 の回439。「T-706 の完了条件」10）。
//
// 期待値は企画書の文と PO の決定から決めた。実装の出力は写していない（数は「95% 前後」「半分ほど」「6月〜打診の前」「大トリ＝8番目」）。
// config を読むのは足場（起きる回数を変える・ほかのできごとを止める）と、視聴率の上の端だけで、そこに注を付けた。
// 「上乗せ」の確かめは、同じ state の写しから引退宣言・今年の話題の記録だけを消し、同じ乱数で本番を回して比べる。
// 読むのは view と actions と events。state を書き換えるのは、この「記録を消した写し」と、足場の注を付けたところだけ。
//
// ここで見ていないもの：企画書16.7「引退が近い歌手は、年の途中で宣言の前にうわさとして履歴に出る」の「履歴の行」。
// うわさは view の farewellHint（声がけ会議の札）にだけ出て、履歴には流れない（回439 の報告。PO の判断待ち）。
// 回506a（企画書16.8）：声をかけられるのは候補の札の歌手だけ、打診で頼めるのも打診の札の歌手だけになった。

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./uta-m7-driver.js');
const P = require('./uta-pick-driver.js');

const { D, plain, r1, EPS, byType, clone, load, scaffold, apply, stepAction, reach, isRejected } = M;

const JUNE1 = D.dayIndexOf(6, 1); // D-082 (1)：宣言は6月1日から
const BEFORE_OFFER = D.dayIndexOf(10, 9); // D-082 (1)：打診の前の日まで。打診は10月10日（企画書16.12・D-094 (f6)。前は9月5日で、9月4日まで）

// ---------------------------------------------------------------------------
// 16.5 宣言の時期・知らせ・だれが宣言するか
// ---------------------------------------------------------------------------

// 何年も遊んで、年ごとに「年の始めの顔ぶれ」と「宣言」を集める
let history = null;
function getHistory() {
  if (history) return history;
  const x = load(scaffold.keepGoing);
  const years = [];
  for (let seed = 1; seed <= 250; seed += 1) {
    let s = x.E.create({ seed });
    for (let year = 1; s && year <= 4; year += 1) {
      const start = x.E.view(s).singers;
      const Y = { seed, year, start: new Map(start.map((q) => [q.id, { tier: q.tier, hint: q.farewellHint, name: q.name }])), announced: [], sung: new Map() };
      assert.equal(start.filter((q) => q.retiring || q.lastStage || q.retireAway).length, 0, `seed ${seed}・${year}年目：年の始めに引退の印が残っている`);
      s = M.nextYear(x.E, s, (before, a, r) => {
        for (const e of byType(r.events, 'retireAnnounced')) {
          const v = x.E.view(r.state);
          Y.announced.push({
            id: e.singerId,
            day: e.day,
            offerDone: r.state.done.includes('offer'),
            stopped: r.events.some((q) => q.type === 'eventOpened' && /retire|farewell/.test(q.key)),
            alerts: plain(byType(r.events, 'fed').flatMap((f) => f.items).filter((i) => i.alert)),
            retiring: v.singers.find((q) => q.id === e.singerId).retiring,
          });
        }
        for (const e of byType(r.events, 'performed')) Y.sung.set(e.singerId, e);
      });
      if (s) Y.next = new Set(x.E.view(s).singers.map((q) => q.id));
      years.push(Y);
    }
  }
  history = years;
  return years;
}

test('16.5・16.7・D-082 引退宣言は年の途中（6月1日〜打診の前の日）に、止めない知らせ（目立つ履歴の行）で流れる。宣言するのはうわさの立った歌手だけで、1年目はない', () => {
  let n = 0;
  for (const Y of getHistory()) {
    const ids = Y.announced.map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length, `seed ${Y.seed}・${Y.year}年目：同じ歌手が2回宣言した`);
    for (const a of Y.announced) {
      const who = Y.start.get(a.id);
      const where = `seed ${Y.seed}・${Y.year}年目 ${who && who.name}`;
      assert.ok(who && who.hint, `${where}：うわさのない歌手が宣言した`);
      assert.ok(a.day >= JUNE1 && a.day <= BEFORE_OFFER, `${where}：宣言の日 ${a.day}`);
      assert.ok(!a.offerDone, `${where}：打診のあとに宣言した`);
      assert.ok(!a.stopped, `${where}：宣言で画面が止まった`);
      assert.ok(a.alerts.some((i) => i.text.includes(who.name) && i.text.includes('引退')), `${where}：目立つ履歴の行がない`);
      assert.equal(a.retiring, true, `${where}：view の引退の印がない`);
      n += 1;
    }
    assert.ok(Y.year > 1 || !Y.announced.length, `seed ${Y.seed}：1年目に宣言した`);
  }
  assert.ok(n >= 150, `宣言 ${n}`);
});

test('16.5・16.7 宣言した歌手も、宣言しなかったうわさの歌手も、次の年の顔ぶれにはいない。うわさの歌手のうち年の途中に宣言するのは半分ほど', () => {
  let hinted = 0;
  let announced = 0;
  let gone = 0;
  for (const Y of getHistory()) {
    if (!Y.next) continue;
    const said = new Set(Y.announced.map((a) => a.id));
    for (const [id, q] of Y.start) {
      if (!q.hint) continue;
      hinted += 1;
      if (said.has(id)) announced += 1;
      assert.ok(!Y.next.has(id), `seed ${Y.seed}・${Y.year}年目：${q.name}（${said.has(id) ? '宣言した' : 'うわさだけ'}）が翌年もいる`);
      gone += 1;
    }
  }
  assert.ok(hinted >= 300, `うわさ ${hinted}・引退 ${gone}`);
  assert.ok(announced / hinted > 0.4 && announced / hinted < 0.6, `宣言した割合 ${(announced / hinted).toFixed(3)}（${announced}/${hinted}）`);
});

test('16.5 大御所ほど起きやすい：その年に宣言する割合は、大御所 ＞ 常連 ＞ 初出場', () => {
  const by = {};
  for (const Y of getHistory()) {
    if (Y.year === 1) continue;
    const said = new Set(Y.announced.map((a) => a.id));
    for (const [id, q] of Y.start) {
      const c = by[q.tier] || (by[q.tier] = { n: 0, said: 0 });
      c.n += 1;
      if (said.has(id)) c.said += 1;
    }
  }
  const rate = (k) => by[k].said / by[k].n;
  assert.ok(['veteran', 'regular', 'rookie'].every((k) => by[k] && by[k].n >= 500), JSON.stringify(by));
  assert.ok(rate('veteran') > rate('regular') * 1.3 && rate('regular') > rate('rookie') * 1.3, `大御所 ${rate('veteran')}・常連 ${rate('regular')}・初出場 ${rate('rookie')}`);
});

// ---------------------------------------------------------------------------
// 16.5・16.7 声がけしていれば：ほぼ確実にラストステージ。来ないときは声がけ料を戻す
// ---------------------------------------------------------------------------

test('16.5・16.7 声がけしていれば95%前後でラストステージ。約束と予算はそのまま。来ないとき（約5%）は声がけから外れ、声がけ料も残りも戻り、約束を破ったことにならず、枠は打診で埋まる', () => {
  // 足場：うわさの歌手がみな宣言する（回数を増やす）。ほかのできごとを止めて、予算の動きを宣言の分だけにする
  const x = load(scaffold.quiet, scaffold.keepGoing, scaffold.allAnnounce);
  let comes = 0;
  let away = 0;
  let filledAfterAway = 0;
  // 出演交渉が3回になり（16.12）、5月より後に宣言した声がけなしの歌手は8月・9月の札に出ないので、同じ下限（500）に届くようにシードを 500 → 600 に広げた
  for (let seed = 1; seed <= 600; seed += 1) {
    let s = M.yearStart(x.E, seed, 2);
    if (!s) continue;
    s = reach(x.E, s, 'booking');
    s = M.bookHinted(x.E, s, seed);
    // T-740（企画書16.12）：声がけは5月・8月・9月の3回。閉じるたびに（bookingClosed の picks を）声がけの歌手に足して、3回の誰の宣言も見る
    const booked = [];
    const first = apply(x.E, s, { type: 'proceed' });
    s = first.state;
    for (const e of byType(first.events, 'bookingClosed')) booked.push(...e.picks.map((p) => p.singerId));
    const gone = [];
    const stay = [];
    for (let n = 0; s.phase !== 'offer'; n += 1) {
      assert.ok(n < D.STEP_CAP);
      // 8月・9月の回でも、札にいるうわさの歌手に声をかける
      if (s.phase === 'booking' && s.booking.stage === 'pick') s = M.bookHinted(x.E, s, seed);
      const r = apply(x.E, s, stepAction(x.E, s));
      for (const e of byType(r.events, 'bookingClosed')) booked.push(...e.picks.map((p) => p.singerId));
      const said = byType(r.events, 'retireAnnounced').filter((e) => booked.includes(e.singerId));
      if (said.length) {
        let back = 0;
        for (const e of said) {
          const q = M.singerOf(x.E, r.state, e.singerId);
          const before = M.linesOf(x.E, s, q.name);
          const after = M.linesOf(x.E, r.state, q.name);
          if (q.retireAway) {
            away += 1;
            gone.push(q.id);
            assert.equal(before.length, 2, `seed ${seed}：声がけ料と残りの行`);
            assert.deepEqual(after, [], `seed ${seed}：来ない歌手の行が残った ${JSON.stringify(after)}`);
            back += -before.reduce((a, l) => a + l.value, 0);
            assert.equal(q.booked, null, `seed ${seed}：来ないのに声がけが残った`);
            assert.equal(q.lastStage, false);
          } else {
            comes += 1;
            stay.push(q.id);
            assert.deepEqual(after, before, `seed ${seed}：来る歌手の約束の行が変わった`);
            assert.ok(q.booked && q.lastStage && q.retiring, `seed ${seed}：声がけしていた歌手がラストステージでない`);
          }
        }
        assert.equal(x.E.view(r.state).budget.left, r1(x.E.view(s).budget.left + back), `seed ${seed}：戻る額`);
      }
      s = r.state;
    }
    if (!gone.length && !stay.length) continue;
    for (const id of gone) {
      // 16.8：打診の札にないか、「断られた」の札（頼めない）
      const card = P.offerCard(x.E, s, id);
      if (card) {
        assert.equal(card.state, 'declined', `seed ${seed}：ほかの場に決まった歌手の札`);
        assert.equal(card.farewellStage, null);
      }
      for (const a of [{ type: 'offer', singerId: id, fee: 'high' }, { type: 'offer', singerId: id, fee: 'farewell' }, { type: 'offerFarewellStage', singerId: id }]) {
        assert.ok(isRejected(x.E.apply(s, a)), `seed ${seed}：来ないと言った歌手に ${a.type} が通った`);
      }
    }
    for (const id of stay) assert.ok(M.castOf(x.E, s).includes(id), `seed ${seed}：打診なしで出場者にいない`);
    const full = x.E.actions(s).some((a) => a.type === 'autoOffer') ? apply(x.E, s, { type: 'autoOffer' }).state : s;
    assert.equal(M.castOf(x.E, full).length, 8, `seed ${seed}：打診で8組そろわない`);
    if (gone.length) filledAfterAway += 1;
    const sung = new Set();
    const end = reach(x.E, full, 'result', (b, a, r) => byType(r.events, 'performed').forEach((e) => sung.add(e.singerId)));
    for (const id of stay) assert.ok(sung.has(id), `seed ${seed}：ラストステージの歌手が歌わなかった`);
    for (const id of gone) assert.ok(!sung.has(id), `seed ${seed}：来ないと言った歌手が歌った`);
    const lines = plain(x.E.view(end).budget.lines);
    assert.equal(M.starting(lines, '違約金').length + M.starting(lines, '調整費').length, 0, `seed ${seed}：約束を破った扱い`);
  }
  const rate = comes / (comes + away);
  assert.ok(comes + away >= 500 && away >= 10 && filledAfterAway >= 10, `声がけ済みの宣言 ${comes + away}・来ない ${away}・埋め直し ${filledAfterAway}`);
  assert.ok(rate > 0.92 && rate < 0.98, `ラストステージにした割合 ${rate.toFixed(3)}`);
});

// ---------------------------------------------------------------------------
// 16.5 ラストステージの視聴率
// ---------------------------------------------------------------------------

function performAll(Eng, state) {
  let s = state;
  const out = [];
  for (let n = 0; s.phase === 'show' && Eng.actions(s).some((a) => a.type === 'perform'); n += 1) {
    assert.ok(n < 20);
    const r = apply(Eng, s, { type: 'perform' });
    out.push(...byType(r.events, 'performed'));
    s = r.state;
  }
  return out;
}

test('16.5 ラストステージは、本番でその歌手の時間の視聴率が大きく上がる（トリ・大トリならなおさら）。出来とほかの歌手の時間は変わらず、view の lastStageBoost・surgedBoost は実際に上がる分と同じ', (t) => {
  // 足場：宣言と急上昇を増やす。ラストステージの歌手を曲順のいろいろな位置に置いて比べる
  const x = load(scaffold.quiet, scaffold.keepGoing, scaffold.allAnnounce, scaffold.alwaysComes, scaffold.manySurges);
  const top = x.Dopa.config.show.clamp[1]; // 足場：視聴率の上の端（これに当たった分は、上乗せの数より小さく上がる）
  const boosts = { closing: [], other: [] };
  let points = 0;
  let clamped = 0;
  let both = 0;
  let shortfall = 0;
  let comparedShown = 0;
  for (let seed = 1; seed <= 150; seed += 1) {
    let s = M.yearStart(x.E, seed, 2);
    if (!s) continue;
    s = reach(x.E, s, 'booking');
    s = M.bookHinted(x.E, s, seed);
    s = apply(x.E, s, { type: 'proceed' }).state;
    s = reach(x.E, s, 'order');
    const who = x.E.view(s).singers.filter((q) => q.lastStage).map((q) => q.id);
    if (!who.length) continue;
    // 1人目を seed で決めた位置へ（機嫌が下がっても、比べる写し同士は同じ）
    const at = x.E.view(s).order.slots.findIndex((q) => q.singerId === who[0]);
    const to = seed % x.E.view(s).order.slots.length;
    if (at !== to) s = apply(x.E, s, { type: 'swap', a: Math.min(at, to), b: Math.max(at, to) }).state;
    const shown = new Map(x.E.view(s).order.slots.map((q) => [q.singerId, q]));
    s = apply(x.E, s, { type: 'proceed' }).state;
    s = reach(x.E, s, 'show');
    const live = x.E.view(s).show.slots;
    const sameCast = live.every((q) => shown.has(q.singerId)) && live.length === shown.size;
    const noLast = clone(s);
    noLast.retiring = [];
    const bare = clone(noLast);
    bare.surged = [];
    const full = performAll(x.E, s);
    const b = performAll(x.E, noLast);
    const c = performAll(x.E, bare);
    assert.equal(full.length, c.length);
    for (let i = 0; i < full.length; i += 1) {
      const e = full[i];
      assert.deepEqual([e.singerId, e.grade, e.score], [b[i].singerId, b[i].grade, b[i].score], `seed ${seed}：ラストステージで出来が変わった`);
      assert.deepEqual([e.singerId, e.grade, e.score], [c[i].singerId, c[i].grade, c[i].score]);
      const slot = live[i];
      assert.equal(e.lastStage, who.includes(e.singerId), `seed ${seed}：performed の印`);
      assert.equal(slot.lastStage, e.lastStage);
      assert.ok(Math.abs(e.lastStageBoost - slot.lastStageBoost) < EPS && Math.abs(e.surgedBoost - slot.surgedBoost) < EPS, `seed ${seed}：本番の行と performed の数が違う`);
      // 曲順の画面の数との比べは、そのあと出場者が同じ回だけ（調整費でケチ進行になって歌手が替わると、世代の取りこぼしの係数が変わる）
      if (sameCast) {
        comparedShown += 1;
        assert.ok(Math.abs(shown.get(e.singerId).lastStageBoost - e.lastStageBoost) < EPS, `seed ${seed}：曲順の見込みと本番のラストステージの数が違う`);
        // 曲順の確定のあと（12月）に急上昇した歌手は、曲順の画面では今年の話題でなかった（D-080 (3)）
        if (shown.get(e.singerId).surgedBoost > 0) assert.ok(Math.abs(shown.get(e.singerId).surgedBoost - e.surgedBoost) < EPS, `seed ${seed}：曲順の見込みと本番の今年の話題の数が違う`);
      }
      if (!e.lastStage) assert.equal(e.lastStageBoost, 0);
      else {
        boosts[i >= full.length - 2 ? 'closing' : 'other'].push(e.lastStageBoost / Math.max(x.Dopa.show.shortfallFactor(s), 0.01));
        assert.ok(e.lastStageBoost >= 1, `seed ${seed}：上がりが小さい ${e.lastStageBoost}`);
        if (e.surged) both += 1;
        if (x.Dopa.show.shortfallFactor(s) < 1 - 1e-6) shortfall += 1;
      }
      for (let j = 0; j < e.curve.length; j += 1) {
        const p = e.curve[j];
        const onlyLast = p.us - b[i].curve[j].us;
        const all = p.us - c[i].curve[j].us;
        if (!e.lastStage && !e.surged) assert.ok(Math.abs(all) < EPS, `seed ${seed}：ほかの歌手の時間が変わった ${all}`);
        if (!e.lastStage) { assert.ok(Math.abs(onlyLast) < EPS); if (!e.surged) continue; }
        points += 1;
        if (p.us >= top - 0.05) { clamped += 1; continue; }
        // 曲線は 0.1% に丸めてあるので、差は 0.1 まで
        assert.ok(Math.abs(all - (e.surgedBoost + e.lastStageBoost)) <= 0.1 + 1e-6, `seed ${seed} ${i + 1}組目：実際の上がり ${all.toFixed(2)}、view ${e.surgedBoost} ＋ ${e.lastStageBoost}`);
        if (e.lastStage) assert.ok(Math.abs(onlyLast - e.lastStageBoost) <= 0.1 + 1e-6, `seed ${seed} ${i + 1}組目：ラストステージの分 ${onlyLast.toFixed(2)}、view ${e.lastStageBoost}`);
      }
    }
  }
  t.diagnostic(`上乗せの比べ：曲線の点 ${points}、上の端（${top}%）で除いた ${clamped}（${((100 * clamped) / points).toFixed(2)}%）。今年の話題と重なった ${both}・世代の取りこぼしがある年 ${shortfall}`);
  // 上の端は T-721 で 55 → 95（大トリ一本勝負の大穴が切れないように。docs/api.md 12.10）。下げると比べられない点が増えるので、前の値より低くないことを見る
  assert.ok(top >= 55, `視聴率の上の端 ${top}`);
  assert.ok(comparedShown >= 200, `曲順の画面の数と比べた出番 ${comparedShown}`);
  assert.ok(boosts.closing.length >= 20 && boosts.other.length >= 40 && both >= 5 && shortfall >= 5, `トリ・大トリ ${boosts.closing.length}・ほか ${boosts.other.length}・重なり ${both}・取りこぼし ${shortfall}`);
  assert.ok(Math.min(...boosts.closing) > Math.max(...boosts.other) + 0.5, `トリ・大トリの上乗せ ${Math.min(...boosts.closing)} が、ほか ${Math.max(...boosts.other)} より大きくない`);
  assert.ok(clamped / points < 0.2, `上の端で比べられない点が多い ${clamped}/${points}`);
});

// ---------------------------------------------------------------------------
// 16.5・16.7 声がけしていなければ：打診はかなり難しい・特別な上乗せ・無理な演出・大トリのしわ寄せ
// ---------------------------------------------------------------------------

// 声がけしていない引退の歌手がいる打診の画面を、seed の順に返す（足場：うわさがみな宣言・声がけから外す・ほかのできごとを止める）
function farewellOffers(x, seeds, fn) {
  let n = 0;
  for (let seed = 1; seed <= seeds; seed += 1) {
    let s = M.yearStart(x.E, seed, 2);
    if (!s) continue;
    s = reach(x.E, s, 'booking');
    s = M.unbookHinted(x.E, s);
    s = apply(x.E, s, { type: 'proceed' }).state;
    s = reach(x.E, s, 'offer');
    const v = x.E.view(s);
    const rows = P.offerCards(x.E, s).filter((r) => ['free', 'held'].includes(r.state) && v.singers.find((q) => q.id === r.singerId).retiring);
    if (!rows.length || !x.E.actions(s).some((a) => a.type === 'autoOffer')) continue;
    n += 1;
    fn(seed, s, v, rows);
  }
  return n;
}

const farewellX = () => load(scaffold.quiet, scaffold.keepGoing, scaffold.allAnnounce);

test('16.5 声がけしていない引退の歌手は、ふつうの打診では受けてもらいにくい。ギャラを大きく上乗せする（特別な上乗せ）と受けやすくなる。どちらも引退の歌手にだけ出る', (t) => {
  const x = farewellX();
  const got = { std: [], high: [], special: [], base: [], acceptStd: 0, acceptSpecial: 0 };
  farewellOffers(x, 250, (seed, s, v, rows) => {
    const acts = x.E.actions(s);
    const retiring = new Set(rows.map((r) => r.singerId));
    for (const r of P.offerCards(x.E, s)) {
      if (retiring.has(r.singerId)) continue;
      assert.equal(r.refusal.farewell, undefined, `seed ${seed}：引退でない歌手に特別な上乗せ`);
      assert.equal(r.farewellStage, null, `seed ${seed}：引退でない歌手に無理な演出`);
      assert.ok(!acts.some((a) => a.singerId === r.singerId && (a.fee === 'farewell' || a.type === 'offerFarewellStage')));
    }
    for (const r of rows) {
      assert.ok(acts.some((a) => a.type === 'offer' && a.singerId === r.singerId && a.fee === 'farewell'), `seed ${seed}：特別な上乗せの操作がない`);
      const calm = clone(s);
      calm.retiring = calm.retiring.filter((q) => q.singerId !== r.singerId);
      const plainRow = P.offerCard(x.E, calm, r.singerId);
      const { standard, high, farewell } = r.refusal;
      assert.ok(standard.p >= plainRow.refusal.standard.p - EPS, `seed ${seed}：引退の歌手のほうが断りにくい`);
      assert.ok(standard.reasons.some((q) => q.text.includes('引退') && q.delta > 0), `seed ${seed}：理由の行がない`);
      assert.ok(farewell.amount >= standard.amount * 1.5 - EPS && farewell.amount > high.amount, `seed ${seed}：大きな上乗せでない ${farewell.amount}（相場 ${standard.amount}）`);
      assert.ok(farewell.p <= high.p + EPS, `seed ${seed}：特別な上乗せのほうが断られる`);
      got.std.push(standard.p);
      got.base.push(plainRow.refusal.standard.p);
      got.high.push(high.p);
      got.special.push(farewell.p);
      // 同じ state（同じ乱数）で、相場どおりと特別な上乗せを頼んだ返事
      const a = apply(x.E, s, { type: 'offer', singerId: r.singerId, fee: 'standard' });
      const b = apply(x.E, s, { type: 'offer', singerId: r.singerId, fee: 'farewell' });
      const yes = (q) => byType(q.events, 'offered')[0].answer === 'accept';
      assert.ok(!yes(a) || yes(b), `seed ${seed}：相場どおりは受けるのに、特別な上乗せは受けない`);
      if (yes(a)) got.acceptStd += 1;
      if (yes(b)) {
        got.acceptSpecial += 1;
        const q = M.singerOf(x.E, b.state, r.singerId);
        assert.ok(q.cast && q.lastStage, `seed ${seed}：受けたのにラストステージでない`);
        assert.equal(x.E.view(b.state).budget.left, farewell.leftAfter, `seed ${seed}：頼む前に見えた残りと違う`);
        assert.deepEqual(M.starting(M.linesOf(x.E, b.state, q.name), '出演料').map((l) => l.value), [-farewell.amount]);
      }
    }
  });
  const mean = (l) => l.reduce((a, b) => a + b, 0) / l.length;
  t.diagnostic(`声がけなしの引退の歌手 ${got.std.length}：断られる割合 引退でなければ ${mean(got.base).toFixed(2)}／相場 ${mean(got.std).toFixed(2)}／上乗せ ${mean(got.high).toFixed(2)}／特別な上乗せ ${mean(got.special).toFixed(2)}。同じ乱数で受けた数 相場 ${got.acceptStd}・特別 ${got.acceptSpecial}`);
  assert.ok(got.std.length >= 150, `見た歌手 ${got.std.length}`);
  assert.ok(mean(got.std) >= 0.6 && mean(got.high) >= 0.5, '引退の歌手が、かなり難しいと言える割合でない');
  assert.ok(mean(got.std) >= mean(got.base) + 0.4, '引退でないときとの差が小さい');
  assert.ok(mean(got.special) <= 0.35 && got.acceptSpecial >= got.acceptStd * 2, '特別な上乗せで受けやすくならない');
});

test('16.5 無理な演出は必ず承諾：返事の抽選をせず（乱数が進まない）、ギャラと演出の代金が引かれて、頼む前に見えた残りになる。受けた歌手はラストステージ', () => {
  const x = farewellX();
  let n = 0;
  let over = 0;
  farewellOffers(x, 250, (seed, s, v, rows) => {
    for (const r of rows) {
      const want = r.farewellStage;
      assert.ok(want && want.cost > 0 && want.fee === r.refusal.standard.amount, `seed ${seed}：無理な演出の見込み ${JSON.stringify(want)}`);
      // ＋0 は、残りがちょうど 0 のときに数え直した値が -0 になるのをそろえるだけ
      assert.equal(want.leftAfter, r1(v.budget.left - want.fee - want.cost) + 0, `seed ${seed}：残りの見込み`);
      assert.equal(want.over, want.leftAfter < 0);
      const got = apply(x.E, s, { type: 'offerFarewellStage', singerId: r.singerId });
      assert.equal(got.state.rng, s.rng, `seed ${seed}：返事の抽選をした`);
      assert.equal(byType(got.events, 'offered')[0].answer, 'accept');
      const q = M.singerOf(x.E, got.state, r.singerId);
      assert.ok(q.cast && q.lastStage, `seed ${seed}：受けたのにラストステージでない`);
      assert.equal(x.E.view(got.state).budget.left, want.leftAfter, `seed ${seed}：引かれた額`);
      const lines = M.linesOf(x.E, got.state, q.name);
      assert.deepEqual(M.starting(lines, '出演料').map((l) => l.value), [-want.fee]);
      assert.deepEqual(M.starting(lines, '特別な').map((l) => l.value), [-want.cost], `seed ${seed}：演出の代金の行 ${JSON.stringify(lines)}`);
      if (want.over) over += 1;
      n += 1;
    }
  });
  assert.ok(n >= 150, `頼んだ ${n}・残りが足りない ${over}`);
});

test('16.5・16.7 大トリのしわ寄せ：受けてもらった引退の歌手は大トリを求め、大トリの声がけの歌手は動いて調整費と機嫌の下がりが出る（頼む前に見えた額と同じ）。曲順で元に戻せば0', () => {
  const x = farewellX();
  let moved = 0;
  let empty = 0;
  let back = 0;
  let dropped = 0; // 大トリを指名していた会社が降りる場面
  farewellOffers(x, 300, (seed, s, v, rows) => {
    const r = rows[seed % rows.length];
    const special = seed % 2 === 0;
    let got = apply(x.E, s, special ? { type: 'offer', singerId: r.singerId, fee: 'farewell' } : { type: 'offerFarewellStage', singerId: r.singerId });
    if (byType(got.events, 'offered')[0].answer !== 'accept') return;
    const ootori = v.singers.find((q) => q.booked === 'ootori');
    if (ootori) assert.equal(r.displaces && r.displaces.singerId, ootori.id, `seed ${seed}：頼む前の見込みの相手`);
    else assert.equal(r.displaces, null, `seed ${seed}：大トリに声がけがないのに見込みが出た`);
    let t = got.state;
    if (x.E.actions(t).some((a) => a.type === 'autoOffer')) t = apply(x.E, t, { type: 'autoOffer' }).state;
    t = reach(x.E, t, 'order');
    const order = x.E.view(t).order;
    // 大トリは最後の1組（2節。降板で7組になった年は7番目）
    assert.equal(order.slots[order.slots.length - 1].singerId, r.singerId, `seed ${seed}：引退の歌手が大トリでない`);
    assert.deepEqual(plain(order.adjust.map((q) => q.singerId)), ootori ? [ootori.id] : [], `seed ${seed}：曲順の調整`);
    if (!ootori) { empty += 1; assert.equal(order.adjustCost, 0); return; }
    moved += 1;
    const adj = order.adjust[0];
    assert.equal(adj.cost, r.displaces.cost, `seed ${seed}：調整費が頼む前に見えた額と違う`);
    assert.ok(adj.cost > 0 && adj.mood < 0);
    assert.equal(order.leftAfterAdjust, r1(x.E.view(t).budget.left - adj.cost));
    // 15.6・D-074 (b4)・docs/api.md 12.3：確定の前に撤退の見込みが見える。企画書16.12・D-094 (f2) で大トリの指名（ミナト飲料）はなくなり、指名は枠を
    // 問わない1社だけになったので、大トリを譲っても降りる会社はない（前の期待：大トリを指名していた会社が降りる場面が1回以上）
    const owed = [];
    assert.ok(x.E.view(t).policy.binds.every((q) => q.key !== 'nominate' || !q.slot), `seed ${seed}：曲順の枠を求める指名がある`);
    assert.deepEqual(plain(order.breaks.map((q) => q.sponsorId)), plain(owed), `seed ${seed}：確定の前に見える撤退`);
    const lost = order.breaks.reduce((a, q) => a + q.amount, 0);
    for (const q of order.breaks) assert.equal(q.amount, x.Dopa.config.sponsor.options.find((o) => o.id === q.sponsorId).add, `seed ${seed}：引く額`);
    assert.ok(Math.abs(order.leftAfterBreaks - (order.leftAfterAdjust - lost)) < 1e-9, `seed ${seed}：撤退のあとの残りの見込み`);
    if (owed.length) dropped += 1;
    // そのまま確定：調整費を払い、動かされた歌手の機嫌が下がる（指名の会社があれば降りて、協賛の額も引かれる）
    const fixed = apply(x.E, t, { type: 'proceed' });
    assert.equal(x.E.view(fixed.state).budget.left, order.leftAfterBreaks, `seed ${seed}：確定の残り`);
    assert.deepEqual(plain(byType(fixed.events, 'sponsorBroken').map((q) => q.sponsorId)), plain(owed), `seed ${seed}：降りた会社`);
    assert.deepEqual(M.starting(M.linesOf(x.E, fixed.state, ootori.name), '調整費').map((l) => l.value), [-adj.cost]);
    if (fixed.state.phase !== 'cut') {
      const live = reach(x.E, fixed.state, 'show');
      assert.equal(x.E.view(live).show.slots.find((q) => q.singerId === ootori.id).mood, adj.mood, `seed ${seed}：本番の機嫌`);
    }
    // 元に戻す：大トリの約束の歌手と入れ替える
    const at = order.slots.findIndex((q) => q.singerId === ootori.id);
    const end = order.slots.length - 1;
    const u = apply(x.E, t, { type: 'swap', a: Math.min(at, end), b: Math.max(at, end) }).state;
    assert.deepEqual(plain(x.E.view(u).order.adjust), [], `seed ${seed}：戻しても調整が残る`);
    assert.equal(x.E.view(u).order.adjustCost, 0);
    assert.deepEqual(plain(x.E.view(u).order.breaks), [], `seed ${seed}：戻しても撤退の見込みが残る`);
    const kept = apply(x.E, u, { type: 'proceed' });
    assert.equal(x.E.view(kept.state).budget.left, x.E.view(u).budget.left, `seed ${seed}：戻したのに払った`);
    assert.equal(byType(kept.events, 'bookingMoved').length, 0);
    back += 1;
  });
  assert.ok(moved >= 30 && back === moved && dropped === 0, `大トリを譲った ${moved}・大トリに声がけなし ${empty}・戻した ${back}・指名の会社が降りる ${dropped}`);
});

// ---------------------------------------------------------------------------
// 16.7 sim の AI は自分から約束を破らない。引退の歌手に大トリを譲るしわ寄せだけは別（D-082）
// ---------------------------------------------------------------------------

test('16.7・D-074 (b11)・D-082 sim の2つの AI が声がけの歌手を動かすのは、打診で呼んだラストステージの歌手に大トリを譲るときだけで、動くのは大トリの声がけの歌手1組。外すことはない', () => {
  const x = load();
  const seen = { balanced: 0, popular: 0 };
  for (const policy of ['balanced', 'popular']) {
    for (let seed = 1; seed <= 150; seed += 1) {
      let s = x.E.create({ seed });
      for (let n = 0; n < 4000 && x.E.actions(s).length && s.year <= 4; n += 1) {
        const a = s.phase === 'year' ? x.E.actions(s)[0] : x.Dopa.sim.decide(s, policy);
        const before = s;
        const r = apply(x.E, s, a);
        assert.equal(byType(r.events, 'bookingReleased').length, 0, `${policy} seed ${seed}：AI が声がけを外した`);
        for (const e of byType(r.events, 'bookingMoved')) {
          const v = x.E.view(before);
          const ootori = v.singers.find((q) => q.booked === 'ootori');
          // 大トリは最後の1組（2節。降板で7組になった年は7番目。前の期待は8番目の決め打ち）
          const last = v.singers.find((q) => q.id === v.order.slots[v.order.slots.length - 1].singerId);
          assert.ok(last && last.lastStage && !last.booked, `${policy} seed ${seed}・${before.year}年目：大トリが打診のラストステージの歌手でないのに動かした`);
          assert.ok(ootori, `${policy} seed ${seed}：大トリの声がけがないのに動かした`);
          assert.deepEqual(plain(e.moves.map((m) => m.singerId)), [ootori.id], `${policy} seed ${seed}：大トリ以外の約束の歌手を動かした`);
          seen[policy] += 1;
        }
        s = r.state;
      }
    }
  }
  assert.ok(seen.balanced >= 20 && seen.popular >= 3, JSON.stringify(seen));
});
