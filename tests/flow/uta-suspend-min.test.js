'use strict';
// 企画書16.5・D-083 (1)：活動自粛・降板・引退が重なって出場が最少の年でも番組が成り立つ（持ち主：qa。回439。期待の決め方は uta-suspend.test.js の頭の注）。
// 回448：並べて回すと縮むように、3つのファイルに分けた（uta-suspend・uta-suspend-mix・uta-suspend-min。seed の範囲・回数・しきい値は同じ。道具は uta-suspend-driver.js）。

const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./uta-m7-driver.js');

const { D, load, scaffold } = M;

const CAST = 8;
const MIN_CAST = 6; // 降板は1年に2回まで（D-083 (1)「6組を割らないため」）

test('組み合わせ：出場が最少の年でも番組が成り立つ。活動自粛・降板が重なり、引退の歌手がみな来ず、取り消しもして、ランダムに遊んでも、操作がなくならず、打診で8組そろい、本番は6組以上が歌って終わる', (t) => {
  const x = load(scaffold.keepGoing, scaffold.allAnnounce, scaffold.neverComes, scaffold.alwaysSuspend, scaffold.manyTroubles, scaffold.manySurges);
  const sizes = {};
  let shows = 0;
  let suspended = 0;
  let away = 0;
  for (let seed = 1; seed <= 150; seed += 1) {
    let sung = 0;
    D.playOne(x.E, {
      seed: 7000 + seed,
      yearCap: 3,
      maxSteps: D.STEP_CAP_LONG,
      // 降板は半分を「枠を詰める」にして、少ない年を作る
      chooser: (state, actions, rnd) => (state.phase === 'trouble' && rnd() < 0.7 ? actions.find((a) => a.type === 'shrink') : D.pickAction(actions, rnd)),
      onStep({ before, result }) {
        assert.ok(!(result.events.length === 1 && result.events[0].type === 'rejected'), `seed ${seed}：出た操作が断られた`);
        for (const e of result.events) {
          if (e.type === 'suspended') suspended += 1;
          else if (e.type === 'retireAnnounced' && e.away) away += 1;
          else if (e.type === 'eventClosed' && e.key === 'offer') assert.equal(M.castOf(x.E, result.state).length, CAST, `seed ${seed}：打診で8組そろわない`);
          else if (e.type === 'performed') sung += 1;
          else if (e.type === 'showEnded') {
            assert.ok(sung >= MIN_CAST && sung <= CAST, `seed ${seed}・${before.year}年目：歌った組 ${sung}`);
            assert.equal(sung, M.castOf(x.E, result.state).length);
            sizes[sung] = (sizes[sung] || 0) + 1;
            sung = 0;
            shows += 1;
          }
        }
      },
    });
  }
  t.diagnostic(`本番 ${shows}回。歌った組の数 ${JSON.stringify(sizes)}、活動自粛 ${suspended}、引退で来ない ${away}`);
  assert.ok(shows >= 250 && sizes[MIN_CAST] >= 20 && suspended >= 200 && away >= 30, `${shows}・${JSON.stringify(sizes)}・${suspended}・${away}`);
});
