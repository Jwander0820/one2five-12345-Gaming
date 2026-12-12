// 特殊起手牌的單步策略。只使用雙方可見的剩餘手牌與已揭開的盤面。
(() => {
  const { roundPayoff, resolveFunctionActions, countBoardResult } = window.GameRules;

  const chooseBest = (choices, score, rng) => {
    let best = -Infinity;
    let tied = [];
    for (const choice of choices) {
      const value = score(choice);
      if (value > best) {
        best = value;
        tied = [choice];
      } else if (value === best) {
        tied.push(choice);
      }
    }
    return tied[Math.floor(rng() * tied.length)];
  };

  const chooseNumberCard = ({ cpuRemaining, playerRemaining }, rng = Math.random) =>
    chooseBest(new Set(cpuRemaining), (card) =>
      playerRemaining.reduce((sum, other) => sum + roundPayoff(card, other), 0), rng);

  const placements = (cards, lanes) => cards.flatMap((card) =>
    Array.from({ length: lanes }, (_, i) => ({ card, position: i + 1 })));

  const chooseFunctionAction = ({ cpuBoard, playerBoard, cpuCards, playerCards }, rng = Math.random) => {
    const actions = placements([...new Set(cpuCards)], cpuBoard.length);
    const replies = placements(playerCards, playerBoard.length);
    return chooseBest(actions, (action) => replies.reduce((total, reply) => {
      const board = resolveFunctionActions(cpuBoard, playerBoard, action, reply);
      const { cpuWins, playerWins } = countBoardResult(board.cpuBoard, board.playerBoard);
      return total + cpuWins - playerWins;
    }, 0), rng);
  };

  window.HandStrategy = { chooseBest, chooseNumberCard, chooseFunctionAction };
})();
