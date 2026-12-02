import { redirect } from "next/navigation";
import { listCompanies } from "./company";
import { authPaths, type AuthLocale } from "./config";
import { getVerifiedUser } from "./identity";
import { authStore, isDemoWorkspace, mayUseAuthOrigin } from "./next-server";
import { readOrCreateProfile } from "./profile";

export async function companySession(locale: AuthLocale, action = false) {
  if (await isDemoWorkspace()) return null;
  const store = await authStore(action);
  if (!store || (action && !(await mayUseAuthOrigin(store.config.appOrigin))))
    return null;
  const user = await getVerifiedUser(store.client);
  if (!user) return null;
  const profile = await readOrCreateProfile(store.client, user.id, locale);
  if (!profile.testTermsAcceptedAt) return null;
  return store;
}

export async function companyPage(locale: AuthLocale) {
  let store: Awaited<ReturnType<typeof companySession>>;
  try {
    store = await companySession(locale);
  } catch {
    return { mode: "unavailable" } as const;
  }
  if (!store) redirect(authPaths(locale).login);
  try {
    const [current] = await listCompanies(store.client);
    return { mode: "signed-in", company: current?.company ?? null } as const;
  } catch {
    return { mode: "unavailable" } as const;
  }
}

export async function workspacePage(locale: AuthLocale) {
  if (await isDemoWorkspace()) return { mode: "demo" } as const;
  const workspace = await companyPage(locale);
  if (workspace.mode === "unavailable") return workspace;
  if (!workspace.company) redirect(authPaths(locale).onboarding);
  return { mode: workspace.mode, company: workspace.company } as const;
}
