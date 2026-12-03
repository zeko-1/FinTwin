"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import type { RunResult } from "@/modules/schemas";
import {
  nextReplayMonth,
  timelineKeyMonth,
  type ComparisonMode,
} from "./comparison-view";

const REPLAY_STEP_MS = 1450;

export function ComparisonTimeline({
  run,
  month,
  mode,
  rtl,
  amounts,
  label,
  playing,
  setPlaying,
  chooseMonth,
  chooseMinimum,
}: {
  run: RunResult;
  month: number;
  mode: ComparisonMode;
  rtl: boolean;
  amounts: (month: number) => string;
  label: (month: number) => string;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  chooseMonth: (month: number) => void;
  chooseMinimum: () => void;
}) {
  const t = useTranslations("lab.result");
  const dashboard = useTranslations("dashboard");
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

  function scrub(number: number) {
    setPlaying(false);
    chooseMonth(number);
  }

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
      <div
        className="lab-months"
        role="group"
        aria-label={dashboard("chooseMonth")}
      >
        {months.map((number) => (
          <button
            type="button"
            key={number}
            data-month={number}
            aria-pressed={mode === "month" && month === number}
            aria-label={amounts(number)}
            onClick={() => scrub(number)}
            onKeyDown={(event) => {
              const destination = timelineKeyMonth(
                months,
                number,
                event.key,
                rtl,
              );
              if (destination === null) return;
              event.preventDefault();
              event.currentTarget.parentElement
                ?.querySelector<HTMLButtonElement>(
                  `[data-month="${destination}"]`,
                )
                ?.focus();
              scrub(destination);
            }}
          >
            <span>{dashboard("monthNumber", { number })}</span>
            <small>{label(number)}</small>
          </button>
        ))}
      </div>
    </div>
  );
}
