// 画面 year の自己テスト（T-203。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
// T-607：年をまたいだ知らせの項目と、知らせだけの画面（ui.notice。本番の全員のあと）の全画面の項目（いちばん下）。
// ui.bottomButtons は src/ui/selftest-title.js にある（order.json でこのファイルより前）。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var view = ui.T.view;
  var shown = ui.T.shown;

  // node を、時刻 at（performance.now の値）に指で押したことにする（click のイベントの timeStamp を決めて届ける。時刻を待たない＝FX6）。
  // detail は押した回数（指とマウスは 1 から。キーボードの Enter・Space と式の click() は 0）
  function tapAt(node, at, detail) {
    var e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: detail === undefined ? 1 : detail });
    Object.defineProperty(e, 'timeStamp', { value: at });
    node.dispatchEvent(e);
  }

  ui.registerSelfTest('年の進行：主ボタンがいちばん下にある', function (ctx) {
    var low = ui.bottomButtons(ctx.root);
    if (!low.length) return 'ボタンがない';
    var primary = low.filter(function (b) { return b.hasAttribute('data-primary'); });
    return primary.length === 1 || 'いちばん下の行に主ボタンがない（' + low.length + '個）';
  }, { screen: 'year' });

  // ---- T-610：年表（主な話だけ）・今年の方針・勢いのある歌手・今日の予定 ----
  function major() {
    return view().feed.filter(function (f) { return f.major; });
  }
  // かっこの中を省いた文（かっこの中のかっこも）
  function bare(text) {
    for (var next = text.replace(/（[^（）]*）/g, ''); next !== text; next = text.replace(/（[^（）]*）/g, '')) text = next;
    return text;
  }
  // 短い行が「…」で切れているか
  function clipped(row) {
    var n = row.querySelector('.feed-short');
    if (!n.offsetHeight) return false;
    // 下に切れる・折れた行の頭が左に切れる
    return n.scrollHeight > n.clientHeight + 1 || Array.prototype.some.call(n.querySelectorAll('.phrase'), function (p) { return p.getBoundingClientRect().left < n.getBoundingClientRect().left - 0.5; });
  }
  function rowsOf(ctx) {
    return ctx.root.querySelectorAll('.feed [data-kind]');
  }
  ui.registerSelfTest('年の進行：年表に流れるのは view.feed の major の行だけで、数・並び・全文が同じ。月の見出しの「ほか○件」が minorCount と同じ（0なら出ない）', function (ctx) {
    var want = major();
    var rows = rowsOf(ctx);
    if (rows.length !== want.length) return '年表が ' + rows.length + ' 行（major は ' + want.length + ' 行）';
    for (var i = 0; i < want.length; i++) {
      var f = want[i];
      var n = rows[i];
      if (n.getAttribute('data-kind') !== f.kind) return (i + 1) + '行目の種類が違う';
      if (f.kind === 'month') {
        var m = n.querySelector('.feed-minor');
        if (n.querySelector('.feed-month-name').textContent !== f.text) return '月の見出しが「' + n.textContent + '」';
        if (f.minorCount ? !m || m.textContent !== 'ほか' + f.minorCount + '件' : !!m) return f.text + ' の「ほか○件」が ' + (m && m.textContent) + '（minorCount ' + f.minorCount + '）';
        continue;
      }
      if (n.querySelector('.feed-text').textContent !== f.text) return (i + 1) + '行目の全文が違う';
    }
    return { ok: true, detail: '主な話 ' + want.length + '／' + view().feed.length + '行' };
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：いちばん長くなる行（いちばん長い名前の歌手の勢い・トラブル、年の始めの行）も、短い形が切れない', function (ctx) {
    if (ctx.params && ctx.params.preset) return { ok: true, detail: '見本では見ない' };
    var app = ui.app;
    var keep = app.state;
    var C = Dopa.config;
    var fill = Dopa.calendar.fill;
    var long = function (list) { return list.sort(function (x, y) { return y.length - x.length; })[0]; };
    var name = long(keep.singers.map(function (s) { return s.name; }));
    var texts = C.momentumKinds.map(function (k) { return ['singer', fill(k.text, { name: name, field: C.ambient.fieldLabels[k.field], before: 48, after: 50 })]; }).concat([
      ['trouble', name + 'に' + long(C.trouble.kinds.light.map(function (k) { return k.label; })) + 'の報道'],
      ['event', fill(C.feedTexts.yearAir, { air: long(C.plan.airs.map(function (x) { return x.label; })), rival: long(C.show.rivals.map(function (x) { return x.ura.label; })) })],
    ]);
    var bad = null;
    try {
      app.state = Object.assign({}, keep, { feed: texts.map(function (t) { return Dopa.calendar.feedItem(keep.day, t[0], t[1], { major: true }); }) });
      ui.show('year');
      var rows = ctx.root.querySelectorAll('.feed-line');
      if (rows.length !== texts.length) bad = '行が ' + rows.length;
      for (var i = 0; i < rows.length && !bad; i++) {
        var short = rows[i].querySelector('.feed-short').textContent;
        if (clipped(rows[i])) bad = '「' + short + '」が切れている';
        else if (/[（）]/.test(short)) bad = '「' + short + '」にかっこの中が残っている';
      }
    } finally {
      app.state = keep;
      ui.show('year');
    }
    return bad || { ok: true, detail: texts.length + '行' };
  }, { screen: 'year' });

  // 短い形：歌手の行は顔と名前が文の頭の歌手と同じ。数の札は文の中の「人気 72→77」のうしろの値。字はどれも、エンジンの文か config の label にある
  ui.registerSelfTest('年の進行：年表の短い形の「だれに・何が・いくつ」が、その行の文と食い違わない', function (ctx) {
    var want = major();
    var rows = rowsOf(ctx);
    var labels = Dopa.config.momentumKinds.map(function (k) { return k.label; });
    var who = 0;
    for (var i = 0; i < want.length; i++) {
      var f = want[i];
      if (f.kind === 'month') continue;
      var name = rows[i].querySelector('.feed-who');
      var face = rows[i].querySelector('.sface');
      var lead = f.kind === 'singer' || f.kind === 'trouble' ? view().singers.filter(function (s) { return f.text.indexOf(s.name) === 0; })[0] : null;
      if (!!name !== !!lead || !!face !== !!lead) return '「' + f.text + '」の顔か名前';
      if (lead) {
        who++;
        if (name.textContent !== lead.name || face.getAttribute('data-sid') !== lead.id) return '「' + f.text + '」の歌手が ' + name.textContent;
        var what = rows[i].querySelector('.feed-what');
        if (f.kind === 'singer' && !f.alert && (!what || labels.indexOf(what.textContent) < 0)) return '「' + f.text + '」に、何があったかの短い字がない';
      } else if (bare(f.text).indexOf(rows[i].querySelector('.feed-short').textContent) !== 0) return '「' + rows[i].querySelector('.feed-short').textContent + '」が文「' + f.text + '」の頭でない';
      if (clipped(rows[i])) return '「' + rows[i].querySelector('.feed-short').textContent + '」が切れている';
      var chips = rows[i].querySelectorAll('.feed-chg');
      var pairs = f.text.match(/(人気|勢い) \d+→\d+/g) || [];
      if (chips.length !== pairs.length) return '「' + f.text + '」の数の札が ' + chips.length;
      for (var k = 0; k < chips.length; k++) {
        var m = /^(人気|勢い)(↑|↓)(\d+)$/.exec(chips[k].textContent);
        var hit = m && pairs.filter(function (p) { var q = /(\d+)→(\d+)/.exec(p); return p.indexOf(m[1]) === 0 && q[2] === m[3] && (m[2] === '↑') === Number(q[2]) > Number(q[1]); }).length;
        if (!hit) return '「' + f.text + '」の札「' + chips[k].textContent + '」';
      }
    }
    return { ok: true, detail: '歌手の行 ' + who };
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：年表を押すと全文と短い形が入れかわり、state も進みも変わらない', function (ctx) {
    if (ctx.root.querySelector('.y-flash') || !major().length) return { ok: true, detail: '知らせの見本か、行がない（見ない）' };
    var list = ctx.root.querySelector('.feed');
    var row = ctx.root.querySelector('.feed-line');
    var state = JSON.stringify(ui.app.state);
    var ticking = ui.yearRun.state().ticking;
    var look = function () { return row ? [shown(row.querySelector('.feed-short')), shown(row.querySelector('.feed-text'))].join() : ''; };
    var before = look();
    list.click();
    var after = look();
    var over = document.documentElement.scrollWidth > window.innerWidth;
    list.click();
    if (row && ([before, after].sort().join('/') !== 'false,true/true,false' || look() !== before || (before === 'false,true') !== (ctx.params && ctx.params.preset === 'full'))) return '入れかわらない（' + [before, after, look()].join('／') + '）';
    if (over) return '全文で横にはみ出す';
    if (JSON.stringify(ui.app.state) !== state || ui.yearRun.state().ticking !== ticking || ctx.root.querySelector('.feed') !== list) return '押したら state か進みが変わった';
    return { ok: true, detail: '押すたびに入れかわる' };
  }, { screen: 'year' });

  // H-078：送って読んでいるあいだの描き直し（止める・早送り・新しい行が増える1歩）で、読んでいる行が画面の同じ高さに残る。
  // 上に増えた数の印「↑新しい話 ○件」は、押すと一番上へ行って消える。一番上にいるときは送らず、印も出ない（見本 daily は短い形、full は全文）
  ui.registerSelfTest('年の進行：年表を送って読んでいると、描き直しても行が動かず、増えた数の印が出て、押すと一番上へ行く', function (ctx) {
    if (ctx.params.preset !== 'daily' && ctx.params.preset !== 'full') return { ok: true, detail: '年表の長い見本（daily・full）で見る' };
    var MORE = 2;
    var $ = function (s) { return ctx.root.querySelector(s); };
    var rowTop = function (t) {
      return Array.prototype.filter.call(ctx.root.querySelectorAll('.feed-line'), function (n) { return n.querySelector('.feed-text').textContent === t; })[0].getBoundingClientRect().top;
    };
    // 新しい月の見出しと、主な話を MORE 行足す（1歩で増えた形）
    var grow = function (v) {
      var line = v.feed.filter(function (f) { return f.major && f.kind !== 'month'; })[0];
      var add = [Object.assign({}, v.feed[0], { text: '翌月' })];
      for (var i = 0; i < MORE; i++) add.push(Object.assign({}, line, { text: '新しい話その' + i + '。' }));
      v.feed = add.concat(v.feed);
    };
    var step = function () { ui.withView(grow, function () { ui.show('year'); }); };
    var run = function () {
      var list = $('.feed');
      list.scrollTop = (list.scrollHeight - list.clientHeight) / 2;
      var from = list.scrollTop;
      if (from < 20) return '送れる長さがない（' + from + '）';
      var o = list.getBoundingClientRect();
      var row = Array.prototype.filter.call(list.querySelectorAll('.feed-line'), function (n) { return n.getBoundingClientRect().bottom > o.top + o.height / 2; })[0];
      var t = row.querySelector('.feed-text').textContent;
      var y = rowTop(t);
      var off = function () { return Math.abs(rowTop(t) - y) > 1.5 ? Math.round(rowTop(t) - y) + 'px 動く' : null; };
      $('.y-fast').click();
      if (off()) return '早送りで ' + off();
      $('.y-fast').click();
      if (off()) return '早送りを戻して ' + off();
      if ($('.y-more')) return '増えていないのに印が出る';
      step();
      if (off()) return '行が増えると ' + off();
      var tag = $('.y-more-btn');
      if (!shown(tag) || tag.textContent !== '↑新しい話 ' + MORE + '件') return '印が「' + (tag && tag.textContent) + '」';
      if (Math.abs($('.feed').getBoundingClientRect().top - o.top) > 0.5) return '印が年表の場所をずらす';
      tag.click();
      if ($('.feed').scrollTop !== 0 || $('.y-more')) return '印を押しても一番上に行かないか、印が残る';
      $('.y-fast').click();
      $('.y-fast').click();
      step();
      if ($('.feed').scrollTop !== 0 || $('.y-more')) return '一番上にいるのに送られるか、印が出る';
      return null;
    };
    var bad = run();
    ui.show('year');
    $('.feed').scrollTop = 0;
    ui.show('year');
    return bad || { ok: true, detail: '増えた行 ' + MORE };
  }, { screen: 'year' });

  var LONG_STORY = 'この先は全文でだけ読める字。上がった数字のわけが続く';
  // D-101 (2)：真ん中・いちばん下まで送って、読んでいた行か、見えている月の見出しを押すと、読んでいた行の全文が箱の中に見える。同じ点をもう一度押しても同じ
  ui.registerSelfTest('年の進行：年表を送って読んでいるとき、行でも月の見出しでも、押すと読んでいた行の全文が箱の中に見える（いちばん下でも）', function (ctx) {
    if (ctx.params.preset !== 'daily' && ctx.params.preset !== 'full') return { ok: true, detail: '年表の長い見本（daily・full）で見る' };
    var taps = 0;
    var bad = null;
    var run = function () {
      var list = ctx.root.querySelector('.feed');
      var full = list.classList.contains('detail');
      if (full) list.click(); // 短い形から
      var box = function (n) { return n.getBoundingClientRect(); };
      [0.5, 1].forEach(function (part) {
        for (var j = 0; !bad; j++) {
          list.scrollTop = 0;
          list.scrollTop = (list.scrollHeight - list.clientHeight) * part;
          var o = box(list);
          var row = Array.prototype.filter.call(list.querySelectorAll('.feed-line'), function (n) { return box(n).bottom > o.top + o.height / 2; })[0];
          var spots = [row].concat(Array.prototype.filter.call(list.querySelectorAll('.feed-month'), function (n) { return box(n).top >= o.top && box(n).bottom <= o.bottom; }));
          if (!spots[j]) return;
          var p = box(spots[j]);
          var what = (part === 1 ? 'いちばん下' : '真ん中') + 'まで送って「' + spots[j].textContent.slice(0, 12) + '」を押すと、';
          for (var i = 0; i < 2; i++) {
            document.elementFromPoint(p.left + p.width / 2, p.top + p.height / 2).click();
            var q = box(row);
            if (q.top < o.top - 1 || q.bottom > o.bottom + 1) bad = bad || what + (i ? '短い形' : '全文') + 'で読んでいた行が y=' + Math.round(q.top - o.top) + '〜' + Math.round(q.bottom - o.top) + '（箱 ' + Math.round(o.height) + '）';
          }
          taps++;
        }
      });
      if (list.classList.contains('detail') !== full) list.click();
      list.scrollTop = 0;
    };
    run();
    // 全文の長い年（短い形は1文目だけなので変わらない）：見出しと読んでいた行の間が、全文で大きく開く
    ui.withView(function (v) {
      v.feed.forEach(function (f) { if (f.major && f.kind !== 'month') f.text = f.text.replace(/。?$/, '。') + LONG_STORY; });
    }, function () {
      ui.show('year');
      run();
    });
    ui.show('year');
    return bad || { ok: true, detail: '押した所 ' + taps };
  }, { screen: 'year' });

  // 方針：箱の字をつなぐと view.policy.line と同じ（区切りの記号は箱の形にする）。企画が決まっていない年は、目標のほかを「まだ」の文にする
  function plainLine(t) {
    return t.replace(/[｜：（）\s]/g, '');
  }
  function boxText(root) {
    return Array.prototype.map.call(root.querySelectorAll('[data-policy]'), function (n) { return n.textContent; }).join('');
  }
  ui.registerSelfTest('年の進行：今年の方針の字が view.policy.line と同じで、切れずに見える', function (ctx) {
    var v = view();
    var box = ctx.root.querySelector('.pl-box');
    if (!shown(box)) return '方針の箱がない';
    // T-726：目標は日付の下（.y-period）、ほかは箱の中
    var goal = ctx.root.querySelector('.y-period [data-policy="target"]');
    if (!shown(goal)) return '目標が見えない';
    if (plainLine(boxText(box) + goal.textContent) !== plainLine(v.policy.line)) return '「' + boxText(box) + '・' + goal.textContent + '」（view は「' + v.policy.line + '」）';
    // 今年の空気：4月1日からいつも。色と絵のキーと字が view.air のまま
    var air = box.querySelector('.as');
    if (!shown(air) || air.getAttribute('data-air') !== v.air.key || air.querySelector('.as-name').textContent !== v.air.label || !air.querySelector('svg')) return '今年の空気の1行が view.air と違う';
    if (ctx.params && ctx.params.preset === 'air' && v.year !== 2) return '見本 air が2年目でない';
    return { ok: true, detail: boxText(box) };
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：勢いのある歌手の顔と名前が view.hot と同じ。日ごとの予定がある日は、今日のことが次の予定の箱に出る', function (ctx) {
    var v = view();
    var hot = ctx.root.querySelectorAll('.y-hot [data-hot]');
    if (Array.prototype.map.call(hot, function (n) { return n.getAttribute('data-hot'); }).join() !== v.hot.join()) return '勢いのある歌手が違う';
    for (var i = 0; i < hot.length; i++) {
      var s = v.singers.filter(function (x) { return x.id === v.hot[i]; })[0];
      if (hot[i].textContent !== s.name || hot[i].querySelector('.sface').getAttribute('data-sid') !== s.id || !shown(hot[i].querySelector('.sface'))) return s.name + ' の顔か名前が違う';
    }
    var note = v.feed.filter(function (f) { return f.kind === 'event' && !f.major && f.day === v.date.day; })[0];
    var today = ctx.root.querySelector('[data-today]');
    if (!!today !== !!note || (note && (!shown(today) || note.text.indexOf(today.textContent) !== 0))) return '今日の予定が「' + (today && today.textContent) + '」';
    if (ctx.params && ctx.params.preset === 'daily' && !today) return '見本 daily に今日の予定がない';
    return { ok: true, detail: hot.length + '人・' + (today ? today.textContent : '日ごとの予定なし') };
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：次の予定の「あと○日」が view.next.daysUntil と同じ', function (ctx) {
    var next = view().next;
    var chip = ctx.root.querySelector('.y-next-days');
    if (next === null) return !chip || 'next が null なのに次の予定が出ている';
    if (!chip) return '次の予定が出ていない';
    return chip.textContent === 'あと' + next.daysUntil + '日' ? { ok: true, detail: chip.textContent } : '「' + chip.textContent + '」（daysUntil は ' + next.daysUntil + '）';
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：日付の文字が view.date.label を含む', function (ctx) {
    var d = ctx.root.querySelector('.y-date');
    var label = view().date.label;
    return (!!d && d.textContent.indexOf(label) >= 0) || '日付の文字に ' + label + ' がない';
  }, { screen: 'year' });

  // 年をまたいだ知らせ（T-210）：直前の操作が nextYear（イベント yearStarted がある）なら、知らせの歌手の数がイベントの引退＋デビューの数と同じ。
  // それ以外のとき（ふつうの年の進行）は知らせが出ていない（V3。ほかの year の見本の見た目を変えない）
  ui.registerSelfTest('年の進行：年をまたいだ知らせの歌手の数が nextYear のイベントの数と同じ', function (ctx) {
    var farewell = null;
    var debuted = [];
    (ui.app.events || []).forEach(function (e) {
      if (e.type === 'yearStarted') farewell = e.farewell || [];
      if (e.type === 'debuted') debuted = e.singerIds || [];
    });
    var f = ctx.root.querySelectorAll('[data-notice="farewell"] [data-notice-singer]');
    var d = ctx.root.querySelectorAll('[data-notice="debut"] [data-notice-singer]');
    var box = ctx.root.querySelector('.y-news');
    if (farewell === null) return (!box && f.length + d.length === 0) || 'nextYear のあとでないのに知らせが出ている';
    if (f.length !== farewell.length || d.length !== debuted.length) return '引退 ' + f.length + '人（イベント ' + farewell.length + '）・デビュー ' + d.length + '人（イベント ' + debuted.length + '）';
    if (farewell.length + debuted.length > 0 && !box) return '知らせの箱がない';
    var v = view();
    var ids = v.singers.map(function (x) { return x.id; });
    for (var i = 0; i < f.length; i++) {
      var fid = f[i].getAttribute('data-notice-singer');
      if (farewell.indexOf(fid) < 0 || ids.indexOf(fid) >= 0) return '引退の ' + fid + ' がイベントにないか、まだ顔ぶれにいる';
    }
    for (var k = 0; k < d.length; k++) {
      var did = d[k].getAttribute('data-notice-singer');
      var s = v.singers.filter(function (x) { return x.id === did; })[0];
      if (debuted.indexOf(did) < 0 || !s || d[k].textContent !== s.name) return 'デビューの ' + did + ' がイベントか顔ぶれと合わない';
    }
    return { ok: true, detail: '引退 ' + f.length + '人・デビュー ' + d.length + '人' };
  }, { screen: 'year' });

  // T-607（PO の判断 (11)。D-051 の置き換え。T-302 の「知らせが出ているあいだは止まっている」を置き換えた）：年をまたいだ知らせが
  // 出ていても止めない。見本（止めて開く）では、進める状態にして描き直すと、止まらずにタイマーが入り、最初の1歩の待ちが
  // 進み方の秒数と知らせの秒数（config.timing.noticeHold）の大きいほう（ui.pace.wait）で、知らせは出たまま。確かめたら止めて描き直す
  // （時刻を使わない。タイマーは待たずに止める）。見本 year:newyear では知らせが出ていることも見る
  ui.registerSelfTest('年の進行：年をまたいだ知らせが出ていても止めず、最初の1歩を知らせの秒数まで待つ', function (ctx) {
    var box = ctx.root.querySelector('.y-news');
    var n = ui.newYearNotice.get();
    var isNewYear = ctx.params && ctx.params.preset === 'newyear';
    if (isNewYear && (!box || !n)) return '見本 newyear なのに知らせが出ていない';
    if (!box) return { ok: true, detail: '知らせなし' };
    if (!n || n.year !== view().year) return '知らせの箱があるのに ui.newYearNotice.get() がこの年の知らせでない';
    if (!ui.still) return { ok: true, detail: '遊んでいるとき（見ない）' };
    if (box.querySelector('button') || box.hasAttribute('data-primary')) return '知らせの箱に主ボタンかボタンがある';
    var t = Dopa.config.timing;
    var want = ui.pace.wait(Math.max(t[view().period.key], t.noticeHold));
    var s;
    var still;
    try {
      ui.pace.reset(false);
      ui.show('year');
      s = ui.yearRun.state();
      still = !!ctx.root.querySelector('.y-news');
    } finally {
      ui.yearRun.reset(true);
      ui.show('year');
    }
    if (s.paused || !s.ticking) return '知らせがあると止まる（paused ' + s.paused + '・ticking ' + s.ticking + '）';
    if (s.wait !== want) return '最初の1歩の待ち ' + s.wait + 'ms（期待 ' + want + 'ms）';
    if (!still) return '進める状態で描くと知らせが消えた（最初の1歩までは出す）';
    if (!ctx.root.querySelector('.y-news') || ui.yearRun.state().ticking) return '戻したあとに知らせがないか、タイマーが動いている';
    return { ok: true, detail: '止めずに ' + want + 'ms 待って進む' };
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：見本と ?screen= では自動の進みが止まっている', function () {
    if (!ui.still) return { ok: true, detail: '遊んでいるとき（見ない）' };
    var s = ui.yearRun.state();
    return (s.paused && !s.ticking) || 'タイマーが動いている';
  }, { screen: 'year' });

  // ---- T-406：イベントの知らせ・音の切りかえ（docs/backlog.md「T-406 の完了条件」6） ----

  var FLASH_PRESETS = ['flash']; // 知らせが出ている見本
  function flatText(node) {
    return node ? node.textContent.replace(/[\u200b\u00ad]/g, '') : null;
  }

  // T-503 の完了条件3（H-051 (7)）：知らせの見本で、出ている知らせの名前と中身が、出どころ（ui.yearRun.state().flash）と、その view の
  // 値（予定のイベントは config のラベル）と同じ字
  ui.registerSelfTest('年の進行：知らせの見本の名前と中身が、出どころ（yearRun.state().flash）と view の字と同じ', function (ctx) {
    var preset = ctx.params && ctx.params.preset;
    if (FLASH_PRESETS.indexOf(preset) < 0) return { ok: true, detail: '知らせの見本でない（見ない）' };
    var f = ui.yearRun.state().flash;
    var box = ctx.root.querySelector('.y-flash');
    if (!f || !box) return '知らせの見本なのに知らせがない';
    var name = flatText(box.querySelector('.y-flash-name'));
    var sub = flatText(box.querySelector('.y-flash-sub'));
    if (name !== f.name) return '名前「' + name + '」が出どころ「' + f.name + '」と違う';
    if (box.getAttribute('data-flash') !== f.kind || box.getAttribute('data-flash-key') !== f.key) return '色・キーが出どころ（' + f.kind + '・' + f.key + '）と違う';
    var v = view();
    var want = { kind: 'event', key: 'show', name: (Dopa.config.events.filter(function (e) { return e.key === 'show'; })[0] || {}).label, sub: v.date.label };
    if (f.kind !== want.kind || f.key !== want.key) return '見本 ' + preset + ' の知らせが ' + f.kind + '・' + f.key + '（期待 ' + want.kind + '・' + want.key + '）';
    if (!want.name || name !== want.name) return '名前「' + name + '」が view の「' + want.name + '」と違う';
    if (want.sub !== null && sub !== want.sub) return '中身「' + sub + '」が view の「' + want.sub + '」と違う';
    return { ok: true, detail: f.kind + '「' + name + '」' + (sub ? '／「' + sub + '」' : '') };
  }, { screen: 'year' });

  // 知らせが出ているのは、年の進行の advance でイベントが開いたあと（phase が year でない）だけ。
  // 予定のイベントの知らせ（flash:event）の名前は、その phase の画面の名前と同じ（config.events のラベル）。
  // 見本 flash は本番
  ui.registerSelfTest('年の進行：イベントの知らせの名前と色が、開いたイベントの view と合う', function (ctx) {
    var st = ui.app.state;
    var boxes = ctx.root.querySelectorAll('.y-flash');
    var preset = ctx.params && ctx.params.preset;
    if (st.phase === 'year') return (boxes.length === 0 && FLASH_PRESETS.indexOf(preset) < 0) || 'phase year なのに知らせが出ている（' + boxes.length + '個）';
    if (boxes.length !== 1) return 'phase ' + st.phase + ' なのに知らせが ' + boxes.length + '個';
    var box = boxes[0];
    var kind = box.getAttribute('data-flash');
    var name = (box.querySelector('.y-flash-name') || {}).textContent;
    if (box.getAttribute('data-flash-key') !== st.phase) return '知らせのキー ' + box.getAttribute('data-flash-key') + '（phase ' + st.phase + '）';
    var opened = null;
    (ui.app.events || []).forEach(function (e) { if (e.type === 'eventOpened') opened = e; });
    var wantKind = 'event';
    if (opened && (opened.key !== st.phase || opened.random)) return 'eventOpened が予定のイベントでない';
    var ev = Dopa.config.events.filter(function (e) { return e.key === st.phase; })[0];
    var want = ev && ev.label;
    if (kind !== wantKind) return '知らせの色 ' + kind + '（期待 ' + wantKind + '）';
    if (name !== want) return '知らせの名前「' + name + '」（期待「' + want + '」）';
    if (preset === 'flash' && st.phase !== 'show') return '見本 flash が本番の知らせでない';
    if (box.hasAttribute('data-primary') || box.hasAttribute('data-confirm')) return '知らせが主ボタンか2回押し';
    return { ok: true, detail: kind + '「' + name + '」' };
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：音の切りかえ（data-sound）が ui.sound.on() と合い、主ボタンでも2回押しでもない', function (ctx) {
    var list = ctx.root.querySelectorAll('[data-sound]');
    if (list.length !== 1) return '音の切りかえが ' + list.length + '個';
    var b = list[0];
    var want = ui.sound.on() ? 'on' : 'off';
    if (b.getAttribute('data-sound') !== want) return 'data-sound=' + b.getAttribute('data-sound') + '（ui.sound.on() は ' + want + '）';
    if (b.hasAttribute('data-primary') || b.hasAttribute('data-confirm')) return '音の切りかえが主ボタンか2回押し';
    if (b.closest('.actions')) return '音の切りかえが主ボタンの行にある';
    return { ok: true, detail: b.textContent };
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：ui.motion.ms(eventFlash) が config.timing.eventFlash × いまの倍率', function () {
    var t = Dopa.config.timing;
    var want = t.eventFlash * 1000 * (ui.motion.reduced() ? t.reducedMotion : 1) / (ui.pace.fast() ? t.fastForward : 1);
    var got = ui.motion.ms('eventFlash');
    return Math.abs(got - want) < 1e-9 ? { ok: true, detail: got + 'ms' } : got + 'ms（期待 ' + want + 'ms）';
  }, { screen: 'year' });

  // FX7：見本・自己テストでは音も振動も求めず、AudioContext を作らない。知らせの見本は止めた静止画（タイマー・data-fx なし）
  ui.registerSelfTest('年の進行：見本と自己テストでは音も振動も求めず、知らせは止めた静止画', function (ctx) {
    var bad = [];
    if (ui.sound.log.length) bad.push('音の記録 ' + ui.sound.log.map(function (e) { return e.name + (e.played ? '（鳴らした）' : ''); }).join('・'));
    if (ui.vibe.log.length) bad.push('振動の記録 ' + ui.vibe.log.map(function (e) { return e.name + (e.done ? '（振動した）' : ''); }).join('・'));
    if (ui.sound.created()) bad.push('AudioContext を作った');
    if (!ui.still) return bad.length ? bad.join('、') : { ok: true, detail: '遊んでいるとき（静止画は見ない）' };
    if (ctx.root.querySelector('[data-fx]')) bad.push('見本なのに data-fx が付いている');
    var box = ctx.root.querySelector('.y-flash');
    if (box && box.getAttribute('data-mode') !== 'frozen') bad.push('見本の知らせが止めた静止画でない');
    if (box && box.classList.contains('enter')) bad.push('見本の知らせに動きが付いている');
    if (ctx.root.querySelector('.fresh')) bad.push('見本に履歴の流れ方の飾りが付いている');
    if (ui.yearRun.state().ticking) bad.push('タイマーが動いている');
    return bad.length ? bad.join('、') : { ok: true, detail: box ? '知らせ ' + box.getAttribute('data-flash') + '（静止画）' : '知らせなし' };
  }, { screen: 'year' });

  // ---- 知らせだけの画面（T-607。ui.notice。src/ui/fx.js。企画書15.3、docs/api.md 11.3 (r2)） ----
  // 画面を絞らずに登録する（全画面で動く。知らせだけでない画面に目印が付かないことも見る）。
  // 全画面に共通の11項目（src/ui/selftest.js。tests/static/guards.test.js が数を見張る）には入れず、年の進行の自己テストのファイルに置いた

  // 目印（.screen[data-notice="hold"]）と「まもなく結果へ進む」の1行は、view の notice.only が true で、phase が ui.notice.phases にあり、
  // リールが止まっている画面（本番の全員のあと）にだけ付く。notice が null の画面（本番の途中・結果など）には付かず、主ボタンで止まる。
  // 待つミリ秒は view の notice.holdSec を ui.pace.wait にしたもの。見本と ?screen=（演出を動かさない）ではタイマーを入れない（FX6）
  ui.registerSelfTest('知らせだけの画面の目印が view の notice と合い、止める知らせには付かない', function (ctx) {
    if (!ui.notice || !ui.app.state) return { ok: true, detail: 'state なし（見ない）' };
    var screen = ctx.root.querySelector('.screen');
    if (!screen) return { ok: true, detail: '画面なし（見ない）' };
    var v = Dopa.engine.view(ui.app.state);
    var n = v.notice;
    var spinning = !!ctx.root.querySelector('[data-reel="spinning"]');
    var screenName = ctx.root.getAttribute('data-screen');
    var want = !!(n && n.only && ui.notice.phases.indexOf(ui.app.state.phase) >= 0 && screenName === ui.app.state.phase && !spinning);
    var marked = screen.getAttribute('data-notice') === 'hold';
    var hints = ctx.root.querySelectorAll('[data-notice-hint]').length;
    var st = ui.notice.state();
    if (marked !== want) return '目印 ' + marked + '（期待 ' + want + '。notice ' + JSON.stringify(n) + '・phase ' + ui.app.state.phase + '）';
    if (hints !== (want ? 1 : 0)) return '「まもなく結果へ進む」の行が ' + hints + '個';
    if (want && ctx.root.querySelector('[data-notice-hint] .nt-text').textContent !== ui.notice.text(ui.app.state.phase)) return '1行の字が phase（' + ui.app.state.phase + '）の文と違う';
    if (!want) {
      if (st) return '知らせだけの画面でないのに待ちがある（' + JSON.stringify(st) + '）';
      var why = !(n && n.only) ? '知らせだけの画面でない'
        : ui.notice.phases.indexOf(ui.app.state.phase) < 0 ? 'notice.only だが ' + ui.app.state.phase + ' は止める（ui.notice.phases にない）'
          : screenName !== ui.app.state.phase ? '画面 ' + screenName + ' の上の知らせ（この画面は待たない）'
            : 'リールが回っている途中（止まってから待つ）';
      return { ok: true, detail: why };
    }
    var ms = ui.pace.wait(n.holdSec);
    if (Number(screen.getAttribute('data-notice-ms')) !== ms || !st || st.ms !== ms) return '待つミリ秒 ' + screen.getAttribute('data-notice-ms') + '（期待 ' + ms + '）';
    if (st.ticking !== ui.motion.active()) return 'タイマー ' + st.ticking + '（演出を動かす ' + ui.motion.active() + '）';
    var p = ctx.root.querySelector('[data-primary]');
    if (!p || p.disabled) return '主ボタン（押せばすぐ進む）が押せない';
    return { ok: true, detail: ui.app.state.phase + '：' + ms + 'ms で進む（タイマー ' + st.ticking + '）' };
  });

  // 主ボタンを押さなくても proceed が出る仕組み（時刻を使わない形。FX6）：タイマーが呼ぶ ui.notice.fire() と、画面の地を押したとき、
  // それぞれ phase に合う画面（結果）へ移り、state が actions() の proceed を出したものと JSON で同じ。確かめたら state を戻して描き直す
  ui.registerSelfTest('知らせだけの画面は、主ボタンを押さなくても proceed で次へ進む（タイマーの関数と画面を押す）', function (ctx) {
    if (!ui.notice || !ui.notice.state()) return { ok: true, detail: '知らせだけの画面でない（見ない）' };
    var screenName = ctx.root.getAttribute('data-screen');
    var saved = ui.app.state;
    var savedEvents = ui.app.events;
    var proceed = ui.findAction('proceed');
    if (!proceed) return 'actions() に proceed がない';
    var want = JSON.stringify(Dopa.engine.apply(saved, proceed).state);
    var bad = [];
    var ways = [
      ['タイマーの関数', function () { ui.notice.fire(); }],
      ['画面を押す', function () { tapAt(ctx.root.querySelector('.screen[data-notice="hold"]'), ui.notice.shownAt() + ui.notice.tapGuardMs); }],
    ];
    ways.forEach(function (w) {
      try {
        w[1]();
        var got = ui.app.state;
        if (!got || JSON.stringify(got) !== want) bad.push(w[0] + '：state が proceed を出したものと違う');
        else if (ctx.root.getAttribute('data-screen') !== got.phase) bad.push(w[0] + '：画面 ' + ctx.root.getAttribute('data-screen') + '（phase ' + got.phase + '）');
        else if (ctx.root.getAttribute('data-screen') === screenName) bad.push(w[0] + '：同じ画面のまま');
      } finally {
        ui.app.state = saved;
        ui.app.events = savedEvents;
        ui.show(screenName);
      }
    });
    if (!ui.notice.state()) bad.push('戻したあとに待ちがない');
    return bad.length ? bad.join('、') : { ok: true, detail: screenName + ' → ' + JSON.parse(want).phase + '（2つの道とも）' };
  });

  // H-065 (1)（T-702）：知らせが出た直後のタップ（二度押しの2回目）では進まない。画面の地・「タップですぐ」の1行・主ボタンのどれも、
  // ui.notice.tapGuardMs より前のタップでは state も画面も待ちも変わらず、ちょうどその長さからは proceed で進む（timeStamp を決めた
  // タップを届けるので、時刻を待たない。FX6）。長さは早送りの待ち（noticeHold ÷ fastForward）より短い（早送りでも押して進める）
  ui.registerSelfTest('知らせだけの画面は、知らせが出た直後のタップ（二度押しの2回目）では進まない（地・1行・主ボタン）', function (ctx) {
    if (!ui.notice || !ui.notice.state()) return { ok: true, detail: '知らせだけの画面でない（見ない）' };
    var t = Dopa.config.timing;
    var guard = ui.notice.tapGuardMs;
    var fastWait = (t.noticeHold * 1000) / t.fastForward;
    if (!(guard > 0 && guard < fastWait)) return 'タップを受けない長さ ' + guard + 'ms が早送りの待ち ' + Math.round(fastWait) + 'ms より短くない';
    var screenName = ctx.root.getAttribute('data-screen');
    var saved = ui.app.state;
    var savedEvents = ui.app.events;
    var want = JSON.stringify(Dopa.engine.apply(saved, ui.findAction('proceed')).state);
    var bad = [];
    ['.screen[data-notice="hold"]', '[data-notice-hint]', '.actions [data-primary]'].forEach(function (sel) {
      try {
        var at = ui.notice.shownAt();
        tapAt(ctx.root.querySelector(sel), at + guard - 1);
        if (ui.app.state !== saved || ctx.root.getAttribute('data-screen') !== screenName || !ui.notice.state()) return bad.push(sel + '：' + (guard - 1) + 'ms のタップで進んだ');
        tapAt(ctx.root.querySelector(sel), at + guard);
        if (JSON.stringify(ui.app.state) !== want) bad.push(sel + '：' + guard + 'ms のタップで進まない');
      } finally {
        ui.app.state = saved;
        ui.app.events = savedEvents;
        ui.show(screenName);
      }
    });
    // 知らせが出る前の時刻のタップ（待ちを始めた押し方そのもの）では、押し方によらず進まない。
    // キーボードで主ボタンを押した（detail 0）なら、出た直後でも進む（二度押しではない）
    try {
      tapAt(ctx.root.querySelector('.screen[data-notice="hold"]'), ui.notice.shownAt() - 1, 0);
      if (ui.app.state !== saved) bad.push('知らせが出る前の時刻のタップで進んだ');
      else tapAt(ctx.root.querySelector('.actions [data-primary]'), ui.notice.shownAt() + 1, 0);
      if (JSON.stringify(ui.app.state) !== want) bad.push('主ボタン：キーボードの押し方で進まない');
    } finally {
      ui.app.state = saved;
      ui.app.events = savedEvents;
      ui.show(screenName);
    }
    if (!ui.notice.state()) bad.push('戻したあとに待ちがない');
    return bad.length ? bad.join('、') : { ok: true, detail: screenName + '：' + guard + 'ms までは進まず、それからは進む（早送りの待ち ' + Math.round(fastWait) + 'ms）' };
  });

  // 早送りのボタン（年の進行・本番）：字はいつも「早送り ×3」。早送りのあいだだけ塗り・「オン」・aria-pressed="true" で、実際の速さと合う。
  // 切りかえても、ボタンと隣の主ボタンの場所と大きさが変わらない
  [['year', '.y-fast'], ['show', '.sh-fast']].forEach(function (z) {
    ui.registerSelfTest(z[0] + '：早送りのボタンの字は変わらず、早送りのあいだだけ塗りと「オン」。隣のボタンが動かない', function (ctx) {
      var b = function () { return ctx.root.querySelector(z[1]); };
      if (!b()) return z[0] === 'show' && view().show.done ? { ok: true, detail: '全員のあと（ボタンなし）' } : '早送りのボタンがない';
      var second = Dopa.config.timing.perform;
      var look = function () {
        var on = b().querySelector('.fast-on');
        var fast = ui.pace.fast();
        if (ui.pace.wait(second) !== (second * 1000) / (fast ? ui.pace.fastForward : 1)) return '速さが早送りの状態と合わない';
        if (b().firstChild.innerText !== '早送り ×' + ui.pace.fastForward) return '字が「' + b().firstChild.innerText + '」';
        if (b().getAttribute('aria-pressed') !== String(fast)) return 'aria-pressed が ' + b().getAttribute('aria-pressed') + '（早送り ' + fast + '）';
        if (!!on !== fast || (on && (on.innerText !== 'オン' || !on.getBoundingClientRect().height))) return '「オン」の印が ' + !!on + '（早送り ' + fast + '）';
        var r = b().getBoundingClientRect();
        if (on && (on.getBoundingClientRect().bottom > r.bottom || b().firstChild.getBoundingClientRect().top < r.top)) return '字がボタンからはみ出す';
        return null;
      };
      var box = function () {
        return [b(), ctx.root.querySelector('.screen > .actions [data-primary]')].map(function (n) {
          var r = n.getBoundingClientRect();
          return [r.left, r.top, r.width, r.height].join(' ');
        }).join(' / ');
      };
      var bad = look();
      if (bad) return bad;
      if (ui.app.screen === 'year' && ui.yearRun.state().flash) return { ok: true, detail: '知らせの見本（切りかえは、ほかの見本で見る）' };
      var was = ui.pace.fast();
      var boxes = [];
      var fills = [];
      for (var i = 0; i < 2 && !bad; i++) {
        boxes.push(box());
        fills.push(getComputedStyle(b()).backgroundColor);
        b().click();
        if (ui.pace.fast() !== (i ? was : !was)) bad = '押しても切りかわらない';
        bad = bad || look();
      }
      if (ui.pace.fast() !== was) b().click();
      if (bad) return bad;
      if (boxes[0] !== boxes[1]) return '切りかえるとボタンの場所か大きさが変わる（' + boxes.join('　') + '）';
      if (fills[0] === fills[1]) return '早送りのあいだも色が同じ';
      return { ok: true, detail: '字は同じ・場所も同じ' };
    }, { screen: z[0] });
  });

  // H-065 (5)（T-709）：ほかの画面から年の進行に入ってすぐ（ui.notice.tapGuardMs より前）のタップでは、止める・早送りが効かない。
  // ちょうどその長さからは効く。キーボードの押し方（detail 0）はすぐ効く。止める・早送りの描き直しでは、入った時刻が変わらない
  ui.registerSelfTest('year：入ってすぐのタップでは「止める」「早送り」が効かず、そのあとは効く（H-065 (5)）', function (ctx) {
    var saved = { paused: ui.pace.paused(), fast: ui.pace.fast() };
    var guard = ui.notice.tapGuardMs;
    var bad = [];
    var put = function () {
      ui.pace.reset(saved.paused);
      if (saved.fast) ui.pace.toggleFast();
    };
    [['.y-pause', ui.pace.paused], ['.y-fast', ui.pace.fast]].forEach(function (x) {
      if (ui.yearRun.state().flash) return; // 知らせの見本（知らせの下の描き直しで、見本の知らせを捨てない）
      put();
      ui.show('year'); // 入り直す
      var at = ui.yearRun.state().enteredAt;
      var was = x[1]();
      tapAt(ctx.root.querySelector(x[0]), at + guard - 1);
      if (x[1]() !== was) bad.push(x[0] + '：すぐのタップで変わった');
      tapAt(ctx.root.querySelector(x[0]), at + 1, 0);
      if (x[1]() === was) bad.push(x[0] + '：キーボードの押し方で変わらない');
      if (ui.yearRun.state().enteredAt !== at) bad.push(x[0] + '：描き直しで入った時刻が変わった');
      tapAt(ctx.root.querySelector(x[0]), at + guard);
      if (x[1]() !== was) bad.push(x[0] + '：守りのあとのタップで変わらない');
    });
    if (ui.yearRun.state().flash) return { ok: true, detail: '知らせの見本（ほかの見本で見る）' };
    put();
    ui.show('year');
    return bad.length ? bad.join('、') : { ok: true, detail: guard + 'ms までは効かない' };
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：年表で目立つのは view.feed の alert の行だけ（地の色と「!」の印）', function (ctx) {
    var feed = major();
    var rows = rowsOf(ctx);
    var n = 0;
    for (var i = 0; i < feed.length; i++) {
      var bang = (rows[i].querySelector('.feed-ic') || { textContent: '' }).textContent === '!';
      if (rows[i].hasAttribute('data-alert') !== !!feed[i].alert || bang !== !!feed[i].alert) return (i + 1) + '行目の印が違う';
      if (feed[i].kind !== 'month' && (getComputedStyle(rows[i]).backgroundColor !== 'rgba(0, 0, 0, 0)') !== !!feed[i].alert) return (i + 1) + '行目の地の色が違う';
      if (feed[i].alert) n++;
    }
    return { ok: true, detail: '目立つ行 ' + n + '／' + feed.length };
  }, { screen: 'year' });
})();
