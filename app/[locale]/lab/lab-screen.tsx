"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useState, type FormEvent } from "react";
import { useStore } from "zustand";
import type { AppLocale } from "@/app/locales";
import { formatSar, halalasToSar } from "@/modules/cash-engine/money";
import { LabComparison } from "@/modules/cash-lab/comparison";
import type { Snapshot } from "@/modules/schemas";
import { storageForSession, type StorageAdapter } from "@/modules/storage";
import {
  packRunForWrite,
  type RunPayload,
} from "@/modules/storage/run-payload";
import { monthLabel } from "../dashboard/labels";
import {
  emptyCostDraft,
  parseDraft,
  receiptFields,
  type LabDraft,
} from "./draft";
import { WorkspaceSkeleton } from "../_components/workspace-skeleton";
import { DataIcon } from "../data/data-icon";
import { ManualForm, openManualPanel } from "./manual-form";
import {
  loadLabSnapshot,
  runLabPreview,
  type LabPreviewStorage,
} from "./preview";
import { LabResultSummary } from "./result-summary";
import { SaveDecision } from "./save-decision";
import { openTwinPurchaseAmount, TwinPanel } from "./twin-panel";
import {
  createLabWorkspace,
  editDraft,
  getLabWorkspace,
  newWorkspace,
} from "./workspace";

type Load =
  | { kind: "loading" | "empty" | "error" }
  | { kind: "ready"; snapshot: Snapshot };

type AiNoticeAccess = {
  aiNoticeAccepted: boolean;
  acceptAiNotice: () => Promise<boolean>;
};

export type SignedLabAccess = AiNoticeAccess & {
  companyId: string;
  storage: Omit<LabPreviewStorage, "saveRun"> &
    Pick<StorageAdapter, "listSnapshots"> & {
      saveRun: (payload: RunPayload) => Promise<void>;
    };
  saveDecision: (
    runId: string,
  ) => Promise<{ scenarioId: string; runId: string }>;
};

const demoStorage = storageForSession({ mode: "demo" });

export function LabScreen({
  locale,
  receiptId,
  access,
  demoAiNotice,
}: {
  locale: AppLocale;
  receiptId: string | null;
  access?: SignedLabAccess;
  demoAiNotice?: AiNoticeAccess;
}) {
  const t = useTranslations("lab");
  const shared = useTranslations("data");
  const [state, setState] = useState<Load>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [store] = useState(access ? createLabWorkspace : getLabWorkspace);
  const [acceptedInTab, setAcceptedInTab] = useState(false);
  const storage = access?.storage ?? demoStorage;
  const companyId = access?.companyId;
  const consent = access ?? demoAiNotice;
  const allowRemoteExplanation =
    !consent || consent.aiNoticeAccepted || acceptedInTab;
  const workspace = useStore(store);

  useEffect(() => {
    let current = true;
    loadLabSnapshot(storage, companyId).then(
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
  }, [attempt, companyId, receiptId, storage, store]);

  if (state.kind === "loading")
    return <WorkspaceSkeleton surface="lab" label={shared("loading")} />;

  if (state.kind !== "ready")
    return (
      <section className="lab-card lab-state">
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

  async function runConfirmedDraft(approved: LabDraft) {
    const active = store.getState();
    if (!active.confirmed || active.busy || active.snapshotId !== snapshot.id)
      return;
    if (active.draft !== approved) return;
    const result = parseDraft(approved, snapshot);
    if (result.errors) {
      store.setState({ errors: result.errors, failed: false });
      return;
    }
    store.setState({ busy: true, errors: {}, failed: false });
    try {
      const adapter: LabPreviewStorage = access
        ? {
            ...access.storage,
            saveRun: (run) => access.storage.saveRun(packRunForWrite(run)),
          }
        : demoStorage;
      const stored = await runLabPreview(adapter, snapshot, result.overrides);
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
    void runConfirmedDraft(store.getState().draft);
  }

  function comparePurchaseDates(origin: "amount" | "result") {
    const active = store.getState();
    if (active.busy || active.snapshotId !== snapshot.id) return;
    const outcome = active.twin.outcome;
    if (
      origin === "amount" &&
      (outcome.kind !== "clarification" || outcome.reason !== "amount")
    )
      return;
    if (
      origin === "result" &&
      (!run || active.run !== run || active.dirty || !active.draft.purchase)
    )
      return;
    if (!active.draft.movable || !active.draft.purchase)
      editDraft(store, {
        ...active.draft,
        purchase: active.draft.purchase ?? emptyCostDraft(),
        movable: true,
      });
    openManualPanel("purchase");
    requestAnimationFrame(() => {
      if (store.getState().snapshotId !== snapshot.id) return;
      const range = origin === "result" && document.getElementById("lab-from");
      if (!range) {
        openTwinPurchaseAmount();
        return;
      }
      range.focus({ preventScroll: true });
      range.scrollIntoView({ block: "nearest" });
    });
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
    const purchase = openManualPanel("purchase");
    const target =
      purchase?.querySelector("summary") ??
      document.getElementById("lab-form-heading");
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
  }

  return (
    <div className="lab-flow">
      <TwinPanel
        {...{ locale, snapshot, store, busy, money }}
        showExamples={!access}
        onComparePurchase={() => comparePurchaseDates("amount")}
        notice={
          consent
            ? {
                accepted: allowRemoteExplanation,
                accept: async () => {
                  const accepted = await consent.acceptAiNotice();
                  if (accepted) setAcceptedInTab(true);
                  return accepted;
                },
              }
            : undefined
        }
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
        showSample={!access}
        openReceipt={!!receiptId && draft.receiptId === receiptId}
        onEdit={(next) => editDraft(store, next)}
        onConfirm={(value) => store.setState({ confirmed: value })}
        onRun={submit}
      />
      {failed && (
        <p className="lab-run-notice lab-error" role="alert">
          {t("runFailed")}
        </p>
      )}
      {run && typeof reserve === "number" ? (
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
            comparePurchaseDates={
              !dirty && !busy && draft.purchase && !draft.movable
                ? () => comparePurchaseDates("result")
                : undefined
            }
          />
          <LabResultSummary
            {...{ locale, run, money, allowRemoteExplanation }}
            signedIn={!!access}
          />
          <SaveDecision
            locale={locale}
            runId={run.id}
            saveAction={access?.saveDecision}
          />
        </div>
      ) : (
        <div className="lab-card lab-empty-results" role="status">
          <DataIcon name="chart" />
          <div>
            <h2>{t("result.runToSeeResult")}</h2>
            <p>{t("result.emptyImpactHint")}</p>
          </div>
        </div>
      )}
    </div>
  );
}
