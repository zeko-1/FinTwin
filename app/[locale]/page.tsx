import Link from "next/link";
import Image from "next/image";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireDemoWorkspace } from "@/modules/auth/next-server";
import { routing } from "../locales";
import { WorkspaceNavigation } from "./workspace-navigation";

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  setRequestLocale(locale);
  await requireDemoWorkspace(locale);
  const t = await getTranslations("home");
  const auth = await getTranslations("auth");
  const data = await getTranslations("data");

  return (
    <main className="site-width ft-workspace">
      <WorkspaceNavigation
        locale={locale}
        current="home"
        label={data("navigation.title")}
        labels={{
          home: data("navigation.home"),
          dashboard: data("navigation.dashboard"),
          lab: data("navigation.lab"),
          decisions: data("navigation.decisions"),
          data: data("title"),
        }}
      />
      <div className="ft-stage ft-home-grid">
        <section className="ft-home-card ft-glass-inset">
          <h1>{t("heading")}</h1>
          <p>{t("description")}</p>
          <div className="ft-home-actions">
            <Link
              href={`/${locale}/data`}
              className="ft-shell-control ft-glass ft-home-main-action"
            >
              {t("openData")}
            </Link>
            <Link
              href={`/${locale}/dashboard`}
              className="ft-shell-control ft-glass"
            >
              {t("openDashboard")}
            </Link>
            <Link
              href={`/${locale}/login`}
              className="ft-shell-control ft-glass"
            >
              {auth("title")}
            </Link>
          </div>
        </section>
        <div className="ft-home-mark ft-glass-inset" aria-hidden="true">
          <Image
            src="/fintwin-mark.png"
            width={166}
            height={166}
            alt=""
            unoptimized
          />
        </div>
      </div>
    </main>
  );
}
