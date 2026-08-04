import test from "node:test";
import assert from "node:assert/strict";
import {
  createItem, createGoal, createProject, createMilestone,
  calculateGoalProgress, filterItems, summarizeReview, validateBackup,
  completeTask, reopenTask, getTodayItems
} from "../modules/model.js";
import { createSeedData } from "../modules/seed.js";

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

test("seed data contains the local hub's core collections", () => {
  const seed = createSeedData("2026-08-04T09:00:00.000Z");
  for (const store of ["items", "goals", "projects", "milestones", "relations", "areas", "settings"]) {
    assert.ok(seed[store].length > 0, `${store} should not be empty`);
  }
  assert.equal(seed.items.filter((item) => item.kind === "task").length, 3);
});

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
