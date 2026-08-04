import { createGoal, createItem, createMilestone, createProject, createRelation } from "./model.js";

export function createSeedData(now = new Date().toISOString()) {
  const day = now.slice(0, 10);
  const hubGoal = createGoal({
    id: "goal-hub",
    title: "个人信息聚合台",
    description: "把记录、任务和资料放进同一个可回顾的系统。",
    completionCriteria: "完成本地 M1 并连续使用一周",
    now
  });
  const runGoal = createGoal({
    id: "goal-run",
    title: "恢复跑步习惯",
    description: "保持轻松、稳定、可持续的跑步节奏。",
    completionCriteria: "连续四周每周完成三次轻松跑",
    color: "blue",
    now
  });
  const project = createProject({
    id: "project-m1",
    title: "本地 M1 原型",
    description: "从可点击原型走向可以持续记录的本地应用。",
    goalId: hubGoal.id,
    now
  });
  const milestones = [
    createMilestone({ id: "milestone-shell", goalId: hubGoal.id, title: "完成首页结构", done: true, order: 1, now }),
    createMilestone({ id: "milestone-data", goalId: hubGoal.id, title: "建立本地数据层", done: false, order: 2, now }),
    createMilestone({ id: "milestone-review", goalId: hubGoal.id, title: "完成真实使用验收", done: false, order: 3, now })
  ];
  const items = [
    createItem({ id: "task-brief", kind: "task", title: "整理首页信息层级", content: "把今天最重要的行动放在第一屏。", status: "done", completedAt: `${day}T08:50:00.000Z`, scheduledAt: `${day}T08:30:00.000Z`, now }),
    createItem({ id: "task-m1", kind: "task", title: "完成本地 M1 数据层", content: "让任务、目标与收件箱在刷新后仍然存在。", scheduledAt: `${day}T10:30:00.000Z`, now }),
    createItem({ id: "task-run", kind: "task", title: "晚间轻松跑", content: "保持舒适节奏，不追求配速。", scheduledAt: `${day}T19:00:00.000Z`, now }),
    createItem({ id: "note-research", kind: "note", title: "信息聚合的关键", content: "先保存，再整理；今天只做能推动目标的下一步。", now }),
    createItem({ id: "note-review", kind: "note", title: "周回顾提醒", content: "周末看一次收件箱积压和反复延期的任务。", now }),
    createItem({ id: "resource-indexeddb", kind: "resource", title: "IndexedDB 本地存储资料", content: "浏览器原生的本地结构化数据能力。", url: "https://developer.mozilla.org/docs/Web/API/IndexedDB_API", status: "filed", now })
  ];
  const areas = [
    { id: "area-research", name: "研究", color: "blue", order: 1, deletedAt: null },
    { id: "area-health", name: "健康", color: "green", order: 2, deletedAt: null },
    { id: "area-life", name: "生活", color: "amber", order: 3, deletedAt: null }
  ];
  const relations = [
    createRelation({ id: "rel-task-m1", fromId: "task-m1", toId: project.id, toType: "project", relationType: "supports", now }),
    createRelation({ id: "rel-task-m1-goal", fromId: "task-m1", toId: hubGoal.id, toType: "goal", relationType: "supports", now }),
    createRelation({ id: "rel-brief-goal", fromId: "task-brief", toId: hubGoal.id, toType: "goal", relationType: "supports", now }),
    createRelation({ id: "rel-run-goal", fromId: "task-run", toId: runGoal.id, toType: "goal", relationType: "supports", now }),
    createRelation({ id: "rel-research-goal", fromId: "note-research", toId: hubGoal.id, toType: "goal", relationType: "references", now }),
    createRelation({ id: "rel-resource-project", fromId: "resource-indexeddb", toId: project.id, toType: "project", relationType: "references", now })
  ];
  items[0].areaId = "area-research";
  items[1].areaId = "area-research";
  items[2].areaId = "area-health";
  items[3].areaId = "area-research";
  items[4].areaId = "area-life";
  items[5].areaId = "area-research";
  const settings = [
    { id: "visible-modules", value: ["timeline", "tasks", "goals", "digest", "inbox"] },
    { id: "module-order", value: ["timeline", "tasks", "goals", "digest", "inbox"] },
    { id: "default-capture-type", value: "note" },
    { id: "last-view", value: "today" }
  ];
  return { items, goals: [hubGoal, runGoal], projects: [project], milestones, relations, areas, settings };
}
