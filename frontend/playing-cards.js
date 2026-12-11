(() => {
  const pipPositions = {
    1: [[50, 70]],
    2: [[50, 30], [50, 110]],
    3: [[50, 30], [50, 70], [50, 110]],
    4: [[32, 30], [68, 30], [32, 110], [68, 110]],
    5: [[32, 30], [68, 30], [50, 70], [32, 110], [68, 110]],
  };

  const functionCardDetails = {
    J: { caption: "向左交換", path: '<path d="M18 5H8a4 4 0 0 0-4 4v7m0 0 4-4m-4 4-4-4" />' },
    Q: { caption: "向右交換", path: '<path d="M6 5h10a4 4 0 0 1 4 4v7m0 0-4-4m4 4 4-4" />' },
    K: { caption: "上下交換", path: '<path d="M8 3 4 7l4 4M4 7h15M16 21l4-4-4-4m4 4H5" />' },
    JK: { caption: "全盤互換", path: '<path d="M7 5h11l-3-3m3 3-3 3M17 19H6l3 3m-3-3 3-3M4 8v8m16-8v8" />' },
  };

  const functionCardLabel = (card) => (card === "JK" ? "JOKER" : card);

  const appendFunctionCardFace = (element, card) => {
    const details = functionCardDetails[card];
    const symbol = document.createElement("span");
    const customIcon = window.GameAssets.functionIcons[card];
    const icon = customIcon ? document.createElement("img") : document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const caption = document.createElement("span");
    symbol.className = "func-card-symbol";
    caption.className = "func-card-caption";
    symbol.textContent = functionCardLabel(card);
    caption.textContent = details.caption;
    icon.setAttribute("class", "function-icon");
    if (customIcon) {
      icon.src = customIcon;
      icon.alt = "";
    } else {
      icon.setAttribute("viewBox", "0 0 24 24");
      icon.innerHTML = details.path;
    }
    icon.setAttribute("aria-hidden", "true");
    element.append(symbol, icon, caption);
  };

  const cardAccessibleName = (side, value, { aceAsNumber = false } = {}) => {
    const owner = side === "player" ? "玩家黑桃" : "電腦方塊";
    const rank = value === 1 && !aceAsNumber ? "A，代表數字 1" : String(value);
    return `${owner} ${rank}`;
  };

  const createPlayingCardImage = (side, value, options = {}) => {
    if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError("牌面點數必須是正整數");
    const src = window.GameAssets.numberFaces[side]?.[value];
    if (src) {
      const image = document.createElement("img");
      image.className = "playing-card-image";
      image.src = src;
      image.alt = cardAccessibleName(side, value, options);
      image.draggable = false;
      return image;
    }
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "playing-card-image");
    svg.setAttribute("viewBox", "0 0 100 140");
    svg.setAttribute("width", "100");
    svg.setAttribute("height", "140");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", cardAccessibleName(side, value, options));
    svg.setAttribute("focusable", "false");

    const suit = side === "player"
      ? "M0-12C-3-7-11-3-11 3C-11 9-4 11-1 6C-1 10-3 12-5 14H5C3 12 1 10 1 6C4 11 11 9 11 3C11-3 3-7 0-12Z"
      : "M0-13 10 0 0 13-10 0Z";
    const color = side === "player" ? "#171a19" : "#d92d20";
    const rank = value === 1 && !options.aceAsNumber ? "A" : String(value);
    // A rotated copy keeps both corners aligned.
    const corner = `<text class="playing-card-rank" x="12" y="23">${rank}</text><path d="${suit}" transform="translate(12 31) scale(.34)"/>`;
    const pips = pipPositions[value]?.map(([x, y]) =>
      `<path d="${suit}" transform="translate(${x} ${y}) rotate(${y > 70 ? 180 : 0}) scale(${value === 1 ? 1.8 : 1})"/>`
    ).join("") ?? `<text x="50" y="78" text-anchor="middle" font-size="26" textLength="52" lengthAdjust="spacingAndGlyphs">${rank}</text>`;
    svg.innerHTML = `<rect width="100" height="140" rx="10" fill="#fffdf8"/><g fill="${color}" aria-hidden="true">${corner}<g transform="rotate(180 50 70)">${corner}</g>${pips}</g>`;
    return svg;
  };

  window.PlayingCards = {
    cardAccessibleName,
    createPlayingCardImage,
    functionCardDetails,
    functionCardLabel,
    appendFunctionCardFace,
  };
})();
