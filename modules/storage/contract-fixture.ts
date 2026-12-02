import {
  HORIZON_MONTHS,
  runResultSchema,
  scenarioSchema,
  snapshotSchema,
} from "@/modules/schemas";

export const fixtureCompanyId = "70000000-0000-4000-8000-000000000001";
export const missingRecordId = "70000000-0000-4000-8000-000000000099";

function planWithReceipt(receiptMonth: number) {
  return {
    months: Array.from({ length: HORIZON_MONTHS }, (_, index) => {
      const month = index + 1;
      return {
        month,
        opening: month <= receiptMonth ? 100 : 125,
        receipts: month === receiptMonth ? 25 : 0,
        payments: 0,
        closing: month < receiptMonth ? 100 : 125,
      };
    }),
    firstBreachMonth: null,
    minBalance: receiptMonth === 1 ? 125 : 100,
    minBalanceMonth: 1,
    endingCash: 125,
    drivers: [],
    windowFlags: [],
  };
}

export function contractFixtures(companyId: string) {
  const start = "2025-03-31T12:00:00.000Z";
  const changed = "2025-04-02T12:00:00.000Z";
  const snapshot = snapshotSchema.parse({
    id: "71000000-0000-4000-8000-000000000001",
    companyId,
    asOfDate: "2025-03-31",
    openingCash: 100,
    reserve: 100,
    horizonMonths: HORIZON_MONTHS,
    createdAt: start,
    transactions: [
      {
        id: "fixture-receipt",
        label: "دفعة اختبار",
        category: "sales",
        amount: 25,
        direction: "receipt",
        dueDate: "2025-04-07",
        recurrence: "none",
        flexibility: "flexible",
        status: "assumed",
        source: "manual",
        updatedAt: start,
      },
    ],
  });
  const receipt = snapshot.transactions[0];
  const revised = snapshotSchema.parse({
    ...snapshot,
    id: "71000000-0000-4000-8000-000000000002",
    parentSnapshotId: snapshot.id,
    transactions: [
      { ...receipt, expectedDate: "2025-05-07", updatedAt: changed },
    ],
    createdAt: changed,
  });
  const preview = scenarioSchema.parse({
    id: "72000000-0000-4000-8000-000000000002",
    companyId,
    snapshotId: snapshot.id,
    kind: "preview",
    name: "معاينة تجريبية",
    overrides: { lockedTransactionIds: [] },
    createdAt: "2025-03-31T12:01:00.000Z",
  });
  const baseline = scenarioSchema.parse({
    ...preview,
    id: "72000000-0000-4000-8000-000000000001",
    kind: "baseline",
    name: "خط أساس تجريبي",
    createdAt: start,
  });
  const decision = scenarioSchema.parse({
    id: "72000000-0000-4000-8000-000000000003",
    companyId,
    snapshotId: snapshot.id,
    name: "قرار تجريبي",
    overrides: { lockedTransactionIds: [] },
    createdAt: "2025-03-31T12:02:00.000Z",
    savedAt: "2025-03-31T12:02:00.000Z",
  });
  const saved = scenarioSchema.parse({
    ...preview,
    name: "شراء تجريبي",
    savedAt: "2025-04-01T12:00:00.000Z",
  });
  const edited = scenarioSchema.parse({
    ...saved,
    name: "قرار تجريبي معدّل",
    overrides: { lockedTransactionIds: [receipt.id] },
  });

  const plan = planWithReceipt(1);
  const first = runResultSchema.parse({
    id: "73000000-0000-4000-8000-000000000001",
    companyId,
    scenarioId: preview.id,
    snapshotId: snapshot.id,
    engineVersion: "1.1.0",
    ranAt: "2025-03-31T12:01:30.000Z",
    assumptions: [
      {
        key: "decision.assumption.collection",
        params: {
          receiptExpectedDate: receipt.expectedDate,
          receiptAmountHalalas: receipt.amount,
        },
        confirmedByUser: true,
      },
    ],
    baseline: plan,
    tested: plan,
    options: [],
    recommended: null,
    nextStep: {
      action: "proceed",
      headlineKey: "decision.proceed.headline",
      reasonKey: "decision.proceed.testedReason",
      tradeOffKey: "decision.proceed.tradeOff",
      nextActionKey: "decision.proceed.nextAction",
      assumptionToVerifyKey: "decision.assumption.verifySchedule",
      rerunConditionKey: "decision.rerun.scheduleChanged",
      params: { reserveHalalas: 100 },
    },
    explanationFacts: { reserveHalalas: 100, testedMinHalalas: 125 },
  });
  const revisedPlan = planWithReceipt(2);
  const rerun = runResultSchema.parse({
    ...first,
    id: "73000000-0000-4000-8000-000000000002",
    snapshotId: revised.id,
    engineVersion: "1.2.0",
    ranAt: changed,
    assumptions: [
      {
        ...first.assumptions[0],
        params: {
          receiptExpectedDate: revised.transactions[0].expectedDate,
          receiptAmountHalalas: receipt.amount,
        },
      },
    ],
    baseline: revisedPlan,
    tested: revisedPlan,
    explanationFacts: { reserveHalalas: 100, testedMinHalalas: 100 },
  });
  return {
    snapshot,
    revised,
    preview,
    baseline,
    decision,
    saved,
    edited,
    first,
    rerun,
  };
}
