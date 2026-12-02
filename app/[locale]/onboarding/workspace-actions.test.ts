import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CompanyMembership } from "@/modules/auth/company";
import type { StorageAdapter } from "@/modules/storage";
import {
  contractFixtures,
  fixtureCompanyId as companyId,
  missingRecordId as foreignId,
} from "@/modules/storage/contract-fixture";
import {
  getCompanyBaseline,
  listCompanySnapshots,
  saveCompanyBaselineRun,
  saveCompanyBaselineScenario,
  saveCompanySnapshot,
} from "./workspace-actions";

const fake = vi.hoisted(() => ({
  companySession: vi.fn(),
  listCompanies: vi.fn(),
  storageForSession: vi.fn(),
}));

vi.mock("@/modules/auth/company-session", () => ({
  companySession: fake.companySession,
}));
vi.mock("@/modules/auth/company", () => ({
  listCompanies: fake.listCompanies,
}));
vi.mock("@/modules/storage", () => ({
  storageForSession: fake.storageForSession,
}));

const client = { name: "test-session-client" };
const records = contractFixtures(companyId);
const baseline = { ...records.baseline, name: "baseline" };
const run = { ...records.first, scenarioId: baseline.id };
const userId = "70000000-0000-4000-8000-000000000002";
const binding = (role: CompanyMembership["membership"]["role"]) =>
  ({
    company: {
      id: companyId,
      name: "Fictional company",
      createdBy: userId,
      createdAt: baseline.createdAt,
    },
    membership: { companyId, userId, role },
  }) satisfies CompanyMembership;

const adapter = {
  saveSnapshot: vi.fn<StorageAdapter["saveSnapshot"]>(),
  getSnapshot: vi.fn<StorageAdapter["getSnapshot"]>(),
  listSnapshots: vi.fn<StorageAdapter["listSnapshots"]>(),
  saveScenario: vi.fn<StorageAdapter["saveScenario"]>(),
  getScenario: vi.fn<StorageAdapter["getScenario"]>(),
  listScenarios: vi.fn<StorageAdapter["listScenarios"]>(),
  saveRun: vi.fn<StorageAdapter["saveRun"]>(),
  getRun: vi.fn<StorageAdapter["getRun"]>(),
  listRuns: vi.fn<StorageAdapter["listRuns"]>(),
  exportCompany: vi.fn<StorageAdapter["exportCompany"]>(),
  clearAll: vi.fn<StorageAdapter["clearAll"]>(),
} satisfies StorageAdapter;

describe("company-scoped workspace actions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fake.companySession.mockResolvedValue({ client });
    fake.listCompanies.mockResolvedValue([binding("editor")]);
    fake.storageForSession.mockReturnValue(adapter);
  });

  it("relays only the requested company through the consented action session", async () => {
    adapter.listSnapshots.mockResolvedValue([records.snapshot]);
    fake.listCompanies.mockResolvedValue([binding("viewer")]);

    await expect(
      listCompanySnapshots("ar", companyId, companyId),
    ).resolves.toEqual([records.snapshot]);
    expect(fake.companySession).toHaveBeenCalledExactlyOnceWith("ar", true);
    expect(fake.listCompanies).toHaveBeenCalledExactlyOnceWith(
      client,
      companyId,
    );
    expect(fake.storageForSession).toHaveBeenCalledExactlyOnceWith({
      mode: "signed-in",
      client,
      companyId,
    });
    expect(adapter.listSnapshots).toHaveBeenCalledExactlyOnceWith(companyId);
  });

  it("does not build storage if the server gate denies the session or test consent", async () => {
    fake.companySession.mockResolvedValue(null);

    await expect(
      listCompanySnapshots("en", companyId, companyId),
    ).rejects.toThrow("company_workspace_unavailable");
    await expect(
      saveCompanySnapshot("en", companyId, records.snapshot),
    ).rejects.toThrow("company_workspace_unavailable");
    expect(fake.companySession).toHaveBeenNthCalledWith(1, "en", true);
    expect(fake.companySession).toHaveBeenNthCalledWith(2, "en", true);
    expect(fake.listCompanies).not.toHaveBeenCalled();
    expect(fake.storageForSession).not.toHaveBeenCalled();
  });

  it("does not look up the tenant for mismatched reads or foreign write bodies", async () => {
    await expect(
      listCompanySnapshots("en", companyId, foreignId),
    ).rejects.toThrow("company_workspace_unavailable");
    await expect(
      listCompanySnapshots("en", "demo-company", "demo-company"),
    ).rejects.toThrow("company_workspace_unavailable");
    const foreign = contractFixtures(foreignId);
    for (const write of [
      () => saveCompanySnapshot("en", companyId, foreign.snapshot),
      () =>
        saveCompanyBaselineScenario("en", companyId, {
          ...baseline,
          companyId: foreignId,
        }),
      () =>
        saveCompanyBaselineRun("en", companyId, {
          ...run,
          companyId: foreignId,
        }),
    ]) {
      await expect(write()).rejects.toThrow("company_workspace_invalid");
    }
    expect(fake.companySession).not.toHaveBeenCalled();
    expect(fake.storageForSession).not.toHaveBeenCalled();
    expect(adapter.saveSnapshot).not.toHaveBeenCalled();
    expect(adapter.saveScenario).not.toHaveBeenCalled();
    expect(adapter.saveRun).not.toHaveBeenCalled();
  });

  it("denies a foreign tenant even when the request and body agree", async () => {
    fake.listCompanies.mockResolvedValue([]);

    await expect(
      saveCompanySnapshot("en", foreignId, {
        ...records.snapshot,
        companyId: foreignId,
      }),
    ).rejects.toThrow("company_workspace_unavailable");
    expect(fake.listCompanies).toHaveBeenCalledExactlyOnceWith(
      client,
      foreignId,
    );
    expect(fake.storageForSession).not.toHaveBeenCalled();
    expect(adapter.saveSnapshot).not.toHaveBeenCalled();
  });

  it("rejects every workspace write before opening storage for a viewer", async () => {
    fake.listCompanies.mockResolvedValue([binding("viewer")]);

    await expect(
      saveCompanySnapshot("en", companyId, records.snapshot),
    ).rejects.toThrow("company_workspace_unavailable");
    await expect(
      saveCompanyBaselineScenario("en", companyId, baseline),
    ).rejects.toThrow("company_workspace_unavailable");
    await expect(saveCompanyBaselineRun("en", companyId, run)).rejects.toThrow(
      "company_workspace_unavailable",
    );
    expect(fake.storageForSession).not.toHaveBeenCalled();
  });

  it("writes the validated snapshot, baseline and run unchanged for an editor", async () => {
    adapter.getScenario.mockResolvedValue(baseline);

    await saveCompanySnapshot("en", companyId, records.snapshot);
    await saveCompanyBaselineScenario("en", companyId, baseline);
    await saveCompanyBaselineRun("en", companyId, run);

    expect(adapter.saveSnapshot).toHaveBeenCalledExactlyOnceWith(
      records.snapshot,
    );
    expect(adapter.saveScenario).toHaveBeenCalledExactlyOnceWith(baseline);
    expect(adapter.getScenario).toHaveBeenCalledExactlyOnceWith(run.scenarioId);
    expect(adapter.saveRun).toHaveBeenCalledExactlyOnceWith(run);
    expect(fake.companySession).toHaveBeenCalledTimes(3);
  });

  it.each([
    { ...baseline, kind: "preview" },
    { ...baseline, name: "other" },
    { ...baseline, savedAt: baseline.createdAt },
    { ...baseline, overrides: { lockedTransactionIds: ["fixture-receipt"] } },
    { ...baseline, overrides: { lockedTransactionIds: [], moveReceipts: [] } },
  ])(
    "does not accept a non-baseline scenario in the baseline action %#",
    async (scenario) => {
      await expect(
        saveCompanyBaselineScenario("en", companyId, scenario),
      ).rejects.toThrow("company_workspace_invalid");
      expect(fake.storageForSession).not.toHaveBeenCalled();
    },
  );

  it.each([
    null,
    records.preview,
    { ...baseline, snapshotId: records.revised.id },
  ])(
    "rejects a run without a baseline for its snapshot %#",
    async (scenario) => {
      adapter.getScenario.mockResolvedValue(scenario);
      await expect(
        saveCompanyBaselineRun("en", companyId, run),
      ).rejects.toThrow("company_workspace_invalid");
      expect(adapter.saveRun).not.toHaveBeenCalled();
    },
  );

  it("reads a stored baseline only and does not recompute or write it", async () => {
    adapter.getRun.mockResolvedValue(run);
    adapter.getScenario
      .mockResolvedValueOnce(records.preview)
      .mockResolvedValueOnce({ ...baseline, snapshotId: records.revised.id })
      .mockResolvedValueOnce(baseline);

    await expect(
      getCompanyBaseline("en", companyId, run.id),
    ).resolves.toBeNull();
    await expect(
      getCompanyBaseline("en", companyId, run.id),
    ).resolves.toBeNull();
    await expect(getCompanyBaseline("en", companyId, run.id)).resolves.toEqual(
      run,
    );
    expect(adapter.getRun).toHaveBeenNthCalledWith(1, run.id);
    expect(adapter.getScenario).toHaveBeenNthCalledWith(1, run.scenarioId);
    expect(adapter.saveScenario).not.toHaveBeenCalled();
    expect(adapter.saveRun).not.toHaveBeenCalled();
  });
});
