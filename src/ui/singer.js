// 歌手の印とくわしく見るシート（T-604。企画書15.2・15.2a・15.5、docs/api.md 11.2・11.6・11.7 (u2)）。
// 画面に共通の部品で、どれも view の singer をそのまま描くだけ（数値もルールも作らない。UC2）。
//
// 部品（T-618・T-605・T-610・T-613 で使う）
// - ui.singerFace(singer, opts)：顔（8bit のドット絵の小さな正方形。inline SVG）。view の face の番号から描く。外部の画像は使わない。
//     色はジャンルのキー（クラス g-<genre>。色の値は src/styles/singer.css）。同じ番号・同じジャンルなら同じ絵（同じ SVG の中身）。
//     opts.size：'s'（24px。印の中）・'m'（40px。一覧の行）・'l'（56px。シート）。目印 svg.sface[data-face="髪-髪の色-目-口-飾り"]
// - ui.singerTag(singer, opts)：ひと目の印 span.stag[data-stag]＝顔・ジャンルの印（genreShort）・ランク（rank）・持ち味の札（trait.short）・
//     企画に合えば「★企画」。目印 data-sid（歌手の id）・data-genre・data-rank・data-trait・data-themefit。
//     opts.narrow：狭い画面の形（顔・ジャンルの印・ランク まで。企画書15.2a。T-605 の本番のグラフ・結果の表。高さの小さい画面の発表・曲順の行）。
//     opts.face === false：顔を印の中に入れない（行の左に大きな顔を別に置くとき。顔の数は名前の数と同じにする）。
//     opts.booked：声がけした歌手なら枠の札（span.sg-booked[data-booked="<枠のキー>"]。字は config.booking.slots[].short。前の「声」の字は CSS）を
//       足す（T-709。7U1：打診・発表・曲順・本番の一覧の行）。opts.slot：枠のキーを渡して札を足す（声がけ会議の途中。booked はまだ無い）
//     opts.surged：今年急上昇した歌手（singer.surged）なら「話題」の札（ui.surgedChip）を足す（T-710。打診）
//     opts.fate：引退・活動自粛の短い札（ui.fateChip。T-712）。true なら全部、'last' ならラストステージだけ（曲順・本番）
//     opts.nominee：契約したスポンサーが指名した歌手（singer.nominatedBy）なら指名の札（ui.nomineeChip。src/ui/binds.js）を「★企画」のうしろに
//       足す（T-713。声がけ会議・打診・シート）。true なら「指名」、'full' なら「○○の指名」
// - ui.singerSheet(v, singerId)：くわしく見るシートの中身（パネル）を作って返す（開け閉めはしない）
// - ui.singerInfo：シートの開け閉め。open(id)・close()・openId()・queue(id)（見本用：次の flush で開く）・flush()（画面の render の最後に呼ぶ）。
//     開くと #app の最後に .sg-sheet-wrap を足し、裏の画面に inert を付け、裏の主ボタン（[data-primary]）を押せなくする。
//     閉じた直後（ui.notice.tapGuardMs まで。ui.notice.tooSoon）は、下の画面のタップを受けない：「閉じる」の二度押しの2回目が、同じ場所に
//     ある下の主ボタンに当たって進まないように（回434-1。シートを開ける全部の画面で同じ。シートの外を押して閉じたときも）。
//     離れた所の「i」だけは受ける（ねらって別の歌手を見に行くタップで、進む操作ではない。ui.notice と同じ考え）
//     閉じるのは「閉じる」（シートの主ボタン）とシートの外（地の部分）の1タップ。開け閉めはエンジンに何も出さない（state は変わらない。11.6）
//     footWith(fn)（T-710）：画面がシートの「閉じる」の上に中身を足す。fn(view, singerId) → { node, top, onClose } か null（足さない。画面ごとに1つずつ足せる）。
//     top（T-719）は、送る中身の先頭に足す（打診の頼み方）。
//     onClose はシートを閉じたときに1回呼ぶ
// - ui.singerInfoButton(singerId)：「i」のボタン（44px 以上。button.sg-info[data-info]）。押すとシートを開く
// - ui.listTagNarrow()：発表・曲順の行の印を狭い形にするか（高さが ui.LIST_FULL_MIN_H より小さいか、幅が ui.LIST_FULL_MIN_W より小さい画面。T-605 の直し・T-712）
// 画面の決まり（T-605）：歌手の名前だけを出す要素には data-sname（歌手の id）を付け、同じ歌手の印（singerTag）をそばに置く
// （自己テスト src/ui/selftest-singer.js が全画面で、名前と同じ字の要素に data-sname があり、名前・印・顔の歌手が同じかを見る。
// エンジンが作る文の中の名前には付けない＝宿題 H-062 (2)）。印の形（full・narrow）は場所ごとに決め、selftest-singer.js の PLACES に書く。
// シートを開けるのは止まる画面（打診・発表・曲順・トラブル）だけ。本番（show）は自動で進むので印だけ（T-605）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // ---- 顔（ドット絵） ----
  // 12×12 の升目。字は色のクラス（px-<字>。色の値は singer.css）：b 地（ジャンル）・c 服（ジャンル）・s 肌・h 髪（hc-<髪の色>）・
  // e 目・m 口・g 眼鏡・p 頬・y 耳飾り・k 黒い小物・w 銀の小物。'.' は塗らない（下の層が見える）
  var GRID = 12;
  var BASE = [
    '............',
    '............',
    '............',
    '....ssss....',
    '...ssssss...',
    '...ssssss...',
    '...ssssss...',
    '...ssssss...',
    '....ssss....',
    '.....ss.....',
    '..cccccccc..',
    '.cccccccccc.',
  ];
  // 部品ごとの形（並びが番号。数は config.singer.faceParts と同じ。行は {行の番号: 字の並び}）
  var HAIR = [
    { 2: '....hhhh....', 3: '...hhhhhh...', 4: '...h....h...' }, // 0 短髪
    { 1: '....hhhhh...', 2: '...hhhhhhh..', 3: '...hhhhhh...', 4: '...h........' }, // 1 リーゼント
    { 2: '....hhhh....', 3: '...hhhhhh...', 4: '..hh....hh..', 5: '..h......h..', 6: '..h......h..', 7: '..h......h..', 8: '..hh....hh..', 9: '..hh....hh..' }, // 2 長い髪
    { 2: '...hhhhhh...', 3: '..hhhhhhhh..', 4: '..hhh..hhh..', 5: '..h......h..', 6: '..h......h..', 7: '..hh....hh..' }, // 3 おかっぱ
    { 2: '....hhhh....', 3: '...hhhhhh...', 4: '.hhh....hhh.', 5: '.hh......hh.', 6: 'hh........hh', 7: 'h..........h' }, // 4 ふたつ結び
    { 0: '....h..h....', 1: '...hh.hhh...', 2: '..hhhhhhhh..', 3: '...hhhhhh...', 4: '...h....h...' }, // 5 とげとげ
    { 3: '...h....h...', 4: '...h....h...', 5: '...h....h...' }, // 6 坊主（横だけ）
    { 2: '...hhhhhh...', 3: '..hhhhhhhh..', 4: '..hhhhh..h..', 5: '..h......h..', 6: '..h.........' }, // 7 流した前髪
  ];
  var EYES = [
    { 5: '....e..e....' }, // 0 点
    { 5: '....e..e....', 6: '....e..e....' }, // 1 縦長
    { 5: '...ee..ee...' }, // 2 細目
    { 5: '...eeeeee...', 6: '...ee..ee...' }, // 3 サングラス
    { 4: '...ee..ee...', 5: '....e..e....' }, // 4 太い眉
    { 5: '...ee..e....', 6: '.......e....' }, // 5 片目つむり
  ];
  var MOUTH = [
    { 8: '.....mm.....' }, // 0 小さな口
    { 7: '....m..m....', 8: '.....mm.....' }, // 1 笑顔
    { 7: '.....mm.....', 8: '.....mm.....' }, // 2 歌う口
    { 8: '....mmmm....' }, // 3 一文字
    { 7: '....hhhh....', 8: '.....mm.....' }, // 4 口ひげ（髪の色）
  ];
  var EXTRA = [
    {}, // 0 なし
    { 5: '...g.gg.g...' }, // 1 眼鏡
    { 7: '...p....p...' }, // 2 頬の赤み
    { 7: '..y......y..' }, // 3 耳飾り
    { 1: '...kkkkkk...', 2: '..k......k..', 3: '..k......k..', 4: '.kk......kk.', 5: '.kk......kk.' }, // 4 ヘッドホン
    { 7: '..........w.', 8: '.........ww.', 9: '.........k..', 10: '........k...' }, // 5 マイク
  ];
  var PART_KEYS = ['hair', 'hairColor', 'eyes', 'mouth', 'extra'];
  var SIZES = { s: 24, m: 40, l: 56 }; // 顔の大きさ（px。升目の2の倍数にして、ドットの大きさをそろえる）

  function partNo(face, key, count) {
    var n = face && Number.isFinite(Number(face[key])) ? Math.floor(Number(face[key])) : 0;
    return ((n % count) + count) % count;
  }

  // face の番号を字の並び（"髪-髪の色-目-口-飾り"）にする。face がなければ ''
  ui.faceCode = function (face) {
    if (!face || typeof face !== 'object') return '';
    return PART_KEYS.map(function (k) { return String(face[k]); }).join('-');
  };

  // 升目を塗る（下の層から順に重ねる）。戻りは GRID 行の配列（1行は GRID 個の色のキー。null は地）
  function paint(face) {
    var grid = [];
    for (var y = 0; y < GRID; y++) {
      var row = [];
      for (var x = 0; x < GRID; x++) row.push('b');
      grid.push(row);
    }
    var hc = face ? 'h' + partNo(face, 'hairColor', Dopa.config.singer.faceParts.hairColor) : 'h0';
    function layer(rows) {
      Object.keys(rows).forEach(function (k) {
        var line = rows[k];
        for (var x = 0; x < GRID; x++) {
          var ch = line.charAt(x);
          if (ch === '.' || !ch) continue;
          grid[Number(k)][x] = ch === 'h' ? hc : ch;
        }
      });
    }
    var base = {};
    BASE.forEach(function (line, i) { base[i] = line; });
    layer(base);
    if (face) {
      var parts = Dopa.config.singer.faceParts;
      layer(HAIR[partNo(face, 'hair', Math.min(parts.hair, HAIR.length))]);
      layer(EYES[partNo(face, 'eyes', Math.min(parts.eyes, EYES.length))]);
      layer(MOUTH[partNo(face, 'mouth', Math.min(parts.mouth, MOUTH.length))]);
      layer(EXTRA[partNo(face, 'extra', Math.min(parts.extra, EXTRA.length))]);
    }
    return grid;
  }

  // 属性の値に使う字（ジャンルのキーなど）を英数字と - だけにする（SVG は文字列から作るので）
  function safe(v) {
    return String(v === null || v === undefined ? '' : v).replace(/[^A-Za-z0-9-]/g, '');
  }

  // SVG は文字列から作る（HTML の解析が SVG の要素にする。名前空間の URL を成果物に書かない＝外部参照の検査に通す）
  // 同じ顔・大きさの絵は使い回す（年表は1歩ごとに描き直すので、毎回作ると重い）
  var faceCache = {};
  ui.singerFace = function (s, opts) {
    var o = opts || {};
    var sizeKey = SIZES[o.size] ? o.size : 's';
    var size = SIZES[sizeKey];
    var face = s && s.face && typeof s.face === 'object' ? s.face : null;
    var genre = safe(s && s.genre);
    var cacheKey = [sizeKey, genre, ui.faceCode(face), safe(s && s.id)].join('|');
    if (faceCache[cacheKey]) return faceCache[cacheKey].cloneNode(true);
    var grid = paint(face);
    // 同じ色の横の並びを1つの rect にする（行ごと）。地（b）は全体を1枚で先に塗る
    var rects = ['<rect class="px-b" x="0" y="0" width="' + GRID + '" height="' + GRID + '"></rect>'];
    for (var y = 0; y < GRID; y++) {
      var x = 0;
      while (x < GRID) {
        var c = grid[y][x];
        var end = x + 1;
        while (end < GRID && grid[y][end] === c) end++;
        if (c !== 'b') {
          var cls = c.charAt(0) === 'h' ? 'px-h hc-' + c.slice(1) : 'px-' + c;
          rects.push('<rect class="' + cls + '" x="' + x + '" y="' + y + '" width="' + (end - x) + '" height="1"></rect>');
        }
        x = end;
      }
    }
    var box = document.createElement('span');
    box.innerHTML = '<svg class="sface sface-' + sizeKey + ' g-' + (genre || 'none') + '" viewBox="0 0 ' + GRID + ' ' + GRID + '" width="' + size + '" height="' + size +
      '" shape-rendering="crispEdges" aria-hidden="true" focusable="false" data-face="' + safe(ui.faceCode(face)) + '" data-genre="' + genre + '" data-sid="' + safe(s && s.id) + '">' + rects.join('') + '</svg>';
    faceCache[cacheKey] = box.firstChild;
    return box.firstChild.cloneNode(true);
  };

  // ---- 声がけの枠の札（T-709。7U1。企画書16.2） ----
  // span.sg-booked[data-booked="<枠のキー>"]。字は枠の short だけ（前の「声」は CSS）。枠がなければ null
  function slotOf(key) {
    return key ? findBy(Dopa.config.booking.slots, 'key', key) : null;
  }
  ui.slotBadge = function (key) {
    var slot = slotOf(key);
    return slot ? el('span', { class: 'sg-booked', 'data-booked': slot.key, 'data-nowrap': true, text: slot.short }) : null;
  };

  // ---- 今年の話題の札（T-710。企画書16.4。D-079）：今年急上昇した歌手（view の singer.surged） ----
  // span.sg-surged[data-surged]。full なら「今年の話題」、狭い所は「話題」
  ui.surgedChip = function (s, full) {
    return s && s.surged ? el('span', { class: 'sg-surged', 'data-surged': s.id, 'data-nowrap': true, text: full ? '今年の話題' : '話題' }) : null;
  };

  // ---- 出演交渉の当たり（T-718。企画書16.8）：当たった歌手に、本番で足される数の札 ----
  // span.sg-hit[data-hit="<上乗せ>"]「当たり +2.5」。0 なら null。せまい所では「たり」（.hit-wide）を省く
  ui.hitChip = function (boost) {
    return boost ? el('span', { class: 'sg-hit', 'data-hit': String(boost), 'data-nowrap': true }, ['当', el('span', { class: 'hit-wide', text: 'たり' }), el('span', { class: 'hit-num', text: ' +' + Math.round(boost * 10) / 10 })]) : null;
  };

  // ---- 引退・活動自粛の札（T-712。企画書16.5・16.7。D-082〜D-084） ----
  // ui.fateOf(s)：その歌手のいまを1つだけ返す（なければ null）。活動自粛は打診のあとの手当てを決めるまで lastStage が立ったままなので、先に見る
  //   suspended 活動自粛 ／ last この番組がラストステージ ／ away 引退するが、この番組には出ない ／ retiring 引退を宣言した（最後の舞台は未定）／ rumor 引退のうわさ
  // ui.fateChip(s, short)：札 span.sg-fate[data-fate]。short なら短い字（狭い所・ほかの札と並ぶ所）
  var FATE = {
    suspended: { label: '活動自粛', short: '自粛', head: '活動自粛', text: '週刊誌の報道を受けて休んでいる。今年は出られない' },
    last: { label: 'ラストステージ', short: 'ラスト', head: '引退', text: '今年で引退。この番組がラストステージ（視聴率が大きく上がる）' },
    away: { label: '今年で引退', short: '引退', head: '引退', text: '今年で引退。最後の舞台はほかの場に決まった' },
    retiring: { label: '今年で引退', short: '引退', head: '引退', text: '今年で引退。最後の舞台は未定' },
    rumor: { label: '引退のうわさ', short: '引退？', head: '引退', text: 'うわさがある（今年が最後かも）' },
  };
  ui.fateOf = function (s) {
    if (!s) return null;
    return s.suspended ? 'suspended' : s.lastStage ? 'last' : s.retireAway ? 'away' : s.retiring ? 'retiring' : s.farewellHint ? 'rumor' : null;
  };
  ui.fateChip = function (s, short) {
    var key = ui.fateOf(s);
    return key ? el('span', { class: 'sg-fate f-' + key, 'data-fate': key, 'data-nowrap': true, text: short ? FATE[key].short : FATE[key].label }) : null;
  };

  // ---- ひと目の印 ----
  ui.singerTag = function (s, opts) {
    var o = opts || {};
    var narrow = !!o.narrow;
    var trait = !narrow && s.trait ? s.trait : null;
    var theme = !narrow && !!s.themeFit;
    var kids = [];
    if (o.face !== false) kids.push(ui.singerFace(s, { size: 's' }));
    kids.push(el('span', { class: 'sg-genre g-' + s.genre, 'data-nowrap': true, text: s.genreShort }));
    if (s.rank) kids.push(el('span', { class: 'sg-rank', 'data-nowrap': true, text: s.rank }));
    if (trait) kids.push(el('span', { class: 'sg-trait', 'data-nowrap': true, text: trait.short }));
    if (theme) kids.push(el('span', { class: 'sg-theme', 'data-nowrap': true, text: '★企画' }));
    if (o.nominee && s.nominatedBy) kids.push(ui.nomineeChip(s.nominatedBy, o.nominee === 'full')); // T-713
    // 声がけの枠の札（T-709。7U1）：opts.booked が true なら今年声をかけた枠（singer.booked）、opts.slot なら渡した枠（声がけ会議の途中）
    var slotKey = o.slot || (o.booked ? s.booked : null);
    if (slotKey) kids.push(ui.slotBadge(slotKey));
    if (o.fate && ui.fateOf(s) && (o.fate === true || o.fate === ui.fateOf(s))) kids.push(ui.fateChip(s, true));
    if (o.surged && s.surged) kids.push(ui.surgedChip(s));
    return el('span', {
      class: 'stag' + (narrow ? ' narrow' : ''),
      'data-stag': narrow ? 'narrow' : 'full',
      'data-sid': s.id,
      'data-genre': s.genre,
      'data-rank': s.rank || '',
      'data-trait': trait ? trait.key : null,
      'data-themefit': theme ? '1' : null,
    }, kids);
  };

  // ---- 一覧の行の印の形（T-605 の直し。回317-1） ----
  // 発表（組の行）・曲順（各行）は8組を送らずに全部見せる（完了条件5・6U3）。高さが LIST_FULL_MIN_H より小さい画面では、行の印を
  // 狭い形（顔・ジャンルの印・ランク）にし、行を低くする（持ち味の札・★企画は「i」のシートで見る）。高さのある画面は全部の印（full）。
  // 切り替えは描くときの高さで決める（描いたあとに高さが変わっても描き直さない）。画面の数（UC6）で、ゲームの数ではない
  var LIST_FULL_MIN_H = 740;
  ui.LIST_FULL_MIN_H = LIST_FULL_MIN_H;
  // T-712：幅320 の高い画面（320×740 など）は、升と行の幅が足りずに中身がはみ出すので、高さによらず狭い形にする
  var LIST_FULL_MIN_W = 340;
  ui.LIST_FULL_MIN_W = LIST_FULL_MIN_W;
  ui.listTagNarrow = function () {
    return (Number(globalThis.innerHeight) || 0) < LIST_FULL_MIN_H || (Number(globalThis.innerWidth) || 0) < LIST_FULL_MIN_W;
  };

  // ---- くわしく見るシート ----
  function findBy(list, key, id) {
    for (var i = 0; i < (list || []).length; i++) if (list[i][key] === id) return list[i];
    return null;
  }

  // T-726：相手のいない企画（favors が空）の年は null（行を出さない）
  // 今年の企画に合うか（view の themeFit と policy.theme。企画会議の最中は選んでいる企画＝plan.themes の picked）の文
  ui.singerThemeText = function (v, s) {
    var t = v.policy && v.policy.theme ? v.policy.theme : null;
    if (!t && v.plan && v.plan.themes) t = findBy(v.plan.themes, 'picked', true);
    if (!t) return Dopa.config.plan.policyTexts.none;
    if (t.favors === '' || t.fitCount === null) return null;
    return (s.themeFit ? '合う' : '合わない') + '：' + t.name + (t.favors ? '（' + t.favors + '）' : '');
  };

  // 出場回数の文（格とあわせて出す）
  ui.singerTierText = function (s) {
    return s.tierLabel + '（出場 ' + s.appearances + '回）';
  };

  // 相性の種類のラベル（config の字）
  function relationKind(kind) {
    var k = findBy(Dopa.config.singer.relations.kinds, 'key', kind);
    return k ? k.label : kind;
  }

  var STAT_ROWS = [
    { key: 'popularity', label: '人気' },
    { key: 'skill', label: '歌唱力' },
    { key: 'buzz', label: '勢い' },
    { key: 'stability', label: '安定度' },
  ];

  function row(label, value, key, cls) {
    return el('div', { class: 'sg-row' + (cls ? ' ' + cls : '') }, [
      el('dt', { class: 'sg-dt', 'data-nowrap': true, text: label }),
      el('dd', { class: 'sg-dd', 'data-k': key }, Array.isArray(value) ? value : [String(value)]),
    ]);
  }

  // 声がけの行（T-709。企画書16.3）：声がけ会議の途中なら、その歌手の声がけ料と残り（view.booking.rows の札）。約束したあとは枠の名前（singer.booked）
  function bookedText(v, s) {
    var r = v.booking ? v.booking.rows.map(function (x) { return findBy(x.cards, 'singerId', s.id); }).filter(Boolean)[0] : null;
    if (r) return ui.fmt.money(r.cost) + '（いま ' + ui.fmt.money(r.deposit) + '＋発表 ' + ui.fmt.money(r.rest) + '）';
    var slot = slotOf(s.booked);
    return slot ? slot.label + 'の約束済み' : null;
  }

  // 出演交渉で当たった歌手の行（singer.hit）
  function hitText(hit) {
    var tier = findBy(Dopa.config.booking.tiers, 'key', hit.tier);
    return tier.label + 'で当たり。本番で、歌っている時間の視聴率が +' + Math.round(hit.boost * 10) / 10;
  }

  // foot（T-710）：「閉じる」の上に足す中身、top（T-719）：送る中身の先頭に足す中身（なければ null）
  ui.singerSheet = function (v, singerId, foot, top) {
    var s = findBy(v.singers, 'id', singerId);
    if (!s) return null;
    var stars = STAT_ROWS.map(function (r) {
      var val = s[r.key];
      var rank = s.ranks ? s.ranks[r.key] : null;
      return el('div', { class: 'sg-stat', 'data-stat': r.key }, [
        el('span', { class: 'sg-stat-label', 'data-nowrap': true, text: r.label }),
        el('span', { class: 'sg-bar' }, [el('span', { class: 'sg-bar-fill', style: 'width:' + Math.max(0, Math.min(100, val)) + '%' })]),
        el('strong', { class: 'sg-stat-num', 'data-nowrap': true, text: String(val) }),
        rank ? el('span', { class: 'sg-stat-rank', 'data-nowrap': true, text: rank }) : null,
      ]);
    });
    var gens = Dopa.config.generations;
    var reach = el('div', { class: 'sg-reach', 'aria-hidden': 'true' }, s.reach.map(function (r, i) {
      return el('span', { class: 'sg-reach-col' }, [
        el('span', { class: 'sg-reach-bar' }, [el('span', { class: 'sg-reach-fill', style: 'height:' + Math.round(Math.max(0, Math.min(1, r)) * 100) + '%' })]),
        el('span', { class: 'sg-reach-gen', 'data-nowrap': true, text: gens[i] ? gens[i].label.replace('代', '') : '' }),
      ]);
    }));
    var rels = (s.relations || []).map(function (r) {
      var o = findBy(v.singers, 'id', r.singerId);
      return el('li', { class: 'sg-rel rel-' + r.kind, 'data-rel': r.singerId }, [
        el('span', { class: 'sg-rel-kind', 'data-nowrap': true, text: relationKind(r.kind) }),
        o ? ui.singerTag(o, { narrow: true }) : null,
        el('span', { class: 'sg-rel-who' }, [
          el('strong', { class: 'sg-rel-name', 'data-name': o ? 'clip' : null, 'data-sname': o ? o.id : null, text: o ? o.name : r.singerId }),
          el('span', { class: 'sg-rel-why', text: '（' + r.label + '）' }),
        ]),
      ]);
    });
    var trait = s.trait;
    var fate = ui.fateOf(s) ? FATE[ui.fateOf(s)] : null;
    return el('section', { class: 'sg-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': s.name + 'のくわしい中身', 'data-sheet': s.id }, [
      el('header', { class: 'sg-head' }, [
        ui.singerFace(s, { size: 'l' }),
        el('div', { class: 'sg-head-main' }, [
          el('h3', { class: 'sg-name', 'data-name': 'sheet', 'data-sname': s.id, text: s.name }),
          el('p', { class: 'sg-head-tags' }, [
            ui.singerTag(s, { face: false, booked: true, surged: true, fate: true, nominee: true }), // T-710：声がけの枠と今年の話題も
            s.star ? el('span', { class: 'sg-star', 'data-star': '1', 'data-nowrap': true, text: '名物歌手' }) : null,
          ]),
        ]),
      ]),
      el('div', { class: 'scroll sg-body' }, [
        top || null,
        el('p', { class: 'sg-blurb', 'data-k': 'blurb', text: s.blurb }),
        trait
          ? el('div', { class: 'sg-traitbox', 'data-trait': trait.key }, [
            el('p', { class: 'sg-trait-head' }, [
              el('span', { class: 'sg-dt', 'data-nowrap': true, text: '持ち味' }),
              el('strong', { class: 'sg-trait-label', 'data-k': 'traitLabel', text: trait.label }),
            ]),
            el('p', { class: 'sg-trait-text', 'data-k': 'traitText', text: trait.text }),
          ])
          : null,
        el('dl', { class: 'sg-dl' }, [
          row('ジャンル', s.genreLabel, 'genre'),
          row('格', ui.singerTierText(s), 'tier'),
          row('ランク', (s.rank || '−') + '（人気のランク）', 'rank'),
        ]),
        el('div', { class: 'sg-stats' }, stars),
        el('dl', { class: 'sg-dl' }, [
          row('届く世代', s.reachLabel, 'reach', 'sg-row-reach'),
        ]),
        reach,
        el('dl', { class: 'sg-dl' }, [
          row('ギャラの相場', ui.fmt.money(s.fee), 'fee'),
          s.surged ? row('今年の話題', '本番に出ると視聴率が上がる。トリ・大トリなら大きく上がる', 'surged', 'hot') : null, // T-710（企画書16.4）
          fate ? row(fate.head, fate.text, 'fate', 'fate') : null, // T-709（うわさ）・T-712
          bookedText(v, s) ? row('声がけ', bookedText(v, s), 'booked') : null,
          s.hit ? row('出演交渉', hitText(s.hit), 'hit', 'hot') : null, // T-718
          ui.nomineeText(v, s.id) ? row('指名', ui.nomineeText(v, s.id), 'nominee', 'nominee') : null, // T-713（企画書15.2・15.6）
          ui.singerThemeText(v, s) ? row('今年の企画', ui.singerThemeText(v, s), 'theme', s.themeFit ? 'fit' : null) : null,
        ]),
        el('div', { class: 'sg-rels' }, [
          el('p', { class: 'sg-dt sg-rels-head', 'data-nowrap': true, text: '仲よし・不仲' }),
          rels.length ? el('ul', { class: 'sg-rel-list' }, rels) : el('p', { class: 'sg-rel-none', 'data-k': 'relNone', text: 'なし' }),
        ]),
      ]),
      el('div', { class: 'actions sg-foot' }, [
        foot || null,
        el('button', { type: 'button', class: 'primary sg-close', 'data-primary': true, 'data-close': '1', text: '閉じる', onclick: closeByTap }),
      ]),
    ]);
  };

  // ---- 開け閉め（画面だけの操作。エンジンに何も出さない） ----
  var info = { id: null, node: null, queued: null, held: [], foots: [], onClose: null, closedAt: null, closedAtXY: [0, 0], guarded: null };
  var SAME_PLACE_PX = 44; // 閉じたタップとこれより離れていれば、二度押しの2回目ではない（タップする場所の大きさと同じ）

  function root() {
    return document.getElementById('app');
  }

  function release() {
    var r = root();
    if (r) {
      for (var i = 0; i < r.children.length; i++) r.children[i].removeAttribute('inert');
      r.removeAttribute('data-sheet-open');
    }
    info.held.forEach(function (b) {
      b.disabled = false;
      b.removeAttribute('data-sheet-held');
    });
    info.held = [];
  }

  // 指かマウスのタップ（detail が 1 以上）で閉じる。キーボードと式の click() では、二度押しが下の画面に届かないので守りを入れない
  function closeByTap(e) {
    ui.singerInfo.close();
    if (!e || !(e.detail > 0)) return;
    info.closedAt = globalThis.performance.now();
    info.closedAtXY = [e.clientX, e.clientY];
  }

  // 閉じた直後の守り：#app（画面を描き直しても同じ要素）で、下の画面に届く前に止める。開き直したシートの中のタップは止めない
  function guardTaps(r) {
    if (info.guarded === r) return;
    info.guarded = r;
    r.addEventListener('click', function (e) {
      if (info.closedAt === null || !ui.notice.tooSoon(info.closedAt, e)) return;
      if (info.node && info.node.contains(e.target)) return;
      var far = Math.max(Math.abs(e.clientX - info.closedAtXY[0]), Math.abs(e.clientY - info.closedAtXY[1])) > SAME_PLACE_PX;
      if (far && e.target.closest && e.target.closest('[data-info]')) return;
      e.preventDefault();
      e.stopPropagation();
    }, true);
  }

  ui.singerInfo = {
    open: function (singerId) {
      ui.singerInfo.close();
      var r = root();
      if (!r || !ui.app.state) return null;
      guardTaps(r);
      var v = Dopa.engine.view(ui.app.state);
      var extra = info.foots.reduce(function (x, fn) { return x || fn(v, singerId); }, null);
      var panel = ui.singerSheet(v, singerId, extra ? extra.node : null, extra ? extra.top : null);
      if (!panel) return null;
      info.onClose = extra ? extra.onClose : null;
      // 裏の画面：押せる主ボタンを押せなくし（閉じたら戻す）、画面ごと inert にする（6U4）
      var prim = r.querySelectorAll('[data-primary]');
      for (var i = 0; i < prim.length; i++) {
        if (prim[i].disabled) continue;
        prim[i].disabled = true;
        prim[i].setAttribute('data-sheet-held', '1');
        info.held.push(prim[i]);
      }
      for (var k = 0; k < r.children.length; k++) r.children[k].setAttribute('inert', '');
      var wrap = el('div', { class: 'sg-sheet-wrap' + (ui.still ? ' still' : ''), 'data-sheet-wrap': singerId }, [
        // シートの外（地）を押しても閉じる
        el('div', { class: 'sg-backdrop', 'data-backdrop': '1', onclick: closeByTap }),
        panel,
      ]);
      r.appendChild(wrap);
      r.setAttribute('data-sheet-open', singerId);
      info.id = singerId;
      info.node = wrap;
      return wrap;
    },
    close: function () {
      if (info.node && info.node.parentNode) info.node.parentNode.removeChild(info.node);
      if (info.node || info.held.length) release();
      info.node = null;
      info.id = null;
      var done = info.onClose;
      info.onClose = null;
      if (done) done();
    },
    footWith: function (fn) {
      info.foots.push(fn);
    },
    closeByTap: closeByTap, // 足した中身のボタンで閉じるとき（二度押しの守りも「閉じる」と同じ）
    // 最後にタップで閉じた時刻（performance.now。まだなら null）と、その守りをやめる（どちらも自己テストが使う）
    closedAt: function () {
      return info.closedAt;
    },
    endGuard: function () {
      info.closedAt = null;
    },
    // いま開いているシートの歌手（描き直しで消えていれば null）
    openId: function () {
      if (info.node && !info.node.isConnected) {
        info.node = null;
        info.id = null;
        info.held = [];
      }
      return info.id;
    },
    // 見本：次の flush（画面の render の最後）で開く歌手
    queue: function (singerId) {
      info.queued = singerId;
    },
    flush: function () {
      var id = info.queued;
      info.queued = null;
      info.node = null;
      info.id = null;
      info.held = [];
      info.onClose = null;
      if (id) ui.singerInfo.open(id);
    },
  };

  // 新しいゲームでは開きかけを捨てる
  ui.onNewGame(function () {
    info.queued = null;
    info.closedAt = null;
  });

  ui.singerInfoButton = function (singerId) {
    return el('button', {
      type: 'button',
      class: 'sg-info',
      'data-info': singerId,
      'aria-label': 'くわしく見る',
      onclick: function (e) {
        if (e && e.stopPropagation) e.stopPropagation();
        ui.singerInfo.open(singerId);
      },
    }, [el('span', { class: 'sg-info-i', 'aria-hidden': 'true', text: 'i' })]);
  };
})();
