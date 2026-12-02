"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";
import { useStore } from "zustand";
import type { AppLocale } from "@/app/locales";
import { formatSar, halalasToSar } from "@/modules/cash-engine/money";
import { LabComparison } from "@/modules/cash-lab/comparison";
import { NextStepCard } from "@/modules/cash-lab/next-step-card";
import type { Snapshot } from "@/modules/schemas";
import { storageForSession } from "@/modules/storage";
import { monthLabel } from "../dashboard/labels";
import { ReportDownload } from "../report-download";
import { ReportPlanStats } from "../report-plan-stats";
import { parseDraft, receiptFields, type LabDraft } from "./draft";
import { ManualForm } from "./manual-form";
import { loadLabSnapshot, runLabPreview } from "./preview";
import { SaveDecision } from "./save-decision";
import { TwinPanel } from "./twin-panel";
import { editDraft, getLabWorkspace, newWorkspace } from "./workspace";

type Load =
  | { kind: "loading" | "empty" | "error" }
  | { kind: "ready"; snapshot: Snapshot };

export function LabScreen({
  locale,
  receiptId,
}: {
  locale: AppLocale;
  receiptId: string | null;
}) {
  const t = useTranslations("lab");
  const shared = useTranslations("data");
  const report = useTranslations("report");
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [store] = useState(getLabWorkspace);
  const workspace = useStore(store);

  useEffect(() => {
    let current = true;
    loadLabSnapshot(storageForSession({ mode: "demo" })).then(
      (snapshot) => {
        if (!current) return;
        if (!snapshot) {
          store.setState(newWorkspace());
          setState({ kind: "empty" });
          return;
        }
        if (store.getState().snapshotId !== snapshot.id)
          store.setState(newWorkspace(snapshot.id));
        if (receiptId && store.getState().receiptRequest !== receiptId) {
          const fields = receiptFields(snapshot, receiptId);
          if (fields.receiptId) {
            editDraft(store, { ...store.getState().draft, ...fields });
            store.setState({ receiptRequest: receiptId });
          }
        }
        setState({ kind: "ready", snapshot });
      },
      () => {
        if (current) setState({ kind: "error" });
      },
    );
    return () => {
      current = false;
    };
  }, [attempt, receiptId, store]);

  if (state.kind !== "ready")
    return (
      <section className="lab-card lab-state">
        {state.kind === "loading" && <p role="status">{shared("loading")}</p>}
        {state.kind === "empty" && (
          <>
            <h2>{t("emptyTitle")}</h2>
            <p>{t("emptyBody")}</p>
            <Link className="lab-button lab-primary" href={`/${locale}/data`}>
              {t("openData")}
            </Link>
          </>
        )}
        {state.kind === "error" && (
          <>
            <p role="alert">{shared("notices.loadFailed")}</p>
            <button
              className="lab-button lab-primary"
              type="button"
              onClick={() => {
                setState({ kind: "loading" });
                setAttempt((prior) => prior + 1);
              }}
            >
              {shared("actions.retry")}
            </button>
          </>
        )}
      </section>
    );

  const { snapshot } = state;
  const {
    draft,
    errors,
    confirmed,
    busy,
    failed,
    run,
    dirty,
    month,
    comparisonMode,
    alternative,
  } = workspace;
  const money = (value: number) => formatSar(value, locale);
  const compact = new Intl.NumberFormat(locale, {
    notation: "compact",
    numberingSystem: "latn",
    maximumFractionDigits: 1,
  });
  const reserve = run?.explanationFacts.reserveHalalas;

  async function runConfirmedDraft(approved: LabDraft, form?: HTMLFormElement) {
    const active = store.getState();
    if (!active.confirmed || active.busy || active.snapshotId !== snapshot.id)
      return;
    if (active.draft !== approved) return;
    const result = parseDraft(approved, snapshot);
    if (result.errors) {
      store.setState({ errors: result.errors, failed: false });
      requestAnimationFrame(() =>
        form?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus(),
      );
      return;
    }
    store.setState({ busy: true, errors: {}, failed: false });
    try {
      const stored = await runLabPreview(
        storageForSession({ mode: "demo" }),
        snapshot,
        result.overrides,
      );
      if (store.getState().snapshotId !== snapshot.id) return;
      store.setState({
        run: stored,
        busy: false,
        dirty: store.getState().draft !== active.draft,
        month: 1,
        comparisonMode: "minimum",
        alternative:
          stored.recommended?.movableMonth ??
          stored.options[0]?.movableMonth ??
          null,
      });
      requestAnimationFrame(() => {
        const heading = document.getElementById("lab-result-heading");
        heading?.focus({ preventScroll: true });
        heading?.scrollIntoView({ block: "start" });
      });
    } catch {
      if (store.getState().snapshotId === snapshot.id)
        store.setState({ failed: true, busy: false });
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runConfirmedDraft(store.getState().draft, event.currentTarget);
  }

  function reviewPurchase(value: number) {
    const active = store.getState();
    if (
      !run ||
      active.run?.id !== run.id ||
      active.dirty ||
      active.busy ||
      !active.draft.movable ||
      !active.draft.purchase ||
      !run.options.some(({ movableMonth }) => movableMonth === value)
    )
      return;
    editDraft(store, {
      ...active.draft,
      purchase: { ...active.draft.purchase, month: value },
    });
    const heading = document.getElementById("lab-form-heading");
    heading?.focus({ preventScroll: true });
    heading?.scrollIntoView({ block: "start" });
  }

  return (
    <div className="lab-flow">
      <TwinPanel
        {...{ locale, snapshot, store, busy, money }}
        onConfirm={(reviewed) => {
          const active = store.getState();
          if (active.busy || active.snapshotId !== snapshot.id) return;
          editDraft(store, reviewed);
          store.setState({ confirmed: true });
          void runConfirmedDraft(reviewed);
        }}
      />
      <ManualForm
        {...{ snapshot, locale, draft, errors, busy, confirmed }}
        onEdit={(next) => editDraft(store, next)}
        onConfirm={(value) => store.setState({ confirmed: value })}
        onRun={submit}
      />
      {failed && (
        <p className="lab-run-notice lab-error" role="alert">
          {t("runFailed")}
        </p>
      )}
      {run && typeof reserve === "number" && (
        <div className="lab-run" key={run.id}>
          {dirty && (
            <p className="lab-run-notice" role="status">
              {t("previousRun")}
            </p>
          )}
          <LabComparison
            run={run}
            month={month}
            mode={comparisonMode}
            optionMonth={alternative}
            money={money}
            rtl={locale === "ar"}
            label={(offset) => monthLabel(snapshot.asOfDate, offset, locale)}
            formatAxis={(value) =>
              Number.isSafeInteger(value)
                ? compact.format(halalasToSar(value))
                : ""
            }
            chooseMonth={(value) =>
              store.setState({ month: value, comparisonMode: "month" })
            }
            chooseMinimum={() => store.setState({ comparisonMode: "minimum" })}
            chooseAlternative={(value) =>
              store.setState({ alternative: value })
            }
            reviewAlternative={
              !dirty && !busy && draft.movable ? reviewPurchase : undefined
            }
          />
          <NextStepCard run={run} money={money} />
          <section className="lab-card" aria-labelledby="lab-report-heading">
            <h2 id="lab-report-heading">{report("title")}</h2>
            <ReportPlanStats run={run} locale={locale} />
            <ReportDownload
              key={run.id}
              locale={locale}
              runId={run.id}
              from="lab"
            />
          </section>
          <SaveDecision locale={locale} runId={run.id} />
        </div>
      )}
    </div>
  );
}
