"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { AppLocale } from "@/app/locales";
import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import { storageForSession } from "@/modules/storage";
import { prepareDemoImport, type DemoImportPreview } from "./import-plan";

const companyNameLimit = 120;
const focus =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-soil";
const button = `inline-flex min-h-11 items-center justify-center rounded-lg border border-soil/75 py-2 ps-4 pe-4 text-center text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60 ${focus}`;
const primary = `${button} bg-accent hover:bg-[#b7c9dc]`;
const secondary = `${button} bg-[#ddcbba] hover:bg-[#e9dac8]`;
const alert =
  "rounded-lg border border-[#7c4338] bg-[#e7c8b8] p-3 text-sm text-[#4d0e12]";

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
    <main className="site-width grid gap-4 py-8 ps-5 pe-5 sm:py-12 sm:ps-8 sm:pe-8 md:grid-cols-6">
      <section
        className="grid min-w-0 gap-5 rounded-2xl border border-soil/40 bg-surface p-6 sm:p-8 md:col-span-4"
        aria-labelledby="onboarding-title"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 break-words">
            <h1
              id="onboarding-title"
              className="text-2xl font-bold leading-relaxed sm:text-3xl"
            >
              {t(company ? "companyReady" : "createTitle")}
            </h1>
            <p className="mt-1 text-sm leading-loose text-soil">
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
            <form action={createCompanyAction} className="grid gap-2">
              <label
                htmlFor="onboarding-company-name"
                className="text-sm font-semibold"
              >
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
                className={`min-h-11 w-full min-w-0 rounded-lg border border-[#6f5749] bg-[#e1d2c3] py-2 ps-3 pe-3 text-base ${focus}`}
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
              <p
                role="status"
                className="rounded-lg border border-soil/60 bg-[#c8ced3] p-3 text-sm"
              >
                {t("companyCreated")}
              </p>
            )}
            {!done && !importError && (
              <p className="text-sm leading-relaxed text-soil">
                {t("firstSnapshotBody")}
              </p>
            )}
            <section
              className="grid gap-3 rounded-xl border border-soil/45 bg-[#d7c8b9] p-4"
              aria-labelledby="onboarding-import-title"
            >
              <h2
                id="onboarding-import-title"
                className="text-lg font-semibold"
              >
                {t("importTitle")}
              </h2>
              <p className="text-sm leading-relaxed text-soil">
                {t("importDescription")}
              </p>
              <p className="text-sm leading-relaxed text-soil">
                {t("importScope")}
              </p>
              <p
                role="status"
                className={
                  progress
                    ? "rounded-lg border border-soil/60 bg-[#c8ced3] p-3 text-sm"
                    : "sr-only"
                }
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
                    className={`font-semibold ${focus}`}
                  >
                    {t("reviewTitle")}
                  </h3>
                  <table
                    className="w-full table-fixed border-collapse text-sm"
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
        <p className="text-sm leading-relaxed text-soil">
          {t("fictionalOnly")}
        </p>
      </section>
    </main>
  );
}
