import { describe, expect, it } from "vitest";
import {
  DEMO_DELAYED_RECEIPT_ID,
  DEMO_DISTRIBUTOR_SNAPSHOT,
  DEMO_GROWTH_OVERRIDES,
} from "@/fixtures/saudi-distributor";
import { ENGINE_VERSION, simulate } from "@/modules/cash-engine";
import { planResultSchema, snapshotSchema } from "@/modules/schemas";

// The documented golden table, expressed exactly in halalas.
const cases = [
  {
    name: "dashboard baseline",
    purchaseMonth: null,
    firstBreachMonth: null,
    minimum: 12_500_000,
    minMonth: 1,
    closing: [
      12_500_000, 14_000_000, 24_500_000, 26_000_000, 27_500_000, 29_000_000,
    ],
  },
  {
    name: "purchase in month 1",
    purchaseMonth: 1,
    firstBreachMonth: 1,
    minimum: 5_800_000,
    minMonth: 2,
    closing: [
      5_900_000, 5_800_000, 14_700_000, 14_600_000, 14_500_000, 14_400_000,
    ],
  },
  {
    name: "purchase in month 2",
    purchaseMonth: 2,
    firstBreachMonth: 2,
    minimum: 5_800_000,
    minMonth: 2,
    closing: [
      10_900_000, 5_800_000, 14_700_000, 14_600_000, 14_500_000, 14_400_000,
    ],
  },
  {
    name: "purchase in month 3",
    purchaseMonth: 3,
    firstBreachMonth: null,
    minimum: 10_800_000,
    minMonth: 2,
    closing: [
      10_900_000, 10_800_000, 14_700_000, 14_600_000, 14_500_000, 14_400_000,
    ],
  },
];

const receivedAfterDelay = [
  1_000_000, 10_000_000, 19_000_000, 10_000_000, 10_000_000, 10_000_000,
];

function growthWithPurchaseIn(month: number) {
  return {
    ...DEMO_GROWTH_OVERRIDES,
    oneTimeCosts: DEMO_GROWTH_OVERRIDES.oneTimeCosts.map((cost) => ({
      ...cost,
      month,
    })),
  };
}

describe("fictional distributor golden projection", () => {
  it.each(cases)("matches all six month-end rows for $name", (expected) => {
    const { purchaseMonth } = expected;
    const projection = simulate(
      DEMO_DISTRIBUTOR_SNAPSHOT,
      purchaseMonth === null ? undefined : growthWithPurchaseIn(purchaseMonth),
    );

    expect(projection.months).toEqual(
      expected.closing.map((closing, index) => ({
        month: index + 1,
        opening: index === 0 ? 20_000_000 : expected.closing[index - 1],
        receipts: receivedAfterDelay[index],
        payments:
          purchaseMonth === null
            ? 8_500_000
            : purchaseMonth === index + 1
              ? 15_100_000
              : 10_100_000,
        closing,
      })),
    );
    expect(projection.firstBreachMonth).toBe(expected.firstBreachMonth);
    expect(projection.minBalance).toBe(expected.minimum);
    expect(projection.minBalanceMonth).toBe(expected.minMonth);
    expect(projection.endingCash).toBe(expected.closing[5]);
    expect(projection.windowFlags).toEqual([]);
    expect(planResultSchema.parse(projection)).toEqual(projection);
    if (expected.firstBreachMonth === null) {
      expect(projection.drivers).toEqual([]);
    } else {
      expect(projection.drivers).toContainEqual(
        expect.objectContaining({
          transactionId: "equipment",
          month: expected.firstBreachMonth,
          amount: 5_000_000,
          direction: "payment",
        }),
      );
      expect(
        projection.drivers.every(
          ({ month }) => month === expected.firstBreachMonth,
        ),
      ).toBe(true);
    }
  });

  it("keeps the invoice total when moving the original expected date to month 3", () => {
    const beforeDelay = snapshotSchema.parse({
      ...DEMO_DISTRIBUTOR_SNAPSHOT,
      transactions: DEMO_DISTRIBUTOR_SNAPSHOT.transactions.map((transaction) =>
        transaction.id === DEMO_DELAYED_RECEIPT_ID
          ? { ...transaction, expectedDate: transaction.dueDate }
          : transaction,
      ),
    });
    const original = simulate(beforeDelay);
    const delayed = simulate(beforeDelay, {
      moveReceipts: [
        {
          transactionId: DEMO_DELAYED_RECEIPT_ID,
          newExpectedDate: "2025-06-20",
        },
      ],
      lockedTransactionIds: [],
    });

    expect(original.months.map(({ receipts }) => receipts)).toEqual(
      Array(6).fill(10_000_000),
    );
    expect(delayed.months.map(({ receipts }) => receipts)).toEqual(
      receivedAfterDelay,
    );
    expect(
      delayed.months.reduce((total, { receipts }) => total + receipts, 0),
    ).toBe(60_000_000);
    expect(delayed).toEqual(simulate(DEMO_DISTRIBUTOR_SNAPSHOT));
  });

  it("closes month 3 at SAR 57,000 if that receipt slips to month 4", () => {
    const projection = simulate(DEMO_DISTRIBUTOR_SNAPSHOT, {
      ...growthWithPurchaseIn(3),
      moveReceipts: [
        {
          transactionId: DEMO_DELAYED_RECEIPT_ID,
          newExpectedDate: "2025-07-20",
        },
      ],
    });
    expect(projection.months[2]).toEqual({
      month: 3,
      opening: 10_800_000,
      receipts: 10_000_000,
      payments: 15_100_000,
      closing: 5_700_000,
    });
    expect(projection.months[3].receipts).toBe(19_000_000);
    expect(projection.firstBreachMonth).toBe(3);
    expect(projection.minBalance).toBe(5_700_000);
    expect(projection.endingCash).toBe(14_400_000);
    expect(ENGINE_VERSION).toMatch(/^\d+\.\d+\.\d+$/u);
  });
});
