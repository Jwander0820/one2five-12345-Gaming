// 選用的實際瀏覽器回歸。需本機可載入 playwright，使用獨立、空白的瀏覽器環境。
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { readFile } = require("node:fs/promises");
const base = pathToFileURL(resolve(__dirname, "../frontend/challenge.html")).href;

async function check(browser) {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const first = (selector) => page.locator(selector).first();
  const click = (selector) => first(selector).click();
  const wait = (selector) => first(selector).waitFor();
  const panel = async (open) => {
    if ((await first("#debug-panel").evaluate((details) => details.open)) !== open) {
      await click("#debug-panel > summary");
    }
  };
  const play = async (card) => {
    for (let n = 0; n < 5; n++) await click("#hand button:enabled");
    await click(`#function-hand [data-card="${card}"]`);
    await click(".position-target:visible");
    await click("#resolve-function");
  };
  const download = async () => {
    const [file] = await Promise.all([page.waitForEvent("download"), click("#export-history-btn")]);
    return JSON.parse(await readFile(await file.path(), "utf8"));
  };
  const discoveries = () => page.evaluate(() => ChallengeProgress.discoveries);
  // 重新載入後 Storage 列舉順序可能改變，逐鍵比對完整值。
  const snapshot = () => page.evaluate(() => ({ ...localStorage }));
  const hidden = async () => {
    assert.equal(await page.textContent("#opponent-stock"), "♠");
    assert.equal(await page.locator("#opponent-stock [role=listitem]").count(), 1);
    assert.equal(await page.locator("#opponent-stock [data-card]").count(), 0);
  };

  await page.goto(base);
  await click("[data-open-rules]:visible");
  await wait("#rules-dialog:visible");
  await page.keyboard.press("Escape");
  await first("#rules-dialog").waitFor({ state: "hidden" });
  assert.equal(await page.locator("[data-open-rules]:focus").count(), 1);
  const events = page.locator(".stage-card-event");
  assert.equal(await events.count(), 0);
  await page.evaluate(() => {
    for (const dealer of ChallengeDealers.list) ChallengeProgress.recordWin(dealer.id, { player: 2, cpu: 0 });
    for (const dealer of ChallengeDealers.list.slice(0, 4)) {
      ChallengeProgress.recordWin(dealer.id, { player: 2, cpu: 1 }, true);
    }
  });
  await page.reload();
  assert.equal(await events.count(), 5);
  assert.equal(await page.locator("#debug-panel").count(), 0);
  for (let i = 0; i < 5; i++) {
    await events.nth(i).click();
    await click("#intro-start");
    await hidden();
    await play("Q");
    await wait("#advance-match");
    const count = await page.locator(".played-token").count();
    assert(count === 1 || (i === 4 && count === 2));
    if (i === 4) assert.equal(Boolean((await discoveries()).firstDoubleSeen), count === 2);
    await click("#back-to-lobby");
  }
  assert.equal((await discoveries()).firstJokerPlayed, true);
  const discovered = await discoveries();
  await page.reload();
  assert.deepEqual(await discoveries(), discovered);
  await events.nth(4).click();
  await click("#intro-start");
  await hidden();
  await click("#back-to-lobby");
  const saved = await download();
  assert.equal(saved.rounds.length, 5);
  for (const round of saved.rounds) {
    assert.equal(round.deal.cpu.functions, undefined);
    assert.equal(round.context.cpuCards, undefined);
    assert.equal(round.events.length, round.cpuActions.length + 1);
  }
  await click(".stage-card-enter");
  await click("#intro-start");
  assert.equal(await page.textContent("#opponent-stock"), "JQKJK");
  await play("J");
  await wait("#advance-match");
  const before = await snapshot();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "?debug=1&dealer=rouge&phase=2");
  await click("#intro-start");
  await panel(true);
  await page.check("#debug-skip");
  await panel(false);
  await play("J");
  await wait("#advance-match");
  assert.deepEqual(await discoveries(), { firstJokerPlayed: true });
  await click("#advance-match");
  await panel(true);
  await page.selectOption("#debug-rouge-action", "discard");
  await panel(false);
  await play("JK");
  await wait("#advance-match");
  assert.match(await page.textContent("#result-detail"), /撕毀 JK/);
  assert.deepEqual(await discoveries(), { firstJokerPlayed: true, repeatJokerSeen: true, firstTearSeen: true });
  await panel(true);
  await page.selectOption("#debug-stage", "jesta-2");
  // 即使跳到加賽，仍能只出一張並帶著四張餘牌結束，首次劇情留給再戰。
  await page.selectOption("#debug-round", { label: "第 4 局　你 1 : 1 關主" });
  await click("#debug-deal");
  await page.selectOption("#debug-count", "1");
  await page.selectOption("#debug-card-1", "JK");
  await panel(false);
  await play("JK");
  await wait("#result-lobby-btn");
  assert.equal(await page.locator(".played-token").count(), 4);
  assert.equal((await discoveries()).firstDoubleSeen, undefined);
  await click("#advance-match");
  await hidden();
  await panel(true);
  await page.selectOption("#debug-card-1", "J");
  await panel(false);
  await play("Q");
  await wait("#advance-match");
  assert.equal(await page.locator(".played-token").count(), 1);
  assert.equal((await discoveries()).firstDoubleSeen, undefined);
  assert.equal(await page.textContent("#cutin-verb"), "翻開");
  assert.doesNotMatch(await page.textContent("#cutin-line"), /第二張|一張呀/);
  await click("#advance-match");
  await panel(true);
  await page.selectOption("#debug-count", "2");
  await page.selectOption("#debug-card-1", "JK");
  await page.selectOption("#debug-card-2", "J");
  await page.check("#debug-steps");
  await panel(false);
  await play("K");
  for (let i = 0; i < 3; i++) await click("#debug-next:enabled");
  await wait("#advance-match");
  assert.equal((await discoveries()).firstDoubleSeen, true);
  assert.equal(await page.locator(".played-token").count(), 3);
  assert.match(await page.textContent("#cutin-line"), /誰說我只能出一張/);
  assert.match(await page.textContent("#debug-order"), /#2 J.*你 K.*#1 JK/);
  await page.uncheck("#debug-steps");
  await page.selectOption("#debug-prior", "2");
  await page.selectOption("#debug-round", { label: "第 4 局　你 1 : 1 關主" });
  await click("#debug-deal");
  await page.selectOption("#debug-card-1", "K");
  await page.selectOption("#debug-card-2", "K");
  await panel(false);
  await play("JK");
  await wait("#result-lobby-btn");
  assert.match(await page.textContent("#debug-choice"), /無效/);
  const lastCount = await page.locator(".played-token").count();
  assert([7, 8].includes(lastCount));
  await click("#advance-match");
  await hidden();
  await click("#back-to-lobby");
  const debug = await download();
  assert.equal(debug.rounds.length, 6);
  assert.equal(debug.rounds[1].events.length, 1);
  assert.equal(debug.rounds[1].events[0].side, "player");
  const bossRounds = debug.rounds.filter((r) => r.stageId === "jesta");
  assert.deepEqual(bossRounds.map((r) => r.context.cpuCards.length), [5, 8, 7, 2]);
  assert.deepEqual(bossRounds.map((r) => r.cpuActions.length), [1, 1, 2, lastCount - 6]);

  // 演出途中離桌，舊計時器不能改寫新桌或提早標記首次反轉。
  await page.goto(base + "?debug=1&dealer=rouge&phase=2");
  await click("#intro-start");
  await play("Q");
  await wait("#cutin:visible");
  await click("#back-to-lobby");
  await click(".stage-card-enter");
  await click("#intro-start");
  await page.waitForTimeout(2000);
  assert.deepEqual(await discoveries(), {});
  assert.equal(await page.textContent("#opponent-stock"), "JQKJK");

  // 只在這個測試分頁配入重複牌，驗證容器事件仍能辨別拖曳與鍵盤選取的副本。
  await page.setViewportSize({ width: 1280, height: 844 });
  await page.goto(base + "?debug=1");
  await page.evaluate(() => {
    ChallengeDealers.list[0].deck = {
      player: { numbers: [1, 1, 3, 4, 5], functions: ["J", "J", "K", "JK"] },
    };
  });
  await click(".stage-card-enter");
  await click("#intro-start");
  const ones = page.locator('#hand button[data-value="1"]');
  await ones.nth(1).dragTo(first("#lanes"));
  assert.equal(await ones.nth(1).isDisabled(), true);
  assert.equal(await ones.first().isEnabled(), true);
  for (let n = 0; n < 4; n++) await first("#hand button:enabled").press("Enter");
  const jacks = page.locator('#function-hand button[data-card="J"]');
  await jacks.nth(1).press("Enter");
  assert.equal(await jacks.first().getAttribute("aria-pressed"), "false");
  assert.equal(await jacks.nth(1).getAttribute("aria-pressed"), "true");
  await first(".position-target:focus").press("Enter");
  await first("#resolve-function:focus").press("Enter");
  await first("#advance-match:focus").press("Enter");
  assert.equal(await page.locator("#hand button:enabled").count(), 5);
  assert.equal(await page.locator("#hand button:focus").count(), 1);
  assert.deepEqual(await snapshot(), before);
  assert.deepEqual(errors, []);
}

(async () => {
  const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || "chrome" });
  try {
    await check(browser);
    console.log("campaign browser checks passed");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
