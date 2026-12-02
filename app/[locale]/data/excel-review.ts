import { placeInWindow } from "@/modules/cash-engine/months";
import { sarToHalalas } from "@/modules/cash-engine/money";
import {
  excelColumns,
  type ExcelColumn,
  type ExcelRow,
} from "@/modules/inputs/excel-contract";
import {
  transactionSchema,
  type Snapshot,
  type Transaction,
} from "@/modules/schemas";
import { dateSchema } from "@/modules/schemas/primitives";

function parseRow(row: ExcelRow) {
  const issues: Partial<Record<ExcelColumn, "missing" | "invalid">> = {};
  for (const column of excelColumns) {
    if (row.invalidCells.includes(column)) issues[column] = "invalid";
    else if (column !== "expectedDate" && row.values[column].trim() === "")
      issues[column] = "missing";
  }
  let amount: number;
  try {
    amount = sarToHalalas(row.values.amount);
  } catch {
    amount = Number.NaN;
  }
  const result = transactionSchema.safeParse({
    ...row.values,
    amount,
    expectedDate:
      row.values.expectedDate === "" ? undefined : row.values.expectedDate,
    id: `excel-preview:${row.number}`,
    status: "assumed",
    updatedAt: "2000-01-01T00:00:00Z",
    source: "excel",
  });
  if (!result.success) {
    for (const { path } of result.error.issues) {
      const column = excelColumns.find((name) => name === path[0]);
      if (column) issues[column] ??= "invalid";
    }
  }
  return {
    issues,
    transaction:
      result.success && Object.keys(issues).length === 0 ? result.data : null,
  };
}

function movementKey(item: Transaction) {
  // Identical obligations can be legitimate. Show a warning; never deduplicate silently.
  return JSON.stringify([
    item.direction,
    item.amount,
    item.dueDate,
    item.label.trim().normalize("NFC").toLowerCase(),
  ]);
}

export function reviewExcelRows(
  rows: ExcelRow[],
  asOfDate: string,
  current: Snapshot | null,
) {
  const rowResults = rows.map((row) => ({ ...row, ...parseRow(row) }));
  const dateValid = dateSchema.safeParse(asOfDate).success;
  const seen = new Map<string, number>();
  const currentKeys = new Set(current?.transactions.map(movementKey));
  for (const { transaction } of rowResults) {
    if (!transaction) continue;
    const key = movementKey(transaction);
    seen.set(key, (seen.get(key) ?? 0) + 1);
  }
  return rowResults.map((row) => {
    const item = row.transaction;
    const key = item && movementKey(item);
    const placement =
      item && dateValid
        ? placeInWindow(asOfDate, item.expectedDate, item.recurrence)
        : null;
    return {
      ...row,
      duplicate:
        key !== null && (currentKeys.has(key) || (seen.get(key) ?? 0) > 1),
      window:
        placement?.reason === "onOrBeforeAsOf" &&
        placement.firstProjectedMonth === 1
          ? ("ongoing" as const)
          : (placement?.reason ?? null),
    };
  });
}

export type ReviewedExcelRow = ReturnType<typeof reviewExcelRows>[number];
