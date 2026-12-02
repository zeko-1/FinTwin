import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "../locales";

export default async function Home({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  setRequestLocale(locale);
  const t = await getTranslations("home");

  return (
    <main className="site-width grid grid-cols-1 gap-6 py-10 ps-5 pe-5 sm:ps-8 sm:pe-8 md:grid-cols-6">
      <section className="rounded-2xl border border-soil/30 bg-surface p-6 text-start md:col-span-4 md:p-8">
        <h1 className="text-2xl font-medium leading-relaxed sm:text-3xl">
          {t("heading")}
        </h1>
        <p className="mt-2 max-w-prose leading-loose">{t("description")}</p>
        <p className="mt-5 text-sm text-soil">
          {t("digits", { sample: 123456 })}
        </p>
      </section>
    </main>
  );
}
