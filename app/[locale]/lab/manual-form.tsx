import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, type FormEvent, type ReactNode } from "react";
import type { AppLocale } from "@/app/locales";
import { monthLabel } from "../dashboard/labels";
import type { Snapshot } from "@/modules/schemas";
import {
  availableReceipt,
  MONTHS,
  receiptFields,
  sampleDraft,
  type CostDraft,
  type DraftErrors,
  type LabDraft,
} from "./draft";
import { displayTransactionLabel } from "@/fixtures/demo-label";
import "./manual-form.css";

type Props = {
  snapshot: Snapshot;
  locale: AppLocale;
  draft: LabDraft;
  errors: DraftErrors;
  busy: boolean;
  confirmed: boolean;
  showSample?: boolean;
  openReceipt?: boolean;
  onEdit: (draft: LabDraft) => void;
  onConfirm: (confirmed: boolean) => void;
  onRun: (event: FormEvent<HTMLFormElement>) => void;
};

export function ManualForm({
  snapshot,
  locale,
  draft,
  errors,
  busy,
  confirmed,
  showSample = true,
  openReceipt = false,
  onEdit,
  onConfirm,
  onRun,
}: Props) {
  const t = useTranslations("lab");
  const shared = useTranslations("data");
  const formRef = useRef<HTMLFormElement>(null);
  const receipts = snapshot.transactions.filter(availableReceipt);
  const selectedReceipt = receipts.find(({ id }) => id === draft.receiptId);
  const lockedCount = snapshot.transactions.filter(
    (row) => row.flexibility === "fixed" || draft.lockedIds.includes(row.id),
  ).length;

  useLayoutEffect(() => {
    if (openReceipt) openManualPanel("receipt");
  }, [openReceipt, draft.receiptId]);

  useLayoutEffect(() => {
    if (formRef.current && Object.keys(errors).length)
      revealManualErrors(formRef.current);
  }, [errors]);

  const edit = (change: Partial<LabDraft>) => onEdit({ ...draft, ...change });
  const emptyCost = (): CostDraft => ({
    id: crypto.randomUUID(),
    label: "",
    amount: "",
    month: 1,
  });
  const displayMonth = (month: number) =>
    t("monthOption", {
      number: month,
      date: monthLabel(snapshot.asOfDate, month, locale),
    });
  const months = MONTHS.map((month) => (
    <option key={month} value={month}>
      {displayMonth(month)}
    </option>
  ));
  const selectMonth = (
    id: string,
    label: string,
    month: number,
    change: (month: number) => void,
    invalid = false,
  ) => (
    <Field id={id} label={label}>
      <select
        id={id}
        value={month}
        onChange={(event) => change(Number(event.target.value))}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? "lab-range-error" : undefined}
      >
        {months}
      </select>
    </Field>
  );
  const errorText = (id: string) =>
    errors[id] ? t(`errors.${errors[id]}`) : undefined;
  const costInputs = (
    cost: CostDraft,
    kind: "hire" | "purchase",
    change: (cost: CostDraft) => void,
  ) => (
    <div className="lab-fields lab-cost-fields">
      <Field
        id={`${cost.id}-label`}
        label={t(kind === "hire" ? "form.hireName" : "form.purchaseName")}
        error={errorText(`${cost.id}-label`)}
      >
        <input
          id={`${cost.id}-label`}
          value={cost.label}
          maxLength={160}
          onChange={(event) => change({ ...cost, label: event.target.value })}
          {...errorAttrs(`${cost.id}-label`, errors)}
        />
      </Field>
      <Field
        id={`${cost.id}-amount`}
        label={t(kind === "hire" ? "form.hireAmount" : "form.purchaseAmount")}
        error={errorText(`${cost.id}-amount`)}
      >
        <input
          id={`${cost.id}-amount`}
          data-lab-purchase-amount={kind === "purchase" ? "" : undefined}
          value={cost.amount}
          maxLength={14}
          inputMode="decimal"
          dir="ltr"
          onChange={(event) => change({ ...cost, amount: event.target.value })}
          {...errorAttrs(`${cost.id}-amount`, errors)}
        />
      </Field>
      {selectMonth(
        `${cost.id}-month`,
        t(kind === "hire" ? "form.hireStart" : "form.purchaseMonth"),
        cost.month,
        (month) => change({ ...cost, month }),
      )}
    </div>
  );

  const form = (
    <form
      ref={formRef}
      className="lab-form"
      noValidate
      onSubmit={onRun}
      aria-labelledby="lab-form-heading"
    >
      <fieldset disabled={busy} className="lab-form-body">
        <div className="lab-heading-row">
          <p>{t("form.intro")}</p>
          {showSample && (
            <button
              className="lab-button lab-secondary"
              type="button"
              onClick={() => onEdit(sampleDraft(snapshot))}
            >
              {t("form.loadSample")}
            </button>
          )}
        </div>
        <ManualCategory
          id="lab-manual-receipt"
          title={t("form.receipt")}
          brief={
            selectedReceipt
              ? t("form.receiptChoice", {
                  label: displayTransactionLabel(selectedReceipt, locale),
                  date:
                    draft.receiptDate.trim() || selectedReceipt.expectedDate,
                })
              : t(receipts.length ? "form.noReceiptMove" : "form.noReceipts")
          }
        >
          {receipts.length ? (
            <div className="lab-fields">
              <Field
                id="lab-receipt"
                label={t("form.chooseReceipt")}
                error={errorText("receipt")}
              >
                <select
                  id="lab-receipt"
                  value={draft.receiptId}
                  {...errorAttrs("lab-receipt", errors, "receipt")}
                  onChange={(event) =>
                    edit(receiptFields(snapshot, event.target.value))
                  }
                >
                  <option value="">{t("form.noReceiptMove")}</option>
                  {receipts.map((row) => (
                    <option
                      key={row.id}
                      value={row.id}
                      disabled={draft.lockedIds.includes(row.id)}
                    >
                      {t("form.receiptChoice", {
                        label: displayTransactionLabel(row, locale),
                        date: row.expectedDate,
                      })}
                    </option>
                  ))}
                </select>
              </Field>
              {selectedReceipt && (
                <Field
                  id="lab-date"
                  label={t("form.newDate")}
                  error={errorText("date")}
                  note={t("form.savedDate", {
                    date: selectedReceipt.expectedDate,
                  })}
                >
                  <input
                    id="lab-date"
                    dir="ltr"
                    placeholder={shared("datePlaceholder")}
                    value={draft.receiptDate}
                    maxLength={10}
                    spellCheck={false}
                    onChange={(event) =>
                      edit({ receiptDate: event.target.value })
                    }
                    {...errorAttrs("lab-date", errors, "date", "lab-date-note")}
                  />
                </Field>
              )}
            </div>
          ) : (
            <>
              <p>{t("form.noReceipts")}</p>
              {errors.receipt && (
                <p className="lab-error" role="alert" tabIndex={-1}>
                  {errorText("receipt")}
                </p>
              )}
            </>
          )}
        </ManualCategory>
        <ManualCategory
          id="lab-manual-hiring"
          title={t("form.hiring")}
          brief={
            draft.hires.length
              ? t("form.hiringSummary", {
                  count: draft.hires.length,
                  number: String(draft.hires.length),
                })
              : t("form.addHire")
          }
        >
          <p>{t("form.hiringFixed")}</p>
          {draft.hires.map((hire, index) => (
            <div className="lab-input-row" key={hire.id}>
              {costInputs(hire, "hire", (changed) =>
                edit({
                  hires: draft.hires.map((row) =>
                    row.id === hire.id ? changed : row,
                  ),
                }),
              )}
              <button
                className="lab-button lab-secondary"
                type="button"
                aria-label={t("form.removeHireLabel", { number: index + 1 })}
                onClick={() =>
                  edit({
                    hires: draft.hires.filter(({ id }) => id !== hire.id),
                  })
                }
              >
                {t("form.remove")}
              </button>
            </div>
          ))}
          <button
            className="lab-button lab-secondary"
            type="button"
            onClick={() => edit({ hires: [...draft.hires, emptyCost()] })}
          >
            {t("form.addHire")}
          </button>
        </ManualCategory>
        <ManualCategory
          id="lab-manual-purchase"
          title={t("form.purchase")}
          brief={
            draft.purchase ? (
              <>
                {draft.purchase.label.trim() && (
                  <>
                    <bdi>{draft.purchase.label.trim()}</bdi>
                    <span aria-hidden="true">{" · "}</span>
                  </>
                )}
                {displayMonth(draft.purchase.month)}
              </>
            ) : (
              t("form.addPurchase")
            )
          }
        >
          {draft.purchase ? (
            <>
              <div className="lab-input-row">
                {costInputs(draft.purchase, "purchase", (purchase) =>
                  edit({ purchase }),
                )}
                <button
                  className="lab-button lab-secondary"
                  type="button"
                  onClick={() => edit({ purchase: null, movable: false })}
                >
                  {t("form.removePurchase")}
                </button>
              </div>
              <label className="lab-check">
                <input
                  type="checkbox"
                  checked={draft.movable}
                  onChange={(event) => edit({ movable: event.target.checked })}
                />
                {t("form.allowMove")}
              </label>
              {draft.movable && (
                <div className="lab-fields">
                  {selectMonth(
                    "lab-from",
                    t("form.rangeFrom"),
                    draft.from,
                    (from) => edit({ from }),
                    !!errors.range,
                  )}
                  {selectMonth(
                    "lab-to",
                    t("form.rangeTo"),
                    draft.to,
                    (to) => edit({ to }),
                    !!errors.range,
                  )}
                </div>
              )}
              {errors.range && (
                <p className="lab-error" id="lab-range-error">
                  {errorText("range")}
                </p>
              )}
            </>
          ) : (
            <button
              className="lab-button lab-secondary"
              type="button"
              data-lab-add-purchase=""
              onClick={() => edit({ purchase: emptyCost() })}
            >
              {t("form.addPurchase")}
            </button>
          )}
        </ManualCategory>
        {snapshot.transactions.length > 0 && (
          <ManualCategory
            id="lab-manual-locks"
            title={t("form.locks")}
            brief={t("form.locksSummary", {
              count: lockedCount,
              number: String(lockedCount),
            })}
          >
            <p>{t("form.locksHint")}</p>
            <ul className="lab-locks">
              {snapshot.transactions.map((row) => (
                <li key={row.id}>
                  <label className="lab-check">
                    <input
                      type="checkbox"
                      checked={
                        row.flexibility === "fixed" ||
                        draft.lockedIds.includes(row.id)
                      }
                      disabled={row.flexibility === "fixed"}
                      onChange={(event) =>
                        edit({
                          lockedIds: event.target.checked
                            ? [...draft.lockedIds, row.id]
                            : draft.lockedIds.filter((id) => id !== row.id),
                        })
                      }
                    />
                    <bdi>{row.label}</bdi>{" "}
                    <small>
                      {row.flexibility === "fixed" ? (
                        shared("values.fixed")
                      ) : (
                        <bdi dir="ltr">{row.expectedDate}</bdi>
                      )}
                    </small>
                  </label>
                </li>
              ))}
            </ul>
          </ManualCategory>
        )}
        <div className="lab-submit">
          <label className="lab-check">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(event) => onConfirm(event.target.checked)}
            />
            {t("form.confirm")}
          </label>
          {errors.form && (
            <p className="lab-error" role="alert" tabIndex={-1}>
              {errorText("form")}
            </p>
          )}
          <button
            className="lab-button lab-primary"
            type="submit"
            disabled={!confirmed || busy}
          >
            {t(
              busy
                ? "form.running"
                : draft.purchase && draft.movable
                  ? "form.search"
                  : "form.run",
            )}
          </button>
        </div>
      </fieldset>
    </form>
  );

  return (
    <details className="lab-card lab-manual" id="lab-manual">
      <summary id="lab-form-heading">
        <span>{t("form.title")}</span>
        <ManualChevron />
      </summary>
      {form}
    </details>
  );
}

function ManualCategory({
  id,
  title,
  brief,
  children,
}: {
  id: string;
  title: string;
  brief: ReactNode;
  children: ReactNode;
}) {
  return (
    <details className="lab-category" id={id}>
      <summary>
        <span className="lab-category-copy">
          <span className="lab-category-title" id={`${id}-title`}>
            {title}
          </span>
          <span className="lab-category-brief">{brief}</span>
        </span>
        <ManualChevron />
      </summary>
      <fieldset className="lab-panel" aria-labelledby={`${id}-title`}>
        {children}
      </fieldset>
    </details>
  );
}

function ManualChevron() {
  return (
    <svg
      className="lab-category-chevron"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="m4 6 4 4 4-4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function openManualPanel(category?: "receipt" | "purchase") {
  const manual =
    document.querySelector<HTMLDetailsElement>("details#lab-manual");
  if (!manual) return null;
  manual.open = true;
  if (!category) return manual;
  const panel = manual.querySelector<HTMLDetailsElement>(
    `details#lab-manual-${category}`,
  );
  if (!panel) return manual;
  panel.open = true;
  return panel;
}

export function revealManualErrors(form: HTMLFormElement) {
  const manual = form.closest<HTMLDetailsElement>("details#lab-manual");
  if (manual) manual.open = true;
  const fields = form.querySelectorAll<HTMLElement>(
    "[aria-invalid='true'], .lab-error[tabindex='-1']",
  );
  for (const field of fields) {
    const category = field.closest("details");
    if (category) category.open = true;
  }
  fields.item(0)?.focus();
}

function errorAttrs(id: string, errors: DraftErrors, key = id, note?: string) {
  return {
    "aria-invalid": errors[key] ? true : undefined,
    "aria-describedby":
      [errors[key] ? `${id}-error` : undefined, note]
        .filter(Boolean)
        .join(" ") || undefined,
  };
}

function Field({
  id,
  label,
  error,
  note,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <div className="lab-field">
      <label htmlFor={id}>{label}</label>
      {children}
      {note && <small id={`${id}-note`}>{note}</small>}
      {error && (
        <small className="lab-error" id={`${id}-error`}>
          {error}
        </small>
      )}
    </div>
  );
}
