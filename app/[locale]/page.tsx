import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireDemoWorkspace } from "@/modules/auth/next-server";
import { routing } from "../locales";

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

  return (
    <main className="site-width grid grid-cols-1 gap-6 py-10 ps-5 pe-5 sm:ps-8 sm:pe-8 md:grid-cols-6">
      <section className="ft-glass rounded-2xl border p-5 text-start md:col-span-4 md:p-7">
        <h1 className="text-[length:var(--ft-type-title)] font-semibold leading-snug">
          {t("heading")}
        </h1>
        <p className="mt-2 max-w-prose text-[length:var(--ft-type-body)] leading-relaxed">
          {t("description")}
        </p>
        <p className="mt-4 text-[length:var(--ft-type-caption)] text-soil">
          {t("digits", { sample: 123456 })}
        </p>
        <Link
          href={`/${locale}/data`}
          className="me-2 mt-4 inline-flex min-h-11 items-center rounded-lg border border-soil/40 bg-accent ps-4 pe-4 text-[length:var(--ft-type-body)] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil"
        >
          {t("openData")}
        </Link>
        <Link
          href={`/${locale}/dashboard`}
          className="me-2 mt-4 inline-flex min-h-11 items-center rounded-lg border border-soil/40 ps-4 pe-4 text-[length:var(--ft-type-body)] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil"
        >
          {t("openDashboard")}
        </Link>
        <Link
          href={`/${locale}/login`}
          className="mt-4 inline-flex min-h-11 items-center rounded-lg border border-soil/40 ps-4 pe-4 text-[length:var(--ft-type-body)] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil"
        >
          {auth("title")}
        </Link>
      </section>
    </main>
  );
}
