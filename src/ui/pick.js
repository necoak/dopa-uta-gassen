// 歌手選びの共通部品（T-737。企画書16.12「歌手選びを1年に分ける」、docs/api.md 12.12、見本 docs/mock/singer-pick-4.html。D-093）。
// 5月・8月・9月の出演交渉（screen-booking.js）と10月の打診（screen-offer.js。T-738）が使う。上から 4つの帯 → 今回の視点 → 行と札 → 下の1行。
// 出す中身は view のまま（steps・eye・items・card の reason と数）。どれが★か、どの行が光るかも view が決める。見た目は src/styles/pick.css。
//
// - ui.pick.steps(v)：4つの帯 ol.pk-steps（li[data-step][data-state]）。booking と offer のほかは null
// - ui.pick.eye(v, eye)：今回の視点 .pk-eye[data-eye]。eye.fest があれば1〜3位の台、eye.gens があれば7世代の升（ok でない世代が金色）
// - ui.pick.row(o, kids)：行 section.pk-row[data-row]。o：{ key, label, note, one（1行だけの回。札を大きく） }
// - ui.pick.card(v, card, items, o)：札 .pk-card[data-singer]（顔・名前・理由・items の全部）。o：{ picked, onclick, cls, attrs }。
//     onclick がなければ押せない札（div。スロットのあいだは、どこを押しても画面が受けるように button にしない）。
//     色が付くのは理由（.pk-why）と reason.lit の行（.pk-in.hl）・初出場の印だけ。reason.star なら金色と「★」、ほかはうすい青。初出場は顔の隅の印（.pk-new。小さな札では「初」、1行だけの回の大きな札では「初出場」）。
//     今年で引退する歌手は同じ印で「引」。両方なら「引」だけ（D-101 (1)）
// - ui.pick.chose(id)・ui.pick.twice(id, event)：札を押して選んだときに覚え、その札の二度押しの2回目なら true（「くわしく」を開かない。ほかの二度押しと同じ間。D-101 (3)）
// - ui.pick.slot(state, reels, texts)：札の上のリール・結果 .pk-slot[data-state]
// - ui.pick.foot(o)：下の1行 p.pk-st。o：{ chance（％の整数。回しているあいだに開き直したときだけ null）, delta, left（億円） }
// - ui.pick.warn(short, left)：このまま決めると困ることの文 [字]（short：足りなくなる約束の社の id、left：お金の残り）。ui.pick.sub(字, 困ることか)：主ボタンの中の1行 .pk-sub
// - 入らない字は、ui.fitNames(root) が描いたあとに測って幅を詰める（.fitn > .fitn-in。0.8倍まで。全画面の長い名前にも使う）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;
  var DASH = '—';

  function findBy(list, key, id) {
    for (var i = 0; i < list.length; i++) if (list[i][key] === id) return list[i];
    return null;
  }
  // 1行の字。入れ物より長ければ幅を詰める
  function fit(tag, cls, kids) {
    return el(tag, { class: 'fitn ' + cls }, [el('span', { class: 'fitn-in' }, kids)]);
  }

  // ---- 入れ物より長い字の幅を詰める ----
  ui.fitName = function (s) {
    return el('span', { class: 'fitn' }, [el('span', { class: 'fitn-in', 'data-name': 'fit', 'data-sname': s.id, text: s.name })]);
  };
  // 配置の上の幅（小数つき）。札が回ったり縮んだりしている途中（秋の入れかわり・選んだ直後）でも、終わったあとと同じ幅で測るために、
  // 動きの効く getBoundingClientRect は使わない（回455-1：真横を向いた札で幅が0になり、長い名前が詰まらずに切れていた）
  function layoutWidth(node) {
    return parseFloat(getComputedStyle(node).width) || 0;
  }
  // 入れ物（.fitn）より長い名前を、入る幅まで横に詰める。文書に入れたあとに呼ぶ。幅が変わったとき（回転など）も測り直す
  ui.fitNames = function (root) {
    var list = root ? root.querySelectorAll('.fitn') : [];
    var i;
    for (i = 0; i < list.length; i++) if (list[i].firstChild.style.cssText) list[i].firstChild.style.cssText = ''; // 描いたばかりなら触らない（配置のやり直しを減らす）
    var fit = Array.prototype.map.call(list, function (n) {
      var w = layoutWidth(n.firstChild);
      return { w: w, k: w > 0 ? Math.floor(Math.min(1, layoutWidth(n) / w) * 1000) / 1000 : 1 };
    });
    for (i = 0; i < list.length; i++) {
      if (fit[i].k >= 1) continue;
      // 詰めた分だけ、場所も詰める（詰める前の幅が入れ物をはみ出したままにならないように）
      list[i].firstChild.style.cssText = 'transform:scaleX(' + fit[i].k + ');margin-right:' + -fit[i].w * (1 - fit[i].k) + 'px';
    }
  };
  if (globalThis.addEventListener) globalThis.addEventListener('resize', function () { ui.fitNames(document.getElementById('app')); });


  // ---- 名前：1行か、切れのよい所で2行 ----
  var ONE_LINE = 5.5; // この字数（半角は半分）までは1行
  function em(s) {
    var n = 0;
    for (var i = 0; i < s.length; i++) n += s.charCodeAt(i) < 256 ? 0.5 : 1;
    return n;
  }
  function kind(ch) {
    return /[ァ-ヶー]/.test(ch) ? 'kata' : /[ぁ-ん]/.test(ch) ? 'hira' : /[A-Za-z0-9]/.test(ch) ? 'latin' : 'kanji';
  }
  ui.nameLines = function (name) {
    if (em(name) <= ONE_LINE) return [name];
    var tails = Dopa.config.names.group.tail;
    var best = null;
    for (var i = 1; i < name.length; i++) {
      var ch = name.charAt(i);
      if (/[ァィゥェォッャュョヮぁぃぅぇぉっゃゅょー ]/.test(ch)) continue; // 行の頭に来ない字
      var a = kind(name.charAt(i - 1));
      var b = kind(ch);
      // 切れのよい所：空白と「・」のうしろ・グループ名の後ろの言葉の前・字の種類の変わり目（漢字のうしろの送りがなは除く）
      var good = /[ ・]/.test(name.charAt(i - 1)) || tails.indexOf(name.slice(i)) >= 0 || (a !== b && !(a === 'kanji' && b === 'hira'));
      var long = Math.max(em(name.slice(0, i).trim()), em(name.slice(i)));
      var cost = long + (long > 6 ? 1 : 0) + (ch === '・' ? 1.5 : good ? 0 : 2.6);
      if (!best || cost < best.cost) best = { cost: cost, i: i };
    }
    return best ? [name.slice(0, best.i), name.slice(best.i)] : [name];
  };

  // ---- 札の行（items のキー → 見出しと字） ----
  function oku(x) {
    return ui.fmt.money(x).replace('円', '');
  }
  function plus(x) {
    return '+' + Math.round(x * 10) / 10;
  }
  var ITEMS = {
    fest: ['フェス', function (c) { return c.fest.rank + '位 ' + c.fest.crowd + '万人'; }],
    pact: ['協賛', function (c) { return c.pact ? '外すと −' + c.pact.add + '億' : DASH; }],
    genre: ['曲', function (c, s) { return s.genreCard; }],
    gens: ['世代', function (c) { return !c.gens ? DASH : (c.gens.from === c.gens.to ? '' : c.gens.from + '〜') + c.gens.to + '代'; }],
    cost: ['値段', function (c) { return oku(c.cost); }],
    rating: ['予想', function (c) { return (c.boost ? '話題で' : '') + ui.fmt.rating(c.rating); }], // 今年の話題の上乗せは予想に入っている
    hit: ['当たり', function (c) { return c.prob ? Math.round(c.prob * 100) + '%で' + plus(c.value) : 'なし'; }],
    reply: ['返事', function (c) { return c.reply === 100 ? '必ず受ける' : c.held ? '保留中 ' + c.reply + '%' : c.reply + '%で受ける'; }],
  };

  var chose = { id: null, at: 0 }; // 直前に押して選んだ札
  ui.pick = {
    plus: plus,
    chose: function (id) { chose = { id: id, at: ui.notice.now() }; },
    choseAt: function () { return chose.at; },
    // 選んだ直後の二度押しか（指とマウスだけ）
    twice: function (id, e) { return !!e && e.detail > 0 && chose.id === id && ui.notice.tooSoon(chose.at, e); },
    steps: function (v) {
      if (!v.steps) return null;
      return el('ol', { class: 'pk-steps' }, v.steps.map(function (x) {
        return el('li', { class: x.state, 'data-step': x.key, 'data-state': x.state, 'aria-current': x.state === 'now' ? 'step' : null }, [
          el('b', { 'data-nowrap': true, text: x.month }),
          fit('span', '', [x.label]),
        ]);
      }));
    },

    eye: function (v, eye) {
      var at = eye.strong ? eye.title.indexOf(eye.strong) : -1;
      var title = at < 0 ? [eye.title] : [eye.title.slice(0, at), el('em', { text: eye.strong }), eye.title.slice(at + eye.strong.length)];
      var pod = eye.fest && el('div', { class: 'pk-pod' }, [1, 0, 2].map(function (i) {
        var x = eye.fest[i];
        if (!x) return null;
        var s = findBy(v.singers, 'id', x.singerId);
        return el('div', { class: 'p' + x.rank, role: 'img', 'aria-label': x.rank + '位 ' + s.name + ' ' + x.crowd + '万人', 'data-fest': x.singerId }, [
          ui.singerFace(s, { size: 'm' }),
          el('b', {}, [x.rank + '位', el('small', { 'data-nowrap': true, text: x.crowd + '万人' })]),
        ]);
      }));
      return el('div', { class: 'pk-eye e-' + eye.key, 'data-eye': eye.key }, [
        fit('p', 'pk-lead', [eye.lead]),
        fit('h2', 'pk-title', title),
        eye.text ? fit('p', 'pk-text', [eye.text]) : null,
        pod,
        eye.gens && el('div', { class: 'pk-gens' }, eye.gens.map(function (g) {
          return el('span', { class: g.state === 'ok' ? null : 'no', 'data-gen': g.key }, [el('b', { 'data-nowrap': true, text: g.label + (g.state === 'ok' ? '✓' : '') })]);
        })),
      ]);
    },

    row: function (o, kids) {
      return el('section', { class: 'pk-row' + (o.one ? ' one' : ''), 'data-row': o.key }, [
        el('h3', {}, [el('span', { 'data-nowrap': true, text: o.label }), fit('small', '', [o.note])]),
        el('div', { class: 'pk-cards' }, kids),
      ]);
    },

    card: function (v, c, items, o) {
      var s = findBy(v.singers, 'id', c.singerId);
      var r = c.reason;
      var mark = s.retiring ? ['retiring', '引', '退'] : c.rookie ? ['rookie', '初', '出場'] : null;
      var lines = ui.nameLines(s.name);
      var attrs = {
        class: 'pk-card' + (r.star ? ' star' : '') + (o.picked ? ' on' : '') + (o.cls ? ' ' + o.cls : ''),
        'data-singer': s.id,
        'data-reason': r.key,
        'data-star': r.star ? '1' : null,
        type: o.onclick ? 'button' : null,
        'aria-pressed': o.onclick ? String(!!o.picked) : null,
        onclick: o.onclick,
      };
      Object.keys(o.attrs || {}).forEach(function (k) { attrs[k] = o.attrs[k]; });
      return el(o.onclick ? 'button' : 'div', attrs, [
        el('span', { class: 'pk-hd' }, [
          el('span', { class: 'pk-face' }, [
            ui.singerFace(s, { size: 'm' }),
            mark ? el('span', { class: 'pk-new' + (r.lit.indexOf(mark[0]) >= 0 ? ' hl' : ''), 'data-item': mark[0], 'data-nowrap': true }, [mark[1], el('span', { text: mark[2] })]) : null,
          ]),
          el('span', { class: 'pk-nm', 'data-sname': lines.length > 1 ? s.id : null }, lines.map(function (t) {
            return el('span', { class: 'fitn' }, [el('span', { class: 'fitn-in', 'data-name': 'fit', 'data-sname': lines.length > 1 ? null : s.id, text: t })]);
          })),
        ]),
        fit('span', 'pk-why', [(r.star ? '★' : '') + r.text]),
      ].concat(items.map(function (k) {
        return el('span', { class: 'pk-in' + (r.lit.indexOf(k) >= 0 ? ' hl' : ''), 'data-item': k }, [
          el('span', { class: 'k', 'data-nowrap': true, text: ITEMS[k][0] }),
          fit('span', 'v', [ITEMS[k][1](c, s)]),
        ]);
      }), [o.picked ? el('span', { class: 'pk-ok', 'aria-hidden': 'true', text: '✓' }) : null]));
    },

    // state：spin・reach・win・big・miss・rest。texts：[{ cls, text }]
    slot: function (state, reels, texts) {
      return el('span', { class: 'pk-slot', 'data-state': state }, [reels.length ? el('span', { class: 'pk-reels', 'aria-hidden': 'true' }, reels) : null].concat(texts.map(function (t) {
        return el(t.big ? 'strong' : 'span', { 'data-nowrap': true, text: t.text });
      })));
    },

    warn: function (short, left) {
      var two = short.length && left < 0; // 両方なら、幅320 でも1行に入る短い形
      return (!short.length ? [] : [short.length > 1 ? short.length + '社との約束を守れなくなる' : '約束の「' + ui.bindLabel(short[0], 'castCount') + '」に足りな' + (two ? 'い' : 'くなる')])
        .concat(left < 0 ? 'すぐケチ進行' + (two ? '' : 'になる') : []);
    },
    sub: function (text, warn) {
      return el('small', { class: 'pk-sub' + (warn ? ' warn' : ''), 'data-warn': warn ? '1' : null, 'data-nowrap': true, text: text });
    },

    // 替えたときの差は、画面に出ている整数どうしの差（12.12）
    foot: function (o) {
      var d = o.delta;
      return el('p', { class: 'pk-st', role: 'status' }, [
        el('span', { 'data-nowrap': true }, [
          '目標に届く見込み ',
          el('strong', { 'data-chance': o.chance === null ? '' : String(o.chance), text: o.chance === null ? DASH : o.chance + '%' }),
          d ? el('em', { class: d > 0 ? 'up' : 'dn', 'data-delta': String(d), text: (d > 0 ? '+' : '−') + Math.abs(d) }) : null,
        ]),
        el('span', { 'data-nowrap': true }, ['残り ', el('strong', { class: o.left < 0 ? 'neg' : null, 'data-left': '1', text: ui.fmt.money(o.left) })]),
      ]);
    },
  };
})();
