import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
const css = await readFile(new URL("../styles.css", import.meta.url), "utf8");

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

test("visual system defines required tokens and responsive breakpoint", () => {
  for (const token of ["--canvas", "--surface", "--ink", "--muted", "--sage", "--amber", "--radius-xl"]) {
    assert.match(css, new RegExp(token));
  }
  assert.match(css, /@media\s*\(max-width:\s*820px\)/);
});
