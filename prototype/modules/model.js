export const SCHEMA_VERSION = 1;

const ITEM_KINDS = new Set(["task", "note", "resource"]);
const ITEM_STATUSES = new Set(["open", "done", "archived", "inbox", "filed"]);

function makeId(prefix) {
  if (globalThis.crypto?.randomUUID) return `${prefix}-${globalThis.crypto.randomUUID()}`;
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function asNow(value) {
  return value || new Date().toISOString();
}

function requiredTitle(title) {
  const normalized = String(title ?? "").trim();
  if (!normalized) throw new Error("标题不能为空");
  return normalized;
}

export function createItem(input = {}) {
  const kind = input.kind || "note";
  if (!ITEM_KINDS.has(kind)) throw new Error("内容类型无效");
  const now = asNow(input.now);
  const status = input.status || (kind === "task" ? "open" : "inbox");
  if (!ITEM_STATUSES.has(status)) throw new Error("内容状态无效");
  return {
    id: input.id || makeId("item"),
    kind,
    title: requiredTitle(input.title),
    content: String(input.content ?? ""),
    status,
    scheduledAt: input.scheduledAt || null,
    completedAt: input.completedAt || null,
    source: input.source || "manual",
    areaId: input.areaId || null,
    url: String(input.url ?? ""),
    createdAt: input.createdAt || now,
    updatedAt: input.updatedAt || now,
    deletedAt: input.deletedAt || null
  };
}

export function createGoal(input = {}) {
  const now = asNow(input.now);
  const status = input.status || "active";
  if (!["active", "paused", "done"].includes(status)) throw new Error("目标状态无效");
  return {
    id: input.id || makeId("goal"),
    title: requiredTitle(input.title),
    description: String(input.description ?? ""),
    completionCriteria: String(input.completionCriteria ?? ""),
    deadline: input.deadline || null,
    color: input.color || "sage",
    status,
    createdAt: input.createdAt || now,
    updatedAt: input.updatedAt || now,
    deletedAt: input.deletedAt || null
  };
}

export function createProject(input = {}) {
  const now = asNow(input.now);
  const status = input.status || "active";
  if (!["active", "paused", "done", "archived"].includes(status)) throw new Error("项目状态无效");
  return {
    id: input.id || makeId("project"),
    title: requiredTitle(input.title),
    description: String(input.description ?? ""),
    goalId: input.goalId || null,
    deadline: input.deadline || null,
    status,
    createdAt: input.createdAt || now,
    updatedAt: input.updatedAt || now,
    deletedAt: input.deletedAt || null
  };
}

export function createMilestone(input = {}) {
  const now = asNow(input.now);
  return {
    id: input.id || makeId("milestone"),
    goalId: requiredTitle(input.goalId),
    title: requiredTitle(input.title),
    done: Boolean(input.done),
    order: Number.isFinite(input.order) ? input.order : 0,
    createdAt: input.createdAt || now,
    updatedAt: input.updatedAt || now,
    deletedAt: input.deletedAt || null
  };
}

export function relationKey(relation) {
  return `${relation.fromId}:${relation.toType}:${relation.toId}:${relation.relationType || "supports"}`;
}

export function createRelation(input = {}) {
  if (input.fromType && input.fromType !== "item") throw new Error("关联来源无效");
  if (!["goal", "project"].includes(input.toType)) throw new Error("关联目标无效");
  const now = asNow(input.now);
  return {
    id: input.id || relationKey(input),
    fromId: requiredTitle(input.fromId),
    fromType: "item",
    toId: requiredTitle(input.toId),
    toType: input.toType,
    relationType: input.relationType || "supports",
    createdAt: input.createdAt || now
  };
}

export function calculateGoalProgress(milestones) {
  const valid = (milestones || []).filter((milestone) => !milestone.deletedAt);
  if (!valid.length) return 0;
  return Math.round((valid.filter((milestone) => milestone.done).length / valid.length) * 100);
}

export function filterItems(items, relations, filters = {}) {
  const query = String(filters.query || "").trim().toLocaleLowerCase();
  const relationRows = relations || [];
  return (items || []).filter((item) => {
    if (item.deletedAt) return false;
    if (filters.kind && filters.kind !== "all" && item.kind !== filters.kind) return false;
    if (filters.status && filters.status !== "all" && item.status !== filters.status) return false;
    if (filters.areaId && filters.areaId !== "all" && item.areaId !== filters.areaId) return false;
    if (filters.goalId && filters.goalId !== "all" && !relationRows.some((relation) => (
      relation.fromId === item.id && relation.toId === filters.goalId && relation.toType === "goal"
    ))) return false;
    if (!query) return true;
    return `${item.title || ""}\n${item.content || ""}`.toLocaleLowerCase().includes(query);
  });
}

function sameDate(left, right) {
  return left && right && new Date(left).toISOString().slice(0, 10) === new Date(right).toISOString().slice(0, 10);
}

function withinLastWeek(value, now) {
  if (!value) return false;
  const timestamp = new Date(value).getTime();
  const end = new Date(now).getTime();
  return timestamp <= end && timestamp >= end - (7 * 24 * 60 * 60 * 1000);
}

export function completeTask(task, now = new Date().toISOString()) {
  if (task.kind && task.kind !== "task") throw new Error("只有任务可以完成");
  return { ...task, status: "done", completedAt: now, updatedAt: now };
}

export function reopenTask(task, now = new Date().toISOString()) {
  if (task.kind && task.kind !== "task") throw new Error("只有任务可以恢复");
  return { ...task, status: "open", completedAt: null, updatedAt: now };
}

export function getTodayItems(items, now = new Date().toISOString()) {
  const tasks = (items || []).filter((item) => item.kind === "task" && !item.deletedAt);
  return {
    timeline: tasks
      .filter((item) => sameDate(item.scheduledAt, now))
      .sort((left, right) => new Date(left.scheduledAt) - new Date(right.scheduledAt)),
    later: tasks
      .filter((item) => !item.scheduledAt && item.status !== "done")
      .sort((left, right) => new Date(left.createdAt || 0) - new Date(right.createdAt || 0))
  };
}

export function markDeleted(record, now = new Date().toISOString()) {
  return { ...record, deletedAt: now, updatedAt: now };
}

export function searchHub(data, query) {
  const needle = String(query || "").trim().toLocaleLowerCase();
  if (needle.length < 2) return [];
  const itemMatches = (data.items || []).filter((item) => !item.deletedAt && `${item.title || ""}\n${item.content || ""}`.toLocaleLowerCase().includes(needle)).map((item) => ({ ...item, resultType: "item", titleMatch: String(item.title || "").toLocaleLowerCase().includes(needle) }));
  const goalMatches = (data.goals || []).filter((goal) => !goal.deletedAt && `${goal.title || ""}\n${goal.description || ""}`.toLocaleLowerCase().includes(needle)).map((goal) => ({ ...goal, resultType: "goal", titleMatch: String(goal.title || "").toLocaleLowerCase().includes(needle) }));
  return [...itemMatches, ...goalMatches].sort((left, right) => Number(right.titleMatch) - Number(left.titleMatch) || new Date(right.updatedAt || 0) - new Date(left.updatedAt || 0));
}

export function summarizeReview(items, now = new Date().toISOString()) {
  const active = (items || []).filter((item) => !item.deletedAt);
  const today = active.filter((item) => sameDate(item.createdAt, now) || sameDate(item.completedAt, now));
  const week = active.filter((item) => withinLastWeek(item.createdAt, now) || withinLastWeek(item.completedAt, now));
  const summarize = (rows) => ({
    completedTasks: rows.filter((item) => item.kind === "task" && item.status === "done" && sameDate(item.completedAt, now)).length,
    newItems: rows.filter((item) => sameDate(item.createdAt, now)).length,
    inboxItems: rows.filter((item) => item.status === "inbox").length,
    openTasks: rows.filter((item) => item.kind === "task" && item.status === "open").length
  });
  return {
    today: summarize(today),
    week: summarize(week),
    sources: { today: today.map((item) => item.id), week: week.map((item) => item.id) }
  };
}

export function validateBackup(value) {
  const requiredStores = ["items", "goals", "projects", "milestones", "relations", "areas", "settings"];
  if (!value || value.schemaVersion !== SCHEMA_VERSION) {
    return { ok: false, error: "备份版本不受支持" };
  }
  if (!value.stores || requiredStores.some((store) => !Array.isArray(value.stores[store]))) {
    return { ok: false, error: "备份数据结构不完整" };
  }
  return { ok: true };
}
