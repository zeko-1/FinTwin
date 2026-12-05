"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useStore } from "zustand";
import { createStore } from "zustand/vanilla";
import type { AppLocale } from "@/app/locales";
import { displayTransactionLabel } from "@/fixtures/demo-label";
import { formatSar } from "@/modules/cash-engine/money";
import { storageForSession } from "@/modules/storage";
import {
  packRunForWrite,
  type RunPayload,
} from "@/modules/storage/run-payload";
import { WorkspaceSkeleton } from "../_components/workspace-skeleton";
import { DataIcon } from "../data/data-icon";
import {
  readLastWorkspaceRoute,
  type WorkspaceTab,
} from "../_lib/route-memory";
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
  storage?: Omit<DashboardStorage, "saveRun"> & {
    saveRun?: (payload: RunPayload) => Promise<void>;
  };
}) {
  const t = useTranslations("dashboard");
  const shared = useTranslations("data");
  const readOnly = !!storage && !storage.saveRun;
  const [state, setState] = useState<LoadState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    const saveRun = storage?.saveRun;
    const adapter: DashboardStorage = storage
      ? {
          ...storage,
          ...(saveRun && { saveRun: (run) => saveRun(packRunForWrite(run)) }),
        }
      : storageForSession({ mode: "demo" });
    loadDashboard(adapter, companyId).then(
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

  if (state.kind === "loading")
    return <WorkspaceSkeleton surface="dashboard" label={shared("loading")} />;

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
    <section className="dash-card dash-state dash-empty">
      {state.kind === "empty" && (
        <>
          <h2>{t("emptyTitle")}</h2>
          <p>{t(readOnly ? "readOnlyEmpty" : "emptyBody")}</p>
          <ol className="dash-steps" aria-label={t("checklistLabel")}>
            {[
              { id: "add", href: "data" },
              { id: "confirm", href: "data" },
              { id: "test", href: "lab" },
            ].map((step, index) => (
              <li key={step.id}>
                <Link
                  href={`/${locale}/${step.href}`}
                  aria-current={index === 0 ? "step" : undefined}
                >
                  <span className="dash-step-number" aria-hidden="true">
                    {index + 1}
                  </span>
                  <span className="dash-step-copy">
                    <strong>{t(`steps.${step.id}.title`)}</strong>
                    <small>{t(`steps.${step.id}.body`)}</small>
                  </span>
                  {index === 0 && (
                    <span className="dash-step-current">
                      {t("currentStep")}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ol>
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
  const headroom = minBalance - reserve;
  const headroomStatus = headroom > 0 ? "above" : headroom < 0 ? "below" : "at";
  const nextPayment =
    movements
      .flatMap((rows, index) =>
        rows
          .filter((transaction) => transaction.direction === "payment")
          .map((transaction) => ({ month: index + 1, transaction })),
      )
      .sort(
        (left, right) =>
          right.transaction.amount - left.transaction.amount ||
          left.month - right.month ||
          left.transaction.expectedDate.localeCompare(
            right.transaction.expectedDate,
          ),
      )[0] ?? null;
  const [continueTarget, setContinueTarget] = useState<WorkspaceTab>("lab");
  useEffect(() => {
    const last = readLastWorkspaceRoute(locale);
    if (last && last !== "dashboard") setContinueTarget(last);
  }, [locale]);
  const destination: Record<WorkspaceTab, string> = {
    dashboard: shared("navigation.dashboard"),
    lab: shared("navigation.lab"),
    decisions: shared("navigation.decisions"),
    data: shared("title"),
  };
  const continueIcon =
    continueTarget === "data"
      ? "layers"
      : continueTarget === "lab"
        ? "lab"
        : "bookmark";

  return (
    <>
      {justSaved && !readOnly && (
        <p className="dash-saved" role="status">
          <DataIcon name="check" />
          {shared("notices.saved")}
        </p>
      )}
      <div className="dash-main-grid">
        <div className="dash-side-stack">
          <div className="dash-position-stack">
            <section
              className="dash-card dash-balance"
              aria-labelledby="dash-balance-label"
            >
              <h2 id="dash-balance-label">
                <DataIcon name="wallet" />
                {t("headroomTitle")}
              </h2>
              <p className="dash-balance-amount">
                <bdi>{money(Math.abs(headroom))}</bdi>
              </p>
              <p className="dash-headroom-status" data-status={headroomStatus}>
                {t(
                  headroomStatus === "above"
                    ? "aboveReserve"
                    : headroomStatus === "below"
                      ? "belowReserve"
                      : "atReserve",
                )}
              </p>
              <p className="dash-headroom-detail">
                {t("minimum")} <bdi>{money(minBalance)}</bdi> ·{" "}
                {month(minBalanceMonth)}
              </p>
              <dl className="dash-balance-breakdown">
                <div>
                  <dt>{t("lastRecorded")}</dt>
                  <dd>
                    <bdi>{money(months[0].opening)}</bdi>
                    <span>
                      <time dateTime={snapshot.asOfDate}>
                        <bdi dir="ltr">{snapshot.asOfDate}</bdi>
                      </time>
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>{t("reserve")}</dt>
                  <dd>
                    <bdi>{money(reserve)}</bdi>
                    <span>{t("reserveHint")}</span>
                  </dd>
                </div>
              </dl>
              {!readOnly && (
                <Link
                  className="dash-button dash-lab-cta"
                  href={`/${locale}/lab`}
                >
                  <DataIcon name="lab" />
                  {t("testDecision")}
                </Link>
              )}
            </section>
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
          <section
            className="dash-card dash-quick-overview"
            aria-labelledby="dash-quick-overview-title"
          >
            <h2 id="dash-quick-overview-title">{t("nextPaymentTitle")}</h2>
            {nextPayment ? (
              <div className="dash-next-payment">
                <p className="dash-next-payment-amount">
                  <bdi>{money(nextPayment.transaction.amount)}</bdi>
                </p>
                <p className="dash-next-payment-meta">
                  <bdi>
                    {displayTransactionLabel(nextPayment.transaction, locale)}
                  </bdi>
                  <span>
                    {t("nextPaymentMonth", {
                      month: month(nextPayment.month),
                    })}
                  </span>
                </p>
                <button
                  className="dash-inline-action"
                  type="button"
                  onClick={() => chooseMonth(nextPayment.month)}
                >
                  {t("reviewPaymentMonth")}
                </button>
              </div>
            ) : (
              <p className="dash-muted">{t("noUpcomingPayments")}</p>
            )}
            <Link
              className="dash-continue"
              href={`/${locale}/${continueTarget}`}
            >
              <span className="dash-quick-icon">
                <DataIcon name={continueIcon} />
              </span>
              <span className="dash-continue-copy">
                {t("continue", { destination: destination[continueTarget] })}
              </span>
              <svg
                viewBox="0 0 16 16"
                className="dash-quick-arrow"
                aria-hidden="true"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M3 8h9m-4-4 4 4-4 4" />
              </svg>
            </Link>
          </section>
        </div>
        <div className="dash-detail-stack">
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
        </div>
      </div>
    </>
  );
}
