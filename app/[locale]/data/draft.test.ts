import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_DISTRIBUTOR_SNAPSHOT as demo } from "@/fixtures/saudi-distributor";
import { createIndexedDbAdapter } from "@/modules/storage";
import { fromSnapshot, rowWindow } from "./draft";
import {
  addRow,
  cancelDraft,
  clearDemo,
  getWorkspaceStore,
  loadLatest,
  removeRow,
  saveDraft,
  selectSource,
  updateField,
  updateRow,
} from "./workspace";

describe("company data draft", () => {
  beforeEach(() => {
    vi.stubGlobal("indexedDB", new IDBFactory());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reviews the fixture before saving, then appends a linked revision without replacing the first snapshot", async () => {
    const storage = createIndexedDbAdapter();
    const store = getWorkspaceStore();
    await loadLatest(store);
    selectSource(store, "demo");
    expect(store.getState().draft).toEqual(fromSnapshot(demo));
    expect(await storage.listSnapshots(demo.companyId)).toEqual([]);
    await saveDraft(store);
    const first = store.getState().latest;
    expect(first).toMatchObject({
      openingCash: demo.openingCash,
      reserve: demo.reserve,
      transactions: demo.transactions,
    });
    expect(first?.parentSnapshotId).toBeUndefined();
    if (!first) throw new Error("missing original snapshot");

    updateField(store, "reserve", "1.005");
    await saveDraft(store);
    expect(store.getState()).toMatchObject({
      notice: "invalid",
      errors: { fields: { reserve: true } },
      draft: { reserve: "1.005" },
    });
    expect(await storage.listSnapshots(demo.companyId)).toEqual([first]);

    updateField(store, "reserve", "95000.25");
    updateRow(store, demo.transactions[0].id, "status", "confirmed");
    await saveDraft(store);
    const second = store.getState().latest;
    expect(second).toMatchObject({
      parentSnapshotId: first.id,
      reserve: 9_500_025,
    });
    expect(second?.transactions[0]).toMatchObject({
      id: demo.transactions[0].id,
      status: "confirmed",
      source: "manual",
    });
    expect(second?.transactions[1]).toEqual(first.transactions[1]);
    expect(second?.id).not.toBe(first.id);
    expect(await storage.getSnapshot(first.id)).toEqual(first);
    expect(await storage.listSnapshots(demo.companyId)).toHaveLength(2);
  });

  it("flags invalid manual rows, retains input, and supports correction, removal, and cancel", async () => {
    const store = getWorkspaceStore();
    await loadLatest(store);
    selectSource(store, "manual");
    updateField(store, "openingCash", "125");
    updateField(store, "reserve", "100");
    updateField(store, "asOfDate", "2025-03-31");
    addRow(store);
    const created = store.getState().openRow;
    if (!created) throw new Error("missing manual row");
    updateRow(store, created, "label", "دفعة اختبار");
    updateRow(store, created, "category", "suppliers");
    updateRow(store, created, "amount", "-2");
    updateRow(store, created, "dueDate", "2025-02-30");
    await saveDraft(store);
    expect(store.getState().openRow).toBe(created);
    expect(store.getState().errors?.rows[created]).toEqual({
      amount: true,
      dueDate: true,
    });
    expect(store.getState().draft?.rows[0].label).toBe("دفعة اختبار");

    updateRow(store, created, "amount", "10.25");
    updateRow(store, created, "dueDate", "2025-04-01");
    updateRow(store, created, "direction", "payment");
    updateRow(store, created, "flexibility", "flexible");
    addRow(store);
    const extra = store.getState().openRow;
    if (!extra) throw new Error("missing extra row");
    removeRow(store, extra);
    await saveDraft(store);
    expect(store.getState().latest?.transactions).toMatchObject([
      {
        id: created,
        amount: 1025,
        dueDate: "2025-04-01",
        expectedDate: "2025-04-01",
        direction: "payment",
        flexibility: "flexible",
        status: "assumed",
      },
    ]);
    const original = store.getState().latest;
    if (!original) throw new Error("missing saved manual snapshot");
    removeRow(store, created);
    cancelDraft(store);
    expect(store.getState().draft).toEqual(fromSnapshot(original));
    expect(
      await createIndexedDbAdapter().listSnapshots(demo.companyId),
    ).toEqual([original]);
    await clearDemo(store);
    expect(store.getState()).toMatchObject({
      latest: null,
      draft: null,
      notice: "cleared",
    });
    expect(
      await createIndexedDbAdapter().listSnapshots(demo.companyId),
    ).toEqual([]);
  });

  it("uses the engine's window placement for rolled, excluded, and ongoing dates", () => {
    const row = fromSnapshot(demo).rows[0];
    expect(rowWindow("2025-06-01", row)).toBe("rolledForward");
    expect(rowWindow("2025-06-20", row)).toBe("onOrBeforeAsOf");
    expect(rowWindow("2025-06-20", { ...row, recurrence: "monthly" })).toBe(
      "ongoing",
    );
    expect(rowWindow("2024-01-31", row)).toBe("outsideWindow");
    expect(rowWindow("2025-02-30", row)).toBeNull();
  });
});
