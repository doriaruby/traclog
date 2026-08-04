import {
  completeTask,
  createItem,
  createRelation,
  getTodayItems,
  reopenTask
} from "./modules/model.js";
import { createSeedData } from "./modules/seed.js";
import {
  initializeDatabase,
  loadHubData,
  openHubDatabase,
  putRecord,
  putRecords
} from "./modules/database.js";
import {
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
      if (list) list.innerHTML = renderInbox(state.data);
    }
    if (goalsPanel) {
      const list = goalsPanel.querySelector("#goal-list");
      if (list) list.innerHTML = renderGoals(state.data);
    }
    if (libraryPanel) {
      const list = libraryPanel.querySelector("#library-items");
      if (list) list.innerHTML = renderLibrary(state.data);
    }
    if (reviewPanel) {
      const summary = reviewPanel.querySelector("#review-summary");
      if (summary) summary.innerHTML = renderReview(state.data);
    }
    if (settingsPanel) {
      const summary = settingsPanel.querySelector("#settings-summary");
      if (summary) summary.innerHTML = renderSettings(state.data);
    }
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
  document.querySelector(".search-trigger")?.addEventListener("click", () => showToast("搜索会在资料库页面中展开"));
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
      openCaptureDialog(captureTrigger.dataset.action === "create-task" ? "task" : "note");
      return;
    }
    const targetView = event.target.closest("[data-target-view]")?.dataset.targetView;
    if (targetView) {
      event.preventDefault();
      switchView(targetView);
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
