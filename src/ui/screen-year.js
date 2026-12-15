// 画面 year（年の進行。T-203。企画書2節「時間の進み方」・11節、docs/api.md 4.2節・7節）：
// 何年目、日付、大晦日まで あと何日、今年の目標、予算の残りと増減、月の帯、次の予定、勢いのある歌手、履歴（.scroll の箱）。
// 自動の進み：config.timing の進み方の秒数（view.period.key）ごとに actions() の advance を出して描き直す。
// 止める・早送りは画面だけの操作で、エンジンには届かない（docs/api.md 4.1節）。
// 見本と ?screen= で開いたときは止めて開く（UC5。タイマーを動かさない）。
// 年をまたいだ知らせ（T-210。宿題 H-015 の (2)）：nextYear で引退・デビューした歌手を、4月1日のこの画面に出す（ui.newYearNotice。src/ui/app.js）。
// 何もなければ出さない（V3）。
// T-302（宿題 H-040 の (1)）：知らせのある4月1日は止めた状態で始める（描くときに知らせがあれば ui.pace を止める）。
// 知らせは「▶ 進める」を押すまで消えない（止めているのでタイマーが動かない）。「▶ 進める」で消して進みを始める。
// 早送りの切りかえでは消えず、早送りの状態も変えない。知らせのない年はいまと同じく止めずに進む（タップを増やさない）。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  var PRESET_TRIES = 200; // 見本 year:newyear を探すシードの数（画面だけの数。ゲームの数ではない）

  // 早送りの倍率 FAST_FORWARD と、止める・早送りの状態は app.js の ui.pace にある（T-209 で移した。本番 screen-show.js と同じ状態を使う）。
  // 画面を離れても残す（イベントの画面から戻ったときに同じ速さで続ける）。タイマーはこの画面が持つ
  var run = { timer: null };
  var FAST_FORWARD = ui.pace.fastForward;
  ui.yearRun = {
    reset: function (paused) {
      stop();
      ui.pace.reset(paused);
    },
    state: function () {
      return { paused: ui.pace.paused(), fast: ui.pace.fast(), ticking: run.timer !== null };
    },
    fastForward: FAST_FORWARD,
  };

  function stop() {
    if (run.timer !== null) clearTimeout(run.timer);
    run.timer = null;
  }

  // 次の1歩を予約する（タイマーはいつも1つだけ）
  function schedule() {
    stop();
    if (ui.pace.paused()) return;
    var v = Dopa.engine.view(ui.app.state);
    run.timer = setTimeout(tick, ui.pace.wait(Dopa.config.timing[v.period.key]));
  }

  function tick() {
    run.timer = null;
    if (!ui.app.state || ui.app.state.phase !== 'year') return;
    ui.newYearNotice.clear(); // 念のため（知らせがあるあいだは止めているので、ここには来ない。T-302）
    ui.act(Dopa.engine.actions(ui.app.state)[0]); // year で出せる操作は advance だけ
    ui.route(); // year のままなら描き直し（schedule も呼ばれる）、イベントならその画面か仮の進め方
  }

  function singerName(v, id) {
    for (var i = 0; i < v.singers.length; i++) if (v.singers[i].id === id) return v.singers[i].name;
    return id;
  }

  function feedRow(f) {
    if (f.kind === 'month') return el('li', { class: 'feed-month', 'data-kind': 'month', text: f.text });
    return el('li', { class: 'feed-line kind-' + f.kind, 'data-kind': f.kind }, [
      el('span', { class: 'feed-date', 'data-nowrap': true, text: f.dateLabel }),
      el('span', { class: 'feed-text', text: f.text }),
      f.delta !== null && f.delta !== undefined ? el('span', { class: 'delta ' + (f.delta < 0 ? 'down' : 'up'), 'data-nowrap': true, text: ui.fmt.delta(f.delta) }) : null,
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
          return el('li', { class: 'chip', 'data-notice-singer': x.id, 'data-name': 'clip', text: x.name });
        })),
      ]);
    }
    return el('section', { class: 'y-news', 'aria-label': '年をまたいだ知らせ' }, [
      el('p', { class: 'y-news-title', 'data-nowrap': true, text: v.year + '年目の顔ぶれ' }),
      row('farewell', '引退', n.farewell),
      row('debut', 'デビュー', n.debuted),
    ]);
  }

  function render(root) {
    var v = Dopa.engine.view(ui.app.state);
    var b = v.budget;
    var budget = el('div', { class: 'y-budget' }, [
      el('span', { class: 'y-label', 'data-nowrap': true, text: '予算 残り' }),
      el('strong', { class: 'y-left' + (b.decided && b.left < 0 ? ' neg' : ''), 'data-nowrap': true, text: b.decided ? ui.fmt.money(b.left) : '未定' }),
      b.lastDelta !== null && b.lastDelta !== undefined ? el('span', { class: 'delta ' + (b.lastDelta < 0 ? 'down' : 'up'), 'data-nowrap': true, text: ui.fmt.delta(b.lastDelta) }) : null,
    ]);
    var when = el('div', { class: 'y-when' }, [
      el('p', { class: 'y-kicker', 'data-nowrap': true, text: v.year + '年目　大晦日まで あと' + v.daysLeft + '日' }),
      el('p', { class: 'y-date', 'data-nowrap': true, text: v.date.label }),
      el('p', { class: 'y-period', 'data-nowrap': true }, [
        el('span', { class: 'chip', text: v.period.label }),
        v.period.key !== 'month' ? el('span', { class: 'y-week', text: v.date.weekLabel }) : null,
      ]),
    ]);
    var months = el(
      'ol',
      { class: 'y-months', 'aria-label': '月の帯' },
      v.months.map(function (m) {
        return el('li', { class: 'm-' + m.state, 'data-state': m.state, 'data-nowrap': true, text: m.label });
      }),
    );
    var next = v.next
      ? el('div', { class: 'y-next' }, [
          el('div', { class: 'y-next-body' }, [
            el('span', { class: 'y-label', 'data-nowrap': true, text: '次の予定' }),
            el('strong', { class: 'y-next-label', text: v.next.dateLabel + '　' + v.next.label }),
          ]),
          el('span', { class: 'chip y-next-days', 'data-nowrap': true, text: 'あと' + v.next.daysUntil + '日' }),
        ])
      : null;
    var hot = el('div', { class: 'y-hot' }, [
      el('span', { class: 'y-label', 'data-nowrap': true, text: '勢いのある歌手' }),
      el(
        'ul',
        { class: 'y-hot-list' },
        v.hot.map(function (id) {
          return el('li', { class: 'chip gold', 'data-name': 'clip', text: singerName(v, id) });
        }),
      ),
    ]);
    var feed = el('ol', { class: 'feed scroll', 'aria-label': '履歴' }, v.feed.map(feedRow));
    if (!v.feed.length) feed.appendChild(el('li', { class: 'feed-empty', text: 'まだ履歴はありません' }));

    // 知らせがあるあいだは止めておく（T-302。知らせを読み切ってから「▶ 進める」で進める。早送りの状態は変えない）
    var news = newYearBox(v);
    if (news && !ui.pace.paused()) ui.pace.togglePaused();
    var paused = ui.pace.paused();
    var fast = ui.pace.fast();
    root.appendChild(
      el('div', { class: 'screen year fit' }, [
        el('div', { class: 'y-top' }, [when, budget]),
        el('p', { class: 'y-target', 'data-nowrap': true, text: '今年の目標 視聴率 ' + ui.fmt.rating(v.target) }),
        months,
        next,
        hot,
        news,
        feed,
        el('div', { class: 'actions row' }, [
          el('button', {
            type: 'button',
            class: 'ghost y-fast',
            'aria-pressed': fast ? 'true' : 'false',
            text: fast ? 'ふつう ×1' : '早送り ×' + FAST_FORWARD,
            onclick: function () {
              ui.pace.toggleFast();
              ui.show('year');
            },
          }),
          el('button', {
            type: 'button',
            class: 'primary y-pause',
            'data-primary': true,
            'aria-pressed': paused ? 'true' : 'false',
            text: paused ? '▶ 進める' : '■ 止める',
            onclick: function () {
              ui.newYearNotice.clear(); // 「▶ 進める」で年をまたいだ知らせを消す（知らせがあるあいだは止まっているので、押すのはいつも「▶ 進める」。T-302）
              ui.pace.togglePaused();
              ui.show('year');
            },
          }),
        ]),
      ]),
    );
    schedule();
  }

  // 見本：1年目を、決まったシードから順に試して作る（UC5）
  function preset(until, tries) {
    return function (seed) {
      ui.yearRun.reset(true);
      return ui.findSeed(seed, tries, until) !== null;
    };
  }
  function inYear(fn) {
    return function (v, s) {
      return s.phase === 'year' && v.year === 1 && fn(v);
    };
  }

  ui.defineScreen('year', {
    render: render,
    leave: stop,
    open: function (seed) {
      ui.yearRun.reset(true);
      ui.newGame(seed);
    },
    presets: {
      // 7月20日ごろ（月ごと。履歴が流れ、予算の増減がある。次の予定は夏の育成スピン）。
      // 月ごとの1歩は月の終わりまで進むので、7月の途中で止まる（勝手に起きるものが開いた）シードを探す
      july: preset(inYear(function (v) {
        return v.date.month === 7 && v.date.dayOfMonth >= 17 && v.date.dayOfMonth <= 23 && v.budget.lastDelta !== null && v.next !== null && v.next.key === 'trainSummer';
      }), 200),
      // 12月上旬（週ごと。出場者が決まり、勢いのある歌手が出る）
      week: preset(inYear(function (v) {
        return v.date.month === 12 && v.date.dayOfMonth <= 10 && v.period.key === 'week';
      }), 50),
      // 12月28日（日ごと。履歴がいちばん長い）
      daily: preset(inYear(function (v) {
        return v.date.month === 12 && v.date.dayOfMonth === 28;
      }), 50),
      // 2年目以降の4月1日で、引退とデビューの知らせが両方出ている（T-210）：seed から順に、結果の画面の「次の年へ」（nextYear）を
      // 出したときに引退（yearStarted.farewell）とデビュー（debuted）の両方が起きた最初の年。ほかの操作は見本の決まった進め方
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
    },
  });
})();
