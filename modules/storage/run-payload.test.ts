import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { runScenario } from "@/modules/cash-engine";
import { runResultSchema, snapshotSchema } from "@/modules/schemas";
import { contractFixtures, fixtureCompanyId } from "./contract-fixture";
import {
  packRunForWrite,
  readRunPayload,
  runPayloadCompanyId,
} from "./run-payload";
import { runFromRow, runToRow } from "./supabase-rows";

const { encodeReply } = createRequire(import.meta.url)(
  "next/dist/compiled/react-server-dom-webpack/cjs/react-server-dom-webpack-client.node.production.js",
) as { encodeReply: (args: unknown[]) => Promise<string | FormData> };
const { snapshot, preview, first } = contractFixtures(fixtureCompanyId);

function largeRun(rows: number) {
  const transactions = Array.from({ length: rows }, (_, i) => {
    const hash = createHash("sha256")
      .update(`synthetic row ${i}`)
      .digest("hex");
    const date =
      i % 13 === 0 ? "2026-02-15" : i % 5 === 0 ? "2025-03-15" : "2025-04-15";
    return {
      ...snapshot.transactions[0],
      id: `${hash.slice(0, 8)}-${hash.slice(8, 12)}-${hash.slice(12, 16)}-${hash.slice(16, 20)}-${hash.slice(20, 32)}`,
      label: `مصروف تجريبي ${hash}${hash}`,
      amount: 100_000 + i,
      direction: "payment",
      recurrence: "monthly",
      dueDate: date,
      expectedDate: date,
    };
  });
  const result = runScenario(
    snapshotSchema.parse({ ...snapshot, transactions }),
    {
      ...preview,
      overrides: {
        lockedTransactionIds: [],
        oneTimeCosts: [
          {
            id: "test-equipment",
            label: "Test equipment",
            amount: 100_000,
            month: 1,
          },
        ],
        movableItemId: "test-equipment",
        searchRange: { fromMonth: 1, toMonth: 6 },
      },
    },
    { id: first.id, ranAt: first.ranAt, confirmedByUser: true },
  );
  return result;
}

describe("lossless signed-in run payloads", () => {
  it.each([200, 999])(
    "carries all details of a %i-row result under the unchanged write limits",
    async (rows) => {
      const run = largeRun(rows);
      expect(run.options.length).toBeGreaterThanOrEqual(5);
      expect(run.tested.breaches).toHaveLength(6);
      expect(run.tested.windowFlags.length).toBeGreaterThan(0);
      const previousBody = await encodeReply([run]);
      const payload = packRunForWrite(run);
      const compactBody = await encodeReply([payload]);
      expect(typeof previousBody).toBe("string");
      expect(typeof compactBody).toBe("string");
      expect(Buffer.byteLength(previousBody as string)).toBeGreaterThan(
        1024 ** 2,
      );
      expect(Buffer.byteLength(compactBody as string)).toBeLessThan(256 * 1024);
      expect(runPayloadCompanyId(payload)).toBe(fixtureCompanyId);
      expect(
        readRunPayload(JSON.parse(compactBody as string)[0]),
      ).toStrictEqual(run);

      const write = runToRow(run);
      const persisted = JSON.parse(
        JSON.stringify({ ...write, created_by: null }),
      );
      expect(persisted.result).toHaveProperty("format", "fintwin-run-v1");
      // Leave margin for JSONB's binary representation (the SQL cap is 512 KiB).
      expect(Buffer.byteLength(JSON.stringify(persisted.result))).toBeLessThan(
        256 * 1024,
      );
      const restored = runFromRow(persisted);
      expect(restored).toStrictEqual(run);
      expect(runResultSchema.safeParse(restored).success).toBe(true);
      expect(
        runFromRow({ ...persisted, scenario_id: write.snapshot_id }),
      ).toBeNull();
    },
  );

  it("reads pre-existing plain rows and rejects malformed or unknown packed formats", () => {
    expect(packRunForWrite(first)).toBe(first);
    expect(
      runFromRow({ ...runToRow(first), result: first, created_by: null }),
    ).toStrictEqual(first);
    const payload = packRunForWrite(largeRun(200));
    if (!("format" in payload))
      throw new Error("Expected a packed test payload");
    expect(
      readRunPayload({ ...payload, format: "unrecognized" }),
    ).toBeUndefined();
    expect(
      readRunPayload({
        ...payload,
        sequences: payload.sequences.map(() => "zzzz"),
      }),
    ).toBeUndefined();
    expect(readRunPayload({ ...payload, movements: [] })).toBeUndefined();
    expect(
      readRunPayload({
        ...payload,
        sequences: payload.sequences.map(() => "0.".repeat(8999) + "0"),
      }),
    ).toBeUndefined();
  });
});
