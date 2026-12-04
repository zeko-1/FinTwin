import Image from "next/image";
import type { AppLocale } from "@/app/locales";
import { copy, demoForecast, type Feature } from "./copy";

function PreviewChart({ locale }: { locale: AppLocale }) {
  const t = copy[locale];
  const rtl = locale === "ar";
  const x = (i: number) => (rtl ? 290 - i * 52 : 30 + i * 52);
  const y = (amount: number) => 100 - ((amount - 100) / 200) * 82;
  const points = demoForecast.map((value, i) => [x(i), y(value)]);
  const path = points.reduce((result, [px, py], i) => {
    if (i === 0) return `M${px} ${py}`;
    const [previousX, previousY] = points[i - 1];
    const middle = (previousX + px) / 2;
    return `${result}C${middle} ${previousY} ${middle} ${py} ${px} ${py}`;
  }, "");
  return (
    <div className="inside-preview-chart">
      <div className="inside-chart-legend">
        <span>
          <i />
          {t.forecast}
        </span>
        <span>
          <i />
          {t.reserve}
        </span>
      </div>
      <svg viewBox="0 0 320 118" aria-hidden="true">
        {[300, 250, 200, 150].map((value) => (
          <path
            key={value}
            className="inside-chart-gridline"
            d={`M30 ${y(value)}H290`}
          />
        ))}
        <path
          className="inside-chart-fill"
          d={`${path}L${x(5)} 100H${x(0)}Z`}
        />
        <path className="inside-chart-reserve" d="M30 100H290" />
        <path className="inside-chart-series" d={path} />
        {points.map(([px, py], i) => (
          <g key={i}>
            <circle className="inside-chart-marker" cx={px} cy={py} r="2.4" />
            <text x={px} y="115" textAnchor="middle">
              {i + 1}
            </text>
          </g>
        ))}
        {[300, 200, 100].map((value) => (
          <text
            key={value}
            x={rtl ? 305 : 14}
            y={y(value) + 3}
            textAnchor="middle"
          >
            {value}
            {rtl ? " ألف" : "k"}
          </text>
        ))}
      </svg>
      <div className="inside-chart-selected">
        <span>{t.projectedApril}</span>
        <strong dir="ltr">SAR 125,000</strong>
      </div>
    </div>
  );
}

function PreviewControl({
  locale,
  kind,
}: {
  locale: AppLocale;
  kind: "upload" | "manual";
}) {
  const t = copy[locale];
  return (
    <div className="inside-preview-control" data-kind={kind}>
      <span className="inside-preview-symbol">
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.55"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {kind === "upload" ? (
            <path d="M12 16V4m-4 4 4-4 4 4M4 15v5h16v-5" />
          ) : (
            <path d="m14.5 5.5 4 4M5 19l4.2-.8L19.6 7.8a1.5 1.5 0 0 0 0-2.1l-1.3-1.3a1.5 1.5 0 0 0-2.1 0L5.8 14.8 5 19Z" />
          )}
        </svg>
      </span>
      <span>
        <strong>{kind === "upload" ? t.upload : t.manual}</strong>
        <small>{kind === "upload" ? t.uploadHint : t.manualHint}</small>
      </span>
    </div>
  );
}

export function FeatureArt({
  feature,
  locale,
}: {
  feature: Feature;
  locale: AppLocale;
}) {
  const t = copy[locale];
  return (
    <div className={`inside-art inside-art--${feature}`} aria-hidden="true">
      {feature === "forecast" && <PreviewChart locale={locale} />}
      {feature === "excel" && (
        <>
          <PreviewControl locale={locale} kind="upload" />
          <div className="inside-excel-meta">
            <span className="inside-file-format" dir="ltr">
              .xlsx
            </span>
            <span>
              {t.file}
              <small>{t.review}</small>
            </span>
          </div>
        </>
      )}
      {feature === "manual" && (
        <>
          <PreviewControl locale={locale} kind="manual" />
          <div className="inside-art-pair">
            <div className="inside-preview-field">
              <span>{t.recordedBalance}</span>
              <strong dir="ltr">SAR 200,000</strong>
            </div>
            <div className="inside-preview-field">
              <span>{t.reserve}</span>
              <strong dir="ltr">SAR 100,000</strong>
            </div>
          </div>
        </>
      )}
      {feature === "balance" && (
        <>
          <div className="inside-demo-metric inside-demo-metric--main">
            <span>{t.lastBalance}</span>
            <strong dir="ltr">SAR 200,000</strong>
          </div>
          <div className="inside-art-pair">
            <div className="inside-demo-metric">
              <span>{t.reserve}</span>
              <strong dir="ltr">SAR 100,000</strong>
            </div>
            <div className="inside-demo-metric">
              <span>{t.lowestBalance}</span>
              <strong dir="ltr">SAR 125,000</strong>
            </div>
          </div>
        </>
      )}
      {feature === "compare" && (
        <>
          <div className="inside-art-pair inside-compare-values">
            <div>
              <span>{t.testedPlan}</span>
              <strong dir="ltr">SAR 58,000</strong>
              <small>{t.testedDate}</small>
            </div>
            <div>
              <span>{t.alternativePlan}</span>
              <strong dir="ltr">SAR 108,000</strong>
              <small>{t.alternativeDate}</small>
            </div>
          </div>
          <Image
            className="inside-tanks-art"
            src={`/inside-fintwin/${locale}-tanks.webp`}
            alt=""
            width={1437}
            height={453}
            unoptimized
          />
        </>
      )}
    </div>
  );
}
