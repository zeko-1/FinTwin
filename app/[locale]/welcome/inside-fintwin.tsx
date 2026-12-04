import Image from "next/image";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { AppLocale } from "@/app/locales";

const slides = ["forecast", "excel", "manual", "balance", "compare"] as const;
type Feature = (typeof slides)[number];

const copy = {
  ar: {
    heading: "داخل",
    description: "تصفّح أهم الأدوات من أول إدخال البيانات إلى مقارنة القرار",
    gallery: "معرض شاشات FinTwin",
    pagination: "اختر بطاقة",
    show: "اعرض",
    next: "اعرض اللقطة التالية",
    file: "يدعم ملفات إكسل",
    review: "راجع الاستيراد قبل التأكيد",
    upload: "رفع Excel",
    uploadHint: "اختر ملف إكسل أو اسحبه هنا",
    manual: "إدخال يدوي",
    manualHint: "أدخل الرصيد وأضف التحصيلات والمدفوعات",
    recordedBalance: "الرصيد الحالي",
    forecast: "رصيد نهاية الشهر",
    projectedApril: "أبريل 2025",
    lastBalance: "آخر رصيد مسجّل",
    reserve: "حد الاحتياطي",
    lowestBalance: "أدنى رصيد متوقع",
    testedPlan: "الخطة المختبرة",
    alternativePlan: "الشراء في الشهر 3",
    testedDate: "مايو 2025 · أقل من الاحتياطي",
    alternativeDate: "مايو 2025",
    features: {
      forecast: [
        "توقعات السيولة",
        "تابع رصيد نهاية كل شهر واعرف متى يقترب من الاحتياطي",
      ],
      excel: ["رفع ملف إكسل", "ارفع حركاتك من ملف إكسل وراجعها قبل اعتمادها"],
      manual: [
        "إدخال يدوي",
        "أدخل رصيدك وحد الاحتياطي وأضف تحصيلاتك ومدفوعاتك",
      ],
      balance: [
        "الرصيد والاحتياطي",
        "شوف رصيدك اليوم وأدنى رصيد متوقع جنب حد الاحتياطي",
      ],
      compare: [
        "مقارنة الخطط",
        "شوف الفرق بين الشراء الآن وتأجيله قبل ما تلتزم",
      ],
    },
  },
  en: {
    heading: "Inside",
    description:
      "Explore the key tools from importing data to comparing a decision",
    gallery: "FinTwin screen gallery",
    pagination: "Choose a card",
    show: "Show",
    next: "Show the next preview",
    file: "Excel files supported",
    review: "Review the import before confirming",
    upload: "Upload Excel",
    uploadHint: "Choose an Excel file or drop it here",
    manual: "Manual entry",
    manualHint: "Enter the balance and add receipts and payments",
    recordedBalance: "Current balance",
    forecast: "Month-end balance",
    projectedApril: "April 2025",
    lastBalance: "Last recorded balance",
    reserve: "Cash reserve",
    lowestBalance: "Lowest projected balance",
    testedPlan: "Tested plan",
    alternativePlan: "Buy in month 3",
    testedDate: "May 2025 · Below the reserve",
    alternativeDate: "May 2025",
    features: {
      forecast: [
        "Cash forecast",
        "Track month-end balances and see when cash nears your reserve",
      ],
      excel: [
        "Excel upload",
        "Import cash movements from Excel and review them before saving",
      ],
      manual: [
        "Manual entry",
        "Enter a balance and reserve then add receipts and payments",
      ],
      balance: [
        "Balance and reserve",
        "Compare today’s balance and the lowest projection with your reserve",
      ],
      compare: [
        "Plan comparison",
        "See how buying now compares with waiting before you commit",
      ],
    },
  },
} as const;

// Month-end balances from the fictional distributor's baseline, in thousands of SAR.
const demoForecast = [125, 140, 245, 260, 275, 290];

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

function FeatureArt({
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

const rotationMs = 4_000;
const poseMs = 940;
// The invisible spare cards let the fan wrap without sending any card across
// the foreground. An ordinal stays attached to the same card for its lifetime.
const spareRadius = 4;
const allOffsets = Array.from(
  { length: spareRadius * 2 + 1 },
  (_, i) => i - spareRadius,
);
const clickOffsets = [-2, -1, 0, 1, 2] as const;
const wrap = (ordinal: number) =>
  ((ordinal % slides.length) + slides.length) % slides.length;
const featureAt = (ordinal: number) => slides[wrap(ordinal)];

function nearestOrdinal(current: number, target: number) {
  const half = Math.floor(slides.length / 2);
  return current + wrap(target - wrap(current) + half) - half;
}

export function InsideFinTwin({
  locale,
  active,
}: {
  locale: AppLocale;
  active: boolean;
}) {
  const t = copy[locale];
  const [position, setPosition] = useState<{
    ordinal: number;
    from: number;
    base: 0 | 1;
    moving: boolean;
    pending: number | null;
  }>({
    ordinal: 0,
    from: 0,
    base: 0,
    moving: false,
    pending: null,
  });
  const { ordinal, from, base, moving } = position;
  const setOrdinal = useCallback((change: (value: number) => number) => {
    setPosition((current) => {
      const next = change(current.pending ?? current.ordinal);
      if (current.moving) {
        const pending = wrap(next) === wrap(current.ordinal) ? null : next;
        return pending === current.pending ? current : { ...current, pending };
      }
      return next === current.ordinal
        ? current
        : { ...current, ordinal: next, from: current.ordinal, moving: true };
    });
  }, []);
  const [keyboardFocused, setKeyboardFocused] = useState(false);
  const [pointerActive, setPointerActive] = useState(false);
  const [dwellRevision, setDwellRevision] = useState(0);
  const [motionAllowed, setMotionAllowed] = useState(false);
  const [visible, setVisible] = useState(true);
  const stage = useRef<HTMLDivElement>(null);
  const rotationTimer = useRef<number | undefined>(undefined);
  const gesture = useRef<{ x: number; y: number; id: number } | null>(null);
  const ignoreClickUntil = useRef(0);
  const rotating =
    motionAllowed && visible && active && !keyboardFocused && !pointerActive;

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setMotionAllowed(!query.matches);
      setVisible(!document.hidden);
    };
    const initial = requestAnimationFrame(sync);
    query.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      cancelAnimationFrame(initial);
      query.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  useEffect(() => {
    if (!rotating) return;
    const timer = window.setTimeout(
      () => setOrdinal((value) => value + 1),
      rotationMs,
    );
    rotationTimer.current = timer;
    return () => window.clearTimeout(timer);
  }, [dwellRevision, ordinal, rotating, setOrdinal]);

  useLayoutEffect(() => {
    if (!moving) return;
    const lanes =
      stage.current?.querySelectorAll<HTMLElement>(".inside-deck-layer");
    const incoming = base === 0 ? 1 : 0;
    const animate = active && motionAllowed;
    const compact = window.matchMedia("(max-width: 729px)").matches;
    // Both decks have the same poses. Their paint order stays fixed while the
    // two planes dissolve. No individual card changes rank while visible.
    const opacity = {
      delay: 125,
      duration: 615,
      easing: "ease-in-out",
      fill: "both",
    } as const;
    const outgoingFade = animate
      ? lanes?.[base]?.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          compact ? { ...opacity, delay: 0, duration: 340 } : opacity,
        )
      : undefined;
    const incomingFade = animate
      ? lanes?.[incoming]?.animate(
          [{ opacity: 0 }, { opacity: 1 }],
          compact ? { ...opacity, delay: 270, duration: 575 } : opacity,
        )
      : undefined;
    const settle = window.setTimeout(
      () => {
        setPosition((current) => {
          if (!current.moving || current.ordinal !== ordinal) return current;
          const next =
            current.pending === null
              ? current.ordinal
              : nearestOrdinal(current.ordinal, wrap(current.pending));
          return {
            ordinal: next,
            from: current.ordinal,
            base: incoming,
            moving: next !== current.ordinal,
            pending: null,
          };
        });
      },
      animate ? poseMs + 25 : 0,
    );
    return () => {
      window.clearTimeout(settle);
      outgoingFade?.cancel();
      incomingFade?.cancel();
    };
  }, [active, base, motionAllowed, moving, ordinal]);

  useEffect(() => {
    const el = stage.current;
    if (!el || !active) return;
    let distance = 0;
    let lastInput = 0;
    let changed = false;
    const onWheel = (event: WheelEvent) => {
      if (
        event.ctrlKey ||
        event.metaKey ||
        Math.abs(event.deltaX) <= Math.abs(event.deltaY)
      )
        return;
      if (event.cancelable) event.preventDefault();
      const now = performance.now();
      if (now - lastInput > 175) {
        distance = 0;
        changed = false;
      }
      lastInput = now;
      if (changed) return;
      distance +=
        event.deltaX *
        (event.deltaMode === 1
          ? 16
          : event.deltaMode === 2
            ? el.clientWidth
            : 1);
      if (Math.abs(distance) < 46) return;
      changed = true;
      const forward = locale === "ar" ? distance < 0 : distance > 0;
      setOrdinal((value) => value + (forward ? 1 : -1));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [active, locale, setOrdinal]);

  function focusFront() {
    requestAnimationFrame(() =>
      stage.current
        ?.querySelector<HTMLButtonElement>('.inside-card-hit[data-hit="0"]')
        ?.focus({ preventScroll: true }),
    );
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const forward =
      event.key === (locale === "ar" ? "ArrowLeft" : "ArrowRight");
    setOrdinal((value) => value + (forward ? 1 : -1));
    if (!(
      event.target instanceof Element && event.target.closest(".inside-dots")
    ))
      focusFront();
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    window.clearTimeout(rotationTimer.current);
    setKeyboardFocused(false);
    setPointerActive(true);
    gesture.current = {
      x: event.clientX,
      y: event.clientY,
      id: event.pointerId,
    };
  }

  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || event.pointerId !== start.id) return;
    gesture.current = null;
    setPointerActive(false);
    const dx = event.clientX - start.x;
    if (
      Math.abs(dx) < 34 ||
      Math.abs(dx) <= Math.abs(event.clientY - start.y) * 1.4
    )
      return;
    ignoreClickUntil.current = performance.now() + 350;
    const forward = locale === "ar" ? dx > 0 : dx < 0;
    setOrdinal((value) => value + (forward ? 1 : -1));
  }

  function cancelPointer() {
    gesture.current = null;
    setPointerActive(false);
  }

  return (
    <div className="landing-inside-inner">
      <div className="landing-inside-intro">
        <h2 id="landing-inside-title" tabIndex={-1}>
          {t.heading}{" "}
          <bdi className="ft-wordmark-lettering" lang="en">
            FinTwin
          </bdi>
        </h2>
        <p>{t.description}</p>
      </div>
      <div className="inside-fan">
        <div
          ref={stage}
          className="inside-stage"
          role="region"
          aria-label={t.gallery}
          aria-live={rotating ? "off" : "polite"}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={cancelPointer}
          onPointerLeave={cancelPointer}
          onFocusCapture={(event) =>
            setKeyboardFocused(event.target.matches(":focus-visible"))
          }
          onBlurCapture={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget))
              setKeyboardFocused(false);
          }}
        >
          {([0, 1] as const).map((layer) => {
            const paintCenter = layer === base ? from : ordinal;
            const announced = layer === (moving ? 1 - base : base);
            return (
              <div
                className="inside-deck-layer"
                key={layer}
                data-base={layer === base}
                aria-hidden={!announced}
              >
                {allOffsets.map((offset) => {
                  const cardOrdinal = ordinal + offset;
                  const feature = featureAt(cardOrdinal);
                  const [title, detail] = t.features[feature];
                  const depth = Math.abs(offset);
                  const front = depth === 0;
                  const shown = depth <= 2;
                  return (
                    <article
                      key={cardOrdinal}
                      className="inside-card"
                      data-slot={offset}
                      data-feature={feature}
                      data-front={front}
                      data-show-copy={cardOrdinal === paintCenter}
                      data-shown={shown}
                      data-entering={shown && Math.abs(cardOrdinal - from) > 2}
                      inert={!shown}
                      style={
                        {
                          "--deck-offset": offset,
                          "--deck-depth": depth,
                          "--deck-rank": Math.max(
                            0,
                            6 - Math.abs(cardOrdinal - paintCenter),
                          ),
                        } as CSSProperties
                      }
                    >
                      <div className="inside-card-surface">
                        <div className="inside-card-main" aria-hidden={!front}>
                          <FeatureArt feature={feature} locale={locale} />
                          <div className="inside-card-caption">
                            <h3>{title}</h3>
                            <p>{detail}</p>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            );
          })}
          <div className="inside-hit-map">
            {clickOffsets.map((offset) => {
              const showFeature = featureAt(ordinal + offset);
              return (
                <button
                  key={offset}
                  className="inside-card-hit"
                  data-hit={offset}
                  type="button"
                  tabIndex={offset === 0 ? 0 : -1}
                  aria-label={
                    offset === 0
                      ? t.next
                      : `${t.show} ${t.features[showFeature][0]}`
                  }
                  onClick={() => {
                    if (performance.now() < ignoreClickUntil.current) return;
                    setOrdinal((value) => value + (offset || 1));
                  }}
                />
              );
            })}
          </div>
        </div>
      </div>
      <div
        className="inside-dots"
        role="group"
        aria-label={t.pagination}
        onKeyDown={onKeyDown}
      >
        {slides.map((feature, i) => (
          <button
            key={feature}
            type="button"
            aria-label={`${t.show} ${t.features[feature][0]}`}
            aria-current={wrap(ordinal) === i ? "true" : undefined}
            onClick={() => {
              window.clearTimeout(rotationTimer.current);
              setOrdinal((value) => nearestOrdinal(value, i));
              setDwellRevision((value) => value + 1);
            }}
          />
        ))}
      </div>
    </div>
  );
}
