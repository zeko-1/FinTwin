import { Buffer } from "node:buffer";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeAuthClient, sessionCookieName, type AuthCookies } from "./client";
import { authConfig, authPaths, parseAuthLocale } from "./config";
import { getVerifiedUser } from "./identity";

const { createServerClient } = vi.hoisted(() => ({
  createServerClient:
    vi.fn<
      (
        url: string,
        key: string,
        options: {
          cookies: AuthCookies;
          cookieOptions: Record<string, unknown>;
        },
      ) => void
    >(),
}));
vi.mock("@supabase/ssr", () => ({ createServerClient }));

const env = {
  NEXT_PUBLIC_SUPABASE_URL: "https://project.example.invalid",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_example-only",
};

function legacyKey(role: string) {
  const claims = Buffer.from(JSON.stringify({ role })).toString("base64url");
  return `e30.${claims}.example`;
}

describe("authentication settings", () => {
  it("accepts canonical HTTPS and the explicit loopback origins used locally", () => {
    expect(authConfig(env)).toEqual({
      supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
      publicKey: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      appOrigin: "http://127.0.0.1:3031",
    });
    expect(
      authConfig({
        ...env,
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
        AUTH_APP_ORIGIN: "http://[::1]:3031/",
      }),
    ).toMatchObject({
      supabaseUrl: "http://127.0.0.1:54321",
      appOrigin: "http://[::1]:3031",
    });
    expect(
      authConfig({ ...env, AUTH_APP_ORIGIN: "https://app.example.invalid/" })
        ?.appOrigin,
    ).toBe("https://app.example.invalid");
  });

  it.each([
    "http://app.example.invalid",
    "https://app.example.invalid/login",
    "https://app.example.invalid/#lead",
    "https://app.example.invalid/?confirmed=1",
    "https://username@app.example.invalid",
    "https://App.example.invalid",
    "http://127.1:3031",
    "javascript:alert(1)",
    "//app.example.invalid",
  ])(
    "rejects noncanonical or insecure origins for either connection field (%s)",
    (value) => {
      expect(authConfig({ ...env, AUTH_APP_ORIGIN: value })).toBeNull();
      expect(
        authConfig({ ...env, NEXT_PUBLIC_SUPABASE_URL: value }),
      ).toBeNull();
    },
  );

  it("accepts a legacy anonymous key and rejects elevated or malformed settings", () => {
    expect(
      authConfig({ ...env, NEXT_PUBLIC_SUPABASE_ANON_KEY: legacyKey("anon") })
        ?.publicKey,
    ).toBe(legacyKey("anon"));
    for (const key of [
      legacyKey("service_role"),
      legacyKey("authenticated"),
      "sb_secret_example-only",
      "e30.non-json.example",
      "",
      "sb_publishable_",
    ]) {
      expect(
        authConfig({ ...env, NEXT_PUBLIC_SUPABASE_ANON_KEY: key }),
      ).toBeNull();
    }
    expect(authConfig({})).toBeNull();
  });

  it("limits authentication paths to installed locales", () => {
    expect(parseAuthLocale("ar")).toBe("ar");
    expect(parseAuthLocale("en")).toBe("en");
    expect(parseAuthLocale("//elsewhere.example.invalid")).toBeNull();
    expect(parseAuthLocale("en/%2f")).toBeNull();
    expect(authPaths("ar")).toMatchObject({
      login: "/ar/login",
      callback: "/ar/login",
      home: "/ar",
    });
    expect(authPaths("en")).toMatchObject({
      login: "/en/login",
      callback: "/en/login",
      home: "/en",
    });
  });
});

describe("SSR client and verified identity", () => {
  beforeEach(() => createServerClient.mockClear());

  it.each([
    ["https://app.example.invalid", true],
    ["http://127.0.0.1:3031", false],
  ] as const)(
    "configures session cookies and preserves SDK cache headers on %s",
    async (origin, secure) => {
      const config = authConfig({ ...env, AUTH_APP_ORIGIN: origin });
      if (!config) throw new Error("Test auth config must be valid");
      const setAll = vi.fn<AuthCookies["setAll"]>();
      const cookies: AuthCookies = { getAll: () => [], setAll };
      makeAuthClient(config, cookies);
      expect(createServerClient).toHaveBeenCalledWith(
        config.supabaseUrl,
        config.publicKey,
        expect.objectContaining({
          cookieOptions: {
            name: sessionCookieName,
            path: "/",
            httpOnly: true,
            secure,
            sameSite: "lax",
          },
        }),
      );
      const used = createServerClient.mock.lastCall?.[2]?.cookies;
      const updates = [
        {
          name: sessionCookieName,
          value: "test-cookie",
          options: { path: "/" },
        },
      ];
      const cacheHeaders = {
        "Cache-Control": "private, no-store",
        Expires: "0",
        Pragma: "no-cache",
      };
      await used?.setAll(updates, cacheHeaders);
      expect(setAll).toHaveBeenCalledWith(updates, cacheHeaders);
    },
  );

  it("uses verified identity and does not trust a session object", async () => {
    const id = "7a000000-0000-4000-8000-000000000001";
    const getSession = vi
      .fn()
      .mockResolvedValue({ data: { session: { user: { id } } } });
    const getUser = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          user: { id: id.toUpperCase(), email: "fixture@example.invalid" },
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { user: { id: "invalid-id" } },
        error: null,
      })
      .mockResolvedValueOnce({
        data: { user: { id } },
        error: new Error("mock Auth error"),
      })
      .mockRejectedValueOnce(new Error("mock network error"));
    const client = { auth: { getUser, getSession } };
    await expect(getVerifiedUser(client)).resolves.toEqual({ id });
    await expect(getVerifiedUser(client)).resolves.toBeNull();
    await expect(getVerifiedUser(client)).resolves.toBeNull();
    await expect(getVerifiedUser(client)).resolves.toBeNull();
    expect(getUser).toHaveBeenCalledTimes(4);
    expect(getSession).not.toHaveBeenCalled();
  });
});
