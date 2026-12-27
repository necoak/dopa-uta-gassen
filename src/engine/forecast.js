'use strict';
// 目標に届く見込み（企画書16.10・16.12。docs/api.md 12.11「見込みの出し方」・12.12。D-090・D-091・D-093。T-729・T-735）。Dopa.forecast。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。渡された state を書き換えず、本筋の乱数（state.rng）を引かない。同じ引数なら同じ答え。
// 数値はすべて config.forecast から読む。視聴率・世代の取りこぼし・当たり・断られる確率の式と、その config はここに書かない・読まない：
//   視聴率・取りこぼし・札の予想 → show.js（forecastParts・meanOf・factorOf・genLine・rater）　当たりの数 → booking.entriesOf・oddsOf・plan.flatCases
//   まだ開いていない出演交渉の回 → booking.tryRound　打診・おまかせ → casting.js（ask・autoOffer）と cards.js　お金・ケチ進行・演出 → money.js　会社が降りるか → binds.js
//
// 企画書の文 → 式（7E7）：
//   16.10「目標に届く見込み（%）」「エンジンが実際の本番の式から出し」 → board の chance（mix：場合ごとの平均視聴率を、ばらつき sd の正規分布で目標と比べて足す）
//   16.10「届く世代の7つの升」 → genStates
//   16.12「予想」 → ratings・autumnRatings（show.rater。本番のその枠にふつう付く分＝接戦・目玉・演出も入れて、本番の数字とそろえる。usualRater。D-092 (2)）
//   16.12「札を替えると見込みの差が出る」 → 画面が、出ている整数どうしを引く
//
// 数え方：これから先を「主ボタンだけで進めたら」で最後まで進めた仮の state を作り、本番の式で平均を出す。
//   出演交渉：いまの選び方でその回を閉じ（回したあとは、出た当たりのまま）、まだ開いていない回は、開いて軽いおすすめのまま進める（springOf。このあとの夏フェスと流行りは、見込み用の流れで
//     draws とおり引く。その年の本当の結果は見ない）→ 残りの席は、打診で埋める
//   秋：asks の歌手に頼み、残りをおまかせで埋める（fillCast。返事のくじは別の流れ [stream, シード, 年, 何回目か]）を samples 回 → 1回ごとに本番の曲順まで進める（toShow：
//     ケチ進行はおまかせ・演出はおすすめ・会社が降りるかも本物の判定）
//   場合分け（mix）：1回の試しごとに、まだ回していない当たりの組み合わせの全部 ×「○組以上」の上乗せ × 当たり外れのある司会の2とおり × 1組来なくなる場合（drop。だれかは同じ重み）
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

  // 決まっている歌手 singers の世代の升（board の gens。reasons.js も使う）
  forecast.genStates = genStates;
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

  // 出演交渉のいまの回を、いまの選び方で閉じる（uta.js の closeBooking と同じ関数）。まだ回していない札の当たりは odds（{ <歌手>: { prob, value } }）に足す。s を書き換える
  function closeRound(s, odds) {
    const B = Dopa.booking;
    if (s.booking.stage === 'pick') for (const b of B.spinners(s)) odds[b.singerId] = B.oddsOf(s, b.singerId);
    const entries = B.entriesOf(s);
    s.money = B.withPicks(s, entries);
    s.bookings = B.withEntries(s, entries);
    if (B.roundOf(s.booking.round).nominee) Dopa.binds.settle(s, 'booking');
    Dopa.money.cutAll(s);
  }

  // 出演交渉をいまの選び方で閉じ、このあとの回も軽いおすすめのまま進めて、打診を開いたところ { s, odds }。k は何回目の試しか（このあとの夏フェスと流行りを、
  // 見込み用の流れ [stream, k] で引く。その年の本当の結果は見ない）。rate は軽いおすすめが見る、歌手の予想
  function springOf(state, k, rate) {
    const B = Dopa.booking;
    const s = Dopa.casting.draftState(state);
    const odds = {};
    closeRound(s, odds);
    for (const key of laterRounds(state)) {
      B.tryRound(s, key, [cfg().stream, k], rate);
      closeRound(s, odds);
    }
    B.join(s);
    Dopa.cards.open(s);
    return { s, odds };
  }

  // まだ開いていない出演交渉の回のキー
  function laterRounds(state) {
    const keys = Dopa.config.booking.rounds.map((r) => r.key);
    return keys.slice(keys.indexOf(state.booking.round) + 1);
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
    s.singers = s.singers.map((x) => (cast.includes(x.id) ? { ...x } : x)); // 発表で話題性が動く分だけ複製する
    Dopa.casting.splitTeams(s);
    Dopa.casting.announceBuzz(s);
    Dopa.binds.settle(s, 'announce');
    m.cutAll(s);
    s.order = Dopa.show.initialOrder(s);
    Dopa.booking.move(s);
    m.cutAll(s);
  }

  // 秋の試し：打診を開いた state を、k 番目のくじで本番の曲順まで進めた仮の state
  function sampleOf(state, asks, k) {
    const s = Dopa.casting.draftState(state);
    fillCast(s, asks, Dopa.rng.create(Dopa.rng.toSeed([cfg().stream, Number(state.seed) >>> 0, state.year, k].join(':'))));
    toShow(s);
    return s;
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

  // 1つの仮の state（sampleOf）の { chance, mid }（丸める前。lift は入れない）。odds は、まだ決まっていない当たり（{ <歌手>: { prob, value } }。秋は空）。
  // flatOf(s, 当たった組の数) は plan.flatCases、cache は show.forecastParts の入れ物
  function mix(s, odds, flatOf, cache) {
    const S = Dopa.show;
    const { drop, gap } = cfg();
    const parts = S.forecastParts(s, gap, cache);
    const cover = S.coverage(s);
    const open = parts.map((x, i) => Object.assign({ i }, odds[x.singerId])).filter((x) => x.prob > 0);
    const chances = chancesOf(open.map((x) => x.prob));
    const hits = sumsOf(open.map(() => 1), 0);
    const flats = Array.from({ length: open.length + 1 }, (x, k) => flatOf(s, s.hitCount + k));
    const out = { chance: 0, mid: 0 };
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
      for (let k = 0; k < chances.length; k += 1) {
        let avg = 0;
        for (const f of flats[hits[k]]) {
          const v = S.meanOf(raws[k], boosts[k], factor, f.value);
          avg += f.p * v;
          if (chances[k] > 0) out.chance += weight * chances[k] * f.p * reachChance(v, s.target);
        }
        out.mid += weight * chances[k] * avg;
      }
    }
    return out;
  }

  // ---------------------------------------------------------------------------
  // 札の予想と、目標に届く見込み（docs/api.md 12.12 の board）
  // ---------------------------------------------------------------------------

  // 出演交渉の札：[{ singer, row（config.booking.rows の1つ） }]（行・札の並び）
  function springCards(state) {
    const { rows } = Dopa.config.booking;
    return state.booking.rows.flatMap((r) => r.cards.map((x) => ({ singer: state.singers.find((s) => s.id === x.singerId), row: Dopa.util.find(rows, r.key) })));
  }

  const mean = (list) => list.reduce((a, x) => a + x, 0) / list.length;

  // 札の全額（声がけ料 ＋ 残り。億円）
  function costOfCard(singer) {
    const q = Dopa.booking.quote(singer);
    return Dopa.money.round(q.deposit + q.rest);
  }

  // 顔ぶれの平均のギャラ（打診で1組に払う額の目安。booking.js のおすすめも使う）
  forecast.usualFee = function (state) {
    return mean(state.singers.map((s) => Dopa.casting.amountOf(s, 'standard')));
  };

  // 残りが rest 億円のときの、おすすめの演出の id
  function stagesFor(state, rest) {
    return Dopa.money.recommendStage({ ...state, money: { decided: true, meeting: Dopa.money.round(Math.max(0, rest)), adjust: [], spend: [] } }).ids;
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

  // list から n 個を選ぶ組の全部（並びは list のまま）
  function combos(list, n) {
    if (n === 0) return [[]];
    return list.flatMap((x, i) => combos(list.slice(i + 1), n - 1).map((c) => [x].concat(c)));
  }

  // 出演交渉の札の予想 { <歌手>: 視聴率 }（はじめの2組は、歌うことになる枠。singingPlaces）。これから払う額は、行ごとの札の平均 × 選べる数 ＋ 残りの枠の平均のギャラ
  forecast.ratings = function (state) {
    const cards = springCards(state);
    let cost = forecast.usualFee(state) * (Dopa.casting.need() - state.bookings.length);
    for (const row of Dopa.config.booking.rows) {
      const list = cards.filter((x) => x.row === row);
      const take = Math.min(list.length, row.slots.length);
      if (take) cost += (mean(list.map((x) => costOfCard(x.singer))) - forecast.usualFee(state)) * take;
    }
    const rate = usualRater(state, cost);
    const out = {};
    for (const x of cards) {
      const places = singingPlaces(state, x, cards.filter((y) => y.row === x.row));
      out[x.singer.id] = r1(mean(places.map((i) => rate(x.singer, i))));
    }
    return out;
  };

  // 秋の頼める札の予想（その行の位置で歌ったとき。引退を宣言した歌手は、受ければラストステージになるので、その上乗せも入れる）
  forecast.autumnRatings = autumnRatings; // 打診の札の数と理由（reasons.js）も使う
  function autumnRatings(state) {
    const K = Dopa.casting;
    const last = state.retiring.filter((x) => K.canAskFarewell(state, x.singerId)).map((x) => x.singerId);
    const rate = usualRater(
      Object.assign({}, state, {
        cast: state.cast.concat(last.map((id) => ({ id }))),
        retiring: state.retiring.map((x) => (last.includes(x.singerId) ? Object.assign({}, x, { lastStage: true }) : x)),
      }),
      forecast.usualFee(state) * (K.need() - state.cast.length),
    );
    const out = {};
    const open = state.offers.rows.filter((r) => !r.filledBy);
    const asks = Dopa.cards.askRows(state).flatMap((list, i) => list.map((singer) => ({ singer, key: open[i].key })));
    for (const x of asks) out[x.singer.id] = r1(rate(x.singer, Dopa.show.placeIndex(x.key, K.need())));
    return out;
  }

  // 目標に届く見込み（丸める前）：{ chance（0〜1）, mid（平均視聴率の期待値） }。出演交渉はいまの選び方、打診は asks（screen は screenOf）
  // 秋の試し samples 回のうち、このあとの出演交渉の回がある5月・8月は、夏フェスと流行りを draws とおり引いて分け合う
  function look(state, asks, screen) {
    const c = cfg();
    const flatOf = (s, hits) => {
      const key = s.choices.host + ':' + hits;
      return screen.flats[key] || (screen.flats[key] = Dopa.plan.flatCases(s, hits));
    };
    const spring = state.phase !== 'offer';
    const draws = spring && laterRounds(state).length ? c.draws : 1;
    const list = Array.from({ length: draws }, (x, k) => (spring ? springOf(state, k, screen.rate) : { s: state, odds: {} })).flatMap(({ s, odds }, k) => {
      const n = s.cast.length >= Dopa.casting.need() ? 1 : c.samples / draws; // 出場者がもうそろっていれば、返事のくじはない
      return Array.from({ length: n }, (x, i) => mix(sampleOf(s, asks, k + i * draws), odds, flatOf, screen.parts));
    });
    return { chance: mean(list.map((x) => x.chance)), mid: mean(list.map((x) => x.mid)) + c.lift };
  }

  // 1つの画面のあいだ、くり返し数えないもの：looks（出演交渉の選び方ごとの見込み）、flats（番組全体への上乗せの場合分け。司会と当たりの数ごと）、parts（show.forecastParts の
  // 入れ物）、rate（軽いおすすめが見る予想：その歌手が、行のはじめの枠で歌うときの数字）
  function screenOf(state) {
    const rates = {};
    let rater = null;
    const rate = (singer, row) => {
      const key = singer.id + ':' + row.key;
      if (!rates[key]) {
        rater = rater || usualRater(state, 0);
        rates[key] = rater(singer, Dopa.show.slotIndex(row.slots[0], Dopa.casting.need()));
      }
      return rates[key];
    };
    return { looks: {}, flats: {}, parts: {}, rate };
  }

  // いまの画面の分だけ覚えておく（おすすめ・画面・sim が、同じ画面の同じ選び方を何度も聞く）。鍵は、見込みに効く state の中身の全部なので、答えは覚えていてもいなくても同じ
  let last = { key: null, screen: null };
  const NOT_KEY = Object.fromEntries(['feed', 'counts', 'rng', 'event', 'day', 'done', 'phase', 'booking'].map((k) => [k, 0])); // 見込みに効かないもの（札は下で足す）
  function lastScreen(state) {
    const b = state.booking;
    const key = JSON.stringify([b.round, b.stage, b.spins, b.rows.map((r) => r.cards), { ...state, ...NOT_KEY }]);
    if (last.key !== key) last = { key, screen: screenOf(state) };
    return last.screen;
  }

  // 出演交渉の選び方 picks（{ <行のキー>: [singerId] }）にしたときの見込み
  forecast.lookOf = function (state, picks) {
    const { looks } = lastScreen(state);
    const at = JSON.stringify(state.booking.rows.map((r) => picks[r.key].slice().sort()));
    const rows = state.booking.rows.map((r) => ({ ...r, picks: picks[r.key] }));
    return looks[at] || (looks[at] = look({ ...state, booking: { ...state.booking, rows } }, [], last.screen));
  };

  // 打診で singers に相場どおりで頼み（casting.askOrder の順）、残りを軽いおまかせで埋めたときの見込み
  forecast.lookOffer = function (state, singers) {
    return look(state, Dopa.casting.askOrder(state, singers).map((s) => ({ type: 'offer', singerId: s.id, fee: 'standard' })), screenOf(state));
  };
  const recommendedIn = (state) => state.singers.filter((s) => Object.values(state.offers.notes.rec).includes(s.id));

  // いまの画面の見込み（出演交渉はいまの選び方、打診は asks。空・省くと、おすすめの人に頼んだら）。asks は、渡された並びによらず、頼む順にしてから数える（D-100）
  forecast.look = function (state, asks) {
    if (state.phase === 'offer') return asks && asks.length ? look(state, Dopa.casting.sortAsks(state, asks), screenOf(state)) : forecast.lookOffer(state, recommendedIn(state));
    return forecast.lookOf(state, Object.fromEntries(state.booking.rows.map((r) => [r.key, r.picks])));
  };

  // 画面の下の見込み（docs/api.md 12.12）：{ chance（%。整数）, gens（決まっている歌手の世代の升） }。出演交渉（回したあとは、出た当たりを入れて数える）と打診だけ。ほかは null
  forecast.board = function (state, asks) {
    const spring = state.phase === 'booking' && !!state.booking;
    if (!spring && state.phase !== 'offer') return null;
    const picks = spring ? state.booking.rows.flatMap((r) => r.picks) : (asks || []).map((a) => a.singerId);
    const coming = (spring ? state.bookings.map((b) => b.singerId) : state.cast.map((c) => c.id)).concat(picks);
    const [min, max] = cfg().chance;
    return { chance: Dopa.util.clamp(Math.round(forecast.look(state, asks).chance * 100), min, max), gens: genStates(state.singers.filter((s) => coming.includes(s.id))) };
  };

  Dopa.forecast = forecast;
})(typeof globalThis !== 'undefined' ? globalThis : this);
