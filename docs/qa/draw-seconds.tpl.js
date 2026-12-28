// docs/qa/draw-seconds.tpl.js（qa 回615 の道具の分。T-816）
// 画面が本当に使う抽選の演出の長さ（ui.motion.log の ms）と、sim が数える秒（config.sim.drawSeconds）が同じことを見る。
// 本物のボタンを押して、(1) 1回ごとに config の式と比べ、(2) 3つの遊び方の1年ごとに、Dopa.sim.playRun の秒から engine.yearSeconds を引いた数と比べる。
// はじめの12回は、演出が自然に終わるまで待って、実際に掛かった時間も出す。
// tests/flow/draw-seconds-places.test.js が落ちたときと、抽選の演出を変えたときに回す（約3分）：
//   node tools/build.mjs
//   node tools/shot.mjs title --no-presets --no-build --sizes 390x844 --motion normal --eval docs/qa/draw-seconds.tpl.js
(async () => {
  const ui = Dopa.ui, E = Dopa.engine, cfg = Dopa.config, t = cfg.sim.drawSeconds, R = cfg.gacha.rarities;
  if (document.documentElement.getAttribute('data-preset') || new URLSearchParams(location.search).get('screen') !== 'title') return 'skip';
  const $ = (s) => document.querySelector(s);
  ui.motion.live(true);
  if (!ui.draw.play.can()) return { ok: false, text: 'NG 演出が動かない設定' };
  const DRAW = ['plan', 'sponsor', 'host', 'cast', 'stage'];
  const fails = []; const seen = {}; let draws = 0, years = 0, natural = [];
  // 1回の抽選：本物のボタンを押して、記録の ms を読み、止める
  const press = (a) => {
    const sel = a.type === 'draw' ? '[data-draw]' : a.type === 'redraw' ? '[data-redraw="' + (a.at === undefined || a.at === null ? 'all' : a.at) + '"]' : '[data-next]';
    const b = $(sel);
    if (!b || b.disabled) throw new Error('ボタンがない ' + sel + ' ' + JSON.stringify(a) + ' ' + ui.app.state.phase);
    const n = ui.motion.log[0] || null;
    const what = ui.app.state.phase;
    b.click();
    const e = ui.motion.log[0];
    const drawn = (ui.app.events || []).find((x) => x.type === 'drawn');
    return { entry: e && e !== n && /^draw:/.test(e.name) ? e : null, drawn, what };
  };
  const expect = (d) => {
    if (d.what === 'plan' || d.what === 'sponsor') return t.wheel;
    const sum = (l) => d.items.reduce((a, x) => a + l[R.indexOf(x.rarity)], 0);
    if (d.what === 'host') return sum(t.host);
    return d.again ? sum(t.one) : t.set[d.what] + sum(t.many);
  };
  const run = async (seed, policy, maxYear, random) => {
    const sim = random ? null : Dopa.sim.playRun({ seed, mode: 'normal', policy });
    ui.newGame(seed);
    ui.route();
    let acc = 0, guard = 0, x = seed * 7 + 3;
    const rnd = (n) => { x = (x * 48271) % 2147483647; return x % n; };
    while (ui.app.state && ui.app.state.phase !== 'ending' && guard++ < 3000) {
      const st = ui.app.state;
      let a = Dopa.sim.decide(st, policy);
      if (random && DRAW.indexOf(st.phase) >= 0) { const red = E.actions(st).filter((z) => z.type === 'redraw'); if (red.length && rnd(3) !== 0) a = red[rnd(red.length)]; }
      if (DRAW.indexOf(st.phase) >= 0 && (a.type === 'draw' || a.type === 'redraw')) {
        const got = press(a);
        if (!got.entry || !got.drawn) throw new Error('演出の記録がない ' + st.phase + ' ' + JSON.stringify(a));
        const d = got.drawn, ms = got.entry.ms; draws++; acc += ms;
        if (got.entry.name !== 'draw:' + d.what) fails.push('名前 ' + got.entry.name + ' ' + d.what);
        const key = d.what + (d.again ? ':one' : ':all') + ':' + (d.items.length === 1 ? d.items[0].rarity : 'SSR' + d.items.filter((y) => y.rarity === 'SSR').length);
        (seen[key] = seen[key] || new Set()).add(ms);
        if (Math.abs(expect(d) * 1000 - ms) > 1e-6) fails.push(seed + ' ' + policy + ' ' + key + ' sim ' + expect(d) + ' 画面 ' + ms);
        ui.draw.play.stop();
        if (got.entry.endedAt === null) throw new Error('止まらない');
      } else if (DRAW.indexOf(st.phase) >= 0 && a.type === 'next') {
        press(a);
      } else {
        if (st.phase === 'result' && sim) {
          const k = sim.yearRows[years_of(st)];
          const want = (k.seconds - E.yearSeconds(st)) * 1000;
          years++;
          if (Math.abs(want - acc) > 1e-6) fails.push(seed + ' ' + policy + ' ' + st.year + '年目 sim ' + want + 'ms 画面 ' + acc + 'ms');
        }
        if (st.phase === 'result') { acc = 0; if (st.year >= maxYear) break; }
        ui.act(a); ui.route();
      }
      if (fails.length > 20) break;
    }
  };
  const years_of = (st) => st.year - 1;
  const t0 = performance.now();
  try {
    // 自然に終わるのを待って、実際に掛かった時間も比べる（少数）
    ui.newGame(5); ui.route();
    for (let i = 0; i < 400 && natural.length < 12; i++) {
      const st = ui.app.state; let a = Dopa.sim.decide(st, 'spend');
      if (DRAW.indexOf(st.phase) >= 0 && (a.type === 'draw' || a.type === 'redraw')) {
        const got = press(a);
        if (!got.entry || !got.drawn) throw new Error('演出の記録がない ' + st.phase + ' ' + JSON.stringify(a));
        if (natural.length < 6 || got.drawn.again) {
          const lim = performance.now() + 30000;
          while (got.entry.endedAt === null && performance.now() < lim) await new Promise((r) => setTimeout(r, 20));
          natural.push({ what: got.drawn.what, again: !!got.drawn.again, ms: got.entry.ms, real: Math.round(got.entry.endedAt - got.entry.startedAt), skipped: got.entry.skipped });
        } else ui.draw.play.stop();
      } else if (DRAW.indexOf(st.phase) >= 0) press(a);
      else { ui.act(a); ui.route(); }
    }
    for (let seed = 1; seed <= 40 && performance.now() - t0 < 200000; seed++) for (const p of ['none', 'spend', 'save']) await run(seed, p, 4, false);
    for (let seed = 101; seed <= 180 && performance.now() - t0 < 270000; seed++) await run(seed, 'spend', 3, true);
  } catch (e) { fails.push(String(e.stack || e)); }
  const out = {}; Object.keys(seen).sort().forEach((k) => (out[k] = [...seen[k]]));
  return { ok: !fails.length, text: (fails.length ? 'NG\n' + fails.slice(0, 20).join('\n') : 'OK') + '\n抽選 ' + draws + ' 回・年の照らし ' + years + '\n' + JSON.stringify(out) + '\n' + JSON.stringify(natural) };
})()
