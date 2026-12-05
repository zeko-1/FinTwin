import { useTranslations } from "next-intl";
import { useRef, useState, type CSSProperties } from "react";
import type { PlanResult, RunResult } from "@/modules/schemas";
import { ComparisonChart } from "./comparison-chart";
import { ComparisonTimeline } from "./comparison-timeline";
import { comparisonView, type ComparisonMode } from "./comparison-view";
import { localizeParams } from "./next-step-card";
import { TankStage } from "./tank-stage";

type Props = {
  run: RunResult;
  month: number;
  mode: ComparisonMode;
  optionMonth: number | null;
  money: (halalas: number) => string;
  formatAxis: (halalas: number) => string;
  label: (month: number) => string;
  rtl: boolean;
  chooseMonth: (month: number) => void;
  chooseMinimum: () => void;
  chooseAlternative: (month: number) => void;
  reviewAlternative?: (month: number) => void;
  comparePurchaseDates?: () => void;
};

export function LabComparison({
  run,
  month,
  mode,
  optionMonth,
  money,
  formatAxis,
  label,
  rtl,
  chooseMonth,
  chooseMinimum,
  chooseAlternative,
  reviewAlternative,
  comparePurchaseDates,
}: Props) {
  const t = useTranslations();
  const [playing, setPlaying] = useState(false);
  const reserveDetails = useRef<HTMLDetailsElement>(null);
  const optionButtons = useRef(new Map<number, HTMLButtonElement>());
  const view = comparisonView(run, month, optionMonth, mode);
  if (!view) return null;
  const { option, alternative, reserve, tested, compared } = view;
  const selectedMonth = mode === "month" ? tested.month : null;
  const scrub = (number: number) => {
    setPlaying(false);
    if (
      reserveDetails.current &&
      (hasBreach(run.tested, number) ||
        (alternative && hasBreach(alternative, number)))
    )
      reserveDetails.current.open = true;
    chooseMonth(number);
  };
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
      <div className="lab-stage">
        <div aria-live="polite" className="lab-stage-values">
          <h3 className="lab-min-title">
            {selectedMonth === null
              ? t("lab.result.minimum")
              : t("dashboard.selectedMonth", { month: label(selectedMonth) })}
          </h3>
          <div className="lab-mins">
            <BalanceLabel
              title={testedTitle}
              row={tested}
              label={label}
              money={money}
              variant="tested"
            />
            {compared && (
              <BalanceLabel
                title={altTitle}
                row={compared}
                label={label}
                money={money}
                variant="alternative"
              />
            )}
          </div>
        </div>
        <div className="lab-legend" aria-hidden="true">
          <span className="lab-key lab-key-tested">{testedTitle}</span>
          {alternative && (
            <span className="lab-key lab-key-alternative">{altTitle}</span>
          )}
        </div>
        <div className="lab-reserve">
          <span className="lab-key lab-key-reserve">
            {t("dashboard.reserve")} <bdi>{money(reserve)}</bdi>
          </span>
        </div>
        <TankStage
          run={run}
          month={month}
          optionMonth={optionMonth}
          comparisonMode={mode}
          rtl={rtl}
          fallback={
            <ComparisonChart
              chartLabel={t("lab.result.chartLabel")}
              {...{
                tested: run.tested,
                alternative,
                reserve,
                month: selectedMonth,
                rtl,
                formatAxis,
                chooseMonth: scrub,
              }}
            />
          }
        />
      </div>
      {run.options.length ? (
        <>
          <div className="lab-option-picker">
            {run.recommended && (
              <p className="lab-option-recommendation">
                <span aria-hidden="true">★</span>{" "}
                {t("lab.result.recommendedForMonth", {
                  month: t("lab.result.monthLabel", {
                    month: run.recommended.movableMonth,
                  }),
                })}
              </p>
            )}
            <div
              className="lab-options"
              role="radiogroup"
              aria-label={t("lab.result.options")}
            >
              {run.options.map((candidate, index) => {
                const selected =
                  candidate.movableMonth === option?.movableMonth;
                const recommended =
                  candidate.movableMonth === run.recommended?.movableMonth;
                const belowReserveMonth = candidate.plan.firstBreachMonth;
                return (
                  <button
                    type="button"
                    role="radio"
                    key={candidate.movableMonth}
                    ref={(node) => {
                      if (node)
                        optionButtons.current.set(candidate.movableMonth, node);
                      else optionButtons.current.delete(candidate.movableMonth);
                    }}
                    aria-checked={selected}
                    aria-label={[
                      t("lab.result.monthLabel", {
                        month: candidate.movableMonth,
                      }),
                      label(candidate.movableMonth),
                      recommended ? t("lab.result.recommended") : "",
                      belowReserveMonth !== null
                        ? t("lab.result.belowReserve")
                        : "",
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    data-recommended={recommended || undefined}
                    tabIndex={selected || (!option && index === 0) ? 0 : -1}
                    onKeyDown={(event) => {
                      const size = run.options.length;
                      let nextIndex: number;
                      switch (event.key) {
                        case "ArrowDown":
                          nextIndex = index + 1;
                          break;
                        case "ArrowUp":
                          nextIndex = index - 1;
                          break;
                        case "ArrowRight":
                          nextIndex = index + (rtl ? -1 : 1);
                          break;
                        case "ArrowLeft":
                          nextIndex = index + (rtl ? 1 : -1);
                          break;
                        case "Home":
                          nextIndex = 0;
                          break;
                        case "End":
                          nextIndex = size - 1;
                          break;
                        default:
                          return;
                      }
                      event.preventDefault();
                      const nextMonth =
                        run.options[(nextIndex + size) % size].movableMonth;
                      if (nextMonth === option?.movableMonth) return;
                      setPlaying(false);
                      chooseAlternative(nextMonth);
                      optionButtons.current.get(nextMonth)?.focus();
                    }}
                    onClick={() => {
                      setPlaying(false);
                      chooseAlternative(candidate.movableMonth);
                    }}
                  >
                    <strong>
                      {t("lab.result.monthLabel", {
                        month: candidate.movableMonth,
                      })}
                    </strong>
                    <span className="lab-option-month-name">
                      {label(candidate.movableMonth)}
                    </span>
                    {belowReserveMonth !== null && (
                      <span className="lab-option-warning">
                        {t("lab.result.belowReserve")}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <label
              className="lab-options-select-label"
              htmlFor="lab-month-choice"
            >
              {t("lab.result.options")}
            </label>
            <select
              id="lab-month-choice"
              className="lab-options-select"
              aria-label={t("lab.result.chooseMonth")}
              value={option?.movableMonth ?? ""}
              onChange={(event) => {
                const selectedMonth = Number(event.currentTarget.value);
                if (!selectedMonth) return;
                setPlaying(false);
                chooseAlternative(selectedMonth);
              }}
            >
              {run.options.map((candidate) => {
                const recommended =
                  candidate.movableMonth === run.recommended?.movableMonth;
                const belowReserveMonth = candidate.plan.firstBreachMonth;
                return (
                  <option
                    key={candidate.movableMonth}
                    value={candidate.movableMonth}
                  >
                    {t("lab.result.monthLabel", {
                      month: candidate.movableMonth,
                    })}
                    {" · "}
                    {label(candidate.movableMonth)}
                    {belowReserveMonth !== null
                      ? ` · ${t("lab.result.belowReserve")}`
                      : ""}
                    {recommended ? ` · ${t("lab.result.recommended")}` : ""}
                  </option>
                );
              })}
            </select>
          </div>
          {option && (
            <div className="lab-option-details">
              <div role="status">
                <p
                  className={`lab-option-summary${option.plan.firstBreachMonth !== null ? " lab-option-fail" : ""}`}
                >
                  {option.plan.firstBreachMonth !== null
                    ? t("lab.result.monthFallsBelowReserve", {
                        month: t("lab.result.monthLabel", {
                          month: option.movableMonth,
                        }),
                        breachMonth: label(option.plan.firstBreachMonth),
                      })
                    : t("lab.result.monthMeetsReserve", {
                        month: t("lab.result.monthLabel", {
                          month: option.movableMonth,
                        }),
                      })}
                </p>
                {option.failure && (
                  <p className="lab-option-reason">
                    {t(
                      option.failure.key,
                      localizeParams(option.failure.params, money),
                    )}
                  </p>
                )}
              </div>
              <div className="lab-option-actions">
                {reviewAlternative && (
                  <button
                    type="button"
                    className="lab-button lab-option-review"
                    onClick={() => reviewAlternative(option.movableMonth)}
                  >
                    {t("lab.result.reviewPurchase")}
                  </button>
                )}
                <p className="lab-option-note">{t("lab.result.previewOnly")}</p>
              </div>
            </div>
          )}
        </>
      ) : comparePurchaseDates ? (
        <div className="lab-option-strip">
          <p className="lab-option-reason">{t("lab.result.noAlternatives")}</p>
          <button
            type="button"
            className="lab-button lab-option-review"
            aria-controls="lab-manual-purchase"
            onClick={comparePurchaseDates}
          >
            {t("lab.result.comparePurchaseDates")}
          </button>
        </div>
      ) : (
        <p className="lab-option-reason">{t("lab.result.noAlternatives")}</p>
      )}
      <ComparisonTimeline
        {...{
          run,
          month,
          mode,
          playing,
          setPlaying,
          chooseMonth,
          chooseMinimum,
        }}
      />
      <div className="lab-insights">
        <details className="lab-insight">
          <summary>
            <span className="lab-insight-title">
              {t("dashboard.tableTitle")}
            </span>
          </summary>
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
                  data-selected={row.month === selectedMonth || undefined}
                >
                  <th scope="row">
                    <button
                      type="button"
                      className="lab-table-month"
                      data-month={row.month}
                      aria-label={amounts(row.month)}
                      aria-pressed={row.month === selectedMonth}
                      onClick={() => scrub(row.month)}
                    >
                      {label(row.month)}
                    </button>
                  </th>
                  <Balance
                    plan={run.tested}
                    index={index}
                    kind="tested"
                    money={money}
                    chooseMonth={scrub}
                  />
                  {alternative && (
                    <Balance
                      plan={alternative}
                      index={index}
                      kind="alternative"
                      money={money}
                      chooseMonth={scrub}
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
        <details
          className="lab-insight"
          ref={reserveDetails}
          data-reserve-details=""
        >
          <summary>
            <span className="lab-insight-title">
              {t("lab.result.reserveMonths")}
            </span>
            <span className="lab-reserve-preview">
              <BreachPreview
                plan={run.tested}
                title={testedTitle}
                label={label}
              />
              {alternative && (
                <BreachPreview plan={alternative} title={show} label={label} />
              )}
            </span>
          </summary>
          <div className="lab-breach-body">
            {run.tested.firstBreachMonth !== null && (
              <BreachList
                plan={run.tested}
                title={testedTitle}
                kind="tested"
                money={money}
                label={label}
                selectedMonth={playing ? null : selectedMonth}
              />
            )}
            {alternative && alternative.firstBreachMonth !== null && (
              <BreachList
                key={option?.movableMonth}
                plan={alternative}
                title={altTitle}
                kind="alternative"
                money={money}
                label={label}
                selectedMonth={playing ? null : selectedMonth}
              />
            )}
            {run.tested.firstBreachMonth === null &&
              (!alternative || alternative.firstBreachMonth === null) && (
                <p>{t("dashboard.noBreach")}</p>
              )}
          </div>
        </details>
      </div>
    </section>
  );
}

function BalanceLabel({
  title,
  row,
  money,
  label,
  variant,
}: {
  title: string;
  row: { value: number; month: number; belowReserve: boolean };
  money: Props["money"];
  label: Props["label"];
  variant: "tested" | "alternative";
}) {
  const t = useTranslations("lab.result");
  const amount = money(row.value);
  // Bidi controls affect the reading order, not the width of the amount.
  const amountCharacters = Math.max(1, amount.replace(/\p{Cf}/gu, "").length);
  return (
    <div className={`lab-min lab-min-${variant}`}>
      <p>{title}</p>
      <strong
        style={{ "--lab-amount-characters": amountCharacters } as CSSProperties}
      >
        <bdi>{amount}</bdi>
      </strong>
      <small>
        {label(row.month)}
        {row.belowReserve && ` · ${t("belowReserve")}`}
      </small>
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

function hasBreach(plan: PlanResult, month: number) {
  return breaches(plan).some((row) => row.month === month);
}

function BreachPreview({
  plan,
  title,
  label,
}: {
  plan: PlanResult;
  title: string;
  label: Props["label"];
}) {
  const t = useTranslations("lab.result");
  const first = plan.firstBreachMonth;
  return (
    <span
      className="lab-reserve-status"
      data-warning={first !== null || undefined}
    >
      {first === null
        ? t("reserveClear", { plan: title })
        : t("reserveFirst", { plan: title, month: label(first) })}
    </span>
  );
}

function Balance({
  plan,
  index,
  kind,
  money,
  chooseMonth,
}: {
  plan: PlanResult;
  index: number;
  kind: string;
  money: Props["money"];
  chooseMonth: Props["chooseMonth"];
}) {
  const t = useTranslations("lab.result");
  const { month, closing } = plan.months[index];
  const id = `lab-${kind}-breach-${month}`;
  return (
    <td>
      <bdi>{money(closing)}</bdi>
      {hasBreach(plan, month) && (
        <a
          className="lab-breach-link"
          href={`#${id}`}
          onClick={(event) => {
            if (
              event.metaKey ||
              event.ctrlKey ||
              event.shiftKey ||
              event.altKey
            )
              return;
            chooseMonth(month);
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
  selectedMonth,
}: {
  plan: PlanResult;
  title: string;
  kind: string;
  money: Props["money"];
  label: Props["label"];
  selectedMonth: number | null;
}) {
  const t = useTranslations();
  const rows = breaches(plan);
  return (
    <section className="lab-breaches">
      <h3>{title}</h3>
      {rows.map(({ month, drivers }) => (
        <details
          className="lab-disclosure"
          key={`${month}-${selectedMonth === month}`}
          id={`lab-${kind}-breach-${month}`}
          open={selectedMonth === month || undefined}
        >
          <summary>
            {label(month)} <bdi>{money(plan.months[month - 1].closing)}</bdi>
          </summary>
          <dl className="lab-breach-totals">
            <div>
              <dt>{t("dashboard.receipts")}</dt>
              <dd>
                <bdi>{money(plan.months[month - 1].receipts)}</bdi>
              </dd>
            </div>
            <div>
              <dt>{t("dashboard.payments")}</dt>
              <dd>
                <bdi>{money(plan.months[month - 1].payments)}</bdi>
              </dd>
            </div>
          </dl>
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
      ))}
    </section>
  );
}
