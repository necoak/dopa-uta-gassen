'use strict';
// ドパ歌のエンジンの入口（docs/api.md 3節〜7節。Dopa.engine）。T-103：入口4つ・暦（advance）・履歴・予算会議。
// M1・M1.5 のあいだは仮の名前空間に置き、M2 の最初の差し替えの回（T-201。D-009）で Dopa.engine に入れ替えた
// （テンプレートの見本のゲームのエンジン engine.js は消した。ファイルの名前は uta.js のまま）。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。apply は渡された state を書き換えず、新しい state とイベントを返す。
// view・actions は乱数を引かない。数値と文はすべて config。
//
// T-103 で作ったもの：create、year の advance（4.2節）、予算会議（budget：spinBudget → proceed）、履歴、勢い・人気の上下。
// T-104 で足したもの：企画会議（plan：pickTheme・pickHost → proceed）、スポンサー営業（sponsor：toggleSponsor → proceed）、
// 演出の発注（stage：toggleStage → proceed）、view の next.daysUntil。
// T-105 で足したもの：歌手の打診（offer：offer・autoOffer → proceed。お断りの確率と組み分けの決まりは casting.js）、
// 出場歌手の発表（announce：入るときに最初の組み分けと話題性の動き → swapTeam → proceed）、view の singers[].cast・team。
// T-106 で足したもの：勝手に起きるもの（rollRandom）のうちスポンサーのニュース（news：proceed、不祥事は searchSponsor も）と
// 急な話（guest：inviteGuest・passGuest。D-021）、ケチ進行（cut：cut・proceed。closeEvent で残りが0を割っていたら入る。削り方は money.js）。
// T-107 で足したもの：勝手に起きるもの（rollRandom）のうち歌手のトラブル（軽いものは履歴だけ、重いものは画面 trouble：shrink・substitute。
// 起きやすさ・代役の候補・手当ては trouble.js）。降板した歌手は出場者から外し、今年の降板（dropouts）と降板が起きた年（dropoutYears）に残す。
// T-108 で足したもの：曲順の発表（order：入るときに最初の曲順 → swap → proceed）、本番（show：入るときに showStarted、
// perform を出場者の数だけ → 最後に showEnded → proceed で result）。曲順・出来・視聴率・他局・審査の決まりは show.js。
// T-109 で足したもの：結果（show の proceed で yearJudged → result：nextYear・retire・toEnding）と終わり（ending：finish）。
// 評価・続投・勇退・翌年の予算の減り・目標の上がり方・終わりの結果カードの決まりは result.js。
// nextYear は次の年の目標・前の年の差し引き（budgetPenalty。前借りの分。条件を落とした分は T-707 でなくした）・去年の結果（予算会議の当たりやすさ）を入れてから年を空にする。
// T-110 で足したもの：nextYear の年をまたぐ育ち（出場回数と格・数値の動き・引退と引退のほのめかし・デビュー・相性の入れかわり。決まりは growth.js）。
// yearStarted.farewell に引退した歌手、新人がいれば続けて debuted。view の singers[].farewellHint
// T-204 で足したもの（D-048 (5)(6)。docs/api.md 7節「view の書き足し（T-204）」・3節「longNames の決まり」）：view の singers[].dropped、
// offer の refusal.<fee>.leftAfter・over、news.leftAfter・toCut、trouble.candidates[].leftAfter・countAfterShrink、
// cut.options[].leftAfter と、create の longNames（singers.js）。どれも乱数を引かず、本流の乱数の引く順は変えない
// T-301 で足したもの（M3。docs/api.md 7節「view の書き足し（M3）」）：view の show.toriIndex・ootoriIndex（show.js の showView）、
// plan.hosts[].leftAfter・plan.leftAfter。どれも乱数を引かず、state も乱数の引く順も変えない
// T-502 で足したもの（M5。docs/api.md 7節「view の書き足し（M5）」）：view の show.winner・winnerLabel（show.js の showView）、
// budgetMeeting.leftAfter。どれも乱数を引かず、state も乱数の引く順も変えない
// T-603 で足したもの（M6。docs/api.md 11.2 (q1)〜(q6)・11.7 (u2)。企画書15.2・15.2a・15.5）：view の singers[] の genreShort・rank・blurb・themeFit・
// star・trait・face（singers.js の view）、policy（policyView）、plan.themes[].favors。どれも乱数を引かず、state も乱数の引く順も変えない
// T-303（M3。docs/api.md 8.1節）：create の v を config.storage.stateVersion から入れる（値は 1 のまま。save.js の toRun・resume と同じ定数）
// T-606 で足したもの（M6。docs/api.md 11.3 (r1)(r1')(r2)・9.5節。企画書15.3）：view の plan・sponsor・stage の recommended（決まりは
// money.js の recommend*。config.recommend）、企画会議・スポンサー営業・演出の発注を開くときにおすすめを選んだ draft で
// 始める（config.recommend.preselect）、view の notice（知らせだけの画面。config.notice と NOTICE_WHEN）、yearSeconds の noticeHold × 回数。
// どれも乱数を引かない（乱数の引く順は T-605 と同じ。開いたときの draft が変わるだけで、state の形も同じ）
// T-619 で足したもの（M6。docs/api.md 11.3 (r3)(r4)。企画書15.3。D-072 (k2)(k3)）：知らせだけの画面を3つ（打診のそろったあと・本番の全員のあと・
// ケチ進行で0以上に戻ったあと。config.notice と NOTICE_WHEN の full・done・recovered）、ケチ進行の autoCut（おまかせで削る。actions のいちばん後ろ）。
// どれも乱数を引かず、state の形も乱数の引く順も変えない（sim の AI は autoCut を使わない）
// T-701 で外したもの（M7。企画書16.1。docs/api.md 12.1。D-073）：歌手を育てるスロットの予定のイベント3つ（5月26日・8月20日・10月5日）と、その phase・
// 操作・イベント・view・state。16.1 の文 → 式：「プレイヤーが歌手を直接育てる手段は持たない」＝操作がない。「歌手の数値は年の中のできごとと毎年の
// 伸び・衰えだけで動く」＝doAdvance の (4) calendar.rollAmbient（勢い・人気の上下）・(3)(d) の週刊誌の報道・発表の話題性（casting.announceBuzz）と、
// nextYear の growth.nextYear。どの式・値も変えていない。乱数の順は下の「乱数を引く順」の T-701 の行
// T-703 で足したもの（M7。企画書16.2・16.3・16.7。docs/api.md 12.2。D-073〜D-075）：声がけ会議（booking：選ぶ操作 → proceed で
// bookingClosed。選ぶ操作は T-716 で toggleCandidate に替わった）、打診に入るときの合流（声がけした歌手を出場者に入れる）、発表の確定での残りの払い、view の booking・singers[].booked。
// 16節の文 → 式の対応とお金の決まりは booking.js の頭の注、曲順の位置は show.js の slotIndex・initialOrder。どれも乱数を引かない
// T-704 で足したもの（M7。企画書16.3・16.4・16.7。docs/api.md 12.3。D-074 (b7)(b8)・D-075 H1・D-076 (2)・D-077 (2)・D-078 (4)）：約束を破る
// （打診の画面の releaseBooking＝外す → bookingReleased・fed、曲順の確定で枠を動かした歌手の調整費と機嫌 → bookingMoved）、その見込み（view の
// offer の release（T-717 から booked[]）・order.adjust・adjustCost・leftAfterAdjust）、state の grudges（約束を破られた歌手）、急上昇（surged。声がけ会議のあとだけ）、
// イベント枠の印（order・show の featureIndex・featureFit、performed の feature）、booking.slots[].note。決まりは booking.js の頭の注
// T-704 の足し分「今年の話題」（企画書16.4。D-079）：state の surged（その年に急上昇した歌手。声がけ済みも）、view の singers[].surged、
// order・show の slots[].surgedBoost・surgedClosing、show.extras の1行、performed の surged・surgedBoost。決まりは show.js の頭の注
// T-705 で足したもの（M7。企画書16.5・16.7。docs/api.md 12.4。D-074 (b9)・D-075 H5）：引退宣言（advance の (1.5)。イベント retireAnnounced）、state の
// retiring、引退を宣言した歌手の打診（提示 farewell と、操作 offerFarewellStage）、ラストステージ（打診で受けた歌手は最初の曲順で大トリ）。
// view の singers[].retiring・lastStage・retireAway、offer の farewellFee・farewellStage・displaces（T-717 から rows[].cards[]）（と refusal.farewell）、order・show の
// slots[].lastStage・lastStageBoost・lastStageClosing、show.extras の1行、performed の lastStage・lastStageBoost、result.lastStage。
// 16節の文 → 式の対応は growth.js・casting.js・show.js の頭の注
// T-706 で足したもの（M7。企画書16.5・16.7。docs/api.md 12.4 (x1)。D-074 (b10)(b15)・D-075 H3）：活動自粛（企画書の「謹慎」。advance の (1.4) 打診の前は
// 止めない知らせ、(3) の先頭 打診のあとは画面 trouble。イベント suspended）、state の suspended、view の singers[].suspended。
// 16節の文 → 式の対応は trouble.js の頭の注
// T-707 で足したもの（M7。企画書15.6・16.6・16.7。docs/api.md 12.5。D-065・D-074 (b3)(b4)）：スポンサーの縛り。1回目は縛りの形と指名：state の binds、
// view の sponsor.options[].binds・nominee、booking.slots[].nominatedBy、singers[].nominatedBy、stage.options[].banned・banReason、声がけ会議の draft に指名の歌手。
// 決まりは binds.js の頭の注。結果を見てから判定する条件（sponsorChecks）はなくした（result.js）。
// 2回目はその場の判定：声がけ会議の確定・打診での取り消し・発表の確定・曲順の確定で縛りを破ったら、そのスポンサーが撤退する（イベント sponsorBroken、
// state の broken、履歴の目立つ行）。押す前の見込みは view の booking・offer.booked[].release・announce・order の breaks・leftAfterBreaks で、確定と同じ関数
// （binds.preview・settle）。view の policy.binds・result.sponsorBroken、おまかせの打診の出演の要求の分（casting.demandPick）。どれも本筋の乱数を引かない
// T-716 で変えたもの（M7。企画書16.8。docs/api.md 12.9。D-086・D-087）：出演交渉（phase booking）は、枠ごとに3人までの候補（state.booking.rows）から選ぶ。
// 操作 toggleCandidate、view の booking（rows・demands・recommended）。決まりは booking.js・binds.js の頭の注。2回目は出演交渉のスロット：
// 1回目の proceed で回して（bookingSpun。stage 'spun'。知らせだけの画面）、2回目の proceed で閉じる（いままでの bookingClosed の並び）。だれも選んでいなければ回さずに
// 閉じる。view の booking.spins・hits、singers[].hit、order・show の slots[].hitBoost、performed の hit・hitBoost、counts.spins の booking・bookingReach
// T-717 で変えたもの（M7。企画書16.8。docs/api.md 12.9）：打診は、空いている位置ごとに3人までの札（state.offers.rows。cards.js）の中から頼む。
// view の offer（rows・booked・demands）、cast の place（最初の曲順）。約束の最後の1人は断らない（casting.refusal）。決まりは cards.js の頭の注
// T-721 で変えたもの（企画書16.9。docs/api.md 12.10。D-088）：毎年ちがう企画会議。年の始めに今年の空気・3つの企画・3人の司会を決め（state の air。lastPlan・hitCount）、
// 選べるのはその3つずつだけ。企画は決まり（rules）だけを持ち、出演交渉の札とスロット・当たりの組数・接戦・演出の代金を変える。決まりは plan.js の頭の注。
// view の air・plan（themes・hosts・odds）・policy.theme・booking の tiers と bonus・stage.options[].baseCost、bookingSpun の bonus、yearStarted の air
// T-722 で足したもの（同じ節）：空気・去年と同じ・司会の当たり外れ・裏番組が本番で効く（plan.js の flatParts、show.js の uraDrain）。年の始めの1歩に「今年の空気：…」の主な話、
// 企画会議と出演交渉の履歴の文に上乗せと回した組の数。state の形・乱数の引く順は変えない
// T-729 で足したもの（企画書16.10。docs/api.md 12.11。D-090）：根拠を見て選べる出演交渉。画面が呼ぶ口 board（目標に届く見込み。forecast.js。state を書き換えず、本筋の乱数を引かない。
// T-735 で { chance, gens } だけにし、boardChange と view の booking の tiers・slots・札の fit・nominatedBy をなくした）、view の booking の札の cost・reach、
// 打診の札の reach と行の recommended、show.avg、performed の avgAfter。おまかせの打診は、足りない世代があるあいだ世代を埋める人から頼む（casting.js の autoNext）。
// 打診1回・おまかせ・演出の行・おまかせで削るの中身は、見込みが同じ関数を使えるように casting.js・money.js へ移した（乱数の引く場所・順は同じ）
// T-734 で変えたもの（企画書16.12。docs/api.md 12.12。D-093・D-094）：出演交渉（phase booking）を1年に3回開く（予定のイベント booking・summer・trend。config.booking.rounds。
// 5月 大トリ・トリ・中締め／8月 はじめの2組／9月 イベント枠）。打診は10月10日。夏フェスの順位と今年の流行り（state の season。season.js）、今年もう札に出た歌手（shown）、
// おすすめ（state.booking.rec）。作戦3つ（pickTactic）はなくした。お金・約束・縛りの判定は、回ごとに閉じるときに動く（指名の判定は8月だけ。枠を求める指名はなくした）
// H-074 (1)：同じ歩みの中で引退宣言のあとに活動自粛になったら、宣言をなかったことにする（growth.unannounce）
//
// state の形（JSON にできる素の値だけ）：
//   { v, game: 'uta', seed, rng, mode,
//     year, target, missStreak, phase, day,
//     singers: [singer], relations: [relation], nextSingerId,    // singers.js の形
//     done: [予定のイベントのキー],                              // 今年閉じた予定のイベント（キーは、出演交渉の3回のほかは phase の名前と同じ）
//     event: { key, day, random, scheduled? } | null,            // いま開いているイベント（key は phase の名前。scheduled は出演交渉の予定のイベントのキー（booking・summer・trend）。T-734）
//     meeting: { spun, amount, jackpot } | null,                 // 予算会議のスロット（phase budget のあいだ）
//     draft: { theme, host } | { sponsors: [id] } | { stage: [id] } | null,  // 企画会議・スポンサー営業・演出の発注で選んでいる途中のもの（そのイベントのあいだ）
//     choices: { theme, host, sponsors: [id], stage: [id] },     // 今年決まったもの（proceed で決まる。ケチ進行で変わる。T-108 の本番・T-109 の判定が読む）
//                                                                // sponsors は不祥事で撤退したスポンサーを外し、見つかった代わりのスポンサーを足す（T-106）
//     booking: { round, stage, rows: [{ key, cards: [{ singerId, tier, rating, needed, star, reason }], picks: [id] }], rec, spins } | null,  // 出演交渉のその回の候補と、選んでいる途中のもの（phase booking のあいだ。T-716、booking.js の頭の注）
//     bookings: [{ slot, singerId, base, deposit, rest, moved, mood, tier, prob, hit, boost }],  // 今年の声がけ（いま生きている約束。T-703、booking.js の頭の注）
//     season: { fest: [{ singerId, crowd }] | null, trend: キー | null },  // 夏フェスの順位と今年の流行り（年の始めは両方 null。T-734、season.js の頭の注）
//     shown: [singerId],                                          // 今年の出演交渉の札にもう出た歌手（年の始めは空。T-734）
//     grudges: [{ singerId, year }],                              // 約束を破られた（声がけを外された）歌手と、その年（年をまたいで残す。翌年だけ効く。T-704、booking.js の頭の注）
//     binds: [{ sponsorId, key, … }],                             // 今年のスポンサーの縛り（スポンサー営業のあいだは全社、閉じたあとは契約した社だけ。年の始めは空。T-707、binds.js の頭の注）
//     broken: [{ sponsorId, name, bindKey, text, amount }],       // 今年、縛りを破って降りられたスポンサー（破った順。年の始めは空。T-707、binds.js の頭の注）
//     surged: [singerId],                                         // 今年急上昇した歌手＝今年の話題（起きた順。1人1回。年の始めは空。D-079、show.js の頭の注）
//     retiring: [{ singerId, day, lastStage, away }],             // 今年、引退を宣言した歌手（宣言した順。年の始めは空。T-705、growth.js の頭の注）
//     suspended: [{ singerId, day, before }],                     // 今年、活動自粛になった歌手（起きた順。年の始めは空。T-706、trouble.js の頭の注）
//     cast: [{ id, fee, feeKey, team, booked?, place? }],         // 今年の出場者（先頭に声がけした歌手（booked は枠のキー。fee 0。T-703）、続けて承諾した順。fee は提示した額。team は発表の前は null。T-105、casting.js）
//     offers: { declined: [id], holds: { id: 回数 }, last: { singerId, answer } | null, rows? },  // 今年の打診の記録（T-105）。rows は打診を開いたときにできる行と札（T-717、cards.js の頭の注）
//     money: money.js の形, budgetPenalty, lastYear: { avgRating, rivalDiff, rank } | null,
//     happened: { boom, scandal, guest, heavy },                  // 今年もう起きた勝手に起きるもの（boom・scandal・guest は1年に1回まで。T-106）。
//                                                                // heavy は今年の重いトラブルの回数（config.trouble.heavy.maxPerYear まで。T-107）
//     trouble: { singerId, team, kind } | null,                   // いま開いている降板（phase trouble のあいだ。team は発表の前は null。T-107、trouble.js）
//     dropouts: [{ singerId, kind, day, choice, subId }],         // 今年の降板（手当てを決めた順。choice は shrink・substitute、subId は代役か null。T-107）
//     dropoutYears: [year],                                       // 降板が起きた年（年をまたいで残す。企画書 I1。T-107）
//     farewellHints: [singerId], farewells: [{ id, name, year }], // 引退のほのめかしと、引退した歌手（年をまたいで残す。T-110、growth.js の頭の注）
//     news: { kind, sponsorId, delta, searched, found, replacementId } | null,  // スポンサーのニュース（phase news のあいだ。T-106）
//     guestOffer: { id } | null,                                  // 急な話の出演者（phase guest のあいだ。T-106）
//     guest: { id, at, length } | null,                           // 呼んだ急な話（本番の時刻 at（0時からの分）と長さ length（分）。T-108 が使う。ケチ進行でとりやめると null）
//     reuseSet,                                                   // ケチ進行でセットを去年の使い回しにしたか（T-108 の視聴率が使う）
//     order: [singerId] | null,                                   // 曲順（出る順の歌手の id。曲順の発表に入るときに作る。T-108、show.js の頭の注）
//     show: show.js の形 | null,                                  // 本番の進み（本番に入るときに作る。T-108。結果の判定（T-109）が読む）
//     borrow,                                                     // 今年の前借りの合計（億円。D-019。翌年の予算会議の額から引く。引くのは T-109）
//     cutting: { done: [文], gain } | null,                       // ケチ進行（phase cut のあいだ）。done はこのケチ進行でやったこと
//     cuts: [文],                                                 // 今年のケチ進行でやったことの全部（結果の画面の記録。T-109）
//     cutTimes,                                                   // 今年ケチ進行の画面に入った回数（終わりの結果カードの「ケチ進行の回数」。T-109）
//     air: { key, themes: [id], hosts: [id] }, lastPlan: { theme, themes, hosts } | null, hitCount,  // 今年の空気と企画会議に出る3つずつ・去年の企画（年をまたいで残す）・出演交渉で当たった組の数の合計（T-721、plan.js の頭の注）
//     judged: result.js の形 | null,                              // 今年の結果の判定（本番を閉じたときに作り、result のあいだ残す。T-109）
//     history: [result.js の形],                                  // 年ごとの結果（年をまたいで残す。T-109）
//     ending: { reason } | null, finished,                        // 終わり（retire・toEnding で ending、finish で finished が true。T-109）
//     feed: [feedItem],                                          // 今年の履歴（古い順。月の見出しは持たず、view で入れる）。行の大事さ（major・alert）は行を作ったときに決めて変えない（T-609）
//     counts }                                                   // 今年の秒数の材料（企画書 I5。下の yearSeconds）
//   counts = { steps: { month, week, day }, opened, spins: { budget, booking, bookingRounds, bookingReach, offer, search }, show, performs }
//     steps：advance の歩みの回数を、その歩みの進み方ごとに。opened：eventOpened を出した回数（予定・勝手に起きたもの・ケチ進行）。
//     spins：スロットの回数（予算会議・出演交渉で回した組（bookingRounds は回した回数。1年に最大3）・打診の返事・代わりのスポンサー探し）。bookingReach は出演交渉で、はじめの2つがそろった組の数（当たり・リーチ）。show：本番に入ったら 1。performs：perform の回数
//
// 乱数を引く順（変えると、同じシードの結果が全部変わる。docs/api.md 1節）：
//   create：singers.createRoster（singers.js の順）。Dopa.singers.fromSeed(seed) と同じ顔ぶれになる
//   advance：1日ごとに (1) 日ごとの予定の履歴（乱数なし）→ (1.4) 打診の前の活動自粛（T-706。本筋の乱数なし）→ (1.5) 引退宣言（T-705。本筋の乱数なし）→ (2) 予定のイベントの日なら開いて止まる（乱数なし）
//            → (3) 打診のあとの活動自粛（T-706。本筋の乱数なし。起きたら画面 trouble で、その日はここで終わる）→ 勝手に起きるものの抽選（rollRandom。下の順）→ (4) 何も起きなければ calendar.rollAmbient の順
//   rollRandom（1日ごと。docs/api.md 4.3節の表の順。起きうる期間のものだけ引く。1つ起きたら、その日はそこで終わる）：
//     (a) 好調：スポンサー営業を閉じたあと、契約したスポンサーがいて、今年まだなら chance(news.boom.prob)。起きたら pick（どのスポンサーか）
//     (b) 不祥事：スポンサー営業を閉じたあと、代わりでないスポンサーがいて、今年まだなら chance(news.scandal.prob)（撤退するのは協賛のいちばん大きいスポンサー。乱数なし）
//     (c) 急な話：演出の発注を閉じたあと、曲順の発表の日より前で、今年まだなら chance(guest.prob)。起きたら pick（guest.options のどれか）。
//         残りが出演料に足りなければ、履歴の行だけ（その日は (4) も引かない）
//     (d) 軽いトラブル（T-107）：打診を閉じたあと、本番の前の日まで（出場者がいれば）chance(trouble.light.prob)。
//         起きたら pick（出場者の誰か）→ weighted（中身）→ 週刊誌の報道なら between（話題性の動く幅）。履歴の行だけ（その日は (4) も引かない）
//     (e) 重いトラブル（T-107）：(d) と同じ期間で、今年 trouble.heavy.maxPerYear 回より少なければ chance(trouble.dayChance)。
//         起きたら weighted（誰に。trouble.risk の重み）→ weighted（中身）。画面 trouble
//     スポンサー営業より前と、スポンサーなしの年の演出の発注より前は、T-105 までと同じ（乱数を引かない）。
//     T-107 で、打診を閉じた翌日からは (d)（と (e)）の乱数を毎日引くようになった。打診を閉じるまでの乱数の順は T-106 と同じ。
//     chance は rng.chance の決まりどおり、確率が 0 以下か 1 以上なら乱数を引かない。pick は候補が1つでも1つ引く
//   T-701（企画書16.1。D-073）：予定のイベントが3つ減り、その日だった5月26日・8月20日・10月5日も、ほかの日と同じく (3)(4) を引く（育成のスロットの
//   3つの乱数はなくなった）。1年目は5月25日まで T-700 までと同じ乱数・同じ state で、5月26日から先の全部（2年目からも）が変わった。
//   create・nextYear・ほかの操作の中で引く順は変わらない
//   T-703（企画書16.2・16.3。D-073・D-074 (b3)）：乱数を引く場所は足していない（声がけ会議を開く・選ぶ操作・proceed、打診に入るときの
//   合流、発表の確定のどれも引かない）が、暦が変わったので引く順がずれる：
//     - スポンサー営業が 6月2日 → 5月19日。(a)(b)（好調・不祥事）は、契約していれば5月20日から毎日引く（前は6月3日から）。
//       5月19日は開いて止まるので (3)(4) を引かず、6月2日はほかの日と同じく (3)(4) を引く
//     - 5月26日（声がけ会議）は開いて止まるので (3)(4) を引かない
//     - 打診の返事は、声がけした歌手の分だけ引く回数が減る（声がけした歌手は返事のスロットを回さない）
//   1年目は5月18日まで T-701 までと同じ乱数・同じ state で、5月19日から先の全部（2年目からも）が変わった。1日の中で引く順・操作の中で引く順は変わらない
//   T-704（企画書16.4・16.7。D-076 (2)）：声がけ会議を閉じたあと（5月27日から）の (4) rollAmbient だけが変わる。何か流れる日の「どれか」の重みに急上昇が
//   入り（引く数は同じ1回だが、選ばれるものが変わる）、急上昇なら 歌手（pick）→ 人気の幅（between）→ 勢いの幅（between）と引く（ほかの上下より1つ多い）。
//   1年目は5月26日まで T-703 までと同じ乱数・同じ state で、5月27日から先の全部（2年目からも）が変わった。
//   releaseBooking・曲順の確定（調整費）・相場の決め直し・grudges の持ち越し（nextYear）・今年の話題（D-079）：乱数を引かない
//   T-705（企画書16.5・16.7）：本筋の乱数を引く場所・順は T-704 までと同じ。引退宣言（するか・日・来るか）は、シードと年と歌手の id から作った
//   別の流れで決める（growth.announcePlan。show.rivalYear と同じ作り）。offerFarewellStage は返事のスロットを回さないので引かない（そのぶん打診で引く
//   回数が減る）。ほのめかしは2年目の始めから立つので、1年目は T-704 と同じ state（足した retiring の空の配列のほか）。2年目からは、宣言した歌手の
//   お断り・ラストステージ・おまかせの選び方で結果が変わる
//   T-706（企画書16.5・16.7）：本筋の乱数を引く場所は足していない。活動自粛（なるか・日）は、シードと年と歌手の id から作った別の流れで決める
//   （trouble.suspendPlan）。活動自粛になった歌手がいない年は、T-705 と同じ乱数・同じ state（足した suspended の空の配列のほか。1年目から）。
//   いる年は、打診の前なら引く順はそのままで、勢いの上下の pick の候補からその歌手が抜け、打診で引く回数が（空いた枠の分）増える。
//   打診のあとなら、画面が開くのでその日の (3)(4) を引かず、次の日からの引く順が1日ぶんずれる
//   T-707（企画書15.6・16.6）：本筋の乱数を引く場所・順は T-706 までと同じ。指名の歌手と枠は、シードと年とスポンサーの id から作った別の流れで決める
//   （binds.draw）。結果が変わるのは、翌年の予算の減りがなくなった分（2年目から）と、開いたときの声がけ・禁止の演出で選び方が変わった分だけ。
//   2回目（その場の判定・おまかせの出演の要求の分）も引く場所・順は同じ。撤退でスポンサーが1社もいなくなった年は、不祥事で降りたときと同じく、
//   そのあとの (a)(b) を引かない。おまかせは打診1回に1つのままで、だれに頼むかが変わる
//   T-716 の1回目（企画書16.8）：引く場所・数は変えていない（候補もおすすめも乱数を引かない）。変わったのは、(4) rollAmbient の急上昇の「だれに」が pick から
//   weighted になったこと（引く数は同じ1つ）と、開いたときに選ばれている歌手。1年目は5月26日まで T-707 までと同じ乱数・同じ state
//   T-716 の2回目（企画書16.8）：出演交渉の1回目の proceed で、選んだ歌手の数だけ next を引く（枠の並び＝曲順の前から。booking.spin。だれも選んで
//   いなければ引かない）。2回目の proceed（閉じる）は引かない。1年目は5月26日の proceed の前まで T-716 の1回目と同じ乱数・同じ state（足した counts の0のほか）
//   T-717（企画書16.8）：引く場所・数は変えていない（札を決める・補充するのに乱数を引かない）。変わったのは、おまかせ・sim がだれに頼むか（札の中から）と、
//   断らない人が増えたこと、最初の曲順。1年目は9月5日に開いたところまで T-716 と同じ乱数・同じ state（足した offers.rows のほか）
//   T-721（企画書16.9）：引く場所は変えていない（空気・3つの企画・3人の司会・裏番組は、シードと年から作った別の流れ。plan.js）。引く数が変わる1か所：出演交渉の1回目の
//   proceed で、企画の決まりで当たりなしになった札の分は引かない。1年目は5月26日の proceed の前まで、引く数と順は T-717 までと同じ（選ぶ企画と候補は変わる）
//   T-729（企画書16.10）：引く場所・数は変えていない（見込み・作戦・おすすめは本筋の乱数を引かない。秋を試すくじは別の流れ forecast）。変わったのは、開いたときに選ばれて
//   いる歌手と、おまかせがだれに頼むか。1年目は5月26日に開くまで、T-721 と同じ乱数・同じ state（足した booking.tactics のほか）
//   T-730（D-092・企画書16.10）：引く場所・数は変えていない。変わったのは、予算会議で出る額（budgetMeeting.odds の重み。引くのは前と同じ1回）・目標・おすすめの演出（share 1）・おすすめの声がけ
//   T-734（企画書16.12）：引く場所・1日の中の順は変えていない（候補・おすすめ・夏フェス・流行りは本筋の乱数を引かない）。変わったのは暦：出演交渉のスロットが 5月26日・
//   8月25日・9月20日の3回に分かれ、8月25日・9月20日・10月10日は開いて止まるので (3)(4) を引かず、9月5日はほかの日と同じく引く。1年目は5月26日の proceed の前まで、引く数と順は
//   T-730 までと同じ
//   searchSponsor：chance(news.search.prob) を1回
//   inviteGuest・passGuest・cut・ケチ進行に入るとき・shrink・substitute：乱数を引かない
//   spinBudget：money.spinBudget の順
//   offer：next を1回（返事の抽選。casting.answerOf）。autoOffer：打診1回ごとに next を1回（そろうまで）
//   announce に入るとき：乱数を引かない（組み分け・話題性の動きは決まった式）。swapTeam・proceed も引かない
//   order に入るとき・swap・proceed、show に入るとき：乱数を引かない（T-108。曲順は決まった式）
//   perform：weighted を1回（出来。show.js の gradeProbs）。審査の得点・視聴率・他局の数字は乱数を引かない（T-108）
//   T-108 で足した乱数は perform の1回だけで、曲順の発表より前の乱数の順は T-107 と同じ
//   show の proceed（結果の判定）・retire・toEnding・finish：乱数を引かない（T-109）。
//   nextYear：growth.nextYear の順（T-110。growth.js の頭の注。T-109 までは乱数を引かなかった。1年目の結果までの乱数の順は変わらない）
//   T-109 で変わったのは、2年目からの予算会議の当たりやすさ（去年の最終評価で決まる。spinBudget の引く回数は同じ1回）と、
//   前の年の差し引きで予算会議のあとにケチ進行が開きうること。1年目の結果までの乱数の順は T-108 と同じ

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const uta = {};

  // 中身をまだ作っていない予定のイベント（proceed だけで閉じる仮の素通り。T-108 で order・show を外して空になった）
  const PASS_THROUGH = [];

  function modeOf() {
    // MVP は通常だけ（D-011、企画書8節）。config.modes は通常だけの表（T-201 で見本の表から置き換えた）
    return Dopa.util.find(Dopa.config.modes, 'normal') || Dopa.config.modes[0];
  }

  function emptyCounts() {
    return { steps: { month: 0, week: 0, day: 0 }, opened: 0, spins: { budget: 0, booking: 0, bookingRounds: 0, bookingReach: 0, offer: 0, search: 0 }, show: 0, performs: 0 };
  }

  // 年の始め（4月1日、day 0）の、年ごとに空にするもの
  function startYear(state) {
    state.phase = 'year';
    state.day = 0;
    state.done = [];
    state.event = null;
    state.meeting = null;
    state.draft = null;
    state.choices = { theme: null, host: null, sponsors: [], stage: [] };
    state.binds = [];
    state.broken = [];
    state.money = Dopa.money.empty();
    state.booking = null;
    state.bookings = [];
    state.season = { fest: null, trend: null };
    state.shown = [];
    state.surged = [];
    state.retiring = [];
    state.suspended = [];
    state.cast = [];
    state.offers = { declined: [], holds: {}, last: null };
    state.happened = { boom: false, scandal: false, guest: false, heavy: 0 };
    state.trouble = null;
    state.dropouts = [];
    state.news = null;
    state.guestOffer = null;
    state.guest = null;
    state.reuseSet = false;
    state.order = null;
    state.show = null;
    state.borrow = 0;
    state.cutting = null;
    state.cuts = [];
    state.cutTimes = 0;
    state.hitCount = 0;
    state.judged = null;
    state.feed = [];
    state.counts = emptyCounts();
  }

  // options: { seed, mode, longNames }。longNames（T-204。docs/api.md 3節「longNames の決まり」）は1年目の顔ぶれの名前だけを長くする
  // （名前は別の乱数の流れなので、本流の乱数と名前のほかの state は longNames なしと同じ。state に印は持たない）
  uta.create = function (options) {
    const opts = options || {};
    const config = Dopa.config;
    const seed = Dopa.rng.toSeed(opts.seed === undefined ? 1 : opts.seed);
    const rng = Dopa.rng.create(seed);
    const roster = Dopa.singers.createRoster(rng, { longNames: !!opts.longNames });
    const state = {
      v: config.storage.stateVersion, // state の形の版（T-303。save.js の toRun・resume と同じ定数を読む）
      game: 'uta',
      seed,
      rng: rng.save(),
      mode: modeOf().key,
      year: 1,
      target: config.producer.targetStart,
      missStreak: 0,
      singers: roster.singers,
      relations: roster.relations,
      nextSingerId: roster.nextId,
      budgetPenalty: 0,
      lastYear: null,
      dropoutYears: [],
      farewellHints: [],
      farewells: [],
      grudges: [],
      history: [],
      ending: null,
      finished: false,
      lastPlan: null,
    };
    startYear(state);
    state.air = Dopa.plan.draw(state); // T-721（企画書16.9）：今年の空気と、企画会議に出る3つずつ。本筋の乱数を引かない
    return state;
  };

  // 企画会議の proceed が出せない理由（docs/api.md 5節：view の blockers に言葉で入れる）
  function planBlockers(draft) {
    const texts = Dopa.config.plan.blockers;
    const out = [];
    if (!draft.theme) out.push(texts.theme);
    if (!draft.host) out.push(texts.host);
    return out;
  }

  // 企画会議・スポンサー営業・演出の発注の操作。先頭は、いちばん先へ進む操作（決めて先へが出せればそれ、
  // 出せなければまだ選んでいないほうの選ぶ操作）。どの並びでも、出した操作はすべて断られない
  // T-721（企画書16.9）：選べるのは、今年の3つの企画と3人の司会（state.air）だけ
  function planActions(state) {
    const draft = state.draft;
    const themes = state.air.themes.map((id) => ({ type: 'pickTheme', theme: id }));
    const hosts = Dopa.money
      .hostChoices(state)
      .filter((x) => x.canPick)
      .map((x) => ({ type: 'pickHost', host: x.host.id }));
    if (!planBlockers(draft).length) return [{ type: 'proceed' }].concat(themes, hosts);
    return draft.theme ? hosts.concat(themes) : themes.concat(hosts);
  }

  function sponsorActions(state) {
    const toggles = Dopa.money
      .sponsorChoices(state.draft.sponsors)
      .filter((x) => x.canPick)
      .map((x) => ({ type: 'toggleSponsor', sponsor: x.sponsor.id }));
    return [{ type: 'proceed' }].concat(toggles);
  }

  // 出演交渉の操作（T-716。企画書16.8。docs/api.md 12.9）。先頭は proceed（全部空けても進める）。続けて、札ごとの toggleCandidate（行・札の並び）
  // 回したあと（stage 'spun'）は proceed だけ（もう選び直せない）
  function bookingActions(state) {
    if (state.booking.stage === 'spun') return [{ type: 'proceed' }];
    return [{ type: 'proceed' }].concat(state.booking.rows.flatMap((r) => r.cards.map((x) => ({ type: 'toggleCandidate', singerId: x.singerId }))));
  }

  function stageActions(state) {
    const toggles = Dopa.money
      .stageChoices(state, state.draft.stage)
      .filter((x) => x.canPick)
      .map((x) => ({ type: 'toggleStage', stage: x.option.id }));
    return [{ type: 'proceed' }].concat(toggles);
  }

  // 歌手の打診の操作（docs/api.md 4節・5節）。先頭は、いちばん先へ進む操作：そろったら proceed（そろったあとは打診できない）、
  // そろうまでは autoOffer。続けて、頼める札の歌手（T-717。行・札の並び）ごとに、提示の3つ（T-705：引退を宣言した歌手には
  // 特別な上乗せの提示と、無理な演出を約束する offerFarewellStage も）。
  // T-704（企画書16.3・16.7。docs/api.md 12.3 (w4)）：いちばん後ろに、声がけした歌手の取り消し（releaseBooking。取り返せないので先頭にしない）。
  // そろったあとも出す（空いた枠がないときに外して空けるため。企画書16.4）
  function offerActions(state) {
    const K = Dopa.casting;
    const releases = state.bookings.filter((b) => Dopa.booking.canRelease(state, b.singerId)).map((b) => ({ type: 'releaseBooking', singerId: b.singerId }));
    if (state.cast.length >= K.need()) return [{ type: 'proceed' }].concat(releases);
    const out = [{ type: 'autoOffer' }];
    for (const s of Dopa.cards.asks(state)) {
      for (const f of K.feesFor(state, s.id)) out.push({ type: 'offer', singerId: s.id, fee: f.key });
      if (K.farewellStageOf(state, s)) out.push({ type: 'offerFarewellStage', singerId: s.id }); // T-705（企画書16.5「無理な演出」）
    }
    return out.concat(releases);
  }

  // 出場歌手の発表の操作。先頭は proceed、続けて朱組の a と銀組の b の入れ替え（どちらも人気の高い順）
  function announceActions(state) {
    const teams = Dopa.casting.teams(state);
    const out = [{ type: 'proceed' }];
    for (const a of teams.shu) for (const b of teams.gin) out.push({ type: 'swapTeam', a, b });
    return out;
  }

  // スポンサーのニュースの操作。先頭は proceed（代わりを探さずに進む）。不祥事で、まだ探していなければ searchSponsor も
  function newsActions(state) {
    const out = [{ type: 'proceed' }];
    if (canSearch(state)) out.push({ type: 'searchSponsor' });
    return out;
  }

  // 代わりのスポンサー（config の spare のうち、まだ契約していないもの。なければ null）
  function spareSponsor(state) {
    return Dopa.config.sponsor.options.find((x) => x.spare && !state.choices.sponsors.includes(x.id)) || null;
  }

  function canSearch(state) {
    const n = state.news;
    return !!(n && n.kind === 'scandal' && !n.searched && spareSponsor(state));
  }

  // 急な話の操作。先頭は passGuest（お金を使わずに閉じる）。inviteGuest は残りで払えるときだけ（docs/api.md 4.4節）
  function guestActions(state) {
    const out = [{ type: 'passGuest' }];
    if (canInvite(state)) out.push({ type: 'inviteGuest' });
    return out;
  }

  function canInvite(state) {
    const g = state.guestOffer ? Dopa.money.guestOption(state.guestOffer.id) : null;
    return !!(g && g.cost <= Dopa.money.left(state.money));
  }

  // ケチ進行の操作。残りが0を割っているあいだは削り方（失うものの小さい順。先頭がいちばん失うものの小さい削り方）、0以上に戻ったら proceed だけ
  // T-619（docs/api.md 11.3 (r4)。企画書15.3「ケチ進行にも『おまかせで削る』を置く」。D-072 (k3)）：0を割っているあいだは、いちばん後ろに autoCut
  // （おまかせで削る）。actions()[0] は前と同じく点のいちばん小さい削り方（sim・min-play・tests/flow の歩き方を変えない）
  function cutActions(state) {
    if (Dopa.money.left(state.money) >= 0) return [{ type: 'proceed' }];
    return Dopa.money.cutOptions(state).map((o) => ({ type: 'cut', id: o.id })).concat([{ type: 'autoCut' }]);
  }

  // 降板の手当ての操作。先頭は shrink（代役のギャラを払わずに閉じる）、続けて代役の候補（trouble.candidates の枠の順。T-521）。候補がいなければ shrink だけ
  function troubleActions(state) {
    const out = [{ type: 'shrink' }];
    for (const c of Dopa.trouble.candidates(state)) out.push({ type: 'substitute', singerId: c.singer.id });
    return out;
  }

  // 曲順の発表の操作。先頭は proceed（エンジンの曲順のまま進む）、続けて a < b の位置の入れ替え
  function orderActions(state) {
    return [{ type: 'proceed' }].concat(Dopa.show.swapActions(state));
  }

  // 本番の操作。全員が歌うまでは perform だけ、全員のあとは proceed だけ
  function showActions(state) {
    const sh = state.show;
    if (sh && sh.index < sh.total) return [{ type: 'perform' }];
    return [{ type: 'proceed' }];
  }

  // 結果の操作（docs/api.md 4節・5節）。先頭は、いちばん先へ進む操作：更迭なら toEnding だけ、そうでなければ nextYear。
  // 勇退を選べる年（canRetire）は続けて retire（取り返せない選択なので先頭にしない）
  function resultActions(state) {
    const j = state.judged;
    if (j && j.verdict === 'fired') return [{ type: 'toEnding' }];
    const out = [{ type: 'nextYear' }];
    if (j && j.canRetire) out.push({ type: 'retire' });
    return out;
  }

  uta.actions = function (state) {
    const p = state.phase;
    if (p === 'year') return [{ type: 'advance' }];
    if (p === 'budget') return state.meeting && state.meeting.spun ? [{ type: 'proceed' }] : [{ type: 'spinBudget' }];
    if (p === 'plan') return planActions(state);
    if (p === 'sponsor') return sponsorActions(state);
    if (p === 'booking') return bookingActions(state);
    if (p === 'stage') return stageActions(state);
    if (p === 'offer') return offerActions(state);
    if (p === 'announce') return announceActions(state);
    if (p === 'news') return newsActions(state);
    if (p === 'guest') return guestActions(state);
    if (p === 'cut') return cutActions(state);
    if (p === 'trouble') return troubleActions(state);
    if (p === 'order') return orderActions(state);
    if (p === 'show') return showActions(state);
    if (PASS_THROUGH.includes(p)) return [{ type: 'proceed' }];
    if (p === 'result') return resultActions(state);
    if (p === 'ending') return state.finished ? [] : [{ type: 'finish' }];
    return [];
  };

  function reject(state, reason) {
    return { state, events: [{ type: 'rejected', reason }] };
  }

  // 開いたときに、おすすめを選んだ状態で始める phase か（config.recommend.preselect）
  function preselects(key) {
    return (Dopa.config.recommend.preselect || []).includes(key);
  }

  // イベントを開く（eventOpened。docs/api.md 6節）。key は phase の名前。scheduled は出演交渉の予定のイベントのキー（config.booking.rounds。T-734。ほかは省く）
  function openEvent(state, events, key, random, detail, scheduled) {
    const tag = scheduled ? { scheduled } : {};
    state.phase = key;
    state.event = Object.assign({ key, day: state.day, random: !!random }, tag);
    state.counts.opened += 1;
    if (key === 'budget') state.meeting = { spun: false, amount: null, jackpot: false };
    // T-606（企画書15.3。docs/api.md 11.3 (r1')）：企画会議・スポンサー営業・演出の発注は、おすすめ（money.js の recommend*）を選んだ draft で始める。
    // 乱数を引かない。選び直しは pickTheme・pickHost・toggleSponsor・toggleStage のまま（T-605 までは何も選んでいない draft で始めた）
    const pre = preselects(key);
    if (key === 'plan') {
      const rec = pre ? Dopa.money.recommendPlan(state) : { theme: null, host: null };
      state.draft = { theme: rec.theme, host: rec.host };
    }
    // T-707（企画書15.6・16.6。docs/api.md 12.5）：スポンサー営業を開いたときに、今年の縛り（指名の歌手と枠・出演の要求の値）を決める。本筋の乱数は引かない
    if (key === 'sponsor') state.binds = Dopa.binds.draw(state);
    if (key === 'sponsor') state.draft = { sponsors: pre ? Dopa.money.recommendSponsors(state).ids.slice() : [] };
    // T-703（企画書16.2・16.3）：打診に入るとき、声がけした歌手を出場者に入れる（返事のスロットを回さない。乱数なし）
    // T-717（企画書16.8）：続けて、空いている位置ごとに1行・3人までの札を決める（cards.js。乱数なし）
    if (key === 'offer') {
      Dopa.booking.join(state);
      Dopa.cards.open(state);
      Dopa.reasons.noteOffer(state); // T-735（docs/api.md 12.12）：札の予想と理由。頼んだあと・取り消したあとに決め直す
    }
    if (key === 'stage') state.draft = { stage: pre ? Dopa.money.recommendStage(state).ids.slice() : [] };
    if (key === 'cut') {
      state.cutting = { done: [], gain: 0 };
      state.cutTimes = (state.cutTimes || 0) + 1;
    }
    events.push(Object.assign({ type: 'eventOpened', key, day: state.day, random: !!random, detail: detail === undefined ? null : detail }, tag));
    if (key === 'announce') {
      // 最初の組み分け（人気の高い順に交互）と、発表で動く話題性（docs/api.md 5節・6節：eventOpened → slotsOpened）
      Dopa.casting.splitTeams(state);
      Dopa.casting.announceBuzz(state);
      events.push({ type: 'slotsOpened', teams: Dopa.casting.teams(state) });
    }
    if (key === 'order') {
      // 最初の曲順（人気の低い順で組が交互。docs/api.md 5節・6節：eventOpened → slotsOpened）
      state.order = Dopa.show.initialOrder(state);
      events.push({ type: 'slotsOpened', slots: Dopa.show.slots(state) });
    }
    if (key === 'show') {
      state.counts.show = 1;
      // 本番の始まり（曲順の枠と、司会・演出・急な話・使い回しのキー。show.js）
      const started = Dopa.show.start(state);
      events.push({ type: 'showStarted', slots: started.slots, extras: started.extras });
    }
  }

  // イベントを閉じる（docs/api.md 6節の並び：その操作のイベント → eventClosed → fed → 残りが0を割っていれば eventOpened（cut））。
  // 残りが0を割っていたら、year ではなく cut に入る（docs/api.md 4.4節。show を閉じたときは result で、cut には入らない）。
  // cut は予定のイベントでも勝手に起きるものでもないので、done には入れない
  // opts.alert：目立たせる行か（省けば種類の既定。T-609・D-085）
  // opts.extra：閉じたときに続けて流す履歴の行（T-707：指名・縛りを破った知らせ）。fed はもとの行と合わせて1つ
  function closeEvent(state, events, opts) {
    const key = state.event.key;
    const doneKey = state.event.scheduled || key; // 出演交渉は、予定のイベントのキー（T-734）
    if (!state.event.random && key !== 'cut' && !state.done.includes(doneKey)) state.done.push(doneKey);
    state.event = null;
    state.draft = null;
    const delta = opts.delta === undefined || opts.delta === null ? null : opts.delta;
    const item = Dopa.calendar.feedItem(state.day, opts.kind || 'event', opts.summary, delta, opts.alert ? { alert: true } : null);
    const items = [item].concat(opts.extra || []);
    state.feed.push(...items);
    const left = Dopa.money.left(state.money);
    const next = key === 'show' ? 'result' : left < 0 ? 'cut' : 'year';
    state.phase = next;
    events.push({ type: 'eventClosed', key, next, summary: opts.summary, delta: delta === null ? 0 : delta });
    events.push({ type: 'fed', items: items.map((x) => ({ ...x })) });
    if (next === 'cut') openEvent(state, events, 'cut', false, { need: Dopa.money.round(-left) });
  }

  // スポンサーの縛りを、決めたその場で判定する（T-707。企画書15.6・16.7。docs/api.md 12.5。scene は binds.js の BROKEN のキー）：破られたスポンサーが
  // 撤退し（binds.settle）、sponsorBroken を1社に1つ出す。戻り：履歴の目立つ行（kind money・alert。delta は −協賛）。破っていなければ空
  function breakBinds(state, events, scene) {
    return Dopa.binds.settle(state, scene).map((x) => {
      events.push(Object.assign({ type: 'sponsorBroken' }, x));
      const text = Dopa.calendar.fill(Dopa.config.feedTexts.sponsorBroken, { name: x.name, text: x.text });
      return Dopa.calendar.feedItem(state.day, 'money', text, -x.amount, { alert: true });
    });
  }

  // 勝手に起きるものの抽選（docs/api.md 4.3節。乱数を引く順は頭の注の rollRandom）。
  // 画面が切りかわるものが出たら { key, detail }、履歴の行だけのもの（急な話の見送り）なら { item }、何も起きなければ null を返す。
  // 起きたものは state.happened に印を付ける（1年に1回まで）。T-107 でトラブルを後ろに足す
  function rollRandom(state, rng, day) {
    const config = Dopa.config;
    const m = Dopa.money;
    const h = state.happened;
    const sponsors = state.choices.sponsors;
    const afterSponsor = state.done.includes('sponsor') && sponsors.length > 0;
    // (a) スポンサーの好調
    if (afterSponsor && !h.boom && rng.chance(config.news.boom.prob)) {
      h.boom = true;
      const id = rng.pick(sponsors);
      const delta = m.round(config.news.boom.add);
      state.news = { kind: 'boom', sponsorId: id, delta, searched: false, found: null, replacementId: null };
      return { key: 'news', detail: { kind: 'boom', sponsorId: id, delta } };
    }
    // (b) スポンサーの不祥事（代わりのスポンサーを除いて、協賛のいちばん大きいスポンサー。同じなら config の並び）
    const regular = config.sponsor.options.filter((x) => !x.spare && sponsors.includes(x.id));
    if (afterSponsor && regular.length && !h.scandal && rng.chance(config.news.scandal.prob)) {
      h.scandal = true;
      const sp = regular.reduce((best, x) => (x.add > best.add ? x : best), regular[0]);
      const delta = -m.round(sp.add);
      state.news = { kind: 'scandal', sponsorId: sp.id, delta, searched: false, found: null, replacementId: null };
      return { key: 'news', detail: { kind: 'scandal', sponsorId: sp.id, delta } };
    }
    // (c) 急な話（演出の発注を閉じた翌日〜曲順の発表の前の日。D-021）
    const orderDay = Dopa.calendar.dayIndex(config.calendar.eventDates.order);
    if (!h.guest && state.done.includes('stage') && day < orderDay && rng.chance(config.guest.prob)) {
      h.guest = true;
      const g = rng.pick(config.guest.options);
      if (m.left(state.money) >= g.cost) {
        state.guestOffer = { id: g.id };
        return { key: 'guest', detail: null };
      }
      const text = Dopa.calendar.fill(config.feedTexts.guestMissed, { what: g.what, name: g.name });
      return { item: Dopa.calendar.feedItem(day, 'event', text) };
    }
    // (d) 軽いトラブル・(e) 重いトラブル（打診を閉じた翌日〜12月30日。T-107、trouble.js）
    const T = Dopa.trouble;
    if (T.inPeriod(state, day)) {
      const light = T.rollLight(state, rng, day);
      if (light) return light;
      const heavy = T.rollHeavy(state, rng);
      if (heavy) return heavy;
    }
    return null;
  }

  // その歌手の勢い・人気の上下を主な話にするか（T-609。企画書15.4・16節。docs/api.md 11.4）：声がけした歌手、出場が決まった歌手、保留の歌手（打診を閉じるまで）、
  // 契約したスポンサーの指名の歌手（活動自粛・引退宣言・降板で、今年はもう来なくなった歌手は除く）
  function isFollowed(state, singerId) {
    if (Dopa.booking.isBooked(state, singerId) || Dopa.casting.isCast(state, singerId)) return true;
    if (!state.done.includes('offer') && state.offers.holds[singerId] > 0) return true; // 打診を閉じたら、呼ばなかった歌手
    return Dopa.binds.nominatedBy(state, singerId) !== null && Dopa.binds.awayOf(state, singerId) === null;
  }

  function doAdvance(state, events) {
    const cal = Dopa.calendar;
    const rng = Dopa.rng.create(state.rng);
    const from = state.day;
    const step = cal.stepTarget(from);
    const items = [];
    const momentum = [];
    const surges = [];
    const retired = [];
    const suspended = [];
    let opened = null;
    if (from === 0) items.push(cal.feedItem(from, 'event', Dopa.plan.yearText(state))); // T-722（企画書16.9）：年の始めの1歩に、今年の空気と裏番組（主な話）
    while (state.day < step.target) {
      state.day += 1;
      const day = state.day;
      // (1) 日ごとの予定の履歴
      const note = cal.dailyNoteOn(day);
      if (note) items.push(cal.feedItem(day, 'event', note, null, { major: false })); // T-609：決めたことではないので小さな動き
      // (1.4) 打診の前の活動自粛（T-706。企画書16.7。止めない知らせ）。引退宣言より先に見る（活動自粛になった歌手は、同じ日にも宣言しない）
      const out = Dopa.trouble.suspendBefore(state, day);
      if (out) {
        // H-074 (1)：この歩みの中で先に引退を宣言していたら、その宣言をなかったことにする（同じ知らせの箱に「ラストステージになる」と「出られない」が並ばない）
        const i = retired.findIndex((x) => x.event.singerId === out.event.singerId);
        if (i >= 0) {
          const [gone] = retired.splice(i, 1);
          items.splice(items.indexOf(gone.item), 1);
          Dopa.growth.unannounce(state, out.event.singerId);
        }
        items.push(out.item);
        suspended.push(out.event);
      }
      // (1.5) 引退宣言（T-705。企画書16.5。止めない知らせ。予定のイベントが開く日・勝手に起きるものが出る日でも流れるように、先に見る）
      for (const x of Dopa.growth.announceOn(state, day)) {
        items.push(x.item);
        retired.push({ item: x.item, event: { singerId: x.singerId, day, booked: x.booked, lastStage: x.lastStage, away: x.away, delta: x.delta } });
      }
      // (2) 予定のイベントの日（キーと同じ名前の phase を開く）
      const key = cal.eventOn(day);
      if (key && !state.done.includes(key)) {
        const round = Dopa.booking.roundOf(key);
        opened = { key: round ? 'booking' : key, random: false, detail: null };
        if (round) {
          // 出演交渉の回（T-734。企画書16.12）：候補・夏フェスの順位・今年の流行り・おすすめをここで1回だけ決める（booking.open。本筋の乱数なし）。結果は主な話で1行
          Dopa.booking.open(state, key, preselects('booking'));
          opened.scheduled = key;
          if (round.season) opened.detail = { [round.season]: Dopa.util.clone(state.season[round.season]) };
          const news = Dopa.season.newsOf(state, round);
          if (news) items.push(cal.feedItem(day, 'world', news, null, { major: true }));
        }
        break;
      }
      // (3) 打診のあとの活動自粛（T-706。降板の画面）→ 勝手に起きるもの
      const hit = Dopa.trouble.suspendAfter(state, day);
      if (hit) {
        suspended.push(hit.event);
        opened = { key: hit.key, random: true, detail: hit.detail };
        break;
      }
      const random = rollRandom(state, rng, day);
      if (random && random.item) {
        items.push(random.item);
        continue;
      }
      if (random) {
        opened = { key: random.key, random: true, detail: random.detail };
        break;
      }
      // (4) 勢い・人気の上下と、他局・世の中の動き
      // T-704（企画書16.4。D-076 (2)）：急上昇は声がけ会議を閉じたあとだけ
      // T-706：活動自粛になった歌手には、勢い・人気の上下（新曲のヒットなど）も急上昇も起きない
      const active = state.singers.filter((s) => !Dopa.trouble.isSuspended(state, s.id));
      const amb = cal.rollAmbient(rng, active, day, { surge: state.done.includes('booking'), isBooked: (id) => Dopa.booking.isBooked(state, id), isFollowed: (id) => isFollowed(state, id) });
      if (amb.item) items.push(amb.item);
      if (amb.momentum) momentum.push(amb.momentum);
      if (amb.surge) {
        momentum.push(...amb.surge.moves);
        if (!state.surged.includes(amb.surge.singerId)) state.surged.push(amb.surge.singerId); // D-079：今年の話題
        surges.push({ singerId: amb.surge.singerId, day, booked: amb.surge.booked, fee: amb.surge.fee });
      }
    }
    state.rng = rng.save();
    state.counts.steps[step.period] += 1;
    for (const item of items) state.feed.push(item);
    events.push({ type: 'advanced', from, to: state.day, period: step.period });
    for (const m of momentum) events.push(Object.assign({ type: 'momentum' }, m));
    for (const x of surges) events.push(Object.assign({ type: 'surged' }, x)); // T-704：急上昇（momentum は人気・勢いで1つずつ、これは歌手ごとに1つ）
    for (const x of retired) events.push(Object.assign({ type: 'retireAnnounced' }, x.event)); // T-705：引退宣言（delta は戻った声がけ料と払わなくなった残り）
    for (const x of suspended) events.push(Object.assign({ type: 'suspended' }, x)); // T-706：活動自粛（delta は払わなくなった残り。打診のあとは 0 で、手当てのときに動く）
    if (items.length) events.push({ type: 'fed', items: items.map((x) => ({ ...x })) });
    if (opened) openEvent(state, events, opened.key, opened.random, opened.detail, opened.scheduled);
  }

  function doSpinBudget(state, events) {
    const rng = Dopa.rng.create(state.rng);
    const res = Dopa.money.spinBudget(rng, state.lastYear);
    state.rng = rng.save();
    state.meeting = { spun: true, amount: res.amount, jackpot: res.jackpot };
    state.counts.spins.budget += 1;
    events.push({ type: 'budgetSpun', amount: res.amount, jackpot: res.jackpot });
  }

  // 予算会議を閉じた（proceed した）あとの money（新しいオブジェクト）。closeBudget と view の budgetMeeting.leftAfter（M5。T-502 の (o2)）が
  // 同じ関数を使う（式を2か所に持たない）。乱数を引かない。state を書き換えない
  function budgetDecided(state) {
    const m = Dopa.money;
    return m.decide(state.money, state.meeting.amount, m.round(state.budgetPenalty || 0));
  }

  function closeBudget(state, events) {
    const m = Dopa.money;
    const amount = state.meeting.amount;
    const penalty = m.round(state.budgetPenalty || 0);
    state.money = budgetDecided(state);
    state.budgetPenalty = 0;
    state.meeting = null;
    const texts = Dopa.config.feedTexts;
    const summary = Dopa.calendar.fill(penalty > 0 ? texts.budgetDecidedPenalty : texts.budgetDecided, { amount, penalty });
    const delta = m.round(amount - penalty);
    closeEvent(state, events, { kind: 'money', summary, delta, alert: penalty > 0 });
  }

  // ---------------------------------------------------------------------------
  // 企画会議・スポンサー営業・演出の発注（docs/api.md 4.4節・5節・6節。T-104）。乱数を引かない。
  // 選ぶ操作は何度でも出せて、決まるのは proceed のとき（お金の行が増えるのも proceed のとき）
  // ---------------------------------------------------------------------------

  function names(list) {
    return list.join(Dopa.config.feedTexts.listSeparator);
  }

  function doPick(state, events, action) {
    const draft = state.draft;
    let what;
    let value;
    if (action.type === 'pickTheme') {
      what = 'theme';
      value = action.theme;
      draft.theme = value;
    } else if (action.type === 'pickHost') {
      what = 'host';
      value = action.host;
      draft.host = value;
    } else if (action.type === 'toggleSponsor') {
      what = 'sponsor';
      value = action.sponsor;
      draft.sponsors = draft.sponsors.includes(value) ? draft.sponsors.filter((x) => x !== value) : draft.sponsors.concat([value]);
    } else {
      what = 'stage';
      value = action.stage;
      draft.stage = draft.stage.includes(value) ? draft.stage.filter((x) => x !== value) : draft.stage.concat([value]);
    }
    events.push({ type: 'selected', what, value });
  }

  // 企画会議を閉じたときに足す、司会の使ったお金の行（closePlan と view の plan.hosts[].leftAfter（T-301）が同じ行を使う）
  function hostLine(host) {
    return { key: 'host', id: host.id, label: Dopa.calendar.fill(Dopa.config.money.lineLabels.host, { name: host.name }), value: host.cost };
  }

  // その司会で企画会議を閉じた（proceed した）あとの残り（view の plan.hosts[].leftAfter。docs/api.md 7節「view の書き足し（M3）」の (m2)。
  // 宿題 H-034 の (2)。T-301）。closePlan と同じ行を足した money の Dopa.money.left（＝ proceed したあとの budget.left）。乱数を引かない
  function planLeftAfter(state, host) {
    const m = Dopa.money;
    return m.left(m.withLines(state.money, [], [hostLine(host)]));
  }

  function closePlan(state, events) {
    const m = Dopa.money;
    const theme = Dopa.plan.theme(state.draft.theme);
    const host = Dopa.plan.host(state.draft.host);
    state.choices.theme = theme.id;
    state.choices.host = host.id;
    state.money = m.withLines(state.money, [], [hostLine(host)]);
    const summary = Dopa.calendar.fill(Dopa.config.feedTexts.plan, { theme: theme.name, host: host.name }) + Dopa.plan.bonusNote(state, theme.id);
    closeEvent(state, events, { kind: 'money', summary, delta: -m.round(host.cost) });
  }

  function closeSponsor(state, events) {
    const m = Dopa.money;
    const texts = Dopa.config.feedTexts;
    const labels = Dopa.config.money.lineLabels;
    // 並びは config の並び（選んだ順によらない）
    const picked = Dopa.config.sponsor.options.filter((x) => state.draft.sponsors.includes(x.id));
    state.choices.sponsors = picked.map((x) => x.id);
    state.binds = Dopa.binds.active(state); // T-707：契約しなかったスポンサーの縛り（指名も）は消える
    if (!picked.length) {
      closeEvent(state, events, { kind: 'event', summary: texts.sponsorNone });
      return;
    }
    state.money = m.withLines(
      state.money,
      picked.map((x) => ({ key: 'sponsor', id: x.id, label: Dopa.calendar.fill(labels.sponsor, { name: x.name }), value: x.add })),
      [],
    );
    const amount = m.sponsorAdd(state.choices.sponsors);
    const summary = Dopa.calendar.fill(texts.sponsor, { names: names(picked.map((x) => x.name)), amount });
    // T-707（企画書15.4「主な話：…指名の歌手（15.6）に関わる行」）：だれをどの枠に求められたかも、履歴に残す
    const extra = Dopa.binds
      .active(state)
      .filter((b) => b.key === 'nominate')
      .map((b) => Dopa.calendar.feedItem(state.day, 'event', Dopa.calendar.fill(texts.sponsorNominee, { name: m.sponsor(b.sponsorId).name, text: Dopa.binds.textOf(state, b) })));
    closeEvent(state, events, { kind: 'money', summary, delta: amount, extra });
  }

  // 出演交渉で札を押す（T-716）。selected の value は { row, picks（その行でいま選んでいる歌手） }
  function doPickCandidate(state, events, action) {
    const x = Dopa.booking.toggle(state, action.singerId);
    Dopa.util.find(state.booking.rows, x.row).picks = x.picks;
    events.push({ type: 'selected', what: 'booking', value: { row: x.row, picks: x.picks.slice() } });
  }

  // 出演交渉で回す（1回目の proceed。T-716。企画書16.8。docs/api.md 12.9）：札を固め、選んだ歌手ごとのスロットの結果を決める（booking.spin。乱数は1組に1つ）。
  // お金・約束・スポンサーの縛りはまだ動かない（動くのは2回目の proceed の closeBooking）。だれも選んでいなければ、回さずにそのまま閉じる
  // T-721（企画書16.9）：企画の決まりで当たりなしになった札は回さない（だれも選んでいないときと同じく、回す組がなければそのまま閉じる）。bonus は「○組以上当たると」の企画の年だけ
  function spinBooking(state, events) {
    const B = Dopa.booking;
    if (!B.spinners(state).length) {
      closeBooking(state, events);
      return;
    }
    const rng = Dopa.rng.create(state.rng);
    const spins = B.spin(state, rng);
    state.rng = rng.save();
    state.counts.spins.booking += spins.length;
    state.counts.spins.bookingRounds += 1;
    state.counts.spins.bookingReach += spins.filter((x) => x.hit || x.reach).length; // はじめの2つがそろった組（当たりも、最後のリールがおそく止まる）
    events.push(Object.assign({ type: 'bookingSpun', round: state.booking.round, spins: Dopa.util.clone(spins) }, B.hitsOf(B.entriesOf(state)), { bonus: Dopa.plan.hitBonus(state) }));
  }

  // 出演交渉を閉じる（回したあとの proceed。T-703。企画書16.3・16.7。docs/api.md 12.2）：声がけ料を払い、発表で払う残りを取り分ける（booking.withPicks）。
  // bookingClosed →（T-707：指名を守っていなければ sponsorBroken →）eventClosed → fed（→ 残りが0を割っていれば、すぐケチ進行。closeEvent のいまの決まり）。
  // eventClosed の delta は声がけの分だけ（撤退で減った分は sponsorBroken の amount と、その履歴の行の delta。発表・曲順の確定も同じ）
  function closeBooking(state, events) {
    const B = Dopa.booking;
    const texts = Dopa.config.feedTexts;
    const entries = B.entriesOf(state);
    const t = B.totals(entries);
    const round = B.roundOf(state.booking.round);
    state.money = B.withPicks(state, entries);
    state.bookings = B.withEntries(state, entries);
    state.booking = null;
    const picks = entries.map((b) => ({ slot: b.slot, singerId: b.singerId, deposit: b.deposit, rest: b.rest }));
    events.push({ type: 'bookingClosed', round: round.key, picks, deposit: t.deposit, rest: t.rest });
    const extra = round.nominee ? breakBinds(state, events, 'booking') : []; // 指名の判定は、その歌手の札がある回（8月）だけ（docs/api.md 12.12）
    if (!entries.length) {
      closeEvent(state, events, { kind: 'event', summary: texts.bookingNone, extra });
      return;
    }
    const hits = B.hitsOf(entries); // T-716：当たりがあれば、組の数と上乗せの合計も文に入れる
    const spun = entries.filter((b) => b.prob > 0).length; // T-722：企画の決まりで回さない組があれば、回した組の数も
    const flat = Dopa.plan.hitBonus(state);
    const bonus = flat && flat.got && flat.now - hits.count < flat.need ? Dopa.calendar.fill(texts.bookingBonus, { value: flat.value }) : '';
    const all = spun === entries.length;
    const miss = !spun ? texts.booking : all ? texts.bookingMiss : texts.bookingMissSome;
    const text = !hits.count ? miss : all ? texts.bookingHit : hits.count < spun ? texts.bookingHitSome : texts.bookingHitAll;
    const summary = Dopa.calendar.fill(text, { count: entries.length, deposit: t.deposit, rest: t.rest, spun, hits: hits.count, boost: hits.total, bonus });
    closeEvent(state, events, { kind: 'money', summary, delta: -Dopa.money.round(t.deposit + t.rest), extra });
  }

  function closeStage(state, events) {
    const m = Dopa.money;
    const texts = Dopa.config.feedTexts;
    const picked = Dopa.config.stage.options.filter((x) => state.draft.stage.includes(x.id));
    state.choices.stage = picked.map((x) => x.id);
    if (!picked.length) {
      closeEvent(state, events, { kind: 'event', summary: texts.stageNone });
      return;
    }
    state.money = m.withStage(state, state.choices.stage);
    const amount = m.stageCost(state, state.choices.stage);
    const summary = Dopa.calendar.fill(texts.stage, { count: picked.length, names: names(picked.map((x) => x.name)), amount });
    closeEvent(state, events, { kind: 'money', summary, delta: -amount });
  }

  // ---------------------------------------------------------------------------
  // 歌手の打診・出場歌手の発表（docs/api.md 4節・5節・6節、企画書3節「打診とお断り」。T-105）。
  // お断りの確率・保留・おまかせの選び方・組み分けの決まりは casting.js
  // ---------------------------------------------------------------------------

  // 無理な演出を約束して頼む（offerFarewellStage。T-705。casting.askFarewellStage）。返事のスロットを回さない（乱数を引かない・counts.spins.offer を
  // 増やさない）。イベントは offered（p 0・accept）に、演出の代金 farewellStage を足した形
  function doFarewellStage(state, events, action) {
    const x = Dopa.casting.askFarewellStage(state, state.singers.find((s) => s.id === action.singerId));
    events.push({ type: 'offered', singerId: action.singerId, fee: 'standard', amount: x.fee, p: 0, answer: 'accept', farewellStage: x.cost });
    Dopa.reasons.noteOffer(state);
  }

  // 打診1回（返事のスロット）の戻り（casting.ask）→ 数とイベント
  function asked(state, events) {
    return (x) => {
      state.counts.spins.offer += 1;
      events.push(Object.assign({ type: 'offered' }, x));
    };
  }

  function doOffer(state, events, action) {
    const rng = Dopa.rng.create(state.rng);
    const singer = state.singers.find((s) => s.id === action.singerId);
    asked(state, events)(Dopa.casting.ask(state, rng, singer, action.fee));
    state.rng = rng.save();
    Dopa.reasons.noteOffer(state);
  }

  // おまかせ（casting.autoOffer。おすすめの人に頼む。D-096 (3)）。押したときに画面で選ばれていた人には、だれかが断る・保留するまで、そのまま頼む（先の人が受けて
  // 札が入れかわり、その人が札からいなくなっても。cards.back。D-097 のあとの直し。T-739）
  function doAutoOffer(state, events) {
    const rng = Dopa.rng.create(state.rng);
    const K = Dopa.casting;
    const note = asked(state, events);
    let list = []; // これから頼む人（画面に出ているおすすめ。断られた・保留になった・約束がまだ足りないのに次が約束の人でないときは、決め直したおすすめ）
    let rows = {}; // その人たちの行 { <歌手>: 行のキー }
    K.autoOffer(
      state,
      rng,
      (x) => {
        note(x);
        if (x.answer !== 'accept') list = [];
        for (const s of list) Dopa.cards.back(state, s.id, rows[s.id]);
        Dopa.reasons.noteOffer(state, list.length > 0); // 1つずつ頼んだときと同じ state にする
      },
      () => {
        const off = K.offPromise(state, list[0]); // まだ約束が足りないのに、次は約束でない人（このときも決め直す）
        if (!list.length || off) {
          const before = JSON.stringify(state.offers.rows);
          K.stockAuto(state);
          if (off || JSON.stringify(state.offers.rows) !== before) Dopa.reasons.noteOffer(state);
          const { rec } = state.offers.notes;
          rows = Object.fromEntries(Object.keys(rec).map((key) => [rec[key], key]));
          list = K.autoList(state, state.singers.filter((s) => Object.values(rec).includes(s.id)));
        }
        return list.shift();
      },
    );
    state.rng = rng.save();
  }

  // 声がけを取り消す（T-704。企画書16.3「声がけした歌手を外す」。docs/api.md 12.3 (w3)(w4)）：違約金を払い、残りは払わない。声がけ料は戻らない。
  // bookingReleased →（T-707：指名の歌手なら sponsorBroken →）fed（履歴に1行。delta は予算の残りの増減＝払わなくなった残り − 違約金。撤退はもう1行）。
  // 打診の画面のまま。撤退で残りが0を割ったら、ギャラで割ったときと同じく、打診を閉じたときにケチ進行
  function doReleaseBooking(state, events, action) {
    const res = Dopa.booking.release(state, action.singerId);
    const name = state.singers.find((s) => s.id === action.singerId).name;
    const text = Dopa.calendar.fill(Dopa.config.feedTexts.bookingReleased, { name, penalty: res.penalty, rest: res.rest });
    events.push({ type: 'bookingReleased', singerId: action.singerId, slot: res.slot, penalty: res.penalty, delta: res.delta });
    const items = [Dopa.calendar.feedItem(state.day, 'money', text, res.delta)].concat(breakBinds(state, events, 'release'));
    Dopa.cards.addRow(state, res.slot); // T-717：空いた枠の行を足して、札を直す
    Dopa.cards.settle(state);
    Dopa.reasons.noteOffer(state);
    state.feed.push(...items);
    events.push({ type: 'fed', items: items.map((x) => ({ ...x })) });
  }

  function closeOffer(state, events) {
    const m = Dopa.money;
    // T-703（docs/api.md 12.2。D-075 H3）：額は打診で呼んだ歌手のギャラだけ（声がけした歌手の fee は 0。声がけの分は声がけ会議と発表の行に出る）
    const amount = m.round(state.cast.reduce((a, c) => a + c.fee, 0));
    const booked = state.cast.filter((c) => c.booked).length;
    const texts = Dopa.config.feedTexts;
    delete state.offers.notes; // T-735：札の予想と理由は、打診のあいだだけ
    // T-705：約束した無理な演出の代金も、打診で動いたお金に入れる
    const cost = m.round(state.money.spend.filter((x) => x.key === 'farewellStage').reduce((a, x) => a + x.value, 0));
    const text = cost > 0 ? (booked ? texts.offerBookedStage : texts.offerStage) : booked ? texts.offerBooked : texts.offer;
    const summary = Dopa.calendar.fill(text, { count: state.cast.length, booked, amount, cost });
    closeEvent(state, events, { kind: 'money', summary, delta: -m.round(amount + cost) });
  }

  // 朱組の a と銀組の b を入れ替える（各組の数は変わらない）。出すイベントは teamsSwapped だけ（docs/api.md 6節）
  function doSwapTeam(state, events, action) {
    const a = state.cast.find((c) => c.id === action.a);
    const b = state.cast.find((c) => c.id === action.b);
    const t = a.team;
    a.team = b.team;
    b.team = t;
    events.push({ type: 'teamsSwapped', a: action.a, b: action.b });
  }

  function closeAnnounce(state, events) {
    const texts = Dopa.config.feedTexts;
    // T-703（企画書16.3「残り：出場歌手の発表のとき」）：取り分けた残りを払ったことにする（予算の残りは動かないので delta はない）
    const booked = state.bookings.length > 0;
    const amount = Dopa.booking.settle(state);
    const summary = Dopa.calendar.fill(booked ? texts.announceBooked : texts.announce, { buzz: Dopa.casting.attention(state), amount });
    closeEvent(state, events, { kind: 'event', summary, extra: breakBinds(state, events, 'announce') }); // T-707：出演の要求の判定（sponsorBroken → eventClosed → fed）
  }

  // ---------------------------------------------------------------------------
  // スポンサーのニュース・急な話・ケチ進行（docs/api.md 4.3節・4.4節・5節・6節、企画書2節「勝手に起きるもの」「ケチ進行」。T-106）。
  // お金が動くのは閉じるとき（ニュースの proceed、inviteGuest）と、削り方を1つ実行したとき（cut）
  // ---------------------------------------------------------------------------

  // 代わりのスポンサー探し（1回だけ。スロット1回）。見つかったかは閉じるときにお金に入る
  function doSearchSponsor(state, events) {
    const rng = Dopa.rng.create(state.rng);
    const found = rng.chance(Dopa.config.news.search.prob);
    state.rng = rng.save();
    const spare = spareSponsor(state);
    state.counts.spins.search += 1;
    state.news.searched = true;
    state.news.found = found;
    state.news.replacementId = found ? spare.id : null;
    events.push({ type: 'sponsorSearched', found, sponsorId: found ? spare.id : null, delta: found ? Dopa.money.round(spare.add) : 0 });
  }

  // ニュースを閉じる。好調：追加の協賛を合計に足す。不祥事：撤退したスポンサーの協賛を合計から引き（行 scandal）、
  // 今年のスポンサーから外す。代わりが見つかっていれば、その協賛を足して今年のスポンサーに入れる
  function closeNews(state, events) {
    const m = Dopa.money;
    const config = Dopa.config;
    const fill = Dopa.calendar.fill;
    const labels = config.money.lineLabels;
    const n = state.news;
    const sp = m.sponsor(n.sponsorId);
    let summary;
    const alert = n.kind !== 'boom'; // 不祥事は、代わりの社が見つかっても目立たせる（D-085）
    let delta = n.delta;
    if (n.kind === 'boom') {
      state.money = m.withLines(state.money, [{ key: 'boom', id: sp.id, label: fill(labels.boom, { name: sp.name }), value: n.delta }], []);
      summary = fill(config.feedTexts.newsBoom, { name: sp.name });
    } else {
      const adjust = [{ key: 'scandal', id: sp.id, label: fill(labels.scandal, { name: sp.name }), value: n.delta }];
      state.choices.sponsors = state.choices.sponsors.filter((x) => x !== sp.id);
      state.binds = Dopa.binds.active(state); // T-707（docs/api.md 11.5「決まりの穴」）：撤退したスポンサーの縛りは、その場で消える
      const rep = n.found ? m.sponsor(n.replacementId) : null;
      if (rep) {
        adjust.push({ key: 'sponsor', id: rep.id, label: fill(labels.sponsor, { name: rep.name }), value: rep.add });
        state.choices.sponsors = state.choices.sponsors.concat([rep.id]);
        delta = m.round(delta + rep.add);
        summary = fill(config.feedTexts.newsScandalFound, { name: sp.name, replacement: rep.name });
      } else {
        summary = fill(config.feedTexts.newsScandal, { name: sp.name });
      }
      state.money = m.withLines(state.money, adjust, []);
    }
    state.news = null;
    closeEvent(state, events, { kind: 'money', summary, delta, alert });
  }

  // 急な話を呼ぶ・見送る（どちらもイベントを閉じる）。呼んだら出演料が使ったお金に入り、時刻と長さを state.guest に残す（T-108）
  function closeGuest(state, events, invited) {
    const m = Dopa.money;
    const config = Dopa.config;
    const fill = Dopa.calendar.fill;
    const g = m.guestOption(state.guestOffer.id);
    state.guestOffer = null;
    const cost = invited ? m.round(g.cost) : 0;
    if (invited) {
      state.guest = { id: g.id, at: g.at, length: g.length };
      state.money = m.withLines(state.money, [], [{ key: 'guest', id: g.id, label: fill(config.money.lineLabels.guest, { name: g.name }), value: g.cost }]);
    }
    events.push({ type: 'guestDecided', invited, cost });
    const summary = fill(invited ? config.feedTexts.guestInvited : config.feedTexts.guestPassed, { what: g.what, name: g.name });
    closeEvent(state, events, invited ? { kind: 'money', summary, delta: -cost } : { kind: 'event', summary });
  }

  // 削り方を1つ実行する（cutDone）
  function doCut(state, events, action) {
    const m = Dopa.money;
    const opt = m.cutOptions(state).find((o) => o.id === action.id);
    m.applyCut(state, opt);
    state.cutting.done.push(opt.label);
    state.cutting.gain = m.round(state.cutting.gain + opt.gain);
    state.cuts.push(opt.label);
    events.push({ type: 'cutDone', id: opt.id, kind: opt.kind, gain: opt.gain, left: m.left(state.money) });
  }

  // おまかせで削る（autoCut。T-619。docs/api.md 11.3 (r4)）：「いまの削り方の先頭（4.4節の並び。actions()[0] の cut）を1つ実行する」を、
  // 残りが0以上になるまで繰り返す。state・budget.lines・イベント（cutDone の並び）は、先頭の cut を1つずつ続けて出したときと同じ。
  // 乱数を引かない。止まり方は money.cutAll
  function doAutoCut(state, events) {
    Dopa.money.cutAll(state, (opt) => doCut(state, events, { type: 'cut', id: opt.id }));
  }

  // ケチ進行を閉じる（残りが0以上のときだけ）。履歴の行は1つ（やったことを並べ、増減は戻ったお金の合計）
  function closeCut(state, events) {
    const config = Dopa.config;
    const c = state.cutting;
    state.cutting = null;
    const summary = Dopa.calendar.fill(config.feedTexts.cut, { count: c.done.length, list: names(c.done) });
    closeEvent(state, events, { kind: 'money', summary, delta: c.gain });
  }

  // 降板の手当て（shrink・substitute。どちらもイベントを閉じる）。troubleResolved → eventClosed → fed（→ 残りが0を割っていれば cut）
  function closeTrouble(state, events, subId) {
    const singerId = state.trouble.singerId;
    const res = Dopa.trouble.resolve(state, subId);
    events.push({ type: 'troubleResolved', singerId, choice: subId === null ? 'shrink' : 'substitute', subId });
    closeEvent(state, events, { kind: 'trouble', summary: res.summary, delta: res.delta === 0 ? null : res.delta });
  }

  // ---------------------------------------------------------------------------
  // 曲順の発表・本番（docs/api.md 4節・5節・6節、企画書2節・4節・5節。T-108）。決まりは show.js
  // ---------------------------------------------------------------------------

  // 曲順の a 番目と b 番目を入れ替える（その場で入れ替わる。selected { what: 'order', value: [a, b] }）
  function doSwap(state, events, action) {
    const o = state.order;
    const t = o[action.a];
    o[action.a] = o[action.b];
    o[action.b] = t;
    events.push({ type: 'selected', what: 'order', value: [action.a, action.b] });
  }

  // T-704（企画書16.3・16.4。docs/api.md 12.3 (w5)）：声がけした歌手が約束の枠の位置にいなければ、ここで調整費を払い、機嫌が下がる（booking.move。
  // 判定はこの1回だけ）。bookingMoved → eventClosed（delta は −調整費）→ fed →
  // 残りが0を割っていればケチ進行
  function closeOrder(state, events) {
    const n = state.order.length;
    const nameAt = (i) => {
      const s = i === null ? null : state.singers.find((x) => x.id === state.order[i]);
      return s ? s.name : '';
    };
    const texts = Dopa.config.feedTexts;
    const moves = Dopa.booking.move(state);
    const amount = Dopa.booking.moveCost(moves);
    const vars = { tori: nameAt(Dopa.show.toriIndex(n)), ootori: nameAt(Dopa.show.ootoriIndex(n)), count: moves.length, amount };
    if (moves.length) events.push({ type: 'bookingMoved', moves: moves.map((x) => ({ ...x })), cost: amount });
    if (!moves.length) {
      closeEvent(state, events, { kind: 'event', summary: Dopa.calendar.fill(texts.order, vars) });
      return;
    }
    closeEvent(state, events, { kind: 'money', summary: Dopa.calendar.fill(texts.orderAdjusted, vars), delta: -amount });
  }

  // 次の1組が歌う（出来のスロット1回）。performed、最後の組なら続けて showEnded
  function doPerform(state, events) {
    const rng = Dopa.rng.create(state.rng);
    const res = Dopa.show.perform(state, rng);
    state.rng = rng.save();
    state.counts.performs += 1;
    events.push(Object.assign({ type: 'performed' }, res.performed));
    if (res.ended) events.push(Object.assign({ type: 'showEnded' }, res.ended));
  }

  // 本番を閉じる：eventClosed（next result）→ fed → yearJudged（docs/api.md 6節の並び。T-109）。
  // 判定（result.js）を state.judged に残し、続けて下回った年数を進め、年ごとの結果の記録に足す
  function closeShow(state, events) {
    const texts = Dopa.config.feedTexts;
    const ended = state.show.ended;
    const summary = Dopa.calendar.fill(texts.show, { avg: ended.avgRating, winner: texts.winners[ended.winner] });
    closeEvent(state, events, { kind: 'event', summary });
    const R = Dopa.result;
    const judged = R.judge(state);
    state.judged = judged;
    state.missStreak = judged.missStreak;
    state.history = (state.history || []).concat([R.historyRow(state, judged)]);
    events.push(Object.assign({ type: 'yearJudged' }, R.event(judged)));
  }

  // 次の年へ（続投・目標に届かず）。去年の結果（予算会議の当たりやすさ）・次の年の目標・前の年の差し引き（前借りの分。
  // state.borrow は startYear で 0 に戻るので、その前に移す。宿題 H-011 (5)）を入れてから、年ごとのものを空にする
  function doNextYear(state, events) {
    const j = state.judged;
    state.year += 1;
    state.lastYear = { avgRating: j.avgRating, rivalDiff: j.rivalDiff, rank: j.rank };
    state.target = j.nextTarget;
    state.budgetPenalty = Dopa.money.round((state.budgetPenalty || 0) + j.nextBudgetPenalty);
    // 年をまたぐ育ち（T-110。growth.js）：出場回数・数値の動き・引退・デビュー・相性・次の年のほのめかし。今年の本番の記録（state.show）を読むので startYear の前
    const rng = Dopa.rng.create(state.rng);
    const grown = Dopa.growth.nextYear(state, rng);
    state.rng = rng.save();
    state.lastPlan = { theme: state.choices.theme, themes: state.air.themes, hosts: state.air.hosts }; // T-721：去年の企画と、去年出た3つずつ
    startYear(state);
    state.air = Dopa.plan.draw(state);
    events.push({ type: 'yearStarted', year: state.year, target: state.target, budgetPenalty: state.budgetPenalty, farewell: grown.farewell, air: state.air.key });
    if (grown.debuted.length) events.push({ type: 'debuted', singerIds: grown.debuted });
  }

  // 終わり（retire：勇退、toEnding：更迭）。gameOver → phase ending（docs/api.md 6節）
  function doGameOver(state, events, reason) {
    state.ending = { reason };
    state.phase = 'ending';
    const s = Dopa.result.summary(state);
    events.push({ type: 'gameOver', reason, years: s.years, bestRating: s.bestRating });
  }

  // 結果カードを閉じる（1回だけ）。そのあと actions は空
  function doFinish(state, events) {
    state.finished = true;
    events.push({ type: 'finished' });
  }

  uta.apply = function (input, action) {
    if (!input || typeof input !== 'object') return reject(input, 'state がない');
    if (!action || typeof action !== 'object') return reject(input, '操作がない');
    const type = action.type;
    // actions() が出した操作と、type と引数がすべて同じものだけ受け付ける（選べない司会・スポンサー・演出は断る）
    const allowed = uta.actions(input).some((a) => Object.keys(a).every((k) => a[k] === action[k]));
    if (!allowed) return reject(input, 'いまは出せない操作: ' + type);

    const state = Dopa.util.clone(input);
    const events = [];

    if (type === 'advance') {
      doAdvance(state, events);
    } else if (type === 'spinBudget') {
      doSpinBudget(state, events);
    } else if (type === 'pickTheme' || type === 'pickHost' || type === 'toggleSponsor' || type === 'toggleStage') {
      doPick(state, events, action);
    } else if (type === 'toggleCandidate') {
      doPickCandidate(state, events, action);
    } else if (type === 'offer') {
      doOffer(state, events, action);
    } else if (type === 'offerFarewellStage') {
      doFarewellStage(state, events, action);
    } else if (type === 'autoOffer') {
      doAutoOffer(state, events);
    } else if (type === 'releaseBooking') {
      doReleaseBooking(state, events, action);
    } else if (type === 'swapTeam') {
      doSwapTeam(state, events, action);
    } else if (type === 'searchSponsor') {
      doSearchSponsor(state, events);
    } else if (type === 'inviteGuest' || type === 'passGuest') {
      closeGuest(state, events, type === 'inviteGuest');
    } else if (type === 'cut') {
      doCut(state, events, action);
    } else if (type === 'autoCut') {
      doAutoCut(state, events);
    } else if (type === 'swap') {
      doSwap(state, events, action);
    } else if (type === 'perform') {
      doPerform(state, events);
    } else if (type === 'shrink' || type === 'substitute') {
      closeTrouble(state, events, type === 'substitute' ? action.singerId : null);
    } else if (type === 'proceed') {
      if (state.phase === 'budget') closeBudget(state, events);
      else if (state.phase === 'plan') closePlan(state, events);
      else if (state.phase === 'sponsor') closeSponsor(state, events);
      else if (state.phase === 'booking') (state.booking.stage === 'spun' ? closeBooking : spinBooking)(state, events);
      else if (state.phase === 'stage') closeStage(state, events);
      else if (state.phase === 'offer') closeOffer(state, events);
      else if (state.phase === 'announce') closeAnnounce(state, events);
      else if (state.phase === 'news') closeNews(state, events);
      else if (state.phase === 'cut') closeCut(state, events);
      else if (state.phase === 'order') closeOrder(state, events);
      else if (state.phase === 'show') closeShow(state, events);
      else closeEvent(state, events, { kind: 'event', summary: Dopa.config.feedTexts.closed[state.phase] });
    } else if (type === 'nextYear') {
      doNextYear(state, events);
    } else if (type === 'retire') {
      doGameOver(state, events, 'retired');
    } else if (type === 'toEnding') {
      doGameOver(state, events, 'fired');
    } else if (type === 'finish') {
      doFinish(state, events);
    } else {
      return reject(input, '知らない操作: ' + type);
    }
    return { state, events };
  };

  // ---------------------------------------------------------------------------
  // view（docs/api.md 7節）。乱数を引かない
  // ---------------------------------------------------------------------------

  function labelOf(list, key) {
    const item = Dopa.util.find(list, key);
    return item ? item.label : '';
  }

  // 次の予定のイベント（勝手に起きるものは入れない）。いま開いているもの・閉じたものは除く
  function nextEvent(state) {
    if (state.phase === 'result' || state.phase === 'ending') return null;
    const cal = Dopa.calendar;
    const openKey = state.event ? state.event.scheduled || state.event.key : null;
    for (const e of cal.eventDays()) {
      if (state.done.includes(e.key) || e.key === openKey || e.day < state.day) continue;
      return { key: e.key, label: e.label, day: e.day, dateLabel: cal.dateLabel(e.day), daysUntil: e.day - state.day };
    }
    return null;
  }

  function budgetMeetingView(state) {
    if (state.phase !== 'budget' || !state.meeting) return null;
    const odds = Dopa.money.oddsFor(state.lastYear);
    return {
      spun: !!state.meeting.spun,
      amount: state.meeting.amount,
      jackpot: !!state.meeting.jackpot,
      lastYear: state.lastYear ? { ...state.lastYear } : null,
      odds: { key: odds.key, label: odds.label },
      // M5（T-502。7節「view の書き足し（M5）」の (o2)。宿題 H-034 (3)）：回したあとは、その額のまま proceed したあとの budget.left
      // （closeBudget と同じ budgetDecided の Dopa.money.left）。回す前は null
      leftAfter: state.meeting.spun ? Dopa.money.left(budgetDecided(state)) : null,
    };
  }

  function planView(state) {
    if (state.phase !== 'plan' || !state.draft) return null;
    const draft = state.draft;
    const blockers = planBlockers(draft);
    // leftAfter（T-301。(m2)）：その司会を選んで proceed したあとの残り（払えない司会にも入る）。plan.leftAfter は選んでいる司会の値（なければ null）
    const hosts = Dopa.money.hostChoices(state).map((x) => ({
      id: x.host.id,
      name: x.host.name,
      cost: x.host.cost,
      text: Dopa.plan.textOf(x.host, 'text'), // T-721：効き目の一言
      picked: draft.host === x.host.id,
      canPick: x.canPick,
      leftAfter: planLeftAfter(state, x.host),
    }));
    const picked = hosts.find((h) => h.picked);
    return {
      // T-721（docs/api.md 12.10）：今年の3つの企画と、選んでいる企画の年の出演交渉の数（plan.js の themesView・oddsView）
      themes: Dopa.plan.themesView(state, draft),
      hosts,
      odds: Dopa.plan.oddsView(draft),
      leftAfter: picked ? picked.leftAfter : null,
      canProceed: blockers.length === 0,
      blockers,
      recommended: Dopa.money.recommendPlan(state), // T-606（11.3 (r1)）：{ theme, host, reason }。開いたときの draft と同じ
    };
  }

  function sponsorView(state) {
    if (state.phase !== 'sponsor' || !state.draft) return null;
    const picked = state.draft.sponsors;
    return {
      max: Dopa.config.sponsor.max,
      options: Dopa.money.sponsorChoices(picked).map((x) => ({
        id: x.sponsor.id,
        name: x.sponsor.name,
        industry: x.sponsor.industry,
        add: x.sponsor.add,
        // T-707（docs/api.md 12.5）：今年の縛りと、指名の歌手（{ singerId, slot（枠を問わなければ null） } | null）。契約の前に見せる（企画書15.6）
        binds: Dopa.binds.of(state, x.sponsor.id).map((b) => ({ key: b.key, text: Dopa.binds.textOf(state, b) })),
        nominee: Dopa.binds.nomineeOf(state, x.sponsor.id),
        // T-713 で画面が binds を読むまで残す、前のキー（縛りの文をつないだ1行）
        condition: Dopa.binds.lineOf(state, x.sponsor.id),
        picked: x.picked,
        canPick: x.canPick,
      })),
      addTotal: Dopa.money.sponsorAdd(picked),
      recommended: Dopa.money.recommendSponsors(state), // T-606（11.3 (r1)）：{ ids, reason }。開いたときの draft と同じ
    };
  }

  function stageView(state) {
    if (state.phase !== 'stage' || !state.draft) return null;
    const picked = state.draft.stage;
    return {
      options: Dopa.money.stageChoices(state, picked).map((x) => ({
        id: x.option.id,
        name: x.option.name,
        cost: x.cost,
        baseCost: x.option.cost, // T-721：元の代金（cost は企画の決まりを入れた、今年払う代金）
        effect: x.option.effectText,
        picked: x.picked,
        canPick: x.canPick,
        // T-707（docs/api.md 11.5 (t5)）：契約したスポンサーの縛りで選べないか、その理由
        banned: !!x.ban,
        banReason: x.ban ? Dopa.binds.banReason(x.ban) : null,
      })),
      restAfter: Dopa.money.restAfter(state, picked),
      recommended: Dopa.money.recommendStage(state), // T-606（11.3 (r1)）：{ ids, reason }。開いたときの draft と同じ
    };
  }

  // 出演交渉のその回（T-716・T-734。企画書16.12。docs/api.md 12.9・12.12）。leftAfter は確定と同じ行（booking.withPicks）を足した money の残り。
  // T-707（docs/api.md 12.5）：breaks は「いまのまま確定したら」降りるスポンサー、leftAfterBreaks はその協賛も引いた残り＝proceed したあとの budget.left
  // （breaks が空なら leftAfter と同じ）。demands は出演の要求の、いまの選び方での見込み（binds.demands）
  function bookingView(state) {
    if (state.phase !== 'booking' || !state.booking) return null;
    const B = Dopa.booking;
    const c = Dopa.config.booking;
    const full = Dopa.casting.need();
    const entries = B.entriesOf(state);
    const byId = {};
    for (const s of state.singers) byId[s.id] = s;
    const after = { ...state, bookings: B.withEntries(state, entries), money: B.withPicks(state, entries) };
    const leftAfter = Dopa.money.left(after.money);
    const round = B.roundOf(state.booking.round);
    const broken = round.nominee ? Dopa.binds.preview(after, 'booking') : { breaks: [], leftAfterBreaks: leftAfter };
    const fest = state.season.fest || [];
    const nominees = state.booking.rows.some((r) => r.cards.some((x) => round.nominee && Dopa.binds.nominatedBy(state, x.singerId)));
    const card = (x) => {
      const s = byId[x.singerId];
      const odds = B.oddsOf(state, s.id); // 企画と季節の決まりを入れたあとの数（当たりなしなら両方 0）
      const q = B.quote(s);
      const slot = B.slotOfSinger(after, s.id);
      const nominatedBy = Dopa.binds.nominatedBy(state, s.id);
      return {
        singerId: s.id,
        tier: x.tier,
        rating: x.rating, // 予想（開いたときに1回だけ数える）
        needed: x.needed, // だれも選ばないと、出演の要求を果たせなくなる札
        reason: Dopa.util.clone(x.reason), // T-735（docs/api.md 12.12）：理由のひと言 { key, text, star, lit }（開いたときに1回だけ決める）
        ...Dopa.reasons.traitsOf(s), // 札の項目：rookie 初出場か（顔の隅の印）・gens 強く届く世代の端 { from, to }
        pact: round.nominee && nominatedBy ? { sponsorId: nominatedBy, add: Dopa.money.sponsor(nominatedBy).add } : null, // 推し（外すと減る協賛。億円）
        prob: odds.prob,
        value: odds.value,
        fest: round.season === 'fest' ? { rank: fest.findIndex((f) => f.singerId === s.id) + 1, crowd: fest.find((f) => f.singerId === s.id).crowd } : null, // 夏フェスの順位と動員（万人）
        reach: Dopa.forecast.reachOf(s), // T-729：7世代に 'strong'・'some'・'none'
        labels: B.labelsOf(state, s),
        deposit: q.deposit,
        rest: q.rest,
        cost: Dopa.money.round(q.deposit + q.rest), // T-729：声がけ料と残りの合計
        picked: slot !== null,
        slot, // 選んでいるときの枠のキー（はじめの2組は、2人の人気で決まる）
        demandedBy: Dopa.binds.demandedBy(state, s),
      };
    };
    const rows = state.booking.rows.map((r) => {
      const row = Dopa.util.find(c.rows, r.key);
      return { key: r.key, label: row.label, note: row.note, take: row.slots.length, cards: r.cards.map(card) };
    });
    return {
      round: round.key,
      stage: state.booking.stage,
      eye: Dopa.reasons.eye(state), // T-735（docs/api.md 12.12）：今回の視点
      items: Dopa.reasons.items(state, nominees), // 札の行の並び
      bonus: Dopa.plan.hitBonus(state), // 「○組以上当たると」の企画の年だけ { need, value, now, got }（3回の合計。plan.js の hitBonus）
      rows,
      spins: state.booking.spins ? Dopa.util.clone(state.booking.spins) : null, // スロットの結果（回る順）。回す前は null
      hits: state.booking.spins ? B.hitsOf(entries) : null, // 当たった組の数と上乗せの合計 { count, total }
      demands: Dopa.binds.demands(state, after.bookings.map((b) => byId[b.singerId])),
      totals: B.totals(entries),
      leftAfter,
      later: full - after.bookings.length, // T-735：このあと決める組数（いまの選び方で空けた枠も）
      breaks: broken.breaks,
      leftAfterBreaks: broken.leftAfterBreaks,
      recommended: { picks: Dopa.util.clone(state.booking.rec) }, // 開いたときの選び方と同じ
      blockers: [],
    };
  }

  // 打診の札1枚（T-717。docs/api.md 12.9 の ocard）
  function offerCard(state, row, s, left) {
    const K = Dopa.casting;
    const refusal = {};
    for (const f of K.feesFor(state, s.id)) {
      // T-204（(v3)）：その提示で承諾したときの残り（お金が動くのは承諾したときだけ）と、それが0を割るか
      const ref = K.refusal(state, s, f.key);
      ref.leftAfter = Dopa.money.round(left - ref.amount);
      ref.over = ref.leftAfter < 0;
      refusal[f.key] = ref;
    }
    const note = (state.offers.notes && state.offers.notes.cards[s.id]) || { rating: null, reason: null }; // T-735（docs/api.md 12.12）：予想と理由（reasons.noteOffer）
    return {
      singerId: s.id,
      reason: Dopa.util.clone(note.reason),
      rating: note.rating,
      ...Dopa.reasons.traitsOf(s), // rookie・gens
      reply: Math.round((1 - refusal.standard.p) * 100), // 相場どおりで受けてくれる割合（%）
      state: row.cards.includes(s.id) ? K.statusOf(state, s.id) : 'passed', // 'free'・'held'（もう一度頼める）・'declined'（断られた。押せない）・'cast'（この行に決まった）・'passed'（決まった行の、選ばなかった人。押せない）
      refusal,
      // T-705（docs/api.md 12.4 (x5)。企画書16.5・16.7）：無理な演出を約束して頼んだときの { fee, cost, leftAfter, over }（頼めなければ null）と、
      // 受けてもらうと大トリから動く声がけした歌手の見込み { singerId, slot, cost（調整費） }（いなければ null）
      farewellStage: K.farewellStageOf(state, s),
      displaces: K.displacesOf(state, s),
      labels: Dopa.booking.labelsOf(state, s),
      reach: Dopa.forecast.reachOf(s), // T-729
      demandedBy: Dopa.binds.lacks(state).filter((x) => Dopa.binds.counts(x.bind, s)).map((x) => x.bind.sponsorId), // まだ足りない出演の要求だけ
      boost: Dopa.show.surgedAt(state, s.id, row.key), // 今年の話題が、この行の位置で歌うときの上乗せ（ほかの歌手は null）
    };
  }

  function offerView(state) {
    if (state.phase !== 'offer') return null;
    const K = Dopa.casting;
    const config = Dopa.config;
    const need = K.need();
    const count = state.cast.length;
    const last = state.offers.last;
    const left = Dopa.money.left(state.money);
    const blockers = count >= need ? [] : [Dopa.calendar.fill(config.offer.texts.need, { n: need - count })];
    const demandKeys = Dopa.cards.demandKeys(state);
    // 決まった行の、選ばなかった札（D-096 (4)）：ほかの行の札になったか、ほかの行で決まった人は出さない
    const isPassed = (id) => ['free', 'held'].includes(K.statusOf(state, id)) && !state.offers.rows.some((r) => r.cards.includes(id));
    return {
      need,
      count,
      eye: Dopa.reasons.eye(state), // T-735（docs/api.md 12.12）：今回の視点（まだ届いていない世代）と、札の行の並び
      items: Dopa.reasons.items(state, false),
      // どの歌手にも出せる提示。T-705：引退を宣言した歌手だけの提示（特別な上乗せ）は farewellFee に分ける（cards[].refusal.farewell がある札だけ押せる）
      fees: config.offer.fees.map((f) => ({ key: f.key, label: f.label, rate: f.rate })),
      farewellFee: { ...config.offer.farewell.fee },
      last: last ? { singerId: last.singerId, answer: last.answer, answerLabel: labelOf(config.offer.answers, last.answer) } : null,
      // T-717（企画書16.8。docs/api.md 12.9）：出演の要求の見込み。ok は「残りの枠と頼める歌手で、まだ果たせる」（cards.plan。頼める歌手が足りなくなっても false）
      demands: Dopa.binds.demands(state, []),
      // 声がけ済みの歌手（曲順の並び）。release は「いま取り消したら」の違約金と残り（T-704。確定と同じ関数。取り消せなければ null）
      booked: state.bookings.map((b) => ({ singerId: b.singerId, slot: b.slot, release: Dopa.booking.releaseOf(state, b.singerId) })),
      rows: state.offers.rows.map((r) => {
        const slot = Dopa.booking.slotOf(r.key);
        const n = Dopa.show.placeIndex(r.key, need) + 1;
        const open = config.offer.openSlots;
        return {
          key: r.key,
          label: slot ? slot.label : Dopa.calendar.fill(open.label, { n }),
          note: slot ? slot.note : open.notes[n > need / 2 ? 1 : 0],
          filledBy: r.filledBy,
          demand: demandKeys.includes(r.key),
          recommended: state.offers.notes.rec[r.key] || null, // おすすめ（casting.offerPlan。D-096 (3)）。おまかせは、この人たちに頼む。決まった行は null
          cards: (r.passed || r.cards).filter((id) => r.cards.includes(id) || isPassed(id)).map((id) => offerCard(state, r, state.singers.find((s) => s.id === id), left)),
        };
      }),
      canProceed: blockers.length === 0,
      blockers,
    };
  }

  function announceView(state) {
    if (state.phase !== 'announce') return null;
    const K = Dopa.casting;
    const buzz = K.attention(state);
    const broken = Dopa.binds.preview(state, 'announce'); // T-707（docs/api.md 12.5）：出演の要求が足りないまま確定したら降りるスポンサーと、そのあとの残り
    return {
      teams: K.teams(state),
      buzz,
      rookieCount: K.rookieCount(state),
      rivalReaction: K.rivalReaction(buzz),
      outlook: K.outlook(state),
      breaks: broken.breaks,
      leftAfterBreaks: broken.leftAfterBreaks,
    };
  }

  function newsView(state) {
    if (state.phase !== 'news' || !state.news) return null;
    const config = Dopa.config;
    const n = state.news;
    const sp = Dopa.money.sponsor(n.sponsorId);
    const rep = n.found ? Dopa.money.sponsor(n.replacementId) : null;
    // T-204（(v4)）：proceed したあとの残り（closeNews と同じ増減：ニュースの増減 ＋ 見つかった代わりの協賛）と、proceed で cut に入るか
    const leftAfter = Dopa.money.round(Dopa.money.left(state.money) + n.delta + (n.kind !== 'boom' && rep ? rep.add : 0));
    return {
      kind: n.kind,
      kindLabel: labelOf(config.newsKinds, n.kind),
      sponsorId: sp.id,
      sponsorName: sp.name,
      headline: Dopa.calendar.fill(config.news.headlines[n.kind], { name: sp.name }),
      delta: n.delta,
      canSearch: canSearch(state),
      searched: n.searched,
      found: n.found,
      replacement: rep ? { id: rep.id, name: rep.name, add: rep.add } : null,
      leftAfter,
      toCut: leftAfter < 0,
    };
  }

  function guestView(state) {
    if (state.phase !== 'guest' || !state.guestOffer) return null;
    const m = Dopa.money;
    const g = m.guestOption(state.guestOffer.id);
    return {
      name: g.name,
      what: g.what,
      cost: g.cost,
      at: g.at,
      atLabel: m.timeLabel(g.at),
      leftAfter: m.round(m.left(state.money) - g.cost),
      canInvite: canInvite(state),
    };
  }

  function cutView(state) {
    if (state.phase !== 'cut' || !state.cutting) return null;
    const m = Dopa.money;
    const left = m.left(state.money);
    return {
      left,
      need: left < 0 ? m.round(-left) : 0,
      // leftAfter（T-204。(v6)）：その削り方をしたあとの残り（戻るお金 gain を足す）
      options: m.cutOptions(state).map((o) => ({ id: o.id, kind: o.kind, label: o.label, gain: o.gain, loss: o.loss, leftAfter: m.round(left + o.gain) })),
      done: state.cutting.done.slice(),
      canProceed: left >= 0,
    };
  }

  // 手当てをしたあとの残り（view の trouble.candidates[].leftAfter。docs/api.md 7節 (v5)。T-204）。
  // trouble.resolve と同じ行の出し入れ（refundDropped なら降板した歌手の出演料の行を外し、代役なら代役の出演料の行を足す）をした money の残り。
  // subId が null なら shrink。乱数を引かず、state を書き換えない
  function troubleLeftAfter(state, subId) {
    const c = Dopa.config.trouble;
    const m = Dopa.money;
    const entry = state.cast.find((x) => x.id === state.trouble.singerId);
    let money = state.money;
    if (entry && entry.booked) money = Dopa.booking.withoutBooking(money, entry.id); // T-703：声がけした歌手なら、残りを払わない（resolve と同じ決まり）
    if (c.refundDropped && entry) money = m.withoutLine(money, 'singer', entry.id);
    if (subId !== null) {
      const sub = state.singers.find((x) => x.id === subId);
      money = m.withLines(money, [], [{ key: 'singer', id: sub.id, label: '', value: Dopa.casting.amountOf(sub, c.substitute.fee) }]);
    }
    return m.left(money);
  }

  // 代役の候補の枠の字（T-521。(o3)）
  function candidateKindLabel(kind) {
    const sub = Dopa.config.trouble.substitute;
    return kind === 'spare' ? sub.spareLabel : labelOf(sub.kinds, kind);
  }

  function troubleView(state) {
    if (state.phase !== 'trouble' || !state.trouble) return null;
    const t = state.trouble;
    return {
      singerId: t.singerId,
      team: t.team,
      kind: t.kind,
      kindLabel: labelOf(Dopa.config.trouble.kinds.heavy, t.kind),
      // T-204（(v5)）：その候補で substitute したあとの残りと、shrink したあとの出場者の数。
      // T-521（(o3)）：その候補の枠（kind）と字（kindLabel。config.trouble.substitute.kinds[].label、spare は spareLabel）
      candidates: Dopa.trouble.candidates(state).map((c) => ({
        singerId: c.singer.id,
        fee: c.fee,
        leftAfter: troubleLeftAfter(state, c.singer.id),
        kind: c.kind,
        kindLabel: candidateKindLabel(c.kind),
      })),
      countAfterShrink: state.cast.length - 1,
    };
  }

  // 今年の方針（view.policy。T-603。docs/api.md 11.2 (q5)。企画書15.5）。どの phase でも出す。
  // theme・host は今年決まったもの（choices。企画会議を閉じたあと。ケチ進行で司会が替われば替わった司会）。企画会議の前（plan のあいだも）は null。
  // theme の big・text は決まりの文、favors は企画の相手の短い文（いなければ ''。T-721）、air・repeat は番組全体への上乗せ（%ポイント。なければ 0。T-723）。
  // line は config.plan.policyTexts の部品（企画｜司会｜目標）を sep でつないだ1行。binds は契約しているスポンサーの縛り（T-707。binds.policyRows）
  function policyView(state) {
    const P = Dopa.plan;
    const tx = Dopa.config.plan.policyTexts;
    const fill = Dopa.calendar.fill;
    const ch = state.choices || {};
    const theme = P.theme(ch.theme);
    const host = P.host(ch.host);
    const parts = [theme ? fill(tx.theme, { theme: theme.name, big: P.textOf(theme, 'big') }) : tx.none];
    if (host) parts.push(fill(tx.host, { host: host.short || host.name }));
    parts.push(fill(tx.target, { target: Number(state.target).toFixed(Dopa.config.rating.decimals) }));
    return {
      theme: theme ? Object.assign({ id: theme.id, name: theme.name, big: P.textOf(theme, 'big'), text: P.textOf(theme, 'text'), favors: theme.who ? theme.who.label : '' }, P.bonusFor(state, theme.id)) : null,
      host: host ? { id: host.id, name: host.name } : null,
      target: state.target,
      line: parts.join(tx.sep),
      binds: Dopa.binds.policyRows(state),
    };
  }

  // 顔ぶれの人気の高い順（docs/api.md 7節。暫定）。同じなら顔ぶれの並び
  function byPopularity(state) {
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    return state.singers.slice().sort((a, b) => b.popularity - a.popularity || index[a.id] - index[b.id]);
  }

  uta.view = function (state) {
    const config = Dopa.config;
    const cal = Dopa.calendar;
    const mode = modeOf();
    const last = cal.lastDay();
    const t = cal.dateOf(state.day);
    const periodKey = cal.periodOf(Math.min(state.day + 1, last));

    // 顔ぶれは人気の高い順（docs/api.md 7節。暫定）。同じなら顔ぶれの並び
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    const castOf = {};
    for (const c of state.cast) castOf[c.id] = c;
    const hints = state.farewellHints || [];
    const dropped = Dopa.trouble.droppedIds(state); // T-204（(v1)）：今年降板した歌手
    const theme = Dopa.plan.themeOf(state); // T-603（(q4)）：合うかを見る今年の企画（企画会議のあいだは、いま選んでいる企画）
    const hot = state.singers
      .slice()
      .sort((a, b) => b.buzz - a.buzz || index[a.id] - index[b.id])
      .slice(0, config.yearView.hotCount)
      .map((s) => s.id);

    return {
      phase: state.phase,
      version: config.version,
      mode: mode.key,
      modeLabel: mode.label,
      year: state.year,
      target: state.target,
      missStreak: state.missStreak,
      teams: config.teams.map((x) => ({ key: x.key, label: x.label })),
      generations: config.generations.map((x) => ({ key: x.key, label: x.label })),
      singers: byPopularity(state).map((s) =>
        Dopa.singers.view(s, state.relations, {
          cast: !!castOf[s.id],
          team: castOf[s.id] ? castOf[s.id].team : null,
          farewellHint: hints.includes(s.id),
          dropped: dropped.includes(s.id),
          booked: Dopa.booking.slotOfSinger(state, s.id), // T-703（(v3)）：今年声をかけた枠
          surged: state.surged.includes(s.id), // T-704（D-079）：今年急上昇した（今年の話題）
          hit: Dopa.booking.hitOf(state, s.id), // T-716（12.9）：出演交渉のスロットの当たり
          retiring: Dopa.growth.isRetiring(state, s.id), // T-705（(x3)）：今年、引退を宣言した
          lastStage: Dopa.growth.isLastStage(state, s.id),
          retireAway: Dopa.growth.isAway(state, s.id),
          suspended: Dopa.trouble.isSuspended(state, s.id), // T-706：今年、活動自粛になった
          nominatedBy: Dopa.binds.nominatedBy(state, s.id), // T-707（docs/api.md 11.5 (t3)）
          theme,
        }),
      ),
      policy: policyView(state), // T-603（(q5)）：今年の方針
      trend: Dopa.season.trendView(state), // T-734（docs/api.md 12.12）：今年の流行り（9月に決まる前は null）
      air: Dopa.plan.airView(state), // T-721（docs/api.md 12.10）：今年の空気と裏番組
      planHistory: Dopa.plan.historyView(state), // T-723：去年までの企画

      date: { day: state.day, month: t.month, dayOfMonth: t.dayOfMonth, label: cal.dateLabel(state.day), weekLabel: cal.weekLabel(state.day) },
      period: { key: periodKey, label: labelOf(config.periods, periodKey) },
      daysLeft: last - state.day,
      months: cal.monthsStrip(state.day),
      next: nextEvent(state),
      hot,
      feed: cal.feedView(state.feed),
      budget: Dopa.money.view(state.money, state.feed),

      budgetMeeting: budgetMeetingView(state),
      plan: planView(state),
      sponsor: sponsorView(state),
      news: newsView(state),
      steps: Dopa.reasons.steps(state), // T-735（docs/api.md 12.12）：歌手選びの4回の帯（出演交渉と打診のあいだだけ）
      booking: bookingView(state), // T-703（12.2 (v4)）
      offer: offerView(state),
      stage: stageView(state),
      guest: guestView(state),
      cut: cutView(state),
      announce: announceView(state),
      trouble: troubleView(state),
      order: state.phase === 'order' && state.order ? Dopa.show.orderView(state) : null,
      show: state.phase === 'show' && state.show ? Dopa.show.showView(state) : null,
      // 結果と終わりの結果カード（T-109。result.js）
      result: state.phase === 'result' && state.judged ? Dopa.result.view(state) : null,
      ending: state.phase === 'ending' && state.ending ? Dopa.result.endingView(state) : null,
      // T-606（11.3 (r2)。企画書15.3）：知らせだけの画面なら { only: true, holdSec }、ほかは null（noticeOf）
      notice: noticeOf(state),
    };
  };

  // ---------------------------------------------------------------------------
  // 1年の秒数（企画書 I5、docs/api.md 9.5節「秒数の数え方」）。state.counts から数える。乱数を引かない。
  // 本番に入った年（counts.show が 1）は、本番の始まり（showOpen）と結果（result）の秒数も足す。
  // sim は result の phase で（nextYear の前に）呼ぶ
  // ---------------------------------------------------------------------------
  uta.yearSeconds = function (state) {
    const t = Dopa.config.timing;
    const c = state.counts;
    let sec = c.steps.month * t.month + c.steps.week * t.week + c.steps.day * t.day;
    sec += c.opened * t.eventFlash;
    sec += c.spins.budget * t.budgetSpin + c.spins.offer * t.offerSpin + c.spins.search * t.searchSpin;
    // T-716（12.9）：出演交渉は、選んだ組が1組ずつ順に回る。はじめの2つがそろった組（当たり・リーチ）は長い。組と組のあいだに短い間がある
    sec += c.spins.booking * t.bookingSpin + c.spins.bookingReach * t.bookingReach + Math.max(0, c.spins.booking - 1) * t.bookingGap;
    if (c.show) sec += t.showOpen + t.result;
    sec += c.performs * t.perform;
    // T-606（11.3 (r2)・9.5節）：知らせだけの画面で、触らずに自分で戻るまでの待ち（noticeHold × 回数）。回数は NOTICE_WHEN の count
    sec += noticeTimes(state) * t.noticeHold;
    return sec;
  };

  // ---------------------------------------------------------------------------
  // 知らせだけの画面（企画書15.3。docs/api.md 11.3 (r2)(r3)。T-606。PO の判断 (4)(12)）。
  // config.notice.phases の { phase, when } の when ごとに、test（いまの state がその時か）と count（今年その画面が何回あったか。
  // yearSeconds の材料）を持つ。どれも乱数を引かず、state を書き換えない。T-619 で when を足した（full・done・recovered。offer・show・cut）
  // ---------------------------------------------------------------------------
  const NOTICE_WHEN = {
    // スロットを回したあと（budget の meeting.spun、booking の stage 'spun'）。回数は counts.spins の同じ phase の数。
    // booking は、回した回の数（1年に最大3。T-734）
    spun: {
      test: (state) => (state.phase === 'budget' && !!(state.meeting && state.meeting.spun)) || (state.phase === 'booking' && !!state.booking && state.booking.stage === 'spun'),
      count: (state, phase) => state.counts.spins[phase === 'booking' ? 'bookingRounds' : phase] || 0,
    },
    // スポンサーのニュースの好調。回数は今年の好調（1年に1回まで）
    boom: {
      test: (state) => !!(state.news && state.news.kind === 'boom'),
      count: (state) => (state.happened && state.happened.boom ? 1 : 0),
    },
    // T-619（11.3 (r3) (a)）：打診で出場者がそろったあと。回数は今年の打診が閉じたか、いま開いていてそろっているかの 0 か 1
    // （閉じたあとに降板で出場者が減っても数は変わらない）。出演の要求が足りないままそろっても true（T-707。D-074 (b4)：縛りの判定は発表の確定）
    full: {
      test: (state) => state.phase === 'offer' && offerFull(state),
      count: (state) => (state.done.includes('offer') || (state.phase === 'offer' && offerFull(state)) ? 1 : 0),
    },
    // T-619（11.3 (r3) (b)）：本番で全員が歌ったあと（view の show.done と同じ）。回数は今年の本番で全員が歌ったかの 0 か 1
    done: {
      test: (state) => state.phase === 'show' && showDone(state),
      count: (state) => (showDone(state) ? 1 : 0),
    },
    // T-619（11.3 (r3) (c)）：ケチ進行で残りが0以上に戻ったあと。回数は今年ケチ進行に入った回数（cutTimes）から、
    // いま0を割っているケチ進行の1回を除いたもの（ケチ進行は0以上に戻らないと閉じないので、閉じたものはどれも戻っている）
    recovered: {
      test: (state) => state.phase === 'cut' && !cutShort(state),
      count: (state) => (state.cutTimes || 0) - (state.phase === 'cut' && cutShort(state) ? 1 : 0),
    },
  };

  function offerFull(state) {
    return state.cast.length >= Dopa.casting.need();
  }
  function showDone(state) {
    return !!(state.show && state.show.index >= state.show.total);
  }
  function cutShort(state) {
    return Dopa.money.left(state.money) < 0;
  }

  // いまの state が知らせだけの画面なら { only: true, holdSec }、ほかは null。actions が [proceed] だけのときに限る（選択が要る画面は止める）。
  // T-704：打診のそろったあとの releaseBooking（声がけの取り消し）は数えない。約束を守って進む人のタップを増やさないため（企画書15.3。
  // 取り消しはそろう前にもでき、待っているあいだも押せる）
  function noticeOf(state) {
    const rows = (Dopa.config.notice && Dopa.config.notice.phases) || [];
    const hit = rows.some((r) => r.phase === state.phase && NOTICE_WHEN[r.when] && NOTICE_WHEN[r.when].test(state));
    if (!hit) return null;
    const acts = uta.actions(state).filter((a) => a.type !== 'releaseBooking');
    if (acts.length !== 1 || acts[0].type !== 'proceed') return null;
    return { only: true, holdSec: Dopa.config.timing.noticeHold };
  }

  // 今年の知らせだけの画面の回数（yearSeconds の材料）
  function noticeTimes(state) {
    const rows = (Dopa.config.notice && Dopa.config.notice.phases) || [];
    let n = 0;
    for (const r of rows) if (NOTICE_WHEN[r.when]) n += NOTICE_WHEN[r.when].count(state, r.phase);
    return n;
  }

  // 知らせだけの画面の when の名前（tests/engine が config.notice の when がどれも知っている名前か確かめる）
  uta.noticeWhens = Object.keys(NOTICE_WHEN);
  // その when の条件だけの答え（actions の守りを通さない。宿題 H-064 (2)：when を甘くしたら tests/engine が落ちるように）
  uta.noticeWhen = (when, state) => NOTICE_WHEN[when].test(state);

  // 目標に届く見込み（企画書16.10。docs/api.md 12.11。T-729。forecast.js）。重い（1回数ミリ秒）ので view に入れず、画面は1回の描き直しで1回だけ呼ぶ
  uta.board = Dopa.forecast.board;

  // 打診の操作 asks（offer・offerFarewellStage）を、頼む順に並べかえて返す（D-100：約束に要る人 → 足りない世代をよく埋める人 → 行の並び）。board はこの順で見込みを数える
  uta.askOrder = Dopa.casting.sortAsks;

  Dopa.engine = uta;
})(typeof globalThis !== 'undefined' ? globalThis : this);
