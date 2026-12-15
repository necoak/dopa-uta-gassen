// 画面 result・ending（結果・終わりの結果カード。T-210。企画書2節「1年の流れ」・6節「終わり方」・11節、
// docs/api.md 4節（result の actions の並び、finish のあと）・5節（nextYear・retire・toEnding・finish）・7節の result・ending。D-008・D-016・D-042）。
// どちらも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。続投・更迭・勇退の判定はエンジンの view（verdict・canRetire）を読む。
// - result：平均視聴率と目標・届いたか、他局トップとの差、最終評価、続投の判定と次の目標、組の勝ち負け、他局、お金の使いみち、
//   ケチ進行の記録、スポンサーの条件、翌年の差し引き（長い部分は .scroll の箱）。
//   主ボタンは actions() のとおり：続投・目標に届かず＝「次の年へ」（nextYear）、更迭＝「結果カードへ」（toEnding）。
//   勇退を選べる年（canRetire）だけ「勇退する」（retire）を出す。取り返せない選択なので data-confirm の2回押しにし、主ボタンの上に置く（V1）。
//   「次の年へ」を押したら、引退・デビューの知らせを作る（ui.newYearNotice。次の年の 4月1日の year の画面が出す）
// - ending：終わり方、在任年数、最高視聴率、他局に勝った年、伝説の名演の数、ケチ進行の回数、組の勝ち負け。
//   主ボタン「タイトルへ」（finish。ui.act が finished のイベントで最高記録を保存し、ui.route が title に戻す）
// 見本の作り方は ui.findSeed・ui.drive（src/ui/app.js）。見た目は src/styles/result.css
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 画面だけの数（UC6。ゲームの数ではない）
  var PRESET_TRIES = 200; // 見本を探すシードの数

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  function teamLabel(v, key) {
    for (var i = 0; i < v.teams.length; i++) if (v.teams[i].key === key) return v.teams[i].label;
    return key;
  }

  function head(v, title, side) {
    return el('header', { class: 'rs-head' }, [
      el('div', { class: 'rs-title' }, [
        el('p', { class: 'ev-kicker', 'data-nowrap': true, text: v.year + '年目　' + v.date.label }),
        el('h2', { 'data-nowrap': true, text: title }),
      ]),
      side,
    ]);
  }

  // ======================================================================
  // result（結果）
  // ======================================================================
  var confirm = { state: null }; // 「勇退する」を1回押した state（2回目でその state のまま押したら勇退）
  ui.onNewGame(function () {
    confirm.state = null;
  });

  function line(label, value, attrs) {
    return el('li', { class: 'rs-line' + (attrs && attrs.cls ? ' ' + attrs.cls : '') }, [
      el('span', { class: 'rs-line-label', 'data-name': attrs && attrs.name ? 'clip' : null, text: label }),
      el('strong', { class: 'rs-line-value' + (attrs && attrs.valueCls ? ' ' + attrs.valueCls : ''), 'data-nowrap': true, text: value }),
    ]);
  }

  function block(key, title, children) {
    return el('section', { class: 'rs-block', 'data-block': key }, [el('h3', { 'data-nowrap': true, text: title })].concat(children));
  }

  function details(v, r) {
    var teams = block('teams', '組の勝ち負け', [
      el('p', { class: 'rs-winner' }, [
        el('strong', { class: 'rs-winner-label', 'data-nowrap': true, text: r.winnerLabel }),
        r.decidedAtLast ? el('span', { class: 'chip gold', 'data-nowrap': true, text: '大トリまで接戦' }) : null,
      ]),
      el('p', { class: 'rs-scores', 'data-nowrap': true, text: teamLabel(v, 'shu') + ' ' + r.scores.shu + '点 ／ ' + teamLabel(v, 'gin') + ' ' + r.scores.gin + '点' }),
    ]);
    var rivals = block('rivals', '他局の平均視聴率', [
      el('ul', { class: 'rs-lines' }, [line('自局', ui.fmt.rating(r.avgRating), { cls: 'is-us' })].concat(r.rivals.map(function (x) {
        return line(x.name, ui.fmt.rating(x.avg), { name: true, cls: x.avg === r.rivalTop ? 'is-top' : null });
      }))),
    ]);
    var money = block('spending', 'お金の使いみち', [
      el('ul', { class: 'rs-lines' }, r.spending.map(function (x) {
        return line(x.label, ui.fmt.delta(x.value), { name: true, valueCls: x.value < 0 ? 'delta down' : 'delta up' });
      }).concat([line('年末の予算の残り', ui.fmt.money(r.leftAtEnd), { cls: 'is-total', valueCls: r.leftAtEnd < 0 ? 'neg' : null })])),
    ]);
    var cuts = r.cuts.length
      ? block('cuts', 'ケチ進行でやったこと', [
        el('ul', { class: 'rs-cuts' }, r.cuts.map(function (c) {
          return el('li', { text: c });
        })),
      ])
      : null;
    var sponsors = r.sponsorChecks.length
      ? block('sponsors', 'スポンサーの条件', [
        el('ul', { class: 'rs-lines' }, r.sponsorChecks.map(function (x) {
          return line(x.name, x.met ? '達成' : '未達', { name: true, valueCls: x.met ? 'ok' : 'ng' });
        })),
      ])
      : null;
    var penalty = block('penalty', '翌年の差し引き', [
      el('ul', { class: 'rs-lines' }, [
        line('翌年の予算会議で引く額', r.nextBudgetPenalty > 0 ? ui.fmt.money(r.nextBudgetPenalty) : 'なし', { valueCls: r.nextBudgetPenalty > 0 ? 'neg' : null }),
      ]),
    ]);
    return el('div', { class: 'rs-detail scroll', 'aria-label': '結果の記録' }, [teams, rivals, money, cuts, sponsors, penalty]);
  }

  function retireButton(action) {
    var armed = confirm.state === ui.app.state;
    return el('button', {
      type: 'button',
      class: 'rs-retire' + (armed ? ' armed' : ''),
      'data-confirm': true,
      'aria-pressed': armed ? 'true' : 'false',
      text: armed ? 'もう一度押すと勇退する' : '勇退する',
      onclick: function () {
        if (confirm.state === ui.app.state) {
          confirm.state = null;
          ui.run(action);
          return;
        }
        confirm.state = ui.app.state;
        ui.show('result');
      },
    });
  }

  // 「次の年へ」：nextYear を出し、引退・デビューの知らせを作ってから year の画面へ
  function nextYearRow(action) {
    return el('button', {
      type: 'button',
      class: 'primary',
      'data-primary': true,
      text: '次の年へ',
      disabled: !action,
      onclick: function () {
        if (!action) return;
        var before = view();
        ui.act(action);
        ui.newYearNotice.take(before, ui.app.events);
        ui.route();
      },
    });
  }

  function renderResult(root) {
    var v = view();
    var r = v.result;
    var next = ui.findAction('nextYear');
    var retire = ui.findAction('retire');
    var toEnding = ui.findAction('toEnding');
    var rank = el('div', { class: 'rs-rank' }, [
      el('span', { class: 'rs-rank-label', 'data-nowrap': true, text: '最終評価' }),
      el('strong', { class: 'rs-rank-letter rank-' + r.rank, 'data-nowrap': true, text: r.rank }),
    ]);
    var sum = el('section', { class: 'rs-sum' }, [
      el('p', { class: 'rs-row' }, [
        el('span', { class: 'rs-label', 'data-nowrap': true, text: '平均視聴率' }),
        el('strong', { class: 'rs-avg', 'data-nowrap': true, text: ui.fmt.rating(r.avgRating) }),
        el('span', { class: 'rs-target', 'data-nowrap': true, text: '目標 ' + ui.fmt.rating(r.target) }),
        el('span', { class: 'chip rs-met ' + (r.met ? 'ok' : 'ng'), 'data-nowrap': true, text: r.met ? '届いた' : '届かず' }),
      ]),
      el('p', { class: 'rs-row' }, [
        el('span', { class: 'rs-label', 'data-nowrap': true, text: '他局トップとの差' }),
        el('strong', { class: 'rs-diff delta ' + (r.rivalDiff < 0 ? 'down' : 'up'), 'data-nowrap': true, text: ui.fmt.points(r.rivalDiff) }),
      ]),
    ]);
    var verdict = el('section', { class: 'rs-verdict verdict-' + r.verdict }, [
      el('p', { class: 'rs-verdict-row' }, [
        el('strong', { class: 'rs-verdict-label', 'data-nowrap': true, text: r.verdictLabel }),
        r.verdictNote ? el('span', { class: 'chip rs-verdict-note', 'data-nowrap': true, text: r.verdictNote }) : null,
      ]),
      r.verdict !== 'fired' ? el('p', { class: 'rs-next', 'data-nowrap': true, text: '次の目標 視聴率 ' + ui.fmt.rating(r.nextTarget) }) : null,
      retire ? el('p', { class: 'rs-retire-note', text: '勇退を選べる年。勇退すると、ここで任期を終える' }) : null,
    ]);
    var buttons = [];
    if (retire) buttons.push(retireButton(retire));
    buttons.push(toEnding ? el('button', { type: 'button', class: 'primary', 'data-primary': true, text: '結果カードへ', onclick: function () { ui.run(toEnding); } }) : nextYearRow(next));
    root.appendChild(
      el('div', { class: 'screen result-screen result fit' }, [
        head(v, '結果発表', rank),
        sum,
        verdict,
        details(v, r),
        el('div', { class: 'actions' }, buttons),
      ]),
    );
  }

  // ======================================================================
  // ending（終わりの結果カード）
  // ======================================================================
  function stat(key, label, value) {
    return el('div', { class: 'ed-stat', 'data-stat': key }, [
      el('span', { class: 'ed-stat-label', 'data-nowrap': true, text: label }),
      el('strong', { class: 'ed-stat-value', 'data-nowrap': true, text: value }),
    ]);
  }

  function renderEnding(root) {
    var v = view();
    var e = v.ending;
    var t = e.teamRecord;
    root.appendChild(
      el('div', { class: 'screen ending-screen ending' }, [
        head(v, '結果カード', null),
        el('section', { class: 'ed-card reason-' + e.reason }, [
          el('p', { class: 'ed-reason', 'data-nowrap': true, text: e.reasonLabel }),
          el('p', { class: 'ed-years', 'data-nowrap': true, text: '在任 ' + e.years + '年' }),
          el('div', { class: 'ed-stats' }, [
            stat('best', '最高視聴率', ui.fmt.rating(e.bestRating)),
            stat('rivalWins', '他局に勝った年', e.rivalWins + '年'),
            stat('legend', '伝説の名演', e.legendCount + '回'),
            stat('cut', 'ケチ進行', e.cutCount + '回'),
          ]),
          el('div', { class: 'ed-teams' }, [
            el('span', { class: 'ed-stat-label', 'data-nowrap': true, text: '組の勝ち負け' }),
            el('p', { class: 'ed-team-row' }, [
              el('span', { class: 'ed-team team-shu', 'data-nowrap': true, text: teamLabel(v, 'shu') + ' ' + t.shu + '勝' }),
              el('span', { class: 'ed-team team-gin', 'data-nowrap': true, text: teamLabel(v, 'gin') + ' ' + t.gin + '勝' }),
              el('span', { class: 'ed-team team-draw', 'data-nowrap': true, text: '引き分け ' + t.draw }),
            ]),
          ]),
        ]),
        ui.primaryRow('タイトルへ', ui.findAction('finish')),
      ]),
    );
  }

  // ---- 見本（UC5：決まったシードと決まった操作で作る） ----

  // 結果の画面で、view.result が cond を満たす最初のシード（seed から PRESET_TRIES 個）。ほかの操作は見本の決まった進め方（ui.drive）
  function resultWhere(cond) {
    return function (seed) {
      return ui.findSeed(seed, PRESET_TRIES, function (v, s) {
        return s.phase === 'result' && cond(v.result);
      }) !== null;
    };
  }

  ui.defineScreen('result', {
    render: renderResult,
    // （なし）＝続投
    open: function (seed) {
      if (!resultWhere(function (r) { return r.verdict === 'continue'; })(seed)) throw new Error('続投の結果に着きません（seed ' + seed + '）');
    },
    presets: {
      // 目標に届かず（あと1年）
      warned: resultWhere(function (r) { return r.verdict === 'warned'; }),
      // 更迭
      fired: resultWhere(function (r) { return r.verdict === 'fired'; }),
      // 勇退を選べる（主ボタン「次の年へ」の上に「勇退する」。記録の文字がいちばん多い）
      retire: resultWhere(function (r) { return r.canRetire; }),
      // スポンサーの条件を落とし、翌年の予算会議で引く額（nextBudgetPenalty）が0でない（T-306。宿題 H-040 の (4)）
      penalty: resultWhere(function (r) {
        return r.nextBudgetPenalty > 0 && r.sponsorChecks.some(function (x) { return !x.met; });
      }),
    },
  });

  ui.defineScreen('ending', {
    render: renderEnding,
    // （なし）＝更迭で終わり
    open: function (seed) {
      if (ui.findSeed(seed, PRESET_TRIES, function (v, s) { return s.phase === 'ending' && v.ending.reason === 'fired'; }) === null) throw new Error('更迭の終わりに着きません（seed ' + seed + '）');
    },
    presets: {
      // 長く続けて勇退：勇退を選べる年（canRetire）が来たら勇退する（retire）決まった操作で、勇退で終わった最初のシード
      retired: function (seed) {
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          var ok = ui.drive(function (v, st) { return st.phase === 'ending'; }, function (st, acts) {
            if (st.phase !== 'result') return null;
            for (var i = 0; i < acts.length; i++) if (acts[i].type === 'retire') return acts[i];
            return null;
          });
          if (ok && view().ending.reason === 'retired') return true;
        }
        return false;
      },
    },
  });
})();
