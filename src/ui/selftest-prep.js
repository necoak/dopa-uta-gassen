// 画面 stage・guest の自己テスト（T-206。UC1）。検査用の1枚 dist/index.test.html にだけ入る。
(function () {
  'use strict';
  var Dopa = globalThis.Dopa;
  var ui = Dopa.ui;

  function view() {
    return Dopa.engine.view(ui.app.state);
  }

  // 要素が表示領域に入っていて、.scroll の箱の中なら箱の見えている範囲にも入っているか（箱で隠れた行は見えていない）
  function shown(node) {
    var r = node.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return false;
    if (r.top < -1 || r.bottom > window.innerHeight + 1) return false;
    var box = node.parentElement && node.parentElement.closest('.scroll');
    if (box) {
      var b = box.getBoundingClientRect();
      if (r.bottom <= b.top + 1 || r.top >= b.bottom - 1) return false;
    }
    return true;
  }

  // いちばん下の行のボタン（押せないもの＝disabled も入れる。.scroll の箱で隠れた行は入れない）
  function lowestRow(root) {
    var list = [];
    var low = null;
    var nodes = root.querySelectorAll('button');
    for (var i = 0; i < nodes.length; i++) {
      if (!shown(nodes[i])) continue;
      var bottom = nodes[i].getBoundingClientRect().bottom;
      list.push({ node: nodes[i], bottom: bottom });
      if (low === null || bottom > low) low = bottom;
    }
    return list.filter(function (x) { return x.bottom >= low - 1; }).map(function (x) { return x.node; });
  }

  ['stage', 'guest'].forEach(function (name) {
    ui.registerSelfTest(name + '：主ボタンがいちばん下にある', function (ctx) {
      var low = lowestRow(ctx.root);
      if (!low.length) return 'ボタンがない';
      var p = low.filter(function (b) { return b.hasAttribute('data-primary'); });
      return (p.length === 1 && low.length === 1) || 'いちばん下の行が主ボタンだけではない（' + low.length + '個、主ボタン ' + p.length + '個）';
    }, { screen: name });
  });

  // ---- stage ----
  ui.registerSelfTest('stage：選べない演出の数が canPick false の数と同じ', function (ctx) {
    var st = view().stage;
    var want = st.options.filter(function (o) { return !o.canPick; }).length;
    var cards = ctx.root.querySelectorAll('[data-stage]');
    if (cards.length !== st.options.length) return '演出のボタンが ' + cards.length + ' 個（view は ' + st.options.length + '）';
    var off = 0;
    for (var i = 0; i < cards.length; i++) if (cards[i].disabled) off++;
    return off === want ? { ok: true, detail: '押せない ' + off + ' 個' } : '押せないボタンが ' + off + ' 個（canPick false は ' + want + '）';
  }, { screen: 'stage' });

  ui.registerSelfTest('stage：選んでいるもの・選んだあとの残りが view と合い、決めて先へが押せる', function (ctx) {
    var st = view().stage;
    var bad = [];
    st.options.forEach(function (o) {
      var c = ctx.root.querySelector('[data-stage="' + o.id + '"]');
      if (!c || (c.getAttribute('aria-pressed') === 'true') !== o.picked) bad.push(o.id);
    });
    var rest = ctx.root.querySelector('.st-rest-num');
    if (!rest || rest.textContent.indexOf(ui.fmt.money(st.restAfter)) < 0) bad.push('残り');
    var b = ctx.root.querySelector('[data-primary]');
    if (!b || b.disabled) bad.push('決めて先へが押せない');
    return bad.length ? bad.join('、') : { ok: true, detail: '残り ' + rest.textContent };
  }, { screen: 'stage' });

  // T-306（宿題 H-035 の (2)）：買えない演出（選んでいなくて canPick false）にだけ「予算が足りない」が付く
  ui.registerSelfTest('stage：「予算が足りない」は買えない演出にだけ付く', function (ctx) {
    var st = view().stage;
    var bad = [];
    var short = 0;
    st.options.forEach(function (o) {
      var c = ctx.root.querySelector('[data-stage="' + o.id + '"]');
      var has = !!(c && c.querySelector('.pick-short'));
      if (has) short++;
      if (has !== (!o.picked && !o.canPick && !o.banned)) bad.push(o.id);
    });
    if (ctx.params && ctx.params.preset === 'poor' && short === 0) bad.push('見本 poor なのに「予算が足りない」がない');
    return bad.length ? bad.join('、') : { ok: true, detail: '予算が足りない ' + short + ' 個' };
  }, { screen: 'stage' });

  // T-713（企画書15.6）：スポンサーの縛りで使えない演出（banned）は押せず、理由（banReason）が出る。ほかの演出には出ない
  ui.registerSelfTest('stage：禁止の演出にだけ理由（view の banReason）が出て、押せない（見本 banned では1つ以上）', function (ctx) {
    var st = view().stage;
    var n = 0;
    for (var i = 0; i < st.options.length; i++) {
      var o = st.options[i];
      var c = ctx.root.querySelector('[data-stage="' + o.id + '"]');
      var why = c.querySelector('[data-ban]');
      if ((why ? why.textContent : null) !== (o.banned ? o.banReason : null)) return o.id + ' の理由が「' + (why && why.textContent) + '」（view は「' + o.banReason + '」）';
      if (!o.banned) continue;
      n++;
      if (!c.disabled || c.querySelector('.bd-kind').textContent !== '禁止') return o.id + ' が押せるか、「禁止」の印がない';
      if (Number(getComputedStyle(c).opacity) < 1) return o.id + ' の理由が薄い';
    }
    if (ctx.params && ctx.params.preset === 'banned' && !n) return '見本 banned なのに禁止の演出がない';
    return { ok: true, detail: '禁止 ' + n + '個' };
  }, { screen: 'stage' });

  // T-726（企画書16.9）：演出が安い年は、元の代金（baseCost）に線を引いて、今年の代金（cost）を出す。ふつうの年は代金だけ
  ui.registerSelfTest('stage：代金が view の cost と同じで、安い年だけ元の代金に線が引いてある（見本 half では全部）', function (ctx) {
    var v = view();
    var n = 0;
    for (var i = 0; i < v.stage.options.length; i++) {
      var o = v.stage.options[i];
      var c = ctx.root.querySelector('[data-stage="' + o.id + '"]');
      var was = c.querySelector('[data-was]');
      if (c.querySelector('.pick-cost').textContent !== ui.fmt.money(o.cost)) return o.id + ' の代金が違う';
      if ((was ? was.textContent : null) !== (o.cost !== o.baseCost ? ui.fmt.money(o.baseCost) : null)) return o.id + ' の元の代金が「' + (was && was.textContent) + '」';
      if (was && getComputedStyle(was).textDecorationLine !== 'line-through') return o.id + ' の元の代金に線がない';
      if (was) n++;
    }
    var strip = ctx.root.querySelector('.st-plan');
    if (!!strip !== n > 0 || (strip && strip.textContent !== v.policy.theme.name + v.policy.theme.text)) return '企画の帯の出方が違う';
    if (ctx.params && ctx.params.preset === 'half' && n !== v.stage.options.length) return '見本 half なのに、安い演出が ' + n;
    return { ok: true, detail: '安い演出 ' + n + '個' };
  }, { screen: 'stage' });

  // ---- guest ----
  ui.registerSelfTest('guest：呼んだあとの残りの文字が view.guest.leftAfter を含む', function (ctx) {
    var g = view().guest;
    var node = ctx.root.querySelector('.gu-left');
    if (!node) return '呼んだあとの残りが出ていない';
    var want = ui.fmt.money(g.leftAfter);
    return node.textContent.indexOf(want) >= 0 ? { ok: true, detail: node.textContent } : '「' + node.textContent + '」に ' + want + ' がない';
  }, { screen: 'guest' });

  ui.registerSelfTest('guest：「呼ぶ」は canInvite のときだけ、「見送る」は押せる', function (ctx) {
    var g = view().guest;
    var inv = ctx.root.querySelector('[data-invite]');
    var b = ctx.root.querySelector('[data-primary]');
    if (!!inv !== !!g.canInvite) return '「呼ぶ」が ' + (inv ? 'ある' : 'ない') + '（canInvite ' + g.canInvite + '）';
    if (!b || b.disabled || b.textContent !== '見送る') return '主ボタンが押せる「見送る」でない';
    return { ok: true, detail: 'canInvite ' + g.canInvite };
  }, { screen: 'guest' });
})();
