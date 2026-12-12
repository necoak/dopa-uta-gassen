# ドパ歌 バックログ

持ち主：PM。タスクの状態の列（未着手・作業中・QA待ち・完了・差し戻し）と宿題の行は PO も書いてよい（`CLAUDE.md`）。割り当て表の形式は `.claude/agents/pm.md`。

## M0 準備（完了 2026-12-12）

更新：2026-12-12（PM。企画書 2026-12-12 版に合わせて、テンプレートのひな形を直した。回16：T-004 を完了にし、見本のゲームの片付けの計画を「M1 以降」の下に写した）

M0 のゴール：見本のゲームのまま、ドパ歌の約束（`docs/api.md`）・禁止語・`config.js` の骨組み・不変条件の物差しをそろえ、`node tools/gate.mjs` を「e2e と、エンジンがまだないバランス以外は全部合格」の状態に戻す。

M0 の終わりのゲートの形（T-005 で確かめる）：

| ゲート | M0 の終わりに |
| --- | --- |
| ビルド・単体と通しテスト・静的チェック | 合格（テストは全部合格。skip・todo なし） |
| 画面 | `tools/shot.mjs` で合格（このセッションでは e2e が回せない。「回していないもの」に出る） |
| バランス | **未測定**（I1〜I5。エンジンに測る入口がまだないため。「回していないもの」に出る。T-006・T-007）。合格とは数えない |

バランスを「未測定」にするやり方は、PO が D-007 で決めた（P-04 の現案のとおり）。

### タスク

| # | タスク | 担当 | 状態 | 完了条件 |
| --- | --- | --- | --- | --- |
| T-001 | 企画書の確定（節の名前はテンプレートのまま。不変条件の表を書く） | PO | 完了 | 下の「T-001 の完了条件」 |
| T-002 | `docs/api.md` の3節〜8節と 9.5節を、このゲームの局面・操作・イベント・view・保存に書き直す | pm | 完了 | 下の「T-002 の完了条件」 |
| T-006 | `tools/sim.mjs` の不変条件の節を I1〜I5 にする（宿題 H-002） | dev-engine | 完了 | 下の「T-006 の完了条件」 |
| T-007 | `tools/gate.mjs` が、バランスの「未測定」を合格と書かず「回していないもの」に出す | qa（実装） | 完了 | 下の「T-007 の完了条件」 |
| T-003 | 禁止語（`tools/check-words.mjs`）に、題材のグループと見本を足す | qa（実装） | 完了 | 下の「T-003 の完了条件」 |
| T-004 | `config.js` にドパ歌の骨組みを足す。見本のゲームの片付けの計画 | dev-engine | 完了 | 下の「T-004 の完了条件」 |
| T-005 | M0 の検証 | qa | 完了 | 下の「T-005 の完了条件」 |

並びは割り当て表の順（番号の順ではない）。T-006・T-007 は、テンプレートのひな形になかったもの（宿題 H-002 を片付けるために足した）。

### T-001 の完了条件（企画書の確定。検証は qa）

1. `docs/game-design.md` の「バランス設計」の節に、不変条件の表が I1〜I5 の番号で順にあり、それぞれに目標がある
2. 「権利」の節に、題材ごとの決まりがある（番組名・放送局名・歌手名・曲名を架空にする、組の名前は朱組・銀組、組を性別で分けない、トラブルのぼかし方、使ってよい一般名詞、画面に出さない語は `tools/check-words.mjs` の `HIDDEN`）
3. 節の名前（「バランス設計」「画面の決まり（シリーズ共通）」「権利」「MVPのスコープ」）と、V・U の番号が、テンプレートのまま（`tests/static/guards.test.js` の該当のテストが合格）
4. 「MVPのスコープ」に、作るものと後回しにするものが分けて書いてある
5. 未決事項（14節）の Q2〜Q5 に、決める人と時期がある
6. `docs/decisions.md` の D-001〜D-003 と食い違わない（名前、副題、保存のキー `dopautagassen.v1`、組の名前）
7. `node tools/gate.mjs --quick` の不合格は、`tests/static/guards.test.js` の「不変条件の表は…tools/sim.mjs と番号がそろい」の1件だけ。これは T-001 で不変条件を I1〜I5 にしたことから来るもので、T-006（宿題 H-002）で直す。qa はこの1件がそれ以外の理由で落ちていないことを確かめ、記録に「H-002 で直す」と書く。ほかに不合格・注意があれば差し戻す
8. 企画書の中で、測り方があいまいな不変条件（例：I3 の差の大きさ）は差し戻しの理由にしない。気づいたことは「残した課題」に書く（M1 で dev-engine が案を出し、PO が決める）

### T-002 の完了条件（`docs/api.md`。検証は qa）

1. 企画書の「画面一覧（案）」の全画面に、`docs/api.md` 4節で画面の id と phase があるか、「MVP では作らない」と書いてある（タイトル・モード選択 → `title`、番組作り → MVP では作らない（暫定）、毎年の画面 → `season`、出場者の発表 → `casting`、12月のトラブル → `trouble`、曲順 → `order`、本番 → `show`、結果・続投の判定 → `result`、終わりの結果カード → `ending`）
2. 4節の全 phase に出せる操作があり、5節の操作がすべて4節のどこかに出てくる。6節の全イベントに、どの操作で出るかが書いてある
3. 企画書「MVPのスコープ」の作るものが、すべて api.md のどこかで扱われている。後回しにするもの（控え、交渉の断り、生放送のハプニング、殿堂、特別出演、接待、称号）が MVP の操作になっていない（予約の名前を書くだけならよい）
4. 不変条件 I1〜I5 のそれぞれを、9.5節の `stats` のどの値で測るかが書いてある
5. 企画書の「保存」「権利」と食い違わない（キー、確認用の URL で保存しない、トラブルの言い方が「権利」の節の範囲）
6. 「暫定」と書いたところが、`docs/decisions.md` の「未決事項と現案」のどれかと対応している
7. 付録に見本のゲームの約束が残り、いまの `src/` と食い違わない（`node --test tests/engine/` が合格）
8. ゲートは T-001 のときと同じ（`src/` を変えていないので、不合格は H-002 の1件だけ）

### T-006 の完了条件（`tools/sim.mjs` を I1〜I5 に。宿題 H-002。実装は dev-engine、検証は qa）

1. `tools/sim.mjs` の不変条件の節が、企画書「バランス設計」の I1〜I5 と同じ番号・同じ目標になっている。見本のゲームの I1〜I3（クリア率など）は残さない
2. エンジンに `Dopa.sim.playRun`（`docs/api.md` 9.5節）がないとき、I1〜I5 はすべて判定「未測定」になり、理由（「エンジンに Dopa.sim.playRun がない。M1 で作る」の旨）を表に出す。最後の行は `結果: 0/5 合格（未測定 5：I1〜I5）` の形、終了コードは 3（`docs/api.md` 9.5節「tools/sim.mjs の出力の約束」）
3. 入口（`Dopa.sim.playRun`）があるのに値が欠けて測れない不変条件は「不合格」になる（「未測定」にしない）。「入口がない → 未測定」「入口があって値が欠ける → 不合格」「全部そろって目標の中 → 合格」の分かれ目を確かめるテストが、dev-engine の持ち場（`tests/engine/` など）にある
4. `node --test tests/` が全部合格（`tests/static/guards.test.js` の H-002 の1件が合格に戻る）。テストを外す・緩める変更はない
5. `node tools/gate.mjs --quick --shot` が全部合格（「回していないもの」は e2e とバランスだけ）
6. `node tools/gate.mjs --shot`（`--quick` なし）では、バランスの行が「不合格」（終了コード3を gate がまだ知らないため）。これは T-007 で直すので、T-006 の差し戻しの理由にしない
7. 変えたのは dev-engine の持ち場だけ（`tools/sim.mjs`、`tests/engine/`、必要なら `src/engine/sim.js` に判定の関数を足す。見本のゲームの `playOne`・`many`・`stats` は消さない）

### T-007 の完了条件（`tools/gate.mjs` の未測定の扱い。実装は qa、検証は別に起動した qa）

1. `node tools/sim.mjs` が終了コード3で終わったとき、`tools/gate.mjs` の表のバランスの行の判定が「合格」以外の言葉（例：「未測定」）になり、「回していないもの」に `バランス：I1〜I5 は未測定（理由）` の形で番号と理由が出る
2. 最後の「結果:」の行で、未測定のバランスを合格の件数に数えない（例：「回した 4件はすべて合格（回していないものが 2件ある）」）。`--json` の出力でも、未測定の行が合格の行と区別できる
3. sim の終了コードが 0 なら「合格」、1 なら「不合格」で、いままでと同じ。gate の終了コードは、未測定だけなら 0（e2e が回せないときと同じ扱い）、不合格があれば 1
4. この扱いを見張るテストが `tests/static/` にある。gate を「終了コード3を合格と書く」形に戻すと落ちる
5. `node tools/gate.mjs`（`--quick` なし）が、ビルド・テスト・静的チェック・画面（shot）が合格、バランスが未測定、で終わる
6. 変えたのは qa の持ち場だけ（`tools/gate.mjs`、`tests/static/`）

### T-003 の完了条件（禁止語。実装は qa、検証は別に起動した qa）

1. `tools/check-words.mjs` の `FORBIDDEN` に、企画書「権利」の題材のグループを足す。シリーズ共通のグループは残す。グループは少なくとも次の5つ
    - 実在の歌番組・音楽賞の名前（大晦日の歌番組とその組の呼び方を含む）
    - 実在の放送局の名前（略称を含む）
    - 実在の歌手・グループの名前
    - 実在の曲名
    - 既存の音楽・アイドル育成・リズムゲームの作品名
2. `HIDDEN` に、具体的な病名と、犯罪・実在の事件を思わせる言葉を入れる。`label` と `instead` は企画書「権利」に合わせる（言い換えは「体調不良」「喉の不調」「週刊誌の報道」「事務所とのトラブル」）
3. `EXAMPLES.banned` に、上の題材のグループごとに5語以上（5グループで25語以上）。`hiddenBanned` に5語以上
4. `EXAMPLES.allowed` に、企画書と `docs/api.md` で使う言葉を入れ、どれも禁止語に当たらない。少なくとも：ドパ歌、ドーパミン歌合戦、歌合戦、朱組、銀組、大晦日、トリ、大トリ、曲順、審査、視聴率、プロデューサー、演歌、アイドル、バンド、ソロのポップス、シンガーソングライター、大御所、初出場、常連、好演、名演、伝説の名演、更迭、続投、勇退。`hiddenAllowed` に：体調不良、喉の不調、週刊誌の報道、事務所とのトラブル。見本のゲームの言葉（いまの allowed）は、見本の画面が残る M2 まで消さない
5. 日常語と衝突しない（人名は姓だけにしない。カタカナの一般語だけの語を入れない。英字の略称は大文字小文字を区別せず当たる）
6. `node --test tests/static/check.test.js` と `node tools/check.mjs` が合格（いまの `src/` と dist に当たらない）。`node tools/gate.mjs --quick --shot` が T-007 のあとの形のまま
7. 変えたのは qa の持ち場だけ

### T-004 の完了条件（`config.js` の骨組み。実装は dev-engine、検証は qa）

1. `src/engine/config.js` に、ドパ歌の節を足す：組、季節のスピン、届く世代、歌手の格、ジャンル、トラブルの重さと中身、本番の出来、出場者（各組の数 6＝企画書「MVPのスコープ」、予算は仮）、1年（スピン3回）、プロデューサー（2年続けて目標を下回ると更迭、目標の上がり方は仮、勇退できる条件は仮）、演出の秒数（I5 を測るための仮の値）、sim（打ち切りの年数）。キーとラベルは `docs/api.md` 3節「名前の約束」と同じ並び。どの企画書の表から来た値かをコメントに書き、企画書に数値がないものは「仮（M1 で決める）」と書く
2. 見本のゲームの値（`abilities`・`ranks`・`player`・`reel`・`game`・`modes`）は消さない（見本のゲームが M1・M2 まで動き続ける）
3. `tests/engine/config.test.js` に、足した節の形のテストがある（キーが重ならない、api.md 3節の並び、組は2つ、季節は3つ、世代は7つ、確率を置いたところは合計1）
4. 報告に「見本のゲームの片付けの計画」がある：`src/engine/`・`src/ui/`・`tests/engine/`・`tests/flow/`・`tests/e2e/` の基準画像の各ファイルを、M1・M2 のどこで置き換える・消すか（PM が M1 の計画で backlog に写す）
5. 画面の見た目は変わらない（見た目を変える画面：なし）。`node tools/gate.mjs --quick --shot` が全部合格
6. 変えたのは dev-engine の持ち場だけ

### T-005 の完了条件（M0 の検証。qa）

1. `node tools/gate.mjs`（`--quick` なし）：ビルド・単体と通しテスト・静的チェック・画面（shot）が合格。バランスは「未測定（I1〜I5）」として「回していないもの」に出る。e2e は回せない（「回していないもの」に出る）。これ以外の不合格・注意がない（skip・todo が0件）
2. `npm run e2e -- --check` の結果を `docs/qa/log.md` に書く（PMO が `docs/status.md` に写す）
3. M0 のタスク（T-001〜T-004、T-006、T-007）すべてに、`docs/qa/log.md` の合格の行がある
4. `node tools/shot.mjs --sizes 320x568` でも撮り、見本のゲームの画面が崩れていない（M0 では画面を変えないので、見た目が前と同じこと）
5. `docs/api.md`・`src/engine/config.js` の名前の約束（組・季節・世代・格・ジャンル・トラブル・出来）と、`tools/check-words.mjs` の allowed が食い違わない
6. `git push --dry-run` は qa ではなく PO が回す（`docs/dev-plan.md` 4節の M0 の完了条件。結果を PMO に渡す）

### 割り当て表（M0）

全部の回に共通のこと（PO が指示文に写す）：

- 場所はリポジトリ `dopa-uta-gassen`。最初に `git rev-parse --show-toplevel` で確かめる
- このセッションでは e2e が回せない（`npm run e2e -- --check` が OK にならない。node_modules がない）。M0 は画面を変えないので、e2e の回はない。画面のゲートは `tools/shot.mjs`
- 実装の担当は `node tools/gate.mjs --quick --shot`（規則や数値に触る回は `--shot` だけ）。qa は `node tools/gate.mjs`（`--quick` は完了条件に書いた回だけ）
- 検証の回のあいだは、ほかの誰にも作業ツリーを書かせない。M0 には並行の回はない
- 「qa（実装）」の回と、その検証の qa は、**別の起動**にする。検証の qa には「実装した qa の報告を信じず、自分で回して読む」と書く
- 宿題 H-001（title の基準画像4枚）は M0 では扱わない（e2e が回せるセッションへ残す）

| 回 | タスク | 担当 | 並行 | 依存 | 見た目を変える画面 | 指示の要点 |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | T-001 の検証 | qa | — | — | なし | 読むもの：`docs/game-design.md`（全部）、`docs/decisions.md`、`tests/static/guards.test.js`、この表の上の「T-001 の完了条件」。`node tools/gate.mjs --quick`。不合格が H-002 の1件だけであることを、テストの出力で確かめる |
| 2 | T-001 のコミットと記録 | PO | — | 回1 が合格 | — | 企画書と D-001〜D-003 は途中のコミット（69cde37・5bf8b63）で入っている。入れるもの：`docs/qa/log.md`、`docs/backlog.md`（T-001 の状態と、PM が書いたこの M0 の計画）、`docs/decisions.md`（PM が足した「未決事項と現案」）。`docs/api.md` は T-002 のコミット（回4）に入れるので、ここでは入れない。PO はここで `docs/decisions.md` の「未決事項と現案」の P-01〜P-05 を決める（現案のままでよければそう書く） |
| 3 | T-002 の検証 | qa | — | 回2（P-01〜P-05 は D-004〜D-008 で現案のとおりに決めた） | なし | 読むもの：`docs/api.md`（全部）、`docs/game-design.md` の2節・5節・9節・10節・11節・12節・13節、`docs/decisions.md`、「T-002 の完了条件」。`node tools/gate.mjs --quick` |
| 4 | T-002 のコミットと記録 | PO（または pm） | — | 回3 が合格 | — | 入れるもの：`docs/api.md`、`docs/backlog.md`、`docs/decisions.md`、`docs/qa/log.md` |
| 5 | T-006 | dev-engine | — | 回4 | なし | 読むもの：`docs/game-design.md`「バランス設計」、`docs/api.md` 9.5節、`tests/static/guards.test.js` の76行目からのテスト、`docs/backlog.md` の H-002 と「T-006 の完了条件」。触ってよい：`tools/sim.mjs`、`tests/engine/`、`src/engine/sim.js`（足すだけ）。テストを緩めない。終わる前に `node tools/gate.mjs --quick --shot` |
| 6 | T-006 の検証 | qa | — | 回5 | なし | 「T-006 の完了条件」を1つずつ。`node tools/sim.mjs` の出力と終了コード（3）を自分で見る。`node tools/gate.mjs --quick`。`git diff --stat` で持ち場の外が変わっていないこと |
| 7 | T-006 のコミットと記録 | PO（または pm） | — | 回6 が合格 | — | 入れるもの：`tools/sim.mjs`、`tests/engine/` の変更、`src/engine/sim.js`（変えていれば）、`docs/qa/log.md`。宿題 H-002 を「T-006 で済み（gate の扱いは T-007）」にする |
| 8 | T-007 | qa（実装） | — | 回7 | なし | 読むもの：`tools/gate.mjs`、`tools/sim.mjs`（T-006 のあと）、`docs/api.md` 9.5節の「tools/sim.mjs の出力の約束」、`docs/decisions.md` の S-03・S-07、「T-007 の完了条件」。触ってよい：`tools/gate.mjs`、`tests/static/`。これは実装の回なので `docs/qa/log.md` に合格を書かない |
| 9 | T-007 の検証 | qa（回8 とは別の起動） | — | 回8 | なし | 「T-007 の完了条件」を1つずつ。`node tools/gate.mjs`（`--quick` なし）の表を自分で見る。`tools/gate.mjs` を一時的に「終了コード3を合格と書く」形にして、見張りのテストが落ちることを確かめ、戻す（`git status --short` で確かめる） |
| 10 | T-007 のコミットと記録 | PO（または pm） | — | 回9 が合格 | — | 入れるもの：`tools/gate.mjs`、`tests/static/` の変更、`docs/qa/log.md`。宿題 H-002 を「済み」にする |
| 11 | T-003 | qa（実装） | — | 回10 | なし | 読むもの：`docs/game-design.md`「権利」、`docs/api.md` 3節「名前の約束」、`tools/check-words.mjs`、`tests/static/check.test.js`、「T-003 の完了条件」。触ってよい：`tools/check-words.mjs`（足りなければ `tests/static/check.test.js`）。外部の資料は調べない（知っている範囲で、実在のもの、と確かなものだけ入れる） |
| 12 | T-003 の検証 | qa（回11 とは別の起動） | — | 回11 | なし | 「T-003 の完了条件」を1つずつ。allowed の各語が当たらないこと、banned の各語が当たること、`node tools/check.mjs` が合格。日常語の誤検知がないかを、企画書の本文を当ててみて見る |
| 13 | T-003 のコミットと記録 | PO（または pm） | — | 回12 が合格 | — | 入れるもの：`tools/check-words.mjs`、`tests/static/` の変更、`docs/qa/log.md` |
| 14 | T-004 | dev-engine | — | 回13 | なし | 読むもの：`docs/api.md` 3節〜9.5節、`docs/game-design.md` の1節〜9節・13節、`src/engine/` の全部、「T-004 の完了条件」。触ってよい：`src/engine/config.js`、`tests/engine/`。見本のゲームの値は消さない。終わる前に `node tools/gate.mjs --quick --shot`。報告に「見本のゲームの片付けの計画」 |
| 15 | T-004 の検証 | qa | — | 回14 | なし | 「T-004 の完了条件」を1つずつ。config のキーとラベルを `docs/api.md` 3節の表と突き合わせる。`node tools/gate.mjs --quick`。`dist/` の画面が変わっていないこと（`node tools/shot.mjs` の画像を見る） |
| 16 | T-004 のコミットと記録 | pm | — | 回15 が合格 | — | 入れるもの：`src/engine/config.js`、`tests/engine/` の変更、`dist/index.html`（変わっていれば）、`docs/qa/log.md`。dev-engine の報告の「片付けの計画」を、M1 の計画の材料として backlog に写す |
| 17 | T-005（M0 の検証） | qa | — | 回16 | なし | 「T-005 の完了条件」を1つずつ。`node tools/gate.mjs`（全部）と `node tools/shot.mjs --sizes 320x568`。`npm run e2e -- --check` の出力を記録に書く |
| 18 | T-005 の記録とコミット | pm | — | 回17 が合格 | — | `docs/backlog.md` の M0 を完了に、`docs/decisions.md` を直してコミット。PO は `git push --dry-run` を回して結果を持っておく |
| 19 | M0 の状況のまとめ | pmo | — | 回18 | — | `docs/status.md` に、M0 の結果、ゲートの表（回していないもの：e2e、バランスの未測定）、`npm run e2e -- --check` の結果、`git push --dry-run` の結果、宿題 H-001、次は M1 の計画（pm） |

e2e が回せるセッションに変わったら：M0 には画面を変える回がないので、割り当て表は同じ。宿題 H-001 は、M0 の終わりのあとに「H-001 の基準画像（e2e → qa）」の回を足す（PO が PM に頼む）。

## M1 以降（荒い分け方。各マイルストーンの始めに PM が分けて完了条件を書く）

`docs/dev-plan.md` 4節に沿う。1タスクは1体が1回の起動で終えられる大きさにする。

| マイルストーン | 中身（ドパ歌で） | 分け方の見込み |
| --- | --- | --- |
| M1 エンジン | 企画書の規則を全部エンジンにする（`docs/api.md` 3節〜8節）。sim の2つの AI と `Dopa.sim.playRun`、`tools/sim.mjs` で I1〜I5 を測る（未測定を0にする）。Q3（歌手の数値の幅とランク）・Q4（審査の得点）の案 | dev-engine の 6〜8タスク：歌手の生成と名前の抽選 → 季節のスピン → 出場者の発表（組み分け・予算・おまかせ）→ 12月のトラブルと降板 → 曲順・本番・視聴率・審査 → 結果・続投・年をまたぐ育ちと引退・デビュー → 保存の形 → sim の AI と I1〜I5、調整3回まで。qa は通しプレイのテスト（`tests/flow/` を企画書から書き直す）と、抽選で作った歌手の名前が禁止語に当たらないテスト。見本のゲームのエンジンは M1 では残し、ドパ歌のエンジンは仮の名前空間（案：`Dopa.uta`）に作る。差し替えは M2 の最初の回（下の「片付けの計画」。PO が決める） |
| M2 画面の骨格 | 全画面と画面遷移（`title`・`season`・`casting`・`trouble`・`order`・`show`・`result`・`ending`）、見本と自己テスト。見本のゲームの画面（`play`・`result` の見本）を消す。最初のタスクは「差し替えの回」（`Dopa.engine` の差し替えと title・season を1回のコミットに） | dev-ui の 4〜5タスク（基準画像40枚くらいまでで切る。見本1つで4〜5枚なので、見本8つくらいずつ）：title と season → casting → trouble と order → show（視聴率のグラフ）→ result と ending。どれも e2e → qa。e2e が回せないセッションなら、基準画像を宿題にする |
| M3 統合と保存 | 最高記録の保存、Q2 の決定しだいで「続きから」、壊れた保存データ・保存しない URL の【動き】のテスト（`tests/e2e/`）、通しプレイ1万回 | dev-engine 1〜2、dev-ui 1〜2、e2e のテスト1 |
| M4 演出 | スロットの止まり方、本番の出来の演出、視聴率のグラフの動き、降板の知らせ、長押しの早送り、`prefers-reduced-motion`、効果音と振動、遊び方。演出の秒数を `config` に置き、I5 を本物の秒数で測る | dev-ui 3〜4、dev-engine 1（秒数の config と I5） |
| M5 調整・QA・リリース | 不変条件の最終の調整、企画書の表を実測値に書き直す（PO）、総合テスト、`dist/index.html` | dev-engine（調整）、qa、PO |

### M1・M2 の計画の材料：見本のゲームの片付けの計画（T-004 の dev-engine の報告から。回16 で PM が写した）

M1 の計画（PM）で、この表をタスクと完了条件に割り振る。正は M1・M2 の各タスクの完了条件で、ここは材料。

**大事な点：`Dopa.engine` は1つしかない。** M1 の途中でドパ歌のエンジンに差し替えると、見本の UI（`play`・`result`）が動かなくなり、M1 のあいだ画面のゲートが赤くなる。そこで次の形にする（案。`docs/decisions.md` の「M1 で決めること」。決めるのは PO）：

- **M1**：ドパ歌のエンジンを新しいファイルで、仮の名前空間（案：`Dopa.uta`）に作る。`Dopa.sim.playRun` もそれを使い、M1 のうちに I1〜I5 を測る（未測定を0にする）。見本のゲームのエンジン（`Dopa.engine`）と見本の UI は M1 のあいだ動き続ける（`docs/api.md` 2節）
- **差し替えの回（M2 の最初の画面タスク）**：dev-engine が `Dopa.engine` をドパ歌のエンジンにして見本のエンジンを消し、dev-ui が `app.js` を `title`・`season` に替える。**2つは1回のコミットにする**（dev-engine → dev-ui の順に起動し、e2e → qa で検証してから一緒にコミットする。途中の状態ではゲートが赤いので、途中の退避のコミットは「（途中）」と書く）。この回は持ち場が2つにまたがるので、変えるファイルの数（10個まで）と基準画像の数（40枚くらいまで）を見て、必要なら dev-engine の回と dev-ui の回を分けたうえで、コミットだけを1つにまとめる

| 場所 | ファイル | M1 で | 差し替えの回（M2 の最初）で | M2 のあとのタスクで |
| --- | --- | --- | --- | --- |
| `src/engine/` | `config.js` | ドパ歌の節を詰める（「仮（M1 で決める）」の値） | 見本の `abilities`・`abilityKeys`・`player`・`reel`・`game`・`modes` を消す。`modes` はドパ歌の modes（`normal` だけ）に置き換える。`ranks` は Q3 で歌手に G〜S を使うなら残し、使わないなら消す（`docs/api.md` 7節の歌手の `ranks` と名前が衝突しないように。qa の回15 の指摘） | — |
| | `engine.js` | 見本のまま。ドパ歌の規則は新しいファイル（案：`singers.js`・`season.js`・`casting.js`・`trouble.js`・`show.js`・`producer.js`・`uta.js`〔入口4つ〕）に作る | `engine.js` をドパ歌の入口に書き直す（または `uta.js` に置き換える）。`order.json` も直す | — |
| | `slot.js` | 確率の表から1つ引く汎用の関数を足す | 見本の `tierProbabilities`・`hugeMultiplier` を消す | — |
| | `save.js` | `toBest`・`mergeBest` を足す | `serialize`・`parse` の形を `records` から `{ best, run }` に変える（見本の UI の `storage.js` が古い形を使うので、置き換えはこの回） | `toRun`・`resume` は M3 |
| | `sim.js` | `playRun`・`many`・`stats`（ドパ歌の形）を足す。`many` の引数に `policy` が増えて見本と形が重なるので、M1 のあいだは別名か引数で分ける | 見本の `playOne` と古い `stats` を消す | — |
| | `rng.js`・`util.js` | 残す | 残す（`util.rankOf` は `config.ranks` と同じ扱い） | — |
| `tests/engine/` | `config.test.js` | ドパ歌の節のテストを足す | 見本の節のテストを消す（最後の「見本のゲームの値は残っている」も） | — |
| | `engine.test.js` | 規則ごとに新しいテストファイルを足す | 消すか、ドパ歌の入口のテストに書き直す | — |
| | `rng.test.js` | 残す | 残す | — |
| | `sim-invariants.test.mjs` | 最後のテストは本物のエンジンで「未測定5・終了コード3」を見ている。**`Dopa.sim.playRun` を足す M1 のタスクと同じタスクで書き直す**（別のタスクにすると落ちる） | — | — |
| `src/ui/`（dev-ui） | `app.js` | — | `title`・`season` に作り替える。見本の `play`・`result` の画面を消す | `result` は M2 の result のタスクで作り直す |
| | `selftest-screens.js` | — | `play`・`result` の項目を消す | 画面ごとの項目を M2 の各タスクで足す |
| | `storage.js` | — | `best`・`run` の形にする | `run` は M3 |
| | `testapi.js`・`selftest.js` | 残す（シリーズ共通） | 残す | — |
| `tests/flow/`（qa） | `play.test.js` | — | ドパ歌の通しプレイ（`actions` から選んで `ending` まで）に書き直す | — |
| | `spec.test.js` | 企画書の節ごとにドパ歌の版を書く | 見本の部分を消す | — |
| | `selftest-power.test.js` | 残す | 残す | — |
| `tests/e2e/` の基準画像（e2e） | いま27枚（`play` 系15枚、`result` 系12枚。`title` はない＝宿題 H-001） | — | `play` 系15枚を消す（`support.mjs` の `SHORT_SCREENS` から `play` を外し `season` を入れる）。`targets.json` は `npm run e2e:targets` で作り直す | `result` 系12枚は M2 の result のタスクで消し、ドパ歌の `result`（見本：なし・`warned`・`fired`・`retire`）の画像を作る |
| `tools/check-words.mjs`（qa） | allowed の見本のゲームの言葉 | — | 差し替えの回のあとで消す | — |

M1 の計画で一緒に拾うもの：宿題 H-003 の (3)（不変条件の目標の数値を config に出すか、数値まで照らすテスト。sim のタスクで）、`docs/decisions.md` の「M1 で決めること」（T-004 で dev-engine が挙げたあいまいな点を含む）。

## 宿題

| # | 中身 | 足した日 | 状態 |
| --- | --- | --- | --- |
| H-001 | 名前が写る画面（title）の e2e の基準画像（tools/init-game.mjs が 4枚消した）。次の node tools/gate.mjs で e2e が書き足すので、テストエージェントと qa が見て判定してからコミットする。このセッションでは e2e が回せないので、回せるセッションへ残す（M2 で title を作り直すなら、そのタスクの基準画像に含める） | 2026-12-12 | 未着手 |
| H-002 | 企画書の不変条件を I1〜I5 にしたので、`tools/sim.mjs` の不変条件の節（いまは見本のゲームの I1〜I3）を書き直す（dev-engine）。それまで `tests/static/guards.test.js` の「不変条件の表は…tools/sim.mjs と番号がそろい」が不合格になる。テストは緩めない。→ M0 の T-006（sim.mjs）と T-007（gate.mjs の未測定の扱い）で片付ける | 済み（T-006・T-007） |
| H-003 | T-006 の残り（M1 の始めに拾う）：(1) `docs/api.md` 9.5節に、sim は通常モード（'normal'）で測ること、最後の行の前に「未測定の理由:」「不合格の理由:」の行を出すことを足す（pm）→ **済み**（回16 で pm が 9.5節に足した。T-004 のコミット）。(2) `tools/sim.mjs` の冒頭コメントのファイル名 `sim-invariants.test.js` を `.mjs` に直す（dev-engine）→ **済み**（T-004 で dev-engine が直し、回15 の qa が確かめた）。(3) 不変条件の目標の数値が sim.mjs に直書きで、企画書との一致は目標の言葉しか見ていない。config に出すか、数値まで照らすテストを足す（dev-engine）→ 残り。M1 の sim のタスク（`Dopa.sim.playRun` と I1〜I5）で拾う | 2026-12-12 | (1)(2) 済み、(3) 未着手 |
| H-004 | T-003 の残り（qa の軽い指摘。M2 で画面の文言が入るときに見直す）：(1) 画面に出さない語が「大腸がん」「肝臓がん」「子宮がん」「覚せい剤」「躁うつ病」などに当たらない。(2) `バンドリ`・`アイマス` は日常語を外すため後ろにカタカナが続く言い方（例「アイマスライブ」）を取りこぼす（PO の判断で今の割り切りのまま）。(3) `日テレ` が「朝日テレビ」に当たる（qa） | 2026-12-12 | 未着手 |
