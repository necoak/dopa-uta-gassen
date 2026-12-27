'use strict';
// 勝手に起きる軽いトラブル（企画書2節「勝手に起きるもの」・10節「権利」、D-013・D-107 (a1)。T-107。M8 の T-802b で軽いものだけにした）。Dopa.trouble。
// 履歴の行（主な話）を1つ出すだけで、画面は開かず、出場する8組も変わらない。週刊誌の報道のときだけ、その歌手の話題性が上がることがある。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側（uta.js の doAdvance）の Dopa.rng を使う。
// 数値と文はすべて config.trouble から読む。state に自分の形は持たない。
//
// 乱数を引く順（1日に1回）：chance(light.prob) → 起きたら weighted（出場者の誰か。重み lightWeight）→ weighted（kinds.light の prob）→ tabloid なら between（lightBuzzDelta）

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

  // 軽いトラブルが誰に起きるかの重み（企画書15.2a「お騒がせ」。docs/api.md 11.7 (u3)）：1、お騒がせなら × effect.weight
  trouble.lightWeight = function (singer) {
    const e = Dopa.singers.effectOf(singer, 'scandal');
    return e && typeof e.weight === 'number' ? e.weight : 1;
  };

  // 週刊誌の報道で話題性の上がり幅に足す分（T-617。お騒がせなら effect.buzz、ほかは 0）
  trouble.tabloidBonus = function (singer) {
    const e = Dopa.singers.effectOf(singer, 'scandal');
    return e && typeof e.buzz === 'number' ? e.buzz : 0;
  };

  // 軽いトラブルの抽選。起きたら state.singers の話題性を書き換え、{ item } を返す。起きなければ null
  trouble.rollLight = function (state, rng, day) {
    const c = cfg();
    if (!rng.chance(c.light.prob)) return null;
    // 誰に起きるか：出場者の並びで、重み lightWeight（持ち味のない歌手はみな 1。T-617）。重みがみな 1 なら T-616 までの pick と同じ歌手になる
    // （weighted も next() を1回引き、整数の重みの引き算は丸めが出ないので、floor(next() × 人数) 番目と同じ）
    const castList = state.cast.map((x) => state.singers.find((y) => y.id === x.id) || { id: x.id });
    const id = rng.weighted(castList, (x) => trouble.lightWeight(x)).id;
    const s = state.singers.find((x) => x.id === id);
    const kind = rng.weighted(c.kinds.light);
    const fill = Dopa.calendar.fill;
    let text;
    if (kind.key === 'tabloid') {
      const range = Dopa.config.singer.statRange.buzz;
      const before = s.buzz;
      // T-617：お騒がせは、話題性の上がり幅に effect.buzz を足す（乱数の数は同じ）
      const after = Dopa.util.clamp(before + rng.between(c.lightBuzzDelta[0], c.lightBuzzDelta[1]) + trouble.tabloidBonus(s), range[0], range[1]);
      s.buzz = after;
      text = after !== before ? fill(c.texts.tabloidBuzz, { name: s.name, before, after }) : fill(c.texts.tabloid, { name: s.name });
    } else {
      text = fill(c.texts[kind.key], { name: s.name });
    }
    return { item: Dopa.calendar.feedItem(day, 'trouble', text) };
  };

  Dopa.trouble = trouble;
})(typeof globalThis !== 'undefined' ? globalThis : this);
