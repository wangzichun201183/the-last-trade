'use strict';
// Reproduce the examples in the talk with the same module the website uses.
const assert = require('node:assert/strict');
const rules = require('../trade-model.js');

function trial(price, enforcement, rounds, interception = 0.85) {
  let state = rules.initialState();
  for (let i = 0; i < rounds; i++) {
    state = rules.marketWave(state, price, enforcement, i, {interception}).state;
  }
  return state.population;
}

// An offer of 100 sets the reward at 300. Only completed deliveries earn it.
assert.equal(rules.hunterReward(100), 300);
assert.deepEqual([100, 200, 300].map(balance =>
  rules.recruitCount(balance, 40, {price: 100})), [0, 0, 1]);
assert.equal(rules.recruitCount(1500, 40, {price: 500}), 3);
assert.deepEqual([[100, 0], [500, 0], [500, 500]].map(([p, e]) =>
  trial(p, e, 6)), [34, 19, 37]);

// These ceilings are hypothetical. Only this one parameter changes.
assert.deepEqual([0.85, 0.95, 1].map(cap => trial(500, 500, 120, cap)), [0, 33, 40]);
assert.ok(trial(500, 500, 114) > 0);
assert.equal(trial(500, 500, 115), 0);

// Save after round 25 deposits, before the next catch. Keep existing orders.
let before = rules.initialState();
for (let i = 0; i < 24; i++) before = rules.marketWave(before, 500, 500, i).state;
const saved = rules.fundMarket(before, 500).fundedState;
assert.deepEqual([saved.population, saved.marketBalance], [30, 1500]);
const trend = rules.demandTrend();
const at64 = trend.rounds.indexOf(64);
assert.deepEqual([trend.keep[at64], trend.stop[at64]], [18, 36]);
for (let n = 0; n <= 40; n++) {
  for (const souvenir of [false, true]) {
    const result = rules.giftTrial(n, souvenir);
    assert.equal(result.remaining, n - result.captured + result.born);
    assert.equal(result.captured, Number(souvenir && n > 0));
    assert.equal(result.rounds, 12);
  }
}
console.log('PASS: market, six-round comparisons, enforcement ceilings, stopping point and 82 gift trials.');
