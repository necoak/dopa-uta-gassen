// 画面 offer・announce（歌手の打診・出場歌手の発表。T-207。企画書2節「1年の流れ」・3節「打診とお断り」、
// docs/api.md 5節（打診の決まり・actions() の並び）・7節の offer（T-204 の refusal.<fee>.leftAfter・over）・announce。D-012・D-020・D-034）。
// どれも view を描き、actions() が出した操作をそのまま出すだけ（UC2）。押せるかどうかは actions() と view（canProceed・blockers）で決める。
// キーが2つの操作（offer { singerId, fee }・swapTeam { a, b }）は ui.findActionWith で引く（src/ui/app.js）。
// 見た目は src/styles/cast.css（選ぶカード .pick* は screens.css）。
//
// 打診の一覧の作り：
// - 顔ぶれの全員を view.offer.rows（声がけ済み → 人気の高い順）の並びで .scroll の箱（.of-list）に並べ、箱の中だけを縦に送る（UC4）。
//   まだ頼める（free・held）「今年の話題」の歌手だけは、打診する歌手の先頭に出す（offerItems。T-710 の足し分）
//   見出し・そろった数と返事・押せない理由・おまかせ・主ボタンは箱の外に置き、高さ560でも見える
// - 行は、頼める歌手（state が free・held）なら button.pick.of-row、出場が決まった・断った歌手なら div.of-row.still（data-singer に id）
// - 行を押すと、その歌手の詳細（提示3つ・断られる確率と理由・承諾したときの残り）に替わる。一覧の送り位置は覚えておき、戻ったら戻す
// - 打診したら一覧に戻り、返事（offer.last）を一覧の上に出す。手で頼むときは、行 → 打診する の2タップ（提示は相場どおりから）
// T-604（企画書15.2・15.2a）：歌手の名前を出すところ（一覧の行・詳細・返事のリール・直前の返事）に印（src/ui/singer.js の ui.singerTag・
// ui.singerFace）を付ける。一覧の行は .of-item（行のボタンと「i」のボタンを並べる箱）に入れ、「i」は行の右上に重ねる（行のボタンの中に
// 入れない＝押す場所がぶつからない）。「i」と詳細の名前の欄はくわしく見るシート（ui.singerInfo）を開く。行を押したときの動きは前のまま
// T-605：発表の組の行も .an-item（行のボタンと「i」）にし、行に印（full）を付ける。2つの組の行の高さはそろえる（cast.css の格子）。
// 入れ替えのために選んだ歌手の案内には狭い形の印。見本 announce:info はシートを開いた静止画
// T-605 の直し（回317-1）：高さが ui.LIST_FULL_MIN_H より小さい画面では、組の行の印を狭い形（顔・ジャンルの印・ランク）にし、
// 「i」を行の右下に移して行を低くする（画面の根に .rows-narrow）。8組を送らずに全部見せる
// T-710（企画書16.3・16.4。D-078・D-079）：声がけ済みの歌手は、高さで形が変わる（ui.listTagNarrow。発表・曲順と同じ切り替え）。
// - 高い画面：2列の升（.of-bk）。左は名前・印・枠の札（押すとシート）、右は「取り消す／違約金」（[data-release]）
// - 低い画面：1段の札（.of-bks > .of-bkc）。顔と枠の札だけ（名前は読み上げの字とシート）。押すとシートが開き、取り消しはシートの中
// 取り消しは2回押し（[data-confirm]）。1回目（ui.releaseAsk）は描き直さずにその場で、違約金と取り消したあとの残り（rows[].release の値）を
// 出し、ボタンを「もう一度押す」に変えるだけ（エンジンに何も出さない）。ほかを押すか、シートを閉じるとやめる。確かめのあいだは
// 知らせだけの画面の待ちを止め（ui.notice.pause）、やめたら待ちを初めから。2回目（1回目のすぐあと＝ui.notice.tooSoon は受けない）で releaseBooking
// T-712（企画書16.5・16.7。D-082〜D-084）：
// - 引退を宣言した、まだ頼める歌手は、打診する歌手の先頭（今年の話題より前）に「今年で引退」の札で出す。引退のうわさは札だけ
// - その歌手の詳細だけ、提示の下にもう1段（.of-fees2）：「特別な上乗せ」（offer.farewellFee。ほかの提示と同じ offer）と「無理な演出」
//   （rows[].farewellStage。STAGE を選ぶと主ボタンが offerFarewellStage になる。必ず受けるので返事のリールは回さない）。無理な演出を選んで
//   いるあいだ、降板しても演出の代金が戻らないことを、頼む前に出す。受けると大トリから動く約束の歌手（displaces）もここで出す
// - 活動自粛の歌手（view の singer.suspended）は state が declined だが、「お断り」でなく「活動自粛」と理由を出す
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // 画面だけの数（UC6。ゲームの数ではない）
  var PRESET_TRIES = 200; // 見本（offer:over）を探すシードの数
  // announce：組の箱の下にこれより多く隠れた中身があれば「下に続く」の札を出す（T-505。宿題 H-044 (2)）。行（高さ44px）の字の箱の下には
  // 余白と枠が5px あるので、隠れているのがそれ以下（幅320の初めの状態は3px）なら、字は全部見えているとして札を出さない
  var MORE_SLACK_PX = 5;
  var MORE_SLACK_NARROW_PX = 3; // 狭い形の行（T-605 の直し。cast.css の .rows-narrow）は上下の余白 2px と枠 1px なので 3px
  var DEFAULT_FEE = 'standard'; // 詳細を開いたときに選んでいる提示（相場どおり。画面の中だけの選択）
  var STAGE = 'stage'; // 詳細で「無理な演出」を選んでいる印（提示のキーではない。画面の中だけ。T-712）
  var OFFER_FX = 'reel:offer'; // 打診の返事の演出の名前（ui.motion.log の name・画面の根の data-fx。T-404）
  var OFFER_FREEZE = 1; // 見本 offer:spinning の、回っている途中で止めた字（config.offer.answers の何番目のラベルか。決まった字）

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }

  function answerLabel(key) {
    var a = findBy(Dopa.config.offer.answers, 'key', key);
    return a ? a.label : key;
  }

  // 断られる確率の理由の増減を「+5%」「−15%」の形で見せる（確率の目安の文 config.offer.texts.pLabel と同じ形）
  function deltaLabel(d) {
    var pct = Dopa.config.offer.texts.pLabel.replace('{pct}', String(Math.round(Math.abs(d) * 100)));
    return (d > 0 ? '+' : d < 0 ? '−' : '±') + pct;
  }

  // ---- offer（歌手の打診） ----

  // 画面の中だけの選択（ルールではない）：詳細を開いている歌手と、選んでいる提示、一覧の送り位置。
  // keepMusic：提示を替えた描き直しでは試聴の曲を止めない印（T-404）
  var sel = { key: null, id: null, fee: DEFAULT_FEE, scroll: 0, keepMusic: false };

  // T-404：打診の返事をリールで見せる（docs/api.md 9節「演出・音・振動」）。「この条件で打診する」「おまかせ」で offer・autoOffer を
  // 1回だけ出し（返事はそこで決まる）、リールは offered.answer のラベルで止まるのを見せるだけ（乱数を引かない。FX1）。
  // おまかせはリールを1回だけ回し、止まったら全員の返事を一度に一覧に出す（PO の判断 (6)。止まる字は最後の offered の返事）。
  // 回っているあいだの主ボタンは「止める」（エンジンに何も出さない。FX3）。
  // 画面の中だけの演出の状態：mode は null／'spinning'／'frozen'（見本 spinning の静止画）。before は押す前の view、events はその操作の
  // offered（並びのまま）、auto はおまかせか、reveal は止まった直後の描き直し、answered はそのとき返事が出た歌手、keep は描き直しで音を止めない印
  var offerFx = { mode: null, before: null, events: null, auto: false, reveal: false, answered: null, keep: false };
  function resetOfferFx() {
    offerFx.mode = null;
    offerFx.before = null;
    offerFx.events = null;
    offerFx.auto = false;
    offerFx.reveal = false;
    offerFx.answered = null;
  }

  // 回っている途中に決まった順で出す字（返事のラベル。乱数を使わない）
  function answerGlyphs() {
    return Dopa.config.offer.answers.map(function (a) { return a.label; });
  }

  function offerKey(v) {
    return ui.app.seed + ':' + v.year;
  }

  function resetSel() {
    sel.key = null;
    sel.id = null;
    sel.fee = DEFAULT_FEE;
    sel.scroll = 0;
  }

  // 新しいゲームでは選びを捨てる（同じシードで始め直しても、前のゲームの詳細・送り位置・入れ替えの選びかけを残さない。宿題 H-036 の (1)）
  ui.onNewGame(function () {
    resetSel();
    resetSwap();
    resetOfferFx();
    rel.id = null;
    rel.queued = null;
    rel.doneAt = null;
  });

  // 一覧の送り位置を覚える（描き直したら renderOfferList が戻す）。この年でまだ詳細を開いていなくても、sheetId に捨てさせない（sel.key も合わせる）
  function keepScroll() {
    var list = document.querySelector('.of-list');
    sheetId(view());
    sel.key = offerKey(view());
    sel.scroll = list ? list.scrollTop : 0;
  }

  // 自己テストが使う：覚えている一覧の送り位置（px を渡すと替える。次の描き直しで効く）
  ui.offerScroll = function (px) {
    if (px !== undefined) sel.scroll = px;
    return sel.scroll;
  };

  function openSheet(v, id, fee) {
    sel.key = offerKey(v);
    sel.id = id;
    sel.fee = fee || DEFAULT_FEE;
  }

  // 詳細で選んでいる頼み方の操作（actions() になければ null）
  function askAction(id, fee) {
    return fee === STAGE ? ui.findActionWith('offerFarewellStage', { singerId: id }) : ui.findActionWith('offer', { singerId: id, fee: fee });
  }

  // 詳細を開いている歌手（頼めなくなっていたり、年が変わっていれば閉じる）
  function sheetId(v) {
    if (sel.key !== offerKey(v)) resetSel();
    if (sel.id && !askAction(sel.id, sel.fee)) sel.id = null;
    return sel.id;
  }

  function stateChip(row, s) {
    // T-712：活動自粛と、ほかの場で引退する歌手（どちらも state は declined）は、断ったのではないので「お断り」と言わない
    var fate = ui.fateOf(s);
    if (!row.released && row.state === 'declined' && (fate === 'suspended' || fate === 'away')) {
      var c = ui.fateChip(s);
      c.setAttribute('data-state', 'declined');
      return c;
    }
    // T-710：今年声がけを取り消した歌手（state は declined）は、ふつうのお断りと違う字
    if (row.released) return el('span', { class: 'chip of-state st-declined', 'data-state': 'declined', 'data-released': '1', text: '取り消した' });
    if (row.state === 'cast') return el('span', { class: 'chip of-state st-cast', 'data-state': 'cast', text: '出場' });
    if (row.state === 'declined') return el('span', { class: 'chip of-state st-declined', 'data-state': 'declined', text: answerLabel('decline') });
    if (row.state === 'held') return el('span', { class: 'chip of-state st-held', 'data-state': 'held', text: answerLabel('hold') });
    return null;
  }

  // ---- 声がけ済みの歌手と、声がけの取り消し（T-710。企画書16.3。頭の注） ----
  // id：1回目を押した歌手（確かめのあいだだけ）、at：1回目の時刻、doneAt：取り消した時刻、queued：次に描いたとき1回目を押した形にする歌手
  var rel = { id: null, at: 0, doneAt: null, queued: null };
  function now() {
    var p = globalThis.performance;
    return p && typeof p.now === 'function' ? p.now() : Date.now();
  }
  function canReleaseAny(v) {
    return v.offer.rows.some(function (r) { return !!r.release; });
  }
  // 声がけ済みの見出し。確かめのあいだ（升の1回目のあと）は、取り消すと元に戻せないことの1行（D-081 (2)。押すボタンの字が「もう一度押す」）
  function bookedTitle(v) {
    var n = v.offer.rows.filter(function (r) { return r.state === 'booked'; }).length;
    return '声がけ済み ' + n + '組・' + (ui.listTagNarrow() && canReleaseAny(v) ? '押すと取り消せる' : '打診なしで出る');
  }
  // 1回目を押した形・もとの形に、その場で直す（描き直さない＝一覧の送り位置と待ちを残す）。箱は [data-release-box]
  function paintRelease() {
    if (!ui.app.state) return; // 壊れたプレイを捨てたあと（ui.abandon）
    var v = view();
    var boxes = document.querySelectorAll('[data-release-box]');
    for (var i = 0; i < boxes.length; i++) {
      var on = boxes[i].getAttribute('data-release-box') === rel.id;
      boxes[i].classList.toggle('armed', on);
      var b = boxes[i].querySelector('[data-release]');
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    paintBreaks(v);
    var title = document.querySelector('.of-bk-title');
    if (title && v.offer) {
      var asking = !!rel.id && !ui.listTagNarrow();
      // H-071：どの幅でも同じ1行。一覧を送っていても見えるように、確かめのあいだは一覧の上の端に留める（cast.css の .asking）
      title.textContent = asking ? '声がけ料は戻らず今年は頼めず、来年は声がけ不可' : bookedTitle(v);
      title.parentNode.classList.toggle('asking', asking);
    }
  }
  function armRelease(id) {
    rel.id = id;
    rel.at = now();
    ui.notice.pause(true);
    paintRelease();
  }
  function disarmRelease() {
    if (!rel.id) return;
    rel.id = null;
    ui.notice.pause(false);
    paintRelease();
  }
  function pressRelease(id, e) {
    if (e && e.stopPropagation) e.stopPropagation();
    if (rel.id !== id) return armRelease(id);
    if (ui.notice.tooSoon(rel.at, e)) return; // 1回目の二度押しでは取り消さない
    var a = ui.findActionWith('releaseBooking', { singerId: id });
    if (!a) return;
    keepScroll();
    rel.id = null;
    if (!ui.act(a)) return;
    rel.doneAt = now();
    ui.route();
    if (ui.motion.active()) ui.sound.cue('miss');
  }
  // T-714：指名の歌手を取り消すと降りる社の箱。シートでは取り消しのボタンの上、高い画面の一覧では確かめのあいだだけ、一覧の下の端に重ねる
  // （升を動かさない。1回目を押した指の下のボタンがずれないように）
  function paintBreaks(v) {
    var dock = document.querySelector('.offer > .br-dock');
    if (dock) dock.remove();
    var row = rel.id && v.offer && !ui.listTagNarrow() && !ui.singerInfo.openId() ? findBy(v.offer.rows, 'singerId', rel.id) : null;
    var list = document.querySelector('.of-list');
    if (row && row.release && row.release.breaks.length && list) list.parentNode.insertBefore(ui.breakDock(ui.breakBox(v, row.release.breaks, row.release.leftAfterBreaks)), list.nextSibling);
  }
  // 1回目で出す見込み（rows[].release の値のまま）：違約金と、取り消したあとの予算の残り
  function releaseAsk(row) {
    var cell = function (label, value, cls) {
      return el('span', { class: 'rl-item', 'data-nowrap': true }, [label + ' ', el('strong', { class: cls + (value < 0 ? ' neg' : ''), text: ui.fmt.money(value) })]);
    };
    return el('span', { class: 'rl-ask' }, [cell('違約金', row.release.penalty, 'rl-penalty'), cell('残り', row.release.leftAfterBreaks, 'rl-left')]);
  }
  // 取り消しのボタン。字は2つとも入れておき、箱の .armed で切り替える（cast.css）
  function releaseButton(row, off, on, cls) {
    return el('button', {
      type: 'button',
      class: 'rl-btn' + cls,
      'data-release': row.singerId,
      'data-confirm': true,
      'aria-pressed': 'false',
      onclick: function (e) { pressRelease(row.singerId, e); },
    }, [el('span', { class: 'rl-off' }, off), el('span', { class: 'rl-on' }, on)]);
  }
  // シートの「閉じる」の上に足す中身（どの高さでも）：打診の画面で、取り消せる歌手のときだけ
  ui.singerInfo.footWith(function (v, id) {
    var row = v.offer ? findBy(v.offer.rows, 'singerId', id) : null;
    if (!row || !row.release) return null;
    return {
      onClose: disarmRelease,
      node: el('div', { class: 'rl-sheet', 'data-release-box': id }, [
        el('div', { class: 'rl-box' }, [ui.breakBox(v, row.release.breaks, row.release.leftAfterBreaks), releaseAsk(row), el('span', { class: 'rl-note' }, [
          el('span', { 'data-nowrap': true, text: '声がけ料は戻らない。今年はもう頼めない。' }),
          el('span', { 'data-nowrap': true, text: '来年は声がけできず、打診も断られやすい' }),
        ])]),
        releaseButton(row, ['声がけを取り消す（違約金 ' + ui.fmt.money(row.release.penalty) + '）'], ['もう一度押すと取り消す'], ''),
      ]),
    };
  });
  // 自己テストと見本が使う：いま確かめている歌手、1回目の時刻、1回目を押した形で描く（低い画面はシートを開く）
  ui.releaseAsk = {
    id: function () { return rel.id; },
    at: function () { return rel.at; },
    open: function (id) {
      rel.queued = id;
      ui.show('offer');
    },
  };

  // 高い画面の升：左（押すとシート。確かめのあいだは、押すとやめる）と、右の「取り消す」。取り消せないときは右を出さない
  function bookedCell(row, s) {
    var can = !!row.release;
    return el('div', { class: 'of-bk' + (s.nominatedBy ? ' nominated' : '') + (s.surged ? ' hot' : '') + (ui.fateOf(s) ? ' fated' : ''), 'data-singer': row.singerId, 'data-state': 'booked', 'data-release-box': can ? row.singerId : null }, [
      el('button', {
        type: 'button',
        class: 'sg-info of-bk-btn',
        'data-info': s.id,
        'aria-label': s.name + 'をくわしく見る',
        // 「i」（ui.singerInfoButton）と同じく、押したことを画面の根に届けない（そろったあとの知らせだけの画面で、戻ってしまわないように）
        onclick: function (e) {
          if (e && e.stopPropagation) e.stopPropagation();
          var asked = rel.id;
          disarmRelease();
          if (asked !== s.id) ui.singerInfo.open(s.id);
        },
      }, [
        el('strong', { class: 'of-bk-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name }),
        ui.singerTag(s, { narrow: true, booked: true, surged: true, fate: true, nominee: true }),
        el('span', { class: 'sg-info-i', 'aria-hidden': 'true', text: 'i' }),
        can ? releaseAsk(row) : null,
      ]),
      can ? releaseButton(row, ['取り消す', el('span', { class: 'rl-cost', text: '違約金' + ui.fmt.money(row.release.penalty).replace(/億円$/, '') })], ['もう一度', el('span', { text: '押す' })], ' of-bk-release') : null,
    ]);
  }
  // 低い画面の札：顔と枠の札だけ。押すとシート（取り消しもそこから）。名前が見えないので data-face-only の印を付け、読み上げの字に名前を入れる
  function bookedChip(s) {
    var fate = ui.fateChip(s);
    var slot = findBy(Dopa.config.booking.slots, 'key', s.booked);
    return el('div', { class: 'of-bkc' + (s.surged ? ' hot' : ''), 'data-singer': s.id, 'data-state': 'booked', 'data-face-only': s.id }, [
      el('button', {
        type: 'button',
        class: 'sg-info of-bk-btn',
        'data-info': s.id,
        'aria-label': s.name + '（' + slot.label + (s.nominatedBy ? '・指名' : '') + (s.surged ? '・今年の話題' : '') + (fate ? '・' + fate.textContent : '') + '）をくわしく見る',
        onclick: function (e) {
          if (e && e.stopPropagation) e.stopPropagation();
          ui.singerInfo.open(s.id);
        },
      }, [ui.singerFace(s, { size: 'm' }), s.nominatedBy ? el('span', { class: 'of-bkc-nominee', 'aria-hidden': 'true' }, [ui.nomineeChip(s.nominatedBy)]) : null, ui.slotBadge(s.booked), s.surged ? el('span', { class: 'of-bkc-hot', 'data-surged': s.id, 'aria-hidden': 'true', text: '話' }) : null,
        fate ? el('span', { class: 'of-bkc-fate f-' + fate.getAttribute('data-fate'), 'data-fate': fate.getAttribute('data-fate'), 'aria-hidden': 'true', text: ui.fateOf(s) === 'rumor' ? '？' : '引' }) : null]),
    ]);
  }

  // 一覧の行の3行目：ふだんは届く世代と格。今年取り消した歌手と、去年約束を破られた歌手は、その理由（後のほうはエンジンの文のまま）
  function subLine(row, s) {
    var grudge = row.refusal[DEFAULT_FEE].reasons.filter(function (x) { return x.text === Dopa.config.offer.texts.grudge; })[0];
    // T-712：活動自粛・ほかの場で引退・引退を宣言した（まだ頼める）歌手の理由
    var fate = ui.fateOf(s);
    var fateKey = FATE_WHY[fate] && (fate !== 'retiring' || isOpen(row)) ? fate : null;
    var key = row.released ? 'released' : fateKey && fateKey !== 'retiring' ? fateKey : grudge ? 'grudge' : fateKey;
    var why = key === 'released' ? '声がけを取り消した。今年は頼めない' : key === 'grudge' ? grudge.text : key ? FATE_WHY[key] : null;
    return el('span', { class: 'of-sub' + (why ? ' of-row-why' : ''), 'data-row-why': key, 'data-nowrap': true, text: why || '届く世代 ' + s.reachLabel + '・' + s.tierLabel });
  }

  var FATE_WHY = {
    suspended: '週刊誌の報道で、今年は出られない',
    away: 'ほかの場で最後を迎える',
    retiring: '最後の舞台は未定。特別な頼み方がある',
  };
  // まだ頼める歌手（承諾・お断りの前）
  function isOpen(r) {
    return r.state === 'free' || r.state === 'held';
  }

  var NAME_WIDE_MIN_W = 340; // これより狭い画面（幅320）では、名前を切らないように札を短い字にする
  // 名前の右の札：引退・うわさ、今年の話題、返事。並ぶ札があれば短い字にする
  function nameChips(row, s) {
    var state = stateChip(row, s);
    var fate = state && state.hasAttribute('data-fate') ? null : ui.fateOf(s);
    // うわさ・宣言は、頼む前に見る印（返事の決まった歌手には出さない）
    if (!isOpen(row) && fate !== 'last') fate = null;
    var n = (state ? 1 : 0) + (fate ? 1 : 0) + (s.surged ? 1 : 0);
    return [fate ? ui.fateChip(s, n > 1 || globalThis.innerWidth < NAME_WIDE_MIN_W) : null, ui.surgedChip(s, n < 2), state];
  }

  function offerRow(v, row) {
    var s = findBy(v.singers, 'id', row.singerId);
    // 押せるのは、actions() にその歌手の打診があるときだけ（そろったあとは打診はもうできない）
    var open = !!ui.findActionWith('offer', { singerId: row.singerId });
    if (row.state === 'booked') return ui.listTagNarrow() ? bookedChip(s) : bookedCell(row, s);
    var std = row.refusal[DEFAULT_FEE];
    // T-604：左に顔（大きめ）、右上は「i」のぶん空ける（名前の行と印の行）。届く世代・数と相場はその下
    var body = [
      ui.singerFace(s, { size: 'm' }),
      el('span', { class: 'of-name-line' }, [el('strong', { class: 'pick-name of-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name })].concat(nameChips(row, s))),
      el('span', { class: 'of-tag-line' }, [ui.singerTag(s, { face: false })]),
      subLine(row, s),
      el('span', { class: 'of-stats' }, [
        el('span', { class: 'of-stat', 'data-nowrap': true }, [el('span', { class: 'of-stat-label', text: '人気' }), el('strong', { text: String(s.popularity) })]),
        el('span', { class: 'of-stat', 'data-nowrap': true }, [el('span', { class: 'of-stat-label', text: '勢い' }), el('strong', { text: String(s.buzz) })]),
        open ? el('span', { class: 'of-stat of-p', 'data-nowrap': true }, [el('span', { class: 'of-stat-label', text: '断られる' }), el('strong', { class: 'of-p-num', text: std.pLabel })]) : null,
      ]),
      el('span', { class: 'of-fee' }, [
        el('span', { class: 'of-fee-label', 'data-nowrap': true, text: '相場' }),
        el('strong', { class: 'of-fee-num', 'data-nowrap': true, text: ui.fmt.money(s.fee) }),
      ]),
    ];
    var cls = 'pick of-row st-' + row.state + (s.surged ? ' hot' : '') + (isOpen(row) && ui.fateOf(s) === 'retiring' ? ' last' : '') + (offerFx.reveal && offerFx.answered && offerFx.answered.indexOf(row.singerId) >= 0 ? ' just' : '');
    var main = !open
      ? el('div', { class: cls + ' still', 'data-singer': row.singerId, 'data-state': row.state }, body)
      : el('button', {
        type: 'button',
        class: cls,
        'data-singer': row.singerId,
        'data-state': row.state,
        onclick: function () {
          keepScroll();
          openSheet(view(), row.singerId, DEFAULT_FEE);
          ui.show('offer');
        },
      }, body);
    return el('div', { class: 'of-item' }, [main, ui.singerInfoButton(row.singerId)]);
  }

  // 一覧の中身：見出しと打診する歌手。声がけ済みの歌手がいれば（offer.rows の先頭に並ぶ）、その前に見出しと声がけ済みの歌手（T-709・T-710）
  function offerItems(v) {
    var rows = v.offer.rows;
    var isBooked = function (r) { return r.state === 'booked'; };
    var booked = rows.filter(isBooked);
    // まだ頼める歌手のうちの今年の話題は、約束を破ってでも呼ぶかを迷う相手なので先頭に出す（見た目の並べ替えだけ。view の順は変えない）。
    // 承諾・お断りのあとは、view の順の場所に戻る。見出しにも、1組なら名前、2組からは数
    // T-712：引退を宣言した歌手は、頼めるのが今年だけなので、話題の歌手よりさらに前
    var singerOf = function (r) { return findBy(v.singers, 'id', r.singerId); };
    var isLast = function (r) { return isOpen(r) && ui.fateOf(singerOf(r)) === 'retiring'; };
    var isHot = function (r) { return isOpen(r) && !!singerOf(r).surged; };
    var hot = rows.filter(isHot).map(singerOf);
    var last = rows.filter(isLast).map(singerOf);
    var asks = rows.filter(isLast).concat(rows.filter(function (r) { return isHot(r) && !isLast(r); }));
    var count = function (list) { return list.length > 1 ? list.length + '組' : list[0].name; };
    var who = !last.length ? (hot.length ? '今年の話題：' + count(hot) : null) : hot.length ? '引退 ' + last.length + '組・話題 ' + hot.length + '組' : '今年で引退：' + count(last);
    var rest = asks.concat(rows.filter(function (r) { return !isBooked(r) && asks.indexOf(r) < 0; })).map(function (row) { return offerRow(v, row); });
    var narrow = ui.listTagNarrow();
    // 声がけ済みが0組でも「打診する歌手／今年の話題：○○」の見出しは出す（D-081 (4)）
    return (!booked.length ? [] : [
      el('h3', { class: 'pick-head of-group of-bk-head' }, [
        el('span', { class: 'of-bk-title', 'data-nowrap': true, text: bookedTitle(v) }),
        !narrow && canReleaseAny(v) ? el('span', { class: 'of-bk-unit', 'data-nowrap': true, text: '（億円）' }) : null,
      ]),
      el('div', { class: narrow ? 'of-bks' : 'of-booked' }, booked.map(function (row) { return offerRow(v, row); })),
    ]).concat([
      el('h3', { class: 'pick-head of-group' }, [
        el('span', { 'data-nowrap': true, text: '打診する歌手' }),
        who ? el('span', { class: 'of-hot-who' + (last.length ? ' last' : ''), 'data-hot': String(hot.length), 'data-last': String(last.length), 'data-name': 'clip', text: who }) : null,
      ]),
    ], rest);
  }

  // T-714：取り消しで降りた社（イベント sponsorBroken の値）。次の操作まで、直前の返事の場所に出す（行を増やさない）。年の進行ではくり返さない
  function brokenNote() {
    var x = (ui.app.events || []).filter(function (e) { return e.type === 'sponsorBroken'; })[0];
    return x ? el('p', { class: 'of-last br-done', 'data-broken': x.sponsorId, 'data-nowrap': true }, [x.name + 'が撤退（', el('strong', { text: ui.fmt.delta(-x.amount) }), '）']) : null;
  }

  // そろった数と、直前の返事（offer.last）
  function statusLine(v, reveal) {
    var o = v.offer;
    var last = o.last;
    var who = last ? findBy(v.singers, 'id', last.singerId) : null;
    return el('div', { class: 'of-status' }, [
      el('p', { class: 'of-count', 'data-nowrap': true }, [
        el('span', { class: 'of-count-label', text: 'そろった' }),
        el('strong', { class: 'of-count-num', text: o.count + '／' + o.need + '組' }),
      ]),
      // 返事のリールが止まった直後（reveal）は、返事を止まったリールの箱（data-reel="stopped"）で出す（T-404。リールの止まった字が
      // 描き直しのあとも見える。見本では出さない）
      brokenNote() || (last
        ? el('p', { class: 'of-last ans-' + last.answer + (reveal ? ' reveal' : ''), 'data-answer': last.answer }, [
          who ? ui.singerTag(who, { narrow: true }) : null, // T-604：狭い形の印（顔・ジャンルの印・ランク）
          el('span', { class: 'of-last-name', 'data-name': 'clip', 'data-sname': who ? who.id : null, text: who ? who.name : last.singerId }),
          reveal
            ? el('strong', { class: 'reel of-last-ans of-last-reel', 'data-reel': 'stopped', 'data-nowrap': true, text: last.answerLabel })
            : el('strong', { class: 'of-last-ans', 'data-nowrap': true, text: last.answerLabel }),
        ])
        : el('p', { class: 'of-last none', 'data-nowrap': true, text: '返事はまだない' })),
    ]);
  }

  // 声がけを取り消した直後の1行（イベント bookingReleased の値。次の操作まで出す）。2行に折ると一覧が低くなるので、入らない名前は「…」で省く
  function releasedNote(v) {
    var e = (ui.app.events || []).filter(function (x) { return x.type === 'bookingReleased'; })[0];
    var s = e ? findBy(v.singers, 'id', e.singerId) : null;
    return s ? el('span', { class: 'of-gone' }, [
      el('span', { class: 'of-gone-name', 'data-name': 'clip', text: s.name }),
      el('span', { 'data-nowrap': true, text: 'を取り消した（違約金 ' + ui.fmt.money(e.penalty) + '）' }),
    ]) : null;
  }

  function renderOfferList(root, v, reveal) {
    var o = v.offer;
    var list = el('div', { class: 'scroll pick-list of-list', 'aria-label': '顔ぶれ' }, [
      el('div', { class: 'pick-group' }, offerItems(v)),
    ]);
    var auto = ui.findAction('autoOffer');
    var blockers = !o.canProceed && o.blockers.length ? el('p', { class: 'blockers', text: o.blockers.join('・') }) : null;
    // T-620：出場者がそろったあと（知らせだけの画面＝view の notice.only）なら「まもなく年の進行へ戻る」の1行（ui.notice。src/ui/fx.js）
    var actions = ui.notice.foot(ui.primaryRow('決めて先へ', o.canProceed ? ui.findAction('proceed') : null));
    if (auto) {
      actions.insertBefore(el('button', { type: 'button', class: 'ghost of-auto', 'data-auto': '1', text: 'おまかせで残りを埋める', onclick: function () { keepScroll(); sendOffer(auto, true); } }), actions.firstChild);
    }
    // T-713：出演の要求（いま何組か）と、問われなくなった指名（守っている指名は、声がけ済みの升の札）。低い画面は、打診する歌手を
    // 2組見せるため、見出しの説明の場所に出す
    var bar = ui.bindBar(v, 'offer', { quiet: true });
    var tight = !!bar && ui.listTagNarrow();
    var screen = el('div', { class: 'screen cast offer fit', 'data-mode': 'list' }, [
      ui.eventHead(v, '歌手の打診', releasedNote(v) || (tight ? bar : o.canProceed ? '出場者がそろった' : '空いた枠に歌手を呼ぶ。返事はスロット')),
      statusLine(v, reveal),
      tight ? null : bar,
      list,
      blockers,
      actions,
    ]);
    root.appendChild(screen);
    list.scrollTop = sel.scroll;
    // T-620（企画書15.3。docs/api.md 11.3 (r3) (a)。D-072 (k2)）：出場者がそろったあと（actions() が proceed だけ）は、最後の返事のリールが
    // 止まって一覧に描き直したここで待ちを始める（そろったのを見せてから）。触らずに notice.holdSec 秒か、画面を押せば年の進行へ戻る。
    // 回っている途中（renderOfferSpin）では待たない。「i」（くわしく見る）は押しても戻らない（押した音が根に届かない）
    ui.notice.arm(screen);
    // T-710：確かめのあいだに、ほかを押したらやめる（取り消しのボタン・シートのボタンの click は根まで上がってこない。主ボタンは自分で進む）
    screen.addEventListener('click', disarmRelease);
    // 取り消した直後のタップ（二度押しの続き）が、描き直した画面の同じ場所のボタンに当たらないように、ここで止める
    screen.addEventListener('click', function (e) {
      if (rel.doneAt !== null && ui.notice.tooSoon(rel.doneAt, e)) e.stopPropagation();
    }, true);
  }

  function feeButton(row, f, chosen) {
    var r = row.refusal[f.key];
    return el('button', {
      type: 'button',
      class: 'of-feebtn' + (chosen ? ' picked' : '') + (r.over ? ' over' : ''),
      'data-fee': f.key,
      'aria-pressed': chosen ? 'true' : 'false',
      onclick: function () { pickFee(f.key); },
    }, [
      el('span', { class: 'of-feebtn-label', 'data-nowrap': true, text: f.label }),
      el('strong', { class: 'of-feebtn-amount', 'data-nowrap': true, text: ui.fmt.money(r.amount) }),
      el('span', { class: 'of-feebtn-p', 'data-nowrap': true, text: '断られる ' + r.pLabel }),
    ]);
  }

  // 引退を宣言した歌手だけの頼み方（T-712）：特別な上乗せと、無理な演出（ギャラ＋演出の代金。足した数は出さず、2つの額を並べる）
  function twoCosts(x) {
    return ui.fmt.money(x.fee).replace(/億円$/, '') + '＋' + ui.fmt.money(x.cost);
  }
  function specialFees(o, row) {
    var x = row.farewellStage;
    var on = sel.fee === STAGE;
    return el('div', { class: 'of-fees of-fees2', role: 'group', 'aria-label': '引退する歌手への特別な頼み方' }, [
      feeButton(row, o.farewellFee, o.farewellFee.key === sel.fee),
      x ? el('button', {
        type: 'button',
        class: 'of-feebtn of-stagebtn' + (on ? ' picked' : '') + (x.over ? ' over' : ''),
        'data-fee': STAGE,
        'aria-pressed': on ? 'true' : 'false',
        onclick: function () { pickFee(STAGE); },
      }, [
        el('span', { class: 'of-feebtn-label', 'data-nowrap': true, text: '無理な演出' }),
        el('strong', { class: 'of-feebtn-amount', 'data-nowrap': true, text: twoCosts(x) }),
        el('span', { class: 'of-feebtn-p', 'data-nowrap': true, text: '必ず受ける' }),
      ]) : null,
    ]);
  }
  // 提示の下の箱：断られる確率の目安と理由。無理な演出なら、払うもの2つと戻らないこと（D-082 (5)。頼む前に言う）
  function whyBox(r, x) {
    var head = function (label, value) {
      return el('p', { class: 'of-why-head' }, [el('span', { 'data-nowrap': true, text: label }), el('strong', { class: 'of-why-p', 'data-nowrap': true, text: value })]);
    };
    var line = function (text, value, cls) {
      return el('li', { class: 'of-reason' }, [el('span', { class: 'of-reason-text', text: text }), el('span', { class: 'delta ' + cls, 'data-nowrap': true, text: value })]);
    };
    if (x) {
      return el('section', { class: 'scroll of-why' }, [
        head('特別なセットを約束する', '必ず受ける'),
        el('p', { class: 'of-noback', 'data-noback': '1' }, ui.phrases('降板しても、演出の代金は戻らない')),
        el('ul', { class: 'of-reasons' }, [line('ギャラ（相場どおり）', ui.fmt.money(x.fee), ''), line('演出の代金', ui.fmt.money(x.cost), '')]),
      ]);
    }
    return el('section', { class: 'scroll of-why' }, [
      head('断られる確率の目安', r.pLabel),
      el('ul', { class: 'of-reasons' }, r.reasons.map(function (y) { return line(y.text, deltaLabel(y.delta), y.delta > 0 ? 'down' : 'up'); })),
    ]);
  }
  // 受けると大トリを求める（D-082 (2)）：そこを約束した歌手（rows[].displaces）と調整費を、頼む前に出す。約束の歌手がいなければ、ラストステージのことだけ
  // 狭くて低い画面（高い画面の見た目は変えない）では1行に入るように「受けると大トリの○○に調整費 …」と短くする。「受けると」は省かない（いま払う額に読めるため）
  function pushNote(v, row) {
    var brief = ui.listTagNarrow() && globalThis.innerWidth < 380;
    var d = row.displaces;
    if (!d) return el('p', { class: 'of-push', 'data-push': '0' }, ui.phrases('受ければ、この番組がラストステージになる'));
    var slot = findBy(Dopa.config.booking.slots, 'key', d.slot);
    return el('p', { class: 'of-push', 'data-push': d.singerId }, [el('span', { class: 'of-push-head' }, ['受けると', el('span', { class: 'of-push-sep', text: '、' })]), el('span', { class: 'phrase', text: slot.short + 'の' + findBy(v.singers, 'id', d.singerId).name + (brief ? 'に' : 'を') }), el('span', { class: 'phrase', text: (brief ? '' : '動かす') + '調整費 ' + ui.fmt.money(d.cost) })]);
  }
  function pickFee(key) {
    sel.fee = key;
    sel.keepMusic = true;
    ui.show('offer');
    sel.keepMusic = false;
  }

  function renderOfferSheet(root, v, id) {
    var o = v.offer;
    var row = findBy(o.rows, 'singerId', id);
    var s = findBy(v.singers, 'id', id);
    var special = !!row.refusal[o.farewellFee.key]; // 引退を宣言した・まだ頼める歌手（エンジンが特別な上乗せの見込みを出す）
    var x = sel.fee === STAGE ? row.farewellStage : null;
    var r = x || row.refusal[sel.fee];
    var go = askAction(id, sel.fee);
    var chips = nameChips(row, s).filter(function (c) { return c && !c.hasAttribute('data-surged'); }); // 話題の札は印の行にある
    // 引退の歌手は提示が1段多いので、低い画面では数の行を試聴のボタンの左に入れ、相場は出さない（「相場どおり」の提示と同じ額）
    var tight = special && ui.listTagNarrow();
    var stat = function (label, value) {
      return el('span', { class: 'of-stat', 'data-nowrap': true }, [el('span', { class: 'of-stat-label', text: label }), el('strong', { text: value })]);
    };
    var stats = el('p', { class: 'of-stats' }, [stat('人気', String(s.popularity)), stat('勢い', String(s.buzz)), tight ? null : stat('相場', ui.fmt.money(s.fee))]);
    root.appendChild(
      el('div', { class: 'screen cast offer fit' + (special ? ' special' : ''), 'data-mode': 'sheet', 'data-singer': id }, [
        ui.eventHead(v, '歌手の打診'),
        // 名前は1行目を横いっぱいに使う（「一覧へ」と状態の札はその下の行。幅320・長い名前でも名前を切らない。宿題 H-036 の (3)）
        // T-404：ジャンル・格と届く世代の右に「試聴」と「一覧へ」を横に並べ、数はその下の行に（高さ560で縦が伸びないように）
        // T-604：名前と印（顔・ジャンルの印・ランク・持ち味の札・★テーマ）の欄は1つのボタンで、押すとくわしく見るシートを開く（右の「i」が目印）
        el('section', { class: 'of-who' }, [
          el('button', {
            type: 'button',
            class: 'of-who-head',
            'data-info': id,
            'aria-label': s.name + 'をくわしく見る',
            onclick: function () { ui.singerInfo.open(id); },
          }, [
            el('strong', { class: 'of-who-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name }),
            el('span', { class: 'of-who-tags' }, [ui.singerTag(s, { surged: true }), el('span', { class: 'sg-info-i', 'aria-hidden': 'true', text: 'i' })]),
          ]),
          el('div', { class: 'of-who-body' }, [
            el('div', { class: 'of-who-main' }, [
              el('p', { class: 'of-name-line' }, chips.concat(el('span', { class: 'of-sub of-genre', text: s.genreLabel + '・' + s.tierLabel }))),
              el('p', { class: 'of-sub of-reach', text: '届く世代 ' + s.reachLabel }),
              tight ? stats : null,
            ]),
            el('div', { class: 'of-who-btns' }, [
              listenButton(s),
              el('button', { type: 'button', class: 'ghost of-back', 'data-back': '1', text: '一覧へ', onclick: function () { sel.id = null; ui.show('offer'); } }),
            ]),
          ]),
          tight ? null : stats,
        ]),
        el('div', { class: 'of-fees', role: 'group', 'aria-label': 'ギャラの提示' }, o.fees.map(function (f) { return feeButton(row, f, f.key === sel.fee); })),
        special ? specialFees(o, row) : null,
        whyBox(r, x),
        special ? pushNote(v, row) : null,
        el('p', { class: 'of-after' }, [
          el('span', { 'data-nowrap': true, text: '承諾したときの残り' }),
          el('strong', { class: 'of-after-num' + (r.over ? ' neg' : ''), 'data-nowrap': true, text: ui.fmt.money(r.leftAfter) }),
        ]),
        // 「ケチ進行」は語の途中で折らない（幅320で「ケ／チ進行」に割れた。T-505。宿題 H-058 (3)）。文の字は前と同じ
        r.over ? el('p', { class: 'of-over', 'data-over': '1' }, ['予算を超える提示。承諾されると、あとで', el('span', { class: 'phrase of-over-word', text: 'ケチ進行' }), 'になる']) : null,
        // 打診したら一覧に戻す（返事は一覧の上に出る）
        el('div', { class: 'actions' }, [
          el('button', {
            type: 'button',
            class: 'primary',
            'data-primary': true,
            'data-fee': sel.fee,
            text: x ? '演出を約束して頼む（' + twoCosts(x) + '）' : 'この条件で打診する（' + ui.fmt.money(r.amount) + '）',
            disabled: !go,
            onclick: function () {
              if (!go) return;
              sel.id = null;
              sendOffer(go, false);
            },
          }),
        ]),
      ]),
    );
  }

  // ---- 打診の試聴（T-404）：歌手の genre と tune の曲（ui.music）。もう一度押すと止める。打診する・詳細を閉じる・画面を離れると止める ----
  function listening(genre, tune) {
    var p = ui.music.playing();
    return !!p && p.genre === genre && p.tune === tune;
  }
  // 試聴のボタンの印を、描き直さずにその場で直す（曲が自分で終わったときも onEnd から呼ぶ）
  function markListen() {
    var b = document.querySelector('.of-listen');
    if (!b) return;
    var on = listening(b.getAttribute('data-genre'), Number(b.getAttribute('data-tune')));
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = on ? '♪ 再生中' : '♪ 試聴';
  }
  function listenButton(s) {
    var on = listening(s.genre, s.tune);
    return el('button', {
      type: 'button',
      class: 'ghost of-listen' + (on ? ' on' : ''),
      'data-listen': '1',
      'data-genre': s.genre,
      'data-tune': String(s.tune),
      'aria-pressed': on ? 'true' : 'false',
      text: on ? '♪ 再生中' : '♪ 試聴',
      onclick: function () {
        if (listening(s.genre, s.tune)) ui.music.stop();
        else ui.music.play(s.genre, s.tune, { onEnd: markListen });
        markListen();
      },
    });
  }

  // ---- 打診の返事のリール（T-404） ----
  // 打診（offer）かおまかせ（autoOffer）を1回だけ出す。演出を動かすとき（遊んでいる・live）は、押す前の view と offered を覚えて回す
  function sendOffer(action, auto) {
    if (!action) return;
    ui.music.stop();
    var before = view();
    var r = ui.act(action);
    var events = r ? r.events.filter(function (e) { return e.type === 'offered'; }) : [];
    resetOfferFx();
    // T-712：無理な演出は必ず受けるので、返事のリールを回さず、すぐ一覧に返事を出す。リールの「止める」が間に入らないぶん、二度押しの続きが
    // 一覧の「決めて先へ」「おまかせ」に当たるので、取り消した直後と同じ守りを入れる
    var sure = action.type === 'offerFarewellStage';
    if (sure) rel.doneAt = now();
    if (sure && events.length && ui.motion.active()) {
      ui.offerReveal(events);
      ui.sound.cue(ANSWER_CUE.accept);
      return;
    }
    if (events.length && ui.motion.active() && r.state.phase === 'offer') {
      offerFx.mode = 'spinning';
      offerFx.before = before;
      offerFx.events = events;
      offerFx.auto = !!auto;
    }
    ui.route();
  }

  // 「止める」：エンジンに何も出さない。回っていればその場で止め（止まった処理は offerStopped）、見本の静止画なら一覧に描き直す
  function stopOffer() {
    if (ui.reel.stop()) return;
    resetOfferFx();
    ui.show('offer');
  }

  // 返事の音：承諾 win、保留 stop、お断り miss（docs/backlog.md の T-404 の完了条件2）
  var ANSWER_CUE = { accept: 'win', hold: 'stop', decline: 'miss' };

  // 止まった直後の形（返事は止まったリールの箱）で一覧を描く。events はその操作の offered。音は求めない（自己テストも使う）
  ui.offerReveal = function (events) {
    offerFx.reveal = true;
    offerFx.answered = events.map(function (e) { return e.singerId; });
    offerFx.keep = true;
    ui.show('offer');
    offerFx.keep = false;
    offerFx.reveal = false;
    offerFx.answered = null;
  };

  // リールが止まった：一覧に描き直して全員の返事を一度に出し（返事が出た行に小さな動き）、止まった返事の音を求める。
  // 描き直しの leave() で、止まった音（stop）を切らないように keep を立てる
  function offerStopped() {
    var events = offerFx.events || [];
    var last = events[events.length - 1];
    resetOfferFx();
    ui.offerReveal(events);
    if (last && ANSWER_CUE[last.answer]) ui.sound.cue(ANSWER_CUE[last.answer]);
  }

  // 回っている途中の画面：返事のリール（大きな1本）と、打診した歌手・提示（おまかせは打診した組の数）。主ボタン「止める」
  function renderOfferSpin(root, v, mode) {
    var b = offerFx.before;
    var events = offerFx.events;
    var last = events[events.length - 1];
    var reel = ui.reel.create({ class: 'of-reel' });
    if (mode === 'frozen') ui.reel.freeze([reel], [Dopa.config.offer.answers[OFFER_FREEZE].label]);
    var who;
    if (offerFx.auto) {
      who = [el('p', { class: 'of-spin-auto', 'data-nowrap': true, text: 'おまかせで ' + events.length + '組に打診' })];
    } else {
      var s = findBy(b.singers, 'id', last.singerId);
      var row = findBy(b.offer.rows, 'singerId', last.singerId);
      var fee = findBy(b.offer.fees.concat([b.offer.farewellFee]), 'key', last.fee);
      var r = row ? row.refusal[last.fee] : null;
      who = [
        el('p', { class: 'of-spin-who' }, [el('strong', { class: 'of-spin-name', 'data-name': 'clip', 'data-sname': s ? s.id : null, text: s ? s.name : last.singerId })]),
        s ? el('p', { class: 'of-spin-tag' }, [ui.singerTag(s)]) : null, // T-604：打診した歌手の印
        el('p', { class: 'of-spin-deal', 'data-fee': last.fee }, [
          el('span', { 'data-nowrap': true, text: (fee ? fee.label : last.fee) + ' ' + ui.fmt.money(last.amount) }),
          r ? el('span', { class: 'of-spin-p', 'data-nowrap': true, text: '断られる ' + r.pLabel }) : null,
        ]),
      ];
    }
    var screen = el('div', { class: 'screen cast offer fit', 'data-mode': 'spin', 'data-singer': offerFx.auto ? null : last.singerId }, [
      ui.eventHead(v, '歌手の打診'),
      statusLine(b, false), // そろった数と直前の返事は、押す前のまま（返事は止まってから）
      el('section', { class: 'of-spin' + (offerFx.auto ? ' auto' : '') }, [
        el('p', { class: 'of-spin-label', 'data-nowrap': true, text: '返事は…' }),
        el('p', { class: 'of-spin-reel' }, [reel]),
      ].concat(who)),
      el('div', { class: 'actions' }, [
        el('button', { type: 'button', class: 'primary stop', 'data-primary': true, text: '止める', onclick: stopOffer }),
      ]),
    ]);
    root.appendChild(screen);
    if (mode !== 'spinning') return;
    ui.reel.spin([reel], [answerLabel(last.answer)], 'offerSpin', offerStopped, { fx: OFFER_FX, root: screen, glyphs: answerGlyphs() });
  }

  function renderOffer(root) {
    var v = view();
    if ((offerFx.mode === 'spinning' || offerFx.mode === 'frozen') && offerFx.events && offerFx.events.length && offerFx.before) {
      return renderOfferSpin(root, v, offerFx.mode);
    }
    offerFx.mode = null;
    var ask = rel.queued; // 見本 release・ui.releaseAsk.open：描いたら1回目を押した形にする歌手
    rel.queued = null;
    rel.id = null;
    var id = sheetId(v);
    if (id) renderOfferSheet(root, v, id);
    else renderOfferList(root, v, offerFx.reveal);
    ui.singerInfo.flush(); // 見本 info：くわしく見るシートを開いた形（ui.singerInfo.queue）
    if (ask) {
      if (ui.listTagNarrow()) ui.singerInfo.open(ask);
      armRelease(ask);
    }
  }

  // ---- announce（出場歌手の発表：組み分け・注目度・他局の反応。入れ替えは swapTeam。そのまま決めて先へで1タップ） ----

  // 画面の中だけの選択：入れ替えのために選んでいる歌手（組のキーと id）
  var swapSel = { key: null, team: null, id: null };

  function resetSwap() {
    swapSel.key = null;
    swapSel.team = null;
    swapSel.id = null;
  }

  function teamOf(v, key) {
    return findBy(v.teams, 'key', key);
  }

  // 2人目を選んだ：朱組の a と銀組の b の swapTeam を actions() から引いて出す
  function pickForSwap(v, team, id) {
    var key = ui.app.seed + ':' + v.year;
    if (swapSel.key !== key) resetSwap();
    swapSel.key = key;
    if (swapSel.id === id) {
      resetSwap();
      return ui.show('announce');
    }
    if (!swapSel.id || swapSel.team === team) {
      swapSel.team = team;
      swapSel.id = id;
      return ui.show('announce');
    }
    var a = team === 'shu' ? id : swapSel.id;
    var b = team === 'shu' ? swapSel.id : id;
    resetSwap();
    ui.run(ui.findActionWith('swapTeam', { a: a, b: b }));
  }

  function teamColumn(v, key, ids, swapped, narrow) {
    var t = teamOf(v, key);
    var rows = ids.map(function (id) {
      var s = findBy(v.singers, 'id', id);
      var chosen = swapSel.id === id;
      var can = swapSel.id && swapSel.team !== key
        ? !!ui.findActionWith('swapTeam', key === 'shu' ? { a: id, b: swapSel.id } : { a: swapSel.id, b: id })
        : true;
      // T-605：行は .an-item（行のボタンと「i」）に入れ、「i」は行の右上に重ねる（打診の .of-item と同じ作り）。
      // 行の中は 名前（右は「i」のぶん空ける）／ 人気・勢い（同じ）／ 印（顔・ジャンルの印・ランク・持ち味の札・★テーマ。入らなければ折る）
      var row = el('button', {
        type: 'button',
        class: 'pick an-row' + (s.booked ? ' is-booked' : '') + (chosen ? ' picked' : '') + (swapped.indexOf(id) >= 0 ? ' swapped' : ''),
        'data-singer': id,
        'data-team': key,
        'aria-pressed': chosen ? 'true' : 'false',
        disabled: !can,
        onclick: function () { pickForSwap(view(), key, id); },
      }, [
        el('strong', { class: 'pick-name an-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name }),
        // 人気と勢いは別の箱（幅320で「i」のぶん狭いときは、勢いを次の行に送る。どちらも語の途中では折らない）
        el('span', { class: 'an-sub' }, [
          el('span', { 'data-nowrap': true, text: '人気 ' + s.popularity }),
          el('span', { class: 'an-buzz-num', 'data-nowrap': true, text: '勢い ' + s.buzz }),
          narrow ? ui.slotBadge(s.booked) : null, // T-709：声がけの枠の札。低い画面では人気の右（勢いの場所）に置き、行を高くしない
        ]),
        el('span', { class: 'an-tag-line' }, [ui.singerTag(s, { narrow: narrow, booked: !narrow })]),
      ]);
      return el('div', { class: 'an-item' }, [row, ui.singerInfoButton(id)]);
    });
    return el('section', { class: 'an-team team-' + key, 'data-team': key }, [
      el('h3', { class: 'an-team-head', 'data-nowrap': true, text: (t ? t.label : key) + ' ' + ids.length + '組' }),
      el('div', { class: 'pick-group' }, rows),
    ]);
  }

  function renderAnnounce(root, ctx) {
    var v = view();
    var an = v.announce;
    if (swapSel.key !== ui.app.seed + ':' + v.year) resetSwap();
    var swapped = [];
    (ctx.events || []).forEach(function (e) { if (e.type === 'teamsSwapped') swapped.push(e.a, e.b); });
    var stat = function (label, value, cls) {
      return el('p', { class: 'an-stat' }, [
        el('span', { class: 'an-stat-label', 'data-nowrap': true, text: label }),
        el('strong', { class: cls, 'data-nowrap': true, text: value }),
      ]);
    };
    // 選んだ歌手の名前は、案内の行に全部出す（組の列が狭く、名前が「…」で切れても、ここで全部読める。宿題 H-041 の (2)）
    var picked = swapSel.id ? findBy(v.singers, 'id', swapSel.id) : null;
    var hint = swapSel.id
      ? [
        // T-605：選んだ歌手の名前の前に狭い形の印（顔・ジャンルの印・ランク）
        el('span', { class: 'phrase' }, [
          picked ? ui.singerTag(picked, { narrow: true }) : null,
          el('strong', { class: 'an-hint-name', 'data-sname': picked ? picked.id : null, text: picked ? picked.name : swapSel.id }),
          'を選んだ。',
        ]),
        el('span', { class: 'phrase', text: swapSel.team === 'shu' ? '銀組の入れ替え相手を選ぶ（同じ歌手でやめる）' : '朱組の入れ替え相手を選ぶ（同じ歌手でやめる）' }),
      ]
      : [el('span', { text: '組を入れ替えるなら、2人を選ぶ' })];
    // 格子の行の数（見出し＋多いほうの組の行の数。並べ方だけの数。cast.css の .an-teams）
    var gridRows = 1 + Math.max(an.teams.shu.length, an.teams.gin.length);
    // T-605 の直し：高さの小さい画面では行の印を狭い形にし、行を低くして8組を送らずに全部見せる（ui.listTagNarrow。cast.css の .rows-narrow）
    var narrow = ui.listTagNarrow();
    var slack = narrow ? MORE_SLACK_NARROW_PX : MORE_SLACK_PX;
    var teams = el('div', { class: 'scroll an-teams', 'data-more-slack': String(slack), style: '--an-rows:' + gridRows }, [
      teamColumn(v, 'shu', an.teams.shu, swapped, narrow),
      teamColumn(v, 'gin', an.teams.gin, swapped, narrow),
    ]);
    // 箱の下で切れた行があるときは、すぐ下の案内の行の頭に「下に続く」の札を出す（送らないと見えない行があると分かるように。
    // 札は箱の外に置き、行の字を隠さない。宿題 H-036 の (2)）
    var more = el('span', { class: 'an-more', 'data-nowrap': true, text: '▼ 下に続く' });
    // T-714：出演の要求が足りないまま決めると降りる社の箱と、2回押しの主ボタン
    var screen = el('div', { class: 'screen cast announce fit' + (narrow ? ' rows-narrow' : '') + (an.breaks.length ? ' has-br' : '') + (swapSel.id ? ' swapping' : '') }, [
      ui.eventHead(v, '出場歌手の発表'),
      el('section', { class: 'an-card' }, [
        el('div', { class: 'an-stats' }, [
          stat('注目度', String(an.buzz), 'an-buzz'),
          stat('初出場', an.rookieCount + '組', 'an-rookie'),
          stat('見込み', an.outlook.label, 'an-outlook outlook-' + an.outlook.key),
        ]),
        ui.bindBar(v, 'announce'), // T-713：出演の要求（この画面の確定で判定される）
        el('p', { class: 'an-rival' }, [el('span', { class: 'an-rival-label', text: '他局の反応' }), el('span', { class: 'an-rival-text' }, ui.phrases(an.rivalReaction))]),
      ]),
      teams,
      el('p', { class: 'an-hint' }, [more].concat(hint)),
      ui.breakBox(v, an.breaks, an.leftAfterBreaks),
      ui.breakRow('決めて先へ', an.breaks),
    ]);
    root.appendChild(screen);
    // 描いた直後に箱の高さを測り、送ると下に続く行があるかで札を出す（送ったら付け直す）
    var mark = function () {
      screen.classList.toggle('more', teams.scrollHeight - teams.clientHeight - teams.scrollTop > slack);
    };
    mark();
    teams.addEventListener('scroll', mark);
    ui.singerInfo.flush(); // 見本 info：くわしく見るシートを開いた形（ui.singerInfo.queue）
  }

  // ---- 見本（決まったシードと決まった操作。UC5） ----

  // 打診の画面で、actions() の中から提示 fee の最初の offer（人気の高い順で最初の頼める歌手）を出す
  function offerFirst(fee) {
    var a = ui.findAction('offer', 'fee', fee);
    if (a) ui.act(a);
    return !!a;
  }

  // 頼める歌手（free・held）の行
  function openRows(v) {
    return v.offer.rows.filter(function (r) { return r.state === 'free' || r.state === 'held'; });
  }

  // 引退を宣言した、まだ頼める歌手のいる打診の始め（2〜FAREWELL_YEARS 年目）を seed から順に探し、その行を返す（ok(row) で絞る。なければ null）
  var FAREWELL_YEARS = 3;
  function farewellAt(seed, ok) {
    for (var s = seed; s < seed + PRESET_TRIES; s++) {
      ui.newGame(s);
      for (var y = 2; y <= FAREWELL_YEARS; y++) {
        if (!ui.drive(ui.at('offer', y))) break;
        var hit = view().offer.rows.filter(function (r) { return !!r.farewellStage && (!ok || ok(r)); })[0];
        if (!hit) continue;
        ui.app.events = [];
        return hit;
      }
    }
    return null;
  }

  // 取り消せる声がけのうち、いちばん後ろの枠の歌手（なければ null）
  function lastBooked(v) {
    var keys = Dopa.config.booking.slots.map(function (x) { return x.key; });
    var best = null;
    v.offer.rows.forEach(function (r) { if (r.release && (!best || keys.indexOf(r.booked) > keys.indexOf(best.booked))) best = r; });
    return best ? best.singerId : null;
  }

  // 見本 sheet の作り（spinning も使う）
  function pickSheet() {
    resetSel();
    var best = null;
    for (;;) {
      var v = view();
      openRows(v).forEach(function (row) {
        // 出場者がそろったあとは打診できない（詳細が開かない）ので、候補にしない（D-081 (5)）
        if (!ui.findActionWith('offer', { singerId: row.singerId, fee: DEFAULT_FEE })) return;
        var n = 0;
        v.offer.fees.forEach(function (f) { n += row.refusal[f.key].reasons.length; });
        if (!best || n > best.n) best = { n: n, state: ui.app.state, id: row.singerId };
      });
      if (v.offer.canProceed || !offerFirst(DEFAULT_FEE)) break;
    }
    if (!best) return false;
    ui.app.state = best.state;
    ui.app.events = [];
    var vb = view();
    var row = findBy(vb.offer.rows, 'singerId', best.id);
    var fee = null;
    vb.offer.fees.forEach(function (f) {
      if (!fee || row.refusal[f.key].reasons.length > row.refusal[fee].reasons.length) fee = f.key;
    });
    openSheet(vb, best.id, fee);
    return true;
  }

  ui.defineScreen('offer', {
    render: renderOffer,
    // 画面を離れるとき：リールのタイマーと鳴っている音（試聴の曲も）を止める（FX1）。止まった直後の描き直し（keep）と、
    // 詳細で提示を替えた描き直し（sel.keepMusic）では止めない
    leave: function () {
      ui.reel.cancel();
      ui.notice.cancel(); // T-620：そろったあとの待ちを止める（proceed は出さない）
      disarmRelease();
      ui.singerInfo.close();
      if (!offerFx.keep && !sel.keepMusic) ui.sound.stopAll();
    },
    // （なし）＝1年目の9月の打診の始め（誰も決まっていない）
    open: function (seed) {
      resetSel();
      resetOfferFx();
      ui.openAt('offer', 1)(seed);
    },
    presets: {
      // ギャラの提示と断られる理由がいちばん多い1人の詳細：相場どおりで人気の高い順に打診していき、
      // 頼める歌手の理由の数（3つの提示の合計）がいちばん多くなった最初の state で、その歌手（同じなら並びの先）を開く。
      // 提示は、その歌手の理由がいちばん多い提示（同じなら fees の並びの先）
      sheet: ui.presetAt('offer', 1, pickSheet),
      // 打診の返事のリールが回っている途中：sheet と同じ歌手・提示で「この条件で打診する」を押した直後（offer は出した。リールは
      // 決まった字で止めた静止画。主ボタン「止める」）
      spinning: ui.presetAt('offer', 1, function () {
        if (!pickSheet()) return false;
        var before = view();
        var go = ui.findActionWith('offer', { singerId: sel.id, fee: sel.fee });
        if (!go) return false;
        sel.id = null;
        ui.act(go);
        offerFx.mode = 'frozen';
        offerFx.before = before;
        offerFx.events = ui.app.events.filter(function (e) { return e.type === 'offered'; });
        offerFx.auto = false;
        return offerFx.events.length === 1;
      }),
      // 予算を超える提示の注意：シードを seed から順に試し、上乗せで人気の高い順に打診していって、
      // 頼める歌手に over の提示が出た最初の state で、その歌手（並びの先）を開く。提示は、相場どおりが超えるなら相場どおり、
      // そうでなければ超える最初の提示
      over: function (seed) {
        resetSel();
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(ui.at('offer', 1))) continue;
          for (;;) {
            var v = view();
            // T-620：打診できる（actions() にその提示の offer がある）提示だけを見る。出場者がそろったあとは打診できず、詳細が開かない
            // （sheetId が閉じる）ので、そろった一覧（T-620 から知らせだけの画面）になっていた
            var overFees = function (row) {
              return v.offer.fees.filter(function (f) {
                return row.refusal[f.key].over && !!ui.findActionWith('offer', { singerId: row.singerId, fee: f.key });
              });
            };
            var hit = openRows(v).filter(function (row) { return overFees(row).length > 0; })[0];
            if (hit) {
              var fee = overFees(hit).some(function (f) { return f.key === DEFAULT_FEE; }) ? DEFAULT_FEE : overFees(hit)[0].key;
              ui.app.events = [];
              openSheet(v, hit.singerId, fee);
              return true;
            }
            if (v.offer.canProceed || !offerFirst('high')) break;
          }
        }
        return false;
      },
      // くわしく見るシートを開いた静止画（T-604）：1年目の打診の始め（誰も決まっていない）の一覧で、いちばん文字が多い歌手のシートを開く。
      // いちばん文字が多い＝仲よし・不仲の数がいちばん多く、同じなら紹介の一文と持ち味の効き目の一文の字数の合計がいちばん多い（同じなら一覧の並びの先）
      info: ui.presetAt('offer', 1, function () {
        resetSel();
        var v = view();
        var id = wordiest(v, v.offer.rows.map(function (row) { return row.singerId; }));
        if (!id) return false;
        ui.singerInfo.queue(id);
        return true;
      }),
      // 声がけの取り消しの見込み（T-710）：1回目を押した形（違約金と取り消したあとの残り）。高い画面は一覧の升、低い画面はシートの中。
      // seed から順に、声がけしていない歌手に今年の話題がいる（＝割り込ませたくなる）1年目の打診の始めを探し、いちばん後ろの枠の歌手を選ぶ
      release: function (seed) {
        resetSel();
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(ui.at('offer', 1))) continue;
          var v = view();
          var hot = v.singers.some(function (x) { return x.surged && !x.booked; });
          var id = lastBooked(v);
          if (!hot || !id) continue;
          ui.app.events = [];
          rel.queued = id;
          return true;
        }
        return false;
      },
      // 指名の歌手の声がけを取り消すところ（T-714）：release と同じ1回目を押した形に、降りる社の箱が出ている。指名のある社の全部と
      // 契約した1年目の、枠を求められた指名の歌手（協賛のいちばん大きい社）
      breaks: function (seed) {
        resetSel();
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(ui.at('offer', 1), ui.signWith(function (o) { return !!o.nominee; }))) continue;
          var b = view().policy.binds.filter(function (x) { return x.key === 'nominate' && x.slot && !x.off; })[0];
          var row = b ? findBy(view().offer.rows, 'singerId', b.singerId) : null;
          if (!row || !row.release || !row.release.breaks.length) continue;
          ui.app.events = [];
          rel.queued = b.singerId;
          return true;
        }
        return false;
      },
      // 引退を宣言した、声がけしていない歌手が一覧の先頭にいる（T-712）：seed から順に、2〜3年目の打診の始めを探す
      retire: function (seed) {
        resetSel();
        return !!farewellAt(seed);
      },
      // その歌手の詳細で「無理な演出」を選んだところ（特別な上乗せ・演出の代金・戻らないこと・動かす約束の歌手。字がいちばん多い）
      farewell: function (seed) {
        resetSel();
        var row = farewellAt(seed, function (r) { return !!r.displaces; });
        if (row) openSheet(view(), row.singerId, STAGE);
        return !!row;
      },
      // 去年約束を破られた歌手（T-710）：1年目の打診でいちばん後ろの枠の声がけを取り消し、2年目の打診でその歌手の詳細を開く
      // （理由の行に「去年、約束を破られた」）。その歌手を2年目の打診で頼める最初のシード
      grudge: function (seed) {
        resetSel();
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(ui.at('offer', 1))) continue;
          var id = lastBooked(view());
          if (!id) continue;
          ui.act(ui.findActionWith('releaseBooking', { singerId: id }));
          if (!ui.drive(ui.at('offer', 2)) || !ui.findActionWith('offer', { singerId: id, fee: DEFAULT_FEE })) continue;
          ui.app.events = [];
          openSheet(view(), id, DEFAULT_FEE);
          return true;
        }
        return false;
      },
      // そろった：おまかせ（actions()[0] の autoOffer）で残りを埋めた（T-620：知らせだけの画面。自分で戻る前の静止画。目印と
      // 「まもなく年の進行へ戻る」の1行が出る。見本では演出を動かさないので待ちのタイマーは入れない＝FX6）
      full: ui.presetAt('offer', 1, function () {
        resetSel();
        var a = ui.findAction('autoOffer');
        if (!a) return false;
        ui.act(a);
        ui.app.events = [];
        return view().offer.canProceed;
      }),
    },
  });

  // いちばん文字が多い歌手（仲よし・不仲の数がいちばん多く、同じなら紹介の一文と持ち味の効き目の一文の字数の合計がいちばん多い。
  // 同じなら ids の並びの先）。見本 offer:info・announce:info が開く歌手
  function wordiest(v, ids) {
    var best = null;
    ids.forEach(function (id) {
      var s = findBy(v.singers, 'id', id);
      if (!s) return;
      var score = (s.relations || []).length * 1000 + String(s.blurb || '').length + (s.trait ? String(s.trait.text).length : 0);
      if (!best || score > best.score) best = { score: score, id: s.id };
    });
    return best ? best.id : null;
  }

  // 見本 announce:breaks の決まった操作（ui.drive の pick）
  function missCasts(state, acts) {
    var v = Dopa.engine.view(state);
    var pick = ui.signWith(function (o) { return !o.nominee && o.binds.some(function (b) { return b.key === 'castCount'; }); })(state, acts);
    if (pick) return pick;
if (state.phase === 'booking') {
      // 出演交渉（T-718）：どの会社の約束にも当てはまらない札だけで、行を埋められるだけ埋める（秋の空きだけでは要求に足りなくなる）
      var flip = null;
      v.booking.rows.forEach(function (r) {
        var on = r.cards.filter(function (c) { return c.picked; });
        r.cards.forEach(function (c) {
          if (flip || (c.demandedBy.length ? !c.picked : c.picked || on.length >= r.take)) return;
          flip = c.singerId;
        });
      });
      return acts.filter(function (a) { return flip ? a.type === 'toggleCandidate' && a.singerId === flip : a.type === 'proceed'; })[0];
    }
    if (state.phase !== 'offer' || v.offer.canProceed) return null;
    var casts = v.policy.binds.filter(function (b) { return b.key === 'castCount'; });
    var wanted = function (id) {
      var x = findBy(v.singers, 'id', id);
      return casts.some(function (b) { return (!b.genres.length || b.genres.indexOf(x.genre) >= 0) && (!b.tiers.length || b.tiers.indexOf(x.tier) >= 0); });
    };
    return acts.filter(function (a) { return a.type === 'offer' && a.fee === DEFAULT_FEE && !wanted(a.singerId); })[0] || null;
  }

  ui.defineScreen('announce', {
    render: renderAnnounce,
    // 画面を離れるとき：くわしく見るシートを閉じる（T-605）
    leave: function () {
      ui.singerInfo.close();
    },
    // （なし）＝1年目の出場歌手の発表（組み分けと注目度、他局の反応）
    open: function (seed) {
      resetSwap();
      ui.openAt('announce', 1)(seed);
    },
    presets: {
      // 出演の要求が2社とも足りない（T-714。降りる社の箱が2社ぶん）：出演の要求だけの2社と契約し、声がけも打診も
      // 要求に当てはまらない歌手に相場どおりで頼む決まった操作で、発表で2社とも降りる見込みになる最初のシード
      breaks: function (seed) {
        resetSwap();
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (ui.drive(ui.at('announce', 1), missCasts) && view().announce.breaks.length > 1) return true;
        }
        return false;
      },
      // くわしく見るシートを開いた静止画（T-605）：1年目の出場歌手の発表（既定と同じ）で、出場歌手（朱組・銀組の並び）のうち
      // いちばん文字が多い歌手のシートを開く（決め方は offer:info と同じ）
      info: function (seed) {
        resetSwap();
        ui.openAt('announce', 1)(seed);
        var an = view().announce;
        var id = wordiest(view(), an.teams.shu.concat(an.teams.gin));
        if (!id) return false;
        ui.singerInfo.queue(id);
        return true;
      },
    },
  });
})();
