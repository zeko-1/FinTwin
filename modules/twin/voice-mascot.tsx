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
  const [documentVisible, setDocumentVisible] = useState(false);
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
      const pageVisible = !document.hidden;
      const inView = intersecting && pageVisible;
      setDocumentVisible(pageVisible);
      setVisible(inView);
      if (!inView) pointer.current.inside = false;
      // Warm the renderer after hydration without waiting for an intersection.
      if (pageVisible && !attempted.current) {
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
      if (element?.dataset.finPhase === "fallback" && !motion.matches) {
        const point = pointer.current;
        element.style.transform = point.inside
          ? `perspective(260px) rotateX(${point.y * -11}deg) rotateY(${point.x * 15}deg)`
          : "";
      }
    }
    function leave() {
      pointer.current.inside = false;
      if (element) element.style.transform = "";
    }

    syncMotion();
    motion.addEventListener("change", syncMotion);
    document.addEventListener("visibilitychange", syncVisibility);
    observer?.observe(element);
    syncVisibility();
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
    if (phase !== "loading" || !documentVisible) return;
    const timer = window.setTimeout(onUnavailable, FIN_READY_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [documentVisible, onUnavailable, phase]);

  return (
    <div
      className="lab-voice-art"
      aria-hidden="true"
      ref={art}
      data-fin-phase={phase}
      data-fin-ready={phase === "ready"}
      data-fin-listening={listening}
      data-fin-visible={visible}
    >
      {phase === "fallback" && <FinSilhouette />}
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

export function FinSilhouette() {
  const id = useId();
  const fill = `url(#${id}-fill)`;
  const pearl = `url(#${id}-pearl)`;
  const pool = `url(#${id}-pool)`;
  const fold = `url(#${id}-fold)`;
  const bevel = `url(#${id}-bevel)`;
  const rim = `url(#${id}-rim)`;
  const glint = `url(#${id}-glint)`;
  const eye = `url(#${id}-eye)`;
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
        <clipPath id={`${id}-silhouette`}>
          <path className="lab-voice-mascot-outline" d={silhouette} />
        </clipPath>
        <linearGradient id={`${id}-fill`} x1=".08" y1=".29" x2=".94" y2=".68">
          <stop stopColor="#b89177" />
          <stop offset=".27" stopColor="#d9d7c7" />
          <stop offset=".51" stopColor="#e2f0e7" />
          <stop offset=".76" stopColor="#a4c8cf" />
          <stop offset="1" stopColor="#527b8e" />
        </linearGradient>
        <radialGradient id={`${id}-pearl`} cx=".61" cy=".27" r=".55">
          <stop stopColor="#fff" stopOpacity=".74" />
          <stop offset=".45" stopColor="#e6eaff" stopOpacity=".41" />
          <stop offset="1" stopColor="#e6eaff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-pool`} x1=".29" y1=".35" x2=".71" y2=".93">
          <stop offset=".21" stopColor="#a4eff9" stopOpacity="0" />
          <stop offset=".7" stopColor="#8de9ef" stopOpacity=".15" />
          <stop offset="1" stopColor="#4c7a79" stopOpacity=".62" />
        </linearGradient>
        <radialGradient id={`${id}-fold`} cx=".84" cy=".69" r=".34">
          <stop stopColor="#448aab" stopOpacity=".45" />
          <stop offset="1" stopColor="#75aec7" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-rim`} x1="0" x2="1" y1="0" y2="1">
          <stop stopColor="#fff" stopOpacity=".95" />
          <stop offset=".48" stopColor="#f1f6ff" stopOpacity=".96" />
          <stop offset="1" stopColor="#b8d0cf" stopOpacity=".79" />
        </linearGradient>
        <linearGradient id={`${id}-bevel`} x1=".13" y1=".19" x2=".86" y2=".93">
          <stop stopColor="#fff" stopOpacity=".94" />
          <stop offset=".35" stopColor="#c2aa93" stopOpacity=".54" />
          <stop offset=".67" stopColor="#81b4d5" stopOpacity=".51" />
          <stop offset="1" stopColor="#729598" stopOpacity=".61" />
        </linearGradient>
        <linearGradient id={`${id}-glint`} x1="0" x2="1" y1="1" y2="0">
          <stop stopColor="#fff" stopOpacity=".1" />
          <stop offset=".57" stopColor="#fff" stopOpacity=".89" />
          <stop offset="1" stopColor="#fff" stopOpacity=".33" />
        </linearGradient>
        <radialGradient id={`${id}-eye`} cx=".32" cy=".22" r=".77">
          <stop stopColor="#45695b" />
          <stop offset=".38" stopColor="#16212a" />
          <stop offset=".78" stopColor="#090e15" />
          <stop offset="1" stopColor="#223e57" />
        </radialGradient>
        <radialGradient id={`${id}-shadow`}>
          <stop stopColor="#1c567b" stopOpacity=".24" />
          <stop offset="1" stopColor="#1c567b" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="55" cy="81" rx="39" ry="4.3" fill={shadow} />
      <g className="lab-voice-mascot-body">
        <g clipPath={`url(#${id}-silhouette)`}>
          <g opacity=".59">
            <rect width="104" height="86" fill={fill} />
            <rect width="104" height="86" fill={pearl} />
            <rect width="104" height="86" fill={pool} />
            <rect width="104" height="86" fill={fold} />
          </g>
          <path
            className="lab-voice-mascot-outline"
            d={silhouette}
            fill="none"
            stroke={bevel}
            strokeWidth="7.2"
          />
          <path
            d="M12 47C17 37 24 30 32 30M47 25C52 17 58 11 65 12C71 13 75 18 77 24"
            fill="none"
            stroke={glint}
            strokeWidth="3.8"
            strokeLinecap="round"
          />
          <path
            d="M73 76C81 77 91 72 94 65M25 72C25 77 29 81 33 80"
            fill="none"
            stroke="#e9fdff"
            strokeWidth="2.8"
            strokeOpacity=".67"
            strokeLinecap="round"
          />
        </g>
        <path
          className="lab-voice-mascot-outline"
          d={silhouette}
          fill="none"
          stroke={rim}
          strokeWidth="1.18"
        />
        <g className="lab-voice-mascot-eyes" fill={eye}>
          <ellipse cx="54.2" cy="36" rx="3.72" ry="5.17" />
          <ellipse cx="67.1" cy="35" rx="3.65" ry="4.91" />
          <path
            d="M52.7 33.6l.7-.9m12.1 0 .7-.9"
            fill="none"
            stroke="#e9f5ff"
            strokeOpacity=".52"
            strokeWidth=".85"
            strokeLinecap="round"
          />
        </g>
      </g>
    </svg>
  );
}
