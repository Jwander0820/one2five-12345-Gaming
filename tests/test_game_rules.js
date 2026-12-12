const assert = require("node:assert/strict");

global.window = global;
require("../frontend/game-decks.js");
require("../frontend/game-rules.js");
const rules = window.GameRules;

// 蓋牌前、重複出牌與第五路之後都不能消耗手牌。
const round = rules.createNumberRound();
assert.equal(rules.playNumber(round, 1), null);
const cpuOrder = [5, 4, 3, 2, 1];
for (const [index, cpu] of cpuOrder.entries()) {
  round.pendingNumber = cpu;
  if (index > 0) {
    const before = structuredClone(round);
    assert.equal(rules.playNumber(round, index), null);
    assert.deepEqual(round, before);
  }
  assert.equal(rules.playNumber(round, index + 1).index, index);
  assert.equal(round.pendingNumber, null);
}
assert.equal(rules.playNumber(round, 1), null);
assert.deepEqual(round.cpuBoard, cpuOrder);
assert.deepEqual(round.playerRemaining, []);
assert.deepEqual(round.cpuRemaining, []);
assert.equal(round.scoreDiff, 0);
assert.deepEqual(rules.countBoardResult([5, 4], [1, 2]), { playerWins: 2, cpuWins: 0, draws: 0 });

// 策略只能看決策當下的牌，下一手或結算後的庫存不可回寫舊快照。
const observedMatch = rules.createMatch();
const observedRound = rules.createNumberRound();
observedRound.pendingNumber = 5;
const opening = rules.strategyContext(observedMatch, observedRound);
assert.equal("pendingNumber" in opening, false);
rules.playNumber(observedRound, 1);
assert.deepEqual(opening.cpuBoard, []);
assert.deepEqual(opening.playerRemaining, [1, 2, 3, 4, 5]);
const nextTurn = rules.strategyContext(observedMatch, observedRound);
assert.equal(nextTurn.roundIndex, 1);
assert.equal(nextTurn.scoreDiff, -1);
assert.deepEqual(nextTurn.cpuRemaining, [1, 2, 3, 4]);
const decision = rules.strategyContext(observedMatch, round);
assert.equal("playerRemaining" in decision, false);
assert.equal("roundIndex" in decision, false);
decision.cpuCards.pop();
assert.deepEqual(observedMatch.cpuCards, ["J", "Q", "K", "JK"]);

// J 從第一路交換到第五路，接著 K 把那張玩家牌換到電腦一側。
const playerJ = { card: "J", position: 1 };
const cpuK = { card: "K", position: 5 };
const original = structuredClone(round);
const preview = rules.resolveDisplayBoard(round, {}, playerJ);
assert.deepEqual(preview.playerBoard.map(rules.cardValue), [5, 2, 3, 4, 1]);
const final = rules.resolveDisplayBoard(round, cpuK, playerJ);
assert.deepEqual(final.cpuBoard[4], { value: 1, source: "player", effects: ["J", "K"] });
assert.deepEqual(final.events, [{ side: "player", ...playerJ }, { side: "cpu", ...cpuK }]);
assert.deepEqual(round, original);
assert.deepEqual(preview.playerBoard[4].effects, ["J"]);

// 所有合法功能卡與落點組合在策略推算及畫面上都得到相同盤面。
const actions = rules.functionCards.flatMap((card) =>
  [1, 2, 3, 4, 5].map((position) => ({ card, position })));
for (const cpu of actions) {
  for (const player of actions) {
    const display = rules.resolveDisplayBoard(round, cpu, player);
    const raw = rules.resolveFunctionActions(round.cpuBoard, round.playerBoard, cpu, player);
    assert.deepEqual(display.cpuBoard.map(rules.cardValue), raw.cpuBoard);
    assert.deepEqual(display.playerBoard.map(rules.cardValue), raw.playerBoard);
  }
}
const joker = { card: "JK", position: 1 };
const doubleJoker = rules.resolveDisplayBoard(round, joker, joker);
assert.deepEqual(doubleJoker.events.map(({ side }) => side), ["player", "cpu"]);
assert.deepEqual(doubleJoker.playerBoard[0], { value: 1, source: "player", effects: ["JK", "JK"] });

// 大局平手消耗雙方功能卡，第三局仍同分時續打第四局，再依小分決勝。
const match = rules.createMatch();
const tied = { cpuBoard: [1, 2, 3, 4, 5], playerBoard: [1, 2, 3, 4, 5] };
const cpuWin = { cpuBoard: [3, 4, 1, 2, 5], playerBoard: [1, 2, 5, 4, 3] }; // 4:1
const playerWin = { cpuBoard: [1, 2, 3, 4, 5], playerBoard: [3, 2, 4, 1, 5] }; // 1:2
for (const [index, board] of [cpuWin, playerWin, tied, tied].entries()) {
  match.majorRound = index + 1;
  const card = rules.functionCards[index];
  const result = rules.finishMajorRound(match, board, card, card);
  assert.equal(result.winner, index === 3 ? 1 : null);
  assert.equal(match.cpuCards.includes(card), false);
  assert.equal(match.playerCards.includes(card), false);
  const settled = structuredClone(match);
  assert.throws(() => rules.finishMajorRound(match, board, card, card), RangeError);
  assert.deepEqual(match, settled);
}
assert.deepEqual(match.majorScore, { cpu: 1, player: 1, draw: 2 });
console.log("game rules checks passed");
