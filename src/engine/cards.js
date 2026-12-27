'use strict';
// 秋の候補（打診の画面の札。企画書16.8「空いている枠ごとに1行、3人まで」。D-086・D-087。docs/api.md 12.9「秋の候補」。T-717）。Dopa.cards。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は引かない。数値と文は config（offer.openSlots・booking.cards）から読む。
//
// state に入れる形（JSON にできる素の値だけ）：
//   offers.rows = [{ key, cards: [singerId], filledBy: singerId | null }]   打診を開いたときに作る（open）。並びは曲順の前から。key は show.placeKeys のキー
//     （声がけの枠なら枠のキー、ほかは pos3 など）。歌手が決まった行（filledBy）もその場に残る。年の始めの offers にはない（casting.js の頭の注の cutOut と
//     同じ扱い）。保存は年の始めだけなので、打診の途中の保存はない
//   cast[].place = 行のキー   打診で入った歌手だけ。最初の曲順（show.initialOrder）だけが見る。約束ではない
//
// 言葉：頼める札 ＝ 決まっていない行の、頼める歌手（casting.available：free・held）の札。控え ＝ 頼める歌手のうち、どの決まっていない行にも札がない人
//
// 守ること（settle のあと、いつも成り立つ。tests/helpers/autumn-rows.js が式を使わずに確かめる）：
//   F1 1行に3枚まで（booking.cards）、1人は1行だけ。決まっていない行には、頼める札が1枚以上
//   F2 断られた札はその場に残る（位置も動かさない）。行に頼める札がなくなったら、その行の札を全部入れかえる。断られた札が動く・替わるのは、(a) 約束の行に
//      当てはまる札を足すとき（F3）、(b) F4 の人を入れるのに、替えてよい頼める札（保留のほか）がどこにもないとき、(c) 控えがいなくて、断られた札より
//      前の札を、頼める札のなくなった行へ移すとき（1つ前へずれる）だけ
//   F3 契約した会社の出演の要求に足りない組は、足りない分の行（約束の行）に、当てはまる頼める札が1枚以上ずつある。約束の行の札は、当てはまる歌手が2枚以上
//      （控えにいるだけ）、ほかの頼める歌手は1枚まで
//   F4 予算の残りに収まる（相場どおり）頼める歌手がいれば、頼める札のどれかに1人はいる
//   P  保留・引退を宣言した歌手・今年の話題は、頼める状態で席に収まるかぎり、必ずどれかの行の札にいる（回504-1。企画書16.8「候補の優先順」）。席は、行 × 3枚から
//      断られた札を引いた数。約束の行は、当てはまらない人の席が1つだけ（F3）。F1〜F4 が先。行が決まって控えに戻ったときも、ほかの行の「ほか」の札と入れかわる
//   約束の最後の1人は断らない（isNeeded。casting.refusal・holdChance が見る）
//
// なぜ破れないか：
//   - 頼める歌手 ≧ 残りの枠（casting.js の頭の注）なので、全部の行を空にして1枚ずつ配れば F1 は必ず作れる
//   - 約束の行の割り当て（unitsOf）は「残りの枠と頼める歌手で、足りない組を全部埋められる」ときだけ作り、そのとき頼める歌手の中に、行の数だけ別々の
//     当てはまる人がいる（Hall の条件）。だから、全部の行を空にして約束の行から先に配れば F3 も必ず作れる
//   - settle は、残っている札をなるべく動かさずに直し（控え → ほかの行の余った札の順に1枚移す）、それで足りなければ全部の行を配り直す（まれ。断られた札は残す）
//   - 断る歌手は「抜けても約束を全部果たせる人」だけなので、果たせる約束が、お断りで果たせなくなることはない
//
// 札を選ぶ順（docs/api.md 12.9）：保留 → 引退を宣言した歌手 → 今年の話題 → 約束に要る歌手 → ほか。「1行に同じ種類を固めない」（人気・勢い・安さで1枚ずつ）は「ほか」の中だけ。
// 行へは1枚ずつ順に、後ろの行から配る（引退を宣言した歌手・今年の話題は、トリ・大トリで歌うほど得なので）。約束の行は前から取る

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const cards = {};

  function K() {
    return Dopa.casting;
  }

  function limit() {
    return Dopa.config.booking.cards;
  }

  function indexIn(state, s) {
    return state.singers.indexOf(s);
  }

  // ---------------------------------------------------------------------------
  // 約束（出演の要求）の足りない組を、どう埋めるか
  // ---------------------------------------------------------------------------

  // want（[{ bind, lack }]。2つまで：契約は sponsor.max 2社で、出演の要求は1社に1つ）を、seats 個の席と pool の歌手で全部埋めるときの、1席ごとの
  // 「当てはまるべき要求」：[[bind, …]] | null（埋められない）。1人が2つの要求に当てはまる席は、そうしないと埋められない分だけ
  // （両方に当てはまる人・片方だけの人の数の Hall の条件で見る）
  function unitsOf(want, pool, seats) {
    const [a, b] = want;
    const fit = (binds) => pool.filter((s) => binds.every((x) => Dopa.binds.counts(x, s))).length;
    const repeat = (binds, n) => Array.from({ length: n }, () => binds);
    const inA = fit([a.bind]);
    if (!b) return a.lack <= seats && a.lack <= inA ? repeat([a.bind], a.lack) : null;
    const inB = fit([b.bind]);
    const both = fit([a.bind, b.bind]);
    if (a.lack > inA || b.lack > inB) return null;
    for (let d = 0; d <= Math.min(a.lack, b.lack, both); d += 1) {
      const n = a.lack + b.lack - d;
      if (n <= seats && n <= inA + inB - both) return repeat([a.bind, b.bind], d).concat(repeat([a.bind], a.lack - d), repeat([b.bind], b.lack - d));
    }
    return null;
  }

  // いまから果たせる約束：{ want: [{ bind, lack }], units }。全部は無理なら、協賛の大きい会社の1つだけ。どれも無理・足りない組がなければ空。
  // chosen は、これから出場者になる歌手（出演交渉で声をかけた・選んだ歌手。pool には入れない）、used はその組の数（省けば chosen の数。要求に当てはまらない人で
  // 埋まる席も数えるときは、それも足した数。binds.promises）
  cards.plan = function (state, pool, chosen, used) {
    const add = (x) => Dopa.money.sponsor(x.bind.sponsorId).add;
    const lacks = Dopa.binds.lacks(state, chosen).sort((x, y) => add(y) - add(x));
    const seats = K().need() - state.cast.length - (used === undefined ? (chosen || []).length : used);
    const tries = lacks.length ? [lacks.slice(0, 2)].concat(lacks.map((x) => [x])) : [];
    for (const want of tries) {
      const units = unitsOf(want, pool, seats);
      if (units) return { want, units };
    }
    return { want: [], units: [] };
  };

  // 約束の最後の1人か（企画書16.8「秋に足りない数ぎりぎりになった歌手は断らない」。D-087 (3)）：頼める歌手で、足りない要求に当てはまり、
  // その要求に当てはまる頼める歌手が足りない組数以下か、その人が抜けると、いま果たせる約束が果たせなくなる
  cards.isNeeded = function (state, singer) {
    const lacks = Dopa.binds.lacks(state).filter((x) => Dopa.binds.counts(x.bind, singer));
    if (!lacks.length) return false;
    const pool = K().available(state);
    if (!pool.includes(singer)) return false;
    if (lacks.some((x) => pool.filter((s) => Dopa.binds.counts(x.bind, s)).length <= x.lack)) return true;
    // 引退を宣言した人をぬいても果たせる約束なら、宣言していない人だけで数える（おまかせは、宣言した人に頼まない。T-739）
    const last = (list) => {
      const { want } = cards.plan(state, list);
      return want.length > 0 && unitsOf(want, list.filter((s) => s !== singer), K().need() - state.cast.length) === null;
    };
    const calm = pool.filter((s) => !Dopa.growth.isRetiring(state, s.id));
    return last(pool) || (calm.length < pool.length && calm.includes(singer) && last(calm));
  };

  // ---------------------------------------------------------------------------
  // 行を引く
  // ---------------------------------------------------------------------------

  // いまの行と札の見取り図（決まっていない行だけ）。row の札を書き換えたあとも使える（毎回いまの札から数える）
  function board(state) {
    const pool = K().available(state);
    const byId = {};
    for (const s of pool) byId[s.id] = s;
    const open = state.offers.rows.filter((r) => !r.filledBy);
    const asks = (r) => r.cards.map((id) => byId[id]).filter(Boolean); // その行の頼める歌手（札の並び）
    return {
      pool,
      open,
      asks,
      canAsk: (id) => !!byId[id],
      hidden: () => pool.filter((s) => !open.some((r) => r.cards.includes(s.id))), // 控え
      holes: [], // 断られた札より前の札を移したときに、控えがいなくて埋められなかった所：[{ r（行）, i（札の位置） }]（steal が足し、fillHoles が埋める）
    };
  }

  function match(unit, s) {
    return unit.every((b) => Dopa.binds.counts(b, s));
  }

  // 約束の行の割り当て：[{ unit, row }]。ok(行, 要求) が true の組だけで、増やせるだけ増やす（二部グラフの最大の組）。pairs は先に決まっている分
  function assign(units, rows, pairs, ok) {
    const at = units.map((u, i) => pairs[i] || null);
    const reach = (i, seen) =>
      rows.some((r) => {
        if (seen.includes(r) || !ok(r, units[i])) return false;
        seen.push(r);
        const j = at.indexOf(r);
        if (j >= 0 && !reach(j, seen)) return false;
        at[i] = r;
        return true;
      });
    units.forEach((u, i) => at[i] || reach(i, []));
    return at;
  }

  // 約束の行の決まり（F3 の後ろ半分）まで満たしている行か
  function isGood(state, b, r, unit) {
    const asks = b.asks(r);
    const hits = asks.filter((s) => match(unit, s)).length;
    const shown = r.cards.filter((id) => match(unit, state.singers.find((s) => s.id === id))).length;
    return hits >= 1 && asks.length - hits <= 1 && (shown >= 2 || !b.hidden().some((s) => match(unit, s)));
  }

  // 要求ごとの約束の行（units と同じ並び。まだなければ null）：決まりを満たしている行 → 当てはまる頼める札のある行 の順に使う
  function demandRows(state, b, units) {
    const good = assign(units, b.open, [], (r, u) => isGood(state, b, r, u));
    return assign(units, b.open, good, (r, u) => b.asks(r).some((s) => match(u, s)));
  }

  // 約束の行のキー（view の offer.rows[].demand）
  cards.demandKeys = function (state) {
    const b = board(state);
    return demandRows(state, b, cards.plan(state, b.pool).units).filter(Boolean).map((r) => r.key);
  };

  // その歌手の頼める札がある行（なければ undefined）
  cards.rowOf = function (state, id) {
    const b = board(state);
    return b.canAsk(id) ? b.open.find((r) => r.cards.includes(id)) : undefined;
  };

  // 頼める札の歌手（行・札の並び）
  cards.asks = function (state) {
    const b = board(state);
    return b.open.flatMap(b.asks);
  };

  // 決まっていない行ごとの、頼める札の歌手（[[歌手, …], …]。行・札の並び。T-729 のおまかせの世代の分）
  cards.askRows = function (state) {
    const b = board(state);
    return b.open.map(b.asks);
  };

  // ---------------------------------------------------------------------------
  // 札を選ぶ・置く
  // ---------------------------------------------------------------------------

  const FIRST = 3; // 大事さがこれより小さい歌手（保留・引退宣言・今年の話題）は、席に収まるかぎり必ず札に出す（P）
  const OTHER = 4;

  // 大事さ（小さいほど先に出し、あとまで残す）：0 保留・1 引退を宣言した歌手・2 今年の話題・3 約束に要る歌手・4 ほか
  function rankOf(state, want, s) {
    if (state.offers.holds[s.id]) return 0;
    if (Dopa.growth.isRetiring(state, s.id)) return 1;
    if ((state.surged || []).includes(s.id)) return 2;
    return want.some((x) => Dopa.binds.counts(x.bind, s)) ? 3 : OTHER;
  }

  const byPop = (state) => (a, b) => b.popularity - a.popularity || indexIn(state, a) - indexIn(state, b);

  // list から次の札を選ぶ：大事さの順（同じなら人気の高い順）。「ほか」だけになったら、人気・勢い・安さのうち、その行にまだない種類の人。used はその行で
  // 使った種類（足す）
  function nextOf(state, want, list, used) {
    const rest = list.slice().sort((a, b) => rankOf(state, want, a) - rankOf(state, want, b) || byPop(state)(a, b));
    if (rankOf(state, want, rest[0]) < OTHER) return rest[0];
    const kinds = {
      popular: () => rest[0],
      buzz: () => rest.reduce((a, s) => (s.buzz > a.buzz ? s : a)),
      cheap: () => rest.reduce((a, s) => (s.fee < a.fee ? s : a)),
    };
    const kind = Object.keys(kinds).find((k) => !used.includes(k)) || 'popular';
    used.push(kind);
    return kinds[kind]();
  }

  // 大事でない順（同じなら人気の低い順）：入れかえる札・移す札を選ぶ
  const byWorst = (state, want) => (x, y) => rankOf(state, want, y) - rankOf(state, want, x) || byPop(state)(y, x);

  // 行に札を1枚置く：空きがあれば後ろへ。なければ、断られた札 → いちばん大事でない札（drop に当てはまる人から）と、その場で入れかえる
  function put(state, want, b, r, s, drop) {
    const worst = (list) => list.slice().sort(byWorst(state, want))[0];
    let i = r.cards.length;
    const out = drop ? worst(b.asks(r).filter(drop)) : null;
    if (out) i = r.cards.indexOf(out.id);
    else if (i >= limit()) {
      i = r.cards.findIndex((id) => !b.canAsk(id));
      if (i < 0) i = r.cards.indexOf(worst(b.asks(r)).id);
    }
    r.cards[i] = s.id;
  }

  // ほかの行の余った札を1枚抜く（抜いても断られた札の位置が動かない札を先に、頼める札のいちばん多い行から。抜いても頼める札が残り、約束の行なら
  // 当てはまる札も残る行だけ）。なければ undefined
  function steal(state, want, b, pairs, to, ok) {
    const spare = (r, s) => {
      const unit = pairs.find((p) => p.row === r);
      const rest = b.asks(r).filter((x) => x !== s);
      return rest.length > 0 && (!unit || !b.asks(r).some((x) => match(unit.unit, x)) || rest.some((x) => match(unit.unit, x)));
    };
    const shifts = (r, s) => (r.cards.slice(r.cards.indexOf(s.id)).some((id) => !b.canAsk(id)) ? 1 : 0);
    const at = b.open
      .filter((r) => r !== to)
      .flatMap((r) => b.asks(r).filter((s) => ok(s) && spare(r, s)).map((s) => ({ r, s, shift: shifts(r, s), n: b.asks(r).length })))
      .sort((x, y) => x.shift - y.shift || y.n - x.n || b.open.indexOf(x.r) - b.open.indexOf(y.r) || byWorst(state, want)(x.s, y.s))[0];
    if (!at) return undefined;
    const i = at.r.cards.indexOf(at.s.id);
    at.r.cards.splice(i, 1);
    // 抜いた所より後ろに断られた札があれば、控えの人で穴を埋める（位置を動かさない）
    const subs = at.shift ? b.hidden().filter((s) => s !== at.s && swapOk(state, b, pairs, at.r, null, s)) : [];
    if (subs.length) at.r.cards.splice(i, 0, nextOf(state, want, subs, []).id);
    else if (at.shift) b.holes.push({ r: at.r, i });
    return at.s;
  }

  // steal で空いたままの所を、あとの直しで控えに戻った人で埋める（断られた札を、もとの位置に戻す。F2。T-708）。控えがいないままなら、そのまま
  function fillHoles(state, want, b, pairs) {
    for (const { r, i } of b.holes) {
      if (r.cards.length >= limit() || !r.cards.slice(i).some((id) => !b.canAsk(id))) continue;
      const subs = b.hidden().filter((s) => swapOk(state, b, pairs, r, null, s));
      if (subs.length) r.cards.splice(i, 0, nextOf(state, want, subs, []).id);
    }
  }

  // ---------------------------------------------------------------------------
  // 札を直す
  // ---------------------------------------------------------------------------

  // 残っている札をなるべく動かさずに F1〜F4 と P にする。1枚ずつ移すだけでは足りなければ false。gaps は、断られた札より前で札の足りない所（board の holes と同じ形）
  function repair(state, gaps) {
    const b = board(state);
    b.holes.push(...(gaps || []));
    if (!b.open.length) return true;
    const { want, units } = cards.plan(state, b.pool);
    for (const r of b.open) if (!b.asks(r).length) r.cards = []; // F2
    const fresh = b.open.filter((r) => !r.cards.length);
    const used = new Map(b.open.map((r) => [r, []]));
    const next = (r, list) => nextOf(state, want, list, used.get(r));
    // 約束の行：いまの札で足りる行、断られた札をつぶさずに足せる行、空の行、当てはまる頼める札のある行、残りは前から
    const hasHit = (r, u) => b.asks(r).some((s) => match(u, s));
    let rows = assign(units, b.open, [], (r, u) => isGood(state, b, r, u));
    rows = assign(units, b.open, rows, (r, u) => hasHit(r, u) && (r.cards.length < limit() || r.cards.every(b.canAsk)));
    const free = (list) => list.find((r) => !rows.includes(r)) || null;
    const fill = (list) => units.forEach((u, i) => (rows[i] = rows[i] || free(list)));
    fill(fresh);
    rows = assign(units, b.open, rows, hasHit);
    fill(b.open);
    const pairs = units.map((unit, i) => ({ unit, row: rows[i] }));
    // F3：約束の行に、当てはまる札を1枚ずつ。まだの行がほかの要求を待っているあいだは、両方に当てはまる人を取っておく
    const lacking = pairs.filter((p) => !b.asks(p.row).some((s) => match(p.unit, s)));
    const renew = lacking.filter((p) => p.row.cards.length); // 当てはまる頼める札がなくなった行（断られた札を入れかえる）
    lacking.forEach((p, i) => {
      const list = b.hidden().filter((s) => match(p.unit, s));
      const others = lacking.slice(i + 1).flatMap((q) => q.unit).filter((x) => !p.unit.includes(x));
      const own = list.filter((s) => !others.some((x) => Dopa.binds.counts(x, s)));
      p.card = list.length ? next(p.row, own.length ? own : list) : steal(state, want, b, pairs, p.row, (s) => match(p.unit, s));
      if (!p.card) return;
      const other = (s) => !match(p.unit, s);
      put(state, want, b, p.row, p.card, b.asks(p.row).filter(other).length > 1 ? other : null); // ほかの頼める札が2枚あるなら、断られた札を残してそちらを替える
    });
    if (lacking.some((p) => !p.card)) return false;
    // F1：空の行に1枚ずつ（後ろの行から）。約束の行の2枚目に要る人は、ほかにいれば取らない
    const hitsOf = (p) => (renew.includes(p) ? b.asks(p.row).map((s) => s.id) : p.row.cards).filter((id) => match(p.unit, state.singers.find((s) => s.id === id))).length;
    for (const r of fresh.slice().reverse()) {
      if (r.cards.length) continue;
      const list = b.hidden();
      const short = pairs.filter((p) => hitsOf(p) < 2);
      const extra = list.filter((s) => !short.some((p) => match(p.unit, s)));
      const s = list.length ? next(r, extra.length ? extra : list) : steal(state, want, b, pairs, r, () => true);
      if (!s) return false;
      put(state, want, b, r, s);
    }
    // F3 の後ろ半分：約束の行の、当てはまらない頼める札は1枚まで、当てはまる札は2枚以上（控えにいるだけ。約束の行に1枚ずつ順に）
    for (const p of pairs) {
      const other = (s) => !match(p.unit, s);
      while (b.asks(p.row).filter(other).length > 1) {
        const list = b.hidden().filter((s) => !other(s));
        if (list.length) put(state, want, b, p.row, next(p.row, list), other);
        else p.row.cards = p.row.cards.filter((id) => id !== b.asks(p.row).filter(other).sort(byWorst(state, want))[0].id);
      }
    }
    const topUp = () => {
      for (const p of pairs) {
        const list = b.hidden().filter((s) => match(p.unit, s));
        if (hitsOf(p) < 2 && list.length) put(state, want, b, p.row, next(p.row, list));
      }
    };
    topUp();
    // 新しく配る行を、3枚まで（後ろの行から1枚ずつ）
    for (let k = 1; k < limit(); k += 1) {
      for (const r of fresh.slice().reverse()) {
        const p = pairs.find((x) => x.row === r);
        const full = p && b.asks(r).some((s) => !match(p.unit, s)); // 約束の行の、ほかの歌手の1枚はもうある
        const list = b.hidden().filter((s) => !full || match(p.unit, s));
        if (r.cards.length <= k && list.length) put(state, want, b, r, next(r, list));
      }
    }
    seatFirst(state, want, b, pairs);
    topUp(); // 抜けた札が、約束の行の2枚目になることがある
    fitBudget(state, want, b, pairs);
    topUp();
    fillHoles(state, want, b, pairs);
    return true;
  }

  // 行 r の頼める札 c を s に替えても（c が null なら、空きに s を足しても）、F3 と F4 が崩れないか
  function swapOk(state, b, pairs, r, c, s) {
    const p = pairs.find((x) => x.row === r);
    if (p) {
      const hit = (x) => match(p.unit, x);
      const now = b.asks(r);
      const next = now.filter((x) => x !== c).concat([s]);
      const shown = r.cards.filter((id) => hit(state.singers.find((x) => x.id === id))).length;
      if (next.filter((x) => !hit(x)).length > 1 || !next.some(hit)) return false;
      if (c && hit(c) && !hit(s) && shown <= 2) return false; // 2枚目までの当てはまる札
    }
    const left = Dopa.money.left(state.money);
    const fits = (x) => K().amountOf(x, 'standard') <= left;
    return !c || !fits(c) || fits(s) || b.open.some((x) => b.asks(x).some((y) => y !== c && fits(y)));
  }

  // P：控えの大事な歌手（FIRST より小さい）を、大事さの順に札に出す。行の空き → いちばん大事でない札との入れかえ（同じなら後ろの行）→ 大事な歌手を
  // ほかの行へ移して作った席 → より大事でない大事な歌手との入れかえ。断られた札と保留の札は動かさない
  function seatFirst(state, want, b, pairs) {
    const rank = (s) => rankOf(state, want, s);
    // lost は、押し出してよい大事な歌手の大事さ（これより大きい人だけ。はじめに席を探した歌手の大事さ）
    const seat = (s, seen, lost) => {
      const rows = b.open.slice().reverse();
      const room = rows.find((r) => r.cards.length < limit() && swapOk(state, b, pairs, r, null, s));
      if (room) return !!room.cards.push(s.id);
      const at = swaps(state, want, b, pairs, rows, s);
      const swap = (x) => (x.r.cards[x.r.cards.indexOf(x.c.id)] = s.id);
      if (at.length && rank(at[0].c) >= FIRST) return !!swap(at[0]);
      for (const x of at) {
        if (seen.includes(x.c.id)) continue;
        seen.push(x.c.id);
        swap(x);
        if (seat(x.c, seen, lost)) return true;
        x.r.cards[x.r.cards.indexOf(s.id)] = x.c.id;
      }
      return at.length > 0 && rank(at[0].c) > lost && !!swap(at[0]);
    };
    for (const s of b.hidden().filter((x) => rank(x) < FIRST).sort((x, y) => byWorst(state, want)(y, x))) seat(s, [s.id], rank(s));
  }

  // s と入れかえてよい頼める札：[{ r（行）, c（歌手） }]。いちばん大事でない札から（同じなら rows の順の早い行）。保留の札は動かさない
  function swaps(state, want, b, pairs, rows, s) {
    return rows
      .flatMap((r) => b.asks(r).map((c) => ({ r, c })))
      .filter((x) => !state.offers.holds[x.c.id] && swapOk(state, b, pairs, x.r, x.c, s))
      .sort((x, y) => rankOf(state, want, y.c) - rankOf(state, want, x.c) || rows.indexOf(x.r) - rows.indexOf(y.r) || byPop(state)(y.c, x.c));
  }

  // F4：予算の残りに収まる人が札に1人もいなければ、控えの収まる人（大事な歌手 → 安い順）のうち、断られた札を残したまま入れられる最初の人を入れる：
  // 約束の行でない行の空き → まだ頼める札（いちばん大事でない札。同じなら約束の行でない行）。だれも入れられなければ（頼める札が保留だけなど）、断られた札と替える
  function fitBudget(state, want, b, pairs) {
    const left = Dopa.money.left(state.money);
    const fits = (s) => K().amountOf(s, 'standard') <= left;
    if (b.open.some((r) => b.asks(r).some(fits))) return;
    const first = (s) => Math.min(rankOf(state, want, s), FIRST);
    const list = b.hidden().filter(fits).sort((x, y) => first(x) - first(y) || x.fee - y.fee || byPop(state)(x, y));
    const inPair = (r) => (pairs.some((p) => p.row === r) ? 1 : 0);
    const rows = b.open.slice().sort((x, y) => inPair(x) - inPair(y));
    for (const s of list) {
      const room = rows.find((r) => r.cards.length < limit() && swapOk(state, b, pairs, r, null, s));
      const at = room ? null : swaps(state, want, b, pairs, rows, s)[0];
      if (room) room.cards.push(s.id);
      else if (at) at.r.cards[at.r.cards.indexOf(at.c.id)] = s.id;
      if (room || at) return;
    }
    if (list.length) put(state, want, b, rows.find((r) => r.cards.some((id) => !b.canAsk(id)) && swapOk(state, b, pairs, r, null, list[0])) || rows[0], list[0]);
  }

  // 打診の画面の札を直す（開いたとき・頼んだあと・取り消したあと）。state.offers.rows を書き換える（呼んだ側は複製した state を渡す）
  cards.settle = function (state) {
    const b = board(state);
    const before = b.open.map((r) => r.cards.slice());
    if (repair(state)) return;
    // 1枚ずつ移すだけでは足りない：全部の行を空にして配り直してから、頼める札のあった行の断られた札を、もとの位置へ戻す（配った札は、先に置いた分から
    // 席の数だけ残す。約束の行の1枚目は当てはまる札なので、F1 と約束の行の1枚目は残る）
    for (const r of b.open) r.cards = [];
    repair(state);
    const gaps = []; // 配った札が足りず、断られた札が前へずれた所（控えの人で埋めて、もとの位置に戻す。F2。T-730）
    b.open.forEach((r, i) => {
      if (!before[i].some(b.canAsk)) return;
      const dealt = r.cards.slice();
      const kept = before[i].map((id) => (b.canAsk(id) ? dealt.shift() : id));
      kept.forEach((id, k) => id || gaps.push({ r, i: k }));
      r.cards = kept.filter(Boolean).concat(dealt).slice(0, limit());
    });
    repair(state, gaps);
  };

  // 打診に入ったとき（声がけした歌手を出場者に入れたあと）：空いている位置ごとに1行
  cards.open = function (state) {
    const n = K().need();
    const taken = state.cast.map((c) => Dopa.show.placeIndex(c.booked, n));
    state.offers.rows = Dopa.show.placeKeys(n).filter((key, i) => !taken.includes(i)).map(emptyRow);
    cards.settle(state);
  };

  function emptyRow(key) {
    return { key, cards: [], filledBy: null };
  }

  // 承諾した歌手の行を決める（出場者に入れたあとに呼ぶ）。断られた札はその場に残し、もう頼まない頼める歌手は控えに戻す。戻り：行のキー
  cards.fill = function (state, id) {
    const b = board(state);
    const r = b.open.find((x) => x.cards.includes(id));
    r.filledBy = id;
    // 決まる前の札（view が、選ばなかった札をうすく残すため。D-096 (4)）。先に決まった行にも残っていた人は、こちらだけに
    for (const x of state.offers.rows) if (x.passed) x.passed = x.passed.filter((y) => !r.cards.includes(y));
    r.passed = r.cards;
    r.cards = r.cards.filter((x) => !b.canAsk(x));
    return r.key;
  };

  // 声がけを取り消して空いた枠の行を足す（曲順の並び）
  cards.addRow = function (state, key) {
    const at = (k) => Dopa.show.placeIndex(k, K().need());
    state.offers.rows = state.offers.rows.concat([emptyRow(key)]).sort((x, y) => at(x.key) - at(y.key));
  };

  // おまかせのための補充：ok に当てはまる頼める札がなく、控え（引退を宣言した歌手のほか）にいれば、約束の行（なければ頼める札のいちばん少ない行）に1枚入れる。
  // おまかせは残りの行を全部決めるまで止まらないので、画面には出ない
  cards.bring = function (state, ok) {
    if (cards.asks(state).some(ok)) return;
    const b = board(state);
    const list = b.hidden().filter(ok);
    if (!list.length) return;
    const { want, units } = cards.plan(state, b.pool);
    const pairs = demandRows(state, b, units).map((row, i) => ({ row, unit: units[i] })).filter((p) => p.row);
    const s = nextOf(state, want, list, []);
    const p = pairs.find((x) => match(x.unit, s));
    const r = p ? p.row : b.open.slice().sort((x, y) => (pairs.some((q) => q.row === x) ? 1 : 0) - (pairs.some((q) => q.row === y) ? 1 : 0) || b.asks(x).length - b.asks(y).length)[0];
    put(state, want, b, r, s);
  };

  // おまかせが、これから頼む人の札を、もとの行 key に戻す（先の人が受けて札が入れかわり、いなくなっていれば。uta.js の doAutoOffer）。替えるのは、
  // その行のいちばん大事でない頼める札
  cards.back = function (state, id, key) {
    const r = state.offers.rows.find((x) => x.key === key);
    if (r.cards.includes(id)) return;
    for (const x of state.offers.rows) if (!x.filledBy) x.cards = x.cards.filter((y) => y !== id);
    const b = board(state);
    put(state, cards.plan(state, b.pool).want, b, r, b.pool.find((s) => s.id === id));
  };

  Dopa.cards = cards;
})(typeof globalThis !== 'undefined' ? globalThis : this);
