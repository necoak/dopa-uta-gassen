'use strict';
// ドパ歌のゲームの数値。企画書 docs/game-design.md の表と1対1で対応させる。
// コードに数値を直書きしない（CLAUDE.md「コードの決まり」）。どの表から来た値かをコメントに書く。
//
// 前半はテンプレートの見本のゲーム（能力3つ・10スピンで総合を目標まで上げる）の値、後半がドパ歌の値（T-004 で骨組み、T-101 で企画書 0.2 に組み直し）。
// 見本の値は、M2 の差し替えの回で見本の画面とエンジンを置き換えたら消す。値を動かすのは node tools/sim.mjs で
// 不変条件（企画書「バランス設計」）を測りながら。規則の形（式そのもの）を変えるときはPOの判断が要る。
//
// モジュールではなく普通のスクリプト。globalThis.Dopa に登録する（docs/dev-plan.md 8節）。

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  // =========================================================================
  // 基本
  // =========================================================================
  const version = '0.1'; // 企画書「概要・コンセプト」。タイトル画面に「ver 0.1」と出す

  // 保存（企画書「保存」）
  const storage = {
    key: 'dopautagassen.v1', // 名鑑
    maxRecords: 20, // 名鑑に残す数。超えたら古い順に消す
  };

  // =========================================================================
  // 能力（企画書「能力」）。1能力＝リール1本
  // =========================================================================
  const abilities = [
    { key: 'power', label: 'パワー' },
    { key: 'speed', label: 'スピード' },
    { key: 'stamina', label: 'スタミナ' },
  ];
  const abilityKeys = abilities.map((a) => a.key);

  // 能力の見せ方（企画書「能力」：G〜Sの8段階）。上から見て最初に min 以上になったもの
  const ranks = [
    { rank: 'S', min: 80 },
    { rank: 'A', min: 70 },
    { rank: 'B', min: 60 },
    { rank: 'C', min: 50 },
    { rank: 'D', min: 40 },
    { rank: 'E', min: 30 },
    { rank: 'F', min: 20 },
    { rank: 'G', min: 0 },
  ];

  // 選手の作成（企画書「選手作成」）
  const player = {
    startAbility: [10, 25], // 初期能力の幅（両端を含む）
    abilityCap: 100, // 能力の上限
    nameMaxLength: 8,
    defaultName: 'ドパ太郎', // 名前を入れなかったとき
  };

  // =========================================================================
  // スロット（企画書「スロットの役」）
  // =========================================================================
  const reel = {
    tiers: [
      { key: 'none', label: '伸びなし', growth: [0, 0], prob: 0.2 },
      { key: 'small', label: '小', growth: [1, 2], prob: 0.42 },
      { key: 'mid', label: '中', growth: [3, 4], prob: 0.24 },
      { key: 'big', label: '大', growth: [5, 6], prob: 0.1 },
      { key: 'huge', label: '特大', growth: [8, 10], prob: 0.035 },
      { key: 'dopa', label: 'ドパ級', growth: [14, 16], prob: 0.005 },
    ],
    hugeTierFrom: 'huge', // 「特大以上」。モードの倍率が効く境目
  };

  // 1プレイの長さ（企画書「基本ゲームループ」）
  const game = {
    turns: 10, // スピンの回数
    goalTotal: 45, // 最後の総合（全能力の平均。切り捨て）がこれ以上ならクリア
  };

  // =========================================================================
  // 難易度モード（企画書「難易度モード」）
  // =========================================================================
  const modes = [
    { key: 'normal', label: '通常', hugeMultiplier: 1.0, note: '当たりは控えめ' },
    { key: 'easy', label: '接待', hugeMultiplier: 3.0, note: '特大以上が3倍出る' },
  ];


  // #########################################################################
  // ここから下はドパ歌の値（企画書 0.2。T-101 で 0.2 の名前・暦・秒数に組み直した）。M1 のエンジン（Dopa.uta）が読む。
  // キーとラベルは docs/api.md 3節「名前の約束」の表と同じ並び。UI はキーで分岐し、ラベルは view から読む。
  // 「仮（M1 で決める）」と書いた数値は、企画書に数値がないもの。node tools/sim.mjs で不変条件
  // （企画書「バランス設計」I1〜I5）を測りながら M1 で動かす。
  // 上の見本のゲームの値（abilities・ranks・player・reel・game・modes）は、見本の画面が残るあいだ消さない。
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
  const genres = [
    { key: 'enka', label: '演歌' },
    { key: 'kayo', label: '歌謡曲' },
    { key: 'y90', label: 'J-POP 90年代' },
    { key: 'y00', label: 'J-POP 2000年代' },
    { key: 'y10', label: 'J-POP 2010年代' },
    { key: 'y20', label: 'J-POP 2020年代' },
    { key: 'now', label: 'J-POP 今年' },
  ];

  // =========================================================================
  // 歌手の生成（企画書3節「歌手の数値」「ジャンル」「歌手は年をまたいで育つ」、T-102。Q3・Q7）。src/engine/singers.js が読む。
  // 数値はすべて仮（M1 で決める）。人気・歌唱力・話題性（勢い）・安定度は 0〜100 の整数、ギャラの相場は億円（0.1 刻み）。
  // 見本 docs/mock/screen-flow.html の SINGERS_BASE（人気 40〜78、勢い 20〜92、ギャラ 0.3〜1.0億）の雰囲気に合わせた
  // =========================================================================
  const singer = {
    idPrefix: 'sg', // 歌手の id は 'sg1'、'sg2' …（スポンサーの 's1' などと重ねない）
    // 顔ぶれの人数（ジャンルごと）。合計 24 組＝出場 12 組（cast.perTeam × 2）の2倍。
    // 断られる確率がふつう 3割前後なら、全員に1回ずつ頼んでも承諾が 12 組を割るのは 1% ほど。代役とケチ進行の「安い歌手」の控えも残る。仮（M1 で決める）
    roster: {
      perGenre: { enka: 3, kayo: 3, y90: 3, y00: 3, y10: 4, y20: 4, now: 4 },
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
    // ギャラの相場（億円）。(base ＋ perPopularity ×（人気 − popularityFrom）＋ perBuzz ×（話題性 − buzzFrom））× 格の倍率 ×（1 ± spread）
    fee: {
      base: 0.15,
      perPopularity: 0.016,
      popularityFrom: 35,
      perBuzz: 0.003,
      buzzFrom: 30,
      tierRate: { rookie: 0.85, regular: 1.0, veteran: 1.15 },
      spread: 0.1,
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
    // config.ranks（見本のゲーム）と名前を重ねないよう、歌手の節の中に置く。view の singer.ranks に入る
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
    // 理由の needs：'senior'＝出場回数の差が seniorGap 以上、'peer'＝差が peerGap 以下、'sameGenre'＝同じジャンル、null＝だれでも
    relations: {
      like: 4,
      dislike: 4,
      maxPerSinger: 2,
      seniorGap: 3,
      peerGap: 1,
      tries: 200, // 組を探す回数の上限（見つからなければ、その組は作らない）
      kinds: [
        { key: 'like', label: '仲よし' },
        { key: 'dislike', label: '不仲' },
      ],
      // 理由の文（架空。企画書10節「権利」）
      reasons: {
        like: [
          { text: '師匠と弟子', needs: 'senior' },
          { text: '同じ事務所の先輩と後輩', needs: 'senior' },
          { text: '同じオーディションの出身', needs: 'peer' },
          { text: '同じジャンルで励まし合う仲', needs: 'sameGenre' },
          { text: 'ネットの共演で仲よし', needs: null },
          { text: 'デュエット曲を出した仲', needs: null },
        ],
        dislike: [
          { text: '同じ年にデビューしたライバル', needs: 'peer' },
          { text: '同じジャンルの人気を二分する', needs: 'sameGenre' },
          { text: '昔から不仲のうわさ', needs: null },
          { text: '同じドラマの主題歌を争った', needs: null },
          { text: '音楽番組の楽屋でもめたうわさ', needs: null },
        ],
      },
    },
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
      // J-POP（いまどきの姓と名）
      modern: {
        family: ['渚', '白瀬', '水無瀬', '朝比奈', '七瀬', '柊', '風見野', '夏凪', '葉月', '月城', '宵野', '春風', '夕星', '小春日和', '鈴鳴', '空見', '凪野', '紅葉坂'],
        given: ['トワ', 'つむぎ', 'レイ', '悠', 'みゆ', 'こはく', 'リオ', 'ナギ', 'ひなた', 'ソラ', 'ユズハ', 'かのん', 'ミオ', 'アオイ', 'ハル', 'コノハ', 'しずく', 'イチカ', '陽向'],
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
  const momentumKinds = [
    { key: 'hit', label: '新曲のヒット', field: 'buzz', delta: [4, 8], weight: 1, text: '{name} の新曲がネットで話題（{field} {before}→{after}）' },
    { key: 'drama', label: 'ドラマの主題歌', field: 'popularity', delta: [2, 5], weight: 1, text: '{name} がドラマの主題歌に決まった（{field} {before}→{after}）' },
    { key: 'slump', label: 'ツアーの不調', field: 'buzz', delta: [-7, -3], weight: 1, text: '{name} のツアーの客入りが今ひとつ（{field} {before}→{after}）' },
    { key: 'duet', label: '共演で話題', field: 'buzz', delta: [2, 4], weight: 1, text: '{name} が音楽番組の共演で話題（{field} {before}→{after}）' },
  ];

  // 年の進行の裏側で、何も起きなかった日に流れるもの（企画書2節「時間の進み方」の履歴の例、docs/api.md 4.2節の (4)。T-103）。
  // 1日ごとに prob の確率で1つ流れ、そのとき 勢い・人気の上下（momentumKinds の weight）か、他局・世の中の動き（worldWeight）を重みで引く。
  // 他局・世の中の動きは数値を動かさない（docs/api.md 4.3節。暫定）。文は架空（企画書10節）。数値は仮（見本の 16%・6つのうち2つが世の中。M1 で決める）
  const ambient = {
    prob: 0.16,
    worldWeight: 2,
    fieldLabels: { buzz: '勢い', popularity: '人気' },
    world: [
      '他局が年末特番の出演者を少しずつ発表',
      '他局が年越し番組の目玉を予告',
      '他局の年末特番の宣伝が増えてきた',
      '街では昭和歌謡が静かなブーム',
      '夏フェスで2010年代の曲が大合唱',
      '短い動画で90年代の曲がはやっている',
      '若い世代のテレビ離れが話題に',
      '局の上半期の決算は「まずまず」',
    ],
  };

  // 履歴の種類（企画書2節：履歴は新しい順に流し、月の見出しを付ける。docs/api.md 6節の feedItem.kind）
  const feedKinds = [
    { key: 'month', label: '月の見出し' },
    { key: 'world', label: '他局・世の中の動き' },
    { key: 'singer', label: '歌手の勢い・人気' },
    { key: 'money', label: 'お金の動き' },
    { key: 'event', label: 'イベント' },
    { key: 'trouble', label: 'トラブル' },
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
      sponsor: { month: 6, day: 2 }, // 6月
      offer: { month: 9, day: 5 }, // 9月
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
  // =========================================================================
  const budgetMeeting = {
    amounts: [6, 7, 8, 9, 10], // 億円
    jackpotFrom: 10, // これ以上なら大当たり（見本：10億円で「大当たり！」）
    odds: [
      { key: 'low', label: '当たりにくい', weights: [3, 3, 2, 1, 0.5] }, // 仮（M1 で決める）
      { key: 'even', label: 'ふつう', weights: [1, 1, 1, 1, 1] }, // 仮（見本は 6〜10 が同じ確率）
      { key: 'high', label: '当たりやすい', weights: [0.5, 1, 2, 3, 3] }, // 仮（M1 で決める）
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
      // T-106 で足した行の見出し。boom・scandal・reuseSet・borrow は合計の増減（boom・reuseSet・borrow は＋、scandal は−）、
      // guest・guestPenalty は使ったお金（−で見せる）。代わりのスポンサーの協賛は sponsor の見出しを使う。{name} はスポンサー・急な話の出演者の名前
      boom: '追加の協賛（{name}）', // スポンサーの好調（企画書2節「勝手に起きるもの」）
      scandal: '撤退（{name}）', // スポンサーの不祥事（同上）
      guest: '急な話（{name}）', // 急な話の出演料
      guestPenalty: '違約金（{name}）', // ケチ進行で急な話をとりやめたときの違約金（企画書2節「ケチ進行」）
      reuseSet: 'セットの使い回し', // ケチ進行でセットを去年の使い回しにして浮いたお金
      borrow: '局からの前借り', // ケチ進行の前借り（D-019。翌年の予算会議の額から引く分は state.borrow。引くのは T-109）
    },
  };

  // =========================================================================
  // 企画会議（企画書2節「1年の流れ」：番組のテーマ（強くなる世代とジャンルが変わる）と、司会（大物ほど視聴率に効くがギャラが高い）。
  // 企画書4節「司会・演出・急な話の効き目」。T-104）。id・名前・数値は見本 docs/mock/screen-flow.html の THEMES・HOSTS（名前は架空）。
  // 効き目の数値（effect・boost）は T-108（視聴率）が使う。数値はすべて仮（M1 で決める）
  // =========================================================================
  const plan = {
    // テーマ。effectTexts は画面に出す効き目の文（view の plan.themes[].effects）。effect は T-108 が使う数値：
    //   generations：その世代の見ている人の割合に足す（%ポイント）
    //   grade：そのジャンル（genres）か格（tiers）の歌手の出来の上振れ（本番の出来のスロットで、よい出来に寄せる割合）
    //   buzz：そのジャンル（genres）か格（tiers）の歌手の話題性に足す（出場歌手の発表のとき）
    //   使わない欄は null
    themes: [
      {
        id: 'tear',
        name: '涙と感動の名曲',
        effectTexts: ['50代以上 ＋', '演歌・歌謡曲の出来 ＋'],
        effect: {
          generations: { g50: 1.0, g60: 1.0, g70: 1.0 }, // 仮（M1 で決める）
          grade: { genres: ['enka', 'kayo'], tiers: null, value: 0.05 }, // 仮（M1 で決める）
          buzz: null,
        },
      },
      {
        id: 'heisei',
        name: '平成リバイバル',
        effectTexts: ['30代〜40代 ＋', '90年代・2000年代の話題性 ＋'],
        effect: {
          generations: { g30: 1.0, g40: 1.0 }, // 仮（M1 で決める）
          grade: null,
          buzz: { genres: ['y90', 'y00'], tiers: null, value: 5 }, // 仮（M1 で決める）
        },
      },
      {
        id: 'next',
        name: '次世代ブレイク',
        effectTexts: ['10代〜20代 ＋', '初出場の話題性 ＋＋'],
        effect: {
          generations: { g10: 1.0, g20: 1.0 }, // 仮（M1 で決める）
          grade: null,
          buzz: { genres: null, tiers: ['rookie'], value: 10 }, // 仮（M1 で決める。見本の「＋＋」なので heisei の倍）
        },
      },
    ],
    // 司会。cost はギャラ（億円。使ったお金に入る）、boost は全体の視聴率の上乗せ（%ポイント。T-108）、memo は画面に出す説明。
    // anchor：ケチ進行の「司会を局アナに替える」で替える先（T-106）。払える司会がないときは、いちばん安い司会だけ選べる（T-104）
    hosts: [
      { id: 'big', name: '大物司会者 天野まさる', cost: 2.0, boost: 1.5, memo: '全体の視聴率 ＋1.5。ギャラが高い', anchor: false }, // 仮（見本の値）
      { id: 'pop', name: '人気アナ 早瀬あかり', cost: 0.8, boost: 0.7, memo: '全体の視聴率 ＋0.7', anchor: false }, // 仮（見本の値）
      { id: 'ana', name: '局アナ（若手）', cost: 0.2, boost: 0, memo: '安い。視聴率の上乗せはない', anchor: true }, // 仮（見本の値）
    ],
    // proceed が出せない理由（view の plan.blockers）
    blockers: {
      theme: 'テーマを選んでいない',
      host: '司会を選んでいない',
    },
  };

  // =========================================================================
  // スポンサー営業（企画書2節「1年の流れ」：2社まで。予算が増えるかわりに条件がつく。条件を落とすと翌年の予算が減る。T-104）。
  // id・名前・数値は見本の SPONSORS（会社名は架空）。add は協賛（億円。予算の合計に入る）、industry は業種。
  // condition：text は画面に出す文、key と value（と、key によって generations・genres）は条件の判定に使う（判定は T-109）：
  //   genRating   … generations の世代の平均視聴率（%）が value 以上
  //   avgRating   … 平均視聴率（%）が value 以上
  //   rookieCount … 初出場（格 rookie）の出場者が value 組以上
  //   genreCount  … genres のジャンルの出場者が value 組以上
  //   none        … 条件なし（いつも満たす）
  // spare：不祥事のときの代わりのスポンサー（searchSponsor。T-106）。スポンサー営業の画面には出さない。
  // 条件を落としたときに翌年の予算会議の額から引く分は T-109 で足す。数値はすべて仮（M1 で決める）
  // =========================================================================
  const sponsor = {
    max: 2, // 企画書2節「2社まで」
    options: [
      { id: 's1', name: 'ミナト飲料', industry: '飲料', add: 3, spare: false, condition: { text: '10代〜20代の視聴率 15% 以上', key: 'genRating', generations: ['g10', 'g20'], value: 15 } }, // 仮（見本の値。見本の文「若い世代」を世代で書いた）
      { id: 's2', name: 'ひかり自動車', industry: '自動車', add: 4, spare: false, condition: { text: '平均視聴率 30% 以上', key: 'avgRating', value: 30 } }, // 仮（見本の値）
      { id: 's3', name: 'あさなぎ化粧品', industry: '化粧品', add: 2, spare: false, condition: { text: '初出場を2組以上', key: 'rookieCount', value: 2 } }, // 仮（見本の値）
      { id: 's4', name: 'こがね食品', industry: '食品', add: 3, spare: false, condition: { text: '演歌・歌謡曲を3組以上', key: 'genreCount', genres: ['enka', 'kayo'], value: 3 } }, // 仮（見本の値）
      { id: 's5', name: 'しおさい保険', industry: '保険', add: 2, spare: true, condition: { text: 'なし（急ぎの代わり）', key: 'none', value: 0 } }, // 仮（見本の値）
    ],
  };

  // =========================================================================
  // 演出の発注（企画書2節「1年の流れ」：豪華なセット、オーケストラ、花火、ドローンなど。残りの予算で買えるものだけ選べる。
  // 企画書4節「演出はジャンルや時間帯ごとに効く（オーケストラは演歌・歌謡曲、花火は大トリ、など）」。T-104）。
  // id・名前・数値は見本の STAGE_OPTS。cost は代金（億円。使ったお金に入る）、effectText は画面に出す効き目の文（view の stage.options[].effect）。
  // effect は T-108 が使う数値：target が 'all'（全体）・'genres'（genres のジャンルの歌手が歌う時間）・'ootori'（大トリの時間）、
  // value はその数字に足す視聴率（%ポイント）。数値はすべて仮（M1 で決める）
  // =========================================================================
  const stage = {
    options: [
      { id: 'led', name: '豪華なLEDセット', cost: 1.5, effectText: '全体の視聴率 ＋1.5', effect: { target: 'all', genres: null, value: 1.5 } }, // 仮（見本の値）
      { id: 'orch', name: 'フルオーケストラ', cost: 1.2, effectText: '演歌・歌謡曲の数字 ＋2', effect: { target: 'genres', genres: ['enka', 'kayo'], value: 2 } }, // 仮（見本の値）
      { id: 'fire', name: '年越しの花火', cost: 1.0, effectText: '大トリの数字 ＋3', effect: { target: 'ootori', genres: null, value: 3 } }, // 仮（見本の値）
      { id: 'drone', name: 'ドローンの演出', cost: 0.8, effectText: '若い歌手の数字 ＋1.2', effect: { target: 'genres', genres: ['y20', 'now'], value: 1.2 } }, // 仮（見本の値。「若い歌手」を J-POP 2020年代・今年とした）
    ],
  };

  // =========================================================================
  // スポンサーのニュース（企画書2節「勝手に起きるもの」：好調は追加の協賛で予算が増える。不祥事はスポンサーが撤退し、予算が減る。
  // 代わりのスポンサーを探すスロットを1回回せる。5節「スロットの役」、docs/api.md 4.3節、Q6。T-106）。
  // 毎日の裏側の抽選（画面のスロットは出さない）。スポンサー営業を閉じたあと、契約したスポンサーがいる年だけ。好調・不祥事それぞれ1年に1回まで。
  // 不祥事は代わりのスポンサー（sponsor.options の spare）を除いて、協賛のいちばん大きいスポンサーが撤退する。
  // 数値はすべて仮（M1 で決める。Q6）。見本は好調 0.006・不祥事 0.005／日で、1年の6割を超えるので下げた（スポンサーと契約した年に、好調は約47%・不祥事は約34%）
  // =========================================================================
  const news = {
    boom: {
      prob: 0.003, // 1日に起きる確率。仮（M1 で決める。Q6）
      add: 2.5, // 追加の協賛（億円。予算の合計に入る）。仮（見本の値）
    },
    scandal: {
      prob: 0.002, // 1日に起きる確率。仮（M1 で決める。Q6）
    },
    search: {
      prob: 0.55, // 代わりのスポンサー探し（searchSponsor）で見つかる確率。仮（見本の値）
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
      { id: 'slugger', name: 'マックス・ブライトン選手', what: '海外のメジャーリーガー（架空）', cost: 2.5, at: 21 * 60 + 30, length: 15, boost: 6 },
    ],
    penalty: 0.5, // ケチ進行でとりやめたときの違約金（億円。企画書2節「ケチ進行」：出演料（違約金を引く））。仮（見本の値）
    timeLabel: '{h}:{mm}', // view の guest.atLabel（{h} 時、{mm} 分（2桁））
  };

  // =========================================================================
  // 履歴の文のひな形（docs/api.md 6節 eventClosed.summary・feedItem.text。T-103）。{amount}・{penalty} は億円の数。
  // closed は、中身をまだ作っていないイベントの仮の素通り（T-103）で閉じたときの文。各タスクで中身を入れたら、そのタスクの文に替える
  // =========================================================================
  const feedTexts = {
    budgetDecided: '今年の予算 {amount}億円が下りた',
    budgetDecidedPenalty: '今年の予算 {amount}億円が下りた（前の年の差し引き {penalty}億円）',
    // 企画会議・スポンサー営業・演出の発注を閉じたときの文（T-104。見本の文）。{theme}・{host}・{names} は名前、{amount} は億円
    plan: '企画「{theme}」・司会は{host}',
    sponsor: '{names}と契約（協賛 {amount}億円）',
    sponsorNone: 'スポンサーなしで進む',
    stage: '演出：{names}（{amount}億円）',
    stageNone: '演出は最低限で',
    listSeparator: '・', // 名前を並べるときの区切り
    // 歌手の打診・出場歌手の発表を閉じたときの文（T-105。見本の文）。{count} は組の数、{amount} は億円、{buzz} は注目度
    offer: '出場{count}組が決まった（ギャラ {amount}億円）',
    announce: '出場歌手を発表した（注目度 {buzz}）',
    // スポンサーのニュース・急な話・ケチ進行を閉じたときの文（T-106。見本の文）。{name} はスポンサー・出演者の名前、
    // {replacement} は代わりのスポンサーの名前、{what} は急な話の出演者の説明、{list} はケチ進行でやったこと（listSeparator でつなぐ）
    newsBoom: '{name}の新商品が大ヒット。追加の協賛',
    newsScandal: '{name}で不祥事。番組のスポンサーを降りた',
    newsScandalFound: '{name}で不祥事。番組のスポンサーを降りた（代わりに{replacement}）',
    guestInvited: '{what}の{name}を中継で呼ぶ',
    guestPassed: '{what}の{name}の話は見送った',
    guestMissed: '{what}の{name}の中継出演の話が来たが、予算が足りず見送った', // 残りが出演料に足りないとき（画面は開かない）
    cut: 'ケチ進行：{list}',
    // 曲順の発表・本番を閉じたときの文（T-108。見本の文）。{tori}・{ootori} はトリ・大トリの歌手の名前、{avg} は平均視聴率（%）、{winner} は勝った組の言い方
    order: '曲順を発表した（トリは{tori}、大トリは{ootori}）',
    show: '本番が終わった（平均視聴率 {avg}%・{winner}）',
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
      base: 0.0003, // 安定度・話題性が mid の歌手の1日の起きやすさ。仮
      stability: { mid: 50, per: 0.00001 }, // 安定度が mid より1低いごとに足す分。仮
      buzz: { mid: 50, per: 0.000005 }, // 話題性が mid より1高いごとに足す分。仮
      min: 0.00003, // 1人の起きやすさの下限。仮
      max: 0.0015, // 1人の起きやすさの上限。仮
      dayCap: 0.05, // その日に起きる確率の上限。仮
      maxPerYear: 2, // 1年の回数の上限（見本の2回）。仮
    },
    // 代役（docs/api.md 5節の暫定：出場していない・断っていない歌手のうち、ギャラの安い順に candidates 人。代役は断らない）。
    // ギャラは fee（config.offer.fees のキー）の提示の額で、使ったお金に入る。今年降板した歌手は候補に入らない
    substitute: {
      candidates: 3, // 候補の人数。仮（M1 で決める）
      fee: 'standard', // 代役に払うギャラの提示（相場どおり）。仮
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
      substitute: '{name}が{kind}で降板。代役は{sub}（{amount}億円）',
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
      fee: { low: 0.2, standard: 0, high: -0.15 },
      // 相性の分（すでに出場が決まった歌手（承諾した歌手）の中に、相性の相手が1人いるごとに足す）
      relation: { like: -0.15, dislike: 0.25 },
      range: [0.02, 0.9], // 足したあとに収める幅（見本の値）
      decimals: 2, // 確率と理由の分を丸める桁（0.01 刻み）
    },
    // 保留の確率（返事の抽選：乱数が お断りの確率 p 未満ならお断り、p 以上 p ＋ hold 未満なら保留、それ以外は承諾。見本：0.08）。仮（M1 で決める）
    hold: 0.08,
    // 1人の歌手が保留にできる回数（1年に）。これを使い切った歌手の返事は、承諾かお断りだけ（おまかせが必ず終わるように。T-105 で dev-engine が決めた）
    holdLimit: 1,
    // 画面に出す言葉（view の offer.rows[].refusal.<fee>.reasons[].text と pLabel、offer.blockers）
    texts: {
      buzz: '勢い {buzz}（勢いがあるほど忙しい）', // {buzz} は話題性
      fee: { low: 'ギャラが相場より安い', high: 'ギャラを上乗せした' }, // 提示の分が 0 でない提示だけ
      relation: '{name} が出る（{reason}）', // {name} 相性の相手、{reason} 相性の理由
      // ほかに頼める歌手が残っていない（頼める歌手の数が残りの枠の数と同じ）ときは断らない（どんな打診の並びでもそろうように。T-105 で dev-engine が決めた）
      lastResort: 'ほかに頼める歌手が残っていない',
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
    // all は出場者みんな、rookie は初出場（格 rookie）にさらに足す。企画会議のテーマの effect.buzz もここで足す。動いたあとは singer.statRange に収める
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
  //   host     … 司会を局アナ（plan.hosts の anchor）に替える。戻るお金はギャラの差。失うのは司会の上乗せ（boost の差）
  //   singer   … ギャラの高い出場者を、出場していない・断っていない安い歌手（相場どおり。断らない）に替える。
  //              ギャラの高い順の singerOptions 人を、安い順の歌手と1人ずつ組にする（見本の cutOptions）。戻るお金はギャラの差。失うのは人気の差
  //   stage    … 選んだ演出を1つとりやめる。戻るお金は代金。失うのは効き目（effect.value）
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
      host: 1, // × 司会の boost の差（%ポイント）
      stage: { all: 1, genres: 0.5, ootori: 0.3 }, // × 演出の effect.value（効く範囲が狭いほど軽い。target ごと）
      guest: 0.2, // × 急な話の boost（15分だけ効くので軽い）
      reuseSet: 1, // × reuseSet.ratingLoss
      singer: 0.03, // × 人気の差（下がる分だけ。上がるなら0）
    },
    // view の cut.options[].label・loss と cut.done の文（{from}・{to} は名前、{name} は演出・出演者の名前、{amount}・{penalty} は億円、
    // {fromPop}・{toPop} は人気、{boost} は司会の上乗せの差、{effect} は演出の効き目の文）
    texts: {
      host: '司会を{from}から{to}に替える',
      hostLoss: '司会の視聴率の上乗せ（＋{boost}）がなくなる',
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
    clamp: [5, 55], // 自局の視聴率を収める幅（%。見本の clamp(v, 5, 55)）。仮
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
    //   企画会議のテーマの effect.grade（そのジャンルか格の歌手）は、失敗〜名演の確率をそれぞれ value の割合だけ1つ上の出来へ寄せる。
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
    // 接戦ボーナス（企画書4節：後半、2つの組の得点差が小さいほど、全世代の数字が上がる。見本 max(0, 6 − 差) × 進み）。
    // ボーナス ＝ max(0, range − その組のあとの得点差) × per ×（その組の番号 ＋ 1）÷ 出場者の数。仮
    close: { range: 8, per: 0.8 },
    // 他局の裏番組（企画書4節：お笑い、格闘技、ドラマの一挙放送など。すべて架空）。時間帯ごとの数字（%）を points（時刻 at は0時からの分）で持ち、
    // あいだは直線でつなぐ。組み方や出来では変わらない。見本の RIVALS と startLive の rival(min) の式から30分ごとに写した。仮
    rivals: [
      {
        key: 'r1',
        name: 'あおぞら放送「笑って年越し」',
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
        points: [
          { at: 19 * 60 + 15, value: 7 },
          { at: 23 * 60 + 45, value: 10 },
        ],
      },
    ],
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
      },
    },
  };

  // =========================================================================
  // 出場者（企画書13節「MVPのスコープ」：各組6組）
  // =========================================================================
  const cast = {
    perTeam: 6, // 企画書「MVPのスコープ」（企画の本来は8組。MVP は6組）
  };

  // =========================================================================
  // プロデューサーの評価と終わり方（企画書6節、D-008・D-010・D-016）
  // =========================================================================
  const producer = {
    missLimit: 2, // 目標を2年続けて下回ると更迭（企画書6節）
    targetStart: 30.0, // 1年目の視聴率の目標（%）。仮（M1 で決める）
    targetStep: 0.5, // 目標の上がり方（前の年の結果に応じて少しずつ上がる）。仮（M1 で決める。式も M1）
    retireMinYears: 5, // 勇退を選べる在任年数（在任が長く）。仮（M1 で決める）
    retireNeedsBest: true, // 勇退には、その年が在任中の最高視聴率であることが要る（最高視聴率を出した）。仮（T-109 で決める）
  };

  // 最終評価（企画書6節、D-010：他局トップとの差が芯で、目標に届かなければ C 以下）。境目は T-109 で足す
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
  // =========================================================================
  const timing = {
    month: 1.1, // 月ごとの1歩（見本の MODE_MS.month 1100ms）
    week: 0.8, // 週ごとの1歩（見本の MODE_MS.week 800ms）
    day: 0.65, // 日ごとの1歩（見本の MODE_MS.day 650ms）
    eventFlash: 1.0, // イベントの知らせ（見本の「イベント発生」の 1000ms）
    budgetSpin: 1.0, // 予算会議のスロット（見本：リール2本、700ms ＋ 280ms）
    offerSpin: 0.7, // 打診の返事のスロット（見本：700ms）
    searchSpin: 0.8, // 代わりのスポンサー探しのスロット（見本：800ms）
    showOpen: 1.8, // 本番の始まり（見本：最初の1組までの 1800ms）
    perform: 4.2, // 本番の1組（見本：4200ms）
    result: 5, // 結果と続投の判定から次へ（見本に秒数がないので T-004 の仮の値のまま）
  };

  // =========================================================================
  // バランス検証（tools/sim.mjs、docs/api.md 9.5節）
  // =========================================================================
  const sim = {
    yearCap: 50, // 1プレイをこの年数で打ち切る（無限ループの歯止め。ended: 'cap'）。仮（M1 で決める）
  };

  Dopa.config = {
    version,
    storage,
    // 見本のゲーム（M2 の差し替えの回で消す）
    abilities,
    abilityKeys,
    ranks,
    player,
    reel,
    game,
    modes,
    // ドパ歌（docs/api.md 3節の表の並び）
    teams,
    generations,
    tiers,
    genres,
    singer,
    names,
    periods,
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
    sim,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
