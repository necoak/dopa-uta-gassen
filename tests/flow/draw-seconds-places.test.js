'use strict';
// T-816（道具。qa）：tests/engine/draw-seconds-t816.test.mjs の穴をふさぐ見張り。
// あのテストは、src/ui/screen-draw.js の長さの「数」は読むが、その数を「どこに足すか」は写してある。足す所が変わっても緑のままになるので、
// ここでは「抽選の演出の長さを決めている行」が変わっていないことを、ソースの字で見る。
// 落ちたら：(1) config.sim.drawSeconds と draw-seconds-t816 の castMs・stageMs・hostMs を、新しい使い方に合わせる
//           (2) docs/qa/draw-seconds.tpl.js を回して、画面が本当に使う長さ（ui.motion.log）と sim の秒が同じことを確かめる
//           (3) この下の行を直す

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT } = require('../helpers/engine.js');

const code = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'screen-draw.js'), 'utf8').replace(/\/\/[^\n]*/g, '').replace(/[ \t]+/g, ' ');
const count = (re) => (code.match(re) || []).length;

test('抽選の演出の長さを決める行が、config.sim.drawSeconds を合わせたときと同じ', () => {
  const lines = [
    'var items = rows.map(function (r, i) { return itemOf(r, one, i === rows.length - 1 ? OOTORI_SHAKE_MS : 0); });',
    "var items = list.map(function (t) { return itemOf(t, one, t.kind === 'guest' ? GUEST_SHAKE_MS : 0); });",
    'return { rarity: x.rarity, cut: (one ? D.cutMs.one : D.cutMs.many)[x.rarity] || 0, shake: one ? 0 : wait };',
    "ms: r.ms + (h.rarity === 'SSR' ? HOST_CUT_MS : 0),",
    'ms: r.ms,',
    "D.play.start({ name: 'draw:' + v.phase, ms: show.ms, root: show.screen, frame: show.frame, done: show.done });",
  ];
  for (const line of lines) assert.equal(code.split(line).length - 1, 1, `src/ui/screen-draw.js のこの行が変わった（頭の注を読む）：${line}`);
});

test('長さの定数・長さの項目・演出の始め口が、増えても減ってもいない', () => {
  assert.deepEqual([...new Set(code.match(/\b[A-Z_]+_MS\b/g))].sort(), ['GUEST_SHAKE_MS', 'HOST_CUT_MS', 'HOST_STILL_MS', 'OOTORI_SHAKE_MS', 'STILL_MS']);
  assert.equal(count(/\bOOTORI_SHAKE_MS\b/g), 2);
  assert.equal(count(/\bGUEST_SHAKE_MS\b/g), 2);
  assert.equal(count(/\bHOST_CUT_MS\b/g), 2);
  assert.equal(count(/\bms: /g), 3); // wheel・host・play.start。歌手と演出は ui.draw.flip が作った ms のまま
  assert.equal(count(/\.ms\b\s*[-+*/]?=(?!=)/g), 0); // あとから ms を書き換えない
  assert.equal(count(/\bD\.play\.start\b/g), 1);
  assert.equal(count(/\bitemOf\(/g), 3);
});
