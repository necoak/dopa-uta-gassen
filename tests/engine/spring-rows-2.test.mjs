// 春の候補（T-716 の完了条件1）の seed の組 2。中身は tests/helpers/spring-rows.js
import test from 'node:test';
import { createRequire } from 'node:module';

const { registerSpringRows } = createRequire(import.meta.url)('../helpers/spring-rows.js');

registerSpringRows(test, 1, 6);
