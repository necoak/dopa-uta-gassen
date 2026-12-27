// 歌手の打診とお断り・出場歌手の発表のテスト（T-105。企画書2節「1年の流れ」・3節「打診とお断り」、D-012・D-020、
// docs/api.md 4節・4.4節・5節〜7節の offer・announce）。
// 期待する決まり（操作・イベントの並び・view の項目）は docs/api.md から写す。確率と額は config の仮の値なので、値そのものより決まりを見る。
// お断りの確率の式は config.offer.refusal から自分で足して確かめ、実際の抽選の割合は多数の乱数の状態で数える。
// 共通の完了条件 C6（純粋）・C7（actions は断られない）も、この2つの phase についてここで見る。

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noPreselect } = require('../helpers/engine.js');
// T-717（企画書16.8）：頼めるのは札の歌手だけ。「この歌手に頼む」足場は、withCard で札に入れてから頼む
const { cardsOf, cardOf, askable, withCard } = require('../helpers/offer.js');

// T-606（企画書15.3。docs/api.md 11.3 (r1')）：このファイルは actions()[0] で歩いて、T-605 までに決めたシードの場面（スポンサーなしの年・降板やケチ進行のある年など）を使う。
// おすすめを選んだ状態で開くと歩き方が変わるので、おすすめを選ばずに開くエンジンにする（noPreselect。見ていることは同じ。開いたときのおすすめは recommend-t606.test.mjs）
const Dopa = loadEngine();
noPreselect(Dopa.config);
const U = Dopa.engine;
const config = structuredClone(Dopa.config);
const plain = (v) => JSON.parse(JSON.stringify(v));
const r1 = (v) => Math.round(v * 10) / 10 + 0; // お金は 0.1億円で丸める（config.money.decimals）
const r2 = (v) => Math.round(v * 100) / 100 + 0; // 確率は 0.01 で丸める（config.offer.refusal.decimals）
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const NEED = config.cast.perTeam * 2; // docs/api.md 4節
const FEES = config.offer.fees.map((f) => f.key); // low・standard・high
const RATE = Object.fromEntries(config.offer.fees.map((f) => [f.key, f.rate]));
const REF = config.offer.refusal;

// 1つ目の出せる操作で、phase が want になるまで進める（打診の phase では先頭が autoOffer）
function until(state, want, steps = 800) {
  let s = state;
  for (let i = 0; i < steps && s.phase !== want; i += 1) s = U.apply(s, U.actions(s)[0]).state;
  assert.equal(s.phase, want);
  return s;
}
const toOffer = (seed) => until(U.create({ seed }), 'offer');

// テストの中だけで使う、決まった並びの乱数（エンジンの乱数とは別）
function lcg(seed) {
  let x = seed >>> 0 || 1;
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

const singerOf = (s, id) => s.singers.find((x) => x.id === id);
const rowOf = (s, id) => cardOf(U.view(withCard(Dopa, s, id)), id); // その歌手の札
const withRng = (s, k) => Object.assign({}, s, { rng: k });

// 乱数の状態を 1, 2, … と変えて、answer が出る最初の状態で打診した結果（返事を決めて状態を作るため）
function offerWith(s0, singerId, fee, answer) {
  const s = withCard(Dopa, s0, singerId);
  for (let k = 1; k < 5000; k += 1) {
    const r = U.apply(withRng(s, k), { type: 'offer', singerId, fee });
    if (r.events[0].answer === answer) return r;
  }
  throw new Error(`${singerId} の ${answer} が見つからない`);
}

// 断られる確率の目安を、config の式で自分で足す（docs/api.md 5節の暫定：勢いの分 ＋ 提示の分 ＋ 相性の分を足して上下を切る）
const SOUGHT = config.singer.traits.find((t) => t.key === 'soughtAfter').effect;
function expectedP(s, singer, fee) {
  let sum = r2(clamp((singer.buzz - REF.buzz.from) * REF.buzz.per, REF.buzz.min, REF.buzz.max));
  sum += REF.fee[fee];
  // T-617（企画書15.2a「引く手あまた」。docs/api.md 11.7 (u3)）：持ち味の分
  if (singer.trait === 'soughtAfter') sum += SOUGHT.refusal;
  for (const c of s.cast) {
    for (const rel of s.relations) {
      const pair = (rel.a === singer.id && rel.b === c.id) || (rel.b === singer.id && rel.a === c.id);
      if (pair) sum += REF.relation[rel.kind];
    }
  }
  return r2(clamp(sum, REF.range[0], REF.range[1]));
}

// 乱数の状態を n 通り変えて打診し、お断り・保留・承諾を数える
function tally(s0, singerId, fee, n = 3000) {
  const s = withCard(Dopa, s0, singerId);
  const out = { decline: 0, hold: 0, accept: 0, p: null };
  for (let k = 1; k <= n; k += 1) {
    const e = U.apply(withRng(s, k * 2654435761 >>> 0), { type: 'offer', singerId, fee }).events[0];
    out[e.answer] += 1;
    out.p = e.p;
  }
  out.rate = out.decline / n;
  return out;
}
// 二項分布の幅（4σ）で、数えた割合が p の近くか
function near(rate, p, n) {
  const sd = Math.sqrt((p * (1 - p)) / n);
  return Math.abs(rate - p) <= 4 * sd + 1e-9;
}

// ---------------------------------------------------------------------------
// 完了条件1：offer（返事のスロット1回）、承諾・保留・お断り
// ---------------------------------------------------------------------------

test('offer：開いたときの view（need・count・fees・last・rows・canProceed・blockers）と、actions の並び（先頭は autoOffer）', () => {
  const s = toOffer(3);
  const v = U.view(s);
  assert.equal(v.phase, 'offer');
  for (const k of ['need', 'count', 'fees', 'last', 'rows', 'canProceed', 'blockers']) assert.ok(k in v.offer, k);
  assert.equal(v.offer.need, NEED);
  assert.equal(v.offer.count, 0);
  assert.deepEqual(plain(v.offer.fees), config.offer.fees.map((f) => ({ key: f.key, label: f.label, rate: f.rate })));
  assert.equal(v.offer.last, null);
  assert.equal(v.offer.canProceed, false);
  assert.deepEqual(plain(v.offer.blockers), [config.offer.texts.need.replace('{n}', String(NEED))]);
  // T-717（企画書16.8。docs/api.md 12.9）：rows は空いている枠ごとに1行。札は1行に3枚まで（決まりは autumn-rows-*.test.mjs）
  assert.equal(v.offer.rows.length, NEED);
  for (const row of v.offer.rows) assert.ok(row.cards.length >= 1 && row.cards.length <= 3);
  for (const c of cardsOf(v)) {
    assert.equal(c.state, 'free');
    assert.deepEqual(Object.keys(c.refusal), FEES);
  }
  const acts = plain(U.actions(s));
  assert.deepEqual(acts[0], { type: 'autoOffer' });
  const want = [];
  for (const c of cardsOf(v)) for (const f of FEES) want.push({ type: 'offer', singerId: c.singerId, fee: f });
  assert.deepEqual(acts.slice(1), want);
  assert.equal(U.apply(s, { type: 'proceed' }).events[0].type, 'rejected', 'そろう前の proceed は断られる');
});

test('offer：承諾 → 出場者に入る（組は null）。提示した額が使ったお金に入り、offered の中身は docs/api.md 6節のとおり', () => {
  const s = toOffer(5);
  const id = U.view(s).singers[3].id;
  const before = U.view(s).budget;
  for (const fee of FEES) {
    const r = offerWith(s, id, fee, 'accept');
    assert.deepEqual(plain(r.events.map((e) => e.type)), ['offered'], '返事のスロット1回、イベントは offered だけ');
    const e = r.events[0];
    const amount = r1(singerOf(s, id).fee * RATE[fee]);
    assert.deepEqual(plain(e), { type: 'offered', singerId: id, fee, amount, p: rowOf(s, id).refusal[fee].p, answer: 'accept' });
    const row = withCard(Dopa, s, id).offers.rows.find((x) => x.cards.includes(id));
    assert.deepEqual(plain(r.state.cast), [{ id, fee: amount, feeKey: fee, team: null, place: row.key }]); // place は T-717（札の行の位置）
    const v = U.view(r.state);
    assert.equal(v.offer.count, 1);
    assert.equal(cardOf(v, id).state, 'cast');
    assert.deepEqual(plain(v.offer.last), { singerId: id, answer: 'accept', answerLabel: '承諾' });
    assert.equal(v.budget.spent, r1(before.spent + amount));
    assert.equal(v.budget.left, r1(before.left - amount));
    const line = v.budget.lines[v.budget.lines.length - 1];
    assert.deepEqual(plain(line), { key: 'singer', label: config.money.lineLabels.singer.replace('{name}', singerOf(s, id).name), value: -amount, singerId: id }); // singerId は T-707
    const sv = v.singers.find((x) => x.id === id);
    assert.equal(sv.cast, true);
    assert.equal(sv.team, null, 'D-020：打診では組を決めない');
    // もう頼めない（出場が決まった）
    assert.ok(!U.actions(r.state).some((a) => a.type === 'offer' && a.singerId === id));
    assert.equal(U.apply(r.state, { type: 'offer', singerId: id, fee }).events[0].type, 'rejected');
    assert.equal(r.state.counts.spins.offer, 1, '打診の返事のスロットを数える（docs/api.md 9.5節）');
  }
});

test('offer：保留 → もう一度頼める（actions に残る）。お断り → その年はもう頼めない（actions に出ない、送っても rejected）', () => {
  const s = toOffer(6);
  const id = U.view(s).singers[0].id;
  const held = offerWith(s, id, 'standard', 'hold');
  assert.equal(held.state.cast.length, 0);
  assert.equal(cardOf(U.view(held.state), id).state, 'held', '保留の札は残る');
  assert.equal(U.view(held.state).offer.last.answerLabel, '保留');
  assert.equal(U.view(held.state).budget.spent, U.view(s).budget.spent, '保留ではお金は動かない');
  for (const f of FEES) assert.ok(U.actions(held.state).some((a) => a.type === 'offer' && a.singerId === id && a.fee === f));
  const again = U.apply(held.state, { type: 'offer', singerId: id, fee: 'high' });
  assert.equal(again.events[0].type, 'offered');

  const declined = offerWith(s, id, 'low', 'decline');
  assert.equal(cardOf(U.view(declined.state), id).state, 'declined', '断られた札もその場に残る');
  assert.equal(U.view(declined.state).offer.last.answerLabel, 'お断り');
  assert.ok(!U.actions(declined.state).some((a) => a.singerId === id));
  for (const f of FEES) assert.equal(U.apply(declined.state, { type: 'offer', singerId: id, fee: f }).events[0].type, 'rejected');
  // 打診の phase を閉じたあとも、その年のうちは断った記録が残る（代役の候補から外すため。T-107）
  const closed = until(U.apply(declined.state, { type: 'autoOffer' }).state, 'stage');
  assert.ok(closed.offers.declined.includes(id));
});

test('offer：保留は1人に config.offer.holdLimit 回まで（使い切った歌手の返事は承諾かお断りだけ）', () => {
  assert.equal(config.offer.holdLimit, 1);
  const s = toOffer(7);
  const id = U.view(s).singers[2].id;
  const held = offerWith(s, id, 'standard', 'hold').state;
  const t = tally(held, id, 'standard', 1500);
  assert.equal(t.hold, 0, '2回目は保留にならない');
  assert.ok(t.accept > 0 && t.decline > 0);
  // 保留していない歌手は保留になることがある（hold の確率）
  const t0 = tally(s, id, 'standard', 1500);
  assert.ok(near(t0.hold / 1500, config.offer.hold, 1500), `保留の割合 ${t0.hold / 1500}`);
});

// ---------------------------------------------------------------------------
// 完了条件2：断られる確率の目安（勢い・提示・相性）と、実際の抽選
// ---------------------------------------------------------------------------

test('お断りの確率：rows[].refusal.<fee> は { amount, p, pLabel, reasons }。p は config の式（勢い ＋ 提示 ＋ 持ち味（引く手あまた。T-617）＋ 相性を足して上下を切る）、理由の文は config のひな形', () => {
  for (const seed of [1, 2, 3, 4]) {
    let s = toOffer(seed);
    // 何人か承諾させて、相性の分も入る状態にする
    const ids = U.view(s).singers.slice(0, 6).map((x) => x.id);
    for (const id of ids.slice(0, 3)) s = offerWith(s, id, 'high', 'accept').state;
    for (const row of askable(U.view(s))) {
      const singer = singerOf(s, row.singerId);
      for (const fee of FEES) {
        const ref = row.refusal[fee];
        // T-204 で leftAfter・over を後ろに足した（(v3)。中身は view-t204.test.mjs）
        assert.deepEqual(Object.keys(ref), ['amount', 'p', 'pLabel', 'reasons', 'leftAfter', 'over']);
        assert.equal(ref.amount, r1(singer.fee * RATE[fee]));
        assert.equal(ref.p, expectedP(s, singer, fee), `${row.singerId} ${fee}`);
        assert.equal(ref.pLabel, `${Math.round(ref.p * 100)}%`);
        // 理由：勢い（いつも）→ 提示（安く・上乗せのとき）→ 相性（出場が決まった相手ごと）
        assert.equal(ref.reasons[0].text, config.offer.texts.buzz.replace('{buzz}', String(singer.buzz)));
        let i = 1;
        if (REF.fee[fee] !== 0) {
          assert.deepEqual(plain(ref.reasons[1]), { text: config.offer.texts.fee[fee], delta: REF.fee[fee] });
          i = 2;
        }
        // T-617：引く手あまたの歌手は、提示のあとに持ち味の行（企画書15.2a。docs/api.md 11.7 (u3)）
        if (singer.trait === 'soughtAfter') {
          assert.deepEqual(plain(ref.reasons[i]), { text: config.offer.texts.soughtAfter, delta: SOUGHT.refusal });
          i += 1;
        }
        const rels = ref.reasons.slice(i);
        for (const x of rels) {
          const m = config.offer.texts.relation.replace('{name}', '(.+)').replace('{reason}', '(.+)');
          assert.match(x.text, new RegExp(`^${m.replace(/[（）]/g, (c) => `\\${c}`)}$`));
          assert.ok(x.delta === REF.relation.like || x.delta === REF.relation.dislike);
        }
        for (const x of ref.reasons) assert.ok(typeof x.text === 'string' && x.text.length > 0 && typeof x.delta === 'number');
      }
    }
  }
});

test('お断りの確率：view と actions は乱数を引かない（何度呼んでも state.rng と結果が変わらない）。offered の p は目安の p と同じ', () => {
  const s = toOffer(8);
  const json = JSON.stringify(s);
  const v1 = plain(U.view(s));
  for (let i = 0; i < 5; i += 1) {
    U.view(s);
    U.actions(s);
  }
  assert.equal(JSON.stringify(s), json);
  assert.deepEqual(plain(U.view(s)), v1);
  for (const row of cardsOf(v1).slice(0, 6)) {
    for (const fee of FEES) {
      const e = U.apply(s, { type: 'offer', singerId: row.singerId, fee }).events[0];
      assert.equal(e.p, row.refusal[fee].p);
    }
  }
});

test('お断りの抽選：多数の乱数の状態で、断られた割合が目安の p の近く（4σ の幅）', () => {
  const s = toOffer(9);
  let checked = 0;
  for (const row of cardsOf(U.view(s)).slice(0, 8)) {
    for (const fee of FEES) {
      const n = 2000;
      const t = tally(s, row.singerId, fee, n);
      assert.equal(t.p, row.refusal[fee].p);
      assert.ok(near(t.rate, t.p, n), `${row.singerId} ${fee}: 割合 ${t.rate} / p ${t.p}`);
      checked += 1;
    }
  }
  assert.equal(checked, 24);
});

test('お断りの向き：上乗せすると下がり、安くすると上がる（目安の p と、数えた割合の両方）', () => {
  const s = toOffer(10);
  let strict = 0;
  for (const row of cardsOf(U.view(s))) {
    const p = Object.fromEntries(FEES.map((f) => [f, row.refusal[f].p]));
    assert.ok(p.high <= p.standard && p.standard <= p.low, `${row.singerId} ${JSON.stringify(p)}`);
    if (p.high < p.standard && p.standard < p.low) strict += 1;
  }
  assert.ok(strict > 0);
  const id = cardsOf(U.view(s)).find((r) => r.refusal.high.p < r.refusal.standard.p && r.refusal.standard.p < r.refusal.low.p).singerId;
  const rate = Object.fromEntries(FEES.map((f) => [f, tally(s, id, f, 3000).rate]));
  assert.ok(rate.high < rate.standard && rate.standard < rate.low, JSON.stringify(rate));
});

test('お断りの向き：勢い（話題性）が高いほど断られやすい（目安の p と、数えた割合）', () => {
  const s0 = toOffer(11);
  const id = U.view(s0).singers[5].id;
  const base = withCard(Dopa, s0, id);
  const withBuzz = (b) => Object.assign({}, base, { singers: base.singers.map((x) => (x.id === id ? Object.assign({}, x, { buzz: b }) : x)) });
  const lo = withBuzz(35);
  const hi = withBuzz(80);
  const pLo = rowOf(lo, id).refusal.standard.p;
  const pHi = rowOf(hi, id).refusal.standard.p;
  assert.ok(pHi > pLo, `${pLo} → ${pHi}`);
  const a = tally(lo, id, 'standard', 3000).rate;
  const b = tally(hi, id, 'standard', 3000).rate;
  assert.ok(b > a, `${a} → ${b}`);
  assert.equal(rowOf(hi, id).refusal.standard.reasons[0].text, config.offer.texts.buzz.replace('{buzz}', '80'));
});

// 相性の相手がいる歌手を、種類ごとに1組探す（相手が出場に決まる前と後で比べるため）
function relationCase(kind) {
  for (let seed = 1; seed < 200; seed += 1) {
    const s = toOffer(seed);
    for (const rel of s.relations) {
      if (rel.kind !== kind) continue;
      // 相手が決まる前の p が上下の端に張り付いていないもの（動きが見えるもの）
      const p = rowOf(s, rel.a).refusal.standard.p;
      if (p + REF.relation[kind] > REF.range[0] && p + REF.relation[kind] < REF.range[1]) return { s, x: rel.a, y: rel.b, rel };
    }
  }
  throw new Error(kind);
}

for (const kind of ['dislike', 'like']) {
  test(`お断りの向き：${kind === 'dislike' ? '不仲の相手が出ると上がる' : '仲よしが出ると下がる'}（すでに出場が決まった歌手との相性。目安の p・理由の行・数えた割合）`, () => {
    const { s: s0, x, y, rel } = relationCase(kind);
    const s = withCard(Dopa, s0, [x, y]);
    const before = rowOf(s, x).refusal.standard;
    const after1 = offerWith(s, y, 'high', 'accept').state;
    const after = rowOf(after1, x).refusal.standard;
    assert.equal(after.p, r2(before.p + REF.relation[kind]), `${before.p} → ${after.p}`);
    const yName = singerOf(s, y).name;
    const line = after.reasons.find((r) => r.text === config.offer.texts.relation.replace('{name}', yName).replace('{reason}', rel.reason));
    assert.ok(line, '理由の行に相手の名前と相性の理由');
    assert.equal(line.delta, REF.relation[kind]);
    assert.ok(!before.reasons.some((r) => r.text.includes(yName)), '相手が決まる前は相性の行はない');
    // 保留やお断りの相手は数えない（すでに出場が決まった歌手だけ）
    const heldY = offerWith(s, y, 'standard', 'hold').state;
    assert.equal(rowOf(heldY, x).refusal.standard.p, before.p);
    const a = tally(s, x, 'standard', 3000).rate;
    const b = tally(after1, x, 'standard', 3000).rate;
    if (kind === 'dislike') assert.ok(b > a, `${a} → ${b}`);
    else assert.ok(b < a, `${a} → ${b}`);
  });
}

// ---------------------------------------------------------------------------
// 完了条件3：autoOffer（おまかせ）
// ---------------------------------------------------------------------------

// T-717（企画書16.8）：下の写しの「頼める歌手」は、頼める札の歌手だけ（askable）。
// おまかせのふつうの決め方（docs/api.md 5節の T-105 の中身）を view の数だけで写したもの：残りに収まる相場どおりの額の中で 人気 ÷ ギャラ の高い順、
// 収まらなければいちばん安い歌手。同じなら人気の高い順、顔ぶれの並び
function autoPickFrom(s) {
  const v = U.view(s);
  const left = v.budget.left;
  const index = Object.fromEntries(s.singers.map((x, i) => [x.id, i]));
  const free = askable(v).map((r) => Object.assign({ amount: r.refusal.standard.amount }, v.singers.find((x) => x.id === r.singerId)));
  const fits = free.filter((x) => x.amount <= left);
  if (fits.length) return fits.sort((a, b) => b.popularity / b.fee - a.popularity / a.fee || b.popularity - a.popularity || index[a.id] - index[b.id])[0].id;
  return free.sort((a, b) => a.amount - b.amount || b.popularity - a.popularity || index[a.id] - index[b.id])[0].id;
}

// T-729（企画書16.10「おまかせは、足りない世代を埋める人から選ぶ」。docs/api.md 12.11）：D-034 の「世代の分は1人だけ」を替えた。
// 足りない世代 ＝ 出場者の reach[g] の合計が show.shortfall.need に満たない世代。あるあいだは、ずっと世代の分の決め方で選ぶ：
//   決まっていない行から頼める札を1人ずつ選んだ組（相場どおりの額の合計が残りに収まるもの）のうち、全員が受けたときの足りなさ
//   Σ_g max(0, need − 届き方_g) ÷ need がいちばん小さい組（同じなら、前の行から順に、ふつうの決め方で前の人）を考え、その組の中で、
//   1人で足りなさをいちばん減らす歌手（同じならふつうの決め方の並び）。収まる組がない・だれも減らさないときは、ふつうの決め方
// D-096 (3)：遊ぶ人のおまかせは、おすすめの人に頼むように替わった（下の「おまかせ：」のテスト）。ここの決め方は、見込み（forecast.js）の中だけの軽いおまかせ casting.autoNext として
// 残る。だから、autoOffer の操作の代わりに lightAuto（同じことを軽い決め方でする写し）で見る
// 下の写しは view の札と state の reach だけから、組を総当たりして作る（エンジンの generationPick・lackCut・show.lackOf を使わない）
const COV_NEED = config.show.shortfall.need;
// 世代の分を外したエンジン（T-105 の選び方との比べ）
const G0 = (() => {
  const D = loadEngine();
  noPreselect(D.config); // T-606（上の注）
  D.casting.generationPick = () => null;
  return D;
})();
// 軽いおまかせで埋めた { state, events }（uta.js の autoOffer と同じイベントと state。選び方だけ casting.autoNext）
function lightAuto(D, state) {
  const s = D.util.clone(state);
  const rng = D.rng.create(s.rng);
  const events = [];
  D.casting.autoOffer(s, rng, (x) => {
    s.counts.spins.offer += 1;
    events.push(Object.assign({ type: 'offered' }, x));
    D.reasons.noteOffer(s);
  });
  s.rng = rng.save();
  return { state: s, events };
}

function coverageOf(s) {
  const out = config.generations.map(() => 0);
  for (const c of s.cast) singerOf(s, c.id).reach.forEach((v, g) => (out[g] += v));
  return out;
}
const lackSum = (cov) => cov.reduce((a, v) => a + Math.max(0, COV_NEED - v) / COV_NEED, 0);
const lackingOf = (s) => coverageOf(s).map((v, g) => (v < COV_NEED ? g : -1)).filter((g) => g >= 0);
const valueOrder = (s) => {
  const index = Object.fromEntries(s.singers.map((x, i) => [x.id, i]));
  return (a, b) => b.popularity / b.fee - a.popularity / a.fee || b.popularity - a.popularity || index[a.id] - index[b.id];
};
const cutOf = (s, x) => lackSum(coverageOf(s)) - lackSum(coverageOf(s).map((v, g) => v + x.reach[g]));
// 決まっていない行ごとの、頼める札の歌手 [{ x（state の歌手）, amount }]（ふつうの決め方の並び）
function openRows(s) {
  const order = valueOrder(s);
  return U.view(s)
    .offer.rows.filter((r) => r.filledBy === null)
    .map((r) => r.cards.filter((c) => c.state === 'free' || c.state === 'held').map((c) => ({ x: singerOf(s, c.singerId), amount: c.refusal.standard.amount })).sort((a, b) => order(a.x, b.x)));
}
// 世代の分の決め方で選ぶ組（いちばん足りなさの小さい組）と、その中で頼む歌手：{ list, lack, id } | null
function genPickFrom(s) {
  if (!lackingOf(s).length) return null;
  const { left } = U.view(s).budget;
  let best = null;
  const walk = (rows, list, cov, paid) => {
    if (!rows.length) {
      const lack = lackSum(cov);
      if (paid <= left + 1e-9 && (!best || lack < best.lack - 1e-9)) best = { list, lack };
      return;
    }
    for (const y of rows[0]) walk(rows.slice(1), list.concat([y.x]), cov.map((v, g) => v + y.x.reach[g]), paid + y.amount);
  };
  walk(openRows(s), [], coverageOf(s), 0);
  if (!best) return null;
  const order = valueOrder(s);
  const top = best.list.slice().sort((a, b) => (Math.abs(cutOf(s, b) - cutOf(s, a)) > 1e-9 ? cutOf(s, b) - cutOf(s, a) : order(a, b)))[0];
  return cutOf(s, top) > 1e-9 ? Object.assign(best, { id: top.id }) : null;
}

// おまかせの events を、写しの選び方で1つずつの offer（相場どおり）に写す。返すのは、写した最後の state と、世代の分で選んだ打診の数
function replayAuto(s, events) {
  let t = s;
  let gens = 0;
  for (const e of events) {
    const gen = genPickFrom(t);
    assert.equal(e.singerId, gen ? gen.id : autoPickFrom(t), gen ? '世代の分の決め方' : 'ふつうの決め方');
    const one = U.apply(t, { type: 'offer', singerId: e.singerId, fee: 'standard' });
    assert.deepEqual(plain(one.events), [plain(e)]);
    t = one.state;
    if (gen) gens += 1;
  }
  return { t, gens };
}

test('軽いおまかせ：1回で残りの枠を埋める（返事の抽選はある）。相場どおりで、足りない世代があるあいだはずっと世代の分の決め方。同じ打診を1つずつ出したのと同じ結果', () => {
  const seen = { differs: 0, gens: 0, normal: 0 };
  for (let seed = 1; seed <= 40; seed += 1) {
    let s = toOffer(seed);
    // 途中から：何人か手で打診してから、おまかせ
    if (seed % 2 === 0) s = U.apply(s, { type: 'offer', singerId: cardsOf(U.view(s))[0].singerId, fee: 'low' }).state;
    const r = lightAuto(Dopa, s);
    assert.ok(r.events.length >= NEED - s.cast.length);
    assert.ok(r.events.every((e) => e.type === 'offered' && e.fee === 'standard'));
    assert.equal(r.state.cast.length, NEED, `seed ${seed}`);
    assert.equal(r.state.phase, 'offer', 'おまかせのあとも offer のまま（proceed は別）');
    assert.deepEqual(plain(U.actions(r.state)), [{ type: 'proceed' }], 'そろったら proceed だけ（もう打診できない）');
    assert.equal(r.state.counts.spins.offer, s.counts.spins.offer + r.events.length);
    // 1つずつ写す：毎回、選び方のとおりの歌手で、同じ乱数を引く
    const { t, gens } = replayAuto(s, r.events);
    assert.deepEqual(plain(t), plain(r.state));
    if (r.events[0].singerId !== autoPickFrom(s)) seen.differs += 1;
    seen.gens += gens;
    seen.normal += r.events.length - gens;
  }
  assert.ok(seen.differs > 5 && seen.gens > 60 && seen.normal > 60, JSON.stringify(seen));
});

test('軽いおまかせ：世代を見ない選び方より、そろったあとの「足りなさ」が小さい（予算の少ない、8行の打診でも。seed 1〜200）', () => {
  const sum = { now: 0, before: 0, holes: 0, holesBefore: 0 };
  for (let seed = 1; seed <= 200; seed += 1) {
    const s = toOffer(seed);
    const [a, b] = [Dopa, G0].map((D) => lackSum(coverageOf(lightAuto(D, s).state)));
    sum.now += a;
    sum.before += b;
    sum.holes += a > 1e-9 ? 1 : 0;
    sum.holesBefore += b > 1e-9 ? 1 : 0;
  }
  assert.ok(sum.now < sum.before && sum.holes < sum.holesBefore, JSON.stringify(sum));
});

test('軽いおまかせ：足りない世代がなければ、ふつうの決め方（人気 ÷ ギャラ）と同じ歌手・同じ返事（世代の分を外したエンジンと同じ events と state）', () => {
  for (let seed = 1; seed <= 10; seed += 1) {
    const s0 = toOffer(seed);
    // 歌手を2人、全世代に強く届くようにして承諾させる（届き方が全世代 need 以上）
    const x = plain(s0);
    const ids = U.view(s0).singers.slice(-2).map((y) => y.id);
    for (const y of x.singers) if (ids.includes(y.id)) y.reach = y.reach.map(() => 1);
    let s = withCard(Dopa, x, ids);
    for (const id of ids) s = offerWith(s, id, 'standard', 'accept').state;
    assert.equal(lackingOf(s).length, 0, '届いていない世代がない');
    const a = lightAuto(Dopa, s);
    const b = lightAuto(G0, s);
    assert.deepEqual(plain(a.events), plain(b.events), `seed ${seed}`);
    assert.deepEqual(plain(a.state), plain(b.state));
    let t = s;
    for (const e of a.events) {
      assert.equal(e.singerId, autoPickFrom(t));
      t = U.apply(t, { type: 'offer', singerId: e.singerId, fee: 'standard' }).state;
    }
  }
});

test('軽いおまかせ：世代の分の歌手に断られた・保留されたとき、組を考え直して、また世代の分の決め方で選ぶ', () => {
  const seen = { decline: 0, hold: 0, changed: 0 };
  for (let seed = 1; seed <= 40; seed += 1) {
    const s0 = toOffer(seed);
    for (const answer of ['decline', 'hold']) {
      // 最初の打診（世代の分）の返事が answer になる乱数の状態を探す（1回だけの offer で探してから、おまかせにかける）
      const g1 = genPickFrom(s0);
      if (!g1) break;
      let k = 1;
      while (k < 3000 && U.apply(withRng(s0, k), { type: 'offer', singerId: g1.id, fee: 'standard' }).events[0].answer !== answer) k += 1;
      if (k >= 3000) continue;
      const s = withRng(s0, k);
      const r = lightAuto(Dopa, s);
      assert.deepEqual([r.events[0].singerId, r.events[0].answer], [g1.id, answer]);
      const after1 = U.apply(s, { type: 'offer', singerId: g1.id, fee: 'standard' }).state;
      const g2 = genPickFrom(after1);
      if (g2) {
        seen[answer] += 1;
        assert.equal(r.events[1].singerId, g2.id, `seed ${seed}（${answer} のあと）：世代の分の決め方`);
        if (g2.id !== g1.id) seen.changed += 1;
      }
    }
  }
  assert.ok(seen.decline >= 5 && seen.hold >= 5 && seen.changed >= 5, JSON.stringify(seen));
});

test('軽いおまかせ：世代の分を外したエンジンは T-105 の選び方（人気 ÷ ギャラ）と同じ。同じ打診を1つずつ出したのと同じ events と state', () => {
  for (let seed = 1; seed <= 40; seed += 1) {
    let s = toOffer(seed);
    if (seed % 2 === 0) s = U.apply(s, { type: 'offer', singerId: cardsOf(U.view(s))[0].singerId, fee: 'low' }).state;
    const r = lightAuto(G0, s);
    assert.equal(r.state.cast.length, NEED, `seed ${seed}`);
    let t = s;
    for (const e of r.events) {
      assert.equal(e.singerId, autoPickFrom(t), `seed ${seed}`);
      const one = G0.engine.apply(t, { type: 'offer', singerId: e.singerId, fee: 'standard' });
      assert.deepEqual(plain(one.events), [plain(e)]);
      t = one.state;
    }
    assert.deepEqual(plain(t), plain(r.state));
  }
});

// 出場者が若い世代にだけ届くようにし、上の世代に届く候補を1人だけ置く。その候補を先に頼み、届く世代を別の候補と入れかえると、選ぶ歌手も入れかわる。
// 世代の分を外した選び方は、届く世代を入れかえても同じ歌手
test('軽いおまかせ：届く世代を見る。足りない世代に届く歌手を先に頼み、届く世代を入れかえると頼む歌手も入れかわる', () => {
  const young = [1, 1, 1, 0, 0, 0, 0];
  const old = [0, 0, 0, 1, 1, 1, 1];
  const weak = [1, 1, 1, 0.05, 0.05, 0.05, 0.05];
  let tested = 0;
  for (let seed = 1; seed <= 12; seed += 1) {
    const s0 = toOffer(seed);
    const order = U.view(s0).singers.map((y) => y.id);
    const base = plain(s0);
    for (const y of base.singers) y.reach = weak.slice();
    // 人気の高い2人を若い世代にだけ届くようにして承諾させる
    const castIds = order.slice(0, 2);
    for (const y of base.singers) if (castIds.includes(y.id)) y.reach = young.slice();
    let s = base;
    for (const id of castIds) s = offerWith(s, id, 'standard', 'accept').state;
    assert.deepEqual(lackingOf(s), [3, 4, 5, 6]);
    s.money.meeting = r1(s.money.meeting + 10); // 予算で切れないようにして、届く世代だけを見る（予算は次のテスト）
    // 頼める札の、人気 ÷ ギャラの低いほうから2人（ふつうの決め方ではいちばんにならない）
    const normal = autoPickFrom(s);
    const list = openRows(s).flat().map((y) => y.x).filter((y) => y.id !== normal).sort(valueOrder(s)).reverse();
    const [y1, y2] = list;
    const make = (oldId) => {
      const x = plain(s);
      for (const y of x.singers) if (y.id === oldId) y.reach = old.slice();
      return x;
    };
    for (const y of [y1, y2]) {
      const x = make(y.id);
      const r = lightAuto(Dopa, x);
      assert.equal(r.events[0].singerId, y.id, `seed ${seed}：上の世代に届く歌手を先に頼む`);
      assert.equal(lightAuto(G0, x).events[0].singerId, normal);
      assert.deepEqual(plain(replayAuto(x, r.events).t), plain(r.state));
    }
    tested += 1;
  }
  assert.ok(tested >= 5, `確かめたシード ${tested}`);
});

// 企画書3節「おまかせで予算の中に収まる」：世代の分も、残りの行まで足して収まる組の中から選ぶ
test('軽いおまかせ：世代の分は、残りの行まで足した額が予算の残りに収まる組から選ぶ。収まる組がなければ、ふつうの決め方', () => {
  const seen = { same: 0, cheaper: 0, none: 0 };
  for (let seed = 1; seed <= 20; seed += 1) {
    const s0 = toOffer(seed);
    const rich = plain(s0);
    rich.money.meeting = r1(rich.money.meeting + 20);
    const free = genPickFrom(rich);
    for (const left of [6, 4.5, 4, 3.6, 3.4, 3.2, 3, 2, 0.3, 0.1]) {
      const s = plain(s0);
      s.money.meeting = r1(s.money.meeting - U.view(s).budget.left + left);
      const want = genPickFrom(s);
      assert.equal(lightAuto(Dopa, s).events[0].singerId, want ? want.id : autoPickFrom(s), `seed ${seed} 残り ${left}`);
      seen[!want ? 'none' : want.lack > free.lack + 1e-9 || want.list.some((x, i) => x.id !== free.list[i].id) ? 'cheaper' : 'same'] += 1;
    }
  }
  assert.ok(seen.same >= 5 && seen.cheaper >= 5 && seen.none >= 5, JSON.stringify(seen));
});

// ---- 遊ぶ人のおまかせとおすすめ（D-096 (3)。view の rows[].recommended・autoOffer） ----

// 行ごとの頼める札から1人ずつ選ぶ組の全部を、view と state の素の数から比べる：{ ways: [{ ids, kept, over, lack, stars }], best（約束 → 払える → 足りない世代の埋まり → ★の枚数で残った組） }
// lack は、出場者とその組の全員が出たときの、世代ごとの足りなさ（need に届かない分の割合。小数の誤差は6桁で落とす）の合計（D-097）
function plansOf(s) {
  const { need } = config.show.shortfall;
  const lackOf = (come) => Math.round(config.generations.reduce((a, x, g) => a + Math.max(0, need - come.reduce((b, y) => b + y.reach[g], 0)) / need, 0) * 1e6);
  const v = U.view(s);
  const rows = v.offer.rows.filter((r) => r.filledBy === null);
  const lists = rows.map((r) => {
    const list = r.cards.filter((c) => c.state === 'free' || c.state === 'held');
    const others = list.filter((c) => !s.retiring.some((x) => x.singerId === c.singerId)); // 引退を宣言した歌手は、ほかにいなければ
    return others.length ? others : list;
  });
  const demands = v.policy.binds.filter((b) => b.key === 'castCount');
  const fits = (b, x) => (!b.genres.length || b.genres.includes(x.genre)) && (!b.tiers.length || b.tiers.includes(config.tiers.filter((t) => x.appearances >= t.minAppearances).slice(-1)[0].key));
  const gone = s.singers.filter((x) => s.cast.some((c) => c.id === x.id) || s.dropouts.some((d) => d.singerId === x.id) || s.suspended.some((d) => d.singerId === x.id) || s.retiring.some((d) => d.singerId === x.id && d.away));
  let ways = lists.reduce((all, list) => all.flatMap((w) => list.map((c) => w.concat(c))), [[]]);
  ways = ways.map((w) => {
    const asked = w.map((c) => singerOf(s, c.singerId));
    const come = gone.concat(asked);
    return {
      ids: w.map((c) => c.singerId),
      lack: lackOf(s.cast.map((c) => singerOf(s, c.id)).concat(asked)),
      kept: demands.filter((b) => come.filter((x) => fits(b, x)).length >= b.value).length,
      over: Math.max(0, r1(w.reduce((a, c) => a + c.refusal.standard.amount, 0) - v.budget.left)),
      stars: w.filter((c) => c.reason.star).length,
    };
  });
  let best = ways;
  for (const of of [(w) => w.kept, (w) => -w.over, (w) => -w.lack, (w) => w.stars]) best = best.filter((w) => of(w) === Math.max(...best.map(of)));
  return { rows, ways, best };
}

test('おまかせ：おすすめは、約束が果たせる → 払える → 足りない世代がいちばん埋まる（D-097）→ ★の枚数がいちばん多い → 見込みがいちばん高い組（返事も入れて。全部の組と比べる）。おまかせは、おすすめの人に頼み、断られたら同じ決め方で決め直した人に頼む', (ctx) => {
  const E = loadEngine().engine; // おすすめのまま進めた年（声がけは6組。残りは2行）
  // ★の札がある行の数え方（D-099 (1)）：star ★の人が選ばれた、forced ★の札のどれに替えても約束・予算・世代のどれかが悪くなる（by はその内訳。1行で2つ以上のこともある）、
  // plain どれも悪くならないのに★でない人が選ばれた（線5%で見るのはこれだけ。left はその例）
  const seen = { rows: 0, star: 0, forced: 0, plain: 0, ties: 0, refused: 0, asked: 0, moved: 0, by: { kept: 0, over: 0, lack: 0 }, left: [] };
  for (let seed = 1; seed <= 150; seed += 1) {
    let s = E.create({ seed });
    while (s.phase !== 'offer') s = E.apply(s, E.actions(s)[0]).state;
    const auto = E.apply(s, { type: 'autoOffer' });
    let t = s;
    let plan = null;
    for (const e of auto.events) {
      const { rows, ways, best } = plansOf(t);
      const rec = rows.map((r) => r.recommended);
      const mine = best.find((w) => w.ids.join() === rec.join());
      assert.ok(mine, `seed ${seed}：${rec} は、約束・予算・世代・★の順でいちばんの組でない`);
      rows.forEach((r, i) => {
        seen.rows += 1;
        const stars = r.cards.filter((x) => ['free', 'held'].includes(x.state) && x.reason.star).map((x) => x.singerId);
        if (!stars.length) return;
        if (stars.includes(r.recommended)) {
          seen.star += 1;
          return;
        }
        // ほかの行はそのままで、この行だけを★の札に替えた組（全部の組 ways の中から探す）と比べる
        const swaps = ways.filter((w) => stars.includes(w.ids[i]) && w.ids.every((id, k) => k === i || id === rec[k]));
        const worse = swaps.map((w) => ['kept', 'over', 'lack'].filter((k) => (k === 'kept' ? w.kept < mine.kept : w[k] > mine[k])));
        if (swaps.length && worse.every((x) => x.length)) {
          seen.forced += 1;
          for (const k of new Set(worse.flat())) seen.by[k] += 1;
        } else {
          seen.plain += 1;
          if (seen.left.length < 5) seen.left.push({ seed, row: i, mine, swaps });
        }
      });
      if (best.length > 1 && best.length <= config.booking.recheck) {
        const chance = (ids) => Dopa.forecast.lookOffer(t, ids.map((id) => singerOf(t, id))).chance;
        assert.equal(chance(rec), Math.max(...best.map((w) => chance(w.ids))), `seed ${seed}`);
        seen.ties += 1;
      }
      // 頼む相手は、はじめのおすすめ（断られた・保留になった・約束がまだ足りないのに残りに約束の人がいないときは、決め直したおすすめ）の中の人
      const lacks = Dopa.binds.lacks(t).filter((x) => U.view(t).offer.demands.find((d) => d.sponsorId === x.bind.sponsorId).ok);
      if (plan && lacks.length && !plan.some((id) => lacks.some((x) => Dopa.binds.counts(x.bind, singerOf(t, id))))) plan = null;
      if (!plan) plan = rec;
      assert.ok(plan.includes(e.singerId), `seed ${seed}：${e.singerId} ${plan}`);
      const one = E.apply(t, { type: 'offer', singerId: e.singerId, fee: 'standard' });
      if (one.events[0].type === 'rejected') { // 先の人が受けて札が入れかわり、手では頼めなくなった（おまかせは、そのまま頼む。auto-t739 の A）
        assert.ok(!rows.some((r) => r.cards.some((c) => c.singerId === e.singerId)), `seed ${seed}`);
        seen.moved += 1;
        t = null;
        break;
      }
      assert.deepEqual(plain(one.events), [plain(e)]);
      t = one.state;
      plan = plan.filter((id) => id !== e.singerId);
      if (e.answer !== 'accept' || !plan.length) plan = null;
      if (e.answer !== 'accept') seen.refused += 1;
      seen.asked += 1;
    }
    if (t) assert.deepEqual(plain(t), plain(auto.state), '1つずつ頼んだのと同じ');
    assert.equal(auto.state.cast.length, NEED);
  }
  // 全体の割合（forced も入れる）も文に残す。線は★の人が選ばれた行の数の5%のまま
  const pct = (n) => `${((n / (seen.star + seen.forced + seen.plain)) * 100).toFixed(1)}%`;
  const note = `★のある行で★でない人：全体 ${pct(seen.forced + seen.plain)}（約束・予算・世代が先に決めた行 ${pct(seen.forced)}、残り ${pct(seen.plain)}） ${JSON.stringify(seen)}`;
  ctx.diagnostic(note);
  assert.ok(seen.star > 200 && seen.plain < seen.star * 0.05 && seen.ties > 40 && seen.refused > 40 && seen.moved < 8, note);
});

test('autoOffer：残りの予算に収まる歌手がいなければ、いちばん安い歌手で埋める（予算を超えてよい）', () => {
  let s = toOffer(12);
  // 残りを 0 にする（予算会議の額を減らす）
  s = Object.assign({}, s, { money: Object.assign({}, s.money, { meeting: r1(s.money.meeting - U.view(s).budget.left) }) });
  assert.equal(U.view(s).budget.left, 0);
  const r = U.apply(s, { type: 'autoOffer' });
  // どの行のおすすめも、行の中でいちばん安い人（約束も★も、払えることのあと。この足場には出演の要求がない）
  for (const row of U.view(s).offer.rows) {
    const cheapest = Math.min(...row.cards.map((x) => x.refusal.standard.amount));
    assert.equal(row.cards.find((x) => x.singerId === row.recommended).refusal.standard.amount, cheapest);
  }
  assert.ok(U.view(s).offer.rows.some((row) => row.recommended === r.events[0].singerId));
  assert.equal(lightAuto(Dopa, s).events[0].amount, Math.min(...cardsOf(U.view(s)).map((x) => x.refusal.standard.amount)), '軽いおまかせも');
  assert.equal(r.state.cast.length, NEED);
  assert.ok(U.view(r.state).budget.left < 0);
});

// ---------------------------------------------------------------------------
// 完了条件4：proceed はそろったとき。どんな打診の並びでもそろう
// ---------------------------------------------------------------------------

test('どんな打診の並びでもそろう：ランダムな打診（歌手・提示・保留した歌手への頼み直し）を多数回。お断りは「頼める歌手 − 残りの枠」より多くならない', () => {
  for (let seed = 1; seed <= 150; seed += 1) {
    const rand = lcg(seed * 31 + 7);
    let s = toOffer(seed);
    for (let i = 0; i < 400 && s.cast.length < NEED; i += 1) {
      const acts = U.actions(s).filter((a) => a.type === 'offer');
      const rows = Object.fromEntries(cardsOf(U.view(s)).map((x) => [x.singerId, x]));
      // ときどき、いちばん断られやすい打診（安い提示）を選ぶ
      const a = rand() < 0.4 ? acts.filter((x) => x.fee === 'low').sort((x, y) => rows[y.singerId].refusal.low.p - rows[x.singerId].refusal.low.p)[0] : acts[Math.floor(rand() * acts.length)];
      const r = U.apply(s, a);
      assert.equal(r.events[0].type, 'offered', 'actions の打診は断られない（C7）');
      s = r.state;
      const free = s.singers.length - s.cast.length - s.offers.declined.length;
      assert.ok(free >= NEED - s.cast.length, `seed ${seed}：頼める歌手 ${free} < 残りの枠 ${NEED - s.cast.length}`);
    }
    assert.equal(s.cast.length, NEED, `seed ${seed}`);
    const v = U.view(s);
    assert.equal(v.offer.canProceed, true);
    assert.deepEqual(plain(v.offer.blockers), []);
    assert.deepEqual(plain(U.actions(s)), [{ type: 'proceed' }]);
  }
});

test('そろえるための手当て：頼める歌手の数が残りの枠と同じになったら、お断りの確率は 0（理由の行に lastResort）。保留にもならない', () => {
  // みんな勢いを最大にして、断られやすくする
  let s = toOffer(13);
  s = Object.assign({}, s, { singers: s.singers.map((x) => Object.assign({}, x, { buzz: config.singer.statRange.buzz[1] })) });
  let sawLast = false;
  while (s.cast.length < NEED) {
    // 頼める札の先頭に、安い提示で頼み続ける
    const id = askable(U.view(s))[0].singerId;
    const free = s.singers.length - s.cast.length - s.offers.declined.length;
    const row = rowOf(s, id);
    if (free === NEED - s.cast.length) {
      sawLast = true;
      for (const f of FEES) {
        assert.equal(row.refusal[f].p, 0);
        assert.equal(row.refusal[f].pLabel, '0%');
        assert.equal(row.refusal[f].reasons[row.refusal[f].reasons.length - 1].text, config.offer.texts.lastResort);
      }
      const t = tally(s, id, 'low', 300);
      assert.equal(t.accept, 300, '断らず、保留にもしない');
    } else assert.ok(row.refusal.low.p > 0);
    s = U.apply(s, { type: 'offer', singerId: id, fee: 'low' }).state;
  }
  assert.ok(sawLast, '手当ての場面まで進んだ');
  assert.equal(s.offers.declined.length, s.singers.length - NEED);
});

test('proceed：出場者がそろったら eventClosed（delta は −出演料の合計）→ fed（お金の行）。そろう前は blockers に「あと n 組」', () => {
  let s = toOffer(14);
  s = U.apply(s, { type: 'offer', singerId: cardsOf(U.view(s))[1].singerId, fee: 'high' }).state;
  const v0 = U.view(s).offer;
  assert.equal(v0.canProceed, false);
  assert.deepEqual(plain(v0.blockers), [config.offer.texts.need.replace('{n}', String(NEED - s.cast.length))]);
  s = U.apply(s, { type: 'autoOffer' }).state;
  // T-106：残りが0を割ったまま閉じると cut に入る（下の完了条件5のテスト）。ここは0を割らないときの閉じ方を見るので、予算会議の額を足して残りを0以上にする
  if (U.view(s).budget.left < 0) s = Object.assign({}, s, { money: Object.assign({}, s.money, { meeting: r1(s.money.meeting - U.view(s).budget.left) }) });
  const left = U.view(s).budget.left;
  assert.ok(left >= 0);
  const r = U.apply(s, { type: 'proceed' });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed']);
  const sum = r1(s.cast.reduce((a, c) => a + c.fee, 0));
  const e = r.events[0];
  assert.equal(e.key, 'offer');
  assert.equal(e.next, 'year');
  assert.equal(e.delta, -sum);
  assert.equal(e.summary, config.feedTexts.offer.replace('{count}', String(NEED)).replace('{amount}', String(sum)));
  assert.deepEqual(plain(r.events[1].items[0]).kind, 'money');
  assert.equal(r.events[1].items[0].delta, -sum);
  assert.equal(U.view(r.state).budget.left, left, '出演料は承諾のときに入っているので、閉じても残りは変わらない');
  assert.equal(U.view(r.state).offer, null);
  // 年の進行に戻っても、出場者と組（null）は残る
  assert.equal(r.state.cast.length, NEED);
  assert.ok(r.state.cast.every((c) => c.team === null));
});

// ---------------------------------------------------------------------------
// 完了条件5：予算を超えても打診できる。0を割ったまま閉じたら cut に入る（T-105 では year に戻っていた。T-106 の完了条件6で cut に直した）
// ---------------------------------------------------------------------------

test('予算を超えても打診できる。残りが0を割ったまま閉じたら cut に入る（T-106）', () => {
  let s = toOffer(15);
  s = Object.assign({}, s, { money: Object.assign({}, s.money, { meeting: r1(s.money.meeting - U.view(s).budget.left + 0.5) }) });
  assert.equal(U.view(s).budget.left, 0.5);
  // 札の中の相場の高い人から、上乗せで打診していく
  for (let i = 0; i < 100 && s.cast.length < NEED; i += 1) {
    const id = askable(U.view(s)).sort((a, b) => b.refusal.high.amount - a.refusal.high.amount)[0].singerId;
    if (U.view(s).budget.left < 0) assert.ok(U.actions(s).some((a) => a.type === 'offer' && a.singerId === id), '0を割っても打診は出せる');
    const r = U.apply(s, { type: 'offer', singerId: id, fee: 'high' });
    assert.equal(r.events[0].type, 'offered');
    s = r.state;
  }
  s = U.apply(s, { type: 'autoOffer' }).state;
  const left = U.view(s).budget.left;
  assert.ok(left < 0);
  const r = U.apply(s, { type: 'proceed' });
  // docs/api.md 6節：eventClosed（next cut）→ fed → eventOpened（key cut、detail { need }）
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed', 'eventOpened']);
  assert.equal(r.events[0].key, 'offer');
  assert.equal(r.events[0].next, 'cut');
  assert.equal(r.events[2].key, 'cut');
  assert.equal(r.events[2].random, false);
  assert.deepEqual(plain(r.events[2].detail), { need: r1(-left) });
  assert.equal(r.state.phase, 'cut');
  assert.ok(r.state.done.includes('offer'), '打診は閉じている');
  assert.equal(U.view(r.state).cut.need, r1(-left));
  assert.ok(!U.actions(r.state).some((a) => a.type === 'proceed'), '0を割っているあいだは proceed が出ない');
});

// ---------------------------------------------------------------------------
// 完了条件6・7：出場歌手の発表（最初の組み分け・swapTeam・proceed・view）。D-020
// ---------------------------------------------------------------------------

function toAnnounce(seed) {
  const all = [];
  let s = U.create({ seed });
  for (let i = 0; i < 800 && s.phase !== 'announce'; i += 1) {
    const r = U.apply(s, U.actions(s)[0]);
    all.push({ before: s, events: r.events, after: r.state });
    s = r.state;
  }
  assert.equal(s.phase, 'announce');
  return { s, all };
}

test('D-020：打診から発表の前まで、出場者の組は null（view の singers[].team も null）', () => {
  const { all } = toAnnounce(16);
  for (const step of all) {
    if (step.after.phase === 'announce') continue;
    assert.ok(step.after.cast.every((c) => c.team === null));
    for (const x of U.view(step.after).singers) assert.equal(x.team, null);
  }
});

// T-120（D-034）でおまかせの選び方が変わり、シード 18 は発表の前に出場者が降板する（11組で組み分けになる）。
// 各組 perTeam 組を見るテストなので、発表の前に降板のないシードを 16 から順に4つ使う（見ていること＝最初の組み分けの決まりは同じ）
const NO_DROP_SEEDS = (() => {
  const out = [];
  for (let seed = 16; out.length < 4 && seed < 60; seed += 1) if (!(toAnnounce(seed).s.dropouts || []).length) out.push(seed);
  return out;
})();

test('announce：入るときに最初の組み分け（人気の高い順に朱組・銀組と交互）。eventOpened → slotsOpened { teams }', () => {
  assert.equal(NO_DROP_SEEDS.length, 4);
  for (const seed of NO_DROP_SEEDS) {
    const { s, all } = toAnnounce(seed);
    const last = all[all.length - 1];
    assert.deepEqual(plain(last.events.map((e) => e.type)).slice(-2), ['eventOpened', 'slotsOpened']);
    // 人気は、発表の日に着くまでの歩みの途中で動くことがある（momentum）ので、開いたあとの state の人気で並べる
    const index = Object.fromEntries(s.singers.map((x, i) => [x.id, i]));
    const ranked = s.cast.map((c) => singerOf(s, c.id)).sort((a, b) => b.popularity - a.popularity || index[a.id] - index[b.id]).map((x) => x.id);
    const want = plain({ shu: ranked.filter((_, i) => i % 2 === 0), gin: ranked.filter((_, i) => i % 2 === 1) });
    assert.deepEqual(plain(last.events[last.events.length - 1].teams), want);
    assert.equal(want.shu.length, config.cast.perTeam);
    assert.equal(want.gin.length, config.cast.perTeam);
    for (const c of s.cast) assert.equal(c.team, want.shu.includes(c.id) ? 'shu' : 'gin');
    const v = U.view(s);
    assert.deepEqual(plain(v.announce.teams), want);
    for (const x of v.singers) assert.equal(x.team, want.shu.includes(x.id) ? 'shu' : want.gin.includes(x.id) ? 'gin' : null);
  }
});

test('announce：発表で出場者の話題性が動く（全員に all、初出場に rookie、引く手あまたに effect.buzz（T-617））。出ない歌手は動かない。乱数を引かない', () => {
  for (const seed of [16, 20, 21]) {
    const { s, all } = toAnnounce(seed);
    const before = all[all.length - 1].before;
    // 開く前の歩みの途中の勢い・人気の上下は momentum のとおりなので、開いた歩みの momentum を先に当てる
    const moved = Object.fromEntries(before.singers.map((x) => [x.id, x.buzz]));
    for (const e of all[all.length - 1].events) if (e.type === 'momentum' && e.field === 'buzz') moved[e.singerId] = e.after;
    const range = config.singer.statRange.buzz;
    for (const x of s.singers) {
      const c = s.cast.find((y) => y.id === x.id);
      if (!c) {
        assert.equal(x.buzz, moved[x.id], `${x.id} は出ないので動かない`);
        continue;
      }
      const rookie = x.appearances < config.tiers[1].minAppearances;
      let d = config.announce.buzz.all + (rookie ? config.announce.buzz.rookie : 0);
      if (x.trait === 'soughtAfter') d += SOUGHT.buzz; // T-617：引く手あまた（企画書15.2a。11.7 (u3)）
      assert.equal(x.buzz, clamp(moved[x.id] + d, range[0], range[1]), x.id);
    }
    assert.ok(Object.values(config.announce.buzz).every((n) => n >= 0), '発表で話題性は上がる向き（企画書2節）');
  }
});

test('announce：view（teams・buzz・rookieCount・rivalReaction・outlook）。outlook と rivalReaction は乱数を引かない決まった物差し', () => {
  for (const seed of [16, 22, 23, 24, 25]) {
    const { s } = toAnnounce(seed);
    const json = JSON.stringify(s);
    const v = U.view(s);
    assert.deepEqual(Object.keys(v.announce), ['teams', 'buzz', 'rookieCount', 'rivalReaction', 'outlook', 'breaks', 'leftAfterBreaks']); // 後ろの2つは T-707（breaks-t707.test.mjs）
    const cast = s.cast.map((c) => singerOf(s, c.id));
    const buzz = Math.round(cast.reduce((a, x) => a + x.buzz, 0) / cast.length);
    assert.equal(v.announce.buzz, buzz);
    assert.equal(v.announce.rookieCount, cast.filter((x) => x.appearances < config.tiers[1].minAppearances).length);
    assert.equal(v.announce.rivalReaction, config.announce.rivalReactions.find((r) => buzz >= r.minBuzz).text);
    const pop = cast.reduce((a, x) => a + x.popularity, 0) / cast.length;
    const o = config.announce.outlook;
    const score = pop * o.weights.popularity + buzz * o.weights.buzz;
    const key = o.levels.find((l) => score >= l.min).key;
    assert.deepEqual(plain(v.announce.outlook), { key, label: config.outlooks.find((x) => x.key === key).label });
    for (let i = 0; i < 3; i += 1) assert.deepEqual(plain(U.view(s).announce), plain(v.announce));
    assert.equal(JSON.stringify(s), json, 'view は state を変えない（乱数も引かない）');
  }
  assert.deepEqual(config.outlooks.map((x) => [x.key, x.label]), [['low', '厳しい'], ['even', '五分五分'], ['high', '届きそう']]);
});

test('swapTeam：朱組の a と銀組の b を入れ替える。出すイベントは teamsSwapped だけ（selected は出さない）。各組の数は変わらない', () => {
  // 宿題 H-013 (1)：発表の前に降板がないシード（シード26は降板2件で、perTeam の確認が実行されなかった。T-706：シード25は活動自粛が起きるので24に替えた）
  const { s } = toAnnounce(24);
  assert.equal(s.dropouts.length, 0, 'このシードは発表の前に降板がない');
  const v = U.view(s).announce;
  const acts = plain(U.actions(s));
  assert.deepEqual(acts[0], { type: 'proceed' });
  const want = [];
  for (const a of v.teams.shu) for (const b of v.teams.gin) want.push({ type: 'swapTeam', a, b });
  assert.deepEqual(acts.slice(1), want);
  const a = v.teams.shu[0];
  const b = v.teams.gin[2];
  const r = U.apply(s, { type: 'swapTeam', a, b });
  assert.deepEqual(plain(r.events), [{ type: 'teamsSwapped', a, b }]);
  const t = U.view(r.state).announce.teams;
  assert.ok(t.gin.includes(a) && t.shu.includes(b));
  // 各組の数は入れ替えの前と同じ（T-107：発表の前に降板して枠を詰めた年は、組の数が perTeam とそろわないことがあるので、入れ替えの前の数と比べる）
  assert.equal(t.shu.length, v.teams.shu.length);
  assert.equal(t.gin.length, v.teams.gin.length);
  // 宿題 H-012 (1)・H-013 (1)：発表の前に降板がない年なら、組の数は perTeam のまま（入れ替えの前も後も）
  assert.equal(v.teams.shu.length, config.cast.perTeam);
  assert.equal(v.teams.gin.length, config.cast.perTeam);
  assert.equal(t.shu.length, config.cast.perTeam);
  assert.equal(t.gin.length, config.cast.perTeam);
  assert.equal(r.state.rng, s.rng, '乱数を引かない');
  // 向きが逆（a が銀組）、同じ組どうし、出場者でない歌手は断られる（例外を投げない）
  for (const bad of [{ type: 'swapTeam', a: b, b: a }, { type: 'swapTeam', a: v.teams.shu[0], b: v.teams.shu[1] }, { type: 'swapTeam', a, b: 'nobody' }]) {
    const x = U.apply(s, bad);
    assert.equal(x.events[0].type, 'rejected');
    assert.equal(x.state, s);
  }
  // 入れ替えたあと、もう一度入れ替えて戻せる
  const back = U.apply(r.state, { type: 'swapTeam', a: b, b: a });
  assert.deepEqual(plain(U.view(back.state).announce.teams.shu.slice().sort()), plain(v.teams.shu.slice().sort()));
});

test('announce の proceed：eventClosed（next year、summary は config のひな形と注目度）→ fed。組み分けは残る', () => {
  const { s } = toAnnounce(27);
  const s1 = U.apply(s, { type: 'swapTeam', a: U.view(s).announce.teams.shu[1], b: U.view(s).announce.teams.gin[1] }).state;
  const buzz = U.view(s1).announce.buzz;
  const r = U.apply(s1, { type: 'proceed' });
  assert.deepEqual(plain(r.events.map((e) => e.type)), ['eventClosed', 'fed']);
  assert.equal(r.events[0].key, 'announce');
  assert.equal(r.events[0].next, 'year');
  assert.equal(r.events[0].delta, 0);
  assert.equal(r.events[0].summary, config.feedTexts.announce.replace('{buzz}', String(buzz)));
  assert.equal(r.events[1].items[0].kind, 'event');
  assert.equal(r.state.phase, 'year');
  assert.deepEqual(plain(r.state.cast), plain(s1.cast));
  assert.equal(U.view(r.state).announce, null);
  // 次の年は出場者が空に戻る
  const next = until(r.state, 'result');
  const y2 = U.apply(next, { type: 'nextYear' }).state;
  assert.deepEqual(plain(y2.cast), []);
  assert.deepEqual(plain(y2.offers), { declined: [], holds: {}, last: null });
});

// ---------------------------------------------------------------------------
// C6・C7：打診と発表について、純粋・同じシードで同じ・actions は断られない・出せない操作は rejected
// ---------------------------------------------------------------------------

// 打診と発表では出せる操作から乱数で選び、ほかは先頭の操作で進める
function randomYear(seed, onStep) {
  const rand = lcg(seed * 7919 + 3);
  let s = U.create({ seed });
  for (let i = 0; i < 3000 && s.year === 1; i += 1) {
    const acts = U.actions(s);
    const a = s.phase === 'offer' || s.phase === 'announce' ? (rand() < 0.15 ? acts[0] : acts[Math.floor(rand() * acts.length)]) : acts[0];
    const r = U.apply(s, a);
    onStep(s, a, r);
    s = r.state;
  }
  assert.equal(s.year, 2);
}

test('C6・C7：打診と発表で、出せる操作はどれも断られず、apply は state を書き換えず、state は JSON で往復でき、同じ操作の並びなら同じ結果', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const log = [];
    randomYear(seed, (before, a, r) => {
      if (before.phase !== 'offer' && before.phase !== 'announce') return;
      const json = JSON.stringify(before);
      assert.notEqual(r.events[0].type, 'rejected', `${before.phase} ${JSON.stringify(a)}`);
      const again = U.apply(JSON.parse(json), a);
      assert.equal(JSON.stringify(before), json, 'apply が state を書き換えた');
      assert.deepEqual(plain(again.state), plain(r.state), '同じ state と操作なら同じ結果');
      assert.deepEqual(plain(again.events), plain(r.events));
      assert.deepEqual(JSON.parse(JSON.stringify(r.state)), plain(r.state));
      log.push(a);
    });
    assert.ok(log.length > 2);
  }
});

test('C7：打診と発表で出せない操作は rejected（例外を投げない）', () => {
  const s = toOffer(28);
  const id = cardsOf(U.view(s))[0].singerId;
  const bads = [
    { type: 'offer', singerId: id, fee: 'premium' },
    { type: 'offer', singerId: 'nobody', fee: 'standard' },
    { type: 'offer', singerId: id },
    { type: 'swapTeam', a: id, b: id },
    { type: 'proceed' },
    { type: 'advance' },
  ];
  for (const bad of bads) {
    const r = U.apply(s, bad);
    assert.equal(r.events[0].type, 'rejected', JSON.stringify(bad));
    assert.equal(r.state, s);
  }
  // T-717：頼める歌手でも、札にいなければ頼めない（行が決まると、その行のほかの頼める歌手の札はなくなる）
  const one = offerWith(s, id, 'high', 'accept').state;
  const hidden = Dopa.casting.available(one).find((x) => (cardOf(U.view(one), x.id) || { state: 'passed' }).state === 'passed').id; // 選ばなかった札は、うすく残るだけで押せない（D-096 (4)）
  assert.equal(U.apply(one, { type: 'offer', singerId: hidden, fee: 'standard' }).events[0].type, 'rejected');
  const full = U.apply(s, { type: 'autoOffer' }).state;
  for (const bad of [{ type: 'autoOffer' }, { type: 'offer', singerId: U.view(full).singers.find((x) => !x.cast).id, fee: 'standard' }]) {
    assert.equal(U.apply(full, bad).events[0].type, 'rejected', JSON.stringify(bad));
  }
  const { s: ann } = toAnnounce(28);
  for (const bad of [{ type: 'autoOffer' }, { type: 'offer', singerId: id, fee: 'standard' }]) assert.equal(U.apply(ann, bad).events[0].type, 'rejected');
});

test('乱数の順：打診で引く乱数は、1回の打診で1つ（autoOffer は offered の数だけ。docs/api.md 1節、uta.js の頭の注）', () => {
  for (const seed of [1, 2, 3]) {
    const s = toOffer(seed);
    const r = U.apply(s, { type: 'autoOffer' });
    const rng = Dopa.rng.create(s.rng);
    for (let i = 0; i < r.events.length; i += 1) rng.next();
    assert.equal(r.state.rng, rng.save());
  }
});
