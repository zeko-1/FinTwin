import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { directionFor, routing } from "../locales";
import { AppearanceControls } from "./appearance-controls";
import { LanguageSwitcher } from "./language-switcher";
import "../globals.css";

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
  return { title: t("brand"), description: t("description") };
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
  const t = await getTranslations("home");
  const appearance = await getTranslations("appearance");

  return (
    <html lang={locale} dir={directionFor(locale)}>
      <body className="min-h-screen bg-shell text-ink">
        <div className="ft-backdrop" aria-hidden="true" />
        <header className="ft-shell-header">
          <div className="site-width ft-shell-inner">
            <span className="ft-brand" dir="ltr">
              <span className="ft-brand-mark">
                <Image
                  src="/fintwin-mark.png"
                  alt=""
                  width={21}
                  height={21}
                  unoptimized
                />
              </span>
              {t("brand")}
            </span>
            <div className="ft-shell-actions">
              <AppearanceControls
                frostLabel={appearance("frost")}
                darkLabel={appearance("dark")}
                lightLabel={appearance("light")}
              />
              <LanguageSwitcher locale={locale} label={t("switchLabel")} />
            </div>
          </div>
        </header>
        {children}
        <footer className="site-width ft-photo-credit">
          <a
            className="ft-glass"
            href="https://unsplash.com/photos/dOG0z4-gqp0"
            target="_blank"
            rel="noopener noreferrer"
          >
            {appearance("photoCredit")}
          </a>
        </footer>
      </body>
    </html>
  );
}
