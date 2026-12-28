'use strict';
// タップと履歴の行を数える道具（docs/qa/tap-count.tpl.js・docs/qa/feed-count.mjs。T-601。持ち主：qa）の、道具としての形を見張る。
// 画面を動かす式（tap-count）は、ブラウザがいる `node tools/shot.mjs title --eval` でしか回せないので、ここでは「式の引数が全部ひな形にある」
// 「何を1タップと数えるかの表と画面の目印が頭の注にある」「最後の行が決まった形の文」だけを見る。数え方の確かめは docs/qa/log.md の記録（検証の qa が回す）。
// feed-count はエンジンだけなので、ここで少ない seed を実際に回して、最後の行の形と引数の扱いを見る。

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const TAP = fs.readFileSync(path.join(ROOT, 'docs', 'qa', 'tap-count.tpl.js'), 'utf8');

test('tap-count.tpl.js：替える目印は __MODE__・__SEEDS__・__YEARS__・__LIVE__ の4つだけ', () => {
  const marks = [...new Set(TAP.match(/__[A-Z][A-Z0-9]*__/g) || [])].sort();
  assert.deepEqual(marks, ['__LIVE__', '__MODE__', '__SEEDS__', '__YEARS__']);
});

test('tap-count.tpl.js：3つの通し方（auto・manual・manual-popular）と、何を1タップと数えるかの表・画面の目印が頭の注にある', () => {
  const head = TAP.slice(0, TAP.indexOf('(async () =>'));
  for (const mode of ['auto', 'manual', 'manual-popular']) assert.ok(head.includes('//   ' + mode), mode + ' の説明がない');
  assert.ok(head.includes('何を1タップと数えるか'), '何を1タップと数えるかの表がない');
  assert.ok(head.includes('式が頼る画面の目印'), '画面の目印の一覧がない');
  // 表の画面の行（budget〜result・year）がそろっている
  for (const sc of ['budget', 'plan', 'sponsor', 'news', 'offer', 'stage', 'guest', 'cut', 'announce', 'trouble', 'order', 'show', 'result', 'year']) {
    assert.ok(new RegExp('//   \\| ' + sc + ' \\|').test(head), '表に ' + sc + ' の行がない');
  }
  // M7（PO の判断 (b14)。企画書16.1）：育成スピンがなくなったので、表に train の行はない
  assert.ok(!/\/\/   \| train \|/.test(head), '表に train の行が残っている');
  // M7（(b14)・D-075。企画書16.6）：声がけ会議の行と「M7 で足した止まる画面は押した数で数える」の行があり、手で決める通し方は閉じたときの声がけが AI と同じことを確かめる
  assert.ok(/\/\/   \| booking \|/.test(head), '表に booking の行がない');
  assert.ok(head.includes('**押した数で数える**'), '「M7 で足した止まる画面は押した数で数える」の行がない');
  assert.ok(TAP.includes("throw new Error('声がけ会議を閉じたときの声がけが AI の声がけと違う"), '声がけが AI と違うときに止まる分岐がない');
});

test('tap-count.tpl.js：押せないとき・見つからないときは例外で止め、最後の行は「タップ: <mode> 1年あたり 平均 xx.x（n 年）」の形', () => {
  assert.ok(TAP.includes("throw new Error('見つからない: '"), '見つからないときに止まる分岐がない');
  assert.ok(TAP.includes("throw new Error('押せない: '"), '押せないときに止まる分岐がない');
  assert.ok(/lines\.push\('タップ: ' \+ MODE \+ ' 1年あたり 平均 ' \+ mean\.toFixed\(1\) \+ '（' \+ n \+ ' 年）'\);\s*\n\s*return/.test(TAP), '最後の行の形が決まった形でない');
});

test('feed-count.mjs：最後の行は「履歴: 1年あたり 流れる xx.x 行（全部 yy.y 行）」。引数が正しくなければ終了コード2', () => {
  const script = path.join(ROOT, 'docs', 'qa', 'feed-count.mjs');
  const ok = spawnSync(process.execPath, [script, '--seeds', '1-3', '--years', '1', '--policy', 'none'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  const lines = ok.stdout.trimEnd().split('\n');
  assert.match(lines[lines.length - 1], /^履歴: 1年あたり 流れる \d+\.\d 行（全部 \d+\.\d 行）$/);
  assert.match(ok.stdout, /none：3 年/, '1年目だけ・3シード・none なので 3 年');
  const bad = spawnSync(process.execPath, [script, '--seeds', 'abc'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(bad.status, 2);
  // 消した遊び方の名前（T-815）は、none として黙って数えずに断る
  const old = spawnSync(process.execPath, [script, '--seeds', '1-1', '--policy', 'balanced'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(old.status, 2, old.stdout);
});
