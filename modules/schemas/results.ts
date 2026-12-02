import { z } from "zod";
import {
  amountSchema,
  dateSchema,
  directionSchema,
  halalasSchema,
  HORIZON_MONTHS,
  idSchema,
  monthSchema,
  nonBlankText,
  timestampSchema,
} from "./primitives";

const messageKeySchema = z
  .string()
  .max(120)
  .regex(/^[A-Za-z][A-Za-z0-9_-]*(?:\.[A-Za-z][A-Za-z0-9_-]*)+$/);
const paramNameSchema = z
  .string()
  .max(80)
  .regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);
// Localized messages interpolate numbers and tokens (IDs, ISO dates), not prose.
const messageParamsSchema = z
  .record(paramNameSchema, z.union([halalasSchema, idSchema]))
  .readonly();
const messageSchema = z.strictObject({
  key: messageKeySchema,
  params: messageParamsSchema,
});
export const assumptionSchema = messageSchema
  .extend({ confirmedByUser: z.boolean() })
  .readonly();

const monthResultSchema = z
  .strictObject({
    month: monthSchema,
    opening: halalasSchema,
    receipts: halalasSchema.min(0),
    payments: halalasSchema.min(0),
    closing: halalasSchema,
  })
  .readonly();

const driverSchema = z
  .strictObject({
    transactionId: idSchema,
    label: nonBlankText(160),
    month: monthSchema,
    amount: amountSchema,
    direction: directionSchema,
  })
  .readonly();

const windowFlagSchema = z
  .strictObject({
    transactionId: idSchema,
    expectedDate: dateSchema,
    reason: z.enum(["onOrBeforeAsOf", "rolledForward", "outsideWindow"]),
    firstProjectedMonth: monthSchema.nullable(),
  })
  .readonly();

const breachSchema = z
  .strictObject({
    month: monthSchema,
    drivers: z.array(driverSchema).readonly(),
  })
  .refine(({ month, drivers }) =>
    drivers.every((driver) => driver.month === month),
  )
  .readonly();

export const planResultSchema = z
  .strictObject({
    months: z
      .array(monthResultSchema)
      .length(HORIZON_MONTHS)
      .refine((months) =>
        months.every(({ month }, index) => month === index + 1),
      )
      .readonly(),
    firstBreachMonth: monthSchema.nullable(),
    minBalance: halalasSchema,
    minBalanceMonth: monthSchema,
    endingCash: halalasSchema,
    drivers: z.array(driverSchema).readonly(),
    breaches: z.array(breachSchema).max(HORIZON_MONTHS).readonly().optional(),
    windowFlags: z.array(windowFlagSchema).readonly(),
  })
  .refine(
    ({ breaches, firstBreachMonth }) =>
      breaches === undefined ||
      ((breaches[0]?.month ?? null) === firstBreachMonth &&
        breaches.every(
          ({ month }, index) =>
            index === 0 || month > breaches[index - 1].month,
        )),
    { path: ["breaches"] },
  )
  .readonly();

const optionFields = { movableMonth: monthSchema, plan: planResultSchema };
export const optionResultSchema = z
  .strictObject({
    ...optionFields,
    feasible: z.boolean(),
    failure: messageSchema.readonly().optional(),
  })
  .readonly();

export const nextStepSchema = z
  .strictObject({
    action: z.enum(["proceed", "defer", "adjust", "hold"]),
    headlineKey: messageKeySchema,
    reasonKey: messageKeySchema,
    tradeOffKey: messageKeySchema,
    nextActionKey: messageKeySchema,
    assumptionToVerifyKey: messageKeySchema,
    rerunConditionKey: messageKeySchema,
    params: messageParamsSchema,
    sensitivity: z
      .strictObject({
        month: monthSchema,
        closing: halalasSchema,
        breaches: z.boolean(),
      })
      .readonly()
      .optional(),
    remainingGap: halalasSchema.min(1).optional(),
  })
  .refine((step) => step.remainingGap === undefined || step.action === "hold", {
    path: ["remainingGap"],
  })
  .readonly();

export const runResultSchema = z
  .strictObject({
    id: idSchema,
    companyId: idSchema,
    scenarioId: idSchema,
    snapshotId: idSchema,
    engineVersion: idSchema,
    ranAt: timestampSchema,
    assumptions: z.array(assumptionSchema).readonly(),
    baseline: planResultSchema,
    tested: planResultSchema,
    options: z.array(optionResultSchema).max(HORIZON_MONTHS).readonly(),
    recommended: z.strictObject(optionFields).readonly().nullable(),
    nextStep: nextStepSchema,
    // Quoted facts may include bounded user-entered labels, which are not UI messages.
    explanationFacts: z
      .record(paramNameSchema, z.union([halalasSchema, nonBlankText(160)]))
      .readonly(),
  })
  .readonly();

export type Assumption = z.infer<typeof assumptionSchema>;
export type PlanResult = z.infer<typeof planResultSchema>;
export type OptionResult = z.infer<typeof optionResultSchema>;
export type NextStep = z.infer<typeof nextStepSchema>;
export type RunResult = z.infer<typeof runResultSchema>;
