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
import { readCompanyDecisionSource } from "../actions";
import { PrintScreen } from "./print-screen";
import "./print.css";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ run?: string | string[]; from?: string | string[] }>;
};

export async function generateMetadata({ params }: Pick<Props, "params">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const t = await getTranslations({ locale, namespace: "report" });
  return { title: t("title") };
}

export default async function PrintPage({ params, searchParams }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const [workspace, messages, query] = await Promise.all([
    workspacePage(locale),
    getMessages(),
    searchParams,
  ]);
  if (workspace.mode === "unavailable") {
    const [t, onboarding] = await Promise.all([
      getTranslations("report"),
      getTranslations("onboarding"),
    ]);
    return (
      <main className="site-width space-y-3 ps-5 pe-5 py-10">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p role="alert">{t("unavailable")}</p>
        <Link className="underline" href={authPaths(locale).login}>
          {onboarding("openAccount")}
        </Link>
      </main>
    );
  }
  const company = workspace.mode === "signed-in" ? workspace.company : null;
  const run = idSchema.safeParse(query.run);
  return (
    <NextIntlClientProvider
      locale={locale}
      messages={{
        report: messages.report,
        data: messages.data,
        dashboard: messages.dashboard,
        lab: messages.lab,
        decisions: messages.decisions,
        decision: messages.decision,
      }}
      timeZone="UTC"
    >
      <PrintScreen
        key={`${company?.id ?? "demo"}:${run.success ? run.data : "invalid"}`}
        locale={locale}
        runId={run.success ? run.data : null}
        from={!company && query.from === "lab" ? "lab" : "decisions"}
        loadSourceAction={
          company
            ? readCompanyDecisionSource.bind(null, locale, company.id)
            : undefined
        }
      />
    </NextIntlClientProvider>
  );
}
