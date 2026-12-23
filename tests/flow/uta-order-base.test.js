'use strict';
// 曲順の画面の「はじめの順」の前提（持ち主：qa。回434-2。T-711 の再検証で足した）。
// 画面（src/ui/screen-show.js）は、動かしたあとの「得」（今年の話題の上乗せの差し引き）を、曲順の画面を最初に描いたときの順からくらべる。
// はじめの順は view になく、画面が覚えるだけ。これが嘘にならないのは、次の3つが成り立つあいだ。エンジンや保存を変えて崩れたら、ここで分かる。
// - 企画書16.2・16.4：曲順は約束の枠どおりで始まる（開いた時点で調整なし）。例外は1つだけ（T-705。企画書16.7「（声がけしていない引退の歌手は）大トリを
//   求める」）：打診で呼んだラストステージの歌手がいる年は、その歌手が大トリ（8番目）に入り、そこにいるはずだった声がけの歌手1組だけが「動かした」で始まる。
//   画面（T-712）は、この形で開く曲順を前提にする
// - docs/api.md 8.1節：続きの保存は年の始めだけ。曲順の途中（動かす前も、動かしたあとも）は保存できないので、「続きから」は年の始めに戻る
// - 年の始めから同じ操作をたどると、同じ曲順に着く（開き直したあとの「はじめの順」が、開き直す前と同じ）

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

const SEEDS = 60;
const YEARS = 3;

function step(x, state) {
  const acts = x.E.actions(state);
  if (!acts.length) return null;
  return x.E.apply(state, state.phase === 'year' ? acts[0] : x.Dopa.sim.decide(state, 'balanced')).state;
}

test('16.2・16.4・api.md 8.1 曲順は調整なしで始まり、曲順の途中は保存されず、年の始めの保存から同じはじめの順に着く', () => {
  const x = D.load();
  let orders = 0;
  let moved = 0;
  let resumed = 0;
  let bumped = 0; // ラストステージの歌手に大トリを譲った形で開いた曲順
  for (let seed = 1; seed <= SEEDS; seed += 1) {
    let state = x.E.create({ seed });
    let run = x.Dopa.save.toRun(state);
    let year = 1;
    let seenYear = 0; // その年の曲順を最初に開いたときだけ見る（AI は曲順の中で swap を出す）
    for (let n = 0; state && n < 5000 && year <= YEARS; n += 1) {
      const view = x.E.view(state);
      if (view.year !== year) {
        year = view.year;
        run = x.Dopa.save.toRun(state);
        if (year > YEARS) break;
        assert.ok(run, `seed ${seed}・${year}年目：年の始めの保存が作れない`);
      }
      if (state.phase === 'order' && seenYear !== year) {
        seenYear = year;
        const label = `seed ${seed}・${year}年目`;
        const ids = Array.from(view.order.slots, (s) => s.singerId);
        const guests = view.singers.filter((q) => q.lastStage && !q.booked);
        const ootori = view.singers.find((q) => q.id === ids[ids.length - 1]);
        // 大トリに声がけしていた歌手（打診で呼んだラストステージの歌手がいるときだけ、動かされていてよい）
        const ousted = guests.length ? Array.from(view.singers).filter((q) => q.booked === 'ootori') : [];
        assert.deepEqual(Array.from(view.order.adjust, (q) => q.singerId), ousted.map((q) => q.id), `${label}：曲順の画面を開いた時点の調整`);
        if (guests.length) assert.ok(guests.some((q) => q.id === ootori.id), `${label}：打診で呼んだラストステージの歌手がいるのに大トリでない`);
        if (ousted.length) bumped += 1;
        assert.equal(x.Dopa.save.toRun(state), null, `${label}：曲順の途中の state が保存できる（続きから、で動かした順に戻る）`);
        orders += 1;
        const swap = x.E.actions(state).find((a) => a.type === 'swap');
        if (swap) {
          assert.equal(x.Dopa.save.toRun(x.E.apply(state, swap).state), null, `${label}：曲順を動かした state が保存できる`);
          moved += 1;
        }
        // 開き直して「続きから」：年の始めの保存から同じ進め方をたどる
        let again = x.Dopa.save.resume(JSON.parse(JSON.stringify(run)));
        assert.ok(again, `${label}：年の始めの保存が読めない`);
        for (let k = 0; again && again.phase !== 'order' && k < 3000; k += 1) again = step(x, again);
        assert.ok(again && again.phase === 'order', `${label}：続きから曲順の画面に着かない`);
        assert.deepEqual(Array.from(x.E.view(again).order.slots, (s) => s.singerId), ids, `${label}：続きからの曲順が、開き直す前のはじめの順と違う`);
        resumed += 1;
      }
      state = step(x, state);
    }
  }
  assert.ok(orders >= SEEDS && moved >= SEEDS && resumed === orders, `見た曲順が少ない（${orders}・${moved}・${resumed}）`);
  assert.ok(bumped >= 3, `大トリを譲った形で開いた曲順 ${bumped}（例外が空回り）`);
});
