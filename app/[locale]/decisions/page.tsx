import Link from "next/link";
import { WorkspaceNavigation } from "../workspace-navigation";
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
  listCompanyDecisionRuns,
  listCompanyDecisions,
  readCompanyDecisionSource,
} from "./actions";
import { DecisionsScreen } from "./decisions-screen";
import "../dashboard/dashboard.css";
import "../lab/lab.css";
import "./decisions.css";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "decisions" });
  return { title: t("title"), description: t("description") };
}

export default async function DecisionsPage({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const [workspace, messages, t, data, onboarding] = await Promise.all([
    workspacePage(locale),
    getMessages(),
    getTranslations("decisions"),
    getTranslations("data"),
    getTranslations("onboarding"),
  ]);
  const paths = authPaths(locale);
  if (workspace.mode === "unavailable")
    return (
      <main className="site-width space-y-3 ps-5 pe-5 py-10">
        <h1 className="text-[length:var(--ft-type-title)] font-semibold">
          {t("title")}
        </h1>
        <p role="alert">{t("signedLoadFailed")}</p>
        <Link className="underline" href={paths.login}>
          {onboarding("openAccount")}
        </Link>
      </main>
    );
  const signed = workspace.mode === "signed-in" ? workspace : null;
  return (
    <main className="site-width ft-workspace dash-workspace lab-workspace">
      <WorkspaceNavigation
        locale={locale}
        current="decisions"
        signedIn={!!signed}
        label={data("navigation.title")}
        labels={{
          home: signed ? onboarding("openAccount") : data("navigation.home"),
          dashboard: data("navigation.dashboard"),
          lab: data("navigation.lab"),
          decisions: t("title"),
          data: data("title"),
        }}
      />
      <div className="dash-content ft-stage">
        <div className="dash-intro">
          <div>
            <p className="dash-eyebrow">
              <DataIcon name="bookmark" />
              <bdi>{signed?.company.name ?? data("company")}</bdi>
            </p>
            <h1>{t("title")}</h1>
            <p>{t("description")}</p>
          </div>
          {!signed && <span className="dash-badge">{data("demoOnly")}</span>}
        </div>
        <NextIntlClientProvider
          locale={locale}
          messages={{
            decisions: messages.decisions,
            data: messages.data,
            dashboard: messages.dashboard,
            lab: messages.lab,
            decision: messages.decision,
            report: messages.report,
          }}
          timeZone="UTC"
        >
          <DecisionsScreen
            key={signed?.company.id ?? "demo"}
            locale={locale}
            access={
              signed
                ? {
                    canRerun: signed.role !== "viewer",
                    allowRemoteExplanation: signed.aiNoticeAccepted,
                    listScenarios: listCompanyDecisions.bind(
                      null,
                      locale,
                      signed.company.id,
                    ),
                    listRuns: listCompanyDecisionRuns.bind(
                      null,
                      locale,
                      signed.company.id,
                    ),
                    readReport: readCompanyDecisionSource.bind(
                      null,
                      locale,
                      signed.company.id,
                    ),
                  }
                : undefined
            }
          />
        </NextIntlClientProvider>
      </div>
    </main>
  );
}
