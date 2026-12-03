"use client";

import dynamic from "next/dynamic";
import { useTranslations } from "next-intl";
import {
  Component,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import type { RunResult } from "@/modules/schemas";
import { comparisonView, type ComparisonMode } from "./comparison-view";

const TankCanvas = dynamic(
  () => import("./tank-canvas").then(({ default: Canvas }) => Canvas),
  { ssr: false },
);

const WIDE_TANK_QUERY = "(min-width: 768px)";
const TANK_READY_TIMEOUT_MS = 10_000;
type TankDisplay = "checking" | "compact" | "available" | "unavailable";

export function canRenderTanks(createCanvas: () => HTMLCanvasElement) {
  try {
    const gl = createCanvas().getContext("webgl2");
    if (!gl || gl.isContextLost()) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}

class TankBoundary extends Component<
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

export function TankStage({
  run,
  month,
  optionMonth,
  comparisonMode,
  rtl,
  fallback,
}: {
  run: RunResult;
  month: number;
  optionMonth: number | null;
  comparisonMode: ComparisonMode;
  rtl: boolean;
  fallback: ReactNode;
}) {
  const t = useTranslations("lab.result");
  const [mode, setMode] = useState<{
    display: TankDisplay;
    reducedMotion: boolean;
  }>({ display: "checking", reducedMotion: true });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  const onUnavailable = useCallback(() => setFailed(true), []);
  const view = comparisonView(run, month, optionMonth, comparisonMode);
  const canCompare = !!view?.compared;

  useEffect(() => {
    if (!canCompare) return;
    const wide = window.matchMedia(WIDE_TANK_QUERY);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    // Defer the WebGL probe until a desktop visual is actually requested.
    let available: boolean | undefined;
    const sync = () => {
      if (wide.matches)
        available ??= canRenderTanks(() => document.createElement("canvas"));
      else setReady(false);
      setMode({
        display: !wide.matches
          ? "compact"
          : available
            ? "available"
            : "unavailable",
        reducedMotion: reduced.matches,
      });
    };
    sync();
    wide.addEventListener("change", sync);
    reduced.addEventListener("change", sync);
    return () => {
      wide.removeEventListener("change", sync);
      reduced.removeEventListener("change", sync);
    };
  }, [canCompare]);

  const status =
    mode.display === "compact"
      ? "compact"
      : mode.display === "unavailable" || failed
        ? "unavailable"
        : mode.display === "checking"
          ? "checking"
          : ready
            ? "ready"
            : "loading";

  useEffect(() => {
    if (!canCompare || status !== "loading") return;
    // A renderer may load without ever committing its initial WebGL viewport.
    const timeout = window.setTimeout(onUnavailable, TANK_READY_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [canCompare, status, onUnavailable]);

  if (!view?.compared) return fallback;
  if (status === "compact" || status === "unavailable")
    return (
      <div className="lab-stage-visual" data-tank-state={status}>
        <p className="lab-stage-notice" role="status">
          {t(status === "compact" ? "fallbackCompact" : "fallbackUnavailable")}
        </p>
        {fallback}
      </div>
    );

  const visible = status === "ready";
  return (
    <div className="lab-stage-visual" data-tank-state={status}>
      <div className="lab-tank-stage" data-tank-ready={visible}>
        {!visible && (
          <p className="lab-tank-loading" role="status">
            {t("loadingTanks")}
          </p>
        )}
        {status !== "checking" && (
          <div
            className={`lab-tank-canvas${visible ? "" : " lab-tank-pending"}`}
            aria-hidden="true"
          >
            <TankBoundary onUnavailable={onUnavailable}>
              <TankCanvas
                tested={view.tested.fill}
                alternative={view.compared.fill}
                reserve={view.reserveFill}
                rtl={rtl}
                reducedMotion={mode.reducedMotion}
                {...{ onReady, onUnavailable }}
              />
            </TankBoundary>
          </div>
        )}
      </div>
    </div>
  );
}
