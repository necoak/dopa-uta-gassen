// 画面 order・show（曲順の発表・本番。T-209。企画書2節「1年の流れ」・4節「視聴率のしくみ」・11節、
// docs/api.md 4節・4.1節・5節（swap・perform・proceed）・6節（performed）・7節の order・show、9.5節の秒数。D-015）。
// どちらも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。押せるかどうかは actions() で決める。
// - order：出る順（位置の名前・時刻・組・名前）、急な話の時刻（guestAt）、見込み（outlook.label）、約束を守る・破るの見込み（T-711。
//   order.adjust・adjustCost・leftAfterBreaks（枠を破られて降りる社の協賛も引いた残り。T-713）・slots[].surgedBoost）。▲▼で隣の組と入れ替える（swap { a, b }。a < b。ui.findActionWith で
//   actions() から引く）。そのまま「決めて先へ」で進める（最少1タップ。調整があるときだけ2回押し）
// - show：本番は自動で進む（D-015）。config.timing の秒数ごとに perform を出す（最初の1組は showOpen、そのあとは perform 秒）。
//   止める・早送りは年の進行と同じ状態（app.js の ui.pace）。全員のあと（done）は主ボタン「結果へ」（proceed）。
//   T-620：全員のあとは知らせだけの画面（view の notice.only。docs/api.md 11.3 (r3) (b)）。最後の組のリールが止まって勝ち組を発表した
//   画面で待ちを始め、触らずに notice.holdSec 秒か、画面を押せば結果の画面へ進む（ui.notice。src/ui/fx.js）
//   見本と ?screen= で開いたときは止めて開く（UC5。タイマーを動かさない）
// - 分ごとの視聴率のグラフは SVG の折れ線（外部の資源なし）。軸の文字は HTML で重ねる（SVG を縦横別に伸ばすので、文字を SVG に置かない）
// 見出しは ui.eventHead（order）、主ボタンの行は ui.primaryRow、見本の作り方は ui.drive・ui.at・ui.findSeed（src/ui/app.js）。
// 見た目は src/styles/show.css
// T-605（企画書15.2・15.2a）：曲順の行は印（full）を付け、名前と印の欄を押すとくわしく見るシート（止まる画面）。本番は狭い形の印
// （いまの組の札・次の組・出来の一覧）だけで、シートは開かない（自動で進むので、開くボタンを置かない）
// T-605 の直し（回317-1）：高さが ui.LIST_FULL_MIN_H より小さい画面では、曲順の行の印を狭い形（顔・ジャンルの印・ランク）にし、
// 行の高さを▲▼のボタンの高さ（44px）まで詰め、見出しの説明の文を出さない（画面の根に .rows-narrow）。8組を送らずに全部見せる
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 画面だけの数（UC6。ゲームの数ではない）
  var PRESET_TRIES = 200; // 見本を探すシードの数
  var BREAK_GAP = 4; // 降りる社の箱（T-714）と、いちばん下の行のすき間（px）
  var MID_AFTER = 6; // 見本 show:mid：この組数が歌ったあと（完了条件「6組目のあと」）
  var EXTRAS_ALL_MIN_H = 700; // 本番の番組の札を全部出す高さ（これより低い画面は1段だけ。グラフを高くする show.css の min-height と同じ）
  // グラフの縦の幅（%。T-726）：いままでに描いた線（自局と他局）と目標が入る、10 刻みの幅。ふつうの年は CHART_BASE で動かず（低い数字の年でも平らに見えない）、
  // 上の端まで CHART_ROOM より近づいたら、そのときだけ 10 ずつ広げる（これから先の数字を、幅から読めないように）
  var CHART_BASE = [10, 50];
  var CHART_ROOM = 2;
  var CHART_STEP = 10;
  var CHART_W = 1000; // SVG の座標の幅（viewBox。preserveAspectRatio none で枠に合わせて伸ばす）
  var CHART_H = 600; // SVG の座標の高さ
  var STEP_CAP = 20000; // 見本を作るときに1回に出す操作の上限（止まらない作りの見張り。app.js の DRIVE_CAP と同じ役）

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  function singerOf(v, id) {
    for (var i = 0; i < v.singers.length; i++) if (v.singers[i].id === id) return v.singers[i];
    return null;
  }

  function teamLabel(v, key) {
    for (var i = 0; i < v.teams.length; i++) if (v.teams[i].key === key) return v.teams[i].label;
    return key;
  }

  // ======================================================================
  // order（曲順の発表）
  // ======================================================================
  // T-711（企画書16.2〜16.4。D-077〜D-080）：約束を守るか、今年の話題をトリ・大トリに割り込ませるかを迷う画面
  // - 行の左に位置の名前（slots[].slotKey。声がけの枠でない位置は名前なし）。約束の枠どおりの位置にいる歌手は、位置の札が緑の「声」の札を
  //   兼ねる（ui.slotOnChip と同じ考え）。枠から動いた歌手（slotKey が booked と違う）は行を赤くし、名前の下に「約束 大トリ」の赤い札
  // - 上の箱（.od-deal）は左が「得」（見込み・今年の話題の上乗せ）、右が「払う」。
  //   左：曲順がはじめのままなら話題の歌手の上乗せ（surgedBoost）。変えたあとは（ボタンでも▲▼でも）、上乗せの合計のはじめの順（約束の順。
  //   base）からの差し引き（data-diff）と、いちばん変わった話題の歌手の名前。増えなければ「上乗せ 増えない」（回434-1）。
  //   右は次の3つのどれか（data-deal）：
  //     keep：約束どおりで払うものなし／ go：話題の歌手をトリ・大トリへ1回で入れ替えるボタン（▲▼を何度も押さなくてよい。数字は押したあとの
  //     上乗せの合計−いまの合計。増えないボタンは出さず、どちらも増えないか、もう合計が動いていれば keep）／
  //     pay：order.adjust があるとき。調整費・残り・機嫌の下がり（エンジンの見込みのまま）
  //   箱の高さはどれでも同じ（入れ替えても、行と▲▼が指の下で動かない）
  // - 確定：order.adjust がなければ1タップのまま。あれば2回押し（主ボタンに data-confirm。1回目は描き直さずに箱と字を変えるだけ、
  //   すぐの二度押しは ui.notice.tooSoon で受けない、ほかを押すとやめる）。左に「約束に戻す」（data-restore。1回で全部の歌手を枠に戻す）
  // - 曲順を変えた（約束に戻す・トリへ・大トリへ・▲▼）直後のタップは、描き直して指の下に来た「1タップで決まる」主ボタンや、次の歌手を
  //   動かす「トリへ」「大トリへ」に当たっても受けない（movedAt。同じ ui.notice.tooSoon。打診の取り消しの直後と同じ考え）。2回押しの主ボタンは、当たっても確かめが出るだけで、
  //   続けて押しても1回目の守り（ask.at）で決まらないので止めない
  // - T-712（企画書16.5・16.7。D-082 (2)）：上乗せは、今年の話題（surgedBoost）とラストステージ（lastStageBoost）を足して数える（boostOf）。
  //   打診で呼んだラストステージの歌手は、はじめの順で大トリに立つ＝**はじめから調整がある**（pushOf）。そのときの箱は、左にその歌手の
  //   上乗せと「○○が大トリ」、高い画面は上の行に「○○のラストステージのため」、右は払うもの。「約束に戻す」は2行目に「大トリを△△へ」
  //   （押すと、大トリを約束の歌手に返す。調整費は消え、トリ・大トリの分の上乗せを失う）。戻したあとは「大トリへ」で1回でもとに戻せる。
  //   はじめから調整があるときも、合計の増える入れ替えがあれば、払うものの右に1つだけ出す（.od-pay.with-go）
  // - H-073：はじめの順と合計が同じで、新しい調整もない入れ替えは、動かす前と同じ形のまま（差し引きを出さない）
  // - 急な話の時刻は見出しの上の行（1行増やさない。H-066）
  var orderKeep = { top: null }; // 入れ替えたあとに一覧の送り位置を戻す（画面の中だけ）
  var ask = { on: false, at: 0, queued: false, root: null }; // 調整の確定の確かめ。at：1回目の時刻、root：画面の根、queued：次に描いたとき1回目を押した形にする（見本）
  var movedAt = null; // 曲順を変えて描き直した時刻（主ボタンの二度押しの守り）
  // この年のはじめの順の上乗せと調整：{ key, ids（並び）, boost（歌手の id → 上乗せ）, adjust（動いたことになる歌手の id） }。曲順の画面を最初に描いたとき（見本は動かす前）に
  // 覚える。続きの保存は年の始めだけなので、曲順の途中から始まることはない
  var base = null;
  ui.onNewGame(function () {
    orderKeep.top = null;
    movedAt = null;
    base = null;
    ask.on = false;
    ask.queued = false;
  });

  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }

  function slotShort(key) {
    var s = key ? findBy(Dopa.config.booking.slots, 'key', key) : null;
    return s ? s.short : null;
  }

  // 約束の枠から動いているか（曲順の確定の前も、本番の途中も同じ見分け方）
  function isAway(slot) {
    return !!slot.booked && slot.booked !== slot.slotKey;
  }

  // 位置の札：slotKey の短い名前。約束の枠どおりの歌手なら、枠の札（data-booked）を兼ねて緑の「声」にする。名前のない位置は null
  function posChip(slot, cls) {
    var text = slotShort(slot.slotKey);
    if (!text) return null;
    var kept = !!slot.booked && !isAway(slot);
    return el('span', { class: 'pos-chip ' + cls + (kept ? ' kept' : ''), 'data-pos': slot.slotKey, 'data-booked': kept ? slot.booked : null, 'data-nowrap': true, text: text });
  }

  // イベント枠で、いまそこにいる歌手が企画に合う（featureFit）ときの印（★企画の札の代わり。効き目が出る）
  function fitChip(o, i) {
    return o.featureFit && i === o.featureIndex ? el('span', { class: 'fit-chip', 'data-feature': '1', 'data-nowrap': true }, ['★', el('span', { class: 'fit-word', text: '効く' })]) : null;
  }

  // 1回のタップで曲順を変える（actions() の swap を順に出す）。送り位置は残す
  function reorder(pairs) {
    var box = document.querySelector('.od-list');
    orderKeep.top = box ? box.scrollTop : null;
    for (var i = 0; i < pairs.length; i++) {
      var p = pairs[i];
      if (!ui.act(ui.findActionWith('swap', { a: Math.min(p[0], p[1]), b: Math.max(p[0], p[1]) }))) return;
    }
    ui.route();
    movedAt = now();
  }

  // 「約束に戻す」：約束の枠にいない歌手を、1組ずつ自分の枠の位置へ入れ替える（1組ごとに必ず1組は戻るので、行の数より多くは回らない）
  function restorePairs(o) {
    var slots = o.slots.map(function (s) { return { key: s.slotKey, booked: s.booked }; });
    var out = [];
    for (var i = 0; i < slots.length; i++) {
      for (var j = 0; j < slots.length; j++) {
        if (!slots[i].key || slots[j].booked !== slots[i].key || i === j) continue;
        out.push([i, j]);
        var b = slots[i].booked;
        slots[i].booked = slots[j].booked;
        slots[j].booked = b;
      }
    }
    return out;
  }

  function swapButton(label, mark, a, b) {
    var action = a >= 0 ? ui.findActionWith('swap', { a: a, b: b }) : null;
    return el('button', {
      type: 'button',
      class: 'od-move',
      'data-swap': a + ':' + b,
      'aria-label': label,
      disabled: !action,
      text: mark,
      onclick: function () { reorder([[a, b]]); },
    });
  }

  // 当たりの札で名前が切れる行は、「当たり」を「当」にする。それでも切れれば「i」を省く（欄のどこを押してもシートは開く）、数を省く（シートにある）、
  // 名前の字を詰める、の順に、名前が全部見えるまで
  function fitHits(list) {
    Array.prototype.forEach.call(list.querySelectorAll('.od-name-line'), function (line) {
      if (!line.querySelector('.sg-hit')) return;
      var name = line.querySelector('.od-name');
      ['short', 'no-i', 'bare', 'dense'].forEach(function (c) { if (textCut(name)) line.classList.add(c); });
    });
  }

  function orderRow(v, o, slot, i, moved, narrow) {
    var s = singerOf(v, slot.singerId);
    var tori = i === o.ootoriIndex ? 'ootori' : i === o.toriIndex ? 'tori' : null;
    var n = o.slots.length;
    var away = isAway(slot);
    var nominee = ui.slotNominee(v, slot.singerId);
    var pos = posChip(slot, 'od-pos');
    if (pos && tori) pos.setAttribute('data-tori', tori);
    // T-605：真ん中は 名前 ／ 印（顔・ジャンルの印・ランク・持ち味の札・★企画。低い画面は狭い形）で、1つのボタン（押すとくわしく見るシート。
    // 名前の右の小さな「i」が目印）。印のうしろに、動いた歌手の約束の枠・今年の話題と上乗せ・イベント枠の効き目
    var tag = null;
    var fit = null;
    if (s) {
      tag = ui.singerTag(s, { narrow: narrow, booked: away, surged: true, fate: 'last' });
      // 上乗せの数は「話題」「ラスト」の札の中に入れる（札と数字が別の行に分かれない）
      [['[data-surged]', slot.surgedBoost], ['[data-fate]', slot.lastStageBoost]].forEach(function (z) {
        if (z[1]) (tag.querySelector(z[0]) || tag).appendChild(el('span', { class: 'od-boost', 'data-boost': String(z[1]), 'data-nowrap': true, text: ui.fmt.points(z[1]) }));
      });
      fit = fitChip(o, i);
      if (fit) tag.appendChild(fit);
      // T-714：枠を求められた指名の歌手の「指名」（動いても残る）。枠どおりのあいだは、入る所では「→大トリ」と求められた枠も書く
      if (nominee) tag.insertBefore(ui.nomineeChip(nominee.sponsorId), tag.querySelector('.sg-booked, .sg-fate, .sg-surged, .fit-chip')).appendChild(el('span', { class: 'od-nom-to', text: '→' + slotShort(nominee.slot) }));
    }
    var marks = (nominee ? 1 : 0) + (away ? 1 : 0) + (s && s.surged ? 1 : 0) + (slot.lastStage ? 1 : 0) + (fit ? 1 : 0);
    var main = s
      ? el('button', {
        type: 'button',
        class: 'od-main od-who',
        'data-info': s.id,
        'aria-label': s.name + 'をくわしく見る',
        // シートを開いても、確定の確かめ（1回目）は残す（画面の根の「ほかを押すとやめる」に届けない）
        onclick: function (e) {
          if (e && e.stopPropagation) e.stopPropagation();
          ui.singerInfo.open(s.id);
        },
      }, [
        el('span', { class: 'od-name-line' }, [
          el('span', { class: 'od-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name }),
          ui.hitChip(slot.hitBoost), // T-718：出演交渉の当たり（名前の右。入らなければ fitHits が「たり」を省く）
          el('span', { class: 'sg-info-i od-i', 'aria-hidden': 'true', text: 'i' }),
        ]),
        el('span', { class: 'od-tag-line' }, [tag]),
      ])
      : el('span', { class: 'od-main' }, [el('span', { class: 'od-name', 'data-name': 'clip', text: slot.singerId })]);
    return el('li', {
      class: 'od-row team-' + slot.team + (moved ? ' moved' : '') + (tori ? ' is-' + tori : '') + (s && s.surged ? ' hot' : '') + (slot.lastStage ? ' last' : '') + (away ? ' away' : '') + (fit ? ' fits' : '') + (nominee ? ' nominated' : '') + (marks ? ' marked' : '') + (marks > 1 ? ' busy' : '') + (marks > 2 ? ' full' : ''),
      'data-index': i,
      'data-singer': slot.singerId,
      'data-away': away ? slot.booked : null,
      'data-nominee-slot': nominee ? nominee.slot : null,
    }, [
      el('span', { class: 'od-left' }, [
        pos,
        el('span', { class: 'od-when' }, [
          el('span', { class: 'chip od-team team-' + slot.team, 'aria-label': teamLabel(v, slot.team), 'data-nowrap': true, text: teamLabel(v, slot.team).charAt(0) }),
          el('span', { class: 'od-time', 'data-nowrap': true, text: slot.timeLabel }),
        ]),
      ]),
      main,
      swapButton('ひとつ前へ', '▲', i - 1, i),
      swapButton('ひとつ後ろへ', '▼', i, i + 1 < n ? i + 1 : -1),
    ]);
  }

  // ---- 今年の話題とラストステージの上乗せの合計（回434-1・T-712）：view の slots[] の値を足すだけ（位置でいくらになるかはエンジンが決める） ----
  function boostOf(x) {
    return x.surgedBoost + x.lastStageBoost;
  }
  function closingOf(x) {
    return x.surgedClosing || x.lastStageClosing;
  }
  // 打診で呼んだラストステージの歌手が、約束の歌手の枠（大トリ）に立っているか：{ x（その歌手の枠）, back（動いた約束の歌手の id） } か null
  function pushOf(o) {
    for (var i = 0; i < o.slots.length; i++) {
      var x = o.slots[i];
      var a = x.lastStage && !x.booked && x.slotKey ? findBy(o.adjust, 'slot', x.slotKey) : null;
      if (a) return { x: x, back: a.singerId };
    }
    return null;
  }
  function adjustKey(o) {
    return o.adjust.map(function (a) { return a.singerId; }).sort().join(' ');
  }
  // 見せる桁（config.rating.decimals）に丸める。増えたか減ったかは、この丸めた数で比べる（浮動小数の端で「+0.0pt」を増えたと数えない）
  function roundPoints(v) {
    var p = Math.pow(10, Dopa.config.rating.decimals);
    return Math.round(v * p) / p || 0;
  }
  function boostSum(o) {
    return o.slots.reduce(function (n, x) { return n + boostOf(x); }, 0);
  }

  // はじめの順を覚える（同じプレイの同じ年の、同じ顔ぶれなら覚え直さない）
  function noteBase(v) {
    var ids = v.order.slots.map(function (x) { return x.singerId; });
    var key = [ui.app.state.seed, v.year].concat(ids.slice().sort()).join(' ');
    if (base && base.key === key) return base;
    base = { key: key, ids: ids, boost: {}, adjust: adjustKey(v.order) };
    v.order.slots.forEach(function (x) { base.boost[x.singerId] = boostOf(x); });
    return base;
  }

  // はじめの順での位置（動かしても、箱に出す歌手の順を変えない。H-073）
  function baseAt(x) {
    return base ? base.ids.indexOf(x.singerId) : 0;
  }

  // はじめの順からの差し引き。はじめのまま（か、合計も調整もはじめと同じ。H-073）なら null。{ value（合計の差し引き）, who（差し引きの向きに、いちばん上乗せの変わった話題の歌手の枠） }
  function boostChange(o, from) {
    if (o.slots.every(function (x, i) { return x.singerId === from.ids[i]; })) return null;
    var was = from.ids.reduce(function (n, id) { return n + from.boost[id]; }, 0);
    var value = roundPoints(boostSum(o) - was);
    if (value === 0 && adjustKey(o) === from.adjust) return null;
    var gain = function (x) { return (boostOf(x) - from.boost[x.singerId]) * (value < 0 ? -1 : 1); };
    var who = o.slots.filter(function (x) { return boostOf(x) > 0; }).sort(function (a, b) { return gain(b) - gain(a); })[0] || null;
    return who ? { value: value, who: who } : null;
  }

  // トリ・大トリへ1回で入れ替えると上乗せの合計が増える、話題かラストステージの歌手：{ x（枠）, i（位置）, gos: [{ to, label, action, gain, costs }] }。
  // 入れ替えた形をエンジンに作らせて、その view の合計と adjust（調整費がかかるか）を見る（state は変えない。画面で決まりを計算しない）。
  // 増えない入れ替え（行き先に別の話題の歌手がいるなど）は入れない。だれも増えなければ null。2組いれば、自分の約束のない歌手を先に
  // only：その歌手だけを見る（「約束に戻す」のあと、もとに戻すとき）
  function hotToMove(o, only) {
    var now = boostSum(o);
    var list = o.slots.map(function (x, i) { return { x: x, i: i }; }).filter(function (z) { return boostOf(z.x) > 0 && !closingOf(z.x) && (!only || z.x.singerId === only); }).sort(function (a, b) { return baseAt(a.x) - baseAt(b.x); });
    list = list.filter(function (z) { return !z.x.booked; }).concat(list.filter(function (z) { return !!z.x.booked; }));
    for (var k = 0; k < list.length; k++) {
      var i = list[k].i;
      var gos = [[o.toriIndex, 'トリ'], [o.ootoriIndex, '大トリ']].map(function (t) {
        var action = t[0] === null ? null : ui.findActionWith('swap', { a: Math.min(i, t[0]), b: Math.max(i, t[0]) });
        if (!action) return null;
        var after = Dopa.engine.view(Dopa.engine.apply(ui.app.state, action).state).order;
        return { to: t[0], label: t[1], gain: roundPoints(boostSum(after) - now), costs: after.adjust.length > 0 };
      }).filter(function (g) { return g && g.gain > 0; });
      if (gos.length) return { x: list[k].x, i: i, gos: gos };
    }
    return null;
  }

  // withName：払うものの右に1つだけ出すとき（だれを動かすかの行がないので、ボタンの中に名前を入れる）
  function goButton(o, hot, name, go, withName) {
    var plus = ui.fmt.points(go.gain);
    return el('button', {
      type: 'button',
      class: 'od-go',
      'data-goto': o.slots[go.to].slotKey,
      'data-pair': hot.i + ':' + go.to,
      'data-plus': String(go.gain),
      'aria-label': name + 'を' + go.label + 'へ（いまの' + go.label + 'と入れ替え。視聴率 ' + plus + (go.costs ? '。調整費がかかる' : '') + '）',
      onclick: function () { reorder([[hot.i, go.to]]); },
    }, withName ? [
      el('span', { class: 'od-go-name', 'data-name': 'clip', text: name + 'を' }),
      el('span', { class: 'od-go-to', 'data-nowrap': true }, [go.label + 'へ', el('span', { class: 'od-go-plus', 'data-costs': go.costs ? '1' : null, text: plus })]),
      go.costs ? el('span', { class: 'od-go-cost', 'data-nowrap': true, text: '＋調整費' }) : null,
    ] : [
      el('span', { class: 'od-go-to', 'data-nowrap': true, text: go.label + 'へ' }),
      el('span', { class: 'od-go-plus', 'data-costs': go.costs ? '1' : null, 'data-nowrap': true }, go.costs
        ? [plus, el('span', { class: 'od-go-dot', text: '・' }), '調整費']
        : [el('span', { class: 'od-wide', text: 'さらに' }), plus]),
    ]);
  }

  // 機嫌が下がる歌手：1組なら名前、2組からは数（どの行かは赤い行で分かる。狭い箱で名前を途中で切らない）
  function moodWho(v, o) {
    return o.adjust.length > 1 ? '赤い行の' + o.adjust.length + '組' : singerOf(v, o.adjust[0].singerId).name;
  }

  // 「得」の中身：「話題」の札と数、だれの話題か、（高い画面だけ）ほかの話題の歌手か、何とくらべた数か
  // push：打診で呼んだラストステージの歌手が大トリに立っている（main がその歌手）
  function gainLines(main, hots, change, asking, nameOf, push) {
    var value;
    if (!change) value = ['視聴率 ', ui.fmt.points(boostOf(main))];
    else if (change.value > 0) value = ['さらに ', ui.fmt.points(change.value)];
    else if (change.value < 0) value = ['視聴率 ', ui.fmt.points(change.value)];
    else value = asking ? ['上乗せ ', ui.fmt.points(0)] : ['上乗せ ', '増えない'];
    var big = change ? change.value > 0 : closingOf(main);
    var lines = [
      el('span', { class: 'od-gain-head' + (big ? ' big' : ''), 'data-gain': main.singerId, 'data-nowrap': true }, [
        main.lastStage ? el('span', { class: 'sg-fate f-last', text: 'ラスト' }) : el('span', { class: 'sg-surged', text: '話題' }),
        el('span', { class: 'od-gain-value' + (change && change.value < 0 ? ' neg' : '') }, [el('span', { class: 'od-gain-unit' + (change && change.value > 0 ? ' more' : ''), text: value[0] }), el('strong', { text: value[1] })]),
      ]),
      push && main === push.x
        ? el('span', { class: 'od-gain-who od-gain-push' }, [el('span', { class: 'od-push-name', 'data-name': 'clip' }, [nameOf(main), el('span', { class: 'od-push-ga', text: 'が' })]), el('span', { 'data-nowrap': true, text: slotShort(main.slotKey) })])
        : el('span', { class: 'od-gain-who', 'data-name': 'clip', text: nameOf(main) + (asking ? 'を' : 'の時間') }),
    ];
    if (change) return lines.concat(el('span', { class: 'od-more od-gain-from', 'data-nowrap': true, text: change.value === 0 ? 'はじめの順と同じ' : 'はじめの順から' }));
    var rest = hots.filter(function (x) { return x !== main; });
    if (big && rest.length > 1) return lines.concat(el('span', { class: 'od-more od-gain-other', 'data-gain-rest': String(rest.length), 'data-nowrap': true, text: 'ほか' + rest.length + '組 ' + ui.fmt.points(rest.reduce(function (n, x) { return n + boostOf(x); }, 0)) }));
    return lines.concat(rest.map(function (x) {
      return el('span', { class: 'od-more od-gain-other', 'data-gain': x.singerId, 'data-name': 'clip', text: nameOf(x) + ' ' + ui.fmt.points(boostOf(x)) });
    }));
  }

  function dealBox(v, o) {
    var from = noteBase(v);
    var hots = o.slots.filter(function (x) { return boostOf(x) > 0; }).sort(function (a, b) { return baseAt(a) - baseAt(b); });
    var nameOf = function (x) { return singerOf(v, x.singerId).name; };
    var pay = o.adjust.length > 0;
    var change = boostChange(o, from);
    var push = pushOf(o);
    // もう合計が動いていれば、勧めずに結果を見せる（だれの数字かが混ざらない）。ただし、はじめから調整のある年に「約束に戻す」で減らしたあとは、
    // もとに戻すボタンを出す。自分で動かして払うものが増えたあとも勧めない
    var undone = !!from.adjust && !pay && !!change && change.value < 0;
    var hot = (pay && adjustKey(o) !== from.adjust) || (change && change.value !== 0 && !undone) ? null : hotToMove(o, undone ? change.who.singerId : null);
    var item = function (label, value, cls) {
      return el('span', { class: 'od-pay-item', 'data-nowrap': true }, [label + ' ', el('strong', { class: cls, text: value })]);
    };
    // 「得」に大きく出す話題の歌手：入れ替えを勧めている歌手、動かしたあとならいちばん変わった歌手、なければトリ・大トリにいる歌手か先頭の歌手
    var main = push && !change ? push.x : hot ? hot.x : change ? change.who : hots.filter(closingOf).pop() || hots[0] || null;
    var right;
    if (pay) {
      var neg = o.leftAfterBreaks < 0;
      right = [
        item('調整費', ui.fmt.money(o.adjustCost), 'od-cost'),
        el('span', { class: 'od-pay-item', 'data-nowrap': true }, ['残り ', el('strong', { class: 'od-left-after' + (neg ? ' neg' : ''), text: ui.fmt.money(o.leftAfterBreaks) }), neg ? el('span', { class: 'od-cut', text: '→ケチ進行' }) : null]),
        el('span', { class: 'od-pay-item od-mood', 'data-name': 'clip', 'data-mood': String(o.adjust.length), text: '機嫌↓ ' + moodWho(v, o) }),
        el('span', { class: 'od-more', text: '出来が下振れしやすい' }),
      ];
      if (hot) {
        var best = hot.gos.reduce(function (a, b) { return b.gain > a.gain ? b : a; });
        right = [el('span', { class: 'od-pay-lines' }, right), goButton(o, hot, nameOf(hot.x), best, true)];
      }
    } else if (hot) {
      var name = nameOf(hot.x);
      right = [
        el('span', { class: 'od-more od-go-who', 'data-name': 'clip', text: name + 'を動かす？' }),
        el('span', { class: 'od-gos' }, hot.gos.map(function (g) { return goButton(o, hot, name, g); })),
      ];
    } else {
      right = o.slots.some(function (x) { return !!x.booked; })
        ? [el('span', { class: 'od-keep', 'data-nowrap': true, text: '緑は約束の枠' }), el('span', { class: 'od-keep-sub', 'data-nowrap': true, text: '動かすと調整費' })]
        : [el('span', { class: 'od-keep-sub', 'data-nowrap': true, text: '約束した歌手はいない' })];
    }
    return el('section', { class: 'od-deal' + (pay ? ' pay' : ''), 'data-deal': pay ? 'pay' : hot ? 'go' : 'keep', 'data-push': push ? push.x.singerId : null, 'data-ask': pay && hot ? '1' : null }, [
      el('p', { class: 'od-now' }, [
        el('span', { class: 'od-sum-label', 'data-nowrap': true, text: '見込み' }),
        el('strong', { class: 'chip od-outlook outlook-' + o.outlook.key, 'data-nowrap': true, text: o.outlook.label }),
        push
          ? el('span', { class: 'od-more od-because', 'data-because': push.back, 'data-name': 'clip' }, [nameOf(push.x) + 'のラスト', el('span', { class: 'od-because-more', text: 'ステージ' }), 'のため'])
          : el('span', { class: 'od-more od-count', 'data-nowrap': true, text: '出場 ' + o.slots.length + '組' }),
      ]),
      el('p', { class: 'od-gain', 'data-diff': change ? String(change.value) : null }, main ? gainLines(main, hots, change, !!hot, nameOf, push) : [el('span', { class: 'od-hint', text: '▲▼で隣と入れ替え' })]),
      // 確かめのあいだだけ、低い画面では「得」の場所に出す（高い画面は「払う」の側に元から出ている）
      pay ? el('p', { class: 'od-warn', text: '機嫌が下がると出来が下振れしやすい' }) : null,
      el('div', { class: 'od-pay' + (pay && hot ? ' with-go' : '') }, right),
    ]);
  }

  // 主ボタンの行：約束どおりなら「決めて先へ」だけ（1タップ）。調整があれば「約束に戻す」と、2回押しの「決めて先へ」
  // 打診で呼んだラストステージの歌手が大トリに立っているときは、「約束に戻す」で何が起きるか（大トリをだれに返すか）も書く
  function orderActions(v, o) {
    var go = ui.findAction('proceed');
    var push = pushOf(o);
    if (!o.adjust.length && !o.breaks.length) return ui.primaryRow('決めて先へ', go);
    return el('div', { class: 'actions row od-actions' }, [
      el('button', { type: 'button', class: 'ghost od-restore', 'data-restore': '1', onclick: function () { reorder(restorePairs(view().order)); } }, [
        el('span', { 'data-nowrap': true, text: '約束に戻す' }),
        push ? el('span', { class: 'od-restore-to', 'data-back-to': push.back }, [el('span', { 'data-nowrap': true, text: slotShort(push.x.slotKey) + 'を' }), el('span', { class: 'od-restore-name', 'data-name': 'clip', text: singerOf(v, push.back).name + 'へ' })]) : null,
      ]),
      el('button', {
        type: 'button',
        class: 'primary od-decide',
        'data-primary': true,
        'data-confirm': true,
        'aria-pressed': 'false',
        disabled: !go,
        onclick: function (e) {
          if (!ask.on) {
            if (e && e.stopPropagation) e.stopPropagation(); // 画面の根の「ほかを押すとやめる」に届けない
            return setAsk(true);
          }
          if (ui.notice.tooSoon(ask.at, e)) return e.stopPropagation(); // 1回目の二度押しでは決めない
          ask.on = false;
          ui.breakRun(ui.findAction('proceed'));
        },
      }, [
        el('span', { class: 'od-decide-text', 'data-nowrap': true, text: '決めて先へ' }),
        el('span', { class: 'od-decide-cost', 'data-nowrap': true, text: '調整費 ' + ui.fmt.money(o.adjustCost) }),
      ]),
    ]);
  }

  // 1回目を押した形・もとの形に、その場で直す（描き直さない）
  function setAsk(on) {
    ask.on = on;
    if (on) ask.at = now();
    var root = ask.root;
    var b = root ? root.querySelector('.od-decide') : null;
    if (!b) return;
    root.classList.toggle('asking', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.querySelector('.od-decide-text').textContent = on ? 'もう一度押す' : '決めて先へ';
  }
  // 自己テストと見本が使う：確かめの途中か、1回目の時刻、1回目を押した形で描く
  ui.orderAsk = {
    on: function () { return ask.on; },
    at: function () { return ask.at; },
    movedAt: function () { return movedAt; }, // 最後に曲順を変えた時刻（まだなら null）
    baseAdjust: function () { return base ? base.adjust : null; }, // はじめの順で動いたことになる歌手の id（なければ ''。T-712）
    baseIds: function () { return base ? base.ids.slice() : null; }, // この年のはじめの順（自己テストが、はじめの順に戻して合計をくらべる）
    queue: function () { ask.queued = true; },
    open: function () {
      ask.queued = true;
      ui.show('order');
    },
  };

  // T-714：枠を求められた指名の歌手が、その枠にいないと降りる社の箱。調整の確かめ（箱と主ボタンの2回押し）と同じ1回の確かめで、3回押しにしない。
  // 並びを動かさない台に重ねる：一覧の下の空いた所（行に当たらない）か、なければ見出しの上（いまの残りの代わりに、決めたあとの残りが出る）
  function placeBreaks(v, o, screen, listBox) {
    var box = ui.breakBox(v, o.breaks, o.leftAfterBreaks);
    if (!box) return;
    var dock = ui.breakDock(box);
    screen.insertBefore(dock, listBox.nextSibling);
    if (box.getBoundingClientRect().top >= listBox.lastChild.getBoundingClientRect().bottom + BREAK_GAP) return;
    dock.classList.add('top');
    screen.insertBefore(dock, screen.firstChild);
  }

  function renderOrder(root, ctx) {
    var v = view();
    var o = v.order;
    // 直前に入れ替えた2つの位置（selected のイベント。what が order）
    var moved = [];
    (ctx.events || []).forEach(function (e) {
      if (e.type === 'selected' && e.what === 'order') moved = e.value;
    });
    // T-605 の直し：高さの小さい画面では行の印を狭い形にし、行を低くして8組を送らずに全部見せる（ui.listTagNarrow。show.css の .rows-narrow）
    var narrow = ui.listTagNarrow();
    var listBox = el('ol', { class: 'od-list scroll', 'aria-label': '曲順' });
    o.slots.forEach(function (slot, i) {
      listBox.appendChild(orderRow(v, o, slot, i, moved.indexOf(i) >= 0, narrow));
    });
    var head = ui.eventHead(v, '曲順の発表', null, true); // T-611：日付の行の場所に今年の方針
    if (o.guestAt) head.querySelector('.ev-title').appendChild(el('span', { class: 'od-guest', 'data-guest': o.guestAt.timeLabel, 'data-nowrap': true, text: '急な話 ' + o.guestAt.timeLabel }));
    var screen = el('div', { class: 'screen show-order order fit' + (narrow ? ' rows-narrow' : '') }, [
      head,
      dealBox(v, o),
      listBox,
      orderActions(v, o),
    ]);
    root.appendChild(screen);
    ui.fitNames(head); // 方針の1行
    fitHits(listBox);
    placeBreaks(v, o, screen, listBox);
    // 高い画面でも、印が2行に折れて8組が入らないときは、印を1行だけにする（大事な札から並べる。show.css の .tight）
    if (!narrow && listBox.scrollHeight > listBox.clientHeight) screen.classList.add('tight');
    // 箱の「○○が大トリ」が1行に入らないときは「大トリは○○」の並びにする（うしろが「…」になっても意味が通る。show.css の .cut）
    var pushName = screen.querySelector('.od-push-name');
    if (pushName && textCut(pushName)) pushName.classList.add('cut');
    ask.on = false;
    ask.root = screen;
    screen.addEventListener('click', function () { if (ask.on) setAsk(false); }); // 確かめのあいだに、ほかを押したらやめる
    // 曲順を変えた直後のタップ（二度押しの続き）が、描き直した1タップの主ボタンや、次に勧める「トリへ」「大トリへ」に当たっても、届く前に
    // 止める（▲▼の続けての押しは止めない）
    screen.addEventListener('click', function (e) {
      if (movedAt !== null && ui.notice.tooSoon(movedAt, e) && e.target.closest('[data-primary]:not([data-confirm]), [data-goto]')) e.stopPropagation();
    }, true);
    if (ask.queued) {
      ask.queued = false;
      setAsk(true);
    }
    if (orderKeep.top !== null) {
      listBox.scrollTop = orderKeep.top;
      orderKeep.top = null;
    }
    ui.singerInfo.flush(); // 見本：くわしく見るシートを開いた形（ui.singerInfo.queue。いまは見本なし）
  }

  // ======================================================================
  // show（本番。自動で進む）
  // ======================================================================
  // T-407（M4。docs/backlog.md「T-407 の完了条件」、docs/api.md 9節「本番の自動の進み」・「演出・音・振動」）：
  // - 1組ずつ：perform を出したら（エンジンには1回だけ。FX1）、その歌手の紹介（名前・組・ジャンル）→ その歌手の曲
  //   （ui.music.play(genre, singer.tune, { id, seconds, drop, stage })。T-615。seconds はその組の待ち＝perform 秒、早送りなら 1/3）→ 出来のリールが
  //   ui.motion.ms('gradeSpin') で回って performed.grade の字で止まる（根に data-fx="reel:grade"）→ 出来と得点を出し、グラフの
  //   その組の線が伸びる（飾り）。リールが回っているあいだは、得点・視聴率・グラフ・一覧は perform の前の view のまま描く。
  //   gradeSpin は perform の待ちの中（perform から次の perform までの間は timing.perform 秒のまま＝I5 を変えない）
  // - 出来の音：失敗 miss、普通 stop、好演 win、名演 cheer、伝説の名演 jackpot と振動 legend と金の光（飾り）
  // - グラフ：目標の線（view.target）、急な話の時刻の印（view.show.guestAt。呼んでいなければ出さない）。横の位置は curve[].minute と
  //   同じ物差しの slots[].time・guestAt.time で決める（画面で時刻を数えない）
  // - 全員が歌ったあと：主ボタン「結果へ」は今までどおり最後の perform のすぐあと（最後の組のリールが回っている途中も。押すとリールと曲を
  //   止めて結果へ）。最後の組のリールが止まったら、勝ち組の発表（view.show.winner・winnerLabel。T-503。イベントを覚えないので、
  //   見本・開き直しなどイベントのない描き直しでも同じ発表を出す）と音 fanfare。
  //   見本と、演出を動かさないとき（ui.still）は、全員のあとすぐ発表
  // - 止める：リールをその場で止め、待ちの残りを覚え、曲を止める（「▶ 進める」で残りから続ける。曲は次の組から）。
  //   早送りの切りかえ：いまの待ちの残りは変えない（次の組の待ちから新しい速さ）。描き直さず、ボタンの見た目だけを直す
  // - タイマーはいつも1つ：リールが回っているあいだはリールのタイマー（ui.reel）だけ、止まったら待ちの残りのタイマー（showRun.timer）
  // - 見本（ui.still）では、ui.motion.live(true) を呼ぶまで演出を動かさず、音を求めない
  var GRADE_FX = 'reel:grade'; // 出来のリールの演出の名前（ui.motion.log の name・data-fx）
  var GRADE_CUE = { flop: 'miss', normal: 'stop', good: 'win', great: 'cheer', legend: 'jackpot' }; // 出来（config.grades のキー）ごとの音
  var GRADE_BUZZ = { legend: 'legend' }; // 出来ごとの振動
  var GRADE_FREEZE = 'good'; // 見本 show:grade の回っている途中の静止画の字（config.grades のキー）
  var END_CUE = 'fanfare'; // 勝ち組の発表の音

  // timer：次の perform（か勝ち組の発表）のタイマー。keep：自分で描き直すあいだ（leave で演出を止めない）
  var showRun = { timer: null, keep: false };
  // wait：いまの待ち（perform から次の perform まで。最初の1組の前は showOpen）。{ left（残りのミリ秒）, resumedAt（数え始めた時刻） }
  var wait = null;
  // stage：直前の perform の見せ方。{ index, singerId, grade, before（perform の前の view）, mode（'spin'・'frozen'・'sung'）,
  //   started（リールを回し始めたか）, fresh（止まった直後の描き方）, announced（勝ち組を発表した直後の描き方） }
  var stage = null;
  var lastSong = { value: null }; // 最後に求めた曲 { genre, tune, id, seconds, drop, stage }（qa の式が「曲の秒数が間を超えない」を見る）
  ui.onNewGame(function () {
    stopTimer();
    wait = null;
    stage = null;
    lastSong.value = null;
    opened = null;
  });

  function now() {
    var p = globalThis.performance;
    return p && typeof p.now === 'function' ? p.now() : Date.now();
  }

  function stopTimer() {
    if (showRun.timer !== null) clearTimeout(showRun.timer);
    showRun.timer = null;
  }

  // 待ちの残りから、数え始めてからの時間を引く（止めたとき・次のタイマーを入れる前）
  function holdWait() {
    if (!wait || wait.resumedAt === null) return;
    wait.left = Math.max(0, wait.left - (now() - wait.resumedAt));
    wait.resumedAt = null;
  }

  function spinning() {
    return !!stage && (stage.mode === 'spin' || stage.mode === 'frozen');
  }

  // 次の1組（全員のあとなら勝ち組の発表）を予約する（タイマーはいつも1つだけ）。
  // 待ちは perform を出した時刻から数える（リールの回る時間もその中）。最初の1組の前は showOpen 秒（docs/api.md 9.5節）
  function scheduleShow() {
    stopTimer();
    if (spinning()) return;
    var sh = view().show;
    if (sh.done) {
      wait = null;
      return;
    }
    if (ui.pace.paused()) {
      holdWait();
      return;
    }
    if (!wait) {
      var t = Dopa.config.timing;
      wait = { left: ui.pace.wait(sh.index === 0 ? t.showOpen : t.perform), resumedAt: null };
    }
    holdWait();
    wait.resumedAt = now();
    showRun.timer = setTimeout(tickShow, wait.left);
  }

  // 自分で描き直す（leave で演出と曲を止めない）
  function redraw() {
    showRun.keep = true;
    try {
      ui.show('show');
    } finally {
      showRun.keep = false;
    }
    // 描くところの守り（D-052 (1)）でタイトルに戻ったとき：leave は描き直しの途中で呼ばれたので、ここで演出と曲を止める
    if (ui.app.screen !== 'show') leaveShow();
  }

  function eventOf(events, type) {
    for (var i = 0; i < (events || []).length; i++) if (events[i].type === type) return events[i];
    return null;
  }

  function tickShow() {
    showRun.timer = null;
    if (!ui.app.state || ui.app.state.phase !== 'show') return;
    // view と actions はタイマーの中で呼ぶので、壊れた state の例外は ui.route（描くところの守り。D-052 (1)）に渡してタイトルに戻す
    var before;
    var action;
    try {
      before = view();
      action = ui.findAction('perform'); // show で全員が歌うまで出せる操作は perform だけ
    } catch (e) {
      return ui.route();
    }
    if (!action) return ui.route();
    var waitMs = ui.pace.wait(Dopa.config.timing.perform);
    var r = ui.act(action);
    if (!r) return; // 壊れたプレイを捨てた（ui.abandon がタイトルを出した）
    wait = { left: waitMs, resumedAt: now() };
    stage = null;
    var perf = eventOf(r.events, 'performed');
    var singer = null;
    if (perf && ui.motion.active()) {
      stage = { index: perf.index, singerId: perf.singerId, grade: perf.grade, before: before, mode: 'spin', started: false, fresh: false, announced: false };
      singer = singerOf(before, perf.singerId);
    }
    if (!ui.app.state || ui.app.state.phase !== 'show') return ui.route();
    // その歌手の曲（ジャンルと曲の番号は view の値）。その組の待ちのあいだだけ鳴らす（間を超えない）。紹介と曲が先、リールはそのあと
    if (stage && singer) {
      // T-615：曲は「前半の終わり → サビ → 終わり」の形（サビは出来のリールが止まるころに入る。早送りでも必ず入る）。
      // 出来とトリ・大トリ・ラストステージ・出演交渉の当たりは、view の値を渡すだけ（どれだけ派手にするかは ui.music が決める）
      var sh = before.show;
      var slot = sh.slots[perf.index];
      lastSong.value = {
        genre: singer.genre,
        tune: singer.tune,
        id: singer.id,
        seconds: waitMs / 1000,
        drop: ui.motion.ms('gradeSpin') / 1000,
        stage: { grade: perf.grade, tori: perf.index === sh.toriIndex, ootori: perf.index === sh.ootoriIndex, last: !!slot.lastStage, hit: !!slot.hitBoost },
      };
      ui.music.play(singer.genre, singer.tune, lastSong.value);
    }
    redraw();
  }

  // 出来のリールが止まった（止めるで止めたときも）：出来と得点を出し、出来の音と振動を求める。
  // 最後の組なら（view.show.done）、続けて勝ち組の発表（飾り）と fanfare
  function gradeStopped() {
    var s = stage;
    if (!s || s.mode !== 'spin') return;
    s.mode = 'sung';
    s.fresh = true;
    var done = false;
    try {
      done = view().show.done;
    } catch (e) {
      done = false; // 描き直し（描くところの守り）に任せる
    }
    s.announced = done;
    redraw();
    s.fresh = false;
    s.announced = false;
    if (GRADE_CUE[s.grade]) ui.sound.cue(GRADE_CUE[s.grade]);
    if (GRADE_BUZZ[s.grade]) ui.vibe.buzz(GRADE_BUZZ[s.grade]);
    if (done && ui.app.screen === 'show') ui.sound.cue(END_CUE);
  }

  // 止める・進める（主ボタン）。止める：回っているリールをその場で止め、待ちの残りを覚え、曲を止める
  function togglePause() {
    if (!ui.pace.paused()) {
      holdWait();
      stopTimer();
      ui.pace.togglePaused();
      ui.music.stop();
      if (stage && stage.mode === 'spin' && ui.reel.stop()) return; // gradeStopped が描き直す
      redraw();
      return;
    }
    if (stage && stage.mode === 'frozen') stage.mode = 'sung'; // 見本の静止画から進めるとき
    ui.pace.togglePaused();
    redraw();
  }

  // 早送りの切りかえ：いまの待ちの残りとリールはそのまま（次の組から新しい速さ）。描き直さずにボタンの見た目を直す
  function toggleFast(e) {
    ui.pace.toggleFast();
    ui.pace.paintFast(e.currentTarget);
  }

  // 画面に描いている本番の値（リールが回っているあいだは perform の前の view.show。そのほかは view.show）
  function shownShow() {
    return spinning() ? stage.before.show : view().show;
  }

  ui.showRun = {
    // 自己テスト：見せ方（saved() で取るか、mode 'frozen' の形で作る。なければ止まった形）を決めて、いまの state を描き直す
    draw: function (keep) {
      leaveShow();
      stage = keep || null;
      redraw();
    },
    saved: function () {
      return stage;
    },
    state: function () {
      return {
        paused: ui.pace.paused(),
        fast: ui.pace.fast(),
        ticking: showRun.timer !== null,
        stage: stage ? { index: stage.index, singerId: stage.singerId, grade: stage.grade, mode: stage.mode } : null,
        waitLeft: wait ? wait.left : null,
        song: lastSong.value,
      };
    },
    shown: shownShow,
    // グラフの縦の幅 { lo, hi }（いま描いている値から）
    chartRange: function () {
      return chartRange(view(), shownShow());
    },
  };

  // 1行の字が枠に入らず「…」になっているか。scrollWidth は1px に丸められて、1px 未満の切れ（それでも「…」は出る）を見逃すので、字の幅を測る
  function textCut(node) {
    var g = document.createRange();
    g.selectNodeContents(node);
    return g.getBoundingClientRect().width > node.getBoundingClientRect().width + 0.01;
  }

  // 曲順の位置の呼び名：トリと大トリは view.show.toriIndex・ootoriIndex で決める（T-302。宿題 H-039 の (1)。UI で位置を数えない＝UC2）
  function toriOf(i, sh) {
    if (i === sh.ootoriIndex) return '大トリ';
    if (i === sh.toriIndex) return 'トリ';
    return null;
  }

  function gradeLabelOf(key) {
    var g = Dopa.config.grades;
    for (var i = 0; i < g.length; i++) if (g[i].key === key) return g[i].label;
    return key;
  }

  // 歌手の紹介の行（組と印とジャンル）。T-605：本番は狭い形の印（顔・ジャンルの印・ランク。企画書15.2a）。本番ではシートを開かない
  // （自動で進む画面なので、印だけにした）
  // T-711：今年の話題の歌手は、ジャンルの名前の代わりに上乗せを出す（行を増やさない）
  function introLine(v, slot, singer) {
    // 上乗せが2つ以上の歌手：1行に入るように、「pt」とランクと「たり」を省く（show.css）
    var n = [slot.lastStageBoost, slot.surgedBoost, slot.hitBoost].filter(Boolean).length;
    var both = n > 1;
    return el('p', { class: 'sh-now-intro' + (both ? ' both' : '') + (n > 2 ? ' three' : '') }, [
      el('span', { class: 'chip sh-now-team team-' + slot.team, 'data-nowrap': true, text: teamLabel(v, slot.team) }),
      singer ? ui.singerTag(singer, { narrow: true }) : null,
      // T-712：ラストステージの上乗せ（show の値。曲順の画面の数と変わることがある）。話題と重なれば、どちらも数だけにする
      slot.lastStageBoost ? el('span', { class: 'sg-fate f-last', 'data-effect': 'lastStage', 'data-nowrap': true }, [both ? null : el('span', { class: 'od-wide', text: 'ラスト ' }), ui.fmt.points(slot.lastStageBoost).replace('pt', ''), el('span', { class: 'sh-pt', text: 'pt' })]) : null,
      ui.hitChip(slot.hitBoost), // T-718
      slot.surgedBoost
        ? el('span', { class: 'sg-surged', 'data-effect': 'surged', 'data-nowrap': true }, [both ? null : el('span', { class: 'od-wide', text: '話題 ' }), ui.fmt.points(slot.surgedBoost).replace('pt', ''), el('span', { class: 'sh-pt', text: 'pt' })])
        : singer && !slot.lastStageBoost && !slot.hitBoost ? el('span', { class: 'sh-now-genre', 'data-name': 'clip', text: singer.genreLabel }) : null,
    ]);
  }

  function nextLine(v, sh, i) {
    var next = sh.slots[i];
    if (!next) return null;
    var s = singerOf(v, next.singerId);
    var t = toriOf(i, sh);
    return el('p', { class: 'sh-next', 'data-next': i }, [
      el('span', { class: 'sh-next-label', 'data-nowrap': true }, ['次', t ? null : el('span', { class: 'sh-next-time', text: ' ' + next.timeLabel })]), // 時刻は、狭い画面と、トリ・大トリの札が付くときは省く（名前を切らない）
      s ? ui.singerTag(s, { narrow: true }) : null,
      el('span', { class: 'sh-next-name', 'data-name': 'clip', 'data-sname': s ? s.id : null, text: s ? s.name : next.singerId }),
      t ? el('span', { class: 'chip gold sh-next-tori', 'data-nowrap': true, text: t }) : null,
    ]);
  }

  // 全員のあと：勝ち組の発表（view.show.winner・winnerLabel。組の名前は view.teams）。sh は全員のあとの view.show
  // T-711（T-407 の完了条件2）：最後の組が伝説の名演なら、この札に金の光と「★伝説の名演★ 歌手」の札も出す（発表の時刻と待ちは変えない）
  function doneCard(v, sh) {
    var w = sh.winner || null;
    var last = sh.slots[sh.slots.length - 1];
    var gold = !!last && last.grade === Dopa.config.producer.legendGrade;
    var star = gold ? singerOf(v, last.singerId) : null;
    var fresh = !!stage && stage.announced && !ui.motion.reduced();
    return el('section', { class: 'sh-now is-done' + (w ? ' win-' + w : '') + (gold ? ' grade-legend' : '') + (fresh ? ' enter' : ''), 'data-winner': w || '' }, [
      gold ? el('span', { class: 'sh-legend-glow', 'aria-hidden': 'true' }) : null,
      el('div', { class: 'sh-now-body' }, [
        gold ? el('p', { class: 'sh-legend-tag', 'data-name': 'clip', text: '★' + last.gradeLabel + '★ ' + (star ? star.name : '') }) : null,
        el('p', { class: 'sh-now-kicker', 'data-nowrap': true, text: '放送終了　全' + sh.total + '組が歌い終えた' }),
        el('p', { class: 'sh-now-name sh-winner', 'data-nowrap': true, text: w ? sh.winnerLabel : '結果発表へ' }),
      ]),
      w
        ? el('div', { class: 'sh-grade-box sh-win-box' }, [
          el('span', { class: 'sh-grade-label', 'data-nowrap': true, text: '勝ち組' }),
          el('strong', { class: 'sh-win-team', 'data-nowrap': true, text: w === 'draw' ? '引き分け' : teamLabel(v, w) }),
          el('span', { class: 'sh-grade-pts', 'data-nowrap': true, text: sh.scores.shu + '−' + sh.scores.gin }),
        ])
        : null,
    ]);
  }

  // 放送の前（T-726）：今年の企画と、番組全体への上乗せ（空気に合う・去年と同じ・○組以上・司会の当たり外れ）の札。当たり外れのある司会は、ここで
  // はじめて分かるので、その文を名前の場所に大きく出す（地の色も、当たれば金、外れれば赤）
  function openCard(v, sh) {
    var t = v.policy.theme;
    var list = ui.showEffects(sh.extras);
    var roll = list.filter(function (x) { return x.kind === 'roll' || x.kind === 'rollMiss'; })[0] || null;
    var chips = list.filter(function (x) { return x !== roll; });
    var deco = ui.motion.active() && !ui.motion.reduced();
    return el('section', { class: 'sh-now is-open' + (roll ? ' roll-' + (roll.down ? 'miss' : 'hit') : '') + (deco ? ' enter' : ''), 'data-singing': -1 }, [
      el('div', { class: 'sh-now-body' }, [
        el('p', { class: 'sh-now-kicker', 'data-nowrap': true }, ['放送開始　', el('span', { class: 'sh-open-k', text: roll ? '司会は…' : '今年の企画' })]),
        roll
          ? el('p', { class: 'sh-now-name sh-open-roll', 'data-effect-kind': roll.kind, 'data-nowrap': true }, [roll.label + ' ', el('strong', { text: roll.value })])
          : el('p', { class: 'sh-now-name sh-open-plan', 'data-nowrap': true }, [t.name, ui.planBig(t)]),
        chips.length ? el('p', { class: 'sh-open-fx' }, chips.map(function (x) { return ui.effectChip(x); })) : null,
        nextLine(v, sh, 0),
      ]),
    ]);
  }
  // 放送のはじめの音：当たり外れのある司会なら、当たりか外れの音と振動。ほかは、上乗せの札があれば軽い音（1年に1回。見本では出さない）
  var opened = null;
  function openCue(v, sh) {
    var key = ui.app.seed + ':' + v.year;
    if (sh.index > 0 || opened === key || !ui.motion.active()) return;
    opened = key;
    var list = ui.showEffects(sh.extras);
    if (!list.length) return;
    var roll = list[0].kind === 'roll' || list[0].kind === 'rollMiss' ? list[0] : null;
    ui.sound.cue(roll ? (roll.down ? 'miss' : 'jackpot') : 'event');
    if (roll && !roll.down) ui.vibe.buzz('jackpot');
  }

  // いま歌っている・歌った組の札。reel：回っている出来のリールの箱（回っているあいだ）
  function nowCard(v, sh, reel) {
    if (sh.done) return doneCard(v, sh);
    var singing = reel ? stage.index : sh.index - 1; // 札に出す組の位置
    var cur = singing >= 0 ? sh.slots[singing] : null;
    if (!cur) return openCard(v, sh);
    var s = singerOf(v, cur.singerId);
    var tori = toriOf(singing, sh);
    var posName = slotShort(cur.slotKey);
    var hit = sh.featureFit && singing === sh.featureIndex;
    var fresh = !!stage && stage.fresh && stage.index === singing;
    var deco = fresh && !ui.motion.reduced();
    var gradeKey = reel ? null : cur.grade;
    var cls = 'sh-now team-' + cur.team + (cur.lastStage ? ' is-last' : '') + (tori ? ' is-' + (tori === '大トリ' ? 'ootori' : 'tori') : '') + (gradeKey ? ' grade-' + gradeKey : '') + (deco ? ' enter' : '');
    var gradeBox = reel
      ? el('div', { class: 'sh-grade-box', 'data-mode': 'spin' }, [
        el('span', { class: 'sh-grade-label', 'data-nowrap': true, text: '出来' }),
        reel,
        el('span', { class: 'sh-grade-pts', 'data-nowrap': true, text: '歌唱中' }),
      ])
      : el('div', { class: 'sh-grade-box' }, [
        el('span', { class: 'sh-grade-label', 'data-nowrap': true, text: '出来' }),
        el('strong', { class: 'sh-grade g-' + cur.grade + (deco ? ' reveal' : ''), 'data-grade': cur.grade, 'data-nowrap': true, text: cur.gradeLabel }),
        el('span', { class: 'sh-grade-pts', 'data-nowrap': true, text: '+' + cur.score + '点' }),
      ]);
    return el('section', { class: cls, 'data-singing': singing, 'data-last-stage': cur.lastStage ? '1' : null }, [
      cur.lastStage ? el('span', { class: 'sh-last-light', 'aria-hidden': 'true' }) : null, // T-712：ラストステージの明かり（飾り。音は T-615）
      gradeKey === 'legend' ? el('span', { class: 'sh-legend-glow', 'aria-hidden': 'true' }) : null,
      el('div', { class: 'sh-now-body' }, [
        // T-711：位置の名前（声がけの枠の位置だけ）。イベント枠の効き目が出る歌手なら「★効く」
        // 1行に入れるため、ラストステージで位置の名前か「★効く」もあるときは字を短くする（.named・.both。show.css。数の行にも「ラスト」がある）
        el('p', { class: 'sh-now-kicker' + (cur.lastStage && posName ? ' named' : '') + (cur.lastStage && hit ? ' both' : '') + (hit ? ' hit' : ''), 'data-nowrap': true }, [
          // ラストステージなら、時刻の場所を札に使う（時刻はグラフと一覧で分かる）
          (cur.lastStage ? '' : cur.timeLabel + '　') + (singing + 1) + '／' + sh.total,
          el('span', { class: 'sh-now-unit', text: '組目' }),
          posName ? '　' + posName : null,
          cur.lastStage ? el('span', { class: 'sh-now-last', 'data-nowrap': true }, ['★ラスト', el('span', { class: 'od-wide', text: 'ステージ' })]) : null,
          hit ? el('span', { class: 'sh-now-fit', 'data-effect': 'feature' }, ['★', el('span', { class: 'od-wide', text: '効く' })]) : null,
        ]),
        el('p', { class: 'sh-now-name', 'data-name': 'clip', 'data-sname': s ? s.id : null, text: s ? s.name : cur.singerId }),
        introLine(v, cur, s),
        gradeKey === 'legend' ? el('p', { class: 'sh-legend-tag', 'data-nowrap': true, text: '★ ' + cur.gradeLabel + ' ★' }) : nextLine(v, sh, singing + 1),
      ]),
      gradeBox,
    ]);
  }

  function chartRange(v, sh) {
    var lo = v.target;
    var hi = v.target;
    sh.curve.forEach(function (c) {
      ['us', 'r1', 'r2', 'r3'].forEach(function (k) {
        lo = Math.min(lo, c[k]);
        hi = Math.max(hi, c[k]);
      });
    });
    return {
      lo: Math.max(0, Math.min(CHART_BASE[0], Math.floor((lo - 1) / CHART_STEP) * CHART_STEP)),
      hi: Math.max(CHART_BASE[1], Math.ceil((hi + CHART_ROOM) / CHART_STEP) * CHART_STEP),
    };
  }
  // 分ごとの視聴率のグラフ（自局と他局3つ）。横は放送の始まりから終わり（config.show.start・end）、縦は chartRange。
  // 目標の線（view.target）と急な話の時刻の印（view.show.guestAt）。grow：いま伸びた線の範囲 { from, to }（分。飾り）
  function chart(v, sh, grow) {
    var cfg = Dopa.config.show;
    var span = cfg.end - cfg.start;
    var rg = chartRange(v, sh);
    function x(minute) {
      return ((minute - cfg.start) / span) * CHART_W;
    }
    function y(value) {
      return (1 - (value - rg.lo) / (rg.hi - rg.lo)) * CHART_H;
    }
    function pct(value) {
      return (value * 100).toFixed(2) + '%';
    }
    // SVG は文字列で作り、HTML として読ませる（名前空間の URL を成果物に書かないため。外部の資源は使わない）
    var parts = [];
    function line(x1, y1, x2, y2) {
      parts.push('<line class="sh-grid" vector-effect="non-scaling-stroke" x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"></line>');
    }
    var labels = [];
    // 横の目盛り：幅が広い年は1つおき（字が重ならないように）
    var every = CHART_STEP * (rg.hi - rg.lo > CHART_BASE[1] ? 2 : 1);
    for (var val = Math.ceil((rg.lo + 1) / every) * every; val < rg.hi; val += every) {
      line(0, y(val), CHART_W, y(val));
      labels.push(el('span', { class: 'sh-ylab', style: 'top:' + pct(y(val) / CHART_H), 'data-nowrap': true, text: String(val) }));
    }
    for (var h = Math.ceil(cfg.start / 60) * 60; h < cfg.end; h += 60) {
      line(x(h), 0, x(h), CHART_H);
      labels.push(el('span', { class: 'sh-xlab', style: 'left:' + pct((h - cfg.start) / span), 'data-nowrap': true, text: h / 60 + '時' }));
    }
    if (sh.curve.length) {
      ['r1', 'r2', 'r3', 'us'].forEach(function (key) { // 自局を最後に描いて上に重ねる
        var pts = sh.curve.map(function (c) {
          return x(c.minute).toFixed(1) + ',' + y(c[key]).toFixed(1);
        }).join(' ');
        parts.push('<polyline class="sh-line line-' + key + '" data-line="' + key + '" vector-effect="non-scaling-stroke" points="' + pts + '"></polyline>');
      });
    }
    var holder = el('div', { class: 'sh-svg-box', 'aria-hidden': 'true' });
    holder.innerHTML = '<svg class="sh-svg" viewBox="0 0 ' + CHART_W + ' ' + CHART_H + '" preserveAspectRatio="none">' + parts.join('') + '</svg>';
    // 目標の線（宿題 H-039 の (3)）
    var target = el('span', { class: 'sh-goal', 'data-target': String(v.target), style: 'top:' + pct(y(v.target) / CHART_H) }, [
      el('span', { class: 'sh-goal-label', 'data-nowrap': true, text: '目標' }),
    ]);
    // 急な話の時刻の印（宿題 H-039 の (2)。呼んでいなければ出さない）
    var guest = sh.guestAt
      ? el('span', { class: 'sh-guest', 'data-guest': String(sh.guestAt.time), style: 'left:' + pct(x(sh.guestAt.time) / CHART_W) }, [
        el('span', { class: 'sh-guest-label', 'data-nowrap': true, text: '急な話' }),
      ])
      : null;
    // 線が伸びる飾り：いま伸びた範囲を、左から右へ消えていく覆いで隠す（動きを減らす設定・見本では付けない）
    var cover = grow ? el('span', { class: 'sh-grow', 'aria-hidden': 'true', style: 'left:' + pct(x(grow.from) / CHART_W) + ';width:' + pct((x(grow.to) - x(grow.from)) / CHART_W) }) : null;
    var last = sh.curve.length ? sh.curve[sh.curve.length - 1] : null;
    var dot = last ? el('span', { class: 'sh-dot' + (grow ? ' grow' : ''), style: 'left:' + pct(x(last.minute) / CHART_W) + ';top:' + pct(y(last.us) / CHART_H) }) : null;
    var legend = el('ul', { class: 'sh-legend', 'aria-label': 'グラフの見方' }, [
      el('li', { class: 'lg-us', 'data-legend': 'us' }, [el('i', { class: 'line-us' }), el('span', { class: 'lg-name', 'data-nowrap': true, text: '自局' })]),
    ].concat(sh.rivals.map(function (r) {
      return el('li', { class: 'lg-' + r.key, 'data-legend': r.key }, [el('i', { class: 'line-' + r.key }), el('span', { class: 'lg-name', 'data-name': 'clip', text: r.name })]);
    })));
    var plot = el('div', { class: 'sh-plot' }, [holder, target, guest, cover].concat(labels, [dot, sh.curve.length ? null : el('p', { class: 'sh-empty', text: '放送が始まると、分ごとの視聴率が出る' })]));
    return el('section', { class: 'sh-chart', 'aria-label': '分ごとの視聴率', 'data-range': rg.lo + '-' + rg.hi }, [legend, plot]);
  }

  function scoreBar(v, sh) {
    return el('section', { class: 'sh-score' }, [
      el('span', { class: 'sh-team team-shu', 'data-nowrap': true }, [teamLabel(v, 'shu') + ' ', el('strong', { class: 'sh-pts-shu', text: String(sh.scores.shu) }), '点']),
      el('span', { class: 'sh-bar', 'aria-hidden': 'true' }, [
        el('i', { class: 'bar-shu', style: 'flex-grow:' + sh.scores.shu }),
        el('i', { class: 'bar-gin', style: 'flex-grow:' + sh.scores.gin }),
      ]),
      el('span', { class: 'sh-team team-gin', 'data-nowrap': true }, [teamLabel(v, 'gin') + ' ', el('strong', { class: 'sh-pts-gin', text: String(sh.scores.gin) }), '点']),
    ]);
  }

  // curIndex：札に出している組（いま歌っている・歌った組。なければ -1）、nextIndex：次の組（なければ -1）、singing：curIndex のリールが回っている
  function slotRow(v, sh, slot, i, curIndex, nextIndex, singing) {
    var s = singerOf(v, slot.singerId);
    var cur = i === curIndex;
    var isNext = i === nextIndex;
    var t = toriOf(i, sh);
    var away = isAway(slot);
    // T-711：左の列は、声がけの枠の位置なら位置の名前（約束の枠どおりの歌手なら緑で、枠の札を兼ねる）、ほかの位置は時刻
    var pos = posChip(slot, 'sh-row-pos' + (t ? ' sh-row-tori' : ''));
    var hit = sh.featureFit && i === sh.featureIndex;
    var gradeCell;
    if (slot.grade) gradeCell = el('span', { class: 'sh-row-grade g-' + slot.grade, 'data-grade': slot.grade, 'data-nowrap': true, text: slot.gradeLabel + ' +' + slot.score });
    else gradeCell = el('span', { class: 'sh-row-grade none', 'data-nowrap': true, text: cur && singing ? '歌唱中' : isNext ? '次' : '—' });
    return el('li', { class: 'sh-row team-' + slot.team + (slot.grade ? ' sung' : '') + (cur ? ' current' : '') + (isNext ? ' next' : ''), 'data-index': i, 'data-singer': slot.singerId, 'data-away': away ? slot.booked : null }, [
      el('span', { class: 'sh-row-left', title: slot.timeLabel }, [pos || el('span', { class: 'sh-row-time', 'data-nowrap': true, text: slot.timeLabel })]),
      s ? ui.singerTag(s, { narrow: true }) : null, // T-605：狭い形の印（顔・ジャンルの印・ランク）
      el('span', { class: 'sh-row-name', 'data-name': 'clip', 'data-sname': s ? s.id : null, text: s ? s.name : slot.singerId }),
      away ? ui.slotBadge(slot.booked) : null, // T-709：約束の枠から動かした歌手の、約束の枠の札（赤。幅320では出さない。show.css）
      slot.lastStage ? el('span', { class: 'sg-fate f-last sh-row-last', 'data-fate': 'last', 'data-nowrap': true }, ['ラ', el('span', { class: 'od-wide', text: 'スト' })]) : null, // T-712
      slot.surgedBoost ? el('span', { class: 'sg-surged sh-row-hot', 'data-surged': slot.singerId, 'data-nowrap': true }, ['話', el('span', { class: 'od-wide', text: '題' })]) : null,
      hit ? el('span', { class: 'fit-chip', 'data-feature': '1', 'data-nowrap': true, text: '★' }) : null,
      ui.hitChip(slot.hitBoost), // T-718：出演交渉の当たり（名前が切れる行・幅320 では「当+8」。fitRows・show.css）
      gradeCell,
    ]);
  }

  // 一覧の歌手の名前を切らない（T-712 の直し）：名前が切れる行だけ、まず「当たり +8」を「当+8」にし（.hs）、詰める（.lean。出来の欄の空きをなくす。ラストステージの行は
  // 「ラスト」だけ残し、★・話題を省く＝どちらも上の札に出る）。それでも切れれば2段にする（.two。札は全部出し、入らないものが下の段へ）。
  // 幅320（ui.LIST_FULL_MIN_W より小さい画面）は一覧が低いので詰めるだけ
  function fitRows(list) {
    var wide = globalThis.innerWidth >= ui.LIST_FULL_MIN_W;
    Array.prototype.forEach.call(list.children, function (row) {
      var name = row.querySelector('.sh-row-name');
      var cut = function () { return textCut(name); };
      if (!cut()) return;
      if (row.querySelector('.sg-hit')) row.classList.add('hs');
      if (!cut()) return;
      row.classList.add('lean');
      if (wide && cut()) {
        row.classList.remove('lean');
        row.classList.add('two');
      }
    });
  }

  // 番組の札の字：名前の途中で折らない。札は折れる字のまま、名前（うしろの「・」まで）を1つずつ折れない箱（.sh-ex-name。show.css）に入れる
  // （字は変えない）。折れない札に折ってよい印（wbr）を置く形は、WebKit（iPhone）が折らず、最後の名前が「…」で消えた（回440-2）
  function nameParts(text, names) {
    var out = [];
    names.forEach(function (n) {
      var at = text.indexOf(n);
      if (at < 0) return;
      var end = at + n.length + (text.charAt(at + n.length) === '・' ? 1 : 0);
      if (at > 0) out.push(text.slice(0, at));
      out.push(el('span', { class: 'sh-ex-name', text: text.slice(at, end) }));
      text = text.slice(end);
    });
    return out.concat(text || null);
  }

  // 出演交渉の当たりの札：「出演交渉の当たり：名前・名前」。低い画面では「当たり 4組」（だれの当たりかは一覧の行の札。全文は読み上げの字）
  function hitExtra(text, names, low) {
    return low
      ? el('li', { class: 'chip hot hit', 'data-nowrap': true, 'aria-label': text, text: '当たり ' + names.length + '組' })
      : el('li', { class: 'chip hot hit' }, nameParts(text, names));
  }

  function renderShow(root) {
    var v = view();
    // 回っている途中なのに描き直された（回し始めたあと）：その場で止まったことにする（リールは1つだけ）
    if (stage && stage.mode === 'spin' && stage.started && !ui.reel.spinning()) stage.mode = 'sung';
    var spin = spinning();
    var sh = shownShow();
    var reel = null;
    if (spin) {
      reel = ui.reel.create({ class: 'sh-reel' });
      if (stage.mode === 'frozen') ui.reel.freeze([reel], [gradeLabelOf(GRADE_FREEZE)]);
    }
    var showDone = view().show.done; // 「結果へ」は全員が歌ったあとすぐ（いまのまま。最後の組のリールが回っている途中も）
    var curIndex = spin ? stage.index : showDone ? -1 : sh.index - 1;
    var nextIndex = spin ? stage.index + 1 : sh.done ? -1 : sh.index;
    var list = el('ol', { class: 'sh-list scroll', 'aria-label': '出来の一覧' }, sh.slots.map(function (slot, i) {
      return slotRow(v, sh, slot, i, curIndex, nextIndex, spin);
    }));
    var hotHead = Dopa.config.show.texts.extras.surged.split('{')[0];
    var lastHead = Dopa.config.show.texts.extras.lastStage.split('{')[0]; // T-712：ラストステージの札は、今年の話題よりさらに前
    var isLast = function (x) { return x.indexOf(lastHead) === 0; };
    // T-711：今年の話題の札（歌手の名前が入る。D-079）は先頭に置き、名前を切らない（1行に入らなければ、この札だけ2行に折る）
    var isHot = function (x) { return x.indexOf(hotHead) === 0; };
    // T-718：出演交渉の当たりの札は、その次（歌手の名前が入る）
    var hitHead = Dopa.config.show.texts.extras.hit.split('{')[0];
    var isHit = function (x) { return x.indexOf(hitHead) === 0; };
    // T-726：番組全体への上乗せの札（空気に合う・去年と同じ・○組以上・司会の当たり外れ）は、その次。金（下がるものは赤）で、短い形
    var fx = ui.showEffects(sh.extras);
    var fxOf = function (x) { return fx.filter(function (y) { return y.text === x; })[0] || null; };
    var namesOf = function (key) { return sh.slots.filter(function (x) { return x[key]; }).map(function (x) { var s = singerOf(v, x.singerId); return s ? s.name : x.singerId; }); };
    var lowExtras = globalThis.innerHeight < EXTRAS_ALL_MIN_H; // 番組の札は1段だけ
    var extras = sh.extras.length
      ? el('ul', { class: 'sh-extras', 'aria-label': '番組の顔ぶれ' }, sh.extras.filter(isLast).concat(sh.extras.filter(isHot), sh.extras.filter(isHit), fx.map(function (x) { return x.text; }), sh.extras.filter(function (x) { return !isHot(x) && !isLast(x) && !isHit(x) && !fxOf(x); })).map(function (x) {
        return isLast(x)
          ? el('li', { class: 'chip hot last' }, nameParts(x, namesOf('lastStage')))
          : isHot(x)
          ? el('li', { class: 'chip hot' }, [el('span', { class: 'od-wide', text: x.slice(0, x.indexOf('話題')) })].concat(nameParts(x.slice(x.indexOf('話題')), namesOf('surgedBoost')))) // 幅320では「今年の」を省く
          : isHit(x)
          ? hitExtra(x, namesOf('hitBoost'), lowExtras)
          : fxOf(x)
          ? ui.effectChip(fxOf(x), 'li')
          : el('li', { class: 'chip', 'data-name': 'clip', text: x });
      }))
      : null;
    // 線が伸びる飾り：止まった直後で、この組の前の線があるとき（動きを減らす設定では付けない）
    var grow = null;
    if (stage && stage.fresh && !ui.motion.reduced() && stage.before.show.curve.length && sh.curve.length) {
      var prev = stage.before.show.curve;
      grow = { from: prev[prev.length - 1].minute, to: sh.curve[sh.curve.length - 1].minute };
    }
    var paused = ui.pace.paused();
    // T-620：全員のあとでリールが止まっていれば（勝ち組の発表）知らせだけの画面。「まもなく結果へ進む」の1行と減っていく帯を主ボタンの上に
    // 出す（主ボタン「結果へ」は残す：押せばすぐ。T-607 の予算会議の「決めて先へ」と同じ形）。最後の組のリールが回っている
    // 途中は今までどおり「結果へ」だけ（押すとリールと曲を止めて結果へ）
    var finished = showDone && !spin;
    var actions = showDone
      ? ui.primaryRow('結果へ', ui.findAction('proceed'))
      : el('div', { class: 'actions row' }, [
        ui.pace.fastButton('sh-fast', toggleFast),
        el('button', {
          type: 'button',
          class: 'primary sh-pause',
          'data-primary': true,
          'aria-pressed': paused ? 'true' : 'false',
          text: paused ? '▶ 進める' : '■ 止める',
          onclick: togglePause,
        }),
      ]);
    if (finished) ui.notice.foot(actions);
    var screen = el('div', { class: 'screen show-live show fit' + (showDone ? ' is-done' : '') + (spin ? ' is-spin' : '') }, [
      el('header', { class: 'sh-head' }, [
        el('div', { class: 'sh-title' }, [
          el('p', { class: 'ev-kicker', 'data-nowrap': true, text: v.year + '年目　' + v.date.label }),
          el('h2', { 'data-nowrap': true, text: '本番' }),
        ]),
        el('div', { class: 'sh-rating' }, [
          el('span', { class: 'sh-rating-label', 'data-nowrap': true, text: 'いまの視聴率' }),
          el('strong', { class: 'sh-rating-num', 'data-nowrap': true, text: ui.fmt.rating(sh.rating) }),
          el('span', { class: 'sh-target', 'data-nowrap': true, text: '目標 ' + ui.fmt.rating(v.target) }),
        ]),
      ]),
      nowCard(v, sh, reel),
      chart(v, sh, grow),
      scoreBar(v, sh),
      list,
      extras,
      actions,
    ]);
    root.appendChild(screen);
    // 低い画面の番組の札は1段だけ：入らずに次の段へ折れた札は出さない（「…」だけの札を並べない）。出演交渉の当たりだけは、短い形
    // （hitExtra）にして、入らなければ次の段に必ず出す（賭けの結果なので）
    if (extras && lowExtras) {
      extras.classList.add('low');
      var firstLi = extras.firstElementChild;
      Array.prototype.forEach.call(extras.children, function (li) {
        if (li.offsetTop >= firstLi.offsetTop + firstLi.offsetHeight && !li.classList.contains('hit')) li.hidden = true;
      });
    }
    fitRows(list);
    openCue(v, sh);
    // いま歌っている・歌った組（なければ次の組。全員のあとは大トリ）が一覧の箱の中に見えるように送る（決まった位置なので見本でも同じ絵）
    var focus = list.querySelector('.sh-row.current') || list.querySelector('.sh-row.next') || (sh.done ? list.lastElementChild : null);
    if (focus) list.scrollTop = Math.max(0, focus.offsetTop - list.clientHeight / 2 + focus.offsetHeight / 2);
    if (spin && stage.mode === 'spin' && !stage.started) {
      stage.started = true;
      var labels = Dopa.config.grades.map(function (g) { return g.label; });
      ui.reel.spin([reel], [gradeLabelOf(stage.grade)], 'gradeSpin', gradeStopped, { fx: GRADE_FX, root: screen, glyphs: labels });
      return;
    }
    scheduleShow();
    // T-620：勝ち組を発表した画面（最後の組のリールが止まった描き直し・見本・開き直し）で待ちを始める。勝ち組と組の得点は進むまで見える
    if (finished) ui.notice.arm(screen);
  }

  // 画面を離れる：タイマーを止める。自分の描き直しでなければ、回っているリールと曲も止め、見せ方を捨てる（FX1）
  function leaveShow() {
    ui.notice.cancel(); // T-620：全員のあとの待ちを止める（proceed は出さない。自分の描き直しでは、描いたあとの arm が入れ直す）
    stopTimer();
    if (showRun.keep) return;
    ui.reel.cancel();
    ui.music.stop();
    stage = null;
    wait = null;
  }


  // ---- 見本（UC5：決まったシードと決まった操作で作る） ----

  // 決まった操作で進める：year は advance、picks がその phase の操作を返せばそれ、ほかは Dopa.sim.decide(balanced)。
  // until(view, state) が true になったら true
  function driveWith(until, picks) {
    for (var i = 0; i < STEP_CAP; i++) {
      var s = ui.app.state;
      if (until(Dopa.engine.view(s), s)) return true;
      var acts = Dopa.engine.actions(s);
      if (!acts.length) return false;
      var a = s.phase === 'year' ? acts[0] : (picks && picks(s, acts)) || Dopa.sim.decide(s, 'balanced');
      ui.act(a);
    }
    return false;
  }

  function firstOf(acts, type) {
    for (var i = 0; i < acts.length; i++) if (acts[i].type === type) return acts[i];
    return null;
  }

  // 本番を index 組が歌ったところまで進める（perform を出すだけ）
  function performTo(index) {
    for (var i = 0; i < STEP_CAP; i++) {
      var sh = view().show;
      if (sh.index >= index || sh.done) return sh.index >= index;
      ui.act(ui.findAction('perform'));
    }
    return false;
  }

  function stillAt(phase) {
    return function (seed) {
      ui.pace.reset(true);
      ui.newGame(seed);
      if (!ui.drive(ui.at(phase, 1))) throw new Error(phase + ' の 1年目に着きません（seed ' + seed + '）');
    };
  }

  // 見本 order:hot・adjust・confirm（T-711）：声がけしていない今年の話題の歌手がトリ・大トリでない位置にいる、1年目の8組の曲順の発表。
  // ok(state) が true になる最初のシード。急な話は guest が true なら呼ぶ
  // sign：スポンサー営業の決まった操作（ui.signWith。見本 breaks）
  function hotOrder(seed, guest, ok, sign) {
    var full = Dopa.config.cast.perTeam * 2;
    for (var s = seed; s < seed + PRESET_TRIES; s++) {
      ui.pace.reset(true);
      ui.newGame(s);
      if (!driveWith(function (v, st) { return ui.at('order', 1)(v, st) || v.year > 1; }, function (st, acts) {
        return (sign && sign(st, acts)) || (guest && st.phase === 'guest' ? firstOf(acts, 'inviteGuest') : null);
      }) || ui.app.state.phase !== 'order') continue;
      var o = view().order;
      noteBase(view()); // 見本は動かしてから描くので、動かす前の順を覚えておく
      var hot = hotToMove(o);
      if (o.slots.length !== full || !hot || hot.x.booked || (guest && !o.guestAt)) continue;
      if (!ok || ok(hot, o)) return true;
    }
    return false;
  }
  // 見本 order:last・show:last（T-712）：2〜LAST_YEARS 年目の曲順の発表で、ok(view.order) が true になる最初のシードと年
  var LAST_YEARS = 3;
  function lastOrder(seed, ok) {
    for (var s = seed; s < seed + PRESET_TRIES; s++) {
      ui.pace.reset(true);
      ui.newGame(s);
      for (var y = 2; y <= LAST_YEARS; y++) {
        if (!ui.drive(ui.at('order', y))) break;
        noteBase(view());
        if (ok(view().order)) return true;
      }
    }
    return false;
  }
  function hotTo(hot, index) {
    ui.act(ui.findActionWith('swap', { a: hot.i, b: index }));
    return view().order;
  }

  ui.defineScreen('order', {
    render: renderOrder,
    // 画面を離れるとき：くわしく見るシートを閉じる（T-605）
    leave: function () {
      ui.singerInfo.close();
    },
    open: stillAt('order'),
    presets: {
      // 降板で11組になり、急な話の時刻が出ている：降板の知らせでは枠を詰め（shrink）、急な話は呼ぶ（inviteGuest）決まった操作で、
      // 1年目の曲順の発表が「出場が config.cast.perTeam × 2 より1組少なく、guestAt がある」になる最初のシード
      'after-dropout': function (seed) {
        ui.pace.reset(true);
        var full = Dopa.config.cast.perTeam * 2;
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          var ok = driveWith(function (v, st) {
            return (st.phase === 'order' && v.year === 1) || v.year > 1;
          }, function (st, acts) {
            if (st.phase === 'trouble') return firstOf(acts, 'shrink');
            if (st.phase === 'guest') return firstOf(acts, 'inviteGuest');
            return null;
          });
          var v = view();
          if (ok && ui.app.state.phase === 'order' && v.year === 1 && v.order.slots.length === full - 1 && v.order.guestAt) return true;
        }
        return false;
      },
      // 今年の話題の歌手がいて、急な話もある年（動かす前。「トリへ」「大トリへ」が出ている。H-066 の「急な話の行が出る年の8組」もこれで見る）
      hot: function (seed) {
        return hotOrder(seed, true);
      },
      // 話題の歌手を大トリに入れて、調整の見込みが出ている（払ったあとの残りが0以上の最初のシード）
      adjust: function (seed) {
        return hotOrder(seed, false, function (hot, o) {
          var after = hotTo(hot, o.ootoriIndex);
          return after.adjust.length > 0 && after.leftAfterBreaks >= 0;
        });
      },
      // 降りる社の箱（T-714）：指名の歌手がいるトリ・大トリに、話題の歌手を入れて、その社が降り、残りも0を割る見込み（字がいちばん多い）
      breaks: function (seed) {
        return hotOrder(seed, false, function (hot, o) {
          var by = findBy(view().policy.binds, 'key', 'nominate');
          var at = by ? o.slots.findIndex(function (x) { return x.singerId === by.singerId; }) : -1;
          if (at < 0 || at === hot.i || !ui.findActionWith('swap', { a: Math.min(hot.i, at), b: Math.max(hot.i, at) })) return false;
          var after = hotTo(hot, at);
          return after.breaks.length > 0 && after.leftAfterBreaks < 0;
        }, ui.signWith(function (o) { return !!o.nominee && !!o.nominee.slot; }));
      },
      // 打診で呼んだラストステージの歌手が大トリに立ち、はじめから調整がある（動かす前。T-712）。大トリを約束した歌手は引退でなく（戻すと
      // 上乗せが減る）、ほかに合計の増える入れ替えもある年（字がいちばん多い形）
      last: function (seed) {
        return lastOrder(seed, function (o) {
          var p = pushOf(o);
          return !!p && o.leftAfterBreaks >= 0 && !findBy(o.slots, 'singerId', p.back).lastStage && !!hotToMove(o);
        });
      },
      // 確定の1回目を押したところ（払うと残りが0を割って、ケチ進行になる年。字がいちばん多い）
      confirm: function (seed) {
        var ok = hotOrder(seed, true, function (hot, o) {
          var after = hotTo(hot, o.ootoriIndex);
          return after.adjust.length > 0 && after.leftAfterBreaks < 0;
        });
        if (ok) ui.orderAsk.queue();
        return ok;
      },
    },
  });

  ui.defineScreen('show', {
    render: renderShow,
    leave: leaveShow,
    open: stillAt('show'),
    presets: {
      // 6組目のあと（グラフの途中）
      mid: function (seed) {
        stillAt('show')(seed);
        return performTo(MID_AFTER);
      },
      // 大トリの直前で接戦：1年目の本番で、トリまで歌ったときの組の得点の差が config.show.close.range（接戦ボーナスの幅）以内の最初のシード
      ootori: function (seed) {
        ui.pace.reset(true);
        var range = Dopa.config.show.close.range;
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(ui.at('show', 1))) continue;
          if (!performTo(view().show.total - 1)) continue;
          var sc = view().show.scores;
          if (Math.abs(sc.shu - sc.gin) <= range) return true;
        }
        return false;
      },
      // 全員のあと：勝ち組の発表（静止画）と「結果へ」
      done: function (seed) {
        stillAt('show')(seed);
        return performTo(view().show.total) && view().show.done;
      },
      // show:mid と同じシードで、次の1組（7組目）の出来のリールが回っている途中の静止画（T-407。グラフと得点はその組の前まで）
      grade: function (seed) {
        stillAt('show')(seed);
        if (!performTo(MID_AFTER)) return false;
        var before = view();
        var r = ui.act(ui.findAction('perform'));
        var perf = eventOf(r && r.events, 'performed');
        if (!perf) return false;
        stage = { index: perf.index, singerId: perf.singerId, grade: perf.grade, before: before, mode: 'frozen', started: true, fresh: false, announced: false };
        return true;
      },
      // 伝説の名演が出た直後（T-407）：1年目の本番を perform で進め、出来が伝説の名演（config.producer.legendGrade）の組が出た
      // 最初のシードの、その組が歌ったところ（金の光の静止画）。
      // T-620（宿題 H-064 (1)）：伝説の名演が最後の組に出た直後は全員が歌い終わった画面（view.show.done。勝ち組の発表）になり金の光・札が
      // 出ないので、その組のあとにまだ歌う組がある（view.show.done が false）ときだけ着いたことにする。最後の組だけに出たシードは飛ばす
      legend: function (seed) {
        ui.pace.reset(true);
        var want = Dopa.config.producer.legendGrade;
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(ui.at('show', 1))) continue;
          for (var k = 0; k < STEP_CAP && !view().show.done; k++) {
            var perf = eventOf(ui.act(ui.findAction('perform')).events, 'performed');
            if (perf && perf.grade === want && !view().show.done) return true;
          }
        }
        return false;
      },
      // T-711：約束を破って話題の歌手をトリに入れた年の、トリが歌ったところ（order:adjust と同じ作り方で、入れる先がトリ。上乗せの印と、動かした歌手の赤い札）
      hot: function (seed) {
        if (!hotOrder(seed, false, function (hot, o) {
          var after = hotTo(hot, o.toriIndex);
          return after.adjust.length > 0 && after.leftAfterBreaks >= 0;
        })) return false;
        ui.act(ui.findAction('proceed'));
        if (!ui.drive(ui.at('show', 1))) return false;
        return performTo(view().show.toriIndex + 1);
      },
      // ラストステージの歌手がトリで歌ったところ（T-712。大トリだと、歌い終えると勝ち組の発表に替わる）
      last: function (seed) {
        if (!lastOrder(seed, function (o) { return o.slots[o.toriIndex].lastStage; })) return false;
        if (!ui.drive(function (v, st) { return st.phase === 'show'; })) return false;
        return performTo(view().show.toriIndex + 1) && view().show.slots[view().show.toriIndex].lastStage;
      },
      // 出演交渉で当たった歌手が歌ったところ（T-718）：1年目に大穴の列でまとめて回し、大穴で当たった歌手（いちばん大きい上乗せ）が、
      // 最後の組より前で歌った最初のシード
      hit: function (seed) {
        ui.pace.reset(true);
        var top = Math.max.apply(null, Dopa.config.booking.tiers.map(function (t) { return t.value; }));
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          var columned = false;
          if (!driveWith(ui.at('show', 1), function (st, acts) {
            if (st.phase !== 'booking' || columned) return null;
            columned = true;
            return acts.filter(function (a) { return a.type === 'pickTier'; }).pop();
          })) continue;
          var slots = view().show.slots;
          var at = slots.findIndex(function (x) { return x.hitBoost === top; });
          if (at >= 0 && at < slots.length - 1) return performTo(at + 1);
        }
        return false;
      },
      // 急な話を呼んだ年の本番の途中（T-503。D-057 (2)）：急な話は呼ぶ（inviteGuest）決まった操作（ほかは ui.drive の見本の進め方）で、
      // 1年目の本番に急な話の時刻（view.show.guestAt）がある最初のシード。自局の線が急な話の時刻を越える組まで歌ったところの静止画
      guest: function (seed) {
        ui.pace.reset(true);
        var pick = function (st, acts) {
          return st.phase === 'guest' ? firstOf(acts, 'inviteGuest') : null;
        };
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(function (v, st) { return ui.at('show', 1)(v, st) || v.year > 1; }, pick) || ui.app.state.phase !== 'show') continue;
          var g = view().show.guestAt;
          if (!g) continue;
          for (var k = 0; k < STEP_CAP; k++) {
            var sh = view().show;
            if (sh.done) break;
            var last = sh.curve.length ? sh.curve[sh.curve.length - 1] : null;
            if (last && last.minute > g.time) return true;
            ui.act(ui.findAction('perform'));
          }
        }
        return false;
      },
    },
  });
})();
