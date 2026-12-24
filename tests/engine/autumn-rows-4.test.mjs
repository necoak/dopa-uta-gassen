// 秋の候補（T-717 の完了条件1〜3）の seed の組 4。中身は tests/helpers/autumn-rows.js
import test from 'node:test';
import { createRequire } from 'node:module';

const { registerAutumnRows } = createRequire(import.meta.url)('../helpers/autumn-rows.js');

registerAutumnRows(test, 3, 6);
