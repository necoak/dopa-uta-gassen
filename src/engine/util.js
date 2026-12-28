'use strict';
// 共通の小道具。範囲に収める、表から引く、深いコピー、丸め。
// 見本のゲームの能力とランク（config.abilityKeys・config.ranks）に依る rankOf・rankScore・total・topAverage は T-201 で消した
// （歌手のランクは config.singer.ranks と Dopa.singers.rankOf）。
// どこからも呼ばれていなかった show・average・logistic・keyed は T-204 で消した（宿題 H-030）。
// ここに「ゲームの数値」は置かない。数値はすべて src/engine/config.js（CLAUDE.md）。
//
// モジュールではなく普通のスクリプト。globalThis.Dopa に登録する（docs/dev-plan.md 8節）。

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const util = {};

  util.clamp = function (value, min, max) {
    if (value < min) return min;
    if (value > max) return max;
    return value;
  };

  util.find = function (list, key) {
    for (const item of list) if (item.key === key) return item;
    return null;
  };

  // JSON にできる素の値だけの深いコピー（docs/api.md 1節）。
  // apply は渡された state を書き換えないので、入口でこれを通す
  util.clone = function (value) {
    if (value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) {
      const out = new Array(value.length);
      for (let i = 0; i < value.length; i += 1) out[i] = util.clone(value[i]);
      return out;
    }
    const out = {};
    for (const key of Object.keys(value)) {
      const v = value[key];
      if (v === undefined) continue; // undefined は state に入れない（docs/api.md 1節）
      out[key] = util.clone(v);
    }
    return out;
  };

  // 小数の見た目をそろえる（イベントに入れる数字など）
  util.round = function (value, digits) {
    const p = Math.pow(10, digits || 0);
    return Math.round(value * p) / p;
  };

  util.sumOf = (list, of) => list.reduce((a, x) => a + of(x), 0);

  Dopa.util = util;
})(typeof globalThis !== 'undefined' ? globalThis : this);
