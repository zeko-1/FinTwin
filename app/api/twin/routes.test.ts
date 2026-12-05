import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@google/genai";
import type { TwinAccess } from "@/modules/auth/twin-access";
import { twinErrorCodeSchema } from "@/modules/twin/parse-contract";
import en from "@/messages/en.json";
import { POST as explain } from "./explain/route";
import { POST as parse } from "./parse/route";

type ProviderRequest = {
  contents: { role: string; parts: { text: string }[] }[];
  config: {
    store: boolean;
    tools?: {
      functionDeclarations: {
        name: string;
        parametersJsonSchema: unknown;
      }[];
    }[];
    responseJsonSchema?: {
      properties: { text: { enum: readonly string[] } };
    };
  };
};

const mocks = vi.hoisted(() => ({
  access: vi.fn<(request: Request, limit: number) => Promise<TwinAccess>>(),
  generateContent: vi.fn<(input: ProviderRequest) => Promise<unknown>>(),
}));

vi.mock("@/modules/auth/twin-access", () => ({ getTwinAccess: mocks.access }));
vi.mock("@google/genai", async (importOriginal) => ({
  ApiError: (await importOriginal<typeof import("@google/genai")>()).ApiError,
  FunctionCallingConfigMode: { ANY: "ANY" },
  GoogleGenAI: class {
    models = { generateContent: mocks.generateContent };
  },
}));

const parseInput = {
  locale: "ar",
  text: "  أجّل المعدات وخلّيني أحدد لك نطاق الأشهر  ",
  items: [{ id: "equipment", label: "معدات تجريبية" }],
  clarification: { reason: "range", answer: "  من الشهر ٢ إلى ٦  " },
};
const explanation = {
  locale: "en",
  explanationFacts: {
    action: "defer",
    reserveHalalas: 10_000_000,
    testedMinHalalas: 5_800_000,
    recommendedMinHalalas: 10_800_000,
    purchaseMonth: 3,
    receiptExpectedDate: "2025-06-20",
  },
  approvedAssumptions: ["decision.assumption.collection"],
};
const modelProposal = {
  name: "propose_scenario",
  args: {
    movableItemId: "equipment",
    lockedItemIds: [],
    search: "range",
    fromMonth: 2,
    toMonth: 6,
  },
};
const copy = en.lab.explain;
const modelChoice = `${copy.defer} ${copy.collection}`;

function post(route: "parse" | "explain", body: unknown) {
  return new Request(`http://localhost/api/twin/${route}`, {
    method: "POST",
    headers: { Origin: "http://localhost", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("Twin production POST routes with a mocked provider", () => {
  beforeEach(() => {
    vi.stubEnv("GEMINI_API_KEY", "fixture-placeholder-only");
    mocks.access.mockReset().mockResolvedValue({
      mode: "signed-in",
      consumeQuota: async () => "allowed",
    });
    mocks.generateContent.mockReset().mockResolvedValue({
      functionCalls: [modelProposal],
      text: JSON.stringify({ text: modelChoice }),
    });
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("sends the authored command, clarification and only reference labels/IDs in the parse catalog", async () => {
    const request = post("parse", parseInput);
    const response = await parse(request);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      kind: "proposal",
      proposal: modelProposal.args,
    });
    expect(mocks.access).toHaveBeenCalledExactlyOnceWith(request, 20);
    const [sent] = mocks.generateContent.mock.calls[0];
    expect(sent.contents).toEqual([
      { role: "user", parts: [{ text: JSON.stringify(parseInput) }] },
    ]);
    expect(sent.config.store).toBe(false);
    const tool = sent.config.tools?.[0].functionDeclarations.find(
      ({ name }) => name === "propose_scenario",
    );
    expect(tool?.parametersJsonSchema).toMatchObject({
      anyOf: [
        { properties: { search: { enum: ["earliest"] } } },
        {
          properties: { search: { enum: ["range"] } },
          required: ["fromMonth", "toMonth"],
        },
      ],
    });
  });

  it("hands an amount request off to the form without sending a second Gemini request", async () => {
    const consumeQuota = vi.fn(async () => "allowed" as const);
    mocks.access.mockResolvedValue({ mode: "signed-in", consumeQuota });
    mocks.generateContent.mockResolvedValueOnce({
      functionCalls: [
        { name: "ask_clarification", args: { reason: "amount" } },
      ],
    });
    const original = {
      locale: parseInput.locale,
      items: parseInput.items,
      text: "غيّر مبلغ شراء المعدات إلى 60000 ريال وأجّل الشراء",
    };
    const first = await parse(post("parse", original));
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({
      kind: "clarification",
      reason: "amount",
    });

    const legacy = await parse(
      post("parse", {
        ...original,
        clarification: { reason: "amount", answer: "60000 ريال" },
      }),
    );
    expect(legacy.status).toBe(422);
    expect(await legacy.json()).toEqual({ error: "needs_manual" });
    expect(mocks.generateContent).toHaveBeenCalledTimes(1);
    expect(consumeQuota).toHaveBeenCalledTimes(1);
  });

  it("sends locale and grounded placeholder choices only for explanations", async () => {
    const request = post("explain", explanation);
    const response = await explain(request);
    expect(mocks.access).toHaveBeenCalledExactlyOnceWith(request, 20);
    expect(await response.json()).toEqual({
      text: modelChoice,
      source: "gemini",
    });
    const [sent] = mocks.generateContent.mock.calls[0];
    const choices = [`${copy.defer} ${copy.reserve}`, modelChoice];
    const text = sent.contents[0].parts[0].text;
    expect(JSON.parse(text)).toStrictEqual({ locale: "en", choices });
    expect(text).toContain("[recommendedMinHalalas]");
    expect(text).not.toMatch(/\p{N}/u);
    expect(text).not.toContain("decision.assumption.collection");
    expect(sent.config.responseJsonSchema?.properties.text.enum).toEqual(
      choices,
    );
    expect(sent.config.store).toBe(false);
  });

  it("rejects unauthorized company fields before charging quota or invoking Gemini", async () => {
    const consumeQuota = vi.fn(async () => "allowed" as const);
    mocks.access.mockResolvedValue({ mode: "signed-in", consumeQuota });
    const polluted = [
      [parse, post("parse", { ...parseInput, openingCash: 1_234_567 })],
      [
        parse,
        post("parse", {
          ...parseInput,
          items: [{ ...parseInput.items[0], amount: 1_234_567 }],
        }),
      ],
      [explain, post("explain", { ...explanation, transactions: [] })],
    ] as const;
    for (const [route, request] of polluted) {
      const response = await route(request);
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({ error: "bad_request" });
    }
    expect(consumeQuota).not.toHaveBeenCalled();
    expect(mocks.generateContent).not.toHaveBeenCalled();
  });

  it("shares the signed-in allowance across parse and explain calls", async () => {
    let calls = 0;
    mocks.access.mockImplementation(async (_, limit) => ({
      mode: "signed-in",
      async consumeQuota() {
        return calls++ < limit ? "allowed" : "limited";
      },
    }));
    for (let index = 0; index < 20; index++) {
      const response =
        index % 2 === 0
          ? await parse(post("parse", parseInput))
          : await explain(post("explain", explanation));
      expect(response.status).toBe(200);
    }
    const rejected = await explain(post("explain", explanation));
    expect(rejected.status).toBe(429);
    expect(await rejected.json()).toEqual({ error: "quota" });
    expect(rejected.headers.get("Retry-After")).toMatch(/^\d+$/u);
    expect(mocks.generateContent).toHaveBeenCalledTimes(20);
    expect(mocks.access.mock.calls.every(([, limit]) => limit === 20)).toBe(
      true,
    );
  });

  it.each([
    [429, 429, "provider_limited"],
    [408, 504, "timeout"],
    [504, 504, "timeout"],
    [403, 502, "unavailable"],
    [503, 503, "unavailable"],
  ])(
    "maps Gemini HTTP %i to a safe response and keeps the explanation fallback",
    async (providerStatus, responseStatus, code) => {
      const info = vi.spyOn(console, "info").mockImplementation(() => {});
      mocks.generateContent.mockRejectedValue(
        new ApiError({
          status: providerStatus,
          message: "private provider details",
        }),
      );

      const parsed = await parse(post("parse", parseInput));
      expect(parsed.status).toBe(responseStatus);
      expect(await parsed.json()).toEqual({ error: code });
      expect(twinErrorCodeSchema.safeParse(code).success).toBe(true);
      expect(parsed.headers.get("Cache-Control")).toBe("no-store");
      expect(parsed.headers.get("Retry-After")).toBeNull();

      const explained = await explain(post("explain", explanation));
      expect(explained.status).toBe(200);
      expect(await explained.json()).toEqual({
        text: `${copy.defer} ${copy.reserve}`,
        source: "template",
      });
      expect(mocks.generateContent).toHaveBeenCalledTimes(2);
      expect(info.mock.calls.map(([line]) => JSON.parse(line))).toEqual([
        {
          route: "/api/twin/parse",
          status: responseStatus,
          durationMs: expect.any(Number),
        },
        {
          route: "/api/twin/explain",
          status: 200,
          durationMs: expect.any(Number),
        },
      ]);
    },
  );

  it("rejects missing auth and notice, and does not log company input or provider errors", async () => {
    const log = vi.spyOn(console, "log");
    const warn = vi.spyOn(console, "warn");
    const error = vi.spyOn(console, "error");
    mocks.access.mockResolvedValueOnce({ error: "auth_required" });
    const noAuth = await parse(post("parse", parseInput));
    expect(noAuth.status).toBe(401);
    expect(await noAuth.json()).toEqual({ error: "auth_required" });
    mocks.access.mockResolvedValueOnce({ error: "notice_required" });
    const noNotice = await explain(post("explain", explanation));
    expect(noNotice.status).toBe(403);
    expect(await noNotice.json()).toEqual({ error: "notice_required" });
    expect(mocks.generateContent).not.toHaveBeenCalled();
    mocks.generateContent.mockRejectedValue(
      new Error("private financial fixture details"),
    );
    const upstreamFailure = await parse(post("parse", parseInput));
    expect(await upstreamFailure.json()).toEqual({ error: "unavailable" });
    const template = await explain(post("explain", explanation));
    expect(await template.json()).toEqual({
      text: `${copy.defer} ${copy.reserve}`,
      source: "template",
    });
    expect(log).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    expect(error).not.toHaveBeenCalled();
  });
});
