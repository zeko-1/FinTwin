import { redirect } from "next/navigation";
import { activeMembership } from "./active-company";
import { listCompanies } from "./company";
import { authPaths, type AuthLocale } from "./config";
import { getVerifiedUser } from "./identity";
import { activeCompanyCookieName, signedInDemoCookieName } from "./flow-policy";
import { authStore, isDemoWorkspace, mayUseAuthOrigin } from "./next-server";
import { readOrCreateProfile } from "./profile";

// Profile-only operations (including demo choice and AI consent) do not require a company.
export async function acceptedCompanySession(
  locale: AuthLocale,
  action = false,
) {
  const store = await authStore(action);
  if (!store || (action && !(await mayUseAuthOrigin(store.config.appOrigin))))
    return null;
  const user = await getVerifiedUser(store.client);
  if (!user) return null;
  const profile = await readOrCreateProfile(store.client, user.id, locale);
  if (!profile.testTermsAcceptedAt) return null;
  return { ...store, profile };
}

type AcceptedSession = NonNullable<
  Awaited<ReturnType<typeof acceptedCompanySession>>
>;

function isSignedInDemo({ jar, profile }: AcceptedSession) {
  // This cookie selects a mode only after Auth has verified the same user.
  return jar.get(signedInDemoCookieName)?.value === profile.userId;
}

export async function companySession(locale: AuthLocale, action = false) {
  if (await isDemoWorkspace()) return null;
  const store = await acceptedCompanySession(locale, action);
  return store && !isSignedInDemo(store) ? store : null;
}

export async function scopedCompanySession(
  locale: AuthLocale,
  companyId: string,
  write = false,
) {
  const store = await companySession(locale, true);
  if (!store) return null;
  const [scope] = await listCompanies(store.client, companyId);
  if (!scope || (write && scope.membership.role === "viewer")) return null;
  return { client: store.client, companyId: scope.company.id };
}

export async function companyPage(locale: AuthLocale) {
  let store: Awaited<ReturnType<typeof companySession>>;
  try {
    store = await companySession(locale);
  } catch {
    return { mode: "unavailable" } as const;
  }
  if (!store) redirect(authPaths(locale).login);
  return readCompanyPage(store);
}

async function readCompanyPage(store: AcceptedSession) {
  try {
    const current = activeMembership(
      await listCompanies(store.client),
      store.jar.get(activeCompanyCookieName)?.value,
    );
    return {
      mode: "signed-in",
      company: current?.company ?? null,
      role: current?.membership.role ?? null,
      aiNoticeAccepted: !!store.profile.aiNoticeAcceptedAt,
    } as const;
  } catch {
    return { mode: "unavailable" } as const;
  }
}

export async function workspacePage(locale: AuthLocale) {
  if (await isDemoWorkspace()) return { mode: "demo" } as const;
  let store: AcceptedSession | null;
  try {
    store = await acceptedCompanySession(locale);
  } catch {
    return { mode: "unavailable" } as const;
  }
  if (!store) redirect(authPaths(locale).login);
  if (isSignedInDemo(store))
    return {
      mode: "demo",
      aiNoticeAccepted: !!store.profile.aiNoticeAcceptedAt,
    } as const;
  const workspace = await readCompanyPage(store);
  if (workspace.mode === "unavailable") return workspace;
  if (!workspace.company || !workspace.role)
    redirect(authPaths(locale).onboarding);
  return { ...workspace, company: workspace.company, role: workspace.role };
}
