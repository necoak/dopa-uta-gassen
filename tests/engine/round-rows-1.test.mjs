// 出演交渉の候補 R1〜R5（docs/api.md 12.12。T-734 の完了条件4）の seed の組 1。中身は tests/helpers/rounds.js
import test from 'node:test';
import { createRequire } from 'node:module';

const { registerRoundRows } = createRequire(import.meta.url)('../helpers/rounds.js');

registerRoundRows(test, 0);
