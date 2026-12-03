"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import type { AppLocale } from "../locales";
import { revealDemoWhenReady } from "./demo-transition";
import { DataIcon } from "./data/data-icon";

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

function fadeAllowed() {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function WorkspaceFlow({
  children,
  ...props
}: NavigationProps & { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [, first, route, ...rest] = path.split("/");
  const current = links.find(({ id }) => route === id)?.id;
  const showsDocks =
    first === props.locale &&
    !rest.filter(Boolean).length &&
    (!route || Boolean(current));
  const view = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [pending, setPending] = useState<WorkspaceTab>();
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) {
    setLastPath(path);
    setPending(undefined);
  }

  useLayoutEffect(() => {
    const layer = view.current;
    window.clearTimeout(timer.current);
    if (
      layer &&
      current === "dashboard" &&
      document.documentElement.dataset.ftDemoTransition === "covering"
    ) {
      delete layer.dataset.routeMotion;
      return revealDemoWhenReady(layer);
    }
    // The incoming cards can mount after a loading boundary. Only clear the
    // outgoing shade here so a fresh stage cannot replay the same fade.
    if (layer) delete layer.dataset.routeMotion;
    return () => window.clearTimeout(timer.current);
  }, [current, path]);

  const navigate = (id: WorkspaceTab, href: string) => {
    const layer = view.current;
    window.clearTimeout(timer.current);

    if (id === current) {
      setPending(undefined);
      if (layer) delete layer.dataset.routeMotion;
      return;
    }

    if (!layer || !fadeAllowed()) {
      router.push(href);
      return;
    }

    setPending(id);
    layer.dataset.routeMotion = "leaving";
    timer.current = window.setTimeout(() => {
      router.push(href);
      timer.current = window.setTimeout(() => {
        delete layer.dataset.routeMotion;
        setPending(undefined);
      }, 3800);
    }, 235);
  };

  const active = pending ?? current;
  return (
    <>
      <div className="ft-route-layer" ref={view}>
        {children}
      </div>
      {showsDocks && (
        <>
          <WorkspaceNavigation
            {...props}
            current={current}
            active={active}
            onNavigate={navigate}
          />
          <WorkspaceNavigation
            {...props}
            current={current}
            active={active}
            onNavigate={navigate}
            vertical
          />
        </>
      )}
    </>
  );
}

export function WorkspaceNavigation({
  locale,
  current,
  active = current,
  label,
  labels,
  accountLabel,
  onNavigate,
  vertical = false,
}: NavigationProps & {
  current?: WorkspaceTab;
  active?: WorkspaceTab;
  onNavigate?: (id: WorkspaceTab, href: string) => void;
  vertical?: boolean;
}) {
  const i = links.findIndex(({ id }) => id === active);
  const style = {
    "--ft-dock-columns": links.length + Number(Boolean(accountLabel)),
    "--ft-dock-index": Math.max(i, 0),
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
      <span className="ft-nav-pill" aria-hidden="true" data-active={i >= 0} />
      {links.map(({ id, icon }) => {
        const href = `/${locale}/${id}`;
        return (
          <Link
            key={id}
            href={href}
            title={labels[id]}
            aria-current={current === id ? "page" : undefined}
            data-active={active === id ? "true" : undefined}
            onNavigate={
              onNavigate
                ? (event) => {
                    event.preventDefault();
                    onNavigate(id, href);
                  }
                : undefined
            }
          >
            <DataIcon name={icon} />
            <span>{labels[id]}</span>
          </Link>
        );
      })}
      {accountLabel && (
        <Link href={`/${locale}/login`} title={accountLabel}>
          <DataIcon name="person" />
          <span>{accountLabel}</span>
        </Link>
      )}
    </nav>
  );
}
