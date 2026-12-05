import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { ReactElement } from "react";
import { IDBFactory } from "fake-indexeddb";
import { jsPDF } from "jspdf";
import { createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEMO_DELAYED_RECEIPT_ID,
  DEMO_DISTRIBUTOR_SNAPSHOT,
  DEMO_GROWTH_OVERRIDES,
} from "@/fixtures/saudi-distributor";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { formatSar } from "@/modules/cash-engine/money";
import { pdfText, reportFontFiles } from "@/modules/reports/pdf-text";
import { makeReportDocument } from "@/modules/reports/report-document";
import { reportFilename, reportMetrics } from "@/modules/reports/report-model";
import { PrintReport } from "@/modules/reports/print-report";
import {
  nextStepContent,
  type TranslateReport,
} from "@/modules/reports/result-content";
import { MAX_INPUT_HALALAS, snapshotSchema } from "@/modules/schemas";
import { createIndexedDbAdapter } from "@/modules/storage";
import { runLabPreview, saveLabDecision } from "../lab/preview";
import { rerunSavedDecision } from "../lab/rerun";
import { loadReportSource } from "../_lib/report-source";

const snapshot = DEMO_DISTRIBUTOR_SNAPSHOT;
// The runtime already ships React DOM. The test only needs this one server-rendering signature.
const { renderToStaticMarkup } = createRequire(import.meta.url)(
  "react-dom/server",
) as {
  renderToStaticMarkup(element: ReactElement): string;
};
function translate(locale: "ar" | "en"): TranslateReport {
  const t = createTranslator({
    locale,
    messages: locale === "ar" ? ar : en,
    onError(error) {
      throw error;
    },
  });
  // Run messages use stored keys. Throw on unknown keys in this fixture rather than rendering a fallback.
  return (key, values) => t(key as Parameters<typeof t>[0], values);
}
const fonts = {
  arabic: readFileSync(`public/fonts/${reportFontFiles.arabic}`, "latin1"),
  latin: readFileSync(`public/fonts/${reportFontFiles.latin}`, "latin1"),
};

describe("report uses the exact stored run", () => {
  beforeEach(() => vi.stubGlobal("indexedDB", new IDBFactory()));
  afterEach(() => vi.unstubAllGlobals());

  it("keeps dates left-to-right inside the PDF’s right-to-left sentences", () => {
    const doc = new jsPDF();
    doc.addFileToVFS(reportFontFiles.arabic, fonts.arabic);
    doc.addFont(reportFontFiles.arabic, "ReportArabic", "normal");
    const draw = vi.spyOn(doc, "text");
    pdfText(doc, true)(
      "إذا تأخر التحصيل إلى \u20662025-07-20\u2069، أعد المحاكاة.",
      100,
      20,
    );
    expect(draw).toHaveBeenCalledWith(
      expect.stringContaining("2025-07-20"),
      100,
      20,
      expect.objectContaining({ isInputVisual: true, isOutputRtl: false }),
    );
    expect(draw.mock.calls[0][0]).not.toMatch(/\p{Bidi_Control}/u);
  });

  it("preserves the screen’s minimum, breach, ending cash and recommended action in both locales", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const run = await runLabPreview(storage, snapshot, DEMO_GROWTH_OVERRIDES);
    const source = await loadReportSource(storage, run.id, "Preview");
    expect(source.decisionName).toBe(
      DEMO_GROWTH_OVERRIDES.oneTimeCosts[0].label,
    );
    for (const locale of ["ar", "en"] as const) {
      const t = translate(locale);
      const money = (value: number) => formatSar(value, locale);
      const screen = reportMetrics(run, money, t);
      const document = reportMetrics(source.run, money, t);
      expect(document).toEqual(screen);
      expect(document.tested).toMatchObject({
        minBalance: money(5_800_000),
        firstBreach: t("report.breachMonth", { month: 1 }),
        endingCash: money(14_400_000),
      });
      expect(document.recommended).toMatchObject({
        minBalance: money(10_800_000),
        firstBreach: t("report.none"),
        endingCash: money(14_400_000),
      });
      expect(nextStepContent(source.run, money, t)).toEqual(
        nextStepContent(run, money, t),
      );
      expect(nextStepContent(source.run, money, t).headline).toBe(
        t("decision.defer.headline", { purchaseMonth: 3 }),
      );
      expect(document.result.action).toBe("defer");
      expect(reportFilename(locale, run)).toBe(
        `fintwin-${locale}-${run.id}.pdf`,
      );
    }
  });

  it("renders a one-page PDF with embedded fonts in Arabic and English", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const run = await runLabPreview(storage, snapshot, DEMO_GROWTH_OVERRIDES);
    const source = await loadReportSource(storage, run.id, "Preview");
    for (const locale of ["ar", "en"] as const) {
      const t = translate(locale);
      const money = (value: number) => formatSar(value, locale);
      const doc = makeReportDocument(
        { source, locale, money, translate: t },
        fonts,
      );
      const pdf = doc.output();
      expect(pdf).toMatch(/^%PDF-/u);
      expect(pdf).toMatch(/\/Count 1\b/u);
      expect(pdf.match(/\/FontFile2\b/gu)).toHaveLength(2);
      expect(pdf).toContain(`/Lang (${locale})`);
      expect(pdf.includes("/FontName /ReportLatin")).toBe(true);
      expect(pdf.includes("/FontName /ReportArabic")).toBe(true);
    }
  });

  it.each(["ar", "en"] as const)(
    "draws all digits and currency for large stored ending balances (%s)",
    async (locale) => {
      const storage = createIndexedDbAdapter();
      const large = snapshotSchema.parse({
        ...snapshot,
        openingCash: snapshot.reserve,
        transactions: [1, 2].map((number) => ({
          ...snapshot.transactions[0],
          id: `large-recurring-receipt-${number}`,
          amount: MAX_INPUT_HALALAS,
          recurrence: "monthly",
          dueDate: "2025-05-25",
          expectedDate: "2025-05-25",
        })),
      });
      await storage.saveSnapshot(large);
      const run = await runLabPreview(storage, large, {
        ...DEMO_GROWTH_OVERRIDES,
        recurringCosts: [],
        oneTimeCosts: [
          { ...DEMO_GROWTH_OVERRIDES.oneTimeCosts[0], amount: 5_000_001 },
        ],
      });
      expect(run.recommended?.movableMonth).toBe(2);
      expect(run.tested.endingCash).toBe(1_000_004_999_999);
      const source = await loadReportSource(storage, run.id, "Preview");
      const money = (amount: number) => formatSar(amount, locale);
      const exact = money(run.tested.endingCash).replace(
        /\p{Bidi_Control}/gu,
        "",
      );
      const drawn: string[] = [];
      const capture = [
        "preProcessText",
        ({ text }: { text: string[] }) => drawn.push(...text),
      ] as const;
      const events = jsPDF.API.events;
      events.push(capture);
      try {
        const t = translate(locale);
        const doc = makeReportDocument(
          { source, locale, money, translate: t },
          fonts,
        );
        expect(doc.getNumberOfPages()).toBe(1);
        expect(drawn.filter((value) => value === exact)).toHaveLength(2);

        // Even the largest supported signed result fits the two-column metric cell.
        const width = ((doc.internal.pageSize.getWidth() - 80) / 2) * 0.41;
        const largest = money(-Number.MAX_SAFE_INTEGER).replace(
          /\p{Bidi_Control}/gu,
          "",
        );
        pdfText(doc, locale === "ar")(largest, 0, 0, {
          width,
          fitSingleLine: true,
        });
        expect(drawn.at(-1)).toBe(largest);
        expect(doc.getTextWidth(largest)).toBeLessThanOrEqual(width);
        expect(doc.getFontSize()).toBeGreaterThanOrEqual(8);
      } finally {
        events.splice(events.indexOf(capture), 1);
      }
    },
  );

  it("renders localized print markup for the same stored result", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const run = await runLabPreview(storage, snapshot, DEMO_GROWTH_OVERRIDES);
    const source = await loadReportSource(storage, run.id, "Preview");
    for (const locale of ["ar", "en"] as const) {
      const t = translate(locale);
      const money = (value: number) => formatSar(value, locale);
      const html = renderToStaticMarkup(
        <PrintReport {...{ source, locale, money }} translate={t} />,
      );
      expect(html).toContain(`dir="${locale === "ar" ? "rtl" : "ltr"}"`);
      for (const value of [
        "58,000",
        "108,000",
        "144,000",
        t("report.breachMonth", { month: 1 }),
        t("decision.defer.headline", { purchaseMonth: 3 }),
      ])
        expect(html).toContain(value);
      expect(html).toContain("<polyline");
    }
  });

  it("keeps historical PDF data and source dates after the scenario reruns", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const first = await runLabPreview(storage, snapshot, DEMO_GROWTH_OVERRIDES);
    const { scenario } = await saveLabDecision(storage, first.id);
    const original = await loadReportSource(storage, first.id, "Preview");
    const latest = {
      ...snapshot,
      id: "new-for-report",
      createdAt: "2025-04-04T10:00:00Z",
      parentSnapshotId: snapshot.id,
      transactions: snapshot.transactions.map((row) =>
        row.id === DEMO_DELAYED_RECEIPT_ID
          ? { ...row, expectedDate: "2025-07-20" }
          : row,
      ),
    };
    await storage.saveSnapshot(latest);
    const rerun = await rerunSavedDecision(storage, scenario.id, latest.id);
    if (rerun.kind !== "saved") throw new Error("Expected appended run");
    const reopened = createIndexedDbAdapter();
    expect(await loadReportSource(reopened, first.id, "Preview")).toEqual(
      original,
    );
    const second = await loadReportSource(reopened, rerun.run.id, "Preview");
    expect(second.snapshotCreatedAt).toBe(latest.createdAt);
    expect(second.run.recommended).toMatchObject({
      movableMonth: 4,
      plan: { minBalance: 10_700_000 },
    });
    expect(original.run.recommended).toMatchObject({
      movableMonth: 3,
      plan: { minBalance: 10_800_000 },
    });
    const locale = "ar";
    const money = (value: number) => formatSar(value, locale);
    const t = translate(locale);
    const originalPdf = makeReportDocument(
      { source: original, locale, money, translate: t },
      fonts,
    );
    const reopenedPdf = makeReportDocument(
      {
        source: await loadReportSource(reopened, first.id, "Preview"),
        locale,
        money,
        translate: t,
      },
      fonts,
    );
    // Override per-document random PDF IDs only in the test to compare the complete outputs.
    const fileId = "A".repeat(32);
    expect(reopenedPdf.setFileId(fileId).output()).toBe(
      originalPdf.setFileId(fileId).output(),
    );
    await expect(
      loadReportSource(reopened, "missing-run", "Preview"),
    ).rejects.toThrow("report_run_unavailable");
  });
});
