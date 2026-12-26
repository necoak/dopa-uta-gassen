// 画面 announce（出場歌手の発表。T-207。企画書2節「1年の流れ」、docs/api.md 7節の announce。D-020）。打診（offer）は screen-offer.js（T-719 で分けた）。
// view を描き、actions() が出した操作をそのまま出すだけ（UC2）。キーが2つの操作（swapTeam { a, b }）は ui.findActionWith で引く（src/ui/app.js）。
// 見た目は src/styles/cast.css（選ぶカード .pick* は screens.css）。
//
// T-605：組の行は .an-item（行のボタンと「i」）。行に印（full）を付ける。2つの組の行の高さはそろえる（cast.css の格子）。
// 入れ替えのために選んだ歌手の案内には狭い形の印。見本 announce:info はシートを開いた静止画
// T-605 の直し（回317-1）：高さが ui.LIST_FULL_MIN_H より小さい画面では、組の行の印を狭い形（顔・ジャンルの印・ランク）にし、
// 「i」を行の右下に移して行を低くする（画面の根に .rows-narrow）。8組を送らずに全部見せる
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 画面だけの数（UC6。ゲームの数ではない）
  var PRESET_TRIES = 200; // 見本（announce:breaks）を探すシードの数
  // 組の箱の下にこれより多く隠れた中身があれば「下に続く」の札を出す（T-505。宿題 H-044 (2)）。行（高さ44px）の字の箱の下には
  // 余白と枠が5px あるので、隠れているのがそれ以下（幅320の初めの状態は3px）なら、字は全部見えているとして札を出さない
  var MORE_SLACK_PX = 5;
  var MORE_SLACK_NARROW_PX = 3; // 狭い形の行（T-605 の直し。cast.css の .rows-narrow）は上下の余白 2px と枠 1px なので 3px
  var DEFAULT_FEE = 'standard'; // 見本の操作で頼む提示

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }

  // 新しいゲームでは選びを捨てる（宿題 H-036 の (1)）
  ui.onNewGame(function () {
    resetSwap();
  });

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

  function teamColumn(v, key, ids, swapped, narrow) {
    var t = teamOf(v, key);
    var rows = ids.map(function (id) {
      var s = findBy(v.singers, 'id', id);
      var chosen = swapSel.id === id;
      var can = swapSel.id && swapSel.team !== key
        ? !!ui.findActionWith('swapTeam', key === 'shu' ? { a: id, b: swapSel.id } : { a: swapSel.id, b: id })
        : true;
      // T-605：行は .an-item（行のボタンと「i」）に入れ、「i」は行の右上に重ねる（打診の .of-item と同じ作り）。
      // 行の中は 名前（右は「i」のぶん空ける）／ 人気・勢い（同じ）／ 印（顔・ジャンルの印・ランク・持ち味の札・★企画。入らなければ折る）
      var row = el('button', {
        type: 'button',
        class: 'pick an-row' + (s.booked ? ' is-booked' : '') + (chosen ? ' picked' : '') + (swapped.indexOf(id) >= 0 ? ' swapped' : ''),
        'data-singer': id,
        'data-team': key,
        'aria-pressed': chosen ? 'true' : 'false',
        disabled: !can,
        onclick: function () { pickForSwap(view(), key, id); },
      }, [
        el('strong', { class: 'pick-name an-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name }),
        // 人気と勢いは別の箱（幅320で「i」のぶん狭いときは、勢いを次の行に送る。どちらも語の途中では折らない）
        el('span', { class: 'an-sub' }, [
          el('span', { 'data-nowrap': true, text: '人気 ' + s.popularity }),
          el('span', { class: 'an-buzz-num', 'data-nowrap': true, text: '勢い ' + s.buzz }),
          narrow ? ui.slotBadge(s.booked) : null, // T-709：声がけの枠の札。低い画面では人気の右（勢いの場所）に置き、行を高くしない
        ]),
        el('span', { class: 'an-tag-line' }, [ui.singerTag(s, { narrow: narrow, booked: !narrow })]),
      ]);
      return el('div', { class: 'an-item' }, [row, ui.singerInfoButton(id)]);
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
        // T-605：選んだ歌手の名前の前に狭い形の印（顔・ジャンルの印・ランク）
        el('span', { class: 'phrase' }, [
          picked ? ui.singerTag(picked, { narrow: true }) : null,
          el('strong', { class: 'an-hint-name', 'data-sname': picked ? picked.id : null, text: picked ? picked.name : swapSel.id }),
          'を選んだ。',
        ]),
        el('span', { class: 'phrase', text: swapSel.team === 'shu' ? '銀組の入れ替え相手を選ぶ（同じ歌手でやめる）' : '朱組の入れ替え相手を選ぶ（同じ歌手でやめる）' }),
      ]
      : [el('span', { text: '組を入れ替えるなら、2人を選ぶ' })];
    // 格子の行の数（見出し＋多いほうの組の行の数。並べ方だけの数。cast.css の .an-teams）
    var gridRows = 1 + Math.max(an.teams.shu.length, an.teams.gin.length);
    // T-605 の直し：高さの小さい画面では行の印を狭い形にし、行を低くして8組を送らずに全部見せる（ui.listTagNarrow。cast.css の .rows-narrow）
    var narrow = ui.listTagNarrow();
    var slack = narrow ? MORE_SLACK_NARROW_PX : MORE_SLACK_PX;
    var teams = el('div', { class: 'scroll an-teams', 'data-more-slack': String(slack), style: '--an-rows:' + gridRows }, [
      teamColumn(v, 'shu', an.teams.shu, swapped, narrow),
      teamColumn(v, 'gin', an.teams.gin, swapped, narrow),
    ]);
    // 箱の下で切れた行があるときは、すぐ下の案内の行の頭に「下に続く」の札を出す（送らないと見えない行があると分かるように。
    // 札は箱の外に置き、行の字を隠さない。宿題 H-036 の (2)）
    var more = el('span', { class: 'an-more', 'data-nowrap': true, text: '▼ 下に続く' });
    // T-714：出演の要求が足りないまま決めると降りる社の箱と、2回押しの主ボタン
    var screen = el('div', { class: 'screen cast announce fit' + (narrow ? ' rows-narrow' : '') + (an.breaks.length ? ' has-br' : '') + (swapSel.id ? ' swapping' : '') }, [
      ui.eventHead(v, '出場歌手の発表'),
      el('section', { class: 'an-card' }, [
        el('div', { class: 'an-stats' }, [
          stat('注目度', String(an.buzz), 'an-buzz'),
          stat('初出場', an.rookieCount + '組', 'an-rookie'),
          stat('見込み', an.outlook.label, 'an-outlook outlook-' + an.outlook.key),
        ]),
        ui.bindBar(v, 'announce'), // T-713：出演の要求（この画面の確定で判定される）
        el('p', { class: 'an-rival' }, [el('span', { class: 'an-rival-label', text: '他局の反応' }), el('span', { class: 'an-rival-text' + (narrow ? ' fitn' : '') }, narrow ? [el('span', { class: 'fitn-in', text: an.rivalReaction })] : ui.phrases(an.rivalReaction))]),
      ]),
      teams,
      el('p', { class: 'an-hint' }, [more].concat(hint)),
      ui.breakBox(v, an.breaks, an.leftAfterBreaks),
      ui.breakRow('決めて先へ', an.breaks),
    ]);
    root.appendChild(screen);
    ui.fitNames(screen);
    // 描いた直後に箱の高さを測り、送ると下に続く行があるかで札を出す（送ったら付け直す）
    var mark = function () {
      screen.classList.toggle('more', teams.scrollHeight - teams.clientHeight - teams.scrollTop > slack);
    };
    mark();
    teams.addEventListener('scroll', mark);
    ui.singerInfo.flush(); // 見本 info：くわしく見るシートを開いた形（ui.singerInfo.queue）
  }

  // ---- 見本（決まったシードと決まった操作。UC5） ----

  // いちばん文字が多い歌手（仲よし・不仲の数がいちばん多く、同じなら紹介の一文と持ち味の効き目の一文の字数の合計がいちばん多い。
  // 同じなら ids の並びの先）。見本 announce:info が開く歌手
  function wordiest(v, ids) {
    var best = null;
    ids.forEach(function (id) {
      var s = findBy(v.singers, 'id', id);
      if (!s) return;
      var score = (s.relations || []).length * 1000 + String(s.blurb || '').length + (s.trait ? String(s.trait.text).length : 0);
      if (!best || score > best.score) best = { score: score, id: s.id };
    });
    return best ? best.id : null;
  }

  // 見本 announce:breaks の決まった操作（ui.drive の pick）
  function missCasts(state, acts) {
    var v = Dopa.engine.view(state);
    var pick = ui.signWith(function (o) { return !o.nominee && o.binds.some(function (b) { return b.key === 'castCount'; }); })(state, acts);
    if (pick) return pick;
    if (state.phase === 'booking') {
      // 出演交渉（T-718）：どの会社の約束にも当てはまらない札だけで、行を埋められるだけ埋める（秋の空きだけでは要求に足りなくなる）
      var flip = null;
      v.booking.rows.forEach(function (r) {
        var on = r.cards.filter(function (c) { return c.picked; });
        r.cards.forEach(function (c) {
          if (flip || (c.demandedBy.length ? !c.picked : c.picked || on.length >= r.take)) return;
          flip = c.singerId;
        });
      });
      return acts.filter(function (a) { return flip ? a.type === 'toggleCandidate' && a.singerId === flip : a.type === 'proceed'; })[0];
    }
    if (state.phase !== 'offer' || v.offer.canProceed) return null;
    var casts = v.policy.binds.filter(function (b) { return b.key === 'castCount'; });
    var wanted = function (id) {
      var x = findBy(v.singers, 'id', id);
      return casts.some(function (b) { return (!b.genres.length || b.genres.indexOf(x.genre) >= 0) && (!b.tiers.length || b.tiers.indexOf(x.tier) >= 0); });
    };
    return acts.filter(function (a) { return a.type === 'offer' && a.fee === DEFAULT_FEE && !wanted(a.singerId); })[0] || null;
  }

  ui.defineScreen('announce', {
    render: renderAnnounce,
    // 画面を離れるとき：くわしく見るシートを閉じる（T-605）
    leave: function () {
      ui.singerInfo.close();
    },
    // （なし）＝1年目の出場歌手の発表（組み分けと注目度、他局の反応）
    open: function (seed) {
      resetSwap();
      ui.openAt('announce', 1)(seed);
    },
    presets: {
      // 出演の要求が2社とも足りない（T-714。降りる社の箱が2社ぶん）：出演の要求だけの2社と契約し、声がけも打診も
      // 要求に当てはまらない歌手に相場どおりで頼む決まった操作で、発表で2社とも降りる見込みになる最初のシード
      breaks: function (seed) {
        resetSwap();
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (ui.drive(ui.at('announce', 1), missCasts) && view().announce.breaks.length > 1) return true;
        }
        return false;
      },
      // くわしく見るシートを開いた静止画（T-605）：1年目の出場歌手の発表（既定と同じ）で、出場歌手（朱組・銀組の並び）のうち
      // いちばん文字が多い歌手のシートを開く
      info: function (seed) {
        resetSwap();
        ui.openAt('announce', 1)(seed);
        var an = view().announce;
        var id = wordiest(view(), an.teams.shu.concat(an.teams.gin));
        if (!id) return false;
        ui.singerInfo.queue(id);
        return true;
      },
    },
  });
})();
