"use server";

import { z } from "zod";
import { setActiveCompany } from "@/modules/auth/active-company";
import { companySession } from "@/modules/auth/company-session";
import { parseAuthLocale, type AuthLocale } from "@/modules/auth/config";
import { invitationTokenSchema } from "./contract";

type Failure = "invalid" | "auth_required" | "unavailable";
type InvitationResult = { ok: true } | { ok: false; error: Failure };

export async function acceptCompanyInvitation(
  rawLocale: AuthLocale,
  rawToken: string,
  confirmation: boolean,
): Promise<InvitationResult> {
  const locale = parseAuthLocale(rawLocale);
  const token = invitationTokenSchema.safeParse(rawToken);
  if (!locale || !token.success || confirmation !== true)
    return { ok: false, error: "invalid" };

  try {
    // A recipient can be signed in without already belonging to a company.
    // The verified session also enforces the configured same origin.
    const store = await companySession(locale, true);
    if (!store) return { ok: false, error: "auth_required" };
    const { data, error } = await store.client.rpc("accept_invitation", {
      token: token.data,
    });
    // Do not reveal whether an invalid link was expired, used, or not found.
    if (error?.code === "22023") return { ok: false, error: "invalid" };
    if (error?.code === "42501") return { ok: false, error: "auth_required" };
    const companyId = z.guid().safeParse(data);
    if (error || !companyId.success) return { ok: false, error: "unavailable" };
    setActiveCompany(store, companyId.data);
    return { ok: true };
  } catch {
    return { ok: false, error: "unavailable" };
  }
}
