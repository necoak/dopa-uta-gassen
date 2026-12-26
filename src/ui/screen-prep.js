// 画面 stage・guest（演出の発注・急な話。T-206。企画書2節「1年の流れ」「勝手に起きるもの」・5節・11節、docs/api.md 5節・7節の stage・guest）。
// どれも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。押せるかどうかは actions() と view（canPick・canInvite）で決める。
// 見出しは ui.eventHead、主ボタンの行は ui.primaryRow、見本の作り方は ui.openAt・ui.findSeed（src/ui/app.js）。
// 見た目は src/styles/prep.css（選ぶカード .pick* は screens.css）。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 画面だけの数（UC6。ゲームの数ではない）
  var PRESET_TRIES = 200; // 見本（stage:poor・guest）を探すシードの数
  var POOR_OFF_MIN = 3; // stage:poor の「買えないものが多い」：押せない演出の数がこれ以上

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  // ---- stage（演出の発注：選ぶ／外す。選ばずに proceed してよい。最少1タップ） ----
  // 代金（T-726。企画書16.9）：今年の企画で安くなっている年は、元の代金（baseCost）に線を引いて、今年払う額を金色で出す
  function priceOf(o) {
    var short = !o.picked && !o.canPick && !o.banned;
    if (o.cost === o.baseCost) return ui.pickCost(ui.fmt.money(o.cost), short);
    var cost = ui.pickCost(ui.fmt.money(o.cost), short);
    var box = short ? cost : el('span', { class: 'pick-price' }, [cost]);
    box.insertBefore(el('s', { class: 'st-was', 'data-was': o.id, 'data-nowrap': true, 'aria-label': 'いつもは ' + ui.fmt.money(o.baseCost), text: ui.fmt.money(o.baseCost) }), box.firstChild);
    box.classList.add('cheap');
    return box;
  }
  function renderStage(root) {
    var v = view();
    var st = v.stage;
    var cheap = st.options.some(function (o) { return o.cost !== o.baseCost; });
    var cards = st.options.map(function (o) {
      var action = ui.findAction('toggleStage', 'stage', o.id);
      var off = !action || (!o.picked && !o.canPick);
      return el('button', {
        type: 'button',
        class: 'pick stage' + (o.picked ? ' picked' : '') + (off ? ' off' : '') + (o.banned ? ' banned' : ''),
        'data-stage': o.id,
        'aria-pressed': o.picked ? 'true' : 'false',
        disabled: off,
        onclick: function () { ui.run(action); },
      }, [
        el('span', { class: 'pick-main' }, [
          el('strong', { class: 'pick-name', text: o.name }),
          el('span', { class: 'pick-memo', text: o.effect }),
          o.banned ? ui.bindLine('stageBan', [el('span', { class: 'bd-text', 'data-ban': '1' }, ui.phrases(o.banReason))]) : null, // T-713（企画書15.6）
        ]),
        priceOf(o),
        el('span', { class: 'pick-mark', 'aria-hidden': 'true', text: o.picked ? '✓' : '' }),
      ]);
    });
    root.appendChild(
      el('div', { class: 'screen prep stage fit' }, [
        ui.eventHead(v, '演出の発注', '残りの予算で買えるものだけ選べる。\n選ばずに進んでもよい。', true), // 文の切れ目で折る（幅320・360で1〜2字だけこぼれないように。prep.css。T-306）
        cheap ? el('p', { class: 'st-plan', 'data-air': v.air.key }, [el('strong', { 'data-nowrap': true, text: v.policy.theme.name }), el('span', { class: 'pl-big', 'data-nowrap': true, text: v.policy.theme.text })]) : null,
        el('p', { class: 'st-rest' }, [
          el('span', { 'data-nowrap': true, text: '選んだあとの残り' }),
          el('strong', { class: 'st-rest-num' + (st.restAfter < 0 ? ' neg' : ''), 'data-nowrap': true, text: ui.fmt.money(st.restAfter) }),
        ]),
        el('div', { class: 'scroll pick-list' }, [el('div', { class: 'pick-group' }, cards)]),
        ui.primaryRow('決めて先へ', ui.findAction('proceed')),
      ]),
    );
    ui.fitNames(root); // 方針の1行（T-611）
  }

  // ---- guest（急な話：呼ぶ（inviteGuest）か見送る（passGuest）。どちらもイベントを閉じる1タップ） ----
  // 主ボタン（いちばん下）は「見送る」：actions()[0]（docs/api.md 5節）で、お金を使わない選び方。「呼ぶ」はその上に置く（V1）
  function renderGuest(root) {
    var v = view();
    var g = v.guest;
    // 呼べるかは actions() に inviteGuest があるかで決める。canInvite が false の分岐（注と赤字の残り）は T-306 で消した：
    // エンジンは呼べない状態で急な話を開かない（宿題 H-035 の (1)）
    var invite = ui.findAction('inviteGuest');
    var row = function (label, value, cls) {
      return el('p', { class: 'gu-row' }, [
        el('span', { class: 'gu-label', 'data-nowrap': true, text: label }),
        el('strong', { class: cls, 'data-nowrap': true, text: value }),
      ]);
    };
    var actions = el('div', { class: 'actions' }, [
      invite
        ? el('button', { type: 'button', class: 'gu-invite', 'data-invite': '1', text: '呼ぶ（' + ui.fmt.money(g.cost) + '）', onclick: function () { ui.run(invite); } })
        : null,
      el('button', { type: 'button', class: 'primary', 'data-primary': true, text: '見送る', disabled: !ui.findAction('passGuest'), onclick: function () { ui.run(ui.findAction('passGuest')); } }),
    ]);
    root.appendChild(
      el('div', { class: 'screen prep guest fit' }, [
        ui.eventHead(v, '急な話', '呼ぶと、本番の決まった時刻に視聴率が跳ねる。'),
        el('section', { class: 'gu-card' }, [
          el('p', { class: 'gu-what', text: g.what }),
          el('p', { class: 'gu-name', text: g.name }),
          row('出演料', ui.fmt.money(g.cost), 'gu-cost'),
          row('出る時刻', '本番の ' + g.atLabel, 'gu-at'),
          row('呼んだあとの残り', ui.fmt.money(g.leftAfter), 'gu-left'),
        ]),
        actions,
      ]),
    );
  }

  // ---- 見本（決まったシードと決まった操作。UC5） ----
  ui.defineScreen('stage', {
    render: renderStage,
    // （なし）＝1年目の演出の発注（予算に余裕がある。代金はいつもの年のまま。半額の年は見本 half）
    open: function (seed) {
      if (ui.findSeed(seed, PRESET_TRIES, function (v, s) {
        return s.phase === 'stage' && v.year === 1 && v.stage.options.every(function (o) { return o.cost === o.baseCost; });
      }) === null) throw new Error('いつもの代金の演出の発注に着きません（seed ' + seed + '）');
    },
    presets: {
      // 予算が少なく、買えないものが多い：1年目の演出の発注で、押せない演出が POOR_OFF_MIN 個以上のシードを seed から順に探す
      poor: function (seed) {
        return ui.findSeed(seed, PRESET_TRIES, function (v, s) {
          return s.phase === 'stage' && v.year === 1 && v.stage.options.filter(function (o) { return !o.canPick && !o.banned; }).length >= POOR_OFF_MIN;
        }) !== null;
      },
      // 豪華セット大作戦の年（T-726）：元の代金に線を引いて、今年の代金が出ている
      half: function (seed) {
        return ui.planPreset(seed, PRESET_TRIES, 'set', 'stage', 1, function (v) { return v.stage.options.every(function (o) { return o.cost < o.baseCost; }); });
      },
      // スポンサーの縛りで使えない演出がある（T-713。企画書15.6）：指名のある社の全部（1社は演出の禁止つき）と契約した1年目
      banned: function (seed) {
        ui.newGame(seed);
        return ui.drive(ui.at('stage', 1), ui.signWith(function (o) { return !!o.nominee; })) && view().stage.options.some(function (o) { return o.banned; });
      },
    },
  });

  // 急な話は勝手に起きる（4.3節）ので、1年目に急な話が開くシードを seed から順に探す（見本なしの ?screen=guest も同じ）
  function guestAt(seed) {
    return ui.findSeed(seed, PRESET_TRIES, function (v, s) {
      return s.phase === 'guest' && v.year === 1;
    });
  }

  ui.defineScreen('guest', {
    render: renderGuest,
    open: function (seed) {
      if (guestAt(seed) === null) throw new Error('急な話が開くシードがありません（seed ' + seed + ' から ' + PRESET_TRIES + '個）');
    },
    presets: {},
  });
})();
