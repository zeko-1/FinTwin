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
  const silhouette = `M60 7
    C69 6 78 14 80 24 C83 34 82 43 79 49 C77 54 78 58 82 58
    C87 58 88 54 92 56 C98 59 101 66 98 73 C94 82 80 84 68 82
    C56 81 52 76 46 76 C41 76 38 84 32 84 C24 84 19 78 21 70
    C22 64 29 57 25 53 C22 49 19 54 15 55 C8 58 3 53 6 46
    C8 39 17 29 24 25 C30 22 35 23 39 25 C43 27 47 18 51 13
    C54 10 57 7 60 7 Z`;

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
          <stop stopColor="#faf7ff" />
          <stop offset=".43" stopColor="#e6ebff" />
          <stop offset=".78" stopColor="#b9edf0" />
          <stop offset="1" stopColor="#8ad5e6" />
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
      <ellipse cx="55" cy="81" rx="39" ry="4.3" fill={shadow} />
      <g className="lab-voice-mascot-body">
        <path
          className="lab-voice-mascot-outline"
          d={silhouette}
          fill={fill}
          stroke={rim}
          strokeWidth="1.15"
        />
        <path
          className="lab-voice-mascot-outline"
          d={silhouette}
          fill={blush}
        />
        <path
          d="M44 29C48 24 53 15 58 13"
          fill="none"
          stroke="#fff"
          strokeWidth="2.3"
          strokeOpacity=".71"
          strokeLinecap="round"
        />
        <path
          d="M69 77C78 78 88 76 93 70"
          fill="none"
          stroke="#f4fdff"
          strokeWidth="1.55"
          strokeOpacity=".62"
          strokeLinecap="round"
        />
        <g className="lab-voice-mascot-eyes" fill="#0e252d">
          <ellipse cx="54.2" cy="36" rx="3.72" ry="5.17" />
          <ellipse cx="67.1" cy="35" rx="3.65" ry="4.91" />
        </g>
      </g>
    </svg>
  );
}
