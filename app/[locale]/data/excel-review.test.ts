import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { utils, write } from "xlsx";
import { DEMO_DISTRIBUTOR_SNAPSHOT as demo } from "@/fixtures/saudi-distributor";
import { readExcel } from "@/modules/inputs/excel";
import {
  excelColumns,
  type ExcelRow,
  type ExcelValues,
} from "@/modules/inputs/excel-contract";
import { createIndexedDbAdapter } from "@/modules/storage";
import { reviewExcelRows } from "./excel-review";
import {
  cancelDraft,
  editExcelRow,
  getWorkspaceStore,
  loadLatest,
  previewExcel,
  removeExcelRow,
  saveExcel,
  updateField,
} from "./workspace";

function row(number: number, values: Partial<ExcelValues> = {}): ExcelRow {
  return {
    number,
    invalidCells: [],
    values: {
      label: "دفعة اختبار",
      amount: "10.25",
      category: "sales",
      direction: "receipt",
      dueDate: "2025-04-11",
      expectedDate: "",
      recurrence: "none",
      flexibility: "flexible",
      ...values,
    },
  };
}

describe("Excel preview and snapshot confirmation", () => {
  beforeEach(() => vi.stubGlobal("indexedDB", new IDBFactory()));
  afterEach(() => vi.unstubAllGlobals());

  it("flags invalid and missing cells without losing raw values and uses the engine window rules", () => {
    const results = reviewExcelRows(
      [
        row(2, { label: "", amount: "=5+5", dueDate: "2025-02-30" }),
        row(3, { dueDate: "2025-04-20" }),
        row(4, { dueDate: "2025-01-20" }),
        row(5, { dueDate: "2025-12-01" }),
        row(6, { dueDate: "2025-04-01", recurrence: "monthly" }),
      ],
      "2025-04-11",
      null,
    );
    expect(results[0]).toMatchObject({
      values: { amount: "=5+5", dueDate: "2025-02-30" },
      issues: { label: "missing", amount: "invalid", dueDate: "invalid" },
      transaction: null,
    });
    expect(results.slice(1).map(({ window }) => window)).toEqual([
      "rolledForward",
      "onOrBeforeAsOf",
      "outsideWindow",
      "ongoing",
    ]);
    expect(results[1].transaction?.expectedDate).toBe("2025-04-20");
  });

  it("flags duplicates in the incoming file and against saved data without removing anything", () => {
    const first = demo.transactions[0];
    const match = row(2, {
      label: first.label,
      amount: String(first.amount / 100),
      direction: first.direction,
      dueDate: first.dueDate,
    });
    const results = reviewExcelRows(
      [match, row(3), row(4)],
      demo.asOfDate,
      demo,
    );
    expect(results.map(({ duplicate }) => duplicate)).toEqual([
      true,
      true,
      true,
    ]);
    expect(results.every(({ transaction }) => transaction !== null)).toBe(true);
  });

  it("does not write during preview or after cancel, then appends reviewed rows only after confirm", async () => {
    const storage = createIndexedDbAdapter();
    const store = getWorkspaceStore();
    await storage.saveSnapshot(demo);
    await loadLatest(store);
    previewExcel(store, "fake.xlsx", [row(2), row(3, { amount: "-5" })]);
    expect(await storage.listSnapshots(demo.companyId)).toEqual([demo]);
    await saveExcel(store);
    expect(store.getState().notice).toBe("invalid");
    expect(await storage.listSnapshots(demo.companyId)).toEqual([demo]);
    cancelDraft(store);
    expect(store.getState().excel).toBeNull();
    expect(await storage.listSnapshots(demo.companyId)).toEqual([demo]);

    previewExcel(store, "fake.xlsx", [
      row(2, { label: "=keep as text", amount: "=5+5" }),
      row(3, { amount: "-5" }),
    ]);
    editExcelRow(store, 2, "amount", "13.35");
    removeExcelRow(store, 3);
    await saveExcel(store);
    const [saved, original] = await storage.listSnapshots(demo.companyId);
    expect(original).toEqual(demo);
    expect(saved.parentSnapshotId).toBe(demo.id);
    expect(saved.transactions.slice(0, -1)).toEqual(demo.transactions);
    expect(saved.transactions.at(-1)).toMatchObject({
      label: "=keep as text",
      amount: 1335,
      source: "excel",
      status: "assumed",
    });
    expect(store.getState().excel).toBeNull();
  });

  it("requires opening balance, reserve and balance date on the first import", async () => {
    const storage = createIndexedDbAdapter();
    const store = getWorkspaceStore();
    previewExcel(store, "fake.xlsx", [row(2)]);
    await saveExcel(store);
    expect(store.getState().errors?.fields).toEqual({
      openingCash: true,
      reserve: true,
      asOfDate: true,
    });
    expect(await storage.listSnapshots(demo.companyId)).toEqual([]);
    updateField(store, "openingCash", "1000");
    updateField(store, "reserve", "100");
    updateField(store, "asOfDate", "2025-03-31");
    await saveExcel(store);
    expect(await storage.listSnapshots(demo.companyId)).toHaveLength(1);
  });

  it("refreshes untouched balances and keeps workbook edits when another save changes the preview base", async () => {
    const storage = createIndexedDbAdapter();
    const store = getWorkspaceStore();
    await storage.saveSnapshot(demo);
    await loadLatest(store);
    previewExcel(store, "fake.xlsx", [row(2), row(3)]);
    editExcelRow(store, 2, "amount", "13.35");
    editExcelRow(store, 2, "dueDate", "2025-04-27");
    removeExcelRow(store, 3);
    const updated = {
      ...demo,
      id: "newer-distributor",
      parentSnapshotId: demo.id,
      openingCash: 21_000_150,
      reserve: 11_000_075,
      asOfDate: "2025-04-20",
      createdAt: "2025-04-20T12:00:00Z",
      transactions: [
        ...demo.transactions,
        {
          ...demo.transactions[0],
          id: "concurrent-receipt",
          label: row(2).values.label,
          amount: 1335,
          dueDate: "2025-04-27",
          expectedDate: "2025-04-27",
        },
      ],
    };
    await storage.saveSnapshot(updated);

    await saveExcel(store);
    const { draft, excel, latest } = store.getState();
    expect(await storage.listSnapshots(demo.companyId)).toEqual([
      updated,
      demo,
    ]);
    expect(latest).toEqual(updated);
    expect(draft).toMatchObject({
      openingCash: "210001.5",
      reserve: "110000.75",
      asOfDate: updated.asOfDate,
    });
    expect(excel).toMatchObject({
      fileName: "fake.xlsx",
      rebased: true,
      editedFields: [],
      rows: [{ number: 2, values: { amount: "13.35", dueDate: "2025-04-27" } }],
    });
    expect(reviewExcelRows(excel!.rows, draft!.asOfDate, latest)).toMatchObject(
      [{ duplicate: true, window: "rolledForward" }],
    );

    await saveExcel(store);
    const [saved, unchangedUpdated, unchangedDemo] =
      await storage.listSnapshots(demo.companyId);
    expect([unchangedUpdated, unchangedDemo]).toEqual([updated, demo]);
    expect(saved).toMatchObject({
      parentSnapshotId: updated.id,
      openingCash: updated.openingCash,
      reserve: updated.reserve,
      asOfDate: updated.asOfDate,
    });
    expect(saved.transactions.slice(0, -1)).toEqual(updated.transactions);
    expect(saved.transactions.at(-1)).toMatchObject({
      amount: 1335,
      dueDate: "2025-04-27",
      source: "excel",
    });
  });

  it("preserves intentional balance edits across repeated changes and rebases a reverted edit", async () => {
    const storage = createIndexedDbAdapter();
    const store = getWorkspaceStore();
    await storage.saveSnapshot(demo);
    await loadLatest(store);
    previewExcel(store, "fake.xlsx", [row(2)]);
    updateField(store, "reserve", "150000");
    updateField(store, "openingCash", "1");
    updateField(store, "openingCash", "200000");
    expect(store.getState().excel?.editedFields).toEqual(["reserve"]);
    const first = {
      ...demo,
      id: "newer-one",
      parentSnapshotId: demo.id,
      openingCash: 21_000_000,
      reserve: 15_000_000,
      asOfDate: "2025-04-01",
      createdAt: "2025-04-01T12:00:00Z",
    };
    await storage.saveSnapshot(first);
    await saveExcel(store);
    expect(store.getState().excel?.rebased).toBe(true);
    expect(store.getState().excel?.editedFields).toEqual(["reserve"]);
    expect(await storage.listSnapshots(demo.companyId)).toEqual([first, demo]);

    const second = {
      ...first,
      id: "newer-two",
      parentSnapshotId: first.id,
      openingCash: 22_000_000,
      reserve: 16_000_000,
      asOfDate: "2025-05-01",
      createdAt: "2025-05-01T12:00:00Z",
    };
    await storage.saveSnapshot(second);
    await saveExcel(store);
    expect(await storage.listSnapshots(demo.companyId)).toEqual([
      second,
      first,
      demo,
    ]);
    expect(store.getState().draft).toMatchObject({
      openingCash: "220000",
      reserve: "150000",
      asOfDate: second.asOfDate,
    });
    editExcelRow(store, 2, "label", "Reviewed again");
    expect(store.getState().excel?.rebased).toBe(true);
    expect(store.getState().excel?.editedFields).toEqual(["reserve"]);

    await saveExcel(store);
    const [saved, ...unchanged] = await storage.listSnapshots(demo.companyId);
    expect(unchanged).toEqual([second, first, demo]);
    expect(saved).toMatchObject({
      parentSnapshotId: second.id,
      openingCash: second.openingCash,
      reserve: 15_000_000,
      asOfDate: second.asOfDate,
    });
    expect(saved.transactions.at(-1)?.label).toBe("Reviewed again");
  });

  it("uses a concurrently created first snapshot for untouched blank fields before validation", async () => {
    const storage = createIndexedDbAdapter();
    const store = getWorkspaceStore();
    await loadLatest(store);
    previewExcel(store, "fake.xlsx", [row(2)]);
    await storage.saveSnapshot(demo);

    await saveExcel(store);
    expect(store.getState().excel?.rebased).toBe(true);
    expect(store.getState().errors).toBeNull();
    expect(await storage.listSnapshots(demo.companyId)).toEqual([demo]);

    await saveExcel(store);
    const [latest, original] = await storage.listSnapshots(demo.companyId);
    expect(original).toEqual(demo);
    expect(latest.parentSnapshotId).toBe(demo.id);
  });

  it("reads an actual workbook and makes its confirmed movement available after reopening storage", async () => {
    const workbook = utils.book_new(
      utils.aoa_to_sheet([
        [...excelColumns],
        [
          "دفعة تجريبية من Excel",
          2150.25,
          "receipt",
          "sales",
          "2025-04-08",
          "2025-04-12",
          "none",
          "flexible",
        ],
      ]),
      "Transactions",
    );
    const bytes: ArrayBuffer = write(workbook, {
      type: "array",
      bookType: "xlsx",
      compression: true,
    });
    const file = new File([bytes], "fixture.xlsx");
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(demo);
    const store = getWorkspaceStore();
    await loadLatest(store);
    previewExcel(store, file.name, await readExcel(file));
    expect(await storage.listSnapshots(demo.companyId)).toEqual([demo]);
    await saveExcel(store);
    const reopened = getWorkspaceStore();
    await loadLatest(reopened);
    const saved = reopened.getState().latest;
    expect(saved?.parentSnapshotId).toBe(demo.id);
    expect(saved?.transactions.slice(0, -1)).toEqual(demo.transactions);
    expect(saved?.transactions.at(-1)).toMatchObject({
      amount: 215025,
      source: "excel",
      expectedDate: "2025-04-12",
    });
  });
});
