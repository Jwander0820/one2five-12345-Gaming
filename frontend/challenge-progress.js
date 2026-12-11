(() => {
  const storageKey = "one2five.campaign.v2";

  const load = () => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(storageKey));
      const cleared = saved?.cleared;
      return {
        cleared: cleared && typeof cleared === "object" && !Array.isArray(cleared) ? cleared : {},
        freePlay: Boolean(saved?.freePlay),
      };
    } catch {
      return { cleared: {}, freePlay: false };
    }
  };

  const progress = load();
  const save = () => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(progress));
    } catch {
      // 儲存空間不足或停用時，本頁仍保留本次進度。
    }
  };

  const visibleStages = (dealers) => dealers.flatMap((dealer, index) => {
    const previous = dealers[index - 1];
    const record = progress.cleared[dealer.id];
    const unlocked = progress.freePlay || !previous || Boolean(progress.cleared[previous.id])
      || Boolean(dealer.hiddenUntilUnlocked && record);
    return dealer.hiddenUntilUnlocked && !unlocked ? [] : [{ dealer, previous, record, unlocked }];
  });

  // 勝差優先，勝差相同時取玩家大局勝場較多的比分。
  const betterScore = (previous, player, cpu) => {
    const parts = /^(\d+):(\d+)$/.exec(previous);
    if (!parts) return true;
    const oldPlayer = Number(parts[1]);
    const oldCpu = Number(parts[2]);
    const margin = player - cpu;
    const oldMargin = oldPlayer - oldCpu;
    return margin > oldMargin || (margin === oldMargin && player > oldPlayer);
  };

  const recordWin = (id, { player, cpu }) => {
    const previous = progress.cleared[id];
    progress.cleared[id] = {
      wins: (previous?.wins ?? 0) + 1,
      flawless: Boolean(previous?.flawless || (player === 2 && cpu === 0)),
      bestScore: betterScore(previous?.bestScore, player, cpu) ? `${player}:${cpu}` : previous.bestScore,
    };
    save();
  };

  window.ChallengeProgress = {
    get freePlay() { return progress.freePlay; },
    visibleStages,
    allCleared: (dealers) => dealers.every((dealer) => Boolean(progress.cleared[dealer.id])),
    recordWin,
    toggleFreePlay() {
      progress.freePlay = !progress.freePlay;
      save();
    },
    resetClears() {
      progress.cleared = {};
      save();
    },
  };
})();
