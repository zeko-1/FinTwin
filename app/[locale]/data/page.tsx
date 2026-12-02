import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import {
  getMessages,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { routing } from "@/app/locales";
import { requireDemoWorkspace } from "@/modules/auth/next-server";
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
  await requireDemoWorkspace(locale);
  const [messages, t] = await Promise.all([
    getMessages(),
    getTranslations("data"),
  ]);

  return (
    <main className="site-width data-workspace">
      <nav className="data-rail" aria-label={t("navigation.title")}>
        <Link
          href={`/${locale}`}
          title={t("navigation.home")}
          aria-label={t("navigation.home")}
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
        <Link
          href={`/${locale}/decisions`}
          title={t("navigation.decisions")}
          aria-label={t("navigation.decisions")}
        >
          <DataIcon name="bookmark" />
        </Link>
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
              {t("company")}
            </p>
            <h1>{t("title")}</h1>
            <p>{t("description")}</p>
          </div>
          <span className="data-badge data-demo-badge">{t("demoOnly")}</span>
        </div>
        <NextIntlClientProvider
          locale={locale}
          messages={{ data: messages.data }}
          timeZone="UTC"
        >
          <DataScreen locale={locale} />
        </NextIntlClientProvider>
      </div>
    </main>
  );
}
