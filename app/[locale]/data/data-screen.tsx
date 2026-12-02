"use client";

import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useStore } from "zustand";
import type { AppLocale } from "@/app/locales";
import type { DraftField } from "./draft";
import { TextField } from "./field";
import { DataIcon } from "./data-icon";
import { Transactions } from "./transactions";
import {
  cancelDraft,
  clearDemo,
  getWorkspaceStore,
  loadLatest,
  saveDraft,
  selectSource,
  updateField,
} from "./workspace";

const summary = [
  { field: "openingCash", icon: "wallet" },
  { field: "reserve", icon: "layers" },
  { field: "asOfDate", icon: "calendar" },
] as const;

function focusField(id: DraftField) {
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

export function DataScreen({ locale }: { locale: AppLocale }) {
  const t = useTranslations("data");
  const router = useRouter();
  const [store] = useState(getWorkspaceStore);
  const {
    phase,
    source,
    draft,
    latest,
    openRow,
    errors,
    busy,
    confirmClear,
    notice,
  } = useStore(store);

  useEffect(() => {
    if (store.getState().phase === "idle") void loadLatest(store);
  }, [store]);

  if (phase === "idle" || phase === "loading")
    return (
      <p className="data-card data-empty" role="status">
        {t("loading")}
      </p>
    );
  if (phase === "failed")
    return (
      <div className="data-card data-load-error">
        <p role="alert">{t("notices.loadFailed")}</p>
        <button
          className="data-button"
          type="button"
          onClick={() => void loadLatest(store)}
        >
          {t("actions.retry")}
        </button>
      </div>
    );

  const warning =
    notice === "invalid" || notice === "saveFailed" || notice === "clearFailed";
  return (
    <>
      <div className="data-sources">
        <button
          className="data-card data-source data-source-demo"
          type="button"
          disabled={busy}
          aria-pressed={source === "demo"}
          onClick={() => {
            selectSource(store, "demo");
            focusField("openingCash");
          }}
        >
          <span className="data-source-icon">
            <DataIcon name="database" />
          </span>
          <span>
            <strong>{t("actions.loadDemo")}</strong>
            <span>{t("sources.demo")}</span>
          </span>
        </button>
        <button
          className="data-card data-source"
          type="button"
          disabled={busy}
          aria-pressed={source === "manual"}
          onClick={() => {
            selectSource(store, "manual");
            focusField("openingCash");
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

      {notice && (
        <p
          className={`data-notice${warning ? " data-notice-warning" : ""}`}
          role={warning ? "alert" : "status"}
        >
          {notice === "saved" && <DataIcon name="check" />}
          {t(`notices.${notice}`)}
        </p>
      )}

      {draft ? (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void saveDraft(store).then(() => {
              const outcome = store.getState().notice;
              if (outcome === "saved")
                router.push(`/${locale}/dashboard?saved=1`);
              if (outcome === "invalid")
                requestAnimationFrame(() => {
                  document
                    .querySelector<HTMLElement>(
                      ".data-content [aria-invalid='true']",
                    )
                    ?.focus();
                });
            });
          }}
        >
          <fieldset disabled={busy} className="data-form">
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
            <Transactions
              draft={draft}
              openRow={openRow}
              errors={errors}
              locale={locale}
              store={store}
            />
            <div className="data-form-actions">
              <button className="data-button data-primary" type="submit">
                <DataIcon name="check" />
                {t(busy ? "actions.saving" : "actions.confirm")}
              </button>
              <button
                className="data-button data-quiet"
                type="button"
                onClick={() => cancelDraft(store)}
              >
                {t("actions.cancel")}
              </button>
            </div>
          </fieldset>
        </form>
      ) : (
        <p className="data-card data-empty">{t("chooseSource")}</p>
      )}

      <div className="data-footer">
        <p>{t("storageNote")}</p>
        {latest && !confirmClear && (
          <button
            className="data-button data-quiet data-danger"
            type="button"
            disabled={busy}
            onClick={() => store.setState({ confirmClear: true })}
          >
            {t("actions.clear")}
          </button>
        )}
      </div>
      {confirmClear && (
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
              disabled={busy}
              onClick={() => void clearDemo(store)}
            >
              {t("actions.confirmClear")}
            </button>
            <button
              className="data-button data-quiet"
              type="button"
              disabled={busy}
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
