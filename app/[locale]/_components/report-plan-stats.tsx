import { useTranslations } from "next-intl";
import type { AppLocale } from "@/app/locales";
import { formatSar } from "@/modules/cash-engine/money";
import { reportMetrics } from "@/modules/reports/report-model";
import type { RunResult } from "@/modules/schemas";

export function ReportPlanStats({
  run,
  locale,
}: {
  run: RunResult;
  locale: AppLocale;
}) {
  const t = useTranslations();
  const { tested, recommended, labels } = reportMetrics(
    run,
    (amount) => formatSar(amount, locale),
    t,
  );
  return (
    <>
      <h3 className="lab-min-title">{t("lab.result.minimum")}</h3>
      <div className="lab-mins report-mins">
        {[tested, ...(recommended ? [recommended] : [])].map((plan, index) => (
          <div
            key={plan.title}
            className={`lab-min lab-min-${index === 0 ? "tested" : "alternative"}`}
            data-above-reserve={index === 0 && run.tested.firstBreachMonth === null ? "true" : undefined}
          >
            <p>{plan.title}</p>
            <strong>
              <bdi>{plan.minBalance}</bdi>
            </strong>
            <dl className="report-stats">
              <div>
                <dt>{labels.firstBreach}</dt>
                <dd>{plan.firstBreach}</dd>
              </div>
              <div>
                <dt>{labels.endingCash}</dt>
                <dd>
                  <bdi>{plan.endingCash}</bdi>
                </dd>
              </div>
            </dl>
          </div>
        ))}
      </div>
    </>
  );
}
