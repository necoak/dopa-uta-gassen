// 画面 train・stage・guest（育成スピン・演出の発注・急な話。T-206。企画書2節「1年の流れ」「勝手に起きるもの」・5節・11節、
// docs/api.md 5節「育成スピンの決まり」・7節の train（T-204 の train.rows・singer.dropped）・stage・guest）。
// どれも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。押せるかどうかは actions() と view（canPick・canInvite）で決める。
// 見出しは ui.eventHead、主ボタンの行は ui.primaryRow、見本の作り方は ui.presetAt など（src/ui/app.js）。
// 見た目は src/styles/prep.css（選ぶカード .pick* は screens.css）。
//
// 育成スピンの一覧の作り（T-207 の offer が合わせる）：
// - 顔ぶれの全員を view.singers の並びで .scroll の箱（.tr-list）に並べ、箱の中だけを縦に送る（UC4）。
//   見出し・役の確率の目安・選んだ歌手の行・主ボタンは箱の外に置き、高さ560でも見える
// - 行は button.pick.tr-row（data-singer に id）。選んでいる行は .picked と aria-pressed="true" と ✓
// - 行を押したときは描き直さず、その場で印だけを付け替える（箱の送り位置を保つ）
// - 回したあとは一覧が人気順に並び直るので、行は id で追い、結果の歌手の行が箱の中に見える位置まで送る
//
// T-618（企画書15.2・15.2a）：歌手の名前を出すところ（一覧の行・役のスロットの名前・選んだ歌手）に印（src/ui/singer.js の
// ui.singerTag・ui.singerFace）を付ける。一覧の行は .tr-item（行のボタンと「i」のボタンを並べる箱。打診の .of-item と同じ作り）に入れ、
// 「i」は行の右上に重ねる（行のボタンの中に入れない＝選ぶ操作とぶつからない）。行を押したときの動き（選ぶ）は前のまま。
// 回っているあいだ（見本 spinning も）は「i」を出さない（シートはいまの state で描くので、止まる前に結果を見せてしまう）。
// 印は一覧と同じ view（回っているあいだは押す前の view）で描く。選んだ歌手の行（箱の外の1行）は狭い形の印（顔・ジャンルの印・ランク）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 画面だけの数（UC6。ゲームの数ではない）
  var PRESET_TRIES = 200; // 見本（train:spun・train:autumn・stage:poor・guest）を探すシードの数
  var POOR_OFF_MIN = 3; // stage:poor の「買えないものが多い」：押せない演出の数がこれ以上
  var TRAIN_FX = 'reel:train'; // 育成スピンの演出の名前（ui.motion.log の name・画面の根の data-fx。T-404）
  var TRAIN_FREEZE = 1; // 見本 train:spinning の、回っている途中で止めた字（config.train.outcomes の何番目のラベルか。決まった字）
  var INFO_REL_WEIGHT = 1000; // 見本 train:info の「いちばん文字が多い歌手」：仲よし・不仲の1つを、字数よりこれだけ重く数える（offer:info と同じ）

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  function field(key) {
    return Dopa.config.ambient.fieldLabels[key] || key;
  }

  // ---- train（育成スピン：一覧で歌手を選んで spinTrain の1タップ。止まったら結果を見せて自分で年の進行へ戻る＝T-607。押せばすぐ戻る） ----

  // 一覧で選んでいる歌手（画面の中だけの選択。ルールではない）。育成スピンが変わったら actions()[0] の歌手に戻す
  var pick = { key: null, id: null };

  function trainKey(v) {
    return ui.app.seed + ':' + v.year + ':' + v.train.season;
  }

  function resetPick() {
    pick.key = null;
    pick.id = null;
  }

  // 新しいゲームでは選びを捨てる（同じシードで始め直しても、前のゲームで選んだ歌手を残さない。宿題 H-036 の (1)）
  ui.onNewGame(resetPick);

  // T-404：役をリールで見せる（docs/api.md 9節「演出・音・振動」）。「回す」で spinTrain を1回だけ出し（結果はそこで決まる）、
  // リールは trainSpun.outcome の役のラベルで止まるのを見せるだけ（乱数を引かない。FX1）。回っているあいだの主ボタンは「止める」
  // （エンジンに何も出さない。FX3）。回っているあいだは、一覧を押す前の view（before）で描く（上がった数値と並び直しを先に見せない）。
  // 画面の中だけの演出の状態：mode は null（回す前・止まった）／'spinning'（回っている）／'frozen'（見本 spinning の静止画）。
  // event は押したときの trainSpun、reveal は止まった直後の描き直し（結果が出る小さな動き）、keep は描き直しで音を止めない印
  var trainFx = { mode: null, before: null, event: null, reveal: false, keep: false };
  ui.onNewGame(function () {
    trainFx.mode = null;
    trainFx.before = null;
    trainFx.event = null;
    trainFx.reveal = false;
  });

  function outcomeLabel(key) {
    var list = Dopa.config.train.outcomes;
    for (var i = 0; i < list.length; i++) if (list[i].key === key) return list[i].label;
    return key;
  }

  // 回っている途中に決まった順で出す字（役のラベル。乱数を使わない）
  function outcomeGlyphs() {
    return Dopa.config.train.outcomes.map(function (o) { return o.label; });
  }

  function selectedId(v) {
    var t = v.train;
    if (t.result) return t.result.singerId;
    if (pick.key !== trainKey(v) || !ui.findAction('spinTrain', 'singerId', pick.id)) {
      var a = Dopa.engine.actions(ui.app.state)[0];
      pick.key = trainKey(v);
      pick.id = a && a.type === 'spinTrain' ? a.singerId : null;
    }
    return pick.id;
  }

  function teamLabel(v, key) {
    for (var i = 0; i < v.teams.length; i++) if (v.teams[i].key === key) return v.teams[i].label;
    return key;
  }

  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }

  function stat(s, row, key) {
    var capped = row && row.capped.indexOf(key) >= 0;
    return el('span', { class: 'tr-stat', 'data-field': key, 'data-nowrap': true }, [
      el('span', { class: 'tr-stat-label', text: field(key) }),
      el('strong', { class: 'tr-stat-num', text: String(s[key]) }),
      s.ranks ? el('span', { class: 'tr-rank', text: s.ranks[key] }) : null,
      capped ? el('span', { class: 'chip tr-cap', 'data-capped': key, text: '上限' }) : null,
    ]);
  }

  function upLabel(row) {
    return row && row.rankUp ? row.rankUp.pLabel : '—';
  }

  // 一覧の1行：.tr-item に行（選ぶ）と「i」（くわしく見る。info が false なら出さない）を並べる。
  // 行の中は 顔 | 名前・出場の札（右上は「i」のぶん空ける）／ 印 ／ 人気・勢い | ランク↑ | ✓
  function singerRow(v, s, row, chosen, spun, info) {
    var tags = [];
    if (s.cast) tags.push(el('span', { class: 'chip tr-cast' + (s.team ? ' team-' + s.team : ''), 'data-cast': s.team || 'cast', text: s.team ? teamLabel(v, s.team) : '出場' }));
    if (s.dropped) tags.push(el('span', { class: 'chip tr-dropped', 'data-dropped': '1', text: '降板' }));
    var body = [
      ui.singerFace(s, { size: 'm' }),
      el('span', { class: 'tr-name-line' }, [el('strong', { class: 'pick-name tr-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name })].concat(tags)),
      el('span', { class: 'tr-tag-line' }, [ui.singerTag(s, { face: false })]),
      el('span', { class: 'tr-stats' }, [stat(s, row, 'popularity'), stat(s, row, 'buzz')]),
      el('span', { class: 'tr-up' }, [
        el('span', { class: 'tr-up-label', 'data-nowrap': true, text: 'ランク↑' }),
        el('strong', { class: 'tr-up-p', 'data-nowrap': true, text: upLabel(row) }),
      ]),
      el('span', { class: 'pick-mark', 'aria-hidden': 'true', text: chosen ? '✓' : '' }),
    ];
    var cls = 'pick tr-row' + (chosen ? ' picked' : '') + (s.dropped ? ' dropped' : '');
    var main = spun
      ? el('div', { class: cls + ' still', 'data-singer': s.id, 'aria-current': chosen ? 'true' : null }, body)
      : el('button', {
        type: 'button',
        class: cls,
        'data-singer': s.id,
        'aria-pressed': chosen ? 'true' : 'false',
        onclick: function () { choose(s.id); },
      }, body);
    return el('div', { class: 'tr-item' }, [main, info ? ui.singerInfoButton(s.id) : null]);
  }

  // 行を押した：選んでいる歌手を替え、描き直さずに印だけ付け替える（一覧の送り位置を保つ）
  function choose(id) {
    if (!ui.findAction('spinTrain', 'singerId', id)) return;
    pick.id = id;
    var root = document.getElementById('app');
    var rows = root.querySelectorAll('.tr-row[data-singer]');
    for (var i = 0; i < rows.length; i++) {
      var on = rows[i].getAttribute('data-singer') === id;
      rows[i].classList.toggle('picked', on);
      rows[i].setAttribute('aria-pressed', on ? 'true' : 'false');
      rows[i].querySelector('.pick-mark').textContent = on ? '✓' : '';
    }
    var v = view();
    var bar = root.querySelector('.tr-pick');
    if (bar) bar.parentNode.replaceChild(pickBar(v, id), bar);
    var btn = root.querySelector('[data-primary]');
    if (btn) btn.setAttribute('data-singer', id);
  }

  function pickBar(v, id) {
    var s = findBy(v.singers, 'id', id);
    var row = findBy(v.train.rows || [], 'singerId', id);
    return el('p', { class: 'tr-pick' }, [
      el('span', { class: 'tr-pick-label', 'data-nowrap': true, text: '選んだ歌手' }),
      s ? ui.singerTag(s, { narrow: true }) : null, // T-618：狭い形の印（顔・ジャンルの印・ランク）
      el('strong', { class: 'tr-pick-name', 'data-name': 'clip', 'data-sname': s ? s.id : null, text: s ? s.name : '—' }),
      el('span', { class: 'tr-pick-up', 'data-nowrap': true, text: 'ランク↑ ' + upLabel(row) }),
    ]);
  }

  function oddsTable(t) {
    return el('div', { class: 'tr-odds', 'aria-label': '役の確率の目安' }, [
      el('div', { class: 'tr-odds-grid' }, t.odds.map(function (o) {
        return el('p', { class: 'tr-odd odd-' + o.key, 'data-odd': o.key }, [
          el('span', { class: 'tr-odd-label', 'data-nowrap': true, text: o.label }),
          el('strong', { class: 'tr-odd-p', 'data-nowrap': true, text: o.pLabel }),
          el('span', { class: 'tr-odd-gain', text: o.gain }),
        ]);
      })),
    ]);
  }

  // 回したあとの数値の行（止まったときだけ。glow：止まった直後で、ランクが上がった行の印を光らせる飾り）
  function resultPanel(r, glow) {
    return el('div', { class: 'tr-result out-' + r.outcome, 'data-outcome': r.outcome }, [
      el('ul', { class: 'tr-changes' }, r.changes.map(function (c) {
        var up = c.rankBefore !== null && c.rankBefore !== undefined && c.rankBefore !== c.rankAfter;
        return el('li', { class: 'tr-change', 'data-field': c.field }, [
          el('span', { class: 'tr-change-label', 'data-nowrap': true, text: c.label }),
          el('span', { class: 'tr-change-num', 'data-nowrap': true, text: c.before + ' → ' + c.after }),
          c.rankBefore !== null && c.rankBefore !== undefined
            ? el('span', { class: 'tr-change-rank' + (up ? ' up' : '') + (up && glow ? ' glow' : ''), 'data-nowrap': true, text: 'ランク ' + c.rankBefore + ' → ' + c.rankAfter })
            : null,
        ]);
      })),
      r.rankUp ? el('p', { class: 'tr-rankup' + (glow ? ' glow' : ''), 'data-nowrap': true, text: 'ランクアップ！' }) : null,
    ]);
  }

  // 役のスロット（暗い箱）：役のリール1本と歌手の名前と印。その下に、回す前と回っている途中は役の確率の目安、止まったら上がった数値。
  // mode：idle（回す前）・spinning・frozen（見本の静止画）・stopped。lv は一覧を描く view（回っているあいだは押す前の view。
  // 名前の印のランクを止まる前に変えない）
  function slotPanel(v, lv, mode, reel, reveal) {
    var t = v.train;
    var r = t.result;
    var s = r ? findBy(lv.singers, 'id', r.singerId) : null;
    var stopped = mode === 'stopped';
    var label = stopped && r.outcome !== 'miss' ? el('span', { class: 'tr-out-mark', 'aria-hidden': 'true', text: '！' }) : null;
    return el('section', { class: 'tr-slot' + (stopped ? ' out-' + r.outcome : '') + (stopped && reveal ? ' reveal' : ''), 'data-mode': mode }, [
      el('p', { class: 'tr-out' }, [
        el('span', { class: 'tr-reel-wrap' }, [reel, label]),
        mode === 'idle'
          ? el('span', { class: 'tr-odds-head', 'data-nowrap': true, text: '役の確率の目安' })
          : el('strong', { class: 'tr-out-name', 'data-name': 'clip', 'data-sname': s ? s.id : null, text: s ? s.name : r.singerId }),
        mode !== 'idle' && s ? el('span', { class: 'tr-out-tag' }, [ui.singerTag(s)]) : null, // T-618：結果の箱の印（入らなければ次の行）
      ]),
      stopped ? resultPanel(r, reveal && !ui.motion.reduced()) : oddsTable(t),
    ]);
  }

  // 主ボタンの行：回す前「回す」、回っている（見本の静止画も）「止める」、止まったら「決めて先へ」
  // 「回す」は押したときに選んでいる歌手（pick.id）の spinTrain を actions() から引いて出す（行を押しても描き直さないので）
  function trainPrimary(v, mode, id) {
    if (mode === 'idle') {
      return el('div', { class: 'actions' }, [
        el('button', {
          type: 'button',
          class: 'primary',
          'data-primary': true,
          'data-singer': id,
          text: '回す',
          disabled: !ui.findAction('spinTrain', 'singerId', id),
          onclick: spinTrain,
        }),
      ]);
    }
    if (mode === 'spinning' || mode === 'frozen') {
      return el('div', { class: 'actions' }, [
        el('button', { type: 'button', class: 'primary stop', 'data-primary': true, text: '止める', onclick: stopTrain }),
      ]);
    }
    return ui.notice.foot(ui.primaryRow('決めて先へ', v.train.canProceed ? ui.findAction('proceed') : null)); // T-607：「まもなく年の進行へ戻る」の1行
  }

  // 「回す」：spinTrain を1回だけ出す。演出を動かすとき（遊んでいる・live）は、押す前の view を覚えてリールを回して描く
  function spinTrain() {
    var a = ui.findAction('spinTrain', 'singerId', pick.id);
    if (!a) return;
    var before = view();
    var r = ui.act(a);
    var e = r ? r.events.filter(function (x) { return x.type === 'trainSpun'; })[0] : null;
    if (e && ui.motion.active()) {
      trainFx.mode = 'spinning';
      trainFx.before = before;
      trainFx.event = e;
    } else {
      trainFx.mode = null;
      trainFx.before = null;
    }
    ui.route();
  }

  // 「止める」：エンジンに何も出さない。回っていればその場で止め（止まった処理は trainStopped）、見本の静止画なら止まった絵に描き直す
  function stopTrain() {
    if (ui.reel.stop()) return;
    trainFx.mode = null;
    trainFx.before = null;
    ui.show('train');
  }

  // リールが止まった：止まった絵に描き直し（結果が出る小さな動き）、役の音と振動を求める。
  // 描き直しの leave() で、止まった音（stop）を切らないように keep を立てる
  function trainStopped() {
    var e = trainFx.event;
    trainFx.mode = null;
    trainFx.before = null;
    trainFx.event = null;
    trainFx.reveal = true;
    trainFx.keep = true;
    ui.show('train');
    trainFx.keep = false;
    trainFx.reveal = false;
    if (!e) return;
    if (e.outcome === 'jackpot') {
      ui.sound.cue('jackpot');
      ui.vibe.buzz('jackpot');
    } else ui.sound.cue(e.outcome === 'miss' ? 'miss' : 'win');
    var res = view().train.result;
    if (res && res.rankUp) ui.vibe.buzz('rank');
  }

  function renderTrain(root) {
    var v = view();
    var t = v.train;
    var spun = !!t.result;
    var mode = !spun ? 'idle' : (trainFx.mode === 'spinning' || trainFx.mode === 'frozen') && trainFx.before ? trainFx.mode : 'stopped';
    if (mode === 'idle' || mode === 'stopped') {
      trainFx.mode = null;
      trainFx.before = null;
    }
    var id = selectedId(v);
    // 回っているあいだは、押す前の view で一覧を描く（数値と並びは止まってから）。選んだ歌手は回した歌手
    var lv = mode === 'spinning' || mode === 'frozen' ? trainFx.before : v;
    var info = lv === v; // 「i」は回っているあいだは出さない
    var rows = lv.singers.map(function (s) {
      return singerRow(lv, s, findBy(lv.train.rows || [], 'singerId', s.id), s.id === id, spun, info);
    });
    var list = el('div', { class: 'scroll pick-list tr-list', 'aria-label': '顔ぶれ' }, [el('div', { class: 'pick-group' }, rows)]);
    var reel = ui.reel.create({ class: 'tr-reel' });
    if (mode === 'stopped') {
      reel.textContent = outcomeLabel(t.result.outcome);
      reel.setAttribute('data-reel', 'stopped');
    } else if (mode === 'frozen') ui.reel.freeze([reel], [Dopa.config.train.outcomes[TRAIN_FREEZE].label]);
    var screen = el('div', { class: 'screen prep train fit', 'data-season': t.season }, [
      ui.eventHead(v, t.label, spun ? null : '1人を選んでスロットを回す。はずれでも下がらない。'),
      slotPanel(v, lv, mode, reel, trainFx.reveal),
      list,
      spun ? null : pickBar(v, id),
      trainPrimary(v, mode, id),
    ]);
    root.appendChild(screen);
    // 選んでいる歌手の行が箱の中に見えていなければ、見える位置まで送る（id で追う）。
    // 回したあとは一覧が人気順に並び直るので、結果の歌手の行がどこにあっても見えるようにする
    // 行は .tr-item（「i」の位置の基準。position: relative）の中にあるので、箱の中の位置は .tr-item で測る
    var node = list.querySelector('[data-singer="' + id + '"]');
    if (node) node = node.parentNode;
    if (node && node.offsetTop + node.offsetHeight > list.clientHeight) {
      list.scrollTop = Math.max(0, node.offsetTop - (list.clientHeight - node.offsetHeight) / 2);
    }
    ui.singerInfo.flush(); // 見本 info：くわしく見るシートを開いた形（ui.singerInfo.queue）
    // T-607：止まったあと（知らせだけの画面）は、上がった数とランクを見せて、触らずに待つか押せば年の進行へ戻る（ui.notice。src/ui/fx.js）。
    // 「i」（くわしく見る）は押しても戻らない（押した音が行に届かない）。シートを開いているあいだに時間が来たら待ちを入れ直す
    if (mode === 'stopped') ui.notice.arm(screen);
    if (mode !== 'spinning') return;
    var e = trainFx.event;
    ui.reel.spin([reel], [outcomeLabel(e ? e.outcome : t.result.outcome)], 'trainSpin', trainStopped, { fx: TRAIN_FX, root: screen, glyphs: outcomeGlyphs() });
  }

  // ---- stage（演出の発注：選ぶ／外す。選ばずに proceed してよい。最少1タップ） ----
  function renderStage(root) {
    var v = view();
    var st = v.stage;
    var cards = st.options.map(function (o) {
      var action = ui.findAction('toggleStage', 'stage', o.id);
      var off = !action || (!o.picked && !o.canPick);
      return el('button', {
        type: 'button',
        class: 'pick stage' + (o.picked ? ' picked' : '') + (off ? ' off' : ''),
        'data-stage': o.id,
        'aria-pressed': o.picked ? 'true' : 'false',
        disabled: off,
        onclick: function () { ui.run(action); },
      }, [
        el('span', { class: 'pick-main' }, [
          el('strong', { class: 'pick-name', text: o.name }),
          el('span', { class: 'pick-memo', text: o.effect }),
        ]),
        ui.pickCost(ui.fmt.money(o.cost), !o.picked && !o.canPick),
        el('span', { class: 'pick-mark', 'aria-hidden': 'true', text: o.picked ? '✓' : '' }),
      ]);
    });
    root.appendChild(
      el('div', { class: 'screen prep stage fit' }, [
        ui.eventHead(v, '演出の発注', '残りの予算で買えるものだけ選べる。\n選ばずに進んでもよい。'), // 文の切れ目で折る（幅320・360で1〜2字だけこぼれないように。prep.css。T-306）
        el('p', { class: 'st-rest' }, [
          el('span', { 'data-nowrap': true, text: '選んだあとの残り' }),
          el('strong', { class: 'st-rest-num' + (st.restAfter < 0 ? ' neg' : ''), 'data-nowrap': true, text: ui.fmt.money(st.restAfter) }),
        ]),
        el('div', { class: 'scroll pick-list' }, [el('div', { class: 'pick-group' }, cards)]),
        ui.primaryRow('決めて先へ', ui.findAction('proceed')),
      ]),
    );
  }

  // ---- guest（急な話：呼ぶ（inviteGuest）か見送る（passGuest）。どちらもイベントを閉じる1タップ） ----
  // 主ボタン（いちばん下）は「見送る」：actions()[0]（docs/api.md 5節）で、お金を使わない選び方。「呼ぶ」はその上に置く（V1）
  function renderGuest(root) {
    var v = view();
    var g = v.guest;
    // 呼べるかは actions() に inviteGuest があるかで決める。canInvite が false の分岐（注と赤字の残り）は T-306 で消した：
    // エンジンは呼べない状態で急な話を開かない（宿題 H-035 の (1)）
    var invite = ui.findAction('inviteGuest');
    var row = function (label, value, cls) {
      return el('p', { class: 'gu-row' }, [
        el('span', { class: 'gu-label', 'data-nowrap': true, text: label }),
        el('strong', { class: cls, 'data-nowrap': true, text: value }),
      ]);
    };
    var actions = el('div', { class: 'actions' }, [
      invite
        ? el('button', { type: 'button', class: 'gu-invite', 'data-invite': '1', text: '呼ぶ（' + ui.fmt.money(g.cost) + '）', onclick: function () { ui.run(invite); } })
        : null,
      el('button', { type: 'button', class: 'primary', 'data-primary': true, text: '見送る', disabled: !ui.findAction('passGuest'), onclick: function () { ui.run(ui.findAction('passGuest')); } }),
    ]);
    root.appendChild(
      el('div', { class: 'screen prep guest fit' }, [
        ui.eventHead(v, '急な話', '呼ぶと、本番の決まった時刻に視聴率が跳ねる。'),
        el('section', { class: 'gu-card' }, [
          el('p', { class: 'gu-what', text: g.what }),
          el('p', { class: 'gu-name', text: g.name }),
          row('出演料', ui.fmt.money(g.cost), 'gu-cost'),
          row('出る時刻', '本番の ' + g.atLabel, 'gu-at'),
          row('呼んだあとの残り', ui.fmt.money(g.leftAfter), 'gu-left'),
        ]),
        actions,
      ]),
    );
  }

  // ---- 見本（決まったシードと決まった操作。UC5） ----
  function trainAt(season) {
    return function (v, s) {
      return s.phase === 'train' && v.year === 1 && v.train.season === season;
    };
  }

  // （なし）＝1年目の春の育成スピンの回す前
  function trainOpen(seed) {
    resetPick();
    ui.newGame(seed);
    if (!ui.drive(trainAt('spring'))) throw new Error('春の育成スピンに着きません（seed ' + seed + '）');
  }

  // 自己テスト（src/ui/selftest-singer.js）が印を比べる view：回っているあいだは一覧を押す前の view で描くので、それを返す（ほかは null）
  ui.trainShownView = function () {
    return (trainFx.mode === 'spinning' || trainFx.mode === 'frozen') && trainFx.before ? trainFx.before : null;
  };

  ui.defineScreen('train', {
    render: renderTrain,
    // 画面を離れるとき：リールのタイマーと鳴っている音を止める（FX1）。止まった直後の描き直し（keep）では音を止めない
    leave: function () {
      ui.reel.cancel();
      ui.notice.cancel();
      ui.singerInfo.close();
      if (!trainFx.keep) ui.sound.stopAll();
    },
    open: trainOpen,
    presets: {
      // 回している途中：（なし）と同じ歌手（actions()[0]）で「回す」を押した直後（spinTrain は出した。リールは決まった字で止めた静止画。
      // 一覧は押す前の view。主ボタン「止める」）
      spinning: function (seed) {
        trainOpen(seed);
        var v = view();
        var id = selectedId(v);
        var a = ui.findAction('spinTrain', 'singerId', id);
        if (!a) return false;
        ui.act(a);
        trainFx.mode = 'frozen';
        trainFx.before = v;
        trainFx.event = ui.app.events.filter(function (x) { return x.type === 'trainSpun'; })[0] || null;
        return !!view().train.result;
      },
      // 大当たりでランクが上がった：1年目の春の育成スピンで大当たりになるシードを seed から順に探し、
      // そのシードで actions() の並びの歌手を順に試して、ランクが上がる最初の歌手で回す
      spun: function (seed) {
        resetPick();
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(trainAt('spring'))) continue;
          var base = ui.app.state;
          var list = Dopa.engine.actions(base);
          for (var i = 0; i < list.length; i++) {
            var r = Dopa.engine.apply(base, list[i]);
            var res = Dopa.engine.view(r.state).train.result;
            if (res.outcome !== 'jackpot') break; // 役は歌手によらない（docs/api.md 5節）ので、このシードは大当たりにならない
            if (res.rankUp) {
              ui.app.state = base;
              ui.act(list[i]);
              return true;
            }
          }
        }
        return false;
      },
      // 秋の育成スピンの回す前：出場が決まった歌手がいる。10月5日より前に降板した歌手がいるシードを seed から順に探し、
      // 一覧でその歌手（並びで最初の降板した歌手）を選んでおく（降板した歌手も選べる。D-045。選ぶのは画面の中だけ）
      autumn: function (seed) {
        resetPick();
        var found = ui.findSeed(seed, PRESET_TRIES, function (v, s) {
          return trainAt('autumn')(v, s) && v.singers.some(function (x) { return x.dropped; });
        });
        if (found === null) return false;
        var v = view();
        var d = v.singers.filter(function (x) { return x.dropped; })[0];
        pick.key = trainKey(v);
        pick.id = d.id;
        return !!ui.findAction('spinTrain', 'singerId', d.id);
      },
      // くわしく見るシートを開いた静止画（T-618）：1年目の春の育成スピンの回す前（（なし）と同じ）の一覧で、いちばん文字が多い歌手の
      // シートを開く。いちばん文字が多い＝仲よし・不仲の数がいちばん多く、同じなら紹介の一文と持ち味の効き目の一文の字数の合計が
      // いちばん多い（同じなら一覧の並びの先。offer:info と同じ選び方）。裏の主ボタン「回す」は押せる状態（シートが押せなくしている）
      info: function (seed) {
        trainOpen(seed);
        var best = null;
        view().singers.forEach(function (s) {
          var score = (s.relations || []).length * INFO_REL_WEIGHT + String(s.blurb || '').length + (s.trait ? String(s.trait.text).length : 0);
          if (!best || score > best.score) best = { score: score, id: s.id };
        });
        if (!best) return false;
        ui.singerInfo.queue(best.id);
        return true;
      },
    },
  });

  ui.defineScreen('stage', {
    render: renderStage,
    // （なし）＝1年目の演出の発注（予算に余裕がある）
    open: ui.openAt('stage', 1),
    presets: {
      // 予算が少なく、買えないものが多い：1年目の演出の発注で、押せない演出が POOR_OFF_MIN 個以上のシードを seed から順に探す
      poor: function (seed) {
        return ui.findSeed(seed, PRESET_TRIES, function (v, s) {
          return s.phase === 'stage' && v.year === 1 && v.stage.options.filter(function (o) { return !o.canPick; }).length >= POOR_OFF_MIN;
        }) !== null;
      },
    },
  });

  // 急な話は勝手に起きる（4.3節）ので、1年目に急な話が開くシードを seed から順に探す（見本なしの ?screen=guest も同じ）
  function guestAt(seed) {
    return ui.findSeed(seed, PRESET_TRIES, function (v, s) {
      return s.phase === 'guest' && v.year === 1;
    });
  }

  ui.defineScreen('guest', {
    render: renderGuest,
    open: function (seed) {
      if (guestAt(seed) === null) throw new Error('急な話が開くシードがありません（seed ' + seed + ' から ' + PRESET_TRIES + '個）');
    },
    presets: {},
  });
})();
