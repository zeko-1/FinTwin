import { once } from "node:events";
import { createServer, type IncomingHttpHeaders } from "node:http";
import { gunzipSync } from "node:zlib";
import { getClient } from "@sentry/nextjs";
import { expect, it, vi } from "vitest";
import { onRequestError, register } from "../instrumentation";

type Received = {
  method?: string;
  url?: string;
  headers: IncomingHttpHeaders;
  body: Buffer;
};

it("delivers a scrubbed Next server failure over an actual loopback Sentry transport", async () => {
  const received: Received[] = [];
  const receiver = createServer((request, response) => {
    const chunks: Buffer[] = [];
    let size = 0;
    request.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size <= 16_384) chunks.push(chunk);
    });
    request.once("end", () => {
      if (size > 16_384) {
        response.writeHead(413).end();
        return;
      }
      received.push({
        method: request.method,
        url: request.url,
        headers: request.headers,
        body: Buffer.concat(chunks),
      });
      response.writeHead(200, { "Content-Type": "application/json" }).end("{}");
    });
  });
  const listening = once(receiver, "listening");
  receiver.listen({ host: "127.0.0.1", port: 0 });
  await listening;

  try {
    const address = receiver.address();
    if (!address || typeof address === "string")
      throw new Error("Loopback fixture could not start");

    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("SENTRY_DSN", `http://fixture@127.0.0.1:${address.port}/42`);
    // The test must never forward the fixture to a proxy outside the process.
    for (const name of [
      "HTTP_PROXY",
      "http_proxy",
      "HTTPS_PROXY",
      "https_proxy",
      "ALL_PROXY",
      "all_proxy",
    ])
      vi.stubEnv(name, undefined);
    vi.stubEnv("NO_PROXY", "127.0.0.1");
    vi.stubEnv("no_proxy", "127.0.0.1");

    const privateMarker = "fictional-cash-fixture-private";
    const error = new Error(`Failure contained ${privateMarker}`, {
      cause: { receipt: privateMarker, amount: 9_876_543 },
    });
    await register();
    await onRequestError(
      error,
      {
        method: "POST",
        path: `/api/twin/parse?data=${privateMarker}`,
        headers: {
          cookie: `fixture=${privateMarker}`,
          authorization: `Bearer ${privateMarker}`,
          "x-fixture": privateMarker,
        },
      },
      {
        routerKind: "App Router",
        routePath: "/api/twin/parse",
        routeType: "route",
        revalidateReason: undefined,
      },
    );

    expect(received).toHaveLength(1);
    const envelope = received[0];
    expect(envelope.method).toBe("POST");
    const endpoint = new URL(envelope.url ?? "/", "http://127.0.0.1");
    expect(endpoint.pathname).toBe("/api/42/envelope/");
    expect([...endpoint.searchParams.keys()].sort()).toEqual([
      "sentry_client",
      "sentry_key",
      "sentry_version",
    ]);
    expect(endpoint.searchParams.get("sentry_key")).toBe("fixture");
    expect(envelope.headers).not.toHaveProperty("cookie");
    expect(envelope.headers).not.toHaveProperty("authorization");
    expect(envelope.headers).not.toHaveProperty("x-fixture");
    const body = (
      envelope.headers["content-encoding"] === "gzip"
        ? gunzipSync(envelope.body)
        : envelope.body
    ).toString("utf8");
    expect(body).not.toContain(privateMarker);
    expect(body).not.toMatch(/\b9876543\b/u);

    const lines = body.trimEnd().split("\n");
    expect(lines).toHaveLength(3);
    const header = JSON.parse(lines[0]);
    const event = JSON.parse(lines[2]);
    expect(header).toEqual({
      event_id: expect.stringMatching(/^[a-f0-9]{32}$/u),
      sent_at: expect.any(String),
      sdk: expect.objectContaining({ name: "sentry.javascript.nextjs" }),
    });
    expect(JSON.parse(lines[1])).toEqual({ type: "event" });
    expect(event).toEqual({
      event_id: header.event_id,
      timestamp: expect.any(Number),
      platform: "node",
      level: "error",
      message: "FinTwin server error",
      tags: { route: "/api/twin/parse" },
      fingerprint: ["fintwin-server-error", "/api/twin/parse"],
      sdk: expect.objectContaining({ name: "sentry.javascript.nextjs" }),
    });
  } finally {
    await getClient()?.close(100);
    receiver.closeAllConnections();
    await new Promise<void>((done) => receiver.close(() => done()));
    vi.unstubAllEnvs();
  }
});
