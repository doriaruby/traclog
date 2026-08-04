import {
  completeTask,
  createGoal,
  createItem,
  createMilestone,
  createProject,
  createRelation,
  filterItems,
  getTodayItems,
  markDeleted,
  reopenTask,
  searchHub,
  validateBackup
} from "./modules/model.js";
import { createSeedData } from "./modules/seed.js";
import {
  initializeDatabase,
  loadHubData,
  openHubDatabase,
  putRecord,
  putRecords,
  exportDatabase,
  replaceDatabase,
  restoreRecord,
  clearBusinessData
} from "./modules/database.js";
import {
  escapeHtml,
  renderGoals,
  renderInbox,
  renderLibrary,
  renderReview,
  renderSettings,
  renderToday
} from "./modules/render.js";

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

if (typeof document !== "undefined") {
  const state = {
    view: "today",
    data: null,
    db: null,
    selectedCaptureType: "note",
    goalId: null,
    inbox: { query: "", kind: "all", status: "inbox", selected: new Set() },
    library: { query: "", kind: "all" },
    toastTimer: null,
    toastActionHandler: null
  };
  const navButtons = [...document.querySelectorAll("[data-view]")];
  const viewPanels = [...document.querySelectorAll("[data-panel]")];
  const mainContent = document.querySelector("#main-content");
  const captureDialog = document.querySelector("#capture-dialog");
  const captureForm = document.querySelector("#capture-form");
  const captureInput = document.querySelector("#capture-input");
  const captureTarget = document.querySelector("#capture-target");
  const toast = document.querySelector("#toast");
  const toastMessage = document.querySelector("#toast-message");
  const toastAction = document.querySelector("#toast-action");

  function setAppStatus(message) {
    const status = document.querySelector("#app-status");
    if (status) status.textContent = message;
  }

  function showToast(message, actionLabel = "", actionHandler = null) {
    window.clearTimeout(state.toastTimer);
    if (state.toastActionHandler) toastAction.removeEventListener("click", state.toastActionHandler);
    toastMessage.textContent = message;
    toast.hidden = false;
    toast.classList.remove("is-entering");
    window.requestAnimationFrame(() => toast.classList.add("is-entering"));
    state.toastActionHandler = actionHandler;
    toastAction.hidden = !actionLabel || !actionHandler;
    if (actionLabel && actionHandler) {
      toastAction.textContent = actionLabel;
      toastAction.addEventListener("click", actionHandler, { once: true });
    }
    state.toastTimer = window.setTimeout(() => { toast.hidden = true; }, 3600);
  }

  function switchView(viewName) {
    state.view = viewName;
    navButtons.forEach((button) => {
      const current = button.dataset.view === viewName;
      button.classList.toggle("is-active", current);
      if (current) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    viewPanels.forEach((panel) => {
      const current = panel.dataset.panel === viewName;
      panel.hidden = !current;
      panel.classList.toggle("is-visible", current);
    });
    mainContent.scrollTo({ top: 0, behavior: "smooth" });
    renderApp();
  }

  function updateTodayMetrics(today) {
    const taskCount = document.querySelector("#metric-task-count");
    const taskNote = document.querySelector("#metric-task-note");
    const inboxCount = document.querySelector("#metric-inbox-count");
    const taskSummary = document.querySelector("#task-summary");
    const progressBar = document.querySelector("#task-progress-bar");
    if (taskCount) taskCount.textContent = `${today.metrics.done} / ${today.metrics.total}`;
    if (taskNote) taskNote.textContent = today.metrics.total === today.metrics.done ? "今天的任务已完成" : `还剩 ${today.metrics.total - today.metrics.done} 项`;
    if (inboxCount) inboxCount.innerHTML = `${today.metrics.inbox} <small>条</small>`;
    if (taskSummary) taskSummary.textContent = `完成 ${today.metrics.done} / ${today.metrics.total}`;
    if (progressBar) progressBar.style.width = `${today.metrics.total ? Math.round((today.metrics.done / today.metrics.total) * 100) : 0}%`;
    document.querySelectorAll(".nav-item[data-view='inbox'] .nav-count").forEach((badge) => { badge.textContent = String(today.metrics.inbox); });
  }

  function renderInboxPage() {
    const list = document.querySelector("#inbox-items");
    if (!list || !state.data) return;
    const filtered = filterItems(state.data.items, state.data.relations, state.inbox);
    list.innerHTML = renderInbox({ ...state.data, items: filtered });
    state.inbox.selected.forEach((id) => {
      const checkbox = list.querySelector(`[data-item-select='${CSS.escape(id)}']`);
      if (checkbox) checkbox.checked = true;
    });
    const count = document.querySelector("#inbox-selection-count");
    if (count) count.textContent = `已选 ${state.inbox.selected.size} 条`;
  }

  function renderLibraryPage() {
    const list = document.querySelector("#library-items");
    if (!list || !state.data) return;
    const query = state.library.query.toLocaleLowerCase();
    const items = state.data.items.filter((item) => !item.deletedAt && ["note", "resource"].includes(item.kind) && (state.library.kind === "all" || item.kind === state.library.kind) && `${item.title}\n${item.content}`.toLocaleLowerCase().includes(query));
    list.innerHTML = renderLibrary({ ...state.data, items });
  }

  function renderTrashPage() {
    const list = document.querySelector("#trash-list");
    if (!list || !state.data) return;
    const deleted = [
      ...state.data.items.filter((item) => item.deletedAt).map((item) => ({ ...item, store: "items" })),
      ...state.data.goals.filter((item) => item.deletedAt).map((item) => ({ ...item, store: "goals" })),
      ...state.data.projects.filter((item) => item.deletedAt).map((item) => ({ ...item, store: "projects" }))
    ];
    list.innerHTML = deleted.length ? deleted.map((item) => `<div class="trash-row"><span>${escapeHtml(item.title)}</span><button type="button" data-action="restore-trash" data-trash-store="${item.store}" data-trash-id="${item.id}">恢复</button></div>`).join("") : "<p class=\"muted-copy\">回收站是空的。</p>";
  }

  function applyModulePreferences() {
    const setting = state.data?.settings.find((item) => item.id === "visible-modules");
    const visible = setting?.value || ["timeline", "tasks", "goals", "digest", "inbox"];
    const moduleMap = { timeline: "#day-timeline", tasks: "#today-tasks", goals: "#goal-momentum", digest: "#ai-digest", inbox: "#inbox-preview" };
    Object.entries(moduleMap).forEach(([key, selector]) => {
      const node = document.querySelector(selector);
      if (node) node.hidden = !visible.includes(key);
    });
    document.querySelectorAll("#module-preferences input").forEach((input) => { input.checked = visible.includes(input.value); });
  }

  function renderApp() {
    if (!state.data) return;
    const today = renderToday(state.data, new Date().toISOString());
    const timeline = document.querySelector("#day-timeline");
    const tasks = document.querySelector("#today-tasks");
    const goals = document.querySelector("#goal-momentum");
    const digest = document.querySelector("#ai-digest");
    const inbox = document.querySelector("#inbox-preview");
    if (timeline) timeline.innerHTML = today.timeline;
    if (tasks) tasks.innerHTML = today.tasks;
    if (goals) goals.innerHTML = today.goals;
    if (digest) digest.innerHTML = today.digest;
    if (inbox) inbox.innerHTML = today.inbox;
    updateTodayMetrics(today);

    const inboxPanel = document.querySelector("[data-panel='inbox']");
    const goalsPanel = document.querySelector("[data-panel='goals']");
    const libraryPanel = document.querySelector("[data-panel='library']");
    const reviewPanel = document.querySelector("[data-panel='review']");
    const settingsPanel = document.querySelector("[data-panel='settings']");
    if (inboxPanel) {
      const list = inboxPanel.querySelector("#inbox-items");
      if (list) renderInboxPage();
    }
    if (goalsPanel) {
      const list = goalsPanel.querySelector("#goal-list");
      if (list) list.innerHTML = renderGoals(state.data, state.goalId);
    }
    if (libraryPanel) {
      const list = libraryPanel.querySelector("#library-items");
      if (list) renderLibraryPage();
    }
    if (reviewPanel) {
      const summary = reviewPanel.querySelector("#review-summary");
      if (summary) summary.innerHTML = renderReview(state.data);
    }
    if (settingsPanel) {
      const summary = settingsPanel.querySelector("#settings-summary");
      if (summary) summary.innerHTML = renderSettings(state.data);
      renderTrashPage();
    }
    applyModulePreferences();
  }

  async function refreshData() {
    state.data = await loadHubData(state.db);
    renderApp();
  }

  function openCaptureDialog(mode = "note") {
    state.selectedCaptureType = mode;
    document.querySelectorAll(".type-chip").forEach((chip) => {
      const active = chip.dataset.type === mode;
      chip.classList.toggle("is-active", active);
      chip.setAttribute("aria-checked", String(active));
    });
    captureDialog.showModal();
    window.setTimeout(() => captureInput.focus(), 50);
  }

  function closeCaptureDialog() {
    if (captureDialog.open) captureDialog.close();
  }

  async function bootDatabase() {
    try {
      state.db = await openHubDatabase();
      await initializeDatabase(state.db, createSeedData(new Date().toISOString()));
      state.data = await loadHubData(state.db);
      state.goalId ||= state.data.goals.find((goal) => !goal.deletedAt)?.id || null;
      setAppStatus("本地数据已就绪");
      renderApp();
    } catch (error) {
      setAppStatus("本地数据无法打开，请重试");
      showToast("本地数据无法打开，请重试", "重试", () => window.location.reload());
    }
  }

  navButtons.forEach((button) => button.addEventListener("click", () => switchView(button.dataset.view)));
  document.querySelectorAll(".nav-back").forEach((button) => button.addEventListener("click", () => switchView("today")));
  document.querySelector(".dialog-close")?.addEventListener("click", closeCaptureDialog);
  document.querySelector(".dialog-cancel")?.addEventListener("click", closeCaptureDialog);
  document.querySelector(".search-trigger")?.addEventListener("click", () => {
    document.querySelector("#search-dialog")?.showModal();
    document.querySelector("#global-search-input")?.focus();
  });
  document.querySelector("[aria-label='通知']")?.addEventListener("click", () => showToast("今天没有需要立即处理的通知"));
  document.querySelector(".avatar-button")?.addEventListener("click", () => showToast("个人菜单会在设置页面中展开"));
  document.querySelectorAll(".type-chip").forEach((chip) => chip.addEventListener("click", () => openCaptureDialog(chip.dataset.type)));
  captureDialog?.addEventListener("click", (event) => {
    const bounds = captureDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) closeCaptureDialog();
  });

  document.addEventListener("click", async (event) => {
    const captureTrigger = event.target.closest(".capture-trigger");
    if (captureTrigger) {
      event.preventDefault();
      const captureMode = captureTrigger.dataset.action === "create-task" ? "task" : captureTrigger.dataset.action === "create-resource" ? "resource" : "note";
      openCaptureDialog(captureMode);
      return;
    }
    const itemTrigger = event.target.closest("[data-item-id]");
    if (itemTrigger && !event.target.closest("[data-item-select]") && state.data) {
      const item = state.data.items.find((candidate) => candidate.id === itemTrigger.dataset.itemId);
      if (item) {
        document.querySelector("#item-id").value = item.id;
        document.querySelector("#item-title").value = item.title;
        document.querySelector("#item-content").value = item.content || "";
        document.querySelector("#item-kind").value = item.kind;
        document.querySelector("#item-dialog")?.showModal();
      }
      return;
    }
    const targetView = event.target.closest("[data-target-view]")?.dataset.targetView;
    if (targetView) {
      event.preventDefault();
      switchView(targetView);
      return;
    }
    const action = event.target.closest("[data-action]")?.dataset.action;
    if (action === "close-dialog") {
      const dialog = document.querySelector(`#${CSS.escape(event.target.closest("[data-action]").dataset.dialog)}`);
      if (dialog?.open) dialog.close();
      return;
    }
    if (action === "create-goal") {
      document.querySelector("#goal-dialog")?.showModal();
      document.querySelector("#goal-title")?.focus();
      return;
    }
    if (action === "open-goal") {
      state.goalId = event.target.closest("[data-action='open-goal']").dataset.goalId;
      renderApp();
      return;
    }
    if (action === "open-search-result") {
      const result = event.target.closest("[data-action='open-search-result']");
      if (result.dataset.resultType === "goal") {
        state.goalId = result.dataset.resultId;
        switchView("goals");
      } else {
        switchView(result.dataset.resultKind === "resource" || result.dataset.resultKind === "note" ? "library" : "inbox");
      }
      document.querySelector("#search-dialog")?.close();
      return;
    }
    if (action === "choose-import") {
      document.querySelector("#backup-input")?.click();
      return;
    }
    if (action === "export-data" && state.db) {
      try {
        const backup = await exportDatabase(state.db);
        const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = "personal-information-hub-backup.json";
        link.click();
        URL.revokeObjectURL(link.href);
        showToast("备份已导出");
      } catch (error) {
        showToast("导出失败，请重试");
      }
      return;
    }
    if (action === "clear-data" && state.db) {
      if (!window.confirm("清空后当前浏览器中的全部内容都会被删除，确定继续吗？")) return;
      await clearBusinessData(state.db);
      await refreshData();
      showToast("本地数据已清空");
      return;
    }
    if (action === "restore-trash" && state.db) {
      try {
        await restoreRecord(state.db, event.target.closest("[data-action='restore-trash']").dataset.trashStore, event.target.closest("[data-action='restore-trash']").dataset.trashId);
        await refreshData();
        showToast("内容已恢复");
      } catch (error) {
        showToast("恢复失败，请重试");
      }
      return;
    }
    if (action === "create-milestone") {
      document.querySelector("#milestone-dialog")?.showModal();
      document.querySelector("#milestone-title")?.focus();
      return;
    }
    if (action === "create-project") {
      document.querySelector("#project-dialog")?.showModal();
      document.querySelector("#project-title")?.focus();
      return;
    }
    if (action === "toggle-goal-status" && state.goalId && state.db) {
      const goal = state.data.goals.find((item) => item.id === state.goalId);
      if (goal) {
        await putRecord(state.db, "goals", { ...goal, status: goal.status === "paused" ? "active" : "paused", updatedAt: new Date().toISOString() });
        await refreshData();
      }
      return;
    }
    if (action === "archive-selected" || action === "delete-selected") {
      const selectedIds = [...state.inbox.selected];
      if (!selectedIds.length || !state.db) {
        showToast("先选择需要处理的内容");
        return;
      }
      const now = new Date().toISOString();
      const selectedItems = state.data.items.filter((item) => selectedIds.includes(item.id));
      try {
        if (action === "archive-selected") {
          await putRecords(state.db, { items: selectedItems.map((item) => ({ ...item, status: "filed", updatedAt: now })) });
          state.inbox.selected.clear();
          await refreshData();
          showToast(`已归档 ${selectedIds.length} 条内容`);
        } else {
          const deleted = selectedItems.map((item) => markDeleted(item, now));
          await putRecords(state.db, { items: deleted });
          state.inbox.selected.clear();
          await refreshData();
          showToast(`已移入回收站 ${selectedIds.length} 条内容`, "撤销", async () => {
            await putRecords(state.db, { items: deleted.map((item) => ({ ...item, deletedAt: null, updatedAt: new Date().toISOString() })) });
            await refreshData();
          });
        }
      } catch (error) {
        showToast("保存失败，请重试");
      }
      return;
    }
    const chip = event.target.closest("[data-goal]");
    if (chip) {
      const goalId = chip.dataset.goal;
      chip.parentElement.querySelectorAll("[data-goal]").forEach((item) => {
        const active = item === chip;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-selected", String(active));
      });
      chip.closest("[data-module]")?.querySelectorAll("[data-goal-panel]").forEach((panel) => {
        const active = panel.dataset.goalPanel === goalId;
        panel.hidden = !active;
        panel.classList.toggle("is-visible", active);
      });
      return;
    }
    const hideButton = event.target.closest("[data-action='hide-module']");
    if (hideButton) {
      const card = hideButton.closest("[data-module]");
      const title = card.querySelector("h2")?.textContent || "模块";
      card.hidden = true;
      showToast(`已隐藏“${title}”模块`, "撤销", () => { card.hidden = false; });
      return;
    }
    const toastButton = event.target.closest("[data-toast]");
    if (toastButton) showToast(toastButton.dataset.toast);
  });

  mainContent?.addEventListener("change", async (event) => {
    const input = event.target.closest("[data-action='toggle-task']");
    if (!input || !state.data || !state.db) return;
    const row = input.closest("[data-task-id]");
    const task = state.data.items.find((item) => item.id === row?.dataset.taskId);
    if (!task) return;
    try {
      const next = input.checked ? completeTask(task) : reopenTask(task);
      await putRecord(state.db, "items", next);
      await refreshData();
      showToast(input.checked ? "任务已完成，目标动态已更新" : "任务已恢复到今日列表");
    } catch (error) {
      input.checked = !input.checked;
      showToast("保存失败，请重试");
    }
  });

  document.addEventListener("change", (event) => {
    const milestone = event.target.closest("[data-action='toggle-milestone']");
    if (milestone && state.db) {
      const existing = state.data.milestones.find((item) => item.id === milestone.dataset.milestoneId);
      if (existing) {
        void putRecord(state.db, "milestones", { ...existing, done: milestone.checked, updatedAt: new Date().toISOString() }).then(refreshData);
      }
      return;
    }
    const checkbox = event.target.closest("[data-item-select]");
    if (checkbox) {
      if (checkbox.checked) state.inbox.selected.add(checkbox.dataset.itemSelect);
      else state.inbox.selected.delete(checkbox.dataset.itemSelect);
      const count = document.querySelector("#inbox-selection-count");
      if (count) count.textContent = `已选 ${state.inbox.selected.size} 条`;
      return;
    }
    if (event.target.id === "inbox-kind-filter" || event.target.id === "inbox-status-filter") {
      state.inbox.kind = document.querySelector("#inbox-kind-filter")?.value || "all";
      state.inbox.status = document.querySelector("#inbox-status-filter")?.value || "all";
      renderInboxPage();
    }
  });
  document.querySelector("#inbox-query")?.addEventListener("input", (event) => {
    state.inbox.query = event.target.value;
    renderInboxPage();
  });
  document.querySelector("#library-query")?.addEventListener("input", (event) => {
    state.library.query = event.target.value;
    renderLibraryPage();
  });
  document.querySelector("#library-kind-filter")?.addEventListener("change", (event) => {
    state.library.kind = event.target.value;
    renderLibraryPage();
  });
  document.querySelector("#global-search-input")?.addEventListener("input", (event) => {
    const results = document.querySelector("#global-search-results");
    const matches = searchHub(state.data || { items: [], goals: [] }, event.target.value);
    results.innerHTML = matches.length
      ? matches.map((result) => `<button class="search-result" type="button" data-action="open-search-result" data-result-id="${escapeHtml(result.id)}" data-result-type="${result.resultType}" data-result-kind="${result.kind || ""}"><strong>${escapeHtml(result.title)}</strong><span>${result.resultType === "goal" ? "目标" : result.kind === "resource" ? "资料" : result.kind === "task" ? "任务" : "想法"}</span></button>`).join("")
      : event.target.value.length >= 2 ? "<div class=\"empty-state\">没有找到匹配内容</div>" : "";
  });

  document.querySelector("#backup-input")?.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file || !state.db) return;
    const preview = document.querySelector("#import-preview");
    try {
      const backup = JSON.parse(await file.text());
      const validation = validateBackup(backup);
      if (!validation.ok) {
        preview.textContent = "导入失败，当前数据未改变";
        return;
      }
      preview.textContent = `准备替换 ${Object.values(backup.stores || {}).reduce((sum, records) => sum + (Array.isArray(records) ? records.length : 0), 0)} 条本地数据。`;
      if (!window.confirm("导入会替换当前本地数据，确定继续吗？")) return;
      await replaceDatabase(state.db, backup);
      await refreshData();
      preview.textContent = "导入完成，当前数据已更新。";
    } catch (error) {
      preview.textContent = "导入失败，当前数据未改变";
    } finally {
      event.target.value = "";
    }
  });
  document.querySelectorAll("#module-preferences input").forEach((input) => input.addEventListener("change", async () => {
    const visible = [...document.querySelectorAll("#module-preferences input:checked")].map((item) => item.value);
    await putRecord(state.db, "settings", { id: "visible-modules", value: visible });
    const moduleMap = { timeline: "#day-timeline", tasks: "#today-tasks", goals: "#goal-momentum", digest: "#ai-digest", inbox: "#inbox-preview" };
    Object.entries(moduleMap).forEach(([key, selector]) => { const node = document.querySelector(selector); if (node) node.hidden = !visible.includes(key); });
  }));

  document.querySelector("#goal-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const goal = createGoal({ title: document.querySelector("#goal-title").value, completionCriteria: document.querySelector("#goal-completion-criteria").value, description: document.querySelector("#goal-description").value });
      await putRecord(state.db, "goals", goal);
      state.goalId = goal.id;
      await refreshData();
      document.querySelector("#goal-dialog").close();
      event.target.reset();
      showToast("目标已创建");
    } catch (error) {
      showToast(error.message || "保存失败，请重试");
    }
  });

  document.querySelector("#milestone-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const order = state.data.milestones.filter((item) => item.goalId === state.goalId).length + 1;
      const milestone = createMilestone({ goalId: state.goalId, title: document.querySelector("#milestone-title").value, order });
      await putRecord(state.db, "milestones", milestone);
      await refreshData();
      document.querySelector("#milestone-dialog").close();
      event.target.reset();
      showToast("里程碑已创建");
    } catch (error) {
      showToast(error.message || "保存失败，请重试");
    }
  });

  document.querySelector("#project-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      const project = createProject({ goalId: state.goalId, title: document.querySelector("#project-title").value, description: document.querySelector("#project-description").value });
      await putRecord(state.db, "projects", project);
      await refreshData();
      document.querySelector("#project-dialog").close();
      event.target.reset();
      showToast("项目已创建");
    } catch (error) {
      showToast(error.message || "保存失败，请重试");
    }
  });

  document.querySelector("#item-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const id = document.querySelector("#item-id").value;
    const existing = state.data?.items.find((item) => item.id === id);
    if (!existing) return;
    try {
      await putRecord(state.db, "items", { ...existing, title: document.querySelector("#item-title").value.trim(), content: document.querySelector("#item-content").value, kind: document.querySelector("#item-kind").value, updatedAt: new Date().toISOString() });
      await refreshData();
      document.querySelector("#item-dialog").close();
      showToast("内容已更新");
    } catch (error) {
      showToast(error.message || "保存失败，请重试");
    }
  });

  captureForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const item = createCaptureItem(captureInput.value, state.selectedCaptureType, captureTarget.value);
    if (!item.title) {
      captureInput.focus();
      showToast("先写下一点内容再保存");
      return;
    }
    try {
      if (!state.db) throw new Error("数据库尚未就绪");
      const now = new Date().toISOString();
      const storedItem = createItem({ kind: state.selectedCaptureType, title: item.title, status: state.selectedCaptureType === "task" ? "open" : "inbox", source: "manual", now });
      const targetMap = { hub: { id: "goal-hub", type: "goal" }, run: { id: "goal-run", type: "goal" } };
      const target = targetMap[captureTarget.value];
      const relation = target ? createRelation({ fromId: storedItem.id, toId: target.id, toType: target.type, relationType: "supports", now }) : null;
      await putRecords(state.db, { items: [storedItem], relations: relation ? [relation] : [] });
      await refreshData();
      captureInput.value = "";
      captureTarget.value = "inbox";
      closeCaptureDialog();
      showToast("已保存到收件箱", "查看", () => switchView("inbox"));
      window.setTimeout(() => document.querySelector(`[data-item-id='${CSS.escape(storedItem.id)}']`)?.focus(), 0);
    } catch (error) {
      setAppStatus("保存失败，请重试");
      showToast("保存失败，请重试");
    }
  });

  captureInput?.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      captureForm.requestSubmit();
    }
  });

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      showToast("搜索会在资料库页面中展开");
    }
  });

  const isResetMode = new URLSearchParams(window.location.search).has("test-reset");
  if (!isResetMode) void bootDatabase();
}
