'use strict';
// ギャラの相場は人気に合わせて毎年動く（企画書3節。D-043。持ち主：qa。T-152・回88）。
// 企画書の文「ギャラの相場は人気に合わせて毎年動く（育てて大物になるほど高くなる）」と、
// 完了条件（docs/backlog.md「T-152 の完了条件」1・2・8）を、ランダムな操作の通しプレイで確かめる。
//
// 比べる時点は「年の始め → 次の年の始め」（R1）。相場は年の始め（生まれのときと nextYear）の
// 人気・話題性・格・個人差だけで決まるので、(a)(b)(d) はこの時点どうしで言える。
// 「結果の phase → 次の年の始め」（R2）で比べると、年の途中の伸び（勢い・人気の上下、発表の話題性）が翌年の相場に入るため、
// 仕様どおりでも「人気が下がったのに相場が上がった」が出る（D-043 の「今年育てた歌手は翌年から上がる」）。R2 では確かめない。
//
// 確かめること：
//   (1) 年をまたいだ歌手（年の始め → 次の年の始め）：
//       - 話題性と格が変わらず人気が上がった歌手のギャラは下がらない／人気が下がった歌手のギャラは上がらない
//       - 人気・話題性・格が変わらない歌手のギャラは変わらない
//       - 格が上がり、人気と話題性が下がっていない歌手のギャラは下がらない（育てて大物になるほど高くなる）
//       - ギャラはいつも singer.fee.range の中、decimals の刻み
//       （丸めと幅の端：ギャラは丸めたあとの値で比べ、「上がった・下がった」は丸めた値の差の符号で言う。
//         単調な式なので、丸めと幅の端は「同じ値になる」だけで、逆向きにはならない）
//   (2) 年の途中（nextYear 以外のすべての操作）ではギャラが動かない。そのあいだに人気・話題性が動いた歌手が実際にいる
//   (3) 空回りでない：人気が上がった歌手・下がった歌手・同じだった歌手、格が上がった歌手が、実際にいる
//   (4) 春・夏・秋の育成スピン（D-041。T-153・回94）も年の途中なので、スピンで人気・話題性が上がった歌手のギャラは、スピンのときも閉じるときも動かない
//       （(2) は nextYear 以外のすべての操作を見るので、育成スピンもそこに入る。ここでは、育成スピンで人気・話題性が上がった歌手が実際にいることを数える）

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

const RUNS_NORMAL = 300;
const RUNS_LONG = 40;
const LONG_YEAR_CAP = 9;
const LOW_TARGET = 5; // uta-play.test.js と同じ足場：更迭されずに何年も続けるため、1年目の目標を低くする（このテストだけ）

// 1回の遊びを通して、年の始めごとの歌手の値と、年の途中のギャラの動きを集める
function collect(Dopa, E, seed, opts, acc) {
  const tierOf = Dopa.singers.tierOf;
  const stamp = (state) => {
    const m = new Map();
    for (const s of state.singers) m.set(s.id, { popularity: s.popularity, buzz: s.buzz, tier: tierOf(s.appearances), fee: s.fee, name: s.name });
    return m;
  };
  let prev = null; // 前の年の始めの値
  const fees = (state) => new Map(state.singers.map((s) => [s.id, s]));

  const first = E.create({ seed });
  prev = stamp(first);

  D.playOne(E, {
    seed,
    yearCap: opts.yearCap,
    maxSteps: opts.yearCap ? D.STEP_CAP_LONG : D.STEP_CAP,
    onStep(ctx) {
      const { before, action, result } = ctx;
      const after = result.state;
      if (action.type !== 'nextYear') {
        // (2) 年の途中：顔ぶれが同じなら、ギャラは1円も動かない
        const b = fees(before);
        for (const s of after.singers) {
          const o = b.get(s.id);
          if (!o) continue;
          acc.midChecked += 1;
          if (o.fee !== s.fee) acc.midMoved.push(`seed ${seed}・${before.phase}→${after.phase}・${action.type}：${s.name} のギャラ ${o.fee} → ${s.fee}`);
          if (o.popularity !== s.popularity || o.buzz !== s.buzz) acc.midStatMoved += 1;
          // (4) 育成スピンで、選んだ歌手の人気か話題性が上がった（そのときもギャラは上の比べで動いていない）
          if (before.phase === 'train' && action.type === 'spinTrain' && s.id === action.singerId) {
            acc.trainSpins += 1;
            if (s.popularity > o.popularity || s.buzz > o.buzz) acc.trainRaised += 1;
          }
        }
        return;
      }
      // 年をまたいだ：次の年の始めの値と、前の年の始めの値を比べる（R1）
      const cur = stamp(after);
      for (const [id, c] of cur) {
        const p = prev.get(id);
        if (!p) continue; // デビューした歌手（比べる前がない）
        acc.pairs += 1;
        const dPop = c.popularity - p.popularity;
        const dBuzz = c.buzz - p.buzz;
        const tierUp = c.tier !== p.tier; // 出場回数は減らないので、格が変わるのは上がるとき
        const dFee = c.fee - p.fee;
        const where = `seed ${seed}・${before.year}年の始め→${after.year}年の始め・${c.name}（人気 ${p.popularity}→${c.popularity}、話題性 ${p.buzz}→${c.buzz}、格 ${p.tier}→${c.tier}、ギャラ ${p.fee}→${c.fee}）`;
        if (!tierUp && dBuzz === 0) {
          if (dPop > 0) { acc.up += 1; if (dFee > 0) acc.upRose += 1; if (dFee < 0) acc.violations.push(`人気が上がったのにギャラが下がった：${where}`); }
          else if (dPop < 0) { acc.down += 1; if (dFee < 0) acc.downFell += 1; if (dFee > 0) acc.violations.push(`人気が下がったのにギャラが上がった：${where}`); }
          else { acc.same += 1; if (dFee !== 0) acc.violations.push(`人気・話題性・格が同じなのにギャラが変わった：${where}`); }
        }
        if (tierUp) {
          acc.tierUps += 1;
          if (dPop >= 0 && dBuzz >= 0) { acc.tierUpClean += 1; if (dFee < 0) acc.violations.push(`格が上がり、人気・話題性が下がっていないのにギャラが下がった：${where}`); }
        }
        // 話題性が動いた（格は同じ）歌手は、人気が同じ向きなら、ギャラは話題性の向きに（上がるなら下がらない）。式の向きは約束にしないので、人気も話題性も上がった組だけ
        if (!tierUp && dBuzz > 0 && dPop >= 0) { acc.bothUp += 1; if (dFee < 0) acc.violations.push(`人気も話題性も下がっていないのにギャラが下がった：${where}`); }
        if (!tierUp && dBuzz < 0 && dPop <= 0) { acc.bothDown += 1; if (dFee > 0) acc.violations.push(`人気も話題性も下がったのにギャラが上がった：${where}`); }
      }
      // (1) 幅と刻み
      const f = Dopa.config.singer.fee;
      for (const s of after.singers) {
        acc.ranged += 1;
        const unit = Math.pow(10, f.decimals);
        if (!(s.fee >= f.range[0] - 1e-9 && s.fee <= f.range[1] + 1e-9)) acc.violations.push(`seed ${seed}：${s.name} のギャラ ${s.fee} が幅 ${f.range} の外`);
        if (Math.abs(Math.round(s.fee * unit) / unit - s.fee) > 1e-9) acc.violations.push(`seed ${seed}：${s.name} のギャラ ${s.fee} が刻み（小数 ${f.decimals} 桁）に合わない`);
      }
      acc.years += 1;
      prev = cur;
    },
  });
}

function newAcc() {
  const acc = {
    midChecked: 0, midMoved: [], midStatMoved: 0, pairs: 0, up: 0, upRose: 0, down: 0, downFell: 0, same: 0,
    tierUps: 0, tierUpClean: 0, bothUp: 0, bothDown: 0, ranged: 0, years: 0, violations: [], trainSpins: 0, trainRaised: 0,
  };
  return acc;
}

function assertAcc(acc, label) {
  assert.deepEqual(acc.midMoved.slice(0, 5), [], `${label}：年の途中でギャラが動いた（${acc.midMoved.length} 件）`);
  assert.deepEqual(acc.violations.slice(0, 5), [], `${label}：年をまたいだ歌手のギャラの動きが企画書に合わない（${acc.violations.length} 件）`);
  // (3) 空回りでない（どの向きの歌手も実際にいる）
  assert.ok(acc.years >= 10, `${label}：年をまたいだ回数が ${acc.years}`);
  assert.ok(acc.midChecked >= 1000, `${label}：年の途中のギャラの確認が ${acc.midChecked} 件`);
  assert.ok(acc.midStatMoved >= 20, `${label}：年の途中で人気・話題性が動いた歌手が ${acc.midStatMoved} 件（動かないとギャラが動かないことが言えない）`);
  assert.ok(acc.up >= 5, `${label}：話題性・格が変わらず人気が上がった歌手が ${acc.up} 人`);
  assert.ok(acc.down >= 5, `${label}：話題性・格が変わらず人気が下がった歌手が ${acc.down} 人`);
  // (4) 育成スピンで人気か話題性が上がった歌手のギャラも、年の途中では動いていない（動いていれば上の midMoved に入る）
  assert.ok(acc.trainSpins >= 20, `${label}：育成スピンの確認が ${acc.trainSpins} 回`);
  assert.ok(acc.trainRaised >= acc.trainSpins * 0.5, `${label}：育成スピンで人気か話題性が上がった歌手が ${acc.trainRaised} 人（全 ${acc.trainSpins} 回）`);
  assert.ok(acc.upRose >= 1 && acc.downFell >= 1, `${label}：人気が上がって実際にギャラが上がった ${acc.upRose} 人、下がって実際に下がった ${acc.downFell} 人（ギャラが動いていない）`);
}

test('企画書3節：ギャラの相場は人気に合わせて動く。長く続けた通しプレイで、年の始め → 次の年の始めの歌手の（人気・話題性・格・ギャラ）が人気の向きに合う', () => {
  const { Dopa, E } = D.load();
  Dopa.config.producer.targetStart = LOW_TARGET;
  const acc = newAcc();
  for (let i = 0; i < RUNS_LONG; i += 1) collect(Dopa, E, 9000 + i, { yearCap: LONG_YEAR_CAP }, acc);
  assertAcc(acc, '長期');
  // 育てて大物になるほど高くなる：格が上がった歌手が実際にいて、その多くでギャラが上がる
  assert.ok(acc.tierUps >= 10, `長期：格が上がった歌手が ${acc.tierUps} 人`);
  assert.ok(acc.tierUpClean >= 5, `長期：格が上がり人気・話題性が下がっていない歌手が ${acc.tierUpClean} 人`);
  console.log('uta-fee 長期：', JSON.stringify({ 年をまたいだ回数: acc.years, 比べた歌手: acc.pairs, 人気上: acc.up, 人気下: acc.down, 人気同じ: acc.same, 上がって上がった: acc.upRose, 下がって下がった: acc.downFell, 格が上がった: acc.tierUps, 年の途中の確認: acc.midChecked, 年の途中で人気話題性が動いた: acc.midStatMoved }));
});

test('企画書3節：通常の config のランダムな操作でも、年をまたいだ歌手のギャラは人気の向きに合い、年の途中では動かない', () => {
  const { Dopa, E } = D.load();
  const acc = newAcc();
  for (let i = 0; i < RUNS_NORMAL; i += 1) collect(Dopa, E, 5000 + i, {}, acc);
  assert.deepEqual(acc.midMoved.slice(0, 5), [], `通常：年の途中でギャラが動いた（${acc.midMoved.length} 件）`);
  assert.deepEqual(acc.violations.slice(0, 5), [], `通常：年をまたいだ歌手のギャラの動きが企画書に合わない（${acc.violations.length} 件）`);
  assert.ok(acc.years >= 5, `通常：年をまたいだ回数が ${acc.years}（通常でも2年目に届く回がある）`);
  assert.ok(acc.midStatMoved >= 100, `通常：年の途中で人気・話題性が動いた歌手が ${acc.midStatMoved} 件`);
  // (4) 育成スピンで人気か話題性が上がった歌手のギャラも、年の途中では動いていない（動いていれば上の midMoved に入る）
  assert.ok(acc.trainSpins >= 300, `通常：育成スピンの確認が ${acc.trainSpins} 回`);
  assert.ok(acc.trainRaised >= acc.trainSpins * 0.5, `通常：育成スピンで人気か話題性が上がった歌手が ${acc.trainRaised} 人（全 ${acc.trainSpins} 回）`);
  console.log('uta-fee 通常：', JSON.stringify({ 年をまたいだ回数: acc.years, 比べた歌手: acc.pairs, 人気上: acc.up, 人気下: acc.down, 人気同じ: acc.same, 年の途中の確認: acc.midChecked, 年の途中で動いた: acc.midStatMoved, 育成スピン: acc.trainSpins, 育成で上がった: acc.trainRaised }));
});
