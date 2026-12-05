import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { AppLocale } from "@/app/locales";
import { copy, nearestOrdinal, poseMs, rotationMs, wrap } from "./inside/copy";
import { FeatureDeck } from "./inside/deck";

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

  function showCard(offset: number) {
    if (performance.now() < ignoreClickUntil.current) return;
    setOrdinal((value) => value + (offset || 1));
  }

  function selectCard(index: number) {
    window.clearTimeout(rotationTimer.current);
    setOrdinal((value) => nearestOrdinal(value, index));
    setDwellRevision((value) => value + 1);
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
      <FeatureDeck
        locale={locale}
        copy={t}
        ordinal={ordinal}
        from={from}
        base={base}
        moving={moving}
        rotating={rotating}
        stage={stage}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={cancelPointer}
        onKeyboardFocus={setKeyboardFocused}
        onShow={showCard}
        onSelect={selectCard}
      />
    </div>
  );
}
