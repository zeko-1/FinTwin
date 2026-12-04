import { canRescheduleReceiptDate } from "@/modules/cash-engine/months";
import type { Scenario, Snapshot } from "@/modules/schemas";
import type { StorageAdapter } from "@/modules/storage";
import {
  decisionCompanyId,
  getSavedDecision,
  readHistoricalSnapshot,
} from "../decisions/history";
import { appendLabRun, loadLabSnapshot } from "./preview";

type RerunReviewStorage = Pick<
  StorageAdapter,
  "getScenario" | "getSnapshot" | "listSnapshots"
>;

export type RerunStorage = RerunReviewStorage &
  Pick<StorageAdapter, "getRun" | "saveRun">;

function reviewInputs(
  scenario: Scenario,
  original: Snapshot,
  latest: Snapshot,
) {
  const prior = new Map(original.transactions.map((row) => [row.id, row]));
  const current = new Map(latest.transactions.map((row) => [row.id, row]));
  const { moveReceipts, recurringCosts, oneTimeCosts, lockedTransactionIds } =
    scenario.overrides;
  const moves = (moveReceipts ?? []).map(
    ({ transactionId, newExpectedDate }) => {
      const row = current.get(transactionId);
      const source = prior.get(transactionId);
      return {
        id: transactionId,
        name: row?.label ?? source?.label ?? transactionId,
        currentDate: row?.expectedDate ?? null,
        proposedDate: newExpectedDate,
        blocked:
          !row ||
          row.direction !== "receipt" ||
          row.flexibility === "fixed" ||
          !canRescheduleReceiptDate(
            latest.asOfDate,
            row.expectedDate,
            row.recurrence,
          ) ||
          !canRescheduleReceiptDate(
            latest.asOfDate,
            newExpectedDate,
            row.recurrence,
          ) ||
          lockedTransactionIds.includes(transactionId),
      };
    },
  );
  const receiptChanges = latest.transactions.flatMap((row) => {
    const previous = prior.get(row.id);
    return row.direction === "receipt" &&
      previous &&
      previous.expectedDate !== row.expectedDate
      ? [
          {
            id: row.id,
            name: row.label,
            oldDate: previous.expectedDate,
            newDate: row.expectedDate,
          },
        ]
      : [];
  });
  const duplicateId =
    current.size !== latest.transactions.length ||
    [...(recurringCosts ?? []), ...(oneTimeCosts ?? [])].some(({ id }) =>
      current.has(id),
    );
  return {
    moves,
    receiptChanges,
    blocked: duplicateId || moves.some(({ blocked }) => blocked),
  };
}

export async function prepareRerun(
  storage: RerunReviewStorage,
  scenarioId: string,
  companyId = decisionCompanyId,
) {
  const [scenario, latest] = await Promise.all([
    getSavedDecision(storage, scenarioId, companyId),
    loadLabSnapshot(storage, companyId),
  ]);
  if (!scenario || !latest) return null;
  const original =
    latest.id === scenario.snapshotId
      ? latest
      : await readHistoricalSnapshot(storage, scenario.snapshotId, companyId);
  if (!original) return null;
  return { scenario, latest, ...reviewInputs(scenario, original, latest) };
}

export async function rerunSavedDecision(
  storage: RerunStorage,
  scenarioId: string,
  reviewedSnapshotId: string,
  companyId = decisionCompanyId,
) {
  const review = await prepareRerun(storage, scenarioId, companyId);
  if (!review) return { kind: "missing" } as const;
  if (review.latest.id !== reviewedSnapshotId || review.blocked)
    return { kind: "review", review } as const;
  const run = await appendLabRun(storage, review.latest, {
    ...review.scenario,
    snapshotId: review.latest.id,
  });
  return { kind: "saved", run } as const;
}
