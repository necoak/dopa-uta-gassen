'use strict';
// 降板した歌手と秋の育成スピン（D-045 の (3)。docs/api.md 5節「育成スピンの決まり」の選べる歌手・9.5節「育成スピンの決め方」。
// 持ち主：qa。T-155・回107 で足した。T-153 の qa の時点では D-045 がなかったので、この決定を見るテストがなかった）。
//
// 決まっていること：
//   - 今年降板した歌手も顔ぶれにいるので、秋の育成スピンで選べる（外さない）。選んでも出場者には戻らない（cast は false のまま）
//   - 2つの AI は出場者から選ぶので、秋に降板した歌手を選ばない
// 降板（重いトラブル）は打診を閉じた翌日から起きうるので、秋の育成スピン（10月5日）の前に起きた年が必ずある。
// 試験用に重いトラブルの起きやすさを上げた config で回す（降板した歌手がいる秋を数多く作るため。ルールの確かめには関係しない）。
// 乱数はエンジンのシード付き。エンジンは Dopa.uta（なければ Dopa.engine）。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

test('D-045 秋の育成スピン：今年降板した歌手も選べ、選んでも出場者には戻らない。2つの AI は降板した歌手を選ばない', () => {
  const { Dopa, E } = D.load();
  const h = Dopa.config.trouble.heavy;
  h.base = 0.05;
  h.dayCap = 0.5;
  h.max = 0.5;
  h.maxPerYear = 3;
  let autumns = 0; // 降板した歌手がいた秋の育成スピン
  let dropped = 0; // その降板した歌手の数
  let spun = 0; // 降板した歌手を選んで回した数
  const problems = [];
  for (let seed = 1; seed <= 60; seed += 1) {
    let s = E.create({ seed });
    for (let i = 0; i < D.STEP_CAP && s.phase !== 'result'; i += 1) {
      const isAutumn = s.phase === 'train' && s.event && s.event.scheduled === 'trainAutumn' && !s.train.spun;
      if (isAutumn && s.dropouts && s.dropouts.length) {
        autumns += 1;
        const v = E.view(s);
        const acts = E.actions(s);
        const castBefore = v.singers.filter((x) => x.cast).map((x) => x.id).sort();
        for (const d of s.dropouts) {
          dropped += 1;
          const where = `seed ${seed}・降板 ${d.singerId}`;
          const row = v.singers.find((x) => x.id === d.singerId);
          if (!row) { problems.push(`${where}：顔ぶれ（view.singers）にいない`); continue; }
          if (row.cast) problems.push(`${where}：降板したのに出場者（cast）のまま`);
          const act = acts.find((a) => a.type === 'spinTrain' && a.singerId === d.singerId);
          if (!act) { problems.push(`${where}：秋の育成スピンで選べない（actions に spinTrain がない）`); continue; }
          const r = E.apply(s, act);
          if (r.events.length !== 1 || r.events[0].type !== 'trainSpun') { problems.push(`${where}：回せない ${JSON.stringify(r.events.map((e) => e.type))}`); continue; }
          spun += 1;
          const after = E.view(r.state);
          const rowAfter = after.singers.find((x) => x.id === d.singerId);
          if (rowAfter.cast) problems.push(`${where}：育てたら出場者に戻った`);
          if (rowAfter.popularity < row.popularity || rowAfter.buzz < row.buzz) problems.push(`${where}：数値が下がった`);
          const castAfter = after.singers.filter((x) => x.cast).map((x) => x.id).sort();
          if (JSON.stringify(castAfter) !== JSON.stringify(castBefore)) problems.push(`${where}：出場者の顔ぶれが変わった`);
        }
        // 2つの AI：出場者がいれば出場者から選ぶ（降板した歌手は出場者でない）
        for (const policy of Dopa.sim.policies) {
          const a = Dopa.sim.decide(s, policy);
          const picked = v.singers.find((x) => x.id === a.singerId);
          if (a.type !== 'spinTrain' || !picked) { problems.push(`seed ${seed}・${policy}：AI の選びが spinTrain でない`); continue; }
          if (s.dropouts.some((d) => d.singerId === a.singerId)) problems.push(`seed ${seed}・${policy}：AI が降板した歌手を選んだ`);
          if (castBefore.length && !picked.cast) problems.push(`seed ${seed}・${policy}：出場者がいるのに出場者でない歌手を選んだ`);
        }
      }
      const a = Dopa.sim.decide(s, 'balanced') || E.actions(s)[0];
      s = E.apply(s, a).state;
    }
    assert.equal(s.phase, 'result', `seed ${seed}：1年目の結果に着かない`);
  }
  assert.deepEqual(problems.slice(0, 5), [], `見つかった食い違い ${problems.length} 件`);
  // 空回りでない（降板した歌手がいる秋が実際にあった）
  assert.ok(autumns >= 30, `降板した歌手がいた秋の育成スピンが ${autumns} 回`);
  assert.ok(dropped >= autumns, `降板した歌手が ${dropped} 人`);
  assert.ok(spun >= dropped * 0.9, `降板した歌手を選んで回せた数が ${spun}（降板 ${dropped} 人）`);
  console.log('uta-train-dropout：', JSON.stringify({ 降板した歌手がいた秋: autumns, 降板した歌手: dropped, 選んで回した: spun }));
});
