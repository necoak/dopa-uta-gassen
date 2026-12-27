// エンジンの任意の残り（M5。T-502）のテスト。docs/api.md 7節「view の書き足し（M5。T-502）」の (o1)(o2)・
// 8.1節「choices の形の検査（M5。T-502）」、docs/backlog.md「T-502 の完了条件」の 1〜3・5。
// (o1) view.show.winner・winnerLabel：最後の組が歌い終えたあとは showEnded.winner・result.winner・result.winnerLabel と同じ。途中は両方 null。
//      出場者がそろった年（perTeam × 2 組）・1人降板して詰めた年 × 朱組の勝ち・銀組の勝ち・引き分け（シードはこのファイルの WINNER_SEEDS に固定。探し方は頭の注）
// (o2) view.budgetMeeting.leftAfter：回したあとは、そのまま proceed したあとの budget.left と同じ（seed 1〜50 の全部の年。1年目と
//      前の年の罰の行がある年を含む）。回す前は null
// (o3) resume：choices の形が違う run は null（sponsors がない・数・数の配列、theme が数 など）。正しい形の choices（年の途中の本物の
//      choices を入れたもの、遊んで作られる年の始めの run）は通る
// (c6) C6：足した項目について、view を何度呼んでも state とそのあとの apply の結果が変わらない。state の形は変えない（v は 1）

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine, noPreselect } = require('../helpers/engine.js');
const { noRules } = require('../helpers/plan.js'); // T-721（企画書16.9）

// T-606（企画書15.3。docs/api.md 11.3 (r1')）：このファイルは actions()[0] で歩いて、T-605 までに決めたシードの場面（スポンサーなしの年・降板やケチ進行のある年など）を使う。
// おすすめを選んだ状態で開くと歩き方が変わるので、おすすめを選ばずに開くエンジンにする（noPreselect。見ていることは同じ。開いたときのおすすめは recommend-t606.test.mjs）
const Dopa = loadEngine();
noPreselect(Dopa.config);
const U = Dopa.engine;
const S = Dopa.save;
const config = Dopa.config;
const plain = (v) => JSON.parse(JSON.stringify(v));
const json = (v) => JSON.stringify(v);

// 確率を書き換えた別のエンジン（このテストの中だけ。本物の config は変えない）
function engineWith(patch) {
  const D = loadEngine();
  noPreselect(D.config); // T-606（上の注）
  patch(D.config);
  return D;
}
function noNews(c) {
  c.news.boom.prob = 0;
  c.news.scandal.prob = 0;
}
function noTrouble(c) {
  c.trouble.light.prob = 0;
  c.trouble.heavy.dayCap = 0;
  c.trouble.suspension.rate = 0; // T-706：活動自粛も止める
}
// 重いトラブル（降板）が毎日必ず起きる（1年に1回まで）。軽いトラブルは止める
function heavy1(c) {
  c.trouble.light.prob = 0;
  Object.assign(c.trouble.heavy, { base: 1, min: 1, max: 1, dayCap: 1, maxPerYear: 1 });
}

// ---------------------------------------------------------------------------
// (o1) view.show.winner・winnerLabel
// ---------------------------------------------------------------------------

// 方針：降板は詰める（perTeam × 2 − 1 組にする）、ほかは actions の先頭
function policy(acts) {
  return acts.find((a) => a.type === 'shrink') || acts[0];
}

// 足場のシード（T-502 で探して固定した。上の2つのエンジンで seed 1〜400 の1年目を policy で遊び、本番の勝ち組ごとに若いシードを選んだ。
// T-502：12組：朱組 203・銀組 177・引き分け 20 シード。11組：朱組 261・銀組 114・引き分け 25 シード。シードは 12：{ shu: 3, gin: 1, draw: 2 }、11：{ shu: 1, gin: 2, draw: 13 }。
// T-602（15.1。出場8組）で同じ探し方で探し直した：8組：朱組 180・銀組 199・引き分け 21 シード。7組：朱組 277・銀組 95・引き分け 28 シード。
// T-617（15.2a。最初の顔ぶれが名物歌手になり乱数の順が変わった）で同じ探し方で探し直した：8組：朱組 162・銀組 201・引き分け 37 シード。
// 7組：朱組 270・銀組 108・引き分け 22 シード。前のシード 8組 { shu: 1, gin: 3, draw: 62 }・7組 { shu: 1, gin: 9, draw: 7 }）
// T-617 の2回目（15.2a の持ち味の効き目と名物歌手の数値の調整で、出来・相場・届く世代が変わった）で同じ探し方で探し直した：8組：朱組 191・銀組 176・
// 引き分け 33 シード。7組：朱組 267・銀組 106・引き分け 27 シード。前のシード 8組 { shu: 1, gin: 5, draw: 2 }・7組 { shu: 2, gin: 1, draw: 71 }
// T-701（企画書16.1。育成スピンがなくなり乱数の順が変わった）で同じ探し方で探し直した：8組：朱組 201・銀組 167・引き分け 32 シード。
// 7組：朱組 277・銀組 100・引き分け 23 シード。前のシード 8組 { shu: 1, gin: 2, draw: 7 }・7組 { shu: 1, gin: 4, draw: 15 }
// T-703（企画書16.2。スポンサー営業が5月19日へ動き、声がけ会議の日が増えて乱数の順が変わった）で同じ探し方で探し直した（声がけなしの年）：8組：朱組 185・銀組 186・
// 引き分け 29 シード。7組：朱組 282・銀組 100・引き分け 18 シード。前のシード 8組 { shu: 3, gin: 1, draw: 25 }・7組は同じ
// T-704（企画書16.4。声がけ会議のあとの抽選に急上昇が入って乱数の順が変わった）で同じ探し方で探し直した：8組：朱組 175・銀組 194・引き分け 31 シード。
// 7組：朱組 283・銀組 96・引き分け 21 シード。前のシード 8組 { shu: 5, gin: 1, draw: 13 }・7組 { shu: 2, gin: 1, draw: 5 }
// T-716（企画書16.8。急上昇の相手の引き方が変わった）で同じ探し方で探し直した：8組：朱組 182・銀組 187・引き分け 31 シード。
// 7組：朱組 274・銀組 102・引き分け 24 シード。前のシード 8組 { shu: 1, gin: 4, draw: 26 }・7組 { shu: 1, gin: 3, draw: 20 }
// T-717（企画書16.8。おまかせが頼む相手が札の中だけになり、最初の曲順が行の位置になった）で同じ探し方で探し直した：8組：朱組 180・銀組 183・引き分け 37 シード。
// 7組：朱組 269・銀組 101・引き分け 30 シード。前のシード 8組 { shu: 3, gin: 1, draw: 2 }・7組 { shu: 2, gin: 1, draw: 20 }
// T-721（企画書16.9。企画の決まり（noRules で止める）と司会・春の候補が変わった）で同じ探し方で探し直した：8組：朱組 183・銀組 186・引き分け 31 シード。
// 7組：朱組 272・銀組 98・引き分け 30 シード。前のシード 8組 { shu: 3, gin: 1, draw: 8 }・7組 { shu: 1, gin: 3, draw: 15 }
// T-723（予算会議の当たりやすさが変わった）で同じ探し方で探し直した：8組：朱組 181・銀組 189・引き分け 30 シード。7組：朱組 277・銀組 94・引き分け 29 シード。
// 前のシード 8組 { shu: 3, gin: 1, draw: 4 }・7組 { shu: 1, gin: 3, draw: 22 }
// T-729（企画書16.10。おまかせが世代を埋める人から頼むようになった）で同じ探し方で探し直した：8組：朱組 173・銀組 203・引き分け 24 シード。
// 7組：朱組 256・銀組 112・引き分け 32 シード。前のシード 8組 { shu: 2, gin: 1, draw: 4 }・7組 { shu: 1, gin: 3, draw: 15 }
// T-734（企画書16.12。出演交渉が3回になり、打診が10月10日へ動いて乱数の順が変わった）で同じ探し方で探し直した：8組：朱組 203・銀組 170・引き分け 27 シード。
// 7組：朱組 294・銀組 86・引き分け 20 シード。前のシード 8組 { shu: 1, gin: 2, draw: 45 }・7組 { shu: 4, gin: 1, draw: 2 }
// T-735（D-096 (3)。おまかせがおすすめの人に頼むようになった）で同じ探し方で探し直した：8組：朱組 177・銀組 182・引き分け 41 シード。7組：朱組 272・銀組 104・引き分け 24 シード。
// 前のシード 8組 { shu: 1, gin: 2, draw: 11 }・7組 { shu: 1, gin: 3, draw: 4 }
// T-739（値と D-097）で同じ探し方で探し直した：8組の朱組だけ 3 → 4
const FULL = config.cast.perTeam * 2;
const WINNER_SEEDS = {
  [FULL]: { shu: 4, gin: 1, draw: 2 },
  [FULL - 1]: { shu: 2, gin: 1, draw: 7 },
};

// 1年目を本番の前まで進め、本番の1組ごとに view.show の winner・winnerLabel を見て、最後の組のあと showEnded と result と比べる
function checkWinner(D, seed, label) {
  const E = D.engine;
  let s = E.create({ seed });
  for (let i = 0; i < 20000 && s.phase !== 'show' && s.year === 1; i += 1) s = E.apply(s, policy(E.actions(s))).state;
  assert.equal(s.phase, 'show', label);
  const n = s.order.length;
  let ended = null;
  for (let i = 0; i < n; i += 1) {
    const vs = E.view(s).show;
    assert.equal(vs.done, false, label);
    assert.equal(vs.winner, null, `${label} ${i}組目の前`);
    assert.equal(vs.winnerLabel, null, `${label} ${i}組目の前`);
    const r = E.apply(s, { type: 'perform' });
    s = r.state;
    ended = r.events.find((e) => e.type === 'showEnded') || null;
    assert.equal(!!ended, i === n - 1, `${label} showEnded は最後の組のときだけ`);
  }
  const vs = E.view(s).show;
  assert.equal(vs.done, true, label);
  assert.equal(vs.winner, ended.winner, `${label} showEnded.winner と同じ`);
  assert.equal(vs.winnerLabel, D.config.feedTexts.winners[ended.winner], `${label} config.feedTexts.winners の文`);
  assert.ok(vs.winnerLabel.length > 0, label);
  // 歌い終えたあとは何度見ても同じ（actions は proceed だけ）
  assert.deepEqual(plain(E.actions(s)), [{ type: 'proceed' }], label);
  assert.equal(E.view(s).show.winner, vs.winner, label);
  // proceed したあとの result と同じ
  const res = E.apply(s, { type: 'proceed' }).state;
  assert.equal(res.phase, 'result', label);
  const vr = E.view(res).result;
  assert.equal(vs.winner, vr.winner, `${label} result.winner と同じ`);
  assert.equal(vs.winnerLabel, vr.winnerLabel, `${label} result.winnerLabel と同じ`);
  return { n, winner: vs.winner };
}

test('(o1) show.winner・winnerLabel：出場者がそろった年（perTeam × 2 組。T-602 から8組、前は12組）・1人降板して詰めた年、朱組の勝ち・銀組の勝ち・引き分けのそれぞれで、歌い終えたあとは showEnded・result と同じ、途中は null', () => {
  const engines = {
    [FULL]: engineWith((c) => (noNews(c), noTrouble(c), noRules(c))),
    [FULL - 1]: engineWith((c) => (noNews(c), heavy1(c), noRules(c))),
  };
  for (const [count, D] of Object.entries(engines)) {
    for (const [winner, seed] of Object.entries(WINNER_SEEDS[count])) {
      const label = `${count}組・${winner}・seed ${seed}`;
      const r = checkWinner(D, seed, label);
      assert.equal(r.n, Number(count), `足場：${label} の組の数`);
      assert.equal(r.winner, winner, `足場：${label} の勝ち組`);
    }
  }
});

test('(o1) 本物の config でも、本番の view.show.winner は歌い終えるまで null、歌い終えたら result.winner と同じ（seed 1〜10、2年分）', () => {
  let ended = 0;
  for (let seed = 1; seed <= 10; seed += 1) {
    let s = U.create({ seed });
    let last = null;
    for (let i = 0; i < 40000 && s.year <= 2 && !s.finished; i += 1) {
      if (s.phase === 'show') {
        const vs = U.view(s).show;
        if (vs.done) {
          assert.ok(['shu', 'gin', 'draw'].includes(vs.winner), `seed ${seed}`);
          assert.equal(vs.winner, s.show.ended.winner, `seed ${seed}`);
          last = vs;
        } else {
          assert.equal(vs.winner, null, `seed ${seed}`);
          assert.equal(vs.winnerLabel, null, `seed ${seed}`);
        }
      }
      if (s.phase === 'result' && last) {
        const vr = U.view(s).result;
        assert.equal(last.winner, vr.winner, `seed ${seed}`);
        assert.equal(last.winnerLabel, vr.winnerLabel, `seed ${seed}`);
        ended += 1;
        last = null;
      }
      s = U.apply(s, Dopa.sim.decide(s, seed % 2 ? 'balanced' : 'popular')).state;
    }
  }
  assert.ok(ended >= 15, `足場：歌い終えた本番が少ない（${ended}）`);
});

// ---------------------------------------------------------------------------
// (o2) view.budgetMeeting.leftAfter
// ---------------------------------------------------------------------------

test('(o2) budgetMeeting.leftAfter：回す前は null、回したあとはそのまま proceed したあとの budget.left と同じ（seed 1〜50 の全部の年。1年目と罰の行がある年を含む）', () => {
  let spun = 0;
  let before = 0;
  let firstYear = 0;
  let penalty = 0;
  for (let seed = 1; seed <= 50; seed += 1) {
    const pol = seed % 2 ? 'balanced' : 'popular';
    let s = U.create({ seed });
    for (let i = 0; i < 60000 && !s.finished; i += 1) {
      // T-707（企画書15.6）：罰の行は前借りの年の次の年だけになり、めったに出ない（前は条件を落とした年の次の年も）。足場として、2年目に去年の前借りを持たせる
      if (s.phase === 'budget' && s.year === 2 && !s.meeting.spun && !s.budgetPenalty) s = Object.assign(plain(s), { budgetPenalty: 1.3 });
      if (s.phase === 'budget') {
        const bm = U.view(s).budgetMeeting;
        assert.equal(Object.keys(bm)[Object.keys(bm).length - 1], 'leftAfter', 'leftAfter は budgetMeeting の最後のキー');
        if (!s.meeting.spun) {
          assert.equal(bm.spun, false);
          assert.equal(bm.leftAfter, null, `seed ${seed} ${s.year}年目 回す前`);
          before += 1;
        } else {
          const after = U.apply(s, { type: 'proceed' });
          const left = U.view(after.state).budget.left;
          assert.equal(bm.leftAfter, left, `seed ${seed} ${s.year}年目`);
          assert.equal(bm.leftAfter, Dopa.money.left(after.state.money), `seed ${seed} ${s.year}年目`);
          assert.equal(bm.leftAfter, Dopa.money.round(bm.leftAfter), `seed ${seed} 丸め`);
          spun += 1;
          if (s.year === 1) firstYear += 1;
          if (Dopa.money.round(s.budgetPenalty || 0) > 0) {
            penalty += 1;
            assert.ok(after.state.money.adjust.some((x) => x.key === 'penalty'), `足場：seed ${seed} ${s.year}年目 罰の行がない`);
            assert.ok(bm.leftAfter < bm.amount, `seed ${seed} ${s.year}年目 罰の行が引かれていない`);
          }
        }
      } else {
        const bm = U.view(s).budgetMeeting;
        assert.equal(bm, null, `seed ${seed} ${s.phase}`);
      }
      s = U.apply(s, Dopa.sim.decide(s, pol)).state;
    }
  }
  assert.equal(firstYear, 50, '足場：1年目の予算会議');
  assert.equal(before, spun, '足場：回す前と回したあとを同じ数だけ見る');
  assert.ok(penalty >= 10, `足場：罰の行がある年が少ない（${penalty}）`);
});

test('(o2) budgetMeeting.leftAfter：罰の額を組み立てた state でも、proceed したあとの budget.left と同じ（額 − 罰。罰が額を超えると負）', () => {
  let s = U.create({ seed: 4 });
  for (let i = 0; i < 1000 && s.phase !== 'budget'; i += 1) s = U.apply(s, { type: 'advance' }).state;
  assert.equal(s.phase, 'budget');
  s = U.apply(s, { type: 'spinBudget' }).state;
  const amount = s.meeting.amount;
  for (const p of [0, 0.5, 1.23, amount, amount + 2]) {
    const x = plain(s);
    x.budgetPenalty = p;
    const bm = U.view(x).budgetMeeting;
    const after = U.apply(x, { type: 'proceed' }).state;
    assert.equal(bm.leftAfter, U.view(after).budget.left, `罰 ${p}`);
    assert.equal(bm.leftAfter, Dopa.money.round(amount - Dopa.money.round(p)), `罰 ${p}`);
  }
});

// ---------------------------------------------------------------------------
// (o3) resume の choices の形の検査
// ---------------------------------------------------------------------------

// 年の始めの run（seed 7 の balanced の1年目と2年目の始め）
function yearStarts(seed, pol, count) {
  const out = [];
  let s = U.create({ seed });
  out.push(s);
  for (let i = 0; i < 60000 && !s.finished && out.length < count; i += 1) {
    s = U.apply(s, Dopa.sim.decide(s, pol)).state;
    if (s.phase === 'year' && s.day === 0) out.push(s);
  }
  return out;
}
const STARTS = yearStarts(7, 'balanced', 2);

const CHOICES_BAD = [
  ['choices.sponsors がない', (c) => delete c.sponsors],
  ['choices.sponsors が数', (c) => (c.sponsors = 0)],
  ['choices.sponsors が数の配列', (c) => (c.sponsors = [1, 2])],
  ['choices.sponsors が null', (c) => (c.sponsors = null)],
  ['choices.sponsors が文字列', (c) => (c.sponsors = 'sp1')],
  ['choices.sponsors の中に null', (c) => (c.sponsors = [null])],
  ['choices.stage がない', (c) => delete c.stage],
  ['choices.stage が数の配列', (c) => (c.stage = [1])],
  ['choices.stage がオブジェクト', (c) => (c.stage = {})],
  ['choices.theme が数', (c) => (c.theme = 1)],
  ['choices.theme がない', (c) => delete c.theme],
  ['choices.theme が配列', (c) => (c.theme = [])],
  ['choices.host が数', (c) => (c.host = 2)],
  ['choices.host が真偽', (c) => (c.host = false)],
  ['choices.host がない', (c) => delete c.host],
  ['choices が {}', (c) => Object.keys(c).forEach((k) => delete c[k])],
];

for (const [label, edit] of CHOICES_BAD) {
  test('(o3) resume：choices の形が違う「' + label + '」は null で、例外を投げない', () => {
    for (const s of STARTS) {
      const run = plain(S.toRun(s));
      edit(run.choices);
      // 足場：年の始めの8条件は満たしている
      assert.ok(S.toRun(run), '足場：年の始めでない');
      let state;
      assert.doesNotThrow(() => {
        state = S.resume(run);
      });
      assert.equal(state, null, s.year + '年目');
    }
  });
}

test('(o3) resume：choices が正しい形なら、空でなくても読める（年の途中の本物の choices、余分なキー）', () => {
  // 足場：本番の前（企画会議・スポンサー・演出が決まったあと）の本物の choices を、いくつかのシードから集める
  const grafts = [];
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = U.create({ seed });
    for (let i = 0; i < 20000 && s.phase !== 'show' && s.year === 1; i += 1) s = U.apply(s, Dopa.sim.decide(s, seed % 2 ? 'balanced' : 'popular')).state;
    assert.equal(s.phase, 'show', `足場：seed ${seed}`);
    grafts.push(plain(s.choices));
  }
  assert.ok(grafts.every((c) => typeof c.theme === 'string' && typeof c.host === 'string'), '足場：テーマと司会が決まっていない');
  assert.ok(grafts.some((c) => c.sponsors.length > 0), '足場：スポンサーのある年がない');
  assert.ok(grafts.some((c) => c.stage.length > 0), '足場：演出のある年がない');
  grafts.push(Object.assign(plain(grafts[0]), { extra: [1] })); // 余分なキーは読める（ほかの入れ子と同じ）
  for (const s of STARTS) {
    for (const c of grafts) {
      const run = plain(S.toRun(s));
      run.choices = plain(c);
      const state = S.resume(run);
      assert.ok(state, json(c) + '：正しい形なのに null');
      assert.equal(json(state), json(run));
    }
  }
});

test('(o3) resume：遊んで作られる年の始めの run は、どのシード・年・policy でも choices の検査を通って同じ state に戻る（seed 31〜60）', () => {
  let checked = 0;
  for (let seed = 31; seed <= 60; seed += 1) {
    const pol = seed % 2 ? 'popular' : 'balanced';
    let s = U.create({ seed });
    for (let i = 0; i < 60000 && !s.finished; i += 1) {
      if (s.phase === 'year' && s.day === 0) {
        assert.deepEqual(plain(s.choices), { theme: null, host: null, sponsors: [], stage: [] }, `seed ${seed} ${s.year}年目`);
        assert.equal(json(S.resume(JSON.parse(json(S.toRun(s))))), json(s), `seed ${seed} ${s.year}年目`);
        checked += 1;
      }
      s = U.apply(s, Dopa.sim.decide(s, pol)).state;
    }
  }
  assert.ok(checked >= 90, `確かめた年の始めが少ない（${checked}）`);
});

// ---------------------------------------------------------------------------
// (c6) C6
// ---------------------------------------------------------------------------

test('(c6) C6：view（show.winner・winnerLabel・budgetMeeting.leftAfter）を何度呼んでも、state とそのあとの apply の結果が変わらない。state の形は変えない', () => {
  for (const seed of [2, 5]) {
    let s = U.create({ seed });
    const seen = { budget: 0, done: 0 };
    for (let i = 0; i < 40000 && s.year <= 2 && !s.finished; i += 1) {
      const a = Dopa.sim.decide(s, 'balanced');
      const plainNext = json(U.apply(s, a));
      const before = json(s);
      for (let k = 0; k < 3; k += 1) {
        const v = U.view(s);
        if (v.budgetMeeting) {
          void v.budgetMeeting.leftAfter;
          if (v.budgetMeeting.spun) seen.budget += 1;
        }
        if (v.show) {
          void v.show.winner;
          void v.show.winnerLabel;
          if (v.show.done) seen.done += 1;
        }
      }
      assert.equal(json(s), before, `seed ${seed} ${s.phase}`);
      const r = U.apply(s, a);
      assert.equal(json(r), plainNext, `seed ${seed} ${s.phase}`);
      s = r.state;
    }
    assert.ok(seen.budget > 0 && seen.done > 0, `足場：seed ${seed} で回したあとの予算会議か歌い終えた本番を見ていない`);
  }
  // state の形：v は 1 のまま、create のキーは変わらない（RUN_SHAPE は save.test.mjs が見る）
  const s0 = U.create({ seed: 1 });
  assert.equal(s0.v, 1);
  assert.equal(config.storage.stateVersion, 1);
  assert.equal(s0.show, null);
});

test('(c6) view の勝ち組は state.show.ended から出す：ended を書き換えた state の view はそれに従う（式を2か所に持たない）', () => {
  const D = engineWith((c) => (noNews(c), noTrouble(c)));
  const E = D.engine;
  let s = E.create({ seed: 3 });
  for (let i = 0; i < 20000 && !(s.phase === 'show' && s.show.ended); i += 1) s = E.apply(s, policy(E.actions(s))).state;
  assert.ok(s.show.ended);
  for (const w of ['shu', 'gin', 'draw']) {
    const x = plain(s);
    x.show.ended.winner = w;
    const vs = E.view(x).show;
    assert.equal(vs.winner, w);
    assert.equal(vs.winnerLabel, D.config.feedTexts.winners[w]);
  }
});
