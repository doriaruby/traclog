import { calculateGoalProgress, getTodayItems } from "./model.js";

export function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function formatTime(value) {
  if (!value) return "稍后";
  const rawTime = String(value).match(/T(\d{2}:\d{2})/);
  return rawTime ? rawTime[1] : new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
}

function formatRelative(value) {
  if (!value) return "刚刚";
  const date = new Date(value);
  const today = new Date();
  if (date.toDateString() === today.toDateString()) return "今天";
  return new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric" }).format(date);
}

function goalForItem(item, data) {
  const relation = data.relations.find((candidate) => candidate.fromId === item.id && candidate.toType === "goal");
  return data.goals.find((goal) => goal.id === relation?.toId);
}

function taskRow(task, data) {
  const goal = goalForItem(task, data);
  const goalName = goal?.title || "未关联目标";
  return `
    <label class="task-row${task.status === "done" ? " is-done" : ""}" data-task-id="${escapeHtml(task.id)}" data-item-title="${escapeHtml(task.title)}">
      <input type="checkbox" data-action="toggle-task" ${task.status === "done" ? "checked" : ""}>
      <span class="custom-check"><svg><use href="#icon-check"></use></svg></span>
      <span class="task-copy"><strong>${escapeHtml(task.title)}</strong><small><i class="tag-dot ${goal?.color === "blue" ? "blue" : "green"}"></i> ${escapeHtml(goalName)}</small></span>
      <span class="task-time">${escapeHtml(formatTime(task.scheduledAt))}</span>
    </label>`;
}

function timelineSlot(task) {
  const done = task.status === "done";
  return `
    <div class="time-slot${done ? " is-complete" : ""}" data-item-title="${escapeHtml(task.title)}">
      <time>${escapeHtml(formatTime(task.scheduledAt))}</time><span class="time-node"></span>
      <div class="event-block ${done ? "event-soft" : "event-sage"}"><strong>${escapeHtml(task.title)}</strong><span>${escapeHtml(task.content || "今日计划任务")}</span></div>
      <span class="event-status">${done ? '<svg><use href="#icon-check"></use></svg>' : ""}</span>
    </div>`;
}

function goalPanel(goal, data, active) {
  const milestones = data.milestones.filter((milestone) => milestone.goalId === goal.id);
  const progress = calculateGoalProgress(milestones);
  const relationIds = new Set(data.relations.filter((relation) => relation.toId === goal.id).map((relation) => relation.fromId));
  const evidenceCount = data.items.filter((item) => relationIds.has(item.id) && !item.deletedAt).length;
  const tone = goal.color === "blue" ? "run-symbol" : "hub-symbol";
  return `
    <div class="goal-detail${active ? " is-visible" : ""}" data-goal-panel="${escapeHtml(goal.id)}" ${active ? "" : "hidden"}>
      <div class="goal-heading">
        <div class="goal-symbol ${tone}"><svg><use href="#icon-${goal.color === "blue" ? "focus" : "sprout"}"></use></div>
        <div><strong>${escapeHtml(goal.title)}</strong><span>${escapeHtml(goal.completionCriteria || goal.description || "持续推进中")}</span></div>
        <b>${progress}%</b>
      </div>
      <div class="goal-progress${goal.color === "blue" ? " blue-progress" : ""}"><i style="width:${progress}%"></i></div>
      <div class="goal-stats"><span><b>${milestones.length}</b> 个里程碑</span><span><b>${evidenceCount}</b> 条证据</span><span><b>${goal.status === "active" ? "进行中" : escapeHtml(goal.status)}</b></span></div>
      <p class="goal-insight"><svg><use href="#icon-sparkle"></use></svg> ${escapeHtml(goal.description || "保持一个可执行的下一步。")}</p>
    </div>`;
}

function inboxItem(item, data) {
  const icon = item.kind === "resource" ? "link" : item.kind === "task" ? "check" : "note";
  const kind = item.kind === "resource" ? "link" : "note";
  const goal = goalForItem(item, data);
  return `
    <div class="inbox-item" data-item-id="${escapeHtml(item.id)}" data-item-title="${escapeHtml(item.title)}">
      <span class="item-kind ${kind}"><svg><use href="#icon-${icon}"></use></svg></span>
      <div><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(formatRelative(item.createdAt))} · ${item.kind === "resource" ? "资料" : item.kind === "task" ? "任务" : "快速记录"}</span></div>
      <small>${escapeHtml(goal ? `建议：${goal.title}` : "需要确认")}</small>
    </div>`;
}

export function renderEmptyState(message, action = "") {
  return `<div class="empty-state"><strong>${escapeHtml(message)}</strong>${action ? `<span>${escapeHtml(action)}</span>` : ""}</div>`;
}

export function renderToday(data, now = new Date().toISOString()) {
  const tasks = data.items.filter((item) => item.kind === "task" && !item.deletedAt);
  const { timeline, later } = getTodayItems(tasks, now);
  const orderedTasks = [...timeline, ...later];
  const goals = data.goals.filter((goal) => !goal.deletedAt && goal.status !== "done").slice(0, 3);
  const inbox = data.items.filter((item) => item.status === "inbox" && !item.deletedAt).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const done = orderedTasks.filter((task) => task.status === "done").length;
  const next = timeline.find((task) => task.status !== "done");
  return {
    metrics: { schedule: timeline.length, done, total: orderedTasks.length, inbox: inbox.length, next: formatTime(next?.scheduledAt) },
    timeline: `<header class="card-header"><div><p class="section-kicker">TODAY</p><h2>今日时间线</h2></div><div class="card-actions"><span class="quiet-pill"><i></i> 本地模式</span><button class="icon-button module-menu" data-action="hide-module" type="button" aria-label="时间线模块菜单"><svg><use href="#icon-dots"></use></svg></button></div></header><div class="timeline">${timeline.length ? timeline.map(timelineSlot).join("") : renderEmptyState("今天还没有安排时间的任务", "可以从快速记录开始")}</div>`,
    tasks: `<header class="card-header"><div><p class="section-kicker">NEXT ACTIONS</p><h2>今日任务</h2></div><div class="task-progress" aria-label="任务完成进度"><span id="task-summary">完成 ${done} / ${orderedTasks.length}</span><div class="mini-progress"><i id="task-progress-bar" style="width:${orderedTasks.length ? Math.round((done / orderedTasks.length) * 100) : 0}%"></i></div></div></header><div class="task-list">${orderedTasks.length ? orderedTasks.map((task) => taskRow(task, data)).join("") : renderEmptyState("今天还没有任务", "记录一个下一步行动")}</div><button class="text-button capture-trigger" data-action="create-task" type="button"><svg><use href="#icon-plus"></use></svg> 添加今日任务</button>`,
    goals: `<header class="card-header"><div><p class="section-kicker">MOMENTUM</p><h2>目标动态</h2></div><button class="icon-button module-menu" data-action="hide-module" type="button" aria-label="目标动态模块菜单"><svg><use href="#icon-dots"></use></svg></button></header><div class="goal-tabs" role="tablist" aria-label="目标筛选">${goals.map((goal, index) => `<button class="goal-chip${index === 0 ? " is-active" : ""}" type="button" data-goal="${escapeHtml(goal.id)}" role="tab" aria-selected="${index === 0}">${escapeHtml(goal.title)}</button>`).join("")}</div>${goals.map((goal, index) => goalPanel(goal, data, index === 0)).join("")}<button class="card-link nav-shortcut" type="button" data-target-view="goals">查看完整目标 <svg><use href="#icon-arrow"></use></svg></button>`,
    digest: `<header class="card-header compact"><div class="ai-title"><span><svg><use href="#icon-sparkle"></use></svg></span><div><p class="section-kicker">LOCAL NOTE</p><h2>今日简报</h2></div></div><button class="icon-button module-menu" data-action="hide-module" type="button" aria-label="今日简报模块菜单"><svg><use href="#icon-dots"></use></svg></button></header><p class="digest-lead">今天有 ${orderedTasks.length} 项行动，已完成 ${done} 项；本地数据会在刷新后继续保留。</p><ul class="digest-points"><li><span>01</span><p><strong>下一步</strong>${escapeHtml(next ? `先处理“${next.title}”。` : "从收件箱挑一条内容整理。")}</p></li><li><span>02</span><p><strong>保持节奏</strong>把记录和真实行动关联到一个目标。</p></li></ul><button class="card-link" type="button" data-toast="今日简报来自本地数据">查看依据 <svg><use href="#icon-arrow"></use></svg></button>`,
    inbox: `<header class="card-header"><div><p class="section-kicker">TO ORGANIZE</p><h2>待整理</h2></div><span class="count-badge" id="inbox-badge">${inbox.length}</span></header><div class="inbox-list" id="inbox-list">${inbox.length ? inbox.slice(0, 5).map((item) => inboxItem(item, data)).join("") : renderEmptyState("收件箱已经清空", "新的快速记录会出现在这里")}</div><button class="card-link nav-shortcut" type="button" data-target-view="inbox">整理全部 ${inbox.length} 条 <svg><use href="#icon-arrow"></use></svg></button>`
  };
}

export function renderInbox(data) {
  const items = data.items.filter((item) => !item.deletedAt);
  return items.length ? items.map((item) => `<div class="inbox-page-row"><input type="checkbox" data-item-select="${escapeHtml(item.id)}" aria-label="选择 ${escapeHtml(item.title)}">${inboxItem(item, data)}</div>`).join("") : renderEmptyState("收件箱是空的", "快速记录一条内容开始整理");
}

export function renderGoals(data, selectedGoalId = null) {
  const goals = data.goals.filter((goal) => !goal.deletedAt);
  if (!goals.length) return renderEmptyState("还没有目标", "先建立一个可验证的方向");
  const selected = goals.find((goal) => goal.id === selectedGoalId) || goals[0];
  const milestones = data.milestones.filter((milestone) => milestone.goalId === selected.id && !milestone.deletedAt).sort((a, b) => a.order - b.order);
  const projects = data.projects.filter((project) => project.goalId === selected.id && !project.deletedAt);
  const progress = calculateGoalProgress(milestones);
  return `<div class="goal-list">${goals.map((goal) => {
    const goalMilestones = data.milestones.filter((milestone) => milestone.goalId === goal.id);
    return `<button class="goal-list-item${goal.id === selected.id ? " is-active" : ""}" type="button" data-action="open-goal" data-goal-id="${escapeHtml(goal.id)}" data-goal-title="${escapeHtml(goal.title)}"><span>${escapeHtml(goal.title)}</span><b>${calculateGoalProgress(goalMilestones)}%</b><small>${escapeHtml(goal.status === "active" ? "进行中" : goal.status)}</small></button>`;
  }).join("")}</div><div class="goal-detail-page" id="goal-detail"><div class="goal-detail-heading"><div><p class="section-kicker">GOAL DETAIL</p><h2>${escapeHtml(selected.title)}</h2><p>${escapeHtml(selected.description || "")}</p></div><strong>${progress}%</strong></div><div class="goal-progress"><i style="width:${progress}%"></i></div><div class="goal-detail-actions"><button class="primary-button" type="button" data-action="create-milestone">+ 里程碑</button><button class="secondary-button" type="button" data-action="create-project">+ 项目</button><button class="secondary-button" type="button" data-action="toggle-goal-status">${selected.status === "paused" ? "恢复目标" : "暂停目标"}</button></div><div class="milestone-list">${milestones.length ? milestones.map((milestone) => `<label class="milestone-row"><input type="checkbox" data-action="toggle-milestone" data-milestone-id="${escapeHtml(milestone.id)}" ${milestone.done ? "checked" : ""}><span>${escapeHtml(milestone.title)}</span></label>`).join("") : renderEmptyState("还没有里程碑", "拆一个可验证的阶段")}</div><div class="project-list"><p class="section-kicker">PROJECTS</p>${projects.length ? projects.map((project) => `<article class="project-row"><strong>${escapeHtml(project.title)}</strong><span>${escapeHtml(project.description || "独立项目")}</span></article>`).join("") : `<p class="muted-copy">还没有关联项目。</p>`}</div></div>`;
}

export function renderLibrary(data) {
  const items = data.items.filter((item) => !item.deletedAt && ["note", "resource"].includes(item.kind));
  return items.length ? items.map((item) => inboxItem(item, data)).join("") : renderEmptyState("资料库还没有内容", "保存一条笔记或链接");
}

export function renderReview(data, now = new Date().toISOString()) {
  return `<div class="review-summary-grid"><article><span>今日完成</span><strong>${data.items.filter((item) => item.kind === "task" && item.status === "done" && item.completedAt?.slice(0, 10) === now.slice(0, 10)).length}</strong></article><article><span>收件箱积压</span><strong>${data.items.filter((item) => item.status === "inbox" && !item.deletedAt).length}</strong></article></div>`;
}

export function renderSettings(data) {
  return `<div class="settings-summary"><strong>本地数据</strong><span>${data.items.filter((item) => !item.deletedAt).length} 条内容 · ${data.goals.filter((goal) => !goal.deletedAt).length} 个目标</span></div>`;
}
