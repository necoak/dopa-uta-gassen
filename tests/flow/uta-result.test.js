'use strict';
// ドパ歌：結果・評価・続投・終わりの通しテスト（持ち主：qa。T-109 の検証で足した。企画書6節・D-008・D-010・D-016・D-019、docs/api.md 4〜8節）。
//
// 何年も、多数のシードで通して遊び、毎年の結果を自分で計算し直した期待値（目標に届いたか・他局トップとの差・最終評価・続投の判定・
// 勇退の条件・スポンサーの条件・翌年の予算の減り・目標の上がり方・予算会議の当たりやすさ・終わりの結果カード・最高記録）と突き合わせる。
// 期待値の式は企画書と docs/api.md から写した。数値（境目・目標の上がり方・勇退の年数・減額の割合）だけ config.producer・config.sponsor から読む（仮の値のため）。
// 操作は、半分ほどは actions の先頭、残りはランダム（シード付き）。

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadEngine } = require('../helpers/engine.js');

function makeRunner(low) {
  const Dopa = loadEngine();
  if (low) Dopa.config.producer.targetStart = low;
  const U = Dopa.engine;
  const C = JSON.parse(JSON.stringify(Dopa.config));
  const P = C.producer;
  const r1 = (v) => Math.round(v * 10) / 10;
  function mulberry(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const fails = [];
  function F(msg, ctx) { if (fails.length < 20) fails.push(msg + ' ' + JSON.stringify(ctx || {})); }
  const stats = { ranks: { S: 0, A: 0, B: 0, C: 0, D: 0 }, maxYear: 0, missCapViol: 0, meetingChecked: 0, years: 0, missYears: 0, fired: 0, warned: 0, retireAppeared: 0, retireTaken: 0, borrowYears: 0, spPen: 0, endings: 0, penLines: 0 };
const rankIdx = (k)=>C.finalRanks.findIndex(x=>x.key===k);
function rankExp(diff, met){ let k='D'; for(const r of ['S','A','B','C']){ if(diff>=P.rankBorders[r]){k=r;break;} } if(!met && rankIdx(k)<rankIdx('C')) k='C'; return k; }
// 1回の歩数の上限（T-118）。実測の最長 841 歩（目標を低くして12年）→ 8000（約 10 倍）。超えたら 'step limit' で失敗する。理由は uta-driver.js の STEP_CAP
const STEP_CAP = 8000;
function run(seed, maxYears){
  const rnd = mulberry(seed*7+1);
  let s = U.create({seed});
  let prev = null; // expectations carried to next year
  let missStreakExp = 0, history = [];
  let steps=0;
  while (steps++ < STEP_CAP) {
    const acts = U.actions(s);
    if (!acts.length) { if (!(s.phase==='ending' && s.finished)) F('no actions but not finished', {seed, phase:s.phase}); return; }
    // meeting check
    if (s.phase==='budget' && s.year>=2) {
      const v = U.view(s).budgetMeeting;
      const lastRank = prev.rank;
      const want = C.budgetMeeting.byRank[lastRank] || C.budgetMeeting.firstYear;
      if (v.odds.key !== want) F('odds mismatch',{seed,year:s.year,got:v.odds.key,want,lastRank});
      if (!v.lastYear || v.lastYear.rank!==lastRank || v.lastYear.avgRating!==prev.avg) F('lastYear view',{seed,year:s.year,v:v.lastYear,prev});
      stats.meetingChecked++;
    }
    if (s.phase==='budget' && s.year===1) { const v=U.view(s).budgetMeeting; if (v.lastYear!==null) F('year1 lastYear not null',{seed}); }
    if (s.phase==='result') {
      const j = s.judged; const ended = s.show.ended; const v = U.view(s).result;
      const avg = ended.avgRating, target = s.target;
      const met = avg >= target;
      const top = Math.max(...Object.values(ended.rivalAvg));
      const diff = r1(avg - top);
      const rk = rankExp(diff, met);
      const ms = met ? 0 : missStreakExp+1;
      const verdict = met ? 'continue' : ms>=2 ? 'fired':'warned';
      const prevBest = history.length ? Math.max(...history.map(h=>h.avg)) : -Infinity;
      // 勇退の条件（docs/api.md 5節。D-042）：更迭でない・在任 retireMinYears 年以上・（retireNeedsBest なら）前の年までの在任中の最高以上・（retireNeedsMet なら）その年に目標に届いた
      const retire = verdict!=='fired' && s.year>=P.retireMinYears && (!P.retireNeedsBest || avg>=prevBest) && (!P.retireNeedsMet || met);
      stats.years++; stats.ranks[v.rank]++; stats.maxYear=Math.max(stats.maxYear,s.year);
      if(!met) {stats.missYears++; if(rankIdx(v.rank)<rankIdx('C')) {stats.missCapViol++; F('miss rank above C',{seed,year:s.year,rank:v.rank});}}
      if (v.met!==met) F('met',{seed,year:s.year});
      if (v.rivalTop!==top) F('rivalTop',{seed,year:s.year,v:v.rivalTop,top});
      if (v.rivalDiff!==diff) F('rivalDiff',{seed,year:s.year,v:v.rivalDiff,diff});
      if (v.rank!==rk) F('rank',{seed,year:s.year,v:v.rank,rk,diff,met});
      if (v.verdict!==verdict) F('verdict',{seed,year:s.year,v:v.verdict,verdict});
      if (v.missStreak!==ms) F('missStreak',{seed,year:s.year,v:v.missStreak,ms});
      if (v.canRetire!==retire) F('canRetire',{seed,year:s.year,v:v.canRetire,retire,avg,prevBest});
      if (U.view(s).missStreak!==ms) F('view.missStreak',{seed});
      if (retire) { stats.retireAppeared++; if (avg<prevBest) stats.retireNotBest=(stats.retireNotBest||0)+1; }
      // 選べない側：在任が足りない年（届いても選べない）、4年以上で更迭でないのに届かなかった年（警告）
      if (!retire) { if (s.year<P.retireMinYears && verdict!=='fired') stats.retireBlockedEarly=(stats.retireBlockedEarly||0)+(met?1:0); if (s.year>=P.retireMinYears && verdict==='warned') stats.retireBlockedMiss=(stats.retireBlockedMiss||0)+1; } if (verdict==='fired') stats.fired++; if(verdict==='warned') stats.warned++;
      // sponsors
      const gen = (g)=> (s.show.genTotals[g]||0)/s.show.curve.length;
      let pen=0; const chk=[];
      for (const id of s.choices.sponsors) {
        const sp = C.sponsor.options.find(o=>o.id===id); const c=sp.condition; let ok;
        if(c.key==='none') ok=true;
        else if(c.key==='avgRating') ok = avg>=c.value;
        else if(c.key==='genRating'){ const a=c.generations.reduce((x,g)=>x+gen(g),0)/c.generations.length; ok = r1(a)>=c.value; }
        else if(c.key==='rookieCount'){ ok = s.cast.filter(x=>{const si=s.singers.find(q=>q.id===x.id);return si&&Dopa.singers.tierOf(si.appearances)==='rookie'}).length>=c.value; }
        else if(c.key==='genreCount'){ ok = s.cast.filter(x=>{const si=s.singers.find(q=>q.id===x.id);return si&&c.genres.includes(si.genre)}).length>=c.value; }
        else {ok=null; F('unknown cond',{c});}
        chk.push({sponsorId:id,met:ok});
        if(!ok) pen += Math.round(sp.add*C.sponsor.missPenaltyRate*10)/10;
      }
      const got = v.sponsorChecks.map(x=>({sponsorId:x.sponsorId,met:x.met}));
      if (JSON.stringify(got)!==JSON.stringify(chk)) F('sponsorChecks',{seed,year:s.year,got,chk});
      if (chk.some(x=>!x.met)) stats.spPen++;
      if (s.borrow>0) stats.borrowYears++;
      const penExp = Math.round((pen + s.borrow)*10)/10;
      if (Math.abs(v.nextBudgetPenalty-penExp)>1e-9) F('penalty',{seed,year:s.year,v:v.nextBudgetPenalty,penExp,borrow:s.borrow});
      // target formula
      const rise = met ? Math.min(P.targetRiseMax, Math.max(P.targetStep, P.targetStep+(avg-target)*P.targetFollow)) : 0;
      const nt = r1(target+rise);
      if (Math.abs(v.nextTarget-nt)>1e-9) F('nextTarget',{seed,year:s.year,v:v.nextTarget,nt,avg,target});
      // genRating avg: check judged
      // actions
      const ids = acts.map(a=>a.type);
      const expActs = verdict==='fired' ? ['toEnding'] : retire ? ['nextYear','retire'] : ['nextYear'];
      if (JSON.stringify(ids)!==JSON.stringify(expActs)) F('result actions',{seed,year:s.year,ids,expActs});
      // event check: replicate via apply of a no-op? yearJudged was in last events; skip
      missStreakExp = ms; history.push({avg}); 
      prev = {rank:rk, avg, target, nt, penExp, verdict, met};
      // choose
      let a;
      if (verdict==='fired') a={type:'toEnding'};
      else if (s.year>=maxYears) { a = retire? {type:'retire'}:{type:'nextYear'}; if(s.year>=maxYears+2 && !retire) a={type:'nextYear'}; }
      else if (retire && rnd()<0.3) a={type:'retire'};
      else a={type:'nextYear'};
      if (s.year>=maxYears && !retire && a.type==='nextYear' && s.year>=maxYears+3) return;
      // verify other illegal actions rejected
      for (const bad of [{type:'toEnding'},{type:'retire'},{type:'nextYear'},{type:'finish'}]) {
        if (!expActs.includes(bad.type)) { const r=U.apply(s,bad); if(!r.events.length||r.events[0].type!=='rejected') F('should reject',{seed,year:s.year,bad:bad.type}); if (JSON.stringify(r.state)!==JSON.stringify(s)) F('reject changed state',{seed}); }
      }
      const r = U.apply(s,a);
      if (r.events[0] && r.events[0].type === 'rejected') { F('result action rejected', { seed, year: s.year, a: a.type }); return; }
      if (a.type==='nextYear') {
        const ys = r.events.find(e=>e.type==='yearStarted');
        if (!ys) F('no yearStarted',{seed});
        else { if (Math.abs(ys.target-nt)>1e-9) F('yearStarted.target',{seed,ys:ys.target,nt}); if (Math.abs(ys.budgetPenalty-penExp)>1e-9) F('yearStarted.budgetPenalty',{seed,y:ys.budgetPenalty,penExp}); }
        if (r.state.year!==s.year+1 || r.state.phase!=='year' || r.state.day!==0 && false) F('nextYear state',{seed,phase:r.state.phase});
        if (r.state.missStreak!==ms) F('missStreak not carried',{seed,ms,got:r.state.missStreak});
        if (r.state.target!==nt) F('state target',{seed});
        if (r.state.feed.length) F('feed not empty',{seed});
      } else if (a.type==='retire'||a.type==='toEnding') {
        stats.endings++; if(a.type==='retire') stats.retireTaken++;
        const go = r.events.find(e=>e.type==='gameOver');
        if(!go || go.reason!==(a.type==='retire'?'retired':'fired')) F('gameOver reason',{seed,go});
        if (r.state.phase!=='ending') F('phase ending',{seed});
        const e = U.view(r.state).ending;
        // ending checks
        if (e.years!==s.year) F('ending years',{seed,e:e.years,y:s.year});
        const hist = r.state.history;
        const best = Math.max(...hist.map(h=>h.avgRating));
        if (e.bestRating!==r1(best)) F('ending bestRating',{seed,e:e.bestRating,best});
        if (e.rivalWins!==hist.filter(h=>h.rivalDiff>0).length) F('rivalWins',{seed});
        const rec={shu:0,gin:0,draw:0}; hist.forEach(h=>rec[h.winner]++);
        if (JSON.stringify(e.teamRecord)!==JSON.stringify(rec)) F('teamRecord',{seed,e:e.teamRecord,rec});
        if (hist.length!==s.year) F('history len',{seed});
        if (go.years!==s.year||go.bestRating!==e.bestRating) F('gameOver years/best',{seed});
        // toBest
        const b = Dopa.save.toBest(r.state);
        if (!b || b.years!==e.years || b.bestRating!==e.bestRating || b.rivalWins!==e.rivalWins || b.legendCount!==e.legendCount) F('toBest',{seed,b});
        // finish
        if (JSON.stringify(U.actions(r.state))!=='[{"type":"finish"}]') F('ending actions',{seed,a:U.actions(r.state)});
        // other actions rejected in ending
        for (const bad of [{type:'nextYear'},{type:'retire'},{type:'toEnding'},{type:'advance'},{type:'proceed'}]) { const q=U.apply(r.state,bad); if(!q.events.length||q.events[0].type!=='rejected') F('ending should reject',{seed,bad:bad.type}); }
        const f = U.apply(r.state,{type:'finish'});
        if (f.events.map(e=>e.type).join()!=='finished' || !f.state.finished || f.state.phase!=='ending') F('finish',{seed,ev:f.events.map(e=>e.type),ph:f.state.phase});
        if (U.actions(f.state).length) F('after finish actions nonempty',{seed});
        for (const bad of [{type:'finish'},{type:'nextYear'},{type:'retire'},{type:'advance'}]) { const q=U.apply(f.state,bad); if(!q.events.length||q.events[0].type!=='rejected') F('after finish should reject',{seed,bad:bad.type}); }
        if (Dopa.save.toBest(f.state)==null) F('toBest after finish null',{seed});
        if (Dopa.save.toBest(s)!==null) F('toBest non-ending not null',{seed});
        if (JSON.stringify(U.view(f.state).ending)!==JSON.stringify(e)) F('ending view changed after finish',{seed});
        return;
      }
      s = r.state; continue;
    }
    // normal step: random-ish
    let a = acts[0];
    if (acts.length>1 && rnd()<0.4) a = acts[Math.floor(rnd()*acts.length)];
    const r = U.apply(s, a);
    if (r.events[0] && r.events[0].type==='rejected') { F('rejected action from actions()',{seed,phase:s.phase,a}); return; }
    // yearJudged order check at show proceed
    if (s.phase==='show' && a.type==='proceed') {
      const t=r.events.map(e=>e.type).join(); if (t!=='eventClosed,fed,yearJudged') F('show proceed events',{seed,t});
      const yj=r.events[2]; const v=U.view(r.state).result;
      const chkKeys=['avgRating','target','met','rivalTop','rivalDiff','rank','verdict','canRetire'];
      for (const k of chkKeys) if (yj[k]!==v[k]) F('yearJudged vs view '+k,{seed});
      if (JSON.stringify(yj.sponsorChecks)!==JSON.stringify(v.sponsorChecks.map(x=>({sponsorId:x.sponsorId,met:x.met})))) F('yearJudged sponsorChecks',{seed});
    }
    if (s.phase==='budget' && a.type==='proceed' && s.year>=2) {
      const b = U.view(r.state).budget; const pl = b.lines.filter(l=>l.key==='penalty');
      const exp = prev.penExp;
      if (exp>0) { if (pl.length!==1 || Math.abs(pl[0].value+exp)>1e-9) F('penalty line',{seed,year:s.year,pl,exp}); else stats.penLines=(stats.penLines||0)+1; }
      else if (pl.length) F('penalty line when 0',{seed,pl});
      const m = b.lines.find(l=>l.key==='meeting'); const tot = b.total;
      if (Math.abs(tot-(m.value-exp))>1e-9) F('budget total',{seed,tot,m:m.value,exp});
    }
    s = r.state;
  }
  F('step limit',{seed});
}

  return { run, fails, stats, P };
}

test('結果の通しテスト（本物の config）：目標に届かない年は C 以下、2回続けて届かないと更迭、1回なら警告、届けば戻る。最終評価・勇退・スポンサー・翌年の予算・目標・予算会議・結果カード・最高記録', () => {
  const R = makeRunner(0);
  for (let seed = 1; seed <= 60; seed += 1) R.run(seed, 12);
  assert.deepEqual(R.fails, []);
  assert.ok(R.stats.fired > 20 && R.stats.warned > 20 && R.stats.missYears > 50, JSON.stringify(R.stats));
});

test('結果の通しテスト（目標を低くして長く続ける）：勇退は「在任4年以上・更迭でない・その年に目標に届いた（在任中の最高でなくてよい）」の年にだけ出る（D-042）。何年も続けた年の評価・前借り・条件を落とした分が翌年に引かれる', () => {
  const R = makeRunner(20);
  // D-042 の値（企画書6節「在任4年以上で、その年に目標に届いていれば。在任中の最高視聴率でなくてよい」）。config がこれと食い違えば落ちる（式の側が config を読んで一緒に動くため）
  assert.deepEqual({ y: R.P.retireMinYears, best: R.P.retireNeedsBest, met: R.P.retireNeedsMet }, { y: 4, best: false, met: true }, 'config.producer の勇退の値が D-042 と違う');
  for (let seed = 1; seed <= 40; seed += 1) R.run(seed, 12);
  assert.deepEqual(R.fails, []);
  assert.ok(R.stats.retireAppeared > 20 && R.stats.retireTaken > 5 && R.stats.penLines > 5 && R.stats.spPen > 5, JSON.stringify(R.stats));
  // 選べた年のうち在任中の最高でなかった年、選べない側（在任4年未満で届いた年、4年以上で届かず警告の年）にも年がある
  assert.ok(R.stats.retireNotBest > 5 && R.stats.retireBlockedEarly > 20 && R.stats.retireBlockedMiss > 5, JSON.stringify(R.stats));
});

test('目標との境目：平均視聴率がちょうど目標と同じなら「届いた」（met、続投、missStreak は 0）。0.1 だけ足りなければ届かない', () => {
  const Dopa = loadEngine();
  const U = Dopa.engine;
  let s = U.create({ seed: 5 });
  for (let i = 0; i < 1500 && !(s.phase === 'show' && s.show && s.show.index >= s.show.total); i += 1) s = U.apply(s, U.actions(s)[0]).state;
  assert.equal(s.phase, 'show');
  const avg = s.show.ended.avgRating;
  const at = (target) => {
    const x = JSON.parse(JSON.stringify(s));
    x.target = target;
    x.missStreak = 0;
    return U.apply(x, { type: 'proceed' });
  };
  const hit = at(avg);
  assert.equal(hit.events.find((e) => e.type === 'yearJudged').met, true);
  assert.equal(hit.state.missStreak, 0);
  const miss = at(Math.round((avg + 0.1) * 10) / 10);
  const mj = miss.events.find((e) => e.type === 'yearJudged');
  assert.equal(mj.met, false);
  assert.equal(mj.verdict, 'warned');
  assert.equal(miss.state.missStreak, 1);
});
