'use strict';
// 企画書17.7 の「仮の正」の見本 docs/mock/gacha-3.html から書き写した表（持ち主：qa。T-805 の検証）。テストではない（`.test.js` で終わらない）。
// 実装（src/engine/）の config や式は読まずに、見本の SINGERS・C・AB・POS の字と数を写した。値を決め直したら（区切りB）、決定に合わせてここも直す。
// 向きの言い方は、企画書17.9 (6)（◎○△ の記号は画面から全部なくし、「合う」「合わない」の言葉で書く。D-137・D-139）。見本の字と違うのはそこだけ。

// ジャンル（見本の GENRE の並び。歌手の g）
const GENRES = ['enka', 'kayo', 'y90', 'y00', 'y10', 'y20', 'now'];
// 珍しさ（弱い順。見本の RARE）
const RARE = ['N', 'R', 'SR', 'SSR'];
// もとの力（C.pow）、向きの倍率 合わない・どちらでもない・合う（C.fit）、夏フェス1位（C.fest）
const POWER = [3, 6, 10, 16];
const FIT = [0.5, 1, 1.5];

// ポジション（POS）：名前、短い注、重み、向き（0=合わない 1=どちらでもない 2=合う）。g はジャンルの番号、ap は出場回数、k は珍しさの番号
const vet = (g, ap, k) => (ap > 2 ? 2 : ap || k === 3 ? 1 : 0); // トリ・大トリ：出場3回以上の大物が合う、初出場は合わない（SSRは別）
const young = (g) => (g > 4 ? 2 : g > 1 ? 1 : 0);
const POSITIONS = [
  { name: '歌い出し1', note: '若い曲が合う', w: 1, fit: young },
  { name: '歌い出し2', note: '若い曲が合う', w: 1, fit: young },
  { name: '前半の山', note: '90・2000年代が合う', w: 1, fit: (g) => (g === 2 || g === 3 ? 2 : 1) },
  { name: 'つなぎ', note: 'だれでもよい', w: 1, fit: () => 1 },
  { name: 'イベント', note: '今どきの曲が合う', w: 1, fit: (g) => (g > 3 ? 2 : g > 1 ? 1 : 0) },
  { name: '終盤', note: '演歌・歌謡が合う', w: 1, fit: (g) => (g < 2 ? 2 : g < 4 ? 1 : 0) },
  { name: 'トリ', note: '大物が合う・1.2倍', w: 1.2, fit: vet },
  { name: '大トリ', note: '大物が合う・1.5倍', w: 1.5, fit: vet },
];

// 特殊能力（AB）。R 以上だけが持つ。add(i)：その場所で足す、luck：[当たる確率, 当たり, 外れ]、wild：どのポジションでも合う、tk：引き直し券、all：番組全体
const ABILITIES = {
  closer: { label: '大トリの貫禄', text: 'トリ・大トリで +6', add: (i) => (i > 5 ? 6 : 0) },
  clutch: { label: '本番で化ける', text: '本番で50%の確率で +10', luck: [0.5, 10, 0] },
  erratic: { label: 'ムラがある', text: '本番で +12 か −4', luck: [0.5, 12, -4] },
  scandal: { label: 'お騒がせ', text: '80%で +6、20%で −8', luck: [0.8, 6, -8] },
  youth: { label: '若者に刺さる', text: '歌い出し・イベントで +6', add: (i) => (i < 2 || i === 4 ? 6 : 0) },
  broad: { label: 'お茶の間の顔', text: 'どのポジションでも合う', wild: true },
  planner: { label: '段取り上手', text: '出ると引き直し券 +1枚', tk: 1 }, // 見本の表のキーは「堅実で安い」で、画面の名前は段取り上手
  soughtAfter: { label: '引く手あまた', text: '番組全体 +0.7', all: 0.7 },
};

// 名物歌手16組（SINGERS の行）：[名前, ジャンルの番号, 珍しさの番号, 出場回数, 能力]
const STARS = [
  ['黒潮 剛平', 0, 3, 14, 'closer'], ['水琴 しぐれ', 0, 2, 3, 'clutch'],
  ['笑窪 まどか', 1, 3, 10, 'broad'], ['堅田 みのる', 1, 2, 4, 'planner'], ['空模様シスターズ', 1, 2, 0, 'erratic'],
  ['シルバーラグーン', 2, 3, 7, 'closer'], ['騒木 タケル', 2, 2, 2, 'scandal'], ['普段着ドライブ', 2, 2, 1, 'planner'],
  ['ポカポカ日曜日', 3, 3, 6, 'broad'], ['灯野 ルイ', 3, 2, 0, 'clutch'],
  ['ミント彗星', 4, 3, 2, 'soughtAfter'], ['波線 ハルカ', 4, 2, 0, 'erratic'],
  ['夜更かし同盟', 5, 3, 1, 'youth'], ['ゴシップキャンディ', 5, 2, 0, 'scandal'],
  ['まいにちスニーカー', 6, 2, 0, 'youth'], ['旬野 ミライ', 6, 3, 0, 'soughtAfter'],
];

// 名物歌手でない歌手の珍しさ（D-107 (a5)・docs/api.md 13.3：0回 N、1回から R、大御所（6回から）SR）
const rarityByAppearances = (ap) => (ap >= 6 ? 2 : ap >= 1 ? 1 : 0);
const round1 = (x) => Math.round(x * 10) / 10;

module.exports = { GENRES, RARE, POWER, FIT, POSITIONS, ABILITIES, STARS, rarityByAppearances, round1 };
