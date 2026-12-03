import { IDBFactory } from "fake-indexeddb";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createTwinHandler } from "@/app/api/twin/parse/handler";
import { DEMO_DISTRIBUTOR_SNAPSHOT as snapshot } from "@/fixtures/saudi-distributor";
import { createIndexedDbAdapter } from "@/modules/storage";
import {
  TWIN_TEXT_LIMIT,
  twinResponseSchema,
} from "@/modules/twin/parse-contract";
import {
  createSpeechCapture,
  speechConstructor,
  type SpeechRecognizer,
} from "@/modules/twin/speech";
import { blankDraft } from "./draft";
import { runLabPreview } from "./preview";
import {
  reviewTwinProposal,
  startTwinContext,
  withTwinTranscript,
  type TwinState,
} from "./twin-flow";

class BrowserSpeech implements SpeechRecognizer {
  static instance: BrowserSpeech;
  lang = "";
  continuous = true;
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
    BrowserSpeech.instance = this;
  }

  transcript(text: string, isFinal = true) {
    this.onresult?.({
      results: [Object.assign([{ transcript: text }], { isFinal })],
    });
  }

  finalSegments(...segments: string[]) {
    this.onresult?.({
      results: segments.map((transcript) =>
        Object.assign([{ transcript }], { isFinal: true }),
      ),
    });
  }
}

const golden = "أجّل المعدات، بس لا تغيّر التوظيف";

describe("Twin voice input", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("puts the Arabic transcript into the normal review path and saves only after confirmation", async () => {
    vi.stubGlobal("indexedDB", new IDBFactory());
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    let state: TwinState = { text: "", answer: "", outcome: { kind: "idle" } };
    const listening = vi.fn();
    const model = vi.fn(async () => [
      {
        name: "propose_scenario",
        args: {
          movableItemId: "equipment",
          lockedItemIds: ["hire-1", "hire-2"],
          search: "earliest",
        },
      },
    ]);
    const capture = createSpeechCapture(
      BrowserSpeech,
      "ar",
      listening,
      (result) => {
        if (result.kind === "transcript")
          state = withTwinTranscript(state, result.text);
      },
    );
    capture.start();
    const mic = BrowserSpeech.instance;
    expect(mic.lang).toBe("ar-SA");
    expect(mic.continuous).toBe(true);
    expect(mic.start).toHaveBeenCalledOnce();
    mic.onaudiostart?.();
    const [equipment, hiring] = golden.split("، ");
    mic.transcript(`${equipment}،`, false);
    expect(state.text).toBe("");
    mic.finalSegments(`${equipment}،`);
    expect(state.text).toBe("");
    mic.onaudioend?.();
    capture.stop();
    expect(mic.stop).toHaveBeenCalledOnce();
    mic.finalSegments(`${equipment}،`, hiring);
    expect(state.text).toBe("");
    mic.onend?.();
    expect(listening).toHaveBeenCalledOnce();
    expect(state).toEqual({
      text: golden,
      answer: "",
      outcome: { kind: "idle" },
    });
    expect(model).not.toHaveBeenCalled();
    expect((await storage.exportCompany(snapshot.companyId)).runs).toEqual([]);

    const context = startTwinContext(snapshot, blankDraft());
    const request = new Request("http://localhost/api/twin/parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        locale: "ar",
        text: state.text,
        items: context.items,
      }),
    });
    const response = await createTwinHandler(() => model)(request);
    const proposed = twinResponseSchema.parse(await response.json());
    if (proposed.kind !== "proposal") throw new Error("expected proposal");
    const review = reviewTwinProposal(snapshot, context, proposed.proposal);
    if (review.kind !== "review") throw new Error("expected confirmation");
    expect(review.overrides.lockedTransactionIds).toEqual(
      expect.arrayContaining(["hire-1", "hire-2"]),
    );
    expect(review.overrides.searchRange).toEqual({ fromMonth: 2, toMonth: 6 });
    expect((await storage.exportCompany(snapshot.companyId)).runs).toEqual([]);
    const run = await runLabPreview(storage, snapshot, review.overrides);
    expect(run.tested.minBalance).toBe(5_800_000);
    expect(run.recommended).toMatchObject({
      movableMonth: 3,
      plan: { minBalance: 10_800_000 },
    });
  });

  it("uses en-US and puts a transcript into the current clarification only", () => {
    const context = startTwinContext(snapshot, blankDraft());
    const original: TwinState = {
      text: "Find the earliest date",
      answer: "",
      outcome: { kind: "clarification", reason: "item", context },
    };
    let state = original;
    const capture = createSpeechCapture(
      BrowserSpeech,
      "en",
      vi.fn(),
      (result) => {
        if (result.kind === "transcript")
          state = withTwinTranscript(state, result.text);
      },
    );
    capture.start();
    expect(BrowserSpeech.instance.lang).toBe("en-US");
    capture.stop();
    expect(BrowserSpeech.instance.stop).toHaveBeenCalledOnce();
    BrowserSpeech.instance.transcript("The equipment purchase");
    expect(state).toBe(original);
    BrowserSpeech.instance.onend?.();
    expect(state).toEqual({ ...original, answer: "The equipment purchase" });
    expect(state.outcome).toBe(original.outcome);
  });

  it("leaves typing available on browsers with no speech recognition or no secure context", () => {
    const host = (values: object) => values as Window;
    expect(speechConstructor(host({ isSecureContext: true }))).toBeNull();
    expect(
      speechConstructor(
        host({ isSecureContext: false, SpeechRecognition: BrowserSpeech }),
      ),
    ).toBeNull();
    expect(
      speechConstructor(
        host({ isSecureContext: true, webkitSpeechRecognition: BrowserSpeech }),
      ),
    ).toBe(BrowserSpeech);
    expect(
      speechConstructor(
        host({ isSecureContext: true, SpeechRecognition: BrowserSpeech }),
      ),
    ).toBe(BrowserSpeech);
  });

  it.each([
    ["not-allowed", "denied"],
    ["service-not-allowed", "denied"],
    ["audio-capture", "unavailable"],
    ["language-not-supported", "unavailable"],
    ["network", "unavailable"],
  ])(
    "falls back to typing on %s without emitting a transcript",
    (error, kind) => {
      const result = vi.fn();
      const capture = createSpeechCapture(BrowserSpeech, "ar", vi.fn(), result);
      capture.start();
      BrowserSpeech.instance.onerror?.({ error });
      BrowserSpeech.instance.transcript(golden);
      expect(result).toHaveBeenCalledExactlyOnceWith({ kind });
      expect(BrowserSpeech.instance.abort).toHaveBeenCalledOnce();
    },
  );

  it("rejects oversized input on stop and cleans up unfinished or cancelled captures", () => {
    vi.useFakeTimers();
    const result = vi.fn();
    const tooLong = createSpeechCapture(BrowserSpeech, "ar", vi.fn(), result);
    tooLong.start();
    BrowserSpeech.instance.transcript("أ".repeat(TWIN_TEXT_LIMIT + 1));
    expect(result).not.toHaveBeenCalled();
    tooLong.stop();
    BrowserSpeech.instance.onend?.();
    expect(result).toHaveBeenLastCalledWith({ kind: "tooLong" });

    const timed = createSpeechCapture(BrowserSpeech, "ar", vi.fn(), result);
    timed.start();
    vi.advanceTimersByTime(20_000);
    expect(result).toHaveBeenCalledTimes(1);
    timed.stop();
    vi.advanceTimersByTime(4_000);
    expect(result).toHaveBeenLastCalledWith({ kind: "unheard" });
    expect(BrowserSpeech.instance.abort).toHaveBeenCalledOnce();

    const cancelled = createSpeechCapture(BrowserSpeech, "ar", vi.fn(), result);
    cancelled.start();
    const late = BrowserSpeech.instance.onresult;
    cancelled.cancel();
    late?.({
      results: [Object.assign([{ transcript: golden }], { isFinal: true })],
    });
    vi.runAllTimers();
    expect(result).toHaveBeenCalledTimes(2);
  });
});
