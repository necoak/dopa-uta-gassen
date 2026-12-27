// 画面 year の自己テスト（T-203。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
// T-607：年をまたいだ知らせ・好調の知らせを止めない形の項目と、知らせだけの画面（ui.notice。budget・news、T-620 から offer・show・cut）の全画面の項目（いちばん下）。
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
  ui.registerSelfTest('年の進行：年表に流れるのは view.feed の major の行だけで、数・並び・全文・増減が同じ。月の見出しの「ほか○件」が minorCount と同じ（0なら出ない）', function (ctx) {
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
      var d = n.querySelector('.delta');
      if (n.querySelector('.feed-text').textContent !== f.text) return (i + 1) + '行目の全文が違う';
      if ((d ? d.textContent : null) !== (f.delta === null ? null : ui.fmt.delta(f.delta))) return (i + 1) + '行目の増減が ' + (d && d.textContent);
    }
    return { ok: true, detail: '主な話 ' + want.length + '／' + view().feed.length + '行' };
  }, { screen: 'year' });

  ui.registerSelfTest('年の進行：いちばん長くなる行（ケチ進行の一覧・取り消し・調整費）も、短い形が切れず、一覧は出ない', function (ctx) {
    if (ctx.params && ctx.params.preset) return { ok: true, detail: '見本では見ない' };
    var app = ui.app;
    var keep = app.state;
    var F = Dopa.config.feedTexts;
    var fill = Dopa.calendar.fill;
    var names = keep.singers.map(function (s) { return s.name; }).sort(function (a, b) { return b.length - a.length; });
    var hosts = Dopa.config.plan.hosts;
    var list = [fill(Dopa.config.cut.texts.host, { from: hosts[0].name, to: hosts[hosts.length - 1].name }), fill(Dopa.config.cut.texts.singer, { from: names[0], to: names[1] })].join(F.listSeparator);
    var texts = [
      fill(F.cut, { count: 2, list: list }),
      fill(F.bookingReleased, { name: names[0], penalty: 1.3, rest: 2.5 }),
      fill(F.orderAdjusted, { count: 8, amount: 10.4, tori: names[0], ootori: names[1] }),
      fill(F.plan, { theme: Dopa.config.plan.themes[0].name, host: hosts[0].name }),
    ];
    var bad = null;
    try {
      app.state = Object.assign({}, keep, { feed: texts.map(function (t) { return Dopa.calendar.feedItem(keep.day, 'money', t, -10.4); }) });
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

  var LONG_STORY = 'この先は全文でだけ読める字。約束の中身や、上がった数字のわけが続く';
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

  // 方針：箱の字をつなぐと view.policy.line と同じ（区切りの記号は箱の形にする）。約束は、まだ果たしていないものだけが行で出る
  function plainLine(t) {
    return t.replace(/[｜：（）\s]/g, '');
  }
  function boxText(root) {
    return Array.prototype.map.call(root.querySelectorAll('[data-policy]'), function (n) { return n.textContent; }).join('');
  }
  ui.registerSelfTest('年の進行：今年の方針の字が view.policy.line と同じで、切れずに見える。約束は残っているものだけが行で出る', function (ctx) {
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
    if (ctx.params && ctx.params.preset === 'air' && (v.year !== 2 || !v.policy.theme)) return '見本 air が2年目の企画会議のあとでない';
    var open = v.policy.binds.filter(function (b) {
      if (b.key === 'castCount') return b.count < b.value;
      return b.key === 'nominate' && !b.off && !v.singers.filter(function (s) { return s.id === b.singerId; })[0].booked;
    });
    var chip = box.querySelector('.pl-bind');
    if (!!chip !== v.policy.binds.length > 0 || (chip && chip.textContent !== (open.length ? '約束 まだ' : '約束 ✓'))) return '約束の札が「' + (chip && chip.textContent) + '」（残り ' + open.length + '）';
    var noms = box.querySelectorAll('[data-bind="nominate"]').length;
    var casts = box.querySelectorAll('[data-sponsor-of]').length;
    if (noms + casts !== open.length) return '約束の行が ' + (noms + casts) + '（残りは ' + open.length + '）';
    return { ok: true, detail: (chip ? chip.textContent : '約束なし') + '・残り ' + open.length };
  }, { screen: 'year' });

  // 演出の発注・曲順の見出しの1行
  ['stage', 'order'].forEach(function (z) {
    ui.registerSelfTest(z + '：見出しに今年の方針があり、字が view.policy.line と同じ。企画の名前が切れずに見える', function (ctx) {
      var v = view();
      var head = ctx.root.querySelector('.ev-head');
      var want = v.policy.line;
      if (!head || plainLine(boxText(head)) !== plainLine(want)) return '「' + (head && boxText(head)) + '」（view は「' + want + '」）';
      var t = head.querySelector('[data-policy="theme"]');
      var r = t.getBoundingClientRect();
      if (!shown(t) || r.right > window.innerWidth || r.left < 0) return '企画の名前が見えない';
      var line = head.querySelector('.ev-head > .pl-line');
      if (line && line.scrollWidth > line.clientWidth + 1) return '方針の行が切れている';
      return { ok: true, detail: boxText(head) };
    }, { screen: z });
  });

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

  var FLASH_PRESETS = ['flash', 'alarm', 'scandal', 'guest', 'boom']; // 知らせが出ている見本（T-503 で scandal・guest、T-607 で boom を足した）
  function flatText(node) {
    return node ? node.textContent.replace(/[\u200b\u00ad]/g, '') : null;
  }

  // T-503 の完了条件3（H-051 (7)）：知らせの見本で、出ている知らせの名前と中身が、出どころ（ui.yearRun.state().flash）と、その view の
  // 値（不祥事は news.kindLabel・headline、急な話は guest.name・what、降板は trouble.kindLabel、予定のイベントは config のラベル）と同じ字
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
    var want = null;
    if (preset === 'scandal') want = { kind: 'alarm', key: 'news', name: v.news && v.news.kindLabel, sub: v.news && v.news.headline };
    else if (preset === 'guest') want = { kind: 'event', key: 'guest', name: v.guest && v.guest.name, sub: v.guest && v.guest.what };
    else if (preset === 'boom') want = { kind: 'event', key: 'news', name: v.news && v.news.kindLabel, sub: v.news && v.news.headline };
    else if (preset === 'alarm') want = { kind: 'alarm', key: 'trouble', name: v.trouble && v.trouble.kindLabel, sub: null };
    else want = { kind: 'event', key: 'budget', name: (Dopa.config.events.filter(function (e) { return e.key === 'budget'; })[0] || {}).label, sub: v.date.label };
    if (f.kind !== want.kind || f.key !== want.key) return '見本 ' + preset + ' の知らせが ' + f.kind + '・' + f.key + '（期待 ' + want.kind + '・' + want.key + '）';
    if (!want.name || name !== want.name) return '名前「' + name + '」が view の「' + want.name + '」と違う';
    if (want.sub !== null && sub !== want.sub) return '中身「' + sub + '」が view の「' + want.sub + '」と違う';
    return { ok: true, detail: f.kind + '「' + name + '」' + (sub ? '／「' + sub + '」' : '') };
  }, { screen: 'year' });

  // 知らせが出ているのは、年の進行の advance でイベントが開いたあと（phase が year でない）だけ。
  // 予定のイベントの知らせ（flash:event）の名前は、その phase の画面の名前と同じ（config.events のラベル）。
  // 勝手に起きたものは view から（降板・不祥事は赤い知らせ）。見本 flash は予算会議、見本 alarm はその日に勝手に起きた降板
  ui.registerSelfTest('年の進行：イベントの知らせの名前と色が、開いたイベントの view と合う', function (ctx) {
    var st = ui.app.state;
    var boxes = ctx.root.querySelectorAll('.y-flash');
    var preset = ctx.params && ctx.params.preset;
    if (st.phase === 'year') return (boxes.length === 0 && FLASH_PRESETS.indexOf(preset) < 0) || 'phase year なのに知らせが出ている（' + boxes.length + '個）';
    if (boxes.length !== 1) return 'phase ' + st.phase + ' なのに知らせが ' + boxes.length + '個';
    var box = boxes[0];
    var v = view();
    var kind = box.getAttribute('data-flash');
    var name = (box.querySelector('.y-flash-name') || {}).textContent;
    var sub = (box.querySelector('.y-flash-sub') || {}).textContent || '';
    if (box.getAttribute('data-flash-key') !== st.phase) return '知らせのキー ' + box.getAttribute('data-flash-key') + '（phase ' + st.phase + '）';
    var opened = null;
    (ui.app.events || []).forEach(function (e) { if (e.type === 'eventOpened') opened = e; });
    var want;
    var wantKind = 'event';
    if (opened && opened.random) {
      if (st.phase === 'trouble') {
        wantKind = 'alarm';
        want = v.trouble.kindLabel;
        var who = v.singers.filter(function (x) { return x.id === v.trouble.singerId; })[0];
        if (!who || sub.indexOf(who.name) < 0) return '降板の知らせに歌手の名前がない（' + sub + '）';
        if (opened.detail.singerId !== v.trouble.singerId) return 'eventOpened の歌手と view.trouble の歌手が違う';
      } else if (st.phase === 'news') {
        wantKind = v.news.kind === 'scandal' ? 'alarm' : 'event';
        want = v.news.kindLabel;
        if (sub !== v.news.headline) return 'ニュースの知らせの文が view.news.headline と違う';
      } else if (st.phase === 'guest') {
        want = v.guest.name;
      } else return '知らせの出ない勝手なイベント ' + st.phase;
      if (opened.key !== st.phase || opened.day !== st.day) return 'その日に開いた eventOpened でない（' + opened.key + '・' + opened.day + '日）';
    } else {
      if (opened && (opened.key !== st.phase || opened.random)) return 'eventOpened が予定のイベントでない';
      var ev = Dopa.config.events.filter(function (e) { return e.key === st.phase; })[0];
      want = ev && ev.label;
    }
    if (kind !== wantKind) return '知らせの色 ' + kind + '（期待 ' + wantKind + '）';
    if (name !== want) return '知らせの名前「' + name + '」（期待「' + want + '」）';
    if (preset === 'flash' && (st.phase !== 'budget' || kind !== 'event')) return '見本 flash が予算会議の知らせでない';
    if (preset === 'alarm' && (st.phase !== 'trouble' || kind !== 'alarm' || !opened || !opened.random)) return '見本 alarm が勝手に起きた降板の赤い知らせでない';
    if (preset === 'scandal' && (st.phase !== 'news' || v.news.kind !== 'scandal' || kind !== 'alarm' || !opened || !opened.random)) return '見本 scandal が勝手に起きた不祥事の赤い知らせでない';
    if (preset === 'guest' && (st.phase !== 'guest' || kind !== 'event' || !opened || !opened.random)) return '見本 guest が急な話の知らせでない';
    if (box.hasAttribute('data-primary') || box.hasAttribute('data-confirm')) return '知らせが主ボタンか2回押し';
    return { ok: true, detail: kind + '「' + name + '」' };
  }, { screen: 'year' });

  // T-607（PO の判断 (12)）：スポンサーの好調（view の notice.only）は、ニュースの画面へ移らない知らせだけの知らせ（hold）。
  // 知らせの増える額が view.news.delta と同じ字。好調でない知らせ（予定のイベント・不祥事・急な話・降板）は hold でない（その画面へ移って止める）
  ui.registerSelfTest('年の進行：好調の知らせは止めない形（hold）で、増える額が view と同じ。ほかの知らせは hold でない', function (ctx) {
    var f = ui.yearRun.state().flash;
    var box = ctx.root.querySelector('.y-flash');
    if (!f || !box) return (ctx.params && ctx.params.preset === 'boom') ? '見本 boom なのに知らせがない' : { ok: true, detail: '知らせなし' };
    var st = ui.app.state;
    var n = ui.notice.of(st);
    var want = !!n && st.phase === 'news' && f.key === 'news';
    if (f.hold !== want || box.hasAttribute('data-flash-hold') !== want) return 'hold ' + f.hold + '（期待 ' + want + '。phase ' + st.phase + '・notice ' + JSON.stringify(Dopa.engine.view(st).notice) + '）';
    if (ctx.params && ctx.params.preset === 'boom' && !want) return '見本 boom が知らせだけの知らせでない';
    if (!want) return { ok: true, detail: f.key + '（hold でない）' };
    var v = view();
    var d = box.querySelector('.y-flash-delta .delta');
    if (!d || d.textContent !== ui.fmt.delta(v.news.delta)) return '増える額「' + (d && d.textContent) + '」が ' + ui.fmt.delta(v.news.delta) + ' と違う';
    if (v.news.kind !== 'boom') return '知らせだけの知らせが好調でない（' + v.news.kind + '）';
    return { ok: true, detail: '好調 ' + d.textContent + '（' + n.holdSec + '秒で戻る）' };
  }, { screen: 'year' });

  // T-607：知らせだけの知らせ（hold）を押すと、ニュースの画面へ移らずに proceed を出して年の進行のまま（時刻を使わない。FX6）。
  // state が actions() の proceed を出したものと JSON で同じ。確かめたら state と知らせ（止めた静止画）を戻して描き直す。
  // H-065 (1)（T-702）：知らせが出た直後（ui.notice.tapGuardMs より前）のタップでは、知らせも地も閉じない
  ui.registerSelfTest('年の進行：好調の知らせを押すと、ニュースの画面へ移らずに proceed で年の進行が続く', function (ctx) {
    var f = ui.yearRun.state().flash;
    if (!f || !f.hold) return { ok: true, detail: '知らせだけの知らせでない（見ない）' };
    var saved = ui.app.state;
    var savedEvents = ui.app.events;
    var want = JSON.stringify(Dopa.engine.apply(saved, ui.findAction('proceed')).state);
    var got;
    var screen;
    var veil;
    var early = [];
    var guard = ui.notice.tapGuardMs;
    try {
      ['.y-flash', '.y-flash-veil'].forEach(function (sel) {
        tapAt(ctx.root.querySelector(sel), ui.yearRun.state().flash.shownAt + guard - 1);
        if (ui.app.state !== saved || !ctx.root.querySelector('.y-flash')) early.push(sel);
      });
      if (early.length) return '知らせが出た直後（' + (guard - 1) + 'ms）のタップで閉じた：' + early.join('・');
      tapAt(ctx.root.querySelector('.y-flash'), ui.yearRun.state().flash.shownAt + guard);
      got = ui.app.state;
      screen = ctx.root.getAttribute('data-screen');
      ui.app.state = saved;
      ui.app.events = savedEvents;
      ui.yearRun.freeze(Dopa.engine.view(saved), savedEvents);
      tapAt(ctx.root.querySelector('.y-flash-veil'), ui.yearRun.state().flash.shownAt + guard); // 地を押しても同じ
      veil = JSON.stringify(ui.app.state) === want && ctx.root.getAttribute('data-screen') === 'year';
    } finally {
      ui.app.state = saved;
      ui.app.events = savedEvents;
      ui.yearRun.freeze(Dopa.engine.view(saved), savedEvents);
    }
    if (JSON.stringify(got) !== want) return '押したあとの state が proceed を出したものと違う';
    if (screen !== 'year' || got.phase !== 'year') return '押したあと画面 ' + screen + '（phase ' + got.phase + '）';
    if (!veil) return '地を押しても年の進行に戻らない';
    if (!ui.yearRun.state().flash || !ui.yearRun.state().flash.hold) return '戻したあとに知らせがない';
    return { ok: true, detail: '知らせを押す・地を押す → year のまま（phase year）。出た直後の ' + guard + 'ms は閉じない' };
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
  // 画面を絞らずに登録する（全画面で動く。止める知らせ＝打診・本番・ケチ進行・不祥事などに目印が付かないことも見る）。
  // 全画面に共通の11項目（src/ui/selftest.js。tests/static/guards.test.js が数を見張る）には入れず、年の進行の自己テストのファイルに置いた

  // 目印（.screen[data-notice="hold"]）と「まもなく年の進行へ戻る」（本番の全員のあとは「まもなく結果へ進む」）の1行は、view の
  // notice.only が true で、phase が ui.notice.phases にあり、リールが止まっている画面にだけ付く。T-620 で phases に offer（打診のそろった
  // あと）・show（本番の全員のあと）・cut（ケチ進行で0以上に戻ったあと）を足した。notice が null の画面（打診のそろう前・本番の途中・
  // ケチ進行の0を割っているあいだ・不祥事・急な話・降板・結果など）には付かず、主ボタンで止まる。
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
    if (hints !== (want ? 1 : 0)) return '「まもなく年の進行へ戻る」の行が ' + hints + '個';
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
    if (!p || p.disabled) return '主ボタン（押せばすぐ戻る）が押せない';
    return { ok: true, detail: ui.app.state.phase + '：' + ms + 'ms で戻る（タイマー ' + st.ticking + '）' };
  });

  // 主ボタンを押さなくても proceed が出る仕組み（時刻を使わない形。FX6）：タイマーが呼ぶ ui.notice.fire() と、画面の地を押したとき、
  // それぞれ phase に合う画面（年の進行）へ移り、state が actions() の proceed を出したものと JSON で同じ。確かめたら state を戻して描き直す
  ui.registerSelfTest('知らせだけの画面は、主ボタンを押さなくても proceed で年の進行へ戻る（タイマーの関数と画面を押す）', function (ctx) {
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

  // ---- T-712：年の途中の知らせ（引退宣言・打診の前の活動自粛）と、履歴の目立つ行 ----
  // いまの state の直前の advance（ui.app.events）に知らせのイベントがあれば箱があり、中身（種類・歌手・字）が合う。なければ箱はない
  var MID_WORDS = { last: 'この番組がラストステージになる', away: 'ほかの場で最後を迎える。声がけ料は戻る', free: '最後の舞台は未定。打診で頼める', suspend: '今年は出られない。空いた枠は打診で埋める', lost: '今年は出られない。声がけ料は戻らない。空いた枠は打診で埋める' };
  function midWant() {
    return (ui.app.events || []).filter(function (e) { return e.type === 'retireAnnounced' || e.type === 'sponsorBroken' || (e.type === 'suspended' && e.before); });
  }
  function midProblem(root, want) {
    var items = root.querySelectorAll('.y-mid [data-mid-kind]');
    if (items.length !== want.length) return '知らせが ' + items.length + '件（イベントは ' + want.length + '件）';
    for (var i = 0; i < want.length; i++) {
      var e = want[i];
      if (e.type === 'sponsorBroken') { // T-714：撤退（社の名前・減った額・守れなかった約束）
        if (items[i].getAttribute('data-mid-sponsor') !== e.sponsorId || items[i].querySelector('.y-mid-label').textContent !== '撤退') return '撤退の知らせが違う';
        if (items[i].querySelector('.y-mid-name').textContent !== e.name || items[i].querySelector('.delta').textContent !== ui.fmt.delta(-e.amount) || items[i].querySelector('.y-mid-text').textContent.indexOf(e.text) < 0) return '「' + items[i].textContent + '」';
        continue;
      }
      var s = view().singers.filter(function (x) { return x.id === e.singerId; })[0];
      var word = e.type === 'suspended' ? (e.booked ? MID_WORDS.lost : MID_WORDS.suspend) : e.lastStage ? MID_WORDS.last : e.away ? MID_WORDS.away : MID_WORDS.free;
      if (items[i].getAttribute('data-mid-singer') !== e.singerId || flatText(items[i].querySelector('.y-mid-name')) !== s.name) return '歌手が違う';
      if (items[i].querySelector('.y-mid-label').textContent !== (e.type === 'suspended' ? '活動自粛' : '引退宣言')) return '種類の字が違う';
      if (flatText(items[i].querySelector('.y-mid-text')) !== word) return '「' + flatText(items[i].querySelector('.y-mid-text')) + '」（「' + word + '」のはず）';
      var tag = items[i].querySelector('.stag');
      if (!tag || tag.getAttribute('data-sid') !== s.id) return '歌手の印がない';
    }
    return null;
  }
  ui.registerSelfTest('年の進行：引退宣言・打診の前の活動自粛・スポンサーの撤退の知らせの箱が、イベントと同じ相手・同じ中身（見本 retire・suspend・broken）', function (ctx) {
    var preset = ctx.params && ctx.params.preset;
    var mine = preset === 'retire' || preset === 'suspend' || preset === 'broken';
    var box = ctx.root.querySelector('.y-mid');
    if (!mine) return !box || '知らせの見本でないのに箱が出ている';
    var want = midWant();
    if (want.length !== 1 || want[0].type !== { retire: 'retireAnnounced', suspend: 'suspended', broken: 'sponsorBroken' }[preset]) return '見本 ' + preset + ' のイベントが違う';
    var bad = midProblem(ctx.root, want);
    if (bad) return bad;
    if (ctx.root.querySelector('.y-flash')) return 'イベントの知らせと重なっている';
    var r = box.getBoundingClientRect();
    var b = ctx.root.querySelector('.actions').getBoundingClientRect();
    if (r.top < 0 || r.bottom > b.top) return '箱が全部は見えない';
    return { ok: true, detail: 'seed ' + ui.app.seed + '・' + view().year + '年目・' + (want[0].singerId || want[0].sponsorId) };
  }, { screen: 'year' });

  // 止めない：進める状態で描くとタイマーが入り、待ちは知らせの秒数より短くない。出た直後のタップでは閉じず、そのあとのタップで閉じて進みが続く
  ui.registerSelfTest('年の進行：年の途中の知らせは進みを止めず、知らせの秒数まで待つ。出た直後のタップでは閉じず、そのあとは1回で閉じる', function (ctx) {
    var preset = ctx.params && ctx.params.preset;
    if (preset !== 'retire' && preset !== 'suspend' && preset !== 'broken') return { ok: true, detail: '知らせの見本でない（見ない）' };
    if (!ui.still) return { ok: true, detail: '遊んでいるとき（見ない）' };
    var state = JSON.stringify(ui.app.state);
    var t = Dopa.config.timing;
    var want = ui.pace.wait(Math.max(t[view().period.key], t.noticeHold));
    try {
      ui.pace.reset(false);
      ui.show('year');
      var s = ui.yearRun.state();
      if (s.paused || !s.ticking || s.wait !== want) return '止まっているか、待ちが ' + s.wait + 'ms（期待 ' + want + 'ms）';
      tapAt(ctx.root.querySelector('.y-mid'), s.mid.shownAt + ui.notice.tapGuardMs - 1);
      if (!ctx.root.querySelector('.y-mid')) return '出た直後のタップで閉じた';
      tapAt(ctx.root.querySelector('.y-mid'), s.mid.shownAt + ui.notice.tapGuardMs);
      if (ctx.root.querySelector('.y-mid')) return 'タップで閉じない';
      s = ui.yearRun.state();
      if (!s.ticking || s.paused || s.wait !== ui.pace.wait(t[view().period.key])) return '閉じたあと、ふつうの待ちで進まない';
      if (JSON.stringify(ui.app.state) !== state) return '知らせの開け閉めで state が変わった';
    } finally {
      // 見本をもう一度作って元に戻す（箱は画面の中だけの状態なので）
      ui.yearRun.remid(preset);
    }
    return ctx.root.querySelector('.y-mid') ? { ok: true, detail: '止めずに ' + want + 'ms 待つ' } : '見本に戻らない';
  }, { screen: 'year' });

  // 回440-1：箱が2つでも「まもなく消える・タップで閉じる」が1回出て、全部見える。声がけした歌手の活動自粛には「声がけ料は戻らない」がある
  ui.registerSelfTest('年の進行：知らせが2つでも「まもなく消える・タップで閉じる」が1回出て、箱が全部見える', function (ctx) {
    var preset = ctx.params && ctx.params.preset;
    if (preset !== 'retire' && preset !== 'suspend') return { ok: true, detail: '知らせの見本でない（見ない）' };
    var saved = ui.app.events;
    var e = midWant()[0];
    var other = view().singers.filter(function (x) { return x.id !== e.singerId; })[0];
    var look = function (n) {
      var box = ctx.root.querySelector('.y-mid');
      if (box.querySelectorAll('.y-mid-item').length !== n) return '知らせが ' + n + 'つでない';
      if (box.innerText.split('まもなく消える・タップで閉じる').length !== 2) return n + 'つのとき、閉じ方の1行が1回でない';
      return box.getBoundingClientRect().bottom <= ctx.root.querySelector('.actions').getBoundingClientRect().top ? null : n + 'つのとき、箱が全部は見えない';
    };
    try {
      var bad = look(1);
      ui.app.events = [{ type: 'suspended', before: true, booked: true, singerId: other.id }, { type: 'suspended', before: true, booked: true, singerId: e.singerId }];
      ui.yearRun.remid();
      return bad || look(2) || midProblem(ctx.root, midWant()) || { ok: true, detail: '1つ・2つ' };
    } finally {
      ui.app.events = saved;
      ui.yearRun.remid();
    }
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
