(() => {
  const create = ({ dealers, progress, history, enterStage }) => {
    const root = document.getElementById("lobby");
    const find = (selector) => root.querySelector(selector);
    const grid = find("#stage-grid");
    const template = find("#stage-card-template");
    const freePlay = find("#free-play-toggle");
    const exportButton = find("#export-history-btn");

    const stageCard = ({ dealer, previous, record, unlocked }) => {
      const card = template.content.firstElementChild.cloneNode(true);
      const part = (name) => card.querySelector(`.stage-card-${name}`);
      card.dataset.locked = String(!unlocked);
      card.style.setProperty("--card-accent", dealer.theme.accent);
      card.classList.toggle("stage-card--intruder", Boolean(dealer.isExtraStage));
      if (!dealer.isExtraStage) part("extra").remove();
      part("room").src = dealer.room;
      const portrait = part("portrait");
      portrait.src = dealer.portraits.neutral;
      portrait.alt = unlocked ? `${dealer.name} 立繪` : "未解鎖的包廂莊家";
      part("tag").textContent = dealer.isExtraStage ? dealer.stageLabel : `${dealer.stageLabel} · ${dealer.difficultyLabel}`;
      const stamp = part("stamp");
      if (!unlocked) {
        stamp.dataset.state = "locked";
        stamp.textContent = "尚未解鎖";
      } else if (record) {
        stamp.textContent = record.flawless ? "完勝 2:0" : "已通關";
      } else {
        stamp.hidden = true;
      }
      card.querySelector("h2").textContent = unlocked ? dealer.name : "？？？";
      card.querySelector("small").textContent = unlocked ? dealer.codeName : "LOCKED";
      part("title").textContent = unlocked ? dealer.title : `通關 ${previous.stageLabel} 後開啟`;
      part("hint").textContent = unlocked ? dealer.lobbyHint : "開啟右上角「自由挑關」可直接搶先挑戰此包廂。";
      part("record").textContent = record
        ? `最佳紀錄：${record.bestScore}（勝 ${record.wins} 場）`
        : unlocked ? `包廂：${dealer.roomName}` : "需先擊敗前一關";
      const button = part("enter");
      button.disabled = !unlocked;
      button.textContent = record ? "再次挑戰" : unlocked ? "推門入座" : "未解鎖";
      button.addEventListener("click", () => enterStage(dealer.id));
      return card;
    };

    const renderStages = () => {
      const stages = progress.visibleStages(dealers);
      freePlay.setAttribute("aria-pressed", String(progress.freePlay));
      find("#free-play-state").textContent = progress.freePlay ? "開" : "關";
      find("#lobby-banner").hidden = !progress.allCleared(dealers);
      find("#lobby-kicker").textContent = stages.some(({ dealer }) => dealer.isExtraStage)
        ? "THE FIFTH PARLOR · 1~5 五重心理博弈"
        : "THE FIFTH PARLOR · 四花色心理博弈";
      grid.replaceChildren(...stages.map(stageCard));
    };

    freePlay.addEventListener("click", () => {
      progress.toggleFreePlay();
      renderStages();
    });
    find("#reset-progress-btn").addEventListener("click", () => {
      progress.resetClears();
      renderStages();
    });
    exportButton.addEventListener("click", () => {
      const rounds = history.listRounds();
      if (!rounds.length) return;
      const file = new Blob([JSON.stringify({ schemaVersion: 1, rounds }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = "one2five-campaign-history.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    return {
      show() {
        root.hidden = false;
        const count = history.listRounds().length;
        exportButton.disabled = count === 0;
        exportButton.textContent = count ? `匯出牌譜（${count} 大局）` : "匯出牌譜";
        renderStages();
        grid.querySelector(".stage-card-enter:enabled")?.focus({ preventScroll: true });
      },
      hide() { root.hidden = true; },
    };
  };

  window.ChallengeLobby = { create };
})();
