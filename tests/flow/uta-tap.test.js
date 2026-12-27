'use strict';
// 企画書15.3「タップを減らす」を、企画書の文から確かめるテスト（持ち主：qa。回323。T-606・T-619）。
//
// 確かめる文（docs/game-design.md 15.3・2節「ケチ進行」、D-072）：
//   (1) 企画会議・スポンサー営業・演出の発注は、開いたときに「おすすめ」が選ばれた状態にし、主ボタン1回で進める（選び直しは自由）。声がけ会議も同じ（16.2 の最後の行。T-703）
//   (2) 知らせだけの画面（「OK」「次へ」しか押せないもの）を止まる画面にしない。ただし取り返しのつかない知らせと、選択が要るもの（降板の手当てなど）は止める
//       止めない知らせ：好調のニュース、回したあとの予算会議（T-606。育成スピンは16.1でなくなった）、打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあと（T-619。D-072 (k2)）
//   (3) ケチ進行にも「おまかせで削る」を置く：0以上に戻るまでの削り方をおすすめで1タップで済ませ、0以上に戻ったら自分で次へ戻る（手で選んで削ることもできる。D-072 (k3)）
//   (4) 減らしても、プレイヤーの判断（予算・打診・組み分け・曲順・降板の手当て）の場面はなくさない
// 数は企画書にないもの（知らせを出す秒数）だけ config から読み、数秒（1〜5秒）の中にあることを見る。
// 画面（`notice` の見せ方）は T-607・T-620 の持ち場。ここはエンジンの view と actions の約束だけを見る（docs/api.md 11.3 (r1)〜(r4)）。
// 回506a（企画書16.8）：出演交渉の「回したあと」の結果の段も知らせだけ（「結果を見せてから先へ進む（飛ばせる）」。D-087）。選ぶ操作は札を押す。
// T-740（企画書16.12・D-093）：出演交渉は1年に3回（5月・8月・9月）。列の見出し（本命・対抗・大穴）でまとめて選ぶ操作と、作戦のボタンはやめた。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');
const P = require('./uta-pick-driver.js');
const { noPreselect } = require('../helpers/engine.js');

const { Dopa, E } = D.load();

const isRejected = (r) => r.events.length === 1 && r.events[0].type === 'rejected';
const types = (acts) => Array.from(acts, (a) => a.type);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const plain = (v) => JSON.parse(JSON.stringify(v));
// 打診の画面の「声がけを取り消す」（releaseBooking。企画書16.3・16.4）は、そろったあとも出たままで、知らせだけで進む（D-079 (5)。タップを増やさない）。
// だから「知らせだけ＝押せる先へ進む操作が proceed だけ」は、この取り消しを除いて数える（取り消しそのものは別に確かめる）
const forwardOf = (acts) => acts.filter((a) => a.type !== 'releaseBooking');
const PICK_TYPES = ['pickTheme', 'pickHost', 'toggleSponsor', 'toggleCandidate', 'toggleStage'];

// 先頭の操作だけで、phase が目的に着くまで進める
function reachWith(Eng, state, phase) {
  let s = state;
  for (let n = 0; s.phase !== phase; n += 1) {
    assert.ok(n <= D.STEP_CAP, `${phase} に着かない（今 ${s.phase}）`);
    const acts = Eng.actions(s);
    assert.ok(acts.length > 0, `操作がなくなった（${s.phase}）`);
    s = Eng.apply(s, acts[0]).state;
  }
  return s;
}
const reach = (state, phase) => reachWith(E, state, phase);

// 打診の画面から、そろうまで高い提示で1人ずつ頼み、そろった state を返す（onEach は頼むたびに、頼む前の state と結果を受ける）
function castOneByOne(Eng, state, onEach) {
  let s = state;
  for (let n = 0; n < 500; n += 1) {
    const acts = Eng.actions(s);
    if (acts.some((a) => a.type === 'proceed')) return s;
    const v = Eng.view(s);
    const fee = (id) => v.singers.find((x) => x.id === id).fee;
    const cand = acts.filter((a) => a.type === 'offer' && a.fee === 'high').sort((x, y) => fee(y.singerId) - fee(x.singerId));
    assert.ok(cand.length > 0, '頼める歌手がいなくなった');
    const r = Eng.apply(s, cand[0]);
    assert.ok(!isRejected(r), '打診が断られた');
    if (onEach) onEach(s, r);
    s = r.state;
  }
  throw new Error('そろわない');
}

// ケチ進行に入った state を返す（打診を高い提示でそろえて閉じる。ならなければ null）。
// 打診までは、開いたときに選ばれているスポンサーを外して歩く（遊ぶ人ができる操作）。T-708 でおすすめが協賛の大きい2社になり、そのままでは
// ケチ進行になる年がほとんどないため
function toCut(Eng, seed) {
  let t = Eng.create({ seed });
  for (let n = 0; t.phase !== 'offer'; n += 1) {
    assert.ok(n <= D.STEP_CAP, `offer に着かない（今 ${t.phase}）`);
    const off = t.phase === 'sponsor' && Eng.view(t).sponsor.options.find((o) => o.picked);
    t = Eng.apply(t, off ? { type: 'toggleSponsor', sponsor: off.id } : Eng.actions(t)[0]).state;
  }
  const s = castOneByOne(Eng, t);
  const c = Eng.apply(s, { type: 'proceed' }).state;
  return c.phase === 'cut' ? c : null;
}

// ---------------------------------------------------------------------------
// 通しプレイを多数回走らせて、1歩ごとに見る（ニュースを多めに起こして、好調・不祥事の両方を集める。ニュースの確率だけを上げた足場。規則は通常のまま）
// ---------------------------------------------------------------------------
const SCAN_SEEDS = 60;
let scanned = null;
function scan() {
  if (scanned) return scanned;
  const { Dopa: SD, E: SE } = D.load();
  SD.config.news.boom.prob = 0.003;
  SD.config.news.scandal.prob = 0.003;
  const seen = {
    opened: { plan: 0, sponsor: 0, booking: 0, stage: 0 },
    notice: { budget: 0, booking: 0, news: 0, offer: 0, show: 0, cut: 0 }, // 知らせだけの印があった数
    stopped: { budgetBefore: 0, newsScandal: 0, offerNotFull: 0, showMiddle: 0, cutNegative: 0, plan: 0, sponsor: 0, booking: 0, stage: 0, trouble: 0, announce: 0, order: 0, guest: 0, result: 0 },
    decisions: { releaseFull: 0, offerAuto: 0, offerOne: 0, swapTeam: 0, swap: 0, shrink: 0, substitute: 0, cutOne: 0, autoCut: 0, pickTheme: 0, pickHost: 0, toggleSponsor: 0, toggleCandidate: 0, spinBudget: 0 },
    rounds: { booking: 0, summer: 0, trend: 0 }, // 札を押せる状態で止まった回（16.12）
    planUnaffordable: 0,
    bookingNone: 0, // 呼べる歌手がいないので、何も選ばなかった声がけ会議
    noSpin: 0, // 選んだ札のどれにも当たりがなく、回さずに閉じた回
  };
  for (let seed = 1; seed <= SCAN_SEEDS; seed += 1) {
    D.playOne(SE, {
      seed,
      onStep({ result }) {
        const st = result.state;
        const v = SE.view(st);
        const acts = SE.actions(st);
        const at = types(acts);
        const fwd = forwardOf(acts);
        const only = fwd.length === 1 && fwd[0].type === 'proceed';
        if (at.includes('releaseBooking')) {
          assert.equal(st.phase, 'offer', `seed ${seed}：打診の画面でないのに声がけを取り消せる`);
          assert.notEqual(acts[0].type, 'releaseBooking', `seed ${seed}：取り返せない取り消しが主ボタン`);
          if (v.offer.count >= v.offer.need) seen.decisions.releaseFull += 1; // そろったあとも外せる（企画書16.4「空いた枠がないとき」）
        }
        // 同じ state で2回呼んでも同じ。state は動かない（乱数を引かない）
        const before = JSON.stringify(st);
        assert.deepStrictEqual(plain(SE.view(st)), plain(v), `seed ${seed}：同じ state の view が2回で違う（${st.phase}）`);
        assert.deepStrictEqual(plain(SE.actions(st)), plain(acts), `seed ${seed}：同じ state の actions が2回で違う（${st.phase}）`);
        assert.equal(JSON.stringify(st), before, `seed ${seed}：view / actions が state を動かした（${st.phase}）`);

        // --- 開いたときの選択（企画会議・スポンサー営業・演出の発注）。開いたステップだけ見る
        for (const e of result.events) {
          if (e.type !== 'eventOpened') continue;
          if (e.key === 'plan') {
            seen.opened.plan += 1;
            assert.equal(acts[0].type, 'proceed', `seed ${seed}：企画会議を開いたとき、先頭の操作が proceed でない`);
            assert.equal(v.plan.blockers.length, 0);
            assert.equal(v.plan.canProceed, true);
            const th = v.plan.themes.filter((t) => t.picked);
            const ho = v.plan.hosts.filter((h) => h.picked);
            assert.equal(th.length, 1, 'テーマが1つ選ばれている');
            assert.equal(ho.length, 1, '司会が1人選ばれている');
            assert.equal(th[0].id, v.plan.recommended.theme, 'おすすめのテーマが選ばれている');
            assert.equal(ho[0].id, v.plan.recommended.host, 'おすすめの司会が選ばれている');
            // 払える：払える司会（閉じたあとの残りが0以上）が1人でもいれば、おすすめはその1人。
            // どの司会を呼んでも残りが0を割る年（前の年の差し引きで予算がない年）は、おすすめは払える中でいちばん安い司会（ケチ進行は司会を選ばなくても避けられない）
            const payable = v.plan.hosts.filter((h) => h.leftAfter >= -1e-9);
            if (payable.length > 0) {
              assert.ok(ho[0].canPick && ho[0].leftAfter >= -1e-9, `seed ${seed}：払える司会がいるのに、おすすめの司会が払えない（${ho[0].id} 残り ${ho[0].leftAfter}）`);
            } else {
              assert.equal(ho[0].cost, Math.min(...v.plan.hosts.map((h) => h.cost)), `seed ${seed}：どの司会も払えない年に、おすすめがいちばん安い司会でない`);
              seen.planUnaffordable += 1;
            }
            const next = SE.apply(st, { type: 'proceed' });
            assert.ok(!isRejected(next), '主ボタン1回で進めない');
            assert.notEqual(next.state.phase, 'plan');
            if (payable.length > 0) assert.notEqual(next.state.phase, 'cut', 'おすすめの司会で企画会議を閉じたらケチ進行に入った');
          }
          if (e.key === 'sponsor') {
            seen.opened.sponsor += 1;
            assert.equal(acts[0].type, 'proceed', `seed ${seed}：スポンサー営業を開いたとき、先頭の操作が proceed でない`);
            const picked = v.sponsor.options.filter((o) => o.picked).map((o) => o.id).sort();
            assert.deepStrictEqual(picked, v.sponsor.recommended.ids.slice().sort(), 'おすすめの会社が選ばれている');
            assert.ok(picked.length >= 1 && picked.length <= v.sponsor.max, `選ばれた会社の数 ${picked.length}`);
            const next = SE.apply(st, { type: 'proceed' });
            assert.ok(!isRejected(next), '主ボタン1回で進めない');
            assert.ok(SE.view(next.state).budget.left >= -1e-9);
          }
          if (e.key === 'booking') {
            seen.opened.booking += 1;
            assert.equal(acts[0].type, 'proceed', `seed ${seed}：声がけ会議を開いたとき、先頭の操作が proceed でない`);
            const cards = P.bookingCards(SE, st);
            const picked = cards.filter((c) => c.picked);
            // 16.2「全部埋めなくてよい」：残りで呼べる歌手が1人もいない年は、何も選ばないのがおすすめ（前の期待は「いつも1組以上」。T-707 で乱数の流れが変わり、
            // 残りが0の年に当たった）。呼べる歌手がいるのに空、は許さない
            if (picked.length === 0) {
              const cheapest = Math.min(...cards.map((c) => c.deposit + c.rest));
              assert.ok(v.budget.left < cheapest - 1e-9, `seed ${seed}：何も選ばれていない（残り ${v.budget.left}、いちばん安い声がけ ${cheapest}）`);
              assert.notEqual(P.closeBooking(SE, st).state.phase, 'cut', `seed ${seed}：声がけなしで進んだのにケチ進行`);
              seen.bookingNone += 1;
            }
            for (const row of v.booking.rows) {
              assert.deepStrictEqual(plain(row.cards.filter((c) => c.picked).map((c) => c.singerId)).sort(), plain(v.booking.recommended.picks[row.key] || []).sort(), 'おすすめの声がけが選ばれている');
            }
            const next = SE.apply(st, { type: 'proceed' });
            assert.ok(!isRejected(next), '主ボタン1回で進めない');
            // 選んだ札のどれかに当たりがあれば回す。どれにも当たりがない（企画の「当たりなし」の札だけ。16.9・16.12 (f3)）回は、回さずに閉じる
            const spins = picked.some((c) => c.prob > 0);
            if (picked.length && !spins) {
              assert.ok(['finale', 'longshot'].includes(v.policy.theme.id), `seed ${seed}：当たりなしの企画でないのに、選んだ札に当たりがない（${v.policy.theme.id}）`);
              seen.noSpin += 1;
            }
            assert.ok(spins ? !!next.state.booking && next.state.booking.stage === 'spun' : next.state.phase !== 'booking', `seed ${seed}：主ボタン1回で回らない・閉じない`);
          }
          if (e.key === 'stage') {
            seen.opened.stage += 1;
            assert.equal(acts[0].type, 'proceed', `seed ${seed}：演出の発注を開いたとき、先頭の操作が proceed でない`);
            const picked = v.stage.options.filter((o) => o.picked);
            assert.deepStrictEqual(picked.map((o) => o.id).sort(), v.stage.recommended.ids.slice().sort(), 'おすすめの演出が選ばれている');
            const cost = picked.reduce((a, o) => a + o.cost, 0);
            assert.ok(cost <= v.budget.left + 1e-9, `seed ${seed}：おすすめの演出が払えない（代金 ${cost}、残り ${v.budget.left}）`);
            const next = SE.apply(st, { type: 'proceed' });
            assert.ok(!isRejected(next), '主ボタン1回で進めない');
            assert.notEqual(next.state.phase, 'cut', 'おすすめの演出で発注を閉じたらケチ進行に入った');
            assert.ok(SE.view(next.state).budget.left >= -1e-9);
          }
        }
        // 育成スピンは16.1でなくなった（phase も操作もない）
        assert.notEqual(st.phase, 'train', `seed ${seed}：phase train がある`);
        assert.ok(!at.includes('spinTrain'), `seed ${seed}：spinTrain が出ている`);
        // おすすめの形は、その画面にいるあいだだけ view に出る
        if (st.phase !== 'plan') assert.ok(!v.plan || !v.plan.recommended, 'plan 以外で plan.recommended が出ている');
        if (st.phase === 'sponsor') assert.ok(v.sponsor.recommended && v.sponsor.recommended.reason.length > 0);
        if (st.phase === 'stage') assert.ok(v.stage.recommended && v.stage.recommended.reason.length > 0);
        if (st.phase === 'plan') assert.ok(v.plan.recommended.reason.length > 0);

        // --- 知らせだけの印（notice）：印があるのは、企画書15.3 の一覧のときだけ。そのときの操作は proceed だけ
        const n = v.notice;
        const expect = only && (
          (st.phase === 'budget' && v.budgetMeeting.spun === true)
          || (st.phase === 'booking' && v.booking.stage === 'spun')
          || (st.phase === 'news' && v.news.kind === 'boom')
          || (st.phase === 'offer' && v.offer.count >= v.offer.need)
          || (st.phase === 'show' && v.show.done === true)
          || (st.phase === 'cut' && v.budget.left >= 0)
        );
        if (expect) {
          assert.ok(n && n.only === true, `seed ${seed}：知らせだけの画面（${st.phase}）に印がない`);
          assert.equal(n.holdSec, Dopa.config.timing.noticeHold, 'holdSec が config.timing.noticeHold と違う');
          assert.ok(n.holdSec >= 1 && n.holdSec <= 5, `止めずに出す秒数が数秒でない ${n.holdSec}`);
          seen.notice[st.phase] += 1;
        } else {
          assert.equal(n, null, `seed ${seed}：止める画面（${st.phase}）に知らせだけの印が出ている`);
        }
        // 止める場面（判断・取り返しのつかない知らせ）に当たった数
        if (st.phase === 'budget' && !v.budgetMeeting.spun) { seen.stopped.budgetBefore += 1; if (at.includes('spinBudget')) seen.decisions.spinBudget += 1; }
        if (st.phase === 'news' && v.news.kind === 'scandal') seen.stopped.newsScandal += 1;
        if (st.phase === 'offer' && v.offer.count < v.offer.need) {
          seen.stopped.offerNotFull += 1;
          assert.ok(!at.includes('proceed'), '出場者がそろわないのに proceed が出ている');
          if (at.includes('autoOffer')) seen.decisions.offerAuto += 1;
          if (at.includes('offer')) seen.decisions.offerOne += 1;
        }
        if (st.phase === 'show' && !v.show.done) { seen.stopped.showMiddle += 1; assert.deepStrictEqual(at, ['perform']); }
        if (st.phase === 'cut' && v.budget.left < 0) {
          seen.stopped.cutNegative += 1;
          assert.ok(!at.includes('proceed'), '0を割っているのに proceed が出ている');
          if (at.includes('cut')) seen.decisions.cutOne += 1;
          if (at.includes('autoCut')) seen.decisions.autoCut += 1;
        }
        if (st.phase === 'plan') { seen.stopped.plan += 1; if (at.includes('pickTheme')) seen.decisions.pickTheme += 1; if (at.includes('pickHost')) seen.decisions.pickHost += 1; }
        if (st.phase === 'sponsor') { seen.stopped.sponsor += 1; if (at.includes('toggleSponsor')) seen.decisions.toggleSponsor += 1; }
        if (st.phase === 'stage') seen.stopped.stage += 1;
        // 16.12「作戦の3つのボタン・視聴率の帯・本命などの列の見出しはやめる」：まとめて選ぶ操作はどこにもない
        assert.ok(!at.includes('pickTier') && !at.includes('pickTactic'), `seed ${seed}：まとめて選ぶ操作が残っている（${at}）`);
        if (st.phase === 'booking' && v.booking.stage === 'pick') { seen.stopped.booking += 1; if (at.includes('toggleCandidate')) { seen.decisions.toggleCandidate += 1; seen.rounds[v.booking.round] += 1; } }
        if (st.phase === 'trouble') { seen.stopped.trouble += 1; if (at.includes('shrink')) seen.decisions.shrink += 1; if (at.includes('substitute')) seen.decisions.substitute += 1; }
        if (st.phase === 'announce') { seen.stopped.announce += 1; if (at.includes('swapTeam')) seen.decisions.swapTeam += 1; }
        if (st.phase === 'order') { seen.stopped.order += 1; if (at.includes('swap')) seen.decisions.swap += 1; }
        if (st.phase === 'guest') seen.stopped.guest += 1;
        if (st.phase === 'result') seen.stopped.result += 1;

        // autoCut は、ケチ進行で0を割っているあいだだけ、いちばん後ろに出る
        const hasAuto = at.includes('autoCut');
        assert.equal(hasAuto, st.phase === 'cut' && v.budget.left < 0, `seed ${seed}：autoCut の出る場面が違う（${st.phase}）`);
        if (hasAuto) assert.equal(acts[acts.length - 1].type, 'autoCut', 'autoCut がいちばん後ろでない');
      },
    });
  }
  scanned = seen;
  return seen;
}

// ---------------------------------------------------------------------------
// (1) 開いたときの選択（T-606）
// ---------------------------------------------------------------------------

test('15.3 各イベントの既定：企画会議・スポンサー営業・演出の発注は、開いたときにおすすめが選ばれていて、先頭の操作が proceed。おすすめは払える（主ボタン1回で進んでもケチ進行に入らない）', () => {
  const s = scan();
  assert.ok(s.opened.plan >= SCAN_SEEDS && s.opened.sponsor >= SCAN_SEEDS && s.opened.booking >= SCAN_SEEDS && s.opened.stage >= SCAN_SEEDS, `開いた数 ${JSON.stringify(s.opened)}`);
  assert.ok(s.bookingNone <= s.opened.booking * 0.02, `何も選ばない声がけ会議が多すぎる ${s.bookingNone}/${s.opened.booking}`);
});

test('15.3 おすすめの選び直し：開いたあと、テーマ・司会・演出は別のものに選び直せて、選んだとおりに進む（企画書「選び直しは自由」）', () => {
  let stageToggled = 0;
  for (let seed = 1; seed <= 30; seed += 1) {
    // 企画会議：別のテーマ・別の司会（払えるもの）にして閉じると、その方針で年が進む
    const p = reach(E.create({ seed }), 'plan');
    const pv = E.view(p).plan;
    const theme = pv.themes.find((t) => !t.picked);
    const host = pv.hosts.find((h) => !h.picked && h.canPick);
    let t = E.apply(p, { type: 'pickTheme', theme: theme.id });
    assert.ok(!isRejected(t));
    assert.equal(E.view(t.state).plan.themes.filter((x) => x.picked).map((x) => x.id).join(), theme.id);
    if (host) {
      t = E.apply(t.state, { type: 'pickHost', host: host.id });
      assert.ok(!isRejected(t));
      assert.equal(E.view(t.state).plan.hosts.filter((x) => x.picked).map((x) => x.id).join(), host.id);
    }
    assert.equal(E.actions(t.state)[0].type, 'proceed', '選び直したあとも主ボタンで進める');
    const closed = E.apply(t.state, { type: 'proceed' }).state;
    assert.equal(E.view(closed).policy.theme.id, theme.id, '選び直したテーマで今年の方針が決まる');
    if (host) assert.equal(E.view(closed).policy.host.id, host.id, '選び直した司会で今年の方針が決まる');

    // 演出の発注：選ばれているものを外す・払える別のものを足す。閉じると、選んだ分の代金だけ残りが減る
    const st = reach(E.create({ seed }), 'stage');
    const sv = E.view(st).stage;
    const left0 = E.view(st).budget.left;
    const picked = sv.options.filter((o) => o.picked);
    let x = st;
    for (const o of picked) x = E.apply(x, { type: 'toggleStage', stage: o.id }).state;
    assert.equal(E.view(x).stage.options.filter((o) => o.picked).length, 0, '選ばれている演出を外せる');
    const base = E.view(E.apply(x, { type: 'proceed' }).state).budget.left;
    assert.ok(Math.abs(base - left0) < 1e-9, `演出なしで閉じても残りは変わらない（${left0} → ${base}）`);
    const add = E.view(x).stage.options.find((o) => o.canPick);
    if (add) {
      stageToggled += 1;
      const y = E.apply(x, { type: 'toggleStage', stage: add.id });
      assert.ok(!isRejected(y));
      assert.equal(E.view(y.state).stage.options.find((o) => o.id === add.id).picked, true);
      const after = E.view(E.apply(y.state, { type: 'proceed' }).state).budget.left;
      assert.ok(Math.abs((base - add.cost) - after) < 1e-9, `選んだ演出の代金だけ残りが減る（${base} − ${add.cost} → ${after}）`);
    }
  }
  assert.ok(stageToggled >= 5, `演出を選び直せた例 ${stageToggled}/30`);
});

test('15.3 おすすめを選んで開いた state は、何も選ばずに開いて手で同じものを選んだ state と同じ（乱数を引かず、選んだ記録以外に何も足さない）。seed 1〜12 の1年目の本番の前まで、1歩ずつ', () => {
  const A = D.load();
  const B = D.load();
  noPreselect(B.Dopa.config); // T-605 までの開き方（何も選ばずに開く）
  // 出演交渉の選んでいる途中のものは state.booking.rows の picks（16.8）。どちらの選び方の記録も比べない（候補の札は比べる）
  const strip = (x) => JSON.stringify(Object.assign({}, x, { draft: null, booking: x.booking ? Object.assign({}, x.booking, { rows: x.booking.rows.map((r) => Object.assign({}, r, { picks: null })) }) : x.booking }));
  let opens = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    let a = A.E.create({ seed });
    let b = B.E.create({ seed });
    for (let i = 0; a.phase !== 'show'; i += 1) {
      assert.ok(i < D.STEP_CAP, `seed ${seed}：本番に着かない`);
      assert.equal(strip(a), strip(b), `seed ${seed}：${a.phase} を開いたところで、選び方のほかが違う（乱数が動いた）`);
      const act = A.E.actions(a)[0];
      if (['plan', 'sponsor', 'booking', 'stage'].includes(a.phase) && !(a.phase === 'booking' && a.booking.stage !== 'pick')) {
        opens += 1;
        assert.equal(act.type, 'proceed');
        const d = a.draft;
        if (a.phase === 'plan') { b = B.E.apply(b, { type: 'pickTheme', theme: d.theme }).state; b = B.E.apply(b, { type: 'pickHost', host: d.host }).state; }
        if (a.phase === 'sponsor') for (const id of d.sponsors) b = B.E.apply(b, { type: 'toggleSponsor', sponsor: id }).state;
        if (a.phase === 'booking') {
          assert.deepStrictEqual(P.pickedIds(B.E, b), [], `seed ${seed}：何も選ばずに開いていない`);
          for (const row of a.booking.rows) for (const id of row.picks) b = B.E.apply(b, { type: 'toggleCandidate', singerId: id }).state;
        }
        if (a.phase === 'stage') for (const id of d.stage) b = B.E.apply(b, { type: 'toggleStage', stage: id }).state;
        assert.equal(JSON.stringify(a), JSON.stringify(b), `seed ${seed}：${a.phase} のおすすめと、手で同じものを選んだ state が違う`);
      }
      a = A.E.apply(a, act).state;
      b = B.E.apply(b, act).state;
    }
  }
  assert.equal(opens, 12 * 6); // 企画会議・スポンサー営業・出演交渉の3回（16.12）・演出の発注
});

// ---------------------------------------------------------------------------
// (2) 知らせだけの画面（T-606・T-619）
// ---------------------------------------------------------------------------

test('15.3 知らせだけの画面：好調のニュース・回したあとの予算会議・打診のそろったあと・本番の全員のあと・ケチ進行で0以上に戻ったあと、にだけ印があり（押せるのは proceed だけ。数秒）、止める場面には印がない', () => {
  const s = scan();
  for (const k of Object.keys(s.notice)) assert.ok(s.notice[k] >= 5, `知らせだけの印を見た数 ${k}=${s.notice[k]}（${JSON.stringify(s.notice)}）`);
  // 止める場面を、同じだけ見た（印がない側の検査が空振りでない）
  for (const k of Object.keys(s.stopped)) assert.ok(s.stopped[k] >= 3, `止める場面を見た数 ${k}=${s.stopped[k]}（${JSON.stringify(s.stopped)}）`);
});

test('15.3 判断の場面はなくならない：予算のスロット・企画会議の選び直し・スポンサーの選び直し・打診（おまかせと1人ずつ）・組み分けの入れ替え・曲順の入れ替え・降板の手当て・ケチ進行の削り方が、止まる画面に操作として残っている', () => {
  const d = scan().decisions;
  for (const k of Object.keys(d)) assert.ok(d[k] >= 3, `操作を見た数 ${k}=${d[k]}（${JSON.stringify(d)}）`);
  // 16.12：5月・8月・9月のどの回にも、札を押して選び直す場面がある
  const rounds = scan().rounds;
  for (const k of Object.keys(rounds)) assert.ok(rounds[k] >= 3, `札を選べる回を見た数 ${k}=${rounds[k]}（${JSON.stringify(rounds)}）`);
  // 降板の手当ては、詰めるか代役を立てるかを選べる（2節「勝手に起きるもの」）。代役の候補がない場面はあってもよいが、候補のある場面もある
  assert.ok(d.substitute >= 3 && d.shrink >= d.substitute);
});

test('15.3 打診：出場者がそろう前は止まる（印なし。おまかせも1人ずつも選べる）。最後の1組が承諾してそろったあとは知らせだけ（proceed だけ・印あり）で、進むと印は消える', () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    const s0 = reach(E.create({ seed }), 'offer');
    const v0 = E.view(s0);
    assert.equal(v0.notice, null, '打診を開いたところで印がある');
    assert.ok(types(E.actions(s0)).includes('autoOffer') && types(E.actions(s0)).includes('offer'));
    let lastBefore = null;
    const full = castOneByOne(E, s0, (before, r) => {
      const need = E.view(before).offer.need;
      const after = E.view(r.state);
      if (after.offer.count < need) {
        assert.equal(after.notice, null, `seed ${seed}：そろう前（${after.offer.count}/${need}）に印がある`);
        assert.ok(!types(E.actions(r.state)).includes('proceed'));
      }
      lastBefore = before;
    });
    // 最後の1組が承諾する前：そろっていない。承諾した後：そろっていて、知らせだけ
    assert.ok(E.view(lastBefore).offer.count < E.view(lastBefore).offer.need);
    assert.equal(E.view(lastBefore).notice, null);
    const fv = E.view(full);
    assert.ok(fv.offer.count >= fv.offer.need);
    // 前の期待：[proceed] だけ。新しい期待：先頭が proceed、ほかは声がけした歌手の取り消しだけ（声がけした出場者の全員ぶん。D-079 (5)）
    const booked = plain(fv.singers.filter((x) => x.booked && x.cast).map((x) => x.id)).sort();
    assert.ok(booked.length >= 1, `seed ${seed}：声がけした出場者がいない（おすすめの声がけがあるはず）`);
    assert.deepStrictEqual(plain(E.actions(full)[0]), { type: 'proceed' });
    assert.deepStrictEqual(types(E.actions(full).slice(1)), booked.map(() => 'releaseBooking'), 'そろったあとに proceed と取り消しのほかの操作がある');
    assert.deepStrictEqual(plain(E.actions(full).slice(1).map((a) => a.singerId)).sort(), booked);
    assert.deepStrictEqual(plain(fv.notice), { only: true, holdSec: Dopa.config.timing.noticeHold });
    // おまかせで一度にそろえても同じ
    const auto = E.apply(s0, { type: 'autoOffer' }).state;
    assert.deepStrictEqual(plain(forwardOf(E.actions(auto))), [{ type: 'proceed' }]);
    assert.deepStrictEqual(plain(E.actions(auto)[0]), { type: 'proceed' });
    assert.deepStrictEqual(plain(E.actions(auto).slice(1).map((a) => a.singerId)).sort(), booked, `seed ${seed}：おまかせでそろえたあとの取り消しが、声がけした歌手と違う`);
    assert.equal(E.view(auto).notice && E.view(auto).notice.only, true);
    // 声がけがない年（3回とも全部空けた）は、そろったあとは proceed だけ
    let none = P.toOffer(E, reach(E.create({ seed }), 'booking'), { pick: (t) => P.clearPicks(E, t) }).state;
    none = E.apply(none, { type: 'autoOffer' }).state;
    assert.deepStrictEqual(plain(E.actions(none)), [{ type: 'proceed' }]);
    assert.equal(E.view(none).notice && E.view(none).notice.only, true);
    // 進むと印は消える（次の画面は年の進行）
    const next = E.apply(full, { type: 'proceed' }).state;
    assert.notEqual(next.phase, 'offer');
    assert.equal(E.view(next).notice, null);
  }
});

test('15.3 本番：1組ずつ歌っているあいだは止まる（perform だけ・印なし）。全員が歌ったあとは知らせだけ（proceed だけ・印あり）で、結果へ進むと印は消える', () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = reach(E.create({ seed }), 'show');
    const total = E.view(s).show.total;
    for (let i = 0; i < total; i += 1) {
      assert.equal(E.view(s).notice, null, `seed ${seed}：${i}組目の前に印がある`);
      assert.deepStrictEqual(types(E.actions(s)), ['perform']);
      s = E.apply(s, { type: 'perform' }).state;
      if (i < total - 1) assert.equal(E.view(s).notice, null, `seed ${seed}：${i + 1}組目のあと（まだ歌う組がいる）に印がある`);
    }
    assert.equal(E.view(s).show.done, true);
    assert.deepStrictEqual(plain(E.actions(s)), [{ type: 'proceed' }]);
    assert.deepStrictEqual(plain(E.view(s).notice), { only: true, holdSec: Dopa.config.timing.noticeHold });
    const next = E.apply(s, { type: 'proceed' }).state;
    assert.equal(next.phase, 'result');
    assert.equal(E.view(next).notice, null, '結果は取り返しのつかない知らせなので止める');
  }
});

test('15.3 スポンサーのニュース：好調は知らせだけ（印あり・proceed だけ）、不祥事は止める（印なし。代わりを探す選択がある）', () => {
  const { Dopa: ND, E: NE } = D.load();
  ND.config.news.boom.prob = 0.003;
  ND.config.news.scandal.prob = 0.003;
  let boom = 0;
  let scandal = 0;
  for (let seed = 1; seed <= 60 && (boom < 5 || scandal < 5); seed += 1) {
    D.playOne(NE, {
      seed,
      onStep({ result }) {
        if (result.state.phase !== 'news') return;
        const v = NE.view(result.state);
        if (v.news.kind === 'boom') {
          boom += 1;
          assert.deepStrictEqual(types(NE.actions(result.state)), ['proceed']);
          assert.equal(v.notice && v.notice.only, true, '好調は知らせだけ');
        } else {
          scandal += 1;
          assert.equal(v.notice, null, '不祥事は止める');
          if (v.news.canSearch) assert.ok(types(NE.actions(result.state)).includes('searchSponsor'));
        }
      },
    });
  }
  assert.ok(boom >= 5 && scandal >= 5, `好調 ${boom}、不祥事 ${scandal}`);
});

// ---------------------------------------------------------------------------
// (3) ケチ進行・おまかせで削る（T-619）
// ---------------------------------------------------------------------------

test('2節・15.3 ケチ進行：0を割っているあいだは止まる（印なし。削り方を選べる。先頭は点のいちばん小さい削り方、autoCut はいちばん後ろ）。0以上に戻ったあとは知らせだけ（proceed だけ）', () => {
  let cases = 0;
  // 16.8 で打診の相手が札の歌手だけになり、高い提示でそろえてもケチ進行になる年が減ったので、見るシードを 60 → 200 に広げた（下限はそのまま）
  for (let seed = 1; seed <= 200; seed += 1) {
    const c = toCut(E, seed);
    if (!c) continue;
    cases += 1;
    const v = E.view(c);
    assert.ok(v.budget.left < 0);
    assert.equal(v.notice, null, '0を割っているのに印がある');
    const acts = E.actions(c);
    assert.ok(!types(acts).includes('proceed'));
    assert.deepStrictEqual(plain(acts[0]), { type: 'cut', id: v.cut.options[0].id }, '先頭は、削り方の一覧の先頭');
    assert.deepStrictEqual(plain(acts[acts.length - 1]), { type: 'autoCut' }, 'autoCut はいちばん後ろ');
    assert.deepStrictEqual(types(acts.slice(0, -1)).filter((t) => t !== 'cut'), [], 'autoCut のほかは削り方だけ');
    assert.equal(acts.length, v.cut.options.length + 1);
    // 手で削って0以上に戻ったら、知らせだけ
    let s = c;
    for (let g = 0; E.view(s).budget.left < 0; g += 1) { assert.ok(g < 40); s = E.apply(s, E.actions(s)[0]).state; }
    assert.equal(s.phase, 'cut');
    assert.deepStrictEqual(plain(E.actions(s)), [{ type: 'proceed' }]);
    assert.deepStrictEqual(plain(E.view(s).notice), { only: true, holdSec: Dopa.config.timing.noticeHold });
    const out = E.apply(s, { type: 'proceed' }).state;
    assert.equal(out.phase, 'year');
    assert.equal(E.view(out).notice, null);
  }
  assert.ok(cases >= 15, `ケチ進行の例 ${cases}/200`);
});

test('15.3・D-072 (k3) おまかせで削る：1回で残りが0以上に戻り、先頭の削り方を1つずつ続けたときと同じ（state・予算の行・イベント・乱数）。前借りが入る例も同じ。0以上のときと、ケチ進行以外では出せない', (t) => {
  let cases = 0;
  let withBorrow = 0;
  let multi = 0;
  // 16.8 でケチ進行になる年が減ったので、80 → 250 に広げた（下限はそのまま）
  for (let seed = 1; seed <= 250; seed += 1) {
    const c = toCut(E, seed);
    if (!c) continue;
    cases += 1;
    const r = E.apply(c, { type: 'autoCut' });
    assert.ok(!isRejected(r), `seed ${seed}：おまかせで削れない`);
    assert.equal(r.state.phase, 'cut', '0以上に戻っても、自分で次へ戻るまでケチ進行のまま');
    assert.ok(E.view(r.state).budget.left >= 0, `seed ${seed}：1回で0以上に戻らない（${E.view(r.state).budget.left}）`);
    assert.deepStrictEqual(plain(E.actions(r.state)), [{ type: 'proceed' }]);
    assert.equal(E.view(r.state).notice && E.view(r.state).notice.only, true);
    // 先頭の削り方（actions()[0]）を、0以上に戻るまで1つずつ
    let q = c;
    let events = [];
    let steps = 0;
    while (E.view(q).budget.left < 0) {
      const one = E.apply(q, E.actions(q)[0]);
      events = events.concat(one.events);
      q = one.state;
      steps += 1;
      assert.ok(steps < 40);
    }
    assert.equal(JSON.stringify(r.state), JSON.stringify(q), `seed ${seed}：1つずつ削った state と違う`);
    assert.deepStrictEqual(plain(E.view(r.state).budget.lines), plain(E.view(q).budget.lines), '予算の行が違う');
    assert.deepStrictEqual(plain(E.view(r.state).budget), plain(E.view(q).budget));
    assert.deepStrictEqual(plain(r.events), plain(events), `seed ${seed}：出すイベントの並びが違う`);
    assert.deepStrictEqual(plain(r.state.rng), plain(c.rng), '乱数を引いた');
    if (steps >= 2) multi += 1;
    if (events.some((e) => e.type === 'cutDone' && e.kind === 'borrow')) withBorrow += 1;
    // 削り終わったあと（0以上）は出せない
    assert.ok(isRejected(E.apply(r.state, { type: 'autoCut' })), '0以上なのに autoCut が通った');
    assert.ok(same(E.apply(r.state, { type: 'autoCut' }).state, r.state));
  }
  assert.ok(cases >= 20, `ケチ進行の例 ${cases}/250`);
  assert.ok(multi >= 5, `2つ以上削って戻った例 ${multi}`);
  // 前借りは、前借りしか残っていないときの最後の手。そうなる例があれば、同じ結果であることを上で見ている（例の数は合否にしない）
  t.diagnostic(`おまかせで削る：ケチ進行の例 ${cases}、2つ以上削って戻った ${multi}、前借りが入った ${withBorrow}`);
  // ケチ進行以外の phase では出せない（操作にも出ない）
  for (const phase of ['year', 'budget', 'plan', 'sponsor', 'offer', 'stage', 'announce', 'order', 'show']) {
    const s = reach(E.create({ seed: 3 }), phase);
    assert.ok(!types(E.actions(s)).includes('autoCut'), `${phase} に autoCut が出ている`);
    const r = E.apply(s, { type: 'autoCut' });
    assert.ok(isRejected(r), `${phase} で autoCut が通った`);
    assert.ok(same(r.state, s));
  }
});

test('15.3 ケチ進行は手で選んで削ることもできる：削り方を選ぶと、おまかせと違う順でも0以上に戻るまで先へ進めない（削り方の判断の場面は残る）', () => {
  let cases = 0;
  for (let seed = 1; seed <= 60 && cases < 12; seed += 1) {
    const c = toCut(E, seed);
    if (!c) continue;
    const opts = E.view(c).cut.options;
    if (opts.length < 2) continue;
    cases += 1;
    // 先頭でない削り方を手で選ぶ（選べる）
    const pick = opts[opts.length - 1];
    const r = E.apply(c, { type: 'cut', id: pick.id });
    assert.ok(!isRejected(r), '先頭でない削り方を選べない');
    const left = E.view(r.state).budget.left;
    if (left < 0) {
      assert.ok(!types(E.actions(r.state)).includes('proceed'));
      assert.ok(isRejected(E.apply(r.state, { type: 'proceed' })));
      // 残りは、おまかせでも続けられる
      const done = E.apply(r.state, { type: 'autoCut' }).state;
      assert.ok(E.view(done).budget.left >= 0);
    } else {
      assert.deepStrictEqual(plain(E.actions(r.state)), [{ type: 'proceed' }]);
    }
  }
  assert.ok(cases >= 5, `手で削った例 ${cases}`);
});
