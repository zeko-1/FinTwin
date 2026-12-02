import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import type { ReactNode } from "react";
import { directionFor, routing } from "../locales";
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

  return (
    <html lang={locale} dir={directionFor(locale)}>
      <body className="min-h-screen bg-shell text-ink">
        <header className="ft-glass ft-shell-header">
          <div className="site-width flex items-center justify-between gap-4 py-2 ps-5 pe-5 sm:ps-8 sm:pe-8">
            <span
              className="inline-flex items-center gap-2 text-[length:var(--ft-type-section)] font-semibold tracking-wide"
              dir="ltr"
            >
              <Image
                src="/fintwin-mark.png"
                alt=""
                width={32}
                height={32}
                unoptimized
                className="size-8 shrink-0 object-contain"
              />
              {t("brand")}
            </span>
            <LanguageSwitcher locale={locale} label={t("switchLabel")} />
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
