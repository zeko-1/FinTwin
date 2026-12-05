import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthCookies } from "./client";
import type { AuthConfig } from "./config";
import {
  demoCookieName,
  demoCookieValue,
  emailCookieName,
  signedInDemoCookieName,
} from "./flow-policy";
import { applyAuthProxy } from "./proxy-session";

const { authConfig, makeAuthClient, getVerifiedUser, exchangeCodeForSession } =
  vi.hoisted(() => ({
    authConfig: vi.fn<() => AuthConfig | null>(),
    makeAuthClient:
      vi.fn<(config: AuthConfig, cookies: AuthCookies) => unknown>(),
    getVerifiedUser:
      vi.fn<(client: unknown) => Promise<{ id: string } | null>>(),
    exchangeCodeForSession: vi.fn<
      (code: string) => Promise<{
        data: { session: object | null };
        error: Error | null;
      }>
    >(),
  }));
vi.mock("./config", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./config")>()),
  authConfig,
}));
vi.mock("./client", () => ({
  makeAuthClient,
  sessionCookieName: "fintwin-session",
}));
vi.mock("./identity", () => ({ getVerifiedUser }));

const config = {
  supabaseUrl: "https://project.example.invalid",
  publicKey: "sb_publishable_inert-test-key",
  appOrigin: "https://app.example.invalid",
};
const privateHeaders = {
  "Cache-Control": "private, no-cache, no-store, must-revalidate, max-age=0",
  Expires: "0",
  Pragma: "no-cache",
};
const identity = { id: "70000000-0000-4000-8000-000000000001" };
const pkceCode = "example-email-pkce-code_5";
const emailHash = "example-token-hash_only-for-tests";
const client = { auth: { exchangeCodeForSession } };

function request(
  path: string,
  init?: ConstructorParameters<typeof NextRequest>[1],
  origin = config.appOrigin,
) {
  const url = new URL(path, origin);
  const headers = new Headers(init?.headers);
  if (!headers.has("host")) headers.set("host", url.host);
  const incoming = new NextRequest(url, { ...init, headers });
  return applyAuthProxy(incoming, new Headers(incoming.headers));
}

function refreshCookie() {
  const cookies = makeAuthClient.mock.lastCall?.[1];
  if (!cookies) throw new Error("Expected an SSR cookie bridge");
  return cookies.setAll(
    [
      {
        name: "fintwin-session.0",
        value: "refreshed",
        options: { path: "/", httpOnly: true, sameSite: "lax", secure: true },
      },
    ],
    privateHeaders,
  );
}

describe("authentication proxy", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("VERCEL", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
    authConfig.mockReturnValue(config);
    makeAuthClient.mockReturnValue(client);
    getVerifiedUser.mockResolvedValue(identity);
    exchangeCodeForSession.mockResolvedValue({
      data: { session: {} },
      error: null,
    });
  });

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    "/ar/onboarding",
    "/en/data",
    "/en/dashboard",
    "/ar/lab",
    "/ar/decisions?next=https://elsewhere.example.invalid",
    "/en/decisions/print?run=fixture",
    "/ar/settings",
  ])(
    "checks the session before opening %s and leaves membership to the page",
    async (path) => {
      const anonymous = await request(path);
      expect(anonymous.status).toBe(303);
      expect(anonymous.headers.get("location")).toBe(
        new URL(`/${path.split("/")[1]}/login`, config.appOrigin).href,
      );
      expect(getVerifiedUser).not.toHaveBeenCalled();
      const init = { headers: { cookie: "fintwin-session.0=fixture" } };
      const authenticated = await request(path, init);
      expect(authenticated.headers.get("x-middleware-next")).toBe("1");
      expect(authenticated.headers.get("cache-control")).toBe(
        "private, no-store",
      );
      getVerifiedUser.mockResolvedValue(null);
      expect((await request(path, init)).status).toBe(303);
    },
  );

  it("still admits a demo to saved decisions and the print fallback", async () => {
    for (const path of ["/ar/decisions", "/en/decisions/print?run=fixture"]) {
      const response = await request(path, {
        headers: { cookie: `${demoCookieName}=${demoCookieValue}` },
      });
      expect(response.headers.get("x-middleware-next")).toBe("1");
    }
    expect(makeAuthClient).not.toHaveBeenCalled();
  });

  it.each(["preview", "production", undefined])(
    "requires a verified session for hosted workspace routes (%s)",
    async (stage) => {
      vi.stubEnv("VERCEL", "1");
      vi.stubEnv("VERCEL_ENV", stage);
      for (const path of ["/ar/lab", "/en/decisions/print?run=fixture"]) {
        const response = await request(path, {
          headers: { cookie: `${demoCookieName}=${demoCookieValue}` },
        });
        expect(response.status).toBe(303);
        expect(response.headers.get("location")).toBe(
          new URL(`/${path.split("/")[1]}/login`, config.appOrigin).href,
        );
        expect(response.headers.get("cache-control")).toContain("no-store");
      }
      expect(getVerifiedUser).not.toHaveBeenCalled();
      const signedIn = await request("/ar/lab", {
        headers: {
          cookie: `${demoCookieName}=${demoCookieValue}; fintwin-session.0=fixture`,
        },
      });
      expect(signedIn.headers.get("x-middleware-next")).toBe("1");
      expect(getVerifiedUser).toHaveBeenCalledExactlyOnceWith(client);
    },
  );

  it("does not let the demo marker open signed-in onboarding", async () => {
    const demo = await request("/ar/onboarding", {
      headers: { cookie: `${demoCookieName}=${demoCookieValue}` },
    });
    expect(demo.status).toBe(303);
    expect(getVerifiedUser).not.toHaveBeenCalled();
  });

  it("admits an explicit fictional demo without opening the authenticated client", async () => {
    const response = await request("/ar/lab?company=other-workspace", {
      headers: {
        cookie: `${demoCookieName}=${demoCookieValue}; fintwin-session.0=fixture`,
      },
    });
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(response.headers.get("location")).toBeNull();
    expect(authConfig).not.toHaveBeenCalled();
    expect(makeAuthClient).not.toHaveBeenCalled();
  });

  it("keeps a demo-only loopback request on the active local port", async () => {
    authConfig.mockReturnValue(null);
    const origin = "http://127.0.0.1:3032";
    const protectedPage = await request("/ar/data", undefined, origin);
    expect(protectedPage.status).toBe(303);
    expect(protectedPage.headers.get("location")).toBe(
      new URL("/ar/login", origin).href,
    );
    const demoPage = await request(
      "/ar/data",
      {
        headers: { cookie: `${demoCookieName}=${demoCookieValue}` },
      },
      origin,
    );
    expect(demoPage.headers.get("x-middleware-next")).toBe("1");
    expect(demoPage.headers.get("location")).toBeNull();
    expect(makeAuthClient).not.toHaveBeenCalled();
  });

  it("rejects an unconfigured remote callback and lets the server guard handle the workspace", async () => {
    authConfig.mockReturnValue(null);
    const callback = await request(`/ar/login?code=${pkceCode}`);
    expect(callback.status).toBe(400);
    expect(callback.headers.get("location")).toBeNull();
    expect(callback.headers.get("cache-control")).toContain("no-store");
    const workspace = await request("/ar/data");
    expect(workspace.headers.get("x-middleware-next")).toBe("1");
    expect(workspace.headers.get("location")).toBeNull();
    expect(makeAuthClient).not.toHaveBeenCalled();
  });

  it("opens the login form but handles callbacks only on an exact login GET", async () => {
    const login = await request("/en/login", {
      headers: { cookie: "fintwin-session-shadow=unrelated" },
    });
    expect(login.headers.get("x-middleware-next")).toBe("1");
    expect(login.headers.get("cache-control")).toContain("no-store");
    await request(`/en/login-other?code=${pkceCode}`);
    await request(`/en/login?code=${pkceCode}`, { method: "POST" });
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
    expect(getVerifiedUser).not.toHaveBeenCalled();
  });

  it("does not treat empty cookies or pending PKCE challenges as an account session", async () => {
    const response = await request("/en/dashboard", {
      headers: {
        cookie: "fintwin-session=; fintwin-session-code-verifier.0=fixture",
      },
    });
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      `${config.appOrigin}/en/login`,
    );
    expect(getVerifiedUser).not.toHaveBeenCalled();
  });

  it("stores an email challenge for explicit confirmation and strips query parameters", async () => {
    const response = await request(
      `/ar/login?token_hash=${emailHash}&type=email&next=https://elsewhere.example.invalid`,
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      new URL("/ar/login", config.appOrigin).href,
    );
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.cookies.get(emailCookieName)).toMatchObject({
      value: emailHash,
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: 300,
    });
    expect(response.cookies.get("fintwin-session.0")).toBeUndefined();
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
    expect(getVerifiedUser).not.toHaveBeenCalled();
  });

  it("exchanges a PKCE code from the default email link, forwards the SDK cookies and clears pending demo and email state", async () => {
    exchangeCodeForSession.mockImplementation(async () => {
      await refreshCookie();
      return { data: { session: {} }, error: null };
    });
    const response = await request(
      `/en/login?code=${pkceCode}&next=//elsewhere.example.invalid`,
      {
        headers: {
          cookie: `${demoCookieName}=${demoCookieValue}; ${emailCookieName}=${emailHash}`,
        },
      },
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      new URL("/en/login", config.appOrigin).href,
    );
    expect(exchangeCodeForSession).toHaveBeenCalledExactlyOnceWith(pkceCode);
    expect(response.cookies.get("fintwin-session.0")).toMatchObject({
      value: "refreshed",
      httpOnly: true,
      secure: true,
      sameSite: "lax",
    });
    expect(response.cookies.get(demoCookieName)).toMatchObject({
      value: "",
      maxAge: 0,
    });
    expect(response.cookies.get(signedInDemoCookieName)).toMatchObject({
      value: "",
      maxAge: 0,
    });
    expect(response.cookies.get(emailCookieName)).toMatchObject({
      value: "",
      maxAge: 0,
    });
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("expires")).toBe("0");
    expect(response.headers.get("pragma")).toBe("no-cache");
  });

  it("provides refreshed cookies to SSR and keeps unrelated request headers", async () => {
    getVerifiedUser.mockImplementation(async () => {
      await refreshCookie();
      return identity;
    });
    const csp = "script-src 'self' 'nonce-fixture'";
    const response = await request("/en/login", {
      headers: {
        cookie: "fintwin-session.0=old; preference=fixture",
        "content-security-policy": csp,
      },
    });
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(getVerifiedUser).toHaveBeenCalledExactlyOnceWith(client);
    expect(response.headers.get("x-middleware-request-cookie")).toContain(
      "fintwin-session.0=refreshed",
    );
    expect(response.headers.get("x-middleware-request-cookie")).toContain(
      "preference=fixture",
    );
    expect(
      response.headers.get("x-middleware-request-content-security-policy"),
    ).toBe(csp);
    expect(response.cookies.get("fintwin-session.0")?.value).toBe("refreshed");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("expires")).toBe("0");
    expect(response.headers.get("pragma")).toBe("no-cache");
  });

  it.each([
    `code=${pkceCode}&code=duplicate`,
    `code=${pkceCode}&token_hash=${emailHash}&type=email`,
    `token_hash=${emailHash}&type=invite`,
    "code=https%3A%2F%2Felsewhere.example.invalid",
    "error=provider&error_description=internal-detail",
  ])(
    "rejects malformed or denied callbacks and uses a fixed error location",
    async (query) => {
      const response = await request(`/ar/login?${query}`);
      expect(response.status).toBe(303);
      expect(response.headers.get("location")).toBe(
        new URL("/ar/login?status=auth-error", config.appOrigin).href,
      );
      expect(response.headers.get("cache-control")).toContain("no-store");
      expect(response.cookies.get(emailCookieName)).toBeUndefined();
      expect(exchangeCodeForSession).not.toHaveBeenCalled();
    },
  );

  it("uses only the configured origin when the incoming callback uses an untrusted host", async () => {
    const response = await request(
      `/ar/login?code=${pkceCode}`,
      undefined,
      "https://elsewhere.example.invalid",
    );
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      new URL("/ar/login?status=auth-error", config.appOrigin).href,
    );
    expect(exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("uses a generic login error when the email PKCE exchange fails", async () => {
    exchangeCodeForSession.mockRejectedValue(
      new Error("fixture-private-provider-details"),
    );
    const response = await request(`/en/login?code=${pkceCode}`);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      new URL("/en/login?status=auth-error", config.appOrigin).href,
    );
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.cookies.get(demoCookieName)).toBeUndefined();
    expect(response.cookies.get(emailCookieName)).toBeUndefined();
  });
});
