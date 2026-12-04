import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import type { AppLocale } from "@/app/locales";

const copy = {
  ar: {
    heading: ["من بياناتك إلى", "قرار أوضح"],
    description: "شوف أثر القرار على سيولة منشأتك قبل الالتزام",
    steps: [
      {
        title: "أضف بيانات شركتك",
        detail: "أدخل رصيدك وتحصيلاتك ومدفوعاتك يدويًا أو ارفع ملف إكسل",
      },
      {
        title: "جرّب قرارك",
        detail: "اختبر شراء معدات أو توظيف أو تأخر دفعة في مختبر السيولة",
      },
      {
        title: "قارن واختر",
        detail:
          "شوف أي خيار يحافظ على احتياطك خلال ستة أشهر واحفظ النتيجة كتقرير PDF",
      },
    ],
  },
  en: {
    heading: ["From cash data", "to decisions"],
    description: "See the impact on cash before you commit",
    steps: [
      {
        title: "Add company data",
        detail: "Enter your cash flows or upload an Excel file",
      },
      {
        title: "Test a decision",
        detail: "Test a purchase or a hire or a delayed payment in Cash Lab",
      },
      {
        title: "Compare options",
        detail: "Find a plan that protects your cash reserve and save a PDF",
      },
    ],
  },
} satisfies Record<
  AppLocale,
  {
    heading: readonly [string, string];
    description: string;
    steps: ReadonlyArray<{ title: string; detail: string }>;
  }
>;

export function LandingGlassCard({ children }: { children: ReactNode }) {
  const plane = useRef<HTMLDivElement>(null);
  const light = useRef<HTMLSpanElement>(null);
  const pulse = useRef<Animation | null>(null);
  const frame = useRef<number | undefined>(undefined);
  const preference = useRef<MediaQueryList | undefined>(undefined);

  function reset() {
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = undefined;
    plane.current?.style.removeProperty("transform");
  }

  useEffect(() => {
    const motion = window.matchMedia(
      "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)",
    );
    preference.current = motion;
    motion.addEventListener("change", reset);
    return () => {
      motion.removeEventListener("change", reset);
      pulse.current?.cancel();
      reset();
    };
  }, []);

  function paint(
    target: HTMLLIElement,
    clientX: number,
    clientY: number,
    rotate: boolean,
  ) {
    const { left, top, width, height } = target.getBoundingClientRect();
    if (!width || !height) return;
    const x = Math.max(0, Math.min(width, clientX - left));
    const y = Math.max(0, Math.min(height, clientY - top));
    if (light.current)
      light.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    if (rotate && plane.current)
      plane.current.style.transform = `rotateX(${(y / height - 0.5) * -12}deg) rotateY(${(x / width - 0.5) * 14}deg)`;
  }

  function track(event: PointerEvent<HTMLLIElement>) {
    if (event.pointerType !== "mouse" || !preference.current?.matches) return;
    const { clientX, clientY, currentTarget } = event;
    if (frame.current !== undefined) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = undefined;
      paint(currentTarget, clientX, clientY, true);
    });
  }

  function press(event: PointerEvent<HTMLLIElement>) {
    if (event.button !== 0 || !light.current) return;
    paint(event.currentTarget, event.clientX, event.clientY, false);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const resting = event.pointerType === "mouse" ? 0.64 : 0;
    pulse.current?.cancel();
    pulse.current = light.current.animate(
      [
        { opacity: resting },
        { opacity: 1, offset: 0.22 },
        { opacity: resting },
      ],
      { duration: 520, easing: "ease-out" },
    );
  }

  return (
    <li
      className="landing-step"
      onPointerEnter={track}
      onPointerMove={track}
      onPointerDown={press}
      onPointerLeave={reset}
      onPointerCancel={reset}
    >
      <div ref={plane} className="landing-step-plane">
        <span className="landing-step-glow" aria-hidden="true">
          <span ref={light} className="landing-step-light" />
        </span>
        {children}
      </div>
    </li>
  );
}

export function HowItWorks({
  locale,
  label,
}: {
  locale: AppLocale;
  label: string;
}) {
  const { heading, description, steps } = copy[locale];

  return (
    <div className="landing-how-inner">
      <div className="landing-how-intro">
        <p className="landing-how-kicker">{label}</p>
        <h2 id="landing-how-title" tabIndex={-1}>
          {heading[0]}{" "}
          <span className="landing-how-title-end">{heading[1]}</span>
        </h2>
        <p className="landing-how-description">{description}</p>
      </div>
      <ol className="landing-steps">
        {steps.map((step, i) => (
          <LandingGlassCard key={step.title}>
            <span className="landing-step-number" aria-hidden="true" dir="ltr">
              0{i + 1}
            </span>
            <div className="landing-step-copy">
              <h3>{step.title}</h3>
              <p>{step.detail}</p>
            </div>
          </LandingGlassCard>
        ))}
      </ol>
    </div>
  );
}
