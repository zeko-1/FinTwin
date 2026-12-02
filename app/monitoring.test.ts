import { captureEvent, getClient, getIsolationScope } from "@sentry/nextjs";
import { describe, expect, it, vi } from "vitest";
import { createServerMonitoring } from "./monitoring";

const localDsn = "http://fixture@127.0.0.1:4001/42";
const marker = "fictional-private-marker";

describe("server-only monitoring", () => {
  it.each([
    undefined,
    " ",
    "not-a-dsn",
    "http://fixture@report.example.invalid/42",
    "https://fixture:password@report.example.invalid/42",
    "https://fixture@report.example.invalid/42?data=fixture",
    "https://fixture@report.example.invalid/not-a-project",
  ])("does not initialize for missing/unsafe configuration %#", (dsn) => {
    const transport = vi.fn();
    expect(createServerMonitoring(dsn, transport)).toBeNull();
    expect(transport).not.toHaveBeenCalled();
  });

  it("sends only its own reconstructed event through the real SDK transport", async () => {
    const envelopes: unknown[] = [];
    const monitor = createServerMonitoring(localDsn, () => ({
      send: async (envelope) => {
        envelopes.push(envelope);
        return { statusCode: 200 };
      },
      flush: async () => true,
    }));
    const client = getClient();
    expect(monitor).not.toBeNull();
    expect(client).toBeDefined();
    // Exercise beforeSend with a polluted SDK event and attachment scope.
    const scope = getIsolationScope();
    scope.addAttachment({ filename: `${marker}.txt`, data: marker });
    client?.addEventProcessor((event) => ({
      ...event,
      message: marker,
      request: {
        url: `https://fixture.invalid/${marker}`,
        headers: { cookie: marker },
        data: marker,
      },
      user: { email: `${marker}@example.invalid` },
      breadcrumbs: [{ message: marker }],
      contexts: { leaked: { data: marker } },
      exception: {
        values: [
          { value: marker, stacktrace: { frames: [{ filename: marker }] } },
        ],
      },
      extra: { key: marker },
    }));
    try {
      captureEvent({
        message: "FinTwin server error",
        tags: { route: "/api/twin/parse" },
      });
      await monitor?.report("/api/twin/parse");
      await monitor?.report(`/ar/secret/${marker}?cookie=${marker}`);
      expect(envelopes).toHaveLength(2);
      expect(JSON.stringify(envelopes)).not.toContain(marker);
      for (const [index, route] of ["/api/twin/parse", "other"].entries()) {
        expect(envelopes[index]).not.toEqual([
          expect.objectContaining({ trace: expect.anything() }),
          expect.anything(),
        ]);
        expect(envelopes[index]).toEqual([
          expect.objectContaining({
            event_id: expect.stringMatching(/^[a-f0-9]{32}$/u),
          }),
          [
            [
              { type: "event" },
              {
                type: undefined,
                event_id: expect.stringMatching(/^[a-f0-9]{32}$/u),
                timestamp: expect.any(Number),
                platform: "node",
                level: "error",
                message: "FinTwin server error",
                tags: { route },
                fingerprint: ["fintwin-server-error", route],
                sdk: expect.objectContaining({
                  name: "sentry.javascript.nextjs",
                }),
              },
            ],
          ],
        ]);
      }
    } finally {
      scope.clearAttachments();
      await client?.close(100);
    }
  });
});
