const assert = require("node:assert/strict");
const path = require("node:path");
const fixtures = require("./expert_strategy_fixtures.json");

global.window = global;
const memory = new Map();
global.localStorage = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, value),
  removeItem: (key) => memory.delete(key),
};

require(path.resolve(__dirname, "../frontend/assets/generated/computer-strategy-policy.js"));
require("../frontend/game-decks.js");
require("../frontend/game-rules.js");
require("../frontend/strategy-matrix.js");
require(path.resolve(__dirname, "../frontend/computer_strategy.js"));

assert.equal(global.ComputerStrategy.available, true);
assert.equal(global.ComputerStrategy.roundPayoff(1, 5), 1);
assert.equal(global.ComputerStrategy.roundPayoff(5, 1), -1);

const { advancedMatchWinner } = global.ComputerStrategy;
assert.equal(advancedMatchWinner(0, 2, 2, 1), -1);
assert.equal(advancedMatchWinner(1, 0, 3, -3), 1);
assert.equal(advancedMatchWinner(1, 1, 3, 2), null);
assert.equal(advancedMatchWinner(1, 1, 4, 2), 1);
assert.equal(advancedMatchWinner(1, 1, 4, 0), 0);

const chosen = global.ComputerStrategy.chooseNumberCard(
  {
    cpuRemaining: [1, 3, 5],
    playerRemaining: [2, 4, 5],
    scoreDiff: -1,
    roundIndex: 2,
    difficulty: "expert",
    mode: "basic",
  },
  () => 0.5,
);
assert.ok([1, 3, 5].includes(chosen));

const resolved = global.ComputerStrategy.resolveFunctionActions(
  [1, 2, 3, 4, 5],
  [5, 4, 3, 2, 1],
  { card: "K", position: 1 },
  { card: "Q", position: 1 },
);
assert.deepEqual(resolved.cpuBoard, [4, 2, 3, 4, 5]);
assert.deepEqual(resolved.playerBoard, [1, 5, 3, 2, 1]);

global.ComputerStrategy.recordNumberSequence("basic", [1, 2, 3, 4, 5]);
assert.equal(global.ComputerStrategy.getObservationSummary().basic, 1);
global.ComputerStrategy.clearObservations();
assert.equal(global.ComputerStrategy.getObservationSummary().basic, 0);

const strategy = global.ComputerStrategy;
// Without evidence the expert plays the unexploitable uniform mix.
const opening = strategy.expertNumberDistribution({
  cpuRemaining: [1, 2, 3, 4, 5], playerRemaining: [1, 2, 3, 4, 5], mode: "basic",
});
assert.equal(opening.length, 5);
opening.forEach(({ probability }) => assert.ok(Math.abs(probability - 0.2) < 1e-12));

for (let game = 0; game < 20; game += 1) strategy.recordNumberSequence("basic", [1, 2, 3, 4, 5]);
const endgame = {
  cpuRemaining: [1, 3, 5], playerRemaining: [3, 4, 5],
  scoreDiff: 0, roundIndex: 2, difficulty: "expert", mode: "basic",
};
for (const roll of [0, 0.1, 0.5, 0.999999]) {
  assert.equal(strategy.chooseNumberCard(endgame, () => roll), 3);
}
// A broken habit withdraws trust within the same game.
const surprised = strategy.expertNumberDistribution({
  cpuRemaining: [1, 4, 5], playerRemaining: [1, 3, 4], scoreDiff: -2, roundIndex: 2,
  cpuBoard: [2, 3], playerBoard: [2, 5], mode: "basic",
});
surprised.forEach(({ probability }) => assert.ok(Math.abs(probability - 1 / 3) < 1e-12));
strategy.clearObservations();
const forcedWin = {
  cpuBoard: [1, 2, 3, 4, 5], playerBoard: [1, 4, 2, 5, 3],
  cpuCards: ["J", "K", "JK"], playerCards: ["J"],
  cpuMajorScore: 1, difficulty: "expert",
};
for (const roll of [0, 0.1, 0.5, 0.999999]) {
  assert.deepEqual(strategy.chooseFunctionAction(forcedWin, () => roll), { card: "K", position: 4 });
}

// Both runtimes verify the same fixtures without spawning another runtime.
// Regenerate them with: python tests/generate_expert_fixtures.py
for (const { player, cpu } of fixtures.numberHistory) {
  strategy.recordNumberSequence("basic", player, cpu);
  strategy.recordNumberSequence("advanced", player, cpu);
}
for (const { card, position, context } of fixtures.functionHistory) {
  strategy.recordFunctionAction("advanced", card, position, context);
}
const keyed = (entries) => Object.fromEntries(entries.map(({ action, probability }) =>
  [typeof action === "object" ? `${action.card}:${action.position}` : action, probability]));
const assertSameDistribution = (entries, expected, label) => {
  assert.ok(Math.abs(entries.reduce((sum, entry) => sum + entry.probability, 0) - 1) < 1e-9, label);
  const actual = keyed(entries);
  for (const key of new Set([...Object.keys(actual), ...Object.keys(expected)])) {
    assert.ok(Math.abs((actual[key] ?? 0) - (expected[key] ?? 0)) < 1e-9, `${label} ${key}`);
  }
};
fixtures.numbers.forEach(({ state, distribution }, index) => {
  assertSameDistribution(strategy.expertNumberDistribution(state), distribution, `number ${index}`);
});
fixtures.advancedNumbers.forEach(({ state, distribution }, index) => {
  const beforeState = JSON.stringify(state);
  const beforeMemory = JSON.stringify([...memory]);
  assertSameDistribution(strategy.expertNumberDistribution(state), distribution, `advanced number ${index}`);
  assert.equal(JSON.stringify(state), beforeState);
  assert.equal(JSON.stringify([...memory]), beforeMemory);
});
fixtures.functions.forEach(({ state, distribution }, index) => {
  assertSameDistribution(strategy.expertFunctionDistribution(state), keyed(distribution), `function ${index}`);
});
// Every expert card is legal and an opening stays cheap enough for the UI thread.
const openingState = {
  cpuRemaining: [1, 2, 3, 4, 5], playerRemaining: [1, 2, 3, 4, 5], roundIndex: 0,
  cpuBoard: [], playerBoard: [], cpuCards: ["J", "Q", "K", "JK"], playerCards: ["J", "Q", "K", "JK"],
  difficulty: "expert", mode: "advanced",
};
let seed = 0.123;
const pseudoRandom = () => { seed = (seed * 9301 + 0.2113) % 1; return seed; };
const startedAt = performance.now();
for (let i = 0; i < 20; i += 1) {
  assert.ok(openingState.cpuRemaining.includes(strategy.chooseNumberCard(openingState, pseudoRandom)));
}
assert.ok((performance.now() - startedAt) / 20 < 250, "advanced opening decision is too slow");
strategy.clearObservations();

const tacticalContext = {
  cpuBoard: [3, 5, 4, 2, 1], playerBoard: [1, 2, 3, 4, 5],
  cpuCards: ["J", "Q", "K", "JK"], playerCards: ["J", "Q", "K", "JK"],
};
for (let i = 0; i < 100; i += 1) strategy.recordFunctionAction("advanced", "JK", 1, tacticalContext);
assert.ok(strategy.getOpponentCounterWeight() > 0.6);
// Reload persisted evidence and ensure a legacy store can still be read.
const runtimePath = path.resolve(__dirname, "../frontend/computer_strategy.js");
delete require.cache[runtimePath];
require(runtimePath);
assert.ok(global.ComputerStrategy.getOpponentCounterWeight() > 0.6);
global.ComputerStrategy.clearObservations();
const legacy = {
  schemaVersion: global.COMPUTER_STRATEGY_POLICY.schemaVersion,
  modes: { advanced: { completedSequences: 7, numberCounts: [] } },
};
memory.set(`one2five.strategy.v${legacy.schemaVersion}`, JSON.stringify(legacy));
delete require.cache[runtimePath];
require(runtimePath);
assert.equal(global.ComputerStrategy.getObservationSummary().advanced, 7);
assert.equal(global.ComputerStrategy.getOpponentCounterWeight(), 0.35);
// A store saved before the expert model existed keeps working and learning.
global.ComputerStrategy.recordNumberSequence("advanced", [1, 2, 3, 4, 5], [5, 4, 3, 2, 1]);
assert.equal(global.ComputerStrategy.getObservationSummary().advanced, 8);
// The learned model survives a reload.
const fullHands = { cpuRemaining: [1, 2, 3, 4, 5], playerRemaining: [1, 2, 3, 4, 5], mode: "basic" };
for (let game = 0; game < 20; game += 1) {
  global.ComputerStrategy.recordNumberSequence("basic", [1, 2, 3, 4, 5], [2, 3, 4, 5, 1]);
}
const learned = JSON.stringify(global.ComputerStrategy.expertNumberDistribution(fullHands));
assert.notEqual(JSON.parse(learned).length, 5);
delete require.cache[runtimePath];
require(runtimePath);
assert.equal(JSON.stringify(global.ComputerStrategy.expertNumberDistribution(fullHands)), learned);
global.ComputerStrategy.clearObservations();

// The campaign's replayed rounds train Rouge without changing the advanced-mode store.
const campaignStrategy = global.ComputerStrategy;
const campaignRound = {
  context: tacticalContext,
  playerAction: { card: "JK", position: 1 },
};
const campaignOpening = { ...openingState, useCampaignHistory: true };
const coldCampaign = keyed(campaignStrategy.expertNumberDistribution(campaignOpening));
const regularAdvanced = keyed(campaignStrategy.expertNumberDistribution(openingState));
assert.equal(campaignStrategy.getCampaignCounterWeight(), 0);
const rounds = Array.from({ length: 12 }, () => campaignRound);
campaignStrategy.loadCampaignHistory(rounds);
const personalOpening = keyed(campaignStrategy.expertNumberDistribution(campaignOpening));
assert.notDeepEqual(personalOpening, coldCampaign);
assert.ok(campaignStrategy.getCampaignCounterWeight() > 0);
assert.deepEqual(keyed(campaignStrategy.expertNumberDistribution(openingState)), regularAdvanced);
assert.equal(campaignStrategy.getObservationSummary().advanced, 0);
campaignStrategy.loadCampaignHistory(rounds);
assert.deepEqual(keyed(campaignStrategy.expertNumberDistribution(campaignOpening)), personalOpening);
campaignStrategy.loadCampaignHistory([]);
assert.deepEqual(keyed(campaignStrategy.expertNumberDistribution(campaignOpening)), coldCampaign);

console.log("computer strategy runtime checks passed");
