import { Buffer } from "node:buffer";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";

const adminClaims = z.object({ role: z.literal("service_role") });

function isServerKey(value: string) {
  if (!value || value.length > 4096) return false;
  if (/^sb_secret_[A-Za-z0-9_-]+$/u.test(value)) return true;
  const jwt = /^[A-Za-z0-9_-]+\.([A-Za-z0-9_-]+)\.[A-Za-z0-9_-]+$/u.exec(value);
  if (!jwt) return false;
  try {
    const claims: unknown = JSON.parse(
      Buffer.from(jwt[1], "base64url").toString("utf8"),
    );
    return adminClaims.safeParse(claims).success;
  } catch {
    return false;
  }
}

// Only the account-delete route supplies this server credential. No storage
// client or elevated database operations are returned to the caller.
export function accountRemover(supabaseUrl: string, credential?: string) {
  const key = credential?.trim();
  if (!key || !isServerKey(key)) return null;
  const client = createClient(supabaseUrl, key, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  });
  return async (verifiedUserId: string) => {
    if (!z.guid().safeParse(verifiedUserId).success) return false;
    const { error } = await client.auth.admin.deleteUser(verifiedUserId, false);
    return error === null;
  };
}
