import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { sessionCookieName } from "./client";
import {
  demoCookieName,
  demoCookieValue,
  serverAuthCookie,
} from "./flow-policy";
import { getVerifiedUser } from "./identity";
import { authStore } from "./next-server";
import { readProfile } from "./profile";

type Quota = "allowed" | "limited" | "unavailable";

export type TwinAccess =
  | { mode: "demo" }
  | { mode: "signed-in"; consumeQuota: () => Promise<Quota> }
  | {
      error:
        "auth_required" | "notice_required" | "unavailable" | "bad_request";
    };

async function consumeQuota(
  client: SupabaseClient,
  dailyLimit: number,
): Promise<Quota> {
  if (
    !Number.isInteger(dailyLimit) ||
    dailyLimit < 1 ||
    dailyLimit > 2_147_483_647
  )
    return "unavailable";
  try {
    const { data, error } = await client.rpc("consume_ai_quota", {
      daily_limit: dailyLimit,
    });
    if (error || typeof data !== "boolean") return "unavailable";
    return data ? "allowed" : "limited";
  } catch {
    return "unavailable";
  }
}

export async function getTwinAccess(
  request: Request,
  dailyLimit: number,
): Promise<TwinAccess> {
  try {
    const jar = await cookies();
    const hasSessionCookie = jar
      .getAll()
      .some(
        ({ name }) =>
          serverAuthCookie(name, sessionCookieName) &&
          !name.startsWith(`${sessionCookieName}-`),
      );
    if (!hasSessionCookie) {
      return jar.get(demoCookieName)?.value === demoCookieValue
        ? { mode: "demo" }
        : { error: "auth_required" };
    }

    // A stale or invalid signed-in session cannot silently turn into demo mode.
    const store = await authStore(true);
    if (!store) return { error: "auth_required" };
    const origin = store.config.appOrigin;
    if (
      request.headers.get("origin") !== origin ||
      request.headers.get("host") !== new URL(origin).host
    )
      return { error: "bad_request" };

    const user = await getVerifiedUser(store.client);
    if (!user) return { error: "auth_required" };
    const profile = await readProfile(store.client, user.id);
    if (!profile?.testTermsAcceptedAt) return { error: "auth_required" };
    if (!profile.aiNoticeAcceptedAt) return { error: "notice_required" };
    return {
      mode: "signed-in",
      consumeQuota: () => consumeQuota(store.client, dailyLimit),
    };
  } catch {
    return { error: "unavailable" };
  }
}
