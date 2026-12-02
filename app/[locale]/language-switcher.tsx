"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { directionFor, type AppLocale } from "../locales";
import { changeLoginLocale } from "./login/actions";

export function LanguageSwitcher({
  locale,
  label,
}: {
  locale: AppLocale;
  label: string;
}) {
  const target = locale === "ar" ? "en" : "ar";
  const path = usePathname().slice(locale.length + 1);
  const params = useSearchParams();
  const query = params.toString();
  const href = `/${target}${path}${query ? `?${query}` : ""}`;
  const controlStyle =
    "inline-flex min-h-11 items-center rounded-lg border border-soil/50 bg-accent ps-4 pe-4 text-sm font-medium transition-colors hover:bg-accent/75 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil motion-reduce:transition-none";

  if (path === "/login" || path === "/login/") {
    const mode = params.get("mode") === "signup" ? "signup" : undefined;
    return (
      <form action={changeLoginLocale.bind(null, target, mode)}>
        <button
          type="submit"
          lang={target}
          dir={directionFor(target)}
          className={controlStyle}
        >
          {label}
        </button>
      </form>
    );
  }

  return (
    <Link
      href={href}
      hrefLang={target}
      lang={target}
      dir={directionFor(target)}
      className={controlStyle}
    >
      {label}
    </Link>
  );
}
