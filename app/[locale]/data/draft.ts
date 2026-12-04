import {
  formatSar,
  halalasToSar,
  sarToHalalas,
} from "@/modules/cash-engine/money";
import { placeInWindow } from "@/modules/cash-engine/months";
import {
  HORIZON_MONTHS,
  snapshotSchema,
  type Snapshot,
  type Transaction,
} from "@/modules/schemas";
import { dateSchema } from "@/modules/schemas/primitives";
import type { AppLocale } from "@/app/locales";

export type DraftRow = Omit<Transaction, "amount"> & {
  amount: string;
  edited: boolean;
};
export type Draft = {
  openingCash: string;
  reserve: string;
  asOfDate: string;
  rows: DraftRow[];
};
export type DraftField = Exclude<keyof Draft, "rows">;
export type RowField = Exclude<
  keyof DraftRow,
  "id" | "source" | "updatedAt" | "edited"
>;
export type DraftErrors = {
  fields: Record<string, true>;
  rows: Record<string, Record<string, true>>;
};

export const emptyDraft = (): Draft => ({
  openingCash: "",
  reserve: "",
  asOfDate: "",
  rows: [],
});

export function balanceFields(snapshot: Snapshot): Pick<Draft, DraftField> {
  return {
    openingCash: String(halalasToSar(snapshot.openingCash)),
    reserve: String(halalasToSar(snapshot.reserve)),
    asOfDate: snapshot.asOfDate,
  };
}

export function fromSnapshot(snapshot: Snapshot): Draft {
  return {
    ...balanceFields(snapshot),
    rows: snapshot.transactions.map((row) => ({
      ...row,
      amount: String(halalasToSar(row.amount)),
      edited: false,
    })),
  };
}

export function blankRow(id: string, updatedAt: string): DraftRow {
  return {
    id,
    updatedAt,
    source: "manual",
    edited: true,
    label: "",
    category: "",
    amount: "",
    dueDate: "",
    expectedDate: "",
    direction: "receipt",
    recurrence: "none",
    flexibility: "fixed",
    status: "assumed",
  };
}

function parseSar(text: string): number {
  try {
    return sarToHalalas(text);
  } catch {
    return Number.NaN;
  }
}

export function buildSnapshot(
  draft: Draft,
  metadata: Pick<
    Snapshot,
    "id" | "companyId" | "createdAt" | "parentSnapshotId"
  >,
) {
  const result = snapshotSchema.safeParse({
    ...metadata,
    horizonMonths: HORIZON_MONTHS,
    openingCash: parseSar(draft.openingCash),
    reserve: parseSar(draft.reserve),
    asOfDate: draft.asOfDate,
    transactions: draft.rows.map(
      ({ amount, expectedDate, edited, ...row }) => ({
        ...row,
        amount: parseSar(amount),
        expectedDate: expectedDate || undefined,
        source: edited ? "manual" : row.source,
        updatedAt: edited ? metadata.createdAt : row.updatedAt,
      }),
    ),
  });
  if (result.success) return { success: true as const, snapshot: result.data };

  const errors: DraftErrors = { fields: {}, rows: {} };
  for (const { path } of result.error.issues) {
    const [field, rowIndex, rowField] = path;
    if (
      field === "transactions" &&
      typeof rowIndex === "number" &&
      typeof rowField === "string"
    ) {
      (errors.rows[draft.rows[rowIndex].id] ??= {})[rowField] = true;
    } else if (typeof field === "string") {
      errors.fields[field] = true;
    }
  }
  return { success: false as const, errors };
}

export function rowWindow(asOfDate: string, row: DraftRow) {
  const expected = row.expectedDate || row.dueDate;
  if (
    !dateSchema.safeParse(asOfDate).success ||
    !dateSchema.safeParse(expected).success
  )
    return null;
  const flag = placeInWindow(asOfDate, expected, row.recurrence);
  if (flag.reason === "onOrBeforeAsOf" && flag.firstProjectedMonth === 1)
    return "ongoing";
  return flag.reason ?? null;
}

export function rowAmount(value: string, locale: AppLocale): string {
  const halalas = parseSar(value);
  return halalas > 0 ? formatSar(halalas, locale) : value;
}
