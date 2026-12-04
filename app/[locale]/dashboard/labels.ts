import type { AppLocale } from "@/app/locales";

function monthDate(asOf: string, offset: number) {
  const date = new Date(`${asOf}T00:00:00Z`);
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date;
}

export function monthLabel(asOf: string, offset: number, locale: AppLocale) {
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    calendar: "gregory",
    numberingSystem: "latn",
    timeZone: "UTC",
  }).format(monthDate(asOf, offset));
}

export function shortMonthLabel(
  asOf: string,
  offset: number,
  locale: AppLocale,
) {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    calendar: "gregory",
    numberingSystem: "latn",
    timeZone: "UTC",
  }).format(monthDate(asOf, offset));
}

export function shortMonthYearLabel(
  asOf: string,
  offset: number,
  locale: AppLocale,
) {
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "numeric",
    calendar: "gregory",
    numberingSystem: "latn",
    timeZone: "UTC",
  }).format(monthDate(asOf, offset));
}
