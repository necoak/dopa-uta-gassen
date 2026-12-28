// 画面 title（タイトル。T-203、続きからは T-304）：ゲームの名前、副題、版、最高記録、主ボタン。
// 続き（保存の run を Dopa.save.resume した state。ui.store.loadRun）があるときだけ、続きの欄（「N年目の4月から」）と
// 主ボタン「続きから」、その上に「はじめから」（data-confirm の2回押し。押すと続きが消える。D-050 (7)）を出す。
// 続きがない・読めないときは主ボタン「はじめる」だけ（知らせは出さない。D-050 (8)）。
// モードの選択は出さない（D-011、docs/api.md 4.1節）。
// T-403：タイトルの中に3つの面（face）を持つ。main＝もとの面、sounds＝サウンドの試聴、howto＝遊び方（D-056 (3)。新しい画面にしない）。
// main の上に音（data-sound）・振動（data-vibe。振動できる端末だけ）の切りかえ、主ボタンの上に「サウンドの試聴」「遊び方」。
// どれも主ボタンにせず、2回押しにしない。切りかえは押したときだけ保存する（ui.store.togglePref。キー dopautagassen.v1.prefs）。
// 面の状態はこのファイルの中の記憶（face）で、ui.titleFace と画面の根の data-face に出す（ui.titleRun の意味は変えない）。
// 試聴の面は ui.music.play で曲を鳴らし、押している曲のボタンに「再生中」の印。同じボタンで止め、ほかで切りかえ、「もどる」で止める。
// 見本：（なし）＝最高記録なし、returning＝最高記録あり（決まったシードで ending まで進めた state の Dopa.save.toBest）、
//       resume＝続きあり（3年目の4月1日）と最高記録あり、sounds・howto＝returning と同じ作り方で試聴・遊び方の面。
//       見本は本物の保存を読まない。
// T-823（D-144。シリーズの G-10）：もとの面の、試聴・遊び方のボタンの上に小さく1行。公開先（.pages.dev）で開いたらシリーズの入口へのリンク、
// 古い公開先（.github.io）で開いたら引っ越しの案内の文、それ以外は何も出さない。文と見分けの文字は下の SERIES の1か所。
// 見本 series-link・moved は、場所の見分けを上書きした resume（いちばん物が多い形で崩れないかを見る）。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  var PRESET_TRIES = 200; // 見本 resume で3年目に着くシードを探す数（画面だけの数。ゲームの数ではない）
  var RESUME_YEAR = 3; // 見本 resume の続きの年（docs/backlog.md「T-304 の完了条件」5）

  // 遊び方の文：[見出し, 文]（企画書の言葉から。確率・枚数などの数値は書かない＝変わるので）。いまの流れ（年表 → 抽選 → 本番 → 結果）を書く
  var HOWTO = [
    ['ゴール', '大晦日の歌番組（架空）のプロデューサーになって、毎年、目標の視聴率をめざします。長く続けて、最高視聴率を更新しましょう。'],
    ['1年の流れ', '4月に年が始まり、企画とスポンサーをルーレットで、司会・歌手・演出をガチャで、「次へ」で続けて決めます。演出まで決めると、大晦日まで月日と年表が自動で進みます。大晦日に本番が始まり、終わると結果が出て、次の年へ進みます。'],
    ['引き直し券', '気に入らなければ、引き直し券を使って引き直せます。券は通算です。使わなければ来年も残るので、どこで使うかが勝負です。スポンサーからもらえるほか、目標に届いた年と、能力「段取り上手」の歌手が出た年にもふえます。'],
    ['珍しさ', 'N・R・SR・SSRの順に、珍しくて強くなります。R以上の歌手は、特殊能力を持っています。くわしい数は、抽選の画面の「出る確率」で見られます。'],
    ['ポジション', '歌手は、歌う順番ごとに合う人・合わない人がいます。合うと力が上がり、合わないと下がります。後半ほど見ている人が多く、最後の2組がトリと大トリです。'],
    ['歌手の評価', '珍しさ・合うかどうか・能力などを全部入れて、「最高」「いい」「ふつう」「弱い」の1つで出ます。「弱い」は、引き直すと、もっといい人が出やすい印です。'],
    ['スポンサーの約束', '大きいスポンサーには、「この歌手を何組出す」という約束があります。守れないと、番組の視聴率が下がります。'],
    ['今年の空気と勢い', '「今年の空気」に合う企画なら、視聴率が上がります。歌手の勢いや人気は、1年のできごとで変わります。'],
    ['本番と結果', '1組ずつ、スロットで出来が決まります。朱組と銀組の接戦になるほど、後半の視聴率が上がります。目標に届いたかと、他局との差で評価されます。'],
    ['終わり方', '目標を続けて下回ると更迭され、ゲームが終わります。長く務めて目標に届いた年は、勇退を選べます。途中で閉じても、その年の始めから遊べます。'],
    ['ボタン', 'いちばん下の大きなボタンで先へ進みます。抽選の演出は、画面のどこを押してもすぐ終わります。ルーレットや本番は「止める」で止められます（本番の最後の組のあいだは「結果へ」で、押すと結果へ進みます）。音は、タイトル・抽選・年表の画面の上のボタンで切れます。'],
  ];

  // シリーズの入口への1行：開いている場所（location.hostname の終わりの文字）ごとの出し方。parts は折ってよい所で分けた文
  var SERIES = {
    link: { host: '.pages.dev', href: '../', parts: ['ドパシリーズのほかのゲーム'] },
    moved: { host: '.github.io', parts: ['新しい場所で遊べます：', 'dopa-games.pages.dev', '（ここで遊んだ名鑑は引き継がれません）'] },
  };

  // 見本が決めた最高記録・続き・開いている場所（undefined なら本物の保存と場所を読む）
  var shown = { best: undefined, run: undefined, place: undefined };
  var armed = false; // 「はじめから」を1回押した（2回目で新しいゲーム）
  var face = 'main'; // タイトルの面：main・sounds（試聴）・howto（遊び方）

  function forgetShown() {
    shown.best = undefined;
    shown.run = undefined;
    shown.place = undefined;
  }

  // 開いている場所：'link'（いまの公開先）・'moved'（古い公開先）・null（ファイル・手元のサーバーなど）
  ui.seriesPlace = function (hostname) {
    var host = String(hostname || '');
    return Object.keys(SERIES).filter(function (k) { return host.slice(-SERIES[k].host.length) === SERIES[k].host; })[0] || null;
  };
  function seriesLine() {
    var place = shown.place !== undefined ? shown.place : ui.seriesPlace(location.hostname);
    if (!place) return null;
    var s = SERIES[place];
    var parts = s.parts.map(function (t) { return el('span', { class: 'phrase', text: t }); });
    return el('div', { class: 'tt-series', 'data-series': place }, [s.href ? el('a', { class: 'tt-series-link', href: s.href }, parts) : el('p', { class: 'tt-series-text' }, parts)]);
  }

  function render(root) {
    var best = shown.best !== undefined ? shown.best : ui.store.loadBest();
    var run = shown.run !== undefined ? shown.run : ui.store.loadRun();
    if (!run) armed = false;
    ui.titleBest = best; // 自己テストが読む
    ui.titleRun = run || null; // 自己テストが読む（続きの state）
    ui.titleFace = face; // 自己テストと qa の式が読む（面）
    if (face === 'sounds') return renderSounds(root);
    if (face === 'howto') return renderHowto(root);
    var record = best
      ? el('div', { class: 'best-rows' }, [
          el('p', { class: 'best-row' }, [el('span', { class: 'best-label', 'data-nowrap': true, text: '在任年数' }), el('strong', { class: 'best-years', 'data-nowrap': true, text: best.years + '年' })]),
          el('p', { class: 'best-row' }, [el('span', { class: 'best-label', 'data-nowrap': true, text: '最高視聴率' }), el('strong', { class: 'best-rating', 'data-nowrap': true, text: ui.fmt.rating(best.bestRating) })]),
        ])
      : el('p', { class: 'best-none', text: 'まだ記録がありません' });
    var resume = run ? resumeSection(run) : null;
    var buttons = run
      ? [
          el('button', {
            type: 'button',
            class: 'tt-restart' + (armed ? ' armed' : ''),
            'data-confirm': true,
            'aria-pressed': armed ? 'true' : 'false',
            text: armed ? 'もう一度押すと続きが消えます' : 'はじめから',
            onclick: restart,
          }),
          el('button', { type: 'button', 'data-primary': true, class: 'primary', 'data-resume': '1', text: '続きから', onclick: function () { resumeFrom(run); } }),
        ]
      : [el('button', { type: 'button', 'data-primary': true, class: 'primary', text: 'はじめる', onclick: start })];
    var series = seriesLine();
    root.appendChild(
      el('div', { class: 'screen title' + (series ? ' with-series' : ''), 'data-face': 'main' }, [
        el('div', { class: 'tt-prefs' }, prefButtons()),
        el('div', { class: 'title-head' }, [
          el('h1', { 'data-nowrap': true, text: 'ドパ歌' }),
          el('p', { class: 'sub', 'data-nowrap': true, text: 'ドーパミン歌合戦' }),
          el('p', { class: 'ver', 'data-nowrap': true, text: 'ver ' + Dopa.config.version }),
        ]),
        el('section', { class: 'best' }, [el('h2', { 'data-nowrap': true, text: '最高記録' }), record]),
        resume,
        series,
        el('div', { class: 'tt-tools' }, [
          el('button', { type: 'button', class: 'tt-tool', 'data-face-open': 'sounds', text: '♪ サウンドの試聴', onclick: function () { openFace('sounds'); } }),
          el('button', { type: 'button', class: 'tt-tool', 'data-face-open': 'howto', text: '遊び方', onclick: function () { openFace('howto'); } }),
        ]),
        el('div', { class: 'actions' }, buttons),
      ]),
    );
  }

  // ---- 音・振動の切りかえ（data-sound・data-vibe。取り返せる選択なので2回押しにしない。主ボタンにしない） ----
  function prefLabel(name, on) {
    return (name === 'sound' ? '音 ' : '振動 ') + (on ? 'オン' : 'オフ');
  }
  function prefButton(name) {
    var on = name === 'sound' ? ui.sound.on() : ui.vibe.on();
    var attrs = { type: 'button', class: 'tt-pref', 'aria-pressed': on ? 'true' : 'false', text: prefLabel(name, on), onclick: function () { togglePref(name); } };
    attrs['data-' + name] = on ? 'on' : 'off';
    return el('button', attrs);
  }
  function prefButtons() {
    var list = [prefButton('sound')];
    if (ui.vibe.supported()) list.push(prefButton('vibe')); // 振動できない端末（iPhone の Safari など）では出さない
    return list;
  }
  // 押したら切りかえて保存し、その場で文字を直す（描き直さない。試聴の面の箱の送りを戻さないように）
  function togglePref(name) {
    var on = ui.store.togglePref(name);
    var nodes = document.querySelectorAll('[data-' + name + ']');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].setAttribute('data-' + name, on ? 'on' : 'off');
      nodes[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      nodes[i].textContent = prefLabel(name, on);
    }
    if (name === 'sound') {
      markPlaying();
      var off = document.querySelector('.tt-off');
      if (off) off.hidden = on;
    }
  }

  // ---- 面の切りかえ ----
  function openFace(next) {
    armed = false;
    ui.music.stop();
    face = next;
    ui.show('title');
  }

  function faceHead(title, desc, extra) {
    return el('div', { class: 'tt-face-head' }, [
      el('div', { class: 'tt-face-top' }, [el('h2', { 'data-nowrap': true, text: title })].concat(extra || [])),
      el('p', { class: 'tt-face-desc', text: desc }),
    ]);
  }
  function backRow() {
    return el('div', { class: 'actions' }, [el('button', { type: 'button', class: 'primary', 'data-primary': true, 'data-back': '1', text: 'もどる', onclick: function () { openFace('main'); } })]);
  }

  // 試聴の面：ジャンル（config.genres の順と名前）× 曲（config.sound.tunes）のボタン
  function renderSounds(root) {
    var rows = Dopa.config.genres.map(function (g) {
      var tunes = [];
      for (var t = 1; t <= Dopa.config.sound.tunes; t++) tunes.push(tuneButton(g.key, t));
      var type = ui.music.genres[g.key];
      return el('div', { class: 'tt-genre', 'data-genre': g.key }, [
        el('p', { class: 'tt-genre-name' }, [el('strong', { class: 'tt-genre-label', 'data-nowrap': true, text: g.label }), el('span', { class: 'tt-genre-sub', text: type ? type.sub : '' })]),
        el('div', { class: 'tt-tunes' }, tunes),
      ]);
    });
    var off = el('p', { class: 'tt-off', text: '音がオフです。右上のボタンで切りかえます' });
    off.hidden = ui.sound.on();
    root.appendChild(
      el('div', { class: 'screen title fit tt-face', 'data-face': 'sounds' }, [
        faceHead('サウンドの試聴', '歌手のジャンルごとに、その場で作るメロディ（実在の曲ではありません）', [prefButton('sound')]),
        off,
        el('div', { class: 'scroll tt-songs' }, rows),
        backRow(),
      ]),
    );
    markPlaying();
  }
  function tuneButton(genre, tune) {
    return el('button', {
      type: 'button',
      class: 'tt-tune',
      'data-genre': genre,
      'data-tune': String(tune),
      'aria-pressed': 'false',
      'aria-label': '曲' + tune,
      onclick: function () { toggleTune(genre, tune); },
    }, [el('span', { class: 'tt-tune-no', text: '曲' + tune }), el('span', { class: 'tt-tune-on', text: '再生中' })]);
  }
  // 同じボタンで止める、ほかのボタンで切りかえる
  function toggleTune(genre, tune) {
    var p = ui.music.playing();
    if (p && p.genre === genre && p.tune === tune) ui.music.stop();
    else ui.music.play(genre, tune, { onEnd: markPlaying });
    markPlaying();
  }
  // 「再生中」の印を ui.music.playing() に合わせる（その場で直す）
  function markPlaying() {
    var p = ui.music.playing();
    var nodes = document.querySelectorAll('.tt-tune');
    for (var i = 0; i < nodes.length; i++) {
      var on = !!p && nodes[i].getAttribute('data-genre') === p.genre && nodes[i].getAttribute('data-tune') === String(p.tune);
      nodes[i].classList.toggle('on', on);
      nodes[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  // 遊び方の面
  function renderHowto(root) {
    var parts = HOWTO.map(function (h) {
      return el('section', { class: 'tt-howto-part' }, [el('h3', { text: h[0] }), el('p', { text: h[1] })]);
    });
    root.appendChild(
      el('div', { class: 'screen title fit tt-face', 'data-face': 'howto' }, [
        faceHead('遊び方', 'プロデューサーとして、大晦日の歌番組を毎年作ります'),
        el('div', { class: 'scroll tt-howto' }, parts),
        backRow(),
      ]),
    );
  }

  // 続きの欄：何年目の4月からか（resume した state の view の year）
  function resumeSection(run) {
    var v = Dopa.engine.view(run);
    return el('section', { class: 'resume' }, [
      el('h2', { 'data-nowrap': true, text: '続き' }),
      el('p', { class: 'resume-row' }, [el('strong', { class: 'resume-year', 'data-nowrap': true, text: v.year + '年目の4月から' })]),
    ]);
  }

  function start() {
    forgetShown();
    armed = false;
    face = 'main';
    ui.startGame(ui.startSeed); // ?seed= があればそのシード、なければ毎回ちがうシード。続きを書く（ui.store.saveRun）
    ui.yearRun.reset(false); // 遊ぶときは自動で進める
    ui.route();
  }

  // 「はじめから」：1回目は文字を変えるだけ、2回目で新しいゲーム（続きは新しい1年目に書き替わる。最高記録は残る）
  function restart() {
    if (armed) {
      start();
      return;
    }
    armed = true;
    ui.show('title');
  }

  // 「続きから」：resume した state で year を出し、自動で進める。入口で例外が出たら、続きを消してタイトルに戻す（D-052 (1)）
  function resumeFrom(run) {
    forgetShown();
    armed = false;
    face = 'main';
    try {
      ui.resumeGame(run);
      ui.yearRun.reset(false);
      ui.route();
    } catch (e) {
      ui.abandon(e);
    }
  }

  ui.defineScreen('title', {
    render: render,
    open: function () {
      forgetShown();
      armed = false;
      face = 'main';
    },
    // 画面を離れるとき（面の切りかえで描き直すときも呼ばれる）：試聴の曲を止める
    leave: function () {
      ui.music.stop();
    },
    presets: {
      returning: function (seed) {
        face = 'main';
        return withBest(seed);
      },
      // 続きあり（3年目の4月1日）と最高記録あり：決まったシードで3年目の年の始めに着いた state を toRun → resume した続きと、
      // そのまま ending まで進めた state の toBest（最高記録の欄も出る＝いちばん文字が多い）
      resume: function (seed) {
        armed = false;
        face = 'main';
        var atStart = function (v, s) { return v.year === RESUME_YEAR && Dopa.save.toRun(s) !== null; };
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(atStart)) continue;
          var run = Dopa.save.resume(Dopa.save.toRun(ui.app.state));
          if (!run || !ui.drive(function (v, st) { return st.phase === 'ending'; })) continue;
          var best = Dopa.save.toBest(ui.app.state);
          if (!best) continue;
          shown.run = run;
          shown.best = best;
          ui.app.state = null;
          return true;
        }
        return false;
      },
      // 続きありと最高記録あり（resume と同じ）に、入口へのリンク・引っ越しの案内。this は presets（app.js が渡す）
      'series-link': function (seed) {
        shown.place = 'link';
        return this.resume(seed);
      },
      moved: function (seed) {
        shown.place = 'moved';
        return this.resume(seed);
      },
      // 試聴の面（何も鳴っていない）と遊び方の面（いちばん上）。最高記録あり・続きなし（returning と同じ作り方）
      sounds: function (seed) {
        face = 'sounds';
        return withBest(seed);
      },
      howto: function (seed) {
        face = 'howto';
        return withBest(seed);
      },
    },
  });

  // 見本：決まったシードで ending まで進めた state の最高記録を出し、続きはなし
  function withBest(seed) {
    shown.run = null;
    armed = false;
    ui.newGame(seed);
    if (!ui.drive(function (v, s) { return s.phase === 'ending'; })) return false;
    shown.best = Dopa.save.toBest(ui.app.state);
    ui.app.state = null;
    return !!shown.best;
  }
})();
