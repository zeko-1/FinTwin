import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./health/route";
import { logApiRoute } from "./route-log";

const marker = "fintwin-fictional-sensitive-marker";

afterEach(() => vi.restoreAllMocks());

describe("minimal uptime and route logs", () => {
  it("serves uncached liveness and logs exactly three data-free fields", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const response = await GET(
      new Request(`https://app.example.invalid/api/health?fixture=${marker}`, {
        headers: { cookie: marker, "x-test": marker },
      }),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ status: "ok" });
    expect(log).toHaveBeenCalledOnce();
    const output = log.mock.calls[0][0];
    expect(output).not.toContain(marker);
    expect(JSON.parse(output)).toEqual({
      route: "/api/health",
      status: 200,
      durationMs: expect.any(Number),
    });
  });

  it("records the handler status and does not log request data or a thrown error", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    const request = new Request(
      `https://app.example.invalid/api/twin/parse?fixture=${marker}`,
      {
        method: "POST",
        body: JSON.stringify({ text: marker }),
      },
    );
    const declined = logApiRoute(
      "/api/twin/parse",
      async () => new Response(marker, { status: 429 }),
    );
    const unexpected = logApiRoute("/api/twin/parse", async () => {
      throw new Error(marker);
    });
    expect((await declined(request)).status).toBe(429);
    const failure = await unexpected(request);
    expect(failure.status).toBe(500);
    expect(failure.headers.get("Cache-Control")).toBe("no-store");
    expect(await failure.json()).toEqual({ error: "unavailable" });
    const records = log.mock.calls.map(([value]) => JSON.parse(value));
    expect(records).toEqual(
      [429, 500].map((status) => ({
        route: "/api/twin/parse",
        status,
        durationMs: expect.any(Number),
      })),
    );
    expect(JSON.stringify(records)).not.toContain(marker);
  });
});
