import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEMO_DELAYED_RECEIPT_ID,
  DEMO_DISTRIBUTOR_SNAPSHOT,
  DEMO_GROWTH_OVERRIDES,
} from "@/fixtures/saudi-distributor";
import { createIndexedDbAdapter } from "@/modules/storage";
import { runLabPreview, saveLabDecision } from "../lab/preview";
import { prepareRerun, rerunSavedDecision } from "../lab/rerun";
import {
  getSavedDecision,
  listDecisionHistory,
  readHistoricalSnapshot,
} from "./history";

const original = DEMO_DISTRIBUTOR_SNAPSHOT;
const changed = {
  ...original,
  id: "post-invoice-change",
  parentSnapshotId: original.id,
  createdAt: "2025-04-02T12:00:00Z",
  transactions: original.transactions.map((row) =>
    row.id === DEMO_DELAYED_RECEIPT_ID
      ? { ...row, expectedDate: "2025-07-20" }
      : row,
  ),
};

describe("saved decisions in the browser", () => {
  beforeEach(() => vi.stubGlobal("indexedDB", new IDBFactory()));
  afterEach(() => vi.unstubAllGlobals());

  it("publishes only via explicit save and keeps the first run ID, values, and assumptions unchanged", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(original);
    await storage.saveScenario({
      id: "baseline:example",
      companyId: original.companyId,
      snapshotId: original.id,
      name: "Baseline",
      overrides: { lockedTransactionIds: [] },
      createdAt: original.createdAt,
      savedAt: original.createdAt,
    });
    const preview = await runLabPreview(
      storage,
      original,
      DEMO_GROWTH_OVERRIDES,
    );
    expect(await storage.listScenarios(original.companyId)).toEqual([]);
    expect(await prepareRerun(storage, preview.scenarioId)).toBeNull();
    const write = vi.spyOn(storage, "saveRun");
    const saved = await saveLabDecision(storage, preview.id);
    expect(saved.run).toEqual(preview);
    expect(saved.scenario).toMatchObject({
      id: preview.scenarioId,
      snapshotId: original.id,
      name: DEMO_GROWTH_OVERRIDES.oneTimeCosts[0].label,
      savedAt: expect.any(String),
    });
    expect(await saveLabDecision(storage, preview.id)).toEqual(saved);
    expect(write).not.toHaveBeenCalled();
    const reopened = createIndexedDbAdapter();
    expect(await reopened.listScenarios(original.companyId)).toEqual([
      saved.scenario,
    ]);
    expect(await listDecisionHistory(reopened, saved.scenario.id)).toEqual([
      preview,
    ]);
  });

  it("reviews a changed invoice and appends a rerun against the latest snapshot without rewriting history", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(original);
    const first = await runLabPreview(storage, original, DEMO_GROWTH_OVERRIDES);
    const { scenario } = await saveLabDecision(storage, first.id);
    const review = await prepareRerun(storage, scenario.id);
    expect(review?.latest.id).toBe(original.id);
    await storage.saveSnapshot(changed);

    const stale = await rerunSavedDecision(storage, scenario.id, original.id);
    expect(stale).toMatchObject({
      kind: "review",
      review: {
        latest: { id: changed.id },
        receiptChanges: [
          {
            id: DEMO_DELAYED_RECEIPT_ID,
            oldDate: "2025-06-20",
            newDate: "2025-07-20",
          },
        ],
      },
    });
    expect(await listDecisionHistory(storage, scenario.id)).toEqual([first]);
    const refreshed = await rerunSavedDecision(
      storage,
      scenario.id,
      changed.id,
    );
    if (refreshed.kind !== "saved") throw new Error("Expected a new run");
    expect(refreshed.run.id).not.toBe(first.id);
    expect(refreshed.run).toMatchObject({
      snapshotId: changed.id,
      scenarioId: scenario.id,
      tested: { minBalance: 5_700_000 },
      recommended: { movableMonth: 4, plan: { minBalance: 10_700_000 } },
    });
    expect(refreshed.run.assumptions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          params: expect.objectContaining({
            receiptExpectedDate: "2025-07-20",
          }),
        }),
      ]),
    );

    const afterReload = createIndexedDbAdapter();
    expect(await getSavedDecision(afterReload, scenario.id)).toEqual(scenario);
    expect(
      (await listDecisionHistory(afterReload, scenario.id))
        .map(({ id }) => id)
        .sort(),
    ).toEqual([first.id, refreshed.run.id].sort());
    expect(await afterReload.getRun(first.id)).toEqual(first);
    expect(first).toMatchObject({
      snapshotId: original.id,
      tested: { minBalance: 5_800_000 },
      recommended: { movableMonth: 3, plan: { minBalance: 10_800_000 } },
    });
    expect(first.assumptions).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          params: expect.objectContaining({
            receiptExpectedDate: "2025-06-20",
          }),
        }),
      ]),
    );
    expect(await readHistoricalSnapshot(afterReload, original.id)).toEqual(
      original,
    );
  });

  it("does not silently drop an override or append a run when a receipt is no longer movable", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(original);
    const first = await runLabPreview(storage, original, {
      lockedTransactionIds: [],
      moveReceipts: [
        {
          transactionId: DEMO_DELAYED_RECEIPT_ID,
          newExpectedDate: "2025-08-20",
        },
      ],
    });
    const { scenario } = await saveLabDecision(storage, first.id);
    await storage.saveSnapshot(changed);
    expect(await prepareRerun(storage, scenario.id)).toMatchObject({
      blocked: false,
      moves: [{ currentDate: "2025-07-20", proposedDate: "2025-08-20" }],
    });
    const locked = {
      ...changed,
      id: "locked-invoice",
      createdAt: "2025-04-03T12:00:00Z",
      transactions: changed.transactions.map((row) =>
        row.id === DEMO_DELAYED_RECEIPT_ID
          ? { ...row, flexibility: "fixed" as const }
          : row,
      ),
    };
    await storage.saveSnapshot(locked);
    expect(
      await rerunSavedDecision(storage, scenario.id, locked.id),
    ).toMatchObject({
      kind: "review",
      review: { blocked: true, moves: [{ blocked: true }] },
    });
    expect(await listDecisionHistory(storage, scenario.id)).toEqual([first]);
  });

  it.each([
    ["2025-06-20", "2025-06-20"],
    ["2025-08-20", "2025-09-20"],
  ])(
    "keeps a saved result and blocks rerunning a one-time receipt outside the updated opening balance (%s, %s)",
    async (asOfDate, expectedDate) => {
      const storage = createIndexedDbAdapter();
      await storage.saveSnapshot(original);
      const first = await runLabPreview(storage, original, {
        lockedTransactionIds: [],
        moveReceipts: [
          {
            transactionId: DEMO_DELAYED_RECEIPT_ID,
            newExpectedDate: "2025-08-20",
          },
        ],
      });
      const { scenario } = await saveLabDecision(storage, first.id);
      const latest = {
        ...original,
        id: "moved-opening-date",
        parentSnapshotId: original.id,
        asOfDate,
        createdAt: asOfDate + "T12:00:00Z",
        transactions: original.transactions.map((row) =>
          row.id === DEMO_DELAYED_RECEIPT_ID ? { ...row, expectedDate } : row,
        ),
      };
      await storage.saveSnapshot(latest);
      const write = vi.spyOn(storage, "saveRun");
      const rerun = await rerunSavedDecision(storage, scenario.id, latest.id);
      expect(rerun).toMatchObject({
        kind: "review",
        review: { blocked: true, moves: [{ blocked: true }] },
      });
      expect(write).not.toHaveBeenCalled();
      expect(await listDecisionHistory(storage, scenario.id)).toEqual([first]);
    },
  );
});
