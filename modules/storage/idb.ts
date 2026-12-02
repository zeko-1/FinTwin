export const DEMO_DATABASE_NAME = "fintwin-demo";
const VERSION = 1;
export const STORES = ["snapshots", "scenarios", "runs"] as const;
export type StoreName = (typeof STORES)[number];

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    let request: IDBOpenDBRequest;
    try {
      request = globalThis.indexedDB.open(DEMO_DATABASE_NAME, VERSION);
    } catch {
      reject(new Error("storage_unavailable"));
      return;
    }

    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error("storage_blocked"));
    };
    request.onerror = () => reject(new Error("storage_open_failed"));
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of STORES) {
        const store = db.createObjectStore(name, { keyPath: "id" });
        store.createIndex("companyId", "companyId");
        if (name === "runs") store.createIndex("scenarioId", "scenarioId");
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

// Queue requests synchronously and read results only when the transaction completes.
export async function transact<T>(
  names: StoreName | StoreName[],
  mode: "readonly" | "readwrite",
  queue: (transaction: IDBTransaction) => () => T,
): Promise<T> {
  const db = await openDatabase();
  try {
    const transaction = db.transaction(names, mode);
    return await new Promise<T>((resolve, reject) => {
      transaction.onabort = () =>
        reject(
          new Error(
            transaction.error?.name === "ConstraintError"
              ? "storage_duplicate_id"
              : "storage_transaction_failed",
          ),
        );

      let finalize: () => T;
      try {
        finalize = queue(transaction);
      } catch (error) {
        transaction.abort();
        reject(error);
        return;
      }
      transaction.oncomplete = () => {
        try {
          resolve(finalize());
        } catch (error) {
          reject(error);
        }
      };
    });
  } finally {
    db.close();
  }
}
