import {
  reportMetadata,
  reportMetrics,
  type ReportSource,
} from "./report-model";
import {
  plotColor,
  plotGuides,
  plotHeight,
  plotWidth,
  reportPlot,
} from "./plot";
import {
  RunNextStep,
  type FormatMoney,
  type NextStepCopy,
  type TranslateReport,
} from "./result-content";

type Props = {
  source: ReportSource;
  locale: "ar" | "en";
  money: FormatMoney;
  translate: TranslateReport;
};

export function PrintReport({ source, locale, money, translate: t }: Props) {
  const { run, decisionName } = source;
  const metrics = reportMetrics(run, money, t);
  const plot = reportPlot(metrics.result, locale === "ar");
  const meta = reportMetadata(source, metrics.reserve, t);
  const lines = [
    {
      color: plotColor.tested,
      title: metrics.tested.title,
      points: plot.tested,
    },
    ...(metrics.recommended
      ? [
          {
            color: plotColor.recommended,
            title: metrics.recommended.title,
            points: plot.recommended,
          },
        ]
      : []),
  ];
  return (
    <article
      className="print-report"
      dir={locale === "ar" ? "rtl" : "ltr"}
      lang={locale}
    >
      <header className="print-report-header">
        <p className="print-brand">FinTwin</p>
        <h1>{t("report.title")}</h1>
        <p className="print-muted">{t("dashboard.projection")}</p>
        <h2>
          <bdi>{decisionName}</bdi>
        </h2>
        <dl className="print-meta">
          {meta.map(({ label, value }) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <bdi dir="ltr" className="print-number">
                  {value}
                </bdi>
              </dd>
            </div>
          ))}
        </dl>
      </header>
      <div className="print-plans">
        {[
          metrics.tested,
          ...(metrics.recommended ? [metrics.recommended] : []),
        ].map((plan) => (
          <section className="print-panel" key={plan.title}>
            <h2>{plan.title}</h2>
            <dl>
              {(
                Object.keys(metrics.labels) as (keyof typeof metrics.labels)[]
              ).map((key) => (
                <div key={key}>
                  <dt>{metrics.labels[key]}</dt>
                  <dd>
                    <bdi
                      className={
                        key === "firstBreach" ? undefined : "print-number"
                      }
                    >
                      {plan[key]}
                    </bdi>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <figure className="print-panel print-chart">
        <figcaption>{t("lab.result.chartLabel")}</figcaption>
        <ul className="print-legend">
          {lines.map(({ color, title }) => (
            <li key={color}>
              <i style={{ backgroundColor: color }} />
              {title}
            </li>
          ))}
          {plot.reserve !== null && (
            <li>
              <i style={{ backgroundColor: plotColor.reserve }} />
              {t("dashboard.reserve")}
            </li>
          )}
        </ul>
        <svg
          aria-hidden="true"
          viewBox={`0 0 ${plotWidth} ${plotHeight}`}
          preserveAspectRatio="none"
        >
          {plotGuides.map((y) => (
            <line
              key={y}
              x1={14}
              x2={plotWidth - 14}
              y1={y}
              y2={y}
              stroke="#E5DCD1"
            />
          ))}
          {plot.reserve !== null && (
            <line
              x1={14}
              x2={plotWidth - 14}
              y1={plot.reserve}
              y2={plot.reserve}
              stroke={plotColor.reserve}
              strokeWidth={1.4}
              strokeDasharray="4 3"
            />
          )}
          {lines.map(({ color, points }) => (
            <g key={color}>
              <polyline
                fill="none"
                stroke={color}
                strokeWidth={2}
                points={points.map(({ x, y }) => `${x},${y}`).join(" ")}
              />
              {points.map(({ x, y }, index) => (
                <circle key={index} cx={x} cy={y} r={2.5} fill={color} />
              ))}
            </g>
          ))}
        </svg>
        <ol className="print-months">
          {metrics.result.tested.months.map(({ month }) => (
            <li className="print-number" key={month}>
              {month}
            </li>
          ))}
        </ol>
      </figure>
      <RunNextStep run={run} money={money} translate={t}>
        {(copy) => <PrintNextStep copy={copy} t={t} />}
      </RunNextStep>
      <footer className="print-muted">{t("report.footer")}</footer>
    </article>
  );
}

function PrintNextStep({
  copy,
  t,
}: {
  copy: NextStepCopy;
  t: TranslateReport;
}) {
  const shown = copy.assumptions.rows.slice(0, 12);
  const remaining = copy.assumptions.rows.length - shown.length;
  return (
    <section className="print-panel print-next">
      <h2>{copy.title}</h2>
      <p
        className={
          copy.action === "hold"
            ? "print-headline print-hold"
            : "print-headline"
        }
      >
        {copy.headline}
      </p>
      <p>{copy.reason}</p>
      {copy.gap && (
        <p>
          <strong>{copy.gap.label}</strong>{" "}
          <bdi className="print-number">{copy.gap.money}</bdi>
        </p>
      )}
      <dl className="print-next-grid">
        {[...copy.rows, copy.rerun].map(({ heading, text }) => (
          <div key={heading}>
            <dt>{heading}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
      {shown.length > 0 && (
        <div className="print-assumptions">
          <h3>{copy.assumptions.heading}</h3>
          <ul>
            {shown.map((item, index) => (
              <li key={index}>
                {item.text} <span>{item.status}</span>
              </li>
            ))}
          </ul>
          {remaining > 0 && (
            <p className="print-muted">
              {t("report.additionalAssumptions", { count: remaining })}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
