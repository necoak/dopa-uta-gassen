// 画面 year（年の進行。T-203。企画書2節「時間の進み方」・11節、docs/api.md 4.2節・7節）：
// 何年目、日付、大晦日まで あと何日、予算の残りと増減、今年の方針（ui.policyBox）、月の帯、次の予定（12月の終わりは今日の予定も）、
// 勢いのある歌手、年表（主な話だけ。.scroll の箱。T-610）。
// 自動の進み：config.timing の進み方の秒数（view.period.key）ごとに actions() の advance を出して描き直す。
// 止める・早送りは画面だけの操作で、エンジンには届かない（docs/api.md 4.1節）。
// 見本と ?screen= で開いたときは止めて開く（UC5。タイマーを動かさない）。
// 年をまたいだ知らせ（T-210。宿題 H-015 の (2)）：nextYear で引退・デビューした歌手を、4月1日のこの画面に出す（ui.newYearNotice。src/ui/app.js）。
// 何もなければ出さない（V3）。
// T-302（宿題 H-040 の (1)）の「知らせのある4月1日は止めた状態で始め、『▶ 進める』で消す」は、T-607 でやめた（PO の判断 (11)。
// D-051 の置き換え。企画書15.3「知らせだけの画面を止める画面にしない」）。いまは止めずに出し、最初の1歩の待ちを知らせの秒数
// （config.timing.noticeHold）より短くしない（stepSeconds）。最初の1歩か、知らせを押したときに消える。止める・早送りでは消さない。
// T-607：スポンサーの好調（view の notice.only。知らせだけの画面）は、イベントの知らせ（下の T-406）を notice.holdSec 秒出し、
// ニュースの画面へ移らずに proceed を出して年の進行を続ける（押せば・地を押せばすぐ。止めれば知らせも止まる）。
// T-406（M4。docs/backlog.md「T-406 の完了条件」、docs/api.md 9節「演出・音・振動」）：
// - イベントの知らせ：自動の進みの advance が eventOpened を出したら、この画面の上に知らせ（.y-flash）を ui.motion.ms('eventFlash') の
//   あいだ出し（根に data-fx="flash:event"、音 event）、終わったらその画面へ切りかえる（ui.route）。勝手に起きた降板（trouble）と
//   不祥事（news の scandal）は赤い知らせ（data-fx="flash:alarm"、音 alarm、振動 alarm）。知らせの名前と中身は view から読む
//   （予定のイベントは advance の前の view.next.label、勝手に起きたものはその phase の view の kindLabel・headline・name など）。
//   エンジンには advance を1回出したきり（FX1）。知らせはタップを求めず自分で消え、押すとすぐその画面へ（エンジンに何も出さない）。
//   止める：知らせも止まる（残りの時間を持ち、「▶ 進める」で残りから続ける）。早送り：出ている知らせの長さは変えない（次の知らせから）。
//   見本と ?screen= では、ui.motion.live(true) のときだけ知らせを出す（それ以外は前と同じく、すぐその画面へ）
// - 好調の知らせ（hold）は、出た直後の短いあいだ（ui.notice.tapGuardMs）のタップでは閉じない（H-065 (1)。知らせだけの画面と同じ
//   ui.notice.tooSoon）。ほかの知らせは、押してもその画面が開いて中身が読めるので、今までどおりすぐ開く
// - 履歴の流れ方（飾り）：新しい行が上から入る、予算が動いた行の増減の色の光、日付と月の帯の進み。見本と動きを減らす設定では付けない
// - H-078：年表を送って読んでいるあいだは、描き直しても読んでいた行を画面の同じ高さに残す（holdFeed・restoreFeed）
// - T-712（企画書16.5・16.7。D-082・D-083）：引退宣言（イベント retireAnnounced）と打診の前の活動自粛（suspended の before）は、年の進行を
//   止めない知らせの箱（.y-mid[data-mid]。年をまたいだ知らせと同じ形）を履歴の上に出し、次の1歩の待ちを知らせの秒数（noticeHold）より短く
//   しない。押せばすぐ、押さなければ次の1歩で消える。同じ1歩でイベントも開いたときは、箱を読めるだけ出してから、そのイベントの知らせを出す
//   （queued）。履歴の行（feed の alert）は目立たせる。音は宣言 event、活動自粛 alarm と振動
// - 音の切りかえ（data-sound）：目標の行の右。T-403 と同じ ui.store.togglePref('sound')。主ボタンにしない
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  var PRESET_TRIES = 200; // 見本 year:newyear・year:alarm を探すシードの数（画面だけの数。ゲームの数ではない）
  // 知らせの演出の名前（ui.motion.log の name・画面の根の data-fx）と、求める音・振動（FX8）
  var FLASH_FX = { event: 'flash:event', alarm: 'flash:alarm', hold: 'flash:notice' };
  var FLASH_CUE = { event: 'event', alarm: 'alarm' };
  var FLASH_BUZZ = { event: null, alarm: 'alarm' };
  // 知らせの帯の字（画面の言葉。名前と中身は view から）
  var FLASH_BAND = { scheduled: '予定のイベント', news: 'ニュース速報', trouble: '急な知らせ', guest: '急な話' };
  var FLASH_HINT = 'タップですぐ開く';
  var HOLD_HINT = 'まもなく閉じる・タップですぐ'; // 知らせだけの知らせ（T-607。好調）：閉じたら年の進行が続く
  var NEWS_HINT = 'まもなく消える・タップで閉じる'; // 年をまたいだ知らせ（T-607。止めない）

  // 早送りの倍率 FAST_FORWARD と、止める・早送りの状態は app.js の ui.pace にある（T-209 で移した。本番 screen-show.js と同じ状態を使う）。
  // 画面を離れても残す（イベントの画面から戻ったときに同じ速さで続ける）。タイマーはこの画面が持つ
  // timer：年の進行の1歩か、出ている知らせのタイマー（いつも1つだけ）。keep：自分で描き直すあいだ（leave で知らせを消さない）
  var run = { timer: null, keep: false, wait: null };
  // flash：出ている知らせ（なければ null）。{ kind: 'event'|'alarm', key, day, band, name, sub, frozen（見本の静止画）,
  //   shownAt（出した時刻）, entry（ui.motion.begin の行）, left（残りのミリ秒）, resumedAt（タイマーを入れた時刻） }
  var flash = null;
  // seen：履歴の流れ方の飾りのために、前に描いた年・年表の主な話の行の数・小さな動きの数・日・月を覚える（画面の中だけ。ゲームの数ではない）
  var seen = { year: null, feed: 0, minor: 0, day: null, month: null };
  // mid：年の途中の知らせ（T-712）。{ year, shownAt, items: [{ kind: 'retire'|'suspend', singerId, text }] }。queued：箱のあとに出すイベントの知らせ（flash の形）
  var mid = null;
  var queued = null;
  // T-714：broken はスポンサーの撤退（縛りを破った確定の直後。{ kind, sponsorId, name, text, amount }）
  var MID_LABEL = { retire: '引退宣言', suspend: '活動自粛', broken: '撤退' };
  var MID_TEXT = {
    last: 'この番組がラストステージになる',
    away: 'ほかの場で最後を迎える。声がけ料は戻る',
    free: '最後の舞台は未定。打診で頼める',
    suspend: '今年は出られない。空いた枠は打診で埋める',
    lost: '今年は出られない。声がけ料は戻らない。空いた枠は打診で埋める', // 声がけした歌手
  };
  // advance のイベントから、年の途中の知らせを作る（なければ null）
  function midOf(year, events) {
    var items = [];
    (events || []).forEach(function (e) {
      if (e.type === 'sponsorBroken') items.push({ kind: 'broken', sponsorId: e.sponsorId, name: e.name, text: '約束を守れなかった：' + e.text, amount: e.amount });
      if (e.type === 'retireAnnounced') items.push({ kind: 'retire', singerId: e.singerId, text: e.lastStage ? MID_TEXT.last : e.away ? MID_TEXT.away : MID_TEXT.free });
      if (e.type === 'suspended' && e.before) items.push({ kind: 'suspend', singerId: e.singerId, text: e.booked ? MID_TEXT.lost : MID_TEXT.suspend });
    });
    return items.length ? { year: year, shownAt: now(), items: items } : null;
  }
  // 箱を閉じる（押した・次の1歩）。待たせていたイベントの知らせがあれば、続けて出す
  function closeMid() {
    mid = null;
    var f = queued;
    queued = null;
    if (f) showFlash(f);
    return !!f;
  }
  var FAST_FORWARD = ui.pace.fastForward;
  ui.yearRun = {
    reset: function (paused) {
      stop();
      dropFlash();
      ui.pace.reset(paused);
    },
    state: function () {
      return {
        paused: ui.pace.paused(),
        fast: ui.pace.fast(),
        ticking: run.timer !== null,
        flash: flash ? { kind: flash.kind, key: flash.key, name: flash.name, frozen: flash.frozen, left: flash.left, hold: !!flash.hold, shownAt: flash.shownAt } : null,
        mid: mid ? { shownAt: mid.shownAt, items: mid.items.slice(), queued: queued ? queued.key : null } : null, // T-712：年の途中の知らせ
        enteredAt: enteredAt, // 年の進行に入った時刻（T-709。すぐのタップを受けない守り）
        wait: run.wait, // いま入れた1歩の待ち（ミリ秒。T-607：年をまたいだ知らせのある4月1日は知らせの秒数まで待つ）
      };
    },
    fastForward: FAST_FORWARD,
    // 自己テスト（T-712）：いまの state とイベントから、年の途中の知らせの箱を出し直して止める（確かめて閉じたあと、見本の形に戻す）
    remid: function () {
      ui.pace.reset(true);
      stop();
      mid = midOf(ui.app.state.year, ui.app.events);
      redraw();
    },
    // 見本と自己テスト（T-607）：いまの state と advance のイベント（events）から、知らせを止めた静止画にして描く（before は advance の前の
    // view。予定のイベントの名前に使う）。知らせが作れなければ false。自己テストが好調の知らせを押して確かめたあと、元に戻すのに使う
    freeze: function (before, events) {
      dropFlash();
      var f = flashOf(before, events);
      if (!f) return false;
      f.frozen = true;
      flash = f;
      redraw(); // 描き直す（leave で知らせを捨てない）
      return true;
    },
  };
  ui.onNewGame(function () {
    dropFlash();
    mid = null;
    queued = null;
    seen = { year: null, feed: 0, minor: 0, day: null, month: null };
    detail = false;
    held = null;
    unread = 0;
  });

  function now() {
    var p = globalThis.performance;
    return p && typeof p.now === 'function' ? p.now() : Date.now();
  }

  // 年の進行に入ってすぐのタップは、止める・早送りとして受けない（H-065 (5)。T-709）：「決めて先へ」「次の年へ」「はじめる」を二度押しすると、
  // 2回目が同じ場所に出た「■ 止める」（左寄りなら「早送り」）に当たって、進みが止まる（速くなる）。知らせの守りと同じ ui.notice.tooSoon
  // （tapGuardMs。指とマウスだけ。キーボードと式の click() は通す）。enteredAt は、ほかの画面（か閉じた知らせ）から年の進行を出した時刻。
  // 自動の1歩（tick）と、止める・早送りの描き直し（redraw）では変えない
  var enteredAt = null;
  var stepping = false;
  var tickAt = null; // いまの1歩を始めた時刻
  function tooSoon(e) {
    return enteredAt !== null && ui.notice.tooSoon(enteredAt, e);
  }

  function stop() {
    if (run.timer !== null) clearTimeout(run.timer);
    run.timer = null;
  }

  // 知らせを捨てる（演出の記録は飛ばしたことにして閉じる）
  function dropFlash() {
    var f = flash;
    flash = null;
    if (f && f.entry) ui.motion.end(f.entry, true);
    return f;
  }

  // 次の1歩を予約する（タイマーはいつも1つだけ）。知らせが出ているあいだは、知らせの残りを待つ
  function schedule() {
    stop();
    if (flash) {
      if (flash.frozen || ui.pace.paused()) return;
      flash.resumedAt = now();
      run.timer = setTimeout(function () {
        run.timer = null;
        flashDone(false);
      }, flash.left);
      return;
    }
    if (ui.pace.paused()) return;
    if (queued) {
      run.wait = ui.pace.wait(Dopa.config.timing.noticeHold);
      run.timer = setTimeout(function () {
        run.timer = null;
        closeMid();
      }, run.wait);
      return;
    }
    var v = Dopa.engine.view(ui.app.state);
    run.wait = ui.pace.wait(stepSeconds(v));
    // 自動の1歩のあとは、その1歩の計算と描き直しにかかった分を引く（年表が長くなっても、歩みの間が予定より延びていかない）
    var used = stepping && tickAt !== null ? Math.min(now() - tickAt, run.wait / 2) : 0;
    run.timer = setTimeout(tick, run.wait - used);
  }

  // 1歩の待ち（秒）：config.timing の進み方の秒数。年をまたいだ知らせが出ているあいだ（4月1日）は、知らせの秒数
  // （config.timing.noticeHold。知らせだけの画面と同じ）より短くしない（T-607。止めずに、読めるだけ待ってから進みを始める。PO の判断 (11)）
  function stepSeconds(v) {
    var t = Dopa.config.timing;
    var sec = t[v.period.key];
    if (newsShown(v) || midShown(v)) sec = Math.max(sec, t.noticeHold);
    return sec;
  }
  function newsShown(v) {
    var n = ui.newYearNotice.get();
    return !!n && n.year === v.year;
  }
  function midShown(v) {
    return !!mid && mid.year === v.year;
  }

  // 止めたとき：知らせの残りを減らしておく（「▶ 進める」で残りから続ける）
  function holdFlash() {
    if (!flash || flash.frozen || flash.resumedAt === null) return;
    flash.left = Math.max(0, flash.left - (now() - flash.resumedAt));
    flash.resumedAt = null;
  }

  // 知らせか地を押した。知らせだけの知らせ（hold）は、出た直後のタップでは閉じない（H-065 (1)）
  function flashTap(e) {
    if (flash && flash.hold && ui.notice.tooSoon(flash.shownAt, e)) return;
    flashDone(true);
  }

  // 知らせを終えて、その phase の画面へ（skipped：押して飛ばした）。エンジンには何も出さない
  // T-607：知らせだけの知らせ（hold。好調）は、その画面へ移らずに proceed を出して年の進行を続ける（主ボタンを押したのと同じ1回）
  function flashDone(skipped) {
    stop();
    var f = flash;
    flash = null;
    if (f && f.entry) ui.motion.end(f.entry, skipped);
    if (f && f.hold && ui.app.state && ui.app.state.phase === f.key && ui.notice.of()) {
      var a = ui.findAction('proceed');
      if (a) ui.act(a);
    }
    ui.route();
  }

  // 自分で描き直す（止める・早送りの切りかえ）。leave で知らせを消さない
  function redraw() {
    run.keep = true;
    try {
      ui.show('year');
    } finally {
      run.keep = false;
    }
  }

  // 1歩のあとの描き直し（year のままなら、入った時刻を変えない）
  function stepOn() {
    stepping = true;
    try {
      ui.route();
    } finally {
      stepping = false;
    }
  }

  function tick() {
    run.timer = null;
    tickAt = now();
    if (!ui.app.state || ui.app.state.phase !== 'year') return;
    mid = null; // 年の途中の知らせも、次の1歩で消す（T-712）
    ui.newYearNotice.clear(); // 年をまたいだ知らせは、最初の1歩で消す（T-607。止めずに、知らせの秒数まで待ってから進む＝stepSeconds）
    // view はタイマーの中で呼ぶので、壊れた state の例外を ui.abandon に届けるため、例外なら知らせを出さずに ui.route へ落とす
    // （route → show の描くところで同じ例外が拾われ、タイトルに戻る。D-052 (1)。T-304 の守り）
    var before;
    try {
      before = Dopa.engine.view(ui.app.state);
    } catch (e) {
      return ui.route();
    }
    var r = ui.act(Dopa.engine.actions(ui.app.state)[0]); // year で出せる操作は advance だけ
    var f = null;
    if (r && ui.motion.active()) {
      try {
        f = flashOf(before, r.events);
      } catch (e) {
        f = null;
      }
    }
    if (r && ui.motion.active()) mid = midOf(before.year, r.events);
    if (mid) {
      queued = f; // 先に箱を読ませる（schedule が noticeHold のあとに closeMid で続ける）
      redraw();
      var bad = mid.items.some(function (x) { return x.kind === 'suspend'; });
      ui.sound.cue(FLASH_CUE[bad ? 'alarm' : 'event']);
      if (bad) ui.vibe.buzz(FLASH_BUZZ.alarm);
      return;
    }
    if (!f) return stepOn(); // year のままなら描き直し（schedule も呼ばれる）、イベントならその画面
    showFlash(f);
  }

  // イベントが開いた：知らせを出す（ms('eventFlash') のあいだ。音・振動は始めに1回）
  function showFlash(f) {
    f.shownAt = now();
    flash = f;
    // 知らせだけの知らせ（hold）は view の notice.holdSec（早送りなら ui.pace.wait で割る。読む待ちなので動きを減らす設定でも短くしない）
    f.left = f.hold ? ui.pace.wait(f.holdSec) : ui.motion.ms('eventFlash');
    redraw();
    var root = document.querySelector('#app > .screen');
    f.entry = ui.motion.begin(f.hold ? FLASH_FX.hold : FLASH_FX[f.kind], f.hold ? 'noticeHold' : 'eventFlash', root);
    ui.sound.cue(FLASH_CUE[f.kind]);
    if (FLASH_BUZZ[f.kind]) ui.vibe.buzz(FLASH_BUZZ[f.kind]);
  }

  // advance のイベントから知らせを作る（なければ null）。before：advance の前の view。名前と中身は view から読む（UC2）
  function flashOf(before, events) {
    var ev = null;
    (events || []).forEach(function (e) {
      if (e.type === 'eventOpened') ev = e;
    });
    if (!ev || !ui.app.state || ui.app.state.phase === 'year') return null;
    var v = Dopa.engine.view(ui.app.state);
    var f = { kind: 'event', key: ev.key, day: ev.day, band: null, name: null, sub: null, frozen: false, shownAt: now(), entry: null, left: 0, resumedAt: null };
    if (!ev.random) {
      // 予定のイベント：advance の前の「次の予定」（config.events のラベル）
      if (!before.next || before.next.day !== ev.day) return null;
      f.band = FLASH_BAND.scheduled;
      f.name = before.next.label;
      f.sub = v.date.label;
    } else if (ev.key === 'news' && v.news) {
      f.kind = ev.detail && ev.detail.kind === 'scandal' ? 'alarm' : 'event';
      f.band = FLASH_BAND.news;
      f.name = v.news.kindLabel;
      f.sub = v.news.headline;
      // T-607（PO の判断 (12)）：知らせだけの画面（好調。view の notice.only）は、ニュースの画面へ移らずに、この知らせを
      // notice.holdSec 秒出して年の進行を続ける（押せばすぐ）。増える協賛の額も出す（view の news.delta）
      var n = ui.notice.of();
      if (n) {
        f.hold = true;
        f.holdSec = n.holdSec;
        f.delta = v.news.delta;
      }
    } else if (ev.key === 'trouble' && v.trouble) {
      f.kind = 'alarm';
      f.band = FLASH_BAND.trouble;
      f.name = v.trouble.kindLabel;
      f.sub = singerName(v, v.trouble.singerId) + 'が降板';
      f.singerId = v.trouble.singerId;
    } else if (ev.key === 'guest' && v.guest) {
      f.band = FLASH_BAND.guest;
      f.name = v.guest.name;
      f.sub = v.guest.what;
    } else {
      return null;
    }
    return f;
  }

  function flashBox() {
    if (!flash) return null;
    var f = flash;
    // 出たときの動き（飾り）は、遊んでいるときの最初の描き方だけ（止める・早送りの描き直しと見本と動きを減らす設定では付けない）
    var enter = !f.frozen && !f.entered && !ui.motion.reduced();
    f.entered = true;
    return el('button', {
      type: 'button',
      class: 'y-flash kind-' + f.kind + (f.hold ? ' hold' : '') + (enter ? ' enter' : ''),
      'data-flash': f.kind,
      'data-flash-key': f.key,
      'data-flash-hold': f.hold ? '1' : null,
      'data-mode': f.frozen ? 'frozen' : 'live',
      'aria-live': 'assertive',
      onclick: flashTap,
    }, [
      el('span', { class: 'y-flash-band', 'data-nowrap': true }, [el('span', { class: 'y-flash-mark', 'aria-hidden': 'true', text: f.hold ? '▲' : '!' }), f.band]),
      el('strong', { class: 'y-flash-name' }, ui.phrases(f.name)),
      f.sub ? el('span', { class: 'y-flash-sub' }, ui.phrases(f.sub)) : null,
      f.hold && f.delta !== undefined && f.delta !== null
        ? el('span', { class: 'y-flash-delta' }, [
          el('span', { class: 'y-flash-delta-label', 'data-nowrap': true, text: '追加の協賛' }),
          el('strong', { class: 'delta ' + (f.delta < 0 ? 'down' : 'up'), 'data-nowrap': true, text: ui.fmt.delta(f.delta) }),
        ])
        : null,
      el('span', { class: 'y-flash-hint', 'data-nowrap': true, text: f.hold ? HOLD_HINT : FLASH_HINT }),
    ]);
  }

  // ---- 音の切りかえ（data-sound。T-403 の title と同じ設定。取り返せる選択なので2回押しにしない。主ボタンにしない） ----
  function soundLabel(on) {
    return '音 ' + (on ? 'オン' : 'オフ');
  }
  function soundButton() {
    var on = ui.sound.on();
    return el('button', {
      type: 'button',
      class: 'tt-pref y-sound',
      'data-sound': on ? 'on' : 'off',
      'aria-pressed': on ? 'true' : 'false',
      text: soundLabel(on),
      onclick: function (e) {
        // 押したら切りかえて保存し、その場で文字を直す（描き直さない。履歴の送り位置と知らせのタイマーをそのままにする）
        var b = e.currentTarget;
        var now2 = ui.store.togglePref('sound');
        b.setAttribute('data-sound', now2 ? 'on' : 'off');
        b.setAttribute('aria-pressed', now2 ? 'true' : 'false');
        b.textContent = soundLabel(now2);
      },
    });
  }

  // 履歴の流れ方の飾りを付けてよいか（遊んでいるとき・live のときだけ。見本と動きを減らす設定では付けない）
  function decorate() {
    return ui.motion.active() && !ui.motion.reduced();
  }

  function singerName(v, id) {
    for (var i = 0; i < v.singers.length; i++) if (v.singers[i].id === id) return v.singers[i].name;
    return id;
  }

  // 年の途中の知らせの箱（T-712）。歌手がだれか分かるように、名前に狭い形の印（顔・ジャンルの印・ランク）を付ける
  function midBox(v) {
    if (!midShown(v)) return null;
    return el('section', {
      class: 'y-mid kind-' + mid.items[mid.items.length - 1].kind,
      'data-mid': String(mid.items.length),
      'aria-live': 'polite',
      onclick: function (e) {
        if (ui.notice.tooSoon(mid.shownAt, e)) return; // 出た直後のタップ（ほかを押そうとした指）では閉じない
        if (!closeMid()) redraw();
      },
    }, mid.items.map(function (x, i) {
      var s = v.singers.filter(function (y) { return y.id === x.singerId; })[0];
      return el('div', { class: 'y-mid-item', 'data-mid-kind': x.kind, 'data-mid-singer': x.singerId, 'data-mid-sponsor': x.sponsorId }, [
        el('p', { class: 'y-mid-head' }, [
          el('span', { class: 'y-mid-label', 'data-nowrap': true, text: MID_LABEL[x.kind] }),
        ].concat(s ? [
          ui.singerTag(s, { narrow: true }),
          el('strong', { class: 'y-mid-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name }),
        ] : [
          el('strong', { class: 'y-mid-name', 'data-name': 'clip', text: x.name }),
          el('span', { class: 'delta down', 'data-nowrap': true, text: ui.fmt.delta(-x.amount) }),
        ])),
        el('p', { class: 'y-mid-text' }, s ? ui.phrases(x.text) : [x.text]),
        i === mid.items.length - 1 ? el('p', { class: 'y-news-hint', 'data-nowrap': true, text: NEWS_HINT }) : null,
      ]);
    }));
  }

  // ---- 年表（T-610。企画書15.4、docs/api.md 11.4）：主な話（feed の major）の行だけを、だれに・何が、の短い形で流す ----
  // 1行：日 ／ 顔（歌手の話）か種類の印 ／ 短い文 ／ 右端に数の札（人気↑77）か予算の増減。短い文はエンジンの text から（かっこの中と2文目からを省く。
  // 歌手の勢い・人気の行は config.momentumKinds の label）。全文は .feed-text にあり、年表を押すとまとめて切りかわる（もう一度押すと短い形）
  var detail = false;
  var FEED_MARK = { money: '円', event: '♪', singer: '♪', world: '♪', trouble: '!' };
  function majorRows(v) {
    return v.feed.filter(function (f) { return f.major; });
  }
  // 月の見出しを除いた、話の行の数
  function storyCount(rows) {
    return rows.filter(function (f) { return f.kind !== 'month'; }).length;
  }
  function headline(text) {
    // かっこは内側から省く（「局アナ（若手）」のように、かっこの中にかっこがあっても残さない）
    for (var next = text.replace(/（[^（）]*）/g, ''); next !== text; next = text.replace(/（[^（）]*）/g, '')) text = next;
    return text.split('。')[0];
  }
  // 文の頭が顔ぶれの名前なら、その歌手（長い名前を先に見る）
  function leadSinger(v, text) {
    return v.singers.filter(function (s) { return text.indexOf(s.name) === 0; }).sort(function (a, b) { return b.name.length - a.name.length; })[0] || null;
  }
  // 「人気 72→77」の形（config.ambient.changeText）を、うしろの値だけの札にする
  function changeChips(text) {
    var labels = Dopa.config.ambient.fieldLabels;
    return Object.keys(labels).map(function (k) {
      var m = new RegExp(labels[k] + ' (\\d+)→(\\d+)').exec(text);
      if (!m) return null;
      var up = Number(m[2]) > Number(m[1]);
      return el('span', { class: 'feed-chg ' + (up ? 'up' : 'down'), 'data-change': k, 'data-nowrap': true, text: labels[k] + (up ? '↑' : '↓') + m[2] });
    }).filter(Boolean);
  }
  function kindLabel(rest) {
    var k = Dopa.config.momentumKinds.filter(function (x) {
      var t = x.text.replace('{name}', '').trim().split('（')[0];
      return rest.indexOf(t) === 0;
    })[0];
    return k ? k.label : null;
  }

  // fresh：新しく入った行（飾り。上から入る動きと、予算が動いた行の増減の色の光）
  function feedRow(v, f, fresh, first) {
    var extra = fresh ? ' fresh' + (f.delta !== null && f.delta !== undefined ? (f.delta < 0 ? ' fresh-down' : ' fresh-up') : '') : '';
    if (f.kind === 'month') {
      return el('li', { class: 'feed-month' + extra, 'data-kind': 'month' }, [
        el('span', { class: 'feed-month-name', 'data-nowrap': true, text: f.text }),
        f.minorCount ? el('span', { class: 'feed-minor', 'data-minor': String(f.minorCount), 'data-nowrap': true, text: 'ほか' + f.minorCount + '件' }) : null,
        first ? el('span', { class: 'feed-hint', 'data-nowrap': true, text: detail ? '押すと短く' : '押すと全文' }) : null,
      ]);
    }
    var s = f.kind === 'singer' || f.kind === 'trouble' ? leadSinger(v, f.text) : null;
    var rest = s ? f.text.slice(s.name.length).trim() : f.text;
    var label = s ? kindLabel(rest) : null;
    return el('li', { class: 'feed-line kind-' + f.kind + (f.alert ? ' alert' : '') + extra, 'data-kind': f.kind, 'data-alert': f.alert ? '1' : null }, [
      el('span', { class: 'feed-date', 'data-nowrap': true, text: f.dateLabel.replace(/^.*月/, '') }),
      el('span', { class: 'feed-ic', 'aria-hidden': 'true' }, s ? [ui.singerFace(s, { size: 's' }), f.alert ? el('span', { class: 'feed-bang', text: '!' }) : null] : [el('span', { class: 'feed-mark', text: f.alert ? '!' : FEED_MARK[f.kind] })]),
      el('span', { class: 'feed-short' }, s
        ? [el('strong', { class: 'feed-who' + (label ? '' : ' tight') }, [ui.fitName(s)]), el('span', { class: label ? 'feed-what' : null, 'data-nowrap': label ? true : null }, label ? [label] : ui.phrases(headline(rest)))]
        : ui.phrases(f.alert ? headline(f.text).split('：')[0] : headline(f.text))), // 困りごとは「何が起きたか」まで（守れなかった約束の中身は全文で）
      el('span', { class: 'feed-text' }, ui.phrases(f.text)),
      s ? el('span', { class: 'feed-chgs' }, changeChips(f.text)) : null,
      f.delta !== null && f.delta !== undefined ? el('span', { class: 'delta ' + (f.delta < 0 ? 'down' : 'up'), 'data-nowrap': true, text: ui.fmt.delta(f.delta) }) : null,
    ]);
  }
  // 年表を送って読んでいるあいだの描き直し（1歩・止める・早送り・知らせ）：箱の真ん中の行を、画面の同じ高さに残す（H-078 (1)）。
  // 新しい行は上にだけ増えるので、行は下からの数で覚える（月の見出しは、下に行が入ることがあるので数えない）。
  // ほかの画面へ移って戻ったときは覚えない（一番上から）。unread：送って読んでいるあいだに上に増えた行の数（「↑新しい話 ○件」）
  var READ_FROM = 8; // これより送ってあれば「読んでいる」（画面だけの数。px）
  var held = null; // { year, y, below, rows }
  var unread = 0;
  function topOf(node) {
    return node.getBoundingClientRect().top;
  }
  // 読んでいる行：箱の真ん中にかかる行（なければいちばん下の行）
  function readingRow(list) {
    var o = list.getBoundingClientRect();
    var rows = list.querySelectorAll('.feed-line');
    var i = 0;
    while (i < rows.length - 1 && rows[i].getBoundingClientRect().bottom <= o.top + o.height / 2) i++;
    return rows[i] || null;
  }
  function holdFeed() {
    held = null;
    var list = document.querySelector('#app .feed');
    if (!list || list.scrollTop <= READ_FROM) return;
    var rows = list.querySelectorAll('.feed-line');
    if (!rows.length) return;
    var i = Array.prototype.indexOf.call(rows, readingRow(list));
    held = { year: seen.year, y: topOf(rows[i]), below: rows.length - i, rows: rows.length };
  }
  // 描いたあと（文書に入れて、名前の幅も決まってから）
  function restoreFeed(v, screen, list, boxed) {
    var h = held;
    held = null;
    var rows = list.querySelectorAll('.feed-line');
    if (!h || h.year !== v.year || rows.length < h.below) {
      unread = 0;
      return;
    }
    list.scrollTop += topOf(rows[rows.length - h.below]) - h.y;
    unread = list.scrollTop > READ_FROM ? unread + Math.max(0, rows.length - h.rows) : 0;
    if (!unread || boxed) return; // 知らせの箱が年表のすぐ上にあるあいだは出さない（数は覚えておく）
    var more = el('div', { class: 'y-more' }, [
      el('button', {
        type: 'button',
        class: 'y-more-btn',
        'data-unread': String(unread),
        onclick: function () { list.scrollTop = 0; readTop(); },
      }, [el('span', { class: 'y-more-tag', 'data-nowrap': true, text: '↑新しい話 ' + unread + '件' })]),
    ]);
    function readTop() {
      if (list.scrollTop > READ_FROM) return;
      unread = 0;
      more.remove();
    }
    list.addEventListener('scroll', readTop);
    screen.insertBefore(more, list);
  }

  function feedList(v, freshRows, minorMoved) {
    var rows = majorRows(v);
    var list = el('ol', {
      class: 'feed scroll' + (detail ? ' detail' : ''),
      'aria-label': '年表',
      onclick: function (e) {
        // 描き直さない（進みのタイマーをそのままにする）。送って読んでいるときは、押した行を同じ高さに残す。月の見出しを押したときは、
        // 読んでいた行が箱からはみ出すなら、見えるところまで送る（見出しの高さより先。D-101 (2)）
        var row = list.scrollTop > READ_FROM && e.target.closest ? e.target.closest('.feed-line, .feed-month') : null;
        var y = row && topOf(row);
        var read = row && (row.classList.contains('feed-line') ? row : readingRow(list));
        detail = !detail;
        list.classList.toggle('detail', detail);
        if (row) list.scrollTop += topOf(row) - y;
        if (read) {
          var o = list.getBoundingClientRect();
          var q = read.getBoundingClientRect();
          if (q.bottom > o.bottom) list.scrollTop += Math.min(q.bottom - o.bottom, q.top - o.top);
          else if (q.top < o.top) list.scrollTop -= o.top - q.top;
        }
        list.querySelector('.feed-hint').textContent = detail ? '押すと短く' : '押すと全文';
      },
    }, rows.map(function (f, i) {
      // 光るのは新しい話の行だけ（月の見出しは数えない）
      return feedRow(v, f, f.kind !== 'month' && storyCount(rows.slice(0, i)) < freshRows, i === 0);
    }));
    if (!rows.length) list.appendChild(el('li', { class: 'feed-empty', text: 'まだ何も起きていない' }));
    if (minorMoved && list.querySelector('.feed-minor')) list.querySelector('.feed-minor').classList.add('fresh');
    return list;
  }

  // 日ごとの予定（リハーサルなど。feed の小さな動きのうち kind が event の今日の行。docs/api.md 11.4 の (c)）。1文目だけ。なければ null
  function todayNote(v) {
    var f = v.feed.filter(function (x) { return x.kind === 'event' && !x.major && x.day === v.date.day; })[0];
    return f ? headline(f.text) : null;
  }
  // 次の予定の箱（いつも2段。高さは変わらない）。日ごとの予定がある日は、上の段に今日のこと、下の段に次の予定
  function nextBox(v) {
    var note = todayNote(v);
    if (!v.next && !note) return null;
    var days = v.next ? el('span', { class: 'chip y-next-days', 'data-nowrap': true, text: 'あと' + v.next.daysUntil + '日' }) : null;
    var what = v.next ? v.next.dateLabel + '　' + v.next.label : '';
    return el('div', { class: 'y-next' + (note ? ' has-today' : '') }, note
      ? [
        el('p', { class: 'y-next-main' }, [el('span', { class: 'y-next-tag', 'data-nowrap': true, text: '今日' }), el('strong', { class: 'y-today', 'data-today': '1', 'data-nowrap': true, text: note })]),
        v.next ? el('p', { class: 'y-next-sub' }, [el('span', { class: 'y-next-label', 'data-nowrap': true, text: what }), days]) : null,
      ]
      : [
        el('p', { class: 'y-next-sub' }, [el('span', { 'data-nowrap': true, text: '次の予定' }), days]),
        el('p', { class: 'y-next-main' }, [el('strong', { class: 'y-next-label', 'data-nowrap': true, text: what })]),
      ]);
  }

  // 年をまたいだ知らせ（引退・デビュー）。知らせがないか、別の年のものなら null
  function newYearBox(v) {
    var n = ui.newYearNotice.get();
    if (!n || n.year !== v.year) return null;
    function row(kind, label, list) {
      if (!list.length) return null;
      return el('div', { class: 'y-news-row', 'data-notice': kind }, [
        el('span', { class: 'y-news-label ' + kind, 'data-nowrap': true, text: label }),
        el('ul', { class: 'y-news-list' }, list.map(function (x) {
          return el('li', { class: 'chip', 'data-notice-singer': x.id }, [
            x.singer ? ui.singerFace(x.singer, { size: 's' }) : null,
            el('span', { class: 'y-news-name', 'data-name': 'clip', 'data-sname': x.singer ? x.id : null, text: x.name }),
          ]);
        })),
      ]);
    }
    // T-607（PO の判断 (11)。D-051 を置き換え）：止めない。押すと消える（年の進行はそのまま）。押さなければ最初の1歩（stepSeconds）で消える
    return el('section', {
      class: 'y-news',
      'aria-label': '年をまたいだ知らせ',
      'aria-live': 'polite',
      onclick: function () {
        ui.newYearNotice.clear();
        redraw(); // 描き直しの schedule が、知らせのない1歩の待ちでタイマーを入れ直す（止めていれば止めたまま）
      },
    }, [
      el('p', { class: 'y-news-head' }, [
        el('span', { class: 'y-news-title', 'data-nowrap': true, text: v.year + '年目の顔ぶれ' }),
        el('span', { class: 'y-news-hint', 'data-nowrap': true, text: NEWS_HINT }),
      ]),
      row('farewell', '引退', n.farewell),
      row('debut', 'デビュー', n.debuted),
    ]);
  }

  function render(root) {
    var entered = !run.keep && !stepping;
    if (entered) enteredAt = now();
    var v = Dopa.engine.view(ui.app.state);
    // T-714：縛りを破った確定のあと、はじめて年の進行に入ったとき：撤退の知らせの箱（止めない。次の1歩まで）
    var broken = entered ? midOf(v.year, ui.brokenNews.take(v.year)) : null;
    if (broken) {
      mid = broken;
      if (ui.motion.active()) {
        ui.sound.cue(FLASH_CUE.alarm);
        ui.vibe.buzz(FLASH_BUZZ.alarm);
      }
    }
    var b = v.budget;
    // 履歴の流れ方の飾り（前に描いたときより増えた行・進んだ日と月）。描き直し（止める・早送り）では増えないので付かない
    var deco = decorate();
    var freshRows = deco && seen.year === v.year ? Math.max(0, storyCount(majorRows(v)) - seen.feed) : 0;
    var minor = v.feed.length - majorRows(v).length;
    var minorMoved = deco && seen.year === v.year && minor > seen.minor;
    var dayMoved = deco && seen.year === v.year && seen.day !== null && seen.day !== v.date.day;
    var monthMoved = deco && seen.year === v.year && seen.month !== null && seen.month !== v.date.month;
    seen = { year: v.year, feed: storyCount(majorRows(v)), minor: minor, day: v.date.day, month: v.date.month };
    var budget = el('div', { class: 'y-budget' }, [
      el('span', { class: 'y-label', 'data-nowrap': true, text: '予算 残り' }),
      el('strong', { class: 'y-left' + (b.decided && b.left < 0 ? ' neg' : ''), 'data-nowrap': true, text: b.decided ? ui.fmt.money(b.left) : '未定' }),
      b.lastDelta !== null && b.lastDelta !== undefined ? el('span', { class: 'delta ' + (b.lastDelta < 0 ? 'down' : 'up'), 'data-nowrap': true, text: ui.fmt.delta(b.lastDelta) }) : null,
    ]);
    var when = el('div', { class: 'y-when' }, [
      el('p', { class: 'y-kicker', 'data-nowrap': true, text: v.year + '年目　大晦日まで あと' + v.daysLeft + '日' }),
      el('p', { class: 'y-date' + (dayMoved ? ' fresh' : ''), 'data-nowrap': true, text: v.date.label }),
      el('p', { class: 'y-period', 'data-nowrap': true }, [
        el('span', { class: 'chip', text: v.period.label }),
        ui.policyTarget(v), // T-726：目標は日付の下（方針の箱の1段目を、今年の空気に使う）
      ]),
    ]);
    var months = el(
      'ol',
      { class: 'y-months', 'aria-label': '月の帯' },
      v.months.map(function (m) {
        return el('li', { class: 'm-' + m.state + (monthMoved && m.state === 'now' ? ' fresh' : ''), 'data-state': m.state, 'data-nowrap': true, text: m.label });
      }),
    );
    // 勢いのある歌手（T-610）：1行に、顔と名前だけ（ジャンル・ランクはほかの画面のシートで見る。本番と同じく、ここではシートを開かない）
    var hot = el('div', { class: 'y-hot' }, [
      el('span', { class: 'y-label', 'data-nowrap': true, text: '勢い' }),
      el('ul', { class: 'y-hot-list', 'aria-label': '勢いのある歌手' }, v.hot.map(function (id) {
        var s = v.singers.filter(function (x) { return x.id === id; })[0];
        return el('li', { 'data-hot': id }, [ui.singerFace(s, { size: 's' }), ui.fitName(s)]);
      })),
    ]);
    var feed = feedList(v, freshRows, minorMoved);

    // 年をまたいだ知らせ（T-607 から止めない。T-302 の「知らせがあるあいだは止めておく」をやめた＝PO の判断 (11)、D-051 の置き換え）
    var news = newYearBox(v) || midBox(v);
    var paused = ui.pace.paused();
    var screen = el('div', { class: 'screen year fit' + (flash ? ' flashing' : '') }, [
      el('div', { class: 'y-top' }, [when, budget]),
      ui.policyBox(v), // T-610・T-726（企画書15.5・16.9）：今年の空気・企画・司会・約束。いつも同じ場所
      months,
      el('div', { class: 'y-next-row' }, [nextBox(v), soundButton()]),
      hot,
      news,
      feed,
      // 知らせだけの知らせ（hold）は、地を押しても閉じる（触ればすぐ戻る。T-607）
      flash ? el('div', { class: 'y-flash-veil', 'aria-hidden': 'true', onclick: flash.hold ? flashTap : null }) : null,
      flashBox(),
      el('div', { class: 'actions row' }, [
        ui.pace.fastButton('y-fast', function (e) {
          if (tooSoon(e)) return;
          // 出ている知らせの長さは変えない（次の知らせから新しい速さ）。描き直しの schedule が残りでタイマーを入れ直すので、
          // 切りかえの前に残りを減らしておく（止めているあいだは holdFlash 済み。T-406）
          if (!ui.pace.paused()) holdFlash();
          ui.pace.toggleFast();
          redraw();
        }),
        el('button', {
          type: 'button',
          class: 'primary y-pause',
          'data-primary': true,
          'aria-pressed': paused ? 'true' : 'false',
          text: paused ? '▶ 進める' : '■ 止める',
          onclick: function (e) {
            if (tooSoon(e)) return;
            // T-607：年をまたいだ知らせは止める・進めるで消さない（止めて読める。進めたら最初の1歩で消える）
            if (!ui.pace.paused()) holdFlash(); // 止める：イベントの知らせも止める（残りを覚える。T-406）
            ui.pace.togglePaused();
            redraw();
          },
        }),
      ]),
    ]);
    root.appendChild(screen);
    ui.fitNames(screen);
    restoreFeed(v, screen, feed, !!news);
    // 知らせが出ている途中の描き直し（止める・早送り）：新しい根に data-fx を付け直す
    if (flash && flash.entry && flash.entry.endedAt === null) {
      flash.entry.root = screen;
      screen.setAttribute('data-fx', flash.entry.name);
    }
    schedule();
  }

  function view1(until) {
    return until(Dopa.engine.view(ui.app.state), ui.app.state);
  }
  // 見本：1年目を、決まったシードから順に試して作る（UC5）。past(view)（任意）は、その年ではもう合わないところ（次のシードへ進む）
  function preset(until, tries, past) {
    return function (seed) {
      ui.yearRun.reset(true);
      // 1年目に合わなければ、2年目に入ったところで次のシードへ（プレイの終わりまで進めると、year:july が 20秒近くかかった。T-712）
      for (var s = seed; s < seed + tries; s++) {
        ui.newGame(s);
        if (ui.drive(function (v, st) { return until(v, st) || v.year > 1 || (!!past && past(v)); }) && view1(until)) return true;
      }
      return false;
    };
  }
  // 見本の知らせ（year:flash・year:alarm）：いまの state から ui.drive（year は advance、ほかは見本の決まった進め方）で1年目を進め、
  // year の advance で開いたイベントの知らせが want(知らせ, view) に合ったら、その知らせを止めた静止画（frozen。タイマーなし・
  // 音なし）にして true。1年目に合わなければ false。ui.drive の until は1歩ごとに呼ばれるので、その前の1歩が year の advance なら、
  // ui.app.events（その advance のイベント）とその前の view から知らせを作る。ui.app.events はその advance のイベントのまま
  function flashPreset(want) {
    var prev = null;
    var found = null;
    ui.drive(function (v, st) {
      if (prev) {
        var f = flashOf(prev, ui.app.events);
        if (f && want(f, v)) {
          found = f;
          return true;
        }
      }
      if (v.year > 1) return true;
      prev = st.phase === 'year' ? v : null;
      return false;
    });
    if (!found) return false;
    found.frozen = true;
    flash = found;
    return true;
  }

  // 見本 year:retire・year:suspend（T-712）：year の advance で want(知らせの1つ, view) に合う知らせが出た最初のシードの、箱が出ている静止画。
  // 引退のうわさは2年目の始めから立つので、MID_YEARS 年目まで見る
  var MID_YEARS = 3;
  function midAt(want) {
    return function (seed) {
      ui.yearRun.reset(true);
      for (var s = seed; s < seed + PRESET_TRIES; s++) {
        ui.newGame(s);
        var prev = null;
        var hit = null;
        ui.drive(function (v, st) {
          var m = prev && st.phase === 'year' ? midOf(v.year, ui.app.events) : null;
          if (m && m.items.length === 1 && want(m.items[0], v)) hit = m;
          prev = st.phase === 'year';
          return !!hit || v.year > MID_YEARS;
        });
        if (!hit) continue;
        mid = hit;
        return true;
      }
      return false;
    };
  }

  // 見本の知らせを、seed から順に試して作る（1年目に want に合う知らせが出た最初のシード）
  function flashAt(want) {
    return function (seed) {
      ui.yearRun.reset(true);
      for (var s = seed; s < seed + PRESET_TRIES; s++) {
        ui.newGame(s);
        if (flashPreset(want)) return true;
      }
      return false;
    };
  }

  function inYear(fn) {
    return function (v, s) {
      return s.phase === 'year' && v.year === 1 && fn(v);
    };
  }

  var dailyPreset = preset(inYear(function (v) {
    return v.date.month === 12 && v.date.dayOfMonth === 28;
  }), 50);

  ui.defineScreen('year', {
    render: render,
    // 画面を離れる：タイマーを止める。自分の描き直し（redraw）でなければ、出ている知らせも捨てて音を止める（FX1）。
    // 知らせが終わって（押して）その画面へ移るときは、flashDone が先に知らせを外すので、音は止めない（短い知らせで音が切れないように）
    leave: function () {
      stop();
      // 描き直しと、年の進行のまま続くとき（1歩・好調の知らせのあと）だけ、読んでいた所を覚える
      if (run.keep || (ui.app.state && ui.app.state.phase === 'year')) holdFeed();
      if (run.keep) return;
      queued = null;
      if (dropFlash()) ui.sound.stopAll();
    },
    open: function (seed) {
      ui.yearRun.reset(true);
      ui.newGame(seed);
    },
    presets: {
      // 7月の途中（月ごと。履歴が流れ、予算の増減がある。次の予定は8月の夏の出演交渉）。
      // 月ごとの1歩は月の終わりまで進むので、7月の途中で止まる（勝手に起きるものが開いた）シードを探す
      july: preset(inYear(function (v) {
        return v.date.month === 7 && v.date.dayOfMonth >= 10 && v.date.dayOfMonth <= 27 && v.budget.lastDelta !== null && v.next !== null && v.next.key === 'summer';
      }), 200, function (v) { return v.date.month > 7; }),
      // 12月上旬（週ごと。出場者が決まり、勢いのある歌手が出る）
      week: preset(inYear(function (v) {
        return v.date.month === 12 && v.date.dayOfMonth <= 10 && v.period.key === 'week';
      }), 50),
      // 12月28日（日ごと。年表がいちばん長い）
      daily: dailyPreset,
      // 12月28日の年表を押して、全文にした形（T-610。字がいちばん多い）
      full: function (seed) {
        var ok = dailyPreset(seed);
        detail = true; // 新しいゲームで短い形に戻るので、作ったあとで
        return ok;
      },
      // 早送りのあいだ（左下のボタンに色が付き「オン」）。進みは止めた静止画
      fast: function (seed) {
        ui.yearRun.reset(true);
        ui.newGame(seed);
        ui.pace.toggleFast();
        return true;
      },
      // 1年目の4月の、予算会議の知らせが出ている途中（予定のイベントの知らせ。止めた静止画）
      flash: function (seed) {
        ui.yearRun.reset(true);
        ui.newGame(seed);
        return flashPreset(function (f) { return f.key === 'budget'; });
      },
      // 勝手に起きた降板の赤い知らせ（止めた静止画）：1年目に降板が起き、代役の候補がいる最初のシード（見本 trouble と同じシード）
      alarm: function (seed) {
        ui.yearRun.reset(true);
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (flashPreset(function (f, v) { return f.key === 'trouble' && v.trouble.candidates.length > 0; })) return true;
        }
        return false;
      },
      // 2年目以降の4月1日で、引退とデビューの知らせが両方出ている（T-210）：seed から順に、結果の画面の「次の年へ」（nextYear）を
      // 出したときに引退（yearStarted.farewell）とデビュー（debuted）の両方が起きた最初の年。ほかの操作は見本の決まった進め方。
      // T-607 から知らせは止めない形（押すと消える・最初の1歩で消える）。見本はほかの year の見本と同じく止めて開く（UC5）
      newyear: function (seed) {
        ui.yearRun.reset(true);
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          while (ui.drive(function (v, st) { return st.phase === 'result' || st.phase === 'ending'; }) && ui.app.state.phase === 'result') {
            var next = ui.findAction('nextYear');
            if (!next) break; // 更迭の年（toEnding だけ）
            var before = Dopa.engine.view(ui.app.state);
            ui.act(next);
            var n = ui.newYearNotice.take(before, ui.app.events);
            if (n && n.farewell.length && n.debuted.length) return true;
          }
        }
        return false;
      },
      // 勝手に起きたスポンサーの不祥事の赤い知らせ（T-503。H-051 (7)。止めた静止画）：1年目の年の進行で不祥事のニュースが開く最初のシード
      scandal: flashAt(function (f) { return f.key === 'news' && f.kind === 'alarm'; }),
      // 急な話の知らせ（T-503。H-051 (7)。止めた静止画）：1年目の年の進行で急な話が開く最初のシード
      guest: flashAt(function (f) { return f.key === 'guest'; }),
      // スポンサーの好調の知らせが年の進行の上に出ている（T-607。知らせだけの画面＝view の notice.only。止めた静止画）：
      // 1年目の年の進行で好調のニュースが開く最初のシード。ニュースの画面へ移らずに、この知らせのあと年の進行が続く
      boom: flashAt(function (f) { return f.key === 'news' && f.hold; }),
      // 今年の空気と企画（T-726）：2年目の企画会議を閉じた直後の年の進行。1年目と、空気の1行の色と絵がちがう
      air: function (seed) {
        ui.yearRun.reset(true);
        ui.newGame(seed);
        return ui.drive(function (v, st) { return v.year === 2 && st.phase === 'year' && !!v.policy.theme; });
      },
      // 引退宣言の知らせ（T-712）：声がけしていない歌手（最後の舞台は未定）
      retire: midAt(function (x) { return x.kind === 'retire' && x.text === MID_TEXT.free; }),
      // スポンサーの撤退の知らせ（T-714）：見本 booking:breaks と同じ決まった操作で、推しを外して8月の出演交渉を決めた直後（残りは0以上）
      broken: function (seed) {
        ui.yearRun.reset(true);
        if (!ui.breakNominees(seed, function (b) { return b.breaks.length > 0 && b.leftAfterBreaks >= 0; })) return false;
        while (ui.app.state.phase === 'booking') ui.act(ui.findAction('proceed')); // スロットの結果のあと、もう1回で閉じる（T-718）
        mid = midOf(ui.app.state.year, ui.app.events);
        return !!mid && ui.app.state.phase === 'year';
      },
      // 9月の出演交渉を閉じた直後（T-737）：主な話に夏フェスの結果と今年の流行りの行、次の予定は10月の打診
      season: preset(inYear(function (v) {
        return v.steps === null && !!v.trend && v.next !== null && v.next.key === 'offer';
      }), 50),
      // 打診の前の活動自粛の知らせ（T-712）
      suspend: midAt(function (x) { return x.kind === 'suspend'; }),
    },
  });
})();
