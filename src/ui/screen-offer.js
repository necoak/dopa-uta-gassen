// 画面 offer（歌手の打診。T-719。企画書16.8「秋」・3節・16.3〜16.5、docs/api.md 12.9。D-081・D-086・D-087）。
// view.offer を描き、actions() が出した操作（offer・offerFarewellStage・autoOffer・releaseBooking・proceed）をそのまま出すだけ（UC2）。
// 札・行・見出しの部品と見た目は春の出演交渉と同じ（src/ui/cards.js・cards.css・booking.css）。秋だけの見た目は src/styles/offer.css。
//
// 画面の作り（歌手の一覧はない。目印は .offer の data-mode＝list・spin）
// - 上に、声がけ済みの歌手の顔が1段（.of-bkc。button[data-booked="<枠>"][data-info]。押すとシート。取り消しはそのシートの中だけ）
// - 空いた枠ごとに1行（[data-row]）、札は3枚まで（[data-singer][data-state]）。押すと選ぶ／外す。1行に1人（sel.picks）
// - 主ボタン：選んでいれば「選んだ○組に頼む」、選んでいなければ「おまかせで残りを埋める」（[data-auto] も付く。選んでいるときは横に小さく残す）、
//   そろったら「決めて先へ」（知らせだけの画面＝ui.notice）
// - 「くわしく」のシート（src/ui/singer.js）の先頭に頼み方（.of-terms）：提示を押すと、その提示で選んだことになる。閉じて主ボタンで頼む
//
// 頼む：主ボタンを押した瞬間に、選んだ歌手の分の操作を行の並びで全部出し（返事はそこで決まる）、返事のリールは押す前の view（fx.before）の札の場所で
// 1人ずつ見せるだけ（乱数を引かない）。前の返事で札から外れて頼めなくなった歌手だけ飛ばし、返事のあとに名前で知らせる（sel.missed・.of-missed）。
// 無理な演出は必ず受けるので回さない。知らせ（取り消しも）は、最後に押した歌手の1行の場所に同じ高さで出すので、札は動かない。
// おまかせはリールを1回（空いた行ごとに1本ずつ）。途中で押すと残りの返事が全部出る。どちらも、終わったら新しい view に描き直す。
// 札の場所：前に描いたときの列を覚え（sel.cols）、残った札は動かさない（決まった行で札が減っても同じ列。新しい札は空いた列へ）
//
// 取り消し（T-710・T-714。D-081 (2)）：声がけ済みの歌手のシートの「閉じる」の上。2回押し（[data-confirm]）。1回目（ui.releaseAsk）は、違約金・残り・
// 戻らないこと全部と、降りる会社の箱を出すだけ。確かめのあいだは知らせだけの画面の待ちを止める（ui.notice.pause）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  // ---- 画面だけの数・印（UC6。ゲームの数ではない） ----
  var PRESET_TRIES = 200; // 見本を探すシードの数
  var FAREWELL_YEARS = 3; // 引退を宣言した歌手の見本を探す年
  var TAGS_MAX = 2; // 札の印とひと言の数（企画書16.8）
  var STANDARD = 'standard'; // 札を押して選んだときの提示（相場どおり）
  var MISSED_NAMES = 2; // 候補から外れた歌手の知らせに出す名前の数（3組目からは「ほか○組」）
  var STAGE = 'stage'; // 「無理な演出」を選んでいる印（提示のキーではない）
  var FX = 'reel:offer'; // 返事のリールの演出の名前（ui.motion.log の name・画面の根の data-fx）
  var FREEZE = 1; // 見本 spinning の、回っている途中で止めた字（config.offer.answers の番号）
  var ANSWER_CUE = { accept: 'win', hold: 'stop', decline: 'miss' };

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
  function answerLabel(key) {
    return findBy(Dopa.config.offer.answers, 'key', key).label;
  }
  function glyphs() {
    return Dopa.config.offer.answers.map(function (a) { return a.label; });
  }
  function round(x) {
    return Dopa.money.round(x);
  }

  // ---- 画面の中だけの選択（ルールではない） ----
  // picks：{ 歌手: 提示のキー }、at：{ 歌手: 選んだときの行 }、last：最後に押した歌手（くわしくの相手）、cols：{ 行: { 歌手: 列 } }、fresh：札が入れかわった行 { 行: [歌手] }、
  // scroll：行の箱の送り位置、just：直前に押した札、missed：選んで頼んだのに、前の返事で札から外れて頼めなかった歌手（次に頼む・取り消すまで）、
  // read：知らせ（missed・取り消し）のあとに札を選んだ（高さ640以上では、知らせを最後に押した歌手の1行に戻す）
  var sel = {};
  function resetSel() {
    sel = { key: null, picks: {}, at: {}, last: null, cols: {}, fresh: {}, scroll: 0, just: null, missed: [], read: false };
  }
  // 返事を見せている途中：mode null／'spin'／'frozen'（見本の静止画）。before は押す前の view、list は offered（出した順）、i はいま回している番号
  var fx = {};
  function resetFx() {
    if (fx.timer) clearTimeout(fx.timer);
    fx = { mode: null, before: null, list: null, auto: false, i: 0, at: 0, timer: null, keep: false, doneAt: fx.doneAt || null, just: [] };
  }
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
    if (sel.key !== key) {
      resetSel();
      sel.key = key;
    }
    // 頼めなくなった歌手・札が入れかわって消えた歌手（ほかの行へ移った歌手も）の選びは捨てる
    Object.keys(sel.picks).forEach(function (id) {
      var row = rowOf(v, id);
      if (!row || row.key !== sel.at[id] || !askAction(id, sel.picks[id])) delete sel.picks[id];
    });
  }
  function askAction(id, fee) {
    return fee === STAGE ? ui.findActionWith('offerFarewellStage', { singerId: id }) : ui.findActionWith('offer', { singerId: id, fee: fee });
  }
  // その提示で頼んだときの { amount（払う額の合計）, pLabel, leftAfter, over, reasons, stage }（どれも view の値）
  function termsOf(card, fee) {
    var x = card.farewellStage;
    if (fee !== STAGE) return card.refusal[fee];
    return { amount: round(x.fee + x.cost), pLabel: Dopa.config.offer.texts.pLabel.replace('{pct}', '0'), leftAfter: x.leftAfter, over: x.over, reasons: [], stage: x };
  }
  function feeLabel(v, fee) {
    var o = v.offer;
    return fee === STAGE ? '無理な演出' : findBy(o.fees.concat([o.farewellFee]), 'key', fee).label;
  }
  function pick(v, id, fee) {
    var row = rowOf(v, id);
    row.cards.forEach(function (c) { delete sel.picks[c.singerId]; });
    if (fee) sel.picks[id] = fee;
    sel.at[id] = row.key;
    sel.last = id;
    sel.read = true;
  }
  // 選んだ歌手（行の並び）：[{ id, fee, card }]
  function picked(v) {
    var out = [];
    allCards(v).forEach(function (c) { if (sel.picks[c.singerId]) out.push({ id: c.singerId, fee: sel.picks[c.singerId], card: c }); });
    return out;
  }
  function keepScroll() {
    var box = document.querySelector('.offer .bk-rows');
    if (box) sel.scroll = box.scrollTop;
  }
  function toggle(id, e) {
    var v = view();
    keepScroll();
    pick(v, id, sel.picks[id] ? null : STANDARD);
    if (ui.motion.active()) ui.sound.cue('stop');
    sel.just = ui.motion.active() && !ui.motion.reduced() ? id : null;
    ui.show('offer');
    sel.just = null;
    if (e && !(e.detail > 0)) {
      var b = document.querySelector('.offer [data-singer="' + id + '"]');
      if (b) b.focus({ preventScroll: true });
    }
  }

  // ---- 札 ----
  // 印とひと言（合わせて2つまで）：保留・今年で引退・今年の話題・指名・約束 → ひと言。相場どおりでない提示を選んでいれば、その名前を先頭に
  function tagsOf(v, card, s, fee) {
    var out = [];
    var mark = function (key, label, wide) { out.push({ mark: true, key: key, label: label, wide: !!wide }); };
    if (fee && fee !== STANDARD) mark('fee', feeLabel(v, fee), true);
    if (card.state === 'held') mark('held', 'もう一度頼める', true);
    if (s.retiring) mark('retiring', s.lastStage ? 'ラストステージ' : '今年で引退', true);
    if (card.boost !== null) mark('boost', '今年の話題 +' + card.boost, true);
    if (card.state !== 'cast') {
      if (s.nominatedBy) mark('nominee', '指名');
      if (card.demandedBy.length) mark('demand', '約束');
      card.labels.forEach(function (x) { out.push({ mark: false, key: x.key, label: x.label }); });
    }
    return out.slice(0, TAGS_MAX);
  }
  function cardNode(v, card, col, still) {
    var s = singerOf(v, card.singerId);
    var fee = sel.picks[s.id] || null;
    var can = isOpen(card) && !!askAction(s.id, STANDARD);
    var r = isOpen(card) ? termsOf(card, fee || STANDARD) : null;
    var node = ui.singerCard(s, {
      cap: r ? '断られる' : null,
      big: r ? r.pLabel : card.state === 'cast' ? '決定' : card.state === 'declined' ? '断られた' : '',
      sub: r ? ui.fmt.money(r.amount) : null,
      tags: card.state === 'declined' ? [] : tagsOf(v, card, s, fee),
      pressed: !!fee,
      disabled: still || !can,
      onclick: still || !can ? null : function (e) { toggle(s.id, e); },
      attrs: { 'data-state': card.state, style: 'grid-area:1/' + col, 'data-fee': fee },
    });
    if (sel.just === s.id || fx.just.indexOf(s.id) >= 0) node.classList.add('just');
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
    return row.cards.slice().sort(function (a, b) { return at[a.singerId] - at[b.singerId]; }).map(function (c) { return { card: c, col: at[c.singerId] }; });
  }
  // 行の見出しの補足は、春の行の短い言葉（枠が1つの行だけ）
  function noteOf(key) {
    var r = Dopa.config.booking.rows.filter(function (x) { return x.slots.length === 1 && x.slots[0] === key; })[0];
    return r ? r.note : null;
  }
  function rowNode(v, row, still) {
    var fresh = sel.fresh[row.key];
    var node = ui.cardRow({
      key: row.key,
      label: row.label,
      badge: row.demand ? el('span', { class: 'bd-kind of-demand', 'data-demand-row': row.key, 'data-nowrap': true, text: '約束' }) : null,
      note: fresh ? null : noteOf(row.key),
      right: fresh && !row.filledBy ? (fresh.length < row.cards.length ? fresh.length + '枚入れかわった' : '次の候補に入れかわった') : null,
      cls: row.filledBy ? 'filled' : fresh ? 'fresh' : '',
    }, columns(row).map(function (x) {
      var n = cardNode(v, x.card, x.col, still);
      if (fresh && fresh.indexOf(x.card.singerId) >= 0) n.classList.add('new');
      return n;
    }));
    if (row.filledBy) node.setAttribute('data-filled', row.filledBy);
    return node;
  }

  // ---- 声がけ済みの顔（1段。名前は読み上げの字とシート） ----
  function bookedFace(v, b) {
    var s = singerOf(v, b.singerId);
    var slot = findBy(Dopa.config.booking.slots, 'key', b.slot);
    var fate = ui.fateChip(s);
    return el('div', { class: 'of-bkc' + (s.surged ? ' hot' : ''), 'data-face-only': s.id }, [
      el('button', {
        type: 'button',
        class: 'sg-info of-bk-btn',
        'data-info': s.id,
        'data-booked': b.slot,
        'aria-label': s.name + '（' + slot.label + (s.nominatedBy ? '・指名' : '') + (s.surged ? '・今年の話題' : '') + (fate ? '・' + fate.textContent : '') + '）をくわしく見る',
        // 押したことを画面の根に届けない（そろったあとの知らせだけの画面で、戻ってしまわないように）
        onclick: function (e) {
          if (e && e.stopPropagation) e.stopPropagation();
          ui.singerInfo.open(s.id);
        },
      }, [
        ui.singerFace(s, { size: 'm' }),
        el('span', { class: 'sg-booked', 'data-nowrap': true, text: slot.short }),
        s.surged ? el('span', { class: 'of-bkc-hot', 'data-surged': s.id, 'aria-hidden': 'true', text: '話' }) : null,
        fate ? el('span', { class: 'of-bkc-fate f-' + fate.getAttribute('data-fate'), 'data-fate': fate.getAttribute('data-fate'), 'aria-hidden': 'true', text: ui.fateOf(s) === 'rumor' ? '？' : '引' }) : null,
      ]),
    ]);
  }

  // ---- 見出し・そろった数・取り消しの知らせ ----
  function head(v) {
    return ui.cardHead(v, '歌手の打診', v.budget.left, ui.cardSub(v, ui.demandLine(v.offer.demands, '発表で会社が降りる')));
  }
  function countNode(v, count) {
    return el('p', { class: 'of-count', 'data-nowrap': true }, ['そろった ', el('strong', { class: 'of-count-num', text: count + '／' + v.offer.need + '組' })]);
  }
  // 知らせの箱（次の操作まで）：頼んだのに候補から外れた歌手か、取り消した直後（イベント bookingReleased・sponsorBroken の値）
  function noteNode(v) {
    var node = sel.missed.length ? missedNote(v) : eventNote(v);
    if (node && sel.read) node.classList.add('read');
    return node;
  }
  function missedNote(v) {
    var names = sel.missed.slice(0, MISSED_NAMES).map(function (id) { return singerOf(v, id).name; }).join('・');
    var rest = sel.missed.length - MISSED_NAMES;
    return el('div', { class: 'of-note of-missed', role: 'status', 'data-missed': sel.missed.join(',') }, [
      el('strong', { class: 'fitn' }, [el('span', { class: 'fitn-in', 'data-nowrap': true, text: names + (rest > 0 ? ' ほか' + rest + '組' : '') + 'は' })]),
      el('strong', { 'data-nowrap': true, text: '候補から外れた。まだ頼んでいない' }),
    ]);
  }
  function eventNote(v) {
    var ev = function (type) { return (ui.app.events || []).filter(function (e) { return e.type === type; })[0]; };
    var gone = ev('bookingReleased');
    var broken = ev('sponsorBroken');
    if (!gone) return null;
    return el('div', { class: 'of-note', role: 'status' }, [
      el('span', { class: 'of-gone', 'data-nowrap': true, text: singerOf(v, gone.singerId).name + 'を取り消した（違約金 ' + ui.fmt.money(gone.penalty) + '）' }),
      broken ? el('span', { class: 'br-done', 'data-broken': broken.sponsorId, 'data-nowrap': true }, [broken.name + 'が撤退（', el('strong', { text: ui.fmt.delta(-broken.amount) }), '）']) : null,
    ]);
  }
  function screenOf(v, mode, count, still, foot) {
    var o = v.offer;
    var hint = !still && o.booked.length;
    return el('div', { class: 'screen booking offer fit' + (o.rows.length < 3 ? ' few' : '') + (o.canProceed ? ' full' : ''), 'data-mode': mode }, [
      head(v),
      // 問われなくなった指名（休みなどで約束がなくなった）だけは、ここで知らせる
      v.policy.binds.some(function (b) { return b.key === 'nominate' && b.off; }) ? ui.bindBar(v, 'offer', { offOnly: true }) : null,
      el('div', { class: 'of-status' }, [countNode(v, count), hint ? el('span', { class: 'of-hint', 'data-nowrap': true, text: '声がけ済み。押すと取り消しも' }) : null]),
      o.booked.length ? el('div', { class: 'of-bks', role: 'group', 'aria-label': '声がけ済みの歌手' }, o.booked.map(function (b) { return bookedFace(v, b); })) : null,
      el('div', { class: 'bk-rows scroll' }, o.rows.map(function (r) { return rowNode(v, r, still); })),
      foot,
    ]);
  }

  // ---- 選ぶ場面・そろったところ ----
  function infoText(v, card, s) {
    var texts = Dopa.config.offer.texts;
    var grudge = card.refusal[STANDARD].reasons.some(function (x) { return x.text === texts.grudge; });
    return s.retiring ? '最後の舞台は未定。くわしくに特別な頼み方がある' : grudge ? texts.grudge : card.labels[0].text;
  }
  function autoButton(auto) {
    return el('button', { type: 'button', class: 'ghost of-auto', 'data-auto': '1', 'aria-label': 'おまかせで残りを埋める', onclick: function () { send(null); } }, [el('span', { 'data-nowrap': true, text: 'おまかせ' })]);
  }
  function foot(v) {
    var o = v.offer;
    if (o.canProceed) return ui.notice.foot(ui.primaryRow('決めて先へ', ui.findAction('proceed')));
    var list = picked(v);
    var sum = round(list.reduce(function (a, x) { return a + termsOf(x.card, x.fee).amount; }, 0));
    var over = list.length === 1 ? termsOf(list[0].card, list[0].fee).over : round(v.budget.left - sum) < 0;
    var auto = ui.findAction('autoOffer');
    var row = ui.primaryRow(list.length ? '選んだ' + list.length + '組に頼む' : 'おまかせで残りを埋める', auto, {
      'data-auto': list.length ? null : '1',
      onclick: function () { send(list.length ? list : null); },
    });
    row.querySelector('button').appendChild(el('small', { class: 'bk-go-sub' + (over ? ' warn' : ''), 'data-over': over ? '1' : null, 'data-nowrap': true, text: !list.length ? '候補の中からまとめて頼む' : (over ? '' : 'ギャラ ') + ui.fmt.money(sum) + (over ? '・ケチ進行へ' : '') }));
    row.classList.add('row', 'bk-foot');
    if (list.length && auto) row.insertBefore(autoButton(), row.firstChild);
    row.insertBefore(ui.cardMore(lastCard(v).singerId), row.firstChild);
    return row;
  }
  // くわしくの相手：最後に押した歌手 → 選んでいる歌手 → 先頭の頼める札
  function lastCard(v) {
    var open = allCards(v).filter(isOpen);
    return findBy(open, 'singerId', sel.last) || (picked(v)[0] || {}).card || open[0];
  }
  function infoNode(v) {
    var c = lastCard(v);
    var s = singerOf(v, c.singerId);
    return ui.cardInfo(s, termsOf(c, sel.picks[s.id] || STANDARD).amount, infoText(v, c, s));
  }
  function renderList(root, v) {
    var o = v.offer;
    var row = foot(v);
    var scr = screenOf(v, 'list', o.count, false, row);
    var note = noteNode(v);
    if (note) scr.insertBefore(note, row);
    if (!o.canProceed) scr.insertBefore(infoNode(v), row);
    row.classList.add('bk-foot');
    root.appendChild(scr);
    scr.querySelector('.bk-rows').scrollTop = sel.scroll;
    ui.notice.arm(scr); // そろったあとは知らせだけの画面（T-620）。待ちはここから
    // 返事が出た直後・取り消した直後のタップ（二度押しの続き）が、描き直した画面の同じ場所のボタンに当たらないように、ここで止める
    scr.addEventListener('click', function (e) {
      if (fx.doneAt !== null && ui.notice.tooSoon(fx.doneAt, e)) e.stopPropagation();
    }, true);
  }

  // ---- 頼む ----
  // list（選んだ歌手 [{ id, fee }]。null ならおまかせ）の分の操作を全部出し、画面の中の選びを替える。返すのは { before（押す前の view）, asked（offered） }
  function askAll(list) {
    var before = view();
    var out = [];
    var missed = [];
    (list || [null]).forEach(function (x) {
      if (!ui.app.state || ui.app.state.phase !== 'offer') return;
      var a = x ? askAction(x.id, x.fee) : ui.findAction('autoOffer');
      if (x && !a) missed.push(x.id); // 前の返事で札から外れた歌手は飛ばす（返事のあとに名前で知らせる）
      var r = a ? ui.act(a) : null;
      if (r) out = out.concat(r.events);
    });
    if (!ui.app.state) return null; // 壊れたプレイを捨てた（ui.abandon）
    ui.app.events = out;
    sel.picks = {};
    sel.fresh = freshOf(before, view());
    sel.missed = missed;
    sel.read = false;
    return { before: before, asked: out.filter(function (e) { return e.type === 'offered'; }) };
  }
  function send(list) {
    keepScroll();
    var r = askAll(list);
    if (!r) return;
    resetFx();
    if (!r.asked.length || !ui.motion.active()) return ui.route();
    fx.mode = 'spin';
    fx.before = r.before;
    fx.list = r.asked;
    fx.auto = !list;
    fx.at = ui.notice.now();
    ui.show('offer');
  }
  // 札が入れかわった行と、新しい札（押す前の行にいなかった歌手）
  function freshOf(a, b) {
    var out = {};
    b.offer.rows.forEach(function (r) {
      var old = findBy(a.offer.rows, 'key', r.key);
      if (r.filledBy || !old) return;
      var ids = r.cards.map(function (c) { return c.singerId; }).filter(function (id) { return !findBy(old.cards, 'singerId', id); });
      if (ids.length) out[r.key] = ids;
    });
    return out;
  }
  // 返事が出た直後の形で描き直す
  function reveal(skipped) {
    var list = fx.list;
    var fresh = sel.fresh;
    resetFx();
    fx.doneAt = ui.notice.now();
    fx.just = ui.motion.active() && !ui.motion.reduced() ? list.map(function (e) { return e.singerId; }) : [];
    fx.keep = true;
    ui.show('offer');
    fx.keep = false;
    fx.just = [];
    if (skipped && ui.motion.active()) ui.sound.cue(ANSWER_CUE[list.some(function (e) { return e.answer === 'accept'; }) ? 'accept' : 'decline']);
    // 送る画面（行が多い年）では、入れかわった行が見えるように
    var k = Object.keys(fresh)[0];
    var box = document.querySelector('.offer .bk-rows');
    if (k && box) see(box.querySelector('[data-row="' + k + '"]'));
  }
  // 行の箱の中だけを送って node を見せる
  function see(node) {
    var box = node && node.closest('.bk-rows');
    if (!box) return;
    var a = node.getBoundingClientRect();
    var b = box.getBoundingClientRect();
    if (a.top < b.top) box.scrollTop -= b.top - a.top;
    else if (a.bottom > b.bottom) box.scrollTop += Math.min(a.bottom - b.bottom, a.top - b.top);
    sel.scroll = box.scrollTop;
  }
  // 札の数の場所を、返事のリールに替える
  function reelIn(node, p) {
    var box = node.querySelector('.sc-num');
    var reel = ui.reel.create({ class: 'of-reel' });
    box.textContent = '';
    if (p) box.appendChild(el('span', { class: 'sc-cap', 'data-nowrap': true, text: p }));
    box.appendChild(reel);
    node.classList.add('asking');
    return reel;
  }
  function answered(node, e) {
    var reel = node.querySelector('.of-reel') || reelIn(node, null);
    reel.textContent = answerLabel(e.answer);
    reel.classList.remove('moving');
    reel.setAttribute('data-reel', 'stopped');
    node.classList.add('done');
    node.setAttribute('data-answer', e.answer);
  }
  function askedCard(e) {
    return document.querySelector('.offer [data-singer="' + e.singerId + '"]');
  }
  function paintCount() {
    var n = fx.before.offer.count + fx.list.slice(0, fx.i).filter(function (e) { return e.answer === 'accept'; }).length;
    document.querySelector('.offer .of-count-num').textContent = n + '／' + fx.before.offer.need + '組';
  }
  function spinNext() {
    fx.timer = null;
    if (fx.i >= fx.list.length) return reveal(false);
    var e = fx.list[fx.i];
    var node = askedCard(e);
    see(node.closest('[data-row]'));
    var next = function () {
      answered(node, e);
      fx.i++;
      paintCount();
      ui.sound.cue(ANSWER_CUE[e.answer]);
      // 最後の返事のあと、札が入れかわる行があれば、断られた返事を読む間を取る
      var last = fx.i >= fx.list.length;
      fx.timer = setTimeout(spinNext, ui.motion.ms(last && Object.keys(sel.fresh).length ? 'eventFlash' : 'reelStagger'));
    };
    if (e.farewellStage !== undefined) return next(); // 無理な演出は必ず受ける
    var reel = reelIn(node, '断られる' + Dopa.config.offer.texts.pLabel.replace('{pct}', String(Math.round(e.p * 100))));
    ui.reel.spin([reel], [answerLabel(e.answer)], 'offerSpin', next, { fx: FX, root: document.querySelector('.screen.offer'), glyphs: glyphs() });
  }
  function renderSpin(root) {
    var v = fx.before;
    var row = ui.primaryRow('返事を全部見る', ui.findAction('proceed') || ui.findAction('autoOffer'), { onclick: function () {} });
    row.classList.add('bk-foot');
    var fresh = sel.fresh;
    sel.fresh = {};
    var scr = screenOf(v, 'spin', v.offer.count, true, row);
    sel.fresh = fresh;
    scr.insertBefore(infoNode(v), row); // 札の場所が動かないように、選ぶ場面と同じ高さにする
    root.appendChild(scr);
    scr.querySelector('.bk-rows').scrollTop = sel.scroll;
    // 回っているあいだにどこかを押すと、残りの返事が全部出る（エンジンには何も出さない）。回し始めた直後の二度押しでは飛ばさない
    scr.addEventListener('click', function (e) {
      if (!ui.notice.tooSoon(fx.at, e)) skip();
    });
    if (fx.auto) {
      var reels = [];
      v.offer.rows.forEach(function (r) {
        if (r.filledBy) return;
        var reel = ui.reel.create({ class: 'of-reel' });
        scr.querySelector('[data-row="' + r.key + '"] .cr-cards').appendChild(el('span', { class: 'of-band', 'data-band': r.key }, [reel]));
        reels.push(reel);
      });
      ui.reel.spin(reels, reels.map(function () { return answerLabel('accept'); }), 'offerSpin', function () {
        ui.sound.cue(ANSWER_CUE.accept);
        reveal(false);
      }, { fx: FX, root: scr, glyphs: glyphs() });
      return;
    }
    if (fx.mode === 'frozen') {
      for (var i = 0; i < fx.i; i++) answered(askedCard(fx.list[i]), fx.list[i]);
      ui.reel.freeze([reelIn(askedCard(fx.list[fx.i]), '返事は…')], [glyphs()[FREEZE]]);
      return paintCount();
    }
    spinNext();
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
    sel.fresh = {};
    sel.missed = [];
    sel.read = false;
    if (!ui.act(a)) return;
    sel.fresh = freshOf(before, view()); // 行が増えて、ほかの行の札が入れかわることがある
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
  function delta(d) {
    return (d > 0 ? '+' : d < 0 ? '−' : '±') + Dopa.config.offer.texts.pLabel.replace('{pct}', String(Math.round(Math.abs(d) * 100)));
  }
  function feeButton(v, card, fee, repaint) {
    var t = termsOf(card, fee);
    var on = sel.picks[card.singerId] === fee;
    return el('button', {
      type: 'button',
      class: 'of-feebtn' + (t.over ? ' over' : ''),
      'data-fee': fee,
      'aria-pressed': on ? 'true' : 'false',
      onclick: function () {
        pick(view(), card.singerId, fee);
        repaint(fee);
      },
    }, [
      el('span', { class: 'of-feebtn-label', 'data-nowrap': true, text: feeLabel(v, fee) }),
      el('strong', { class: 'of-feebtn-amount', 'data-nowrap': true, text: t.stage ? ui.fmt.money(t.stage.fee).replace(/億円$/, '') + '＋' + ui.fmt.money(t.stage.cost) : ui.fmt.money(t.amount) }),
      el('span', { class: 'of-feebtn-p', 'data-nowrap': true, text: t.stage ? '必ず受ける' : '断られる ' + t.pLabel }),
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
    var on = sel.picks[id] || null;
    var show = fee || on || STANDARD;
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
      el('p', { class: 'of-terms-head', 'data-nowrap': true, text: on ? '「' + feeLabel(v, on) + '」を選んだ。閉じて頼む' : 'どの条件で頼むかを選ぶ' }),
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
    state: function () { return fx.mode ? { mode: fx.mode, i: fx.i, list: fx.list, at: fx.at, auto: fx.auto } : null; },
    // 決まった形で止める（見本 spinning と同じ静止画）：list の i 番目を回している途中
    freeze: function (before, list, i) {
      resetFx();
      fx.mode = 'frozen';
      fx.before = before;
      fx.list = list;
      fx.i = i;
      ui.show('offer');
    },
    skip: skip,
    doneAt: function () { return fx.doneAt; },
    picks: function () { return JSON.parse(JSON.stringify(sel.picks)); },
    pick: function (id, fee) { pick(view(), id, fee); },
    missed: function () { return sel.missed.slice(); },
    // 「頼んだのに候補から外れた」知らせを ids で描く（いちばん長い形の確かめ用）
    miss: function (ids) {
      sel.missed = ids;
      sel.read = false;
      ui.show('offer');
    },
    seekMissed: seekMissed,
    // いまの選びと途中の形を写しておき、戻す（restoring）
    save: function () {
      var a = JSON.stringify(sel);
      var b = fx.mode ? { before: fx.before, list: fx.list, i: fx.i } : null;
      var shown = document.querySelector('[data-terms]');
      var s = shown ? shown.getAttribute('data-show') : null;
      return function () {
        sel = JSON.parse(a);
        resetFx();
        fx.doneAt = null;
        sheet.fee = s;
        if (b) ui.offerRun.freeze(b.before, b.list, b.i);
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
      if (ok(view())) return true;
    }
    return false;
  }
  // 頼める札（行・札の並び）
  function openCards(v) {
    return v.offer.canProceed ? [] : allCards(v).filter(isOpen);
  }
  function offerFirst(id) {
    var a = askAction(id, STANDARD);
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
  // 1年目の打診の始めで、2行で1人ずつ選んで頼むと、1人目が受けて2人目が札から外れる組（[{ id, fee }]。前の行が先）。state は頼む前のまま
  function seekMissed(seed) {
    var hit = null;
    seek(seed, 1, function (v) {
      var rows = v.offer.rows;
      rows[0].cards.some(function (a) {
        var next = Dopa.engine.actions(Dopa.engine.apply(ui.app.state, askAction(a.singerId, STANDARD)).state);
        var out = rows[1].cards.filter(function (b) { return !next.some(function (x) { return x.type === 'offer' && x.singerId === b.singerId; }); })[0];
        if (out) hit = [a, out].map(function (c) { return { id: c.singerId, fee: STANDARD }; });
        return !!out;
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
  // 声がけの途中で、どの会社の出演の要求にも当てはまらない札だけを選ぶ（秋に約束が残るように。見本 demand）
  function skipDemands(state, acts) {
    var sign = ui.signWith(function (o) { return o.binds.some(function (b) { return b.key === 'castCount'; }); })(state, acts);
    if (sign || state.phase !== 'booking') return sign;
    var b = Dopa.engine.view(state).booking;
    var bad = b.rows.reduce(function (a, r) { return a.concat(r.cards); }, []).filter(function (c) { return c.picked && c.demandedBy.length; })[0];
    // 当てはまる歌手を外すのは、秋の2枠で果たせるところまで
    var a = bad ? acts.filter(function (x) { return x.type === 'toggleCandidate' && x.singerId === bad.singerId; })[0] : null;
    var ok = a && Dopa.engine.view(Dopa.engine.apply(state, a).state).booking.demands.every(function (d) { return d.ok; });
    return ok ? a : acts.filter(function (x) { return x.type === 'proceed'; })[0]; // AI に任せると、外した歌手を入れ直す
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
    },
    // （なし）＝1年目の9月の打診の始め（まだ選んでいない）
    open: ui.openAt('offer', 1),
    presets: {
      // 2行とも選んだ（主ボタン「選んだ2組に頼む」）
      picked: ui.presetAt('offer', 1, function () {
        var v = view();
        sync(v);
        v.offer.rows.forEach(function (r) { pick(v, r.cards[r.cards.length - 1].singerId, STANDARD); });
        return picked(v).length > 1;
      }),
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
        pick(view(), best.id, best.fee);
        ui.singerInfo.queue(best.id);
        return true;
      }),
      // 返事のリールが回っている途中：2行に頼み、1人目の返事が出て、2人目が回っている静止画
      spinning: ui.presetAt('offer', 1, function () {
        var before = view();
        var list = [];
        before.offer.rows.forEach(function (r) {
          ui.act(askAction(r.cards[0].singerId, STANDARD));
          list = list.concat(ui.app.events);
        });
        ui.app.events = list;
        sync(before);
        resetFx();
        fx.mode = 'frozen';
        fx.before = before;
        fx.list = list;
        fx.i = 1;
        return list.length > 1;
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
              pick(v, hit.singerId, hit.refusal.standard.over ? STANDARD : 'high');
              ui.singerInfo.queue(hit.singerId);
              return true;
            }
            if (!open.length || !ui.act(askAction(open[0].singerId, 'high'))) break;
          }
        }
        return false;
      },
      // くわしく見るシート（選んでいない形）：頼める札のうち、いちばん文字が多い歌手
      info: ui.presetAt('offer', 1, function () {
        var v = view();
        ui.singerInfo.queue(wordiest(v, openCards(v).map(function (c) { return c.singerId; })));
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
        pick(view(), c.singerId, STAGE);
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
          ui.singerInfo.queue(id);
          return true;
        }
        return false;
      },
      // 断られた札と、もう一度頼める札が残っている（まだ決まっていない）
      declined: function (seed) {
        for (var s = seed; s < seed + PRESET_TRIES; s++) {
          ui.newGame(s);
          if (!ui.drive(ui.at('offer', 1))) continue;
          for (var i = 0; i < 3 && openCards(view()).length; i++) {
            offerFirst(openCards(view()).filter(function (c) { return c.state === 'free'; })[0].singerId);
            var states = allCards(view()).map(function (c) { return c.state; });
            if (states.indexOf('declined') >= 0 && states.indexOf('held') >= 0) return true;
          }
        }
        return false;
      },
      // 行の頼める歌手がいなくなって、次の候補に入れかわったところ（先頭の行に1人ずつ頼んでいく）
      fresh: function (seed) {
        return seek(seed, 1, function (v) {
          var key = v.offer.rows[0].key;
          for (;;) {
            var before = view();
            var row = findBy(before.offer.rows, 'key', key);
            var c = row.filledBy ? null : row.cards.filter(isOpen)[0];
            if (!c || !offerFirst(c.singerId)) return false;
            var got = freshOf(before, view())[key];
            if (!got || got.length < 2) continue;
            sync(view());
            sel.fresh = freshOf(before, view());
            return true;
          }
        });
      },
      // 2組選んで頼み、1人目が受けて、2人目が候補から外れた（まだ頼んでいないという知らせ）
      missed: function (seed) {
        var list = seekMissed(seed);
        if (!list) return false;
        sync(view());
        askAll(list);
        return sel.missed.length === 1;
      },
      // 秋に果たす約束（出演の要求）が残っている
      demand: function (seed) {
        return seek(seed, 1, function (v) {
          return v.offer.demands.length > 1 && v.offer.demands.every(function (d) { return d.ok; }) && v.offer.rows.filter(function (r) { return r.demand; }).length > 1;
        }, skipDemands);
      },
      // 春を全部空けた年（8行。行の箱を縦に送る）
      many: ui.presetAt('booking', 1, function () {
        ui.clearAllBookings();
        ui.act(ui.findAction('proceed'));
        if (!ui.drive(ui.at('offer', 1))) return false;
        ui.app.events = [];
        return !view().offer.booked.length;
      }),
      // そろった：おまかせで残りを埋めた（知らせだけの画面。自分で戻る前の静止画）
      full: ui.presetAt('offer', 1, function () {
        ui.act(ui.findAction('autoOffer'));
        ui.app.events = [];
        return view().offer.canProceed;
      }),
    },
  });
})();
