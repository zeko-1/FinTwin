import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import { runScenario } from "@/modules/cash-engine";
import {
  scenarioSchema,
  type Scenario,
  type ScenarioOverrides,
  type Snapshot,
} from "@/modules/schemas";
import {
  LAB_PREVIEW_SCENARIO_PREFIX,
  type StorageAdapter,
} from "@/modules/storage";

export type LabPreviewStorage = Pick<
  StorageAdapter,
  "saveScenario" | "saveRun" | "getRun"
>;

export { saveLabDecision } from "./decision-save";

export async function loadLabSnapshot(
  storage: Pick<StorageAdapter, "listSnapshots">,
  companyId = DEMO_DISTRIBUTOR_SNAPSHOT.companyId,
) {
  const [snapshot] = await storage.listSnapshots(companyId);
  if (snapshot && snapshot.companyId !== companyId)
    throw new Error("invalid_lab_snapshot");
  return snapshot ?? null;
}

// Page-level browser boundary. A preview is created only after explicit confirmation.
export async function runLabPreview(
  storage: LabPreviewStorage,
  snapshot: Snapshot,
  overrides: ScenarioOverrides,
) {
  const ranAt = new Date().toISOString();
  const demo = snapshot.companyId === DEMO_DISTRIBUTOR_SNAPSHOT.companyId;
  const scenario = scenarioSchema.parse({
    id: demo
      ? `${LAB_PREVIEW_SCENARIO_PREFIX}${crypto.randomUUID()}`
      : crypto.randomUUID(),
    companyId: snapshot.companyId,
    snapshotId: snapshot.id,
    name: "lab-preview",
    ...(demo ? {} : { kind: "preview" }),
    overrides,
    createdAt: ranAt,
  });
  return appendLabRun(storage, snapshot, scenario, {
    ranAt,
    saveScenario: (draft) => storage.saveScenario(draft),
  });
}

// This page-level boundary is shared by confirmed previews and confirmed reruns only.
export async function appendLabRun(
  storage: Pick<StorageAdapter, "saveRun" | "getRun">,
  snapshot: Snapshot,
  scenario: Scenario,
  options?: { ranAt: string; saveScenario: StorageAdapter["saveScenario"] },
) {
  if (
    snapshot.id !== scenario.snapshotId ||
    snapshot.companyId !== scenario.companyId
  )
    throw new Error("scenario_snapshot_mismatch");
  const id = crypto.randomUUID();
  const result = runScenario(snapshot, scenario, {
    id,
    ranAt: options?.ranAt ?? new Date().toISOString(),
    confirmedByUser: true,
  });
  if (options) await options.saveScenario(scenario);
  await storage.saveRun(result);
  const stored = await storage.getRun(id);
  if (!stored) throw new Error("lab_preview_unavailable");
  return stored;
}
