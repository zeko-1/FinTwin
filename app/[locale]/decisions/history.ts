import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import type { ReportSource } from "@/modules/reports/report-model";
import { isSavedScenario, type StorageAdapter } from "@/modules/storage";

export const decisionCompanyId = DEMO_DISTRIBUTOR_SNAPSHOT.companyId;

export async function listSavedDecisions(
  storage: StorageAdapter,
  companyId = decisionCompanyId,
) {
  return (await storage.listScenarios(companyId)).filter(
    (scenario) => scenario.companyId === companyId && isSavedScenario(scenario),
  );
}

export async function getSavedDecision(
  storage: Pick<StorageAdapter, "getScenario">,
  scenarioId: string,
  companyId = decisionCompanyId,
) {
  const scenario = await storage.getScenario(scenarioId);
  return scenario?.id === scenarioId &&
    scenario.companyId === companyId &&
    isSavedScenario(scenario)
    ? scenario
    : null;
}

export async function listDecisionHistory(
  storage: StorageAdapter,
  scenarioId: string,
  companyId = decisionCompanyId,
) {
  if (!(await getSavedDecision(storage, scenarioId, companyId))) return [];
  return (await storage.listRuns(scenarioId)).filter(
    (run) => run.companyId === companyId && run.scenarioId === scenarioId,
  );
}

export async function readHistoricalSnapshot(
  storage: Pick<StorageAdapter, "getSnapshot">,
  snapshotId: string,
  companyId = decisionCompanyId,
) {
  const snapshot = await storage.getSnapshot(snapshotId);
  return snapshot?.id === snapshotId && snapshot.companyId === companyId
    ? snapshot
    : null;
}

export async function readSavedDecisionSource(
  storage: StorageAdapter,
  runId: string,
  companyId: string,
): Promise<ReportSource> {
  const run = await storage.getRun(runId);
  if (run?.id !== runId || run.companyId !== companyId)
    throw new Error("decision_report_unavailable");

  // A rerun may use a different snapshot from the original saved scenario.
  const [scenario, snapshot] = await Promise.all([
    getSavedDecision(storage, run.scenarioId, companyId),
    readHistoricalSnapshot(storage, run.snapshotId, companyId),
  ]);
  if (!scenario || !snapshot) throw new Error("decision_report_unavailable");
  return {
    run,
    decisionName: scenario.name,
    asOfDate: snapshot.asOfDate,
    snapshotCreatedAt: snapshot.createdAt,
  };
}

export function decisionHref(
  locale: string,
  scenarioId: string,
  runId?: string,
) {
  const query = new URLSearchParams({ scenario: scenarioId });
  if (runId) query.set("run", runId);
  return `/${locale}/decisions?${query}`;
}
