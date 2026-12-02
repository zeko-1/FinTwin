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
import { listCompanies, type CompanyMembership } from "@/modules/auth/company";
import { authPaths } from "@/modules/auth/config";
import { getVerifiedUser } from "@/modules/auth/identity";
import { authStore } from "@/modules/auth/next-server";
import { deleteCompanyData, exportCompanyData } from "./actions";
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
  let scope: CompanyMembership | undefined;
  try {
    [scope] = await listCompanies(store.client);
  } catch {
    // An unavailable company lookup must not hide account-level rights.
    companyUnavailable = true;
  }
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
        <aside className="site-width space-y-2 px-5 pt-6">
          <p role="alert">{t("loadError")}</p>
          <Link className="underline" href={login}>
            {t("openAccount")}
          </Link>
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
      />
    </NextIntlClientProvider>
  );
}
