import { describe, expect, it, vi } from "vitest";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import type { ExplainInput } from "@/modules/twin/explain-contract";
import { createExplainHandler } from "./handler";

const input: ExplainInput = {
  locale: "en",
  explanationFacts: {
    action: "defer",
    testedMinHalalas: 5_800_000,
    reserveHalalas: 10_000_000,
    recommendedMinHalalas: 10_800_000,
    purchaseMonth: 3,
    testedFirstBreachMonth: 1,
    receiptExpectedDate: "2025-06-20",
  },
  approvedAssumptions: [
    "decision.assumption.collection",
    "decision.assumption.locked",
  ],
};

function post(data: unknown = input, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/twin/explain", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost",
      ...headers,
    },
    body: JSON.stringify(data),
  });
}

const enCopy = en.lab.explain;
const template = {
  text: `${enCopy.defer} ${enCopy.reserve}`,
  source: "template",
};

describe("Twin explain route", () => {
  it("returns the localized deterministic explanation when there is no key", async () => {
    const handle = createExplainHandler(() => null);
    const english = await handle(post());
    const arabic = await handle(post({ ...input, locale: "ar" }));
    expect(english.status).toBe(200);
    expect(english.headers.get("Cache-Control")).toBe("no-store");
    expect(await english.json()).toEqual(template);
    expect(await arabic.json()).toEqual({
      text: `${ar.lab.explain.defer} ${ar.lab.explain.reserve}`,
      source: "template",
    });
  });

  it("accepts grounded provider prose and sends no financial values, dates or raw assumption params to it", async () => {
    type ModelInput = Parameters<
      NonNullable<ReturnType<Parameters<typeof createExplainHandler>[0]>>
    >[0];
    const model = vi.fn(async (request: ModelInput) => ({
      text: request.choices.at(-1),
    }));
    const response = await createExplainHandler(() => model)(post());
    expect(await response.json()).toEqual({
      text: `${enCopy.defer} ${enCopy.collection}`,
      source: "gemini",
    });
    const sent = model.mock.calls[0][0];
    expect(Object.keys(sent).sort()).toEqual([
      "approvedAssumptions",
      "choices",
      "locale",
    ]);
    expect(JSON.stringify(sent)).not.toMatch(/\p{N}/u);
  });

  it.each([
    "I'd purchase immediately. Expected cash is SAR 999,999.",
    `${enCopy.defer} I expect SAR ninety million in receipts.`,
    `${enCopy.defer} الأدنى ٩٩٩٬٩٩٩ ريال.`,
    `${enCopy.defer.replace("[purchaseMonth]", "3")} ${enCopy.reserve}`,
    `${enCopy.defer.replace("[recommendedMinHalalas]", "[inventedHalalas]")} ${enCopy.reserve}`,
    `${enCopy.proceed} ${enCopy.reserve}`,
    `${enCopy.defer} <script>untrusted</script>`,
  ])(
    "falls back for ungrounded prose, numeric literals or mismatched advice",
    async (text) => {
      const response = await createExplainHandler(() => async () => ({ text }))(
        post(),
      );
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(template);
    },
  );

  it("does not let Gemini quote an unapproved collection assumption", async () => {
    const handle = createExplainHandler(() => async () => ({
      text: `${enCopy.defer} ${enCopy.collection}`,
    }));
    expect(
      await (await handle(post({ ...input, approvedAssumptions: [] }))).json(),
    ).toEqual(template);
  });

  it("uses the template on provider errors and timeouts", async () => {
    const fail = createExplainHandler(() => async () => {
      throw new Error("upstream private detail");
    });
    expect(await (await fail(post())).json()).toEqual(template);

    vi.useFakeTimers();
    try {
      let started: (signal: AbortSignal) => void = () => {};
      const begin = new Promise<AbortSignal>((resolve) => {
        started = resolve;
      });
      const delayed = createExplainHandler(() => async (_, signal) => {
        started(signal);
        return new Promise(() => {});
      });
      const pending = delayed(post());
      const signal = await begin;
      await vi.advanceTimersByTimeAsync(8_000);
      expect(signal.aborted).toBe(true);
      expect(await (await pending).json()).toEqual(template);
    } finally {
      vi.useRealTimers();
    }
  });

  it("shares the Twin request checks, size limit and rate limit", async () => {
    const model = vi.fn(async () => ({ text: template.text }));
    const handle = createExplainHandler(() => model);
    expect(
      (await handle(post(input, { Origin: "https://external.invalid" })))
        .status,
    ).toBe(403);
    expect(
      (await handle(post(input, { "Content-Type": "text/plain" }))).status,
    ).toBe(415);
    expect(
      (await handle(post({ ...input, extra: "x".repeat(17_000) }))).status,
    ).toBe(413);
    expect(
      (
        await handle(
          post({
            ...input,
            explanationFacts: {
              ...input.explanationFacts,
              serializedSnapshot: "not allowed",
            },
          }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handle(
          post({
            ...input,
            approvedAssumptions: [
              { key: "decision.assumption.collection", confirmedByUser: false },
            ],
          }),
        )
      ).status,
    ).toBe(400);
    expect(model).not.toHaveBeenCalled();
    const limited = createExplainHandler(() => model);
    for (let i = 0; i < 6; i++)
      expect((await limited(post())).status).toBe(200);
    const result = await limited(post());
    expect(result.status).toBe(429);
    expect(result.headers.get("Retry-After")).toBeTruthy();
    expect(model).toHaveBeenCalledTimes(6);
  });
});
