import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const {
  authStore,
  getVerifiedUser,
  forgetAuthCookies,
  accountRemover,
  remove,
  rpc,
} = vi.hoisted(() => ({
  authStore: vi.fn(),
  getVerifiedUser: vi.fn(),
  forgetAuthCookies: vi.fn(),
  accountRemover: vi.fn(),
  remove: vi.fn(),
  rpc: vi.fn(),
}));
vi.mock("@/modules/auth/next-server", () => ({ authStore, forgetAuthCookies }));
vi.mock("@/modules/auth/identity", () => ({ getVerifiedUser }));
vi.mock("@/modules/auth/account-admin", () => ({ accountRemover }));

const origin = "https://app.example.invalid";
const supabaseUrl = "https://project.example.invalid";
const userId = "b0de7910-c107-4628-a0e1-1dd83095f641";
const placeholder = "sb_secret_inert-test-key";
const ready = { data: "ready", error: null };
const transfer = { data: "transfer_required", error: null };

function request(
  body = "locale=en&confirmed=yes",
  extraHeaders: Record<string, string> = {},
) {
  return new Request(`${origin}/api/account/delete`, {
    method: "POST",
    body,
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      origin,
      host: new URL(origin).host,
      ...extraHeaders,
    },
  });
}

function expectRedirect(response: Response, path: string) {
  expect(response.status).toBe(303);
  expect(response.headers.get("location")).toBe(origin + path);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
}

describe("self-service deletion endpoint", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", placeholder);
    authStore.mockResolvedValue({
      config: { appOrigin: origin, supabaseUrl },
      client: { rpc },
    });
    getVerifiedUser.mockResolvedValue({ id: userId });
    rpc.mockResolvedValue(ready);
    accountRemover.mockReturnValue(remove);
    remove.mockResolvedValue(true);
  });
  afterEach(() => vi.unstubAllEnvs());

  it.each([
    ["origin", "https://other.example.invalid"],
    ["host", "other.example.invalid"],
    ["sec-fetch-site", "cross-site"],
  ])("rejects foreign requests before verification: %s", async (key, value) => {
    const response = await POST(request(undefined, { [key]: value }));
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "denied" });
    expect(getVerifiedUser).not.toHaveBeenCalled();
    expect(accountRemover).not.toHaveBeenCalled();
  });

  it("never deletes for a missing or invalid session", async () => {
    getVerifiedUser.mockResolvedValue(null);
    expectRedirect(await POST(request()), "/en/login");
    expect(rpc).not.toHaveBeenCalled();
    expect(accountRemover).not.toHaveBeenCalled();
  });

  it.each([
    "locale=en&confirmed=no",
    "locale=en&confirmed=yes&confirmed=yes",
    "locale=en&confirmed=yes&userId=foreign",
    "locale=en&locale=ar",
  ])("validates explicit consent and denies target input: %s", async (body) => {
    expectRedirect(
      await POST(request(body)),
      "/en/settings?status=account-invalid",
    );
    expect(rpc).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it("limits bytes before accepting a form", async () => {
    expectRedirect(
      await POST(
        request(`locale=en&confirmed=yes&payload=${"x".repeat(2000)}`),
      ),
      "/ar/settings?status=account-invalid",
    );
    expect(accountRemover).not.toHaveBeenCalled();
  });

  it("refuses a last owner with other members without starting removal", async () => {
    rpc.mockResolvedValue(transfer);
    expectRedirect(
      await POST(request()),
      "/en/settings?status=transfer-required",
    );
    expect(rpc).toHaveBeenCalledExactlyOnceWith("account_delete_status");
    expect(accountRemover).not.toHaveBeenCalled();
    expect(forgetAuthCookies).not.toHaveBeenCalled();
  });

  it("does not remove data or sign out when the admin credential is unavailable", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", undefined);
    accountRemover.mockReturnValue(null);
    expectRedirect(
      await POST(request()),
      "/en/settings?status=account-unavailable",
    );
    expect(accountRemover).toHaveBeenCalledExactlyOnceWith(
      supabaseUrl,
      undefined,
    );
    expect(remove).not.toHaveBeenCalled();
    expect(forgetAuthCookies).not.toHaveBeenCalled();
  });

  it("fails closed when preflight returns an error or unknown status", async () => {
    rpc
      .mockResolvedValueOnce({ error: new Error("internal details") })
      .mockResolvedValueOnce({ data: "unexpected", error: null });
    for (let i = 0; i < 2; i++) {
      expectRedirect(
        await POST(request()),
        "/en/settings?status=account-unavailable",
      );
    }
    expect(accountRemover).not.toHaveBeenCalled();
  });

  it("reports a transfer blocker found by the transaction after preflight", async () => {
    rpc.mockResolvedValueOnce(ready).mockResolvedValueOnce(transfer);
    remove.mockResolvedValue(false);
    expectRedirect(
      await POST(request()),
      "/en/settings?status=transfer-required",
    );
    expect(remove).toHaveBeenCalledExactlyOnceWith(userId);
    expect(forgetAuthCookies).not.toHaveBeenCalled();
  });

  it("only deletes the verified account and then clears auth cookies", async () => {
    expectRedirect(await POST(request()), "/en/login?status=account-deleted");
    expect(accountRemover).toHaveBeenCalledExactlyOnceWith(
      supabaseUrl,
      placeholder,
    );
    expect(remove).toHaveBeenCalledExactlyOnceWith(userId);
    expect(forgetAuthCookies).toHaveBeenCalledOnce();
  });
});
