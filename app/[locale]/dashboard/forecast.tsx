"use client";

import { useTranslations } from "next-intl";
import { useId, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  DefaultZIndexes,
  getRelativeCoordinate,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  usePlotArea,
  useXAxisInverseDataSnapScale,
  XAxis,
  YAxis,
  ZIndexLayer,
} from "recharts";
import type { AppLocale } from "@/app/locales";
import { formatSar, halalasToSar } from "@/modules/cash-engine/money";
import type { PlanResult } from "@/modules/schemas";
import { monthLabel, shortMonthLabel } from "./labels";

type Month = PlanResult["months"][number];

function ForecastHitArea({
  months,
  chooseMonth,
}: {
  months: readonly Month[];
  chooseMonth: (month: number) => void;
}) {
  const plot = usePlotArea();
  const snapMonth = useXAxisInverseDataSnapScale();
  if (!plot || !snapMonth) return null;
  return (
    // The area fill and dots otherwise intercept taps above a default layer.
    <ZIndexLayer zIndex={DefaultZIndexes.activeDot + 1}>
      <rect
        x={plot.x}
        y={plot.y}
        width={plot.width}
        height={plot.height}
        fill="transparent"
        onClick={(event) => {
          // Use this tap's coordinates rather than the hover tooltip's label.
          const { relativeX } = getRelativeCoordinate(event);
          const nearest = snapMonth(plot.x + relativeX);
          const month = months.find((row) => row.month === nearest);
          if (month) chooseMonth(month.month);
        }}
      />
    </ZIndexLayer>
  );
}

export function Forecast({
  locale,
  asOf,
  months,
  reserve,
  selected,
  chooseMonth,
}: {
  locale: AppLocale;
  asOf: string;
  months: PlanResult["months"];
  reserve: number;
  selected: Month;
  chooseMonth: (month: number) => void;
}) {
  const t = useTranslations("dashboard");
  const areaGradient = `dash-area-${useId()}`;
  const [focused, setFocused] = useState<number | null>(null);
  const preview = months.find(({ month }) => month === focused) ?? selected;
  const money = (halalas: number) => formatSar(halalas, locale);
  const label = (month: number) => monthLabel(asOf, month, locale);
  const shortLabel = (month: number) => shortMonthLabel(asOf, month, locale);
  const compact = new Intl.NumberFormat(locale, {
    notation: "compact",
    numberingSystem: "latn",
    maximumFractionDigits: 1,
  });
  const chartSummary = (row: Month) =>
    t("exactValues", {
      month: label(row.month),
      closing: money(row.closing),
      reserve: money(reserve),
    });

  return (
    <section
      className="dash-card dash-forecast"
      aria-labelledby="dash-forecast-heading"
    >
      <div className="dash-section-heading">
        <h2 id="dash-forecast-heading">{t("forecastTitle")}</h2>
        <span className="dash-badge">{t("projection")}</span>
      </div>
      <p className="dash-muted">{t("forecastHint")}</p>
      <div className="dash-legend" aria-hidden="true">
        <span>
          <i className="dash-line-key" />
          {t("closing")}
        </span>
        <span>
          <i className="dash-reserve-key" />
          {t("reserve")}
        </span>
      </div>
      <div className="dash-plot" aria-hidden="true">
        <ResponsiveContainer
          width="100%"
          height="100%"
          initialDimension={{ width: 300, height: 155 }}
        >
          <AreaChart
            accessibilityLayer={false}
            data={months}
            margin={{
              top: 12,
              right: locale === "ar" ? 0 : 15,
              bottom: 0,
              left: locale === "ar" ? 15 : 0,
            }}
          >
            <defs>
              <linearGradient
                id={areaGradient}
                x1="0%"
                y1="0%"
                x2="0%"
                y2="100%"
              >
                <stop
                  offset="0%"
                  stopColor="var(--dash-blue)"
                  stopOpacity={0.32}
                />
                <stop
                  offset="100%"
                  stopColor="var(--dash-blue)"
                  stopOpacity={0.03}
                />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--dash-plot-grid)" vertical={false} />
            <XAxis
              dataKey="month"
              reversed={locale === "ar"}
              interval={0}
              tickLine={false}
              tickMargin={6}
              axisLine={false}
              tick={{ fill: "var(--dash-muted)", fontSize: 12 }}
              tickFormatter={(value) => shortLabel(Number(value))}
            />
            <YAxis
              orientation={locale === "ar" ? "right" : "left"}
              tickLine={false}
              axisLine={false}
              domain={["auto", "auto"]}
              allowDecimals={false}
              width={46}
              tick={{ fill: "var(--dash-muted)", fontSize: 11 }}
              tickFormatter={(value: number) =>
                Number.isSafeInteger(value)
                  ? compact.format(halalasToSar(value))
                  : ""
              }
            />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: "var(--dash-blue)", strokeOpacity: 0.36 }}
              content={({ active, label }) => {
                const row =
                  active && months.find(({ month }) => month === Number(label));
                return row ? (
                  <div
                    className="dash-tooltip"
                    dir={locale === "ar" ? "rtl" : "ltr"}
                  >
                    <strong>{monthLabel(asOf, row.month, locale)}</strong>
                    <span>
                      {t("closing")} <bdi>{money(row.closing)}</bdi>
                    </span>
                    <span>
                      {t("reserve")} <bdi>{money(reserve)}</bdi>
                    </span>
                  </div>
                ) : null;
              }}
            />
            <ReferenceLine
              y={reserve}
              ifOverflow="extendDomain"
              stroke="var(--dash-reserve-line)"
              strokeWidth={2}
              strokeDasharray="5 5"
            />
            <Area
              dataKey="closing"
              type="monotoneX"
              fill={`url(#${areaGradient})`}
              stroke="var(--dash-blue)"
              strokeWidth={3}
              strokeLinecap="round"
              dot={{
                fill: "var(--dash-point)",
                stroke: "var(--dash-blue)",
                strokeWidth: 2,
                r: 4,
              }}
              activeDot={{
                r: 6,
                stroke: "var(--dash-point)",
                strokeWidth: 2,
                fill: "var(--dash-blue)",
              }}
              isAnimationActive={false}
            />
            <ReferenceDot
              key={selected.month}
              className="dash-selected-point"
              x={selected.month}
              y={selected.closing}
              r={6}
              stroke="var(--dash-point)"
              strokeWidth={3}
              fill="var(--dash-blue)"
            />
            <ForecastHitArea months={months} chooseMonth={chooseMonth} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <p className="dash-exact">
        <strong>{label(preview.month)}</strong>
        <span>
          {t("closing")} <bdi>{money(preview.closing)}</bdi>
        </span>
        <span>
          {t("reserve")} <bdi>{money(reserve)}</bdi>
        </span>
      </p>
      <div className="dash-months" role="group" aria-label={t("chooseMonth")}>
        {months.map((row) => (
          <button
            key={row.month}
            id={`dash-month-${row.month}`}
            type="button"
            aria-pressed={row.month === selected.month}
            aria-label={chartSummary(row)}
            onClick={() => chooseMonth(row.month)}
            onFocus={() => setFocused(row.month)}
            onBlur={() => setFocused(null)}
          >
            {shortLabel(row.month)}
          </button>
        ))}
      </div>
      <details className="dash-disclosure">
        <summary>{t("tableTitle")}</summary>
        <table className="dash-table" aria-label={t("tableTitle")}>
          <thead>
            <tr>
              <th scope="col">{t("monthColumn")}</th>
              <th scope="col">{t("closing")}</th>
              <th scope="col">{t("reserve")}</th>
            </tr>
          </thead>
          <tbody>
            {months.map((row) => (
              <tr key={row.month}>
                <th scope="row">{label(row.month)}</th>
                <td>
                  <bdi>{money(row.closing)}</bdi>
                </td>
                <td>
                  <bdi>{money(reserve)}</bdi>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  );
}
