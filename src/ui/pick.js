// 歌手選びの共通部品（T-737。企画書16.12「歌手選びを1年に分ける」、docs/api.md 12.12、見本 docs/mock/singer-pick-4.html。D-093）。
// 5月・8月・9月の出演交渉（screen-booking.js）と10月の打診（T-738）が使う。上から 4つの帯 → 今回の視点 → 行と札 → 下の1行。
// 出す中身は view のまま（steps・eye・items・card の reason と数）。どれが★か、どの行が光るかも view が決める。見た目は src/styles/pick.css。
//
// - ui.pick.steps(v)：4つの帯 ol.pk-steps（li[data-step][data-state]）。booking と offer のほかは null
// - ui.pick.eye(v, eye)：今回の視点 .pk-eye[data-eye]。eye.fest があれば1〜3位の台、eye.gens があれば7世代の升（ok でない世代が金色）
// - ui.pick.row(o, kids)：行 section.pk-row[data-row]。o：{ key, label, note, one（1行だけの回。札を大きく） }
// - ui.pick.card(v, card, items, o)：札 .pk-card[data-singer]（顔・名前・理由・items の全部）。o：{ picked, onclick, cls, attrs }。
//     onclick がなければ押せない札（div。スロットのあいだは、どこを押しても画面が受けるように button にしない）。
//     色が付くのは理由（.pk-why）と reason.lit の行（.pk-in.hl）だけ。reason.star なら金色と「★」、ほかはうすい青。初出場は顔の隅の印（.pk-new。小さな札では「初」、1行だけの回の大きな札では「初出場」）
// - ui.pick.slot(state, reels, texts)：札の上のリール・結果 .pk-slot[data-state]
// - ui.pick.foot(o)：下の1行 p.pk-st。o：{ chance（％の整数か null）, delta, left（億円） }
// - 入らない字は、ui.fitNames が幅を詰める（.fitn。0.8倍まで）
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
  function genreName(s) {
    var g = findBy(Dopa.config.genres, 'key', s.genre);
    return s.genreCard || (g && g.card) || s.genreLabel;
  }
  function oku(x) {
    return ui.fmt.money(x).replace('円', '');
  }
  function plus(x) {
    return '+' + Math.round(x * 10) / 10;
  }
  var ITEMS = {
    fest: ['フェス', function (c) { return c.fest ? c.fest.rank + '位 ' + c.fest.crowd + '万人' : DASH; }],
    pact: ['協賛', function (c) { return c.pact ? '外すと −' + c.pact.add + '億' : DASH; }],
    genre: ['曲', function (c, s) { return genreName(s); }],
    gens: ['世代', function (c) { return !c.gens ? DASH : (c.gens.from === c.gens.to ? '' : c.gens.from + '〜') + c.gens.to + '代'; }],
    cost: ['値段', function (c) { return oku(c.cost); }],
    rating: ['予想', function (c) { return ui.fmt.rating(c.rating); }],
    hit: ['当たり', function (c) { return c.prob ? Math.round(c.prob * 100) + '%で' + plus(c.value) : 'なし'; }],
    reply: ['返事', function (c) { return c.reply + '%で受ける'; }],
  };

  ui.pick = {
    plus: plus,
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
          return el('span', { class: g.state === 'ok' ? null : 'no', 'data-gen': g.key, 'data-nowrap': true, text: g.label + (g.state === 'ok' ? '✓' : '') });
        })),
      ]);
    },

    row: function (o, kids) {
      return el('section', { class: 'pk-row' + (o.one ? ' one' : ''), 'data-row': o.key }, [
        el('h3', {}, [el('span', { 'data-nowrap': true, text: o.label }), el('small', { 'data-nowrap': true, text: o.note })]),
        el('div', { class: 'pk-cards' }, kids),
      ]);
    },

    card: function (v, c, items, o) {
      var s = findBy(v.singers, 'id', c.singerId);
      var r = c.reason;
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
            c.rookie ? el('span', { class: 'pk-new' + (r.lit.indexOf('rookie') >= 0 ? ' hl' : ''), 'data-item': 'rookie', 'data-nowrap': true }, ['初', el('span', { text: '出場' })]) : null,
          ]),
          el('span', { class: 'pk-nm', 'data-sname': lines.length > 1 ? s.id : null }, lines.map(function (t) {
            return el('span', { class: 'fitn' }, [el('span', { class: 'fitn-in', 'data-name': 'fit', 'data-sname': lines.length > 1 ? null : s.id, text: t })]);
          })),
        ]),
        fit('span', 'pk-why', [(r.star ? '★' : '') + r.text]),
      ].concat(items.filter(function (k) { return !!ITEMS[k]; }).map(function (k) {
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
