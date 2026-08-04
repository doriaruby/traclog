# Flomo Green Theme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Apply the approved A color direction and a fully sans-serif font stack to the existing personal information hub prototype without changing its layout or behavior.

**Architecture:** Keep the existing HTML and JavaScript untouched. Update the centralized CSS tokens and the small set of hard-coded surface colors, protect the choice with static tests, then extend browser QA to assert the rendered theme before regenerating deterministic desktop and mobile screenshots.

**Tech Stack:** CSS3, Node.js built-in test runner, Playwright with local Google Chrome.

---

## File Map

- `prototype/styles.css`: replace typography and palette tokens; normalize remaining hard-coded warm surfaces to the approved green/white system.
- `prototype/tests/prototype.test.mjs`: enforce exact approved tokens and prevent serif fonts from returning.
- `prototype/tests/browser-qa.cjs`: verify rendered CSS variables and font family before interaction QA and screenshot export.
- `prototype/artifacts/personal-information-hub-today.png`: regenerated 1440 × 1000 desktop screenshot.
- `prototype/artifacts/personal-information-hub-mobile.png`: regenerated 390 × 844 mobile screenshot.

### Task 1: Protect and apply the theme tokens

**Files:**
- Modify: `prototype/tests/prototype.test.mjs:26-31`
- Modify: `prototype/styles.css:1-67`
- Modify: `prototype/styles.css` selectors for sidebar, topbar, brand, buttons, event surfaces, digest and dialog

- [ ] **Step 1: Add the failing theme contract test**

Append this test to `prototype/tests/prototype.test.mjs`:

```js
test("theme matches the approved flomo green palette and uses no serif fonts", () => {
  const requiredTokens = [
    ["canvas", "#f5f7f6"],
    ["surface-solid", "#fff"],
    ["ink", "#24282b"],
    ["sage", "#2dcc78"],
    ["sage-dark", "#179e56"],
    ["sage-soft", "#dff8e9"],
    ["amber", "#f4b83f"],
    ["terracotta", "#f27764"],
    ["blue", "#4d7df3"]
  ];

  for (const [token, value] of requiredTokens) {
    assert.match(css, new RegExp(`--${token}:\\s*${value}`, "i"));
  }
  assert.doesNotMatch(css, /Songti SC|STSong|Noto Serif CJK SC|,\s*serif/);
  assert.match(css, /--display-font:\s*"PingFang SC",\s*"Avenir Next",\s*sans-serif/);
});
```

- [ ] **Step 2: Run the test and verify it fails**

Run: `node --test prototype/tests/prototype.test.mjs`

Expected: 6 tests pass and the new theme test fails on `--canvas: #f5f7f6`.

- [ ] **Step 3: Replace the root theme and font tokens**

Replace the token declarations at the top of `prototype/styles.css` with:

```css
:root {
  --canvas: #f5f7f6;
  --canvas-deep: #e9eeeb;
  --surface: rgba(255, 255, 255, 0.96);
  --surface-solid: #fff;
  --surface-soft: #f5f8f6;
  --ink: #24282b;
  --ink-soft: #48504c;
  --muted: #7f8883;
  --faint: #a7ada9;
  --line: rgba(47, 70, 58, 0.12);
  --line-strong: rgba(47, 70, 58, 0.2);
  --sage: #2dcc78;
  --sage-dark: #179e56;
  --sage-soft: #dff8e9;
  --sage-wash: #effbf4;
  --amber: #f4b83f;
  --amber-soft: #fff3d7;
  --terracotta: #f27764;
  --terracotta-soft: #ffe7e1;
  --blue: #4d7df3;
  --blue-soft: #e8efff;
  --shadow-sm: 0 8px 24px rgba(36, 40, 43, 0.045);
  --shadow-md: 0 18px 50px rgba(36, 40, 43, 0.08);
  --radius-sm: 10px;
  --radius-md: 16px;
  --radius-lg: 20px;
  --radius-xl: 28px;
  --sidebar-width: 248px;
  --display-font: "PingFang SC", "Avenir Next", sans-serif;
  --body-font: "Avenir Next", "PingFang SC", sans-serif;
}
```

- [ ] **Step 4: Replace the remaining warm hard-coded surfaces**

Make these exact style changes in `prototype/styles.css`:

```css
body {
  background:
    radial-gradient(circle at 90% 4%, rgba(45, 204, 120, 0.13), transparent 26%),
    radial-gradient(circle at 14% 100%, rgba(77, 125, 243, 0.06), transparent 26%),
    var(--canvas);
}

.sidebar {
  background: rgba(250, 252, 251, 0.94);
}

.brand-mark {
  background: var(--sage-soft);
  color: var(--sage-dark);
}

.topbar {
  background: linear-gradient(to bottom, rgba(245, 247, 246, 0.97) 68%, rgba(245, 247, 246, 0));
}

.day-focus {
  background: linear-gradient(125deg, rgba(223, 248, 233, 0.94), rgba(255, 255, 255, 0.78));
}

.primary-button,
.ai-title > span {
  background: var(--ink);
}

.primary-button:hover {
  background: #15191b;
}

.event-block,
.goal-stats span {
  background: var(--surface-soft);
}

.event-soft {
  background: rgba(245, 248, 246, 0.75);
}

.event-sage {
  background: linear-gradient(100deg, var(--sage-soft), var(--sage-wash));
}

.event-blue {
  background: var(--blue-soft);
}

.event-warm {
  background: var(--amber-soft);
}

.digest-card {
  background:
    radial-gradient(circle at 100% 0%, rgba(45, 204, 120, 0.12), transparent 35%),
    var(--surface);
}

.capture-dialog {
  background: var(--surface-solid);
}

.toast {
  background: var(--ink);
}
```

Update the mobile sidebar background to `rgba(250, 252, 251, 0.96)`. Leave all dimensions, grid declarations, radii, breakpoints and transition timings unchanged.

- [ ] **Step 5: Run static tests and diff validation**

Run: `node --test prototype/tests/prototype.test.mjs`

Expected: 7 tests pass and 0 fail.

Run: `git diff --check`

Expected: no output and exit code 0.

- [ ] **Step 6: Commit the theme implementation**

```bash
git add prototype/styles.css prototype/tests/prototype.test.mjs
git commit -m "feat: apply flomo green theme"
```

### Task 2: Verify rendered theme and regenerate artifacts

**Files:**
- Modify: `prototype/tests/browser-qa.cjs:51-55`
- Modify: `prototype/artifacts/personal-information-hub-today.png`
- Modify: `prototype/artifacts/personal-information-hub-mobile.png`

- [ ] **Step 1: Add rendered-theme assertions**

After the desktop page reaches `networkidle`, add:

```js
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
```

- [ ] **Step 2: Run browser QA and regenerate both screenshots**

Run:

```bash
NODE_PATH=/Users/doria/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules \
python3 /Users/doria/.codex/skills/webapp-testing/scripts/with_server.py \
  --server "python3 -m http.server 4173 --directory prototype" \
  --port 4173 \
  -- node prototype/tests/browser-qa.cjs
```

Expected: `Browser QA passed: desktop 1440x1000, mobile 390x844, interactions and screenshot verified.`

- [ ] **Step 3: Inspect both screenshots**

Inspect `prototype/artifacts/personal-information-hub-today.png` and `prototype/artifacts/personal-information-hub-mobile.png`. Confirm the original layout is unchanged, all visible headings are sans-serif, green is the dominant accent, text remains readable, and no card or mobile navigation overlaps.

- [ ] **Step 4: Run final static verification**

Run: `node --test prototype/tests/prototype.test.mjs`

Expected: 7 tests pass and 0 fail.

Run: `git diff --check`

Expected: no output and exit code 0.

- [ ] **Step 5: Commit deterministic screenshots and browser assertions**

```bash
git add prototype/tests/browser-qa.cjs prototype/artifacts/personal-information-hub-today.png prototype/artifacts/personal-information-hub-mobile.png
git commit -m "test: verify flomo green theme"
```
