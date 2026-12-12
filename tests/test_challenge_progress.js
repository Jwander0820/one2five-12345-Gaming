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

// 完勝可先取得，但事件不能跳關。
const disabled = dealers.map((dealer) => ({ ...dealer, phase2: { enabled: false } }));
const [first, second] = dealers;
const status = (dealer, list = dealers) => progress.phase2Status(list, dealer.id);
const perfect = { player: 2, cpu: 0 };
assert.equal(dealers.filter((dealer) => dealer.phase2.enabled).length, 5);
assert.equal(status(first), "hint");
progress.recordWin(second.id, perfect);
assert.equal(status(second), "hidden");
progress.recordWin(first.id, perfect);
progress = reload();
assert.equal(status(first), "ready");
assert.equal(status(second), "hidden");
const original = { ...recordFor(progress, first.id) };
progress.recordWin(first.id, { player: 2, cpu: 1 }, true);
progress = reload();
assert.deepEqual(recordFor(progress, first.id), original);
assert.equal(status(first), "cleared");
assert.equal(status(second), "ready");
assert.equal(status(second, disabled), "hidden");
for (const dealer of dealers.slice(2)) {
  progress.recordWin(dealer.id, perfect);
  assert.equal(status(dealer), "hidden");
  progress.recordWin(dealers[dealers.indexOf(dealer) - 1].id, perfect, true);
  assert.equal(status(dealer), "ready");
}
progress.discover("firstJokerPlayed");
progress = reload();
assert.deepEqual(progress.discoveries, { firstJokerPlayed: true });
progress.resetClears();
assert.deepEqual(reload().discoveries, {});
progress.toggleFreePlay();
progress.recordWin(first.id, perfect);
assert.equal(status(first), "hidden");
for (const dealer of dealers.slice(1)) progress.recordWin(dealer.id, { player: 2, cpu: 1 });
assert.equal(status(first), "ready");
progress.recordWin(first.id, perfect, true);
assert.equal(status(second), "hint");
progress.recordWin(second.id, perfect);
assert.equal(status(second), "ready");

data.set(key, "{");
progress = reload();
assert.equal(progress.allCleared(dealers), false);
global.localStorage.setItem = () => { throw new Error("quota"); };
progress.recordWin("tiko", { player: 2, cpu: 0 });
assert.equal(recordFor(progress, "tiko").wins, 1);
assert.equal(stages(progress)[1].unlocked, true);
// 只允許本機開發跳關，測試過程不得讀寫正式進度。
global.localStorage.setItem = (name, value) => data.set(name, value);
const normalSave = JSON.stringify({ cleared: { tiko: { wins: 1, bestScore: "2:1" } } });
data.set(key, normalSave);
for (const origin of ["file:///frontend/", "http://localhost:8000/", "http://127.0.0.1/", "http://[::1]/"]) {
  global.location = new URL("challenge.html?debug=1", origin);
  progress = reload();
  assert.equal(progress.debug, true);
  assert.equal(stages(progress).filter((stage) => stage.unlocked).length, 5);
  assert.equal(recordFor(progress, first.id), undefined);
  assert.equal(status(first, dealers), "ready");
  for (const dealer of dealers) assert.equal(status(dealer), "ready");
  assert.equal(status(second, disabled), "hidden");
  progress.discover("firstTearSeen");
  progress.recordWin(first.id, perfect, true);
  assert.equal(status(first, dealers), "cleared");
  progress.recordWin(second.id, perfect);
  progress.resetClears();
  assert.equal(data.get(key), normalSave);
}
for (const url of ["http://localhost/challenge.html", "https://example.org/challenge.html?debug=1"]) {
  global.location = new URL(url);
  progress = reload();
  assert.equal(progress.debug, false);
  assert.equal(status(first, dealers), "hidden");
  assert.equal(recordFor(progress, first.id).bestScore, "2:1");
}
console.log("campaign progress checks passed");
