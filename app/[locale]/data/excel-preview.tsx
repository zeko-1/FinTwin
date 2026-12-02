"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import type { AppLocale } from "@/app/locales";
import {
  excelColumns,
  type ExcelColumn,
} from "@/modules/inputs/excel-contract";
import { rowAmount } from "./draft";
import type { ReviewedExcelRow } from "./excel-review";
import { SelectField, TextField } from "./field";
import { editExcelRow, removeExcelRow, type WorkspaceStore } from "./workspace";

const choices: Partial<
  Record<
    ExcelColumn,
    readonly (
      "receipt" | "payment" | "none" | "monthly" | "fixed" | "flexible"
    )[]
  >
> = {
  direction: ["receipt", "payment"],
  recurrence: ["none", "monthly"],
  flexibility: ["fixed", "flexible"],
};

export function ExcelPreview({
  locale,
  store,
  fileName,
  rows,
  existing,
}: {
  locale: AppLocale;
  store: WorkspaceStore;
  fileName: string;
  rows: ReviewedExcelRow[];
  existing: number;
}) {
  const t = useTranslations("data");
  const [editing, setEditing] = useState<number | null>(null);
  const invalid = rows.filter(({ transaction }) => !transaction).length;
  const duplicates = rows.filter(({ duplicate }) => duplicate).length;
  const summary = t("excel.summary", { count: rows.length, existing });

  return (
    <section
      className="data-card data-transactions data-excel-review"
      aria-labelledby="excel-preview-heading"
    >
      <div className="data-section-head">
        <div>
          <h2 id="excel-preview-heading" tabIndex={-1}>
            {t("excel.preview")}
          </h2>
          <p className="data-excel-filename">
            <bdi>{fileName}</bdi>
          </p>
          <p role="status">{summary}</p>
        </div>
      </div>
      <p>{t("excel.notSaved")}</p>
      {duplicates > 0 && (
        <p className="data-notice data-notice-warning">
          {t("excel.duplicateHelp")}
        </p>
      )}
      {invalid > 0 && (
        <p className="data-notice data-notice-warning">
          {t("excel.fixRows", { count: invalid })}
        </p>
      )}
      {rows.length === 0 && <p role="status">{t("excel.noRows")}</p>}
      <ol className="data-excel-rows">
        {rows.map((row) => {
          const expanded = editing === row.number;
          const panel = `excel-fields-${row.number}`;
          const errorFor = (column: ExcelColumn) =>
            row.issues[column] === "missing"
              ? t("excel.required")
              : row.issues[column]
                ? t(`errors.${column}`)
                : undefined;
          return (
            <li
              key={row.number}
              className="data-excel-row"
              data-issue={!row.transaction ? "true" : undefined}
            >
              <div className="data-excel-row-head">
                <h3>{t("excel.row", { number: row.number })}</h3>
                <div className="data-excel-flags">
                  {!row.transaction && (
                    <span className="data-badge data-badge-warning">
                      {t("errors.row")}
                    </span>
                  )}
                  {row.duplicate && (
                    <span className="data-badge data-badge-warning">
                      {t("excel.duplicate")}
                    </span>
                  )}
                  {row.window && (
                    <span className="data-badge">
                      {t(`flags.${row.window}`)}
                    </span>
                  )}
                </div>
                <div className="data-excel-row-controls">
                  <button
                    type="button"
                    className="data-button data-quiet"
                    aria-expanded={expanded}
                    aria-controls={panel}
                    aria-label={t(
                      expanded
                        ? "actions.closeRowLabel"
                        : "actions.editRowLabel",
                      { number: row.number },
                    )}
                    onClick={() => setEditing(expanded ? null : row.number)}
                  >
                    {t(expanded ? "actions.done" : "actions.edit")}
                  </button>
                  <button
                    type="button"
                    className="data-button data-quiet data-danger"
                    aria-label={t("actions.removeRowLabel", {
                      number: row.number,
                    })}
                    onClick={() => removeExcelRow(store, row.number)}
                  >
                    {t("excel.remove")}
                  </button>
                </div>
              </div>
              <div id={panel}>
                {expanded ? (
                  <div className="data-editor">
                    {excelColumns.map((column) => {
                      const id = `excel-${row.number}-${column}`;
                      const value = row.values[column];
                      const change = (text: string) =>
                        editExcelRow(store, row.number, column, text);
                      const possible = choices[column];
                      if (possible) {
                        const options = possible.map((option) => ({
                          value: option as string,
                          label: t(`values.${option}`),
                        }));
                        if (!options.some((option) => option.value === value))
                          options.unshift({
                            value,
                            label: value || t("excel.chooseValue"),
                          });
                        return (
                          <SelectField
                            key={id}
                            id={id}
                            label={t(`fields.${column}`)}
                            value={value}
                            options={options}
                            error={errorFor(column)}
                            onChange={change}
                          />
                        );
                      }
                      return (
                        <TextField
                          key={id}
                          id={id}
                          label={t(`fields.${column}`)}
                          value={value}
                          error={errorFor(column)}
                          onChange={change}
                          numeric={column === "amount"}
                          ltr={
                            column === "dueDate" || column === "expectedDate"
                          }
                        />
                      );
                    })}
                  </div>
                ) : (
                  <dl className="data-excel-values">
                    {excelColumns.map((column) => {
                      const raw = row.values[column];
                      const option = choices[column]?.find(
                        (value) => value === raw,
                      );
                      const value = option
                        ? t(`values.${option}`)
                        : column === "expectedDate" && !raw && row.transaction
                          ? row.transaction.expectedDate
                          : column === "amount" && raw
                            ? rowAmount(raw, locale)
                            : raw;
                      const issue = errorFor(column);
                      return (
                        <div key={column}>
                          <dt>{t(`fields.${column}`)}</dt>
                          <dd>
                            <bdi>{value || t("emptyValue")}</bdi>
                          </dd>
                          {issue && (
                            <dd className="data-field-error">{issue}</dd>
                          )}
                        </div>
                      );
                    })}
                  </dl>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
