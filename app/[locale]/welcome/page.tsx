import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/app/locales";
import { isPublicDemoEnabled } from "@/modules/auth/flow-policy";
import { LandingHero } from "./landing-hero";
import "./landing.css";

type Props = { params: Promise<{ locale: string }> };

export default async function Welcome({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const [jar, t] = await Promise.all([cookies(), getTranslations("welcome")]);
  return (
    <LandingHero
      locale={locale}
      initialLight={jar.get("ft-workspace-theme")?.value === "light"}
      publicDemo={isPublicDemoEnabled()}
      startLabel={t("start")}
    />
  );
}
