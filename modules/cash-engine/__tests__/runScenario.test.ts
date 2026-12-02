import { describe, expect, it } from "vitest";
import {
  DEMO_DELAYED_RECEIPT_ID,
  DEMO_DISTRIBUTOR_SNAPSHOT,
  DEMO_GROWTH_OVERRIDES,
} from "@/fixtures/saudi-distributor";
import { ENGINE_VERSION, runScenario, simulate } from "@/modules/cash-engine";
import { nextCalendarMonth } from "@/modules/cash-engine/months";
import {
  runResultSchema,
  snapshotSchema,
  type ScenarioOverrides,
} from "@/modules/schemas";

const snapshot = DEMO_DISTRIBUTOR_SNAPSHOT;
const growth = DEMO_GROWTH_OVERRIDES;
const context = {
  id: "golden-run",
  ranAt: "2025-03-31T14:00:00Z",
  confirmedByUser: true,
};

function run(
  overrides: ScenarioOverrides = growth,
  inputs = snapshot,
  runContext = context,
) {
  return runScenario(
    inputs,
    {
      id: "golden-scenario",
      companyId: snapshot.companyId,
      snapshotId: snapshot.id,
      name: "معدات",
      createdAt: snapshot.createdAt,
      overrides,
    },
    runContext,
  );
}

describe("run assembly and the golden decision", () => {
  it("defers to month 3, keeps the baseline, and records the original receipt assumption and month-4 slip", () => {
    const result = run();
    expect(result).toMatchObject({
      id: context.id,
      scenarioId: "golden-scenario",
      snapshotId: snapshot.id,
      ranAt: context.ranAt,
      engineVersion: ENGINE_VERSION,
    });
    expect(result.baseline).toEqual(simulate(snapshot));
    expect(result.tested.minBalance).toBe(5_800_000);
    expect(result.recommended).toMatchObject({
      movableMonth: 3,
      plan: { minBalance: 10_800_000 },
    });
    expect(
      result.options.map(({ movableMonth, feasible }) => [
        movableMonth,
        feasible,
      ]),
    ).toEqual([
      [2, false],
      [3, true],
      [4, true],
      [5, true],
      [6, true],
    ]);
    expect(result.options[0].failure).toEqual({
      key: "decision.option.belowReserve",
      params: { breachMonth: 2, shortfallHalalas: 4_200_000 },
    });
    expect(result.options[0].plan.drivers).toContainEqual(
      expect.objectContaining({ transactionId: "equipment", month: 2 }),
    );
    expect(result.nextStep).toMatchObject({
      action: "defer",
      headlineKey: "decision.defer.headline",
      assumptionToVerifyKey: "decision.assumption.verifyCollection",
      rerunConditionKey: "decision.rerun.slipBreaches",
      sensitivity: { month: 3, closing: 5_700_000, breaches: true },
      params: {
        purchaseMonth: 3,
        receiptId: DEMO_DELAYED_RECEIPT_ID,
        receiptAmountHalalas: 9_000_000,
        receiptExpectedDate: "2025-06-20",
        slippedDate: "2025-07-20",
      },
    });
    expect(result.assumptions).toContainEqual({
      key: "decision.assumption.collection",
      params: {
        receiptId: DEMO_DELAYED_RECEIPT_ID,
        receiptAmountHalalas: 9_000_000,
        receiptExpectedDate: "2025-06-20",
      },
      confirmedByUser: true,
    });
    expect(result.explanationFacts).toMatchObject({
      reserveHalalas: 10_000_000,
      testedMinHalalas: 5_800_000,
      recommendedMinHalalas: 10_800_000,
      sensitivityClosingHalalas: 5_700_000,
      sensitivityBreaches: 1,
      "option2.breachMonth": 2,
      "option2.shortfallHalalas": 4_200_000,
    });
    expect(runResultSchema.parse(JSON.parse(JSON.stringify(result)))).toEqual(
      result,
    );
    expect(run()).toEqual(result);
  });

  it("does not invent confirmation and allows a rerun on a newer snapshot of the same company", () => {
    const newer = snapshotSchema.parse({
      ...snapshot,
      id: "newer-snapshot",
      parentSnapshotId: snapshot.id,
    });
    const result = run(growth, newer, { ...context, confirmedByUser: false });
    expect(result.snapshotId).toBe(newer.id);
    expect(result.assumptions.length).toBeGreaterThan(0);
    expect(
      result.assumptions.every(({ confirmedByUser }) => !confirmedByUser),
    ).toBe(true);
  });
});

describe("permitted purchase months", () => {
  it("returns Hold and the permitted gap even if the tested plan passes outside the range", () => {
    const result = run({
      ...growth,
      oneTimeCosts: growth.oneTimeCosts.map((cost) => ({ ...cost, month: 3 })),
      searchRange: { fromMonth: 1, toMonth: 2 },
    });
    expect(result.tested.firstBreachMonth).toBeNull();
    expect(
      result.options.map(({ movableMonth, feasible }) => [
        movableMonth,
        feasible,
      ]),
    ).toEqual([
      [1, false],
      [2, false],
    ]);
    expect(result.recommended).toBeNull();
    expect(result.nextStep).toMatchObject({
      action: "hold",
      reasonKey: "decision.hold.permittedReason",
      remainingGap: 4_200_000,
    });
    expect(result.nextStep.sensitivity).toBeUndefined();
    expect(result.nextStep.params).not.toHaveProperty("purchaseMonth");
  });

  it("still holds when the tested plan also fails and reports the best permitted minimum's gap", () => {
    const result = run(
      { ...growth, searchRange: { fromMonth: 1, toMonth: 3 } },
      snapshotSchema.parse({ ...snapshot, reserve: 12_000_000 }),
    );
    expect(result.tested.firstBreachMonth).toBe(1);
    expect(result.options.map(({ plan }) => plan.minBalance)).toEqual([
      5_800_000, 5_800_000, 10_800_000,
    ]);
    expect(result.recommended).toBeNull();
    expect(result.nextStep).toMatchObject({
      action: "hold",
      remainingGap: 1_200_000,
    });
  });

  it("uses the earliest passing permitted alternative when the tested date also passes", () => {
    const purchaseIn = (month: number) =>
      growth.oneTimeCosts.map((cost) => ({ ...cost, month }));
    const advance = run({ ...growth, oneTimeCosts: purchaseIn(4) });
    expect(advance.tested.firstBreachMonth).toBeNull();
    expect(advance.nextStep).toMatchObject({
      action: "proceed",
      params: { purchaseMonth: 3 },
    });

    const defer = run({
      ...growth,
      oneTimeCosts: purchaseIn(3),
      searchRange: { fromMonth: 4, toMonth: 6 },
    });
    expect(defer.tested.firstBreachMonth).toBeNull();
    expect(defer.nextStep).toMatchObject({
      action: "defer",
      reasonKey: "decision.defer.rangeReason",
      params: { purchaseMonth: 4 },
    });
  });

  it("passes at exactly the reserve and chooses the earliest option", () => {
    const result = run(
      growth,
      snapshotSchema.parse({ ...snapshot, reserve: 10_800_000 }),
    );
    expect(result.recommended).toMatchObject({
      movableMonth: 3,
      plan: { minBalance: 10_800_000, firstBreachMonth: null },
    });
  });

  it("moves only the named purchase and keeps hiring and total spending constant across all options", () => {
    const fixedCost = {
      id: "locked-cost",
      label: "Locked",
      month: 4,
      amount: 300_000,
    };
    const overrides = {
      ...growth,
      oneTimeCosts: [...growth.oneTimeCosts, fixedCost],
      lockedTransactionIds: [...growth.lockedTransactionIds, fixedCost.id],
    };
    const original = structuredClone(overrides);
    const result = run(overrides);
    for (const { movableMonth, plan } of result.options) {
      const payments = plan.months.map(({ payments }) => payments);
      expect(payments).toEqual(
        [
          10_100_000, 10_100_000, 10_100_000, 10_400_000, 10_100_000,
          10_100_000,
        ].map(
          (payment, index) =>
            payment + (movableMonth === index + 1 ? 5_000_000 : 0),
        ),
      );
      expect(payments.reduce((total, payment) => total + payment, 0)).toBe(
        65_900_000,
      );
    }
    expect(overrides).toEqual(original);
    expect(() => run({ ...overrides, movableItemId: fixedCost.id })).toThrow(
      "invalid_purchase_search",
    );
    expect(() => run({ ...overrides, movableItemId: "hire-1" })).toThrow(
      "invalid_purchase_search",
    );
  });

  it("uses the as-tested plan when no search was requested", () => {
    const overrides = { lockedTransactionIds: [] };
    expect(run(overrides)).toMatchObject({
      recommended: null,
      options: [],
      nextStep: { action: "proceed" },
    });
    const tighterReserve = snapshotSchema.parse({
      ...snapshot,
      reserve: 14_000_000,
    });
    expect(run(overrides, tighterReserve)).toMatchObject({
      recommended: null,
      options: [],
      nextStep: { action: "hold", remainingGap: 1_500_000 },
    });
  });
});

describe("receipt sensitivity selection", () => {
  it("uses the largest eligible receipt affecting the recommended month's close, ignoring locked and later receipts", () => {
    const original = snapshot.transactions.find(
      ({ id }) => id === DEMO_DELAYED_RECEIPT_ID,
    );
    if (!original) throw new Error("missing golden receipt");
    const inputs = snapshotSchema.parse({
      ...snapshot,
      transactions: [
        ...snapshot.transactions,
        { ...original, id: "large-receipt", amount: 11_000_000 },
        { ...original, id: "locked-receipt", amount: 13_000_000 },
        {
          ...original,
          id: "later-receipt",
          amount: 14_000_000,
          expectedDate: "2025-07-20",
        },
      ],
    });
    const result = run(
      {
        ...growth,
        lockedTransactionIds: [
          ...growth.lockedTransactionIds,
          "locked-receipt",
        ],
      },
      inputs,
    );
    expect(result.recommended?.movableMonth).toBe(3);
    expect(result.nextStep.params.receiptId).toBe("large-receipt");
    expect(result.nextStep.sensitivity).toEqual({
      month: 3,
      closing: 27_700_000,
      breaches: false,
    });
    expect(result.nextStep.rerunConditionKey).toBe(
      "decision.rerun.slipDoesNotBreach",
    );
  });

  it.each([
    ["2025-01-31", "2025-02-28"],
    ["2028-01-31", "2028-02-29"],
    ["2025-12-31", "2026-01-31"],
  ])("slips %s to %s by a calendar month", (date, expected) => {
    expect(nextCalendarMonth(date)).toBe(expected);
  });
});
