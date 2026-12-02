import { z } from "zod";
import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import { snapshotSchema, type Snapshot } from "@/modules/schemas";
import type { ExportBundle } from "@/modules/storage";

// Leave room for the action arguments and framing within its request limit.
const maxPayloadBytes = 768 * 1024;
const maxSnapshotDataBytes = 512 * 1024;
const previewUuid = "00000000-0000-0000-0000-000000000000";
const demoCompanyId = DEMO_DISTRIBUTOR_SNAPSHOT.companyId;
const companyUuid = z.guid().transform((id) => id.toLowerCase());
const sourceSchema = z.strictObject({
  companyId: z.literal(demoCompanyId),
  snapshots: z.array(snapshotSchema),
});

export type DemoImportPreview = {
  payload: string | null;
  snapshots: readonly {
    asOfDate: string;
    createdAt: string;
    transactionCount: number;
  }[];
};

function invalidImport(): never {
  throw new Error("demo_import_invalid");
}

function fitsByteLimit(value: string, maximum: number) {
  return (
    value.length <= maximum && new TextEncoder().encode(value).length <= maximum
  );
}

function fitsActionPayload(value: string) {
  return (
    value.length <= maxPayloadBytes &&
    fitsByteLimit(JSON.stringify(value), maxPayloadBytes)
  );
}

function readSource(value: unknown) {
  const parsed = sourceSchema.safeParse(value);
  if (!parsed.success) invalidImport();
  const newest = parsed.data.snapshots.sort(
    (a, b) =>
      Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
      (a.id < b.id ? -1 : a.id === b.id ? 0 : 1),
  );
  const byId = new Map<string, Snapshot>();
  for (const snapshot of newest) {
    const { id, companyId, horizonMonths, transactions } = snapshot;
    if (companyId !== demoCompanyId || byId.has(id)) invalidImport();
    if (new Set(transactions.map(({ id }) => id)).size !== transactions.length)
      invalidImport();
    // Preflight the JSON using the length of the destination IDs. The database
    // still checks the exact JSONB size before accepting the batch.
    const remappedData = JSON.stringify({
      horizonMonths,
      transactions: transactions.map((entry) => ({
        ...entry,
        id: previewUuid,
      })),
    });
    if (!fitsByteLimit(remappedData, maxSnapshotDataBytes - 1)) invalidImport();
    byId.set(id, snapshot);
  }

  // An export is newest-first. Resolve its references before any writes and
  // return parents first, even when related snapshots share a timestamp.
  const emitted = new Set<string>();
  const parentFirst: Snapshot[] = [];
  for (const snapshot of [...newest].reverse()) {
    const pending = new Set<string>();
    const lineage: Snapshot[] = [];
    let current = snapshot;
    while (!emitted.has(current.id)) {
      if (pending.has(current.id)) invalidImport();
      pending.add(current.id);
      lineage.push(current);
      if (current.parentSnapshotId === undefined) break;
      const parent = byId.get(current.parentSnapshotId);
      if (!parent) invalidImport();
      current = parent;
    }
    for (const parent of lineage.reverse()) {
      parentFirst.push(parent);
      emitted.add(parent.id);
    }
  }
  return { newest, parentFirst };
}

export function prepareDemoImport({
  companyId,
  snapshots,
}: Pick<ExportBundle, "companyId" | "snapshots">): DemoImportPreview {
  // Deliberately omit existing scenarios and saved runs from the action input.
  const payload = JSON.stringify({ companyId, snapshots });
  if (!fitsActionPayload(payload)) invalidImport();
  const { newest } = readSource({ companyId, snapshots });
  return {
    payload: newest.length === 0 ? null : payload,
    snapshots: newest.map(({ asOfDate, createdAt, transactions }) => ({
      asOfDate,
      createdAt,
      transactionCount: transactions.length,
    })),
  };
}

export function planDemoImport(
  payload: unknown,
  destinationCompanyId: string,
  makeId: () => string = () => crypto.randomUUID(),
): Snapshot[] {
  const company = companyUuid.safeParse(destinationCompanyId);
  if (
    !company.success ||
    typeof payload !== "string" ||
    !fitsActionPayload(payload)
  )
    invalidImport();
  let source: unknown;
  try {
    source = JSON.parse(payload);
  } catch {
    invalidImport();
  }
  const { newest, parentFirst } = readSource(source);
  if (newest.length === 0) invalidImport();

  const used = new Set([company.data]);
  for (const { id, transactions } of newest) {
    used.add(id.toLowerCase());
    for (const transaction of transactions)
      used.add(transaction.id.toLowerCase());
  }
  function newId() {
    const id = companyUuid.safeParse(makeId());
    if (!id.success || used.has(id.data)) invalidImport();
    used.add(id.data);
    return id.data;
  }

  // Storage resolves createdAt ties by ID. Assign increasing new IDs in
  // source display order so a tie does not change the active snapshot.
  const snapshotIds = newest.map(() => newId()).sort();
  const newSnapshotId = new Map(
    newest.map(({ id }, index) => [id, snapshotIds[index]]),
  );
  const newTransactionId = new Map<string, string>();
  return parentFirst.map((snapshot) => {
    const transactions = snapshot.transactions.map((transaction) => {
      const id = newTransactionId.get(transaction.id) ?? newId();
      newTransactionId.set(transaction.id, id);
      return { ...transaction, id };
    });
    const copy = snapshotSchema.safeParse({
      ...snapshot,
      id: newSnapshotId.get(snapshot.id),
      companyId: company.data,
      ...(snapshot.parentSnapshotId !== undefined && {
        parentSnapshotId: newSnapshotId.get(snapshot.parentSnapshotId),
      }),
      transactions,
    });
    if (!copy.success) invalidImport();
    return copy.data;
  });
}
