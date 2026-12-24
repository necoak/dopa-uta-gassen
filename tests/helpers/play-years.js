'use strict';
// 年をまたいで何年も遊ぶ道具（tests/engine/growth.test.mjs・growth-mean.test.mjs。T-707 で growth.test.mjs から移した。中身は同じ）

const assert = require('node:assert/strict');

const plain = (v) => JSON.parse(JSON.stringify(v));

// actions の先頭で年を進め、結果に着くたびに onResult(state)。更迭の年も続けて見るため、結果の判定を「目標に届かず」に書き換えて nextYear を出す
// （更迭までで終わると何十年も見られないので。書き換えるのは judged.verdict と missStreak だけで、育ちの決まりには関わらない）。
// onNextYear(before, result)：nextYear の前の state と apply の戻り。onStep(before, action, result)：それ以外の操作
function playYears(E, seed, years, { onResult, onNextYear, onStep } = {}) {
  let s = E.create({ seed });
  for (let i = 0; i < 200000 && s.year <= years; i += 1) {
    if (s.phase === 'result') {
      if (onResult) onResult(s);
      if (s.year === years) return s;
      const x = plain(s);
      if (x.judged.verdict === 'fired') {
        x.judged.verdict = 'warned';
        x.missStreak = 1;
      }
      const r = E.apply(x, { type: 'nextYear' });
      assert.notEqual(r.events[0].type, 'rejected', JSON.stringify(r.events[0]));
      if (onNextYear) onNextYear(x, r);
      s = r.state;
      continue;
    }
    const acts = E.actions(s);
    assert.ok(acts.length, `${s.phase} で操作がない`);
    const r = E.apply(s, acts[0]);
    assert.notEqual(r.events[0] && r.events[0].type, 'rejected', `${s.phase} ${JSON.stringify(r.events[0])}`);
    if (onStep) onStep(s, acts[0], r);
    s = r.state;
  }
  return s;
}

module.exports = { playYears };
