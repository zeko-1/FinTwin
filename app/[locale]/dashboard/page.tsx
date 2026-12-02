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
import { DataIcon } from "../data/data-icon";
import {
  getCompanyBaseline,
  listCompanySnapshots,
  saveCompanyBaselineRun,
  saveCompanyBaselineScenario,
} from "../onboarding/workspace-actions";
import { DashboardScreen } from "./dashboard-screen";
import "./dashboard.css";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ saved?: string | string[] }>;
};

export async function generateMetadata({ params }: Pick<Props, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "dashboard" });
  return { title: t("title"), description: t("description") };
}

export default async function DashboardPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const [workspace, messages, t, data, onboarding, query] = await Promise.all([
    workspacePage(locale),
    getMessages(),
    getTranslations("dashboard"),
    getTranslations("data"),
    getTranslations("onboarding"),
    searchParams,
  ]);
  const paths = authPaths(locale);
  if (workspace.mode === "unavailable")
    return (
      <main className="site-width dash-content space-y-4 px-5 py-10">
        <h1>{t("title")}</h1>
        <p role="alert">{onboarding("companyUnavailable")}</p>
        <Link href={paths.login}>{onboarding("openAccount")}</Link>
      </main>
    );
  const company = workspace.mode === "signed-in" ? workspace.company : null;
  const readOnly =
    workspace.mode === "signed-in" && workspace.role === "viewer";
  const label = company ? onboarding("openAccount") : data("navigation.home");

  return (
    <main className="site-width dash-workspace">
      <nav className="dash-rail" aria-label={data("navigation.title")}>
        <Link
          href={company ? paths.login : paths.home}
          title={label}
          aria-label={label}
        >
          <DataIcon name="home" />
        </Link>
        <Link
          href={`/${locale}/dashboard`}
          title={t("title")}
          aria-label={t("title")}
          aria-current="page"
        >
          <DataIcon name="chart" />
        </Link>
        <Link
          href={`/${locale}/lab`}
          title={data("navigation.lab")}
          aria-label={data("navigation.lab")}
        >
          <DataIcon name="lab" />
        </Link>
        {!company && (
          <Link
            href={`/${locale}/decisions`}
            title={data("navigation.decisions")}
            aria-label={data("navigation.decisions")}
          >
            <DataIcon name="bookmark" />
          </Link>
        )}
        <Link
          href={`/${locale}/data`}
          title={data("title")}
          aria-label={data("title")}
        >
          <DataIcon name="layers" />
        </Link>
      </nav>
      <div className="dash-content">
        <div className="dash-intro">
          <div>
            <p className="dash-eyebrow">
              <DataIcon name="chart" />
              {company ? <bdi>{company.name}</bdi> : data("company")}
            </p>
            <h1>{t("title")}</h1>
            <p>{t("description")}</p>
          </div>
          {!company && <span className="dash-badge">{data("demoOnly")}</span>}
        </div>
        <NextIntlClientProvider
          locale={locale}
          messages={{ dashboard: messages.dashboard, data: messages.data }}
          timeZone="UTC"
        >
          <DashboardScreen
            locale={locale}
            justSaved={query.saved === "1"}
            key={company ? `${company.id}:${readOnly}` : "demo"}
            companyId={company?.id}
            storage={
              company
                ? {
                    listSnapshots: listCompanySnapshots.bind(
                      null,
                      locale,
                      company.id,
                    ),
                    getRun: getCompanyBaseline.bind(null, locale, company.id),
                    saveScenario: readOnly
                      ? undefined
                      : saveCompanyBaselineScenario.bind(
                          null,
                          locale,
                          company.id,
                        ),
                    saveRun: readOnly
                      ? undefined
                      : saveCompanyBaselineRun.bind(null, locale, company.id),
                  }
                : undefined
            }
          />
        </NextIntlClientProvider>
      </div>
    </main>
  );
}
