// 画面 year（年の進行。T-203。企画書2節「時間の進み方」・11節、docs/api.md 4.2節・7節）：
// 何年目、日付、大晦日まで あと何日、今年の方針（ui.policyBox）、月の帯、次の予定（12月の終わりは今日の予定も）、
// 勢いのある歌手、年表（主な話だけ。.scroll の箱。T-610）。
// 自動の進み：config.timing の進み方の秒数（view.period.key）ごとに actions() の advance を出して描き直す。
// 止める・早送りは画面だけの操作で、エンジンには届かない（docs/api.md 4.1節）。
// 見本と ?screen= で開いたときは止めて開く（UC5。タイマーを動かさない）。
// 年をまたいだ知らせ（T-210。宿題 H-015 の (2)）：nextYear で引退・デビューした歌手を、4月1日のこの画面に出す（ui.newYearNotice。src/ui/app.js）。
// 何もなければ出さない（V3）。
// T-302（宿題 H-040 の (1)）の「知らせのある4月1日は止めた状態で始め、『▶ 進める』で消す」は、T-607 でやめた（PO の判断 (11)。
// D-051 の置き換え。企画書15.3「知らせだけの画面を止める画面にしない」）。いまは止めずに出し、最初の1歩の待ちを知らせの秒数
// （config.timing.noticeHold）より短くしない（stepSeconds）。最初の1歩か、知らせを押したときに消える。止める・早送りでは消さない。
// T-406（M4。docs/backlog.md「T-406 の完了条件」、docs/api.md 9節「演出・音・振動」）：
// - イベントの知らせ：自動の進みの advance が eventOpened を出したら、この画面の上に知らせ（.y-flash）を ui.motion.ms('eventFlash') の
//   あいだ出し（根に data-fx="flash:event"、音 event）、終わったらその画面へ切りかえる（ui.route）。
//   知らせの名前は advance の前の view.next.label。進行の途中で開くイベントは、4月のあとの企画のルーレットと、大晦日の本番（抽選の画面どうしは続けて開くので知らせは出ない。T-807）。
//   エンジンには advance を1回出したきり（FX1）。知らせはタップを求めず自分で消え、押すとすぐその画面へ（エンジンに何も出さない）。
//   止める：知らせも止まる（残りの時間を持ち、「▶ 進める」で残りから続ける）。早送り：出ている知らせの長さは変えない（次の知らせから）。
//   見本と ?screen= では、ui.motion.live(true) のときだけ知らせを出す（それ以外は前と同じく、すぐその画面へ）
// - 履歴の流れ方（飾り）：新しい行が上から入る、日付と月の帯の進み。見本と動きを減らす設定では付けない
// - H-078：年表を送って読んでいるあいだは、描き直しても読んでいた行を画面の同じ高さに残す（holdFeed・restoreFeed）
// - 音の切りかえ（data-sound）：日付の右。T-403 と同じ ui.store.togglePref('sound')。主ボタンにしない
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  var PRESET_TRIES = 200; // 見本 year:newyear を探すシードの数（画面だけの数。ゲームの数ではない）
  var NEWYEAR_YEARS = 5; // 同じく、1つのシードで見る年の数
  // 知らせの演出の名前（ui.motion.log の name・画面の根の data-fx）と、求める音（FX8）
  var FLASH_FX = 'flash:event';
  var FLASH_CUE = 'event';
  // 知らせの帯の字（画面の言葉。名前と中身は view から）
  var FLASH_BAND = '予定のイベント';
  var FLASH_HINT = 'タップですぐ開く';
  var NEWS_HINT = 'まもなく消える・タップで閉じる'; // 年をまたいだ知らせ（T-607。止めない）

  // 早送りの倍率 FAST_FORWARD と、止める・早送りの状態は app.js の ui.pace にある（T-209 で移した。本番 screen-show.js と同じ状態を使う）。
  // 画面を離れても残す（イベントの画面から戻ったときに同じ速さで続ける）。タイマーはこの画面が持つ
  // timer：年の進行の1歩か、出ている知らせのタイマー（いつも1つだけ）。keep：自分で描き直すあいだ（leave で知らせを消さない）
  var run = { timer: null, keep: false, wait: null };
  // flash：出ている知らせ（なければ null）。{ kind: 'event', key, day, band, name, sub, frozen（見本の静止画）,
  //   shownAt（出した時刻）, entry（ui.motion.begin の行）, left（残りのミリ秒）, resumedAt（タイマーを入れた時刻） }
  var flash = null;
  // seen：履歴の流れ方の飾りのために、前に描いた年・年表の主な話の行の数・小さな動きの数・日・月を覚える（画面の中だけ。ゲームの数ではない）
  var seen = { year: null, feed: 0, minor: 0, day: null, month: null };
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
        flash: flash ? { kind: flash.kind, key: flash.key, name: flash.name, frozen: flash.frozen, left: flash.left, shownAt: flash.shownAt } : null,
        enteredAt: enteredAt, // 年の進行に入った時刻（T-709。すぐのタップを受けない守り）
        wait: run.wait, // いま入れた1歩の待ち（ミリ秒。T-607：年をまたいだ知らせのある4月1日は知らせの秒数まで待つ）
      };
    },
    fastForward: FAST_FORWARD,
  };
  ui.onNewGame(function () {
    dropFlash();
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
    if (newsShown(v)) sec = Math.max(sec, t.noticeHold);
    return sec;
  }
  function newsShown(v) {
    var n = ui.newYearNotice.get();
    return !!n && n.year === v.year;
  }
  // 止めたとき：知らせの残りを減らしておく（「▶ 進める」で残りから続ける）
  function holdFlash() {
    if (!flash || flash.frozen || flash.resumedAt === null) return;
    flash.left = Math.max(0, flash.left - (now() - flash.resumedAt));
    flash.resumedAt = null;
  }

  // 知らせを終えて、その phase の画面へ（skipped：押して飛ばした）。エンジンには何も出さない
  function flashDone(skipped) {
    stop();
    var f = flash;
    flash = null;
    if (f && f.entry) ui.motion.end(f.entry, skipped);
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
    if (!f) return stepOn(); // year のままなら描き直し（schedule も呼ばれる）、イベントならその画面
    showFlash(f);
  }

  // イベントが開いた：知らせを出す（ms('eventFlash') のあいだ。音は始めに1回）
  function showFlash(f) {
    f.shownAt = now();
    flash = f;
    f.left = ui.motion.ms('eventFlash');
    redraw();
    var root = document.querySelector('#app > .screen');
    f.entry = ui.motion.begin(FLASH_FX, 'eventFlash', root);
    ui.sound.cue(FLASH_CUE);
  }

  // advance のイベントから知らせを作る（なければ null）。before：advance の前の view。名前と中身は view から読む（UC2）
  function flashOf(before, events) {
    var ev = null;
    (events || []).forEach(function (e) {
      if (e.type === 'eventOpened') ev = e;
    });
    if (!ev || !ui.app.state || ui.app.state.phase === 'year') return null;
    // 予定のイベント：advance の前の「次の予定」（config.events のラベル）
    if (!before.next || before.next.day !== ev.day) return null;
    var v = Dopa.engine.view(ui.app.state);
    return { kind: 'event', key: ev.key, day: ev.day, band: FLASH_BAND, name: before.next.label, sub: v.date.label, frozen: false, shownAt: now(), entry: null, left: 0, resumedAt: null };
  }

  function flashBox() {
    if (!flash) return null;
    var f = flash;
    // 出たときの動き（飾り）は、遊んでいるときの最初の描き方だけ（止める・早送りの描き直しと見本と動きを減らす設定では付けない）
    var enter = !f.frozen && !f.entered && !ui.motion.reduced();
    f.entered = true;
    return el('button', {
      type: 'button',
      class: 'y-flash kind-' + f.kind + (enter ? ' enter' : ''),
      'data-flash': f.kind,
      'data-flash-key': f.key,
      'data-mode': f.frozen ? 'frozen' : 'live',
      'aria-live': 'assertive',
      onclick: function () { flashDone(true); },
    }, [
      el('span', { class: 'y-flash-band', 'data-nowrap': true }, [el('span', { class: 'y-flash-mark', 'aria-hidden': 'true', text: '!' }), f.band]),
      el('strong', { class: 'y-flash-name' }, ui.phrases(f.name)),
      f.sub ? el('span', { class: 'y-flash-sub' }, ui.phrases(f.sub)) : null,
      el('span', { class: 'y-flash-hint', 'data-nowrap': true, text: FLASH_HINT }),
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

  // ---- 年表（T-610。企画書15.4、docs/api.md 11.4）：主な話（feed の major）の行だけを、だれに・何が、の短い形で流す ----
  // 1行：日 ／ 顔（歌手の話）か種類の印 ／ 短い文 ／ 右端に数の札（人気↑77）。短い文はエンジンの text から（かっこの中と2文目からを省く。
  // 歌手の勢い・人気の行は config.momentumKinds の label）。全文は .feed-text にあり、年表を押すとまとめて切りかわる（もう一度押すと短い形）
  var detail = false;
  var FEED_MARK = { event: '♪', singer: '♪', world: '♪', trouble: '!' };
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
  // 「人気 72→77」の形を、うしろの値だけの札にする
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

  // fresh：新しく入った行（飾り。上から入る動き）
  function feedRow(v, f, fresh, first) {
    var extra = fresh ? ' fresh' : '';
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
        : ui.phrases(f.alert ? headline(f.text).split('：')[0] : headline(f.text))), // 困りごとは「何が起きたか」まで（くわしい中身は全文で）
      el('span', { class: 'feed-text' }, ui.phrases(f.text)),
      s ? el('span', { class: 'feed-chgs' }, changeChips(f.text)) : null,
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
    // 履歴の流れ方の飾り（前に描いたときより増えた行・進んだ日と月）。描き直し（止める・早送り）では増えないので付かない
    var deco = decorate();
    var freshRows = deco && seen.year === v.year ? Math.max(0, storyCount(majorRows(v)) - seen.feed) : 0;
    var minor = v.feed.length - majorRows(v).length;
    var minorMoved = deco && seen.year === v.year && minor > seen.minor;
    var dayMoved = deco && seen.year === v.year && seen.day !== null && seen.day !== v.date.day;
    var monthMoved = deco && seen.year === v.year && seen.month !== null && seen.month !== v.date.month;
    seen = { year: v.year, feed: storyCount(majorRows(v)), minor: minor, day: v.date.day, month: v.date.month };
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
    var news = newYearBox(v);
    var paused = ui.pace.paused();
    var screen = el('div', { class: 'screen year fit' + (flash ? ' flashing' : '') }, [
      el('div', { class: 'y-top' }, [when, soundButton()]),
      ui.policyBox(v), // T-610・T-726（企画書15.5・16.9）：今年の空気・企画・司会。いつも同じ場所
      months,
      nextBox(v),
      hot,
      news,
      feed,
      flash ? el('div', { class: 'y-flash-veil', 'aria-hidden': 'true' }) : null,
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
      // 1年目に合わなければ、2年目に入ったところで次のシードへ（プレイの終わりまで進めると、20秒近くかかった見本があった。T-712）
      for (var s = seed; s < seed + tries; s++) {
        ui.newGame(s);
        if (ui.drive(function (v, st) { return until(v, st) || v.year > 1 || (!!past && past(v)); }) && view1(until)) return true;
      }
      return false;
    };
  }
  // 見本の知らせ（year:flash）：いまの state から ui.drive（year は advance、ほかは見本の決まった進め方）で1年目を進め、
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
      // 描き直しと、年の進行のまま続くとき（1歩）だけ、読んでいた所を覚える
      if (run.keep || (ui.app.state && ui.app.state.phase === 'year')) holdFeed();
      if (run.keep) return;
      if (dropFlash()) ui.sound.stopAll();
    },
    open: function (seed) {
      ui.yearRun.reset(true);
      ui.newGame(seed);
    },
    presets: {
      // 10月（抽選が全部決まって、年の進行に戻ったところ。週ごと。年表に抽選の5つの行が並ぶ）。T-807 で july の代わりに置いた：
      // 4月1日のあとは抽選の日へ飛ぶので、4月〜9月の年の進行は出ない
      october: preset(inYear(function (v) {
        return v.date.month === 10;
      }), 1),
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
      // 大晦日の本番の知らせが出ている途中（予定のイベントの知らせ。止めた静止画）
      flash: function (seed) {
        ui.yearRun.reset(true);
        ui.newGame(seed);
        return flashPreset(function (f) { return f.key === 'show'; });
      },
      // 2年目以降の4月1日で、引退とデビューの知らせが両方出ている（T-210）：seed から順に、結果の画面の「次の年へ」（nextYear）を
      // 出したときに引退（yearStarted.farewell）とデビュー（debuted）の両方が起きた最初の年（1つのシードで NEWYEAR_YEARS 年まで）。ほかの操作は
      // 見本の決まった進め方。更迭になったら次のシードへ。
      // T-607 から知らせは止めない形（押すと消える・最初の1歩で消える）。見本はほかの year の見本と同じく止めて開く（UC5）
      newyear: function (seed) {
        ui.yearRun.reset(true);
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          for (var y = 0; y < NEWYEAR_YEARS && ui.drive(function (v, st) { return st.phase === 'result'; }); y++) {
            var before = Dopa.engine.view(ui.app.state);
            var next = ui.findAction('nextYear');
            if (!next) break;
            ui.act(next);
            var n = ui.newYearNotice.take(before, ui.app.events);
            if (n && n.farewell.length && n.debuted.length) return true;
          }
        }
        return false;
      },
      // 2年目の10月（抽選のあと。年をまたいだ知らせが消えている）：1年目と、空気の1行の色と絵がちがう
      air: function (seed) {
        ui.yearRun.reset(true);
        ui.newGame(seed);
        return ui.drive(function (v, st) { return st.phase === 'year' && v.year === 2 && v.date.day > 0; });
      },
    },
  });
})();
