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

// 遊び方の「ボタン」の段落と、本番の最後の組の動きが合っていること（T-501 の回226。D-057 (1)・宿題 H-052 (1)）。
// 背景：本番の最後の組のリールが回っているあいだも主ボタンは「結果へ」のまま（押すとリールと曲を止めて結果へ進む）。ほかのリールの「止める」と
// 違うこの1か所を、遊び方の文が書いている。文だけ前の言い方に戻っても、本番の動きだけ変わっても、画像（遊び方の箱のいちばん下は写らない）では気づけないので、文字で見張る。
function buttonParagraph() {
  const block = howtoBlock();
  const m = block.match(/\['ボタン',\s*'([^']*)'\]/);
  assert.ok(m, 'HOWTO に「ボタン」の段落がない（見出しを変えたら、この見張りも直す）');
  return m[1];
}

test('遊び方：「ボタン」の段落は「止める」と、本番の最後の組だけ「結果へ」であることを書いている（D-057 (1)）', () => {
  const p = buttonParagraph();
  assert.ok(/「止める」/.test(p), '「止める」の説明がない');
  assert.ok(/最後の組/.test(p) && /「結果へ」/.test(p), '本番の最後の組のリールのあいだは主ボタンが「結果へ」であることが書かれていない（D-057 (1)）');
});

test('本番（screen-show.js）：全員が歌ったあとの主ボタンは「結果へ」のまま（最後の組のリール中も）。変えたら遊び方の文も直す', () => {
  const show = fs.readFileSync(path.join(ROOT, 'src', 'ui', 'screen-show.js'), 'utf8');
  assert.ok(/var showDone = view\(\)\.show\.done;/.test(show), 'showDone の決め方（view().show.done）が変わった。最後の組のリール中の主ボタンが変わったなら、遊び方「ボタン」の文（D-057 (1)）を直す');
  assert.ok(/showDone\s*\n?\s*\? ui\.primaryRow\('結果へ'/.test(show), '全員のあとの主ボタンが「結果へ」でなくなった。遊び方「ボタン」の文（D-057 (1)）を直す');
});

// 企画書16.12（歌手選びを1年の4回に分ける。D-093・D-096）の遊び方の文（T-738 の完了条件 6。T-740 で足した）。画像には遊び方の箱の下のほうが写らないので、
// 文字で見張る。前の版の言い方（声がけ会議・9月の打診・本命と大穴の列・作戦のボタン）が戻っていないことも見る
test('遊び方：出演交渉は4回（5月 企画／8月 夏フェスと推し／9月 流行り／10月 世代）。★の意味と、★がいつも正解ではないこと、見込みの数え方、空けた枠は10月、を書き、前の版の言い方が残っていない', () => {
  const block = howtoBlock();
  for (const [month, view] of [['5月', '企画'], ['8月', '夏フェス'], ['9月', '流行り'], ['10月', '世代']]) assert.match(block, new RegExp(`\\['${month}',\\s*'[^']*${view}`), `${month}の回の視点（${view}）がない`);
  assert.match(block, /1年に4回/);
  assert.match(block, /★[^']*見どころに合う/, '★の意味');
  assert.match(block, /★がいつも正解とは限りません/, '★がいつも正解ではないこと');
  assert.match(block, /このあとをおすすめのまま進めたとき/, '見込みの数え方（D-091 (e2)）');
  assert.match(block, /空けた枠は、?10月/, '空けた枠は10月');
  for (const old of ['声がけ会議', '9月の打診', '本命・対抗', '作戦', '秋の打診', '春の声がけ']) assert.ok(!block.includes(old), `遊び方に前の版の言い方「${old}」`);
});
