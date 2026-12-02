"use server";

import { z } from "zod";
import { companyNameSchema, listCompanies } from "@/modules/auth/company";
import { companySession } from "@/modules/auth/company-session";
import { parseAuthLocale, type AuthLocale } from "@/modules/auth/config";
import { storageForSession } from "@/modules/storage";

type SettingsError = "invalid" | "denied" | "unavailable";
type Failure = { ok: false; error: SettingsError };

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

  return { ok: true, client: session.client, ...current } as const;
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
