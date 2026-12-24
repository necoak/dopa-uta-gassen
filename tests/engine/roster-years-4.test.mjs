// 年の始めの顔ぶれ（T-602 の (2)）の seed 751〜1000。中身は tests/helpers/roster-years.js、分け方の確かめは roster-t602.test.mjs
import test from 'node:test';
import { createRequire } from 'node:module';

const { registerRosterYears } = createRequire(import.meta.url)('../helpers/roster-years.js');

registerRosterYears(test, 3);
