import { describe, expect, it } from "vitest";
import {
  assumptionSchema,
  nextStepSchema,
  optionResultSchema,
  planResultSchema,
  runResultSchema,
} from "./index";

const plan = {
  months: Array.from({ length: 6 }, (_, index) => ({
    month: index + 1,
    opening: -1,
    receipts: 0,
    payments: 0,
    closing: -1,
  })),
  firstBreachMonth: 1,
  minBalance: -1,
  minBalanceMonth: 1,
  endingCash: -1,
  drivers: [],
  windowFlags: [],
};

const message = {
  key: "decision.verifyCollection",
  params: { transactionId: "receipt-1", amount: 9_000_000, date: "2028-04-01" },
};

const option = { movableMonth: 1, plan, feasible: false, failure: message };
const assumption = { ...message, confirmedByUser: true };

const step = {
  action: "hold",
  headlineKey: "decision.hold.headline",
  reasonKey: "decision.hold.reason",
  tradeOffKey: "decision.hold.tradeOff",
  nextActionKey: "decision.hold.nextAction",
  assumptionToVerifyKey: message.key,
  rerunConditionKey: "decision.hold.rerunCondition",
  params: message.params,
  remainingGap: 1,
};

describe("projection and run validation", () => {
  it("requires six ordered months and integer result balances without rejecting negative cash", () => {
    expect(planResultSchema.parse(plan).endingCash).toBe(-1);
    expect(
      planResultSchema.safeParse({ ...plan, months: plan.months.slice(1) })
        .success,
    ).toBe(false);
    expect(
      planResultSchema.safeParse({
        ...plan,
        months: [...plan.months].reverse(),
      }).success,
    ).toBe(false);
    expect(
      planResultSchema.safeParse({
        ...plan,
        months: [{ ...plan.months[0], closing: 0.5 }, ...plan.months.slice(1)],
      }).success,
    ).toBe(false);
  });

  it("preserves the documented run shape through serialization and freezes its nested results", () => {
    const run = {
      id: "run-1",
      companyId: "demo-company",
      scenarioId: "scenario-1",
      snapshotId: "snapshot-1",
      engineVersion: "1.0.0",
      ranAt: "2028-01-15T12:00:00Z",
      assumptions: [assumption],
      baseline: plan,
      tested: plan,
      options: [option],
      recommended: null,
      nextStep: step,
      explanationFacts: { signedBalance: -1, itemLabel: "دفعة من عميل تجريبي" },
    };
    const parsed = runResultSchema.parse(JSON.parse(JSON.stringify(run)));

    expect(parsed).toEqual(run);
    expect(Object.isFrozen(parsed)).toBe(true);
    expect(Object.isFrozen(parsed.baseline.months[0])).toBe(true);
    expect(Object.isFrozen(parsed.options[0].failure?.params)).toBe(true);
    expect(Object.isFrozen(parsed.assumptions[0])).toBe(true);
    expect(Object.isFrozen(parsed.nextStep)).toBe(true);
  });
});

describe("language-neutral decision results", () => {
  it("validates message keys and integer or token parameters", () => {
    expect(nextStepSchema.parse(step)).toEqual(step);
    expect(optionResultSchema.parse(option)).toEqual(option);
    expect(assumptionSchema.parse(assumption)).toEqual(assumption);
    expect(nextStepSchema.safeParse({ ...step, action: "defer" }).success).toBe(
      false,
    );
  });

  it("rejects sentence fields, rendered text in place of keys, and prose hidden in params", () => {
    const prose = "Confirm the collection date before committing.";
    expect(nextStepSchema.safeParse({ ...step, headline: prose }).success).toBe(
      false,
    );
    expect(
      nextStepSchema.safeParse({ ...step, reasonKey: prose }).success,
    ).toBe(false);
    expect(
      optionResultSchema.safeParse({
        ...option,
        failure: { ...message, text: prose },
      }).success,
    ).toBe(false);
    expect(
      optionResultSchema.safeParse({
        ...option,
        failure: { ...message, key: prose },
      }).success,
    ).toBe(false);
    expect(
      assumptionSchema.safeParse({ ...assumption, sentence: prose }).success,
    ).toBe(false);
    expect(
      assumptionSchema.safeParse({
        ...assumption,
        params: { ...message.params, detail: prose },
      }).success,
    ).toBe(false);
  });
});
