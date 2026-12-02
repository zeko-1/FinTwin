import { NextResponse } from "next/server";
import { z } from "zod";
import { accountRemover } from "@/modules/auth/account-admin";
import { authPaths } from "@/modules/auth/config";
import { getVerifiedUser } from "@/modules/auth/identity";
import { authStore, forgetAuthCookies } from "@/modules/auth/next-server";
import { logApiRoute } from "../../route-log";
import { readDeleteConfirmation } from "./confirmation";

export const runtime = "nodejs";

const cache = { "Cache-Control": "private, no-store" };
const statusSchema = z.enum(["ready", "transfer_required"]);
type AccountStore = NonNullable<Awaited<ReturnType<typeof authStore>>>;

async function deletionStatus(client: AccountStore["client"]) {
  try {
    const { data, error } = await client.rpc("account_delete_status");
    return error ? null : (statusSchema.safeParse(data).data ?? null);
  } catch {
    return null;
  }
}

async function deleteAccount(request: Request) {
  const store = await authStore(true);
  // Verify the configured origin, not an origin or destination supplied
  // by browser form fields. GET is not a destructive operation.
  if (
    !store ||
    request.headers.get("sec-fetch-site") === "cross-site" ||
    request.headers.get("origin") !== store.config.appOrigin ||
    request.headers.get("host") !== new URL(store.config.appOrigin).host
  )
    return NextResponse.json(
      { error: "denied" },
      { status: 403, headers: cache },
    );

  const { locale, confirmed } = await readDeleteConfirmation(request);
  const { login, settings } = authPaths(locale);
  const go = (path: string) =>
    NextResponse.redirect(new URL(path, store.config.appOrigin), {
      status: 303,
      headers: cache,
    });
  const user = await getVerifiedUser(store.client);
  if (!user) return go(login);
  if (!confirmed) return go(`${settings}?status=account-invalid`);

  const status = await deletionStatus(store.client);
  if (status === "transfer_required")
    return go(`${settings}?status=transfer-required`);
  if (status !== "ready") return go(`${settings}?status=account-unavailable`);
  try {
    const remove = accountRemover(
      store.config.supabaseUrl,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
    );
    if (remove && (await remove(user.id))) {
      await forgetAuthCookies();
      return go(`${login}?status=account-deleted`);
    }
    // The database rechecks ownership during the hard delete. Report a
    // concurrent transfer blocker using the verified user, never raw errors.
    if (remove && (await deletionStatus(store.client)) === "transfer_required")
      return go(`${settings}?status=transfer-required`);
  } catch {
    // Do not expose or log account headers, identifiers or provider errors.
  }
  return go(`${settings}?status=account-unavailable`);
}

export const POST = logApiRoute("/api/account/delete", deleteAccount);
