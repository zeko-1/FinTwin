import type { RunResult } from "@/modules/schemas";
import {
  reportResults,
  type FormatMoney,
  type TranslateReport,
} from "./result-content";

export type ReportSource = {
  run: RunResult;
  decisionName: string;
  asOfDate: string;
  snapshotCreatedAt: string;
};

export function reportMetrics(
  run: RunResult,
  money: FormatMoney,
  t: TranslateReport,
) {
  const result = reportResults(run);
  const format = (plan: typeof result.tested) => ({
    minBalance: money(plan.minBalance),
    firstBreach:
      plan.firstBreachMonth === null
        ? t("report.none")
        : t("report.breachMonth", { month: plan.firstBreachMonth }),
    endingCash: money(plan.endingCash),
  });
  return {
    result,
    tested: { title: t("lab.result.tested"), ...format(result.tested) },
    recommended: result.recommended && {
      title: t("decisions.recommendedPlan", {
        month: result.recommended.month,
      }),
      ...format(result.recommended.plan),
    },
    reserve: result.reserve === null ? null : money(result.reserve),
    labels: {
      minBalance: t("report.minimum"),
      firstBreach: t("report.firstBreach"),
      endingCash: t("report.endingCash"),
    },
  };
}

export function reportFilename(locale: "ar" | "en", run: RunResult) {
  return `fintwin-${locale}-${run.id.replace(/[^A-Za-z0-9_-]/gu, "-")}.pdf`;
}

export function reportMetadata(
  source: ReportSource,
  reserve: string | null,
  t: TranslateReport,
) {
  const stamp = (value: string) =>
    new Date(value).toISOString().slice(0, 16).replace("T", " ");
  return [
    { label: t("decisions.snapshotAsOf"), value: source.asOfDate },
    {
      label: t("decisions.snapshotSaved"),
      value: stamp(source.snapshotCreatedAt),
    },
    { label: t("decisions.runOn"), value: stamp(source.run.ranAt) },
    ...(reserve === null
      ? []
      : [{ label: t("dashboard.reserve"), value: reserve }]),
  ];
}
