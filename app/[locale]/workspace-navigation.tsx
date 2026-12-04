"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import type { AppLocale } from "../locales";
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

export function WorkspaceFlow({
  children,
  ...props
}: NavigationProps & { children: ReactNode }) {
  const path = usePathname();
  const [, first, route, ...rest] = path.split("/");
  const current = links.find(({ id }) => route === id)?.id;
  const showsDocks =
    first === props.locale &&
    !rest.filter(Boolean).length &&
    (!route || Boolean(current));
  return (
    <>
      <div className="ft-route-layer">{children}</div>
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
