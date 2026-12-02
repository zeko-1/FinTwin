import { z } from "zod";

export const MAX_EXCEL_BYTES = 2 * 1024 * 1024;
export const MAX_EXCEL_ROWS = 1000; // Includes the header row.
export const MAX_EXCEL_COLUMNS = 20;
export const excelColumns = [
  "label",
  "amount",
  "direction",
  "category",
  "dueDate",
  "expectedDate",
  "recurrence",
  "flexibility",
] as const;
export type ExcelColumn = (typeof excelColumns)[number];
export type ExcelValues = Record<ExcelColumn, string>;
export type ExcelRow = {
  number: number;
  values: ExcelValues;
  invalidCells: ExcelColumn[];
};

export const excelHeaderSchema = z
  .array(z.enum(excelColumns))
  .refine(
    (columns) =>
      columns.length === excelColumns.length &&
      new Set(columns).size === excelColumns.length,
  );

export type ExcelImportErrorCode =
  | "type"
  | "size"
  | "limits"
  | "macros"
  | "format"
  | "headers"
  | "empty"
  | "multiple";

export class ExcelImportError extends Error {
  constructor(readonly code: ExcelImportErrorCode) {
    super(code);
    this.name = "ExcelImportError";
  }
}
