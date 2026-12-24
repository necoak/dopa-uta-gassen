'use strict';
// スポンサーの縛り（企画書15.6・16.6・16.7「スポンサーの縛り」、docs/api.md 12.5・11.5。D-065・D-074 (b3)(b4)。T-707）。Dopa.binds。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。本筋の乱数（state.rng）を引かない。
// 数値と文はすべて config.sponsor（options[].binds・industryFit・nominate・bindTexts）から読む。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   binds = [{ sponsorId, key, … }]   今年の縛り（並びは config.sponsor.options の並び、社の中は binds の並び。年の始めに []）
//     { sponsorId, key: 'nominate', singerId, slot }            指名の歌手と枠（config.booking.slots のキー。枠を問わなければ null）
//     { sponsorId, key: 'castCount', genres, tiers, label, value }   出演の要求（value は今年の値。genres・tiers は条件がなければ空の配列）
//     { sponsorId, key: 'stageBan', stage }                     演出の禁止
//   スポンサー営業を開いたとき draw が全社の分（急ぎの代わり spare を除く）を入れ、閉じるときに契約した社の分だけを残す（active）。
//   撤退したスポンサー（不祥事）の分は、その場で消える
//
// 企画書の文 → 式（7E7）：
//   16.7「縛りは3種類。指名・出演の要求・演出の禁止」 → config.sponsor.options[].binds の key
//   15.6「協賛が大きいほどきつい」「協賛のいちばん大きいスポンサーに付ける（トリか大トリ）」 → config.sponsor の頭の注（s1 だけ slots がある）
//   15.6「業種に合いそうな歌手から抽選で決まる（ギャラが高め、または安定度が低めの人に寄せる）」 → drawNominee（industryFit・nominate.weights）
//   15.6「指名の歌手の名前も契約の前に見せる」 → 抽選は契約のときではなく、スポンサー営業を開いたとき（D-065 (13)）
//   16.6「この歌手をこの枠に声がけしろ」 → nominations（契約した社 → 歌手 → 枠の表。ここの1か所）。声がけ会議を開いたときの選択は booking.recommend が引く
//   15.6「その演出は選べない（理由を出す）。破りようのない縛り」 → stageBan・banReason（money.stageChoices・recommendStage が見る）
//   「満たせない縛りを出さない」（docs/api.md 11.5「castCount の値の上限」） → draw の castCount
//   破ったかの判定（声がけの確定・取り消し・発表・曲順）と、撤退・予算の差し引きは T-707 の2回目で足す（いまは縛りを破っても何も起きない）
//
// 乱数：指名の歌手と枠は、シードと年とスポンサーの id から作った別の流れ（growth.announcePlan と同じ作り）で決める。
//   流れの中で引く順：weighted（だれを。候補は顔ぶれの並び）→ 枠の候補があれば pick（どの枠）。
//   同じ人・同じ枠を2社に出さないように、config の並びで前の社が引いたあとの残りから引く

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

  // 指名の歌手と枠：{ singerId, slot } | null（指名できる歌手がいない）。声がけで選べない歌手（去年の約束を破られた歌手）は指名しない
  // （企画書15.6「プレイヤーのせいでないときは破ったことにしない」：守れない指名を出さない）
  function drawNominee(state, sponsor, bind, taken) {
    const free = state.singers.filter((s) => !taken.some((x) => x.singerId === s.id) && Dopa.booking.reasonOf(state, s.id) === null);
    const fits = free.filter((s) => binds.fitsIndustry(s, sponsor.industry));
    const pool = fits.length ? fits : free;
    if (!pool.length) return null;
    const rng = Dopa.rng.create(Dopa.rng.toSeed([cfg().nominate.stream, Number(state.seed) >>> 0, state.year, sponsor.id].join(':')));
    const singerId = rng.weighted(pool, binds.weightOf).id;
    const slots = (bind.slots || []).filter((k) => !taken.some((x) => x.slot === k));
    return { singerId, slot: slots.length ? rng.pick(slots) : null };
  }

  // 今年の全社の縛り（頭の注の形。state は書き換えない）
  binds.draw = function (state) {
    const out = [];
    const taken = [];
    for (const sponsor of cfg().options) {
      if (sponsor.spare) continue;
      for (const b of sponsor.binds) {
        if (b.key === 'nominate') {
          const x = drawNominee(state, sponsor, b, taken);
          if (!x) continue;
          taken.push(x);
          out.push({ sponsorId: sponsor.id, key: b.key, singerId: x.singerId, slot: x.slot });
        } else if (b.key === 'castCount') {
          const value = Math.min(b.value, state.singers.filter((s) => binds.counts(b, s)).length - 1);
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

  // そのスポンサーの指名の歌手：{ singerId, slot } | null（view の sponsor.options[].nominee）
  binds.nomineeOf = function (state, sponsorId) {
    const b = binds.of(state, sponsorId).find((x) => x.key === 'nominate');
    return b ? { singerId: b.singerId, slot: b.slot } : null;
  };

  // 契約した社 → 歌手 → 枠の表：[{ sponsorId, singerId, slot, place }]（config の社の並び）。**指名をどの枠に入れるかは、ここだけで決める**
  // （声がけ会議を開いたときの選択（booking.recommend）が引く。枠ごとに候補を出す画面を作るときも、ここから引く）。
  //   slot  … 縛りの枠（守らないと破ったことになる枠。枠を問わなければ null）
  //   place … 入れておく枠：slot があればその枠。なければ、テーマに合う歌手はイベント枠、ほか（とイベント枠が埋まっていたとき）は nominate.place の空いている最初の枠
  binds.nominations = function (state) {
    const rows = binds.active(state).filter((b) => b.key === 'nominate').map((b) => ({ sponsorId: b.sponsorId, singerId: b.singerId, slot: b.slot, place: b.slot }));
    const theme = state.choices.theme ? Dopa.money.theme(state.choices.theme) : null;
    const feature = Dopa.config.booking.featureSlot;
    const used = (key) => rows.some((x) => x.place === key);
    for (const x of rows) {
      if (x.place) continue;
      const fits = Dopa.singers.themeFit(state.singers.find((s) => s.id === x.singerId), theme);
      x.place = fits && !used(feature) ? feature : cfg().nominate.place.find((key) => !used(key));
    }
    return rows;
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
  // 文
  // ---------------------------------------------------------------------------

  // 縛りの文（指名は歌手の名前を入れる）
  binds.textOf = function (state, b) {
    const t = cfg().bindTexts;
    const fill = Dopa.calendar.fill;
    if (b.key === 'nominate') {
      const slot = b.slot ? Dopa.booking.slotOf(b.slot) : null;
      return fill(slot ? t.nominateSlot : t.nominate, { name: nameOf(state, b.singerId), slot: slot ? slot.label : '' });
    }
    if (b.key === 'castCount') return fill(t.castCount, { label: b.label, value: b.value });
    return fill(t.stageBan, { stage: Dopa.money.stageOption(b.stage).name });
  };

  // そのスポンサーの縛りをつないだ1行（なければ「なし」）
  binds.lineOf = function (state, sponsorId) {
    const t = cfg().bindTexts;
    return binds.of(state, sponsorId).map((b) => binds.textOf(state, b)).join(t.sep) || t.none;
  };

  // 禁止の演出が選べない理由
  binds.banReason = function (b) {
    return Dopa.calendar.fill(cfg().bindTexts.banReason, { name: Dopa.money.sponsor(b.sponsorId).name });
  };

  Dopa.binds = binds;
})(typeof globalThis !== 'undefined' ? globalThis : this);
