import { describe, expect, it } from "vitest";
import { simulate } from "@/modules/cash-engine";
import {
  planResultSchema,
  snapshotSchema,
  type Snapshot,
  type Transaction,
} from "@/modules/schemas";

const asOfDate = "2025-12-10";
const timestamp = "2025-12-10T12:00:00Z";

function movement(
  id: string,
  expectedDate: string,
  overrides: Partial<Transaction> = {},
): Transaction {
  return {
    id,
    label: id,
    direction: "receipt",
    category: "test",
    amount: 100,
    dueDate: expectedDate,
    expectedDate,
    recurrence: "none",
    flexibility: "flexible",
    status: "confirmed",
    source: "demo",
    updatedAt: timestamp,
    ...overrides,
  };
}

function snapshot(overrides: Partial<Snapshot> = {}): Snapshot {
  return snapshotSchema.parse({
    id: "fixture-snapshot",
    companyId: "fictional-company",
    asOfDate,
    openingCash: 0,
    reserve: 0,
    horizonMonths: 6,
    transactions: [],
    createdAt: timestamp,
    ...overrides,
  });
}

describe("monthly window placement", () => {
  it("excludes prior and same-day one-offs, rolls forward only the rest of the as-of month, and stops after month 6", () => {
    const result = simulate(
      snapshot({
        transactions: [
          movement("prior", "2025-12-09"),
          movement("same-day", asOfDate),
          movement("roll", "2025-12-20", { dueDate: "2026-03-20" }),
          movement("month-six", "2026-06-30", { amount: 25 }),
          movement("outside", "2026-07-01", { recurrence: "monthly" }),
        ],
      }),
    );

    expect(result.months.map(({ receipts }) => receipts)).toEqual([
      100, 0, 0, 0, 0, 25,
    ]);
    expect(result.windowFlags).toEqual([
      {
        transactionId: "prior",
        expectedDate: "2025-12-09",
        reason: "onOrBeforeAsOf",
        firstProjectedMonth: null,
      },
      {
        transactionId: "same-day",
        expectedDate: asOfDate,
        reason: "onOrBeforeAsOf",
        firstProjectedMonth: null,
      },
      {
        transactionId: "roll",
        expectedDate: "2025-12-20",
        reason: "rolledForward",
        firstProjectedMonth: 1,
      },
      {
        transactionId: "outside",
        expectedDate: "2026-07-01",
        reason: "outsideWindow",
        firstProjectedMonth: null,
      },
    ]);
    expect(planResultSchema.parse(result).windowFlags).toEqual(
      result.windowFlags,
    );
  });

  it.each(["2025-11-20", asOfDate])(
    "excludes the occurrence at %s but retains future monthly occurrences from month 1",
    (start) => {
      const result = simulate(
        snapshot({
          transactions: [movement("ongoing", start, { recurrence: "monthly" })],
        }),
      );
      expect(result.months.map(({ receipts }) => receipts)).toEqual([
        100, 100, 100, 100, 100, 100,
      ]);
      expect(result.windowFlags).toEqual([
        {
          transactionId: "ongoing",
          expectedDate: start,
          reason: "onOrBeforeAsOf",
          firstProjectedMonth: 1,
        },
      ]);
    },
  );

  it("counts one occurrence per month when a schedule rolls forward or starts in the window", () => {
    const result = simulate(
      snapshot({
        transactions: [
          movement("rolling-monthly", "2025-12-20", { recurrence: "monthly" }),
          movement("later-monthly", "2026-03-31", {
            recurrence: "monthly",
            amount: 25,
          }),
        ],
      }),
    );
    expect(result.months.map(({ receipts }) => receipts)).toEqual([
      100, 100, 125, 125, 125, 125,
    ]);
    expect(result.windowFlags).toEqual([
      {
        transactionId: "rolling-monthly",
        expectedDate: "2025-12-20",
        reason: "rolledForward",
        firstProjectedMonth: 1,
      },
    ]);
  });
});

describe("projection and scenario boundaries", () => {
  it("produces the same result for an unchanged scenario", () => {
    const cash = snapshot({
      transactions: [movement("existing", "2026-02-20")],
    });
    expect(simulate(cash, { lockedTransactionIds: ["existing"] })).toEqual(
      simulate(cash),
    );
  });

  it("applies a one-time cost once and a recurring cost each month from its start", () => {
    const result = simulate(snapshot(), {
      lockedTransactionIds: ["hire"],
      recurringCosts: [
        { id: "hire", label: "hire", amount: 37, startMonth: 3 },
      ],
      oneTimeCosts: [
        { id: "equipment", label: "equipment", amount: 51, month: 2 },
      ],
    });
    expect(result.months.map(({ payments }) => payments)).toEqual([
      0, 51, 37, 37, 37, 37,
    ]);
    expect(result.drivers).toEqual([
      {
        transactionId: "equipment",
        label: "equipment",
        month: 2,
        amount: 51,
        direction: "payment",
      },
    ]);
    expect(result.endingCash).toBe(-199);
    expect(result.minBalance).toBe(-199);
  });

  it("passes at the reserve and preserves first-breach drivers alongside every below-reserve month's sources", () => {
    const atReserve = snapshot({ openingCash: 100, reserve: 100 });
    expect(simulate(atReserve)).toMatchObject({
      firstBreachMonth: null,
      minBalance: 100,
      minBalanceMonth: 1,
      drivers: [],
      breaches: [],
    });
    const below = simulate(
      snapshot({
        ...atReserve,
        transactions: [
          movement("first-breach", "2026-02-01", {
            direction: "payment",
            amount: 1,
          }),
          movement("later-breach", "2026-03-01", {
            direction: "payment",
            amount: 5,
          }),
        ],
      }),
    );
    expect(below.months[1].closing).toBe(99);
    expect(below.firstBreachMonth).toBe(2);
    expect(below.drivers.map(({ transactionId }) => transactionId)).toEqual([
      "first-breach",
    ]);
    expect(
      below.breaches?.map(({ month, drivers }) => [
        month,
        drivers.map(({ transactionId }) => transactionId),
      ]),
    ).toEqual([
      [2, ["first-breach"]],
      [3, ["later-breach"]],
      [4, []],
      [5, []],
      [6, []],
    ]);
  });

  it("leaves the snapshot and overrides unchanged when moving a receipt", () => {
    const cash = snapshot({
      transactions: [movement("invoice", "2026-01-20")],
    });
    const overrides = {
      lockedTransactionIds: [],
      moveReceipts: [
        { transactionId: "invoice", newExpectedDate: "2026-03-20" },
      ],
    };
    const before = structuredClone({ cash, overrides });
    Object.freeze(overrides.moveReceipts[0]);
    Object.freeze(overrides.moveReceipts);
    Object.freeze(overrides.lockedTransactionIds);
    Object.freeze(overrides);
    const result = simulate(cash, overrides);
    expect(result.months.map(({ receipts }) => receipts)).toEqual([
      0, 0, 100, 0, 0, 0,
    ]);
    expect({ cash, overrides }).toEqual(before);
  });

  it.each([
    ["2025-12-09", "2026-01-20", 0],
    [asOfDate, "2026-01-20", 0],
    ["2026-01-20", asOfDate, 100],
    ["2026-01-20", "2025-12-09", 100],
  ])(
    "does not move a one-time receipt across the opening balance date (%s to %s)",
    (expectedDate, newExpectedDate, projectedReceipts) => {
      const cash = snapshot({
        openingCash: 1_000,
        transactions: [movement("invoice", expectedDate)],
      });
      expect(simulate(cash).months[0].closing).toBe(1_000 + projectedReceipts);
      expect(() =>
        simulate(cash, {
          lockedTransactionIds: [],
          moveReceipts: [{ transactionId: "invoice", newExpectedDate }],
        }),
      ).toThrow("receipt_move_before_opening_date");
    },
  );

  it("still shifts the projected start of a monthly receipt without adding a historic occurrence", () => {
    const cash = snapshot({
      transactions: [movement("ongoing", asOfDate, { recurrence: "monthly" })],
    });
    const tested = simulate(cash, {
      lockedTransactionIds: [],
      moveReceipts: [
        { transactionId: "ongoing", newExpectedDate: "2026-02-01" },
      ],
    });
    expect(simulate(cash).months.map(({ receipts }) => receipts)).toEqual([
      100, 100, 100, 100, 100, 100,
    ]);
    expect(tested.months.map(({ receipts }) => receipts)).toEqual([
      0, 100, 100, 100, 100, 100,
    ]);
  });

  it("rejects receipt overrides that target a locked or fixed movement", () => {
    const cash = snapshot({
      transactions: [
        movement("locked", "2026-01-20"),
        movement("fixed", "2026-01-20", { flexibility: "fixed" }),
      ],
    });
    for (const transactionId of ["locked", "fixed"]) {
      expect(() =>
        simulate(cash, {
          lockedTransactionIds: ["locked"],
          moveReceipts: [{ transactionId, newExpectedDate: "2026-03-20" }],
        }),
      ).toThrow(RangeError);
    }
    expect(simulate(cash).months[0].receipts).toBe(200);
  });
});
