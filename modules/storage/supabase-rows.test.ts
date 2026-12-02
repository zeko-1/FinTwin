import { describe, expect, it } from "vitest";
import { DEMO_DISTRIBUTOR_SNAPSHOT } from "@/fixtures/saudi-distributor";
import { HORIZON_MONTHS, runResultSchema } from "@/modules/schemas";
import { contractFixtures } from "./contract-fixture";
import { scenarioFromRow, scenarioToRow } from "./supabase-scenario";
import {
  databaseTimestampSchema,
  databaseUuidSchema,
  runFromRow,
  runToRow,
  snapshotFromRow,
  snapshotToRow,
} from "./supabase-rows";

const company = "f0a00000-0000-0000-0000-000000000001";
const snapshotId = "f0a00000-0000-0000-0000-000000000002";
const scenarioId = "f0a00000-0000-0000-0000-000000000003";
const actor = "f0a00000-0000-0000-0000-000000000004";
const rowId = "f0a00000-0000-0000-0000-000000000005";
const instant = "2025-01-31T12:00:00.000Z";
const snapshot = {
  ...DEMO_DISTRIBUTOR_SNAPSHOT,
  id: snapshotId,
  companyId: company,
  createdAt: instant,
};
const plan = {
  months: Array.from({ length: HORIZON_MONTHS }, (_, index) => ({
    month: index + 1,
    opening: 1,
    closing: 1,
    receipts: 0,
    payments: 0,
  })),
  firstBreachMonth: null,
  minBalance: 1,
  minBalanceMonth: 1,
  endingCash: 1,
  drivers: [],
  windowFlags: [],
};
const result = runResultSchema.parse({
  id: rowId,
  companyId: company,
  snapshotId,
  scenarioId,
  engineVersion: "1.1.0",
  ranAt: "2025-01-31T15:00:00.012345+03:00",
  baseline: plan,
  tested: plan,
  options: [],
  recommended: null,
  assumptions: [],
  nextStep: {
    action: "proceed",
    headlineKey: "decision.proceed.headline",
    reasonKey: "decision.proceed.testedReason",
    tradeOffKey: "decision.proceed.tradeOff",
    nextActionKey: "decision.proceed.nextAction",
    assumptionToVerifyKey: "decision.assumption.verifySchedule",
    rerunConditionKey: "decision.rerun.scheduleChanged",
    params: {},
  },
  explanationFacts: { reserveHalalas: 0, testedMinHalalas: 1 },
});

describe("Supabase rows", () => {
  it("keeps shared records identical when only the creator has been removed", () => {
    const { preview } = contractFixtures(company);
    const snapshotRow = snapshotToRow(snapshot);
    const scenarioRow = scenarioToRow(preview);
    const runRow = runToRow(result);
    expect(snapshotFromRow({ ...snapshotRow, created_by: null })).toEqual(
      snapshotFromRow({ ...snapshotRow, created_by: actor }),
    );
    expect(scenarioFromRow({ ...scenarioRow, created_by: null })).toEqual(
      scenarioFromRow({ ...scenarioRow, created_by: actor }),
    );
    expect(runFromRow({ ...runRow, created_by: null })).toEqual(
      runFromRow({ ...runRow, created_by: actor }),
    );
    expect(snapshotFromRow(snapshotRow)).toBeNull();
  });

  it("normalizes SQL UUIDs and dates without losing sub-millisecond precision", () => {
    expect(databaseUuidSchema.parse(company.toUpperCase())).toBe(company);
    expect(databaseTimestampSchema.parse("2025-01-31T12:00:00+00:00")).toBe(
      instant,
    );
    expect(databaseTimestampSchema.parse(result.ranAt)).toBe(
      "2025-01-31T12:00:00.012345Z",
    );
    expect(
      databaseTimestampSchema.safeParse("2025-01-31T12:00:00.1234567Z").success,
    ).toBe(false);
  });

  it("round trips snapshot transactions, bigint values, timestamps and parent IDs", () => {
    const child = { ...snapshot, id: rowId, parentSnapshotId: snapshotId };
    const encoded = snapshotToRow(child);
    expect(encoded).not.toHaveProperty("created_by");
    expect(encoded).toMatchObject({
      company_id: company,
      created_at: instant,
      parent_snapshot_id: snapshotId,
      data: { horizonMonths: HORIZON_MONTHS },
    });
    expect(
      snapshotFromRow({
        ...encoded,
        opening_cash: String(encoded.opening_cash),
        reserve: String(encoded.reserve),
        created_by: actor,
        created_at: "2025-01-31T15:00:00+03:00",
      }),
    ).toEqual(child);
    const root = snapshotToRow(snapshot);
    expect(root.parent_snapshot_id).toBeNull();
    expect(snapshotFromRow({ ...root, created_by: actor })).toEqual(snapshot);
  });

  it("rejects corrupt snapshot columns, foreign metadata in JSON, and invalid writes", () => {
    const row = { ...snapshotToRow(snapshot), created_by: actor };
    expect(snapshotFromRow({ ...row, created_by: "missing-actor" })).toBeNull();
    expect(snapshotFromRow({ ...row, as_of_date: "2025-02-31" })).toBeNull();
    expect(
      snapshotFromRow({ ...row, opening_cash: "9007199254740992" }),
    ).toBeNull();
    expect(snapshotFromRow({ ...row, reserve: -1 })).toBeNull();
    expect(
      snapshotFromRow({ ...row, data: { ...row.data, companyId: company } }),
    ).toBeNull();
    expect(
      snapshotFromRow({ ...row, data: { ...row.data, transactions: [{}] } }),
    ).toBeNull();
    expect(() =>
      snapshotToRow({ ...snapshot, companyId: "demo-company" }),
    ).toThrow("storage_invalid_record");
  });

  it("returns the stored run unchanged after validating matching row metadata", () => {
    const encoded = runToRow(result);
    expect(encoded).not.toHaveProperty("created_by");
    expect(encoded.result).toEqual(result);
    expect(encoded.created_at).toBe("2025-01-31T12:00:00.012345Z");
    const row = {
      ...encoded,
      created_by: actor,
      created_at: "2025-01-31T12:00:00.012345+00:00",
    };
    expect(runFromRow(row)).toEqual(result);

    for (const mismatch of [
      { id: actor },
      { company_id: actor },
      { scenario_id: actor },
      { snapshot_id: actor },
      { engine_version: "2.1.0" },
      { created_at: "2025-01-31T12:00:00.012346Z" },
      { result: { ...result, tested: {} } },
    ])
      expect(runFromRow({ ...row, ...mismatch })).toBeNull();
    expect(() =>
      runToRow({ ...result, scenarioId: "lab-preview:demo" }),
    ).toThrow("storage_invalid_record");
  });
});
