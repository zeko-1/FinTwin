import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  contractFixtures,
  fixtureCompanyId,
} from "@/modules/storage/contract-fixture";
import {
  listCompanyDecisionRuns,
  listCompanyDecisions,
  readCompanyDecisionSource,
} from "./actions";

const { scopedCompanySession, storageForSession } = vi.hoisted(() => ({
  scopedCompanySession: vi.fn(),
  storageForSession: vi.fn(),
}));

vi.mock("@/modules/auth/company-session", () => ({ scopedCompanySession }));
vi.mock("@/modules/storage", async (original) => ({
  ...(await original<typeof import("@/modules/storage")>()),
  storageForSession,
}));

const client = {};
const { snapshot, revised, preview, baseline, decision, saved, first, rerun } =
  contractFixtures(fixtureCompanyId);
const foreignCompanyId = "70000000-0000-4000-8000-000000000002";
const adapter = {
  listScenarios: vi.fn(),
  listRuns: vi.fn(),
  getScenario: vi.fn(),
  getRun: vi.fn(),
  getSnapshot: vi.fn(),
};

describe("scoped signed-in Decisions reads", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    scopedCompanySession.mockResolvedValue({
      client,
      companyId: fixtureCompanyId,
    });
    storageForSession.mockReturnValue(adapter);
  });

  it("validates inputs before obtaining a company session", async () => {
    await expect(listCompanyDecisions("en", "not-a-uuid")).rejects.toThrow(
      "decision_unavailable",
    );
    await expect(
      listCompanyDecisionRuns("en", fixtureCompanyId, "not-a-uuid"),
    ).rejects.toThrow("decision_unavailable");
    await expect(
      readCompanyDecisionSource("ar", fixtureCompanyId, "not-a-uuid"),
    ).rejects.toThrow("decision_report_unavailable");
    expect(scopedCompanySession).not.toHaveBeenCalled();
    expect(storageForSession).not.toHaveBeenCalled();
  });

  it("rejects denied scopes and does not use a mismatched membership", async () => {
    scopedCompanySession.mockResolvedValueOnce(null);
    await expect(listCompanyDecisions("en", fixtureCompanyId)).rejects.toThrow(
      "decision_unavailable",
    );
    await expect(
      readCompanyDecisionSource("en", foreignCompanyId, first.id),
    ).rejects.toThrow("decision_unavailable");
    expect(storageForSession).not.toHaveBeenCalled();
    expect(adapter.getRun).not.toHaveBeenCalled();
  });

  it("uses read access for owners, editors and viewers, and returns only saved same-company decisions", async () => {
    adapter.listScenarios.mockResolvedValue([
      decision,
      preview,
      baseline,
      { ...decision, companyId: foreignCompanyId },
    ]);
    expect(await listCompanyDecisions("ar", fixtureCompanyId)).toEqual([
      decision,
    ]);
    // The read-scope default does not add a writer restriction.
    expect(scopedCompanySession).toHaveBeenCalledExactlyOnceWith(
      "ar",
      fixtureCompanyId,
    );
    expect(storageForSession).toHaveBeenCalledExactlyOnceWith({
      mode: "signed-in",
      client,
      companyId: fixtureCompanyId,
    });
    expect(adapter.listScenarios).toHaveBeenCalledExactlyOnceWith(
      fixtureCompanyId,
    );
  });

  it("reads only runs for the chosen saved scenario", async () => {
    adapter.getScenario.mockResolvedValueOnce(preview);
    expect(
      await listCompanyDecisionRuns("en", fixtureCompanyId, preview.id),
    ).toEqual([]);
    expect(adapter.listRuns).not.toHaveBeenCalled();
    adapter.getScenario.mockResolvedValueOnce(saved);
    adapter.listRuns.mockResolvedValueOnce([
      first,
      rerun,
      { ...first, scenarioId: decision.id },
      { ...first, companyId: foreignCompanyId },
    ]);
    expect(
      await listCompanyDecisionRuns("en", fixtureCompanyId, saved.id),
    ).toEqual([first, rerun]);
    expect(adapter.listRuns).toHaveBeenCalledExactlyOnceWith(saved.id);
  });

  it("returns the immutable snapshot that belongs to each run after a rerun", async () => {
    adapter.getScenario.mockResolvedValue(saved);
    adapter.getRun.mockImplementation(async (id) =>
      id === rerun.id ? rerun : first,
    );
    adapter.getSnapshot.mockImplementation(async (id) =>
      id === revised.id ? revised : snapshot,
    );
    const original = await readCompanyDecisionSource(
      "ar",
      fixtureCompanyId,
      first.id,
    );
    const latest = await readCompanyDecisionSource(
      "en",
      fixtureCompanyId,
      rerun.id,
    );
    expect(original).toEqual({
      run: first,
      decisionName: saved.name,
      asOfDate: snapshot.asOfDate,
      snapshotCreatedAt: snapshot.createdAt,
    });
    expect(latest).toEqual({
      run: rerun,
      decisionName: saved.name,
      asOfDate: revised.asOfDate,
      snapshotCreatedAt: revised.createdAt,
    });
    expect(adapter.getSnapshot.mock.calls).toEqual([
      [snapshot.id],
      [revised.id],
    ]);
  });

  it("rejects an unsaved preview, a baseline, and a foreign snapshot as report sources", async () => {
    adapter.getRun.mockResolvedValue(first);
    adapter.getSnapshot.mockResolvedValue(snapshot);
    adapter.getScenario.mockResolvedValueOnce(preview);
    await expect(
      readCompanyDecisionSource("en", fixtureCompanyId, first.id),
    ).rejects.toThrow("decision_report_unavailable");
    adapter.getScenario.mockResolvedValueOnce({
      ...baseline,
      id: first.scenarioId,
    });
    await expect(
      readCompanyDecisionSource("en", fixtureCompanyId, first.id),
    ).rejects.toThrow("decision_report_unavailable");
    adapter.getScenario.mockResolvedValueOnce(saved);
    adapter.getSnapshot.mockResolvedValueOnce({
      ...snapshot,
      companyId: foreignCompanyId,
    });
    await expect(
      readCompanyDecisionSource("en", fixtureCompanyId, first.id),
    ).rejects.toThrow("decision_report_unavailable");
  });
});
