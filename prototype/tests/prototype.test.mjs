import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { computeTaskSummary, toggleTaskState, createCaptureItem } from "../app.js";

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

test("local M1 exposes working panels, status and destructive confirmation", () => {
  for (const id of ["app-status", "inbox-items", "goal-list", "library-items", "review-summary", "module-preferences", "trash-list"]) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /id="search-dialog"/);
  assert.match(html, /aria-live="polite"/);
});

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
