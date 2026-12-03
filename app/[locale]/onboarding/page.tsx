import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { routing } from "@/app/locales";
import { companyPage } from "@/modules/auth/company-session";
import { authPaths } from "@/modules/auth/config";
import { signOut } from "../login/actions";
import { createFirstCompany, importDemoSnapshots } from "./actions";
import { OnboardingScreen } from "./onboarding-screen";
import "../settings/account-pages.css";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ status?: string | string[] }>;
};

export async function generateMetadata({ params }: Pick<Props, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "onboarding" });
  return { title: t("title") };
}

export default async function OnboardingPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const [workspace, messages, query, t] = await Promise.all([
    companyPage(locale),
    getMessages(),
    searchParams,
    getTranslations("onboarding"),
  ]);
  if (workspace.mode === "unavailable")
    return (
      <main className="site-width ft-account-page">
        <section className="ft-stage ft-account-panel">
          <h1 className="text-[length:var(--ft-type-title)] font-semibold leading-snug">
            {t("title")}
          </h1>
          <p role="alert" className="ft-account-note ft-account-error">
            {t("companyUnavailable")}
          </p>
          <Link
            className="ft-account-link justify-self-start"
            href={authPaths(locale).login}
          >
            {t("openAccount")}
          </Link>
        </section>
      </main>
    );
  if (workspace.role === "viewer") redirect(authPaths(locale).data);
  const status =
    query.status === "created" ||
    query.status === "invalid-company" ||
    query.status === "company-error"
      ? query.status
      : undefined;
  const company = workspace.company
    ? { id: workspace.company.id, name: workspace.company.name }
    : null;
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={{ onboarding: messages.onboarding }}
    >
      <OnboardingScreen
        locale={locale}
        company={company}
        status={status}
        createCompanyAction={createFirstCompany.bind(null, locale)}
        importSnapshotsAction={importDemoSnapshots.bind(
          null,
          locale,
          company?.id ?? "",
        )}
        signOutAction={signOut.bind(null, locale)}
      />
    </NextIntlClientProvider>
  );
}
