'use strict';
// 保存の形（docs/api.md 8節）。Dopa.save。
// localStorage には触らない（読み書きは UI 側で try/catch に包む。CLAUDE.md）。
// 中身は { format: 2, best, run }（best は最高記録。run は遊んでいる途中のプレイ＝年の始めの state の写し。D-004。T-303）。
// M8（T-802b。docs/api.md 13.8）で state の形が変わり、版（config.storage.stateVersion）を 2 に上げた。版1の続き（run）は読まない。最高記録（best）はそのまま読む。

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
    v: 'num', game: 'str', seed: 'num', rng: 'num', mode: 'str', year: 'num', target: 'num', missStreak: 'num', tickets: 'num',
    singers: 'arr', relations: 'arr', nextSingerId: 'num', farewellHints: 'arr', farewells: 'arr', history: 'arr', ending: 'null', finished: 'bool',
    phase: 'str', day: 'num', done: 'arr', event: 'null', gacha: 'obj', choices: 'obj', guest: 'null', air: 'obj', lastPlan: 'objOrNull', cast: 'arr', order: 'arrOrNull',
    show: 'objOrNull', judged: 'objOrNull', feed: 'arr', counts: 'obj',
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
  //   counts ：{ steps: COUNT_STEPS の数, opened: 数, show: 数, performs: 数 }（uta.js の emptyCounts）。steps は決まったキーが全部あり、どの値も有限の数
  //   singers：[{ id, genre, … }]、farewells：[{ id, name, year }]（下の isRoster）
  //   tickets：0以上の整数。gacha・choices・cast：年の始めの形（下の isDrawStart。draws.js の頭の注）
  //   air：{ key }、lastPlan：{ theme: 文字列 | null } | null（plan.js の頭の注）
  // create がこれらの形を変えたら、ここも直す（tests/engine/save.test.mjs が create の形と同じかを見る）
  const COUNT_STEPS = ['month', 'week', 'day'];

  function isNumMap(o, keys) {
    return isRunShape(o) && keys.every((k) => Object.prototype.hasOwnProperty.call(o, k)) && Object.keys(o).every((k) => isNum(o[k]));
  }
  function isStrOrNull(x) {
    return x === null || typeof x === 'string';
  }

  const isCount = (x) => Number.isInteger(x) && x >= 0;

  // 抽選の始まる前：企画ルーレットの並びは config にある別々の企画で決まった数、夏フェス1位は顔ぶれのだれかか null、
  // 天井の数え（pity）は0以上の整数、ほかの決まったものはどれもまだない
  function isDrawStart(s) {
    const { stage, pity, wheel, festId, seen } = s.gacha;
    return (
      isCount(s.tickets) &&
      stage === 'ready' &&
      isCount(pity) &&
      Array.isArray(wheel) &&
      wheel.length === Dopa.config.gacha.wheelSize &&
      new Set(wheel).size === wheel.length &&
      wheel.every(Dopa.plan.theme) &&
      (festId === null || s.singers.some((x) => x.id === festId)) &&
      [seen, s.cast].every((x) => Array.isArray(x) && x.length === 0) &&
      ['theme', 'sponsor', 'host', 'stage'].every((k) => s.choices[k] === null)
    );
  }

  // 歌手の id か：もう配った番号（1 から nextSingerId の手前まで）の singers.idOf の形
  function isSingerId(s, id) {
    const { idOf } = Dopa.singers;
    const n = typeof id === 'string' ? Number(id.slice(idOf('').length)) : NaN;
    return Number.isInteger(n) && n >= 1 && n < s.nextSingerId && idOf(n) === id;
  }

  // 顔ぶれ：どの歌手にも id があって重ならず、ジャンルが config.genres にある。引退した歌手は { id, name, year }（growth.js）。
  // ここの壊れは試しの1歩では見つからず、本番の曲や、年をまたぐ所で例外になる（T-805・H-081）
  function isRoster(s) {
    const { genres } = Dopa.config;
    return (
      s.singers.every((x) => isRunShape(x) && isSingerId(s, x.id) && genres.some((g) => g.key === x.genre)) &&
      new Set(s.singers.map((x) => x.id)).size === s.singers.length &&
      s.farewells.every((x) => isRunShape(x) && isSingerId(s, x.id) && typeof x.name === 'string' && isNum(x.year))
    );
  }

  function isNestedShape(s) {
    const c = s.counts;
    const last = s.lastPlan;
    return (
      isNumMap(c.steps, COUNT_STEPS) &&
      [c.opened, c.show, c.performs].every(isNum) &&
      isRoster(s) &&
      isDrawStart(s) &&
      Dopa.plan.isAir(s.air) &&
      (last === null || isStrOrNull(last.theme))
    );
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
  //       counts・singers・farewells・tickets・gacha・cast・choices・air・lastPlan の入れ子の形（isNestedShape。T-409・T-502。宿題 H-043・H-054 (2)）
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
      for (const k of Object.keys(RUN_SHAPE)) {
        if (!Object.prototype.hasOwnProperty.call(state, k) || !isKind(state[k], RUN_SHAPE[k])) return null;
      }
      if (!Array.isArray(state.singers) || state.singers.length === 0) return null;
      if (!isNum(state.rng) || !isNum(state.seed)) return null;
      if (!Number.isInteger(state.year) || state.year < 1) return null;
      if (!Dopa.config.modes.some((m) => m.key === state.mode)) return null;
      if (!isNestedShape(state)) return null; // T-409（H-043）：入れ子の形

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
