"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import type { AppLocale } from "../../locales";
import { DataIcon } from "../data/data-icon";
import { DashboardDocks } from "../dashboard/dashboard-docks";
import {
  rememberWorkspaceRoute,
  type WorkspaceTab,
} from "../_lib/route-memory";
import {
  pendingWorkspaceContent,
  watchWorkspaceArrival,
} from "../workspace-arrival";

const links = [
  { id: "dashboard", icon: "chart" },
  { id: "lab", icon: "lab" },
  { id: "decisions", icon: "bookmark" },
  { id: "data", icon: "layers" },
] as const satisfies readonly { id: WorkspaceTab; icon: string }[];
const sidebarStorageKey = "ft-workspace-sidebar-expanded";

type NavigationProps = {
  locale: AppLocale;
  label: string;
  labels: Record<WorkspaceTab, string>;
  accountLabel?: string;
  collapseSidebarLabel: string;
  expandSidebarLabel: string;
};

export function revealCommittedPage(veil: HTMLElement) {
  const layer = veil.parentElement;
  if (!layer) return;

  const reveal = () => {
    if (
      !layer.querySelector("main") ||
      layer.querySelector(pendingWorkspaceContent)
    )
      return;
    // The decorative veil never blocks links, scrolling or focus.
    veil.dataset.reveal = "true";
    observer.disconnect();
  };
  const observer = new MutationObserver(reveal);
  observer.observe(layer, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });
  reveal();
  return () => observer.disconnect();
}

export function WorkspaceFlow({
  children,
  ...props
}: NavigationProps & { children: ReactNode }) {
  const path = usePathname();
  const [, first, route, ...rest] = path.split("/");
  const previousPath = useRef(path);
  const veil = useRef<HTMLSpanElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  const current = links.find(({ id }) => route === id)?.id;
  const showsDocks =
    first === props.locale &&
    !rest.filter(Boolean).length &&
    (!route || Boolean(current));
  const workspaceSurface = showsDocks ? current : undefined;
  // Workspace cards reveal their own content. Welcome, sign-in and print
  // keep their existing treatments instead of adding a second veil.
  const sharedReveal =
    !workspaceSurface &&
    route !== "welcome" &&
    route !== "login" &&
    !(route === "decisions" && rest[0] === "print");

  useLayoutEffect(() => {
    const changed = previousPath.current !== path;
    previousPath.current = path;
    if (
      workspaceSurface &&
      layer.current &&
      (changed || layer.current.querySelector(pendingWorkspaceContent))
    )
      return watchWorkspaceArrival(layer.current, workspaceSurface);

    // Do not dim already-visible markup on initial hydration or replay on a
    // same-path filter, form result, theme toggle or router refresh.
    if (
      changed &&
      veil.current &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return revealCommittedPage(veil.current);
  }, [path, workspaceSurface]);

  return (
    <>
      <div className="ft-route-layer" ref={layer}>
        {children}
        {sharedReveal && (
          <span
            key={path}
            ref={veil}
            className="ft-route-veil"
            aria-hidden="true"
            onAnimationEnd={(event) => {
              if (event.animationName === "ft-route-arrival")
                delete event.currentTarget.dataset.reveal;
            }}
          />
        )}
      </div>
      {showsDocks &&
        (current === "dashboard" ? (
          <DashboardDocks {...props} links={links} />
        ) : (
          <WorkspaceNavigation {...props} current={current} />
        ))}
    </>
  );
}

export function WorkspaceNavigation({
  locale,
  current,
  label,
  labels,
  accountLabel,
  collapseSidebarLabel,
  expandSidebarLabel,
}: NavigationProps & {
  current?: WorkspaceTab;
}) {
  const currentIndex = links.findIndex(({ id }) => id === current);
  const [expanded, setExpanded] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let initial = false;
    try {
      initial = window.matchMedia("(min-width: 80rem)").matches;
    } catch {
      // Keep the collapsed default when media queries are unavailable.
    }
    try {
      const saved = window.localStorage.getItem(sidebarStorageKey);
      if (saved === "expanded") initial = true;
      if (saved === "collapsed") initial = false;
    } catch {
      // Keep the responsive default when browser storage is unavailable.
    }
    setExpanded(initial);
  }, []);

  const rememberExpanded = (value: boolean) => {
    setExpanded(value);
    try {
      window.localStorage.setItem(
        sidebarStorageKey,
        value ? "expanded" : "collapsed",
      );
    } catch {
      // The sidebar remains usable when browser storage is unavailable.
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const desktop = window.matchMedia("(min-width: 48rem)").matches;
    if (event.key === "Escape" && expanded && desktop) {
      event.preventDefault();
      rememberExpanded(false);
      toggleRef.current?.focus();
    }
  };
  const style = {
    "--ft-nav-columns": links.length + Number(Boolean(accountLabel)),
    "--ft-nav-pill-inline-shift": `${Math.max(currentIndex, 0) * (locale === "ar" ? -100 : 100)}%`,
    "--ft-nav-pill-block-shift": `${Math.max(currentIndex, 0) * 3.1}rem`,
  } as CSSProperties;

  return (
    <nav
      className="ft-workspace-nav ft-glass"
      style={style}
      aria-label={label}
      data-expanded={expanded}
      onKeyDown={handleKeyDown}
    >
      <button
        ref={toggleRef}
        className="ft-nav-toggle"
        type="button"
        aria-expanded={expanded}
        aria-controls="ft-workspace-links"
        aria-label={expanded ? collapseSidebarLabel : expandSidebarLabel}
        data-expanded={expanded}
        title={expanded ? collapseSidebarLabel : expandSidebarLabel}
        onClick={() => rememberExpanded(!expanded)}
      >
        <svg viewBox="0 0 20 20" fill="none" aria-hidden="true">
          <path
            d="m7 4 6 6-6 6"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      <div className="ft-nav-items" id="ft-workspace-links">
        <span
          className="ft-nav-pill"
          aria-hidden="true"
          data-active={currentIndex >= 0}
        />
        {links.map(({ id, icon }) => (
          <Link
            key={id}
            href={`/${locale}/${id}`}
            title={labels[id]}
            aria-current={current === id ? "page" : undefined}
            data-active={current === id ? "true" : undefined}
            onClick={() => rememberWorkspaceRoute(locale, id)}
          >
            <DataIcon name={icon} />
            <span>{labels[id]}</span>
          </Link>
        ))}
      </div>
      {accountLabel && (
        <Link
          className="ft-nav-account"
          href={`/${locale}/login`}
          title={accountLabel}
        >
          <DataIcon name="person" />
          <span>{accountLabel}</span>
        </Link>
      )}
    </nav>
  );
}
