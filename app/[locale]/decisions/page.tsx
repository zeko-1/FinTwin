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
  await requireDemoWorkspace(locale);
  const [messages, t, data] = await Promise.all([
    getMessages(),
    getTranslations("decisions"),
    getTranslations("data"),
  ]);
  const nav = [
    { path: "", icon: "home", label: data("navigation.home") },
    { path: "/dashboard", icon: "chart", label: data("navigation.dashboard") },
    { path: "/lab", icon: "lab", label: data("navigation.lab") },
    { path: "/decisions", icon: "bookmark", label: t("title") },
    { path: "/data", icon: "layers", label: data("title") },
  ] as const;
  return (
    <main className="site-width dash-workspace lab-workspace">
      <nav className="dash-rail" aria-label={data("navigation.title")}>
        {nav.map(({ path, icon, label }) => (
          <Link
            key={path}
            href={`/${locale}${path}`}
            title={label}
            aria-label={label}
            aria-current={path === "/decisions" ? "page" : undefined}
          >
            <DataIcon name={icon} />
          </Link>
        ))}
      </nav>
      <div className="dash-content">
        <div className="dash-intro">
          <div>
            <p className="dash-eyebrow">
              <DataIcon name="bookmark" />
              {data("company")}
            </p>
            <h1>{t("title")}</h1>
            <p>{t("description")}</p>
          </div>
          <span className="dash-badge">{data("demoOnly")}</span>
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
          <DecisionsScreen locale={locale} />
        </NextIntlClientProvider>
      </div>
    </main>
  );
}
