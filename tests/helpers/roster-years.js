'use strict';
// 年の始めの顔ぶれ（T-602 の (2)。企画書15.1・D-070）の確かめ。seed 1〜1000 × 2つの AI × 1〜5年目を、ROSTER_PARTS の組ごとに
// 別のファイル（tests/engine/roster-years-1〜4.test.mjs）で並べて回す（T-707 で分けた。前は roster-t602.test.mjs の1件で約4分）。
// ①②は組ごとに見る。どの組も満たせば、1〜1000 をまとめた平均・割合も必ず満たす（組の平均の重みつきの平均・組の数の合計なので）。しきい値は同じ

const assert = require('node:assert/strict');
const { loadEngine } = require('./engine.js');

const ROSTER_PARTS = [[1, 250], [251, 500], [501, 750], [751, 1000]]; // roster-t602.test.mjs が、1〜1000 を覆うことを見る
const OFF_RATE_MAX = 0.01; // ② 外れる年の割合の上限（D-070：1% 以下）
const YEARS_MIN = 5; // 見た年の数の下限（seed 1つあたり。1〜1000 で 5000年より多い、と同じ）

function registerRosterYears(test, part) {
  const Dopa = loadEngine();
  const config = Dopa.config;
  const GENRES = config.genres.map((g) => g.key);
  const [from, to] = ROSTER_PARTS[part];

  test(`(2) 年の始めの顔ぶれ：seed ${from}〜${to} の1〜5年目（2つの AI）で、人数は全部の年で growth.roster の幅の中。古いジャンル寄りは年目ごとの平均で守り、外れる年は ${OFF_RATE_MAX * 100}% 以下、1年目は必ず16組・必ず古いジャンル寄り（D-070）`, () => {
    const r = config.growth.roster;
    const idx = (k) => GENRES.indexOf(k);
    let years = 0;
    const off = [];
    const sums = {}; // `${policy} ${year}` → { old, young, n }
    for (const policy of ['balanced', 'popular']) {
      for (let seed = from; seed <= to; seed += 1) {
        const run = Dopa.sim.playRun({ seed, mode: 'normal', policy });
        for (const y of run.yearRows) {
          if (y.year > 5) break;
          const label = `${policy} seed ${seed} ${y.year}年目`;
          assert.ok(y.rosterSize >= r.min && y.rosterSize <= r.max, `${label}：人数 ${y.rosterSize}`);
          const g = y.rosterGenres;
          assert.equal(g.reduce((a, n) => a + n, 0), y.rosterSize, label);
          const old = g[idx('enka')] + g[idx('kayo')] + g[idx('y90')];
          const young = g[idx('y20')] + g[idx('now')];
          if (y.year === 1) {
            // ③ 1年目は必ず16組、必ず古いジャンル寄り
            assert.equal(y.rosterSize, 16, label);
            assert.ok(old > young, `${label}：1年目の演歌・歌謡曲・90年代 ${old} が 2020年代・今年 ${young} より多くない`);
          }
          if (old < young) off.push(`${label}（古い ${old}・新しい ${young}）`);
          const key = `${policy} ${y.year}年目`;
          const sum = sums[key] || (sums[key] = { old: 0, young: 0, n: 0 });
          sum.old += old;
          sum.young += young;
          sum.n += 1;
          years += 1;
        }
      }
    }
    assert.ok(years > (to - from + 1) * YEARS_MIN, `見た年 ${years}`);
    // ① 年目ごと（AI ごと）の平均で、古い3ジャンルの合計 ＞ 2020年代・今年の合計
    for (const policy of ['balanced', 'popular']) {
      for (let year = 1; year <= 5; year += 1) {
        const sum = sums[`${policy} ${year}年目`];
        assert.ok(sum && sum.n > 0, `${policy} ${year}年目：見た年がない`);
        const avgOld = sum.old / sum.n;
        const avgYoung = sum.young / sum.n;
        assert.ok(avgOld > avgYoung, `${policy} ${year}年目（${sum.n}年）：平均の演歌・歌謡曲・90年代 ${avgOld.toFixed(2)} が 2020年代・今年 ${avgYoung.toFixed(2)} より多くない`);
      }
    }
    // ② 外れる年（古い ＜ 新しい）は全部の年の 1% 以下
    assert.ok(off.length <= years * OFF_RATE_MAX, `外れた年 ${off.length}/${years}（上限 ${OFF_RATE_MAX * 100}%）：${off.slice(0, 5).join('、')}${off.length > 5 ? ' ほか' : ''}`);
  });
}

module.exports = { ROSTER_PARTS, registerRosterYears };
