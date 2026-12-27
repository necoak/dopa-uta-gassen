'use strict';
// スポンサーの縛り（企画書15.6・16.6・16.7「スポンサーの縛り」、docs/api.md 12.5・11.5。D-065・D-074 (b3)(b4)。T-707）。Dopa.binds。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。本筋の乱数（state.rng）を引かない。
// 数値と文はすべて config.sponsor（options[].binds・industryFit・nominate・bindTexts・bindScreens）から読む。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   binds = [{ sponsorId, key, … }]   今年の縛り（並びは config.sponsor.options の並び、社の中は binds の並び。年の始めに []）
//     { sponsorId, key: 'nominate', singerId }                  指名（推し）の歌手
//     { sponsorId, key: 'castCount', genres, tiers, label, value }   出演の要求（value は今年の値。genres・tiers は条件がなければ空の配列）
//     { sponsorId, key: 'stageBan', stage }                     演出の禁止
//   スポンサー営業を開いたとき draw が全社の分（急ぎの代わり spare を除く）を入れ、閉じるときに契約した社の分だけを残す（active）。
//   撤退したスポンサー（不祥事・縛りを破った）の分は、その場で消える
//   broken = [{ sponsorId, name, bindKey, text, amount }]   今年、縛りを破られて撤退したスポンサー（破った順。1社1行。年の始めに []）。
//     bindKey・text は破った縛り、amount は予算から減った協賛の額（億円。正の数）。view の breaks・result.sponsorBroken、イベント sponsorBroken と同じ形（brk）
//
// 企画書の文 → 式（7E7）：
//   16.7「縛りは3種類。指名・出演の要求・演出の禁止」 → config.sponsor.options[].binds の key
//   15.6「協賛が大きいほどきつい」 → config.sponsor の頭の注
//   16.12「指名は、はじめの2組の枠に寄せる（8月）。指名を出すのは1社だけ」 → booking.candidates（config.booking.rounds の nominee の回だけに出す）と config.sponsor
//   15.6「業種に合いそうな歌手から抽選で決まる（ギャラが高め、または安定度が低めの人に寄せる）」 → drawNominee（industryFit・nominate.weights）
//   15.6「指名の歌手の名前も契約の前に見せる」 → 抽選は契約のときではなく、スポンサー営業を開いたとき（D-065 (13)）
//   15.6「その演出は選べない（理由を出す）。破りようのない縛り」 → stageBan・banReason（money.stageChoices・recommendStage が見る）
//   「満たせない縛りを出さない」（docs/api.md 11.5「castCount の値の上限」） → draw の castCount（T-716：去年の約束を破られた歌手は出演交渉の候補に
//     出ないので、その人たちを除いた人数も上限にする。いない年は T-707 と同じ値）
//   16.8「約束の歌手を選ばず、あとの空きだけでは足りなくなるときは、その場で知らせる」 → demands の ok（打診の約束の行と同じ物差し cards.plan）
//   16.7「声がけの確定・声がけの取り消し・出場歌手の発表の確定のその場で判定」 → BROKEN の3つ（この表だけが判定。ほかの場面で破ったことにしない）：
//     booking  8月の出演交渉の確定（その歌手の札がある回だけ）：指名の歌手に声をかけていない
//     release  打診での声がけの取り消し：指名の歌手の声がけを取り消した
//     announce 出場歌手の発表の確定：出演の要求に当てはまる歌手が value 組に足りない（countOf）
//   16.7「確定の前に見込みを見せて」 → preview（breaks・leftAfterBreaks）。確定（settle）と同じ breaks・withBreaks から出す。どちらも「その操作をしたあとの state」を渡す
//   15.6「そのスポンサーは撤退し、協賛の額を予算から引く」 → withBreaks（予算の行 broken。引くのは契約の協賛 add だけで、好調の追加の協賛は引かない。
//     1社が同じ場面で2つ破っても、降りるのは1回なので引くのも1回）。残りが0を割れば、そのイベントを閉じたときにケチ進行（uta.js の closeEvent）
//   15.6「プレイヤーのせいでないときは、破ったことにしない」：指名の歌手が活動自粛・引退宣言・降板で来ないとき、どちらの式にも当てはまらない
//     （取り消していない）。8月より前に引退を宣言しないので（growth.announceOn）、8月の札にはかならず出る。出演の要求は、来るはずだったのに来なかった歌手も数える（countOf）
//   決まりの穴：撤退したスポンサーの縛りは active から外れるので、あとの場面で判定しない（不祥事で先に降りた会社も同じ）
//
// 乱数：指名の歌手は、シードと年とスポンサーの id から作った別の流れ（growth.announcePlan と同じ作り）で決める（weighted を1回。候補は顔ぶれの並び）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const binds = {};

  function cfg() {
    return Dopa.config.sponsor;
  }

  function nameOf(state, id) {
    const s = state.singers.find((x) => x.id === id);
    return s ? s.name : id;
  }

  // ---------------------------------------------------------------------------
  // 今年の縛りを決める（スポンサー営業を開いたとき）
  // ---------------------------------------------------------------------------

  // 業種に合いそうな歌手か（ジャンルか格のどちらか）
  binds.fitsIndustry = function (singer, industry) {
    const fit = cfg().industryFit[industry];
    return !!fit && (fit.genres.includes(singer.genre) || fit.tiers.includes(Dopa.singers.tierOf(singer.appearances)));
  };

  // 指名の抽選の重み（config.sponsor.nominate の頭の注）
  binds.weightOf = function (singer) {
    const w = cfg().nominate.weights;
    return singer.fee * w.fee + (100 - singer.stability) * w.instability;
  };

  // 出演の要求に当てはまる歌手か（genres・tiers の両方があれば両方）
  binds.counts = function (bind, singer) {
    const genres = bind.genres || [];
    const tiers = bind.tiers || [];
    return (!genres.length || genres.includes(singer.genre)) && (!tiers.length || tiers.includes(Dopa.singers.tierOf(singer.appearances)));
  };

  // 指名の歌手の id | null（指名できる歌手がいない）。出演交渉の候補に出ない歌手（去年の約束を破られた歌手）は指名しない
  // （企画書15.6「プレイヤーのせいでないときは破ったことにしない」：守れない指名を出さない）
  function drawNominee(state, sponsor) {
    const free = state.singers.filter((s) => !Dopa.booking.holdsGrudge(state, s.id));
    const fits = free.filter((s) => binds.fitsIndustry(s, sponsor.industry));
    const pool = fits.length ? fits : free;
    if (!pool.length) return null;
    const rng = Dopa.rng.create(Dopa.rng.toSeed([cfg().nominate.stream, Number(state.seed) >>> 0, state.year, sponsor.id].join(':')));
    return rng.weighted(pool, binds.weightOf).id;
  }

  // 今年の全社の縛り（頭の注の形。state は書き換えない）
  binds.draw = function (state) {
    const out = [];
    for (const sponsor of cfg().options) {
      if (sponsor.spare) continue;
      for (const b of sponsor.binds) {
        if (b.key === 'nominate') {
          const singerId = drawNominee(state, sponsor);
          if (singerId) out.push({ sponsorId: sponsor.id, key: b.key, singerId });
        } else if (b.key === 'castCount') {
          // T-716（企画書16.8「候補の中から選んで必ず果たせる」）：出演交渉の候補に出られる人数（去年の約束を破られた歌手を除く）も超えない
          const fits = state.singers.filter((s) => binds.counts(b, s));
          const value = Math.min(b.value, fits.length - 1, fits.filter((s) => !Dopa.booking.holdsGrudge(state, s.id)).length);
          if (value > 0) out.push({ sponsorId: sponsor.id, key: b.key, genres: (b.genres || []).slice(), tiers: (b.tiers || []).slice(), label: b.label, value });
        } else if (b.key === 'stageBan') {
          out.push({ sponsorId: sponsor.id, key: b.key, stage: b.stage });
        }
      }
    }
    return out;
  };

  // ---------------------------------------------------------------------------
  // 今年の縛りを引く
  // ---------------------------------------------------------------------------

  // そのスポンサーの今年の縛り（契約の前でも引ける）
  binds.of = function (state, sponsorId) {
    return state.binds.filter((b) => b.sponsorId === sponsorId);
  };

  // いま効いている縛り（契約していて、撤退していないスポンサーの分）
  binds.active = function (state) {
    return state.binds.filter((b) => state.choices.sponsors.includes(b.sponsorId));
  };

  // プレイヤーのせいでなく、今年はもう来なくなった歌手か（企画書15.6・16.7。D-065 (8)）：'suspended'（活動自粛。打診のあとなら降板にもなるが、こちらを返す）
  // ・'retired'（引退宣言でほかの場を選んだ）・'dropout'（降板）・null。取り消した歌手・ケチ進行で替えた歌手は入らない
  binds.awayOf = function (state, singerId) {
    const has = (list) => (list || []).some((x) => x.singerId === singerId);
    if (has(state.suspended)) return 'suspended';
    if (has((state.retiring || []).filter((x) => x.away))) return 'retired';
    return has(state.dropouts) ? 'dropout' : null;
  };

  // 今年「出る（出るはずだった）」歌手：出場者と、プレイヤーのせいでなく来なくなった歌手（awayOf）
  function comers(state) {
    const ids = new Set(state.cast.map((c) => c.id));
    for (const list of [state.suspended, state.retiring, state.dropouts]) for (const x of list || []) if (binds.awayOf(state, x.singerId)) ids.add(x.singerId);
    return state.singers.filter((s) => ids.has(s.id));
  }

  // 出演の要求に、いま何組当てはまるか（extra はこれから出る歌手：声がけ会議で選んだ歌手など）
  binds.countOf = function (state, bind, extra) {
    const list = comers(state);
    return list.concat((extra || []).filter((s) => !list.includes(s))).filter((s) => binds.counts(bind, s)).length;
  };

  // 契約した会社の出演の要求のうち、まだ足りないもの：[{ bind, lack }]（lack は足りない組数）
  binds.lacks = function (state, extra) {
    return binds
      .active(state)
      .filter((b) => b.key === 'castCount')
      .map((bind) => ({ bind, lack: bind.value - binds.countOf(state, bind, extra) }))
      .filter((x) => x.lack > 0);
  };

  // 契約した会社の出演の要求ごとの見込み（T-716・T-734。docs/api.md 12.9 の demand の数）：[{ bind, count, lack, ok }]。
  // 出演交渉では chosen に声をかけた歌手と選んだ歌手を渡し、打診では空。ok は、足りているか、残りの席（出場者の数 − 決まった組 − chosen）と、これから頼める
  // 歌手（chosen のほか）で本当に果たせるか（cards.plan。1人が2社の要求に当てはまる場合も数える。全部は無理なら、協賛の大きい会社の1つだけ true）。
  // used を渡すと、要求に当てはまらない人で埋まる席も数えて、chosen の代わりに used 組が決まったものとして見る
  binds.promises = function (state, chosen, used) {
    const { want } = Dopa.cards.plan(state, Dopa.casting.available(state).filter((s) => !chosen.includes(s)), chosen, used);
    return binds.active(state).filter((b) => b.key === 'castCount').map((bind) => {
      const count = binds.countOf(state, bind, chosen);
      const lack = Math.max(0, bind.value - count);
      return { bind, count, lack, ok: lack === 0 || want.some((x) => x.bind === bind) };
    });
  };

  // view の形：[{ sponsorId, text, value, count, lack, ok }]
  binds.demands = (state, chosen) => binds.promises(state, chosen).map(({ bind, count, lack, ok }) => ({ sponsorId: bind.sponsorId, text: binds.textOf(state, bind), value: bind.value, count, lack, ok }));

  // その歌手が当てはまる出演の要求を出した、契約した会社の id（config の並び。札の「約束」の印）
  binds.demandedBy = function (state, singer) {
    return binds.active(state).filter((b) => b.key === 'castCount' && binds.counts(b, singer)).map((b) => b.sponsorId);
  };

  // そのスポンサーの指名の歌手：{ singerId, slot: null } | null（view の sponsor.options[].nominee。slot は T-733 までの画面が読む形で、もう枠は問わない）
  binds.nomineeOf = function (state, sponsorId) {
    const b = binds.of(state, sponsorId).find((x) => x.key === 'nominate');
    return b ? { singerId: b.singerId, slot: null } : null;
  };

  // その歌手を指名した、契約したスポンサーの id（いなければ null）
  binds.nominatedBy = function (state, singerId) {
    const b = binds.active(state).find((x) => x.key === 'nominate' && x.singerId === singerId);
    return b ? b.sponsorId : null;
  };

  // その演出を禁止している縛り（なければ null）
  binds.stageBan = function (state, stageId) {
    return binds.active(state).find((b) => b.key === 'stageBan' && b.stage === stageId) || null;
  };

  // ---------------------------------------------------------------------------
  // 破ったかの判定と、撤退（頭の注。その操作をしたあとの state を渡す。乱数を引かない）
  // ---------------------------------------------------------------------------

  const BROKEN = {
    booking: (state, b) => b.key === 'nominate' && !Dopa.booking.isBooked(state, b.singerId),
    release: (state, b) => b.key === 'nominate' && Dopa.booking.isReleased(state, b.singerId),
    announce: (state, b) => b.key === 'castCount' && binds.countOf(state, b) < b.value,
  };

  // その場面（BROKEN のキー）で破った縛り：[{ sponsorId, name, bindKey, text, amount }]（1社1行。2つ破っていれば先に書いた縛り）
  binds.breaks = function (state, scene) {
    const out = [];
    for (const b of binds.active(state)) {
      if (out.some((x) => x.sponsorId === b.sponsorId) || !BROKEN[scene](state, b)) continue;
      const sp = Dopa.money.sponsor(b.sponsorId);
      out.push({ sponsorId: sp.id, name: sp.name, bindKey: b.key, text: binds.textOf(state, b), amount: Dopa.money.round(sp.add) });
    }
    return out;
  };

  // 破られた会社が降りたあとの state（浅い写し。もとの state は書き換えない）：協賛を引く行 broken を足し、今年のスポンサーと縛りから外し、broken に残す
  binds.withBreaks = function (state, breaks) {
    if (!breaks.length) return state;
    const label = Dopa.config.money.lineLabels.broken;
    const gone = breaks.map((x) => x.sponsorId);
    const next = Object.assign({}, state, {
      money: Dopa.money.withLines(state.money, breaks.map((x) => ({ key: 'broken', id: x.sponsorId, label: Dopa.calendar.fill(label, { name: x.name }), value: -x.amount })), []),
      choices: Object.assign({}, state.choices, { sponsors: state.choices.sponsors.filter((id) => !gone.includes(id)) }),
      broken: (state.broken || []).concat(breaks),
    });
    next.binds = binds.active(next);
    return next;
  };

  // 押す前の見込み：{ breaks, leftAfterBreaks（撤退の分も引いたあとの budget.left。破らなければ、その操作のあとの残り） }
  binds.preview = function (state, scene) {
    const breaks = binds.breaks(state, scene);
    return { breaks, leftAfterBreaks: Dopa.money.left(binds.withBreaks(state, breaks).money) };
  };

  // 確定：撤退を state に入れる。state を書き換える（呼んだ側は複製した state を渡す）。戻り：breaks
  binds.settle = function (state, scene) {
    const breaks = binds.breaks(state, scene);
    Object.assign(state, binds.withBreaks(state, breaks));
    return breaks;
  };

  // ---------------------------------------------------------------------------
  // 文
  // ---------------------------------------------------------------------------

  // 縛りの文（指名は歌手の名前を入れる）
  binds.textOf = function (state, b) {
    const t = cfg().bindTexts;
    const fill = Dopa.calendar.fill;
    if (b.key === 'nominate') return fill(t.nominate, { name: nameOf(state, b.singerId) });
    if (b.key === 'castCount') return fill(t.castCount, { label: b.label, value: b.value });
    return fill(t.stageBan, { stage: Dopa.money.stageOption(b.stage).name });
  };

  // そのスポンサーの縛りをつないだ1行（なければ「なし」）
  binds.lineOf = function (state, sponsorId) {
    const t = cfg().bindTexts;
    return binds.of(state, sponsorId).map((b) => binds.textOf(state, b)).join(t.sep) || t.none;
  };

  // 今年の方針に出す、いま効いている縛り（view の policy.binds）：{ sponsorId, key, text, screens（その縛りが効く画面の phase）} と、
  // 指名なら singerId・slot（いつも null。nomineeOf の注）・off（指名の歌手がプレイヤーのせいでなく来なくなったので、もう判定しない）・offText（その短い文。
  // off でなければ null）、出演の要求なら genres・tiers（条件がなければ空）・value・count（いま当てはまる組数。発表の判定と同じ countOf。声がけした歌手は
  // 打診を開いたときに出場者に入るので、それより前（出場者がまだいない）は、声がけした歌手を足して数える）
  binds.policyRows = function (state) {
    const booked = state.cast.length ? [] : state.singers.filter((s) => Dopa.booking.isBooked(state, s.id));
    return binds.active(state).map((b) => {
      const row = { sponsorId: b.sponsorId, key: b.key, text: binds.textOf(state, b), screens: cfg().bindScreens[b.key].slice() };
      if (b.key === 'nominate') {
        const away = binds.awayOf(state, b.singerId);
        Object.assign(row, { singerId: b.singerId, slot: null, off: away !== null, offText: away ? cfg().bindTexts.off[away] : null });
      }
      if (b.key === 'castCount') Object.assign(row, { genres: b.genres.slice(), tiers: b.tiers.slice(), value: b.value, count: binds.countOf(state, b, booked) });
      return row;
    });
  };

  // 禁止の演出が選べない理由
  binds.banReason = function (b) {
    return Dopa.calendar.fill(cfg().bindTexts.banReason, { name: Dopa.money.sponsor(b.sponsorId).name });
  };

  Dopa.binds = binds;
})(typeof globalThis !== 'undefined' ? globalThis : this);
