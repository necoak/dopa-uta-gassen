'use strict';
// 声がけ（企画書16.2・16.3・16.7、docs/api.md 12.2。D-073〜D-075。T-703）。Dopa.booking。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。**乱数を引かない**（声がけは断られない。返事のスロットがない）。
// 数値と文はすべて config（booking・recommend.preselect・money.lineLabels・feedTexts）から読む。config.sim と sim.js は読まない。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   bookings = [{ slot, singerId, base, deposit, rest, moved, mood }]   今年の声がけのうち、いま生きている約束（年の始めに []。声がけ会議の
//              proceed で入る。並びは config.booking.slots の並び）。base は年の初めの相場、deposit は声がけ料、rest は残り（どちらも億円。
//              約束の額で、あとから変えない）。moved・mood は T-704 が使う（いまは false・0）。
//              出られなくなった歌手（降板。T-704 の取り消し・T-705 の来ない引退・T-706 の謹慎も）は drop がここから外す
//   booking  = { draft: { <枠のキー>: singerId } } | null               phase booking のあいだ、選んでいる途中のもの（空の枠はキーがない。
//              キーの並びは config.booking.slots の並び）
//   money.spend の行（money.js）：booking（声がけ料）と bookingRest（残り）。どちらも id は歌手の id。
//              bookingRest は発表で払うまで pending: true（取り分け）
//
// 企画書16節の文 → 式（7E7）：
//   16.2「声がけの枠は6つ」「枠は曲順の位置を決める」 → config.booking.slots と Dopa.show.slotIndex（show.js。最初の曲順 show.initialOrder が使う）
//   16.2「全部埋めなくてよい」 → blockers はいつも空（uta.js の actions の先頭はいつも proceed）
//   16.2「声がけは歌手1組につき1つの枠」 → pick（ほかの枠にいれば移す。その枠にいた歌手は外れる）
//   16.2「打診のスロットは回さない」 → join（打診に入るときに出場者に入れるだけ）
//   16.2「開いたときにおすすめの声がけが選ばれた状態」 → recommend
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
  //   base ＝ 年の初めの相場。相場は年の途中で動かない（D-043）ので、いまの singer.fee と同じ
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
    const nameOf = (id) => state.singers.find((x) => x.id === id).name;
    return Dopa.money.withLines(
      state.money,
      [],
      entries
        .map((b) => ({ key: 'booking', id: b.singerId, label: lineLabel('booking', nameOf(b.singerId)), value: b.deposit }))
        .concat(entries.map((b) => ({ key: 'bookingRest', id: b.singerId, label: lineLabel('bookingRest', nameOf(b.singerId)), value: b.rest, pending: true }))),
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

  // 声がけした歌手が出られなくなった（降板・T-704 の取り消し・T-705 の来ない引退・T-706 の謹慎）：お金の行（withoutBooking）と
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
    const pool = state.singers.slice().sort((a, b) => b.popularity - a.popularity || index[a.id] - index[b.id]);
    let room = Math.min(round(Dopa.money.total(state.money) * c.share), Dopa.money.left(state.money));
    const picks = {};
    const take = (slotKey, ok) => {
      const i = pool.findIndex((s) => {
        const q = booking.quote(s);
        return ok(s) && round(q.deposit + q.rest) <= room;
      });
      if (i < 0) return;
      const s = pool.splice(i, 1)[0];
      const q = booking.quote(s);
      room = round(room - q.deposit - q.rest);
      picks[slotKey] = s.id;
    };
    take(c.featureSlot, fits);
    for (const slot of c.slots.slice().reverse()) if (!picks[slot.key]) take(slot.key, () => true);
    const out = ordered(picks);
    return { picks: out, reason: c.texts[Object.keys(out).length ? 'recommend' : 'recommendNone'] };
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
