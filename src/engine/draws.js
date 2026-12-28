'use strict';
// 1年の5つの抽選と、引き直し券（企画書17.7・D-106。docs/api.md 13節。T-806）。Dopa.draws。
// 引く部品は gacha.js、歌手の上乗せは lineup.js。数値と文は config.gacha・config.plan（企画・司会の表）から読む。
// uta.js が、複製した state と本筋の乱数（state.rng から作った rng）を渡して呼ぶ。view の関数は state を書き換えず、乱数を引かない。
//
// 抽選は phase plan（企画）→ sponsor → host（司会）→ cast（歌手8組）→ stage（演出2つと特別ゲスト）。どれも ready（引く前）→ done（引いたあと）の2段で、
// done のまま引き直せる（企画書17.7「止まったあとも円と一覧が残る」）。proceed で次の抽選へ。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   tickets = 数                       引き直し券。通算（年をまたいで残る）。0 を下回らない
//   gacha   = { stage: 'ready'|'done', いまの抽選の段（抽選の外では 'ready'）
//               pity,                  SR 以上が出ていない、歌手の引き直しの続いた回数（年をまたいで続く。gacha.js）
//               wheel: [企画の id],    今年の企画ルーレットの並び（年ごと）
//               festId,                夏フェス1位の歌手の id（年ごと）
//               seen: [歌手の id] }    今年の歌手ガチャに一度出た歌手（引き直しで出さない）
//   choices = { theme, sponsor, host, stage: [演出の id, 演出の id] }　guest = 特別ゲストの id（来ない年は none の行の id）。決まる前はどれも null
//   cast    = [{ id, team }]           今年の出場者（歌手ガチャで引くまで空）。並びが歌う順で、朱組・銀組は交互
//
// 券がふえるのは3つだけ：スポンサー（引き直すと返す）・目標に届いた年（uta.js）・能力（引いた歌手の effect の tickets）。
// 1人の歌手は1年に1度しか出ないので、能力でふえる券にも限りがある
//
// 乱数を引く順：
//   年の始め：wheel と festId は別の流れ（plan.streamOf。シードと年だけで決まる）で、本筋の乱数を進めない
//   draw：plan・sponsor は weighted を1回。host は weighted を2回（珍しさ → その中の1つ）。cast は1組ずつ weighted を2回（歌う順。SR 以上が出なければ大トリをもう1度）。
//     stage は演出・演出・特別ゲストの順に weighted を2回ずつ
//   redraw：その1つ分だけ、同じ順

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const draws = {};

  const cfg = () => Dopa.config.gacha;
  const teams = () => Dopa.config.teams;
  const castSize = () => Dopa.config.cast.perTeam * teams().length;
  const fill = (text, vars) => Dopa.calendar.fill(text, vars);
  const byId = (list, id) => list.find((x) => x.id === id) || null;
  const STAGE_SLOTS = 2; // 演出の数。3つ目（at 2）は特別ゲスト

  // 抽選の phase の並び（config.gacha.steps のうち、本番のほか）
  const KEYS = () => cfg().steps.map((x) => x.key).filter((k) => k !== 'show');
  draws.isDraw = (phase) => KEYS().includes(phase);
  // 抽選 key の次の抽選（最後なら null。key が null なら最初）
  draws.after = (key) => KEYS()[key === null ? 0 : KEYS().indexOf(key) + 1] || null;

  const wheelOf = (state) => state.gacha.wheel.map(Dopa.plan.theme);
  const sponsorOf = (state) => byId(cfg().sponsors, state.choices.sponsor);

  // ---------------------------------------------------------------------------
  // 年の始め
  // ---------------------------------------------------------------------------

  // 今年の抽選の材料を決める（state の year・singers・air は、もう今年のもの。券と pity は残す）
  draws.startYear = function (state) {
    const { wheelSize, pickup } = cfg();
    const { airs, themes } = Dopa.config.plan;
    const fits = Dopa.util.find(airs, state.air.key).themes;
    const rng = Dopa.plan.streamOf(state, 'wheel');
    const ids = themes.map((t) => t.id);
    const good = rng.shuffle(ids.filter((id) => fits.includes(id)));
    const rest = rng.shuffle(ids.filter((id) => !fits.includes(id)));
    const stars = state.singers.filter((s) => Dopa.gacha.isAtLeast(Dopa.singers.rarityOf(s), pickup.floor));
    const fest = Dopa.plan.streamOf(state, 'fest').pick(stars);
    state.gacha = {
      stage: 'ready',
      pity: state.gacha ? state.gacha.pity : 0,
      wheel: rng.shuffle(good.concat(rest).slice(0, wheelSize)),
      festId: fest ? fest.id : null,
      seen: [],
    };
    state.choices = { theme: null, sponsor: null, host: null, stage: null };
    state.guest = null;
    state.cast = [];
  };

  // ---------------------------------------------------------------------------
  // 出方（引くときと、画面の % が同じものを読む）
  // ---------------------------------------------------------------------------

  // 歌手ガチャの候補：顔ぶれの歌手に、珍しさを添えた写し（state の歌手は珍しさを持たない。出場回数から決まる）
  const singerPool = (state) => state.singers.map((s) => Object.assign({}, s, { rarity: Dopa.singers.rarityOf(s) }));

  // 歌手ガチャの opts（gacha.js）：times は企画の決まり rate、weightOf は 企画の lure × 約束の相手 × 夏フェス1位
  function singerOpts(state) {
    const { promise, pickup } = cfg();
    const { fits } = Dopa.singers;
    const times = {};
    for (const r of Dopa.plan.rules(state, 'rate')) times[r.rarity] = (times[r.rarity] || 1) * r.odds;
    const lures = Dopa.plan.rules(state, 'lure');
    const sponsor = sponsorOf(state);
    const wanted = sponsor && sponsor.promise ? sponsor.promise.who : null;
    const weightOf = (s) =>
      lures.reduce((a, r) => (fits(s, r.who) ? a * r.odds : a), 1) * (wanted && fits(s, wanted) ? promise.weight : 1) * (s.id === state.gacha.festId ? pickup.weight : 1);
    return { times, weightOf };
  }
  // 場所 at（歌う順）の確定（企画の決まり sure。なければ null）
  function castFloor(state, at) {
    const { key } = Dopa.lineup.positionAt(at, castSize());
    const rule = Dopa.plan.rules(state, 'sure').find((r) => r.at.includes(key));
    return rule ? rule.floor : null;
  }
  function stageOpts(state) {
    const rule = Dopa.plan.rules(state, 'sureStage')[0];
    return { floor: rule ? rule.floor : null };
  }
  // 演出・ゲストガチャの場所 at（0・1 演出、2 特別ゲスト）
  const isGuest = (at) => at === STAGE_SLOTS;
  const stagePool = (at) => (isGuest(at) ? { kind: 'guest', list: cfg().guests } : { kind: 'stage', list: cfg().stages });
  // 引き直しで出さないもの：直前のもの（演出は、もう1つの演出も）
  const stageNot = (state, at) => (isGuest(at) ? [state.guest] : state.choices.stage || []).filter(Boolean);

  // ---------------------------------------------------------------------------
  // 引く
  // ---------------------------------------------------------------------------

  // 引いた歌手の能力でふえる券
  const abilityTickets = (s) => (Dopa.singers.abilityOf(s) || { effect: {} }).effect.tickets || 0;

  // 券を動かす（why は ticketsChanged の理由）。0枚なら何もしない
  // singerIds は、能力でふえたときの、その能力の歌手の id（ほかの理由では空）
  draws.gain = function (state, events, count, why, singerIds = []) {
    if (!count) return;
    const before = state.tickets;
    state.tickets += count;
    events.push({ type: 'ticketsChanged', before, after: state.tickets, why, singerIds });
  };

  // 抽選ごとの引き方：draw（はじめ）と redraw（at の1つ。at のない抽選は 0）。どちらも state に入れて、
  // { items: [{ at, id, rarity }], gain: [枚数, 理由, 歌手の id の配列（能力のとき）] | null } を返す
  const item = (at, x) => ({ at, id: x.id, rarity: x.rarity });
  const pull = {
    plan(state, rng) {
      const x = Dopa.gacha.wheelPick(rng, wheelOf(state), [state.choices.theme]);
      state.choices.theme = x.id;
      return { items: [item(0, x)] };
    },
    sponsor(state, rng) {
      const x = Dopa.gacha.wheelPick(rng, cfg().sponsors, [state.choices.sponsor]);
      state.choices.sponsor = x.id;
      return { items: [item(0, x)], gain: [x.tickets, 'sponsor'] };
    },
    host(state, rng) {
      const x = Dopa.gacha.draw(rng, 'host', Dopa.config.plan.hosts, { not: [state.choices.host] });
      state.choices.host = x.id;
      return { items: [item(0, x)] };
    },
    cast(state, rng, at) {
      const opts = singerOpts(state);
      const pool = singerPool(state);
      const G = Dopa.gacha;
      let got;
      if (at === undefined) {
        const n = castSize();
        const floors = Array.from({ length: n }, (_, i) => castFloor(state, i));
        got = G.drawSet(rng, 'singer', pool, floors, opts, n - 1).map((s, i) => ({ at: i, s }));
        state.cast = got.map(({ s }, i) => ({ id: s.id, team: teams()[i % teams().length].key }));
      } else {
        const r = G.redraw(rng, 'singer', pool, { ...opts, floor: castFloor(state, at), not: state.gacha.seen }, state.gacha.pity);
        state.gacha.pity = r.pity;
        state.cast[at].id = r.item.id;
        got = [{ at, s: r.item }];
      }
      state.gacha.seen.push(...got.map((x) => x.s.id));
      const givers = got.map((x) => x.s).filter((s) => abilityTickets(s) > 0);
      return {
        items: got.map((x) => item(x.at, x.s)),
        gain: [Dopa.util.sumOf(givers, abilityTickets), 'ability', givers.map((s) => s.id)],
      };
    },
    stage(state, rng, at) {
      if (at === undefined) state.choices.stage = [];
      const ats = at === undefined ? Array.from({ length: STAGE_SLOTS + 1 }, (_, i) => i) : [at];
      const items = ats.map((i) => {
        const { kind, list } = stagePool(i);
        const x = Dopa.gacha.draw(rng, kind, list, { ...stageOpts(state), not: stageNot(state, i) });
        if (isGuest(i)) state.guest = x.id;
        else state.choices.stage[i] = x.id;
        return item(i, x);
      });
      return { items };
    },
  };

  // 引いたあとの共通の始末：drawn → （券がふえたら）ticketsChanged
  function finish(state, events, what, again, at, before, got) {
    state.gacha.stage = 'done';
    events.push({ type: 'drawn', what, again, at, items: got.items, tickets: { before, after: state.tickets } });
    if (got.gain) draws.gain(state, events, ...got.gain);
  }

  draws.draw = function (state, rng, events) {
    finish(state, events, state.phase, false, null, state.tickets, pull[state.phase](state, rng));
  };

  draws.redraw = function (state, rng, events, action) {
    const what = state.phase;
    const before = state.tickets;
    state.tickets -= costOf(state);
    const at = atsOf(what).length ? action.at : undefined;
    finish(state, events, what, true, at === undefined ? null : at, before, pull[what](state, rng, at));
  };

  // ---------------------------------------------------------------------------
  // 引き直せるか
  // ---------------------------------------------------------------------------

  // 1つずつ引き直す抽選の場所（ほかの抽選は空）
  function atsOf(what) {
    const n = what === 'cast' ? castSize() : what === 'stage' ? STAGE_SLOTS + 1 : 0;
    return Array.from({ length: n }, (_, i) => i);
  }

  // 引き直しに使う券：1枚。スポンサーは、もらった券を返す分も
  function costOf(state) {
    const sponsor = state.phase === 'sponsor' ? sponsorOf(state) : null;
    return 1 + (sponsor ? sponsor.tickets : 0);
  }

  // 歌手ガチャの、どの場所でも同じ材料（場所ごとに作り直さない）
  const singerParts = (state) => ({ pool: singerPool(state), opts: singerOpts(state) });

  // いまの抽選（場所 at）の、珍しさごとのいまの重さ（gacha.rates）。引いたあとなら、次の引き直しの重さ（確定・天井・出さないものが入る）。
  // parts は singerParts の戻り（省けば、ここで作る）
  function ratesOf(state, at, parts) {
    const done = state.gacha.stage === 'done';
    const G = Dopa.gacha;
    if (state.phase === 'host') return G.rates('host', Dopa.config.plan.hosts, { not: [state.choices.host] });
    if (state.phase === 'stage') return G.rates(stagePool(at).kind, stagePool(at).list, { ...stageOpts(state), not: done ? stageNot(state, at) : [] });
    const floor = at === null ? null : castFloor(state, at); // at が null なら、場所ごとの確定を入れない（確率のシート）
    const { pool, opts } = parts || singerParts(state);
    return G.rates('singer', pool, { ...opts, floor: done ? G.pityFloor(state.gacha.pity, floor) : floor, not: state.gacha.seen });
  }

  // 場所 at に、引き直しで出せるものが残っているか
  function hasNext(state, at, parts) {
    if (state.phase === 'plan') return Dopa.gacha.wheelRates(wheelOf(state), [state.choices.theme]).some((w) => w > 0);
    if (state.phase === 'sponsor') return Dopa.gacha.wheelRates(cfg().sponsors, [state.choices.sponsor]).some((w) => w > 0);
    return ratesOf(state, at, parts).some((w) => w > 0);
  }

  // 出せる引き直しの操作（docs/api.md 13.2）
  draws.redraws = function (state) {
    if (state.gacha.stage !== 'done' || state.tickets < costOf(state)) return [];
    const ats = atsOf(state.phase);
    if (!ats.length) return hasNext(state) ? [{ type: 'redraw' }] : [];
    const parts = state.phase === 'cast' ? singerParts(state) : null;
    return ats.filter((at) => hasNext(state, at, parts)).map((at) => ({ type: 'redraw', at }));
  };

  // 抽選を閉じるときの、年表の行の文
  draws.summary = function (state) {
    const tx = Dopa.config.feedTexts;
    const { stages, guests } = cfg();
    const { choices: ch, phase } = state;
    if (phase === 'plan') return fill(tx.plan, { name: Dopa.plan.theme(ch.theme).name });
    if (phase === 'sponsor') return fill(tx.sponsor, { name: sponsorOf(state).name });
    if (phase === 'host') return fill(tx.host, { name: Dopa.plan.host(ch.host).short });
    if (phase === 'cast') return fill(tx.cast, { count: state.cast.length, name: Dopa.lineup.castOf(state).pop().name });
    const guest = byId(guests, state.guest);
    return fill(tx.stage, { stages: ch.stage.map((id) => `「${byId(stages, id).name}」`).join(''), guest: guest.none ? tx.guestNone : fill(tx.guestComes, { name: guest.name }) });
  };

  // ---------------------------------------------------------------------------
  // view（docs/api.md 13.6）。抽選の外では、steps から pool までどれも null
  // ---------------------------------------------------------------------------

  const textOf = (x) => Dopa.plan.textOf(x, 'text');
  // 珍しさごとのひと言。珍しさだけで決まる（引く前から全部の行に付くので、当たりは分からない。当たりは hit だけ）
  const luckOf = (rarity) => cfg().texts.luck[rarity] || null;

  function sponsorText(x) {
    const t = cfg().texts.sponsor;
    return [fill(t.tickets, x), x.promise ? fill(t.promise, { label: x.promise.who.label, need: x.promise.need }) : t.free].join(t.sep);
  }

  // ルーレットの一覧。% は、引いたあとも引き直したあとも、はじめの数のまま（D-108 (8)）
  function wheelView(state) {
    const plan = state.phase === 'plan';
    const list = plan ? wheelOf(state) : cfg().sponsors;
    const chances = Dopa.gacha.percents(Dopa.gacha.wheelRates(list));
    const now = plan ? state.choices.theme : state.choices.sponsor;
    return {
      options: list.map((x, i) => ({
        id: x.id,
        name: x.name,
        text: plan ? textOf(x) : sponsorText(x),
        rarity: x.rarity,
        chance: chances[i],
        airFits: plan && Dopa.plan.bonusFor(state, x.id).air > 0,
        tickets: plan ? 0 : x.tickets,
        promise: !plan && x.promise ? { label: x.promise.who.label, need: x.promise.need } : null,
        hit: x.id === now,
        luck: luckOf(x.rarity),
      })),
    };
  }

  // 司会だけが持つもの
  const hostParts = (h) => ({ job: h.job, ability: h.ability, face: Object.assign({}, h.face), color: h.color });

  function tilesView(state) {
    const tile = (at, kind, x) => ({ at, kind, id: x.id, name: x.name, text: textOf(x), rarity: x.rarity, none: !!x.none, luck: luckOf(x.rarity) });
    if (state.phase === 'host') {
      const h = Dopa.plan.host(state.choices.host);
      return h ? [Object.assign(tile(0, 'host', h), { name: h.short }, hostParts(h))] : [];
    }
    if (!state.choices.stage) return [];
    return state.choices.stage.map((id, at) => tile(at, 'stage', byId(cfg().stages, id))).concat(tile(STAGE_SLOTS, 'guest', byId(cfg().guests, state.guest)));
  }

  // 司会・演出・特別ゲストの候補の一覧（引く前も後も全部。企画書17.8）。珍しいものから（同じ珍しさは表の並び）。
  // rates は、引いたあとも引き直したあとも、はじめの数のまま（企画の確定は入れる）。変わるのは items の hit だけ
  function poolView(state) {
    const { rarities, texts } = cfg();
    const none = { job: null, ability: null, face: null, color: null };
    const group = (key, list, opts, now) => {
      const chances = Dopa.gacha.percents(Dopa.gacha.rates(key, list, opts));
      return {
        key,
        label: texts.groups[key],
        rates: rarities.map((rarity, i) => ({ rarity, chance: chances[i] })).reverse(),
        items: rarities.slice().reverse().flatMap((rarity) => list.filter((x) => x.rarity === rarity)).map((x) =>
          Object.assign({ id: x.id, name: x.short || x.name, text: textOf(x), rarity: x.rarity, none: !!x.none }, key === 'host' ? hostParts(x) : none, { hit: now.includes(x.id), luck: luckOf(x.rarity) }),
        ),
      };
    };
    if (state.phase === 'host') return [group('host', Dopa.config.plan.hosts, {}, [state.choices.host])];
    return [group('stage', cfg().stages, stageOpts(state), state.choices.stage || []), group('guest', cfg().guests, stageOpts(state), [state.guest])];
  }

  // 歌手の行の総合の評価（企画書17.9 (6)）→ (at, singer) => { key, label }：その行を引き直したとき、いまの人より力が上の人が出る確率で決める。
  // 力は1組ごとの上乗せに、番組全体に足す能力の分（引く手あまた。その組の時間の割合で割って、1組ごとの上乗せにそろえる）を足したもの（D-141）。
  // くじは引き直しと同じもの（singerOpts）で、ちがうのは2つ。今年もう出た人も数える（1組引き直しても、触っていないほかの行の評価が変わらないように。D-142）。確定の2つは入れない（D-138）：天井（同じ力の評価が、券の使い方で変わらないように）と、
  // 企画の場所の確定（どの場所もふつうの場所として比べる。確定で出た SSR・SR が「弱い」と出ないように）。
  // だから同じ年・同じ場所・同じ人なら、評価はいつも同じ。力が上なら下がらない
  function graderOf(state, boost) {
    const { pool, opts } = singerParts(state);
    const n = castSize();
    const chances = Dopa.gacha.chances('singer', pool, opts);
    const shares = Dopa.show.shares(n);
    const allOf = (s) => (Dopa.singers.abilityOf(s) || { effect: {} }).effect.all || 0;
    const worth = (s, at) => boost(s, at, n) + allOf(s) / shares[at];
    return (at, singer) => {
      const now = worth(singer, at);
      const better = Dopa.util.sumOf(chances, ({ item: s, p }) => (worth(s, at) > now ? p : 0));
      const { key, label } = cfg().grades.find((g) => g.under === null || better < g.under);
      return { key, label };
    };
  }

  // まだ引いていない演出2つと特別ゲストが、いまの8組の平均視聴率に足す分の平均（企画書17.9 (7)。%ポイント）。8組が決まる前と、演出を引いたあとは null。
  // 出方は draw と同じ（企画の確定 sureStage と、2つ目の演出に1つ目が出ないことも入る）。1つずつの効き（all はそのまま、act は当たる組の時間の割合だけ）を足し合わせる近似
  function stageMeanOf(state) {
    const singers = Dopa.lineup.castOf(state);
    if (!singers.length || state.choices.stage) return null;
    const shares = Dopa.show.shares(singers.length);
    const { sumOf } = Dopa.util;
    const acts = singers.map((s, i) => ({ s, key: Dopa.lineup.positionAt(i, singers.length).key, share: shares[i] }));
    const worth = (x) => sumOf(x.rules, (r) => (r.kind === 'all' ? r.value : r.kind === 'act' ? sumOf(acts, (a) => Dopa.plan.actAdd(state, a.s, a.key, [r]) * a.share) : 0));
    const opts = stageOpts(state);
    const meanFrom = (at, not) => {
      const { kind, list } = stagePool(at);
      return sumOf(Dopa.gacha.chances(kind, list, { ...opts, not }), ({ item: x, p }) => p * (worth(x) + (at + 1 < STAGE_SLOTS ? meanFrom(at + 1, not.concat(x.id)) : 0)));
    };
    return Dopa.util.round(meanFrom(0, []) + meanFrom(STAGE_SLOTS, []), Dopa.config.rating.decimals);
  }

  // 結論（lineup.forecast）：base いまの8組と、もう決まったものだけの見込み、stageMean 演出の平均の分（足していなければ null）、average その2つを足した見込み。
  // left は目標まであと何%（届く見込みなら 0）、reach は届く見込みか（result.js の met と同じ比べ方）で、どちらも average で決める。8組が決まる前は target のほか null
  function forecastView(state) {
    const { target } = state;
    const round = (x) => Dopa.util.round(x, Dopa.config.rating.decimals);
    const base = Dopa.show.forecastAvg(state);
    if (base === null) return { average: null, base, stageMean: null, target, left: null, reach: null };
    const stageMean = stageMeanOf(state);
    const average = stageMean === null ? base : round(base + stageMean);
    return { average, base, stageMean, target, left: round(Math.max(0, target - average)), reach: average >= target };
  }

  // いまの8組の、1組ごとの上乗せ（歌う順の数の並び。引く前は空）。運は期待値。view の lineup.rows の power と、sim の AI が見る数（uta.js の simView）が同じこれを読む。
  // boost は lineup.boost(state, true)（省けば、ここで作る）
  draws.powers = (state, boost = Dopa.lineup.boost(state, true)) => Dopa.lineup.castOf(state).map((s, at) => boost(s, at, castSize()));

  function lineupView(state) {
    const c = cfg();
    const L = Dopa.lineup;
    const n = castSize();
    const singers = L.castOf(state);
    const boost = L.boost(state, true);
    const powers = draws.powers(state, boost);
    const gradeOf = singers.length ? graderOf(state, boost) : null;
    const sponsor = sponsorOf(state);
    const wanted = sponsor && sponsor.promise ? sponsor.promise.who : null;
    const marksOf = (s) => {
      const m = c.texts.marks;
      return [
        s.id === state.gacha.festId ? m.fest : null,
        wanted && Dopa.singers.fits(s, wanted) ? m.promise : null,
        Dopa.plan.powerTimes(state, s) > 1 ? m.theme : null,
        s.appearances === 0 ? m.rookie : null,
      ]
        .filter(Boolean)
        .slice(0, c.marksMax);
    };
    const views = L.positionViews();
    const rows = Array.from({ length: n }, (_, at) => {
      const position = L.positionAt(at, n);
      const p = Dopa.util.find(views, position.key);
      const s = singers[at];
      const base = { at, key: p.key, label: p.label, note: p.note, good: p.good, bad: p.bad };
      if (!s) return Object.assign(base, { singerId: null, rarity: null, fit: null, ability: null, power: null, marks: [], isNew: false, luck: null, grade: null, fitLabel: null, fitWhy: null });
      const rarity = Dopa.singers.rarityOf(s);
      const fit = L.fitOf(s, position);
      return Object.assign(base, {
        singerId: s.id,
        rarity,
        fit,
        ability: Dopa.singers.abilityView(s),
        power: powers[at],
        marks: marksOf(s),
        isNew: s.appearances === 0,
        luck: luckOf(rarity),
        grade: gradeOf(at, s),
        fitLabel: c.texts.fits[fit],
        fitWhy: L.whyBad(s, position),
      });
    });
    const promise = L.promiseOf(state);
    return {
      rows,
      forecast: forecastView(state),
      rarities: c.rarities.map((rarity) => ({ rarity, count: rows.filter((r) => r.rarity === rarity).length })).reverse(), // 珍しさごとの組の数（珍しいものから。引く前は全部 0）
      promise: promise ? { label: promise.label, need: promise.need, now: promise.now } : null,
      pityLeft: Dopa.gacha.pityLeft(state.gacha.pity),
      pickupId: state.gacha.festId,
    };
  }

  // 出る確率のシート：groups はくじ1つずつ（rates 珍しさごとの %。ルーレットは null で、items の chance が %）、abilities は能力の説明（歌手だけ）、notes は注の文
  function oddsView(state, wheel) {
    const { rarities, abilities, pickup, promise, pity, texts } = cfg();
    const n = texts.notes;
    const what = state.phase;
    const rowOf = (x) => ({ id: x.id, name: x.short || x.name, text: textOf(x), rarity: x.rarity, chance: null });
    const group = (key, at, items) => {
      const chances = Dopa.gacha.percents(ratesOf(state, at));
      return { key, label: texts.groups[key], rates: rarities.map((rarity, i) => ({ rarity, chance: chances[i] })), items };
    };
    const out = { groups: [], abilities: [], notes: [] };
    if (wheel) {
      out.groups = [{ key: what, label: texts.groups[what], rates: null, items: wheel.options.map(({ id, name, text, rarity, chance }) => ({ id, name, text, rarity, chance })) }];
      out.notes = [n.again].concat(what === 'sponsor' ? [n.returned] : []);
    } else if (what === 'host') {
      out.groups = [group('host', 0, Dopa.config.plan.hosts.map(rowOf))];
      out.notes = [n.again];
    } else if (what === 'stage') {
      out.groups = [group('stage', 0, cfg().stages.map(rowOf)), group('guest', STAGE_SLOTS, cfg().guests.map(rowOf))];
      out.notes = [n.again].concat(Dopa.plan.rules(state, 'sureStage').length ? [fill(n.theme, { text: textOf(Dopa.plan.themeOf(state)) })] : []);
    } else {
      const theme = Dopa.plan.themeOf(state);
      const fest = state.singers.find((s) => s.id === state.gacha.festId);
      const wanted = Dopa.lineup.promiseOf(state);
      out.groups = [group('singer', null, [])];
      out.abilities = abilities.map((a) => Dopa.singers.abilityText(a));
      out.notes = [
        fill(n.sure, pity),
        fill(n.pity, pity),
        n.once,
        fest ? fill(n.pickup, Object.assign({ name: fest.name }, pickup)) : null,
        wanted ? fill(n.promise, { label: wanted.label, weight: promise.weight }) : null,
        theme ? fill(n.theme, { text: textOf(theme) }) : null,
      ].filter(Boolean);
    }
    return out;
  }

  draws.view = function (state) {
    const what = state.phase;
    if (!draws.isDraw(what)) return { steps: null, draw: null, wheel: null, tiles: null, lineup: null, oddsTable: null, pool: null };
    const { steps, texts } = cfg();
    const { stage } = state.gacha;
    const now = steps.findIndex((x) => x.key === what);
    const cost = costOf(state);
    const can = draws.redraws(state).length > 0;
    const why = stage !== 'done' || can ? null : state.tickets < cost ? fill(texts.why.tickets, { cost }) : texts.why.nobody;
    const wheel = what === 'plan' || what === 'sponsor' ? wheelView(state) : null;
    return {
      steps: steps.map((x, i) => ({ key: x.key, label: x.label, state: i < now ? 'done' : i === now ? 'now' : 'next' })),
      draw: { what, stage, redraw: { can, cost, after: can ? state.tickets - cost : null, why } }, // after は使ったあとの枚数（drawn の tickets.after と同じ。出せないときは null）
      wheel,
      tiles: what === 'host' || what === 'stage' ? tilesView(state) : null,
      lineup: what === 'cast' || what === 'stage' ? lineupView(state) : null,
      oddsTable: oddsView(state, wheel),
      pool: what === 'host' || what === 'stage' ? poolView(state) : null,
    };
  };

  Dopa.draws = draws;
})(typeof globalThis !== 'undefined' ? globalThis : this);
