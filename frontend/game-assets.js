(() => {
  // 路徑以遊戲 HTML 所在目錄為基準。未指定的牌面使用內建 SVG。
  const numberFaces = { player: {}, cpu: {} };
  const functionIcons = {};
  const tableFelt = "./assets/table-felt.jpg";

  // 各關可覆寫 folder、room、tail 或個別 portraits。cutin 預設沿用 smug。
  const dealerOverrides = {};
  const dealerArt = (id) => {
    const overrides = dealerOverrides[id] ?? {};
    const folder = overrides.folder ?? `./assets/dealers/${id}`;
    const portraits = {};
    for (const mood of ["neutral", "thinking", "smug", "annoyed", "surprised", "pleased"]) {
      portraits[mood] = overrides.portraits?.[mood] ?? `${folder}/${mood}.png`;
    }
    portraits.cutin = overrides.portraits?.cutin ?? portraits.smug;
    return {
      room: overrides.room ?? `${folder}/room.jpg`,
      tail: overrides.tail ?? `${folder}/tail.png`,
      portraits,
    };
  };

  window.GameAssets = { numberFaces, functionIcons, tableFelt, dealerArt };
})();
