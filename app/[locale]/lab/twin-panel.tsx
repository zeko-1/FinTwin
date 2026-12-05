"use client";

import { useTranslations } from "next-intl";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent,
} from "react";
import { useStore } from "zustand";
import { directionFor, type AppLocale } from "@/app/locales";
import type { Snapshot } from "@/modules/schemas";
import {
  TWIN_TEXT_LIMIT,
  twinErrorCodeSchema,
  twinRequestSchema,
  twinResponseSchema,
} from "@/modules/twin/parse-contract";
import { VoiceInput } from "@/modules/twin/voice-input";
import type { LabDraft } from "./draft";
import { openManualPanel } from "./manual-form";
import {
  availableTwinExamples,
  reviewTwinProposal,
  startTwinContext,
  twinWithText,
  withTwinTranscript,
  type TwinExample,
  type TwinState,
} from "./twin-flow";
import type { getLabWorkspace } from "./workspace";
import "./twin-composer.css";

type Store = ReturnType<typeof getLabWorkspace>;
type TwinNotice = { accepted: boolean; accept: () => Promise<boolean> };

export function openTwinManual(event?: MouseEvent<HTMLAnchorElement>) {
  event?.preventDefault();
  openManualPanel();
  const heading = document.getElementById("lab-form-heading");
  heading?.focus({ preventScroll: true });
  if (event)
    heading?.scrollIntoView({
      block: "nearest",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
}

export function openTwinPurchaseAmount() {
  const purchase = openManualPanel("purchase");
  if (!purchase) {
    document.getElementById("lab-form-heading")?.focus();
    return;
  }
  const target =
    purchase.querySelector<HTMLElement>("[data-lab-purchase-amount]:enabled") ??
    purchase.querySelector<HTMLElement>("[data-lab-add-purchase]:enabled") ??
    purchase.querySelector<HTMLElement>("summary");
  target?.focus({ preventScroll: true });
  (target ?? purchase).scrollIntoView({ block: "nearest" });
}

function TwinNoticeForm({ accept }: { accept: TwinNotice["accept"] }) {
  const t = useTranslations("lab.twin");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  async function acceptNotice() {
    setSaving(true);
    setFailed(false);
    try {
      setFailed(!(await accept()));
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      className="lab-card lab-form lab-twin"
      aria-labelledby="lab-twin-heading"
    >
      <h2 id="lab-twin-heading">{t("title")}</h2>
      <div className="lab-twin-review">
        <h3>{t("notice.title")}</h3>
        <p>{t("notice.request")}</p>
        <p>{t("notice.explanation")}</p>
        <p>{t("notice.optional")}</p>
        <div className="lab-twin-actions">
          <button
            type="button"
            className="lab-button lab-primary"
            disabled={saving}
            onClick={() => void acceptNotice()}
          >
            {t("notice.accept")}
          </button>
          <a
            href="#lab-form-heading"
            className="lab-button lab-secondary"
            aria-controls="lab-manual"
            onClick={openTwinManual}
          >
            {t("manual")}
          </a>
          <p role="status">{saving ? t("notice.saving") : null}</p>
        </div>
        {failed && (
          <p className="lab-error" role="alert">
            {t("notice.failed")}
          </p>
        )}
      </div>
    </section>
  );
}

export function TwinPanel({
  locale,
  snapshot,
  store,
  busy,
  money,
  onConfirm,
  onComparePurchase,
  showExamples,
  notice,
}: {
  locale: AppLocale;
  snapshot: Snapshot;
  store: Store;
  busy: boolean;
  money: (halalas: number) => string;
  onConfirm: (draft: LabDraft) => void;
  onComparePurchase: () => void;
  showExamples: boolean;
  notice?: TwinNotice;
}) {
  const t = useTranslations("lab.twin");
  const { text, answer, outcome } = useStore(store, (state) => state.twin);
  const draft = useStore(store, (state) => state.draft);
  const noticeAccepted = notice?.accepted;
  const previousConsent = useRef(noticeAccepted);
  const textarea = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (previousConsent.current === false && noticeAccepted === true)
      textarea.current?.focus();
    previousConsent.current = noticeAccepted;
  }, [noticeAccepted]);
  const pending = outcome.kind === "loading";
  const clarification = outcome.kind === "clarification" ? outcome : null;
  const amountManual = clarification?.reason === "amount";
  const question = amountManual ? null : clarification;
  const review = outcome.kind === "review" ? outcome : null;
  const purchase = review?.overrides.oneTimeCosts?.[0];
  const hires = review?.overrides.recurringCosts ?? [];
  const change = (update: Partial<TwinState>) =>
    store.setState(({ twin }) => ({ twin: { ...twin, ...update } }));
  const reset = () => change({ answer: "", outcome: { kind: "idle" } });
  const voiceField = question ? "lab-twin-answer" : "lab-twin-text";
  const voiceBlocked = busy || pending || amountManual || review !== null;
  const canChooseExample = showExamples && noticeAccepted !== false;
  const examples = canChooseExample
    ? availableTwinExamples(snapshot, draft)
    : [];

  function fillExample(example: TwinExample) {
    const active = store.getState();
    if (
      !canChooseExample ||
      active.busy ||
      active.snapshotId !== snapshot.id ||
      active.twin.outcome.kind === "loading" ||
      !availableTwinExamples(snapshot, active.draft).includes(example)
    )
      return;
    const value = t(
      example === "earliest" ? "example" : `examples.${example}.text`,
    );
    store.setState({ twin: twinWithText(value) });
    textarea.current?.focus();
  }

  function captureTranscript() {
    const start = store.getState();
    return (value: string) => {
      const current = store.getState();
      // A late transcript must not overwrite typed edits or a new question.
      if (
        current.snapshotId !== snapshot.id ||
        current.busy ||
        current.draft !== start.draft ||
        current.twin !== start.twin ||
        (current.twin.outcome.kind === "clarification" &&
          current.twin.outcome.reason === "amount")
      )
        return false;
      const twin = withTwinTranscript(current.twin, value);
      if (twin === current.twin) return false;
      store.setState({ twin });
      requestAnimationFrame(() => document.getElementById(voiceField)?.focus());
      return true;
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const active = store.getState();
    const twin = active.twin;
    const clarification =
      twin.outcome.kind === "clarification" ? twin.outcome : null;
    if (
      active.busy ||
      active.snapshotId !== snapshot.id ||
      twin.outcome.kind === "loading" ||
      twin.outcome.kind === "review" ||
      clarification?.reason === "amount"
    )
      return;
    const context =
      clarification?.context ?? startTwinContext(snapshot, active.draft);
    if (context.base !== active.draft) {
      reset();
      return;
    }
    const data = twinRequestSchema.safeParse({
      locale,
      text: twin.text,
      items: context.items,
      ...(clarification && {
        clarification: { reason: clarification.reason, answer: twin.answer },
      }),
    });
    if (!data.success) {
      change({ outcome: { kind: "error", code: "bad_request" } });
      return;
    }
    const loading = { kind: "loading" } as const;
    change({ outcome: loading });
    let next: TwinState["outcome"];
    try {
      const response = await fetch("/api/twin/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data.data),
      });
      const payload: unknown = await response.json();
      if (!response.ok) {
        const error = twinErrorCodeSchema.safeParse(
          payload && typeof payload === "object" && "error" in payload
            ? payload.error
            : undefined,
        );
        next = {
          kind: "error",
          code: error.success ? error.data : "unavailable",
        };
      } else {
        const reply = twinResponseSchema.safeParse(payload);
        next = reply.success
          ? reply.data.kind === "proposal"
            ? reviewTwinProposal(snapshot, context, reply.data.proposal)
            : {
                kind: "clarification",
                reason: reply.data.reason,
                context,
              }
          : { kind: "error", code: "invalid_response" };
        if (
          clarification &&
          next.kind === "clarification" &&
          next.reason !== "amount"
        )
          next = { kind: "error", code: "needs_manual" };
      }
    } catch {
      next = { kind: "error", code: "unavailable" };
    }
    // A response to an earlier draft or pending request must never replace the current one.
    if (
      store.getState().snapshotId !== snapshot.id ||
      store.getState().twin.outcome !== loading ||
      store.getState().draft !== context.base
    )
      return;
    change({ outcome: next });
    if (next.kind === "clarification" || next.kind === "review") {
      const focusId =
        next.kind === "clarification" && next.reason !== "amount"
          ? "lab-twin-answer"
          : "lab-twin-response";
      requestAnimationFrame(() => {
        if (store.getState().twin.outcome === next)
          document.getElementById(focusId)?.focus();
      });
    }
  }

  if (notice && !notice.accepted)
    return <TwinNoticeForm accept={notice.accept} />;

  return (
    <section
      className="lab-card lab-form lab-twin"
      aria-labelledby="lab-twin-heading"
    >
      <div className="lab-twin-composer-heading">
        <h2 id="lab-twin-heading">{t("title")}</h2>
        <p>{t("intro")}</p>
      </div>
      <form className="lab-twin-form" onSubmit={submit}>
        <VoiceInput
          captureScope={snapshot.id}
          locale={locale}
          field={voiceField}
          blocked={voiceBlocked}
          onStart={captureTranscript}
        >
          <div className="lab-field lab-twin-request">
            <label htmlFor="lab-twin-text">{t("input")}</label>
            <textarea
              ref={textarea}
              id="lab-twin-text"
              dir={directionFor(locale)}
              maxLength={TWIN_TEXT_LIMIT}
              rows={4}
              value={text}
              disabled={pending || busy}
              readOnly={question !== null}
              placeholder={t("placeholder")}
              onChange={(event) =>
                store.setState({ twin: twinWithText(event.target.value) })
              }
            />
          </div>
          {examples.length > 0 && (
            <div
              className="lab-twin-actions lab-twin-examples"
              role="group"
              aria-labelledby="lab-twin-example-label"
            >
              <span id="lab-twin-example-label" className="text-sm">
                {t("examples.title")}
              </span>
              {examples.map((example) => (
                <button
                  key={example}
                  className="lab-button lab-secondary"
                  type="button"
                  aria-controls="lab-twin-text"
                  disabled={pending || busy}
                  onClick={() => fillExample(example)}
                >
                  {t(`examples.${example}.label`)}
                </button>
              ))}
            </div>
          )}
          {amountManual && (
            <div className="lab-twin-review">
              <h3 id="lab-twin-response" tabIndex={-1}>
                {t("amountManual.title")}
              </h3>
              <p>{t("amountManual.description")}</p>
              <div className="lab-twin-actions">
                <button
                  className="lab-button lab-primary"
                  type="button"
                  aria-controls="lab-manual-purchase"
                  disabled={busy}
                  onClick={onComparePurchase}
                >
                  {t("amountManual.comparePurchase")}
                </button>
                <button
                  className="lab-button lab-secondary"
                  type="button"
                  aria-controls="lab-manual-purchase"
                  disabled={busy}
                  onClick={openTwinPurchaseAmount}
                >
                  {t("amountManual.openPurchase")}
                </button>
              </div>
            </div>
          )}
          {question && (
            <div className="lab-twin-review">
              <h3 id="lab-twin-response" tabIndex={-1}>
                {t("clarifyHeading")}
              </h3>
              <div className="lab-field">
                <label htmlFor="lab-twin-answer">
                  {t(`questions.${question.reason}`)}
                </label>
                <input
                  id="lab-twin-answer"
                  dir="auto"
                  value={answer}
                  maxLength={TWIN_TEXT_LIMIT}
                  aria-describedby="lab-twin-response"
                  onChange={(event) => change({ answer: event.target.value })}
                />
              </div>
            </div>
          )}
          {outcome.kind === "error" && (
            <p className="lab-error" role="alert">
              {t(`errors.${outcome.code}`)}
            </p>
          )}
        </VoiceInput>
        <div className="lab-twin-actions lab-twin-controls">
          {!review && !amountManual && (
            <button
              className="lab-button lab-primary"
              type="submit"
              disabled={busy || pending || !(question ? answer : text).trim()}
            >
              {t(pending ? "working" : question ? "sendAnswer" : "reviewInput")}
            </button>
          )}
          {question && (
            <button
              className="lab-button lab-secondary"
              type="button"
              onClick={reset}
            >
              {t("cancel")}
            </button>
          )}
          <a
            href="#lab-form-heading"
            className="lab-button lab-secondary"
            aria-controls="lab-manual"
            onClick={openTwinManual}
          >
            {t("manual")}
          </a>
          <Link
            href={`/${locale}/legal/privacy#voice-and-ai`}
            className="lab-button lab-privacy-link"
            target="_blank"
            rel="noopener noreferrer"
            prefetch={false}
          >
            {t("voice.privacyLink")}
          </Link>
          {pending && <p role="status">{t("working")}</p>}
        </div>
      </form>
      {review && purchase && (
        <div className="lab-twin-review">
          <h3 id="lab-twin-response" tabIndex={-1}>
            {t("reviewTitle")}
          </h3>
          <p>{t(review.context.sample ? "fromSample" : "fromDraft")}</p>
          <dl className="lab-twin-assumptions">
            <div>
              <dt>{t("movable")}</dt>
              <dd>
                <bdi>
                  {review.context.sample
                    ? t("sampleEquipment")
                    : purchase.label}
                </bdi>{" "}
                <bdi>{money(purchase.amount)}</bdi>
              </dd>
            </div>
            <div>
              <dt>{t("originalMonth")}</dt>
              <dd>{purchase.month}</dd>
            </div>
            <div>
              <dt>{t("allowedRange")}</dt>
              <dd>
                {t("range", { from: review.draft.from, to: review.draft.to })}
              </dd>
            </div>
            <div>
              <dt>{t("locked")}</dt>
              <dd>
                {hires.length ? (
                  <ul>
                    {hires.map((hire, i) => (
                      <li key={hire.id}>
                        <bdi>
                          {review.context.sample
                            ? t("sampleHire", { number: i + 1 })
                            : hire.label}
                        </bdi>{" "}
                        ·{" "}
                        {t("hireDetail", {
                          amount: money(hire.amount),
                          month: hire.startMonth,
                        })}
                      </li>
                    ))}
                  </ul>
                ) : (
                  t("noHires")
                )}
              </dd>
            </div>
          </dl>
          <p>{t("keepsLocks")}</p>
          <div className="lab-twin-actions">
            <button
              type="button"
              className="lab-button lab-primary"
              disabled={busy}
              onClick={() => {
                if (
                  store.getState().draft !== review.context.base ||
                  store.getState().twin.outcome !== review
                ) {
                  reset();
                  return;
                }
                onConfirm(review.draft);
              }}
            >
              {t("confirmRun")}
            </button>
            <button
              type="button"
              className="lab-button lab-secondary"
              disabled={busy}
              onClick={reset}
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
