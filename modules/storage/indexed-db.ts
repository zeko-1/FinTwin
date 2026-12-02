import {
  runResultSchema,
  scenarioSchema,
  snapshotSchema,
} from "@/modules/schemas";
import {
  BASELINE_SCENARIO_PREFIX,
  LAB_PREVIEW_SCENARIO_PREFIX,
  type StorageAdapter,
} from "./adapter";
import { STORES, transact, type StoreName } from "./idb";

type Validator<T> = {
  safeParse(input: unknown): { success: true; data: T } | { success: false };
};

function record<T>(schema: Validator<T>, raw: unknown): T | null {
  const result = schema.safeParse(raw);
  return result.success ? result.data : null;
}

function records<T>(
  schema: Validator<T>,
  values: readonly unknown[],
  onInvalid: "omit" | "reject" = "omit",
): T[] {
  const valid: T[] = [];
  for (const value of values) {
    const parsed = record(schema, value);
    if (parsed !== null) valid.push(parsed);
    else if (onInvalid === "reject") throw new Error("storage_corrupt_record");
  }
  return valid;
}

function forWrite<T>(schema: Validator<T>, input: unknown): T {
  const value = record(schema, input);
  if (value === null) throw new Error("storage_invalid_record");
  return value;
}

function newestFirst<T extends { id: string }>(
  values: T[],
  date: (value: T) => string,
): T[] {
  return values.sort(
    (a, b) =>
      Date.parse(date(b)) - Date.parse(date(a)) ||
      (a.id < b.id ? -1 : a.id === b.id ? 0 : 1),
  );
}

function get<T>(
  name: StoreName,
  id: string,
  schema: Validator<T>,
): Promise<T | null> {
  return transact(name, "readonly", (transaction) => {
    const request = transaction.objectStore(name).get(id);
    return () => record(schema, request.result);
  });
}

function list<T>(
  name: StoreName,
  index: "companyId" | "scenarioId",
  key: string,
  schema: Validator<T>,
): Promise<T[]> {
  return transact(name, "readonly", (transaction) => {
    const request = transaction.objectStore(name).index(index).getAll(key);
    return () => records(schema, request.result);
  });
}

function append<T>(name: "snapshots" | "runs", value: T): Promise<void> {
  return transact(name, "readwrite", (transaction) => {
    transaction.objectStore(name).add(value);
    return () => undefined;
  });
}

export function createIndexedDbAdapter(): StorageAdapter {
  return {
    async saveSnapshot(snapshot) {
      await append("snapshots", forWrite(snapshotSchema, snapshot));
    },
    getSnapshot: (id) => get("snapshots", id, snapshotSchema),
    async listSnapshots(companyId) {
      return newestFirst(
        await list("snapshots", "companyId", companyId, snapshotSchema),
        ({ createdAt }) => createdAt,
      );
    },

    async saveScenario(scenario) {
      const validated = forWrite(scenarioSchema, scenario);
      await transact("scenarios", "readwrite", (transaction) => {
        transaction.objectStore("scenarios").put(validated);
        return () => undefined;
      });
    },
    getScenario: (id) => get("scenarios", id, scenarioSchema),
    async listScenarios(companyId) {
      return newestFirst(
        (
          await list("scenarios", "companyId", companyId, scenarioSchema)
        ).filter(
          ({ id }) =>
            !id.startsWith(BASELINE_SCENARIO_PREFIX) &&
            !id.startsWith(LAB_PREVIEW_SCENARIO_PREFIX),
        ),
        ({ createdAt }) => createdAt,
      );
    },

    async saveRun(run) {
      await append("runs", forWrite(runResultSchema, run));
    },
    getRun: (id) => get("runs", id, runResultSchema),
    async listRuns(scenarioId) {
      return newestFirst(
        await list("runs", "scenarioId", scenarioId, runResultSchema),
        ({ ranAt }) => ranAt,
      );
    },

    exportCompany(companyId) {
      return transact([...STORES], "readonly", (transaction) => {
        const byCompany = (name: StoreName) =>
          transaction.objectStore(name).index("companyId").getAll(companyId);
        const snapshots = byCompany("snapshots");
        const scenarios = byCompany("scenarios");
        const runs = byCompany("runs");
        return () => ({
          companyId,
          snapshots: newestFirst(
            records(snapshotSchema, snapshots.result, "reject"),
            ({ createdAt }) => createdAt,
          ),
          scenarios: newestFirst(
            records(scenarioSchema, scenarios.result, "reject"),
            ({ createdAt }) => createdAt,
          ),
          runs: newestFirst(
            records(runResultSchema, runs.result, "reject"),
            ({ ranAt }) => ranAt,
          ),
        });
      });
    },

    clearAll() {
      return transact([...STORES], "readwrite", (transaction) => {
        for (const name of STORES) transaction.objectStore(name).clear();
        return () => undefined;
      });
    },
  };
}
