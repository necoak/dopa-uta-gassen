// 画面 offer（10月の打診。T-738。企画書16.12「歌手選びを1年に分ける」・3節・16.3〜16.5、docs/api.md 12.12・12.9、見本 docs/mock/singer-pick-4.html。D-093・D-094）。
// 5月・8月・9月（screen-booking.js）と同じ部品（src/ui/pick.js）・同じ形で、当たりの代わりに「返事」がある。view.offer を描き、actions() が出した操作
// （offer・offerFarewellStage・autoOffer・releaseBooking・proceed）をそのまま出すだけ（UC2）。★・理由・光る行・予想・おすすめは、どれもエンジンの値。
//
// 画面の作り（目印は #app の data-stage＝pick・spin・done）
// - 上から：4つの帯 → 今回の視点（7世代の升。まだ届いていない世代が金色）→ 空いた枠ごとに1行（[data-row]）→ 声がけ済みの顔（.of-bks）→ 下の1行 → 主ボタン
// - どの行も1人ずつ選ばれている（はじめは orow.recommended）。札を押すと替わり、下の1行に見込みの差。選んだ札をもう一度押すと「くわしく」のシートで、
//   その先頭でギャラの提示・引退する歌手への特別な頼み方を選ぶ（.of-terms。替えると札の値段と返事が替わる）。声がけの取り消しは、顔を押したシートの中だけ
// - 主ボタン「出演を頼む」：替えていなければ autoOffer（1回でそろう。[data-auto]）、替えていれば選んだ人に、エンジンの頼む順（Dopa.engine.askOrder。頼む前に1回だけ並べる。D-100）で頼む。中の1行（.pk-sub.warn）に
//   困ること（残りが0を割る・約束に足りなくなる・取り消しで会社が降りた）
// - 知らせは、その行の見出しの横に出す（札は動かない）：札が入れかわった・頼む前に候補から外れた（H-077 (1)）・選んだ人に
//   断られて別の人に決まった・声がけを取り消した
//
// 頼む：主ボタンを押した瞬間に操作を全部出し（返事はそこで決まる）、押す前の view（fx.before）の選んだ札の上でリールを回して見せるだけ（乱数を引かない）。
// 回っているあいだは、見込み・升・残りを変えず、途中で押すと残りの返事が全部出る。終わったら新しい view に描き直す：受けた札は「出演決定！」、断られた札は
// 「断られた」のまま残って押せず、まだの行では次のおすすめが選ばれる。
// 札の場所：前に描いたときの列を覚え（sel.cols）、残った札は動かさない（新しい札は空いた列へ）
//
// 取り消し（T-710・T-714。D-081 (2)）：声がけ済みの歌手のシートの「閉じる」の上。2回押し（[data-confirm]）。1回目（ui.releaseAsk）は、違約金・残り・
// 戻らないこと全部と、降りる会社の箱を出すだけ。確かめのあいだは知らせだけの画面の待ちを止める（ui.notice.pause）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // ---- 画面だけの数・字（UC6。ゲームの数ではない） ----
  var PRESET_TRIES = 200; // 見本を探すシードの数
  var FAREWELL_YEARS = 3; // 引退を宣言した歌手の見本を探す年
  var STANDARD = 'standard'; // 札を押して選んだときの提示（相場どおり）
  var STAGE = 'stage'; // 「無理な演出」を選んでいる印（提示のキーではない）
  var FX = 'reel:offer'; // 返事のリールの演出の名前（ui.motion.log の name・画面の根の data-fx）
  var FREEZE = 1; // 見本 spinning の、回っている途中で止めた字（config.offer.answers の番号）
  var ANSWER_CUE = { accept: 'win', hold: 'stop', decline: 'miss' };
  // 返事が出た札（札の上の箱の形と字）
  var ANSWERS = {
    accept: ['win', '◎', '出演決定！'],
    hold: ['rest', '保留', 'もう一度頼める'],
    decline: ['miss', '断られた', ''],
  };

  function view() {
    return Dopa.engine.view(ui.app.state);
  }
  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }
  function singerOf(v, id) {
    return findBy(v.singers, 'id', id);
  }
  function allCards(v) {
    return v.offer.rows.reduce(function (a, r) { return a.concat(r.cards); }, []);
  }
  function rowOf(v, id) {
    return v.offer.rows.filter(function (r) { return !!findBy(r.cards, 'singerId', id); })[0] || null;
  }
  function isOpen(card) {
    return card.state === 'free' || card.state === 'held';
  }
  function glyphs() {
    return Dopa.config.offer.answers.map(function (a) { return a.label; });
  }
  function answerLabel(key) {
    return findBy(Dopa.config.offer.answers, 'key', key).label;
  }
  function round(x) {
    return Dopa.money.round(x);
  }
  function rowsBox() {
    return document.querySelector('.offer .pk-rows');
  }

  // ---- 画面の中だけの選択（ルールではない） ----
  // picks：替えた行だけ { 行: { id, fee } }（ほかの行はおすすめのまま）、delta：見込みの差、cols：{ 行: { 歌手: 列 } }、fresh：札が入れかわった行 { 行: 新しい札の数 }、
  // missed：頼む前に札から外れた歌手 { 行: 歌手 }、turned：選ばれていたのに受けなかった歌手 { 行: 歌手 }、gone：取り消した声がけ { row, text }、broken：それで降りた会社の知らせ、scroll：行の箱の送り、just：直前に押した札
  var sel = {};
  function resetSel() {
    sel = { key: null, picks: {}, delta: null, cols: {}, fresh: {}, missed: {}, turned: {}, gone: null, broken: null, scroll: 0, just: null };
  }
  // 返事を見せている途中：mode null／'spin'／'frozen'（見本の静止画）。before は押す前の view、list は札の上で見せる返事（offered）、i は止まった数、
  // chance・left は押す前に出ていた数
  var fx = {};
  function resetFx() {
    if (fx.timer) clearTimeout(fx.timer);
    fx = { mode: null, before: null, list: null, i: 0, at: 0, timer: null, keep: false, chance: null, left: 0, doneAt: fx.doneAt || null };
  }
  var memo = { state: null, key: null, chance: null }; // 見込みは、1つの state と選び方に1回だけ数える
  resetSel();
  resetFx();
  ui.onNewGame(function () {
    resetSel();
    resetFx();
    fx.doneAt = null;
    rel.id = rel.queued = null;
  });
  function sync(v) {
    var key = ui.app.seed + ':' + v.year;
    if (sel.key === key) return;
    resetSel();
    sel.key = key;
  }
  function askAction(id, fee) {
    return fee === STAGE ? ui.findActionWith('offerFarewellStage', { singerId: id }) : ui.findActionWith('offer', { singerId: id, fee: fee });
  }
  // いまの選び（行の並び）：[{ row, id, fee, card, same（おすすめのまま） }]。替えた歌手が頼めなくなった行は、おすすめに戻る
  function current(v) {
    return v.offer.rows.filter(function (r) { return !r.filledBy; }).map(function (r) {
      var w = sel.picks[r.key];
      if (!w || !findBy(r.cards, 'singerId', w.id) || !askAction(w.id, w.fee)) w = { id: r.recommended, fee: STANDARD };
      return { row: r.key, id: w.id, fee: w.fee, card: findBy(r.cards, 'singerId', w.id), same: w.id === r.recommended && w.fee === STANDARD };
    }).filter(function (x) { return !!x.card; });
  }
  function untouched(list) {
    return list.every(function (x) { return x.same; });
  }
  function feeOf(v, id) {
    var p = findBy(current(v), 'id', id);
    return p ? p.fee : null;
  }
  // その提示で頼んだときの { amount（払う額の合計）, pLabel, leftAfter, over, reasons, stage }（どれも view の値）
  function termsOf(card, fee) {
    var x = card.farewellStage;
    if (fee !== STAGE) return card.refusal[fee];
    return { amount: round(x.fee + x.cost), pLabel: Dopa.config.offer.texts.pLabel.replace('{pct}', '0'), leftAfter: x.leftAfter, over: x.over, reasons: [], stage: x };
  }
  function replyOf(card, fee) {
    return fee === STANDARD ? card.reply : fee === STAGE ? 100 : Math.round((1 - card.refusal[fee].p) * 100);
  }
  // 目標に届く見込み（選んだ人に頼んだとき。％の整数）
  function chance() {
    var v = view();
    var list = current(v);
    var asks = untouched(list) ? [] : list.map(function (x) { return askAction(x.id, x.fee); });
    var key = JSON.stringify(asks);
    if (memo.state !== ui.app.state || memo.key !== key) {
      memo = { state: ui.app.state, key: key, chance: Dopa.engine.board(ui.app.state, asks).chance };
    }
    return memo.chance;
  }
  // 選んだ人がみんな受けたときの残り
  function leftOf(v) {
    return round(current(v).reduce(function (a, x) { return a - termsOf(x.card, x.fee).amount; }, v.budget.left));
  }
  function keepScroll() {
    var box = rowsBox();
    if (box) sel.scroll = box.scrollTop;
  }
  function choose(id, fee) {
    var v = view();
    var before = chance();
    sel.picks[rowOf(v, id).key] = { id: id, fee: fee };
    sel.delta = chance() - before;
  }
  function tap(id, e) {
    if (feeOf(view(), id)) return ui.pick.twice(id, e) ? undefined : ui.singerInfo.open(id);
    keepScroll();
    choose(id, STANDARD);
    if (ui.motion.active()) ui.sound.cue('stop');
    sel.just = ui.motion.active() && !ui.motion.reduced() ? id : null;
    ui.show('offer');
    sel.just = null;
    ui.pick.chose(id);
    if (e && !(e.detail > 0)) {
      var b = document.querySelector('.offer [data-singer="' + id + '"]');
      if (b) b.focus({ preventScroll: true });
    }
  }

  // ---- 行と札 ----
  // 返事が出た札の上の箱
  function answerNode(key) {
    var a = ANSWERS[key];
    var n = ui.pick.slot(a[0], [], [{ big: true, text: a[1] }].concat(a[2] ? [{ text: a[2] }] : []));
    n.setAttribute('data-answer', key);
    return n;
  }
  function cardNode(v, row, card, col, pick) {
    var id = card.singerId;
    var on = !!pick && pick.id === id;
    var fee = on ? pick.fee : STANDARD;
    var can = !fx.mode && isOpen(card) && !!askAction(id, STANDARD);
    var node = ui.pick.card(v, Object.assign({}, card, { cost: termsOf(card, fee).amount, reply: replyOf(card, fee), held: card.state === 'held' }), v.offer.items, {
      picked: on || card.state === 'cast',
      onclick: can ? function (e) { tap(id, e); } : null,
      cls: id === sel.just ? 'just' : fx.mode ? (on ? '' : 'out') : row.filledBy && card.state !== 'cast' ? 'out' : '',
      attrs: { 'data-state': card.state, 'data-fee': on ? fee : null, 'data-info': can && on ? id : null, style: 'grid-area:1/' + col },
    });
    if (card.state === 'cast' || card.state === 'declined') node.appendChild(answerNode(card.state === 'cast' ? 'accept' : 'decline'));
    return node;
  }
  // 残っている札は前に描いた列のまま、新しい札は空いた列へ（並びは列の順）
  function columns(row) {
    var mem = sel.cols[row.key] || {};
    var at = {};
    var used = {};
    var put = function (c, n) { at[c.singerId] = n; used[n] = true; };
    row.cards.forEach(function (c) { var n = mem[c.singerId]; if (n && !used[n]) put(c, n); });
    row.cards.forEach(function (c) {
      if (at[c.singerId]) return;
      var n = 1;
      while (used[n]) n++;
      put(c, n);
    });
    sel.cols[row.key] = at;
    return row.cards.slice().sort(function (a, b) { return at[a.singerId] - at[b.singerId]; });
  }
  // 行の見出しの横：知らせがあればそれ、なければ枠の意味
  function noteOf(v, row) {
    if (!fx.mode) {
      if (sel.missed[row.key]) return singerOf(v, sel.missed[row.key]).name + 'は、頼む前に外れた';
      if (sel.turned[row.key] && row.filledBy) return singerOf(v, sel.turned[row.key]).name + 'の代わりに決まった';
      if (sel.gone && sel.gone.row === row.key) return sel.gone.text;
      if (sel.fresh[row.key] && !row.filledBy) return sel.fresh[row.key] < row.cards.length ? sel.fresh[row.key] + '枚入れかわった' : '次の候補に入れかわった';
    }
    return row.note.split('。')[0]; // 声がけの枠は、はじめの一文だけ
  }
  function rowNode(v, row, picks) {
    var node = ui.pick.row({ key: row.key, label: row.label, note: noteOf(v, row) }, columns(row).map(function (c) {
      return cardNode(v, row, c, sel.cols[row.key][c.singerId], findBy(picks, 'row', row.key));
    }));
    if (row.filledBy) node.setAttribute('data-filled', row.filledBy);
    return node;
  }

  // ---- 声がけ済みの顔（1段。名前は読み上げの字とシート） ----
  function bookedFace(v, b) {
    var s = singerOf(v, b.singerId);
    var slot = findBy(Dopa.config.booking.slots, 'key', b.slot);
    var fate = ui.fateChip(s);
    return el('div', { class: 'of-bkc', 'data-face-only': s.id }, [
      el('button', {
        type: 'button',
        class: 'sg-info of-bk-btn',
        'data-info': s.id,
        'data-booked': b.slot,
        'aria-label': s.name + '（' + slot.label + (s.nominatedBy ? '・指名' : '') + (s.surged ? '・今年の話題' : '') + (fate ? '・' + fate.textContent : '') + '）をくわしく見る',
        // 押したことを画面の根に届けない（そろったあとの知らせだけの画面で、先へ進んでしまわないように）
        onclick: function (e) {
          if (e && e.stopPropagation) e.stopPropagation();
          ui.singerInfo.open(s.id);
        },
      }, [
        ui.singerFace(s, { size: 'm' }),
        el('span', { class: 'of-bk-slot', 'data-nowrap': true, text: slot.short }),
        s.surged ? el('span', { class: 'of-bkc-hot', 'data-surged': s.id, 'aria-hidden': 'true', text: '話' }) : null,
        fate ? el('span', { class: 'of-bkc-fate', 'data-fate': fate.getAttribute('data-fate'), 'aria-hidden': 'true', text: ui.fateOf(s) === 'rumor' ? '？' : '引' }) : null,
      ]),
    ]);
  }
  function bookedRow(v) {
    var list = v.offer.booked;
    if (!list.length) return null;
    return el('section', { class: 'pk-row of-bks', role: 'group', 'aria-label': '声がけ済みの歌手' }, [
      el('h3', {}, [el('span', { 'data-nowrap': true, text: '声がけ済み' }), el('small', { 'data-nowrap': true, text: '押すとくわしく' })]),
      el('div', { class: 'of-faces' }, list.map(function (b) { return bookedFace(v, b); })),
    ]);
  }

  // ---- 選ぶ場面・そろったところ ----
  // 主ボタンの中の1行：取り消しで降りた会社 → 困ること。なければ null
  function subNode(v, list) {
    if (sel.broken) {
      var n = ui.pick.sub(sel.broken, true);
      n.classList.add('br-done');
      return n;
    }
    var short = v.offer.demands.filter(function (d) {
      return !d.ok || d.count + list.filter(function (x) { return x.card.demandedBy.indexOf(d.sponsorId) >= 0; }).length < d.value;
    }).map(function (d) { return d.sponsorId; });
    var warn = ui.pick.warn(short, leftOf(v));
    return warn.length ? ui.pick.sub(warn.join('・'), true) : null;
  }
  function footNode(v) {
    var list = current(v);
    var row;
    if (v.offer.canProceed) {
      row = ui.primaryRow('先へ進む', ui.findAction('proceed'));
      row.firstChild.appendChild(ui.notice.hint());
    } else {
      row = ui.primaryRow('出演を頼む', ui.findAction('autoOffer'), {
        'data-auto': untouched(list) ? '1' : null,
        onclick: function () { send(untouched(list) ? null : list); },
      });
      var sub = subNode(v, list);
      if (sub) row.firstChild.appendChild(sub);
    }
    row.classList.add('pk-foot');
    return row;
  }
  function screenOf(v, picks, foot, line) {
    foot.insertBefore(ui.pick.foot(line), foot.firstChild);
    return el('div', { class: 'screen offer pk fit' + (v.offer.rows.length < 3 ? ' few' : ''), 'data-mode': fx.mode ? 'spin' : 'list' }, [
      ui.pick.steps(v),
      ui.pick.eye(v, v.offer.eye),
      el('div', { class: 'pk-rows scroll' }, v.offer.rows.map(function (r) { return rowNode(v, r, picks); }).concat(bookedRow(v))),
      foot,
    ]);
  }
  function renderList(root, v) {
    root.setAttribute('data-stage', v.offer.canProceed ? 'done' : 'pick');
    var scr = screenOf(v, current(v), footNode(v), { chance: chance(), delta: sel.delta, left: leftOf(v) });
    root.appendChild(scr);
    scr.querySelector('.pk-rows').scrollTop = sel.scroll;
    ui.notice.arm(scr); // そろったあとは知らせだけの画面（T-620）。待ちはここから
    // 返事が出た直後・取り消した直後のタップ（二度押しの続き）が、描き直した画面の同じ場所のボタンに当たらないように、ここで止める
    scr.addEventListener('click', function (e) {
      if (fx.doneAt !== null && ui.notice.tooSoon(fx.doneAt, e)) e.stopPropagation();
    }, true);
  }

  // ---- 頼む ----
  // 選んだ歌手 list を、エンジンの頼む順に（D-100）
  function inOrder(list) {
    return Dopa.engine.askOrder(ui.app.state, list.map(function (x) { return askAction(x.id, x.fee); })).map(function (a) { return findBy(list, 'id', a.singerId); });
  }
  // list（選んだ歌手。null ならおまかせ）の分の操作を全部出し、画面の中の選びを初めに戻す。返すのは { before（押す前の view）, shown（札の上で見せる返事。頼んだ順） }
  function askAll(list) {
    var before = view();
    var picks = current(before);
    var out = [];
    sel.missed = {};
    if (list) list = inOrder(list);
    (list || [null]).forEach(function (x) {
      if (!ui.app.state || ui.app.state.phase !== 'offer') return;
      var a = x ? askAction(x.id, x.fee) : ui.findAction('autoOffer');
      if (x && !a) sel.missed[x.row] = x.id; // 前の返事で札から外れた歌手は飛ばす（返事のあとに、その行の見出しで知らせる）
      var r = a ? ui.act(a) : null;
      if (r) out = out.concat(r.events);
    });
    if (!ui.app.state) return null; // 壊れたプレイを捨てた（ui.abandon）
    ui.app.events = out;
    sel.picks = {};
    sel.delta = sel.gone = sel.broken = null;
    sel.fresh = freshOf(before, view());
    var seen = {};
    var shown = out.filter(function (e) { return e.type === 'offered' && !!findBy(picks, 'id', e.singerId) && !seen[e.singerId] && (seen[e.singerId] = true); });
    sel.turned = {};
    shown.forEach(function (e) { if (e.answer !== 'accept') sel.turned[rowOf(before, e.singerId).key] = e.singerId; });
    return { before: before, shown: shown };
  }
  function spinOf(before, list, mode) {
    fx.mode = mode;
    fx.before = before;
    fx.list = list;
  }
  function send(list) {
    keepScroll();
    var was = { chance: chance(), left: leftOf(view()) };
    var r = askAll(list);
    if (!r) return;
    resetFx();
    fx.chance = was.chance;
    if (!r.shown.length || !ui.motion.active()) {
      sel.delta = chance() - was.chance;
      return ui.route();
    }
    spinOf(r.before, r.shown, 'spin');
    fx.left = was.left;
    fx.at = ui.notice.now();
    ui.show('offer');
  }
  // 札が入れかわった行と、新しい札（押す前の行にいなかった歌手）の数
  function freshOf(a, b) {
    var out = {};
    b.offer.rows.forEach(function (r) {
      var old = findBy(a.offer.rows, 'key', r.key);
      if (r.filledBy || !old) return;
      var n = r.cards.filter(function (c) { return !findBy(old.cards, 'singerId', c.singerId); }).length;
      if (n) out[r.key] = n;
    });
    return out;
  }
  // 返事が全部出たあとの形で描き直す。見込みの差は、押す前に出ていた数から
  function reveal(skipped) {
    var list = fx.list;
    var before = fx.chance;
    resetFx();
    fx.doneAt = ui.notice.now();
    sel.delta = chance() - before;
    fx.keep = true;
    ui.show('offer');
    fx.keep = false;
    if (skipped && ui.motion.active()) ui.sound.cue(ANSWER_CUE[list.some(function (e) { return e.answer === 'accept'; }) ? 'accept' : 'decline']);
    // 送る画面（行が多い年）では、まだ決まっていない行が見えるように
    var row = view().offer.rows.filter(function (r) { return !r.filledBy; })[0];
    if (row) see(document.querySelector('.offer [data-row="' + row.key + '"]'));
  }
  // 行の箱の中だけを送って node を見せる
  function see(node) {
    var box = rowsBox();
    var a = node.getBoundingClientRect();
    var b = box.getBoundingClientRect();
    if (a.top < b.top) box.scrollTop -= b.top - a.top;
    else if (a.bottom > b.bottom) box.scrollTop += Math.min(a.bottom - b.bottom, a.top - b.top);
    sel.scroll = box.scrollTop;
  }
  function askedCard(e) {
    return document.querySelector('.offer [data-singer="' + e.singerId + '"]');
  }
  function answered(e) {
    var node = askedCard(e);
    node.replaceChild(answerNode(e.answer), node.querySelector('.pk-slot'));
  }
  function renderSpin(root) {
    root.setAttribute('data-stage', 'spin');
    var v = fx.before;
    var picks = fx.list.map(function (e) { return { row: rowOf(v, e.singerId).key, id: e.singerId, fee: e.farewellStage !== undefined ? STAGE : e.fee }; });
    var foot = ui.primaryRow('返事を全部見る', ui.findAction('proceed') || ui.findAction('autoOffer'), { onclick: function () {} });
    foot.classList.add('pk-foot');
    var scr = screenOf(v, picks, foot, { chance: fx.chance, delta: null, left: fx.left });
    root.appendChild(scr);
    scr.querySelector('.pk-rows').scrollTop = sel.scroll;
    var reels = fx.list.map(function (e) {
      var reel = ui.reel.create();
      askedCard(e).appendChild(ui.pick.slot('spin', [reel], [{ text: '返事は…' }]));
      return reel;
    });
    // 回っているあいだにどこかを押すと、残りの返事が全部出る（エンジンには何も出さない）。回し始めた直後の二度押しでは飛ばさない
    scr.addEventListener('click', function (e) {
      if (!ui.notice.tooSoon(fx.at, e)) skip();
    });
    if (fx.mode === 'frozen') {
      fx.list.slice(0, fx.i).forEach(answered);
      return ui.reel.freeze(reels.slice(fx.i), reels.slice(fx.i).map(function () { return glyphs()[FREEZE]; }));
    }
    ui.reel.spin(reels, fx.list.map(function (e) { return answerLabel(e.answer); }), 'offerSpin', function () {
      // 全部受けたとき以外は、返事を読む間を取ってから描き直す
      var all = fx.list.every(function (e) { return e.answer === 'accept'; });
      fx.timer = setTimeout(function () { reveal(false); }, ui.motion.ms(all ? 'reelStagger' : 'eventFlash'));
    }, {
      fx: FX,
      root: scr,
      glyphs: glyphs(),
      onStop: function (i) {
        fx.i = i + 1;
        answered(fx.list[i]);
        ui.sound.cue(ANSWER_CUE[fx.list[i].answer]);
      },
    });
  }
  function skip() {
    if (!fx.mode) return;
    ui.reel.cancel();
    reveal(true);
  }

  // ---- 声がけの取り消し（シートの中だけ） ----
  // id：1回目を押した歌手（確かめのあいだだけ）、at：1回目の時刻、queued：次に描いたとき1回目を押した形にする歌手
  var rel = { id: null, at: 0, queued: null };
  function paintRelease() {
    var box = document.querySelector('[data-release-box]');
    if (!box) return;
    var on = box.getAttribute('data-release-box') === rel.id;
    box.classList.toggle('armed', on);
    box.querySelector('[data-release]').setAttribute('aria-pressed', on ? 'true' : 'false');
  }
  function armRelease(id) {
    rel.id = id;
    rel.at = ui.notice.now();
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
    if (rel.id !== id) return armRelease(id);
    if (ui.notice.tooSoon(rel.at, e)) return; // 1回目の二度押しでは取り消さない
    var a = ui.findActionWith('releaseBooking', { singerId: id });
    if (!a) return;
    keepScroll();
    rel.id = null;
    var before = view();
    var was = chance();
    var r = ui.act(a);
    if (!r) return;
    var ev = function (type) { return r.events.filter(function (y) { return y.type === type; })[0]; };
    var gone = ev('bookingReleased');
    var broken = ev('sponsorBroken');
    sel.missed = {};
    sel.fresh = freshOf(before, view()); // 行が増えて、ほかの行の札が入れかわることがある
    sel.gone = { row: findBy(before.offer.booked, 'singerId', id).slot, text: '取り消した（違約金 ' + ui.fmt.money(gone.penalty) + '）' };
    sel.broken = broken ? broken.name + 'が撤退（' + ui.fmt.delta(-broken.amount) + '）' : null;
    sel.delta = chance() - was;
    fx.doneAt = ui.notice.now();
    ui.route();
    if (ui.motion.active()) ui.sound.cue('miss');
  }
  // 1回目で出す見込み（booked[].release の値のまま）：違約金と、取り消したあとの予算の残り
  function releaseAsk(x) {
    var cell = function (label, value, cls) {
      return el('span', { class: 'rl-item', 'data-nowrap': true }, [label + ' ', el('strong', { class: cls + (value < 0 ? ' neg' : ''), text: ui.fmt.money(value) })]);
    };
    return el('span', { class: 'rl-ask' }, [cell('違約金', x.penalty, 'rl-penalty'), cell('残り', x.leftAfterBreaks, 'rl-left')]);
  }
  function releaseBox(v, id, x) {
    return el('div', { class: 'rl-sheet', 'data-release-box': id }, [
      el('div', { class: 'rl-box' }, [ui.breakBox(v, x.breaks, x.leftAfterBreaks), releaseAsk(x), el('span', { class: 'rl-note' }, [
        el('span', { 'data-nowrap': true, text: '声がけ料は戻らない。今年はもう頼めない。' }),
        el('span', { 'data-nowrap': true, text: '来年は声がけできず、打診も断られやすい' }),
      ])]),
      el('button', { type: 'button', class: 'rl-btn', 'data-release': id, 'data-confirm': true, 'aria-pressed': 'false', onclick: function (e) { pressRelease(id, e); } }, [
        el('span', { class: 'rl-off', text: '声がけを取り消す（違約金 ' + ui.fmt.money(x.penalty) + '）' }),
        el('span', { class: 'rl-on', text: 'もう一度押すと取り消す' }),
      ]),
    ]);
  }
  // 自己テストと見本が使う：いま確かめている歌手、1回目の時刻、1回目を押した形で描く
  ui.releaseAsk = {
    id: function () { return rel.id; },
    at: function () { return rel.at; },
    open: function (id) {
      rel.queued = id;
      ui.show('offer');
    },
  };

  // ---- くわしく見るシートの「頼み方」 ----
  function feeLabel(v, fee) {
    var o = v.offer;
    return fee === STAGE ? '無理な演出' : findBy(o.fees.concat([o.farewellFee]), 'key', fee).label;
  }
  function delta(d) {
    return (d > 0 ? '+' : d < 0 ? '−' : '±') + Dopa.config.offer.texts.pLabel.replace('{pct}', String(Math.round(Math.abs(d) * 100)));
  }
  function feeButton(v, card, fee, repaint) {
    var t = termsOf(card, fee);
    var on = feeOf(v, card.singerId) === fee;
    return el('button', {
      type: 'button',
      class: 'of-feebtn' + (t.over ? ' over' : ''),
      'data-fee': fee,
      'aria-pressed': on ? 'true' : 'false',
      onclick: function () {
        choose(card.singerId, fee);
        repaint(fee);
      },
    }, [
      el('span', { class: 'of-feebtn-label', 'data-nowrap': true, text: feeLabel(v, fee) }),
      el('strong', { class: 'of-feebtn-amount', 'data-nowrap': true, text: t.stage ? ui.fmt.money(t.stage.fee).replace(/億円$/, '') + '＋' + ui.fmt.money(t.stage.cost) : ui.fmt.money(t.amount) }),
      el('span', { class: 'of-feebtn-p', 'data-nowrap': true, text: t.stage ? '必ず受ける' : replyOf(card, fee) + '%で受ける' }),
    ]);
  }
  // 引退の歌手が受けると大トリを求める（D-082 (2)）：大トリを約束した歌手（displaces）が動き、調整費がかかって機嫌も下がる（H-074 (3)）
  function pushNote(v, card) {
    var d = card.displaces;
    if (!d) return el('p', { class: 'of-push', 'data-push': '0' }, ui.phrases('受ければ、この番組がラストステージになる'));
    var slot = findBy(Dopa.config.booking.slots, 'key', d.slot);
    return el('p', { class: 'of-push', 'data-push': d.singerId }, [
      el('span', { class: 'phrase', text: '受けると大トリに立つ。' }),
      el('span', { class: 'phrase', text: slot.short + 'を約束した' + singerOf(v, d.singerId).name + 'は、' }),
      el('span', { class: 'phrase', text: '動かすと調整費 ' + ui.fmt.money(d.cost) + '、' }),
      el('span', { class: 'phrase', text: '機嫌も下がる' }),
    ]);
  }
  // fee：中身を見せている提示（選んでいなければ相場どおり）
  function termsNode(v, id, fee) {
    var card = findBy(allCards(v), 'singerId', id);
    var show = fee || feeOf(v, id) || STANDARD;
    var t = termsOf(card, show);
    var special = !!card.refusal[v.offer.farewellFee.key];
    var node;
    var repaint = function (f) {
      var next = termsNode(view(), id, f);
      node.parentNode.replaceChild(next, node);
      sheet.dirty = true;
      next.querySelector('[data-fee="' + f + '"]').focus({ preventScroll: true });
    };
    var group = function (label, cls, fees) {
      return el('div', { class: 'of-fees' + cls, role: 'group', 'aria-label': label }, fees.map(function (f) { return feeButton(v, card, f, repaint); }));
    };
    node = el('section', { class: 'of-terms' + (special ? ' special' : ''), 'data-terms': id, 'data-show': show }, [
      el('p', { class: 'of-terms-head', 'data-nowrap': true, text: 'どの条件で頼むかを選ぶ' }),
      group('ギャラの提示', '', v.offer.fees.map(function (f) { return f.key; })),
      special ? group('引退する歌手への特別な頼み方', ' of-fees2', [v.offer.farewellFee.key].concat(card.farewellStage ? [STAGE] : [])) : null,
      t.stage ? el('p', { class: 'of-noback', 'data-noback': '1' }, ui.phrases('必ず受ける。降板しても、演出の代金は戻らない')) : null,
      special ? pushNote(v, card) : null,
      el('div', { class: 'of-after' }, [
        el('p', { class: 'of-after-text' }, [
          el('span', { 'data-nowrap': true }, ['受けたあとの残り ', el('strong', { class: 'of-after-num' + (t.over ? ' neg' : ''), text: ui.fmt.money(t.leftAfter) })]),
          t.over ? el('span', { class: 'of-over', 'data-over': '1', 'data-nowrap': true, text: '予算を超える。あとでケチ進行になる' }) : null,
        ]),
        listenButton(singerOf(v, id)),
      ]),
      t.stage ? null : el('div', { class: 'of-why' }, [
        el('p', { class: 'of-why-head' }, [el('span', { 'data-nowrap': true, text: '断られる確率' }), el('strong', { class: 'of-why-p', 'data-nowrap': true, text: t.pLabel })]),
        el('ul', { class: 'of-reasons' }, t.reasons.map(function (y) {
          return el('li', { class: 'of-reason' }, [el('span', { class: 'of-reason-text', text: y.text }), el('span', { class: 'delta ' + (y.delta > 0 ? 'down' : 'up'), 'data-nowrap': true, text: delta(y.delta) })]);
        })),
      ]),
    ]);
    return node;
  }
  // シートを開いているあいだ：提示を替えたら、閉じたときに札と主ボタンを描き直す（leaving：画面を離れるところなので描かない）
  var sheet = { dirty: false, leaving: false, fee: null };
  ui.singerInfo.footWith(function (v, id) {
    if (!v.offer) return null;
    var b = findBy(v.offer.booked, 'singerId', id);
    if (b) return b.release ? { node: releaseBox(v, id, b.release), onClose: disarmRelease } : null;
    var card = findBy(allCards(v), 'singerId', id);
    if (!card || !isOpen(card) || fx.mode || !askAction(id, STANDARD)) return null;
    sheet.dirty = false;
    var fee = sheet.fee;
    sheet.fee = null;
    return {
      top: termsNode(v, id, fee),
      onClose: function () {
        ui.music.stop();
        if (sheet.dirty && !sheet.leaving) {
          keepScroll();
          ui.show('offer');
        }
      },
    };
  });

  // ---- 試聴（T-404）：歌手の genre と tune の曲（ui.music）。もう一度押すと止める。シートを閉じると止まる ----
  function listening(genre, tune) {
    var p = ui.music.playing();
    return !!p && p.genre === genre && p.tune === tune;
  }
  // ボタンの印をその場で直す（曲が自分で終わったときも onEnd から呼ぶ）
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
        else ui.music.play(s.genre, s.tune, { id: s.id, onEnd: markListen }); // T-615：その歌手の曲（本番と同じ）
        markListen();
      },
    });
  }

  function render(root) {
    if (fx.mode) {
      renderSpin(root);
      ui.fitNames(root);
      return;
    }
    var v = view();
    sync(v);
    var ask = rel.queued;
    rel.queued = null;
    rel.id = null;
    renderList(root, v);
    ui.fitNames(root);
    ui.singerInfo.flush(); // 見本：シートを開いた形（ui.singerInfo.queue）
    if (ask) {
      ui.singerInfo.open(ask);
      armRelease(ask);
    }
  }

  // 自己テストが使う
  ui.offerRun = {
    // 返事を見せている途中：{ mode, i, list, at } | null
    state: function () { return fx.mode ? { mode: fx.mode, i: fx.i, list: fx.list, at: fx.at } : null; },
    // 決まった形で止める（見本 spinning と同じ静止画）：list の i 番目までの返事が出たところ。was は押す前に出ていた { chance, left }
    freeze: function (before, list, i, was) {
      resetFx();
      spinOf(before, list, 'frozen');
      fx.i = i;
      fx.chance = was.chance;
      fx.left = was.left;
      ui.show('offer');
    },
    shown: function () { return { chance: chance(), left: leftOf(view()) }; },
    skip: skip,
    doneAt: function () { return fx.doneAt; },
    // いまの選び：[{ row, id, fee, same }]
    picks: function () { return current(view()).map(function (x) { return { row: x.row, id: x.id, fee: x.fee, same: x.same }; }); },
    chance: chance,
    delta: function () { return sel.delta; },
    choose: choose,
    missed: function () { return sel.missed; },
    seekMissed: seekMissed,
    // いまの選びと途中の形を写しておき、戻す（restoring）
    save: function () {
      var a = JSON.stringify(sel);
      var b = fx.mode ? [fx.before, fx.list, fx.i, { chance: fx.chance, left: fx.left }] : null;
      var shown = document.querySelector('[data-terms]');
      var s = shown ? shown.getAttribute('data-show') : null;
      return function () {
        sel = JSON.parse(a);
        resetFx();
        fx.doneAt = null;
        sheet.fee = s;
        if (b) ui.offerRun.freeze.apply(null, b);
      };
    },
  };

  // ---- 見本（決まったシードと決まった操作。UC5） ----

  // seed から順に、year 年目の打診の始めに着いた state で ok(view) が真になる最初のもの。pickAct は途中の決まった操作（ui.drive の pick）
  function seek(seed, year, ok, pickAct) {
    for (var s = seed; s < seed + PRESET_TRIES; s++) {
      ui.newGame(s);
      if (!ui.drive(ui.at('offer', year), pickAct)) continue;
      ui.app.events = [];
      sync(view());
      if (ok(view())) return true;
    }
    return false;
  }
  // まだ届いていない世代の数
  function weakCount(v) {
    return v.offer.eye.gens.filter(function (g) { return g.state !== 'ok'; }).length;
  }
  // どの行にも★の札があり、選ばれているのも★の札
  function starsPicked(v) {
    return v.offer.rows.every(function (r) {
      var c = findBy(r.cards, 'singerId', r.recommended);
      return !!c && c.reason.star;
    });
  }
  // 頼める札（行・札の並び）
  function openCards(v) {
    return v.offer.canProceed ? [] : allCards(v).filter(isOpen);
  }
  function offerFirst(id, fee) {
    var a = askAction(id, fee || STANDARD);
    if (a) ui.act(a);
    ui.app.events = [];
    return !!a;
  }
  // いちばん文字が多い歌手（仲よし・不仲の数 → 紹介と持ち味の一文の字数。同じなら並びの先）
  function wordiest(v, ids) {
    var best = null;
    ids.forEach(function (id) {
      var s = singerOf(v, id);
      var score = (s.relations || []).length * 1000 + String(s.blurb || '').length + (s.trait ? String(s.trait.text).length : 0);
      if (!best || score > best.score) best = { score: score, id: id };
    });
    return best ? best.id : null;
  }
  // 1年目の打診の始めで、2行で1人ずつ（おすすめのままでなく）選んで頼むと、先に頼む人の返事のあとで、もう1人が札から外れる組（[先に頼む歌手, 外れる歌手]）。
  // state は頼む前のまま
  function seekMissed(seed) {
    var hit = null;
    seek(seed, 1, function (v) {
      var rows = v.offer.rows;
      if (rows.length < 2) return false;
      [[0, 1], [1, 0]].some(function (k) {
        return rows[k[0]].cards.some(function (a) {
          var next = Dopa.engine.actions(Dopa.engine.apply(ui.app.state, askAction(a.singerId, STANDARD)).state);
          return rows[k[1]].cards.some(function (b) {
            if (next.some(function (x) { return x.type === 'offer' && x.singerId === b.singerId; })) return false;
            if (a.singerId === rows[k[0]].recommended && b.singerId === rows[k[1]].recommended) return false;
            if (inOrder([{ id: b.singerId, fee: STANDARD }, { id: a.singerId, fee: STANDARD }])[0].id !== a.singerId) return false;
            hit = [a.singerId, b.singerId];
            return true;
          });
        });
      });
      return !!hit;
    });
    return hit;
  }
  // 引退を宣言した歌手の札がある打診の始め（2〜FAREWELL_YEARS 年目）を探し、その札を返す（ok(card) で絞る。なければ null）
  function farewellAt(seed, ok) {
    for (var s = seed; s < seed + PRESET_TRIES; s++) {
      ui.newGame(s);
      for (var y = 2; y <= FAREWELL_YEARS; y++) {
        if (!ui.drive(ui.at('offer', y))) break;
        var hit = allCards(view()).filter(function (c) { return !!c.farewellStage && (!ok || ok(c)); })[0];
        if (!hit) continue;
        ui.app.events = [];
        return hit;
      }
    }
    return null;
  }
  // 取り消せる声がけのうち、いちばん後ろの枠の歌手
  function lastBooked(v) {
    var list = v.offer.booked.filter(function (b) { return !!b.release; });
    return list.length ? list[list.length - 1].singerId : null;
  }
  // 出演の要求のある会社と契約し、出演交渉では要求に当てはまらない札から選ぶ（10月に約束が残るように。見本 demand）
  function skipDemands(state, acts) {
    return ui.signWith(function (o) { return o.binds.some(function (b) { return b.key === 'castCount'; }); })(state, acts) || ui.dodgePick(state, acts);
  }

  ui.defineScreen('offer', {
    render: render,
    // 画面を離れるとき：リールのタイマーと鳴っている音（試聴も）を止める。返事が出た直後の描き直し（fx.keep）では音を止めない
    leave: function () {
      if (fx.timer) clearTimeout(fx.timer);
      fx.timer = null;
      ui.reel.cancel();
      ui.notice.cancel(); // そろったあとの待ちを止める（proceed は出さない）
      sheet.leaving = true;
      ui.singerInfo.close();
      sheet.leaving = false;
      disarmRelease();
      if (!fx.keep) ui.sound.stopAll();
      document.getElementById('app').removeAttribute('data-stage');
    },
    // （なし）＝1年目の10月を開いた直後（まだ届いていない世代が1つあり、★の人が選ばれている）。シードを渡されたときは、そのシードのまま
    open: function (seed) {
      if (ui.startSeed === null && seek(seed, 1, function (v) { return weakCount(v) === 1 && starsPicked(v); })) return;
      ui.openAt('offer', 1)(seed);
    },
    presets: {
      // 足りない世代が2つで、★の札が選ばれている。おすすめのままの年はほとんど全世代に届くので、出演交渉では上の世代に強い歌手ばかりを選ぶ。約束は守れる年
      gens: function (seed) {
        return seek(seed, 1, function (v) { return weakCount(v) === 2 && starsPicked(v) && v.offer.demands.every(function (d) { return d.ok; }); }, ui.oldPick);
      },
      // もう全世代に届いている：視点は「あとは数字で」、★は行ごとの数字がいちばんの人（D-095 (1)）。約束も残っていない
      reached: function (seed) {
        return seek(seed, 1, function (v) { return !weakCount(v) && !v.offer.eye.text && starsPicked(v); });
      },
      // お金が少なく、★の人だと残りを超えるので、「残りで払える」人が選ばれている行がある（D-098 (2)）
      afford: function (seed) {
        return seek(seed, 1, function (v) { return v.offer.rows.some(function (r) { return findBy(r.cards, 'singerId', r.recommended).reason.key === 'afford'; }); }, ui.spendPick);
      },
      // ★でない札に替えて、見込みの差が出ている
      picked: function (seed) {
        return seek(seed, 1, function (v) {
          return weakCount(v) > 0 && v.offer.rows.some(function (r) {
            return r.cards.some(function (c) {
              if (c.singerId === r.recommended || c.reason.star) return false;
              sel.picks = {};
              choose(c.singerId, STANDARD);
              return !!sel.delta && !subNode(view(), current(view()));
            });
          });
        });
      },
      // くわしく見るシートを開いた：断られる理由がいちばん多い歌手（相場どおりで1人ずつ頼んでいき、理由の数がいちばん多くなった最初の state）に、
      // 理由がいちばん多い提示を選んだところ
      sheet: ui.presetAt('offer', 1, function () {
        var best = null;
        for (;;) {
          var v = view();
          var open = openCards(v);
          open.forEach(function (c) {
            v.offer.fees.forEach(function (f) {
              var n = c.refusal[f.key].reasons.length;
              if (!best || n > best.n) best = { n: n, state: ui.app.state, id: c.singerId, fee: f.key };
            });
          });
          if (!open.length || !offerFirst(open[0].singerId)) break;
        }
        if (!best) return false;
        ui.app.state = best.state;
        sync(view());
        choose(best.id, best.fee);
        ui.singerInfo.queue(best.id);
        return true;
      }),
      // 返事のリールが回っている途中：2行に頼み、1人目の返事が出て、2人目が回っている静止画
      spinning: ui.presetAt('offer', 1, function () {
        sync(view());
        var was = { chance: chance(), left: leftOf(view()) };
        var asked = askAll(current(view()));
        resetFx();
        spinOf(asked.before, asked.shown, 'frozen');
        fx.i = 1;
        fx.chance = was.chance;
        fx.left = was.left;
        return asked.shown.length > 1;
      }),
      // 予算を超える提示の注意：上乗せで頼んでいって、頼める札に over の提示が出た最初の state で、その歌手を選んでシートを開いた
      over: function (seed) {
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(ui.at('offer', 1), ui.spendPick)) continue;
          for (;;) {
            var v = view();
            var open = openCards(v);
            var hit = open.filter(function (c) { return c.refusal.high.over; })[0];
            if (hit) {
              ui.app.events = [];
              sync(v);
              choose(hit.singerId, hit.refusal.standard.over ? STANDARD : 'high');
              ui.singerInfo.queue(hit.singerId);
              return true;
            }
            if (!open.length || !ui.act(askAction(open[0].singerId, 'high'))) break;
          }
        }
        return false;
      },
      // くわしく見るシート：選ばれている歌手のうち、いちばん文字が多い歌手
      info: ui.presetAt('offer', 1, function () {
        var v = view();
        sync(v);
        ui.singerInfo.queue(wordiest(v, current(v).map(function (x) { return x.id; })));
        return true;
      }),
      // 声がけの取り消し：1回目を押した形。割り込ませたい今年の話題の歌手の札がある年の、いちばん後ろの枠の歌手
      release: function (seed) {
        return seek(seed, 1, function (v) {
          rel.queued = lastBooked(v);
          return !!rel.queued && allCards(v).some(function (c) { return c.boost !== null; });
        });
      },
      // 指名の歌手の取り消し（降りる会社の箱も出る。シートの字がいちばん多い）
      breaks: function (seed) {
        return seek(seed, 1, function (v) {
          var b = v.offer.booked.filter(function (x) { return x.release && x.release.breaks.length; })[0];
          rel.queued = b ? b.singerId : null;
          return !!b;
        }, ui.signWith(function (o) { return !!o.nominee; }));
      },
      // 引退を宣言した歌手の札がある（2〜3年目）
      retire: function (seed) {
        return !!farewellAt(seed);
      },
      // その歌手のシートで「無理な演出」を選んだところ（特別な上乗せ・戻らないこと・動かす約束の歌手）
      farewell: function (seed) {
        var c = farewellAt(seed, function (x) { return !!x.displaces; });
        if (!c) return false;
        sync(view());
        choose(c.singerId, STAGE);
        ui.singerInfo.queue(c.singerId);
        return true;
      },
      // 去年約束を破られた歌手のシート：1年目の打診でいちばん後ろの枠の声がけを取り消し、2年目の打診でその歌手の札がある最初のシード
      grudge: function (seed) {
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(ui.at('offer', 1))) continue;
          var id = lastBooked(view());
          if (!id) continue;
          ui.act(ui.findActionWith('releaseBooking', { singerId: id }));
          if (!ui.drive(ui.at('offer', 2)) || !askAction(id, STANDARD)) continue;
          ui.app.events = [];
          sync(view());
          choose(id, STANDARD);
          ui.singerInfo.queue(id);
          return true;
        }
        return false;
      },
      // 選んだ2組に頼んだあと：1組が断られた札のまま残り、次のおすすめが選ばれている（もう1組は決まり、選ばなかった札がうすく残る。
      // その札が2枚とも、断られた行の次の候補に回った年は飛ばす）
      declined: function (seed) {
        return seek(seed, 1, function (v) {
          askAll(current(v));
          ui.app.events = [];
          var rows = view().offer.rows;
          var row = rows.filter(function (r) { return !r.filledBy; })[0];
          return rows.length === 2 && !!row && row.cards.some(function (c) { return c.state === 'declined'; }) && allCards(view()).some(function (c) { return c.state === 'passed'; }) && !Object.keys(sel.missed).length;
        });
      },
      // 保留の札（もう一度頼める）が残っている
      held: function (seed) {
        return seek(seed, 1, function (v) {
          askAll(current(v));
          ui.app.events = [];
          return allCards(view()).some(function (c) { return c.state === 'held'; });
        });
      },
      // 行の頼める歌手がいなくなって、次の候補に入れかわったところ（先頭の行に、断られやすい低いギャラで1人ずつ頼んでいく）
      fresh: function (seed) {
        return seek(seed, 1, function (v) {
          var key = v.offer.rows[0].key;
          for (;;) {
            var before = view();
            var row = findBy(before.offer.rows, 'key', key);
            var c = row.filledBy ? null : row.cards.filter(isOpen)[0];
            if (!c || !offerFirst(c.singerId, 'low')) return false;
            if (!(freshOf(before, view())[key] > 1)) continue;
            sel.fresh = freshOf(before, view());
            return true;
          }
        });
      },
      // 2組選んで頼み、先に頼んだ人の返事のあとで、もう1人が候補から外れた（まだ頼んでいないという知らせ）
      missed: function (seed) {
        var ids = seekMissed(seed);
        if (!ids) return false;
        ids.forEach(function (id) { choose(id, STANDARD); });
        askAll(current(view()));
        sel.delta = null;
        return Object.keys(sel.missed).length === 1;
      },
      // 10月に果たす約束（出演の要求）が残っている
      demand: function (seed) {
        return seek(seed, 1, function (v) {
          return v.offer.demands.length > 0 && v.offer.demands.every(function (d) { return d.ok && d.count < d.value; }) && allCards(v).some(function (c) { return c.reason.key === 'needed'; });
        }, skipDemands);
      },
      // 5月・8月・9月の枠を全部空けた年（8行。行の箱を縦に送る）
      many: function (seed) {
        return seek(seed, 1, function (v) { return !v.offer.booked.length; }, function (state, acts) {
          if (state.phase !== 'booking') return null;
          var on = state.booking.stage === 'pick' && Dopa.engine.view(state).booking.rows.reduce(function (a, r) { return a.concat(r.cards); }, []).filter(function (c) { return c.picked; })[0];
          return acts.filter(function (a) { return on ? a.type === 'toggleCandidate' && a.singerId === on.singerId : a.type === 'proceed'; })[0];
        });
      },
      // そろった：おまかせのまま頼んで、7世代とも届いた（知らせだけの画面。自分で先へ進む前の静止画）
      full: function (seed) {
        return seek(seed, 1, function () {
          ui.act(ui.findAction('autoOffer'));
          ui.app.events = [];
          return view().offer.canProceed && !weakCount(view());
        });
      },
    },
  });
})();
