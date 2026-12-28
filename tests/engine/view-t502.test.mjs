// エンジンの任意の残り（M5。T-502）のテスト。docs/api.md 7節「view の書き足し（M5。T-502）」の (o1)(o2)・
// 8.1節「choices の形の検査（M5。T-502）」、docs/backlog.md「T-502 の完了条件」の 1〜3・5。
// (o1) view.show.winner・winnerLabel：最後の組が歌い終えたあとは showEnded.winner・result.winner・result.winnerLabel と同じ。途中は両方 null。
//      出場者がそろった年（perTeam × 2 組）・1組少ない年 × 朱組の勝ち・銀組の勝ち・引き分け（シードはこのファイルの WINNER_SEEDS に固定。探し方は頭の注）
// (o2) view.budgetMeeting.leftAfter：予算会議の仕組みごと T-802b で消した
// (o3) resume：choices の形が違う run は null（theme が数・配列、host がない など）。正しい形の choices（年の途中の本物の
//      choices を入れたもの、遊んで作られる年の始めの run）は通る
// (c6) C6：足した項目について、view を何度呼んでも state とそのあとの apply の結果が変わらない。state の形は変えない

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { drawn } = require('../helpers/choices.js');
const { playYears } = require('../helpers/play-years.js');

const Dopa = loadEngine();
const U = Dopa.engine;
const S = Dopa.save;
const config = Dopa.config;
const plain = (v) => JSON.parse(JSON.stringify(v));
const json = (v) => JSON.stringify(v);

// ---------------------------------------------------------------------------
// (o1) view.show.winner・winnerLabel
// ---------------------------------------------------------------------------

// 足場のシード（T-502 で探して固定した。軽いトラブルを止めたエンジンで seed 1〜400 の1年目を遊び、本番の勝ち組ごとにいちばん若いシードを選ぶ。
// 乱数の順や数値が変わるたびに、同じ探し方で探し直してきた）。T-806（8組は歌手ガチャで決まる）で探し直した：
// 8組：朱組 183・銀組 181・引き分け 36 シード。7組（降板の代わりに、出場者の先頭の1組を外した state）：朱組 93・銀組 281・引き分け 26 シード。
// T-817（D-130 の珍しさの印の直し。ルーレットの幅が変わり、出る企画が少し変わる）で同じ探し方で探し直した：8組の引き分けだけ seed 2 → 6 に変わった（朱組 185・銀組 181・引き分け 34 シード。7組は変わらず）
const FULL = config.cast.perTeam * 2;
const WINNER_SEEDS = {
  [FULL]: { shu: 4, gin: 1, draw: 6 },
  [FULL - 1]: { shu: 9, gin: 1, draw: 10 },
};

// 1年目を本番の前まで進め、本番の1組ごとに view.show の winner・winnerLabel を見て、最後の組のあと showEnded と result と比べる
function checkWinner(D, seed, less, label) {
  const E = D.engine;
  let s = E.create({ seed });
  while (!drawn(s)) s = E.apply(s, E.actions(s)[0]).state;
  s = plain(s);
  s.cast = s.cast.slice(less);
  for (let i = 0; i < 20000 && s.phase !== 'show' && s.year === 1; i += 1) s = E.apply(s, E.actions(s)[0]).state;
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

test('(o1) show.winner・winnerLabel：出場者がそろった年（perTeam × 2 組。T-602 から8組、前は12組）・1組少ない年、朱組の勝ち・銀組の勝ち・引き分けのそれぞれで、歌い終えたあとは showEnded・result と同じ、途中は null', () => {
  const D = loadEngine();
  D.config.trouble.light.prob = 0;
  for (const count of Object.keys(WINNER_SEEDS)) {
    for (const [winner, seed] of Object.entries(WINNER_SEEDS[count])) {
      const label = `${count}組・${winner}・seed ${seed}`;
      const r = checkWinner(D, seed, FULL - count, label);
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
      s = U.apply(s, U.actions(s)[0]).state;
    }
  }
  assert.ok(ended >= 15, `足場：歌い終えた本番が少ない（${ended}）`);
});

// ---------------------------------------------------------------------------
// (o3) resume の choices の形の検査
// ---------------------------------------------------------------------------

// 年の始めの run（seed 7 の1年目と2年目の始め）
function yearStarts(seed, count) {
  const out = [];
  let s = U.create({ seed });
  out.push(s);
  for (let i = 0; i < 60000 && !s.finished && out.length < count; i += 1) {
    s = U.apply(s, U.actions(s)[0]).state;
    if (s.phase === 'year' && s.day === 0) out.push(s);
  }
  return out;
}
const STARTS = yearStarts(7, 2);

const CHOICES_BAD = [
  ['choices.theme が数', (c) => (c.theme = 1)],
  ['choices.theme がない', (c) => delete c.theme],
  ['choices.theme が配列', (c) => (c.theme = [])],
  ['choices.theme が真偽', (c) => (c.theme = true)],
  ['choices.host が数', (c) => (c.host = 2)],
  ['choices.host が真偽', (c) => (c.host = false)],
  ['choices.host がオブジェクト', (c) => (c.host = {})],
  ['choices.host がない', (c) => delete c.host],
  ['choices の中がどちらも空の配列', (c) => Object.assign(c, { theme: [], host: [] })],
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

test('(o3) resume：年の始めの choices は、どれもまだ決まっていない（null）形だけを読む。1つでも決まっていれば null。余分なキーは読める', () => {
  const NONE = { theme: null, sponsor: null, host: null, stage: null };
  const { plan: P, gacha: G } = config;
  const picked = { theme: P.themes[0].id, sponsor: G.sponsors[0].id, host: P.hosts[0].id, stage: [G.stages[0].id, G.stages[1].id] };
  for (const s of STARTS) {
    const read = (choices) => {
      const run = Object.assign(plain(S.toRun(s)), { choices });
      const state = S.resume(run);
      if (state) assert.equal(json(state), json(run));
      return !!state;
    };
    assert.ok(read(NONE));
    assert.ok(read({ ...NONE, extra: [1] }));
    for (const k of Object.keys(NONE)) assert.equal(read({ ...NONE, [k]: picked[k] }), false, k); // 抽選は年の中で決まる（T-806。docs/api.md 13.4）
  }
});

test('(o3) resume：遊んで作られる年の始めの run は、どのシード・年でも choices の検査を通って同じ state に戻る（seed 31〜60）', () => {
  let checked = 0;
  for (let seed = 31; seed <= 60; seed += 1) {
    const look = (s) => {
      if (s.phase !== 'year' || s.day !== 0) return;
      assert.deepEqual(plain(s.choices), { theme: null, sponsor: null, host: null, stage: null }, `seed ${seed} ${s.year}年目`);
      assert.equal(json(S.resume(JSON.parse(json(S.toRun(s))))), json(s), `seed ${seed} ${s.year}年目`);
      checked += 1;
    };
    playYears(U, seed, 4, { onStep: look }); // 更迭の年も続けて見る（play-years.js）
  }
  assert.ok(checked >= 90, `確かめた年の始めが少ない（${checked}）`);
});

// ---------------------------------------------------------------------------
// (c6) C6
// ---------------------------------------------------------------------------

test('(c6) C6：view（show.winner・winnerLabel）を何度呼んでも、state とそのあとの apply の結果が変わらない。state の形は変えない', () => {
  for (const seed of [2, 5]) {
    let s = U.create({ seed });
    let done = 0;
    for (let i = 0; i < 40000 && s.year <= 2 && !s.finished; i += 1) {
      const a = U.actions(s)[0];
      const plainNext = json(U.apply(s, a));
      const before = json(s);
      for (let k = 0; k < 3; k += 1) {
        const v = U.view(s);
        if (v.show) {
          void v.show.winner;
          void v.show.winnerLabel;
          if (v.show.done) done += 1;
        }
      }
      assert.equal(json(s), before, `seed ${seed} ${s.phase}`);
      const r = U.apply(s, a);
      assert.equal(json(r), plainNext, `seed ${seed} ${s.phase}`);
      s = r.state;
    }
    assert.ok(done > 0, `足場：seed ${seed} で歌い終えた本番を見ていない`);
  }
  // state の形：v は保存の版、create のキーは変わらない（RUN_SHAPE は save.test.mjs が見る）
  const s0 = U.create({ seed: 1 });
  assert.equal(s0.v, config.storage.stateVersion);
  assert.equal(s0.show, null);
});

test('(c6) view の勝ち組は state.show.ended から出す：ended を書き換えた state の view はそれに従う（式を2か所に持たない）', () => {
  let s = U.create({ seed: 3 });
  for (let i = 0; i < 20000 && !(s.phase === 'show' && s.show.ended); i += 1) s = U.apply(s, U.actions(s)[0]).state;
  assert.ok(s.show.ended);
  for (const w of ['shu', 'gin', 'draw']) {
    const x = plain(s);
    x.show.ended.winner = w;
    const vs = U.view(x).show;
    assert.equal(vs.winner, w);
    assert.equal(vs.winnerLabel, config.feedTexts.winners[w]);
  }
});
