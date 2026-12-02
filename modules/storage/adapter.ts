import type { RunResult, Scenario, Snapshot } from "@/modules/schemas";

export const BASELINE_SCENARIO_PREFIX = "baseline:";
export const LAB_PREVIEW_SCENARIO_PREFIX = "lab-preview:";

export function isSavedScenario(scenario: Scenario) {
  if (
    scenario.kind === "baseline" ||
    scenario.id.startsWith(BASELINE_SCENARIO_PREFIX)
  )
    return false;
  const preview =
    scenario.kind === "preview" ||
    scenario.id.startsWith(LAB_PREVIEW_SCENARIO_PREFIX);
  return !preview || scenario.savedAt !== undefined;
}

export type ExportBundle = {
  companyId: string;
  snapshots: Snapshot[];
  scenarios: Scenario[];
  runs: RunResult[];
};

export interface StorageAdapter {
  saveSnapshot(snapshot: Snapshot): Promise<void>;
  getSnapshot(id: string): Promise<Snapshot | null>;
  listSnapshots(companyId: string): Promise<Snapshot[]>;
  saveScenario(scenario: Scenario): Promise<void>;
  getScenario(id: string): Promise<Scenario | null>;
  listScenarios(companyId: string): Promise<Scenario[]>;
  saveRun(run: RunResult): Promise<void>;
  getRun(id: string): Promise<RunResult | null>;
  listRuns(scenarioId: string): Promise<RunResult[]>;
  exportCompany(companyId: string): Promise<ExportBundle>;
  clearAll(): Promise<void>;
}
