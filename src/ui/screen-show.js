// 画面 order・show（曲順の発表・本番。T-209。企画書2節「1年の流れ」・4節「視聴率のしくみ」・11節、
// docs/api.md 4節・4.1節・5節（swap・perform・proceed）・6節（performed）・7節の order・show、9.5節の秒数。D-015）。
// どちらも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。押せるかどうかは actions() で決める。
// - order：出る順（時刻・組・名前）、トリと大トリ（toriIndex・ootoriIndex）、急な話の時刻（guestAt）、見込み（outlook.label）。
//   ▲▼で隣の組と入れ替える（swap { a, b }。a < b。ui.findActionWith で actions() から引く）。そのまま「決めて先へ」で進める（最少1タップ）
// - show：本番は自動で進む（D-015）。config.timing の秒数ごとに perform を出す（最初の1組は showOpen、そのあとは perform 秒）。
//   止める・早送りは年の進行と同じ状態（app.js の ui.pace）。全員のあと（done）は主ボタン「結果へ」（proceed）。
//   見本と ?screen= で開いたときは止めて開く（UC5。タイマーを動かさない）
// - 分ごとの視聴率のグラフは SVG の折れ線（外部の資源なし）。軸の文字は HTML で重ねる（SVG を縦横別に伸ばすので、文字を SVG に置かない）
// 見出しは ui.eventHead（order）、主ボタンの行は ui.primaryRow、見本の作り方は ui.drive・ui.at・ui.findSeed（src/ui/app.js）。
// 見た目は src/styles/show.css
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

  function orderRow(v, o, slot, i, moved, listBox) {
    var s = singerOf(v, slot.singerId);
    var tori = i === o.ootoriIndex ? 'ootori' : i === o.toriIndex ? 'tori' : null;
    var n = o.slots.length;
    return el('li', { class: 'od-row team-' + slot.team + (moved ? ' moved' : '') + (tori ? ' is-' + tori : ''), 'data-index': i, 'data-singer': slot.singerId }, [
      el('span', { class: 'od-time', 'data-nowrap': true, text: slot.timeLabel }),
      el('span', { class: 'od-main' }, [
        el('span', { class: 'od-name', 'data-name': 'clip', text: s ? s.name : slot.singerId }),
        el('span', { class: 'od-sub' }, [
          el('span', { class: 'chip od-team team-' + slot.team, 'data-nowrap': true, text: teamLabel(v, slot.team) }),
          tori ? el('span', { class: 'chip gold od-tori', 'data-tori': tori, 'data-nowrap': true, text: tori === 'ootori' ? '大トリ' : 'トリ' }) : null,
          s ? el('span', { class: 'od-genre', 'data-name': 'clip', text: s.genreLabel }) : null,
        ]),
      ]),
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
    var listBox = el('ol', { class: 'od-list scroll', 'aria-label': '曲順' });
    o.slots.forEach(function (slot, i) {
      listBox.appendChild(orderRow(v, o, slot, i, moved.indexOf(i) >= 0, listBox));
    });
    root.appendChild(
      el('div', { class: 'screen show-order order fit' }, [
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
  }

  // ======================================================================
  // show（本番。自動で進む）
  // ======================================================================
  var showRun = { timer: null };
  var revealed = { index: -1 }; // 出来を出す動きを付けた組の数（描き直しで同じ動きをくり返さない）
  ui.onNewGame(function () {
    revealed.index = -1;
  });

  function stopShow() {
    if (showRun.timer !== null) clearTimeout(showRun.timer);
    showRun.timer = null;
  }

  // 次の1組を予約する（タイマーはいつも1つだけ）。最初の1組の前は showOpen 秒、そのあとは perform 秒（docs/api.md 9.5節）
  function scheduleShow() {
    stopShow();
    if (ui.pace.paused()) return;
    var v = view();
    if (v.show.done) return;
    var t = Dopa.config.timing;
    showRun.timer = setTimeout(tickShow, ui.pace.wait(v.show.index === 0 ? t.showOpen : t.perform));
  }

  function tickShow() {
    showRun.timer = null;
    if (!ui.app.state || ui.app.state.phase !== 'show') return;
    ui.run(ui.findAction('perform')); // show で全員が歌うまで出せる操作は perform だけ
  }

  ui.showRun = {
    state: function () {
      return { paused: ui.pace.paused(), fast: ui.pace.fast(), ticking: showRun.timer !== null };
    },
  };

  // 曲順の位置の呼び名（最後の2組がトリと大トリ。企画書2節。view.show に toriIndex がないので並びの位置で見る。報告に書いた）
  function toriOf(i, n) {
    if (i === n - 1) return '大トリ';
    if (i === n - 2) return 'トリ';
    return null;
  }

  function nowCard(v, sh) {
    var n = sh.slots.length;
    if (sh.done) {
      return el('section', { class: 'sh-now is-done' }, [
        el('div', { class: 'sh-now-body' }, [
          el('p', { class: 'sh-now-kicker', 'data-nowrap': true, text: '放送終了' }),
          el('p', { class: 'sh-now-name', 'data-nowrap': true, text: '全' + sh.total + '組が歌い終えた' }),
          el('p', { class: 'sh-now-sub', 'data-nowrap': true, text: '結果発表へ進む' }),
        ]),
      ]);
    }
    var cur = sh.index > 0 ? sh.slots[sh.index - 1] : null;
    var next = sh.slots[sh.index];
    var curSinger = cur ? singerOf(v, cur.singerId) : null;
    var nextSinger = next ? singerOf(v, next.singerId) : null;
    var curTori = cur ? toriOf(sh.index - 1, n) : null;
    var nextTori = next ? toriOf(sh.index, n) : null;
    var fresh = cur && !ui.still && revealed.index !== sh.index;
    return el('section', { class: 'sh-now' + (cur ? ' team-' + cur.team : ' is-open') }, [
      el('div', { class: 'sh-now-body' }, [
        el('p', { class: 'sh-now-kicker', 'data-nowrap': true, text: cur ? cur.timeLabel + '　' + sh.index + '／' + sh.total + '組目' + (curTori ? '　' + curTori : '') : '放送開始の前' }),
        el('p', { class: 'sh-now-name', 'data-name': 'clip', text: cur ? (curSinger ? curSinger.name : cur.singerId) : 'オープニング' }),
        next
          ? el('p', { class: 'sh-next', 'data-next': sh.index }, [
            el('span', { class: 'sh-next-label', 'data-nowrap': true, text: '次 ' + next.timeLabel }),
            el('span', { class: 'sh-next-name', 'data-name': 'clip', text: nextSinger ? nextSinger.name : next.singerId }),
            nextTori ? el('span', { class: 'chip gold sh-next-tori', 'data-nowrap': true, text: nextTori }) : null,
          ])
          : null,
      ]),
      el('div', { class: 'sh-grade-box' }, [
        el('span', { class: 'sh-grade-label', 'data-nowrap': true, text: '出来' }),
        el('strong', { class: 'sh-grade' + (cur ? ' g-' + cur.grade : '') + (fresh ? ' reveal' : ''), 'data-nowrap': true, text: cur ? cur.gradeLabel : '—' }),
        cur ? el('span', { class: 'sh-grade-pts', 'data-nowrap': true, text: '+' + cur.score + '点' }) : null,
      ]),
    ]);
  }

  // 分ごとの視聴率のグラフ（自局と他局3つ）。横は放送の始まりから終わり（config.show.start・end）、縦は 0〜CHART_TOP %
  function chart(v, sh) {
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
    var last = sh.curve.length ? sh.curve[sh.curve.length - 1] : null;
    var dot = last ? el('span', { class: 'sh-dot', style: 'left:' + pct(x(last.minute) / CHART_W) + ';top:' + pct(y(last.us) / CHART_H) }) : null;
    var legend = el('ul', { class: 'sh-legend', 'aria-label': 'グラフの見方' }, [
      el('li', { class: 'lg-us', 'data-legend': 'us' }, [el('i', { class: 'line-us' }), el('span', { class: 'lg-name', 'data-nowrap': true, text: '自局' })]),
    ].concat(sh.rivals.map(function (r) {
      return el('li', { class: 'lg-' + r.key, 'data-legend': r.key }, [el('i', { class: 'line-' + r.key }), el('span', { class: 'lg-name', 'data-name': 'clip', text: r.name })]);
    })));
    var plot = el('div', { class: 'sh-plot' }, [holder].concat(labels, [dot, sh.curve.length ? null : el('p', { class: 'sh-empty', text: '放送が始まると、分ごとの視聴率が出る' })]));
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

  function slotRow(v, sh, slot, i) {
    var s = singerOf(v, slot.singerId);
    var cur = !sh.done && i === sh.index - 1;
    var isNext = !sh.done && i === sh.index;
    var t = toriOf(i, sh.slots.length);
    return el('li', { class: 'sh-row team-' + slot.team + (slot.grade ? ' sung' : '') + (cur ? ' current' : '') + (isNext ? ' next' : ''), 'data-index': i, 'data-singer': slot.singerId }, [
      el('span', { class: 'sh-row-time', 'data-nowrap': true, text: slot.timeLabel }),
      el('span', { class: 'sh-row-name', 'data-name': 'clip', text: s ? s.name : slot.singerId }),
      t ? el('span', { class: 'chip gold sh-row-tori', 'data-nowrap': true, text: t }) : null,
      slot.grade
        ? el('span', { class: 'sh-row-grade g-' + slot.grade, 'data-grade': slot.grade, 'data-nowrap': true, text: slot.gradeLabel + ' +' + slot.score })
        : el('span', { class: 'sh-row-grade none', 'data-nowrap': true, text: isNext ? '次' : '—' }),
    ]);
  }

  function renderShow(root) {
    var v = view();
    var sh = v.show;
    var list = el('ol', { class: 'sh-list scroll', 'aria-label': '出来の一覧' }, sh.slots.map(function (slot, i) {
      return slotRow(v, sh, slot, i);
    }));
    var extras = sh.extras.length
      ? el('ul', { class: 'sh-extras', 'aria-label': '番組の顔ぶれ' }, sh.extras.map(function (x) {
        return el('li', { class: 'chip', 'data-name': 'clip', text: x });
      }))
      : null;
    var paused = ui.pace.paused();
    var fast = ui.pace.fast();
    var actions = sh.done
      ? ui.primaryRow('結果へ', ui.findAction('proceed'))
      : el('div', { class: 'actions row' }, [
        el('button', {
          type: 'button',
          class: 'ghost sh-fast',
          'aria-pressed': fast ? 'true' : 'false',
          text: fast ? 'ふつう ×1' : '早送り ×' + ui.pace.fastForward,
          onclick: function () {
            ui.pace.toggleFast();
            ui.show('show');
          },
        }),
        el('button', {
          type: 'button',
          class: 'primary sh-pause',
          'data-primary': true,
          'aria-pressed': paused ? 'true' : 'false',
          text: paused ? '▶ 進める' : '■ 止める',
          onclick: function () {
            ui.pace.togglePaused();
            ui.show('show');
          },
        }),
      ]);
    root.appendChild(
      el('div', { class: 'screen show-live show fit' + (sh.done ? ' is-done' : '') }, [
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
        nowCard(v, sh),
        chart(v, sh),
        scoreBar(v, sh),
        list,
        extras,
        actions,
      ]),
    );
    revealed.index = sh.index;
    // いま歌った組（なければ次の組。全員のあとは大トリ）が一覧の箱の中に見えるように送る（決まった位置なので見本でも同じ絵）
    var focus = list.querySelector('.sh-row.current') || list.querySelector('.sh-row.next') || (sh.done ? list.lastElementChild : null);
    if (focus) list.scrollTop = Math.max(0, focus.offsetTop - list.clientHeight / 2 + focus.offsetHeight / 2);
    scheduleShow();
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
    leave: stopShow,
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
      // 全員のあと（結果へ進む）
      done: function (seed) {
        stillAt('show')(seed);
        return performTo(view().show.total) && view().show.done;
      },
    },
  });
})();
