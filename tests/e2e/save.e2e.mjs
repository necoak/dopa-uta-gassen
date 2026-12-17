// 保存の【動き】（T-517。持ち主：e2e）。本物の localStorage で、本当に開き直して確かめる。
// 下敷きは docs/qa/save-check.tpl.js（m1〜m12・a1〜a3）。あちらは1枚の中の srcdoc の iframe と、親から書き戻す保存で「開き直し」を作っていたが、
// ここでは e2e のブラウザで同じ1枚（index.test.html。引数なし＝保存してよい起動）を開き、localStorage に書いてから browser.reload() で開き直す。
// e2e はテストごとに新しいブラウザの文脈を作るので、どのテストも保存が空の状態から始まる（テストの間で保存は混ざらない）。
//
// 進め方（下敷きと同じ2つ）：
//   play：遊び方を決めた進め方（year は advance を出して route、ほかは本物のボタンを DOM で押す）。同じ選び方なら同じ道になる
//   autopilot：本物のボタンと本物のタイマーだけで進める（ui.act を直接呼ばない）。タイマーの待ちは 5ms に縮める（下敷きと同じ。fast）
// タイトルの主なボタン（はじめる・続きから・はじめから・タイトルへ・音の切りかえ・試聴と遊び方の面）は、e2e の本物のクリックで押す。
// クリックの直後の状態は、文書に付けた1回だけの click の聞き手（泡の段。ボタンの処理のすぐあと、タイマーより前）が写す（armSnap）。
//
// guard（support.mjs）との関係：guard は navigator.userActivation を「操作なし」に固定する。本物のクリックをしても音の AudioContext は作られない
// （ui.sound.unlock が hasBeenActive を見る）。保存の確かめは音を鳴らさなくてよく、m11 の音は ui.sound.cue の呼び出し（log と名前）だけを見るので、ぶつからない。
//
// 幅による違いはない（保存の動きは画面の幅に依らない）が、本物のクリックが届くか（ボタンが隠れない）は幅で変わりうるので、4環境すべてで回す。
import { test } from '@e2e-dev/web';
import { expect } from 'e2e';
import { PAGE, guard, waitReady } from './support.mjs';

const BEST = { years: 4, bestRating: 30.5, rivalWins: 1, legendCount: 0 };
const PREV = { years: 1, bestRating: 99.5, rivalWins: 0, legendCount: 7 };

// ---- ページの中の道具（init script。どの文書でも、1枚のスクリプトより前に入る） ----
// opts.fast：setTimeout の待ちを 5ms までに縮める（autopilot 用。下敷きの PRE_COMMON と同じ）。
// opts.pre：localStorage を使えなくする形（m7・m11）。1枚のスクリプトより前に壊す
function install(opts) {
  const w = window;
  w.__st = w.setTimeout;
  if (opts && opts.fast) {
    const st = w.setTimeout;
    w.setTimeout = function (f, ms, ...rest) { return st.call(w, f, Math.min(ms || 0, 5), ...rest); };
  }
  const pre = opts && opts.pre;
  w.__preError = null;
  try {
    if (pre === 'getter') Object.defineProperty(w, 'localStorage', { configurable: true, get() { throw new Error('denied'); } });
    else if (pre === 'undefined') Object.defineProperty(w, 'localStorage', { configurable: true, value: undefined });
    else if (pre === 'null') Object.defineProperty(w, 'localStorage', { configurable: true, value: null });
    else if (pre === 'setItem') Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); };
    else if (pre === 'getItem') Storage.prototype.getItem = function () { throw new Error('denied'); };
    else if (pre === 'both') {
      Storage.prototype.getItem = function () { throw new Error('denied'); };
      Storage.prototype.setItem = function () { throw new Error('denied'); };
    }
  } catch (e) { w.__preError = String(e && e.message); }

  const j = (x) => JSON.stringify(x);
  const D = () => w.Dopa;
  const KEY = () => D().config.storage.key;
  const doc = () => w.document;
  const T = {
    j,
    sleep: (ms) => new Promise((r) => w.__st.call(w, r, ms)), // 縮めていない本物の待ち
    key: KEY,
    raw() { try { return localStorage.getItem(KEY()); } catch (e) { return null; } },
    praw() { try { return localStorage.getItem(KEY() + '.prefs'); } catch (e) { return null; } },
    saved() { const r = T.raw(); try { return JSON.parse(r === null ? 'null' : r); } catch (e) { return { unreadable: r }; } },
    scr: () => doc().getElementById('app').getAttribute('data-screen'),
    qs: (s) => doc().querySelector(s),
    qsa: (s) => Array.from(doc().querySelectorAll(s)),
    hasResume: () => !!doc().querySelector('[data-resume]'),
    restartBtn: () => doc().querySelector('button[data-confirm]'),
    titleText: () => doc().getElementById('app').textContent,
    bestShown() { const y = T.qs('.best-years'); const r = T.qs('.best-rating'); return y ? y.textContent + '/' + r.textContent : null; },
    wantBest: (b) => b.years + '年/' + D().ui.fmt.rating(b.bestRating),
    problems: () => (w.__dopaProblems || []).slice(),
    // 本物のクリックの直後（ボタンの処理のすぐあと。タイマーより前）を写す。e2e のクリックの前に呼ぶ
    armSnap() {
      w.__snap = null;
      doc().addEventListener('click', () => { w.__snap = T.snapshot(); }, { once: true });
    },
    snapshot() {
      const ui = D().ui; const st = ui.app.state;
      let dateLabel = null;
      try { dateLabel = st ? D().engine.view(st).date.label : null; } catch (e) { dateLabel = 'view が例外 ' + e.message; }
      return {
        screen: T.scr(), state: st ? j(st) : null, raw: T.raw(), yr: ui.yearRun.state(),
        notice: !!(T.qs('.y-news') || ui.newYearNotice.get()), live: ui.app.live, abandoned: ui.app.abandoned || null, dateLabel,
        record: ui.app.record === null ? null : 'あり',
      };
    },
    // 1つの画面で本物のボタンを1つ押す（下敷きの clickStep と同じ）
    clickStep(sc) {
      const primary = () => T.qs('[data-primary]');
      if (sc === 'plan') {
        if (!T.qs('[data-theme][aria-pressed="true"]')) T.qsa('[data-theme]:not([disabled])')[0].click();
        else if (!T.qs('[data-host][aria-pressed="true"]')) T.qsa('[data-host]:not([disabled])')[0].click();
        else primary().click();
      } else if (sc === 'sponsor') {
        const want = w.__spon === undefined ? 2 : w.__spon;
        const free = T.qs('[data-sponsor]:not([disabled]):not([aria-pressed="true"])');
        if (T.qsa('[data-sponsor][aria-pressed="true"]').length < want && free) free.click();
        else primary().click();
      } else if (sc === 'offer') {
        const a = T.qs('[data-auto]');
        if (a && !a.disabled) a.click(); else if (primary() && !primary().disabled) primary().click(); else T.qs('[data-back]').click();
      } else if (sc === 'cut') {
        if (primary().disabled) T.qsa('[data-cut]:not([disabled])')[0].click(); else primary().click();
      } else if (sc === 'result' && T.qs('.rs-retire') && w.__retire) {
        T.qs('.rs-retire').click(); T.qs('.rs-retire').click();
      } else if (primary() && !primary().disabled) primary().click();
      else return false;
      return true;
    },
    // play：stop(sc, st) が true になった画面で止める。hook(sc, st) は毎回の画面で呼ぶ。止まった画面の名前を返す
    play(stop, hook) {
      const ui = D().ui; const E = D().engine;
      ui.yearRun.reset(true);
      for (let n = 0; n < 60000; n++) {
        const sc = T.scr(); const st = ui.app.state;
        if (sc === 'title') return 'title';
        if (hook) hook(sc, st);
        if (stop && stop(sc, st)) return sc;
        if (sc === 'year') { ui.newYearNotice.clear(); ui.act(E.actions(st)[0]); ui.route(); }
        else if (sc === 'show') { if (E.view(st).show.done) T.qs('[data-primary]').click(); else ui.run(ui.findAction('perform')); }
        else if (!T.clickStep(sc)) throw new Error('押せない ' + sc);
      }
      return 'cap';
    },
    // autopilot：本物のボタンと本物のタイマーだけで進める。stop(sc) が true なら止まる。msCap で打ち切り
    async autopilot(stop, msCap) {
      const t0 = Date.now(); let idle = 0;
      while (Date.now() - t0 < (msCap || 40000)) {
        const sc = T.scr();
        if (sc === 'title') return 'title';
        if (stop && stop(sc)) return sc;
        if (T.problems().length) return 'errs:' + sc;
        let acted = false;
        if (sc === 'year') {
          const pb = T.qs('.y-news') ? T.qs('.y-pause') : null;
          if (pb) { pb.click(); acted = true; }
        } else if (sc === 'show') {
          if (D().engine.view(D().ui.app.state).show.done) { T.qs('[data-primary]').click(); acted = true; }
        } else acted = T.clickStep(sc);
        await T.sleep(acted ? 2 : 8);
        idle = acted ? 0 : idle + 1;
        if (idle > 4000) return 'idle:' + sc;
      }
      return 'timeout:' + T.scr();
    },
    // m11：音と振動の求めを数える（ui.sound.cue・ui.vibe.buzz を包む。鳴らすかどうかは変えない）
    cueTap() {
      w.__cues = []; w.__buzz = [];
      if (w.__tapped) return; w.__tapped = true;
      const ui = D().ui; const sc = ui.sound.cue; const bz = ui.vibe.buzz;
      ui.sound.cue = function (n) { w.__cues.push({ n, s: ui.app.screen }); return sc.apply(this, arguments); };
      ui.vibe.buzz = function (n) { w.__buzz.push({ n, s: ui.app.screen }); return bz.apply(this, arguments); };
    },
    // m11：ending に着くまで遊ぶ（retire なら勇退できる年で勇退する。2回押しの確かめつき）。着いたあとの画面と保存を返す
    async endRun11(label, opts, bad) {
      const ui = D().ui; const E = D().engine;
      T.cueTap();
      const pre = T.saved(); const prevBest = pre && pre.best ? JSON.parse(j(pre.best)) : null;
      const at = T.play(opts.retire ? (sc) => sc === 'result' && !!T.qs('.rs-retire') : (sc) => sc === 'ending');
      if (opts.retire) {
        if (at === 'ending') return { noretire: true };
        if (at !== 'result') { bad.push(label + ' 勇退を探して ' + at); return null; }
        const c0 = w.__cues.length; const b0 = w.__buzz.length; const st0 = j(ui.app.state);
        T.qs('.rs-retire').click();
        if (T.scr() !== 'result' || j(ui.app.state) !== st0) bad.push(label + ' 勇退の1回押しで進んだ');
        if (w.__cues.length !== c0 || w.__buzz.length !== b0) bad.push(label + ' 勇退の1回押しで音・振動が増えた ' + w.__cues.slice(c0).map((x) => x.n).join(','));
        T.qs('.rs-retire').click();
        if (T.scr() !== 'ending') bad.push(label + ' 勇退の2回押しで ending に着かない（' + T.scr() + '）');
      } else if (at !== 'ending') { bad.push(label + ' ending に着かない ' + at); return null; }
      await T.sleep(80); // jackpot のタイマー（fast で 5ms に縮めてある）
      const st = ui.app.state;
      return {
        st, t: D().save.toBest(st), vend: E.view(st).ending, rec: ui.app.record, prevBest,
        cues: w.__cues.filter((x) => x.s === 'ending').map((x) => x.n), buzz: w.__buzz.filter((x) => x.s === 'ending').map((x) => x.n), post: T.saved(),
      };
    },
    // m11：ending の印・札・「これまで」・保存・音が、前の最高記録と今回の記録から（strict に > で）決めた期待どおりか
    check11(label, r, opts, bad, good) {
      const ui = D().ui;
      const exp = { years: r.prevBest ? r.t.years > r.prevBest.years : true, rating: r.prevBest ? r.t.bestRating > r.prevBest.bestRating : true };
      const root = doc().getElementById('app');
      const mark = root.querySelector('.ed-record');
      const chips = Array.from(root.querySelectorAll('.ed-record-chip')).map((c) => c.getAttribute('data-record') + ':' + c.textContent);
      const wantChips = []; if (exp.years) wantChips.push('years:在任年数'); if (exp.rating) wantChips.push('rating:最高視聴率');
      const anyNew = exp.years || exp.rating;
      const b = [];
      if (opts.retire && r.vend.reason !== 'retired') b.push('勇退で終わっていない ' + r.vend.reason);
      if (!opts.retire && r.vend.reason !== 'fired') b.push('更迭で終わっていない ' + r.vend.reason);
      if (!r.rec || r.rec.state !== r.st) b.push('ui.app.record がこの state のものでない');
      else {
        if (r.rec.years !== exp.years || r.rec.rating !== exp.rating) b.push('ui.app.record が期待と違う ' + r.rec.years + '/' + r.rec.rating + '（期待 ' + exp.years + '/' + exp.rating + '）');
        if (j(r.rec.prev) !== j(r.prevBest)) b.push('ui.app.record.prev が書く前の最高記録でない ' + j(r.rec.prev) + '（' + j(r.prevBest) + '）');
      }
      if (anyNew && !mark) b.push('更新（' + wantChips.join('・') + '）なのに印がない');
      if (!anyNew && mark) b.push('更新がないのに印がある');
      if (mark) {
        if (j(chips) !== j(wantChips)) b.push('印の項目 ' + chips.join('・') + '（' + wantChips.join('・') + '）');
        const lab = root.querySelector('.ed-record-label');
        if (!lab || lab.textContent !== '最高記録を更新') b.push('印の字 ' + (lab && lab.textContent));
        const prevLine = root.querySelector('.ed-record-prev');
        if (r.prevBest) {
          const wantLine = 'これまで　在任 ' + r.prevBest.years + '年・最高視聴率 ' + ui.fmt.rating(r.prevBest.bestRating);
          if (!prevLine || prevLine.textContent !== wantLine) b.push('「これまで」の行 ' + (prevLine && prevLine.textContent) + '（' + wantLine + '）');
        } else if (prevLine) b.push('前の記録がないのに「これまで」の行がある');
      }
      const yNew = !!root.querySelector('.ed-years.is-new .ed-new'); const rNew = !!root.querySelector('[data-stat="best"].is-new .ed-new');
      if (yNew !== exp.years || rNew !== exp.rating) b.push('「更新」の札 在任 ' + yNew + '・最高視聴率 ' + rNew + '（期待 ' + exp.years + '・' + exp.rating + '）');
      const yt = root.querySelector('.ed-years-text'); const bv = root.querySelector('[data-stat="best"] .ed-stat-value');
      if (!yt || yt.textContent !== '在任 ' + r.vend.years + '年') b.push('在任の字 ' + (yt && yt.textContent));
      if (!bv || bv.textContent !== ui.fmt.rating(r.vend.bestRating)) b.push('最高視聴率の字 ' + (bv && bv.textContent));
      const p = r.post; const pe = { years: Math.max(r.prevBest ? r.prevBest.years : 0, r.t.years), bestRating: Math.max(r.prevBest ? r.prevBest.bestRating : 0, r.t.bestRating) };
      if (!p || p.run !== null || !p.best || p.best.years !== pe.years || p.best.bestRating !== pe.bestRating) b.push('保存の最高記録 ' + j(p && p.best) + '（期待 years ' + pe.years + '・rating ' + pe.bestRating + '、run null）');
      const jc = r.cues.filter((n) => n === 'jackpot').length;
      const endCue = opts.retire ? 'fanfare' : 'low';
      if (jc !== (anyNew ? 1 : 0)) b.push('jackpot が ' + jc + ' 回（期待 ' + (anyNew ? 1 : 0) + '）。音 ' + r.cues.join(','));
      const lastJ = r.cues.lastIndexOf('jackpot'); const lastE = r.cues.lastIndexOf(endCue);
      if (lastE < 0) b.push('終わりの音 ' + endCue + ' がない（' + r.cues.join(',') + '）');
      else if (anyNew && lastJ < lastE) b.push('jackpot が終わりの音（' + endCue + '）より前 ' + r.cues.join(','));
      if (r.cues[r.cues.length - 1] !== (anyNew ? 'jackpot' : endCue)) b.push('最後の音が ' + r.cues[r.cues.length - 1]);
      if (r.buzz.indexOf('jackpot') >= 0) b.push('jackpot で振動した（振動は rank だけのはず）');
      if (b.length) bad.push(label + '：' + b.join(' / '));
      else good.push(label + '（seed ' + r.st.seed + '・' + r.vend.reason + ' ' + r.vend.years + '年）：印 ' + (wantChips.map((x) => x.split(':')[0]).join('+') || 'なし') + '、jackpot ' + jc);
    },
  };
  w.__T = T;
}

// ---- テストの側の道具 ----

// テストの始めに呼ぶ。guard（外部への通信を止め、操作なしに固定）のあとに、ページの中の道具を入れる
async function begin(app, browser, opts = {}) {
  const net = await guard(browser);
  await browser.addInitScript(install, { fast: !!opts.fast, pre: opts.pre || null });
  return { app, browser, net, problems: [], opened: false };
}

// いまの文書で記録した例外・console.error を集める（開き直すと文書の記録は消えるので、開き直す前に呼ぶ）
async function flush(c) {
  if (!c.opened) return;
  c.problems.push(...(await c.browser.evaluate(() => (window.__dopaProblems || ['記録がない（guard を呼んでいない）']).slice())));
}

// タイトルが出るのを待つ（data-ready と画面の名前と ui.app.screen の3つ）
async function waitTitle(browser, timeoutMs = 30_000) {
  await waitReady(browser, { timeoutMs });
  const until = Date.now() + timeoutMs;
  while (Date.now() < until) {
    if (await browser.evaluate(() => document.getElementById('app').getAttribute('data-screen') === 'title' && window.Dopa.ui.app.screen === 'title')) return;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('タイトルが出ない');
}

// 開く（url。初めは引数なしの1枚）
async function open(c, url = PAGE) {
  await flush(c);
  await c.app.open(url);
  c.opened = true;
  await waitReady(c.browser);
}

// 前の起動が残した保存（raw：最高記録と続きのキー、prefs：音と振動のキー。null なら消す）を本物の localStorage に置いて、開き直す
async function boot(c, { raw = null, prefs = null } = {}) {
  if (!c.opened) await open(c);
  await c.browser.evaluate(({ raw, prefs }) => {
    const K = window.Dopa.config.storage.key;
    localStorage.removeItem(K); localStorage.removeItem(K + '.prefs');
    if (raw !== null) localStorage.setItem(K, raw);
    if (prefs !== null) localStorage.setItem(K + '.prefs', prefs);
  }, { raw, prefs });
  await reopen(c);
}

// 開き直す（保存はそのまま）。本当に文書を読み直す
async function reopen(c) {
  await flush(c);
  await c.browser.reload();
  await waitTitle(c.browser);
}

// 保存の文字列を作る（ページの中の Dopa.save で。best・run の seed から）
async function serial(c, best, runSeed) {
  if (!c.opened) await open(c);
  return c.browser.evaluate(({ best, runSeed }) => {
    const S = window.Dopa.save; const E = window.Dopa.engine;
    return S.serialize({ best, run: runSeed === null ? null : S.toRun(E.create({ seed: runSeed })) });
  }, { best, runSeed });
}

// 本物のクリック。押した直後の状態（armSnap の写し）を返す
async function tap(c, selector) {
  await c.browser.evaluate(() => window.__T.armSnap());
  await c.browser.locator(selector).click();
  return c.browser.evaluate(() => window.__snap);
}

// テストの終わり：例外・console.error・外部への通信が0件
async function finish(c) {
  await flush(c);
  c.opened = false;
  expect([...c.problems, ...c.net], '例外・console.error・外部への通信').toEqual([]);
}

const START = '.actions button[data-primary]:not([data-resume])';
const RESUME = 'button[data-resume]';
const RESTART = 'button[data-confirm]';

// ===== m1：保存なしで「はじめる」→ 保存に run（1年目・day 0）。最高記録は変わらない =====
test('save m1', async ({ app, browser }) => {
  const c = await begin(app, browser);
  await boot(c);
  const t0 = await browser.evaluate(() => {
    const T = window.__T; const bad = [];
    if (!window.Dopa.ui.store.enabled()) bad.push('引数なしの起動で保存が止まっている');
    if (T.hasResume() || T.restartBtn()) bad.push('保存なしなのに「続きから」か「はじめから」がある');
    const btns = T.qsa('.actions button');
    if (btns.length !== 1 || btns[0].textContent !== 'はじめる' || !btns[0].hasAttribute('data-primary')) bad.push('保存なしの主ボタンが「はじめる」1つでない');
    if (T.titleText().indexOf('続き') >= 0) bad.push('保存なしなのに「続き」の文字が出ている');
    if (T.raw() !== null) bad.push('開いただけで保存に書いた');
    window.Dopa.ui.startSeed = 11;
    return bad;
  });
  expect.soft(t0, 'm1 保存なしのタイトル').toEqual([]);
  const s1 = await tap(c, START);
  const a1 = await browser.evaluate((snap) => {
    const T = window.__T; const S = window.Dopa.save; const E = window.Dopa.engine; const bad = [];
    const s = JSON.parse(snap.raw);
    if (snap.screen !== 'year') bad.push('はじめるで year に行かない ' + snap.screen);
    if (!s || s.format !== 2 || !s.run || s.run.year !== 1 || s.run.day !== 0 || s.best !== null) bad.push('はじめる直後の保存 ' + String(snap.raw).slice(0, 90));
    else if (T.j(s.run) !== snap.state) bad.push('保存の run が state と JSON で違う');
    else if (T.j(s.run) !== T.j(S.toRun(E.create({ seed: 11 })))) bad.push('保存の run が seed 11 の1年目でない');
    if (T.j(Object.keys(s || {})) !== T.j(['format', 'best', 'run'])) bad.push('保存のキーが3つでない ' + T.j(Object.keys(s || {})));
    return bad;
  }, s1);
  expect.soft(a1, 'm1 はじめる直後の保存').toEqual([]);

  // 最高記録があるとき：「はじめる」で run が入り、最高記録は同じ
  await boot(c, { raw: await serial(c, BEST, null) });
  const b0 = await browser.evaluate((BEST) => {
    const T = window.__T; const bad = [];
    if (T.hasResume()) bad.push('run がないのに続きから');
    if (T.bestShown() !== T.wantBest(BEST)) bad.push('最高記録が出ない ' + T.bestShown());
    window.Dopa.ui.startSeed = 12;
    return bad;
  }, BEST);
  expect.soft(b0, 'm1 最高記録ありのタイトル').toEqual([]);
  const s2 = await tap(c, START);
  const s = JSON.parse(s2.raw);
  expect.soft(s.run && s.run.year, 'm1 最高記録ありで「はじめる」→ run が1年目').toBe(1);
  expect.soft(s.run && s.run.seed, 'm1 最高記録ありで「はじめる」→ run の seed').toBe(12);
  expect.soft(s.best, 'm1 最高記録ありで「はじめる」→ 最高記録は同じ').toEqual(BEST);
  await finish(c);
});

// ===== m2・m3：1年目の途中で開き直す。年の途中は保存を書き替えない。開き直して続けた道が同じ =====
test('save m2 m3', async ({ app, browser }) => {
  const c = await begin(app, browser);
  await boot(c);
  await browser.evaluate(() => { window.Dopa.ui.startSeed = 11; });
  await tap(c, START);
  const r = await browser.evaluate(() => {
    const T = window.__T; const viol = []; let midBudget = null; let midShow = null;
    const rawA1 = T.raw();
    const at = T.play((sc, st) => st.year === 2 && sc === 'year', (sc, st) => {
      const sv = T.saved();
      if (st.phase !== 'ending' && (!sv || !sv.run || sv.run.year !== st.year || sv.run.day !== 0)) viol.push(sc + ' 年' + st.year + ' 日' + st.day + ' の保存 run は ' + (sv && sv.run ? sv.run.year + '年 day' + sv.run.day : '(なし)'));
      if (sc === 'budget' && !midBudget) midBudget = T.raw();
      if (sc === 'show' && !midShow) midShow = T.raw();
    });
    const year2Direct = T.j(window.Dopa.ui.app.state);
    return { at, viol, midBudget, midShow, rawA1, year2Direct, after: T.saved() };
  });
  expect(r.at, 'm3 2年目の year に着く').toBe('year');
  expect.soft(r.viol, 'm3 1年目のあいだ、どの画面でも保存の run は1年目の4月1日のまま').toEqual([]);
  expect.soft(r.midBudget !== null && r.midShow !== null, 'm3 予算会議と本番を通った').toBe(true);
  expect.soft(r.after && r.after.run && [r.after.run.year, r.after.run.day], 'm3 「次の年へ」のあと保存の run が2年目の4月1日').toEqual([2, 0]);
  expect.soft(JSON.stringify(r.after && r.after.run), 'm3 2年目の保存の run が state と JSON で同じ').toBe(r.year2Direct);
  expect.soft(r.after && r.after.best, 'm3 最高記録は増えない').toBe(null);

  for (const [label, mid] of [['予算会議', r.midBudget], ['本番', r.midShow]]) {
    await boot(c, { raw: mid });
    const t = await browser.evaluate(() => {
      const T = window.__T; const bad = [];
      const ry = T.qs('.resume-year');
      if (!T.hasResume() || !ry || ry.textContent !== '1年目の4月から') bad.push('「続きから」（1年目の4月から）が出ない ' + (ry && ry.textContent));
      const low = T.qsa('.actions button');
      const last = low[low.length - 1];
      if (!last || !last.hasAttribute('data-resume') || !last.hasAttribute('data-primary') || last.textContent !== '続きから') bad.push('「続きから」が主ボタン（いちばん下）でない');
      const rb = T.restartBtn();
      if (!rb || rb.textContent !== 'はじめから' || low.indexOf(rb) !== low.length - 2) bad.push('「はじめから」が「続きから」の1つ上の data-confirm でない');
      return bad;
    });
    expect.soft(t, `m2 ${label}で閉じて開き直したタイトル`).toEqual([]);
    const snap = await tap(c, RESUME);
    const want = JSON.stringify(JSON.parse(mid).run);
    expect.soft(snap.screen, `m2 ${label} 続きから → year`).toBe('year');
    expect.soft(snap.state, `m2 ${label} 続きからの state が保存の run と JSON で同じ`).toBe(want);
    expect.soft([snap.yr.paused, snap.yr.ticking], `m2 ${label} 続きからで自動で進む（paused false・ticking true）`).toEqual([false, true]);
    expect.soft(snap.notice, `m2 ${label} 続きからで知らせが出ない`).toBe(false);
    expect.soft(/4月1日/.test(snap.dateLabel), `m2 ${label} 日付が4月1日（${snap.dateLabel}）`).toBe(true);
    expect.soft(snap.raw, `m2 ${label} 続きからでは保存を書き直さない`).toBe(mid);
  }

  // 再現：1年目の4月1日の保存で開き直し、「続きから」で2年目の始めまで進めた state が、開き直さなかった道と JSON で同じ
  await boot(c, { raw: r.rawA1 });
  await tap(c, RESUME);
  const re = await browser.evaluate(() => {
    const T = window.__T;
    const at = T.play((sc, st) => st.year === 2 && sc === 'year');
    return { at, state: T.j(window.Dopa.ui.app.state), saved: T.j(T.saved() && T.saved().run) };
  });
  expect(re.at, 'm2 開き直した道で2年目の year に着く').toBe('year');
  expect.soft(re.state, 'm2 開き直して続けた道の2年目の4月1日が、開き直さなかった道と JSON で同じ').toBe(r.year2Direct);
  expect.soft(re.saved, 'm3 「続きから」で始めたプレイも「次の年へ」で2年目の4月1日の保存に替わる').toBe(r.year2Direct);
  await finish(c);
});

// ===== m4：ending に着いた直後の保存（続投できず ending ／勇退）。「タイトルへ」では変わらない。開き直すと続きがなく最高記録が出る =====
test('save m4', async ({ app, browser }) => {
  const c = await begin(app, browser);
  const endCheck = async (label, seed, wantRetire, prevBest) => {
    await boot(c, { raw: prevBest ? await serial(c, prevBest, null) : null });
    await browser.evaluate(({ seed, wantRetire }) => { window.Dopa.ui.startSeed = seed; window.__retire = wantRetire; }, { seed, wantRetire });
    await tap(c, START);
    const r = await browser.evaluate(({ wantRetire, prevBest }) => {
      const T = window.__T; const ui = window.Dopa.ui; const E = window.Dopa.engine;
      let retired = false;
      const at = T.play((sc) => sc === 'ending', (sc) => { if (sc === 'result' && wantRetire && T.qs('.rs-retire')) retired = true; });
      if (at !== 'ending') return { bad: ['ending に着かない ' + at] };
      if (wantRetire && !retired) return { noretire: true };
      const pre = T.saved(); const preRaw = T.raw(); const bad = [];
      const t = window.Dopa.save.toBest(ui.app.state); const vend = E.view(ui.app.state).ending;
      if (!pre || pre.run !== null || !pre.best) return { bad: ['ending に着いた直後の保存 ' + String(preRaw).slice(0, 120)] };
      const exp = { years: Math.max(prevBest ? prevBest.years : 0, t.years), bestRating: Math.max(prevBest ? prevBest.bestRating : 0, t.bestRating), rivalWins: Math.max(prevBest ? prevBest.rivalWins : 0, t.rivalWins), legendCount: Math.max(prevBest ? prevBest.legendCount : 0, t.legendCount) };
      const got = { years: pre.best.years, bestRating: pre.best.bestRating, rivalWins: pre.best.rivalWins, legendCount: pre.best.legendCount };
      if (T.j(got) !== T.j(exp)) bad.push('最高記録が「大きいほう」にならない ' + T.j(pre.best) + ' 期待 ' + T.j(exp));
      if (t.years !== vend.years) bad.push('toBest.years と ending の在任年数が違う');
      if (wantRetire && vend.reason !== 'retired') bad.push('勇退で終わっていない ' + vend.reason);
      if (ui.app.state.phase !== 'ending') bad.push('ending で止まっていない');
      return { bad, preRaw, got: pre.best };
    }, { wantRetire, prevBest });
    if (r.noretire) return 'noretire';
    expect.soft(r.bad, `m4 ${label}（seed ${seed}）ending に着いた直後の保存`).toEqual([]);
    if (!r.preRaw) return 'ng';
    const snap = await tap(c, '[data-primary]'); // タイトルへ
    expect.soft(snap.screen, `m4 ${label} 「タイトルへ」で title に戻る`).toBe('title');
    expect.soft(snap.raw, `m4 ${label} 「タイトルへ」で保存は変わらない`).toBe(r.preRaw);
    const t1 = await browser.evaluate(() => [window.__T.hasResume(), !!window.__T.qs('.best-years')]);
    expect.soft(t1, `m4 ${label} タイトルに戻ったあと「続きから」なし・最高記録あり`).toEqual([false, true]);
    // 「タイトルへ」を押さずに閉じた形：ending の直後の保存のまま開き直す
    await boot(c, { raw: r.preRaw });
    const t2 = await browser.evaluate((got) => [window.__T.hasResume(), window.__T.bestShown() === window.__T.wantBest(got), window.__T.bestShown()], r.got);
    expect.soft(t2.slice(0, 2), `m4 ${label} 開き直すと続きからなし・最高記録が出る（${t2[2]}）`).toEqual([false, true]);
    return 'ok';
  };
  expect(await endCheck('続投できず ending（最高記録なし）', 6, false, null)).toBe('ok');
  expect(await endCheck('続投できず ending（前の最高記録あり）', 8, false, PREV)).toBe('ok');
  let rr = null;
  for (const sd of [4, 33, 39]) { rr = await endCheck('勇退して ending', sd, true, PREV); if (rr === 'ok') break; }
  expect(rr, 'm4 勇退で ending に着く（seed 4・33・39 のどれか）').toBe('ok');
  await finish(c);
});

// ===== m5：「はじめから」の2回押し（armed） =====
test('save m5', async ({ app, browser }) => {
  const c = await begin(app, browser);
  const raw21 = await serial(c, BEST, 21);
  await boot(c, { raw: raw21 });
  const s1 = await tap(c, RESTART);
  const a1 = await browser.evaluate(() => {
    const T = window.__T; const rb = T.restartBtn();
    return { screen: T.scr(), text: rb && rb.textContent, pressed: rb && rb.getAttribute('aria-pressed'), primaryIsResume: T.qsa('.actions button').pop() === T.qs('[data-resume]') };
  });
  expect.soft(a1, 'm5 「はじめから」1回押し → title のまま、文字が変わる、主ボタンは「続きから」のまま').toEqual({ screen: 'title', text: 'もう一度押すと続きが消えます', pressed: 'true', primaryIsResume: true });
  expect.soft(s1.raw, 'm5 1回押しで保存は変わらない').toBe(raw21);
  await browser.evaluate(() => { window.Dopa.ui.startSeed = 22; });
  const s2 = await tap(c, RESTART);
  const a2 = JSON.parse(s2.raw);
  expect.soft(s2.screen, 'm5 2回目で year').toBe('year');
  expect.soft(a2.run && [a2.run.year, a2.run.seed], 'm5 2回目で新しいゲーム（seed 22 の1年目）').toEqual([1, 22]);
  expect.soft(a2.best, 'm5 2回目のあとも最高記録は残る').toEqual(BEST);
  expect.soft(s2.yr.paused, 'm5 新しいゲームが自動で進む').toBe(false);
  // armed は新しいゲームを始めると消える（同じ文書で title を出し直して見る）
  const a3 = await browser.evaluate(() => {
    const T = window.__T; window.Dopa.ui.yearRun.reset(true); window.Dopa.ui.show('title');
    const rb = T.restartBtn(); return rb && [rb.textContent, rb.getAttribute('aria-pressed')];
  });
  expect.soft(a3, 'm5 新しいゲームを始めたあと armed が残らない').toEqual(['はじめから', 'false']);
  // armed は「続きから」を押すと消える
  const raw23 = await serial(c, BEST, 23);
  await boot(c, { raw: raw23 });
  await tap(c, RESTART);
  expect.soft(await browser.evaluate(() => window.__T.restartBtn().textContent), 'm5 armed になる').toBe('もう一度押すと続きが消えます');
  const s3 = await tap(c, RESUME);
  const a4 = await browser.evaluate(() => {
    const T = window.__T; window.Dopa.ui.yearRun.reset(true); window.Dopa.ui.show('title');
    const rb = T.restartBtn(); return rb && [rb.textContent, rb.getAttribute('aria-pressed')];
  });
  expect.soft(a4, 'm5 「続きから」を押したあと armed が残らない').toEqual(['はじめから', 'false']);
  expect.soft(s3.raw, 'm5 「続きから」で保存の run は変わらない').toBe(raw23);
  await finish(c);
});

// ===== m6：壊れた・古い保存 22通り =====
test('save m6', async ({ app, browser }) => {
  const c = await begin(app, browser);
  await open(c);
  const cases = await browser.evaluate((BEST) => {
    const S = window.Dopa.save; const E = window.Dopa.engine;
    const good = S.toRun(E.create({ seed: 5 }));
    const mod = (fn) => { const r = JSON.parse(JSON.stringify(good)); fn(r); return r; };
    const withRun = (r) => JSON.stringify({ format: 2, best: BEST, run: r });
    return [
      ['空文字', '', false, false],
      ['{', '{', false, false],
      ['文字列の null', 'null', false, false],
      ['配列', '[]', false, false],
      ['数', '5', false, false],
      ['format 1（見本の形）', JSON.stringify({ format: 1, records: [{ years: 3 }] }), false, false],
      ['format が文字列の "2"', JSON.stringify({ format: '2', best: BEST, run: good }), false, false],
      ['run の v が 0', withRun(mod((r) => { r.v = 0; })), false, true],
      ['run の v が 2', withRun(mod((r) => { r.v = 2; })), false, true],
      ['run の phase が show', withRun(mod((r) => { r.phase = 'show'; })), false, true],
      ['run の day が 1', withRun(mod((r) => { r.day = 1; })), false, true],
      ['run の finished が true', withRun(mod((r) => { r.finished = true; })), false, true],
      ['run の ending が {}', withRun(mod((r) => { r.ending = {}; })), false, true],
      ['run の year が文字列', withRun(mod((r) => { r.year = '1'; })), false, true],
      ['run の singers が []', withRun(mod((r) => { r.singers = []; })), false, true],
      ['run の mode が知らない値', withRun(mod((r) => { r.mode = 'zzz'; })), false, true],
      ['run のキーが足りない（history なし）', withRun(mod((r) => { delete r.history; })), false, true],
      ['run が文字列', withRun('abc'), false, true],
      ['run が配列', withRun([]), false, true],
      ['best の数が文字列', JSON.stringify({ format: 2, best: { years: '4', bestRating: '30', rivalWins: 1, legendCount: 0 }, run: good }), true, false],
      ['best のキーがない', JSON.stringify({ format: 2, run: good }), true, false],
      ['best が NaN 相当（null の数）', JSON.stringify({ format: 2, best: { years: null, bestRating: 30, rivalWins: 1, legendCount: 0 }, run: good }), true, false],
    ];
  }, BEST);
  expect(cases.length, 'm6 22通り').toBe(22);
  for (const [name, raw, expRun, expBest] of cases) {
    await boot(c, { raw });
    const t = await browser.evaluate(({ expRun, expBest, BEST }) => {
      const T = window.__T;
      const gotRun = T.hasResume(); const gotBest = !!T.qs('.best-years');
      if (gotRun !== expRun) return '続きから ' + gotRun + '（期待 ' + expRun + '）';
      if (gotBest !== expBest) return '最高記録 ' + gotBest + '（期待 ' + expBest + '）';
      if (expBest && T.bestShown() !== T.wantBest(BEST)) return '最高記録の値 ' + T.bestShown();
      if (!expRun && T.titleText().indexOf('続き') >= 0) return '読めない続きなのに「続き」の文字が出ている';
      if (!expRun && !!T.restartBtn()) return '続きがないのに「はじめから」がある';
      window.Dopa.ui.startSeed = 31;
      return null;
    }, { expRun, expBest, BEST });
    expect.soft(t, `m6 ${name}：タイトル`).toBe(null);
    if (t) continue;
    await tap(c, expRun ? RESUME : START);
    const p = await browser.evaluate(({ expRun, expBest, BEST }) => {
      const T = window.__T; const S = window.Dopa.save;
      const r = T.saved();
      if (!expRun && (!r || r.format !== 2 || !r.run || r.run.year !== 1 || r.run.seed !== 31 || S.parse(T.raw()).broken)) return '「はじめる」のあとの保存が正しい形でない ' + String(T.raw()).slice(0, 80);
      if (expRun && T.scr() !== 'year') return '「続きから」で year に行かない';
      if (expBest && !expRun && T.j(r.best) !== T.j(BEST)) return '最高記録が書き直しで消えた ' + T.j(r.best);
      // 「続きから」は保存を書き直さないので、書き直しは2年目の始め（yearStarted）で見る。「はじめる」は結果で見る
      const at = T.play(expRun ? (sc, st) => sc === 'year' && st.year === 2 : (sc) => sc === 'result');
      if (at !== (expRun ? 'year' : 'result')) return '遊べない ' + at;
      const r2 = T.saved();
      if (!r2 || r2.format !== 2 || S.parse(T.raw()).broken || !r2.run) return '遊んだあとの保存が正しい形でない ' + String(T.raw()).slice(0, 80);
      if (expBest && !expRun && T.j(r2.best) !== T.j(BEST)) return '遊んだあと最高記録が消えた';
      return null;
    }, { expRun, expBest, BEST });
    expect.soft(p, `m6 ${name}：遊んで正しい形で書き直される`).toBe(null);
  }
  await finish(c);
});

// ===== m7（と m11 の「保存が使えない」）：localStorage が使えない起動 =====
// 1つの形を1つのテストにする（壊し方は1枚のスクリプトより前に入れる init script で、テストの終わりまで残るため）
const BROKEN = [
  ['getter', 'getter が例外'],
  ['undefined', 'undefined'],
  ['null', 'null'],
  ['setItem', 'setItem が例外（満杯）'],
  ['getItem', 'getItem が例外'],
  ['both', 'getItem も setItem も例外'],
];
for (const [pre, label] of BROKEN) {
  test(`save m7 ${pre}`, async ({ app, browser }) => {
    const c = await begin(app, browser, { fast: true, pre });
    await open(c);
    // 壊し方が本当に効いている（効いていなければ、確かめずに合格になる）
    const applied = await browser.evaluate((pre) => {
      if (window.__preError) return '壊せない ' + window.__preError;
      let ls; let threw = false;
      try { ls = window.localStorage; } catch (e) { threw = true; }
      if (pre === 'getter') return threw ? null : 'getter が例外にならない';
      if (pre === 'undefined') return ls === undefined ? null : 'undefined にならない';
      if (pre === 'null') return ls === null ? null : 'null にならない';
      const canGet = (() => { try { ls.getItem('x'); return true; } catch (e) { return false; } })();
      const canSet = (() => { try { ls.setItem('__x', '1'); ls.removeItem('__x'); return true; } catch (e) { return false; } })();
      const want = { setItem: [true, false], getItem: [false, true], both: [false, false] }[pre];
      return canGet === want[0] && canSet === want[1] ? null : '読める ' + canGet + '・書ける ' + canSet;
    }, pre);
    expect(applied, `m7 ${label}：壊し方が効いている`).toBe(null);
    const t = await browser.evaluate(() => [window.__T.scr(), window.__T.hasResume()]);
    expect.soft(t, `m7 ${label}：タイトルが出て「続きから」はない`).toEqual(['title', false]);
    await browser.evaluate(() => { window.Dopa.ui.startSeed = 41; });
    await tap(c, START);
    const p = await browser.evaluate(async () => {
      const T = window.__T;
      const at = await T.autopilot(null, 60000);
      return { at, primary: T.qs('[data-primary]') && T.qs('[data-primary]').textContent, resume: T.hasResume() };
    });
    expect.soft(p, `m7 ${label}：はじめる → ending → タイトルへ まで本物のボタンとタイマーで遊べ、タイトルは「はじめる」だけ`).toEqual({ at: 'title', primary: 'はじめる', resume: false });
    // m11：保存が読めない・書けない起動でも、ending の印は「前の記録なし」として両方（docs/api.md 8.2節）
    if (pre !== 'null') {
      await browser.evaluate(() => { window.Dopa.ui.startSeed = 6; window.__retire = false; window.__T.cueTap(); window.__T.qs('[data-primary]').click(); });
      const m11 = await browser.evaluate(async () => {
        const T = window.__T; const b = [];
        const at = T.play((sc) => sc === 'ending');
        await T.sleep(80);
        if (at !== 'ending') return ['ending に着かない ' + at];
        const rec = window.Dopa.ui.app.record;
        if (!rec || !rec.years || !rec.rating || rec.prev !== null) b.push('record ' + T.j(rec && { years: rec.years, rating: rec.rating, prev: rec.prev }));
        if (!T.qs('.ed-record')) b.push('印が出ない');
        if (T.qs('.ed-record-prev')) b.push('前の記録がないのに「これまで」');
        if (T.qs('[data-primary]').textContent !== 'タイトルへ') b.push('主ボタン');
        return b;
      });
      expect.soft(m11, `m11 保存が使えない（${label}）：ending まで遊べ、印は両方（前の記録なし）`).toEqual([]);
    }
    await finish(c);
  });
}

// 遊んでいる最中に書けなくなる（続きから始めて、途中から setItem が例外）
test('save m7 midway', async ({ app, browser }) => {
  const c = await begin(app, browser, { fast: true });
  await open(c);
  await boot(c, { raw: await serial(c, null, 11) });
  await tap(c, RESUME);
  const p = await browser.evaluate(async () => {
    window.Storage.prototype.setItem = function () { throw new Error('QuotaExceededError'); };
    const at = await window.__T.autopilot(null, 60000);
    return at;
  });
  expect.soft(p, 'm7 続きから始めて途中から setItem が例外 → ending・タイトルへ まで遊べる').toBe('title');
  await finish(c);
});

// ===== m8（と a2 の確かめる起動の側・m10 の確かめる起動の側）：?seed=・?screen=・?preset=・?selftest では保存を読まず書かない =====
test('save m8', async ({ app, browser }) => {
  const c = await begin(app, browser);
  await open(c);
  const raw3 = await serial(c, BEST, 3);
  const P0 = '{"sound":false,"vibe":false}';
  for (const q of ['seed=5', 'screen=title', 'screen=title&preset=returning', 'selftest', 'seed=5&screen=title&selftest']) {
    // 引数なしの1枚で保存（続きあり・音と振動オフ）を置いてから、確かめる起動で開く
    await open(c);
    await browser.evaluate(({ raw3, P0 }) => {
      const K = window.Dopa.config.storage.key;
      localStorage.setItem(K, raw3); localStorage.setItem(K + '.prefs', P0);
    }, { raw3, P0 });
    await open(c, `${PAGE}?${q}`);
    if (q.includes('selftest')) {
      const until = Date.now() + 30_000;
      while (Date.now() < until && !(await browser.evaluate(() => ['pass', 'fail'].includes(document.documentElement.getAttribute('data-selftest'))))) await new Promise((r) => setTimeout(r, 100));
    }
    const r = await browser.evaluate(({ raw3, P0, BEST }) => {
      const T = window.__T; const D = window.Dopa; const st = D.ui.store; const S = D.save; const E = D.engine;
      const K = D.config.storage.key; const bad = [];
      const dom = T.scr() === 'title' && D.ui.app.screen === 'title';
      if (dom && T.hasResume()) bad.push('保存に続きがあるのに「続きから」が出た');
      if (st.enabled()) bad.push('ui.store が止まっていない');
      if (st.loadRun() !== null) bad.push('続きを読んだ');
      if (st.loadBest() !== null) bad.push('最高記録を読んだ');
      if (st.saveRun(S.toRun(E.create({ seed: 4 }))) !== false) bad.push('run を書いた');
      if (st.saveEnd(BEST) !== false) bad.push('saveEnd が書いた');
      if (st.clearRun() !== false) bad.push('clearRun が書いた');
      if (st.saveBest(BEST) !== false) bad.push('saveBest が書いた');
      // m10：prefs も読まず書かない（起動のときに入れた音・振動は初めの値のオン）
      const lp = st.loadPrefs();
      if (lp.sound !== true || lp.vibe !== true) bad.push('prefs を読んだ ' + T.j(lp));
      if (D.ui.sound.on() !== true || D.ui.vibe.on() !== true) bad.push('起動で保存の音・振動の設定を入れた');
      if (st.savePrefs({ sound: true, vibe: true }) !== false) bad.push('savePrefs が書いた');
      const s0 = D.ui.sound.on(); const v0 = D.ui.vibe.on();
      st.togglePref('sound'); st.togglePref('vibe');
      D.ui.sound.set(s0); D.ui.vibe.set(v0);
      if (localStorage.getItem(K) !== raw3) bad.push('保存（最高記録と続き）が変わった');
      if (localStorage.getItem(K + '.prefs') !== P0) bad.push('prefs が変わった ' + localStorage.getItem(K + '.prefs'));
      // a2：確かめる起動では、ui.act がエンジンの例外・rejected をそのまま出す（守りが飲み込まない）
      const ui = D.ui; const orig = E.apply;
      for (const how of ['throw', 'rejected']) {
        let thrown = null; let ret = 'まだ';
        try {
          ui.startGame(3);
          const act = E.actions(ui.app.state)[0];
          E.apply = how === 'throw' ? function () { throw new Error('boom-a2'); } : function (s) { return { state: s, events: [{ type: 'rejected', reason: 'boom-a2r' }] }; };
          try { ret = ui.act(act); } catch (e) { thrown = e; }
        } finally { E.apply = orig; }
        ui.app.state = null; ui.app.events = []; ui.app.live = false; ui.app.abandoned = null;
        if (!thrown || String(thrown.message).indexOf(how === 'throw' ? 'boom-a2' : 'boom-a2r') < 0) bad.push('a2 ' + how + ' の例外が出なかった（守りが飲み込んだ。返り値 ' + String(ret) + '）');
      }
      if (localStorage.getItem(K) !== raw3) bad.push('a2 のあと保存が変わった');
      return bad;
    }, { raw3, P0, BEST });
    expect.soft(r, `m8 ?${q}：保存を読まず書かない（m10 の prefs、a2 の例外をそのまま出す、を含む）`).toEqual([]);
  }
  // 対照：同じ保存を、引数なしの起動では読む（続きから・最高記録が出る、音・振動はオフ）。読む起動で読めることを確かめて、上の「読まない」が保存の形のせいでないことを示す
  await open(c);
  const ctl = await browser.evaluate(() => [window.__T.hasResume(), !!window.__T.qs('.best-years'), window.Dopa.ui.sound.on()]);
  expect.soft(ctl, 'm8 対照：引数なしの起動では、同じ保存の続きから・最高記録が出て、音はオフ').toEqual([true, true, false]);
  await finish(c);
});

// ===== m9：resume を通るが遊ぶと落ちる run → 「続きから」→ 落ちてタイトルに戻る =====
test('save m9', async ({ app, browser }) => {
  const c = await begin(app, browser, { fast: true });
  await open(c);
  const breaks = await browser.evaluate((BEST) => {
    const S = window.Dopa.save; const E = window.Dopa.engine;
    const base = S.toRun(E.create({ seed: 7 }));
    const mod = (fn) => { const r = JSON.parse(JSON.stringify(base)); fn(r); return JSON.stringify({ format: 2, best: BEST, run: r }); };
    return [
      ['money.adjust が文字列', mod((r) => { r.money.adjust = 'x'; })],
      ['money.adjust が null', mod((r) => { r.money.adjust = null; })],
      ['money が {}', mod((r) => { r.money = {}; })],
      ['offers が {}', mod((r) => { r.offers = {}; })],
      ['offers.holds が文字列', mod((r) => { r.offers.holds = 'x'; })],
      ['counts.spins がない', mod((r) => { delete r.counts.spins; })],
      ['history に null', mod((r) => { r.history = [null]; })],
      ['guest が {}', mod((r) => { r.guest = {}; })],
    ];
  }, BEST);
  const fell = [];
  for (const [name, raw] of breaks) {
    await boot(c, { raw });
    if (!(await browser.evaluate(() => window.__T.hasResume()))) continue; // resume が null にした（守りの手前で止まる）
    await tap(c, RESUME);
    const r = await browser.evaluate(async (BEST) => {
      const T = window.__T; const ui = window.Dopa.ui;
      const at = await T.autopilot(null, 15000);
      const s9 = T.saved(); const ab = ui.app.abandoned;
      if (at !== 'title') return '落ちるのにタイトルに戻らない（' + at + '）';
      if (!ab) return 'タイトルに戻ったが abandoned がない（落ちずに ending まで行った？）';
      if (!s9 || s9.run !== null || T.j(s9.best) !== T.j(BEST)) return '保存が run null・最高記録そのままでない ' + String(T.raw()).slice(0, 110);
      if (T.hasResume()) return '「続きから」が残る';
      if (T.titleText().indexOf('続き') >= 0) return '「続き」の文字が残る';
      if (T.problems().length) return '例外・console.error ' + T.problems().join('|');
      ui.startSeed = 42;
      T.qs('[data-primary]').click();
      const p2 = T.play((sc) => sc === 'result');
      if (p2 !== 'result') return '「はじめる」で結果まで遊べない ' + p2;
      return null;
    }, BEST);
    expect.soft(r, `m9 ${name}：続きから → 落ちてタイトルに戻り、run null・最高記録は残り、「はじめる」で遊べる`).toBe(null);
    fell.push(name);
  }
  // 守り（D-052 (1)）まで届く形が、少なくともこの2つある（回217：入れ子の形の壊れ6通りは resume の入口が null にする）。
  // 届く形がなくなったら、この確かめは守りを見張れていない（新しい壊し方を探す）
  expect(fell, 'm9 resume を通って守りまで届いた形').toEqual(['history に null', 'guest が {}']);
  await finish(c);
});

// ===== a1：年をまたいだ知らせ（引退・デビュー）がある年の4月1日から「続きから」→ 知らせは出ず、止まらず進む =====
test('save a1', async ({ app, browser }) => {
  const c = await begin(app, browser);
  let noticeRaw = null; let noticeSeed = null;
  for (const sd of [4, 33, 39, 6, 8, 12, 15, 21]) {
    await boot(c);
    await browser.evaluate((sd) => { window.Dopa.ui.startSeed = sd; }, sd);
    await tap(c, START);
    const r = await browser.evaluate(() => {
      const T = window.__T;
      const at = T.play((sc, st) => sc === 'year' && st.year >= 2 && !!T.qs('.y-news'));
      return at === 'year' && T.qs('.y-news') && window.Dopa.ui.newYearNotice.get() ? T.raw() : null;
    });
    if (r) { noticeRaw = r; noticeSeed = sd; break; }
  }
  expect(noticeRaw, 'a1 知らせのある年に着く seed がある').not.toBe(null);
  // (i) 同じ文書：知らせが出ている年で title を出し直して「続きから」
  await browser.evaluate(() => { window.Dopa.ui.yearRun.reset(true); window.Dopa.ui.show('title'); });
  const s1 = await tap(c, RESUME);
  expect.soft([s1.screen, s1.notice, s1.yr.paused, s1.yr.ticking], `a1 同じ文書で「続きから」→ 知らせは出ず、止まらず進む（seed ${noticeSeed}）`).toEqual(['year', false, false, true]);
  // (ii) 開き直し：知らせのある年の4月1日の保存で開く
  await boot(c, { raw: noticeRaw });
  const yy = await browser.evaluate(() => window.__T.qs('.resume-year').textContent);
  const s2 = await tap(c, RESUME);
  expect.soft([s2.screen, s2.notice, s2.yr.paused, s2.yr.ticking], `a1 知らせのある年（${yy}）の保存を開き直して「続きから」→ 知らせは出ず、止まらず進む`).toEqual(['year', false, false, true]);
  expect.soft(s2.state, 'a1 続きからの state が保存の run と同じ').toBe(JSON.stringify(JSON.parse(noticeRaw).run));
  await finish(c);
});

// ===== a2（保存してよい起動の側）：エンジンが例外 → 続きを消してタイトルへ（D-052）。rejected → 続きを残してタイトルへ（D-053） =====
test('save a2', async ({ app, browser }) => {
  const c = await begin(app, browser);
  for (const how of ['apply が例外', 'apply が rejected を返す', 'actions が例外', 'view が例外（描く途中）']) {
    const keep = how === 'apply が rejected を返す';
    await boot(c, { raw: await serial(c, BEST, null) });
    await browser.evaluate(() => { window.Dopa.ui.startSeed = 13; });
    await tap(c, START);
    const r = await browser.evaluate(({ how, keep, BEST }) => {
      const T = window.__T; const ui = window.Dopa.ui; const We = window.Dopa.engine;
      ui.yearRun.reset(true);
      if (T.scr() !== 'year' || !ui.app.live) return { bad: '準備：year に着かない/live でない' };
      const runBefore = T.saved() && T.saved().run ? T.j(T.saved().run) : null;
      if (!runBefore) return { bad: '準備：年の始めの run が保存にない' };
      const act = We.actions(ui.app.state)[0];
      const oA = We.apply; const oV = We.view; const oAc = We.actions;
      let ret = 'x'; let thrown = null;
      try {
        if (how === 'apply が例外') { We.apply = () => { throw new Error('boom-a2'); }; ret = ui.act(act); }
        else if (how === 'apply が rejected を返す') { We.apply = (st) => { We.apply = oA; return { state: st, events: [{ type: 'rejected', reason: 'boom-a2' }] }; }; ret = ui.act(act); }
        else if (how === 'actions が例外') { We.actions = () => { throw new Error('boom-a2'); }; ret = ui.findAction('advance'); }
        else { We.view = () => { throw new Error('boom-a2'); }; ui.act(act); ui.route(); }
      } catch (e) { thrown = e; }
      We.apply = oA; We.view = oV; We.actions = oAc;
      const sv = T.saved();
      let bad = null;
      if (thrown) bad = '例外が外に出た ' + thrown.message;
      else if (how.indexOf('apply') === 0 && ret !== null) bad = 'ui.act の返り値が null でない';
      else if (T.scr() !== 'title') bad = 'タイトルに戻らない（画面 ' + T.scr() + '）';
      else if (!ui.app.abandoned || (ui.app.abandoned.indexOf('boom-a2') < 0 && ui.app.abandoned.indexOf('断られ') < 0)) bad = 'abandoned の文が違う ' + ui.app.abandoned;
      else if (!sv || T.j(sv.best) !== T.j(BEST)) bad = '最高記録が残っていない ' + String(T.raw()).slice(0, 80);
      else if (keep && (!sv.run || T.j(sv.run) !== runBefore)) bad = 'rejected なのに保存の run が年の始めのまま残っていない';
      else if (!keep && sv.run !== null) bad = '例外なのに保存の run が null でない';
      else if (ui.app.state !== null || ui.app.live) bad = 'state・live が残る';
      else if (keep && !T.hasResume()) bad = 'rejected なのに「続きから」が出ない';
      else if (!keep && T.hasResume()) bad = '「続きから」が出る';
      return { bad, runBefore };
    }, { how, keep, BEST });
    expect.soft(r.bad, `a2 ${how}：保存してよい起動では守りが受けてタイトルに戻る（${keep ? '続きは残す' : '続きを消す'}）`).toBe(null);
    if (keep && !r.bad) {
      // 残った続きから、本当に続けられる（本物のクリック）
      const s = await tap(c, RESUME);
      const run = await browser.evaluate((st) => window.__T.j(window.Dopa.save.toRun(JSON.parse(st))), s.state);
      expect.soft([s.screen, s.live, run === r.runBefore], 'a2 rejected のあと残った続きから「続きから」で続けられる').toEqual(['year', true, true]);
    }
  }
  await finish(c);
});

// ===== a3：「続きから」の入口（画面を描く手前）で例外 → 続きを消してタイトルに戻る =====
test('save a3', async ({ app, browser }) => {
  const c = await begin(app, browser);
  await boot(c, { raw: await serial(c, BEST, 9) });
  await browser.evaluate(() => { window.Dopa.ui.onNewGame(() => { throw new Error('hook-boom-a3'); }); });
  const s = await tap(c, RESUME);
  const sv = JSON.parse(s.raw);
  expect.soft(s.screen, 'a3 入口で例外 → タイトルに戻る').toBe('title');
  expect.soft(String(s.abandoned).includes('hook-boom-a3'), `a3 abandoned に例外の文（${s.abandoned}）`).toBe(true);
  expect.soft(sv && [sv.run, sv.best], 'a3 保存の run が null・最高記録は残る').toEqual([null, BEST]);
  expect.soft(await browser.evaluate(() => window.__T.hasResume()), 'a3 「続きから」が出ない').toBe(false);
  await finish(c);
});

// ===== m10：音と振動の設定 prefs（キー dopautagassen.v1.prefs） =====
test('save m10', async ({ app, browser }) => {
  const c = await begin(app, browser);
  await boot(c);
  // 初めの値：保存なし → どちらもオン。開いただけでは何も書かない
  const p1 = await browser.evaluate(() => {
    const T = window.__T; const ui = window.Dopa.ui;
    return { s: ui.sound.on(), v: ui.vibe.on(), attr: T.qs('[data-sound]') && T.qs('[data-sound]').getAttribute('data-sound'), praw: T.praw(), raw: T.raw(), vib: ui.vibe.supported() };
  });
  expect.soft(p1, 'm10 保存なし：音・振動ともオン、開いただけでは書かない').toEqual({ s: true, v: true, attr: 'on', praw: null, raw: null, vib: p1.vib });
  // 音を切りかえる（本物のクリック）→ prefs が書かれ、KEY は触らない。そのあとの cue は why off
  await tap(c, '[data-sound]');
  const p2 = await browser.evaluate(() => {
    const T = window.__T; const ui = window.Dopa.ui;
    ui.sound.cue('win');
    return { praw: T.praw(), raw: T.raw(), attr: T.qs('[data-sound]').getAttribute('data-sound'), on: ui.sound.on(), why: ui.sound.log[0].why };
  });
  expect.soft(p2, 'm10 音を切りかえ：prefs {"sound":false,"vibe":true}、KEY は null、data-sound off、cue は why off').toEqual({ praw: '{"sound":false,"vibe":true}', raw: null, attr: 'off', on: false, why: 'off' });
  let wantVibe = true;
  if (p1.vib) {
    await tap(c, '[data-vibe]');
    const p3 = await browser.evaluate(() => {
      const T = window.__T; const ui = window.Dopa.ui;
      ui.vibe.buzz('rank');
      return { praw: T.praw(), attr: T.qs('[data-vibe]').getAttribute('data-vibe'), on: ui.vibe.on(), why: ui.vibe.log[0].why };
    });
    expect.soft(p3, 'm10 振動を切りかえ：prefs {"sound":false,"vibe":false}、data-vibe off、buzz は why off').toEqual({ praw: '{"sound":false,"vibe":false}', attr: 'off', on: false, why: 'off' });
    wantVibe = false;
  } else {
    expect.soft(await browser.evaluate(() => !!window.__T.qs('[data-vibe]')), 'm10 振動できない端末では振動の切りかえを出さない').toBe(false);
  }
  const saved1 = await browser.evaluate(() => window.__T.praw());
  // 開き直す（本当に読み直す）→ オフのまま。開き直しただけでは保存は変わらない
  await reopen(c);
  const p4 = await browser.evaluate(() => {
    const T = window.__T; const ui = window.Dopa.ui;
    ui.sound.cue('win');
    return { s: ui.sound.on(), v: ui.vibe.on(), attr: T.qs('[data-sound]').getAttribute('data-sound'), vattr: T.qs('[data-vibe]') ? T.qs('[data-vibe]').getAttribute('data-vibe') : null, why: ui.sound.log[0].why, praw: T.praw(), raw: T.raw() };
  });
  expect.soft(p4, 'm10 開き直してもオフのまま').toEqual({ s: false, v: wantVibe, attr: 'off', vattr: p1.vib ? 'off' : null, why: 'off', praw: saved1, raw: null });
  // もう一度押すと on に戻り保存される
  await tap(c, '[data-sound]');
  const p5 = await browser.evaluate(() => [JSON.parse(window.__T.praw()).sound, window.__T.qs('[data-sound]').getAttribute('data-sound')]);
  expect.soft(p5, 'm10 もう一度押す → on に戻り、prefs の sound が true').toEqual([true, 'on']);

  // 読めない・形が違う prefs 10通り：項目ごとに初めの値（オン）か保存の値。例外なし。開いただけでは書き換えない
  const bads = [
    ['x', true, true], ['', true, true], ['null', true, true], ['[]', true, true], ['"s"', true, true], ['{"sound":"no","vibe":1}', true, true],
    ['{"sound":false}', false, true], ['{"vibe":false,"extra":1}', true, false], ['{"sound":false,"vibe":false}', false, false], ['{"sound":true,"vibe":true}', true, true],
  ];
  for (const [s, wantS, wantV] of bads) {
    await boot(c, { prefs: s });
    const g = await browser.evaluate(() => ({ sound: window.Dopa.ui.sound.on(), vibe: window.Dopa.ui.vibe.on(), praw: window.__T.praw(), screen: window.__T.scr() }));
    expect.soft(g, `m10 prefs「${s}」`).toEqual({ sound: wantS, vibe: wantV, praw: s, screen: 'title' });
  }

  // m3（T-403）：続きがあるタイトルで試聴・遊び方を行き来しても、続きと最高記録は変わらない。「はじめから」の1回目は面を行き来すると取り消される
  const run21 = await serial(c, BEST, 21);
  await boot(c, { raw: run21, prefs: '{"sound":false,"vibe":true}' });
  const k0 = await browser.evaluate(() => ({ raw: window.__T.raw(), run: JSON.stringify(window.Dopa.ui.titleRun), best: JSON.stringify(window.Dopa.ui.titleBest) }));
  for (const name of ['sounds', 'howto', 'sounds']) {
    await tap(c, `[data-face-open="${name}"]`);
    expect.soft(await browser.evaluate(() => window.Dopa.ui.titleFace), `m10(m3) ${name} の面に切りかわる`).toBe(name);
    if (name === 'sounds') {
      await tap(c, '.tt-tune[data-genre="y90"][data-tune="3"]');
      await tap(c, '.tt-tune[data-genre="y90"][data-tune="3"]');
    }
    await tap(c, '[data-back]');
    const b = await browser.evaluate(() => [window.Dopa.ui.titleFace, window.__T.hasResume(), window.__T.raw()]);
    expect.soft(b, `m10(m3) ${name} から戻ると main の面で「続きから」があり、KEY は1バイトも変わらない`).toEqual(['main', true, k0.raw]);
  }
  const k1 = await browser.evaluate(() => ({ raw: window.__T.raw(), run: JSON.stringify(window.Dopa.ui.titleRun), best: JSON.stringify(window.Dopa.ui.titleBest) }));
  expect.soft(k1, 'm10(m3) titleRun・titleBest・KEY が変わらない').toEqual(k0);
  await tap(c, RESTART);
  expect.soft(await browser.evaluate(() => window.__T.restartBtn().getAttribute('aria-pressed')), 'm10(m3) 「はじめから」の1回目で armed').toBe('true');
  await tap(c, '[data-face-open="howto"]');
  await tap(c, '[data-back]');
  const rb = await browser.evaluate(() => { const r = window.__T.restartBtn(); return r && [r.getAttribute('aria-pressed'), r.textContent, window.__T.raw()]; });
  expect.soft(rb, 'm10(m3) 面を行き来すると「はじめから」の1回目は取り消され、KEY は同じ').toEqual(['false', 'はじめから', k0.raw]);
  const sr = await tap(c, RESUME);
  const run = await browser.evaluate((st) => window.__T.j(window.Dopa.save.toRun(JSON.parse(st))), sr.state);
  expect.soft([sr.screen, run === JSON.stringify(JSON.parse(k0.raw).run), sr.raw === k0.raw], 'm10(m3) 行き来のあと「続きから」で保存の run のまま続けられる').toEqual(['year', true, true]);
  expect.soft(await browser.evaluate(() => window.__T.praw()), 'm10(m3) 行き来で prefs は変わらない').toBe('{"sound":false,"vibe":true}');

  // 遊び通して ending まで：prefs は残り、KEY の形は {format, best, run} のまま
  await boot(c, { prefs: '{"sound":false,"vibe":false}' });
  await browser.evaluate(() => { window.Dopa.ui.startSeed = 4; });
  await tap(c, START);
  const p7 = await browser.evaluate(() => {
    const T = window.__T;
    const kRun = T.saved(); const at = T.play((sc) => sc === 'ending'); const kEnd = T.saved();
    return { at, praw: T.praw(), kRun: Object.keys(kRun || {}), kEnd: Object.keys(kEnd || {}), endRun: kEnd && kEnd.run, endBest: !!(kEnd && kEnd.best) };
  });
  expect.soft(p7, 'm10 はじめる → ending まで遊ぶ：prefs は変わらず、KEY は {format, best, run}（ending で best あり・run null）').toEqual({ at: 'ending', praw: '{"sound":false,"vibe":false}', kRun: ['format', 'best', 'run'], kEnd: ['format', 'best', 'run'], endRun: null, endBest: true });
  await finish(c);
});

// ===== m11：最高記録の更新の知らせ（ending の印・札・「これまで」・保存・音） =====
// 「保存が使えない」形は上の save m7 の各テストが見る
test('save m11', async ({ app, browser }) => {
  const c = await begin(app, browser, { fast: true });
  const LOWP = { years: 1, bestRating: 1.0, rivalWins: 0, legendCount: 0 };
  const HIGHP = { years: 99, bestRating: 99.5, rivalWins: 9, legendCount: 9 };
  const sub = async (label, seed, prev, opts = {}) => {
    await boot(c, { raw: prev ? await serial(c, prev, null) : null });
    return browser.evaluate(async ({ label, seed, opts }) => {
      const T = window.__T; const bad = []; const good = [];
      window.__retire = false; window.Dopa.ui.startSeed = seed;
      T.qs('[data-primary]').click();
      const r = await T.endRun11(label, opts, bad);
      if (r && r.noretire) return { noretire: true };
      if (r) T.check11(label, r, opts, bad, good);
      return { bad, good, t: r && r.t };
    }, { label, seed, opts });
  };
  const probe = await sub('（probe）前なし', 6, null);
  expect.soft(probe.bad, 'm11 前の最高記録なし（seed 6）').toEqual([]);
  const T6 = probe.t;
  expect(T6, 'm11 seed 6 の今回の記録が取れる').toBeTruthy();
  for (const [label, seed, prev] of [
    ['前が短く低い', 6, LOWP],
    ['前が長く高い', 6, HIGHP],
    ['前がない', 8, null],
    ['年数だけ前が長い', 6, { years: 99, bestRating: Math.max(0, T6.bestRating - 1), rivalWins: 0, legendCount: 0 }],
    ['視聴率だけ前が高い', 6, { years: Math.max(0, T6.years - 1), bestRating: 99.5, rivalWins: 0, legendCount: 0 }],
    ['前が今回と同じ（更新にしない）', 6, { years: T6.years, bestRating: T6.bestRating, rivalWins: 0, legendCount: 0 }],
  ]) {
    const r = await sub(label, seed, prev);
    expect.soft(r.bad, `m11 ${label}`).toEqual([]);
    expect.soft(r.good.length, `m11 ${label}：確かめた`).toBe(1);
  }
  // 勇退で終わる道（勇退の1回押しで進まず音も増えない、2回で ending）
  for (const [label, prev] of [['勇退・前が短く低い', LOWP], ['勇退・前が長く高い', HIGHP], ['勇退・前がない', null]]) {
    let done = null;
    for (const sd of [4, 33, 39]) { done = await sub(label, sd, prev, { retire: true }); if (!done.noretire) break; }
    expect(done.noretire, `m11 ${label}：seed 4・33・39 で勇退できる`).toBeFalsy();
    expect.soft(done.bad, `m11 ${label}`).toEqual([]);
    expect.soft(done.good.length, `m11 ${label}：確かめた`).toBe(1);
  }
  // 続きから：再開した直後の ui.app.record は null、ending の印は保存の最高記録で決まる
  for (const [label, prev] of [['続きから・前が短く低い', LOWP], ['続きから・前が長く高い', HIGHP]]) {
    await boot(c, { raw: await serial(c, prev, 21) });
    expect.soft(await browser.evaluate(() => window.Dopa.ui.app.record), `m11 ${label}：開いた直後に record がない`).toBe(null);
    const s = await tap(c, RESUME);
    expect.soft(s.record, `m11 ${label}：続きからの直後に record が null`).toBe(null);
    const r = await browser.evaluate(async (label) => {
      const T = window.__T; const bad = []; const good = [];
      const x = await T.endRun11(label, {}, bad);
      if (x) T.check11(label, x, {}, bad, good); else bad.push('ending に着かない');
      return { bad, good };
    }, label);
    expect.soft(r.bad, `m11 ${label}`).toEqual([]);
    expect.soft(r.good.length, `m11 ${label}：確かめた`).toBe(1);
  }
  // 続けて2回遊ぶ（同じ文書）：2回目の前の記録は1回目の保存。ending のあと同じ文書で「続きから」→ record は null に戻る
  await boot(c);
  const two = await browser.evaluate(async () => {
    const T = window.__T; const ui = window.Dopa.ui; const S = window.Dopa.save; const E = window.Dopa.engine;
    const bad = []; const good = [];
    window.__retire = false; ui.startSeed = 6;
    T.qs('[data-primary]').click();
    const r1 = await T.endRun11('2回遊ぶ（1回目）', {}, bad);
    if (r1) T.check11('2回遊ぶ（1回目）', r1, {}, bad, good);
    const saved1 = T.saved();
    T.qs('[data-primary]').click(); // タイトルへ
    if (T.scr() !== 'title') bad.push('タイトルに戻らない');
    ui.startSeed = 8;
    T.qs('[data-primary]').click(); // はじめる
    if (ui.app.record !== null) bad.push('新しいゲームの直後に record が null でない');
    const r2 = await T.endRun11('2回遊ぶ（2回目）', {}, bad);
    if (r2) {
      if (T.j(r2.prevBest) !== T.j(saved1.best)) bad.push('2回目の前の記録が1回目の保存でない ' + T.j(r2.prevBest) + ' ' + T.j(saved1.best));
      T.check11('2回遊ぶ（2回目）', r2, {}, bad, good);
    } else bad.push('2回目が ending に着かない');
    localStorage.setItem(T.key(), S.serialize({ best: saved1.best, run: S.toRun(E.create({ seed: 21 })) }));
    if (ui.app.record === null) bad.push('2回目の ending のあと record が null（残っている前提の確かめにならない）');
    ui.show('title');
    if (!T.hasResume()) bad.push('書いた続きが「続きから」に出ない');
    else {
      T.qs('[data-resume]').click();
      if (ui.app.record !== null) bad.push('ending のあと「続きから」で再開しても record が null に戻らない');
    }
    return { bad, good };
  });
  expect.soft(two.bad, 'm11 続けて2回遊ぶ').toEqual([]);
  expect.soft(two.good.length, 'm11 続けて2回遊ぶ：2回とも確かめた').toBe(2);
  await finish(c);
});

// ===== m12：描いたあとにエンジンの外から state を壊す（view だけが落ちる）→ タイマーの守りが知らせを出さずタイトルに戻す =====
// タイマーは縮めない（描いてから壊すまでのあいだに fire しないように。下敷きと同じ）
for (const which of ['year', 'show']) {
  test(`save m12 ${which}`, async ({ app, browser }) => {
    const c = await begin(app, browser);
    await boot(c);
    const r = await browser.evaluate(async (which) => {
      const T = window.__T; const ui = window.Dopa.ui; const We = window.Dopa.engine;
      ui.pace.reset(true);
      ui.startGame(1);
      if (which === 'show' && !ui.drive(ui.at('show', 1))) return '本番まで進められない';
      ui.pace.reset(false);
      ui.show(which);
      await T.sleep(60);
      if (T.scr() !== which) return which + ' に着かない（画面 ' + T.scr() + '）';
      ui.app.state.feed = null; // 描いたあとで壊す
      let viewThrows = false; try { We.view(ui.app.state); } catch (e) { viewThrows = true; }
      if (!viewThrows) return '壊し方が効いていない（view が落ちない）';
      const until = Date.now() + 5000; // year の1歩は約1.1秒、本番の最初の perform は約1.8秒（早送りでない）
      while (Date.now() < until && T.scr() !== 'title') await T.sleep(50);
      if (T.scr() !== 'title') return 'タイマーの view が落ちてもタイトルに戻らない（画面 ' + T.scr() + '）';
      if (!ui.app.abandoned) return '捨てた印（ui.app.abandoned）がない';
      return null;
    }, which);
    expect.soft(r, `m12 ${which}：描いたあとに state を壊す → タイマーの守りでタイトルに戻る`).toBe(null);
    await finish(c); // 例外が外に出ていない（window の error が0件）
  });
}
