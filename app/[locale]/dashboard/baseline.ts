import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import { ENGINE_VERSION, runScenario } from "@/modules/cash-engine";
import { placeInWindow } from "@/modules/cash-engine/months";
import type {
  RunResult,
  Scenario,
  Snapshot,
  Transaction,
} from "@/modules/schemas";
import {
  BASELINE_SCENARIO_PREFIX,
  type StorageAdapter,
} from "@/modules/storage";

export type DashboardData = {
  snapshot: Snapshot;
  run: RunResult;
  reserve: number;
  movements: readonly (readonly Transaction[])[];
};

async function fingerprint(parts: readonly string[]): Promise<string> {
  const input = new TextEncoder().encode(JSON.stringify(parts));
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", input));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function movementsByMonth(snapshot: Snapshot) {
  const months = Array.from(
    { length: snapshot.horizonMonths },
    (): Transaction[] => [],
  );
  for (const movement of snapshot.transactions) {
    const { firstProjectedMonth } = placeInWindow(
      snapshot.asOfDate,
      movement.expectedDate,
      movement.recurrence,
    );
    if (firstProjectedMonth === null) continue;
    const end =
      movement.recurrence === "monthly"
        ? snapshot.horizonMonths
        : firstProjectedMonth;
    for (let month = firstProjectedMonth; month <= end; month++)
      months[month - 1].push(movement);
  }
  return months.map((rows) =>
    rows.sort((a, b) =>
      a.expectedDate < b.expectedDate
        ? -1
        : a.expectedDate > b.expectedDate
          ? 1
          : 0,
    ),
  );
}

// Page-level loader. No engine calls are needed when the matching baseline already exists.
export async function loadDashboard(
  storage: StorageAdapter,
): Promise<DashboardData | null> {
  const [snapshot] = await storage.listSnapshots(
    DEMO_DISTRIBUTOR_SNAPSHOT.companyId,
  );
  if (!snapshot) return null;

  const identity = [snapshot.companyId, snapshot.id];
  const [scenarioKey, runKey] = await Promise.all([
    fingerprint(identity),
    fingerprint([...identity, ENGINE_VERSION]),
  ]);
  const scenarioId = `${BASELINE_SCENARIO_PREFIX}${scenarioKey}`;
  const runId = `baseline-run:${runKey}`;
  let run = await storage.getRun(runId);
  if (!run) {
    const scenario: Scenario = {
      id: scenarioId,
      companyId: snapshot.companyId,
      snapshotId: snapshot.id,
      name: "baseline",
      createdAt: snapshot.createdAt,
      overrides: { lockedTransactionIds: [] },
    };
    const result = runScenario(snapshot, scenario, {
      id: runId,
      ranAt: new Date().toISOString(),
    });
    await storage.saveScenario(scenario);
    try {
      await storage.saveRun(result);
      run = result;
    } catch (error) {
      // Another tab may have appended the same baseline while this page opened.
      if (!(error instanceof Error) || error.message !== "storage_duplicate_id")
        throw error;
      run = await storage.getRun(runId);
    }
  }

  const reserve = run?.explanationFacts.reserveHalalas;
  if (
    !run ||
    run.snapshotId !== snapshot.id ||
    run.companyId !== snapshot.companyId ||
    run.scenarioId !== scenarioId ||
    run.engineVersion !== ENGINE_VERSION ||
    typeof reserve !== "number"
  ) {
    throw new Error("invalid_stored_baseline");
  }
  return { snapshot, run, reserve, movements: movementsByMonth(snapshot) };
}
