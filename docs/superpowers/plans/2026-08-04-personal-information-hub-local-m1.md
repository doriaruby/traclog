# Personal Information Hub Local M1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the approved dashboard prototype into a durable, dependency-free local application for items, goals, projects, reviews, settings and backups.

**Architecture:** Keep the existing static HTML/CSS and A-theme layout. Split browser logic into a pure domain module, a versioned IndexedDB adapter and DOM renderers; all pages derive from one local dataset. Node tests cover pure rules and Chromium tests cover storage, interaction, accessibility and responsive rendering.

**Tech Stack:** HTML5, CSS3, native ES modules, IndexedDB, Node.js built-in test runner, Playwright, local Python HTTP server.

---

## File map

- `prototype/index.html`: existing shell plus real page containers, accessible dialogs, status region and confirmation dialog.
- `prototype/styles.css`: approved green theme plus forms, lists, filters, empty states, dialogs and mobile layout.
- `prototype/app.js`: boot, transient view state, event delegation and page orchestration.
- `prototype/modules/model.js`: factories, validation, search, filters, progress, reviews and backup validation; no DOM or database access.
- `prototype/modules/seed.js`: deterministic first-run sample data.
- `prototype/modules/database.js`: IndexedDB schema, transactions, CRUD, soft deletion, export and replacement.
- `prototype/modules/render.js`: escaped HTML renderers for Today, Inbox, Goals, Library, Review and Settings.
- `prototype/tests/model.test.mjs`: Node tests for domain rules.
- `prototype/tests/prototype.test.mjs`: static page/theme accessibility contracts.
- `prototype/tests/browser-qa.cjs`: real-browser data persistence, main flows, mobile and screenshot checks.
- `prototype/README.md`: local running, backup and testing instructions.

## Task 1: Define normalized local records and seed data

**Files:**

- Create: `prototype/modules/model.js`
- Create: `prototype/modules/seed.js`
- Create: `prototype/tests/model.test.mjs`

- [ ] **Step 1: Write failing factory, progress, filter and backup tests**

Create `prototype/tests/model.test.mjs`:

```js
import test from "node:test";
import assert from "node:assert/strict";
import {
  createItem, createGoal, createProject, createMilestone,
  calculateGoalProgress, filterItems, summarizeReview, validateBackup
} from "../modules/model.js";

test("item factory trims content and defaults a note to inbox", () => {
  assert.deepEqual(createItem({ id: "n1", kind: "note", title: "  想法  ", now: "2026-08-04T09:00:00.000Z" }), {
    id: "n1", kind: "note", title: "想法", content: "", status: "inbox", scheduledAt: null,
    completedAt: null, source: "manual", areaId: null, url: "", createdAt: "2026-08-04T09:00:00.000Z",
    updatedAt: "2026-08-04T09:00:00.000Z", deletedAt: null
  });
});

test("goal result progress only counts completed milestones", () => {
  const goal = createGoal({ id: "g1", title: "本地 M1", now: "2026-08-04T09:00:00.000Z" });
  const milestones = [
    createMilestone({ id: "m1", goalId: goal.id, title: "数据", done: true }),
    createMilestone({ id: "m2", goalId: goal.id, title: "界面", done: false }),
    createMilestone({ id: "m3", goalId: goal.id, title: "验收", done: true })
  ];
  assert.equal(calculateGoalProgress(milestones), 67);
  assert.equal(calculateGoalProgress([]), 0);
});

test("filters combine query, kind and goal relation while excluding deleted records", () => {
  const items = [
    { id: "a", kind: "note", title: "研究记录", content: "", status: "filed", deletedAt: null },
    { id: "b", kind: "resource", title: "跑步链接", content: "", status: "filed", deletedAt: null },
    { id: "c", kind: "note", title: "旧内容", content: "", status: "filed", deletedAt: "2026-08-01T00:00:00.000Z" }
  ];
  const relations = [{ fromId: "a", toId: "g1", toType: "goal", relationType: "supports" }];
  assert.deepEqual(filterItems(items, relations, { query: "研究", kind: "note", goalId: "g1" }).map((item) => item.id), ["a"]);
});

test("reviews exclude deleted records and preserve raw counts", () => {
  const result = summarizeReview([
    { id: "t1", kind: "task", status: "done", createdAt: "2026-08-04T08:00:00.000Z", completedAt: "2026-08-04T10:00:00.000Z", deletedAt: null },
    { id: "n1", kind: "note", status: "inbox", createdAt: "2026-08-04T11:00:00.000Z", completedAt: null, deletedAt: null },
    { id: "d1", kind: "task", status: "done", createdAt: "2026-08-04T08:00:00.000Z", completedAt: "2026-08-04T10:00:00.000Z", deletedAt: "2026-08-04T10:01:00.000Z" }
  ], "2026-08-04T12:00:00.000Z");
  assert.deepEqual(result.today, { completedTasks: 1, newItems: 2, inboxItems: 1, openTasks: 0 });
});

test("backup validation rejects unsupported versions before replacement", () => {
  const stores = { items: [], goals: [], projects: [], milestones: [], relations: [], areas: [], settings: [] };
  assert.equal(validateBackup({ schemaVersion: 1, stores }).ok, true);
  assert.match(validateBackup({ schemaVersion: 9, stores }).error, /版本/);
});
```

- [ ] **Step 2: Confirm the new suite fails**

Run: `node --test prototype/tests/model.test.mjs`

Expected: failure because `prototype/modules/model.js` is absent.

- [ ] **Step 3: Implement the pure data contract**

Create `prototype/modules/model.js` with these exact exports:

```js
export const SCHEMA_VERSION = 1;
export function createItem(input) { /* normalized task, note or resource; throws Error("标题不能为空") */ }
export function createGoal(input) { /* active goal with nullable deadline */ }
export function createProject(input) { /* project with nullable goalId */ }
export function createMilestone(input) { /* boolean done and numeric order */ }
export function createRelation(input) { /* item -> goal/project only */ }
export function calculateGoalProgress(milestones) { /* completed / total, 0 for none */ }
export function filterItems(items, relations, filters) { /* no deleted records; query title/content */ }
export function summarizeReview(items, now) { /* today/week counts plus source ids */ }
export function validateBackup(value) { /* all seven arrays and schema 1 */ }
```

Use immutable return values. Goal progress must never inspect task or record counts. Export data-store names are exactly `items`, `goals`, `projects`, `milestones`, `relations`, `areas` and `settings`.

Create `prototype/modules/seed.js` exporting `createSeedData(now)`. It returns nonempty arrays for all seven business collections and preserves the existing examples: two goals, three milestones, one project, three tasks, two inbox notes and one resource.

- [ ] **Step 4: Verify the model and seed**

Append a test that calls `createSeedData("2026-08-04T09:00:00.000Z")` and asserts nonempty `items`, `goals`, `projects`, `milestones` and `areas`.

Run: `node --test prototype/tests/model.test.mjs`

Expected: 6 tests pass, 0 fail.

- [ ] **Step 5: Commit the data contract**

Run: `git add prototype/modules/model.js prototype/modules/seed.js prototype/tests/model.test.mjs && git commit -m "feat: add local hub domain model"`

## Task 2: Add the versioned IndexedDB adapter and durable app boot

**Files:**

- Create: `prototype/modules/database.js`
- Modify: `prototype/index.html`
- Modify: `prototype/app.js`
- Modify: `prototype/tests/browser-qa.cjs`

- [ ] **Step 1: Write a failing persistence browser check**

Add this helper to `prototype/tests/browser-qa.cjs` and call it before the first desktop load:

```js
async function clearHubDatabase(page) {
  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await page.evaluate(() => new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase("personal-information-hub");
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("database deletion blocked"));
  }));
}
```

Reload after database deletion, assert `#app-status` includes `本地数据已就绪`, save an item titled `持久化检查`, reload, open Inbox and assert the title remains visible.

- [ ] **Step 2: Verify the check fails**

Run the existing static-server Playwright command.

Expected: failure because `#app-status`, IndexedDB initialization and durable capture do not exist.

- [ ] **Step 3: Implement the adapter**

Create `prototype/modules/database.js`:

```js
export const DATABASE_NAME = "personal-information-hub";
export const STORE_NAMES = ["items", "goals", "projects", "milestones", "relations", "areas", "settings", "meta"];
export async function openHubDatabase() { /* create schema v1 and indexes */ }
export async function readAll(db, storeName) { /* readonly transaction */ }
export async function loadHubData(db) { /* read all seven business stores as one view model */ }
export async function putRecord(db, storeName, record) { /* one readwrite transaction */ }
export async function putRecords(db, recordsByStore) { /* one transaction across supplied stores */ }
export async function initializeDatabase(db, seedData) { /* atomically seed once using meta.initialized */ }
export async function softDelete(db, storeName, id, now) { /* set deletedAt and updatedAt in one transaction */ }
export async function restoreRecord(db, storeName, id, now) { /* clear deletedAt */ }
export async function exportDatabase(db) { /* schemaVersion, exportedAt, all business stores */ }
export async function replaceDatabase(db, backup) { /* validate before a single replacement transaction */ }
export async function clearBusinessData(db) { /* clear seven business stores only */ }
```

Create the approved stores and indexes: Items (`kind`, `status`, `scheduledAt`, `updatedAt`, `deletedAt`), Goals (`status`, `updatedAt`, `deletedAt`), Projects (`status`, `goalId`, `updatedAt`, `deletedAt`), Milestones (`goalId`, `done`, `order`), Relations (`fromId`, `toId`, `relationType`), Areas (`order`, `deletedAt`). Convert IndexedDB request and transaction errors into rejected `Error` values.

Add `<span id="app-status" class="sr-only" aria-live="polite"></span>` to `prototype/index.html`.

In `prototype/app.js`, import database and seed modules, then boot with:

```js
const db = await openHubDatabase();
await initializeDatabase(db, createSeedData(new Date().toISOString()));
state.data = await loadHubData(db);
setAppStatus("本地数据已就绪");
renderApp();
```

On boot failure, show `本地数据无法打开，请重试` and a retry action; do not leave editable controls in a fake-success state.

- [ ] **Step 4: Verify persistence and commit**

Run: `node --test prototype/tests/model.test.mjs prototype/tests/prototype.test.mjs`

Run the Playwright command from Step 2.

Expected: all current tests pass and the capture survives a browser reload.

Run: `git add prototype/modules/database.js prototype/index.html prototype/app.js prototype/tests/browser-qa.cjs && git commit -m "feat: persist hub data locally"`

## Task 3: Make Today, capture and task lifecycle data-driven

**Files:**

- Create: `prototype/modules/render.js`
- Modify: `prototype/index.html`
- Modify: `prototype/app.js`
- Modify: `prototype/tests/model.test.mjs`
- Modify: `prototype/tests/browser-qa.cjs`

- [ ] **Step 1: Add failing task lifecycle tests**

Extend the `../modules/model.js` import with `completeTask`, `reopenTask` and `getTodayItems`, then add:

```js
test("completing and reopening a task retains its scheduled time", () => {
  const task = { id: "t1", kind: "task", status: "open", scheduledAt: "2026-08-04T09:30:00.000Z", completedAt: null, deletedAt: null };
  const done = completeTask(task, "2026-08-04T10:00:00.000Z");
  assert.equal(done.status, "done");
  assert.equal(done.scheduledAt, task.scheduledAt);
  assert.equal(done.completedAt, "2026-08-04T10:00:00.000Z");
  assert.equal(reopenTask(done, "2026-08-04T10:10:00.000Z").completedAt, null);
});

test("today groups scheduled work separately from later work", () => {
  const result = getTodayItems([
    { id: "time", kind: "task", status: "open", scheduledAt: "2026-08-04T09:30:00.000Z", deletedAt: null },
    { id: "later", kind: "task", status: "open", scheduledAt: null, deletedAt: null }
  ], "2026-08-04T12:00:00.000Z");
  assert.deepEqual(result.timeline.map((item) => item.id), ["time"]);
  assert.deepEqual(result.later.map((item) => item.id), ["later"]);
});
```

- [ ] **Step 2: Confirm tests are red**

Run: `node --test prototype/tests/model.test.mjs`

Expected: failure until lifecycle and grouping exports are implemented.

- [ ] **Step 3: Render and persist the Today flow**

Create `prototype/modules/render.js` with `escapeHtml`, `renderToday`, `renderInbox`, `renderGoals`, `renderLibrary`, `renderReview`, `renderSettings` and `renderEmptyState`. User-created text must use `textContent` or `escapeHtml`; never interpolate it unescaped.

Add `completeTask`, `reopenTask` and `getTodayItems` to `prototype/modules/model.js` using the contracts asserted in Step 1.

Replace hard-coded bodies in the existing roots `#today-metrics`, `#day-timeline`, `#today-tasks`, `#goal-momentum`, `#inbox-preview` and `#ai-digest` with generated content while preserving the approved card IDs and grid.

In `prototype/app.js`, delegate clicks from `#main-content`. `data-action="toggle-task"` uses `completeTask` or `reopenTask`, persists with `putRecord`, reloads data and rerenders. `data-action="create-task"` opens the existing capture dialog in task mode. Capture submission persists a normalized item, rerenders and focuses `[data-item-id="new-id"]`; a failed write retains all fields and shows `保存失败，请重试`.

- [ ] **Step 4: Add durable Today browser assertions**

```js
await desktop.locator("[data-action='create-task']").click();
await desktop.locator("#capture-input").fill("购买域名");
await desktop.locator("#capture-type-task").click();
await desktop.locator("#capture-form").evaluate((form) => form.requestSubmit());
await desktop.locator("[data-item-title='购买域名']").waitFor();
await desktop.locator("[data-item-title='购买域名'] [data-action='toggle-task']").click();
await desktop.reload({ waitUntil: "networkidle" });
assert.match(await desktop.locator("[data-item-title='购买域名']").textContent(), /已完成/);
```

- [ ] **Step 5: Verify and commit the Today flow**

Run both Node suites and the browser QA command. Expected: all pass, no console errors.

Run: `git add prototype/modules/render.js prototype/index.html prototype/app.js prototype/tests/model.test.mjs prototype/tests/browser-qa.cjs && git commit -m "feat: make today tasks and capture durable"`

## Task 4: Build Inbox organization and recoverable deletion

**Files:**

- Modify: `prototype/index.html`
- Modify: `prototype/styles.css`
- Modify: `prototype/app.js`
- Modify: `prototype/modules/model.js`
- Modify: `prototype/modules/database.js`
- Modify: `prototype/modules/render.js`
- Modify: `prototype/tests/model.test.mjs`
- Modify: `prototype/tests/browser-qa.cjs`

- [ ] **Step 1: Write a failing soft-delete test**

Extend the `../modules/model.js` import with `markDeleted`, then add:

```js
test("soft deletion keeps identity but removes a record from normal filters", () => {
  const deleted = markDeleted({ id: "n1", title: "保留原文", deletedAt: null }, "2026-08-04T12:00:00.000Z");
  assert.equal(deleted.id, "n1");
  assert.equal(deleted.deletedAt, "2026-08-04T12:00:00.000Z");
  assert.deepEqual(filterItems([deleted], [], { status: "inbox" }), []);
});
```

- [ ] **Step 2: Confirm it fails**

Run: `node --test prototype/tests/model.test.mjs`

Expected: red until the delete contract and filtered state are complete.

- [ ] **Step 3: Implement Inbox editing and batch controls**

Replace `data-panel="inbox"` preview with controls `#inbox-query`, `#inbox-kind-filter`, `#inbox-area-filter`, `#inbox-goal-filter`, `#inbox-status-filter`, list `#inbox-items`, editor `#item-dialog`, and action buttons `archive-selected`, `assign-area-selected`, `link-goal-selected`, `delete-selected`.

Keep selected IDs and filters in `state.inbox`. Persist all edits and batches using `putRecord` or `putRecords`; delete opens a confirm dialog, soft-deletes selected items and provides toast undo via `restoreRecord`. Add clear focus, empty state, filter wrapping and action-bar CSS without changing Today dimensions.

Add `markDeleted(record, now)` to `prototype/modules/model.js` and refactor `softDelete` to persist that exact immutable record shape.

- [ ] **Step 4: Add Inbox browser flow**

```js
await desktop.locator("[data-view='inbox']").click();
await desktop.locator("#inbox-query").fill("购买域名");
await desktop.locator("#inbox-items input[type='checkbox']").check();
await desktop.locator("[data-action='archive-selected']").click();
await desktop.reload({ waitUntil: "networkidle" });
await desktop.locator("[data-view='inbox']").click();
await desktop.locator("#inbox-status-filter").selectOption("archived");
assert.match(await desktop.locator("#inbox-items").textContent(), /购买域名/);
```

Add selection, deletion, toast undo and reload assertions for the restored item.

- [ ] **Step 5: Verify and commit Inbox recovery**

Run both Node suites and browser QA. Expected: all pass.

Run: `git add prototype/index.html prototype/styles.css prototype/app.js prototype/modules/model.js prototype/modules/database.js prototype/modules/render.js prototype/tests/model.test.mjs prototype/tests/browser-qa.cjs && git commit -m "feat: add inbox organization and recovery"`

## Task 5: Implement goals, projects, milestones and evidence

**Files:**

- Modify: `prototype/index.html`
- Modify: `prototype/styles.css`
- Modify: `prototype/app.js`
- Modify: `prototype/modules/model.js`
- Modify: `prototype/modules/database.js`
- Modify: `prototype/modules/render.js`
- Modify: `prototype/tests/model.test.mjs`
- Modify: `prototype/tests/browser-qa.cjs`

- [ ] **Step 1: Write a failing unique-relation test**

Extend the `../modules/model.js` import with `relationKey`, then add:

```js
test("an item-to-goal relation has a stable unique key", () => {
  const relation = { fromId: "item-1", toId: "goal-1", toType: "goal", relationType: "supports" };
  assert.equal(relationKey(relation), "item-1:goal:goal-1:supports");
});
```

- [ ] **Step 2: Confirm it fails**

Run: `node --test prototype/tests/model.test.mjs`

Expected: red until `relationKey` is exported.

- [ ] **Step 3: Implement Goal and Project pages**

Replace `data-panel="goals"` with `#goal-list`, `#goal-detail`, `#goal-dialog`, `#project-dialog` and `#milestone-dialog`. Goals edit title, description, completion criteria, deadline and color; Projects edit title, description, one nullable primary goal, deadline and status; milestones edit title and order.

`renderGoals` calculates progress exclusively from non-deleted milestones. Render related task, note and resource evidence using Relations. `putRecords` rejects duplicate relation keys using `Error("重复关联")`. Goal and project status actions are `pause`, `resume`, `complete` and, for projects, `archive`; none delete related records.

Add `relationKey(relation)` to `prototype/modules/model.js` and use it in the database duplicate check.

- [ ] **Step 4: Add the end-to-end goal browser flow**

```js
await desktop.locator("[data-view='goals']").click();
await desktop.locator("[data-action='create-goal']").click();
await desktop.locator("#goal-title").fill("完成本地 M1");
await desktop.locator("#goal-completion-criteria").fill("三个里程碑全部完成");
await desktop.locator("#goal-form").evaluate((form) => form.requestSubmit());
await desktop.locator("[data-goal-title='完成本地 M1']").click();
await desktop.locator("[data-action='create-milestone']").click();
await desktop.locator("#milestone-title").fill("建立数据层");
await desktop.locator("#milestone-form").evaluate((form) => form.requestSubmit());
await desktop.locator("[data-action='toggle-milestone']").click();
assert.match(await desktop.locator("#goal-detail").textContent(), /100%/);
```

Create a project without a goal and assert it survives reload.

- [ ] **Step 5: Verify and commit goal evidence**

Run both Node suites and browser QA. Expected: all pass.

Run: `git add prototype/index.html prototype/styles.css prototype/app.js prototype/modules/model.js prototype/modules/database.js prototype/modules/render.js prototype/tests/model.test.mjs prototype/tests/browser-qa.cjs && git commit -m "feat: add goals projects and milestone evidence"`

## Task 6: Add Library, global search and traceable review

**Files:**

- Modify: `prototype/index.html`
- Modify: `prototype/styles.css`
- Modify: `prototype/app.js`
- Modify: `prototype/modules/model.js`
- Modify: `prototype/modules/render.js`
- Modify: `prototype/tests/model.test.mjs`
- Modify: `prototype/tests/browser-qa.cjs`

- [ ] **Step 1: Write failing search ordering test**

Extend the `../modules/model.js` import with `searchHub`, then add:

```js
test("global search returns title matches before content matches", () => {
  const results = searchHub({
    items: [
      { id: "content", kind: "note", title: "周记", content: "研究聚合台", updatedAt: "2026-08-04T12:00:00.000Z", deletedAt: null },
      { id: "title", kind: "note", title: "聚合台任务", content: "", updatedAt: "2026-08-03T12:00:00.000Z", deletedAt: null }
    ], goals: []
  }, "聚合台");
  assert.deepEqual(results.map((result) => result.id), ["title", "content"]);
});
```

- [ ] **Step 2: Confirm it fails**

Run: `node --test prototype/tests/model.test.mjs`

Expected: red until `searchHub` is complete.

- [ ] **Step 3: Implement discovery and review pages**

Replace Library with `#library-query`, `#library-kind-filter`, `#library-area-filter`, `#library-goal-filter` and `#library-items`. It only lists notes/resources; resources use the shared Item dialog with an optional URL.

Add `#search-dialog`, `#global-search-input` and `#global-search-results`. At two trimmed characters run `searchHub`; result selection switches to and opens the relevant item or goal, while Escape closes the dialog and returns focus to `.search-trigger`.

Add `searchHub(data, query)` to `prototype/modules/model.js`; it returns non-deleted Item and Goal matches, title matches before content matches, then newest update first.

Replace Review with `#review-summary` daily and weekly cards. Each aggregate retains source IDs in `data-review-source-ids`; `open-review-sources` routes to the matching filtered content list. Do not show AI-generated claims.

- [ ] **Step 4: Add the Library/search/review browser flow**

```js
await desktop.locator("[data-view='library']").click();
await desktop.locator("[data-action='create-resource']").click();
await desktop.locator("#item-title").fill("IndexedDB 资料");
await desktop.locator("#item-url").fill("https://developer.mozilla.org/");
await desktop.locator("#item-form").evaluate((form) => form.requestSubmit());
await desktop.locator(".search-trigger").click();
await desktop.locator("#global-search-input").fill("IndexedDB");
await desktop.locator("#global-search-results [data-action='open-search-result']").click();
assert.equal(await desktop.locator("[data-panel='library']").isVisible(), true);
await desktop.locator("[data-view='review']").click();
await desktop.locator("[data-action='open-review-sources']").first().click();
assert.ok(await desktop.locator("#inbox-items, #library-items").count());
```

- [ ] **Step 5: Verify and commit discovery features**

Run both Node suites and browser QA. Expected: all pass.

Run: `git add prototype/index.html prototype/styles.css prototype/app.js prototype/modules/model.js prototype/modules/render.js prototype/tests/model.test.mjs prototype/tests/browser-qa.cjs && git commit -m "feat: add library search and review"`

## Task 7: Complete settings, backup import/export and recycle bin

**Files:**

- Modify: `prototype/index.html`
- Modify: `prototype/styles.css`
- Modify: `prototype/app.js`
- Modify: `prototype/modules/model.js`
- Modify: `prototype/modules/database.js`
- Modify: `prototype/modules/render.js`
- Modify: `prototype/tests/model.test.mjs`
- Modify: `prototype/tests/browser-qa.cjs`

- [ ] **Step 1: Write failing backup shape tests**

```js
test("backups require every business store to be an array", () => {
  const stores = { items: [], goals: [], projects: [], milestones: [], relations: [], areas: [], settings: [] };
  assert.equal(validateBackup({ schemaVersion: 1, stores }).ok, true);
  assert.equal(validateBackup({ schemaVersion: 1, stores: { ...stores, items: {} } }).ok, false);
  const { relations, ...missing } = stores;
  assert.equal(validateBackup({ schemaVersion: 1, stores: missing }).ok, false);
});
```

- [ ] **Step 2: Confirm it fails**

Run: `node --test prototype/tests/model.test.mjs`

Expected: red until backup validation checks every required store.

- [ ] **Step 3: Implement settings and recovery UI**

Replace Settings with `#area-list`, `#area-dialog`, `#module-preferences`, `#backup-input`, `#import-preview`, `#import-confirm`, `#trash-list` and `#confirm-dialog`.

Areas edit name, color and order. Module preference checkboxes persist to Settings and rerender Today. Export builds a Blob URL and downloads `personal-information-hub-backup.json`. Import parses `File.text()`, validates before display, requires explicit confirmation, then uses `replaceDatabase`; errors state `导入失败，当前数据未改变`. Recycle actions restore or permanently delete. Reset and sample restoration require typed confirmation and report scope.

- [ ] **Step 4: Add settings browser checks**

```js
await desktop.locator("[data-view='settings']").click();
const downloadPromise = desktop.waitForEvent("download");
await desktop.locator("[data-action='export-data']").click();
assert.match((await downloadPromise).suggestedFilename(), /personal-information-hub-backup\.json/);
await desktop.locator("#module-preferences input[value='ai-digest']").uncheck();
await desktop.reload({ waitUntil: "networkidle" });
assert.equal(await desktop.locator("#ai-digest").isVisible(), false);
```

Use `setInputFiles` with malformed JSON and assert `#import-preview` reports an error without changing the visible task count. Restore a trash item and assert it remains after reload.

- [ ] **Step 5: Verify and commit settings**

Run both Node suites and browser QA. Expected: all pass.

Run: `git add prototype/index.html prototype/styles.css prototype/app.js prototype/modules/model.js prototype/modules/database.js prototype/modules/render.js prototype/tests/model.test.mjs prototype/tests/browser-qa.cjs && git commit -m "feat: add local backup settings and recycle bin"`

## Task 8: Finalize accessibility, responsive QA, artifacts and documentation

**Files:**

- Modify: `prototype/index.html`
- Modify: `prototype/styles.css`
- Modify: `prototype/app.js`
- Modify: `prototype/tests/prototype.test.mjs`
- Modify: `prototype/tests/browser-qa.cjs`
- Create: `prototype/README.md`
- Modify: `prototype/artifacts/personal-information-hub-today.png`
- Modify: `prototype/artifacts/personal-information-hub-mobile.png`

- [ ] **Step 1: Add failing static accessibility contract**

```js
test("local M1 exposes working panels, status and destructive confirmation", () => {
  for (const id of ["app-status", "inbox-items", "goal-list", "library-items", "review-summary", "module-preferences", "trash-list"]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /id="confirm-dialog"/);
  assert.match(html, /aria-live="polite"/);
});
```

- [ ] **Step 2: Confirm static contract fails**

Run: `node --test prototype/tests/prototype.test.mjs`

Expected: red until all final stable hooks exist.

- [ ] **Step 3: Finish responsive and keyboard behaviour**

Implement the stable hooks, visible keyboard focus, dialog focus return, Escape search close and text-based save/error status. At `max-width: 820px`, make new dialogs bottom drawers; wrap filters without horizontal overflow; keep touch targets at least 44 px; retain bottom navigation visibility. Respect `prefers-reduced-motion` for all new transitions.

- [ ] **Step 4: Regenerate browser artifacts and inspect them**

Expand browser QA to run all earlier flows at 1440×1000 and 390×844, assert no horizontal overflow, mobile bottom navigation visibility and focus return after search Escape. Keep deterministic captures:

```js
await desktop.screenshot({ path: artifactPath, fullPage: false });
await mobile.screenshot({ path: mobileArtifactPath, fullPage: false });
```

- [ ] **Step 5: Add run and backup documentation**

Create `prototype/README.md` with local serving, storage and test instructions:

```markdown
# 个人信息聚合台 · 本地 M1

## 本地运行

python3 -m http.server 4173 --directory prototype

打开 http://127.0.0.1:4173。

## 数据

数据保存在当前浏览器的 IndexedDB 数据库 `personal-information-hub`。清除该站点的浏览器数据会删除本地内容，请先通过“设置 → 导出数据”保存 JSON 备份。

## 测试

node --test prototype/tests/model.test.mjs prototype/tests/prototype.test.mjs
```

Document the Playwright command, seven backup stores, restore procedure and exclusions: AI, historical file import, account and cloud sync.

- [ ] **Step 6: Run final verification and commit release artifacts**

Run:

```bash
node --test prototype/tests/model.test.mjs prototype/tests/prototype.test.mjs
```

Expected: 0 failures.

Run the static-server Playwright command. Expected: all M1 scenarios pass with no browser errors and regenerated desktop/mobile screenshots.

Run: `git diff --check`

Expected: no output.

Inspect the artifacts: the bright black/white/green A theme remains intact, new controls do not overlap or clip, and mobile navigation is fully visible.

Run: `git add prototype/index.html prototype/styles.css prototype/app.js prototype/modules prototype/tests prototype/README.md prototype/artifacts && git commit -m "test: verify local hub m1"`

## Spec coverage review

| Requirement | Tasks |
|---|---|
| IndexedDB, deterministic seed and transactions | 1–2 |
| Today, capture, task lifecycle and reload durability | 3 |
| Inbox editing, batches, soft delete and undo | 4 |
| Goals, projects, milestones and evidence | 5 |
| Notes, links, local search and traceable reviews | 6 |
| Areas, preferences, backup, import, recycle and reset | 7 |
| Mobile, accessibility, tests, screenshots and docs | 8 |
| AI, historical import, accounts and sync excluded | Header and Task 8 documentation |

## Plan self-review

- All approved M1 requirements map to a task; excluded capabilities are not introduced.
- Cross-task vocabulary is consistent: Items, Goals, Projects, Milestones, Relations, Areas and Settings; stores use lowercase plural names.
- Every mutation has a red/green test path, including browser reload persistence and recoverable destructive actions.
- Import validation happens before its replacement transaction; user text is escaped before rendering.
