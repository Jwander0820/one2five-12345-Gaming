// 選用的本機瀏覽器回歸，和 check_awakening_browser.js 使用相同的 Playwright 環境。
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

async function check(browser, width) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: "reduce" });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const first = (selector) => page.locator(selector).first();
  const press = (selector) => first(selector).press("Enter");
  const hand = "#player-hand button:enabled";
  const modal = first("#advanced-modal");
  await page.goto(pathToFileURL(resolve(__dirname, "../frontend/index.html")).href);

  // 開場時牌桌寬度仍在變化，先等有限次動畫播完，避免拖曳落在舊座標。
  await page.evaluate(async () => {
    await document.fonts.ready;
    const opening = document.getAnimations().filter((animation) => animation.effect.getTiming().iterations !== Infinity);
    await Promise.allSettled(opening.map((animation) => animation.finished));
  });
  await first(hand).dragTo(first("#player-area"));
  assert.equal(await page.locator(hand).count(), 4);
  await press("#mode-advanced");
  await press("#cancel-difficulty-btn");
  assert.equal(await page.locator(hand).count(), 4);
  for (let i = 0; i < 4; i++) await press(hand);
  await press("#play-again-btn");
  assert.equal(await page.locator("#player-hand :focus").count(), 1);
  await press('[data-difficulty="expert"]');
  assert.equal(await page.evaluate(() => localStorage.getItem("one2five.difficulty.v1")), "expert");
  await press('[data-difficulty="intermediate"]');

  // 固定雙方牌序與落點，每局平手，確認同一組操作能跨大局重用。
  await page.evaluate(() => {
    window.ComputerStrategy = {
      ...window.ComputerStrategy,
      chooseNumberCard: ({ cpuRemaining }) => cpuRemaining[0],
      chooseFunctionAction: ({ cpuCards }) => ({ card: cpuCards[0], position: 1 }),
    };
  });
  await press("#mode-advanced");
  for (let round = 1; round <= 4; round++) {
    for (let i = 0; i < 5; i++) await press(hand);
    await modal.waitFor();
    const cards = "#modal-player-func-hand button:enabled";
    assert.equal(await page.locator(cards).count(), 5 - round);
    const original = await first(cards).elementHandle();
    await press(cards);
    assert.equal(await original.evaluate((button) => button === document.activeElement), true);
    await press("#modal-player-func-targets button:enabled");
    assert.equal(await page.isVisible("#modal-preview-panel"), true);
    if (round === 1) {
      await press(cards);
      assert.equal(await first("#resolve-advanced-btn").isDisabled(), true);
      assert.equal(await page.isVisible("#modal-preview-panel"), false);
      await press(cards);
      assert.equal(await original.getAttribute("aria-pressed"), "true");
    }
    await original.dispose();
    await press("#resolve-advanced-btn");
    assert.equal(await page.locator("#effect-log li").count(), 3);
    if (round < 4) await press("#next-major-btn:focus");
  }
  assert.equal(await page.textContent("#result-title"), "完全平手");
  const scores = (await page.locator("#scoreboard td[id]").allTextContents()).map(Number);
  const [cw, cl, cd, pw, pl, pd] = scores;
  assert.deepEqual([cw, cl, cd], [pl, pw, pd]);
  assert.equal(pw + pl + pd, 2);
  assert.deepEqual(await page.evaluate(() => ComputerStrategy.getObservationSummary()), { basic: 1, advanced: 4 });

  await press("#play-again-btn");
  await press(hand);
  await press("#mode-basic");
  await press("#confirm-difficulty-btn");
  assert.equal(await page.locator(hand).count(), 5);
  assert.equal(await first("#mode-basic").getAttribute("aria-pressed"), "true");
  if (width === 390) {
    const scoresButton = first('[data-panel-target="score-panel"]');
    await scoresButton.click();
    assert.equal(await scoresButton.getAttribute("aria-expanded"), "true");
    await first("#clear-observations-btn").click();
    assert.deepEqual(await page.evaluate(() => ComputerStrategy.getObservationSummary()), { basic: 0, advanced: 0 });
    await page.keyboard.press("Escape");
    assert.equal(await scoresButton.getAttribute("aria-expanded"), "false");
  }

  // 手動關閉功能牌視窗後，第五張翻牌的計時器不應再把它打開。
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.clock.install();
  await page.evaluate(() => {
    const click = (selector) => document.querySelector(selector).click();
    click("#mode-advanced");
    for (let i = 0; i < 5; i++) click("#player-hand button:enabled");
    click("#open-advanced-modal-btn");
    if (!document.querySelector("#advanced-modal").open) throw new Error("功能牌視窗未開啟");
    click("#close-advanced-modal-btn");
  });
  await page.clock.fastForward(1000);
  assert.equal(await modal.isVisible(), false, "手動關閉後不應重新彈出");
  await press("#open-advanced-modal-btn");
  await modal.waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await modal.isVisible(), false);
  await press("#restart-btn");
  await page.evaluate(() => {
    for (let i = 0; i < 5; i++) document.querySelector("#player-hand button:enabled").click();
    document.querySelector("#restart-btn").click();
  });
  await page.clock.fastForward(1000);
  assert.equal(await modal.isVisible(), false);
  assert.equal(await page.locator(hand).count(), 5);
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || "chrome" });
  try {
    for (const width of [1280, 390]) await check(browser, width);
    console.log("classic browser checks passed");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
