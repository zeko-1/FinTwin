import { useLocale, useTranslations } from "next-intl";
import type { RunResult } from "@/modules/schemas";
import { RunNextStep } from "@/modules/reports/result-content";
import { TwinExplanation } from "@/modules/twin/explanation-panel";

export { localizeParams } from "@/modules/reports/result-content";

export function NextStepCard({
  run,
  money,
  allowRemoteExplanation = true,
}: {
  run: RunResult;
  money: (halalas: number) => string;
  allowRemoteExplanation?: boolean;
}) {
  const translate = useTranslations();
  const locale = useLocale() === "ar" ? "ar" : "en";
  return (
    <RunNextStep run={run} money={money} translate={translate}>
      {(card) => (
        <section
          className="lab-card lab-next"
          aria-labelledby="lab-next-heading"
        >
          <h2 id="lab-next-heading">{card.title}</h2>
          <p
            className={
              card.action === "hold"
                ? "lab-recommendation lab-hold"
                : "lab-recommendation"
            }
          >
            {card.headline}
          </p>
          <p>{card.reason}</p>
          {card.gap && (
            <p className="lab-remaining">
              <span>{card.gap.label}</span>{" "}
              <strong>
                <bdi>{card.gap.money}</bdi>
              </strong>
            </p>
          )}
          <dl className="lab-next-detail">
            {card.rows.map((row) => (
              <div key={row.heading}>
                <dt>{row.heading}</dt>
                <dd>{row.text}</dd>
              </div>
            ))}
          </dl>
          <TwinExplanation
            key={`${run.id}:${locale}`}
            allowRemote={allowRemoteExplanation}
            {...{ run, locale, money }}
          />
          <details className="lab-disclosure">
            <summary>{card.rerun.heading}</summary>
            <p>{card.rerun.text}</p>
          </details>
          <details className="lab-disclosure">
            <summary>{card.assumptions.heading}</summary>
            <ul className="lab-assumptions">
              {card.assumptions.rows.map((item, index) => (
                <li key={index}>
                  {item.text}
                  <small>{item.status}</small>
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
    </RunNextStep>
  );
}
