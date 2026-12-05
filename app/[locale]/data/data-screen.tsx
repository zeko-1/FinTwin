"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import type { AppLocale } from "@/app/locales";
import type { DraftField } from "./draft";
import { ExcelPreview } from "./excel-preview";
import { reviewExcelRows } from "./excel-review";
import { ExcelSource } from "./excel-source";
import { TextField } from "./field";
import { WorkspaceSkeleton } from "../_components/workspace-skeleton";
import { DataIcon } from "./data-icon";
import { Transactions } from "./transactions";
import {
  cancelDraft,
  clearDemo,
  getWorkspaceStore,
  newWorkspaceStore,
  loadLatest,
  previewExcel,
  saveDraft,
  saveExcel,
  selectSource,
  updateField,
  type DataAccess,
} from "./workspace";

const summary = [
  { field: "openingCash", icon: "wallet" },
  { field: "reserve", icon: "layers" },
  { field: "asOfDate", icon: "calendar" },
] as const;

function focusField(id: DraftField) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

export function DataScreen({
  locale,
  access,
}: {
  locale: AppLocale;
  access?: DataAccess;
}) {
  const t = useTranslations("data");
  const onboarding = useTranslations("onboarding");
  const router = useRouter();
  const readOnly = !!access && !access.storage.saveSnapshot;
  const [store] = useState(access ? newWorkspaceStore : getWorkspaceStore);
  const [readingExcel, setReadingExcel] = useState(false);
  const excelTrigger = useRef<HTMLButtonElement>(null);
  const {
    phase,
    source,
    draft,
    excel,
    latest,
    openRow,
    errors,
    busy,
    confirmClear,
    notice,
  } = useStore(store);

  useEffect(() => {
    if (store.getState().phase === "idle") void loadLatest(store, access);
  }, [store, access]);

  if (phase === "idle" || phase === "loading")
    return <WorkspaceSkeleton surface="data" label={t("loading")} />;
  if (phase === "failed")
    return (
      <div className="data-card data-load-error">
        <p role="alert">{t("notices.loadFailed")}</p>
        <button
          className="data-button"
          type="button"
          onClick={() => void loadLatest(store, access)}
        >
          {t("actions.retry")}
        </button>
      </div>
    );

  const warning =
    notice === "invalid" || notice === "saveFailed" || notice === "clearFailed";
  const excelRows =
    excel && draft ? reviewExcelRows(excel.rows, draft.asOfDate, latest) : null;
  return (
    <>
      {readOnly && (
        <p className="data-card data-empty" role="status">
          {t("readOnly")}
        </p>
      )}
      {access && !latest && !readOnly && (
        <section
          className="data-card data-empty"
          aria-labelledby="first-snapshot"
        >
          <h2 id="first-snapshot" className="font-semibold">
            {onboarding("firstSnapshotTitle")}
          </h2>
          <p>{onboarding("firstSnapshotBody")}</p>
        </section>
      )}
      {!readOnly && (
        <div className="data-sources">
          {!access && (
            <button
              className="data-card data-source data-source-demo"
              type="button"
              disabled={busy || readingExcel}
              aria-pressed={source === "demo"}
              onClick={() => selectSource(store, "demo")}
            >
              <span className="data-source-icon">
                <DataIcon name="database" />
              </span>
              <span>
                <strong>{t("actions.loadDemo")}</strong>
                <span>{t("sources.demo")}</span>
              </span>
            </button>
          )}
          <ExcelSource
            active={source === "excel"}
            disabled={busy}
            triggerRef={excelTrigger}
            onReadingChange={setReadingExcel}
            onPreview={(name, rows) => previewExcel(store, name, rows)}
          />
          <button
            className="data-card data-source"
            type="button"
            disabled={busy || readingExcel}
            aria-pressed={source === "manual"}
            onClick={(event) => {
              selectSource(store, "manual");
              if (event.detail === 0) focusField("openingCash");
            }}
          >
            <span className="data-source-icon">
              <DataIcon name="pencil" />
            </span>
            <span>
              <strong>{t("actions.manual")}</strong>
              <span>{t("sources.manual")}</span>
            </span>
          </button>
        </div>
      )}

      {notice && (
        <p
          className={`data-notice${warning ? " data-notice-warning" : ""}`}
          role={warning ? "alert" : "status"}
        >
          {notice === "saved" && <DataIcon name="check" />}
          {t(`notices.${notice}`)}
        </p>
      )}
      {excel?.rebased && (
        <p
          id="excel-rebase-notice"
          className="data-notice data-notice-warning"
          role="alert"
          tabIndex={-1}
        >
          {t("notices.excelChanged")}
        </p>
      )}

      {draft ? (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (readOnly) return;
            void (
              excel ? saveExcel(store, access) : saveDraft(store, access)
            ).then(() => {
              const after = store.getState();
              if (after.notice === "saved")
                router.push(`/${locale}/dashboard?saved=1`);
              if (after.excel?.rebased && after.latest?.id !== latest?.id)
                requestAnimationFrame(() =>
                  document.getElementById("excel-rebase-notice")?.focus(),
                );
              if (after.notice === "invalid") {
                const validation = after.errors;
                const firstBad =
                  validation && !Object.keys(validation.fields).length
                    ? Object.keys(validation.rows)[0]
                    : null;
                if (firstBad) store.setState({ openRow: firstBad });
                requestAnimationFrame(() => {
                  document
                    .querySelector<HTMLElement>(
                      ".data-content [aria-invalid='true']",
                    )
                    ?.focus();
                });
              }
            });
          }}
        >
          <fieldset
            disabled={readOnly || busy || readingExcel}
            className="data-form"
          >
            <div className="data-summary">
              {summary.map(({ field, icon }) => (
                <div
                  key={field}
                  className={`data-card data-summary-card${field === "reserve" ? " data-reserve" : ""}`}
                >
                  <TextField
                    id={field}
                    label={t(`fields.${field}`)}
                    icon={<DataIcon name={icon} />}
                    value={draft[field]}
                    error={
                      errors?.fields[field] ? t(`errors.${field}`) : undefined
                    }
                    description={
                      excel?.rebased && excel.editedFields.includes(field)
                        ? t("notices.excelEditKept")
                        : undefined
                    }
                    onChange={(value) => updateField(store, field, value)}
                    numeric={field !== "asOfDate"}
                    ltr
                    placeholder={
                      field === "asOfDate" ? t("datePlaceholder") : undefined
                    }
                  />
                </div>
              ))}
            </div>
            {excel && excelRows ? (
              <ExcelPreview
                key={excel.fileName}
                fileName={excel.fileName}
                rows={excelRows}
                existing={latest?.transactions.length ?? 0}
                locale={locale}
                store={store}
              />
            ) : (
              <Transactions
                draft={draft}
                openRow={openRow}
                errors={errors}
                locale={locale}
                store={store}
              />
            )}
            <div className="data-form-actions">
              <button
                className="data-button data-primary"
                type="submit"
                disabled={
                  excelRows
                    ? excelRows.length === 0 ||
                      excelRows.some(({ transaction }) => !transaction)
                    : undefined
                }
              >
                <DataIcon name="check" />
                {t(busy ? "actions.saving" : "actions.confirm")}
              </button>
              <button
                className="data-button data-quiet"
                type="button"
                onClick={() => {
                  cancelDraft(store);
                  if (excel)
                    requestAnimationFrame(() => excelTrigger.current?.focus());
                }}
              >
                {t(excel ? "excel.cancel" : "actions.cancel")}
              </button>
            </div>
          </fieldset>
        </form>
      ) : !readOnly ? (
        <p className="data-card data-empty">{t("chooseSource")}</p>
      ) : null}

      <div className="data-footer">
        <div className="data-excel-template">
          <a
            className="data-button data-quiet"
            href="/fintwin-excel-template.xlsx"
            download
          >
            {t("excel.template")}
          </a>
          <details className="data-template-help">
            <summary>{t("excel.templateGuide")}</summary>
            <p>{t("excel.templateHelp")}</p>
          </details>
        </div>
        <p>{access ? onboarding("companyStorage") : t("storageNote")}</p>
        {!access && latest && !confirmClear && (
          <button
            className="data-button data-quiet data-danger"
            type="button"
            disabled={busy || readingExcel}
            onClick={() => store.setState({ confirmClear: true })}
          >
            {t("actions.clear")}
          </button>
        )}
      </div>
      {!access && confirmClear && (
        <section
          aria-labelledby="clear-heading"
          className="data-card data-confirm-clear"
        >
          <h2 id="clear-heading">{t("clear.title")}</h2>
          <p>{t("clear.description")}</p>
          <div className="data-form-actions">
            <button
              className="data-button data-danger"
              type="button"
              disabled={busy || readingExcel}
              onClick={() => void clearDemo(store)}
            >
              {t("actions.confirmClear")}
            </button>
            <button
              className="data-button data-quiet"
              type="button"
              disabled={busy || readingExcel}
              onClick={() => store.setState({ confirmClear: false })}
            >
              {t("actions.cancelClear")}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
