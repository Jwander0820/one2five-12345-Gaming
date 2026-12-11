const assert = require("node:assert/strict");

global.window = global;
require("../frontend/game-assets.js");
require("../frontend/challenge-dealers.js");
const dealers = window.ChallengeDealers.list;
const key = "one2five.campaign.v2";
const data = new Map();
global.localStorage = {
  getItem: (name) => data.get(name) ?? null,
  setItem: (name, value) => data.set(name, value),
};
const reload = () => {
  const path = require.resolve("../frontend/challenge-progress.js");
  delete require.cache[path];
  require(path);
  return window.ChallengeProgress;
};
const stages = (progress) => progress.visibleStages(dealers);
const recordFor = (progress, id) => stages(progress).find(({ dealer }) => dealer.id === id)?.record;

let progress = reload();
assert.equal(stages(progress).length, 4);
assert.deepEqual(stages(progress).filter((stage) => stage.unlocked).map(({ dealer }) => dealer.id), ["tiko"]);

// 從舊版存檔接續，後來靠小分過關仍保留原本的 2:1。
data.set(key, JSON.stringify({ cleared: { tiko: { wins: 3, bestScore: "2:1", flawless: false } }, freePlay: false }));
progress = reload();
progress.recordWin("tiko", { player: 1, cpu: 1 });
assert.deepEqual(recordFor(reload(), "tiko"), { wins: 4, bestScore: "2:1", flawless: false });
progress.recordWin("vesper", { player: 1, cpu: 0 });
progress.recordWin("vesper", { player: 2, cpu: 1 });
assert.equal(recordFor(progress, "vesper").bestScore, "2:1");
progress.recordWin("tiko", { player: 2, cpu: 0 });
progress.recordWin("tiko", { player: 2, cpu: 1 });
assert.deepEqual(recordFor(progress, "tiko"), { wins: 6, bestScore: "2:0", flawless: true });
assert.equal(stages(progress)[1].unlocked, true);

// 自由挑關、直達隱藏關及逐關解鎖均可沿用原存檔結構。
progress.toggleFreePlay();
assert.equal(stages(progress).filter((stage) => stage.unlocked).length, 5);
progress.resetClears();
assert.equal(reload().freePlay, true);
progress.toggleFreePlay();
progress.recordWin("jesta", { player: 1, cpu: 0 });
assert.equal(stages(progress).at(-1).unlocked, true);
progress.resetClears();
assert.equal(stages(progress).length, 4);
for (const dealer of dealers) {
  assert.equal(stages(progress).find((stage) => stage.dealer === dealer)?.unlocked, true);
  progress.recordWin(dealer.id, { player: 2, cpu: 1 });
}
assert.equal(reload().allCleared(dealers), true);

data.set(key, "{");
progress = reload();
assert.equal(progress.allCleared(dealers), false);
global.localStorage.setItem = () => { throw new Error("quota"); };
progress.recordWin("tiko", { player: 2, cpu: 0 });
assert.equal(recordFor(progress, "tiko").wins, 1);
assert.equal(stages(progress)[1].unlocked, true);
console.log("campaign progress checks passed");
