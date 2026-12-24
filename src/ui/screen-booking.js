// 画面 booking（声がけ会議。T-709。企画書16.2・16.3・16.7・15.2・15.3、docs/api.md 12.2 (v3)〜(v6)・7節の booking。D-073〜D-077）。
// view.booking を描き、actions() が出した操作（pickBooking・clearBooking・proceed）をそのまま出すだけ（UC2）。額・並び・おすすめは view の値。
// 見た目は src/styles/booking.css。
//
// 画面の作り（1つの画面に2つの面。目印は画面の根の data-mode）：
// - slots（開いたときの面）：6つの枠（[data-slot="<枠のキー>"] のボタン）を曲順に縦に並べ、枠ごとに 顔・名前・印（持ち味・★テーマ）・
//     声がけ料＋残り を出す。おすすめが選ばれているので、そのまま主ボタン「決めて先へ」で進める（1タップ。企画書16.2 の最後の行）
// - pick（枠を押した面）：上に6つの枠の札（同じ [data-slot]。押すと選ぶ枠を替える。選んでいる枠をもう一度押しても外れない）、
//     選んでいる枠といまの歌手（「空ける」[data-clear-slot]・「戻る」[data-back]）、その下に歌手の一覧（.bk-row[data-singer]）。
//     歌手を1回押すと pickBooking を出して slots の面に戻る（確かめの2段目を置かない）。「空ける」も1回で clearBooking を出して戻る
// - 主ボタンはどちらの面でもいちばん下にあり、「戻る」を押さなくてもそのまま押せる。予算を超えるときは、主ボタンのすぐ上に
//     「すぐケチ進行になる」と出す（2回押しにはしない。打診の「予算を超える提示」と同じ）
// 一覧の並び（ルールではなく、エンジンの値で組に分けるだけ。組の中は view.booking.rows の並び＝人気の高い順）：
//   その枠のおすすめの歌手（recommended.picks。いま入っていなければ）→ イベント枠（config.booking.featureSlot）では テーマに合う歌手（singer.themeFit）→ ほかの歌手、ほかの枠では 歌手（人気の高い順）。
//   そのあとに、ほかの枠に入れた歌手（押すと移る）、声がけできない歌手（canPick false。理由つき。押せない）。
//   いまその枠にいる歌手は、一覧の上の欄に出すので一覧に入れない
// T-713（企画書15.6・16.6）：契約した社の指名の歌手には「○○の指名」の札（slots[].nominatedBy・singer.nominatedBy）。高い画面は枠の行の3行目
// （紹介の一文の代わり）、低い画面は左の列（「8番目」の代わりに「指名」）、歌手の一覧といまの歌手は印の中。残りは降りる社の分も引いた leftAfterBreaks
// T-714：指名の歌手を外した・枠を変えた（booking.breaks）あいだだけ、主ボタンの上に降りる社の箱（ui.breakBox）を出し、主ボタンが2回押しになる
// 歌手の名前には印（ui.singerTag）を付ける（6U2）。「i」はくわしく見るシート（ui.singerInfo）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 画面だけの数（UC6。ゲームの数ではない）
  var PRESET_TRIES = 200; // 見本 booking:tight を探すシードの数

  // 画面の中だけの選択：選んでいる枠（null なら slots の面）と、直前に変えた枠（小さな動きを付ける）
  // at：いまの面を出した時刻（performance.now）。二度押しの2回目が、替わった面の同じ場所のボタンに当たるのを ui.notice.tooSoon で受けない
  // （H-065 の (1)(5) と同じ守り。枠を二度押しすると、2回目が一覧の歌手に当たって知らずに替わるため。主ボタンは同じ場所のままなので守らない）
  var sel = { key: null, slot: null, just: null, at: 0 };
  function resetSel() {
    sel.key = null;
    sel.slot = null;
    sel.just = null;
  }
  ui.onNewGame(resetSel);

  function view() {
    return Dopa.engine.view(ui.app.state);
  }
  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }
  function now() {
    var p = globalThis.performance;
    return p && typeof p.now === 'function' ? p.now() : Date.now();
  }
  // 面が替わってすぐのタップでなければ fn を呼ぶ click の受け口
  function tap(fn) {
    return function (e) {
      if (!ui.notice.tooSoon(sel.at, e)) fn();
    };
  }
  function screenKey(v) {
    return ui.app.seed + ':' + v.year;
  }

  // 億円の数だけ（「億円」は列の見出しに1回だけ出す）
  function num(value) {
    return ui.fmt.money(value).replace(/億円$/, '');
  }
  // 声がけ料＋残り（「0.2＋0.5」）
  function costText(x) {
    return num(x.deposit) + '＋' + num(x.rest);
  }
  function openSlot(key) {
    var v = view();
    sel.key = screenKey(v);
    sel.slot = key;
    sel.just = null;
    ui.show('booking');
  }

  // 操作を1回出して、6つの枠の面に戻る
  function change(action, slotKey) {
    if (!action) return;
    if (!ui.act(action)) return;
    sel.slot = null;
    sel.just = ui.motion.active() && !ui.motion.reduced() ? slotKey : null;
    ui.route();
    sel.just = null;
  }

  // 引退のうわさ（singer.farewellHint。企画書16.7「引退が近い歌手」）の札。枠の行の印の行に入らない低い画面では、枠の行の左の列に
  // 短い札（.bk-pos-rumor）を出す（booking.css が切り替える）。くわしく見るシートにも行がある（singer.js）
  function rumor(s) {
    return s.farewellHint ? el('span', { class: 'chip bk-rumor', 'data-rumor': '1', 'data-nowrap': true, text: '引退のうわさ' }) : null;
  }

  // ---- 6つの枠の面 ----
  function slotRow(v, slot) {
    var b = v.booking;
    var s = slot.singerId ? findBy(v.singers, 'id', slot.singerId) : null;
    var changed = (slot.singerId || null) !== (b.recommended.picks[slot.key] || null);
    var feature = slot.key === Dopa.config.booking.featureSlot;
    var hit = feature && !!s && s.themeFit;
    var by = slot.nominatedBy;
    var pos = el('span', { class: 'bk-pos' + (s && s.farewellHint ? ' has-rumor' : '') + (by ? ' has-nominee' : '') }, [
      el('strong', { class: 'bk-pos-name', 'data-nowrap': true, text: slot.short }),
      el('span', { class: 'bk-pos-no', 'data-nowrap': true, text: slot.index + '番目' }),
      by ? el('span', { class: 'bk-pos-nominee' }, [ui.nomineeChip(by)]) : null,
      s && s.farewellHint ? el('span', { class: 'bk-pos-rumor', 'data-nowrap': true, text: '引退？' }) : null,
    ]);
    var body = s
      ? [
        pos,
        ui.singerFace(s, { size: 'm' }),
        el('span', { class: 'bk-main' }, [
          el('span', { class: 'bk-line' }, [
            el('strong', { class: 'bk-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name }),
            el('span', { class: 'bk-cost', 'data-cost': '1', 'data-nowrap': true, text: costText(slot) }),
          ]),
          el('span', { class: 'bk-tags' }, [
            ui.singerTag(s, { face: false }),
            rumor(s),
            changed ? el('span', { class: 'chip bk-changed', 'data-changed': '1', 'data-nowrap': true, text: '変更' }) : null,
          ]),
          by
            ? el('span', { class: 'bk-sub bk-by' }, [ui.nomineeChip(by, true), feature ? el('span', { class: 'bk-effect' + (hit ? ' on' : ''), 'data-effect': hit ? '1' : '0', 'data-nowrap': true, text: hit ? '★効き目 大' : '★なら効き目 大' }) : null])
            : feature
            ? el('span', { class: 'bk-sub bk-effect' + (hit ? ' on' : ''), 'data-effect': hit ? '1' : '0', text: hit ? 'テーマに合うので効き目が大きい' : 'テーマに合う歌手だと効き目が大きい' })
            : el('span', { class: 'bk-sub bk-blurb', text: s.blurb }),
        ]),
      ]
      : [
        pos,
        el('span', { class: 'bk-main bk-vacant' }, [
          el('strong', { class: 'bk-vacant-name', 'data-nowrap': true, text: '空き' }),
          el('span', { class: 'bk-sub', 'data-nowrap': true, text: '打診で埋める（押すと選べる）' }),
          el('span', { class: 'bk-sub bk-blurb', text: slot.note }),
        ]),
      ];
    return el('div', { class: 'bk-item' + (s ? '' : ' vacant') }, [
      el('button', {
        type: 'button',
        class: 'bk-slot' + (s ? '' : ' vacant') + (hit ? ' hit' : '') + (by ? ' nominated' : '') + (changed ? ' changed' : '') + (sel.just === slot.key ? ' just' : ''),
        'data-slot': slot.key,
        'data-slot-singer': slot.singerId || '',
        'aria-pressed': 'false',
        onclick: tap(function () { openSlot(slot.key); }),
      }, body),
      s ? ui.singerInfoButton(s.id) : null,
    ]);
  }

  // おすすめの印と理由（recommended.reason）。変えた枠があれば数
  function recLine(b) {
    var changed = b.slots.filter(function (x) { return (x.singerId || null) !== (b.recommended.picks[x.key] || null); }).length;
    return el('p', { class: 'bk-rec', 'data-rec': changed ? 'changed' : 'same' }, [
      el('span', { class: 'chip bk-rec-chip', 'data-nowrap': true, text: 'おすすめ' }),
      el('span', { class: 'bk-rec-text' }, [changed ? 'から' + changed + '枠を変えた' : b.recommended.reason]),
    ]);
  }

  // 一覧の上の見出し：左に押すとどうなるか、右に額の読み方（2つの面で同じ。T-710。H-068 (3)）
  function costHead(text) {
    return el('p', { class: 'bk-cols' }, [
      el('span', { 'data-nowrap': true, text: text }),
      el('span', { class: 'bk-cols-cost', 'data-nowrap': true, text: 'いま＋発表（億円）' }),
    ]);
  }

  function renderSlots(root, v) {
    var b = v.booking;
    root.appendChild(
      el('div', { class: 'screen booking fit' + (b.breaks.length ? ' has-br' : ''), 'data-mode': 'slots' }, [
        // T-710（H-068 (1)(2)）：「必ず」と言わない（降板はある）。声がけの得＝打診なし・値上がりしない（「安い」は引く手あまたの歌手に合わないので書かない。D-081 (3)）
        ui.eventHead(v, '声がけ会議', '打診なしで出る。あとで人気が出ても値上がりしない'),
        recLine(b),
        costHead('曲順の枠（押すと変えられる）'),
        el('div', { class: 'scroll bk-slots', role: 'group', 'aria-label': '声がけの枠' }, b.slots.map(function (x) { return slotRow(v, x); })),
      ].concat(foot(v))),
    );
  }

  // ---- 合計・決めたあとの残り・主ボタン（2つの面に共通） ----
  function foot(v) {
    var b = v.booking;
    var cell = function (label, value, cls) {
      return el('span', { class: 'bk-total ' + cls }, [
        el('span', { class: 'bk-total-label', 'data-nowrap': true, text: label }),
        el('strong', { class: 'bk-total-num', 'data-nowrap': true, text: ui.fmt.money(value) }),
      ]);
    };
    var over = b.leftAfterBreaks < 0;
    return [
      el('p', { class: 'bk-totals' }, [
        cell('いま払う', b.totals.deposit, 'bk-deposit'),
        cell('発表で払う', b.totals.rest, 'bk-rest'),
        cell('両方引いた残り', b.leftAfterBreaks, 'bk-after' + (over ? ' neg' : '')),
      ]),
      // T-714：いまのまま決めると降りる社があれば、ケチ進行のことも同じ箱で言う（箱は1つだけ）
      ui.breakBox(v, b.breaks, b.leftAfterBreaks) || (over ? el('p', { class: 'bk-over', 'data-over': '1' }, ui.phrases('予算を超える。').concat(['決めると、すぐ', el('span', { class: 'phrase', text: 'ケチ進行' }), 'になる'])) : null),
      ui.breakRow('決めて先へ', b.breaks),
    ];
  }

  // ---- 枠を選んだ面（歌手の一覧） ----
  function slotTab(slot) {
    var on = slot.key === sel.slot;
    return el('button', {
      type: 'button',
      class: 'bk-tab' + (on ? ' on' : '') + (slot.singerId ? '' : ' vacant'),
      'data-slot': slot.key,
      'aria-pressed': on ? 'true' : 'false',
      'aria-label': slot.label + (slot.singerId ? '' : '（空き）'),
      onclick: tap(function () { if (sel.slot !== slot.key) openSlot(slot.key); }),
    }, [
      el('span', { class: 'bk-tab-name', 'data-nowrap': true, text: slot.short }),
      el('span', { class: 'bk-tab-state', 'data-nowrap': true, text: slot.singerId ? '✓' : '空き' }),
    ]);
  }

  function nowBox(v, slot) {
    var s = slot.singerId ? findBy(v.singers, 'id', slot.singerId) : null;
    var clear = ui.findAction('clearBooking', 'slot', slot.key);
    return el('section', { class: 'bk-now' }, [
      el('p', { class: 'bk-now-head' }, [
        el('strong', { class: 'bk-now-slot', 'data-nowrap': true, text: slot.label }),
        el('span', { class: 'bk-now-no', 'data-nowrap': true, text: slot.index + '番目' }),
        el('span', { class: 'bk-now-note' }, ui.phrases(slot.note)),
      ]),
      el('div', { class: 'bk-now-row' }, [
        el('div', { class: 'bk-now-who' }, s
          ? [
            el('strong', { class: 'bk-now-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name }),
            el('span', { class: 'bk-now-tag' }, [ui.singerTag(s, { narrow: true, nominee: true }), el('span', { class: 'bk-cost', 'data-nowrap': true, text: costText(slot) })]),
          ]
          : [el('span', { class: 'bk-now-none', text: 'いまは空き。空けたままなら、打診で埋める' })]),
        clear ? el('button', { type: 'button', class: 'ghost bk-clear', 'data-clear-slot': slot.key, text: '空ける', onclick: tap(function () { change(clear, slot.key); }) }) : null,
        el('button', { type: 'button', class: 'ghost bk-back', 'data-back': '1', text: '戻る', onclick: tap(function () { sel.slot = null; ui.show('booking'); }) }),
      ]),
    ]);
  }

  function singerRow(v, slot, row) {
    var s = findBy(v.singers, 'id', row.singerId);
    var action = row.canPick ? ui.findActionWith('pickBooking', { slot: slot.key, singerId: row.singerId }) : null;
    return el('div', { class: 'bk-item' }, [
      el('button', {
        type: 'button',
        class: 'pick bk-row' + (action ? '' : ' off'),
        'data-singer': row.singerId,
        'data-can': action ? '1' : '0',
        disabled: !action,
        onclick: tap(function () { change(action, slot.key); }),
      }, [
        ui.singerFace(s, { size: 'm' }),
        el('span', { class: 'bk-main' }, [
          el('span', { class: 'bk-line' }, [
            el('strong', { class: 'bk-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name }),
            row.canPick ? el('span', { class: 'bk-cost', 'data-cost': '1', 'data-nowrap': true, text: costText(row) }) : null,
          ]),
          el('span', { class: 'bk-tags' }, [
            ui.singerTag(s, { face: false, slot: row.slot, nominee: true }),
            rumor(s),
            row.slot ? null : el('span', { class: 'bk-pop', 'data-nowrap': true, text: '人気' + s.popularity }),
          ]),
          row.canPick ? null : el('span', { class: 'bk-reason', 'data-reason': '1', text: row.reason || '今年は声がけできない' }),
        ]),
      ]),
      ui.singerInfoButton(row.singerId),
    ]);
  }

  // 一覧の組分け（頭の注「一覧の並び」）。[{ key, label, rows }]（空の組は出さない）
  function groupsOf(v, slot) {
    var feature = slot.key === Dopa.config.booking.featureSlot;
    var rec = v.booking.recommended.picks[slot.key];
    var defs = [
      { key: 'rec', label: 'おすすめ', rows: [] },
      { key: 'fit', label: '★テーマに合う（この枠で効き目が大きい）', rows: [] },
      { key: 'free', label: feature ? 'ほかの歌手' : '歌手（人気の高い順）', rows: [] },
      { key: 'placed', label: 'ほかの枠の歌手（押すとこの枠へ移る）', rows: [] },
      { key: 'off', label: '今年は声がけできない', rows: [] },
    ];
    v.booking.rows.forEach(function (row) {
      if (row.singerId === slot.singerId) return;
      var s = findBy(v.singers, 'id', row.singerId);
      var to = !row.canPick ? 'off' : row.singerId === rec ? 'rec' : row.slot ? 'placed' : feature && s.themeFit ? 'fit' : 'free';
      findBy(defs, 'key', to).rows.push(row);
    });
    return defs.filter(function (g) { return g.rows.length > 0; });
  }

  function renderPick(root, v) {
    var b = v.booking;
    var slot = findBy(b.slots, 'key', sel.slot);
    var list = el('div', { class: 'scroll pick-list bk-list', 'aria-label': '顔ぶれ' }, groupsOf(v, slot).map(function (g) {
      return el('section', { class: 'bk-group g-' + g.key, 'data-group': g.key }, [
        el('h3', { class: 'pick-head bk-group-head', text: g.label }),
        el('div', { class: 'pick-group' }, g.rows.map(function (row) { return singerRow(v, slot, row); })),
      ]);
    }));
    root.appendChild(
      el('div', { class: 'screen booking fit' + (b.breaks.length ? ' has-br' : ''), 'data-mode': 'pick', 'data-open-slot': slot.key }, [
        ui.eventHead(v, '声がけ会議'),
        el('div', { class: 'bk-tabs', role: 'group', 'aria-label': '声がけの枠' }, b.slots.map(slotTab)),
        nowBox(v, slot),
        costHead('歌手を押すと決まる'),
        list,
      ].concat(foot(v))),
    );
  }

  function render(root) {
    var v = view();
    if (sel.key !== screenKey(v)) resetSel(); // 年が変わったら選んでいる枠を捨てる
    sel.at = now();
    if (sel.slot) renderPick(root, v);
    else renderSlots(root, v);
    ui.singerInfo.flush(); // 見本 info：くわしく見るシートを開いた形（ui.singerInfo.queue）
  }

  // 画面の中だけの選択（自己テストと、確かめる人が読む）：選んでいる枠、いまの面を出した時刻、面を開き直す
  ui.bookingFace = {
    slot: function () { return sel.slot; },
    shownAt: function () { return sel.at; },
    open: openSlot, // null なら6つの枠の面
  };

  // ---- 見本（決まったシードと決まった操作。UC5） ----

  // 選んでいる枠を全部空ける（clearBooking を actions() にあるだけ出す）
  ui.clearAllBookings = function () {
    for (var a = ui.findAction('clearBooking'); a; a = ui.findAction('clearBooking')) ui.act(a);
    return view().booking.slots.every(function (x) { return !x.singerId; });
  };

  // booking:tight の決まった操作：企画会議はいちばん高い（選べる）司会、スポンサー営業は選ばれている社を外して0社で進む
  function spendPick(state, acts) {
    var v = Dopa.engine.view(state);
    var i;
    if (state.phase === 'plan') {
      var top = null;
      v.plan.hosts.forEach(function (h) { if ((h.canPick || h.picked) && (!top || h.cost > top.cost)) top = h; });
      if (top && !top.picked) for (i = 0; i < acts.length; i++) if (acts[i].type === 'pickHost' && acts[i].host === top.id) return acts[i];
    } else if (state.phase === 'sponsor') {
      var on = v.sponsor.options.filter(function (o) { return o.picked; })[0];
      if (on) for (i = 0; i < acts.length; i++) if (acts[i].type === 'toggleSponsor' && acts[i].sponsor === on.id) return acts[i];
    } else return null;
    for (i = 0; i < acts.length; i++) if (acts[i].type === 'proceed') return acts[i];
    return null;
  }

  // いちばん文字が多い歌手（仲よし・不仲の数 → 紹介と持ち味の一文の字数。同じなら曲順の並びの先）
  function wordiest(v) {
    var best = null;
    v.booking.slots.forEach(function (x) {
      var s = x.singerId ? findBy(v.singers, 'id', x.singerId) : null;
      if (!s) return;
      var score = (s.relations || []).length * 1000 + String(s.blurb || '').length + (s.trait ? String(s.trait.text).length : 0);
      if (!best || score > best.score) best = { score: score, id: s.id };
    });
    return best ? best.id : null;
  }

  ui.defineScreen('booking', {
    render: render,
    leave: function () {
      ui.singerInfo.close();
    },
    // （なし）＝1年目の開いた直後（おすすめの6組が選ばれている）
    open: ui.openAt('booking', 1),
    presets: {
      // 枠を押した面：イベント枠を選び、テーマに合う歌手が上に並ぶ
      pick: ui.presetAt('booking', 1, function () {
        sel.key = screenKey(view());
        sel.slot = Dopa.config.booking.featureSlot;
        return true;
      }),
      // 全部空けた（このまま進んでもよい）
      empty: ui.presetAt('booking', 1, function () {
        var ok = ui.clearAllBookings();
        ui.app.events = [];
        return ok;
      }),
      // 指名の歌手が2組入っている（T-713）：指名のある社の全部と契約した1年目の、開いた直後（枠を求められた指名と、枠は自由の指名）
      nominee: function (seed) {
        ui.newGame(seed);
        return ui.drive(ui.at('booking', 1), ui.signWith(function (o) { return !!o.nominee; })) &&
          view().booking.slots.filter(function (x) { return !!x.nominatedBy; }).length > 1;
      },
      // 降りる社の箱（T-714）：2社の指名を守らず、残りも0を割る（字がいちばん多い形）
      breaks: function (seed) {
        return ui.breakNominees(seed, PRESET_TRIES, function (b) { return b.breaks.length > 1 && b.leftAfterBreaks < 0; });
      },
      // 予算が少なく、声がけで残りが0を割る見込み：seed から順に、spendPick の決まった操作で進めた1年目の声がけ会議で、大トリから前へ
      // 額の大きい歌手を入れ、決めたあとの残り（leftAfterBreaks）が0を割った最初のシード
      tight: function (seed) {
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(ui.at('booking', 1), spendPick)) continue;
          var v0 = view().booking;
          var dear = v0.rows.filter(function (r) { return r.canPick; }).sort(function (a, b) { return b.deposit + b.rest - a.deposit - a.rest; });
          v0.slots.slice().reverse().forEach(function (x, i) {
            var a = dear[i] ? ui.findActionWith('pickBooking', { slot: x.key, singerId: dear[i].singerId }) : null;
            if (a) ui.act(a);
          });
          ui.app.events = [];
          if (view().booking.leftAfterBreaks < 0) return true;
        }
        return false;
      },
      // くわしく見るシートを開いた静止画：開いた直後（既定と同じ）で、枠の6組のうちいちばん文字が多い歌手のシート
      info: ui.presetAt('booking', 1, function () {
        var id = wordiest(view());
        if (!id) return false;
        ui.singerInfo.queue(id);
        return true;
      }),
    },
  });
})();
