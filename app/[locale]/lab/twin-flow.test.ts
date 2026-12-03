import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTwinHandler } from "@/app/api/twin/parse/handler";
import { DEMO_DISTRIBUTOR_SNAPSHOT as snapshot } from "@/fixtures/saudi-distributor";
import ar from "@/messages/ar.json";
import en from "@/messages/en.json";
import { createIndexedDbAdapter } from "@/modules/storage";
import {
  twinRequestSchema,
  twinResponseSchema,
  type TwinProposal,
} from "@/modules/twin/parse-contract";
import { blankDraft, parseDraft, sampleDraft } from "./draft";
import { runLabPreview } from "./preview";
import {
  availableTwinExamples,
  reviewTwinProposal,
  startTwinContext,
  twinWithText,
  type TwinState,
} from "./twin-flow";

const proposed = {
  movableItemId: "equipment",
  lockedItemIds: ["hire-1", "hire-2"],
  search: "earliest" as const,
};

describe("text Twin review and local cash run", () => {
  beforeEach(() => vi.stubGlobal("indexedDB", new IDBFactory()));
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["ar", "أجّل المعدات، بس لا تغيّر التوظيف"],
    ["en", "Delay the equipment purchase, but keep the hiring plan"],
    ["en", "Find the earliest date"],
  ])(
    "reviews %s wording using only IDs and labels, then runs only after confirmation",
    async (locale, text) => {
      const storage = createIndexedDbAdapter();
      await storage.saveSnapshot(snapshot);
      const context = startTwinContext(snapshot, blankDraft());
      expect(context.items).toEqual([
        { id: "equipment", label: "شراء المعدات" },
        { id: "hire-1", label: "موظف جديد 1" },
        { id: "hire-2", label: "موظف جديد 2" },
      ]);
      const model = vi.fn(async () => [
        { name: "propose_scenario", args: proposed },
      ]);
      const request = new Request("http://localhost/api/twin/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ locale, text, items: context.items }),
      });
      const reply = await createTwinHandler(() => model)(request);
      const payload = twinResponseSchema.parse(await reply.json());
      if (payload.kind !== "proposal") throw new Error("expected a proposal");
      const review = reviewTwinProposal(snapshot, context, payload.proposal);
      if (review.kind !== "review") throw new Error("expected a review");
      expect(review.overrides).toMatchObject({
        movableItemId: "equipment",
        searchRange: { fromMonth: 2, toMonth: 6 },
        lockedTransactionIds: expect.arrayContaining(["hire-1", "hire-2"]),
      });
      expect((await storage.exportCompany(snapshot.companyId)).runs).toEqual(
        [],
      );
      expect(model.mock.calls[0]).toEqual([
        { locale, text, items: context.items },
        expect.any(AbortSignal),
      ]);
      const run = await runLabPreview(storage, snapshot, review.overrides);
      expect(run.tested.minBalance).toBe(5_800_000);
      expect(run.recommended).toMatchObject({
        movableMonth: 3,
        plan: { minBalance: 10_800_000 },
      });
    },
  );

  it("does not apply a hire as a movable item, widen a range or invent a missing amount", () => {
    const original = sampleDraft(snapshot);
    const context = startTwinContext(snapshot, original);
    expect(
      reviewTwinProposal(snapshot, context, {
        ...proposed,
        movableItemId: "hire-1",
      }),
    ).toMatchObject({ kind: "clarification", reason: "item" });
    expect(
      reviewTwinProposal(snapshot, context, {
        ...proposed,
        search: "range",
        fromMonth: 1,
        toMonth: 6,
      }),
    ).toMatchObject({ kind: "clarification", reason: "range" });
    if (!original.purchase) throw new Error("missing fixture purchase");
    const incomplete = startTwinContext(snapshot, {
      ...original,
      purchase: { ...original.purchase, amount: "" },
    });
    expect(reviewTwinProposal(snapshot, incomplete, proposed)).toMatchObject({
      kind: "clarification",
      reason: "amount",
    });
    expect(original.purchase.amount).toBe("50000");
  });

  it("takes the purchase amount edited in the local form into the timing review", () => {
    const original = sampleDraft(snapshot);
    if (!original.purchase) throw new Error("missing fixture purchase");
    const localDraft = {
      ...original,
      purchase: { ...original.purchase, amount: "60000" },
    };
    const context = startTwinContext(snapshot, localDraft);
    expect(context.items[0]).toStrictEqual({
      id: original.purchase.id,
      label: original.purchase.label,
    });
    expect(reviewTwinProposal(snapshot, context, proposed)).toMatchObject({
      kind: "review",
      draft: localDraft,
      overrides: {
        oneTimeCosts: [expect.objectContaining({ amount: 6_000_000 })],
        lockedTransactionIds: expect.arrayContaining(["hire-1", "hire-2"]),
      },
    });
    expect(original.purchase.amount).toBe("50000");
  });

  it("runs the same manual outcome when the provider is unavailable", async () => {
    const storage = createIndexedDbAdapter();
    await storage.saveSnapshot(snapshot);
    const manual = parseDraft(sampleDraft(snapshot), snapshot);
    if (!manual.overrides) throw new Error("missing manual overrides");
    const run = await runLabPreview(storage, snapshot, manual.overrides);
    expect(run.recommended).toMatchObject({
      movableMonth: 3,
      plan: { minBalance: 10_800_000 },
    });
  });
});

describe("ready-to-try Cash Twin inputs", () => {
  it.each(["ar", "en"] as const)(
    "uses the demo item catalog and supported month windows in %s",
    (locale) => {
      const copy = (locale === "ar" ? ar : en).lab.twin;
      const context = startTwinContext(snapshot, blankDraft());
      const choices: {
        text: string;
        window: [number, number];
        proposal: TwinProposal;
      }[] = [
        { text: copy.example, window: [2, 6], proposal: proposed },
        {
          text: copy.examples.month2.text,
          window: [2, 2],
          proposal: { ...proposed, search: "range", fromMonth: 2, toMonth: 2 },
        },
        {
          text: copy.examples.months3to5.text,
          window: [3, 5],
          proposal: { ...proposed, search: "range", fromMonth: 3, toMonth: 5 },
        },
      ];
      for (const {
        text,
        window: [fromMonth, toMonth],
        proposal,
      } of choices) {
        expect(
          twinRequestSchema.safeParse({ locale, text, items: context.items })
            .success,
        ).toBe(true);
        expect(reviewTwinProposal(snapshot, context, proposal)).toMatchObject({
          kind: "review",
          overrides: {
            searchRange: { fromMonth, toMonth },
            lockedTransactionIds: expect.arrayContaining(["hire-1", "hire-2"]),
          },
        });
      }
    },
  );

  it("only offers choices applicable to the current demo draft", () => {
    const draft = sampleDraft(snapshot);
    expect(availableTwinExamples(snapshot, blankDraft())).toEqual([
      "earliest",
      "month2",
      "months3to5",
    ]);
    expect(availableTwinExamples(snapshot, draft)).toEqual([
      "earliest",
      "month2",
      "months3to5",
    ]);
    expect(
      availableTwinExamples(snapshot, { ...draft, from: 3, to: 5 }),
    ).toEqual(["earliest", "months3to5"]);
    expect(
      availableTwinExamples(snapshot, { ...draft, from: 2, to: 2 }),
    ).toEqual(["earliest", "month2"]);
    expect(
      availableTwinExamples(
        { ...snapshot, companyId: "another-company" },
        draft,
      ),
    ).toEqual([]);
    expect(
      availableTwinExamples({ ...snapshot, transactions: [] }, blankDraft()),
    ).toEqual([]);
  });

  it("replaces the text without carrying over an earlier clarification", () => {
    const earlier: TwinState = {
      text: "Earlier request",
      answer: "Earlier answer",
      outcome: {
        kind: "clarification",
        reason: "range",
        context: startTwinContext(snapshot, blankDraft()),
      },
    };
    const text = ar.lab.twin.examples.month2.text;
    expect(twinWithText(text)).toEqual({
      text,
      answer: "",
      outcome: { kind: "idle" },
    });
    expect(earlier.answer).toBe("Earlier answer");
    expect(earlier.outcome.kind).toBe("clarification");
  });
});
