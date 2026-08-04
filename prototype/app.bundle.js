(() => {
  // prototype/modules/model.js
  var SCHEMA_VERSION = 1;
  var ITEM_KINDS = /* @__PURE__ */ new Set(["task", "note", "resource"]);
  var ITEM_STATUSES = /* @__PURE__ */ new Set(["open", "done", "archived", "inbox", "filed"]);
  function makeId(prefix) {
    if (globalThis.crypto?.randomUUID) return `${prefix}-${globalThis.crypto.randomUUID()}`;
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
  function asNow(value) {
    return value || (/* @__PURE__ */ new Date()).toISOString();
  }
  function requiredTitle(title) {
    const normalized = String(title ?? "").trim();
    if (!normalized) throw new Error("\u6807\u9898\u4E0D\u80FD\u4E3A\u7A7A");
    return normalized;
  }
  function createItem(input = {}) {
    const kind = input.kind || "note";
    if (!ITEM_KINDS.has(kind)) throw new Error("\u5185\u5BB9\u7C7B\u578B\u65E0\u6548");
    const now = asNow(input.now);
    const status = input.status || (kind === "task" ? "open" : "inbox");
    if (!ITEM_STATUSES.has(status)) throw new Error("\u5185\u5BB9\u72B6\u6001\u65E0\u6548");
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
  function createGoal(input = {}) {
    const now = asNow(input.now);
    const status = input.status || "active";
    if (!["active", "paused", "done"].includes(status)) throw new Error("\u76EE\u6807\u72B6\u6001\u65E0\u6548");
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
  function createProject(input = {}) {
    const now = asNow(input.now);
    const status = input.status || "active";
    if (!["active", "paused", "done", "archived"].includes(status)) throw new Error("\u9879\u76EE\u72B6\u6001\u65E0\u6548");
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
  function createMilestone(input = {}) {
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
  function relationKey(relation) {
    return `${relation.fromId}:${relation.toType}:${relation.toId}:${relation.relationType || "supports"}`;
  }
  function createRelation(input = {}) {
    if (input.fromType && input.fromType !== "item") throw new Error("\u5173\u8054\u6765\u6E90\u65E0\u6548");
    if (!["goal", "project"].includes(input.toType)) throw new Error("\u5173\u8054\u76EE\u6807\u65E0\u6548");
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
  function calculateGoalProgress(milestones) {
    const valid = (milestones || []).filter((milestone) => !milestone.deletedAt);
    if (!valid.length) return 0;
    return Math.round(valid.filter((milestone) => milestone.done).length / valid.length * 100);
  }
  function filterItems(items, relations, filters = {}) {
    const query = String(filters.query || "").trim().toLocaleLowerCase();
    const relationRows = relations || [];
    return (items || []).filter((item) => {
      if (item.deletedAt) return false;
      if (filters.kind && filters.kind !== "all" && item.kind !== filters.kind) return false;
      if (filters.status && filters.status !== "all" && item.status !== filters.status) return false;
      if (filters.areaId && filters.areaId !== "all" && item.areaId !== filters.areaId) return false;
      if (filters.goalId && filters.goalId !== "all" && !relationRows.some((relation) => relation.fromId === item.id && relation.toId === filters.goalId && relation.toType === "goal")) return false;
      if (!query) return true;
      return `${item.title || ""}
${item.content || ""}`.toLocaleLowerCase().includes(query);
    });
  }
  function sameDate(left, right) {
    return left && right && new Date(left).toISOString().slice(0, 10) === new Date(right).toISOString().slice(0, 10);
  }
  function completeTask(task, now = (/* @__PURE__ */ new Date()).toISOString()) {
    if (task.kind && task.kind !== "task") throw new Error("\u53EA\u6709\u4EFB\u52A1\u53EF\u4EE5\u5B8C\u6210");
    return { ...task, status: "done", completedAt: now, updatedAt: now };
  }
  function reopenTask(task, now = (/* @__PURE__ */ new Date()).toISOString()) {
    if (task.kind && task.kind !== "task") throw new Error("\u53EA\u6709\u4EFB\u52A1\u53EF\u4EE5\u6062\u590D");
    return { ...task, status: "open", completedAt: null, updatedAt: now };
  }
  function getTodayItems(items, now = (/* @__PURE__ */ new Date()).toISOString()) {
    const tasks = (items || []).filter((item) => item.kind === "task" && !item.deletedAt);
    return {
      timeline: tasks.filter((item) => sameDate(item.scheduledAt, now)).sort((left, right) => new Date(left.scheduledAt) - new Date(right.scheduledAt)),
      later: tasks.filter((item) => !item.scheduledAt && item.status !== "done").sort((left, right) => new Date(left.createdAt || 0) - new Date(right.createdAt || 0))
    };
  }
  function markDeleted(record, now = (/* @__PURE__ */ new Date()).toISOString()) {
    return { ...record, deletedAt: now, updatedAt: now };
  }
  function searchHub(data, query) {
    const needle = String(query || "").trim().toLocaleLowerCase();
    if (needle.length < 2) return [];
    const itemMatches = (data.items || []).filter((item) => !item.deletedAt && `${item.title || ""}
${item.content || ""}`.toLocaleLowerCase().includes(needle)).map((item) => ({ ...item, resultType: "item", titleMatch: String(item.title || "").toLocaleLowerCase().includes(needle) }));
    const goalMatches = (data.goals || []).filter((goal) => !goal.deletedAt && `${goal.title || ""}
${goal.description || ""}`.toLocaleLowerCase().includes(needle)).map((goal) => ({ ...goal, resultType: "goal", titleMatch: String(goal.title || "").toLocaleLowerCase().includes(needle) }));
    return [...itemMatches, ...goalMatches].sort((left, right) => Number(right.titleMatch) - Number(left.titleMatch) || new Date(right.updatedAt || 0) - new Date(left.updatedAt || 0));
  }
  function validateBackup(value) {
    const requiredStores = ["items", "goals", "projects", "milestones", "relations", "areas", "settings"];
    if (!value || value.schemaVersion !== SCHEMA_VERSION) {
      return { ok: false, error: "\u5907\u4EFD\u7248\u672C\u4E0D\u53D7\u652F\u6301" };
    }
    if (!value.stores || requiredStores.some((store) => !Array.isArray(value.stores[store]))) {
      return { ok: false, error: "\u5907\u4EFD\u6570\u636E\u7ED3\u6784\u4E0D\u5B8C\u6574" };
    }
    return { ok: true };
  }

  // prototype/modules/seed.js
  function createSeedData(now = (/* @__PURE__ */ new Date()).toISOString()) {
    const day = now.slice(0, 10);
    const hubGoal = createGoal({
      id: "goal-hub",
      title: "\u4E2A\u4EBA\u4FE1\u606F\u805A\u5408\u53F0",
      description: "\u628A\u8BB0\u5F55\u3001\u4EFB\u52A1\u548C\u8D44\u6599\u653E\u8FDB\u540C\u4E00\u4E2A\u53EF\u56DE\u987E\u7684\u7CFB\u7EDF\u3002",
      completionCriteria: "\u5B8C\u6210\u672C\u5730 M1 \u5E76\u8FDE\u7EED\u4F7F\u7528\u4E00\u5468",
      now
    });
    const runGoal = createGoal({
      id: "goal-run",
      title: "\u6062\u590D\u8DD1\u6B65\u4E60\u60EF",
      description: "\u4FDD\u6301\u8F7B\u677E\u3001\u7A33\u5B9A\u3001\u53EF\u6301\u7EED\u7684\u8DD1\u6B65\u8282\u594F\u3002",
      completionCriteria: "\u8FDE\u7EED\u56DB\u5468\u6BCF\u5468\u5B8C\u6210\u4E09\u6B21\u8F7B\u677E\u8DD1",
      color: "blue",
      now
    });
    const project = createProject({
      id: "project-m1",
      title: "\u672C\u5730 M1 \u539F\u578B",
      description: "\u4ECE\u53EF\u70B9\u51FB\u539F\u578B\u8D70\u5411\u53EF\u4EE5\u6301\u7EED\u8BB0\u5F55\u7684\u672C\u5730\u5E94\u7528\u3002",
      goalId: hubGoal.id,
      now
    });
    const milestones = [
      createMilestone({ id: "milestone-shell", goalId: hubGoal.id, title: "\u5B8C\u6210\u9996\u9875\u7ED3\u6784", done: true, order: 1, now }),
      createMilestone({ id: "milestone-data", goalId: hubGoal.id, title: "\u5EFA\u7ACB\u672C\u5730\u6570\u636E\u5C42", done: false, order: 2, now }),
      createMilestone({ id: "milestone-review", goalId: hubGoal.id, title: "\u5B8C\u6210\u771F\u5B9E\u4F7F\u7528\u9A8C\u6536", done: false, order: 3, now })
    ];
    const items = [
      createItem({ id: "task-brief", kind: "task", title: "\u6574\u7406\u9996\u9875\u4FE1\u606F\u5C42\u7EA7", content: "\u628A\u4ECA\u5929\u6700\u91CD\u8981\u7684\u884C\u52A8\u653E\u5728\u7B2C\u4E00\u5C4F\u3002", status: "done", completedAt: `${day}T08:50:00.000Z`, scheduledAt: `${day}T08:30:00.000Z`, now }),
      createItem({ id: "task-m1", kind: "task", title: "\u5B8C\u6210\u672C\u5730 M1 \u6570\u636E\u5C42", content: "\u8BA9\u4EFB\u52A1\u3001\u76EE\u6807\u4E0E\u6536\u4EF6\u7BB1\u5728\u5237\u65B0\u540E\u4ECD\u7136\u5B58\u5728\u3002", scheduledAt: `${day}T10:30:00.000Z`, now }),
      createItem({ id: "task-run", kind: "task", title: "\u665A\u95F4\u8F7B\u677E\u8DD1", content: "\u4FDD\u6301\u8212\u9002\u8282\u594F\uFF0C\u4E0D\u8FFD\u6C42\u914D\u901F\u3002", scheduledAt: `${day}T19:00:00.000Z`, now }),
      createItem({ id: "note-research", kind: "note", title: "\u4FE1\u606F\u805A\u5408\u7684\u5173\u952E", content: "\u5148\u4FDD\u5B58\uFF0C\u518D\u6574\u7406\uFF1B\u4ECA\u5929\u53EA\u505A\u80FD\u63A8\u52A8\u76EE\u6807\u7684\u4E0B\u4E00\u6B65\u3002", now }),
      createItem({ id: "note-review", kind: "note", title: "\u5468\u56DE\u987E\u63D0\u9192", content: "\u5468\u672B\u770B\u4E00\u6B21\u6536\u4EF6\u7BB1\u79EF\u538B\u548C\u53CD\u590D\u5EF6\u671F\u7684\u4EFB\u52A1\u3002", now }),
      createItem({ id: "resource-indexeddb", kind: "resource", title: "IndexedDB \u672C\u5730\u5B58\u50A8\u8D44\u6599", content: "\u6D4F\u89C8\u5668\u539F\u751F\u7684\u672C\u5730\u7ED3\u6784\u5316\u6570\u636E\u80FD\u529B\u3002", url: "https://developer.mozilla.org/docs/Web/API/IndexedDB_API", status: "filed", now })
    ];
    const areas = [
      { id: "area-research", name: "\u7814\u7A76", color: "blue", order: 1, deletedAt: null },
      { id: "area-health", name: "\u5065\u5EB7", color: "green", order: 2, deletedAt: null },
      { id: "area-life", name: "\u751F\u6D3B", color: "amber", order: 3, deletedAt: null }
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

  // prototype/modules/database.js
  var DATABASE_NAME = "personal-information-hub";
  var STORE_NAMES = ["items", "goals", "projects", "milestones", "relations", "areas", "settings", "meta"];
  var BUSINESS_STORE_NAMES = STORE_NAMES.filter((name) => name !== "meta");
  var indexes = {
    items: ["kind", "status", "scheduledAt", "updatedAt", "deletedAt"],
    goals: ["status", "updatedAt", "deletedAt"],
    projects: ["status", "goalId", "updatedAt", "deletedAt"],
    milestones: ["goalId", "done", "order"],
    relations: ["fromId", "toId", "relationType"],
    areas: ["order", "deletedAt"]
  };
  function requestValue(request) {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("\u6570\u636E\u5E93\u8BF7\u6C42\u5931\u8D25"));
    });
  }
  function transactionDone(transaction) {
    return new Promise((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error("\u6570\u636E\u5E93\u4E8B\u52A1\u5931\u8D25"));
      transaction.onabort = () => reject(transaction.error || new Error("\u6570\u636E\u5E93\u4E8B\u52A1\u5DF2\u56DE\u6EDA"));
    });
  }
  function relationIdentity(relation) {
    return `${relation.fromId}:${relation.toType}:${relation.toId}:${relation.relationType}`;
  }
  async function openHubDatabase() {
    if (typeof indexedDB === "undefined") throw new Error("\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301\u672C\u5730\u6570\u636E\u5E93");
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, SCHEMA_VERSION);
      request.onupgradeneeded = () => {
        const database = request.result;
        STORE_NAMES.forEach((storeName) => {
          const store = database.objectStoreNames.contains(storeName) ? request.transaction.objectStore(storeName) : database.createObjectStore(storeName, { keyPath: "id" });
          (indexes[storeName] || []).forEach((indexName) => {
            if (!store.indexNames.contains(indexName)) store.createIndex(indexName, indexName, { unique: false });
          });
        });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("\u672C\u5730\u6570\u636E\u5E93\u65E0\u6CD5\u6253\u5F00"));
      request.onblocked = () => reject(new Error("\u672C\u5730\u6570\u636E\u5E93\u88AB\u5176\u4ED6\u9875\u9762\u5360\u7528"));
    });
  }
  async function readAll(db, storeName) {
    const transaction = db.transaction(storeName, "readonly");
    return requestValue(transaction.objectStore(storeName).getAll());
  }
  async function loadHubData(db) {
    const entries = await Promise.all(BUSINESS_STORE_NAMES.map(async (storeName) => [storeName, await readAll(db, storeName)]));
    return Object.fromEntries(entries);
  }
  async function putRecord(db, storeName, record) {
    if (!STORE_NAMES.includes(storeName) || !record?.id) throw new Error("\u65E0\u6548\u7684\u6570\u636E\u8BB0\u5F55");
    const transaction = db.transaction(storeName, "readwrite");
    transaction.objectStore(storeName).put(record);
    await transactionDone(transaction);
    return record;
  }
  async function putRecords(db, recordsByStore) {
    const stores = Object.keys(recordsByStore).filter((storeName) => STORE_NAMES.includes(storeName));
    if (!stores.length) return;
    const relations = recordsByStore.relations || [];
    if (relations.length) {
      const existing = await readAll(db, "relations");
      const keys = new Set(existing.filter((relation) => !relations.some((candidate) => candidate.id === relation.id)).map(relationIdentity));
      relations.forEach((relation) => {
        const key = relationIdentity(relation);
        if (keys.has(key)) throw new Error("\u91CD\u590D\u5173\u8054");
        keys.add(key);
      });
    }
    const transaction = db.transaction(stores, "readwrite");
    stores.forEach((storeName) => {
      (recordsByStore[storeName] || []).forEach((record) => transaction.objectStore(storeName).put(record));
    });
    await transactionDone(transaction);
  }
  async function initializeDatabase(db, seedData) {
    const metaTransaction = db.transaction("meta", "readonly");
    const marker = await requestValue(metaTransaction.objectStore("meta").get("initialized"));
    if (marker?.value) return false;
    await putRecords(db, seedData);
    await putRecord(db, "meta", { id: "initialized", value: true, schemaVersion: SCHEMA_VERSION });
    return true;
  }
  async function restoreRecord(db, storeName, id, now = (/* @__PURE__ */ new Date()).toISOString()) {
    const readTransaction = db.transaction(storeName, "readonly");
    const record = await requestValue(readTransaction.objectStore(storeName).get(id));
    if (!record) throw new Error("\u627E\u4E0D\u5230\u8981\u6062\u590D\u7684\u5185\u5BB9");
    const next = { ...record, deletedAt: null, updatedAt: now };
    await putRecord(db, storeName, next);
    return next;
  }
  async function exportDatabase(db) {
    return {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
      stores: await loadHubData(db)
    };
  }
  async function replaceDatabase(db, backup) {
    const validation = validateBackup(backup);
    if (!validation.ok) throw new Error(validation.error);
    const transaction = db.transaction(BUSINESS_STORE_NAMES.concat("meta"), "readwrite");
    BUSINESS_STORE_NAMES.forEach((storeName) => transaction.objectStore(storeName).clear());
    BUSINESS_STORE_NAMES.forEach((storeName) => {
      backup.stores[storeName].forEach((record) => transaction.objectStore(storeName).put(record));
    });
    transaction.objectStore("meta").put({ id: "initialized", value: true, schemaVersion: SCHEMA_VERSION });
    await transactionDone(transaction);
  }
  async function clearBusinessData(db) {
    const transaction = db.transaction(BUSINESS_STORE_NAMES, "readwrite");
    BUSINESS_STORE_NAMES.forEach((storeName) => transaction.objectStore(storeName).clear());
    await transactionDone(transaction);
  }

  // prototype/modules/render.js
  function escapeHtml(value) {
    return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#039;");
  }
  function formatTime(value) {
    if (!value) return "\u7A0D\u540E";
    const rawTime = String(value).match(/T(\d{2}:\d{2})/);
    return rawTime ? rawTime[1] : new Intl.DateTimeFormat("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(value));
  }
  function formatRelative(value) {
    if (!value) return "\u521A\u521A";
    const date = new Date(value);
    const today = /* @__PURE__ */ new Date();
    if (date.toDateString() === today.toDateString()) return "\u4ECA\u5929";
    return new Intl.DateTimeFormat("zh-CN", { month: "numeric", day: "numeric" }).format(date);
  }
  function goalForItem(item, data) {
    const relation = data.relations.find((candidate) => candidate.fromId === item.id && candidate.toType === "goal");
    return data.goals.find((goal) => goal.id === relation?.toId);
  }
  function taskRow(task, data) {
    const goal = goalForItem(task, data);
    const goalName = goal?.title || "\u672A\u5173\u8054\u76EE\u6807";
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
      <div class="event-block ${done ? "event-soft" : "event-sage"}"><strong>${escapeHtml(task.title)}</strong><span>${escapeHtml(task.content || "\u4ECA\u65E5\u8BA1\u5212\u4EFB\u52A1")}</span></div>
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
        <div><strong>${escapeHtml(goal.title)}</strong><span>${escapeHtml(goal.completionCriteria || goal.description || "\u6301\u7EED\u63A8\u8FDB\u4E2D")}</span></div>
        <b>${progress}%</b>
      </div>
      <div class="goal-progress${goal.color === "blue" ? " blue-progress" : ""}"><i style="width:${progress}%"></i></div>
      <div class="goal-stats"><span><b>${milestones.length}</b> \u4E2A\u91CC\u7A0B\u7891</span><span><b>${evidenceCount}</b> \u6761\u8BC1\u636E</span><span><b>${goal.status === "active" ? "\u8FDB\u884C\u4E2D" : escapeHtml(goal.status)}</b></span></div>
      <p class="goal-insight"><svg><use href="#icon-sparkle"></use></svg> ${escapeHtml(goal.description || "\u4FDD\u6301\u4E00\u4E2A\u53EF\u6267\u884C\u7684\u4E0B\u4E00\u6B65\u3002")}</p>
    </div>`;
  }
  function inboxItem(item, data) {
    const icon = item.kind === "resource" ? "link" : item.kind === "task" ? "check" : "note";
    const kind = item.kind === "resource" ? "link" : "note";
    const goal = goalForItem(item, data);
    return `
    <div class="inbox-item" data-item-id="${escapeHtml(item.id)}" data-item-title="${escapeHtml(item.title)}">
      <span class="item-kind ${kind}"><svg><use href="#icon-${icon}"></use></svg></span>
      <div><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(formatRelative(item.createdAt))} \xB7 ${item.kind === "resource" ? "\u8D44\u6599" : item.kind === "task" ? "\u4EFB\u52A1" : "\u5FEB\u901F\u8BB0\u5F55"}</span></div>
      <small>${escapeHtml(goal ? `\u5EFA\u8BAE\uFF1A${goal.title}` : "\u9700\u8981\u786E\u8BA4")}</small>
    </div>`;
  }
  function renderEmptyState(message, action = "") {
    return `<div class="empty-state"><strong>${escapeHtml(message)}</strong>${action ? `<span>${escapeHtml(action)}</span>` : ""}</div>`;
  }
  function renderToday(data, now = (/* @__PURE__ */ new Date()).toISOString()) {
    const tasks = data.items.filter((item) => item.kind === "task" && !item.deletedAt);
    const { timeline, later } = getTodayItems(tasks, now);
    const orderedTasks = [...timeline, ...later];
    const goals = data.goals.filter((goal) => !goal.deletedAt && goal.status !== "done").slice(0, 3);
    const inbox = data.items.filter((item) => item.status === "inbox" && !item.deletedAt).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const done = orderedTasks.filter((task) => task.status === "done").length;
    const next = timeline.find((task) => task.status !== "done");
    return {
      metrics: { schedule: timeline.length, done, total: orderedTasks.length, inbox: inbox.length, next: formatTime(next?.scheduledAt) },
      timeline: `<header class="card-header"><div><p class="section-kicker">TODAY</p><h2>\u4ECA\u65E5\u65F6\u95F4\u7EBF</h2></div><div class="card-actions"><span class="quiet-pill"><i></i> \u672C\u5730\u6A21\u5F0F</span><button class="icon-button module-menu" data-action="hide-module" type="button" aria-label="\u65F6\u95F4\u7EBF\u6A21\u5757\u83DC\u5355"><svg><use href="#icon-dots"></use></svg></button></div></header><div class="timeline">${timeline.length ? timeline.map(timelineSlot).join("") : renderEmptyState("\u4ECA\u5929\u8FD8\u6CA1\u6709\u5B89\u6392\u65F6\u95F4\u7684\u4EFB\u52A1", "\u53EF\u4EE5\u4ECE\u5FEB\u901F\u8BB0\u5F55\u5F00\u59CB")}</div>`,
      tasks: `<header class="card-header"><div><p class="section-kicker">NEXT ACTIONS</p><h2>\u4ECA\u65E5\u4EFB\u52A1</h2></div><div class="task-progress" aria-label="\u4EFB\u52A1\u5B8C\u6210\u8FDB\u5EA6"><span id="task-summary">\u5B8C\u6210 ${done} / ${orderedTasks.length}</span><div class="mini-progress"><i id="task-progress-bar" style="width:${orderedTasks.length ? Math.round(done / orderedTasks.length * 100) : 0}%"></i></div></div></header><div class="task-list">${orderedTasks.length ? orderedTasks.map((task) => taskRow(task, data)).join("") : renderEmptyState("\u4ECA\u5929\u8FD8\u6CA1\u6709\u4EFB\u52A1", "\u8BB0\u5F55\u4E00\u4E2A\u4E0B\u4E00\u6B65\u884C\u52A8")}</div><button class="text-button capture-trigger" data-action="create-task" type="button"><svg><use href="#icon-plus"></use></svg> \u6DFB\u52A0\u4ECA\u65E5\u4EFB\u52A1</button>`,
      goals: `<header class="card-header"><div><p class="section-kicker">MOMENTUM</p><h2>\u76EE\u6807\u52A8\u6001</h2></div><button class="icon-button module-menu" data-action="hide-module" type="button" aria-label="\u76EE\u6807\u52A8\u6001\u6A21\u5757\u83DC\u5355"><svg><use href="#icon-dots"></use></svg></button></header><div class="goal-tabs" role="tablist" aria-label="\u76EE\u6807\u7B5B\u9009">${goals.map((goal, index) => `<button class="goal-chip${index === 0 ? " is-active" : ""}" type="button" data-goal="${escapeHtml(goal.id)}" role="tab" aria-selected="${index === 0}">${escapeHtml(goal.title)}</button>`).join("")}</div>${goals.map((goal, index) => goalPanel(goal, data, index === 0)).join("")}<button class="card-link nav-shortcut" type="button" data-target-view="goals">\u67E5\u770B\u5B8C\u6574\u76EE\u6807 <svg><use href="#icon-arrow"></use></svg></button>`,
      digest: `<header class="card-header compact"><div class="ai-title"><span><svg><use href="#icon-sparkle"></use></svg></span><div><p class="section-kicker">LOCAL NOTE</p><h2>\u4ECA\u65E5\u7B80\u62A5</h2></div></div><button class="icon-button module-menu" data-action="hide-module" type="button" aria-label="\u4ECA\u65E5\u7B80\u62A5\u6A21\u5757\u83DC\u5355"><svg><use href="#icon-dots"></use></svg></button></header><p class="digest-lead">\u4ECA\u5929\u6709 ${orderedTasks.length} \u9879\u884C\u52A8\uFF0C\u5DF2\u5B8C\u6210 ${done} \u9879\uFF1B\u672C\u5730\u6570\u636E\u4F1A\u5728\u5237\u65B0\u540E\u7EE7\u7EED\u4FDD\u7559\u3002</p><ul class="digest-points"><li><span>01</span><p><strong>\u4E0B\u4E00\u6B65</strong>${escapeHtml(next ? `\u5148\u5904\u7406\u201C${next.title}\u201D\u3002` : "\u4ECE\u6536\u4EF6\u7BB1\u6311\u4E00\u6761\u5185\u5BB9\u6574\u7406\u3002")}</p></li><li><span>02</span><p><strong>\u4FDD\u6301\u8282\u594F</strong>\u628A\u8BB0\u5F55\u548C\u771F\u5B9E\u884C\u52A8\u5173\u8054\u5230\u4E00\u4E2A\u76EE\u6807\u3002</p></li></ul><button class="card-link" type="button" data-toast="\u4ECA\u65E5\u7B80\u62A5\u6765\u81EA\u672C\u5730\u6570\u636E">\u67E5\u770B\u4F9D\u636E <svg><use href="#icon-arrow"></use></svg></button>`,
      inbox: `<header class="card-header"><div><p class="section-kicker">TO ORGANIZE</p><h2>\u5F85\u6574\u7406</h2></div><span class="count-badge" id="inbox-badge">${inbox.length}</span></header><div class="inbox-list" id="inbox-list">${inbox.length ? inbox.slice(0, 5).map((item) => inboxItem(item, data)).join("") : renderEmptyState("\u6536\u4EF6\u7BB1\u5DF2\u7ECF\u6E05\u7A7A", "\u65B0\u7684\u5FEB\u901F\u8BB0\u5F55\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC")}</div><button class="card-link nav-shortcut" type="button" data-target-view="inbox">\u6574\u7406\u5168\u90E8 ${inbox.length} \u6761 <svg><use href="#icon-arrow"></use></svg></button>`
    };
  }
  function renderInbox(data) {
    const items = data.items.filter((item) => !item.deletedAt);
    return items.length ? items.map((item) => `<div class="inbox-page-row"><input type="checkbox" data-item-select="${escapeHtml(item.id)}" aria-label="\u9009\u62E9 ${escapeHtml(item.title)}">${inboxItem(item, data)}</div>`).join("") : renderEmptyState("\u6536\u4EF6\u7BB1\u662F\u7A7A\u7684", "\u5FEB\u901F\u8BB0\u5F55\u4E00\u6761\u5185\u5BB9\u5F00\u59CB\u6574\u7406");
  }
  function renderGoals(data, selectedGoalId = null) {
    const goals = data.goals.filter((goal) => !goal.deletedAt);
    if (!goals.length) return renderEmptyState("\u8FD8\u6CA1\u6709\u76EE\u6807", "\u5148\u5EFA\u7ACB\u4E00\u4E2A\u53EF\u9A8C\u8BC1\u7684\u65B9\u5411");
    const selected = goals.find((goal) => goal.id === selectedGoalId) || goals[0];
    const milestones = data.milestones.filter((milestone) => milestone.goalId === selected.id && !milestone.deletedAt).sort((a, b) => a.order - b.order);
    const projects = data.projects.filter((project) => project.goalId === selected.id && !project.deletedAt);
    const progress = calculateGoalProgress(milestones);
    return `<div class="goal-list">${goals.map((goal) => {
      const goalMilestones = data.milestones.filter((milestone) => milestone.goalId === goal.id);
      return `<button class="goal-list-item${goal.id === selected.id ? " is-active" : ""}" type="button" data-action="open-goal" data-goal-id="${escapeHtml(goal.id)}" data-goal-title="${escapeHtml(goal.title)}"><span>${escapeHtml(goal.title)}</span><b>${calculateGoalProgress(goalMilestones)}%</b><small>${escapeHtml(goal.status === "active" ? "\u8FDB\u884C\u4E2D" : goal.status)}</small></button>`;
    }).join("")}</div><div class="goal-detail-page" id="goal-detail"><div class="goal-detail-heading"><div><p class="section-kicker">GOAL DETAIL</p><h2>${escapeHtml(selected.title)}</h2><p>${escapeHtml(selected.description || "")}</p></div><strong>${progress}%</strong></div><div class="goal-progress"><i style="width:${progress}%"></i></div><div class="goal-detail-actions"><button class="primary-button" type="button" data-action="create-milestone">+ \u91CC\u7A0B\u7891</button><button class="secondary-button" type="button" data-action="create-project">+ \u9879\u76EE</button><button class="secondary-button" type="button" data-action="toggle-goal-status">${selected.status === "paused" ? "\u6062\u590D\u76EE\u6807" : "\u6682\u505C\u76EE\u6807"}</button></div><div class="milestone-list">${milestones.length ? milestones.map((milestone) => `<label class="milestone-row"><input type="checkbox" data-action="toggle-milestone" data-milestone-id="${escapeHtml(milestone.id)}" ${milestone.done ? "checked" : ""}><span>${escapeHtml(milestone.title)}</span></label>`).join("") : renderEmptyState("\u8FD8\u6CA1\u6709\u91CC\u7A0B\u7891", "\u62C6\u4E00\u4E2A\u53EF\u9A8C\u8BC1\u7684\u9636\u6BB5")}</div><div class="project-list"><p class="section-kicker">PROJECTS</p>${projects.length ? projects.map((project) => `<article class="project-row"><strong>${escapeHtml(project.title)}</strong><span>${escapeHtml(project.description || "\u72EC\u7ACB\u9879\u76EE")}</span></article>`).join("") : `<p class="muted-copy">\u8FD8\u6CA1\u6709\u5173\u8054\u9879\u76EE\u3002</p>`}</div></div>`;
  }
  function renderLibrary(data) {
    const items = data.items.filter((item) => !item.deletedAt && ["note", "resource"].includes(item.kind));
    return items.length ? items.map((item) => inboxItem(item, data)).join("") : renderEmptyState("\u8D44\u6599\u5E93\u8FD8\u6CA1\u6709\u5185\u5BB9", "\u4FDD\u5B58\u4E00\u6761\u7B14\u8BB0\u6216\u94FE\u63A5");
  }
  function renderReview(data, now = (/* @__PURE__ */ new Date()).toISOString()) {
    return `<div class="review-summary-grid"><article><span>\u4ECA\u65E5\u5B8C\u6210</span><strong>${data.items.filter((item) => item.kind === "task" && item.status === "done" && item.completedAt?.slice(0, 10) === now.slice(0, 10)).length}</strong></article><article><span>\u6536\u4EF6\u7BB1\u79EF\u538B</span><strong>${data.items.filter((item) => item.status === "inbox" && !item.deletedAt).length}</strong></article></div>`;
  }
  function renderSettings(data) {
    return `<div class="settings-summary"><strong>\u672C\u5730\u6570\u636E</strong><span>${data.items.filter((item) => !item.deletedAt).length} \u6761\u5185\u5BB9 \xB7 ${data.goals.filter((goal) => !goal.deletedAt).length} \u4E2A\u76EE\u6807</span></div>`;
  }

  // prototype/app.js
  function computeTaskSummary(tasks) {
    const done = tasks.filter((task) => task.done).length;
    const total = tasks.length;
    return { done, total, percent: total ? Math.round(done / total * 100) : 0 };
  }
  function toggleTaskState(tasks, id) {
    return tasks.map((task) => task.id === id ? { ...task, done: !task.done } : task);
  }
  function createCaptureItem(title, type, target) {
    return { title: title.trim(), type, target, status: "inbox" };
  }
  if (typeof document !== "undefined") {
    let setAppStatus = function(message) {
      const status = document.querySelector("#app-status");
      if (status) status.textContent = message;
    }, showToast = function(message, actionLabel = "", actionHandler = null) {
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
      state.toastTimer = window.setTimeout(() => {
        toast.hidden = true;
      }, 3600);
    }, switchView = function(viewName) {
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
    }, updateTodayMetrics = function(today) {
      const taskCount = document.querySelector("#metric-task-count");
      const taskNote = document.querySelector("#metric-task-note");
      const inboxCount = document.querySelector("#metric-inbox-count");
      const taskSummary = document.querySelector("#task-summary");
      const progressBar = document.querySelector("#task-progress-bar");
      if (taskCount) taskCount.textContent = `${today.metrics.done} / ${today.metrics.total}`;
      if (taskNote) taskNote.textContent = today.metrics.total === today.metrics.done ? "\u4ECA\u5929\u7684\u4EFB\u52A1\u5DF2\u5B8C\u6210" : `\u8FD8\u5269 ${today.metrics.total - today.metrics.done} \u9879`;
      if (inboxCount) inboxCount.innerHTML = `${today.metrics.inbox} <small>\u6761</small>`;
      if (taskSummary) taskSummary.textContent = `\u5B8C\u6210 ${today.metrics.done} / ${today.metrics.total}`;
      if (progressBar) progressBar.style.width = `${today.metrics.total ? Math.round(today.metrics.done / today.metrics.total * 100) : 0}%`;
      document.querySelectorAll(".nav-item[data-view='inbox'] .nav-count").forEach((badge) => {
        badge.textContent = String(today.metrics.inbox);
      });
    }, renderInboxPage = function() {
      const list = document.querySelector("#inbox-items");
      if (!list || !state.data) return;
      const filtered = filterItems(state.data.items, state.data.relations, state.inbox);
      list.innerHTML = renderInbox({ ...state.data, items: filtered });
      state.inbox.selected.forEach((id) => {
        const checkbox = list.querySelector(`[data-item-select='${CSS.escape(id)}']`);
        if (checkbox) checkbox.checked = true;
      });
      const count = document.querySelector("#inbox-selection-count");
      if (count) count.textContent = `\u5DF2\u9009 ${state.inbox.selected.size} \u6761`;
    }, renderLibraryPage = function() {
      const list = document.querySelector("#library-items");
      if (!list || !state.data) return;
      const query = state.library.query.toLocaleLowerCase();
      const items = state.data.items.filter((item) => !item.deletedAt && ["note", "resource"].includes(item.kind) && (state.library.kind === "all" || item.kind === state.library.kind) && `${item.title}
${item.content}`.toLocaleLowerCase().includes(query));
      list.innerHTML = renderLibrary({ ...state.data, items });
    }, renderTrashPage = function() {
      const list = document.querySelector("#trash-list");
      if (!list || !state.data) return;
      const deleted = [
        ...state.data.items.filter((item) => item.deletedAt).map((item) => ({ ...item, store: "items" })),
        ...state.data.goals.filter((item) => item.deletedAt).map((item) => ({ ...item, store: "goals" })),
        ...state.data.projects.filter((item) => item.deletedAt).map((item) => ({ ...item, store: "projects" }))
      ];
      list.innerHTML = deleted.length ? deleted.map((item) => `<div class="trash-row"><span>${escapeHtml(item.title)}</span><button type="button" data-action="restore-trash" data-trash-store="${item.store}" data-trash-id="${item.id}">\u6062\u590D</button></div>`).join("") : '<p class="muted-copy">\u56DE\u6536\u7AD9\u662F\u7A7A\u7684\u3002</p>';
    }, applyModulePreferences = function() {
      const setting = state.data?.settings.find((item) => item.id === "visible-modules");
      const visible = setting?.value || ["timeline", "tasks", "goals", "digest", "inbox"];
      const moduleMap = { timeline: "#day-timeline", tasks: "#today-tasks", goals: "#goal-momentum", digest: "#ai-digest", inbox: "#inbox-preview" };
      Object.entries(moduleMap).forEach(([key, selector]) => {
        const node = document.querySelector(selector);
        if (node) node.hidden = !visible.includes(key);
      });
      document.querySelectorAll("#module-preferences input").forEach((input) => {
        input.checked = visible.includes(input.value);
      });
    }, renderApp = function() {
      if (!state.data) return;
      const today = renderToday(state.data, (/* @__PURE__ */ new Date()).toISOString());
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
    }, openCaptureDialog = function(mode = "note") {
      state.selectedCaptureType = mode;
      document.querySelectorAll(".type-chip").forEach((chip) => {
        const active = chip.dataset.type === mode;
        chip.classList.toggle("is-active", active);
        chip.setAttribute("aria-checked", String(active));
      });
      captureDialog.showModal();
      window.setTimeout(() => captureInput.focus(), 50);
    }, closeCaptureDialog = function() {
      if (captureDialog.open) captureDialog.close();
    };
    const state = {
      view: "today",
      data: null,
      db: null,
      selectedCaptureType: "note",
      goalId: null,
      inbox: { query: "", kind: "all", status: "inbox", selected: /* @__PURE__ */ new Set() },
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
    async function refreshData() {
      state.data = await loadHubData(state.db);
      renderApp();
    }
    async function bootDatabase() {
      try {
        state.db = await openHubDatabase();
        await initializeDatabase(state.db, createSeedData((/* @__PURE__ */ new Date()).toISOString()));
        state.data = await loadHubData(state.db);
        state.goalId || (state.goalId = state.data.goals.find((goal) => !goal.deletedAt)?.id || null);
        setAppStatus("\u672C\u5730\u6570\u636E\u5DF2\u5C31\u7EEA");
        renderApp();
      } catch (error) {
        setAppStatus("\u672C\u5730\u6570\u636E\u65E0\u6CD5\u6253\u5F00\uFF0C\u8BF7\u91CD\u8BD5");
        showToast("\u672C\u5730\u6570\u636E\u65E0\u6CD5\u6253\u5F00\uFF0C\u8BF7\u91CD\u8BD5", "\u91CD\u8BD5", () => window.location.reload());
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
    document.querySelector("[aria-label='\u901A\u77E5']")?.addEventListener("click", () => showToast("\u4ECA\u5929\u6CA1\u6709\u9700\u8981\u7ACB\u5373\u5904\u7406\u7684\u901A\u77E5"));
    document.querySelector(".avatar-button")?.addEventListener("click", () => showToast("\u4E2A\u4EBA\u83DC\u5355\u4F1A\u5728\u8BBE\u7F6E\u9875\u9762\u4E2D\u5C55\u5F00"));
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
          showToast("\u5907\u4EFD\u5DF2\u5BFC\u51FA");
        } catch (error) {
          showToast("\u5BFC\u51FA\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
        }
        return;
      }
      if (action === "clear-data" && state.db) {
        if (!window.confirm("\u6E05\u7A7A\u540E\u5F53\u524D\u6D4F\u89C8\u5668\u4E2D\u7684\u5168\u90E8\u5185\u5BB9\u90FD\u4F1A\u88AB\u5220\u9664\uFF0C\u786E\u5B9A\u7EE7\u7EED\u5417\uFF1F")) return;
        await clearBusinessData(state.db);
        await refreshData();
        showToast("\u672C\u5730\u6570\u636E\u5DF2\u6E05\u7A7A");
        return;
      }
      if (action === "restore-trash" && state.db) {
        try {
          await restoreRecord(state.db, event.target.closest("[data-action='restore-trash']").dataset.trashStore, event.target.closest("[data-action='restore-trash']").dataset.trashId);
          await refreshData();
          showToast("\u5185\u5BB9\u5DF2\u6062\u590D");
        } catch (error) {
          showToast("\u6062\u590D\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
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
          await putRecord(state.db, "goals", { ...goal, status: goal.status === "paused" ? "active" : "paused", updatedAt: (/* @__PURE__ */ new Date()).toISOString() });
          await refreshData();
        }
        return;
      }
      if (action === "archive-selected" || action === "delete-selected") {
        const selectedIds = [...state.inbox.selected];
        if (!selectedIds.length || !state.db) {
          showToast("\u5148\u9009\u62E9\u9700\u8981\u5904\u7406\u7684\u5185\u5BB9");
          return;
        }
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const selectedItems = state.data.items.filter((item) => selectedIds.includes(item.id));
        try {
          if (action === "archive-selected") {
            await putRecords(state.db, { items: selectedItems.map((item) => ({ ...item, status: "filed", updatedAt: now })) });
            state.inbox.selected.clear();
            await refreshData();
            showToast(`\u5DF2\u5F52\u6863 ${selectedIds.length} \u6761\u5185\u5BB9`);
          } else {
            const deleted = selectedItems.map((item) => markDeleted(item, now));
            await putRecords(state.db, { items: deleted });
            state.inbox.selected.clear();
            await refreshData();
            showToast(`\u5DF2\u79FB\u5165\u56DE\u6536\u7AD9 ${selectedIds.length} \u6761\u5185\u5BB9`, "\u64A4\u9500", async () => {
              await putRecords(state.db, { items: deleted.map((item) => ({ ...item, deletedAt: null, updatedAt: (/* @__PURE__ */ new Date()).toISOString() })) });
              await refreshData();
            });
          }
        } catch (error) {
          showToast("\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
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
        const title = card.querySelector("h2")?.textContent || "\u6A21\u5757";
        card.hidden = true;
        showToast(`\u5DF2\u9690\u85CF\u201C${title}\u201D\u6A21\u5757`, "\u64A4\u9500", () => {
          card.hidden = false;
        });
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
        showToast(input.checked ? "\u4EFB\u52A1\u5DF2\u5B8C\u6210\uFF0C\u76EE\u6807\u52A8\u6001\u5DF2\u66F4\u65B0" : "\u4EFB\u52A1\u5DF2\u6062\u590D\u5230\u4ECA\u65E5\u5217\u8868");
      } catch (error) {
        input.checked = !input.checked;
        showToast("\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
      }
    });
    document.addEventListener("change", (event) => {
      const milestone = event.target.closest("[data-action='toggle-milestone']");
      if (milestone && state.db) {
        const existing = state.data.milestones.find((item) => item.id === milestone.dataset.milestoneId);
        if (existing) {
          void putRecord(state.db, "milestones", { ...existing, done: milestone.checked, updatedAt: (/* @__PURE__ */ new Date()).toISOString() }).then(refreshData);
        }
        return;
      }
      const checkbox = event.target.closest("[data-item-select]");
      if (checkbox) {
        if (checkbox.checked) state.inbox.selected.add(checkbox.dataset.itemSelect);
        else state.inbox.selected.delete(checkbox.dataset.itemSelect);
        const count = document.querySelector("#inbox-selection-count");
        if (count) count.textContent = `\u5DF2\u9009 ${state.inbox.selected.size} \u6761`;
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
      results.innerHTML = matches.length ? matches.map((result) => `<button class="search-result" type="button" data-action="open-search-result" data-result-id="${escapeHtml(result.id)}" data-result-type="${result.resultType}" data-result-kind="${result.kind || ""}"><strong>${escapeHtml(result.title)}</strong><span>${result.resultType === "goal" ? "\u76EE\u6807" : result.kind === "resource" ? "\u8D44\u6599" : result.kind === "task" ? "\u4EFB\u52A1" : "\u60F3\u6CD5"}</span></button>`).join("") : event.target.value.length >= 2 ? '<div class="empty-state">\u6CA1\u6709\u627E\u5230\u5339\u914D\u5185\u5BB9</div>' : "";
    });
    document.querySelector("#backup-input")?.addEventListener("change", async (event) => {
      const file = event.target.files?.[0];
      if (!file || !state.db) return;
      const preview = document.querySelector("#import-preview");
      try {
        const backup = JSON.parse(await file.text());
        const validation = validateBackup(backup);
        if (!validation.ok) {
          preview.textContent = "\u5BFC\u5165\u5931\u8D25\uFF0C\u5F53\u524D\u6570\u636E\u672A\u6539\u53D8";
          return;
        }
        preview.textContent = `\u51C6\u5907\u66FF\u6362 ${Object.values(backup.stores || {}).reduce((sum, records) => sum + (Array.isArray(records) ? records.length : 0), 0)} \u6761\u672C\u5730\u6570\u636E\u3002`;
        if (!window.confirm("\u5BFC\u5165\u4F1A\u66FF\u6362\u5F53\u524D\u672C\u5730\u6570\u636E\uFF0C\u786E\u5B9A\u7EE7\u7EED\u5417\uFF1F")) return;
        await replaceDatabase(state.db, backup);
        await refreshData();
        preview.textContent = "\u5BFC\u5165\u5B8C\u6210\uFF0C\u5F53\u524D\u6570\u636E\u5DF2\u66F4\u65B0\u3002";
      } catch (error) {
        preview.textContent = "\u5BFC\u5165\u5931\u8D25\uFF0C\u5F53\u524D\u6570\u636E\u672A\u6539\u53D8";
      } finally {
        event.target.value = "";
      }
    });
    document.querySelectorAll("#module-preferences input").forEach((input) => input.addEventListener("change", async () => {
      const visible = [...document.querySelectorAll("#module-preferences input:checked")].map((item) => item.value);
      await putRecord(state.db, "settings", { id: "visible-modules", value: visible });
      const moduleMap = { timeline: "#day-timeline", tasks: "#today-tasks", goals: "#goal-momentum", digest: "#ai-digest", inbox: "#inbox-preview" };
      Object.entries(moduleMap).forEach(([key, selector]) => {
        const node = document.querySelector(selector);
        if (node) node.hidden = !visible.includes(key);
      });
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
        showToast("\u76EE\u6807\u5DF2\u521B\u5EFA");
      } catch (error) {
        showToast(error.message || "\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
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
        showToast("\u91CC\u7A0B\u7891\u5DF2\u521B\u5EFA");
      } catch (error) {
        showToast(error.message || "\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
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
        showToast("\u9879\u76EE\u5DF2\u521B\u5EFA");
      } catch (error) {
        showToast(error.message || "\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
      }
    });
    document.querySelector("#item-form")?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const id = document.querySelector("#item-id").value;
      const existing = state.data?.items.find((item) => item.id === id);
      if (!existing) return;
      try {
        await putRecord(state.db, "items", { ...existing, title: document.querySelector("#item-title").value.trim(), content: document.querySelector("#item-content").value, kind: document.querySelector("#item-kind").value, updatedAt: (/* @__PURE__ */ new Date()).toISOString() });
        await refreshData();
        document.querySelector("#item-dialog").close();
        showToast("\u5185\u5BB9\u5DF2\u66F4\u65B0");
      } catch (error) {
        showToast(error.message || "\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
      }
    });
    captureForm?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const item = createCaptureItem(captureInput.value, state.selectedCaptureType, captureTarget.value);
      if (!item.title) {
        captureInput.focus();
        showToast("\u5148\u5199\u4E0B\u4E00\u70B9\u5185\u5BB9\u518D\u4FDD\u5B58");
        return;
      }
      try {
        if (!state.db) throw new Error("\u6570\u636E\u5E93\u5C1A\u672A\u5C31\u7EEA");
        const now = (/* @__PURE__ */ new Date()).toISOString();
        const storedItem = createItem({ kind: state.selectedCaptureType, title: item.title, status: state.selectedCaptureType === "task" ? "open" : "inbox", source: "manual", now });
        const targetMap = { hub: { id: "goal-hub", type: "goal" }, run: { id: "goal-run", type: "goal" } };
        const target = targetMap[captureTarget.value];
        const relation = target ? createRelation({ fromId: storedItem.id, toId: target.id, toType: target.type, relationType: "supports", now }) : null;
        await putRecords(state.db, { items: [storedItem], relations: relation ? [relation] : [] });
        await refreshData();
        captureInput.value = "";
        captureTarget.value = "inbox";
        closeCaptureDialog();
        showToast("\u5DF2\u4FDD\u5B58\u5230\u6536\u4EF6\u7BB1", "\u67E5\u770B", () => switchView("inbox"));
        window.setTimeout(() => document.querySelector(`[data-item-id='${CSS.escape(storedItem.id)}']`)?.focus(), 0);
      } catch (error) {
        setAppStatus("\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
        showToast("\u4FDD\u5B58\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5");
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
        showToast("\u641C\u7D22\u4F1A\u5728\u8D44\u6599\u5E93\u9875\u9762\u4E2D\u5C55\u5F00");
      }
    });
    const isResetMode = new URLSearchParams(window.location.search).has("test-reset");
    if (!isResetMode) void bootDatabase();
  }
})();
