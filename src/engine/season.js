'use strict';
// 夏フェスと、今年の流行り（企画書16.12。docs/api.md 12.12。D-093・D-094。T-734）。Dopa.season。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。本筋の乱数（state.rng）を引かない。数値と文は config.season から読む。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   season = { fest: [{ singerId, crowd }]（1位から3つ。crowd は動員。万人） | null, trend: <流行りのキー> | null }   年の始めは両方 null。8月・9月の回を開いたときに決まる
//   history[].trend = その年の流行りのキー（去年と同じものを避けるため。result.historyRow）
//
// 企画書16.12の文 → 式（7E7）：
//   「夏フェスの結果（1〜3位と動員）」 → fest（8月の候補3人だけの順位。勢いを重みに1位から引く）
//   「今年の流行り」「夏フェスの順位と流行りは、毎年変わる」 → drawTrend（9月の候補にできる歌手に合う人がいる種類から引く）
//   「1位は当たりの確率2倍」「流行りに合えば上乗せ2倍」「『当たりなし』になる企画の年も、フェス1位と流行りに合う人は当たりが戻る」 → rules と plan.odds
//   「イベント枠の効き目は、今年の流行りに合う歌手に付く」 → fitsTrend（show.js の isFeatureFit）
//
// 乱数の流れ：「stream:何の:シード:年」の文字から作る（plan.js と同じ作り）。fest：順位ごとに weighted（だれが）→ float（動員）　trend：pick

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const season = {};

  function cfg() {
    return Dopa.config.season;
  }

  // from は流れの名前（省けば、その年の本当の流れ。見込み（forecast.js）だけが、別の流れを渡す）
  function streamOf(what, state, from) {
    return Dopa.rng.create(Dopa.rng.toSeed((from || [cfg().stream]).concat([what, Number(state.seed) >>> 0, state.year]).join(':')));
  }

  // 夏フェスの順位（singers は8月の札の歌手。1位から）
  season.fest = function (state, singers, from) {
    const rng = streamOf('fest', state, from);
    const rest = singers.slice();
    return cfg().fest.crowd.slice(0, rest.length).map(([min, max]) => {
      const s = rng.weighted(rest, (x) => x.buzz);
      rest.splice(rest.indexOf(s), 1);
      return { singerId: s.id, crowd: Dopa.util.round(rng.float(min, max), 1) };
    });
  };

  // 今年の流行り（config.season.trend.kinds の1つ。まだ決まっていなければ null）
  season.trendOf = (state) => Dopa.util.find(cfg().trend.kinds, state.season.trend);

  // 流行り kind に合う歌手か（曲のジャンルか、強く届く世代）
  season.fits = function (kind, singer) {
    const { genres, gens } = kind.who;
    return genres ? genres.includes(singer.genre) : Dopa.config.generations.some((g, i) => gens.includes(g.key) && Dopa.show.isStrong(singer.reach[i]));
  };

  season.fitsTrend = function (state, singer) {
    const kind = season.trendOf(state);
    return !!kind && season.fits(kind, singer);
  };

  // 今年の流行りのキーを引く。pool は9月の候補にできる歌手。合う人のいる種類のうち、去年と同じもの・今年の企画の相手と同じジャンルのものを避ける
  // （残らなければ去年と同じもの以外、それもなければ合う人のいる全部）
  season.drawTrend = function (state, pool, from) {
    const last = (state.history.find((h) => h.year === state.year - 1) || {}).trend;
    const theme = Dopa.plan.themeOf(state);
    const own = (theme && theme.who && theme.who.genres) || [];
    const able = cfg().trend.kinds.filter((k) => pool.some((s) => season.fits(k, s)));
    const fresh = able.filter((k) => k.key !== last);
    const apart = fresh.filter((k) => !(k.who.genres || []).some((g) => own.includes(g)));
    const list = [apart, fresh, able, cfg().trend.kinds].find((x) => x.length);
    return streamOf('trend', state, from).pick(list).key;
  };

  // その歌手がその行の札にいるときに足す、当たりの決まり（plan.js の決まり odds の形。なければ空）：8月の1位・9月の流行りに合う人
  season.rules = function (state, singer, rowKey) {
    const round = Dopa.config.booking.rounds.find((r) => r.rows.includes(rowKey));
    const first = (state.season.fest || [])[0];
    if (round.season === 'fest' && first && first.singerId === singer.id) return [{ kind: 'odds', prob: cfg().fest.prob }];
    if (round.season === 'trend' && season.fitsTrend(state, singer)) return [{ kind: 'odds', value: cfg().trend.value }];
    return [];
  };

  // その回を開いた日の、履歴の主な話の文（夏フェスの結果・今年の流行り。5月の回は null）
  season.newsOf = function (state, round) {
    const t = cfg().texts;
    const fill = Dopa.calendar.fill;
    if (round.season === 'trend') return fill(t.trend, season.trendOf(state));
    if (round.season !== 'fest') return null;
    const list = state.season.fest.map((x, i) => fill(t.rank, { rank: i + 1, name: state.singers.find((s) => s.id === x.singerId).name, crowd: x.crowd }));
    return fill(t.fest, { list: list.join(t.sep) });
  };

  // view の trend（どの phase でも。9月に決まる前は null）
  season.trendView = function (state) {
    const k = season.trendOf(state);
    return k && { key: k.key, title: k.title, who: k.who };
  };

  Dopa.season = season;
})(typeof globalThis !== 'undefined' ? globalThis : this);
