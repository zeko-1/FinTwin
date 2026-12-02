import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  HORIZON_MONTHS,
  runResultSchema,
  scenarioSchema,
  snapshotSchema,
} from "@/modules/schemas";
import { createIndexedDbAdapter, type StorageAdapter } from "./index";
import { DEMO_DATABASE_NAME } from "./idb";

const companyId = "fictional-company";
const createdAt = "2025-03-31T12:00:00Z";
const savedSnapshot = snapshotSchema.parse({
  id: "snapshot-original",
  companyId,
  asOfDate: "2025-03-31",
  createdAt,
  openingCash: 100,
  reserve: 100,
  horizonMonths: HORIZON_MONTHS,
  transactions: [
    {
      id: "receipt",
      label: "دفعة تجريبية",
      category: "sales",
      direction: "receipt",
      amount: 25,
      dueDate: "2025-04-01",
      status: "confirmed",
      source: "demo",
      recurrence: "none",
      flexibility: "flexible",
      updatedAt: createdAt,
    },
  ],
});
const savedScenario = scenarioSchema.parse({
  id: "scenario-demo",
  companyId,
  snapshotId: savedSnapshot.id,
  name: "خطة تجريبية",
  overrides: { lockedTransactionIds: ["receipt"] },
  createdAt,
});
const plan = {
  months: Array.from({ length: HORIZON_MONTHS }, (_, index) => ({
    month: index + 1,
    opening: index === 0 ? 100 : 125,
    receipts: index === 0 ? 25 : 0,
    payments: 0,
    closing: 125,
  })),
  firstBreachMonth: null,
  minBalance: 125,
  minBalanceMonth: 1,
  endingCash: 125,
  drivers: [],
  windowFlags: [],
};
const savedRun = runResultSchema.parse({
  id: "run-original",
  companyId,
  scenarioId: savedScenario.id,
  snapshotId: savedSnapshot.id,
  engineVersion: "1.1.0",
  ranAt: createdAt,
  assumptions: [
    {
      key: "decision.assumption.reserve",
      params: { reserveHalalas: 100 },
      confirmedByUser: true,
    },
  ],
  baseline: plan,
  tested: plan,
  options: [],
  recommended: null,
  nextStep: {
    action: "proceed",
    headlineKey: "decision.proceed.headline",
    reasonKey: "decision.proceed.testedReason",
    tradeOffKey: "decision.proceed.tradeOff",
    nextActionKey: "decision.proceed.nextAction",
    assumptionToVerifyKey: "decision.assumption.verifySchedule",
    rerunConditionKey: "decision.rerun.scheduleChanged",
    params: { reserveHalalas: 100 },
  },
  explanationFacts: { reserveHalalas: 100, testedMinHalalas: 125 },
});

async function seed(adapter: StorageAdapter) {
  await adapter.saveSnapshot(savedSnapshot);
  await adapter.saveScenario(savedScenario);
  await adapter.saveRun(savedRun);
}

// Only the tests bypass the adapter to simulate corruption already on disk.
async function seedCorruptData() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DEMO_DATABASE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        ["snapshots", "scenarios", "runs"],
        "readwrite",
      );
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error);
      tx.objectStore("snapshots").add({
        ...savedSnapshot,
        id: "broken-snapshot",
        reserve: -100,
      });
      tx.objectStore("scenarios").add({
        ...savedScenario,
        id: "broken-scenario",
        name: false,
      });
      tx.objectStore("runs").add({
        ...savedRun,
        id: "broken-run",
        nextStep: "not-a-record",
      });
    });
  } finally {
    db.close();
  }
}

describe("IndexedDB demo storage", () => {
  beforeEach(() => {
    vi.stubGlobal("indexedDB", new IDBFactory());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns identical validated data after reopening without rerunning a projection", async () => {
    await seed(createIndexedDbAdapter());
    const reopened = createIndexedDbAdapter();
    const snapshot = await reopened.getSnapshot(savedSnapshot.id);
    const result = await reopened.getRun(savedRun.id);
    expect(snapshot).toStrictEqual(savedSnapshot);
    expect(await reopened.getScenario(savedScenario.id)).toStrictEqual(
      savedScenario,
    );
    expect(result).toStrictEqual(savedRun);
    expect(Object.isFrozen(snapshot?.transactions[0])).toBe(true);
    expect(Object.isFrozen(result?.tested.months[0])).toBe(true);
    expect(await reopened.getSnapshot("missing")).toBeNull();
    expect(await reopened.getScenario("missing")).toBeNull();
    expect(await reopened.getRun("missing")).toBeNull();
  });

  it("keeps snapshots and runs append-only and permits scenarios to be edited", async () => {
    const adapter = createIndexedDbAdapter();
    await seed(adapter);
    await expect(
      adapter.saveSnapshot({ ...savedSnapshot, reserve: 50 }),
    ).rejects.toThrow("storage_duplicate_id");
    await expect(
      adapter.saveRun({ ...savedRun, engineVersion: "4.0.0" }),
    ).rejects.toThrow("storage_duplicate_id");

    const newer = {
      ...savedSnapshot,
      id: "snapshot-revised",
      parentSnapshotId: savedSnapshot.id,
      reserve: 85,
      createdAt: "2025-03-31T11:00:00-02:00",
    };
    const edited = {
      ...savedScenario,
      name: "خطة معدّلة",
      snapshotId: newer.id,
    };
    const rerun = {
      ...savedRun,
      id: "run-revised",
      snapshotId: newer.id,
      ranAt: newer.createdAt,
      engineVersion: "1.2.0",
    };
    await adapter.saveSnapshot(newer);
    await adapter.saveScenario(edited);
    await adapter.saveRun(rerun);
    const reopened = createIndexedDbAdapter();
    expect(await reopened.getSnapshot(savedSnapshot.id)).toStrictEqual(
      savedSnapshot,
    );
    expect(await reopened.getRun(savedRun.id)).toStrictEqual(savedRun);
    expect(await reopened.getScenario(savedScenario.id)).toStrictEqual(edited);
    expect(await reopened.listSnapshots(companyId)).toStrictEqual([
      newer,
      savedSnapshot,
    ]);
    expect(await reopened.listRuns(savedScenario.id)).toStrictEqual([
      rerun,
      savedRun,
    ]);
  });

  it("filters lists and exports to the requested fictional company or scenario", async () => {
    const adapter = createIndexedDbAdapter();
    await seed(adapter);
    const otherCompany = "other-fictional-company";
    const otherSnapshot = {
      ...savedSnapshot,
      id: "other-snapshot",
      companyId: otherCompany,
    };
    const otherScenario = {
      ...savedScenario,
      id: "other-scenario",
      companyId: otherCompany,
      snapshotId: otherSnapshot.id,
    };
    const otherRun = {
      ...savedRun,
      id: "other-run",
      companyId: otherCompany,
      snapshotId: otherSnapshot.id,
      scenarioId: otherScenario.id,
    };
    await adapter.saveSnapshot(otherSnapshot);
    await adapter.saveScenario(otherScenario);
    await adapter.saveRun(otherRun);
    expect(await adapter.listSnapshots(companyId)).toStrictEqual([
      savedSnapshot,
    ]);
    expect(await adapter.listScenarios(companyId)).toStrictEqual([
      savedScenario,
    ]);
    expect(await adapter.listRuns(savedScenario.id)).toStrictEqual([savedRun]);
    expect(await adapter.exportCompany(companyId)).toStrictEqual({
      companyId,
      snapshots: [savedSnapshot],
      scenarios: [savedScenario],
      runs: [savedRun],
    });
    expect(await adapter.exportCompany(otherCompany)).toStrictEqual({
      companyId: otherCompany,
      snapshots: [otherSnapshot],
      scenarios: [otherScenario],
      runs: [otherRun],
    });
  });

  it("omits corrupt rows from normal reads and never returns a partial company export", async () => {
    const adapter = createIndexedDbAdapter();
    await seed(adapter);
    await seedCorruptData();
    expect(await adapter.getSnapshot("broken-snapshot")).toBeNull();
    expect(await adapter.getScenario("broken-scenario")).toBeNull();
    expect(await adapter.getRun("broken-run")).toBeNull();
    expect(await adapter.listSnapshots(companyId)).toStrictEqual([
      savedSnapshot,
    ]);
    expect(await adapter.listScenarios(companyId)).toStrictEqual([
      savedScenario,
    ]);
    expect(await adapter.listRuns(savedScenario.id)).toStrictEqual([savedRun]);
    await expect(adapter.exportCompany(companyId)).rejects.toThrow(
      "storage_corrupt_record",
    );
  });

  it("rejects invalid writes without replacing a valid record", async () => {
    const adapter = createIndexedDbAdapter();
    await seed(adapter);
    await expect(
      adapter.saveSnapshot({
        ...savedSnapshot,
        id: "invalid",
        openingCash: 0.5,
      }),
    ).rejects.toThrow("storage_invalid_record");
    await expect(
      adapter.saveScenario({ ...savedScenario, name: "" }),
    ).rejects.toThrow("storage_invalid_record");
    await expect(
      adapter.saveRun({ ...savedRun, id: "invalid", engineVersion: "" }),
    ).rejects.toThrow("storage_invalid_record");
    expect(await adapter.getSnapshot("invalid")).toBeNull();
    expect(await adapter.getScenario(savedScenario.id)).toStrictEqual(
      savedScenario,
    );
    expect(await adapter.getRun("invalid")).toBeNull();
  });

  it("clears all demo stores and leaves the database usable", async () => {
    const adapter = createIndexedDbAdapter();
    await seed(adapter);
    await seedCorruptData();
    await adapter.clearAll();
    const reopened = createIndexedDbAdapter();
    expect(await reopened.exportCompany(companyId)).toStrictEqual({
      companyId,
      snapshots: [],
      scenarios: [],
      runs: [],
    });
    expect(await reopened.getRun(savedRun.id)).toBeNull();
    await reopened.saveSnapshot(savedSnapshot);
    expect(await reopened.getSnapshot(savedSnapshot.id)).toStrictEqual(
      savedSnapshot,
    );
  });

  it("does not open the browser database until needed and rejects gracefully if unavailable", async () => {
    vi.stubGlobal("indexedDB", undefined);
    const adapter = createIndexedDbAdapter();
    await expect(adapter.getSnapshot(savedSnapshot.id)).rejects.toThrow(
      "storage_unavailable",
    );
  });
});
