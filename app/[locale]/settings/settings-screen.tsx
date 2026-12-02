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

const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil";
const outline = "ft-glass rounded-2xl border p-4 sm:p-5";
const detail = "space-y-2 text-[length:var(--ft-type-body)] leading-relaxed";
const heading =
  "text-[length:var(--ft-type-section)] font-semibold leading-snug";
const button = `inline-flex min-h-11 items-center rounded-lg border border-soil/75 ps-4 pe-4 py-2 text-center text-[length:var(--ft-type-body)] font-medium disabled:cursor-not-allowed disabled:opacity-60 ${focus}`;
const danger = `${button} bg-[#e7c8b8] text-[#4d0e12] hover:bg-[#e8bcb0]`;
const errorText =
  "text-[length:var(--ft-type-body)] font-medium text-[#4d0e12]";
const link = `inline-flex min-h-11 items-center text-[length:var(--ft-type-body)] font-medium underline underline-offset-4 ${focus}`;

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
  const companyStatus = useRef<HTMLParagraphElement>(null);
  const busy =
    refreshing ||
    exportState === "exporting" ||
    deleteState === "companyDeleting";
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

  return (
    <main className="site-width ps-5 pe-5 py-8 sm:ps-8 sm:pe-8 sm:py-12">
      <div className="max-w-3xl space-y-4">
        <header className={`${outline} ${detail}`}>
          <h1 className="text-[length:var(--ft-type-title)] font-semibold leading-snug">
            {t("title")}
          </h1>
          <p>{t("description")}</p>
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
                <div className="ft-glass-inset space-y-2 rounded-xl border p-3">
                  <p>{t("exportHint")}</p>
                  <button
                    type="button"
                    className={`${button} bg-accent hover:bg-[#b7c9dc]`}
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
                <details className="ft-glass-inset rounded-xl border ps-3 pe-3">
                  <summary
                    className={`min-h-11 cursor-pointer content-center font-semibold text-[#4d0e12] ${focus}`}
                  >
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
                        className={`min-h-11 min-w-0 rounded-lg border border-[#6f5749] bg-[#e1d2c3] ps-3 pe-3 py-2 text-base ${focus}`}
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
          className={`${outline} ${detail}`}
          aria-labelledby="settings-account"
        >
          <h2 id="settings-account" className={heading}>
            {t("accountTitle")}
          </h2>
          {status && (
            <p className={errorText} role="alert">
              {t(accountStatuses[status])}
            </p>
          )}
          <details
            className="ft-glass-inset rounded-xl border ps-3 pe-3"
            open={status ? true : undefined}
          >
            <summary
              className={`min-h-11 cursor-pointer content-center font-semibold text-[#4d0e12] ${focus}`}
            >
              {t("accountDelete")}
            </summary>
            <form
              method="post"
              action="/api/account/delete"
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
                  className={`size-5 shrink-0 accent-soil ${focus}`}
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
          className={`${outline} ${detail}`}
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
