import { useTranslations } from "next-intl";
import type { AppLocale } from "@/app/locales";
import { NextStepCard } from "@/modules/cash-lab/next-step-card";
import type { RunResult } from "@/modules/schemas";
import { ReportDownload } from "../_components/report-download";
import { ReportPlanStats } from "../_components/report-plan-stats";
import "./result-summary.css";

export function LabResultSummary({
  locale,
  run,
  money,
  allowRemoteExplanation,
  signedIn,
}: {
  locale: AppLocale;
  run: RunResult;
  money: (halalas: number) => string;
  allowRemoteExplanation: boolean;
  signedIn: boolean;
}) {
  const t = useTranslations("report");

  return (
    <div className="lab-summary-grid">
      <NextStepCard
        presentation="compact"
        {...{ run, money, allowRemoteExplanation }}
      />
      <details className="lab-card lab-summary-card">
        <summary className="lab-summary-toggle">
          <span className="lab-summary-label">{t("title")}</span>
          <strong className="lab-summary-preview">{t("summary")}</strong>
        </summary>
        <div className="lab-summary-body">
          <ReportPlanStats run={run} locale={locale} />
          {signedIn ? (
            <p className="lab-report-hint">{t("saveToDownload")}</p>
          ) : (
            <ReportDownload
              key={run.id}
              locale={locale}
              runId={run.id}
              from="lab"
            />
          )}
        </div>
      </details>
    </div>
  );
}
