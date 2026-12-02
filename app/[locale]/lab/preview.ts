import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import { runScenario } from "@/modules/cash-engine";
import {
  scenarioSchema,
  type ScenarioOverrides,
  type Snapshot,
} from "@/modules/schemas";
import {
  LAB_PREVIEW_SCENARIO_PREFIX,
  type StorageAdapter,
} from "@/modules/storage";

export async function loadLabSnapshot(storage: StorageAdapter) {
  return (
    (await storage.listSnapshots(DEMO_DISTRIBUTOR_SNAPSHOT.companyId))[0] ??
    null
  );
}

// Page-level browser boundary. A preview is created only after explicit confirmation.
export async function runLabPreview(
  storage: StorageAdapter,
  snapshot: Snapshot,
  overrides: ScenarioOverrides,
) {
  const id = crypto.randomUUID();
  const ranAt = new Date().toISOString();
  const scenario = scenarioSchema.parse({
    id: `${LAB_PREVIEW_SCENARIO_PREFIX}${id}`,
    companyId: snapshot.companyId,
    snapshotId: snapshot.id,
    name: "lab-preview",
    overrides,
    createdAt: ranAt,
  });
  const result = runScenario(snapshot, scenario, {
    id,
    ranAt,
    confirmedByUser: true,
  });
  await storage.saveScenario(scenario);
  await storage.saveRun(result);
  const stored = await storage.getRun(id);
  if (!stored) throw new Error("lab_preview_unavailable");
  return stored;
}
