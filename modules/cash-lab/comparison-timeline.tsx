"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import type { RunResult } from "@/modules/schemas";
import { nextReplayMonth, type ComparisonMode } from "./comparison-view";

const REPLAY_STEP_MS = 1450;

export function ComparisonTimeline({
  run,
  month,
  mode,
  playing,
  setPlaying,
  chooseMonth,
  chooseMinimum,
}: {
  run: RunResult;
  month: number;
  mode: ComparisonMode;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  chooseMonth: (month: number) => void;
  chooseMinimum: () => void;
}) {
  const t = useTranslations("lab.result");
  const months = run.tested.months.map((row) => row.month);

  useEffect(() => {
    if (!playing || mode !== "month") return;
    const timer = window.setTimeout(() => {
      const next = nextReplayMonth(
        run.tested.months.map((row) => row.month),
        month,
      );
      if (next === null) {
        setPlaying(false);
        chooseMinimum();
      } else chooseMonth(next);
    }, REPLAY_STEP_MS);
    return () => window.clearTimeout(timer);
  }, [playing, month, mode, run, setPlaying, chooseMonth, chooseMinimum]);

  function replay() {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (mode === "minimum" || nextReplayMonth(months, month) === null)
      chooseMonth(months[0]);
    setPlaying(true);
  }

  return (
    <div className="lab-timeline">
      <div className="lab-timeline-toolbar">
        <button
          className="lab-button lab-secondary"
          type="button"
          onClick={() => {
            setPlaying(false);
            chooseMinimum();
          }}
          aria-pressed={mode === "minimum"}
        >
          {t("showMinimum")}
        </button>
        <button
          className="lab-button lab-primary"
          type="button"
          onClick={replay}
        >
          {t(playing ? "pauseReplay" : "playReplay")}
        </button>
      </div>
    </div>
  );
}
