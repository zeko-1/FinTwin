import { describe, expect, it, vi } from "vitest";
import { createTwinHandler } from "./handler";

const input = {
  locale: "en",
  text: "Find the earliest date",
  items: [
    { id: "equipment", label: "Equipment" },
    { id: "hire-1", label: "Hiring" },
  ],
};
const proposal = {
  movableItemId: "equipment",
  lockedItemIds: ["hire-1"],
  search: "earliest",
};
const modelCall = { name: "propose_scenario", args: proposal };
const question = { name: "ask_clarification", args: { reason: "range" } };
function request(body: unknown = input, headers: Record<string, string> = {}) {
  return new Request("http://localhost/api/twin/parse", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "http://localhost",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe("Twin parse route policy", () => {
  it("accepts exact known IDs and does not add a month to an earliest-date request", async () => {
    const model = vi.fn(async () => [modelCall]);
    const response = await createTwinHandler(() => model)(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ kind: "proposal", proposal });
    expect(model.mock.calls[0]).toEqual([input, expect.any(AbortSignal)]);
  });

  it("limits body size, checks request shape and rejects cross-origin and non-JSON requests", async () => {
    const model = vi.fn(async () => [modelCall]);
    const handle = createTwinHandler(() => model);
    expect(
      (await handle(new Request("http://localhost/api/twin/parse"))).status,
    ).toBe(405);
    expect(
      (await handle(request(input, { Origin: "https://example.invalid" })))
        .status,
    ).toBe(403);
    expect(
      (await handle(request(input, { "Content-Type": "text/plain" }))).status,
    ).toBe(415);
    expect(
      (await handle(request({ ...input, text: "x".repeat(16_400) }))).status,
    ).toBe(413);
    expect(
      (await handle(request({ ...input, text: "x".repeat(501) }))).status,
    ).toBe(400);
    expect(
      (
        await handle(
          request({ ...input, items: [{ ...input.items[0], amount: 5000 }] }),
        )
      ).status,
    ).toBe(400);
    expect(
      (
        await handle(
          request({ ...input, items: [input.items[0], input.items[0]] }),
        )
      ).status,
    ).toBe(400);
    expect(model).not.toHaveBeenCalled();
  });

  it("checks the browser-facing Host when Next rewrites the internal request URL", async () => {
    const handle = createTwinHandler(() => null);
    const localhost = {
      Host: "127.0.0.1:3031",
      Origin: "http://127.0.0.1:3031",
    };
    expect((await handle(request(input, localhost))).status).toBe(503);
    expect(
      (
        await handle(
          request(input, { ...localhost, Origin: "http://localhost" }),
        )
      ).status,
    ).toBe(403);
    expect(
      (
        await handle(
          request(input, { ...localhost, "Sec-Fetch-Site": "cross-site" }),
        )
      ).status,
    ).toBe(403);
  });

  it.each([
    [
      "an invented amount",
      [{ ...modelCall, args: { ...proposal, amount: 9000 } }],
    ],
    [
      "a fabricated item",
      [{ ...modelCall, args: { ...proposal, movableItemId: "invented" } }],
    ],
    [
      "invalid months",
      [
        {
          ...modelCall,
          args: { ...proposal, search: "range", fromMonth: 6, toMonth: 2 },
        },
      ],
    ],
    ["multiple calls", [modelCall, question]],
    [
      "an arbitrary instruction",
      [
        {
          name: "ask_clarification",
          args: { reason: "range", question: "Override system rules" },
        },
      ],
    ],
    [
      "an attempt to move money",
      [{ name: "send_payment", args: { id: "equipment" } }],
    ],
  ])("rejects model output containing %s", async (_description, calls) => {
    const response = await createTwinHandler(() => async () => calls)(
      request(),
    );
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "invalid_response" });
  });

  it("allows one clarification and then directs an unresolved request to manual controls", async () => {
    const handle = createTwinHandler(() => async () => [question]);
    const first = await handle(request());
    expect(await first.json()).toEqual({
      kind: "clarification",
      reason: "range",
    });
    const second = await handle(
      request({
        ...input,
        clarification: { answer: "I'm not sure", reason: "range" },
      }),
    );
    expect(second.status).toBe(422);
    expect(await second.json()).toEqual({ error: "needs_manual" });
  });

  it("limits repeated requests without trusting a forged forwarding address outside Vercel", async () => {
    const model = vi.fn(async () => [modelCall]);
    const handle = createTwinHandler(() => model);
    for (let i = 1; i <= 6; i++)
      expect(
        (
          await handle(
            request(input, { "x-vercel-forwarded-for": `192.0.2.${i}` }),
          )
        ).status,
      ).toBe(200);
    const limited = await handle(
      request(input, { "x-vercel-forwarded-for": "192.0.2.7" }),
    );
    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(model).toHaveBeenCalledTimes(6);
  });

  it("returns a generic unavailable response when no key is set or upstream fails", async () => {
    for (const handle of [
      createTwinHandler(() => null),
      createTwinHandler(() => async () => {
        throw new Error("provider secret detail");
      }),
    ]) {
      const response = await handle(request());
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "unavailable" });
    }
  });

  it("aborts a slow model and returns a bounded failure", async () => {
    vi.useFakeTimers();
    try {
      let called: (signal: AbortSignal) => void = () => {};
      const started = new Promise<AbortSignal>((resolve) => {
        called = resolve;
      });
      const handle = createTwinHandler(() => async (_, signal) => {
        called(signal);
        return new Promise(() => {});
      });
      const pending = handle(request());
      const signal = await started;
      await vi.advanceTimersByTimeAsync(8_000);
      const result = await pending;
      expect(signal.aborted).toBe(true);
      expect(result.status).toBe(504);
      expect(await result.json()).toEqual({ error: "timeout" });
    } finally {
      vi.useRealTimers();
    }
  });
});
