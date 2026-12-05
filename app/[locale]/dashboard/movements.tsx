import Link from "next/link";
import { displayTransactionLabel } from "@/fixtures/demo-label";
import { useTranslations } from "next-intl";
import type { AppLocale } from "@/app/locales";
import { formatSar } from "@/modules/cash-engine/money";
import { canRescheduleReceiptDate } from "@/modules/cash-engine/months";
import type { PlanResult, Snapshot, Transaction } from "@/modules/schemas";
import { monthLabel } from "./labels";

function DateText({ value }: { value: string }) {
  return (
    <time dateTime={value}>
      <bdi dir="ltr">{value.slice(0, 10)}</bdi>
    </time>
  );
}

export function Movements({
  rows,
  flags,
  snapshot,
  selected,
  locale,
  allowComparison = true,
}: {
  rows: readonly Transaction[];
  flags: PlanResult["windowFlags"];
  snapshot: Snapshot;
  selected: PlanResult["months"][number];
  locale: AppLocale;
  allowComparison?: boolean;
}) {
  const t = useTranslations("dashboard");
  const shared = useTranslations("data");
  const money = (value: number) => <bdi>{formatSar(value, locale)}</bdi>;
  const selectedLabel = monthLabel(snapshot.asOfDate, selected.month, locale);
  const records = new Map(snapshot.transactions.map((row) => [row.id, row]));
  const groups = (["confirmed", "assumed"] as const)
    .map((status) => {
      const statusRows = rows.filter((row) => row.status === status);
      const subtotal = statusRows.reduce(
        (total, row) =>
          total + (row.direction === "receipt" ? row.amount : -row.amount),
        0,
      );
      return { status, rows: statusRows, subtotal };
    })
    .filter((group) => group.rows.length > 0);

  return (
    <section
      className="dash-card dash-upcoming"
      aria-labelledby="dash-upcoming-heading"
    >
      <div className="dash-section-heading">
        <h2 id="dash-upcoming-heading">{t("upcoming")}</h2>
        <p className="dash-upcoming-month" aria-live="polite">
          {t("selectedMonth", { month: selectedLabel })}
        </p>
      </div>
      <div className="dash-month-detail" aria-live="polite">
        <dl className="dash-totals">
          <div>
            <dt>{t("receipts")}</dt>
            <dd>{money(selected.receipts)}</dd>
          </div>
          <div>
            <dt>{t("payments")}</dt>
            <dd>{money(selected.payments)}</dd>
          </div>
        </dl>
      </div>
      {groups.length === 0 ? (
        <p className="dash-muted">{t("noMovements")}</p>
      ) : (
        <div
          key={`${snapshot.id}:${selected.month}`}
          className="dash-movement-groups"
        >
          {groups.map((group) => (
            <section
              key={group.status}
              className="dash-movement-group"
              aria-labelledby={`dash-group-${group.status}`}
            >
              <div className="dash-movement-group-head">
                <h3 id={`dash-group-${group.status}`}>
                  {shared(`values.${group.status}`)}
                </h3>
                <p className="dash-movement-subtotal" title={t("subtotalHint")}>
                  <span>{t("subtotal")}</span>
                  {money(group.subtotal)}
                </p>
              </div>
              <ul className="dash-movements">
                {group.rows.map((row) => (
                  <li key={row.id}>
                    <details>
                      <summary>
                        <span>
                          <strong>
                            <bdi>{displayTransactionLabel(row, locale)}</bdi>
                          </strong>
                          <small>{shared(`values.${row.direction}`)}</small>
                        </span>
                        <span>
                          {money(row.amount)}
                          <small
                            className={`dash-status dash-status-${row.status}`}
                          >
                            <i className="dash-status-dot" aria-hidden="true" />
                            {shared(`values.${row.status}`)}
                          </small>
                        </span>
                      </summary>
                      <dl className="dash-movement-detail">
                        <div>
                          <dt>{shared("columns.amount")}</dt>
                          <dd>{money(row.amount)}</dd>
                        </div>
                        <div>
                          <dt>
                            {row.recurrence === "monthly"
                              ? t("firstDueDate")
                              : shared("fields.dueDate")}
                          </dt>
                          <dd>
                            <DateText value={row.dueDate} />
                          </dd>
                        </div>
                        <div>
                          <dt>
                            {row.recurrence === "monthly"
                              ? t("firstExpectedDate")
                              : shared("columns.date")}
                          </dt>
                          <dd>
                            <DateText value={row.expectedDate} />
                          </dd>
                        </div>
                        <div>
                          <dt>{shared("fields.recurrence")}</dt>
                          <dd>{shared(`values.${row.recurrence}`)}</dd>
                        </div>
                        <div>
                          <dt>{shared("fields.status")}</dt>
                          <dd>{shared(`values.${row.status}`)}</dd>
                        </div>
                        <div>
                          <dt>{t("source")}</dt>
                          <dd>{t(`sources.${row.source}`)}</dd>
                        </div>
                        <div>
                          <dt>{t("updated")}</dt>
                          <dd>
                            <DateText value={row.updatedAt} />
                          </dd>
                        </div>
                      </dl>
                      {row.direction === "receipt" &&
                        row.flexibility === "flexible" &&
                        canRescheduleReceiptDate(
                          snapshot.asOfDate,
                          row.expectedDate,
                          row.recurrence,
                        ) &&
                        allowComparison && (
                          <Link
                            className="dash-receipt-link"
                            href={`/${locale}/lab?receipt=${encodeURIComponent(row.id)}`}
                          >
                            {t("testReceipt")}
                          </Link>
                        )}
                    </details>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
      {flags.length > 0 && (
        <details className="dash-disclosure">
          <summary>{t("windowFlags")}</summary>
          <ul className="dash-flags">
            {flags.map((flag) => (
              <li key={flag.transactionId}>
                <strong>
                  <bdi>
                    {displayTransactionLabel(
                      records.get(flag.transactionId) ?? {
                        label: flag.transactionId,
                        source: "manual",
                      },
                      locale,
                    )}
                  </bdi>
                </strong>
                <DateText value={flag.expectedDate} />
                <span>
                  {shared(
                    `flags.${flag.reason === "onOrBeforeAsOf" && flag.firstProjectedMonth !== null ? "ongoing" : flag.reason}`,
                  )}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <p className="dash-updated">
        <span>{t("snapshotSaved")}</span>{" "}
        <DateText value={snapshot.createdAt} />
      </p>
    </section>
  );
}
