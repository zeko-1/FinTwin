"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import type { AppLocale } from "@/app/locales";
import { formatSar } from "@/modules/cash-engine/money";
import { storageForSession } from "@/modules/storage";
import {
  packRunForWrite,
  type RunPayload,
} from "@/modules/storage/run-payload";
import { monthLabel } from "../dashboard/labels";
import { decisionHref } from "../decisions/history";
import { RecordDate } from "../decisions/record-date";
import { prepareRerun, rerunSavedDecision, type RerunStorage } from "./rerun";

type Review = NonNullable<Awaited<ReturnType<typeof prepareRerun>>>;
const demoStorage = storageForSession({ mode: "demo" });

export function RerunScreen({
  id,
  locale,
  companyId,
  storage,
}: {
  id: string | null;
  locale: AppLocale;
  companyId?: string;
  storage?: Omit<RerunStorage, "saveRun"> & {
    saveRun: (payload: RunPayload) => Promise<void>;
  };
}) {
  const t = useTranslations("decisions");
  const data = useTranslations("data");
  const router = useRouter();
  const [review, setReview] = useState<Review | "loading" | "error" | null>(
    "loading",
  );
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<
    "idle" | "working" | "changed" | "failed"
  >("idle");
  const back = id ? decisionHref(locale, id) : `/${locale}/decisions`;

  useEffect(() => {
    let current = true;
    const request = id
      ? prepareRerun(storage ?? demoStorage, id, companyId)
      : Promise.resolve(null);
    request.then(
      (result) => {
        if (current) setReview(result);
      },
      () => {
        if (current) setReview("error");
      },
    );
    return () => {
      current = false;
    };
  }, [id, attempt, storage, companyId]);

  if (!review || typeof review === "string")
    return (
      <section className="lab-card lab-state">
        {review === "loading" ? (
          <p role="status">{data("loading")}</p>
        ) : (
          <>
            <p role="alert">
              {review === "error"
                ? data("notices.loadFailed")
                : t("reviewUnavailable")}
            </p>
            {review === "error" && (
              <button
                type="button"
                className="lab-button lab-primary"
                onClick={() => {
                  setReview("loading");
                  setAttempt((value) => value + 1);
                }}
              >
                {data("actions.retry")}
              </button>
            )}
            <Link
              className="lab-button lab-secondary"
              href={`/${locale}/decisions`}
            >
              {t("back")}
            </Link>
          </>
        )}
      </section>
    );

  const { scenario, latest, moves, receiptChanges, blocked } = review;
  const {
    recurringCosts,
    oneTimeCosts,
    movableItemId,
    searchRange,
    lockedTransactionIds,
  } = scenario.overrides;
  const month = (ordinal: number) =>
    monthLabel(latest.asOfDate, ordinal, locale);
  const money = (halalas: number) => formatSar(halalas, locale);

  async function confirm() {
    if (status === "working" || blocked) return;
    setStatus("working");
    try {
      const adapter: RerunStorage = storage
        ? {
            ...storage,
            saveRun: (run) => storage.saveRun(packRunForWrite(run)),
          }
        : demoStorage;
      const result = await rerunSavedDecision(
        adapter,
        scenario.id,
        latest.id,
        companyId,
      );
      if (result.kind === "missing") {
        setReview(null);
        setStatus("idle");
      } else if (result.kind === "review") {
        setReview(result.review);
        setStatus("changed");
      } else router.push(decisionHref(locale, scenario.id, result.run.id));
    } catch {
      setStatus("failed");
    }
  }

  return (
    <section
      className="lab-card lab-rerun"
      aria-labelledby="lab-review-heading"
    >
      <h2 id="lab-review-heading">{t("reviewTitle")}</h2>
      <p>
        <strong>
          <bdi>{scenario.name}</bdi>
        </strong>
      </p>
      <p>{t("reviewBody")}</p>
      <dl className="lab-review-meta">
        <div>
          <dt>{t("snapshotAsOf")}</dt>
          <dd>
            <RecordDate value={latest.asOfDate} locale={locale} />
          </dd>
        </div>
        <div>
          <dt>{t("snapshotSaved")}</dt>
          <dd>
            <RecordDate value={latest.createdAt} locale={locale} withTime />
          </dd>
        </div>
        <div>
          <dt>{data("fields.openingCash")}</dt>
          <dd>
            <bdi>{money(latest.openingCash)}</bdi>
          </dd>
        </div>
        <div>
          <dt>{data("fields.reserve")}</dt>
          <dd>
            <bdi>{money(latest.reserve)}</bdi>
          </dd>
        </div>
      </dl>
      {receiptChanges.length > 0 && (
        <div className="lab-review-block">
          <h3>{t("changedReceipts")}</h3>
          <ul>
            {receiptChanges.map(({ id, name, oldDate, newDate }) => (
              <li key={id}>
                <strong>
                  <bdi>{name}</bdi>
                </strong>{" "}
                <span>
                  {t("originalDate")}{" "}
                  <RecordDate value={oldDate} locale={locale} />
                </span>{" "}
                <span>
                  {t("latestDate")}{" "}
                  <RecordDate value={newDate} locale={locale} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="lab-review-block">
        <h3>{t("reviewOverrides")}</h3>
        <ul>
          {moves.map(({ id, name, currentDate, proposedDate, blocked }) => (
            <li key={id}>
              <strong>
                <bdi>{name}</bdi>
              </strong>
              {currentDate && (
                <span>
                  {t("latestDate")}{" "}
                  <RecordDate value={currentDate} locale={locale} />
                </span>
              )}
              <span>
                {t("overrideDate")}{" "}
                <RecordDate value={proposedDate} locale={locale} />
              </span>
              {blocked && (
                <span className="lab-error">{t("blockedReceipt")}</span>
              )}
            </li>
          ))}
          {recurringCosts?.map((item) => (
            <li key={item.id}>
              <strong>
                <bdi>{item.label}</bdi>
              </strong>{" "}
              <span>
                {t("recurringInput", {
                  amount: money(item.amount),
                  month: month(item.startMonth),
                })}
              </span>
            </li>
          ))}
          {oneTimeCosts?.map((item) => (
            <li key={item.id}>
              <strong>
                <bdi>{item.label}</bdi>
              </strong>{" "}
              <span>
                {t("purchaseInput", {
                  amount: money(item.amount),
                  month: month(item.month),
                })}
              </span>{" "}
              <span>
                {data(
                  item.id === movableItemId
                    ? "values.flexible"
                    : "values.fixed",
                )}
              </span>
            </li>
          ))}
          {searchRange && (
            <li>
              {t("permittedMonths", {
                from: searchRange.fromMonth,
                to: searchRange.toMonth,
              })}
            </li>
          )}
          {lockedTransactionIds.length > 0 && (
            <li>{t("lockedCount", { count: lockedTransactionIds.length })}</li>
          )}
        </ul>
      </div>
      {status === "changed" && (
        <p className="lab-run-notice" role="status">
          {t("reviewChanged")}
        </p>
      )}
      {status === "failed" && (
        <p className="lab-error" role="alert">
          {t("rerunError")}
        </p>
      )}
      {blocked && (
        <p className="lab-error" role="alert">
          {t("blockedReview")}
        </p>
      )}
      <div className="lab-review-actions">
        <button
          type="button"
          className="lab-button lab-primary"
          disabled={blocked || status === "working"}
          onClick={() => void confirm()}
        >
          {t(status === "working" ? "saving" : "confirmRerun")}
        </button>
        <Link className="lab-button lab-secondary" href={back}>
          {t("back")}
        </Link>
      </div>
    </section>
  );
}
