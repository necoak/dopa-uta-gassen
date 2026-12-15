// 画面 budget・plan・sponsor（予算会議・企画会議・スポンサー営業。T-205。企画書2節「1年の流れ」・11節、
// docs/api.md 4.1節・5節・7節の budgetMeeting・plan・sponsor）。
// 春の3つのイベントの画面。どれも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。
// 押せるかどうかは actions() と view（canPick・canProceed・blockers）で決める。
// 見出しは ui.eventHead（src/ui/app.js）。見た目は src/styles/meeting.css。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  // 操作を出して phase に合う画面へ（ui.run）、主ボタンの行（ui.primaryRow）は src/ui/app.js（T-206 で移した）
  var run = ui.run;
  var primary = ui.primaryRow;

  // 他局トップとの差（ポイント）の見せ方は ui.fmt.points（src/ui/app.js。T-210 で移した。result も使う）
  var points = ui.fmt.points;

  // ---- budget（予算会議：予算のスロット。spinBudget → proceed の2タップ） ----
  function renderBudget(root, ctx) {
    var v = view();
    var m = v.budgetMeeting;
    var justSpun = !ui.still && (ctx.events || []).some(function (e) { return e.type === 'budgetSpun'; });
    var slot = el('section', { class: 'bm-slot' + (m.jackpot ? ' jackpot' : '') + (justSpun ? ' reveal' : ''), 'data-spun': m.spun ? '1' : '0' }, [
      el('p', { class: 'bm-label', 'data-nowrap': true, text: '今年の予算' }),
      el('p', { class: 'bm-amount', 'data-nowrap': true, text: m.spun ? ui.fmt.money(m.amount) : '？' }),
      m.spun && m.jackpot ? el('p', { class: 'bm-jackpot', 'data-nowrap': true, text: '大当たり！' }) : null,
      !m.spun ? el('p', { class: 'bm-hint', text: '回して今年の予算を決める' }) : null,
    ]);
    var odds = el('p', { class: 'bm-odds', 'data-nowrap': true }, [
      el('span', { class: 'ev-label', text: '当たりやすさ' }),
      el('span', { class: 'chip' + (m.odds.key === 'high' ? ' gold' : ''), 'data-odds': m.odds.key, text: m.odds.label }),
    ]);
    var last = m.lastYear
      ? el('section', { class: 'bm-last' }, [
          el('h3', { 'data-nowrap': true, text: '去年の結果' }),
          el('p', { class: 'bm-row' }, [el('span', { 'data-nowrap': true, text: '平均視聴率' }), el('strong', { class: 'bm-avg', 'data-nowrap': true, text: ui.fmt.rating(m.lastYear.avgRating) })]),
          el('p', { class: 'bm-row' }, [
            el('span', { 'data-nowrap': true, text: '他局トップとの差' }),
            el('strong', { class: 'bm-diff delta ' + (m.lastYear.rivalDiff < 0 ? 'down' : 'up'), 'data-nowrap': true, text: points(m.lastYear.rivalDiff) }),
          ]),
          el('p', { class: 'bm-row' }, [el('span', { 'data-nowrap': true, text: '最終評価' }), el('strong', { class: 'bm-rank', 'data-nowrap': true, text: m.lastYear.rank })]),
        ])
      : el('section', { class: 'bm-last none' }, [
          el('h3', { 'data-nowrap': true, text: '去年の結果' }),
          el('p', { class: 'bm-first', text: 'はじめての年。去年の結果はまだありません' }),
        ]);
    root.appendChild(
      el('div', { class: 'screen meeting budget fit' }, [
        ui.eventHead(v, '予算会議', '局の会議で今年の予算が決まる。去年の結果がよいほど当たりやすい。'),
        slot,
        odds,
        last,
        m.spun ? primary('決めて先へ', ui.findAction('proceed')) : primary('回す', ui.findAction('spinBudget')),
      ]),
    );
  }

  // ---- plan（企画会議：テーマと司会。pickTheme → pickHost → proceed の最少3タップ） ----
  function renderPlan(root) {
    var v = view();
    var p = v.plan;
    var themes = p.themes.map(function (t) {
      return el('button', {
        type: 'button',
        class: 'pick theme' + (t.picked ? ' picked' : ''),
        'data-theme': t.id,
        'aria-pressed': t.picked ? 'true' : 'false',
        onclick: function () { run(ui.findAction('pickTheme', 'theme', t.id)); },
      }, [
        el('span', { class: 'pick-main' }, [
          el('strong', { class: 'pick-name', text: t.name }),
          el('span', { class: 'pick-tags' }, t.effects.map(function (e) { return el('span', { class: 'chip gold', text: e }); })),
        ]),
        el('span', { class: 'pick-mark', 'aria-hidden': 'true', text: t.picked ? '✓' : '' }),
      ]);
    });
    var hosts = p.hosts.map(function (h) {
      var action = ui.findAction('pickHost', 'host', h.id);
      var off = !h.canPick || !action;
      return el('button', {
        type: 'button',
        class: 'pick host' + (h.picked ? ' picked' : '') + (off ? ' off' : ''),
        'data-host': h.id,
        'aria-pressed': h.picked ? 'true' : 'false',
        disabled: off,
        onclick: function () { run(action); },
      }, [
        el('span', { class: 'pick-main' }, [
          el('strong', { class: 'pick-name', text: h.name }),
          el('span', { class: 'pick-memo' }, ui.phrases(h.memo)),
        ]),
        ui.pickCost(ui.fmt.money(h.cost), !h.canPick),
        el('span', { class: 'pick-mark', 'aria-hidden': 'true', text: h.picked ? '✓' : '' }),
      ]);
    });
    // 選んでいる司会の「選んだあとの残り」（view.plan.leftAfter。T-306）。司会を選ぶ前は null なので「—」。
    // 払えない司会（canPick false）の leftAfter（0 を割る）は出さない：選べないので、カードに「予算が足りない」とだけ出す
    var rest = el('p', { class: 'pl-rest' }, [
      el('span', { 'data-nowrap': true, text: '選んだあとの残り' }),
      el('strong', { class: 'pl-rest-num' + (p.leftAfter !== null && p.leftAfter < 0 ? ' neg' : ''), 'data-nowrap': true, text: p.leftAfter === null ? '—' : ui.fmt.money(p.leftAfter) }),
    ]);
    var blockers = !p.canProceed && p.blockers.length ? el('p', { class: 'blockers', text: p.blockers.join('・') }) : null;
    root.appendChild(
      el('div', { class: 'screen meeting plan fit' }, [
        ui.eventHead(v, '企画会議', 'テーマで強くなる世代とジャンルが変わる。大物の司会は数字に効くが高い。'),
        rest,
        el('div', { class: 'scroll pick-list' }, [
          el('h3', { class: 'pick-head', 'data-nowrap': true, text: 'テーマ' }),
          el('div', { class: 'pick-group' }, themes),
          el('h3', { class: 'pick-head', 'data-nowrap': true, text: '司会' }),
          el('div', { class: 'pick-group' }, hosts),
        ]),
        blockers,
        primary('決めて先へ', p.canProceed ? ui.findAction('proceed') : null),
      ]),
    );
  }

  // ---- sponsor（スポンサー営業：2社まで。0社でも proceed。最少1タップ） ----
  function renderSponsor(root) {
    var v = view();
    var sp = v.sponsor;
    var picked = sp.options.filter(function (o) { return o.picked; }).length;
    var cards = sp.options.map(function (o) {
      var action = ui.findAction('toggleSponsor', 'sponsor', o.id);
      var off = !action || (!o.picked && !o.canPick);
      return el('button', {
        type: 'button',
        class: 'pick sponsor' + (o.picked ? ' picked' : '') + (off ? ' off' : ''),
        'data-sponsor': o.id,
        'aria-pressed': o.picked ? 'true' : 'false',
        disabled: off,
        onclick: function () { run(action); },
      }, [
        el('span', { class: 'pick-main' }, [
          el('span', { class: 'pick-title' }, [el('strong', { class: 'pick-name', text: o.name }), el('span', { class: 'chip', text: o.industry })]),
          el('span', { class: 'pick-memo', text: '条件：' + o.condition }),
        ]),
        el('span', { class: 'pick-cost add', 'data-nowrap': true, text: ui.fmt.delta(o.add) }),
        el('span', { class: 'pick-mark', 'aria-hidden': 'true', text: o.picked ? '✓' : '' }),
      ]);
    });
    root.appendChild(
      el('div', { class: 'screen meeting sponsor fit' }, [
        ui.eventHead(v, 'スポンサー営業', '予算が増えるかわりに条件がつく。条件を落とすと翌年の予算が減る。'),
        el('p', { class: 'sp-count' }, [
          el('span', { 'data-nowrap': true }, ['選んだ ', el('strong', { class: 'sp-picked', text: String(picked) }), ' / ' + sp.max + '社']),
          el('span', { 'data-nowrap': true }, ['協賛の合計 ', el('strong', { class: 'sp-total', text: ui.fmt.delta(sp.addTotal) })]),
        ]),
        el('div', { class: 'scroll pick-list' }, [el('div', { class: 'pick-group' }, cards)]),
        primary('決めて先へ', ui.findAction('proceed')),
      ]),
    );
  }

  // ---- 見本（決まったシードと決まった操作。UC5） ----
  // at・openAt・presetAt は src/ui/app.js の ui.at・ui.openAt・ui.presetAt（T-206 で移した）
  var at = ui.at;
  var openAt = ui.openAt;
  var presetAt = ui.presetAt;
  // いちばん先の操作（actions()[0]）を出す
  function first() {
    ui.act(Dopa.engine.actions(ui.app.state)[0]);
  }

  var JACKPOT_TRIES = 200; // 大当たりの見本を探すシードの数（ゲームの数ではない）
  var TIGHT_TRIES = 200; // plan:tight を探すシードの数（ゲームの数ではない。T-306）
  var TIGHT_SKIP = 1; // plan:tight の決まった操作：スポンサー営業で、view.sponsor.options の並びの先頭から飛ばす数（T-306）

  // plan:tight の決まった操作（T-306）：スポンサー営業では、並びの先頭 TIGHT_SKIP 社を飛ばし、選べるものを順に上限まで選んで進む。
  // ほかの phase は見本の決まった進め方（ui.drive の既定）。条件を落とすと翌年の予算が減り、企画会議で払えない司会が出る年がある
  function tightPick(state, acts) {
    if (state.phase !== 'sponsor') return null;
    var sp = Dopa.engine.view(state).sponsor;
    var picked = sp.options.filter(function (o) { return o.picked; }).length;
    for (var i = TIGHT_SKIP; i < sp.options.length && picked < sp.max; i++) {
      var o = sp.options[i];
      if (o.picked || !o.canPick) continue;
      for (var j = 0; j < acts.length; j++) if (acts[j].type === 'toggleSponsor' && acts[j].sponsor === o.id) return acts[j];
    }
    for (var k = 0; k < acts.length; k++) if (acts[k].type === 'proceed') return acts[k];
    return null;
  }

  ui.defineScreen('budget', {
    render: renderBudget,
    // （なし）＝2年目の回す前（去年の結果と当たりやすさがある）
    open: openAt('budget', 2),
    presets: {
      // 1年目の回す前（去年の結果がない）
      first: presetAt('budget', 1),
      // 回したあと、大当たり：1年目の予算会議で回して大当たりになるシードを、seed から順に探す
      spun: function (seed) {
        for (var s = seed; s < seed + JACKPOT_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(at('budget', 1))) continue;
          ui.act(ui.findAction('spinBudget'));
          if (view().budgetMeeting.jackpot) return true;
        }
        return false;
      },
    },
  });

  ui.defineScreen('plan', {
    render: renderPlan,
    // （なし）＝1年目の選ぶ前（決めて先へが押せない理由が出る）
    open: openAt('plan', 1),
    presets: {
      // テーマと司会を選んだ（actions() の先頭＝はじめのテーマ → はじめの選べる司会）
      picked: presetAt('plan', 1, function () {
        first(); // pickTheme
        first(); // pickHost
        return view().plan.canProceed;
      }),
      // 残りが少なく、払えない司会（canPick false）がある企画会議（T-306。宿題 H-034 の (1)(2)）。seed から順に、tightPick の決まった操作で
      // 進めて、そうなる最初の企画会議を探す。着いたら、はじめのテーマと、はじめの選べる司会を選ぶ（選んだあとの残りが出る）
      tight: function (seed) {
        for (var s = seed; s < seed + TIGHT_TRIES; s++) {
          ui.newGame(s);
          var ok = ui.drive(function (v, st) {
            return st.phase === 'ending' || (st.phase === 'plan' && v.plan.hosts.some(function (h) { return !h.canPick; }));
          }, tightPick);
          if (!ok || ui.app.state.phase !== 'plan') continue;
          first(); // pickTheme
          first(); // pickHost（actions() の pickHost は選べる司会だけ）
          return view().plan.canProceed && view().plan.hosts.some(function (h) { return !h.canPick; });
        }
        return false;
      },
    },
  });

  ui.defineScreen('sponsor', {
    render: renderSponsor,
    // （なし）＝1年目の選ぶ前
    open: openAt('sponsor', 1),
    presets: {
      // 2社選んで、ほかが選べない（actions() の toggleSponsor の並びで、はじめの2社）
      two: presetAt('sponsor', 1, function () {
        for (var i = 0; i < 2; i++) {
          var next = Dopa.engine.actions(ui.app.state).filter(function (a) { return a.type === 'toggleSponsor'; })[i];
          if (!next) return false;
          ui.act(next);
        }
        var sp = view().sponsor;
        return sp.options.some(function (o) { return !o.picked && !o.canPick; });
      }),
    },
  });
})();
