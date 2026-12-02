import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import { scenarioSchema } from "@/modules/schemas";
import {
  LAB_PREVIEW_SCENARIO_PREFIX,
  type StorageAdapter,
} from "@/modules/storage";

type DecisionStorage = Pick<
  StorageAdapter,
  "getRun" | "getScenario" | "getSnapshot" | "saveScenario"
>;

export async function saveLabDecision(
  storage: DecisionStorage,
  runId: string,
  companyId = DEMO_DISTRIBUTOR_SNAPSHOT.companyId,
) {
  const run = await storage.getRun(runId);
  if (!run || run.id !== runId || run.companyId !== companyId)
    throw new Error("invalid_preview");
  const [scenario, snapshot] = await Promise.all([
    storage.getScenario(run.scenarioId),
    storage.getSnapshot(run.snapshotId),
  ]);
  const isPreview = (kind: unknown) =>
    companyId === DEMO_DISTRIBUTOR_SNAPSHOT.companyId
      ? run.scenarioId.startsWith(LAB_PREVIEW_SCENARIO_PREFIX) &&
        (kind === undefined || kind === "preview")
      : kind === "preview";
  if (
    !scenario ||
    !snapshot ||
    !isPreview(scenario.kind) ||
    scenario.id !== run.scenarioId ||
    snapshot.id !== run.snapshotId ||
    scenario.companyId !== companyId ||
    snapshot.companyId !== companyId ||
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
