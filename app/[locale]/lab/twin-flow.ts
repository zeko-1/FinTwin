import {
  DEMO_DELAYED_RECEIPT_ID,
  DEMO_DISTRIBUTOR_SNAPSHOT,
  DEMO_GROWTH_OVERRIDES,
} from "@/fixtures/saudi-distributor";
import type { ScenarioOverrides, Snapshot } from "@/modules/schemas";
import type {
  TwinClarification,
  TwinErrorCode,
  TwinItem,
  TwinProposal,
} from "@/modules/twin/parse-contract";
import { parseDraft, sampleDraft, type LabDraft } from "./draft";

type TwinContext = {
  base: LabDraft;
  draft: LabDraft;
  items: TwinItem[];
  sample: boolean;
};
export type TwinState = {
  text: string;
  answer: string;
  outcome:
    | { kind: "idle" | "loading" }
    | { kind: "error"; code: TwinErrorCode }
    | { kind: "clarification"; reason: TwinClarification; context: TwinContext }
    | {
        kind: "review";
        draft: LabDraft;
        context: TwinContext;
        overrides: ScenarioOverrides;
      };
};

export function twinWithText(text: string): TwinState {
  return { text, answer: "", outcome: { kind: "idle" } };
}

export function withTwinTranscript(twin: TwinState, text: string): TwinState {
  if (twin.outcome.kind === "loading" || twin.outcome.kind === "review")
    return twin;
  return twin.outcome.kind === "clarification"
    ? { ...twin, answer: text }
    : twinWithText(text);
}

const hasSampleReceipt = (snapshot: Snapshot) =>
  snapshot.transactions.some(
    ({ id, source }) => id === DEMO_DELAYED_RECEIPT_ID && source === "demo",
  );

export function startTwinContext(
  snapshot: Snapshot,
  base: LabDraft,
): TwinContext {
  // The approved demo scenario is an existing local draft, not an amount or
  // new obligation from the provider. Never overwrite the user's draft.
  const sample =
    !base.purchase &&
    base.hires.length === 0 &&
    !base.receiptId &&
    hasSampleReceipt(snapshot);
  const draft = sample
    ? { ...sampleDraft(snapshot), lockedIds: base.lockedIds }
    : base;
  const known = [...(draft.purchase ? [draft.purchase] : []), ...draft.hires];
  return {
    base,
    draft,
    sample,
    items: known
      .filter(({ label }) => /\S/u.test(label))
      .map(({ id, label }) => ({ id, label })),
  };
}

export type TwinExample = "earliest" | "month2" | "months3to5";

export function availableTwinExamples(
  snapshot: Snapshot,
  draft: LabDraft,
): TwinExample[] {
  if (
    snapshot.companyId !== DEMO_DISTRIBUTOR_SNAPSHOT.companyId ||
    !hasSampleReceipt(snapshot)
  )
    return [];
  const { draft: context } = startTwinContext(snapshot, draft);
  const [equipment] = DEMO_GROWTH_OVERRIDES.oneTimeCosts;
  const { purchase, from, to } = context;
  if (
    purchase?.id !== equipment.id ||
    purchase.label !== equipment.label ||
    from > to
  )
    return [];
  const examples: TwinExample[] = ["earliest"];
  if (from <= 2 && to >= 2) examples.push("month2");
  if (from <= 3 && to >= 5) examples.push("months3to5");
  return examples;
}

export function reviewTwinProposal(
  snapshot: Snapshot,
  context: TwinContext,
  proposal: TwinProposal,
): TwinState["outcome"] {
  const { draft } = context;
  const clarify = (reason: TwinClarification) => ({
    kind: "clarification" as const,
    context,
    reason,
  });
  const ids = new Set(context.items.map(({ id }) => id));
  if (
    !ids.has(proposal.movableItemId) ||
    draft.purchase?.id !== proposal.movableItemId ||
    !proposal.lockedItemIds.every((id) => ids.has(id))
  )
    return clarify("item");
  const from = proposal.fromMonth ?? draft.from;
  const to = proposal.toMonth ?? draft.to;
  // A proposal cannot widen a range already stated in the local draft.
  if (from < draft.from || to > draft.to || from > to) return clarify("range");
  // Hiring and existing snapshot locks are mandatory in parseDraft, regardless of what Gemini returned.
  const reviewed = { ...draft, from, to, movable: true };
  const parsed = parseDraft(reviewed, snapshot);
  if (parsed.errors) {
    return clarify(
      Object.values(parsed.errors).includes("amount")
        ? "amount"
        : parsed.errors.range
          ? "range"
          : "item",
    );
  }
  return {
    kind: "review",
    context,
    draft: reviewed,
    overrides: parsed.overrides,
  };
}
