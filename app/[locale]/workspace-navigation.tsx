"use client";

import Link from "next/link";
import { useLayoutEffect, useRef } from "react";
import type { AppLocale } from "../locales";
import { DataIcon } from "./data/data-icon";

const links = [
  { id: "dashboard", icon: "chart" },
  { id: "lab", icon: "lab" },
  { id: "decisions", icon: "bookmark" },
  { id: "data", icon: "layers" },
  { id: "home", icon: "home" },
] as const;
type WorkspaceTab = (typeof links)[number]["id"];
type PillBounds = { start: number; width: number };
type Seen = { current: WorkspaceTab; bounds: PillBounds };

// Route components remount the nav. Remember its last geometry only in this tab.
const previousTabs: Partial<Record<AppLocale, Seen>> = {};

export function WorkspaceNavigation({
  locale,
  current,
  label,
  labels,
  signedIn = false,
}: {
  locale: AppLocale;
  current: WorkspaceTab;
  label: string;
  labels: Record<WorkspaceTab, string>;
  signedIn?: boolean;
}) {
  const root = useRef<HTMLElement | null>(null);
  const pill = useRef<HTMLSpanElement | null>(null);

  useLayoutEffect(() => {
    const nav = root.current;
    const indicator = pill.current;
    const selected = nav?.querySelector<HTMLAnchorElement>(
      '[aria-current="page"]',
    );
    if (!nav || !indicator || !selected) return;

    const rtl = locale === "ar";
    let active: Animation | undefined;
    let last: PillBounds | undefined;
    const frame = ({ start, width }: PillBounds, scale = 1) => ({
      transform: `translateX(${rtl ? -start : start}px) scaleY(${scale})`,
      width: `${width}px`,
    });
    function place(animate: boolean) {
      if (!nav || !indicator || !selected) return;
      const host = nav.getBoundingClientRect();
      const tab = selected.getBoundingClientRect();
      const edge = nav.clientLeft;
      const next: PillBounds = {
        start: (rtl ? host.right - tab.right : tab.left - host.left) - edge,
        width: tab.width,
      };
      if (
        !next.width ||
        (last &&
          Math.abs(last.width - next.width) < 0.5 &&
          Math.abs(last.start - next.start) < 0.5)
      )
        return;
      last = next;
      const prior = previousTabs[locale];
      previousTabs[locale] = { current, bounds: next };
      active?.cancel();
      Object.assign(indicator.style, frame(next));
      nav.dataset.pillReady = "true";
      if (
        !animate ||
        !prior ||
        prior.current === current ||
        !indicator.animate ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      )
        return;

      const start = Math.min(prior.bounds.start, next.start);
      const end = Math.max(
        prior.bounds.start + prior.bounds.width,
        next.start + next.width,
      );
      active = indicator.animate(
        [
          { ...frame(prior.bounds), offset: 0 },
          { ...frame({ start, width: end - start }, 0.86), offset: 0.31 },
          { ...frame(next, 1.06), offset: 0.78 },
          { ...frame(next), offset: 1 },
        ],
        { duration: 540, easing: "cubic-bezier(.2,.75,.25,1)" },
      );
    }

    place(true);
    const observer =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(() => place(false));
    observer?.observe(nav);
    observer?.observe(selected);
    return () => {
      active?.cancel();
      observer?.disconnect();
    };
  }, [current, locale]);

  return (
    <nav className="ft-workspace-nav ft-glass" ref={root} aria-label={label}>
      <span className="ft-nav-pill" ref={pill} aria-hidden="true" />
      {links.map(({ id, icon }) => (
        <Link
          key={id}
          href={`/${locale}${id === "home" ? (signedIn ? "/login" : "") : `/${id}`}`}
          title={labels[id]}
          aria-current={current === id ? "page" : undefined}
        >
          <DataIcon name={icon} />
          <span>{labels[id]}</span>
        </Link>
      ))}
    </nav>
  );
}
