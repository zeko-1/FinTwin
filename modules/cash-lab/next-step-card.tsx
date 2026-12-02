import { useTranslations } from "next-intl";
import type { RunResult } from "@/modules/schemas";

export function localizeParams(
  params: Readonly<Record<string, number | string>>,
  money: (halalas: number) => string,
) {
  return Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      typeof value === "number" && key.endsWith("Halalas")
        ? money(value)
        : typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value)
          ? `\u2066${value}\u2069`
          : value,
    ]),
  );
}

export function NextStepCard({
  run,
  money,
}: {
  run: RunResult;
  money: (halalas: number) => string;
}) {
  const t = useTranslations();
  const { nextStep, assumptions } = run;
  const params = localizeParams(nextStep.params, money);
  return (
    <section className="lab-card lab-next" aria-labelledby="lab-next-heading">
      <h2 id="lab-next-heading">{t("lab.next.title")}</h2>
      <p
        className={`lab-recommendation${nextStep.action === "hold" ? " lab-hold" : ""}`}
      >
        {t(nextStep.headlineKey, params)}
      </p>
      <p>{t(nextStep.reasonKey, params)}</p>
      {nextStep.remainingGap !== undefined && (
        <p className="lab-remaining">
          <span>{t("lab.next.gap")}</span>{" "}
          <strong>
            <bdi>{money(nextStep.remainingGap)}</bdi>
          </strong>
        </p>
      )}
      <dl className="lab-next-detail">
        <div>
          <dt>{t("lab.next.tradeOff")}</dt>
          <dd>{t(nextStep.tradeOffKey, params)}</dd>
        </div>
        <div>
          <dt>{t("lab.next.action")}</dt>
          <dd>{t(nextStep.nextActionKey, params)}</dd>
        </div>
        <div>
          <dt>{t("lab.next.verify")}</dt>
          <dd>{t(nextStep.assumptionToVerifyKey, params)}</dd>
        </div>
      </dl>
      <details className="lab-disclosure">
        <summary>{t("lab.next.rerun")}</summary>
        <p>{t(nextStep.rerunConditionKey, params)}</p>
      </details>
      <details className="lab-disclosure">
        <summary>{t("lab.next.assumptions")}</summary>
        <ul className="lab-assumptions">
          {assumptions.map((item, index) => (
            <li key={`${item.key}-${index}`}>
              {t(item.key, localizeParams(item.params, money))}
              <small>
                {t(
                  item.confirmedByUser
                    ? "lab.next.reviewed"
                    : "lab.next.unreviewed",
                )}
              </small>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
