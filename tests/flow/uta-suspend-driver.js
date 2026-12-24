'use strict';
// 活動自粛の通しテスト（uta-suspend*.test.js）が使う道具（持ち主：qa。回448 で uta-suspend.test.js から移した。中身は同じ）。テストではない。

const assert = require('node:assert/strict');
const M = require('./uta-m7-driver.js');

const { D, stepAction, apply } = M;

const suspendedIds = (Eng, s) => Eng.view(s).singers.filter((q) => q.suspended).map((q) => q.id);

// 1年を、打診はおまかせ・降板は rnd で選んで進め、活動自粛の起きた所を1件ずつ fn に渡す。戻り：年の終わり（result）の state と、歌った歌手
function playYear(x, start, rnd, fn) {
  let s = start;
  const events = [];
  const sung = new Map();
  for (let n = 0; s.phase !== 'result'; n += 1) {
    assert.ok(n < D.STEP_CAP, `結果に着かない（${s.phase}）`);
    let a = stepAction(x.E, s);
    if (s.phase === 'trouble') {
      const acts = x.E.actions(s);
      a = acts[Math.floor(rnd() * acts.length)];
    }
    const r = apply(x.E, s, a);
    for (const e of r.events) {
      events.push({ e, before: s, after: r.state });
      if (e.type === 'performed') sung.set(e.singerId, e);
      if (fn) fn(e, s, r);
    }
    s = r.state;
  }
  return { state: s, events, sung };
}

module.exports = { suspendedIds, playYear };
