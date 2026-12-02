import { describe, expect, it, vi } from "vitest";
import { createExplainHandler } from "./explain/handler";
import { createTwinHandler } from "./parse/handler";
import type { TwinAuthorize } from "./request-policy";

const parseInput = {
  locale: "en",
  text: "Delay equipment",
  items: [{ id: "equipment", label: "Equipment" }],
};
const explainInput = {
  locale: "en",
  explanationFacts: {
    action: "hold",
    reserveHalalas: 10_000_000,
    testedMinHalalas: 9_000_000,
    remainingGapHalalas: 1_000_000,
  },
  approvedAssumptions: [],
};

const variants = [
  {
    route: "parse",
    input: parseInput,
    build(authorize: TwinAuthorize, configured = true) {
      const model = vi.fn(async () => [
        { name: "ask_clarification", args: { reason: "range" } },
      ]);
      const getModel = vi.fn(() => (configured ? model : null));
      return {
        post: createTwinHandler(getModel, false, authorize),
        getModel,
        model,
      };
    },
  },
  {
    route: "explain",
    input: explainInput,
    build(authorize: TwinAuthorize, configured = true) {
      const model = vi.fn(async () => null);
      const getModel = vi.fn(() => (configured ? model : null));
      return {
        post: createExplainHandler(getModel, false, authorize),
        getModel,
        model,
      };
    },
  },
];

describe.each(variants)(
  "$route gate integration",
  ({ route, input, build }) => {
    const request = (payload: unknown = input) =>
      new Request(`http://localhost/api/twin/${route}`, {
        method: "POST",
        headers: {
          Origin: "http://localhost",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

    it.each([
      ["auth_required", 401],
      ["notice_required", 403],
      ["bad_request", 403],
      ["unavailable", 503],
    ] as const)(
      "returns %s without reading the body or creating the provider",
      async (error, status) => {
        const { post, getModel } = build(async () => ({ error }));
        const incoming = request();
        const response = await post(incoming);
        expect(response.status).toBe(status);
        expect(response.headers.get("Cache-Control")).toBe("no-store");
        expect(await response.json()).toEqual({ error });
        expect(incoming.bodyUsed).toBe(false);
        expect(getModel).not.toHaveBeenCalled();
      },
    );

    it("fails closed if auth throws and does not expose the reason", async () => {
      const { post, getModel } = build(async () => {
        throw new Error("private fixture detail");
      });
      const response = await post(request());
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "unavailable" });
      expect(getModel).not.toHaveBeenCalled();
    });

    it("does not charge a malformed call or a fallback without configured Gemini", async () => {
      const consumeQuota = vi.fn(async () => "allowed" as const);
      const gate: TwinAuthorize = async () => ({
        mode: "signed-in",
        consumeQuota,
      });
      const { post, getModel } = build(gate);
      expect(
        (await post(request({ ...input, companyData: "ignored?" }))).status,
      ).toBe(400);
      expect(getModel).not.toHaveBeenCalled();
      const fallback = build(gate, false);
      await fallback.post(request());
      expect(consumeQuota).not.toHaveBeenCalled();
    });

    it("uses signed-in quota rather than a demo IP bucket and never calls Gemini when the cap is hit", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      try {
        vi.setSystemTime(new Date("2026-01-01T23:59:50.000Z"));
        const consumeQuota = vi.fn(
          async (): Promise<"allowed" | "limited"> => "allowed",
        );
        const { post, model } = build(async () => ({
          mode: "signed-in",
          consumeQuota,
        }));
        for (let index = 0; index < 7; index++)
          expect((await post(request())).status).toBe(200);
        consumeQuota.mockResolvedValueOnce("limited");
        const denied = await post(request());
        expect(denied.status).toBe(429);
        expect(denied.headers.get("Retry-After")).toBe("10");
        expect(await denied.json()).toEqual({ error: "quota" });
        expect(consumeQuota).toHaveBeenCalledTimes(8);
        expect(model).toHaveBeenCalledTimes(7);
      } finally {
        vi.useRealTimers();
      }
    });

    it("fails closed if the quota service throws", async () => {
      const { post, model } = build(async () => ({
        mode: "signed-in",
        consumeQuota: async () => {
          throw new Error("private SQL detail");
        },
      }));
      const response = await post(request());
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "unavailable" });
      expect(model).not.toHaveBeenCalled();
    });
  },
);
