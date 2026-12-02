import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import { isSavedScenario, type StorageAdapter } from "@/modules/storage";

export const decisionCompanyId = DEMO_DISTRIBUTOR_SNAPSHOT.companyId;

export async function getSavedDecision(
  storage: StorageAdapter,
  scenarioId: string,
) {
  const scenario = await storage.getScenario(scenarioId);
  return scenario?.companyId === decisionCompanyId && isSavedScenario(scenario)
    ? scenario
    : null;
}

export async function listDecisionHistory(
  storage: StorageAdapter,
  scenarioId: string,
) {
  return (await storage.listRuns(scenarioId)).filter(
    (run) => run.companyId === decisionCompanyId,
  );
}

export async function readHistoricalSnapshot(
  storage: StorageAdapter,
  snapshotId: string,
) {
  const snapshot = await storage.getSnapshot(snapshotId);
  return snapshot?.companyId === decisionCompanyId ? snapshot : null;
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
