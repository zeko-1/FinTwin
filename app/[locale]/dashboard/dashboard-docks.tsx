import Link from "next/link";
import type { ComponentProps, CSSProperties } from "react";
import type { AppLocale } from "@/app/locales";
import {
  rememberWorkspaceRoute,
  type WorkspaceTab,
} from "../_lib/route-memory";
import { DataIcon } from "../data/data-icon";
import "./dashboard-docks.css";

type Props = {
  locale: AppLocale;
  label: string;
  labels: Record<WorkspaceTab, string>;
  accountLabel?: string;
  links: readonly {
    id: WorkspaceTab;
    icon: ComponentProps<typeof DataIcon>["name"];
  }[];
};

/** The published overview has two compact docks. Other workspace routes keep
 * their existing navigation and sidebar preferences. */
export function DashboardDocks({
  locale,
  label,
  labels,
  accountLabel,
  links,
}: Props) {
  const style = {
    "--dash-dock-columns": links.length + Number(Boolean(accountLabel)),
  } as CSSProperties;

  return (
    <>
      {[false, true].map((rail) => (
        <nav
          key={rail ? "rail" : "dock"}
          className={`dash-dock ft-glass${rail ? " dash-dock--rail" : ""}`}
          aria-label={
            rail
              ? locale === "ar"
                ? "التنقل الجانبي"
                : "Side navigation"
              : label
          }
          style={style}
        >
          <span className="dash-dock-active" aria-hidden="true" />
          {links.map(({ id, icon }) => (
            <Link
              key={id}
              href={`/${locale}/${id}`}
              title={labels[id]}
              aria-current={id === "dashboard" ? "page" : undefined}
              onClick={() => rememberWorkspaceRoute(locale, id)}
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
      ))}
    </>
  );
}
