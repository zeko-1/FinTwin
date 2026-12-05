import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { sessionCookieName } from "@/modules/auth/client";
import {
  demoCookieName,
  hasPublicDemoSession,
  hasServerSessionCookie,
} from "@/modules/auth/flow-policy";
import { WorkspaceFlow } from "./_components/workspace-navigation";
import { directionFor, routing } from "../locales";
import { AppearanceControls } from "./_components/appearance-controls";
import { DataIcon } from "./data/data-icon";
import { WorkspaceBackdrop } from "./_components/workspace-backdrop";
import { LanguageSwitcher } from "./_components/language-switcher";
import "../globals.css";
import "../workspace-material.css";

// Each document needs the nonce for its own CSP, so do not pre-render it.
export const dynamic = "force-dynamic";
export const dynamicParams = false;

type LocaleParams = Promise<{ locale: string }>;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({
  params,
}: {
  params: LocaleParams;
}): Promise<Metadata> {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const t = await getTranslations({ locale, namespace: "home" });
  const brand = t("brand");
  return {
    // Keep one tab title even on routes that provide a localized page title.
    title: { default: brand, template: brand },
    description: t("description"),
    icons: {
      icon: { url: "/fin-tab.png?v=2", type: "image/png", sizes: "64x64" },
    },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: LocaleParams;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  setRequestLocale(locale);
  const [t, appearance, data, onboarding, jar] = await Promise.all([
    getTranslations({ locale, namespace: "home" }),
    getTranslations({ locale, namespace: "appearance" }),
    getTranslations({ locale, namespace: "data" }),
    getTranslations({ locale, namespace: "onboarding" }),
    cookies(),
  ]);
  const theme =
    jar.get("ft-workspace-theme")?.value === "light" ? "light" : "dark";
  const hasAccount =
    !hasPublicDemoSession(jar.get(demoCookieName)?.value) &&
    hasServerSessionCookie(jar.getAll(), sessionCookieName);

  return (
    <html lang={locale} dir={directionFor(locale)} data-ft-theme={theme}>
      <body className="min-h-screen bg-shell text-ink">
        <WorkspaceBackdrop />
        <header className="ft-shell-header">
          <div className="site-width ft-shell-inner ft-shell-bar">
            <span className="ft-brand" dir="ltr">
              <span className="ft-brand-text ft-wordmark-lettering">
                {t("brand")}
              </span>
            </span>
            <div className="ft-shell-actions">
              <AppearanceControls
                initialDark={theme === "dark"}
                darkLabel={appearance("dark")}
                lightLabel={appearance("light")}
              />
              <LanguageSwitcher locale={locale} label={t("switchLabel")} />
              <Link
                className="ft-shell-control ft-glass ft-home-control"
                href={`/${locale}/welcome`}
                dir={directionFor(locale)}
              >
                <DataIcon name="home" />
                <span>{locale === "ar" ? "الرئيسية" : "Home"}</span>
              </Link>
            </div>
          </div>
        </header>
        <WorkspaceFlow
          locale={locale}
          accountLabel={hasAccount ? onboarding("openAccount") : undefined}
          label={data("navigation.title")}
          collapseSidebarLabel={data("navigation.collapseSidebar")}
          expandSidebarLabel={data("navigation.expandSidebar")}
          labels={{
            dashboard: data("navigation.dashboard"),
            lab: data("navigation.lab"),
            decisions: data("navigation.decisions"),
            data: data("title"),
          }}
        >
          {children}
        </WorkspaceFlow>
      </body>
    </html>
  );
}
