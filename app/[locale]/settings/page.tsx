import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { routing } from "@/app/locales";
import { activeMembership } from "@/modules/auth/active-company";
import { listCompanies, type CompanyMembership } from "@/modules/auth/company";
import { authPaths } from "@/modules/auth/config";
import { getVerifiedUser } from "@/modules/auth/identity";
import { activeCompanyCookieName } from "@/modules/auth/flow-policy";
import { listCompanyMembers, type CompanyMember } from "@/modules/auth/members";
import { authStore } from "@/modules/auth/next-server";
import {
  changeCompanyMemberRole,
  createCompanyInvitation,
  deleteCompanyData,
  exportCompanyData,
  removeCompanyMember,
  selectCompanyWorkspace,
} from "./actions";
import { SettingsScreen } from "./settings-screen";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
};

export async function generateMetadata({
  params,
}: Pick<Props, "params">): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "settings" });
  return { title: t("title") };
}

export default async function SettingsPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const { login } = authPaths(locale);
  const store = await authStore();
  if (!store || !(await getVerifiedUser(store.client))) redirect(login);
  const [messages, t, query] = await Promise.all([
    getMessages(),
    getTranslations("settings"),
    searchParams,
  ]);
  let companyUnavailable = false;
  let memberships: CompanyMembership[] = [];
  try {
    memberships = await listCompanies(store.client);
  } catch {
    // An unavailable company lookup must not hide account-level rights.
    companyUnavailable = true;
  }
  const scope = activeMembership(
    memberships,
    store.jar.get(activeCompanyCookieName)?.value,
  );
  let members: CompanyMember[] | null = null;
  if (scope) {
    try {
      members = await listCompanyMembers(store.client, scope.membership);
    } catch {
      // No full roster is inferred when authorization changed mid-request.
    }
  }
  const owner = scope?.membership.role === "owner";
  const status =
    query.status === "account-invalid" ||
    query.status === "account-unavailable" ||
    query.status === "transfer-required"
      ? query.status
      : undefined;
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={{ settings: messages.settings }}
    >
      {companyUnavailable && (
        <aside className="site-width ft-account-page ft-account-page--wide ft-account-warning">
          <div className="ft-stage ft-account-panel">
            <p role="alert" className="ft-account-note ft-account-error">
              {t("loadError")}
            </p>
            <Link className="ft-account-link justify-self-start" href={login}>
              {t("openAccount")}
            </Link>
          </div>
        </aside>
      )}
      <SettingsScreen
        locale={locale}
        company={
          scope
            ? { name: scope.company.name, role: scope.membership.role }
            : null
        }
        status={status}
        exportCompanyAction={
          scope && exportCompanyData.bind(null, locale, scope.company.id)
        }
        deleteCompanyAction={
          scope?.membership.role === "owner"
            ? deleteCompanyData.bind(null, locale, scope.company.id)
            : undefined
        }
        memberManagement={
          scope
            ? {
                companyId: scope.company.id,
                actorId: scope.membership.userId,
                members,
                invitationRoles: ["editor", "viewer"],
                createInvitationAction: owner
                  ? createCompanyInvitation.bind(null, locale, scope.company.id)
                  : undefined,
                changeRoleAction: owner
                  ? changeCompanyMemberRole.bind(null, locale, scope.company.id)
                  : undefined,
                removeMemberAction: owner
                  ? removeCompanyMember.bind(null, locale, scope.company.id)
                  : undefined,
              }
            : undefined
        }
        workspaceSelection={
          scope && memberships.length > 1
            ? {
                currentId: scope.company.id,
                companies: memberships.map(({ company: { id, name } }) => ({
                  id,
                  name,
                })),
                selectAction: selectCompanyWorkspace.bind(null, locale),
              }
            : undefined
        }
      />
    </NextIntlClientProvider>
  );
}
