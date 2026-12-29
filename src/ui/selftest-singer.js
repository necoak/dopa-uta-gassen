// 歌手の印とくわしく見るシート（src/ui/singer.js。T-604）の自己テスト。検査用の1枚 dist/index.test.html にだけ入る。
// T-604 の完了条件6 の (a)〜(e) と、「i」のボタンが行とぶつからないこと、印の字と地のコントラスト。
// 効く画面は SCREENS（歌手のガチャ・本番）。本番はシートを開かない画面なので、シートの項目は画面の上で部品として開いて見る（T-803）
// 歌手の名前の目印は data-sname（歌手の id。T-605 で足した。data-name は他局などの名前にも付くので数えない）。
// T-605：全画面の確かめ（6U2。年の進行は T-610 から）＝歌手の名前と同じ字の要素には data-sname と印がある
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var view = ui.T.view;
  var findBy = ui.T.findBy;
  var stateText = ui.T.stateText;

  var SCREENS = ['cast', 'show'];
  var CONTRAST_MIN = 4.5; // 印の字と地のコントラストの下限（T-604 の完了条件1）
  // 宿題 H-063 (1)：画面ごと・場所ごとの印の形（full＝顔・ジャンルの印・ランク・珍しさ・特殊能力の札・★企画、narrow＝顔・ジャンルの印・珍しさ。
  // D-119）。印は、並びの先から見て最初に当てはまる場所（closest）の形でなければ不合格。どの場所にも当てはまらない印も不合格
  // （場所を足すときはここにも足す）。シートの中（SHEET_PLACES）はどの画面でも同じ
  var SHEET_PLACES = [
    { sel: '.sg-rel', shape: 'narrow', what: 'シートの仲よし・不仲の相手' },
    { sel: '.sg-head-tags', shape: 'full', what: 'シートの見出し' },
  ];
  var PLACES = {
    cast: [], // 8行は珍しさの札とポジションとの相性を出す（印は出さない。NO_TAG）
    show: [
      { sel: '.sh-next', shape: 'narrow', what: '次の組' },
      { sel: '.sh-now', shape: 'narrow', what: 'いまの組の札' },
      { sel: '.sh-row', shape: 'narrow', what: '出来の一覧の行' },
    ],
  };
  function buttonText(b) {
    return (b.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function visible(n) {
    var r = n.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function wrap(root) {
    return root.querySelector('.sg-sheet-wrap');
  }
  // T-610：年の進行の勢いのある歌手・年表・引退とデビューの知らせは、顔と名前だけ（1行に収める）。印の数を名前と比べるときは、この中の名前を除く
  // （顔の数は、ここも名前と同じ）
  // T-807：抽選の画面（.dr）も顔と名前だけ。印の代わりに珍しさの札・ポジションとの相性・特殊能力を出し、残りはシートで見る
  var NO_TAG = '.y-hot, .feed, .y-news, .dr';
  function namesWithTag(root) {
    return Array.prototype.filter.call(root.querySelectorAll('[data-sname]'), function (n) { return !n.closest(NO_TAG); });
  }
  // 札・スロットの中に印があれば、その文
  function noTagProblem(root) {
    var t = Array.prototype.filter.call(root.querySelectorAll('.stag[data-stag]'), function (n) { return !!n.closest(NO_TAG); })[0];
    return t ? t.getAttribute('data-sid') + ' の札に、ジャンル・ランクの印がある' : null;
  }
  function center(n) {
    var r = n.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  // 印の場所（PLACES の画面の並び → シートの中）。当てはまらなければ null
  function placeOf(screen, tag) {
    var list = SHEET_PLACES.concat(PLACES[screen] || []);
    for (var i = 0; i < list.length; i++) if (tag.closest(list[i].sel)) return list[i];
    return null;
  }

  // 色の字（rgb(…)・rgba(…)）を相対輝度に
  function lum(css) {
    var m = String(css).match(/[\d.]+/g);
    if (!m) return null;
    var c = [0, 1, 2].map(function (i) {
      var v = Number(m[i]) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function contrast(a, b) {
    var x = lum(a);
    var y = lum(b);
    if (x === null || y === null) return 0;
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }

  // 開いたシート w の中身が、view の歌手 s と同じか
  function sheetProblem(w, v, s) {
    if (!w) return 'シートが開かない';
    var k = function (key) { var n = w.querySelector('[data-k="' + key + '"]'); return n ? n.textContent : null; };
    var want = {
      blurb: s.blurb,
      abilityLabel: s.ability ? s.ability.label : 'なし',
      abilityText: s.ability ? s.ability.text : 'R以上の歌手が持っている',
      genre: s.genreLabel,
      tier: s.tierLabel + '（出場 ' + s.appearances + '回）',
      rank: (s.rank || '−') + '（人気のランク）',
      reach: s.reachLabel,
      theme: ui.singerThemeText(v, s),
      fate: s.farewellHint ? 'うわさがある（今年が最後かも）' : null,
    };
    var keys = Object.keys(want);
    for (var i = 0; i < keys.length; i++) if (k(keys[i]) !== want[keys[i]]) return keys[i] + ' が「' + k(keys[i]) + '」（view は「' + want[keys[i]] + '」）';
    var name = w.querySelector('.sg-name');
    if (!name || name.textContent !== s.name) return '名前が違う';
    if (!!w.querySelector('[data-star]') !== !!s.star) return '名物歌手の札が star（' + s.star + '）と違う';
    var stats = ['popularity', 'skill', 'buzz', 'stability'];
    for (var j = 0; j < stats.length; j++) {
      var row = w.querySelector('[data-stat="' + stats[j] + '"]');
      if (!row) return stats[j] + ' の行がない';
      if (row.querySelector('.sg-stat-num').textContent !== String(s[stats[j]])) return stats[j] + ' の数が違う';
      var rk = row.querySelector('.sg-stat-rank');
      if ((rk ? rk.textContent : null) !== (s.ranks ? s.ranks[stats[j]] : null)) return stats[j] + ' のランクが違う';
    }
    var bars = w.querySelectorAll('.sg-reach-col');
    if (bars.length !== s.reach.length) return '届く世代の棒が ' + bars.length + '本（view は ' + s.reach.length + '）';
    var rels = w.querySelectorAll('[data-rel]');
    var vr = s.relations || [];
    if (rels.length !== vr.length) return '仲よし・不仲が ' + rels.length + '行（view は ' + vr.length + '）';
    for (var r = 0; r < rels.length; r++) {
      if (rels[r].getAttribute('data-rel') !== vr[r].singerId) return r + '番目の相手が違う';
      var o = findBy(v.singers, 'id', vr[r].singerId);
      if (o && rels[r].querySelector('.sg-rel-name').textContent !== o.name) return r + '番目の相手の名前が違う';
      if (rels[r].querySelector('.sg-rel-why').textContent !== '（' + vr[r].label + '）') return r + '番目の理由が違う';
    }
    if (!vr.length && k('relNone') !== 'なし') return '仲よし・不仲がないのに「なし」が出ていない';
    return document.documentElement.scrollWidth > window.innerWidth || w.querySelector('.sg-body').scrollWidth > w.querySelector('.sg-body').clientWidth + 1 ? '横にはみ出す' : null;
  }

  SCREENS.forEach(function (screen) {
    // (a) 名前の数＝印の数＝顔の数。印と顔の目印が view と同じ
    ui.registerSelfTest(screen + '：歌手の名前の数と印・顔の数が同じで、印の data-genre・data-rank・data-rarity・data-ability と顔の番号が view と同じ（6U2）', function (ctx) {
      var v = view();
      var names = ctx.root.querySelectorAll('[data-sname]');
      var tags = ctx.root.querySelectorAll('.stag[data-stag]');
      var faces = ctx.root.querySelectorAll('svg.sface[data-sid]');
      if (!names.length) return '歌手の名前がない';
      if (noTagProblem(ctx.root)) return noTagProblem(ctx.root);
      if (tags.length !== namesWithTag(ctx.root).length || faces.length !== names.length) return '名前 ' + names.length + '・印 ' + tags.length + '・顔 ' + faces.length;
      var shapes = {};
      for (var i = 0; i < tags.length; i++) {
        var t = tags[i];
        var s = findBy(v.singers, 'id', t.getAttribute('data-sid'));
        if (!s) return '印の歌手 ' + t.getAttribute('data-sid') + ' が view にない';
        // 宿題 H-063 (1)：その場所で決めた形か
        var place = placeOf(screen, t);
        if (!place) return s.id + ' の印が、形を決めた場所のどれにもない（' + (t.parentElement && t.parentElement.className) + '）';
        var want = place.shape;
        if (t.getAttribute('data-stag') !== want) return place.what + '（' + place.sel + '）の ' + s.id + ' の印が ' + t.getAttribute('data-stag') + '（決めた形は ' + want + '）';
        shapes[place.what] = want;
        var narrow = t.getAttribute('data-stag') === 'narrow';
        if (t.getAttribute('data-genre') !== s.genre) return s.id + ' の data-genre ' + t.getAttribute('data-genre') + '（view は ' + s.genre + '）';
        // 人気のランクは full だけ、珍しさはどちらの形にも（T-810。D-119）
        var rankWant = narrow ? null : s.rank || '';
        if (t.getAttribute('data-rank') !== rankWant) return s.id + ' の data-rank ' + t.getAttribute('data-rank') + '（決めた形は ' + rankWant + '）';
        var g = t.querySelector('.sg-genre');
        if (!g || g.textContent !== s.genreShort) return s.id + ' のジャンルの印の字が ' + (g && g.textContent) + '（view は ' + s.genreShort + '）';
        var r = t.querySelector('.sg-rank');
        if ((r ? r.textContent : null) !== (rankWant || null)) return s.id + ' のランクの字が ' + (r && r.textContent) + '（view は ' + s.rank + '）';
        var tr = t.querySelector('.sg-ability');
        var th = t.querySelector('.sg-theme');
        var bd = t.querySelector('.dr-bd');
        if (t.getAttribute('data-rarity') !== s.rarity || !bd || bd.textContent !== s.rarity) return s.id + ' の珍しさの札が ' + (bd && bd.textContent) + '（view は ' + s.rarity + '）';
        if (narrow) {
          if (tr || th || t.hasAttribute('data-ability')) return s.id + ' の狭い形の印に特殊能力か★企画がある';
        } else {
          if (t.getAttribute('data-ability') !== (s.ability ? s.ability.key : null)) return s.id + ' の data-ability ' + t.getAttribute('data-ability') + '（view は ' + (s.ability && s.ability.key) + '）';
          if ((tr ? tr.textContent : null) !== (s.ability ? s.ability.label : null)) return s.id + ' の特殊能力の札の字が ' + (tr && tr.textContent) + '（view は ' + (s.ability && s.ability.label) + '）';
          if (!!th !== !!s.themeFit || t.hasAttribute('data-themefit') !== !!s.themeFit) return s.id + ' の★企画が themeFit（' + s.themeFit + '）と違う';
        }
      }
      for (var k = 0; k < faces.length; k++) {
        var f = faces[k];
        var fs = findBy(v.singers, 'id', f.getAttribute('data-sid'));
        if (!fs) return '顔の歌手 ' + f.getAttribute('data-sid') + ' が view にない';
        if (f.getAttribute('data-face') !== ui.faceCode(fs.face)) return fs.id + ' の顔の番号 ' + f.getAttribute('data-face') + '（view は ' + ui.faceCode(fs.face) + '）';
        if (f.getAttribute('data-genre') !== fs.genre) return fs.id + ' の顔の色のジャンル ' + f.getAttribute('data-genre');
      }
      // 名前・印・顔の歌手の並び（id の組）が同じ
      var ids = function (list, attr) { return Array.prototype.map.call(list, function (n) { return n.getAttribute(attr); }).sort().join(','); };
      if (ids(namesWithTag(ctx.root), 'data-sname') !== ids(tags, 'data-sid')) return '名前の歌手と印の歌手が違う';
      if (ids(names, 'data-sname') !== ids(faces, 'data-sid')) return '名前の歌手と顔の歌手が違う';
      var where = Object.keys(shapes).map(function (w) { return w + '=' + shapes[w]; }).join('・');
      return { ok: true, detail: '名前・印・顔 ' + names.length + 'ずつ（' + where + '）' };
    }, { screen: screen });

    // (b) シートの中身が view と同じ字
    ui.registerSelfTest(screen + '：くわしく見るシートの中身（特殊能力の効き目の一文を含む）が view と同じ字で、横にはみ出さない（全員）', function (ctx) {
      var v = view();
      var had = wrap(ctx.root); // 開いた見本なら、終わりに開き直す
      try {
        for (var n = 0; n < v.singers.length; n++) {
          var bad = sheetProblem(ui.singerInfo.open(v.singers[n].id), v, v.singers[n]);
          if (bad) return v.singers[n].name + '：' + bad;
        }
      } finally {
        ui.singerInfo.close();
      }
      if (wrap(ctx.root)) return '閉じたのにシートが残る';
      if (had) ui.singerInfo.open(had.getAttribute('data-sheet-wrap'));
      return { ok: true, detail: v.singers.length + '組' };
    }, { screen: screen });

    // (d) シートを開いているあいだ、裏の主ボタンが押せない（押してもエンジンに届かない）
    ui.registerSelfTest(screen + '：シートを開いているあいだ、裏の画面の主ボタンが押せない（6U4）', function (ctx) {
      var had = wrap(ctx.root);
      ui.singerInfo.open(view().singers[0].id);
      var w = wrap(ctx.root);
      var prim = Array.prototype.filter.call(ctx.root.querySelectorAll('[data-primary]'), function (b) { return !w.contains(b); });
      if (!prim.length) return '裏の画面に主ボタンがない';
      var before = stateText();
      for (var i = 0; i < prim.length; i++) {
        var b = prim[i];
        if (!b.closest('[inert]')) return '裏の主ボタンが inert の中にない';
        if (!b.disabled) return '裏の主ボタンが押せる形のまま';
        if (visible(b)) {
          var c = center(b);
          var hit = document.elementFromPoint(c.x, c.y);
          if (!hit || !w.contains(hit)) return '裏の主ボタンの上をシートが覆っていない（' + (hit && hit.className) + '）';
        }
        b.click();
      }
      if (stateText() !== before) return '裏の主ボタンを押したら state が変わった';
      if (!wrap(ctx.root)) return '裏の主ボタンを押したらシートが閉じた';
      var close = w.querySelector('[data-close]');
      if (!close || !close.hasAttribute('data-primary')) return 'シートの「閉じる」がない';
      ui.singerInfo.close();
      if (had) ui.singerInfo.open(had.getAttribute('data-sheet-wrap'));
      return { ok: true, detail: '裏の主ボタン ' + prim.length + '個は押せない（inert・覆い）' };
    }, { screen: screen });

    // (c) 閉じると消え、state が変わっていない（閉じるボタン・シートの外の両方）。見本の形に戻す
    // 宿題 H-062 (1)：開く前に押せた裏の主ボタン（held）は、開いているあいだ disabled と data-sheet-held になり、閉じると押せる形に戻る。
    // 開く前から押せない主ボタン（stay。条件のそろっていない主ボタン）は、閉じても押せないまま（押せる形にしない）
    ui.registerSelfTest(screen + '：シートは1タップで閉じて消え、開け閉めで state が変わらず、裏の押せた主ボタンは開くと押せなくなり閉じると戻る（6U4）', function (ctx) {
      var before = stateText();
      var w = wrap(ctx.root);
      var wasOpen = !!w;
      var id;
      var how = [];
      var outside = function () {
        var ww = wrap(ctx.root);
        return Array.prototype.filter.call(ctx.root.querySelectorAll('[data-primary]'), function (b) { return !ww || !ww.contains(b); });
      };
      var held;
      var stay;
      var heldNow = function () {
        for (var i = 0; i < held.length; i++) {
          if (!held[i].disabled || !held[i].hasAttribute('data-sheet-held')) return 'シートを開いても裏の主ボタン「' + buttonText(held[i]) + '」が押せる形のまま（disabled ' + held[i].disabled + '・data-sheet-held なし）';
        }
        return null;
      };
      var restored = function (when) {
        for (var i = 0; i < held.length; i++) {
          if (!held[i].isConnected) return when + '：裏の主ボタン「' + buttonText(held[i]) + '」が描き直しで消えた';
          if (held[i].disabled || held[i].hasAttribute('data-sheet-held')) return when + '：閉じても裏の主ボタン「' + buttonText(held[i]) + '」が押せないまま';
        }
        for (var j = 0; j < stay.length; j++) if (!stay[j].disabled) return when + '：開く前は押せなかった主ボタン「' + buttonText(stay[j]) + '」が閉じたら押せる形になった';
        return null;
      };
      if (w) {
        id = w.getAttribute('data-sheet-wrap');
        held = outside().filter(function (b) { return b.hasAttribute('data-sheet-held'); });
        stay = outside().filter(function (b) { return b.disabled && !b.hasAttribute('data-sheet-held'); });
        how.push('開いた見本');
      } else {
        id = view().singers[0].id;
        held = outside().filter(function (b) { return !b.disabled; });
        stay = outside().filter(function (b) { return b.disabled; });
        ui.singerInfo.open(id);
        w = wrap(ctx.root);
        if (!w || w.getAttribute('data-sheet-wrap') !== id) return 'シートが開かない';
        if (stateText() !== before) return '開いたら state が変わった';
        how.push('開いた');
      }
      var e0 = heldNow();
      if (e0) return e0;
      // 閉じるボタン
      w.querySelector('[data-close]').click();
      if (wrap(ctx.root)) return '「閉じる」で消えない';
      if (ctx.root.querySelector('[inert]')) return '閉じたあとも inert が残っている';
      if (ctx.root.querySelector('[data-sheet-held]')) return '閉じたあとも主ボタンが押せないまま';
      var e1 = restored('「閉じる」');
      if (e1) return e1;
      how.push('閉じる');
      // シートの外
      ui.singerInfo.open(id);
      var e2 = heldNow();
      if (e2) return '開き直したとき：' + e2;
      var back = ctx.root.querySelector('[data-backdrop]');
      if (!back) return 'シートの外がない';
      back.click();
      if (wrap(ctx.root)) return 'シートの外を押しても消えない';
      var e3 = restored('シートの外');
      if (e3) return e3;
      how.push('シートの外');
      if (stateText() !== before) return '開け閉めで state が変わった';
      // 見本の形に戻す（開いた見本なら開き直す）
      if (wasOpen) ui.singerInfo.open(id);
      return { ok: true, detail: id + '：' + how.join('・') + 'で閉じた。裏の押せた主ボタン ' + held.length + '個は開くと押せず閉じると戻り、押せなかった ' + stay.length + '個は押せないまま' };
    }, { screen: screen });

    // (d2) 回434-1：「閉じる」の二度押しの2回目が、同じ場所にある下の主ボタンに当たって進まない。閉じて ui.notice.tapGuardMs までの指・マウスの
    // タップは、下の画面（.screen）に届かず、そのあとは届く。届いたかは .screen の手前で数えて止める（画面は動かさない）
    ui.registerSelfTest(screen + '：シートをタップで閉じてすぐ（' + ui.notice.tapGuardMs + 'ms まで）のタップは下の画面に届かず（離れた所の「i」は別）、そのあとは届く', function (ctx) {
      var under = ctx.root.querySelector('.screen');
      if (under.getAttribute('data-stage') === 'playing') return { ok: true, detail: '抽選の演出の途中（シートは開かない）' };
      var w = wrap(ctx.root);
      var wasOpen = w ? w.getAttribute('data-sheet-wrap') : null;
      var opener = ctx.root.querySelector('[data-info]');
      var id = wasOpen || (opener ? opener.getAttribute('data-info') : view().singers[0].id);
      var before = stateText();
      var reached = 0;
      var count = function (e) {
        reached++;
        e.stopPropagation();
      };
      var tap = function (node, time, x) {
        var e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x || 0 });
        if (time !== undefined) Object.defineProperty(e, 'timeStamp', { value: time });
        node.dispatchEvent(e);
      };
      var check = function (sel) {
        ui.singerInfo.open(id);
        ui.singerInfo.endGuard();
        tap(wrap(ctx.root).querySelector(sel));
        if (wrap(ctx.root)) return sel + ' のタップで閉じない';
        var at = ui.singerInfo.closedAt();
        if (at === null) return sel + ' で閉じた時刻がない';
        var list = [under, ctx.root.querySelector('[data-primary]'), ctx.root.querySelector('[data-info]')].filter(function (n) { return n && !n.disabled; });
        for (var i = 0; i < list.length; i++) {
          reached = 0;
          tap(list[i], at + 1);
          tap(list[i], at + ui.notice.tapGuardMs - 1);
          if (reached) return sel + ' で閉じてすぐのタップが、下の「' + (buttonText(list[i]).slice(0, 12) || '画面') + '」に届いた';
          tap(list[i], ui.singerInfo.closedAt() + ui.notice.tapGuardMs); // 守りのあいだのタップから数え直す（D-122）
          if (reached !== 1) return sel + ' で閉じて守りが明けても、下の画面に届かない';
        }
        // 離れた所：「i」だけは受け、主ボタンなどは受けない
        for (var k = 0; k < list.length; k++) {
          reached = 0;
          tap(list[k], at + 1, window.innerWidth);
          if (reached !== (list[k].hasAttribute('data-info') ? 1 : 0)) return sel + ' で閉じてすぐ、離れた所の「' + (buttonText(list[k]).slice(0, 12) || '画面') + '」が' + (reached ? '届いた' : '届かない');
        }
        // 閉じてすぐ別の歌手を開いたとき（キーボードなど）も、シートの中のタップは止めない
        ui.singerInfo.open(id);
        tap(wrap(ctx.root).querySelector('[data-close]'), at + 1);
        return wrap(ctx.root) ? '開き直したシートの「閉じる」まで止まった' : null;
      };
      under.addEventListener('click', count, true);
      try {
        var bad = check('[data-close]') || check('[data-backdrop]');
        if (bad) return bad;
      } finally {
        under.removeEventListener('click', count, true);
        ui.singerInfo.close();
        ui.singerInfo.endGuard();
        if (wasOpen) ui.singerInfo.open(wasOpen);
      }
      return stateText() === before ? { ok: true, detail: '「閉じる」・シートの外' } : 'state が変わった';
    }, { screen: screen });

    // 「i」は44px以上で、押す場所が行と重ならない（真ん中を押すと「i」に届く）
    ui.registerSelfTest(screen + '：「i」のボタンは44px以上で、行の選ぶ操作とぶつからない', function (ctx) {
      var w = wrap(ctx.root);
      if (w) return { ok: true, detail: 'シートを開いている（裏の「i」は覆われている）' };
      var btns = ctx.root.querySelectorAll('button.sg-info');
      var min = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tap-min')) || 44;
      var seen = 0;
      for (var i = 0; i < btns.length; i++) {
        var b = btns[i];
        var r = b.getBoundingClientRect();
        if (r.width + 0.5 < min || r.height + 0.5 < min) return '「i」が ' + Math.round(r.width) + '×' + Math.round(r.height);
        if (b.hasAttribute('data-singer') || b.querySelector('[data-singer]')) return '「i」に data-singer がある（一覧の行と数え違える）';
        var c = center(b);
        if (c.y < ui.viewBox().top || c.y > ui.viewBox().bottom) continue;
        var box = b.parentElement.closest('.scroll');
        if (box) {
          var bb = box.getBoundingClientRect();
          if (c.y < bb.top || c.y > bb.bottom) continue;
        }
        var hit = document.elementFromPoint(c.x, c.y);
        if (!hit || hit.closest('button') !== b) return '「i」の真ん中を押すと ' + (hit && hit.className) + ' に届く';
        seen++;
      }
      // 本番（show）はシートを開かない（自動で進む画面。T-605 で印だけにした）
      if (screen === 'show' && ctx.root.querySelector('[data-info]')) return '本番にシートを開くボタンがある';
      return { ok: true, detail: '「i」 ' + btns.length + '個（見えている ' + seen + '個を押して確かめた）' };
    }, { screen: screen });

    // 印の字と地のコントラストが 4.5:1 以上（ジャンルの印・ランク・珍しさ・特殊能力の札・★企画）
    ui.registerSelfTest(screen + '：印の字と地のコントラストが 4.5:1 以上', function (ctx) {
      var chips = ctx.root.querySelectorAll('.stag > span');
      var low = null;
      for (var i = 0; i < chips.length; i++) {
        var cs = getComputedStyle(chips[i]);
        var cr = contrast(cs.color, cs.backgroundColor);
        if (cr < CONTRAST_MIN) return '「' + chips[i].textContent + '」が ' + cr.toFixed(2) + ':1（' + cs.color + ' / ' + cs.backgroundColor + '）';
        if (low === null || cr < low) low = cr;
      }
      return { ok: true, detail: '札 ' + chips.length + '個、いちばん低い ' + (low === null ? '−' : low.toFixed(2)) + ':1' };
    }, { screen: screen });

    // (e) 顔：番号の違う2人の絵は違い、同じ番号なら同じ絵。名物歌手16組はどれも違う。外部の画像を使っていない
    ui.registerSelfTest(screen + '：顔は番号が同じなら同じ絵、違えば違う絵（名物歌手16組はどれも違う）で、外部の画像を使わない', function (ctx) {
      var stars = Dopa.config.singer.stars;
      var seen = {};
      for (var i = 0; i < stars.length; i++) {
        var st = stars[i];
        var a = ui.singerFace({ id: 'x', genre: st.genre, face: st.face });
        var b = ui.singerFace({ id: 'y', genre: st.genre, face: Object.assign({}, st.face) });
        if (a.innerHTML !== b.innerHTML || a.getAttribute('class') !== b.getAttribute('class')) return st.name + '：同じ番号で絵が違う';
        var pic = a.getAttribute('class') + '|' + a.innerHTML;
        if (seen[pic]) return st.name + ' と ' + seen[pic] + ' の顔が同じ絵';
        seen[pic] = st.name;
      }
      // 部品を1つだけ変えると絵が変わる（どの部品も絵に出る）
      var parts = Dopa.config.singer.faceParts;
      var base = { hair: 0, hairColor: 0, eyes: 0, mouth: 0, extra: 0 };
      var pic0 = ui.singerFace({ id: 'z', genre: 'enka', face: base }).innerHTML;
      var keys = Object.keys(parts);
      for (var k = 0; k < keys.length; k++) {
        for (var n = 1; n < parts[keys[k]]; n++) {
          var f = Object.assign({}, base);
          f[keys[k]] = n;
          if (ui.singerFace({ id: 'z', genre: 'enka', face: f }).innerHTML === pic0) return keys[k] + ' の ' + n + ' が 0 と同じ絵';
        }
      }
      var faces = ctx.root.querySelectorAll('svg.sface');
      for (var j = 0; j < faces.length; j++) {
        if (faces[j].querySelector('image, use, foreignObject, [href]')) return '顔に外部の画像・参照がある';
        var kids = faces[j].children;
        for (var c = 0; c < kids.length; c++) if (kids[c].tagName.toLowerCase() !== 'rect') return '顔に rect でないもの（' + kids[c].tagName + '）';
      }
      return { ok: true, detail: '名物歌手 ' + stars.length + '組の顔はどれも違う・画面の顔 ' + faces.length + '個は rect だけ' };
    }, { screen: screen });
  });

  // T-605 の完了条件3（6U2。全画面の確かめ）：歌手の名前と同じ字だけの要素（いちばん内側）には data-sname（その歌手の id）が付き、
  // 名前・印・顔の歌手の組が同じ。エンジンが作る文の中の名前（年表の行など）には印を付けない（宿題 H-062 (2)）ので、
  // 名前だけの要素を見る。
  // 例外は1つだけ（inSentence）：年表の行（T-737）：文の折る場所の箱（.phrase）が、文の中の名前だけになることがある。文が view.feed の
  // 行の一部で、名前より長いときだけ外す
  function inSentence(n, text) {
    if (n.className !== 'phrase' || !n.closest('.feed-line')) return false;
    var line = n.parentElement.textContent;
    return line !== text && view().feed.some(function (f) { return f.text.indexOf(line) >= 0; });
  }
  ui.registerSelfTest('全画面：歌手の名前を出すところに印（顔・ジャンルの印・珍しさ）があり、名前と印・顔の数が同じ（6U2）', function (ctx) {
    if (!ctx.root) return { ok: true, detail: '画面がない（見ない）' };
    var state = ui.app.state;
    if (!state) return { ok: true, detail: 'state がない（歌手の名前は出ない）' };
    var v = view();
    var byName = {};
    (v.singers || []).forEach(function (s) { byName[s.name] = s.id; });
    var all = ctx.root.querySelectorAll('*');
    var bare = [];
    var seen = 0;
    for (var i = 0; i < all.length; i++) {
      var n = all[i];
      var text = (n.textContent || '').trim();
      if (!Object.prototype.hasOwnProperty.call(byName, text)) continue;
      // いちばん内側（子に同じ字の要素がない）だけを見る
      var inner = true;
      for (var c = 0; c < n.children.length; c++) if ((n.children[c].textContent || '').trim() === text) inner = false;
      if (!inner || inSentence(n, text)) continue;
      seen++;
      if (n.getAttribute('data-sname') !== byName[text]) bare.push('「' + text + '」（' + n.tagName.toLowerCase() + '.' + String(n.className).split(' ').join('.') + '）');
    }
    if (bare.length) return '名前に data-sname がない：' + bare.slice(0, 4).join('・') + (bare.length > 4 ? ' ほか' + (bare.length - 4) : '');
    var ids = function (sel, attr) { return Array.prototype.map.call(ctx.root.querySelectorAll(sel), function (x) { return x.getAttribute(attr); }).sort().join(','); };
    var names = ids('[data-sname]', 'data-sname');
    var tags = ids('.stag[data-stag]', 'data-sid');
    var faces = ids('svg.sface[data-sid]', 'data-sid');
    var named = namesWithTag(ctx.root).map(function (x) { return x.getAttribute('data-sname'); }).sort().join(',');
    if (named !== tags) return '名前の歌手と印の歌手が違う（名前 ' + (names ? names.split(',').length : 0) + '・印 ' + (tags ? tags.split(',').length : 0) + '）';
    if (names !== faces) return '名前の歌手と顔の歌手が違う（名前 ' + (names ? names.split(',').length : 0) + '・顔 ' + (faces ? faces.split(',').length : 0) + '）';
    return { ok: true, detail: '名前 ' + (names ? names.split(',').length : 0) + '（名前だけの要素 ' + seen + '）・印と顔も同じ歌手' };
  });
})();
