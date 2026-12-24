'use strict';
// 声がけ（企画書16.2・16.3・16.4・16.7、docs/api.md 12.2・12.3。D-073〜D-078。T-703・T-704）。Dopa.booking。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。**乱数を引かない**（声がけは断られない。返事のスロットがない）。
// 数値と文はすべて config（booking・recommend.preselect・money.lineLabels・feedTexts）から読む。config.sim と sim.js は読まない。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   bookings = [{ slot, singerId, base, deposit, rest, moved, mood }]   今年の声がけのうち、いま生きている約束（年の始めに []。声がけ会議の
//              proceed で入る。並びは config.booking.slots の並び）。base は年の初めの相場、deposit は声がけ料、rest は残り（どちらも億円。
//              約束の額で、あとから変えない＝急上昇で相場が上がっても同じ）。moved は枠を動かしたか、mood は機嫌の下がり（0 か負の数。
//              どちらも曲順の確定の move が書く。T-704）。
//              出られなくなった歌手（降板・取り消し（release）・T-705 の来ない引退・T-706 の活動自粛）は drop がここから外す
//   grudges  = [{ singerId, year }]                                     約束を破られた（外された）歌手と、その年（T-704。年をまたいで残す）。
//              その年は、もう頼めない（casting.available）。翌年は、声がけで選べず（holdsGrudge）打診も断りやすい（casting.refusal）。
//              その次の年には効かず、年をまたぐときに消す（carryGrudges。growth.nextYear が呼ぶ）
//   booking  = { draft: { <枠のキー>: singerId } } | null               phase booking のあいだ、選んでいる途中のもの（空の枠はキーがない。
//              キーの並びは config.booking.slots の並び）
//   money.spend の行（money.js）：booking（声がけ料）と bookingRest（残り）。どちらも id は歌手の id。
//              bookingRest は発表で払うまで pending: true（取り分け）。T-704：adjust（調整費）と bookingPenalty（違約金）も id は歌手の id
//
// 企画書16節の文 → 式（7E7）：
//   16.2「声がけの枠は6つ」「枠は曲順の位置を決める」 → config.booking.slots と Dopa.show.slotIndex（show.js。最初の曲順 show.initialOrder が使う）
//   16.2「全部埋めなくてよい」 → blockers はいつも空（uta.js の actions の先頭はいつも proceed）
//   16.2「声がけは歌手1組につき1つの枠」 → pick（ほかの枠にいれば移す。その枠にいた歌手は外れる）
//   16.2「打診のスロットは回さない」 → join（打診に入るときに出場者に入れるだけ）
//   16.2「開いたときにおすすめの声がけが選ばれた状態」 → recommend
//   16.6「スポンサーのゴリ押しは『この歌手をこの枠に声がけしろ』」 → recommend の (0)（だれをどの枠には binds.js の nominations。T-707）
//   16.2「『引く手あまた』など、声がけ料が高くなる持ち味」・16.7「持ち味」 → quote（effect.bookingRate）
//   16.2「テーマに合う歌手をイベント枠に入れると、本番での効き目が大きい」・16.7「その位置で歌う歌手がテーマに合えば、声がけしていなくても効く」
//        → config.booking.feature と show.js の isFeatureFit（出来は gradeProbs、視聴率は stageFor）
//   16.7「sim の2つの AI：声がけをする。自分から約束を破らない」 → sim.js の bookingWant・balancedOrder
//   16.3「声がけ料：年の初めの相場の3割ほど」・16.7「声がけの合計は年の初めの相場より少し安い」 → quote（depositRate・totalRate）
//   16.3「残り：本番の前（出場歌手の発表のとき）に払う」 → settle（取り分けた行を払ったことにする）
//   16.7「予算の残りは、発表で払う予定の残りを先に引いた数」 → withPicks（確定のときに bookingRest の行も使ったお金に入れる）
//   16.7「声がけした歌手が降板・謹慎したときは、声がけ料は戻らず、残りは払わない」・「（引退宣言で）来なかったときは声がけ料を戻す」
//        → withoutBooking・drop（お金の決まりはこの1か所。refundDeposit だけが違う）
//   16.7「ケチ進行の『安い歌手に替える』の相手に声がけした歌手は出ない」 → isBooked（money.js の singerPairs と casting.available が見る）
//   （ここから T-704）
//   16.3「声がけした歌手の枠（曲順の位置）を動かす → 調整費がかかり、機嫌が下がる」 → moves・withMoves（見込みも確定も同じ関数）・move。
//        動かしたか：曲順の確定のとき、その歌手が自分の枠の位置（show.slotIndex。いまの組の数で数える）にいない。判定はその1回だけ
//   16.3「本番の出来が下振れしやすい」 → moodOf と show.js の gradeProbs（shiftDown）
//   16.3「残りの払いが値上がりする」 → 調整費の rest × move.restRate（残りは発表で払い済みなので、別の行にしない。docs/api.md 12.3）
//   16.3「声がけした歌手を外す → 違約金（残りの払いの一部）」・16.7「外せるのは打診の画面だけ」 → releaseOf・release（uta.js の releaseBooking は phase offer だけ）
//   16.3「翌年の声がけ・打診で断りやすくなる」・16.7「翌年は声がけで選べず、打診も断りやすい」 → holdsGrudge（reasonOf・recommend・casting.refusal）
//   16.4「調整のお金と本番の出来への響きを、決める前に見せる」 → view の order.adjust・leftAfterAdjust・outlook（show.js の orderView）と
//        offer.rows[].release（uta.js の offerView）。どちらも確定と同じ関数から出す
//   16.5・16.7「謹慎・降板はプレイヤーのせいでないので、約束を破ったことにはしない」 → drop は調整費・違約金・機嫌・grudges に触らない（T-706：trouble.js の suspendBefore・resolve）。
//        枠が詰まっても、位置は曲順のいまの組の数で数えるので、動かしたことにならない
//   16.5「引退宣言」（T-705） → growth.js の頭の注（来ないときは drop の refundDeposit。大トリを求められて動いた歌手は、ふつうに動かしたのと同じ moves）
//   16.4「声がけしていない歌手が、年の途中で急に人気・勢いを上げる」 → calendar.js の rollAmbient（surge）
//   16.4「今年の話題」の上乗せ → show.js の頭の注（D-079）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const booking = {};

  function cfg() {
    return Dopa.config.booking;
  }

  function round(v) {
    return Dopa.money.round(v);
  }

  booking.slotOf = function (key) {
    return Dopa.util.find(cfg().slots, key);
  };

  // ---------------------------------------------------------------------------
  // お金（企画書16.3・16.7。docs/api.md 12.2）
  // ---------------------------------------------------------------------------

  // その歌手の声がけの額：{ base, deposit, rest }（億円。お金の桁で丸める）。
  //   base ＝ 年の初めの相場。相場が年の途中で動くのは急上昇だけで、急上昇は声がけ会議のあとにしか起きない（D-076 (2)）ので、
  //   声がけ会議のときの singer.fee と同じ（別に持たない）
  //   deposit ＝ base × depositRate、rest ＝ base × totalRate − deposit（合計が年の初めの相場の約 totalRate 倍）。
  //   持ち味「引く手あまた」は depositRate・totalRate の両方に effect.bookingRate を掛ける（D-074 (b15)）
  booking.quote = function (singer) {
    const c = cfg();
    const base = singer.fee;
    const sought = Dopa.singers.effectOf(singer, 'soughtAfter');
    const rate = sought && sought.bookingRate > 0 ? sought.bookingRate : 1;
    const deposit = round(base * c.depositRate * rate);
    const rest = Math.max(0, round(base * c.totalRate * rate - deposit));
    return { base, deposit, rest };
  };

  function lineLabel(key, name) {
    return Dopa.calendar.fill(Dopa.config.money.lineLabels[key], { name });
  }

  // 選んだ枠 → 声がけの行 [{ slot, singerId, base, deposit, rest, moved, mood }]（config.booking.slots の並び）
  booking.entriesOf = function (state, draft) {
    const out = [];
    for (const slot of cfg().slots) {
      const s = state.singers.find((x) => x.id === draft[slot.key]);
      if (s) out.push(Object.assign({ slot: slot.key, singerId: s.id }, booking.quote(s), { moved: false, mood: 0 }));
    }
    return out;
  };

  booking.totals = function (entries) {
    return { deposit: round(entries.reduce((a, b) => a + b.deposit, 0)), rest: round(entries.reduce((a, b) => a + b.rest, 0)) };
  };

  // 声がけを確定したあとの money（新しいオブジェクト）：声がけ料の行と、発表で払う残りを取り分けた行（pending）を使ったお金に入れる。
  // 確定（uta.js の closeBooking）と view の leftAfter が同じ関数を使う
  booking.withPicks = function (state, entries) {
    return Dopa.money.withLines(
      state.money,
      [],
      entries
        .map((b) => ({ key: 'booking', id: b.singerId, label: lineLabel('booking', nameOf(state, b.singerId)), value: b.deposit }))
        .concat(entries.map((b) => ({ key: 'bookingRest', id: b.singerId, label: lineLabel('bookingRest', nameOf(state, b.singerId)), value: b.rest, pending: true }))),
    );
  };

  // 発表の確定：取り分けた残りを払ったことにする（pending を外し、見出しを替える。額は変えないので budget.left は動かない）。
  // state を書き換える（呼んだ側は複製した state を渡す）。戻り：払った合計（億円）
  booking.settle = function (state) {
    let paid = 0;
    const spend = state.money.spend.map((x) => {
      if (x.key !== 'bookingRest' || !x.pending) return x;
      const s = state.singers.find((y) => y.id === x.id);
      paid += x.value;
      return { key: x.key, id: x.id, label: s ? lineLabel('bookingRestPaid', s.name) : x.label, value: x.value };
    });
    state.money = Object.assign({}, state.money, { spend });
    return round(paid);
  };

  // 声がけした歌手が出られなくなったときの money（新しいオブジェクト。お金の決まりはここだけ）：
  // 残り（bookingRest）の行を外す（払わない。発表のあとでも外す）。声がけ料（booking）の行は残す（戻らない）。
  // opts.refundDeposit が true のとき（引退宣言で来ない。T-705）だけ、声がけ料の行も外す（戻す）
  booking.withoutBooking = function (money, singerId, opts) {
    const m = Dopa.money.withoutLine(money, 'bookingRest', singerId);
    return opts && opts.refundDeposit ? Dopa.money.withoutLine(m, 'booking', singerId) : m;
  };

  // 声がけした歌手が出られなくなった（降板・T-704 の取り消し・T-705 の来ない引退・T-706 の活動自粛）：お金の行（withoutBooking）と
  // state.bookings から外す。出場者（state.cast）・曲順・違約金は呼んだ側が扱う。state を書き換える（呼んだ側は複製した state を渡す）。
  // 戻り：{ booking（外した行。声がけしていなければ null）, delta（budget.left が増えた分） }
  booking.drop = function (state, singerId, opts) {
    const i = state.bookings.findIndex((b) => b.singerId === singerId);
    if (i < 0) return { booking: null, delta: 0 };
    const before = Dopa.money.left(state.money);
    state.money = booking.withoutBooking(state.money, singerId, opts);
    const removed = state.bookings[i];
    state.bookings = state.bookings.filter((b, k) => k !== i);
    return { booking: removed, delta: round(Dopa.money.left(state.money) - before) };
  };

  // ---------------------------------------------------------------------------
  // 約束を破る（企画書16.3・16.4・16.7。docs/api.md 12.3。T-704）。どれも乱数を引かない
  // ---------------------------------------------------------------------------

  function nameOf(state, id) {
    const s = state.singers.find((x) => x.id === id);
    return s ? s.name : id;
  }

  // その声がけの枠を動かしたときの調整費（億円）：move.fixed ＋ 残り × move.restRate。曲順の見込み・確定と、引退を宣言した歌手が大トリを
  // 求めたときの見込み（casting.displacesOf。T-705）が同じ式を使う
  booking.adjustCostOf = function (b) {
    const m = cfg().move;
    return round(m.fixed + b.rest * m.restRate);
  };

  // いまの曲順のまま確定したら「動かした」になる歌手：[{ singerId, slot, cost, mood }]（state.bookings の並び）。
  // cost は調整費（億円。adjustCostOf）、mood は確定したあとの機嫌。曲順がなければ空
  booking.moves = function (state) {
    const order = state.order || [];
    return state.bookings
      .filter((b) => order.includes(b.singerId) && order.indexOf(b.singerId) !== Dopa.show.slotIndex(b.slot, order.length))
      .map((b) => ({ singerId: b.singerId, slot: b.slot, cost: booking.adjustCostOf(b), mood: b.mood - 1 }));
  };

  booking.moveCost = function (moves) {
    return round(moves.reduce((a, x) => a + x.cost, 0));
  };

  // 調整費を払い、機嫌が下がったあとの state（浅い写し。もとの state は書き換えない）。moves が空なら渡した state のまま。
  // 確定（move）と、見込み（show.js の orderView の leftAfterAdjust・outlook）が同じ関数を使う
  booking.withMoves = function (state, moves) {
    if (!moves.length) return state;
    const lines = moves.map((x) => ({ key: 'adjust', id: x.singerId, label: lineLabel('adjust', nameOf(state, x.singerId)), value: x.cost }));
    return Object.assign({}, state, {
      money: Dopa.money.withLines(state.money, [], lines),
      bookings: state.bookings.map((b) => {
        const x = moves.find((y) => y.singerId === b.singerId);
        return x ? Object.assign({}, b, { moved: true, mood: x.mood }) : b;
      }),
    });
  };

  // 曲順の確定：動かした歌手の調整費と機嫌を入れる。state を書き換える（呼んだ側は複製した state を渡す）。戻り：moves
  booking.move = function (state) {
    const moves = booking.moves(state);
    const next = booking.withMoves(state, moves);
    state.money = next.money;
    state.bookings = next.bookings;
    return moves;
  };

  // その歌手の機嫌（0 か負の数。声がけしていなければ 0）
  booking.moodOf = function (state, singerId) {
    const b = (state.bookings || []).find((x) => x.singerId === singerId);
    return b ? b.mood : 0;
  };

  // 打診の画面で声がけを取り消せるか：声がけした出場者で、取り消したあとも残りの枠を頼める歌手で埋められる
  // （casting.js の頭の注「どんな打診の並びでも出場者がそろう」を守るため、頼める歌手が残りの枠より多いときだけ）
  booking.canRelease = function (state, singerId) {
    return booking.isBooked(state, singerId) && state.cast.some((c) => c.id === singerId && c.booked) && Dopa.casting.slack(state) >= 1;
  };

  // 取り消したあとの money と違約金：{ penalty, money }。違約金の行を足し、取り分けた残りの行を外す（声がけ料の行は残す＝戻らない）
  function released(state, b) {
    const penalty = round(b.rest * cfg().release.rate);
    const line = { key: 'bookingPenalty', id: b.singerId, label: lineLabel('bookingPenalty', nameOf(state, b.singerId)), value: penalty };
    return { penalty, money: Dopa.money.withLines(booking.withoutBooking(state.money, b.singerId), [], [line]) };
  }

  // 「いま取り消したら」の見込み（view の offer.rows[].release）：{ penalty, leftAfter, breaks, leftAfterBreaks } | null（取り消せない）。
  // 取り消し（release）と同じ関数を浅い写しにかけて数える（release は state の中身を差し替えるだけで、中を書き換えない）。
  // leftAfter は違約金まで、breaks・leftAfterBreaks はスポンサーの縛りを破って降りられる分まで（T-707。binds.preview）
  booking.releaseOf = function (state, singerId) {
    if (!booking.canRelease(state, singerId)) return null;
    const after = Object.assign({}, state);
    const { penalty } = booking.release(after, singerId);
    return Object.assign({ penalty, leftAfter: Dopa.money.left(after.money) }, Dopa.binds.preview(after, 'release'));
  };

  // 声がけを取り消す：お金（released）・約束（drop）・出場者から外し、grudges に入れる。state を書き換える（呼んだ側は複製した state を渡す）。
  // 戻り：{ slot, penalty, rest（払わなくなった残り）, delta（budget.left の増減） }
  booking.release = function (state, singerId) {
    const before = Dopa.money.left(state.money);
    const r = released(state, state.bookings.find((b) => b.singerId === singerId));
    const removed = booking.drop(state, singerId).booking;
    state.money = r.money;
    state.cast = state.cast.filter((c) => c.id !== singerId);
    state.grudges = (state.grudges || []).concat([{ singerId, year: state.year }]);
    return { slot: removed.slot, penalty: r.penalty, rest: removed.rest, delta: round(Dopa.money.left(state.money) - before) };
  };

  function grudgeIn(state, singerId, year) {
    return (state.grudges || []).some((g) => g.singerId === singerId && g.year === year);
  }

  // 今年、声がけを取り消した歌手か（今年はもう頼めない）
  booking.isReleased = function (state, singerId) {
    return grudgeIn(state, singerId, state.year);
  };

  // 去年の約束を破られた歌手か（翌年だけ：声がけで選べない・打診を断りやすい。D-074 (b7)）
  booking.holdsGrudge = function (state, singerId) {
    return grudgeIn(state, singerId, state.year - 1);
  };

  // 声がけで選べない理由（選べるなら null。view の booking.rows[].reason）
  booking.reasonOf = function (state, singerId) {
    return booking.holdsGrudge(state, singerId) ? cfg().texts.grudge : null;
  };

  // 年をまたいで残す grudges（growth.nextYear が、年を1つ進めたあとに呼ぶ）：終わった年の分で、まだ顔ぶれにいる歌手だけ
  booking.carryGrudges = function (state) {
    return (state.grudges || []).filter((g) => g.year === state.year - 1 && state.singers.some((s) => s.id === g.singerId));
  };

  // ---------------------------------------------------------------------------
  // だれをどの枠に（企画書16.2）
  // ---------------------------------------------------------------------------

  // 今年声をかけた枠のキー（なければ null。view の singer.booked）
  booking.slotOfSinger = function (state, singerId) {
    const b = (state.bookings || []).find((x) => x.singerId === singerId);
    return b ? b.slot : null;
  };

  booking.isBooked = function (state, singerId) {
    return booking.slotOfSinger(state, singerId) !== null;
  };

  // draft のキーを枠の並びにそろえる（同じ選び方なら、選んだ順によらず同じ state になる）
  function ordered(draft) {
    const out = {};
    for (const slot of cfg().slots) if (draft[slot.key]) out[slot.key] = draft[slot.key];
    return out;
  }

  // 枠に入れた draft（新しいオブジェクト）。ほかの枠にいた歌手なら移す。その枠にいた歌手は外れる
  booking.pick = function (draft, slotKey, singerId) {
    const out = {};
    for (const k of Object.keys(draft)) if (draft[k] !== singerId) out[k] = draft[k];
    out[slotKey] = singerId;
    return ordered(out);
  };

  // 枠を空けた draft（新しいオブジェクト）
  booking.clear = function (draft, slotKey) {
    const out = Object.assign({}, draft);
    delete out[slotKey];
    return ordered(out);
  };

  // おすすめ（企画書16.2 の最後の行・15.3。docs/api.md 12.2 (v6)）：{ picks: { <枠>: singerId }, reason }。決まりの文は config.booking の頭の注
  booking.recommend = function (state) {
    const c = cfg();
    const theme = state.choices && state.choices.theme ? Dopa.money.theme(state.choices.theme) : null;
    const fits = (s) => Dopa.singers.themeFit(s, theme);
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    const pool = state.singers
      .filter((s) => !booking.holdsGrudge(state, s.id)) // T-704：去年の約束を破られた歌手は選べない
      .sort((a, b) => b.popularity - a.popularity || index[a.id] - index[b.id]);
    let room = Math.min(round(Dopa.money.total(state.money) * c.share), Dopa.money.left(state.money));
    const picks = {};
    const chosen = [];
    // (0) T-707（企画書16.6。docs/api.md 12.5「おすすめより先」）：契約したスポンサーの指名の歌手を、その枠に
    const nominees = Dopa.binds.nominations(state);
    for (const x of nominees) {
      const i = pool.findIndex((s) => s.id === x.singerId);
      if (i < 0) continue;
      const s = pool.splice(i, 1)[0];
      const q = booking.quote(s);
      room = round(room - q.deposit - q.rest);
      picks[x.place] = x.singerId;
      chosen.push(s);
    }
    const seats = () => Dopa.casting.need() - chosen.length - 1;
    const take = (slotKey, ok) => {
      if (picks[slotKey]) return;
      const i = pool.findIndex((s) => {
        const q = booking.quote(s);
        return ok(s) && round(q.deposit + q.rest) <= room && Dopa.binds.leavesRoom(state, chosen, s, seats());
      });
      if (i < 0) return;
      const s = pool.splice(i, 1)[0];
      const q = booking.quote(s);
      room = round(room - q.deposit - q.rest);
      picks[slotKey] = s.id;
      chosen.push(s);
    };
    take(c.featureSlot, fits);
    for (const slot of c.slots.slice().reverse()) take(slot.key, () => true);
    const out = ordered(picks);
    return { picks: out, reason: c.texts[nominees.length ? 'recommendNominee' : Object.keys(out).length ? 'recommend' : 'recommendNone'] };
  };

  // ---------------------------------------------------------------------------
  // 打診への合流（企画書16.2・16.3「約束を守って1年を過ごせば、必ず出てくれる」）
  // ---------------------------------------------------------------------------

  // 打診に入るとき、声がけした歌手を出場者に入れる（返事のスロットを回さない。ギャラは声がけ料と残りの行で払うので fee は 0）。
  // state を書き換える（呼んだ側は複製した state を渡す）
  booking.join = function (state) {
    for (const b of state.bookings) state.cast.push({ id: b.singerId, fee: 0, feeKey: 'booked', team: null, booked: b.slot });
  };

  Dopa.booking = booking;
})(typeof globalThis !== 'undefined' ? globalThis : this);
