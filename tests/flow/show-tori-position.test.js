'use strict';
// トリ・大トリが「いつも最後の2組」であることの見張り（持ち主：qa。T-209 の回143 に書き、T-301 の回156 に作り直した。T-804 で M8 の新しい流れに直した）。
// このテストは、エンジンの view.show の値を、企画書と api.md 2節・7節の決まり
// （トリ＝最後から2組目 n−2、大トリ＝最後の組 n−1。1組なら大トリだけ。n は show.slots の数）から出した期待と比べる。
// 期待はエンジンの関数（Dopa.show.toriIndex）から取らない（取ると、エンジンが決まりを変えても一緒に動いて落ちない）。
// 通しプレイの各年の本番の始めから終わりまで1組ごとに見る。本番の slots が年の始めの出場者の並び（state.cast。歌う順。api.md 13.4）のままかどうかも見る。
// T-804：曲順の発表の画面（入れ替え）と降板は M8 でなくなったので、その確かめは外した（docs/qa/m8-removed.md の T-804 の節）。
// 正は docs/api.md 2節（Dopa.show.toriIndex・ootoriIndex：いつも最後の2組）と7節（show の toriIndex・ootoriIndex）。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

// 決まりそのもの（n 組のとき）
const toriOf = (n) => (n >= 2 ? n - 2 : null);
const ootoriOf = (n) => (n >= 1 ? n - 1 : null);

// 通しプレイの数（seed 1〜）
const SEEDS = 300;
test('トリ・大トリは、本番のどの時点でも、いつも最後の2組（view の toriIndex・ootoriIndex）', () => {
  const { Dopa, E } = D.load();
  let shows = 0;
  let showSteps = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const rnd = D.mulberry32(seed * 104729);
    let state = E.create({ seed });
    for (let n = 0; n < D.STEP_CAP; n++) {
      const acts = E.actions(state);
      if (!acts.length) break;
      const v = E.view(state);
      if (v.show) {
        const len = v.show.slots.length;
        assert.equal(len, v.show.total, `seed ${seed}: slots の数と total が違う`);
        assert.equal(v.show.ootoriIndex, ootoriOf(len), `seed ${seed} index ${v.show.index}: 本番の大トリが最後の組でない（view.show.ootoriIndex）`);
        assert.equal(v.show.toriIndex, toriOf(len), `seed ${seed} index ${v.show.index}: 本番のトリが最後から2組目でない（view.show.toriIndex）`);
        if (v.show.index === 0) shows++;
        assert.deepEqual(Array.from(v.show.slots, (x) => x.singerId), Array.from(state.cast, (c) => c.id), `seed ${seed} index ${v.show.index}: 本番の並びが出場者の並びと違う`);
        showSteps++;
      }
      state = E.apply(state, D.pickAction(acts, rnd)).state;
    }
  }
  assert.ok(shows >= 60, `本番に ${shows} 回しか出会わなかった`);
  // 本番は1組ずつ見る＝1年に出場の組数（config の cast.perTeam × 2。15.1 で12→8）回以上
  const cast = Dopa.config.cast.perTeam * 2;
  assert.ok(showSteps >= shows * cast, `本番を1組ずつ ${showSteps} 回しか見なかった（年の数 ${shows}、1年に ${cast} 組）`);
});
