"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import {
  companyNameSchema,
  createCompany,
  listCompanies,
} from "@/modules/auth/company";
import { companySession } from "@/modules/auth/company-session";
import {
  authPaths,
  parseAuthLocale,
  type AuthLocale,
} from "@/modules/auth/config";
import { appendCompanySnapshots } from "@/modules/storage/supabase";
import { planDemoImport } from "./import-plan";

export async function createFirstCompany(
  rawLocale: AuthLocale,
  form: FormData,
) {
  const locale = parseAuthLocale(rawLocale) ?? "ar";
  const paths = authPaths(locale);
  const name = companyNameSchema.safeParse(form.get("companyName"));
  if (!name.success) redirect(`${paths.onboarding}?status=invalid-company`);
  let status: "created" | "company-error" | "existing" | "signed-out";
  try {
    const store = await companySession(locale, true);
    if (!store) status = "signed-out";
    else {
      const [current] = await listCompanies(store.client);
      if (current) status = "existing";
      else {
        await createCompany(store.client, name.data);
        status = "created";
      }
    }
  } catch {
    status = "company-error";
  }
  if (status === "signed-out") redirect(paths.login);
  if (status === "existing") redirect(paths.onboarding);
  if (status === "created") revalidatePath(paths.onboarding);
  redirect(`${paths.onboarding}?status=${status}`);
}

export async function importDemoSnapshots(
  rawLocale: AuthLocale,
  companyId: string,
  payload: string,
): Promise<boolean> {
  const locale = parseAuthLocale(rawLocale);
  if (!locale) return false;
  try {
    const store = await companySession(locale, true);
    if (!store) return false;
    const [context] = await listCompanies(store.client, companyId);
    if (!context || context.membership.role === "viewer") return false;
    const snapshots = planDemoImport(payload, context.company.id);
    if (!snapshots.length) return false;
    await appendCompanySnapshots(store.client, context.company.id, snapshots);
    return true;
  } catch {
    return false;
  }
}
