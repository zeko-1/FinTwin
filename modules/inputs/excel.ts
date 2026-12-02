import { read, SSF, utils, type CellObject, type WorkSheet } from "xlsx";
import {
  ExcelImportError,
  excelColumns,
  excelHeaderSchema,
  MAX_EXCEL_BYTES,
  MAX_EXCEL_COLUMNS,
  MAX_EXCEL_ROWS,
  type ExcelColumn,
  type ExcelRow,
  type ExcelValues,
} from "./excel-contract";
import { inspectXlsxArchive } from "./xlsx-archive";

const dateFormats = SSF as {
  is_date(format: string): boolean;
  parse_date_code(
    value: number,
    options: { date1904: boolean },
  ): { y: number; m: number; d: number } | null;
};

function populated(cell: CellObject | undefined) {
  return Boolean(
    cell &&
    (cell.f !== undefined ||
      cell.t === "e" ||
      (cell.v !== undefined && cell.v !== "")),
  );
}

function cellText(
  cell: CellObject | undefined,
  column: ExcelColumn,
  date1904: boolean,
) {
  if (!cell) return "";
  // Never use a formula's cached value, even if it looks like a valid amount.
  if (cell.f !== undefined) return `=${cell.f}`;
  if (cell.t === "e") return cell.w ?? `#${cell.v ?? "ERROR"}`;
  if (
    (column === "dueDate" || column === "expectedDate") &&
    typeof cell.v === "number" &&
    Number.isInteger(cell.v) &&
    typeof cell.z === "string" &&
    dateFormats.is_date(cell.z)
  ) {
    const date = dateFormats.parse_date_code(cell.v, { date1904 });
    if (date)
      return `${String(date.y).padStart(4, "0")}-${String(date.m).padStart(2, "0")}-${String(date.d).padStart(2, "0")}`;
  }
  return cell.v === undefined ? "" : String(cell.v);
}

function validateBounds(sheet: WorkSheet) {
  const ref = sheet["!ref"];
  if (ref) {
    const { e } = utils.decode_range(ref);
    if (e.r >= MAX_EXCEL_ROWS || e.c >= MAX_EXCEL_COLUMNS)
      throw new ExcelImportError("limits");
  }
  const rows = new Set<number>();
  for (const key of Object.keys(sheet)) {
    if (!/^[A-Z]+[1-9][0-9]*$/u.test(key) || !populated(sheet[key])) continue;
    const { r, c } = utils.decode_cell(key);
    if (r >= MAX_EXCEL_ROWS || c >= MAX_EXCEL_COLUMNS)
      throw new ExcelImportError("limits");
    if (r > 0) rows.add(r);
  }
  return [...rows].sort((a, b) => a - b);
}

export async function readExcel(
  file: Pick<File, "name" | "size" | "arrayBuffer">,
): Promise<ExcelRow[]> {
  if (!/\.xlsx$/iu.test(file.name)) throw new ExcelImportError("type");
  if (file.size > MAX_EXCEL_BYTES) throw new ExcelImportError("size");
  try {
    const bytes = await file.arrayBuffer();
    if (bytes.byteLength > MAX_EXCEL_BYTES) throw new ExcelImportError("size");
    await inspectXlsxArchive(bytes);
    const book = read(bytes, {
      type: "array",
      cellFormula: true,
      cellNF: true,
      cellHTML: false,
      bookVBA: true,
      sheets: 0,
    });
    if (book.vbaraw) throw new ExcelImportError("macros");
    if (book.SheetNames.length > 1) throw new ExcelImportError("multiple");
    const sheet = book.Sheets[book.SheetNames[0]];
    if (!sheet) throw new ExcelImportError("format");
    const rowIndexes = validateBounds(sheet);
    const header: { index: number; name: string }[] = [];
    for (let c = 0; c < MAX_EXCEL_COLUMNS; c++) {
      const cell: CellObject | undefined =
        sheet[utils.encode_cell({ r: 0, c })];
      if (populated(cell))
        header.push({
          index: c,
          name: cell?.t === "s" && cell.f === undefined ? String(cell.v) : "",
        });
    }
    const result = excelHeaderSchema.safeParse(header.map(({ name }) => name));
    if (!result.success) throw new ExcelImportError("headers");
    const indexes = new Map(header.map(({ name, index }) => [name, index]));
    // Unnamed columns can be empty but cannot conceal input data.
    const spare = Array.from({ length: MAX_EXCEL_COLUMNS }, (_, i) => i).filter(
      (i) => !header.some(({ index }) => index === i),
    );
    if (
      rowIndexes.some((r) =>
        spare.some((c) => populated(sheet[utils.encode_cell({ r, c })])),
      )
    )
      throw new ExcelImportError("headers");
    if (rowIndexes.length === 0) throw new ExcelImportError("empty");
    const date1904 = Boolean(book.Workbook?.WBProps?.date1904);
    return rowIndexes.map((r) => {
      const invalidCells: ExcelColumn[] = [];
      const fields = excelColumns.map((column) => {
        const cell: CellObject | undefined =
          sheet[utils.encode_cell({ r, c: indexes.get(column)! })];
        if (cell?.t === "e" || (cell?.F !== undefined && cell.f === undefined))
          invalidCells.push(column);
        return [column, cellText(cell, column, date1904)] as const;
      });
      return {
        number: r + 1,
        values: Object.fromEntries(fields) as ExcelValues,
        invalidCells,
      };
    });
  } catch (error) {
    if (error instanceof ExcelImportError) throw error;
    throw new ExcelImportError("format");
  }
}
