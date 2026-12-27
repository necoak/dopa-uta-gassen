'use strict';
// スポンサーの縛りの通しテスト（持ち主：qa。回448。T-707 の完了条件19）。
// 期待は企画書15.6・16.6・16.7（と 2節「ケチ進行」・16.3）の文から先に決めた。読むのは view・actions・events。
// config を書き換えるのは足場（起きる回数を変える・ほかのできごとを止める）だけ。state を書き換えるのも足場（予算の残り・本番の平均）だけ。
//
//   (1) 結果を見てから判定する条件がない。翌年の予算は条件で減らない
//   (2) 契約の前に縛りと指名が見える。指名は業種に合う歌手から、ギャラが高め・安定度が低めに寄せて決まる
//   (3) 指名を出すのは1社だけで、8月の出演交渉（はじめの2組）を開いたときに指名の歌手が選ばれている。5月・9月の札には出ない（16.12・D-094 (f2)）
//   (4) 禁止の演出は選べない
//   (5) 3つの場面（8月の出演交渉の確定・声がけの取り消し・発表の確定）で、破ったらその場で撤退して協賛の額が減る。押す前の見込み＝押したあと。0を割ればケチ進行。
//       指名は曲順の枠を問わないので、曲順の確定では降りない（16.12・D-094。前は曲順の確定も場面の1つ：トリか大トリの指名があった）
//   (6) 二重に引かない。撤退した社の縛りは消える
//   (7) プレイヤーのせいでないとき（活動自粛・降板・引退）は、破ったことにしない
//   (8) おすすめのまま進めると、指名は守られる
//   (9) でたらめな操作で遊んでも、行き止まり・例外がなく、(5)(6)(4) がいつも成り立つ
// 回506a（企画書16.8・D-086）：出演交渉は「札を押す」で選び、「回す」「次へ」の2回の proceed で閉じる。判定（お金と縛り）は閉じる2回目で、
//   見込みは回す前（押す前）の画面が見せる。1人は1つの行の札にだけ出るので、「指名の歌手を別の枠へ移す」はなくなり、「指名の行で別の人に入れ替える」にした

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./uta-m7-driver.js');
const P = require('./uta-pick-driver.js');

const { D, plain, r1, EPS, byType, clone, load, scaffold, apply, stepAction } = M;

// 企画書16.7「縛りは3種類。指名・出演の要求・演出の禁止」
const KINDS = ['nominate', 'castCount', 'stageBan'];

const optionsOf = (E, s) => plain(E.view(s).sponsor.options);
const addOf = (x, id) => x.Dopa.config.sponsor.options.find((o) => o.id === id).add;
const bindsOf = (E, s) => plain(E.view(s).policy.binds);
const nameIn = (E, s, id) => E.view(s).singers.find((q) => q.id === id).name;

// phase に着くまで、主ボタン（打診はおまかせ）で進める。スポンサー営業では want の会社にそろえる
function go(E, state, phase, want, onStep) {
  let s = state;
  for (let n = 0; s.phase !== phase; n += 1) {
    assert.ok(n <= D.STEP_CAP, `${phase} に着かない（今 ${s.phase}・${s.year}年目）`);
    if (s.phase === 'sponsor' && want) s = contract(E, s, want);
    const a = stepAction(E, s);
    const r = apply(E, s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}
// スポンサー営業で、選んでいる会社を want にそろえる（確定はしない）
function contract(E, state, want) {
  let s = state;
  for (const o of E.view(s).sponsor.options) if (o.picked && !want.includes(o.id)) s = apply(E, s, { type: 'toggleSponsor', sponsor: o.id }).state;
  for (const o of E.view(s).sponsor.options) if (!o.picked && want.includes(o.id)) s = apply(E, s, { type: 'toggleSponsor', sponsor: o.id }).state;
  assert.deepEqual(plain(E.view(s).sponsor.options).filter((o) => o.picked).map((o) => o.id).sort(), want.slice().sort(), '契約の組がそろわない');
  return s;
}

// 指名を出すのはこの1社だけ（企画書16.12・D-094：「指名を出すのは1社だけ（ひかり自動車）で、ミナト飲料は出演の要求だけ」）
const PACT = 's2';

// 出演交渉の回 round（booking＝5月・summer＝8月・trend＝9月）を開いたところまで、主ボタンで進める
function toRound(E, state, round, want, onStep) {
  let s = state;
  for (let n = 0; !(s.phase === 'booking' && s.booking.round === round && s.booking.stage === 'pick'); n += 1) {
    assert.ok(n <= D.STEP_CAP, `${round} の回に着かない（今 ${s.phase}・${s.year}年目）`);
    if (s.phase === 'sponsor' && want) s = contract(E, s, want);
    const a = stepAction(E, s);
    const r = apply(E, s, a);
    if (onStep) onStep(s, a, r);
    s = r.state;
  }
  return s;
}

// 予算の残りを left にする足場（予算会議の額を動かすだけ。縛りの決まりには触らない）
function withLeft(E, state, left) {
  const s = clone(state);
  s.money.meeting = r1(s.money.meeting + left - E.view(state).budget.left);
  assert.equal(E.view(s).budget.left, left, '足場：残りが思った数にならない');
  return s;
}

// 押す前に画面が見せる見込み：{ breaks, after（押したあとの残り）, base（撤退がなければの残り） }。判定の場面でなければ null
function foreseen(E, s, action) {
  if (action.type === 'proceed' && s.phase === 'booking') {
    const v = E.view(s).booking;
    return { scene: 'booking', breaks: plain(v.breaks), after: v.leftAfterBreaks, base: v.leftAfter };
  }
  if (action.type === 'releaseBooking') {
    const release = P.releaseOf(E, s, action.singerId);
    return { scene: 'release', breaks: plain(release.breaks), after: release.leftAfterBreaks, base: release.leftAfter };
  }
  if (action.type === 'proceed' && s.phase === 'announce') {
    const v = E.view(s);
    return { scene: 'announce', breaks: plain(v.announce.breaks), after: v.announce.leftAfterBreaks, base: v.budget.left };
  }
  if (action.type === 'proceed' && s.phase === 'order') {
    const v = E.view(s).order;
    return { scene: 'order', breaks: plain(v.breaks), after: v.leftAfterBreaks, base: v.leftAfterAdjust };
  }
  return null;
}

// 1歩の前後で、企画書の決まりが成り立つことを見る。戻り：{ f（見込み）, broken（この歩の sponsorBroken） }
function checkStep(x, before, action, result, label) {
  const E = x.E;
  const f = foreseen(E, before, action);
  const broken = plain(byType(result.events, 'sponsorBroken'));
  const at = `${label} ${before.year}年目 ${before.phase} ${action.type}`;
  // 16.8「回す」：お金と縛りはまだ動かない。結果の画面の見込みは、押す前と同じ
  if (before.phase === 'booking' && action.type === 'proceed' && result.state.phase === 'booking') {
    assert.equal(broken.length, 0, `${at}：回しただけでスポンサーが降りた`);
    assert.equal(E.view(result.state).budget.left, E.view(before).budget.left, `${at}：回しただけでお金が動いた`);
    const g = foreseen(E, result.state, action);
    assert.deepEqual([g.breaks, g.after, g.base], [f.breaks, f.after, f.base], `${at}：回したら見込みが変わった`);
    return { f: null, broken };
  }
  if (!f) {
    assert.equal(broken.length, 0, `${at}：判定の4つの場面でないのに、スポンサーが降りた`);
    return { f, broken };
  }
  // 15.6「確定の前に見せる」：見込みの会社と額＝押したあとの会社と額
  assert.deepEqual(broken.map((b) => [b.sponsorId, b.amount]), f.breaks.map((b) => [b.sponsorId, b.amount]), `${at}：見込みの撤退と、押したあとの撤退が違う`);
  // 15.6「協賛の額を予算から引く」
  for (const b of f.breaks) assert.equal(b.amount, addOf(x, b.sponsorId), `${at}：引く額が協賛の額でない`);
  const sum = f.breaks.reduce((a, b) => a + b.amount, 0);
  assert.ok(Math.abs(f.after - (f.base - sum)) < EPS, `${at}：見込みの残り ${f.after} が、撤退なしの残り ${f.base} − 協賛 ${sum} でない`);
  assert.equal(E.view(result.state).budget.left, f.after, `${at}：押したあとの残りが、見込みと違う`);
  return { f, broken };
}

// 操作を1つする。出演交渉の proceed は、閉じるまで（回す → 次へ）をまとめて1つにする
function act(E, s, action) {
  if (s.phase === 'booking' && action.type === 'proceed') return P.closeBooking(E, s);
  return apply(E, s, action);
}

// ---------------------------------------------------------------------------
// (1) 結果を見てから判定する条件がない
// ---------------------------------------------------------------------------

test('15.6 結果を見てから判定する条件はない：本番の平均が0でも60でも、撤退も翌年の予算の減りも変わらない（翌年に引くのは前借りの分だけ）', () => {
  const x = load();
  assert.ok(!('missPenaltyRate' in x.Dopa.config.sponsor), '翌年の予算を減らす仕組み（missPenaltyRate）が残っている');
  let years = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const want = [['s1', 's2'], ['s3', 's4'], ['s1', 's4'], ['s2', 's3']][seed % 4];
    let s = go(x.E, x.E.create({ seed }), 'show', want);
    while (!x.E.actions(s).some((a) => a.type === 'proceed')) s = apply(x.E, s, x.E.actions(s)[0]).state;
    for (const avg of [0, 60]) {
      const t = clone(s);
      t.show.ended.avgRating = avg;
      const r = apply(x.E, t, { type: 'proceed' });
      assert.equal(byType(r.events, 'sponsorBroken').length, 0, `seed ${seed}：結果でスポンサーが降りた（平均 ${avg}）`);
      assert.equal(x.E.view(r.state).result.nextBudgetPenalty, r1(s.borrow), `seed ${seed}：翌年の予算の減りが前借りの分と違う（平均 ${avg}）`);
      assert.equal(x.E.view(r.state).budget.left, x.E.view(s).budget.left);
      const n = x.E.actions(r.state).find((a) => a.type === 'nextYear');
      if (n) assert.equal(byType(apply(x.E, r.state, n).events, 'yearStarted')[0].budgetPenalty, r1(s.borrow));
      years += 1;
    }
  }
  assert.equal(years, 24);
});

// ---------------------------------------------------------------------------
// (2) 契約の前に見える。指名の決まり方
// ---------------------------------------------------------------------------

test('15.6 契約の前に、各社の縛りと指名の歌手の名前が見え、契約したあとも同じ。指名は別々の歌手で、契約しなかった社の指名は残らない', () => {
  const x = load();
  let seen = 0;
  // 指名が1社になったので（16.12）、同じ下限（60）に届くようにシードを 40 → 80 に広げた
  for (let seed = 1; seed <= 80; seed += 1) {
    const s = go(x.E, x.E.create({ seed }), 'sponsor');
    const options = optionsOf(x.E, s);
    assert.ok(options.length >= 4);
    const nominees = [];
    for (const o of options) {
      assert.ok(o.binds.length >= 1 && o.binds.length <= 2, `${o.name}：縛りは1つか2つ（${o.binds.length}）`);
      assert.ok(o.binds.every((b) => KINDS.includes(b.key) && b.text), `${o.name}：3種類でないか、文がない`);
      const nom = o.binds.find((b) => b.key === 'nominate');
      assert.equal(!!nom, !!o.nominee, `${o.name}：指名の縛りと指名の歌手がそろっていない`);
      assert.equal(!!nom, o.id === PACT, `${o.name}：指名を出すのは ${PACT}（ひかり自動車）だけ（16.12）`);
      if (!o.nominee) continue;
      nominees.push(o.nominee.singerId);
      assert.ok(nom.text.includes(nameIn(x.E, s, o.nominee.singerId)), `seed ${seed} ${o.name}：指名の歌手の名前が文にない（${nom.text}）`);
      assert.ok(!o.nominee.slot, `${o.name}：指名が曲順の枠を求めている（16.12 で、はじめの2組の枠に寄せた）`);
      seen += 1;
    }
    assert.equal(new Set(nominees).size, nominees.length, `seed ${seed}：同じ歌手を2社が指名した`);
    // 契約した社の分だけが残る
    for (const o of options) {
      const t = apply(x.E, contract(x.E, s, [o.id]), { type: 'proceed' }).state;
      assert.deepEqual(bindsOf(x.E, t).map((b) => [b.sponsorId, b.key, b.text]), o.binds.map((b) => [o.id, b.key, b.text]), `seed ${seed} ${o.name}：契約の前と後で縛りが違う`);
      const marked = plain(x.E.view(t).singers).filter((q) => q.nominatedBy).map((q) => [q.id, q.nominatedBy]);
      assert.deepEqual(marked, o.nominee ? [[o.nominee.singerId, o.id]] : [], `seed ${seed} ${o.name}：契約しなかった社の指名が残っている`);
    }
  }
  assert.ok(seen >= 60, `指名を見た数 ${seen}`);
});

test('15.6 指名の歌手は業種に合いそうな歌手から抽選で、ギャラが高め・安定度が低めの人に寄る（多数のシードの平均）', () => {
  const x = load();
  const { E, Dopa } = x;
  const sum = { n: 0, fee: 0, poolFee: 0, stab: 0, poolStab: 0 };
  // 指名が1社になったので（16.12）、同じ下限（500）に届くようにシードを 300 → 600 に広げた
  for (let seed = 1; seed <= 600; seed += 1) {
    const s = go(E, E.create({ seed }), 'sponsor');
    const singers = plain(E.view(s).singers);
    for (const o of optionsOf(E, s)) {
      if (!o.nominee) continue;
      const fit = Dopa.config.sponsor.industryFit[o.industry];
      const pool = singers.filter((q) => fit.genres.includes(q.genre) || fit.tiers.includes(q.tier));
      const who = singers.find((q) => q.id === o.nominee.singerId);
      assert.ok(pool.length === 0 || pool.includes(who), `seed ${seed} ${o.name}：業種に合わない歌手を指名した（${who.name}）`);
      if (!pool.length) continue;
      sum.n += 1;
      sum.fee += who.fee;
      sum.stab += who.stability;
      sum.poolFee += pool.reduce((a, q) => a + q.fee, 0) / pool.length;
      sum.poolStab += pool.reduce((a, q) => a + q.stability, 0) / pool.length;
    }
  }
  assert.ok(sum.n >= 500, `${sum.n}`);
  assert.ok(sum.fee >= sum.poolFee || sum.stab <= sum.poolStab, `ギャラも安定度も寄っていない：指名のギャラ ${(sum.fee / sum.n).toFixed(3)}（候補の平均 ${(sum.poolFee / sum.n).toFixed(3)}）・安定度 ${(sum.stab / sum.n).toFixed(1)}（${(sum.poolStab / sum.n).toFixed(1)}）`);
});

// ---------------------------------------------------------------------------
// (3) 声がけ会議を開いたとき
// ---------------------------------------------------------------------------

test('16.6・16.12 指名の歌手は8月の出演交渉（はじめの2組）を開くと選ばれている（予算が足りない年でも）。そのまま主ボタンで、どの会社も降りない。5月・9月の札には出ない', () => {
  const x = load();
  const { E } = x;
  const seen = { summer: 0, others: 0, poor: 0 };
  const nominees = (s) => bindsOf(E, s).filter((q) => q.key === 'nominate' && !q.off);
  for (let seed = 1; seed <= 60; seed += 1) {
    const want = [['s1', 's2'], ['s2', 's3'], ['s2'], ['s2', 's4'], ['s1', 's3']][seed % 5];
    let s = E.create({ seed });
    for (let year = 1; year <= 3; year += 1) {
      const label = `seed ${seed} ${year}年目`;
      for (const round of ['booking', 'summer', 'trend']) {
        // 足場：8月の回を開く前に、残りをほぼ0にする年も作る
        if (round === 'summer' && seed % 7 === 0) { s = withLeft(E, s, 0.1); seen.poor += 1; }
        s = toRound(E, s, round, want);
        const v = E.view(s).booking;
        assert.equal(E.actions(s)[0].type, 'proceed');
        const ids = P.bookingCards(E, s).map((c) => c.singerId);
        for (const b of nominees(s)) {
          if (round === 'summer') {
            const at = P.pickedSlots(E, s).filter((q) => q.singerId === b.singerId);
            assert.equal(at.length, 1, `${label}：指名の歌手が、開いたときに選ばれていない`);
            assert.ok(at[0].key === 'opener1' || at[0].key === 'opener2', `${label}：指名の歌手の枠がはじめの2組でない（${at[0].key}）`);
            assert.equal(P.bookingCard(E, s, b.singerId).pact.sponsorId, b.sponsorId);
            assert.deepEqual(plain(v.breaks), [], `${label}：開いたままで破っている`);
            seen.summer += 1;
          } else {
            assert.ok(!ids.includes(b.singerId), `${label}：${round} の回の札に指名の歌手がいる`);
            seen.others += 1;
          }
        }
        const r = P.closeBooking(E, s);
        assert.equal(byType(r.events, 'sponsorBroken').length, 0, `${label} ${round}：おすすめのまま閉じて降りた`);
        s = r.state;
      }
      s = go(E, s, 'result', want);
      if (!E.actions(s).some((a) => a.type === 'nextYear')) break;
      s = apply(E, s, { type: 'nextYear' }).state;
    }
  }
  assert.ok(seen.summer >= 40 && seen.others >= 80 && seen.poor >= 8, JSON.stringify(seen));
});

// ---------------------------------------------------------------------------
// (4) 演出の禁止
// ---------------------------------------------------------------------------

test('15.6 禁止の演出は選べない（理由が出る。おすすめにも入らず、押しても断られる）。縛りのない年は選べる', () => {
  // 足場：不祥事で先にスポンサーが降りないように、勝手に起きるものを止める
  const x = load(scaffold.quiet);
  const { E } = x;
  const ban = x.Dopa.config.sponsor.options.flatMap((o) => o.binds.filter((b) => b.key === 'stageBan').map((b) => ({ sponsorId: o.id, stage: b.stage })));
  assert.ok(ban.length >= 1);
  let free = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    for (const b of ban) {
      // 残りを多くして、値段では止まらないようにする
      const s = withLeft(E, go(E, E.create({ seed }), 'stage', [b.sponsorId]), 30);
      const o = E.view(s).stage.options.find((q) => q.id === b.stage);
      assert.deepEqual([o.banned, o.canPick, o.picked], [true, false, false], `seed ${seed}`);
      assert.ok(o.banReason, '理由がない');
      assert.ok(!plain(E.view(s).stage.recommended.ids).includes(b.stage));
      const acts = E.actions(s);
      assert.ok(!acts.some((a) => a.type === 'toggleStage' && a.stage === b.stage), `seed ${seed}：禁止の演出を選ぶ操作がある`);
      const r = E.apply(s, { type: 'toggleStage', stage: b.stage });
      assert.equal(r.events[0].type, 'rejected');
      assert.deepEqual(plain(r.state), plain(s), '断ったのに state が変わった');
      const t = withLeft(E, go(E, E.create({ seed }), 'stage', []), 30);
      const q = E.view(t).stage.options.find((p) => p.id === b.stage);
      assert.deepEqual([q.banned, q.banReason], [false, null]);
      assert.ok(q.picked || E.actions(t).some((a) => a.type === 'toggleStage' && a.stage === b.stage), `seed ${seed}：縛りがないのに選べない`);
      free += 1;
    }
  }
  assert.ok(free >= 20);
});

// ---------------------------------------------------------------------------
// (5) 4つの場面で破る
// ---------------------------------------------------------------------------

// 破った歩のあとの決まり（15.6・16.7・2節）
function afterBroken(x, state, sponsorId, label) {
  const E = x.E;
  const v = E.view(state);
  assert.ok(!bindsOf(E, state).some((b) => b.sponsorId === sponsorId), `${label}：撤退した社の縛りが残っている`);
  assert.ok(!v.singers.some((q) => q.nominatedBy === sponsorId), `${label}：撤退した社の指名が残っている`);
  assert.ok(!state.choices.sponsors.includes(sponsorId), `${label}：撤退した社が今年のスポンサーに残っている`);
  assert.deepEqual(plain(v.budget.lines).filter((l) => l.key === 'broken').map((l) => l.value), [-addOf(x, sponsorId)], `${label}：引く行`);
  const name = x.Dopa.config.sponsor.options.find((o) => o.id === sponsorId).name;
  const rows = state.feed.filter((f) => f.alert && f.text.includes(name) && f.delta === -addOf(x, sponsorId));
  assert.equal(rows.length, 1, `${label}：履歴の主な話がない`);
}

// 残りが0を割ったら、ケチ進行で0以上に戻すまで進めない
function mustCut(x, state, label) {
  const E = x.E;
  let s = state;
  assert.ok(E.view(s).budget.left < 0, `${label}：足場：残りが0を割っていない`);
  assert.equal(s.phase, 'cut', `${label}：0を割ったのにケチ進行でない（${s.phase}）`);
  assert.ok(!E.actions(s).some((a) => a.type === 'proceed'), `${label}：0を割ったまま先へ進める`);
  for (let n = 0; E.view(s).budget.left < 0; n += 1) {
    assert.ok(n < 60, `${label}：ケチ進行で0以上に戻れない（行き止まり）`);
    const acts = E.actions(s);
    assert.ok(acts.length, `${label}：操作がない`);
    s = apply(E, s, acts.find((a) => a.type === 'autoCut') || acts[0]).state;
  }
  if (s.phase === 'cut') s = apply(E, s, { type: 'proceed' }).state;
  assert.notEqual(s.phase, 'cut');
}

// 4つの場面の作り方：{ 契約する社, 操作の直前の state を作る }。poor は残りを少なくして、撤退で0を割る足場
const SCENES = {
  // ①8月の回で指名の歌手の札を外す（16.8「もう一度押すと空き」）。指名の行で別の人に入れ替えるのも
  bookingClear(x, seed) {
    const E = x.E;
    let s = toRound(E, E.create({ seed }), 'summer', [PACT]);
    const b = bindsOf(E, s).find((q) => q.key === 'nominate' && !q.off);
    if (!b) return null;
    assert.ok(P.bookingCard(E, s, b.singerId).picked, `seed ${seed}：指名の歌手が選ばれて開いていない`);
    s = P.toggle(E, s, b.singerId);
    return { s, sponsorId: PACT, action: { type: 'proceed' } };
  },
  bookingSwap(x, seed) {
    const E = x.E;
    let s = toRound(E, E.create({ seed }), 'summer', [PACT]);
    const b = bindsOf(E, s).find((q) => q.key === 'nominate' && !q.off);
    if (!b) return null;
    const card = P.bookingCard(E, s, b.singerId);
    const other = P.bookingCards(E, s).find((c) => c.row === card.row && c.singerId !== b.singerId && !c.picked);
    if (!other) return null; // 指名の行に、指名の歌手だけの年（顔ぶれが足りない年）
    s = P.toggle(E, s, other.singerId);
    if (P.bookingCard(E, s, b.singerId).picked) s = P.toggle(E, s, b.singerId); // 2組選ぶ行は、指名を外してから
    return { s, sponsorId: PACT, action: { type: 'proceed' } };
  },
  // ②打診で指名の歌手の声がけを取り消す
  release(x, seed) {
    const E = x.E;
    const s = go(E, E.create({ seed }), 'offer', [PACT]);
    const b = bindsOf(E, s).find((q) => q.key === 'nominate' && !q.off);
    if (!b) return null;
    return { s, sponsorId: PACT, action: { type: 'releaseBooking', singerId: b.singerId } };
  },
  // ③出演の要求（演歌・歌謡曲）が足りないまま発表する
  announce(x, seed) {
    const E = x.E;
    let s = go(E, E.create({ seed }), 'booking', ['s4']);
    s = P.toOffer(E, s, { pick: (t) => P.clearPicks(E, t) }).state; // 3回とも空ける
    const bind = bindsOf(E, s).find((q) => q.key === 'castCount');
    for (let n = 0; !E.actions(s).some((a) => a.type === 'proceed'); n += 1) {
      assert.ok(n < 500);
      const v = E.view(s);
      const hit = (id) => bind.genres.includes(v.singers.find((q) => q.id === id).genre);
      const offers = E.actions(s).filter((a) => a.type === 'offer' && a.fee === 'high');
      s = apply(E, s, offers.find((a) => !hit(a.singerId)) || offers[0]).state;
    }
    s = apply(E, s, { type: 'proceed' }).state;
    s = go(E, s, 'announce');
    const count = E.view(s).singers.filter((q) => (q.cast || q.dropped || q.suspended || q.retireAway) && bind.genres.includes(q.genre)).length;
    if (count >= bind.value) return null; // 当てはまらない歌手だけではそろわなかった年
    return { s, sponsorId: 's4', action: { type: 'proceed' } };
  },
};

for (const [name, make] of Object.entries(SCENES)) {
  test(`15.6・16.7 破ったらその場で撤退して協賛の額が減る（${name}）。押す前の見込みと同じ数。撤退で0を割ればケチ進行`, () => {
    // 足場：不祥事の撤退・降板などで場面が作れない年をなくす（勝手に起きるものを止める）
    const x = load(scaffold.quiet);
    const { E } = x;
    let n = 0;
    let poor = 0;
    for (let seed = 1; seed <= 40 && (n < 8 || poor < 3); seed += 1) {
      const made = make(x, seed);
      if (!made) continue;
      let { s } = made;
      const { sponsorId, action } = made;
      const f = foreseen(E, s, action);
      // 調整費・違約金で、先に別の形で0を割っている年は、このあとの比べに使わない
      assert.deepEqual(f.breaks.map((b) => b.sponsorId), [sponsorId], `seed ${seed} ${name}：押す前の見込みがない`);
      const low = seed % 2 === 0;
      if (low) s = withLeft(E, s, r1(E.view(s).budget.left - foreseen(E, s, action).after - 0.5));
      const r = act(E, s, action);
      const got = checkStep(x, s, action, r, `seed ${seed} ${name}`);
      assert.equal(got.broken.length, 1);
      afterBroken(x, r.state, sponsorId, `seed ${seed} ${name}`);
      n += 1;
      if (got.f.after < 0) {
        poor += 1;
        let t = r.state;
        // 打診の取り消しは打診の途中。打診を閉じたときにケチ進行になる
        if (t.phase === 'offer') {
          t = go(E, t, 'offer');
          while (!E.actions(t).some((a) => a.type === 'proceed')) t = apply(E, t, E.actions(t).find((a) => a.type === 'autoOffer')).state;
          t = apply(E, t, { type: 'proceed' }).state;
        }
        mustCut(x, t, `seed ${seed} ${name}`);
      }
    }
    assert.ok(n >= 8 && poor >= 3, `${name}：破った ${n}・0を割った ${poor}`);
  });
}

// 前の場面④（指名の歌手を曲順で枠から動かすと降りる）の代わり：指名は曲順の枠を問わない（16.12・D-094。指名は8月の出演交渉で声をかければ果たせる）
test('16.12 指名の歌手を曲順のどこへ動かしても、指名では降りない（曲順の画面の見込みにも出ない）', () => {
  const x = load(scaffold.quiet);
  const { E } = x;
  let n = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s = go(E, E.create({ seed }), 'order', [PACT]);
    const b = bindsOf(E, s).find((q) => q.key === 'nominate' && !q.off);
    if (!b) continue;
    const at = E.view(s).order.slots.findIndex((q) => q.singerId === b.singerId);
    assert.ok(at >= 0, `seed ${seed}：指名の歌手が出場者にいない`);
    for (let to = 0; to < E.view(s).order.slots.length; to += 1) {
      if (to === at) continue;
      const t = apply(E, s, { type: 'swap', a: Math.min(at, to), b: Math.max(at, to) }).state;
      assert.deepEqual(plain(E.view(t).order.breaks), [], `seed ${seed}：${to + 1}番目に動かすと降りる見込みが出る`);
      const r = apply(E, t, { type: 'proceed' });
      assert.equal(byType(r.events, 'sponsorBroken').length, 0, `seed ${seed}：${to + 1}番目に動かして降りた`);
      n += 1;
    }
  }
  assert.ok(n >= 60, `${n}`);
});

// ---------------------------------------------------------------------------
// (6) 二重に引かない・撤退した社の縛りは消える
// ---------------------------------------------------------------------------

test('15.6 撤退した社の縛りは消える：8月の出演交渉で降りた社は、もう一度は引かれず、禁止していた演出も選べるようになる。翌年に撤退の記録は残らない', () => {
  const x = load(scaffold.quiet);
  const { E } = x;
  let n = 0;
  for (let seed = 1; seed <= 20; seed += 1) {
    let s = toRound(E, E.create({ seed }), 'summer', ['s1', PACT]);
    const r = P.closeBooking(E, P.clearPicks(E, s));
    assert.deepEqual(plain(byType(r.events, 'sponsorBroken')).map((b) => b.sponsorId), [PACT], `seed ${seed}`);
    s = go(E, r.state, 'stage', null, (before, a, q) => assert.equal(byType(q.events, 'sponsorBroken').length, 0, `seed ${seed} ${before.phase}：撤退のあとにまた降りた`));
    const fire = x.Dopa.config.sponsor.options.find((o) => o.id === PACT).binds.find((b) => b.key === 'stageBan').stage;
    assert.equal(E.view(s).stage.options.find((o) => o.id === fire).banned, false, `seed ${seed}：撤退した社の禁止が残っている`);
    s = go(E, s, 'result', null, (before, a, q) => assert.equal(byType(q.events, 'sponsorBroken').length, 0, `seed ${seed} ${before.phase}：撤退した社がもう一度降りた`));
    const lines = plain(E.view(s).budget.lines).filter((l) => l.key === 'broken');
    assert.deepEqual(lines.map((l) => l.value), [-addOf(x, PACT)]);
    assert.deepEqual(plain(E.view(s).result.sponsorBroken).map((b) => b.sponsorId), [PACT]);
    n += 1;
    const next = E.actions(s).find((a) => a.type === 'nextYear');
    if (next) assert.deepEqual(plain(apply(E, s, next).state.broken), [], '翌年に撤退の記録が残っている');
  }
  assert.equal(n, 20);
});

// ---------------------------------------------------------------------------
// (7) プレイヤーのせいでないとき
// ---------------------------------------------------------------------------

test('15.6・16.5 指名の歌手が活動自粛・降板・引退で来ないときは、破ったことにしない（約束を守って進めれば、どの社も指名では降りない）。出演の要求は、来るはずだった歌手も数える', (t) => {
  const got = { suspended: 0, dropped: 0, retireAway: 0, counted: 0, years: 0 };
  const cases = [
    [scaffold.alwaysSuspend, scaffold.keepGoing],
    [scaffold.manyTroubles, scaffold.noSuspend, scaffold.keepGoing],
    [scaffold.allAnnounce, scaffold.neverComes, scaffold.noSuspend, scaffold.keepGoing],
  ];
  for (const [i, configure] of cases.entries()) {
    const x = load(...configure);
    const { E } = x;
    // 指名が1社になり、声をかけるのも8月になった（16.12）ので、指名の歌手が来なくなる場面が減った。下限はそのままに、指名のある組を多くして
    // シードを 50 → 300 に広げた
    for (let seed = 1; seed <= 300; seed += 1) {
      const want = [['s1', 's2'], ['s2', 's4'], ['s1', 's4'], ['s2', 's3']][seed % 4];
      let s = E.create({ seed: seed + i * 1000 });
      for (let year = 1; year <= 3; year += 1) {
        const away = new Set();
        s = go(E, s, 'result', want, (before, a, r) => {
          const label = `case ${i} seed ${seed} ${year}年目 ${before.phase}`;
          checkStep(x, before, a, r, label);
          for (const b of byType(r.events, 'sponsorBroken')) {
            assert.notEqual(b.bindKey, 'nominate', `${label}：約束を守ったのに、指名で降りた`);
          }
          const v = E.view(r.state);
          for (const row of bindsOf(E, r.state).filter((q) => q.key === 'nominate')) {
            const q = v.singers.find((p) => p.id === row.singerId);
            const kind = q.suspended ? 'suspended' : q.dropped ? 'dropped' : q.retireAway ? 'retireAway' : null;
            assert.equal(row.off, kind !== null, `${label}：来ない歌手の行の印（${q.name}・${kind}）`);
            if (row.off) assert.ok(row.offText, `${label}：理由の文がない`);
            if (kind && !away.has(q.id)) {
              away.add(q.id);
              got[kind] += 1;
            }
          }
          if (before.phase === 'announce' && a.type === 'proceed') {
            const pv = E.view(before);
            for (const row of pv.policy.binds.filter((q) => q.key === 'castCount')) {
              const match = (p) => (!row.genres.length || row.genres.includes(p.genre)) && (!row.tiers.length || row.tiers.includes(p.tier));
              const here = pv.singers.filter((p) => p.cast && match(p)).length;
              const all = pv.singers.filter((p) => (p.cast || p.dropped || p.suspended || p.retireAway) && match(p)).length;
              if (here < row.value && all >= row.value) {
                got.counted += 1;
                assert.ok(!byType(r.events, 'sponsorBroken').some((b) => b.sponsorId === row.sponsorId && b.bindKey === 'castCount'), `${label}：来られなくなった歌手を数えずに降りた`);
              }
            }
          }
        });
        got.years += 1;
        const next = E.actions(s).find((a) => a.type === 'nextYear');
        if (!next) break;
        s = apply(E, s, next).state;
      }
    }
  }
  t.diagnostic(JSON.stringify(got));
  assert.ok(got.suspended >= 10 && got.dropped >= 10 && got.retireAway >= 3 && got.counted >= 5, JSON.stringify(got));
});

// ---------------------------------------------------------------------------
// (8) おすすめのまま
// ---------------------------------------------------------------------------

test('16.6 おすすめのまま（主ボタン・おまかせ）で進めれば、指名は破られない（どの2社を契約しても、3年）', () => {
  const x = load();
  const { E } = x;
  const pairs = [['s1', 's2'], ['s1', 's3'], ['s1', 's4'], ['s2', 's3'], ['s2', 's4'], ['s3', 's4']];
  let years = 0;
  let nominated = 0;
  const other = [];
  // 指名が1社になったので（16.12）、同じ下限（指名 200）に届くようにシードを 120 → 200 に広げた
  for (let seed = 1; seed <= 200; seed += 1) {
    const want = pairs[seed % pairs.length];
    let s = E.create({ seed });
    for (let year = 1; year <= 3; year += 1) {
      s = go(E, s, 'result', want, (before, a, r) => {
        // 出演交渉は2回の proceed なので、閉じた歩（bookingClosed）で数える。指名を判定するのは8月の回だけ（16.12）
        if (byType(r.events, 'bookingClosed').some((e) => e.round === 'summer')) nominated += bindsOf(E, before).filter((q) => q.key === 'nominate').length;
        for (const b of byType(r.events, 'sponsorBroken')) {
          assert.notEqual(b.bindKey, 'nominate', `seed ${seed} ${year}年目 ${before.phase}：おすすめのまま進めて、指名を破った`);
          other.push(b.bindKey);
        }
      });
      years += 1;
      const next = E.actions(s).find((a) => a.type === 'nextYear');
      if (!next) break;
      s = apply(E, s, next).state;
    }
  }
  assert.ok(years >= 200 && nominated >= 200, `${years}年・指名 ${nominated}`);
  // 出演の要求も、おまかせはおおむね守る（指名の外で降りるのは、まれ）
  assert.ok(other.length <= years * 0.1, `指名の外で降りた ${other.length}/${years}`);
});

// ---------------------------------------------------------------------------
// (9) でたらめな操作
// ---------------------------------------------------------------------------

test('でたらめな操作（出演交渉の札の入れ外し・取り消し・打診・曲順の入れ替え・降板・ケチ進行）で4年遊んでも、例外・行き止まりがなく、判定は3つの場面だけで、見込みと同じ・1社1回・撤退した社の縛りは残らない', (t) => {
  const x = load(scaffold.keepGoing);
  const { E } = x;
  const FORWARD = ['advance', 'spinBudget', 'proceed', 'nextYear', 'toEnding', 'finish', 'perform'];
  const got = { booking: 0, release: 0, announce: 0, order: 0, cutAfter: 0, years: 0, two: 0 };
  // 2社が同時に降りる場面は少ない。T-708 で指名の入る行が変わって 120 では足りなくなったので 300、T-724（毎年ちがう企画会議で指名と当たりの出方が
  // 変わって 300 で2回）で 500（下限はそのまま）
  for (let seed = 1; seed <= 500; seed += 1) {
    let want = [];
    let yearBroken = [];
    const chooser = (s, acts, rnd) => {
      if (s.year > 4) {
        const out = acts.find((a) => a.type === 'retire') || acts.find((a) => a.type === 'toEnding');
        if (out) return out;
      }
      if (s.phase === 'sponsor') {
        const v = E.view(s).sponsor;
        const picked = v.options.filter((o) => o.picked).map((o) => o.id);
        const off = picked.find((id) => !want.includes(id));
        if (off) return { type: 'toggleSponsor', sponsor: off };
        const on = want.find((id) => !picked.includes(id));
        return on ? { type: 'toggleSponsor', sponsor: on } : { type: 'proceed' };
      }
      const forward = acts.filter((a) => FORWARD.includes(a.type));
      if (forward.length && rnd() < 0.7) return forward[0];
      return acts[Math.floor(rnd() * acts.length)];
    };
    const rnd = D.mulberry32(seed * 31 + 5);
    const pickWant = () => {
      const ids = ['s1', 's2', 's3', 's4'];
      const a = ids.splice(Math.floor(rnd() * ids.length), 1)[0];
      return [a, ids[Math.floor(rnd() * ids.length)]];
    };
    want = pickWant();
    D.playOne(E, {
      seed,
      maxSteps: D.STEP_CAP_LONG,
      chooser,
      onStep({ before, action, result }) {
        const label = `seed ${seed}`;
        assert.ok(!M.isRejected(result), `${label} ${before.phase} の ${action.type} が断られた`);
        const { f, broken } = checkStep(x, before, action, result, label);
        const after = result.state;
        if (action.type === 'nextYear') {
          yearBroken = [];
          want = pickWant();
        }
        for (const b of broken) {
          assert.ok(before.choices.sponsors.includes(b.sponsorId) && !after.choices.sponsors.includes(b.sponsorId), `${label}：契約していない社が降りた`);
          assert.ok(!yearBroken.includes(b.sponsorId), `${label}：同じ社が1年に2回降りた`);
          yearBroken.push(b.sponsorId);
          got[f.scene] += 1;
          if (E.view(after).budget.left < 0) got.cutAfter += 1;
        }
        if (broken.length === 2) got.two += 1;
        const v = E.view(after);
        const binds = plain(v.policy.binds);
        assert.ok(binds.every((b) => after.choices.sponsors.includes(b.sponsorId)), `${label}：契約していない・撤退した社の縛りがある`);
        const lines = plain(v.budget.lines).filter((l) => l.key === 'broken');
        assert.equal(lines.length, yearBroken.length, `${label} ${after.phase}：引く行の数`);
        assert.ok(Math.abs(lines.reduce((a, l) => a - l.value, 0) - yearBroken.reduce((a, id) => a + addOf(x, id), 0)) < EPS, `${label}：引いた合計`);
        if (after.phase === 'stage') {
          const banned = v.stage.options.filter((o) => o.banned);
          assert.ok(banned.every((o) => !o.picked), `${label}：禁止の演出が選ばれている`);
        }
        if (after.phase === 'result' && before.phase !== 'result') {
          got.years += 1;
          assert.deepEqual(plain(v.result.sponsorBroken).map((b) => b.sponsorId), yearBroken, `${label}：結果の撤退の一覧`);
          assert.equal(v.result.nextBudgetPenalty, r1(after.borrow), `${label}：翌年の予算の減りが前借りの分と違う`);
        }
      },
    });
  }
  t.diagnostic(JSON.stringify(got));
  // 曲順の確定は、判定の場面でなくなった（16.12・D-094。前の下限：order 10以上）
  assert.ok(got.booking >= 30 && got.release >= 10 && got.announce >= 10 && got.order === 0 && got.years >= 250 && got.cutAfter >= 5 && got.two >= 3, JSON.stringify(got));
});

// ---------------------------------------------------------------------------
// (10) 打診の前の「いま何組」（回451。企画書15.5「方針」・15.6 出演の要求）
// ---------------------------------------------------------------------------

test('15.5・15.6 出演の要求の「いま何組」は、打診の前でも声がけした歌手を数え、打診を開いたときの数と同じ（声がけ済みなのに 0組と出ない）', () => {
  const x = load();
  let years = 0;
  let counted = 0;
  for (let seed = 1; seed <= 40; seed += 1) {
    let t = go(x.E, x.E.create({ seed }), 'booking', ['s3', 's4']);
    let rows = null; // 打診を開く直前の「いま何組」
    let cut = false;
    // 16.12：出演交渉は3回。回のあいだの年の進行のたびに、声がけした歌手が数に入っていることを見る
    for (let n = 0; t.phase !== 'offer'; n += 1) {
      assert.ok(n <= D.STEP_CAP, `seed ${seed}：打診に着かない`);
      if (t.phase === 'cut') cut = true;
      if (t.phase === 'year') {
        const v = x.E.view(t);
        const booked = v.singers.filter((q) => q.booked);
        rows = v.policy.binds.filter((b) => b.key === 'castCount');
        for (const b of rows) {
          const hit = booked.filter((q) => (!b.genres.length || b.genres.includes(q.genre)) && (!b.tiers.length || b.tiers.includes(q.tier))).length;
          // 活動自粛になった声がけの歌手は booked から外れるが数には残る（プレイヤーのせいでない）ので、少なくとも booked の分
          assert.ok(b.count >= hit, `seed ${seed}：声がけ ${hit} 組が当てはまるのに ${b.count} 組`);
          counted += hit;
        }
      }
      t = apply(x.E, t, stepAction(x.E, t)).state;
    }
    if (cut) continue;
    const after = x.E.view(t).policy.binds.filter((b) => b.key === 'castCount');
    for (const b of after) {
      const was = rows.find((q) => q.sponsorId === b.sponsorId);
      assert.equal(b.count, was.count, `seed ${seed}：打診を開いたときの数 ${b.count} が、その前の ${was.count} と違う`);
    }
    years += 1;
  }
  assert.ok(years >= 30 && counted >= 30, `見た年 ${years}・声がけで当てはまった組 ${counted}`);
});
