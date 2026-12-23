'use strict';
// 勝手に起きるトラブルと降板の手当て（企画書2節「勝手に起きるもの」・3節「安定度」・5節「スロットの役」・10節「権利」、D-013、
// docs/api.md 4.3節・5節・6節・7節の trouble。T-107）。Dopa.trouble。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数は呼んだ側（uta.js の rollRandom）の Dopa.rng を使う。
// 数値と文はすべて config.trouble（と offer.fees・money.lineLabels・cast）から読む。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   trouble     = { singerId, team, kind } | null           いま開いている降板（phase trouble のあいだ）。team は出場歌手の発表の前は null
//   dropouts    = [{ singerId, kind, day, choice, subId }]   今年の降板（手当てを決めた順）。降板した歌手は、その年はもう出ない
//                                                           （出場者・組・曲順から外れ、代役の候補・ケチ進行の替わりの歌手にもならない）
//   dropoutYears = [year]                                   降板が起きた年（年をまたいで残す。企画書 I1。sim は今年の dropouts でも数えられる）
//   happened.heavy                                          今年の重いトラブルの回数（config.trouble.heavy.maxPerYear まで。打診のあとの活動自粛も数える）
//   suspended   = [{ singerId, day, before }]                今年、活動自粛になった歌手（起きた順。年の始めは []。T-706）。before は打診の前か
//
// 活動自粛（企画書16.5・16.7 の「謹慎」。docs/api.md 12.4 (x1)。D-074 (b10)(b15)・D-075 H3。T-706）。16節の文 → 式（7E7）：
//   16.7「起きる相手は声がけした歌手と出場が決まった歌手」 → suspendOn（打診の前は state.bookings、打診のあとは state.cast の歌手だけを見る）
//   16.5「『お騒がせ』の持ち味ほど起きやすい」 → suspendPlan の確率 × traits の effect.suspension
//   16.7「打診の前は止めない知らせ（枠が空く）」 → suspendBefore（uta.js の doAdvance の (1.4)）と、頼める歌手から外す casting.available・statusOf
//   16.7「打診のあとは降板の画面（代役の候補3人）」 → suspendAfter（state.trouble を書く。手当ては降板と同じ candidates・resolve）
//   16.5「払った声がけ料は戻らない」・16.7「残りは払わない」 → booking.drop（refundDeposit なし。打診の前は suspendBefore、あとは resolve が呼ぶ）
//   16.5「約束を破ったことにはしない」 → 調整費・違約金・機嫌・grudges に触らない（booking.release を通らない）
//   16.7「I1 に数えるのは打診のあとだけ」 → dropoutYears・happened.heavy・dropouts に入れるのは suspendAfter・resolve だけ
//   活動自粛になった歌手は、その年はもう引退宣言をしない（growth.announceOn。うわさのとおり次の年の始めに引退する）・勢いの上下が起きない（uta.js の (4)）
//
// 乱数を引く順（uta.js の rollRandom の (d)(e)。どちらかが起きたら、その日はそこで終わる）：
//   (d) 軽いトラブル：chance(light.prob) → 起きたら weighted（出場者の誰か。重み lightWeight。T-616 までは pick で、重みがみな 1 なら同じ人）→ weighted（kinds.light の prob）→ tabloid なら between（lightBuzzDelta）
//   (e) 重いトラブル：今年 maxPerYear 回より少なければ chance(dayChance) → 起きたら weighted（誰に。risk の重み）→ weighted（kinds.heavy の prob。0 のもの＝活動自粛は除く）
//   活動自粛（T-706）：本筋の乱数（state.rng）を引かない。シードと年と歌手の id から作った別の流れ（growth.announcePlan と同じ作り）で、
//       引く順は chance(rate × 持ち味) → pick（起きる日）。だから遊び方で変わるのは「その日に声がけしているか・出場者か」だけ。
//       打診の前の分は、本筋の乱数の引く順を変えない。打診のあとの分は、画面が開くので、その日の (a)〜(e) と勢いの上下を引かない
//   shrink・substitute：乱数を引かない
//
// 曲順（T-108）が state.order にあれば、降板した歌手の枠を消す（shrink）か、代役に替える（substitute）。
// state.order の形は T-108 で「出る順の歌手の id の文字列の配列」に決まった（show.js の頭の注）。dropFromOrder は singerId を持つオブジェクトも扱える。
// 枠が消えたときの時刻は、残りの数で割り直す（show.times）。トリ・大トリはいつも最後の2組。
// ケチ進行の「歌手を安い歌手に替える」（money.applyCut）も、曲順があれば dropFromOrder で同じ位置に入れる

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const trouble = {};

  function cfg() {
    return Dopa.config.trouble;
  }

  // 1人の歌手の1日の重いトラブルの起きやすさ（config.trouble.heavy の頭の注の式）
  trouble.risk = function (singer) {
    const h = cfg().heavy;
    const v = h.base + (h.stability.mid - singer.stability) * h.stability.per + (singer.buzz - h.buzz.mid) * h.buzz.per;
    return Dopa.util.clamp(v, h.min, h.max);
  };

  // 出場者（state.cast の並び）の歌手のオブジェクト
  trouble.castSingers = function (state) {
    return state.cast.map((c) => state.singers.find((s) => s.id === c.id)).filter(Boolean);
  };

  // その日に重いトラブルが起きる確率（出場者の risk の合計を dayCap で頭打ち）
  trouble.dayChance = function (state) {
    const sum = trouble.castSingers(state).reduce((a, s) => a + trouble.risk(s), 0);
    return Math.min(cfg().heavy.dayCap, sum);
  };

  // 今年降板した歌手の id
  trouble.droppedIds = function (state) {
    return (state.dropouts || []).map((d) => d.singerId);
  };

  // 起きうる期間か（打診を閉じたあと、本番の前の日まで）
  trouble.inPeriod = function (state, day) {
    const showDay = Dopa.calendar.dayIndex(Dopa.config.calendar.eventDates.show);
    return state.done.includes('offer') && day < showDay && state.cast.length > 0;
  };

  // 軽いトラブルが誰に起きるかの重み（T-617。企画書15.2a「お騒がせ」。docs/api.md 11.7 (u3)）：1、お騒がせなら × effect.weight
  trouble.lightWeight = function (singer) {
    const e = Dopa.singers.effectOf(singer, 'scandal');
    return e && typeof e.weight === 'number' ? e.weight : 1;
  };

  // 週刊誌の報道で話題性の上がり幅に足す分（T-617。お騒がせなら effect.buzz、ほかは 0）
  trouble.tabloidBonus = function (singer) {
    const e = Dopa.singers.effectOf(singer, 'scandal');
    return e && typeof e.buzz === 'number' ? e.buzz : 0;
  };

  // 軽いトラブルの抽選（(d)）。起きたら state.singers の話題性を書き換え、{ item } を返す。起きなければ null
  trouble.rollLight = function (state, rng, day) {
    const c = cfg();
    if (!rng.chance(c.light.prob)) return null;
    // 誰に起きるか：出場者の並びで、重み lightWeight（持ち味のない歌手はみな 1。T-617）。重みがみな 1 なら T-616 までの pick と同じ歌手になる
    // （weighted も next() を1回引き、整数の重みの引き算は丸めが出ないので、floor(next() × 人数) 番目と同じ）
    const castList = state.cast.map((x) => state.singers.find((y) => y.id === x.id) || { id: x.id });
    const id = rng.weighted(castList, (x) => trouble.lightWeight(x)).id;
    const s = state.singers.find((x) => x.id === id);
    const kind = rng.weighted(c.kinds.light);
    const fill = Dopa.calendar.fill;
    let text;
    if (kind.key === 'tabloid') {
      const range = Dopa.config.singer.statRange.buzz;
      const before = s.buzz;
      // T-617：お騒がせは、話題性の上がり幅に effect.buzz を足す（乱数の数は同じ）
      const after = Dopa.util.clamp(before + rng.between(c.lightBuzzDelta[0], c.lightBuzzDelta[1]) + trouble.tabloidBonus(s), range[0], range[1]);
      s.buzz = after;
      text = after !== before ? fill(c.texts.tabloidBuzz, { name: s.name, before, after }) : fill(c.texts.tabloid, { name: s.name });
    } else {
      text = fill(c.texts[kind.key], { name: s.name });
    }
    return { item: Dopa.calendar.feedItem(day, 'trouble', text) };
  };

  // 重いトラブルの抽選（(e)）。起きたら state.trouble と happened.heavy を書き、{ key: 'trouble', detail } を返す。起きなければ null
  trouble.rollHeavy = function (state, rng) {
    const c = cfg();
    if ((state.happened.heavy || 0) >= c.heavy.maxPerYear) return null;
    if (!rng.chance(trouble.dayChance(state))) return null;
    const s = rng.weighted(trouble.castSingers(state), (x) => trouble.risk(x));
    const kind = rng.weighted(c.kinds.heavy.filter((k) => k.prob > 0)); // 活動自粛（prob 0）はここでは出ない（T-706。suspendOn）
    return openTrouble(state, s.id, kind.key);
  };

  // 降板の画面を開く（重いトラブルと、打診のあとの活動自粛）。state.trouble・happened.heavy・dropoutYears を書き、{ key: 'trouble', detail } を返す
  function openTrouble(state, singerId, kind) {
    const team = state.cast.find((x) => x.id === singerId).team || null;
    state.happened.heavy = (state.happened.heavy || 0) + 1;
    state.trouble = { singerId, team, kind };
    if (!state.dropoutYears.includes(state.year)) state.dropoutYears.push(state.year);
    return { key: 'trouble', detail: { singerId, team, kind } };
  }

  // ---------------------------------------------------------------------------
  // 活動自粛（T-706。頭の注）
  // ---------------------------------------------------------------------------

  // その歌手が今年活動自粛になる確率（config の rate。お騒がせなら × effect.suspension）
  trouble.suspendChance = function (singer) {
    const e = Dopa.singers.effectOf(singer, 'scandal');
    return cfg().suspension.rate * (e && typeof e.suspension === 'number' ? e.suspension : 1);
  };

  // 今年その歌手が活動自粛になる日（ならなければ null）。声がけ・出場にかかわらず決まる。予定のイベントの日は選ばない。state.rng を引かない
  trouble.suspendPlan = function (state, singer) {
    const c = cfg().suspension;
    const rng = Dopa.rng.create(Dopa.rng.toSeed([c.stream, Number(state.seed) >>> 0, state.year, singer.id].join(':')));
    if (!rng.chance(trouble.suspendChance(singer))) return null;
    const cal = Dopa.calendar;
    const days = [];
    for (let day = cal.dayIndex(c.from); day <= cal.dayIndex(c.to); day += 1) if (!cal.eventOn(day)) days.push(day);
    return rng.pick(days);
  };

  // 今年、活動自粛になった歌手か（今年はもう出ない）
  trouble.isSuspended = function (state, singerId) {
    return (state.suspended || []).some((x) => x.singerId === singerId);
  };

  // その日に活動自粛になる歌手（ids の中。1日に1人まで：同じ日に2人が当たったら、顔ぶれの並びの先頭の1人だけ）を state.suspended に入れて返す。いない・今年の上限に届いていれば null
  function suspendOn(state, day, ids, before) {
    if (state.suspended.length >= cfg().suspension.maxPerYear) return null;
    const s = state.singers.find((x) => ids.includes(x.id) && !trouble.isSuspended(state, x.id) && trouble.suspendPlan(state, x) === day);
    if (s) state.suspended.push({ singerId: s.id, day, before });
    return s || null;
  }

  // 打診の前（声がけ会議を閉じたあと、打診の日の前の日まで）：声がけした歌手が活動自粛になる。声がけから外し（声がけ料は戻らない・残りは払わない）、
  // 止めない知らせを返す。戻り：{ item（履歴の行。目立たせる）, event（suspended の中身） } | null。state を書き換える（呼んだ側は複製した state を渡す）
  trouble.suspendBefore = function (state, day) {
    const offerDay = Dopa.calendar.dayIndex(Dopa.config.calendar.eventDates.offer);
    if (!state.done.includes('booking') || state.done.includes('offer') || day >= offerDay) return null;
    const s = suspendOn(state, day, state.bookings.map((b) => b.singerId), true);
    if (!s) return null;
    const { booking, delta } = Dopa.booking.drop(state, s.id);
    const text = Dopa.calendar.fill(cfg().texts.suspended, { name: s.name, deposit: booking.deposit, rest: booking.rest });
    const item = Object.assign(Dopa.calendar.feedItem(day, 'trouble', text, delta), { alert: true });
    return { item, event: { singerId: s.id, day, booked: true, before: true, delta } };
  };

  // 打診のあと（重いトラブルと同じ期間・同じ年の上限）：出場者が活動自粛になり、降板の画面を開く。お金が動くのは手当て（resolve）のとき。
  // 戻り：{ key: 'trouble', detail, event } | null。state を書き換える（呼んだ側は複製した state を渡す）
  trouble.suspendAfter = function (state, day) {
    if (!trouble.inPeriod(state, day) || (state.happened.heavy || 0) >= cfg().heavy.maxPerYear) return null;
    const s = suspendOn(state, day, state.cast.map((c) => c.id), false);
    if (!s) return null;
    const event = { singerId: s.id, day, booked: Dopa.booking.isBooked(state, s.id), before: false, delta: 0 };
    return Object.assign(openTrouble(state, s.id, 'suspension'), { event });
  };

  // 代役の候補（docs/api.md 5節「代役の候補（M5。T-521）」、企画書の「歌手のトラブル」の行、D-061〜D-063）。
  // もと：出場していない・断っていない・今年降板していない・活動自粛（T-706）でない・引退を宣言していない歌手（Dopa.casting.standIns。T-705）。払えるかでは絞らない（残りが0を割ればケチ進行）。
  // config.trouble.substitute.kinds の枠の順に1人ずつ選び、先の枠で選んだ人はあとの枠で選ばない：
  //   cheap   安く済む人：提示の額（substitute.fee）の安い順（同じなら人気の高い順、顔ぶれの並び）の先頭（T-521 より前の候補の1人目と同じ人）
  //   popular 人気のある人：人気のいちばん高い人（同じなら額の安い順、顔ぶれの並び）
  //   fill    穴を埋める人：まだ選ばれていない人のうち、降板した歌手といちばん強く届く世代（Dopa.singers.mainGen）が同じ人か、ジャンルが同じ人。
  //           並び：世代が同じ人を先 → ジャンルも同じ人を先 → 降板した歌手のいちばん強く届く世代への reach の大きい順 → cheap と同じ並び
  //   spare   ほかに頼める人：cheap・popular の人がすでに選ばれていた（重なり）か、fill に当てはまる人がいない（state.trouble が null も）ときの埋め。
  //           まだ選ばれていない人のうち cheap と同じ並びの先頭。いなければその枠から後は出さない（候補が substitute.candidates 人より少なくなる）
  // 数は substitute.candidates 人。kinds より多ければ残りは spare。並びは枠の順。
  // 戻り：[{ singer, fee, kind }]（fee は提示の額、kind は 'cheap'・'popular'・'fill'・'spare'）。乱数を引かない。state を書き換えない
  trouble.candidates = function (state) {
    const K = Dopa.casting;
    const S = Dopa.singers;
    const sub = cfg().substitute;
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    const byCheap = (a, b) => a.fee - b.fee || b.singer.popularity - a.singer.popularity || index[a.singer.id] - index[b.singer.id];
    const byPopular = (a, b) => b.singer.popularity - a.singer.popularity || a.fee - b.fee || index[a.singer.id] - index[b.singer.id];
    const pool = K.standIns(state).map((s) => ({ singer: s, fee: K.amountOf(s, sub.fee) }));
    const cheapOrder = pool.slice().sort(byCheap);
    const t = state.trouble;
    const out = t ? state.singers.find((s) => s.id === t.singerId) : null;
    const taken = {};
    const free = (c) => !taken[c.singer.id];
    const head = (list) => (list.length ? list[0] : null);
    // 枠ごとの選び方。null は「該当なし・重なり」（spare で埋める）
    const pickers = {
      // cheap・popular は、もと全体の並びの先頭の人。その人が先の枠ですでに選ばれていれば重なり（kinds を並べ替えたときも同じ形）
      cheap: () => head(cheapOrder.slice(0, 1).filter(free)),
      popular: () => head(pool.slice().sort(byPopular).slice(0, 1).filter(free)),
      fill: () => {
        if (!out) return null;
        const g = S.mainGen(out);
        const sameGen = (c) => S.mainGen(c.singer) === g;
        const sameGenre = (c) => c.singer.genre === out.genre;
        const fits = pool.filter((c) => free(c) && (sameGen(c) || sameGenre(c)));
        return head(fits.sort((a, b) => sameGen(b) - sameGen(a) || sameGenre(b) - sameGenre(a) || b.singer.reach[g] - a.singer.reach[g] || byCheap(a, b)));
      },
    };
    const result = [];
    for (let i = 0; i < sub.candidates; i += 1) {
      const slot = sub.kinds[i];
      let pick = slot && pickers[slot.key] ? pickers[slot.key]() : null;
      let kind = slot ? slot.key : 'spare';
      if (!pick) {
        pick = head(cheapOrder.filter(free));
        kind = 'spare';
      }
      if (!pick) break;
      taken[pick.singer.id] = true;
      result.push({ singer: pick.singer, fee: pick.fee, kind });
    }
    return result;
  };

  // 曲順から降板した歌手を消す（toId が null）か、代役に替える（T-108 の曲順の形に合わせる。頭の注）
  trouble.dropFromOrder = function (state, fromId, toId) {
    if (!Array.isArray(state.order)) return;
    const idOf = (x) => (typeof x === 'string' ? x : x && x.singerId);
    if (toId === null) {
      state.order = state.order.filter((x) => idOf(x) !== fromId);
      return;
    }
    state.order = state.order.map((x) => {
      if (idOf(x) !== fromId) return x;
      return typeof x === 'string' ? toId : Object.assign({}, x, { singerId: toId });
    });
  };

  // 降板の手当て（shrink：subId が null。substitute：subId は候補の1人）。state を書き換える（呼んだ側は複製した state を渡す）。
  // 戻り：{ summary, delta }（delta は予算の増減。eventClosed・履歴に使う）
  trouble.resolve = function (state, subId) {
    const c = cfg();
    const m = Dopa.money;
    const fill = Dopa.calendar.fill;
    const labels = Dopa.config.money.lineLabels;
    const t = state.trouble;
    const out = state.singers.find((s) => s.id === t.singerId);
    const kindLabel = (Dopa.util.find(c.kinds.heavy, t.kind) || { label: '' }).label;
    const i = state.cast.findIndex((x) => x.id === t.singerId);
    const entry = state.cast[i];
    let delta = 0;
    // T-703（企画書16.7・16.5。D-075 H3）：声がけした歌手なら、声がけ料は戻らず、取り分けた残りは払わない（booking.drop の1か所の決まり）
    if (entry.booked) delta = Dopa.booking.drop(state, entry.id).delta;
    let money = state.money;
    // T-705：引退を宣言した歌手に約束した無理な演出の代金（行 farewellStage）は戻らない（セットはもう作っている）。戻るのはギャラだけ
    if (c.refundDropped) {
      money = m.withoutLine(money, 'singer', entry.id);
      delta = m.round(delta + entry.fee);
    }
    let summary;
    if (subId === null) {
      state.cast.splice(i, 1);
      trouble.dropFromOrder(state, entry.id, null);
      summary = fill(c.texts.shrink, { name: out.name, kind: kindLabel });
    } else {
      const sub = state.singers.find((s) => s.id === subId);
      const amount = Dopa.casting.amountOf(sub, c.substitute.fee);
      // 代役は降板した歌手の組と並びの位置に入る（組がまだなければ null。docs/api.md 4.3節・5節）
      state.cast[i] = { id: sub.id, fee: amount, feeKey: c.substitute.fee, team: entry.team };
      trouble.dropFromOrder(state, entry.id, sub.id);
      money = m.withLines(money, [], [{ key: 'singer', id: sub.id, label: fill(labels.singer, { name: sub.name }), value: amount }]);
      delta = m.round(delta - amount);
      summary = fill(c.texts.substitute, { name: out.name, kind: kindLabel, sub: sub.name, amount });
    }
    state.money = money;
    state.dropouts.push({ singerId: t.singerId, kind: t.kind, day: state.day, choice: subId === null ? 'shrink' : 'substitute', subId });
    state.trouble = null;
    return { summary, delta };
  };

  Dopa.trouble = trouble;
})(typeof globalThis !== 'undefined' ? globalThis : this);
