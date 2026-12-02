import type {
  NextStep,
  PlanResult,
  ScenarioOverrides,
  Snapshot,
} from "@/modules/schemas";
import { reserveGap, withPurchaseMonth, type GuardResult } from "./guard";
import { nextCalendarMonth, placeInWindow } from "./months";
import { simulate } from "./simulate";

type Receipt = {
  receiptId: string;
  receiptAmountHalalas: number;
  receiptExpectedDate: string;
};

function selectDelayedReceipt(
  snapshot: Snapshot,
  overrides: ScenarioOverrides,
  recommendedMonth: number | undefined,
): Receipt | undefined {
  const movedDates = new Map(
    overrides.moveReceipts?.map(({ transactionId, newExpectedDate }) => [
      transactionId,
      newExpectedDate,
    ]),
  );
  const locked = new Set(overrides.lockedTransactionIds);
  let chosen: Receipt | undefined;
  let affectsClosing = false;

  for (const {
    id,
    direction,
    flexibility,
    amount,
    dueDate,
    expectedDate,
    recurrence,
  } of snapshot.transactions) {
    if (direction !== "receipt" || flexibility !== "flexible" || locked.has(id))
      continue;
    const date = movedDates.get(id) ?? expectedDate;
    if (date <= dueDate || date <= snapshot.asOfDate) continue;
    const projected = placeInWindow(
      snapshot.asOfDate,
      date,
      recurrence,
    ).firstProjectedMonth;
    if (projected === null) continue;

    const directlyAffectsClosing =
      projected === recommendedMonth &&
      placeInWindow(snapshot.asOfDate, nextCalendarMonth(date), recurrence)
        .firstProjectedMonth !== recommendedMonth;
    const takesPriority =
      directlyAffectsClosing !== affectsClosing
        ? directlyAffectsClosing
        : !chosen ||
          amount > chosen.receiptAmountHalalas ||
          (amount === chosen.receiptAmountHalalas &&
            (date < chosen.receiptExpectedDate ||
              (date === chosen.receiptExpectedDate && id < chosen.receiptId)));

    if (takesPriority) {
      chosen = {
        receiptId: id,
        receiptAmountHalalas: amount,
        receiptExpectedDate: date,
      };
      affectsClosing = directlyAffectsClosing;
    }
  }

  return chosen;
}

function testReceiptSlip(
  snapshot: Snapshot,
  overrides: ScenarioOverrides,
  receipt: Receipt,
  purchaseMonth: number,
) {
  const slippedDate = nextCalendarMonth(receipt.receiptExpectedDate);
  const slip = simulate(snapshot, {
    ...withPurchaseMonth(overrides, purchaseMonth),
    moveReceipts: [
      ...(overrides.moveReceipts ?? []).filter(
        ({ transactionId }) => transactionId !== receipt.receiptId,
      ),
      { transactionId: receipt.receiptId, newExpectedDate: slippedDate },
    ],
  });
  const { closing } = slip.months[purchaseMonth - 1];
  return {
    slippedDate,
    sensitivity: {
      month: purchaseMonth,
      closing,
      breaches: closing < snapshot.reserve,
    },
  };
}

export function buildNextStep(
  snapshot: Snapshot,
  overrides: ScenarioOverrides,
  tested: PlanResult,
  guard: GuardResult,
): {
  nextStep: NextStep;
  receipt: Receipt | undefined;
} {
  const { recommended, options, testedPurchaseMonth } = guard;
  const withSearch = testedPurchaseMonth !== null;
  const passingTestedPlan = tested.firstBreachMonth === null;
  const hold = withSearch ? !recommended : !passingTestedPlan;
  const defer =
    recommended &&
    testedPurchaseMonth !== null &&
    recommended.movableMonth > testedPurchaseMonth;
  const action = hold ? "hold" : defer ? "defer" : "proceed";
  const receipt = selectDelayedReceipt(
    snapshot,
    overrides,
    recommended?.movableMonth,
  );
  const slip =
    receipt && recommended
      ? testReceiptSlip(snapshot, overrides, receipt, recommended.movableMonth)
      : undefined;
  const params: Record<string, number | string> = {
    reserveHalalas: snapshot.reserve,
    testedMinHalalas: tested.minBalance,
    ...(receipt ?? {}),
  };
  if (testedPurchaseMonth !== null)
    params.testedPurchaseMonth = testedPurchaseMonth;
  if (recommended) {
    params.purchaseMonth = recommended.movableMonth;
    params.recommendedMinHalalas = recommended.plan.minBalance;
  }
  if (slip) {
    params.slippedDate = slip.slippedDate;
    params.sensitivityMonth = slip.sensitivity.month;
    params.sensitivityClosingHalalas = slip.sensitivity.closing;
  }

  let remainingGap: number | undefined;
  if (hold) {
    const bestMinimum = withSearch
      ? Math.max(...options.map(({ plan }) => plan.minBalance))
      : tested.minBalance;
    remainingGap = reserveGap(snapshot.reserve, bestMinimum);
    params.remainingGapHalalas = remainingGap;
  }

  const reasonKey =
    action === "hold"
      ? withSearch
        ? "decision.hold.permittedReason"
        : "decision.hold.testedReason"
      : action === "defer"
        ? passingTestedPlan
          ? "decision.defer.rangeReason"
          : "decision.defer.reserveReason"
        : recommended
          ? "decision.proceed.permittedReason"
          : "decision.proceed.testedReason";

  return {
    receipt,
    nextStep: {
      action,
      headlineKey:
        action === "proceed" && recommended
          ? "decision.proceed.permittedHeadline"
          : `decision.${action}.headline`,
      reasonKey,
      tradeOffKey: `decision.${action}.tradeOff`,
      nextActionKey: `decision.${action}.nextAction`,
      assumptionToVerifyKey: receipt
        ? "decision.assumption.verifyCollection"
        : "decision.assumption.verifySchedule",
      rerunConditionKey: slip
        ? slip.sensitivity.breaches
          ? "decision.rerun.slipBreaches"
          : "decision.rerun.slipDoesNotBreach"
        : "decision.rerun.scheduleChanged",
      params,
      ...(remainingGap === undefined ? {} : { remainingGap }),
      ...(slip ? { sensitivity: slip.sensitivity } : {}),
    },
  };
}
