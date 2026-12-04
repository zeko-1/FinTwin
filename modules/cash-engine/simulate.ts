import {
  HORIZON_MONTHS,
  type PlanResult,
  type ScenarioOverrides,
  type Snapshot,
  type Transaction,
} from "@/modules/schemas";
import { canRescheduleReceiptDate, placeInWindow } from "./months";

type Movement = PlanResult["drivers"][number];
type WindowFlag = PlanResult["windowFlags"][number];

function applyReceiptMoves(
  transactions: Transaction[],
  overrides: ScenarioOverrides,
  asOfDate: string,
) {
  const byId = new Map(
    transactions.map((transaction) => [transaction.id, transaction]),
  );
  if (byId.size !== transactions.length)
    throw new RangeError("duplicate_transaction_id");

  const locked = new Set(overrides.lockedTransactionIds);
  const moved = new Set<string>();
  for (const { transactionId, newExpectedDate } of overrides.moveReceipts ??
    []) {
    const transaction = byId.get(transactionId);
    if (
      !transaction ||
      transaction.direction !== "receipt" ||
      transaction.flexibility !== "flexible" ||
      locked.has(transactionId) ||
      moved.has(transactionId)
    ) {
      throw new RangeError("invalid_receipt_move");
    }
    if (
      !canRescheduleReceiptDate(
        asOfDate,
        transaction.expectedDate,
        transaction.recurrence,
      ) ||
      !canRescheduleReceiptDate(
        asOfDate,
        newExpectedDate,
        transaction.recurrence,
      )
    ) {
      throw new RangeError("receipt_move_before_opening_date");
    }
    // Replace one date on the copy. The original schedule is never appended or edited.
    transaction.expectedDate = newExpectedDate;
    moved.add(transactionId);
  }
}

function addOccurrences(
  schedule: Movement[][],
  movement: Omit<Movement, "month">,
  firstMonth: number,
  lastMonth: number,
) {
  for (let month = firstMonth; month <= lastMonth; month++) {
    schedule[month - 1].push({ ...movement, month });
  }
}

function makeSchedule(snapshot: Snapshot, overrides: ScenarioOverrides) {
  // Snapshot and transaction fields are scalars except for this transaction array.
  const copy = {
    ...snapshot,
    transactions: snapshot.transactions.map((transaction) => ({
      ...transaction,
    })),
  };
  applyReceiptMoves(copy.transactions, overrides, copy.asOfDate);

  const schedule = Array.from({ length: HORIZON_MONTHS }, (): Movement[] => []);
  const windowFlags: WindowFlag[] = [];
  for (const transaction of copy.transactions) {
    const {
      id: transactionId,
      label,
      amount,
      direction,
      expectedDate,
      recurrence,
    } = transaction;
    const { firstProjectedMonth, reason } = placeInWindow(
      copy.asOfDate,
      expectedDate,
      recurrence,
    );
    if (reason)
      windowFlags.push({
        transactionId,
        expectedDate,
        reason,
        firstProjectedMonth,
      });
    if (firstProjectedMonth === null) continue;

    addOccurrences(
      schedule,
      { transactionId, label, amount, direction },
      firstProjectedMonth,
      recurrence === "monthly" ? HORIZON_MONTHS : firstProjectedMonth,
    );
  }

  const scheduledIds = new Set(copy.transactions.map(({ id }) => id));
  function addCost(
    cost: { id: string; label: string; amount: number },
    firstMonth: number,
    lastMonth: number,
  ) {
    const { id: transactionId, label, amount } = cost;
    if (scheduledIds.has(transactionId))
      throw new RangeError("duplicate_transaction_id");
    scheduledIds.add(transactionId);
    addOccurrences(
      schedule,
      { transactionId, label, amount, direction: "payment" },
      firstMonth,
      lastMonth,
    );
  }

  for (const cost of overrides.recurringCosts ?? [])
    addCost(cost, cost.startMonth, HORIZON_MONTHS);
  for (const cost of overrides.oneTimeCosts ?? [])
    addCost(cost, cost.month, cost.month);

  return { schedule, windowFlags };
}

function safeHalalas(value: number): number {
  if (!Number.isSafeInteger(value))
    throw new RangeError("halalas_out_of_range");
  return value;
}

export function simulate(
  snapshot: Snapshot,
  overrides: ScenarioOverrides = { lockedTransactionIds: [] },
): PlanResult {
  const { schedule, windowFlags } = makeSchedule(snapshot, overrides);
  let opening = snapshot.openingCash;
  const breaches: { month: number; drivers: Movement[] }[] = [];

  const months = schedule.map((movements, index) => {
    const month = index + 1;
    let receipts = 0;
    let payments = 0;
    for (const movement of movements) {
      if (movement.direction === "receipt")
        receipts = safeHalalas(receipts + movement.amount);
      else payments = safeHalalas(payments + movement.amount);
    }

    const closing = safeHalalas(opening + (receipts - payments));
    if (closing < snapshot.reserve)
      breaches.push({ month, drivers: movements });
    const result = { month, opening, receipts, payments, closing };
    opening = closing;
    return result;
  });

  const minimum = months.reduce((lowest, month) =>
    month.closing < lowest.closing ? month : lowest,
  );
  return {
    months,
    firstBreachMonth: breaches[0]?.month ?? null,
    minBalance: minimum.closing,
    minBalanceMonth: minimum.month,
    endingCash: opening,
    drivers: breaches[0]?.drivers ?? [],
    breaches,
    windowFlags,
  };
}
