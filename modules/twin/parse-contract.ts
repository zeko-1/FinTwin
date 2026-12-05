import { z } from "zod";
import {
  idSchema,
  monthSchema,
  nonBlankText,
} from "@/modules/schemas/primitives";

export const TWIN_TEXT_LIMIT = 500;
export const TWIN_ITEM_LIMIT = 32;
export const twinTextSchema = z.string().trim().min(1).max(TWIN_TEXT_LIMIT);
const authoredText = nonBlankText(TWIN_TEXT_LIMIT);
const unique = (ids: readonly string[]) => new Set(ids).size === ids.length;
const item = z.strictObject({ id: idSchema, label: nonBlankText(160) });
export const clarificationReason = z.enum(["item", "amount", "range"]);

export const twinRequestSchema = z.strictObject({
  locale: z.enum(["ar", "en"]),
  text: authoredText,
  items: z
    .array(item)
    .max(TWIN_ITEM_LIMIT)
    .refine((items) => unique(items.map(({ id }) => id))),
  clarification: z
    .strictObject({ reason: clarificationReason, answer: authoredText })
    .optional(),
});

export const proposalArgsSchema = z
  .strictObject({
    movableItemId: idSchema,
    lockedItemIds: z.array(idSchema).max(TWIN_ITEM_LIMIT).refine(unique),
    search: z.enum(["earliest", "range"]),
    fromMonth: monthSchema.optional(),
    toMonth: monthSchema.optional(),
  })
  .refine(
    ({ movableItemId, lockedItemIds, search, fromMonth, toMonth }) =>
      !lockedItemIds.includes(movableItemId) &&
      (search === "earliest"
        ? fromMonth === undefined && toMonth === undefined
        : fromMonth !== undefined &&
          toMonth !== undefined &&
          fromMonth <= toMonth),
  );

const clarificationArgsSchema = z.strictObject({ reason: clarificationReason });
export const twinResponseSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("proposal"), proposal: proposalArgsSchema }),
  z.strictObject({
    kind: z.literal("clarification"),
    reason: clarificationReason,
  }),
]);
export const twinErrorCodeSchema = z.enum([
  "bad_request",
  "limited",
  "quota",
  "provider_limited",
  "auth_required",
  "notice_required",
  "unavailable",
  "invalid_response",
  "timeout",
  "needs_manual",
]);

export type TwinRequest = z.infer<typeof twinRequestSchema>;
export type TwinItem = z.infer<typeof item>;
export type TwinResponse = z.infer<typeof twinResponseSchema>;
export type TwinProposal = z.infer<typeof proposalArgsSchema>;
export type TwinErrorCode = z.infer<typeof twinErrorCodeSchema>;
export type TwinClarification = z.infer<typeof clarificationReason>;

export function validateTwinCall(
  calls: readonly { name?: string; args?: unknown }[] | undefined,
  items: readonly TwinItem[],
): TwinResponse | null {
  if (!calls || calls.length !== 1) return null;
  const [call] = calls;
  if (call.name === "ask_clarification") {
    const output = clarificationArgsSchema.safeParse(call.args);
    return output.success
      ? { kind: "clarification", reason: output.data.reason }
      : null;
  }
  if (call.name !== "propose_scenario") return null;
  const output = proposalArgsSchema.safeParse(call.args);
  if (!output.success) return null;
  const known = new Set(items.map(({ id }) => id));
  return known.has(output.data.movableItemId) &&
    output.data.lockedItemIds.every((id) => known.has(id))
    ? { kind: "proposal", proposal: output.data }
    : null;
}
