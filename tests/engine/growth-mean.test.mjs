// 宿題 H-008 (2)：勢い・人気の平均が年ごとに上がり続けない（企画書3節「歌手は年をまたいで育つ」。T-110・D-080 (2)）。
// 600 シード × 10 年を1つの平均で見るので重い（約1分半）。ほかの育ちのテスト（growth.test.mjs）と並べて回せるように、T-707 で別のファイルにした。
// 中身・シードの範囲・しきい値は同じ。シードの範囲で分けると、組ごとの平均の偶然のぶれで合否が決まってしまう（D-080 (2)）ので、分けない

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { loadEngine } = require('../helpers/engine.js');
const { playYears } = require('../helpers/play-years.js');

const U = loadEngine().engine;

test('H-008 (2)：年の進行ごと何年回しても、顔ぶれの人気・話題性の平均（結果のとき）は1年目から大きく離れない（600 シード × 10 年）', () => {
  // シードは 1〜600（D-080 (2)。しきい値3は変えていない）。30 個では合否がシードの偶然で決まる
  // （「今年の話題」を足す前の版でも、30 個ずつ 20 組のうち 10 組が3を超えていた）ので、平均の離れを測れる数にした
  const sum = {};
  for (let seed = 1; seed <= 600; seed += 1) {
    playYears(U, seed, 10, {
      onResult: (s) => {
        const x = (sum[s.year] = sum[s.year] || { pop: 0, buzz: 0, n: 0 });
        x.pop += s.singers.reduce((a, b) => a + b.popularity, 0) / s.singers.length;
        x.buzz += s.singers.reduce((a, b) => a + b.buzz, 0) / s.singers.length;
        x.n += 1;
      },
    });
  }
  const avg = (y, k) => sum[y][k] / sum[y].n;
  // T-109 まで（平均へ戻りがなかった）は、10年目に人気 約 +9、話題性 約 +21 上がっていた
  for (let y = 2; y <= 10; y += 1) {
    assert.ok(Math.abs(avg(y, 'pop') - avg(1, 'pop')) < 3, `${y}年目の人気 ${avg(y, 'pop')}（1年目 ${avg(1, 'pop')}）`);
    assert.ok(Math.abs(avg(y, 'buzz') - avg(1, 'buzz')) < 3, `${y}年目の話題性 ${avg(y, 'buzz')}（1年目 ${avg(1, 'buzz')}）`);
  }
});
