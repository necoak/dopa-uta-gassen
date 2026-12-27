'use strict';
// 歌手の打診とお断り・出場歌手の発表の組み分け（企画書2節「1年の流れ」・3節「打診とお断り」、D-012・D-020、
// docs/api.md 4節・5節・7節の offer・announce。T-105）。Dopa.casting。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。乱数を引くのは打診1回（ask。渡された rng から1つ）とおまかせ（autoOffer。打診1回ごとに1つ）だけ（T-729 で uta.js から移した。引く順は同じ）。
// 数値と文はすべて config（offer・announce・outlooks・cast・singer.statRange）から読む。
//
// state に入れる形（uta.js が持つ。JSON にできる素の値だけ）：
//   cast   = [{ id, fee, feeKey, team, booked?, place? }]   承諾した歌手（承諾した順）。fee は提示した額（億円）、team は組み分けの前は null（D-020）。
//            T-703：声がけした歌手（booking.js の join）が先頭に入り、fee 0・feeKey 'booked'・booked は枠のキー（打診の歌手には booked がない）
//            T-717：place は打診で入った歌手の行のキー（cards.js の頭の注。声がけした歌手・代役・ケチ進行の替わりの歌手にはない）
//   offers = { declined: [id], holds: { id: 回数 }, last: { singerId, answer } | null, cutOut?: [id], rows? }   今年の打診の記録（年が変わると空にする）
//            rows：打診の画面の行と札（T-717。cards.js の頭の注）。頼めるのは札の歌手だけ（企画書16.8）
//            cutOut：ケチ進行の「安い歌手に替える」で外した歌手（T-617。D-069 (1)）。初めて替えたときに money.applyCut が作る（年の始めの形にはない。
//            年の始めの offers の形と保存の形を変えないため）。頼める歌手（available）から外す
//
// 引退を宣言した歌手の打診（企画書16.5・16.7。docs/api.md 12.4 (x4)(x5)。D-074 (b9)。T-705。宣言そのものは growth.js）：
//   16.5「声がけしていなければ、かなり難しい：打診はできるが受けてもらいにくく」 → refusal の offer.farewell.refusal の分
//   16.5「ギャラを大きく上乗せする」 → 提示 farewell（config.offer.farewell.fee。canAskFarewell の歌手だけ）
//   16.5「無理な演出（特別なセットなど。高い）」 → farewellStageOf（相場どおりのギャラ ＋ offer.farewell.stageCost。必ず承諾。uta.js の offerFarewellStage）
//   16.7「その歌手は大トリを求める（ほかの歌手の曲順の調整＝しわ寄せ）」 → displacesOf（頼む前に見せる見込み。実際に置くのは show.js の initialOrder）
//   おまかせ（autoOffer）は、ほかに頼める歌手がいるあいだ引退を宣言した歌手をよける（特別な頼み方が要るため）。ただし、その人が
//   いないと果たせない約束があれば頼む。決めるのはおすすめの所だけ（offerPlan・askPool。D-102）。
//   代役・ケチ進行の替わりにもならない（standIns。安く頼める相手ではないため）
//
// どんな打診の並びでも出場者がそろう決まり（docs/api.md 5節「足りなくなりうるときの手当ては dev-engine が決める」）：
//   頼める歌手（出場が決まっていない・断っていない歌手）の数が、残りの枠の数と同じになったら、その歌手たちは断らず保留にもしない
//   （お断りの確率 0。理由の行に config.offer.texts.lastResort）。お断りは「頼める歌手 > 残りの枠」のときしか起きないので、
//   頼める歌手が残りの枠を下回ることはない。保留は1人に config.offer.holdLimit 回までなので、おまかせは必ず終わる
//   T-717：頼める歌手は残りの枠より多く残るので、決まっていないどの行にも、頼める札が1枚以上ある（cards.js の F1）。だから札の中からでも必ずそろう
//   約束の最後の1人（cards.isNeeded。企画書16.8・D-087 (3)）も断らず、保留にもしない（理由の行 config.offer.texts.promise）

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const casting = {};

  function cfg() {
    return Dopa.config.offer;
  }

  function round(v, digits) {
    return Dopa.util.round(v, digits);
  }

  // 出場者の数（各組 × 2。docs/api.md 4節）
  casting.need = function () {
    return Dopa.config.cast.perTeam * 2;
  };

  casting.feeOf = function (key) {
    const special = cfg().farewell.fee; // T-705：引退を宣言した歌手だけの提示
    return key === special.key ? special : Dopa.util.find(cfg().fees, key);
  };

  casting.isCast = function (state, id) {
    return state.cast.some((c) => c.id === id);
  };

  // 打診の画面の行の state（docs/api.md 7節：'free'・'cast'・'declined'・'held'。T-703：声がけした出場者は 'booked'。
  // T-704：今年声がけを取り消した歌手は、もう頼めないので 'declined'（offers.declined には入れない＝断った数には数えない）。
  // T-705：引退を宣言して、ほかの場で最後を迎える歌手も同じ。T-706：今年、活動自粛になった歌手も同じ）
  casting.statusOf = function (state, id) {
    if (state.cast.some((c) => c.id === id && c.booked)) return 'booked';
    if (casting.isCast(state, id)) return 'cast';
    if (state.offers.declined.includes(id) || Dopa.booking.isReleased(state, id) || Dopa.growth.isAway(state, id) || Dopa.trouble.isSuspended(state, id)) return 'declined';
    if (state.offers.holds[id]) return 'held';
    return 'free';
  };

  // 頼める歌手（出場が決まっていない・断っていない歌手。顔ぶれの並び）。
  // T-107：今年降板した歌手（state.dropouts）も入れない（その年はもう出ない。代役の候補・ケチ進行の替わりの歌手にもならない）
  // T-617（D-069 (1)）：ケチ進行の「安い歌手に替える」で外した歌手（state.offers.cutOut。その年だけ）も入れない
  // （同じケチ進行・次のケチ進行の「替える」の相手にも、代役の候補にも戻らない）
  // T-703（D-075 H3）：声がけした歌手（state.bookings）も入れない（打診のあとは出場者なので isCast と重なる守り）
  // T-704（企画書16.3）：今年声がけを取り消した歌手も入れない（その年はもう頼めない。代役の候補・ケチ進行の替わりの歌手にもならない）
  // T-705（企画書16.7）：引退を宣言して、ほかの場で最後を迎える歌手（growth.isAway）も入れない
  // T-706（企画書16.5）：今年、活動自粛になった歌手（trouble.isSuspended）も入れない（打診の前に声がけから外れた歌手に、打診で頼み直せないように）
  // T-729：見込み（forecast.js）が何百回も呼ぶので、歌手ごとに一覧を見直さず、はじめに1つにまとめる
  casting.available = function (state) {
    const out = new Set(state.offers.declined);
    for (const list of [state.suspended, state.retiring, state.grudges]) for (const x of list || []) {
      const id = x.singerId;
      if (Dopa.booking.isReleased(state, id) || Dopa.growth.isAway(state, id) || Dopa.trouble.isSuspended(state, id)) out.add(id);
    }
    for (const c of state.cast) out.add(c.id);
    for (const d of state.dropouts || []) out.add(d.singerId);
    for (const id of state.offers.cutOut || []) out.add(id);
    for (const b of state.bookings || []) out.add(b.singerId);
    return state.singers.filter((s) => !out.has(s.id));
  };

  // 代役（trouble.candidates）とケチ進行の替わり（money.js の singerPairs）になれる歌手：頼める歌手のうち、引退を宣言していない歌手（T-705）
  casting.standIns = function (state) {
    return casting.available(state).filter((s) => !Dopa.growth.isRetiring(state, s.id));
  };

  // 行ごとの頼める札 lists（cards.askRows）のうち、頼む相手を選ぶ範囲（D-102）：引退を宣言した人は、ほかに頼める人のいる行ではよける。ただし、よけると果たせる
  // 出演の要求が減るときは、だれもよけない（ほかに頼める人のいない行では、その人たちのまま）
  function askPool(state, lists) {
    if (!lists.some((list) => list.some((s) => Dopa.growth.isRetiring(state, s.id)))) return lists;
    const calm = lists.map((list) => {
      const others = list.filter((s) => !Dopa.growth.isRetiring(state, s.id));
      return others.length ? others : list;
    });
    return bestKept(state, calm) >= bestKept(state, lists) ? calm : lists;
  }

  // 行ごとに1人ずつ頼んで全員が受けたとき、果たせる出演の要求の協賛の合計（億円。1社だけなら大きいほう）の、いちばん大きい数
  function bestKept(state, lists) {
    const lacks = Dopa.binds.lacks(state);
    if (!lacks.length) return 0;
    let ways = new Map([['', lacks.map((x) => x.lack)]]); // 要求ごとの、まだ足りない組数（同じ数の組は1つにまとめる）
    for (const list of lists) {
      const next = new Map();
      for (const left of ways.values()) for (const s of list) {
        const now = left.map((n, i) => Math.max(0, n - (Dopa.binds.counts(lacks[i].bind, s) ? 1 : 0)));
        next.set(now.join(), now);
      }
      if (next.size) ways = next;
    }
    return Math.max(...[...ways.values()].map((left) => Dopa.util.sumOf(lacks.filter((x, i) => left[i] === 0), addOf)));
  }
  const addOf = (x) => Dopa.money.sponsor(x.bind.sponsorId).add;

  // 引退を宣言した歌手への頼み方（特別な上乗せ・無理な演出）が出せる歌手か：宣言していて、声がけしておらず、今年まだ頼める（T-705）
  casting.canAskFarewell = function (state, id) {
    return Dopa.growth.isRetiring(state, id) && ['free', 'held'].includes(casting.statusOf(state, id));
  };

  // その歌手に出せる提示（config.offer.fees の並び。canAskFarewell の歌手には、後ろに特別な上乗せ config.offer.farewell.fee も）
  casting.feesFor = function (state, id) {
    return casting.canAskFarewell(state, id) ? cfg().fees.concat([cfg().farewell.fee]) : cfg().fees;
  };

  // 無理な演出を約束して頼んだときの { fee（相場どおりのギャラ）, cost（演出の代金）, leftAfter, over } | null（いま頼めない）。
  // leftAfter は承諾したあとの budget.left（必ず承諾する）、over はそれが0を割るか。乱数を引かない
  casting.farewellStageOf = function (state, singer) {
    if (!casting.canAskFarewell(state, singer.id) || state.cast.length >= casting.need()) return null;
    const fee = casting.amountOf(singer, 'standard');
    const cost = Dopa.money.round(cfg().farewell.stageCost);
    const leftAfter = Dopa.money.round(Dopa.money.left(state.money) - fee - cost);
    return { fee, cost, leftAfter, over: leftAfter < 0 };
  };

  // 引退を宣言した歌手が受けると大トリから動く、声がけした歌手の見込み：{ singerId, slot, cost（調整費） } | null（いない・頼めない・
  // もう別のラストステージの歌手が大トリを求めている）。調整費は曲順の確定で払う（曲順で元に戻せばかからない）
  casting.displacesOf = function (state, singer) {
    if (!casting.canAskFarewell(state, singer.id) || casting.farewellGuests(state).length) return null;
    const i = Dopa.show.ootoriIndex(casting.need());
    const b = state.bookings.find((x) => Dopa.show.slotIndex(x.slot, casting.need()) === i);
    return b ? { singerId: b.singerId, slot: b.slot, cost: Dopa.booking.adjustCostOf(b) } : null;
  };

  // 打診で呼んだ、ラストステージの出場者（人気の高い順。同じなら顔ぶれの並び）。先頭の1人が大トリを求める（show.initialOrder）
  casting.farewellGuests = function (state) {
    return castSingers(state)
      .filter((x) => !x.c.booked && Dopa.growth.isLastStage(state, x.s.id))
      .map((x) => x.s);
  };

  // 頼める歌手の数 − 残りの枠の数（0 なら、頼める歌手はみんな要る）
  casting.slack = function (state) {
    return casting.available(state).length - (casting.need() - state.cast.length);
  };

  // 提示した額（相場 × 提示の倍率。お金の桁で丸める）
  casting.amountOf = function (singer, feeKey) {
    return Dopa.money.round(singer.fee * casting.feeOf(feeKey).rate);
  };

  function pct(p) {
    return Dopa.calendar.fill(cfg().texts.pLabel, { pct: Math.round(p * 100) });
  }

  // 断られる確率の目安と理由（docs/api.md 7節 refusal.<fee> = { amount, p, pLabel, reasons: [{ text, delta }] }）。
  // 勢いの分 ＋ 提示の分 ＋ 相性の分（すでに出場が決まった歌手との仲よし・不仲）を足して config の幅に収める（D-012。見本の refuseChance）。
  // 実際の返事の抽選も、この p を使う
  casting.refusal = function (state, singer, feeKey) {
    const r = cfg().refusal;
    const texts = cfg().texts;
    const fill = Dopa.calendar.fill;
    const reasons = [];
    const buzzPart = Dopa.util.clamp((singer.buzz - r.buzz.from) * r.buzz.per, r.buzz.min, r.buzz.max);
    reasons.push({ text: fill(texts.buzz, { buzz: singer.buzz }), delta: round(buzzPart, r.decimals) });
    const feePart = r.fee[feeKey] || 0;
    if (feePart !== 0) reasons.push({ text: texts.fee[feeKey], delta: round(feePart, r.decimals) });
    // T-617（企画書15.2a「引く手あまた」。docs/api.md 11.7 (u3)）：持ち味の分。ほかに頼める歌手が残っていないときは下の lastResort で 0 になる（いまのまま）
    const sought = Dopa.singers.effectOf(singer, 'soughtAfter');
    if (sought && sought.refusal) reasons.push({ text: texts.soughtAfter, delta: round(sought.refusal, r.decimals) });
    // T-704（企画書16.3・16.7）：去年声がけを外した歌手の分（翌年だけ）
    if (Dopa.booking.holdsGrudge(state, singer.id)) reasons.push({ text: texts.grudge, delta: round(Dopa.config.booking.release.refusal, r.decimals) });
    // T-705（企画書16.5）：引退を宣言した歌手（声がけしていない）は、引退の場を選びたい
    if (Dopa.growth.isRetiring(state, singer.id) && !Dopa.booking.isBooked(state, singer.id)) reasons.push({ text: texts.farewell, delta: round(cfg().farewell.refusal, r.decimals) });
    for (const c of state.cast) {
      const rel = Dopa.singers.relationBetween(state.relations, singer.id, c.id);
      if (!rel) continue;
      const other = state.singers.find((s) => s.id === c.id);
      reasons.push({ text: fill(texts.relation, { name: other ? other.name : c.id, reason: rel.reason }), delta: round(r.relation[rel.kind] || 0, r.decimals) });
    }
    let p = round(Dopa.util.clamp(reasons.reduce((a, x) => a + x.delta, 0), r.range[0], r.range[1]), r.decimals);
    const must = casting.slack(state) <= 0 ? texts.lastResort : Dopa.cards.isNeeded(state, singer) ? texts.promise : null; // T-717：約束の最後の1人
    if (must) {
      reasons.push({ text: must, delta: -p });
      p = 0;
    }
    return { amount: casting.amountOf(singer, feeKey), p, pLabel: pct(p), reasons };
  };

  // 保留の確率（頼める歌手がみんな要るとき、約束の最後の1人（T-717）、保留を使い切った歌手は 0）。mayRefuse は、断ることがある（refusal の p が 0 より大きい＝
  // はじめの2つでない）とわかっているとき（見込みが何百回も呼ぶので、同じことを2回数えない）
  casting.holdChance = function (state, singer, mayRefuse) {
    if (!mayRefuse && (casting.slack(state) <= 0 || Dopa.cards.isNeeded(state, singer))) return 0;
    if ((state.offers.holds[singer.id] || 0) >= cfg().holdLimit) return 0;
    return cfg().hold;
  };

  // 返事（roll は 0 以上 1 未満の乱数。p 未満ならお断り、p 以上 p ＋ hold 未満なら保留、それ以外は承諾）
  casting.answerOf = function (roll, p, hold) {
    if (roll < p) return 'decline';
    if (roll < p + hold) return 'hold';
    return 'accept';
  };

  // その歌手が入ると、いまの出場者の「世代の取りこぼし」の足りなさ（show.lackOf。視聴率の係数と同じ物差し）がどれだけ減るか。乱数を引かない
  casting.lackCut = function (state, singer) {
    const cov = Dopa.show.coverage(state);
    return Dopa.show.lackOf(cov) - Dopa.show.lackOf(cov.map((v, g) => v + (singer.reach[g] || 0)));
  };

  // おまかせ（autoOffer）が次に打診する歌手（autoNext。企画書16.10「おまかせとおすすめは、足りない世代を埋める人から選ぶ」。docs/api.md 12.11。T-729）：
  // 約束の分（demandPick）→ 足りない世代があるあいだはずっと世代の分（generationPick）→ ふつうの決め方（autoPick）。1手ごとに決め直す。どれも乱数を引かない。
  // T-735・D-102：使うのは見込み（forecast.js）の中だけの軽い決め方。遊ぶ人のおまかせが頼む相手は、おすすめ（offerPlan）だけ
  // T-717：選ぶのは頼める札の歌手だけ（autoLists）。9.5節の balanced（全員を届く世代の埋まり具合 × 重みで選ぶ）とは違う選び方。
  // ふつうの決め方（T-105）：頼める札の歌手のうち、相場どおりの額が残りの予算に収まる歌手の中で、人気 ÷ ギャラの高い順（同じなら人気の高い順、顔ぶれの並び）。
  // 収まる歌手がいなければ、いちばん安い歌手（同じなら人気の高い順、顔ぶれの並び。予算を超えてよい）。頼める歌手がいなければ null
  casting.autoPick = function (state) {
    return pickFrom(state, autoPool(state));
  };

  // 軽いおまかせが頼む相手の範囲：行ごと（引退を宣言した人のよけ方は、おすすめと同じ askPool）。1人の決め方では、宣言していない人が札にいれば先に頼む
  const autoLists = (state) => askPool(state, Dopa.cards.askRows(state));
  function autoPool(state) {
    const list = autoLists(state).flat();
    const others = list.filter((s) => !Dopa.growth.isRetiring(state, s.id));
    return others.length ? others : list;
  }

  function pickFrom(state, list) {
    if (!list.length) return null;
    const left = Dopa.money.left(state.money);
    const index = indexOf(state);
    const fits = list.filter((s) => casting.amountOf(s, 'standard') <= left);
    if (fits.length) return fits.slice().sort(byValue(index))[0];
    return list.slice().sort((a, b) => casting.amountOf(a, 'standard') - casting.amountOf(b, 'standard') || b.popularity - a.popularity || index[a.id] - index[b.id])[0];
  }

  const EPS = 1e-9; // 同じ数とみなす幅（計算の誤差。ゲームの数値ではない）
  const DIGITS = 6; // 足りなさを比べるときの丸めの桁（足し算の順でずれる誤差を落とす。ゲームの数値ではない）

  // 出演の要求の分（T-707。企画書15.6・D-065 (6)「おまかせの打診は、出演の要求も見る」）：契約した会社の出演の要求にまだ足りない組があるとき、
  // 当てはまる歌手の中から、足りない世代の減り（lackCut）の大きい順に選ぶ（同じならふつうの決め方。残りに収まる人がいなければ、その中のいちばん安い人。
  // 協賛を失うより安い）。見る要求は、残りの枠と頼める歌手で、いまから果たせるものだけ（cards.plan）。2つに当てはまる歌手がいれば、
  // その人たちから選ぶ。足りない要求がない・もう満たせないときは null。乱数を引かない
  casting.demandPick = function (state) {
    const want = Dopa.binds.lacks(state).length ? Dopa.cards.plan(state, casting.available(state)).want : [];
    if (!want.length) return null;
    const pool = autoLists(state).flat();
    const hits = (s) => want.filter((x) => Dopa.binds.counts(x.bind, s)).length;
    const most = Math.max(0, ...pool.map(hits));
    return most ? pickFrom(state, topCut(state, pool.filter((s) => hits(s) === most))) : null;
  };

  // list のうち残りに収まる人の中で、足りない世代の減りがいちばん大きい人たち（収まる人がいなければ list のまま）
  function topCut(state, list) {
    const left = Dopa.money.left(state.money);
    const fits = list.filter((s) => casting.amountOf(s, 'standard') <= left).map((s) => ({ s, cut: casting.lackCut(state, s) }));
    if (!fits.length) return list;
    const most = Math.max(...fits.map((x) => x.cut));
    return fits.filter((x) => x.cut >= most - EPS).map((x) => x.s);
  }

  // 世代の分（docs/api.md 12.11。T-729）：いまの出場者で足りない世代があるとき、札の中で、残りの行が全員受けたときに足りなさ（show.lackOf）がいちばん
  // 小さくなる組（1行に1人。合計が予算の残りに収まる組だけ。同じ足りなさなら、前の行から人気 ÷ ギャラの高い人）を考え、その組の中で足りなさの減りがいちばん
  // 大きい人（断られても、まだ替えがきく）。足りない世代がない・収まる組がない・減る人がいないときは null（ふつうの決め方で選ぶ。
  // 収まる組がないほど予算が少ない年に、1人なら収まる人から減りの大きい順に頼むと、あとの行が安い人だけになって、かえって足りない世代が増える。T-729 で測った）。
  // 引退を宣言した歌手には、ほかに頼める人がいるあいだ頼まない（その人しかいない行は、組に入れない）
  casting.generationPick = function (state) {
    const base = Dopa.show.coverage(state);
    if (!(Dopa.show.lackOf(base) > EPS)) return null;
    const pool = autoPool(state);
    const value = byValue(indexOf(state));
    const rows = Dopa.cards
      .askRows(state)
      .map((list) => list.filter((s) => pool.includes(s)).sort(value).map((s) => ({ s, amount: casting.amountOf(s, 'standard') })))
      .filter((list) => list.length);
    // rest[i]：i 番目からあとの行で、世代ごとにいちばん届く人を足した数（これ以上は減らない）と、いちばん安い額の合計。見込みのない枝を先に切る
    const rest = [{ cov: base.map(() => 0), amount: 0 }];
    for (const list of rows.slice().reverse()) {
      const next = rest[0];
      rest.unshift({ cov: next.cov.map((v, g) => v + Math.max(...list.map((x) => x.s.reach[g]))), amount: next.amount + Math.min(...list.map((x) => x.amount)) });
    }
    const left = Dopa.money.left(state.money);
    let best = null;
    const chosen = [];
    const walk = (i, cov, paid) => {
      if (paid + rest[i].amount > left + EPS) return;
      if (i === rows.length) {
        const lack = Dopa.show.lackOf(cov);
        if (!best || lack < best.lack - EPS) best = { lack, list: chosen.slice() };
        return;
      }
      if (best && Dopa.show.lackOf(cov.map((v, g) => v + rest[i].cov[g])) >= best.lack - EPS) return;
      for (const x of rows[i]) {
        chosen.push(x.s);
        walk(i + 1, cov.map((v, g) => v + x.s.reach[g]), paid + x.amount);
        chosen.pop();
      }
    };
    walk(0, base, 0);
    if (!best) return null;
    const cuts = best.list.map((s) => ({ s, cut: casting.lackCut(state, s) })).sort((a, b) => (Math.abs(b.cut - a.cut) > EPS ? b.cut - a.cut : value(a.s, b.s)));
    return cuts.length && cuts[0].cut > EPS ? cuts[0].s : null;
  };

  // 軽いおまかせが次に頼む歌手（state は書き換えない）。いなければ null
  casting.autoNext = function (state) {
    return casting.demandPick(state) || casting.generationPick(state) || casting.autoPick(state);
  };

  // ---------------------------------------------------------------------------
  // 打診1回・おまかせ（uta.js の操作と、見込み（forecast.js）が同じ関数を使う。どれも state を書き換える：呼んだ側は複製した state を渡す）
  // ---------------------------------------------------------------------------

  // 承諾した歌手を出場者に入れ、ギャラを使ったお金に入れる（extra は一緒に払う行）。T-705（企画書16.5）：引退を宣言した歌手なら、どの提示で
  // 受けても、この番組が引退の場（ラストステージ）になる
  // T-717：その歌手の札の行が決まり、最初の曲順ではその位置に立つ（place。cards.js）
  casting.accept = function (state, singer, amount, feeKey, extra) {
    const label = Dopa.calendar.fill(Dopa.config.money.lineLabels.singer, { name: singer.name });
    const entry = { id: singer.id, fee: amount, feeKey, team: null };
    state.cast.push(entry);
    entry.place = Dopa.cards.fill(state, singer.id);
    state.money = Dopa.money.withLines(state.money, [], [{ key: 'singer', id: singer.id, label, value: amount }].concat(extra || []));
    delete state.offers.holds[singer.id];
    state.retiring = state.retiring.map((x) => (x.singerId === singer.id ? Object.assign({}, x, { lastStage: true }) : x));
  };

  // 打診1回（返事のスロット。rng から1つ引く）。承諾した歌手の提示した額は、その場で使ったお金に入る（予算を超えてもよい。docs/api.md 4.4節）。
  // 戻り：{ singerId, fee, amount, p, answer }（イベント offered の中身）
  casting.ask = function (state, rng, singer, feeKey) {
    const ref = casting.refusal(state, singer, feeKey);
    const hold = casting.holdChance(state, singer, ref.p > 0);
    const answer = casting.answerOf(rng.next(), ref.p, hold);
    if (answer === 'accept') {
      casting.accept(state, singer, ref.amount, feeKey);
    } else if (answer === 'decline') {
      state.offers.declined.push(singer.id);
      delete state.offers.holds[singer.id];
    } else {
      state.offers.holds[singer.id] = (state.offers.holds[singer.id] || 0) + 1;
    }
    Dopa.cards.settle(state); // T-717：行の札が尽きたら次の3人（cards.js の F1〜F4。乱数なし）
    state.offers.last = { singerId: singer.id, answer };
    return { singerId: singer.id, fee: feeKey, amount: ref.amount, p: ref.p, answer };
  };

  // 無理な演出を約束して頼む（T-705。企画書16.5。docs/api.md 12.4 (x5)）：相場どおりのギャラと演出の代金を払い、必ず承諾する（乱数を引かない）。
  // 戻り：farewellStageOf の形
  casting.askFarewellStage = function (state, singer) {
    const x = casting.farewellStageOf(state, singer);
    const label = Dopa.calendar.fill(Dopa.config.money.lineLabels.farewellStage, { name: singer.name });
    casting.accept(state, singer, x.fee, 'standard', [{ key: 'farewellStage', id: singer.id, label, value: x.cost }]);
    Dopa.cards.settle(state);
    state.offers.last = { singerId: singer.id, answer: 'accept' };
    return x;
  };

  // おまかせ：そろうまで打診を続ける（返事の抽選はある。docs/api.md 4.1節）。頼める歌手は残りの枠より少なくならず、保留は1人に holdLimit 回までなので、
  // 必ずそろう（頭の注）。選び方のために乱数を引かない（打診1回で1つ）。onAsk は打診1回ごとに ask の戻りで呼ぶ（省いてよい）。next は次に頼む人の決め方：遊ぶ人のおまかせは
  // おすすめの人（uta.js の doAutoOffer）、見込みの中（forecast.js）は軽い決め方 autoNext（省いたとき。何百回も試すため）
  casting.autoOffer = function (state, rng, onAsk, next) {
    while (state.cast.length < casting.need()) {
      const singer = (next || casting.autoNext)(state);
      if (!singer) break;
      const asked = casting.ask(state, rng, singer, 'standard');
      if (onAsk) onAsk(asked);
    }
  };

  // 打診を試すための写し（casting・cards・money.applyCut が書き換える所だけを複製する。ほかは渡した state と同じものを指す）
  casting.draftState = function (state) {
    const o = state.offers;
    return Object.assign({}, state, {
      cast: state.cast.map((c) => Object.assign({}, c)),
      choices: Object.assign({}, state.choices),
      offers: Object.assign({}, o, { declined: o.declined.slice(), holds: Object.assign({}, o.holds), rows: (o.rows || []).map((r) => Object.assign({}, r, { cards: r.cards.slice() })) }),
    });
  };

  // 打診のおすすめ（D-096 (3)・D-097・D-102。だれに頼むかを決めるのはここだけ。おまかせも、この人たちに頼む）：行ごとの頼める札から1人ずつ選ぶ組のうち、次の順でいちばん
  // よいもの { <行のキー>: singerId }。
  //   果たせる出演の要求（両方は無理なら、協賛の大きい会社）→ 引退を宣言した人をよける（ほかに頼める人のいる行だけ。askPool）→ 予算の残りを超えない →
  //   足りない世代の埋まり（全員が受けたときの足りなさ show.lackOf がいちばん小さい）→ ★の枚数 → 目標に届く見込み（断られる確率も入る。booking の recheck 組まで）
  // notes は札の予想と理由（reasons.noteOffer）。行が多い年は、要求に当てはまる人・★・予想の高い人と、行でいちばん安い人を残して（果たせる要求は減らさない）、
  // config の ways 組までにしぼる
  casting.offerPlan = function (state, notes) {
    const { sumOf, bestOf } = Dopa.util;
    const open = state.offers.rows.filter((r) => !r.filledBy);
    const binds = Dopa.binds.lacks(state).map((x) => x.bind);
    const all = Dopa.cards.askRows(state);
    const shy = (s) => Dopa.growth.isRetiring(state, s.id) && all.some((list) => list.includes(s) && list.some((y) => !Dopa.growth.isRetiring(state, y.id))); // よけられる人
    const lists = askPool(state, all).map((list) =>
      list
        .map((s) => {
          const { rating, reason } = notes[s.id];
          const wanted = binds.filter((b) => Dopa.binds.counts(b, s)).length;
          return { s, star: reason.star, cost: casting.amountOf(s, 'standard'), wanted, shy: shy(s), light: rating * (1 - casting.refusal(state, s, 'standard').p) };
        })
        .sort((a, b) => b.wanted - a.wanted || a.shy - b.shy || b.star - a.star || b.light - a.light),
    );
    const most = bestKept(state, lists.map((list) => list.map((x) => x.s)));
    while (lists.reduce((a, x) => a * x.length, 1) > cfg().auto.ways) {
      const long = lists.reduce((a, b) => (b.length > a.length ? b : a));
      const cheap = long.reduce((a, b) => (b.cost < a.cost ? b : a));
      const drops = long.slice().reverse().filter((x) => x !== cheap);
      const keeps = (x) => bestKept(state, lists.map((list) => list.filter((y) => y !== x).map((y) => y.s))) >= most;
      long.splice(long.indexOf(drops.find(keeps) || drops[0]), 1);
    }
    const ways = lists.reduce((all, list) => all.flatMap((w) => (list.length ? list.map((x) => w.concat(x)) : [w])), [[]]);
    const left = Dopa.money.left(state.money);
    const cov = Dopa.show.coverage(state);
    const singers = (w) => w.map((x) => x.s);
    const lack = (w) => Dopa.show.lackOf(cov.map((v, g) => v + sumOf(w, (x) => x.s.reach[g] || 0)));
    const way = bestOf(
      ways,
      [
        (w) => bestKept(state, w.map((x) => [x.s])),
        (w) => -sumOf(w, (x) => x.shy),
        (w) => Math.min(0, Dopa.money.round(left - sumOf(w, (x) => x.cost))),
        (w) => -round(lack(w), DIGITS),
        (w) => sumOf(w, (x) => x.star),
      ],
      (w) => sumOf(w, (x) => x.light),
      (w) => Dopa.forecast.lookOffer(state, singers(w)).chance,
      Dopa.config.booking.recheck,
    );
    return Object.fromEntries(open.map((r) => [r.key, (singers(way).find((s) => r.cards.includes(s.id)) || { id: null }).id]));
  };

  // 歌手 singers に頼む順（いつもこの決まり1つ。D-100）：出演の要求に当てはまる人 → 足りない世代の減り（lackCut）の大きい人（断られても、まだ替えがきくうちに）→
  // 行の並び（札のない歌手は顔ぶれの並びで最後）。渡された並びにはよらない
  casting.askOrder = function (state, singers) {
    const binds = Dopa.binds.lacks(state).map((x) => x.bind);
    const cards = state.offers.rows.flatMap((r) => r.cards).concat(state.singers.map((s) => s.id));
    const at = singers.map((s) => ({ s, wanted: binds.some((b) => Dopa.binds.counts(b, s)), cut: round(casting.lackCut(state, s), DIGITS), place: cards.indexOf(s.id) }));
    return at.sort((a, b) => b.wanted - a.wanted || b.cut - a.cut || a.place - b.place).map((x) => x.s);
  };

  // 打診の操作 asks（offer・offerFarewellStage。1人に1つ）を、頼む順（askOrder）に並べかえたもの。中身は渡されたもののまま（提示の額は順に効かない）
  casting.sortAsks = function (state, asks) {
    const order = casting.askOrder(state, state.singers.filter((s) => asks.some((a) => a.singerId === s.id))).map((s) => s.id);
    return asks.slice().sort((a, b) => order.indexOf(a.singerId) - order.indexOf(b.singerId));
  };

  function indexOf(state) {
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    return index;
  }

  // 人気 ÷ ギャラの高い順（同じなら人気の高い順、顔ぶれの並び）
  function byValue(index) {
    return (a, b) => b.popularity / b.fee - a.popularity / a.fee || b.popularity - a.popularity || index[a.id] - index[b.id];
  }

  // ---------------------------------------------------------------------------
  // 出場歌手の発表（組み分け・話題性・注目度・他局の反応・見込み）
  // ---------------------------------------------------------------------------

  function castSingers(state) {
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    return state.cast
      .map((c) => ({ c, s: state.singers.find((x) => x.id === c.id) }))
      .filter((x) => x.s)
      .sort((a, b) => b.s.popularity - a.s.popularity || index[a.s.id] - index[b.s.id]);
  }

  // 最初の組み分け（docs/api.md 5節の暫定：人気の高い順に、朱組・銀組と交互に入れる）。state.cast の team を書く（呼んだ側は複製した state を渡す）
  casting.splitTeams = function (state) {
    const keys = Dopa.config.teams.map((t) => t.key);
    castSingers(state).forEach((x, i) => {
      x.c.team = keys[i % keys.length];
    });
  };

  // 組ごとの歌手の id（人気の高い順）。{ shu: [id], gin: [id] }
  casting.teams = function (state) {
    const out = {};
    for (const t of Dopa.config.teams) out[t.key] = [];
    for (const x of castSingers(state)) if (x.c.team && out[x.c.team]) out[x.c.team].push(x.s.id);
    return out;
  };

  // 発表で話題性が動く（企画書2節）。出場者それぞれに config.announce.buzz の all（初出場は rookie も）と、
  // 持ち味「引く手あまた」の effect.buzz（T-617）を足し、statRange に収める。state.singers を書き換える（呼んだ側は複製した state を渡す）
  casting.announceBuzz = function (state) {
    const b = Dopa.config.announce.buzz;
    const range = Dopa.config.singer.statRange.buzz;
    for (const c of state.cast) {
      const s = state.singers.find((x) => x.id === c.id);
      if (!s) continue;
      let delta = b.all;
      if (Dopa.singers.tierOf(s.appearances) === 'rookie') delta += b.rookie;
      const sought = Dopa.singers.effectOf(s, 'soughtAfter'); // T-617：引く手あまたは、出れば話題性が大きく上がる（11.7 (u3)）
      if (sought && sought.buzz) delta += sought.buzz;
      s.buzz = Dopa.util.clamp(s.buzz + delta, range[0], range[1]);
    }
  };

  // 注目度（出場者の話題性の平均。整数。見本の発表の画面）
  casting.attention = function (state) {
    const list = castSingers(state);
    if (!list.length) return 0;
    return Math.round(list.reduce((a, x) => a + x.s.buzz, 0) / list.length);
  };

  casting.rookieCount = function (state) {
    return castSingers(state).filter((x) => Dopa.singers.tierOf(x.s.appearances) === 'rookie').length;
  };

  casting.rivalReaction = function (buzz) {
    const list = Dopa.config.announce.rivalReactions;
    for (const r of list) if (buzz >= r.minBuzz) return r.text;
    return list[list.length - 1].text;
  };

  // 見込み（{ key, label }。乱数を引かない）。点 ＝ 人気の平均 × weights.popularity ＋ 注目度 × weights.buzz
  casting.outlook = function (state) {
    const o = Dopa.config.announce.outlook;
    const list = castSingers(state);
    const pop = list.length ? list.reduce((a, x) => a + x.s.popularity, 0) / list.length : 0;
    const score = pop * o.weights.popularity + casting.attention(state) * o.weights.buzz;
    let key = o.levels[o.levels.length - 1].key;
    for (const l of o.levels) {
      if (score >= l.min) {
        key = l.key;
        break;
      }
    }
    const item = Dopa.util.find(Dopa.config.outlooks, key);
    return { key, label: item ? item.label : '' };
  };

  Dopa.casting = casting;
})(typeof globalThis !== 'undefined' ? globalThis : this);
