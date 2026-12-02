import type {
  OptionResult,
  RunResult,
  ScenarioOverrides,
  Snapshot,
} from "@/modules/schemas";
import { simulate } from "./simulate";

export type GuardResult = Pick<RunResult, "options" | "recommended"> & {
  testedPurchaseMonth: number | null;
};

export function withPurchaseMonth(
  overrides: ScenarioOverrides,
  month: number,
): ScenarioOverrides {
  return {
    ...overrides,
    oneTimeCosts: overrides.oneTimeCosts?.map((cost) =>
      cost.id === overrides.movableItemId ? { ...cost, month } : cost,
    ),
  };
}

export function reserveGap(reserve: number, closing: number): number {
  const gap = reserve - closing;
  if (!Number.isSafeInteger(gap)) throw new RangeError("halalas_out_of_range");
  return gap;
}

export function evaluateGuard(
  snapshot: Snapshot,
  overrides: ScenarioOverrides,
): GuardResult {
  const { movableItemId, searchRange } = overrides;
  if (!movableItemId && !searchRange)
    return { options: [], recommended: null, testedPurchaseMonth: null };

  const purchase = overrides.oneTimeCosts?.find(
    ({ id }) => id === movableItemId,
  );
  if (
    !purchase ||
    !searchRange ||
    overrides.lockedTransactionIds.includes(purchase.id)
  ) {
    throw new RangeError("invalid_purchase_search");
  }

  const options: OptionResult[] = [];
  let recommended: RunResult["recommended"] = null;
  for (
    let movableMonth = searchRange.fromMonth;
    movableMonth <= searchRange.toMonth;
    movableMonth++
  ) {
    const plan = simulate(snapshot, withPurchaseMonth(overrides, movableMonth));
    const breachMonth = plan.firstBreachMonth;
    if (breachMonth === null) {
      recommended ??= { movableMonth, plan };
      options.push({ movableMonth, plan, feasible: true });
    } else {
      options.push({
        movableMonth,
        plan,
        feasible: false,
        failure: {
          key: "decision.option.belowReserve",
          params: {
            breachMonth,
            shortfallHalalas: reserveGap(
              snapshot.reserve,
              plan.months[breachMonth - 1].closing,
            ),
          },
        },
      });
    }
  }

  return { options, recommended, testedPurchaseMonth: purchase.month };
}
