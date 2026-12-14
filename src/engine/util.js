'use strict';
// 共通の小道具。丸め、平均、ロジスティック、深いコピーなど。
// 見本のゲームの能力とランク（config.abilityKeys・config.ranks）に依る rankOf・rankScore・total・topAverage は T-201 で消した
// （歌手のランクは config.singer.ranks と Dopa.singers.rankOf）。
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

  // 画面に出す数値（内部は小数でもよい。表示は切り捨て）
  util.show = function (value) {
    return Math.floor(value);
  };

  util.average = function (values) {
    if (!values.length) return 0;
    let sum = 0;
    for (const v of values) sum += v;
    return sum / values.length;
  };

  // 差からロジスティックで確率を出す（差0で50%。scale が小さいほど差が効く）
  util.logistic = function (diff, scale) {
    return 1 / (1 + Math.exp(-diff / scale));
  };

  util.find = function (list, key) {
    for (const item of list) if (item.key === key) return item;
    return null;
  };

  util.keyed = function (list) {
    const out = {};
    for (const item of list) out[item.key] = item;
    return out;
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

  Dopa.util = util;
})(typeof globalThis !== 'undefined' ? globalThis : this);
