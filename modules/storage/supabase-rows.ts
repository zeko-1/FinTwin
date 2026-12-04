import { z } from "zod";
import {
  runResultSchema,
  snapshotSchema,
  type RunResult,
  type Snapshot,
} from "@/modules/schemas";
import {
  dateSchema,
  halalasSchema,
  timestampSchema,
} from "@/modules/schemas/primitives";
import { packRunForWrite, readRunPayload } from "./run-payload";

// PostgreSQL accepts any syntactically valid UUID, irrespective of version.
export const databaseUuidSchema = z.guid().transform((id) => id.toLowerCase());

export const databaseTimestampSchema = timestampSchema
  .transform((timestamp, ctx) => {
    const date = new Date(timestamp);
    const fraction = timestamp.match(/\.(\d+)/u)?.[1].replace(/0+$/u, "") ?? "";
    if (!Number.isFinite(date.getTime()) || fraction.length > 6) {
      ctx.addIssue({ code: "custom", message: "Invalid database timestamp" });
      return z.NEVER;
    }
    // Date normalizes the offset; retain the fraction separately so comparisons
    // also distinguish PostgreSQL's microseconds beyond JS's milliseconds.
    return `${date.toISOString().slice(0, 19)}.${fraction.padEnd(3, "0")}Z`;
  })
  .pipe(timestampSchema);

const databaseHalalasSchema = z.union([
  halalasSchema,
  z
    .string()
    .max(17)
    .regex(/^-?(?:0|[1-9]\d*)$/u)
    .transform(Number)
    .pipe(halalasSchema),
]);

const recordColumns = {
  id: databaseUuidSchema,
  company_id: databaseUuidSchema,
  created_at: databaseTimestampSchema,
};
const snapshotFields = snapshotSchema.unwrap().shape;
const snapshotWriteSchema = z.strictObject({
  ...recordColumns,
  parent_snapshot_id: databaseUuidSchema.nullable(),
  as_of_date: dateSchema,
  opening_cash: databaseHalalasSchema,
  reserve: databaseHalalasSchema,
  data: z.strictObject({
    horizonMonths: snapshotFields.horizonMonths,
    transactions: snapshotFields.transactions,
  }),
});
const snapshotReadSchema = snapshotWriteSchema.extend({
  created_by: databaseUuidSchema.nullable(),
});

const runWriteSchema = z.strictObject({
  ...recordColumns,
  scenario_id: databaseUuidSchema,
  snapshot_id: databaseUuidSchema,
  engine_version: runResultSchema.unwrap().shape.engineVersion,
  result: z.unknown(),
});
const runReadSchema = runWriteSchema.extend({
  created_by: databaseUuidSchema.nullable(),
});

function forWrite<T>(parsed: z.ZodSafeParseResult<T>): T {
  if (!parsed.success) throw new Error("storage_invalid_record");
  return parsed.data;
}

export function snapshotFromRow(input: unknown): Snapshot | null {
  const row = snapshotReadSchema.safeParse(input);
  if (!row.success) return null;
  const value = row.data;
  const snapshot = snapshotSchema.safeParse({
    id: value.id,
    companyId: value.company_id,
    ...(value.parent_snapshot_id !== null
      ? { parentSnapshotId: value.parent_snapshot_id }
      : {}),
    asOfDate: value.as_of_date,
    openingCash: value.opening_cash,
    reserve: value.reserve,
    createdAt: value.created_at,
    ...value.data,
  });
  return snapshot.success ? snapshot.data : null;
}

export function snapshotToRow(input: Snapshot) {
  const snapshot = forWrite(snapshotSchema.safeParse(input));
  return forWrite(
    snapshotWriteSchema.safeParse({
      id: snapshot.id,
      company_id: snapshot.companyId,
      parent_snapshot_id: snapshot.parentSnapshotId ?? null,
      as_of_date: snapshot.asOfDate,
      opening_cash: snapshot.openingCash,
      reserve: snapshot.reserve,
      created_at: snapshot.createdAt,
      data: {
        horizonMonths: snapshot.horizonMonths,
        transactions: snapshot.transactions,
      },
    }),
  );
}

export function runFromRow(input: unknown): RunResult | null {
  const row = runReadSchema.safeParse(input);
  if (!row.success) return null;
  const value = row.data;
  const run = readRunPayload(value.result);
  if (!run) return null;
  const time = databaseTimestampSchema.safeParse(run.ranAt);
  if (
    run.id.toLowerCase() !== value.id ||
    run.companyId.toLowerCase() !== value.company_id ||
    run.scenarioId.toLowerCase() !== value.scenario_id ||
    run.snapshotId.toLowerCase() !== value.snapshot_id ||
    run.engineVersion !== value.engine_version ||
    !time.success ||
    time.data !== value.created_at
  )
    return null;
  return run;
}

export function runToRow(input: RunResult) {
  const run = forWrite(runResultSchema.safeParse(input));
  const result = packRunForWrite(run);
  const row = forWrite(
    runWriteSchema.safeParse({
      id: run.id,
      company_id: run.companyId,
      scenario_id: run.scenarioId,
      snapshot_id: run.snapshotId,
      engine_version: run.engineVersion,
      created_at: run.ranAt,
      result,
    }),
  );
  return { ...row, result };
}
