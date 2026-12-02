"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { RunResult } from "@/modules/schemas";
import { explainResponseSchema, type ExplainInput } from "./explain-contract";
import {
  explanationOptions,
  inputFromRun,
  isGroundedExplanation,
  renderExplanation,
} from "./explanation";

export function TwinExplanation({
  run,
  locale,
  money,
}: {
  run: RunResult;
  locale: ExplainInput["locale"];
  money: (halalas: number) => string;
}) {
  const t = useTranslations("lab.explain");
  const [remoteText, setRemoteText] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  const input = inputFromRun(run, locale);
  const options = input && explanationOptions(input, t);
  useEffect(() => () => active.current?.abort(), []);

  async function requestExplanation() {
    if (!input || !options || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    try {
      const response = await fetch("/api/twin/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(10_000),
        ]),
      });
      if (!response.ok) return;
      const reply = explainResponseSchema.safeParse(await response.json());
      if (
        !controller.signal.aborted &&
        reply.success &&
        isGroundedExplanation(reply.data.text, input, options.choices)
      )
        setRemoteText(reply.data.text);
    } catch {
      // The local template is already visible, even offline or without a key.
    }
  }

  return (
    <details
      className="lab-disclosure"
      onToggle={(event) => {
        if (event.currentTarget.open) void requestExplanation();
      }}
    >
      <summary>{t("title")}</summary>
      <p aria-live="polite">
        {input && options
          ? renderExplanation(
              remoteText ?? options.fallback,
              input.explanationFacts,
              money,
            )
          : t("missing")}
      </p>
    </details>
  );
}
