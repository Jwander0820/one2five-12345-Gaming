(() => {
  const prefix = "one2five.campaign.round.v1.";
  const unsavedRounds = new Map();
  const decks = window.GameDecks;

  const isNumberOrder = (values, initial) =>
    Array.isArray(values) && values.length === initial.length && decks.containsCards(initial, values);

  const rules = window.GameRules;
  const validHand = (actions, available, initial, play) =>
    Array.isArray(available) && decks.containsCards(initial.functions, available) &&
    rules.validActions(actions, available, play);

  const sameEvents = (saved, actual) => Array.isArray(saved) && saved.length === actual.length &&
    actual.every((event, index) => {
      const { side, card, position, order, effect = "activate" } = saved[index] ?? {};
      return side === event.side && card === event.card && position === event.position &&
        order === event.order && effect === (event.effect ?? "activate");
    });

  const normalize = (round) => {
    const deal = round?.deal ?? decks.standard;
    const context = round?.context;
    const moves = round?.cpuActions ?? [round?.cpuAction];
    const play = round?.stagePhase === 2
      ? window.ChallengeDealers?.byId(round.stageId)?.phase2?.functionPlay
      : undefined;
    if (!round || typeof round.id !== "string" || typeof round.stageId !== "string" ||
        !Number.isFinite(round.recordedAt) || !decks.isDeal(deal) ||
        !isNumberOrder(context?.cpuBoard, deal.cpu.numbers) ||
        !isNumberOrder(context?.playerBoard, deal.player.numbers) ||
        !validHand(moves, context.cpuCards, deal.cpu, play) ||
        !validHand([round.playerAction], context.playerCards, deal.player) ||
        ![context.cpuMajorScore, context.playerMajorScore, context.minorLead].every(Number.isInteger)) return null;
    // 舊牌譜只記一張牌。由原始盤面重算，避免接收順序或比分不一致的新牌譜。
    const cpuActions = moves.map(({ card, position, effect = "activate" }) => ({ card, position, effect }));
    const { cpuBoard, playerBoard, events } = rules.resolveFunctionEvents(context, cpuActions, round.playerAction);
    const { cpuWins, playerWins } = rules.countBoardResult(cpuBoard, playerBoard);
    if ((round.cpuWins !== undefined && round.cpuWins !== cpuWins) ||
        (round.playerWins !== undefined && round.playerWins !== playerWins) ||
        (round.events !== undefined && !sameEvents(round.events, events))) return null;
    return { ...round, cpuActions, events };
  };

  const forExport = (rounds, debug = false) => ({
    schemaVersion: 2,
    rounds: rounds.map((round) => {
      if (debug || round.stagePhase !== 2) return round;
      const { deal, context, ...visible } = round;
      const { cpuCards, firstJoker, ...publicContext } = context;
      return { ...visible, deal: { player: deal?.player, cpu: { numbers: deal?.cpu.numbers } }, context: publicContext };
    }),
  });

  const saveRound = (round) => {
    round = normalize(round);
    if (!round) return;
    // Each round has its own key, so two open tabs can save without overwriting a shared array.
    try {
      window.localStorage.setItem(prefix + round.id, JSON.stringify(round));
      unsavedRounds.delete(round.id);
    } catch {
      unsavedRounds.set(round.id, round);
    }
  };

  const listRounds = () => {
    const rounds = new Map(unsavedRounds);
    try {
      const storage = window.localStorage;
      for (let index = 0; index < storage.length; index += 1) {
        const key = storage.key(index);
        if (!key?.startsWith(prefix)) continue;
        try {
          const round = normalize(JSON.parse(storage.getItem(key)));
          if (round && key === prefix + round.id) rounds.set(round.id, round);
        } catch {
          // A damaged record does not prevent reading the rest.
        }
      }
    } catch {
      // Keep this page's in-memory records when storage is unavailable.
    }
    return [...rounds.values()].sort((a, b) => a.recordedAt - b.recordedAt || a.id.localeCompare(b.id));
  };

  window.ChallengeHistory = { saveRound, listRounds, forExport, normalize };
})();
