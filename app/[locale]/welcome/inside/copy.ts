import type { AppLocale } from "@/app/locales";

export const slides = [
  "forecast",
  "excel",
  "manual",
  "balance",
  "compare",
] as const;
export type Feature = (typeof slides)[number];

export const copy = {
  ar: {
    heading: "داخل",
    description: "تصفّح أهم الأدوات من أول إدخال البيانات إلى مقارنة القرار",
    gallery: "معرض شاشات FinTwin",
    pagination: "اختر بطاقة",
    show: "اعرض",
    next: "اعرض اللقطة التالية",
    file: "يدعم ملفات إكسل",
    review: "راجع الاستيراد قبل التأكيد",
    upload: "رفع Excel",
    uploadHint: "اختر ملف إكسل أو اسحبه هنا",
    manual: "إدخال يدوي",
    manualHint: "أدخل الرصيد وأضف التحصيلات والمدفوعات",
    recordedBalance: "الرصيد الحالي",
    forecast: "رصيد نهاية الشهر",
    projectedApril: "أبريل 2025",
    lastBalance: "آخر رصيد مسجّل",
    reserve: "حد الاحتياطي",
    lowestBalance: "أدنى رصيد متوقع",
    testedPlan: "الخطة المختبرة",
    alternativePlan: "الشراء في الشهر 3",
    testedDate: "مايو 2025 · أقل من الاحتياطي",
    alternativeDate: "مايو 2025",
    features: {
      forecast: [
        "توقعات السيولة",
        "تابع رصيد نهاية كل شهر واعرف متى يقترب من الاحتياطي",
      ],
      excel: ["رفع ملف إكسل", "ارفع حركاتك من ملف إكسل وراجعها قبل اعتمادها"],
      manual: [
        "إدخال يدوي",
        "أدخل رصيدك وحد الاحتياطي وأضف تحصيلاتك ومدفوعاتك",
      ],
      balance: [
        "الرصيد والاحتياطي",
        "شوف رصيدك اليوم وأدنى رصيد متوقع جنب حد الاحتياطي",
      ],
      compare: [
        "مقارنة الخطط",
        "شوف الفرق بين الشراء الآن وتأجيله قبل ما تلتزم",
      ],
    },
  },
  en: {
    heading: "Inside",
    description:
      "Explore the key tools from importing data to comparing a decision",
    gallery: "FinTwin screen gallery",
    pagination: "Choose a card",
    show: "Show",
    next: "Show the next preview",
    file: "Excel files supported",
    review: "Review the import before confirming",
    upload: "Upload Excel",
    uploadHint: "Choose an Excel file or drop it here",
    manual: "Manual entry",
    manualHint: "Enter the balance and add receipts and payments",
    recordedBalance: "Current balance",
    forecast: "Month-end balance",
    projectedApril: "April 2025",
    lastBalance: "Last recorded balance",
    reserve: "Cash reserve",
    lowestBalance: "Lowest projected balance",
    testedPlan: "Tested plan",
    alternativePlan: "Buy in month 3",
    testedDate: "May 2025 · Below the reserve",
    alternativeDate: "May 2025",
    features: {
      forecast: [
        "Cash forecast",
        "Track month-end balances and see when cash nears your reserve",
      ],
      excel: [
        "Excel upload",
        "Import cash movements from Excel and review them before saving",
      ],
      manual: [
        "Manual entry",
        "Enter a balance and reserve then add receipts and payments",
      ],
      balance: [
        "Balance and reserve",
        "Compare today’s balance and the lowest projection with your reserve",
      ],
      compare: [
        "Plan comparison",
        "See how buying now compares with waiting before you commit",
      ],
    },
  },
} as const;

export type InsideCopy = (typeof copy)[AppLocale];

// Month-end balances from the fictional distributor's baseline, in thousands of SAR.
export const demoForecast = [125, 140, 245, 260, 275, 290];

export const rotationMs = 4_000;
export const poseMs = 940;
// The invisible spare cards let the fan wrap without sending any card across
// the foreground. An ordinal stays attached to the same card for its lifetime.
const spareRadius = 4;
export const allOffsets = Array.from(
  { length: spareRadius * 2 + 1 },
  (_, i) => i - spareRadius,
);
export const clickOffsets = [-2, -1, 0, 1, 2] as const;
export const wrap = (ordinal: number) =>
  ((ordinal % slides.length) + slides.length) % slides.length;
export const featureAt = (ordinal: number) => slides[wrap(ordinal)];

export function nearestOrdinal(current: number, target: number) {
  const half = Math.floor(slides.length / 2);
  return current + wrap(target - wrap(current) + half) - half;
}
