'use strict';
// トリ・大トリが「いつも最後の2組」であることの見張り（持ち主：qa。T-209 の回143 に書き、T-301 の回156 に作り直した）。
// T-301 で view.show に toriIndex・ootoriIndex が入った（画面 show は T-302 からこれで印を決める。それまでは screen-show.js の toriOf が
// 並びの位置で決めている）。だからこのテストは、エンジンの view.show の値を、企画書と api.md 2節・7節の決まり
// （トリ＝最後から2組目 n−2、大トリ＝最後の組 n−1。1組なら大トリだけ。n は show.slots の数）から出した期待と比べる。
// 期待はエンジンの関数（Dopa.show.toriIndex）から取らない（取ると、エンジンが決まりを変えても一緒に動いて落ちない）。
// 通しプレイの各年で見る：曲順の発表（view.order）、本番の始めから終わりまで1組ごと（view.show）、
// 本番の slots が曲順の発表のときの並びの順のままかどうか（降板した組は抜けるか代役に替わるだけ。回160 で、数えるだけだったのを見るようにした）。
// 正は docs/api.md 2節（Dopa.show.toriIndex・ootoriIndex：いつも最後の2組）と7節（order と show の toriIndex・ootoriIndex）。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

// 決まりそのもの（n 組のとき）
const toriOf = (n) => (n >= 2 ? n - 2 : null);
const ootoriOf = (n) => (n >= 1 ? n - 1 : null);

// 通しプレイの数（seed 1〜）。降板で組が減る年（下の shrunk）に出会う下限 1 を保つため、顔ぶれが減った 15.1 で 60→300 に増やした（60 では出会わず、150 でも1回だけだった）。下限は下げていない
const SEEDS = 300;
test('トリ・大トリは、曲順（入れ替えたあとも）と本番のどちらでも、いつも最後の2組（view の toriIndex・ootoriIndex）', () => {
  const { Dopa, E } = D.load();
  let orders = 0;
  let shows = 0;
  let showSteps = 0;
  let swaps = 0;
  let shrunk = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const rnd = D.mulberry32(seed * 104729);
    let state = E.create({ seed });
    let orderLast = null; // 曲順の発表で最後に見た並び（歌手の id）
    for (let n = 0; n < D.STEP_CAP; n++) {
      const acts = E.actions(state);
      if (!acts.length) break;
      const v = state.phase === 'order' || state.phase === 'show' ? E.view(state) : null; // view は重いので、見る phase だけ作る
      if (state.phase === 'order') {
        const len = v.order.slots.length;
        assert.equal(v.order.ootoriIndex, ootoriOf(len), `seed ${seed}: 曲順で大トリが最後の組でない`);
        assert.equal(v.order.toriIndex, toriOf(len), `seed ${seed}: 曲順でトリが最後から2組目でない`);
        orderLast = v.order.slots.map((x) => x.singerId);
        orders++;
      }
      if (state.phase === 'show') {
        // 本番は、曲順の発表のあと大晦日までに降板があると、曲順より組が減ることがある。slots の数 n から n−2・n−1
        const len = v.show.slots.length;
        assert.equal(len, v.show.total, `seed ${seed}: slots の数と total が違う`);
        assert.equal(v.show.ootoriIndex, ootoriOf(len), `seed ${seed} index ${v.show.index}: 本番の大トリが最後の組でない（view.show.ootoriIndex）`);
        assert.equal(v.show.toriIndex, toriOf(len), `seed ${seed} index ${v.show.index}: 本番のトリが最後から2組目でない（view.show.toriIndex）`);
        if (v.show.index === 0) {
          shows++;
          if (orderLast && len < orderLast.length) shrunk++;
        }
        // 回160（T-302 の検証の qa）：本番の slots は、曲順の発表の最後の並びの順のまま。降板した組が抜けるか代役に替わるだけで、
        // 残った歌手どうしの前後は変わらない。並びが逆になったり入れ替わったりすると、toriIndex・ootoriIndex の位置が合っていても、
        // トリ・大トリの歌手が別人になる
        if (orderLast) {
          const ids = v.show.slots.map((x) => x.singerId);
          const keptInShow = ids.filter((id) => orderLast.includes(id));
          const keptInOrder = orderLast.filter((id) => ids.includes(id));
          assert.deepEqual(keptInShow, keptInOrder, `seed ${seed} index ${v.show.index}: 本番の並びが曲順の発表と違う（曲順 ${orderLast.join(',')}、本番 ${ids.join(',')}）`);
        }
        showSteps++;
      }
      const a = D.pickAction(acts, rnd);
      if (a.type === 'swap') swaps++;
      state = E.apply(state, a).state;
    }
  }
  assert.ok(orders >= 60, `曲順の発表に ${orders} 回しか出会わなかった`);
  assert.ok(shows >= 60, `本番に ${shows} 回しか出会わなかった`);
  // 本番は1組ずつ見る＝1年に出場の組数（config の cast.perTeam × 2。15.1 で12→8）回以上
  const cast = Dopa.config.cast.perTeam * 2;
  assert.ok(showSteps >= shows * cast, `本番を1組ずつ ${showSteps} 回しか見なかった（年の数 ${shows}、1年に ${cast} 組）`);
  assert.ok(swaps >= 10, `入れ替えを ${swaps} 回しか出さなかった`);
  // 降板で組が減った年（曲順より本番の組が少ない）に出会うこと。出会わないと「減ったあとも最後の2組」を見ていない
  assert.ok(shrunk >= 1, `組が減った年に ${shrunk} 回しか出会わなかった（seed 1〜${SEEDS}）`);
});
