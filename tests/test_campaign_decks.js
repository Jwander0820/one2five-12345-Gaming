const assert = require("node:assert/strict");

global.window = global;
const saved = new Map();
global.localStorage = {
  get length() { return saved.size; },
  key: (i) => [...saved.keys()][i],
  getItem: (key) => saved.get(key) ?? null,
  setItem: (key, value) => saved.set(key, value),
};
for (const script of ["game-decks", "game-rules", "assets/generated/computer-strategy-policy",
  "strategy-matrix", "computer_strategy", "hand-strategy", "dealer-strategy", "challenge-history"]) {
  require(`../frontend/${script}.js`);
}

const config = {
  cpu: { functions: ["J", "J", "J", "J"] },
  player: { numbers: [1, 1, 3, 4, 6], functions: ["JK", "JK", "K", "K"] },
};
const match = GameRules.createMatch(config);
config.cpu.functions[0] = "Q";
assert.equal(match.deal.cpu.functions[0], "J");
assert.throws(() => GameRules.createMatch({ cpu: { functions: ["J"] } }), RangeError);
assert.throws(() => GameRules.createMatch({ player: { numbers: [1, 2, 3, 4, -5] } }), RangeError);
const opponent = DealerStrategy.create({ id: "fixture" }, match.deal, ChallengeHistory);
assert.throws(() => DealerStrategy.create({ algorithm: "standard" }, match.deal, ChallengeHistory), RangeError);
assert.equal(opponent, HandStrategy);
DealerStrategy.register("first-available", () => ({
  chooseNumberCard: (context) => context.cpuRemaining[0],
  chooseFunctionAction: (context) => ({ card: context.cpuCards[0], position: 1 }),
}));
const custom = DealerStrategy.create({ algorithm: "first-available" }, match.deal, ChallengeHistory);
assert.equal(custom.chooseNumberCard({ cpuRemaining: [3, 1] }), 3);
assert.deepEqual(custom.chooseFunctionAction(match), { card: "J", position: 1 });
assert.throws(() => DealerStrategy.register("hand", () => custom), TypeError);
const standard = GameRules.createMatch();
assert.deepEqual(standard.cpuCards, ["J", "Q", "K", "JK"]);
assert.equal(GameDecks.isStandard(GameDecks.create({ player: { functions: ["K", "J", "JK", "Q"] } })), true);
assert.equal(GameDecks.isStandard(GameDecks.create({ cpu: { functions: [...standard.cpuCards, "J"] } })), false);

// 四個大局平手，每張牌都要能獨立消耗，包括最後一張 J 和第二張 JK。
const ties = GameRules.createMatch({ cpu: { functions: ["J", "J", "J", "J"] }, player: { functions: ["JK", "JK", "K", "K"] } });
const tiedBoard = { cpuBoard: [1, 2, 3, 4, 5], playerBoard: [1, 2, 3, 4, 5] };
for (let major = 1; major <= 4; major++) {
  ties.majorRound = major;
  const player = ties.playerCards[0];
  const result = GameRules.finishMajorRound(ties, tiedBoard, "J", player);
  assert.equal(result.winner, major === 4 ? 0 : null);
  assert.deepEqual(ties.cpuCards, Array(4 - major).fill("J"));
  assert.throws(() => GameRules.finishMajorRound(ties, tiedBoard, "J", player), RangeError);
}

const round = GameRules.createNumberRound(match.deal);
for (const value of match.deal.player.numbers) {
  round.pendingNumber = opponent.chooseNumberCard(round, () => 0);
  assert.ok(round.cpuRemaining.includes(round.pendingNumber));
  assert.ok(GameRules.playNumber(round, value));
}
assert.deepEqual(round.playerBoard, [1, 1, 3, 4, 6]);
const context = { cpuBoard: round.cpuBoard, playerBoard: round.playerBoard,
  cpuCards: match.cpuCards, playerCards: match.playerCards, cpuMajorScore: 0, playerMajorScore: 0, minorLead: 0 };
const cpuAction = opponent.chooseFunctionAction(context, () => 0);
const playerAction = { card: "JK", position: 3 };
assert.equal(cpuAction.card, "J");
assert.ok(cpuAction.position >= 1 && cpuAction.position <= 5);
const board = GameRules.resolveDisplayBoard(round, cpuAction, playerAction);
GameRules.finishMajorRound(match, board, cpuAction.card, playerAction.card);
assert.deepEqual(match.playerCards, ["JK", "K", "K"]);
assert.deepEqual(GameRules.createNumberRound(match.deal).playerRemaining, [1, 1, 3, 4, 6]);

const record = { id: "variant", recordedAt: 1, stageId: "fixture", deal: match.deal, context, cpuAction, playerAction };
ChallengeHistory.saveRound(record);
assert.deepEqual(ChallengeHistory.listRounds(), [ChallengeHistory.normalize(record)]);
ChallengeHistory.saveRound({ ...record, id: "invalid", context: { ...context, cpuCards: ["Q"] } });
const legacy = { id: "legacy", recordedAt: 2, stageId: "fixture", cpuAction, playerAction,
  context: { ...context, ...tiedBoard, cpuCards: standard.cpuCards, playerCards: standard.playerCards } };
ChallengeHistory.saveRound(legacy);
assert.deepEqual(ChallengeHistory.listRounds(), [record, legacy].map(ChallengeHistory.normalize));
assert.deepEqual(ChallengeHistory.listRounds()[1].cpuActions, [cpuAction]);

// 只讓符合關卡範圍與標準牌組的牌譜進入原學習器，讀取時不依賴當前關卡的配牌。
const replayed = [];
const learned = [];
const original = window.ComputerStrategy;
// 在新載入的選擇器上觀察公開的學習呼叫。
window.ComputerStrategy = { ...original, loadCampaignHistory: (rows) => replayed.push(...rows),
  learnCampaignRound: (row) => learned.push(row) };
delete require.cache[require.resolve("../frontend/dealer-strategy.js")];
require("../frontend/dealer-strategy.js");
const reader = DealerStrategy.create({ aiProfile: "mind_reader", historyStages: ["fixture"] }, standard.deal, ChallengeHistory);
assert.deepEqual(replayed, [ChallengeHistory.normalize(legacy)]);
for (const item of [record, legacy, { ...legacy, stageId: "other" }]) reader.observe(item);
assert.deepEqual(learned, [legacy]);
console.log("campaign deck and opponent checks passed");
