'use strict';
// 画面 show が「最後の2組がトリと大トリ」を並びの位置（n−2・n−1）で決め打ちしている前提を見張るテスト（持ち主：qa。T-209 の回143）。
// view.show には toriIndex・ootoriIndex がない（view.order にはある）ので、src/ui/screen-show.js の toriOf が位置で見ている。
// エンジンが「最後の2組」でなくなったら、この前提が崩れて本番の画面の印がずれる。そのときはここが落ちる（宿題：エンジンが view.show に足す）。
// 正は docs/api.md 2節（Dopa.show.toriIndex・ootoriIndex：いつも最後の2組）と7節（order の toriIndex・ootoriIndex）。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

test('トリ・大トリは、曲順（入れ替えたあとも）と本番のどちらでも、いつも最後の2組', () => {
  const { E } = D.load();
  let orders = 0;
  let shows = 0;
  let swaps = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const rnd = D.mulberry32(seed * 104729);
    let state = E.create({ seed });
    for (let n = 0; n < D.STEP_CAP; n++) {
      const acts = E.actions(state);
      if (!acts.length) break;
      const v = E.view(state);
      if (state.phase === 'order') {
        const len = v.order.slots.length;
        assert.equal(v.order.ootoriIndex, len >= 1 ? len - 1 : null, `seed ${seed}: 大トリが最後の組でない`);
        assert.equal(v.order.toriIndex, len >= 2 ? len - 2 : null, `seed ${seed}: トリが最後から2組目でない`);
        orders++;
      }
      if (state.phase === 'show' && v.show.index === 0) {
        // 画面 show は、slots の数 n から n−2・n−1 を見る（曲順の発表のあと大晦日までに降板があると、本番は曲順より1組少ないことがある）
        const len = v.show.slots.length;
        assert.equal(len, v.show.total, `seed ${seed}: slots の数と total が違う`);
        shows++;
      }
      const a = D.pickAction(acts, rnd);
      if (a.type === 'swap') swaps++;
      state = E.apply(state, a).state;
    }
  }
  assert.ok(orders >= 60, `曲順の発表に ${orders} 回しか出会わなかった`);
  assert.ok(shows >= 60, `本番に ${shows} 回しか出会わなかった`);
  assert.ok(swaps >= 10, `入れ替えを ${swaps} 回しか出さなかった`);
});
