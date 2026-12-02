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

export async function saveLabDecision(storage: StorageAdapter, runId: string) {
  const run = await storage.getRun(runId);
  if (
    !run ||
    run.companyId !== DEMO_DISTRIBUTOR_SNAPSHOT.companyId ||
    !run.scenarioId.startsWith(LAB_PREVIEW_SCENARIO_PREFIX)
  )
    throw new Error("invalid_preview");
  const [scenario, snapshot] = await Promise.all([
    storage.getScenario(run.scenarioId),
    storage.getSnapshot(run.snapshotId),
  ]);
  if (
    !scenario ||
    !snapshot ||
    scenario.companyId !== run.companyId ||
    snapshot.companyId !== run.companyId ||
    scenario.snapshotId !== snapshot.id
  )
    throw new Error("invalid_preview");
  if (scenario.savedAt) return { scenario, run };
  const { oneTimeCosts, recurringCosts, moveReceipts } = scenario.overrides;
  const name =
    oneTimeCosts?.[0]?.label ??
    recurringCosts?.[0]?.label ??
    snapshot.transactions.find(
      ({ id }) => id === moveReceipts?.[0]?.transactionId,
    )?.label;
  if (!name) throw new Error("missing_decision_name");
  const saved = scenarioSchema.parse({
    ...scenario,
    name,
    savedAt: new Date().toISOString(),
  });
  await storage.saveScenario(saved);
  return { scenario: saved, run };
}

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
    newScenario: true,
  });
}

// This page-level boundary is shared by confirmed previews and confirmed reruns only.
export async function appendLabRun(
  storage: LabPreviewStorage,
  snapshot: Snapshot,
  scenario: Scenario,
  options?: { ranAt: string; newScenario: true },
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
  if (options?.newScenario) await storage.saveScenario(scenario);
  await storage.saveRun(result);
  const stored = await storage.getRun(id);
  if (!stored) throw new Error("lab_preview_unavailable");
  return stored;
}
