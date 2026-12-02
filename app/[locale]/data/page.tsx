import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { routing } from "@/app/locales";
import { workspacePage } from "@/modules/auth/company-session";
import { authPaths } from "@/modules/auth/config";
import {
  listCompanySnapshots,
  saveCompanySnapshot,
} from "../onboarding/workspace-actions";
import { DataScreen } from "./data-screen";
import { DataIcon } from "./data-icon";
import "./data.css";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "data" });
  return { title: t("title"), description: t("description") };
}

export default async function DataPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const [workspace, messages, t, onboarding] = await Promise.all([
    workspacePage(locale),
    getMessages(),
    getTranslations("data"),
    getTranslations("onboarding"),
  ]);
  const paths = authPaths(locale);
  if (workspace.mode === "unavailable")
    return (
      <main className="site-width data-content space-y-4 px-5 py-10">
        <h1>{t("title")}</h1>
        <p role="alert">{onboarding("companyUnavailable")}</p>
        <Link href={paths.login}>{onboarding("openAccount")}</Link>
      </main>
    );
  const company = workspace.mode === "signed-in" ? workspace.company : null;
  const readOnly =
    workspace.mode === "signed-in" && workspace.role === "viewer";
  const label = company ? onboarding("openAccount") : t("navigation.home");

  return (
    <main className="site-width data-workspace">
      <nav className="data-rail" aria-label={t("navigation.title")}>
        <Link
          href={company ? paths.login : paths.home}
          title={label}
          aria-label={label}
        >
          <DataIcon name="home" />
        </Link>
        <Link
          href={`/${locale}/dashboard`}
          title={t("navigation.dashboard")}
          aria-label={t("navigation.dashboard")}
        >
          <DataIcon name="chart" />
        </Link>
        <Link
          href={`/${locale}/lab`}
          title={t("navigation.lab")}
          aria-label={t("navigation.lab")}
        >
          <DataIcon name="lab" />
        </Link>
        {!company && (
          <Link
            href={`/${locale}/decisions`}
            title={t("navigation.decisions")}
            aria-label={t("navigation.decisions")}
          >
            <DataIcon name="bookmark" />
          </Link>
        )}
        <Link
          href={`/${locale}/data`}
          title={t("title")}
          aria-label={t("title")}
          aria-current="page"
        >
          <DataIcon name="layers" />
        </Link>
      </nav>
      <div className="data-content">
        <div className="data-intro">
          <div>
            <p className="data-eyebrow">
              <DataIcon name="layers" />
              {company ? <bdi>{company.name}</bdi> : t("company")}
            </p>
            <h1>{t("title")}</h1>
            <p>{t("description")}</p>
          </div>
          {!company && (
            <span className="data-badge data-demo-badge">{t("demoOnly")}</span>
          )}
        </div>
        <NextIntlClientProvider
          locale={locale}
          messages={{ data: messages.data, onboarding: messages.onboarding }}
          timeZone="UTC"
        >
          <DataScreen
            locale={locale}
            key={company ? `${company.id}:${readOnly}` : "demo"}
            access={
              company
                ? {
                    companyId: company.id,
                    storage: {
                      listSnapshots: listCompanySnapshots.bind(
                        null,
                        locale,
                        company.id,
                      ),
                      saveSnapshot: readOnly
                        ? undefined
                        : saveCompanySnapshot.bind(null, locale, company.id),
                    },
                  }
                : undefined
            }
          />
        </NextIntlClientProvider>
      </div>
    </main>
  );
}
