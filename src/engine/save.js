'use strict';
// 保存の形（docs/api.md 8節）。Dopa.save。
// localStorage には触らない（読み書きは UI 側で try/catch に包む。CLAUDE.md）。
// 中身は { format: 2, best, run }（best は最高記録。run は遊んでいる途中のプレイ＝年の始めの state の写し。D-004。
// M2 ではいつも null。T-303（M3）で toRun・resume を足した。docs/api.md 8.1節）。
// テンプレートの見本の形（format 1、records）と toRecord は、M2 の差し替えの回（T-201）で消した。
// M4（T-401）で newBest（最高記録の更新の知らせ。docs/api.md 8.2節）を足した。保存の形（format 2）と state は変えていない。
// M4（T-409。宿題 H-043、D-052 (2)）で resume の入口に入れ子の形の検査（isNestedShape）を足した。保存の形・state・RUN_SHAPE は変えていない。
// M5（T-502。宿題 H-054 (2)）で入れ子の形の検査に choices（isChoicesShape）を足した。保存の形・state・RUN_SHAPE は変えていない。
// M6（T-617。企画書15.2a）で resume が、持ち味・顔・名物歌手の印のない歌手（M5 の形の保存）に乱数を引かずに埋めるようにした。保存の形・版・RUN_SHAPE は変えていない。
// M7（T-701。企画書16.1。docs/api.md 12.1）で create の state から train と counts.spins.train がなくなった。M6 までの形の保存にあれば resume が捨てる（dropOld）。版は変えていない。
// M7（T-703。企画書16.2。docs/api.md 12.6）で create の state に bookings・booking が増えた。M6 までの形の保存になければ resume が年の始めの値で埋める（fillNew）。版は変えていない。
// M7（T-704。企画書16.3。docs/api.md 12.6）で create の state に grudges（約束を破られた歌手。年をまたいで残す）が増えた。T-703 までの形の保存になければ空で埋める（fillNew）。版は変えていない。
// M7（T-704 の足し分。企画書16.4。D-079）で create の state に surged（今年急上昇した歌手。年の始めは空）が増えた。なければ空で埋める（fillNew）。版は変えていない。
// M7（T-705。企画書16.5。docs/api.md 12.6）で create の state に retiring（今年引退を宣言した歌手。年の始めは空）が増えた。なければ空で埋める（fillNew）。版は変えていない。
// M7（T-716。企画書16.8。docs/api.md 12.9）で counts.spins に booking・bookingReach（出演交渉のスロットを回した組・はじめの2つがそろった組の数。年の始めは 0）が増えた。なければ 0 で埋める（fillNew）。版は変えていない。
// T-721（企画書16.9。docs/api.md 12.10）で create の state に air・lastPlan・hitCount（今年の空気と企画会議に出る3つずつ・去年の企画・出演交渉で当たった組の数）が増えた。なければ埋める（fillNew）。版は変えていない。
// T-734（企画書16.12。docs/api.md 12.12）で create の state に season・shown（夏フェスと流行り・今年もう札に出た歌手。年の始めは空）、counts.spins に bookingRounds、history の行に trend（なくてよい）が
// 増えた。なければ年の始めの値で埋める（fillNew）。版は変えていない。
// T-723 で history の行に theme（その年の企画）が増えた。なければ、去年の分だけ lastPlan から埋める（fillNew）。版は変えていない。

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const save = {};

  const FORMAT = 2; // 保存データの形の版（docs/api.md 8節）。違う版は broken にする

  // ---------------------------------------------------------------------------
  // ドパ歌の最高記録（docs/api.md 8節、企画書9節「最高記録（在任年数・最高視聴率）」。T-109 で足した）
  // ---------------------------------------------------------------------------

  // 最高記録の数の項目（Best = { years, bestRating, rivalWins, legendCount, mode }）
  const BEST_NUMBERS = ['years', 'bestRating', 'rivalWins', 'legendCount'];

  function isBest(b) {
    return !!b && typeof b === 'object' && BEST_NUMBERS.every((k) => typeof b[k] === 'number' && Number.isFinite(b[k]));
  }

  // 終わった state（phase ending。ドパ歌の state＝game が 'uta'）→ 最高記録の1件。ending でなければ null
  save.toBest = function (state) {
    if (!state || state.game !== 'uta' || state.phase !== 'ending' || !state.ending || !Dopa.result) return null;
    const s = Dopa.result.summary(state);
    return { years: s.years, bestRating: s.bestRating, rivalWins: s.rivalWins, legendCount: s.legendCount, mode: state.mode };
  };

  // 前の最高記録と今回の記録を合わせる（渡したものは書き換えない）。在任年数と最高視聴率を、それぞれ大きいほうで残す。
  // 他局に勝った年の数・伝説の名演の数も、それぞれ大きいほう（docs/api.md 8節に書いていない項目。報告に書いた仮の決まり）。
  // mode は今回の記録のもの。片方が読めない（null・形が違う）ときは、もう片方を写して返す。両方なければ null
  save.mergeBest = function (prev, best) {
    const a = isBest(prev) ? prev : null;
    const b = isBest(best) ? best : null;
    if (!a && !b) return null;
    if (!a) return Object.assign({}, b);
    if (!b) return Object.assign({}, a);
    const out = { mode: b.mode !== undefined ? b.mode : a.mode };
    for (const k of BEST_NUMBERS) out[k] = Math.max(a[k], b[k]);
    return { years: out.years, bestRating: out.bestRating, rivalWins: out.rivalWins, legendCount: out.legendCount, mode: out.mode };
  };

  // 最高記録の更新の知らせ（docs/api.md 8.2節。M4、T-401。企画書9節「最高記録（在任年数・最高視聴率）」。D-056 (12)）。
  // 終わりの結果カードで「最高記録を更新」を出すかを、画面で数を比べずに決める（UC2）。比べ方は mergeBest と同じで、
  // mergeBest が前の値から変えるときに true：years は在任年数が前より長い、rating は最高視聴率（bestRating）が前より高い。
  // best が読めない（null・形が違う）なら両方 false。prev が読めない（null・形が違う）で best があれば両方 true（mergeBest が best を写す）。
  // 乱数を引かない。渡したものを書き換えない
  save.newBest = function (prev, best) {
    if (!isBest(best)) return { years: false, rating: false };
    if (!isBest(prev)) return { years: true, rating: true };
    return { years: best.years > prev.years, rating: best.bestRating > prev.bestRating };
  };

  // ---------------------------------------------------------------------------
  // 文字列にする・読む（docs/api.md 8節。T-201 で見本の形から { format: 2, best, run } に変えた）
  // ---------------------------------------------------------------------------

  // 最高記録を、決まったキーだけの素のオブジェクトにする（読めなければ null）
  function cleanBest(b) {
    if (!isBest(b)) return null;
    const out = { years: b.years, bestRating: b.bestRating, rivalWins: b.rivalWins, legendCount: b.legendCount };
    if (b.mode !== undefined) out.mode = b.mode;
    return out;
  }

  // 途中のプレイ（Run＝年の始めの state。M3）として持てる形か。ここでは「配列でないオブジェクト」だけを見る（中身は M3 の resume が見る）
  function isRunShape(r) {
    return !!r && typeof r === 'object' && !Array.isArray(r);
  }

  // { best, run } → 文字列。キーは format・best・run だけ。best が読めない形なら null、run はオブジェクトでなければ null
  save.serialize = function (data) {
    const d = data && typeof data === 'object' ? data : {};
    return JSON.stringify({ format: FORMAT, best: cleanBest(d.best), run: isRunShape(d.run) ? d.run : null });
  };

  // 文字列 → { best, run, broken }。壊れていても例外を投げない。読めた分を返し、broken で知らせる。
  //   null・undefined（まだ何も保存していない）は { best: null, run: null, broken: false }
  //   空文字・JSON でない・オブジェクトでない・format が 2 でない（見本の format 1 も）→ best・run とも null で broken
  //   format 2 で、best か run の片方だけが読めない（best の4つの数のどれかが有限の数でない、run がオブジェクトでない、キーがない）
  //   → 読めたほうを返し、読めないほうは null で broken
  save.parse = function (text) {
    const none = { best: null, run: null, broken: false };
    if (text === null || text === undefined) return none;
    const broken = { best: null, run: null, broken: true };
    if (typeof text !== 'string' || text === '') return broken;
    let data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      return broken;
    }
    if (!data || typeof data !== 'object' || Array.isArray(data) || data.format !== FORMAT) return broken;
    let bad = false;
    let best = null;
    if (!('best' in data)) bad = true;
    else if (data.best !== null) {
      best = cleanBest(data.best);
      if (!best) bad = true;
    }
    let run = null;
    if (!('run' in data)) bad = true;
    else if (data.run !== null) {
      if (isRunShape(data.run)) run = data.run;
      else bad = true;
    }
    return { best, run, broken: bad };
  };

  // ---------------------------------------------------------------------------
  // 続きから（docs/api.md 8.1節、D-004。T-303）。遊んでいる途中のプレイ（run）は年の始めの state の写し。
  // どちらも乱数を引かず、渡したものを書き換えない。localStorage には触らない（書く時点と読む時点は画面が決める。8.1節の画面の分）
  // ---------------------------------------------------------------------------

  const isNum = (x) => typeof x === 'number' && Number.isFinite(x);

  // create の state のキーと、そのキーが年の始めに持つ値の種類（src/engine/uta.js の頭の注、docs/api.md 3.2節の形）。
  // run にキーが1つでもない、または種類が違えば resume は null（M3 は形を変えないので、ここは create・nextYear の年の始めの形そのもの）。
  // create がキーを足したら、ここにも足す（tests/engine/save.test.mjs が create のキーと同じかを見る）。
  //   num：有限の数　str：文字列　bool：真偽　arr：配列　obj：オブジェクト（null・配列でない）　objOrNull・arrOrNull：それか null
  //   null：null（年の始めには開いていないもの。event・ending は isYearStart でも見る）
  const RUN_SHAPE = {
    v: 'num', game: 'str', seed: 'num', rng: 'num', mode: 'str', year: 'num', target: 'num', missStreak: 'num',
    singers: 'arr', relations: 'arr', nextSingerId: 'num', budgetPenalty: 'num', lastYear: 'objOrNull',
    dropoutYears: 'arr', farewellHints: 'arr', farewells: 'arr', history: 'arr', ending: 'null', finished: 'bool',
    phase: 'str', day: 'num', done: 'arr', event: 'null', meeting: 'objOrNull', draft: 'objOrNull',
    choices: 'obj', money: 'obj', cast: 'arr', offers: 'obj', happened: 'obj', trouble: 'objOrNull', dropouts: 'arr',
    news: 'objOrNull', guestOffer: 'objOrNull', guest: 'objOrNull', reuseSet: 'bool', order: 'arrOrNull',
    show: 'objOrNull', borrow: 'num', cutting: 'objOrNull', cuts: 'arr', cutTimes: 'num', judged: 'objOrNull',
    feed: 'arr', counts: 'obj', bookings: 'arr', booking: 'objOrNull', grudges: 'arr', surged: 'arr', retiring: 'arr', suspended: 'arr', binds: 'arr', broken: 'arr',
    air: 'obj', lastPlan: 'objOrNull', hitCount: 'num', season: 'obj', shown: 'arr',
  };

  function isKind(x, kind) {
    if (kind === 'num') return isNum(x);
    if (kind === 'str') return typeof x === 'string';
    if (kind === 'bool') return typeof x === 'boolean';
    if (kind === 'arr') return Array.isArray(x);
    if (kind === 'obj') return isRunShape(x);
    if (kind === 'objOrNull') return x === null || isRunShape(x);
    if (kind === 'arrOrNull') return x === null || Array.isArray(x);
    if (kind === 'null') return x === null;
    return false;
  }

  // 入れ子の形（T-409。宿題 H-043 (1)(4)、D-052 (2)）。RUN_SHAPE は一番上のキーの種類だけを見るので、
  // 中が壊れていても view と最初の advance を通り、あとの操作で例外になるもの（8.1節の「限界」）をここで落とす。
  // 形だけを見る（年の始めの値が空・0 かどうかは見ない。数の範囲も見ない＝D-052 (3)）。
  //   money  ：{ decided: 真偽, meeting: 数, adjust: [行], spend: [行] }。行は { value: 有限の数, … } のオブジェクト（money.js の頭の注）
  //   counts ：{ steps: COUNT_STEPS の数, opened: 数, spins: COUNT_SPINS の数, show: 数, performs: 数 }（uta.js の emptyCounts）。
  //            steps・spins は決まったキーが全部あり、どの値も有限の数
  //   offers ：{ declined: [文字列], holds: { 文字列: 数 }, last: オブジェクト | null }（casting.js の頭の注）
  //   cast   ：[{ id: 文字列, fee: 数, … }]（uta.js の頭の注）
  //   choices：{ theme: 文字列 | null, host: 文字列 | null, sponsors: [文字列], stage: [文字列] }（M5。T-502。宿題 H-054 (2)。isChoicesShape）
  //   bookings：[{ slot: 文字列, singerId: 文字列, base・deposit・rest・mood: 数, … }]（T-703。booking.js の頭の注。年の始めは空）
  //   grudges：[{ singerId: 文字列, year: 数 }]（T-704。同じ注。年の始めには去年の分が入っていることがある）
  //   surged：[文字列]（D-079。uta.js の頭の注。年の始めは空）
  //   retiring：[{ singerId: 文字列, day: 数, … }]（T-705。growth.js の頭の注。年の始めは空）
  //   suspended：[{ singerId: 文字列, day: 数, … }]（T-706。trouble.js の頭の注。年の始めは空）
  //   binds：[{ sponsorId: 文字列, key: 文字列, … }]（T-707。binds.js の頭の注。年の始めは空）
  //   broken：[{ sponsorId: 文字列, amount: 数, … }]（T-707。同じ注。年の始めは空）
  //   air：{ key, themes: [企画の id ×3], hosts: [司会の id ×3] }（T-721。plan.js の頭の注。config にない id があれば fillNew が作り直す）
  //   lastPlan：{ theme: 文字列 | null, themes: [文字列], hosts: [文字列] } | null（T-721。同じ注）
  //   season：{ fest: 配列 | null, trend: 文字列 | null }、shown：[文字列]（T-734。season.js・uta.js の頭の注）
  // create がこれらの形を変えたら、ここも直す（tests/engine/save.test.mjs が create の形と同じかを見る）
  const COUNT_STEPS = ['month', 'week', 'day'];
  const COUNT_SPINS = ['budget', 'booking', 'bookingRounds', 'bookingReach', 'offer', 'search'];

  function isNumMap(o, keys) {
    return isRunShape(o) && keys.every((k) => Object.prototype.hasOwnProperty.call(o, k)) && Object.keys(o).every((k) => isNum(o[k]));
  }

  function isLines(a) {
    return Array.isArray(a) && a.every((x) => isRunShape(x) && isNum(x.value));
  }

  function isNestedShape(s) {
    const m = s.money;
    if (typeof m.decided !== 'boolean' || !isNum(m.meeting) || !isLines(m.adjust) || !isLines(m.spend)) return false;
    const c = s.counts;
    if (!isNumMap(c.steps, COUNT_STEPS) || !isNumMap(c.spins, COUNT_SPINS)) return false;
    if (!isNum(c.opened) || !isNum(c.show) || !isNum(c.performs)) return false;
    const o = s.offers;
    if (!Array.isArray(o.declined) || !o.declined.every((id) => typeof id === 'string')) return false;
    if (!isNumMap(o.holds, [])) return false;
    if (!(o.last === null || isRunShape(o.last))) return false;
    if (!s.cast.every((x) => isRunShape(x) && typeof x.id === 'string' && isNum(x.fee))) return false;
    if (!s.bookings.every((x) => isRunShape(x) && typeof x.slot === 'string' && typeof x.singerId === 'string' && ['base', 'deposit', 'rest', 'mood'].every((k) => isNum(x[k])))) return false; // T-703
    if (!s.grudges.every((x) => isRunShape(x) && typeof x.singerId === 'string' && isNum(x.year))) return false; // T-704
    if (!isStrList(s.surged)) return false; // D-079
    if (!s.retiring.every((x) => isRunShape(x) && typeof x.singerId === 'string' && isNum(x.day))) return false; // T-705
    if (!s.suspended.every((x) => isRunShape(x) && typeof x.singerId === 'string' && isNum(x.day))) return false; // T-706
    if (!s.binds.every((x) => isRunShape(x) && typeof x.sponsorId === 'string' && typeof x.key === 'string')) return false; // T-707
    if (!s.broken.every((x) => isRunShape(x) && typeof x.sponsorId === 'string' && isNum(x.amount))) return false; // T-707
    if (!Dopa.plan.isAir(s.air)) return false; // T-721
    if (s.lastPlan && !(isStrOrNull(s.lastPlan.theme) && isStrList(s.lastPlan.themes) && isStrList(s.lastPlan.hosts))) return false; // T-721
    if (!(s.season.fest === null || Array.isArray(s.season.fest)) || !isStrOrNull(s.season.trend) || !isStrList(s.shown)) return false; // T-734
    if (!isChoicesShape(s.choices)) return false; // M5（T-502。宿題 H-054 (2)）
    return true;
  }

  // choices の形（M5。T-502。docs/api.md 8.1節「choices の形の検査」。宿題 H-054 (2)）：
  //   { theme: 文字列 | null, host: 文字列 | null, sponsors: [文字列], stage: [文字列] }（uta.js の頭の注）。
  // 年の始めの値（theme・host が null、sponsors・stage が空）かどうかは見ない（形だけ）。余分なキーは読める
  function isStrOrNull(x) {
    return x === null || typeof x === 'string';
  }
  function isStrList(a) {
    return Array.isArray(a) && a.every((x) => typeof x === 'string');
  }
  function isChoicesShape(c) {
    return isStrOrNull(c.theme) && isStrOrNull(c.host) && isStrList(c.sponsors) && isStrList(c.stage);
  }

  // 年の始め（8.1節）：ドパ歌の state（game が 'uta'）で、v がいまの形の版、phase year、day 0（4月1日。まだ1歩も進めていない）、
  // done が空、event が null、finished が false、ending が null。create のすぐあとと nextYear のあとの state がこれに当たる
  function isYearStart(s) {
    return (
      isRunShape(s) &&
      s.game === 'uta' &&
      s.v === Dopa.config.storage.stateVersion &&
      s.phase === 'year' &&
      s.day === 0 &&
      Array.isArray(s.done) &&
      s.done.length === 0 &&
      s.event === null &&
      s.finished === false &&
      s.ending === null
    );
  }

  // M6 までの形の保存だけが持つキーを捨てる（T-701。企画書16.1・docs/api.md 12.1「読んだら捨てる」）。値は何でも読む（中を見ない）：
  //   state の train（年の始めは null）、counts.spins の train（回した回数。年の始めは 0）
  function dropOld(state) {
    delete state.train;
    if (isRunShape(state.counts) && isRunShape(state.counts.spins)) delete state.counts.spins.train;
  }

  // M6 までの形の保存にないキーを、年の始めの値で埋める（T-703。docs/api.md 12.6）。声がけは年の始めにはまだないので、空でよい
  // （「声がけなしの年」は作らない。その年の5月に声がけ会議が開く。D-074 (b12)）。あるキーは変えない
  function fillNew(state) {
    const has = (k) => Object.prototype.hasOwnProperty.call(state, k);
    if (!has('bookings')) state.bookings = [];
    if (!has('booking')) state.booking = null;
    if (!has('grudges')) state.grudges = []; // T-704：T-703 までの形の保存には、約束を破られた歌手の記録がない
    if (!has('surged')) state.surged = []; // D-079：今年の話題の印がない保存（年の始めなので空でよい）
    if (!has('retiring')) state.retiring = []; // T-705：引退宣言のない版の保存（farewellHints はそのままで、その年の途中の宣言になる。docs/api.md 12.6）
    if (!has('suspended')) state.suspended = []; // T-706：活動自粛のない版の保存（年の始めなので空でよい）
    if (!has('binds')) state.binds = []; // T-707：スポンサーの縛りのない版の保存（年の始めなので空でよい。budgetPenalty に条件を落とした分が入っていても、そのまま引く＝D-065 (9)）
    if (!has('broken')) state.broken = []; // T-707 の2回目：縛りを破って降りられたスポンサーの記録のない版の保存（年の始めなので空でよい）
    if (!has('lastPlan')) state.lastPlan = null; // T-721：企画会議が毎年同じだった版の保存（去年の企画はないことにする。空気と3つずつは同じ関数で作る）
    if (!has('hitCount')) state.hitCount = 0;
    if (!has('season')) state.season = { fest: null, trend: null }; // T-734：出演交渉が年に1回だった版の保存（どちらも年の始めなので空でよい）
    if (!has('shown')) state.shown = [];
    // T-723：年ごとの結果に企画（theme）のない版の保存。去年の分だけは lastPlan で分かる。ほかの年はないまま（view の planHistory に出ない）
    if (Array.isArray(state.history) && isRunShape(state.lastPlan)) {
      for (const h of state.history) if (isRunShape(h) && h.theme === undefined && h.year === state.year - 1) h.theme = state.lastPlan.theme;
    }
    if (!has('air') || (isRunShape(state.air) && !Dopa.plan.isAir(state.air))) state.air = Dopa.plan.draw(state); // config にない id が入っていても作り直す
    const spins = isRunShape(state.counts) ? state.counts.spins : null;
    if (isRunShape(spins)) for (const k of ['booking', 'bookingRounds', 'bookingReach']) if (!Object.prototype.hasOwnProperty.call(spins, k)) spins[k] = 0; // T-716・T-734：出演交渉のスロット・回数のない版の保存
  }

  // state → 保存する run（年の始めの state の写し。JSON で往復できる素のオブジェクト）。年の始めでなければ null
  save.toRun = function (state) {
    if (!isYearStart(state)) return null;
    return JSON.parse(JSON.stringify(state));
  };

  // run → state（run とは別のオブジェクト）。読めなければ null。例外を投げない。
  // 確かめること（8.1節）：
  //   (1) JSON で往復した写しを作る（循環・BigInt などで往復できなければ null。NaN・Infinity はここで null になり (3) で落ちる）
  //   (2) 年の始め（isYearStart。game・v・phase・day・done・event・finished・ending）
  //   (3) create の state のキーが全部あり、値の種類が RUN_SHAPE のとおり。singers が空でない配列。rng・seed が有限の数。year が1以上の整数。mode が config.modes の key。
  //       money・counts・offers・cast の入れ子の形（isNestedShape。T-409、宿題 H-043）と choices の形（T-502、宿題 H-054 (2)）
  //   (4) 別の写しで view と actions を呼んで例外が出ず、actions に advance がある。その写しに advance を1回 apply して例外が出ず、
  //       断られず（rejected がない）、進んだ state の view も例外が出ない。試しの写しは捨てる（返す state は (1) の写しで、rng は run のまま）
  //       T-409（宿題 H-043 (2)）で調べた：(2) を通った state は phase year なので actions はいつも [advance] で、apply も断らない
  //       （actions の advance と rejected の確かめは、(2) と守りが重なっているだけ）。進んだ state の view だけで落ちる入力も、
  //       深いところを壊した run 約9万通りでは見つからなかった（落ちたのは最初の view と apply の例外）。外さずに安い守りとして残す
  save.resume = function (run) {
    try {
      if (!isRunShape(run)) return null;
      const state = JSON.parse(JSON.stringify(run));
      if (!isYearStart(state)) return null;
      dropOld(state); // T-701：M6 までの形の保存だけが持つキーを捨てる（形の検査の前。中を見ない）
      fillNew(state); // T-703：M6 までの形の保存にないキーを埋める（形の検査の前）
      for (const k of Object.keys(RUN_SHAPE)) {
        if (!Object.prototype.hasOwnProperty.call(state, k) || !isKind(state[k], RUN_SHAPE[k])) return null;
      }
      if (!Array.isArray(state.singers) || state.singers.length === 0) return null;
      if (!isNum(state.rng) || !isNum(state.seed)) return null;
      if (!Number.isInteger(state.year) || state.year < 1) return null;
      if (!Dopa.config.modes.some((m) => m.key === state.mode)) return null;
      if (!isNestedShape(state)) return null; // T-409（H-043）：入れ子の形
      // T-617（企画書15.2a。docs/api.md 11.7「保存」）：M5 の形の保存（持ち味・顔・名物歌手の印のない歌手）は、乱数を引かずに id から埋める
      // （trait は singers.traitOfId、face は singers.faceOf(id, genre)、star は null）。ある値は変えない。RUN_SHAPE と版 v は変えない
      Dopa.singers.fillTraits(state.singers);

      const E = Dopa.engine;
      const probe = JSON.parse(JSON.stringify(state));
      E.view(probe);
      const acts = E.actions(probe);
      if (!Array.isArray(acts) || !acts.some((a) => a && a.type === 'advance')) return null;
      const r = E.apply(probe, { type: 'advance' });
      if (!r || !isRunShape(r.state) || !Array.isArray(r.events)) return null;
      if (r.events.some((e) => e && e.type === 'rejected')) return null;
      E.view(r.state);
      return state;
    } catch (e) {
      return null;
    }
  };

  Dopa.save = save;
})(typeof globalThis !== 'undefined' ? globalThis : this);
