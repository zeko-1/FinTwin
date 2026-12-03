import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TWIN_TEXT_LIMIT } from "./parse-contract";
import { createSpeechCapture, type SpeechRecognizer } from "./speech";

type Phrase = readonly [text: string, final?: boolean];

function resultsAt(resultIndex: number, ...segments: Phrase[]) {
  return {
    resultIndex,
    results: segments.map(([transcript, isFinal = true]) =>
      Object.assign([{ transcript }], { isFinal }),
    ),
  };
}

class Recognizer implements SpeechRecognizer {
  static instances: Recognizer[] = [];
  lang = "";
  continuous = false;
  interimResults = true;
  maxAlternatives = 0;
  onaudiostart: SpeechRecognizer["onaudiostart"] = null;
  onaudioend: SpeechRecognizer["onaudioend"] = null;
  onresult: SpeechRecognizer["onresult"] = null;
  onnomatch: SpeechRecognizer["onnomatch"] = null;
  onerror: SpeechRecognizer["onerror"] = null;
  onend: SpeechRecognizer["onend"] = null;
  start = vi.fn();
  stop = vi.fn();
  abort = vi.fn();

  constructor() {
    Recognizer.instances.push(this);
  }

  emit(index: number, ...segments: Phrase[]) {
    this.onresult?.(resultsAt(index, ...segments));
  }
}

function activeRecognizer() {
  const instance = Recognizer.instances.at(-1);
  if (!instance) throw new Error("Expected browser recognizer");
  return instance;
}

function start(locale: "ar" | "en" = "ar") {
  const onAudioStart = vi.fn();
  const onResult = vi.fn();
  const capture = createSpeechCapture(
    Recognizer,
    locale,
    onAudioStart,
    onResult,
  );
  capture.start();
  return { capture, onAudioStart, onResult, mic: activeRecognizer() };
}

beforeEach(() => {
  vi.useFakeTimers();
  Recognizer.instances.length = 0;
});

afterEach(() => {
  vi.useRealTimers();
});

it("keeps all final chunks across a long pause and publishes exactly once after manual stop", () => {
  const { capture, mic, onAudioStart, onResult } = start();
  expect(mic.lang).toBe("ar-SA");
  expect(mic.continuous).toBe(true);
  expect(mic.start).toHaveBeenCalledOnce();

  const opening = [" أجّل المعدات. "] as const;
  const next = [" خلّ التوظيف مثل ما هو. "] as const;
  mic.onaudiostart?.();
  mic.emit(0, opening, [" مسودة لن تظهر", false]);
  mic.emit(1, opening, [" كتابة مؤقتة مختلفة", false]);
  mic.onaudioend?.();
  vi.advanceTimersByTime(21_000);
  expect(onAudioStart).toHaveBeenCalledOnce();
  expect(onResult).not.toHaveBeenCalled();

  mic.emit(1, opening, next);
  mic.emit(1, opening, next);
  expect(onResult).not.toHaveBeenCalled();
  const late = mic.onresult;
  capture.stop();
  capture.stop();
  expect(mic.stop).toHaveBeenCalledOnce();
  expect(onAudioStart).toHaveBeenCalledOnce();
  expect(onResult).not.toHaveBeenCalled();

  mic.emit(2, opening, next, [" من فضلك. "]);
  mic.onend?.();
  late?.(resultsAt(2, opening, next, ["Late duplicate"]));
  vi.runAllTimers();
  expect(onResult).toHaveBeenCalledExactlyOnceWith({
    kind: "transcript",
    text: "أجّل المعدات. خلّ التوظيف مثل ما هو. من فضلك.",
  });
});

it("continues after no-speech end and keeps same words from separate browser segments", async () => {
  const { capture, mic, onAudioStart, onResult } = start("en");
  expect(mic.lang).toBe("en-US");
  mic.onaudiostart?.();
  mic.emit(0, ["Keep the hiring plan."]);
  const oldResult = mic.onresult;
  mic.onerror?.({ error: "no-speech" });
  mic.onend?.();
  expect(onResult).not.toHaveBeenCalled();
  expect(onAudioStart).toHaveBeenCalledOnce();
  await vi.advanceTimersByTimeAsync(1_000);
  const resumed = activeRecognizer();
  expect(resumed).not.toBe(mic);
  expect(
    Recognizer.instances.reduce(
      (sum, part) => sum + part.start.mock.calls.length,
      0,
    ),
  ).toBe(2);
  expect(resumed.continuous).toBe(true);
  resumed.onaudiostart?.();
  expect(onAudioStart).toHaveBeenCalledTimes(2);
  oldResult?.(resultsAt(1, ["Keep the hiring plan."], ["Stale segment"]));
  resumed.emit(0, ["Keep the hiring plan."]);
  expect(onResult).not.toHaveBeenCalled();

  capture.stop();
  resumed.onend?.();
  expect(onResult).toHaveBeenCalledExactlyOnceWith({
    kind: "transcript",
    text: "Keep the hiring plan. Keep the hiring plan.",
  });
});

it("rejects a combined transcript over the text limit and never passes a partial one", () => {
  const { capture, mic, onResult } = start();
  const first = ["أ".repeat(TWIN_TEXT_LIMIT / 2)] as const;
  const second = ["ب".repeat(TWIN_TEXT_LIMIT / 2)] as const;
  mic.onaudiostart?.();
  mic.emit(0, first);
  mic.emit(1, first, second);
  expect(onResult).not.toHaveBeenCalled();
  capture.stop();
  mic.onend?.();
  vi.runAllTimers();
  expect(onResult).toHaveBeenCalledExactlyOnceWith({ kind: "tooLong" });
});

it.each([
  ["not-allowed", "denied"],
  ["service-not-allowed", "denied"],
  ["network", "unavailable"],
] as const)(
  "reports fatal %s and discards accumulated speech",
  (error, kind) => {
    const { capture, mic, onResult } = start();
    const late = mic.onresult;
    mic.onaudiostart?.();
    mic.emit(0, ["Speech before the failure"]);
    mic.onerror?.({ error });
    mic.onend?.();
    late?.(resultsAt(0, ["Late speech"]));
    capture.stop();
    vi.runAllTimers();
    expect(onResult).toHaveBeenCalledExactlyOnceWith({ kind });
  },
);

it("discards buffered speech and a queued restart on cancel", async () => {
  const { capture, mic, onResult } = start();
  const late = mic.onresult;
  mic.onaudiostart?.();
  mic.emit(0, ["Discard this"]);
  mic.onend?.();
  capture.cancel();
  late?.(resultsAt(1, ["Discard this"], ["Late speech"]));
  await vi.advanceTimersByTimeAsync(1_000);
  expect(onResult).not.toHaveBeenCalled();
  expect(
    Recognizer.instances.reduce(
      (sum, part) => sum + part.start.mock.calls.length,
      0,
    ),
  ).toBe(1);
});

it("stops a user session during the reconnect gap without opening another microphone", async () => {
  const { capture, mic, onResult } = start();
  mic.onaudiostart?.();
  mic.emit(0, ["Keep that part."]);
  mic.onend?.();
  expect(onResult).not.toHaveBeenCalled();
  capture.stop();
  expect(onResult).toHaveBeenCalledExactlyOnceWith({
    kind: "transcript",
    text: "Keep that part.",
  });
  await vi.advanceTimersByTimeAsync(1_000);
  expect(Recognizer.instances).toHaveLength(1);
});

it("bounds manual finishing if the browser stops without sending its end event", () => {
  const { capture, mic, onResult } = start();
  mic.onaudiostart?.();
  mic.emit(0, ["Already captured."]);
  vi.advanceTimersByTime(22_000);
  expect(onResult).not.toHaveBeenCalled();
  capture.stop();
  vi.advanceTimersByTime(3_999);
  expect(onResult).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(onResult).toHaveBeenCalledExactlyOnceWith({
    kind: "transcript",
    text: "Already captured.",
  });
});
