import { z } from "zod";
import {
  dateSchema,
  halalasSchema,
  monthSchema,
} from "@/modules/schemas/primitives";

export const explainAssumptionSchema = z.enum([
  "decision.assumption.collection",
  "decision.assumption.locked",
]);

const explanationFactsSchema = z.strictObject({
  action: z.enum(["proceed", "defer", "adjust", "hold"]),
  reserveHalalas: halalasSchema.min(0),
  testedMinHalalas: halalasSchema,
  recommendedMinHalalas: halalasSchema.optional(),
  purchaseMonth: monthSchema.optional(),
  remainingGapHalalas: halalasSchema.min(1).optional(),
  testedFirstBreachMonth: monthSchema.optional(),
  receiptExpectedDate: dateSchema.optional(),
});

export const explanationFactKeys = Object.keys(
  explanationFactsSchema.shape,
) as (keyof z.infer<typeof explanationFactsSchema>)[];

export const explainInputSchema = z.strictObject({
  locale: z.enum(["ar", "en"]),
  explanationFacts: explanationFactsSchema.refine((facts) => {
    const hasAmount = facts.recommendedMinHalalas !== undefined;
    const hasMonth = facts.purchaseMonth !== undefined;
    return (
      hasAmount === hasMonth &&
      (facts.action !== "defer" || hasAmount) &&
      (facts.action === "hold"
        ? facts.remainingGapHalalas !== undefined && !hasAmount
        : facts.remainingGapHalalas === undefined)
    );
  }),
  approvedAssumptions: z
    .array(explainAssumptionSchema)
    .max(2)
    .refine((keys) => new Set(keys).size === keys.length),
});

const text = z.string().trim().min(1).max(800);
export const explainModelSchema = z.strictObject({ text });
export const explainResponseSchema = explainModelSchema.extend({
  source: z.enum(["gemini", "template"]),
});

export type ExplainInput = z.infer<typeof explainInputSchema>;
export type ExplainResponse = z.infer<typeof explainResponseSchema>;
