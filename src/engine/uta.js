'use strict';
// ドパ歌のエンジンの入口（docs/api.md 3節〜7節。M1 のあいだの仮の名前空間 Dopa.uta、D-009）。T-103：入口4つ・暦（advance）・履歴・予算会議。
// M2 の最初の差し替えの回で Dopa.engine に入れ替える。それまで Dopa.engine は見本のゲームのまま（このファイルは触らない）。
// 純粋な関数：DOM、localStorage、Date.now()、Math.random() に触らない。apply は渡された state を書き換えず、新しい state とイベントを返す。
// view・actions は乱数を引かない。数値と文はすべて config。
//
// T-103 で作ったもの：create、year の advance（4.2節）、予算会議（budget：spinBudget → proceed）、履歴、勢い・人気の上下。
// T-104 で足したもの：企画会議（plan：pickTheme・pickHost → proceed）、スポンサー営業（sponsor：toggleSponsor → proceed）、
// 演出の発注（stage：toggleStage → proceed）、view の next.daysUntil。
// まだ中身のないイベント（offer・announce・order・show）は proceed だけで閉じる「仮の素通り」。
// show の素通りのあとは result の素通り（nextYear だけ）で、次の年の 4月1日に戻る。各タスク（T-104〜T-109）で中身を入れる。
// 勝手に起きるもの（スポンサーのニュース・急な話・トラブル）は T-106・T-107 で rollRandom に入れる（いまは何も起こさない）。
// ケチ進行（cut）は T-106 で closeEvent に入れる。T-104 の時点では、司会と演出は残りで払えるものしか選べないので、残りは0を割らない
// （例外：企画会議で払える司会が1つもないとき、いちばん安い司会だけ選べて0を割る。前の年の差し引きが入る T-109 までは起きない）。
//
// state の形（JSON にできる素の値だけ）：
//   { v, game: 'uta', seed, rng, mode,
//     year, target, missStreak, phase, day,
//     singers: [singer], relations: [relation], nextSingerId,    // singers.js の形
//     done: [予定のイベントのキー],                              // 今年閉じた予定のイベント
//     event: { key, day, random } | null,                        // いま開いているイベント
//     meeting: { spun, amount, jackpot } | null,                 // 予算会議のスロット（phase budget のあいだ）
//     draft: { theme, host } | { sponsors: [id] } | { stage: [id] } | null,  // 企画会議・スポンサー営業・演出の発注で選んでいる途中のもの（そのイベントのあいだ）
//     choices: { theme, host, sponsors: [id], stage: [id] },     // 今年決まったもの（proceed で決まる。T-106 のケチ進行・T-108 の本番・T-109 の判定が読む）
//     money: money.js の形, budgetPenalty, lastYear: { avgRating, rivalDiff, rank } | null,
//     feed: [feedItem],                                          // 今年の履歴（古い順。月の見出しは持たず、view で入れる）
//     counts }                                                   // 今年の秒数の材料（企画書 I5。下の yearSeconds）
//   counts = { steps: { month, week, day }, opened, spins: { budget, offer, search }, show, performs }
//     steps：advance の歩みの回数を、その歩みの進み方ごとに。opened：eventOpened を出した回数（予定・勝手に起きたもの・ケチ進行）。
//     spins：スロットの回数（予算会議・打診の返事・代わりのスポンサー探し）。show：本番に入ったら 1。performs：perform の回数
//
// 乱数を引く順（変えると、同じシードの結果が全部変わる。docs/api.md 1節）：
//   create：singers.createRoster（singers.js の順）。Dopa.singers.fromSeed(seed) と同じ顔ぶれになる
//   advance：1日ごとに (1) 日ごとの予定の履歴（乱数なし）→ (2) 予定のイベントの日なら開いて止まる（乱数なし）
//            → (3) 勝手に起きるものの抽選（T-106・T-107 で足す。いまは引かない）→ (4) 何も起きなければ calendar.rollAmbient の順
//   spinBudget：money.spinBudget の順

(function (global) {
  const Dopa = (global.Dopa = global.Dopa || {});

  const uta = {};

  // 中身をまだ作っていない予定のイベント（proceed だけで閉じる仮の素通り。各タスクで外していく）
  const PASS_THROUGH = ['offer', 'announce', 'order', 'show'];

  function modeOf() {
    // MVP は通常だけ（D-011）。ドパ歌のモードの表は差し替えの回で置く（docs/decisions.md「M1 で決めること」）ので、見本の表の normal を使う
    return Dopa.util.find(Dopa.config.modes, 'normal') || Dopa.config.modes[0];
  }

  function emptyCounts() {
    return { steps: { month: 0, week: 0, day: 0 }, opened: 0, spins: { budget: 0, offer: 0, search: 0 }, show: 0, performs: 0 };
  }

  // 年の始め（4月1日、day 0）の、年ごとに空にするもの
  function startYear(state) {
    state.phase = 'year';
    state.day = 0;
    state.done = [];
    state.event = null;
    state.meeting = null;
    state.draft = null;
    state.choices = { theme: null, host: null, sponsors: [], stage: [] };
    state.money = Dopa.money.empty();
    state.feed = [];
    state.counts = emptyCounts();
  }

  // options: { seed, mode }
  uta.create = function (options) {
    const opts = options || {};
    const config = Dopa.config;
    const seed = Dopa.rng.toSeed(opts.seed === undefined ? 1 : opts.seed);
    const rng = Dopa.rng.create(seed);
    const roster = Dopa.singers.createRoster(rng);
    const state = {
      v: 1,
      game: 'uta',
      seed,
      rng: rng.save(),
      mode: modeOf().key,
      year: 1,
      target: config.producer.targetStart,
      missStreak: 0,
      singers: roster.singers,
      relations: roster.relations,
      nextSingerId: roster.nextId,
      budgetPenalty: 0,
      lastYear: null,
    };
    startYear(state);
    return state;
  };

  // 企画会議の proceed が出せない理由（docs/api.md 5節：view の blockers に言葉で入れる）
  function planBlockers(draft) {
    const texts = Dopa.config.plan.blockers;
    const out = [];
    if (!draft.theme) out.push(texts.theme);
    if (!draft.host) out.push(texts.host);
    return out;
  }

  // 企画会議・スポンサー営業・演出の発注の操作。先頭は、いちばん先へ進む操作（決めて先へが出せればそれ、
  // 出せなければまだ選んでいないほうの選ぶ操作）。どの並びでも、出した操作はすべて断られない
  function planActions(state) {
    const draft = state.draft;
    const themes = Dopa.config.plan.themes.map((t) => ({ type: 'pickTheme', theme: t.id }));
    const hosts = Dopa.money
      .hostChoices(state.money)
      .filter((x) => x.canPick)
      .map((x) => ({ type: 'pickHost', host: x.host.id }));
    if (!planBlockers(draft).length) return [{ type: 'proceed' }].concat(themes, hosts);
    return draft.theme ? hosts.concat(themes) : themes.concat(hosts);
  }

  function sponsorActions(state) {
    const toggles = Dopa.money
      .sponsorChoices(state.draft.sponsors)
      .filter((x) => x.canPick)
      .map((x) => ({ type: 'toggleSponsor', sponsor: x.sponsor.id }));
    return [{ type: 'proceed' }].concat(toggles);
  }

  function stageActions(state) {
    const toggles = Dopa.money
      .stageChoices(state.money, state.draft.stage)
      .filter((x) => x.canPick)
      .map((x) => ({ type: 'toggleStage', stage: x.option.id }));
    return [{ type: 'proceed' }].concat(toggles);
  }

  uta.actions = function (state) {
    const p = state.phase;
    if (p === 'year') return [{ type: 'advance' }];
    if (p === 'budget') return state.meeting && state.meeting.spun ? [{ type: 'proceed' }] : [{ type: 'spinBudget' }];
    if (p === 'plan') return planActions(state);
    if (p === 'sponsor') return sponsorActions(state);
    if (p === 'stage') return stageActions(state);
    if (PASS_THROUGH.includes(p)) return [{ type: 'proceed' }];
    if (p === 'result') return [{ type: 'nextYear' }];
    return [];
  };

  function reject(state, reason) {
    return { state, events: [{ type: 'rejected', reason }] };
  }

  // イベントを開く（eventOpened。docs/api.md 6節）
  function openEvent(state, events, key, random, detail) {
    state.phase = key;
    state.event = { key, day: state.day, random: !!random };
    state.counts.opened += 1;
    if (key === 'budget') state.meeting = { spun: false, amount: null, jackpot: false };
    if (key === 'plan') state.draft = { theme: null, host: null };
    if (key === 'sponsor') state.draft = { sponsors: [] };
    if (key === 'stage') state.draft = { stage: [] };
    events.push({ type: 'eventOpened', key, day: state.day, random: !!random, detail: detail === undefined ? null : detail });
    if (key === 'show') {
      state.counts.show = 1;
      // 曲順と本番の中身は T-108。いまは空で知らせる
      events.push({ type: 'showStarted', slots: [], extras: [] });
    }
  }

  // イベントを閉じる（docs/api.md 6節の並び：その操作のイベント → eventClosed → fed）。
  // 残りが0を割っていたら cut に入る口（docs/api.md 4.4節）は T-106 でここに入れる
  function closeEvent(state, events, opts) {
    const key = state.event.key;
    if (!state.event.random && !state.done.includes(key)) state.done.push(key);
    state.event = null;
    state.draft = null;
    const delta = opts.delta === undefined || opts.delta === null ? null : opts.delta;
    const item = Dopa.calendar.feedItem(state.day, opts.kind || 'event', opts.summary, delta);
    state.feed.push(item);
    const next = key === 'show' ? 'result' : 'year';
    state.phase = next;
    events.push({ type: 'eventClosed', key, next, summary: opts.summary, delta: delta === null ? 0 : delta });
    events.push({ type: 'fed', items: [Object.assign({}, item)] });
  }

  // 勝手に起きるものの抽選（docs/api.md 4.3節）。画面が切りかわるものが出たら { key, detail } を返す。
  // T-106（スポンサーのニュース・急な話）・T-107（トラブル）で足す。いまは何も起こさず、乱数も引かない
  function rollRandom(/* state, rng, day */) {
    return null;
  }

  function doAdvance(state, events) {
    const cal = Dopa.calendar;
    const rng = Dopa.rng.create(state.rng);
    const from = state.day;
    const step = cal.stepTarget(from);
    const items = [];
    const momentum = [];
    let opened = null;
    while (state.day < step.target) {
      state.day += 1;
      const day = state.day;
      // (1) 日ごとの予定の履歴
      const note = cal.dailyNoteOn(day);
      if (note) items.push(cal.feedItem(day, 'event', note));
      // (2) 予定のイベントの日
      const key = cal.eventOn(day);
      if (key && !state.done.includes(key)) {
        opened = { key, random: false, detail: null };
        break;
      }
      // (3) 勝手に起きるもの
      const random = rollRandom(state, rng, day);
      if (random) {
        opened = { key: random.key, random: true, detail: random.detail };
        break;
      }
      // (4) 勢い・人気の上下と、他局・世の中の動き
      const amb = cal.rollAmbient(rng, state.singers, day);
      if (amb.item) items.push(amb.item);
      if (amb.momentum) momentum.push(amb.momentum);
    }
    state.rng = rng.save();
    state.counts.steps[step.period] += 1;
    for (const item of items) state.feed.push(item);
    events.push({ type: 'advanced', from, to: state.day, period: step.period });
    for (const m of momentum) events.push(Object.assign({ type: 'momentum' }, m));
    if (items.length) events.push({ type: 'fed', items: items.map((x) => Object.assign({}, x)) });
    if (opened) openEvent(state, events, opened.key, opened.random, opened.detail);
  }

  function doSpinBudget(state, events) {
    const rng = Dopa.rng.create(state.rng);
    const res = Dopa.money.spinBudget(rng, state.lastYear);
    state.rng = rng.save();
    state.meeting = { spun: true, amount: res.amount, jackpot: res.jackpot };
    state.counts.spins.budget += 1;
    events.push({ type: 'budgetSpun', amount: res.amount, jackpot: res.jackpot });
  }

  function closeBudget(state, events) {
    const m = Dopa.money;
    const amount = state.meeting.amount;
    const penalty = m.round(state.budgetPenalty || 0);
    state.money = m.decide(state.money, amount, penalty);
    state.budgetPenalty = 0;
    state.meeting = null;
    const texts = Dopa.config.feedTexts;
    const summary = Dopa.calendar.fill(penalty > 0 ? texts.budgetDecidedPenalty : texts.budgetDecided, { amount, penalty });
    closeEvent(state, events, { kind: 'money', summary, delta: m.round(amount - penalty) });
  }

  // ---------------------------------------------------------------------------
  // 企画会議・スポンサー営業・演出の発注（docs/api.md 4.4節・5節・6節。T-104）。乱数を引かない。
  // 選ぶ操作は何度でも出せて、決まるのは proceed のとき（お金の行が増えるのも proceed のとき）
  // ---------------------------------------------------------------------------

  function names(list) {
    return list.join(Dopa.config.feedTexts.listSeparator);
  }

  function doPick(state, events, action) {
    const draft = state.draft;
    let what;
    let value;
    if (action.type === 'pickTheme') {
      what = 'theme';
      value = action.theme;
      draft.theme = value;
    } else if (action.type === 'pickHost') {
      what = 'host';
      value = action.host;
      draft.host = value;
    } else if (action.type === 'toggleSponsor') {
      what = 'sponsor';
      value = action.sponsor;
      draft.sponsors = draft.sponsors.includes(value) ? draft.sponsors.filter((x) => x !== value) : draft.sponsors.concat([value]);
    } else {
      what = 'stage';
      value = action.stage;
      draft.stage = draft.stage.includes(value) ? draft.stage.filter((x) => x !== value) : draft.stage.concat([value]);
    }
    events.push({ type: 'selected', what, value });
  }

  function closePlan(state, events) {
    const m = Dopa.money;
    const labels = Dopa.config.money.lineLabels;
    const theme = m.theme(state.draft.theme);
    const host = m.host(state.draft.host);
    state.choices.theme = theme.id;
    state.choices.host = host.id;
    state.money = m.withLines(state.money, [], [{ key: 'host', id: host.id, label: Dopa.calendar.fill(labels.host, { name: host.name }), value: host.cost }]);
    const summary = Dopa.calendar.fill(Dopa.config.feedTexts.plan, { theme: theme.name, host: host.name });
    closeEvent(state, events, { kind: 'money', summary, delta: -m.round(host.cost) });
  }

  function closeSponsor(state, events) {
    const m = Dopa.money;
    const texts = Dopa.config.feedTexts;
    const labels = Dopa.config.money.lineLabels;
    // 並びは config の並び（選んだ順によらない）
    const picked = Dopa.config.sponsor.options.filter((x) => state.draft.sponsors.includes(x.id));
    state.choices.sponsors = picked.map((x) => x.id);
    if (!picked.length) {
      closeEvent(state, events, { kind: 'event', summary: texts.sponsorNone });
      return;
    }
    state.money = m.withLines(
      state.money,
      picked.map((x) => ({ key: 'sponsor', id: x.id, label: Dopa.calendar.fill(labels.sponsor, { name: x.name }), value: x.add })),
      [],
    );
    const amount = m.sponsorAdd(state.choices.sponsors);
    const summary = Dopa.calendar.fill(texts.sponsor, { names: names(picked.map((x) => x.name)), amount });
    closeEvent(state, events, { kind: 'money', summary, delta: amount });
  }

  function closeStage(state, events) {
    const m = Dopa.money;
    const texts = Dopa.config.feedTexts;
    const labels = Dopa.config.money.lineLabels;
    const picked = Dopa.config.stage.options.filter((x) => state.draft.stage.includes(x.id));
    state.choices.stage = picked.map((x) => x.id);
    if (!picked.length) {
      closeEvent(state, events, { kind: 'event', summary: texts.stageNone });
      return;
    }
    state.money = m.withLines(
      state.money,
      [],
      picked.map((x) => ({ key: 'stage', id: x.id, label: Dopa.calendar.fill(labels.stage, { name: x.name }), value: x.cost })),
    );
    const amount = m.stageCost(state.choices.stage);
    const summary = Dopa.calendar.fill(texts.stage, { names: names(picked.map((x) => x.name)), amount });
    closeEvent(state, events, { kind: 'money', summary, delta: -amount });
  }

  function doNextYear(state, events) {
    state.year += 1;
    // 去年の結果（予算会議の当たりやすさに使う）。本物は T-109（結果の判定）が state.judged に入れる。それまでは null のまま
    state.lastYear = state.judged ? { avgRating: state.judged.avgRating, rivalDiff: state.judged.rivalDiff, rank: state.judged.rank } : null;
    delete state.judged;
    startYear(state);
    // 目標の上がり方・引退・デビューは T-109・T-110
    events.push({ type: 'yearStarted', year: state.year, target: state.target, budgetPenalty: state.budgetPenalty, farewell: [] });
  }

  uta.apply = function (input, action) {
    if (!input || typeof input !== 'object') return reject(input, 'state がない');
    if (!action || typeof action !== 'object') return reject(input, '操作がない');
    const type = action.type;
    // actions() が出した操作と、type と引数がすべて同じものだけ受け付ける（選べない司会・スポンサー・演出は断る）
    const allowed = uta.actions(input).some((a) => Object.keys(a).every((k) => a[k] === action[k]));
    if (!allowed) return reject(input, 'いまは出せない操作: ' + type);

    const state = Dopa.util.clone(input);
    const events = [];

    if (type === 'advance') {
      doAdvance(state, events);
    } else if (type === 'spinBudget') {
      doSpinBudget(state, events);
    } else if (type === 'pickTheme' || type === 'pickHost' || type === 'toggleSponsor' || type === 'toggleStage') {
      doPick(state, events, action);
    } else if (type === 'proceed') {
      if (state.phase === 'budget') closeBudget(state, events);
      else if (state.phase === 'plan') closePlan(state, events);
      else if (state.phase === 'sponsor') closeSponsor(state, events);
      else if (state.phase === 'stage') closeStage(state, events);
      else closeEvent(state, events, { kind: 'event', summary: Dopa.config.feedTexts.closed[state.phase] });
    } else if (type === 'nextYear') {
      doNextYear(state, events);
    } else {
      return reject(input, '知らない操作: ' + type);
    }
    return { state, events };
  };

  // ---------------------------------------------------------------------------
  // view（docs/api.md 7節）。乱数を引かない
  // ---------------------------------------------------------------------------

  function labelOf(list, key) {
    const item = Dopa.util.find(list, key);
    return item ? item.label : '';
  }

  // 次の予定のイベント（勝手に起きるものは入れない）。いま開いているもの・閉じたものは除く
  function nextEvent(state) {
    if (state.phase === 'result') return null;
    const cal = Dopa.calendar;
    const openKey = state.event ? state.event.key : null;
    for (const e of cal.eventDays()) {
      if (state.done.includes(e.key) || e.key === openKey || e.day < state.day) continue;
      return { key: e.key, label: e.label, day: e.day, dateLabel: cal.dateLabel(e.day), daysUntil: e.day - state.day };
    }
    return null;
  }

  function budgetMeetingView(state) {
    if (state.phase !== 'budget' || !state.meeting) return null;
    const odds = Dopa.money.oddsFor(state.lastYear);
    return {
      spun: !!state.meeting.spun,
      amount: state.meeting.amount,
      jackpot: !!state.meeting.jackpot,
      lastYear: state.lastYear ? Object.assign({}, state.lastYear) : null,
      odds: { key: odds.key, label: odds.label },
    };
  }

  function planView(state) {
    if (state.phase !== 'plan' || !state.draft) return null;
    const draft = state.draft;
    const blockers = planBlockers(draft);
    return {
      themes: Dopa.config.plan.themes.map((t) => ({ id: t.id, name: t.name, effects: t.effectTexts.slice(), picked: draft.theme === t.id })),
      hosts: Dopa.money.hostChoices(state.money).map((x) => ({
        id: x.host.id,
        name: x.host.name,
        cost: x.host.cost,
        memo: x.host.memo,
        picked: draft.host === x.host.id,
        canPick: x.canPick,
      })),
      canProceed: blockers.length === 0,
      blockers,
    };
  }

  function sponsorView(state) {
    if (state.phase !== 'sponsor' || !state.draft) return null;
    const picked = state.draft.sponsors;
    return {
      max: Dopa.config.sponsor.max,
      options: Dopa.money.sponsorChoices(picked).map((x) => ({
        id: x.sponsor.id,
        name: x.sponsor.name,
        industry: x.sponsor.industry,
        add: x.sponsor.add,
        condition: x.sponsor.condition.text,
        picked: x.picked,
        canPick: x.canPick,
      })),
      addTotal: Dopa.money.sponsorAdd(picked),
    };
  }

  function stageView(state) {
    if (state.phase !== 'stage' || !state.draft) return null;
    const picked = state.draft.stage;
    return {
      options: Dopa.money.stageChoices(state.money, picked).map((x) => ({
        id: x.option.id,
        name: x.option.name,
        cost: x.option.cost,
        effect: x.option.effectText,
        picked: x.picked,
        canPick: x.canPick,
      })),
      restAfter: Dopa.money.restAfter(state.money, picked),
    };
  }

  uta.view = function (state) {
    const config = Dopa.config;
    const cal = Dopa.calendar;
    const mode = modeOf();
    const last = cal.lastDay();
    const t = cal.dateOf(state.day);
    const periodKey = cal.periodOf(Math.min(state.day + 1, last));

    // 顔ぶれは人気の高い順（docs/api.md 7節。暫定）。同じなら顔ぶれの並び
    const index = {};
    state.singers.forEach((s, i) => {
      index[s.id] = i;
    });
    const byPopularity = state.singers.slice().sort((a, b) => b.popularity - a.popularity || index[a.id] - index[b.id]);
    const hot = state.singers
      .slice()
      .sort((a, b) => b.buzz - a.buzz || index[a.id] - index[b.id])
      .slice(0, config.yearView.hotCount)
      .map((s) => s.id);

    return {
      phase: state.phase,
      version: config.version,
      mode: mode.key,
      modeLabel: mode.label,
      year: state.year,
      target: state.target,
      missStreak: state.missStreak,
      teams: config.teams.map((x) => ({ key: x.key, label: x.label })),
      generations: config.generations.map((x) => ({ key: x.key, label: x.label })),
      singers: byPopularity.map((s) => Dopa.singers.view(s, state.relations, { cast: false, team: null, farewellHint: false })),

      date: { day: state.day, month: t.month, dayOfMonth: t.dayOfMonth, label: cal.dateLabel(state.day), weekLabel: cal.weekLabel(state.day) },
      period: { key: periodKey, label: labelOf(config.periods, periodKey) },
      daysLeft: last - state.day,
      months: cal.monthsStrip(state.day),
      next: nextEvent(state),
      hot,
      feed: cal.feedView(state.feed),
      budget: Dopa.money.view(state.money, state.feed),

      budgetMeeting: budgetMeetingView(state),
      plan: planView(state),
      sponsor: sponsorView(state),
      // ここから下は T-105〜T-109 で中身を入れる（いまはどの phase でも null）
      news: null,
      offer: null,
      stage: stageView(state),
      guest: null,
      cut: null,
      announce: null,
      trouble: null,
      order: null,
      show: null,
      result: null,
      ending: null,
    };
  };

  // ---------------------------------------------------------------------------
  // 1年の秒数（企画書 I5、docs/api.md 9.5節「秒数の数え方」）。state.counts から数える。乱数を引かない。
  // 本番に入った年（counts.show が 1）は、本番の始まり（showOpen）と結果（result）の秒数も足す。
  // sim は result の phase で（nextYear の前に）呼ぶ
  // ---------------------------------------------------------------------------
  uta.yearSeconds = function (state) {
    const t = Dopa.config.timing;
    const c = state.counts;
    let sec = c.steps.month * t.month + c.steps.week * t.week + c.steps.day * t.day;
    sec += c.opened * t.eventFlash;
    sec += c.spins.budget * t.budgetSpin + c.spins.offer * t.offerSpin + c.spins.search * t.searchSpin;
    if (c.show) sec += t.showOpen + t.result;
    sec += c.performs * t.perform;
    return sec;
  };

  Dopa.uta = uta;
})(typeof globalThis !== 'undefined' ? globalThis : this);
