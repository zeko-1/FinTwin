import { useTranslations } from "next-intl";
import type { PlanResult, RunResult } from "@/modules/schemas";
import { ComparisonChart } from "./comparison-chart";
import { localizeParams } from "./next-step-card";

type Props = {
  run: RunResult;
  reserve: number;
  month: number;
  optionMonth: number | null;
  money: (halalas: number) => string;
  formatAxis: (halalas: number) => string;
  label: (month: number) => string;
  rtl: boolean;
  chooseMonth: (month: number) => void;
  chooseAlternative: (month: number) => void;
};

export function LabComparison({
  run,
  reserve,
  month,
  optionMonth,
  money,
  formatAxis,
  label,
  rtl,
  chooseMonth,
  chooseAlternative,
}: Props) {
  const t = useTranslations();
  const option = run.options.find(
    ({ movableMonth }) => movableMonth === optionMonth,
  );
  const alternative = option?.plan;
  const show = t("lab.result.alternative");
  const testedTitle = t("lab.result.tested");
  const altTitle = option
    ? t("lab.result.alternativeMonth", { month: option.movableMonth })
    : show;
  const amounts = (number: number) =>
    t("lab.result.monthValues", {
      date: label(number),
      tested: money(run.tested.months[number - 1].closing),
      alternative: alternative
        ? money(alternative.months[number - 1].closing)
        : t("data.emptyValue"),
      reserve: money(reserve),
    });
  return (
    <section
      className="lab-card lab-result"
      aria-labelledby="lab-result-heading"
    >
      <div className="lab-heading-row">
        <h2 id="lab-result-heading" tabIndex={-1}>
          {t("lab.result.title")}
        </h2>
        <span className="lab-badge">{t("dashboard.projection")}</span>
      </div>
      <h3 className="lab-min-title">{t("lab.result.minimum")}</h3>
      <div className="lab-mins">
        <Minimum
          title={testedTitle}
          plan={run.tested}
          label={label}
          money={money}
          variant="tested"
        />
        {alternative && (
          <Minimum
            title={altTitle}
            plan={alternative}
            label={label}
            money={money}
            variant="alternative"
          />
        )}
      </div>
      {run.options.length ? (
        <>
          <div
            className="lab-options"
            role="group"
            aria-label={t("lab.result.options")}
          >
            {run.options.map((candidate) => (
              <button
                type="button"
                key={candidate.movableMonth}
                aria-pressed={candidate.movableMonth === optionMonth}
                onClick={() => chooseAlternative(candidate.movableMonth)}
              >
                <strong>
                  {t("lab.result.alternativeMonth", {
                    month: candidate.movableMonth,
                  })}
                </strong>
                <span>
                  {t(
                    candidate.movableMonth === run.recommended?.movableMonth
                      ? "lab.result.recommended"
                      : candidate.feasible
                        ? "lab.result.passes"
                        : "lab.result.fails",
                  )}
                </span>
              </button>
            ))}
          </div>
          {option && (
            <p
              className={`lab-option-reason${option.failure ? " lab-option-fail" : ""}`}
              role="status"
            >
              {option.failure
                ? t(
                    option.failure.key,
                    localizeParams(option.failure.params, money),
                  )
                : t("lab.result.passesHint")}
            </p>
          )}
        </>
      ) : (
        <p className="lab-option-reason">{t("lab.result.noAlternatives")}</p>
      )}
      <div className="lab-stage">
        <div className="lab-legend" aria-hidden="true">
          <span className="lab-key lab-key-tested">{testedTitle}</span>
          {alternative && (
            <span className="lab-key lab-key-alternative">{altTitle}</span>
          )}
          <span className="lab-key lab-key-reserve">
            {t("dashboard.reserve")}
          </span>
        </div>
        <ComparisonChart
          chartLabel={t("lab.result.chartLabel")}
          {...{
            tested: run.tested,
            alternative,
            reserve,
            month,
            rtl,
            formatAxis,
            chooseMonth,
          }}
        />
        <div className="lab-selected" aria-live="polite">
          <p>
            <strong>
              {t("dashboard.selectedMonth", { month: label(month) })}
            </strong>
          </p>
          <dl>
            <div>
              <dt>{testedTitle}</dt>
              <dd>
                <bdi>{money(run.tested.months[month - 1].closing)}</bdi>
              </dd>
            </div>
            {alternative && (
              <div>
                <dt>{altTitle}</dt>
                <dd>
                  <bdi>{money(alternative.months[month - 1].closing)}</bdi>
                </dd>
              </div>
            )}
            <div>
              <dt>{t("dashboard.reserve")}</dt>
              <dd>
                <bdi>{money(reserve)}</bdi>
              </dd>
            </div>
          </dl>
        </div>
      </div>
      <div
        className="lab-months"
        role="group"
        aria-label={t("dashboard.chooseMonth")}
      >
        {run.tested.months.map(({ month: number }) => (
          <button
            type="button"
            key={number}
            aria-pressed={month === number}
            aria-label={amounts(number)}
            onClick={() => chooseMonth(number)}
          >
            {t("dashboard.monthNumber", { number })}
          </button>
        ))}
      </div>
      <details className="lab-disclosure">
        <summary>{t("dashboard.tableTitle")}</summary>
        <table className="lab-table" aria-label={t("dashboard.tableTitle")}>
          <thead>
            <tr>
              <th scope="col">{t("dashboard.monthColumn")}</th>
              <th scope="col">{testedTitle}</th>
              {alternative && <th scope="col">{altTitle}</th>}
              <th scope="col">{t("dashboard.reserve")}</th>
            </tr>
          </thead>
          <tbody>
            {run.tested.months.map((row, index) => (
              <tr
                key={row.month}
                data-selected={row.month === month || undefined}
              >
                <th scope="row">{label(row.month)}</th>
                <Balance
                  plan={run.tested}
                  index={index}
                  kind="tested"
                  money={money}
                />
                {alternative && (
                  <Balance
                    plan={alternative}
                    index={index}
                    kind="alternative"
                    money={money}
                  />
                )}
                <td>
                  <bdi>{money(reserve)}</bdi>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <div className="lab-breach-grid" key={`sources-${optionMonth}`}>
        <BreachList
          plan={run.tested}
          title={testedTitle}
          kind="tested"
          money={money}
          label={label}
        />
        {alternative && (
          <BreachList
            plan={alternative}
            title={altTitle}
            kind="alternative"
            money={money}
            label={label}
          />
        )}
      </div>
    </section>
  );
}

function Minimum({
  title,
  plan,
  money,
  label,
  variant,
}: {
  title: string;
  plan: PlanResult;
  money: Props["money"];
  label: Props["label"];
  variant: "tested" | "alternative";
}) {
  return (
    <div className={`lab-min lab-min-${variant}`}>
      <p>{title}</p>
      <strong>
        <bdi>{money(plan.minBalance)}</bdi>
      </strong>
      <small>{label(plan.minBalanceMonth)}</small>
    </div>
  );
}

function breaches(plan: PlanResult) {
  return (
    plan.breaches ??
    (plan.firstBreachMonth === null
      ? []
      : [{ month: plan.firstBreachMonth, drivers: plan.drivers }])
  );
}

function Balance({
  plan,
  index,
  kind,
  money,
}: {
  plan: PlanResult;
  index: number;
  kind: string;
  money: Props["money"];
}) {
  const t = useTranslations("lab.result");
  const { month, closing } = plan.months[index];
  const breach = breaches(plan).some((row) => row.month === month);
  const id = `lab-${kind}-breach-${month}`;
  return (
    <td>
      <bdi>{money(closing)}</bdi>
      {breach && (
        <a
          className="lab-breach-link"
          href={`#${id}`}
          onClick={() => {
            const detail = document.getElementById(id);
            if (detail instanceof HTMLDetailsElement) detail.open = true;
          }}
        >
          {t("belowReserve")}
        </a>
      )}
    </td>
  );
}

function BreachList({
  plan,
  title,
  kind,
  money,
  label,
}: {
  plan: PlanResult;
  title: string;
  kind: string;
  money: Props["money"];
  label: Props["label"];
}) {
  const t = useTranslations();
  const rows = breaches(plan);
  return (
    <section className="lab-breaches">
      <h3>{t("lab.result.breaches", { plan: title })}</h3>
      {rows.length === 0 ? (
        <p>{t("dashboard.noBreach")}</p>
      ) : (
        rows.map(({ month, drivers }) => (
          <details
            className="lab-disclosure"
            key={month}
            id={`lab-${kind}-breach-${month}`}
          >
            <summary>
              {label(month)} <bdi>{money(plan.months[month - 1].closing)}</bdi>
            </summary>
            {drivers.length ? (
              <ul>
                {drivers.map((row) => (
                  <li key={row.transactionId}>
                    <bdi>{row.label}</bdi>
                    <span>
                      {t(`data.values.${row.direction}`)}{" "}
                      <bdi>{money(row.amount)}</bdi>
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t("lab.result.noDrivers")}</p>
            )}
          </details>
        ))
      )}
    </section>
  );
}
