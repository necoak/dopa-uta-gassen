// 画面内の自己テスト。URL に ?selftest を付けたときだけ動く（src/ui/boot.js の起動から呼ばれる）。
// 土台はドパ球（dopa-yakyu）の src/ui/selftest.js を移したもの（S-04）。全画面に共通の項目だけを置く。
// 画面ごとの項目は、画面のファイルか src/ui/selftest-*.js で ui.registerSelfTest を呼んで足す（ドパ拳 T-208）。
//
// 結果の書き方（tools/shot.mjs と tests/e2e/support.mjs が読む約束。docs/api.md 9節）
// - 実行中は html[data-selftest="running"]、終わると "pass"（全項目合格）か "fail"（1つでも不合格）
// - pre#selftest-result（hidden 属性付き。なければ body の最後に作る）に JSON を書く:
//   { screen, viewport: {width, height}, passed, failed, results: [{ name, ok, detail }] }
//
// 項目の足し方は src/ui/testapi.js（登録口 ui.registerSelfTest。本番の1枚にも入る）。
// このファイルは検査用の1枚（dist/index.test.html）にだけ入り、登録された項目（ui.selfTests）を走らせる。
//
// 画面側の目印
//   data-primary        : その画面でふつうに進む主ボタン
//   data-confirm        : 2回押しのボタン（引退する・勇退する・返上する・削除など取り返せない選択）。いちばん下には置かない（企画書 V1）
//   data-nowrap         : 1行で見せる文字（能力名など）。折れたら不合格
//   data-name           : 選手の名前。"clip" は末尾を「…」で省いてよい小さな枠
//   data-clip           : 中身を切る枠（overflow: hidden）。「はみ出しなし」が、中の物が縦に全部入っているかも見る
//   data-allow-overflow : この要素とその子孫は「はみ出し」の検査から外す（意図した飾りなど）
//   data-allow-scroll   : #app の中にこの属性があれば「縦に1画面に収まる」の検査を外す（名鑑など、縦に長い画面）
//   .scroll             : 中だけが縦に動く箱。箱の中の要素は「縦に1画面に収まる」で比べない（箱そのものは比べる）
//   ui.screenBusy       : 画面が分けて計算している途中なら、終わると解決する Promise を置く。自己テストはそれを待ってから測る
//   ui.screenSettle     : 短い間だけ見た目が変わっている途中なら、落ち着くと解決する Promise を置く。
//                         自己テストは全部終わったあと、結果を書く前にそれを待つ（スクリーンショットを落ち着いた見た目で撮る）
(function () {
  'use strict';
  var Dopa = (globalThis.Dopa = globalThis.Dopa || {});
  var ui = (Dopa.ui = Dopa.ui || {});

  // 登録された項目（src/ui/testapi.js の ui.registerSelfTest が溜める）
  var tests = (ui.selfTests = ui.selfTests || []);

  // 画面ごとの自己テスト（selftest-*.js）が使う小さな道具
  ui.T = {
    view: function () {
      return Dopa.engine.view(ui.app.state);
    },
    findBy: function (list, key, id) {
      for (var i = 0; i < (list || []).length; i++) if (list[i][key] === id) return list[i];
      return null;
    },
    all: function (root, sel) {
      return Array.prototype.slice.call(root.querySelectorAll(sel));
    },
    shown: function (n) {
      var r = n ? n.getBoundingClientRect() : null;
      return !!r && r.width > 0 && r.height > 0;
    },
    // 表示領域と .scroll の箱の中に、少しでも見えているか
    inView: function (node) {
      var r = node.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      if (r.top < -1 || r.bottom > window.innerHeight + 1) return false;
      var box = node.parentElement && node.parentElement.closest('.scroll');
      if (box) {
        var b = box.getBoundingClientRect();
        if (r.bottom <= b.top + 1 || r.top >= b.bottom - 1) return false;
      }
      return true;
    },
    text: function (box, sel) {
      var n = box.querySelector(sel);
      return n ? n.textContent : null;
    },
    stateText: function () {
      return JSON.stringify(ui.app.state);
    },
    // いまの遊び（state・イベント・シードなど）を残し、元に戻す関数を返す（描き直しは呼んだ側）
    keepPlay: function () {
      var app = ui.app;
      var keep = { state: app.state, events: app.events, seed: app.seed, live: app.live, record: app.record };
      return function () {
        Object.keys(keep).forEach(function (k) { app[k] = keep[k]; });
      };
    },
    preset: function (ctx) {
      return ctx.params && ctx.params.preset;
    },
    tapAt: function (node, at, ms) {
      var e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
      Object.defineProperty(e, 'timeStamp', { value: at + ms });
      node.dispatchEvent(e);
    },
    // 見えているボタンの下の端（見えていなければ null）。.scroll の箱の中のボタンは、箱の見えている範囲で切った下の端
    shownBottom: function (node) {
      var r = node.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return null;
      var box = node.parentElement && node.parentElement.closest('.scroll');
      var bottom = r.bottom;
      if (box) {
        var b = box.getBoundingClientRect();
        if (r.bottom <= b.top + 1 || r.top >= b.bottom - 1) return null;
        bottom = Math.min(r.bottom, b.bottom);
      }
      if (r.top < -1 || bottom > window.innerHeight + 1) return null;
      return bottom;
    },
    // いちばん下の行のボタン（押せないもの＝disabled も入れる）。live なら、シートの下（inert）のボタンは数えない
    lowestRow: function (root, live) {
      var list = [];
      var low = null;
      var nodes = root.querySelectorAll('button');
      for (var i = 0; i < nodes.length; i++) {
        var bottom = ui.T.shownBottom(nodes[i]);
        if (bottom === null || (live && nodes[i].closest('[inert]'))) continue;
        list.push({ node: nodes[i], bottom: bottom });
        if (low === null || bottom > low) low = bottom;
      }
      return list.filter(function (x) { return x.bottom >= low - 1; }).map(function (x) { return x.node; });
    },
  };

  // 誤差の許し（サブピクセルの丸め）
  var EPSILON_PX = 1;
  // detail に並べる違反の数の上限
  var MAX_LISTED = 5;

  function describe(node) {
    var s = node.tagName.toLowerCase();
    if (node.id) s += '#' + node.id;
    if (typeof node.className === 'string' && node.className.trim()) {
      s += '.' + node.className.trim().split(/\s+/).join('.');
    }
    var text = (node.textContent || '').replace(/\s+/g, ' ').trim();
    if (text) s += ' "' + (text.length > 16 ? text.slice(0, 16) + '…' : text) + '"';
    return s;
  }

  function isVisible(node) {
    if (node.closest('[hidden]')) return false;
    var style = getComputedStyle(node);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    var r = node.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  function listResult(bad, okDetail) {
    if (bad.length === 0) return { ok: true, detail: okDetail };
    var shown = bad.slice(0, MAX_LISTED).join(' / ');
    if (bad.length > MAX_LISTED) shown += ' ほか' + (bad.length - MAX_LISTED) + '件';
    return { ok: false, detail: shown };
  }

  // タップ領域の最小値は CSS の --tap-min から読む（数値を二か所に書かない）
  function tapMin() {
    var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--tap-min'));
    return isFinite(v) && v > 0 ? v : null;
  }

  // ---- 全画面に共通の項目 ----

  ui.registerSelfTest('起動エラーなし', function () {
    var html = document.documentElement;
    if (html.getAttribute('data-ready') !== 'error') return true;
    return 'data-error=' + html.getAttribute('data-error');
  });

  ui.registerSelfTest('起動が終わった', function () {
    return document.documentElement.getAttribute('data-ready') === '1' || 'html[data-ready] が 1 になっていません';
  });

  ui.registerSelfTest('画面が描かれた', function (ctx) {
    var root = ctx.root;
    if (!root) return '#app がありません';
    var unknown = root.getAttribute('data-screen-unknown');
    if (unknown !== null) return '知らない画面名です: ' + unknown;
    var want = ctx.params && ctx.params.screen;
    var got = root.getAttribute('data-screen');
    if (want && got !== want) return '画面が違います: 求めた ' + want + '、出たのは ' + got;
    if (root.children.length === 0) return '#app が空です';
    return { ok: true, detail: got };
  });

  ui.registerSelfTest('横スクロールなし', function () {
    var sw = document.documentElement.scrollWidth;
    var vw = window.innerWidth;
    return { ok: sw <= vw, detail: 'scrollWidth=' + sw + ' innerWidth=' + vw };
  });

  // 縦に1画面に収まっているかを調べ、問題の一覧を返す。
  // まず html の scrollHeight を表示領域の高さと比べる。画面の入れ物が高さを表示領域に合わせて
  // 中身を切る作り（overflow:hidden）だと、それだけでははみ出しが見えないので、
  // #app の中の要素の上端・下端も、#app の枠（と表示領域）と比べる。
  // .scroll（中だけが動く箱）と [data-allow-overflow] の中の要素は比べない（箱そのものは比べる）
  ui.fitProblems = function (root) {
    var bad = [];
    var html = document.documentElement;
    if (html.scrollHeight > window.innerHeight + EPSILON_PX) {
      bad.push('scrollHeight=' + html.scrollHeight + ' > innerHeight=' + window.innerHeight);
    }
    if (!root) return bad;
    var box = root.getBoundingClientRect();
    var style = getComputedStyle(root);
    var top = Math.max(0, box.top + (parseFloat(style.borderTopWidth) || 0)) - EPSILON_PX;
    var bottom = Math.min(window.innerHeight, box.bottom - (parseFloat(style.borderBottomWidth) || 0)) + EPSILON_PX;
    var nodes = root.querySelectorAll('*');
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (node.parentElement && node.parentElement.closest('.scroll')) continue;
      if (node.closest('[data-allow-overflow]') || !isVisible(node)) continue;
      var r = node.getBoundingClientRect();
      if (r.bottom > bottom || r.top < top) {
        bad.push(describe(node) + ' 縦位置 ' + Math.round(r.top) + '〜' + Math.round(r.bottom) + '（枠 ' + Math.round(top) + '〜' + Math.round(bottom) + '）');
      }
    }
    return bad;
  };

  ui.registerSelfTest('縦に1画面に収まる', function (ctx) {
    var sh = document.documentElement.scrollHeight;
    var vh = window.innerHeight;
    var detail = 'scrollHeight=' + sh + ' innerHeight=' + vh;
    if (ctx.root && ctx.root.querySelector('[data-allow-scroll]')) return { ok: true, detail: detail + '（スクロール許可の画面）' };
    return listResult(ui.fitProblems(ctx.root), detail + '、要素はすべて #app の枠の中');
  });

  // 中身を切る枠（[data-clip]。overflow: hidden）の内側に、中の物が縦に全部入っているか。悪ければその文（出演交渉のスロットの札）
  function clipProblem(box) {
    var cs = getComputedStyle(box);
    var q = box.getBoundingClientRect();
    var top = q.top + (parseFloat(cs.borderTopWidth) || 0) - 0.5;
    var bottom = q.bottom - (parseFloat(cs.borderBottomWidth) || 0) + 0.5;
    var nodes = box.hasAttribute('data-clip') ? box.querySelectorAll('*') : [];
    for (var i = 0; i < nodes.length; i++) {
      var r = nodes[i].getBoundingClientRect();
      if (isVisible(nodes[i]) && (r.bottom > bottom || r.top < top)) return describe(nodes[i]) + ' が枠の' + (r.bottom > bottom ? '下で ' + (r.bottom - bottom).toFixed(1) : '上で ' + (top - r.top).toFixed(1)) + 'px 切れている';
    }
    return null;
  }

  ui.registerSelfTest('はみ出しなし', function (ctx) {
    var root = ctx.root;
    var box = root.getBoundingClientRect();
    var left = Math.max(0, box.left) - EPSILON_PX;
    var right = Math.min(window.innerWidth, box.right) + EPSILON_PX;
    var bad = [];
    var nodes = root.querySelectorAll('*');
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (node.closest('[data-allow-overflow]') || !isVisible(node)) continue;
      var r = node.getBoundingClientRect();
      if (r.left < left || r.right > right) {
        bad.push(describe(node) + ' 横位置 ' + Math.round(r.left) + '〜' + Math.round(r.right));
        continue;
      }
      // 中身（文字など）が要素の幅に収まっていない（名前を「…」で省いたものは除く）
      if (node instanceof HTMLElement && node.clientWidth > 0 && node.scrollWidth > node.clientWidth + EPSILON_PX && !nameClipped(node)) {
        bad.push(describe(node) + ' 中身の幅 ' + node.scrollWidth + ' > ' + node.clientWidth);
      }
    }
    Array.prototype.forEach.call(root.querySelectorAll('[data-clip]'), function (n) {
      var cut = clipProblem(n);
      if (cut) bad.push(cut);
    });
    return listResult(bad, '枠 ' + Math.round(box.left) + '〜' + Math.round(box.right));
  });

  // 小さな枠の選手の名前（[data-name="clip"]）を末尾の「…」で省いている（入れ物の中に収めている）か。
  // 大きな見出し（fit）は全部を見せる約束なので、省いていたら問題として数える
  function nameClipped(node) {
    if (node.getAttribute('data-name') !== 'clip') return false;
    var cs = getComputedStyle(node);
    return cs.textOverflow === 'ellipsis' && cs.overflowX !== 'visible';
  }

  // 折れているか：行の箱が2つ以上ある（インライン）か、中身の高さ（枠と余白を除く）が1行分（line-height。normal は字の大きさの
  // 1.25倍とみなす）の LINE_SLACK 倍を超える。折れていれば「高さ Npx（1行 Mpx）」、折れていなければ ''
  function broken(node, cs) {
    var line = parseFloat(cs.lineHeight);
    if (!isFinite(line)) line = (parseFloat(cs.fontSize) || 16) * 1.25;
    var inner = node.getBoundingClientRect().height;
    ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].forEach(function (k) { inner -= parseFloat(cs[k]) || 0; });
    var boxes = cs.display === 'inline' ? node.getClientRects().length : 1;
    return boxes > 1 || inner > line * LINE_SLACK + EPSILON_PX ? ' 高さ ' + Math.round(inner) + 'px（1行 ' + Math.round(line) + 'px）' : '';
  }

  // 名前の折れ（?name=long の見本で確かめる。docs/api.md 9節）：[data-name] の要素のうち、2行以上になっているもの・
  // 枠（親の要素）からはみ出しているもの・中身が要素の幅に収まっていないもの（「…」で省いたものは除く）の一覧
  ui.nameFitProblems = function (root) {
    var bad = [];
    var nodes = root ? root.querySelectorAll('[data-name]') : [];
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (!isVisible(node)) continue;
      var cs = getComputedStyle(node);
      var b = broken(node, cs);
      if (b) bad.push(describe(node) + ' 2行' + b);
      var r = node.getBoundingClientRect();
      var box = node.parentElement.getBoundingClientRect();
      if (r.left < box.left - EPSILON_PX || r.right > box.right + EPSILON_PX) bad.push(describe(node) + ' 枠の外');
      else if (cs.display !== 'inline' && node.scrollWidth > node.clientWidth + EPSILON_PX && !nameClipped(node)) {
        bad.push(describe(node) + ' 中身の幅 ' + node.scrollWidth + ' > ' + node.clientWidth);
      }
    }
    return bad;
  };

  ui.registerSelfTest('名前が1行で枠に収まる', function (ctx) {
    var n = ctx.root ? ctx.root.querySelectorAll('[data-name]').length : 0;
    return listResult(ui.nameFitProblems(ctx.root), n + '個');
  });

  // 1行で見せるべき文字（能力名など。目印は data-nowrap）が折り返していないかを調べ、問題の一覧を返す。
  // 「はみ出しなし」は枠の外に出たものしか見つけられず、狭い枠で1文字ずつ折れた崩れを見逃すので、別に調べる。
  // 折れたかどうかは broken（上）
  var NOWRAP_SELECTOR = '[data-nowrap]';
  var LINE_SLACK = 1.5;
  ui.nowrapProblems = function (root) {
    var bad = [];
    if (!root) return bad;
    var nodes = root.querySelectorAll(NOWRAP_SELECTOR);
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (!isVisible(node)) continue;
      var b = broken(node, getComputedStyle(node));
      if (b) bad.push(describe(node) + b);
    }
    return bad;
  };

  ui.registerSelfTest('1行の文字が折れていない', function (ctx) {
    var count = ctx.root ? ctx.root.querySelectorAll(NOWRAP_SELECTOR).length : 0;
    return listResult(ui.nowrapProblems(ctx.root), count + '個');
  });

  // 企画書 V1：いちばん下のボタンは「2回押しの確かめが要らない、その画面でふつうに進むボタン」。
  // 片手でスマホの下を連打していると最下段を踏むので、そこに引退・勇退・返上・削除のような取り返せない行動を置かない。
  //
  // 数え方：いまの画面の、表示領域に入っていて押せるボタンのうち、いちばん下の行にあるものを見る
  // （スクロールする箱の中のカードは、表示領域からはみ出していれば見ない）。それが2回押しのボタン（[data-confirm]）なら問題。
  // ただし、その画面の主ボタン（[data-primary]）自身の確かめは数えない。
  // 2回押しのボタンには必ず [data-confirm] を付ける
  var BTN_SELECTOR = 'button, [role="button"]';
  ui.bottomActionProblems = function (root) {
    var bad = [];
    if (!root) return bad;
    var nodes = root.querySelectorAll(BTN_SELECTOR);
    var lowest = null;
    var list = [];
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (!isVisible(node) || node.disabled || node.getAttribute('aria-disabled') === 'true') continue;
      var r = node.getBoundingClientRect();
      // 画面に出ていない（スクロールする箱の中で切れている）ボタンは、指が届く「いちばん下」ではない
      if (r.bottom > window.innerHeight + EPSILON_PX || r.top < -EPSILON_PX) continue;
      list.push({ node: node, bottom: r.bottom });
      if (lowest === null || r.bottom > lowest) lowest = r.bottom;
    }
    if (lowest === null) return bad;
    list.forEach(function (x) {
      if (x.bottom < lowest - EPSILON_PX) return; // いちばん下の行だけを見る
      if (!x.node.hasAttribute('data-confirm')) return;
      if (x.node.hasAttribute('data-primary')) return; // 主ボタン自身の確かめ
      bad.push('いちばん下が2回押しのボタン: ' + describe(x.node));
    });
    return bad;
  };

  ui.registerSelfTest('いちばん下のボタンが主ボタン（V1）', function (ctx) {
    var problems = ui.bottomActionProblems(ctx.root);
    if (problems.length) return listResult(problems, '');
    var nodes = ctx.root ? ctx.root.querySelectorAll(BTN_SELECTOR) : [];
    var low = null;
    for (var i = 0; i < nodes.length; i++) {
      if (!isVisible(nodes[i]) || nodes[i].disabled) continue;
      var r = nodes[i].getBoundingClientRect();
      if (r.bottom > window.innerHeight + EPSILON_PX || r.top < -EPSILON_PX) continue;
      if (low === null || r.bottom > low.bottom) low = { bottom: r.bottom, node: nodes[i] };
    }
    return { ok: true, detail: low ? 'いちばん下は「' + (low.node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 20) + '」' : 'ボタンなし' };
  });

  ui.registerSelfTest('タップ領域が最小値以上', function (ctx) {
    var min = tapMin();
    if (min === null) return 'CSS 変数 --tap-min が読めません';
    var sel = 'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [data-tap]';
    var nodes = ctx.root.querySelectorAll(sel);
    var bad = [];
    var count = 0;
    for (var i = 0; i < nodes.length; i++) {
      if (!isVisible(nodes[i])) continue;
      count++;
      var r = nodes[i].getBoundingClientRect();
      if (r.width + EPSILON_PX < min || r.height + EPSILON_PX < min) {
        bad.push(describe(nodes[i]) + ' ' + Math.round(r.width) + '×' + Math.round(r.height));
      }
    }
    return listResult(bad, count + '個、最小 ' + min + 'px');
  });

  // 文字の大きさ（企画書 U6）：最小は CSS の --fs-min（12px）。じかに文字を持つ見えている要素を全部見る
  function fsMin() {
    var v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--fs-min'));
    return isFinite(v) && v > 0 ? v : null;
  }

  ui.registerSelfTest('文字が最小の大きさ以上（U6）', function (ctx) {
    var min = fsMin();
    if (min === null) return 'CSS 変数 --fs-min が読めません';
    var nodes = ctx.root.querySelectorAll('*');
    var bad = [];
    var count = 0;
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var hasText = false;
      for (var c = node.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3 && c.nodeValue.trim()) { hasText = true; break; }
      }
      if (!hasText || !isVisible(node)) continue;
      count++;
      var size = parseFloat(getComputedStyle(node).fontSize);
      if (size + 0.01 < min) bad.push(describe(node) + ' ' + size + 'px');
    }
    return listResult(bad, count + '個、最小 ' + min + 'px');
  });

  // ---- 字が切れていないか（回440-1。画面ごとの自己テストが使う） ----
  // 名簿でいちばん長い名前（はじめの名簿と、デビューする歌手のグループ名のいちばん長い組み合わせ）
  ui.longestNames = function () {
    var by = function (a, b) { return b.length - a.length; };
    var g = Dopa.config.names.group;
    var first = Dopa.config.singer.stars.map(function (x) { return x.name; }).sort(by);
    var pat = g.patterns.slice().sort(by)[0];
    var made = pat.replace('{h}', g.head.slice().sort(by)[0]).replace('{t}', g.tail.slice().sort(by)[0]);
    return { roster: first, made: made };
  };
  // 1行の字が「…」になっているか（scrollWidth は1px に丸められて、1px 未満の切れを見逃すので、字の幅を測る）
  ui.textCut = function (node) {
    var g = document.createRange();
    g.selectNodeContents(node);
    return g.getBoundingClientRect().width > node.getBoundingClientRect().width + 0.01;
  };
  // 終わりのある動き（入れかわりの回転・決定の拡大など）のうち、まだ動いているもの。終わらない動き（点滅など）は数えない
  function moving(root) {
    return root.getAnimations({ subtree: true }).filter(function (a) {
      return a.playState === 'running' && isFinite(a.effect.getComputedTiming().endTime);
    });
  }
  // 動きを終わりまで進めてから測る（回455-1）：項目の中で押して描き直した直後の、大きさと場所を測る前に呼ぶ。測る側だけの道具で、
  // 画面の演出は変えない（終わったあとの形＝プレイヤーが読んで押す形を測る。演出が残したままにした形は、そのまま不合格になる）
  ui.endMotion = function (root) {
    moving(root).forEach(function (a) { a.finish(); });
  };
  // 歌手の札（.sc・.bk-play）の中の字が、札と行からはみ出さず、互いに重ならないか（出演交渉・打診。T-719 で selftest-booking.js から移した）。悪ければその文
  ui.cardProblem = function (cell) {
    var shown = function (n) { var r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    var q = cell.getBoundingClientRect();
    if (q.bottom > cell.closest('[data-row]').getBoundingClientRect().bottom + 1) return cell.textContent + ' の札が行からはみ出す';
    var parts = Array.prototype.filter.call(cell.querySelectorAll('.fitn, .sc-cap, .sc-big, .sc-sub, .sc-tags > *, .bk-play-body'), shown).map(function (n) { return { t: n.textContent, r: n.getBoundingClientRect() }; });
    for (var m = 0; m < parts.length; m++) {
      if (parts[m].r.bottom > q.bottom + 0.5 || parts[m].r.top < q.top - 0.5) return '「' + parts[m].t + '」が札からはみ出す（' + Math.round(parts[m].r.bottom - q.bottom) + 'px）';
      for (var n = m + 1; n < parts.length; n++) {
        var x = Math.min(parts[m].r.right, parts[n].r.right) - Math.max(parts[m].r.left, parts[n].r.left);
        var y = Math.min(parts[m].r.bottom, parts[n].r.bottom) - Math.max(parts[m].r.top, parts[n].r.top);
        if (x > 1 && y > 2) return '「' + parts[m].t + '」と「' + parts[n].t + '」が ' + Math.round(y) + 'px 重なる';
      }
    }
    // スロットの札：目・結果・顔が、枠の内側で切れていない（枠は overflow: hidden なので、はみ出した分は見えない）
    var cut = clipProblem(cell);
    if (cut) return cut;
    // 印（指名・約束）は、顔・大きい数・小さい字（どちらも字の幅で測る）に重ならない
    var mark = cell.querySelector('.sc-mark');
    if (!mark) return null;
    var a = mark.getBoundingClientRect();
    var f = cell.querySelector('.sface').getBoundingClientRect();
    if (a.left < f.right && a.right > f.left && a.top < f.bottom && a.bottom > f.top) return '「' + mark.textContent + '」が顔に重なる（' + cell.textContent + '）';
    var hit = Array.prototype.filter.call(cell.querySelectorAll('.sc-cap, .sc-big, .sc-sub'), function (k) {
      var g = document.createRange();
      g.selectNodeContents(k);
      var b = g.getBoundingClientRect();
      return a.right > b.left + 0.5 && a.left < b.right && a.bottom > b.top + 3 && a.top < b.bottom - 3;
    })[0];
    return hit ? '「' + mark.textContent + '」が「' + hit.textContent + '」に重なる（' + cell.textContent + '）' : null;
  };
  // 見出しの約束（[data-demand]。ui.demandLine）：出ている約束が足りているなら「✓」が見える（幅320 でも色だけにしない。H-078）。悪ければその文
  ui.demandHidden = function (node) {
    var ok = node.querySelector('.bk-dm-ok');
    var seen = function (n) { var r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.right <= window.innerWidth; };
    return ok && node.getClientRects().length && !seen(ok) ? '「' + node.textContent + '」の「✓」が見えない' : null;
  };
  // engine.view の戻りを change(v) で直した形で fn を走らせる（state は変えない。終わったら必ず元に戻す。描き直しは呼んだ側）
  ui.withView = function (change, fn) {
    var real = Dopa.engine.view;
    Dopa.engine.view = function (state) {
      var v = JSON.parse(JSON.stringify(real(state)));
      change(v);
      return v;
    };
    try {
      return fn();
    } finally {
      Dopa.engine.view = real;
    }
  };

  // ---- 実行 ----

  // 画面が分けて計算している途中なら（ui.screenBusy に Promise を置く。バランス検証など）、終わるのを待ってから測る。
  // 待つのは BUSY_WAIT_MS まで（それを過ぎたら待たずに測り、画面の自己テストが「終わっていない」と書く）
  var BUSY_WAIT_MS = 8000;
  function waitBusy() {
    var busy = ui.screenBusy;
    if (!busy || typeof busy.then !== 'function') return null;
    return Promise.race([busy, new Promise(function (resolve) { setTimeout(resolve, BUSY_WAIT_MS); })]).then(nextFrame);
  }

  // 終わりの見た目に落ち着くのを待つ（ui.screenSettle：選択のボタンの受け付け待ちなど、短い間だけ見た目が変わるもの）。
  // 自己テストが描き直したあとに待ってから結果を書くので、スクリーンショットは落ち着いた見た目で撮れる。待つのは SETTLE_WAIT_MS まで
  var SETTLE_WAIT_MS = 2000;
  function waitSettle() {
    var settle = ui.screenSettle;
    if (!settle || typeof settle.then !== 'function') return null;
    return Promise.race([settle, new Promise(function (resolve) { setTimeout(resolve, SETTLE_WAIT_MS); })]).then(nextFrame);
  }

  // 開いた直後の動きが終わるのを待つ（回455-1）。待つのは SETTLE_WAIT_MS まで
  function waitMotion() {
    var root = document.getElementById('app');
    var list = root ? moving(root) : [];
    if (!list.length) return null;
    var ends = list.map(function (a) { return a.finished.catch(function () {}); }); // 描き直しで消えた動きも、終わったのと同じ
    return Promise.race([Promise.all(ends), new Promise(function (resolve) { setTimeout(resolve, SETTLE_WAIT_MS); })]).then(nextFrame);
  }

  function nextFrame() {
    return new Promise(function (resolve) {
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(function () { resolve(); });
      else setTimeout(resolve, 16);
    });
  }

  function normalize(value) {
    if (value === true) return { ok: true, detail: '' };
    if (value === false || value === undefined || value === null) return { ok: false, detail: '' };
    if (typeof value === 'string') return { ok: false, detail: value };
    if (typeof value === 'object' && 'ok' in value) {
      return { ok: !!value.ok, detail: value.detail === undefined ? '' : String(value.detail) };
    }
    return { ok: false, detail: '戻り値の形が違います: ' + String(value) };
  }

  function write(state, summary) {
    var html = document.documentElement;
    html.setAttribute('data-selftest', state);
    if (!summary) return;
    var pre = document.getElementById('selftest-result');
    if (!pre) {
      pre = document.createElement('pre');
      pre.id = 'selftest-result';
      pre.hidden = true;
      document.body.appendChild(pre);
    }
    pre.textContent = JSON.stringify(summary);
  }

  // FX7（T-503 の完了条件4。宿題 H-049 (6)）：見本・?screen=・起動の直後・自己テストでは、音も振動も「求めない」。鳴らさなかった理由が
  // still（見本）でも、ui.sound.log・ui.vibe.log に行があれば落とす（画面ごとの FX7 の項目には、played・done だけを見るものがあり、
  // 見本の中で求めた行を捕まえなかった）。全部の項目のあとに1回だけ見るので、自己テストの中で求めた行も捕まえる
  var QUIET_NAME = 'FX7：見本と自己テストのあいだに、音も振動も求めていない（全部の項目のあと）';
  function quietCheck() {
    var bad = [];
    var snd = (ui.sound && ui.sound.log) || [];
    var vib = (ui.vibe && ui.vibe.log) || [];
    if (snd.length) bad.push('音の記録 ' + snd.length + '件（' + snd.slice(0, MAX_LISTED).map(function (e) { return e.name + '・' + (e.played ? '鳴らした' : e.why); }).join('、') + '）');
    if (vib.length) bad.push('振動の記録 ' + vib.length + '件（' + vib.slice(0, MAX_LISTED).map(function (e) { return e.name; }).join('、') + '）');
    return bad.length ? { ok: false, detail: bad.join(' / ') } : { ok: true, detail: '音・振動の記録 0件' };
  }

  ui.runSelfTest = function () {
    write('running');
    var root = document.getElementById('app');
    var ctx = { screen: root ? root.getAttribute('data-screen') : null, root: root, params: ui.params || {} };
    var results = [];

    // 文字の読み込みと配置が落ち着いてから測る
    var ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    return ready
      .then(nextFrame)
      .then(nextFrame)
      .then(waitBusy)
      .then(waitMotion)
      .then(function () {
        var chain = Promise.resolve();
        tests.forEach(function (t) {
          if (t.screen && t.screen !== ctx.screen) return;
          chain = chain.then(function () {
            return Promise.resolve()
              .then(function () { return t.fn(ctx); })
              .then(normalize, function (e) {
                return { ok: false, detail: '例外: ' + (e && e.message ? e.message : String(e)) };
              })
              .then(function (r) {
                results.push({ name: t.name, ok: r.ok, detail: r.detail });
              });
          });
        });
        // 全部の項目のあと：見本・自己テストのあいだに音と振動を求めていない（FX7。T-503 の完了条件4＝H-049 (6)）
        return chain.then(function () {
          results.push(Object.assign({ name: QUIET_NAME }, quietCheck()));
        });
      })
      .then(waitSettle)
      .then(function () {
        var failed = results.filter(function (r) { return !r.ok; }).length;
        var summary = {
          screen: ctx.screen,
          viewport: { width: window.innerWidth, height: window.innerHeight },
          passed: results.length - failed,
          failed: failed,
          results: results,
        };
        write(failed === 0 && results.length > 0 ? 'pass' : 'fail', summary);
        return summary;
      })
      .catch(function (e) {
        var summary = {
          screen: ctx.screen,
          viewport: { width: window.innerWidth, height: window.innerHeight },
          passed: 0,
          failed: 1,
          results: results.concat([{ name: '自己テストの実行', ok: false, detail: String(e && e.message ? e.message : e) }]),
        };
        write('fail', summary);
        return summary;
      });
  };
})();
