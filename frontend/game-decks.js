(() => {
  const numberCards = Object.freeze([1, 2, 3, 4, 5]);
  const functionCards = Object.freeze(["J", "Q", "K", "JK"]);
  const defaultHand = Object.freeze({ numbers: numberCards, functions: functionCards });
  const standard = Object.freeze({ cpu: defaultHand, player: defaultHand });

  const validHand = (hand) =>
    Array.isArray(hand?.numbers) && hand.numbers.length === numberCards.length &&
    Array.from(hand.numbers).every((value) => Number.isSafeInteger(value) && value > 0) &&
    Array.isArray(hand.functions) && hand.functions.length >= functionCards.length &&
    Array.from(hand.functions).every((value) => functionCards.includes(value));

  const isDeal = (deal) => validHand(deal?.cpu) && validHand(deal?.player);

  // 每場鎖定兩邊的起手牌，實際消耗只作用於對局中的庫存。
  const create = (config = {}) => {
    const handFor = (side) => {
      const hand = { ...defaultHand, ...config[side] };
      if (!validHand(hand)) throw new RangeError(`${side} 需要五張正整數牌與至少四張 J、Q、K 或 JK`);
      return Object.freeze({
        numbers: Object.freeze([...hand.numbers]), functions: Object.freeze([...hand.functions]),
      });
    };
    return Object.freeze({ cpu: handFor("cpu"), player: handFor("player") });
  };

  const containsCards = (hand, cards) => {
    const copies = [...hand];
    return cards.every((card) => {
      const index = copies.indexOf(card);
      if (index < 0) return false;
      copies.splice(index, 1);
      return true;
    });
  };

  const isStandard = (deal) => [deal.cpu, deal.player].every((hand) =>
    hand.functions.length === functionCards.length &&
    containsCards(hand.numbers, numberCards) && containsCards(hand.functions, functionCards));

  const spendOne = (hand, card) => {
    const index = hand.indexOf(card);
    if (index < 0) throw new RangeError("手牌中沒有這張牌");
    return [...hand.slice(0, index), ...hand.slice(index + 1)];
  };

  window.GameDecks = Object.freeze({ standard, create, isDeal, containsCards, isStandard, spendOne });
})();
