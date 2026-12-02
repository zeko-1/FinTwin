import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTwinHandler } from "@/app/api/twin/parse/handler";
import { DEMO_DISTRIBUTOR_SNAPSHOT as snapshot } from "@/fixtures/saudi-distributor";
import { createIndexedDbAdapter } from "@/modules/storage";
import { twinResponseSchema } from "@/modules/twin/parse-contract";
import { blankDraft, parseDraft, sampleDraft } from "./draft";
import { runLabPreview } from "./preview";
import { startTwinContext, reviewTwinProposal } from "./twin-flow";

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
