import { z } from "zod";
import {
  amountSchema,
  dateSchema,
  directionSchema,
  halalasSchema,
  HORIZON_MONTHS,
  idSchema,
  MAX_INPUT_HALALAS,
  monthSchema,
  nonBlankText,
  timestampSchema,
} from "./primitives";

const labelSchema = nonBlankText(160);

export const transactionSchema = z
  .strictObject({
    id: idSchema,
    direction: directionSchema,
    category: nonBlankText(80),
    label: labelSchema,
    amount: amountSchema,
    dueDate: dateSchema,
    expectedDate: dateSchema.optional(),
    recurrence: z.enum(["none", "monthly"]),
    flexibility: z.enum(["fixed", "flexible"]),
    status: z.enum(["confirmed", "assumed"]),
    source: z.enum(["demo", "excel", "manual", "twin"]),
    updatedAt: timestampSchema,
  })
  .transform((transaction) => ({
    ...transaction,
    expectedDate: transaction.expectedDate ?? transaction.dueDate,
  }));

export const snapshotSchema = z
  .strictObject({
    id: idSchema,
    companyId: idSchema,
    asOfDate: dateSchema,
    openingCash: halalasSchema.min(-MAX_INPUT_HALALAS).max(MAX_INPUT_HALALAS),
    reserve: halalasSchema.min(0).max(MAX_INPUT_HALALAS),
    horizonMonths: z.literal(HORIZON_MONTHS),
    transactions: z.array(transactionSchema.readonly()).readonly(),
    parentSnapshotId: idSchema.optional(),
    createdAt: timestampSchema,
  })
  .readonly();

const costFields = { id: idSchema, label: labelSchema, amount: amountSchema };
const searchRangeSchema = z
  .strictObject({
    fromMonth: monthSchema,
    toMonth: monthSchema,
  })
  .refine(({ fromMonth, toMonth }) => fromMonth <= toMonth, {
    path: ["toMonth"],
  });

export const scenarioOverridesSchema = z.strictObject({
  moveReceipts: z
    .array(
      z.strictObject({
        transactionId: idSchema,
        newExpectedDate: dateSchema,
      }),
    )
    .optional(),
  recurringCosts: z
    .array(z.strictObject({ ...costFields, startMonth: monthSchema }))
    .optional(),
  oneTimeCosts: z
    .array(z.strictObject({ ...costFields, month: monthSchema }))
    .optional(),
  movableItemId: idSchema.optional(),
  searchRange: searchRangeSchema.optional(),
  lockedTransactionIds: z.array(idSchema),
});

export const scenarioSchema = z
  .strictObject({
    id: idSchema,
    companyId: idSchema,
    snapshotId: idSchema,
    name: nonBlankText(160),
    overrides: scenarioOverridesSchema,
    createdAt: timestampSchema,
    savedAt: timestampSchema.optional(),
    // Ordinary decisions omit kind. Older local records use the existing ID prefixes.
    kind: z.enum(["baseline", "preview"]).optional(),
  })
  .refine(({ kind, savedAt }) => kind !== "baseline" || savedAt === undefined, {
    path: ["savedAt"],
  });

export type Transaction = z.infer<typeof transactionSchema>;
export type Snapshot = z.infer<typeof snapshotSchema>;
export type ScenarioOverrides = z.infer<typeof scenarioOverridesSchema>;
export type Scenario = z.infer<typeof scenarioSchema>;
