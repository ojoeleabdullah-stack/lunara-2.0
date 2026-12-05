"use client";

export interface QueuedResult {
  submissionId: string;
  fixtureId: string;
  payload: Record<string, unknown>;
  queuedAt: number;
}

const DB_NAME = "lunara-offline";
const STORE = "results";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "submissionId" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function queueResult(item: QueuedResult): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).put(item);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
}

export async function queuedResults(): Promise<QueuedResult[]> {
  const db = await openDb();
  const items = await new Promise<QueuedResult[]>((resolve, reject) => {
    const transaction = db.transaction(STORE, "readonly");
    const request = transaction.objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as QueuedResult[]);
    request.onerror = () => reject(request.error);
  });
  db.close();
  return items.sort((a, b) => a.queuedAt - b.queuedAt);
}

export async function removeQueued(submissionId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE, "readwrite");
    transaction.objectStore(STORE).delete(submissionId);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
}

export interface FlushSummary {
  synced: number;
  rejected: string[];
  remaining: number;
}

/** Replays queued results in order. Safe because the API is idempotent. */
export async function flushQueue(): Promise<FlushSummary> {
  const items = await queuedResults();
  let synced = 0;
  const rejected: string[] = [];

  for (const item of items) {
    try {
      const response = await fetch("/api/results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(item.payload),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (response.ok) {
        await removeQueued(item.submissionId);
        synced += 1;
      } else if (response.status >= 400 && response.status < 500) {
        await removeQueued(item.submissionId);
        rejected.push(data.error ?? "A queued result was rejected.");
      } else {
        break;
      }
    } catch {
      break;
    }
  }

  const remaining = (await queuedResults()).length;
  return { synced, rejected, remaining };
}
