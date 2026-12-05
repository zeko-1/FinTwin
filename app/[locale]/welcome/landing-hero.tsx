"use client";

import Image from "next/image";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import type { AppLocale } from "@/app/locales";
import { HowItWorks } from "./how-it-works";
import { InsideFinTwin } from "./inside-fintwin";
import { AboutFinTwin } from "./about-fintwin";
import { WhyFinTwin } from "./why-fintwin";
import {
  landingScenes,
  order,
  useLandingScenes,
  type Scene,
} from "./landing-scenes";

const copy = {
  ar: {
    language: "English",
    login: "تسجيل الدخول",
    eyebrow: "مختبر السيولة للمنشآت السعودية",
    headline: "اختبر القرار",
    shine: "قبل أن تصرف",
    demo: "جرّب الديمو",
    home: "الرئيسية",
    how: "كيف يعمل؟",
    inside: "داخل FinTwin",
    about: "من نحن؟",
    why: "لماذا نحن؟",
    scenes: "أقسام FinTwin",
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
    home: "Home",
    how: "How it works",
    inside: "Inside FinTwin",
    about: "About",
    why: "Why us",
    scenes: "FinTwin sections",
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
      video.defaultMuted = true;
      video.muted = true;
      if (!video.hasAttribute("src")) video.src = "/fin-palette-loop.mp4";
      window.clearTimeout(fallback);
      fallback = window.setTimeout(showStill, 6000);
      void video.play().catch(showStill);
    }

    function resume() {
      if (video?.paused && !preference.matches && !document.hidden) sync();
    }

    video.addEventListener("playing", playing);
    video.addEventListener("error", showStill);
    preference.addEventListener("change", sync);
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pointerdown", resume, { capture: true });
    window.addEventListener("keydown", resume, { capture: true });
    sync();
    return () => {
      video.removeEventListener("playing", playing);
      video.removeEventListener("error", showStill);
      preference.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pointerdown", resume, true);
      window.removeEventListener("keydown", resume, true);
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
        loading="eager"
        unoptimized
      />
      <video
        ref={player}
        className="hero-video absolute inset-0 size-full object-cover"
        data-ready={frame === "moving"}
        autoPlay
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
  const { scene, stage, showScene } = useLandingScenes();
  const [activeScene, setActiveScene] = useState(scene);
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const navRef = useRef<HTMLElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const label = copy[locale];
  const login = `/${locale}/login`;
  const welcome = `/${locale}/welcome`;
  const selectScene = (event: MouseEvent<HTMLAnchorElement>, next: Scene) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    showScene(next);
    setActiveScene(next);
    setMenuOpen(false);
    if (menuOpen) requestAnimationFrame(() => menuButtonRef.current?.focus());
  };
  const toggle = () => {
    const value = light ? "dark" : "light";
    document.documentElement.dataset.ftTheme = value;
    document.cookie = `ft-workspace-theme=${value}; Path=/; Max-Age=31536000; SameSite=Lax`;
    setLight(!light);
  };

  useEffect(() => setActiveScene(scene), [scene]);

  useEffect(() => {
    const panels = order
      .map((item) => document.getElementById(landingScenes[item].id))
      .filter((panel): panel is HTMLElement => panel !== null);
    const observer = new IntersectionObserver(
      (entries) => {
        const currentScene = order.find(
          (item) => item === stage.current?.dataset.scene,
        );
        const currentPanelId = currentScene
          ? landingScenes[currentScene].id
          : null;
        const visible = entries
          .filter(
            (entry) =>
              entry.isIntersecting &&
              getComputedStyle(entry.target).visibility === "visible" &&
              entry.target.id === currentPanelId,
          )
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        const sceneName = order.find(
          (item) => landingScenes[item].id === visible?.target.id,
        );
        if (sceneName) setActiveScene(sceneName);
      },
      { threshold: [0.5, 0.75] },
    );
    panels.forEach((panel) => observer.observe(panel));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const activePanel = document.getElementById(landingScenes[scene].id);
    if (!activePanel) return;
    const update = () => setScrolled(activePanel.scrollTop > 24);
    update();
    activePanel.addEventListener("scroll", update, { passive: true });
    return () => activePanel.removeEventListener("scroll", update);
  }, [scene]);

  useEffect(() => {
    if (!menuOpen) return;
    const firstLink = navRef.current?.querySelector<HTMLAnchorElement>("a");
    firstLink?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMenuOpen(false);
        menuButtonRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const trapMenuFocus = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (!menuOpen || event.key !== "Tab") return;
    const first = navRef.current?.querySelector<HTMLAnchorElement>("a[href]");
    const last = menuButtonRef.current;
    if (!first || !last) return;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <main
      ref={stage}
      className="ft-landing hero relative isolate overflow-hidden"
      data-ambient={ambient}
      data-scene={scene}
    >
      <HeroFilm onSettled={() => setAmbient(true)} />
      <div className="hero-container relative z-10 mx-auto flex w-full max-w-7xl flex-col px-5 sm:px-8 lg:px-10">
        <header
          className="landing-nav"
          data-scrolled={scrolled}
          data-menu-open={menuOpen}
          onKeyDown={trapMenuFocus}
        >
          <Link
            className="brand"
            href={welcome}
            onClick={(event) => selectScene(event, "home")}
            dir="ltr"
          >
            <span className="brand-text ft-wordmark-lettering">FinTwin</span>
          </Link>
          <nav
            ref={navRef}
            className="landing-scene-nav"
            aria-label={label.scenes}
            id="landing-scene-links"
          >
            {order.map((item) => (
              <a
                key={item}
                href={`${welcome}${landingScenes[item].hash}`}
                aria-current={activeScene === item ? "true" : undefined}
                onClick={(event) => selectScene(event, item)}
                className="landing-scene-link"
              >
                {label[item]}
              </a>
            ))}
          </nav>
          <div className="landing-nav-end" lang={locale}>
            <button
              className="landing-nav-tile landing-theme-toggle"
              type="button"
              aria-label={light ? label.dark : label.light}
              data-theme={light ? "light" : "dark"}
              onClick={toggle}
            >
              <svg
                className="landing-theme-icon landing-theme-icon--moon"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M20.7 14.3A8.5 8.5 0 0 1 9.7 3.3a8.5 8.5 0 1 0 11 11z" />
              </svg>
              <svg
                className="landing-theme-icon landing-theme-icon--sun"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M19 5l-1.4 1.4M6.4 17.6 5 19M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z" />
              </svg>
            </button>
            <div className="landing-language-switch" lang={locale}>
              <Link
                className="landing-language-option"
                href={`/en/welcome${landingScenes[scene].hash}`}
                lang="en"
                hrefLang="en"
                aria-label="English"
                aria-current={locale === "en" ? "true" : undefined}
              >
                EN
              </Link>
              <Link
                className="landing-language-option"
                href={`/ar/welcome${landingScenes[scene].hash}`}
                lang="ar"
                hrefLang="ar"
                aria-label="العربية"
                aria-current={locale === "ar" ? "true" : undefined}
              >
                AR
              </Link>
            </div>
            <Link className="landing-nav-tile landing-signin" href={login}>
              {label.login}
            </Link>
            <button
              ref={menuButtonRef}
              className="landing-nav-tile landing-menu-toggle"
              type="button"
              aria-expanded={menuOpen}
              aria-controls="landing-scene-links"
              aria-label={label.scenes}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                aria-hidden="true"
              >
                {menuOpen ? (
                  <path d="m6 6 12 12M18 6 6 18" />
                ) : (
                  <path d="M4 7h16M4 12h16M4 17h16" />
                )}
              </svg>
            </button>
          </div>
        </header>
        <div className="landing-scenes">
          <section
            className="landing-panel landing-panel--home"
            aria-labelledby="landing-home-title"
            id="landing-home"
            inert={scene !== "home"}
          >
            <div className="hero-center grid place-content-center text-center">
              <p className="hero-kicker text-xs font-medium sm:text-sm">
                {label.eyebrow}
              </p>
              <h1
                id="landing-home-title"
                tabIndex={-1}
                className="hero-title font-medium"
              >
                <span className="hero-line">{label.headline}</span>
                <span className="hero-line hero-line-second">
                  <span className="shiny-text shiny-text-still">
                    {label.shine}
                  </span>
                </span>
              </h1>
              <div className="hero-actions flex flex-wrap items-center justify-center gap-x-5 gap-y-2">
                <Link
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
                </Link>
              </div>
            </div>
          </section>
          <section
            className="landing-panel landing-panel--how"
            id="how-it-works"
            aria-labelledby="landing-how-title"
            inert={scene !== "how"}
          >
            <HowItWorks locale={locale} label={label.how} />
          </section>
          <section
            className="landing-panel landing-panel--inside"
            id={landingScenes.inside.id}
            aria-labelledby={landingScenes.inside.title}
            inert={scene !== "inside"}
          >
            <InsideFinTwin locale={locale} active={scene === "inside"} />
          </section>
          <section
            className="landing-panel landing-panel--about"
            id={landingScenes.about.id}
            aria-labelledby={landingScenes.about.title}
            inert={scene !== "about"}
          >
            <AboutFinTwin locale={locale} label={label.about} />
          </section>
          <section
            className="landing-panel landing-panel--why"
            id={landingScenes.why.id}
            aria-labelledby={landingScenes.why.title}
            inert={scene !== "why"}
          >
            <WhyFinTwin locale={locale} />
          </section>
        </div>
        <span className="sr-only" role="status">
          {label[scene]}
        </span>
      </div>
    </main>
  );
}
