import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthLocale } from "@/modules/auth/config";
import {
  runResultSchema,
  scenarioSchema,
  snapshotSchema,
} from "@/modules/schemas";
import {
  contractFixtures,
  fixtureCompanyId,
} from "@/modules/storage/contract-fixture";
import { deleteCompanyData, exportCompanyData } from "./actions";

const mocks = vi.hoisted(() => ({
  companySession: vi.fn(),
  listCompanies: vi.fn(),
  storageForSession: vi.fn(),
  exportCompany: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock("@/modules/auth/company-session", () => ({
  companySession: mocks.companySession,
}));
vi.mock("@/modules/auth/company", async (original) => ({
  ...(await original<typeof import("@/modules/auth/company")>()),
  listCompanies: mocks.listCompanies,
}));
vi.mock("@/modules/storage", () => ({
  storageForSession: mocks.storageForSession,
}));

const client = { rpc: mocks.rpc };
const companyId = fixtureCompanyId;
const otherCompanyId = "70000000-0000-4000-8000-000000000009";
const name = "شركة تجريبية";
const company = { id: companyId, name };
const owner = { company, membership: { role: "owner", companyId } };
const { snapshot, preview, first } = contractFixtures(companyId);
const bundle = {
  companyId,
  snapshots: [snapshot],
  scenarios: [preview],
  runs: [first],
};

describe("T21 company settings actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.companySession.mockResolvedValue({ client });
    mocks.listCompanies.mockResolvedValue([owner]);
    mocks.storageForSession.mockReturnValue({
      exportCompany: mocks.exportCompany,
    });
    mocks.exportCompany.mockResolvedValue(bundle);
    mocks.rpc.mockResolvedValue({ data: true, error: null });
  });

  it.each(["owner", "editor", "viewer"] as const)(
    "exports validated JSON for a signed-in %s",
    async (role) => {
      mocks.listCompanies.mockResolvedValue([
        { ...owner, membership: { companyId, role } },
      ]);
      mocks.exportCompany.mockResolvedValue({
        ...bundle,
        invitations: [{ token_hash: "fictional-private-marker" }],
      });
      const response = await exportCompanyData("ar", companyId);
      expect(response.ok).toBe(true);
      if (!response.ok) throw new Error("expected export");
      const decoded = JSON.parse(response.json);
      expect(decoded).toStrictEqual(bundle);
      expect(snapshotSchema.parse(decoded.snapshots[0])).toStrictEqual(
        snapshot,
      );
      expect(scenarioSchema.parse(decoded.scenarios[0])).toStrictEqual(preview);
      expect(runResultSchema.parse(decoded.runs[0])).toStrictEqual(first);
      expect(response.json).not.toContain("fictional-private-marker");
      expect(mocks.companySession).toHaveBeenCalledExactlyOnceWith("ar", true);
      expect(mocks.listCompanies).toHaveBeenCalledExactlyOnceWith(
        client,
        companyId,
      );
      expect(mocks.storageForSession).toHaveBeenCalledExactlyOnceWith({
        mode: "signed-in",
        client,
        companyId,
      });
      expect(mocks.exportCompany).toHaveBeenCalledExactlyOnceWith(companyId);
      expect(mocks.rpc).not.toHaveBeenCalled();
    },
  );

  it("rejects unsupported locales and malformed company IDs before auth or storage", async () => {
    expect(await exportCompanyData("de" as AuthLocale, companyId)).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(await deleteCompanyData("en", "demo-distributor", name)).toEqual({
      ok: false,
      error: "invalid",
    });
    expect(mocks.companySession).not.toHaveBeenCalled();
    expect(mocks.listCompanies).not.toHaveBeenCalled();
    expect(mocks.storageForSession).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("rejects a request without a verified same-origin company session", async () => {
    mocks.companySession.mockResolvedValue(null);
    expect(await exportCompanyData("en", companyId)).toEqual({
      ok: false,
      error: "denied",
    });
    expect(await deleteCompanyData("en", companyId, name)).toEqual({
      ok: false,
      error: "denied",
    });
    expect(mocks.companySession).toHaveBeenCalledWith("en", true);
    expect(mocks.listCompanies).not.toHaveBeenCalled();
    expect(mocks.storageForSession).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("does not accept a foreign target or mismatched membership", async () => {
    expect(await exportCompanyData("ar", otherCompanyId)).toEqual({
      ok: false,
      error: "denied",
    });
    expect(mocks.listCompanies).toHaveBeenCalledWith(client, otherCompanyId);
    mocks.listCompanies.mockResolvedValue([
      { ...owner, membership: { role: "owner", companyId: otherCompanyId } },
    ]);
    expect(await deleteCompanyData("ar", companyId, name)).toEqual({
      ok: false,
      error: "denied",
    });
    expect(mocks.storageForSession).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("does not return a corrupt or incorrectly scoped export", async () => {
    mocks.exportCompany.mockResolvedValueOnce({
      ...bundle,
      companyId: otherCompanyId,
    });
    expect(await exportCompanyData("en", companyId)).toEqual({
      ok: false,
      error: "unavailable",
    });
    mocks.exportCompany.mockRejectedValueOnce(new Error("private fixture row"));
    expect(await exportCompanyData("en", companyId)).toEqual({
      ok: false,
      error: "unavailable",
    });
  });

  it.each(["editor", "viewer"] as const)(
    "does not ask the RPC to delete for an %s",
    async (role) => {
      mocks.listCompanies.mockResolvedValue([
        { ...owner, membership: { companyId, role } },
      ]);
      expect(await deleteCompanyData("en", companyId, name)).toEqual({
        ok: false,
        error: "denied",
      });
      expect(mocks.rpc).not.toHaveBeenCalled();
    },
  );

  it("requires exact confirmation and calls only the owner-authorized RPC with the scoped company ID", async () => {
    for (const text of ["", "احذف", `${name} 2`, "x".repeat(121)]) {
      expect(await deleteCompanyData("ar", companyId, text)).toEqual({
        ok: false,
        error: "invalid",
      });
    }
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(await deleteCompanyData("ar", companyId, `  ${name}  `)).toEqual({
      ok: true,
    });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("delete_company", {
      company_id: companyId,
    });
    expect(mocks.storageForSession).not.toHaveBeenCalled();
  });

  it("treats a concurrent permission change as denied and requires exact success", async () => {
    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: "42501", message: "internal details" },
    });
    expect(await deleteCompanyData("en", companyId, name)).toEqual({
      ok: false,
      error: "denied",
    });
    mocks.rpc.mockResolvedValueOnce({ data: "true", error: null });
    expect(await deleteCompanyData("en", companyId, name)).toEqual({
      ok: false,
      error: "unavailable",
    });
    mocks.rpc.mockRejectedValueOnce(new Error("private fixture detail"));
    expect(await deleteCompanyData("en", companyId, name)).toEqual({
      ok: false,
      error: "unavailable",
    });
  });
});
