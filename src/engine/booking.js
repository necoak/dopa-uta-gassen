'use strict';
// 声がけ（企画書16.2・16.3・16.4・16.7、docs/api.md 12.2・12.3。D-073〜D-078。T-703・T-704）。Dopa.booking。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数を引くのは出演交渉のスロット（spin。渡された rng から、選んだ歌手ごとに1つ）だけ（声がけは断られない。返事のスロットがない）。
// 数値と文はすべて config（booking・recommend.preselect・money.lineLabels・feedTexts）から読む。config.sim と sim.js は読まない。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   bookings = [{ slot, singerId, base, deposit, rest, moved, mood, tier, prob, hit, boost }]   今年の声がけのうち、いま生きている約束（年の始めに []。
//              出演交渉（phase booking）を閉じるときに入る。並びは config.booking.slots の並び）。base は年の初めの相場、deposit は声がけ料、rest は残り
//              （どちらも億円。約束の額で、あとから変えない＝急上昇で相場が上がっても同じ）。moved は枠を動かしたか、mood は機嫌の下がり（0 か負の数。
//              どちらも曲順の確定の move が書く。T-704）。tier は札の段（config.booking.tiers のキー）、prob は当たりの確率（企画の決まりを入れたあとの、その札の数。当たりなしは 0）、hit は当たったか、
//              boost は当たりの上乗せ（%ポイント。外れは 0）。どちらもスロットの結果（spins）の写し。
//              出られなくなった歌手（降板・取り消し（release）・T-705 の来ない引退・T-706 の活動自粛）は drop がここから外す
//   grudges  = [{ singerId, year }]                                     約束を破られた（外された）歌手と、その年（T-704。年をまたいで残す）。
//              その年は、もう頼めない（casting.available）。翌年は、声がけで選べず（holdsGrudge）打診も断りやすい（casting.refusal）。
//              その次の年には効かず、年をまたぐときに消す（carryGrudges。growth.nextYear が呼ぶ）
//   booking  = { stage: 'pick' | 'spun', rows: [{ key, cards: [{ singerId, tier }], picks: [singerId] }], spins: [spin] | null } | null
//              phase booking のあいだだけ（T-716。企画書16.8。docs/api.md 12.9）。rows は開いたときに1回だけ決める今年の候補（candidates。
//              選んでいる途中で変わらない）で、並びは config.booking.rows、cards は行の中の人気の高い順、picks は選んだ順。
//              stage は、1回目の proceed で回すと 'spun'（もう選び直せない）。spins はそのときに決めた結果で、選んだ歌手ごとに1つ（当たりなしの札の歌手は回さないので、ない。T-721）、回る順（枠の並び＝曲順の前から）：
//              spin = { slot, singerId, tier, prob, value, hit, reach, reels: [目のキー ×3] }（spinOf）。お金・約束が動くのは2回目の proceed（閉じるとき）
//   money.spend の行（money.js）：booking（声がけ料）と bookingRest（残り）。どちらも id は歌手の id。
//              bookingRest は発表で払うまで pending: true（取り分け）。T-704：adjust（調整費）と bookingPenalty（違約金）も id は歌手の id
//
// 企画書16節の文 → 式（7E7）：
//   16.2「声がけの枠は6つ」「枠は曲順の位置を決める」 → config.booking.slots と Dopa.show.slotIndex（show.js。最初の曲順 show.initialOrder が使う）
//   16.2「全部埋めなくてよい」 → blockers はいつも空（uta.js の actions の先頭はいつも proceed）
//   16.2「声がけは歌手1組につき1つの枠」 → candidates（1人は1つの行にだけ出る）と draftOf（行の選んだ歌手を枠に割り当てる）
//   16.2「打診のスロットは回さない」 → join（打診に入るときに出場者に入れるだけ）
//   16.2・16.8「開いたときに、おすすめが選ばれている」 → open・recommend
//   （ここから T-716。16.8「歌手選びは1枠3人まで」）
//   「選んだ歌手の分だけスロットが順に回る」 → spin（枠の並びで、乱数を1組に1つ。呼ぶのは uta.js の spinBooking）
//   「当たれば、本番でその歌手の時間の視聴率に上乗せ」「札の数字のとおりに効く（世代の取りこぼしで減らさない）」 → boostOf と show.js の pointAt（取りこぼしの係数を掛けたあとに足す）
//   「外れても損はなく、出演は決まる」 → 外れは boost が 0 なだけ（お金・約束・出場は当たりと同じ）
//   「上乗せは今年だけ。その歌手が来られなくなったら消える」 → bookings は年の始めに空、drop が行ごと外す。枠を動かしただけなら残る（withMoves は moved・mood だけ変える）
//   「1画面に5行。はじめの2組（3人から2人）・中締め・イベント枠・トリ・大トリ（3人から1人）」 → config.booking.rows（選べる数 ＝ 行の slots の数）と cards
//   「候補は、行の中で人気の高い順に本命・対抗・大穴。1人は1つの行にだけ出る。足りない年は3人より少なくてよい（どの行も1人以上）」 → candidates（K1・K2）
//   「ひと言の札（決め方は config。どの歌手にも1つ以上）」 → labelsOf・hasLabel（config.booking.labels）
//   「スポンサーの『指名』『約束』の印」 → uta.js の bookingView の nominatedBy・demandedBy（binds.js）
//   「列の見出しを押すと、その列でまとめて選べる（指名の枠はそのまま）」 → pickTier
//   「もう一度押すと空き（9月に探す）」・「満杯の行で別の人を押すと入れ替わる」 → toggle
//   「指名の歌手は、必ずその枠の候補に入る」 → candidates の ①（K3。どの枠かは binds.nominations）
//   「出演の要求は、候補の中から選んで必ず果たせるように候補を出す」 → candidates の ②（K4。要求の値のほうは binds.draw）
//   「春に約束の歌手を選ばず、秋の空きだけでは足りなくなるときは、その場で知らせる」 → binds.demands の ok
//   「『急上昇の予感』の札が付いた歌手は、本当に急上昇しやすい」 → calendar.js の rollAmbient（hasLabel と momentumKinds の surge.likely）
//   16.6「スポンサーのゴリ押しは『この歌手をこの枠に声がけしろ』」 → recommend の (0)（だれをどの枠には binds.js の nominations。T-707）
//   16.2「『引く手あまた』など、声がけ料が高くなる持ち味」・16.7「持ち味」 → quote（effect.bookingRate）
//   16.2「テーマに合う歌手をイベント枠に入れると、本番での効き目が大きい」・16.7「その位置で歌う歌手がテーマに合えば、声がけしていなくても効く」
//        → config.booking.feature と show.js の isFeatureFit（出来は gradeProbs、視聴率は stageFor）
//   16.7「sim の2つの AI：声がけをする。自分から約束を破らない」 → sim.js の bookingWant・balancedOrder
//   16.9「企画は決まりを変える」「札の数字は、企画の決まりを入れたあとの数で出す」 → plan.js の odds（札・スロット・本番の上乗せが同じ数を使う）
//   16.9「ほかの枠は当たりなし」「本命は当たりなし」 → spin（当たりなしの札は回さず、乱数も引かない。出演はいつもどおり決まる）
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
//   16.3「翌年の声がけ・打診で断りやすくなる」・16.7「翌年は声がけで選べず、打診も断りやすい」 → holdsGrudge（candidates・binds の指名の抽選・casting.refusal）
//   16.4「調整のお金と本番の出来への響きを、決める前に見せる」 → view の order.adjust・leftAfterAdjust・outlook（show.js の orderView）と
//        offer.booked[].release（uta.js の offerView）。どちらも確定と同じ関数から出す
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

  // 選んだ歌手（draftOf）→ 声がけの行（頭の注の bookings の形。config.booking.slots の並び）。回したあとなら、スロットの結果（hit・boost）も入る
  booking.entriesOf = function (state) {
    const draft = booking.draftOf(state);
    const out = [];
    for (const slot of cfg().slots) {
      const s = state.singers.find((x) => x.id === draft[slot.key]);
      if (!s) continue;
      const card = cardOf(state, s.id);
      const odds = Dopa.plan.odds(state, s, rowWith(state, s.id).key, Dopa.util.find(cfg().tiers, card.tier)); // 企画の決まりを入れたあとの数（T-721）
      const spin = (state.booking.spins || []).find((x) => x.singerId === s.id);
      const hit = !!spin && spin.hit;
      out.push(Object.assign({ slot: slot.key, singerId: s.id }, booking.quote(s), { moved: false, mood: 0, tier: card.tier, prob: odds.prob, hit, boost: hit ? odds.value : 0 }));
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

  // 「いま取り消したら」の見込み（view の offer.booked[].release）：{ penalty, leftAfter, breaks, leftAfterBreaks } | null（取り消せない）。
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

  // 年をまたいで残す grudges（growth.nextYear が、年を1つ進めたあとに呼ぶ）：終わった年の分で、まだ顔ぶれにいる歌手だけ
  booking.carryGrudges = function (state) {
    return (state.grudges || []).filter((g) => g.year === state.year - 1 && state.singers.some((s) => s.id === g.singerId));
  };

  // ---------------------------------------------------------------------------
  // だれをどの枠に（企画書16.2・16.8）
  // ---------------------------------------------------------------------------

  // 今年声をかけた枠のキー（なければ null。view の singer.booked）
  booking.slotOfSinger = function (state, singerId) {
    const b = (state.bookings || []).find((x) => x.singerId === singerId);
    return b ? b.slot : null;
  };

  booking.isBooked = function (state, singerId) {
    return booking.slotOfSinger(state, singerId) !== null;
  };

  // ---- 春の候補（企画書16.8。docs/api.md 12.9。T-716）。どれも乱数を引かない ----

  // 選べる数（行の枠の数）
  function takeOf(row) {
    return row.slots.length;
  }

  // ひと言の札の条件（config.booking.labels の when）に当てはまるか。書いてある条件のどれか1つに当てはまればよい。theme は今年の企画（config.plan.themes の1つ）か null
  function matches(when, s, theme) {
    if (when.traits && when.traits.includes(s.trait)) return true;
    if (when.buzz !== undefined && s.buzz >= when.buzz) return true;
    if (when.stability !== undefined && s.stability >= when.stability) return true;
    if (when.gens && when.gens.includes(Dopa.config.generations[Dopa.singers.mainGen(s)].key)) return true;
    if (when.tiers && when.tiers.includes(Dopa.singers.tierOf(s.appearances))) return true;
    return !!when.themeFit && Dopa.singers.themeFit(s, theme);
  }

  // その札の条件に当てはまるか（ほかの札との順・数の上限は見ない）。急上昇の重み（calendar.rollAmbient）が見る
  booking.hasLabel = function (singer, key) {
    const label = Dopa.util.find(cfg().labels, key);
    return !!label && matches(label.when, singer, null);
  };

  // 札に出すひと言（[{ key, label, text }]）：config.booking.labels の並びで、当てはまるものを labelMax 個まで。
  // イベント枠の行（featureSlot のある行）だけ「企画に合う」を先頭に
  // text は「くわしく」の説明。打診のあいだ（phase offer）は、秋の文 offerText があればそれ
  booking.labelsOf = function (state, singer, rowKey) {
    const c = cfg();
    const theme = Dopa.plan.themeOf(state);
    const row = Dopa.util.find(c.rows, rowKey);
    const list = c.labels.filter((x) => matches(x.when, singer, theme));
    if (row && row.slots.includes(c.featureSlot)) list.sort((a, b) => (b.when.themeFit ? 1 : 0) - (a.when.themeFit ? 1 : 0));
    return list.slice(0, c.labelMax).map((x) => ({ key: x.key, label: x.label, text: (state.phase === 'offer' && x.offerText) || x.text }));
  };

  // 今年の候補（docs/api.md 12.9 の K1〜K5、12.10 の K6）：[{ key, cards: [{ singerId, tier }] }]（config.booking.rows の並び）。乱数を引かず、同じ state なら同じ候補。
  //   ① 契約した会社の指名の歌手を、その枠の行へ（K3）
  //   ② 出演の要求に足りない分を、足りない要求に多く当てはまる人・人気の高い人から選び、選べる数の空いた行に1人ずつ。①と②を全部選べば
  //      約束どおりになる（K4 の保証はこの1か所）。企画に合う人がいれば、いちばん人気の高い1人をイベント枠へ、ほかは first の並びの行へ
  //      （イベント枠は最後）
  //   ③ イベント枠に企画に合う人がいなければ1人（K5。いなければふつうの人）、続けてまだ1人もいない行に1人ずつ。first の並びで、人気の高い人から
  //   ④ 2枚目は残りの人気の上半分、3枚目は下半分から、その行にまだいない「いちばん届く世代」の人を先に（その中は人気の高い順）。
  //      ただし、強く届く歌手（reach が show.fatigue.strongAt 以上）がまだどの札にもいない世代があれば、その世代のいちばん多くに強く届く人を先に入れる
  //      （K6。春の札の全部で、どの世代にも強く届く人が1人以上。3枚目では、下半分にいなければ上半分からも。T-721）
  //   ⑤ 行の中を人気の高い順に並べ、前から config.booking.tiers の段を付ける（K2）
  // first は build.first。企画に合う相手がいない企画の年は build.firstFree（イベント枠を先に埋めない。T-721）
  // 顔ぶれが足りない年は、3枚目から build.shrink の並びで1枚ずつ減らす（①〜③ の札と、はじめの2組の2枚は減らさない）
  booking.candidates = function (state) {
    const c = cfg();
    const theme = Dopa.plan.themeOf(state);
    const fits = (s) => Dopa.singers.themeFit(s, theme);
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    const byPop = (a, b) => b.popularity - a.popularity || index[a.id] - index[b.id];
    const pool = state.singers.filter((s) => !booking.holdsGrudge(state, s.id)).sort(byPop); // 去年の約束を破られた歌手は出さない（K1）
    const total = pool.length;
    const rows = c.rows.map((r) => ({ key: r.key, take: takeOf(r), slots: r.slots, feature: r.slots.includes(c.featureSlot), list: [] }));
    const rowAt = (key) => rows.find((r) => r.key === key);
    const first = (theme && !theme.who ? c.build.firstFree : c.build.first).map(rowAt);
    // pool から s を抜いて行に入れる
    const put = (row, s) => {
      pool.splice(pool.indexOf(s), 1);
      row.list.push(s);
    };
    // ①
    const chosen = [];
    for (const x of Dopa.binds.nominations(state)) {
      const s = pool.find((y) => y.id === x.singerId);
      if (!s) continue;
      put(rows.find((r) => r.slots.includes(x.place)), s);
      chosen.push(s);
    }
    // ②
    const demanded = [];
    const seats = rows.reduce((a, r) => a + Math.max(0, r.take - r.list.length), 0);
    while (demanded.length < seats) {
      const lacks = Dopa.binds.lacks(state, chosen.concat(demanded));
      const score = (s) => lacks.filter((x) => Dopa.binds.counts(x.bind, s)).length;
      const free = pool.filter((s) => !demanded.includes(s) && score(s) > 0);
      if (!free.length) break;
      demanded.push(free.reduce((a, b) => (score(b) > score(a) ? b : a)));
    }
    const open = (r) => r.list.length < r.take;
    const star = first.some((r) => r.feature && open(r)) ? demanded.slice().sort(byPop).find(fits) : null;
    if (star) put(first.find((r) => r.feature), star);
    for (const s of demanded.filter((x) => x !== star).sort(byPop)) put(first.find((r) => !r.feature && open(r)) || first.find(open), s);
    // ③
    for (const r of first) {
      const s = r.feature && !r.list.some(fits) ? pool.find(fits) : null;
      if (s && r.list.length < c.cards) put(r, s);
      else if (!r.list.length && pool.length) put(r, pool[0]);
    }
    // ④ 行ごとの札の数を決めてから、2枚目・3枚目の順に入れる
    for (const r of rows) r.size = c.cards;
    for (let k = c.cards; k > 1; k -= 1) {
      for (const key of c.build.shrink) {
        const r = rowAt(key);
        if (rows.reduce((a, x) => a + x.size, 0) > total && r.size === k && k > Math.max(r.take, r.list.length)) r.size -= 1;
      }
    }
    const strongIn = (s) => s.reach.flatMap((v, g) => (v >= Dopa.config.show.fatigue.strongAt ? [g] : []));
    const reached = new Set(rows.flatMap((r) => r.list).flatMap(strongIn)); // 札のだれかが強く届く世代
    // list の中で、まだだれも強く届いていない世代にいちばん多く強く届く人（いなければ undefined。同じ数なら list の並び＝人気の高い順）
    const filler = (list) => {
      const gain = (s) => strongIn(s).filter((g) => !reached.has(g)).length;
      return list.filter((s) => gain(s) > 0).sort((a, b) => gain(b) - gain(a))[0];
    };
    const upper = pool.slice(0, Math.ceil(pool.length / 2));
    for (let k = 2; k <= c.cards; k += 1) {
      for (const r of first) {
        if (r.list.length >= Math.min(k, r.size) || !pool.length) continue;
        const half = pool.filter((s) => upper.includes(s) === (k === 2));
        const list = half.length ? half : pool;
        const gens = r.list.map((s) => Dopa.singers.mainGen(s));
        const s = filler(list) || (k === c.cards && filler(pool)) || list.find((x) => !gens.includes(Dopa.singers.mainGen(x))) || list[0];
        put(r, s);
        for (const g of strongIn(s)) reached.add(g);
      }
    }
    // ⑤
    return rows.map((r) => ({ key: r.key, cards: r.list.sort(byPop).map((s, i) => ({ singerId: s.id, tier: c.tiers[i].key })) }));
  };

  // 出演交渉を開いたときの state.booking。preselect が true なら、おすすめを選んでおく
  booking.open = function (state, preselect) {
    const rows = booking.candidates(state);
    const picks = preselect ? recommendIn(state, rows).picks : {};
    return { stage: 'pick', rows: rows.map((r) => ({ key: r.key, cards: r.cards, picks: (picks[r.key] || []).slice() })), spins: null };
  };

  // その歌手の札のある行（なければ undefined）と、その札
  function rowWith(state, singerId) {
    return state.booking.rows.find((r) => r.cards.some((x) => x.singerId === singerId));
  }

  function cardOf(state, singerId) {
    return rowWith(state, singerId).cards.find((x) => x.singerId === singerId);
  }

  function isNominee(state, singerId) {
    return Dopa.binds.nominatedBy(state, singerId) !== null;
  }

  // 札を押したあとの、その行の { row, picks }：選んでいれば外す。選んでいなければ入れる（満杯なら、先に選んだ人と入れ替わる。指名の歌手は後回し）
  booking.toggle = function (state, singerId) {
    const row = rowWith(state, singerId);
    let picks = row.picks.filter((id) => id !== singerId);
    if (picks.length === row.picks.length) {
      if (picks.length >= takeOf(Dopa.util.find(cfg().rows, row.key))) {
        const out = picks.find((id) => !isNominee(state, id)) || picks[0];
        picks = picks.filter((id) => id !== out);
      }
      picks = picks.concat([singerId]);
    }
    return { row: row.key, picks };
  };

  // 列の見出しを押したあとの、全部の行の [{ row, picks }]：その段の札を選ぶ。その段がない行と、2人選ぶ行の2人目は、左の段（人気の高いほう）から近い順、
  // なければ右の段。選んでいる指名の歌手はそのまま残す
  booking.pickTier = function (state, tier) {
    const at = cfg().tiers.findIndex((x) => x.key === tier);
    return state.booking.rows.map((r) => {
      const picks = r.picks.filter((id) => isNominee(state, id));
      const ids = r.cards.map((x) => x.singerId);
      const prefer = ids.slice(0, at + 1).reverse().concat(ids.slice(at + 1)).filter((id) => !picks.includes(id));
      return { row: r.key, picks: picks.concat(prefer.slice(0, takeOf(Dopa.util.find(cfg().rows, r.key)) - picks.length)) };
    });
  };

  // 行の選び方 [{ key, picks }] → { <枠のキー>: singerId }（config.booking.slots の並び。空いた枠はキーがない）。枠が2つある行（はじめの2組）は、
  // 枠を求められた指名の歌手がいればその枠、ほかは人気の低い人から前の枠へ（1人なら前の枠）
  function assign(state, rows) {
    const at = {};
    const nominees = Dopa.binds.nominations(state);
    for (const r of rows) {
      let slots = Dopa.util.find(cfg().rows, r.key).slots;
      const rest = [];
      for (const id of r.picks) {
        const x = nominees.find((n) => n.singerId === id && n.slot && slots.includes(n.slot));
        if (!x) rest.push(id);
        else {
          at[x.slot] = id;
          slots = slots.filter((k) => k !== x.slot);
        }
      }
      const cards = state.booking.rows.find((x) => x.key === r.key).cards.map((x) => x.singerId); // 人気の高い順
      rest.sort((a, b) => cards.indexOf(b) - cards.indexOf(a)).forEach((id, i) => (at[slots[i]] = id));
    }
    const out = {};
    for (const slot of cfg().slots) if (at[slot.key]) out[slot.key] = at[slot.key];
    return out;
  }

  // いま選んでいる歌手と、その枠（出演交渉のあいだだけ）
  booking.draftOf = function (state) {
    return assign(state, state.booking.rows);
  };

  // おすすめ（企画書16.2 の最後の行・15.3・16.8。docs/api.md 12.9）：{ picks: { <行のキー>: [singerId] }, reason }。決まりの文は config.booking の頭の注
  function recommendIn(state, rows) {
    const c = cfg();
    const theme = Dopa.plan.themeOf(state);
    const byId = {};
    for (const s of state.singers) byId[s.id] = s;
    const cost = (s) => {
      const q = booking.quote(s);
      return round(q.deposit + q.rest);
    };
    const left = Dopa.money.left(state.money);
    const share = Math.min(round(Dopa.money.total(state.money) * c.share), left);
    let paid = 0;
    const picks = {};
    const chosen = [];
    const add = (key, s) => {
      picks[key] = (picks[key] || []).concat([s.id]);
      chosen.push(s);
      paid = round(paid + cost(s));
    };
    const seats = () => Dopa.casting.need() - chosen.length - 1;
    const open = (r) => (picks[r.key] || []).length < takeOf(r);
    // T-723：回す枠が1つだけの年（大トリ一本勝負）の、その枠（なければ null）
    const own = Dopa.plan.ownSlots(state);
    const solo = own.length === 1 ? own[0] : null;
    // (0) 指名の歌手
    let nominated = false;
    for (const x of Dopa.binds.nominations(state)) {
      const row = rows.find((r) => r.cards.some((k) => k.singerId === x.singerId));
      if (!row) continue;
      add(row.key, byId[x.singerId]);
      nominated = true;
    }
    const take = (row, ok, fallback) => {
      const cards = rows.find((r) => r.key === row.key).cards;
      // T-721（docs/api.md 12.10）：企画の決まりで当たりなしになった札は後回し
      const oddsOf = (k) => Dopa.plan.odds(state, byId[k.singerId], row.key, Dopa.util.find(c.tiers, k.tier));
      const wins = (k) => oddsOf(k).prob > 0;
      const bet = (k) => (c.soloTiers.includes(k.tier) ? oddsOf(k).prob * oddsOf(k).value : 0);
      const front = cards.filter(wins);
      if (row.slots.includes(solo)) front.sort((a, b) => bet(b) - bet(a)); // T-723：1回だけの勝負は、確率 × 上乗せ の大きい札から
      const list = front
        .concat(cards.filter((k) => !wins(k)))
        .map((k) => byId[k.singerId])
        .filter((s) => !chosen.includes(s) && ok(s) && Dopa.binds.leavesRoom(state, chosen, s, seats()));
      const s = list.find((x) => round(paid + cost(x)) <= share);
      if (s) return add(row.key, s);
      if (!fallback || !list.length) return undefined;
      const cheap = list.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      return round(paid + cost(cheap)) <= left ? add(row.key, cheap) : undefined;
    };
    // (1) イベント枠の、企画に合う歌手 (2) 大トリの行から前へ
    for (const row of c.rows) if (row.slots.includes(c.featureSlot) && open(row)) take(row, (s) => Dopa.singers.themeFit(s, theme), false);
    for (const row of c.rows.slice().reverse()) for (let k = (picks[row.key] || []).length; k < takeOf(row); k += 1) take(row, () => true, true);
    const out = {};
    for (const row of c.rows) if (picks[row.key]) out[row.key] = picks[row.key];
    return { picks: out, reason: c.texts[nominated ? 'recommendNominee' : !chosen.length ? 'recommendNone' : solo ? 'recommendSolo' : theme && !theme.who ? 'recommendFree' : 'recommend'] };
  }

  booking.recommend = function (state) {
    return recommendIn(state, state.booking.rows);
  };

  // おすすめのままの枠：{ <枠のキー>: singerId }（sim の参考の行が比べる）
  booking.recommendedSlots = function (state) {
    const picks = booking.recommend(state).picks;
    return assign(state, Object.keys(picks).map((key) => ({ key, picks: picks[key] })));
  };

  // ---------------------------------------------------------------------------
  // 出演交渉のスロット（企画書16.8。docs/api.md 12.9。T-716）
  // ---------------------------------------------------------------------------

  // u（0以上1未満）を list の1つに割り当てる：{ item, u（その1つの中での位置。0以上1未満） }。1つの乱数から続けて選ぶための道具
  function slice(list, u) {
    const x = u * list.length;
    const i = Math.min(list.length - 1, Math.floor(x));
    return { item: list[i], u: x - i };
  }

  // 1つの乱数 r（0以上1未満）→ 札（{ prob 当たりの確率, symbol その段の目 }）のスロットの結果 { hit, reach, reels }：
  //   r < prob           当たり：3つともその段の目（symbol）
  //   残りの reachRate   リーチ：はじめの2つがその段の目、3つ目がほかの目（あと1つで当たり）
  //   それ以外           ばらばら：となりあう目がどれも違う
  // 何の目が出るかも r の残りから決める（乱数を足さない）
  booking.spinOf = function (tier, r) {
    if (r < tier.prob) return { hit: true, reach: false, reels: [tier.symbol, tier.symbol, tier.symbol] };
    const { symbols, reachRate } = cfg().spin;
    const others = (key) => symbols.filter((x) => x !== key);
    const miss = (r - tier.prob) / (1 - tier.prob);
    if (miss < reachRate) return { hit: false, reach: true, reels: [tier.symbol, tier.symbol, slice(others(tier.symbol), miss / reachRate).item] };
    const a = slice(symbols, (miss - reachRate) / (1 - reachRate));
    const b = slice(others(a.item), a.u);
    const c = slice(others(b.item), b.u);
    return { hit: false, reach: false, reels: [a.item, b.item, c.item] };
  };

  // 回す組（entriesOf の行のうち、当たりのある札。T-721：当たりなしの札は回さない）
  booking.spinners = function (state) {
    return booking.entriesOf(state).filter((b) => b.prob > 0);
  };

  // 選んだ歌手の分だけ回す：結果を state.booking.spins に、当たった組の数を state.hitCount に入れて、stage を 'spun' にする。乱数は回す組ごとに1つ（枠の並び）。
  // state を書き換える（呼んだ側は複製した state を渡す）。戻り：spins
  booking.spin = function (state, rng) {
    const spins = booking.spinners(state).map((b) => {
      const tier = Dopa.util.find(cfg().tiers, b.tier);
      const odds = Dopa.plan.odds(state, state.singers.find((s) => s.id === b.singerId), rowWith(state, b.singerId).key, tier);
      return Object.assign({ slot: b.slot, singerId: b.singerId, tier: tier.key, prob: odds.prob, value: odds.value }, booking.spinOf({ prob: odds.prob, symbol: tier.symbol }, rng.next()));
    });
    state.booking.spins = spins;
    state.hitCount = spins.filter((x) => x.hit).length;
    state.booking.stage = 'spun';
    return spins;
  };

  // 枠・行（config.booking.slots・rows の1つ）の一言。企画に合う相手がいない企画の年は noteFree（あれば。T-721）
  booking.noteOf = function (state, item) {
    const theme = Dopa.plan.themeOf(state);
    return (theme && !theme.who && item.noteFree) || item.note;
  };

  // 当たった組の数と、上乗せの合計（%ポイント）：{ count, total }。rows は boost を持つ行（bookings・entriesOf）
  booking.hitsOf = function (rows) {
    const hits = rows.filter((b) => b.hit);
    return { count: hits.length, total: Dopa.util.round(hits.reduce((a, b) => a + b.boost, 0), Dopa.config.rating.decimals) };
  };

  // その歌手のスロットの当たり：{ tier, boost } | null（外れ・声がけしていない・約束がなくなった）
  booking.hitOf = function (state, singerId) {
    const b = (state.bookings || []).find((x) => x.singerId === singerId);
    return b && b.hit ? { tier: b.tier, boost: b.boost } : null;
  };

  // 本番で、その歌手の時間の自局の数字に足す分（%ポイント。当たっていなければ 0。show.js）
  booking.boostOf = function (state, singerId) {
    const hit = booking.hitOf(state, singerId);
    return hit ? hit.boost : 0;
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
