import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  contractFixtures,
  fixtureCompanyId,
} from "@/modules/storage/contract-fixture";
import {
  acceptLabAiNotice,
  readLabPreviewRun,
  saveLabPreviewRun,
  saveLabPreviewScenario,
} from "./actions";

const {
  companySession,
  scopedCompanySession,
  recordAiNoticeAcceptance,
  storageForSession,
} = vi.hoisted(() => ({
  companySession: vi.fn(),
  scopedCompanySession: vi.fn(),
  recordAiNoticeAcceptance: vi.fn(),
  storageForSession: vi.fn(),
}));

vi.mock("@/modules/auth/company-session", () => ({
  companySession,
  scopedCompanySession,
}));
vi.mock("@/modules/auth/profile", () => ({ recordAiNoticeAcceptance }));
vi.mock("@/modules/storage", () => ({ storageForSession }));

const client = {};
const userId = "72000000-0000-4000-8000-000000000012";
const { preview, first } = contractFixtures(fixtureCompanyId);
const scenario = { ...preview, name: "lab-preview" };
const adapter = {
  getRun: vi.fn(),
  getScenario: vi.fn(),
  saveScenario: vi.fn(),
  saveRun: vi.fn(),
};

describe("signed-in Lab", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    scopedCompanySession.mockResolvedValue({
      client,
      companyId: fixtureCompanyId,
    });
    storageForSession.mockReturnValue(adapter);
  });

  it("records the explicit notice for the verified user only", async () => {
    expect(await acceptLabAiNotice("ar", false)).toBe(false);
    expect(companySession).not.toHaveBeenCalled();
    companySession.mockResolvedValueOnce(null);
    expect(await acceptLabAiNotice("ar", true)).toBe(false);
    expect(recordAiNoticeAcceptance).not.toHaveBeenCalled();
    companySession.mockResolvedValueOnce({ client, profile: { userId } });
    recordAiNoticeAcceptance.mockResolvedValueOnce({
      aiNoticeAcceptedAt: "2026-12-02T00:00:00.000Z",
    });
    expect(await acceptLabAiNotice("en", true)).toBe(true);
    expect(companySession).toHaveBeenLastCalledWith("en", true);
    expect(recordAiNoticeAcceptance).toHaveBeenCalledExactlyOnceWith(
      client,
      userId,
    );
  });

  it("allows a manual preview without invoking the notice action", async () => {
    adapter.getScenario.mockResolvedValue(scenario);
    adapter.getRun.mockResolvedValue(first);
    await saveLabPreviewScenario("en", fixtureCompanyId, scenario);
    await saveLabPreviewRun("en", fixtureCompanyId, first);
    expect(await readLabPreviewRun("en", fixtureCompanyId, first.id)).toEqual(
      first,
    );
    expect(scopedCompanySession).toHaveBeenCalledWith(
      "en",
      fixtureCompanyId,
      true,
    );
    expect(adapter.saveScenario).toHaveBeenCalledWith(scenario);
    expect(adapter.saveRun).toHaveBeenCalledWith(first);
    expect(recordAiNoticeAcceptance).not.toHaveBeenCalled();
  });

  it("rejects foreign or non-preview records and denied roles", async () => {
    await expect(
      saveLabPreviewScenario("ar", userId, scenario),
    ).rejects.toThrow("invalid_lab_preview");
    await expect(
      saveLabPreviewScenario("ar", fixtureCompanyId, {
        ...scenario,
        kind: "baseline",
      }),
    ).rejects.toThrow("invalid_lab_preview");
    expect(scopedCompanySession).not.toHaveBeenCalled();
    scopedCompanySession.mockResolvedValueOnce(null);
    await expect(
      saveLabPreviewScenario("ar", fixtureCompanyId, scenario),
    ).rejects.toThrow("company_lab_unavailable");
    expect(adapter.saveScenario).not.toHaveBeenCalled();
    adapter.getRun.mockResolvedValue(first);
    adapter.getScenario.mockResolvedValue({ ...scenario, snapshotId: userId });
    await expect(
      saveLabPreviewRun("ar", fixtureCompanyId, first),
    ).rejects.toThrow("invalid_lab_preview");
    expect(
      await readLabPreviewRun("ar", fixtureCompanyId, first.id),
    ).toBeNull();
    expect(adapter.saveRun).not.toHaveBeenCalled();
  });
});
