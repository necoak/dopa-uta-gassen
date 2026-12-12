# ドパ歌 エンジンとUIの約束

持ち主：PM（変えるときは PM の承認が要る。`CLAUDE.md`）。

更新：2026-12-12（M0 の T-002。3節〜8節と 9.5節をドパ歌の約束に書き直した。QA の差し戻しを受け、6節のイベントの出どころ、`shrunk`、4.1節のタップの数、決まった D-004〜D-008 の書き方を直した。回16（T-004 のあと）：2節に M1 の仮の名前空間、9.5節に測るモード・理由の行・`yearCap`・`timing` を足した。どれも暫定）

**いまの `src/` は、まだテンプレートの見本のゲーム（能力3つ・10スピン）です。** 見本のゲームが従っている約束は、いちばん下の「付録：見本のゲームの約束」に残しました。3節〜8節と 9.5節のドパ歌の約束は、M1（エンジン）と M2（画面）で実装し、そのタスクで付録を消します。

「**暫定**」と書いたところは、M1（エンジン）・M2（画面）・M3（保存）で担当が値や形を詰めるところです（M1 で決めることの一覧は `docs/decisions.md` の「M1 で決めること」）。PO の決定が要ったもの（P-01〜P-05）は D-004〜D-008 で決まり、この文書はその中身で書いています。暫定の中身を変えるときも、足すだけなら PM が書き、消す・意味を変えるときは 10節の手順によります。

## 1. 原則

- エンジンは**純粋な関数**。状態と操作を受け取り、新しい状態とイベントを返す。DOM、`localStorage`、`Date.now()`、`Math.random()` に触らない
- 乱数はシード付き。**同じシードと同じ操作の並びなら、必ず同じ結果になる**
- UIは**ゲームのルールを持たない**。状態とイベントを描くだけ。確率の計算や判定をUI側でやり直さない
- 状態は JSON にできる素の値だけ（関数・クラス・`undefined`・循環参照を入れない）
- 数値はすべて `src/engine/config.js`（`Dopa.config`）から読む

## 2. 名前空間

モジュールではなく、`globalThis.Dopa` に登録する普通のスクリプト（`docs/dev-plan.md` 8節）。読み込む順は `src/engine/order.json` → `src/ui/order.json`。

| 名前 | 中身 | 持ち主 |
| --- | --- | --- |
| `Dopa.config` | ゲームの数値 | dev-engine |
| `Dopa.util` | 共通の小道具（ランク、丸め、深いコピー） | dev-engine |
| `Dopa.rng` | シード付き乱数 | dev-engine |
| `Dopa.slot` | スロットの役の抽選 | dev-engine |
| `Dopa.engine` | 状態と操作 | dev-engine |
| `Dopa.save` | 保存の形（文字列にする／読む） | dev-engine |
| `Dopa.sim` | 多数回の自動プレイ（`?sim` と `tools/sim.mjs` が使う） | dev-engine |
| `Dopa.ui` | 画面 | dev-ui |

エンジンの中で名前空間を足す（例：歌手の名前の抽選を `Dopa.names` に分ける）ときは、dev-engine が報告に書き、PM がこの表に行を足す。

**M1 のあいだだけ使う仮の名前空間（暫定。T-004 の dev-engine の案。PO が M1 の計画の前に決める。`docs/decisions.md` の「M1 で決めること」）**

| 名前 | 中身 | 持ち主 | いつまで |
| --- | --- | --- | --- |
| `Dopa.uta`（案） | ドパ歌のエンジン（3節の入口4つ。`create`・`apply`・`view`・`actions`） | dev-engine | M1 のあいだ。M2 の最初の画面タスク（差し替えの回）で `Dopa.engine` に入れ替え、`Dopa.uta` は消す |

- M1 のあいだ `Dopa.engine` は見本のゲームのエンジンのまま（見本の UI が動き続け、画面のゲートが赤くならないように）。3節〜8節の約束は、M1 では `Dopa.uta` が従う
- `Dopa.sim.playRun`・`many`・`stats`（9.5節）は M1 で `Dopa.uta` を使って作る。見本の `Dopa.sim.playOne` などと形が重なるところは、M1 のあいだ別名か引数で分ける
- 差し替えの回では、dev-engine の `Dopa.engine` の入れ替えと、dev-ui の `app.js` の作り替え（`title`・`season`）を1回のコミットにする（`docs/backlog.md` の「見本のゲームの片付けの計画」）
- 名前を `Dopa.uta` 以外にするときは、dev-engine が報告に書き、PM がこの表を直す

## 3. エンジンの入口

```js
Dopa.engine.create(options) -> state
Dopa.engine.apply(state, action) -> { state, events }
Dopa.engine.view(state) -> view        // 画面が読むための、平らにした形
Dopa.engine.actions(state) -> [action] // いま出せる操作（UI はこれでボタンを出す）
```

- `apply` は渡された `state` を**書き換えない**。新しい `state` を返す
- 出せない操作を渡したら `{ state, events: [{ type: 'rejected', reason }] }` を返す（例外は投げない）
- `create` が返す状態は、1年目の春のスピンの前（phase `season`、`step` 0）。タイトルの画面はエンジンの局面ではない（UI だけのもの）

### create の options

| 名前 | 中身 |
| --- | --- |
| `seed` | 整数か文字列。UI は起動時に作る（`?seed=` があればそれ） |
| `mode` | `'normal'`（MVP は通常だけ。接待・超接待は MVP の後に `'easy'`・`'veryEasy'` を足す） |

歌手の顔ぶれ（名前・経歴・数値）は、`create` がシードから作る（企画書「歌手」）。

### 名前の約束（キー）

画面に出す言葉は、すべて `config` のラベルから view に入れる。UI はキーで分岐し、ラベルを自分で持たない。

| もの | キー（並びもこの順） | ラベル（企画書） |
| --- | --- | --- |
| 組 | `shu`、`gin` | 朱組、銀組（D-003） |
| 季節のスピン | `spring`、`summer`、`autumn` | 春、夏、秋 |
| 届く世代 | `g10`、`g20`、`g30`、`g40`、`g50`、`g60`、`g70` | 10代〜70代 |
| 歌手の格 | `rookie`、`regular`、`legend` | 初出場、常連、大御所（出場回数の境目は M1 で config に置く） |
| ジャンル | `enka`、`idol`、`band`、`pop`、`ssw`、`veteran`、`netNew` | 演歌、アイドル、バンド、ソロのポップス、シンガーソングライター、大御所、ネットで話題の新人（企画書の例。M1 で増減してよい） |
| トラブルの重さ | `none`、`light`、`heavy` | なし、軽いトラブル、重いトラブル（降板） |
| トラブルの中身 | `tabloid`、`agency`、`health`、`throat` | 週刊誌の報道、事務所とのトラブル、体調不良、喉の不調（企画書「権利」：ここまでのぼかした言い方にとどめる） |
| 本番の出来 | `flop`、`normal`、`good`、`great`、`legend` | 失敗、普通、好演、名演、伝説の名演 |
| 季節のスピンの役 | M1 で決める（例：`hit` 新曲のヒット、`breakout` 新人のブレイク、`buzz` 話題作りの成功） | 企画書「スロットの役」 |
| 続投の判定 | `continue`、`warned`、`fired` | 続投、目標に届かず（あと1年）、更迭 |
| 終わり方 | `fired`、`retired` | 更迭、勇退 |

## 4. 局面（phase）

| phase | 画面（`listScreens()` の id） | 出せる操作 | 次の phase |
| --- | --- | --- | --- |
| （なし） | `title` | — （UI が `create` を呼ぶ。続きからは `Dopa.save.resume`。D-004、作るのは M3） | `season` |
| `season` | `season`（毎年の画面：歌手の一覧と春・夏・秋のスピン） | `spin`（3回） | 3回目のあと `casting` |
| `casting` | `casting`（出場者の発表：組み分けと予算） | `assign`、`autoCast`、`confirmCast` | `trouble` |
| `trouble` | `trouble`（12月のトラブル。毎年出る。D-005） | 抽選の前：`drawTrouble`。降板が出たあと：`shrink` | 降板がなければ `drawTrouble` のあとすぐ `order`。降板があれば `shrink` のあと `order` |
| `order` | `order`（曲順：出る順番、トリと大トリ） | `swap`、`startShow` | `show` |
| `show` | `show`（本番：1組ずつの出来、分ごとの視聴率のグラフ、組の得点） | `perform`（出場者の数だけ） | 最後の1組のあと `result` |
| `result` | `result`（結果と続投の判定） | 続投・あと1年：`nextYear`。勇退を選べる年：`nextYear`・`retire`（D-008。選べる条件の数値は M1 で config に置く）。更迭：`toEnding` | `season`（次の年）か `ending` |
| `ending` | `ending`（終わりの結果カード） | `finish`（1回だけ） | — （UI がタイトルへ戻る） |

画面の数と止まりどころ（企画書 V2「1期＝1タップ」との釣り合い、未決事項 Q5）は 4.1節（D-005 で決まった）。

### 4.1 1年の画面とタップの数（D-005）

| 画面 | 止まる理由（V2） | 最少のタップ |
| --- | --- | --- |
| `season` | 1期＝1タップ（春・夏・秋のスピン） | 3 |
| `casting` | 選択が要る（誰を呼ぶか、どちらの組か） | 2（`autoCast` → `confirmCast`。最初は誰も選ばれていないので、`confirmCast` だけの1タップでは進めない。手で選ぶ・選び直すとそのぶん増える） |
| `trouble` | 1期＝1タップ（12月のスピン）。**毎年出る**（D-005）。降板は大事な知らせなので、もう1回止まる（`shrink`） | 1（降板があれば2） |
| `order` | 選択が要る（曲順）。エンジンが最初の曲順を作っておくので、そのまま本番へ進める | 1 |
| `show` | 1期＝1タップ（1組ずつ出来のスロット） | 出場者の数（MVP は12。降板の人数ぶん減る） |
| `result` | 大事な知らせ（勝敗、続投か更迭か） | 1 |

- 降板のない年の最少は **20タップ**（おまかせで組み、曲順を変えないとき。内訳は上の表の最少：3＋2＋1＋1＋12＋1）。降板が出ると `trouble` が1増え（`shrink`。何人でも1回）、`show` が降板の人数ぶん減る（1人なら20、2人なら19）。企画書 I5（1年が5分以内、押し続けの場合）は、この数と演出の秒数（`config` に置く）から sim が測る
- 12月の `trouble` の画面（抽選の1タップ）は**毎年出る**（D-005）。出さないのは、何もなかった年（出場者全員の `level` が `none`）の**抽選のあとの知らせ**で、そのときは `drawTrouble` のあとすぐ `order` に進む（何も起きない知らせを出さない、V3）。軽いトラブルだけの年も `drawTrouble` のあとすぐ `order` に進み、その知らせは `order` の画面の上に出す（view の `trouble.results`）。降板が出た年だけ、`trouble` の画面にとどまって降板の知らせと `shrink` を出す
- 作らない画面（MVP）：モード選択（MVP は通常だけなので作らない。`title` にも出さない）、番組作り（番組の色。組の名前は朱組・銀組で決まっている）。どちらも MVP の後に足す（D-006）

## 5. 操作（action）

```js
{ type: 'spin' }                                  // season：季節のスピンを1回
{ type: 'assign', singerId, team }                // casting：team は 'shu' / 'gin' / null（外す）
{ type: 'autoCast' }                              // casting：おまかせで両方の組を埋める
{ type: 'confirmCast' }                           // casting：出場者を確定する（両方の組がそろい、予算の中のときだけ）
{ type: 'drawTrouble' }                           // trouble：12月のトラブルの抽選（スピン1回）
{ type: 'shrink' }                                // trouble：降板の枠を詰める（MVP。控えの代役は MVP の後に 'replace'）。降板が何人でも、1回で全員ぶんを詰める
{ type: 'swap', a, b }                            // order：曲順の a 番目と b 番目を入れ替える（0 から数える）
{ type: 'startShow' }                             // order：本番を始める
{ type: 'perform' }                               // show：次の1組が歌う（出来のスロット）
{ type: 'nextYear' }                              // result：次の年へ（続投・あと1年）
{ type: 'retire' }                                // result：勇退する（取り返せない選択。UI は data-confirm の2回押し）
{ type: 'toEnding' }                              // result：更迭のとき、結果カードへ
{ type: 'finish' }                                // ending：結果カードを閉じる
```

- `autoCast` の選び方は M1 で決める。**sim の「世代のバランスを取る」AI と同じにしない**（おまかせが最善だと、企画書 I3「判断に腕が出る」が成り立たない）。暫定：人気の上から、予算の中で交互に組へ入れる
- `confirmCast` が出せない理由（人数が足りない、予算を超えた）は、`actions()` に出さないうえで、view の `casting.blockers` に言葉で入れる（UI はそれを出す）
- 最初の曲順は、`trouble` から `order` に入るときにエンジンが作る（暫定：人気の低い順に並べ、組が交互になるようにする。M1 で決める）

## 6. イベント（events）

| type | いつ | 主な中身 |
| --- | --- | --- |
| `seasonSpun` | `spin` | `season`、`step`（1〜3）、`role`（季節のスピンの役のキー）、`changes: [{ singerId, field, before, after }]`（`field` は `popularity`・`skill`・`buzz`・`stability`）、`retireHints: [singerId]` |
| `debuted` | `nextYear`（新しい年に新人がデビューしたとき。いなければ出さない） | `singerIds` |
| `castingOpened` | 3回目の `spin` | `budget` |
| `assigned` | `assign`（1つ）・`autoCast`（入れた歌手ごとに1つずつ） | `singerId`、`team`（外したら null）、`spent` |
| `castConfirmed` | `confirmCast` | `teams: { shu: [singerId], gin: [singerId] }`、`spent`、`budget` |
| `troubleDrawn` | `drawTrouble` | `results: [{ singerId, team, level, kind, buzzDelta }]`（出場者全員ぶん。`level` が `none` なら `kind` は null） |
| `dropout` | `drawTrouble`（重いトラブルが出たとき。降板した歌手ごとに1つずつ） | `singerId`、`team`、`kind` |
| `shrunk` | `shrink` | `singerIds`（詰めた降板者の全員）、`total`（詰めたあとの出場者の数）、`perTeam: { shu, gin }`（詰めたあとの組ごとの数） |
| `orderOpened` | `drawTrouble`（降板が出なかったとき）・`shrink`。どちらも `order` に入るときに、最初の曲順を入れて出す | `slots: [{ singerId, team }]` |
| `swapped` | `swap` | `a`、`b` |
| `showStarted` | `startShow` | `slots` |
| `performed` | `perform` | `index`、`singerId`、`team`、`grade`、`score`（審査の得点）、`scores: { shu, gin }`（この組のあと）、`ratingBefore`、`ratingAfter`、`curve: [数]`（この組の時間の分ごとの視聴率）、`closeBonus`（接戦ボーナス。なければ0）、`hallOfFame`（伝説の名演で殿堂に入るなら true。殿堂は MVP の後なので MVP では false） |
| `showEnded` | 最後の `perform` | `scores`、`winner`（`shu`・`gin`・`draw`）、`decidedAtLast`（最後の1組で勝敗が決まったか。企画書 I2）、`avgRating` |
| `yearJudged` | 最後の `perform` | `avgRating`、`target`、`met`、`verdict`（`continue`・`warned`・`fired`）、`canRetire` |
| `yearStarted` | `nextYear` | `year`、`target`、`retired: [singerId]`（引退した歌手） |
| `gameOver` | `retire`・`toEnding` | `reason`（`fired`・`retired`）、`years`、`bestRating` |
| `finished` | `finish` | — |
| `rejected` | 出せない操作 | `reason` |

- `create` は state だけを返し、イベントを返さない（3節）。1年目の歌手の顔ぶれ（初年の新人も含む）は `create` の state に入り、`debuted` は出さない。`debuted` を出すのは、2年目からの `nextYear` で新人が加わったときだけ。MVP では `spin` で新人はデビューしない（季節のスピンの役「新人のブレイク」は、すでにいる新人の数値が上がるもの）
- 1回の操作で複数のイベントが出るときの並び（UI はこの順に描く）：
    - 3回目の `spin`：`seasonSpun` → `castingOpened`
    - `drawTrouble`：`troubleDrawn` → 降板があれば `dropout`（降板者ごと）、なければ `orderOpened`
    - `shrink`：`shrunk` → `orderOpened`
    - 最後の `perform`：`performed` → `showEnded` → `yearJudged`
    - `nextYear`：`yearStarted` → 新人がいれば `debuted`

## 7. view（画面が読む形）

```js
{
  phase, version, mode, modeLabel,
  year,                 // 何年目（1〜）
  target,               // 今年の視聴率の目標（%。小数1桁で見せる数）
  missStreak,           // 目標を続けて下回った年数（0・1。2で更迭）
  teams: [{ key, label }],               // [{ key: 'shu', label: '朱組' }, { key: 'gin', label: '銀組' }]
  generations: [{ key, label }],         // g10〜g70
  singers: [singer],    // 今年の歌手の顔ぶれ（引退した人は入らない）。並びはエンジンが決める（暫定：人気の高い順）

  season:  { step, steps, next: { key, label } | null } | null,          // phase season のとき
  casting: { perTeam, budget, spent, teams: { shu: [singerId], gin: [singerId] },
             canConfirm, blockers: [文], outlook } | null,                // phase casting のとき
  trouble: { drawn, results: [{ singerId, team, level, levelLabel, kind, kindLabel, buzzDelta }],
             dropouts: [singerId] } | null,                              // phase trouble と order（12月の知らせ）のとき
  order:   { slots: [{ singerId, team }], toriIndex, ootoriIndex, outlook } | null,  // phase order のとき
  show:    { index, total, slots: [{ singerId, team, grade, gradeLabel, score } | 未出演は grade null],
             scores: { shu, gin }, curve: [数], rating, closeness } | null,  // phase show のとき
  result:  { winner, winnerLabel, scores, decidedAtLast, avgRating, target, met,
             verdict, verdictLabel, missStreak, canRetire, nextTarget } | null,  // phase result のとき
  ending:  { reason, reasonLabel, years, bestRating, legendCount,
             teamRecord: { shu, gin, draw } } | null                       // phase ending のとき
}

singer = {
  id, name, genre, genreLabel, stage, stageLabel, appearances,
  popularity, skill, buzz, stability, fee,      // 人気・歌唱力・話題性・安定度・ギャラ（幅と見せ方は Q3、M1）
  ranks: { popularity, skill, buzz, stability } | null,  // ランクで見せるなら（Q3）。見せないなら null
  reach: [数 × 7],                              // 届く世代（g10〜g70 の強さ。0〜1）
  retireHint,                                   // 今年が最後かもしれない（大御所の引退のほのめかし）
  team                                          // 出場が決まった組（'shu' / 'gin' / null）
}
```

- `outlook`（目標に届く見込み）は、企画書 U9「ゴールまでの距離を確率の目安で言う」のためのもの。`{ key, label }`（暫定：`low` 厳しい・`even` 五分五分・`high` 届きそう）。出し方は M1 で dev-engine が決める。**本番の乱数を引かない**（見込みを出しただけで結果が変わってはいけない）
- 視聴率は % の数（例 `38.4`）。丸めて見せる桁は `config` に置く
- 画面に出す数は、すべて view に入れる（UI で足し算や判定をしない）。足りなければ dev-ui が「エンジンに足してほしいもの」として報告し、PM がこの節に足す

## 8. 保存

キーは `dopautagassen.v1`（`config.storage.key`）。中身は1つの JSON。

```js
{ format: 1, best: Best | null, run: Run | null }

Best = { years, bestRating, legendCount, mode }   // 最高記録（企画書「保存」：在任年数・最高視聴率）
Run  = state そのもの（年の始めの state）         // D-004（年の始めにだけ保存）。作るのは M3
```

```js
Dopa.save.toBest(state) -> Best | null                // ending のときだけ。それ以外は null
Dopa.save.mergeBest(prev, best) -> Best               // 在任年数と最高視聴率を、それぞれ大きいほうで残す
Dopa.save.toRun(state) -> Run | null                  // D-004、作るのは M3。年の始め（phase season、step 0）のときだけ。それ以外は null
Dopa.save.resume(run) -> state | null                 // D-004、作るのは M3。読めなければ null
Dopa.save.serialize({ best, run }) -> string
Dopa.save.parse(string) -> { best, run, broken }      // 壊れていても例外を投げない。読めた分を返し、broken で知らせる
```

- 読み書きは UI 側（`src/ui/storage.js`）で必ず try/catch に包む。使えなくても遊べる（`CLAUDE.md`）
- `?seed=`・`?screen=`・`?preset=`・`?selftest` で開いたときは保存しない
- D-004（作るのは M3）：遊んでいる途中のプレイは**年の始めにだけ**保存する（`nextYear` のあと、と `create` のすぐあと）。途中の年の抽選（トラブル・本番）をやり直すための読み直しはできない。プレイが終わったら（`finish`）`run` を消す。タイトルの画面に「続きから」を出す
- 古い形・壊れた保存データを読んでも止まらないことは、M3 で `tests/e2e/` のテストにする

## 9. 画面の約束（tools/shot.mjs と e2e と品質ゲートが読む）

| 約束 | 中身 |
| --- | --- |
| `Dopa.ui.listScreens()` | 撮れる画面の名前の配列 |
| `Dopa.ui.listPresets()` | 見本の配列（`{ screen, preset }`）。`?screen=X&preset=名前` で開ける |
| `Dopa.ui.registerSelfTest(名前, fn, { screen })` | 自己テストの項目を足す登録口（`src/ui/testapi.js`。本番の1枚にも入る）。`fn(ctx)` は `true` / `false` / 文字列（不合格の理由）/ `{ ok, detail }` を返す。Promise でもよい。`screen` を付けるとその画面のときだけ動く |
| `Dopa.ui.runSelfTest()` | 登録された項目を走らせる（`src/ui/selftest*.js`。検査用の `dist/index.test.html` にだけ入り、本番の1枚には入らない）。全画面に共通の項目は `src/ui/selftest.js` |
| `<html data-ready="1">` | 起動が終わったら立てる。失敗したら `data-ready="error"` と `data-error` |
| `<html data-selftest="running" / "pass" / "fail">` | `?selftest` のとき。項目が0件でも `fail` |
| `<pre id="selftest-result">` | 自己テストの結果の JSON（`{ screen, viewport: { width, height }, passed, failed, results: [{ name, ok, detail }] }`） |
| `#app[data-screen="名前"]` | いま出ている画面 |
| `#app[data-screen-unknown="値"]` | 知らない `?screen=` が来たとき |

### ドパ歌の画面と見本（暫定。M2 の各タスクで PM が完了条件に写す）

| 画面 | 見本 | 見ておくこと |
| --- | --- | --- |
| `title` | （なし）、`returning`、`resume` | 最高記録なし／最高記録あり／続きからあり（`resume` は D-004 であるもの。作るのは M3 で、M2 の `title` のタスクでは足さない） |
| `season` | （なし）、`autumn`、`veteran` | 1年目の春の前／秋のスピンの直前（2回ぶんの変化が出ている）／何年も続けたあと（大御所と引退のほのめかしが多く、文字がいちばん多い） |
| `casting` | （なし）、`full`、`over` | 誰も選んでいない／両方の組がそろって予算ぎりぎり（確定できる）／予算を超えて確定できない（理由が出る） |
| `trouble` | （なし）、`dropout` | 抽選の前／降板が出た（2組。大事な知らせ。MVP の選択は `shrink` だけ） |
| `order` | （なし）、`after-dropout` | 最初の曲順／降板で11組になり、12月の知らせが出ている（「軽いトラブルの知らせだけが出る」見本を足すかは M2 の `order` のタスクで決める） |
| `show` | （なし）、`mid`、`ootori` | 1組目の前／6組目のあと（グラフの途中）／大トリの直前で接戦 |
| `result` | （なし）、`warned`、`fired`、`retire` | 続投／目標に届かず（あと1年）／更迭／勇退を選べる |
| `ending` | （なし）、`retired` | 更迭で終わり／長く続けて勇退（記録の文字がいちばん多い） |

プレイ中の画面（`season`・`casting`・`trouble`・`order`・`show`）は、高さ560でも1画面に収める（`tests/e2e/support.mjs` の `SHORT_SCREENS` に足す。足すのはテストエージェント）。

### 画面側の目印（自己テストが読む）

| 目印 | 中身 |
| --- | --- |
| `data-primary` | その画面でふつうに進む主ボタン（企画書 V1） |
| `data-confirm` | 2回押しのボタン（勇退する・削除など、取り返せない選択）。いちばん下の行に置かない |
| `data-nowrap` | 1行で見せる文字（数値の名前など）。折れたら不合格 |
| `data-name` | 名前（ドパ歌では歌手の名前）。`"clip"` は末尾を「…」で省いてよい小さな枠 |
| `data-allow-overflow` / `data-allow-scroll` | はみ出し／縦に1画面の検査から外す（意図したものだけ） |
| CSS の `--tap-min`・`--fs-min` | タップする場所の最小（44px）と、文字の最小（12px。企画書 U6） |

見本（`listPresets()`）は、開くたびに同じ見た目になるようにする（乱数を固定し、時刻や終わらないアニメーションを入れない）。e2e が基準画像と許容0画素で比べる（S-01）。

### URL の引数

| 引数 | 中身 |
| --- | --- |
| `?screen=名前` | その画面を直接開く |
| `?preset=名前` | その画面の見本 |
| `?seed=N` | 乱数のシードを固定する（このとき保存しない） |
| `?selftest` | 画面内の自己テストを走らせる |
| `?sim` | 同じエンジンで数万人分を回し、結果を出す（ドパ歌では M1 か M5 で足す） |
| `?name=long` | 名前を、いちばん長い見本にする（ドパ歌では歌手の名前。名前の折れの確認） |

## 9.5 バランス検証の入口

ドパ歌の入口（暫定。M1 で dev-engine が作る。名前と中身を変えるときは報告に書く）：

```js
Dopa.sim.playRun({ seed, mode, policy }) -> RunSummary
//   policy：'balanced'（世代のバランスを取って組む）／ 'popular'（人気の上から順に取る）。企画書「バランス設計」
//   RunSummary = { seed, mode, policy, years, ended: 'fired' | 'retired' | 'cap',
//                  yearRows: [{ year, dropout, decidedAtLast, avgRating, met, seconds }] }
//   seconds は、その年を押し続けで遊んだときの演出の秒数の合計（config の演出の秒数から。企画書 I5）
//   cap は無限ループの歯止め（config に置く年数で打ち切った）
Dopa.sim.many({ n, mode, policy, seedFrom }) -> [RunSummary]
Dopa.sim.stats(rows) -> { n, dropoutYearRate, decidedAtLastRate, avgRatingMean, survive5Rate, yearSecondsMax, unfinished }
//   dropoutYearRate → I1、decidedAtLastRate → I2、avgRatingMean（policy 2つの差）→ I3、survive5Rate → I4、yearSecondsMax → I5
```

どの policy の行で測るか（暫定。M1 で変えるときは dev-engine が報告に書き、PM がここを直す）：

| # | 測る行 | 理由 |
| --- | --- | --- |
| I1 | `balanced` の行の `dropoutYearRate` | 降板は安定度で決まり、組み方で大きくは変わらない。ふつうに遊ぶ人に近い `balanced` を正にする |
| I2 | `balanced` の行の `decidedAtLastRate` | 企画書が「世代のバランスを取って組む AI」と名指ししている |
| I3 | `balanced` と `popular` の行の `avgRatingMean` の差 | 企画書のとおり（`balanced` が高い） |
| I4 | `balanced` の行の `survive5Rate` | 目標の 30〜50% は、うまく組む人が続投できる割合として読む |
| I5 | `balanced` と `popular` の両方の行の `yearSecondsMax` の大きいほう | どちらで遊んでも5分以内でなければならない（上限の条件なので、悪いほうで測る） |

`tools/sim.mjs`（とゲームで足すブラウザの `?sim`）が同じこのコードを使う（`docs/dev-plan.md` 8節）。

測り方の決まり（暫定。回16 で足した。M1 で変えるときは dev-engine が報告に書き、PM がここを直す）：

- `tools/sim.mjs` は通常モード（`mode: 'normal'`）で測る。理由：MVP のモードは通常だけ（D-006）で、企画書の不変条件は通常モードで遊ぶ人の体験を言っている。モードを足したとき（接待モードなど、MVP の後）に、そのモードでも測るかを決める
- RunSummary の `ended: 'cap'` で打ち切る年数は `config.sim.yearCap`（T-004 で仮に 50）
- `yearRows` の `seconds` の元は `config.timing`。キーは 4.1節の止まる操作ごとに `spin`・`autoCast`・`confirmCast`・`drawTrouble`・`shrink`・`startShow`・`perform`・`result`（T-004 で仮の値。M4 の演出で本物の長さに合わせる）。その年に起きた操作の回数 × 秒数の合計とする。終わりの画面の `finish` は1プレイに1回なので、1年の秒数に入れない

### tools/sim.mjs の出力の約束（D-007。T-006・T-007）

- 不変条件ごとに、判定は「合格」「不合格」「未測定」の3つ。**「未測定」にしてよいのは、エンジンに上の入口（`Dopa.sim.playRun`）がまだないときだけ**（理由も出す）。入口があるのに測れない不変条件は「不合格」にする
- 最後の行は `結果: 合格数/全体 合格`。未測定があれば、その後ろに `（未測定 n：I1〜I5）` のように番号を足す
- 最後の行の前に、未測定があれば `未測定の理由: …`、不合格があれば `不合格の理由: …` の行を出す（いまの `tools/sim.mjs` のとおり。宿題 H-003 の (1)）
- 終了コード：0 全部合格／1 1つでも不合格／2 道具の失敗／3 不合格はないが未測定がある
- `tools/gate.mjs` は、終了コード3を「合格」と書かず、「回していないもの」に未測定の番号と理由を出す（T-007）

## 10. 変えるとき

この約束を変えるときは、PM の承認が要ります（`CLAUDE.md`）。足すだけなら PM が書きます。消す・意味を変えるときは、PO がシニアPMに相談して決めます（`docs/dev-plan.md` 6節）。変えたら、この文書と `docs/decisions.md` の両方を直してから、エンジンとUIの担当に伝えます。

## 付録：見本のゲームの約束（いまの `src/` が従うもの。M1・M2 で置き換えたら消す）

テンプレートの見本のゲーム（能力3つ・10スピンで総合を目標まで上げる）の約束です。`tests/engine/engine.test.js` などがこれを確かめています。

- 入口：3節と同じ4つ。`create` の options は `seed`、`mode`（`'normal'` / `'easy'`）、`name`（空なら `config.player.defaultName`）
- 局面：`play`（画面 `play`、操作 `spin`）→ `result`（画面 `result`、操作 `finish` を1回だけ）
- イベント：`reelStopped`（`ability`、`tier`、`growth`、`before`、`after`、`rankUp`）、`gameOver`（`cleared`、`total`）、`finished`、`rejected`（`reason`）
- view：`{ phase, version, mode, modeLabel, name, turn, turns, turnsLeft, abilities: [{ key, label, value, rank, delta }], total, totalRank, goalTotal, result: { cleared, total, totalRank } | null }`
- 保存：`Dopa.save.toRecord(state)`（クリアしていなければ null）、`serialize(records)`、`parse(string) -> { records, broken }`
- バランス検証：`Dopa.sim.playOne({ seed, mode })`、`many({ n, mode, seedFrom })`、`stats(rows) -> { n, clearRate, totalMean, spinsMin, spinsMax, unfinished }`
