// 画面 offer・announce（歌手の打診・出場歌手の発表。T-207。企画書2節「1年の流れ」・3節「打診とお断り」、
// docs/api.md 5節（打診の決まり・actions() の並び）・7節の offer（T-204 の refusal.<fee>.leftAfter・over）・announce。D-012・D-020・D-034）。
// どれも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。押せるかどうかは actions() と view（canProceed・blockers）で決める。
// キーが2つの操作（offer { singerId, fee }・swapTeam { a, b }）は ui.findActionWith で引く（src/ui/app.js）。
// 見た目は src/styles/cast.css（選ぶカード .pick* は screens.css）。
//
// 打診の一覧の作り（T-206 の train に合わせた）：
// - 顔ぶれの全員を view.offer.rows（view.singers と同じ人気の高い順）の並びで .scroll の箱（.of-list）に並べ、箱の中だけを縦に送る（UC4）。
//   見出し・そろった数と返事・押せない理由・おまかせ・主ボタンは箱の外に置き、高さ560でも見える
// - 行は、頼める歌手（state が free・held）なら button.pick.of-row、出場が決まった・断った歌手なら div.of-row.still（data-singer に id）
// - 行を押すと、その歌手の詳細（提示3つ・断られる確率と理由・承諾したときの残り）に替わる。一覧の送り位置は覚えておき、戻ったら戻す
// - 打診したら一覧に戻り、返事（offer.last）を一覧の上に出す。手で頼むときは、行 → 打診する の2タップ（提示は相場どおりから）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 画面だけの数（UC6。ゲームの数ではない）
  var PRESET_TRIES = 200; // 見本（offer:over）を探すシードの数
  var MORE_SLACK_PX = 2; // announce：組の箱の下にこれより多く隠れた中身があれば「下に続く」の札を出す（丸めの誤差を数えない）
  var DEFAULT_FEE = 'standard'; // 詳細を開いたときに選んでいる提示（相場どおり。画面の中だけの選択）

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }

  function answerLabel(key) {
    var a = findBy(Dopa.config.offer.answers, 'key', key);
    return a ? a.label : key;
  }

  // 断られる確率の理由の増減を「+5%」「−15%」の形で見せる（確率の目安の文 config.offer.texts.pLabel と同じ形）
  function deltaLabel(d) {
    var pct = Dopa.config.offer.texts.pLabel.replace('{pct}', String(Math.round(Math.abs(d) * 100)));
    return (d > 0 ? '+' : d < 0 ? '−' : '±') + pct;
  }

  // ---- offer（歌手の打診） ----

  // 画面の中だけの選択（ルールではない）：詳細を開いている歌手と、選んでいる提示、一覧の送り位置
  var sel = { key: null, id: null, fee: DEFAULT_FEE, scroll: 0 };

  function offerKey(v) {
    return ui.app.seed + ':' + v.year;
  }

  function resetSel() {
    sel.key = null;
    sel.id = null;
    sel.fee = DEFAULT_FEE;
    sel.scroll = 0;
  }

  // 新しいゲームでは選びを捨てる（同じシードで始め直しても、前のゲームの詳細・送り位置・入れ替えの選びかけを残さない。宿題 H-036 の (1)）
  ui.onNewGame(function () {
    resetSel();
    resetSwap();
  });

  function openSheet(v, id, fee) {
    sel.key = offerKey(v);
    sel.id = id;
    sel.fee = fee || DEFAULT_FEE;
  }

  // 詳細を開いている歌手（頼めなくなっていたり、年が変わっていれば閉じる）
  function sheetId(v) {
    if (sel.key !== offerKey(v)) resetSel();
    if (sel.id && !ui.findActionWith('offer', { singerId: sel.id, fee: sel.fee })) sel.id = null;
    return sel.id;
  }

  function stateChip(row) {
    if (row.state === 'cast') return el('span', { class: 'chip of-state st-cast', 'data-state': 'cast', text: '出場' });
    if (row.state === 'declined') return el('span', { class: 'chip of-state st-declined', 'data-state': 'declined', text: answerLabel('decline') });
    if (row.state === 'held') return el('span', { class: 'chip of-state st-held', 'data-state': 'held', text: answerLabel('hold') });
    return null;
  }

  function offerRow(v, row) {
    var s = findBy(v.singers, 'id', row.singerId);
    // 押せるのは、actions() にその歌手の打診があるときだけ（そろったあとは打診はもうできない）
    var open = !!ui.findActionWith('offer', { singerId: row.singerId });
    var std = row.refusal[DEFAULT_FEE];
    var body = [
      el('span', { class: 'pick-main' }, [
        el('span', { class: 'of-name-line' }, [el('strong', { class: 'pick-name of-name', 'data-name': 'clip', text: s.name }), stateChip(row)]),
        el('span', { class: 'of-sub', 'data-nowrap': true, text: '届く世代 ' + s.reachLabel + '・' + s.tierLabel }),
        el('span', { class: 'of-stats' }, [
          el('span', { class: 'of-stat', 'data-nowrap': true }, [el('span', { class: 'of-stat-label', text: '人気' }), el('strong', { text: String(s.popularity) })]),
          el('span', { class: 'of-stat', 'data-nowrap': true }, [el('span', { class: 'of-stat-label', text: '勢い' }), el('strong', { text: String(s.buzz) })]),
          open ? el('span', { class: 'of-stat of-p', 'data-nowrap': true }, [el('span', { class: 'of-stat-label', text: '断られる' }), el('strong', { class: 'of-p-num', text: std.pLabel })]) : null,
        ]),
      ]),
      el('span', { class: 'of-fee' }, [
        el('span', { class: 'of-fee-label', 'data-nowrap': true, text: '相場' }),
        el('strong', { class: 'of-fee-num', 'data-nowrap': true, text: ui.fmt.money(s.fee) }),
      ]),
    ];
    var cls = 'pick of-row st-' + row.state;
    if (!open) return el('div', { class: cls + ' still', 'data-singer': row.singerId, 'data-state': row.state }, body);
    return el('button', {
      type: 'button',
      class: cls,
      'data-singer': row.singerId,
      'data-state': row.state,
      onclick: function () {
        var list = document.querySelector('.of-list');
        sel.scroll = list ? list.scrollTop : 0;
        openSheet(view(), row.singerId, DEFAULT_FEE);
        ui.show('offer');
      },
    }, body);
  }

  // そろった数と、直前の返事（offer.last）
  function statusLine(v, reveal) {
    var o = v.offer;
    var last = o.last;
    var who = last ? findBy(v.singers, 'id', last.singerId) : null;
    return el('div', { class: 'of-status' }, [
      el('p', { class: 'of-count', 'data-nowrap': true }, [
        el('span', { class: 'of-count-label', text: 'そろった' }),
        el('strong', { class: 'of-count-num', text: o.count + '／' + o.need + '組' }),
      ]),
      last
        ? el('p', { class: 'of-last ans-' + last.answer + (reveal ? ' reveal' : ''), 'data-answer': last.answer }, [
          el('span', { class: 'of-last-name', 'data-name': 'clip', text: who ? who.name : last.singerId }),
          el('strong', { class: 'of-last-ans', 'data-nowrap': true, text: last.answerLabel }),
        ])
        : el('p', { class: 'of-last none', 'data-nowrap': true, text: '返事はまだない' }),
    ]);
  }

  function renderOfferList(root, v, reveal) {
    var o = v.offer;
    var list = el('div', { class: 'scroll pick-list of-list', 'aria-label': '顔ぶれ' }, [
      el('div', { class: 'pick-group' }, o.rows.map(function (row) { return offerRow(v, row); })),
    ]);
    var auto = ui.findAction('autoOffer');
    var blockers = !o.canProceed && o.blockers.length ? el('p', { class: 'blockers', text: o.blockers.join('・') }) : null;
    var actions = ui.primaryRow('決めて先へ', o.canProceed ? ui.findAction('proceed') : null);
    if (auto) {
      actions.insertBefore(el('button', { type: 'button', class: 'ghost of-auto', 'data-auto': '1', text: 'おまかせで残りを埋める', onclick: function () { ui.run(auto); } }), actions.firstChild);
    }
    root.appendChild(
      el('div', { class: 'screen cast offer fit', 'data-mode': 'list' }, [
        ui.eventHead(v, '歌手の打診', '歌手を選んでギャラを提示する。返事はスロットで決まる。'),
        statusLine(v, reveal),
        list,
        blockers,
        actions,
      ]),
    );
    list.scrollTop = sel.scroll;
  }

  function feeButton(row, f, chosen) {
    var r = row.refusal[f.key];
    return el('button', {
      type: 'button',
      class: 'of-feebtn' + (chosen ? ' picked' : '') + (r.over ? ' over' : ''),
      'data-fee': f.key,
      'aria-pressed': chosen ? 'true' : 'false',
      onclick: function () {
        sel.fee = f.key;
        ui.show('offer');
      },
    }, [
      el('span', { class: 'of-feebtn-label', 'data-nowrap': true, text: f.label }),
      el('strong', { class: 'of-feebtn-amount', 'data-nowrap': true, text: ui.fmt.money(r.amount) }),
      el('span', { class: 'of-feebtn-p', 'data-nowrap': true, text: '断られる ' + r.pLabel }),
    ]);
  }

  function renderOfferSheet(root, v, id) {
    var o = v.offer;
    var row = findBy(o.rows, 'singerId', id);
    var s = findBy(v.singers, 'id', id);
    var r = row.refusal[sel.fee];
    var fee = findBy(o.fees, 'key', sel.fee);
    var go = ui.findActionWith('offer', { singerId: id, fee: sel.fee });
    root.appendChild(
      el('div', { class: 'screen cast offer fit', 'data-mode': 'sheet', 'data-singer': id }, [
        ui.eventHead(v, '歌手の打診'),
        // 名前は1行目を横いっぱいに使う（「一覧へ」と状態の札はその下の行。幅320・長い名前でも名前を切らない。宿題 H-036 の (3)）
        el('section', { class: 'of-who' }, [
          el('p', { class: 'of-who-head' }, [el('strong', { class: 'of-who-name', 'data-name': 'clip', text: s.name })]),
          el('div', { class: 'of-who-body' }, [
            el('div', { class: 'of-who-main' }, [
              el('p', { class: 'of-name-line' }, [stateChip(row), el('span', { class: 'of-sub', 'data-nowrap': true, text: s.genreLabel + '・' + s.tierLabel })]),
              el('p', { class: 'of-stats' }, [
                el('span', { class: 'of-stat', 'data-nowrap': true }, [el('span', { class: 'of-stat-label', text: '人気' }), el('strong', { text: String(s.popularity) })]),
                el('span', { class: 'of-stat', 'data-nowrap': true }, [el('span', { class: 'of-stat-label', text: '勢い' }), el('strong', { text: String(s.buzz) })]),
                el('span', { class: 'of-stat', 'data-nowrap': true }, [el('span', { class: 'of-stat-label', text: '相場' }), el('strong', { text: ui.fmt.money(s.fee) })]),
              ]),
              el('p', { class: 'of-sub of-reach', text: '届く世代 ' + s.reachLabel }),
            ]),
            el('button', { type: 'button', class: 'ghost of-back', 'data-back': '1', text: '一覧へ', onclick: function () { sel.id = null; ui.show('offer'); } }),
          ]),
        ]),
        el('div', { class: 'of-fees', role: 'group', 'aria-label': 'ギャラの提示' }, o.fees.map(function (f) { return feeButton(row, f, f.key === sel.fee); })),
        el('section', { class: 'scroll of-why' }, [
          el('p', { class: 'of-why-head' }, [
            el('span', { 'data-nowrap': true, text: '断られる確率の目安' }),
            el('strong', { class: 'of-why-p', 'data-nowrap': true, text: r.pLabel }),
          ]),
          el('ul', { class: 'of-reasons' }, r.reasons.map(function (x) {
            return el('li', { class: 'of-reason' }, [
              el('span', { class: 'of-reason-text', text: x.text }),
              el('span', { class: 'delta ' + (x.delta > 0 ? 'down' : 'up'), text: deltaLabel(x.delta) }),
            ]);
          })),
        ]),
        el('p', { class: 'of-after' }, [
          el('span', { 'data-nowrap': true, text: '承諾したときの残り' }),
          el('strong', { class: 'of-after-num' + (r.over ? ' neg' : ''), 'data-nowrap': true, text: ui.fmt.money(r.leftAfter) }),
        ]),
        r.over ? el('p', { class: 'of-over', 'data-over': '1', text: '予算を超える提示。承諾されると、あとでケチ進行になる' }) : null,
        // 打診したら一覧に戻す（返事は一覧の上に出る）
        el('div', { class: 'actions' }, [
          el('button', {
            type: 'button',
            class: 'primary',
            'data-primary': true,
            'data-fee': fee ? fee.key : sel.fee,
            text: 'この条件で打診する（' + ui.fmt.money(r.amount) + '）',
            disabled: !go,
            onclick: function () {
              if (!go) return;
              sel.id = null;
              ui.run(go);
            },
          }),
        ]),
      ]),
    );
  }

  function renderOffer(root, ctx) {
    var v = view();
    var id = sheetId(v);
    var reveal = !ui.still && (ctx.events || []).some(function (e) { return e.type === 'offered'; });
    if (id) renderOfferSheet(root, v, id);
    else renderOfferList(root, v, reveal);
  }

  // ---- announce（出場歌手の発表：組み分け・注目度・他局の反応。入れ替えは swapTeam。そのまま決めて先へで1タップ） ----

  // 画面の中だけの選択：入れ替えのために選んでいる歌手（組のキーと id）
  var swapSel = { key: null, team: null, id: null };

  function resetSwap() {
    swapSel.key = null;
    swapSel.team = null;
    swapSel.id = null;
  }

  function teamOf(v, key) {
    return findBy(v.teams, 'key', key);
  }

  // 2人目を選んだ：朱組の a と銀組の b の swapTeam を actions() から引いて出す
  function pickForSwap(v, team, id) {
    var key = ui.app.seed + ':' + v.year;
    if (swapSel.key !== key) resetSwap();
    swapSel.key = key;
    if (swapSel.id === id) {
      resetSwap();
      return ui.show('announce');
    }
    if (!swapSel.id || swapSel.team === team) {
      swapSel.team = team;
      swapSel.id = id;
      return ui.show('announce');
    }
    var a = team === 'shu' ? id : swapSel.id;
    var b = team === 'shu' ? swapSel.id : id;
    resetSwap();
    ui.run(ui.findActionWith('swapTeam', { a: a, b: b }));
  }

  function teamColumn(v, key, ids, swapped) {
    var t = teamOf(v, key);
    var rows = ids.map(function (id) {
      var s = findBy(v.singers, 'id', id);
      var chosen = swapSel.id === id;
      var can = swapSel.id && swapSel.team !== key
        ? !!ui.findActionWith('swapTeam', key === 'shu' ? { a: id, b: swapSel.id } : { a: swapSel.id, b: id })
        : true;
      return el('button', {
        type: 'button',
        class: 'pick an-row' + (chosen ? ' picked' : '') + (swapped.indexOf(id) >= 0 ? ' swapped' : ''),
        'data-singer': id,
        'data-team': key,
        'aria-pressed': chosen ? 'true' : 'false',
        disabled: !can,
        onclick: function () { pickForSwap(view(), key, id); },
      }, [
        el('span', { class: 'pick-main' }, [
          el('strong', { class: 'pick-name an-name', 'data-name': 'clip', text: s.name }),
          el('span', { class: 'an-sub', 'data-nowrap': true, text: '人気 ' + s.popularity + '・勢い ' + s.buzz }),
        ]),
      ]);
    });
    return el('section', { class: 'an-team team-' + key, 'data-team': key }, [
      el('h3', { class: 'an-team-head', 'data-nowrap': true, text: (t ? t.label : key) + ' ' + ids.length + '組' }),
      el('div', { class: 'pick-group' }, rows),
    ]);
  }

  function renderAnnounce(root, ctx) {
    var v = view();
    var an = v.announce;
    if (swapSel.key !== ui.app.seed + ':' + v.year) resetSwap();
    var swapped = [];
    (ctx.events || []).forEach(function (e) { if (e.type === 'teamsSwapped') swapped.push(e.a, e.b); });
    var stat = function (label, value, cls) {
      return el('p', { class: 'an-stat' }, [
        el('span', { class: 'an-stat-label', 'data-nowrap': true, text: label }),
        el('strong', { class: cls, 'data-nowrap': true, text: value }),
      ]);
    };
    // 選んだ歌手の名前は、案内の行に全部出す（組の列が狭く、名前が「…」で切れても、ここで全部読める。宿題 H-041 の (2)）
    var picked = swapSel.id ? findBy(v.singers, 'id', swapSel.id) : null;
    var hint = swapSel.id
      ? [
        el('span', { class: 'phrase' }, [el('strong', { class: 'an-hint-name', text: picked ? picked.name : swapSel.id }), 'を選んだ。']),
        el('span', { class: 'phrase', text: swapSel.team === 'shu' ? '銀組の入れ替え相手を選ぶ（同じ歌手でやめる）' : '朱組の入れ替え相手を選ぶ（同じ歌手でやめる）' }),
      ]
      : [el('span', { text: '組を入れ替えるなら、2人を選ぶ' })];
    var teams = el('div', { class: 'scroll an-teams' }, [teamColumn(v, 'shu', an.teams.shu, swapped), teamColumn(v, 'gin', an.teams.gin, swapped)]);
    // 箱の下で切れた行があるときは、すぐ下の案内の行の頭に「下に続く」の札を出す（送らないと見えない行があると分かるように。
    // 札は箱の外に置き、行の字を隠さない。宿題 H-036 の (2)）
    var more = el('span', { class: 'an-more', 'data-nowrap': true, text: '▼ 下に続く' });
    var screen = el('div', { class: 'screen cast announce fit' }, [
      ui.eventHead(v, '出場歌手の発表'),
      el('section', { class: 'an-card' }, [
        el('div', { class: 'an-stats' }, [
          stat('注目度', String(an.buzz), 'an-buzz'),
          stat('初出場', an.rookieCount + '組', 'an-rookie'),
          stat('見込み', an.outlook.label, 'an-outlook outlook-' + an.outlook.key),
        ]),
        el('p', { class: 'an-rival' }, [el('span', { class: 'an-rival-label', text: '他局の反応' }), el('span', { class: 'an-rival-text', text: an.rivalReaction })]),
      ]),
      teams,
      el('p', { class: 'an-hint' }, [more].concat(hint)),
      ui.primaryRow('決めて先へ', ui.findAction('proceed')),
    ]);
    root.appendChild(screen);
    // 描いた直後に箱の高さを測り、送ると下に続く行があるかで札を出す（送ったら付け直す）
    var mark = function () {
      screen.classList.toggle('more', teams.scrollHeight - teams.clientHeight - teams.scrollTop > MORE_SLACK_PX);
    };
    mark();
    teams.addEventListener('scroll', mark);
  }

  // ---- 見本（決まったシードと決まった操作。UC5） ----

  // 打診の画面で、actions() の中から提示 fee の最初の offer（人気の高い順で最初の頼める歌手）を出す
  function offerFirst(fee) {
    var a = ui.findAction('offer', 'fee', fee);
    if (a) ui.act(a);
    return !!a;
  }

  // 頼める歌手（free・held）の行
  function openRows(v) {
    return v.offer.rows.filter(function (r) { return r.state === 'free' || r.state === 'held'; });
  }

  ui.defineScreen('offer', {
    render: renderOffer,
    // （なし）＝1年目の9月の打診の始め（誰も決まっていない）
    open: function (seed) {
      resetSel();
      ui.openAt('offer', 1)(seed);
    },
    presets: {
      // ギャラの提示と断られる理由がいちばん多い1人の詳細：相場どおりで人気の高い順に打診していき、
      // 頼める歌手の理由の数（3つの提示の合計）がいちばん多くなった最初の state で、その歌手（同じなら並びの先）を開く。
      // 提示は、その歌手の理由がいちばん多い提示（同じなら fees の並びの先）
      sheet: ui.presetAt('offer', 1, function () {
        resetSel();
        var best = null;
        for (;;) {
          var v = view();
          openRows(v).forEach(function (row) {
            var n = 0;
            v.offer.fees.forEach(function (f) { n += row.refusal[f.key].reasons.length; });
            if (!best || n > best.n) best = { n: n, state: ui.app.state, id: row.singerId };
          });
          if (v.offer.canProceed || !offerFirst(DEFAULT_FEE)) break;
        }
        if (!best) return false;
        ui.app.state = best.state;
        ui.app.events = [];
        var vb = view();
        var row = findBy(vb.offer.rows, 'singerId', best.id);
        var fee = null;
        vb.offer.fees.forEach(function (f) {
          if (!fee || row.refusal[f.key].reasons.length > row.refusal[fee].reasons.length) fee = f.key;
        });
        openSheet(vb, best.id, fee);
        return true;
      }),
      // 予算を超える提示の注意：シードを seed から順に試し、上乗せで人気の高い順に打診していって、
      // 頼める歌手に over の提示が出た最初の state で、その歌手（並びの先）を開く。提示は、相場どおりが超えるなら相場どおり、
      // そうでなければ超える最初の提示
      over: function (seed) {
        resetSel();
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(ui.at('offer', 1))) continue;
          for (;;) {
            var v = view();
            var hit = openRows(v).filter(function (row) {
              return v.offer.fees.some(function (f) { return row.refusal[f.key].over; });
            })[0];
            if (hit) {
              var fee = hit.refusal[DEFAULT_FEE].over ? DEFAULT_FEE : v.offer.fees.filter(function (f) { return hit.refusal[f.key].over; })[0].key;
              ui.app.events = [];
              openSheet(v, hit.singerId, fee);
              return true;
            }
            if (v.offer.canProceed || !offerFirst('high')) break;
          }
        }
        return false;
      },
      // そろった：おまかせ（actions()[0] の autoOffer）で残りを埋めた
      full: ui.presetAt('offer', 1, function () {
        resetSel();
        var a = ui.findAction('autoOffer');
        if (!a) return false;
        ui.act(a);
        ui.app.events = [];
        return view().offer.canProceed;
      }),
    },
  });

  ui.defineScreen('announce', {
    render: renderAnnounce,
    // （なし）＝1年目の出場歌手の発表（組み分けと注目度、他局の反応）
    open: function (seed) {
      resetSwap();
      ui.openAt('announce', 1)(seed);
    },
    presets: {},
  });
})();
