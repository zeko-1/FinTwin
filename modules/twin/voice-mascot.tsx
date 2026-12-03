"use client";

import dynamic from "next/dynamic";
import {
  Component,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from "react";

const FinDropletCanvas = dynamic(() => import("./fin-droplet-canvas"), {
  ssr: false,
});
const FIN_READY_TIMEOUT_MS = 8_000;
type Phase = "waiting" | "loading" | "ready" | "fallback";

function canRenderFin() {
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const context = canvas.getContext("webgl2", {
      powerPreference: "low-power",
    });
    if (!context || context.isContextLost()) return false;
    context.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

class FinBoundary extends Component<
  { children: ReactNode; onUnavailable: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    this.props.onUnavailable();
  }

  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function VoiceMascot({ listening }: { listening: boolean }) {
  const art = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0, inside: false });
  const attempted = useRef(false);
  const [phase, setPhase] = useState<Phase>("waiting");
  const [visible, setVisible] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(true);
  const onReady = useCallback(
    () => setPhase((current) => (current === "loading" ? "ready" : current)),
    [],
  );
  const onUnavailable = useCallback(() => setPhase("fallback"), []);

  useEffect(() => {
    const element = art.current;
    if (!element) return;
    const control = element.parentElement;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const canObserve = typeof IntersectionObserver === "function";
    let intersecting = !canObserve;
    const syncMotion = () => setReducedMotion(motion.matches);
    const syncVisibility = () => {
      const current = intersecting && !document.hidden;
      setVisible(current);
      if (!current) pointer.current.inside = false;
      if (current && !attempted.current) {
        attempted.current = true;
        setPhase(canRenderFin() ? "loading" : "fallback");
      }
    };
    const observer = canObserve
      ? new IntersectionObserver(([entry]) => {
          intersecting = entry?.isIntersecting ?? false;
          syncVisibility();
        })
      : undefined;

    function move(event: PointerEvent) {
      if (event.pointerType === "touch") return;
      const bounds = element?.getBoundingClientRect();
      if (!bounds?.width || !bounds.height) return;
      const x = (event.clientX - bounds.left) / bounds.width;
      const y = (event.clientY - bounds.top) / bounds.height;
      pointer.current = {
        x: Math.max(-1, Math.min(1, x * 2 - 1)),
        y: Math.max(-1, Math.min(1, 1 - y * 2)),
        inside: x >= 0 && x <= 1 && y >= 0 && y <= 1,
      };
    }
    function leave() {
      pointer.current.inside = false;
    }

    syncMotion();
    motion.addEventListener("change", syncMotion);
    document.addEventListener("visibilitychange", syncVisibility);
    observer?.observe(element);
    if (!observer) syncVisibility();
    control?.addEventListener("pointermove", move, { passive: true });
    control?.addEventListener("pointerleave", leave, { passive: true });
    element.addEventListener("webglcontextlost", onUnavailable, true);
    return () => {
      motion.removeEventListener("change", syncMotion);
      document.removeEventListener("visibilitychange", syncVisibility);
      observer?.disconnect();
      control?.removeEventListener("pointermove", move);
      control?.removeEventListener("pointerleave", leave);
      element.removeEventListener("webglcontextlost", onUnavailable, true);
    };
  }, [onUnavailable]);

  useEffect(() => {
    if (phase !== "loading" || !visible) return;
    const timer = window.setTimeout(onUnavailable, FIN_READY_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [onUnavailable, phase, visible]);

  return (
    <div
      className="lab-voice-art"
      aria-hidden="true"
      ref={art}
      data-fin-ready={phase === "ready"}
      data-fin-listening={listening}
      data-fin-visible={visible}
    >
      <FinSilhouette />
      {(phase === "loading" || phase === "ready") && (
        <div className="lab-voice-live">
          <FinBoundary onUnavailable={onUnavailable}>
            <FinDropletCanvas
              {...{
                pointer,
                listening,
                reducedMotion,
                visible,
                onReady,
                onUnavailable,
              }}
            />
          </FinBoundary>
        </div>
      )}
    </div>
  );
}

function FinSilhouette() {
  const id = useId();
  const fill = `url(#${id}-fill)`;
  const blush = `url(#${id}-blush)`;
  const rim = `url(#${id}-rim)`;
  const shadow = `url(#${id}-shadow)`;
  const silhouette =
    "M59 7C65 8 65 17 70 26C75 34 83 40 86 51C91 65 80 76 65 78C49 81 28 76 22 66C16 56 22 45 30 37C39 29 43 19 49 12C52 8 56 6 59 7Z";

  return (
    <svg
      className="lab-voice-mascot"
      viewBox="0 0 104 86"
      width={104}
      height={86}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}-fill`} x1=".19" y1=".13" x2=".84" y2=".93">
          <stop stopColor="#f7f3ff" />
          <stop offset=".43" stopColor="#e6eeff" />
          <stop offset=".84" stopColor="#b5edf3" />
          <stop offset="1" stopColor="#7fc7e3" />
        </linearGradient>
        <radialGradient id={`${id}-blush`} cx=".29" cy=".64" r=".47">
          <stop stopColor="#f8b7c6" stopOpacity=".64" />
          <stop offset="1" stopColor="#ffdbe5" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-rim`} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".96" />
          <stop offset=".53" stopColor="#e8f1ff" stopOpacity=".88" />
          <stop offset="1" stopColor="#3689ad" stopOpacity=".70" />
        </linearGradient>
        <radialGradient id={`${id}-shadow`}>
          <stop stopColor="#1c567b" stopOpacity=".24" />
          <stop offset="1" stopColor="#1c567b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="54" cy="80" rx="31" ry="4.3" fill={shadow} />
      <g className="lab-voice-mascot-body">
        <path d={silhouette} fill={fill} stroke={rim} strokeWidth="1.15" />
        <path d={silhouette} fill={blush} />
        <path
          d="M35 39C41 33 47 22 51 17"
          fill="none"
          stroke="#fff"
          strokeWidth="2.8"
          strokeOpacity=".71"
          strokeLinecap="round"
        />
        <g className="lab-voice-mascot-eyes" fill="#0e252d">
          <ellipse cx="46" cy="46" rx="3.85" ry="5.15" />
          <ellipse cx="63" cy="45" rx="3.85" ry="5.15" />
        </g>
      </g>
    </svg>
  );
}
