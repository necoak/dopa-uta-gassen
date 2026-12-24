'use strict';
// ドパ歌の通しプレイの「保存の往復」（持ち主：qa。T-305）。回448 で uta-play.test.js から分けた（並べて回すと縮む。回数・シード・しきい値は同じ。
// 決まりの説明は uta-play.test.js の頭の (10)）。UTA_PLAY_RUNS で回数が変わる（`node tools/gate.mjs --release` の rplay は、2つのファイルを 10000 で回す）。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

const RUNS_NORMAL = Number(process.env.UTA_PLAY_RUNS) || 1000;
const RUNS_LONG = 30;
const LONG_YEAR_CAP = 9;
const LOW_TARGET = 5; // 長く続けるためだけに、1年目の目標を低くする足場（uta-play.test.js と同じ）
const MAX_STEPS = D.STEP_CAP; // 通常の1回の上限。理由と実測は uta-driver.js の STEP_CAP
const MAX_STEPS_LONG = D.STEP_CAP_LONG; // 長く続ける回（年の上限 LONG_YEAR_CAP）

// ---------------------------------------------------------------------------------------------------------------
// (10) 保存の往復（T-305）：毎年の始めに toRun → serialize → parse → resume を通し、resume した state で遊び続ける
// ---------------------------------------------------------------------------------------------------------------

// 年の始めの印を、保存の側の関数とは別に書いた物差し（docs/api.md 8.1節：phase year・day 0。まだ1歩も進めていない）
const isYearStartLike = (s) => s.phase === 'year' && s.day === 0 && s.done.length === 0 && s.event === null && s.finished === false && s.ending === null;

// opts.yearCap・opts.resumeEvery（true なら毎年の始めを読み直して続ける。false なら続けるだけで読み直さない）
// 戻り：{ out（playOne の戻り）, starts（年の始めを通った回数）, nonStarts（年の始めでない局面の変わり目で toRun が null だった回数）, bestTexts }
function playThroughSaves(Dopa, E, seed, opts) {
  const o = opts || {};
  const bestSeed = { years: 3, bestRating: 30.5, rivalWins: 1, legendCount: 0, mode: Dopa.config.modes[0].key };
  let starts = 0;
  let nonStarts = 0;
  let prevPhase = null;
  const out = D.playOne(E, {
    seed,
    yearCap: o.yearCap,
    maxSteps: o.yearCap ? MAX_STEPS_LONG : MAX_STEPS,
    onState(state, ctx) {
      const justStarted = ctx.result === null || ctx.result.events.some((e) => e.type === 'yearStarted');
      const phaseChanged = state.phase !== prevPhase;
      prevPhase = state.phase;
      if (!justStarted) {
        // 年の始めでない state は toRun が null。局面が変わるたびに1回見る（毎歩は見ない）
        if (phaseChanged) {
          const r = Dopa.save.toRun(state);
          assert.equal(r, null, `seed ${seed}・${ctx.steps}歩目・${state.phase}：年の始めでない state で toRun が null でない`);
          nonStarts += 1;
        }
        return undefined;
      }
      // 年の始め（create のすぐあと・nextYear のあと）：4月1日の year で、toRun は null でない
      assert.ok(isYearStartLike(state), `seed ${seed}・${ctx.steps}歩目：create・yearStarted のあとなのに年の始めでない（${state.phase} day ${state.day}）`);
      starts += 1;
      const before = JSON.stringify(state);
      const run = Dopa.save.toRun(state);
      assert.ok(run, `seed ${seed}・${state.year}年目の始め：toRun が null`);
      const text = Dopa.save.serialize({ best: bestSeed, run });
      const back = Dopa.save.parse(text);
      assert.equal(back.broken, false, `seed ${seed}・${state.year}年目の始め：保存の文字列を読み直すと broken`);
      assert.deepStrictEqual(D.plain(back.best), bestSeed, `seed ${seed}：最高記録が往復しない`);
      const resumed = Dopa.save.resume(back.run);
      assert.ok(resumed, `seed ${seed}・${state.year}年目の始め：resume が null`);
      assert.equal(JSON.stringify(resumed), before, `seed ${seed}・${state.year}年目の始め：resume した state が元と違う`);
      assert.equal(JSON.stringify(state), before, `seed ${seed}：toRun・serialize・parse・resume が元の state を書き換えた`);
      assert.notStrictEqual(resumed, state, 'resume が元の state と同じオブジェクトを返した');
      return o.resumeEvery ? resumed : undefined;
    },
  });
  return { out, starts, nonStarts };
}

test(`毎年の始め（create のすぐあと・nextYear のあと）を toRun → serialize → parse → resume に通し、resume した state で遊び続けても、${RUNS_NORMAL} 回とも ending に着く`, () => {
  const { Dopa, E } = D.load();
  let starts = 0;
  let nonStarts = 0;
  let years = 0;
  for (let i = 0; i < RUNS_NORMAL; i += 1) {
    const r = playThroughSaves(Dopa, E, 5000 + i, { resumeEvery: true });
    assert.equal(r.out.state.phase, 'ending', `seed ${5000 + i}：ending に着かなかった`);
    // 年の始めを通った回数 ＝ ending の年数（1年目の create のあと ＋ nextYear の数。ending の年は年の始めから遊んだ1年）
    assert.equal(r.starts, r.out.state.year, `seed ${5000 + i}：年の始めを通った ${r.starts} 回、年数 ${r.out.state.year}`);
    starts += r.starts;
    nonStarts += r.nonStarts;
    years += r.out.state.year;
  }
  assert.equal(starts, years);
  assert.ok(nonStarts >= RUNS_NORMAL * 10, `年の始めでない局面の変わり目で toRun が null だった回数 ${nonStarts}（少なすぎる）`);
  console.log('uta-play 保存の往復：', JSON.stringify({ runs: RUNS_NORMAL, 年の始め: starts, 年の始めでない局面の変わり目: nonStarts }));
});

test('先頭の10回は、毎年の始めで読み直して続けた遊びが、読み直さずに続けた遊びと操作の並びも ending の state も同じ（乱数の状態も保存に入っている）', () => {
  const { Dopa, E } = D.load();
  for (let i = 0; i < 10; i += 1) {
    const seed = 5000 + i;
    const plain = D.playOne(E, { seed });
    const saved = playThroughSaves(Dopa, E, seed, { resumeEvery: true }).out;
    assert.equal(JSON.stringify(saved.chosen), JSON.stringify(plain.chosen), `seed ${seed}：選んだ操作の並びが違う`);
    assert.equal(JSON.stringify(saved.state), JSON.stringify(plain.state), `seed ${seed}：読み直して続けた遊びの最後の state が違う`);
    assert.equal(saved.steps, plain.steps, `seed ${seed}：歩数が違う`);
  }
});

test(`1年目の目標を低くした config で ${RUNS_LONG} 回（長く続ける）、毎年の始めに読み直して続けても、勇退・引退・デビューまで通して ending に着く`, () => {
  const { Dopa, E } = D.load();
  Dopa.config.producer.targetStart = LOW_TARGET;
  let starts = 0;
  let maxYear = 0;
  for (let i = 0; i < RUNS_LONG; i += 1) {
    const r = playThroughSaves(Dopa, E, 9000 + i, { resumeEvery: true, yearCap: LONG_YEAR_CAP });
    assert.equal(r.out.state.phase, 'ending', `seed ${9000 + i}：ending に着かなかった`);
    assert.equal(r.starts, r.out.state.year, `seed ${9000 + i}：年の始めを通った ${r.starts} 回、年数 ${r.out.state.year}`);
    starts += r.starts;
    maxYear = Math.max(maxYear, r.out.state.year);
  }
  assert.ok(maxYear >= 6, `最長 ${maxYear} 年。5年以上続いていない`);
  assert.ok(starts >= RUNS_LONG * 3, `年の始め ${starts} 回（長く続く回が少ない）`);
});
