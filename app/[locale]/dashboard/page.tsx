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
import { DataIcon } from "../data/data-icon";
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
  await requireDemoWorkspace(locale);
  const [messages, t, data, query] = await Promise.all([
    getMessages(),
    getTranslations("dashboard"),
    getTranslations("data"),
    searchParams,
  ]);

  return (
    <main className="site-width dash-workspace">
      <nav className="dash-rail" aria-label={data("navigation.title")}>
        <Link
          href={`/${locale}`}
          title={data("navigation.home")}
          aria-label={data("navigation.home")}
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
        <Link
          href={`/${locale}/decisions`}
          title={data("navigation.decisions")}
          aria-label={data("navigation.decisions")}
        >
          <DataIcon name="bookmark" />
        </Link>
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
              {data("company")}
            </p>
            <h1>{t("title")}</h1>
            <p>{t("description")}</p>
          </div>
          <span className="dash-badge">{data("demoOnly")}</span>
        </div>
        <NextIntlClientProvider
          locale={locale}
          messages={{ dashboard: messages.dashboard, data: messages.data }}
          timeZone="UTC"
        >
          <DashboardScreen locale={locale} justSaved={query.saved === "1"} />
        </NextIntlClientProvider>
      </div>
    </main>
  );
}
