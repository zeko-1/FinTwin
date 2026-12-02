"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { AppLocale } from "@/app/locales";
import type { RunResult, Scenario, Snapshot } from "@/modules/schemas";
import { storageForSession } from "@/modules/storage";
import { DecisionSummary } from "./decision-summary";
import {
  decisionCompanyId,
  decisionHref,
  listDecisionHistory,
  readHistoricalSnapshot,
} from "./history";
import { RecordDate } from "./record-date";

export function DecisionsScreen({ locale }: { locale: AppLocale }) {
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
    snapshot: Snapshot | null;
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
  const snapshotId = run?.snapshotId;

  useEffect(() => {
    let current = true;
    storageForSession({ mode: "demo" })
      .listScenarios(decisionCompanyId)
      .then(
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
  }, [attempt]);

  useEffect(() => {
    if (!scenarioId) return;
    let current = true;
    listDecisionHistory(storageForSession({ mode: "demo" }), scenarioId).then(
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
  }, [scenarioId, attempt]);

  useEffect(() => {
    if (!snapshotId) return;
    let current = true;
    const finish = (snapshot: Snapshot | null) => {
      if (current) setSource({ key: snapshotId, snapshot });
    };
    readHistoricalSnapshot(
      storageForSession({ mode: "demo" }),
      snapshotId,
    ).then(finish, () => finish(null));
    return () => {
      current = false;
    };
  }, [snapshotId]);

  const retry = () => {
    setScenarios(null);
    setHistory(null);
    setAttempt((value) => value + 1);
  };
  const loadError = (
    <>
      <p role="alert">{shared("notices.loadFailed")}</p>
      <button type="button" className="lab-button lab-primary" onClick={retry}>
        {shared("actions.retry")}
      </button>
    </>
  );
  if (scenarios === null || scenarios === "error" || !scenarios.length)
    return (
      <section className="lab-card lab-state">
        {scenarios === null ? (
          <p role="status">{shared("loading")}</p>
        ) : scenarios === "error" ? (
          loadError
        ) : (
          <>
            <h2>{t("emptyTitle")}</h2>
            <p>{t("emptyBody")}</p>
            <Link className="lab-button lab-primary" href={`/${locale}/lab`}>
              {t("openLab")}
            </Link>
          </>
        )}
      </section>
    );

  return (
    <div className="dec-layout">
      <div className="dec-content">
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
              <p role="status">{shared("loading")}</p>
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
      </div>
      {scenario && run ? (
        <DecisionSummary
          key={run.id}
          {...{ scenario, run, locale }}
          snapshot={
            source && source.key === snapshotId ? source.snapshot : null
          }
        />
      ) : runs !== "error" ? (
        <section className="lab-card lab-state">
          <p role="status">
            {!scenario
              ? t("notFound")
              : runs === null
                ? shared("loading")
                : requestedRun
                  ? t("missingRun")
                  : t("noRuns")}
          </p>
          {scenario &&
            requestedRun &&
            Array.isArray(runs) &&
            runs.length > 0 && (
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
  );
}
