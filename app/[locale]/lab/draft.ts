import { DEMO_GROWTH_OVERRIDES } from "@/fixtures/saudi-distributor";
import { halalasToSar, sarToHalalas } from "@/modules/cash-engine/money";
import { canRescheduleReceiptDate } from "@/modules/cash-engine/months";
import {
  HORIZON_MONTHS,
  scenarioOverridesSchema,
  type ScenarioOverrides,
  type Snapshot,
  type Transaction,
} from "@/modules/schemas";
import { dateSchema } from "@/modules/schemas/primitives";

export const MONTHS = Array.from(
  { length: HORIZON_MONTHS },
  (_, index) => index + 1,
);
export type CostDraft = {
  id: string;
  label: string;
  amount: string;
  month: number;
};
export type LabDraft = {
  receiptId: string;
  receiptDate: string;
  hires: CostDraft[];
  purchase: CostDraft | null;
  movable: boolean;
  from: number;
  to: number;
  lockedIds: string[];
};
export type DraftErrors = Partial<
  Record<
    string,
    | "amount"
    | "label"
    | "date"
    | "receiptInOpeningBalance"
    | "receiptDateAfterOpeningBalance"
    | "locked"
    | "range"
    | "empty"
    | "invalid"
  >
>;

export function emptyCostDraft(): CostDraft {
  return { id: crypto.randomUUID(), label: "", amount: "", month: 1 };
}

export function blankDraft(): LabDraft {
  return {
    receiptId: "",
    receiptDate: "",
    hires: [],
    purchase: null,
    movable: false,
    from: 2,
    to: HORIZON_MONTHS,
    lockedIds: [],
  };
}

export function sampleDraft(snapshot: Snapshot): LabDraft {
  const fixture = DEMO_GROWTH_OVERRIDES;
  const [purchase] = fixture.oneTimeCosts;
  return {
    ...blankDraft(),
    from: fixture.searchRange.fromMonth,
    to: fixture.searchRange.toMonth,
    movable: true,
    lockedIds: snapshot.transactions
      .filter(
        (row) =>
          fixture.lockedTransactionIds.includes(row.id) &&
          row.flexibility !== "fixed",
      )
      .map(({ id }) => id),
    hires: fixture.recurringCosts.map(({ startMonth, amount, ...cost }) => ({
      ...cost,
      amount: String(halalasToSar(amount)),
      month: startMonth,
    })),
    purchase: { ...purchase, amount: String(halalasToSar(purchase.amount)) },
  };
}

export function availableReceipt(row: Transaction, asOfDate: string) {
  return (
    row.direction === "receipt" &&
    row.flexibility === "flexible" &&
    canRescheduleReceiptDate(asOfDate, row.expectedDate, row.recurrence)
  );
}

export function receiptFields(snapshot: Snapshot, id: string) {
  const receipt = snapshot.transactions.find(
    (row) => row.id === id && availableReceipt(row, snapshot.asOfDate),
  );
  return {
    receiptId: receipt?.id ?? "",
    receiptDate: receipt?.expectedDate ?? "",
  };
}

export function parseDraft(
  draft: LabDraft,
  snapshot: Snapshot,
):
  | { overrides: ScenarioOverrides; errors?: never }
  | { errors: DraftErrors; overrides?: never } {
  const errors: DraftErrors = {};
  const locked = new Set(
    snapshot.transactions
      .filter(
        (row) =>
          row.flexibility === "fixed" || draft.lockedIds.includes(row.id),
      )
      .map(({ id }) => id),
  );
  const checkCost = (cost: CostDraft) => {
    const label = cost.label.trim();
    if (!label || label.length > 160) errors[`${cost.id}-label`] = "label";
    let amount = 0;
    try {
      amount = sarToHalalas(cost.amount.trim());
      if (amount <= 0) errors[`${cost.id}-amount`] = "amount";
    } catch {
      errors[`${cost.id}-amount`] = "amount";
    }
    return { id: cost.id, label, amount };
  };
  let moveReceipts: ScenarioOverrides["moveReceipts"];
  if (draft.receiptId) {
    const receipt = snapshot.transactions.find(
      ({ id }) => id === draft.receiptId,
    );
    const date = dateSchema.safeParse(draft.receiptDate.trim());
    if (
      !receipt ||
      receipt.direction !== "receipt" ||
      locked.has(draft.receiptId)
    )
      errors.receipt = "locked";
    else if (!availableReceipt(receipt, snapshot.asOfDate))
      errors.receipt = "receiptInOpeningBalance";
    if (!date.success) errors.date = "date";
    else if (receipt && !errors.receipt) {
      if (
        !canRescheduleReceiptDate(
          snapshot.asOfDate,
          date.data,
          receipt.recurrence,
        )
      )
        errors.date = "receiptDateAfterOpeningBalance";
      else if (receipt.expectedDate !== date.data)
        moveReceipts = [
          { transactionId: receipt.id, newExpectedDate: date.data },
        ];
    }
  }
  const recurringCosts = draft.hires.map((hire) => {
    locked.add(hire.id);
    return { ...checkCost(hire), startMonth: hire.month };
  });
  const purchase = draft.purchase && {
    ...checkCost(draft.purchase),
    month: draft.purchase.month,
  };
  if (purchase && !draft.movable) locked.add(purchase.id);
  if (purchase && draft.movable && draft.from > draft.to)
    errors.range = "range";
  if (
    !moveReceipts &&
    !purchase &&
    !recurringCosts.length &&
    !Object.keys(errors).length
  )
    errors.form = "empty";
  if (Object.keys(errors).length) return { errors };

  const candidate = scenarioOverridesSchema.safeParse({
    ...(moveReceipts && { moveReceipts }),
    ...(recurringCosts.length && { recurringCosts }),
    ...(purchase && { oneTimeCosts: [purchase] }),
    ...(purchase &&
      draft.movable && {
        movableItemId: purchase.id,
        searchRange: { fromMonth: draft.from, toMonth: draft.to },
      }),
    lockedTransactionIds: [...locked],
  });
  return candidate.success
    ? { overrides: candidate.data }
    : { errors: { form: "invalid" } };
}
