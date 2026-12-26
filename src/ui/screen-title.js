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
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  var PRESET_TRIES = 200; // 見本 resume で3年目に着くシードを探す数（画面だけの数。ゲームの数ではない）
  var RESUME_YEAR = 3; // 見本 resume の続きの年（docs/backlog.md「T-304 の完了条件」5）

  // 遊び方の文：[見出し, 文, 月ごとの表 [月, 見ること, 文]（あれば）]（企画書の言葉から。数値は書かない＝変わるので。docs/backlog.md の M4「PM が決めたこと」）
  var HOWTO = [
    ['ゴール', '大晦日の歌番組（架空）のプロデューサーとして、毎年、目標の視聴率に届かせ、他局のいちばん高い番組を上回ることを目指します。長く続けて、最高視聴率を更新しましょう。'],
    ['1年の流れ', '春から大晦日まで、月日が自動で進み、できごとが履歴に流れます。予算会議・企画会議・スポンサー営業・出演交渉（5月・8月・9月）・歌手の打診（10月）・演出の発注・出場歌手の発表・曲順の発表の日に止まり、決めるとまた進みます。止める・早送りもできます。'],
    ['企画会議', '毎年、「今年の空気」と、ちがう3つの企画、ちがう3人の司会が出ます。企画は「今年のルール」です。当たりの確率や上乗せが何倍にもなったり、当たりのある出番が1つだけになったり、演出が安くなったりします。今年の空気に合う企画は番組全体の視聴率が少し上がり、去年と同じ企画は飽きられて少し下がります。裏番組がどの世代をねらってくるかも、ここで分かります。'],
    ['スロット', '予算の額、歌手の当たり、出演の返事（承諾・保留・お断り）、代わりのスポンサー探し、本番の出来は、スロットで決まります。'],
    ['出演交渉', '歌手は、1年に4回に分けて選びます。1回に見ることは、1つだけです。', [
      ['5月', '今年の企画', '大トリ・トリ・中締めを決めます。企画に合う人は、当たりが強くなります。'],
      ['8月', '夏フェスとスポンサーの推し', 'はじめの2組を決めます。夏フェスで1位の人は、当たりやすくなります。スポンサーの推しを外すと、協賛が減ります。'],
      ['9月', '今年の流行り', 'イベント枠を決めます。流行りに合う人は、当たったときの上乗せが大きくなり、イベント枠で歌うと視聴率が伸びます。'],
      ['10月', 'まだ届いていない世代', '残りの組に出演を頼みます。金色の世代に強い人が出ると、見てくれる人が増えます。'],
    ]],
    ['札の見方', '札の★は、その月の見どころに合う人です。理由に合う所が金色に光り、ほかの理由はうすい青です。はじめはおすすめの人が選ばれているので、そのまま進めます。★がいつも正解とは限りません。値段や予想、ほかの枠との組み合わせで、★でない人のほうがよい年もあります。迷ったら、下の「目標に届く見込み」を見ましょう。このあとをおすすめのまま進めたときの数で、札を替えると、増えたか減ったかがすぐ出ます。選んだ札をもう一度押すと「くわしく」が開きます。'],
    ['当たりとはずれ', '5月・8月・9月は、声をかけるとスロットが回ります。当たれば、本番でその歌手の時間の視聴率が上がります。はずれても出演は決まり、損はありません。当たりが「なし」の札は、回さずに出演が決まります。枠は「くわしく」から空けられます。空けた枠は、10月に探します。'],
    ['声がけの約束', '5月・8月・9月に声をかけた歌手は、途中で人気が出ても値上がりしません。お金は、一部をその場で、残りを発表で払います。降板したときは出られず、声がけ料も戻りません。曲順で約束の枠から動かすと、調整費がかかり、機嫌が下がります（本番の出来が下振れしやすい）。10月に、声がけ済みの顔を押すと取り消せます。違約金がかかり、その年はもう頼めず、翌年は候補に出ません。'],
    ['今年の話題', '年の途中で急上昇した歌手は「今年の話題」になります。その年の本番に出ると視聴率が上がり、トリ・大トリなら大きく上がります。'],
    ['歌手の成長', '1年のあいだに、新曲や話題で勢いが、ドラマの主題歌で人気が上がります。勢いは、ツアーの不調で下がることもあります。年が変わると人気・歌唱力・勢いが少し動き、出場を重ねると常連、大御所へ育ちます。'],
    ['10月の打診', '10月は、当たりの代わりに返事をもらいます。札には、受けてくれる割合が出ます。勢いのある歌手ほど忙しく、断りやすくなります。「くわしく」でギャラの条件を選べます。安く頼むほど断られやすく、上乗せするほど受けてもらいやすくなります。不仲の相手がいると断られやすく、仲よしがいると受けてもらいやすくなります。断られたら、次のおすすめの人に頼みましょう。'],
    ['2つの組と接戦', '出場者を朱組と銀組に分け、曲順を決めます。後半ほど見ている人が多く、最後の2組がトリと大トリです。プロデューサーはどちらの組の味方でもありません。接戦ほど後半の視聴率が上がり、片方に大物を固めると勝ち負けが早く決まって視聴率が落ちます。届かない世代が多いと全体が下がるので、世代のバランスも大事です。'],
    ['ケチ進行', '予算の残りがマイナスになると、ケチ進行になります。司会を局アナに替える、歌手を安い人に替える、演出をとりやめるなどで削り、予算を戻すまで先へ進めません。'],
    ['勝手に起きること', 'スポンサーの好調や不祥事、急な話、歌手のトラブルは、予定なしに起きます。歌手が降板したら、枠を詰めるか代役を立てます。'],
    ['本番と結果', '大晦日の本番は自動で進み、1組ずつスロットで出来が決まります。分ごとの視聴率を、他局と並べたグラフで見られます。年が明けると、目標に届いたかと、他局との差で評価されます。'],
    ['終わり方', '目標を続けて下回ると更迭され、ゲームが終わります。長く務めて目標に届いた年は、勇退を選べます。続きは年の始めに残るので、途中で閉じても、その年の始めから遊べます。'],
    ['ボタン', 'いちばん下の大きなボタンで先へ進みます。リールが回っているあいだは「止める」でその場で止められます（本番の最後の組のリールのあいだは「結果へ」で、押すと止めて結果へ進みます）。音と振動は、タイトルの上のボタンで切りかえられます。'],
  ];

  // 見本が決めた最高記録と続き（undefined なら本物の保存を読む）
  var shown = { best: undefined, run: undefined };
  var armed = false; // 「はじめから」を1回押した（2回目で新しいゲーム）
  var face = 'main'; // タイトルの面：main・sounds（試聴）・howto（遊び方）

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
    root.appendChild(
      el('div', { class: 'screen title', 'data-face': 'main' }, [
        el('div', { class: 'tt-prefs' }, prefButtons()),
        el('div', { class: 'title-head' }, [
          el('h1', { 'data-nowrap': true, text: 'ドパ歌' }),
          el('p', { class: 'sub', 'data-nowrap': true, text: 'ドーパミン歌合戦' }),
          el('p', { class: 'ver', 'data-nowrap': true, text: 'ver ' + Dopa.config.version }),
        ]),
        el('section', { class: 'best' }, [el('h2', { 'data-nowrap': true, text: '最高記録' }), record]),
        resume,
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
      return el('section', { class: 'tt-howto-part' }, [el('h3', { text: h[0] }), el('p', { text: h[1] }), h[2] ? el('ol', { class: 'tt-howto-rounds' }, h[2].map(function (r) {
        return el('li', {}, [el('b', { 'data-nowrap': true, text: r[0] }), el('div', {}, [el('strong', { text: r[1] }), el('p', { text: r[2] })])]);
      })) : null]);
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
    shown.best = undefined;
    shown.run = undefined;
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
    shown.best = undefined;
    shown.run = undefined;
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
      shown.best = undefined;
      shown.run = undefined;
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
