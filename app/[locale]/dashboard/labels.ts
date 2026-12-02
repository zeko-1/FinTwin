import type { AppLocale } from "@/app/locales";

export function monthLabel(asOf: string, offset: number, locale: AppLocale) {
  const date = new Date(`${asOf}T00:00:00Z`);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    calendar: "gregory",
    numberingSystem: "latn",
    timeZone: "UTC",
  }).format(date);
}
