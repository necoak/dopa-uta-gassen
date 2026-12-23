// 画面 news・cut・trouble（スポンサーのニュース・ケチ進行・降板の知らせ。T-208。企画書2節「勝手に起きるもの」「ケチ進行」・10節「権利」、
// docs/api.md 4.3節・4.4節・5節・7節の news（T-204 の leftAfter・toCut）・cut（options[].leftAfter）・trouble（candidates[].leftAfter・countAfterShrink）。
// D-013・D-019・D-021・D-023）。
// どれも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。押せるかどうかは actions() と view（canSearch・canProceed）で決める。
// 数（残り・足りない額・削ったあとの残り・代役を立てたあとの残り・詰めたあとの組の数）は view の値をそのまま出す（UI で足し引きしない）。
// news → cut、trouble → cut と画面が続くのは止めない（PM が決めたこと：宿題 H-011 の (4)）。ui.route が phase のとおりに切りかえる。
// 見出しは ui.eventHead、主ボタンの行は ui.primaryRow、見本の作り方は ui.drive・ui.at・ui.newGame（src/ui/app.js）。
// 見た目は src/styles/incident.css（選ぶカード .pick* は screens.css）。
// トラブルの言い方は config（trouble.kinds.heavy のラベル）のとおり、ぼかした言い方にとどめる（企画書10節）
// T-605（企画書15.2・15.2a）：降板した歌手と代役の候補に印（full）。降板した歌手は名前と印の欄、候補は行の右上の「i」でくわしく見るシート。
// ケチ進行の文の中の名前（エンジンが作る文）には印を付けない（宿題 H-062 (2)）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 画面だけの数（UC6。ゲームの数ではない）
  var PRESET_TRIES = 200; // 見本を探すシードの数
  var CUT_POLICY = 'popular'; // cut の見本を作るときの AI（docs/api.md 9.5節。人気の上から取り、演出も急な話も買うので、削り方が多くなる）
  var CUT_KINDS_MIN = 5; // cut の見本「削り方がいちばん多い」：削り方の種類（司会・歌手・演出・中継・使い回し）がこれ以上
  var STEP_CAP = 20000; // 見本を作るときに1回に出す操作の上限（止まらない作りの見張り。app.js の DRIVE_CAP と同じ役）

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }

  function labelOf(list, key) {
    var x = findBy(list, 'key', key);
    return x ? x.label : key;
  }

  function moneyRow(cls, label, value, neg) {
    return el('p', { class: 'ic-row ' + cls }, [
      el('span', { class: 'ic-row-label', 'data-nowrap': true, text: label }),
      el('strong', { class: 'ic-row-num' + (neg ? ' neg' : ''), 'data-nowrap': true, text: value }),
    ]);
  }

  // ---- news（スポンサーのニュース：好調は知らせだけの画面で、止めずに年の進行へ戻る＝T-607。不祥事なら代わり探しを1回まで → 決めて先へ） ----
  // T-405：代わり探しをリールで見せる（docs/api.md 9節「演出・音・振動」）。「代わりのスポンサーを探す」で searchSponsor を1回だけ出し
  // （見つかるかはそこで決まる）、リールは sponsorSearched.found の字で止まるのを見せるだけ（乱数を引かない。FX1）。
  // 回っているあいだは押す前の view で「先へ進んだあとの残り」を描き（結果を先に見せない）、主ボタンは「止める」（エンジンに何も出さない。FX3）。
  // 止まったら描き直して結果を出し、見つかった win・見つからない miss を求める。知らせそのもの（好調・不祥事）の音と振動は、
  // この画面では鳴らさない（年の進行の知らせ T-406 で鳴らす。PM が決めたこと）
  var SEARCH_FX = 'reel:search'; // 演出の名前（ui.motion.log の name・画面の根の data-fx）
  var SEARCH_LABEL = { found: '見つかった', none: '見つからない' }; // リールの止まる字（画面の言葉）
  var SEARCH_GLYPHS = [SEARCH_LABEL.found, '？', SEARCH_LABEL.none, '？']; // 回っている途中に決まった順で出す字
  var SEARCH_FREEZE = '？'; // 見本 news:searching の、回っている途中で止めた字（決まった字）
  var SEARCH_CUE = { found: 'win', none: 'miss' }; // 止まったときに求める音
  // 画面の中だけの演出の状態。mode：null／'spinning'（回っている）／'frozen'（見本 searching の静止画）。
  // before：searchSponsor を出す前の view、found：sponsorSearched.found、reveal：止まった直後の描き直し、keep：描き直しで音を止めない印
  var newsFx = { mode: null, before: null, found: null, reveal: false, keep: false };
  function resetNewsFx() {
    newsFx.mode = null;
    newsFx.before = null;
    newsFx.found = null;
    newsFx.reveal = false;
  }
  ui.onNewGame(resetNewsFx);

  function searchLabel(found) {
    return found ? SEARCH_LABEL.found : SEARCH_LABEL.none;
  }

  // 「代わりのスポンサーを探す」：searchSponsor を1回だけ出し、演出を動かすとき（遊んでいる・live）はリールを回して描く
  function searchSponsor() {
    var a = ui.findAction('searchSponsor');
    if (!a) return;
    var before = view();
    var r = ui.act(a);
    var ev = r ? r.events.filter(function (e) { return e.type === 'sponsorSearched'; })[0] : null;
    resetNewsFx();
    if (ev && ui.motion.active() && r.state.phase === 'news') {
      newsFx.mode = 'spinning';
      newsFx.before = before;
      newsFx.found = !!ev.found;
    }
    ui.route();
  }
  // 「止める」：エンジンに何も出さない。回っていればその場で止め（止まった処理は searchStopped）、見本の静止画なら結果に描き直す
  function stopSearch() {
    if (ui.reel.stop()) return;
    resetNewsFx();
    ui.show('news');
  }
  // リールが止まった：結果を描き直し（小さな動き）、見つかった win・見つからない miss を求める。
  // 描き直しの leave() で、止まった音（stop）を切らないように keep を立てる
  function searchStopped() {
    var found = newsFx.found;
    resetNewsFx();
    newsFx.reveal = true;
    newsFx.keep = true;
    ui.show('news');
    newsFx.keep = false;
    newsFx.reveal = false;
    ui.sound.cue(found ? SEARCH_CUE.found : SEARCH_CUE.none);
  }

  function searchPart(n, mode, reel) {
    if (n.kind === 'boom') return null;
    if (mode) {
      return el('section', { class: 'nw-search nw-spin' }, [
        el('p', { class: 'nw-spin-label', 'data-nowrap': true, text: '代わりのスポンサーを探している…' }),
        el('p', { class: 'nw-spin-reel' }, [reel]),
      ]);
    }
    if (n.searched) {
      var box = ui.reel.create({ class: 'nw-reel small' });
      box.textContent = searchLabel(n.found);
      box.setAttribute('data-reel', 'stopped');
      var cls = 'nw-search nw-result ' + (n.found ? 'found' : 'none') + (newsFx.reveal ? ' reveal' : '');
      return el('section', { class: cls, 'data-found': n.found ? '1' : '0' }, [
        el('p', { class: 'nw-result-head' }, [
          el('span', { class: 'nw-result-label', 'data-nowrap': true, text: '代わり探し' }),
          box,
        ]),
        n.found && n.replacement
          ? el('p', { class: 'nw-rep' }, [
            el('strong', { class: 'nw-rep-name', text: n.replacement.name }),
            el('span', { class: 'delta up nw-rep-add', 'data-nowrap': true, text: '協賛 ' + ui.fmt.delta(n.replacement.add) }),
          ])
          : el('p', { class: 'nw-rep none', text: '撤退の穴は埋まらなかった' }),
      ]);
    }
    var search = n.canSearch ? ui.findAction('searchSponsor') : null;
    if (!search) return el('p', { class: 'note nw-nosearch', text: '代わりのスポンサーを探す当てがない' });
    return el('section', { class: 'nw-search' }, [
      el('button', { type: 'button', class: 'nw-search-btn', 'data-search': '1', text: '代わりのスポンサーを探す（1回だけ）', onclick: searchSponsor }),
    ]);
  }

  // 知らせの帯（飾り）：好調は明るい帯、不祥事は赤い帯。音と振動はこの画面では出さない（T-406 の年の進行の知らせで出す）
  function newsBand(kind) {
    return el('p', { class: 'nw-band kind-' + kind, 'aria-hidden': 'true' }, [
      el('span', { class: 'nw-band-mark', text: kind === 'boom' ? '▲' : '！' }),
      el('span', { class: 'nw-band-text', 'data-nowrap': true, text: 'ニュース速報' }),
    ]);
  }

  function renderNews(root) {
    var v = view();
    var n = v.news;
    var mode = n.searched && newsFx.before && (newsFx.mode === 'spinning' || newsFx.mode === 'frozen') ? newsFx.mode : null;
    if (!mode) newsFx.mode = null;
    // 回っているあいだは、押す前の view の残りと注意を出す（結果を先に見せない）
    var shown = mode ? newsFx.before.news : n;
    var reel = null;
    if (mode) {
      reel = ui.reel.create({ class: 'nw-reel' });
      if (mode === 'frozen') ui.reel.freeze([reel], [SEARCH_FREEZE]);
    }
    // 知らせが出たときの動き（飾り。見本と描き直しでは付けない＝開いた最初の描き方だけ。動きを減らす設定では CSS が止める）
    var enter = !ui.still && !n.searched;
    var foot = mode
      ? el('div', { class: 'actions' }, [
        el('button', { type: 'button', class: 'primary stop', 'data-primary': true, text: '止める', onclick: stopSearch }),
      ])
      : ui.notice.foot(ui.primaryRow('決めて先へ', ui.findAction('proceed'))); // T-607：好調（知らせだけの画面）なら「まもなく年の進行へ戻る」の1行
    var screen = el('div', { class: 'screen incident news fit', 'data-kind': n.kind }, [
      ui.eventHead(v, 'ニュース', 'スポンサーの知らせ。予算が動く。'),
      el('section', { class: 'nw-card kind-' + n.kind + (enter ? ' enter' : '') }, [
        newsBand(n.kind),
        el('p', { class: 'nw-top' }, [
          el('span', { class: 'chip nw-kind kind-' + n.kind, 'data-nowrap': true, text: n.kindLabel }),
          el('span', { class: 'nw-sponsor', text: n.sponsorName }),
        ]),
        el('h3', { class: 'nw-headline' }, ui.phrases(n.headline)),
        el('p', { class: 'ic-row nw-delta' }, [
          el('span', { class: 'ic-row-label', 'data-nowrap': true, text: n.kind === 'boom' ? '追加の協賛' : '撤退で減る予算' }),
          el('strong', { class: 'delta ' + (n.delta >= 0 ? 'up' : 'down'), 'data-nowrap': true, text: ui.fmt.delta(n.delta) }),
        ]),
      ]),
      searchPart(n, mode, reel),
      el('section', { class: 'nw-after' }, [
        moneyRow('nw-left', '先へ進んだあとの残り', ui.fmt.money(shown.leftAfter), shown.leftAfter < 0),
        shown.toCut ? el('p', { class: 'ic-warn nw-tocut', 'data-tocut': '1', text: '残りが0を割る。先へ進むとケチ進行に入る' }) : null,
      ]),
      foot,
    ]);
    root.appendChild(screen);
    // T-607：好調（知らせだけの画面）は、触らずに待つか押せば年の進行へ戻る。遊んでいるときは年の進行の上の知らせで出して戻す
    // （src/ui/screen-year.js）ので、この画面に来るのは演出を動かさないとき（見本・?screen=）だけ（ui.notice。src/ui/fx.js）
    if (!mode) ui.notice.arm(screen);
    if (mode !== 'spinning') return;
    ui.reel.spin([reel], [searchLabel(newsFx.found)], 'searchSpin', searchStopped, { fx: SEARCH_FX, root: screen, glyphs: SEARCH_GLYPHS });
  }

  // ---- cut（ケチ進行：削り方を選ぶ（1つずつ）→ 0以上に戻ったら決めて先へ） ----
  // T-620（企画書15.3「ケチ進行にも『おまかせで削る』を置く」。docs/api.md 11.3 (r3) (c)・(r4)。D-072 (k2)(k3)）：
  // - 0を割っているあいだは、主ボタン「決めて先へ」（押せない）の上に「おまかせで削る」（actions() に autoCut があるときだけ。打診の
  //   「おまかせで残りを埋める」と同じ置き方・同じ形の ghost。[data-auto]）。押すと autoCut を1回だけ出す（どの削り方を何回するかは
  //   エンジンが決める）。描き直した画面では、いま削った行（この操作の cutDone の数だけ、やったことの終わりから）に印（.just）を付け、
  //   戻った残りは予算の残りの欄（view.cut.left）で見せる
  // - 0以上に戻ったら（actions() が proceed だけ＝view の notice.only）知らせだけの画面：触らずに notice.holdSec 秒か、画面を押せば
  //   年の進行へ戻る（ui.notice。src/ui/fx.js）。1つずつ削って戻したときも同じ
  function cutRow(o) {
    var action = ui.findAction('cut', 'id', o.id);
    return el('button', {
      type: 'button',
      class: 'pick ct-opt kind-' + o.kind + (action ? '' : ' off'),
      'data-cut': o.id,
      'data-kind': o.kind,
      disabled: !action,
      onclick: function () { ui.run(action); },
    }, [
      el('span', { class: 'pick-main' }, [
        el('strong', { class: 'pick-name ct-label', text: o.label }),
        el('span', { class: 'pick-memo ct-loss', text: '失うもの：' + o.loss }),
      ]),
      el('span', { class: 'ct-gain' }, [
        el('strong', { class: 'delta up ct-gain-num', 'data-nowrap': true, text: ui.fmt.delta(o.gain) }),
        el('span', { class: 'ct-after' + (o.leftAfter < 0 ? ' neg' : ''), 'data-nowrap': true, text: '残り ' + ui.fmt.money(o.leftAfter) }),
      ]),
    ]);
  }

  function renderCut(root, ctx) {
    var v = view();
    var c = v.cut;
    // いま削った行の数（直前の操作の cutDone。おまかせなら複数）。見本と開き直し（イベントなし）では 0
    var fresh = ((ctx && ctx.events) || []).filter(function (e) { return e.type === 'cutDone'; }).length;
    var done = c.done.length
      ? el('section', { class: 'ct-done' }, [
        el('h3', { class: 'ct-sub', 'data-nowrap': true, text: 'やったこと' }),
        el('ul', { class: 'ct-done-list' }, c.done.map(function (d, i) {
          return el('li', { class: 'ct-done-item' + (i >= c.done.length - fresh ? ' just' : ''), text: d });
        })),
      ])
      : null;
    var auto = ui.findAction('autoCut');
    var actions = ui.notice.foot(ui.primaryRow('決めて先へ', c.canProceed ? ui.findAction('proceed') : null));
    if (auto) {
      actions.insertBefore(el('button', { type: 'button', class: 'ghost ct-auto', 'data-auto': '1', text: 'おまかせで削る', onclick: function () { ui.run(auto); } }), actions.firstChild);
    }
    var screen = el('div', { class: 'screen incident cut fit', 'data-can-proceed': c.canProceed ? '1' : '0' }, [
      ui.eventHead(v, 'ケチ進行'),
      el('section', { class: 'ct-need' + (c.canProceed ? ' ok' : '') }, [
        el('div', { class: 'ct-need-nums' }, [
          moneyRow('ct-left', '予算の残り', ui.fmt.money(c.left), c.left < 0),
          moneyRow('ct-short', '足りない額', ui.fmt.money(c.need), c.need > 0),
        ]),
        el('p', { class: 'ct-need-text', text: c.canProceed ? '0以上に戻った。先へ進める' : '予算が0を割った。削って0以上に戻すまで先へ進めない' }),
      ]),
      el('div', { class: 'scroll pick-list ct-list', 'aria-label': '削り方' }, [
        done,
        c.options.length ? el('h3', { class: 'ct-sub', 'data-nowrap': true, text: '削り方（失うものの小さい順）' }) : null,
        el('div', { class: 'pick-group ct-opts' }, c.options.map(cutRow)),
      ]),
      actions,
    ]);
    root.appendChild(screen);
    ui.notice.arm(screen); // T-620：0以上に戻ったあと（知らせだけの画面）なら待ちを始める。0を割っているあいだは何もしない
  }

  // ---- trouble（降板の知らせ：代役を立てる（substitute）か、枠を詰める（shrink）。どちらもイベントを閉じる1タップ） ----
  // 主ボタン（いちばん下）は「枠を詰める」：actions()[0]（docs/api.md 5節）。代役の候補はその上に並べる（V1。guest と同じ形）
  function candRow(v, c) {
    var s = findBy(v.singers, 'id', c.singerId);
    var action = ui.findAction('substitute', 'singerId', c.singerId);
    // T-605：行は .tb-item（行のボタンと「i」）に入れ、「i」は行の右上に重ねる（行を押すと代役が決まるので、くわしく見るのは「i」だけ。
    // 打診の .of-item と同じ作り）。行の中は 名前／印（右は「i」のぶん空ける）／ 性格の札・人気 | ギャラと残り
    var row = el('button', {
      type: 'button',
      class: 'pick tb-cand' + (action ? '' : ' off'),
      'data-singer': c.singerId,
      disabled: !action,
      onclick: function () { ui.run(action); },
    }, [
      // 名前は1行目を横いっぱいに使い、人気とギャラ・残りは下の行に並べる（幅320・長い名前でも名前を切らない。宿題 H-037 の (5)）
      el('strong', { class: 'pick-name tb-cand-name', 'data-name': 'clip', 'data-sname': s ? s.id : null, text: s ? s.name : c.singerId }),
      s ? el('span', { class: 'tb-cand-tag' }, [ui.singerTag(s)]) : null,
      // 2行目の左：性格の札（view の kindLabel をそのまま。並びも view のまま。D-061・T-505）と人気。入らなければ札と人気を2段に
      el('span', { class: 'tb-cand-sub' }, [
        c.kindLabel ? el('span', { class: 'tb-cand-kind', 'data-kind': c.kind, 'data-nowrap': true, text: c.kindLabel }) : null,
        el('span', { class: 'tb-cand-pop', 'data-nowrap': true, text: s ? '人気 ' + s.popularity + '・' + s.tierLabel : '' }),
      ]),
      el('span', { class: 'tb-cand-money' }, [
        el('strong', { class: 'tb-fee', 'data-nowrap': true, text: 'ギャラ ' + ui.fmt.money(c.fee) }),
        el('span', { class: 'tb-after' + (c.leftAfter < 0 ? ' neg' : ''), 'data-nowrap': true, text: '残り ' + ui.fmt.money(c.leftAfter) }),
      ]),
    ]);
    return el('div', { class: 'tb-item' }, [row, s ? ui.singerInfoButton(s.id) : null]);
  }

  // 降板した歌手の印（飾り）：線で消したマイク（SVG。外部の資源を使わない）
  var MIC_OFF_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" focusable="false">' +
    '<rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor" opacity="0.35"/>' +
    '<path d="M6 11a6 6 0 0 0 12 0M12 17v4M9 21h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
    '<path d="M4 4l16 16" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';
  function micOff() {
    var span = el('span', { class: 'tb-mic', 'aria-hidden': 'true' });
    span.innerHTML = MIC_OFF_SVG;
    return span;
  }

  // T-712（企画書16.5・16.7。D-083）：出場者の活動自粛（kind suspension）も同じ画面。言い方だけ「活動自粛」に替え、降板とのちがい（声がけした
  // 歌手なら声がけ料が戻らない）を1行で出す。手当ては同じ（枠を詰める・代役の候補）
  // 降板の知らせ（T-405）：赤い帯と降板した歌手の印は飾り。音と振動はこの画面では出さない（年の進行の知らせ T-406 で出す）
  function renderTrouble(root) {
    var v = view();
    var t = v.trouble;
    var s = findBy(v.singers, 'id', t.singerId);
    var team = t.team ? findBy(v.teams, 'key', t.team) : null;
    var suspended = t.kind === 'suspension';
    // 引退する歌手だったとき（ラストステージがなくなる）・無理な演出を約束していたとき（代金は戻らない。D-082 (5)。予算の行 farewellStage）
    var stage = v.budget.lines.filter(function (x) { return x.key === 'farewellStage' && s && x.label.indexOf(s.name) >= 0; })[0];
    var lost = [s && s.lastStage ? 'ラストステージはなくなる。' : null, s && s.booked ? '声がけ料は戻らない。' : null, stage ? '演出の代金は戻らない。' : null].filter(Boolean);
    var remedies = Dopa.config.trouble.remedies;
    var shrink = ui.findAction('shrink');
    var cands = t.candidates.length
      ? el('div', { class: 'scroll pick-list tb-list', 'aria-label': '代役の候補' }, [el('div', { class: 'pick-group' }, t.candidates.map(function (c) { return candRow(v, c); }))])
      // 候補がいないときは、一覧の箱を出さずに1行で知らせる（箱の場所をまるごと空けない。宿題 H-037 の (4)）
      : el('p', { class: 'tb-nosub', 'data-nosub': '1', 'data-nowrap': true, text: '代役に頼める歌手が残っていない' });
    root.appendChild(
      el('div', { class: 'screen incident trouble fit' }, [
        ui.eventHead(v, suspended ? '活動自粛の知らせ' : '降板の知らせ'),
        el('section', { class: 'tb-card' + (ui.still ? '' : ' enter'), 'data-singer': t.singerId }, [
          el('p', { class: 'tb-band', 'aria-hidden': 'true' }, [
            el('span', { class: 'tb-band-mark', text: '！' }),
            el('span', { class: 'tb-band-text', 'data-nowrap': true, text: '急な知らせ' }),
          ]),
          el('p', { class: 'tb-top' }, [
            micOff(), // 名前の行に置くと長い名前が2行に折れる（幅320・?name=long）ので、札の行に置く
            el('span', { class: 'chip tb-kind', 'data-nowrap': true, text: t.kindLabel }),
            team
              ? el('span', { class: 'chip tb-team team-' + team.key, 'data-team': team.key, 'data-nowrap': true, text: team.label })
              : el('span', { class: 'chip tb-team', 'data-team': '', 'data-nowrap': true, text: '組は発表の前' }),
          ]),
          // T-605：降板した歌手の名前と印（顔・ジャンルの印・ランク・持ち味の札・★テーマ）の欄は1つのボタンで、押すとくわしく見るシートを
          // 開く（印の行の右の小さな「i」が目印）。見た目は欄のまま（枠なし）
          el('button', {
            type: 'button',
            class: 'tb-who-btn',
            'data-info': s ? s.id : null,
            disabled: !s,
            'aria-label': (s ? s.name : t.singerId) + 'をくわしく見る',
            onclick: function () { if (s) ui.singerInfo.open(s.id); },
          }, [
            el('span', { class: 'tb-who' }, [
              el('strong', { class: 'tb-name', 'data-name': true, 'data-sname': s ? s.id : null, text: s ? s.name : t.singerId }),
              // 語の途中で折れないように区切りの箱にする（マイクの印のぶん幅が減り、幅360で「降／板」と折れたため。ui.phrases）
              el('span', { class: 'tb-what' }, ui.phrases(suspended ? 'が週刊誌の報道を受けて活動自粛' : 'が' + t.kindLabel + 'で降板')),
            ]),
            s
              && el('span', { class: 'tb-who-tags' }, [ui.singerTag(s), el('span', { class: 'sg-info-i', 'aria-hidden': 'true', text: 'i' })]),
          ]),
          (suspended || (s && s.lastStage)) && lost.length ? el('p', { class: 'tb-lost', 'data-lost': String(lost.length) }, lost.map(function (x) { return el('span', { class: 'phrase', text: x }); })) : null,
        ]),
        el('h3', { class: 'tb-sub', 'data-nowrap': true, text: labelOf(remedies, 'substitute') + '（候補 ' + t.candidates.length + '人）' }),
        cands,
        el('p', { class: 'ic-row tb-shrink-info' }, [
          el('span', { class: 'ic-row-label', 'data-nowrap': true, text: labelOf(remedies, 'shrink') + 'と' }),
          el('strong', { class: 'tb-count', 'data-nowrap': true, text: '出場 ' + t.countAfterShrink + '組' }),
        ]),
        ui.primaryRow(labelOf(remedies, 'shrink'), shrink),
      ]),
    );
    ui.singerInfo.flush(); // 見本：くわしく見るシートを開いた形（ui.singerInfo.queue。いまは見本なし）
  }

  // ---- 見本（決まったシードと決まった操作。UC5） ----

  // until(view, state) が true になるまで進める（ui.drive と同じ形で、year 以外を policy の AI で出す）。着いたら true
  function drivePolicy(until, policy) {
    for (var i = 0; i < STEP_CAP; i++) {
      var s = ui.app.state;
      if (until(Dopa.engine.view(s), s)) return true;
      var acts = Dopa.engine.actions(s);
      if (!acts.length) return false;
      ui.act(s.phase === 'year' ? acts[0] : Dopa.sim.decide(s, policy));
    }
    return false;
  }

  // その年（1年目）のうちに at(view, state) に着くシードを seed から順に探す（2年目に入ったら次のシード。着いたら true）
  function seedInYear1(seed, at) {
    for (var s = seed; s < seed + PRESET_TRIES; s++) {
      ui.newGame(s);
      if (ui.drive(function (v, st) { return at(v, st) || v.year > 1; }) && at(view(), ui.app.state)) {
        ui.app.events = [];
        return true;
      }
    }
    return false;
  }

  function newsAt(kind, more) {
    return function (v, s) {
      return s.phase === 'news' && v.year === 1 && v.news.kind === kind && !v.news.searched && (!more || more(v));
    };
  }

  // 1年目の不祥事で、代わり探し（searchSponsor）をすると見つかるシードを seed から順に探し、探したあとにする
  function findFound(seed) {
    for (var s = seed; s < seed + PRESET_TRIES; s++) {
      ui.newGame(s);
      if (!ui.drive(function (v, st) { return newsAt('scandal')(v, st) || v.year > 1; }) || ui.app.state.phase !== 'news') continue;
      var a = ui.findAction('searchSponsor');
      if (!a) continue;
      var base = ui.app.state;
      ui.act(a);
      if (view().news.found) {
        // sponsorSearched のイベントは残す（自己テストが、止まったリールの字と見比べる）
        ui.app.events = ui.app.events.filter(function (e) { return e.type === 'sponsorSearched'; });
        return true;
      }
      ui.app.state = base;
    }
    return false;
  }

  // 1年目に cut の画面に入り、削り方の種類が CUT_KINDS_MIN 以上のシードを、人気の上から取る AI で seed から順に探す
  function cutAt(seed) {
    var full = function (v, s) {
      if (s.phase !== 'cut' || v.year !== 1 || v.cut.done.length) return false;
      var kinds = [];
      v.cut.options.forEach(function (o) { if (kinds.indexOf(o.kind) < 0) kinds.push(o.kind); });
      return kinds.length >= CUT_KINDS_MIN;
    };
    for (var s = seed; s < seed + PRESET_TRIES; s++) {
      ui.newGame(s);
      if (drivePolicy(function (v, st) { return full(v, st) || v.year > 1; }, CUT_POLICY) && full(view(), ui.app.state)) {
        ui.app.events = [];
        return true;
      }
    }
    return false;
  }

  // 打診で、断られる確率（相場より安く）のいちばん高い歌手に「相場より安く」を出し続け、断った歌手で顔ぶれを埋める
  // （代役の候補＝出場していない・断っていない歌手が残らないようにする。trouble:nosub）
  function offerLowToRefusers() {
    for (var i = 0; i < STEP_CAP; i++) {
      var v = view();
      var best = null;
      Dopa.engine.actions(ui.app.state).forEach(function (a) {
        if (a.type !== 'offer' || a.fee !== 'low') return;
        var row = findBy(v.offer.rows, 'singerId', a.singerId);
        if (!best || row.refusal.low.p > best.p) best = { a: a, p: row.refusal.low.p };
      });
      if (!best) return;
      ui.act(best.a);
    }
  }

  function troubleAt(seed, wantSub) {
    var at = function (v, s) {
      return s.phase === 'trouble' && v.year === 1 && (wantSub ? v.trouble.candidates.length > 0 : v.trouble.candidates.length === 0);
    };
    var past = function (v) { return v.year > 1; };
    for (var s = seed; s < seed + PRESET_TRIES; s++) {
      ui.newGame(s);
      if (!wantSub) {
        // T-709：声がけで6組が決まっていると候補を0人にできないので、声がけ会議で全部の枠を空ける（企画書16.2「全部埋めなくてよい」）
        if (!ui.drive(ui.at('booking', 1)) || !ui.clearAllBookings()) continue;
        ui.act(ui.findAction('proceed'));
        if (!ui.drive(ui.at('offer', 1))) continue;
        offerLowToRefusers();
      }
      if (ui.drive(function (v, st) { return at(v, st) || past(v); }) && at(view(), ui.app.state)) {
        ui.app.events = [];
        return true;
      }
    }
    return false;
  }

  // 代役の候補に、その性格（config.trouble.substitute.kinds の key）の歌手がいる降板。seed から順に探す（着いたシードは ui.app.seed）
  function troubleWith(seed, kind) {
    var s = seed;
    while (s < seed + PRESET_TRIES) {
      if (!troubleAt(s, true)) return false; // troubleAt は s から順に、候補のいる降板のシードを探す
      if (view().trouble.candidates.some(function (c) { return c.kind === kind; })) return true;
      s = ui.app.seed + 1;
    }
    return false;
  }

  function must(ok, what, seed) {
    if (!ok) throw new Error(what + 'のシードがありません（seed ' + seed + ' から ' + PRESET_TRIES + '個）');
  }

  // 不祥事（代わり探しの前）で、先へ進むと残りが0を割る（toCut）。1年目の最初のシード（見本 scandal と searching）
  function scandalAt(seed) {
    return seedInYear1(seed, newsAt('scandal', function (v) { return v.news.toCut && v.news.canSearch; }));
  }

  ui.defineScreen('news', {
    render: renderNews,
    // 画面を離れるとき：リールのタイマーと鳴っている音を止める（FX1）。止まった直後の描き直し（keep）では音を止めない
    leave: function () {
      ui.reel.cancel();
      ui.notice.cancel();
      if (!newsFx.keep) ui.sound.stopAll();
    },
    // （なし）＝好調（予算が増える）：1年目に好調のニュースが開く最初のシード
    open: function (seed) {
      resetNewsFx();
      must(seedInYear1(seed, newsAt('boom')), '好調のニュース', seed);
    },
    presets: {
      scandal: function (seed) {
        resetNewsFx();
        return scandalAt(seed);
      },
      // 代わりのスポンサー探しのリールが回っている途中：scandal と同じシードで「代わりのスポンサーを探す」を押した直後
      // （searchSponsor は出した。リールは決まった字で止めた静止画。主ボタン「止める」。T-405）
      searching: function (seed) {
        resetNewsFx();
        if (!scandalAt(seed)) return false;
        var a = ui.findAction('searchSponsor');
        if (!a) return false;
        var before = view();
        ui.act(a);
        var ev = ui.app.events.filter(function (e) { return e.type === 'sponsorSearched'; })[0];
        if (!ev) return false;
        newsFx.mode = 'frozen';
        newsFx.before = before;
        newsFx.found = !!ev.found;
        return true;
      },
      // 不祥事で代わりが見つかった（探したあと。リールは「見つかった」で止まっている）
      found: function (seed) {
        resetNewsFx();
        return findFound(seed);
      },
      // 代わり探しのリールが回っている途中で、止まると「見つかった」になる側（T-503。H-050 (2)）：1年目の不祥事で、代わり探し
      // （searchSponsor）をすると見つかる最初のシードの、押した直後（リールは決まった字で止めた静止画。残りは押す前の view）
      searchfound: function (seed) {
        resetNewsFx();
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(function (v, st) { return newsAt('scandal')(v, st) || v.year > 1; }) || ui.app.state.phase !== 'news') continue;
          var a = ui.findAction('searchSponsor');
          if (!a) continue;
          var before = view();
          ui.act(a);
          var ev = ui.app.events.filter(function (e) { return e.type === 'sponsorSearched'; })[0];
          if (!ev || !ev.found) continue;
          newsFx.mode = 'frozen';
          newsFx.before = before;
          newsFx.found = true;
          return true;
        }
        return false;
      },
    },
  });

  ui.defineScreen('cut', {
    render: renderCut,
    // 画面を離れるとき：0以上に戻ったあとの待ちを止める（proceed は出さない。T-620）
    leave: function () {
      ui.notice.cancel();
    },
    // （なし）＝削り方がいちばん多い（司会・歌手・演出・中継・使い回し）
    open: function (seed) {
      must(cutAt(seed), 'ケチ進行', seed);
    },
    presets: {
      // 0以上に戻った（決めて先へが押せる）：上の状態から、actions() の先頭（失うものがいちばん小さい削り方）を出し続ける
      done: function (seed) {
        if (!cutAt(seed)) return false;
        for (var i = 0; i < STEP_CAP && !view().cut.canProceed; i++) {
          var a = Dopa.engine.actions(ui.app.state)[0];
          if (!a || a.type !== 'cut') return false;
          ui.act(a);
        }
        ui.app.events = [];
        return view().cut.canProceed;
      },
    },
  });

  ui.defineScreen('trouble', {
    render: renderTrouble,
    // 画面を離れるとき：くわしく見るシートを閉じる（T-605）
    leave: function () {
      ui.singerInfo.close();
    },
    // （なし）＝降板の知らせと代役の候補：1年目に降板が起き、候補に「控えの歌手」（kind spare）がいる最初のシード。
    // 見本 fill（cheap・popular・fill）と合わせて、札の4種類が全部見られる（H-067 (2)）
    open: function (seed) {
      must(troubleWith(seed, 'spare'), '降板', seed);
    },
    presets: {
      // 代役の候補がいない（詰めるだけ）
      nosub: function (seed) {
        return troubleAt(seed, false);
      },
      // 出場者の活動自粛（T-712。1年目。声がけした歌手で、代役の候補がいる）
      suspend: function (seed) {
        return seedInYear1(seed, function (v, s) {
          return s.phase === 'trouble' && v.year === 1 && v.trouble.kind === 'suspension' && v.trouble.candidates.length > 0 && !!findBy(v.singers, 'id', v.trouble.singerId).booked;
        });
      },
      // 候補に「穴を埋める人」（kind fill）がいる（T-505。宿題 H-056 (1)）
      fill: function (seed) {
        return troubleWith(seed, 'fill');
      },
    },
  });
})();
