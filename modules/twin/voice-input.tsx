"use client";

import { useTranslations } from "next-intl";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  createSpeechCapture,
  speechConstructor,
  type VoiceResult,
} from "./speech";

type Status =
  | "idle"
  | "starting"
  | "listening"
  | "finishing"
  | "ready"
  | Exclude<VoiceResult["kind"], "transcript">;
const subscribe = () => () => {};
const getAvailability = () => speechConstructor(window) !== null;
const getInitialAvailability = () => null;

export function VoiceInput({
  locale,
  field,
  onStart,
}: {
  locale: "ar" | "en";
  field: "lab-twin-text" | "lab-twin-answer";
  onStart: () => (text: string) => boolean;
}) {
  const t = useTranslations("lab.twin.voice");
  const [status, setStatus] = useState<Status>("idle");
  const supported = useSyncExternalStore<boolean | null>(
    subscribe,
    getAvailability,
    getInitialAvailability,
  );
  const capture = useRef<ReturnType<typeof createSpeechCapture> | null>(null);
  const hint = useId();

  useEffect(
    () => () => {
      capture.current?.cancel();
      capture.current = null;
    },
    [],
  );

  function toggle() {
    if (capture.current) {
      if (status === "listening") {
        setStatus("finishing");
        capture.current.stop();
      } else {
        capture.current.cancel();
        capture.current = null;
        setStatus("idle");
      }
      return;
    }
    const recognition = speechConstructor(window);
    if (!recognition) return;
    const accept = onStart();
    try {
      capture.current = createSpeechCapture(
        recognition,
        locale,
        (capturing) => setStatus(capturing ? "listening" : "finishing"),
        (result) => {
          capture.current = null;
          setStatus(
            result.kind === "transcript"
              ? accept(result.text)
                ? "ready"
                : "idle"
              : result.kind,
          );
        },
      );
      setStatus("starting");
      capture.current.start();
    } catch {
      setStatus("unavailable");
    }
  }

  const listening = status === "listening";
  const pending = status === "starting" || status === "finishing";
  return (
    <div className="lab-voice">
      <div className="lab-twin-actions">
        <button
          type="button"
          className="lab-button lab-secondary"
          aria-controls={field}
          aria-describedby={hint}
          disabled={supported !== true}
          onClick={toggle}
        >
          <svg
            aria-hidden="true"
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinecap="round"
          >
            <rect x="9" y="3" width="6" height="12" rx="3" />
            <path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-4 0h8" />
          </svg>
          {t(listening ? "stop" : pending ? "cancel" : "start")}
        </button>
        {listening && (
          <span aria-hidden="true" className="lab-voice-wave">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
        )}
        <p role="status" className="lab-voice-status">
          {supported === false
            ? t("unsupported")
            : status !== "idle"
              ? t(status)
              : null}
        </p>
      </div>
      <p id={hint} className="lab-voice-hint">
        {t("notice")}
      </p>
    </div>
  );
}
