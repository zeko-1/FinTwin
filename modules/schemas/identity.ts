import { z } from "zod";
import { idSchema, nonBlankText, timestampSchema } from "./primitives";

export const companySchema = z.strictObject({
  id: idSchema,
  name: nonBlankText(120),
  createdBy: idSchema.nullable(),
  createdAt: timestampSchema,
});

export const membershipSchema = z.strictObject({
  companyId: idSchema,
  userId: idSchema,
  role: z.enum(["owner", "editor", "viewer"]),
});

export const profileSchema = z.strictObject({
  userId: idSchema,
  locale: z.enum(["ar", "en"]),
  termsAcceptedAt: timestampSchema.optional(),
  testTermsAcceptedAt: timestampSchema.optional(),
  aiNoticeAcceptedAt: timestampSchema.optional(),
});

export type Company = z.infer<typeof companySchema>;
export type Membership = z.infer<typeof membershipSchema>;
export type Profile = z.infer<typeof profileSchema>;
