// node tests/simulate_awakening.js [每組場數] [種子]
const assert = require("node:assert/strict");
global.window = global;
for (const name of ["game-assets", "challenge-dealers", "game-decks", "game-rules",
  "hand-strategy", "dealer-strategy", "awakened-strategy"]) require("../frontend/" + name + ".js");

const games = Number(process.argv[2] ?? 10000);
const seed = Number(process.argv[3] ?? 12345);
assert(Number.isSafeInteger(games) && games > 0 && Number.isSafeInteger(seed));
const generator = (initial) => {
  let state = initial >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
};
const randomItem = (items, rng) => items[Math.floor(rng() * items.length)];
const rules = GameRules;
const profiles = ["random", "greedy", "repeat"];

// 只以已揭示的上一手作猜測。沒有情報時，直接最大化自己的盤面。
const playerMove = (context, profile, previous, rng) => {
  if (profile === "random") return { card: randomItem(context.playerCards, rng), position: 1 + Math.floor(rng() * 5) };
  const guesses = profile === "repeat" && previous?.length
    ? previous.map((move) => ({ ...move, position: move.card === "JK" ? 1 : move.position })) : [];
  const best = [];
  let score = -Infinity;
  for (const card of context.playerCards) {
    for (let position = 1; position <= (card === "JK" ? 1 : 5); position++) {
      const action = { card, position };
      const board = rules.resolveFunctionActions(context.cpuBoard, context.playerBoard, guesses, action);
      const { playerWins, cpuWins } = rules.countBoardResult(board.cpuBoard, board.playerBoard);
      if (playerWins - cpuWins > score) {
        score = playerWins - cpuWins;
        best.length = 0;
      }
      if (playerWins - cpuWins === score) best.push(action);
    }
  }
  return randomItem(best, rng);
};

const simulate = (dealer, profile) => {
  const rng = generator(seed);
  const playerRng = generator(seed + 7);
  let wins = 0, ties = 0, perfect = 0, rounds = 0, fourth = 0, tears = 0, aiMs = 0;
  const combinations = {};
  const firstDouble = [0, 0, 0, 0, 0]; // 索引 0 表示整場只出單卡
  const durations = [];
  // 同一位玩家連續挑戰，露玖的統計跨場延續。其他策略不保存跨場狀態。
  const opponent = DealerStrategy.create(dealer, GameDecks.create(dealer.deck), { listRounds: () => [] });
  for (let game = 0; game < games; game++) {
    const match = rules.createMatch(dealer.deck, dealer.functionPlay);
    let previous = [];
    let debut = 0;
    for (let majorRound = 1; majorRound <= 4; majorRound++) {
      match.majorRound = majorRound;
      const round = rules.createNumberRound(match.deal);
      const context = {
        cpuBoard: round.cpuBoard, playerBoard: round.playerBoard, cpuCards: match.cpuCards, playerCards: match.playerCards,
        cpuMajorScore: match.majorScore.cpu, playerMajorScore: match.majorScore.player,
        minorLead: match.minorScore.cpu - match.minorScore.player, majorRound, firstJoker: rounds === 0,
      };
      let elapsed = 0;
      while (round.cpuRemaining.length) {
        const start = performance.now();
        round.pendingNumber = opponent.chooseNumberCard({ ...context, ...round }, rng);
        elapsed += performance.now() - start;
        const number = profile === "random" ? randomItem(round.playerRemaining, playerRng)
          : HandStrategy.chooseNumberCard({ cpuRemaining: round.playerRemaining, playerRemaining: round.cpuRemaining }, playerRng);
        assert(rules.playNumber(round, number));
      }
      const start = performance.now();
      const cpu = rules.asActions(opponent.chooseFunctionAction(context, rng));
      elapsed += performance.now() - start;
      durations.push(elapsed);
      aiMs += elapsed;
      const player = playerMove(context, profile, previous, playerRng);
      const board = rules.resolveFunctionActions(round.cpuBoard, round.playerBoard, cpu, player);
      const { winner } = rules.finishMajorRound(match, board, cpu, player);
      opponent.observe?.({ stageId: dealer.id, context, playerAction: player });
      previous = cpu;
      rounds++;
      if (cpu[0].effect === "discard") tears++;
      if (cpu.length === 2) {
        if (!debut) debut = majorRound;
        const combo = cpu.map(({ card }) => card).sort((a, b) => rules.functionCards.indexOf(a) - rules.functionCards.indexOf(b)).join("+");
        combinations[combo] = (combinations[combo] ?? 0) + 1;
      }
      if (winner !== null) {
        firstDouble[debut]++;
        wins += Number(winner < 0);
        ties += Number(winner === 0);
        fourth += Number(majorRound === 4);
        perfect += Number(match.majorScore.player === 2 && match.majorScore.cpu === 0);
        break;
      }
      assert(majorRound < 4);
    }
  }
  durations.sort((a, b) => a - b);
  const jesta = dealer.algorithm === "jesta" ? {
    firstDouble, singles: rounds - Object.values(combinations).reduce((sum, count) => sum + count, 0),
  } : {};
  return { dealer: dealer.id, profile, games, seed, wins, ties, perfect, rounds, fourth, tears, combinations, ...jesta,
    meanMs: +(aiMs / rounds).toFixed(4), p95Ms: +durations[Math.floor(rounds * 0.95)].toFixed(4) };
};

for (const dealer of ChallengeDealers.list) {
  for (const profile of profiles) console.log(JSON.stringify(simulate(ChallengeDealers.awaken(dealer), profile)));
}
