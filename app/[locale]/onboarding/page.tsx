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
      <main className="ft-glass site-width my-8 space-y-2 rounded-2xl border py-5 ps-5 pe-5 text-[length:var(--ft-type-body)] leading-relaxed">
        <h1 className="text-[length:var(--ft-type-title)] font-semibold leading-snug">
          {t("title")}
        </h1>
        <p role="alert" className="text-[#4d0e12]">
          {t("companyUnavailable")}
        </p>
        <Link
          className="inline-flex min-h-11 items-center font-medium underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil"
          href={authPaths(locale).login}
        >
          {t("openAccount")}
        </Link>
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
