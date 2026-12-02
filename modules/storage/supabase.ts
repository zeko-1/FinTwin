import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  runResultSchema,
  scenarioSchema,
  snapshotSchema,
} from "@/modules/schemas";
import { isSavedScenario, type StorageAdapter } from "./adapter";
import {
  checkRead,
  checkWrite,
  idOf,
  readPages,
  readRow,
  type DataTable,
} from "./supabase-queries";
import {
  databaseUuidSchema,
  runFromRow,
  runToRow,
  snapshotFromRow,
  snapshotToRow,
} from "./supabase-rows";
import type { Snapshot } from "@/modules/schemas";
import { scenarioFromRow, scenarioToRow } from "./supabase-scenario";

type TenantRecord = { id: string; companyId: string };
type Decoder<T> = (raw: unknown) => T | null;

const exportSchema = z.strictObject({
  companyId: databaseUuidSchema,
  snapshots: z.array(snapshotSchema),
  scenarios: z.array(scenarioSchema),
  runs: z.array(runResultSchema),
});

function newestFirst<T extends TenantRecord>(
  rows: T[],
  date: (row: T) => string,
) {
  return rows.sort(
    (a, b) =>
      Date.parse(date(b)) - Date.parse(date(a)) ||
      (a.id < b.id ? -1 : a.id === b.id ? 0 : 1),
  );
}

// One insert keeps a reviewed import atomic, with the same codec and RLS
// as ordinary snapshot saves. The caller uses a verified user session.
export async function appendCompanySnapshots(
  client: SupabaseClient,
  scopedCompanyId: string,
  snapshots: readonly Snapshot[],
) {
  const companyId = databaseUuidSchema.parse(scopedCompanyId);
  const rows = snapshots.map(snapshotToRow);
  if (!rows.length || rows.some(({ company_id }) => company_id !== companyId))
    throw new Error("storage_company_mismatch");
  checkWrite(
    (await client.from("snapshots").insert(rows.length === 1 ? rows[0] : rows))
      .error,
  );
}

export function createSupabaseAdapter(
  client: SupabaseClient,
  scopedCompanyId: string,
): StorageAdapter {
  const scope = databaseUuidSchema.safeParse(scopedCompanyId);
  if (!scope.success) throw new Error("storage_company_required");
  const companyId = scope.data;
  const inCompany = (candidate: string) =>
    candidate.toLowerCase() === companyId;

  function requireCompany(candidate: string) {
    if (!inCompany(candidate)) throw new Error("storage_company_mismatch");
  }

  async function get<T extends TenantRecord>(
    table: DataTable,
    id: string,
    decode: Decoder<T>,
  ): Promise<T | null> {
    const key = databaseUuidSchema.safeParse(id).data;
    if (!key) return null;
    const record = decode(await readRow(client, table, companyId, key));
    return record &&
      inCompany(record.companyId) &&
      record.id.toLowerCase() === key
      ? record
      : null;
  }

  async function list<T extends TenantRecord>(
    table: DataTable,
    decode: Decoder<T>,
    options: { scenarioId?: string; strict?: boolean } = {},
  ): Promise<T[]> {
    const valid: T[] = [];
    for await (const raw of readPages(
      client,
      table,
      companyId,
      options.scenarioId,
    )) {
      const record = decode(raw);
      if (record && inCompany(record.companyId)) valid.push(record);
      else if (options.strict) throw new Error("storage_corrupt_record");
    }
    return valid;
  }

  async function saveScenario(
    input: Parameters<StorageAdapter["saveScenario"]>[0],
  ) {
    const row = scenarioToRow(input);
    requireCompany(row.company_id);
    let existing = await readRow(client, "scenarios", companyId, row.id);
    if (existing === null) {
      const { error } = await client.from("scenarios").insert(row);
      if (error?.code !== "23505") return checkWrite(error);
      // Another save may have inserted the same scenario after our first read.
      existing = await readRow(client, "scenarios", companyId, row.id);
      if (existing === null) return checkWrite(error);
    }

    const stored = scenarioFromRow(existing);
    if (!stored || !inCompany(stored.companyId) || stored.id !== row.id)
      throw new Error("storage_corrupt_record");
    if (
      stored.snapshotId !== row.snapshot_id ||
      stored.createdAt !== row.created_at ||
      (stored.kind ?? "decision") !== row.scenario_kind
    )
      throw new Error("storage_invalid_record");

    const { data, error } = await client
      .from("scenarios")
      .update({
        name: row.name,
        overrides: row.overrides,
        updated_at: new Date().toISOString(),
        ...(row.saved_at !== null ? { saved_at: row.saved_at } : {}),
      })
      .eq("company_id", companyId)
      .eq("id", row.id)
      .select("id")
      .maybeSingle();
    checkWrite(error);
    if (idOf(data) !== row.id) throw new Error("storage_write_denied");
  }

  return {
    async saveSnapshot(snapshot) {
      await appendCompanySnapshots(client, companyId, [snapshot]);
    },
    getSnapshot: (id) => get("snapshots", id, snapshotFromRow),
    async listSnapshots(id) {
      return inCompany(id)
        ? newestFirst(
            await list("snapshots", snapshotFromRow),
            (row) => row.createdAt,
          )
        : [];
    },
    saveScenario,
    getScenario: (id) => get("scenarios", id, scenarioFromRow),
    async listScenarios(id) {
      return inCompany(id)
        ? newestFirst(
            (await list("scenarios", scenarioFromRow)).filter(isSavedScenario),
            (row) => row.savedAt ?? row.createdAt,
          )
        : [];
    },
    async saveRun(run) {
      const row = runToRow(run);
      requireCompany(row.company_id);
      checkWrite((await client.from("runs").insert(row)).error);
    },
    getRun: (id) => get("runs", id, runFromRow),
    async listRuns(id) {
      const scenarioId = databaseUuidSchema.safeParse(id).data;
      if (!scenarioId) return [];
      const runs = await list("runs", runFromRow, { scenarioId });
      return newestFirst(
        runs.filter((row) => row.scenarioId.toLowerCase() === scenarioId),
        (row) => row.ranAt,
      );
    },
    async exportCompany(id) {
      requireCompany(id);
      const { data, error } = await client
        .from("companies")
        .select("id")
        .eq("id", companyId)
        .maybeSingle();
      checkRead(error);
      if (idOf(data) !== companyId) throw new Error("storage_company_mismatch");
      const strict = { strict: true };
      const [snapshots, scenarios, runs] = await Promise.all([
        list("snapshots", snapshotFromRow, strict),
        list("scenarios", scenarioFromRow, strict),
        list("runs", runFromRow, strict),
      ]);
      const parsed = exportSchema.safeParse({
        companyId,
        snapshots: newestFirst(snapshots, (row) => row.createdAt),
        scenarios: newestFirst(scenarios, (row) => row.createdAt),
        runs: newestFirst(runs, (row) => row.ranAt),
      });
      if (!parsed.success) throw new Error("storage_corrupt_record");
      return parsed.data;
    },
    async clearAll() {
      throw new Error("storage_clear_demo_only");
    },
  };
}
