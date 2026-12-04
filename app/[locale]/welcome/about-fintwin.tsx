import type { AppLocale } from "@/app/locales";
import { LandingGlassCard } from "./how-it-works";

const copy = {
  ar: {
    heading: "عن",
    description: "مختبر سيولة صُمّم لأصحاب المنشآت السعودية",
    cards: [
      [
        "رسالتنا",
        "نخلي أثر القرارات المالية على سيولة منشأتك واضح قبل ما تلتزم فيها",
      ],
      [
        "كيف نساعدك",
        "جرّب الشراء أو التوظيف أو تأخّر التحصيل وقارن أثر كل خيار على احتياطك",
      ],
      [
        "التزامنا",
        "بياناتك الأصلية ما تتغيّر بالمحاكاة والقرار النهائي يبقى بيدك",
      ],
    ],
  },
  en: {
    heading: "About",
    description: "A cash lab built for Saudi small businesses",
    cards: [
      [
        "Our mission",
        "Make the cash impact of business decisions clear before you commit",
      ],
      [
        "How we help",
        "Test a purchase or hire or a late payment and compare the effect on your reserve",
      ],
      [
        "Our commitment",
        "Simulations leave your original data unchanged and the final decision is yours",
      ],
    ],
  },
} as const;

const symbols = [
  <path
    key="layers"
    d="m2 8 10-4 10 4-10 4-10-4Zm0 5 10 4 10-4M2 18l10 4 10-4"
  />,
  <path key="bolt" d="M13.4 2.7 4 14h6.8l-1 7.3L20 10h-7l.4-7.3Z" />,
  <path
    key="shield"
    d="M12 3c2.4 1.9 5.6 3.2 8.3 3.7v5.1c0 4.1-3.2 7.9-8.3 10.2-5.1-2.3-8.3-6.1-8.3-10.2V6.7C6.4 6.2 9.6 4.9 12 3Zm-3.2 9.3 2.2 2.3 4.6-4.8"
  />,
];

export function AboutFinTwin({
  locale,
  label,
}: {
  locale: AppLocale;
  label: string;
}) {
  const t = copy[locale];
  return (
    <div className="landing-how-inner landing-about">
      <div className="landing-how-intro">
        <p className="landing-how-kicker">{label}</p>
        <h2 id="landing-about-title" tabIndex={-1}>
          {t.heading}{" "}
          <bdi lang="en" className="ft-wordmark-lettering">
            FinTwin
          </bdi>
        </h2>
        <p className="landing-how-description">{t.description}</p>
      </div>
      <ul className="landing-steps">
        {t.cards.map(([title, detail], i) => (
          <LandingGlassCard key={title}>
            <svg
              className="landing-about-icon"
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth=".95"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              {symbols[i]}
            </svg>
            <div className="landing-step-copy">
              <h3>{title}</h3>
              <p>{detail}</p>
            </div>
          </LandingGlassCard>
        ))}
      </ul>
    </div>
  );
}
