import { useTranslations } from "next-intl";
import type { AppLocale } from "@/app/locales";
import {
  rowAmount,
  rowWindow,
  type Draft,
  type DraftErrors,
  type DraftRow,
  type RowField,
} from "./draft";
import { SelectField, TextField } from "./field";
import { DataIcon } from "./data-icon";
import { addRow, removeRow, updateRow, type WorkspaceStore } from "./workspace";

const demoCategories = new Set(["sales", "payroll", "suppliers", "operations"]);

function focusRow(id: string) {
  requestAnimationFrame(() => document.getElementById(`${id}-label`)?.focus());
}

function RowEditor({
  row,
  store,
  errors,
}: {
  row: DraftRow;
  store: WorkspaceStore;
  errors?: Record<string, true>;
}) {
  const t = useTranslations("data");
  const fields = [
    "label",
    "category",
    "amount",
    "dueDate",
    "expectedDate",
  ] as const;
  const selects = {
    direction: ["receipt", "payment"],
    recurrence: ["none", "monthly"],
    flexibility: ["fixed", "flexible"],
    status: ["confirmed", "assumed"],
  } as const;
  const label = (field: RowField) => t(`fields.${field}`);
  const error = (field: RowField) =>
    errors?.[field] ? t(`errors.${field}`) : undefined;

  return (
    <div id={`${row.id}-editor`} className="data-editor">
      {fields.map((field) => (
        <TextField
          key={field}
          id={`${row.id}-${field}`}
          label={label(field)}
          error={error(field)}
          value={row[field]}
          onChange={(value) => updateRow(store, row.id, field, value)}
          numeric={field === "amount"}
          ltr={field === "dueDate" || field === "expectedDate"}
          placeholder={
            field === "dueDate" || field === "expectedDate"
              ? t("datePlaceholder")
              : undefined
          }
        />
      ))}
      {(Object.keys(selects) as (keyof typeof selects)[]).map((field) => (
        <SelectField
          key={field}
          id={`${row.id}-${field}`}
          label={label(field)}
          error={error(field)}
          value={row[field]}
          onChange={(value) => updateRow(store, row.id, field, value)}
          options={selects[field].map((value) => ({
            value,
            label: t(`values.${value}`),
          }))}
        />
      ))}
    </div>
  );
}

export function Transactions({
  draft,
  openRow,
  errors,
  locale,
  store,
}: {
  draft: Draft;
  openRow: string | null;
  errors: DraftErrors | null;
  locale: AppLocale;
  store: WorkspaceStore;
}) {
  const t = useTranslations("data");
  return (
    <section
      className="data-card data-transactions"
      aria-labelledby="transaction-heading"
    >
      <div className="data-section-head">
        <div>
          <h2 id="transaction-heading">{t("transactions.title")}</h2>
          <p>{t("transactions.description")}</p>
        </div>
        <button
          className="data-button"
          type="button"
          onClick={() => {
            addRow(store);
            const id = store.getState().openRow;
            if (id) focusRow(id);
          }}
        >
          <DataIcon name="plus" />
          {t("actions.add")}
        </button>
      </div>
      {draft.rows.length === 0 ? (
        <p className="data-empty">{t("transactions.empty")}</p>
      ) : (
        <>
          <div className="data-grid-row data-grid-head" aria-hidden="true">
            {(
              ["operation", "amount", "date", "status", "controls"] as const
            ).map((column) => (
              <span key={column}>{t(`columns.${column}`)}</span>
            ))}
          </div>
          <ul className="data-rows">
            {draft.rows.map((row, index) => {
              const expanded = openRow === row.id;
              const rowErrors = errors?.rows[row.id];
              const invalid = Boolean(
                rowErrors && Object.keys(rowErrors).length,
              );
              const flag = rowWindow(draft.asOfDate, row);
              const number = String(index + 1);
              return (
                <li
                  key={row.id}
                  className="data-row"
                  data-invalid={invalid ? "true" : undefined}
                >
                  <div className="data-grid-row">
                    <div className="data-operation">
                      <strong dir="auto">
                        {row.label || t("transactions.untitled")}
                      </strong>
                      <span>
                        {t(`values.${row.direction}`)}
                        {row.category && (
                          <>
                            {" "}
                            ·{" "}
                            <bdi>
                              {demoCategories.has(row.category)
                                ? t(`categories.${row.category}`)
                                : row.category}
                            </bdi>
                          </>
                        )}
                      </span>
                      {invalid && (
                        <span className="data-badge data-badge-warning">
                          {t("errors.row")}
                        </span>
                      )}
                    </div>
                    <div className="data-amount">
                      <span className="data-mobile-label">
                        {t("columns.amount")}
                      </span>
                      <bdi dir="ltr">
                        {row.amount
                          ? rowAmount(row.amount, locale)
                          : t("emptyValue")}
                      </bdi>
                    </div>
                    <div className="data-timing">
                      <span className="data-mobile-label">
                        {t("columns.date")}
                      </span>
                      <bdi dir="ltr">
                        {row.expectedDate || row.dueDate || t("emptyValue")}
                      </bdi>
                      {flag && (
                        <span className="data-badge data-badge-warning">
                          {t(`flags.${flag}`)}
                        </span>
                      )}
                    </div>
                    <div className="data-row-state">
                      <span className="data-badge">
                        {t(`values.${row.status}`)}
                      </span>
                      <span className="data-row-flexibility">
                        {t(`values.${row.flexibility}`)}
                      </span>
                    </div>
                    <div className="data-row-actions">
                      <button
                        className="data-button data-quiet"
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={
                          expanded ? `${row.id}-editor` : undefined
                        }
                        aria-label={t(
                          expanded
                            ? "actions.closeRowLabel"
                            : "actions.editRowLabel",
                          { number },
                        )}
                        onClick={() => {
                          store.setState({ openRow: expanded ? null : row.id });
                          if (!expanded) focusRow(row.id);
                        }}
                      >
                        {t(expanded ? "actions.done" : "actions.edit")}
                      </button>
                      <button
                        className="data-button data-quiet data-icon-button"
                        type="button"
                        aria-label={t("actions.removeRowLabel", { number })}
                        title={t("actions.remove")}
                        onClick={() => removeRow(store, row.id)}
                      >
                        <DataIcon name="trash" />
                      </button>
                    </div>
                  </div>
                  {expanded && (
                    <RowEditor row={row} store={store} errors={rowErrors} />
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
