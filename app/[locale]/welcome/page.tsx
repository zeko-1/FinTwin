import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { setRequestLocale } from "next-intl/server";
import { routing } from "@/app/locales";
import { LandingHero } from "./landing-hero";
import "./landing.css";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return {
    title: locale === "ar" ? "FinTwin — مختبر السيولة" : "FinTwin — Cash Lab",
  };
}

export default async function Welcome({ params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  const jar = await cookies();
  return (
    <LandingHero
      locale={locale}
      initialLight={jar.get("ft-workspace-theme")?.value === "light"}
    />
  );
}
