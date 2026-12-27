'use strict';
// 勝手に起きる軽いトラブル（企画書2節「勝手に起きるもの」・10節「権利」、D-013・D-107 (a1)。T-107。M8 の T-802b で軽いものだけにした）。Dopa.trouble。
// 履歴の行（主な話）を1つ出すだけで、画面は開かず、出場する8組も変わらない。週刊誌の報道のときだけ、その歌手の話題性が上がることがある。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側（uta.js の doAdvance）の Dopa.rng を使う。
// 数値と文はすべて config.trouble から読む。state に自分の形は持たない。
//
// 乱数を引く順（1日に1回）：chance(light.prob) → 起きたら pick（出場者の誰か）→ weighted（kinds.light の prob）→ tabloid なら between（lightBuzzDelta）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const trouble = {};

  function cfg() {
    return Dopa.config.trouble;
  }

  // 起きうる期間か（config.trouble.light.from の翌日から、本番の前の日まで）
  trouble.inPeriod = function (state, day) {
    const { dayIndex } = Dopa.calendar;
    return day > dayIndex(cfg().light.from) && day < dayIndex(Dopa.config.calendar.eventDates.show) && state.cast.length > 0;
  };

  // 軽いトラブルの抽選。起きたら state.singers の話題性を書き換え、{ item } を返す。起きなければ null
  trouble.rollLight = function (state, rng, day) {
    const c = cfg();
    if (!rng.chance(c.light.prob)) return null;
    const { id } = rng.pick(state.cast);
    const s = state.singers.find((x) => x.id === id);
    const kind = rng.weighted(c.kinds.light);
    const fill = Dopa.calendar.fill;
    let text;
    if (kind.key === 'tabloid') {
      const range = Dopa.config.singer.statRange.buzz;
      const before = s.buzz;
      const after = Dopa.util.clamp(before + rng.between(c.lightBuzzDelta[0], c.lightBuzzDelta[1]), range[0], range[1]);
      s.buzz = after;
      text = after !== before ? fill(c.texts.tabloidBuzz, { name: s.name, before, after }) : fill(c.texts.tabloid, { name: s.name });
    } else {
      text = fill(c.texts[kind.key], { name: s.name });
    }
    return { item: Dopa.calendar.feedItem(day, 'trouble', text) };
  };

  Dopa.trouble = trouble;
})(typeof globalThis !== 'undefined' ? globalThis : this);
