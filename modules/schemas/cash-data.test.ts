import { describe, expect, it } from "vitest";
import {
  companySchema,
  MAX_INPUT_HALALAS,
  membershipSchema,
  profileSchema,
  scenarioSchema,
  snapshotSchema,
  transactionSchema,
} from "./index";

const timestamp = "2028-01-15T12:00:00Z";
const receipt = {
  id: "receipt-1",
  direction: "receipt",
  category: "sales",
  label: "دفعة من عميل تجريبي",
  amount: 10_000,
  dueDate: "2028-02-29",
  recurrence: "none",
  flexibility: "flexible",
  status: "confirmed",
  source: "demo",
  updatedAt: timestamp,
};

const snapshot = {
  id: "snapshot-1",
  companyId: "demo-company",
  asOfDate: "2028-01-15",
  openingCash: -100,
  reserve: 0,
  horizonMonths: 6,
  transactions: [receipt],
  createdAt: timestamp,
};

const scenario = {
  id: "scenario-1",
  companyId: "demo-company",
  snapshotId: "snapshot-1",
  name: "شراء تجريبي",
  overrides: {
    lockedTransactionIds: [],
    oneTimeCosts: [{ id: "equipment", label: "معدات", amount: 200, month: 2 }],
    movableItemId: "equipment",
    searchRange: { fromMonth: 2, toMonth: 6 },
  },
  createdAt: timestamp,
};

describe("transaction validation", () => {
  it("defaults the expected date and preserves the original label and explicit dates", () => {
    expect(transactionSchema.parse(receipt)).toEqual({
      ...receipt,
      expectedDate: receipt.dueDate,
    });
    expect(
      transactionSchema.parse({ ...receipt, expectedDate: "2028-04-01" })
        .expectedDate,
    ).toBe("2028-04-01");
  });

  it.each([0, -1, 10.25, MAX_INPUT_HALALAS + 1, Infinity, "100"])(
    "rejects invalid amount %s",
    (amount) => {
      expect(transactionSchema.safeParse({ ...receipt, amount }).success).toBe(
        false,
      );
    },
  );

  it.each([
    "2025-02-29",
    "2028-02-30",
    "2100-02-29",
    "2028-2-09",
    "2199-13-01",
    "2200-01-01",
  ])("rejects invalid date %s", (date) => {
    expect(
      transactionSchema.safeParse({ ...receipt, dueDate: date }).success,
    ).toBe(false);
    expect(
      transactionSchema.safeParse({ ...receipt, expectedDate: date }).success,
    ).toBe(false);
  });

  it("rejects overlong strings, blank labels, and undeclared fields", () => {
    expect(
      transactionSchema.safeParse({ ...receipt, id: "a".repeat(81) }).success,
    ).toBe(false);
    expect(
      transactionSchema.safeParse({ ...receipt, label: "ص".repeat(161) })
        .success,
    ).toBe(false);
    expect(
      transactionSchema.safeParse({ ...receipt, label: "  " }).success,
    ).toBe(false);
    expect(
      transactionSchema.safeParse({ ...receipt, accountNumber: "fictional" })
        .success,
    ).toBe(false);
  });

  it("requires a valid audit timestamp with a time zone", () => {
    expect(
      transactionSchema.safeParse({
        ...receipt,
        updatedAt: "2028-01-15T15:00:00+03:00",
      }).success,
    ).toBe(true);
    expect(
      transactionSchema.safeParse({
        ...receipt,
        updatedAt: "2028-01-15T15:00:00",
      }).success,
    ).toBe(false);
    expect(
      transactionSchema.safeParse({
        ...receipt,
        updatedAt: "2028-01-15T25:00:00Z",
      }).success,
    ).toBe(false);
  });
});

describe("snapshot and scenario validation", () => {
  it("keeps the snapshot and its transactions immutable, including zero reserve and negative opening cash", () => {
    const parsed = snapshotSchema.parse(snapshot);
    expect(parsed.openingCash).toBe(-100);
    expect(parsed.reserve).toBe(0);
    expect(Object.isFrozen(parsed)).toBe(true);
    expect(Object.isFrozen(parsed.transactions)).toBe(true);
    expect(Object.isFrozen(parsed.transactions[0])).toBe(true);
    expect(Object.isFrozen(receipt)).toBe(false);
  });

  it("enforces the fixed horizon, nonnegative reserve and integer opening", () => {
    expect(
      snapshotSchema.safeParse({ ...snapshot, horizonMonths: 5 }).success,
    ).toBe(false);
    expect(snapshotSchema.safeParse({ ...snapshot, reserve: -1 }).success).toBe(
      false,
    );
    expect(
      snapshotSchema.safeParse({ ...snapshot, openingCash: 0.1 }).success,
    ).toBe(false);
  });

  it("validates the scenario name and the order and bounds of permitted months", () => {
    expect(scenarioSchema.parse(scenario)).toEqual(scenario);
    expect(
      scenarioSchema.safeParse({ ...scenario, name: "a".repeat(161) }).success,
    ).toBe(false);
    for (const searchRange of [
      { fromMonth: 4, toMonth: 3 },
      { fromMonth: 1, toMonth: 7 },
    ]) {
      expect(
        scenarioSchema.safeParse({
          ...scenario,
          overrides: { ...scenario.overrides, searchRange },
        }).success,
      ).toBe(false);
    }
    expect(
      scenarioSchema.safeParse({
        ...scenario,
        overrides: {
          ...scenario.overrides,
          recurringCosts: [
            { id: "hire", label: "موظف", amount: 0, startMonth: 1 },
          ],
        },
      }).success,
    ).toBe(false);
  });
});

describe("identity data shapes", () => {
  it("validates the company name, role and locale without adding sign-in behavior", () => {
    expect(
      companySchema.safeParse({
        id: "demo-company",
        name: "شركة تجريبية",
        createdBy: "user-1",
        createdAt: timestamp,
      }).success,
    ).toBe(true);
    expect(
      membershipSchema.safeParse({
        companyId: "demo-company",
        userId: "user-1",
        role: "admin",
      }).success,
    ).toBe(false);
    expect(
      profileSchema.safeParse({ userId: "user-1", locale: "ar" }).success,
    ).toBe(true);
    expect(
      profileSchema.safeParse({ userId: "user-1", locale: "fr" }).success,
    ).toBe(false);
  });
});
