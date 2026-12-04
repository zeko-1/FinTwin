import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import type { ReportSource } from "@/modules/reports/report-model";
import {
  BASELINE_SCENARIO_PREFIX,
  LAB_PREVIEW_SCENARIO_PREFIX,
  type StorageAdapter,
} from "@/modules/storage";

export async function loadReportSource(
  storage: StorageAdapter,
  runId: string,
  unnamed: string,
): Promise<ReportSource> {
  const run = await storage.getRun(runId);
  if (
    !run ||
    run.companyId !== DEMO_DISTRIBUTOR_SNAPSHOT.companyId ||
    run.scenarioId.startsWith(BASELINE_SCENARIO_PREFIX)
  )
    throw new Error("report_run_unavailable");
  const [snapshot, scenario] = await Promise.all([
    storage.getSnapshot(run.snapshotId),
    storage.getScenario(run.scenarioId),
  ]);
  if (
    !snapshot ||
    !scenario ||
    snapshot.companyId !== run.companyId ||
    scenario.companyId !== run.companyId
  )
    throw new Error("report_source_unavailable");
  const { oneTimeCosts, recurringCosts, moveReceipts } = scenario.overrides;
  const previewName =
    oneTimeCosts?.[0]?.label ??
    recurringCosts?.[0]?.label ??
    snapshot.transactions.find(
      ({ id }) => id === moveReceipts?.[0]?.transactionId,
    )?.label ??
    unnamed;
  return {
    run,
    decisionName:
      !scenario.savedAt && scenario.id.startsWith(LAB_PREVIEW_SCENARIO_PREFIX)
        ? previewName
        : scenario.name,
    asOfDate: snapshot.asOfDate,
    snapshotCreatedAt: snapshot.createdAt,
  };
}
