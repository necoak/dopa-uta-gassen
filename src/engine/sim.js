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
  //     - 司会の「視聴率に効く」と演出の「効き目」は view に数がない（memo・effect は文）ので、ギャラ・代金の高さで読む（大物ほど効く）
  //     - スポンサーの「条件を満たせそう」は view に文でしか出ないので、config.sim.balanced.sponsors に決め打ち
  //     - 代役の「残りが0以上」は、降板した歌手の出演料が戻る分（view に出ない）を入れずに、view の budget.left − 代役のギャラで見る
  //     - 打診の「届く世代の足りないところを埋める順」は、config.sim.balanced.offerWeights の頭の注の点（足りない世代ほど点が高い）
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

  // ---- 場面ごと（どれも v は view、acts は actions(state)） ----

  function decidePlan(v, acts, policy) {
    const p = v.plan;
    const themeId = policy === 'balanced' ? simCfg().balanced.theme : p.themes[0].id;
    const pickable = p.hosts.filter((h) => h.canPick);
    let host;
    if (policy === 'balanced') {
      const room = v.budget.left - reserveOf(v);
      const fits = pickable.filter((h) => h.cost <= room);
      host = fits.length ? sortBy(fits, (a, b) => b.cost - a.cost)[0] : sortBy(pickable, (a, b) => a.cost - b.cost)[0];
    } else {
      host = sortBy(pickable, (a, b) => b.cost - a.cost)[0];
    }
    const theme = p.themes.find((t) => t.id === themeId) || p.themes[0];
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

  function decideOffer(v, acts, policy) {
    const o = v.offer;
    if (o.canProceed) return findAction(acts, { type: 'proceed' });
    const byId = {};
    for (const s of v.singers) byId[s.id] = s;
    // 打診できる行（出場が決まっていない・断っていない。保留はもう一度頼める）で、相場どおりの打診が actions にあるもの
    const cands = o.rows
      .filter((r) => r.state === 'free' || r.state === 'held')
      .map((r) => ({ row: r, s: byId[r.singerId], act: findAction(acts, { type: 'offer', singerId: r.singerId, fee: 'standard' }) }))
      .filter((c) => c.s && c.act);
    if (!cands.length) return acts[0];
    if (policy !== 'balanced') {
      // 人気の高い順（同じなら view の並び）に、相場どおりで打診（予算を見ない）
      return sortBy(cands, (a, b) => b.s.popularity - a.s.popularity)[0].act;
    }
    const c = simCfg();
    const gens = v.generations.length;
    const cover = new Array(gens).fill(0);
    for (const s of v.singers) if (s.cast) for (let g = 0; g < gens; g += 1) cover[g] += s.reach[g];
    const remain = o.need - o.count;
    const room = v.budget.left - reserveOf(v);
    const scored = cands.map((x) => {
      let fill = 0;
      for (let g = 0; g < gens; g += 1) fill += x.s.reach[g] / (1 + cover[g]);
      const st = x.row.refusal.standard;
      return Object.assign({}, x, { amount: st.amount, p: st.p, score: fill * weightOf(x.s, c.balanced.offerWeights) });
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
    const fits = scored.filter((x) => {
      const minOther = x.amount === min1 ? (Number.isFinite(min2) ? min2 : 0) : min1;
      return x.amount + (remain - 1) * minOther <= room + 1e-9;
    });
    const best = (list) => sortBy(list, (a, b) => b.score - a.score)[0];
    const easy = fits.filter((x) => x.p <= c.refuseLimit);
    if (easy.length) return best(easy).act;
    if (fits.length) return best(fits).act;
    // 予算の中で選べなければ、いちばん安い歌手（同じなら点の高い順。予算を超えてよい）
    return sortBy(scored, (a, b) => a.amount - b.amount || b.score - a.score)[0].act;
  }

  // 演出の発注。何も選んでいないところから「代金の高い順に、（balanced は予備費を残した）残りに収まるものを足す」を続けたときの組（want）を
  // 先に数え、選ばれているもののうち want にないものを外し、want にあって選ばれていないものを足す（T-606：開いたときにおすすめが選ばれているので、
  // それを自分の選び方に合わせて外し・足す。決まる組は T-605 までと同じ）。restAfter・canPick と同じ丸め（Dopa.money.round）で数える
  function stageWant(v, policy) {
    const st = v.stage;
    const round = Dopa.money.round;
    const reserve = policy === 'balanced' ? reserveOf(v) : 0;
    const left = v.budget.left;
    const chosen = [];
    for (;;) {
      const cost = round(chosen.reduce((a, id) => a + st.options.find((x) => x.id === id).cost, 0));
      const rest = round(left - cost);
      const open = st.options.filter((x) => !chosen.includes(x.id) && x.cost <= rest && x.cost <= rest - reserve + 1e-9);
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
  // 組の中では点（config.sim.balanced.orderKey）の低い順で、直前の歌手といちばん強く届く世代が同じでない人を先に
  function balancedOrder(v) {
    const w = simCfg().balanced.orderKey;
    const byId = {};
    for (const s of v.singers) byId[s.id] = s;
    const slots = v.order.slots;
    const keyOf = (id) => (byId[id] ? weightOf(byId[id], w) : 0);
    const teams = {};
    for (const x of slots) (teams[x.team] = teams[x.team] || []).push(x.singerId);
    const teamKeys = Object.keys(teams);
    for (const k of teamKeys) teams[k] = sortBy(teams[k], (a, b) => keyOf(a) - keyOf(b));
    const out = [];
    let lastTeam = null;
    let lastGen = null;
    while (out.length < slots.length) {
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

  // 育成スピン（T-153。D-041・D-044 の (1)。docs/api.md 9.5節「育成スピンの決め方」）。view の数と config だけを見る（乱数を引かない）。
  // 候補：出場が決まった歌手がいれば（秋）その中から、いなければ（春・夏）顔ぶれの全員から。どの季節かは view の cast で読む
  // （秋の育成スピンは打診のあとなので出場者がいる。季節のキーを決め打ちしない）。同じ点・同じ人気なら view の singers の並び（人気の高い順）で前の歌手。
  //   balanced：打診の点（届く世代の埋まり具合 × 歌手の重み config.sim.balanced.offerWeights。埋まり具合はそのときの出場者で数え、
  //             秋はその歌手自身も出場者に数える）がいちばん高い歌手。予備費と断られる目安（refuseLimit）の絞り込みは使わない
  //   popular：人気が上限（config.singer.statRange.popularity の上）に届いていない歌手のうち、人気がいちばん高い歌手
  // 候補がいなければ actions の先頭（人気がいちばん高い歌手）
  function decideTrain(v, acts, policy) {
    const byAct = (s) => findAction(acts, { type: 'spinTrain', singerId: s.id });
    const anyCast = v.singers.some((s) => s.cast);
    let cands = v.singers.filter((s) => (!anyCast || s.cast) && byAct(s));
    if (policy !== 'balanced') {
      const top = Dopa.config.singer.statRange.popularity[1];
      cands = cands.filter((s) => s.popularity < top);
      if (!cands.length) return acts[0];
      return byAct(sortBy(cands, (a, b) => b.popularity - a.popularity)[0]);
    }
    if (!cands.length) return acts[0];
    const w = simCfg().balanced.offerWeights;
    const gens = v.generations.length;
    const cover = new Array(gens).fill(0);
    for (const s of v.singers) if (s.cast) for (let g = 0; g < gens; g += 1) cover[g] += s.reach[g];
    const scoreOf = (s) => {
      let fill = 0;
      for (let g = 0; g < gens; g += 1) fill += s.reach[g] / (1 + cover[g]);
      return fill * weightOf(s, w);
    };
    const scored = cands.map((s) => ({ s, score: scoreOf(s) }));
    return byAct(sortBy(scored, (a, b) => b.score - a.score)[0].s);
  }

  function decideResult(acts) {
    // 勇退はしない（I4 は続投できる割合を測るため。docs/api.md 9.5節）
    return findAction(acts, { type: 'nextYear' }) || findAction(acts, { type: 'toEnding' }) || acts.find((a) => a.type !== 'retire') || acts[0];
  }

  sim.policies = ['balanced', 'popular'];

  sim.decide = function (state, policy) {
    const E = U();
    const acts = E.actions(state);
    if (!acts.length) return null;
    if (acts.length === 1) return acts[0];
    const phase = state.phase;
    if (phase === 'result') return decideResult(acts);
    const v = E.view(state);
    let a = null;
    if (phase === 'plan') a = decidePlan(v, acts, policy);
    else if (phase === 'sponsor') a = decideSponsor(v, acts, policy);
    else if (phase === 'news') a = decideNews(v, acts);
    else if (phase === 'offer') a = decideOffer(v, acts, policy);
    else if (phase === 'stage') a = decideStage(v, acts, policy);
    else if (phase === 'guest') a = decideGuest(v, acts, policy);
    else if (phase === 'cut') a = decideCut(v, acts);
    else if (phase === 'announce') a = decideAnnounce(v, acts, policy);
    else if (phase === 'trouble') a = decideTrouble(v, acts, policy);
    else if (phase === 'order') a = decideOrder(v, acts, policy);
    else if (phase === 'train') a = decideTrain(v, acts, policy);
    // 見つからないとき（ないはず）は、いちばん先へ進む操作
    return a || acts[0];
  };

  // 年ごとの行（docs/api.md 9.5節の yearRow）。result の phase で、nextYear・toEnding の前に作る
  function yearRow(state, track) {
    const m = Dopa.money;
    const j = state.judged;
    const h = state.happened;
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
      // T-153（D-041）：その年の育成スピンの回数、そのうちランクが1つ以上上がった回数（人気と話題性の両方が上がっても1回）、役ごとの出た回数
      trainSpins: track.trainSpins,
      trainRankUps: track.trainRankUps,
      trainOutcomes: Object.assign({}, track.trainOutcomes),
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
    };
  }

  // 年ごとに数え直すもの（yearRow の材料のうち、イベントから数えるもの）
  function newTrack() {
    const outcomes = {};
    for (const o of Dopa.config.train.outcomes) outcomes[o.key] = 0;
    return { leftAtStage: null, guestInvited: false, trainSpins: 0, trainRankUps: 0, trainOutcomes: outcomes, subCandidates: [], cutOpened: 0, cutSingerOffered: 0 };
  }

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
      const action = sim.decide(state, policy);
      if (!action) {
        ended = 'cap';
        break;
      }
      const res = E.apply(state, action);
      steps += 1;
      for (const ev of res.events) {
        if (ev.type === 'eventOpened' && ev.key === 'stage') track.leftAtStage = Dopa.money.left(res.state.money);
        else if (ev.type === 'eventOpened' && ev.key === 'trouble') track.subCandidates.push(Dopa.trouble.candidates(res.state).length);
        else if (ev.type === 'eventOpened' && ev.key === 'cut') {
          track.cutOpened += 1;
          if (Dopa.money.cutOptions(res.state).some((o) => o.kind === 'singer')) track.cutSingerOffered += 1;
        }
        else if (ev.type === 'guestDecided' && ev.invited) track.guestInvited = true;
        else if (ev.type === 'trainSpun') {
          track.trainSpins += 1;
          if (ev.changes.some((x) => Dopa.train.rankedUp(x))) track.trainRankUps += 1;
          track.trainOutcomes[ev.outcome] = (track.trainOutcomes[ev.outcome] || 0) + 1;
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
    for (let i = 0; i < options.n; i += 1) rows.push(sim.playRun({ seed: from + i, mode: options.mode, policy: options.policy }));
    return rows;
  };

  // RunSummary の配列から（docs/api.md 9.5節）。率の分母は、年の率は年の数、プレイの率はプレイの数、declineRate は打診の回数
  const utaStats = function (rows) {
    const c = simCfg();
    const n = rows.length;
    const ranks = Dopa.config.finalRanks.map((r) => r.key);
    const rankCount = {};
    for (const k of ranks) rankCount[k] = 0;
    // 予算が潤沢な年：演出の発注を開いたときの残りで、演出を全部買える（config.stage.options の代金の合計以上）
    const richLeft = Dopa.config.stage.options.reduce((a, o) => a + o.cost, 0);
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
    // 育成スピン（T-153。D-041）：回数・ランクが上がった回数・役ごとの回数
    const trainKeys = Dopa.config.train.outcomes.map((o) => o.key);
    const tr = { spins: 0, rankUps: 0, outcomes: {} };
    for (const k of trainKeys) tr.outcomes[k] = 0;
    // 顔ぶれ（T-602。15.1）：年の始めの人数の合計・最小・最大とジャンルごとの合計、代役の候補（降板の回数・0人・3人に満たない）、
    // ケチ進行（開いた回数・安い歌手に替えるが出せた回数）
    const genreN = Dopa.config.genres.length;
    const ro = { sum: 0, min: Infinity, max: -Infinity, genres: new Array(genreN).fill(0) };
    const sc = { troubles: 0, zero: 0, short: 0, cutOpened: 0, cutSinger: 0 };
    const subWant = Dopa.config.trouble.substitute.candidates;
    let yearsSum = 0;
    for (const r of rows) {
      yearsSum += r.years;
      if (r.years >= c.surviveYears) survive += 1;
      if (r.ended === 'cap') unfinished += 1;
      if (r.yearRows.some((y) => y.canRetire)) retireRuns += 1;
      for (const y of r.yearRows) {
        if (y.canRetire) retireYears += 1;
        tr.spins += y.trainSpins || 0;
        tr.rankUps += y.trainRankUps || 0;
        if (y.trainOutcomes) for (const k of trainKeys) tr.outcomes[k] += y.trainOutcomes[k] || 0;
        t.years += 1;
        if (y.dropout) t.dropout += 1;
        if (y.decidedAtLast) t.decided += 1;
        t.rating += y.avgRating;
        if (y.year === 1) {
          t.firstRating += y.avgRating;
          t.firstCount += 1;
        }
        if (y.cut) t.cut += 1;
        if (y.leftAtStage !== null && y.leftAtStage >= richLeft - 1e-9) t.rich += 1;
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
      // 参考（T-153。D-041）：育成スピンでランクが上がった割合（Σ trainRankUps ÷ Σ trainSpins。目安 30〜50%＝D-044 の (4)）と、
      // 役の出た割合（役ごとの Σ trainOutcomes ÷ Σ trainSpins）。スピンが1つもなければ 0。不変条件にしない
      trainRankUpRate: per(tr.rankUps, tr.spins),
      trainOutcomeDist: trainKeys.reduce((o, k) => Object.assign(o, { [k]: per(tr.outcomes[k], tr.spins) }), {}),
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
    };
  };

  // n 人分。options: { n, mode, policy, seedFrom }（シードは seedFrom から順に。seedFrom を省くと 1）
  sim.many = utaMany;

  // RunSummary の配列 → 数（docs/api.md 9.5節）。行がなければ率はどれも 0
  sim.stats = utaStats;

  Dopa.sim = sim;
})(typeof globalThis !== 'undefined' ? globalThis : this);
