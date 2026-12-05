import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_GROWTH_OVERRIDES } from "@/fixtures/saudi-distributor";
import {
  contractFixtures,
  fixtureCompanyId,
} from "@/modules/storage/contract-fixture";
import {
  acceptLabAiNotice,
  appendLabRerun,
  readLabPreviewRun,
  readLabRerunResult,
  readLabRerunScenario,
  saveCompanyLabDecision,
  saveLabPreviewRun,
  saveLabPreviewScenario,
} from "./actions";

const {
  acceptedCompanySession,
  scopedCompanySession,
  recordAiNoticeAcceptance,
  storageForSession,
} = vi.hoisted(() => ({
  acceptedCompanySession: vi.fn(),
  scopedCompanySession: vi.fn(),
  recordAiNoticeAcceptance: vi.fn(),
  storageForSession: vi.fn(),
}));

vi.mock("@/modules/auth/company-session", () => ({
  acceptedCompanySession,
  scopedCompanySession,
}));
vi.mock("@/modules/auth/profile", () => ({ recordAiNoticeAcceptance }));
vi.mock("@/modules/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/storage")>()),
  storageForSession,
}));

const client = {};
const userId = "72000000-0000-4000-8000-000000000012";
const { preview, first, snapshot, revised, rerun } =
  contractFixtures(fixtureCompanyId);
const scenario = { ...preview, name: "lab-preview" };
const adapter = {
  getRun: vi.fn(),
  getScenario: vi.fn(),
  getSnapshot: vi.fn(),
  listSnapshots: vi.fn(),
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

  it("records the explicit notice for the verified user without requiring company access", async () => {
    expect(await acceptLabAiNotice("ar", false)).toBe(false);
    expect(acceptedCompanySession).not.toHaveBeenCalled();
    acceptedCompanySession.mockResolvedValueOnce(null);
    expect(await acceptLabAiNotice("ar", true)).toBe(false);
    expect(recordAiNoticeAcceptance).not.toHaveBeenCalled();
    acceptedCompanySession.mockResolvedValueOnce({
      client,
      profile: { userId },
    });
    recordAiNoticeAcceptance.mockResolvedValueOnce({
      aiNoticeAcceptedAt: "2026-12-02T00:00:00.000Z",
    });
    expect(await acceptLabAiNotice("en", true)).toBe(true);
    expect(acceptedCompanySession).toHaveBeenLastCalledWith("en", true);
    expect(scopedCompanySession).not.toHaveBeenCalled();
    expect(storageForSession).not.toHaveBeenCalled();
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

  it("marks the existing preview as saved using only persisted inputs and never replaces its run", async () => {
    const stored = { ...scenario, overrides: DEMO_GROWTH_OVERRIDES };
    adapter.getRun.mockResolvedValue(first);
    adapter.getSnapshot.mockResolvedValue(snapshot);
    adapter.getScenario.mockResolvedValue(stored);
    await expect(
      saveCompanyLabDecision("ar", fixtureCompanyId, first.id),
    ).resolves.toEqual({
      scenarioId: stored.id,
      runId: first.id,
    });
    expect(scopedCompanySession).toHaveBeenCalledWith(
      "ar",
      fixtureCompanyId,
      true,
    );
    const saved = adapter.saveScenario.mock.calls[0][0];
    expect(saved).toEqual({
      ...stored,
      name: DEMO_GROWTH_OVERRIDES.oneTimeCosts?.[0]?.label,
      savedAt: expect.any(String),
    });
    adapter.getScenario.mockResolvedValueOnce(saved);
    await expect(
      saveCompanyLabDecision("en", fixtureCompanyId, first.id),
    ).resolves.toMatchObject({ runId: first.id });
    expect(adapter.saveScenario).toHaveBeenCalledOnce();
    expect(adapter.saveRun).not.toHaveBeenCalled();
  });

  it("rejects a forged run ID, foreign run, or mismatched preview snapshot", async () => {
    await expect(
      saveCompanyLabDecision("ar", fixtureCompanyId, "not-a-uuid"),
    ).rejects.toThrow("invalid_lab_preview");
    expect(scopedCompanySession).not.toHaveBeenCalled();
    adapter.getRun.mockResolvedValueOnce({ ...first, companyId: userId });
    await expect(
      saveCompanyLabDecision("ar", fixtureCompanyId, first.id),
    ).rejects.toThrow("invalid_preview");
    adapter.getRun.mockResolvedValueOnce(first);
    adapter.getSnapshot.mockResolvedValueOnce(revised);
    adapter.getScenario.mockResolvedValueOnce(scenario);
    await expect(
      saveCompanyLabDecision("ar", fixtureCompanyId, first.id),
    ).rejects.toThrow("invalid_preview");
    scopedCompanySession.mockResolvedValueOnce(null);
    await expect(
      saveCompanyLabDecision("en", fixtureCompanyId, first.id),
    ).rejects.toThrow("company_lab_unavailable");
    expect(adapter.saveScenario).not.toHaveBeenCalled();
  });

  it("only appends a rerun for a saved decision and the latest scoped snapshot", async () => {
    const saved = { ...scenario, savedAt: first.ranAt };
    adapter.getScenario.mockResolvedValue(scenario);
    adapter.listSnapshots.mockResolvedValue([revised, snapshot]);
    await expect(
      readLabRerunScenario("ar", fixtureCompanyId, scenario.id),
    ).resolves.toBeNull();
    await expect(appendLabRerun("ar", fixtureCompanyId, rerun)).rejects.toThrow(
      "invalid_lab_rerun",
    );
    adapter.getScenario.mockResolvedValue(saved);
    await expect(appendLabRerun("ar", fixtureCompanyId, first)).rejects.toThrow(
      "invalid_lab_rerun",
    );
    await expect(
      appendLabRerun("ar", fixtureCompanyId, { ...rerun, companyId: userId }),
    ).rejects.toThrow("invalid_lab_rerun");
    scopedCompanySession.mockResolvedValueOnce(null);
    await expect(appendLabRerun("ar", fixtureCompanyId, rerun)).rejects.toThrow(
      "company_lab_unavailable",
    );
    await appendLabRerun("ar", fixtureCompanyId, rerun);
    expect(adapter.saveRun).toHaveBeenCalledExactlyOnceWith(rerun);
    expect(adapter.saveScenario).not.toHaveBeenCalled();
    adapter.getRun.mockResolvedValue(rerun);
    await expect(
      readLabRerunResult("en", fixtureCompanyId, rerun.id),
    ).resolves.toEqual(rerun);
  });
});
