import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sessionCookieName } from "./client";
import { demoCookieName, demoCookieValue } from "./flow-policy";
import { getTwinAccess } from "./twin-access";

const fake = vi.hoisted(() => ({
  cookies: vi.fn(),
  authStore: vi.fn(),
  getVerifiedUser: vi.fn(),
  readProfile: vi.fn(),
  client: { rpc: vi.fn() },
}));

vi.mock("next/headers", () => ({ cookies: fake.cookies }));
vi.mock("./next-server", () => ({ authStore: fake.authStore }));
vi.mock("./identity", () => ({ getVerifiedUser: fake.getVerifiedUser }));
vi.mock("./profile", () => ({ readProfile: fake.readProfile }));

const appHost = "app.example.invalid";
const appOrigin = `https://${appHost}`;
const dailyLimit = 5; // fixture, not the configured limit
const actor = { id: "12000000-0000-4000-8000-000000000001" };
const acceptedAt = "2025-03-31T12:00:00.000Z";
const profile = {
  userId: actor.id,
  locale: "ar",
  testTermsAcceptedAt: acceptedAt,
  aiNoticeAcceptedAt: acceptedAt,
};

function jar(entries: Record<string, string>) {
  fake.cookies.mockResolvedValue({
    get: (name: string) =>
      Object.hasOwn(entries, name) ? { name, value: entries[name] } : undefined,
    getAll: () =>
      Object.entries(entries).map(([name, value]) => ({ name, value })),
  });
}

function request(headers: HeadersInit = { host: appHost, origin: appOrigin }) {
  return new Request(`${appOrigin}/api/twin/parse`, {
    method: "POST",
    headers,
  });
}

describe("Twin access server gate", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
    jar({ [sessionCookieName]: "fixture-only" });
    fake.authStore.mockResolvedValue({
      config: { appOrigin },
      client: fake.client,
    });
    fake.getVerifiedUser.mockResolvedValue(actor);
    fake.readProfile.mockResolvedValue(profile);
    fake.client.rpc.mockResolvedValue({ data: true, error: null });
  });

  afterEach(() => vi.unstubAllEnvs());

  it("permits explicit demo mode without touching Auth or the quota database", async () => {
    jar({
      [demoCookieName]: demoCookieValue,
      [`${sessionCookieName}-code-verifier`]: "pending",
    });
    await expect(getTwinAccess(request(), dailyLimit)).resolves.toEqual({
      mode: "demo",
    });
    expect(fake.authStore).not.toHaveBeenCalled();
    expect(fake.client.rpc).not.toHaveBeenCalled();
  });

  it.each(["preview", "production", undefined])(
    "requires a verified account before accessing Fin on a hosted app (%s)",
    async (stage) => {
      vi.stubEnv("VERCEL", "1");
      vi.stubEnv("VERCEL_ENV", stage);
      jar({ [demoCookieName]: demoCookieValue });
      await expect(getTwinAccess(request(), dailyLimit)).resolves.toEqual({
        error: "auth_required",
      });
      expect(fake.authStore).not.toHaveBeenCalled();
      expect(fake.client.rpc).not.toHaveBeenCalled();
      jar({
        [demoCookieName]: demoCookieValue,
        [sessionCookieName]: "fixture-only",
      });
      await expect(getTwinAccess(request(), dailyLimit)).resolves.toMatchObject(
        {
          mode: "signed-in",
        },
      );
      expect(fake.getVerifiedUser).toHaveBeenCalledExactlyOnceWith(fake.client);
      expect(fake.client.rpc).not.toHaveBeenCalled();
    },
  );

  it("does not mistake cleared session cookie chunks for a signed-in identity", async () => {
    jar({
      [demoCookieName]: demoCookieValue,
      [sessionCookieName]: "",
      [`${sessionCookieName}.0`]: "",
    });
    fake.getVerifiedUser.mockResolvedValue(null);
    await expect(getTwinAccess(request(), dailyLimit)).resolves.toEqual({
      mode: "demo",
    });
    expect(fake.authStore).not.toHaveBeenCalled();
    expect(fake.client.rpc).not.toHaveBeenCalled();
  });

  it.each<Record<string, string>>([{}, { [demoCookieName]: "invalid" }])(
    "rejects absent signed-in and demo sessions",
    async (entries) => {
      jar(entries);
      await expect(getTwinAccess(request(), dailyLimit)).resolves.toEqual({
        error: "auth_required",
      });
      expect(fake.authStore).not.toHaveBeenCalled();
    },
  );

  it.each([
    new Headers({ host: appHost }),
    new Headers({ host: "wrong.example.invalid", origin: appOrigin }),
    new Headers({ host: appHost, origin: "https://wrong.example.invalid" }),
  ])(
    "rejects a missing or incorrect signed-in origin before auth",
    async (headers) => {
      await expect(
        getTwinAccess(request(headers), dailyLimit),
      ).resolves.toEqual({ error: "bad_request" });
      expect(fake.getVerifiedUser).not.toHaveBeenCalled();
      expect(fake.readProfile).not.toHaveBeenCalled();
      expect(fake.client.rpc).not.toHaveBeenCalled();
    },
  );

  it("does not fall back to demo when a signed-in cookie is invalid", async () => {
    jar({
      [demoCookieName]: demoCookieValue,
      [`${sessionCookieName}.0`]: "invalid",
    });
    fake.getVerifiedUser.mockResolvedValue(null);
    await expect(getTwinAccess(request(), dailyLimit)).resolves.toEqual({
      error: "auth_required",
    });
    expect(fake.authStore).toHaveBeenCalledExactlyOnceWith(true);
    expect(fake.getVerifiedUser).toHaveBeenCalledExactlyOnceWith(fake.client);
    expect(fake.readProfile).not.toHaveBeenCalled();
    expect(fake.client.rpc).not.toHaveBeenCalled();
  });

  it.each([
    [null, "auth_required"],
    [{ ...profile, testTermsAcceptedAt: undefined }, "auth_required"],
    [{ ...profile, aiNoticeAcceptedAt: undefined }, "notice_required"],
  ] as const)(
    "denies a request without required profile acknowledgements %#",
    async (value, error) => {
      fake.readProfile.mockResolvedValue(value);
      await expect(getTwinAccess(request(), dailyLimit)).resolves.toEqual({
        error,
      });
      expect(fake.readProfile).toHaveBeenCalledExactlyOnceWith(
        fake.client,
        actor.id,
      );
      expect(fake.client.rpc).not.toHaveBeenCalled();
    },
  );

  it("returns only a generic failure if profile access throws", async () => {
    fake.readProfile.mockRejectedValue(new Error("fixture internal error"));
    await expect(getTwinAccess(request(), dailyLimit)).resolves.toEqual({
      error: "unavailable",
    });
    expect(fake.client.rpc).not.toHaveBeenCalled();
  });

  it.each([
    [{ data: true, error: null }, "allowed"],
    [{ data: false, error: null }, "limited"],
    [{ data: null, error: { code: "42501" } }, "unavailable"],
    [{ data: "true", error: null }, "unavailable"],
  ] as const)(
    "reserves quota only when a validated call is ready %#",
    async (result, status) => {
      fake.client.rpc.mockResolvedValue(result);
      const access = await getTwinAccess(request(), dailyLimit);
      expect(fake.client.rpc).not.toHaveBeenCalled();
      if (!("mode" in access) || access.mode !== "signed-in")
        throw new Error("Expected signed-in access");
      await expect(access.consumeQuota()).resolves.toBe(status);
      expect(fake.client.rpc).toHaveBeenCalledExactlyOnceWith(
        "consume_ai_quota",
        { daily_limit: dailyLimit },
      );
    },
  );

  it("fails closed if the configured quota is invalid", async () => {
    const access = await getTwinAccess(request(), 0);
    if (!("mode" in access) || access.mode !== "signed-in")
      throw new Error("Expected signed-in access");
    await expect(access.consumeQuota()).resolves.toBe("unavailable");
    expect(fake.client.rpc).not.toHaveBeenCalled();
  });
});
