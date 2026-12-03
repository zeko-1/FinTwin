"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { AppLocale } from "@/app/locales";
import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import { storageForSession } from "@/modules/storage";
import { prepareDemoImport, type DemoImportPreview } from "./import-plan";
import "../settings/account-pages.css";

const companyNameLimit = 120;
const primary = "ft-account-button ft-account-primary";
const secondary = "ft-account-button";
const alert = "ft-account-note ft-account-error";

type ImportState =
  | {
      kind:
        | "idle"
        | "reading"
        | "empty"
        | "preview-error"
        | "import-error"
        | "done";
    }
  | { kind: "review" | "importing"; preview: DemoImportPreview };

type Props = {
  locale: AppLocale;
  company: { id: string; name: string } | null;
  status?: "invalid-company" | "company-error" | "created";
  createCompanyAction: (form: FormData) => Promise<void>;
  signOutAction: () => Promise<void>;
  importSnapshotsAction: (input: string) => Promise<boolean>;
};

export function OnboardingScreen({
  locale,
  company,
  status,
  createCompanyAction,
  signOutAction,
  importSnapshotsAction,
}: Props) {
  const t = useTranslations("onboarding");
  const [local, setLocal] = useState<ImportState>({ kind: "idle" });
  const previewButton = useRef<HTMLButtonElement>(null);
  const previewHeading = useRef<HTMLHeadingElement>(null);
  const dataLink = useRef<HTMLAnchorElement>(null);
  const restorePreviewFocus = useRef(false);
  const reading = local.kind === "reading";
  const importing = local.kind === "importing";
  const preview = local.kind === "review" || importing ? local.preview : null;
  const done = local.kind === "done";
  const importError = local.kind === "import-error";
  const invalidName = status === "invalid-company";
  const progress = reading
    ? t("readingLocal")
    : importing
      ? t("importing")
      : local.kind === "empty"
        ? t("noLocalData")
        : done
          ? t("importCompleted")
          : "";
  const counts = new Intl.NumberFormat(locale, { numberingSystem: "latn" });

  useEffect(() => {
    if (local.kind === "idle" && restorePreviewFocus.current) {
      restorePreviewFocus.current = false;
      previewButton.current?.focus();
    }
    if (local.kind === "empty" || local.kind === "preview-error")
      previewButton.current?.focus();
    if (local.kind === "review") previewHeading.current?.focus();
    if (local.kind === "done" || local.kind === "import-error")
      dataLink.current?.focus();
  }, [local.kind]);

  async function reviewLocalSnapshots() {
    if (reading || importing) return;
    setLocal({ kind: "reading" });
    try {
      const bundle = await storageForSession({ mode: "demo" }).exportCompany(
        DEMO_DISTRIBUTOR_SNAPSHOT.companyId,
      );
      const next = prepareDemoImport(bundle);
      setLocal(
        next.payload ? { kind: "review", preview: next } : { kind: "empty" },
      );
    } catch {
      setLocal({ kind: "preview-error" });
    }
  }

  async function importReviewedSnapshots() {
    if (local.kind !== "review" || !local.preview.payload) return;
    setLocal({ kind: "importing", preview: local.preview });
    try {
      const imported = await importSnapshotsAction(local.preview.payload);
      setLocal({ kind: imported ? "done" : "import-error" });
    } catch {
      setLocal({ kind: "import-error" });
    }
  }

  return (
    <main className="site-width ft-account-page">
      <section
        className="ft-stage ft-account-panel"
        aria-labelledby="onboarding-title"
      >
        <div className="ft-glass-inset ft-account-heading flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 break-words">
            <h1
              id="onboarding-title"
              className="text-[length:var(--ft-type-title)] font-semibold leading-snug"
            >
              {t(company ? "companyReady" : "createTitle")}
            </h1>
            <p className="mt-1 ft-account-muted">
              {company ? <bdi>{company.name}</bdi> : t("createIntro")}
            </p>
          </div>
          <form action={signOutAction}>
            <button type="submit" disabled={importing} className={secondary}>
              {t("signOut")}
            </button>
          </form>
        </div>
        {!company ? (
          <>
            {(invalidName || status === "company-error") && (
              <p id="onboarding-create-error" role="alert" className={alert}>
                {invalidName
                  ? t("invalidCompanyName", {
                      max: counts.format(companyNameLimit),
                    })
                  : t("companyError")}
              </p>
            )}
            <form
              action={createCompanyAction}
              className="ft-glass-inset ft-account-card grid gap-2"
            >
              <label htmlFor="onboarding-company-name" className="font-medium">
                {t("companyName")}
              </label>
              <input
                id="onboarding-company-name"
                name="companyName"
                required
                maxLength={companyNameLimit}
                dir="auto"
                autoComplete="organization"
                aria-invalid={invalidName || undefined}
                aria-describedby={
                  invalidName ? "onboarding-create-error" : undefined
                }
                className="ft-account-input w-full"
              />
              <button
                type="submit"
                className={`${primary} mt-2 justify-self-start`}
              >
                {t("createCompany")}
              </button>
            </form>
          </>
        ) : (
          <>
            {status === "created" && (
              <p role="status" className="ft-account-note">
                {t("companyCreated")}
              </p>
            )}
            {!done && !importError && (
              <p className="ft-account-muted">{t("firstSnapshotBody")}</p>
            )}
            <section
              className="ft-glass-inset ft-account-card grid gap-2"
              aria-labelledby="onboarding-import-title"
            >
              <h2
                id="onboarding-import-title"
                className="text-[length:var(--ft-type-section)] font-semibold leading-snug"
              >
                {t("importTitle")}
              </h2>
              <p className="ft-account-muted">{t("importDescription")}</p>
              <p className="ft-account-muted">{t("importScope")}</p>
              <p
                role="status"
                className={progress ? "ft-account-note" : "sr-only"}
              >
                {progress}
              </p>
              {local.kind === "preview-error" && (
                <p role="alert" className={alert}>
                  {t("previewError")}
                </p>
              )}
              {importError && (
                <p role="alert" className={alert}>
                  {t("importFailed")}
                </p>
              )}
              {preview ? (
                <div className="grid gap-3">
                  <h3
                    ref={previewHeading}
                    id="onboarding-preview-title"
                    tabIndex={-1}
                    className="text-[length:var(--ft-type-section)] font-semibold leading-snug"
                  >
                    {t("reviewTitle")}
                  </h3>
                  <table
                    className="w-full table-fixed border-collapse text-[length:var(--ft-type-caption)] tabular-nums"
                    aria-labelledby="onboarding-preview-title"
                  >
                    <thead>
                      <tr className="border-b border-soil/50">
                        <th scope="col" className="py-2 ps-1 pe-1 text-start">
                          {t("snapshotDate")}
                        </th>
                        <th scope="col" className="py-2 ps-1 pe-1 text-start">
                          {t("movementCount")}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.snapshots.map((snapshot, index) => (
                        <tr
                          key={`${snapshot.asOfDate}:${snapshot.createdAt}:${index}`}
                          className="border-b border-soil/30"
                        >
                          <td className="break-words py-2 ps-1 pe-1">
                            <time dateTime={snapshot.asOfDate}>
                              <bdi dir="ltr">{snapshot.asOfDate}</bdi>
                            </time>
                          </td>
                          <td className="py-2 ps-1 pe-1">
                            {counts.format(snapshot.transactionCount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className={primary}
                      disabled={importing}
                      onClick={() => void importReviewedSnapshots()}
                    >
                      {t(importing ? "importing" : "confirmImport")}
                    </button>
                    <button
                      type="button"
                      className={secondary}
                      disabled={importing}
                      onClick={() => {
                        restorePreviewFocus.current = true;
                        setLocal({ kind: "idle" });
                      }}
                    >
                      {t("cancelPreview")}
                    </button>
                  </div>
                </div>
              ) : !done && !importError ? (
                <button
                  type="button"
                  ref={previewButton}
                  className={`${secondary} justify-self-start`}
                  disabled={reading}
                  onClick={() => void reviewLocalSnapshots()}
                >
                  {t("previewLocal")}
                </button>
              ) : null}
            </section>
            {!importing && (
              <Link
                ref={dataLink}
                href={`/${locale}/data`}
                prefetch={false}
                className={`${preview ? secondary : primary} justify-self-start`}
              >
                {t(done || importError ? "continueData" : "skipImport")}
              </Link>
            )}
          </>
        )}
        <p className="text-[length:var(--ft-type-caption)] ft-account-muted">
          {t("fictionalOnly")}
        </p>
      </section>
    </main>
  );
}
