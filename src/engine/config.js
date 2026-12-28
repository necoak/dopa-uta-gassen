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
  const version = '1.0'; // 企画書1節「バージョン」。タイトル画面に「ver 1.0」と出す（D-144 で公開する版）。上げ方はシリーズの G-09

  // 保存（企画書9節、docs/api.md 8節）。中身は { format: 2, best, run }（形は src/engine/save.js）
  const storage = {
    key: 'dopautagassen.v1',
    // state の形の版（docs/api.md 3.2節の v・8.1節。T-303 で1か所の定数にした）。create が state.v に入れ、
    // Dopa.save.toRun・resume が「いまの形の版」として比べる。M3 では 1 のまま。M4 からは state のキーを足す・消す・
    // 意味を変えるタスクが1つ上げる（前の版の run は resume が null にし、タイトルに「続きから」が出なくなる）。M8（T-802b。docs/api.md 13.8）で 1 → 2
    stateVersion: 2,
  };

  // =========================================================================
  // ガチャ（企画書17.7。docs/api.md 13.3。T-801・T-805）。引く式は src/engine/gacha.js、本番の上乗せの式は src/engine/lineup.js。
  // 数はすべて仮（見本 docs/mock/gacha-3.html の値。T-806・区切りB で決める）
  //   rarities … 珍しさ。弱い順。odds・wheel・power の配列はこの順。歌手の珍しさは singers.rarityOf（名物歌手は singer.stars[].rarity、ほかは tiers[].rarity）
  //   odds  … 珍しさの重さ（出やすさ）。司会・歌手・演出・特別ゲスト
  //   wheel … ルーレットの幅（企画・スポンサーの珍しさごと。1つ分）
  //   pity  … 天井：引き直しの times 回目までに、floor 以上が必ず1回出る。floor は8連の「1組確定」にも使う
  //   power … 珍しさごとの力（その組の時間に足す視聴率のもと。%ポイント）
  //   fit   … 向きの倍率（0 合わない・1 どちらでもない・2 合う の順）
  //   grades … 歌手の行の総合の評価（企画書17.9 (6)）。よい順。その行を引き直したとき、いまより力が上の人が出る確率が under に届かない、はじめの段（終わりの段は under なし＝残り全部）。
  //     引き直しなしの8組は およそ 最高11・いい25・ふつう25・弱い39%（8組中およそ3組）に分かれる（T-821 の測り）。normal の 0.54 は、大トリの初出場の N が「ふつう」と出ないように決めた（D-138）
  //   tickets … 引き直し券（通算。state.tickets）：start 1年目の初めの枚数、win 目標に届いた年にふえる枚数。ほかにふえるのは、スポンサー（sponsors の tickets）と能力（effect の tickets）
  //   steps … 1年の6段の名前（view の steps）。show のほかの5つが抽選で、キーは phase・events と同じ
  //   wheelSize … 企画ルーレットに載る数。今年の空気に合う企画（plan.airs の themes）を先に入れ、残りはくじ
  //   pickup … 夏フェス1位（state.gacha.festId。珍しさ floor 以上の歌手から年ごとに1人）：weight 同じ珍しさの中での出やすさ（倍）、power その歌手の時間に足す分（%ポイント）
  //   positions … 歌う順の8つの場所。label・note（短い説明）・text（ポジションの見方の文）。weight 力に掛ける重み。
  //     good（合う人）・bad（合わない人）は歌手の決まり（null はだれも当たらない）。good を先に見る。画面の文に記号の印は使わず、言葉で書く（企画書17.9 (6)）
  //     決まり { genres このジャンル、minAppearances・maxAppearances 出場回数の下限・上限、below この珍しさに届かない人だけ、label 画面の言い方 } は、書いたもの全部に合う人
  //   abilities … 特殊能力8つ。珍しさ R 以上の歌手だけが使える（singers.abilityOf）。文と positions の文の {…} は数で埋める（数を2か所に書かない）。effect の種類：
  //     { add, at }   場所（positions の key）が at のとき、その組の時間に add
  //     { luck: { prob, hit, miss } }  本番で prob なら hit、外れで miss を、その組の時間に
  //     { fit }       どの場所でも向きがこの段になる
  //     { all }       出場すると、番組全体に
  //     { tickets }   引くと、引き直し券がこの枚数ふえる（引き直しで出たときも。あとで引き直されても戻さない）
  //   luckStream … 運のある能力の当たり外れを決める、別の乱数の流れの名前（シード・年・歌手の id で決まる。数値ではない）
  //   sponsors … スポンサー5社（ルーレットの並び）。rarity は、測った強さ（券と約束の値打ち）の順にそろえた印（D-130）。tickets もらえる引き直し券、promise 約束 { who 相手（下の plan の頭の注）, need 組の数 } か null
  //   promise … 約束：weight 約束の相手の出やすさ（同じ珍しさの中で。倍）、broken 本番までに need 組そろわなかったときの番組全体への分（%ポイント）
  //   stages・guests … 演出8つと特別ゲスト4つ。rules は企画・司会と同じ決まり（下の plan の頭の注）。none が true のものは「来ない」
  //   texts … 抽選の画面の文：sponsor 約束と券、marks 歌手の行の印（言葉は短く。1行に marksMax 個まで）、fits 行の向きの言葉（[合わない, どちらでもない, 合う]。null は書かない）、why 引き直せない理由、notes 出る確率のシートの注、
  //     luck 珍しさごとのひと言（企画書17.8「止まったときのひと言」。5つの抽選で同じ言葉。view の luck はどれもここから）
  // =========================================================================
  const ENKA_KAYO = { genres: ['enka', 'kayo'], label: '演歌・歌謡曲' }; // 企画・司会・スポンサーの相手（who）も同じ
  const YOUNG_SONGS = { genres: ['y20', 'now'], label: '2020年代・今年の曲' };
  const RECENT_SONGS = { genres: ['y10', 'y20', 'now'], label: '2010年代から後' };
  const BIG_NAME = { minAppearances: 3, label: '出場3回以上' };
  const NEWCOMER = { maxAppearances: 0, below: 'SSR', label: '初出場' };
  const ROOKIE = { tiers: ['rookie'], label: '初出場' };
  const gacha = {
    tickets: { start: 10, win: 1 },
    steps: [
      { key: 'plan', label: '企画' },
      { key: 'sponsor', label: 'スポンサー' },
      { key: 'host', label: '司会' },
      { key: 'cast', label: '歌手' },
      { key: 'stage', label: '演出' },
      { key: 'show', label: '本番' },
    ],
    rarities: ['N', 'R', 'SR', 'SSR'],
    odds: { host: [42, 33, 17, 8], singer: [45, 35, 15, 5], stage: [40, 35, 18, 7], guest: [45, 28, 19, 8] },
    wheel: [24, 20, 14, 8],
    wheelSize: 6,
    pity: { times: 5, floor: 'SR' },
    power: [3, 6, 10, 16],
    fit: [0.5, 1, 1.5],
    grades: [
      { key: 'best', label: '最高', under: 0.075 },
      { key: 'good', label: 'いい', under: 0.3 },
      { key: 'normal', label: 'ふつう', under: 0.54 },
      { key: 'weak', label: '弱い', under: null },
    ],
    pickup: { floor: 'SR', weight: 4, power: 4 },
    positions: [
      { key: 'opening1', label: '歌い出し1', note: '若い曲が合う', text: '番組のつかみ。{good}が合う。{bad}は合わない', weight: 1, good: YOUNG_SONGS, bad: ENKA_KAYO },
      { key: 'opening2', label: '歌い出し2', note: '若い曲が合う', text: 'つかみの2組目。合う人は1組目と同じ', weight: 1, good: YOUNG_SONGS, bad: ENKA_KAYO },
      { key: 'first', label: '前半の山', note: '90・2000年代が合う', text: 'みんなが知っている曲で盛り上げる。{good}が合う', weight: 1, good: { genres: ['y90', 'y00'], label: '90年代・2000年代' }, bad: null },
      { key: 'bridge', label: 'つなぎ', note: 'だれでもよい', text: 'だれが来ても同じ。ハズレを引いても痛くない', weight: 1, good: null, bad: null },
      { key: 'event', label: 'イベント', note: '今どきの曲が合う', text: '番組の見せ場。{good}の曲が合う。{bad}は合わない', weight: 1, good: RECENT_SONGS, bad: ENKA_KAYO },
      { key: 'late', label: '終盤', note: '演歌・歌謡が合う', text: 'じっくり聴かせる。{good}が合う。{bad}は合わない', weight: 1, good: ENKA_KAYO, bad: RECENT_SONGS },
      { key: 'tori', label: 'トリ', note: '大物が合う・{weight}倍', text: '最後から2組目。{good}の大物が合う。{bad}は合わない（SSRは別）。力が{weight}倍', weight: 1.2, good: BIG_NAME, bad: NEWCOMER },
      { key: 'ootori', label: '大トリ', note: '大物が合う・{weight}倍', text: '番組の最後で、いちばん大事。{good}の大物が合う。{bad}は合わない（SSRは別）。力が{weight}倍', weight: 1.5, good: BIG_NAME, bad: NEWCOMER },
    ],
    abilities: [
      { key: 'closer', label: '大トリの貫禄', text: 'トリ・大トリで +{add}', effect: { add: 6, at: ['tori', 'ootori'] } },
      { key: 'clutch', label: '本番で化ける', text: '本番で{pct}%の確率で +{hit}', effect: { luck: { prob: 0.5, hit: 10, miss: 0 } } },
      { key: 'erratic', label: 'ムラがある', text: '本番で +{hit} か −{miss}', effect: { luck: { prob: 0.5, hit: 12, miss: -4 } } },
      { key: 'scandal', label: 'お騒がせ', text: '{pct}%で +{hit}、{rest}%で −{miss}', effect: { luck: { prob: 0.8, hit: 6, miss: -8 } } },
      { key: 'youth', label: '若者に刺さる', text: '歌い出し・イベントで +{add}', effect: { add: 6, at: ['opening1', 'opening2', 'event'] } },
      { key: 'broad', label: 'お茶の間の顔', text: 'どのポジションでも合う', effect: { fit: 2 } },
      { key: 'planner', label: '段取り上手', text: '出ると引き直し券 +{tickets}枚', effect: { tickets: 1 } },
      { key: 'soughtAfter', label: '引く手あまた', text: '番組全体 +{all}', effect: { all: 0.7 } },
    ],
    luckStream: 'luck',
    sponsors: [
      { id: 'shiosai', name: 'しおさい保険', rarity: 'N', tickets: 1, promise: null },
      { id: 'asanagi', name: 'あさなぎ化粧品', rarity: 'N', tickets: 1, promise: { who: ROOKIE, need: 2 } },
      { id: 'kogane', name: 'こがね食品', rarity: 'R', tickets: 2, promise: { who: ENKA_KAYO, need: 2 } },
      { id: 'hikari', name: 'ひかり自動車', rarity: 'SR', tickets: 3, promise: { who: { genres: ['y90', 'y00'], label: '90・2000年代' }, need: 2 } },
      { id: 'minato', name: 'ミナト飲料', rarity: 'SSR', tickets: 5, promise: { who: RECENT_SONGS, need: 3 } },
    ],
    promise: { weight: 2, broken: -1 },
    stages: [
      { id: 'confetti', name: '紙吹雪', rarity: 'N', text: '番組全体 +{value}', rules: [{ kind: 'all', value: 0.2 }] },
      { id: 'smoke', name: 'スモーク', rarity: 'N', text: '番組全体 +{value}', rules: [{ kind: 'all', value: 0.2 }] },
      { id: 'handmade', name: '手作りの看板', rarity: 'N', text: '番組全体 +{value}', rules: [{ kind: 'all', value: 0.1 }] },
      { id: 'orchestra', name: 'フルオーケストラ', rarity: 'R', text: '演歌・歌謡曲に +{add}', rules: [{ kind: 'act', add: 4, who: ENKA_KAYO }] },
      { id: 'drone', name: 'ドローンの演出', rarity: 'R', text: '2020年代・今年の曲に +{add}', rules: [{ kind: 'act', add: 4, who: YOUNG_SONGS }] },
      { id: 'led', name: '豪華なLEDセット', rarity: 'SR', text: '番組全体 +{value}', rules: [{ kind: 'all', value: 1.5 }] },
      { id: 'fireworks', name: '年越しの花火', rarity: 'SR', text: '大トリに +{add}', rules: [{ kind: 'act', add: 12, at: ['ootori'] }] },
      { id: 'flying', name: '空飛ぶステージ', rarity: 'SSR', text: '番組全体 +{value}', rules: [{ kind: 'all', value: 3 }] },
    ],
    guests: [
      { id: 'nobody', name: '来られず……', rarity: 'N', none: true, text: '今年は都合がつかなかった', rules: [] },
      { id: 'prodigy', name: '話題の天才子役', rarity: 'R', text: 'つなぎの時間に +{add}', rules: [{ kind: 'act', add: 6, at: ['bridge'] }] },
      { id: 'slugger', name: 'マックス・ブライトン選手', rarity: 'SR', text: '海外のメジャーリーガー。イベントの時間に +{add}', rules: [{ kind: 'act', add: 12, at: ['event'] }] },
      { id: 'legend', name: '伝説の歌姫 星川つばめ', rarity: 'SSR', text: '一夜限りの復活。イベントから後ろ全部に +{add}', rules: [{ kind: 'act', add: 5, at: ['event', 'late', 'tori', 'ootori'] }] },
    ],
    marksMax: 2,
    texts: {
      sponsor: { tickets: '引き直し券 +{tickets}枚', promise: '約束：{label}を{need}組', free: '約束なし', sep: '。' },
      marks: { fest: 'フェス1位', promise: '約束', theme: '企画に合う', rookie: '初出場' },
      fits: ['合わない', null, '合う'],
      why: { tickets: '引き直し券が足りない（{cost}枚いる）', nobody: 'もう引ける人がいない' },
      luck: { SSR: '大当たり！', SR: '当たり！', R: 'まずまず', N: 'はずれ…' },
      groups: { plan: '企画', sponsor: 'スポンサー', host: '司会', singer: '歌手', stage: '演出', guest: '特別ゲスト' },
      notes: {
        again: '引き直しでは、いまのもの以外から出る',
        returned: 'スポンサーの引き直しは、もらった券を返す',
        sure: '最初の8組は{floor}以上が1組確定',
        pity: '引き直しは{times}回以内に{floor}以上が必ず出る',
        once: '同じ年に同じ歌手は出ない',
        pickup: '夏フェス1位の{name}は{weight}倍出やすく、出たら +{power}',
        promise: '約束の{label}は{weight}倍出やすい',
        theme: '今年の企画：{text}',
      },
    },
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
  // rarity：ガチャの珍しさ（docs/api.md 13.3。T-805）。名物歌手（singer.stars[].rarity で固定）のほかは、この格で決まる（singers.rarityOf）
  // =========================================================================
  const tiers = [
    { key: 'rookie', label: '初出場', minAppearances: 0, rarity: 'N' },
    { key: 'regular', label: '常連', minAppearances: 1, rarity: 'R' }, // 仮（M1 で決める。T-110）
    { key: 'veteran', label: '大御所', minAppearances: 6, rarity: 'SR' }, // 仮（M1 で決める。T-110）
  ];

  // =========================================================================
  // ジャンル（企画書3節「ジャンル」の7つ。キーは見本のもの。docs/api.md 3節）。
  // 届く世代の傾向（演歌・歌謡曲は上の世代、J-POP 今年は若い世代）の数値は T-102 で足す
  // =========================================================================
  // short：ひと目の印に出すジャンルの短い字（企画書15.2「ジャンルの印（ジャンルごとの色と短い字。例：演・歌・90・00・10・20・今）」。
  // docs/api.md 11.2 (q1) の view の singer.genreShort。T-603）。色は画面がジャンルのキーで決める（view に入れない）
  // card：札の「曲」の行に出す短い呼び名（企画書16.12。T-735）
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
  // 数値はすべて仮（M1 で決める）。人気・歌唱力・話題性（勢い）・安定度は 0〜100 の整数。
  // 見本 docs/mock/screen-flow.html の SINGERS_BASE（人気 40〜78、勢い 20〜92）の雰囲気に合わせた
  // =========================================================================
  const singer = {
    idPrefix: 'sg', // 歌手の id は 'sg1'、'sg2' …
    // 顔ぶれの人数（ジャンルごと。名物歌手16組を含む）。合計 51 組（企画書17.7・D-107：約50人。T-805 で 16 → 51）。
    // 毎年8組を引き、引き直しでも同じ人が出ないだけの人数。内訳は見本 docs/mock/gacha-3.html の歌手と同じで、古いジャンル寄り（企画書15.1）
    roster: {
      perGenre: { enka: 7, kayo: 8, y90: 8, y00: 7, y10: 7, y20: 7, now: 7 },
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
    appearanceSkew: 3, // 出場回数は 幅 × 乱数^3（初出場がいちばん多く、大御所は少なめ）。T-805 で 2 → 3：見本の N・R の人数（21・14）に近づけた。仮
    // 格ごとの上乗せ（企画書3節：初出場は話題性が高く、大御所は人気と歌唱力が安定している）
    tierMods: {
      rookie: { popularity: -5, skill: -5, buzz: 12, stability: -5 }, // buzz は T-806 で 10 → 12（growth.drift の buzz の下げを減らしても、新人の話題性がほかより高いままになるように）
      regular: { popularity: 0, skill: 0, buzz: 0, stability: 0 },
      veteran: { popularity: 10, skill: 10, buzz: -10, stability: 10 },
    },
    // 安定度（企画書3節：旬の人ほど低い）。base ＋ perBuzz ×（話題性 − buzzMid）＋ 格の上乗せ ± spread
    stability: { base: 60, perBuzz: -0.5, buzzMid: 50, spread: 12 },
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
    // 名物歌手（企画書15.2a。D-067。T-617）と紹介の一文。持ち味は、M8（T-805）で特殊能力（gacha.abilities）に置きかわった
    // -----------------------------------------------------------------------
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
      low: { popularity: '人気は低め', skill: '歌は粗削り', buzz: '勢いは低め', stability: '調子に波あり' },
      genre: { enka: '演歌', kayo: '歌謡曲', y90: '90年代', y00: '2000年代', y10: '2010年代', y20: '2020年代', now: '最新J-POP' },
      tier: { rookie: '初出場', regular: '常連', veteran: '大御所' },
    },
    // 顔（企画書15.2a「顔」：8bit のドット絵。番号だけをエンジンが持ち、絵は画面が描く。色はジャンルのキーで画面が決める）。
    // 部品ごとの数（番号は 0〜数−1）。state の singer.face = { hair, hairColor, eyes, mouth, extra }
    faceParts: { hair: 8, hairColor: 6, eyes: 6, mouth: 5, extra: 6 },
    // 新人の顔を、乱数を引かずに id から決めるための散らし方（FNV-1a の 32bit。数はこの式の決まった定数）。
    // 部品の番号は、散らした数を部品の数で割った余りから決める（singers.faceOf）
    idHash: { offset: 2166136261, prime: 16777619 },
    // 名物歌手（企画書15.2a「名物歌手」）の数値の出だしの揺れ（± の整数。createRoster で stars の値に足し、statRange に収める）。仮
    starJitter: { popularity: 3, skill: 3, buzz: 4, stability: 4 },
    // 名物歌手 16組（企画書15.2a）。1年目にいつもいて、並びが id の順（sg1〜sg16）。残りの35組は抽選で作る（singers.createRoster）。
    // rarity：珍しさ（見本 docs/mock/gacha-3.html。SSR 7・SR 9。出場回数が増えても変わらない。D-107 (a5)）。ability：特殊能力（gacha.abilities のキー。8つを2組ずつ）
    // 格は出場回数（appearances。tiers の minAppearances）から決まる：大御所4・常連6・初出場6（抽選の顔ぶれの平均 3.4・5.9・6.6 に近づけた）。
    // 名前・ジャンル・出場回数・珍しさ・能力・顔・紹介の一文は固定。人気・歌唱力・勢い（buzz）・安定度は出だしの値（starJitter で少し揺らす）。
    // reach：届く世代の山の形 { center, width, peak }（genres の reachCenter・reachWidth と同じ式：floor ＋（peak − floor）× exp(−(世代 − center)² ÷ (2 × width²))。
    //   ジャンルの型（reachCenter ± reach.centerJitter、reachWidth × reach.widthRate、reach.peak）の中に置く）。
    // 名前と一文はすべて架空（企画書10節）。名前は names の部品で作れない形にして、新人の名前と重ならないようにした。数値はどれも仮。
    // 一文は能力とジャンル（blurbs.genre の言い方）を言い、格（初出場・常連・大御所）は言わない（年が進むと格が変わるため。H-061。tests/engine/stars-t617.test.mjs）。
    // T-617 の2回目の調整2（(b)。D-069 (2)：1年目の平均視聴率の差 balanced − popular を 0 以上に）：ミント彗星の人気 60 → 56、旬野 ミライの人気 56 → 52
    // （若い世代の人気の高い歌手が多いと、人気の上から取るだけで世代がそろってしまう。勢い（buzz）は高いまま＝人気はこれからの若手）
    stars: [
      { key: 'kuroshio', name: '黒潮 剛平', rarity: 'SSR', genre: 'enka', appearances: 14, popularity: 68, skill: 74, buzz: 22, stability: 82, reach: { center: 5.8, width: 1.0, peak: 0.95 }, ability: 'closer', face: { hair: 1, hairColor: 0, eyes: 2, mouth: 0, extra: 1 }, blurb: '大トリで真価を見せる演歌歌手' },
      { key: 'suikin', name: '水琴 しぐれ', rarity: 'SR', genre: 'enka', appearances: 3, popularity: 50, skill: 66, buzz: 30, stability: 72, reach: { center: 5.4, width: 1.0, peak: 0.85 }, ability: 'clutch', face: { hair: 2, hairColor: 1, eyes: 1, mouth: 1, extra: 0 }, blurb: '普段は控えめでも本番で化ける演歌の実力派' },
      { key: 'ekubo', name: '笑窪 まどか', rarity: 'SSR', genre: 'kayo', appearances: 10, popularity: 72, skill: 66, buzz: 30, stability: 80, reach: { center: 4.6, width: 1.35, peak: 0.85 }, ability: 'broad', face: { hair: 3, hairColor: 2, eyes: 0, mouth: 2, extra: 2 }, blurb: 'どの世代にも愛される歌謡曲の歌姫' },
      { key: 'katada', name: '堅田 みのる', rarity: 'SR', genre: 'kayo', appearances: 4, popularity: 52, skill: 60, buzz: 28, stability: 84, reach: { center: 5.0, width: 1.1, peak: 0.85 }, ability: 'planner', face: { hair: 0, hairColor: 0, eyes: 3, mouth: 3, extra: 0 }, blurb: '手堅くて崩れない歌謡曲歌手' },
      { key: 'soramoyo', name: '空模様シスターズ', rarity: 'SR', genre: 'kayo', appearances: 0, popularity: 46, skill: 56, buzz: 48, stability: 50, reach: { center: 4.4, width: 1.1, peak: 0.8 }, ability: 'erratic', face: { hair: 4, hairColor: 3, eyes: 4, mouth: 1, extra: 3 }, blurb: '出来の波が大きい歌謡曲デュオ' },
      { key: 'silverLagoon', name: 'シルバーラグーン', rarity: 'SSR', genre: 'y90', appearances: 7, popularity: 70, skill: 70, buzz: 34, stability: 74, reach: { center: 3.8, width: 1.0, peak: 0.95 }, ability: 'closer', face: { hair: 5, hairColor: 4, eyes: 2, mouth: 4, extra: 4 }, blurb: 'トリを任せたい90年代のバンド' },
      { key: 'sawagi', name: '騒木 タケル', rarity: 'SR', genre: 'y90', appearances: 2, popularity: 58, skill: 54, buzz: 52, stability: 40, reach: { center: 3.4, width: 1.0, peak: 0.9 }, ability: 'scandal', face: { hair: 6, hairColor: 5, eyes: 5, mouth: 2, extra: 5 }, blurb: '騒ぎを起こすたび話題になる90年代の歌手' },
      { key: 'fudangi', name: '普段着ドライブ', rarity: 'SR', genre: 'y90', appearances: 1, popularity: 50, skill: 58, buzz: 36, stability: 76, reach: { center: 3.6, width: 1.0, peak: 0.8 }, ability: 'planner', face: { hair: 7, hairColor: 1, eyes: 0, mouth: 0, extra: 0 }, blurb: '安くて手堅い90年代のバンド' },
      { key: 'pokapoka', name: 'ポカポカ日曜日', rarity: 'SSR', genre: 'y00', appearances: 6, popularity: 66, skill: 64, buzz: 34, stability: 76, reach: { center: 3.0, width: 1.25, peak: 0.85 }, ability: 'broad', face: { hair: 2, hairColor: 2, eyes: 4, mouth: 3, extra: 1 }, blurb: '家族みんなが口ずさむ2000年代の歌い手' },
      { key: 'tomoshino', name: '灯野 ルイ', rarity: 'SR', genre: 'y00', appearances: 0, popularity: 44, skill: 68, buzz: 52, stability: 52, reach: { center: 2.8, width: 1.0, peak: 0.85 }, ability: 'clutch', face: { hair: 3, hairColor: 0, eyes: 1, mouth: 4, extra: 0 }, blurb: '本番で化ける2000年代のピアノバラード歌手' },
      { key: 'mintComet', name: 'ミント彗星', rarity: 'SSR', genre: 'y10', appearances: 2, popularity: 56, skill: 56, buzz: 64, stability: 46, reach: { center: 2.0, width: 1.0, peak: 0.9 }, ability: 'soughtAfter', face: { hair: 4, hairColor: 4, eyes: 3, mouth: 0, extra: 2 }, blurb: '引っぱりだこで予定が埋まる2010年代の歌手' },
      { key: 'namisen', name: '波線 ハルカ', rarity: 'SR', genre: 'y10', appearances: 0, popularity: 48, skill: 50, buzz: 62, stability: 42, reach: { center: 2.2, width: 1.0, peak: 0.8 }, ability: 'erratic', face: { hair: 5, hairColor: 3, eyes: 5, mouth: 3, extra: 3 }, blurb: '波が激しい2010年代シンガー' },
      { key: 'yofukashi', name: '夜更かし同盟', rarity: 'SSR', genre: 'y20', appearances: 1, popularity: 56, skill: 54, buzz: 66, stability: 46, reach: { center: 1.0, width: 1.0, peak: 0.9 }, ability: 'youth', face: { hair: 6, hairColor: 1, eyes: 2, mouth: 1, extra: 4 }, blurb: '若者の夜に刺さる2020年代のユニット' },
      { key: 'gossipCandy', name: 'ゴシップキャンディ', rarity: 'SR', genre: 'y20', appearances: 0, popularity: 50, skill: 48, buzz: 76, stability: 34, reach: { center: 1.4, width: 1.0, peak: 0.85 }, ability: 'scandal', face: { hair: 7, hairColor: 5, eyes: 0, mouth: 4, extra: 5 }, blurb: 'うわさが絶えない2020年代のグループ' },
      { key: 'sneaker', name: 'まいにちスニーカー', rarity: 'SR', genre: 'now', appearances: 0, popularity: 48, skill: 50, buzz: 84, stability: 38, reach: { center: 0.2, width: 0.9, peak: 0.95 }, ability: 'youth', face: { hair: 0, hairColor: 3, eyes: 1, mouth: 2, extra: 1 }, blurb: '10代に刺さる最新J-POPグループ' },
      { key: 'shunno', name: '旬野 ミライ', rarity: 'SSR', genre: 'now', appearances: 0, popularity: 52, skill: 54, buzz: 92, stability: 30, reach: { center: 0.6, width: 0.9, peak: 0.9 }, ability: 'soughtAfter', face: { hair: 1, hairColor: 4, eyes: 4, mouth: 0, extra: 2 }, blurb: 'どこからも声がかかる最新J-POP歌手' },
    ],
  };

  // =========================================================================
  // 年をまたぐ育ち（企画書3節「歌手は年をまたいで育つ」、docs/api.md 6節の yearStarted.farewell・debuted、7節の singer.farewellHint。T-110）。
  // src/engine/growth.js が読む。nextYear のときに、出場回数（と、そこから決まる格）・数値の動き・引退・デビュー・相性の入れかわりを行う。
  // 数値はすべて仮（M1 で決める）
  // =========================================================================
  const growth = {
    // 顔ぶれの人数の幅（両端を含む）。デビューの数をこの中に収める。
    // 年の始めの人数を、1年目の 51 組（singer.roster.perGenre の合計）の前後に保つ（企画書17.7。T-805 で { min: 14, max: 18 } から）。仮
    roster: { min: 48, max: 54 },
    // 年ごとの数値の動き（宿題 H-008 (2)：1年のうちの上下（momentumKinds と軽いトラブル）で、話題性と人気の平均が
    // 毎年上がり続けないように、平均への戻りを置く）。歌手ごとに
    //   次の値 ＝ 今の値 ＋ rate ×（目安 − 今の値）＋ ぶれ（−noise〜noise の整数。大御所の人気・歌唱力は × veteranNoise）
    // を四捨五入して singer.statRange に収める。目安（anchor）は、生まれの幅の真ん中 ＋ 格の上乗せ（singer.tierMods）＋ shift：
    //   人気・歌唱力は singer.base の真ん中、話題性はジャンルの buzz の真ん中。shift は1年のうちに上がる分を打ち消すための下げ
    //   （1年に d 上がるなら、shift ＝ d ×（1 − 1 ÷ rate）で、年の始めの平均が毎年ほぼ同じになる）。
    // 安定度は ぶれなしで、生まれの式（singer.stability の base ＋ perBuzz ×（話題性 − buzzMid）＋ 格の上乗せ）へ rate で戻す（旬の人ほど低いまま）。
    drift: {
      popularity: { rate: 0.3, shift: 0, noise: 3 }, // 仮。shift は T-805 で −2 → 0（下の buzz と同じわけ）
      skill: { rate: 0.15, shift: 0, noise: 2 }, // 仮（M1 で決める）
      buzz: { rate: 0.35, shift: -2, noise: 5 }, // 仮。shift は T-805 で −5 → −4、T-806 で −4 → −2（4月〜10月9日を抽選で飛ばし、1年の上がりが減ったので、下げも減らした。growth-mean の許容は3。D-111 (5)）
      stability: { rate: 0.3 }, // 仮（M1 で決める）
      veteranNoise: 0.4, // 大御所（tiers の veteran）の人気・歌唱力のぶれに掛ける（企画書3節「大御所は人気と歌唱力が安定」）。仮
    },
    // 引退（docs/api.md 6節 yearStarted.farewell）。その前の年に引退のほのめかし（farewellHint）が立った歌手が、次の nextYear で引退する。
    // ほのめかしの確率（年ごと、歌手ごと）＝ hint[格] ＋ perAppearance × 出場回数 ＋（人気が lowPopularity.below 未満なら lowPopularity.add）を max までに収めたもの。
    // 1年にほのめかしが立つのは maxPerYear 人まで（顔ぶれの並びの順に引き、超えた分は立てない）。
    // followThrough：ほのめかしの立った歌手が本当に引退する確率（1 なら必ず。1 未満なら、引退しなかった歌手はほのめかしが消える）。
    // 1年目の顔ぶれにはほのめかしを立てない（create は乱数の順を変えないため。最初の引退は3年目の始め）
    farewell: {
      // T-805：出場した N は翌年 R になるので、N の歌手がなくならないように、初出場はほとんど引退せず、常連が抜けて新人が入るようにした（前は { rookie: 0.03, regular: 0.06, veteran: 0.12 }）
      hint: { rookie: 0, regular: 0.1, veteran: 0.1 }, // 仮
      perAppearance: 0.005, // 仮（M1 で決める）
      lowPopularity: { below: 40, add: 0.08 }, // 仮（M1 で決める）
      max: 0.4, // 仮（M1 で決める）
      maxPerYear: 4, // 仮
      keep: { SSR: 4, SR: 8 }, // 珍しさごとに、これより減らさない人数（T-805。docs/backlog.md「M8 の計画」T-805 の1）
      followThrough: 1, // 仮（M1 で決める）
    },
    // デビュー（docs/api.md 6節 debuted）。nextYear のたびに count の幅（両端を含む）から人数を引き、引退のあとの人数が roster の幅に入るように直す。
    // ジャンルは重み（genreBase ＋ deficit ×（singer.roster.perGenre の数 − いまの数。0 未満は0））で1人ずつ引く
    // （顔ぶれのジャンルの割合が、引退で崩れたままにならないように）。デビューは出場回数 0（格 rookie。生まれの式で話題性が高い）。
    // 名前は singers.drawName（T-102 の抽選。別の乱数の流れ）で、顔ぶれの名前と引退した歌手の名前に重ならないものを引く
    // T-602（企画書15.1。D-066）：顔ぶれ16組前後で、デビューで内訳が新しいジャンルへ戻っていかないように、count を [1, 3] → [1, 2]、
    // genreBase を新しいジャンル寄り（{ enka: 0.2, kayo: 0.2, y90: 0.2, y00: 0.2, y10: 0.5, y20: 1, now: 2 }）から同じ小さい値に、
    // deficit を 3 → 4 にした（引退で減ったジャンルからデビューする。足りないジャンルがなければ、どのジャンルも同じ重み）
    debut: {
      count: [2, 3], // 仮。T-805 で [1, 2] → [2, 3]（N の歌手がなくならないように。4人以上だと、年をまたいだ知らせが幅320の画面からはみ出す）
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
  // M8（docs/api.md 13.1）：はじめの5つは抽選（ガチャの節の steps）。年の始めの1歩で plan の日へ飛び、stage が終わるまで次の抽選の日へ直に進む
  const events = [
    { key: 'plan', label: '企画ルーレット' },
    { key: 'sponsor', label: 'スポンサールーレット' },
    { key: 'host', label: '司会ガチャ' },
    { key: 'cast', label: '歌手ガチャ' },
    { key: 'stage', label: '演出・ゲストガチャ' },
    { key: 'show', label: '大晦日 本番' },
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
  // 他局・世の中の動きは数値を動かさない（docs/api.md 4.3節。暫定）。文は架空（企画書10節）。はやっている曲・夏フェスの結果は、抽選の材料なので、ここには書かない
  // （行の数を変えると、本筋の結果がずれる）。数値は仮（見本の 16%・6つのうち2つが世の中。M1 で決める）
  const ambient = {
    prob: 0.16,
    worldWeight: 2,
    singerWeight: { cast: 5, other: 1 }, // 勢い・人気の上下で、どの歌手を選ぶかの重み（今年の出場者・ほかの歌手。D-115 (1)。約50人いても、年表の話の半分ほどが自分の8組になる）
    fieldLabels: { buzz: '勢い', popularity: '人気' },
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
  // major（主な話か）・alert（目立たせるか）は、その種類の行の既定の大事さ（企画書15.4。T-609）。
  // 目立たせるのは、自分で決めていないのに起きた困りごとだけ（D-085）。次の行だけは、行を作るところで変える（uta.js・calendar.js）：
  //   歌手の行のうち、今年の出場者の勢い・人気の上下は主な話
  //   日ごとの予定の行（calendar.dailyNotes。リハーサルなど）は、決めたことではないので小さな動き
  const feedKinds = [
    { key: 'month', label: '月の見出し', major: true, alert: false },
    { key: 'world', label: '他局・世の中の動き', major: false, alert: false },
    { key: 'singer', label: '歌手の勢い・人気', major: false, alert: false },
    { key: 'event', label: 'イベント', major: true, alert: false },
    { key: 'trouble', label: 'トラブル', major: true, alert: true },
  ];

  // =========================================================================
  // 暦（企画書2節「1年の流れ」、docs/api.md 3節「暦」。Q7）。
  // day は、その年の 4月1日を 0 とする通し番号（12月31日は 274）。日付は { month, day }（day はその月の何日か）で置き、
  // 通し番号はエンジンが months から数える。予定のイベントは config.events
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
    // 予定のイベント（events）の日と、出場歌手の発表の日（年表の1行だけで、画面は開かない。M8。D-107 (a2)）。日付の順。仮（Q7）
    eventDates: {
      plan: { month: 5, day: 10 }, // 抽選の5つの日は仮（企画書17.3 の表の月。歌手は夏フェスのあと、演出は軽いトラブルの始まる前）
      sponsor: { month: 6, day: 20 },
      host: { month: 7, day: 20 },
      cast: { month: 9, day: 10 },
      stage: { month: 10, day: 10 },
      announce: { month: 11, day: 20 }, // 11月下旬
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
      time: '{h}:{mm}', // 本番の時刻（calendar.timeLabel。{h} 時、{mm} 分（2桁））
    },
    weekDays: 7, // 1週の日数（週ごとの1歩の日数と、第何週の数え方。docs/api.md 4.2節「week なら7日」）
  };

  // =========================================================================
  // 今年の空気と、企画・司会（企画書16.9。D-088。docs/api.md 12.10・13.7。T-721）。式は src/engine/plan.js。
  // 企画はルーレット、司会はガチャで決まる（企画書17.7・D-106。引く式は src/engine/draws.js。スポンサー・演出・特別ゲストの表は上の gacha）。決まりと数は、見本 docs/mock/gacha-3.html の表のとおり（どれも仮）
  //   airs   … 今年の空気（企画書16.9「8種ほど」）。8年で1回ずつ回る。themes は合う企画（どの空気にも2つ以上）
  //   themes … 企画。name 名前、big 大きい字、text どんな年か（決まりのあるものは、その文）
  //     rarity 珍しさ（ルーレットの幅。gacha.wheel）。測った強さ（その企画の年の平均視聴率）の順にそろえた印（企画書17.8・D-130。見本の表とは4つちがう）
  //     who  企画の相手 { genres?, tiers?, below?, label } か null（どれか1つに当てはまれば相手。below はこの珍しさに届かない人。Dopa.singers.themeFit が見るのはこれだけ）
  //   hosts  … 司会12人（珍しさごとに3人）。short は短い名前、job 肩書き、ability 特殊能力の名前（R 以上だけ。N は null）、face・color 顔の番号と背景の色のジャンル（singer.faceParts と同じ番号）
  //   文の {…} は rules の値で埋める（plan.js の textOf。数を2か所に書かない）：はじめに出てくるその値。{pct} は確率を % にした数、{miss} は外れで下がる数
  //   決まり rules の種類（kind。who がなければだれでも、at（positions の key）がなければどこでも。企画・司会・演出・特別ゲストのどれにも書ける）：
  //     power  珍しさの力（gacha.power）× times
  //     act    その組の時間に add（%ポイント）
  //     all    番組全体に value（%ポイント）
  //     without 珍しさ rarity の歌手が1組もいなければ、番組全体に value
  //     roll   本番の始めのくじ：prob で hit、外れで miss を番組全体に（その年のくじは年の始めに決まっていて、本番に入るまで見せない）
  //     close  接戦ボーナス（show.close.per）× times
  //     lure   歌手ガチャで、相手 who が odds 倍出やすい（同じ珍しさの中で）
  //     rate   歌手ガチャの珍しさ rarity の重さ × odds
  //     sure   歌手ガチャで、場所 at は珍しさ floor 以上が確定
  //     sureStage 演出とゲストは、珍しさ floor 以上が確定
  //     rating・gens 番組全体に・その世代の数字に value（世代の取りこぼしの係数の前。いまの表では使っていない。本番の式に残っている口）
  //   offer.stream … 空気・裏番組・司会のくじの、乱数の流れの名前（本筋の乱数は引かない）
  //   bonus … 番組全体への上乗せ（%ポイント）：air 今年の空気に合う企画、repeat 去年と同じ企画。世代の取りこぼしの係数の後に足すので、この数がそのまま効く。
  //     repeat は 0（企画はルーレットで決まり、見本にもない。前の値は −1。式は残す）
  // =========================================================================
  const HEISEI = { genres: ['y90', 'y00', 'y10'], label: '90〜2010年代' };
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
      { id: 'tear', name: '涙と感動の名曲', rarity: 'SR', big: '演歌・歌謡曲×{times}', text: '演歌・歌謡曲が{odds}倍出て、力も{times}倍', who: ENKA_KAYO, rules: [{ kind: 'lure', odds: 3, who: ENKA_KAYO }, { kind: 'power', times: 1.5, who: ENKA_KAYO }] },
      { id: 'heisei', name: '平成リバイバル', rarity: 'R', big: '平成の歌×{times}', text: '90〜2010年代が{odds}倍出て、力も{times}倍', who: HEISEI, rules: [{ kind: 'lure', odds: 2, who: HEISEI }, { kind: 'power', times: 1.3, who: HEISEI }] },
      { id: 'next', name: '次世代ブレイク', rarity: 'SR', big: '初出場×{times}', text: '初出場の歌手は、力が{times}倍', who: ROOKIE, rules: [{ kind: 'power', times: 1.8, who: ROOKIE }] },
      { id: 'finale', name: '大トリ一本勝負', rarity: 'SSR', big: '大トリ{floor}', text: '大トリは{floor}が確定', who: null, rules: [{ kind: 'sure', at: ['ootori'], floor: 'SSR' }] },
      { id: 'longshot', name: '大穴まつり', rarity: 'SSR', big: '{rarity}が{odds}倍', text: '{rarity}の出る確率が{odds}倍', who: null, rules: [{ kind: 'rate', rarity: 'SSR', odds: 4 }] },
      { id: 'open', name: '歌い出し勝負', rarity: 'SR', big: '歌い出し{floor}', text: 'はじめの2組は{floor}以上が確定', who: null, rules: [{ kind: 'sure', at: ['opening1', 'opening2'], floor: 'SR' }] },
      { id: 'all', name: '全員が主役', rarity: 'R', big: '8組全員', text: '{rarity}が1組もいなければ、番組全体に +{value}', who: null, rules: [{ kind: 'without', rarity: 'N', value: 3 }] },
      { id: 'rivalry', name: '朱銀ガチ対決', rarity: 'R', big: '接戦×{times}', text: '朱組と銀組の接戦の上乗せが{times}倍', who: null, rules: [{ kind: 'close', times: 1.5 }] },
      { id: 'set', name: '豪華セット大作戦', rarity: 'SSR', big: '豪華セット', text: '演出とゲストのガチャが、全部{floor}以上', who: null, rules: [{ kind: 'sureStage', floor: 'SR' }] },
    ],
    // 司会（名前は架空）
    hosts: [
      { id: 'big', rarity: 'SSR', name: '大物司会者 天野まさる', short: '天野まさる', job: '大物司会者', ability: '生放送の帝王', text: '番組全体 +{value}', rules: [{ kind: 'all', value: 2.5 }], face: { hair: 1, hairColor: 0, eyes: 2, mouth: 1, extra: 3 }, color: 'enka' },
      { id: 'diva', rarity: 'SSR', name: '伝説の大女優 夜桜 麗華', short: '夜桜 麗華', job: '伝説の大女優', ability: '最後の花道', text: 'トリ・大トリに +{add}', rules: [{ kind: 'act', add: 10, at: ['tori', 'ootori'] }], face: { hair: 2, hairColor: 2, eyes: 0, mouth: 1, extra: 3 }, color: 'now' },
      { id: 'laugh', rarity: 'SSR', name: '国民的お笑い芸人 福笑い ゴロー', short: '福笑い ゴロー', job: '国民的お笑い芸人', ability: 'みんなを主役に', text: 'NとRの歌手に +{add}', rules: [{ kind: 'act', add: 4, who: { below: 'SR' } }], face: { hair: 5, hairColor: 4, eyes: 4, mouth: 2, extra: 0 }, color: 'y90' },
      { id: 'idol', rarity: 'SR', name: '元アイドル 月野', short: '月野', job: '元アイドル', ability: 'つかみの天才', text: '歌い出しの2組とイベントに +{add}', rules: [{ kind: 'act', add: 5, at: ['opening1', 'opening2', 'event'] }], face: { hair: 4, hairColor: 4, eyes: 1, mouth: 1, extra: 2 }, color: 'y20' },
      { id: 'actress', rarity: 'SR', name: '女優 白石のぞみ', short: '白石のぞみ', job: '女優', ability: '昭和の歌の語り部', text: '演歌・歌謡曲に +{add}', rules: [{ kind: 'act', add: 5, who: ENKA_KAYO }], face: { hair: 2, hairColor: 1, eyes: 1, mouth: 1, extra: 3 }, color: 'y00' },
      { id: 'doku', rarity: 'SR', name: '毒舌芸人 黒部', short: '黒部', job: '毒舌芸人', ability: '攻めたひと言', text: '{pct}%で番組全体 +{hit}、外すと −{miss}', rules: [{ kind: 'roll', prob: 0.5, hit: 4, miss: -1 }], face: { hair: 6, hairColor: 0, eyes: 3, mouth: 3, extra: 1 }, color: 'kayo' },
      { id: 'pop', rarity: 'R', name: '人気アナ 湊川ことり', short: '湊川ことり', job: '人気アナ', ability: '安定の進行', text: '番組全体 +{value}', rules: [{ kind: 'all', value: 0.7 }], face: { hair: 3, hairColor: 1, eyes: 1, mouth: 1, extra: 0 }, color: 'y10' },
      { id: 'twin', rarity: 'R', name: '双子の漫才師', short: '双子の漫才師', job: '漫才コンビ', ability: '中だるみ防止', text: '前半の山・つなぎに +{add}', rules: [{ kind: 'act', add: 4, at: ['first', 'bridge'] }], face: { hair: 0, hairColor: 1, eyes: 4, mouth: 1, extra: 0 }, color: 'y90' },
      { id: 'captain', rarity: 'R', name: '元スポーツ選手 早瀬 リク', short: '早瀬 リク', job: '元スポーツ選手', ability: '新人の応援団長', text: '初出場の歌手に +{add}', rules: [{ kind: 'act', add: 3, who: ROOKIE }], face: { hair: 5, hairColor: 0, eyes: 0, mouth: 1, extra: 0 }, color: 'y20' },
      { id: 'ana', rarity: 'N', name: '局アナ（若手）', short: '局アナ（若手）', job: '局アナ', ability: null, text: '能力なし', rules: [], face: { hair: 7, hairColor: 0, eyes: 0, mouth: 0, extra: 0 }, color: 'y10' },
      { id: 'anchor', rarity: 'N', name: '局アナ（中堅）', short: '局アナ（中堅）', job: '局アナ', ability: null, text: '能力なし', rules: [], face: { hair: 0, hairColor: 0, eyes: 0, mouth: 3, extra: 0 }, color: 'enka' },
      { id: 'weather', rarity: 'N', name: '気象予報士', short: '気象予報士', job: '朝の番組の人', ability: null, text: '能力なし', rules: [], face: { hair: 3, hairColor: 1, eyes: 0, mouth: 0, extra: 1 }, color: 'y00' },
    ],
    offer: { stream: 'plan' },
    bonus: { air: 1, repeat: 0 },
    // 今年の方針の1行（企画書15.5。view の policy.line）。企画を決めたら theme（{big} は企画の大きい字）、決める前は none。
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
  // 知らせだけの画面（企画書15.3「知らせだけの画面（『OK』『次へ』しか押せないもの）を止まる画面にしない」。docs/api.md 11.3 (r2)(r3)。
  // T-606。PO の判断 (4)(12)）。view の notice（{ only: true, holdSec } か null）を出す phase と、その phase のどの時か（when）。
  // when の意味と、1年の秒数（I5。yearSeconds が timing.noticeHold × 回数を足す）での数え方は uta.js の NOTICE_WHEN：
  //   done  … 本番で全員が歌ったあと（T-619。11.3 (r3) (b)。view の show.done）。回数は今年の本番で全員が歌ったかの 0 か 1
  // どの when でも、actions が [proceed] だけのときに限る（選択が要る画面は止める）
  // =========================================================================
  const notice = {
    phases: [
      { phase: 'show', when: 'done' }, // 本番の全員が歌ったあと（歌っている途中は perform を押す）
    ],
  };

  // =========================================================================
  // 履歴の文のひな形（docs/api.md 6節 eventClosed.summary・feedItem.text。T-103）
  // =========================================================================
  // 年表の短い形（企画書15.4。T-610）は「かっこの中と2文目から」を省く。だから、1文目のかっこの外だけで意味が変わらないように書く
  const feedTexts = {
    yearAir: '今年の空気：{air}。{rival}', // 年の始めの行（今年の空気と、裏番組の見出し）
    // 抽選を閉じたときの行（キーは phase。D-106。1つの抽選に1行）
    plan: '今年の企画は「{name}」に決まった',
    sponsor: 'スポンサーは{name}に決まった',
    host: '今年の司会は、{name}',
    cast: '出場する{count}組が決まった。大トリは{name}',
    stage: '演出は{stages}に決まった。{guest}',
    guestComes: '特別ゲストは{name}',
    guestNone: '特別ゲストは来ない',
    announce: '出場歌手{count}組を発表した', // M8（D-107 (a2)）：発表は年表の1行
    show: '本番が終わり、平均視聴率 {avg}%・{winner}', // 本番を閉じたとき。{avg} は平均視聴率（%）、{winner} は勝った組の言い方
    winners: { shu: '朱組の勝ち', gin: '銀組の勝ち', draw: '引き分け' }, // {winner} の言い方（組のキーと draw）
  };

  // 年の進行の画面に出す数（docs/api.md 7節）
  const yearView = {
    hotCount: 3, // hot：勢いのある歌手の人数（見本は3人）
  };

  // =========================================================================
  // 歌手のトラブル（企画書2節「勝手に起きるもの」、5節、10節「権利」、D-013）
  // =========================================================================
  const trouble = {
    // 中身（企画書10節「権利」：ここまでのぼかした言い方にとどめる）。M8（D-107 (a1)）から軽いものだけで、履歴の行になる。
    // prob は、起きたあとにどれかを引く確率（合計1）
    kinds: {
      light: [
        { key: 'tabloid', label: '週刊誌の報道', prob: 0.5 }, // 仮（M1 で決める）
        { key: 'agency', label: '事務所とのトラブル', prob: 0.5 }, // 仮（M1 で決める）
      ],
    },
    // 軽いトラブルで話題性が上がる幅（企画書2節「騒がれたぶん話題性が上がることも」）。両端を含む
    lightBuzzDelta: [0, 5], // 仮（M1 で決める）
    // 1日に prob の確率で、出場者の誰かに起きる。履歴だけ（週刊誌の報道は lightBuzzDelta だけ話題性が動く）
    light: {
      from: { month: 10, day: 10 }, // この日の翌日から、本番の前の日まで（T-802b。D-111 (3)）
      prob: 0.02, // 1日に起きる確率。仮（M1 で決める。見本の 2%）
    },
    // 履歴の文（企画書10節：言い方は「週刊誌の報道」「事務所とのトラブル」まで）。{name} 歌手、{before}・{after} 話題性
    texts: {
      tabloid: '{name}に週刊誌の報道', // 話題性が動かなかったとき
      tabloidBuzz: '{name}に週刊誌の報道。騒がれたぶん注目される（勢い {before}→{after}）',
      agency: '{name}に事務所とのトラブルの報道',
    },
  };

  // 見込みの言い方（docs/api.md 7節 outlook の暫定：low 厳しい・even 五分五分・high 届きそう。show.outlook が使う）
  const outlooks = [
    { key: 'low', label: '厳しい' },
    { key: 'even', label: '五分五分' },
    { key: 'high', label: '届きそう' },
  ];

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
    clamp: [5, 95], // 自局の視聴率を収める幅（%）。T-721 で 55 → 95：大きい上乗せが上限で切れると、見せた数がうそになる。仮
    // ---- 視聴率のしくみ（企画書4節）。自局の数字 ＝ 世代ごとの数字を、世代の重みで足したもの ----
    // 世代ごとの「見ている人の割合」の重み（合計1。大晦日の夜は上の世代ほど多く見ている）。仮
    generationWeights: { g10: 0.1, g20: 0.11, g30: 0.13, g40: 0.15, g50: 0.16, g60: 0.17, g70: 0.18 },
    // 土台（%）：放送開始の数字 start に、終わりまでに rise だけ上がる（後半ほど見ている人が多い）。
    // start は、抽選の上乗せ（gacha・plan の点）の分だけ下げて合わせた値（T-806 で 18 → 7.5。D-108。測り方は node tools/sim.mjs）。仮
    base: { start: 7.5, rise: 10 },
    // 歌手が出ている時間は、その歌手が届く世代の数字が上がる（企画書4節）。世代 g の上がり ＝ reach[g] ×（reachBase
    //   ＋（人気 − popularityMid）× popularityPer ＋（話題性 − buzzMid）× buzzPer）×（1 ＋ lateGain × 進み）。
    // popularityPer・buzzPer は、区切りA（M8）では 0：歌手の強さは珍しさの力（gacha.power）で決まる（D-108 (4)。T-805。前の値は 0.22・0.05）。
    // lateGain：後半ほど見ている人が多いので、同じ歌手でも後ろで歌うほど効く。仮
    singer: { reachBase: 7, popularityMid: 50, popularityPer: 0, buzzMid: 50, buzzPer: 0, lateGain: 0.5 },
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
    //   世代 g の届き方 ＝ 本番に出る出場者の reach[g] の合計。
    //   世代 g の足りなさ ＝ max(0, need − 届き方) ÷ need（0〜1。届き方が need 以上なら 0、だれも届かなければ 1 に近い）。
    //   係数 ＝ max(floor, 1 − strength × 7世代の足りなさの合計)。全世代が need 以上なら 1（下げない）。
    //   自局の数字（世代ごとの数字を generationWeights で足したもの）に掛け、clamp に収める。他局の数字にはかけない。乱数を引かない。
    //   世代の重みはかけない（どの世代を取りこぼしても同じだけ下がる。重みは自局の数字を足すときに入っている）。
    //   strength を 0 にすると係数はいつも 1（T-112 までの式と同じ視聴率）。
    //   T-117 の測り方（node tools/sim.mjs --n 1000、ほかは初期値）：strength 0 で I3 の差 −0.36、0.3 で ＋0.22、0.6 で ＋0.78、0.9 で ＋1.25、1.2 で ＋1.61。
    //   初期値 0.9 は I3 に届く値。仮（T-113 から合わせる）
    //   T-113（調整1）と、その続き（H-019 の PO の仮の判断）で 0.9 → 1.4
    //   T-602（企画書15.1。D-066）：出場が12 → 8組になり、どの世代も届き方が約3分の2になるので、need を出場の数に比例させた
    //   （2.0 × 出場の数 ÷ 12 の ±0.15。8組なら 1.18〜1.48）。真ん中の 1.33 では I4（5年続投）が 31.5%（1000人）と下の端だったので、
    //   幅の中で 1.2 にした。strength・floor は変えない。
    //   T-805（D-107 (a3)・D-111 (1)）：引いた顔ぶれだけで決まる不利になるので、区切りA では strength を 0 にして止める（式は残す。前の値は 1.4）。B で戻すか決める
    shortfall: { need: 1.2, strength: 0, floor: 0.5 },
    // 接戦ボーナス（企画書4節：後半、2つの組の得点差が小さいほど、全世代の数字が上がる。見本 max(0, 6 − 差) × 進み）。
    // ボーナス ＝ max(0, range − その組のあとの得点差) × per × 企画と司会の決まり close の times（plan.js。T-721）×（その組の番号 ＋ 1）÷ 出場者の数。仮
    close: { range: 8, per: 0.8 },
    // 他局の裏番組（企画書4節：お笑い、格闘技、ドラマの一挙放送など。すべて架空）。時間帯ごとの数字（%）を points（時刻 at は0時からの分）で持ち、
    // あいだは直線でつなぐ。組み方や出来では変わらない。見本の RIVALS と startLive の rival(min) の式から30分ごとに写した。仮
    // T-117（D-026）から、本番ではこの数字に、その年の強さ（下の rivalYear）を足す
    // ura … その局が今年の目玉になった年の見出しと、自局から取っていく数字（企画書16.9「裏番組も毎年ちがう」。docs/api.md 12.10。どの局が目玉かは plan.js の rivalOf）：
    //   gens の世代（省けば全部）の数字から、until（0時からの分。省けば終わりまで）まで drain（%ポイント）を引く。guard の時間は取られない（reach：その世代に強く届く
    //   歌手の時間、hit：1組ごとの上乗せ（show.actBoost）のある歌手の時間）。文の {drain}・{until}（時）は数で埋める。
    //   引くのは世代ごとの数字からで、世代の取りこぼしの係数の前（式は show.js の uraDrain。T-722）。仮（T-723 で決める）
    //   区切りA（M8。D-110）では drain を 0 にして効き目を止める（式は残す）。前の値は r1 1.5・r2 3・r3 1.5。B で戻すか決める
    rivals: [
      {
        key: 'r1',
        name: 'あおぞら放送「笑って年越し」',
        ura: { label: '裏は大御所のお笑い特番', text: '50代以上が −{drain}。その世代に強く届く歌手の時間は取られない', gens: ['g50', 'g60', 'g70'], drain: 0, guard: 'reach' },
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
        ura: { label: '裏は若者向けの格闘特番', text: '10代・20代が −{drain}。その世代に強く届く歌手の時間は取られない', gens: ['g10', 'g20'], drain: 0, guard: 'reach' },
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
        ura: { label: '裏は話題のドラマ一挙放送', text: '{until}時まで、どの世代も −{drain}。上乗せのある歌手の時間は取られない', until: 21 * 60, drain: 0, guard: 'hit' },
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
    // 本番の前の見込み（show.outlook。乱数を引かない）。出来を期待値にして（接戦ボーナスと目玉は入れない）
    // 視聴率の式で出した平均と、今年の目標の差が high 以上なら high、even 以上なら even、それより下は low（キーは outlooks）。
    // 接戦ボーナスと目玉の分（本番の平均で、この期待値より約1.8ポイント高く出る）を見込まない物差しなので、境目は低めにした。
    // T-108 の試し（シード1〜600、actions の先頭で進めた年）：差が −1.0 以上の年は目標に届いた割合が約7割以上、−2.5〜−1.0 は約3〜6割、−2.5 未満は約1割以下。仮
    outlook: { high: -1.0, even: -2.5 },
    // 画面に出す言葉。extras は view の show.extras（{name} は司会の名前）
    texts: {
      extras: {
        host: '司会：{name}',
        // T-722（企画書16.9）：番組全体への上乗せ（{value} は %ポイント）。roll・rollMiss の {host} は当たり外れのある司会の短い名前、ura の {label} は裏番組の見出し
        air: '今年の空気に合う企画（全体 +{value}）',
        repeat: '去年と同じ企画（全体 −{value}）',
        roll: '{host}が大当たり（全体 +{value}）',
        rollMiss: '{host}は空回り（全体 −{value}）',
        // T-805（docs/api.md 13.7）：番組全体に効く能力（gacha.abilities の all）。{name} は歌手
        ability: '{name}の「{label}」（全体 +{value}）',
        // T-806：企画の条件・司会の能力・演出とゲスト・スポンサーの約束を守れなかった分
        theme: '企画「{name}」（全体 +{value}）',
        hostAll: '司会の{name}（全体 +{value}）',
        stage: '{name}（全体 +{value}）',
        promise: '{name}の約束を守れず（全体 −{value}）',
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
    targetStart: 34.5, // 1年目の視聴率の目標（%）。仮（M8 での決め直しは T-806・T-816）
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
    // 決め方（D-028「1つに偏りすぎない」・D-031）：目標に届いた年の差（rivalDiff）の、S 約85%・A 約70%・B 約40%・C 約17% 点に置き、0.5 刻みに丸める。
    //   いまの値は T-154 で測ったもの（M7 までの流れ）。M8 で本番の数字が変わったら、同じ決め方で測り直す。仮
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
  // 1年の秒数 ＝ 歩みの回数 × 進み方の秒数 ＋ イベントの知らせ ＋ 本番 ＋ 結果。
  // すべて仮（見本 docs/mock/screen-flow.html の秒数。M4 の演出で実際の長さに合わせる）
  // T-409（M4 の仕上げ）：実機の返事（docs/qa/device-check.md）がまだないので、値は変えず新しいキーも足していない（PO の判断）。
  // 値は tests/engine/config.test.js が固定する（宿題 H-046 (1)）。変えるときはそのテストも直し、I5 を測り直す
  // =========================================================================
  const timing = {
    month: 1.1, // 月ごとの1歩（見本の MODE_MS.month 1100ms）
    week: 0.8, // 週ごとの1歩（見本の MODE_MS.week 800ms）
    day: 0.65, // 日ごとの1歩（見本の MODE_MS.day 650ms）
    eventFlash: 1.0, // イベントの知らせ（見本の「イベント発生」の 1000ms）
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
    effectKeys: ['eventFlash', 'gradeSpin', 'reelStagger'],
    // リールが2本以上のとき、1本目が止まってから次のリールが止まるまで（見本の 280ms）。gradeSpin の中に収める
    // （yearSeconds の式に足さない。docs/api.md 9.5節）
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
    // ---- T-112 で足したもの（docs/api.md 9.5節。src/engine/sim.js の playRun・stats が読む） ----
    // 1年のうちに apply する回数の上限（無限ループの歯止め。ゲームの数値ではない。ふつうの1年は約35回）。超えたら ended: 'cap'
    yearStepCap: 5000,
    // 企画書12節 I4「5年以上続投できるプレイの割合」の「5年」。在任年数（RunSummary.years）がこれ以上のプレイを数える。
    // tests/engine/sim-goals.test.mjs が企画書の表の数と照らす
    surviveYears: 5,
    ticketsOver: 10, // 企画書12節 I7「余りすぎ」：年の終わりの引き直し券が、この枚数以上。仮（T-816 で決める）
    // 抽選の演出の秒（企画書12節 I5。引き直しも1回ごとに数える）。画面の長さ（src/ui/draw.js の ROLL_MS・SWEEP_MS・LINE_MS など、src/ui/screen-draw.js の
    // HOST_CUT_MS・OOTORI_SHAKE_MS・GUEST_SHAKE_MS）を写した、測るためだけの数。画面は読まない。
    // 画面の長さを変えたら、ここも直す（tests/engine/draw-seconds-t816.test.mjs が画面の長さと照らす）。リストは珍しさの並び（N・R・SR・SSR）。
    //   wheel：ルーレット1回（回る 3.4 ＋ 間 0.25）　host：司会1回。引き直しも同じ（光が走る 1.8 ＋ 間 0.1。SSR はカットイン 1.6）
    //   one：歌手・演出・ゲストの、1つだけの引き直し（光る 0.45。SSR はカットイン 1.9）
    //   8組・3つをまとめて引く ＝ set（始め 0.3 ＋ 終わり 0.4 ＋ 最後の1つが長く光る分：大トリ 0.5、特別ゲスト 0.8）＋ 1つごとに many（光る 0.2 ＋ 開いてから 0.22。SSR はカットイン 1.9）
    drawSeconds: {
      wheel: 3.65,
      host: [1.9, 1.9, 1.9, 3.5],
      one: [0.45, 0.45, 0.45, 2.35],
      set: { cast: 1.2, stage: 1.5 },
      many: [0.42, 0.42, 0.42, 2.32],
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
    momentumKinds,
    ambient,
    feedKinds,
    calendar,
    plan,
    notice, // T-606（企画書15.3。docs/api.md 11.3 (r2)）
    feedTexts,
    yearView,
    trouble,
    outlooks,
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
