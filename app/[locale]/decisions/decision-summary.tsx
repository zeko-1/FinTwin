import Link from "next/link";
import { useTranslations } from "next-intl";
import type { AppLocale } from "@/app/locales";
import { formatSar } from "@/modules/cash-engine/money";
import { NextStepCard } from "@/modules/cash-lab/next-step-card";
import type { RunResult, Scenario, Snapshot } from "@/modules/schemas";
import { RecordDate } from "./record-date";

export function DecisionSummary({
  scenario,
  run,
  snapshot,
  locale,
}: {
  scenario: Scenario;
  run: RunResult;
  snapshot: Snapshot | null;
  locale: AppLocale;
}) {
  const t = useTranslations("decisions");
  const shared = useTranslations("dashboard");
  const lab = useTranslations("lab.result");
  const reserve = run.explanationFacts.reserveHalalas;
  const money = (value: number) => formatSar(value, locale);
  return (
    <div className="dec-content">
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
          {snapshot && (
            <div>
              <dt>{t("snapshotAsOf")}</dt>
              <dd>
                <RecordDate value={snapshot.asOfDate} locale={locale} />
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
        <h3 className="lab-min-title">{lab("minimum")}</h3>
        <div className="lab-mins">
          <div className="lab-min lab-min-tested">
            <p>{lab("tested")}</p>
            <strong>
              <bdi>{money(run.tested.minBalance)}</bdi>
            </strong>
          </div>
          {run.recommended && (
            <div className="lab-min lab-min-alternative">
              <p>
                {t("recommendedPlan", { month: run.recommended.movableMonth })}
              </p>
              <strong>
                <bdi>{money(run.recommended.plan.minBalance)}</bdi>
              </strong>
            </div>
          )}
        </div>
        <Link
          className="lab-button lab-primary"
          href={`/${locale}/lab?${new URLSearchParams({ rerun: scenario.id })}`}
        >
          {t("rerun")}
        </Link>
      </section>
      <NextStepCard run={run} money={money} />
    </div>
  );
}
