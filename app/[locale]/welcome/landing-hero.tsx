"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import type { AppLocale } from "@/app/locales";

const copy = {
  ar: {
    language: "English",
    login: "تسجيل الدخول",
    eyebrow: "مختبر السيولة للمنشآت السعودية",
    headline: "اختبر القرار",
    shine: "قبل أن تصرف",
    demo: "جرّب الديمو",
    light: "فعّل المظهر الفاتح",
    dark: "فعّل المظهر الداكن",
  },
  en: {
    language: "العربية",
    login: "Sign in",
    eyebrow: "Cash planning for Saudi businesses",
    headline: "Test the decision",
    shine: "Before you spend",
    demo: "Try the demo",
    light: "Switch to light mode",
    dark: "Switch to dark mode",
  },
} satisfies Record<AppLocale, Record<string, string>>;

function HeroFilm({ onSettled }: { onSettled: () => void }) {
  const player = useRef<HTMLVideoElement>(null);
  const [frame, setFrame] = useState<"waiting" | "moving" | "still">("waiting");

  useEffect(() => {
    const video = player.current;
    if (!video) return;
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let token: number | undefined;
    let fallback: number | undefined;

    function showStill() {
      window.clearTimeout(fallback);
      setFrame("still");
    }

    function playing() {
      if (preference.matches || token !== undefined || !video) return;
      if (typeof video.requestVideoFrameCallback === "function") {
        token = video.requestVideoFrameCallback(() => {
          token = undefined;
          window.clearTimeout(fallback);
          if (!preference.matches) setFrame("moving");
        });
      } else {
        window.clearTimeout(fallback);
        setFrame("moving");
      }
    }

    function sync() {
      if (!video) return;
      if (preference.matches) {
        video.pause();
        if (token !== undefined) video.cancelVideoFrameCallback(token);
        token = undefined;
        showStill();
        return;
      }
      if (!video.hasAttribute("src")) video.src = "/fin-palette-loop.mp4";
      window.clearTimeout(fallback);
      fallback = window.setTimeout(showStill, 6000);
      void video.play().catch(showStill);
    }

    video.addEventListener("playing", playing);
    video.addEventListener("error", showStill);
    preference.addEventListener("change", sync);
    sync();
    return () => {
      video.removeEventListener("playing", playing);
      video.removeEventListener("error", showStill);
      preference.removeEventListener("change", sync);
      if (token !== undefined) video.cancelVideoFrameCallback(token);
      window.clearTimeout(fallback);
      video.pause();
    };
  }, []);

  return (
    <div
      className="hero-visual absolute inset-0 overflow-hidden"
      aria-hidden="true"
      data-ready={frame !== "waiting"}
      data-poster={frame === "still"}
      onTransitionEnd={(event) => {
        if (
          event.target === event.currentTarget &&
          event.propertyName === "opacity" &&
          frame !== "waiting"
        )
          onSettled();
      }}
    >
      <Image
        className="hero-poster object-cover"
        src="/fin-palette-poster.jpg"
        alt=""
        fill
        sizes="100vw"
        unoptimized
      />
      <video
        ref={player}
        className="hero-video absolute inset-0 size-full object-cover"
        data-ready={frame === "moving"}
        loop
        muted
        playsInline
        preload="none"
      />
      <div className="video-scrim absolute inset-0" />
    </div>
  );
}

export function LandingHero({
  locale,
  initialLight,
}: {
  locale: AppLocale;
  initialLight: boolean;
}) {
  const [light, setLight] = useState(initialLight);
  const [ambient, setAmbient] = useState(false);
  const nextLocale = locale === "ar" ? "en" : "ar";
  const label = copy[locale];
  const login = `/${locale}/login`;
  const toggle = () => {
    const value = light ? "dark" : "light";
    document.documentElement.dataset.ftTheme = value;
    document.cookie = `ft-workspace-theme=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
    setLight(!light);
  };

  return (
    <main
      className="ft-landing hero relative isolate overflow-hidden"
      data-ambient={ambient}
    >
      <HeroFilm onSettled={() => setAmbient(true)} />
      <div className="hero-container relative z-10 mx-auto flex w-full max-w-7xl flex-col px-5 sm:px-8 lg:px-10">
        <header
          className="site-header flex items-center justify-between gap-4"
          dir="ltr"
        >
          <a className="brand" href={`/${locale}/welcome`} dir="ltr">
            <span className="brand-text">FinTwin</span>
          </a>
          <div className="site-header-actions">
            <button
              className="hero-theme"
              type="button"
              aria-label={light ? label.dark : label.light}
              onClick={toggle}
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.65"
                strokeLinecap="round"
                aria-hidden="true"
              >
                {light ? (
                  <path d="M20.7 14.3A8.5 8.5 0 0 1 9.7 3.3a8.5 8.5 0 1 0 11 11z" />
                ) : (
                  <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M19 5l-1.4 1.4M6.4 17.6 5 19M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" />
                )}
              </svg>
            </button>
            <a
              className="language-link"
              href={`/${nextLocale}/welcome`}
              lang={nextLocale}
              hrefLang={nextLocale}
            >
              {label.language}
            </a>
          </div>
        </header>
        <section className="hero-center grid flex-1 place-content-center text-center">
          <p className="hero-kicker text-xs font-medium sm:text-sm">
            {label.eyebrow}
          </p>
          <h1 className="hero-title font-medium">
            <span className="hero-line">{label.headline}</span>
            <span className="hero-line hero-line-second">
              <span className="shiny-text shiny-text-still">{label.shine}</span>
            </span>
          </h1>
          <div className="hero-actions flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
            <a
              className="hero-cta group inline-flex items-center justify-center gap-2.5 rounded-full px-6 py-3 text-sm font-semibold md:px-8 md:py-4"
              href={`${login}#auth-demo-title`}
            >
              {label.demo}
              <svg
                width="17"
                height="17"
                className="landing-arrow"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3 10h13m-5-5 5 5-5 5" />
              </svg>
            </a>
            <a className="login-link text-sm font-medium" href={login}>
              {label.login}
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}
