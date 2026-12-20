'use strict';
// ドパ歌の通しプレイの自動テスト（持ち主：qa。T-111。docs/backlog.md「T-111 の完了条件」1）。
// エンジン（Dopa.engine）を、actions(state) から選ぶランダムな操作で多数回 ending まで遊ばせ、
// 壊れないこと・必ず終わること・数が合うことを確かめる。企画書の規則そのもの（順番・上限・評価）は uta-spec.test.js が見る。
//
// 確かめること（1回の遊びごと、すべて 4月1日の1年目から ending の finish まで）：
//   (1) 例外が出ない
//   (2) actions() が出した操作が断られない（rejected が出ない）。出せる操作が空のまま止まらない（ending の finish のあとだけ空）
//   (3) 歌手の数値が範囲の中（勢い・人気の上下の `momentum` の after は毎歩、view の singers は局面が変わるたび）
//   (4) 予算の式が合う：合計 − 使ったお金 ＝ 残り、内訳の行の合計 ＝ 残り（予算会議のあと、局面が変わるたびと、お金が動く操作のあと）
//   (5) ケチ進行（phase cut）から必ず抜ける。抜けたときの残りは 0 以上。年の進行（year）に戻ったときも残りは 0 以上（企画書2節）
//   (6) 必ず ending に着く（歩数の上限と年の上限で止めない。上限に当たったら失敗）
//   (7) toBest・mergeBest が JSON で往復する。通しで遊んだ最高記録が save.serialize → parse で往復し（キーは format・best・run だけ、broken なし）、途中で切れた保存データは broken で知らせる（T-202）
//   (8) apply は渡した state を書き換えない（25歩ごとに JSON で見る）、同じシードと同じ操作の並びは同じ結果（先頭の回だけ）
//   (9) 育成スピン（D-041。T-153・回94）：毎年3回（春・夏・秋）開いて回し、ending までに ending の年数 × 3 回。
//       trainSpun の勢い・人気は下がらず幅の中、ランクの文字は数値から決まり下がらない。役が4つとも出て、ランクが上がるスピンがある
//       （春・夏・秋の順や日付、はずれ・当たりの効き目の細かい決まりは uta-train.test.js が見る）
//
//   (10) 保存の往復（T-305。docs/api.md 8.1節、企画書9節・D-004）：毎年の始め（create のすぐあとと nextYear のあと）の state を toRun → serialize → parse → resume に通し、
//       例外がなく broken が false、resume した state が元と JSON で同じで、そのあとは resume した state で遊び続ける（毎年「続きから」で続ける遊び）。
//       年の始めでない state（局面が変わるたび）は toRun が null。先頭の10回は、読み直さずに続けた遊びと ending まで同じ（操作の並びも最後の state も）
//
// 操作の選び方（重み。uta-driver.js の DEFAULT_WEIGHTS）：
//   先へ進める操作（advance・spinBudget・proceed・nextYear・toEnding・finish・perform）は重み 10、勇退（retire）は 3、
//   そのほか（選ぶ操作・打診・削り方・入れ替え）は 1。proceed が出ている局面では、選び直しが続いて終わらないことがないよう proceed が選ばれやすい。
//
// 回数と時間（この環境で測った値）：
//   通常の config で RUNS_NORMAL 回、目標を低くした config で RUNS_LONG 回（目標が低いと更迭されず、5年以上続いて勇退・引退・デビューまで通る。
//   年の上限 LONG_YEAR_CAP を超えたら retire の重みを 1000 にして終わらせる）。合わせて 30〜45 秒ほど
//   （1歩 0.1ms 前後で、1回の遊びが平均 200 歩。企画書どおりの 2000 回は UTA_PLAY_RUNS=2000 で回せる。時間はほぼ比例）。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

const RUNS_NORMAL = Number(process.env.UTA_PLAY_RUNS) || 1000;
const RUNS_LONG = 30;
const LONG_YEAR_CAP = 9;
const LOW_TARGET = 5; // 長く続けるためだけに、1年目の目標を低くする（企画書の数値ではない。更迭されずに5年以上続けるための足場）。T-113（調整1）で遊びが厳しくなり、18 では勇退で終わるのが 7 回に減ったので、下限（10 回）は下げずに 18 → 5 にした
const MAX_STEPS = D.STEP_CAP; // 通常の1回の上限。理由と実測は uta-driver.js の STEP_CAP
const MAX_STEPS_LONG = D.STEP_CAP_LONG; // 長く続ける回（年の上限 LONG_YEAR_CAP）
const MAX_CUT_STREAK = 60; // 1回のケチ進行で削れる回数の上限（削り方は有限）。これを超えたら抜けられていない
const SNAP_EVERY = 25;

const EPS = 1e-6;

// 条件が崩れたときだけ文を作る（毎歩 assert の文を作ると時間がかかる）
function ok(cond, msg) {
  if (!cond) assert.fail(typeof msg === 'function' ? msg() : msg);
}

function makeChecker(Dopa, E) {
  const range = Dopa.config.singer.statRange; // 歌手の数値の幅は Q3（M1 で決める）なので config から読む。企画書に数はない
  const stats = {
    runs: 0, steps: 0, years: 0, views: 0, cutEntered: 0, cutLeft: 0, cutMaxStreak: 0, troubles: 0, guests: 0, news: 0, declines: 0, holds: 0,
    momentum: 0, debuted: 0, farewell: 0, ended: { fired: 0, retired: 0 }, maxYear: 0, retireOffered: 0, negativeOffer: 0,
    trainOpened: 0, trainSpun: 0, trainRankUps: 0, trainOutcomes: { jackpot: 0, win: 0, small: 0, miss: 0 },
  };

  const STAT_KEYS = ['popularity', 'skill', 'buzz', 'stability'];
  function checkSingers(view, ctx) {
    const castN = Dopa.config.cast.perTeam * 2; // 出場の組数（15.1 で 12→8）。顔ぶれはこれ以上いる
    ok(view.singers.length >= castN, () => `${ctx()}：歌手が出場の ${castN} 組より少ない（${view.singers.length}）`);
    const ids = new Set();
    const names = new Set();
    for (const s of view.singers) {
      ok(!ids.has(s.id), () => `${ctx()}：歌手の id が重なる ${s.id}`);
      ok(!names.has(s.name), () => `${ctx()}：歌手の名前が重なる ${s.name}`);
      ids.add(s.id);
      names.add(s.name);
      for (const k of STAT_KEYS) {
        const v = s[k];
        ok(Number.isFinite(v) && v >= range[k][0] && v <= range[k][1], () => `${ctx()}：${s.name} の ${k}=${v}（幅 ${range[k]}）`);
      }
      ok(Number.isFinite(s.fee) && s.fee > 0, () => `${ctx()}：${s.name} のギャラ ${s.fee}`);
      ok(Number.isInteger(s.appearances) && s.appearances >= 0, () => `${ctx()}：出場回数 ${s.appearances}`);
      ok(s.reach.length === 7, () => `${ctx()}：届く世代が7つでない`);
      for (const r of s.reach) ok(Number.isFinite(r) && r >= 0 && r <= 1, () => `${ctx()}：届く世代 ${r}`);
    }
  }

  function checkBudget(view, ctx) {
    const b = view.budget;
    if (!b.decided) return;
    for (const k of ['total', 'spent', 'left']) ok(Number.isFinite(b[k]), () => `${ctx()}：予算の ${k}=${b[k]}`);
    ok(Math.abs(b.total - b.spent - b.left) < EPS, () => `${ctx()}：合計 ${b.total} − 使った ${b.spent} ≠ 残り ${b.left}`);
    let lineSum = 0;
    for (const l of b.lines) lineSum += l.value;
    ok(Math.abs(lineSum - b.left) < EPS, () => `${ctx()}：内訳の合計 ${lineSum} ≠ 残り ${b.left}`);
  }

  // 1回の遊び。onEvents は必要な回だけ（疲れないよう、ここで数える）
  function run(seed, opts) {
    const o = opts || {};
    let prevPhase = 'year';
    let cutStreak = 0;
    let snapRef = null;
    let snap = null;
    let sawBudget = false;
    const events = [];
    const out = playResult(o, seed);
    function playResult(oo, sd) {
      return D.playOne(E, {
        seed: sd,
        yearCap: oo.yearCap,
        maxSteps: oo.yearCap ? MAX_STEPS_LONG : MAX_STEPS,
        onStep(ctx) {
          const { before, action, result, steps } = ctx;
          const ctxName = () => `seed ${seed}・${steps}歩目・${before.phase}→${result.state.phase}・${action.type}`;
          // (2) 断られない
          for (const e of result.events) ok(e.type !== 'rejected', () => `${ctxName()}：actions() が出した操作が断られた（${e.reason}）`);
          // (8) 渡した state を書き換えない
          if (snapRef === before) ok(JSON.stringify(before) === snap, () => `${ctxName()}：apply が渡した state を書き換えた`);
          if (steps % SNAP_EVERY === 0) { snapRef = result.state; snap = JSON.stringify(result.state); } else snapRef = null;
          // イベントの集計と (3) 勢い・人気の上下の after
          for (const e of result.events) {
            if (e.type === 'momentum') {
              stats.momentum += 1;
              const r = range[e.field];
              ok(Number.isFinite(e.after) && e.after >= r[0] && e.after <= r[1], () => `${ctxName()}：momentum ${e.field}=${e.after}（幅 ${r}）`);
            } else if (e.type === 'eventOpened') {
              if (e.key === 'trouble') stats.troubles += 1;
              else if (e.key === 'guest') stats.guests += 1;
              else if (e.key === 'news') stats.news += 1;
              else if (e.key === 'cut') stats.cutEntered += 1;
              else if (e.key === 'train') stats.trainOpened += 1;
            } else if (e.type === 'trainSpun') {
              // (9) 育成スピン：勢い・人気は下がらず幅の中。ランクは数値から決まり、下がらない
              stats.trainSpun += 1;
              ok(e.outcome in stats.trainOutcomes, () => `${ctxName()}：知らない役 ${e.outcome}`);
              stats.trainOutcomes[e.outcome] += 1;
              ok(e.changes.length === 2 && e.changes.some((c) => c.field === 'popularity') && e.changes.some((c) => c.field === 'buzz'), () => `${ctxName()}：trainSpun の changes が人気と話題性の2行でない`);
              let up = false;
              for (const c of e.changes) {
                const r = range[c.field];
                ok(c.after >= c.before, () => `${ctxName()}：育成スピンで ${c.field} が下がった ${c.before}→${c.after}（${e.outcome}）`);
                ok(c.after >= r[0] && c.after <= r[1], () => `${ctxName()}：育成スピンの ${c.field}=${c.after}（幅 ${r}）`);
                ok(c.rankBefore === D.rankLetter(Dopa.config.singer.ranks, c.before) && c.rankAfter === D.rankLetter(Dopa.config.singer.ranks, c.after), () => `${ctxName()}：ランクの文字が数値と合わない ${JSON.stringify(c)}`);
                if (c.rankAfter !== c.rankBefore) up = true;
                ok(e.outcome !== 'miss' || c.after === c.before, () => `${ctxName()}：はずれで数値が動いた ${JSON.stringify(c)}`);
              }
              if (up) stats.trainRankUps += 1;
            } else if (e.type === 'offered') {
              if (e.answer === 'decline') stats.declines += 1;
              else if (e.answer === 'hold') stats.holds += 1;
            } else if (e.type === 'debuted') stats.debuted += 1;
            else if (e.type === 'yearStarted' && e.farewell && e.farewell.length) stats.farewell += e.farewell.length;
            if (o.collect) events.push(e);
          }
          // (5) ケチ進行
          const after = result.state;
          if (after.phase === 'cut') { cutStreak += 1; stats.cutMaxStreak = Math.max(stats.cutMaxStreak, cutStreak); ok(cutStreak <= MAX_CUT_STREAK, () => `${ctxName()}：ケチ進行から抜けられない`); } else cutStreak = 0;
          // view を読むのは、局面が変わったときと、お金が動く操作のあと（毎歩読むと時間がかかる）
          const phaseChanged = after.phase !== prevPhase;
          const moneyMoved = ['cut', 'substitute', 'inviteGuest', 'autoOffer'].includes(action.type) || (action.type === 'offer' && steps % 3 === 0);
          if (phaseChanged || moneyMoved || after.phase === 'ending') {
            const view = E.view(after);
            stats.views += 1;
            checkBudget(view, ctxName);
            if (phaseChanged) checkSingers(view, ctxName);
            if (view.budget.decided) sawBudget = true;
            // (5) cut を抜けたとき・year に戻ったときは残りが 0 以上（企画書2節「0以上に戻すまで先へ進めない」「どのイベントのあとでも」）
            if (prevPhase === 'cut' && after.phase !== 'cut') {
              stats.cutLeft += 1;
              ok(view.budget.left >= -EPS, () => `${ctxName()}：ケチ進行を抜けたのに残りが ${view.budget.left}`);
            }
            if (after.phase === 'year' && view.budget.decided) ok(view.budget.left >= -EPS, () => `${ctxName()}：年の進行に戻ったのに残りが ${view.budget.left}`);
            if (action.type === 'offer' && view.budget.decided && view.budget.left < 0) stats.negativeOffer += 1;
            if (after.phase === 'result' && view.result.canRetire) stats.retireOffered += 1;
          }
          prevPhase = after.phase;
        },
      });
    }
    assert.ok(sawBudget, `seed ${seed}：予算が一度も決まらなかった`);
    const final = out.state;
    // (6) 必ず ending に着く
    assert.equal(final.phase, 'ending', `seed ${seed}：ending に着かなかった（${final.phase}）`);
    assert.equal(final.finished, true, `seed ${seed}：finish のあとなのに finished でない`);
    assert.equal(E.actions(final).length, 0, `seed ${seed}：finish のあとに操作が残っている`);
    const view = E.view(final);
    assert.ok(view.ending, `seed ${seed}：ending の view がない`);
    assert.ok(['fired', 'retired'].includes(view.ending.reason), `seed ${seed}：終わり方 ${view.ending.reason}`);
    assert.equal(view.ending.years, final.year, `seed ${seed}：在任年数が年数と違う`);
    stats.runs += 1;
    stats.steps += out.steps;
    stats.years += final.year;
    stats.maxYear = Math.max(stats.maxYear, final.year);
    stats.ended[view.ending.reason] += 1;
    return { out, view, events };
  }

  return { run, stats };
}

// (7) toBest・mergeBest が JSON で往復する
function checkBest(Dopa, E, finals) {
  let merged = null;
  for (const f of finals) {
    const best = Dopa.save.toBest(f.out.state);
    assert.ok(best, 'ending の state から toBest が null');
    const text = JSON.stringify(best);
    assert.equal(JSON.stringify(JSON.parse(text)), text, 'toBest が JSON で往復しない');
    assert.equal(best.years, f.view.ending.years);
    assert.equal(best.bestRating, f.view.ending.bestRating);
    const next = Dopa.save.mergeBest(merged, best);
    const nt = JSON.stringify(next);
    assert.equal(JSON.stringify(JSON.parse(nt)), nt, 'mergeBest が JSON で往復しない');
    if (merged) {
      assert.equal(next.years, Math.max(merged.years, best.years), '在任年数は大きいほうで残る');
      assert.equal(next.bestRating, Math.max(merged.bestRating, best.bestRating), '最高視聴率は大きいほうで残る');
    }
    // 前の記録を読み直して合わせても同じ（保存して読み直す形）
    const reread = Dopa.save.mergeBest(merged ? JSON.parse(JSON.stringify(merged)) : null, JSON.parse(text));
    assert.equal(JSON.stringify(reread), nt, '保存して読み直した記録と合わせても同じ結果になる');
    // (7b) 保存の形（docs/api.md 8節。T-201）：通しで遊んだ最高記録を serialize → parse で往復する。
    //      保存されるのは format・best・run の3つだけ（M2 では run は null）。往復して broken にならず、同じ best が戻る
    const saved = Dopa.save.serialize({ best: next, run: null });
    assert.deepStrictEqual(Object.keys(JSON.parse(saved)), ['format', 'best', 'run'], '保存のキーが format・best・run の3つだけでない');
    assert.equal(JSON.parse(saved).format, 2);
    assert.equal(JSON.parse(saved).run, null, 'M2 では run を保存しない');
    const back = Dopa.save.parse(saved);
    assert.equal(back.broken, false, '通しで遊んだ記録を保存して読み直すと broken になった');
    assert.deepStrictEqual(D.plain(back.best), D.plain(next), '保存して読み直した best が元と違う');
    assert.equal(back.run, null);
    merged = next;
  }
  assert.equal(Dopa.save.mergeBest(null, null), null);
  // (7c) 途中で切れた保存データを読んでも例外を投げず、broken で知らせる（best・run は読めなかったので null）
  const text = Dopa.save.serialize({ best: merged, run: null });
  const cut = Dopa.save.parse(text.slice(0, Math.floor(text.length / 2)));
  assert.equal(cut.broken, true, '途中で切れた保存データが broken にならない');
  assert.equal(cut.best, null);
  assert.equal(cut.run, null);
}

test(`通常の config で ${RUNS_NORMAL} 回、ランダムな操作（先へ進める操作を選びやすく）で ending まで遊ばせても壊れない`, () => {
  const { Dopa, E } = D.load();
  const c = makeChecker(Dopa, E);
  const finals = [];
  for (let i = 0; i < RUNS_NORMAL; i += 1) {
    const f = c.run(5000 + i);
    if (i % 10 === 0) finals.push(f);
  }
  const s = c.stats;
  assert.equal(s.runs, RUNS_NORMAL);
  // 空回りでないこと：主な経路を通っている（ランダムな操作でも、これだけは通る）
  assert.ok(s.cutEntered >= 20 && s.cutLeft === s.cutEntered, `ケチ進行に入った ${s.cutEntered}、抜けた ${s.cutLeft}`);
  assert.ok(s.troubles >= 20, `降板のトラブルが ${s.troubles} 回`);
  assert.ok(s.news >= 20 && s.guests >= 20, `スポンサーのニュース ${s.news}、急な話 ${s.guests}`);
  assert.ok(s.declines >= 100 && s.holds >= 20, `お断り ${s.declines}、保留 ${s.holds}`);
  assert.ok(s.negativeOffer >= 20, `予算を超える打診が ${s.negativeOffer} 回`);
  assert.ok(s.momentum >= 1000, `勢い・人気の上下 ${s.momentum} 回`);
  // (9) 育成スピンを通って終わりに着く：どの回も、ending までに通った年 × 3 回（春・夏・秋）開いて回した。役が4つとも出て、ランクが上がるスピンがある
  assert.equal(s.trainOpened, s.years * 3, `育成スピンが開いた ${s.trainOpened} 回、年数 ${s.years} × 3`);
  assert.equal(s.trainSpun, s.years * 3, `育成スピンを回した ${s.trainSpun} 回、年数 ${s.years} × 3`);
  assert.ok(s.trainSpun >= RUNS_NORMAL * 3, `育成スピン ${s.trainSpun} 回（${RUNS_NORMAL} 回の遊びで、1回の遊びに最低 3 回）`);
  for (const k of Object.keys(s.trainOutcomes)) assert.ok(s.trainOutcomes[k] >= 30, `育成スピンの役 ${k} が ${s.trainOutcomes[k]} 回`);
  assert.ok(s.trainRankUps >= s.trainSpun * 0.05, `ランクが上がった育成スピンが ${s.trainRankUps} 回（全 ${s.trainSpun} 回）`);
  assert.ok(s.ended.fired >= RUNS_NORMAL * 0.9, `ランダムな操作はほとんど更迭で終わる想定 ${JSON.stringify(s.ended)}（勇退は次のテスト）`);
  checkBest(Dopa, E, finals);
  console.log('uta-play 通常：', JSON.stringify({ 育成スピン: s.trainSpun, 育成でランクが上がった: s.trainRankUps, runs: s.runs, 平均歩数: Math.round(s.steps / s.runs), 平均年数: Math.round((s.years / s.runs) * 100) / 100, 最長年数: s.maxYear, cut: s.cutEntered, 降板: s.troubles, 急な話: s.guests, ニュース: s.news, お断り: s.declines, 保留: s.holds, 予算超え打診: s.negativeOffer, view: s.views }));
});

test(`1年目の目標を低くした config で ${RUNS_LONG} 回（年の上限 ${LONG_YEAR_CAP} を超えたら retire を選びやすく）：勇退・引退・デビューまで通して ending に着く`, () => {
  const { Dopa, E } = D.load();
  Dopa.config.producer.targetStart = LOW_TARGET; // 更迭されずに何年も続けるための足場（このテストだけ）
  const c = makeChecker(Dopa, E);
  const finals = [];
  for (let i = 0; i < RUNS_LONG; i += 1) finals.push(c.run(9000 + i, { yearCap: LONG_YEAR_CAP }));
  const s = c.stats;
  assert.equal(s.runs, RUNS_LONG);
  assert.ok(s.maxYear >= 6, `最長 ${s.maxYear} 年。5年以上続いていない`);
  assert.ok(s.ended.retired >= 10, `勇退で終わったのが ${s.ended.retired} 回（更迭 ${s.ended.fired}）`);
  assert.ok(s.retireOffered >= 10, `勇退を選べた年が ${s.retireOffered} 回`);
  assert.ok(s.debuted >= 10 && s.farewell >= 5, `デビュー ${s.debuted}、引退 ${s.farewell}`);
  // (9) 長く続けても毎年3回の育成スピンを通る（年数 × 3）。役が4つとも出て、ランクが上がるスピンがある
  assert.equal(s.trainOpened, s.years * 3, `育成スピンが開いた ${s.trainOpened} 回、年数 ${s.years} × 3`);
  assert.equal(s.trainSpun, s.years * 3, `育成スピンを回した ${s.trainSpun} 回、年数 ${s.years} × 3`);
  assert.ok(s.trainSpun >= RUNS_LONG * 3 * 4, `育成スピン ${s.trainSpun} 回（4年以上続く回が多い）`);
  for (const k of Object.keys(s.trainOutcomes)) assert.ok(s.trainOutcomes[k] >= 10, `育成スピンの役 ${k} が ${s.trainOutcomes[k]} 回`);
  assert.ok(s.trainRankUps >= s.trainSpun * 0.05, `ランクが上がった育成スピンが ${s.trainRankUps} 回（全 ${s.trainSpun} 回）`);
  // 年が長いほど回の長さは伸びても、上限（歩数）に当たらず必ず終わる（run が上限で例外を投げるので、ここに来た時点で全部 ending）
  checkBest(Dopa, E, finals);
  console.log('uta-play 長期：', JSON.stringify({ 育成スピン: s.trainSpun, 育成でランクが上がった: s.trainRankUps, runs: s.runs, 平均年数: Math.round((s.years / s.runs) * 100) / 100, 最長年数: s.maxYear, 終わり方: s.ended, 勇退を選べた年: s.retireOffered, デビュー: s.debuted, 引退: s.farewell }));
});

test('同じシードと同じ操作の並びなら、同じ結果になる（エンジンの乱数はシード付き）。違うシードなら顔ぶれが変わる', () => {
  const { E } = D.load();
  for (let i = 0; i < 12; i += 1) {
    const seed = 777 + i;
    const a = D.playOne(E, { seed });
    // a が選んだ操作を、そのまま別の create に流す
    let s = E.create({ seed });
    for (const act of a.chosen) {
      const r = E.apply(s, act);
      assert.ok(!r.events.some((e) => e.type === 'rejected'), `seed ${seed}：同じ操作の並びが断られた`);
      s = r.state;
    }
    assert.equal(JSON.stringify(s), JSON.stringify(a.state), `seed ${seed}：同じシードと操作で結果が違う`);
  }
  const x = E.view(E.create({ seed: 1 })).singers.map((s) => s.name).join();
  const y = E.view(E.create({ seed: 2 })).singers.map((s) => s.name).join();
  assert.notEqual(x, y, '違うシードで顔ぶれが同じ');
});

test('view と actions は乱数を引かず state を変えない（読んでも結果が変わらない）', () => {
  const { E } = D.load();
  for (let i = 0; i < 20; i += 1) {
    const seed = 40 + i;
    const rnd = D.mulberry32(seed);
    let s = E.create({ seed });
    for (let step = 0; step < 400; step += 1) {
      const acts = E.actions(s);
      if (!acts.length) break;
      const snap = JSON.stringify(s);
      E.view(s);
      E.actions(s);
      assert.equal(JSON.stringify(s), snap, `seed ${seed}：view か actions が state を変えた（${s.phase}）`);
      // 読んだ回数が違っても同じ結果になる：読まずに進めた場合と比べるため、同じ state から同じ操作を2回 apply して比べる
      const a = D.pickAction(acts, rnd);
      const r1 = E.apply(s, a);
      const r2 = E.apply(s, a);
      if (step % 40 === 0) assert.equal(JSON.stringify(r1), JSON.stringify(r2), `seed ${seed}：同じ state と操作で結果が違う`);
      s = r1.state;
    }
  }
});

test('出せない操作は例外を投げず rejected を返し、state を変えない（局面と合わない操作）', () => {
  const { E } = D.load();
  const s = E.create({ seed: 3 });
  assert.equal(s.phase, 'year');
  for (const bad of [{ type: 'proceed' }, { type: 'perform' }, { type: 'nextYear' }, { type: 'retire' }, { type: 'toEnding' }, { type: 'finish' }, { type: 'spinBudget' }, { type: 'no-such-action' }]) {
    const r = E.apply(s, bad);
    assert.equal(r.events.length, 1, `${bad.type}：イベントが1つでない`);
    assert.equal(r.events[0].type, 'rejected', `${bad.type} が断られない`);
    assert.equal(JSON.stringify(r.state), JSON.stringify(s), `${bad.type}：断られたのに state が変わった`);
  }
});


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
