'use strict';
// 歌手選びの「今回の視点」と、札の理由のひと言（企画書16.12。docs/api.md 12.12。D-093・D-094。T-735）。Dopa.reasons。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数を引かない。数値と文は config（booking.rounds・autumn・items・reasons・twins、plan.themes の star）から読む。
//
// 理由の形（state.booking.rows[].cards[].reason・state.offers.notes.cards[<歌手>].reason・view の札の reason）：
//   { key（config.booking.reasons のキー）, text（全角7字まで）, star（今回の視点に合う札か）, lit: [光らせる項目]（config.booking.items のうち、その回に出る項目と、「初出場」の印 rookie だけ。
//   視点の根拠と、理由の文に出ている言葉の項目だけで、rookie のほかに2つまで。D-098） }
//   開いたときに1回だけ決める（札を選んでも変わらない）。打診は、頼んだあと・取り消したあとに決め直す（noteOffer）
//
// 企画書16.12の文 → 式（7E7）：
//   「1回の画面で見る視点は1つだけ。画面の上に大きく『今回の視点』を出す」 → eye　「札には情報を全部載せて」 → items
//   「どの札にも理由が1つ付き、その理由の行だけ色が付く」 → choose（1枚に1つ。lit は理由の根拠になる項目）
//   「今回の視点に合う札は、理由に★が付き金色」 → starred の札（D-096 (1)。約束に要る人は、ほかの理由の先頭）（どれが合うかは booking.js の starsOf・ここの autumnStars）
//   「ほかの理由（いちばん安い・数字はいちばん・当たれば大きい…）はうすい青」 → PLAIN（config の並びが優先順）
//   ユーザーの声「パッと即答できるくらいに」 → 同じ行に同じ文を並べない（★も。2枚目からは twins の「企画向きで安い」など）、同じ画面に同じ理由は reasonMax 枚まで

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const reasons = {};

  function cfg() {
    return Dopa.config.booking;
  }
  const fill = (text, vars) => Dopa.calendar.fill(text, vars);
  const kindOf = (key) => Dopa.util.find(cfg().reasons, key);
  const ROOKIE = 'rookie'; // 格（config.tiers）のキーで、光らせる項目のキー

  // ---------------------------------------------------------------------------
  // 世代の言い方（番号は config.generations の並び）
  // ---------------------------------------------------------------------------

  const genName = (g) => Dopa.config.generations[g].key.slice(1); // 'g10' → '10'
  const genNames = (list) => list.slice().sort((a, b) => a - b).map(genName).join('・');
  const strongGens = (singer) => singer.reach.flatMap((v, g) => (Dopa.show.isStrong(v) ? [g] : []));

  const byReach = (singer) => strongGens(singer).sort((a, b) => singer.reach[b] - singer.reach[a]); // よく届く順

  // 札の項目のうち、歌手だけで決まるもの：rookie 初出場か（顔の隅の印。D-095 (2)）・gens 強く届く世代の端 { from, to }（なければ null）
  reasons.traitsOf = function (singer) {
    const list = strongGens(singer);
    return {
      rookie: Dopa.singers.tierOf(singer.appearances) === ROOKIE,
      gens: list.length ? { from: genName(list[0]), to: genName(list[list.length - 1]) } : null,
    };
  };

  // いまの出場者で、まだ足りない世代（届き方の合計の小さい順。打診のあいだ）
  function weakGens(state) {
    const cover = Dopa.show.coverage(state);
    return Dopa.forecast
      .genStates(castSingers(state))
      .flatMap((x, g) => (x.state === 'ok' ? [] : [g]))
      .sort((a, b) => cover[a] - cover[b] || a - b);
  }

  // 足りない世代 weak に強く届く人が、頼める札にいるか
  const canFill = (state, weak) => Dopa.cards.askRows(state).some((list) => canStar(state, list, (s) => s).some((s) => strongGens(s).some((g) => weak.includes(g))));

  const castSingers = (state) => state.singers.filter((s) => state.cast.some((c) => c.id === s.id));

  // ---------------------------------------------------------------------------
  // 理由を選ぶ。札 x ＝ { s（歌手）, rating, cost, odds（出演交渉だけ。{ prob, value }）, reply（打診だけ。受ける確率）, needed（約束に要る）,
  //   starred: { key, text, lit, mark? } | null（今回の視点に合う札の理由）, weak（打診だけ。まだ足りない世代。★にならなかった札で「10代に強い」と言わない）,
  //   news: { surged, demand（約束の短い名前か null）, demandLit（その光らせる項目）, hint, retiring, fit },
  //   afford（打診だけ。お金が足りずに★の人を選べなかった行の、おすすめの人。afforded） }
  // ---------------------------------------------------------------------------

  // その札が、行の札 list の中でただ1つの「いちばん」か（同じ数なら前の札。みな同じなら、だれもいちばんでない）
  function isMost(x, list, of) {
    const best = Math.max(...list.map(of));
    return of(x) === best && list.find((y) => of(y) === best) === x && list.some((y) => of(y) < best);
  }

  // ほかの理由が当てはまるか：当てはまれば、文に入れる名前の候補の並び（1つも入れなければ [{}]）、当てはまらなければ []
  const yes = (ok) => (ok ? [{}] : []);
  const PLAIN = {
    afford: (x) => yes(x.afford),
    needed: (x) => yes(x.needed),
    surged: (x) => yes(x.news.surged),
    demand: (x) => (x.news.demand ? [{ short: x.news.demand }] : []),
    hint: (x) => yes(x.news.hint),
    retiring: (x) => yes(x.news.retiring),
    fit: (x, list) => yes(x.news.fit && list.some((y) => !y.news.fit)), // 行の全員に効く年（歌い出し勝負の8月）は、選ぶ理由にならない
    top: (x, list) => yes(isMost(x, list, (y) => y.rating)),
    big: (x, list) => yes(!!x.odds && x.odds.prob > 0 && isMost(x, list, (y) => y.odds.value)),
    broad: (x, list, r) => yes(strongGens(x.s).length >= r.min),
    edge: (x, list, r) => strongGens(x.s).filter((g) => !(x.weak || []).includes(g) && r.gens.includes(Dopa.config.generations[g].key)).map((g) => ({ gen: genName(g) })),
    cheap: (x, list) => yes(isMost(x, list, (y) => -y.cost)),
    easy: (x, list, r) => yes(x.reply !== undefined && x.reply >= r.min && isMost(x, list, (y) => y.reply)),
    sure: (x, list, r) => yes(!!x.odds && x.odds.prob >= r.min),
    solid: (x, list) => yes(list.length === 1 || list.some((y) => y.rating < x.rating)),
    strong: (x) => byReach(x.s).sort((a, b) => (x.weak || []).includes(a) - (x.weak || []).includes(b)).map((g) => ({ gen: genName(g) })),
  };

  // 同じ文の★が並ぶとき、2枚目からの札 x が先の★ y に勝っている所（gen は、いちばん届く世代で言い分ける。勝ち負けではない）
  const TWIN = {
    cheap: (x, y) => x.cost < y.cost,
    sure: (x, y) => !!x.odds && x.odds.prob > y.odds.prob,
    big: (x) => !!x.card && x.card.tier === 'longshot' && x.odds.prob > 0,
    more: (x, y) => !!x.odds && x.odds.value > y.odds.value,
    reply: (x, y) => x.reply > y.reply,
    gen: () => true,
  };

  // 札 x の★の言い方の候補 [{ key, text, lit }]（上から、行にまだない文を使う）：視点に合う理由 → 先の同じ★ firsts に勝っている所（twins）
  // （文が使う mark・base のない★には、その言い方はない）
  function starTexts(x, firsts) {
    const r = x.starred;
    const twins = cfg()
      .twins.filter((t) => r[t.text.startsWith('{mark}') ? 'mark' : 'base'] && firsts.every((y) => TWIN[t.key](x, y)))
      .flatMap((t) => {
        const lit = r.lit.slice(0, 1).concat(t.lit);
        if (t.key !== 'gen') return [{ text: fill(t.text, r), lit }];
        return byReach(x.s).map((g) => ({ text: fill(t.text, { base: r.base, gen: genName(g) }), lit }));
      });
    return [r].concat(twins).map((y) => ({ key: r.key, text: y.text, lit: [...new Set(y.lit)] }));
  }

  // 行 rows（[[x, …], …]）の札ごとの理由を、x.reason に入れる
  function choose(rows) {
    const c = cfg();
    for (const x of rows.flat()) x.reason = null;
    const shown = {}; // 画面に出した、★のほかの理由の文 → 枚数
    for (const list of rows) {
      const used = [];
      const put = (x, key, text, star, lit) => {
        used.push(text);
        if (!star) shown[text] = (shown[text] || 0) + 1;
        x.reason = { key, text, star, lit: lit.slice() };
      };
      // ★：予想の高い人から
      const stars = list.filter((x) => x.starred).sort((a, b) => b.rating - a.rating);
      const firsts = [];
      for (const x of stars) {
        const r = starTexts(x, firsts).find((y) => !used.includes(y.text));
        if (!r) continue; // 先の★にどこも勝っていない札は、ほかの理由にする
        put(x, r.key, r.text, true, r.lit);
        firsts.push(x);
      }
      // ほか：config の並びで、この行にまだなく、画面にも reasonMax 枚出ていない最初のもの
      for (const x of list) {
        if (x.reason) continue;
        const all = c.reasons.filter((r) => !r.star).flatMap((r) => PLAIN[r.key](x, list, r).map((vars) => ({ r, text: fill(r.text, vars) })));
        const free = all.filter((y) => !used.includes(y.text));
        const y = free.find((z) => (shown[z.text] || 0) < (z.r.max || c.reasonMax)) || free[0] || all[0] || { r: kindOf('solid'), text: kindOf('solid').text };
        put(x, y.r.key, y.text, false, ['needed', 'demand'].includes(y.r.key) ? x.news.demandLit : y.r.lit);
      }
    }
  }

  // ---- 約束（出演の要求）の言い方 ----

  // 出演の要求 bind（state.binds の1つ）に当てはまる歌手の、札に出す短い呼び名
  function shortOf(bind, singer) {
    const o = Dopa.money.sponsor(bind.sponsorId).binds.find((b) => b.key === bind.key);
    return fill(o.short, { genre: Dopa.util.find(Dopa.config.genres, singer.genre).card });
  }

  // 約束の理由で光らせる項目：ジャンルの要求なら曲、格（初出場）の要求だけなら「初出場」の印
  const demandLit = (singer, list) => (list.some((b) => b.genres.length && Dopa.binds.counts(b, singer)) ? kindOf('demand').lit : [ROOKIE]);

  // 出演の要求 binds（まだ足りないもの）と、うわさ・急上昇
  function newsOf(state, s, binds, odds, tier) {
    const own = binds.filter((b) => Dopa.binds.counts(b, s));
    const spring = !!odds;
    return {
      surged: state.surged.includes(s.id),
      demand: own.length ? shortOf(own[0], s) : null,
      demandLit: demandLit(s, own.slice(0, 1)),
      hint: spring && state.farewellHints.includes(s.id),
      retiring: !spring && Dopa.casting.canAskFarewell(state, s.id),
      fit: spring && (odds.prob > tier.prob || odds.value > tier.value),
    };
  }

  // ---------------------------------------------------------------------------
  // 出演交渉（5月・8月・9月）。回を開いて、予想まで決めたあとに1回だけ（booking.open）
  // ---------------------------------------------------------------------------

  // 視点に合う札（starsOf）の理由
  function springStar(state, round, singer) {
    const first = round.season === 'fest' && state.season.fest[0].singerId === singer.id;
    const pact = !!round.nominee && Dopa.binds.nominatedBy(state, singer.id) !== null;
    if (first) return { ...kindOf('fest'), ...(pact ? { lit: kindOf('fest').lit.slice(0, 1).concat(kindOf('pact').lit) } : null) }; // 1位で推しなら、フェスと協賛（D-098）
    if (pact) return kindOf('pact');
    if (round.season === 'trend') return { ...kindOf('trend'), lit: [Dopa.season.trendOf(state).lit].concat(kindOf('trend').lit) };
    const { text, lit } = Dopa.plan.themeOf(state).star;
    return { ...kindOf('theme'), text, lit };
  }

  // state.booking.rows の札に reason を入れる（state を書き換える：呼んだ側は複製した state を渡す）
  reasons.setBooking = function (state) {
    const c = cfg();
    const round = Dopa.booking.roundOf(state.booking.round);
    const booked = state.singers.filter((s) => Dopa.booking.isBooked(state, s.id));
    const binds = Dopa.binds.lacks(state, booked).map((x) => x.bind);
    const theme = !round.season; // 5月：企画に合う札は★なので、ほかの理由の「企画に合う」は使わない
    const rows = state.booking.rows.map((r) =>
      r.cards.map((card) => {
        const s = state.singers.find((x) => x.id === card.singerId);
        const tier = Dopa.util.find(c.tiers, card.tier);
        const odds = Dopa.plan.odds(state, s, r.key, tier);
        const q = Dopa.booking.quote(s);
        const news = newsOf(state, s, binds, odds, tier);
        if (theme) news.fit = false;
        return { card, s, rating: card.rating, cost: q.deposit + q.rest, odds, needed: card.needed, starred: card.star ? springStar(state, round, s) : null, news };
      }),
    );
    choose(rows);
    for (const x of rows.flat()) x.card.reason = x.reason;
  };

  // ---------------------------------------------------------------------------
  // 打診（10月）
  // ---------------------------------------------------------------------------

  // 行の札 list のうち、足りない世代 weak に強く届く人（足りなさの減りの大きい順に、config の rowMax 枚まで）の理由。引退を宣言した歌手は、ほかにいなければ（ふつうの頼み方では受けない）
  // able が false（全世代に届いているか、届く人がもうどの札にもいない）なら、予想のいちばん高い人（D-095 (1)）
  function autumnStars(state, list, weak, able) {
    const r = kindOf('gens');
    const out = new Map();
    const free = canStar(state, list, (x) => x.s);
    if (!able) {
      const best = free.reduce((a, b) => (b.rating > a.rating ? b : a));
      const { more, ...kind } = kindOf('best');
      out.set(best, list.some((x) => x.rating > best.rating) ? { ...kind, text: more } : kind); // 引退を宣言した人のほうが高い行は「いちばん」と言わない
      return out;
    }
    free
      .map((x) => ({ x, gens: weak.filter((g) => strongGens(x.s).includes(g)), cut: Dopa.casting.lackCut(state, x.s) }))
      .filter((y) => y.gens.length)
      .sort((a, b) => b.cut - a.cut)
      .slice(0, r.rowMax)
      .forEach(({ x, gens }) => out.set(x, { key: r.key, text: fill(r.text, { gens: genNames(gens.slice(0, r.gensMax)) }), lit: r.lit, mark: fill(r.mark, { gen: genName(gens[0]) }) }));
    return out;
  }
  function canStar(state, list, of) {
    const others = list.filter((x) => !Dopa.casting.canAskFarewell(state, of(x).id));
    return others.length ? others : list;
  }

  // 打診の札の予想と理由とおすすめ state.offers.notes = { gens（7世代の升）, cards: { <歌手>: { rating, reason } }, rec: { <行のキー>: singerId }（casting.offerPlan） } を決める
  // （打診を開いたとき・頼んだあと・取り消したあと。打診のあいだだけある）。頼める札の分を決め直し、もう頼めない札（断られた・決まった・選ばなかった）は前のまま残す。state を書き換える
  // （呼んだ側は複製した state を渡す）。quick が true（おまかせで受けてもらったあと、続けて次の人に頼むとき）なら、おすすめは決め直さない（お金が足りるとき）
  reasons.noteOffer = function (state, quick) {
    const before = state.offers.notes || { cards: {}, rec: {} };
    const ratings = Dopa.forecast.autumnRatings(state);
    const weak = weakGens(state);
    const binds = Dopa.binds.lacks(state).map((x) => x.bind);
    const wanted = Dopa.cards.demandKeys(state);
    const able = canFill(state, weak);
    const open = state.offers.rows.filter((r) => !r.filledBy);
    const rows = Dopa.cards.askRows(state).map((list, i) => {
      const row = list.map((s) => ({
        s,
        rating: ratings[s.id],
        cost: Dopa.casting.amountOf(s, 'standard'),
        reply: 1 - Dopa.casting.refusal(state, s, 'standard').p,
        needed: wanted.includes(open[i].key) && binds.some((b) => Dopa.binds.counts(b, s)),
        weak,
        news: newsOf(state, s, binds, null, null),
      }));
      const stars = row.length ? autumnStars(state, row, weak, able) : new Map();
      for (const x of row) x.starred = stars.get(x) || null;
      return row;
    });
    choose(rows);
    const cards = {};
    for (const id of state.offers.rows.flatMap((r) => r.cards.concat(r.passed || []))) if (before.cards[id]) cards[id] = before.cards[id];
    const put = () => rows.flat().forEach((x) => (cards[x.s.id] = { rating: x.rating, reason: x.reason }));
    put();
    const { sumOf } = Dopa.util;
    const tight = sumOf(rows, (row) => Math.max(0, ...row.map((x) => x.cost))) > Dopa.money.left(state.money); // お金しだいで、理由（afford）が変わりうる
    const rec = quick && !tight ? before.rec : Dopa.casting.offerPlan(state, cards);
    if (afforded(state, rows, rec)) {
      choose(rows);
      put();
    }
    state.offers.notes = { gens: Dopa.forecast.genStates(castSingers(state)), cards, rec };
  };

  // おすすめ rec の人のうち、お金が足りずに★の人を選べなかった行の人に afford を付ける（D-098 (2)）：おすすめの全員は残りで払えて、その行のどの★の人に替えても、残りを超える。
  // ★の人に替えると約束が果たせなくなる行は、お金のせいではないので付けない。戻り：付けた人がいるか
  function afforded(state, rows, rec) {
    const left = Dopa.money.left(state.money);
    const all = rows.map((row) => row.find((x) => Object.values(rec).includes(x.s.id)));
    if (all.includes(undefined)) return false;
    const over = (list) => Dopa.money.round(left - Dopa.util.sumOf(list, (x) => x.cost)) < 0;
    const kept = (list) => Dopa.binds.promises(state, list.map((x) => x.s)).filter((x) => x.ok).length;
    if (over(all)) return false;
    rows.forEach((row, i) => {
      const swaps = row.filter((x) => x.reason.star).map((x) => all.map((y, k) => (k === i ? x : y)));
      all[i].afford = !all[i].reason.star && swaps.length > 0 && swaps.every((list) => over(list) && kept(list) >= kept(all));
    });
    return all.some((x) => x.afford);
  }

  // ---------------------------------------------------------------------------
  // 画面の上の「今回の視点」と、4つの帯・札の行（view）
  // ---------------------------------------------------------------------------

  // 4つの帯（booking と offer のあいだだけ。ほかは null）：[{ key, month, label, state: 'done'|'now'|'later' }]
  reasons.steps = function (state) {
    const c = cfg();
    const at = state.phase === 'offer' ? c.rounds.length : state.phase === 'booking' && state.booking ? c.rounds.findIndex((r) => r.key === state.booking.round) : -1;
    if (at < 0) return null;
    // 10月に決める組数：いま生きている声がけと、まだ閉じていない回で決まる組のほか（空けた枠はここに入る）
    const coming = c.rounds.slice(at).flatMap((r) => r.rows).reduce((a, key) => a + Dopa.util.find(c.rows, key).slots.length, 0);
    const n = Dopa.casting.need() - state.bookings.length - coming;
    return c.rounds.concat(c.autumn).map((r, i) => ({ key: r.key, month: r.month, label: fill(r.label, { n }), state: i < at ? 'done' : i === at ? 'now' : 'later' }));
  };

  // 札の行の並び（config.booking.items のうち、その回に出すもの）。nominee は推しの札があるか
  reasons.items = function (state, nominee) {
    const season = state.phase === 'booking' ? Dopa.booking.roundOf(state.booking.round).season : null;
    const off = { fest: season !== 'fest', pact: !nominee, hit: state.phase === 'offer', reply: state.phase !== 'offer' };
    return cfg().items.filter((key) => !off[key]);
  };

  // 今回の視点 { key, lead, title, strong（title の中の金色の字）, text, fest, gens }。どの文にも {…} は残らない
  reasons.eye = function (state) {
    const c = cfg();
    const out = (eye, vars, extra) => {
      const [lead, title, strong, text] = ['lead', 'title', 'strong', 'text'].map((k) => fill(eye[k], vars));
      return Object.assign({ key: eye.key, lead, title, strong, text, fest: null, gens: null }, extra);
    };
    if (state.phase === 'offer') {
      const a = c.autumn;
      const weak = weakGens(state);
      const eye = { ...a.eye, ...(state.cast.length >= Dopa.casting.need() ? a.full : !weak.length ? a.all : canFill(state, weak) ? null : a.none) };
      // まだ足りない約束（D-096 (2)）。呼び名は短いほう（歌手のジャンルで変わる会社は、いつもの呼び名）
      const pledges = Dopa.binds.lacks(state).map(({ bind, lack }) => {
        const { short, label } = Dopa.money.sponsor(bind.sponsorId).binds.find((b) => b.key === bind.key);
        return fill(a.pledge.item, { name: short.includes('{') ? label : short, n: lack });
      });
      const pledge = pledges.length ? fill(a.pledge.text, { list: pledges.join(a.pledge.sep) }) : '';
      return out(eye, { gens: genNames(weak.slice(0, a.gensMax)), pledge }, { gens: Dopa.forecast.genStates(castSingers(state)) });
    }
    const round = Dopa.booking.roundOf(state.booking.round);
    const { eye } = round;
    if (round.season === 'fest') {
      const pick = state.booking.rows.flatMap((r) => r.cards).map((x) => Dopa.binds.nominatedBy(state, x.singerId)).find(Boolean);
      const sponsor = pick ? Dopa.money.sponsor(pick) : null;
      const fest = state.season.fest.map((x, i) => ({ rank: i + 1, singerId: x.singerId, crowd: x.crowd }));
      return out(eye, { times: Dopa.config.season.fest.prob, pact: sponsor ? fill(eye.pact, { sponsor: sponsor.name, add: sponsor.add }) : '' }, { fest });
    }
    if (round.season === 'trend') {
      const kind = Dopa.season.trendOf(state);
      const { genres, gens } = kind.who;
      const list = genres ? genres.map((key) => Dopa.util.find(Dopa.config.genres, key).card).join('・') : gens.map((key) => key.slice(1)).join('・');
      return out(eye, { trend: kind.title, who: fill(genres ? eye.genres : eye.gens, { list }), times: Dopa.config.season.trend.value });
    }
    const theme = Dopa.plan.themeOf(state);
    return out({ ...eye, ...theme.star.eye }, { theme: theme.name, rule: Dopa.plan.textOf(theme, 'text') });
  };

  Dopa.reasons = reasons;
})(typeof globalThis !== 'undefined' ? globalThis : this);
