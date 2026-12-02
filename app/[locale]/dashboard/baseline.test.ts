import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEMO_DELAYED_RECEIPT_ID,
  DEMO_DISTRIBUTOR_SNAPSHOT,
  DEMO_GROWTH_OVERRIDES,
} from "@/fixtures/saudi-distributor";
import { runScenario } from "@/modules/cash-engine";
import { createIndexedDbAdapter } from "@/modules/storage";
import { loadDashboard } from "./baseline";
import { monthLabel } from "./labels";

const snapshot = DEMO_DISTRIBUTOR_SNAPSHOT;
const { companyId } = snapshot;
const later = "2025-04-01T00:00:00Z";

describe("dashboard baseline", () => {
  beforeEach(() => vi.stubGlobal("indexedDB", new IDBFactory()));
  afterEach(() => vi.unstubAllGlobals());

  it("starts empty and does not save the fixture implicitly", async () => {
    const storage = createIndexedDbAdapter();
    expect(await loadDashboard(storage)).toBeNull();
    expect(await storage.exportCompany(companyId)).toMatchObject({
      snapshots: [],
      scenarios: [],
      runs: [],
    });
  });

  it("lets a read-only member see a saved baseline without computing a new one", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const viewer = {
      listSnapshots: storage.listSnapshots,
      getRun: storage.getRun,
    };
    expect(await loadDashboard(viewer)).toBeNull();
    expect((await storage.exportCompany(companyId)).runs).toEqual([]);
    const stored = await loadDashboard(storage);
    expect(stored).not.toBeNull();
    expect(await loadDashboard(viewer)).toEqual(stored);
    expect((await storage.exportCompany(companyId)).runs).toHaveLength(1);
  });

  it("scopes a signed-in baseline to its company and reuses UUID keys", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const signedCompanyId = "a919ae56-d792-4f5e-bcd7-3009cfee2486";
    expect(await loadDashboard(storage, signedCompanyId)).toBeNull();
    const signedSnapshot = {
      ...snapshot,
      companyId: signedCompanyId,
      id: "b919ae56-d792-4f5e-bcd7-3009cfee2486",
    };
    await storage.saveSnapshot(signedSnapshot);
    const first = await loadDashboard(storage, signedCompanyId);
    expect(first?.run).toMatchObject({
      id: expect.stringMatching(
        /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/u,
      ),
      companyId: signedCompanyId,
      snapshotId: signedSnapshot.id,
      baseline: { minBalance: 12_500_000 },
    });
    expect(await storage.getScenario(first!.run.scenarioId)).toMatchObject({
      companyId: signedCompanyId,
      kind: "baseline",
    });
    expect(await loadDashboard(storage, signedCompanyId)).toEqual(first);
    expect(await storage.listScenarios(signedCompanyId)).toEqual([]);
    expect((await storage.exportCompany(companyId)).runs).toEqual([]);
  });

  it("reads the confirmed demo through IndexedDB, appends the baseline once, and keeps it out of Decisions", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const result = await loadDashboard(storage);
    if (!result) throw new Error("Expected a dashboard baseline");
    const { run, movements, reserve } = result;
    expect(reserve).toBe(10_000_000);
    expect(run.baseline).toMatchObject({
      minBalance: 12_500_000,
      firstBreachMonth: null,
      endingCash: 29_000_000,
    });
    expect(run.baseline.months[0]).toMatchObject({
      opening: 20_000_000,
      closing: 12_500_000,
    });
    expect(
      movements.flatMap((rows, index) =>
        rows
          .filter(({ id }) => id === DEMO_DELAYED_RECEIPT_ID)
          .map(() => index + 1),
      ),
    ).toEqual([3]);
    expect(
      movements[2].find(({ id }) => id === DEMO_DELAYED_RECEIPT_ID),
    ).toMatchObject({
      status: "assumed",
      source: "demo",
      dueDate: "2025-04-20",
      expectedDate: "2025-06-20",
    });
    expect(await storage.getRun(run.id)).toEqual(run);
    expect(await storage.getScenario(run.scenarioId)).toMatchObject({
      overrides: { lockedTransactionIds: [] },
    });
    expect(await storage.listScenarios(companyId)).toEqual([]);
    expect((await storage.exportCompany(companyId)).runs).toEqual([run]);

    const reopened = createIndexedDbAdapter();
    const save = vi.spyOn(reopened, "saveRun");
    expect(await loadDashboard(reopened)).toEqual(result);
    expect(save).not.toHaveBeenCalled();
    expect(await reopened.listRuns(run.scenarioId)).toEqual([run]);
  });

  it("converges on a single stored run if two clients open the same snapshot", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const [first, second] = await Promise.all([
      loadDashboard(storage),
      loadDashboard(createIndexedDbAdapter()),
    ]);
    expect(first).not.toBeNull();
    expect(second).toEqual(first);
    expect((await storage.exportCompany(companyId)).runs).toHaveLength(1);
  });

  it("ignores a decision and switches only when a newer snapshot is confirmed", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const initial = await loadDashboard(storage);
    if (!initial) throw new Error("Expected a dashboard baseline");
    const scenario = {
      id: "demo-growth",
      companyId,
      snapshotId: snapshot.id,
      name: "Demo growth",
      overrides: DEMO_GROWTH_OVERRIDES,
      createdAt: later,
    };
    const tested = runScenario(snapshot, scenario, {
      id: "demo-growth-run",
      ranAt: later,
    });
    expect(tested.tested.minBalance).toBe(5_800_000);
    await storage.saveScenario(scenario);
    await storage.saveRun(tested);
    expect(await loadDashboard(storage)).toEqual(initial);
    expect(await storage.listScenarios(companyId)).toEqual([scenario]);

    const updated = {
      ...snapshot,
      id: "new-demo-snapshot",
      createdAt: later,
      parentSnapshotId: snapshot.id,
      openingCash: 16_000_000,
    };
    await storage.saveSnapshot(updated);
    const result = await loadDashboard(storage);
    expect(result?.snapshot).toEqual(updated);
    expect(result?.run.baseline).toMatchObject({
      minBalance: 8_500_000,
      firstBreachMonth: 1,
    });
    expect(
      result?.run.baseline.drivers.some(
        ({ direction }) => direction === "payment",
      ),
    ).toBe(true);
    expect(result?.run.id).not.toBe(initial.run.id);
    expect(await storage.getRun(initial.run.id)).toEqual(initial.run);
    expect(await storage.getRun(tested.id)).toEqual(tested);
  });

  it("uses the stored baseline’s window rules for upcoming sources and notices", async () => {
    const storage = createIndexedDbAdapter();
    const [receipt] = snapshot.transactions;
    await storage.saveSnapshot({
      ...snapshot,
      asOfDate: "2025-03-15",
      transactions: [
        { ...receipt, id: "rolled", expectedDate: "2025-03-25" },
        { ...receipt, id: "past", expectedDate: "2025-03-01" },
        { ...receipt, id: "outside", expectedDate: "2025-10-01" },
        {
          ...receipt,
          id: "ongoing",
          expectedDate: "2025-03-01",
          recurrence: "monthly",
        },
      ],
    });
    const result = await loadDashboard(storage);
    expect(result?.movements.map((rows) => rows.map(({ id }) => id))).toEqual([
      ["ongoing", "rolled"],
      ["ongoing"],
      ["ongoing"],
      ["ongoing"],
      ["ongoing"],
      ["ongoing"],
    ]);
    expect(result?.run.baseline.windowFlags).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          transactionId: "rolled",
          reason: "rolledForward",
          firstProjectedMonth: 1,
        }),
        expect.objectContaining({
          transactionId: "past",
          reason: "onOrBeforeAsOf",
          firstProjectedMonth: null,
        }),
        expect.objectContaining({
          transactionId: "outside",
          reason: "outsideWindow",
          firstProjectedMonth: null,
        }),
        expect.objectContaining({
          transactionId: "ongoing",
          reason: "onOrBeforeAsOf",
          firstProjectedMonth: 1,
        }),
      ]),
    );
  });

  it("labels the next calendar month in either locale with Latin digits", () => {
    expect(monthLabel("2025-12-31", 1, "en")).toBe("January 2026");
    expect(monthLabel("2025-12-31", 1, "ar")).toBe("يناير 2026");
  });
});
