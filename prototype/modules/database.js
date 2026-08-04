import { SCHEMA_VERSION, validateBackup } from "./model.js";

export const DATABASE_NAME = "personal-information-hub";
export const STORE_NAMES = ["items", "goals", "projects", "milestones", "relations", "areas", "settings", "meta"];
export const BUSINESS_STORE_NAMES = STORE_NAMES.filter((name) => name !== "meta");

const indexes = {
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
    request.onerror = () => reject(request.error || new Error("数据库请求失败"));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("数据库事务失败"));
    transaction.onabort = () => reject(transaction.error || new Error("数据库事务已回滚"));
  });
}

function relationIdentity(relation) {
  return `${relation.fromId}:${relation.toType}:${relation.toId}:${relation.relationType}`;
}

export async function openHubDatabase() {
  if (typeof indexedDB === "undefined") throw new Error("当前环境不支持本地数据库");
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, SCHEMA_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      STORE_NAMES.forEach((storeName) => {
        const store = database.objectStoreNames.contains(storeName)
          ? request.transaction.objectStore(storeName)
          : database.createObjectStore(storeName, { keyPath: "id" });
        (indexes[storeName] || []).forEach((indexName) => {
          if (!store.indexNames.contains(indexName)) store.createIndex(indexName, indexName, { unique: false });
        });
      });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("本地数据库无法打开"));
    request.onblocked = () => reject(new Error("本地数据库被其他页面占用"));
  });
}

export async function readAll(db, storeName) {
  const transaction = db.transaction(storeName, "readonly");
  return requestValue(transaction.objectStore(storeName).getAll());
}

export async function loadHubData(db) {
  const entries = await Promise.all(BUSINESS_STORE_NAMES.map(async (storeName) => [storeName, await readAll(db, storeName)]));
  return Object.fromEntries(entries);
}

export async function putRecord(db, storeName, record) {
  if (!STORE_NAMES.includes(storeName) || !record?.id) throw new Error("无效的数据记录");
  const transaction = db.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).put(record);
  await transactionDone(transaction);
  return record;
}

export async function putRecords(db, recordsByStore) {
  const stores = Object.keys(recordsByStore).filter((storeName) => STORE_NAMES.includes(storeName));
  if (!stores.length) return;
  const relations = recordsByStore.relations || [];
  if (relations.length) {
    const existing = await readAll(db, "relations");
    const keys = new Set(existing
      .filter((relation) => !relations.some((candidate) => candidate.id === relation.id))
      .map(relationIdentity));
    relations.forEach((relation) => {
      const key = relationIdentity(relation);
      if (keys.has(key)) throw new Error("重复关联");
      keys.add(key);
    });
  }
  const transaction = db.transaction(stores, "readwrite");
  stores.forEach((storeName) => {
    (recordsByStore[storeName] || []).forEach((record) => transaction.objectStore(storeName).put(record));
  });
  await transactionDone(transaction);
}

export async function initializeDatabase(db, seedData) {
  const metaTransaction = db.transaction("meta", "readonly");
  const marker = await requestValue(metaTransaction.objectStore("meta").get("initialized"));
  if (marker?.value) return false;
  await putRecords(db, seedData);
  await putRecord(db, "meta", { id: "initialized", value: true, schemaVersion: SCHEMA_VERSION });
  return true;
}

export async function softDelete(db, storeName, id, now = new Date().toISOString()) {
  const readTransaction = db.transaction(storeName, "readonly");
  const record = await requestValue(readTransaction.objectStore(storeName).get(id));
  if (!record) throw new Error("找不到要删除的内容");
  const next = { ...record, deletedAt: now, updatedAt: now };
  await putRecord(db, storeName, next);
  return next;
}

export async function restoreRecord(db, storeName, id, now = new Date().toISOString()) {
  const readTransaction = db.transaction(storeName, "readonly");
  const record = await requestValue(readTransaction.objectStore(storeName).get(id));
  if (!record) throw new Error("找不到要恢复的内容");
  const next = { ...record, deletedAt: null, updatedAt: now };
  await putRecord(db, storeName, next);
  return next;
}

export async function exportDatabase(db) {
  return {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    stores: await loadHubData(db)
  };
}

export async function replaceDatabase(db, backup) {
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

export async function clearBusinessData(db) {
  const transaction = db.transaction(BUSINESS_STORE_NAMES, "readwrite");
  BUSINESS_STORE_NAMES.forEach((storeName) => transaction.objectStore(storeName).clear());
  await transactionDone(transaction);
}
