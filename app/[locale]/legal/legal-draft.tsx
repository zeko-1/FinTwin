import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { hasLocale } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/app/locales";

export type LegalPageProps = { params: Promise<{ locale: string }> };
type Document = "privacy" | "terms";

const link =
  "inline-flex min-h-11 items-center text-[length:var(--ft-type-body)] font-medium underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil";

async function legalLocale(params: LegalPageProps["params"]) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  return locale;
}

export async function legalMetadata(
  { params }: LegalPageProps,
  document: Document,
): Promise<Metadata> {
  const locale = await legalLocale(params);
  const t = await getTranslations({ locale, namespace: "legal" });
  return { title: t(`${document}.title`), description: t("intro") };
}

export async function LegalDraft({
  params,
  document,
}: LegalPageProps & { document: Document }) {
  const locale = await legalLocale(params);
  setRequestLocale(locale);
  const t = await getTranslations({ locale, namespace: "legal" });
  const other = document === "privacy" ? "terms" : "privacy";
  const sections: { id?: string; title: string; paragraphs: string[] }[] =
    document === "privacy"
      ? [
          {
            title: t("privacy.dataTitle"),
            paragraphs: [t("privacy.dataBody")],
          },
          {
            id: "voice-and-ai",
            title: t("privacy.aiTitle"),
            paragraphs: [t("privacy.speechBody"), t("privacy.aiBody")],
          },
          {
            title: t("privacy.controlsTitle"),
            paragraphs: [t("privacy.controlsBody")],
          },
          {
            title: t("privacy.retentionTitle"),
            paragraphs: [t("privacy.retentionBody"), t("privacy.backupBody")],
          },
        ]
      : [
          { title: t("terms.testTitle"), paragraphs: [t("terms.testBody")] },
          {
            title: t("terms.planningTitle"),
            paragraphs: [t("terms.planningBody")],
          },
        ];

  return (
    <main className="site-width ps-5 pe-5 py-8 sm:ps-8 sm:pe-8 sm:py-12">
      <article
        aria-labelledby="legal-title"
        className="ft-glass max-w-3xl space-y-4 rounded-2xl border p-5 text-[length:var(--ft-type-body)] leading-relaxed sm:p-7"
      >
        <header className="space-y-2">
          <p className="inline-block rounded-md border border-[#8f763d] bg-[#f5efc6] ps-2 pe-2 py-1 text-[length:var(--ft-type-caption)] font-semibold">
            {t("draft")}
          </p>
          <h1
            id="legal-title"
            className="text-[length:var(--ft-type-title)] font-semibold leading-snug"
          >
            {t(`${document}.title`)}
          </h1>
          <p className="leading-relaxed">{t("intro")}</p>
        </header>
        {sections.map(({ id, title, paragraphs }) => (
          <section
            id={id}
            key={title}
            className="ft-glass-inset space-y-2 rounded-xl border p-3 sm:p-4"
          >
            <h2 className="text-[length:var(--ft-type-section)] font-semibold leading-snug">
              {title}
            </h2>
            {paragraphs.map((paragraph) => (
              <p key={paragraph} className="leading-relaxed">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
        <nav aria-label={t("navigation")} className="flex flex-wrap gap-x-5">
          <Link className={link} href={`/${locale}/legal/${other}`}>
            {t(`${other}.title`)}
          </Link>
          <Link className={link} href={`/${locale}/login`}>
            {t("openAccount")}
          </Link>
        </nav>
      </article>
    </main>
  );
}
