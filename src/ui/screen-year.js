// 画面 year（年の進行。T-203。企画書2節「時間の進み方」・11節、docs/api.md 4.2節・7節）：
// 何年目、日付、大晦日まで あと何日、今年の目標、予算の残りと増減、月の帯、次の予定、勢いのある歌手、履歴（.scroll の箱）。
// 自動の進み：config.timing の進み方の秒数（view.period.key）ごとに actions() の advance を出して描き直す。
// 止める・早送りは画面だけの操作で、エンジンには届かない（docs/api.md 4.1節）。
// 見本と ?screen= で開いたときは止めて開く（UC5。タイマーを動かさない）。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 画面だけの数（UC6。M4 で config に移すか決める。D-048 (8)）
  var FAST_FORWARD = 3; // 早送りの倍率（自動の進みの待ちを 1/3 にする。企画書2節「早送り（×3）」）

  // 自動の進みの状態（画面を離れても残す。イベントの画面から戻ったときに同じ速さで続ける）
  var run = { paused: true, fast: false, timer: null };
  ui.yearRun = {
    reset: function (paused) {
      stop();
      run.paused = !!paused;
      run.fast = false;
    },
    state: function () {
      return { paused: run.paused, fast: run.fast, ticking: run.timer !== null };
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
    if (run.paused) return;
    var v = Dopa.engine.view(ui.app.state);
    var ms = (Dopa.config.timing[v.period.key] * 1000) / (run.fast ? FAST_FORWARD : 1);
    run.timer = setTimeout(tick, ms);
  }

  function tick() {
    run.timer = null;
    if (!ui.app.state || ui.app.state.phase !== 'year') return;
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

    var paused = run.paused;
    root.appendChild(
      el('div', { class: 'screen year fit' }, [
        el('div', { class: 'y-top' }, [when, budget]),
        el('p', { class: 'y-target', 'data-nowrap': true, text: '今年の目標 視聴率 ' + ui.fmt.rating(v.target) }),
        months,
        next,
        hot,
        feed,
        el('div', { class: 'actions row' }, [
          el('button', {
            type: 'button',
            class: 'ghost y-fast',
            'aria-pressed': run.fast ? 'true' : 'false',
            text: run.fast ? 'ふつう ×1' : '早送り ×' + FAST_FORWARD,
            onclick: function () {
              run.fast = !run.fast;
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
              run.paused = !run.paused;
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
    },
  });
})();
