"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import type { AppLocale } from "@/app/locales";
import { formatSar } from "@/modules/cash-engine/money";
import { storageForSession } from "@/modules/storage";
import { DataIcon } from "../data/data-icon";
import {
  loadDashboard,
  type DashboardData,
  type DashboardStorage,
} from "./baseline";
import { Forecast } from "./forecast";
import { Movements } from "./movements";
import { monthLabel } from "./labels";

type LoadState =
  | { kind: "loading" | "empty" | "error" }
  | { kind: "ready"; data: DashboardData };
type Selection = { snapshotId: string; month: number } | null;
const createSelection = () =>
  createStore<{ selection: Selection }>(() => ({ selection: null }));
let browserSelection: ReturnType<typeof createSelection> | undefined;
function getSelection() {
  return typeof window === "undefined"
    ? createSelection()
    : (browserSelection ??= createSelection());
}

export function DashboardScreen({
  locale,
  justSaved,
  companyId,
  storage,
}: {
  locale: AppLocale;
  justSaved: boolean;
  companyId?: string;
  storage?: DashboardStorage;
}) {
  const t = useTranslations("dashboard");
  const shared = useTranslations("data");
  const readOnly = !!storage && !storage.saveRun;
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    loadDashboard(
      storage ?? storageForSession({ mode: "demo" }),
      companyId,
    ).then(
      (data) => {
        if (current)
          setState(data ? { kind: "ready", data } : { kind: "empty" });
      },
      () => {
        if (current) setState({ kind: "error" });
      },
    );
    return () => {
      current = false;
    };
  }, [attempt, companyId, storage]);

  if (state.kind === "ready")
    return (
      <Dashboard
        data={state.data}
        locale={locale}
        justSaved={justSaved}
        readOnly={readOnly}
      />
    );
  return (
    <section className="dash-card dash-state">
      {state.kind === "loading" && <p role="status">{shared("loading")}</p>}
      {state.kind === "empty" && (
        <>
          <h2>{t("emptyTitle")}</h2>
          <p>{t(readOnly ? "readOnlyEmpty" : "emptyBody")}</p>
          <Link className="dash-button" href={`/${locale}/data`}>
            {t("openData")}
          </Link>
        </>
      )}
      {state.kind === "error" && (
        <>
          <p role="alert">{t("loadError")}</p>
          <button
            className="dash-button"
            type="button"
            onClick={() => {
              setState({ kind: "loading" });
              setAttempt((previous) => previous + 1);
            }}
          >
            {shared("actions.retry")}
          </button>
        </>
      )}
    </section>
  );
}

function Dashboard({
  data,
  locale,
  justSaved,
  readOnly,
}: {
  data: DashboardData;
  locale: AppLocale;
  justSaved: boolean;
  readOnly: boolean;
}) {
  const t = useTranslations("dashboard");
  const shared = useTranslations("data");
  const { snapshot, run, reserve, movements } = data;
  const { months, minBalance, minBalanceMonth, firstBreachMonth, drivers } =
    run.baseline;
  const [store] = useState(getSelection);
  const selection = useStore(store, (state) => state.selection);
  const selected =
    (selection?.snapshotId === snapshot.id &&
      months.find(({ month }) => month === selection.month)) ||
    months[0];
  const chooseMonth = (month: number) =>
    store.setState({ selection: { snapshotId: snapshot.id, month } });
  const month = (offset: number) =>
    monthLabel(snapshot.asOfDate, offset, locale);
  const money = (halalas: number) => formatSar(halalas, locale);

  return (
    <>
      {justSaved && !readOnly && (
        <p className="dash-saved" role="status">
          <DataIcon name="check" />
          {shared("notices.saved")}
        </p>
      )}
      <div className="dash-summary">
        <section className="dash-card dash-stat">
          <h2>
            <DataIcon name="wallet" />
            {t("lastRecorded")}
          </h2>
          <strong>
            <bdi>{money(months[0].opening)}</bdi>
          </strong>
          <p>
            <time dateTime={snapshot.asOfDate}>
              <bdi dir="ltr">{snapshot.asOfDate}</bdi>
            </time>
          </p>
        </section>
        <section className="dash-card dash-stat dash-stat-reserve">
          <h2>
            <DataIcon name="layers" />
            {t("reserve")}
          </h2>
          <strong>
            <bdi>{money(reserve)}</bdi>
          </strong>
          <p>{t("reserveHint")}</p>
        </section>
        <section className="dash-card dash-stat dash-stat-minimum">
          <h2>
            <DataIcon name="chart" />
            {t("minimum")}
          </h2>
          <strong>
            <bdi>{money(minBalance)}</bdi>
          </strong>
          <p>{month(minBalanceMonth)}</p>
        </section>
      </div>
      {!readOnly && (
        <Link className="dash-button dash-lab-cta" href={`/${locale}/lab`}>
          <DataIcon name="lab" />
          {t("testDecision")}
        </Link>
      )}
      <div className="dash-main-grid">
        <Forecast
          locale={locale}
          asOf={snapshot.asOfDate}
          months={months}
          reserve={reserve}
          selected={selected}
          chooseMonth={chooseMonth}
        />
        <Movements
          allowComparison={!readOnly}
          rows={movements[selected.month - 1]}
          flags={run.baseline.windowFlags}
          snapshot={snapshot}
          selected={selected}
          locale={locale}
        />
        <section
          className={`dash-card dash-risk${firstBreachMonth === null ? "" : " dash-risk-breach"}`}
          aria-labelledby="dash-risk-heading"
        >
          <div className="dash-section-heading">
            <h2 id="dash-risk-heading">{t("riskTitle")}</h2>
            <span className="dash-badge">{t("projection")}</span>
          </div>
          {firstBreachMonth === null ? (
            <p>{t("noBreach")}</p>
          ) : (
            <>
              <p>{t("breach", { month: month(firstBreachMonth) })}</p>
              <details className="dash-disclosure">
                <summary>{t("drivers")}</summary>
                <ul className="dash-driver-list">
                  {drivers.map((item) => (
                    <li key={item.transactionId}>
                      <bdi>{item.label}</bdi>
                      <span>
                        {shared(`values.${item.direction}`)} ·{" "}
                        <bdi>{money(item.amount)}</bdi>
                      </span>
                    </li>
                  ))}
                </ul>
                <button
                  className="dash-button"
                  type="button"
                  onClick={() => {
                    chooseMonth(firstBreachMonth);
                    document
                      .getElementById(`dash-month-${firstBreachMonth}`)
                      ?.focus();
                  }}
                >
                  {t("showBreachMonth")}
                </button>
              </details>
            </>
          )}
        </section>
      </div>
    </>
  );
}
