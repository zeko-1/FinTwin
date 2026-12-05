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

type RequestError = "limited" | "quota" | "auth_required" | "notice_required";

function accessError(payload: unknown): RequestError | null {
  if (!payload || typeof payload !== "object" || !("error" in payload))
    return null;
  const { error } = payload;
  return error === "limited" ||
    error === "quota" ||
    error === "auth_required" ||
    error === "notice_required"
    ? error
    : null;
}

export function TwinExplanation({
  run,
  locale,
  money,
  allowRemote = true,
}: {
  run: RunResult;
  locale: ExplainInput["locale"];
  money: (halalas: number) => string;
  allowRemote?: boolean;
}) {
  const t = useTranslations("lab.explain");
  const errors = useTranslations("lab.twin.errors");
  const [remoteText, setRemoteText] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<RequestError | null>(null);
  const active = useRef<AbortController | null>(null);
  const input = inputFromRun(run, locale);
  const options = input && explanationOptions(input, t);
  useEffect(() => () => active.current?.abort(), []);

  async function requestExplanation() {
    if (!allowRemote || !input || !options || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    try {
      const response = await fetch("/api/twin/explain", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.any([
          controller.signal,
          // Leave room for server startup and session/quota checks in addition
          // to the server's eight-second Gemini deadline.
          AbortSignal.timeout(15_000),
        ]),
      });
      const payload: unknown = await response.json();
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setRequestError(accessError(payload));
        return;
      }
      const reply = explainResponseSchema.safeParse(payload);
      if (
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
      {requestError && <p role="status">{errors(requestError)}</p>}
    </details>
  );
}
