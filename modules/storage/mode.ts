import type { SupabaseClient } from "@supabase/supabase-js";
import type { StorageAdapter } from "./adapter";
import { createIndexedDbAdapter } from "./indexed-db";
import { createSupabaseAdapter } from "./supabase";

export type StorageSession =
  | { mode: "demo" }
  | { mode: "signed-in"; client: SupabaseClient; companyId: string };

export function storageForSession(session: StorageSession): StorageAdapter {
  if (session.mode === "demo") return createIndexedDbAdapter();
  return createSupabaseAdapter(session.client, session.companyId);
}
