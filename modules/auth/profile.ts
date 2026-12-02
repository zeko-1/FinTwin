import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { profileSchema, type Profile } from "@/modules/schemas";
import { timestampSchema } from "@/modules/schemas/primitives";

const uuidSchema = z.guid().transform((id) => id.toLowerCase());
const localeSchema = profileSchema.shape.locale;
const profileIdentitySchema = z.strictObject({
  userId: uuidSchema,
  locale: localeSchema,
});
const profileRowSchema = z.strictObject({
  user_id: uuidSchema,
  locale: localeSchema,
  terms_accepted_at: timestampSchema.nullable(),
  test_terms_accepted_at: timestampSchema.nullable(),
  ai_notice_accepted_at: timestampSchema.nullable(),
});
const profileColumns =
  "user_id,locale,terms_accepted_at,test_terms_accepted_at,ai_notice_accepted_at";

function profileIdentity(userId: string, locale: Profile["locale"]) {
  const result = profileIdentitySchema.safeParse({ userId, locale });
  if (!result.success) throw new Error("profile_invalid_input");
  return result.data;
}

function decodeProfile(data: unknown, userId: string): Profile {
  const row = profileRowSchema.safeParse(data);
  if (!row.success || row.data.user_id !== userId)
    throw new Error("profile_unavailable");
  const {
    user_id,
    locale,
    terms_accepted_at,
    test_terms_accepted_at,
    ai_notice_accepted_at,
  } = row.data;
  const profile = profileSchema.safeParse({
    userId: user_id,
    locale,
    ...(terms_accepted_at !== null && { termsAcceptedAt: terms_accepted_at }),
    ...(test_terms_accepted_at !== null && {
      testTermsAcceptedAt: test_terms_accepted_at,
    }),
    ...(ai_notice_accepted_at !== null && {
      aiNoticeAcceptedAt: ai_notice_accepted_at,
    }),
  });
  if (!profile.success) throw new Error("profile_unavailable");
  return profile.data;
}

export async function readProfile(client: SupabaseClient, userId: string) {
  const id = uuidSchema.safeParse(userId);
  if (!id.success) throw new Error("profile_invalid_input");
  const { data, error } = await client
    .from("profiles")
    .select(profileColumns)
    .eq("user_id", id.data)
    .maybeSingle();
  if (error) throw new Error("profile_unavailable");
  return data === null ? null : decodeProfile(data, id.data);
}

export async function readOrCreateProfile(
  client: SupabaseClient,
  userId: string,
  locale: Profile["locale"],
): Promise<Profile> {
  const identity = profileIdentity(userId, locale);
  const existing = await readProfile(client, identity.userId);
  if (existing) return existing;

  const { data, error } = await client
    .from("profiles")
    .insert({ user_id: identity.userId, locale: identity.locale })
    .select(profileColumns)
    .single();
  if (error?.code === "23505") {
    // A first visit in another tab may have initialized this user already.
    const concurrent = await readProfile(client, identity.userId);
    if (concurrent) return concurrent;
  }
  if (error) throw new Error("profile_unavailable");
  return decodeProfile(data, identity.userId);
}

export async function saveProfileLocale(
  client: SupabaseClient,
  userId: string,
  locale: Profile["locale"],
): Promise<Profile> {
  const identity = profileIdentity(userId, locale);
  const { data, error } = await client
    .from("profiles")
    .update({ locale: identity.locale })
    .eq("user_id", identity.userId)
    .select(profileColumns)
    .maybeSingle();
  if (error) throw new Error("profile_unavailable");
  const profile = decodeProfile(data, identity.userId);
  if (profile.locale !== identity.locale)
    throw new Error("profile_unavailable");
  return profile;
}

export async function recordTestTermsAcceptance(
  client: SupabaseClient,
  userId: string,
): Promise<Profile> {
  const id = uuidSchema.safeParse(userId);
  if (!id.success) throw new Error("profile_invalid_input");
  const { data, error } = await client
    .from("profiles")
    .update({ test_terms_accepted_at: new Date().toISOString() })
    .eq("user_id", id.data)
    .is("test_terms_accepted_at", null)
    .select(profileColumns)
    .maybeSingle();
  if (error) throw new Error("profile_unavailable");
  const profile =
    data === null
      ? await readProfile(client, id.data)
      : decodeProfile(data, id.data);
  if (!profile?.testTermsAcceptedAt) throw new Error("profile_unavailable");
  return profile;
}

export async function recordAiNoticeAcceptance(
  client: SupabaseClient,
  userId: string,
): Promise<Profile> {
  const id = uuidSchema.safeParse(userId);
  if (!id.success) throw new Error("profile_invalid_input");
  const { data, error } = await client
    .from("profiles")
    .update({ ai_notice_accepted_at: new Date().toISOString() })
    .eq("user_id", id.data)
    .is("ai_notice_accepted_at", null)
    .select(profileColumns)
    .maybeSingle();
  if (error) throw new Error("profile_unavailable");
  const profile =
    data === null
      ? await readProfile(client, id.data)
      : decodeProfile(data, id.data);
  if (!profile?.aiNoticeAcceptedAt) throw new Error("profile_unavailable");
  return profile;
}
