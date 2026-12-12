window.bindChallengeControls = ({
  state, playCard, selectCard, selectPosition, settleMajorRound, advance, openLobby, startIntro, dismissCameo,
}) => {
  const $ = (id) => document.getElementById(id);
  const lanesEl = $("lanes");
  const handEl = $("hand");
  const functionHand = $("function-hand");
  const resolveButton = $("resolve-function");
  const advanceButton = $("advance-match");
  const introDialog = $("intro");
  const introStart = $("intro-start");
  const introBack = $("intro-back");
  const rulesDialog = $("rules-dialog");
  const { onButton, bindNumberHand } = window.CardInput;

  if (rulesDialog && !("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (event) => {
      const rect = rulesDialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };
    let pressedOutside = false;
    rulesDialog.addEventListener("pointerdown", (e) => { pressedOutside = isOutside(e); });
    rulesDialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && isOutside(e)) rulesDialog.close();
    });
  }

  document.querySelectorAll("[data-open-rules]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!rulesDialog.open) rulesDialog.showModal();
    });
  });

  bindNumberHand({
    hand: handEl, dropZone: lanesEl, play: playCard,
    highlight: () => state.phase === "number" ? lanesEl.children[state.round.playerBoard.length] : null,
    hoverClass: "drop-hover",
  });
  onButton(functionHand, "button[data-card]", (button, keyboard) => {
    if (state.phase !== "function") return;
    selectCard(Number(button.dataset.index));
    if (keyboard) {
      (state.selectedPosition ? resolveButton : lanesEl.querySelector(".position-target"))?.focus();
    }
  });
  onButton(lanesEl, ".position-target", (button, keyboard) => {
    if (state.phase !== "function") return;
    selectPosition(Number(button.dataset.position));
    if (keyboard) {
      (state.selectedCardIndex === null ? functionHand.firstElementChild : resolveButton)?.focus();
    }
  });

  $("back-to-lobby").addEventListener("click", openLobby);
  $("result-lobby-btn").addEventListener("click", openLobby);
  $("cameo-close").addEventListener("click", dismissCameo);
  introBack.addEventListener("click", openLobby);
  introStart.addEventListener("click", () => {
    if (introDialog.open) introDialog.close();
    startIntro();
  });
  introDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    introStart.click();
  });

  resolveButton.addEventListener("click", async (event) => {
    const settled = await settleMajorRound();
    if (settled && event.detail === 0) advanceButton.focus();
  });
  advanceButton.addEventListener("click", (event) => advance(event.detail === 0));
};
