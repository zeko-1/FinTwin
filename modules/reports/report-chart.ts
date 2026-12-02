import type { jsPDF } from "jspdf";
import { pdfPanel, pdfText, reportColor } from "./pdf-text";
import { plotColor, plotGuides, plotWidth, reportPlot } from "./plot";
import type { reportMetrics } from "./report-model";
import type { TranslateReport } from "./result-content";

export function drawReportChart(
  doc: jsPDF,
  metrics: ReturnType<typeof reportMetrics>,
  rtl: boolean,
  t: TranslateReport,
  x: number,
  y: number,
  width: number,
) {
  const text = pdfText(doc, rtl);
  const { result } = metrics;
  const plot = reportPlot(result, rtl);
  const direction = rtl ? -1 : 1;
  const start = rtl ? x + width - 12 : x + 12;
  const plotX = (position: number) =>
    x + 10 + (position * (width - 20)) / plotWidth;
  const plotY = (position: number) => y + 44 + position * 0.82;
  const series = [
    {
      color: plotColor.tested,
      title: metrics.tested.title,
      points: plot.tested,
    },
    ...(metrics.recommended
      ? [
          {
            color: plotColor.recommended,
            title: t("lab.result.alternative"),
            points: plot.recommended,
          },
        ]
      : []),
  ];

  pdfPanel(doc, x, y, width, 150, "#FFFFFF");
  text(t("lab.result.chartLabel"), start, y + 22, {
    size: 14,
    color: reportColor.brown,
  });
  const legend = (color: string, title: string, index: number) => {
    const anchor = start + direction * index * ((width - 24) / 3);
    doc.setLineWidth(2).setDrawColor(color);
    doc.line(anchor, y + 36, anchor + direction * 11, y + 36);
    text(title, anchor + direction * 16, y + 39, {
      size: 9,
      width: (width - 24) / 3 - 18,
    });
  };
  series.forEach(({ color, title }, index) => legend(color, title, index));
  if (plot.reserve !== null)
    legend(plotColor.reserve, t("dashboard.reserve"), series.length);

  const guide = (position: number) =>
    doc.line(
      plotX(14),
      plotY(position),
      plotX(plotWidth - 14),
      plotY(position),
    );
  doc.setLineWidth(0.6).setDrawColor("#E5DCD1");
  plotGuides.forEach(guide);
  if (plot.reserve !== null) {
    doc
      .setLineWidth(1.2)
      .setDrawColor(plotColor.reserve)
      .setLineDashPattern([4, 3], 0);
    guide(plot.reserve);
    doc.setLineDashPattern([], 0);
  }
  for (const { color, points } of series) {
    doc.setLineWidth(1.8).setDrawColor(color).setFillColor(color);
    points.forEach((point, index) => {
      const prior = points[index - 1];
      if (prior)
        doc.line(
          plotX(prior.x),
          plotY(prior.y),
          plotX(point.x),
          plotY(point.y),
        );
      doc.circle(plotX(point.x), plotY(point.y), 2.4, "F");
    });
  }
  result.tested.months.forEach(({ month }, index) => {
    text(String(month), plotX(plot.tested[index].x), y + 136, {
      size: 10,
      align: "center",
    });
  });
}
