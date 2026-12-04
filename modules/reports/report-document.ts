import { jsPDF } from "jspdf";
import {
  pdfPanel,
  pdfText,
  reportColor,
  reportFontFiles,
  type ReportFonts,
} from "./pdf-text";
import { drawReportChart } from "./report-chart";
import {
  reportFilename,
  reportMetrics,
  reportMetadata,
  type ReportSource,
} from "./report-model";
import {
  nextStepContent,
  type FormatMoney,
  type TranslateReport,
} from "./result-content";

type ReportOptions = {
  source: ReportSource;
  locale: "ar" | "en";
  money: FormatMoney;
  translate: TranslateReport;
};

export function makeReportDocument(
  { source, locale, money, translate: t }: ReportOptions,
  fonts: ReportFonts,
) {
  const { run, decisionName } = source;
  const doc = new jsPDF({
    format: "a4",
    unit: "pt",
    compress: true,
    putOnlyUsedFonts: true,
  });
  doc.setDocumentProperties({ title: t("report.title"), author: "FinTwin" });
  doc.setLanguage(locale);
  doc.setCreationDate(new Date(run.ranAt));
  doc
    .addFileToVFS(reportFontFiles.arabic, fonts.arabic)
    .addFont(reportFontFiles.arabic, "ReportArabic", "normal");
  doc
    .addFileToVFS(reportFontFiles.latin, fonts.latin)
    .addFont(reportFontFiles.latin, "ReportLatin", "normal");

  const rtl = locale === "ar";
  const text = pdfText(doc, rtl);
  const metrics = reportMetrics(run, money, t);
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 34;
  const width = pageWidth - 2 * margin;
  const columnWidth = (width - 12) / 2;
  const leading = (x: number, span: number, inset = 0) =>
    rtl ? x + span - inset : x + inset;
  const trailing = (x: number, span: number, inset = 0) =>
    leading(x, span, span - inset);
  const column = (i: number, columns: number, gap: number) =>
    margin + (rtl ? columns - i - 1 : i) * ((width + gap) / columns);

  doc.setFillColor(reportColor.paper).rect(0, 0, pageWidth, pageHeight, "F");
  const edge = leading(margin, width);
  text("FinTwin", edge, 45, { size: 12, color: reportColor.brown });
  text(t("report.title"), edge, 78, { size: 26 });
  text(t("dashboard.projection"), edge, 98, {
    size: 10,
    color: reportColor.muted,
  });
  text(decisionName, edge, 121, { size: 14, width, lines: 2 });
  // Dates and reserve come from the original snapshot and run, not today's inputs.
  const meta = reportMetadata(source, metrics.reserve, t);
  const metaWidth = (width - 10 * (meta.length - 1)) / meta.length;
  meta.forEach(({ label, value }, i) => {
    const x = leading(column(i, meta.length, 10), metaWidth);
    text(label, x, 151, {
      size: 9,
      width: metaWidth,
      color: reportColor.muted,
      lines: 2,
    });
    text(value, x, 178, {
      size: 10.5,
      width: metaWidth,
      fitSingleLine: true,
    });
  });
  doc
    .setDrawColor(reportColor.brown)
    .setLineWidth(1.2)
    .line(margin, 190, pageWidth - margin, 190);

  const plans = metrics.recommended
    ? [metrics.tested, metrics.recommended]
    : [metrics.tested];
  plans.forEach((plan, i) => {
    const span = plans.length === 1 ? width : columnWidth;
    const x = column(i, plans.length, 12);
    pdfPanel(doc, x, 200, span, 102, i === 0 ? "#F4EBE3" : "#E7EFF7");
    text(plan.title, leading(x, span, 12), 223, { size: 13, width: span - 24 });
    const keys = Object.keys(metrics.labels) as (keyof typeof metrics.labels)[];
    keys.forEach((key, row) => {
      const y = 244 + row * 19;
      text(metrics.labels[key], leading(x, span, 12), y, {
        size: 9,
        color: reportColor.muted,
        width: span * 0.52,
      });
      text(plan[key], trailing(x, span, 12), y, {
        size: 11,
        align: rtl ? "left" : "right",
        width: span * 0.41,
        fitSingleLine: key !== "firstBreach",
      });
    });
  });
  drawReportChart(doc, metrics, rtl, t, margin, 310, width);

  const copy = nextStepContent(run, money, t);
  const inner = leading(margin, width, 13);
  const innerWidth = width - 26;
  pdfPanel(doc, margin, 470, width, 318, "#FFFFFF");
  text(copy.title, inner, 493, { size: 15 });
  const hold = copy.action === "hold";
  doc
    .setFillColor(hold ? reportColor.paleRed : reportColor.blue)
    .roundedRect(margin + 12, 502, innerWidth, 26, 4, 4, "F");
  text(copy.headline, leading(margin, width, 21), 520, {
    size: 13,
    color: hold ? reportColor.red : reportColor.ink,
    width: innerWidth - 16,
  });
  const reasonHeight = text(copy.reason, inner, 543, {
    size: 10,
    width: innerWidth,
    lines: 2,
  });
  let detailsY = 563 + reasonHeight;
  if (copy.gap) {
    text(`${copy.gap.label} · ${copy.gap.money}`, inner, detailsY, {
      size: 10,
      width: innerWidth,
      color: reportColor.red,
      fitSingleLine: true,
    });
    detailsY += 17;
  }
  const infoWidth = columnWidth - 26;
  let rowY = detailsY;
  for (const pair of [
    [copy.rows[0], copy.rows[1]],
    [copy.rows[2], copy.rerun],
  ]) {
    const extraHeight = pair.map(({ heading, text: body }, i) => {
      const x = leading(column(i, 2, 12), columnWidth, 13);
      text(heading, x, rowY, {
        size: 9,
        width: infoWidth,
        color: reportColor.brown,
      });
      return text(body, x, rowY + 13, { size: 9, width: infoWidth, lines: 4 });
    });
    rowY += 27 + Math.max(...extraHeight);
  }

  if (copy.assumptions.rows.length > 0) {
    doc
      .setDrawColor(reportColor.border)
      .setLineWidth(0.6)
      .line(margin + 13, rowY - 4, pageWidth - margin - 13, rowY - 4);
    const rows = copy.assumptions.rows;
    const sharedStatus = rows.every(({ status }) => status === rows[0].status)
      ? rows[0].status
      : null;
    text(copy.assumptions.heading, inner, rowY + 9, {
      size: 10,
      color: reportColor.brown,
    });
    if (sharedStatus)
      text(sharedStatus, trailing(margin, width, 13), rowY + 9, {
        size: 8.5,
        color: reportColor.muted,
        align: rtl ? "left" : "right",
      });
    let shown = 0;
    let assumptionY = rowY + 24;
    while (shown < rows.length && assumptionY + 11.5 <= 766) {
      const heights = rows
        .slice(shown, shown + 2)
        .map(({ text: item, status }, i) => {
          const x = leading(column(i, 2, 12), columnWidth, 13);
          return text(
            sharedStatus ? item : `${item} · ${status}`,
            x,
            assumptionY,
            {
              size: 8.5,
              width: infoWidth,
              lines: 2,
            },
          );
        });
      shown += heights.length;
      assumptionY += 14 + Math.max(...heights);
    }
    const remaining = rows.length - shown;
    if (remaining > 0)
      text(
        t("report.additionalAssumptions", { count: remaining }),
        inner,
        779,
        { size: 8.5, width: innerWidth, color: reportColor.muted },
      );
  }
  text(t("report.footer"), edge, 807, {
    size: 9,
    width,
    color: reportColor.muted,
  });
  return doc;
}

async function fetchFont(file: string) {
  const response = await fetch(`/fonts/${file}`);
  if (!response.ok) throw new Error("report_font_unavailable");
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return binary;
}

export async function downloadReport(options: ReportOptions) {
  const [arabic, latin] = await Promise.all([
    fetchFont(reportFontFiles.arabic),
    fetchFont(reportFontFiles.latin),
  ]);
  const doc = makeReportDocument(options, { arabic, latin });
  const url = URL.createObjectURL(doc.output("blob"));
  const link = document.createElement("a");
  link.href = url;
  link.download = reportFilename(options.locale, options.source.run);
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    // The browser may consume the object URL after the click handler returns.
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
