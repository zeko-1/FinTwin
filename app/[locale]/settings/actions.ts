"use server";

import { z } from "zod";
import { setActiveCompany } from "@/modules/auth/active-company";
import { companyNameSchema, listCompanies } from "@/modules/auth/company";
import { companySession } from "@/modules/auth/company-session";
import { parseAuthLocale, type AuthLocale } from "@/modules/auth/config";
import { membershipSchema, type Membership } from "@/modules/schemas";
import { storageForSession } from "@/modules/storage";
import { inviteHref, invitationTokenSchema } from "./invite/contract";

type SettingsError = "invalid" | "denied" | "unavailable";
type Failure = { ok: false; error: SettingsError };
type MemberFailure = { ok: false; error: SettingsError | "last_owner" };
type MutationResult = { ok: true } | MemberFailure;

const companyUuid = z.guid().transform((value) => value.toLowerCase());
const failure = (error: SettingsError): Failure => ({ ok: false, error });

async function settingsScope(rawLocale: AuthLocale, rawCompanyId: string) {
  const locale = parseAuthLocale(rawLocale);
  const id = companyUuid.safeParse(rawCompanyId);
  if (!locale || !id.success) return failure("invalid");

  // The bound ID is not authorization. Re-check the caller and tenant against
  // Supabase with the same-origin, verified user's session.
  const session = await companySession(locale, true);
  if (!session) return failure("denied");
  const [current] = await listCompanies(session.client, id.data);
  if (
    !current ||
    current.company.id !== id.data ||
    current.membership.companyId !== id.data
  )
    return failure("denied");

  return { ok: true, client: session.client, session, ...current } as const;
}

const inviteRoleSchema = z.enum(["editor", "viewer"]);

function membershipFailure(code: string | undefined): MemberFailure {
  if (code === "42501") return failure("denied");
  if (code === "23514") return { ok: false, error: "last_owner" };
  if (code === "P0002" || code === "22023") return failure("invalid");
  return failure("unavailable");
}

export async function selectCompanyWorkspace(
  locale: AuthLocale,
  companyId: string,
): Promise<MutationResult> {
  try {
    const scope = await settingsScope(locale, companyId);
    if (!scope.ok) return scope;
    setActiveCompany(scope.session, scope.company.id);
    return { ok: true };
  } catch {
    return failure("unavailable");
  }
}

export async function createCompanyInvitation(
  locale: AuthLocale,
  companyId: string,
  role: Membership["role"],
): Promise<{ ok: true; link: string } | MemberFailure> {
  const input = inviteRoleSchema.safeParse(role);
  if (!input.success) return failure("invalid");
  try {
    const scope = await settingsScope(locale, companyId);
    if (!scope.ok) return scope;
    if (scope.membership.role !== "owner") return failure("denied");
    const { data, error } = await scope.client.rpc("create_invitation", {
      company_id: scope.company.id,
      role: input.data,
    });
    if (error) return membershipFailure(error.code);
    const token = invitationTokenSchema.safeParse(data);
    if (!token.success) return failure("unavailable");
    return {
      ok: true,
      link: inviteHref(scope.session.config.appOrigin, locale, token.data),
    };
  } catch {
    return failure("unavailable");
  }
}

export async function changeCompanyMemberRole(
  locale: AuthLocale,
  companyId: string,
  userId: string,
  role: Membership["role"],
): Promise<MutationResult> {
  const member = companyUuid.safeParse(userId);
  const requested = membershipSchema.shape.role.safeParse(role);
  if (!member.success || !requested.success) return failure("invalid");
  try {
    const scope = await settingsScope(locale, companyId);
    if (!scope.ok) return scope;
    if (scope.membership.role !== "owner") return failure("denied");
    const { data, error } = await scope.client.rpc("change_member_role", {
      company_id: scope.company.id,
      user_id: member.data,
      role: requested.data,
    });
    if (error) return membershipFailure(error.code);
    return data === true ? { ok: true } : failure("unavailable");
  } catch {
    return failure("unavailable");
  }
}

export async function removeCompanyMember(
  locale: AuthLocale,
  companyId: string,
  userId: string,
): Promise<MutationResult> {
  const member = companyUuid.safeParse(userId);
  if (!member.success) return failure("invalid");
  try {
    const scope = await settingsScope(locale, companyId);
    if (!scope.ok) return scope;
    if (scope.membership.role !== "owner") return failure("denied");
    const { data, error } = await scope.client.rpc("remove_member", {
      company_id: scope.company.id,
      user_id: member.data,
    });
    if (error) return membershipFailure(error.code);
    return data === true ? { ok: true } : failure("unavailable");
  } catch {
    return failure("unavailable");
  }
}

export async function exportCompanyData(
  locale: AuthLocale,
  companyId: string,
): Promise<{ ok: true; json: string } | Failure> {
  try {
    const scope = await settingsScope(locale, companyId);
    if (!scope.ok) return scope;
    const storage = storageForSession({
      mode: "signed-in",
      client: scope.client,
      companyId: scope.company.id,
    });
    const {
      companyId: exportedCompanyId,
      snapshots,
      scenarios,
      runs,
    } = await storage.exportCompany(scope.company.id);
    if (exportedCompanyId !== scope.company.id) return failure("unavailable");
    return {
      ok: true,
      json: JSON.stringify(
        { companyId: exportedCompanyId, snapshots, scenarios, runs },
        null,
        2,
      ),
    };
  } catch {
    return failure("unavailable");
  }
}

export async function deleteCompanyData(
  locale: AuthLocale,
  companyId: string,
  confirmation: string,
): Promise<{ ok: true } | Failure> {
  try {
    const scope = await settingsScope(locale, companyId);
    if (!scope.ok) return scope;
    if (scope.membership.role !== "owner") return failure("denied");

    const entered = companyNameSchema.safeParse(confirmation);
    if (!entered.success || entered.data !== scope.company.name)
      return failure("invalid");

    // delete_company independently checks the current owner under its company
    // lock and cascades through that company's rows. There is no admin client.
    const { data, error } = await scope.client.rpc("delete_company", {
      company_id: scope.company.id,
    });
    if (error?.code === "42501") return failure("denied");
    if (error || data !== true) return failure("unavailable");
    return { ok: true };
  } catch {
    return failure("unavailable");
  }
}
