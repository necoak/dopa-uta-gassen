// 画面 train・stage・guest（育成スピン・演出の発注・急な話。T-206。企画書2節「1年の流れ」「勝手に起きるもの」・5節・11節、
// docs/api.md 5節「育成スピンの決まり」・7節の train（T-204 の train.rows・singer.dropped）・stage・guest）。
// どれも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。押せるかどうかは actions() と view（canPick・canInvite）で決める。
// 見出しは ui.eventHead、主ボタンの行は ui.primaryRow、見本の作り方は ui.presetAt など（src/ui/app.js）。
// 見た目は src/styles/prep.css（選ぶカード .pick* は screens.css）。
//
// 育成スピンの一覧の作り（T-207 の offer が合わせる）：
// - 顔ぶれの全員を view.singers の並びで .scroll の箱（.tr-list）に並べ、箱の中だけを縦に送る（UC4）。
//   見出し・役の確率の目安・選んだ歌手の行・主ボタンは箱の外に置き、高さ560でも見える
// - 行は button.pick.tr-row（data-singer に id）。選んでいる行は .picked と aria-pressed="true" と ✓
// - 行を押したときは描き直さず、その場で印だけを付け替える（箱の送り位置を保つ）
// - 回したあとは一覧が人気順に並び直るので、行は id で追い、結果の歌手の行が箱の中に見える位置まで送る
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 画面だけの数（UC6。ゲームの数ではない）
  var PRESET_TRIES = 200; // 見本（train:spun・train:autumn・stage:poor・guest）を探すシードの数
  var POOR_OFF_MIN = 3; // stage:poor の「買えないものが多い」：押せない演出の数がこれ以上

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  function field(key) {
    return Dopa.config.ambient.fieldLabels[key] || key;
  }

  // ---- train（育成スピン：一覧で歌手を選んで spinTrain → proceed の2タップ） ----

  // 一覧で選んでいる歌手（画面の中だけの選択。ルールではない）。育成スピンが変わったら actions()[0] の歌手に戻す
  var pick = { key: null, id: null };

  function trainKey(v) {
    return ui.app.seed + ':' + v.year + ':' + v.train.season;
  }

  function resetPick() {
    pick.key = null;
    pick.id = null;
  }

  // 新しいゲームでは選びを捨てる（同じシードで始め直しても、前のゲームで選んだ歌手を残さない。宿題 H-036 の (1)）
  ui.onNewGame(resetPick);

  function selectedId(v) {
    var t = v.train;
    if (t.result) return t.result.singerId;
    if (pick.key !== trainKey(v) || !ui.findAction('spinTrain', 'singerId', pick.id)) {
      var a = Dopa.engine.actions(ui.app.state)[0];
      pick.key = trainKey(v);
      pick.id = a && a.type === 'spinTrain' ? a.singerId : null;
    }
    return pick.id;
  }

  function teamLabel(v, key) {
    for (var i = 0; i < v.teams.length; i++) if (v.teams[i].key === key) return v.teams[i].label;
    return key;
  }

  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }

  function stat(s, row, key) {
    var capped = row && row.capped.indexOf(key) >= 0;
    return el('span', { class: 'tr-stat', 'data-field': key, 'data-nowrap': true }, [
      el('span', { class: 'tr-stat-label', text: field(key) }),
      el('strong', { class: 'tr-stat-num', text: String(s[key]) }),
      s.ranks ? el('span', { class: 'tr-rank', text: s.ranks[key] }) : null,
      capped ? el('span', { class: 'chip tr-cap', 'data-capped': key, text: '上限' }) : null,
    ]);
  }

  function upLabel(row) {
    return row && row.rankUp ? row.rankUp.pLabel : '—';
  }

  function singerRow(v, s, row, chosen, spun) {
    var tags = [];
    if (s.cast) tags.push(el('span', { class: 'chip tr-cast' + (s.team ? ' team-' + s.team : ''), 'data-cast': s.team || 'cast', text: s.team ? teamLabel(v, s.team) : '出場' }));
    if (s.dropped) tags.push(el('span', { class: 'chip tr-dropped', 'data-dropped': '1', text: '降板' }));
    var body = [
      el('span', { class: 'pick-main' }, [
        el('span', { class: 'tr-name-line' }, [el('strong', { class: 'pick-name tr-name', 'data-name': 'clip', text: s.name })].concat(tags)),
        el('span', { class: 'tr-stats' }, [stat(s, row, 'popularity'), stat(s, row, 'buzz')]),
      ]),
      el('span', { class: 'tr-up' }, [
        el('span', { class: 'tr-up-label', 'data-nowrap': true, text: 'ランク↑' }),
        el('strong', { class: 'tr-up-p', 'data-nowrap': true, text: upLabel(row) }),
      ]),
      el('span', { class: 'pick-mark', 'aria-hidden': 'true', text: chosen ? '✓' : '' }),
    ];
    var cls = 'pick tr-row' + (chosen ? ' picked' : '') + (s.dropped ? ' dropped' : '');
    if (spun) return el('div', { class: cls + ' still', 'data-singer': s.id, 'aria-current': chosen ? 'true' : null }, body);
    return el('button', {
      type: 'button',
      class: cls,
      'data-singer': s.id,
      'aria-pressed': chosen ? 'true' : 'false',
      onclick: function () { choose(s.id); },
    }, body);
  }

  // 行を押した：選んでいる歌手を替え、描き直さずに印だけ付け替える（一覧の送り位置を保つ）
  function choose(id) {
    if (!ui.findAction('spinTrain', 'singerId', id)) return;
    pick.id = id;
    var root = document.getElementById('app');
    var rows = root.querySelectorAll('.tr-row[data-singer]');
    for (var i = 0; i < rows.length; i++) {
      var on = rows[i].getAttribute('data-singer') === id;
      rows[i].classList.toggle('picked', on);
      rows[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      rows[i].querySelector('.pick-mark').textContent = on ? '✓' : '';
    }
    var v = view();
    var bar = root.querySelector('.tr-pick');
    if (bar) bar.parentNode.replaceChild(pickBar(v, id), bar);
    var btn = root.querySelector('[data-primary]');
    if (btn) btn.setAttribute('data-singer', id);
  }

  function pickBar(v, id) {
    var s = findBy(v.singers, 'id', id);
    var row = findBy(v.train.rows || [], 'singerId', id);
    return el('p', { class: 'tr-pick' }, [
      el('span', { class: 'tr-pick-label', 'data-nowrap': true, text: '選んだ歌手' }),
      el('strong', { class: 'tr-pick-name', 'data-name': 'clip', text: s ? s.name : '—' }),
      el('span', { class: 'tr-pick-up', 'data-nowrap': true, text: 'ランク↑ ' + upLabel(row) }),
    ]);
  }

  function oddsTable(t) {
    return el('section', { class: 'tr-odds', 'aria-label': '役の確率の目安' }, [
      el('h3', { class: 'tr-odds-head', 'data-nowrap': true, text: '役の確率の目安' }),
      el('div', { class: 'tr-odds-grid' }, t.odds.map(function (o) {
        return el('p', { class: 'tr-odd odd-' + o.key, 'data-odd': o.key }, [
          el('span', { class: 'tr-odd-label', 'data-nowrap': true, text: o.label }),
          el('strong', { class: 'tr-odd-p', 'data-nowrap': true, text: o.pLabel }),
          el('span', { class: 'tr-odd-gain', text: o.gain }),
        ]);
      })),
    ]);
  }

  function resultPanel(v, r, reveal) {
    var s = findBy(v.singers, 'id', r.singerId);
    return el('section', { class: 'tr-result out-' + r.outcome + (reveal ? ' reveal' : ''), 'data-outcome': r.outcome }, [
      el('p', { class: 'tr-out' }, [
        el('span', { class: 'tr-out-label', 'data-nowrap': true, text: r.outcomeLabel + (r.outcome === 'miss' ? '' : '！') }),
        el('strong', { class: 'tr-out-name', 'data-name': 'clip', text: s ? s.name : r.singerId }),
      ]),
      el('ul', { class: 'tr-changes' }, r.changes.map(function (c) {
        return el('li', { class: 'tr-change', 'data-field': c.field }, [
          el('span', { class: 'tr-change-label', 'data-nowrap': true, text: c.label }),
          el('span', { class: 'tr-change-num', 'data-nowrap': true, text: c.before + ' → ' + c.after }),
          c.rankBefore !== null && c.rankBefore !== undefined
            ? el('span', { class: 'tr-change-rank', 'data-nowrap': true, text: 'ランク ' + c.rankBefore + ' → ' + c.rankAfter })
            : null,
        ]);
      })),
      r.rankUp ? el('p', { class: 'tr-rankup', 'data-nowrap': true, text: 'ランクアップ！' }) : null,
    ]);
  }

  // 主ボタン「回す」：押したときに選んでいる歌手（pick.id）の spinTrain を、actions() から引いて出す
  // （行を押しても描き直さないので、描いたときの歌手を覚えておかない）
  function spinRow(id) {
    return el('div', { class: 'actions' }, [
      el('button', {
        type: 'button',
        class: 'primary',
        'data-primary': true,
        'data-singer': id,
        text: '回す',
        disabled: !ui.findAction('spinTrain', 'singerId', id),
        onclick: function () { ui.run(ui.findAction('spinTrain', 'singerId', pick.id)); },
      }),
    ]);
  }

  function renderTrain(root, ctx) {
    var v = view();
    var t = v.train;
    var id = selectedId(v);
    var spun = !!t.result;
    var justSpun = !ui.still && (ctx.events || []).some(function (e) { return e.type === 'trainSpun'; });
    var rows = v.singers.map(function (s) {
      return singerRow(v, s, findBy(t.rows || [], 'singerId', s.id), s.id === id, spun);
    });
    var list = el('div', { class: 'scroll pick-list tr-list', 'aria-label': '顔ぶれ' }, [el('div', { class: 'pick-group' }, rows)]);
    var main = spun
      ? ui.primaryRow('決めて先へ', t.canProceed ? ui.findAction('proceed') : null)
      : spinRow(id);
    root.appendChild(
      el('div', { class: 'screen prep train fit', 'data-season': t.season }, [
        ui.eventHead(v, t.label, spun ? null : '1人を選んでスロットを回す。はずれでも下がらない。'),
        spun ? resultPanel(v, t.result, justSpun) : oddsTable(t),
        list,
        spun ? null : pickBar(v, id),
        main,
      ]),
    );
    // 選んでいる歌手の行が箱の中に見えていなければ、見える位置まで送る（id で追う）。
    // 回したあとは一覧が人気順に並び直るので、結果の歌手の行がどこにあっても見えるようにする
    var node = list.querySelector('[data-singer="' + id + '"]');
    if (node && node.offsetTop + node.offsetHeight > list.clientHeight) {
      list.scrollTop = Math.max(0, node.offsetTop - (list.clientHeight - node.offsetHeight) / 2);
    }
  }

  // ---- stage（演出の発注：選ぶ／外す。選ばずに proceed してよい。最少1タップ） ----
  function renderStage(root) {
    var v = view();
    var st = v.stage;
    var cards = st.options.map(function (o) {
      var action = ui.findAction('toggleStage', 'stage', o.id);
      var off = !action || (!o.picked && !o.canPick);
      return el('button', {
        type: 'button',
        class: 'pick stage' + (o.picked ? ' picked' : '') + (off ? ' off' : ''),
        'data-stage': o.id,
        'aria-pressed': o.picked ? 'true' : 'false',
        disabled: off,
        onclick: function () { ui.run(action); },
      }, [
        el('span', { class: 'pick-main' }, [
          el('strong', { class: 'pick-name', text: o.name }),
          el('span', { class: 'pick-memo', text: o.effect }),
        ]),
        ui.pickCost(ui.fmt.money(o.cost), !o.picked && !o.canPick),
        el('span', { class: 'pick-mark', 'aria-hidden': 'true', text: o.picked ? '✓' : '' }),
      ]);
    });
    root.appendChild(
      el('div', { class: 'screen prep stage fit' }, [
        ui.eventHead(v, '演出の発注', '残りの予算で買えるものだけ選べる。\n選ばずに進んでもよい。'), // 文の切れ目で折る（幅320・360で1〜2字だけこぼれないように。prep.css。T-306）
        el('p', { class: 'st-rest' }, [
          el('span', { 'data-nowrap': true, text: '選んだあとの残り' }),
          el('strong', { class: 'st-rest-num' + (st.restAfter < 0 ? ' neg' : ''), 'data-nowrap': true, text: ui.fmt.money(st.restAfter) }),
        ]),
        el('div', { class: 'scroll pick-list' }, [el('div', { class: 'pick-group' }, cards)]),
        ui.primaryRow('決めて先へ', ui.findAction('proceed')),
      ]),
    );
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
  function trainAt(season) {
    return function (v, s) {
      return s.phase === 'train' && v.year === 1 && v.train.season === season;
    };
  }

  ui.defineScreen('train', {
    render: renderTrain,
    // （なし）＝1年目の春の育成スピンの回す前
    open: function (seed) {
      resetPick();
      ui.newGame(seed);
      if (!ui.drive(trainAt('spring'))) throw new Error('春の育成スピンに着きません（seed ' + seed + '）');
    },
    presets: {
      // 大当たりでランクが上がった：1年目の春の育成スピンで大当たりになるシードを seed から順に探し、
      // そのシードで actions() の並びの歌手を順に試して、ランクが上がる最初の歌手で回す
      spun: function (seed) {
        resetPick();
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(trainAt('spring'))) continue;
          var base = ui.app.state;
          var list = Dopa.engine.actions(base);
          for (var i = 0; i < list.length; i++) {
            var r = Dopa.engine.apply(base, list[i]);
            var res = Dopa.engine.view(r.state).train.result;
            if (res.outcome !== 'jackpot') break; // 役は歌手によらない（docs/api.md 5節）ので、このシードは大当たりにならない
            if (res.rankUp) {
              ui.app.state = base;
              ui.act(list[i]);
              return true;
            }
          }
        }
        return false;
      },
      // 秋の育成スピンの回す前：出場が決まった歌手がいる。10月5日より前に降板した歌手がいるシードを seed から順に探し、
      // 一覧でその歌手（並びで最初の降板した歌手）を選んでおく（降板した歌手も選べる。D-045。選ぶのは画面の中だけ）
      autumn: function (seed) {
        resetPick();
        var found = ui.findSeed(seed, PRESET_TRIES, function (v, s) {
          return trainAt('autumn')(v, s) && v.singers.some(function (x) { return x.dropped; });
        });
        if (found === null) return false;
        var v = view();
        var d = v.singers.filter(function (x) { return x.dropped; })[0];
        pick.key = trainKey(v);
        pick.id = d.id;
        return !!ui.findAction('spinTrain', 'singerId', d.id);
      },
    },
  });

  ui.defineScreen('stage', {
    render: renderStage,
    // （なし）＝1年目の演出の発注（予算に余裕がある）
    open: ui.openAt('stage', 1),
    presets: {
      // 予算が少なく、買えないものが多い：1年目の演出の発注で、押せない演出が POOR_OFF_MIN 個以上のシードを seed から順に探す
      poor: function (seed) {
        return ui.findSeed(seed, PRESET_TRIES, function (v, s) {
          return s.phase === 'stage' && v.year === 1 && v.stage.options.filter(function (o) { return !o.canPick; }).length >= POOR_OFF_MIN;
        }) !== null;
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
