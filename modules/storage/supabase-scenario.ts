import { z } from "zod";
import { scenarioSchema, type Scenario } from "@/modules/schemas";
import { databaseTimestampSchema, databaseUuidSchema } from "./supabase-rows";

const scenarioWriteSchema = z.strictObject({
  id: databaseUuidSchema,
  company_id: databaseUuidSchema,
  snapshot_id: databaseUuidSchema,
  name: scenarioSchema.shape.name,
  overrides: scenarioSchema.shape.overrides,
  created_at: databaseTimestampSchema,
  updated_at: databaseTimestampSchema,
  scenario_kind: z.enum(["baseline", "preview", "decision"]),
  saved_at: databaseTimestampSchema.nullable(),
});
const scenarioReadSchema = scenarioWriteSchema.extend({
  created_by: databaseUuidSchema.nullable(),
});

export function scenarioFromRow(input: unknown): Scenario | null {
  const row = scenarioReadSchema.safeParse(input);
  if (!row.success) return null;
  const value = row.data;
  const parsed = scenarioSchema.safeParse({
    id: value.id,
    companyId: value.company_id,
    snapshotId: value.snapshot_id,
    name: value.name,
    overrides: value.overrides,
    createdAt: value.created_at,
    ...(value.scenario_kind !== "decision"
      ? { kind: value.scenario_kind }
      : {}),
    ...(value.saved_at !== null ? { savedAt: value.saved_at } : {}),
  });
  return parsed.success ? parsed.data : null;
}

export function scenarioToRow(input: Scenario) {
  const parsed = scenarioSchema.safeParse(input);
  if (!parsed.success) throw new Error("storage_invalid_record");
  const value = parsed.data;
  const row = scenarioWriteSchema.safeParse({
    id: value.id,
    company_id: value.companyId,
    snapshot_id: value.snapshotId,
    name: value.name,
    overrides: value.overrides,
    created_at: value.createdAt,
    updated_at: value.savedAt ?? value.createdAt,
    scenario_kind: value.kind ?? "decision",
    saved_at: value.savedAt ?? null,
  });
  if (!row.success) throw new Error("storage_invalid_record");
  return row.data;
}
