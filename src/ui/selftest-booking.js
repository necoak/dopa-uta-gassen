// 画面 booking（出演交渉。T-718）の自己テスト。検査用の1枚 dist/index.test.html にだけ入る。
// シートの確かめ（6U2・6U4）は selftest-singer.js、降りる会社の箱と2回押しは selftest-binds.js が見る。
// 操作を出す項目は、終わったら state と見せ方（スロットの途中・全部出た）を元に戻す
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var ON = { screen: 'booking' };
  var SHORT_H = 560; // 5行と主ボタンを送らずに見せる高さの下限（6U3）
  var ROWS = 5;
  var CARDS = 3;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }
  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }
  function all(root, sel) {
    return Array.prototype.slice.call(root.querySelectorAll(sel));
  }
  function shown(n) {
    var r = n.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }
  function stage(root) {
    return root.getAttribute('data-stage');
  }
  function plus(x) {
    return '+' + Math.round(x * 10) / 10;
  }
  function tierOf(key) {
    return findBy(Dopa.config.booking.tiers, 'key', key);
  }
  // 札の数の字（T-726：当たりなしの札は「なし・当たりなし」）
  function bigText(c) {
    return c.prob ? plus(c.value) : 'なし';
  }
  function subText(c) {
    return c.prob ? '当たり' + pct(c.prob) : '当たりなし';
  }
  // 主ボタンの字（T-726：回す組がなければ「声をかける」）
  function goText(b) {
    var on = b.rows.reduce(function (a, r) { return a.concat(r.cards); }, []).filter(function (c) { return c.picked; });
    return !on.length ? '声をかけずに進む' : on.some(function (c) { return c.prob > 0; }) ? '声をかけて回す' : '声をかける声がけ';
  }
  function pct(x) {
    return Math.round(x * 100) + '%';
  }
  function preset(ctx) {
    return ctx.params && ctx.params.preset;
  }
  // fn を走らせ、state・イベント・スロットの途中・シートを元に戻す
  function restoring(fn) {
    var app = ui.app;
    var keep = { state: app.state, events: app.events, seed: app.seed, live: app.live, record: app.record };
    var frozen = ui.bookingRun.frozen();
    var half = (ui.bookingRun.state() || {}).running;
    var sheet = ui.singerInfo.openId();
    try {
      return fn();
    } finally {
      Object.keys(keep).forEach(function (k) { app[k] = keep[k]; });
      ui.bookingRun.freeze(half ? frozen : null);
      if (half) ui.bookingRun.replay();
      ui.bookingRun.forget();
      ui.show('booking');
      if (sheet) ui.singerInfo.open(sheet);
    }
  }
  // 「約束」の印が出る札：まだ足りない出演の要求（demands の lack > 0）に当たる
  function wanted(v, c) {
    return v.booking.demands.some(function (d) { return d.lack > 0 && c.demandedBy.indexOf(d.sponsorId) >= 0; });
  }
  function card(root, id) {
    return root.querySelector('.sc[data-singer="' + id + '"]');
  }
  function picks() {
    return JSON.stringify(ui.app.state.booking.rows.map(function (r) { return r.picks; }));
  }
  function tapAt(node, at, ms) {
    var e = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
    Object.defineProperty(e, 'timeStamp', { value: at + ms });
    node.dispatchEvent(e);
  }

  ui.registerSelfTest('booking：#app の data-stage が view.booking.stage と同じで、主ボタンがいちばん下にあって押せる', function (ctx) {
    var v = view();
    if (stage(ctx.root) !== v.booking.stage) return 'data-stage が ' + stage(ctx.root) + '（view は ' + v.booking.stage + '）';
    var b = ctx.root.querySelector('.screen.booking [data-primary]');
    var sheet = !!ui.singerInfo.openId();
    if (!b || b.disabled !== sheet) return '主ボタンの押せる／押せないが違う';
    if (v.booking.stage === 'pick' && !v.booking.breaks.length && b.textContent.indexOf(goText(v.booking)) !== 0) return '主ボタンが「' + b.textContent + '」';
    var low = all(ctx.root, '.screen.booking button').filter(function (n) { return n !== b && n.getBoundingClientRect().bottom > b.getBoundingClientRect().bottom + 1 && !n.closest('.scroll'); });
    return low.length ? '主ボタンより下に「' + low[0].textContent + '」がある' : { ok: true, detail: b.textContent };
  }, ON);

  ui.registerSelfTest('booking：' + ROWS + '行が view.booking.rows の並びで、1行に' + CARDS + '枚まで。タブも歌手の一覧もない', function (ctx) {
    var v = view();
    var rows = all(ctx.root, '[data-row]');
    if (rows.length !== ROWS || rows.map(function (r) { return r.getAttribute('data-row'); }).join() !== v.booking.rows.map(function (r) { return r.key; }).join()) return '行が ' + rows.length;
    for (var i = 0; i < rows.length; i++) {
      var n = rows[i].querySelectorAll('[data-singer]').length;
      if (n > CARDS || rows[i].querySelectorAll('[data-singer], [data-play]').length > CARDS) return v.booking.rows[i].key + ' に ' + n + '枚';
      if (v.booking.stage === 'pick' && n !== v.booking.rows[i].cards.length) return v.booking.rows[i].key + ' の札が ' + n + '枚（view は ' + v.booking.rows[i].cards.length + '）';
      if (rows[i].querySelector('.cr-head').textContent.indexOf(v.booking.rows[i].label) !== 0) return '行の名前が違う';
    }
    var out = all(ctx.root, '[data-singer]').filter(function (n) { return !n.closest('[data-row]'); });
    return out.length ? '行の外に歌手の札がある' : { ok: true, detail: '札 ' + ctx.root.querySelectorAll('[data-singer]').length + '枚' };
  }, ON);

  // 札に出すのは 顔・名前・上乗せ・確率・ひと言（印と合わせて2つまで）だけ。額・ギャラ・人気・ジャンル・ランクを出さない
  ui.registerSelfTest('booking：札の名前・段・上乗せ・確率・ひと言と印（指名・約束が先。2つまで）・選択が view と同じで、額や人気を出さない', function (ctx) {
    var v = view();
    var list = all(ctx.root, '.sc[data-singer]');
    var cards = v.booking.rows.reduce(function (a, r) { return a.concat(r.cards); }, []);
    for (var i = 0; i < list.length; i++) {
      var c = findBy(cards, 'singerId', list[i].getAttribute('data-singer'));
      var s = findBy(v.singers, 'id', c.singerId);
      var tags = (c.nominatedBy ? ['指名'] : []).concat(wanted(v, c) ? ['約束'] : [], c.labels.map(function (x) { return x.label; })).slice(0, 2);
      var got = all(list[i], '.sc-mark').concat(all(list[i], '.sc-lb')).map(function (n) { return n.textContent; });
      if (list[i].getAttribute('data-tier') !== c.tier) return s.name + ' の段が違う';
      if (list[i].getAttribute('aria-pressed') !== String(c.picked)) return s.name + ' の選択が違う';
      if (!!list[i].querySelector('.sc-ok') !== c.picked) return s.name + ' の ✓ が選択と違う（色だけになる）';
      if (got.join() !== tags.join()) return s.name + ' のひと言が ' + got.join('・') + '（' + tags.join('・') + ' のはず）';
      if (all(list[i], '.sc-mark, .sc-lb').filter(shown).length < 1) return s.name + ' のひと言が1つも見えない';
      if (list[i].querySelector('.sc-big').textContent !== bigText(c) || list[i].querySelector('.sc-sub').textContent !== subText(c)) return s.name + ' の数が「' + list[i].querySelector('.sc-num').textContent + '」';
      if (list[i].textContent.replace('✓', '').length !== (s.name + tags.join('') + bigText(c) + subText(c)).length) return s.name + ' の札に、決めたもの以外の字がある：' + list[i].textContent;
      if (parseFloat(getComputedStyle(list[i].querySelector('.sc-big')).fontSize) <= parseFloat(getComputedStyle(list[i].querySelector('.fitn')).fontSize)) return '上乗せがいちばん大きい字でない';
    }
    return { ok: true, detail: list.length + '枚' };
  }, ON);

  // 5行・札・主ボタンが、縦にも横にも送らずに全部見える。札の中の字も切れない・重ならない。箱が出たとき（降りる会社が2社）だけ、行を縦に送ってよい
  ui.registerSelfTest('booking：高さ' + SHORT_H + '・幅320 以上では、5行と主ボタンが送らずに全部見え、札の中の字が切れない・重ならない', function (ctx) {
    if (window.innerHeight < SHORT_H) return { ok: true, detail: '高さ ' + window.innerHeight + ' は約束の外' };
    var v = view();
    var box = ctx.root.querySelector('.bk-rows');
    var b = box.getBoundingClientRect();
    var go = ctx.root.querySelector('.screen.booking [data-primary]').getBoundingClientRect();
    if (go.bottom > window.innerHeight + 1) return '主ボタンが画面の外';
    var may = v.booking.breaks.length > 1;
    if (!may && box.scrollHeight > box.clientHeight + 1) return '行の中身 ' + box.scrollHeight + 'px が箱 ' + box.clientHeight + 'px に入らない';
    var rows = all(ctx.root, '[data-row]');
    var hs = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i].getBoundingClientRect();
      hs.push(Math.round(r.height));
      if (!may && (r.top < b.top - 1 || r.bottom > b.bottom + 1)) return rows[i].getAttribute('data-row') + ' の行が見えない所にある';
      if (r.left < -1 || r.right > window.innerWidth + 1) return '行が横にはみ出す';
    }
    var cells = all(ctx.root, '.sc, .bk-play');
    for (var k = 0; k < cells.length; k++) {
      var bad = ui.cardProblem(cells[k]);
      if (bad) return bad;
    }
    return { ok: true, detail: '行 ' + hs.join('・') + 'px・箱 ' + box.clientHeight + 'px・中身 ' + box.scrollHeight + 'px' };
  }, ON);

  // 名前：いちばん長い名前でも「…」にせず、字の幅を詰めて全部見せる
  ui.registerSelfTest('booking：いちばん長い名前（名簿・デビューするグループ）でも、札の名前が切れずに全部見える', function (ctx) {
    if (stage(ctx.root) !== 'pick') return { ok: true, detail: 'スロットの面' };
    return restoring(function () {
      var names = ui.longestNames();
      var worst = 1;
      var bad = [names.roster[0], names.made].map(function (name) {
        return ui.withView(function (v) { v.singers.forEach(function (s) { s.name = name; }); }, function () {
          ui.show('booking');
          var list = all(ctx.root, '.sc .fitn');
          for (var i = 0; i < list.length; i++) {
            var a = list[i].getBoundingClientRect();
            var b = list[i].firstChild.getBoundingClientRect();
            if (list[i].textContent !== name || b.right > a.right + 1 || b.left < a.left - 1) return name + ' が切れる（' + Math.round(b.width) + ' / ' + Math.round(a.width) + '）';
            worst = Math.min(worst, b.width / list[i].firstChild.offsetWidth);
          }
          return null;
        });
      }).filter(Boolean)[0];
      if (bad) return bad;
      return worst < 0.6 ? '名前を詰めすぎ（' + worst.toFixed(2) + '倍）' : { ok: true, detail: names.made + '：いちばん詰めて ' + worst.toFixed(2) + '倍' };
    });
  }, ON);

  ui.registerSelfTest('booking：札を押すと選ぶ／外す。満杯の行では入れ替わる。空いた行に「9月に探す」が出て、額と残りが view と同じ', function (ctx) {
    if (stage(ctx.root) !== 'pick' || ui.singerInfo.openId()) return { ok: true, detail: 'この見本では見ない' };
    return restoring(function () {
      var check = function () {
        var b = view().booking;
        var go = ctx.root.querySelector('[data-primary]').textContent;
        if (b.slots.some(function (x) { return x.singerId; }) && go.indexOf('声がけ ' + ui.fmt.money(b.totals.deposit + b.totals.rest)) < 0) return '主ボタンの額が「' + go + '」';
        if (ctx.root.querySelector('[data-left]').textContent !== ui.fmt.money(b.leftAfterBreaks)) return '残りが違う';
        if (!!ctx.root.querySelector('[data-over]') !== b.leftAfterBreaks < 0) return 'ケチ進行の注意の出方が違う';
        for (var i = 0; i < b.rows.length; i++) {
          var n = b.rows[i].cards.filter(function (c) { return c.picked; }).length;
          if ((ctx.root.querySelector('[data-row="' + b.rows[i].key + '"] .cr-head').textContent.indexOf('9月に探す') >= 0) !== n < b.rows[i].take) return b.rows[i].key + ' の「9月に探す」が違う';
        }
        return null;
      };
      ui.clearAllBookings();
      ui.show('booking');
      var bad = check();
      if (bad) return '全部空け：' + bad;
      var row = view().booking.rows[ROWS - 1];
      card(ctx.root, row.cards[0].singerId).click();
      if (card(ctx.root, row.cards[0].singerId).getAttribute('aria-pressed') !== 'true') return '押しても選ばれない';
      card(ctx.root, row.cards[1].singerId).click();
      var on = all(ctx.root, '[data-row="' + row.key + '"] [aria-pressed="true"]').map(function (n) { return n.getAttribute('data-singer'); });
      if (on.join() !== row.cards[1].singerId) return '満杯の行で入れ替わらない（' + on.join() + '）';
      if (ctx.root.querySelector('[data-info]').getAttribute('data-info') !== on[0]) return '「くわしく」が最後に押した歌手でない';
      bad = check();
      if (bad) return '入れ替え：' + bad;
      card(ctx.root, on[0]).click();
      if (ctx.root.querySelectorAll('.sc[aria-pressed="true"]').length) return 'もう一度押しても外れない';
      return { ok: true, detail: '選ぶ・入れ替わる・外す' };
    });
  }, ON);

  // 説明の長さで、最後に押した歌手の1行が2行になったり、行の札が動いたりしない
  ui.registerSelfTest('booking：どの札を押しても、最後に押した歌手の1行の説明が1行に全部入り、行と札の場所が動かない', function (ctx) {
    if (stage(ctx.root) !== 'pick' || ui.singerInfo.openId() || view().booking.breaks.length) return { ok: true, detail: 'この見本では見ない' };
    return restoring(function () {
      var at = function () { return all(ctx.root, '[data-row], .bk-info').map(function (n) { var r = n.getBoundingClientRect(); return [r.top, r.height].map(function (x) { return x.toFixed(1); }).join('/'); }).join(); };
      var list = view().booking.rows.reduce(function (a, r) { return a.concat(r.cards); }, []);
      var first = null;
      for (var i = 0; i < list.length; i++) {
        card(ctx.root, list[i].singerId).click();
        if (view().booking.breaks.length) { card(ctx.root, list[i].singerId).click(); continue; } // 降りる会社の箱が出る選び方は見ない
        var text = ctx.root.querySelector('.bk-info-text');
        var a = text.getBoundingClientRect();
        if (a.width && text.firstChild.getBoundingClientRect().right > a.right + 1) return '説明が切れる：' + text.textContent;
        first = first || at();
        if (at() !== first) return list[i].singerId + ' を押すと動いた（' + first + ' → ' + at() + '）';
      }
      return { ok: true, detail: list.length + '枚' };
    });
  }, ON);

  ui.registerSelfTest('booking：列の見出しが3つあり、押すとその列でまとめて選ぶ（pickTier のとおり）', function (ctx) {
    if (stage(ctx.root) !== 'pick' || ui.singerInfo.openId()) return { ok: true, detail: 'この見本では見ない' };
    var tiers = Dopa.config.booking.tiers;
    var cols = all(ctx.root, '[data-tier-all]');
    if (cols.map(function (c) { return c.getAttribute('data-tier-all'); }).join() !== tiers.map(function (t) { return t.key; }).join()) return '列の見出しが違う';
    return restoring(function () {
      for (var i = 0; i < tiers.length; i++) {
        var want = Dopa.engine.apply(ui.app.state, ui.findAction('pickTier', 'tier', tiers[i].key)).state;
        ctx.root.querySelector('[data-tier-all="' + tiers[i].key + '"]').click();
        if (picks() !== JSON.stringify(want.booking.rows.map(function (r) { return r.picks; }))) return tiers[i].label + ' を押した結果が違う';
      }
      return { ok: true, detail: tiers.map(function (t) { return t.label; }).join('・') };
    });
  }, ON);

  // T-726（企画書16.9）：今年の企画の決まりが、札と列に見える
  ui.registerSelfTest('booking：当たりなしの札と列は灰色で「当たりなし」（押せる）、いつもの年より大きい数だけが金色。今年の企画の名前・大きい字・決まりの文が view と同じ（見本 finale は大トリだけに数）', function (ctx) {
    if (stage(ctx.root) !== 'pick') return { ok: true, detail: 'スロットの面' };
    var v = view();
    var t = v.policy.theme;
    var name = ctx.root.querySelector('.bk-plan-name');
    if (!name || !shown(name) || name.textContent !== t.name + t.big || ctx.root.querySelector('.bk-rule').textContent !== t.text) return '見出しの企画が違う（' + (name && name.textContent) + '）';
    if (window.innerHeight >= 740 && !v.booking.breaks.length && !shown(ctx.root.querySelector('.bk-rule'))) return '決まりの文が見えない';
    var none = 0;
    var up = 0;
    for (var i = 0; i < ROWS; i++) {
      var r = v.booking.rows[i];
      for (var k = 0; k < r.cards.length; k++) {
        var c = r.cards[k];
        var n = card(ctx.root, c.singerId);
        var big = n.querySelector('.sc-big').classList.contains('up');
        var sub = n.querySelector('.sc-sub').classList.contains('up');
        if (n.classList.contains('none') !== !c.prob) return c.singerId + ' の「当たりなし」の見た目が違う';
        if (big !== (c.prob > 0 && c.value > tierOf(c.tier).value) || sub !== c.prob > tierOf(c.tier).prob) return c.singerId + ' の金色が、いつもの年との差と違う';
        if (!ui.singerInfo.openId() && n.disabled) return c.singerId + ' が押せない';
        if (!c.prob) none++;
        if (big || sub) up++;
      }
    }
    var open = v.booking.rows.filter(function (x) { return x.cards.some(function (c) { return c.prob > 0; }); });
    var solo = all(ctx.root, '.cr.solo').map(function (n) { return n.getAttribute('data-row'); }).join();
    if (solo !== (open.length === 1 ? open[0].key : '')) return '「回すのはここだけ」の行が「' + solo + '」';
    if (preset(ctx) === 'finale' && (solo !== 'ootori' || !none)) return '見本 finale なのに、大トリだけに数がある形でない';
    for (var j = 0; j < v.booking.tiers.length; j++) {
      var col = ctx.root.querySelector('[data-tier-all="' + v.booking.tiers[j].key + '"]');
      if (col.classList.contains('off') !== v.booking.tiers[j].off || (col.querySelector('small').textContent === '当たりなし') !== v.booking.tiers[j].off) return v.booking.tiers[j].label + ' の列の見出しが tiers[].off と違う';
    }
    return { ok: true, detail: t.name + '・当たりなし ' + none + '枚・金色 ' + up + '枚' };
  }, ON);

  // どの企画の年でも、5行と主ボタンが入り、札の中が重ならない（字がいちばん多い形：全部の札が金色・全部の札に「指名」と「約束」）
  ui.registerSelfTest('booking：どの企画の年の数と文でも、5行と主ボタンが送らずに入り、札の中の字が切れない・重ならない', function (ctx) {
    if (window.innerHeight < SHORT_H || stage(ctx.root) !== 'pick' || ui.singerInfo.openId() || view().booking.breaks.length) return { ok: true, detail: 'この見本・高さでは見ない' };
    var P = Dopa.config.plan;
    return restoring(function () {
      var list = P.themes.map(function (t) { return { t: t, two: false }; }).concat([{ t: P.themes[0], two: true }]);
      for (var i = 0; i < list.length; i++) {
        var t = list[i].t;
        var bad = ui.withView(function (v) {
          v.policy.theme = { id: t.id, name: t.name, big: Dopa.plan.textOf(t, 'big'), text: Dopa.plan.textOf(t, 'text'), favors: t.who ? t.who.label : '' };
          v.booking.rows.forEach(function (r) {
            r.cards.forEach(function (c) {
              var off = t.id === 'finale' && r.key !== 'ootori';
              c.prob = off ? 0 : Math.min(P.probMax, tierOf(c.tier).prob * 2);
              c.value = off ? 0 : tierOf(c.tier).value * 3;
              if (list[i].two) c.nominatedBy = Dopa.config.sponsor.options[0].id;
              if (list[i].two && v.booking.demands[0]) { v.booking.demands[0].lack = 1; c.demandedBy = [v.booking.demands[0].sponsorId]; }
            });
          });
        }, function () {
          ui.show('booking');
          var box = ctx.root.querySelector('.bk-rows');
          if (box.scrollHeight > box.clientHeight + 1) return '行の中身 ' + box.scrollHeight + 'px が箱 ' + box.clientHeight + 'px に入らない';
          if (ctx.root.querySelector('[data-primary]').getBoundingClientRect().bottom > window.innerHeight + 1) return '主ボタンが画面の外';
          return all(ctx.root, '.sc').map(function (c) {
            var m = all(c, '.sc-mark').filter(shown).map(function (n) { return n.getBoundingClientRect(); });
            if (m.length > 1 && m[0].right > m[1].left + 0.5 && m[0].bottom > m[1].top + 0.5) return '「指名」と「約束」の印が重なる（' + c.textContent + '）';
            return ui.cardProblem(c);
          }).filter(Boolean)[0] || null;
        });
        if (bad) return t.name + (list[i].two ? '（印2つ）' : '') + '：' + bad;
      }
      return { ok: true, detail: P.themes.length + '企画' };
    });
  }, ON);

  // 約束：見出しの2行目が demands と同じ。足りなくなるときは字で知らせる
  ui.registerSelfTest('booking：スポンサーとの約束（出演の要求）の組数が view.booking.demands と同じで、果たせなくなる選び方では「足りなくなる」と出る', function (ctx) {
    var line = function (list) {
      var bad = list.filter(function (d) { return !d.ok; });
      var nodes = all(ctx.root, '[data-demand]');
      if (nodes.map(function (n) { return n.getAttribute('data-demand'); }).join() !== (bad.length ? bad : list).map(function (d) { return d.sponsorId; }).join()) return '約束の数が ' + nodes.length;
      for (var i = 0; i < nodes.length; i++) {
        var d = findBy(list, 'sponsorId', nodes[i].getAttribute('data-demand'));
        if (nodes[i].textContent.indexOf(d.count + '/' + d.value) < 0) return '組数が「' + nodes[i].textContent + '」';
        if ((nodes[i].textContent.indexOf('✓') >= 0) !== d.count >= d.value) return '✓ の出方が違う';
        if (ui.demandHidden(nodes[i])) return ui.demandHidden(nodes[i]);
      }
      var warn = ctx.root.querySelector('.bk-short');
      if (!!warn !== bad.length > 0 || (warn && (!shown(warn) || warn.textContent.indexOf('足りなくなる') < 0))) return '「足りなくなる」の出方が違う';
      return null;
    };
    var now = line(view().booking.demands);
    if (now) return now;
    if (ui.singerInfo.openId()) return { ok: true, detail: 'いまの約束 ' + view().booking.demands.length };
    return restoring(function () {
      // 2社とも果たせない（字がいちばん多い形）でも、5行と主ボタンが入る
      var fit;
      var two = Dopa.config.sponsor.options.filter(function (o) { return o.binds.some(function (b) { return b.key === 'castCount'; }); });
      var bad = ui.withView(function (v) {
        v.booking.demands = two.slice(0, 2).map(function (o) { return { sponsorId: o.id, text: '', value: 3, count: 0, lack: 3, ok: false }; });
      }, function () {
        ui.show('booking');
        var list = two.slice(0, 2).map(function (o) { return { sponsorId: o.id, value: 3, count: 0, ok: false }; });
        var box = ctx.root.querySelector('.bk-rows');
        fit = box.scrollHeight <= box.clientHeight + 1 || view().booking.breaks.length > 0;
        return line(list) || (fit ? null : '2社とも足りないとき、行が入らない（' + box.scrollHeight + ' / ' + box.clientHeight + '）');
      });
      return bad || { ok: true, detail: 'いまの約束 ' + view().booking.demands.length };
    });
  }, ON);

  // ---- スロット ----
  // 見せている組の数 k までの結果が spins と同じで、まだの組の結果・当たりの数・合計を出していないこと。悪ければその文
  function spinProblem(root) {
    var v = view();
    var st = ui.bookingRun.state();
    var spins = v.booking.spins;
    var done = 0;
    var total = 0;
    var count = 0;
    for (var i = 0; i < spins.length; i++) {
      var node = root.querySelector('[data-play="' + spins[i].singerId + '"]');
      var end = i < st.i;
      if (!node) {
        if (end || i === st.i) return (i + 1) + '組目が出ていない';
        continue;
      }
      var state = node.getAttribute('data-state');
      if (end !== (['win', 'big', 'miss'].indexOf(state) >= 0)) return (i + 1) + '組目の見せ方が ' + state;
      var res = node.querySelector('.bk-res');
      if (!end) {
        if (res.getAttribute('data-result') || res.textContent !== '当たれば' + plus(spins[i].value)) return (i + 1) + '組目の結果が、止まる前に見える（' + res.textContent + '）';
        continue;
      }
      done++;
      if (spins[i].hit) {
        count++;
        total += spins[i].value;
      }
      if (all(node, '.bk-reel').map(function (r) { return r.textContent; }).join() !== spins[i].reels.map(ui.bookingRun.glyph).join()) return (i + 1) + '組目の止まった目が spins と違う';
      if (res.getAttribute('data-result') !== (spins[i].hit ? 'hit' : 'miss') || res.textContent.indexOf(spins[i].hit ? '当たり' + plus(spins[i].value) : '出演は決定') < 0) return (i + 1) + '組目の結果が「' + res.textContent + '」';
    }
    if (root.querySelector('.bk-sum strong').textContent !== plus(total)) return '合計が ' + root.querySelector('.bk-sum strong').textContent + '（見せた組だけなら ' + plus(total) + '）';
    var banner = root.querySelector('.bk-banner').textContent;
    if (st.running && /当たり/.test(banner)) return '回っている途中に「' + banner + '」';
    if (!st.running && count && banner.indexOf(count + '組が当たり！　上乗せ ' + plus(v.booking.hits.total)) !== 0) return '全部出たあとの知らせが「' + banner + '」';
    if (!st.running && !count && banner.indexOf(spins.length > 1 ? spins.length + '組とも、出演が決まった' : '外れ。でも出演が決まった') !== 0) return '当たりなしの知らせが「' + banner + '」';
    // T-726：「○組以上当たると」の年は、止まった組だけで数えた「あと○組」と、届いたかを出す
    var bn = v.booking.bonus;
    var all1 = root.querySelector('.bk-all');
    if (!!all1 !== !!bn) return '全体の上乗せの枠の出方が違う';
    if (bn) {
      var more = Math.max(0, bn.need - count);
      var can = more <= spins.length - done;
      if (all1.textContent !== (!more ? bn.need + '組達成' : can ? 'あと' + more + '組で' : '届かず') + '全体' + plus(bn.value)) return '全体の上乗せの枠が「' + all1.textContent + '」（当たり ' + count + '・残り ' + (spins.length - done) + '）';
      if (all1.classList.contains('got') !== !more) return '届いた見た目が違う';
      if (st.running && banner.indexOf(!more ? bn.need + '組そろった！ 番組全体 ' + plus(bn.value) : can ? 'あと' + more + '組で 番組全体 ' + plus(bn.value) : bn.need + '組には届かない') < 0) return '「あと○組」が「' + banner + '」';
      if (!st.running && !more !== bn.got) return '届いたかが view.booking.bonus.got と違う';
      if (!st.running && banner.indexOf('・全体 ' + plus(bn.value)) >= 0 !== bn.got) return '全部出たあとの知らせの全体の上乗せが「' + banner + '」';
    }
    if (st.running === root.querySelector('.screen').hasAttribute('data-notice')) return '待ちの始まりが、回し終わりと合わない';
    return null;
  }

  ui.registerSelfTest('booking：スロットの止まった目・当たり・合計が spins と同じで、まだの組の結果を先に見せない', function (ctx) {
    if (stage(ctx.root) !== 'spun') {
      if (preset(ctx) === 'spinning' || preset(ctx) === 'spun') return '見本なのにスロットの面でない';
      return { ok: true, detail: '選ぶ面' };
    }
    if (preset(ctx) === 'spinning' && !ui.bookingRun.state().running) return '見本 spinning が途中で止まっていない';
    var one = { 'finale-spin': 'reach', 'finale-hit': 'win' }[preset(ctx)]; // 1回勝負の見せ場：リーチと、当たって止まったところ
    if (one && ctx.root.querySelector('.one-shot').getAttribute('data-one').replace('big', 'win') !== one) return '見本 ' + preset(ctx) + ' の見せ方が ' + ctx.root.querySelector('.one-shot').getAttribute('data-one');
    return spinProblem(ctx.root) || { ok: true, detail: '見せた組 ' + ui.bookingRun.state().i + '/' + ui.bookingRun.state().count };
  }, ON);

  // 時刻を使わずに、1組ずつ止めた形（freeze）で確かめる
  ui.registerSelfTest('booking：回っているあいだに押すと残りが全部出る（エンジンに何も出さない）。すぐの二度押しでは飛ばさず、結果が出た直後のタップでは先へ進まない', function (ctx) {
    if (ui.singerInfo.openId()) return { ok: true, detail: 'シートを開いている' };
    return restoring(function () {
      if (stage(ctx.root) === 'pick') {
        if (goText(view().booking) !== '声をかけて回す') return { ok: true, detail: '回す組がない' };
        ui.app.state = Dopa.engine.apply(ui.app.state, ui.findAction('proceed')).state;
      }
      var state = ui.app.state;
      var n = view().booking.spins.length;
      for (var k = 0; k < n; k++) {
        ui.bookingRun.freeze(k);
        ui.bookingRun.replay();
        ui.show('booking');
        var bad = spinProblem(ctx.root);
        if (bad) return (k + 1) + '組目で止めた形：' + bad;
      }
      var prim = function () { return ctx.root.querySelector('[data-primary]'); };
      tapAt(prim(), ui.bookingRun.startedAt(), ui.notice.tapGuardMs - 1);
      if (!ui.bookingRun.state().running) return '回し始めてすぐの二度押しで飛ばした';
      tapAt(prim(), ui.bookingRun.startedAt(), ui.notice.tapGuardMs);
      if (ui.bookingRun.state().running) return '押しても結果が全部出ない';
      if (ui.app.state !== state || ui.app.screen !== 'booking') return '結果を出すだけなのに、エンジンに操作を出した';
      bad = spinProblem(ctx.root);
      if (bad) return '全部出した形：' + bad;
      tapAt(prim(), ui.notice.shownAt(), ui.notice.tapGuardMs - 1);
      if (ui.app.state !== state) return '結果が出てすぐのタップで先へ進んだ';
      tapAt(prim(), ui.notice.shownAt(), ui.notice.tapGuardMs);
      if (ui.app.state.phase === 'booking') return '守りのあとのタップで先へ進まない';
      return { ok: true, detail: n + '組' };
    });
  }, ON);

  ui.registerSelfTest('booking：指名の歌手の札にだけ「指名」、まだ足りない出演の要求に当たる札にだけ「約束」がある（足りれば消え、足りなくなればまた出る。見本 nominee では指名が2つ以上）', function (ctx) {
    if (stage(ctx.root) !== 'pick') return { ok: true, detail: 'スロットの面' };
    var n = 0;
    var marks = 0;
    var look = function () {
      var v = view();
      var bad = null;
      n = marks = 0;
      v.booking.rows.forEach(function (r) {
        r.cards.forEach(function (c) {
          var node = card(ctx.root, c.singerId);
          var by = node.querySelector('[data-mark="nominee"]');
          var dm = node.querySelector('[data-mark="demand"]');
          if (!!by !== !!c.nominatedBy || !!dm !== wanted(v, c) || (by && !shown(by)) || (dm && !shown(dm))) bad = c.singerId + ' の印が view と違うか、見えない';
          if (by) n++;
          if (dm) marks++;
        });
      });
      return bad;
    };
    var bad = look();
    if (bad) return bad;
    var now = [n, marks];
    // 全部外してから1枚ずつ選び、そのたびに印を見る（足りたら消える）
    if (!ui.singerInfo.openId() && view().booking.demands.length) {
      bad = restoring(function () {
        ui.clearAllBookings();
        ui.show('booking');
        var most = 0;
        for (var i = 0; i < ROWS; i++) {
          var b = look();
          if (b) return '外してから：' + b;
          most = Math.max(most, marks);
          var want = view().booking.rows[i].cards.filter(function (c) { return wanted(view(), c); })[0];
          if (want) card(ctx.root, want.singerId).click();
        }
        return most ? look() : '全部外しても「約束」が1つもない';
      });
      if (bad) return bad;
    }
    n = now[0];
    marks = now[1];
    if (preset(ctx) === 'nominee' && n < 2) return '見本 nominee なのに指名が ' + n + '組';
    return { ok: true, detail: '指名 ' + n + '組・約束 ' + marks + '枚' };
  }, ON);
})();
