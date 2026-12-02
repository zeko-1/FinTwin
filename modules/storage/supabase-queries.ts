import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { databaseUuidSchema } from "./supabase-rows";

export type DataTable = "snapshots" | "scenarios" | "runs";
const pageSize = 200;
const identity = z.object({ id: databaseUuidSchema });

export function idOf(input: unknown): string | undefined {
  return identity.safeParse(input).data?.id;
}

export function checkWrite(error: { code: string } | null) {
  if (!error) return;
  if (error.code === "23505") throw new Error("storage_duplicate_id");
  throw new Error("storage_write_denied");
}

export function checkRead(error: unknown) {
  if (error) throw new Error("storage_unavailable");
}

export async function readRow(
  client: SupabaseClient,
  table: DataTable,
  companyId: string,
  id: string,
): Promise<unknown> {
  const { data, error } = await client
    .from(table)
    .select("*")
    .eq("company_id", companyId)
    .eq("id", id)
    .maybeSingle();
  checkRead(error);
  return data;
}

export async function* readPages(
  client: SupabaseClient,
  table: DataTable,
  companyId: string,
  scenarioId?: string,
): AsyncGenerator<unknown> {
  let after: string | undefined;
  for (;;) {
    let page = client.from(table).select("*").eq("company_id", companyId);
    if (scenarioId) page = page.eq("scenario_id", scenarioId);
    if (after) page = page.gt("id", after);
    const { data, error } = await page.order("id").limit(pageSize);
    checkRead(error);
    if (!Array.isArray(data)) throw new Error("storage_corrupt_record");
    if (data.length === 0) return;
    for (const row of data) yield row;
    // UUID keyset pagination avoids offset shifts and the REST API row limit.
    const last = idOf(data.at(-1));
    if (!last || (after && last <= after))
      throw new Error("storage_corrupt_record");
    if (data.length < pageSize) return;
    after = last;
  }
}
