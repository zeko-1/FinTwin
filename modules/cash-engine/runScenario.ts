import {
  runResultSchema,
  scenarioSchema,
  type Assumption,
  type RunResult,
  type Scenario,
  type ScenarioOverrides,
  type Snapshot,
} from "@/modules/schemas";
import { evaluateGuard } from "./guard";
import { buildNextStep } from "./nextStep";
import { simulate } from "./simulate";
import { ENGINE_VERSION } from "./version";

type RunContext = { id: string; ranAt: string; confirmedByUser?: boolean };
type AssumptionInputs = ReturnType<typeof buildNextStep>["receipt"];

function recordAssumptions(
  snapshot: Snapshot,
  overrides: ScenarioOverrides,
  receipt: AssumptionInputs,
  confirmedByUser: boolean,
): Assumption[] {
  const assumptions: Assumption[] = [];
  const add = (key: string, params: Assumption["params"]) =>
    assumptions.push({ key, params, confirmedByUser });

  add("decision.assumption.reserve", { reserveHalalas: snapshot.reserve });
  if (receipt) add("decision.assumption.collection", receipt);
  const transactions = new Map(
    snapshot.transactions.map((transaction) => [transaction.id, transaction]),
  );
  for (const { transactionId, newExpectedDate } of overrides.moveReceipts ??
    []) {
    const transaction = transactions.get(transactionId);
    if (transaction && transactionId !== receipt?.receiptId) {
      add("decision.assumption.collection", {
        receiptId: transactionId,
        receiptAmountHalalas: transaction.amount,
        receiptExpectedDate: newExpectedDate,
      });
    }
  }
  for (const { id, amount, startMonth } of overrides.recurringCosts ?? []) {
    add("decision.assumption.recurringCost", {
      itemId: id,
      costHalalas: amount,
      startMonth,
    });
  }
  for (const { id, amount, month } of overrides.oneTimeCosts ?? []) {
    add("decision.assumption.oneTimeCost", {
      itemId: id,
      costHalalas: amount,
      month,
    });
  }
  if (overrides.searchRange)
    add("decision.assumption.searchRange", overrides.searchRange);
  if (overrides.lockedTransactionIds.length) {
    add("decision.assumption.locked", {
      lockedCount: new Set(overrides.lockedTransactionIds).size,
    });
  }
  return assumptions;
}

/** ID, time and user confirmation come from the caller, never from the engine. */
export function runScenario(
  snapshot: Snapshot,
  scenario: Scenario,
  context: RunContext,
): RunResult {
  const { id, companyId, overrides } = scenarioSchema.parse(scenario);
  if (companyId !== snapshot.companyId)
    throw new RangeError("scenario_company_mismatch");

  const baseline = simulate(snapshot);
  const tested = simulate(snapshot, overrides);
  const guard = evaluateGuard(snapshot, overrides);
  const { nextStep, receipt } = buildNextStep(
    snapshot,
    overrides,
    tested,
    guard,
  );
  const { options, recommended } = guard;
  const explanationFacts: Record<string, number | string> = {
    ...nextStep.params,
    action: nextStep.action,
    testedMinMonth: tested.minBalanceMonth,
    testedEndingCashHalalas: tested.endingCash,
  };
  if (tested.firstBreachMonth !== null)
    explanationFacts.testedFirstBreachMonth = tested.firstBreachMonth;
  if (recommended) {
    explanationFacts.recommendedMinMonth = recommended.plan.minBalanceMonth;
    explanationFacts.recommendedEndingCashHalalas = recommended.plan.endingCash;
  }
  if (nextStep.sensitivity)
    explanationFacts.sensitivityBreaches = nextStep.sensitivity.breaches
      ? 1
      : 0;
  for (const option of options) {
    const prefix = `option${option.movableMonth}`;
    explanationFacts[`${prefix}.minBalanceHalalas`] = option.plan.minBalance;
    if (option.failure) {
      explanationFacts[`${prefix}.breachMonth`] =
        option.failure.params.breachMonth;
      explanationFacts[`${prefix}.shortfallHalalas`] =
        option.failure.params.shortfallHalalas;
    }
  }

  return runResultSchema.parse({
    id: context.id,
    companyId,
    scenarioId: id,
    snapshotId: snapshot.id,
    engineVersion: ENGINE_VERSION,
    ranAt: context.ranAt,
    assumptions: recordAssumptions(
      snapshot,
      overrides,
      receipt,
      context.confirmedByUser ?? false,
    ),
    baseline,
    tested,
    options,
    recommended,
    nextStep,
    explanationFacts,
  });
}
