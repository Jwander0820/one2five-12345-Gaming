// 覺醒策略只讀已揭開的數字、剩餘牌、比分與先前的牌譜。
(() => {
  const rules = window.GameRules;
  const { register } = window.DealerStrategy;
  const action = (card, position, effect = "activate") => ({ card, position, effect });
  const placements = (cards) => [...new Set(cards)].flatMap((card) =>
    Array.from({ length: card === "JK" ? 1 : 5 }, (_, i) => action(card, i + 1)));

  const pickBest = (items, score, rng) => {
    let best = -Infinity;
    const tied = [];
    for (const item of items) {
      const value = score(item);
      if (value > best) {
        tied.length = 0;
        best = value;
      }
      if (value === best) tied.push(item);
    }
    return tied[Math.floor(rng() * tied.length)];
  };

  // 玩家各種功能牌等機率，JK 只需算一次。每種牌內再均分落點。
  const repliesFor = (context, jokerRate) => {
    const cards = context.playerCards;
    const jk = jokerRate ?? (cards.includes("JK") ? 1 / cards.length : 0);
    const others = cards.length - Number(cards.includes("JK"));
    return placements(cards).map((reply) => ({
      reply, probability: reply.card === "JK" ? jk : (1 - jk) / others / 5,
    }));
  };

  const evaluate = (context, actions, replies) => {
    let mean = 0;
    let worst = Infinity;
    let result = 0;
    let match = 0;
    let certainWin = true;
    for (const { reply, probability } of replies) {
      const board = rules.resolveFunctionActions(context.cpuBoard, context.playerBoard, actions, reply);
      const { cpuWins, playerWins } = rules.countBoardResult(board.cpuBoard, board.playerBoard);
      const margin = cpuWins - playerWins;
      const winner = rules.advancedMatchWinner(
        context.cpuMajorScore + Number(margin > 0), context.playerMajorScore + Number(margin < 0),
        context.majorRound, context.minorLead + margin,
      );
      mean += probability * margin;
      result += probability * Math.sign(margin);
      match += probability * (winner ?? 0);
      worst = Math.min(worst, margin);
      if (winner !== 1) certainWin = false;
    }
    return { actions, mean, worst, result, match, certainWin };
  };

  const choose = (context, options, rng) => {
    context.inspect?.(options);
    return pickBest(options, (option) => Math.round(option.score * 1e7), rng).actions;
  };

  register("vesper", () => ({
    chooseNumberCard: window.HandStrategy.chooseNumberCard,
    chooseFunctionAction(context, rng = Math.random) {
      const replies = repliesFor(context);
      const options = placements(context.cpuCards).map((move) => {
        const value = evaluate(context, [move], replies);
        return { ...value, score: value.worst * 12 + value.mean };
      });
      return choose(context, options, rng);
    },
  }));

  register("morga", () => ({
    chooseNumberCard({ cpuBoard, playerBoard, cpuRemaining, playerRemaining }, rng = Math.random) {
      // K 必須用掉。若先前都贏了，就要計入交換最弱一路的代價。
      const previous = cpuBoard.map((card, i) => rules.roundPayoff(card, playerBoard[i]));
      return pickBest(cpuRemaining, (card) => playerRemaining.reduce((sum, other) => {
        const margin = rules.roundPayoff(card, other);
        return sum + margin - 2 * Math.min(margin, ...previous);
      }, 0), rng);
    },
    chooseFunctionAction(context, rng = Math.random) {
      const replies = repliesFor(context);
      const options = placements(context.cpuCards).map((move) => {
        const value = evaluate(context, [move], replies);
        return { ...value, score: 1000 * value.result + value.mean };
      });
      return choose(context, options, rng);
    },
  }));

  // 只在玩家還可選 JK 的大局學習，按功能階段前的領先方與雙方賽點分組。
  const situation = (context) => {
    const { cpuWins, playerWins } = rules.countBoardResult(context.cpuBoard, context.playerBoard);
    return [Math.sign(playerWins - cpuWins), context.playerMajorScore, context.cpuMajorScore].join("/");
  };

  register("rouge", ({ dealer, history }) => {
    const samples = new Map();
    const observe = ({ stageId, context, playerAction }) => {
      if (!dealer.historyStages.includes(stageId) || !context.playerCards.includes("JK") ||
          context.playerCards.length === 1) return;
      const key = situation(context);
      const sample = samples.get(key) ?? { flips: 0, count: 0 };
      sample.count++;
      if (playerAction.card === "JK") sample.flips++;
      samples.set(key, sample);
    };
    history.listRounds().forEach(observe);
    const jokerRate = (context) => {
      if (!context.playerCards.includes("JK")) return 0;
      if (context.playerCards.length === 1) return 1;
      const sample = samples.get(situation(context));
      // 以四筆等機率假想觀察作平滑，避免單次操作決定整個預測。
      return ((sample?.flips ?? 0) + 4 / context.playerCards.length) / ((sample?.count ?? 0) + 4);
    };
    return {
      observe,
      readingPlayer: () => samples.size > 0,
      chooseNumberCard(context, rng = Math.random) {
        const { cpuRemaining, playerRemaining, scoreDiff } = context;
        return pickBest(cpuRemaining, (card) => playerRemaining.reduce((sum, other) => {
          const diff = scoreDiff + rules.roundPayoff(card, other);
          return sum + (context.firstJoker ? -diff : Math.abs(diff));
        }, 0), rng);
      },
      chooseFunctionAction(context, rng = Math.random) {
        const rate = jokerRate(context);
        const replies = repliesFor(context, rate);
        const options = (context.firstJoker ? ["activate"] : ["activate", "discard"]).map((effect) => {
          const value = evaluate(context, [action("JK", 1, effect)], replies);
          return { ...value, rate, score: 10 * value.match + 3 * value.result + value.mean };
        });
        context.inspect?.(options);
        if (options.length === 1) return options[0].actions;
        const difference = options[0].score - options[1].score;
        const chance = Math.abs(difference) >= 1.5 ? Number(difference > 0) : 1 / (1 + Math.exp(-2 * difference));
        return options[rng() < chance ? 0 : 1].actions;
      },
    };
  });

  // 用十個不同的牌位計算排列。玩家的換位只動自己那排，K 與 JK 在各自
  // 順位內可交換，因此相同的關主排列及消耗對任一玩家回覆都等價。
  const jestaCache = new Map();
  const jestaMoves = (cards) => {
    const key = [...cards].sort().join(",");
    if (jestaCache.has(key)) return jestaCache.get(key);
    const moves = new Map();
    const add = (actions, remaining) => {
      const board = rules.resolveFunctionActions([1, 2, 3, 4, 5], [6, 7, 8, 9, 10], actions, {});
      const identity = [board.cpuBoard, board.playerBoard, [...remaining].sort()].join("/");
      if (moves.has(identity)) return;
      const types = new Set(remaining);
      const reserve = types.size + Number(types.has("K")) + Number(types.has("JK"));
      moves.set(identity, { actions, reserve });
    };
    for (const first of placements(cards)) {
      const rest = window.GameDecks.spendOne(cards, first.card);
      add([first], rest);
      for (const second of placements(rest)) {
        add([first, second], window.GameDecks.spendOne(rest, second.card));
      }
    }
    const options = [...moves.values()];
    jestaCache.set(key, options);
    return options;
  };

  register("jesta", () => ({
    chooseNumberCard: window.HandStrategy.chooseNumberCard,
    chooseFunctionAction(context, rng = Math.random) {
      const replies = repliesFor(context);
      const saveCards = context.majorRound < 4 && !context.playerMajorScore && !context.cpuMajorScore;
      const options = jestaMoves(context.cpuCards).map(({ actions, reserve }) => {
        const value = evaluate(context, actions, replies);
        // 有後續大局時，在戰果相近的候選間為省下一張牌保留少量價值。
        const bonus = saveCards ? 0.15 * reserve + (actions.length === 1 ? 0.1 : 0) : 0;
        const score = (value.certainWin ? 1000 : 0) + 100 * value.match +
          10 * value.result + value.worst + 0.35 * value.mean + bonus;
        return { ...value, bonus, score };
      });
      return choose(context, options, rng);
    },
  }));
})();
