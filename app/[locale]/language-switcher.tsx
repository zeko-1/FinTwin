"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { directionFor, type AppLocale } from "../locales";

export function LanguageSwitcher({
  locale,
  label,
}: {
  locale: AppLocale;
  label: string;
}) {
  const target = locale === "ar" ? "en" : "ar";
  const path = usePathname().slice(locale.length + 1);
  const query = useSearchParams().toString();
  const href = `/${target}${path}${query ? `?${query}` : ""}`;

  return (
    <Link
      href={href}
      hrefLang={target}
      lang={target}
      dir={directionFor(target)}
      className="inline-flex min-h-11 items-center rounded-lg border border-soil/50 bg-accent ps-4 pe-4 text-sm font-medium transition-colors hover:bg-accent/75 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil motion-reduce:transition-none"
    >
      {label}
    </Link>
  );
}
