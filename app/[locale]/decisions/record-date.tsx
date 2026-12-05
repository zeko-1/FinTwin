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
  const parts = new Intl.DateTimeFormat(locale, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "UTC",
    calendar: "gregory",
    numberingSystem: "latn",
  }).formatToParts(date);
  const datePart = (type: "year" | "month" | "day") =>
    parts.find((part) => part.type === type)?.value ?? "";
  const dateLabel = `${datePart("year")}/${datePart("month")}/${datePart("day")}`;
  const timeLabel = withTime
    ? new Intl.DateTimeFormat("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
        timeZone: "UTC",
        numberingSystem: "latn",
      }).format(date)
    : null;
  return (
    <time dateTime={value}>
      <bdi dir="ltr">{dateLabel}</bdi>
      {timeLabel && (
        <span className="dec-record-time">
          <bdi dir="ltr">{timeLabel} UTC</bdi>
        </span>
      )}
    </time>
  );
}
