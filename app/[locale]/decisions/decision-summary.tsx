import Link from "next/link";
import { useTranslations } from "next-intl";
import type { AppLocale } from "@/app/locales";
import { formatSar } from "@/modules/cash-engine/money";
import { NextStepCard } from "@/modules/cash-lab/next-step-card";
import type { ReportSource } from "@/modules/reports/report-model";
import type { RunResult, Scenario } from "@/modules/schemas";
import { ReportDownload } from "../_components/report-download";
import { ReportPlanStats } from "../_components/report-plan-stats";
import { RecordDate } from "./record-date";

export function DecisionSummary({
  scenario,
  run,
  snapshotAsOfDate,
  locale,
  canRerun = true,
  allowRemoteExplanation = true,
  loadSourceAction,
}: {
  scenario: Scenario;
  run: RunResult;
  snapshotAsOfDate: string | null;
  locale: AppLocale;
  canRerun?: boolean;
  allowRemoteExplanation?: boolean;
  loadSourceAction?: (runId: string) => Promise<ReportSource>;
}) {
  const t = useTranslations("decisions");
  const shared = useTranslations("dashboard");
  const reserve = run.explanationFacts.reserveHalalas;
  const money = (value: number) => formatSar(value, locale);
  return (
    <section
        className="lab-card dec-summary"
        aria-labelledby="dec-detail-heading"
      >
        <div className="lab-heading-row">
          <h2 id="dec-detail-heading">
            <bdi>{scenario.name}</bdi>
          </h2>
          <span className="lab-badge">{shared("projection")}</span>
        </div>
        <dl className="dec-metadata">
          <div>
            <dt>{t("savedOn")}</dt>
            <dd>
              <RecordDate
                value={scenario.savedAt ?? scenario.createdAt}
                locale={locale}
              />
            </dd>
          </div>
          <div>
            <dt>{t("runOn")}</dt>
            <dd>
              <RecordDate value={run.ranAt} locale={locale} withTime />
            </dd>
          </div>
          {snapshotAsOfDate && (
            <div>
              <dt>{t("snapshotAsOf")}</dt>
              <dd>
                <RecordDate value={snapshotAsOfDate} locale={locale} />
              </dd>
            </div>
          )}
          {typeof reserve === "number" && (
            <div>
              <dt>{shared("reserve")}</dt>
              <dd>
                <bdi>{money(reserve)}</bdi>
              </dd>
            </div>
          )}
        </dl>
        <ReportPlanStats run={run} locale={locale} />
        <div className="report-actions">
          {canRerun && (
            <Link
              className="lab-button lab-primary"
              href={`/${locale}/lab?${new URLSearchParams({ rerun: scenario.id })}`}
            >
              {t("rerun")}
            </Link>
          )}
          <ReportDownload
            key={run.id}
            locale={locale}
            runId={run.id}
            loadSourceAction={loadSourceAction}
          />
        </div>
        <div className="dec-next-step">
          <NextStepCard
            run={run}
            money={money}
            allowRemoteExplanation={allowRemoteExplanation}
          />
        </div>
    </section>
  );
}
