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
import { idSchema } from "@/modules/schemas/primitives";
import { DataIcon } from "../data/data-icon";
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
  await requireDemoWorkspace(locale);
  const [messages, t, data, query] = await Promise.all([
    getMessages(),
    getTranslations("lab"),
    getTranslations("data"),
    searchParams,
  ]);
  const receipt = idSchema.safeParse(query.receipt);
  const rerun = idSchema.safeParse(query.rerun);
  const nav = [
    { path: "", name: "home", title: data("navigation.home") },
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
            lab: messages.lab,
            data: messages.data,
            dashboard: messages.dashboard,
            decision: messages.decision,
            decisions: messages.decisions,
            report: messages.report,
          }}
          timeZone="UTC"
        >
          {query.rerun !== undefined ? (
            <RerunScreen
              key={rerun.success ? rerun.data : "invalid"}
              id={rerun.success ? rerun.data : null}
              locale={locale}
            />
          ) : (
            <LabScreen
              locale={locale}
              receiptId={receipt.success ? receipt.data : null}
            />
          )}
        </NextIntlClientProvider>
      </div>
    </main>
  );
}
