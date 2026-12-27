'use strict';
// 予算（企画書2節「1年の流れ」の予算会議・企画会議・スポンサー営業・演出の発注・「ケチ進行」、5節「スロットの役」、
// docs/api.md 4.4節・7節の budget・budgetMeeting・plan・sponsor・stage・guest・cut。T-103・T-104・T-106）。Dopa.money。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側の Dopa.rng を使う。
// 数値と文はすべて config（budgetMeeting・money・plan・sponsor・stage・guest・cut）から読む。
//
// state.money の形（JSON にできる素の値だけ）：
//   { decided, meeting, adjust: [{ key, label, value }], spend: [{ key, label, value }] }
//   decided：予算会議を閉じたか。meeting：予算会議の額（億円）。
//   adjust：予算会議の額のほかの増減（＋も−も。スポンサーの協賛（T-104）・好調・不祥事・代わりのスポンサー・使い回し・前借り（T-106）・前の年の差し引きなど）。
//   spend：使ったお金（正の数。司会・演出（T-104）・出場者（T-105）・急な話の出演料と違約金（T-106））。
//   T-703：声がけ料（booking）と、発表で払う残りを取り分けた行（bookingRest。払うまで pending: true）も spend に入る（booking.js）。
//   だから残り（left）は発表で払う予定の残りを先に引いた数になる（企画書16.7）。式は変えない
//   adjust・spend の行は { key, label, value } で、司会・スポンサー・演出の行は id も持つ（view の lines には出さない）。
//   合計 ＝ meeting ＋ adjust の合計、使ったお金 ＝ spend の合計、残り ＝ 合計 − 使ったお金（docs/api.md 4.4節）
//
// 予算会議のスロットで乱数を引く順：weighted を1回（budgetMeeting.amounts を、当たりやすさの weights で）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const money = {};

  // お金の丸め（0.1億円）の、ただ1つの部品（宿題 H-069 (1)）。声がけ料・残り・調整費・違約金・提示の額・見込みは、みなこれを使う。
  // ちょうど真ん中（0.65 など）は、いつも大きいほうへ丸める。0.3 ＋ 0.7 × 0.5 は浮動小数では 0.6499999999999999 になり、そのまま丸めると
  // 0.6 に落ちていたので、丸める前に EDGE（計算の誤差より大きく、お金の刻みよりずっと小さい数。ゲームの数値ではない）を足す
  const EDGE = 1e-6;
  function round(v) {
    const p = Math.pow(10, Dopa.config.money.decimals);
    return Math.round(v * p + EDGE) / p;
  }
  money.round = round;

  money.empty = function () {
    return { decided: false, meeting: 0, adjust: [], spend: [] };
  };

  money.total = function (m) {
    if (!m.decided) return 0;
    return round(m.adjust.reduce((a, x) => a + x.value, m.meeting));
  };

  money.spent = function (m) {
    if (!m.decided) return 0;
    return round(m.spend.reduce((a, x) => a + x.value, 0));
  };

  money.left = function (m) {
    return round(money.total(m) - money.spent(m));
  };

  // 予算会議の当たりやすさ（企画書2節「去年の結果がよいほど当たりやすい」）。lastYear は { avgRating, rivalDiff, rank } か null（1年目）。
  // 戻り：config.budgetMeeting.odds の1つ（{ key, label, weights }）
  money.oddsFor = function (lastYear) {
    const b = Dopa.config.budgetMeeting;
    let key = b.firstYear;
    if (lastYear && b.byRank[lastYear.rank]) key = b.byRank[lastYear.rank];
    return Dopa.util.find(b.odds, key) || Dopa.util.find(b.odds, b.firstYear);
  };

  // 予算会議のスロット（1回）。戻り：{ amount, jackpot }
  money.spinBudget = function (rng, lastYear) {
    const b = Dopa.config.budgetMeeting;
    const odds = money.oddsFor(lastYear);
    const rows = b.amounts.map((amount, i) => ({ amount, weight: odds.weights[i] }));
    const picked = rng.weighted(rows, (r) => r.weight);
    return { amount: picked.amount, jackpot: picked.amount >= b.jackpotFrom };
  };

  // 予算会議を閉じたときの money（新しいオブジェクト）。penalty は前の年の差し引き（D-019。正の数。0 なら行を作らない）
  money.decide = function (m, amount, penalty) {
    const out = { decided: true, meeting: amount, adjust: m.adjust.slice(), spend: m.spend.slice() };
    if (penalty > 0) out.adjust.push({ key: 'penalty', label: Dopa.config.money.lineLabels.penalty, value: -round(penalty) });
    return out;
  };

  // 合計の増減と使ったお金の行を足した money（新しいオブジェクト）。adjust・spend は [{ key, id, label, value }]（value は正の数で、
  // adjust は増減の符号つき、spend は使った額）。id は司会・スポンサー・演出の id（ケチ進行で外すとき（T-106）に探す。view には出さない）
  money.withLines = function (m, adjust, spend) {
    return {
      decided: m.decided,
      meeting: m.meeting,
      adjust: m.adjust.concat((adjust || []).map((x) => Object.assign({}, x, { value: round(x.value) }))),
      spend: m.spend.concat((spend || []).map((x) => Object.assign({}, x, { value: round(x.value) }))),
    };
  };

  // ---------------------------------------------------------------------------
  // 企画会議・スポンサー営業・演出の発注（企画書2節「1年の流れ」、docs/api.md 4.4節・5節・7節。T-104）。
  // どれも乱数を引かない。canPick の決まり：
  //   司会：残り（left）で払えるもの。払える司会が1つもないときは、いちばん安い司会だけ選べる（先へ進めなくならないように）
  //   スポンサー：選んでいるもの（外せる）と、選んだ数が config.sponsor.max より少ないときの、選んでいないもの
  //   演出：選んでいるもの（外せる）と、選んだあとの残り（restAfter）以下の代金のもの
  // ---------------------------------------------------------------------------

  function byId(list, id) {
    return list.find((x) => x.id === id) || null;
  }
  money.sponsor = (id) => byId(Dopa.config.sponsor.options, id);
  money.stageOption = (id) => byId(Dopa.config.stage.options, id);

  // 今年の3人の司会（state.air。T-721）ごとに選べるか：[{ host, canPick }]（state.air.hosts の並び＝出演料の高い順）
  money.hostChoices = function (state) {
    const left = money.left(state.money);
    const hosts = state.air.hosts.map(Dopa.plan.host);
    const payable = hosts.map((h) => h.cost <= left);
    if (payable.some(Boolean)) return hosts.map((host, i) => ({ host, canPick: payable[i] }));
    const cheapest = Math.min(...hosts.map((h) => h.cost));
    return hosts.map((host) => ({ host, canPick: host.cost === cheapest }));
  };

  // スポンサー営業の画面に出すスポンサー（代わりのスポンサー spare は出さない）ごとに：[{ sponsor, picked, canPick }]
  money.sponsorChoices = function (picked) {
    const max = Dopa.config.sponsor.max;
    return Dopa.config.sponsor.options
      .filter((x) => !x.spare)
      .map((sponsor) => {
        const on = picked.includes(sponsor.id);
        return { sponsor, picked: on, canPick: on || picked.length < max };
      });
  };

  // 選んだスポンサーの協賛の合計
  money.sponsorAdd = function (picked) {
    return round(picked.reduce((a, id) => a + money.sponsor(id).add, 0));
  };

  // 選んだ演出の、今年払う代金（plan.stagePrice。半額の企画の年は半額。T-721）の合計と、選んだあとの残り
  money.stageCost = function (state, picked) {
    return round(picked.reduce((a, id) => a + Dopa.plan.stagePrice(state, money.stageOption(id)), 0));
  };
  money.restAfter = function (state, picked) {
    return round(money.left(state.money) - money.stageCost(state, picked));
  };

  // 演出ごとに選べるか：[{ option, cost（今年払う代金）, picked, canPick, ban }]（config の並び）。ban は、契約したスポンサーの縛りで選べないときの縛り（binds.stageBan）か
  // null（T-707。企画書15.6「その演出は選べない」）
  money.stageChoices = function (state, picked) {
    const rest = money.restAfter(state, picked);
    return Dopa.config.stage.options.map((option) => {
      const on = picked.includes(option.id);
      const ban = Dopa.binds.stageBan(state, option.id);
      const cost = Dopa.plan.stagePrice(state, option);
      return { option, cost, picked: on, canPick: !ban && (on || cost <= rest), ban };
    });
  };

  // ---------------------------------------------------------------------------
  // おすすめ（企画書15.3「各イベントに既定の選択を置く」。docs/api.md 11.3 (r1)(r1')。T-606）。決まりは config.recommend の頭の注。
  // config.sim と sim.js は読まない（PO の判断 (2)：balanced の AI と同じにしない）。本筋の乱数を引かず、state を書き換えない。
  // 企画会議・スポンサー営業・演出の発注を開くとき（uta.js の openEvent）に draft に入れ、view の recommended にも同じものを出す
  // ---------------------------------------------------------------------------

  function recText(key) {
    return Dopa.config.recommend.texts[key];
  }

  // 安定な並べ替え（同じなら元の並び）
  function sortStable(list, cmp) {
    return list
      .map((x, i) => ({ x, i }))
      .sort((a, b) => cmp(a.x, b.x) || a.i - b.i)
      .map((e) => e.x);
  }

  // おすすめの企画（docs/api.md 12.10。T-721）：今年の空気に合う企画（必ず1つ以上ある）。2つあれば、去年と同じでないほう → 合う相手の多いほう → 並びの前
  function recommendTheme(state) {
    const P = Dopa.plan;
    const rows = state.air.themes.map((id) => Object.assign({ theme: P.theme(id), fit: P.fitCount(state, P.theme(id)) || 0 }, P.bonusFor(state, id)));
    return sortStable(rows, (a, b) => b.air - a.air || b.repeat - a.repeat || b.fit - a.fit)[0].theme;
  }

  // 企画会議：{ theme, host, reason }
  money.recommendPlan = function (state) {
    const theme = recommendTheme(state);
    const hosts = state.air.hosts.map(Dopa.plan.host).filter((h) => !h.rules.some((r) => r.kind === 'roll')); // 当たり外れのある司会は、自分で選ぶもの
    const left = money.left(state.money);
    const limit = round(left * Dopa.config.recommend.host.share);
    const fits = hosts.filter((h) => h.cost <= limit);
    let host;
    let reason;
    if (fits.length) {
      host = sortStable(fits, (a, b) => b.worth - a.worth || a.cost - b.cost)[0];
      reason = recText('plan');
    } else {
      host = sortStable(hosts, (a, b) => a.cost - b.cost)[0];
      reason = recText('planCheap');
    }
    return { theme: theme.id, host: host.id, reason };
  };

  // おすすめで比べるときの協賛の額：人気の低い歌手（人気の順位が顔ぶれの後ろのほう）を指名する会社は、weakCost だけ少なく見る
  function sponsorWorth(state, sponsor) {
    const r = Dopa.config.recommend.sponsor;
    const nominee = Dopa.binds.nomineeOf(state, sponsor.id);
    if (!nominee) return sponsor.add;
    const popularity = state.singers.find((s) => s.id === nominee.singerId).popularity;
    const above = state.singers.filter((s) => s.popularity > popularity).length;
    return sponsor.add - (above >= state.singers.length * r.weakFrom ? r.weakCost : 0);
  }

  // スポンサー営業：{ ids: [id]（config の並び）, reason }
  money.recommendSponsors = function (state) {
    const pool = Dopa.config.sponsor.options.filter((x) => !x.spare);
    const picked = sortStable(pool, (a, b) => sponsorWorth(state, b) - sponsorWorth(state, a)).slice(0, Dopa.config.sponsor.max);
    return { ids: pool.filter((x) => picked.includes(x)).map((x) => x.id), reason: recText('sponsor') };
  };

  // 演出の発注：{ ids: [id]（config の並び）, reason }
  money.recommendStage = function (state) {
    const opts = Dopa.config.stage.options.filter((o) => !Dopa.binds.stageBan(state, o.id)); // T-707：スポンサーに禁止された演出は選ばない
    const limit = round(money.left(state.money) * Dopa.config.recommend.stage.share);
    const chosen = [];
    const price = (o) => Dopa.plan.stagePrice(state, o);
    for (const o of sortStable(opts, (a, b) => price(a) - price(b))) {
      if (money.stageCost(state, chosen.concat([o.id])) <= limit) chosen.push(o.id);
    }
    const ids = opts.filter((o) => chosen.includes(o.id)).map((o) => o.id);
    return { ids, reason: recText(ids.length ? 'stage' : 'stageNone') };
  };

  // 演出 ids（config の並び）を発注したあとの money（新しいオブジェクト）。確定（uta.js の closeStage）と見込み（forecast.js）が同じ関数を使う
  money.withStage = function (state, ids) {
    const label = Dopa.config.money.lineLabels.stage;
    const lines = ids.map(money.stageOption).map((x) => ({ key: 'stage', id: x.id, label: Dopa.calendar.fill(label, { name: x.name }), value: Dopa.plan.stagePrice(state, x) }));
    return money.withLines(state.money, [], lines);
  };

  // ---------------------------------------------------------------------------
  // 急な話（企画書2節「勝手に起きるもの」、D-021、docs/api.md 7節 guest。T-106）。乱数を引かない
  // ---------------------------------------------------------------------------

  money.guestOption = (id) => byId(Dopa.config.guest.options, id);

  // 本番の時刻（0時からの分）→「21:30」の形
  money.timeLabel = function (minutes) {
    const h = Math.floor(minutes / 60);
    const mm = minutes - h * 60;
    return Dopa.calendar.fill(Dopa.config.guest.timeLabel, { h, mm: (mm < 10 ? '0' : '') + mm });
  };

  // 金額の行を探して外す（key と id が同じ最初の1行）。新しい配列を返す
  function withoutLine(lines, key, id) {
    const i = lines.findIndex((x) => x.key === key && x.id === id);
    if (i < 0) return lines.slice();
    return lines.slice(0, i).concat(lines.slice(i + 1));
  }

  // 使ったお金の行（key と id が同じ最初の1行）を外した money（新しいオブジェクト。T-107：降板した歌手の出演料を返してもらうとき）
  money.withoutLine = function (m, key, id) {
    return { decided: m.decided, meeting: m.meeting, adjust: m.adjust.slice(), spend: withoutLine(m.spend, key, id) };
  };

  // ---------------------------------------------------------------------------
  // ケチ進行（企画書2節「ケチ進行」、D-019、docs/api.md 4.4節・7節 cut。T-106）。乱数を引かない。
  // 削り方の決まりと並びの式は config.cut の頭の注。削り方は、残りが0を割っているあいだだけ出す（0以上に戻ったら proceed だけ）。
  // どの削り方も、使ったお金を減らすか合計を増やすので、残りは必ず増える。host・stage・guest・reuseSet は1回きり、
  // singer は出場者のギャラの合計が必ず下がる（0.1億円より細かくならない）ので、削り方はいつか尽き、そのとき borrow が出る。
  // borrow は足りない分をちょうど前借りするので、そのあと残りは 0 になり、必ず抜けられる
  // ---------------------------------------------------------------------------

  function cutKindIndex(kind) {
    return Dopa.config.cut.kinds.findIndex((k) => k.key === kind);
  }

  function anchorHost() {
    return Dopa.config.plan.hosts.find((h) => h.anchor) || null;
  }

  // 「歌手を安い歌手に替える」の組（ギャラの高い出場者 singerOptions 人 × 安い歌手。見本の cutOptions）。
  // T-703（企画書16.7。D-075 H3）：声がけした歌手は替えられる側に出さない（替わりの歌手に出さないのは casting.available）。
  // T-705（企画書16.5）：この番組を引退の場にした歌手も替えられる側に出さず、引退を宣言した歌手は替わりにも出さない（casting.standIns）
  function singerPairs(state) {
    const K = Dopa.casting;
    const c = Dopa.config.cut;
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    const castList = state.cast
      .filter((x) => !x.booked && !Dopa.growth.isLastStage(state, x.id))
      .map((x) => ({ x, s: state.singers.find((y) => y.id === x.id) }))
      .filter((p) => p.s)
      .sort((a, b) => b.x.fee - a.x.fee || index[a.s.id] - index[b.s.id])
      .slice(0, c.singerOptions);
    const free = K.standIns(state)
      .map((s) => ({ s, amount: K.amountOf(s, 'standard') }))
      .sort((a, b) => a.amount - b.amount || b.s.popularity - a.s.popularity || index[a.s.id] - index[b.s.id]);
    const out = [];
    castList.forEach((p, k) => {
      const sub = free[k];
      if (!sub) return;
      const gain = round(p.x.fee - sub.amount);
      if (gain <= 0) return;
      out.push({ from: p, to: sub, gain });
    });
    return out;
  }

  // その削り方（歌手を替える）で、いま果たせている出演の要求が果たせなくなるか（出場歌手の発表のあとは、もう判定しないので見ない）
  function breaksPromise(state, opt) {
    if (opt.kind !== 'singer' || state.done.includes('announce')) return false;
    const [from, to] = [opt.ref.from, opt.ref.to].map((id) => state.singers.find((s) => s.id === id));
    const { active, counts, countOf } = Dopa.binds;
    return active(state).some((b) => b.key === 'castCount' && counts(b, from) && !counts(b, to) && countOf(state, b) === b.value);
  }

  // そのとき削れるもの（並べたあと。出演の要求が果たせなくなる替え方は、前借りも含むほかの手の後ろ＝おまかせは選ばない。T-739・D-102）。[{ id, kind, label, gain, loss, score, ref }]。
  // label・loss は画面に出す文、score は並びに使う失うものの大きさ（点）、ref は削るときに使う中身（view には出さない）
  money.cutOptions = function (state) {
    const config = Dopa.config;
    const c = config.cut;
    const fill = Dopa.calendar.fill;
    const left = money.left(state.money);
    if (left >= 0) return [];
    const out = [];
    // 司会を局アナに替える
    const anchor = anchorHost();
    const host = Dopa.plan.host(state.choices.host);
    if (host && anchor && host.id !== anchor.id) {
      const gain = round(host.cost - anchor.cost);
      if (gain > 0) {
        out.push({
          id: 'host',
          kind: 'host',
          label: fill(c.texts.host, { from: host.name, to: anchor.name }),
          gain,
          loss: fill(c.texts.hostLoss, { effect: Dopa.plan.textOf(host, 'text') }),
          score: Math.max(0, host.worth - anchor.worth) * c.loss.host,
          ref: { from: host.id, to: anchor.id },
        });
      }
    }
    // 歌手を安い歌手に替える
    for (const p of singerPairs(state)) {
      const drop = Math.max(0, p.from.s.popularity - p.to.s.popularity);
      out.push({
        id: 'singer:' + p.from.s.id + ':' + p.to.s.id,
        kind: 'singer',
        label: fill(c.texts.singer, { from: p.from.s.name, to: p.to.s.name }),
        gain: p.gain,
        loss: fill(c.texts.singerLoss, { fromPop: p.from.s.popularity, toPop: p.to.s.popularity }),
        score: drop * c.loss.singer,
        ref: { from: p.from.s.id, to: p.to.s.id, amount: p.to.amount },
      });
    }
    // 演出をとりやめる
    for (const id of state.choices.stage) {
      const o = money.stageOption(id);
      if (!o) continue;
      out.push({
        id: 'stage:' + o.id,
        kind: 'stage',
        label: fill(c.texts.stage, { name: o.name }),
        gain: Dopa.plan.stagePrice(state, o), // 払った額（T-721）
        loss: fill(c.texts.stageLoss, { effect: o.effectText }),
        score: o.effect.value * (c.loss.stage[o.effect.target] === undefined ? 1 : c.loss.stage[o.effect.target]),
        ref: { id: o.id },
      });
    }
    // 急な話をとりやめる（違約金を引く）
    if (state.guest) {
      const g = money.guestOption(state.guest.id);
      const gain = g ? round(g.cost - config.guest.penalty) : 0;
      if (g && gain > 0) {
        out.push({
          id: 'guest',
          kind: 'guest',
          label: fill(c.texts.guest, { name: g.name, penalty: round(config.guest.penalty) }),
          gain,
          loss: c.texts.guestLoss,
          score: g.boost * c.loss.guest,
          ref: { id: g.id },
        });
      }
    }
    // セットを去年の使い回しにする
    if (!state.reuseSet) {
      out.push({
        id: 'reuseSet',
        kind: 'reuseSet',
        label: c.texts.reuseSet,
        gain: round(c.reuseSet.gain),
        loss: c.texts.reuseSetLoss,
        score: c.reuseSet.ratingLoss * c.loss.reuseSet,
        ref: null,
      });
    }
    // 局から前借りする（ほかに削る手がないか、残りの手がみな約束の果たせなくなる替え方のときだけ。D-019・D-102）
    const last = new Set(out.filter((x) => breaksPromise(state, x)));
    if (last.size === out.length) {
      const amount = round(-left);
      out.push({
        id: 'borrow',
        kind: 'borrow',
        label: fill(c.texts.borrow, { amount }),
        gain: amount,
        loss: fill(c.texts.borrowLoss, { amount }),
        score: 0,
        ref: { amount },
      });
    }
    return out.sort((a, b) => last.has(a) - last.has(b) || a.score - b.score || b.gain - a.gain || cutKindIndex(a.kind) - cutKindIndex(b.kind) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  };

  // 削り方を1つ実行する（state を書き換える。呼んだ側は複製した state を渡す）。opt は cutOptions の1つ
  money.applyCut = function (state, opt) {
    const labels = Dopa.config.money.lineLabels;
    const fill = Dopa.calendar.fill;
    const m = state.money;
    let adjust = m.adjust.slice();
    let spend = m.spend.slice();
    if (opt.kind === 'host') {
      const to = Dopa.plan.host(opt.ref.to);
      spend = withoutLine(spend, 'host', opt.ref.from);
      spend.push({ key: 'host', id: to.id, label: fill(labels.host, { name: to.name }), value: round(to.cost) });
      state.choices.host = to.id;
    } else if (opt.kind === 'singer') {
      const sub = state.singers.find((s) => s.id === opt.ref.to);
      const i = state.cast.findIndex((x) => x.id === opt.ref.from);
      const team = state.cast[i].team;
      state.cast[i] = { id: sub.id, fee: opt.ref.amount, feeKey: 'standard', team };
      // 曲順が決まっていれば、替えた歌手は同じ位置に入る（T-108。宿題 H-012 (5)）
      Dopa.trouble.dropFromOrder(state, opt.ref.from, sub.id);
      // 外した歌手は、その年はもう「替える」の相手・代役の候補に戻らない（T-617。D-069 (1)。casting.available が offers.cutOut を見る）
      state.offers.cutOut = (state.offers.cutOut || []).concat([opt.ref.from]);
      spend = withoutLine(spend, 'singer', opt.ref.from);
      spend.push({ key: 'singer', id: sub.id, label: fill(labels.singer, { name: sub.name }), value: round(opt.ref.amount) });
    } else if (opt.kind === 'stage') {
      spend = withoutLine(spend, 'stage', opt.ref.id);
      state.choices.stage = state.choices.stage.filter((x) => x !== opt.ref.id);
    } else if (opt.kind === 'guest') {
      const g = money.guestOption(opt.ref.id);
      spend = withoutLine(spend, 'guest', g.id);
      spend.push({ key: 'guest', id: g.id, label: fill(labels.guestPenalty, { name: g.name }), value: round(Dopa.config.guest.penalty) });
      state.guest = null;
    } else if (opt.kind === 'reuseSet') {
      adjust.push({ key: 'reuseSet', label: labels.reuseSet, value: round(opt.gain) });
      state.reuseSet = true;
    } else if (opt.kind === 'borrow') {
      adjust.push({ key: 'borrow', label: labels.borrow, value: round(opt.ref.amount) });
      state.borrow = round((state.borrow || 0) + opt.ref.amount);
    }
    state.money = { decided: m.decided, meeting: m.meeting, adjust, spend };
  };

  // おまかせで削る：いまの削り方の先頭を、残りが0以上になるまで1つずつ実行する（cut(opt) が実行。省けば applyCut。state を書き換える）。
  // autoCut の操作（uta.js の doAutoCut）と見込み（forecast.js）が同じ関数を使う
  // ほかの削り方がなければ cutOptions の先頭は borrow（不足分をちょうど前借りして残りは 0）なので、かならず終わる。
  // 念のため、1つ削っても残りが増えなかったら止める（そのときは cut に残り、ふつうの削り方を選べる）
  money.cutAll = function (state, cut) {
    while (money.left(state.money) < 0) {
      const before = money.left(state.money);
      const first = money.cutOptions(state)[0];
      if (!first) break;
      if (cut) cut(first);
      else money.applyCut(state, first);
      if (!(money.left(state.money) > before)) break;
    }
  };

  // 歌手ごとに払う行のキー（行の id が歌手の id）
  const SINGER_LINES = ['singer', 'booking', 'bookingRest', 'adjust', 'bookingPenalty', 'farewellStage'];

  // 使ったお金の行を画面に出す形（使った額を負の数で）。budget.lines と result.spending が使う。
  // T-707：歌手ごとの行だけに singerId（画面が見出しの名前で見分けなくて済むように）
  money.spendLine = function (x) {
    const line = { key: x.key, label: x.label, value: -round(x.value) };
    if (SINGER_LINES.includes(x.key) && x.id) line.singerId = x.id;
    return line;
  };

  // view の budget（docs/api.md 7節）。lastDelta は履歴でいちばん新しい、予算が動いた行の増減（なければ null）。
  // lines：合計の内訳（予算会議の額と増減。＋も−も）と、使ったお金の内訳（使った額を負の数で）
  money.view = function (m, feed) {
    let lastDelta = null;
    for (let i = feed.length - 1; i >= 0; i -= 1) {
      if (feed[i].delta !== null && feed[i].delta !== undefined) {
        lastDelta = feed[i].delta;
        break;
      }
    }
    const lines = [];
    if (m.decided) {
      lines.push({ key: 'meeting', label: Dopa.config.money.lineLabels.meeting, value: round(m.meeting) });
      for (const x of m.adjust) lines.push({ key: x.key, label: x.label, value: round(x.value) });
      for (const x of m.spend) {
        const line = money.spendLine(x);
        if (x.pending) line.pending = true; // T-703（docs/api.md 12.2 (v7)）：払う予定で取り分けた行だけに付ける
        lines.push(line);
      }
    }
    return {
      decided: !!m.decided,
      total: money.total(m),
      spent: money.spent(m),
      left: money.left(m),
      lastDelta,
      lines,
    };
  };

  Dopa.money = money;
})(typeof globalThis !== 'undefined' ? globalThis : this);
