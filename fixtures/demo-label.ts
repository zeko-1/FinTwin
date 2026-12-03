import type { AppLocale } from "@/app/locales";
import type { Transaction } from "@/modules/schemas";

const EnglishLabels: Readonly<Record<string, string>> = {
  "فاتورة عميل آجلة": "Deferred customer invoice",
  "تحصيل مبيعات": "Sales collection",
  الرواتب: "Payroll",
  "دفعة المورد": "Supplier payment",
  "تكاليف التشغيل": "Operating costs",
};

export function displayTransactionLabel(
  row: Pick<Transaction, "label" | "source">,
  locale: AppLocale,
) {
  return locale === "en" && row.source === "demo"
    ? Object.hasOwn(EnglishLabels, row.label)
      ? EnglishLabels[row.label]
      : row.label
    : row.label;
}
