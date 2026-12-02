import type { AppLocale } from "@/app/locales";

export function RecordDate({
  value,
  locale,
  withTime = false,
}: {
  value: string;
  locale: AppLocale;
  withTime?: boolean;
}) {
  const date = new Date(value);
  const label = new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    ...(withTime && { timeStyle: "medium" }),
    timeZone: "UTC",
    calendar: "gregory",
    numberingSystem: "latn",
  }).format(date);
  return (
    <time dateTime={value}>
      <bdi>{label}</bdi>
    </time>
  );
}
