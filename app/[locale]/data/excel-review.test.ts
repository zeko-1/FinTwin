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
