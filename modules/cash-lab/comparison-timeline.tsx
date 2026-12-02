"use client";

import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { RunResult } from "@/modules/schemas";
import {
  nextReplayMonth,
  timelineKeyMonth,
  type ComparisonMode,
} from "./comparison-view";

const PURCHASE_DRAG = "application/x-fintwin-purchase";
const REPLAY_STEP_MS = 1450;

export function ComparisonTimeline({
  run,
  month,
  mode,
  optionMonth,
  rtl,
  amounts,
  label,
  playing,
  setPlaying,
  chooseMonth,
  chooseMinimum,
  chooseAlternative,
  reviewAlternative,
}: {
  run: RunResult;
  month: number;
  mode: ComparisonMode;
  optionMonth?: number;
  rtl: boolean;
  amounts: (month: number) => string;
  label: (month: number) => string;
  playing: boolean;
  setPlaying: (playing: boolean) => void;
  chooseMonth: (month: number) => void;
  chooseMinimum: () => void;
  chooseAlternative: (month: number) => void;
  reviewAlternative?: (month: number) => void;
}) {
  const t = useTranslations("lab.result");
  const dashboard = useTranslations("dashboard");
  const [target, setTarget] = useState<number | null>(null);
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
        {months.map((number) => {
          const canDrop = run.options.some(
            ({ movableMonth }) => movableMonth === number,
          );
          return (
            <button
              type="button"
              key={number}
              data-month={number}
              data-drop={target === number || undefined}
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
              onDragOver={(event) => {
                if (
                  !canDrop ||
                  !event.dataTransfer.types.includes(PURCHASE_DRAG)
                )
                  return;
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                setTarget(number);
              }}
              onDragLeave={() => setTarget(null)}
              onDrop={(event) => {
                setTarget(null);
                if (
                  !canDrop ||
                  event.dataTransfer.getData(PURCHASE_DRAG) !== run.id
                )
                  return;
                event.preventDefault();
                chooseAlternative(number);
                scrub(number);
              }}
            >
              <span>{dashboard("monthNumber", { number })}</span>
              <small>{label(number)}</small>
            </button>
          );
        })}
      </div>
      {optionMonth !== undefined && (
        <div className="lab-purchase-preview">
          <div
            className="lab-purchase-card"
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData(PURCHASE_DRAG, run.id);
              event.dataTransfer.effectAllowed = "move";
            }}
            onDragEnd={() => setTarget(null)}
          >
            <strong>{t("purchasePreview")}</strong>
            <span>{t("alternativeMonth", { month: optionMonth })}</span>
          </div>
          <label className="lab-field">
            <span>{t("choosePurchase")}</span>
            <select
              value={optionMonth}
              onChange={(event) => {
                const number = Number(event.target.value);
                if (
                  !run.options.some(
                    ({ movableMonth }) => movableMonth === number,
                  )
                )
                  return;
                chooseAlternative(number);
                scrub(number);
              }}
            >
              {run.options.map(({ movableMonth }) => (
                <option key={movableMonth} value={movableMonth}>
                  {t("alternativeMonth", { month: movableMonth })}
                </option>
              ))}
            </select>
          </label>
          {reviewAlternative && (
            <button
              type="button"
              onClick={() => reviewAlternative(optionMonth)}
              className="lab-button lab-secondary"
            >
              {t("reviewPurchase")}
            </button>
          )}
          <p>{t("previewOnly")}</p>
        </div>
      )}
    </div>
  );
}
