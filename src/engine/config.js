'use strict';
// ドパ歌のゲームの数値。企画書 docs/game-design.md の表と1対1で対応させる。
// コードに数値を直書きしない（CLAUDE.md「コードの決まり」）。どの表から来た値かをコメントに書く。
//
// T-004 で見本のゲーム（テンプレート）の値の後ろにドパ歌の骨組みを足し、T-101 で企画書 0.2 に組み直した。
// 見本のゲームの値（abilities・abilityKeys・ranks・player・reel・game と見本の modes）は、M2 の差し替えの回（T-201）で消した。
// 値を動かすのは node tools/sim.mjs で不変条件（企画書「バランス設計」）を測りながら。規則の形（式そのもの）を変えるときはPOの判断が要る。
//
// モジュールではなく普通のスクリプト。globalThis.Dopa に登録する（docs/dev-plan.md 8節）。

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  // =========================================================================
  // 基本
  // =========================================================================
  const version = '0.2'; // 企画書1節「バージョン」。タイトル画面に「ver 0.2」と出す（T-201 で 0.1 → 0.2）

  // 保存（企画書9節、docs/api.md 8節）。中身は { format: 2, best, run }（形は src/engine/save.js）
  const storage = {
    key: 'dopautagassen.v1',
    // state の形の版（docs/api.md 3.2節の v・8.1節。T-303 で1か所の定数にした）。create が state.v に入れ、
    // Dopa.save.toRun・resume が「いまの形の版」として比べる。M3 では 1 のまま。M4 からは state のキーを足す・消す・
    // 意味を変えるタスクが1つ上げる（前の版の run は resume が null にし、タイトルに「続きから」が出なくなる）
    stateVersion: 1,
  };

  // =========================================================================
  // ガチャ（企画書17.7。docs/api.md 13.3。T-801）。式は src/engine/gacha.js。数はすべて仮（見本 docs/mock/gacha-3.html の値。T-806 で決める）
  //   rarities … 珍しさ。弱い順。odds・wheel の配列はこの順
  //   odds  … 珍しさの重さ（出やすさ）。司会・歌手・演出・特別ゲスト
  //   wheel … ルーレットの幅（企画・スポンサーの珍しさごと。1つ分）
  //   pity  … 天井：引き直しの times 回目までに、floor 以上が必ず1回出る。floor は8連の「1組確定」にも使う
  // =========================================================================
  const gacha = {
    rarities: ['N', 'R', 'SR', 'SSR'],
    odds: { host: [42, 33, 17, 8], singer: [45, 35, 15, 5], stage: [40, 35, 18, 7], guest: [45, 28, 19, 8] },
    wheel: [24, 20, 14, 8],
    pity: { times: 5, floor: 'SR' },
  };

  // =========================================================================
  // 難易度モード（企画書8節「MVPは通常だけ」、D-011）。接待・超接待は MVP の後に足す（docs/api.md 3節 create の options）
  // =========================================================================
  const modes = [{ key: 'normal', label: '通常' }];

  // #########################################################################
  // ここから下はドパ歌の値（企画書 0.2。T-101 で 0.2 の名前・暦・秒数に組み直した）。エンジン（Dopa.engine）が読む。
  // キーとラベルは docs/api.md 3節「名前の約束」の表と同じ並び。UI はキーで分岐し、ラベルは view から読む。
  // 「仮（M1 で決める）」と書いた数値は、企画書に数値がないもの。node tools/sim.mjs で不変条件
  // （企画書「バランス設計」I1〜I5）を測りながら M1 で動かす。
  // #########################################################################

  // =========================================================================
  // 組（企画書10節「権利」、D-003）。性別で分けない
  // =========================================================================
  const teams = [
    { key: 'shu', label: '朱組' },
    { key: 'gin', label: '銀組' },
  ];

  // =========================================================================
  // 届く世代（企画書3節「歌手の数値」：10代〜70代）。歌手の reach はこの並びで7つの数（0〜1）
  // =========================================================================
  const generations = [
    { key: 'g10', label: '10代' },
    { key: 'g20', label: '20代' },
    { key: 'g30', label: '30代' },
    { key: 'g40', label: '40代' },
    { key: 'g50', label: '50代' },
    { key: 'g60', label: '60代' },
    { key: 'g70', label: '70代' },
  ];

  // =========================================================================
  // 歌手の格（企画書3節「歌手は年をまたいで育つ」：出場回数で 初出場 → 常連 → 大御所）。
  // docs/api.md 3節：view では singer.tier・tierLabel、config では tiers と呼ぶ。
  // minAppearances：その年の本番の前までの出場回数がこれ以上なら、その格。上から見て、最後に minAppearances 以上になったもの
  // =========================================================================
  const tiers = [
    { key: 'rookie', label: '初出場', minAppearances: 0 },
    { key: 'regular', label: '常連', minAppearances: 1 }, // 仮（M1 で決める。T-110）
    { key: 'veteran', label: '大御所', minAppearances: 6 }, // 仮（M1 で決める。T-110）
  ];

  // =========================================================================
  // ジャンル（企画書3節「ジャンル」の7つ。キーは見本のもの。docs/api.md 3節）。
  // 届く世代の傾向（演歌・歌謡曲は上の世代、J-POP 今年は若い世代）の数値は T-102 で足す
  // =========================================================================
  // short：ひと目の印に出すジャンルの短い字（企画書15.2「ジャンルの印（ジャンルごとの色と短い字。例：演・歌・90・00・10・20・今）」。
  // docs/api.md 11.2 (q1) の view の singer.genreShort。T-603）。色は画面がジャンルのキーで決める（view に入れない）
  // card：歌手選びの札の「曲」の行と、今回の視点の文に出す短い呼び名（企画書16.12。見本 docs/mock/singer-pick-4.html。T-735）
  const genres = [
    { key: 'enka', label: '演歌', short: '演', card: '演歌' },
    { key: 'kayo', label: '歌謡曲', short: '歌', card: '歌謡曲' },
    { key: 'y90', label: 'J-POP 90年代', short: '90', card: '90年代' },
    { key: 'y00', label: 'J-POP 2000年代', short: '00', card: '2000年代' },
    { key: 'y10', label: 'J-POP 2010年代', short: '10', card: '2010年代' },
    { key: 'y20', label: 'J-POP 2020年代', short: '20', card: '2020年代' },
    { key: 'now', label: 'J-POP 今年', short: '今', card: '今年の曲' },
  ];

  // =========================================================================
  // 歌手の生成（企画書3節「歌手の数値」「ジャンル」「歌手は年をまたいで育つ」、T-102。Q3・Q7）。src/engine/singers.js が読む。
  // 数値はすべて仮（M1 で決める）。人気・歌唱力・話題性（勢い）・安定度は 0〜100 の整数、ギャラの相場は億円（0.1 刻み）。
  // 見本 docs/mock/screen-flow.html の SINGERS_BASE（人気 40〜78、勢い 20〜92、ギャラ 0.3〜1.0億）の雰囲気に合わせた
  // =========================================================================
  const singer = {
    idPrefix: 'sg', // 歌手の id は 'sg1'、'sg2' …（スポンサーの 's1' などと重ねない）
    // 顔ぶれの人数（ジャンルごと）。合計 16 組＝出場 8 組（cast.perTeam × 2）の2倍（企画書15.1。D-066。T-602 で 24 → 16）。
    // 内訳は古いジャンル寄り（企画書15.1 の例：演歌2・歌謡曲3・90年代3・2000年代2・2010年代2・2020年代2・今年2。各ジャンル2以上）。
    // 頼める歌手が残りの枠と同じなら断らない（casting.js の手当て）ので、どんな打診の並びでも 8 組そろう。仮（sim で決める）
    // T-601 まで：{ enka: 3, kayo: 3, y90: 3, y00: 3, y10: 4, y20: 4, now: 4 }（24 組・出場 12 組）
    roster: {
      perGenre: { enka: 2, kayo: 3, y90: 3, y00: 2, y10: 2, y20: 2, now: 2 },
    },
    // 数値の幅（両端を含む）。生成のあとと、年をまたいで上下したあとに、この中に収める（docs/api.md 7節 singer。Q3）
    statRange: {
      popularity: [20, 95],
      skill: [20, 95],
      buzz: [5, 99],
      stability: [10, 95],
    },
    // 人気と歌唱力の生まれの幅（ジャンルによらない。格の上乗せは tierMods）
    base: {
      popularity: [35, 75],
      skill: [35, 80],
    },
    // ジャンルごとの傾向（企画書3節：演歌は上の世代、アイドル（J-POP 今年）は若い世代）。
    // buzz：話題性の生まれの幅。appearances：生成のときの出場回数の幅（appearanceSkew 乗で少ない側に寄せる）。
    // reachCenter：届く世代の山の真ん中（0＝10代 … 6＝70代）、reachWidth：山の広さ（世代の数）。
    // solo：名前がソロ（姓＋名）になる確率（残りはグループ名）。namePool：ソロの名前の部品（names.solo のキー）
    genres: {
      enka: { buzz: [15, 45], appearances: [0, 20], reachCenter: 5.6, reachWidth: 1.0, solo: 1.0, namePool: 'classic' },
      kayo: { buzz: [20, 55], appearances: [0, 18], reachCenter: 4.8, reachWidth: 1.1, solo: 0.85, namePool: 'classic' },
      y90: { buzz: [25, 55], appearances: [0, 10], reachCenter: 3.6, reachWidth: 1.0, solo: 0.4, namePool: 'modern' },
      y00: { buzz: [25, 60], appearances: [0, 8], reachCenter: 2.8, reachWidth: 1.0, solo: 0.5, namePool: 'modern' },
      y10: { buzz: [35, 70], appearances: [0, 5], reachCenter: 2.0, reachWidth: 1.0, solo: 0.4, namePool: 'modern' },
      y20: { buzz: [45, 80], appearances: [0, 2], reachCenter: 1.2, reachWidth: 1.0, solo: 0.5, namePool: 'modern' },
      now: { buzz: [60, 95], appearances: [0, 0], reachCenter: 0.5, reachWidth: 0.9, solo: 0.5, namePool: 'modern' },
    },
    appearanceSkew: 2, // 出場回数は 幅 × 乱数^2（初出場と常連が多く、大御所は少なめ）
    // 格ごとの上乗せ（企画書3節：初出場は話題性が高く、大御所は人気と歌唱力が安定している）
    tierMods: {
      rookie: { popularity: -5, skill: -5, buzz: 10, stability: -5 },
      regular: { popularity: 0, skill: 0, buzz: 0, stability: 0 },
      veteran: { popularity: 10, skill: 10, buzz: -10, stability: 10 },
    },
    // 安定度（企画書3節：旬の人ほど低い）。base ＋ perBuzz ×（話題性 − buzzMid）＋ 格の上乗せ ± spread
    stability: { base: 60, perBuzz: -0.5, buzzMid: 50, spread: 12 },
    // ギャラの相場（億円）。(base ＋ perPopularity ×（人気 − popularityFrom）＋ perBuzz ×（話題性 − buzzFrom））× 格の倍率 ×（1 ＋ 個人差）
    // 企画書3節「ギャラの相場：人気に合わせて毎年動く（育てて大物になるほど高くなる）」（D-043。T-152）。
    // 個人差（歌手の feeJitter）は −spread〜＋spread で、生まれのときに1回だけ引き、年をまたいで引き直さない。
    // 相場は生まれのときと年をまたぐとき（Dopa.growth.nextYear）に、そのときの人気・話題性・格と個人差から決め直す（年の途中では動かない）。
    // 人気が上がった歌手の相場が下がらないように、perPopularity は 0 以上、tierRate は rookie < regular < veteran にしておく。値はどれも仮
    fee: {
      base: 0.15,
      perPopularity: 0.016,
      popularityFrom: 35,
      perBuzz: 0.003,
      buzzFrom: 30,
      tierRate: { rookie: 0.85, regular: 1.0, veteran: 1.15 },
      spread: 0.1, // 歌手ごとの個人差の幅（生まれのときだけ引く。T-152 から。T-151 までは毎年引き直していた）
      range: [0.2, 1.5], // 両端を含む
      decimals: 1, // 0.1億円 刻み
    },
    // 届く世代（7つ、0〜1）。floor ＋（peak − floor）× exp(−(世代 − 真ん中)² ÷ (2 × 広さ²))
    reach: {
      centerJitter: 0.6, // 山の真ん中のぶれ（± 世代）
      widthRate: [0.85, 1.25], // 山の広さに掛ける倍率の幅
      peak: [0.75, 1.0], // 山のいちばん高いところ
      floor: 0.03, // いちばん遠い世代にも少しは届く
      decimals: 2,
      labelRatio: 0.6, // reachLabel：いちばん強い世代の 6割以上に届く世代を「60代〜70代」の形で見せる
    },
    // 数値のランク（Q3 の案：シリーズの G〜S の8段階）。上から見て最初に min 以上になったもの。
    // 歌手の節の中に置く（M1 では見本のゲームの config.ranks と名前を重ねないため。見本の ranks は T-201 で消した）。view の singer.ranks に入る
    showRanks: true, // false なら view の singer.ranks は null
    ranks: [
      { rank: 'S', min: 85 },
      { rank: 'A', min: 75 },
      { rank: 'B', min: 65 },
      { rank: 'C', min: 55 },
      { rank: 'D', min: 45 },
      { rank: 'E', min: 35 },
      { rank: 'F', min: 25 },
      { rank: 'G', min: 0 },
    ],
    // 相性（企画書3節：仲よし・不仲。抽選で作る。Q7）。両方向で同じ（1つの組を1行で持つ）。
    // like・dislike：1つの顔ぶれで作る組の数。maxPerSinger：1人が持てる相性の数。
    // 理由の needs：条件のキーの配列（全部に合う2人にだけ付く。空の配列はだれでも）。宿題 H-007 (2) で、組み合わせと噛み合うように条件を足した。
    //   'senior'＝出場回数の差が seniorGap 以上、'peer'＝差が peerGap 以下、'sameGenre'＝同じジャンル、
    //   'nearGenre'＝ジャンルの並び（genres の古い順）の離れが nearGenreGap 以下（歌手に年齢はないので、世代の近さはジャンルで見る）、
    //   'longCareer'＝2人とも出場回数が longCareer 以上（「昔から」の理由は、出場0回どうしに付けない）
    // どちらの種類にも、だれにでも付く理由（needs が空）を1つ以上置く（2人を引いたあと、理由がなくて引き直すことがないように。
    // 理由を引く乱数は候補の数によらず1回なので、理由の条件を変えても乱数の順と2人の選び方は変わらない）
    relations: {
      like: 4,
      dislike: 4,
      maxPerSinger: 2,
      seniorGap: 3,
      peerGap: 1,
      nearGenreGap: 1, // 仮（M1 で決める。H-007 (2)）
      longCareer: 3, // 仮（M1 で決める。H-007 (2)）
      tries: 200, // 組を探す回数の上限（見つからなければ、その組は作らない）
      kinds: [
        { key: 'like', label: '仲よし' },
        { key: 'dislike', label: '不仲' },
      ],
      // 理由の文（架空。企画書10節「権利」）
      reasons: {
        like: [
          { text: '師匠と弟子', needs: ['senior', 'nearGenre'] },
          { text: '同じ事務所の先輩と後輩', needs: ['senior'] },
          { text: '同じオーディションの出身', needs: ['peer', 'nearGenre'] },
          { text: '同じジャンルで励まし合う仲', needs: ['sameGenre'] },
          { text: 'ネットの共演で仲よし', needs: [] },
          { text: 'デュエット曲を出した仲', needs: [] },
        ],
        dislike: [
          { text: '同じ年にデビューしたライバル', needs: ['peer', 'nearGenre'] },
          { text: '同じジャンルの人気を二分する', needs: ['sameGenre'] },
          { text: '昔から不仲のうわさ', needs: ['longCareer'] },
          { text: '同じドラマの主題歌を争った', needs: [] },
          { text: '音楽番組の楽屋でもめたうわさ', needs: [] },
        ],
      },
    },

    // -----------------------------------------------------------------------
    // 名物歌手と持ち味（企画書15.2a「名物歌手と持ち味」。D-067。docs/api.md 11.7 の案。T-617）
    // -----------------------------------------------------------------------
    // 持ち味（企画書15.2a の「持ち味」の表の8種。並びは表の順）。どの歌手も1つ持つ（state の singer.trait にキー）。
    //   label：持ち味の名前（表の「持ち味」の列）。short：札に出す短い字（traitShortMax 字まで）。text：効き目の一文（くわしい面に出す。表の「効き目」の列）。
    //   debutWeight：途中でデビューする新人の持ち味を引くときの重み（名前の流れで、名前を全部引いたあとに引く。singers.drawTrait）。
    //   effect：効き目の大きさ（docs/api.md 11.7 (u3) の表の形。T-617 の2回目で式に足した。値はどれも仮で、sim で決める）。
    //     clutch  { value }          show.gradeProbs：失敗〜名演の確率を、それぞれ value の割合だけ1つ上の出来へ寄せる（イベント枠の効き目 booking.feature.grade と同じ形。重ねて効く）
    //     erratic { rate }           show.gradeProbs：失敗と伝説の名演の確率を × rate（残りの出来を同じ比で縮めて合計1に直す）
    //     scandal { weight, buzz, suspension }  trouble.rollLight：軽いトラブルが誰に起きるかの重みを × weight。週刊誌の報道のとき、話題性の上がり幅に ＋ buzz。
    //                                trouble.suspendPlan（T-706。企画書16.5・16.7）：活動自粛になる確率（trouble.suspension.rate）を × suspension。体調などの降板（trouble.risk）には効かない。
    //                                suspension 3 の理由：3倍なら、お騒がせの歌手が1年に4〜5%（ほかは 1.5%）で「選ぶときに気になる」差になり、毎年のようには起きない。仮（T-708）
    //     youth   { add }            歌手を作るとき（singers.applyBirthTrait）：reach の 10代・20代に ＋ add（1 まで）
    //     broad   { floor }          歌手を作るとき：どの世代の reach も、いちばん強い世代の × floor 以上にする
    //     thrifty { feeRate, stability }  singers.feeAt：相場 × feeRate。singers.stabilityAnchor（年をまたいで戻る先）と生まれの安定度に ＋ stability
    //     closer  { value }          show.gradeProbs：その歌手がトリか大トリのときだけ、clutch と同じ形で value
    //     soughtAfter { refusal, buzz, bookingRate }  casting.refusal：断られる確率に ＋ refusal（理由の行 offer.texts.soughtAfter）。casting.announceBuzz：発表の話題性に ＋ buzz。
    //                                    booking.quote（T-703。企画書16.2・16.5・16.7）：声がけ料と残りを × bookingRate。仮（T-708 で決める）。
    //                                    1.2 の理由：声がけの合計が 相場 × booking.totalRate × 1.2 ＝ 約1.08倍で、打診の上乗せ（1.3倍）より安く相場よりは高い
    //                                    ＝「高いが、断られやすい人を確実に呼べる」になる。1.1 だと、相場の安い歌手では丸め（0.1億円）で消えて見えない
    //   持ち味のない歌手・知らないキー・effect にその項目がない（か効かない値：value 0、rate 1、weight 1 など）ときは効き目なし（singers.effectOf）
    traits: [
      { key: 'clutch', label: '本番で化ける', short: '化ける', text: '本番の出来が上に振れやすい（名演が出やすい）', debutWeight: 1, effect: { value: 0.1 } }, // 仮
      { key: 'erratic', label: 'ムラがある', short: 'ムラ', text: '出来の振れ幅が大きい（伝説の名演も失敗も出やすい）', debutWeight: 1, effect: { rate: 1.5 } }, // 仮
      { key: 'scandal', label: 'お騒がせ', short: 'お騒がせ', text: '週刊誌などの軽いトラブルが起きやすく、報道のたび話題性が大きく上がる。活動自粛で出られなくなることもほかの歌手より多い', debutWeight: 1, effect: { weight: 2, buzz: 5, suspension: 3 } }, // 仮
      { key: 'youth', label: '若者に刺さる', short: '若者', text: '10代・20代への届き方が上乗せされる', debutWeight: 1, effect: { add: 0.05, gens: ['g10', 'g20'] } }, // 仮（T-617 の2回目の調整1：0.2 → 0.05。I4 のため）
      { key: 'broad', label: 'お茶の間の顔', short: 'お茶の間', text: 'どの世代にも少しずつ届く', debutWeight: 1, effect: { floor: 0.1 } }, // 仮（T-617 の2回目の調整1：0.4 → 0.1。I4 のため）
      { key: 'thrifty', label: '堅実で安い', short: '堅実', text: 'ギャラが相場より安く、安定度が高い（降板しにくい）', debutWeight: 1, effect: { feeRate: 0.8, stability: 10 } }, // 仮
      { key: 'closer', label: '大トリの貫禄', short: '貫禄', text: 'トリ・大トリで歌うとき、出来が上に振れやすい（ほかの出番では変わらない）', debutWeight: 1, effect: { value: 0.15 } }, // 仮
      { key: 'soughtAfter', label: '引く手あまた', short: '多忙', text: '忙しくて打診を断られやすく声がけ料も高いが、出場が決まると発表で話題性が大きく上がる', debutWeight: 1, effect: { refusal: 0.1, buzz: 5, bookingRate: 1.2 } }, // 仮
    ],
    traitShortMax: 4, // 持ち味の札の字の上限（全角の字数。docs/api.md 11.7 (u2) の案）
    blurbMax: 24, // 紹介の一文の字の上限（全角の字数＝幅320で2行まで。docs/api.md 11.2 (q3) の案。名物歌手の stars[].blurb もこの中）
    // 新人（名物歌手でない歌手）の紹介の一文のひな形（企画書15.2「キャラ付けの一文」・15.2a「新人はエンジンが作る文」。docs/api.md 11.2 (q3)。T-603）。
    // singers.blurbOf がジャンル・格・目立つ数値（人気・歌唱力・勢い・安定度のいちばん高いもの・低いもの）から乱数を引かずに作る：
    //   high：いちばん高い数値が highMin 以上なら high[その数値]、届かなければ plain[格]（目立つ強みがない人は格で言う）
    //   low ：いちばん低い数値が lowMax 以下なら low[その数値]（なければ付けない。いちばん高い数値と同じ数値なら付けない）
    //   同じ値の数値は statOrder の並びで前のもの。文は withLow（low があるとき）か main。blurbMax を超えるなら main（それでも超えるなら main のまま）。
    // genre：文の中のジャンルの言い方（名物歌手の一文と同じく「2000年代」の形。今年は「最新J-POP」）。tier：格の言い方（config.tiers の label と同じ字）。
    // 字は架空の言い方だけ（実在の歌手を思わせない。企画書10節。tools/check-words.mjs）。いちばん長い組み合わせでも blurbMax の中（tests/engine/view-t603.test.mjs）
    blurbs: {
      main: '{high}{genre}の{tier}',
      withLow: '{high}{genre}の{tier}。{low}',
      statOrder: ['popularity', 'skill', 'buzz', 'stability'],
      highMin: 60,
      lowMax: 40,
      high: { popularity: '人気抜群の', skill: '歌のうまい', buzz: '勢いのある', stability: '手堅い' },
      plain: { rookie: '期待の', regular: 'おなじみの', veteran: 'いぶし銀の' },
      low: { popularity: '人気は低め', skill: '歌は粗削り', buzz: '勢いは低め', stability: '降板が心配' },
      genre: { enka: '演歌', kayo: '歌謡曲', y90: '90年代', y00: '2000年代', y10: '2010年代', y20: '2020年代', now: '最新J-POP' },
      tier: { rookie: '初出場', regular: '常連', veteran: '大御所' },
    },
    // 顔（企画書15.2a「顔」：8bit のドット絵。番号だけをエンジンが持ち、絵は画面が描く。色はジャンルのキーで画面が決める）。
    // 部品ごとの数（番号は 0〜数−1）。state の singer.face = { hair, hairColor, eyes, mouth, extra }
    faceParts: { hair: 8, hairColor: 6, eyes: 6, mouth: 5, extra: 6 },
    // 新人の顔と、持ち味のない古い保存の歌手の持ち味を、乱数を引かずに id から決めるための散らし方（FNV-1a の 32bit。数はこの式の決まった定数）。
    // 部品の番号・持ち味は、散らした数を部品の数（持ち味は buckets）で割った余りから決める（singers.faceOf・traitOfId）
    idHash: { offset: 2166136261, prime: 16777619, buckets: 1000 },
    // 名物歌手（企画書15.2a「名物歌手」）の数値の出だしの揺れ（± の整数。createRoster で stars の値に足し、statRange に収める）。仮
    starJitter: { popularity: 3, skill: 3, buzz: 4, stability: 4 },
    // 名物歌手 16組（企画書15.2a「最初の顔ぶれ16組は、毎回同じ歌手にする」）。並びが id の順（sg1〜sg16）。
    // ジャンルの数は roster.perGenre と同じ（T-602 で決めた内訳。tests/engine/config.test.js が見る）。持ち味は8種を2組ずつ。
    // 格は出場回数（appearances。tiers の minAppearances）から決まる：大御所4・常連6・初出場6（抽選の顔ぶれの平均 3.4・5.9・6.6 に近づけた）。
    // 名前・ジャンル・出場回数・持ち味・顔・紹介の一文は固定。人気・歌唱力・勢い（buzz）・安定度は出だしの値（starJitter で少し揺らす）。
    // reach：届く世代の山の形 { center, width, peak }（genres の reachCenter・reachWidth と同じ式：floor ＋（peak − floor）× exp(−(世代 − center)² ÷ (2 × width²))。
    //   ジャンルの型（reachCenter ± reach.centerJitter、reachWidth × reach.widthRate、reach.peak）の中に置く）。
    // 名前と一文はすべて架空（企画書10節）。名前は names の部品で作れない形にして、新人の名前と重ならないようにした。数値はどれも仮。
    // 一文は持ち味とジャンル（blurbs.genre の言い方）を言い、格（初出場・常連・大御所）は言わない（年が進むと格が変わるため。H-061。tests/engine/stars-t617.test.mjs）。
    // T-617 の2回目の調整2（(b)。D-069 (2)：1年目の平均視聴率の差 balanced − popular を 0 以上に）：ミント彗星の人気 60 → 56、旬野 ミライの人気 56 → 52
    // （若い世代の人気の高い歌手が多いと、人気の上から取るだけで世代がそろってしまう。勢い（buzz）は高いまま＝人気はこれからの若手）
    stars: [
      { key: 'kuroshio', name: '黒潮 剛平', genre: 'enka', appearances: 14, popularity: 68, skill: 74, buzz: 22, stability: 82, reach: { center: 5.8, width: 1.0, peak: 0.95 }, trait: 'closer', face: { hair: 1, hairColor: 0, eyes: 2, mouth: 0, extra: 1 }, blurb: '大トリで真価を見せる演歌歌手' },
      { key: 'suikin', name: '水琴 しぐれ', genre: 'enka', appearances: 3, popularity: 50, skill: 66, buzz: 30, stability: 72, reach: { center: 5.4, width: 1.0, peak: 0.85 }, trait: 'clutch', face: { hair: 2, hairColor: 1, eyes: 1, mouth: 1, extra: 0 }, blurb: '普段は控えめでも本番で化ける演歌の実力派' },
      { key: 'ekubo', name: '笑窪 まどか', genre: 'kayo', appearances: 10, popularity: 72, skill: 66, buzz: 30, stability: 80, reach: { center: 4.6, width: 1.35, peak: 0.85 }, trait: 'broad', face: { hair: 3, hairColor: 2, eyes: 0, mouth: 2, extra: 2 }, blurb: 'どの世代にも愛される歌謡曲の歌姫' },
      { key: 'katada', name: '堅田 みのる', genre: 'kayo', appearances: 4, popularity: 52, skill: 60, buzz: 28, stability: 84, reach: { center: 5.0, width: 1.1, peak: 0.85 }, trait: 'thrifty', face: { hair: 0, hairColor: 0, eyes: 3, mouth: 3, extra: 0 }, blurb: '手ごろなギャラで崩れない歌謡曲歌手' },
      { key: 'soramoyo', name: '空模様シスターズ', genre: 'kayo', appearances: 0, popularity: 46, skill: 56, buzz: 48, stability: 50, reach: { center: 4.4, width: 1.1, peak: 0.8 }, trait: 'erratic', face: { hair: 4, hairColor: 3, eyes: 4, mouth: 1, extra: 3 }, blurb: '出来の波が大きい歌謡曲デュオ' },
      { key: 'silverLagoon', name: 'シルバーラグーン', genre: 'y90', appearances: 7, popularity: 70, skill: 70, buzz: 34, stability: 74, reach: { center: 3.8, width: 1.0, peak: 0.95 }, trait: 'closer', face: { hair: 5, hairColor: 4, eyes: 2, mouth: 4, extra: 4 }, blurb: 'トリを任せたい90年代のバンド' },
      { key: 'sawagi', name: '騒木 タケル', genre: 'y90', appearances: 2, popularity: 58, skill: 54, buzz: 52, stability: 40, reach: { center: 3.4, width: 1.0, peak: 0.9 }, trait: 'scandal', face: { hair: 6, hairColor: 5, eyes: 5, mouth: 2, extra: 5 }, blurb: '騒ぎを起こすたび話題になる90年代の歌手' },
      { key: 'fudangi', name: '普段着ドライブ', genre: 'y90', appearances: 1, popularity: 50, skill: 58, buzz: 36, stability: 76, reach: { center: 3.6, width: 1.0, peak: 0.8 }, trait: 'thrifty', face: { hair: 7, hairColor: 1, eyes: 0, mouth: 0, extra: 0 }, blurb: '安くて手堅い90年代のバンド' },
      { key: 'pokapoka', name: 'ポカポカ日曜日', genre: 'y00', appearances: 6, popularity: 66, skill: 64, buzz: 34, stability: 76, reach: { center: 3.0, width: 1.25, peak: 0.85 }, trait: 'broad', face: { hair: 2, hairColor: 2, eyes: 4, mouth: 3, extra: 1 }, blurb: '家族みんなが口ずさむ2000年代の歌い手' },
      { key: 'tomoshino', name: '灯野 ルイ', genre: 'y00', appearances: 0, popularity: 44, skill: 68, buzz: 52, stability: 52, reach: { center: 2.8, width: 1.0, peak: 0.85 }, trait: 'clutch', face: { hair: 3, hairColor: 0, eyes: 1, mouth: 4, extra: 0 }, blurb: '本番で化ける2000年代のピアノバラード歌手' },
      { key: 'mintComet', name: 'ミント彗星', genre: 'y10', appearances: 2, popularity: 56, skill: 56, buzz: 64, stability: 46, reach: { center: 2.0, width: 1.0, peak: 0.9 }, trait: 'soughtAfter', face: { hair: 4, hairColor: 4, eyes: 3, mouth: 0, extra: 2 }, blurb: '引っぱりだこで予定が埋まる2010年代の歌手' },
      { key: 'namisen', name: '波線 ハルカ', genre: 'y10', appearances: 0, popularity: 48, skill: 50, buzz: 62, stability: 42, reach: { center: 2.2, width: 1.0, peak: 0.8 }, trait: 'erratic', face: { hair: 5, hairColor: 3, eyes: 5, mouth: 3, extra: 3 }, blurb: '波が激しい2010年代シンガー' },
      { key: 'yofukashi', name: '夜更かし同盟', genre: 'y20', appearances: 1, popularity: 56, skill: 54, buzz: 66, stability: 46, reach: { center: 1.0, width: 1.0, peak: 0.9 }, trait: 'youth', face: { hair: 6, hairColor: 1, eyes: 2, mouth: 1, extra: 4 }, blurb: '若者の夜に刺さる2020年代のユニット' },
      { key: 'gossipCandy', name: 'ゴシップキャンディ', genre: 'y20', appearances: 0, popularity: 50, skill: 48, buzz: 76, stability: 34, reach: { center: 1.4, width: 1.0, peak: 0.85 }, trait: 'scandal', face: { hair: 7, hairColor: 5, eyes: 0, mouth: 4, extra: 5 }, blurb: 'うわさが絶えない2020年代のグループ' },
      { key: 'sneaker', name: 'まいにちスニーカー', genre: 'now', appearances: 0, popularity: 48, skill: 50, buzz: 84, stability: 38, reach: { center: 0.2, width: 0.9, peak: 0.95 }, trait: 'youth', face: { hair: 0, hairColor: 3, eyes: 1, mouth: 2, extra: 1 }, blurb: '10代に刺さる最新J-POPグループ' },
      { key: 'shunno', name: '旬野 ミライ', genre: 'now', appearances: 0, popularity: 52, skill: 54, buzz: 92, stability: 30, reach: { center: 0.6, width: 0.9, peak: 0.9 }, trait: 'soughtAfter', face: { hair: 1, hairColor: 4, eyes: 4, mouth: 0, extra: 2 }, blurb: 'どこからも声がかかる最新J-POP歌手' },
    ],
  };

  // =========================================================================
  // 年をまたぐ育ち（企画書3節「歌手は年をまたいで育つ」、docs/api.md 6節の yearStarted.farewell・debuted、7節の singer.farewellHint。T-110）。
  // src/engine/growth.js が読む。nextYear のときに、出場回数（と、そこから決まる格）・数値の動き・引退・デビュー・相性の入れかわりを行う。
  // 数値はすべて仮（M1 で決める）
  // =========================================================================
  const growth = {
    // 顔ぶれの人数の幅（両端を含む）。デビューの数をこの中に収める。
    // min：打診で 8 組（cast.perTeam × 2）をそろえる（casting.js の手当てで、頼める歌手が残りの枠と同じなら断らない）うえに、
    //      代役の候補（trouble.substitute.candidates）とケチ進行の安い歌手の控えが残る数。
    // 企画書15.1「年の始めの人数は16組前後に保つ」（D-066。T-602 で { min: 20, max: 28 } から）。仮（sim で決める）
    roster: { min: 14, max: 18 },
    // 年ごとの数値の動き（宿題 H-008 (2)：1年のうちの上下（momentumKinds）と発表の話題性（announce.buzz）で、話題性と人気の平均が
    // 毎年上がり続けないように、平均への戻りを置く）。歌手ごとに
    //   次の値 ＝ 今の値 ＋ rate ×（目安 − 今の値）＋ ぶれ（−noise〜noise の整数。大御所の人気・歌唱力は × veteranNoise）
    // を四捨五入して singer.statRange に収める。目安（anchor）は、生まれの幅の真ん中 ＋ 格の上乗せ（singer.tierMods）＋ shift：
    //   人気・歌唱力は singer.base の真ん中、話題性はジャンルの buzz の真ん中。shift は1年のうちに上がる分を打ち消すための下げ
    //   （1年に d 上がるなら、shift ＝ d ×（1 − 1 ÷ rate）で、年の始めの平均が毎年ほぼ同じになる）。
    // 安定度は ぶれなしで、生まれの式（singer.stability の base ＋ perBuzz ×（話題性 − buzzMid）＋ 格の上乗せ）へ rate で戻す（旬の人ほど低いまま）。
    // ギャラの相場は、動いたあとの人気・話題性・格と生まれのときの個人差（歌手の feeJitter）から、生まれの式（singer.fee）で決め直す
    // （T-152・D-043。毎年の乱数で引き直さない。T-151 までは ± spread の乱数を毎年引き直していた）
    drift: {
      popularity: { rate: 0.3, shift: -2, noise: 3 }, // 仮（M1 で決める）
      skill: { rate: 0.15, shift: 0, noise: 2 }, // 仮（M1 で決める）
      buzz: { rate: 0.35, shift: -6, noise: 5 }, // 仮（M1 で決める）
      stability: { rate: 0.3 }, // 仮（M1 で決める）
      veteranNoise: 0.4, // 大御所（tiers の veteran）の人気・歌唱力のぶれに掛ける（企画書3節「大御所は人気と歌唱力が安定」）。仮
    },
    // 引退（docs/api.md 6節 yearStarted.farewell）。その前の年に引退のほのめかし（farewellHint）が立った歌手が、次の nextYear で引退する。
    // ほのめかしの確率（年ごと、歌手ごと）＝ hint[格] ＋ perAppearance × 出場回数 ＋（人気が lowPopularity.below 未満なら lowPopularity.add）を max までに収めたもの。
    // 1年にほのめかしが立つのは maxPerYear 人まで（顔ぶれの並びの順に引き、超えた分は立てない）。
    // followThrough：ほのめかしの立った歌手が本当に引退する確率（1 なら必ず。1 未満なら、引退しなかった歌手はほのめかしが消える）。
    // 1年目の顔ぶれにはほのめかしを立てない（create は乱数の順を変えないため。最初の引退は3年目の始め）
    farewell: {
      hint: { rookie: 0.03, regular: 0.06, veteran: 0.12 }, // 仮（M1 で決める）
      perAppearance: 0.005, // 仮（M1 で決める）
      lowPopularity: { below: 40, add: 0.08 }, // 仮（M1 で決める）
      max: 0.4, // 仮（M1 で決める）
      maxPerYear: 4, // 仮（M1 で決める）
      followThrough: 1, // 仮（M1 で決める）
      // 引退宣言（企画書16.5・16.7。docs/api.md 12.4 (x2)。D-074 (b9)・D-075 H5。T-705。式は growth.js の announcePlan・announceOn）：
      // ほのめかし（うわさ）の立った歌手のうち、rate の確率で、その年の from〜to（両端を含む）のある日に「今年で引退」と宣言する。
      // 宣言した歌手は次の年の始めに必ず引退する（followThrough は効かない）。宣言しなかった歌手はいまどおり（followThrough のまま）。
      //   lastStageBooked … 宣言のとき声がけしていれば、この番組を引退の場にしてくれる（ラストステージ）確率。外れたら来ない（声がけ料を戻す）
      //   stream … 別の乱数の流れの名前（show.rivalYear の stream と同じ形。数値ではない）
      //   from・to の理由：声がけ会議（5月26日）のあとで、歌手の打診（10月10日）の前の日まで。打診のあとに宣言すると、声がけしていない人は
      //     呼ぶ手がなく、声がけした人に来ないと言われても埋める手がない（枠を選び直せる最後の場所が打診）ため、そこで切る。
      //     from を声がけ会議より前に、to を打診の日より後ろにしない（tests/engine/farewell-t705.test.mjs が見る）
      //   lastStageBooked 0.95 は企画書16.7・D-074 (b9) の数。rate は D-075 H5 の 0.5 → 0.45（T-708。I4 を下げる向き。引退宣言のある年を
      //     40.3% から目安 30〜40% の中に。企画書16.7「半分ほど」から離れないように、これより下げない）
      announce: { rate: 0.45, from: { month: 6, day: 1 }, to: { month: 10, day: 9 }, lastStageBooked: 0.95, stream: 'farewell' },
    },
    // デビュー（docs/api.md 6節 debuted）。nextYear のたびに count の幅（両端を含む）から人数を引き、引退のあとの人数が roster の幅に入るように直す。
    // ジャンルは重み（genreBase ＋ deficit ×（singer.roster.perGenre の数 − いまの数。0 未満は0））で1人ずつ引く
    // （顔ぶれのジャンルの割合が、引退で崩れたままにならないように）。デビューは出場回数 0（格 rookie。生まれの式で話題性が高い）。
    // 名前は singers.drawName（T-102 の抽選。別の乱数の流れ）で、顔ぶれの名前と引退した歌手の名前に重ならないものを引く
    // T-602（企画書15.1。D-066）：顔ぶれ16組前後で、デビューで内訳が新しいジャンルへ戻っていかないように、count を [1, 3] → [1, 2]、
    // genreBase を新しいジャンル寄り（{ enka: 0.2, kayo: 0.2, y90: 0.2, y00: 0.2, y10: 0.5, y20: 1, now: 2 }）から同じ小さい値に、
    // deficit を 3 → 4 にした（引退で減ったジャンルからデビューする。足りないジャンルがなければ、どのジャンルも同じ重み）
    debut: {
      count: [1, 2], // 仮（sim で決める）
      genreBase: { enka: 0.2, kayo: 0.2, y90: 0.2, y00: 0.2, y10: 0.2, y20: 0.2, now: 0.2 }, // 仮（sim で決める）
      deficit: 4, // 仮（sim で決める）
    },
    // 相性の入れかわり（企画書3節「相性も年をまたいで変わることがある（M1 で決める）」。T-110 の案）。
    // nextYear で、引退した歌手の相性は消え、残った相性も1つずつ fade の確率で消える（仲直り・疎遠）。
    // そのあと、仲よし・不仲の数が singer.relations の like・dislike に足りない分を、singers.makeRelations（T-102 の抽選。理由の条件も同じ）で足す。
    // fade を 0 にすると、相性は引退とデビューのときにしか変わらない
    relations: { fade: 0.15 }, // 仮（M1 で決める）
  };

  // =========================================================================
  // 歌手の名前の部品（企画書3節「歌手の名前と経歴は、毎回の抽選で作る」、10節「権利」：すべて架空）。
  // 実在の歌手・グループ・曲を思わせないよう、実在の歌手に多い姓と、組み合わせで実在の名前・曲名になる部品は入れない。
  // ソロは 姓＋名（名が漢字で始まるときは space をはさむ。見本の「港 鉄平」の形）。グループは patterns の {h}・{t} に部品を入れる。
  // 同じ顔ぶれの中で名前が重ならないよう、maxTries 回まで引き直し、それでも重なれば部品の並びの順に空いている名前を探す
  // =========================================================================
  const names = {
    space: ' ',
    maxTries: 50,
    solo: {
      // 演歌・歌謡曲（芸名らしい姓と、昔ながらの名）
      classic: {
        family: ['朝霧', '夕凪', '港', '夜汽車', '白浜', '波止場', '汐見', '雪代', '宵宮', '紅葉坂', '霧笛', '花筏', '月見坂', '磯辺', '北風', '灯野', '峠', '漁火', '錦川', '霧雨'],
        given: ['ちどり', '雪絵', '小夜子', '千鶴', '菊乃', 'あやめ', '美鈴', '小雪', '椿', '琴音', 'ルミ子', '紗代', '鉄平', '源次', '銀次', '辰也', '清吾', '京介', '宗一郎', '隼人'],
      },
      // J-POP（いまどきの姓と名）。宿題 H-007 (2)：実在に近い「葉月」「月城」「小春日和」「ユズハ」を、同じ位置で架空の「星灯」「綿雲」「花綴」「ルカナ」に替えた
      // （部品の数と並びの位置は同じなので、名前の流れで引く回数は変わらない。名前は別の乱数の流れなので、数値と相性も変わらない）
      modern: {
        family: ['渚', '白瀬', '水無瀬', '朝比奈', '七瀬', '柊', '風見野', '夏凪', '星灯', '綿雲', '宵野', '春風', '夕星', '花綴', '鈴鳴', '空見', '凪野', '紅葉坂'],
        given: ['トワ', 'つむぎ', 'レイ', '悠', 'みゆ', 'こはく', 'リオ', 'ナギ', 'ひなた', 'ソラ', 'ルカナ', 'かのん', 'ミオ', 'アオイ', 'ハル', 'コノハ', 'しずく', 'イチカ', '陽向'],
      },
    },
    group: {
      head: ['星屑', 'ソーダ', 'カラメル', 'ブリキ', 'マーマレード', 'ミラクル', 'ポップコーン', 'レモネード', '金平糖', '硝子', '綿あめ', '真夜中', '水色', '三日月', 'ラムネ', '琥珀', '夜光', '紙ひこうき', '午前零時', '蜂蜜', 'ペパーミント', '南十字', '透明'],
      tail: ['ハイウェイ', '水平線', '通信', 'ジェット', 'ドロップス', '学園', '楽団', '急行', '天文台', '計画', '灯台', '回路', '観測所', '商店街', '合唱団', '航海記', '図書館', 'ガーデン', 'ステップス', 'ノート', 'ラジオ', '工場', '探検隊'],
      patterns: ['{h}{t}', '{h}・{t}', '{h}の{t}'],
    },
  };

  // =========================================================================
  // 年の進み方（企画書2節「時間の進み方」、D-014）。切りかわる日は calendar.periodStarts
  // =========================================================================
  const periods = [
    { key: 'month', label: '月ごとに進む' },
    { key: 'week', label: '週ごとに進む' },
    { key: 'day', label: '日ごとに進む' },
  ];

  // =========================================================================
  // 予定のイベント（企画書2節「1年の流れ」。並びは日付の順）。日付は calendar.eventDates。
  // 1月1日の結果は phase result で、予定のイベントの表には入れない（docs/api.md 3節）
  // =========================================================================
  const events = [
    { key: 'budget', label: '予算会議' },
    { key: 'plan', label: '企画会議' },
    { key: 'sponsor', label: 'スポンサー営業' },
    { key: 'booking', label: '出演交渉' }, // T-703（企画書16.2。スポンサー営業のあと。D-074 (b3)）。名前は T-716（16.8）で「声がけ会議」から替えた
    { key: 'summer', label: '夏の出演交渉' }, // T-734（企画書16.12）：phase は booking（booking.rounds のキー）
    { key: 'trend', label: '秋の出演交渉' }, // 同じ
    { key: 'offer', label: '歌手の打診' },
    { key: 'stage', label: '演出の発注' },
    { key: 'announce', label: '出場歌手の発表' },
    { key: 'order', label: '曲順の発表' },
    { key: 'show', label: '大晦日 本番' },
  ];

  // 勝手に起きるイベント（企画書2節「勝手に起きるもの」のうち、画面が切りかわるもの。D-013・D-021）
  const randomEvents = [
    { key: 'news', label: 'スポンサーのニュース' },
    { key: 'guest', label: '急な話' },
    { key: 'trouble', label: 'トラブル' },
  ];

  // スポンサーのニュースの種類（企画書2節「勝手に起きるもの」）
  const newsKinds = [
    { key: 'boom', label: '好調' },
    { key: 'scandal', label: '不祥事' },
  ];

  // 勢い・人気の上下（企画書2節「勝手に起きるもの」の最後の行、D-017。履歴だけ）。docs/api.md 3節：M1 で増減してよい。
  // T-103 で足した値：field は動かす数値（buzz＝話題性（勢い）、popularity＝人気）、delta は動く幅（両端を含む。負は下がる）、
  // weight はどれが起きるかの重み（ambient.worldWeight と並べて引く）、text は履歴の文のひな形
  // （{name} 歌手の名前、{field} 数値の名前（ambient.fieldLabels）、{before}・{after} 動く前と後）。
  // 動いたあとは config.singer.statRange の中に収める。数値はすべて仮（見本の AMBIENT の +6・+4・−5・+3 を幅にした。M1 で決める）
  //
  // 急上昇 surge（企画書16.4・16.7「急上昇」。docs/api.md 12.3。D-075 H1・D-076 (2)。T-704。式は calendar.js の rollAmbient）：
  //   afterBooking … true なら、声がけ会議を閉じたあとだけに起きる（5月27日から）。その前は重みに入れない（引く順は T-703 までと同じ）
  //   deltas … 動かす数値ごとの幅（両端を含む。並びの順に引く）。人気と勢いの両方が大きく上がる。field・delta は持たない
  //   text … {name} 歌手の名前、{changes} 動いた数値を ambient.changeText の形で listSeparator（・）でつないだもの（最後に、相場が上がれば feeText）。
  //          今年声がけした歌手なら後ろに bookedText を足す（約束の額のまま＝早く声をかけた得）
  //   起きた歌手だけ、その場で相場（singer.fee）を生まれの式で決め直す（上がるだけ。growth.feeNow）
  //   weight 0.3 の理由（仮。T-708 で決める）：声がけ会議のあとは1年に約33回ここで引くので、0.3 ÷ 6.3 で1年に約1.6回。打診（9月5日）の前に
  //     声がけしていない歌手が急上昇する年が約4割＝「呼びたいのに枠とぶつかる」場面が年に時々起きる（毎年ではない）
  //   deltas の理由（仮。T-708 で決める）：人気 ＋10〜16 はドラマの主題歌（＋2〜5）の約4倍、勢い ＋8〜12 は新曲のヒット（＋4〜8）の約2倍。
  //     顔ぶれの真ん中（50前後）の歌手が、声がけした歌手の上のほう（65前後）に並ぶか追い越す。これより大きい・多いと、顔ぶれの人気と勢いの平均が
  //     年ごとに上がっていく（growth.drift の shift は急上昇の前の値のまま。宿題 H-008 (2) のテスト＝1年目から3未満。余裕は小さい）
  //   likely … 急上昇の相手を引くとき、「急上昇の予感」の札（config.booking.labels の surge）の条件に当てはまる歌手の重み（ほかの歌手は 1）。
  //     企画書16.8「本当に急上昇しやすい」。T-716。3 の理由：札の付く歌手は顔ぶれの3分の1ほどなので、急上昇の約6割が札の付いた歌手に起きる
  //     ＝札を信じてよいが、いつもではない。起きる回数は変わらない。仮（T-708 で決める）
  const momentumKinds = [
    { key: 'hit', label: '新曲のヒット', field: 'buzz', delta: [4, 8], weight: 1, text: '{name} の新曲がネットで話題（{field} {before}→{after}）' },
    { key: 'drama', label: 'ドラマの主題歌', field: 'popularity', delta: [2, 5], weight: 1, text: '{name} がドラマの主題歌に決まった（{field} {before}→{after}）' },
    { key: 'slump', label: 'ツアーの不調', field: 'buzz', delta: [-7, -3], weight: 1, text: '{name} のツアーの客入りが今ひとつ（{field} {before}→{after}）' },
    { key: 'duet', label: '共演で話題', field: 'buzz', delta: [2, 4], weight: 1, text: '{name} が音楽番組の共演で話題（{field} {before}→{after}）' },
    {
      key: 'surge',
      label: '急上昇',
      weight: 0.3, // 仮（上の注）
      afterBooking: true,
      deltas: { popularity: [10, 16], buzz: [8, 12] }, // 仮（上の注）
      likely: 3, // 仮（上の注）
      text: '{name} の新曲が大ヒットし、人気急上昇！（{changes}）',
      feeText: '相場 {before}→{after}億円',
      bookedText: '。声がけ済みなので約束の額のまま',
    },
  ];

  // 年の進行の裏側で、何も起きなかった日に流れるもの（企画書2節「時間の進み方」の履歴の例、docs/api.md 4.2節の (4)。T-103）。
  // 1日ごとに prob の確率で1つ流れ、そのとき 勢い・人気の上下（momentumKinds の weight）か、他局・世の中の動き（worldWeight）を重みで引く。
  // 他局・世の中の動きは数値を動かさない（docs/api.md 4.3節。暫定）。文は架空（企画書10節）。はやっている曲・夏フェスの結果は season が決めるので、ここには書かない（T-734。
  // 行の数を変えると、本筋の結果がずれる）。数値は仮（見本の 16%・6つのうち2つが世の中。M1 で決める）
  const ambient = {
    prob: 0.16,
    worldWeight: 2,
    fieldLabels: { buzz: '勢い', popularity: '人気' },
    changeText: '{field} {before}→{after}', // 急上昇（momentumKinds の surge）の文の {changes} の1つ（T-704）
    world: [
      '他局が年末特番の出演者を少しずつ発表',
      '他局が年越し番組の目玉を予告',
      '他局の年末特番の宣伝が増えてきた',
      'むかしの歌番組の配信がよく見られている',
      '音楽番組の公開収録に長い列',
      'カラオケに行く人が前の年より増えた',
      '若い世代のテレビ離れが話題に',
      '局の上半期の決算は「まずまず」',
    ],
  };

  // 履歴の種類（企画書2節：履歴は新しい順に流し、月の見出しを付ける。docs/api.md 6節の feedItem.kind）。
  // major（主な話か）・alert（目立たせるか）は、その種類の行の既定の大事さ（企画書15.4。T-609）。予算が動いた行（delta がある）はどの種類でも主な話
  // （calendar.feedItem）。目立たせるのは、自分で決めていないのに起きた困りごとだけ（D-085）。次の行だけは、行を作るところで変える：
  //   お金の行のうち、縛りを破った知らせ・スポンサーの不祥事・予算会議で前の年の差し引きがあったときは目立たせる（uta.js）
  //   歌手の行のうち、声がけ・出場・保留・指名の歌手の勢い・人気の上下（uta.js の isFollowed）と急上昇は主な話、引退宣言は主な話で目立たせる
  //   日ごとの予定の行（calendar.dailyNotes。リハーサルなど）は、決めたことではないので小さな動き
  const feedKinds = [
    { key: 'month', label: '月の見出し', major: true, alert: false },
    { key: 'world', label: '他局・世の中の動き', major: false, alert: false },
    { key: 'singer', label: '歌手の勢い・人気', major: false, alert: false },
    { key: 'money', label: 'お金の動き', major: true, alert: false },
    { key: 'event', label: 'イベント', major: true, alert: false },
    { key: 'trouble', label: 'トラブル', major: true, alert: true },
  ];

  // =========================================================================
  // 暦（企画書2節「1年の流れ」、docs/api.md 3節「暦」。Q7）。
  // day は、その年の 4月1日を 0 とする通し番号（12月31日は 274）。日付は { month, day }（day はその月の何日か）で置き、
  // 通し番号はエンジンが months から数える。予定のイベントの日は見本（docs/mock/screen-flow.html の EVENTS）の仮の値
  // =========================================================================
  const calendar = {
    // 4月〜12月の月の長さ（月の帯の label も）
    months: [
      { month: 4, days: 30, label: '4月' },
      { month: 5, days: 31, label: '5月' },
      { month: 6, days: 30, label: '6月' },
      { month: 7, days: 31, label: '7月' },
      { month: 8, days: 31, label: '8月' },
      { month: 9, days: 30, label: '9月' },
      { month: 10, days: 31, label: '10月' },
      { month: 11, days: 30, label: '11月' },
      { month: 12, days: 31, label: '12月' },
    ],
    // 予定のイベントの日（events と同じキー。並びも日付の順）。すべて仮（M1 で決める。Q7）
    eventDates: {
      budget: { month: 4, day: 3 }, // 4月上旬
      plan: { month: 5, day: 12 }, // 5月
      sponsor: { month: 5, day: 19 }, // 5月（企画書16.2。T-703 で 6月2日 → 5月19日。声がけ会議の前に縛りが決まるように。D-074 (b3)）
      booking: { month: 5, day: 26 }, // 5月（企画書16.12。大トリ・トリ・中締め）
      summer: { month: 8, day: 25 }, // 8月（同じ。はじめの2組）
      trend: { month: 9, day: 20 }, // 9月（同じ。イベント枠）
      offer: { month: 10, day: 10 }, // 10月（同じ。残り2組。T-734 で 9月5日 から）
      stage: { month: 10, day: 18 }, // 10月
      announce: { month: 11, day: 20 }, // 11月下旬
      order: { month: 12, day: 24 }, // 12月下旬
      show: { month: 12, day: 31 }, // 大晦日（本番の日は動かさない）
    },
    // 進み方の切りかわる日（D-014）。4月1日〜は month。week は出場歌手の発表の翌日から、day は12月25日から
    periodStarts: {
      week: { month: 11, day: 21 }, // 仮（出場歌手の発表の日に合わせて動かす）
      day: { month: 12, day: 25 }, // 企画書2節「12月の最終週（25日〜31日）」
    },
    // 12月25日〜31日の日ごとの予定の履歴（企画書2節「時間の進み方」の例。見本の文。架空）
    dailyNotes: [
      { month: 12, day: 25, text: 'リハーサル初日。スタジオに出場者がそろい始める' },
      { month: 12, day: 26, text: '衣装合わせ。朱組と銀組の衣装が決まる' },
      { month: 12, day: 27, text: '音合わせ。バンドとオーケストラの練習' },
      { month: 12, day: 28, text: 'カメラリハーサル' },
      { month: 12, day: 29, text: '通しリハーサル。進行表の秒数を詰める' },
      { month: 12, day: 30, text: 'ゲネプロ。本番と同じ流れで最後の確認' },
      { month: 12, day: 31, text: '大晦日。会場に観客が入り始める' },
    ],
    // 日付の見せ方（docs/api.md 7節の date.label「7月20日」、date.weekLabel「11月 第4週」）。{m} 月、{d} 日、{w} その月の第何週（日を7で割って切り上げ）
    labels: {
      date: '{m}月{d}日',
      week: '{m}月 第{w}週',
    },
    weekDays: 7, // 1週の日数（週ごとの1歩の日数と、第何週の数え方。docs/api.md 4.2節「week なら7日」）
  };

  // =========================================================================
  // 予算会議（企画書2節「1年の流れ」：スロットで今年の予算が決まる。去年の結果がよいほど当たりやすい。5節「スロットの役」。T-103）。
  // amounts の中から、当たりやすさ（odds）の重みで1つ引く。jackpotFrom 以上が大当たりの役。
  // 当たりやすさは去年の最終評価（S〜D）で決め、1年目（去年なし）は firstYear。
  // 数値はすべて仮（見本の 6〜10億円・10億円で大当たり。重みは M1 で決める）
  // T-113（調整1。D-025 の I6・I7）：額を 6〜10 → 5〜9億円に下げた（演出の前の残りが多すぎ、演出を全部買える年が約6割だったため）。
  // 大当たりはいちばん上の額のまま（jackpotFrom 10 → 9）
  // T-121（調整2。D-033：不祥事を減らし、ケチ進行の年（I6）は予算会議の額などで作る）：額を 5〜9 → 4〜8億円に下げ（jackpotFrom 9 → 8）、
  // 当たりやすさの重みを、去年の結果が C・D の年（low）だけ平均で約1億円下がり、1年目と B の年（even）・S と A の年（high）は前とほぼ同じ平均になるように直した
  // （平均：low 6.26 → 5.26、even 7.0 → 6.7、high 7.74 → 7.18億円）。1年目（even）の額を前とほぼ同じにしたのは、スポンサーを取らずに
  // おまかせで組む遊び方の厳しさを前と同じにするため（actions の先頭で1年目にケチ進行に入る割合 前 43% → 後 44%、シード1〜300）
  // T-602（企画書15.1。D-066。I6・I7）：出場が12 → 8組になり出場者のギャラの合計が減って、演出の前の残りが増えた（I6 8.7%・I7 57.3%）ので、
  // 額を 4〜8 → 2〜6億円に下げた（jackpotFrom 8 → 6）。当たりやすさの重みは変えない
  // T-723（企画書16.9。I7）：演出が半額の企画と、企画の当たりで続く年が増えたぶん予算が余った（I7 47.5%）ので、額は変えずに、当たりやすさの重みを下の額に寄せた
  // （平均：even 4.70 → 3.83、high 5.18 → 4.68億円。low 3.26 はそのまま）
  // T-730（I7）：balanced が出演交渉をおすすめで選ぶようになって（D-092 (1)）続く年が増え、演出を全部買える年が約43％になったので、もう少し下の額に寄せた
  // （平均：even 3.83 → 3.56、high 4.68 → 4.25億円。low はそのまま）
  // =========================================================================
  const budgetMeeting = {
    amounts: [2, 3, 4, 5, 6], // 億円。T-113 で 6〜10 → 5〜9、T-121 で 4〜8、T-602 で 2〜6 に下げた。仮
    jackpotFrom: 6, // これ以上なら大当たり（見本：いちばん上の額で「大当たり！」）。T-113 で 10 → 9、T-121 で 9 → 8、T-602 で 8 → 6
    odds: [
      { key: 'low', label: '当たりにくい', weights: [3, 3, 2, 1, 0.5] }, // 仮（M1 で決める）
      { key: 'even', label: 'ふつう', weights: [1.2, 1.4, 1, 0.7, 0.5] }, // 仮（見本は 6〜10 が同じ確率）。T-121 で [1, 1, 1, 1, 1] から（額を1億円下げたぶん、上の額に寄せた）、T-723 で [0.3, 0.7, 1, 1.2, 1.8] から（I7）、T-730 で [1, 1.2, 1, 0.8, 0.8] から（I7）
      { key: 'high', label: '当たりやすい', weights: [0.8, 1, 1, 1.1, 1.4] }, // T-121 で [0.5, 1, 2, 3, 3] から（同じ）、T-723 で [0.2, 0.5, 1, 2, 4] から（I7）、T-730 で [0.4, 0.8, 1, 1.4, 2] から（I7）
    ],
    firstYear: 'even', // 1年目（去年の結果がない）
    byRank: { S: 'high', A: 'high', B: 'even', C: 'low', D: 'low' }, // 去年の最終評価 → 当たりやすさ。仮（M1 で決める）
  };

  // =========================================================================
  // お金の見せ方と内訳（docs/api.md 4.4節・7節の budget。T-103）。お金は億円の数。lines の key と見出し
  // =========================================================================
  const money = {
    decimals: 1, // 0.1億円 刻みで丸める（見本の「8.0億」）
    lineLabels: {
      meeting: '予算会議',
      penalty: '前の年の差し引き', // スポンサーの条件を落とした分と前借りの分（D-019。翌年の予算会議の額から引く。T-109）
      // T-104 で足した行の見出し（{name} は司会・スポンサー・演出の名前）。sponsor は合計の増減（＋）、host・stage は使ったお金（−で見せる）
      sponsor: '協賛（{name}）',
      host: '司会（{name}）',
      stage: '演出（{name}）',
      // T-105 で足した行の見出し（{name} は歌手の名前）。承諾した歌手の出演料（提示した額。使ったお金に入る。−で見せる）
      singer: '出演料（{name}）',
      // T-703 で足した行の見出し（企画書16.7「予算の行は『声がけ料（払った）』と『出演料の残り（発表で払う）』に分けて見せる」。{name} は歌手の名前）。
      // どちらも使ったお金。bookingRest は声がけ会議で取り分けた残り（view の行に pending: true）、bookingRestPaid は同じ行（key は bookingRest のまま）の発表で払ったあとの見出し
      booking: '声がけ料（{name}）',
      bookingRest: '出演料の残り（{name}。発表で払う）',
      bookingRestPaid: '出演料の残り（{name}）',
      // T-704 で足した行の見出し（企画書16.3「約束を破ると」）。どちらも使ったお金。{name} は歌手の名前
      adjust: '調整費（{name}）', // 声がけした歌手の枠（曲順の位置）を動かした（曲順の確定で払う）
      bookingPenalty: '違約金（{name}）', // 声がけした歌手を外した（打診の画面で取り消したときに払う）
      // T-705 で足した行の見出し（企画書16.5「無理な演出（特別なセットなど。高い）」）：引退を宣言した歌手に約束した演出の代金。{name} は歌手の名前
      farewellStage: '特別なセット（{name}のラストステージ）',
      // T-106 で足した行の見出し。boom・scandal・reuseSet・borrow は合計の増減（boom・reuseSet・borrow は＋、scandal は−）、
      // guest・guestPenalty は使ったお金（−で見せる）。代わりのスポンサーの協賛は sponsor の見出しを使う。{name} はスポンサー・急な話の出演者の名前
      boom: '追加の協賛（{name}）', // スポンサーの好調（企画書2節「勝手に起きるもの」）
      scandal: '撤退（{name}）', // スポンサーの不祥事（同上）
      broken: '約束を破って撤退（{name}）', // T-707：縛りを破られたスポンサーの撤退（企画書15.6）。合計の増減（−）。{name} はスポンサーの名前
      guest: '急な話（{name}）', // 急な話の出演料
      guestPenalty: '違約金（{name}）', // ケチ進行で急な話をとりやめたときの違約金（企画書2節「ケチ進行」）
      reuseSet: 'セットの使い回し', // ケチ進行でセットを去年の使い回しにして浮いたお金
      borrow: '局からの前借り', // ケチ進行の前借り（D-019。翌年の予算会議の額から引く分は state.borrow。引くのは T-109）
    },
  };

  // =========================================================================
  // 企画会議（企画書16.9「毎年ちがう企画会議」。D-088。docs/api.md 12.10。T-721）。式は src/engine/plan.js（出し方・効き方・文）。
  // 企画会議は「今年のルールを選ぶ」場：毎年ちがう空気・3つの企画・3人の司会（state.air）から1つずつ選ぶ。
  //   airs   … 今年の空気（企画書16.9「8種ほど」）。8年で1回ずつ回る。themes は合う企画（どの空気にも2つ以上、そのうち need のないものが1つ以上）
  //   themes … 企画。1つの企画 ＝ 決まり（rules）だけ。前にあった世代・出来・話題性の効き目はなくした（D-088 (d3)）
  //     name 名前、big 大きい字、text 決まりの文、note どんな年か、oddsNote「この企画の年の出演交渉」がだれ・どの枠の数か
  //     who  企画の相手 { genres?, tiers?, label } か null（どれか1つに当てはまれば相手。Dopa.singers.themeFit が見るのはこれだけ）
  //     star 5月の出演交渉で★を付ける札（kind は booking.js の STARS の種類。T-734）と、その理由（text・lit は booking.reasons と同じ形。T-735）。eye があれば、5月の
  //          「今回の視点」の言葉をその分だけ替える（なければ booking.rounds の eye のまま）
  //          歌い出し勝負は T-739 で、いちばん安い札（cheap）→ いちばん当たりやすい札（sure）：安い札は数字も低く、★のままにすると見込みが平均 5.9 ポイント損だった（いま 2.8）
  //     need その年に出せる条件：相手が顔ぶれに need 人以上いる（0 ならいつでも出せる）
  //   hosts  … 司会。short は今年の方針の1行に出す短い名前。worth は「だいたい何ポイント分か」（おすすめ・sim の AI・ケチ進行の失うものの大きさ。
  //     画面に出さない。gens は 上乗せ × その世代の重みの合計、roll は期待値、close は PM の試しの数から）。anchor はケチ進行の「司会を局アナに替える」の先で、毎年かならず出る
  //   文の {…} は rules・need の数で埋める（plan.js の textOf。数を2か所に書かない）：{prob}・{value}・{times}・{atLeast} ははじめに出てくるその数、
  //     {pct} は確率を % にした数（odds なら、その札の当たりの確率を何倍かにしたあと）、{price} は代金の言い方（半額・○割引）、{miss} は外れで下がる数、{need} は相手の人数の下限
  //   決まり rules の種類（kind。効くところは plan.js の頭の注）：
  //     odds       出演交渉の札とスロット：who の歌手・rows の行・tiers の段（書いた条件の全部に当てはまる札）の、当たりの確率 × prob・上乗せ × value。prob 0 は当たりなし
  //     hits       出演交渉で atLeast 組以上当たると、番組全体に value（%ポイント）
  //     close      接戦ボーナス（show.close.per）× times
  //     stagePrice 演出の代金 × times
  //     rating     番組全体に value（%ポイント。世代の取りこぼしの係数の前）
  //     gens       その世代の数字に value（%ポイント。同じ）
  //     roll       本番の始めのくじ：prob で hit、外れで miss を番組全体に（世代の取りこぼしの係数の後。その年のくじは年の始めに決まっていて、本番に入るまで見せない）
  //   offer … 出し方：themes・hosts は出す数、fits は3つのうち空気に合う企画の数（どちらかをくじで）、cheapHost は「局アナのほかの1人」の出演料の上限（億円）、
  //     stream は乱数の流れの名前（本筋の乱数は引かない）
  //   bonus … 番組全体への上乗せ（%ポイント）：air 今年の空気に合う企画、repeat 去年と同じ企画。世代の取りこぼしの係数の後に足すので、札の数がそのまま効く。見本の +3・−2 ではなく弱い数から（D-088 (d1)）
  //   probMax … 決まりを入れたあとの当たりの確率の上限
  // 数は T-723 で決めた（企画書16.9。4000人と tools/sim.mjs --plans）：
  //   平成リバイバルの相手に 2010年代を足した（平成は2019年まで。2つの年代だけだと、上乗せを3倍にしても、ほかの企画より約0.6ポイント低いまま）
  //   大トリ一本勝負は 確率 ×2・上乗せ ×3 → ×2・×4（本命 95%・+4／対抗 80%・+10／大穴 30%・+32）。確率 ×3 だと本命と対抗がどちらも 95% になり、対抗がいつも得で賭けにならない
  //     （回525-1、PO。ほかの企画より平均で低いぶんは、平均の幅 G1 を 2.0 まで認める）。上乗せ ×5 は、本番の数字が上限（show.clamp）に届く年が出る
  //   歌い出し勝負に 上乗せ ×2 を足した（確率 ×2 だけだと、その年の3つの中でいちばんになる年が 14%）。全員が主役は +2 → +1.5（同じく 59% で、いちばんになりすぎた）
  //   空気 1 → 0.5（空気に合う企画と合わない企画の差が 1 ポイントを超え、「空気に合う札を選ぶだけ」に近かった）
  // =========================================================================
  const ENKA_KAYO = { genres: ['enka', 'kayo'], label: '演歌・歌謡曲' };
  const HEISEI = { genres: ['y90', 'y00', 'y10'], label: '90〜2010年代' };
  const ROOKIE = { tiers: ['rookie'], label: '初出場' };
  const plan = {
    airs: [
      { key: 'showa', label: '昭和レトロが大流行', text: '純喫茶に行列、歌謡曲のレコードが売れている', themes: ['tear', 'rivalry'] },
      { key: 'heisei', label: '平成ブームが止まらない', text: '厚底の靴と着メロが帰ってきた', themes: ['heisei', 'open'] },
      { key: 'oshi', label: '推し活の年', text: '10代・20代がテレビの前に戻ってきた', themes: ['next', 'open', 'all'] },
      { key: 'viral', label: '短い動画から大ヒットが続出', text: '無名の歌手が一晩で有名になる', themes: ['next', 'longshot'] },
      { key: 'family', label: '家族でテレビを見る年', text: '三世代で楽しめる番組が人気', themes: ['tear', 'all'] },
      { key: 'poor', label: 'どこも財布のひもが固い', text: '派手な番組は「もったいない」と言われがち', themes: ['longshot', 'all'] },
      { key: 'rich', label: '景気がいい年', text: 'スポンサーもお客も、派手なものを待っている', themes: ['finale', 'set'] },
      { key: 'music', label: '歌番組の当たり年', text: '各局の歌番組が軒並み好調', themes: ['finale', 'longshot', 'rivalry'] },
    ],
    themes: [
      {
        id: 'tear',
        name: '涙と感動の名曲',
        big: '演歌×{value}',
        text: '演歌・歌謡曲の歌手は、当たりの上乗せが{value}倍',
        note: '演歌・歌謡曲の歌手で勝負する年',
        oddsNote: '演歌・歌謡曲の歌手の数',
        who: ENKA_KAYO,
        need: 3,
        star: { kind: 'who', text: '企画に合う！', lit: ['genre', 'hit'] },
        rules: [{ kind: 'odds', who: ENKA_KAYO, value: 2 }],
      },
      {
        id: 'heisei',
        name: '平成リバイバル',
        big: '平成×{value}',
        text: '90〜2010年代の歌手は、当たりの上乗せが{value}倍',
        note: '90〜2010年代の歌手で勝負する年',
        oddsNote: '90〜2010年代の歌手の数',
        who: HEISEI,
        need: 3,
        star: { kind: 'who', text: '企画に合う！', lit: ['genre', 'hit'] },
        rules: [{ kind: 'odds', who: HEISEI, value: 2 }],
      },
      {
        id: 'next',
        name: '次世代ブレイク',
        big: '初出場{prob}倍',
        text: '初出場の歌手は、当たりの確率が{prob}倍',
        note: '初出場の歌手に賭ける年',
        oddsNote: '初出場の歌手の数',
        who: ROOKIE,
        need: 3,
        star: { kind: 'who', text: '企画に合う！', lit: ['rookie', 'hit'] },
        rules: [{ kind: 'odds', who: ROOKIE, prob: 2 }],
      },
      {
        id: 'finale',
        name: '大トリ一本勝負',
        big: '大トリ×{value}',
        text: '大トリは、当たりの確率が{prob}倍・上乗せが{value}倍。ほかの枠は当たりなし',
        note: '回すのは大トリの1回だけ',
        oddsNote: '大トリの数。ほかの枠は当たりなし',
        who: null,
        need: 0,
        star: { kind: 'bold', minProb: 0.5, text: '大勝負の切り札', lit: ['hit'] },
        rules: [
          { kind: 'odds', rows: ['ootori'], prob: 2, value: 4 },
          { kind: 'odds', rows: ['openers', 'midpoint', 'feature', 'tori'], prob: 0 },
        ],
      },
      {
        id: 'longshot',
        name: '大穴まつり',
        big: '大穴{pct}%',
        text: '当たれば大きい札は、確率が{prob}倍（{pct}%）。手堅い札は当たりなし',
        note: '手堅い札が使えない年',
        oddsNote: 'どの枠もこの数',
        who: null,
        need: 0,
        star: { kind: 'longshot', text: '大穴の年！', lit: ['hit'] },
        rules: [
          { kind: 'odds', tiers: ['longshot'], prob: 2 },
          { kind: 'odds', tiers: ['favorite'], prob: 0 },
        ],
      },
      {
        id: 'open',
        name: '歌い出し勝負',
        big: 'はじめ{prob}倍',
        text: 'はじめの2組は、当たりの確率が{prob}倍・上乗せが{value}倍',
        note: 'はじめの2組で大当たりをねらう年',
        oddsNote: 'はじめの2組の数',
        who: null,
        need: 0,
        star: { kind: 'sure', text: '8月まで堅く', lit: ['hit'], eye: { lead: '今年の企画は「{theme}」', title: '勝負は8月。ここは堅く', strong: '勝負は8月' } },
        rules: [{ kind: 'odds', rows: ['openers'], prob: 2, value: 2 }],
      },
      {
        id: 'all',
        name: '全員が主役',
        big: '{atLeast}組で+{value}',
        text: '{atLeast}組以上当たると、番組全体に +{value}',
        note: '当たりの数をそろえる年。当たりやすい札が光る',
        oddsNote: 'いつもの年と同じ数',
        who: null,
        need: 0,
        star: { kind: 'sure', text: '当たりやすい！', lit: ['hit'] },
        rules: [{ kind: 'hits', atLeast: 4, value: 1.5 }],
      },
      {
        id: 'rivalry',
        name: '朱銀ガチ対決',
        big: '接戦×{times}',
        text: '朱組と銀組の接戦の上乗せが{times}倍',
        note: '朱組と銀組の力をそろえると大きい年',
        oddsNote: 'いつもの年と同じ数',
        who: null,
        need: 0,
        star: { kind: 'steady', text: '接戦に強い', lit: ['rating'] },
        rules: [{ kind: 'close', times: 1.5 }],
      },
      {
        id: 'set',
        name: '豪華セット大作戦',
        big: '演出 {price}',
        text: '演出の代金が{price}',
        note: '歌手より演出にお金を使う年',
        oddsNote: 'いつもの年と同じ数',
        who: null,
        need: 0,
        star: { kind: 'stage', text: '演出が映える', lit: ['genre'] },
        rules: [{ kind: 'stagePrice', times: 0.5 }],
      },
    ],
    // 司会（名前は架空）。cost は出演料（億円）。払える司会がないときは、いちばん安い司会だけ選べる（T-104）
    hosts: [
      { id: 'big', name: '大物司会者 天野まさる', short: '天野まさる', cost: 2.0, anchor: false, text: '全体 +{value}', worth: 1.5, rules: [{ kind: 'rating', value: 1.5 }] },
      { id: 'actress', name: '女優 白石のぞみ', short: '白石のぞみ', cost: 1.4, anchor: false, text: '50代以上 +{value}', worth: 1.3, rules: [{ kind: 'gens', gens: ['g50', 'g60', 'g70'], value: 2.5 }] }, // T-729（H-079 (1)。D-091 (e4)）：1.4億円に見合う差を元アイドルと付ける（+2・worth 1.0 から）
      { id: 'idol', name: '元アイドル 月野', short: '月野', cost: 1.1, anchor: false, text: '10〜30代 +{value}', worth: 1.0, rules: [{ kind: 'gens', gens: ['g10', 'g20', 'g30'], value: 3 }] },
      { id: 'doku', name: '毒舌芸人 黒部', short: '黒部', cost: 1.0, anchor: false, text: '{pct}%で全体 +{hit}、外れで −{miss}', worth: 0.8, rules: [{ kind: 'roll', prob: 0.35, hit: 4, miss: -1 }] },
      { id: 'pop', name: '人気アナ 湊川ことり', short: '湊川ことり', cost: 0.8, anchor: false, text: '全体 +{value}', worth: 0.7, rules: [{ kind: 'rating', value: 0.7 }] },
      { id: 'twin', name: '双子の漫才師', short: '双子の漫才師', cost: 0.6, anchor: false, text: '接戦の上乗せ ×{times}', worth: 0.5, rules: [{ kind: 'close', times: 1.25 }] },
      { id: 'ana', name: '局アナ（若手）', short: '局アナ（若手）', cost: 0.2, anchor: true, text: '上乗せなし', worth: 0, rules: [] },
    ],
    offer: { themes: 3, hosts: 3, fits: [1, 2], cheapHost: 1.1, stream: 'plan' },
    bonus: { air: 0.5, repeat: -1 },
    probMax: 0.95,
    texts: { half: '半額', off: '{n}割引' }, // {price} の言い方
    // proceed が出せない理由（view の plan.blockers）
    blockers: {
      theme: '企画を選んでいない',
      host: '司会を選んでいない',
    },
    // 今年の方針の1行（企画書15.5・16.9。docs/api.md 12.10 の view の policy.line）。企画を決めたら theme（{big} は企画の大きい字）、決める前は none。
    // 司会は決めたあとだけ host（hosts の short）。目標はいつも target（view の target を rating.decimals の桁で）。部品を sep でつなぐ
    policyTexts: {
      theme: '企画：{theme}（{big}）',
      none: '企画はまだ決めていない',
      host: '司会：{host}',
      target: '目標 {target}%',
      sep: '｜',
    },
  };

  // =========================================================================
  // スポンサー営業（企画書2節「1年の流れ」：2社まで。予算が増えるかわりに縛りがつく。T-104、縛りは T-707）。
  // id・名前・業種・協賛は見本の SPONSORS（会社名は架空）。add は協賛（億円。予算の合計に入る）、industry は業種。
  // 縛り binds（企画書15.6・16.6・16.7「スポンサーの縛り」。docs/api.md 12.5。D-065・D-074 (b4)。式は src/engine/binds.js）。3種類：
  //   nominate  … 指名（推し）：「この歌手に声がけしろ」。歌手はスポンサー営業を開いたときに抽選で決まる（下の nominate・industryFit）。
  //               8月の出演交渉（はじめの2組）にだけ出る（企画書16.12。booking.rounds の nominee）
  //   castCount … 出演の要求：当てはまる出場者が value 組以上。genres はジャンル、tiers は格（両方あれば両方に当てはまる歌手）。label は文に出す呼び名、short は札の理由
  //               「約束の○○」に出す短い呼び名（{genre} はその歌手のジャンル。T-735）。
  //               その年の値は「いまの顔ぶれで当てはまる歌手の人数 − 1」まで下げ、0 以下になる年はその縛りを付けない（満たせない縛りを出さない）
  //   stageBan  … 演出の禁止：stage（config.stage.options の id）を選べない。破りようがない
  // 協賛が大きいほどきつい（企画書15.6。1社に1つか2つ）：s1（6億）＝出演の要求（指名は T-734・D-094 (f2) でやめた）、s2（4億）＝指名 ＋ 演出の禁止、
  // s4（3億）・s3（2億）＝出演の要求だけ、急ぎの代わりの s5 は縛りなし。どの社に何を付けるか・値はどれも仮（T-708 で決める）。
  // 出演の要求の s3・s4 は、T-706 までの条件（初出場を2組以上・演歌・歌謡曲を3組以上）と同じ。s1 は前の条件「10代〜20代の視聴率」の代わりに、
  // 若い世代に届くジャンルの出場にした。結果を見てから判定する条件（世代の視聴率・平均視聴率）と、翌年の予算を減らす割合は T-707 でなくした（企画書15.6）
  // spare：不祥事のときの代わりのスポンサー（searchSponsor。T-106）。スポンサー営業の画面には出さない。
  // T-121（調整2。D-033）：s1 の協賛を 3 → 6億円に上げた。不祥事で撤退するのは協賛のいちばん大きいスポンサーなので、不祥事の年を減らしても、
  // 起きた年に撤退の穴が大きく、ケチ進行になりやすい（I6）。s4 も 4 に上げる案は、予算の合計が増えて演出を全部買える年（I7）が増えるわりに
  // 撤退の穴が大きくならないので採らなかった（policy ごと 1000人で I6 10.3%。s1 6・s4 3 なら 13.0%）
  // =========================================================================
  const sponsor = {
    max: 2, // 企画書2節「2社まで」
    options: [
      // add は T-121 で 3 → 6
      {
        id: 's1',
        name: 'ミナト飲料',
        industry: '飲料',
        add: 6,
        spare: false,
        binds: [{ key: 'castCount', genres: ['y10', 'y20', 'now'], label: '2010年代からのJ-POP', short: 'J-POP', value: 3 }], // T-739 で 2 → 3（おまかせのあとに10代などの世代の穴が残る1年目が 10.5% → 8.9%。800人）
      },
      { id: 's2', name: 'ひかり自動車', industry: '自動車', add: 4, spare: false, binds: [{ key: 'nominate' }, { key: 'stageBan', stage: 'fire' }] },
      { id: 's3', name: 'あさなぎ化粧品', industry: '化粧品', add: 2, spare: false, binds: [{ key: 'castCount', tiers: ['rookie'], label: '初出場', short: '初出場', value: 2 }] },
      { id: 's4', name: 'こがね食品', industry: '食品', add: 3, spare: false, binds: [{ key: 'castCount', genres: ['enka', 'kayo'], label: '演歌・歌謡曲', short: '{genre}', value: 3 }] },
      { id: 's5', name: 'しおさい保険', industry: '保険', add: 1, spare: true, binds: [] }, // 仮（見本の 2 を T-113 で 1 に。急ぎの代わりは撤退の穴を埋めきれない。I6）
    ],
    // 業種に合いそうな歌手（企画書15.6「そのスポンサーの業種に合いそうな歌手から抽選」。指名の歌手のもと）。キーは options の industry。
    // genres のジャンルか tiers の格の、どちらかに当てはまる歌手。1人もいなければ顔ぶれの全員から選ぶ。仮（T-708 で決める）
    industryFit: {
      // 若者にも親の世代にも顔が知られた、いまの売れっ子（2000年代・2010年代）か、茶の間の大御所。y20・now を入れない理由（T-707 回446-1）：空けがちな10代を1組で
      // 埋めるので、指名を入れた年のほうが番組が強くなる（企画書15.6「使うと損もある」とずれる）。T-708：春の候補が1枠3人になって（T-716）、balanced の損が
      // −2.6pt と大きすぎたので、どの枠でも強い大御所を混ぜた。見込みの差（s4 と契約した1年目と、指名だけを外した同じ年の比べ。balanced／おすすめのまま）：
      // テーマが平成の年 −1.82／−0.74（シード1200個）、涙と感動の年 −0.84／−0.08（700個）
      飲料: { genres: ['y00', 'y10'], tiers: ['veteran'] },
      // 車を買う世代の青春の曲と、免許を取ったばかりの若者の曲。T-708：y90・y00 → y90・y00・y20（下の place と合わせて。見込みの差は同じ比べで1000個ずつ：
      // 平成の年 ＋0.23／−0.23 → −0.45／＋0.15、涙と感動の年 ＋0.70（テストの150個）→ −0.42／＋0.23）。枠を問わない指名は、選べる歌手が1人増えるのと同じなので、
      // 弱い枠（はじめの2組）に入れても、おすすめのままだと損はほぼ 0（誤差は ±0.2）
      自動車: { genres: ['y90', 'y00', 'y20'], tiers: [] },
      化粧品: { genres: ['y20', 'now'], tiers: ['rookie'] }, // これから売れる顔
      食品: { genres: ['enka', 'kayo'], tiers: ['veteran'] }, // 茶の間の顔
      保険: { genres: ['kayo', 'y90'], tiers: ['veteran'] }, // 長く続いている安心感
    },
    // 指名の歌手の抽選（企画書15.6「ギャラが高め、または安定度が低めの人に寄せる＝使うと損もある」）。
    //   重み ＝ ギャラの相場（億円）× weights.fee ＋（100 − 安定度）× weights.instability
    //   相場は 0.2〜1.5億円、安定度は 10〜95 なので、0.02 で2つがほぼ同じ強さになる。仮（T-708 で決める）
    //   stream：別の乱数の流れの名前（show.rivalYear の stream と同じ形。数値ではない）。本筋の乱数は引かない
    nominate: {
      stream: 'nominate',
      weights: { fee: 1, instability: 0.02 },
    },
    // 縛りの文（view の sponsor.options[].binds[].text など）。{name} は指名の歌手、{label}・{value} は出演の要求、{stage} は演出の名前。
    // banReason は禁止の演出が選べない理由（{name} はスポンサー）。off は、指名の歌手がプレイヤーのせいでなく来なくなったとき（企画書15.6・16.7）に、
    // その約束を判定しないことの短い文（view の policy.binds[].offText。キーは binds.awayOf の戻り）
    bindTexts: {
      nominate: '{name}に声がけ',
      castCount: '{label}を{value}組以上',
      stageBan: '{stage}は使わない',
      none: 'なし',
      sep: '・',
      banReason: '{name}との約束で使えない',
      off: { dropout: '降板したので、この約束は問われない', suspended: '活動自粛になったので、この約束は問われない', retired: 'ほかの場で引退するので、この約束は問われない' },
    },
    // その縛りが効く画面（phase のキー。view の policy.binds[].screens。docs/api.md 12.5）
    bindScreens: {
      nominate: ['booking', 'offer'],
      castCount: ['offer', 'announce'],
      stageBan: ['stage'],
    },
  };

  // =========================================================================
  // 演出の発注（企画書2節「1年の流れ」：豪華なセット、オーケストラ、花火、ドローンなど。残りの予算で買えるものだけ選べる。
  // 企画書4節「演出はジャンルや時間帯ごとに効く（オーケストラは演歌・歌謡曲、花火は大トリ、など）」。T-104）。
  // id・名前・数値は見本の STAGE_OPTS。cost は代金（億円。使ったお金に入る）、effectText は画面に出す効き目の文（view の stage.options[].effect）。
  // effect は T-108 が使う数値：target が 'all'（全体）・'genres'（genres のジャンルの歌手が歌う時間）・'ootori'（大トリの時間）、
  // value はその数字に足す視聴率（%ポイント）。数値はすべて仮（M1 で決める）
  // T-121（調整2。D-025 の I7）：代金を見本の値の約1.6倍に上げた（効き目はそのまま）。協賛（s1）を上げたぶん予算が多い年の残りが増え、
  // 演出を全部買える残りがある年（I7）が約4割に寄ったため（I7 は演出の代金の合計 7.2億円以上の残りがある年。前は 4.5億円）
  // =========================================================================
  const stage = {
    options: [
      { id: 'led', name: '豪華なLEDセット', cost: 2.4, effectText: '全体の視聴率 ＋1.5', effect: { target: 'all', genres: null, value: 1.5 } }, // 仮（見本の値 1.5 を T-121 で 2.4 に）
      { id: 'orch', name: 'フルオーケストラ', cost: 1.9, effectText: '演歌・歌謡曲の数字 ＋2', effect: { target: 'genres', genres: ['enka', 'kayo'], value: 2 } }, // 仮（見本の値 1.2 を T-121 で 1.9 に）
      { id: 'fire', name: '年越しの花火', cost: 1.6, effectText: '大トリの数字 ＋3', effect: { target: 'ootori', genres: null, value: 3 } }, // 仮（見本の値 1.0 を T-121 で 1.6 に）
      { id: 'drone', name: 'ドローンの演出', cost: 1.3, effectText: '若い歌手の数字 ＋1.2', effect: { target: 'genres', genres: ['y20', 'now'], value: 1.2 } }, // 仮（見本の値 0.8 を T-121 で 1.3 に。「若い歌手」を J-POP 2020年代・今年とした）
    ],
  };

  // =========================================================================
  // 声がけ会議（企画書16.2・16.3・16.7。docs/api.md 12.2。D-073〜D-075。T-703）。式は src/engine/booking.js、曲順の位置は show.js の slotIndex。
  // slots は曲順の前からの並び（どの企画でも6つ）。label は画面に出す名前、short は札の字。
  // 声がけの額（年の初めの相場 base は歌手の相場 fee）：
  //   声がけ料 deposit ＝ base × depositRate（声がけ会議の確定で払う）
  //   残り     rest    ＝ base × totalRate − deposit（確定のときに取り分け、出場歌手の発表で払う）。どちらも money.decimals の桁で丸める
  //   持ち味「引く手あまた」の歌手は、depositRate と totalRate の両方に singer.traits の effect.bookingRate を掛ける（D-074 (b15)）
  // イベント枠の効き目（feature。企画書16.2・16.12「今年の流行りに合う歌手に付く」。D-074 (b2)・D-094 (f4)）：曲順のイベント枠の位置
  //   （show.slotIndex の featureSlot）で歌う歌手が今年の流行りに合う（Dopa.season.fitsTrend）とき、声がけしていなくても効く。式は show.js の gradeProbs・stageFor：
  //   grade  出来：失敗〜名演の確率を、それぞれこの割合だけ1つ上の出来へ寄せる（持ち味 closer の value と同じ形。持ち味に重ねて効く）
  //   rating 視聴率：その歌手の時間の数字に足す（%ポイント。演出の stage.options の effect.value と同じ物差し）
  //   T-708 で grade 0.15 → 0.1、rating 1.0 → 0.5（I4 を下げる向き）。理由：grade は「大トリの貫禄」（closer 0.15）より少し弱く、rating はお金のかからない
  //   効き目なので、いちばん弱い演出（drone ＋1.2）と本命の当たり（＋1）より弱く。位置と歌手がかみ合った得は残る
  // 出演交渉の候補（企画書16.8・16.12。D-086・D-087・D-093。docs/api.md 12.12。式は booking.js の candidates）：
  //   rows … 行の全部。slots がその行で決まる枠（slots のキー）で、選べる数 ＝ 枠の数。note は行の見出しの補足
  //   cards … 1行の札の上限（「各枠で3人まで」）
  //   tiers … 札の段（行の中の人気の高い順）。prob は当たりの確率、value は当たりの上乗せ（%ポイント）、symbol はそのときのリールの目。どちらも仮（T-708 で決める）
  //   rounds … 出演交渉の3回（企画書16.12。docs/api.md 12.12。T-734。並びは日付の順。key は予定のイベントのキー）：month・label は回の見出し、rows はその回で決める行
  //     （候補の1枚目を入れる順）。nominee … スポンサーの推しを出す回　season … その回の効き目（season.js の決まりの種類。なければ企画の決まりだけ）
  //   spin … スロットの目の種類（reels の決め方は booking.js の spinOf）と、外れたときにリーチ（はじめの2つがその段の目でそろう）になる割合（仮。見本 docs/mock/singer-pick.html の値）
  //   labels … ひと言の札。並びが優先順で、当てはまるものを labelMax 個まで。text は「くわしく」の説明。
  //     offerText は秋の打診の札だけの説明（なければ text のまま）。急上昇の予感は、出演交渉のあと年末まで起きる（calendar.js の rollAmbient）ので、秋は
  //     「先に決めておけば」を言わない（値上がりの得は、春の声がけの得。T-708）
  //     when は書いてある条件のどれか1つに当てはまれば付く：traits 持ち味、buzz 勢いがこれ以上、gens いちばん届く世代、tiers 格、themeFit 今年の企画に合う、
  //     stability 安定度がこれ以上。持ち味8つがどれかの札に入るので、どの歌手にも1つ以上付く。数は仮
  //     急上昇の予感（surge）の条件は、急上昇の相手の重み（momentumKinds の surge.likely）も見る
  // おすすめ（開いたときに選ばれている声がけ。企画書16.2 の最後の行・15.3・16.12）は booking.js の recommend
  // slots の note：枠の意味の一言（企画書16.2「枠ごとの意味」。D-078 (4)。view の booking.slots[].note。T-704 で画面の定数から移した）
  // 約束を破ると（企画書16.3・16.7。docs/api.md 12.3。T-704。式は booking.js。値はどれも仮＝T-708 で決める）：
  //   動かす（move）：曲順の確定で、声がけした歌手が自分の枠の位置（show.slotIndex）にいなければ、その歌手ごとに
  //     調整費 ＝ fixed ＋ rest × restRate（億円。money.decimals で丸める。rest は約束の残り＝企画書16.3「残りの払いが値上がりする」）と、機嫌 −1。
  //     機嫌が負の歌手は、本番で 伝説の名演〜ふつう の確率を、それぞれ moodGrade × |機嫌| の割合だけ1つ下の出来へ寄せる（持ち味 clutch の逆の形。show.js の shiftDown）
  //     fixed 0.3・restRate 0.5 の理由：残りは1組 0.2〜0.8億円なので、1組 0.4〜0.7億円＝出演料1組ぶんほど。いちばん安い演出（1.3億円）の3分の1〜半分で、払えるが痛い
  //     moodGrade 0.2 の理由：イベント枠の寄せ（feature.grade 0.1）で得た分より、機嫌の下がりのほうが大きい
  //   外す（release）：打診の画面で取り消すと、違約金 ＝ rest × rate（企画書16.3「残りの払いの一部」）。声がけ料は戻らない。残りは払わない。
  //     翌年だけ：声がけで選べない・打診で断られる確率に ＋ refusal（理由の行 offer.texts.grudge）
  //     rate 0.5 の理由：声がけ料（相場の3割）と合わせて相場の約6割を、出てもらわずに払う。refusal 0.25 は「不仲」の相手がいるときと同じ大きさ
  // =========================================================================
  const booking = {
    slots: [
      { key: 'opener1', label: 'はじめの1組目', short: '1組目', note: '番組の入り。視聴率の立ち上がり' },
      { key: 'opener2', label: 'はじめの2組目', short: '2組目', note: '番組の入り。視聴率の立ち上がり' },
      { key: 'midpoint', label: '中締め', short: '中締め', note: '前半の山' },
      { key: 'feature', label: 'イベント枠', short: 'イベント', note: '番組の見せ場。★今年の流行りに合う歌手だと効き目が大きい' },
      { key: 'tori', label: 'トリ', short: 'トリ', note: 'いちばん見られる2組の1組目' },
      { key: 'ootori', label: '大トリ', short: '大トリ', note: '最後の1組。いちばん見られる2組' },
    ],
    featureSlot: 'feature', // 番組の見せ場の枠（slots のキー）
    // 企画書16.8「はじめの2組（3人から2人）・中締め・イベント枠・トリ・大トリ（3人から1人）」（上の注。T-716）
    rows: [
      { key: 'openers', label: 'はじめの2組', note: '3組から2組', slots: ['opener1', 'opener2'] },
      { key: 'midpoint', label: '中締め', note: '前半の山', slots: ['midpoint'] },
      { key: 'feature', label: 'イベント枠', note: '番組の見せ場', slots: ['feature'] },
      { key: 'tori', label: 'トリ', note: '最後から2組目', slots: ['tori'] },
      { key: 'ootori', label: '大トリ', note: 'いちばん見られる', slots: ['ootori'] },
    ],
    cards: 3, // 企画書16.8「1枠3人まで」
    // 企画書16.8「仮の値：本命 70%・+1、対抗 40%・+2.5、大穴 15%・+8」。仮（T-708 で決める）
    tiers: [
      { key: 'favorite', label: '本命', prob: 0.7, value: 1, symbol: 'note' },
      { key: 'rival', label: '対抗', prob: 0.4, value: 2.5, symbol: 'star' },
      { key: 'longshot', label: '大穴', prob: 0.15, value: 8, symbol: 'seven' },
    ],
    rounds: [
      {
        key: 'booking',
        month: '5月',
        label: 'トリ・中締め',
        rows: ['ootori', 'tori', 'midpoint'],
        eye: { key: 'theme', lead: '今年の企画は', title: '{theme}', strong: '{theme}', text: '{rule}' },
      },
      {
        key: 'summer',
        month: '8月',
        label: '歌い出し',
        rows: ['openers'],
        nominee: true,
        season: 'fest',
        eye: { key: 'summer', lead: '夏フェスの結果が出た。1位は当たりやすさ{times}倍', title: '熱いうちに歌い出しを決めよう', strong: '熱いうちに', text: '{pact}', pact: '{sponsor}の推しを外すと、協賛が{add}億円減る' },
      },
      {
        key: 'trend',
        month: '9月',
        label: 'イベント枠',
        rows: ['feature'],
        season: 'trend',
        eye: { key: 'trend', lead: '今年の流行りは', title: '{trend}', strong: '{trend}', text: '{who}歌手は、当たりの上乗せが{times}倍', genres: '「{list}」の', gens: '{list}代に強い' },
      },
    ],
    // 4つ目の回（10月の打診。企画書16.12。T-735）。{n} は残りの組数、{gens} はまだ届いていない世代（足りない順に gensMax 個まで）。all は全世代に届いているとき（D-095 (1)）、
    // none は足りない世代に届く人がどの札にもいないとき、full は全部の組が決まったとき
    autumn: {
      key: 'offer',
      month: '10月',
      label: '残り{n}組',
      gensMax: 3,
      eye: { key: 'gens', lead: '大晦日まであと少し。まだ見てくれそうにないのは', title: '{gens}代に届く人', strong: '{gens}代', text: '{pledge}' },
      pledge: { text: '約束：あと {list}', item: '{name} {n}組', sep: '、' }, // スポンサーとの約束（出演の要求）がまだ足りないとき（D-096 (2)）
      all: { lead: '大晦日まであと少し', title: '全世代に届く！ あとは数字で', strong: '全世代に届く！' },
      none: { lead: '{gens}代に届く人は、もう残っていない', title: 'あとは数字で選ぼう', strong: '数字で' },
      full: { lead: '大晦日まであと少し', title: '出場者がそろった！', strong: 'そろった！' },
    },
    // 札の行の並び（view の items。docs/api.md 12.12）：fest は8月だけ、pact は推しの札がある8月だけ、hit は出演交渉、reply は打診だけ。光らせる項目（理由の lit）には、
    // このほかに rookie（顔の隅の「初出場」の印。行ではないので、ここにはない。D-095 (2)）がある
    items: ['fest', 'pact', 'genre', 'gens', 'cost', 'rating', 'hit', 'reply'],
    reasons: [
      // ★（今回の視点に合う札。金色）。5月の企画に合う札の text・lit は plan.themes の star
      { key: 'theme', star: true, mark: '企画向き', base: '企画' },
      { key: 'fest', star: true, text: 'フェスで1位！', lit: ['fest', 'hit'] },
      { key: 'pact', star: true, text: 'スポンサー推し', lit: ['pact'] },
      { key: 'trend', star: true, text: '流行りど真ん中', lit: ['hit'], mark: '流行り', base: '流行' },
      { key: 'gens', star: true, text: '{gens}代に届く', lit: ['gens'], mark: '{gen}代向き', gensMax: 2, rowMax: 2 },
      { key: 'best', star: true, text: '数字はいちばん', more: '数字が高い', lit: ['rating'] }, // 全世代に届いている（か、届く人がもういない）年の10月（D-095 (1)）
      // ほかの理由（うすい青）。約束に要る人も、今回の視点ではないのでこちら（D-096 (1)）。afford は10月のおすすめで、★の人だと残りを超える行だけ（D-098 (2)）
      { key: 'afford', text: '残りで払える', lit: ['cost'] },
      { key: 'needed', text: '約束に要る人', lit: ['genre'] },
      { key: 'surged', text: 'いま急上昇', lit: ['rating'] },
      { key: 'demand', text: '約束の{short}', lit: ['genre'], max: 1 },
      { key: 'hint', text: '最後の舞台かも', lit: ['rating'] },
      { key: 'retiring', text: '最後の舞台', lit: ['rating'] },
      { key: 'fit', text: '企画に合う', lit: ['hit'] },
      { key: 'top', text: '数字はいちばん', lit: ['rating'] },
      { key: 'big', text: '当たれば大きい', lit: ['hit'] },
      { key: 'broad', text: '幅広い世代に', lit: ['gens'], min: 4 },
      { key: 'edge', text: '{gen}代に強い', lit: ['gens'], gens: ['g10', 'g70'] },
      { key: 'cheap', text: 'いちばん安い', lit: ['cost'] },
      { key: 'easy', text: '受けてくれそう', lit: ['reply'], min: 0.8 },
      { key: 'sure', text: '当たりやすい', lit: ['hit'], min: 0.7 },
      { key: 'solid', text: '手堅い数字', lit: ['rating'] },
      { key: 'strong', text: '{gen}代に強い', lit: ['gens'] },
    ],
    // 同じ行に同じ文の★が並ぶとき、2枚目からの文（1枚目は予想のいちばん高い人）。上から、先の人に勝っている最初のもの。{mark}・{base} は reasons の mark・base、gen は
    // いちばん届く世代（ほかに勝っている所がないとき）
    twins: [
      { key: 'cheap', text: '{mark}で安い', lit: 'cost' },
      { key: 'sure', text: '{mark}で堅い', lit: 'hit' },
      { key: 'big', text: '{mark}の一発', lit: 'hit' },
      { key: 'more', text: '{base}＋大当たり', lit: 'hit' },
      { key: 'reply', text: '{mark}で快諾', lit: 'reply' },
      { key: 'gen', text: '{base}＋{gen}代', lit: 'gens' },
    ],
    recheck: 5, // 見込みのいちばん高い選び方（おすすめ・sim の balanced）を決めるとき、軽い点（予想 ＋ 上乗せの期待値の合計）の上から何組の見込みを数えるか。5月は27組あり、全部だと 0.2秒かかる
    reasonMax: 2, // 同じ画面に同じ理由（★のほか）が並ぶ枚数の上限（理由に max があればその数）
    spin: { symbols: ['note', 'star', 'seven', 'heart'], reachRate: 0.45 }, // 仮（上の注）
    labelMax: 2, // 企画書16.8「ひと言の札（2つまで）」
    labels: [
      { key: 'scandal', label: 'お騒がせ', text: '話題は大きいが、活動自粛で来られなくなることもある', when: { traits: ['scandal'] } },
      { key: 'surge', label: '急上昇の予感', text: '年の途中で急上昇しやすい。先に決めておけば値上がりしない', offerText: '年末までに、急に人気が出ることがある。ほかの歌手より起きやすい', when: { traits: ['soughtAfter'], buzz: 60 } },
      { key: 'swing', label: '化けるかも', text: '本番の出来が大きく上に振れることがある', when: { traits: ['clutch', 'erratic'] } },
      { key: 'young', label: '若者に人気', text: '10代・20代によく届く', when: { traits: ['youth'], gens: ['g10', 'g20'] } },
      { key: 'everyone', label: '全世代に人気', text: 'どの世代にも少しずつ届く', when: { traits: ['broad'] } },
      { key: 'veteran', label: '重鎮', text: '出場を重ねた大御所か、大トリの貫禄がある歌手', when: { traits: ['closer'], tiers: ['veteran'] } },
      { key: 'theme', label: '企画に合う', text: '今年の企画に合う', when: { themeFit: true } },
      { key: 'steady', label: '安定感', text: '安定度が高く、降板しにくい', when: { traits: ['thrifty'], stability: 70 } },
    ],
    depositRate: 0.3, // 企画書16.3「3割ほど」。動かさない（D-075）
    totalRate: 0.9, // 企画書16.7「声がけの得」：声がけの合計 ÷ 年の初めの相場。仮（T-708 で決める）
    feature: { grade: 0.1, rating: 0.5 }, // イベント枠の効き目（上の注）。T-708 で { 0.15, 1.0 } から
    move: { fixed: 0.3, restRate: 0.5, moodGrade: 0.2 }, // 枠を動かしたとき（上の注）。仮（T-708 で決める）
    release: { rate: 0.5, refusal: 0.25 }, // 声がけを外したとき（上の注）。仮（T-708 で決める）
  };

  // =========================================================================
  // 夏フェスと流行り（企画書16.12。docs/api.md 12.12。D-093・D-094。T-734）。式は src/engine/season.js。どちらも別の乱数の流れ stream で決める（本筋を引かない）
  //   fest  … 8月の候補3人の順位（1位から。勢いを重みに引く）。crowd は順位ごとの動員の幅（万人。1位から）、prob は1位の当たりの確率を何倍にするか
  //   trend … 今年の流行り。value は合う歌手の当たりの上乗せを何倍にするか。kinds の who が合う歌手（genres の曲か、gens のどれかの世代に強く届く。札に見えている項目だけで
  //     決める）、lit は合った項目（'genre'・'gens'）、{…} のない text は履歴と画面の一言
  //   texts … 履歴の主な話の行（fest の {list} は rank を sep でつないだもの）
  // 倍率の2は企画書16.12の数。動員・種類は仮
  // =========================================================================
  const season = {
    stream: 'season',
    fest: { crowd: [[4.0, 6.5], [2.2, 3.8], [0.9, 2.0]], prob: 2 },
    trend: {
      value: 2,
      kinds: [
        { key: 'dance', title: '踊れる新曲', text: '街じゅうが、新しい曲の振り付けをまねしている', who: { genres: ['y20', 'now'] }, lit: 'genre' },
        { key: 'stream', title: '通学路のプレイリスト', text: '2010年代からの曲が、イヤホンの中で鳴りっぱなし', who: { genres: ['y10', 'y20'] }, lit: 'genre' },
        { key: 'karaoke', title: 'カラオケの盛り上げ曲', text: '2000年代・2010年代の曲で、部屋じゅうが大合唱', who: { genres: ['y00', 'y10'] }, lit: 'genre' },
        { key: 'cd', title: '8センチのCD', text: '90年代・2000年代の曲を、棚から引っぱり出す人が続出', who: { genres: ['y90', 'y00'] }, lit: 'genre' },
        { key: 'hum', title: '口ずさめる歌', text: '歌謡曲と90年代の曲が、商店街でもお風呂でも聞こえる', who: { genres: ['kayo', 'y90'] }, lit: 'genre' },
        { key: 'cafe', title: '純喫茶のレコード', text: '演歌と歌謡曲のレコードに、若い人まで聞き入っている', who: { genres: ['enka', 'kayo'] }, lit: 'genre' },
        { key: 'clip', title: '放課後のまねっこ動画', text: '10代・20代に強い歌手のまねが、つぎつぎ出てくる', who: { gens: ['g10', 'g20'] }, lit: 'gens' },
        { key: 'hometown', title: 'ふるさとの大合唱', text: '60代・70代に強い歌手の歌が、各地の集まりで歌われている', who: { gens: ['g60', 'g70'] }, lit: 'gens' },
      ],
    },
    texts: { fest: '夏フェスの結果：{list}', rank: '{rank}位 {name}（{crowd}万人）', sep: '、', trend: '今年の流行りは「{title}」。{text}' },
  };

  // =========================================================================
  // おすすめ（企画書15.3「各イベントに既定の選択を置く：企画会議・スポンサー営業・演出の発注・曲順は、開いたときに『おすすめ』が
  // 選ばれた状態にし、主ボタン1回で進める（選び直しは自由）」。docs/api.md 11.3 (r1)(r1')。T-606。PO の判断 (2)：sim の balanced の AI と
  // 同じにしない簡単な決まり。config.sim と src/engine/sim.js は読まない。出演交渉も、balanced は★を見ずに見込みで選ぶ。T-735）。決まりの式は money.js の recommend*（企画会議・スポンサー・演出）。
  // どれも本筋の乱数（state.rng）を引かず、残りの予算で払える（おすすめだけで cut に入らない）。
  // T-708 で作り直した（主ボタンだけで進める人の5年続投が 1.9% だったため。PO の目標 20〜35%）。
  //   企画：今年の空気に合う企画（docs/api.md 12.10。T-721）。2つあれば、去年と同じでないほう → 合う相手の多いほう（相手のいない企画は 0 人）→ 並びの前
  //   司会：残りの予算 × host.share 以下の出演料の司会のうち、worth（だいたい何ポイント分か）がいちばん大きい司会（同じなら安い司会）。
  //         当たり外れのある司会（rules の roll）はおすすめにしない（賭けは自分で選ぶもの）
  //         1人もいなければ、いちばん安い司会（plan.hosts の cost の最小）
  //   スポンサー：協賛（add）の大きい順に sponsor.max 社。ただし、人気の低い歌手（人気の順位が、顔ぶれの人数 × weakFrom より後ろ）を指名する会社は、
  //               協賛を weakCost（億円）だけ少なく見る（後回しになる。急ぎの代わり spare は出さない）。どの会社の縛りも春の候補で果たせる（booking.candidates の
  //               K4）ので、縛りで会社を外すことはない。スポンサーは予算を増やすので、いつも払える
  //               （いまの協賛で選ばれるのは s1＋s2 か s1＋s4。弱い指名の s2 はいちばん後）
  //   演出：代金の安い順に、合計が 残り × stage.share 以下に収まるあいだ足す（同じ代金なら stage.options の並びで前）
  // share・weakFrom・weakCost の値は仮。reason は view の recommended.reason に出す一言（{…} の差し込みはない）
  // =========================================================================
  const recommend = {
    // 開いたときに、おすすめを選んだ状態で始める phase（企画書15.3 の「企画会議・スポンサー営業・演出の発注」。11.3 (r1')。
    // 曲順と組み分けは T-605 までと同じくエンジンが最初の並びを作る）。
    // tests/helpers/engine.js の m5Values（M5 の値のエンジン）は空にして、T-605 までの「何も選んでいない」開き方に戻す
    // T-703：声がけ（企画書16.2 の最後の行「開いたときにおすすめの声がけが選ばれた状態にし、主ボタン1回で進める」・16.8）。決まりは config.booking の頭の注
    preselect: ['plan', 'sponsor', 'booking', 'stage'],
    host: { share: 0.35 }, // 仮。予算 2〜6億円で、2・3億円は局アナ、4・5億円は人気アナ、6億円は大物（balanced の AI は 3億円から大物）
    sponsor: { weakFrom: 0.5, weakCost: 3.5 }, // 仮（T-708）。顔ぶれの下半分を指名する会社は、3.5億円少なく見る
    stage: { share: 1 }, // 仮。T-708 で 0.5 → 0.9（主ボタンだけの人の5年続投は 0.5 で 8.5%、0.9 で 26.8%。1000人）。T-730 で 0.9 → 1（目標 34.0 で、0.9 は 21.2%、1 は 24.4%。1000人）。おすすめのまま進める人は急な話も代役も使わないので、備えは残さない
    texts: {
      plan: '今年の空気に合う企画と、予算の3分の1ほどで呼べる司会',
      planCheap: '今年の空気に合う企画と、安い司会（予算が少ない）',
      sponsor: '協賛の大きい2社。人気の低い歌手を推す会社は後回し',
      stage: '残りで買えるだけ、安い演出から',
      stageNone: '残りが少ないので、演出は見送る',
    },
  };

  // =========================================================================
  // 目標に届く見込み（企画書16.10「根拠を見て選べる出演交渉」。docs/api.md 12.11。D-090・D-091。T-729）。式は src/engine/forecast.js の頭の注。
  // 視聴率・取りこぼし・当たり・断られる確率の数はここに置かない（show・booking・offer の値を、それぞれのファイルの関数を通して使う）。値はどれも仮（T-730 で、
  // tools/sim.mjs --forecast の表＝出した見込みと実際に届いた割合に合わせる）
  //   samples … 秋（空いた枠の打診）を、別の乱数の流れ stream で何回試すか（draws で割り切れる数）。T-735 で 12 → 8（見込みを数える組が、おすすめと sim で増えたため。--forecast の表は ±10 の中のまま）
  //   draws   … 5月・8月に、このあとの夏フェスと流行りを何とおり引くか（samples をこの数で分け合う）
  //   drop    … 打診のあと、大晦日までに1組が来なくなる割合（降板・活動自粛。代役は立てない。主ボタンだけの人の実測 約30%）
  //   gap     … 接戦ボーナスを見込むときの、組の得点差（主ボタンだけの人の実測：接戦ボーナスの平均がこの得点差のときと同じ。T-729）
  //   sd・lift … 1年の残りのばらつきと、本番との平均のずれ（%ポイント）。急な話・急上昇・引退宣言・ニュース・出来のゆれを含む
  //     T-730（目標 34.0・予算会議の重み・演出の share 1 で合わせた）：lift 0 → −0.2（0 だと秋の 10%台が −10.9、くじの 30%台が −12.1 と高く出すぎ、−0.5 だと 40%台が ＋14 と低く出すぎる）
  //     T-739：sd 1.9 → 1.5・lift −0.2 → ＋0.2（600人ずつ、おすすめとくじの2通り。1.9 だと見込みがまん中に寄り、10%台は高く・40〜50%台は低く出て、最大 13.4 ずれた。いまの値で、100件以上の区切りは最大 6.6）
  //   chance  … 見込み（%）の下限と上限（0% と 100% は言いきれないので出さない）
  //   some    … 札の世代の升の「少し届く」の下限（「強く届く」は show.fatigue.strongAt）　half … 上の板の世代の升の △ の下限（足りている線に対する割合）
  // =========================================================================
  const forecast = {
    samples: 8,
    draws: 4,
    stream: 'forecast', // 別の乱数の流れの名前（数値ではない）
    drop: 0.3,
    gap: 4.4,
    sd: 1.5,
    lift: 0.2,
    chance: [1, 99],
    some: 0.3,
    half: 0.55,
  };

  // =========================================================================
  // 知らせだけの画面（企画書15.3「知らせだけの画面（『OK』『次へ』しか押せないもの）を止まる画面にしない」。docs/api.md 11.3 (r2)(r3)。
  // T-606。PO の判断 (4)(12)）。view の notice（{ only: true, holdSec } か null）を出す phase と、その phase のどの時か（when）。
  // when の意味と、1年の秒数（I5。yearSeconds が timing.noticeHold × 回数を足す）での数え方は uta.js の NOTICE_WHEN：
  //   spun  … スロットを回したあと（budget の meeting.spun、booking の stage 'spun'）。回数は counts.spins の同じ phase の数（booking は
  //           回した回の数。1年に最大3）
  //   boom  … スポンサーのニュースが好調（news.kind が boom）。回数は今年の好調（happened.boom）の 0 か 1
  //   full  … 打診で出場者がそろったあと（T-619。11.3 (r3) (a)）。回数は今年の打診（done の offer。いま開いていてそろっていれば）の 0 か 1。
  //           出演の要求が足りないままそろっても止めない（T-707。D-074 (b4)：縛りの判定は発表の確定）
  //   done  … 本番で全員が歌ったあと（T-619。11.3 (r3) (b)。view の show.done）。回数は今年の本番で全員が歌ったかの 0 か 1
  //   recovered … ケチ進行で残りが0以上に戻ったあと（T-619。11.3 (r3) (c)）。回数は今年ケチ進行に入った回数（cutTimes）のうち、
  //           0以上に戻ったもの（いまのケチ進行が0を割っていれば、その1回を除く）
  // どの when でも、actions が [proceed] だけのときに限る（選択が要る画面は止める）
  // =========================================================================
  const notice = {
    phases: [
      { phase: 'budget', when: 'spun' }, // 予算会議の回したあと（PO の判断 (4)）
      { phase: 'booking', when: 'spun' }, // 出演交渉のスロットの結果（企画書16.8。T-716。選び直せないので知らせだけ。D-087）
      { phase: 'news', when: 'boom' }, // スポンサーの好調（PO の判断 (12)。不祥事は選択が要るので止める）
      // T-619（タップの手当て。回320-1。D-072 (k2)。docs/api.md 11.3 (r3)）
      { phase: 'offer', when: 'full' }, // 打診の出場者がそろったあと（そろう前は判断の場面なので止める）
      { phase: 'show', when: 'done' }, // 本番の全員が歌ったあと（歌っている途中は perform を押す）
      { phase: 'cut', when: 'recovered' }, // ケチ進行で残りが0以上に戻ったあと（0を割っているあいだは削り方を選ぶ）
    ],
  };

  // =========================================================================
  // スポンサーのニュース（企画書2節「勝手に起きるもの」：好調は追加の協賛で予算が増える。不祥事はスポンサーが撤退し、予算が減る。
  // 代わりのスポンサーを探すスロットを1回回せる。5節「スロットの役」、docs/api.md 4.3節、Q6。T-106）。
  // 毎日の裏側の抽選（画面のスロットは出さない）。スポンサー営業を閉じたあと、契約したスポンサーがいる年だけ。好調・不祥事それぞれ1年に1回まで。
  // 不祥事は代わりのスポンサー（sponsor.options の spare）を除いて、協賛のいちばん大きいスポンサーが撤退する。
  // 数値はすべて仮（M1 で決める。Q6）。見本は好調 0.006・不祥事 0.005／日で、1年の6割を超えるので下げた（スポンサーと契約した年に、好調は約47%・不祥事は約34%）。
  // T-113（調整1）：balanced のケチ進行は、ほぼ「打診のあとの不祥事で、代わりが見つからない年」に起きる（予備費を残して組むため）。
  // ケチ進行の年（I6）を 10〜30% に入れるため、不祥事を上げ、代わりの見つかる確率と代わりの協賛（s5）を下げ、好調を下げた
  // T-121（調整2。D-033：不祥事が起きる年は参考の目安 2〜3割）：不祥事を 0.003 → 0.00145 に下げた（balanced の不祥事の年 約47% → 約27%。policy ごと 4000人で 26.8%）。
  // ケチ進行の年（I6）は、撤退する協賛の額（sponsor の s1 を 3 → 6）と予算会議の額（budgetMeeting）で作った。好調も 0.0015 → 0.001 に下げた
  // （撤退の穴を好調が埋める年と、予算が余る年を減らす）。代わり探し（search）は 0.2 のまま（下げても I6 はほとんど動かない：0.1 で ＋0.4 ポイント）。
  // balanced はいまも、ケチ進行の年がほぼ全部「不祥事の年」（予備費を残して組み、演出・急な話・代役は残りの中でしか買わないため。T-121 の報告）
  // =========================================================================
  const news = {
    boom: {
      prob: 0.001, // 1日に起きる確率。仮（M1 で決める。Q6）。T-113 で 0.003 → 0.0015（スポンサーと契約した年の約27%。I7）、T-121 で 0.001（約19%）
      add: 2.5, // 追加の協賛（億円。予算の合計に入る）。仮（見本の値）
    },
    scandal: {
      prob: 0.00145, // 1日に起きる確率。仮（M1 で決める。Q6）。T-113 で 0.002 → 0.003（スポンサーと契約した年の約47%。I6）、T-121 で 0.00145（約27%。D-033）
    },
    search: {
      prob: 0.2, // 代わりのスポンサー探し（searchSponsor）で見つかる確率。仮（見本の 0.55 を T-113 で 0.2 に。I6）
    },
    // 画面に出す見出し（view の news.headline。{name} はスポンサーの名前。見本の文）
    headlines: {
      boom: '{name}の新商品が大ヒット！',
      scandal: '{name}で不祥事が発覚',
    },
  };

  // =========================================================================
  // 急な話（企画書2節「勝手に起きるもの」：予算に余裕があるときだけ。海外のメジャーリーガー（架空）が中継で出られる、など。
  // 呼ぶと本番の決まった時間に視聴率が跳ねる。余裕がなければ履歴に「見送った」と流れるだけ。D-021、docs/api.md 4.3節、Q6。T-106）。
  // 毎日の裏側の抽選。演出の発注を閉じた翌日から、曲順の発表の前の日まで、1年に1回まで（予定の日には置かない）。
  // 起きたら options から1つ引き、残りが cost 以上なら画面 guest、足りなければ履歴の行だけ（どちらも、その年はもう起きない）。
  // 数値はすべて仮（M1 で決める。Q6）
  // =========================================================================
  const guest = {
    prob: 0.014, // 1日に起きる確率。仮（M1 で決める。Q6。期間は約65日なので、1年に起きる割合は約6割）
    // 出演者（名前は架空。企画書10節）。cost は出演料（億円）、at は本番で出る時刻（0時からの分。21:30）、length は出る長さ（分）、
    // boost はその時間の視聴率の上乗せ（%ポイント。使うのは T-108）。見本の GUEST の値。すべて仮（M1 で決める）
    options: [
      // cost は見本の 2.5 を T-113 で 1.5 に（予算を下げたあと、balanced が呼べる年がほぼなかった（約1%）。T-112 の dev-engine の案）
      { id: 'slugger', name: 'マックス・ブライトン選手', what: '海外のメジャーリーガー（架空）', cost: 1.5, at: 21 * 60 + 30, length: 15, boost: 6 },
    ],
    penalty: 0.5, // ケチ進行でとりやめたときの違約金（億円。企画書2節「ケチ進行」：出演料（違約金を引く））。仮（見本の値）
    timeLabel: '{h}:{mm}', // view の guest.atLabel（{h} 時、{mm} 分（2桁））
  };

  // =========================================================================
  // 履歴の文のひな形（docs/api.md 6節 eventClosed.summary・feedItem.text。T-103）。{amount}・{penalty} は億円の数。
  // closed は、中身をまだ作っていないイベントの仮の素通り（T-103）で閉じたときの文。各タスクで中身を入れたら、そのタスクの文に替える
  // =========================================================================
  // 年表の短い形（企画書15.4。T-610）は「かっこの中と2文目から」を省く。だから、1文目のかっこの外だけで意味が変わらないように書く
  const feedTexts = {
    budgetDecided: '今年の予算 {amount}億円が下りた',
    budgetDecidedPenalty: '今年の予算 {amount}億円、前の年の差し引き −{penalty}億円',
    // 企画会議・スポンサー営業・演出の発注を閉じたときの文（T-104。見本の文）。{theme}・{host}・{names} は名前、{amount} は億円
    plan: '企画「{theme}」・司会は{host}',
    // T-722（企画書16.9）：企画会議の文の後ろに付ける、空気に合う・去年と同じの上乗せ（どちらかがあるとき。{list} は air・repeat の文を listSeparator でつないだもの）
    planBonus: { wrap: '（{list}）', air: '今年の空気に合う +{value}', repeat: '去年と同じ −{value}' },
    // T-722：年の始め（最初の1歩）の主な話の行。{air} は今年の空気、{rival} は裏番組の見出し（どちらも view の air）
    yearAir: '今年の空気：{air}。{rival}',
    sponsor: '{names}と契約（協賛 {amount}億円）',
    sponsorNone: 'スポンサーなしで進む',
    // T-707（企画書15.6）。{name} はスポンサー、{text} は縛りの文（sponsor.bindTexts）。sponsorNominee は契約したときの指名の行、sponsorBroken は縛りを破って降りられたときの行
    sponsorNominee: '{name}の推し：{text}',
    sponsorBroken: '約束を守れず、{name}が番組を降りた：{text}',
    stage: '演出を{count}つ発注（{names}。{amount}億円）',
    stageNone: '演出は最低限で',
    listSeparator: '・', // 名前を並べるときの区切り
    // 歌手の打診・出場歌手の発表を閉じたときの文（T-105。見本の文）。{count} は組の数、{amount} は億円、{buzz} は注目度
    offer: '出場{count}組が決まった（ギャラ {amount}億円）',
    // T-703（docs/api.md 12.2）：声がけした組があるとき。{booked} は声がけした組の数、{amount} は打診で呼んだ歌手のギャラだけ（声がけの分は入れない）
    offerBooked: '出場{count}組が決まった（声がけ{booked}組・打診のギャラ {amount}億円）',
    announce: '出場歌手を発表した（注目度 {buzz}）',
    announceBooked: '出場歌手を発表した（注目度 {buzz}）。出演料の残り {amount}億円を払った', // T-703：声がけした歌手がいるとき（取り分けてあるので予算の残りは動かない）
    // T-705（企画書16.5）：無理な演出を約束した歌手がいるとき（offer・offerBooked の代わり）。{cost} はその代金の合計（億円）
    offerStage: '出場{count}組が決まった（ギャラ {amount}億円・特別なセット {cost}億円）',
    offerBookedStage: '出場{count}組が決まった（声がけ{booked}組・打診のギャラ {amount}億円・特別なセット {cost}億円）',
    // 声がけ会議を閉じたときの文（T-703）。{count} は声がけした組の数、{deposit} は声がけ料の合計、{rest} は取り分けた残りの合計（億円）
    // T-716（企画書16.8）：bookingHit は出演交渉のスロットが当たった組があるとき。{hits} は当たった組の数、{boost} は本番の視聴率への上乗せの合計（%ポイント）
    booking: '{count}組に声をかけた（声がけ料 {deposit}億円・発表で払う残り {rest}億円）',
    // T-722：bookingHitSome は、企画の決まりで当たりなしの組があって、回したのがその一部のとき（{spun} は回した組の数）。
    // そのうち全部が当たったら bookingHitAll。bookingBonus は「○組以上当たると」の企画で届いたとき、上乗せの後ろに付ける（{value} は番組全体への上乗せ。どちらもかっこの中）
    bookingHit: '{count}組に声をかけ、{hits}組が当たり（視聴率の上乗せは合わせて +{boost}{bonus}）。声がけ料 {deposit}億円・発表で払う残り {rest}億円',
    bookingHitSome: '{count}組に声をかけ、回した{spun}組のうち{hits}組が当たり（視聴率の上乗せは合わせて +{boost}{bonus}）。声がけ料 {deposit}億円・発表で払う残り {rest}億円',
    bookingHitAll: '{count}組に声をかけ、回した{spun}組が当たり（視聴率の上乗せは合わせて +{boost}{bonus}）。声がけ料 {deposit}億円・発表で払う残り {rest}億円',
    // T-723：1組も当たらなかったとき。回した組が全部なら bookingMiss、一部なら bookingMissSome（1組も回さない年は booking）
    bookingMiss: '{count}組に声をかけ、当たりはなし（声がけ料 {deposit}億円・発表で払う残り {rest}億円）',
    bookingMissSome: '{count}組に声をかけ、回した{spun}組は外れ（声がけ料 {deposit}億円・発表で払う残り {rest}億円）',
    bookingBonus: '・番組全体に +{value}',
    bookingNone: '声がけはせずに進む',
    // 約束を破ったときの文（T-704。企画書16.3）。bookingReleased は打診の画面で取り消したとき（{penalty} 違約金、{rest} 払わなくなった残り）、
    // orderAdjusted は曲順の確定で枠を動かしたとき（order の代わり。{count} 動かした組の数、{amount} 調整費の合計。億円）
    bookingReleased: '{name}の声がけ取り消し、違約金 {penalty}億円。払わずに済む残りは {rest}億円',
    orderAdjusted: '{count}組の枠を動かし、調整費 {amount}億円。曲順を発表した（トリは{tori}、大トリは{ootori}）',
    // スポンサーのニュース・急な話・ケチ進行を閉じたときの文（T-106。見本の文）。{name} はスポンサー・出演者の名前、
    // {replacement} は代わりのスポンサーの名前、{what} は急な話の出演者の説明、{list} はケチ進行でやったこと（listSeparator でつなぐ）
    newsBoom: '{name}の新商品が大ヒット。追加の協賛',
    newsScandal: '{name}が不祥事で降りた。番組のスポンサーが1社減った',
    newsScandalFound: '{name}が不祥事で降り、代わりに{replacement}',
    guestInvited: '{name}を中継で呼ぶ（{what}）',
    guestPassed: '{name}の中継の話は見送った（{what}）',
    guestMissed: '予算が足りず見送った：{name}の中継（{what}の話が来ていた）', // 残りが出演料に足りないとき（画面は開かない）
    cut: 'ケチ進行で{count}つ削った（{list}）',
    // 曲順の発表・本番を閉じたときの文（T-108。見本の文）。{tori}・{ootori} はトリ・大トリの歌手の名前、{avg} は平均視聴率（%）、{winner} は勝った組の言い方
    order: '曲順を発表した（トリは{tori}、大トリは{ootori}）',
    show: '本番が終わり、平均視聴率 {avg}%・{winner}',
    // 引退宣言（企画書16.5。T-705。{name} は歌手の名前、{amount} は戻る声がけ料と払わなくなる残りの合計。億円）。
    // retireBooked は声がけしていてラストステージになるとき、retireAway は声がけしていたが来ないとき、retireFree は声がけしていないとき
    retireBooked: '{name}が今年で引退すると発表、この番組がラストステージに。声がけ済みなので、ここを最後の舞台に選んでくれた',
    retireAway: '{name}が今年で引退すると発表、この番組には出ない。最後の舞台はほかの場に決まった（声がけ料は戻り、残りも払わない。合わせて{amount}億円）',
    retireFree: '{name}が今年で引退すると発表、最後の舞台はまだ決まっていない',
    winners: { shu: '朱組の勝ち', gin: '銀組の勝ち', draw: '引き分け' }, // {winner} の言い方（組のキーと draw）
    closed: {
      stage: '演出の発注を終えた',
    },
  };

  // 年の進行の画面に出す数（docs/api.md 7節）
  const yearView = {
    hotCount: 3, // hot：勢いのある歌手の人数（見本は3人）
  };

  // =========================================================================
  // 歌手のトラブル（企画書2節「勝手に起きるもの」、5節、10節「権利」、D-013）
  // =========================================================================
  const trouble = {
    // 重さ。軽いものは履歴だけ、重いもの（降板）は画面が切りかわる。
    // 毎日の抽選の確率と1年の回数の上限は下の light・heavy（T-107・Q6。12月の1回の抽選の none は 0.2 で不要）
    levels: [
      { key: 'light', label: '軽いトラブル' },
      { key: 'heavy', label: '降板' },
    ],
    // 中身（企画書10節「権利」：ここまでのぼかした言い方にとどめる）。重さごとに分ける。
    // prob は重さが決まったあとに引く確率（重さごとに合計1）
    kinds: {
      light: [
        { key: 'tabloid', label: '週刊誌の報道', prob: 0.5 }, // 仮（M1 で決める）
        { key: 'agency', label: '事務所とのトラブル', prob: 0.5 }, // 仮（M1 で決める）
      ],
      heavy: [
        { key: 'health', label: '体調不良', prob: 0.5 }, // 仮（M1 で決める）
        { key: 'throat', label: '喉の不調', prob: 0.5 }, // 仮（M1 で決める）
        // T-706（企画書16.5「謹慎」。D-074 (b10)。画面の字は「活動自粛」）：この表の抽選では出ない（prob 0）。起きるかは下の suspension で別に決める
        { key: 'suspension', label: '活動自粛', prob: 0 },
      ],
    },
    // 軽いトラブルで話題性が上がる幅（企画書2節「騒がれたぶん話題性が上がることも」）。両端を含む
    lightBuzzDelta: [0, 5], // 仮（M1 で決める）
    // 降板の手当て（企画書2節：枠を詰めるか代役を立てるか）
    remedies: [
      { key: 'shrink', label: '枠を詰める' },
      { key: 'substitute', label: '代役を立てる' },
    ],
    // ---- T-107 で足した値（企画書2節「勝手に起きるもの」・3節「安定度」・5節「スロットの役」、D-013、docs/api.md 4.3節。Q6）----
    // 毎日の裏側の抽選。起きうるのは歌手の打診を閉じた翌日から 12月30日まで（予定のイベントの日は抽選しない）。
    // 抽選の順は docs/api.md 4.3節の表の順で、軽いトラブル → 重いトラブル。どちらかが起きたら、その日はそこで終わる。
    // 軽いトラブル：1日に prob の確率で、出場者の誰か（同じ重み）に起きる。履歴だけ（週刊誌の報道は lightBuzzDelta だけ話題性が動く）
    light: {
      prob: 0.02, // 1日に起きる確率。仮（M1 で決める。見本の 2%）
    },
    // 重いトラブル（降板）：出場者ごとの1日の起きやすさ（risk）を足したものが、その日に起きる確率（dayCap で頭打ち）。
    // 起きたら、risk の重みで誰に起きるかを引く。
    //   risk ＝ base ＋（stability.mid − 安定度）× stability.per ＋（話題性 − buzz.mid）× buzz.per を [min, max] に収める
    //   （企画書3節・5節：安定度が低いほど、勢いがあるほど起きやすい。式の形は T-107 で dev-engine が決めた暫定）
    // 1年に maxPerYear 回まで（docs/api.md 4.3節）。数値はすべて仮（M1 で決める。I1「降板する年が 20〜40%」に合わせて T-112 で見る）
    heavy: {
      // 安定度・話題性が mid の歌手の1日の起きやすさ。仮。T-113 で 0.0003 → 0.0004（I1 を目標の端から内側へ。T-112 の dev-engine の案）。
      // T-602（D-066）：出場が12 → 8組になり、降板する年が 31.7% → 20.4% に減った（目標 20〜40% の中なので、T-602 の決まり
      // 「trouble.heavy.base は I1 が外れたときだけ動かす」により動かしていない。0.0006 なら 32.0%（回306 の測り）。
      // 回306-1 の PO の指示：I1 が 20〜40% の中なので T-602 では動かさない。T-617 で I1 が外れたら T-617 の (d) で動かす）
      base: 0.0004,
      stability: { mid: 50, per: 0.00001 }, // 安定度が mid より1低いごとに足す分。仮
      buzz: { mid: 50, per: 0.000005 }, // 話題性が mid より1高いごとに足す分。仮
      min: 0.00003, // 1人の起きやすさの下限。仮
      max: 0.0015, // 1人の起きやすさの上限。仮
      dayCap: 0.05, // その日に起きる確率の上限。仮
      maxPerYear: 2, // 1年の回数の上限（見本の2回）。仮
    },
    // 活動自粛（企画書16.5・16.7 の「謹慎」。docs/api.md 12.4 (x1)。D-074 (b10)(b15)・D-075 H3。T-706。式は trouble.js の suspendPlan・suspendOn）：
    // 歌手ごとに、その年の from〜to（両端を含む。予定のイベントの日を除く）のどこかで活動自粛になる確率が rate（お騒がせは × traits の effect.suspension）。
    // 番組にかかわるのは、その日に声がけした歌手（打診の前）か出場者（打診のあと）だったときだけ。
    //   rate 0.015 の理由（4000人ずつの sim。balanced / popular）：不変条件 I1（降板する年 20〜40%）は 22.1% / 19.7% → 27.2% / 25.8% になり、
    //     2つの AI とも端から5ポイント以上内側に入る。活動自粛のある年は約12%（打診の前5%・後7%）で、8年に1回ほど。
    //     0.01 だと popular の I1 が 24.0%、0.02 だと活動自粛のある年が 15〜16%
    //   from・to の理由：声がけ会議（5月26日）の次の日から、本番の前の日まで（16.7「起きる相手は声がけした歌手と出場が決まった歌手」）。
    //     間に打診の日（10月10日）があり、その前と後で扱いが変わる（前は止めない知らせ、後は降板の画面）
    //   maxPerYear … 1年の回数の上限（打診の前と後を合わせて）。1 の理由：声がけの枠が続けて空くと、打診と予算の立て直しが1年に2回になって疲れる。
    //     打診のあとの分は、上の heavy.maxPerYear（降板の回数の上限）にも数える（出場者が最少の6組を下回らないように。show.slotIndex）
    //   stream … 別の乱数の流れの名前（growth.farewell.announce の stream と同じ形。数値ではない）
    //   どれも仮（T-708 で決める）
    suspension: { rate: 0.015, from: { month: 5, day: 27 }, to: { month: 12, day: 30 }, maxPerYear: 1, stream: 'suspension' },
    // 代役（docs/api.md 5節「代役の候補（M5。T-521）」、企画書の「歌手のトラブル」の行、D-061）：出場していない・断っていない・今年降板していない
    // 歌手から、性格の違う枠（kinds の順）で1人ずつ candidates 人。先の枠で選んだ人はあとの枠で選ばない。重なり・該当なしは spare
    // （まだ選ばれていない人のうちギャラの安い順の先頭）で埋める。払えるかでは絞らない。代役は断らない。乱数を引かない（trouble.candidates）。
    // ギャラは fee（config.offer.fees のキー）の提示の額で、使ったお金に入る。今年降板した歌手は候補に入らない
    substitute: {
      candidates: 3, // 候補の人数。仮（M1 で決める）
      fee: 'standard', // 代役に払うギャラの提示（相場どおり）。仮
      // 候補の枠の並び（企画書の「歌手のトラブル」の行の3人。T-521）。先頭は cheap のまま（actions() の先頭の代役が T-521 より前と同じ人。
      // tests/engine/config.test.js が固定する）。cheap：ギャラの安い人、popular：出ていない歌手でいちばん人気の高い人、
      // fill：降板した歌手といちばん強く届く世代が同じ人（先）かジャンルが同じ人
      kinds: [
        { key: 'cheap', label: '安く済む人' },
        { key: 'popular', label: '人気のある人' },
        { key: 'fill', label: '穴を埋める人' },
      ],
      spareLabel: 'ほかに頼める人', // 重なり・該当なしの埋め（spare）の字
    },
    // 降板した歌手の出演料を返してもらうか。true：降板した歌手の出演料の行を外す（docs/api.md 4.4節の「使ったお金 ＝ … ＋ 出場者のギャラ」と、
    // 見本の applyTrouble（出場者のギャラの合計で数える）のとおり。代役のギャラが返ってきた分より高ければ残りが減り、0を割ればケチ進行）。
    // false：返らない（使ったお金に残り、代役のギャラは別にかかる）。企画書に書いていないので T-107 で dev-engine が決めた暫定（報告に書いた）
    refundDropped: true,
    // 履歴と eventClosed.summary の文（企画書10節：言い方は「週刊誌の報道」「事務所とのトラブル」「体調不良」「喉の不調」まで）。
    // {name} 降板・トラブルの歌手、{kind} トラブルの中身のラベル、{sub} 代役、{amount} 億円、{before}・{after} 話題性
    texts: {
      tabloid: '{name}に週刊誌の報道', // 話題性が動かなかったとき
      tabloidBuzz: '{name}に週刊誌の報道。騒がれたぶん注目される（勢い {before}→{after}）',
      agency: '{name}に事務所とのトラブルの報道',
      shrink: '{name}が{kind}で降板。枠を詰めた',
      substitute: '{name}が{kind}で降板、代役は{sub}（{amount}億円）',
      // T-706：打診の前の活動自粛の知らせ（{deposit} 戻らない声がけ料、{rest} 払わなくなった残り。億円）。打診のあとは上の shrink・substitute
      suspended: '{name}が活動自粛、この番組には出ない。週刊誌の報道を受けたもので、枠が1つ空いた（声がけ料 {deposit}億円は戻らない。残り {rest}億円は払わない）',
    },
  };

  // =========================================================================
  // 歌手の打診（企画書3節「打診とお断り」、D-012）
  // =========================================================================
  const offer = {
    // ギャラの提示。rate は相場（singer.fee）に掛ける倍率
    fees: [
      { key: 'low', label: '相場より安く', rate: 0.8 }, // 仮（見本の値。M1 で決める）
      { key: 'standard', label: '相場どおり', rate: 1.0 },
      { key: 'high', label: '上乗せ', rate: 1.3 }, // 仮（見本の値。M1 で決める）
    ],
    // 引退を宣言した・声がけしていない歌手の打診（企画書16.5「声がけしていなければ、かなり難しい」。docs/api.md 12.4 (x4)(x5)。D-074 (b9)。T-705）。
    // 式は casting.js の refusal・farewellStageOf。どれも仮（T-708 で決める）：
    //   fee … 引退を宣言した歌手だけに出せる提示（企画書16.5「ギャラを大きく上乗せする」）。fees（どの歌手にも出せる提示）には入れない。
    //     view の offer.farewellFee と rows[].cards[].refusal.farewell に出る。rate は相場に掛ける倍率（D-074 (b9)「相場の約2倍」）
    //   refusal … 断られる確率に足す（どの提示にも。理由の行 texts.farewell）。0.7 の理由：勢いの分（0.05〜0.45）と合わせて、相場どおりは
    //     75〜90%（上の限り）、ふつうの上乗せでも 60〜90% 断られる＝「かなり難しい」。特別な上乗せは提示の分 refusal.fee.farewell（−0.8）で
    //     打ち消して、ふつうの歌手に相場どおりで頼むより少し受けやすくなる（ほかの理由がなければ 2〜35%）＝「ギャラを大きく上乗せすれば受けやすい」
    //   stageCost … 無理な演出（特別なセット）の代金（億円）。相場どおりのギャラのほかに払い、必ず承諾する（返事のスロットを回さない）。
    //     1.5 の理由：いちばん安い演出（1.3億円）より高く、大御所（相場 0.8〜1.2億円）では特別な上乗せより高い＝確実さの値段
    farewell: { fee: { key: 'farewell', label: '特別な上乗せ', rate: 2.0 }, refusal: 0.7, stageCost: 1.5 },
    // 打診の画面の行（企画書16.8「空いている枠ごとに1行」。docs/api.md 12.9。T-717。式は show.js の placeKeys・cards.js）：声がけの枠（booking.slots）でない
    // 位置の行のキーと見出しと補足（notes は、曲順の前半・後半）。{n} は曲順の位置（1 から数える。8組なら 3 と 5）。声がけの枠の行は、枠の label・note を使う。1行の札の上限は booking.cards
    openSlots: { key: 'pos{n}', label: '{n}番目', notes: ['前半のにぎやかし', '後半のつなぎ'] },
    auto: { ways: 256 }, // おすすめ（casting.offerPlan）が比べる組の数の上限（行が5つまでなら全部の組。8つでも、1行に2人ずつ残る）
    // 打診の返事
    answers: [
      { key: 'accept', label: '承諾' },
      { key: 'hold', label: '保留' },
      { key: 'decline', label: 'お断り' },
    ],
    // 断られる確率（T-105。企画書3節「打診とお断り」、D-012、docs/api.md 5節の暫定：勢いの分 ＋ 提示の分 ＋ 相性の分を足して上下を切る）。
    // 見本 docs/mock/screen-flow.html の refuseChance の形と値。すべて仮（M1 で決める）
    refusal: {
      // 勢いの分 ＝（話題性 − from）× per を [min, max] に収める（見本：clamp((勢い − 40) / 100, 0.05, 0.45)）
      buzz: { from: 40, per: 0.01, min: 0.05, max: 0.45 },
      // 提示の分（fees のキーごと。安いほど断りやすく、上乗せするほど受けやすい）。0 の提示は理由の行を出さない
      fee: { low: 0.2, standard: 0, high: -0.15, farewell: -0.8 }, // farewell は T-705（下の offer.farewell の注）
      // 相性の分（すでに出場が決まった歌手（承諾した歌手）の中に、相性の相手が1人いるごとに足す）
      relation: { like: -0.15, dislike: 0.25 },
      range: [0.02, 0.9], // 足したあとに収める幅（見本の値）
      decimals: 2, // 確率と理由の分を丸める桁（0.01 刻み）
    },
    // 保留の確率（返事の抽選：乱数が お断りの確率 p 未満ならお断り、p 以上 p ＋ hold 未満なら保留、それ以外は承諾。見本：0.08）。仮（M1 で決める）
    hold: 0.08,
    // 1人の歌手が保留にできる回数（1年に）。これを使い切った歌手の返事は、承諾かお断りだけ（おまかせが必ず終わるように。T-105 で dev-engine が決めた）
    holdLimit: 1,
    // 画面に出す言葉（view の offer.rows[].cards[].refusal.<fee>.reasons[].text と pLabel、offer.blockers）
    texts: {
      buzz: '勢い {buzz}（勢いがあるほど忙しい）', // {buzz} は話題性
      fee: { low: 'ギャラが相場より安い', high: 'ギャラを上乗せした', farewell: 'ギャラを大きく上乗せした' }, // 提示の分が 0 でない提示だけ
      relation: '{name} が出る（{reason}）', // {name} 相性の相手、{reason} 相性の理由
      soughtAfter: '引く手あまた（忙しい）', // 持ち味「引く手あまた」の分（singer.traits の soughtAfter の effect.refusal。T-617。docs/api.md 11.7 (u3)）
      grudge: '去年、約束を破られた', // 去年声がけを外した歌手の分（booking.release.refusal。その翌年だけ。T-704。企画書16.3）
      farewell: '引退の場は選びたい', // 引退を宣言した歌手の分（offer.farewell.refusal。T-705。企画書16.5）
      // ほかに頼める歌手が残っていない（頼める歌手の数が残りの枠の数と同じ）ときは断らない（どんな打診の並びでもそろうように。T-105 で dev-engine が決めた）
      lastResort: 'ほかに頼める歌手が残っていない',
      // 出演の要求に当てはまる頼める歌手が、足りない組数ぎりぎり（cards.isNeeded）のときも断らない（企画書16.8。D-087 (3)。T-717）
      promise: 'スポンサーとの約束のため',
      pLabel: '{pct}%', // {pct} は確率の百分率（整数）
      need: 'あと{n}組そろっていない', // proceed が出せない理由（{n} は足りない組の数）
    },
  };

  // =========================================================================
  // 出場歌手の発表（企画書2節「1年の流れ」：朱組・銀組の組み分けを決めて発表する。話題性が動き、他局が反応する。T-105）。
  // 最初の組み分けは人気の高い順に朱組・銀組と交互（docs/api.md 5節の暫定。数値ではないので config に置かない）。
  // 数値はすべて仮（M1 で決める）
  // =========================================================================
  const announce = {
    // 発表で話題性が動く幅（出場者それぞれの話題性に足す。企画書2節。見本の画面の文「初出場は話題になりやすい」）。
    // all は出場者みんな、rookie は初出場（格 rookie）にさらに足す。動いたあとは singer.statRange に収める
    buzz: { all: 2, rookie: 5 },
    // 他局の反応（view の announce.rivalReaction）。注目度（出場者の話題性の平均。整数）が minBuzz 以上の、上から見て最初の文（架空）
    rivalReactions: [
      { minBuzz: 60, text: '他局が慌てて、対抗の目玉企画を前倒しで発表した' },
      { minBuzz: 45, text: '他局は例年どおりの特番で迎え撃つ構え' },
      { minBuzz: 0, text: '他局は余裕の構え。目玉の発表はまだ先らしい' },
    ],
    // 見込み（view の announce.outlook。企画書 U9。乱数を引かない）。
    // 点 ＝ 出場者の人気の平均 × weights.popularity ＋ 注目度 × weights.buzz。levels を上から見て、最初に min 以上のもの（キーは outlooks）。
    // 視聴率の式は T-108 なので、それまでの仮の物差し
    outlook: {
      weights: { popularity: 0.7, buzz: 0.3 },
      levels: [
        { key: 'high', min: 62 },
        { key: 'even', min: 52 },
        { key: 'low', min: 0 },
      ],
    },
  };

  // 見込みの言い方（docs/api.md 7節 outlook の暫定：low 厳しい・even 五分五分・high 届きそう。出場歌手の発表と曲順の発表で使う）
  const outlooks = [
    { key: 'low', label: '厳しい' },
    { key: 'even', label: '五分五分' },
    { key: 'high', label: '届きそう' },
  ];

  // =========================================================================
  // ケチ進行（企画書2節「ケチ進行」、D-019、docs/api.md 4.4節）。削り方の種類、戻るお金、並びの式（T-106）。
  // 削り方は、予算の残りが0を割っているあいだだけ、そのとき削れるものを並べる：
  //   host     … 司会を局アナ（plan.hosts の anchor）に替える。戻るお金はギャラの差。失うのは司会の効き目（大きさは plan.hosts の worth の差、文は司会の text）
  //   singer   … ギャラの高い出場者を、出場していない・断っていない安い歌手（相場どおり。断らない）に替える。
  //              ギャラの高い順の singerOptions 人を、安い順の歌手と1人ずつ組にする（見本の cutOptions）。戻るお金はギャラの差。失うのは人気の差
  //   stage    … 選んだ演出を1つとりやめる。戻るお金は払った代金（企画の決まりで半額の年は半額。T-721）。失うのは効き目（effect.value）
  //   guest    … 呼んだ急な話をとりやめる。戻るお金は出演料 − 違約金（guest.penalty）。失うのは本番の山場（guest の boost）
  //   reuseSet … セットを去年の使い回しにする（1年に1回）。戻るお金は reuseSet.gain。失うのは視聴率 reuseSet.ratingLoss（T-108 が使う）
  //   borrow   … ほかに削る手がないときだけ（D-019）。足りない分をちょうど前借りする（翌年の予算会議の額から引く。引くのは T-109）
  // 並びは失うものの小さい順（docs/api.md 4.4節の暫定）。失うものの大きさ（点）＝ 上の「失うもの」の数 × loss の重み。
  // 同じ点なら戻るお金の大きい順、それでも同じなら kinds の並び、id の順。数値はすべて仮（M1 で決める）
  // =========================================================================
  const cut = {
    kinds: [
      { key: 'host', label: '司会を局アナに替える' },
      { key: 'singer', label: '歌手を安い歌手に替える' },
      { key: 'stage', label: '演出をとりやめる' },
      { key: 'guest', label: '急な話をとりやめる' },
      { key: 'reuseSet', label: 'セットを去年の使い回しにする' },
      { key: 'borrow', label: '局から前借りする' }, // ほかに削る手がないときだけ（D-019）
    ],
    reuseSet: {
      gain: 0.6, // 浮くお金（億円。見本の値）。仮（M1 で決める）
      ratingLoss: 1, // 視聴率が下がる分（%ポイント。見本の「視聴率 −1」。使うのは T-108）。仮（M1 で決める）
    },
    singerOptions: 3, // 「歌手を安い歌手に替える」を出す人数（ギャラの高い順。見本の値）。仮（M1 で決める）
    // 失うものの大きさ（点）の重み。仮（M1 で決める）
    loss: {
      host: 1, // × 司会の worth の差（%ポイント）
      stage: { all: 1, genres: 0.5, ootori: 0.3 }, // × 演出の effect.value（効く範囲が狭いほど軽い。target ごと）
      guest: 0.2, // × 急な話の boost（15分だけ効くので軽い）
      reuseSet: 1, // × reuseSet.ratingLoss
      singer: 0.03, // × 人気の差（下がる分だけ。上がるなら0）
    },
    // view の cut.options[].label・loss と cut.done の文（{from}・{to} は名前、{name} は演出・出演者の名前、{amount}・{penalty} は億円、
    // {fromPop}・{toPop} は人気、{effect} は司会・演出の効き目の文）
    texts: {
      host: '司会を{from}から{to}に替える',
      hostLoss: '司会の効き目（{effect}）がなくなる',
      singer: '{from} を {to} に替える',
      singerLoss: '人気 {fromPop}→{toPop}',
      stage: '演出「{name}」をとりやめる',
      stageLoss: '{effect} がなくなる',
      guest: '{name}の中継をとりやめる（違約金 {penalty}億円）',
      guestLoss: '本番の山場がなくなる',
      reuseSet: 'セットを去年の使い回しにする',
      reuseSetLoss: '見た目が地味になる（視聴率が少し下がる）',
      borrow: '局から{amount}億円を前借りする',
      borrowLoss: '翌年の予算会議の額から{amount}億円引かれる',
    },
  };

  // =========================================================================
  // 本番の出来（企画書5節「スロットの役」、4節）
  // prob は歌唱力が中くらいの歌手の確率（仮（M1 で決める））。合計は1。
  // 歌唱力が高いほどぶれが小さく名演が出やすくなる式は T-108 で決める
  // =========================================================================
  const grades = [
    { key: 'flop', label: '失敗', prob: 0.1 }, // 仮（M1 で決める）
    { key: 'normal', label: '普通', prob: 0.45 }, // 仮（M1 で決める）
    { key: 'good', label: '好演', prob: 0.3 }, // 仮（M1 で決める）
    { key: 'great', label: '名演', prob: 0.14 }, // 仮（M1 で決める）
    { key: 'legend', label: '伝説の名演', prob: 0.01 }, // 仮（M1 で決める）
  ];

  // =========================================================================
  // 曲順と本番（企画書2節「1年の流れ」の曲順の発表・大晦日 本番、4節「視聴率のしくみ」、5節「スロットの役」の本番の出来、
  // docs/api.md 5節〜7節の order・show・performed・showEnded。T-108）。src/engine/show.js が読む。
  // 形と値は見本 docs/mock/screen-flow.html の slotTimes・GRADES・GRADE_PTS・startLive・usAt・advanceLive をもとにした。
  // 数値はすべて仮（M1 で決める。T-112 で sim を回して詰める）
  // =========================================================================
  const show = {
    // 放送の時間（0時からの分。19:15〜23:45。見本 slotTimes）。出る時刻は、この間を出場者の数で等分する
    start: 19 * 60 + 15,
    end: 23 * 60 + 45,
    curveStep: 3, // 分ごとの視聴率の点の間隔（分。見本は3分ごと）。仮
    clamp: [5, 95], // 自局の視聴率を収める幅（%）。T-721 で 55 → 95：大トリ一本勝負の大穴（T-723 から +32）が上限で切れると、札の数がうそになる。大トリの大穴と毒舌芸人をかならず当てた 490年で、最高 93.5%（T-723。上乗せをこれより大きくすると上限に届く）（docs/api.md 12.10 の案の 70 では切れる）。仮
    // ---- 視聴率のしくみ（企画書4節）。自局の数字 ＝ 世代ごとの数字を、世代の重みで足したもの ----
    // 世代ごとの「見ている人の割合」の重み（合計1。大晦日の夜は上の世代ほど多く見ている）。仮
    generationWeights: { g10: 0.1, g20: 0.11, g30: 0.13, g40: 0.15, g50: 0.16, g60: 0.17, g70: 0.18 },
    // 土台（%）：放送開始の数字 start に、終わりまでに rise だけ上がる（後半ほど見ている人が多い。見本 24 ＋ 10 × 進み）。仮
    base: { start: 18, rise: 10 },
    // 歌手が出ている時間は、その歌手が届く世代の数字が上がる（企画書4節）。世代 g の上がり ＝ reach[g] ×（reachBase
    //   ＋（人気 − popularityMid）× popularityPer ＋（話題性 − buzzMid）× buzzPer）×（1 ＋ lateGain × 進み）。
    // lateGain：後半ほど見ている人が多いので、同じ歌手でも後ろで歌うほど効く（曲順の判断に腕が出るように）。仮
    singer: { reachBase: 7, popularityMid: 50, popularityPer: 0.22, buzzMid: 50, buzzPer: 0.05, lateGain: 0.5 },
    // 本番の出来（企画書5節：歌唱力が高いほどぶれが小さく、名演が出やすい）。
    //   出来の確率 ＝ grades の prob（歌唱力 skillMid の歌手の確率）× exp(tilt[出来] × x)、x ＝（歌唱力 − skillMid）÷ skillPer。合計1に直す。
    //   tilt が負の出来（失敗・普通）は歌唱力が高いほど減り、正の出来（好演〜伝説の名演）は増える（失敗に落ちるぶれが小さくなる）。
    // value：出来が視聴率に足す分（%ポイント。見本 GRADES の v）。その組の時間のはじめに丸ごと効き、終わりには（1 − decay）倍まで弱まる。
    //   世代 g には value ×（flat ＋ reach[g] × reach）×（1 ＋ singer.lateGain × 進み）を足す（よい出来は届く世代にいっそう効く）。
    // points：審査の得点（Q4 の案 A：出来から決める。見本 GRADE_PTS）。仮
    grade: {
      skillMid: 55,
      skillPer: 20,
      tilt: { flop: -1.0, normal: -0.3, good: 0.2, great: 0.6, legend: 0.9 },
      value: { flop: -3, normal: 0, good: 2.5, great: 5, legend: 9 },
      points: { flop: 0, normal: 2, good: 4, great: 7, legend: 12 },
      flat: 0.5,
      reach: 1.0,
      decay: 0.4,
    },
    // 目玉（企画書4節：伝説の名演などは、次の数分の数字を押し上げる）。grades の出来のあと、次の組のはじめ minutes 分に
    // 前の組の出来の value × rate を全世代に足す。仮
    highlight: { grades: ['great', 'legend'], minutes: 6, rate: 0.4 },
    // 同じ世代に強い歌手を続けると、ほかの世代が離れる（企画書4節）。届く強さが strongAt 未満の世代は「届いていない」。
    // 世代 g が続けて届いていない組の数（いまの組を含む）を run として、世代 g の数字から min(cap, per × max(0, run − grace)) を引く。仮
    fatigue: { strongAt: 0.5, grace: 2, per: 0.8, cap: 6 },
    // 世代の取りこぼし（企画書4節「出場者が届かない世代が多いほど、全体の視聴率が下がる（掛け算で効く）」、D-024・I3。T-117）。
    //   世代 g の届き方 ＝ 本番に出る出場者（降板した歌手は除き、代役は入れる）の reach[g] の合計。
    //   世代 g の足りなさ ＝ max(0, need − 届き方) ÷ need（0〜1。届き方が need 以上なら 0、だれも届かなければ 1 に近い）。
    //   係数 ＝ max(floor, 1 − strength × 7世代の足りなさの合計)。全世代が need 以上なら 1（下げない）。
    //   自局の数字（世代ごとの数字を generationWeights で足したもの）に掛け、clamp に収める。他局の数字にはかけない。乱数を引かない。
    //   世代の重みはかけない（どの世代を取りこぼしても同じだけ下がる。重みは自局の数字を足すときに入っている）。
    //   strength を 0 にすると係数はいつも 1（T-112 までの式と同じ視聴率）。
    //   T-117 の測り方（node tools/sim.mjs --n 1000、ほかは初期値）：strength 0 で I3 の差 −0.36、0.3 で ＋0.22、0.6 で ＋0.78、0.9 で ＋1.25、1.2 で ＋1.61。
    //   初期値 0.9 は I3 に届く値。仮（T-113 から合わせる）
    //   T-113（調整1）：予算を下げると balanced の得が縮む（予算の中で組むため）ので、0.9 → 1.5（node tools/sim.mjs --n 1000 で I3 の差 約 ＋1.4）
    //   T-113 の続き（H-019 の PO の仮の判断）：1.5 → 1.4（I3 を満たす中で、おまかせの打診で遊ぶ人への厳しさを少しでも減らすため。H-018 の (2)）。
    //   node tools/sim.mjs（policy ごと 4000人）で I3 の差 ＋1.31
    //   T-602（企画書15.1。D-066）：出場が12 → 8組になり、どの世代も届き方が約3分の2になるので、need を出場の数に比例させた
    //   （2.0 × 出場の数 ÷ 12 の ±0.15。8組なら 1.18〜1.48）。真ん中の 1.33 では I4（5年続投）が 31.5%（1000人）と下の端だったので、
    //   幅の中で 1.2 にした（node tools/sim.mjs で I4 46.2%・I3 の差 2.52。予算会議の額を下げる前）。strength・floor は変えない
    shortfall: { need: 1.2, strength: 1.4, floor: 0.5 },
    // 今年の話題（企画書16.4。D-079。T-704。式は show.js の slotBoost・stageFor）：その年に急上昇した歌手（state.surged。momentumKinds の surge）が
    // 本番に出ると、その歌手の時間の数字に value を足し、トリか大トリなら ＋ closing（%ポイント。演出の stage.options の effect.value と同じ物差し）。
    // 声がけ済みの歌手にも効く。効くのはその年だけ。仮（D-079 (2) の目安に合わせて測った。1年目4000人）
    //   value 1.0 の理由：お金のかからないイベント枠の効き目（booking.feature.rating 0.5）と、いちばん弱い演出（drone ＋1.2）のあいだ。8組なら年の平均に約0.1ポイント。
    //     空いた枠に呼ぶだけで少し得（呼ぶ・呼ばないの見込みの差の中央が約0.1ポイント増えて 0.2〜0.3）。位置を動かす得には効かない（どの位置でも同じだけ付く）
    //   closing 4.0 の理由：約束とぶつかった年に、呼んだその歌手を約束の枠と入れ替えたときの見込みの上がり幅（機嫌の下がりも入れる）の中央が
    //     約0.3〜0.4ポイント（目安 0.3〜0.8 の下の端。3.5 では balanced が 0.3 に届かない）。上がり幅は年ごとのばらつきが小さいので、
    //     呼べた年だけで数えると、ほぼいつも上がる（割合だけを下げることは、この2つの値ではできない）
    surged: { value: 1.0, closing: 4.0 },
    // ラストステージ（企画書16.5「視聴率が大きく上がる（トリ・大トリならなおさら）」。docs/api.md 12.4。D-074 (b9)。T-705。式は surged と同じ slotBoost・stageFor）：
    // 今年で引退すると宣言し、この番組を引退の場にした歌手の時間の数字に value を足し、トリか大トリなら ＋ closing（%ポイント）。
    // 今年の話題とは別の値で、重なってよい（D-079 (1)）。仮（T-708 で決める）
    //   value 4.0 の理由：どの位置でも、いちばん強い大トリの演出（fire ＋3.0）より大きい。8組なら年の平均に約0.5ポイント（目標の上がり方 0.5 と同じ）
    //   closing 4.0 の理由：今年の話題（surged.closing）と同じ。トリ・大トリでは年の平均に約1ポイント
    lastStage: { value: 4.0, closing: 4.0 },
    // 接戦ボーナス（企画書4節：後半、2つの組の得点差が小さいほど、全世代の数字が上がる。見本 max(0, 6 − 差) × 進み）。
    // ボーナス ＝ max(0, range − その組のあとの得点差) × per × 企画と司会の決まり close の times（plan.js。T-721）×（その組の番号 ＋ 1）÷ 出場者の数。仮
    close: { range: 8, per: 0.8 },
    // 他局の裏番組（企画書4節：お笑い、格闘技、ドラマの一挙放送など。すべて架空）。時間帯ごとの数字（%）を points（時刻 at は0時からの分）で持ち、
    // あいだは直線でつなぐ。組み方や出来では変わらない。見本の RIVALS と startLive の rival(min) の式から30分ごとに写した。仮
    // T-117（D-026）から、本番ではこの数字に、その年の強さ（下の rivalYear）を足す
    // ura … その局が今年の目玉になった年の見出しと、自局から取っていく数字（企画書16.9「裏番組も毎年ちがう」。docs/api.md 12.10。どの局が目玉かは plan.js の rivalOf）：
    //   gens の世代（省けば全部）の数字から、until（0時からの分。省けば終わりまで）まで drain（%ポイント）を引く。guard の時間は取られない（reach：その世代に強く届く
    //   歌手の時間、hit：出演交渉で当たった歌手の時間）。文の {drain}・{until}（時）は数で埋める。
    //   引くのは世代ごとの数字からで、世代の取りこぼしの係数の前（式は show.js の uraDrain。T-722）。仮（T-723 で決める）
    rivals: [
      {
        key: 'r1',
        name: 'あおぞら放送「笑って年越し」',
        ura: { label: '裏は大御所のお笑い特番', text: '50代以上が −{drain}。その世代に強く届く歌手の時間は取られない', gens: ['g50', 'g60', 'g70'], drain: 1.5, guard: 'reach' },
        points: [
          { at: 19 * 60 + 15, value: 14 },
          { at: 19 * 60 + 45, value: 16.1 },
          { at: 20 * 60 + 15, value: 17.9 },
          { at: 20 * 60 + 45, value: 19.3 },
          { at: 21 * 60 + 15, value: 19.9 },
          { at: 21 * 60 + 45, value: 19.9 },
          { at: 22 * 60 + 15, value: 19.1 },
          { at: 22 * 60 + 45, value: 17.6 },
          { at: 22 * 60 + 50, value: 21.4 }, // 年越し前の大ネタ（見本の t > 0.8 の ＋4）
          { at: 23 * 60 + 15, value: 19.8 },
          { at: 23 * 60 + 45, value: 17.7 },
        ],
      },
      {
        key: 'r2',
        name: 'みなと8ch「格闘の祭典」',
        ura: { label: '裏は若者向けの格闘特番', text: '10代・20代が −{drain}。その世代に強く届く歌手の時間は取られない', gens: ['g10', 'g20'], drain: 3, guard: 'reach' },
        points: [
          { at: 19 * 60 + 15, value: 11 },
          { at: 19 * 60 + 45, value: 12.7 },
          { at: 20 * 60 + 15, value: 12.8 },
          { at: 20 * 60 + 45, value: 11.3 },
          { at: 21 * 60 + 15, value: 9.5 },
          { at: 21 * 60 + 20, value: 19.5 }, // メインの試合（見本の t が 0.45〜0.62 の ＋9）
          { at: 21 * 60 + 45, value: 18.1 },
          { at: 22 * 60 + 0, value: 18.9 },
          { at: 22 * 60 + 5, value: 10 },
          { at: 22 * 60 + 15, value: 10.4 },
          { at: 22 * 60 + 45, value: 12.3 },
          { at: 23 * 60 + 15, value: 13 },
          { at: 23 * 60 + 45, value: 11.8 },
        ],
      },
      {
        key: 'r3',
        name: 'つばさテレビ「ドラマ一挙」',
        ura: { label: '裏は話題のドラマ一挙放送', text: '{until}時まで、どの世代も −{drain}。出演交渉で当たった歌手の時間は取られない', until: 21 * 60, drain: 1.5, guard: 'hit' },
        points: [
          { at: 19 * 60 + 15, value: 7 },
          { at: 23 * 60 + 45, value: 10 },
        ],
      },
    ],
    // 年ごとの他局の強さ（企画書4節「他局は強く、裏番組の強さは年ごとに変わる（話題の番組が来る年は手ごわい）」、D-026。T-117）。
    //   その年に局 r の数字へ全部の時刻で足す分 ＝ lift ＋ levels から引いた1つの shift（%ポイント。足したあと 0 を下回らない）。
    //   局ごとに、年ごとに levels を rate の重みで1つ引く（強い年・ふつうの年・弱い年。どの局が強いかも年で変わる）。
    //   引くのは、本筋の乱数（state.rng）ではなく、「stream:シード:年」の文字から作った別の乱数の流れ（Dopa.show.rivalYear）。
    //   なので、年 Y の他局の数字は、そのプレイのシードと年 Y だけで決まる（操作・出場者・曲順・出来で変わらない）。仮（T-113 から合わせる）
    rivalYear: {
      stream: 'rivals', // 別の乱数の流れの名前（シードと年の前に付ける文字。数値ではない）
      lift: 8, // 他局を全体に強くする分。仮。T-113 で 10 → 8（取りこぼしを強めて自局の数字が下がった分、balanced が他局トップに勝つ年を P-09 の 70〜90% の中に保つ）
      levels: [
        { key: 'weak', rate: 0.3, shift: -3 }, // 弱い年。仮
        { key: 'normal', rate: 0.5, shift: 0 }, // ふつうの年。仮
        { key: 'strong', rate: 0.2, shift: 5 }, // 話題の番組が来る年。仮
      ],
      // どの局も強い年（strong）でない年に、目玉のない「静かな年」になる割合（docs/api.md 12.10。T-721）。仮
      quiet: { rate: 0.5, label: '裏は静かな年', text: '他局は様子見。勝負をかけやすい' },
    },
    // 曲順の発表の見込み（view の order.outlook。企画書 U9。乱数を引かない）。出来を期待値にして（接戦ボーナスと目玉は入れない）
    // 視聴率の式で出した平均と、今年の目標の差が high 以上なら high、even 以上なら even、それより下は low（キーは outlooks）。
    // 接戦ボーナスと目玉の分（本番の平均で、この期待値より約1.8ポイント高く出る）を見込まない物差しなので、境目は低めにした。
    // T-108 の試し（シード1〜600、actions の先頭で進めた年）：差が −1.0 以上の年は目標に届いた割合が約7割以上、−2.5〜−1.0 は約3〜6割、−2.5 未満は約1割以下。仮
    outlook: { high: -1.0, even: -2.5 },
    // 画面に出す言葉。extras は view の show.extras（{name} は司会・演出・急な話の出演者の名前、{what} は急な話の説明）
    texts: {
      extras: {
        host: '司会：{name}',
        stage: '{name}',
        guest: '{what}の{name}が中継で出演',
        reuseSet: 'セットは去年の使い回し',
        lastStage: 'ラストステージ：{names}', // {names} は本番に出る、ラストステージの歌手の名前（T-705）
        surged: '今年の話題：{names}', // {names} は本番に出る、今年急上昇した歌手の名前（listSeparator でつなぐ。D-079）
        hit: '出演交渉の当たり：{names}', // {names} は本番に出る、出演交渉のスロットが当たった歌手の名前（企画書16.8。T-716）
        // T-722（企画書16.9）：番組全体への上乗せ（{value} は %ポイント）。hits の {need} は組の数、roll・rollMiss の {host} は当たり外れのある司会の短い名前、ura の {label} は裏番組の見出し
        air: '今年の空気に合う企画（全体 +{value}）',
        repeat: '去年と同じ企画（全体 −{value}）',
        hits: '{need}組以上当たった（全体 +{value}）',
        roll: '{host}が大当たり（全体 +{value}）',
        rollMiss: '{host}は空回り（全体 −{value}）',
        ura: '{label}',
      },
    },
  };

  // =========================================================================
  // 出場者（企画書13節「MVPのスコープ」、15.1：各組4組・計8組。D-066）
  // =========================================================================
  const cast = {
    perTeam: 4, // 企画書15.1（D-066。T-602 で 6 → 4。顔ぶれ16組との比を保つため）
  };

  // =========================================================================
  // プロデューサーの評価と終わり方（企画書6節、D-008・D-010・D-016）
  // =========================================================================
  const producer = {
    missLimit: 2, // 目標を2年続けて下回ると更迭（企画書6節）
    targetStart: 34.5, // 1年目の視聴率の目標（%）。T-739 で 34.0 → 34.5（打診のおすすめが足りない世代を先に見る（D-097）ようになって、主ボタンだけの人の5年続投が 27.6% → 32.6% に上がり、I4 も上限の50% に近かった。1000人）。T-730 で 33.0 → 34.0（おすすめが世代の穴を空けなくなり（T-729）、balanced も出演交渉をおすすめで選ぶ（D-092 (1)）ので、33.0 だと I4 63.9%・主ボタンだけの人 43.9%。1000人）。T-708 で 31.5 → 33.0（出演交渉の当たりの上乗せ（T-716）で自局の数字が上がったぶん、I4 を 30〜50% に戻す）。前の経緯：T-113 で 30.0 → 31.0（I4「5年以上続投」が約78%で多すぎたため）。T-121 で 31.5（協賛を上げて I4 が約5割に寄ったため。D-035 の上がり方はそのまま）
    targetStep: 0.5, // 目標の上がり方（前の年の結果に応じて少しずつ上がる）。仮（M1 で決める。式も M1）
    // 勇退の条件（企画書6節、D-008・D-042）。T-151 で D-042「在任4年以上で、その年に目標に届いていれば勇退を選べる
    // （在任中の最高視聴率でなくてよい）」の値にした。retireMinYears 5・retireNeedsBest true・retireNeedsMet false で T-109 の条件に戻る
    retireMinYears: 4, // 勇退を選べる在任年数（今年が何年目か）。T-109 は 5。D-042 で 4（決まった）
    retireNeedsBest: false, // true なら、勇退にはその年が在任中の最高視聴率であることが要る（前の年までの最高と同じでもよい）。T-109 は true。D-042 で false（最高でなくてよい。決まった）
    retireNeedsMet: true, // true なら、勇退にはその年に目標に届いた（met）ことが要る。D-042 で足した（企画書6節「その年に目標に届いていれば」。決まった）
    // ---- T-109 で足したもの（企画書6節。どれも仮（M1 で決める）） ----
    // 目標の上がり方（企画書6節「目標は前の年の結果に応じて少しずつ上がる」）。次の年の目標 ＝ 今年の目標 ＋ 上がり幅（rating.decimals で丸める）。
    //   目標に届いた年：上がり幅 ＝ targetStep ＋（平均視聴率 − 目標）× targetFollow を、targetStep 以上 targetRiseMax 以下に収めたもの
    //   届かなかった年：上がり幅 ＝ targetMissRise
    // T-109 の試し（シード1〜300、actions の先頭で更迭まで）：目標は2年目 約30.3%・5年目 約31.6%、届いた年は 1年目 約49%・5年目 約26%、
    // 更迭までの平均 約3.9年、5年以上続いたプレイ 約30%（自局の平均は約29.8%、ばらつき約1.1）。仮
    targetFollow: 0.2,
    targetRiseMax: 1.0,
    targetMissRise: 0,
    // 最終評価の境目（D-010：他局トップとの差（ポイント）が芯）。上から見て、差がその値以上なら、その評価。どれにも届かなければ D。
    // T-117（D-026）で他局を強くし年ごとに強さを変えたので、差が縮んだ（T-112 までの S 13.5／A 12.5／B 11.5／C 10.5 では 100% D）。
    // 決め方（D-028「balanced で最終評価 S〜D が1つに偏りすぎない」）：balanced の目標に届いた年の差（rivalDiff）の分位に置き、0.5 刻みに丸めた。
    //   C ＝ 20% 点（約1.9）、B ＝ 40% 点（約4.6）、A ＝ 70% 点（約6.2）、S ＝ 85% 点（約7.6）
    //   （シード1〜1000、AI で更迭まで、境目を S 7.6／A 6.1／B 4.6／C 2.4 にして測った約3670年。境目は翌年の予算会議（budgetMeeting.byRank）を
    //    通して差そのものも少し動かすので、仮の境目で測り直した値。届いた年の差は 最小 −3.6・中央 5.1・最大 10.9）
    // 目標に届かない年は missRankCap（C）より上にならないので、全部の年で見ると C・D が多めになる。
    // この値で node tools/sim.mjs（policy ごと 4000人）の全部の年：balanced S 9%・A 10%・B 16%・C 31%・D 34%、
    // popular S 9%・A 10%・B 14%・C 24%・D 44%（どれも 50% を超えない）。
    // T-113（調整1）で他局・目標・予算を動かしたので、同じ決め方で測り直した（シード1〜1000、balanced の届いた年 約1790年）：
    //   20% 点 4.4、40% 点 6.2、70% 点 7.9、85% 点 9.4 → C 4.5／B 6.0／A 8.0／S 9.5（T-117 の S 7.5／A 6.0／B 4.5／C 2.0 から）。
    //   届いた年の差は 最小 −0.6・中央 6.7・最大 12.9。目標に届く年が約40%に減った（I4 を 30〜50% に入れたため）ので、全部の年では D が増えた：
    //   node tools/sim.mjs（policy ごと 4000人）で balanced S 6%・A 6%・B 14%・C 25%・D 49%、popular S 6%・A 7%・B 13%・C 18%・D 56%。
    //   C と D は予算会議の当たりやすさが同じ（budgetMeeting.byRank の low）なので、C の境目だけを動かしても I1〜I7 は変わらない（C・D の分かれ方だけが変わる）。
    // T-113 の続き（H-019 の PO の仮の判断）：決め方を「S・A・B は balanced の届いた年の差の 85/70/40% 点、C は約10% 点（D-028 の偏りすぎないため。H-019）」に直し、
    //   C だけを 4.5 → 3.0 に下げた（S・A・B はそのまま）。D が半分近くになり、D-028 の「1つに偏りすぎない」から外れるため。
    //   node tools/sim.mjs（policy ごと 4000人、shortfall.strength 1.4）で balanced S 6%・A 6%・B 14%・C 35%・D 39%、popular S 6%・A 7%・B 13%・C 27%・D 47%。
    //   測り直し（シード1〜1000、balanced の届いた年 約1800年）：10% 点 1.8、20% 点 4.4、40% 点 6.2、70% 点 7.9、85% 点 9.3。
    //   3.0 は届いた年の約17% 点（3.0 未満が 17.4%）で、10% 点そのものではない（PO の仮の判断の値を入れた。H-019）。仮
    // T-121（調整2）で不祥事・協賛・予算会議の額・演出の代金・目標を動かしたので、D-031 の決め方（S 約85%・A 約70%・B 約40%・C 約17% 点。0.5 刻み）で
    //   測り直した（シード1〜1000、balanced の届いた年 約1580年、B を 6.5 にして測った）：17% 点 2.9、40% 点 6.5、70% 点 8.1、85% 点 9.7。
    //   境目の下にある割合：3.0 未満 17.2%、6.0 未満 29.8%、6.5 未満 38.1%、8.0 未満 67.3%、9.5 未満 82.6%、10.0 未満 86.8%。
    //   届いた年の差は 最小 −0.1・中央 7.0・最大 12.9。B だけ 6.0 → 6.5 に上げた（B のままの 6.0 で測った 40% 点は 6.6）。
    //   S は 85% 点が 9.7〜9.8 で 9.5 と 10.0 の境目にあたる（S を 10.0 にして測ると 9.7）ので、動かさず 9.5 のまま。A・C もそのまま
    // T-154（M1.5 の調整。勇退・ギャラ・育成スピン（T-701 で外した）の規則（D-041〜D-043）を入れたあと）に、同じ決め方で測り直した
    //   （シード1〜1000、balanced の届いた年 約1730年）。T-153 の値（境目 S 9.5／A 8.0／B 6.5／C 3.0）のままで 17% 点 3.2・40% 点 6.8・70% 点 8.2・85% 点 9.8、
    //   役を T-154 の値にして 17% 点 3.3・40% 点 6.8・70% 点 8.3・85% 点 9.9。
    //   S 9.5 → 10.0、A 8.0 → 8.5 に上げた（境目をその値にして測り直しても 85% 点 9.9・70% 点 8.3 で、丸めると同じ）。
    //   B は 6.5 のまま：B を 7.0 にして測ると 40% 点 6.7（丸めると 6.5）、6.5 にして測ると 6.8（丸めると 7.0）で、行き来するので前の値に置いた（T-121 の S と同じ扱い）。
    //   C は 3.0 のまま（U-07 でユーザーが確かめた値。D-040）：測った 17% 点 3.3 を丸めると 3.5 になるが、C は動かさずに T-154 の報告で PO に上げた。
    //   この値（S 10.0／A 8.5／B 6.5／C 3.0）で測った境目の下にある割合：3.0 未満 15.6%、3.5 未満 17.8%、6.5 未満 33.8%、7.0 未満 43.1%、
    //   8.0 未満 64.6%、8.5 未満 72.7%、9.5 未満 80.9%、10.0 未満 85.6%。届いた年の差は 最小 −0.1・中央 7.3・最大 12.5
    rankBorders: { S: 10.0, A: 8.5, B: 6.5, C: 3.0 },
    missRankCap: 'C', // 目標に届かなければ、この評価より上にしない（D-010・企画書6節「目標に届かなければ C 以下」）
    legendGrade: 'legend', // 終わりの結果カードの「伝説の名演の数」に数える本番の出来（grades のキー。企画書6節）
  };

  // 最終評価（企画書6節、D-010：他局トップとの差が芯で、目標に届かなければ C 以下）。境目は producer.rankBorders（T-109）
  const finalRanks = [
    { key: 'S', label: 'S' },
    { key: 'A', label: 'A' },
    { key: 'B', label: 'B' },
    { key: 'C', label: 'C' },
    { key: 'D', label: 'D' },
  ];

  // 続投の判定（docs/api.md 3節）。かっこ書きの説明は verdictNotes に分ける（説明のない判定はキーを置かない）
  const verdicts = [
    { key: 'continue', label: '続投' },
    { key: 'warned', label: '目標に届かず' },
    { key: 'fired', label: '更迭' },
  ];
  const verdictNotes = {
    warned: 'あと1年', // 企画書6節：2年続けて下回ると更迭
  };

  // 終わり方（企画書1節・6節：更迭される、または勇退する。プロデューサーのこと）
  const endings = [
    { key: 'fired', label: '更迭' },
    { key: 'retired', label: '勇退' },
  ];

  // 視聴率の見せ方（docs/api.md 7節：% の数、例 38.4。目標も小数1桁で見せる）
  const rating = {
    decimals: 1,
  };

  // =========================================================================
  // 自動の進行と演出の秒数（企画書12節 I5「1年が5分以内」。docs/api.md 9.5節「秒数の数え方」）。
  // 1年の秒数 ＝ 歩みの回数 × 進み方の秒数 ＋ イベントの知らせ ＋ スロット ＋ 本番 ＋ 結果。
  // すべて仮（見本 docs/mock/screen-flow.html の秒数。M4 の演出で実際の長さに合わせる）
  // T-409（M4 の仕上げ）：実機の返事（docs/qa/device-check.md）がまだないので、値は変えず新しいキーも足していない（PO の判断）。
  // 値は tests/engine/config.test.js が固定する（宿題 H-046 (1)）。変えるときはそのテストも直し、I5 を測り直す
  // =========================================================================
  const timing = {
    month: 1.1, // 月ごとの1歩（見本の MODE_MS.month 1100ms）
    week: 0.8, // 週ごとの1歩（見本の MODE_MS.week 800ms）
    day: 0.65, // 日ごとの1歩（見本の MODE_MS.day 650ms）
    eventFlash: 1.0, // イベントの知らせ（見本の「イベント発生」の 1000ms）
    budgetSpin: 1.0, // 予算会議のスロット（見本：リール2本、700ms ＋ 280ms）
    offerSpin: 0.7, // 打診の返事のスロット（見本：700ms）
    searchSpin: 0.8, // 代わりのスポンサー探しのスロット（見本：800ms）
    // 出演交渉のスロット（企画書16.8。T-716。見本 docs/mock/singer-pick.html：リール3本と結果で約1.2秒、リーチは最後のリールが約0.8秒おそい）。仮（T-708）
    bookingSpin: 1.2, // 1組の回る秒数（結果を出すまで）
    bookingReach: 0.8, // はじめの2つがそろった組（当たり・リーチ）で、最後のリールが止まるまでに延びる秒数
    bookingGap: 0.28, // 1組が止まってから、次の組が回り始めるまで
    showOpen: 1.8, // 本番の始まり（見本：最初の1組までの 1800ms）
    perform: 4.2, // 本番の1組（見本：4200ms）
    result: 5, // 結果と続投の判定から次へ（見本に秒数がないので T-004 の仮の値のまま）
    // ---- M4（T-401。docs/api.md 3.1節の M4 の行・9節「演出・音・振動」・9.5節の M4 の注）。どれも仮（M4 で決める。T-409 で仕上げる） ----
    // 早送りの倍率（企画書2節「止める・早送り（×3）」・11節「年の進行」の早送り。D-056 (7)）。待ちの秒数をこれで割る。
    // M2 からの画面側の定数 FAST_FORWARD（src/ui/app.js の ui.pace.fastForward）をここに移す（画面が読むのは T-402 から）
    fastForward: 3,
    // 動きを減らす設定（企画書11節「prefers-reduced-motion のときは演出を短くする」。D-056 (4)）のとき、effectKeys の秒数に掛ける倍率。
    // 年の進行の自動の進み（month・week・day）と本番の showOpen・perform、result には掛けない
    reducedMotion: 0.25,
    // 「演出」の秒数のキー（reducedMotion を掛けるもの）。画面とテストが同じ一覧を読む（2か所に持たない）
    effectKeys: ['eventFlash', 'budgetSpin', 'offerSpin', 'searchSpin', 'bookingSpin', 'bookingReach', 'bookingGap', 'gradeSpin', 'reelStagger'],
    // リールが2本以上のとき、1本目が止まってから次のリールが止まるまで（見本の 280ms）。各スロットの秒数（budgetSpin など）の中に
    // 収める（yearSeconds の式に足さない。docs/api.md 9.5節）
    reelStagger: 0.28,
    // 本番の1組の出来のリール（企画書5節「本番の出来」）が回って止まるまで。perform の中に収める（gradeSpin ≤ perform。式に足さない）
    gradeSpin: 1.2,
    // ---- M6（T-606。docs/api.md 11.3 (r2)・9.5節「秒数の数え方」。企画書15.3） ----
    // 知らせだけの画面（config.notice）で、触らずに年の進行へ自分で戻るまでの秒数（view の notice.holdSec）。
    // 1年の秒数（I5）に、この秒数 × 知らせだけの画面の回数を足す。演出ではなく待ちなので effectKeys に入れない。仮（PO の判断 (4) の案 2.5秒）
    noticeHold: 2.5,
  };

  // =========================================================================
  // 音（企画書3節「ジャンル」の「各ジャンル3曲ずつ」、13節「ジャンルごとの音（7種類×3曲）」。docs/api.md 3.1節の M4 の行。T-401）。
  // 曲そのもの（音階・テンポ・リズムの型）は画面の持ち物（docs/api.md 9節の ui.music）。エンジンは歌手ごとの曲の番号（view の singer.tune）だけを決める
  // =========================================================================
  const sound = {
    tunes: 3, // ジャンルごとの曲の数。view の singer.tune は 1〜この数（Dopa.singers.tuneOf）
  };

  // =========================================================================
  // バランス検証（tools/sim.mjs、docs/api.md 9.5節）
  // =========================================================================
  const sim = {
    yearCap: 50, // 1プレイをこの年数で打ち切る（無限ループの歯止め。ended: 'cap'）。仮（M1 で決める）
    // ---- T-112 で足したもの（docs/api.md 9.5節。src/engine/sim.js の playRun・decide・stats が読む） ----
    // 1年のうちに apply する回数の上限（無限ループの歯止め。ゲームの数値ではない。ふつうの1年は約50〜150回）。超えたら ended: 'cap'
    yearStepCap: 5000,
    // 企画書12節 I4「5年以上続投できるプレイの割合」の「5年」。在任年数（RunSummary.years）がこれ以上のプレイを数える。
    // tests/engine/sim-goals.test.mjs が企画書の表の数と照らす
    surviveYears: 5,
    // 2つの AI（docs/api.md 9.5節「2つの AI の決め方」）。どちらも view に出ている数だけを見る（src/engine/sim.js の頭の注）
    // 予備費：balanced が残しておく額の、予算の合計（view の budget.total）に対する割合。仮（M1 で決める）
    reserve: 0.1,
    // balanced が後回しにする、断られる目安（view の offer.rows[].cards[].refusal.standard.p）の上限。仮（M1 で決める）
    refuseLimit: 0.4,
    balanced: {
      // 企画ごとの「だいたい何ポイント分か」（空気・去年と同じの上乗せを引いた平均。plan.themes の id → %ポイント。なければ 0）。balanced はこれに空気・去年と同じの
      // 上乗せを足して、いちばん大きい企画を選ぶ（docs/api.md 12.10）。T-723 で、同じ企画会議に9つを当てて測った差（9つの平均がほぼ 0。大トリ一本勝負は回525-1 で確率 ×2 にして測り直した）
      themeWorth: { tear: -0.2, heisei: -0.3, next: 0.5, finale: -0.8, longshot: 0.2, open: 0.4, all: 0, rivalry: 0, set: -0.1 },
      // 契約してよいスポンサー（決め打ち）。この中で協賛の大きい順に選ぶ。s2 は T-706 までの条件（平均視聴率 30% 以上）が五分五分なので外した。
      // T-707 で条件が縛りに替わっても、この一覧は変えない（docs/backlog.md「T-707 の完了条件」の6）
      sponsors: ['s1', 's3', 's4'],
      // 打診で選ぶ歌手の点 ＝ 届く世代の埋まり具合 × 歌手の重み。
      //   埋まり具合 ＝ Σ 世代 g の（歌手の reach[g] ÷（1 ＋ すでに決まった出場者の reach[g] の合計））（足りない世代ほど点が高い）
      //   歌手の重み ＝ 人気 × popularity ＋ 歌唱力 × skill ＋ 話題性 × buzz。仮（M1 で決める）
      offerWeights: { popularity: 1, skill: 1, buzz: 0 },
      // 出場歌手の発表：組の強さ ＝ 出場者の（人気 × popularity ＋ 歌唱力 × skill）の合計。差が小さくなるように入れ替える。仮
      teamStrength: { popularity: 0.5, skill: 1 },
      // 曲順の発表：この点の低い順に前から並べる（歌唱力の高い歌手を後ろへ）。組が交互・同じ世代が続かないのを先に守る。仮
      orderKey: { popularity: 0, skill: 1 },
    },
  };

  Dopa.config = {
    version,
    storage,
    modes,
    // ドパ歌（docs/api.md 3節の表の並び）
    teams,
    generations,
    tiers,
    genres,
    singer,
    growth,
    names,
    periods,
    gacha, // T-801（企画書17.7。docs/api.md 13.3）
    events,
    randomEvents,
    newsKinds,
    momentumKinds,
    ambient,
    feedKinds,
    calendar,
    budgetMeeting,
    money,
    plan,
    sponsor,
    stage,
    booking, // T-703（企画書16.2・16.3。docs/api.md 12.2）
    season, // T-734（企画書16.12。docs/api.md 12.12）
    forecast, // T-729（企画書16.10。docs/api.md 12.11）
    recommend, // T-606（企画書15.3。docs/api.md 11.3 (r1)）
    notice, // T-606（企画書15.3。docs/api.md 11.3 (r2)）
    news,
    guest,
    feedTexts,
    yearView,
    trouble,
    offer,
    announce,
    outlooks,
    cut,
    grades,
    show,
    cast,
    producer,
    finalRanks,
    verdicts,
    verdictNotes,
    endings,
    rating,
    timing,
    sound,
    sim,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
