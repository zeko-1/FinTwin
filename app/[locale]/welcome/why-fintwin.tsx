import Image from "next/image";
import type { AppLocale } from "@/app/locales";
import { LandingGlassCard } from "./how-it-works";

const copy = {
  ar: {
    heading: "لماذا نحن؟",
    intro: "توقّع السيولة واختبر قرارك قبل ما تلتزم فيه",
    source: "ميزات Dryrun من موقعها الرسمي",
    rows: [
      [
        "البدء بالبيانات",
        "إكسل أو إدخال يدوي بدون ربط محاسبي",
        "بيانات محاسبية مع استيراد الجداول وإدخال الافتراضات",
      ],
      [
        "اختبار القرار",
        "جرّب الشراء أو التوظيف أو تأخّر التحصيل في مختبر السيولة",
        "قارن عدة سيناريوهات للتدفقات النقدية جنبًا إلى جنب",
      ],
      [
        "توقيت الشراء",
        "يقترح أقرب شهر للشراء يحافظ على الاحتياطي مع تثبيت الالتزامات",
        "يعرض أثر تعديل مواعيد التحصيل والدفع على السيولة",
      ],
      [
        "مشاركة النتيجة",
        "تقرير PDF بالعربي يلخّص القرار والافتراضات",
        "تصدير تقارير التدفقات النقدية بصيغة PDF أو CSV",
      ],
    ],
  },
  en: {
    heading: "Why us?",
    intro: "Forecast your cash and test the decision before you commit",
    source: "Dryrun features from its official website",
    rows: [
      [
        "Getting started",
        "Start with Excel or manual entry",
        "Link accounts or upload spreadsheets",
      ],
      [
        "Decision testing",
        "Test purchases, hires or late payments",
        "Compare cash flow scenarios side by side",
      ],
      [
        "Purchase timing",
        "Find when you can buy and protect your reserve",
        "See how new payment dates affect cash",
      ],
      [
        "Sharing results",
        "Arabic PDF with the decision and assumptions",
        "Export cash flow reports as PDF or CSV",
      ],
    ],
  },
} as const;

const icons = [
  <path key="data" d="M4 6h16v12H4zM4 10h16M9 10v8m5-8v8" />,
  <path
    key="scenarios"
    d="M5 12h5m0 0c3.2 0 2.9-6 6-6h3m-3-3 3 3-3 3m-6 3c3.2 0 2.9 6 6 6h3m-3-3 3 3-3 3"
  />,
  <path
    key="timing"
    d="M6 5h12a2 2 0 0 1 2 2v12H4V7a2 2 0 0 1 2-2Zm-2 4h16M8 3v4m8-4v4m-7 7 2 2 4-4"
  />,
  <path key="report" d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6" />,
];

export function WhyFinTwin({ locale }: { locale: AppLocale }) {
  const t = copy[locale];

  return (
    <div className="landing-how-inner landing-why">
      <div className="landing-how-intro">
        <h2 id="landing-why-title" tabIndex={-1}>
          {t.heading}
        </h2>
        <p className="landing-how-description">{t.intro}</p>
      </div>
      <ul className="landing-steps why-cards">
        {(["fintwin", "dryrun"] as const).map((brand) => (
          <LandingGlassCard key={brand}>
            <div className="landing-step-copy why-content" data-brand={brand}>
              <h3 className="why-brand">
                {brand === "fintwin" ? (
                  <bdi lang="en" className="brand-text ft-wordmark-lettering">
                    FinTwin
                  </bdi>
                ) : (
                  <a
                    href="https://www.dryrun.com/features"
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t.source}
                    className="why-dryrun-logo"
                  >
                    <Image
                      src="/why-us/dryrun-logo.webp"
                      width={231}
                      height={51}
                      alt="Dryrun"
                      unoptimized
                    />
                  </a>
                )}
              </h3>
              <ul className="why-rows">
                {t.rows.map(([label, finTwin, dryrun], i) => (
                  <li key={label} className="why-row">
                    <svg
                      className="why-row-icon"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.55"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      {icons[i]}
                    </svg>
                    <div>
                      <h4>{label}</h4>
                      <p>{brand === "fintwin" ? finTwin : dryrun}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </LandingGlassCard>
        ))}
      </ul>
    </div>
  );
}
