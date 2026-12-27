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

  // list のうち、rank（点の関数の並び）の先頭の点から比べていちばんよいもの。同じ点が並んだら、軽い点 light の高い順に n 個だけ、重い点 heavy を数えて比べる（heavy がなければ
  // light のいちばん高いもの。同じなら前）。歌手選びのおすすめ（booking.js・casting.js）が使う
  util.bestOf = function (list, rank, light, heavy, n) {
    let rest = list;
    for (const of of rank) {
      if (rest.length === 1) return rest[0];
      const points = rest.map(of);
      const best = Math.max(...points);
      rest = rest.filter((x, i) => points[i] === best);
    }
    const top = (items, of) => items.map((x) => ({ x, at: of(x) })).sort((a, b) => b.at - a.at).map((y) => y.x);
    rest = top(rest, light);
    return rest.length === 1 || !heavy ? rest[0] : top(rest.slice(0, n), heavy)[0];
  };

  Dopa.util = util;
})(typeof globalThis !== 'undefined' ? globalThis : this);
