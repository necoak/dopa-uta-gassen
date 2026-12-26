'use strict';
// 目標に届く見込み（企画書16.10「根拠を見て選べる出演交渉」。docs/api.md 12.11。D-090・D-091。T-729）。Dopa.forecast。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。渡された state を書き換えず、本筋の乱数（state.rng）を引かない。同じ引数なら同じ答え。
// 数値はすべて config.forecast から読む。視聴率・世代の取りこぼし・当たり・断られる確率の式と、その config はここに書かない・読まない：
//   視聴率・取りこぼし・札の予想 → show.js（forecastParts・meanOf・factorOf・genLine・rater・stageGain）　当たりの数 → booking.entriesOf・plan.odds・plan.flatCases
//   打診・おまかせ → casting.js（ask・autoOffer）と cards.js　お金・ケチ進行・演出 → money.js　会社が降りるか → binds.js
//
// 企画書16.10の文 → 式（7E7）：
//   「目標に届く見込み（%）」「エンジンが実際の本番の式から出し」 → board の chance（mix：場合ごとの平均視聴率を、ばらつき sd の正規分布で目標と比べて足す）
//   「全部はずれ〜全部当たりの幅」 → low・high（場合分けは mid と同じで、当たりだけを全部はずれ・全部当たりにした平均。当たり外れのある司会は期待値）
//   「届く世代の7つの升（足りない世代は赤）」 → genStates　「足りない世代に届く歌手の升は赤く光る」 → fills
//   「予想（その歌手が歌うあいだの視聴率）→ 当たったときの視聴率」 → cards（show.rater。本番のその枠にふつう付く分＝接戦・目玉・演出も入れて、本番の数字とそろえる。usualRater。D-092 (2)）
//   「札を押すたびに『見込み −10%・10代が×に』」 → boardChange
//   「作戦（手堅く・おすすめ・一発狙い）。どれも指名と約束を守り、世代の穴を空けない」 → tactics（T1〜T4）
//
// board の数え方（docs/api.md 12.11「見込みの出し方」）：これから先を「主ボタンだけで進めたら」で最後まで進めた仮の state を作り、本番の式で平均を出す。
//   春：いまの選び方で出演交渉を閉じる（springOf。まだ回していないので、当たりは場合分け）→ 秋へ
//   秋：asks の歌手に頼み、残りをおまかせで埋める（fillCast。返事のくじは別の流れ [stream, シード, 年, 何回目か]）を samples 回 → 1回ごとに本番の曲順まで進める（toShow：
//     ケチ進行はおまかせ・演出はおすすめ・会社が降りるかも本物の判定）
//   場合分け（mix）：1回の試しごとに、当たりの組み合わせの全部 ×「○組以上」の上乗せ × 当たり外れのある司会の2とおり × 1組来なくなる場合（drop。だれかは同じ重み）
//   入れないもの：急な話・急上昇・引退宣言・活動自粛（打診の前）・ニュース（sd・lift に含める）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const forecast = {};

  function cfg() {
    return Dopa.config.forecast;
  }

  function r1(v) {
    return Dopa.util.round(v, Dopa.config.rating.decimals);
  }

  // 標準正規分布の、x 以下になる確率（Abramowitz・Stegun 7.1.26 の近似。中の数は数学の定数で、ゲームの数値ではない）。くり返し使うので、はじめに1回だけ
  // 表（−STEEP〜STEEP を 1/FINE きざみ）にして、あいだは直線でつなぐ
  const STEEP = 5;
  const FINE = 50;
  let table = null;
  function normal(x) {
    const z = Math.abs(x) / Math.SQRT2;
    const t = 1 / (1 + 0.3275911 * z);
    const tail = 0.5 * t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-z * z);
    return x < 0 ? tail : 1 - tail;
  }
  // 平均 mean が、ばらつき sd の正規分布のまわりで目標 target に届く確率
  function reachChance(mean, target) {
    if (!table) table = Float64Array.from({ length: 2 * STEEP * FINE + 2 }, (v, i) => normal(i / FINE - STEEP));
    const at = ((mean + cfg().lift - target) / cfg().sd + STEEP) * FINE;
    if (at <= 0) return 0;
    if (at >= 2 * STEEP * FINE) return 1;
    const i = Math.floor(at);
    return table[i] + (table[i + 1] - table[i]) * (at - i);
  }

  // ---------------------------------------------------------------------------
  // 世代の升
  // ---------------------------------------------------------------------------

  // 札の7世代の届き方：['strong'|'some'|'none']（view の booking・offer の札の reach）
  forecast.reachOf = function (singer) {
    return singer.reach.map((v) => (Dopa.show.isStrong(v) ? 'strong' : v >= cfg().some ? 'some' : 'none'));
  };

  // 届き方の合計 v が、線 line（show.genLine）に対して 'ok'・'half'・'no' のどれか。足し算の誤差（1.05 が 1.0499999999999998 になる）で境目がずれないように、端を落として
  // から比べる（DIGITS は計算の誤差を落とすための桁で、ゲームの数値ではない）
  const DIGITS = 6;
  function genState(v, line) {
    const atLeast = (x) => Dopa.util.round(v, DIGITS) >= Dopa.util.round(x, DIGITS);
    return atLeast(line) ? 'ok' : atLeast(line * cfg().half) ? 'half' : 'no';
  }

  function coverOf(singers) {
    return Dopa.config.generations.map((x, g) => singers.reduce((a, s) => a + (s.reach[g] || 0), 0));
  }

  // 決まっている歌手 singers の世代の升（board の gens）
  function genStates(singers) {
    const line = Dopa.show.genLine(singers.length);
    return coverOf(singers).map((v, g) => {
      const { key } = Dopa.config.generations[g];
      return { key, label: key.slice(1), state: genState(v, line) };
    });
  }

  // ---------------------------------------------------------------------------
  // これから先を、主ボタンだけで進めた仮の state
  // ---------------------------------------------------------------------------

  // 出演交渉をいまの選び方で閉じて、打診を開いたところ（uta.js の closeBooking → openEvent の offer と同じ関数。当たりは入れない）
  function springOf(state) {
    const B = Dopa.booking;
    const s = Dopa.casting.draftState(state);
    s.bookings = B.entriesOf(state);
    s.money = B.withPicks(state, s.bookings);
    Dopa.binds.settle(s, 'booking');
    Dopa.money.cutAll(s);
    B.join(s);
    Dopa.cards.open(s);
    return s;
  }

  // 打診：先に asks の歌手へ（もう頼めなくなっていれば飛ばす）、残りはおまかせ。s を書き換える
  function fillCast(s, asks, rng) {
    const K = Dopa.casting;
    for (const a of asks) {
      const singer = s.singers.find((x) => x.id === a.singerId);
      if (!singer || s.cast.length >= K.need() || !Dopa.cards.rowOf(s, a.singerId)) continue;
      if (a.type === 'offerFarewellStage') {
        if (K.farewellStageOf(s, singer)) K.askFarewellStage(s, singer);
      } else if (K.feesFor(s, singer.id).some((f) => f.key === a.fee)) K.ask(s, rng, singer, a.fee);
    }
    K.autoOffer(s, rng);
  }

  // 打診を閉じてから本番の曲順まで（ケチ進行はおまかせで削る・演出はおすすめ・組み分けと曲順は最初の並び）。s を書き換える
  function toShow(s) {
    const m = Dopa.money;
    m.cutAll(s);
    s.choices.stage = m.recommendStage(s).ids;
    s.money = m.withStage(s, s.choices.stage);
    const cast = s.cast.map((c) => c.id);
    s.singers = s.singers.map((x) => (cast.includes(x.id) ? Object.assign({}, x) : x)); // 発表で話題性が動く分だけ複製する
    Dopa.casting.splitTeams(s);
    Dopa.casting.announceBuzz(s);
    Dopa.binds.settle(s, 'announce');
    m.cutAll(s);
    s.order = Dopa.show.initialOrder(s);
    Dopa.booking.move(s);
    Dopa.binds.settle(s, 'order');
    m.cutAll(s);
  }

  // 秋の試しの並び：本番の曲順まで進んだ仮の state（出場者がもうそろっていれば1つ）
  function samplesOf(state, asks) {
    const c = cfg();
    const count = state.cast.length >= Dopa.casting.need() ? 1 : c.samples;
    return Array.from({ length: count }, (x, k) => {
      const s = Dopa.casting.draftState(state);
      fillCast(s, asks, Dopa.rng.create(Dopa.rng.toSeed([c.stream, Number(state.seed) >>> 0, state.year, k].join(':'))));
      toShow(s);
      return s;
    });
  }

  // ---------------------------------------------------------------------------
  // 場合分け（頭の注の mix）
  // ---------------------------------------------------------------------------

  // m 個の札の、当たり外れの組み合わせの全部（2^m 通り。k 番目の組は、k を2進数で書いて 1 の札が当たり）ごとの数の並び
  //   chancesOf：その組になる確率（probs は札ごとの当たりの確率）　sumsOf：start ＋ 当たった札の gains の合計
  function chancesOf(probs) {
    const out = new Float64Array(1 << probs.length);
    out[0] = 1;
    probs.forEach((p, j) => {
      for (let k = 0; k < 1 << j; k += 1) {
        out[k + (1 << j)] = out[k] * p;
        out[k] *= 1 - p;
      }
    });
    return out;
  }
  function sumsOf(gains, start) {
    const out = new Float64Array(1 << gains.length);
    out[0] = start;
    gains.forEach((v, j) => {
      for (let k = 0; k < 1 << j; k += 1) out[k + (1 << j)] = out[k] + v;
    });
    return out;
  }

  // 1つの仮の state（samplesOf の1つ）の { chance, mid, low, high }（丸める前。lift は入れない）。odds は、まだ決まっていない当たり（{ <歌手>: { prob, value } }。秋は空）。
  // flatOf(s, 当たった組の数) は plan.flatCases、cache は show.forecastParts の入れ物
  function mix(s, odds, flatOf, cache) {
    const S = Dopa.show;
    const { drop, gap } = cfg();
    const parts = S.forecastParts(s, gap, cache);
    const cover = S.coverage(s);
    const open = parts.map((x, i) => Object.assign({ i }, odds[x.singerId])).filter((x) => x.prob > 0);
    const chances = chancesOf(open.map((x) => x.prob));
    const hits = sumsOf(open.map(() => 1), 0);
    const flats = Array.from({ length: open.length + 1 }, (x, k) => flatOf(s, open.length ? k : s.hitCount));
    const out = { chance: 0, mid: 0, low: 0, high: 0 };
    // skip：来なくなる組の番号（-1 はだれも欠けない）。欠けた組の時間は、残りの組で分け合う
    for (let skip = -1; skip < parts.length; skip += 1) {
      const weight = skip < 0 ? 1 - drop : drop / parts.length;
      if (!(weight > 0)) continue;
      const list = parts.filter((x, i) => i !== skip);
      const total = (of) => list.reduce((a, x) => a + of(x), 0);
      const count = total((x) => x.count);
      const factor = S.factorOf(skip < 0 ? cover : cover.map((v, g) => v - (parts[skip].singer.reach[g] || 0)));
      // 当たったときに増える分（来なくなった組の当たりは消える。「○組以上」の数には残る）
      const gain = (of) => open.map((x) => (x.i === skip ? 0 : of(x, parts[x.i]) / count));
      const raws = sumsOf(gain((x, y) => y.rawHit - y.raw), total((x) => x.raw) / count);
      const boosts = sumsOf(gain((x, y) => x.value * y.count), total((x) => x.boost * x.count) / count);
      const last = chances.length - 1;
      for (let k = 0; k <= last; k += 1) {
        let avg = 0;
        for (const f of flats[hits[k]]) {
          const v = S.meanOf(raws[k], boosts[k], factor, f.value);
          avg += f.p * v;
          if (chances[k] > 0) out.chance += weight * chances[k] * f.p * reachChance(v, s.target);
        }
        out.mid += weight * chances[k] * avg;
        if (k === 0) out.low += weight * avg;
        if (k === last) out.high += weight * avg;
      }
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // 上の板（docs/api.md 12.11 の board・boardChange）
  // ---------------------------------------------------------------------------

  // 出演交渉の札：[{ singer, row（config.booking.rows の1つ）, tier, odds, picked }]（行・札の並び）
  function springCards(state) {
    const c = Dopa.config.booking;
    return state.booking.rows.flatMap((r) =>
      r.cards.map((x) => {
        const singer = state.singers.find((s) => s.id === x.singerId);
        return { singer, row: Dopa.util.find(c.rows, r.key), tier: x.tier, odds: Dopa.plan.odds(state, singer, r.key, Dopa.util.find(c.tiers, x.tier)), picked: r.picks.includes(x.singerId) };
      }),
    );
  }

  // その行の枠の、出場者がそろったときの曲順の位置（0 から。はじめの2組は2つ）
  function placesOf(row) {
    return row.slots.map((key) => Dopa.show.slotIndex(key, Dopa.casting.need()));
  }

  const mean = (list) => list.reduce((a, x) => a + x, 0) / list.length;

  // 札の全額（声がけ料 ＋ 残り。億円）
  function costOfCard(singer) {
    const q = Dopa.booking.quote(singer);
    return Dopa.money.round(q.deposit + q.rest);
  }

  // 顔ぶれの平均のギャラ（打診で1組に払う額の目安）
  function usualFee(state) {
    return mean(state.singers.map((s) => Dopa.casting.amountOf(s, 'standard')));
  }

  // 残りが rest 億円のときの、おすすめの演出の id
  function stagesFor(state, rest) {
    return Dopa.money.recommendStage(Object.assign({}, state, { money: { decided: true, meeting: Dopa.money.round(Math.max(0, rest)), adjust: [], spend: [] } })).ids;
  }

  // 札の予想の物差し（D-092 (2)）：その枠で本番にふつう付く分（接戦・目玉・演出）も入れる。演出は、これから cost 億円を払ったあとの残りで買えるおすすめ（どの札を選んでも同じ）
  function usualRater(state, cost) {
    return Dopa.show.rater(state, { gap: cfg().gap, stage: stagesFor(state, Dopa.money.left(state.money) - cost) });
  }

  // 札 x が、その行（札の並び list）で選ばれたときに歌う枠の位置の全部（行の選べる数だけ選ぶ、x を含む組ごとに1つ。枠が1つの行なら1つ）。はじめの2組は、
  // 組んだ相手と人気を比べて1組目か2組目かが決まる（booking.js の assign）ので、いちばん人気の低い札は1組目だけ、高い札は2組目だけになる
  function singingPlaces(state, x, list) {
    const ways = combos(list, Math.min(list.length, x.row.slots.length)).filter((way) => way.includes(x));
    const slots = ways.map((way) => Dopa.booking.slotIn(state, x.row.key, way.map((y) => y.singer.id), x.singer.id));
    return [...new Set(slots)].map((key) => Dopa.show.slotIndex(key, Dopa.casting.need()));
  }

  // 春の札の予想（はじめの2組は、歌うことになる枠。singingPlaces）。これから払う額は、行ごとの札の平均 × 選べる数 ＋ 残りの枠の平均のギャラ
  function springRatings(state, cards) {
    let cost = usualFee(state) * Dopa.casting.need();
    for (const row of Dopa.config.booking.rows) {
      const list = cards.filter((x) => x.row === row);
      const take = Math.min(list.length, row.slots.length);
      if (take) cost += (mean(list.map((x) => costOfCard(x.singer))) - usualFee(state)) * take;
    }
    const rate = usualRater(state, cost);
    const out = {};
    for (const x of cards) {
      const places = singingPlaces(state, x, cards.filter((y) => y.row === x.row));
      const at = (boost) => r1(mean(places.map((i) => rate(x.singer, i, boost))));
      out[x.singer.id] = { rating: at(0), hitRating: x.odds.prob > 0 ? at(x.odds.value) : null };
    }
    return out;
  }

  // 秋の頼める札の予想（その行の位置で歌ったとき。引退を宣言した歌手は、受ければラストステージになるので、その上乗せも入れる）
  function autumnRatings(state) {
    const K = Dopa.casting;
    const last = state.retiring.filter((x) => K.canAskFarewell(state, x.singerId)).map((x) => x.singerId);
    const rate = usualRater(
      Object.assign({}, state, {
        cast: state.cast.concat(last.map((id) => ({ id }))),
        retiring: state.retiring.map((x) => (last.includes(x.singerId) ? Object.assign({}, x, { lastStage: true }) : x)),
      }),
      usualFee(state) * (K.need() - state.cast.length),
    );
    const out = {};
    for (const singer of Dopa.cards.asks(state)) {
      out[singer.id] = { rating: r1(rate(singer, Dopa.show.placeIndex(Dopa.cards.rowOf(state, singer.id).key, K.need()), 0)), hitRating: null };
    }
    return out;
  }

  // もとの state base（秋の始まり）から、1回の試しごとの mix の並び（丸める前）。shared（{ flats, parts }）は、同じ年の選び方どうしを比べるとき、同じ数を数え直さないための入れ物
  function mixes(base, asks, odds, shared) {
    // 番組全体への上乗せの場合分けは、試しどうしで司会（ケチ進行で替わりうる）と当たりの数が同じなら同じ
    const { flats, parts } = shared || { flats: {}, parts: {} };
    const flatOf = (s, hits) => {
      const key = s.choices.host + ':' + hits;
      return flats[key] || (flats[key] = Dopa.plan.flatCases(s, hits));
    };
    return samplesOf(base, asks).map((s) => mix(s, odds, flatOf, parts));
  }

  // mixes の並び → 目標に届く見込み（0〜1。丸める前）
  const chanceOf = (list) => mean(list.map((x) => x.chance));

  // 見込み { chance, mid } の a が b より高いか：画面に出す上下（cfg().chance）にはりついたら同じとみて、期待の平均視聴率 mid の高いほう（T-730）
  function isHigher(a, b) {
    const [min, max] = cfg().chance;
    const shown = (x) => Dopa.util.clamp(x.chance, min / 100, max / 100);
    return shown(a) > shown(b) || (shown(a) === shown(b) && a.mid > b.mid);
  }

  // chosen：決まっている歌手、others：まだ選んでいない札の歌手、base：秋を試すもとの state
  function boardOf(base, asks, odds, chosen, others, cards) {
    const list = mixes(base, asks, odds);
    const avg = (key) => r1(mean(list.map((x) => x[key])) + cfg().lift);
    const spring = odds !== NONE;
    const gens = genStates(chosen);
    const fills = {};
    for (const s of others) {
      const keys = gens.filter((x, g) => x.state === 'no' && Dopa.show.isStrong(s.reach[g])).map((x) => x.key);
      if (keys.length) fills[s.id] = keys;
    }
    const [min, max] = cfg().chance;
    return {
      chance: Dopa.util.clamp(Math.round(chanceOf(list) * 100), min, max),
      target: base.target,
      mid: avg('mid'),
      low: spring ? avg('low') : null,
      high: spring ? avg('high') : null,
      gens,
      fills,
      cards,
    };
  }
  const NONE = {}; // 秋（当たりはもう決まっている）

  // 選んだ春の札の、まだ決まっていない当たり（mix の odds）
  function oddsOf(picked) {
    return Object.fromEntries(picked.map((x) => [x.singer.id, x.odds]));
  }

  // 春に picks（{ <行のキー>: [singerId] }）を選んだときの見込み { chance, mid }（丸める前。その選び方の board と同じ数え方。picked はその札）
  function springChance(state, picks, picked, shared) {
    const booking = Object.assign({}, state.booking, { rows: state.booking.rows.map((r) => Object.assign({}, r, { picks: picks[r.key] })) });
    const list = mixes(springOf(Object.assign({}, state, { booking })), [], oddsOf(picked), shared);
    return { chance: chanceOf(list), mid: mean(list.map((x) => x.mid)) };
  }

  forecast.board = function (state, asks) {
    if (state.phase === 'booking' && state.booking && state.booking.stage === 'pick') {
      const cards = springCards(state);
      const odds = oddsOf(cards.filter((x) => x.picked));
      const singers = (on) => cards.filter((x) => x.picked === on).map((x) => x.singer);
      return boardOf(springOf(state), [], odds, singers(true), singers(false), springRatings(state, cards));
    }
    if (state.phase === 'offer') {
      const list = asks || [];
      const asked = (s) => list.some((a) => a.singerId === s.id);
      const coming = state.cast.map((c) => c.id);
      const chosen = state.singers.filter((s) => coming.includes(s.id) || asked(s));
      return boardOf(state, list, NONE, chosen, Dopa.cards.asks(state).filter((s) => !asked(s)), autumnRatings(state));
    }
    return null;
  };

  // 2つの board の差（画面に出ている数どうし。どちらかが null なら null）
  forecast.boardChange = function (before, after) {
    if (!before || !after) return null;
    const no = (b) => b.gens.filter((x) => x.state === 'no').map((x) => x.key);
    const diff = (key) => (before[key] === null || after[key] === null ? null : r1(after[key] - before[key]));
    return {
      chance: after.chance - before.chance,
      mid: diff('mid'),
      high: diff('high'),
      lost: no(after).filter((k) => !no(before).includes(k)),
      got: no(before).filter((k) => !no(after).includes(k)),
    };
  };

  // ---------------------------------------------------------------------------
  // 作戦（docs/api.md 12.11「作戦」）
  //
  // 札の組み合わせの全部を、board ではなく軽い点で比べ（light）、おすすめだけは上の数組を board と同じ数え方で測り直す（springChance。T-730）。
  // 軽い点：札の予想の係数の前の数字・届き方の足し算・当たりの組み合わせ・残りで買えるおすすめの演出・1組来なくなる場合。
  // まだ決まっていない組は、数字とギャラは顔ぶれの平均で、届き方は選んでいない歌手2人の組の全部の平均で数える（pairsOf。受けてくれやすい人・足りない世代の
  // 埋まる組ほど重く。出演の要求に足りない分を埋めない組は入れない）
  // 守る順：T1 指名の歌手を必ず入れる → T2 出演の要求を果たせる（binds.demands の ok。果たせない会社は除く）→ T3 声がけの合計が残りに収まる（収まる組がなければ、
  // 収まるまで行を空ける。指名の歌手は空けない。当たりのある行は後）→ T4 世代の升に 'no' を残さない（避けられなければ、いちばん少ない組）
  // ---------------------------------------------------------------------------

  // list から n 個を選ぶ組の全部（並びは list のまま）
  function combos(list, n) {
    if (n === 0) return [[]];
    return list.flatMap((x, i) => combos(list.slice(i + 1), n - 1).map((c) => [x].concat(c)));
  }

  // 行ごとの選び方の並びを掛け合わせた、全部の組み合わせ（[[札, …], …]）
  function product(ways) {
    return ways.reduce((out, list) => out.flatMap((a) => list.map((b) => a.concat(b))), [[]]);
  }

  // list のうち、cost がいちばん小さいものだけ
  function least(list, cost) {
    const costs = list.map(cost);
    const min = Math.min(...costs);
    return list.filter((x, i) => costs[i] === min);
  }

  // 秋に来る組の代わり：顔ぶれの2人の組の全部 [{ ids, p（2人とも受ける確率）, reach（届き方の合計）, counts（要求 demands ごとに当てはまる人数） }]
  function pairsOf(state, demands) {
    const list = state.singers.map((s) => ({ s, p: 1 - Dopa.casting.refusal(state, s, 'standard').p, counts: demands.map((b) => (Dopa.binds.counts(b, s) ? 1 : 0)) }));
    return combos(list, 2).map(([a, b]) => ({ ids: [a.s.id, b.s.id], p: a.p * b.p, reach: a.s.reach.map((v, g) => v + b.s.reach[g]), counts: a.counts.map((v, i) => v + b.counts[i]) }));
  }

  // 軽い点を付ける関数 light(picks)：[札, …] → { low, high, odds() }（丸める前。見込み odds()（{ chance, mid }）だけは重いので、呼んだときに数える）
  function lightOf(state, cards, demands) {
    const S = Dopa.show;
    const m = Dopa.money;
    const { drop, gap } = cfg();
    const need = Dopa.casting.need();
    const all = state.singers;
    const rate = S.rater(state);
    const total = coverOf(all);
    const typical = Object.assign({}, all[0], { genre: null, trait: null, star: null, reach: total.map((v) => v / all.length) }); // 顔ぶれの平均の歌手
    for (const key of ['popularity', 'skill', 'buzz']) typical[key] = mean(all.map((s) => s[key]));
    const fee = usualFee(state);
    const pairs = pairsOf(state, demands);
    const left = m.left(state.money);
    const close = S.closeMean(state, gap);
    const typicals = {};
    const otherRaw = (i) => (typicals[i] === undefined ? (typicals[i] = rate(typical, i, 0, true)) : typicals[i]);
    for (const x of cards) {
      x.places = placesOf(x.row);
      x.raw = mean(x.places.map((i) => rate(x.singer, i, 0, true)));
      x.lift = x.odds.prob > 0 ? mean(x.places.map((i) => rate(x.singer, i, 1, true))) - x.raw : 0;
    }
    const flats = Array.from({ length: need + 1 }, (x, k) => Dopa.plan.flatCases(state, k));
    const flat = (k) => flats[k].reduce((a, f) => a + f.p * f.value, 0);
    // 残り rest で買えるおすすめの演出の id（同じ残りは1回だけ数える）と、その演出が札の時間に足す分
    const stages = {};
    const stageOf = (rest) => {
      const key = m.round(Math.max(0, rest));
      if (!stages[key]) stages[key] = { ids: stagesFor(state, key), gains: new Map() };
      return stages[key];
    };
    const gainOf = (stage, x) => {
      if (!stage.gains.has(x)) stage.gains.set(x, mean(x.places.map((i) => S.stageGain(stage.ids, x.singer, i, need))));
      return stage.gains.get(x);
    };
    const sums = total.slice();
    return function (picks) {
      const rows = {};
      for (const x of picks) rows[x.row.key] = (rows[x.row.key] || 0) + 1;
      const taken = Dopa.config.booking.rows.flatMap((r) => placesOf(r).slice(0, rows[r.key] || 0));
      const free = Array.from({ length: need }, (x, i) => i).filter((i) => !taken.includes(i));
      const singers = picks.map((x) => x.singer);
      const cover = coverOf(singers);
      // 秋に来る組：pairsOf の組を、空いた数の分に伸ばして足したときの係数の平均 filled と、届き方の平均 share（1組あたり）
      const ids = singers.map((s) => s.id);
      const others = pairs.filter((x) => !ids.includes(x.ids[0]) && !ids.includes(x.ids[1]));
      const lacks = demands.map((b) => Math.min(2, b.value - singers.filter((s) => Dopa.binds.counts(b, s)).length));
      const meets = others.filter((x) => lacks.every((v, i) => x.counts[i] >= v));
      const share = total.map(() => 0);
      let filled = 0;
      let weights = 0;
      for (const x of meets.length ? meets : others) {
        for (let g = 0; g < sums.length; g += 1) sums[g] = cover[g] + (x.reach[g] * free.length) / 2;
        const f = S.factorOf(sums);
        const w = x.p * f;
        filled += w * f;
        weights += w;
        for (let g = 0; g < share.length; g += 1) share[g] += (w * x.reach[g]) / 2;
      }
      filled /= weights;
      for (let g = 0; g < share.length; g += 1) share[g] /= weights;
      const full = cover.map((v, g) => v + share[g] * free.length);
      const stage = stageOf(left - picks.reduce((a, x) => a + x.cost, 0) - fee * free.length);
      const raw = (picks.reduce((a, x) => a + x.raw + gainOf(stage, x), 0) + free.reduce((a, i) => a + otherRaw(i) + S.stageGain(stage.ids, typical, i, need), 0)) / need + close;
      const whole = S.factorOf(full);
      const without = (reach) => (filled * S.factorOf(full.map((v, g) => v - reach[g]))) / whole;
      const factor = (1 - drop) * filled + (drop / need) * (picks.reduce((a, x) => a + without(x.singer.reach), 0) + free.length * without(share));
      const open = picks.filter((x) => x.odds.prob > 0);
      const sum = (of) => open.reduce((a, x) => a + of(x), 0) / need;
      return {
        low: S.meanOf(raw, 0, factor, flat(0)),
        high: S.meanOf(raw + sum((x) => x.lift), sum((x) => x.odds.value), factor, flat(open.length)),
        odds() {
          const chances = chancesOf(open.map((x) => x.odds.prob));
          const hits = sumsOf(open.map(() => 1), 0);
          const raws = sumsOf(open.map((x) => x.lift / need), raw);
          const boosts = sumsOf(open.map((x) => x.odds.value / need), 0);
          const out = { chance: 0, mid: 0 };
          for (let k = 0; k < chances.length; k += 1) {
            for (const f of flats[hits[k]]) {
              const v = S.meanOf(raws[k], boosts[k], factor, f.value);
              out.chance += chances[k] * f.p * reachChance(v, state.target);
              out.mid += chances[k] * f.p * v;
            }
          }
          return out;
        },
      };
    };
  }

  // 作戦3つ：[{ key, picks: { <行のキー>: [singerId] } }]（config.forecast.tactics の並び）。state は、候補 state.booking.rows の決まった出演交渉（選び方は見ない）
  forecast.tactics = function (state) {
    const cards = springCards(state).map((x) => Object.assign(x, { cost: costOfCard(x.singer), must: Dopa.binds.nominatedBy(state, x.singer.id) !== null }));
    const left = Dopa.money.left(state.money);
    const rows = state.booking.rows.map((r) => ({ key: r.key, list: cards.filter((x) => x.row.key === r.key) }));
    const costOf = (picks) => Dopa.money.round(picks.reduce((a, x) => a + x.cost, 0));
    // T1：行ごとの選び方（指名の歌手は必ず入れる。part なら、空ける選び方も）を掛け合わせる
    const waysOf = (part) =>
      rows.map(({ list }) => {
        const take = Math.min(list.length, list[0].row.slots.length);
        const sizes = Array.from({ length: part ? take + 1 : 1 }, (x, k) => take - k);
        const must = list.filter((x) => x.must).slice(0, take);
        return sizes.flatMap((n) => combos(list, n)).filter((c) => must.every((x) => c.includes(x)));
      });
    // T2：果たせる要求の数（同じ「当てはまる組数」の組は1回だけ数える。binds.demands が見るのは、選んだ数と、要求に当てはまる数だけ）
    const demands = Dopa.binds.active(state).filter((b) => b.key === 'castCount');
    const seen = {};
    const marks = new Map(cards.map((x) => [x, demands.map((b) => (Dopa.binds.counts(b, x.singer) ? 1 : 0)).join('')]));
    const kept = (picks) => {
      if (!demands.length) return 0;
      const key = picks.map((x) => marks.get(x)).sort().join();
      if (seen[key] === undefined) seen[key] = Dopa.binds.demands(state, picks.map((x) => x.singer)).filter((x) => x.ok).length;
      return seen[key];
    };
    const allowed = (list) => least(list, (picks) => -kept(picks)); // 果たせる要求がいちばん多い組
    // T3
    const fits = (list) => list.filter((picks) => costOf(picks) <= left);
    let pool = fits(allowed(product(waysOf(false))));
    if (!pool.length) {
      const part = product(waysOf(true));
      // 当たりのある札のある行（大トリ一本勝負なら大トリだけ）を先に残し（T-730）、次に、選ぶ組がいちばん多い組
      const live = new Set(cards.filter((x) => x.odds.prob > 0).map((x) => x.row));
      pool = least(least(fits(allowed(part)), (picks) => -picks.filter((x) => live.has(x.row)).length), (picks) => -picks.length);
      if (!pool.length) pool = least(part, costOf);
    }
    // T4
    pool = least(pool, (picks) => genStates(picks.map((x) => x.singer)).filter((x) => x.state === 'no').length);
    const light = lightOf(state, cards, demands);
    const scored = pool.map((picks) => Object.assign({ picks }, light(picks)));
    const best = (list, score) => list.reduce((a, b) => (score(b) > score(a) ? b : a));
    const bold = scored.filter((x) => x.low >= state.target - cfg().bigLoss);
    const chosen = { safe: best(scored, (x) => x.low), big: best(bold.length ? bold : scored, (x) => x.high) };
    const picksOf = ({ picks }) => Object.fromEntries(rows.map((r) => [r.key, picks.filter((x) => x.row.key === r.key).map((x) => x.singer.id)]));
    // おすすめ：軽い点の見込みの上から recheck 組と、手堅く・一発狙いの組を、上の板と同じ数え方で測り直して、いちばん高い組（画面で、おすすめの見込みがほかの作戦より低く
    // ならない。同じなら軽い点の高い組。T-730）
    const odds = new Map(scored.map((x) => [x, x.odds()]));
    const order = (at) => (a, b) => (isHigher(at.get(a), at.get(b)) ? -1 : isHigher(at.get(b), at.get(a)) ? 1 : 0);
    const tops = scored.slice().sort(order(odds)).slice(0, cfg().recheck);
    const shared = { flats: {}, parts: {} };
    const real = new Map([...new Set(tops.concat(chosen.safe, chosen.big))].map((x) => [x, springChance(state, picksOf(x), x.picks, shared)]));
    chosen.rec = [...real.keys()].sort(order(real))[0];
    return cfg().tactics.map(({ key }) => ({ key, picks: picksOf(chosen[key]) }));
  };

  Dopa.forecast = forecast;
})(typeof globalThis !== 'undefined' ? globalThis : this);
