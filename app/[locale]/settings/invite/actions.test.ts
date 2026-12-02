import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthLocale } from "@/modules/auth/config";
import { acceptCompanyInvitation } from "./actions";

const mocks = vi.hoisted(() => ({
  companySession: vi.fn(),
  rpc: vi.fn(),
  setActiveCompany: vi.fn(),
}));
vi.mock("@/modules/auth/company-session", () => ({
  companySession: mocks.companySession,
}));
vi.mock("@/modules/auth/active-company", () => ({
  setActiveCompany: mocks.setActiveCompany,
}));

const token = "0011223344556677".repeat(4);
const companyId = "32000000-0000-4000-8000-000000000089";
const store = { client: { rpc: mocks.rpc } };

describe("T22 invitation acceptance", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.companySession.mockResolvedValue(store);
    mocks.rpc.mockResolvedValue({ data: companyId, error: null });
  });

  it("does not call auth or the RPC without valid input and explicit confirmation", async () => {
    expect(await acceptCompanyInvitation("ar", token, false)).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await acceptCompanyInvitation("en", `#${token}`, true)).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(
      await acceptCompanyInvitation("de" as AuthLocale, token, true),
    ).toEqual({ ok: false, error: "invalid" });
    expect(mocks.companySession).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("never attempts acceptance without a verified same-origin session", async () => {
    mocks.companySession.mockResolvedValueOnce(null);
    expect(await acceptCompanyInvitation("en", token, true)).toEqual({
      ok: false,
      error: "auth_required",
    });
    expect(mocks.companySession).toHaveBeenCalledExactlyOnceWith("en", true);
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(mocks.setActiveCompany).not.toHaveBeenCalled();
  });

  it("activates only the company returned by the authenticated acceptance RPC", async () => {
    expect(await acceptCompanyInvitation("ar", token, true)).toEqual({
      ok: true,
    });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("accept_invitation", {
      token,
    });
    expect(mocks.setActiveCompany).toHaveBeenCalledExactlyOnceWith(
      store,
      companyId,
    );
  });

  it.each([
    ["22023", "invalid"],
    ["42501", "auth_required"],
    ["unexpected", "unavailable"],
  ])(
    "does not expose RPC errors or change company preference after %s",
    async (code, error) => {
      mocks.rpc.mockResolvedValueOnce({
        data: null,
        error: { code, message: token },
      });
      expect(await acceptCompanyInvitation("ar", token, true)).toEqual({
        ok: false,
        error,
      });
      expect(mocks.setActiveCompany).not.toHaveBeenCalled();
    },
  );

  it("rejects a malformed RPC response without changing company preference", async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: "not-a-company-uuid",
      error: null,
    });
    expect(await acceptCompanyInvitation("ar", token, true)).toEqual({
      ok: false,
      error: "unavailable",
    });
    expect(mocks.setActiveCompany).not.toHaveBeenCalled();
  });
});
