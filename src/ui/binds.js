// スポンサーの縛りの見せ方（T-713。企画書15.6・16.6・16.7、docs/api.md 12.5。決まりは src/engine/binds.js）。画面に共通の部品。
// 縛りは「短い印（指名・出演・禁止）＋ ひと言」。長い説明は書かず、指名の歌手はほかの画面と同じ共通の印（ui.singerTag）とシートで見せる。
// 破ったか・守れているかはエンジンが決める：ここは view の行（sponsor.options[].binds・policy.binds）の値を並べるだけ。
// 呼び名（「演歌・歌謡曲」など）と社の名前は config.sponsor.options から引く（枠の札と同じく、変わらない字）。
//
// - ui.nomineeChip(sponsorId, full)：指名の札 span.sg-nominee[data-nominee="<社の id>"]。字は「指名」、full なら「○○の指名」。社がなければ null
//     歌手の印に付けるとき：ui.singerTag(s, { nominee: true | 'full' })（singer.nominatedBy を見る。src/ui/singer.js）
// - ui.nomineeLine(v, { sponsorId, singerId, slot }, extra)：指名の1行＝札・歌手（狭い形の印と名前）・枠（「枠は自由」も）。extra はうしろに足す要素
// - ui.slotNominee(v, singerId)：枠を求められた指名の行（policy.binds の1つ）。曲順の行の「指名」の札に使う（枠が自由・off なら null＝札を出さない）
// - ui.bindLine(kind, body)：印つきの1行 span.bd[data-bind="<縛りのキー>"]
// - ui.bindBar(v, phase, opts)：いまの方針の縛り（view.policy.binds）の帯 div.bd-bar。phase の画面に効く行だけ（省くと全部）。なければ null
//     出演の要求は「演歌・歌謡曲 2/3組」（count / value。足りれば ✓）、問われなくなった指名（off）は offText。
//     opts.offOnly：問われなくなった指名の行だけ（打診。出演の要求は見出しの ui.demandLine にある）。opts.openOnly：まだ果たしていない行だけ（年の進行）
// 今年の方針（T-610・T-611。企画書15.5、docs/api.md 11.2 (q5)）。字は view.policy.line を区切りで分けて並べるだけ：
// - ui.policyParts(v)：line を分けた [{ key: 'theme'|'host'|'target', label, value, big }]。big は企画の大きい字（line では（）の中。決まる前は null）
// - ui.policyBox(v)：年の進行の箱（.pl-box。T-726）。1段目に今年の空気と約束、2段目に企画（大きい字は金の札）と司会、まだ果たしていない約束だけ3段目から。
//     目標は日付の下（ui.policyTarget。行を増やさないため）
// - ui.policyLine(v, keys)：1行の形（.pl-line。長ければ ui.fitNames が字の幅を詰める）。keys を渡すと、その部品だけ
// - ui.policyTheme(v)：企画の名前だけの札（打診の見出し。決まる前は null）
// - ui.bindLabel(sponsorId, key)：縛りの呼び名（出演の要求の「演歌・歌謡曲」）。なければ null
// - ui.demandLine(demands, short)：出演の要求の1行（出演交渉・打診の見出しの2行目。T-719）
// - ui.nomineeText(v, singerId)：シートの「指名」の行の字（なければ null）
// 縛りを破る操作の前と後（T-714。企画書15.6）。何を破るか・いくら減るか・残りは、どれも view の breaks と leftAfterBreaks のまま：
// - ui.breakBox(v, breaks, left)：押す前の知らせの箱 div.br[data-breaks="<社の数>"]。「このままだと○○が撤退し、予算が○億円減ります（残り ○億円）」と、
//     破ることになる約束（1社1行）。breaks が空なら null。ui.breakDock(box) は、並びを動かさずに重ねて出す台（高さ0。下の端が、台を置いた所）
// - ui.breakRow(label, breaks, paint)：主ボタンの行（paint(ボタン) は字の下に足すもの。字が変わるたびに呼ぶ）。breaks が空なら ui.primaryRow のまま（1タップ）、あれば2回押し（data-confirm。1回目は字と色が
//     変わるだけ、すぐの二度押しは ui.notice.tooSoon で受けない、ほかを押すとやめる）。ui.breakAsk は自己テストが読む
// - ui.breakRun(action)：確定を出して画面を替える（ui.run と同じ）。降りた社は ui.run が ui.brokenNews.note に渡して覚える。年の進行（screen-year.js）が入ったときに
//     ui.brokenNews.take(year) で受け取り、知らせの箱に1回だけ出す（間にケチ進行の画面が入っても残る）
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
    return ui.bindLabel(b.sponsorId, b.key) || b.text;
  }
  ui.bindLabel = function (sponsorId, key) {
    var x = findBy(sponsorOf(sponsorId).binds, 'key', key);
    return x ? x.label : null;
  };

  ui.nomineeChip = function (sponsorId, full) {
    var sp = sponsorId ? sponsorOf(sponsorId) : null;
    return sp ? el('span', { class: 'sg-nominee', 'data-nominee': sp.id, 'data-nowrap': true, text: (full ? sp.name + 'の' : '') + KIND.nominate }) : null;
  };

  // いまの方針で、その枠にいることまで約束した指名（枠は自由の指名と、問われなくなった指名（off）は入れない）。なければ null
  ui.slotNominee = function (v, singerId) {
    return v.policy.binds.filter(function (b) { return b.key === 'nominate' && b.singerId === singerId && b.slot && !b.off; })[0] || null;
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

  // もう気にしなくてよい約束か：出演の要求は足りた、指名は声がけした（か、問われなくなった）、演出の禁止は選べないので破りようがない
  function kept(v, b) {
    if (b.key === 'castCount') return b.count >= b.value;
    return b.key !== 'nominate' || b.off || !!findBy(v.singers, 'id', b.singerId).booked;
  }

  var POLICY_KEYS = ['theme', 'host', 'target'];
  ui.policyParts = function (v) {
    var texts = v.policy.line.split(Dopa.config.plan.policyTexts.sep);
    return texts.map(function (t, i) {
      var m = /^([^：\s]+)[：\s](.+)$/.exec(t) || [t, null, t];
      var key = i === 0 ? POLICY_KEYS[0] : i === texts.length - 1 ? POLICY_KEYS[2] : POLICY_KEYS[1];
      var tail = key === 'theme' && v.policy.theme ? '（' + v.policy.theme.big + '）' : '';
      var cut = tail && m[2].slice(-tail.length) === tail;
      return { key: key, label: m[1], value: cut ? m[2].slice(0, -tail.length) : m[2], big: cut ? v.policy.theme.big : null };
    });
  };
  // fit：値の字を、入る幅まで詰めてよい
  function policyPart(v, p, fit) {
    return el('span', { class: 'pl pl-' + p.key, 'data-policy': p.key }, [
      p.label ? el('span', { class: 'pl-k', 'data-nowrap': true, text: p.label }) : null,
      fit ? el('strong', { class: 'pl-v fitn' }, [el('span', { class: 'fitn-in', 'data-nowrap': true, text: p.value })]) : el('strong', { class: 'pl-v', 'data-nowrap': true, text: p.value }),
      p.big ? ui.planBig(v.policy.theme) : null,
    ]);
  }
  ui.policyBox = function (v) {
    var parts = ui.policyParts(v);
    var open = ui.bindBar(v, null, { openOnly: true });
    return el('section', { class: 'pl-box', 'aria-label': '今年の方針' }, [
      ui.airStrip(v, v.policy.binds.length ? el('span', { class: 'pl-bind' + (open ? '' : ' ok'), 'data-kept': open ? '0' : '1', 'data-nowrap': true, text: open ? '約束 まだ' : '約束 ✓' }) : null),
      el('div', { class: 'pl-row' }, parts.filter(function (p) { return p.key !== 'target'; }).map(function (p) { return policyPart(v, p, true); })),
      open,
    ]);
  };
  ui.policyTarget = function (v) {
    return policyPart(v, ui.policyParts(v).filter(function (p) { return p.key === 'target'; })[0]);
  };
  ui.policyLine = function (v, keys) {
    var parts = ui.policyParts(v).filter(function (p) { return !keys || keys.indexOf(p.key) >= 0; });
    return el('p', { class: 'pl-line fitn', 'aria-label': '今年の方針' }, [
      el('span', { class: 'fitn-in' }, parts.map(function (p) { return policyPart(v, p); })),
    ]);
  };
  ui.policyTheme = function (v) {
    return v.policy.theme ? el('strong', { class: 'pl-chip', 'data-policy': 'theme', 'data-nowrap': true, text: v.policy.theme.name }) : null;
  };

  ui.bindBar = function (v, phase, opts) {
    var rows = v.policy.binds.filter(function (b) {
      if (phase && b.screens.indexOf(phase) < 0) return false;
      if (opts && opts.openOnly && kept(v, b)) return false;
      return !(opts && opts.offOnly && !(b.key === 'nominate' && b.off));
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

  // 出演の要求（view の booking.demands・offer.demands）の1行。無ければ null。ok が false の社があれば、その社だけを short の字で知らせる
  ui.demandLine = function (list, short) {
    if (!list.length) return null;
    var bad = list.filter(function (d) { return !d.ok; });
    return el('p', { class: 'bk-sub bk-demand' + (bad.length ? ' bad' : ''), 'data-demand-ok': bad.length ? '0' : '1' }, [
      el('span', { class: 'bd-kind', 'data-nowrap': true, text: '約束' }),
    ].concat((bad.length ? bad : list).map(function (d) {
      var full = d.count >= d.value;
      return el('span', { class: 'bk-dm' + (full ? ' ok' : ''), 'data-demand': d.sponsorId, 'data-nowrap': true }, [
        ui.bindLabel(d.sponsorId, 'castCount') + ' ',
        el('strong', { text: d.count + '/' + d.value + '組' }),
        full ? el('span', { class: 'bk-dm-ok', text: '✓' }) : null,
      ]);
    }), bad.length ? [el('strong', { class: 'bk-short', 'data-nowrap': true, text: short })] : []));
  };

  function sum(breaks) {
    return breaks.reduce(function (a, x) { return a + x.amount; }, 0);
  }
  // 破ることになる約束の1行：印（指名・出演）と縛りの文。出演の要求は、いま何組か（policy.binds の count）も
  function brokenLine(v, x) {
    var b = v.policy.binds.filter(function (y) { return y.sponsorId === x.sponsorId && y.key === x.bindKey; })[0];
    return ui.bindLine(x.bindKey, [el('span', { class: 'bd-text', text: x.text + (b && b.key === 'castCount' ? '（いま' + b.count + '組）' : '') })], 'br-line');
  }
  ui.breakBox = function (v, breaks, left) {
    if (!breaks.length) return null;
    var phrase = function (kids, cls) { return el('span', { class: 'phrase' + (cls || '') }, kids); };
    var over = left < 0;
    return el('div', { class: 'br', role: 'note', 'data-breaks': String(breaks.length) }, [
      el('p', { class: 'br-head' }, [phrase(['このままだと'])].concat(
        breaks.map(function (x, i) { return phrase([el('strong', { class: 'br-name', 'data-broken': x.sponsorId, text: x.name }), i < breaks.length - 1 ? 'と' : 'が']); }),
        [
          phrase(['撤退し、']),
          phrase(['予算が', el('strong', { class: 'br-amount', text: ui.fmt.money(sum(breaks)) }), '減ります'], ' br-cost'),
          phrase(['（残り ', el('strong', { class: 'br-left' + (over ? ' neg' : ''), text: ui.fmt.money(left) }), over ? el('span', { class: 'br-cut', text: '→ケチ進行' }) : null, '）']),
        ])),
    ].concat(breaks.map(function (x) { return brokenLine(v, x); })));
  };
  ui.breakDock = function (box) {
    return box ? el('div', { class: 'br-dock' }, [box]) : null;
  };

  // 縛りを破る確定の2回押し。at：1回目の時刻、b：1回目を押したボタン（描き直せば消える）
  var ask = { at: 0, b: null };
  function setAsk(b, on, label, paint) {
    ask.b = on ? b : null;
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
    b.textContent = on ? 'もう一度押す' : label;
    if (paint) paint(b);
    b.closest('.screen').classList.toggle('br-asking', on);
  }
  ui.breakAsk = {
    on: function () { return !!ask.b && ask.b.isConnected; },
    at: function () { return ask.at; },
  };
  ui.breakRow = function (label, breaks, paint) {
    var go = ui.findAction('proceed');
    var row = breakRow(label, breaks, paint, go);
    if (paint) paint(row.querySelector('button'));
    return row;
  };
  function breakRow(label, breaks, paint, go) {
    if (!breaks.length) return ui.primaryRow(label, go);
    return ui.primaryRow(label, go, {
      'data-confirm': true,
      'aria-pressed': 'false',
      onclick: function (e) {
        var b = e.currentTarget;
        if (ask.b !== b) {
          e.stopPropagation(); // 下の「ほかを押すとやめる」に、このタップを届けない
          ask.at = ui.notice.now();
          setAsk(b, true, label, paint);
          b.closest('.screen').addEventListener('click', function () { if (ask.b === b) setAsk(b, false, label, paint); }, { once: true });
          return;
        }
        if (ui.notice.tooSoon(ask.at, e)) return e.stopPropagation(); // 1回目の二度押しでは決めない
        ask.b = null;
        ui.breakRun(go);
      },
    });
  }

  // 降りた社の知らせ（年の進行に入るまで覚える）：{ year, items: [イベント sponsorBroken] }
  var gone = null;
  ui.onNewGame(function () {
    gone = null;
    ask.b = null;
  });
  ui.breakRun = function (action) {
    ui.run(action);
  };
  ui.brokenNews = {
    // 操作の戻り r に降りた社があれば覚える（ui.run が呼ぶ。出演交渉では、降りるのは2回押しのあとの2回目の proceed。T-718）
    note: function (year, r) {
      var items = r ? r.events.filter(function (e) { return e.type === 'sponsorBroken'; }) : [];
      if (items.length) gone = { year: year, items: items };
    },
    take: function (year) {
      var g = gone;
      gone = null;
      return g && g.year === year ? g.items : [];
    },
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

  // 見本の決まった操作（ui.drive の pick。T-726）：企画会議で、その企画が出ていれば選んで進む（司会は開いたときのおすすめのまま）。出ていない年は
  // いつもの進め方。ほんとうに選べたかは、呼んだ側が view.policy.theme で見る
  ui.planWith = function (id) {
    return function (state, acts) {
      if (state.phase !== 'plan') return null;
      var t = Dopa.engine.view(state).plan.themes.filter(function (x) { return x.id === id; })[0];
      if (!t) return null;
      return acts.filter(function (a) { return t.picked ? a.type === 'proceed' : a.type === 'pickTheme' && a.theme === id; })[0] || null;
    };
  };
  // その企画の年の phase に着いた最初のシード（year 年目。ok(view) があれば、それにも合う）
  ui.planPreset = function (seed, tries, id, phase, year, ok) {
    for (var s = seed; s < seed + tries; s++) {
      ui.newGame(s);
      if (!ui.drive(ui.at(phase, year), ui.planWith(id))) continue;
      var v = Dopa.engine.view(ui.app.state);
      if (v.policy.theme.id === id && (!ok || ok(v))) return true;
    }
    return false;
  };

  // 見本 booking:breaks・year:broken：指名のある社の全部と契約した1年目の出演交渉で、指名の歌手を外す。枠を求められた指名の歌手の行では、
  // 代わりに同じ行のほかの札を選ぶ（どちらも破ることになる）。ok(view.booking) に合う最初のシード
  ui.breakNominees = function (seed, tries, ok) {
    var toggle = function (id) { ui.act(ui.findAction('toggleCandidate', 'singerId', id)); };
    for (var s = seed; s < seed + tries; s++) {
      ui.newGame(s);
      if (!ui.drive(ui.at('booking', 1), ui.signWith(function (o) { return !!o.nominee; }))) continue;
      Dopa.engine.view(ui.app.state).policy.binds.forEach(function (b) {
        if (b.key !== 'nominate') return;
        var row = Dopa.engine.view(ui.app.state).booking.rows.filter(function (r) { return !!findBy(r.cards, 'singerId', b.singerId); })[0];
        if (findBy(row.cards, 'singerId', b.singerId).picked) toggle(b.singerId);
        var other = row.cards.filter(function (c) { return !c.picked && !c.nominatedBy; })[0];
        if (b.slot && other) toggle(other.singerId);
      });
      ui.app.events = [];
      if (ok(Dopa.engine.view(ui.app.state).booking)) return true;
    }
    return false;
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
