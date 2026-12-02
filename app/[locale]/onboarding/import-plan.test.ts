import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import { snapshotSchema, type Snapshot } from "@/modules/schemas";
import { storageForSession } from "@/modules/storage";
import { planDemoImport, prepareDemoImport } from "./import-plan";

const original = DEMO_DISTRIBUTOR_SNAPSHOT;
const sourceCompany = original.companyId;
const destinationCompany = "40000000-0000-4000-8000-000000000000";
const later = snapshotSchema.parse({
  ...original,
  id: "edited-snapshot",
  createdAt: "2025-04-02T09:00:00.000Z",
  parentSnapshotId: original.id,
  transactions: original.transactions.map((entry, index) =>
    index === 0 ? { ...entry, expectedDate: "2025-07-20" } : entry,
  ),
});

function source(snapshots: Snapshot[]) {
  return { companyId: sourceCompany, snapshots };
}

function fixtureIds() {
  let counter = 0;
  return () => `40000000-0000-4000-8000-${String(++counter).padStart(12, "0")}`;
}

describe("onboarding local-data import plan", () => {
  it("previews from actual demo storage, copies only immutable snapshots, and leaves local data alone", async () => {
    const demo = storageForSession({ mode: "demo" });
    await demo.clearAll();
    try {
      await demo.saveSnapshot(original);
      await demo.saveSnapshot(later);
      const exported = await demo.exportCompany(sourceCompany);
      const preview = prepareDemoImport(exported);
      expect(preview.snapshots).toStrictEqual(
        [later, original].map(({ asOfDate, createdAt, transactions }) => ({
          asOfDate,
          createdAt,
          transactionCount: transactions.length,
        })),
      );
      expect(JSON.parse(preview.payload!)).toStrictEqual({
        companyId: sourceCompany,
        snapshots: [later, original],
      });

      const copies = planDemoImport(
        preview.payload,
        destinationCompany,
        fixtureIds(),
      );
      const [newRoot, newChild] = copies;
      expect(newRoot.id).not.toBe(original.id);
      expect(newChild.id).not.toBe(later.id);
      expect(newChild.parentSnapshotId).toBe(newRoot.id);
      expect(newRoot.parentSnapshotId).toBeUndefined();
      expect(newRoot.transactions.map(({ id }) => id)).not.toEqual(
        original.transactions.map(({ id }) => id),
      );
      expect(newChild.transactions.map(({ id }) => id)).toEqual(
        newRoot.transactions.map(({ id }) => id),
      );
      for (const [copy, input] of copies.map(
        (copy, index) => [copy, [original, later][index]] as const,
      )) {
        expect(Object.isFrozen(copy)).toBe(true);
        expect(copy).toMatchObject({
          companyId: destinationCompany,
          asOfDate: input.asOfDate,
          createdAt: input.createdAt,
          openingCash: input.openingCash,
          reserve: input.reserve,
          horizonMonths: input.horizonMonths,
          transactions: input.transactions.map((entry, index) => ({
            ...entry,
            id: copy.transactions[index].id,
          })),
        });
      }
      await expect(demo.exportCompany(sourceCompany)).resolves.toStrictEqual(
        exported,
      );
      await expect(demo.listSnapshots(destinationCompany)).resolves.toEqual([]);
    } finally {
      await demo.clearAll();
    }
  });

  it("preserves the current snapshot under source timestamp ties while placing parents before their children", () => {
    const branch = snapshotSchema.parse({
      ...later,
      id: "a-older-name-but-selected-on-tie",
      createdAt: original.createdAt,
      openingCash: 0,
    });
    const preview = prepareDemoImport(source([original, branch]));
    const [newRoot, newBranch] = planDemoImport(
      preview.payload,
      destinationCompany,
      fixtureIds(),
    );
    expect(newBranch.parentSnapshotId).toBe(newRoot.id);
    expect(newBranch.openingCash).toBe(branch.openingCash);
    expect(newBranch.createdAt).toBe(newRoot.createdAt);
    expect(newBranch.id < newRoot.id).toBe(true);
  });

  it("has no confirm payload when no local snapshots exist", () => {
    expect(prepareDemoImport(source([]))).toStrictEqual({
      payload: null,
      snapshots: [],
    });
  });

  it.each([
    ["extra runs", { ...source([original]), runs: [] }],
    [
      "wrong source bundle",
      { ...source([original]), companyId: destinationCompany },
    ],
    [
      "wrong source snapshot",
      source([{ ...original, companyId: destinationCompany }]),
    ],
    ["a fractional halala", source([{ ...original, openingCash: 0.1 }])],
    ["duplicate snapshot IDs", source([original, original])],
    ["missing parent", source([later])],
    [
      "cyclic parent",
      source([{ ...original, parentSnapshotId: later.id }, later]),
    ],
    [
      "duplicate transaction IDs",
      source([
        {
          ...original,
          transactions: [original.transactions[0], original.transactions[0]],
        },
      ]),
    ],
    ["empty selection", source([])],
  ])("rejects %s on confirm before allocating any ID", (_, input) => {
    expect(() =>
      planDemoImport(JSON.stringify(input), destinationCompany, () => {
        throw new Error("did not validate first");
      }),
    ).toThrow(/^demo_import_invalid$/u);
  });

  it("rejects non-JSON and confirms only to a valid company UUID", () => {
    const valid = JSON.stringify(source([original]));
    expect(() =>
      planDemoImport(source([original]), destinationCompany),
    ).toThrow(/^demo_import_invalid$/u);
    expect(() => planDemoImport("{not json", destinationCompany)).toThrow(
      /^demo_import_invalid$/u,
    );
    expect(() => planDemoImport(valid, sourceCompany)).toThrow(
      /^demo_import_invalid$/u,
    );
    expect(() =>
      planDemoImport(valid, destinationCompany, () => destinationCompany),
    ).toThrow(/^demo_import_invalid$/u);
  });

  it("bounds the action bytes before allocation and also preflights oversized snapshot rows", () => {
    // Whitespace does not change the valid JSON, but still counts toward the request.
    const oversized =
      JSON.stringify(source([original])) + " ".repeat(768 * 1024);
    expect(() => planDemoImport(oversized, destinationCompany)).toThrow(
      /^demo_import_invalid$/u,
    );
    const largeSnapshot = {
      ...original,
      transactions: Array.from({ length: 1200 }, (_, index) => ({
        ...original.transactions[0],
        id: `row-${index}`,
        label: "a".repeat(160),
        category: "b".repeat(80),
      })),
    };
    expect(() => prepareDemoImport(source([largeSnapshot]))).toThrow(
      /^demo_import_invalid$/u,
    );
  });
});
