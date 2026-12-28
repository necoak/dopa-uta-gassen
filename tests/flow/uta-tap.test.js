'use strict';
// 企画書15.3「タップを減らす」を、企画書の文から確かめるテスト（持ち主：qa。回323。T-606・T-619。T-804 で M8 の新しい流れに直した）。
//
// 確かめる文（docs/game-design.md 15.3、D-072）：知らせだけの画面（「OK」「次へ」しか押せないもの）を止まる画面にしない。
//   いまの流れで知らせだけなのは、本番の全員のあと（T-619。D-072 (k2)）だけ。止める画面（本番の途中・結果・年の進行・終わり）には印がない。
// 数は企画書にないもの（知らせを出す秒数）だけ config から読み、数秒（1〜5秒）の中にあることを見る。
// 画面（`notice` の見せ方）は UI の持ち場。ここはエンジンの view と actions の約束だけを見る（docs/api.md 11.3 (r1)〜(r4)）。
// T-804 で、なくなった画面の確かめ（開いたときのおすすめ・打診・ニュース・ケチ進行・おまかせで削る）を外した（docs/qa/m8-removed.md の T-804 の節）。
// 抽選の画面（T-806〜）の確かめは、入った回に足す。

const test = require('node:test');
const assert = require('node:assert/strict');
const D = require('./uta-driver.js');

const { Dopa, E } = D.load();

const types = (acts) => Array.from(acts, (a) => a.type);
const plain = (v) => JSON.parse(JSON.stringify(v));
const reach = (state, phase) => D.press(E, state, (s) => s.phase === phase);

const SCAN_SEEDS = 60;

test('15.3 知らせだけの画面：本番の全員のあと、にだけ印があり（押せるのは proceed だけ。数秒）、止める場面（本番の途中・結果・年の進行・終わり）には印がない。view と actions は同じ state なら同じ（state は動かない）', () => {
  const seen = { notice: 0, showMiddle: 0, result: 0, year: 0, ending: 0 };
  for (let seed = 1; seed <= SCAN_SEEDS; seed += 1) {
    D.playOne(E, {
      seed,
      onStep({ result }) {
        const st = result.state;
        const v = E.view(st);
        const acts = E.actions(st);
        const before = JSON.stringify(st);
        assert.deepStrictEqual(plain(E.view(st)), plain(v), `seed ${seed}：同じ state の view が2回で違う（${st.phase}）`);
        assert.deepStrictEqual(plain(E.actions(st)), plain(acts), `seed ${seed}：同じ state の actions が2回で違う（${st.phase}）`);
        assert.equal(JSON.stringify(st), before, `seed ${seed}：view / actions が state を動かした（${st.phase}）`);
        const done = !!v.show && v.show.done === true;
        const n = v.notice;
        if (done && types(acts).join() === 'proceed') {
          assert.ok(n && n.only === true, `seed ${seed}：知らせだけの画面（${st.phase}）に印がない`);
          assert.equal(n.holdSec, Dopa.config.timing.noticeHold, 'holdSec が config.timing.noticeHold と違う');
          assert.ok(n.holdSec >= 1 && n.holdSec <= 5, `止めずに出す秒数が数秒でない ${n.holdSec}`);
          seen.notice += 1;
        } else {
          assert.equal(n, null, `seed ${seed}：止める画面（${st.phase}）に知らせだけの印が出ている`);
        }
        if (v.show && !v.show.done) { seen.showMiddle += 1; assert.deepStrictEqual(types(acts), ['perform']); }
        if (v.result) seen.result += 1;
        if (v.ending) seen.ending += 1;
        if (!v.show && !v.result && !v.ending) seen.year += 1;
      },
    });
  }
  for (const k of Object.keys(seen)) assert.ok(seen[k] >= SCAN_SEEDS, `見た数 ${k}=${seen[k]}（${JSON.stringify(seen)}）`);
});

test('15.3 本番：1組ずつ歌っているあいだは止まる（perform だけ・印なし）。全員が歌ったあとは知らせだけ（proceed だけ・印あり）で、結果へ進むと印は消える', () => {
  for (let seed = 1; seed <= 12; seed += 1) {
    let s = reach(E.create({ seed }), 'show');
    const total = E.view(s).show.total;
    for (let i = 0; i < total; i += 1) {
      assert.equal(E.view(s).notice, null, `seed ${seed}：${i}組目の前に印がある`);
      assert.deepStrictEqual(types(E.actions(s)), ['perform']);
      s = E.apply(s, { type: 'perform' }).state;
      if (i < total - 1) assert.equal(E.view(s).notice, null, `seed ${seed}：${i + 1}組目のあと（まだ歌う組がいる）に印がある`);
    }
    assert.equal(E.view(s).show.done, true);
    assert.deepStrictEqual(plain(E.actions(s)), [{ type: 'proceed' }]);
    assert.deepStrictEqual(plain(E.view(s).notice), { only: true, holdSec: Dopa.config.timing.noticeHold });
    const next = E.apply(s, { type: 'proceed' }).state;
    assert.equal(next.phase, 'result');
    assert.equal(E.view(next).notice, null, '結果は取り返しのつかない知らせなので止める');
  }
});

