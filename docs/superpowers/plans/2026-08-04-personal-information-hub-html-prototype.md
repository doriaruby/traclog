# Personal Information Hub HTML Prototype Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a polished, responsive, interactive HTML prototype of the personal information hub's desktop “Today” page and export a screenshot for review.

**Architecture:** Use a dependency-free static front end with semantic HTML, one focused CSS file, and one ES module for prototype interactions. Keep all sample data local and hard-coded; the prototype validates layout, information hierarchy, and interaction feel rather than persistence, AI, import, or sync behavior.

**Tech Stack:** HTML5, CSS3, vanilla JavaScript ES modules, Node.js built-in test runner, local static HTTP server.

---

## File Map

- `prototype/index.html`: semantic page structure, Chinese sample copy, inline SVG icon symbols, dialogs and accessible labels.
- `prototype/styles.css`: design tokens, desktop dashboard grid, card styling, motion and mobile responsive rules.
- `prototype/app.js`: task completion, view switching, quick-capture dialog, module menu and computed progress.
- `prototype/tests/prototype.test.mjs`: structure and pure-state tests using `node:test` without third-party dependencies.
- `prototype/artifacts/personal-information-hub-today.png`: browser-rendered 1440 px prototype screenshot.

### Task 1: Create the semantic dashboard shell

**Files:**
- Create: `prototype/index.html`
- Create: `prototype/tests/prototype.test.mjs`

- [ ] **Step 1: Write the failing structure test**

Create `prototype/tests/prototype.test.mjs` with Node built-in assertions that read `prototype/index.html` and require these stable hooks:

```js
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");

test("dashboard exposes the six primary navigation destinations", () => {
  for (const id of ["today", "inbox", "goals", "library", "review", "settings"]) {
    assert.match(html, new RegExp(`data-view="${id}"`));
  }
});

test("today view contains the agreed core modules", () => {
  for (const id of ["day-timeline", "today-tasks", "goal-momentum", "inbox-preview", "ai-digest"]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
});

test("quick capture is an accessible dialog", () => {
  assert.match(html, /<dialog[^>]+id="capture-dialog"/);
  assert.match(html, /aria-labelledby="capture-title"/);
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `node --test prototype/tests/prototype.test.mjs`

Expected: FAIL with `ENOENT` for `prototype/index.html`.

- [ ] **Step 3: Create the complete HTML structure**

Create `prototype/index.html` with:

- a 248 px desktop sidebar containing identity, six navigation buttons and sync status;
- a top bar with date, search, notification, avatar and quick-capture trigger;
- a greeting block summarizing today's focus;
- compact metric cards for schedule, tasks, focus and inbox;
- `#day-timeline`, `#today-tasks`, `#goal-momentum`, `#inbox-preview`, and `#ai-digest` sections;
- three realistic task rows connected to “个人信息聚合台” and “恢复跑步习惯” goals;
- a quick-capture `<dialog>` with type chips, textarea, target selector and save/cancel controls;
- a shared inline SVG symbol sprite so no external icon library or image request is required;
- `<script type="module" src="./app.js"></script>` and `<link rel="stylesheet" href="./styles.css">`.

Use direct Chinese UI copy. Do not insert placeholder text, empty cards, fake charts, or non-functional buttons without a disabled state.

- [ ] **Step 4: Run the structure tests**

Run: `node --test prototype/tests/prototype.test.mjs`

Expected: 3 tests pass.

- [ ] **Step 5: Commit the semantic shell**

```bash
git add prototype/index.html prototype/tests/prototype.test.mjs
git commit -m "feat: scaffold personal hub prototype"
```

### Task 2: Apply the visual system and responsive layout

**Files:**
- Create: `prototype/styles.css`
- Modify: `prototype/tests/prototype.test.mjs`

- [ ] **Step 1: Add a failing visual-contract test**

Append a test that reads `prototype/styles.css` and asserts the presence of the agreed design tokens and breakpoints:

```js
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

test("visual system defines required tokens and responsive breakpoint", () => {
  for (const token of ["--canvas", "--surface", "--ink", "--muted", "--sage", "--amber", "--radius-xl"]) {
    assert.match(css, new RegExp(token));
  }
  assert.match(css, /@media\s*\(max-width:\s*820px\)/);
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `node --test prototype/tests/prototype.test.mjs`

Expected: FAIL with `ENOENT` for `prototype/styles.css`.

- [ ] **Step 3: Implement the complete CSS theme**

Create `prototype/styles.css` using:

- warm ivory canvas `#f4f1e9`, white translucent surfaces and deep olive ink;
- sage green `#647b62` as the main action color and amber for attention states;
- system Chinese font stack with clear 12/14/16/20/30 px hierarchy;
- restrained shadows, 1 px warm borders, 18–28 px radii and generous spacing;
- a two-column main grid where timeline/tasks take priority over insight cards;
- data bars and progress rings built with CSS rather than canvas;
- hover, focus-visible and pressed states for every interactive control;
- 150–220 ms motion and a `prefers-reduced-motion` override;
- at `max-width: 1100px`, a compact sidebar and single-column secondary content;
- at `max-width: 820px`, a bottom navigation, single-column cards, hidden desktop-only controls and touch-safe 44 px targets.

Keep the visual tone calm, editorial and useful. Use the supplied botanical dashboard only as a mood reference; do not reproduce its illustration-heavy density.

- [ ] **Step 4: Run the visual-contract tests**

Run: `node --test prototype/tests/prototype.test.mjs`

Expected: 4 tests pass.

- [ ] **Step 5: Commit the visual system**

```bash
git add prototype/styles.css prototype/tests/prototype.test.mjs
git commit -m "feat: style responsive today dashboard"
```

### Task 3: Add prototype interactions

**Files:**
- Create: `prototype/app.js`
- Modify: `prototype/tests/prototype.test.mjs`

- [ ] **Step 1: Add failing pure-state tests**

Append tests for exported state helpers:

```js
import { computeTaskSummary, toggleTaskState, createCaptureItem } from "../app.js";

test("task completion updates summary deterministically", () => {
  const tasks = [{ id: "a", done: true }, { id: "b", done: false }, { id: "c", done: false }];
  assert.deepEqual(computeTaskSummary(tasks), { done: 1, total: 3, percent: 33 });
  assert.deepEqual(computeTaskSummary(toggleTaskState(tasks, "b")), { done: 2, total: 3, percent: 67 });
});

test("quick capture trims input and preserves target", () => {
  assert.deepEqual(createCaptureItem("  整理访谈笔记  ", "note", "hub"), {
    title: "整理访谈笔记",
    type: "note",
    target: "hub",
    status: "inbox"
  });
});
```

- [ ] **Step 2: Run the tests and verify they fail**

Run: `node --test prototype/tests/prototype.test.mjs`

Expected: FAIL because `prototype/app.js` does not exist.

- [ ] **Step 3: Implement state helpers and DOM behavior**

Create `prototype/app.js` with these exact exports:

```js
export function computeTaskSummary(tasks) {
  const done = tasks.filter((task) => task.done).length;
  const total = tasks.length;
  return { done, total, percent: total ? Math.round((done / total) * 100) : 0 };
}

export function toggleTaskState(tasks, id) {
  return tasks.map((task) => task.id === id ? { ...task, done: !task.done } : task);
}

export function createCaptureItem(title, type, target) {
  return { title: title.trim(), type, target, status: "inbox" };
}
```

Below the helpers, guard browser-only setup with `if (typeof document !== "undefined")`. Implement:

- nav button selection with active label updates while keeping non-Today pages as clearly marked preview states;
- task checkbox toggling, completed styling, numeric count and progress bar updates;
- “快速记录” dialog open, close, Escape and submit behavior;
- capture type-chip selection and a non-blocking success toast;
- inserting the newly captured item at the top of the inbox preview;
- goal filter chips that switch the visible goal activity details;
- module overflow menu that can hide a card and a toast action that restores it.

No interaction may trigger navigation, reload the page, or persist fake data after refresh.

- [ ] **Step 4: Run all state and structure tests**

Run: `node --test prototype/tests/prototype.test.mjs`

Expected: 6 tests pass.

- [ ] **Step 5: Commit the interactions**

```bash
git add prototype/app.js prototype/tests/prototype.test.mjs
git commit -m "feat: add dashboard prototype interactions"
```

### Task 4: Render, inspect and export the prototype

**Files:**
- Create: `prototype/artifacts/personal-information-hub-today.png`
- Modify if visual issues are found: `prototype/index.html`
- Modify if visual issues are found: `prototype/styles.css`
- Modify if behavior issues are found: `prototype/app.js`

- [ ] **Step 1: Run automated checks**

Run: `node --test prototype/tests/prototype.test.mjs`

Expected: all 6 tests pass with zero failures.

- [ ] **Step 2: Start the static server**

Run: `python3 -m http.server 4173 --directory prototype`

Expected: server listens at `http://127.0.0.1:4173`.

- [ ] **Step 3: Inspect the 1440 px desktop render**

Open `http://127.0.0.1:4173` at 1440 × 1000 and verify:

- no horizontal overflow, clipped labels or overlapping cards;
- the eye reads greeting, timeline/tasks, then goal and AI insight cards;
- the viewport shows useful content without reproducing the reference image's density;
- quick capture, checkbox, goal filter and module restore interactions work;
- keyboard focus is visible and the dialog can be closed with Escape.

- [ ] **Step 4: Inspect the 390 px mobile render**

Resize to 390 × 844 and verify single-column content, bottom navigation, 44 px touch targets, readable cards and no horizontal overflow.

- [ ] **Step 5: Fix discovered issues and rerun checks**

After any correction, run:

```bash
node --test prototype/tests/prototype.test.mjs
```

Expected: all 6 tests still pass.

- [ ] **Step 6: Export the final screenshot**

Capture the desktop page at 1440 × 1000 as `prototype/artifacts/personal-information-hub-today.png`.

- [ ] **Step 7: Commit verification artifacts**

```bash
git add prototype/index.html prototype/styles.css prototype/app.js prototype/tests/prototype.test.mjs prototype/artifacts/personal-information-hub-today.png
git commit -m "test: verify personal hub prototype"
```
