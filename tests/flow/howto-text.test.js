'use strict';
// 遊び方の文（src/ui/screen-title.js の HOWTO）が企画書の言い方と合っていることの見張り（持ち主：qa。T-404 の回198。宿題 H-048 の (1)）。
//
// 背景：T-403 の遊び方に「最後の組がトリと大トリです」と書かれ、企画書（docs/game-design.md 2節の「最後の2組がトリと大トリ」）と
// 違って、組（朱組・銀組）とも1組ずつの出番とも読めた。T-404 で直したが、画像では見えない所（遊び方の箱の下のほう）の文なので、
// 画像の比較（e2e・shot）は戻っても気づけない。文字で見張る。
// 画面（DOM）は読まず、ソースの文字を読む（HOWTO は screen-title.js の中の配列。画面の登録のあとでないと取り出せないため）。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const TITLE = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'screen-title.js'), 'utf8');
const DESIGN = fs.readFileSync(path.join(ROOT, 'docs', 'game-design.md'), 'utf8');

function howtoBlock() {
  const start = TITLE.indexOf('var HOWTO = [');
  assert.ok(start >= 0, 'screen-title.js に var HOWTO = [ がない（置き場所を変えたら、この見張りも直す）');
  const end = TITLE.indexOf('\n  ];', start);
  assert.ok(end > start, 'HOWTO の終わりが見つからない');
  return TITLE.slice(start, end);
}

test('遊び方：トリと大トリは「最後の2組」（企画書 2節と同じ。「最後の組がトリと大トリ」に戻らない）', () => {
  const block = howtoBlock();
  assert.match(DESIGN, /最後の2組がトリと大トリ/, '企画書の言い方が変わった（この見張りの正を見直す）');
  assert.ok(block.includes('最後の2組がトリと大トリです'), '遊び方に「最後の2組がトリと大トリです」がない');
  assert.ok(!/最後の組がトリ/.test(block), '「最後の組がトリ」と書いている（企画書は最後の2組。組＝朱組・銀組とも1組ずつの出番とも読める）');
});

test('遊び方：数値（確率・年数・社数・額）を書かない（変わるので。企画書のあとで config が動いても嘘にならない）', () => {
  const block = howtoBlock();
  // 「2つの組」「最後の2組」「1組ずつ」「3回」のような言い回しの数は許し、%・億円・年目・秒の数は許さない
  assert.ok(!/[0-9０-９]+\s*(%|％|億円|年目|秒|社)/.test(block), '遊び方に確率・額・年・秒・社の数が入っている');
});
