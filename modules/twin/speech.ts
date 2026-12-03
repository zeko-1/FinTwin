import { TWIN_TEXT_LIMIT, twinTextSchema } from "./parse-contract";

type SpeechResult = ArrayLike<{ transcript: string }> & { isFinal: boolean };

// Only the subset used for dictation. Some browsers expose the prefixed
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

const RECONNECT_DELAY_MS = 250;
const FINISH_TIMEOUT_MS = 4_000;

export function createSpeechCapture(
  SpeechRecognition: SpeechConstructor,
  locale: "ar" | "en",
  onAudioStart: () => void,
  onResult: (result: VoiceResult) => void,
) {
  let state: "idle" | "listening" | "finishing" | "closed" = "idle";
  let current: SpeechRecognizer | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let transcript = "";
  let tooLong = false;

  function release(abort: boolean) {
    const speech = current;
    if (!speech) return;
    current = null;
    speech.onaudiostart =
      speech.onaudioend =
      speech.onnomatch =
      speech.onend =
        null;
    speech.onerror = speech.onresult = null;
    if (abort) {
      try {
        speech.abort();
      } catch {
        /* The browser may already have ended the session. */
      }
    }
  }

  function close(result?: VoiceResult, abort = false) {
    if (state === "closed") return;
    state = "closed";
    clearTimeout(timer);
    release(abort);
    transcript = "";
    if (result) onResult(result);
  }

  function finish(abort = false) {
    if (state !== "finishing") return;
    const validated = twinTextSchema.safeParse(transcript);
    close(
      tooLong
        ? { kind: "tooLong" }
        : validated.success
          ? { kind: "transcript", text: validated.data }
          : { kind: "unheard" },
      abort,
    );
  }

  function listen() {
    if (state !== "listening") return;
    try {
      const speech = new SpeechRecognition();
      current = speech;
      speech.lang = locale === "ar" ? "ar-SA" : "en-US";
      speech.continuous = true;
      speech.interimResults = false;
      speech.maxAlternatives = 1;
      let canReconnect = false;
      let nextFinal = 0;

      speech.onaudiostart = () => {
        if (current !== speech || state !== "listening") return;
        canReconnect = true;
        onAudioStart();
      };
      speech.onresult = ({ results }) => {
        if (current !== speech || tooLong) return;
        // Results are cumulative for one recognizer. Final slots never change.
        while (nextFinal < results.length && results[nextFinal]?.isFinal) {
          const text = results[nextFinal++][0]?.transcript.trim();
          if (!text) continue;
          const next = transcript ? `${transcript} ${text}` : text;
          if (next.length > TWIN_TEXT_LIMIT) {
            tooLong = true;
            break;
          }
          transcript = next;
        }
      };
      speech.onerror = ({ error }) => {
        if (current !== speech) return;
        if (error === "no-speech") {
          // A pause is not a stop. Let the browser finish this cycle first.
          canReconnect = true;
          return;
        }
        close(
          {
            kind:
              error === "not-allowed" || error === "service-not-allowed"
                ? "denied"
                : "unavailable",
          },
          true,
        );
      };
      speech.onend = () => {
        if (current !== speech) return;
        release(false);
        if (state === "finishing") finish();
        else if (canReconnect) timer = setTimeout(listen, RECONNECT_DELAY_MS);
        else close({ kind: "unavailable" });
      };
      speech.start();
    } catch {
      close({ kind: "unavailable" }, true);
    }
  }

  return {
    start() {
      if (state !== "idle") return;
      state = "listening";
      listen();
    },
    stop() {
      if (state !== "listening") return;
      state = "finishing";
      clearTimeout(timer);
      if (!current) {
        finish();
        return;
      }
      timer = setTimeout(() => finish(true), FINISH_TIMEOUT_MS);
      try {
        current.stop();
      } catch {
        finish(true);
      }
    },
    cancel() {
      close(undefined, true);
    },
  };
}
