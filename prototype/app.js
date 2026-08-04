import { createItem } from "./modules/model.js";
import { createSeedData } from "./modules/seed.js";
import { initializeDatabase, loadHubData, openHubDatabase, putRecord } from "./modules/database.js";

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
  const navButtons = [...document.querySelectorAll("[data-view]")];
  const viewPanels = [...document.querySelectorAll("[data-panel]")];
  const navShortcuts = [...document.querySelectorAll("[data-target-view]")];
  const navBackButtons = [...document.querySelectorAll(".nav-back")];
  const taskRows = [...document.querySelectorAll("[data-task-id]")];
  const goalChips = [...document.querySelectorAll("[data-goal]")];
  const goalPanels = [...document.querySelectorAll("[data-goal-panel]")];
  const captureDialog = document.querySelector("#capture-dialog");
  const captureForm = document.querySelector("#capture-form");
  const captureInput = document.querySelector("#capture-input");
  const captureTarget = document.querySelector("#capture-target");
  const captureTriggers = [...document.querySelectorAll(".capture-trigger")];
  const typeChips = [...document.querySelectorAll(".type-chip")];
  const inboxList = document.querySelector("#inbox-list");
  const toast = document.querySelector("#toast");
  const toastMessage = document.querySelector("#toast-message");
  const toastAction = document.querySelector("#toast-action");

  let tasks = taskRows.map((row) => ({
    id: row.dataset.taskId,
    done: row.querySelector("input").checked
  }));
  let selectedCaptureType = "note";
  let inboxCount = 8;
  let toastTimer;
  let toastActionHandler;
  let hubDatabase;
  let hubData;

  function setAppStatus(message) {
    const status = document.querySelector("#app-status");
    if (status) status.textContent = message;
  }

  async function bootDatabase() {
    try {
      hubDatabase = await openHubDatabase();
      await initializeDatabase(hubDatabase, createSeedData(new Date().toISOString()));
      hubData = await loadHubData(hubDatabase);
      setAppStatus("本地数据已就绪");
      const inboxItems = hubData.items.filter((item) => item.status === "inbox" && !item.deletedAt);
      updateInboxCount(inboxItems.length);
    } catch (error) {
      setAppStatus("本地数据无法打开，请重试");
      showToast("本地数据无法打开，请重试", "重试", () => window.location.reload());
      return null;
    }
  }

  const databaseReady = new URLSearchParams(window.location.search).has("test-reset")
    ? Promise.resolve(null)
    : bootDatabase();

  function showToast(message, actionLabel = "", actionHandler = null) {
    window.clearTimeout(toastTimer);
    if (toastActionHandler) {
      toastAction.removeEventListener("click", toastActionHandler);
    }

    toastMessage.textContent = message;
    toast.hidden = false;
    toast.classList.remove("is-entering");
    window.requestAnimationFrame(() => toast.classList.add("is-entering"));

    toastActionHandler = actionHandler;
    if (actionLabel && actionHandler) {
      toastAction.textContent = actionLabel;
      toastAction.hidden = false;
      toastAction.addEventListener("click", toastActionHandler, { once: true });
    } else {
      toastAction.hidden = true;
    }

    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 3600);
  }

  function updateTaskSummary() {
    const summary = computeTaskSummary(tasks);
    document.querySelector("#task-summary").textContent = `完成 ${summary.done} / ${summary.total}`;
    document.querySelector("#task-progress-bar").style.width = `${summary.percent}%`;
    document.querySelector("#metric-task-count").textContent = `${summary.done} / ${summary.total}`;
    document.querySelector("#metric-task-note").textContent = summary.total === summary.done
      ? "今天的任务已完成"
      : `还剩 ${summary.total - summary.done} 项`;
  }

  function updateInboxCount(nextCount) {
    inboxCount = nextCount;
    document.querySelector("#metric-inbox-count").innerHTML = `${inboxCount} <small>条</small>`;
    document.querySelector("#inbox-badge").textContent = String(inboxCount);
    document.querySelector(".nav-item[data-view='inbox'] .nav-count").textContent = String(inboxCount);
    document.querySelector("#inbox-preview .card-link").childNodes[0].textContent = `整理全部 ${inboxCount} 条 `;
  }

  function switchView(viewName) {
    navButtons.forEach((button) => {
      const isCurrent = button.dataset.view === viewName;
      button.classList.toggle("is-active", isCurrent);
      if (isCurrent) {
        button.setAttribute("aria-current", "page");
      } else {
        button.removeAttribute("aria-current");
      }
    });

    viewPanels.forEach((panel) => {
      const isCurrent = panel.dataset.panel === viewName;
      panel.hidden = !isCurrent;
      panel.classList.toggle("is-visible", isCurrent);
    });

    document.querySelector("#main-content").scrollTo({ top: 0, behavior: "smooth" });
  }

  navButtons.forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.view));
  });

  navShortcuts.forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.targetView));
  });

  navBackButtons.forEach((button) => {
    button.addEventListener("click", () => switchView("today"));
  });

  taskRows.forEach((row) => {
    const input = row.querySelector("input");
    input.addEventListener("change", () => {
      tasks = toggleTaskState(tasks, row.dataset.taskId);
      const currentTask = tasks.find((task) => task.id === row.dataset.taskId);
      row.classList.toggle("is-done", currentTask.done);
      updateTaskSummary();
      showToast(currentTask.done ? "任务已完成，目标动态已更新" : "任务已恢复到今日列表");
    });
  });

  goalChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      goalChips.forEach((item) => {
        const isCurrent = item === chip;
        item.classList.toggle("is-active", isCurrent);
        item.setAttribute("aria-selected", String(isCurrent));
      });

      goalPanels.forEach((panel) => {
        const isCurrent = panel.dataset.goalPanel === chip.dataset.goal;
        panel.hidden = !isCurrent;
        panel.classList.toggle("is-visible", isCurrent);
      });
    });
  });

  function openCaptureDialog() {
    captureDialog.showModal();
    window.setTimeout(() => captureInput.focus(), 50);
  }

  function closeCaptureDialog() {
    captureDialog.close();
  }

  captureTriggers.forEach((button) => button.addEventListener("click", openCaptureDialog));
  document.querySelector(".dialog-close").addEventListener("click", closeCaptureDialog);
  document.querySelector(".dialog-cancel").addEventListener("click", closeCaptureDialog);

  captureDialog.addEventListener("click", (event) => {
    const dialogBounds = captureDialog.getBoundingClientRect();
    const clickedBackdrop = event.clientX < dialogBounds.left
      || event.clientX > dialogBounds.right
      || event.clientY < dialogBounds.top
      || event.clientY > dialogBounds.bottom;
    if (clickedBackdrop) closeCaptureDialog();
  });

  typeChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      selectedCaptureType = chip.dataset.type;
      typeChips.forEach((item) => {
        const isCurrent = item === chip;
        item.classList.toggle("is-active", isCurrent);
        item.setAttribute("aria-checked", String(isCurrent));
      });
    });
  });

  function buildInboxItem(item) {
    const kindByType = {
      note: { className: "note", icon: "note", label: "想法" },
      task: { className: "note", icon: "check", label: "任务" },
      resource: { className: "link", icon: "link", label: "资料" }
    };
    const targetLabel = {
      inbox: "需要确认",
      hub: "建议：聚合台",
      run: "建议：跑步"
    }[item.target];
    const kind = kindByType[item.type];
    const wrapper = document.createElement("div");
    wrapper.className = "inbox-item is-new";
    wrapper.innerHTML = `
      <span class="item-kind ${kind.className}"><svg><use href="#icon-${kind.icon}"></use></svg></span>
      <div><strong></strong><span>刚刚 · 快速记录 · ${kind.label}</span></div>
      <small>${targetLabel}</small>
    `;
    wrapper.querySelector("strong").textContent = item.title;
    return wrapper;
  }

  captureForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const item = createCaptureItem(captureInput.value, selectedCaptureType, captureTarget.value);
    if (!item.title) {
      captureInput.focus();
      showToast("先写下一点内容再保存");
      return;
    }

    try {
      await databaseReady;
      const storedItem = createItem({
        kind: selectedCaptureType,
        title: item.title,
        status: selectedCaptureType === "task" ? "open" : "inbox",
        source: "manual",
        now: new Date().toISOString()
      });
      await putRecord(hubDatabase, "items", storedItem);
      hubData.items.push(storedItem);
      const element = buildInboxItem(item);
      inboxList.prepend(element);
      updateInboxCount(inboxCount + 1);
      captureInput.value = "";
      captureTarget.value = "inbox";
      closeCaptureDialog();
      showToast("已保存到收件箱", "查看", () => switchView("inbox"));
    } catch (error) {
      setAppStatus("保存失败，请重试");
      showToast("保存失败，请重试");
    }
  });

  captureInput.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      captureForm.requestSubmit();
    }
  });

  document.addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      showToast("搜索原型将在资料库页面继续展开");
    }
  });

  document.querySelector(".search-trigger").addEventListener("click", () => {
    showToast("搜索原型将在资料库页面继续展开");
  });
  document.querySelector("[aria-label='通知']").addEventListener("click", () => {
    showToast("今天没有需要立即处理的通知");
  });
  document.querySelector(".avatar-button").addEventListener("click", () => {
    showToast("个人菜单将在设置页面继续展开");
  });

  document.querySelectorAll("[data-toast]").forEach((button) => {
    button.addEventListener("click", () => showToast(button.dataset.toast));
  });

  document.querySelectorAll(".module-menu").forEach((button) => {
    button.addEventListener("click", () => {
      const card = button.closest("[data-module]");
      const title = card.querySelector("h2").textContent;
      card.classList.add("is-hiding");
      window.setTimeout(() => {
        card.hidden = true;
        card.classList.remove("is-hiding");
      }, 160);
      showToast(`已隐藏“${title}”模块`, "撤销", () => {
        card.hidden = false;
        card.classList.add("is-hiding");
        window.requestAnimationFrame(() => card.classList.remove("is-hiding"));
      });
    });
  });

  updateTaskSummary();
}
