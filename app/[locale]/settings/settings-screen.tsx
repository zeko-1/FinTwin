"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type FormEvent,
} from "react";
import type { AppLocale } from "@/app/locales";
import { downloadCompanyJson } from "./company-download";
import { MembersPanel, type MemberManagement } from "./members-panel";
import { WorkspacePicker, type WorkspaceSelection } from "./workspace-picker";
import "./account-pages.css";

const accountStatuses = {
  "account-invalid": "accountStatus.invalid",
  "account-unavailable": "accountStatus.unavailable",
  "transfer-required": "accountStatus.transferRequired",
} as const;

type Failure = { ok: false; error: "invalid" | "denied" | "unavailable" };
type Props = {
  locale: AppLocale;
  company: { name: string; role: "owner" | "editor" | "viewer" } | null;
  status?: keyof typeof accountStatuses;
  exportCompanyAction?: () => Promise<{ ok: true; json: string } | Failure>;
  deleteCompanyAction?: (
    confirmation: string,
  ) => Promise<{ ok: true } | Failure>;
  memberManagement?: MemberManagement;
  workspaceSelection?: WorkspaceSelection;
};

const outline = "ft-glass-inset ft-account-card";
const detail = "space-y-2 text-[length:var(--ft-type-body)] leading-relaxed";
const heading =
  "text-[length:var(--ft-type-section)] font-semibold leading-snug";
const danger = "ft-account-button ft-account-danger";
const errorText = "ft-account-error font-medium";
const link = "ft-account-link";

export function SettingsScreen({
  locale,
  company,
  status,
  exportCompanyAction,
  deleteCompanyAction,
  memberManagement,
  workspaceSelection,
}: Props) {
  const t = useTranslations("settings");
  const router = useRouter();
  const [refreshing, refresh] = useTransition();
  const [exportState, setExportState] = useState<
    "idle" | "exporting" | "downloadStarted" | "exportDenied" | "exportFailed"
  >("idle");
  const [deleteState, setDeleteState] = useState<
    | "idle"
    | "companyDeleting"
    | "companyDeleted"
    | "companyNameMismatch"
    | "companyDeleteDenied"
    | "companyDeleteFailed"
  >("idle");
  const [accountDelete, setAccountDelete] = useState<
    "idle" | "pending" | "error"
  >("idle");
  const companyStatus = useRef<HTMLParagraphElement>(null);
  const busy =
    refreshing ||
    exportState === "exporting" ||
    deleteState === "companyDeleting" ||
    accountDelete === "pending";
  const mismatch = deleteState === "companyNameMismatch";
  const deleteError =
    mismatch ||
    deleteState === "companyDeleteDenied" ||
    deleteState === "companyDeleteFailed";

  useEffect(() => {
    if (deleteState === "companyDeleted") companyStatus.current?.focus();
  }, [deleteState]);

  async function exportData() {
    if (!exportCompanyAction || busy) return;
    setExportState("exporting");
    try {
      const result = await exportCompanyAction();
      if (!result.ok) {
        setExportState(
          result.error === "denied" ? "exportDenied" : "exportFailed",
        );
        return;
      }
      downloadCompanyJson(result.json);
      setExportState("downloadStarted");
    } catch {
      setExportState("exportFailed");
    }
  }

  async function deleteCompany(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!deleteCompanyAction || company?.role !== "owner" || busy) return;
    const form = event.currentTarget;
    const confirmation = new FormData(form).get("confirmation");
    if (typeof confirmation !== "string") return;
    setDeleteState("companyDeleting");
    try {
      const result = await deleteCompanyAction(confirmation);
      if (!result.ok) {
        setDeleteState(
          result.error === "invalid"
            ? "companyNameMismatch"
            : result.error === "denied"
              ? "companyDeleteDenied"
              : "companyDeleteFailed",
        );
        return;
      }
      form.reset();
      const disclosure = form.closest("details");
      if (disclosure) disclosure.open = false;
      setExportState("idle");
      setDeleteState("companyDeleted");
      refresh(() => router.refresh());
    } catch {
      setDeleteState("companyDeleteFailed");
    }
  }

  async function deleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const body = new URLSearchParams({ locale });
    if (form.get("confirmed") === "yes") body.set("confirmed", "yes");
    setAccountDelete("pending");
    try {
      // A native form navigation can send Origin: null under no-referrer.
      // Use a same-origin fetch so the API can keep its exact Origin check.
      const response = await fetch("/api/account/delete", {
        method: "POST",
        mode: "same-origin",
        referrerPolicy: "same-origin",
        body,
      });
      const destination = new URL(response.url, location.origin);
      if (
        response.redirected &&
        destination.origin === location.origin &&
        (destination.pathname === `/${locale}/login` ||
          destination.pathname === `/${locale}/settings`)
      ) {
        location.assign(destination.href);
        return;
      }
    } catch {
      // Do not surface response details from a destructive endpoint.
    }
    setAccountDelete("error");
  }

  return (
    <main className="site-width ft-account-page ft-account-page--wide">
      <div className="ft-stage ft-account-panel ft-settings-layout">
        <header className={`ft-glass-inset ft-account-heading ${detail}`}>
          <h1 className="text-[length:var(--ft-type-title)] font-semibold leading-snug">
            {t("title")}
          </h1>
          <p className="ft-account-muted">{t("description")}</p>
          <div className="flex flex-wrap gap-x-4">
            <Link className={link} href={`/${locale}/login`}>
              {t("openAccount")}
            </Link>
            {company && (
              <Link className={link} href={`/${locale}/data`}>
                {t("openData")}
              </Link>
            )}
          </div>
        </header>

        {workspaceSelection && workspaceSelection.companies.length > 1 && (
          <WorkspacePicker
            key={workspaceSelection.currentId}
            selection={workspaceSelection}
            disabled={busy}
          />
        )}

        <section
          className={`${outline} ${detail}`}
          aria-labelledby="settings-company"
        >
          <h2 id="settings-company" className={heading}>
            {t("companyTitle")}
          </h2>
          <p
            ref={companyStatus}
            role="status"
            tabIndex={-1}
            className="font-medium empty:hidden"
          >
            {deleteState === "companyDeleted" && t("companyDeleted")}
          </p>
          {!company ? (
            <p>{t("noCompany")}</p>
          ) : (
            <>
              <p className="break-words font-semibold">
                <bdi>{company.name}</bdi>
              </p>
              <dl className="flex flex-wrap gap-x-2">
                <dt>{t("yourRole")}</dt>
                <dd className="font-semibold">{t(`roles.${company.role}`)}</dd>
              </dl>
              {exportCompanyAction && (
                <div className="ft-glass-inset ft-account-inset space-y-2">
                  <p>{t("exportHint")}</p>
                  <button
                    type="button"
                    className="ft-account-button ft-account-primary"
                    disabled={busy}
                    onClick={() => void exportData()}
                  >
                    {t("exportButton")}
                  </button>
                  <p role="status" className="empty:hidden">
                    {(exportState === "exporting" ||
                      exportState === "downloadStarted") &&
                      t(exportState)}
                  </p>
                  {(exportState === "exportDenied" ||
                    exportState === "exportFailed") && (
                    <p role="alert" className={errorText}>
                      {t(exportState)}
                    </p>
                  )}
                </div>
              )}
              {company.role === "owner" && deleteCompanyAction && (
                <details className="ft-glass-inset ft-account-inset ft-account-disclosure">
                  <summary className="ft-account-error">
                    {t("companyDelete")}
                  </summary>
                  <form
                    method="post"
                    className="space-y-2 pb-3"
                    onSubmit={deleteCompany}
                  >
                    <p>{t("companyDeleteHint")}</p>
                    <div className="grid max-w-md gap-1">
                      <label
                        className="font-semibold"
                        htmlFor="company-delete-confirmation"
                      >
                        {t("companyConfirmation")}
                      </label>
                      <p id="company-delete-name" className="break-words">
                        <bdi>{company.name}</bdi>
                      </p>
                      <input
                        id="company-delete-confirmation"
                        name="confirmation"
                        type="text"
                        dir="auto"
                        autoComplete="off"
                        autoCapitalize="none"
                        spellCheck={false}
                        required
                        disabled={busy}
                        maxLength={120}
                        aria-describedby={
                          mismatch
                            ? "company-delete-name company-delete-error"
                            : "company-delete-name"
                        }
                        aria-invalid={mismatch || undefined}
                        className="ft-account-input"
                      />
                    </div>
                    {deleteError && (
                      <p
                        id="company-delete-error"
                        className={errorText}
                        role="alert"
                      >
                        {t(deleteState)}
                      </p>
                    )}
                    <button type="submit" className={danger} disabled={busy}>
                      {t("companyConfirm")}
                    </button>
                    <p role="status" className="empty:hidden">
                      {deleteState === "companyDeleting" &&
                        t("companyDeleting")}
                    </p>
                  </form>
                </details>
              )}
            </>
          )}
        </section>

        {company && memberManagement && (
          <MembersPanel
            key={`${memberManagement.companyId}:${memberManagement.actorId}`}
            management={memberManagement}
            canManage={company.role === "owner"}
            disabled={busy}
          />
        )}

        <section
          className={`${outline} ${detail} ft-settings-side`}
          aria-labelledby="settings-account"
        >
          <h2 id="settings-account" className={heading}>
            {t("accountTitle")}
          </h2>
          {(status || accountDelete === "error") && (
            <p className={errorText} role="alert">
              {t(status ? accountStatuses[status] : "accountStatus.unavailable")}
            </p>
          )}
          <details
            className="ft-glass-inset ft-account-inset ft-account-disclosure"
            open={status ? true : undefined}
          >
            <summary className="ft-account-error">{t("accountDelete")}</summary>
            <form
              method="post"
              action="/api/account/delete"
              onSubmit={deleteAccount}
              className="space-y-2 pb-3"
            >
              <input type="hidden" name="locale" value={locale} />
              <p>{t("accountDeleteHint")}</p>
              <p>{t("accountOwnerHint")}</p>
              <label className="flex min-h-11 max-w-fit cursor-pointer items-center gap-3 font-semibold">
                <input
                  type="checkbox"
                  name="confirmed"
                  value="yes"
                  required
                  className="ft-account-check size-5 shrink-0"
                />
                {t("accountConfirmation")}
              </label>
              <button type="submit" className={danger} disabled={busy}>
                {t("accountConfirm")}
              </button>
            </form>
          </details>
        </section>

        <section
          className={`${outline} ${detail} ft-settings-side`}
          aria-labelledby="settings-legal"
        >
          <h2 id="settings-legal" className={heading}>
            {t("legalTitle")}
          </h2>
          <p>{t("legalHint")}</p>
          <div className="flex flex-wrap gap-x-4">
            <Link className={link} href={`/${locale}/legal/privacy`}>
              {t("privacyLink")}
            </Link>
            <Link className={link} href={`/${locale}/legal/terms`}>
              {t("termsLink")}
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}
