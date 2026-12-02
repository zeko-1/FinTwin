"use client";

import { useTranslations } from "next-intl";
import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  createSpeechCapture,
  speechConstructor,
  type VoiceResult,
} from "./speech";
import { VoiceMascot } from "./voice-mascot";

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

type VoiceControlProps = {
  locale: "ar" | "en";
  field: "lab-twin-text" | "lab-twin-answer";
  onStart: () => (text: string) => boolean;
  blocked?: boolean;
};

export function VoiceInput({
  captureScope,
  children,
  ...control
}: VoiceControlProps & { captureScope: string; children: ReactNode }) {
  const t = useTranslations("lab.twin.voice");
  const hint = useId();
  return (
    <div className="lab-voice">
      <div className="lab-voice-composer">
        <VoiceControl
          key={`${captureScope}:${control.locale}:${control.field}:${!!control.blocked}`}
          {...control}
          hint={hint}
        />
        <div className="lab-voice-fields">{children}</div>
      </div>
      <p id={hint} className="lab-voice-hint">
        {t("notice")}
      </p>
    </div>
  );
}

function VoiceControl({
  locale,
  field,
  onStart,
  blocked = false,
  hint,
}: VoiceControlProps & { hint: string }) {
  const t = useTranslations("lab.twin.voice");
  const [status, setStatus] = useState<Status>("idle");
  const supported = useSyncExternalStore<boolean | null>(
    subscribe,
    getAvailability,
    getInitialAvailability,
  );
  const capture = useRef<ReturnType<typeof createSpeechCapture> | null>(null);

  useLayoutEffect(
    () => () => {
      capture.current?.cancel();
      capture.current = null;
    },
    [],
  );

  function toggle() {
    if (blocked || supported !== true) return;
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
  const visualState = blocked
    ? "unavailable"
    : supported === false
      ? "unsupported"
      : status;
  return (
    <>
      <div className="lab-voice-control">
        <button
          type="button"
          className="lab-voice-button"
          data-voice-state={visualState}
          aria-controls={field}
          aria-describedby={hint}
          disabled={blocked || supported !== true}
          onClick={toggle}
        >
          <VoiceMascot />
          <span className="lab-voice-label">
            {t(
              blocked
                ? "paused"
                : listening
                  ? "stop"
                  : pending
                    ? "cancel"
                    : "start",
            )}
          </span>
        </button>
      </div>
      <p role="status" className="lab-voice-status">
        {supported === false
          ? t("unsupported")
          : !blocked && status !== "idle"
            ? t(status)
            : null}
      </p>
    </>
  );
}
