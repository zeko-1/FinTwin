import { afterEach, describe, expect, it, vi } from "vitest";
import { onRequestError, register } from "../instrumentation";

const fake = vi.hoisted(() => ({
  reportServerError: vi.fn(),
  startServerMonitoring: vi.fn(),
}));
vi.mock("./monitoring", () => fake);

const dsn = "http://fixture@127.0.0.1:4001/42";
const request = {
  path: "/ar/settings/invite?private=value",
  method: "POST",
  headers: { cookie: "fixture-cookie", authorization: "fixture-auth" },
};
const context = {
  routePath: "/[locale]/settings/invite",
  routerKind: "App Router",
  routeType: "action",
  revalidateReason: undefined,
} as const;

describe("Next server error hook", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetAllMocks();
  });

  it("passes only the route template, never the request or the error", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("SENTRY_DSN", dsn);
    await register();
    await onRequestError(new Error("private fixture error"), request, context);
    expect(fake.startServerMonitoring).toHaveBeenCalledOnce();
    expect(fake.reportServerError).toHaveBeenCalledExactlyOnceWith(
      context.routePath,
    );
  });

  it.each([
    { runtime: "edge", configured: dsn },
    { runtime: "nodejs", configured: "" },
  ] as const)(
    "leaves monitoring disabled for $runtime without eligible config",
    async ({ runtime, configured }) => {
      vi.stubEnv("NEXT_RUNTIME", runtime);
      vi.stubEnv("SENTRY_DSN", configured);
      await register();
      await onRequestError(
        new Error("private fixture error"),
        request,
        context,
      );
      expect(fake.startServerMonitoring).not.toHaveBeenCalled();
      expect(fake.reportServerError).not.toHaveBeenCalled();
    },
  );

  it("does not propagate monitoring failure to Next's original error handling", async () => {
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.stubEnv("SENTRY_DSN", dsn);
    fake.reportServerError.mockRejectedValue(new Error("fixture SDK failure"));
    await expect(
      onRequestError(new Error("private fixture error"), request, context),
    ).resolves.toBeUndefined();
  });
});
