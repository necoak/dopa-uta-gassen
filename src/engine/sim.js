'use strict';
// 多数回の自動プレイ。Dopa.sim。
// `?sim`（ブラウザ）と `tools/sim.mjs`（Node）が同じこのコードを使う（docs/dev-plan.md 8節）。
//
// ドパ歌（Dopa.engine）の decide・playRun・many・stats（docs/api.md 9.5節。T-112）。
// テンプレートの見本のゲームの playOne と、policy なしの many・stats（見本の形）は、M2 の差し替えの回（T-201）で消した。

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const sim = {};

  // ===========================================================================
  // ドパ歌（docs/api.md 9.5節。T-112）
  //
  // decide(state, policy)：その state で policy の AI が選ぶ次の操作（actions(state) の1つ。actions が返したオブジェクトそのもの）。
  //   乱数を引かない純粋な関数。AI は view（Dopa.engine.view）に出ている数だけを見て、state の中を覗かない
  //   （操作が1つしかないときは view を作らずにそれを返す。year の advance、本番の perform など）。
  //   2つの AI の決め方は docs/api.md 9.5節の表のとおり。表と違うところ・表に書いていないところ（どれも view に数が出ていないため）：
  //     - 企画と司会の「だいたい何ポイント分か」は view に数がない。balanced は知識の人なので config.sim.balanced.themeWorth・config.plan.hosts の worth を読む（T-721）。
  //       popular は企画は並びの先頭、司会は出演料の高さで読む（大物ほど効く）
  //     - 演出の「効き目」も view に数がない（effect は文）ので、代金の高さで読む
  //     - balanced が契約するスポンサーは、config.sim.balanced.sponsors に決め打ち（T-707 で条件が縛りに替わっても変えない）
  //     - 代役の「残りが0以上」は、降板した歌手の出演料が戻る分（view に出ない）を入れずに、view の budget.left − 代役のギャラで見る
  //     - 打診の「届く世代の足りないところを埋める順」は、config.sim.balanced.offerWeights の頭の注の点（足りない世代ほど点が高い）
  //
  // 出演交渉（春の声がけ）の決め方（T-716。企画書16.8。docs/api.md 12.9。D-074 (b11)・D-075。T-722 で下の balanced の1だけ変えた）：開いたときのおすすめは見ず、
  // 行ごとに選ぶ歌手（bookingWant）を先に決めて、違う札だけを押して確定する。どちらも、選べる数の残る行の札の中から選ぶ。いつもの年のスロットの期待値は見ない
  // （段ごとの差が小さく、AI を賭けに合わせると I3 が測るもの＝世代を考えて組む得が濁る）。枠は行で決まる
  //   balanced：
  //     1. 点 ＝ 打診と同じ（Σ 世代 g の（reach[g] ÷（1 ＋ すでに選んだ歌手の reach[g] の合計））× offerWeights の重み）。1組選ぶたびに、選んだ歌手の
  //        reach を足して残りの全員の点を数え直し、払える歌手のうち点のいちばん高い人（同じなら人気の高い人）を次に選ぶ
  //        T-722（企画書16.9。docs/api.md 12.10）：今年の企画で数の変わった札は、点 ×（1 ＋ hitWeight × 変わった分（今年の 確率 × 上乗せ − いつもの年のその段の分））。
  //        変わらない札はいままでと同じ点。popular は企画を見ない
  //     2. 払える：予算の残り − 選んだ歌手とその歌手の全額（声がけ料＋残り）の合計 − まだ埋まらない出場の枠（perTeam × 2 − 選んだ数）を
  //        顔ぶれの残りのいちばん安い歌手たち（相場の安い順）で埋めた額 が、予備費（予算の合計 × reserve）以上
  //     3. 全部の行が埋まるか、払える歌手がいなくなったら止める。断られる目安（refuseLimit）は使わない（声がけは断られない）
  //   popular：選べる数の残る行の札のうち、人気の高い順に（払えるかは見ない）
  //   そのあと自分から約束を破らない：曲順の入れ替えは、声がけした歌手の位置を動かさない（balancedOrder）
  //
  // 打診（T-717。企画書16.8）：相手は決まっていない行の頼める札の歌手だけ。決め方は T-703 までのまま
  //
  // 引退を宣言した、声がけしていない歌手への打診（T-705。企画書16.5。docs/api.md 12.7 の案。T-703 の決め方に足すだけで、声がけの決め方は変えない）：
  //   balanced：ふつうの打診の前に見る。特別な上乗せの額 ＋ 大トリから動く声がけした歌手の調整費（view の displaces）を払い、残りの枠をほかの
  //     いちばん安い歌手で埋めても予備費が残る人がいれば、頼む（2人以上なら打診と同じ点の高い人）。無理な演出は使わない
  //   popular：人気の高い順に頼むなかで、その歌手なら相場どおりではなく特別な上乗せで頼む（予算を見ない）
  //   受けてもらえば大トリに入るので、そこの声がけした歌手は動く（しわ寄せ）。2つの AI が枠を動かすのはこのときだけで、曲順ではその並びのまま
  //   確定する（balancedOrder は、ラストステージの歌手の位置も動かさない）
  //
  // スポンサーの縛りの守り方（T-707。企画書16.6・16.7。docs/api.md 12.5・12.7。view の policy.binds を読む。T-703・T-705 の決め方に、縛りを守る分だけを足す）：
  //   (1) 声がけ会議で、指名の歌手をいちばん先に選ぶ。balanced は上の「払える」の決まりに収まるときだけ（収まらなければ呼ばない＝破る）、popular は必ず
  //   (2) 指名の歌手は、求められた枠の行の候補に必ずいるので、選べば枠も守れる（booking.candidates の K3）
  //   (3) 声がけ会議と打診で、選ぶと残りの席が、出演の要求の足りない組数の合計を下回る歌手は選ばない（降板した歌手も数える。打診で当てはまる歌手がもう
  //       いなければ、この決まりを外す）
  //   (4) 枠を求められた指名の歌手が大トリにいるとき、そこへ動かす引退宣言の歌手にはどの提示でも頼まない（ほかに頼める人がいるあいだ）
  //   (5) 声がけを取り消さず、曲順でも動かさない（balancedOrder のまま）
  // playRun({ seed, mode, policy })：1プレイを AI で更迭（か打ち切り）まで遊び、RunSummary を返す。年ごとの行（yearRow）は
  //   result の phase で（nextYear・toEnding の前に）作る。測るための読み取りなので state を読んでよい（AI の判断には使わない）
  // ===========================================================================

  function U() {
    return Dopa.engine;
  }

  function simCfg() {
    return Dopa.config.sim;
  }

  // actions の中から、type と引数が want と同じものを返す（なければ null）
  function findAction(actions, want) {
    const keys = Object.keys(want);
    for (const a of actions) {
      if (a.type !== want.type) continue;
      if (keys.every((k) => a[k] === want[k]) && Object.keys(a).length === keys.length) return a;
    }
    return null;
  }

  function weightOf(s, w) {
    return (s.popularity || 0) * (w.popularity || 0) + (s.skill || 0) * (w.skill || 0) + (s.buzz || 0) * (w.buzz || 0);
  }

  // いちばん強く届く世代の位置（同じなら若い世代）。式は Dopa.singers.mainGen の1か所（T-521）
  function mainGen(s) {
    return Dopa.singers.mainGen(s);
  }

  // 予備費の額（view の budget.total × config.sim.reserve）
  function reserveOf(v) {
    return v.budget.total * simCfg().reserve;
  }

  // 並べ替え（安定。同じなら元の並び）
  function sortBy(list, cmp) {
    return list
      .map((x, i) => ({ x, i }))
      .sort((a, b) => cmp(a.x, b.x) || a.i - b.i)
      .map((e) => e.x);
  }

  // ---- スポンサーの縛り（頭の注の守り方。view の policy.binds だけを見る） ----

  function nomineesOf(v) {
    return v.policy.binds.filter((b) => b.key === 'nominate');
  }

  // (3)：list（出る歌手。view の singers の要素）に x を足しても、残りの席 seats（x の分を除く）で出演の要求の足りない組数の合計を埋められるか
  function keepsDemands(v, list, x, seats) {
    let lack = 0;
    for (const b of v.policy.binds) {
      if (b.key === 'castCount') lack += Math.max(0, b.value - list.concat([x]).filter((s) => Dopa.binds.counts(b, s)).length);
    }
    return lack <= seats;
  }

  // ---- 場面ごと（どれも v は view、acts は actions(state)） ----

  function decidePlan(state, v, acts, policy, style) {
    const p = v.plan;
    const pickable = p.hosts.filter((h) => h.canPick);
    let host;
    if (policy === 'balanced') {
      const room = v.budget.left - reserveOf(v);
      const fits = pickable.filter((h) => h.cost <= room);
      const worth = (h) => Dopa.plan.host(h.id).worth;
      host = fits.length ? sortBy(fits, (a, b) => worth(b) - worth(a) || a.cost - b.cost)[0] : sortBy(pickable, (a, b) => a.cost - b.cost)[0];
    } else {
      host = sortBy(pickable, (a, b) => b.cost - a.cost)[0];
    }
    // 遊び方（T-722）：theme:<企画の id> はその企画が出た年に必ず選び、出ない年は空気に合うもの。planAir はいつも空気に合うもの（どちらもおすすめの企画と
    // 同じ選び方）。planRandom はくじ（シードと年から。本筋の乱数は引かない）
    // T-721（docs/api.md 12.10）：balanced は 空気 ＋ 去年と同じ ＋ その企画の themeWorth のいちばん大きい企画（同じなら並びの前）、popular は並びの先頭（企画を見ない人）
    const score = (t) => t.air + t.repeat + (simCfg().balanced.themeWorth[t.id] || 0);
    let theme = policy === 'balanced' ? sortBy(p.themes, (a, b) => score(b) - score(a))[0] : p.themes[0];
    if (style === PLAN_RANDOM) theme = Dopa.rng.create(Dopa.rng.toSeed([PLAN_RANDOM, state.seed, state.year].join(':'))).pick(p.themes);
    else if (style) theme = p.themes.find((t) => PLAN_THEME + t.id === style) || p.themes.find((t) => t.id === p.recommended.theme);
    if (!theme.picked) return findAction(acts, { type: 'pickTheme', theme: theme.id });
    if (host && !host.picked) return findAction(acts, { type: 'pickHost', host: host.id });
    return findAction(acts, { type: 'proceed' });
  }

  function decideSponsor(v, acts, policy) {
    const s = v.sponsor;
    const allowed = policy === 'balanced' ? simCfg().balanced.sponsors : null;
    const pool = s.options.filter((o) => !allowed || allowed.includes(o.id));
    const want = sortBy(pool, (a, b) => b.add - a.add)
      .slice(0, s.max)
      .map((o) => o.id);
    for (const o of s.options) {
      if (o.picked && !want.includes(o.id)) return findAction(acts, { type: 'toggleSponsor', sponsor: o.id });
    }
    for (const id of want) {
      const o = s.options.find((x) => x.id === id);
      if (!o.picked && o.canPick) return findAction(acts, { type: 'toggleSponsor', sponsor: id });
    }
    return findAction(acts, { type: 'proceed' });
  }

  function decideNews(v, acts) {
    if (v.news && v.news.canSearch) return findAction(acts, { type: 'searchSponsor' }) || findAction(acts, { type: 'proceed' });
    return findAction(acts, { type: 'proceed' });
  }

  // 届き方の埋まり具合の点（打診と声がけで同じ式）：Σ 世代 g の（reach[g] ÷（1 ＋ cover[g]））× offerWeights の重み
  function fillScore(s, cover) {
    let fill = 0;
    for (let g = 0; g < cover.length; g += 1) fill += s.reach[g] / (1 + cover[g]);
    return fill * weightOf(s, simCfg().balanced.offerWeights);
  }

  // 今年の企画で札の数が変わった分の、点の倍率（変わらなければ 1。頭の注の balanced の1）
  function ruleBoost(card) {
    const base = Dopa.util.find(Dopa.config.booking.tiers, card.tier);
    return Math.max(0, 1 + simCfg().balanced.hitWeight * (card.prob * card.value - base.prob * base.value));
  }

  // 出演交渉で AI が選ぶ歌手（{ <行のキー>: [singerId] }）。頭の注の決め方と、縛りの守り方の (1)(3)。選んでいる途中の picks は見ない
  function bookingWant(v, policy) {
    const balanced = policy === 'balanced';
    const byId = {};
    for (const s of v.singers) byId[s.id] = s;
    const want = {};
    for (const r of v.booking.rows) want[r.key] = [];
    const cards = v.booking.rows.flatMap((r) => r.cards.map((x) => ({ s: byId[x.singerId], cost: x.deposit + x.rest, row: r.key, take: r.take, boost: ruleBoost(x) })));
    const byPop = sortBy(cards, (a, b) => b.s.popularity - a.s.popularity);
    const need = Dopa.config.cast.perTeam * 2;
    const room = v.budget.left - reserveOf(v);
    const byFee = sortBy(v.singers, (a, b) => a.fee - b.fee);
    const cover = v.generations.map(() => 0);
    const chosen = [];
    let paid = 0;
    // x まで選んだとき、埋まらない出場の枠を、選んでいないいちばん安い歌手たちで埋めた額
    const cheapest = (x) => {
      let left = need - chosen.length - 1;
      let sum = 0;
      for (const s of byFee) {
        if (left <= 0) break;
        if (s === x.s || chosen.includes(s)) continue;
        sum += s.fee;
        left -= 1;
      }
      return sum;
    };
    const open = (x) => !chosen.includes(x.s) && want[x.row].length < x.take && (!balanced || paid + x.cost + cheapest(x) <= room + 1e-9);
    const take = (x) => {
      want[x.row].push(x.s.id);
      chosen.push(x.s);
      paid += x.cost;
      for (let g = 0; g < cover.length; g += 1) cover[g] += x.s.reach[g];
    };
    for (const b of nomineesOf(v)) {
      const x = cards.find((c) => c.s.id === b.singerId);
      if (x && open(x)) take(x);
    }
    for (;;) {
      const list = byPop.filter((x) => open(x) && keepsDemands(v, chosen, x.s, need - chosen.length - 1));
      if (!list.length) return want;
      take(balanced ? sortBy(list, (a, b) => fillScore(b.s, cover) * b.boost - fillScore(a.s, cover) * a.boost)[0] : list[0]);
    }
  }

  // 出演交渉の選び方だけを替えて測る「遊び方」（参考の行。企画書16.8「勝負の仕方を選ぶ」。docs/api.md 12.9。T-716）。ほかの決め方は policy のまま：
  //   recommended … おすすめのまま回す　段のキー（favorite・longshot など） … その列でまとめて選んで回す（pickTier。指名の歌手は残る）
  const RECOMMENDED = 'recommended';
  function decideStyled(state, acts, style) {
    const want = style === RECOMMENDED ? [] : Dopa.booking.pickTier(state, style);
    const same = want.every((x) => {
      const picks = Dopa.util.find(state.booking.rows, x.row).picks;
      return picks.length === x.picks.length && picks.every((id) => x.picks.includes(id));
    });
    return findAction(acts, same ? { type: 'proceed' } : { type: 'pickTier', tier: style });
  }

  // 出演交渉：決めた歌手と違う札だけを押して（外す札を先に）、確定する（回したあとは操作が proceed だけなので、ここに来ない）
  function decideBooking(v, acts, policy) {
    const want = bookingWant(v, policy);
    const cards = v.booking.rows.flatMap((r) => r.cards.map((x) => ({ id: x.singerId, picked: x.picked, on: want[r.key].includes(x.singerId) })));
    const x = cards.find((c) => c.picked && !c.on) || cards.find((c) => c.on && !c.picked);
    return findAction(acts, x ? { type: 'toggleCandidate', singerId: x.id } : { type: 'proceed' });
  }

  function decideOffer(v, acts, policy) {
    const o = v.offer;
    if (o.canProceed) return findAction(acts, { type: 'proceed' });
    const byId = {};
    for (const s of v.singers) byId[s.id] = s;
    // 打診できる札（T-717：決まっていない行の、断っていない歌手。保留はもう一度頼める）で、相場どおりの打診が actions にあるもの
    let cands = o.rows
      .flatMap((r) => r.cards)
      .filter((r) => r.state === 'free' || r.state === 'held')
      .map((r) => ({ row: r, s: byId[r.singerId], act: findAction(acts, { type: 'offer', singerId: r.singerId, fee: 'standard' }) }))
      .filter((c) => c.s && c.act);
    if (!cands.length) return acts[0];
    // T-707（縛りの守り方の (3)(4)）。当てはまる人が1人も残らなければ、その決まりを外す
    const narrow = (ok) => {
      const list = cands.filter(ok);
      if (list.length) cands = list;
    };
    const coming = v.singers.filter((s) => s.cast || s.dropped);
    narrow((x) => keepsDemands(v, coming, x.s, o.need - o.count - 1));
    const pushesNominee = (x) => !!x.row.displaces && nomineesOf(v).some((b) => b.slot && b.singerId === x.row.displaces.singerId);
    narrow((x) => !pushesNominee(x));
    // T-705：引退を宣言した歌手なら、特別な上乗せの打診（頭の注）
    const farewellAct = (x) => (pushesNominee(x) ? null : findAction(acts, { type: 'offer', singerId: x.row.singerId, fee: o.farewellFee.key }));
    if (policy !== 'balanced') {
      // 人気の高い順（同じなら view の並び）に、相場どおりで打診（予算を見ない）
      const top = sortBy(cands, (a, b) => b.s.popularity - a.s.popularity)[0];
      return farewellAct(top) || top.act;
    }
    const c = simCfg();
    const gens = v.generations.length;
    const cover = new Array(gens).fill(0);
    for (const s of v.singers) if (s.cast) for (let g = 0; g < gens; g += 1) cover[g] += s.reach[g];
    const remain = o.need - o.count;
    const room = v.budget.left - reserveOf(v);
    const scored = cands.map((x) => {
      const st = x.row.refusal.standard;
      return Object.assign({}, x, { amount: st.amount, p: st.p, score: fillScore(x.s, cover) });
    });
    // 予備費を残せる範囲：この歌手のあとの枠を、ほかのいちばん安い歌手の額で埋めても予備費が残る額まで
    let min1 = Infinity;
    let min2 = Infinity;
    for (const x of scored) {
      if (x.amount < min1) {
        min2 = min1;
        min1 = x.amount;
      } else if (x.amount < min2) min2 = x.amount;
    }
    // extra：その歌手に相場どおりより多く払う分（T-705 の特別な上乗せと調整費）
    const affordable = (x, extra) => {
      const minOther = x.amount === min1 ? (Number.isFinite(min2) ? min2 : 0) : min1;
      return x.amount + extra + (remain - 1) * minOther <= room + 1e-9;
    };
    const fits = scored.filter((x) => affordable(x, 0));
    const best = (list) => sortBy(list, (a, b) => b.score - a.score)[0];
    const last = scored.filter((x) => farewellAct(x) && affordable(x, x.row.refusal[o.farewellFee.key].amount - x.amount + (x.row.displaces ? x.row.displaces.cost : 0)));
    if (last.length) return farewellAct(best(last));
    const easy = fits.filter((x) => x.p <= c.refuseLimit);
    if (easy.length) return best(easy).act;
    if (fits.length) return best(fits).act;
    // 予算の中で選べなければ、いちばん安い歌手（同じなら点の高い順。予算を超えてよい）
    return sortBy(scored, (a, b) => a.amount - b.amount || b.score - a.score)[0].act;
  }

  // 演出の発注。何も選んでいないところから「代金の高い順に、（balanced は予備費を残した）残りに収まるものを足す」を続けたときの組（want）を
  // 先に数え、選ばれているもののうち want にないものを外し、want にあって選ばれていないものを足す（T-606：開いたときにおすすめが選ばれているので、
  // それを自分の選び方に合わせて外し・足す。決まる組は T-605 までと同じ。T-707：スポンサーに禁止された演出は数えない）。restAfter・canPick と同じ丸め（Dopa.money.round）で数える
  function stageWant(v, policy) {
    const st = v.stage;
    const round = Dopa.money.round;
    const reserve = policy === 'balanced' ? reserveOf(v) : 0;
    const left = v.budget.left;
    const chosen = [];
    for (;;) {
      const cost = round(chosen.reduce((a, id) => a + st.options.find((x) => x.id === id).cost, 0));
      const rest = round(left - cost);
      const open = st.options.filter((x) => !chosen.includes(x.id) && !x.banned && x.cost <= rest && x.cost <= rest - reserve + 1e-9);
      if (!open.length) break;
      chosen.push(sortBy(open, (a, b) => b.cost - a.cost)[0].id);
    }
    return chosen;
  }

  function decideStage(v, acts, policy) {
    const st = v.stage;
    const want = stageWant(v, policy);
    for (const x of st.options) {
      if (x.picked && !want.includes(x.id)) return findAction(acts, { type: 'toggleStage', stage: x.id });
    }
    for (const id of want) {
      const x = st.options.find((o) => o.id === id);
      if (!x.picked) return findAction(acts, { type: 'toggleStage', stage: id });
    }
    return findAction(acts, { type: 'proceed' });
  }

  function decideGuest(v, acts, policy) {
    const g = v.guest;
    const invite = g.canInvite && (policy !== 'balanced' || g.leftAfter >= reserveOf(v) - 1e-9);
    return (invite && findAction(acts, { type: 'inviteGuest' })) || findAction(acts, { type: 'passGuest' });
  }

  function decideCut(v, acts) {
    const c = v.cut;
    if (c.canProceed) return findAction(acts, { type: 'proceed' });
    return (c.options.length && findAction(acts, { type: 'cut', id: c.options[0].id })) || acts[0];
  }

  function decideAnnounce(v, acts, policy) {
    if (policy !== 'balanced') return findAction(acts, { type: 'proceed' });
    const w = simCfg().balanced.teamStrength;
    const byId = {};
    for (const s of v.singers) byId[s.id] = s;
    const str = (id) => (byId[id] ? weightOf(byId[id], w) : 0);
    const shu = v.announce.teams.shu;
    const gin = v.announce.teams.gin;
    const diff = shu.reduce((a, id) => a + str(id), 0) - gin.reduce((a, id) => a + str(id), 0);
    let best = null;
    for (const a of shu) {
      for (const b of gin) {
        const next = Math.abs(diff - 2 * (str(a) - str(b)));
        if (next < Math.abs(diff) - 1e-9 && (!best || next < best.next - 1e-9)) best = { a, b, next };
      }
    }
    if (best) return findAction(acts, { type: 'swapTeam', a: best.a, b: best.b }) || findAction(acts, { type: 'proceed' });
    return findAction(acts, { type: 'proceed' });
  }

  function decideTrouble(v, acts, policy) {
    const t = v.trouble;
    const byId = {};
    for (const s of v.singers) byId[s.id] = s;
    const cands = t.candidates.filter((c) => byId[c.singerId] && findAction(acts, { type: 'substitute', singerId: c.singerId }));
    if (!cands.length) return findAction(acts, { type: 'shrink' });
    if (policy !== 'balanced') {
      const top = sortBy(cands, (a, b) => byId[b.singerId].popularity - byId[a.singerId].popularity)[0];
      return findAction(acts, { type: 'substitute', singerId: top.singerId });
    }
    const out = byId[t.singerId];
    const ok = cands.filter((c) => v.budget.left - c.fee >= -1e-9);
    if (!ok.length || !out) return findAction(acts, { type: 'shrink' });
    const dist = (c) => byId[c.singerId].reach.reduce((a, r, g) => a + Math.abs(r - out.reach[g]), 0);
    const pick = sortBy(ok, (a, b) => dist(a) - dist(b) || a.fee - b.fee)[0];
    return findAction(acts, { type: 'substitute', singerId: pick.singerId });
  }

  // balanced の曲順：組が交互（残りの多い組から。同じなら直前と違う組、最初は点の低い歌手のいる組）、
  // 組の中では点（config.sim.balanced.orderKey）の低い順で、直前の歌手といちばん強く届く世代が同じでない人を先に。
  // 声がけした歌手（view の booked）はいまの位置（枠の位置）のまま動かさず、ほかの歌手だけを空いた位置に前から置く（T-703。docs/api.md 12.7。
  // 「直前」は声がけした歌手も入れた1つ前の位置）
  function balancedOrder(v) {
    const w = simCfg().balanced.orderKey;
    const byId = {};
    for (const s of v.singers) byId[s.id] = s;
    const slots = v.order.slots;
    const keyOf = (id) => (byId[id] ? weightOf(byId[id], w) : 0);
    const teams = {};
    const booked = (id) => !!(byId[id] && (byId[id].booked || byId[id].lastStage)); // T-705：ラストステージの歌手（大トリ）も動かさない
    for (const x of slots) if (!booked(x.singerId)) (teams[x.team] = teams[x.team] || []).push(x.singerId);
    const teamKeys = Object.keys(teams);
    for (const k of teamKeys) teams[k] = sortBy(teams[k], (a, b) => keyOf(a) - keyOf(b));
    const out = [];
    let lastTeam = null;
    let lastGen = null;
    while (out.length < slots.length) {
      const here = slots[out.length];
      if (booked(here.singerId)) {
        out.push(here.singerId);
        lastTeam = here.team;
        lastGen = mainGen(byId[here.singerId]);
        continue;
      }
      let pick = null;
      for (const k of teamKeys) {
        if (!teams[k].length) continue;
        if (pick === null) {
          pick = k;
          continue;
        }
        if (teams[k].length > teams[pick].length) pick = k;
        else if (teams[k].length === teams[pick].length) {
          if (lastTeam !== null) {
            if (pick === lastTeam) pick = k;
          } else if (keyOf(teams[k][0]) < keyOf(teams[pick][0])) pick = k;
        }
      }
      const list = teams[pick];
      let i = list.findIndex((id) => !byId[id] || mainGen(byId[id]) !== lastGen);
      if (i < 0) i = 0;
      const id = list.splice(i, 1)[0];
      out.push(id);
      lastTeam = pick;
      lastGen = byId[id] ? mainGen(byId[id]) : null;
    }
    return out;
  }

  function decideOrder(v, acts, policy) {
    if (policy !== 'balanced') return findAction(acts, { type: 'proceed' });
    const want = balancedOrder(v);
    const now = v.order.slots.map((x) => x.singerId);
    for (let i = 0; i < now.length; i += 1) {
      if (now[i] === want[i]) continue;
      const j = now.indexOf(want[i]);
      if (j > i) return findAction(acts, { type: 'swap', a: i, b: j }) || findAction(acts, { type: 'proceed' });
      break;
    }
    return findAction(acts, { type: 'proceed' });
  }

  function decideResult(acts) {
    // 勇退はしない（I4 は続投できる割合を測るため。docs/api.md 9.5節）
    return findAction(acts, { type: 'nextYear' }) || findAction(acts, { type: 'toEnding' }) || acts.find((a) => a.type !== 'retire') || acts[0];
  }

  sim.policies = ['balanced', 'popular'];

  // 「主ボタンだけの人」（T-708）：どの画面でも actions の先頭を選ぶ。先頭は、開いたときのおすすめのまま決めて先へ・打診はおまかせ・曲順と組み分けは
  // エンジンの最初の並び・急な話は断る・降板は代役なし・ケチ進行は失うものの小さい順
  const MAIN_BUTTON = 'mainButton';

  // 企画の選び方だけを替えて測る遊び方（T-722。docs/api.md 12.10。decidePlan の注）：theme:<企画の id>・planAir・planRandom
  const PLAN_THEME = 'theme:';
  const PLAN_AIR = 'planAir';
  const PLAN_RANDOM = 'planRandom';
  sim.planStyles = Dopa.config.plan.themes.map((t) => PLAN_THEME + t.id).concat([PLAN_AIR, PLAN_RANDOM]);

  // 参考の行で測る遊び方。mainButton のほかは、出演交渉だけ（decideStyled）か企画だけ（planStyles）を替え、ほかは balanced の決め方のまま。
  // 決め打ちの9通り（theme:）は時間がかかるので、tools/sim.mjs --plans だけが測る
  sim.styles = [MAIN_BUTTON, RECOMMENDED, 'favorite', 'longshot', PLAN_AIR, PLAN_RANDOM];

  // style：遊び方（sim.styles。省けば policy の決め方）
  sim.decide = function (state, policy, style) {
    const E = U();
    const acts = E.actions(state);
    if (!acts.length) return null;
    if (acts.length === 1) return acts[0];
    const phase = state.phase;
    if (phase === 'result') return decideResult(acts);
    if (style === MAIN_BUTTON) return acts[0];
    const v = E.view(state);
    let a = null;
    if (phase === 'plan') a = decidePlan(state, v, acts, policy, sim.planStyles.includes(style) ? style : null);
    else if (phase === 'sponsor') a = decideSponsor(v, acts, policy);
    else if (phase === 'news') a = decideNews(v, acts);
    else if (phase === 'booking') a = style && !sim.planStyles.includes(style) ? decideStyled(state, acts, style) : decideBooking(v, acts, policy);
    else if (phase === 'offer') a = decideOffer(v, acts, policy);
    else if (phase === 'stage') a = decideStage(v, acts, policy);
    else if (phase === 'guest') a = decideGuest(v, acts, policy);
    else if (phase === 'cut') a = decideCut(v, acts);
    else if (phase === 'announce') a = decideAnnounce(v, acts, policy);
    else if (phase === 'trouble') a = decideTrouble(v, acts, policy);
    else if (phase === 'order') a = decideOrder(v, acts, policy);
    // 見つからないとき（ないはず）は、いちばん先へ進む操作
    return a || acts[0];
  };

  // 年ごとの行（docs/api.md 9.5節の yearRow）。result の phase で、nextYear・toEnding の前に作る
  function yearRow(state, track) {
    const m = Dopa.money;
    const j = state.judged;
    const h = state.happened;
    const parts = Dopa.plan.flatParts(state);
    const flat = (kind) => parts.filter((x) => x.kind === kind).reduce((a, x) => a + x.value, 0);
    return {
      year: state.year,
      dropout: (state.dropoutYears || []).includes(state.year),
      decidedAtLast: !!j.decidedAtLast,
      avgRating: j.avgRating,
      target: j.target,
      met: !!j.met,
      rivalTop: j.rivalTop,
      rivalDiff: j.rivalDiff,
      rank: j.rank,
      seconds: U().yearSeconds(state),
      cut: (state.cutTimes || 0) > 0,
      cutCount: state.cutTimes || 0,
      borrowed: (state.borrow || 0) > 0,
      budgetTotal: m.total(state.money),
      leftAtStage: track.leftAtStage,
      stageAll: track.stageAll, // T-721：その年に演出を全部買う額（企画の決まりを入れた代金の合計。I7）
      leftAtEnd: m.left(state.money),
      offers: state.counts.spins.offer,
      declines: state.offers.declined.length,
      boom: !!h.boom,
      scandal: !!h.scandal,
      guestOffered: !!h.guest,
      guestInvited: track.guestInvited,
      heavyTroubles: h.heavy || 0,
      // T-151（D-042）：その年の result の canRetire（2つの AI は勇退しないので、選べた年も nextYear で続ける）
      canRetire: !!j.canRetire,
      // T-602（D-066。15.1）：その年の顔ぶれ（年の始めの人数。引退とデビューは nextYear なので、result の phase でも年の始めと同じ）と
      // ジャンルごとの人数（config.genres の並び）、降板のたびの代役の候補の人数（trouble.candidates）、
      // ケチ進行を開いたときに「安い歌手に替える」（cutOptions の kind singer）が出せた回数と開いた回数。どれも読むだけ（乱数を引かない）
      rosterSize: state.singers.length,
      rosterGenres: Dopa.config.genres.map((g) => state.singers.filter((s) => s.genre === g.key).length),
      // T-617（企画書15.2a）：年の始めの顔ぶれに残っている名物歌手（state の singer.star が null でない）の人数。読むだけ
      rosterStars: state.singers.filter((s) => s.star).length,
      subCandidates: track.subCandidates.slice(),
      cutOpened: track.cutOpened,
      cutSingerOffered: track.cutSingerOffered,
      // T-703（docs/api.md 12.7）：声がけ会議で声をかけた組の数（0〜6）と、それがおすすめ（booking.recommend）と全部同じ枠・同じ歌手だったか
      booked: track.booked,
      bookedAsRecommended: track.bookedAsRecommended,
      // T-716（docs/api.md 12.9）：出演交渉で回した組・当たった組の数と、当たりの上乗せの合計（%ポイント）。hitsPlayed・hitBoostPlayed は、そのうち本番で歌った分
      spun: track.spun,
      hits: track.hits,
      hitBoost: track.hitBoost,
      hitsPlayed: track.hitsPlayed,
      hitBoostPlayed: track.hitBoostPlayed,
      // T-704（docs/api.md 12.3・12.7）：約束を破った数（曲順で枠を動かした組・打診で外した組。2つの AI は自分から破らないので 0 のはず）と、
      // 急上昇の回数（そのうち声がけ済みの歌手、声がけしていない歌手で打診の前に起きた分）
      bookingsMoved: track.bookingsMoved,
      bookingsReleased: track.bookingsReleased,
      surges: track.surges,
      surgesBooked: track.surgesBooked,
      surgesToInvite: track.surgesToInvite,
      // T-705（docs/api.md 12.4・12.7）：引退を宣言した歌手の数（そのうち声がけ済み・声がけ済みで来なかった人）、
      // 本番でラストステージになった歌手の数（声がけした人・打診で呼んだ人）
      retires: track.retires,
      retiresBooked: track.retiresBooked,
      retiresAway: track.retiresAway,
      lastStagesBooked: track.lastStagesBooked,
      lastStagesInvited: track.lastStagesInvited,
      // T-706（docs/api.md 12.4 (x1)・12.7）：活動自粛になった歌手の数（打診の前・打診のあと。あとの分は dropout・heavyTroubles にも入る）
      suspendedBefore: track.suspendedBefore,
      suspendedAfter: track.suspendedAfter,
      // T-707（docs/api.md 12.5・12.7）：縛りを破って降りられたスポンサーの数（0〜2）
      sponsorsBroken: track.sponsorsBroken,
      // T-722（docs/api.md 12.10）：今年の空気・企画・司会（ケチ進行で局アナに替えたら局アナ）と、番組全体への上乗せ（%ポイント。なければ 0）：
      // 空気に合う・去年と同じ・○組以上当たり・司会の当たり外れ。rival は目玉の裏番組の局（静かな年は null）
      air: state.air.key,
      theme: state.choices.theme,
      host: state.choices.host,
      themeAir: flat('air'),
      themeRepeat: flat('repeat'),
      hitsBonus: flat('hits'),
      hostRoll: flat('roll'),
      rival: Dopa.plan.rivalOf(state).key,
    };
  }

  // 年ごとに数え直すもの（yearRow の材料のうち、イベントから数えるもの）
  function newTrack() {
    return {
      leftAtStage: null, stageAll: null, guestInvited: false, subCandidates: [], cutOpened: 0, cutSingerOffered: 0, booked: 0, bookedAsRecommended: false,
      spun: 0, hits: 0, hitBoost: 0, hitsPlayed: 0, hitBoostPlayed: 0,
      bookingsMoved: 0, bookingsReleased: 0, surges: 0, surgesBooked: 0, surgesToInvite: 0,
      retires: 0, retiresBooked: 0, retiresAway: 0, lastStagesBooked: 0, lastStagesInvited: 0,
      suspendedBefore: 0, suspendedAfter: 0, sponsorsBroken: 0,
    };
  }

  // options: { seed, mode, policy, style }（style は遊び方。省けば policy の決め方。sim.decide）
  sim.playRun = function (options) {
    const E = U();
    const c = simCfg();
    const policy = options.policy;
    const mode = options.mode || 'normal';
    let state = E.create({ seed: options.seed, mode });
    const yearRows = [];
    let ended = null;
    let track = newTrack();
    let steps = 0;
    while (!ended) {
      if (state.phase === 'ending') {
        ended = state.ending && state.ending.reason === 'retired' ? 'retired' : 'fired';
        break;
      }
      if (state.phase === 'result') {
        yearRows.push(yearRow(state, track));
        track = newTrack();
        steps = 0;
        const fired = state.judged && state.judged.verdict === 'fired';
        if (!fired && state.year >= c.yearCap) {
          ended = 'cap';
          break;
        }
      }
      if (steps >= c.yearStepCap) {
        ended = 'cap';
        break;
      }
      const action = sim.decide(state, policy, options.style);
      if (!action) {
        ended = 'cap';
        break;
      }
      const res = E.apply(state, action);
      steps += 1;
      for (const ev of res.events) {
        if (ev.type === 'eventOpened' && ev.key === 'stage') {
          track.leftAtStage = Dopa.money.left(res.state.money);
          track.stageAll = Dopa.money.stageCost(res.state, Dopa.config.stage.options.map((o) => o.id));
        }
        else if (ev.type === 'eventOpened' && ev.key === 'trouble') track.subCandidates.push(Dopa.trouble.candidates(res.state).length);
        else if (ev.type === 'eventOpened' && ev.key === 'cut') {
          track.cutOpened += 1;
          if (Dopa.money.cutOptions(res.state).some((o) => o.kind === 'singer')) track.cutSingerOffered += 1;
        }
        else if (ev.type === 'guestDecided' && ev.invited) track.guestInvited = true;
        else if (ev.type === 'bookingClosed') {
          const rec = Dopa.booking.recommendedSlots(state);
          track.booked = ev.picks.length;
          track.bookedAsRecommended = ev.picks.length === Object.keys(rec).length && ev.picks.every((p) => rec[p.slot] === p.singerId);
        }
        else if (ev.type === 'bookingSpun') {
          track.spun = ev.spins.length;
          track.hits = ev.count;
          track.hitBoost = ev.total;
        }
        else if (ev.type === 'bookingMoved') track.bookingsMoved += ev.moves.length;
        else if (ev.type === 'bookingReleased') track.bookingsReleased += 1;
        else if (ev.type === 'sponsorBroken') track.sponsorsBroken += 1;
        else if (ev.type === 'surged') {
          track.surges += 1;
          if (ev.booked) track.surgesBooked += 1;
          else if (!res.state.done.includes('offer')) track.surgesToInvite += 1;
        }
        else if (ev.type === 'retireAnnounced') {
          track.retires += 1;
          if (ev.booked) track.retiresBooked += 1;
          if (ev.away) track.retiresAway += 1;
        }
        else if (ev.type === 'suspended') track[ev.before ? 'suspendedBefore' : 'suspendedAfter'] += 1;
        else if (ev.type === 'performed') {
          if (ev.lastStage) track[Dopa.booking.isBooked(res.state, ev.singerId) ? 'lastStagesBooked' : 'lastStagesInvited'] += 1;
          if (ev.hit) {
            track.hitsPlayed += 1;
            track.hitBoostPlayed += ev.hitBoost;
          }
        }
        else if (ev.type === 'rejected') ended = 'cap';
      }
      state = res.state;
    }
    return { seed: options.seed, mode, policy, years: yearRows.length, ended, yearRows };
  };

  const utaMany = function (options) {
    const rows = [];
    const from = options.seedFrom || 1;
    for (let i = 0; i < options.n; i += 1) rows.push(sim.playRun({ seed: from + i, mode: options.mode, policy: options.policy, style: options.style }));
    return rows;
  };

  // RunSummary の配列から（docs/api.md 9.5節）。率の分母は、年の率は年の数、プレイの率はプレイの数、declineRate は打診の回数
  const utaStats = function (rows) {
    const c = simCfg();
    const n = rows.length;
    const ranks = Dopa.config.finalRanks.map((r) => r.key);
    const rankCount = {};
    for (const k of ranks) rankCount[k] = 0;
    const t = { years: 0, dropout: 0, decided: 0, rating: 0, firstRating: 0, firstCount: 0, cut: 0, rich: 0, borrow: 0, met: 0, rivalWin: 0 };
    const u = { boom: 0, scandal: 0, guest: 0, guestInvited: 0, offers: 0, declines: 0, seconds: 0, leftAtStage: 0, leftCount: 0, heavy: 0 };
    // 他局トップの平均（yearRow.rivalTop）の年ごとのばらつき（T-117。D-026 で他局の強さが年ごとに変わる）
    const rv = { sum: 0, sq: 0, min: Infinity, max: -Infinity };
    let secondsMax = 0;
    let survive = 0;
    let unfinished = 0;
    // 勇退を選べる年（yearRow.canRetire）の数と、それが1回でもあったプレイの数（T-151。D-042）
    let retireYears = 0;
    let retireRuns = 0;
    // 顔ぶれ（T-602。15.1）：年の始めの人数の合計・最小・最大とジャンルごとの合計、代役の候補（降板の回数・0人・3人に満たない）、
    // ケチ進行（開いた回数・安い歌手に替えるが出せた回数）
    const genreN = Dopa.config.genres.length;
    const ro = { sum: 0, min: Infinity, max: -Infinity, genres: new Array(genreN).fill(0) };
    const sc = { troubles: 0, zero: 0, short: 0, cutOpened: 0, cutSinger: 0 };
    const subWant = Dopa.config.trouble.substitute.candidates;
    // 声がけ（T-703）：声をかけた組の数の合計と、1年目の声がけがおすすめと同じだったプレイの数
    const bk = { sum: 0, firstSame: 0 };
    // 出演交渉のスロット（T-716）：回した組・当たった組の数、上乗せの合計、そのうち本番で歌った分
    const ht = { spun: 0, hits: 0, boost: 0, played: 0, playedBoost: 0 };
    // 約束と急上昇（T-704）：枠を動かした年・外した年の数、急上昇の回数の合計とそのうち声がけ済みの歌手、打診の前に声がけしていない歌手に起きた年の数
    const pr = { moved: 0, released: 0, surges: 0, surgesBooked: 0, invite: 0 };
    // 引退宣言（T-705）：宣言のあった年、ラストステージになった年（声がけした歌手・打診で呼んだ歌手）の数と、宣言・声がけ済み・来なかった人の数の合計
    const fw = { years: 0, last: 0, lastBooked: 0, lastInvited: 0, booked: 0, away: 0, free: 0, invited: 0 };
    // 活動自粛（T-706）：あった年（どちらか・打診の前・打診のあと）の数
    const sp = { years: 0, before: 0, after: 0 };
    // スポンサーの縛り（T-707）：破って降りられた年の数
    let brokenYears = 0;
    let yearsSum = 0;
    for (const r of rows) {
      yearsSum += r.years;
      if (r.years >= c.surviveYears) survive += 1;
      if (r.ended === 'cap') unfinished += 1;
      if (r.yearRows.some((y) => y.canRetire)) retireRuns += 1;
      for (const y of r.yearRows) {
        if (y.canRetire) retireYears += 1;
        t.years += 1;
        if (y.dropout) t.dropout += 1;
        if (y.decidedAtLast) t.decided += 1;
        t.rating += y.avgRating;
        if (y.year === 1) {
          t.firstRating += y.avgRating;
          t.firstCount += 1;
        }
        if (y.cut) t.cut += 1;
        if (y.leftAtStage !== null && y.leftAtStage >= y.stageAll - 1e-9) t.rich += 1; // 予算が潤沢な年：演出の発注を開いたときの残りで、演出を全部買える（その年の代金で。T-721）
        if (y.leftAtStage !== null) {
          u.leftAtStage += y.leftAtStage;
          u.leftCount += 1;
        }
        if (y.borrowed) t.borrow += 1;
        if (y.met) t.met += 1;
        if (y.rivalDiff > 0) t.rivalWin += 1;
        rv.sum += y.rivalTop;
        rv.sq += y.rivalTop * y.rivalTop;
        if (y.rivalTop < rv.min) rv.min = y.rivalTop;
        if (y.rivalTop > rv.max) rv.max = y.rivalTop;
        if (rankCount[y.rank] !== undefined) rankCount[y.rank] += 1;
        if (y.boom) u.boom += 1;
        if (y.scandal) u.scandal += 1;
        if (y.guestOffered) u.guest += 1;
        if (y.guestInvited) u.guestInvited += 1;
        u.offers += y.offers;
        u.declines += y.declines;
        u.seconds += y.seconds;
        u.heavy += y.heavyTroubles;
        if (y.seconds > secondsMax) secondsMax = y.seconds;
        if (Number.isFinite(y.rosterSize)) {
          ro.sum += y.rosterSize;
          if (y.rosterSize < ro.min) ro.min = y.rosterSize;
          if (y.rosterSize > ro.max) ro.max = y.rosterSize;
        }
        if (y.rosterGenres) y.rosterGenres.forEach((k, i) => (ro.genres[i] += k));
        for (const k of y.subCandidates || []) {
          sc.troubles += 1;
          if (k === 0) sc.zero += 1;
          if (k < subWant) sc.short += 1;
        }
        bk.sum += y.booked || 0;
        if (y.year === 1 && y.bookedAsRecommended) bk.firstSame += 1;
        ht.spun += y.spun || 0;
        ht.hits += y.hits || 0;
        ht.boost += y.hitBoost || 0;
        ht.played += y.hitsPlayed || 0;
        ht.playedBoost += y.hitBoostPlayed || 0;
        if (y.bookingsMoved) pr.moved += 1;
        if (y.bookingsReleased) pr.released += 1;
        pr.surges += y.surges || 0;
        pr.surgesBooked += y.surgesBooked || 0;
        if (y.surgesToInvite) pr.invite += 1;
        if (y.retires) fw.years += 1;
        if (y.lastStagesBooked || y.lastStagesInvited) fw.last += 1;
        if (y.lastStagesBooked) fw.lastBooked += 1;
        if (y.lastStagesInvited) fw.lastInvited += 1;
        fw.booked += y.retiresBooked || 0;
        fw.away += y.retiresAway || 0;
        fw.free += (y.retires || 0) - (y.retiresBooked || 0);
        fw.invited += y.lastStagesInvited || 0;
        if (y.suspendedBefore || y.suspendedAfter) sp.years += 1;
        if (y.suspendedBefore) sp.before += 1;
        if (y.suspendedAfter) sp.after += 1;
        if (y.sponsorsBroken) brokenYears += 1;
        sc.cutOpened += y.cutOpened || 0;
        sc.cutSinger += y.cutSingerOffered || 0;
      }
    }
    const per = (x, d) => (d ? x / d : 0);
    const rankDist = {};
    for (const k of ranks) rankDist[k] = per(rankCount[k], t.years);
    const rivalTopMean = per(rv.sum, t.years);
    return {
      n,
      years: t.years,
      dropoutYearRate: per(t.dropout, t.years),
      decidedAtLastRate: per(t.decided, t.years),
      avgRatingMean: per(t.rating, t.years),
      survive5Rate: per(survive, n),
      yearSecondsMax: secondsMax,
      unfinished,
      // 予算まわり（D-025。T-117 から不変条件 I6・I7。balanced の行で測る。tools/sim.mjs）
      cutYearRate: per(t.cut, t.years),
      richYearRate: per(t.rich, t.years),
      // 参考（不変条件ではない。前借りは目安 5% 以下＝D-025）
      borrowYearRate: per(t.borrow, t.years),
      metRate: per(t.met, t.years),
      rivalWinRate: per(t.rivalWin, t.years),
      rankDist,
      boomYearRate: per(u.boom, t.years),
      scandalYearRate: per(u.scandal, t.years),
      guestYearRate: per(u.guest, t.years),
      declineRate: per(u.declines, u.offers),
      // 参考（docs/api.md 9.5節の stats に足したもの。T-112）
      yearsMean: per(yearsSum, n),
      firstYearRatingMean: per(t.firstRating, t.firstCount),
      yearSecondsMean: per(u.seconds, t.years),
      guestInviteRate: per(u.guestInvited, t.years),
      leftAtStageMean: per(u.leftAtStage, u.leftCount),
      heavyPerYear: per(u.heavy, t.years),
      // 参考（T-117。D-026）：他局トップの平均（yearRow.rivalTop）の、すべての年の平均・標準偏差（母標準偏差）・最小・最大。
      // 年 Y の他局はシードと年だけで決まるので、標準偏差は「年ごと（とシードごと）の他局の強さのばらつき」。年がなければ 0
      rivalTopMean,
      rivalTopSd: t.years ? Math.sqrt(Math.max(0, per(rv.sq, t.years) - rivalTopMean * rivalTopMean)) : 0,
      rivalTopMin: t.years ? rv.min : 0,
      rivalTopMax: t.years ? rv.max : 0,
      // 参考（T-151。D-042）：勇退を選べる年 ÷ すべての年、勇退を選べる年が1回でもあったプレイ ÷ プレイの数。
      // 2つの AI は勇退しないので、retireRunRate は「最初に選べた年に勇退する人なら、勇退で終わる割合」と読む。不変条件にしない
      retireYearRate: per(retireYears, t.years),
      retireRunRate: per(retireRuns, n),
      // 参考（T-602。D-066。15.1）：年の始めの顔ぶれの人数（すべての年の平均・最小・最大）と、ジャンルごとの人数の平均（config.genres の並び）。
      // 代役の候補が0人の降板・substitute.candidates 人に満たない降板の割合（分母は降板の回数）。ケチ進行を開いたときに
      // 「安い歌手に替える」が出せた割合（分母は開いた回数）。年がなければ 0。不変条件にしない
      rosterSizeMean: per(ro.sum, t.years),
      rosterSizeMin: t.years ? ro.min : 0,
      rosterSizeMax: t.years ? ro.max : 0,
      rosterGenreMean: ro.genres.map((x) => per(x, t.years)),
      subZeroRate: per(sc.zero, sc.troubles),
      subShortRate: per(sc.short, sc.troubles),
      cutSingerRate: per(sc.cutSinger, sc.cutOpened),
      // 参考（T-703。docs/api.md 12.7）：声がけした枠の数（1年あたり。0〜6）、1年目の声がけがおすすめと全部同じだったプレイの割合
      // （分母は1年目の年の数）。不変条件にしない
      bookedMean: per(bk.sum, t.years),
      bookedSameFirstRate: per(bk.firstSame, t.firstCount),
      // 参考（T-716。docs/api.md 12.9）：1年に当たった組の数（回した組のうち何割か）と上乗せの合計（%ポイント）、そのうち本番で歌った分
      // （活動自粛・来ない引退・降板で消えた分を引いたもの）。不変条件にしない
      hitsMean: per(ht.hits, t.years),
      hitRate: per(ht.hits, ht.spun),
      hitBoostMean: per(ht.boost, t.years),
      hitsPlayedMean: per(ht.played, t.years),
      hitBoostPlayedMean: per(ht.playedBoost, t.years),
      // 参考（T-704。docs/api.md 12.3・12.7）：声がけした歌手の枠を動かした年・声がけを外した年の割合、急上昇の回数（1年あたり）、
      // 急上昇した歌手が声がけ済みだった割合（分母は急上昇の回数）、打診の前に声がけしていない歌手が急上昇した年の割合。不変条件にしない
      movedYearRate: per(pr.moved, t.years),
      releasedYearRate: per(pr.released, t.years),
      surgeMean: per(pr.surges, t.years),
      surgeBookedRate: per(pr.surgesBooked, pr.surges),
      surgeInviteYearRate: per(pr.invite, t.years),
      // 参考（T-705。docs/api.md 12.4・12.7）：引退宣言のある年（目安 30〜40%。企画書16.7）、ラストステージになった年（どちらか・声がけした歌手・打診で
      // 呼んだ歌手）、声がけ済みで宣言した歌手のうち来なかった割合、声がけなしで宣言した歌手のうちラストステージになった割合。不変条件にしない
      retireAnnounceYearRate: per(fw.years, t.years),
      lastStageYearRate: per(fw.last, t.years),
      lastStageBookedYearRate: per(fw.lastBooked, t.years),
      lastStageInvitedYearRate: per(fw.lastInvited, t.years),
      retireAwayRate: per(fw.away, fw.booked),
      retireInviteRate: per(fw.invited, fw.free),
      // 参考（T-706。docs/api.md 12.4 (x1)・12.7）：活動自粛のあった年（どちらか・打診の前・打診のあと）。打診のあとの年は降板の年（dropoutYearRate）にも
      // 入る（D-074 (b10)）。不変条件にしない
      suspendYearRate: per(sp.years, t.years),
      suspendBeforeYearRate: per(sp.before, t.years),
      suspendAfterYearRate: per(sp.after, t.years),
      // 参考（T-707。docs/api.md 12.5・12.7）：スポンサーの縛りを破って降りられた年（balanced の目安 5% 以下）。不変条件にしない
      brokenYearRate: per(brokenYears, t.years),
    };
  };

  // n 人分。options: { n, mode, policy, seedFrom, style }（シードは seedFrom から順に。seedFrom を省くと 1）
  sim.many = utaMany;

  // RunSummary の配列 → 数（docs/api.md 9.5節）。行がなければ率はどれも 0
  sim.stats = utaStats;

  Dopa.sim = sim;
})(typeof globalThis !== 'undefined' ? globalThis : this);
