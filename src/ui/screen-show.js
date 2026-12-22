// 画面 order・show（曲順の発表・本番。T-209。企画書2節「1年の流れ」・4節「視聴率のしくみ」・11節、
// docs/api.md 4節・4.1節・5節（swap・perform・proceed）・6節（performed）・7節の order・show、9.5節の秒数。D-015）。
// どちらも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。押せるかどうかは actions() で決める。
// - order：出る順（時刻・組・名前）、トリと大トリ（toriIndex・ootoriIndex）、急な話の時刻（guestAt）、見込み（outlook.label）。
//   ▲▼で隣の組と入れ替える（swap { a, b }。a < b。ui.findActionWith で actions() から引く）。そのまま「決めて先へ」で進める（最少1タップ）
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
  var MID_AFTER = 6; // 見本 show:mid：この組数が歌ったあと（完了条件「6組目のあと」）
  var CHART_TOP = 60; // グラフの縦軸の上（%）。下は 0
  var CHART_LINES = [20, 40]; // グラフの横の目盛り（%）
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
  var orderKeep = { top: null }; // 入れ替えたあとに一覧の送り位置を戻す（画面の中だけ）
  ui.onNewGame(function () {
    orderKeep.top = null;
  });

  function swapButton(label, mark, a, b, listBox) {
    var action = a >= 0 ? ui.findActionWith('swap', { a: a, b: b }) : null;
    return el('button', {
      type: 'button',
      class: 'od-move',
      'data-swap': a + ':' + b,
      'aria-label': label,
      disabled: !action,
      text: mark,
      onclick: function () {
        orderKeep.top = listBox.scrollTop;
        ui.run(action);
      },
    });
  }

  function orderRow(v, o, slot, i, moved, listBox, narrow) {
    var s = singerOf(v, slot.singerId);
    var tori = i === o.ootoriIndex ? 'ootori' : i === o.toriIndex ? 'tori' : null;
    var n = o.slots.length;
    // T-605：左の列は 時刻／組。真ん中は 名前（＋トリ・大トリ）／ 印（顔・ジャンルの印・ランク・持ち味の札・★テーマ。入らなければ折る）で、
    // 1つのボタン（押すとくわしく見るシート。名前の右の小さな「i」が目印）。ジャンルの名前の字は印（ジャンルの印）に替えた
    // 狭い形（T-605 の直し）では、トリ・大トリの札を印の行（狭い形の印のうしろ）に移し、名前の行を名前に使う（幅320でも名前を切らない）
    var toriText = tori === 'ootori' ? '大トリ' : 'トリ';
    var onChip = tori ? ui.slotOnChip(s, toriText) : null; // T-709：声がけの枠どおりの位置なら、位置の札が枠の札を兼ねる
    var toriChip = tori ? el('span', { class: 'chip gold od-tori' + (onChip ? ' with-voice' : ''), 'data-tori': tori, 'data-booked': onChip, 'data-nowrap': true, text: toriText }) : null;
    var main = s
      ? el('button', {
        type: 'button',
        class: 'od-main od-who',
        'data-info': s.id,
        'aria-label': s.name + 'をくわしく見る',
        onclick: function () { ui.singerInfo.open(s.id); },
      }, [
        el('span', { class: 'od-name-line' }, [
          el('span', { class: 'od-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name }),
          narrow || onChip ? null : toriChip,
          el('span', { class: 'sg-info-i od-i', 'aria-hidden': 'true', text: 'i' }),
        ]),
        el('span', { class: 'od-tag-line' }, [ui.singerTag(s, { narrow: narrow, booked: !onChip }), narrow || onChip ? toriChip : null]),
      ])
      : el('span', { class: 'od-main' }, [el('span', { class: 'od-name', 'data-name': 'clip', text: slot.singerId })]);
    return el('li', { class: 'od-row team-' + slot.team + (moved ? ' moved' : '') + (tori ? ' is-' + tori : ''), 'data-index': i, 'data-singer': slot.singerId }, [
      el('span', { class: 'od-left' }, [
        el('span', { class: 'od-time', 'data-nowrap': true, text: slot.timeLabel }),
        el('span', { class: 'chip od-team team-' + slot.team, 'data-nowrap': true, text: teamLabel(v, slot.team) }),
      ]),
      main,
      swapButton('ひとつ前へ', '▲', i - 1, i, listBox),
      swapButton('ひとつ後ろへ', '▼', i, i + 1 < n ? i + 1 : -1, listBox),
    ]);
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
      listBox.appendChild(orderRow(v, o, slot, i, moved.indexOf(i) >= 0, listBox, narrow));
    });
    root.appendChild(
      el('div', { class: 'screen show-order order fit' + (narrow ? ' rows-narrow' : '') }, [
        ui.eventHead(v, '曲順の発表', '後半ほど見ている人が多い。最後の2組がトリと大トリ。'),
        el('section', { class: 'od-sum' }, [
          el('p', { class: 'od-sum-row' }, [
            el('span', { class: 'od-sum-label', 'data-nowrap': true, text: '見込み' }),
            el('strong', { class: 'chip od-outlook outlook-' + o.outlook.key, 'data-nowrap': true, text: o.outlook.label }),
            el('span', { class: 'od-sum-label', 'data-nowrap': true, text: '出場' }),
            el('strong', { class: 'od-count', 'data-nowrap': true, text: o.slots.length + '組' }),
          ]),
          o.guestAt
            ? el('p', { class: 'od-sum-row od-guest', 'data-guest': o.guestAt.timeLabel }, [
              el('span', { class: 'od-sum-label', 'data-nowrap': true, text: '急な話' }),
              el('strong', { class: 'chip gold', 'data-nowrap': true, text: o.guestAt.timeLabel + ' に中継' }),
            ])
            : null,
          el('p', { class: 'od-hint', text: '▲▼で隣と入れ替え。そのままでも進める。' }),
        ]),
        listBox,
        ui.primaryRow('決めて先へ', ui.findAction('proceed')),
      ]),
    );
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
  //   （ui.music.play(genre, singer.tune, { seconds })。seconds はその組の待ち＝perform 秒、早送りなら 1/3）→ 出来のリールが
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
  //   早送りの切りかえ：いまの待ちの残りは変えない（次の組の待ちから新しい速さ）。描き直さず、ボタンの字だけを直す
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
  var lastSong = { value: null }; // 最後に求めた曲 { genre, tune, seconds }（qa の式が「曲の秒数が間を超えない」を見る）
  ui.onNewGame(function () {
    stopTimer();
    wait = null;
    stage = null;
    lastSong.value = null;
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
      lastSong.value = { genre: singer.genre, tune: singer.tune, seconds: waitMs / 1000 };
      ui.music.play(singer.genre, singer.tune, { seconds: waitMs / 1000 });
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

  function fastLabel(fast) {
    return fast ? 'ふつう ×1' : '早送り ×' + ui.pace.fastForward;
  }

  // 早送りの切りかえ：いまの待ちの残りとリールはそのまま（次の組から新しい速さ）。描き直さずにボタンの字を直す
  function toggleFast(e) {
    ui.pace.toggleFast();
    var b = e && e.currentTarget;
    if (!b) return;
    var fast = ui.pace.fast();
    b.setAttribute('aria-pressed', fast ? 'true' : 'false');
    b.textContent = fastLabel(fast);
  }

  // 画面に描いている本番の値（リールが回っているあいだは perform の前の view.show。そのほかは view.show）
  function shownShow() {
    return spinning() ? stage.before.show : view().show;
  }

  ui.showRun = {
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
    chartTop: function () {
      return CHART_TOP;
    },
  };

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
  function introLine(v, slot, singer) {
    return el('p', { class: 'sh-now-intro' }, [
      el('span', { class: 'chip sh-now-team team-' + slot.team, 'data-nowrap': true, text: teamLabel(v, slot.team) }),
      singer ? ui.singerTag(singer, { narrow: true }) : null,
      singer ? el('span', { class: 'sh-now-genre', 'data-name': 'clip', text: singer.genreLabel }) : null,
    ]);
  }

  function nextLine(v, sh, i) {
    var next = sh.slots[i];
    if (!next) return null;
    var s = singerOf(v, next.singerId);
    var t = toriOf(i, sh);
    return el('p', { class: 'sh-next', 'data-next': i }, [
      el('span', { class: 'sh-next-label', 'data-nowrap': true, text: '次 ' + next.timeLabel }),
      s ? ui.singerTag(s, { narrow: true }) : null,
      el('span', { class: 'sh-next-name', 'data-name': 'clip', 'data-sname': s ? s.id : null, text: s ? s.name : next.singerId }),
      t ? el('span', { class: 'chip gold sh-next-tori', 'data-nowrap': true, text: t }) : null,
    ]);
  }

  // 全員のあと：勝ち組の発表（view.show.winner・winnerLabel。組の名前は view.teams）。sh は全員のあとの view.show
  function doneCard(v, sh) {
    var w = sh.winner || null;
    var fresh = !!stage && stage.announced && !ui.motion.reduced();
    return el('section', { class: 'sh-now is-done' + (w ? ' win-' + w : '') + (fresh ? ' enter' : ''), 'data-winner': w || '' }, [
      el('div', { class: 'sh-now-body' }, [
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

  // いま歌っている・歌った組の札。reel：回っている出来のリールの箱（回っているあいだ）
  function nowCard(v, sh, reel) {
    if (sh.done) return doneCard(v, sh);
    var singing = reel ? stage.index : sh.index - 1; // 札に出す組の位置
    var cur = singing >= 0 ? sh.slots[singing] : null;
    if (!cur) {
      return el('section', { class: 'sh-now is-open', 'data-singing': -1 }, [
        el('div', { class: 'sh-now-body' }, [
          el('p', { class: 'sh-now-kicker', 'data-nowrap': true, text: '放送開始の前' }),
          el('p', { class: 'sh-now-name', 'data-name': 'clip', text: 'オープニング' }),
          nextLine(v, sh, 0),
        ]),
        el('div', { class: 'sh-grade-box' }, [
          el('span', { class: 'sh-grade-label', 'data-nowrap': true, text: '出来' }),
          el('strong', { class: 'sh-grade', 'data-nowrap': true, text: '—' }),
        ]),
      ]);
    }
    var s = singerOf(v, cur.singerId);
    var tori = toriOf(singing, sh);
    var fresh = !!stage && stage.fresh && stage.index === singing;
    var deco = fresh && !ui.motion.reduced();
    var gradeKey = reel ? null : cur.grade;
    var cls = 'sh-now team-' + cur.team + (tori ? ' is-' + (tori === '大トリ' ? 'ootori' : 'tori') : '') + (gradeKey ? ' grade-' + gradeKey : '') + (deco ? ' enter' : '');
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
    return el('section', { class: cls, 'data-singing': singing }, [
      gradeKey === 'legend' ? el('span', { class: 'sh-legend-glow', 'aria-hidden': 'true' }) : null,
      el('div', { class: 'sh-now-body' }, [
        el('p', { class: 'sh-now-kicker', 'data-nowrap': true, text: cur.timeLabel + '　' + (singing + 1) + '／' + sh.total + '組目' + (tori ? '　' + tori : '') }),
        el('p', { class: 'sh-now-name', 'data-name': 'clip', 'data-sname': s ? s.id : null, text: s ? s.name : cur.singerId }),
        introLine(v, cur, s),
        gradeKey === 'legend' ? el('p', { class: 'sh-legend-tag', 'data-nowrap': true, text: '★ ' + cur.gradeLabel + ' ★' }) : nextLine(v, sh, singing + 1),
      ]),
      gradeBox,
    ]);
  }

  // 分ごとの視聴率のグラフ（自局と他局3つ）。横は放送の始まりから終わり（config.show.start・end）、縦は 0〜CHART_TOP %。
  // 目標の線（view.target）と急な話の時刻の印（view.show.guestAt）。grow：いま伸びた線の範囲 { from, to }（分。飾り）
  function chart(v, sh, grow) {
    var cfg = Dopa.config.show;
    var span = cfg.end - cfg.start;
    function x(minute) {
      return ((minute - cfg.start) / span) * CHART_W;
    }
    function y(value) {
      return (1 - Math.min(value, CHART_TOP) / CHART_TOP) * CHART_H;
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
    CHART_LINES.forEach(function (val) {
      line(0, y(val), CHART_W, y(val));
      labels.push(el('span', { class: 'sh-ylab', style: 'top:' + pct(1 - val / CHART_TOP), 'data-nowrap': true, text: String(val) }));
    });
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
    return el('section', { class: 'sh-chart', 'aria-label': '分ごとの視聴率' }, [legend, plot]);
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
    var onChip = t ? ui.slotOnChip(s, t) : null;
    var gradeCell;
    if (slot.grade) gradeCell = el('span', { class: 'sh-row-grade g-' + slot.grade, 'data-grade': slot.grade, 'data-nowrap': true, text: slot.gradeLabel + ' +' + slot.score });
    else gradeCell = el('span', { class: 'sh-row-grade none', 'data-nowrap': true, text: cur && singing ? '歌唱中' : isNext ? '次' : '—' });
    return el('li', { class: 'sh-row team-' + slot.team + (slot.grade ? ' sung' : '') + (cur ? ' current' : '') + (isNext ? ' next' : ''), 'data-index': i, 'data-singer': slot.singerId }, [
      el('span', { class: 'sh-row-time', 'data-nowrap': true, text: slot.timeLabel }),
      s ? ui.singerTag(s, { narrow: true }) : null, // T-605：狭い形の印（顔・ジャンルの印・ランク）
      el('span', { class: 'sh-row-name', 'data-name': 'clip', 'data-sname': s ? s.id : null, text: s ? s.name : slot.singerId }),
      s && !onChip ? ui.slotBadge(s.booked) : null, // T-709：声がけの枠の札（幅320では出さない。show.css）
      t ? el('span', { class: 'chip gold sh-row-tori' + (onChip ? ' with-voice' : ''), 'data-booked': onChip, 'data-nowrap': true, text: t }) : null,
      gradeCell,
    ]);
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
    var extras = sh.extras.length
      ? el('ul', { class: 'sh-extras', 'aria-label': '番組の顔ぶれ' }, sh.extras.map(function (x) {
        return el('li', { class: 'chip', 'data-name': 'clip', text: x });
      }))
      : null;
    // 線が伸びる飾り：止まった直後で、この組の前の線があるとき（動きを減らす設定では付けない）
    var grow = null;
    if (stage && stage.fresh && !ui.motion.reduced() && stage.before.show.curve.length && sh.curve.length) {
      var prev = stage.before.show.curve;
      grow = { from: prev[prev.length - 1].minute, to: sh.curve[sh.curve.length - 1].minute };
    }
    var paused = ui.pace.paused();
    var fast = ui.pace.fast();
    // T-620：全員のあとでリールが止まっていれば（勝ち組の発表）知らせだけの画面。「まもなく結果へ進む」の1行と減っていく帯を主ボタンの上に
    // 出す（主ボタン「結果へ」は残す：押せばすぐ。T-607 の予算会議の「決めて先へ」と同じ形）。最後の組のリールが回っている
    // 途中は今までどおり「結果へ」だけ（押すとリールと曲を止めて結果へ）
    var finished = showDone && !spin;
    var actions = showDone
      ? ui.primaryRow('結果へ', ui.findAction('proceed'))
      : el('div', { class: 'actions row' }, [
        el('button', {
          type: 'button',
          class: 'ghost sh-fast',
          'aria-pressed': fast ? 'true' : 'false',
          text: fastLabel(fast),
          onclick: toggleFast,
        }),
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
