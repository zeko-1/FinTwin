import {
  HORIZON_MONTHS,
  snapshotSchema,
  type ScenarioOverrides,
} from "@/modules/schemas";

const asOfDate = "2025-03-31";
const createdAt = "2025-03-31T12:00:00Z";
const source = { source: "demo", updatedAt: createdAt } as const;

export const DEMO_DELAYED_RECEIPT_ID = "collection-delayed";
const receipts = {
  ...source,
  direction: "receipt",
  recurrence: "none",
  flexibility: "flexible",
  category: "sales",
  status: "assumed",
} as const;
const expenses = {
  ...source,
  direction: "payment",
  recurrence: "monthly",
  flexibility: "fixed",
  status: "confirmed",
} as const;

export const DEMO_DISTRIBUTOR_SNAPSHOT = snapshotSchema.parse({
  id: "demo-distributor-opening",
  companyId: "demo-distributor",
  asOfDate,
  openingCash: 20_000_000,
  reserve: 10_000_000,
  horizonMonths: HORIZON_MONTHS,
  createdAt,
  transactions: [
    {
      ...receipts,
      id: DEMO_DELAYED_RECEIPT_ID,
      label: "فاتورة عميل آجلة",
      amount: 9_000_000,
      dueDate: "2025-04-20",
      expectedDate: "2025-06-20",
    },
    {
      ...receipts,
      id: "collection-1",
      label: "تحصيل مبيعات",
      amount: 1_000_000,
      dueDate: "2025-04-25",
    },
    ...[
      "2025-05-25",
      "2025-06-25",
      "2025-07-25",
      "2025-08-25",
      "2025-09-25",
    ].map((dueDate, index) => ({
      ...receipts,
      id: `collection-${index + 2}`,
      label: "تحصيل مبيعات",
      amount: 10_000_000,
      dueDate,
    })),
    {
      ...expenses,
      id: "payroll",
      category: "payroll",
      label: "الرواتب",
      amount: 4_500_000,
      dueDate: "2025-04-25",
    },
    {
      ...expenses,
      id: "supplier",
      category: "suppliers",
      label: "دفعة المورد",
      amount: 3_000_000,
      dueDate: "2025-04-10",
    },
    {
      ...expenses,
      id: "operations",
      category: "operations",
      label: "تكاليف التشغيل",
      amount: 1_000_000,
      dueDate: "2025-04-05",
    },
  ],
});

export const DEMO_GROWTH_OVERRIDES = {
  recurringCosts: [
    { id: "hire-1", label: "موظف جديد 1", amount: 800_000, startMonth: 1 },
    { id: "hire-2", label: "موظف جديد 2", amount: 800_000, startMonth: 1 },
  ],
  oneTimeCosts: [
    { id: "equipment", label: "شراء المعدات", amount: 5_000_000, month: 1 },
  ],
  movableItemId: "equipment",
  searchRange: { fromMonth: 2, toMonth: 6 },
  lockedTransactionIds: [
    "payroll",
    "supplier",
    "operations",
    "hire-1",
    "hire-2",
  ],
} satisfies ScenarioOverrides;
