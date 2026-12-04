import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEMO_DELAYED_RECEIPT_ID,
  DEMO_DISTRIBUTOR_SNAPSHOT,
  DEMO_GROWTH_OVERRIDES,
} from "@/fixtures/saudi-distributor";
import { createIndexedDbAdapter } from "@/modules/storage";
import { blankDraft, parseDraft, receiptFields, sampleDraft } from "./draft";
import { loadLabSnapshot, runLabPreview } from "./preview";

const snapshot = DEMO_DISTRIBUTOR_SNAPSHOT;

describe("lab input and private previews", () => {
  beforeEach(() => vi.stubGlobal("indexedDB", new IDBFactory()));
  afterEach(() => vi.unstubAllGlobals());

  it("opens empty without seeding a company or a run", async () => {
    const storage = createIndexedDbAdapter();
    expect(await loadLabSnapshot(storage)).toBeNull();
    expect(await storage.exportCompany(snapshot.companyId)).toMatchObject({
      snapshots: [],
      scenarios: [],
      runs: [],
    });
  });

  it("runs the manual comparison in the signed-in scope without touching demo or needing AI notice", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const companyId = "72000000-0000-4000-8000-000000000015";
    expect(await loadLabSnapshot(storage, companyId)).toBeNull();
    const example = {
      ...snapshot,
      companyId,
      id: "72000000-0000-4000-8000-000000000016",
    };
    await storage.saveSnapshot(example);
    const reviewed = await loadLabSnapshot(storage, companyId);
    const { overrides } = parseDraft(sampleDraft(example), example);
    if (!reviewed || !overrides) throw new Error("Expected a manual draft");
    const result = await runLabPreview(storage, reviewed, overrides);
    expect(result.companyId).toBe(companyId);
    expect(result.scenarioId).toMatch(/^[0-9a-f-]{36}$/u);
    expect(result.tested.minBalance).toBe(5_800_000);
    expect(result.recommended?.plan.minBalance).toBe(10_800_000);
    expect(await storage.getScenario(result.scenarioId)).toMatchObject({
      kind: "preview",
    });
    expect(await storage.getRun(result.id)).toEqual(result);
    expect(await storage.listScenarios(companyId)).toEqual([]);
    expect((await storage.exportCompany(snapshot.companyId)).runs).toEqual([]);
  });

  it("builds the fixture from editable values and retains fixed commitments", () => {
    expect(parseDraft(sampleDraft(snapshot), snapshot)).toEqual({
      overrides: DEMO_GROWTH_OVERRIDES,
    });
    expect(parseDraft(blankDraft(), snapshot)).toMatchObject({
      errors: { form: "empty" },
    });
    const draft = sampleDraft(snapshot);
    expect(
      parseDraft({ ...draft, movable: false }, snapshot).overrides,
    ).toMatchObject({
      lockedTransactionIds: expect.arrayContaining([
        "equipment",
        "hire-1",
        "hire-2",
      ]),
    });
  });

  it("blocks invalid amounts, dates, locked receipts, and a reversed search range", () => {
    const draft = sampleDraft(snapshot);
    expect(receiptFields(snapshot, "payroll")).toEqual({
      receiptId: "",
      receiptDate: "",
    });
    expect(
      parseDraft(
        {
          ...draft,
          lockedIds: [DEMO_DELAYED_RECEIPT_ID],
          receiptId: DEMO_DELAYED_RECEIPT_ID,
          receiptDate: "2025-02-30",
          from: 5,
          to: 2,
          hires: [{ ...draft.hires[0], label: " ", amount: "8000.001" }],
        },
        snapshot,
      ),
    ).toMatchObject({
      errors: {
        receipt: "locked",
        date: "date",
        range: "range",
        "hire-1-label": "label",
        "hire-1-amount": "amount",
      },
    });
  });

  it("does not prefill an already booked one-time receipt or let a new date cross the opening balance", () => {
    const invoice = snapshot.transactions[0];
    const booked = {
      ...snapshot,
      transactions: [{ ...invoice, expectedDate: snapshot.asOfDate }],
    };
    expect(receiptFields(booked, invoice.id)).toEqual({
      receiptId: "",
      receiptDate: "",
    });
    expect(
      parseDraft(
        { ...blankDraft(), receiptId: invoice.id, receiptDate: "2025-04-01" },
        booked,
      ),
    ).toEqual({ errors: { receipt: "receiptInOpeningBalance" } });
    expect(
      parseDraft(
        {
          ...blankDraft(),
          receiptId: invoice.id,
          receiptDate: snapshot.asOfDate,
        },
        snapshot,
      ),
    ).toEqual({ errors: { date: "receiptDateAfterOpeningBalance" } });
    expect(
      parseDraft(
        { ...blankDraft(), receiptId: invoice.id, receiptDate: "2025-04-01" },
        snapshot,
      ),
    ).toMatchObject({
      overrides: {
        moveReceipts: [
          { transactionId: invoice.id, newExpectedDate: "2025-04-01" },
        ],
      },
    });
  });

  it("persists and reads the golden result, without mutating the snapshot or exposing a saved decision", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const reviewed = await loadLabSnapshot(storage);
    const { overrides } = parseDraft(sampleDraft(snapshot), snapshot);
    if (!reviewed || !overrides)
      throw new Error("Expected a confirmed fixture");
    const result = await runLabPreview(storage, reviewed, overrides);
    const reopened = createIndexedDbAdapter();
    expect(result.tested.minBalance).toBe(5_800_000);
    expect(result.recommended).toMatchObject({
      movableMonth: 3,
      plan: { minBalance: 10_800_000, breaches: [] },
    });
    expect(result.nextStep).toMatchObject({
      action: "defer",
      sensitivity: { closing: 5_700_000, breaches: true },
    });
    expect(result.options[0]).toMatchObject({
      movableMonth: 2,
      feasible: false,
      failure: { params: { breachMonth: 2, shortfallHalalas: 4_200_000 } },
    });
    expect(
      result.options[0].plan.breaches?.[0].drivers.map(
        ({ transactionId }) => transactionId,
      ),
    ).toEqual(expect.arrayContaining(["equipment", "hire-1", "hire-2"]));
    expect(result.tested.breaches?.map(({ month }) => month)).toEqual([1, 2]);
    expect(
      result.tested.breaches?.[1].drivers.map(
        ({ transactionId }) => transactionId,
      ),
    ).not.toContain("equipment");
    expect(
      result.assumptions.every(({ confirmedByUser }) => confirmedByUser),
    ).toBe(true);
    expect(await reopened.getRun(result.id)).toEqual(result);
    expect(await reopened.getSnapshot(snapshot.id)).toEqual(snapshot);
    expect(await reopened.listScenarios(snapshot.companyId)).toEqual([]);
    expect((await reopened.exportCompany(snapshot.companyId)).runs).toEqual([
      result,
    ]);
  });

  it("moves a receipt only in the test, without duplication or changes to the snapshot", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const fields = receiptFields(snapshot, DEMO_DELAYED_RECEIPT_ID);
    const { overrides } = parseDraft(
      { ...blankDraft(), ...fields, receiptDate: "2025-07-20" },
      snapshot,
    );
    if (!overrides) throw new Error("Expected a valid receipt move");
    const stored = await runLabPreview(storage, snapshot, overrides);
    expect(stored.options).toEqual([]);
    expect(stored.baseline.months.map(({ receipts }) => receipts)).toEqual([
      1_000_000, 10_000_000, 19_000_000, 10_000_000, 10_000_000, 10_000_000,
    ]);
    expect(stored.tested.months.map(({ receipts }) => receipts)).toEqual([
      1_000_000, 10_000_000, 10_000_000, 19_000_000, 10_000_000, 10_000_000,
    ]);
    expect(await storage.getSnapshot(snapshot.id)).toEqual(snapshot);
  });

  it("appends a Hold result and gap when only month 2 is permitted, retaining the old preview", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const sample = sampleDraft(snapshot);
    const golden = parseDraft(sample, snapshot).overrides;
    const month2 = parseDraft({ ...sample, to: 2 }, snapshot).overrides;
    if (!golden || !month2) throw new Error("Expected valid scenarios");
    const before = await runLabPreview(storage, snapshot, golden);
    const after = await runLabPreview(storage, snapshot, month2);
    expect(after.recommended).toBeNull();
    expect(after.nextStep).toMatchObject({
      action: "hold",
      remainingGap: 4_200_000,
    });
    expect(await storage.getRun(before.id)).toEqual(before);
    expect((await storage.exportCompany(snapshot.companyId)).runs).toHaveLength(
      2,
    );
  });
});
