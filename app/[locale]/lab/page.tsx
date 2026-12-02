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
import { idSchema } from "@/modules/schemas/primitives";
import { DataIcon } from "../data/data-icon";
import { listCompanySnapshots } from "../onboarding/workspace-actions";
import {
  acceptLabAiNotice,
  appendLabRerun,
  readLabPreviewRun,
  readLabRerunResult,
  readLabRerunScenario,
  readLabRerunSnapshot,
  saveCompanyLabDecision,
  saveLabPreviewRun,
  saveLabPreviewScenario,
} from "./actions";
import { LabScreen } from "./lab-screen";
import { RerunScreen } from "./rerun-screen";
import "../dashboard/dashboard.css";
import "./lab.css";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{
    receipt?: string | string[];
    rerun?: string | string[];
  }>;
};

export async function generateMetadata({ params }: Pick<Props, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "lab" });
  return { title: t("title"), description: t("description") };
}

export default async function LabPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const [workspace, messages, t, data, onboarding, query] = await Promise.all([
    workspacePage(locale),
    getMessages(),
    getTranslations("lab"),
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
  const receipt = idSchema.safeParse(query.receipt);
  const rerun = idSchema.safeParse(query.rerun);
  const nav = [
    {
      path: company ? "/login" : "",
      name: "home",
      title: company ? onboarding("openAccount") : data("navigation.home"),
    },
    { path: "/dashboard", name: "chart", title: data("navigation.dashboard") },
    { path: "/lab", name: "lab", title: t("title") },
    {
      path: "/decisions",
      name: "bookmark",
      title: data("navigation.decisions"),
    },
    { path: "/data", name: "layers", title: data("title") },
  ] as const;
  return (
    <main className="site-width dash-workspace lab-workspace">
      <nav className="dash-rail" aria-label={data("navigation.title")}>
        {nav.map(({ path, name, title }) => (
          <Link
            key={path}
            href={`/${locale}${path}`}
            title={title}
            aria-label={title}
            aria-current={path === "/lab" ? "page" : undefined}
          >
            <DataIcon name={name} />
          </Link>
        ))}
      </nav>
      <div className="dash-content">
        <div className="dash-intro">
          <div>
            <p className="dash-eyebrow">
              <DataIcon name="lab" />
              {company ? <bdi>{company.name}</bdi> : data("company")}
            </p>
            <h1>{t("title")}</h1>
            <p>{t("description")}</p>
          </div>
          {!company && <span className="dash-badge">{data("demoOnly")}</span>}
        </div>
        <NextIntlClientProvider
          locale={locale}
          messages={{
            lab: messages.lab,
            data: messages.data,
            dashboard: messages.dashboard,
            decision: messages.decision,
            decisions: messages.decisions,
            report: messages.report,
          }}
          timeZone="UTC"
        >
          {workspace.mode === "signed-in" && workspace.role === "viewer" ? (
            <section className="lab-card lab-state">
              <p role="status">{t("readOnly")}</p>
              <Link className="lab-button lab-primary" href={paths.dashboard}>
                {data("navigation.dashboard")}
              </Link>
            </section>
          ) : query.rerun !== undefined ? (
            <RerunScreen
              key={`${company?.id ?? "demo"}:${rerun.success ? rerun.data : "invalid"}`}
              id={rerun.success ? rerun.data : null}
              locale={locale}
              companyId={company?.id}
              storage={
                company
                  ? {
                      listSnapshots: listCompanySnapshots.bind(
                        null,
                        locale,
                        company.id,
                      ),
                      getScenario: readLabRerunScenario.bind(
                        null,
                        locale,
                        company.id,
                      ),
                      getSnapshot: readLabRerunSnapshot.bind(
                        null,
                        locale,
                        company.id,
                      ),
                      saveRun: appendLabRerun.bind(null, locale, company.id),
                      getRun: readLabRerunResult.bind(null, locale, company.id),
                    }
                  : undefined
              }
            />
          ) : (
            <LabScreen
              key={company?.id ?? "demo"}
              locale={locale}
              receiptId={receipt.success ? receipt.data : null}
              access={
                workspace.mode === "signed-in"
                  ? {
                      companyId: workspace.company.id,
                      aiNoticeAccepted: workspace.aiNoticeAccepted,
                      saveDecision: saveCompanyLabDecision.bind(
                        null,
                        locale,
                        workspace.company.id,
                      ),
                      acceptAiNotice: acceptLabAiNotice.bind(
                        null,
                        locale,
                        true,
                      ),
                      storage: {
                        listSnapshots: listCompanySnapshots.bind(
                          null,
                          locale,
                          workspace.company.id,
                        ),
                        getRun: readLabPreviewRun.bind(
                          null,
                          locale,
                          workspace.company.id,
                        ),
                        saveScenario: saveLabPreviewScenario.bind(
                          null,
                          locale,
                          workspace.company.id,
                        ),
                        saveRun: saveLabPreviewRun.bind(
                          null,
                          locale,
                          workspace.company.id,
                        ),
                      },
                    }
                  : undefined
              }
            />
          )}
        </NextIntlClientProvider>
      </div>
    </main>
  );
}
