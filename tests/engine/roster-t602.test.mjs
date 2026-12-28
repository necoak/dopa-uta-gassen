// 顔ぶれ16組・各組4組（計8組）のテスト（T-602。企画書15.1、D-066、docs/api.md 11.1）。数の固定（顔ぶれ16・各組4・need の幅）は config.test.js。
// (2) 年の始めの顔ぶれ（D-070）：1〜5年目で、人数は全部の年で growth.roster の幅の中。古いジャンル寄りは
//     ①年目ごと（1〜5年目）の平均で 演歌・歌謡曲・90年代の合計 ＞ 2020年代・今年の合計、②外れる年（古い ＜ 新しい）は全部の年の 1% 以下、
//     ③1年目は必ず16組・必ず古いジャンル寄り（古い ＞ 新しい）。中身は tests/helpers/roster-years.js、回すのは roster-years-1〜4.test.mjs（T-707 で分けた）
// (4) 本番の時刻（完了条件9）：8組でも放送の時間を等分し、トリ・大トリの時刻が放送の時間に収まる
// T-802b で消した項目：(1) 打診で8組そろう・(3) 代役とケチ進行の候補・(5) M5 の保存から続ける（どれも、なくなった仕組み。版1の保存を読まないことは save.test.mjs）

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { ROSTER_PARTS } = require('../helpers/roster-years.js');

const Dopa = loadEngine();
const config = Dopa.config;
const NEED = config.cast.perTeam * 2;

// ---------------------------------------------------------------------------
// (2) 年の始めの顔ぶれ（人数と内訳）
// ---------------------------------------------------------------------------

// 重いので、seed の範囲を4つに分け、別のファイル（roster-years-1〜4.test.mjs）で並べて回す（T-707）。確かめの中身は tests/helpers/roster-years.js の1か所。
// ここでは、4つの組が 1〜1000 をすき間も重なりもなく覆い、ファイルがそろっていることを見る
test(`(2) 年の始めの顔ぶれ：seed 1〜1000 を分けた組（roster-years-1〜${ROSTER_PARTS.length}.test.mjs）が、すき間も重なりもなく全部を覆う`, () => {
  assert.equal(ROSTER_PARTS[0][0], 1);
  for (let i = 1; i < ROSTER_PARTS.length; i += 1) assert.equal(ROSTER_PARTS[i][0], ROSTER_PARTS[i - 1][1] + 1);
  assert.equal(ROSTER_PARTS[ROSTER_PARTS.length - 1][1], 1000);
  const dir = path.dirname(fileURLToPath(import.meta.url));
  const files = fs.readdirSync(dir).filter((f) => /^roster-years-\d+\.test\.mjs$/.test(f)).sort();
  assert.deepEqual(files, ROSTER_PARTS.map((_, i) => `roster-years-${i + 1}.test.mjs`));
  files.forEach((f, i) => assert.ok(fs.readFileSync(path.join(dir, f), 'utf8').includes(`registerRosterYears(test, ${i});`), f));
});

// ---------------------------------------------------------------------------
// (4) 本番の時刻
// ---------------------------------------------------------------------------

test('(4) 本番の時刻：8組（と、組の数が違う7・6組）でも放送の時間を等分し、トリ・大トリの時刻は放送の時間の中', () => {
  const c = config.show;
  for (const n of [NEED, NEED - 1, NEED - 2]) {
    const t = Dopa.show.times(n);
    assert.equal(t.length, n);
    assert.equal(t[0], c.start);
    for (let i = 1; i < n; i += 1) assert.ok(t[i] > t[i - 1], `${n}組：${i}組目`);
    const step = (c.end - c.start) / n;
    t.forEach((x, i) => assert.equal(x, c.start + Math.round(i * step), `${n}組：${i}組目は等分`));
    const tori = t[Dopa.show.toriIndex(n)];
    const ootori = t[Dopa.show.ootoriIndex(n)];
    assert.ok(c.start <= tori && tori < ootori && ootori < c.end, `${n}組：トリ ${tori}・大トリ ${ootori}`);
  }
});
