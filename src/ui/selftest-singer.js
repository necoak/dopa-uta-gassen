// 歌手の印とくわしく見るシート（src/ui/singer.js。T-604）の自己テスト。検査用の1枚 dist/index.test.html にだけ入る。
// T-604 の完了条件6 の (a)〜(e) と、「i」のボタンが行とぶつからないこと、印の字と地のコントラスト。
// 効く画面は SCREENS（T-604 は打診だけ。T-605 で announce・order・show・trouble を足した）。
// 歌手の名前の目印は data-sname（歌手の id。T-605 で足した。data-name は他局・スポンサーなどの名前にも付くので数えない）。
// T-605：全画面の確かめ（6U2。年の進行 year は勢いのある歌手を T-610 で足すので除く）＝歌手の名前と同じ字の要素には data-sname と印がある
// T-605 の直し（回317-1）：発表の組の行・曲順の行の形は高さで決まる（PLACES の 'byHeight'）。高さ560以上では8組が送らずに全部見える（ALL_ROWS）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  var SCREENS = ['sponsor', 'booking', 'offer', 'announce', 'order', 'show', 'trouble'];
  var CONTRAST_MIN = 4.5; // 印の字と地のコントラストの下限（T-604 の完了条件1）
  // 宿題 H-063 (1)：画面ごと・場所ごとの印の形（full＝顔・ジャンルの印・ランク・持ち味の札・★テーマ、narrow＝顔・ジャンルの印・ランク。
  // 企画書15.2a）。印は、並びの先から見て最初に当てはまる場所（closest）の形でなければ不合格。どの場所にも当てはまらない印も不合格
  // （場所を足すときはここにも足す）。シートの中（SHEET_PLACES）はどの画面でも同じ
  var SHEET_PLACES = [
    { sel: '.sg-rel', shape: 'narrow', what: 'シートの仲よし・不仲の相手' },
    { sel: '.sg-head-tags', shape: 'full', what: 'シートの見出し' },
  ];
  var BIND_BAR = { sel: '.bd-bar', shape: 'narrow', what: 'スポンサーとの約束の指名の歌手' }; // T-713（問われなくなった指名）
  var PLACES = {
    sponsor: [
      { sel: '.sp-item', shape: 'narrow', what: '指名の歌手' },
    ],
    booking: [
      { sel: '.bk-info', shape: 'narrow', what: '最後に押した歌手の1行' },
    ],
    offer: [
      BIND_BAR,
      { sel: '.of-bk', shape: 'narrow', what: '声がけ済みの歌手' },
      { sel: '.of-last', shape: 'narrow', what: '直前の返事' },
      { sel: '.of-row', shape: 'full', what: '一覧の行' },
      { sel: '.of-who-head', shape: 'full', what: '詳細の名前の欄' },
      { sel: '.of-spin-tag', shape: 'full', what: '返事のリールの歌手' },
    ],
    announce: [
      { sel: '.an-hint', shape: 'narrow', what: '選んだ歌手の案内' },
      { sel: '.an-row', shape: 'byHeight', what: '組の行' },
    ],
    order: [
      { sel: '.od-row', shape: 'byHeight', what: '曲順の行' },
    ],
    show: [
      { sel: '.sh-next', shape: 'narrow', what: '次の組' },
      { sel: '.sh-now', shape: 'narrow', what: 'いまの組の札' },
      { sel: '.sh-row', shape: 'narrow', what: '出来の一覧の行' },
    ],
    trouble: [
      { sel: '.tb-card', shape: 'full', what: '降板した歌手' },
      { sel: '.tb-cand', shape: 'full', what: '代役の候補' },
    ],
  };
  // shape 'byHeight'（T-605 の直し。回317-1）：高さで形が変わる場所（発表の組の行・曲順の行）。高さが ui.LIST_FULL_MIN_H 未満なら narrow、
  // 以上なら full。切り替えの高さは SHORT_H より大きく TALL_H 以下でなければ不合格（PO の直し：360×560 は狭い形で8組を全部見せ、
  // 390×844 などの高さのある画面は full のまま）
  var SHORT_H = 560; // 狭い形でなければならない高さ（これ以下）
  var TALL_H = 844; // full でなければならない高さ（これ以上）
  // 8組を送らずに全部見せる一覧の箱（T-605 の完了条件5・6U3。PO の直し）。高さ SHORT_H 以上で、行（[data-singer]）が全部、箱の中にも
  // 表示領域の中にも入っていなければ不合格
  var ALL_ROWS = { announce: '.an-teams', order: '.od-list' };
  // 一覧の行ごとに「i」が1つある箱（行は [data-singer]。「i」は data-singer を持たない）
  var INFO_LISTS = ['.of-list', '.an-teams', '.tb-list'];
  // 名前の目印を見ない画面（全画面の確かめ。年の進行は T-610 で足す）
  var NAME_SKIP = ['year'];

  function view() {
    return Dopa.engine.view(ui.app.state);
  }
  function buttonText(b) {
    return (b.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function findBy(list, key, id) {
    for (var i = 0; i < (list || []).length; i++) if (list[i][key] === id) return list[i];
    return null;
  }
  function stateText() {
    return JSON.stringify(ui.app.state);
  }
  function visible(n) {
    var r = n.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function wrap(root) {
    return root.querySelector('.sg-sheet-wrap');
  }
  // T-710（D-078 (3)）：顔と枠の札だけの所（名前と印がない）。低い画面の打診の声がけ済みの1段だけ。名前は読み上げの字に入れる。
  // 顔の数を名前と比べるときは除き、代わりにここで、置き場所・顔の番号・読み上げの字を確かめる
  var FACE_ONLY = { offer: '.of-bks > .of-bkc' };
  function facesWithName(root) {
    return Array.prototype.filter.call(root.querySelectorAll('svg.sface'), function (f) { return !f.closest('[data-face-only]'); });
  }
  function faceOnlyProblem(root, screen, v) {
    var boxes = root.querySelectorAll('[data-face-only]');
    for (var i = 0; i < boxes.length; i++) {
      var id = boxes[i].getAttribute('data-face-only');
      if (!FACE_ONLY[screen] || !boxes[i].matches(FACE_ONLY[screen])) return id + ' が顔だけなのは、決めた所でない（' + boxes[i].className + '）';
      if (shapeByHeight().shape !== 'narrow') return '高さ ' + window.innerHeight + ' なのに、顔だけの札がある';
      var s = findBy(v.singers, 'id', id);
      var f = boxes[i].querySelectorAll('svg.sface');
      if (!s || f.length !== 1 || f[0].getAttribute('data-sid') !== id || f[0].getAttribute('data-face') !== ui.faceCode(s.face)) return id + ' の顔が view と違う';
      var b = boxes[i].querySelector('button[data-info="' + id + '"]');
      if (!b || String(b.getAttribute('aria-label')).indexOf(s.name) !== 0) return id + ' の読み上げの字に名前がない';
    }
    return null;
  }
  // T-718（企画書16.8）：出演交渉の札とスロットには、顔と名前だけを出す（ジャンル・ランク・持ち味はシートで見る）。印の数を名前と比べるときは、
  // この中の名前を除く（顔の数は、ここも名前と同じ）
  var NO_TAG = '.sc, .bk-play';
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
  // 高さで形が変わる場所の、いまの高さでの形（切り替えの高さがおかしければ、その文を返す）
  function shapeByHeight() {
    var min = Number(ui.LIST_FULL_MIN_H);
    if (!(min > SHORT_H && min <= TALL_H)) return { error: '切り替えの高さ ui.LIST_FULL_MIN_H が ' + ui.LIST_FULL_MIN_H + '（' + SHORT_H + ' より大きく ' + TALL_H + ' 以下でない）' };
    // T-712：幅320 は高さによらず狭い形（切り替えの幅は 320 より大きく 360 以下）
    var minW = Number(ui.LIST_FULL_MIN_W);
    if (!(minW > 320 && minW <= 360)) return { error: '切り替えの幅 ui.LIST_FULL_MIN_W が ' + ui.LIST_FULL_MIN_W };
    return { shape: window.innerHeight < min || window.innerWidth < minW ? 'narrow' : 'full' };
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

  SCREENS.forEach(function (screen) {
    // (a) 名前の数＝印の数＝顔の数。印と顔の目印が view と同じ
    ui.registerSelfTest(screen + '：歌手の名前の数と印・顔の数が同じで、印の data-genre・data-rank・data-trait と顔の番号が view と同じ（6U2）', function (ctx) {
      var v = view();
      var names = ctx.root.querySelectorAll('[data-sname]');
      var tags = ctx.root.querySelectorAll('.stag[data-stag]');
      var faces = facesWithName(ctx.root);
      var only = faceOnlyProblem(ctx.root, screen, v);
      if (only) return only;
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
        if (want === 'byHeight') {
          var bh = shapeByHeight();
          if (bh.error) return bh.error;
          want = bh.shape;
        }
        if (t.getAttribute('data-stag') !== want) return place.what + '（' + place.sel + '）の ' + s.id + ' の印が ' + t.getAttribute('data-stag') + '（決めた形は ' + want + (place.shape === 'byHeight' ? '。高さ ' + window.innerHeight : '') + '）';
        shapes[place.what] = want + (place.shape === 'byHeight' ? '（高さ ' + window.innerHeight + '）' : '');
        var narrow = t.getAttribute('data-stag') === 'narrow';
        if (t.getAttribute('data-genre') !== s.genre) return s.id + ' の data-genre ' + t.getAttribute('data-genre') + '（view は ' + s.genre + '）';
        if (t.getAttribute('data-rank') !== (s.rank || '')) return s.id + ' の data-rank ' + t.getAttribute('data-rank') + '（view は ' + s.rank + '）';
        var g = t.querySelector('.sg-genre');
        if (!g || g.textContent !== s.genreShort) return s.id + ' のジャンルの印の字が ' + (g && g.textContent) + '（view は ' + s.genreShort + '）';
        var r = t.querySelector('.sg-rank');
        if ((r ? r.textContent : null) !== (s.rank || null)) return s.id + ' のランクの字が ' + (r && r.textContent) + '（view は ' + s.rank + '）';
        var tr = t.querySelector('.sg-trait');
        var th = t.querySelector('.sg-theme');
        if (narrow) {
          if (tr || th || t.hasAttribute('data-trait')) return s.id + ' の狭い形の印に持ち味か★テーマがある';
        } else {
          if (t.getAttribute('data-trait') !== (s.trait ? s.trait.key : null)) return s.id + ' の data-trait ' + t.getAttribute('data-trait') + '（view は ' + (s.trait && s.trait.key) + '）';
          if ((tr ? tr.textContent : null) !== (s.trait ? s.trait.short : null)) return s.id + ' の持ち味の札の字が ' + (tr && tr.textContent) + '（view は ' + (s.trait && s.trait.short) + '）';
          if (!!th !== !!s.themeFit || t.hasAttribute('data-themefit') !== !!s.themeFit) return s.id + ' の★テーマが themeFit（' + s.themeFit + '）と違う';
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
    ui.registerSelfTest(screen + '：くわしく見るシートの中身（持ち味の効き目の一文を含む）が view と同じ字', function (ctx) {
      var w = wrap(ctx.root);
      if (!w) return { ok: true, detail: 'シートは開いていない' };
      var id = w.getAttribute('data-sheet-wrap');
      var v = view();
      var s = findBy(v.singers, 'id', id);
      if (!s) return id + ' が view にない';
      var k = function (key) { var n = w.querySelector('[data-k="' + key + '"]'); return n ? n.textContent : null; };
      var want = {
        blurb: s.blurb,
        traitLabel: s.trait ? s.trait.label : null,
        traitText: s.trait ? s.trait.text : null,
        genre: s.genreLabel,
        tier: s.tierLabel + '（出場 ' + s.appearances + '回）',
        rank: (s.rank || '−') + '（人気のランク）',
        reach: s.reachLabel,
        fee: ui.fmt.money(s.fee),
        theme: ui.singerThemeText(v, s),
        surged: s.surged ? '本番に出ると視聴率が上がる。トリ・大トリなら大きく上がる' : null, // T-710
        // T-712：引退・活動自粛の行は1つだけ。活動自粛は、手当てを決めるまで残る lastStage より先
        fate: s.suspended ? '週刊誌の報道を受けて休んでいる。今年は出られない'
          : s.lastStage ? '今年で引退。この番組がラストステージ（視聴率が大きく上がる）'
            : s.retireAway ? '今年で引退。最後の舞台はほかの場に決まった'
              : s.retiring ? '今年で引退。最後の舞台は未定'
                : s.farewellHint ? 'うわさがある（今年が最後かも）' : null,
        hit: s.hit ? Dopa.config.booking.tiers.filter(function (x) { return x.key === s.hit.tier; })[0].label + 'で当たり。本番で、歌っている時間の視聴率が +' + s.hit.boost : null, // T-718
        nominee: null, // T-713：指名の行（スポンサー営業のあいだは契約の前なので sponsor.options から）
        booked: null, // T-709：声がけの行（会議の途中は額、約束したあとは枠の名前、どちらでもなければ行がない）
      };
      var quote = v.booking ? v.booking.rows.map(function (r) { return findBy(r.cards, 'singerId', s.id); }).filter(Boolean)[0] : null;
      var slotOfS = findBy(Dopa.config.booking.slots, 'key', s.booked);
      if (quote) want.booked = 'いま ' + ui.fmt.money(quote.deposit) + '＋発表 ' + ui.fmt.money(quote.rest);
      else if (slotOfS) want.booked = slotOfS.label + 'の約束済み';
      var deal = v.sponsor ? null : v.policy.binds.filter(function (b) { return b.key === 'nominate' && b.singerId === s.id; })[0];
      if (v.sponsor) want.nominee = k('nominee');
      else if (deal) want.nominee = findBy(Dopa.config.sponsor.options, 'id', deal.sponsorId).name + '：' + (deal.off ? deal.offText : deal.slot ? findBy(Dopa.config.booking.slots, 'key', deal.slot).label + 'に声がけする約束' : '声がけする約束（枠は自由）');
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
      return { ok: true, detail: s.name + '・持ち味 ' + (s.trait ? s.trait.label : 'なし') + '・相性 ' + vr.length + '行' };
    }, { screen: screen });

    // (d) シートを開いているあいだ、裏の主ボタンが押せない（押してもエンジンに届かない）
    ui.registerSelfTest(screen + '：シートを開いているあいだ、裏の画面の主ボタンが押せない（6U4）', function (ctx) {
      var w = wrap(ctx.root);
      if (!w) return { ok: true, detail: 'シートは開いていない' };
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
      return { ok: true, detail: '裏の主ボタン ' + prim.length + '個は押せない（inert・覆い）' };
    }, { screen: screen });

    // (c) 閉じると消え、state が変わっていない（閉じるボタン・シートの外の両方）。見本の形に戻す
    // 宿題 H-062 (1)：開く前に押せた裏の主ボタン（held）は、開いているあいだ disabled と data-sheet-held になり、閉じると押せる形に戻る。
    // 開く前から押せない主ボタン（stay。例：offer:info の「決めて先へ」）は、閉じても押せないまま（押せる形にしない）
    ui.registerSelfTest(screen + '：シートは1タップで閉じて消え、開け閉めで state が変わらず、裏の押せた主ボタンは開くと押せなくなり閉じると戻る（6U4）', function (ctx) {
      var before = stateText();
      var w = wrap(ctx.root);
      var wasOpen = !!w;
      var asked = ui.releaseAsk ? ui.releaseAsk.id() : null; // T-710：取り消しの確かめの途中（見本 offer:release）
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
        var opener = Array.prototype.filter.call(ctx.root.querySelectorAll('[data-info]'), function (n) { return visible(n) && !n.closest('.armed'); })[0]; // 取り消しの確かめの途中の升は、押すとやめるだけ（T-710）
        if (!opener) return { ok: true, detail: '「i」も開いたシートもない' };
        id = opener.getAttribute('data-info');
        held = outside().filter(function (b) { return !b.disabled; });
        stay = outside().filter(function (b) { return b.disabled; });
        opener.click();
        w = wrap(ctx.root);
        if (!w || w.getAttribute('data-sheet-wrap') !== id) return '「i」を押してもシートが開かない';
        if (stateText() !== before) return '開いたら state が変わった';
        how.push('「i」で開いた');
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
      if (asked) ui.releaseAsk.open(asked);
      else if (wasOpen) ui.singerInfo.open(id);
      return { ok: true, detail: id + '：' + how.join('・') + 'で閉じた。裏の押せた主ボタン ' + held.length + '個は開くと押せず閉じると戻り、押せなかった ' + stay.length + '個は押せないまま' };
    }, { screen: screen });

    // (d2) 回434-1：「閉じる」の二度押しの2回目が、同じ場所にある下の主ボタンに当たって進まない。閉じて ui.notice.tapGuardMs までの指・マウスの
    // タップは、下の画面（.screen）に届かず、そのあとは届く。届いたかは .screen の手前で数えて止める（画面は動かさない）
    ui.registerSelfTest(screen + '：シートをタップで閉じてすぐ（' + ui.notice.tapGuardMs + 'ms まで）のタップは下の画面に届かず（離れた所の「i」は別）、そのあとは届く', function (ctx) {
      var under = ctx.root.querySelector('.screen');
      var w = wrap(ctx.root);
      var wasOpen = w ? w.getAttribute('data-sheet-wrap') : null;
      var asked = ui.releaseAsk ? ui.releaseAsk.id() : null;
      var orderAsked = screen === 'order' && ui.orderAsk.on();
      var opener = ctx.root.querySelector('[data-info]');
      var id = wasOpen || (opener ? opener.getAttribute('data-info') : null);
      if (!id) return { ok: true, detail: '「i」も開いたシートもない' };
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
          tap(list[i], at + ui.notice.tapGuardMs);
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
        if (asked) ui.releaseAsk.open(asked);
        else if (wasOpen) ui.singerInfo.open(wasOpen);
        if (orderAsked && !ui.orderAsk.on()) ui.orderAsk.open();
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
        if (c.y < 0 || c.y > window.innerHeight) continue;
        var box = b.parentElement.closest('.scroll');
        if (box) {
          var bb = box.getBoundingClientRect();
          if (c.y < bb.top || c.y > bb.bottom) continue;
        }
        var hit = document.elementFromPoint(c.x, c.y);
        if (!hit || hit.closest('button') !== b) return '「i」の真ん中を押すと ' + (hit && hit.className) + ' に届く';
        seen++;
      }
      // 一覧の行ごとに「i」が1つ（箱ごとに数える）
      var listed = 0;
      for (var l = 0; l < INFO_LISTS.length; l++) {
        var box2 = ctx.root.querySelector(INFO_LISTS[l]);
        if (!box2) continue;
        var rows = box2.querySelectorAll('[data-singer]');
        var infos = box2.querySelectorAll('button.sg-info');
        if (infos.length !== rows.length) return INFO_LISTS[l] + ' の行 ' + rows.length + '・「i」 ' + infos.length;
        listed += infos.length;
      }
      // 本番（show）はシートを開かない（自動で進む画面。T-605 で印だけにした）
      if (screen === 'show' && ctx.root.querySelector('[data-info]')) return '本番にシートを開くボタンがある';
      return { ok: true, detail: '「i」 ' + btns.length + '個（一覧の行の ' + listed + '個を含む。見えている ' + seen + '個を押して確かめた）' };
    }, { screen: screen });

    // 印の字と地のコントラストが 4.5:1 以上（ジャンルの印・ランク・持ち味の札・★テーマ）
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

  // T-605 の完了条件5（6U3）と PO の直し（回317-1）：発表の組の行・曲順の行は、高さ SHORT_H 以上なら、箱を送らずに全部見える
  // （行が全部、一覧の箱の見える部分の中にも、表示領域の中にもある）。行の印の形は (a) が高さで見る
  Object.keys(ALL_ROWS).forEach(function (screen) {
    ui.registerSelfTest(screen + '：高さ' + SHORT_H + '以上では、一覧の行（8組。降板のあとは7組）が箱を送らずに全部見える（T-605 の完了条件5・6U3）', function (ctx) {
      var box = ctx.root.querySelector(ALL_ROWS[screen]);
      if (!box) return '一覧の箱 ' + ALL_ROWS[screen] + ' がない';
      var rows = box.querySelectorAll('[data-singer]');
      if (!rows.length) return '一覧の箱に行がない';
      var shape = (box.querySelector('.stag[data-stag]') || { getAttribute: function () { return '−'; } }).getAttribute('data-stag');
      if (window.innerHeight < SHORT_H) return { ok: true, detail: '高さ ' + window.innerHeight + ' は約束の外（' + rows.length + '行・形 ' + shape + '）' };
      if (box.scrollHeight > box.clientHeight + 1) return '箱を送らないと見えない行がある（中身 ' + box.scrollHeight + 'px・箱 ' + box.clientHeight + 'px・' + rows.length + '行・形 ' + shape + '）';
      var b = box.getBoundingClientRect();
      var top = b.top + box.clientTop;
      var bottom = top + box.clientHeight;
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i].getBoundingClientRect();
        var id = rows[i].getAttribute('data-singer');
        if (r.height <= 0) return id + ' の行が見えない（高さ 0）';
        if (r.top < top - 1 || r.bottom > bottom + 1) return id + ' の行が箱の見える部分の外（行 ' + Math.round(r.top) + '〜' + Math.round(r.bottom) + '・箱 ' + Math.round(top) + '〜' + Math.round(bottom) + '）';
        if (r.top < -1 || r.bottom > window.innerHeight + 1) return id + ' の行が表示領域の外（' + Math.round(r.top) + '〜' + Math.round(r.bottom) + '）';
      }
      return { ok: true, detail: rows.length + '行が全部見える（形 ' + shape + '・高さ ' + window.innerHeight + '・箱 ' + box.clientHeight + 'px・中身 ' + box.scrollHeight + 'px）' };
    }, { screen: screen });
  });

  // T-709（7U1）：打診・発表・曲順・本番の一覧の行で、声がけした歌手（view の singer.booked）に枠の札が1つあり、字が config の short と同じ。
  // 声がけしていない歌手の行には札がない。幅 BADGE_MIN_W より狭い本番の一覧だけは、トリ・大トリの札のほかは見せなくてよい（名前を優先）
  var BADGE_MIN_W = 340;
  var BADGE_ROWS = { offer: '.of-list', announce: '.an-teams', order: '.od-list', show: '.sh-list' };
  Object.keys(BADGE_ROWS).forEach(function (screen) {
    ui.registerSelfTest(screen + '：声がけした歌手の行にだけ枠の札があり、字が枠の名前（7U1）', function (ctx) {
      var box = ctx.root.querySelector(BADGE_ROWS[screen]);
      if (!box) return { ok: true, detail: '一覧が出ていない面' };
      var v = view();
      var rows = box.querySelectorAll('[data-singer]');
      var n = 0;
      for (var i = 0; i < rows.length; i++) {
        var s = findBy(v.singers, 'id', rows[i].getAttribute('data-singer'));
        if (!s) return rows[i].getAttribute('data-singer') + ' が view にない';
        var badges = rows[i].querySelectorAll('[data-booked]');
        if (badges.length !== (s.booked ? 1 : 0)) return s.id + ' の枠の札が ' + badges.length + '個（view の booked は ' + s.booked + '）';
        if (!s.booked) continue;
        var slot = findBy(Dopa.config.booking.slots, 'key', s.booked);
        if (badges[0].getAttribute('data-booked') !== s.booked || badges[0].textContent !== slot.short) return s.id + ' の枠の札が「' + badges[0].textContent + '」（' + slot.short + ' のはず）';
        if (!visible(badges[0]) && !(screen === 'show' && window.innerWidth < BADGE_MIN_W)) return s.id + ' の枠の札が見えない';
        n++;
      }
      return { ok: true, detail: '枠の札 ' + n + '個・行 ' + rows.length };
    }, { screen: screen });
  });

  // T-605 の完了条件3（6U2。全画面の確かめ）：歌手の名前と同じ字だけの要素（いちばん内側）には data-sname（その歌手の id）が付き、
  // 名前・印・顔の歌手の組が同じ。エンジンが作る文の中の名前（理由の行・ケチ進行の文など）には印を付けない（宿題 H-062 (2)）ので、
  // 名前だけの要素を見る。年の進行（year）は勢いのある歌手を T-610 で足すので除く。
  // 例外は1つだけ（inSentence）：本番の番組の札は、折る場所を決めるために文の中の名前を1つずつ箱（.sh-ex-name）に入れるので、最後の名前
  // （うしろに「・」がない）の箱が名前だけの要素になる。箱の入った札の字の全部が、エンジンの作った文（show.extras）と同じで、名前より長いときだけ外す
  function inSentence(n, text) {
    var chip = n.className === 'sh-ex-name' && n.parentElement;
    if (!chip || !chip.parentElement || !chip.parentElement.classList.contains('sh-extras')) return false;
    return chip.textContent !== text && ui.showRun.shown().extras.indexOf(chip.textContent) >= 0;
  }
  ui.registerSelfTest('全画面：歌手の名前を出すところに印（顔・ジャンルの印・ランク）があり、名前と印・顔の数が同じ（6U2）', function (ctx) {
    if (!ctx.root || NAME_SKIP.indexOf(ctx.screen) >= 0) return { ok: true, detail: (ctx.screen || '−') + ' は見ない（年の進行は T-610 で足す）' };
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
    var faces = facesWithName(ctx.root).map(function (x) { return x.getAttribute('data-sid'); }).sort().join(',');
    var only = faceOnlyProblem(ctx.root, ctx.screen, v);
    if (only) return only;
    var named = namesWithTag(ctx.root).map(function (x) { return x.getAttribute('data-sname'); }).sort().join(',');
    if (named !== tags) return '名前の歌手と印の歌手が違う（名前 ' + (names ? names.split(',').length : 0) + '・印 ' + (tags ? tags.split(',').length : 0) + '）';
    if (names !== faces) return '名前の歌手と顔の歌手が違う（名前 ' + (names ? names.split(',').length : 0) + '・顔 ' + (faces ? faces.split(',').length : 0) + '）';
    return { ok: true, detail: '名前 ' + (names ? names.split(',').length : 0) + '（名前だけの要素 ' + seen + '）・印と顔も同じ歌手' };
  });
})();
