"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { AppLocale } from "../locales";
import { DataIcon } from "./data/data-icon";
import {
  pendingWorkspaceContent,
  watchWorkspaceArrival,
} from "./workspace-arrival";

const links = [
  { id: "dashboard", icon: "chart" },
  { id: "lab", icon: "lab" },
  { id: "decisions", icon: "bookmark" },
  { id: "data", icon: "layers" },
] as const;

type WorkspaceTab = (typeof links)[number]["id"];
type NavigationProps = {
  locale: AppLocale;
  label: string;
  labels: Record<WorkspaceTab, string>;
  accountLabel?: string;
};

export function revealCommittedPage(veil: HTMLElement) {
  const layer = veil.parentElement;
  if (!layer) return;

  const reveal = () => {
    if (
      !layer.querySelector("main") ||
      layer.querySelector(".ft-workspace-pending, .ft-skeleton")
    )
      return;
    // Only the decorative node changes. The route, links and focus are already
    // committed and remain usable even while the veil is fading.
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
  // also keep their existing treatments instead of adding a second veil.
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
      {showsDocks && (
        <>
          <WorkspaceNavigation {...props} current={current} />
          <WorkspaceNavigation {...props} current={current} vertical />
        </>
      )}
    </>
  );
}

export function WorkspaceNavigation({
  locale,
  current,
  label,
  labels,
  accountLabel,
  vertical = false,
}: NavigationProps & {
  current?: WorkspaceTab;
  vertical?: boolean;
}) {
  const currentIndex = links.findIndex(({ id }) => id === current);
  const style = {
    "--ft-dock-columns": links.length + Number(Boolean(accountLabel)),
    "--ft-dock-index": Math.max(currentIndex, 0),
  } as CSSProperties;

  return (
    <nav
      className={`ft-workspace-nav ft-glass${vertical ? " ft-workspace-nav--vertical" : ""}`}
      style={style}
      aria-label={
        vertical
          ? locale === "ar"
            ? "التنقل الجانبي"
            : "Side navigation"
          : label
      }
    >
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
        >
          <DataIcon name={icon} />
          <span>{labels[id]}</span>
        </Link>
      ))}
      {accountLabel && (
        <Link href={`/${locale}/login`} title={accountLabel}>
          <DataIcon name="person" />
          <span>{accountLabel}</span>
        </Link>
      )}
    </nav>
  );
}
