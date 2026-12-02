import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { routing } from "@/app/locales";
import { requireDemoWorkspace } from "@/modules/auth/next-server";
import { idSchema } from "@/modules/schemas/primitives";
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
  await requireDemoWorkspace(locale);
  const [messages, query] = await Promise.all([getMessages(), searchParams]);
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
        key={run.success ? run.data : "invalid"}
        locale={locale}
        runId={run.success ? run.data : null}
        from={query.from === "lab" ? "lab" : "decisions"}
      />
    </NextIntlClientProvider>
  );
}
