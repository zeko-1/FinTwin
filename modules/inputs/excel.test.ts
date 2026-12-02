import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { utils, write, type WorkSheet } from "xlsx";
import { readExcel } from "./excel";
import { excelColumns, MAX_EXCEL_BYTES } from "./excel-contract";

const validRow = [
  "دفعة تجريبية",
  2150.25,
  "receipt",
  "sales",
  "2025-04-01",
  "",
  "none",
  "flexible",
];
function fileOf(
  sheet: WorkSheet,
  kind: "xlsx" | "xlsm" = "xlsx",
  extra = false,
) {
  const book = utils.book_new(sheet, "Transactions");
  if (extra)
    utils.book_append_sheet(book, utils.aoa_to_sheet([["extra"]]), "Other");
  const bytes: ArrayBuffer = write(book, {
    type: "array",
    bookType: kind,
    compression: true,
  });
  return new File([bytes], "schedule.xlsx");
}

describe("local XLSX workbook parsing", () => {
  it("parses a valid compressed workbook, keeps row numbers and supports normal Excel dates", async () => {
    const sheet = utils.aoa_to_sheet([[...excelColumns], [], [...validRow]]);
    sheet.E3 = { t: "n", v: 45748, z: "yyyy-mm-dd" };
    const [row] = await readExcel(fileOf(sheet));
    expect(row).toEqual({
      number: 3,
      invalidCells: [],
      values: {
        label: "دفعة تجريبية",
        amount: "2150.25",
        direction: "receipt",
        category: "sales",
        dueDate: "2025-04-01",
        expectedDate: "",
        recurrence: "none",
        flexibility: "flexible",
      },
    });
  });

  it("reads formula syntax and prefixed cells as literal text and does not request links", async () => {
    const sheet = utils.aoa_to_sheet([
      [...excelColumns],
      validRow,
      validRow,
      validRow,
    ]);
    sheet.A2 = {
      t: "n",
      v: 12345,
      f: "1+1",
      l: { Target: "https://example.invalid" },
    };
    sheet.B2 = { t: "n", v: 999, f: "1+1" };
    sheet.D2 = { t: "s", v: "+suppliers" };
    sheet.A3 = { t: "s", v: "-credit note" };
    sheet.A4 = { t: "s", v: "@batch" };
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    try {
      const rows = await readExcel(fileOf(sheet));
      expect(rows[0].values).toMatchObject({
        label: "=1+1",
        amount: "=1+1",
        category: "+suppliers",
      });
      expect(rows[1].values.label).toBe("-credit note");
      expect(rows[2].values.label).toBe("@batch");
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it("rejects old and macro-enabled workbook types even when renamed", async () => {
    for (const name of ["schedule.xlsm", "schedule.xls", "schedule.xlsx.exe"])
      await expect(
        readExcel(new File(["invalid"], name)),
      ).rejects.toMatchObject({ code: "type" });
    const book = fileOf(
      utils.aoa_to_sheet([[...excelColumns], validRow]),
      "xlsm",
    );
    await expect(readExcel(book)).rejects.toMatchObject({ code: "macros" });
    await expect(
      readExcel(new File(["not a workbook"], "schedule.xlsx")),
    ).rejects.toMatchObject({ code: "format" });
  });

  it("enforces byte, worksheet row and column limits including sparse cells", async () => {
    const file = {
      name: "schedule.xlsx",
      size: MAX_EXCEL_BYTES + 1,
      arrayBuffer: vi.fn(),
    };
    await expect(readExcel(file)).rejects.toMatchObject({ code: "size" });
    expect(file.arrayBuffer).not.toHaveBeenCalled();
    const sheet = utils.aoa_to_sheet([[...excelColumns], validRow]);
    sheet.A1001 = { t: "s", v: "outside" };
    sheet["!ref"] = "A1:H1001";
    await expect(readExcel(fileOf(sheet))).rejects.toMatchObject({
      code: "limits",
    });
    delete sheet.A1001;
    sheet.U2 = { t: "s", v: "outside" };
    sheet["!ref"] = "A1:U2";
    await expect(readExcel(fileOf(sheet))).rejects.toMatchObject({
      code: "limits",
    });
  });

  it("rejects missing headers and workbooks with an unreviewed second sheet", async () => {
    await expect(
      readExcel(fileOf(utils.aoa_to_sheet([["label"], validRow]))),
    ).rejects.toMatchObject({ code: "headers" });
    await expect(
      readExcel(
        fileOf(utils.aoa_to_sheet([[...excelColumns], validRow]), "xlsx", true),
      ),
    ).rejects.toMatchObject({ code: "multiple" });
  });

  it("accepts the downloadable workbook headers as published and waits for real rows", async () => {
    const buffer = readFileSync("public/fintwin-excel-template.xlsx");
    await expect(
      readExcel(
        new File([new Uint8Array(buffer)], "fintwin-excel-template.xlsx"),
      ),
    ).rejects.toMatchObject({ code: "empty" });
  });
});
