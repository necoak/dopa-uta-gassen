// ドパ歌の画面の土台：起動、画面の切りかえ、見本の登録（T-203）。仮の進め方は T-210 でなくした（全部の phase に画面がある）。
// UI はゲームのルールを持たない（CLAUDE.md「コードの決まり」）。Dopa.engine の create / apply / view / actions を呼び、
// 返ってきた状態とイベントを描くだけ。出す操作は actions() が出したオブジェクトをそのまま apply に渡す（docs/api.md 3節）。
//
// 画面の作りの形（T-203 で決めた。あとの画面のタスクはこれに合わせる）
// - 画面は src/ui/screen-<名前>.js に置き、読み込みのときに ui.defineScreen(名前, 定義) で土台に登録する
//   （いくつかの画面を1ファイルにまとめてよい）。画面の名前は phase の名前と同じ（docs/api.md 4節。title だけ phase がない）
// - 定義：{ render(root, ctx), presets: { 見本名: function (seed) { app.state を作り true を返す } },
//          open(seed)（?screen=名前 を見本なしで開いたときの状態。なければ 1年目の4月1日）, leave()（画面を離れるとき。タイマーを止める） }
// - 画面の CSS は src/styles/<名前>.css、自己テストは src/ui/selftest-<名前>.js（検査用の1枚にだけ入る）。
//   どちらも order.json に足す。画面の順（listScreens）は order.json に載せた順
// - 見本は ui.findSeed（決まった範囲のシードを順に試す）と ui.drive（決まった操作で進める）で作る（docs/api.md 9節、UC5）
// - 操作は ui.act(action) で出し、そのあと ui.route() を呼ぶと、phase に合う画面へ切りかわる
// - 保存（T-304。docs/api.md 8.1節）：ui.act が yearStarted で続き（run）を、gameOver で最高記録を書く（ui.store）。
//   遊んでいるプレイ（ui.startGame・ui.resumeGame で始めたもの。保存してよい起動だけ）で、エンジンの呼び出しが例外を投げたら、
//   続きを消してタイトルに戻す（ui.abandon。D-052 (1)。壊れた続きで「続きから」が毎回止まらないように）。
//   操作が断られた（rejected）ときはタイトルに戻すが、続きは消さない（D-053 (1)。T-306）
(function () {
  'use strict';
  var Dopa = (globalThis.Dopa = globalThis.Dopa || {});
  var ui = (Dopa.ui = Dopa.ui || {});
  var doc = globalThis.document;

  var DEFAULT_SEED = 1; // 見本と ?screen= で開くときのシード（ゲームの数値ではない）
  var DRIVE_CAP = 20000; // 見本を作るときに1回に出す操作の上限（止まらない作りの見張り。ゲームの数値ではない）
  // 見本を作るときに、year 以外の phase で出す操作の決め方（docs/api.md 9.5節。見本の作り方だけが使う。遊んでいる道では使わない）。
  // T-203〜T-209 の「仮の進め方」（まだ画面のない phase をこれで進めた）は、T-210 で全部の phase に画面ができたのでなくした
  var PRESET_POLICY = 'balanced';

  var defs = {}; // 画面の定義（ui.defineScreen）
  var order = []; // 画面の名前（登録の順）
  // live：遊んでいるプレイ（ui.startGame・ui.resumeGame）なら true。見本と ?screen= で作った state は false。
  // abandoned：壊れたプレイを捨ててタイトルに戻したときの例外の文（ui.abandon。確かめる人が読む。なければ null）
  // record：終わりに着いたとき（gameOver）の最高記録の更新の知らせ { state, prev, years, rating }（T-408。docs/api.md 8.2節。なければ null）
  var app = { state: null, events: [], screen: null, seed: null, live: false, abandoned: null, record: null };
  var rendering = 0; // 画面を描いている途中（show の中）なら 1 以上。そのあいだの例外は show が受ける

  // ---- 画面の登録（tools/shot.mjs と e2e が読む。docs/api.md 9節） ----
  ui.defineScreen = function (name, def) {
    if (defs[name]) throw new Error('defineScreen: 同じ名前の画面が2つあります: ' + name);
    defs[name] = def;
    order.push(name);
  };
  ui.listScreens = function () {
    return order.slice();
  };
  ui.listPresets = function () {
    var out = [];
    order.forEach(function (name) {
      Object.keys(defs[name].presets || {}).forEach(function (p) {
        out.push({ screen: name, preset: p });
      });
    });
    return out;
  };

  // ---- 道具 ----
  function el(tag, attrs, children) {
    var node = doc.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'text') node.textContent = v;
        else if (k === 'class') node.className = v;
        else if (k === 'onclick') node.addEventListener('click', v);
        else node.setAttribute(k, v === true ? '' : v);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      node.appendChild(typeof c === 'string' ? doc.createTextNode(c) : c);
    });
    return node;
  }
  ui.el = el;

  // 数の見せ方（丸めの桁は config。docs/api.md 7節「丸めて見せる桁は config に置く」）
  ui.fmt = {
    // 負の数のマイナスは「−」（U+2212。delta・points と同じ字。T-306）。正の数と0は前と同じ。
    // 丸めると 0 になる負の数（-0.04 など）は符号を付けず「0.0億円」にする（T-402。宿題 H-045）
    money: function (v) {
      var s = Number(v).toFixed(Dopa.config.money.decimals);
      if (/^-0(\.0*)?$/.test(s)) s = s.slice(1);
      return s.replace(/^-/, '−') + '億円';
    },
    delta: function (v) {
      var s = Math.abs(Number(v)).toFixed(Dopa.config.money.decimals) + '億円';
      return (v > 0 ? '+' : v < 0 ? '−' : '±') + s;
    },
    rating: function (v) {
      return Number(v).toFixed(Dopa.config.rating.decimals) + '%';
    },
    // 視聴率の差（「+1.0pt」「−1.0pt」「±0.0pt」）。T-205 の screen-meeting.js の points を、T-210 でここに移した（budget・result が使う）
    points: function (v) {
      var s = Math.abs(Number(v)).toFixed(Dopa.config.rating.decimals) + 'pt';
      return (v > 0 ? '+' : v < 0 ? '−' : '±') + s;
    },
  };

  function params() {
    try {
      return new globalThis.URLSearchParams(globalThis.location ? globalThis.location.search : '');
    } catch (e) {
      return new globalThis.URLSearchParams('');
    }
  }

  // イベントの画面に共通の見出し（T-205）：何年目と日付、画面の名前、予算の残り、ひとことの説明。
  // 予算の残りは view.budget.left をそのまま出す（決まる前は「未定」）。
  // policy（T-611。演出の発注・曲順）：日付の行の代わりに、今年の方針の1行（ui.policyLine）を幅いっぱいに出す（高さは同じ）
  ui.eventHead = function (v, title, desc, policy) {
    var b = v.budget;
    return el('header', { class: 'ev-head' + (policy ? ' with-policy' : '') }, [
      policy ? ui.policyLine(v) : null,
      el('div', { class: 'ev-top' }, [
        el('div', { class: 'ev-title' }, [
          policy ? null : el('p', { class: 'ev-kicker', 'data-nowrap': true, text: v.year + '年目　' + v.date.label }),
          el('h2', { 'data-nowrap': true, text: title }),
        ]),
        el('div', { class: 'ev-budget' }, [
          el('span', { class: 'ev-label', 'data-nowrap': true, text: policy ? '残り' : '予算 残り' }),
          el('strong', { class: 'ev-left' + (b.decided && b.left < 0 ? ' neg' : ''), 'data-nowrap': true, text: b.decided ? ui.fmt.money(b.left) : '未定' }),
        ]),
      ]),
      desc ? el('p', { class: 'ev-desc' }, [].concat(desc)) : null,
    ]);
  };

  // 日本語の文を、行を折ってよい切れ目（句読点のあと・漢字やカタカナのあとの助詞1字のあと）で区切り、区切りごとに
  // 折れない箱（.phrase。screens.css）にして返す。狭い幅で「ヒッ／ト！」「ギャ／ラ」のように語の途中で折れないようにする
  // （T-307。宿題 H-041 の (1)・D-054 (2)）。見た目のための区切りで、文の中身は変えない（つなげると元の文と同じ）。
  // 1つの区切りが1行より長いときは、その区切りの中で折れる（max-width）
  var PHRASE_END = '。、！？・）';
  var PHRASE_PARTICLE = 'のがでをにはともへ';
  function isKana(ch) {
    return ch >= 'ぁ' && ch <= 'ゟ';
  }
  ui.phraseParts = function (text) {
    var s = String(text);
    var parts = [];
    var start = 0;
    for (var i = 0; i < s.length - 1; i++) {
      var ch = s.charAt(i);
      // 区切りの字が続くとき（「（30%）。」）は、最後の字のうしろで切る（行の頭に「。」が来ないように）
      var cut = (PHRASE_END.indexOf(ch) >= 0 && PHRASE_END.indexOf(s.charAt(i + 1)) < 0) ||
        (PHRASE_PARTICLE.indexOf(ch) >= 0 && i > 0 && !isKana(s.charAt(i - 1)) && !isKana(s.charAt(i + 1)) && PHRASE_END.indexOf(s.charAt(i + 1)) < 0);
      if (cut) {
        parts.push(s.slice(start, i + 1));
        start = i + 1;
      }
    }
    parts.push(s.slice(start));
    return parts;
  };
  ui.phrases = function (text) {
    return ui.phraseParts(text).map(function (p) { return el('span', { class: 'phrase', text: p }); });
  };

  // 選ぶカードの額の欄（T-306）。short（払えない＝view の canPick が false）なら、額の下に「予算が足りない」を添える
  // （docs/mock/screen-flow.html の演出の発注。plan の司会と stage の演出が使う。見た目は screens.css の .pick-price）
  ui.pickCost = function (text, short) {
    var cost = el('span', { class: 'pick-cost', 'data-nowrap': true, text: text });
    if (!short) return cost;
    return el('span', { class: 'pick-price' }, [cost, el('span', { class: 'pick-short', 'data-nowrap': true, text: '予算が足りない' })]);
  };

  // actions() の中から、型と中身が合う操作を探す（画面は actions() が出したオブジェクトだけを出す。UC2）
  ui.findAction = function (type, key, value) {
    var list = engineCall(function () { return Dopa.engine.actions(app.state); }) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].type === type && (key === undefined || list[i][key] === value)) return list[i];
    }
    return null;
  };

  // actions() の中から、型が同じで fields のキーがすべて同じ値の最初の操作を探す（なければ null）。
  // ui.findAction はキー1つまでなので、キーが2つの操作（offer { singerId, fee }・swapTeam { a, b }・swap { a, b }）に使う。
  // 返すのは actions() が出したオブジェクトそのもの（UC2）。T-207 で足した（offer・announce が使う）
  ui.findActionWith = function (type, fields) {
    var list = engineCall(function () { return Dopa.engine.actions(app.state); }) || [];
    var keys = Object.keys(fields || {});
    for (var i = 0; i < list.length; i++) {
      if (list[i].type !== type) continue;
      var ok = true;
      for (var k = 0; k < keys.length; k++) if (list[i][keys[k]] !== fields[keys[k]]) ok = false;
      if (ok) return list[i];
    }
    return null;
  };

  // 操作を出して、phase に合う画面へ切りかえる（year に戻る・次のイベントの画面へ）。
  // action が null（押せない）なら何もしない。T-205 の screen-meeting.js の run を、T-206 でここに移した
  ui.run = function (action) {
    if (!action) return;
    var year = app.state.year;
    var r = ui.act(action);
    ui.brokenNews.note(year, r); // 降りた社があれば、次に年の進行へ入ったときに知らせる（binds.js。T-718）
    ui.route();
  };

  // 主ボタンの行（.actions の中に button.primary[data-primary] を1つ）。action が null なら押せない形にする。
  // extra は button に足す属性。T-205 の screen-meeting.js の primary を、T-206 でここに移した
  ui.primaryRow = function (label, action, extra) {
    var attrs = { type: 'button', class: 'primary', 'data-primary': true, text: label, disabled: !action, onclick: function () { ui.run(action); } };
    Object.keys(extra || {}).forEach(function (k) { attrs[k] = extra[k]; });
    return el('div', { class: 'actions' }, [el('button', attrs)]);
  };

  // 見本と ?screen= の作り方（T-205 の screen-meeting.js の at・openAt・presetAt を、T-206 でここに移した）。
  // ui.at(phase, year)：ui.drive に渡す「その phase の、その年に着いた」の条件
  ui.at = function (phase, year) {
    return function (v, s) {
      return s.phase === phase && v.year === year;
    };
  };
  // ui.openAt(phase, year)：見本なしで開いたとき（定義の open）。その phase の入口まで進める。着かなければ例外
  ui.openAt = function (phase, year) {
    return function (seed) {
      ui.newGame(seed);
      if (!ui.drive(ui.at(phase, year))) throw new Error(phase + ' の ' + year + '年目に着きません（seed ' + seed + '）');
    };
  };
  // ui.presetAt(phase, year, then)：見本（定義の presets）。その phase の入口まで進め、then があれば続けて呼んだ戻りを返す
  ui.presetAt = function (phase, year, then) {
    return function (seed) {
      ui.newGame(seed);
      if (!ui.drive(ui.at(phase, year))) return false;
      return then ? then() : true;
    };
  };

  // ---- 自動の進みの速さ（止める・早送り） ----
  // 年の進行（screen-year.js）と本番（screen-show.js）が同じ状態を使う。画面を離れても残すので、年の進行で早送りにしていれば
  // 本番も早送りのまま始まる。エンジンには届かない（docs/api.md 4.1節）。タイマーは各画面が持ち、leave() で止める。
  // T-209 で screen-year.js の FAST_FORWARD と止める・早送りの状態をここに移した（ui.yearRun は screen-year.js に残し、ここを読む）
  // 早送りの倍率（待ちを 1/3 にする。企画書2節「早送り（×3）」）は config.timing.fastForward から読む（T-402。D-056 (7)・D-048 (8)。
  // M2・M3 の画面だけの定数 FAST_FORWARD をなくした）。演出の秒数（src/ui/fx.js の ui.motion.ms）も同じ倍率で割る
  var FAST_FORWARD = Dopa.config.timing.fastForward;
  var pace = { paused: true, fast: false };
  ui.pace = {
    fastForward: FAST_FORWARD,
    // 止めた（paused が true）か進めるかを決め、早送りをやめる（title の「はじめる」・見本・?screen=）
    reset: function (paused) {
      pace.paused = !!paused;
      pace.fast = false;
    },
    paused: function () {
      return pace.paused;
    },
    fast: function () {
      return pace.fast;
    },
    togglePaused: function () {
      pace.paused = !pace.paused;
    },
    toggleFast: function () {
      pace.fast = !pace.fast;
    },
    // config.timing の秒数を、いまの速さの待ち（ミリ秒）にする
    wait: function (seconds) {
      return (seconds * 1000) / (pace.fast ? FAST_FORWARD : 1);
    },
    // 早送りのボタン（年の進行・本番に共通）。字はいつも「早送り ×3」（「ふつう」に替えると、いまの状態に見える）。早送りのあいだは
    // aria-pressed="true" で塗り、字の下に小さく「オン」を足す（screens.css の .fast-btn。高さは同じで、字の幅の中に収まるので、隣の主ボタンは動かない）
    fastButton: function (cls, onclick) {
      var b = el('button', { type: 'button', class: 'ghost fast-btn ' + cls, onclick: onclick }, [el('span', { 'data-nowrap': true, text: '早送り ×' + FAST_FORWARD })]);
      ui.pace.paintFast(b);
      return b;
    },
    // ボタンの見た目を、いまの速さに合わせる（描き直さない）。「オン」は aria-pressed と同じことなので読み上げない
    paintFast: function (b) {
      b.setAttribute('aria-pressed', pace.fast ? 'true' : 'false');
      var on = b.querySelector('.fast-on');
      if (on) b.removeChild(on);
      if (pace.fast) b.appendChild(el('span', { class: 'fast-on', 'aria-hidden': 'true', text: 'オン' }));
    },
  };

  // ---- 状態（エンジンを呼ぶだけ） ----

  // 新しいゲームを作ったときに呼ぶ関数（画面の中だけの選択を捨てるため。宿題 H-036 の (1)）。
  // 画面のファイルが ui.onNewGame(fn) で登録し、ui.newGame が state を作ったあとに登録の順に呼ぶ。T-208 で足した（offer・announce などが使う）
  var newGameHooks = [];
  ui.onNewGame = function (fn) {
    newGameHooks.push(fn);
  };

  // 年をまたいだ知らせ（引退・デビュー。宿題 H-015 の (2)。T-210）：nextYear のイベント（yearStarted.farewell・debuted）を、
  // 次の年の4月1日の year の画面で知らせる。result（「次の年へ」）と year（描く・消す、見本 year:newyear）の2つの画面が使う。
  // 引退した歌手は nextYear のあとの view にいないので、名前は nextYear の前の view から引く（id を名前にするだけ。UC2）。
  // 何もなければ知らせは作らない（V3）。year の画面が、その年の最初の advance か止める操作で消す。新しいゲームでも消す
  var notice = { value: null };
  ui.newYearNotice = {
    // before：nextYear を出す前の Dopa.engine.view。events：nextYear の apply のイベント。知らせ（なければ null）を返す
    take: function (before, events) {
      if (!app.state) return null; // 壊れたプレイを捨てたあと（ui.abandon）
      var after = Dopa.engine.view(app.state);
      // singer は顔を描くためのその歌手の view（引退した歌手は nextYear の前のもの）
      function item(id, views) {
        var s = views.map(function (v) { return v.singers.filter(function (x) { return x.id === id; })[0]; }).filter(Boolean)[0];
        return { id: id, name: s ? s.name : id, singer: s || null };
      }
      var farewell = [];
      var debuted = [];
      (events || []).forEach(function (e) {
        if (e.type === 'yearStarted') (e.farewell || []).forEach(function (id) { farewell.push(item(id, [before, after])); });
        if (e.type === 'debuted') (e.singerIds || []).forEach(function (id) { debuted.push(item(id, [after])); });
      });
      notice.value = farewell.length || debuted.length ? { year: after.year, farewell: farewell, debuted: debuted } : null;
      return notice.value;
    },
    get: function () {
      return notice.value;
    },
    clear: function () {
      notice.value = null;
    },
  };

  ui.newGame = function (seed) {
    var s = seed;
    if (s === null || s === undefined) s = Math.floor(Math.random() * 4294967296); // 本番の1回ごとのシード
    app.seed = s;
    var opts = { seed: s };
    // ?name=long：歌手の名前をいちばん長い組み合わせにする（名前の折れの確認。docs/api.md 9節「URL の引数」。T-205）
    if (ui.params && ui.params.name === 'long') opts.longNames = true;
    app.state = Dopa.engine.create(opts);
    app.events = [];
    app.live = false;
    app.record = null;
    notice.value = null;
    newGameHooks.forEach(function (fn) { fn(); });
    return app.state;
  };

  // ---- 遊ぶプレイの始まりと、壊れたプレイの守り（T-304） ----

  // 守りが効くのは、遊んでいるプレイで、保存してよい起動のときだけ（?seed= などの確かめる起動では、今までどおり例外をそのまま出して見つける）
  function guarded() {
    return app.live && ui.store.enabled();
  }

  // 壊れたプレイを捨てる（D-052 (1)）：続き（run）を消し（最高記録は残す）、state を捨ててタイトルを出す。
  // opts.keepRun（T-306。D-053 (1)）：操作が断られた（rejected）ときは、保存の続き（年の始めの run）を消さずに残す
  ui.abandon = function (err, opts) {
    var keepRun = !!(opts && opts.keepRun);
    app.abandoned = String(err && err.message ? err.message : err);
    try {
      if (globalThis.console && console.warn) console.warn('ドパ歌：続けられないプレイをやめ、タイトルに戻しました（' + app.abandoned + '）' + (keepRun ? '。続きは残しました' : ''));
    } catch (e) { /* 何もしない */ }
    if (!keepRun) ui.store.clearRun();
    app.state = null;
    app.events = [];
    app.live = false;
    notice.value = null;
    show('title');
  };

  // エンジンの呼び出し fn を守って呼ぶ。例外なら、守りが効くときは捨ててタイトルに戻し null を返す（描いている途中なら show に任せる）
  function engineCall(fn) {
    try {
      return fn();
    } catch (e) {
      if (!guarded() || rendering > 0) throw e;
      ui.abandon(e);
      return null;
    }
  }

  // タイトルの「はじめる」・「はじめから」：新しいゲームを作り、続きを書く（docs/api.md 8.1節の書く時点 1）
  ui.startGame = function (seed) {
    ui.newGame(seed);
    app.live = true;
    ui.store.saveRun(Dopa.save.toRun(app.state));
    return app.state;
  };

  // タイトルの「続きから」：resume した state（ui.store.loadRun の戻り）で遊び始める。保存は書き直さない（年の始めの run と同じ中身）。
  // 画面の中だけの選択と年をまたいだ知らせは、新しいゲームと同じく捨てる
  ui.resumeGame = function (state) {
    app.state = state;
    app.events = [];
    app.seed = state && state.seed;
    app.record = null;
    notice.value = null;
    newGameHooks.forEach(function (fn) { fn(); });
    app.live = true;
    return app.state;
  };

  // 操作を出す。遊んでいるプレイでエンジンが例外を投げたときは、続きを消してタイトルに戻し null を返す（D-052 (1)）。
  // 操作が断られた（rejected）ときは、タイトルに戻し null を返すが、保存の続きは消さない（D-053 (1)。T-306）。
  // 守りが効かないとき（?seed= などの確かめる起動、見本、?screen=）は、どちらも前と同じく例外を投げる
  ui.act = function (action) {
    if (!action) throw new Error('出す操作がありません（phase ' + (app.state && app.state.phase) + '）');
    var r = engineCall(function () {
      return Dopa.engine.apply(app.state, action);
    });
    if (!r) return null;
    for (var i = 0; i < r.events.length; i++) {
      var e = r.events[i];
      if (e.type !== 'rejected') continue;
      var err = new Error('操作が断られました: ' + action.type + '（' + e.reason + '）');
      if (!guarded() || rendering > 0) throw err;
      ui.abandon(err, { keepRun: true });
      return null;
    }
    app.state = r.state;
    app.events = r.events;
    // 保存（docs/api.md 8.1節の書く時点 2・3。保存してよい起動だけ。ui.store が見る）
    r.events.forEach(function (e) {
      if (e.type === 'yearStarted') ui.store.saveRun(Dopa.save.toRun(app.state));
      if (e.type === 'gameOver') {
        var best = Dopa.save.toBest(app.state);
        // 最高記録の更新の知らせ（T-408。docs/api.md 8.2節）：前の最高記録は、書く「前」に読む（書いたあとでは今回と同じになる）
        app.record = ui.recordNews(ui.store.loadBest(), best, app.state);
        ui.store.saveEnd(best);
      }
    });
    return r;
  };

  // 最高記録の更新の知らせを作る（T-408）：前の最高記録 prev（null でもよい）と今回の best（Dopa.save.toBest）を Dopa.save.newBest に渡すだけ。
  // 画面で数を比べない（UC2）。確認用の URL（保存を読まない）では prev が null なので、best があれば両方 true（8.2節）。
  // 例外を投げない（知らせが作れなくても遊べる）。戻り { state, prev, years, rating }
  ui.recordNews = function (prev, best, state) {
    var n = { years: false, rating: false };
    try {
      n = Dopa.save.newBest(prev || null, best || null);
    } catch (e) {
      /* 知らせなし */
    }
    return { state: state || null, prev: prev || null, years: !!n.years, rating: !!n.rating };
  };

  // 見本で使う1歩：year は actions() の advance、ほかは pick(state, actions()) が返した操作（null なら Dopa.sim.decide）
  function autoStep(pick) {
    var s = app.state;
    var a = s.phase === 'year' ? Dopa.engine.actions(s)[0] : (pick && pick(s, Dopa.engine.actions(s))) || Dopa.sim.decide(s, PRESET_POLICY);
    ui.act(a);
  }

  // 見本の状態を作る：until(view, state) が true になるまで autoStep で進める。着いたら true。
  // pick（任意。T-210 で足した）：year 以外の phase で、actions() から決まった操作を選ぶ関数（返すのは actions() のオブジェクトか null）。
  // 省いたときは前と同じ（year は advance、ほかは Dopa.sim.decide）
  ui.drive = function (until, pick) {
    for (var i = 0; i < DRIVE_CAP; i++) {
      if (until(Dopa.engine.view(app.state), app.state)) return true;
      if (Dopa.engine.actions(app.state).length === 0) return false;
      autoStep(pick);
    }
    return false;
  };

  // 決まった範囲のシード（from から count 個）を順に試し、ui.drive(until, pick) で着いた最初のシードを返す（なければ null）
  ui.findSeed = function (from, count, until, pick) {
    for (var s = from; s < from + count; s++) {
      ui.newGame(s);
      if (ui.drive(until, pick)) return s;
    }
    return null;
  };

  // phase に合う画面へ切りかえる（T-210 から：操作を出さない。全部の phase に画面がある）。
  // ending で finish したあと（actions() が空）は、state を捨てて title に戻る。画面のない phase は例外
  // state がない（壊れたプレイを ui.abandon で捨てたあと）なら、タイトルのまま（出ていなければ出す）
  ui.route = function () {
    var s = app.state;
    if (!s) {
      if (app.screen !== 'title') show('title');
      return;
    }
    if (s.phase === 'ending' && (engineCall(function () { return Dopa.engine.actions(s); }) || []).length === 0) {
      if (!app.state) return; // 捨てた（ui.abandon）
      // プレイが終わった（finish のあと）。最高記録は ui.act が gameOver のイベントで書いている（T-304）
      app.state = null;
      app.events = [];
      app.live = false;
      return show('title');
    }
    if (defs[s.phase]) return show(s.phase);
    throw new Error('画面のない phase です: ' + s.phase);
  };

  // ---- 画面 ----
  function show(screen) {
    if (app.screen && defs[app.screen] && typeof defs[app.screen].leave === 'function') defs[app.screen].leave();
    app.screen = screen;
    var root = doc.getElementById('app');
    root.textContent = '';
    root.setAttribute('data-screen', screen);
    root.removeAttribute('data-screen-unknown');
    rendering++;
    try {
      defs[screen].render(root, { state: app.state, events: app.events });
    } catch (e) {
      rendering--;
      // 遊んでいるプレイで、描く途中にエンジンの呼び出し（view など）が例外を投げたら、捨ててタイトルに戻す（D-052 (1)）
      if (!guarded() || screen === 'title') throw e;
      ui.abandon(e);
      return;
    }
    rendering--;
  }

  // ---- 起動 ----
  function render() {
    if (!doc) return;
    var root = doc.getElementById('app');
    if (!root) return;
    var html = doc.documentElement;
    var q = params();
    ui.params = { screen: q.get('screen'), preset: q.get('preset'), seed: q.get('seed'), name: q.get('name'), selftest: q.has('selftest') };
    // 確認用の URL では本物の保存を読み書きしない。見本と ?screen= では自動の進みを止めて開く（UC5）
    if (q.has('seed') || q.has('screen') || q.has('preset') || q.has('selftest')) ui.store.disable();
    ui.still = q.has('screen') || q.has('preset');
    // 音と振動の設定（T-403）。確認用の URL では保存を読まず初めの値（オン）になる
    ui.store.applyPrefs();

    var want = ui.params.screen || 'title';
    var known = !!defs[want];
    var screen = known ? want : 'title';
    var seed = ui.params.seed !== null && ui.params.seed !== '' ? Number(ui.params.seed) : DEFAULT_SEED;
    if (!Number.isFinite(seed)) seed = DEFAULT_SEED;
    ui.startSeed = ui.params.seed !== null && ui.params.seed !== '' && Number.isFinite(Number(ui.params.seed)) ? Number(ui.params.seed) : null;

    var failure = null;
    try {
      var def = defs[screen];
      if (ui.params.preset) {
        var make = def.presets && def.presets[ui.params.preset];
        if (!make || !make(seed)) throw new Error('知らない見本: ' + screen + ':' + ui.params.preset);
        html.setAttribute('data-preset', ui.params.preset);
      } else if (typeof def.open === 'function') {
        def.open(seed);
      } else if (screen !== 'title') {
        ui.newGame(seed);
      }
      show(screen);
      if (!known) root.setAttribute('data-screen-unknown', want);
      html.setAttribute('data-ready', '1');
    } catch (e) {
      html.setAttribute('data-ready', 'error');
      html.setAttribute('data-error', String(e && e.message ? e.message : e));
      failure = e;
    }
    // 画面の描画で例外が出ても自己テストは走らせ、結果を DOM に残す（src/ui/selftest.js。検査用の1枚にだけ入る）
    if (ui.params.selftest && typeof ui.runSelfTest === 'function') ui.runSelfTest();
    if (failure) throw failure;
  }

  ui.render = render;
  ui.show = show;
  ui.app = app;
  ui.DEFAULT_SEED = DEFAULT_SEED;

  // 起動は、画面のファイル（order.json で app.js より後ろ）を全部読んだあと
  if (doc) {
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', render, { once: true });
    else setTimeout(render, 0);
  }
})();
