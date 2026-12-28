'use strict';
// 抽選（docs/api.md 13節。T-806）で決まるものを、テストのために決め打ちにする道具

const plain = (v) => JSON.parse(JSON.stringify(v));

// 企画・司会（と、渡せばスポンサー・演出・特別ゲスト）だけを決めた写し。渡さないものは「決まっていない」（null）にして、効き目が混ざらないようにする
const withChoices = (s, theme, host, { sponsor = null, stage = null, guest = null } = {}) => Object.assign(plain(s), { choices: { theme, sponsor, host, stage }, guest });

// 抽選が5つとも済んで、年の進行に戻ったところ（10月10日）で止める条件
const drawn = (s) => s.phase === 'year' && s.day > 0;

module.exports = { withChoices, drawn };
