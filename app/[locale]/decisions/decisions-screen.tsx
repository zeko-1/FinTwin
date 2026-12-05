"use client";

import Link from "next/link";
import { WorkspaceSkeleton } from "../_components/workspace-skeleton";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { AppLocale } from "@/app/locales";
import type { ReportSource } from "@/modules/reports/report-model";
import type { RunResult, Scenario } from "@/modules/schemas";
import { storageForSession } from "@/modules/storage";
import { DecisionSummary } from "./decision-summary";
import {
  decisionHref,
  listDecisionHistory,
  listSavedDecisions,
  readHistoricalSnapshot,
} from "./history";
import { RecordDate } from "./record-date";

type SignedDecisionsAccess = {
  canRerun: boolean;
  allowRemoteExplanation: boolean;
  listScenarios: () => Promise<Scenario[]>;
  listRuns: (scenarioId: string) => Promise<RunResult[]>;
  readReport: (runId: string) => Promise<ReportSource>;
};

export function DecisionsScreen({
  locale,
  access,
}: {
  locale: AppLocale;
  access?: SignedDecisionsAccess;
}) {
  const t = useTranslations("decisions");
  const shared = useTranslations("data");
  const query = useSearchParams();
  const requested = query.get("scenario");
  const requestedRun = query.get("run");
  const [attempt, setAttempt] = useState(0);
  const [scenarios, setScenarios] = useState<Scenario[] | "error" | null>(null);
  const [history, setHistory] = useState<{
    scenarioId: string;
    runs: RunResult[] | "error";
  } | null>(null);
  const [source, setSource] = useState<{
    key: string;
    asOfDate: string | null;
  } | null>(null);
  const scenario = Array.isArray(scenarios)
    ? requested === null
      ? scenarios[0]
      : scenarios.find(({ id }) => id === requested)
    : undefined;
  const scenarioId = scenario?.id;
  const runs =
    scenarioId && history?.scenarioId === scenarioId ? history.runs : null;
  const run = Array.isArray(runs)
    ? requestedRun === null
      ? runs[0]
      : runs.find(({ id }) => id === requestedRun)
    : undefined;
  const runId = run?.id;
  const snapshotId = run?.snapshotId;
  const loadingText = access ? t("loading") : shared("loading");

  useEffect(() => {
    let current = true;
    const pending = access
      ? access.listScenarios()
      : listSavedDecisions(storageForSession({ mode: "demo" }));
    pending.then(
      (rows) => {
        if (current) setScenarios(rows);
      },
      () => {
        if (current) setScenarios("error");
      },
    );
    return () => {
      current = false;
    };
  }, [access, attempt]);

  useEffect(() => {
    if (!scenarioId) return;
    let current = true;
    const pending = access
      ? access.listRuns(scenarioId)
      : listDecisionHistory(storageForSession({ mode: "demo" }), scenarioId);
    pending.then(
      (rows) => {
        if (current) setHistory({ scenarioId, runs: rows });
      },
      () => {
        if (current) setHistory({ scenarioId, runs: "error" });
      },
    );
    return () => {
      current = false;
    };
  }, [access, scenarioId, attempt]);

  useEffect(() => {
    if (!snapshotId || !runId) return;
    let current = true;
    const finish = (asOfDate: string | null) => {
      if (current) setSource({ key: runId, asOfDate });
    };
    const pending = access
      ? access
          .readReport(runId)
          .then((report) =>
            report.run.snapshotId === snapshotId && report.run.id === runId
              ? report.asOfDate
              : null,
          )
      : readHistoricalSnapshot(
          storageForSession({ mode: "demo" }),
          snapshotId,
        ).then((snapshot) => snapshot?.asOfDate ?? null);
    pending.then(finish, () => finish(null));
    return () => {
      current = false;
    };
  }, [access, runId, snapshotId]);

  const retry = () => {
    setScenarios(null);
    setHistory(null);
    setSource(null);
    setAttempt((value) => value + 1);
  };
  const loadError = (
    <>
      <p role="alert">
        {access ? t("signedLoadFailed") : shared("notices.loadFailed")}
      </p>
      <button type="button" className="lab-button lab-primary" onClick={retry}>
        {shared("actions.retry")}
      </button>
    </>
  );
  if (scenarios === null || scenarios === "error" || !scenarios.length)
    return (
      <section className="lab-card lab-state">
        {scenarios === null ? (
          <WorkspaceSkeleton surface="decisions" label={loadingText} />
        ) : scenarios === "error" ? (
          loadError
        ) : (
          <>
            <h2>{t("emptyTitle")}</h2>
            <p>
              {t(
                access
                  ? access.canRerun
                    ? "signedEmptyBody"
                    : "signedEmptyViewer"
                  : "emptyBody",
              )}
            </p>
            {(!access || access.canRerun) && (
              <Link className="lab-button lab-primary" href={`/${locale}/lab`}>
                {t("openLab")}
              </Link>
            )}
          </>
        )}
      </section>
    );

  return (
    <div className="dec-layout">
      <div className="dec-main">
        {scenario && run ? (
          <DecisionSummary
            key={run.id}
            {...{ scenario, run, locale }}
            snapshotAsOfDate={source?.key === run.id ? source.asOfDate : null}
            canRerun={access?.canRerun}
            allowRemoteExplanation={access?.allowRemoteExplanation}
            loadSourceAction={access?.readReport}
          />
        ) : runs !== "error" ? (
          <section className="lab-card lab-state">
            {scenario && runs === null ? (
              <WorkspaceSkeleton surface="decisions" label={loadingText} />
            ) : (
              <p role="status">
                {!scenario
                  ? t(access ? "signedNotFound" : "notFound")
                  : t(requestedRun ? "missingRun" : "noRuns")}
              </p>
            )}
            {scenario && requestedRun && Array.isArray(runs) && runs.length > 0 && (
              <Link
                className="lab-button lab-primary"
                scroll={false}
                href={decisionHref(locale, scenario.id)}
              >
                {t("openLatest")}
              </Link>
            )}
          </section>
        ) : null}
      </div>
      <aside className="dec-sidebar">
        <section
          className="lab-card dec-list"
          aria-labelledby="dec-list-heading"
        >
          <h2 id="dec-list-heading">{t("list")}</h2>
          <ul>
            {scenarios.map((item) => (
              <li key={item.id}>
                <Link
                  className="dec-choice"
                  href={decisionHref(locale, item.id)}
                  scroll={false}
                  title={item.name}
                  aria-current={scenarioId === item.id ? "true" : undefined}
                >
                  <strong>
                    <bdi>{item.name}</bdi>
                  </strong>
                  <RecordDate
                    value={item.savedAt ?? item.createdAt}
                    locale={locale}
                  />
                </Link>
              </li>
            ))}
          </ul>
        </section>
        {scenario && (
          <section
            className="lab-card dec-list"
            aria-labelledby="dec-runs-heading"
          >
            <h2 id="dec-runs-heading">{t("history")}</h2>
            {runs === null ? (
              <WorkspaceSkeleton surface="decisions" label={loadingText} />
            ) : runs === "error" ? (
              loadError
            ) : runs.length === 0 ? (
              <p>{t("noRuns")}</p>
            ) : (
              <ul>
                {runs.map((item, index) => (
                  <li key={item.id}>
                    <Link
                      className="dec-choice"
                      href={decisionHref(locale, scenario.id, item.id)}
                      scroll={false}
                      aria-current={run?.id === item.id ? "true" : undefined}
                    >
                      <strong>
                        {t("runNumber", { number: runs.length - index })}
                      </strong>
                      <RecordDate value={item.ranAt} locale={locale} withTime />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </aside>
    </div>
  );
}
