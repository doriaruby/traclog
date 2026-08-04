const assert = require("node:assert/strict");
const path = require("node:path");
const { mkdirSync } = require("node:fs");
const { chromium } = require("playwright");

const baseUrl = "http://127.0.0.1:4173";
const artifactPath = path.resolve(__dirname, "../artifacts/personal-information-hub-today.png");
const mobileArtifactPath = path.resolve(__dirname, "../artifacts/personal-information-hub-mobile.png");
mkdirSync(path.dirname(artifactPath), { recursive: true });

async function assertNoHorizontalOverflow(page, label) {
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    root: document.documentElement.scrollWidth,
    body: document.body.scrollWidth
  }));
  assert.ok(dimensions.root <= dimensions.viewport, `${label}: root overflows ${JSON.stringify(dimensions)}`);
  assert.ok(dimensions.body <= dimensions.viewport, `${label}: body overflows ${JSON.stringify(dimensions)}`);
}

async function assertCoreCardsInsideViewport(page) {
  const boxes = await page.locator("#day-timeline, #today-tasks, #goal-momentum, #ai-digest, #inbox-preview").evaluateAll((cards) => (
    cards.map((card) => {
      const box = card.getBoundingClientRect();
      return { id: card.id, left: box.left, right: box.right, width: box.width };
    })
  ));
  for (const box of boxes) {
    assert.ok(box.left >= 0, `${box.id} starts outside viewport`);
    assert.ok(box.right <= 1440, `${box.id} ends outside viewport`);
    assert.ok(box.width > 260, `${box.id} is unexpectedly narrow`);
  }
}

async function clearHubDatabase(page) {
  await page.goto(`${baseUrl}/?test-reset=1`, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase("personal-information-hub");
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("database deletion blocked"));
  }));
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  });
  const desktopContext = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce"
  });
  const desktop = await desktopContext.newPage();
  const consoleErrors = [];
  desktop.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  desktop.on("pageerror", (error) => consoleErrors.push(error.message));

  await clearHubDatabase(desktop);
  await desktop.goto(baseUrl, { waitUntil: "networkidle" });
  await desktop.locator("#day-timeline").waitFor({ state: "visible" });
  await desktop.locator("#app-status").waitFor({ state: "attached" });
  assert.match(await desktop.locator("#app-status").textContent(), /本地数据已就绪/);
  await desktop.locator(".topbar .capture-trigger").click();
  await desktop.locator("#capture-input").fill("持久化检查");
  await desktop.locator("#capture-form button[type='submit']").click();
  await desktop.waitForFunction(() => document.querySelector("#inbox-badge")?.textContent.trim() === "3");
  await desktop.reload({ waitUntil: "networkidle" });
  const persistedTitles = await desktop.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.open("personal-information-hub");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const transaction = request.result.transaction("items", "readonly");
      const items = transaction.objectStore("items").getAll();
      items.onsuccess = () => resolve(items.result.map((item) => item.title));
      items.onerror = () => reject(items.error);
    };
  }));
  assert.ok(persistedTitles.includes("持久化检查"));
  const renderedTheme = await desktop.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    return {
      canvas: root.getPropertyValue("--canvas").trim().toLowerCase(),
      green: root.getPropertyValue("--sage").trim().toLowerCase(),
      displayFont: root.getPropertyValue("--display-font")
    };
  });
  assert.equal(renderedTheme.canvas, "#f5f7f6");
  assert.equal(renderedTheme.green, "#2dcc78");
  assert.doesNotMatch(renderedTheme.displayFont, /Songti|STSong|Noto Serif|(^|,\s*)serif(\s|,|$)/i);
  await assertNoHorizontalOverflow(desktop, "desktop");
  await assertCoreCardsInsideViewport(desktop);
  await desktop.screenshot({ path: artifactPath, fullPage: false });

  await desktop.locator("[data-task-id='task-m1'] input").check({ force: true });
  await desktop.locator("#metric-task-count").waitFor({ state: "visible" });
  await desktop.waitForFunction(() => document.querySelector("#metric-task-count")?.textContent.trim() === "2 / 3");
  assert.equal((await desktop.locator("#metric-task-count").textContent()).trim(), "2 / 3");

  await desktop.locator("[data-goal='goal-run']").click();
  await desktop.locator("[data-goal-panel='goal-run']").waitFor({ state: "visible" });
  assert.match(await desktop.locator("[data-goal-panel='goal-run']").textContent(), /恢复跑步习惯/);

  await desktop.locator(".topbar .capture-trigger").click();
  await desktop.locator("#capture-input").fill("补充收件箱批量确认规则");
  await desktop.locator("#capture-target").selectOption("hub");
  await desktop.locator("#capture-form button[type='submit']").click();
  assert.ok(Number((await desktop.locator("#inbox-badge").textContent()).trim()) >= 3);
  await desktop.locator("#inbox-list").getByText("补充收件箱批量确认规则").waitFor({ state: "visible" });

  await desktop.locator("#ai-digest .module-menu").click();
  await desktop.waitForTimeout(220);
  assert.equal(await desktop.locator("#ai-digest").isVisible(), false);
  await desktop.locator("#toast-action").click();
  await desktop.locator("#ai-digest").waitFor({ state: "visible" });

  await desktop.locator("[data-view='inbox']").click();
  await desktop.locator("#inbox-query").fill("补充收件箱批量确认规则");
  await desktop.locator("#inbox-items input[type='checkbox']").first().check();
  await desktop.locator("[data-action='archive-selected']").click();
  await desktop.locator("[data-view='inbox']").click();
  await desktop.locator("#inbox-status-filter").selectOption("filed");
  await desktop.locator("#inbox-items").getByText("补充收件箱批量确认规则").waitFor({ state: "visible" });
  await desktop.locator("#inbox-items input[type='checkbox']").first().check();
  await desktop.locator("[data-action='delete-selected']").click();
  await desktop.locator("#toast-action").click();
  await desktop.locator("#inbox-items").getByText("补充收件箱批量确认规则").waitFor({ state: "visible" });

  await desktop.locator("[data-view='goals']").click();
  await desktop.locator("[data-action='create-goal']").click();
  await desktop.locator("#goal-title").fill("完成本地 M1");
  await desktop.locator("#goal-completion-criteria").fill("三个里程碑全部完成");
  await desktop.locator("#goal-form").evaluate((form) => form.requestSubmit());
  await desktop.locator("[data-goal-title='完成本地 M1']").waitFor({ state: "visible" });
  await desktop.locator("[data-goal-title='完成本地 M1']").click();
  await desktop.locator("[data-action='create-milestone']").click();
  await desktop.locator("#milestone-title").fill("建立数据层");
  await desktop.locator("#milestone-form").evaluate((form) => form.requestSubmit());
  await desktop.locator("[data-action='toggle-milestone']").last().check();
  await desktop.waitForFunction(() => document.querySelector("#goal-detail")?.textContent.includes("100%"));
  assert.match(await desktop.locator("#goal-detail").textContent(), /100%/);

  await desktop.locator("[data-view='library']").click();
  await desktop.locator("[data-action='create-resource']").click();
  await desktop.locator("#capture-input").fill("IndexedDB 资料");
  await desktop.locator("#capture-form button[type='submit']").click();
  await desktop.locator("#library-items").getByText("IndexedDB 资料").waitFor({ state: "visible" });
  await desktop.locator(".search-trigger").click();
  await desktop.locator("#global-search-input").fill("IndexedDB");
  await desktop.locator("#global-search-results [data-action='open-search-result']").first().click();
  assert.equal(await desktop.locator("[data-panel='library']").isVisible(), true);

  await desktop.locator("[data-view='settings']").click();
  const downloadPromise = desktop.waitForEvent("download");
  await desktop.locator("[data-action='export-data']").click();
  assert.match((await downloadPromise).suggestedFilename(), /personal-information-hub-backup\.json/);
  await desktop.locator("#module-preferences input[value='digest']").uncheck();
  await desktop.reload({ waitUntil: "networkidle" });
  assert.equal(await desktop.locator("#ai-digest").isVisible(), false);
  await desktop.locator("[data-view='settings']").click();
  await desktop.locator("#backup-input").setInputFiles({ name: "invalid.json", mimeType: "application/json", buffer: Buffer.from("{}") });
  await desktop.locator("#import-preview").waitFor({ state: "visible" });
  assert.match(await desktop.locator("#import-preview").textContent(), /导入失败/);

  assert.deepEqual(consoleErrors, [], `browser errors: ${consoleErrors.join(" | ")}`);

  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce"
  });
  const mobile = await mobileContext.newPage();
  const mobileErrors = [];
  mobile.on("console", (message) => {
    if (message.type() === "error") mobileErrors.push(message.text());
  });
  mobile.on("pageerror", (error) => mobileErrors.push(error.message));
  await mobile.goto(baseUrl, { waitUntil: "networkidle" });
  await mobile.locator("#day-timeline").waitFor({ state: "visible" });
  await assertNoHorizontalOverflow(mobile, "mobile");

  const mobileNav = await mobile.locator(".sidebar").boundingBox();
  assert.ok(mobileNav, "mobile navigation is visible");
  assert.ok(mobileNav.y > 770, `mobile navigation should be fixed to bottom, got y=${mobileNav.y}`);
  assert.ok((await mobile.locator(".metrics-grid").evaluate((node) => getComputedStyle(node).gridTemplateColumns.split(" ").length)) === 2);
  assert.deepEqual(mobileErrors, [], `mobile browser errors: ${mobileErrors.join(" | ")}`);
  await mobile.screenshot({ path: mobileArtifactPath, fullPage: false });

  await browser.close();
  process.stdout.write("Browser QA passed: desktop 1440x1000, mobile 390x844, interactions and screenshot verified.\n");
})().catch((error) => {
  process.stderr.write(`${error.stack}\n`);
  process.exitCode = 1;
});
