'use strict';
// ドパ歌のエンジンの入口（docs/api.md 3節〜7節・13節。Dopa.engine）。create・actions・apply・view と、暦（advance）・履歴・1年の秒数。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。apply は渡された state を書き換えず、新しい state とイベントを返す。
// view・actions は乱数を引かない。数値と文はすべて config。
//
// M8（T-802b。docs/api.md 13節。D-106・D-107）で作り直した（前の流れの最後の形は 819ab34）。いまの1年：
//   year（4月1日。保存はここ）→ advance で最初の抽選の日へ → 抽選5つ：plan → sponsor → host → cast → stage（どれも draw → 引き直すなら redraw → proceed。draws.js）
//   → year（10月10日）→ advance で大晦日まで → show（perform ×8 → proceed）→ result（nextYear・retire・toEnding）→ year か ending（finish）
//
// state の形（JSON にできる素の値だけ）：
//   { v, game: 'uta', seed, rng, mode,
//     year, target, missStreak, phase, day,
//     singers: [singer], relations: [relation], nextSingerId,    // singers.js の形
//     done: [予定のイベントのキー],                              // 今年閉じた予定のイベント（キーは phase の名前と同じ）
//     event: { key, day, random } | null,                        // いま開いているイベント
//     tickets, gacha: { stage, pity, wheel, festId, seen },      // 引き直し券（通算）と、抽選の進み（draws.js の頭の注）
//     choices: { theme, sponsor, host, stage }, guest,           // 今年の抽選で決まったもの（同じ注。決まる前は null）
//     cast: [{ id, team }],                                      // 今年の出場者（歌手ガチャまで空）。並びが歌う順で、朱組・銀組は交互（docs/api.md 13.4）
//     order: [singerId] | null,                                  // 本番の曲順（本番に入るときに cast の並びから作る。show.js の頭の注）
//     show: show.js の形 | null,                                 // 本番の進み（本番に入るときに作る。結果の判定が読む）
//     farewellHints: [singerId], farewells: [{ id, name, year }], // 引退のほのめかしと、引退した歌手（年をまたいで残す。growth.js の頭の注）
//     air: { key }, lastPlan: { theme } | null,  // 今年の空気と、去年の企画（plan.js の頭の注）
//     judged: result.js の形 | null, history: [result.js の形],  // 今年の結果の判定と、年ごとの結果（history は年をまたいで残す）
//     ending: { reason } | null, finished,                       // 終わり（retire・toEnding で ending、finish で finished が true）
//     feed: [feedItem],                                          // 今年の履歴（古い順。月の見出しは持たず、view で入れる）
//     counts: { steps: { month, week, day }, opened, show, performs } }  // 今年の秒数の材料（下の yearSeconds）
//       steps：advance の歩みの回数。opened：eventOpened の回数。show：本番に入ったら 1。performs：perform の回数
//
// 乱数を引く順（変えると、同じシードの結果が全部変わる。docs/api.md 1節）：
//   create：singers.createRoster（singers.js の順）。年の始めに決まる空気（plan.draw）と抽選の材料（draws.startYear）は別の乱数の流れで、本筋の乱数（state.rng）を進めない
//   draw・redraw：draws.js の頭の注の順　抽選の proceed：引かない
//   advance：4月1日からの1歩（最初の抽選の日へ飛ぶ）は引かない。ほかは1日ごとに (1) 日ごとの予定の履歴（乱数なし）→ (2) 予定のイベントの日なら開いて止まる（乱数なし）
//            → (3) 軽いトラブル（trouble.rollLight。10月11日〜12月30日だけ。起きたら、その日は終わり）→ (4) 何も起きなければ calendar.rollAmbient の順
//   perform：weighted を1回（出来。show.js の gradeProbs）　show の proceed・retire・toEnding・finish：引かない
//   nextYear：growth.nextYear の順

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const uta = {};

  function modeOf() {
    // MVP は通常だけ（D-011、企画書8節）
    return Dopa.util.find(Dopa.config.modes, 'normal') || Dopa.config.modes[0];
  }

  function emptyCounts() {
    return { steps: { month: 0, week: 0, day: 0 }, opened: 0, show: 0, performs: 0 };
  }

  // 年の始め（4月1日、day 0）。年ごとのものを空にし、今年の空気と抽選の材料を決める（state の year・singers・lastPlan は、もう今年のもの）
  function startYear(state) {
    state.phase = 'year';
    state.day = 0;
    state.done = [];
    state.event = null;
    state.order = null;
    state.show = null;
    state.judged = null;
    state.feed = [];
    state.counts = emptyCounts();
    state.air = Dopa.plan.draw(state);
    Dopa.draws.startYear(state);
  }

  // options: { seed, mode, longNames }。longNames（docs/api.md 3節「longNames の決まり」）は1年目の顔ぶれの名前だけを長くする
  // （名前は別の乱数の流れなので、本流の乱数と名前のほかの state は longNames なしと同じ。state に印は持たない）
  uta.create = function (options) {
    const opts = options || {};
    const config = Dopa.config;
    const seed = Dopa.rng.toSeed(opts.seed === undefined ? 1 : opts.seed);
    const rng = Dopa.rng.create(seed);
    const roster = Dopa.singers.createRoster(rng, { longNames: !!opts.longNames });
    const state = {
      v: config.storage.stateVersion, // state の形の版（save.js の toRun・resume と同じ定数を読む）
      game: 'uta',
      seed,
      rng: rng.save(),
      mode: modeOf().key,
      year: 1,
      target: config.producer.targetStart,
      missStreak: 0,
      tickets: config.gacha.tickets.start,
      singers: roster.singers,
      relations: roster.relations,
      nextSingerId: roster.nextId,
      farewellHints: [],
      farewells: [],
      history: [],
      ending: null,
      finished: false,
      lastPlan: null,
    };
    startYear(state);
    return state;
  };

  // ---------------------------------------------------------------------------
  // 操作（docs/api.md 5節・13.2）。先頭（actions()[0]）は、いつもいちばん先へ進む操作
  // ---------------------------------------------------------------------------

  function showDone(state) {
    return !!(state.show && state.show.index >= state.show.total);
  }

  // 結果の操作：更迭なら toEnding だけ、そうでなければ nextYear。勇退を選べる年（canRetire）は続けて retire（取り返せない選択なので先頭にしない）
  function resultActions(state) {
    const j = state.judged;
    if (j.verdict === 'fired') return [{ type: 'toEnding' }];
    return [{ type: 'nextYear' }].concat(j.canRetire ? [{ type: 'retire' }] : []);
  }

  uta.actions = function (state) {
    const p = state.phase;
    if (Dopa.draws.isDraw(p)) return state.gacha.stage === 'done' ? [{ type: 'proceed' }].concat(Dopa.draws.redraws(state)) : [{ type: 'draw' }];
    if (p === 'year') return [{ type: 'advance' }];
    if (p === 'show') return [{ type: showDone(state) ? 'proceed' : 'perform' }];
    if (p === 'result') return resultActions(state);
    if (p === 'ending') return state.finished ? [] : [{ type: 'finish' }];
    return [];
  };

  function reject(state, reason) {
    return { state, events: [{ type: 'rejected', reason }] };
  }

  // 予定のイベントを開く（eventOpened。docs/api.md 6節）。key は phase の名前
  function openEvent(state, events, key) {
    state.phase = key;
    state.event = { key, day: state.day, random: false };
    state.counts.opened += 1;
    events.push({ type: 'eventOpened', key, day: state.day, random: false, detail: null });
    if (key === 'show') {
      state.counts.show = 1;
      // 本番の始まり（曲順の枠と、番組全体の効き目のキー。show.js）
      events.push(Object.assign({ type: 'showStarted' }, Dopa.show.start(state)));
    }
  }

  // イベントを閉じる（docs/api.md 6節の並び：その操作のイベント → eventClosed → fed）。next は次の phase、summary は履歴の行の文
  function closeEvent(state, events, next, summary) {
    const key = state.event.key;
    state.done.push(key);
    state.event = null;
    const item = Dopa.calendar.feedItem(state.day, 'event', summary);
    state.feed.push(item);
    state.phase = next;
    events.push({ type: 'eventClosed', key, next, summary, delta: 0 });
    events.push({ type: 'fed', items: [{ ...item }] });
  }

  // 次の抽選を開く（その日へ飛ぶ。飛ばした日のできごとは引かない）
  function openDraw(state, events, key) {
    state.day = Dopa.calendar.dayIndex(Dopa.config.calendar.eventDates[key]);
    state.gacha.stage = 'ready';
    openEvent(state, events, key);
  }

  // 抽選の操作（draws.js）。本筋の乱数で引く
  const drawing = (run) => (state, events, action) => {
    const rng = Dopa.rng.create(state.rng);
    run(state, rng, events, action);
    state.rng = rng.save();
  };

  // 抽選を閉じて、次の抽選か、10月からの年の進行へ
  function closeDraw(state, events) {
    const next = Dopa.draws.after(state.phase);
    closeEvent(state, events, next || 'year', Dopa.draws.summary(state));
    if (next) openDraw(state, events, next);
    else state.gacha.stage = 'ready';
  }

  // 4月1日からの1歩：今年の空気と裏番組を履歴に入れ（主な話）、最初の抽選の日へ飛ぶ
  function doFirstStep(state, events) {
    const item = Dopa.calendar.feedItem(0, 'event', Dopa.plan.yearText(state));
    const key = Dopa.draws.after(null);
    state.feed.push(item);
    state.counts.steps.month += 1;
    events.push({ type: 'advanced', from: 0, to: Dopa.calendar.dayIndex(Dopa.config.calendar.eventDates[key]), period: 'month' });
    events.push({ type: 'fed', items: [{ ...item }] });
    openDraw(state, events, key);
  }

  function doAdvance(state, events) {
    if (state.day === 0) return doFirstStep(state, events);
    const cal = Dopa.calendar;
    const texts = Dopa.config.feedTexts;
    const rng = Dopa.rng.create(state.rng);
    const from = state.day;
    const step = cal.stepTarget(from);
    const announceDay = cal.dayIndex(Dopa.config.calendar.eventDates.announce);
    const isCast = (id) => state.cast.some((c) => c.id === id);
    const { singerWeight } = Dopa.config.ambient;
    const weightOf = (s) => (isCast(s.id) ? singerWeight.cast : singerWeight.other); // だれの勢い・人気が動くか（D-115 (1)）
    const items = [];
    const momentum = [];
    let opened = null;
    while (state.day < step.target) {
      state.day += 1;
      const day = state.day;
      // (1) 日ごとの予定の履歴と、出場歌手の発表の行（D-107 (a2)）
      const note = cal.dailyNoteOn(day);
      if (note) items.push(cal.feedItem(day, 'event', note, { major: false })); // 決めたことではないので小さな動き
      if (day === announceDay) items.push(cal.feedItem(day, 'event', cal.fill(texts.announce, { count: state.cast.length })));
      // (2) 予定のイベントの日（キーと同じ名前の phase を開く）
      const key = cal.eventOn(day);
      if (key && !state.done.includes(key)) {
        opened = key;
        break;
      }
      // (3) 軽いトラブル（履歴の行だけ）
      const light = Dopa.trouble.inPeriod(state, day) && Dopa.trouble.rollLight(state, rng, day);
      if (light) {
        items.push(light.item);
        continue;
      }
      // (4) 勢い・人気の上下（出場する歌手の分は主な話）と、他局・世の中の動き
      const amb = cal.rollAmbient(rng, state.singers, day, { isFollowed: isCast, weightOf });
      if (amb.item) items.push(amb.item);
      if (amb.momentum) momentum.push(amb.momentum);
    }
    state.rng = rng.save();
    state.counts.steps[step.period] += 1;
    state.feed.push(...items);
    events.push({ type: 'advanced', from, to: state.day, period: step.period });
    for (const m of momentum) events.push(Object.assign({ type: 'momentum' }, m));
    if (items.length) events.push({ type: 'fed', items: items.map((x) => ({ ...x })) });
    if (opened) openEvent(state, events, opened);
    return undefined;
  }

  // 次の1組が歌う（出来のスロット1回）。performed、最後の組なら続けて showEnded
  function doPerform(state, events) {
    const rng = Dopa.rng.create(state.rng);
    const res = Dopa.show.perform(state, rng);
    state.rng = rng.save();
    state.counts.performs += 1;
    events.push(Object.assign({ type: 'performed' }, res.performed));
    if (res.ended) events.push(Object.assign({ type: 'showEnded' }, res.ended));
  }

  // 本番を閉じる：eventClosed（next result）→ fed → yearJudged（docs/api.md 6節の並び）→ 目標に届いたら ticketsChanged（引き直し券）。
  // 判定（result.js）を state.judged に残し、続けて下回った年数を進め、年ごとの結果の記録に足す
  function closeShow(state, events) {
    const texts = Dopa.config.feedTexts;
    const { avgRating, winner } = state.show.ended;
    closeEvent(state, events, 'result', Dopa.calendar.fill(texts.show, { avg: avgRating, winner: texts.winners[winner] }));
    const R = Dopa.result;
    const judged = R.judge(state);
    state.judged = judged;
    state.missStreak = judged.missStreak;
    state.history = state.history.concat([R.historyRow(state, judged)]);
    events.push(Object.assign({ type: 'yearJudged' }, R.event(judged)));
    Dopa.draws.gain(state, events, R.ticketsFor(judged), 'win');
  }

  // 次の年へ（続投・目標に届かず）。次の年の目標を入れ、歌手を1年ぶん育て（growth.js。今年の本番の記録 state.show を読むので startYear の前）、年ごとのものを空にする
  function doNextYear(state, events) {
    state.year += 1;
    state.target = state.judged.nextTarget;
    const rng = Dopa.rng.create(state.rng);
    const grown = Dopa.growth.nextYear(state, rng);
    state.rng = rng.save();
    state.lastPlan = { theme: state.choices.theme };
    startYear(state);
    events.push({ type: 'yearStarted', year: state.year, target: state.target, farewell: grown.farewell, air: state.air.key });
    if (grown.debuted.length) events.push({ type: 'debuted', singerIds: grown.debuted });
  }

  // 終わり（retire：勇退、toEnding：更迭）。gameOver → phase ending（docs/api.md 6節）
  function doGameOver(state, events, reason) {
    state.ending = { reason };
    state.phase = 'ending';
    const s = Dopa.result.summary(state);
    events.push({ type: 'gameOver', reason, years: s.years, bestRating: s.bestRating });
  }

  // 結果カードを閉じる（1回だけ）。そのあと actions は空
  function doFinish(state, events) {
    state.finished = true;
    events.push({ type: 'finished' });
  }

  const DO = {
    advance: doAdvance,
    perform: doPerform,
    draw: drawing(Dopa.draws.draw),
    redraw: drawing(Dopa.draws.redraw),
    proceed: (state, events) => (Dopa.draws.isDraw(state.phase) ? closeDraw : closeShow)(state, events),
    nextYear: doNextYear,
    retire: (state, events) => doGameOver(state, events, 'retired'),
    toEnding: (state, events) => doGameOver(state, events, 'fired'),
    finish: doFinish,
  };

  uta.apply = function (input, action) {
    if (!input || typeof input !== 'object') return reject(input, 'state がない');
    if (!action || typeof action !== 'object') return reject(input, '操作がない');
    // actions() が出した操作と、type と引数がすべて同じものだけ受け付ける
    const allowed = uta.actions(input).some((a) => Object.keys(a).every((k) => a[k] === action[k]));
    if (!allowed) return reject(input, 'いまは出せない操作: ' + action.type);
    return uta.applyInPlace(Dopa.util.clone(input), action);
  };

  // apply の中身。渡された state をそのまま書き換え、出せる操作かも確かめない。何千人も回す sim（sim.js）だけが、写しを作る時間を省くために直に呼ぶ
  // （前の state を取っておかず、操作は actions から選ぶので、結果は apply と同じ）。画面は必ず apply を使う
  uta.applyInPlace = function (state, action) {
    const events = [];
    DO[action.type](state, events, action);
    return { state, events };
  };

  // ---------------------------------------------------------------------------
  // view（docs/api.md 7節・13.6）。乱数を引かない
  // ---------------------------------------------------------------------------

  function labelOf(list, key) {
    const item = Dopa.util.find(list, key);
    return item ? item.label : '';
  }

  // 次の予定のイベント。いま開いているもの・閉じたものは除く
  function nextEvent(state) {
    if (state.phase === 'result' || state.phase === 'ending') return null;
    const cal = Dopa.calendar;
    const openKey = state.event ? state.event.key : null;
    for (const e of cal.eventDays()) {
      if (state.done.includes(e.key) || e.key === openKey || e.day < state.day) continue;
      return { key: e.key, label: e.label, day: e.day, dateLabel: cal.dateLabel(e.day), daysUntil: e.day - state.day };
    }
    return null;
  }

  // 今年の方針（view.policy。どの phase でも。docs/api.md 11.2 (q5)）。theme・host は今年決まったもの（決まる前は null）。
  // line は config.plan.policyTexts の部品（企画｜司会｜目標）を sep でつないだ1行
  function policyView(state) {
    const P = Dopa.plan;
    const tx = Dopa.config.plan.policyTexts;
    const fill = Dopa.calendar.fill;
    const theme = P.theme(state.choices.theme);
    const host = P.host(state.choices.host);
    const parts = [theme ? fill(tx.theme, { theme: theme.name, big: P.textOf(theme, 'big') }) : tx.none];
    if (host) parts.push(fill(tx.host, { host: host.short || host.name }));
    parts.push(fill(tx.target, { target: Number(state.target).toFixed(Dopa.config.rating.decimals) }));
    return {
      theme: theme ? Object.assign({ id: theme.id, name: theme.name, big: P.textOf(theme, 'big'), text: P.textOf(theme, 'text'), favors: theme.who ? theme.who.label : '' }, P.bonusFor(state, theme.id)) : null,
      host: host ? { id: host.id, name: host.name } : null,
      target: state.target,
      line: parts.join(tx.sep),
    };
  }

  // 顔ぶれを field の高い順に（同じなら顔ぶれの並び）
  function sortedBy(state, field) {
    return state.singers.slice().sort((a, b) => b[field] - a[field]);
  }

  uta.view = function (state) {
    const config = Dopa.config;
    const cal = Dopa.calendar;
    const mode = modeOf();
    const last = cal.lastDay();
    const t = cal.dateOf(state.day);
    const periodKey = cal.periodOf(Math.min(state.day + 1, last));
    const teamOf = {};
    for (const c of state.cast) teamOf[c.id] = c.team;
    const theme = Dopa.plan.themeOf(state); // 合うかを見る今年の企画

    return Object.assign({
      phase: state.phase,
      version: config.version,
      mode: mode.key,
      modeLabel: mode.label,
      year: state.year,
      target: state.target,
      missStreak: state.missStreak,
      tickets: state.tickets, // 引き直し券（通算）
      teams: config.teams.map((x) => ({ key: x.key, label: x.label })),
      generations: config.generations.map((x) => ({ key: x.key, label: x.label })),
      singers: sortedBy(state, 'popularity').map((s) =>
        Dopa.singers.view(s, state.relations, { cast: !!teamOf[s.id], team: teamOf[s.id] || null, farewellHint: state.farewellHints.includes(s.id), theme }),
      ),
      policy: policyView(state),
      air: Dopa.plan.airView(state), // 今年の空気と裏番組
      planHistory: Dopa.plan.historyView(state), // 去年までの企画

      date: { day: state.day, month: t.month, dayOfMonth: t.dayOfMonth, label: cal.dateLabel(state.day), weekLabel: cal.weekLabel(state.day) },
      period: { key: periodKey, label: labelOf(config.periods, periodKey) },
      daysLeft: last - state.day,
      months: cal.monthsStrip(state.day),
      next: nextEvent(state),
      hot: sortedBy(state, 'buzz').slice(0, config.yearView.hotCount).map((s) => s.id),
      feed: cal.feedView(state.feed),

      show: state.phase === 'show' ? Dopa.show.showView(state) : null,
      result: state.phase === 'result' ? Dopa.result.view(state) : null,
      ending: state.phase === 'ending' ? Dopa.result.endingView(state) : null,
      notice: noticeOf(state), // 知らせだけの画面なら { only: true, holdSec }、ほかは null
    }, Dopa.draws.view(state)); // steps・draw・wheel・tiles・lineup・oddsTable・pool（抽選の5つ。ほかの phase では null）
  };

  // view のうち、遊び方の AI（sim.js の decide）が歌手ガチャで見る4つだけ。画面は使わない。値は view の同じ欄とまったく同じ（tests/engine/sim-view-t816.test.mjs）：
  //   missStreak・target … そのまま　powers() … lineup.rows の power の並び　base() … lineup.forecast.base
  // view を丸ごと作ると、AI の使わない評価・演出の平均などの計算が sim の時間の大半になるので、要るときに要る分だけ計算する。
  // 画面に出ない値（運の当たり外れ・乱数の続きなど）を、ここに足さない
  uta.simView = (state) => ({
    missStreak: state.missStreak,
    target: state.target,
    powers: () => Dopa.draws.powers(state),
    base: () => Dopa.show.forecastAvg(state),
  });

  // ---------------------------------------------------------------------------
  // 1年の秒数（企画書 I5、docs/api.md 9.5節「秒数の数え方」）。state.counts から数える。乱数を引かない。
  // 本番に入った年（counts.show が 1）は、本番の始まり（showOpen）と結果（result）の秒数も足す。sim は result の phase で（nextYear の前に）呼ぶ
  // ---------------------------------------------------------------------------
  uta.yearSeconds = function (state) {
    const t = Dopa.config.timing;
    const c = state.counts;
    let sec = c.steps.month * t.month + c.steps.week * t.week + c.steps.day * t.day;
    sec += c.opened * t.eventFlash;
    if (c.show) sec += t.showOpen + t.result;
    sec += c.performs * t.perform;
    sec += noticeTimes(state) * t.noticeHold; // 知らせだけの画面で、触らずに自分で進むまでの待ち
    return sec;
  };

  // ---------------------------------------------------------------------------
  // 知らせだけの画面（企画書15.3。docs/api.md 11.3 (r2)(r3)）。config.notice.phases の { phase, when } の when ごとに、
  // test（いまの state がその時か）と count（今年その画面が何回あったか。yearSeconds の材料）を持つ。乱数を引かず、state を書き換えない
  // ---------------------------------------------------------------------------
  const NOTICE_WHEN = {
    // 本番で全員が歌ったあと（view の show.done と同じ）。回数は今年の本番で全員が歌ったかの 0 か 1
    done: {
      test: (state) => state.phase === 'show' && showDone(state),
      count: (state) => (showDone(state) ? 1 : 0),
    },
  };

  // いまの state が知らせだけの画面なら { only: true, holdSec }、ほかは null。actions が [proceed] だけのときに限る（選択が要る画面は止める）
  // 知らない when の行は、ないものとして扱う
  const noticeRows = () => Dopa.config.notice.phases.filter((r) => NOTICE_WHEN[r.when]);
  function noticeOf(state) {
    if (!noticeRows().some((r) => r.phase === state.phase && NOTICE_WHEN[r.when].test(state))) return null;
    const acts = uta.actions(state);
    if (acts.length !== 1 || acts[0].type !== 'proceed') return null;
    return { only: true, holdSec: Dopa.config.timing.noticeHold };
  }

  // 今年の知らせだけの画面の回数（yearSeconds の材料）
  function noticeTimes(state) {
    return Dopa.util.sumOf(noticeRows(), (r) => NOTICE_WHEN[r.when].count(state));
  }

  // 知らせだけの画面の when の名前（tests/engine が config.notice の when がどれも知っている名前か確かめる）
  uta.noticeWhens = Object.keys(NOTICE_WHEN);
  // その when の条件だけの答え（actions の守りを通さない。宿題 H-064 (2)：when を甘くしたら tests/engine が落ちるように）
  uta.noticeWhen = (when, state) => NOTICE_WHEN[when].test(state);

  Dopa.engine = uta;
})(typeof globalThis !== 'undefined' ? globalThis : this);
