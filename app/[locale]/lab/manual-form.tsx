import { useTranslations } from "next-intl";
import type { FormEvent, ReactNode } from "react";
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

type Props = {
  snapshot: Snapshot;
  locale: AppLocale;
  draft: LabDraft;
  errors: DraftErrors;
  busy: boolean;
  confirmed: boolean;
  showSample?: boolean;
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
  onEdit,
  onConfirm,
  onRun,
}: Props) {
  const t = useTranslations("lab");
  const shared = useTranslations("data");
  const receipts = snapshot.transactions.filter(availableReceipt);
  const selectedReceipt = receipts.find(({ id }) => id === draft.receiptId);
  const edit = (change: Partial<LabDraft>) => onEdit({ ...draft, ...change });
  const emptyCost = (): CostDraft => ({
    id: crypto.randomUUID(),
    label: "",
    amount: "",
    month: 1,
  });
  const months = MONTHS.map((month) => (
    <option key={month} value={month}>
      {t("monthOption", {
        number: month,
        date: monthLabel(snapshot.asOfDate, month, locale),
      })}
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

  return (
    <form
      className="lab-card lab-form"
      noValidate
      onSubmit={onRun}
      aria-labelledby="lab-form-heading"
    >
      <fieldset disabled={busy} className="lab-form-body">
        <div className="lab-heading-row">
          <div>
            <h2 id="lab-form-heading" tabIndex={-1}>
              {t("form.title")}
            </h2>
            <p>{t("form.intro")}</p>
          </div>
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
        <fieldset className="lab-panel">
          <legend>{t("form.receipt")}</legend>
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
                        label: row.label,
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
            <p>{t("form.noReceipts")}</p>
          )}
        </fieldset>
        <fieldset className="lab-panel">
          <legend>{t("form.hiring")}</legend>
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
        </fieldset>
        <fieldset className="lab-panel">
          <legend>{t("form.purchase")}</legend>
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
              onClick={() => edit({ purchase: emptyCost() })}
            >
              {t("form.addPurchase")}
            </button>
          )}
        </fieldset>
        {snapshot.transactions.length > 0 && (
          <details className="lab-disclosure">
            <summary>{t("form.locks")}</summary>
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
          </details>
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
            <p className="lab-error" role="alert">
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
