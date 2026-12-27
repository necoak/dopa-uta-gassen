'use strict';
// 毎年ちがう企画会議（企画書16.9・D-088。docs/api.md 12.10。T-721・T-722）。Dopa.plan。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。本筋の乱数（state.rng）を引かない。
// 数値と文はすべて config（plan・show.rivals[].ura・show.rivalYear.quiet・booking）から読む。config.sim と sim.js は読まない。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   air      = { key, themes: [企画の id ×3], hosts: [司会の id ×3] }   今年の空気と、企画会議に出る3つずつ（並びは画面の並び）。年の始め（create・nextYear の
//              最後）に draw が決めて、そのまま持つ（続きから・config の直しで変わらないため）
//   lastPlan = { theme, themes, hosts } | null                          去年の企画と、去年出た3つずつ（1年目は null）
//   hitCount = 数                                                       今年の出演交渉（3回の合計）で当たった組の数。回したときに足し、そのあと歌手が来なくなっても変えない（booking.spin が書く）
//
// 企画書16.9の文 → 式（7E7）：
//   「今年の空気：毎年、年の始めに1つ決まる（8種ほど）」 → airKey（8年で1回ずつ。同じ空気が2年続かない）
//   「企画は毎年ちがう3つから1つ」「1つは必ず空気に合う」 → drawThemes（A1〜A4）
//   「去年と同じ企画が出ることもあるが、選ぶと『飽きられる』」 → bonusFor の repeat（出ることがあるのは A3 の決まりのとおり）
//   「司会も毎年ちがう3人から（1人は安い局アナ）」 → drawHosts（A5）
//   「裏番組も毎年ちがう」 → rivalOf（いまの rivalYear の、いちばん強い局）
//   「企画は決まりを変える」 → rulesOf（企画と司会の決まりを合わせた並び。式の側は決まりの種類 kind だけを見て、企画の id で分けない）：
//     odds       → odds（出演交渉の札・スロット・上乗せ。booking.js の entriesOf・spin・open、uta.js の bookingView。夏フェスの1位と流行りの分（season.js の rules）もここで掛け合わせる）
//     hits       → hitBonus・flatParts
//     close      → times（show.js の closeBonusOf）
//     stagePrice → stagePrice（演出の代金。money.js の stageCost・restAfter・stageChoices・recommendStage・cutOptions、uta.js の closeStage・stageView、sim.js の I7）
//     rating・gens → show.js の effects（司会の上乗せ。取りこぼしの係数の前）
//     roll       → rollOf・flatParts（当たり外れはシードと年で決まっている。本番に入るまでは、見込みにも期待値だけを使い、どちらだったかを見せない）
//   「この企画の年の出演交渉を見せる」「札の数字は、企画の決まりを入れたあとの数」 → oddsPanel・odds
//   「空気に合う企画は、番組全体に上乗せ」「去年と同じだと飽きられる」 → bonusFor・flatParts
//     flatParts（空気・去年と同じ・○組以上・司会の当たり外れ）は、show.js の pointAt が世代の取りこぼしの係数を掛けたあとに足す＝札の数がそのまま効く
//   「裏番組：その世代に強く届く歌手や、当たった歌手の時間は取られない」 → show.js の uraDrain（数は show.rivals[].ura。どの局かは rivalOf）
//
// 乱数の流れ：「stream:何の:シード:年」の文字から作る（空気だけは年の代わりに何巡目か）。show.rivalYear と同じ作り。
//   air：shuffle（8つの空気）　themes：pick（空気に合う企画をいくつ出すか）→ pick（3つの組）→ shuffle（並び）　hosts：pick（局アナのほかの2人の組）
//   ura：静かな年になりうる年だけ chance → 目玉の候補が2局以上でも1局でも pick　roll：chance（当たり外れのある司会。だれが司会でも、その年のくじは同じ）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const plan = {};

  function cfg() {
    return Dopa.config.plan;
  }

  function byId(list, id) {
    return list.find((x) => x.id === id) || null;
  }

  plan.theme = (id) => byId(cfg().themes, id);
  plan.host = (id) => byId(cfg().hosts, id);

  // 今年の企画（config.plan.themes の1つか null）。企画会議のあいだは、いま選んでいる企画（選び直すと変わる）。ほかは今年決まった企画（企画会議の前は null）
  plan.themeOf = function (state) {
    if (state.phase === 'plan' && state.draft) return plan.theme(state.draft.theme);
    return state.choices ? plan.theme(state.choices.theme) : null;
  };

  function streamOf(what, seed, at) {
    return Dopa.rng.create(Dopa.rng.toSeed([cfg().offer.stream, what, Number(seed) >>> 0, at].join(':')));
  }

  // ---------------------------------------------------------------------------
  // 今年の空気・3つの企画・3人の司会（年の始めに1回）
  // ---------------------------------------------------------------------------

  // 年 year（1から）の空気のキー。空気の数だけの年で1巡し、1巡の中では1回ずつ。巡の変わり目で同じ空気が続くときは、次の巡の1つ目と2つ目を入れかえる
  function airKey(seed, year) {
    const keys = cfg().airs.map((a) => a.key);
    const round = (k) => streamOf('air', seed, k).shuffle(keys);
    const k = Math.floor((year - 1) / keys.length);
    const order = round(k);
    if (k > 0) {
      const prev = round(k - 1); // 入れかえるのは前の2つなので、前の巡の最後は変わらない
      if (prev[prev.length - 1] === order[0]) order.splice(0, 2, order[1], order[0]);
    }
    return order[(year - 1) % keys.length];
  }

  // list から n 個を選ぶ組の全部（並びは list のまま）
  function combos(list, n) {
    if (n === 0) return [[]];
    return list.flatMap((x, i) => combos(list.slice(i + 1), n - 1).map((c) => [x].concat(c)));
  }

  const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

  // その企画の相手が顔ぶれに何人いるか（相手のない企画は null）
  plan.fitCount = function (state, theme) {
    return theme.who ? state.singers.filter((s) => Dopa.singers.themeFit(s, theme)).length : null;
  };

  // 今年出る3つの企画（docs/api.md 12.10）：
  //   A1 全部ちがい、空気に合うものが offer.fits のどれかの数（1つか2つ）　A2 合うもののうち1つ以上は去年選んだ企画でない（合うほかの企画が出せない年だけは、去年の企画でよい）
  //   A3 去年と同じ3つの組にしない　A4 need を満たす企画だけ
  function drawThemes(state, air) {
    const c = cfg();
    const rng = streamOf('themes', state.seed, state.year);
    const last = state.lastPlan;
    const able = c.themes.filter((t) => t.need <= (plan.fitCount(state, t) || 0)).map((t) => t.id);
    const fits = able.filter((id) => air.themes.includes(id));
    const fresh = fits.filter((id) => !last || id !== last.theme);
    const all = combos(able, c.offer.themes)
      .map((ids) => ({ ids, n: ids.filter((id) => fits.includes(id)).length }))
      .filter((x) => c.offer.fits.includes(x.n) && (!fresh.length || x.ids.some((id) => fresh.includes(id))) && !(last && sameSet(x.ids, last.themes)));
    const n = rng.pick(c.offer.fits.filter((k) => all.some((x) => x.n === k)));
    return rng.shuffle(rng.pick(all.filter((x) => x.n === n)).ids);
  }

  // 今年出る3人の司会（A5）：局アナと、ほかの2人。2人のうち1人は出演料が offer.cheapHost 以下で、去年と同じ2人にしない。並びは出演料の高い順
  function drawHosts(state) {
    const c = cfg();
    const last = state.lastPlan;
    const anchor = c.hosts.find((h) => h.anchor);
    const pairs = combos(c.hosts.filter((h) => h !== anchor), c.offer.hosts - 1).filter(
      (list) => list.some((h) => h.cost <= c.offer.cheapHost) && !(last && list.every((h) => last.hosts.includes(h.id))),
    );
    const picked = streamOf('hosts', state.seed, state.year).pick(pairs).concat([anchor]);
    return picked.sort((a, b) => b.cost - a.cost).map((h) => h.id);
  }

  // 今年の空気と、出る企画・司会（頭の注の state.air）。state の seed・year・singers（年の始めの顔ぶれ）・lastPlan だけで決まる。state を書き換えない
  plan.draw = function (state) {
    const air = Dopa.util.find(cfg().airs, airKey(state.seed, state.year));
    return { key: air.key, themes: drawThemes(state, air), hosts: drawHosts(state) };
  };

  // state.air の形か：空気のキーと、config にある企画・司会の id が決まった数（保存を読むとき。save.js）
  plan.isAir = function (air) {
    const c = cfg();
    const ids = (list, n, of) => Array.isArray(list) && list.length === n && new Set(list).size === n && list.every((id) => of(id));
    return !!air && !!Dopa.util.find(c.airs, air.key) && ids(air.themes, c.offer.themes, plan.theme) && ids(air.hosts, c.offer.hosts, plan.host);
  };

  // その企画を今年選んだときの、番組全体への上乗せ（%ポイント。なければ 0）：{ air 今年の空気に合う, repeat 去年と同じ }
  plan.bonusFor = function (state, themeId) {
    const b = cfg().bonus;
    return {
      air: Dopa.util.find(cfg().airs, state.air.key).themes.includes(themeId) ? b.air : 0,
      repeat: state.lastPlan && state.lastPlan.theme === themeId ? b.repeat : 0,
    };
  };

  // view の planHistory（どの phase でも。T-723）：去年までの企画（古い年から）[{ year, themeId, name, big, avg その年の平均視聴率 }]。
  // 名前と大きい字は、いまの config のもの。企画の記録のない年（前の版の保存）と、config にない企画の年は入れない
  plan.historyView = function (state) {
    return state.history
      .filter((h) => h.year < state.year && plan.theme(h.theme))
      .map((h) => ({ year: h.year, themeId: h.theme, name: plan.theme(h.theme).name, big: plan.textOf(plan.theme(h.theme), 'big'), avg: h.avgRating }));
  };

  // 今年の目玉の裏番組：{ key: 局のキー | null（静かな年）, label, text }。年ごとの他局の強さ（show.rivalLevels）から、いちばん強い段の局を目玉にする
  // （同じ段ならくじ）。強い段（rivalYear.levels のいちばん強いもの）の局がない年は、quiet.rate の割合で静かな年。だから、見出しと本番の他局の強さが食いちがわない
  plan.rivalOf = function (state) {
    const c = Dopa.config.show;
    const q = c.rivalYear.quiet;
    const levels = Dopa.show.rivalLevels(state.seed, state.year);
    const shifts = c.rivals.map((r) => levels[r.key].shift);
    const top = Math.max(...shifts);
    const rng = streamOf('ura', state.seed, state.year);
    if (top < Math.max(...c.rivalYear.levels.map((l) => l.shift)) && rng.chance(q.rate)) return { key: null, label: q.label, text: q.text };
    const r = rng.pick(c.rivals.filter((x, i) => shifts[i] === top));
    const until = r.ura.until === undefined ? '' : r.ura.until / 60;
    // 効き目を止めているあいだ（drain が 0。D-110）は、取っていく分の文を出さない
    return { key: r.key, label: r.ura.label, text: r.ura.drain ? Dopa.calendar.fill(r.ura.text, { drain: r.ura.drain, until }) : '' };
  };

  // view の air（どの phase でも）
  plan.airView = function (state) {
    const a = Dopa.util.find(cfg().airs, state.air.key);
    return { key: a.key, label: a.label, text: a.text, rival: plan.rivalOf(state) };
  };

  // ---------------------------------------------------------------------------
  // 決まり（頭の注の種類）
  // ---------------------------------------------------------------------------

  // いま効いている決まり：今年の企画と司会（ケチ進行で局アナに替えれば、局アナの分）の rules を合わせた並び
  function rulesOf(state) {
    const theme = plan.themeOf(state);
    const host = state.choices ? plan.host(state.choices.host) : null;
    return (theme ? theme.rules : []).concat(host ? host.rules : []);
  }

  plan.rules = (state, kind) => rulesOf(state).filter((r) => r.kind === kind);

  // 「○倍」の決まり（close・stagePrice）の倍率を掛け合わせた数（なければ 1）
  plan.times = (state, kind) => plan.rules(state, kind).reduce((a, r) => a * r.times, 1);

  // 決まり rules を入れたあとの、段 tier の札の { prob, value }（当たりなしなら両方 0）。fits(who) は、その札の歌手が決まりの相手か。
  // 小数は計算の端を落とすだけ（PROB_DIGITS は計算の誤差を落とす桁で、ゲームの数値ではない）
  const PROB_DIGITS = 6;
  function applyOdds(rules, tier, rowKey, fits) {
    let prob = tier.prob;
    let value = tier.value;
    for (const r of rules) {
      if (r.kind !== 'odds' || (r.who && !fits(r.who)) || (r.rows && !r.rows.includes(rowKey)) || (r.tiers && !r.tiers.includes(tier.key))) continue;
      if (r.prob !== undefined) prob *= r.prob;
      if (r.value !== undefined) value *= r.value;
    }
    if (prob <= 0) return { prob: 0, value: 0 };
    return { prob: Dopa.util.round(Math.min(cfg().probMax, prob), PROB_DIGITS), value: Dopa.util.round(value, Dopa.config.rating.decimals) };
  }

  // 今年の決まりを入れた、その歌手がその行の、その段（config.booking.tiers の1つ）の札にいるときの { prob, value }。札（view）・スロット・上乗せ・おすすめが同じこの数を使う。
  // 夏フェスの1位と流行りに合う人（season.rules）は、企画の「当たりなし」を受けない（企画書16.12。D-094 (f3)）
  plan.odds = function (state, singer, rowKey, tier) {
    const extra = Dopa.season.rules(state, singer, rowKey);
    const rules = extra.length ? rulesOf(state).filter((r) => r.prob !== 0).concat(extra) : rulesOf(state);
    return applyOdds(rules, tier, rowKey, (who) => Dopa.singers.fits(singer, who));
  };

  // 企画会議の「この企画の年の出演交渉」（view の plan.odds）：決まりの効く相手（決まりの who の歌手・はじめの決まりの行）の、段ごとの数。
  // changed は、いつもの年と数がちがうか
  function oddsPanel(theme) {
    const tiers = Dopa.config.booking.tiers;
    const rules = theme ? theme.rules : [];
    const first = rules.find((r) => r.kind === 'odds' && r.rows);
    return {
      note: theme ? theme.oddsNote : '',
      tiers: tiers.map((t) => {
        const o = applyOdds(rules, t, first ? first.rows[0] : null, () => true);
        return { key: t.key, label: t.label, prob: o.prob, value: o.value, changed: o.prob !== t.prob || o.value !== t.value };
      }),
    };
  }

  // 「○組以上当たると」の決まり（なければ null）：{ need, value, now, got }。now は3回の出演交渉でいままでに当たった組の数、got は届いたか
  // （届くまでは、最後の回（9月）を回し終わるまで null）
  plan.hitBonus = function (state) {
    const r = plan.rules(state, 'hits')[0];
    if (!r) return null;
    const { rounds } = Dopa.config.booking;
    const last = rounds[rounds.length - 1].key;
    const over = state.done.includes(last) || (!!state.booking && state.booking.round === last && state.booking.stage === 'spun');
    return { need: r.atLeast, value: r.value, now: state.hitCount, got: state.hitCount >= r.atLeast ? true : over ? false : null };
  };

  // 今年の司会の、本番の始めのくじ（決まり roll。なければ null）：{ won, value, mean }。value は当たり外れの分、mean は期待値（%ポイント）
  function rollOf(state) {
    const r = plan.rules(state, 'roll')[0];
    if (!r) return null;
    const won = streamOf('roll', state.seed, state.year).chance(r.prob);
    return { won, value: won ? r.hit : r.miss, mean: r.prob * r.hit + (1 - r.prob) * r.miss };
  }

  // 本番で番組全体に、世代の取りこぼしの係数を掛けたあとに足すもの（%ポイント。札の数がそのまま効く）の内訳：[{ kind, value, … }]（0 のものは入れない）。
  //   kind air（今年の空気に合う）・repeat（去年と同じ）・hits（○組以上。need は組の数）・roll（司会の当たり外れ。host は司会の短い名前）
  // forecast が true（本番の前の見込み）なら、roll は期待値（当たり外れを見込みから読めないように）
  plan.flatParts = function (state, forecast) {
    const ch = state.choices || {};
    const b = ch.theme ? plan.bonusFor(state, ch.theme) : { air: 0, repeat: 0 };
    const hits = plan.hitBonus(state);
    const roll = rollOf(state);
    return [
      { kind: 'air', value: b.air },
      { kind: 'repeat', value: b.repeat },
      hits && hits.got ? { kind: 'hits', value: hits.value, need: hits.need } : null,
      roll ? { kind: 'roll', value: forecast ? roll.mean : roll.value, host: plan.host(ch.host).short } : null,
    ].filter((x) => x && x.value);
  };

  plan.flat = (state, forecast) => plan.flatParts(state, forecast).reduce((a, x) => a + x.value, 0);

  // 出演交渉で合わせて hits 組が当たったときの、番組全体への上乗せの場合分け（目標に届く見込み。docs/api.md 12.11。T-729）：[{ p（確率）, value }]。
  // 当たり外れのある司会の年は2とおりで、今年がどちらかは読まない（rollOf のくじを引かない）
  plan.flatCases = function (state, hits) {
    const base = plan.flatParts(Object.assign({}, state, { hitCount: hits }), true).filter((x) => x.kind !== 'roll').reduce((a, x) => a + x.value, 0);
    const r = plan.rules(state, 'roll')[0];
    return r ? [{ p: r.prob, value: base + r.hit }, { p: 1 - r.prob, value: base + r.miss }] : [{ p: 1, value: base }];
  };

  // その演出（config.stage.options の1つ）の、今年払う代金（億円）
  plan.stagePrice = function (state, option) {
    return Dopa.money.round(option.cost * plan.times(state, 'stagePrice'));
  };

  // ---------------------------------------------------------------------------
  // 文（数は rules・need から埋める。config.plan の頭の注）
  // ---------------------------------------------------------------------------

  function priceText(times) {
    const t = cfg().texts;
    return times === 0.5 ? t.half : Dopa.calendar.fill(t.off, { n: Dopa.util.round((1 - times) * 10, 1) });
  }

  // 企画・司会（item）の文 key（big・text・note など）
  plan.textOf = function (item, key) {
    const vars = { need: item.need };
    for (const r of item.rules) for (const k of Object.keys(r)) if (typeof r[k] === 'number' && vars[k] === undefined) vars[k] = r[k];
    if (vars.prob !== undefined) {
      const odds = item.rules.find((r) => r.kind === 'odds' && r.tiers);
      const tier = odds ? Dopa.util.find(Dopa.config.booking.tiers, odds.tiers[0]) : null;
      vars.pct = Math.round((tier ? applyOdds(item.rules, tier, null, () => true).prob : vars.prob) * 100);
    }
    if (vars.miss !== undefined) vars.miss = -vars.miss;
    if (vars.times !== undefined) vars.price = priceText(vars.times);
    return Dopa.calendar.fill(item[key], vars);
  };

  // 企画会議を閉じたときの文の後ろに付ける、番組全体への上乗せ（「（今年の空気に合う +1）」。どちらもなければ ''）
  plan.bonusNote = function (state, themeId) {
    const t = Dopa.config.feedTexts;
    const b = plan.bonusFor(state, themeId);
    const list = ['air', 'repeat'].filter((k) => b[k]).map((k) => Dopa.calendar.fill(t.planBonus[k], { value: Math.abs(b[k]) }));
    return list.length ? Dopa.calendar.fill(t.planBonus.wrap, { list: list.join(t.listSeparator) }) : '';
  };

  // 年の始めの主な話の行（今年の空気と、裏番組の見出し）
  plan.yearText = function (state) {
    const a = plan.airView(state);
    return Dopa.calendar.fill(Dopa.config.feedTexts.yearAir, { air: a.label, rival: a.rival.label });
  };

  // 企画会議の画面（view の plan）の themes・hosts・odds の部分。draft は選んでいる途中のもの
  plan.themesView = function (state, draft) {
    return state.air.themes.map(plan.theme).map((t) => {
      const b = plan.bonusFor(state, t.id);
      return {
        id: t.id,
        name: t.name,
        big: plan.textOf(t, 'big'),
        text: plan.textOf(t, 'text'),
        note: plan.textOf(t, 'note'),
        picked: draft.theme === t.id,
        air: b.air,
        repeat: b.repeat,
        fitCount: plan.fitCount(state, t),
      };
    });
  };
  plan.oddsView = (draft) => oddsPanel(plan.theme(draft.theme));

  Dopa.plan = plan;
})(typeof globalThis !== 'undefined' ? globalThis : this);
