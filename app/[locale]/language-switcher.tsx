"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { directionFor, type AppLocale } from "../locales";
import { invitationTokenFromFragment } from "./settings/invite/contract";
import { changeLoginLocale } from "./login/actions";

function subscribeToFragment(notify: () => void) {
  window.addEventListener("hashchange", notify);
  return () => window.removeEventListener("hashchange", notify);
}

function currentInviteToken() {
  return invitationTokenFromFragment(window.location.hash);
}

function serverInviteToken() {
  return null;
}

function InviteLanguageLink({
  target,
  label,
  className,
}: {
  target: AppLocale;
  label: string;
  className: string;
}) {
  const token = useSyncExternalStore(
    subscribeToFragment,
    currentInviteToken,
    serverInviteToken,
  );
  return (
    <a
      href={`/${target}/settings/invite${token ? `#${token}` : ""}`}
      hrefLang={target}
      lang={target}
      dir={directionFor(target)}
      className={className}
    >
      {label}
    </a>
  );
}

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
    "inline-flex min-h-11 items-center rounded-lg border border-soil/40 bg-accent/75 ps-4 pe-4 text-[length:var(--ft-type-caption)] font-semibold transition-colors hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil motion-reduce:transition-none";

  if (path === "/settings/invite" || path === "/settings/invite/")
    return (
      <InviteLanguageLink
        target={target}
        label={label}
        className={controlStyle}
      />
    );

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
