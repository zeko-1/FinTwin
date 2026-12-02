import { twinTextSchema } from "./parse-contract";

type SpeechResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };

// Only the subset used for a short command. Some browsers expose the prefixed
// constructor and TypeScript's DOM library does not include it.
export interface SpeechRecognizer {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onaudiostart: (() => void) | null;
  onaudioend: (() => void) | null;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onnomatch: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechConstructor = new () => SpeechRecognizer;
type SpeechWindow = Window & {
  SpeechRecognition?: SpeechConstructor;
  webkitSpeechRecognition?: SpeechConstructor;
};

export function speechConstructor(host: Window) {
  if (!host.isSecureContext) return null;
  const { SpeechRecognition, webkitSpeechRecognition } = host as SpeechWindow;
  if (typeof SpeechRecognition === "function") return SpeechRecognition;
  return typeof webkitSpeechRecognition === "function"
    ? webkitSpeechRecognition
    : null;
}

export type VoiceResult =
  | { kind: "transcript"; text: string }
  | { kind: "denied" | "unheard" | "unavailable" | "tooLong" };

const MAX_SESSION_MS = 18_000;

export function createSpeechCapture(
  SpeechRecognition: SpeechConstructor,
  locale: "ar" | "en",
  onCapture: (capturing: boolean) => void,
  onResult: (result: VoiceResult) => void,
) {
  const speech = new SpeechRecognition();
  speech.lang = locale === "ar" ? "ar-SA" : "en-US";
  speech.continuous = false;
  speech.interimResults = false;
  speech.maxAlternatives = 1;
  let state: "idle" | "active" | "closed" = "idle";
  let timer: ReturnType<typeof setTimeout> | undefined;

  function close(result?: VoiceResult, abort = false) {
    if (state === "closed") return;
    const wasActive = state === "active";
    state = "closed";
    clearTimeout(timer);
    speech.onaudiostart =
      speech.onaudioend =
      speech.onnomatch =
      speech.onend =
        null;
    speech.onerror = speech.onresult = null;
    if (!wasActive) return;
    if (abort) {
      try {
        speech.abort();
      } catch {
        /* The browser may already have ended the session. */
      }
    }
    if (result) onResult(result);
  }

  speech.onaudiostart = () => {
    if (state === "active") onCapture(true);
  };
  speech.onaudioend = () => {
    if (state === "active") onCapture(false);
  };
  speech.onend = () => close({ kind: "unheard" });
  speech.onnomatch = () => close({ kind: "unheard" }, true);
  speech.onerror = ({ error }) =>
    close(
      {
        kind:
          error === "not-allowed"
            ? "denied"
            : error === "no-speech"
              ? "unheard"
              : "unavailable",
      },
      true,
    );
  speech.onresult = ({ results }) => {
    const final = Array.from(results).filter(({ isFinal }) => isFinal);
    if (final.length === 0) return;
    const text = final
      .map((row) => row[0]?.transcript ?? "")
      .join(" ")
      .trim();
    const validated = twinTextSchema.safeParse(text);
    close(
      validated.success
        ? { kind: "transcript", text: validated.data }
        : { kind: text ? "tooLong" : "unheard" },
      true,
    );
  };

  return {
    start() {
      if (state !== "idle") return;
      state = "active";
      timer = setTimeout(
        () => close({ kind: "unheard" }, true),
        MAX_SESSION_MS,
      );
      try {
        speech.start();
      } catch {
        close({ kind: "unavailable" }, true);
      }
    },
    stop() {
      if (state !== "active") return;
      try {
        speech.stop();
      } catch {
        close({ kind: "unavailable" }, true);
      }
    },
    cancel() {
      close(undefined, true);
    },
  };
}
