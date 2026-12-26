// 毎年ちがう企画会議（T-721 の完了条件1・3）の seed の組 2。中身は tests/helpers/plan-years.js、分け方の確かめは plan-t721.test.mjs
import test from 'node:test';
import { createRequire } from 'node:module';

const { registerPlanYears } = createRequire(import.meta.url)('../helpers/plan-years.js');

registerPlanYears(test, 1);
