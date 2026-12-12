const assert = require("node:assert/strict");
global.window = global;
for (const script of ["game-assets", "game-decks", "game-rules", "challenge-dealers", "hand-strategy",
  "dealer-strategy", "awakened-strategy", "challenge-history"]) require("../frontend/" + script + ".js");

const rules = GameRules;
const stages = ChallengeDealers.list.map(ChallengeDealers.awaken);
const [tiko, vesper, morga, rouge, jesta] = stages;
const newMatch = (dealer) => rules.createMatch(dealer.deck, dealer.functionPlay);
const opponent = (dealer, records = []) => DealerStrategy.create(dealer, newMatch(dealer).deal, { listRounds: () => records });
const action = (card, position = 1, effect = "activate") => ({ card, position, effect });
const start = { cpuBoard: [1, 2, 3, 4, 5], playerBoard: [2, 4, 5, 3, 1] };
const contextFor = (dealer) => ({
  ...start, cpuMajorScore: 0, playerMajorScore: 0, minorLead: 0, majorRound: 1,
  playerCards: [...rules.functionCards], cpuCards: newMatch(dealer).cpuCards,
});
const resolve = (actions, player = {}) => rules.resolveFunctionActions(start.cpuBoard, start.playerBoard, actions, player);
const jk = action("JK");
const discard = action("JK", 1, "discard");
const pK = action("K", 3);

for (const [i, dealer] of [tiko, vesper, morga, rouge].entries()) {
  const context = contextFor(dealer);
  assert.deepEqual(context.cpuCards, Array(4).fill(rules.functionCards[i]));
  const choice = rules.asActions(opponent(dealer).chooseFunctionAction(context, () => 0));
  assert(rules.validActions(choice, context.cpuCards, dealer.functionPlay));
}
assert(ChallengeDealers.list.every((dealer) => GameDecks.isStandard(newMatch(dealer).deal)));
assert.deepEqual(resolve([action("J", 3), action("Q", 3)]).cpuBoard, [1, 3, 4, 2, 5]);
assert.deepEqual(resolve([action("Q", 3), action("J", 3)]).cpuBoard, [1, 4, 2, 3, 5]);
assert.deepEqual(resolve([action("J"), action("Q", 5)]), start);
assert.deepEqual(resolve([pK, pK]), start);
assert.deepEqual(resolve([jk, jk]), start);
assert.deepEqual(resolve([jk, pK]), { cpuBoard: [2, 4, 3, 3, 1], playerBoard: [1, 2, 5, 4, 5] });
const mixed = rules.resolveDisplayBoard(start, [jk, action("J")], pK);
assert.deepEqual(mixed.events.map((e) => [e.side, e.card, e.order]), [
  ["cpu", "J", 2], ["player", "K", undefined], ["cpu", "JK", 1],
]);
assert.deepEqual(mixed.steps[0].cpuBoard.map(rules.cardValue), [5, 2, 3, 4, 1]);
assert.deepEqual(mixed.steps[0].cpuBoard[0].effects, ["J"]);
assert.deepEqual(mixed.steps[1].cpuBoard.map(rules.cardValue), [5, 2, 5, 4, 1]);
assert.deepEqual(mixed.steps[2].cpuBoard, mixed.cpuBoard);
assert.deepEqual(mixed.steps[2].playerBoard, mixed.playerBoard);

// 20 × 20 × 20 個落點與順序，涵蓋十種牌對，獨立核對順位及每一步中間盤面。
const moves = rules.functionCards.flatMap((card) => [1, 2, 3, 4, 5].map((i) => action(card, i)));
const ranks = { J: 0, Q: 0, K: 1, JK: 2 };
const combos = new Set();
for (const first of moves) {
  for (const second of moves) {
    combos.add([first.card, second.card].sort().join("+"));
    for (const player of moves) {
      const display = rules.resolveDisplayBoard(start, [first, second], player);
      const raw = resolve([first, second], player);
      const order = [player, first, second].map((move, index) => ({ ...move, side: index === 0 ? 0 : 1 }))
        .sort((a, b) => ranks[a.card] - ranks[b.card]);
      const boards = [[...start.playerBoard], [...start.cpuBoard]];
      for (const [i, step] of display.steps.entries()) {
        const { card, position, side } = order[i];
        const lane = position - 1;
        const row = boards[side];
        if (card === "JK") boards.reverse();
        else if (card === "K") [boards[0][lane], boards[1][lane]] = [boards[1][lane], boards[0][lane]];
        else {
          const other = (lane + (card === "J" ? 4 : 1)) % 5;
          [row[lane], row[other]] = [row[other], row[lane]];
        }
        assert.equal(step.event.card, card);
        assert.equal(step.event.side, side === 0 ? "player" : "cpu");
        assert.deepEqual(step.playerBoard.map(rules.cardValue), boards[0]);
        assert.deepEqual(step.cpuBoard.map(rules.cardValue), boards[1]);
      }
      assert.equal(display.steps.length, 3);
      assert.deepEqual(raw, { playerBoard: boards[0], cpuBoard: boards[1] });
    }
  }
}
assert.equal(combos.size, 10);

// 直接枚舉每張實體牌的五個落點，核對合併相同回覆後的平均勝路差。
const defender = opponent(vesper);
for (const playerCards of [["JK", "JK"], ["J", "J"], ["J", "J", "K", "JK", "JK"]]) {
  const replies = playerCards.flatMap((card) => moves.filter((move) => move.card === card));
  let candidates;
  defender.chooseFunctionAction({
    ...contextFor(vesper), playerCards, inspect: (rows) => { candidates = rows; },
  }, () => 0);
  for (const { actions, mean } of candidates) {
    const total = replies.reduce((sum, reply) => {
      const { cpuBoard, playerBoard } = resolve(actions, reply);
      const { cpuWins, playerWins } = rules.countBoardResult(cpuBoard, playerBoard);
      return sum + cpuWins - playerWins;
    }, 0);
    assert(Math.abs(mean - total / replies.length) < 1e-12, `${playerCards} 的回覆權重不符`);
  }
}

// 露玖只能丟棄自己的 JK；玩家出牌不受影響。
assert.deepEqual(resolve([discard]), start);
assert.deepEqual(resolve([discard], jk), { cpuBoard: start.playerBoard, playerBoard: start.cpuBoard });
assert.deepEqual(resolve([jk], jk), start);
const tear = rules.resolveDisplayBoard(start, [discard], jk);
assert.deepEqual(tear.events.map((e) => e.side), ["player"]);
const fourth = newMatch(rouge);
rules.finishMajorRound(fourth, tear, [discard], jk);
assert.deepEqual(fourth.cpuCards, ["JK", "JK", "JK"]);
const reader = opponent(rouge);
const ctx = contextFor(rouge);
assert.deepEqual(reader.chooseFunctionAction({ ...ctx, firstJoker: true }, () => 0.99), [jk]);
const forceNumbers = { ...ctx, cpuRemaining: [3, 5], playerRemaining: [4, 5], firstJoker: true, scoreDiff: 0 };
assert.equal(reader.chooseNumberCard(forceNumbers, () => 0), 3);
let rate;
const sample = { stageId: "rouge", stagePhase: 2, context: ctx, playerAction: jk };
const forced = { ...ctx, playerCards: ["JK", "JK"] };
reader.observe({ ...sample, context: forced });
assert.equal(reader.readingPlayer(), false);
for (let i = 0; i < 12; i++) reader.observe(sample);
const inspect = (rows) => { rate = rows[0].rate; };
reader.chooseFunctionAction({ ...ctx, inspect });
assert.equal(rate, 13 / 16);
reader.chooseFunctionAction({ ...ctx, playerMajorScore: 1, inspect });
assert.equal(rate, 0.25);
reader.chooseFunctionAction({ ...ctx, playerCards: ["JK"], inspect });
assert.equal(rate, 1);
reader.chooseFunctionAction({ ...forced, inspect });
assert.equal(rate, 1);
reader.chooseFunctionAction({ ...ctx, playerCards: ["JK", "J", "K", "JK"], inspect });
assert.equal(rate, 14 / 16);

// 同樣是首局，盤面不同時能分別選擇單卡或雙卡，與劇情進度無關。
const fifth = newMatch(jesta);
const cpu = opponent(jesta);
const context = contextFor(jesta);
assert.deepEqual(cpu.chooseFunctionAction({ ...context, playerBoard: [1, 3, 4, 2, 5] }, () => 0), [jk]);
assert.equal(cpu.chooseFunctionAction({ ...context, playerBoard: [1, 2, 3, 4, 5] }, () => 0).length, 2);
let options;
const picked = cpu.chooseFunctionAction({ ...context, inspect: (rows) => { options = rows; } }, () => 0);
assert(rules.validActions(picked, fifth.cpuCards, fifth.functionPlay));
assert(options.some((item) => item.bonus > 0));
const identity = (actions) => JSON.stringify([resolve(actions), actions.map((a) => a.card).sort()]);
const unique = new Set(options.map((item) => identity(item.actions)));
assert.equal(unique.size, options.length);
assert.equal(options.filter((item) => item.actions.length === 1).length, 16);
for (const move of moves) assert(unique.has(identity([move])));
for (const a of moves) for (const b of moves) assert(unique.has(identity([a, b])));
assert.throws(() => rules.createMatch(tiko.deck, jesta.functionPlay), RangeError);
for (const [minCards, maxCards] of [[0, 2], [2, 1], [1, 1.5]]) {
  assert.throws(() => rules.createMatch(jesta.deck, { minCards, maxCards }), RangeError);
}
assert(!rules.validActions([jk], fifth.cpuCards, { cardsPerRound: 2 }));
assert(!rules.validActions([jk, jk], fourth.cpuCards, fourth.functionPlay));
for (const bad of [[], [discard], [jk, jk, jk], [jk, discard], [jk, action("K", 0)], [action("J", 6), jk],
  [action("X"), jk], [action("J", 1, "other"), jk], Array(2)]) {
  const before = structuredClone(fifth);
  assert.throws(() => rules.finishMajorRound(fifth, start, bad, pK), RangeError);
  assert.deepEqual(fifth, before);
}
const tied = { cpuBoard: start.cpuBoard, playerBoard: start.cpuBoard };
const mixedMatch = newMatch(jesta);
for (const [i, hand] of [[jk], [pK, pK], [action("J")], [action("Q")]].entries()) {
  mixedMatch.majorRound = i + 1;
  const result = rules.finishMajorRound(mixedMatch, tied, hand, rules.functionCards[i]);
  assert.equal(result.winner, i === 3 ? 0 : null);
  assert.equal(mixedMatch.cpuCards.length, [7, 5, 4, 3][i]);
}
assert.deepEqual(mixedMatch.cpuCards, ["J", "Q", "JK"]);
for (let i = 0; i < 4; i++) {
  fifth.majorRound = i + 1;
  const pair = [action(rules.functionCards[i]), action(rules.functionCards[i])];
  const result = rules.finishMajorRound(fifth, tied, pair, pair[0]);
  assert.equal(result.winner, i === 3 ? 0 : null);
  assert.equal(fifth.cpuCards.length, 6 - 2 * i);
  assert.throws(() => rules.finishMajorRound(fifth, tied, pair, pair[0]), RangeError);
}
const last = { ...context, majorRound: 4, cpuCards: ["Q", "K"], playerCards: ["K"] };
assert(!rules.validActions([pK, pK], last.cpuCards, jesta.functionPlay));
cpu.chooseFunctionAction({ ...last, inspect: (rows) => { options = rows; } });
assert(options.every((item) => item.bonus === 0));

// 牌譜保留出牌順序，公開匯出只含已發生的動作。
for (const [dealer, cpuActions, playerAction] of [[rouge, [discard], jk], [jesta, [jk], pK], [jesta, [jk, action("J")], pK]]) {
  const record = { id: dealer.id, stageId: dealer.id, stagePhase: 2, recordedAt: 1, deal: newMatch(dealer).deal,
    context: contextFor(dealer), cpuActions, playerAction };
  const saved = ChallengeHistory.normalize(record);
  assert.deepEqual(saved.events, rules.resolveDisplayBoard(start, cpuActions, playerAction).events);
  assert.equal(ChallengeHistory.normalize({ ...saved, events: [] }), null);
  assert.equal(ChallengeHistory.normalize({ ...saved, cpuWins: 99 }), null);
  const visible = ChallengeHistory.forExport([saved]).rounds[0];
  assert(!("cpuCards" in visible.context));
  assert(!("functions" in visible.deal.cpu));
  assert.deepEqual(visible.cpuActions, cpuActions);
  assert.deepEqual(ChallengeHistory.forExport([saved], true).rounds[0], saved);
}
console.log("awakening checks passed (8,000 action triples, 10 pairs, AI, consumption and replay)");
