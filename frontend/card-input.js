// 只在固定容器綁定一次，換局或重繪手牌後沿用同一組事件。
(() => {
  const onButton = (container, selector, handler) => {
    container.addEventListener("click", (event) => {
      const button = event.target.closest(selector);
      if (button && !button.disabled && !button.hidden) handler(button, event.detail === 0);
    });
  };

  const bindNumberHand = ({ hand, dropZone, play, highlight, hoverClass }) => {
    const selector = "button[data-value]:enabled";
    const submit = (button, fromKeyboard) => {
      const handIndex = Array.from(hand.children).indexOf(button);
      play(Number(button.dataset.value), { handIndex, fromKeyboard });
    };
    onButton(hand, selector, submit);

    let hovered = null;
    const clearHover = () => {
      hovered?.classList.remove(hoverClass);
      hovered = null;
    };
    const showHover = (target) => {
      if (target === hovered) return;
      clearHover();
      hovered = target;
      hovered?.classList.add(hoverClass);
    };

    hand.addEventListener("dragstart", (event) => {
      const button = event.target.closest(selector);
      const target = highlight();
      if (!button?.draggable || !target) {
        event.preventDefault();
        return;
      }
      button.classList.add("dragging");
      event.dataTransfer.setData("text/plain", button.dataset.value);
      showHover(target);
    });
    hand.addEventListener("dragend", (event) => {
      event.target.closest("button")?.classList.remove("dragging");
      clearHover();
    });
    dropZone.addEventListener("dragover", (event) => {
      const target = highlight();
      if (!target) return;
      event.preventDefault();
      showHover(target);
    });
    dropZone.addEventListener("dragleave", (event) => {
      if (!dropZone.contains(event.relatedTarget)) clearHover();
    });
    dropZone.addEventListener("drop", (event) => {
      event.preventDefault();
      clearHover();
      const value = Number(event.dataTransfer.getData("text/plain"));
      if (!Number.isSafeInteger(value) || !highlight()) return;
      // 同點數可以有多張，優先消耗實際拖曳的副本。
      const match = `${selector}[data-value="${value}"]`;
      const button = hand.querySelector(match + ".dragging") ?? hand.querySelector(match);
      if (button) {
        button.classList.remove("dragging");
        submit(button, false);
      }
    });
  };

  window.CardInput = { onButton, bindNumberHand };
})();
