(() => {
  const prefix = "one2five.campaign.round.v1.";
  const unsavedRounds = new Map();
  const decks = window.GameDecks;

  const isNumberOrder = (values, initial) =>
    Array.isArray(values) && values.length === initial.length && decks.containsCards(initial, values);

  const isFunctionAction = (action, available, initial) =>
    Array.isArray(available) && available.length > 0 &&
    decks.containsCards(initial.functions, available) &&
    available.includes(action?.card) &&
    Number.isInteger(action.position) && action.position >= 1 && action.position <= initial.numbers.length;

  const isRound = (round) => {
    const deal = round?.deal ?? decks.standard;
    return round && typeof round.id === "string" && typeof round.stageId === "string" &&
      Number.isFinite(round.recordedAt) && decks.isDeal(deal) &&
      isNumberOrder(round.context?.cpuBoard, deal.cpu.numbers) &&
      isNumberOrder(round.context?.playerBoard, deal.player.numbers) &&
      isFunctionAction(round.cpuAction, round.context.cpuCards, deal.cpu) &&
      isFunctionAction(round.playerAction, round.context.playerCards, deal.player) &&
      [round.context.cpuMajorScore, round.context.playerMajorScore, round.context.minorLead].every(Number.isInteger);
  };

  const saveRound = (round) => {
    if (!isRound(round)) return;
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
          const round = JSON.parse(storage.getItem(key));
          if (isRound(round) && key === prefix + round.id) rounds.set(round.id, round);
        } catch {
          // A damaged record does not prevent reading the rest.
        }
      }
    } catch {
      // Keep this page's in-memory records when storage is unavailable.
    }
    return [...rounds.values()].sort((a, b) => a.recordedAt - b.recordedAt || a.id.localeCompare(b.id));
  };

  window.ChallengeHistory = { saveRound, listRounds };
})();
