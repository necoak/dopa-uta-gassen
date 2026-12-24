// スポンサーの縛りの見せ方（T-713。企画書15.6・16.6・16.7、docs/api.md 12.5。決まりは src/engine/binds.js）。画面に共通の部品。
// 縛りは「短い印（指名・出演・禁止）＋ ひと言」。長い説明は書かず、指名の歌手はほかの画面と同じ共通の印（ui.singerTag）とシートで見せる。
// 破ったか・守れているかはエンジンが決める：ここは view の行（sponsor.options[].binds・policy.binds）の値を並べるだけ。
// 呼び名（「演歌・歌謡曲」など）と社の名前は config.sponsor.options から引く（枠の札と同じく、変わらない字）。
//
// - ui.nomineeChip(sponsorId, full)：指名の札 span.sg-nominee[data-nominee="<社の id>"]。字は「指名」、full なら「○○の指名」。社がなければ null
//     歌手の印に付けるとき：ui.singerTag(s, { nominee: true | 'full' })（singer.nominatedBy を見る。src/ui/singer.js）
// - ui.nomineeLine(v, { sponsorId, singerId, slot }, extra)：指名の1行＝札・歌手（狭い形の印と名前）・枠（「枠は自由」も）。extra はうしろに足す要素
// - ui.bindLine(kind, body)：印つきの1行 span.bd[data-bind="<縛りのキー>"]
// - ui.bindBar(v, phase, opts)：いまの方針の縛り（view.policy.binds）の帯 div.bd-bar。phase の画面に効く行だけ（省くと全部）。なければ null
//     出演の要求は「演歌・歌謡曲 2/3組」（count / value。足りれば ✓）、問われなくなった指名（off）は offText。
//     opts.quiet：札を付けた歌手がその画面にいるとき、問われている指名の行を省く（打診：声がけ済みの升に「指名」の札がある）
// - ui.nomineeText(v, singerId)：シートの「指名」の行の字（なければ null）
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;
  var el = ui.el;

  var KIND = { nominate: '指名', castCount: '出演', stageBan: '禁止' };

  function findBy(list, key, id) {
    for (var i = 0; i < (list || []).length; i++) if (list[i][key] === id) return list[i];
    return null;
  }
  function sponsorOf(id) {
    return findBy(Dopa.config.sponsor.options, 'id', id);
  }
  // 出演の要求の呼び名（「演歌・歌謡曲」）
  function castLabel(b) {
    var x = findBy(sponsorOf(b.sponsorId).binds, 'key', b.key);
    return x ? x.label : b.text;
  }

  ui.nomineeChip = function (sponsorId, full) {
    var sp = sponsorId ? sponsorOf(sponsorId) : null;
    return sp ? el('span', { class: 'sg-nominee', 'data-nominee': sp.id, 'data-nowrap': true, text: (full ? sp.name + 'の' : '') + KIND.nominate }) : null;
  };

  ui.bindLine = function (key, body, cls) {
    return el('span', { class: 'bd bd-' + key + (cls ? ' ' + cls : ''), 'data-bind': key }, [
      el('span', { class: 'bd-kind', 'data-nowrap': true, text: KIND[key] || key }),
    ].concat(body));
  };

  function slotText(key) {
    var slot = key ? findBy(Dopa.config.booking.slots, 'key', key) : null;
    return slot ? '→' + slot.short : '枠は自由';
  }
  function slotSpan(key) {
    return el('span', { class: 'bd-slot', 'data-slot-key': key || '', 'data-nowrap': true, text: slotText(key) });
  }

  ui.nomineeLine = function (v, n, extra) {
    var s = findBy(v.singers, 'id', n.singerId);
    return ui.bindLine('nominate', [
      ui.singerTag(s, { narrow: true }),
      el('strong', { class: 'bd-name', 'data-name': 'clip', 'data-sname': s.id, text: s.name }),
    ].concat(extra || slotSpan(n.slot)));
  };

  ui.bindBar = function (v, phase, opts) {
    var rows = v.policy.binds.filter(function (b) {
      if (phase && b.screens.indexOf(phase) < 0) return false;
      return !(opts && opts.quiet && b.key === 'nominate' && !b.off);
    });
    if (!rows.length) return null;
    var casts = rows.filter(function (b) { return b.key === 'castCount'; });
    var lines = rows.filter(function (b) { return b.key !== 'castCount'; }).map(function (b) {
      if (b.key !== 'nominate') return ui.bindLine(b.key, [el('span', { class: 'bd-text', text: b.text })]);
      if (b.off) return ui.nomineeLine(v, b, [el('span', { class: 'bd-off', 'data-off': b.singerId, text: b.offText })]);
      // 声がけが済んで、まだ行がある＝守れている（破れば、その場で社が降りて行ごと消える）
      var s = findBy(v.singers, 'id', b.singerId);
      var slot = slotSpan(b.slot);
      if (s.booked) slot.appendChild(el('span', { class: 'bd-num ok', text: '✓' }));
      return ui.nomineeLine(v, b, [slot]);
    });
    // 出演の要求は2社ぶんでも「出演」の印は1つにして、1行に並べる
    if (casts.length) {
      lines.push(ui.bindLine('castCount', casts.map(function (b) {
        var ok = b.count >= b.value;
        return el('span', { class: 'bd-cast', 'data-sponsor-of': b.sponsorId, 'data-nowrap': true }, [
          castLabel(b) + ' ',
          el('strong', { class: 'bd-num' + (ok ? ' ok' : ''), 'data-count': String(b.count) }, [b.count + '/' + b.value, el('span', { class: 'bd-unit', text: '組' }), ok ? el('span', { class: 'bd-ok', text: '✓' }) : null]),
        ]);
      })));
    }
    return el('div', { class: 'bd-bar', role: 'group', 'aria-label': 'スポンサーとの約束' }, lines);
  };

  // 見本の決まった操作（ui.drive の pick）：スポンサー営業で、want(options の1社) が真の社だけを選んだ形にして進む（上限まで。並びの先から）
  ui.signWith = function (want) {
    return function (state, acts) {
      if (state.phase !== 'sponsor') return null;
      var sp = Dopa.engine.view(state).sponsor;
      var ids = sp.options.filter(want).slice(0, sp.max).map(function (o) { return o.id; });
      var next = sp.options.filter(function (o) { return o.picked && ids.indexOf(o.id) < 0; })[0] || sp.options.filter(function (o) { return !o.picked && ids.indexOf(o.id) >= 0; })[0];
      return acts.filter(function (a) { return next ? a.type === 'toggleSponsor' && a.sponsor === next.id : a.type === 'proceed'; })[0] || null;
    };
  };

  // スポンサー営業のあいだは契約の前なので sponsor.options から、あとは policy.binds から引く
  ui.nomineeText = function (v, singerId) {
    var rows = v.sponsor
      ? v.sponsor.options.map(function (o) { return o.nominee ? { sponsorId: o.id, singerId: o.nominee.singerId, slot: o.nominee.slot, before: !o.picked } : null; }).filter(Boolean)
      : v.policy.binds.filter(function (b) { return b.key === 'nominate'; });
    var b = findBy(rows, 'singerId', singerId);
    if (!b) return null;
    var slot = b.slot ? findBy(Dopa.config.booking.slots, 'key', b.slot) : null;
    return sponsorOf(b.sponsorId).name + '：' + (b.off ? b.offText : (b.before ? '契約すると、' : '') + (slot ? slot.label + 'に声がけする約束' : '声がけする約束（枠は自由）'));
  };
})();
